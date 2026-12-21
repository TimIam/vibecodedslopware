"""Brassborn: brick, copper gone green in the seams, pipes, gauges, gears, terraces (Gearhold). Called by bld_a.py."""
import math
from bldkit import mix, mul, ns, sm, TAU
from mathutils import Vector

BRICK = ('#a4573c', '#934a34', '#b36748', '#87432f')
STONE = ('#cdbb9a', '#bca988', '#d8c7a6', '#ad9a7a')
COPPER, COPPER_D, VERDI, VERDI_L = '#c47a4a', '#97583a', '#6aa892', '#93d2ba'
BRASS, BRASS_D, BRASS_L = '#d29a42', '#9c6d2c', '#ebbb5a'
IRON, IRON_L = '#4a4a50', '#6a6a72'
TEAL, CREAM, RED = '#2f7f84', '#f1e6cc', '#c0432e'
REMAP = {'srf_timber': 'srf_brass', 'srf_planks': 'srf_brass', 'srf_plaster': 'srf_stone_smooth', 'srf_cloth': 'srf_stone_smooth'}


def bricks(m, w, d, z0, z1, foot=0.5, quoin=True, n=10, skip=(), band=(), avoid=None):
    """Four brick walls on a stone foot, proud bricks, quoins, string courses at the heights in band."""
    for f, span, off in (('-y', w, d / 2), ('+y', w, d / 2), ('+x', d, w / 2), ('-x', d, w / 2)):
        if f in skip:
            continue
        with m.wall(f, off):
            s = span / 2
            m.panel(-s, s, z0, z1, BRICK[0], 'srf_brick', hue=BRICK[1], bulge=0.0, stain=0.16, step=0.85, uvo=(m.r.random() * 2, 0))
            av = list((avoid or {}).get(f, ()))
            m.stones(n, -s + 0.4, s - 0.4, z0 + foot, z1 - 0.1, BRICK, 'srf_brick', smin=0.24, smax=0.27, d=0.035, wob=0.006, avoid=av)
            if foot:
                m.boss(-s - 0.09, s + 0.09, z0, z0 + foot, 0.09, STONE[1], 'srf_stone_smooth', ch=0.05)
            if quoin:
                m.quoins(z1 - z0 - foot, -s - 0.03, z0 + foot, STONE, side=1, h=0.45); m.quoins(z1 - z0 - foot, s + 0.03, z0 + foot, STONE, side=-1, h=0.45)
            for b in band:
                m.boss(-s - 0.1, s + 0.1, b - 0.1, b + 0.1, 0.12, STONE[2], 'srf_stone_smooth', ch=0.04)


def awin(m, x, z, w=0.7, h=0.95, mull=(2, 3), glow='glow_warm', box=False, arch=0.16):
    """A round-headed window in cut stone with brass bars."""
    m.window(x, z, w, h, frame=STONE[2], lintel=STONE[2], mat='srf_stone_smooth', sill=STONE[2], arch=arch, curtain=None, bar='#5d4526', mull=mull, glow=glow, fw=0.13)
    m.boss(x - 0.09, x + 0.09, z + h / 2 + arch - 0.02, z + h / 2 + arch + 0.26, 0.2, STONE[0], 'srf_stone_smooth', ch=0.03)


def port(m, x, z, r=0.32, y=0.0, frame=BRASS):
    """A porthole."""
    m.poly([(x + math.cos(TAU * i / 10) * r * 0.82, y - 0.09, z + math.sin(TAU * i / 10) * r * 0.82) for i in range(10)], '#ffc66e', 'glow_warm')
    m.lathe([(r * 0.8, 0.02), (r * 0.8, 0.13), (r * 1.02, 0.15), (r * 1.14, 0.09), (r * 1.14, -0.02)][::-1], (x, y, z), frame, 'srf_brass', seg=10, rot=(90, 0, 0))
    m.bar(x - 0.025, x + 0.025, z - r * 0.8, z + r * 0.8, 0.03, mul(frame, 0.7), 'srf_brass', y=y - 0.09)
    m.bar(x - r * 0.8, x + r * 0.8, z - 0.022, z + 0.022, 0.025, mul(frame, 0.7), 'srf_brass', y=y - 0.09)


def bdoor(m, x, w=1.0, h=1.95, col=TEAL, arch=0.2, z=0.13, steps=1):
    m.door(x, z, w, h, col=col, frame=STONE[2], arch=arch, planks=3, strap=BRASS, knob=BRASS_L, frame_mat='srf_stone_smooth', metal='srf_brass', mat='srf_brass', step=STONE[1], fw=0.22, pane=False, steps=steps)
    m.poly([(x + math.cos(TAU * i / 8) * 0.17, -0.105, z + h * 0.66 + math.sin(TAU * i / 8) * 0.17) for i in range(8)], '#ffc66e', 'glow_warm')
    m.lathe([(0.24, -0.02), (0.24, 0.05), (0.16, 0.06)], (x, -0.07, z + h * 0.66), BRASS, 'srf_brass', seg=8, rot=(90, 0, 0))


def pipe(m, path, r=0.09, col=COPPER, mat='srf_brass', seg=7, col2=BRASS):
    """A pipe with a flange at every bend."""
    m.tube(path, r, col, mat, seg=seg)
    for a, b in zip(path, path[1:]):
        a, b = Vector(a), Vector(b)
        if (b - a).length > 0.5:
            t = (b - a).normalized()
            for p in (a.lerp(b, 0.12), a.lerp(b, 0.88)) if (b - a).length > 1.2 else (a.lerp(b, 0.5),):
                m.tube([p - t * 0.045, p + t * 0.045], r * 1.55, col2, 'srf_brass', seg=seg)


def gauge(m, x, z, r, y=0.0, deg=-40):
    m.part('gauge', (x, y, z), BRASS, 'srf_brass', rot=(90, 0, 0), s=(r, r, r * 0.8), edge=0.15)
    m.poly([(x + math.cos(TAU * i / 14) * r * 0.85, y - r * 0.13, z + math.sin(TAU * i / 14) * r * 0.85) for i in range(14)], CREAM, 'srf_stone_smooth')
    for k in range(7):
        a = math.radians(210 - 40 * k)
        c, s = math.cos(a), math.sin(a)
        p = Vector((x + c * r * 0.62, y - r * 0.145, z + s * r * 0.62)); q = Vector((x + c * r * 0.8, y - r * 0.145, z + s * r * 0.8)); t = Vector((-s, 0, c)) * r * (0.07 if k > 4 else 0.04)
        m.poly([p - t, p + t, q + t, q - t][::-1], RED if k > 4 else '#3a2c20', 'srf_stone_smooth')
        m.poly([p - t, p + t, q + t, q - t], RED if k > 4 else '#3a2c20', 'srf_stone_smooth')
    m.part('needle', (x, y - r * 0.15, z), RED, 'srf_brass', rot=(90, deg, 0), s=(r, r, 1.0))


