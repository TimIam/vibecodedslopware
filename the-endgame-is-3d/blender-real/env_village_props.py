# The Endgame is 3D, real look: Level 4's small things: the well, the market stalls, barrel and crate (each standing
# and wrecked), the cart's wreck, the dug garden bed, the patches of setts for the squares.
# Sizes and footprints are the toon twins' (blender/env_village.py, assets/README-village.md).

import math
import random
from mathutils import Vector

from env_util import TAU, lerp, clamp, smoothstep, fbm, n3
from env_village_kit import (Bld, Walls, TR, shade, mixhex, barrel_shape, wheel, sack, shingles, ridge_tiles,
                             TIMBER, TIMBER_D, PLANK, STONE)

AWN = [('awning_red', 'awning_cream'), ('awning_blue', 'awning_cream'), ('awning_green', 'awning_yellow')]
CRATE = ['#8f7250', '#a98660', '#b8966c', '#7a6046']


# ------------------------------------------------------------------------------------------------ well

def well():
    """A drum of coursed stone with a worn rim, dark water, two oak posts carrying the windlass (rope, iron crank)
    under a little shingled roof, the bucket standing on the rim, moss round the foot."""
    b = Bld('well', seed=90)
    R = b.rnd
    N = 10
    rows = 3
    b.lathe([(3.86, 0), (3.66, 4.7)], N, 'stone_dark', '#6f685c', smooth=False, phase=0.5)
    for r in range(rows):
        z0, z1 = r * 4.7 / rows, (r + 1) * 4.7 / rows
        r0, r1 = lerp(4.0, 3.78, r / rows), lerp(4.0, 3.78, (r + 1) / rows)
        off = 0.5 * (r % 2)
        for k in range(N):
            a0, a1 = (k + off + 0.04) / N * TAU, (k + off + 0.96) / N * TAU
            c = STONE[int(R.random() * 5.99)]
            pr = 0.06 + 0.14 * R.random()
            g = 0.06

            def P(a, z, rr):
                return (rr * math.cos(a), rr * math.sin(a), z)
            o = [P(a0, z0 + g, r0), P(a1, z0 + g, r0), P(a1, z1 - g, r1), P(a0, z1 - g, r1)]
            am0, am1 = lerp(a0, a1, 0.14), lerp(a0, a1, 0.86)
            f = [P(am0, z0 + 0.24, r0 + pr), P(am1, z0 + 0.24, r0 + pr), P(am1, z1 - 0.24, r1 + pr), P(am0, z1 - 0.24, r1 + pr)]
            b.poly(f, 'stone', c, vary=1.5)
            for i in range(4):
                j = (i + 1) % 4
                b.poly([o[i], o[j], f[j], f[i]], 'stone', shade(c, 0.74), vary=1.5)
    # the rim: flat capstones, worn; the shaft; the water
    rim = [STONE[2 + (k * 3) % 2] for k in range(N)]
    b.lathe([(4.02, 4.62), (4.08, 4.9), (3.9, 5.02), (2.6, 5.02), (2.5, 4.8)], N, 'stone', None, smooth=False, phase=0.5, vary=1.2,
            seg_c=lambda i, k: shade(rim[k], 1.0 if i < 3 else 0.8))
    b.lathe([(2.5, 4.8), (2.45, 3.4)], N, 'stone_dark', '#5d574d', smooth=False, phase=0.5)
    b.poly([(2.45 * math.cos((k + 0.5) / N * TAU), 2.45 * math.sin((k + 0.5) / N * TAU), 3.4) for k in range(N)], 'water', None)
    # a mossy foot
    for k in (1, 4, 6, 8):
        a = k / 10 * TAU + 0.2
        b.blob((0, 0, 0), (1.4, 0.75, 0.7), 'moss', None, seg=(6, 2), half=True, M=TR(4.05 * math.cos(a), 4.05 * math.sin(a), 0, math.degrees(a) + 90))
    # posts with braces, the windlass, its crank, the rope, the bucket on the rim
    for s in (-1, 1):
        b.box((s * 3.3 - 0.4, -0.4, 4.6), (s * 3.3 + 0.4, 0.4, 11.4), 'wood_dark', TIMBER, skip='b', taper=(0.92, 0.92), vary=1.4)
        b.beam((s * 3.3, 0, 9.0), (s * 1.6, 0, 10.9), 0.3, 0.3, 'wood_dark', TIMBER_D, n=(0, 1, 0), ends=False)
    b.box((-4.3, -0.32, 10.75), (4.3, 0.32, 11.3), 'wood_dark', TIMBER_D, skip='', vary=1.2)
    b.lathe([(0.5, -2.9), (0.5, 2.9)], 8, 'wood', PLANK[2], TR(0, 0, 8.5, 0, 0, 90), smooth=True, cap_top='fan', cap_bot='fan')
    for i in range(5):
        b.lathe([(0.56, -0.62 + i * 0.25), (0.68, -0.5 + i * 0.25), (0.56, -0.38 + i * 0.25)], 8, 'rope', None, TR(0, 0, 8.5, 0, 0, 90), smooth=True)
    b.box((3.7, -0.13, 8.37), (4.7, 0.13, 8.63), 'metal_dark', None, skip='')
    b.box((4.45, -0.13, 7.2), (4.7, 0.13, 8.5), 'metal_dark', None, skip='t')
    b.box((4.4, -0.2, 6.95), (5.3, 0.2, 7.3), 'wood', PLANK[1], skip='')
    b.box((0.1 - 0.1, -0.68 - 0.1, 6.9), (0.1 + 0.1, -0.68 + 0.1, 8.3), 'rope', None, skip='bt')
    b.beam((0.1, -0.68, 6.95), (0.35, -3.05, 6.75), 0.16, 0.16, 'rope', None, n=(0, 0, 1), ends=False)
    M = TR(0.4, -3.15)
    barrel_shape(b, M @ TR(0, 0, 5.02), segs=8, r=0.95, h=1.55, lid=False, hoops=0, tones=PLANK[1:])
    for z in (5.3, 6.25):
        b.lathe([(0.84 + (z - 5.02) * 0.05, z - 0.11), (0.9 + (z - 5.02) * 0.05, z), (0.84 + (z - 5.02) * 0.05, z + 0.11)], 8, 'metal_dark', None, M, smooth=True, phase=0.5)
    b.lathe([(0.72, 6.5)], 8, 'water', None, M, cap_top=(0, 0, 6.5), smooth=False, phase=0.5)
    # the little pitched roof: three courses of shingles a side, boarded gables, a capped ridge
    role, tone = 'roof', '#b06849'
    shingles(b, ((-4.9, -2.9, 10.0), (4.9, -2.9, 10.0), (4.9, -0.1, 12.5), (-4.9, -0.1, 12.5)), 3, 1.25, role, tone, d=0.18, seed=3, alt='#8e5f48')
    shingles(b, ((4.9, 2.9, 10.0), (-4.9, 2.9, 10.0), (-4.9, 0.1, 12.5), (4.9, 0.1, 12.5)), 3, 1.25, role, tone, d=0.18, seed=4, cheap=True)
    for s in (-1, 1):
        q = [(-4.7, s * 2.8, 9.95), (4.7, s * 2.8, 9.95), (4.7, 0, 12.35), (-4.7, 0, 12.35)]
        b.poly(q[::-1] if s < 0 else q, 'wood', PLANK[0])
    for sx in (-1, 1):
        g = [(sx * 4.6, -2.7, 10.05), (sx * 4.6, 2.7, 10.05), (sx * 4.6, 0, 12.4)]
        b.poly(g if sx > 0 else g[::-1], 'wood', PLANK[1])
        b.beam((sx * 4.62, -2.9, 9.98), (sx * 4.62, 0, 12.5), 0.34, 0.2, 'wood_dark', TIMBER, n=(1, 0, 0), ends=False)
        b.beam((sx * 4.62, 2.9, 9.98), (sx * 4.62, 0, 12.5), 0.34, 0.2, 'wood_dark', TIMBER, n=(1, 0, 0), ends=False)
    ridge_tiles(b, (-4.9, 0, 12.75), (4.9, 0, 12.75), 6, role, shade(tone, 1.08), r=0.45, seed=5)
    return b.finish(ao=0.6, ao_dist=4.0)


