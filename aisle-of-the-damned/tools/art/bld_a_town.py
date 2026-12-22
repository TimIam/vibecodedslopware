"""Brindlemarket: the shop, the guild hall (and bank), the smithy and the town gate. Called by bld_a.py."""
import math
from bldkit import mix, mul, ns, sm, TAU
from mathutils import Vector
from bld_a_hearth import posts, rails, brace, base, hatch, rope, OAK, OAK2, OAK3, STONE, LIME, LIME2, GREEN, RED, CREAM, GOLD, CRUST, CRUST2, FLOWERS
from bld_a_brass import gauge

ASH = ('#c9bda6', '#b8ab94', '#d6cbb6', '#a89c88')
CLAY = ('#b8583a', '#a64a30', '#c66a46', '#96432e', '#bf6240')
PLUM = ('#8a5648', '#7a4a40', '#9a6452', '#6c4038', '#935c4a')
SLATE = ('#5f6b7d', '#525d6e', '#6d7a8c', '#495363', '#66727c')
BRICK = ('#a4573c', '#934a34', '#b36748', '#87432f')
BRASS, BRASS_D, BRASS_L = '#d29a42', '#9c6d2c', '#ebbb5a'
IRON, IRON_L = '#4d4c52', '#77767e'
KRAFT, KRAFT2 = '#c99a5e', '#b3854c'


def tiles(m, quad, cols, mat, cv=0.6, wid=0.5, lip=0.05, moss='#76823f', mossy=0.2, under='#4a3626'):
    """A flat hip or pyramid face laid in overlapping courses. quad: bottom left, bottom right, top right, top left."""
    a, b, c, d = [Vector(p) for p in quad]
    n = (b - a).cross((c + d) / 2 - (a + b) / 2).normalized()
    ln = ((c + d) / 2 - (a + b) / 2).length
    k = max(2, round(ln / cv))
    R = m.r
    m.poly([a - n * 0.02, b - n * 0.02, c - n * 0.02, d - n * 0.02] if (c - d).length > 0.02 else [a - n * 0.02, b - n * 0.02, c - n * 0.02], under, 'srf_timber')
    W = (b - a).length
    for j in range(k):
        t0, t1 = j / k, (j + 1) / k
        l0, r0, l1, r1 = a.lerp(d, t0), b.lerp(c, t0), a.lerp(d, t1), b.lerp(c, t1)
        w0 = (r0 - l0).length
        q = max(1, round(w0 / wid))
        ed = sorted({0.0, 1.0} | {(i + 0.5 * (j % 2)) / q for i in range(q + 1) if 0.02 < (i + 0.5 * (j % 2)) / q < 0.98})
        for e, f in zip(ed, ed[1:]):
            o0, o1 = lip + R.uniform(-0.012, 0.018), lip + R.uniform(-0.012, 0.018)
            sl = R.uniform(-0.03, 0.02) / k
            A, B = l0.lerp(r0, e) + n * o0 + (l1 - l0) * sl, l0.lerp(r0, f) + n * o1 + (r1 - r0) * sl
            C, D = l1.lerp(r1, f) + n * 0.012, l1.lerp(r1, e) + n * 0.012
            base_ = m.tone(R.choice(cols), 0.09)
            base_ = mix(base_, moss, sm(0.1, 0.5, ns(A.x * 1.1, A.y * 1.1, A.z, 0.6) + 0.25 * (0.5 - t0)) * mossy)
            u0, u1 = e * w0 + (W - w0) / 2, f * w0 + (W - w0) / 2
            m.emit([A, B, C, D, l0.lerp(r0, e), l0.lerp(r0, f)], [[0, 1, 2, 3], [4, 5, 1, 0]], [[(u0, j * cv), (u1, j * cv), (u1, (j + 1) * cv), (u0, (j + 1) * cv)], [(u0, j * cv), (u1, j * cv), (u1, j * cv + .05), (u0, j * cv + .05)]],
                   [[mul(base_, 1.12)] * 2 + [mul(base_, 0.86)] * 2, [mul(base_, 0.6)] * 2 + [mul(base_, 0.95)] * 2], mat, False)


def pyramid(m, w, d, z, h, cols, mat, cv=0.6, wid=0.5, cap=None, over=0.25, top=0.0, **kw):
    """A four-sided roof with hip caps. top: half width of the flat at its crown."""
    a, b = w / 2 + over, d / 2 + over
    lo = [(-a, -b, z), (a, -b, z), (a, b, z), (-a, b, z)]
    hi = [(-top, -top, z + h), (top, -top, z + h), (top, top, z + h), (-top, top, z + h)]
    for i in range(4):
        j = (i + 1) % 4
        tiles(m, (lo[i], lo[j], hi[j], hi[i]), cols, mat, cv, wid, **kw)
        m.sweep([Vector(lo[i]) + Vector((0, 0, 0.03)), Vector(hi[i]) + Vector((0, 0, 0.05))], m.oct(0.2, 0.16, 0.05), cap or cols[1], mat, caps=True)
        m.sweep([Vector(lo[i]) - Vector((0, 0, 0.09)), Vector(lo[j]) - Vector((0, 0, 0.09))], m.oct(0.1, 0.18, 0.02), OAK3, 'srf_timber')
    m.poly([(p[0], p[1], z - 0.1) for p in lo][::-1], '#4a3626', 'srf_timber')


def blocks(m, w, d, z0, z1, mat='srf_stone_block', col='#ddd0b8', hue='#c2b59c', foot=0.6, n=8, skip=(), avoid=None, corner=True):
    """Ashlar walls on a plinth: a few proud blocks in the courses, dressed corners."""
    for f, span, off in (('-y', w, d / 2), ('+y', w, d / 2), ('+x', d, w / 2), ('-x', d, w / 2)):
        if f in skip:
            continue
        with m.wall(f, off):
            s = span / 2
            m.panel(-s, s, z0, z1, col, mat, hue=hue, bulge=0.0, stain=0.18, step=1.0, uvo=(m.r.randrange(6) * 0.4, 0))
            m.stones(n, -s + 0.5, s - 0.5, z0 + foot, z1 - 0.2, ASH, 'srf_stone_smooth', smin=0.36, smax=0.8, d=0.05, wob=0.008, avoid=list((avoid or {}).get(f, ())))
            if foot:
                m.boss(-s - 0.12, s + 0.12, z0, z0 + foot, 0.12, ASH[3], 'srf_stone_smooth', ch=0.06)
            if corner:
                for e in (-1, 1):
                    m.quoins(z1 - z0 - foot, e * (s + 0.04), z0 + foot, (ASH[1], ASH[3], ASH[0], '#b0a48e'), side=-e, h=0.8, a=0.62, b=0.4)