def gear(m, kind, loc, r, col=BRASS, rot=None, h=1.0):
    m.part(kind, loc, col, 'srf_brass', rot=rot, s=(r, r, r * h), edge=0.18, grad=(0.85, 1.05))


def stack(m, x, y, z0, z1, r=0.3, hot=True, cap=COPPER):
    """A round brick chimney with an iron-bound copper cap."""
    h = z1 - z0
    m.lathe([(r * 1.35, 0), (r * 1.35, 0.25), (r * 1.1, 0.35), (r * 0.92, h - 0.35), (r * 1.2, h - 0.3), (r * 1.2, h - 0.12), (r * 0.95, h - 0.08)], (x, y, z0), BRICK[0], 'srf_brick', seg=9)
    for t in (0.35, 0.7):
        m.lathe([(r * 1.1, h * t - 0.05), (r * 1.12, h * t + 0.05)], (x, y, z0), BRASS_D, 'srf_brass', seg=9)
    m.lathe([(r * 0.95, h - 0.08), (r * 1.3, h + 0.1), (r * 1.25, h + 0.2), (r * 0.85, h + 0.2), (r * 0.8, h + 0.04, '#2a1c14')], (x, y, z0), cap, 'srf_copper', seg=9)
    m.lathe([(r * 0.8, h + 0.08), (0, h + 0.1)], (x, y, z0), '#ff9a3a' if hot else '#2a1c14', 'glow_warm' if hot else 'srf_copper', seg=9)