def well_down():
    b = Bld('well__down', seed=95, ground=0.06)
    R = b.rnd
    b.poly([(3.0 * math.cos(k / 10 * TAU), 3.0 * math.sin(k / 10 * TAU), 0.1) for k in range(10)], 'water', None)
    b.lathe([(4.6, 0.04), (3.0, 0.12)], 10, 'soil', '#5a4630', smooth=False, vary=1.2)
    for k in range(16):
        if k in (2, 7, 8, 12, 15):
            continue
        a = k / 16 * TAU
        r = 3.9 + R.random() * 0.5
        b.rock((r * math.cos(a), r * math.sin(a), 0), (1.7 + R.random() * 0.5, 1.25 + R.random() * 0.4, 0.8 + R.random() * 1.1), 'stone',
               STONE[k % 4], math.degrees(a) + 90 + (R.random() - 0.5) * 30, top=0.8)
    for a, r in ((0.6, 5.4), (2.4, 5.8), (5.0, 5.6), (3.6, 6.2), (1.5, 5.3)):
        b.rock((r * math.cos(a), r * math.sin(a) * 0.8, 0), (1.3, 1.1, 0.7), 'stone', STONE[2], R.random() * 90, n=5, top=0.6)
    b.plank((-1.6, -4.4, 0.25), 6.0, 0.8, 0.4, 'wood_dark', TIMBER, 12, split=0.6)
    b.plank((2.6, -3.6, 0.9), 5.6, 0.8, 0.5, 'wood_dark', TIMBER_D, -24, 10, split=0.5)
    b.plank((0.6, -5.4, 0.15), 4.4, 0.7, 0.4, 'wood', PLANK[2], -6)
    # a piece of the little roof, and the bucket on its side
    M = TR(-4.6, 3.2, 0.3, 38, 9)
    b.box((-2.6, -1.5, 0), (2.6, 1.5, 0.25), 'wood', PLANK[0], M, skip='')
    q = [M @ Vector(p) for p in ((-2.6, -1.5, 0.26), (2.6, -1.5, 0.26), (2.6, 1.5, 0.26), (-2.6, 1.5, 0.26))]
    shingles(b, q, 2, 1.25, 'roof', '#b06849', d=0.16, seed=9)
    barrel_shape(b, TR(4.9, -2.2, 0.85, 40, 90), segs=8, r=0.95, h=1.55, lid=False, hoops=2, tones=PLANK[1:])
    b.beam((1.2, -1.6, 0.2), (3.9, -2.6, 0.5), 0.16, 0.16, 'rope', None, n=(0, 0, 1), ends=False)
    return b.finish(ao=0.5, ao_dist=3.0)