def band(m, w, d, z, h, out, col=ASH[2], mat='srf_stone_smooth', skip=()):
    for f, span, off in (('-y', w, d / 2), ('+y', w, d / 2), ('+x', d, w / 2), ('-x', d, w / 2)):
        if f not in skip:
            with m.wall(f, off):
                m.boss(-span / 2 - out, span / 2 + out, z, z + h, out, col, mat, ch=0.05, back=True)


def twin(m, x, z, w=0.55, h=1.3, arch=0.24):
    """A pair of round-headed lights under one hood."""
    for s in (-1, 1):
        m.window(x + s * (w / 2 + 0.08), z, w, h, frame=ASH[2], mat='srf_stone_smooth', mull=(1, 3), bar='#4a3d30', sill=None, curtain=None, arch=arch, fw=0.1)
    m.boss(x - w - 0.3, x + w + 0.3, z - h / 2 - 0.18, z - h / 2, 0.22, ASH[2], 'srf_stone_smooth', ch=0.04)
    m.boss(x - w - 0.26, x + w + 0.26, z + h / 2 + arch + 0.06, z + h / 2 + arch + 0.24, 0.2, ASH[0], 'srf_stone_smooth', ch=0.05)


def hook_tag(m, x, y, z, s=1.0, text='t_50', rz=0, col=GOLD):
    with m.at((x, y, z), rz=rz, s=s):
        m.part('tag', (0, 0.04, 0), col, 'srf_plaster', rot=(90, 0, 0), edge=0.1)
        m.text(text, 0, -0.3, '#a02a1c', 'srf_plaster', y=-0.07, s=1.5)
        with m.at((0, 0, 0), rz=180):
            m.text(text, 0, -0.3, '#a02a1c', 'srf_plaster', y=-0.07, s=1.5)
        rope(m, (0, 0, 0.7), (0, 0, 1.15), r=0.025)


def shop(m, roof, trim, stripes, sign):
    W, D, cy, Z = 8.7, 5.2, 0.7, 2.95
    with m.at((0, cy, 0)):
        for f, span, off in (('-y', W, D / 2), ('+y', W, D / 2), ('+x', D, W / 2), ('-x', D, W / 2)):
            with m.wall(f, off):
                s = span / 2
                m.panel(-s, s, 0, 0.95, BRICK[0], 'srf_brick', hue=BRICK[1], bulge=0.0, stain=0.2)
                m.boss(-s - 0.1, s + 0.1, 0.9, 1.04, 0.1, ASH[1], 'srf_stone_smooth', ch=0.03)
                m.panel(-s, s, 1.0, 3.25, LIME, 'srf_plaster', hue=LIME2, bulge=0.035, step=0.9)
                posts(m, (-s + 0.11, s - 0.11), 1.0, 3.15, w=0.24)
                rails(m, -s, s, (2.98,), h=0.24, d=0.1)
                if f[1] == 'x':
                    m.panel(-s, s, 3.1, 5.6, LIME, 'srf_plaster', hue=LIME2, top=lambda y: max(3.15, min(5.5, Z + 3.0 * (1 - abs(y) / 3.2) - 0.2)), step=0.65)
                    posts(m, (-0.85, 0.85), 1.05, 4.7, w=0.18); rails(m, -1.5, 1.5, (4.05,), h=0.17)
                    brace(m, -2.35, 1.2, -1.0, 2.85); brace(m, 2.35, 1.2, 1.0, 2.85)
                    m.window(0, 1.95, 0.95, 0.95, frame=OAK3, shut=trim, box=FLOWERS if f == '+x' else None)
                    m.window(0, 3.6, 0.62, 0.55, frame=OAK3, curtain=None, sill=None)
                    m.chips(-1.75 if f == '+x' else 1.6, 2.45, BRICK, mat='srf_brick', n=3)
                if f == '+y':
                    posts(m, (-2.6, -0.8, 0.8, 2.6), 1.05, 2.95, w=0.18)
                    m.window(-1.7, 1.95, 0.9, 0.9, frame=OAK3, shut=trim); m.window(1.7, 1.95, 0.9, 0.9, frame=OAK3, shut=trim)
                    m.door(0, 0.13, 0.95, 1.95, col=trim, frame=OAK3, pane=False)
                    m.chips(3.3, 1.5, BRICK, mat='srf_brick', n=3)
        S = m.Slope(9.7, 6.4, 3.0, sag=0.26, puff=0.03, wave=0.06, seed=51)
        m.slabs(S, (0, 0, Z), roof, 'srf_tile_clay', cv=0.8, courses=5, wid=0.6, ridge=roof[1], mossy=0.3, gone=0.003, slip=0.08, verge=OAK3)
    # the gable that looks at the street: bay window below, the grocer's bedroom above
    gx, gy, gw = -2.75, -2.55, 3.1
    for f, span, off in (('-y', gw, 0), ('+x', 1.0, gw / 2), ('-x', 1.0, gw / 2)):
        with m.at((gx, gy if f == '-y' else gy + 0.5, 0)):
            with m.wall(f, off):
                s = span / 2
                m.panel(-s, s, 0, 0.95, BRICK[0], 'srf_brick', hue=BRICK[1], bulge=0.0, stain=0.2)
                m.panel(-s, s, 0.95, 3.0, LIME, 'srf_plaster', hue=LIME2)
                posts(m, (-s + 0.1, s - 0.1), 0.95, 2.95, w=0.22)
    with m.at((gx, gy - 0.28, 0)):         # jettied front
        jx = gw / 2 + 0.12
        with m.wall('-y', 0):
            m.panel(-jx, jx, 2.9, 5.55, LIME2, 'srf_plaster', hue=LIME, top=lambda x: max(3.4, min(5.45, 3.5 + 2.45 * (1 - abs(x) / 2.05) - 0.18)), step=0.6)
            rails(m, -jx - 0.05, jx + 0.05, (2.92,), h=0.26, d=0.14); rails(m, -1.1, 1.1, (4.5,), h=0.16)
            posts(m, (-jx + 0.1, jx - 0.1), 3.0, 3.75, w=0.2); posts(m, (-0.68, 0.68), 3.05, 4.7, w=0.16)
            brace(m, -1.5, 3.1, -0.75, 4.35); brace(m, 1.5, 3.1, 0.75, 4.35)
            m.window(0, 3.82, 0.95, 0.95, frame=OAK3, shut=trim, box=FLOWERS)
        for s in (-1, 1):
            with m.wall('+x' if s > 0 else '-x', jx):
                q = sorted((0, 1.7 * s))
                m.panel(q[0], q[1], 2.9, 3.85, LIME2, 'srf_plaster', step=0.8)
            m.beam((s * (jx - 0.15), 0.28, 2.3), (s * (jx - 0.15), -0.02, 2.88), 0.13, 0.15, OAK2)
        G = m.Slope(4.7, 4.1, 2.45, sag=0.08, puff=0.03, wave=0.04, seed=53)
        m.slabs(G, (0, 1.95, 3.5), roof, 'srf_tile_clay', cv=0.8, courses=4, wid=0.6, rz=90, ridge=roof[1], mossy=0.2, gone=0.0, slip=0.06, verge=OAK3)
    with m.at((gx, gy, 0)):                # the bay
        bw, bo = 2.0, 0.55
        m.under(-0.98, 0.98, -0.54, 0.72, 0.07)
        p = [(-bw / 2, 0), (-bw / 2 + 0.35, -bo), (bw / 2 - 0.35, -bo), (bw / 2, 0)]
        for a, b in zip(p, p[1:]):
            c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0); ln = math.hypot(b[0] - a[0], b[1] - a[1])
            with m.at(c, rz=math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))):
                m.panel(-ln / 2, ln / 2, 0, 0.95, BRICK[2], 'srf_brick', bulge=0.0, stain=0.2)
                m.window(0, 1.72, ln - 0.1, 1.35, frame=OAK3, mull=(3 if ln > 1 else 1, 3), curtain=None, sill=None, fw=0.09, d=0.1)
        for z, g in ((0.95, 0.1), (2.44, 0.12)):
            m.poly([(q[0] * (1 + g), q[1] - (g if q[1] else -0.02), z + 0.12) for q in p], ASH[2] if z < 1 else trim, 'srf_stone_smooth')
            for a, b in zip(p, p[1:]):
                m.beam((a[0] * 1.03, a[1], z + 0.03), (b[0] * 1.03, b[1], z + 0.03), 0.2, 0.16, ASH[1] if z < 1 else OAK3, 'srf_stone_smooth' if z < 1 else 'srf_timber')
    # door and the long shop window under its awning
    with m.wall('-y', D / 2 - cy):
        m.door(0, 0.14, 1.2, 2.05, col=trim, frame=OAK3, planks=4)
        m.window(2.55, 1.85, 2.9, 1.35, frame=OAK3, mull=(6, 2), curtain=None, fw=0.13)
        for i in range(5):
            c = (('#d8432e', '#e25a3a'), ('#e8b83a', '#f0ca54'), ('#7fae4a', '#93bd58'))[i % 3]
            m.lathe([(0.12, 0), (0.12, 0.3), (0.05, 0.36), (0, 0.36)], (1.5 + i * 0.52, -0.15, 1.2), c[0], 'srf_plaster', seg=6)
        m.awning(2.55, 2.86, 3.7, 1.35, 0.6, stripes, n=9, posts=OAK2)
        m.lantern(-0.95, -0.3, 2.0, arm=0.28)
    for i, x in enumerate((1.4, 2.35, 3.3)):
        m.crate(x, -2.75, 0.3, 0.88, 0.7, 0.3, tilt=16, fill=(('#dd7a26', '#e88f36'), ('#7fae4a', '#93bd58'), ('#d8432e', '#e25a3a'))[i], n=(3, 2))
        m.box((0.8, 0.5, 0.32), (x, -2.7, 0.16), OAK2, 'srf_planks', ch=0.03)
    m.chimney(2.9, 2.0, 3.9, 6.7, 0.85, 0.85, BRICK, mat='srf_brick', body=BRICK[0], stones=4, stone_mat='srf_stone_smooth', cap=ASH[1])
    # the sign, on its own little stage over the door
    with m.at((1.35, -1.75, 3.95)):
        m.box((2.3, 1.5, 0.14), (0, 0.1, 0), OAK2, 'srf_planks', ch=0.03)
        for x in (-0.95, 0.95):
            m.beam((x, -0.5, -0.05), (x, 0.35, -0.75), 0.13, 0.15, OAK3); m.beam((x, 0.7, -0.05), (x, 0.7, -0.6), 0.13, 0.13, OAK3)
        sign(m)
    m.barrel(4.72, -0.4); m.barrel(4.75, 0.3, s=0.85); m.sack(4.72, 1.0, s=0.95, rz=20)
    m.crate(-4.75, 0.2, 0, 0.6, 0.8, 0.45, fill=('#b8c860', '#a8bc50'), n=(2, 3))