def cdome(m, loc, r, h, seg=12, n=5, ribs=True, fin=True, sq=0.6, finial=0.6):
    """A copper dome in gores."""
    def K(u, v):
        i = round(u * seg * 2)
        g = sm(0.3, 0.95, 0.55 * ns((i // 2) * 2.3, v * 1.4, loc[0]) + 0.4 * ns(u * 13, v * 2, loc[0]) + 0.3 * (1 - v) ** 2) * 0.75
        return mul(mix(mix(COPPER, COPPER_D, 0.5 * ns(u * 9, v * 3, 3)), VERDI, g), 0.92 + 0.16 * v)

    def P(u, v):
        a, q = u * TAU, v * math.pi / 2
        rr = r * max(0.0, math.cos(q)) ** sq * (1.0 if round(u * seg * 2) % 2 == 0 else math.cos(math.pi / seg / 2) * 0.985)
        return (loc[0] + math.cos(a) * rr, loc[1] + math.sin(a) * rr, loc[2] + h * math.sin(q))
    at = len(m.U)
    m.sheet(P, seg * 2, n, seg * 0.6, h * 1.4, K, 'srf_copper')
    m.shuffle(at, int(loc[0] * 10))
    if ribs:
        for i in range(seg):
            a = TAU * i / seg
            path = [Vector(P(i / seg, j / n)) + Vector((math.cos(a), math.sin(a), 0.6)) * 0.02 for j in range(n)] + [Vector((loc[0] + math.cos(a) * r * 0.12, loc[1] + math.sin(a) * r * 0.12, loc[2] + h + 0.02))]
            m.sweep(path, m.rect(0.06, 0.07), mix(VERDI, VERDI_L, m.r.random() * 0.6), 'srf_copper', up=(-math.sin(a), math.cos(a), 0), caps=False, smooth=False)
    m.lathe([(r * 1.07, -0.12), (r * 1.1, 0.0), (r * 0.98, 0.06)], loc, BRASS, 'srf_brass', seg=seg * 1)
    if fin:
        m.part('finial', (loc[0], loc[1], loc[2] + h - 0.02), BRASS_L, 'srf_brass', s=finial)


def mansard(m, w, d, z, h, inset, w2=None, cap=0.45, rib=0.6, cols=None, over=0.28, wet=0.5):
    """A copper mansard: four steep slopes, a brass kerb, a low hipped cap. Returns the kerb's height."""
    c = cols or (COPPER, COPPER_D, VERDI, VERDI_L)
    a, b = w / 2 + over, d / 2 + over
    e, f = a - inset - over * 0.4, b - inset - over * 0.4
    lo = [(-a, -b, z), (a, -b, z), (a, b, z), (-a, b, z)]
    hi = [(-e, -f, z + h), (e, -f, z + h), (e, f, z + h), (-e, f, z + h)]
    for i in range(4):
        j = (i + 1) % 4
        m.seamed((lo[i], lo[j], hi[j], hi[i]), *c, rib=rib, wet=wet, bulge=-0.05)
    m.poly(lo[::-1], '#5a3a28', 'srf_copper')
    m.sweep([(-a, -b, z), (a, -b, z)], m.oct(0.14, 0.16, 0.03), BRASS_D, 'srf_brass'); m.sweep([(-a, b, z), (a, b, z)], m.oct(0.14, 0.16, 0.03), BRASS_D, 'srf_brass')
    m.sweep([(-a, -b, z), (-a, b, z)], m.oct(0.14, 0.16, 0.03), BRASS_D, 'srf_brass'); m.sweep([(a, -b, z), (a, b, z)], m.oct(0.14, 0.16, 0.03), BRASS_D, 'srf_brass')
    k = z + h
    for p, q in (((-e, -f), (e, -f)), ((-e, f), (e, f)), ((-e, -f), (-e, f)), ((e, -f), (e, f))):
        m.sweep([(p[0], p[1], k), (q[0], q[1], k)], m.oct(0.15, 0.15, 0.04), BRASS, 'srf_brass')
    if cap:
        r = min(e, f) * 0.55
        g = [(-e + r, -f + r, k + cap), (e - r, -f + r, k + cap), (e - r, f - r, k + cap), (-e + r, f - r, k + cap)]
        for i in range(4):
            j = (i + 1) % 4
            m.seamed((hi[i], hi[j], g[j], g[i]), *c, rib=rib, wet=wet + 0.15, rows=2)
        m.poly(g, mix(c[0], c[2], 0.55), 'srf_copper')
    return k


def dormer(m, x, y, z, face, w=0.8, h=0.75, depth=1.0):
    """A brick-fronted dormer with a porthole and a curved copper hood. (x, y): the middle of its front."""
    with m.at((x, y, z), rz=m.FACE[face]):
        m.boss(-w / 2, w / 2, 0, h, 0.12, BRICK[2], 'srf_brick', ch=0.03)
        port(m, 0, h * 0.55, r=w * 0.3, y=-0.12)
        N = 6
        for s in (-1, 1):
            q = [(s * w / 2, 0, 0), (s * w / 2, depth, 0), (s * w / 2, depth, h), (s * w / 2, 0, h)]
            m.poly(q[::s], BRICK[1], 'srf_brick')

        def H(u, v):
            a = math.pi * (1 - u)
            return (math.cos(a) * (w / 2 + 0.12), -0.26 + (depth + 0.2) * v, h - 0.04 + math.sin(a) * w * 0.42)
        m.sheet(H, N, 2, 1.4, depth, lambda u, v: mix(COPPER, VERDI, 0.15 + 0.6 * (1 - math.sin(math.pi * u)) + 0.3 * ns(u * 7, v * 3, x)), 'srf_copper')
        m.sweep([H(i / N, 0) for i in range(N + 1)], m.oct(0.1, 0.12, 0.02), BRASS, 'srf_brass', up=(0, -1, 0))
        m.poly([(-w / 2, -0.12, h)] + [(H(i / N, 0)[0] * 0.9, -0.12, H(i / N, 0)[2]) for i in range(N + 1)][0:0] + [(w / 2, -0.12, h), (w * 0.35, -0.12, h + w * 0.28), (0, -0.12, h + w * 0.4), (-w * 0.35, -0.12, h + w * 0.28)], BRICK[0], 'srf_brick')


def flagsign(m, x, y, z, text, tw, col=CREAM, ink=RED, tilt=0, s=1.0, rz=0):
    """A price flag, popped up out of the till."""
    with m.at((x, y, z), rot=(0, tilt, rz), s=s):
        m.beam((0, 0, -0.6), (0, 0, 0.1), 0.09, 0.09, BRASS, 'srf_brass', ch=0.02)
        m.part('flag', (0, 0, 0.42), col, 'srf_stone_smooth', s=(tw, 1.5, 1.12), edge=0.1)
        for r in (0, 180):
            with m.at((0, 0, 0), rz=r):
                m.text(text, 0, 0.42, ink, 'srf_stone_smooth', y=-0.1, s=1.2)


def register(model):
    brass = dict(remap=REMAP, dirt=0.35)

    # ============================================================ houses, 5.4 x 4.3
    @model('bld_house_brassborn', **brass)
    def _(m):
        """The kettle house: brick below, a copper mansard, and on top the kettle that heats it. It is always on."""
        W, D, H = 4.4, 3.3, 2.75
        bricks(m, W, D, 0, H, foot=0.45, n=5, avoid={'-y': ((-0.8, 0.8, 0, 2.7), (-1.9, -1.0, 0.8, 2.5), (1.0, 1.9, 0.8, 2.5)), '+x': ((-0.6, 0.6, 0.8, 2.5),), '-x': ((-0.6, 0.6, 0.8, 2.5),), '+y': ((-1.6, 1.6, 0.8, 2.5),)})
        with m.wall('-y', D / 2):
            bdoor(m, 0); awin(m, -1.42, 1.5, 0.62, 0.9); awin(m, 1.42, 1.5, 0.62, 0.9)
            m.lantern(0.78, -0.38, 1.95, s=0.9, col=BRASS_D, arm=0.32, mat='srf_brass')
        with m.wall('+y', D / 2):
            awin(m, -1.0, 1.5, 0.66, 0.9); awin(m, 1.0, 1.5, 0.66, 0.9)
        for f in ('+x', '-x'):
            with m.wall(f, W / 2):
                awin(m, 0, 1.5, 0.66, 0.9)
        k = mansard(m, W, D, H, 1.15, 0.62, cap=0.22)
        dormer(m, 0, -1.62, H + 0.12, '-y'); dormer(m, 0, 1.62, H + 0.12, '+y')
        dormer(m, 2.2, 0, H + 0.12, '+x', w=0.7); dormer(m, -2.2, 0, H + 0.12, '-x', w=0.7)
        kz = k + 0.12
        m.lathe([(1.12, -0.12), (1.12, 0.12), (0.95, 0.2)], (0, 0, kz), BRASS_D, 'srf_brass', seg=16)

        def kp(p, n):
            v = p.z / 1.4
            a = math.atan2(p.y, p.x)
            g = sm(0.45, 1.0, 0.6 * ns(math.cos(a) * 2, math.sin(a) * 2, p.z * 1.5) + 0.8 * (1 - v) ** 3 + 0.2)
            return mul(mix(mix('#d9804a', COPPER_D, 0.35 * (1 - v)), VERDI, g * 0.55), 0.88 + 0.3 * v)
        m.part('kettle', (0, 0, kz + 0.08), COPPER, 'srf_brass', s=(1.34, 1.2, 1.25), paint=kp)
        m.lathe([(1.2, 0.0), (1.25, 0.06), (1.2, 0.12)], (0, 0, kz + 0.52), BRASS, 'srf_brass', seg=16, squash=(1.12, 1.0))
        m.part('knob', (0, 0, kz + 1.8), BRASS_L, 'srf_brass', s=1.5)
        for s in (-1, 1):
            m.lathe([(0.13, 0), (0.13, 0.1), (0, 0.12)], (0, s * 1.0, kz + 1.02), BRASS_L, 'srf_brass', seg=7, rot=(-90 * s, 0, 0))
        m.sweep([(0, 1.08 * math.cos(q), kz + 1.0 + 1.55 * math.sin(q) ** 0.8) for q in [math.pi * i / 10 for i in range(11)]], m.oct(0.17, 0.13, 0.04), '#3c3436', 'srf_brass', up=(1, 0, 0))
        m.tube([(0.95, 0, kz + 0.45), (1.5, 0, kz + 0.66), (1.72, 0, kz + 1.15), (2.1, 0, kz + 1.55)], 0.24, '#d9804a', 'srf_brass', seg=8, scale=[1.3, 0.95, 0.72, 0.62])
        m.tube([(2.05, 0, kz + 1.5), (2.2, 0, kz + 1.65)], 0.2, BRASS_L, 'srf_brass', seg=8)
        pipe(m, [(-2.32, 1.35, 0.0), (-2.32, 1.35, 3.0), (-1.75, 1.0, 3.75), (-1.35, 0.5, kz + 0.35), (-0.95, 0.2, kz + 0.35)], 0.09)
        m.part('valve', (-2.46, 1.35, 1.35), RED, 'srf_brass', rot=(0, -90, 0), s=0.5)

    @model('bld_house_brassborn_b', **brass)
    def _(m):
        """A crow-stepped gable under a pressure gauge that says how much is left in the larder. It has been in the red for years."""
        W, D, H = 4.2, 3.4, 3.0
        bricks(m, W, D, 0, H, foot=0.45, n=6, avoid={'-y': ((-0.8, 0.8, 0, 2.7), (-1.9, -1.0, 0.8, 2.5), (1.0, 1.9, 0.8, 2.5)), '+x': ((-1.4, 1.4, 0.8, 2.5),), '-x': ((-1.4, 1.4, 0.8, 2.5),), '+y': ((-0.7, 0.7, 0.8, 2.5),)})
        rh = 2.0
        for f in ('-y', '+y'):
            with m.wall(f, D / 2 + 0.06):
                st = [(-W / 2 - 0.1, H - 0.1)]
                n = 4
                for i in range(n):
                    x1 = W / 2 + 0.1 - i * 0.53
                    z1 = H + 0.42 + i * 0.55
                    x0 = -x1
                    zb = H - 0.1 if i == 0 else H + 0.42 + (i - 1) * 0.55
                    m.panel(x0, x1, zb, z1, BRICK[0], 'srf_brick', hue=BRICK[1], bulge=0.0, step=0.7)
                    bk = [(x0, 0.4, zb), (x0, 0.4, z1), (x1, 0.4, z1), (x1, 0.4, zb)]
                    m.poly(bk, BRICK[1], 'srf_brick')
                    for s in (-1, 1):
                        q = [(s * x1, 0, zb), (s * x1, 0.4, zb), (s * x1, 0.4, z1), (s * x1, 0, z1)]
                        m.poly(q[::s], BRICK[1], 'srf_brick')
                        a, b = (x1 - 0.62, x1 + 0.09) if s > 0 else (-x1 - 0.09, -x1 + 0.62)
                        if i < n - 1:
                            m.boss(a, b, z1, z1 + 0.13, 0.5, STONE[2], 'srf_stone_smooth', y=0.44, ch=0.04, back=True)
                    if i == n - 1:
                        m.boss(-x1 - 0.1, x1 + 0.1, z1, z1 + 0.15, 0.52, STONE[2], 'srf_stone_smooth', y=0.45, ch=0.04, back=True)
        with m.wall('-y', D / 2 + 0.06):
            gauge(m, 0, H + 0.62, 0.72, deg=55)
        with m.wall('+y', D / 2 + 0.06):
            port(m, 0, H + 0.6, r=0.4)
        for s in (-1, 1):
            a, b = (s * (W / 2 + 0.24), H - 0.12), (0, H + rh)
            y0, y1 = -D / 2 + 0.3, D / 2 - 0.3
            q = ((a[0], y0, a[1]), (a[0], y1, a[1]), (0, y1, b[1]), (0, y0, b[1]))
            m.seamed(q if s > 0 else (q[1], q[0], q[3], q[2]), COPPER, COPPER_D, VERDI, VERDI_L, wet=0.55)
            m.sweep([(a[0], y0, a[1]), (a[0], y1, a[1])], m.oct(0.15, 0.13, 0.03), BRASS_D, 'srf_brass')
        m.sweep([(0, -D / 2 + 0.3, H + rh), (0, D / 2 - 0.3, H + rh)], m.oct(0.24, 0.16, 0.05), BRASS, 'srf_brass')
        with m.wall('-y', D / 2):
            bdoor(m, 0, col='#8c3a2a'); awin(m, -1.38, 1.5, 0.6, 0.9); awin(m, 1.38, 1.5, 0.6, 0.9)
        with m.wall('+y', D / 2):
            awin(m, 0, 1.5, 0.7, 0.9)
        for f in ('+x', '-x'):
            with m.wall(f, W / 2):
                for x in (-0.85, 0.85):
                    awin(m, x, 1.5, 0.62, 0.9)
        # a skylight each side, a pair of flues, a gear that is only there because it was left over
        for s in (-1, 1):
            with m.at((s * 1.2, -0.35 * s, H + 0.86), rot=(0, s * 43, 0)):
                m.box((0.85, 0.8, 0.14), (0, 0, 0.05), BRASS_D, 'srf_brass', ch=0.03)
                m.poly([(-0.33, -0.31, 0.135), (0.33, -0.31, 0.135), (0.33, 0.31, 0.135), (-0.33, 0.31, 0.135)], '#ffc66e', 'glow_warm')
                m.box((0.7, 0.05, 0.05), (0, 0, 0.14), BRASS_D, 'srf_brass', ch=0.0); m.box((0.05, 0.66, 0.05), (0, 0, 0.14), BRASS_D, 'srf_brass', ch=0.0)
        stack(m, 0.95, 0.95, H + 0.4, 5.75, r=0.22); stack(m, 0.45, 1.05, H + 0.7, 5.4, r=0.17, hot=False)
        with m.wall('+x', W / 2 + 0.1):
            gear(m, 'gear12', (0, -0.05, 2.55), 0.42, rot=(90, 0, 0))
        pipe(m, [(-2.2, -1.3, 0), (-2.2, -1.3, 2.3), (-2.2, -0.6, 2.75), (-2.2, 1.2, 2.75)], 0.085)
        m.part('valve', (-2.34, -1.3, 1.3), BRASS_L, 'srf_brass', rot=(0, -90, 0), s=0.48)
        for i, (y, z) in enumerate(((0.9, 0), (0.45, 0), (0.68, 0.42))):
            m.lathe([(0.215, 0.0), (0.2, 0.05), (0.2, 0.38), (0.215, 0.41), (0.18, 0.42), (0, 0.4)], (2.42, y - 1.9, z), ('#b9bcc0', RED, TEAL)[i], 'srf_brass', seg=9)

    @model('bld_house_brassborn_c', **brass)
    def _(m):
        """A house grown round the biggest tin anyone ever opened. The lid never went back on."""
        W, D, H = 4.5, 3.1, 2.7
        with m.at((0, 0.05, 0)):
            bricks(m, W, D, 0, H, foot=0.45, n=6, avoid={'-y': ((-0.8, 0.8, 0, 2.7), (-1.9, -1.0, 0.8, 2.5), (1.0, 1.9, 0.8, 2.5)), '+x': ((-0.6, 0.6, 0.8, 2.5),), '-x': ((-0.6, 0.6, 0.8, 2.5),), '+y': ((-1.6, 1.6, 0.8, 2.5),)})
            with m.wall('-y', D / 2):
                bdoor(m, 0, col='#3f6f4a'); awin(m, -1.45, 1.45, 0.62, 0.86); awin(m, 1.45, 1.45, 0.62, 0.86)
            with m.wall('+y', D / 2):
                awin(m, -1.2, 1.45, 0.66, 0.86); awin(m, 1.2, 1.45, 0.66, 0.86)
            for f in ('+x', '-x'):
                with m.wall(f, W / 2):
                    awin(m, 0, 1.45, 0.66, 0.86)
            # a hipped copper skirt round the tin
            mansard(m, W, D, H, 0.75, 0.85, cap=0, over=0.3)
            m.poly([(-1.4, -0.8, H + 0.74), (1.4, -0.8, H + 0.74), (1.4, 0.8, H + 0.74), (-1.4, 0.8, H + 0.74)], VERDI, 'srf_copper')
        TIN = '#c9ced2'
        z = H + 0.45
        rr = 1.42
        with m.at((0, 0.05, z), s=(1.2, 1.0, 1.0)):
            p = [(rr, 0), (rr + 0.06, 0.05), (rr, 0.12), (rr, 0.24), (rr + 0.045, 0.3), (rr, 0.36), (rr, 1.52), (rr + 0.045, 1.58), (rr, 1.64), (rr, 1.76), (rr + 0.07, 1.82), (rr + 0.07, 1.92), (rr - 0.04, 1.95), (rr - 0.1, 1.9), (rr - 0.1, 1.55, '#8a8f94'), (0.0, 1.55, '#a83a24')]
            m.lathe(p, (0, 0, 0), TIN, 'srf_brass', seg=20)
            m.lathe([(rr + 0.012, 0.4), (rr + 0.02, 0.62, '#c8402c'), (rr + 0.02, 1.27, '#c8402c'), (rr + 0.012, 1.48)], (0, 0, 0), CREAM, 'srf_stone_smooth', seg=20)
            # what was in it: tomatoes, by the look of the roof garden
            for i in range(9):
                a = i * 2.4
                q = 0.25 + 0.95 * math.sqrt(i / 9)
                m.lathe([(0.33, 0), (0.3, 0.14), (0.16, 0.25), (0, 0.24, '#5f7a34')], (math.cos(a) * q, math.sin(a) * q, 1.55), '#d8452c', 'srf_stone_smooth', seg=8)
        for a in (-90, -18, 54, 126, 198):
            q = math.radians(a)
            with m.at((math.cos(q) * rr * 1.2, 0.05 + math.sin(q) * rr, z), rz=math.degrees(math.atan2(math.sin(q) / 1.0, math.cos(q) / 1.2 / 1.2 * 1.2)) + 90):
                port(m, 0, 0.94, r=0.27, y=0.02)
        # the lid, leaning back on its hinge, the ring still up
        with m.at((0, 1.4, z + 1.9), rot=(66, 0, 0)):
            m.part('lid', (0, 1.35, 0), TIN, 'srf_brass', s=(1.38, 1.16, 1.2), edge=0.1)
            m.part('ring', (0, 0.72, 0.26), '#aab0b5', 'srf_brass', rot=(70, 0, 0), s=1.05)
            m.box((0.24, 0.5, 0.08), (0, 0.98, 0.1), '#aab0b5', 'srf_brass', ch=0.02)
        for s in (-1, 1):
            m.beam((s * 0.9, 0.95, z + 1.9), (s * 0.95, 1.72, z + 3.2), 0.07, 0.07, BRASS, 'srf_brass', ch=0.015)
        stack(m, -1.95, 0.95, H + 0.1, 5.2, r=0.2)
        pipe(m, [(2.35, 1.2, 0), (2.35, 1.2, 2.9), (1.75, 0.75, 3.5)], 0.09)
        m.part('valve', (2.49, 1.2, 1.35), RED, 'srf_brass', rot=(0, 90, 0), s=0.48)

    # ============================================================ the emporium is a till, 9.6 x 7.3
    def till(m, green=False, flags=(), door=TEAL):
        W, D, cy, H = 8.5, 5.6, 0.55, 2.95
        with m.at((0, cy, 0)):
            bricks(m, W, D, 0, H, foot=0.5, n=9, avoid={'-y': ((-4.2, 4.2, 0.5, 2.9),), '+x': ((-2, 2, 0.8, 2.6),), '-x': ((-2, 2, 0.8, 2.6),), '+y': ((-3.2, 3.2, 0.8, 2.6),)})
            with m.wall('-y', D / 2):
                bdoor(m, 0, w=1.35, h=2.05, arch=0.24, z=0.16, col=door)
                for s in (-1, 1):
                    m.window(s * 2.55, 1.72, 2.3, 1.45, frame=BRASS, mat='srf_brass', lintel=BRASS_L, sill=STONE[2], mull=(4, 2), bar=BRASS_D, curtain=None, fw=0.14)
                    for i in range(5):       # tins in the window
                        m.lathe([(0.13, 0), (0.13, 0.32), (0, 0.32)], (s * 2.55 - 0.9 + i * 0.45, -0.17, 1.0), ('#b9bcc0', RED, TEAL, BRASS, CREAM)[i], 'srf_brass', seg=6)
            with m.wall('+y', D / 2):
                for x in (-2.7, 0, 2.7):
                    awin(m, x, 1.65, 0.8, 1.0)
            for f in ('+x', '-x'):
                with m.wall(f, W / 2):
                    for x in (-1.4, 1.4):
                        awin(m, x, 1.65, 0.8, 1.0)
            # the brass shelf the register stands on
            for f, span, off in (('-y', W, D / 2), ('+y', W, D / 2), ('+x', D, W / 2), ('-x', D, W / 2)):
                with m.wall(f, off):
                    m.boss(-span / 2 - 0.26, span / 2 + 0.26, H, H + 0.3, 0.26, BRASS, 'srf_brass', ch=0.08)
                    m.boss(-span / 2 - 0.12, span / 2 + 0.12, H - 0.14, H, 0.14, BRASS_D, 'srf_brass', ch=0.04)
        z0 = H + 0.3
        # profile of the machine, front to back: a lip, the keyboard slope, the upright, the round shoulder, the back
        yf, yb = cy - D / 2 - 0.05, cy + D / 2 + 0.05
        hw = W / 2 - 0.02
        k0, k1 = Vector((0, yf + 0.1, z0 + 0.42)), Vector((0, yf + 2.45, z0 + 1.75))
        prof = [(yf - 0.02, z0), (yf - 0.02, z0 + 0.34), (k0.y, k0.z), (k1.y, k1.z), (k1.y + 0.05, k1.z + 1.0)]
        N = 6
        cyb, rad = (k1.y + 0.05 + yb) / 2, (yb - k1.y - 0.05) / 2
        for i in range(1, N + 1):
            a = math.pi - math.pi * i / N
            prof.append((cyb + math.cos(a) * rad, k1.z + 1.0 + math.sin(a) * 1.05))
        prof.append((yb, z0))
        n = len(prof)

        def cu(k, v):
            def K(u, w):
                i = round(u * 16)
                g = sm(0.35, 1.0, 0.6 * ns((i // 2) * 2.7, k * 0.5 + w * 0.5, 2.0) + 0.4 * ns(u * 14, k * 0.9 + w, 2.0) + (0.2 if k > 6 else 0)) * (0.2 if k == 2 else 0.95 if green else 0.7) + (0.45 if green else 0)
                return mix(mix(COPPER, COPPER_D, 0.5 * ns(u * 8, k + w, 5)), VERDI, g)
            return K
        for k in range(n - 1):
            a, b = prof[k], prof[k + 1]
            ln = math.hypot(b[0] - a[0], b[1] - a[1])
            col = cu(k, 0) if k not in (0, 1) else BRASS
            if k == 2 and green:
                col = '#e9dcbc'
            at = len(m.U)
            m.sheet(lambda u, v: (-hw + 2 * hw * u, a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v), 16 if k > 1 else 4, 2 if ln > 1.2 else 1, 8.4, ln, col, 'srf_copper' if k > 2 else 'srf_brass', uv0=(0, sum(math.hypot(prof[q + 1][0] - prof[q][0], prof[q + 1][1] - prof[q][1]) for q in range(k))))
            if k > 2:
                m.shuffle(at, 3)
        for s in (-1, 1):      # the cheeks: brass plates that follow the curve, a rolled edge round them
            pts = [(s * (hw + 0.02), p[0], p[1]) for p in prof]
            c = Vector((s * (hw + 0.02), cyb - 0.4, z0 + 0.6))
            m.emit([c] + pts, [[0, i + 1, i + 2] if s < 0 else [0, i + 2, i + 1] for i in range(n - 1)] + ([[0, n, 1]] if s < 0 else [[0, 1, n]]),
                   [[(q.y, q.z) for q in (c, c, c)]] * n, [[mul(BRASS_D, 1.05)] * 3] * n, 'srf_brass', False)
            # real UVs for the cheek
            for f in range(len(m.U) - n, len(m.U)):
                m.U[f] = [(m.V[i].y, m.V[i].z) for i in m.F[f]]
            m.sweep([(s * (hw + 0.02), p[0], p[1]) for p in prof], m.oct(0.22, 0.2, 0.05), BRASS, 'srf_brass', up=(s, 0, 0))
            with m.wall('+x' if s > 0 else '-x', hw + 0.05):
                port(m, s * (cyb + 0.1) , z0 + 1.65, r=0.62)
                for i in range(6):
                    a = TAU * i / 6
                    m.lathe([(0.07, 0), (0.05, 0.05), (0, 0.06)], (s * (cyb + 0.1) + math.cos(a) * 0.95, 0, z0 + 1.65 + math.sin(a) * 0.95), BRASS_L, 'srf_brass', seg=5, rot=(90, 0, 0))
        # ribs over the shoulder
        for i in range(1, 7):
            x = -hw + 2 * hw * i / 7
            m.sweep([(x, p[0], p[1]) for p in prof[4:]], m.rect(0.07, 0.09), mix(VERDI, COPPER, 0.3), 'srf_copper', up=(1, 0, 0), smooth=False)
        # the keys
        e = (k1 - k0); ln = e.length; e = e.normalized(); ang = math.degrees(math.atan2(e.z, e.y)); nr = Vector((0, -e.z, e.y))
        KC = (CREAM, CREAM, '#ffc66e', CREAM, TEAL, CREAM, CREAM, '#ffc66e', RED)
        for j in range(4):
            for i in range(9):
                x = -3.2 + i * 0.8
                p = k0 + e * (0.38 + j * 0.62) + nr * 0.03
                c = TEAL if i == 0 else RED if i == 8 and j < 2 else '#ffc66e' if m.r.random() < 0.24 else ('#3f4a52' if green else CREAM)
                g = c == '#ffc66e'
                with m.at((x, p.y, p.z), rot=(ang, 0, 0)):
                    m.lathe([(0.27, 0), (0.27, 0.13), (0.22, 0.17)], (0, 0, 0), BRASS_L, 'srf_brass', seg=8)
                    m.lathe([(0.22, 0.15), (0.0, 0.19)], (0, 0, 0), c, 'glow_warm' if g else 'srf_stone_smooth', seg=8)
        # the upright: a glass window over the keys, and the flags behind it
        with m.wall('-y', -(k1.y + 0.03)):
            zc = k1.z + 0.52
            m.poly([(-3.3, -0.06, zc - 0.32), (3.3, -0.06, zc - 0.32), (3.3, -0.06, zc + 0.32), (-3.3, -0.06, zc + 0.32)], '#ffc66e', 'glow_warm')
            for zz in (zc - 0.36, zc + 0.36):
                m.boss(-3.5, 3.5, zz - 0.07, zz + 0.07, 0.16, BRASS, 'srf_brass', ch=0.03)
            for i in range(9):
                x = -3.4 + 6.8 * i / 8
                m.boss(x - 0.06, x + 0.06, zc - 0.3, zc + 0.3, 0.14, BRASS_D, 'srf_brass', ch=0.02, grain='z')
        top = k1.z + 1.0 + 1.05
        for x, t, w, tl, c, ink in flags:
            m.boss(x - 0.95, x + 0.95, top - 0.12, top + 0.12, 0.42, BRASS, 'srf_brass', y=cyb + 0.21, ch=0.05, back=True)
            flagsign(m, x, cyb, top + 0.42, t, w, c, ink, tl, s=1.12)
        # the crank, on the right, where a till has it
        with m.at((hw + 0.12, cyb - 1.35, z0 + 0.95)):
            m.lathe([(0.34, 0), (0.34, 0.1), (0.2, 0.16), (0.2, 0.3), (0, 0.3)], (0, 0, 0), BRASS_L, 'srf_brass', seg=10, rot=(0, 90, 0))
            m.beam((0.24, 0, 0), (0.24, -0.5, 1.35), 0.12, 0.22, BRASS, 'srf_brass', ch=0.04)
            m.lathe([(0.1, 0), (0.17, 0.1), (0.17, 0.34), (0.1, 0.42), (0, 0.42)], (0.24, -0.5, 1.3), RED, 'srf_stone_smooth', seg=9)
        # the drawer, left open: the shop counter
        for s in (-1, 1):
            with m.at((s * 2.6, -2.9, 0)):
                m.boss(-1.45, 1.45, 0.0, 0.78, 0.6, BRASS_D, 'srf_brass', y=0.55, ch=0.05, back=True)
                m.boss(-1.55, 1.55, 0.72, 0.86, 0.8, BRASS, 'srf_brass', y=0.62, ch=0.04, back=True)
                m.lathe([(0.05, 0), (0.11, 0.04), (0.11, 0.1), (0, 0.13)], (0, -0.06, 0.45), BRASS_L, 'srf_brass', seg=8, rot=(90, 0, 0))
                for i in range(5):
                    c = (BRASS_L, '#c98a5a', '#d3d6da', BRASS_L, '#c98a5a')[i]
                    h = (0.3, 0.2, 0.26, 0.16, 0.34)[i]
                    m.lathe([(0.2, 0), (0.2, h), (0.16, h + 0.02), (0, h + 0.01)], (-1.1 + i * 0.55, 0.2, 0.86), c, 'srf_brass', seg=9)
        stack(m, 3.1, cyb + 0.9, z0 + 1.6, z0 + 4.9, r=0.3)
        pipe(m, [(-4.38, 2.9, 0), (-4.38, 2.9, 3.6), (-4.38, 2.2, 4.1)], 0.13)
        m.part('valve', (-4.56, 2.9, 1.5), RED, 'srf_brass', rot=(0, -90, 0), s=0.7)

    @model('bld_store_brassborn', **brass)
    def _(m):
        """Gearhold's emporium, built as a cash register: keys you can walk past, a drawer for a counter, the price on top."""
        till(m, flags=((-2.35, 't_sale', 1.6, -5, RED, CREAM), (0.0, 't_499', 1.55, 2, CREAM, RED), (2.35, 't_00', 1.55, 6, CREAM, '#3a2c20')))

    @model('bld_store_brassborn_b', **brass)
    def _(m):
        """The older make: copper gone wholly green, an ivory keyboard with dark keys, one flag stuck half up."""
        till(m, green=True, door='#8c3a2a', flags=((-1.6, 't_50', 1.5, 4, '#e8b83a', '#6a1c14'), (1.7, 't_sale', 1.6, -14, RED, CREAM)))

    # ============================================================ Gearhold: the counting engine, 10.3 x 6.6
    @model('bld_capital_brassborn', **brass)
    def _(m):
        """The Tally Engine. It counts every item in Gearhold and has never once agreed with the shelves."""
        def terrace(w, d, z0, z1, cy, n, foot=0.0):
            with m.at((0, cy, 0)):
                for f, span, off in (('-y', w, d / 2), ('+y', w, d / 2), ('+x', d, w / 2), ('-x', d, w / 2)):
                    with m.wall(f, off):
                        s = span / 2
                        m.panel(-s, s, z0, z1, STONE[1] if z0 == 0 else BRICK[0], 'srf_stone_smooth' if z0 == 0 else 'srf_brick', hue=STONE[3] if z0 == 0 else BRICK[1], bulge=0.0, step=0.9, stain=0.15)
                        if z0 == 0:
                            z, j = 0.0, 0
                            while z < z1 - 0.05:
                                k = max(2, round(span / 1.65)); sh = 0.5 * (j % 2)
                                for i in range(k + (j % 2)):
                                    a, b = max(-s, -s + (i - sh) * span / k), min(s, -s + (i + 1 - sh) * span / k)
                                    m.boss(a + 0.015, b - 0.015, z + 0.015, z + z1 / 2 - 0.015, 0.07, m.r.choice(STONE), 'srf_stone_smooth', ch=0.045, wob=0.008)
                                z += z1 / 2; j += 1
                        m.boss(-s - 0.16, s + 0.16, z1 - 0.02, z1 + 0.16, 0.18, STONE[2], 'srf_stone_smooth', ch=0.05)
                m.poly([(-w / 2, -d / 2, z1 + 0.12), (w / 2, -d / 2, z1 + 0.12), (w / 2, d / 2, z1 + 0.12), (-w / 2, d / 2, z1 + 0.12)], STONE[3], 'srf_stone_smooth')
        terrace(9.9, 5.9, 0, 1.1, 0.25, 8)
        # the stairs up to the gate
        for i in range(4):
            m.box((3.0 - 0.0 * i, 0.42, 0.28 * (4 - i)), (0, -2.75 - 0.0 + (-0.42) * (i - 0) + 0.0, 0.14 * (4 - i)), m.r.choice(STONE), 'srf_stone_smooth', ch=0.05)
        with m.at((0, 0.55, 0)):
            W, D = 7.6, 4.6
            with m.at((0, 0, 1.2)):
                bricks(m, W, D, 0, 4.3, foot=0.35, n=8, band=(2.75,), avoid={'-y': ((-3.8, 3.8, 0, 4.3),), '+y': ((-3, 3, 0.8, 4.2),), '+x': ((-1.8, 1.8, 0.8, 4.2),), '-x': ((-1.8, 1.8, 0.8, 4.2),)})
                with m.wall('+y', D / 2):
                    for x in (-2.4, 0, 2.4):
                        awin(m, x, 1.6, 0.8, 1.15); port(m, x, 3.45, r=0.36)
                for f in ('+x', '-x'):
                    with m.wall(f, W / 2):
                        for x in (-1.15, 1.15):
                            awin(m, x, 1.6, 0.8, 1.15)
                        port(m, 0, 3.45, r=0.42)
                with m.wall('-y', D / 2):
                    # the gate
                    m.door(0, 0, 1.9, 2.0, col=TEAL, frame=STONE[2], arch=0.34, planks=6, strap=BRASS, knob=BRASS_L, frame_mat='srf_stone_smooth', metal='srf_brass', mat='srf_brass', fw=0.32, pane=False, steps=0, d=0.3)
                    for s in (-1, 1):
                      with m.at((0, -0.06, 0)):
                        m.window(s * 0.45, 1.35, 0.42, 0.5, frame=BRASS, mat='srf_brass', mull=(1, 1), sill=None, curtain=None, fw=0.07, d=0.13)
                    # the count: five drums in a brass frame, lit from inside
                    m.boss(-3.0, 3.0, 2.85, 4.2, 0.42, BRASS_D, 'srf_brass', ch=0.09)
                    for zz in (2.88, 4.1):
                        m.boss(-3.12, 3.12, zz - 0.06, zz + 0.14, 0.56, BRASS, 'srf_brass', ch=0.05)
                    for i, dg in enumerate(('t_d0', 't_d0', 't_d7', 't_d3', 't_d9')):
                        x = -2.24 + i * 1.12
                        def drum(u, v, x=x):
                            a = -1.15 + 2.3 * v
                            return (x - 0.47 + 0.94 * u, -0.30 - 0.34 * math.cos(a), 3.52 + 0.5 * math.sin(a))
                        m.sheet(drum, 1, 6, 0.94, 1.1, lambda u, v: mul(CREAM, 0.72 + 0.34 * math.sin(math.pi * v)), 'srf_stone_smooth')
                        m.text(dg, x, 3.5, RED if i == 4 else '#3a2c20', 'srf_stone_smooth', y=-0.655, s=0.9)
                    for i in range(6):
                        x = -2.8 + i * 1.12
                        m.boss(x - 0.07, x + 0.07, 2.95, 4.08, 0.6, BRASS, 'srf_brass', ch=0.04, grain='z')
                    for s in (-1, 1):
                        m.lantern(s * 1.55, -0.45, 1.6, s=1.2, col=BRASS_D, arm=0.4, mat='srf_brass')
                    m.part('finial', (0, -0.36, 4.3), BRASS_L, 'srf_brass', s=0.6)
            # the works, out on the roof where everyone can see them turn
            zt = 5.5
            m.seamed(((-W / 2, -D / 2, zt + 0.05), (W / 2, -D / 2, zt + 0.05), (W / 2, D / 2, zt + 0.05), (-W / 2, D / 2, zt + 0.05)), COPPER, COPPER_D, VERDI, VERDI_L, wet=1.0, ribs=False)
            for f, span, off in (('-y', W, D / 2), ('+y', W, D / 2), ('+x', D, W / 2), ('-x', D, W / 2)):
                with m.wall(f, off + 0.05):
                    m.boss(-span / 2 - 0.2, span / 2 + 0.2, zt - 0.1, zt + 0.32, 0.2, STONE[2], 'srf_stone_smooth', y=0.25, ch=0.06, back=True)
            gear(m, 'gear18', (-0.75, 0.15, zt + 0.5), 1.95, col=BRASS, h=0.9)
            gear(m, 'gear12', (1.95, 0.55, zt + 0.62), 1.02, col='#c4704a', h=1.3)
            gear(m, 'gear8', (2.55, -1.02, zt + 0.5), 0.78, col=BRASS_L, h=1.0)
            m.lathe([(0.3, 0), (0.3, 0.6), (0.2, 0.7), (0.2, 1.0), (0, 1.0)], (1.95, 0.55, zt + 0.1), IRON_L, 'srf_brass', seg=8)
            m.lathe([(0.2, 0), (0.2, 0.9), (0, 0.9)], (2.55, -1.02, zt + 0.1), IRON_L, 'srf_brass', seg=8)
            m.lathe([(0.75, 0.0), (0.75, 0.5), (0.68, 0.6)], (-0.75, 0.15, zt + 0.5), BRICK[0], 'srf_brick', seg=12)
            for i in range(6):
                a = TAU * (i + 0.5) / 6
                m.beam((-0.75 + math.cos(a) * 0.62, 0.15 + math.sin(a) * 0.62, zt + 1.05), (-0.75 + math.cos(a) * 0.62, 0.15 + math.sin(a) * 0.62, zt + 1.75), 0.11, 0.11, BRASS, 'srf_brass', ch=0.02)
            m.lathe([(0.5, 1.05), (0.5, 1.7)], (-0.75, 0.15, zt), '#ffc66e', 'glow_warm', seg=12)
            cdome(m, (-0.75, 0.15, zt + 1.8), 0.86, 0.85, seg=8, n=4, finial=0.75)
        # the two towers at the front corners
        for s in (-1, 1):
            tx, ty = s * 4.05, -1.35
            with m.at((tx, ty, 0)):
                m.lathe([(1.04, 1.1), (0.92, 1.45), (0.9, 5.3), (1.06, 5.5), (1.06, 5.7)], (0, 0, 0), BRICK[0], 'srf_brick', seg=12)
                for z in (1.3, 3.4, 5.55):
                    m.lathe([(1.0, z - 0.12), (1.12, z - 0.06), (1.12, z + 0.08), (0.9, z + 0.14)], (0, 0, 0), STONE[2], 'srf_stone_smooth', seg=12)
                for a in (0, 90 * s):
                    with m.at((0, 0, 0), rz=a):
                        with m.at((0, -0.9, 0)):
                            awin(m, 0, 2.35, 0.42, 0.95, mull=(1, 3), arch=0.12)
                            port(m, 0, 4.5, r=0.26)
                cdome(m, (0, 0, 5.75), 1.05, 1.25, seg=9, n=4, finial=1.0)
        # flues and pipes round the back
        stack(m, -2.7, 2.35, 5.3, 8.6, r=0.34); stack(m, -1.85, 2.5, 5.3, 8.0, r=0.26, hot=False); stack(m, 2.9, 2.35, 5.3, 8.2, r=0.3)
        for s in (-1, 1):
            pipe(m, [(s * 4.55, 2.5, 1.1), (s * 4.55, 2.5, 3.4), (s * 4.2, 2.0, 4.0), (s * 3.8, 2.0, 4.0)], 0.16)
            pipe(m, [(s * 4.3, 1.1, 1.1), (s * 4.3, 1.1, 2.4), (s * 3.9, 1.1, 2.8)], 0.11, col=BRASS)
            m.part('valve', (s * 4.74, 2.5, 2.2), RED, 'srf_brass', rot=(0, 90 * s, 0), s=0.8)