# ------------------------------------------------------------------------------------------------ stall

def goods(b, kind, at, r=0.5):
    """A heap of produce in a tray."""
    x, y, z = at
    R = b.rnd
    if kind == 'apple':
        for dx, dy, dz in ((-0.55, -0.3, 0), (0.1, -0.45, 0), (0.6, 0.05, 0), (-0.2, 0.35, 0), (0.0, -0.05, 0.5), (-0.6, 0.5, 0), (0.55, 0.6, 0)):
            b.blob((x + dx, y + dy, z + 0.32 + dz), 0.36, 'apple', 0.82 + 0.18 * R.random(), seg=(5, 3))
    elif kind == 'cabbage':
        for dx, dy in ((-0.5, -0.2), (0.5, -0.25), (0.0, 0.5)):
            b.blob((x + dx, y + dy, z + 0.42), (0.52, 0.52, 0.46), 'cabbage', 0.85 + 0.15 * R.random(), seg=(6, 3))
    elif kind == 'cheese':
        for dx, dy, rr, h in ((-0.35, -0.2, 0.58, 0.4), (0.5, 0.25, 0.48, 0.36), (-0.3, -0.15, 0.46, 0.34)):
            zz = z + (0.4 if (dx, dy) == (-0.3, -0.15) else 0.0)
            b.lathe([(rr, zz), (rr, zz + h)], 7, 'goods_yellow', 0.88 + 0.12 * R.random(), TR(x + dx, y + dy), cap_top='fan', smooth=True)
    elif kind == 'bread':
        for dx, dy, rz in ((-0.4, -0.3, 20), (0.45, -0.1, -35), (0.0, 0.5, 80), (0.05, -0.1, 10)):
            zz = z + (0.5 if (dx, dy) == (0.05, -0.1) else 0.22)
            b.blob((0, 0, 0), (0.62, 0.34, 0.26), 'goods_bread', 0.84 + 0.16 * R.random(), seg=(6, 3), M=TR(x + dx, y + dy, zz, rz))
    else:
        for dx, dy, dz in ((-0.5, -0.3, 0), (0.15, -0.4, 0), (0.55, 0.1, 0), (-0.15, 0.3, 0), (0.0, -0.05, 0.4), (-0.55, 0.45, 0)):
            b.blob((x + dx, y + dy, z + 0.28 + dz), 0.31, 'goods_purple', 0.8 + 0.2 * R.random(), seg=(5, 3))