def paper_bag(m):
    """The weekly shop, two metres tall: a paper bag, a baguette, greens, a bottle, an apple on top."""
    k = 1.55
    with m.at((0, 0.1, 0.07), rz=8, rot=None):
        m.part('bag', (0, 0, 0), KRAFT, 'srf_plaster', s=k, paint=lambda p, n: mul(mix(KRAFT2, KRAFT, sm(0.0, 1.0, p.z)), 0.94 + 0.12 * math.sin(p.x * 9 + p.z * 2) * math.sin(p.z * 6)))
        m.part('baguette', (-0.4, 0.05, 1.0), CRUST, 'srf_plaster', rot=(4, -16, 0), s=(1.55, 1.55, 1.35), grad=(0.8, 1.15))
        m.part('baguette', (-0.12, 0.2, 1.0), CRUST2, 'srf_plaster', rot=(-6, -6, 0), s=(1.5, 1.5, 1.2), grad=(0.8, 1.15))
        m.part('bottle', (0.62, 0.12, 1.05), '#e9eef0', 'srf_plaster', rot=(0, 9, 0), s=1.5)
        for i in range(7):
            a = i * 0.9
            m.beam((0.12 + 0.08 * math.cos(a), 0.05 + 0.08 * math.sin(a), 1.5), (0.14 + 0.42 * math.cos(a), 0.05 + 0.34 * math.sin(a), 2.35 + 0.15 * math.sin(a * 2)), 0.05, 0.26, ('#6f9a3e', '#83ad4a', '#5c8436')[i % 3], 'srf_plaster', bow=(0, 0, 0.12), n=2, ch=0.0, scale=None)
        m.part('apple', (0.3, -0.3, 1.72), '#d8402c', 'srf_plaster', s=1.5, grad=(0.75, 1.2))
        # the smile on the front, stamped in red
        m.sweep([(0.42 * math.sin(a), -0.62 - 0.02 * math.cos(a), 0.95 - 0.34 * math.cos(a)) for a in [-1.0 + 2.0 * i / 6 for i in range(7)]], m.rect(0.05, 0.1), RED, 'srf_plaster', up=(0, -1, 0))
        for s in (-1, 1):
            m.lathe([(0.07, 0), (0.07, 0.03), (0, 0.035)], (s * 0.24, -0.6, 1.12), RED, 'srf_plaster', seg=6, rot=(90, 0, 0))