GOODS = [('apple', 'cheese', 'bread'), ('cabbage', 'plum', 'apple'), ('bread', 'cabbage', 'cheese')]


def stall(v):
    """A market stall: a boarded counter on trestles, three trays of produce, four posts, and a striped cloth sagging
    between its rails with a scalloped valance."""
    b = Bld('stall_%d' % (v + 1), seed=100 + v)
    A, Bc = AWN[v]
    # the counter: a dark space under it, boards on the front and ends, planks on top
    b.box((-5.9, -2.9, 0), (5.9, 0.3, 3.05), 'wood_dark', shade(TIMBER_D, 0.7), skip='bt')
    Wc = _Shift(Walls(b, 5.9, 1.6), 0.0, -1.3)             # (the counter's box is not centred on the footprint)
    Wc.boards('S', -5.9, 5.9, 0.1, 3.05, 10, tones=PLANK, d=0.08, jag=0.12, t=0.1)
    for face in ('E', 'W'):
        Wc.boards(face, -1.6, 1.6, 0.1, 3.05, 3, tones=PLANK, d=0.08, jag=0.12, t=0.1)
    for i in range(4):
        y0 = -3.1 + i * 0.9
        b.box((-6.1, y0 + 0.03, 3.05), (6.1, y0 + 0.87, 3.32), 'wood', PLANK[1 + (i * 2 + v) % 3], skip='b', vary=0.8)
    # posts: tall at the back, shorter at the front; rails between them
    for sx in (-1, 1):
        b.box((sx * 5.6 - 0.28, 2.3, 0), (sx * 5.6 + 0.28, 2.86, 9.75), 'wood_dark', TIMBER, skip='b', vary=1.4)
        b.box((sx * 5.6 - 0.28, -2.86, 3.3), (sx * 5.6 + 0.28, -2.3, 8.25), 'wood_dark', TIMBER, skip='b', vary=1.4)
        b.beam((sx * 5.6, -2.9, 8.05), (sx * 5.6, 2.9, 9.55), 0.26, 0.26, 'wood_dark', TIMBER_D, n=(1, 0, 0))
    b.beam((-6.6, -2.58, 8.1), (6.6, -2.58, 8.1), 0.24, 0.24, 'wood_dark', TIMBER_D, n=(0, 0, 1))
    b.beam((-6.6, 2.58, 9.6), (6.6, 2.58, 9.6), 0.24, 0.24, 'wood_dark', TIMBER_D, n=(0, 0, 1))
    # three trays of produce
    for i, x in enumerate((-3.7, 0.0, 3.7)):
        b.box((x - 1.6, -2.75, 3.32), (x + 1.6, -0.05, 3.72), 'wood', PLANK[2], taper=(1.05, 1.06), skip='b', top_c=shade(PLANK[0], 0.8))
        goods(b, GOODS[v][i], (x, -1.4, 3.66))
    # a sack and a basket standing by
    sack(b, (-4.3 + v * 0.4, 1.3, 0.85), (0.95, 0.85, 0.95), 20, tied=False)
    b.lathe([(0.75, 0), (1.0, 1.1), (1.05, 1.25)], 8, 'rope', '#a08a5c', TR(4.2 - v * 0.5, 1.2), smooth=True, cap_top=(0, 0, 1.0), cap_c=shade('#a08a5c', 0.6))
    # the awning: stripes run front to back, the cloth sags between the rails; a scalloped valance hangs in front
    n, m = 8, 5
    w = 15.0 / n

    def top(x, t):
        y = lerp(-3.2, 3.2, t)
        z = lerp(8.3, 9.9, t) - 0.42 * math.sin(t * math.pi) * (0.75 + 0.25 * math.cos(x * 0.42)) - 0.1 * math.cos(x * 0.84)
        return (x, y, z)
    grid = [[b.v(top(-7.5 + i * w / 2, j / m)) for i in range(2 * n + 1)] for j in range(m + 1)]
    for i in range(2 * n):
        role = A if (i // 2) % 2 == 0 else Bc
        for j in range(m):
            b.f([grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]], role, 0.9 + 0.1 * math.sin(i * 0.85 + j), True)
    for i in range(n):
        x0, x1 = -7.5 + i * w, -7.5 + (i + 1) * w
        role = A if i % 2 == 0 else Bc
        p0, pm, p1 = top(x0, 0), top((x0 + x1) / 2, 0), top(x1, 0)
        drop = 1.0
        b.poly([(x0, p0[1] - 0.06, p0[2] - drop), (pm[0], pm[1] - 0.1, pm[2] - drop - 0.55), pm, p0], role, 0.8)
        b.poly([(pm[0], pm[1] - 0.1, pm[2] - drop - 0.55), (x1, p1[1] - 0.06, p1[2] - drop), p1, pm], role, 0.74)
    return b.finish(ao=0.55, ao_dist=4.0)


class _Shift:
    """A Walls whose faces are moved (the counter's boards stand on a box that is not centred)."""

    def __init__(self, W, dx, dy):
        self.W, self.dx, self.dy = W, dx, dy
        self.b = W.b

    def p3(self, face, u, z, d):
        x, y, zz = self.W.p3(face, u, z, d)
        return (x + self.dx, y + self.dy, zz)

    def __getattr__(self, k):
        f = getattr(Walls, k)
        return lambda *a, **kw: f(self, *a, **kw)


def stall_down(v):
    """The cloth come down in folds over the broken counter, posts and splintered boards sticking out, the goods
    rolled out to the south."""
    b = Bld('stall_%d__down' % (v + 1), seed=110 + v, ground=0.06)
    R = b.rnd
    A, Bc = AWN[v]
    n, m = 16, 6
    rows = []
    for j in range(m + 1):
        row = []
        for i in range(n + 1):
            u, w = -1 + 2 * i / n, -1 + 2 * j / m
            x = u * math.sqrt(1 - w * w / 2) * 7.3
            y = w * math.sqrt(1 - u * u / 2) * 4.2
            edge = abs(u) > 0.99 or abs(w) > 0.99
            fold = abs(n3((u * 2.4, w * 2.4, v * 3.0), v + 1)) + 0.35 * abs(n3((u * 6.0, w * 5.0, v * 5.0), v + 4))
            z = 0.12 if edge else 0.3 + 0.8 * fold
            row.append(b.v((x + 0.55 * y + 0.4 * n3((u * 3, w * 3, 1.0), v), y + 0.3 * n3((u * 3, w * 3, 2.0), v), z)))
        rows.append(row)
    for j in range(m):
        for i in range(n):
            role = A if (i // 2) % 2 == 0 else Bc
            rim = i in (0, n - 1) or j in (0, m - 1)
            b.f([rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]], role, 0.78 if rim else 0.92 + 0.08 * R.random(), True)
    # splintered counter and posts poking out
    b.plank((-5.2, 2.6, 0.2), 6.0, 0.85, 0.3, 'wood', PLANK[2], 14, -6, split=0.7)
    b.plank((4.6, 3.0, 0.4), 5.0, 0.85, 0.3, 'wood', PLANK[1], -20, 8, split=0.5)
    b.plank((0.4, 3.6, 0.15), 4.4, 0.85, 0.3, 'wood', PLANK[3], 4, 0)
    b.plank((6.6, -1.0, 0.2), 4.2, 0.55, 0.5, 'wood_dark', TIMBER, 62, split=0.4)
    b.plank((-6.9, -1.6, 0.2), 3.6, 0.55, 0.5, 'wood_dark', TIMBER, -70, split=0.4)
    b.plank((2.0, -0.4, 0.9), 5.0, 0.26, 0.26, 'wood_dark', TIMBER_D, 30, 12)
    # the goods, spilled along the south edge
    kinds = {'apple': ('apple', 0.36), 'cabbage': ('cabbage', 0.5), 'cheese': ('goods_yellow', 0.45), 'bread': ('goods_bread', 0.4), 'plum': ('goods_purple', 0.31)}
    for i in range(9):
        role, r = kinds[GOODS[v][i % 3]]
        x = -6.2 + i * 1.6 + (R.random() - 0.5) * 0.9
        y = -4.5 - R.random() * 1.2
        if role == 'goods_yellow':
            b.lathe([(r, 0.05), (r, 0.4)], 7, role, 0.9, TR(x, y), cap_top='fan', smooth=True)
        elif role == 'goods_bread':
            b.blob((0, 0, 0), (0.62, 0.34, 0.26), role, 0.9, seg=(6, 3), M=TR(x, y, 0.24, R.random() * 180))
        else:
            b.blob((x, y, r * 0.9), r, role, 0.84 + 0.16 * R.random(), seg=(5, 3))
    b.box((-1.5, -1.3, 0), (1.5, 1.3, 0.4), 'wood', PLANK[2], TR(-3.4, -4.3, 0.05, 24, 8), taper=(1.05, 1.06), skip='b', top_c=shade(PLANK[0], 0.8))
    return b.finish(ao=0.5, ao_dist=3.0)