def milk_and_eggs(m):
    """A bottle as big as the grocer and three eggs in a cup of carton. The second shop front of Brindlemarket."""
    m.part('bottle', (-0.38, 0.1, 0.07), '#eef1ee', 'srf_plaster', s=(2.9, 2.9, 2.55), grad=(0.86, 1.08))
    m.lathe([(0.415, 0.0), (0.42, 0.06), (0.42, 0.5), (0.415, 0.56)], (-0.38, 0.1, 0.45), '#3f7fa0', 'srf_plaster', seg=14)
    m.lathe([(0.23, 0), (0.24, 0.1), (0.2, 0.2), (0, 0.22)], (-0.38, 0.1, 2.3), '#c8452f', 'srf_plaster', seg=10)
    m.box((1.15, 0.75, 0.34), (0.58, -0.05, 0.25), '#a8a294', 'srf_plaster', ch=0.08, taper=1.08)
    for i, (x, c) in enumerate(((0.26, '#ead2ae'), (0.6, '#f2ead8'), (0.93, '#d9b083'))):
        m.lathe([(0.0, 0), (0.17, 0.08), (0.215, 0.24), (0.17, 0.42), (0.08, 0.52), (0, 0.55)], (x, -0.05 + 0.04 * (i % 2), 0.3), c, 'srf_plaster', seg=9)