# ------------------------------------------------------------------------------------------------ barrel, crate

def barrel():
    b = Bld('barrel', seed=120)
    barrel_shape(b, None, segs=12, r=1.95, h=5.3)
    b.lathe([(0.22, 5.08), (0.2, 5.2)], 6, 'wood_dark', TIMBER_D, TR(0.7, -0.5), cap_top='fan', smooth=False)      # the bung
    return b.finish(ao=0.55, ao_dist=3.0)


def stave(b, at, L, w, rz, tone, bow=0.3, tilt=0.0):
    """A loose barrel stave: a board bowed along its length, narrower at the ends."""
    M = TR(at[0], at[1], at[2], rz, tilt)
    rings = []
    for k in range(4):
        t = k / 3
        x = (t - 0.5) * L
        ww = w * (0.72 + 0.28 * math.sin(t * math.pi))
        z = bow * math.sin(t * math.pi)
        rings.append([(x, -ww / 2, z), (x, ww / 2, z), (x, ww / 2, z + 0.16), (x, -ww / 2, z + 0.16)])
    b.loft(rings, 'wood', tone, M, smooth=False, cap_top='flat', cap_bot='flat', vary=1.4)


def barrel_down():
    b = Bld('barrel__down', seed=121, ground=0.05)
    R = b.rnd
    for i, (x, y, rz) in enumerate(((-2.6, 0.6, 20), (-0.6, -1.6, -35), (1.2, 1.4, 70), (2.9, -0.6, 8), (0.2, 0.4, -75), (-2.2, -2.0, 50), (2.2, 2.4, -20))):
        stave(b, (x, y, 0.03 + 0.08 * (i % 2)), 3.1, 0.72, rz, PLANK[i % 4], 0.22 + 0.2 * R.random(), (R.random() - 0.5) * 16)
    M = TR(2.0, -1.9, 0.02, 0, 9)
    b.lathe([(1.86, 0.0), (1.94, 0.2), (1.8, 0.2), (1.74, 0.0)], 10, 'metal_dark', None, M, smooth=False)
    b.lathe([(1.86, 0.0), (1.94, 0.2), (1.8, 0.2), (1.74, 0.0)], 10, 'metal_dark', 0.85, TR(-2.9, 2.3, 0.02, 30, -6), smooth=False, squash=(1.0, 0.72))
    # the head: three boards of a disc
    for k, (y0, y1) in enumerate(((-1.45, -0.5), (-0.46, 0.46), (0.5, 1.45))):
        pts = []
        for s in range(5):
            a = lerp(math.asin(y0 / 1.5), math.asin(y1 / 1.5), s / 4)
            pts.append((1.5 * math.cos(a), 1.5 * math.sin(a)))
        ring = pts + [(-x, y) for x, y in reversed(pts)]
        Md = TR(-2.6, -1.5, 0.05, 15 + k * 4)
        b.loft([[(x, y, 0) for x, y in ring], [(x, y, 0.16) for x, y in ring]], 'wood', PLANK[1 + k], Md, smooth=False, cap_top='flat')
    return b.finish(ao=0.45, ao_dist=2.0)


def crate():
    """A slatted crate: corner posts, three slats a side with the dark inside showing between, a boarded lid."""
    b = Bld('crate', seed=130)
    h = 1.8
    b.box((-h, -h, 0.05), (h, h, 3.5), 'wood_dark', shade(TIMBER_D, 0.62), skip='b')
    W = Walls(b, h, h)
    for face in ('S', 'E', 'W', 'N'):
        for i in range(3):
            z0 = 0.12 + i * 1.14
            if face == 'N':
                W.rect(face, -h, h, z0, z0 + 1.0, 'wood', CRATE[i % 3], 0.08, vary=1.4)
            else:
                W.box(face, -h + 0.02, h - 0.02, z0, z0 + 1.0, 0.14, 'wood', CRATE[(i + ord(face)) % 3], vary=1.4)
        if face != 'N':
            W.timber(face, (-1.5, 0.3), (1.5, 3.3), 0.42, 0.22, 'wood', CRATE[3])
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box((sx * 1.78 - 0.22, sy * 1.78 - 0.22, 0), (sx * 1.78 + 0.22, sy * 1.78 + 0.22, 3.6), 'wood', CRATE[3], skip='b', vary=1.4)
    for i in range(4):
        x0 = -2.0 + i * 1.0
        b.box((x0 + 0.03, -2.0, 3.58), (x0 + 0.97, 2.0, 4.0), 'wood', CRATE[1 + i % 2], skip='b', vary=1.4, top_c=CRATE[2])
    return b.finish(ao=0.55, ao_dist=3.0)


def crate_down():
    b = Bld('crate__down', seed=131, ground=0.05)
    R = b.rnd
    for i, (x, y, rz) in enumerate(((-2.4, 0.4, 10), (-0.4, -1.5, -40), (1.6, 1.2, 80), (2.6, -1.0, 25), (0.0, 1.0, -8), (-2.6, -1.8, 64))):
        b.plank((x, y, 0.04 + 0.1 * (i % 2)), 3.4, 0.95, 0.2, 'wood', CRATE[i % 4], rz, (R.random() - 0.5) * 12, split=0.5 * (i % 2))
    b.plank((1.0, -2.3, 0.05), 3.2, 0.4, 0.4, 'wood', CRATE[3], -15)
    for i, (x, y) in enumerate(((-3.2, -1.6), (3.4, 0.9), (0.9, -2.4), (-1.5, 2.2), (2.4, 2.4))):
        b.blob((x, y, 0.36), 0.38, 'apple', 0.82 + 0.18 * R.random(), seg=(5, 3))
    for i in range(3):
        b.blob((-0.6 + i * 0.5, 0.2 + (i % 2) * 0.5, 0.1), (0.9, 0.7, 0.3), 'hay', 0.85 + 0.1 * i, seg=(6, 2), half=True)
    return b.finish(ao=0.45, ao_dist=2.0)


# ------------------------------------------------------------------------------------------------ the cart's wreck

def cart_wreck():
    """The cart's corpse (no horse in it, as in 2D): the bed broken across its bearers, one wheel flat and one
    leaning on its hub, the shafts, a sack and the spilled hay. About 10 x 6, under 2.9 high."""
    b = Bld('cart_wreck', seed=140, ground=0.06)
    R = b.rnd
    for M, L, tones in ((TR(-0.9, 0.5, 0.42, 14, 10, -6), 4.8, PLANK[1:]), (TR(1.9, -0.7, 0.12, -28, -4, 12), 3.0, PLANK[:3])):
        for i in range(4):
            y0 = -1.5 + i * 0.75
            b.box((-L / 2 + (0.3 * (i % 2)), y0 + 0.03, 0), (L / 2 - 0.25 * ((i + 1) % 2), y0 + 0.72, 0.2), 'wood', tones[i % 3], M, skip='', vary=1.4)
        for x in (-L / 2 + 0.6, L / 2 - 0.7):
            b.box((x - 0.18, -1.55, -0.28), (x + 0.18, 1.55, 0.0), 'wood_dark', TIMBER, M, skip='')
    # a side rail with its stakes, fallen outward
    M = TR(-1.3, 2.05, 0.0, 8, 28)
    b.box((-2.3, -0.14, 0.9), (2.3, 0.14, 1.3), 'wood', PLANK[1], M, skip='')
    b.box((-2.3, -0.14, 0.2), (2.3, 0.14, 0.6), 'wood', PLANK[2], M, skip='')
    for x in (-1.9, 0.0, 1.9):
        b.box((x - 0.15, -0.2, 0.0), (x + 0.15, 0.14, 1.45), 'wood_dark', TIMBER_D, M, skip='')
    wheel(b, TR(-3.3, -1.3, 0.05, 0, 0, 0), spokes=6)
    wheel(b, TR(2.9, 1.5, 1.25, 30, 50, 0), spokes=6)
    b.beam((-2.2, -1.3, 0.3), (0.4, 0.2, 0.45), 0.3, 0.3, 'wood_dark', TIMBER_D, n=(0, 0, 1))                # the axle
    sack(b, (0.6, -1.9, 0.6), (1.2, 0.9, 0.62), 10)
    for i, (x, y, r) in enumerate(((-0.6, -0.2, 1.5), (0.5, 0.6, 1.0), (-1.6, -0.9, 0.9))):
        b.blob((x, y, 0.3), (r, r * 0.8, 0.55 + 0.25 * (i == 0)), 'hay', 0.84 + 0.08 * i, seg=(7, 3), half=True)
    b.plank((3.2, -1.6, 0.1), 4.2, 0.32, 0.32, 'wood_dark', TIMBER, 18, split=0.3)
    b.plank((2.4, -2.3, 0.1), 2.6, 0.32, 0.32, 'wood_dark', TIMBER, -22, split=0.3)
    b.plank((-3.5, 1.2, 0.15), 2.4, 0.7, 0.2, 'wood', PLANK[3], 70)
    return b.finish(ao=0.5, ao_dist=3.0)