def register(model):
    shopmap = dict(remap={'srf_planks': 'srf_timber', 'srf_cloth': 'srf_plaster', 'srf_stone_rubble': 'srf_stone_smooth'}, dirt=0.4)

    # ============================================================ the shops of Brindlemarket, 10 x 8.1
    @model('town_store', **shopmap)
    def _(m):
        """Clay tiles, a gable to the street, and the sign nobody can miss: a bag of shopping taller than the shopkeeper."""
        shop(m, CLAY, '#3f7a6a', ('#c8452f', CREAM), paper_bag)
        hook_tag(m, -4.72, -3.35, 2.7, s=0.68)

    @model('town_store_b', **shopmap)
    def _(m):
        """The same street, the shop next door: plum tiles, blue shutters, milk and eggs."""
        shop(m, PLUM, '#3f6f96', ('#3f7fa0', CREAM), milk_and_eggs)
        hook_tag(m, -4.72, -3.35, 2.7, s=0.68, col='#e9dfc6')

    # ============================================================ the guild hall (and the bank), 11 x 10.2 x 13.8
    @model('town_guildhall', remap={'srf_planks': 'srf_timber', 'srf_cloth': 'srf_stone_smooth', 'srf_plaster': 'srf_stone_smooth'}, dirt=0.35)
    def _(m):
        """Ring for service. The bell on the tower is a counter bell; the columns unroll at the top like till receipts."""
        W, D, cy, H = 9.2, 6.8, 1.35, 4.8
        with m.at((0, cy, 0)):
            blocks(m, W, D, 0, H, n=4, avoid={'-y': ((-9, 9, 0, 9),), '+x': ((-2.8, 2.8, 1.0, 4.4),), '-x': ((-2.8, 2.8, 1.0, 4.4),), '+y': ((-3.6, 3.6, 1.0, 4.4),)})
            band(m, W, D, H - 0.12, 0.34, 0.2)
            for f in ('+x', '-x'):
                with m.wall(f, W / 2):
                    for x in (-1.75, 1.75):
                        twin(m, x, 2.75)
                    m.boss(-0.3, 0.3, 0, H - 0.1, 0.34, ASH[0], 'srf_stone_smooth', ch=0.06, grain='z')
            with m.wall('+y', D / 2):
                for x in (-2.7, 2.7):
                    twin(m, x, 2.75)
                m.door(0, 0.14, 1.1, 2.1, col='#7a4a2c', frame=ASH[2], frame_mat='srf_stone_smooth', arch=0.2, pane=False, metal='srf_brass', strap=BRASS_D, fw=0.24)
            S = m.Slope(D + 0.9, W + 0.9, 3.5, sag=0.1, puff=0.02, wave=0.03, seed=81)
            m.slabs(S, (0, 0, H + 0.12), SLATE, 'srf_shingle_slate', cv=0.6, courses=8, wid=0.95, rz=90, ridge='#7d8794', mossy=0.16, gone=0.006, slip=0.04, verge=ASH[2])
            with m.wall('-y', D / 2):
                m.panel(-W / 2, W / 2, H, 8.2, ASH[1], 'srf_stone_block', hue=ASH[3], bulge=0, top=lambda x: max(H + 0.05, H + 3.4 * (1 - abs(x) / 5.05) - 0.05), step=1.0)
            for f in ('+y',):
                with m.wall(f, D / 2):
                    m.panel(-W / 2, W / 2, H, 8.2, ASH[1], 'srf_stone_block', hue=ASH[3], bulge=0, top=lambda x: max(H + 0.05, H + 3.4 * (1 - abs(x) / 5.05) - 0.05), step=1.0)
                    m.window(0, 6.3, 1.0, 1.0, frame=ASH[2], mat='srf_stone_smooth', mull=(2, 2), bar='#4a3d30', arch=0.3, curtain=None)
            # dormers, two to a side
            for s in (-1, 1):
                for y in (-0.2, 2.1):
                    with m.at((s * 3.55, y, H + 0.6), rz=90 * s):
                        m.boss(-0.5, 0.5, -0.3, 0.95, 0.2, ASH[0], 'srf_stone_smooth', ch=0.05)
                        for e in (-1, 1):
                            q = [(e * 0.5, 0, -0.3), (e * 0.5, 1.2, -0.3), (e * 0.5, 1.2, 0.95), (e * 0.5, 0, 0.95)]
                            m.poly(q[::e], ASH[1], 'srf_stone_smooth')
                        with m.at((0, -0.15, 0)):
                            m.window(0, 0.5, 0.6, 0.62, frame=ASH[2], mat='srf_stone_smooth', mull=(2, 2), bar='#4a3d30', curtain=None, sill=None, d=0.12, fw=0.09)
                        DS = m.Slope(1.9, 1.6, 0.62, sag=0.0, puff=0.0, wave=0.0, seed=3)
                        m.slabs(DS, (0, 0.5, 0.92), SLATE, 'srf_shingle_slate', cv=0.6, courses=2, wid=0.6, rz=90, ridge='#7d8794', rdg=0.6, verge=ASH[2], barge=(0.07, 0.16), gone=0)
                        with m.wall('-y', 0.02):
                            m.poly([(-0.6, 0, 0.93), (0.6, 0, 0.93), (0, 0, 1.45)], ASH[1], 'srf_stone_smooth')
        # the portico: steps, four columns, a pediment with the clock that is always five minutes to closing
        fy = -2.05
        for i in range(3):
            m.box((7.4 - 0.0 * i, 2.7 - 0.45 * i, 0.2), (0, -3.3 + 0.0 + 0.225 * i, 0.1 + 0.2 * i), ASH[i], 'srf_stone_smooth', ch=0.05)
        for x in (-2.95, -1.45, 1.45, 2.95):
            m.part('column', (x, -3.95, 0.6), ASH[2], 'srf_stone_smooth', s=(1.05, 1.05, 1.08), grad=(0.86, 1.08))
            for s in (-1, 1):       # the curl of receipt, both sides
                m.part('curl', (x + s * 0.34, -4.28, 4.02), '#efe6d2', 'srf_stone_smooth', rot=(-90, 0, 0), s=(s * 0.75, 0.75, 1.05))
            m.box((0.95, 0.85, 0.14), (x, -3.95, 4.3), ASH[0], 'srf_stone_smooth', ch=0.03)
        for x in (-2.95, 2.95):
            with m.at((x, fy - 0.02, 0)):
                m.boss(-0.35, 0.35, 0.6, 4.3, 0.2, ASH[0], 'srf_stone_smooth', ch=0.05, grain='z')
        m.box((7.0, 2.35, 0.42), (0, -3.2, 4.57), ASH[1], 'srf_stone_smooth', ch=0.05)
        with m.wall('-y', 4.38):
            m.boss(-3.62, 3.62, 4.74, 4.9, 0.16, ASH[2], 'srf_stone_smooth', ch=0.05)
            m.panel(-3.3, 3.3, 4.85, 6.7, ASH[2], 'srf_stone_smooth', hue=ASH[1], bulge=0, top=lambda x: max(4.86, 4.85 + 1.8 * (1 - abs(x) / 3.55)), step=0.7)
            with m.at((0, 0, 0)):
                gauge(m, 0, 5.52, 0.52, y=-0.05, deg=-6)
            for s in (-1, 1):       # two sheaves of something green: lettuce, on a coat of arms
                m.lathe([(0.0, 0), (0.3, 0.03), (0.34, 0.09), (0.16, 0.17), (0, 0.18)], (s * 1.45, -0.02, 5.2), '#7e9a52', 'srf_stone_smooth', seg=8, rot=(90, 0, 0))
        PS = m.Slope(3.0, 7.7, 1.95, sag=0.03, puff=0.0, wave=0.02, seed=83)
        m.slabs(PS, (0, -3.1, 4.95), SLATE, 'srf_shingle_slate', cv=0.6, courses=7, wid=0.95, rz=90, ridge='#7d8794', gone=0, slip=0.03, mossy=0.12, verge=ASH[2], barge=(0.2, 0.26))
        with m.wall('-y', -fy):
            m.door(0, 0.6, 1.9, 2.5, col='#8a3c2c', frame=ASH[2], frame_mat='srf_stone_smooth', arch=0.4, planks=6, metal='srf_brass', strap=BRASS, knob=BRASS_L, fw=0.3, steps=0, pane=False)
            for s in (-1, 1):
                m.window(s * 2.15, 2.3, 0.7, 1.7, frame=ASH[2], mat='srf_stone_smooth', mull=(2, 4), bar='#4a3d30', arch=0.25, curtain=None, sill=ASH[1])
                m.lantern(s * 1.45, -0.45, 2.75, s=1.25, col=BRASS_D, arm=0.4, mat='srf_brass')
        # the tower
        T = 3.1
        with m.at((0, 0.6, 0)):
            blocks(m, T, T, 6.2, 10.35, foot=0.0, n=0, corner=False)
            for sx in (-1, 1):
                for sy in (-1, 1):
                    m.box((0.5, 0.5, 4.2), (sx * 1.4, sy * 1.4, 8.3), ASH[1], 'srf_stone_smooth', ch=0.07)
            for f in ('-y', '+x', '+y', '-x'):
                with m.wall(f, T / 2):
                    twin(m, 0, 8.95, w=0.5, h=1.15)
                    if f == '-y':
                        m.boss(-0.62, 0.62, 7.35, 7.95, 0.12, '#8a3c2c', 'srf_stone_smooth', ch=0.04)
                        m.text('t_open', 0, 7.65, '#f1e6cc', 'srf_stone_smooth', y=-0.13, s=1.15)
            band(m, T, T, 10.25, 0.3, 0.28); band(m, T, T, 10.55, 0.22, 0.42, col=ASH[0])
            m.poly([(-1.95, -1.95, 10.74), (1.95, -1.95, 10.74), (1.95, 1.95, 10.74), (-1.95, 1.95, 10.74)], ASH[1], 'srf_stone_smooth')
            for sx in (-1, 1):
                for sy in (-1, 1):
                    m.box((0.42, 0.42, 0.55), (sx * 1.7, sy * 1.7, 11.0), ASH[2], 'srf_stone_smooth', ch=0.06)
                    m.lathe([(0.12, 0), (0.24, 0.16), (0.2, 0.36), (0, 0.46)], (sx * 1.7, sy * 1.7, 11.26), BRASS, 'srf_brass', seg=8)
            m.lathe([(1.5, 0), (1.5, 0.22), (1.38, 0.3)], (0, 0, 10.74), OAK3, 'srf_timber', seg=20)
            m.part('bell', (0, 0, 11.0), BRASS_L, 'srf_brass', s=(1.36, 1.36, 1.62), edge=0.1, grad=(0.8, 1.12))
        m.chimney(-3.1, 3.3, 5.6, 9.2, 0.9, 0.9, ASH, mat='srf_stone_block', body=ASH[1], stones=1, cap=ASH[2])

    # ============================================================ the smithy, 8.1 x 7.8 x 7.5
    @model('town_smithy', remap={'srf_planks': 'srf_timber', 'srf_cloth': 'srf_iron', 'srf_plaster': 'srf_stone_smooth', 'srf_brass': 'srf_iron'}, dirt=0.7)
    def _(m):
        """Horseshoes, hinges, and today's patient: a trolley with one bad wheel, up on the crane."""
        W, D, cy, Z = 7.0, 3.9, 1.75, 2.9
        with m.at((0.15, cy, 0)):
            for f, span, off in (('-y', W, D / 2), ('+y', W, D / 2), ('+x', D, W / 2), ('-x', D, W / 2)):
                with m.wall(f, off):
                    s = span / 2
                    m.panel(-s, s, 0, 3.2, STONE[1], 'srf_stone_rubble', hue=STONE[3], bulge=0.04, stain=0.22, step=0.85)
                    m.stones(6, -s + 0.4, s - 0.4, 0.1, 2.7, STONE, 'srf_stone_smooth', smin=0.32, smax=0.6, d=0.08, avoid=((-1.0, 1.0, 0, 3), (1.4, 3.3, 0.8, 2.6), (-3.4, -1.4, 0.8, 2.6)))
                    m.quoins(2.9, -s - 0.03, 0, STONE, side=1, h=0.5, a=0.52, b=0.34); m.quoins(2.9, s + 0.03, 0, STONE, side=-1, h=0.5, a=0.52, b=0.34)
                    if f[1] == 'x':
                        m.panel(-s, s, 3.1, 5.4, '#7d5a3a', 'srf_planks', bulge=0, top=lambda y: max(3.15, min(5.4, Z + 2.8 * (1 - abs(y) / 2.5) - 0.18)), step=0.65, stain=0.2)
                        rails(m, -s, s, (3.12,), h=0.24, d=0.12); posts(m, (-0.7, 0.7), 3.2, 4.5, w=0.14)
                        m.window(0, 3.85, 0.7, 0.65, frame=OAK3, curtain=None, sill=None)
                        m.window(0, 1.6, 1.0, 0.85, frame=OAK3, shut='#8a3c2c')
                    if f == '+y':
                        for x in (-1.9, 1.9):
                            m.window(x, 1.65, 1.0, 0.85, frame=OAK3, shut='#8a3c2c')
                        for i in range(5):          # stock leaning on the back wall
                            m.beam((-0.6 + i * 0.28, -0.45, 0), (-0.5 + i * 0.27, -0.1, 2.0 + 0.2 * (i % 3)), 0.06, 0.06, (IRON, '#7a4a34', IRON_L)[i % 3], 'srf_iron', ch=0)
            S = m.Slope(8.0, 5.0, 2.8, sag=0.24, puff=0.02, wave=0.06, seed=91)
            m.slabs(S, (0, 0, Z), SLATE, 'srf_shingle_slate', cv=0.6, courses=6, wid=0.6, ridge='#59636f', mossy=0.34, gone=0.02, slip=0.08, verge=OAK3)
            # a sheet of iron where the slates gave up
            f = lambda u, v: Vector((0, 0, Z)) + S(0.42 + 0.26 * u, 0.28 + 0.34 * v, -1, 0.1)
            m.sheet(f, 5, 1, 1.3, 1.2, lambda u, v: mix('#5a3a2c', '#54545a', ns(u * 5, v * 3) + 0.2), 'srf_iron', smooth=False)
        with m.wall('-y', D / 2 - cy):
            m.door(0, 0.13, 1.25, 2.1, col='#6a4128', frame=OAK3, planks=4, metal='srf_iron', strap=IRON)
            m.window(2.3, 1.7, 1.3, 1.0, frame=OAK3, mull=(3, 2), shut='#8a3c2c')
        # the forge under its lean-to
        for x in (-3.75, -1.05):
            m.box((0.42, 0.42, 0.35), (x, -3.15, 0.17), STONE[2], 'srf_stone_smooth', ch=0.06)
            m.beam((x, -3.15, 0.3), (x, -3.15, 2.3), 0.25, 0.25, OAK)
            m.beam((x, -3.15, 1.65), (x + (0.6 if x < -2 else -0.6), -3.15, 2.25), 0.12, 0.15, OAK2, up=(0, 1, 0))
        m.beam((-4.0, -3.15, 2.4), (-0.8, -3.15, 2.4), 0.24, 0.26, OAK)
        L = m.Slope(3.7, 7.2, 1.35, sag=0.12, puff=0.0, wave=0.04, seed=93)
        m.slabs(L, (-2.4, -0.1, 2.42), SLATE, 'srf_shingle_slate', cv=0.6, courses=6, wid=0.6, sides=(-1,), mossy=0.25, gone=0.015, slip=0.08, verge=OAK3)
        with m.at((-2.85, -2.05, 0)):
            m.box((1.7, 1.3, 0.85), (0, 0, 0.42), BRICK[1], 'srf_stone_rubble', ch=0.06)
            m.box((1.85, 1.45, 0.14), (0, 0, 0.9), STONE[2], 'srf_stone_smooth', ch=0.05)
            m.lathe([(0.72, 0), (0.5, 0.2), (0, 0.27)], (0, -0.1, 0.96), '#ff8a2a', 'glow_warm', seg=9, squash=(1.05, 0.8))
            with m.wall('-y', 0.66):
                m.boss(-0.5, 0.5, 0.12, 0.62, 0.05, '#ff8a2a', 'glow_warm', ch=0)
                for x in (-0.3, -0.1, 0.1, 0.3):
                    m.bar(x - 0.03, x + 0.03, 0.1, 0.64, 0.05, IRON, 'srf_iron', y=-0.05)
                m.boss(-0.66, 0.66, 0.62, 0.78, 0.12, STONE[2], 'srf_stone_smooth', ch=0.03)
            for i in range(6):
                a = i * 1.05
                m.box((0.2, 0.17, 0.16), (math.cos(a) * 0.66, -0.1 + math.sin(a) * 0.5, 1.02), '#2f2a2c', 'srf_stone_smooth', rot=(20 * i, 13 * i, 30 * i), ch=0.03)
            m.beam((-1.3, -0.35, 1.05), (0.1, -0.15, 1.1), 0.07, 0.07, IRON, 'srf_iron', ch=0)
        m.poly([(-3.7, -3.05, 0.03), (-1.1, -3.05, 0.03), (-1.1, -0.25, 0.03), (-3.7, -0.25, 0.03)], '#4a4038', 'srf_stone_smooth')
        m.lathe([(0.3, 0), (0.27, 0.4), (0.3, 0.45), (0, 0.45)], (-2.3, -3.6, 0), OAK2, 'srf_timber', seg=9)
        m.part('anvil', (-2.3, -3.6, 0.45), IRON_L, 'srf_iron', s=1.25, rz=20, edge=0.35)
        m.part('hammer', (-2.0, -3.6, 1.05), IRON_L, 'srf_iron', rot=(0, 70, 20), s=0.45)
        m.barrel(-3.75, -0.7, s=0.8)
        # the chimney: it leans, it has always leaned
        cx, cyy = -2.95, 0.35
        prof = ((0.9, 2.6, 0), (0.78, 4.2, 0.03), (0.62, 5.6, 0.1), (0.52, 7.2, 0.16))
        for (a, za, xa), (b, zb, xb) in zip(prof, prof[1:]):
            p = [(cx - a + xa, cyy - a), (cx + a + xa, cyy - a), (cx + a + xa, cyy + a), (cx - a + xa, cyy + a)]
            q = [(cx - b + xb, cyy - b), (cx + b + xb, cyy - b), (cx + b + xb, cyy + b), (cx - b + xb, cyy + b)]
            for i in range(4):
                j = (i + 1) % 4
                P0, P1, Q1, Q0 = Vector((*p[i], za)), Vector((*p[j], za)), Vector((*q[j], zb)), Vector((*q[i], zb))
                m.sheet(lambda u, v, P0=P0, P1=P1, Q0=Q0, Q1=Q1: P0.lerp(P1, u).lerp(Q0.lerp(Q1, u), v), 2, 2, 2 * a, zb - za, lambda u, v: mix(BRICK[2], BRICK[3], 0.8 * ns(u * 3, v * 3 + za)), 'srf_stone_rubble', uv0=(0, za))
            m.box((2 * b + 0.2, 2 * b + 0.2, 0.16), (cx + xb, cyy, zb), STONE[2] if zb < 7 else STONE[3], 'srf_stone_smooth', ch=0.05)
        for z, x, y in ((3.3, -0.4, -0.86), (4.6, 0.3, -0.76), (5.1, -0.2, -0.7), (6.3, 0.1, -0.6), (3.7, 0.5, -0.83)):
            m.boss(cx + x - 0.2, cx + x + 0.2, z, z + 0.18, 0.07, BRICK[2], 'srf_stone_smooth', y=cyy + y, ch=0.03)
        for z, r in ((4.9, 0.74), (6.4, 0.62)):
            for f in ('-y', '+x', '+y', '-x'):
                with m.at((cx + (0.08 if z < 5 else 0.14), cyy, 0)):
                    with m.wall(f, r - 0.02):
                        m.boss(-r - 0.03, r + 0.03, z, z + 0.12, 0.06, IRON, 'srf_iron', ch=0.02)
        m.box((0.72, 0.72, 0.1), (cx + 0.16, cyy, 7.3), '#ff8a2a', 'glow_warm', ch=0.0)
        for sx in (-1, 1):
            for sy in (-1, 1):
                m.box((0.2, 0.2, 0.4), (cx + 0.16 + sx * 0.42, cyy + sy * 0.42, 7.45), BRICK[1], 'srf_stone_rubble', ch=0.03)
        m.box((1.35, 1.35, 0.14), (cx + 0.16, cyy, 7.7), STONE[3], 'srf_stone_smooth', ch=0.05)
        # the crane and the patient
        px, py = 3.3, -1.55
        m.box((0.9, 0.9, 0.35), (px, py, 0.17), STONE[2], 'srf_stone_smooth', ch=0.07)
        m.beam((px, py, 0.3), (px, py, 4.5), 0.3, 0.3, OAK, ch=0.05)
        tip = Vector((1.75, -3.05, 4.35))
        m.beam((px + 0.35, py + 0.35, 4.25), tip + Vector((-0.15, -0.15, 0.03)), 0.22, 0.26, OAK2)
        m.beam((px, py, 2.9), Vector((px, py, 4.2)).lerp(tip, 0.55), 0.16, 0.18, OAK2)
        for z in (1.0, 3.9):
            m.box((0.38, 0.38, 0.12), (px, py, z), IRON, 'srf_iron', ch=0.02)
        m.lathe([(0.24, -0.12), (0.16, -0.08), (0.16, 0.08), (0.24, 0.12)], (px - 0.3, py, 1.35), IRON_L, 'srf_iron', seg=8, rot=(0, 90, 0))
        m.part('pulley', tip - Vector((0, 0, 0.25)), IRON, 'srf_iron')
        rope(m, tip - Vector((0, 0, 0.3)), (tip.x, tip.y, 3.05), r=0.03, col='#8a7a5a')
        with m.at((tip.x, tip.y, 1.62), rz=35, rot=(0, 0, 0), s=1.12):
            wire = '#b4b9be'
            def bar(a, b, w=0.045, c=wire):
                m.beam(a, b, w, w, c, 'srf_iron', ch=0, caps=False)
            lo = [(-0.52, -0.3, 0.42), (0.46, -0.3, 0.42), (0.46, 0.3, 0.42), (-0.52, 0.3, 0.42)]
            hi = [(-0.72, -0.4, 1.1), (0.62, -0.36, 1.0), (0.62, 0.36, 1.0), (-0.72, 0.4, 1.1)]
            for i in range(4):
                j = (i + 1) % 4
                A, B, C, E = [Vector(p) for p in (lo[i], lo[j], hi[j], hi[i])]
                bar(A, B, 0.06); bar(E, C, 0.075, '#d2d6da'); bar(A.lerp(E, 0.5), B.lerp(C, 0.5))
                n = 6 if i % 2 == 0 else 4
                for k in range(n):
                    bar(A.lerp(B, k / n), E.lerp(C, k / n))
            for i in range(1, 5):
                bar(Vector(lo[0]).lerp(Vector(lo[1]), i / 5), Vector(lo[3]).lerp(Vector(lo[2]), i / 5))
            m.beam((-0.86, -0.42, 1.2), (-0.86, 0.42, 1.2), 0.11, 0.11, RED, 'srf_iron', ch=0.03)
            for s in (-1, 1):
                bar((-0.7, s * 0.38, 1.08), (-0.86, s * 0.38, 1.2), 0.06)
                bar((-0.5, s * 0.28, 0.42), (-0.55, s * 0.28, 0.12), 0.06); bar((0.45, s * 0.28, 0.42), (0.5, s * 0.28, 0.12), 0.06)
                bar((-0.55, s * 0.28, 0.12), (0.5, s * 0.28, 0.12), 0.06)
                m.part('castor', (-0.55, s * 0.28, 0.02), IRON, 'srf_iron')
                if s > 0:
                    m.part('castor', (0.5, s * 0.28, 0.02), IRON, 'srf_iron')
            for p in hi:
                bar(p, (0, 0, 1.62), 0.03, '#8a7a5a')
        m.part('castor', (2.35, -3.3, 0.08), IRON, 'srf_iron', rot=(80, 0, 20), s=1.1)       # the bad wheel
        # the sign: a hammer as big as a leg of ham
        m.beam((0.95, -0.25, 3.05), (0.95, -1.35, 3.05), 0.12, 0.13, OAK3)
        for y in (-0.6, -1.15):
            rope(m, (0.95, y, 3.02), (0.95, y, 2.75), r=0.02, col=IRON)
        m.box((0.14, 0.85, 0.16), (0.95, -0.88, 2.7), OAK2, ch=0.03)
        with m.at((0.95, -0.88, 2.66), rot=(0, 0, 90), s=1.0):
            m.part('hammer', (0, 0, -0.55), IRON_L, 'srf_iron', s=(1.35, 1.35, 0.95), rot=(0, 180, 0), edge=0.3)
        m.barrel(3.95, 0.6, s=0.9)

    # ============================================================ the town gate, 14.4 x 2.1 x 9.2
    @model('town_gate', remap={'srf_planks': 'srf_timber', 'srf_cloth': 'srf_stone_smooth', 'srf_plaster': 'srf_stone_smooth'}, dirt=0.45)
    def _(m):
        """Every traveller is scanned on the way in: the portcullis is a barcode, the towers are lanes one and two."""
        T, TD = 3.0, 2.3
        for s in (-1, 1):
            tx = s * 4.05
            with m.at((tx, 0, 0)):
                blocks(m, T, TD, 0, 6.3, n=3, foot=0.8, avoid={'-y': ((-0.8, 0.8, 1.2, 6),), '+y': ((-0.8, 0.8, 1.2, 6),)})
                for f in ('-y', '+y'):
                    with m.wall(f, TD / 2):
                        m.window(0, 1.95, 0.32, 1.0, frame=ASH[2], mat='srf_stone_smooth', mull=(1, 1), curtain=None, arch=0.1, fw=0.14, sill=None)
                        # the lane light on its bracket
                        m.boss(-0.9, 0.9, 3.35, 3.55, 0.55, ASH[2], 'srf_stone_smooth', ch=0.05)
                        for x in (-0.6, 0.6):
                            m.boss(x - 0.12, x + 0.12, 2.95, 3.35, 0.36, ASH[0], 'srf_stone_smooth', ch=0.05)
                        m.boss(-0.62, 0.62, 3.6, 5.0, 0.5, '#ffd27a', 'glow_warm', ch=0.0)
                        for x in (-0.68, 0.68):
                            m.boss(x - 0.09, x + 0.09, 3.52, 5.1, 0.58, OAK3, 'srf_timber', ch=0.03, grain='z')
                        m.boss(-0.82, 0.82, 5.0, 5.2, 0.62, RED, 'srf_stone_smooth', ch=0.05)
                        m.text('t_1' if s < 0 else 't_2', 0, 4.3, '#6a1c14', 'srf_stone_smooth', y=-0.54, s=1.35)
                band(m, T, TD, 6.15, 0.3, 0.16); band(m, T, TD, 6.45, 0.25, 0.28, col=ASH[0])
                # an open loft under the tiles
                for x in (-1.45, 0, 1.45):
                    for y in (-1.1, 1.1):
                        if x or True:
                            m.box((0.24, 0.24, 0.95), (x, y, 7.15), OAK2, ch=0.04)
                m.box((T - 0.7, TD - 0.7, 0.9), (0, 0, 7.1), '#ffb75e', 'glow_warm', ch=0.0)
                m.box((T + 0.3, 0.2, 0.26), (0, -1.12, 7.6), OAK3, ch=0.04); m.box((T + 0.3, 0.2, 0.26), (0, 1.12, 7.6), OAK3, ch=0.04)
                pyramid(m, T, TD, 7.72, 2.1, CLAY, 'srf_tile_clay', cv=0.8, wid=0.6, over=0.42, mossy=0.25)
                m.lathe([(0.16, 0), (0.2, 0.12), (0.1, 0.22), (0.16, 0.36), (0.05, 0.6), (0, 0.85)], (0, 0, 9.75), GOLD, 'srf_stone_smooth', seg=8)
            # the stub of the town wall
            with m.at((s * 6.35, 0, 0)):
                blocks(m, 1.7, 1.5, 0, 3.7, foot=0.7, n=2, corner=False, skip=('-x',) if s > 0 else ('+x',))
                band(m, 1.7, 1.5, 3.6, 0.28, 0.14, skip=('-x',) if s > 0 else ('+x',))
                m.poly([(-0.95, -0.85, 3.84), (0.95, -0.85, 3.84), (0.95, 0.85, 3.84), (-0.95, 0.85, 3.84)], ASH[1], 'srf_stone_smooth')
                for x in (-0.35, 0.55):
                    for y in (-0.6, 0.6):
                        m.box((0.55, 0.36, 0.55), (x * s, y, 4.1), ASH[2], 'srf_stone_smooth', ch=0.06)
        # the arch and the walk above it
        N = 9
        ax, z0, rise = 2.55, 3.8, 1.5
        arc = lambda i: (-ax * math.cos(math.pi * i / N), z0 + rise * math.sin(math.pi * i / N))
        for y, sg in ((-0.85, 1), (0.85, -1)):
            for i in range(N):
                a, b = arc(i), arc(i + 1)
                q = [(a[0], y, a[1]), (b[0], y, b[1]), (b[0], y, 5.9), (a[0], y, 5.9)]
                m.poly(q[::sg], ASH[1], 'srf_stone_block', uv=[(p[0], p[2]) for p in q[::sg]])
            for i in range(N):
                a, b = arc(i), arc(i + 1)
                c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                m.part('voussoir', (c[0], y, c[1]), ASH[i % 4], 'srf_stone_smooth', rot=(90, math.degrees(math.atan2(c[0] / ax ** 2, (c[1] - z0) / rise ** 2)), 0), s=(math.hypot(b[0] - a[0], b[1] - a[1]) / 0.4, 0.85, 0.36), edge=0.1)
        for i in range(N):
            a, b = arc(i), arc(i + 1)
            m.poly([(a[0], 0.85, a[1]), (b[0], 0.85, b[1]), (b[0], -0.85, b[1]), (a[0], -0.85, a[1])][::-1], ASH[3], 'srf_stone_block')
        for y in (-1, 1):
            with m.wall('-y' if y < 0 else '+y', 0.85):
                m.boss(-2.6, 2.6, 5.85, 6.1, 0.2, ASH[2], 'srf_stone_smooth', ch=0.05)
                # the sign board over the arch
                m.boss(-1.35, 1.35, 6.15, 7.05, 0.14, '#8a3c2c', 'srf_timber', ch=0.05, back=True)
                m.boss(-1.5, 1.5, 7.0, 7.16, 0.2, BRASS, 'srf_stone_smooth', ch=0.04, back=True)
                m.text('t_open', 0, 6.6, '#ffe9b8', 'srf_stone_smooth', y=-0.15, s=2.1)
                for x in (-2.05, 2.05):
                    m.box((0.62, 0.34, 0.6), (x, 0.02, 6.36), ASH[2], 'srf_stone_smooth', ch=0.06)
        m.poly([(-2.6, -0.95, 6.08), (2.6, -0.95, 6.08), (2.6, 0.95, 6.08), (-2.6, 0.95, 6.08)], ASH[3], 'srf_stone_smooth')
        # the portcullis, half up: black bars on a white ground, one to each side so both roads can be scanned
        bz = 2.85
        m.under(-2.5, 2.5, -0.62, 0.62, bz + 0.38)
        ws = (0.09, 0.2, 0.09, 0.3, 0.12, 0.09, 0.22, 0.09, 0.09, 0.32, 0.09, 0.18, 0.12, 0.28, 0.09, 0.09, 0.2, 0.12)
        gp = (0.1, 0.14, 0.09, 0.12, 0.2, 0.1, 0.1, 0.17, 0.1, 0.1, 0.14, 0.18, 0.1, 0.12, 0.16, 0.1, 0.1, 0.1)
        for f in ('-y', '+y'):
            with m.wall(f, 0.6):
                m.poly([(-2.5, 0, bz + 0.4), (2.5, 0, bz + 0.4), (2.5, 0, 5.3), (-2.5, 0, 5.3)], '#ffe2a8', 'glow_warm')
                m.boss(-2.5, 2.5, bz + 0.3, bz + 0.44, 0.1, IRON_L, 'srf_timber', ch=0.02, back=True)
                x = -2.36
                for w, g in zip(ws, gp):
                    if x + w > 2.45:
                        break
                    low = bz + (-0.12 if w > 0.15 else 0.1)
                    m.bar(x, x + w, low, 5.3, 0.09, '#26242a', 'srf_timber', y=-0.01, jit=0.02)
                    m.veil(x, x + w, low, bz + 0.42, -0.02)
                    m.poly([(x, -0.1, low), (x + w / 2, -0.05, low - 0.2), (x + w, -0.1, low)], '#26242a', 'srf_timber', two=True)
                    x += w + g
            m.barrel(s * 5.95, -1.05, s=0.8)
        m.crate(6.6, -1.05, 0, 0.6, 0.55, 0.42, fill=('#d8432e', '#e25a3a'), n=(3, 2))