# ------------------------------------------------------------------------------------------------ ground dressing

def garden_bed():
    """The dug cabbage patch under the m.gardens rects: 24 x 16, five ridges with furrows between, clods along the
    edge, under 0.6 high. The ridges are 3.2 apart, as the 2D soil is drawn."""
    b = Bld('garden_bed', seed=150, ground=0.0)
    R = b.rnd
    b.poly([(-12, -8, 0.06), (12, -8, 0.06), (12, 8, 0.06), (-12, 8, 0.06)], 'soil', '#5c4429')
    nx = 9
    for i in range(5):
        y = -6.4 + i * 3.2
        rings = []
        for k in range(nx):
            x = lerp(-11.5, 11.5, k / (nx - 1))
            j = 0.24 * n3((x * 0.3, y, 0.0), 3)
            end = 0.35 if k in (0, nx - 1) else 1.0
            hh = (0.42 + 0.12 * n3((x * 0.5, y * 2, 1.0), 5)) * end
            rings.append([(x, y - 1.15 + j, 0.07), (x, y - 0.45 + j, 0.07 + hh * 0.85), (x, y + 0.1 + j, 0.07 + hh), (x, y + 0.6 + j, 0.07 + hh * 0.8),
                          (x, y + 1.15 + j, 0.07)])
        vs = [[b.v(p) for p in r] for r in rings]
        cols = ['#6a4e30', '#7a5a38', '#80603c', '#735434']
        for k in range(nx - 1):
            for s in range(4):
                b.f([vs[k][s + 1], vs[k][s], vs[k + 1][s], vs[k + 1][s + 1]], 'soil', cols[s], True, 1.4)
    for i in range(7):
        b.rock(((R.random() - 0.5) * 23, (-1) ** i * (7.4 + R.random() * 0.4), 0.02), (0.7 + R.random() * 0.5, 0.6, 0.3), 'soil', '#6a4e30', R.random() * 90, n=5)
    return b.finish(ao=0.4, ao_dist=1.5)


def cobbles(i):
    """A patch of rounded setts for the village squares, about 9 x 6, to scatter and overlap (running bond)."""
    b = Bld('cobbles_%d' % i, seed=160 + i, ground=0.0)
    R = b.rnd
    tones = ['#9b9382', '#aaa290', '#b6ad98', '#a39680']
    for row in range(4):
        y = -2.4 + row * 1.6
        off = 0.9 if row % 2 else 0.0
        for col in range(5 if row % 2 == 0 else 4):
            x = -3.8 + col * 1.9 + off + (R.random() - 0.5) * 0.25
            if R.random() < 0.1:
                continue
            c = tones[int(R.random() * 3.99)]
            rx, ry = 0.86 + R.random() * 0.14, 0.7 + R.random() * 0.1
            ph = R.random() * 0.5
            yy = y + (R.random() - 0.5) * 0.25
            hh = 0.3 + R.random() * 0.12
            ring0, ring1 = [], []
            for k in range(6):
                px, py = _sq((k + ph) / 6 * TAU, rx, ry, 3.2)
                ring0.append((x + px, yy + py, 0.04))
                ring1.append((x + px * 0.74, yy + py * 0.72, hh * 0.86))
            b.loft([ring0, ring1], 'stone', None, smooth=True, cap_top=(x, yy, hh), vary=0.5, band_c=[shade(c, 0.8)], cap_c=c)
    return b.finish(ao=0.45, ao_dist=1.2, angle=50.0)


def _sq(th, hx, hy, n):
    c, s = math.cos(th), math.sin(th)
    return (hx * math.copysign(abs(c) ** (2 / n), c), hy * math.copysign(abs(s) ** (2 / n), s))
