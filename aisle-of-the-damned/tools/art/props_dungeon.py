"""The dungeon kit (dun_*), the dungeon props (d_*) and the loot (see props.py). Everything here is tinted per dungeon by
js/scenery.js, so the stone is a neutral warm grey and the details are ones that any of them could have."""
import math
from propkit import mix, shade, tau
from props_town import heap, lantern


def register(prop, kit):
    DS = ('dstone', 'dstone', 'dstone_l', 'dstone_d')

    @kit('dun_floor', dirt=0.0, ao_d=0.35, ao_k=1.0, jit=0.05)
    def _(p):
        R = p.rnd; used = set()
        p.add([(-2, -2, -0.055), (2, -2, -0.055), (2, 2, -0.055), (-2, 2, -0.055)], [(0, 1, 2, 3)], 'srf_stone_block', 'grout')
        for i in range(6):
            for j in range(6):
                if (i, j) in used: continue
                w, h = R.choice(((1, 1), (2, 1), (1, 2), (2, 2), (2, 1), (2, 2)))
                w, h = min(w, 6 - i), min(h, 6 - j)
                if any((i + a, j + b) in used for a in range(w) for b in range(h)): w = h = 1
                used |= {(i + a, j + b) for a in range(w) for b in range(h)}
                c = 4 / 6; sw, sh = w * c - 0.035, h * c - 0.035; x, y = -2 + (i + w / 2) * c, -2 + (j + h / 2) * c
                z = -R.uniform(0, 0.02); t = lambda: R.uniform(-0.012, 0.004); b = 0.035
                col = mix(shade(R.choice(DS), R.uniform(0.9, 1.08)), R.choice(('#c2a884', '#8894a4', '#8a9a78')), R.uniform(0, 0.2))
                X, Y = sw / 2, sh / 2
                top = [(-X + b, -Y + b, z + t()), (X - b, -Y + b, z + t()), (X - b, Y - b, z + t()), (-X + b, Y - b, z + t())]
                low = [(-X, -Y, -0.05), (X, -Y, -0.05), (X, Y, -0.05), (-X, Y, -0.05)]
                with p.at((x, y, 0)):
                    if w * h >= 2 and R.random() < 0.55:                        # cracked across: two halves, one a little sunk
                        q = R.uniform(-0.3, 0.3); d = -0.018
                        if sw >= sh:
                            a, e = X * q, X * (q + R.uniform(-0.3, 0.3)); g = 0.012
                            f1 = [top[0], (a - g, -Y + b, z), (e - g, Y - b, z), top[3]]; f2 = [(a + g, -Y + b, z + d), (top[1][0], top[1][1], top[1][2] + d), (top[2][0], top[2][1], top[2][2] + d), (e + g, Y - b, z + d)]
                        else:
                            a, e = Y * q, Y * (q + R.uniform(-0.3, 0.3)); g = 0.012
                            f1 = [top[0], top[1], (X - b, e - g, z), (-X + b, a - g, z)]; f2 = [(-X + b, a + g, z + d), (X - b, e + g, z + d), (top[2][0], top[2][1], top[2][2] + d), (top[3][0], top[3][1], top[3][2] + d)]
                        for f in (f1, f2):
                            m = [(v[0] + (b if v[0] > cx else -b) * 0.9, v[1] + (b if v[1] > cy else -b) * 0.9, -0.05) for v in f for cx in [sum(k[0] for k in f) / 4] for cy in [sum(k[1] for k in f) / 4]]
                            p.add(f + m, [(0, 1, 2, 3)] + [(4 + k, 4 + (k + 1) % 4, (k + 1) % 4, k) for k in range(4)], 'srf_stone_block', shade(col, R.uniform(0.94, 1.05)))
                    else:
                        p.add(top + low, [(0, 1, 2, 3)] + [(4 + k, 4 + (k + 1) % 4, (k + 1) % 4, k) for k in range(4)], 'srf_stone_block', col)

    def wall_top(p, z, n=6, w=4.0, d=0.74, h=0.13):
        x = -w / 2
        for k in range(n):
            q = w / n * p.rnd.uniform(0.8, 1.2) if k < n - 1 else w / 2 - x
            p.stone(q - 0.015, d * p.rnd.uniform(0.95, 1.03), h, (x + q / 2, p.rnd.uniform(-0.01, 0.01), z + h / 2), 'srf_stone_block', p.rnd.choice(DS), bev=0.03, rough=0.012); x += q

    @kit('dun_wall', dirt=0.4, dirt_h=0.9, dirt_c='#3e4a3c', fold={'srfw_moss': 'env'})
    def _(p):
        R = p.rnd
        p.box((4.0, 0.42, 3.0), (0, 0, 1.5), 'srf_stone_block', 'grout')
        for f in (0, 180):
            with p.at(rz=f):
                x = -2.0                                                         # the plinth: big rough blocks
                while x < 1.99:
                    w = R.uniform(0.7, 1.1); w = 2 - x if 2 - x - w < 0.5 else w
                    p.tile5(w - 0.02, 0.44, 0.15, (x + w / 2, -0.21, 0.22), 'srf_stone_block', R.choice(('dstone_d', 'dstone')), 0.05, 0.016); x += w
                holes = [(R.uniform(-1.5, 1.5), R.uniform(0.9, 2.2)) for _ in range(2)]
                p.face_stones(4.0, 1.92, -0.21, course=0.385, brick=0.72, z0=0.45, depth=0.075, cols=DS, bev=0.035, gap=0.022, rough=0.014, keep=lambda x, z: not any(abs(x - a) < 0.28 and abs(z - b) < 0.2 for a, b in holes))
                # the shelf-edge strip these cellars were fitted with, price cards still in it, a length torn away
                a, b = (-1.98, 0.75) if f == 0 else (-0.6, 1.98)
                p.box((b - a, 0.05, 0.11), ((a + b) / 2, -0.315, 2.44), 'env', 'cream', bev=0.012); p.box((b - a, 0.02, 0.035), ((a + b) / 2, -0.345, 2.405), 'env', 'red_d')
                x = a + 0.3
                while x < b - 0.2:
                    p.tag((x, -0.352, 2.45), k=R.uniform(0.75, 1.0), col=R.choice(('white', 'yellow', 'cream')), bar=R.choice(('red', 'ink'))); x += R.uniform(0.45, 0.9)
                if f == 0: p.box((0.55, 0.045, 0.1), (1.08, -0.33, 2.3), 'env', 'cream', rot=(0, 24, 0), bev=0.012)
                p.face_stones(4.0, 0.3, -0.21, course=0.3, brick=0.62, z0=2.57, depth=0.11, cols=('dstone_l', 'dstone'), bev=0.035, gap=0.02)
        wall_top(p, 2.9)
        for x, z, L in ((-1.55, 2.95, 0.9), (0.4, 2.95, 1.3), (1.62, 2.95, 0.7)):   # roots that have come through the top
            p.tube([(x, 0.05, z + 0.08), (x + 0.05, -0.36, z), (x + 0.1, -0.37, z - L * 0.4), (x - 0.03, -0.34, z - L * 0.75), (x + 0.05, -0.33, z - L)], [0.05, 0.045, 0.032, 0.02, 0], 'env', 'wood_dd', seg=4, caps=False)
        p.moss((-0.9, -0.32, 0.4), 0.26, 0.09, sx=1.8, sy=0.5); p.moss((1.3, -0.2, 3.03), 0.24, 0.05, sx=1.6, sy=0.9); p.moss((-1.2, 0.1, 3.03), 0.3, 0.05, sx=1.5)

    @prop('d_wall_low', dirt=0.35, dirt_c='#3e4a3c', fold={'srfw_moss': 'env'})
    def _(p):
        R = p.rnd
        p.box((4.0, 0.4, 0.56), (0, 0, 0.28), 'srf_stone_block', 'grout')
        for f in ('-y', '+y'): p.face_stones(4.0, 0.56, -0.2, course=0.28, brick=0.68, depth=0.09, cols=DS, bev=0.035, face=f)
        wall_top(p, 0.56, 6, d=0.7, h=0.15)
        p.moss((0.9, -0.05, 0.7), 0.26, 0.05, sx=1.7)

    @kit('dun_torch', dirt=0.0, ground=False)
    def _(p):
        p.sc('dtorch')
        p.tube([(0, -0.07, 1.62), (0.0, -0.07, 2.36)], [0.035, 0.055], 'srf_timber', 'wood_d', seg=6)
        p.lathe([(0.06, 2.28), (0.115, 2.34), (0.12, 2.46), (0.085, 2.54), (0, 2.56)], 7, 'srf_timber', 'char', loc=(0, -0.07, 0))
        p.flame((0, -0.07, 2.47), 0.5, 0.17, 4)

    @prop('d_shelf', dirt_h=0.4, fold={'srf_planks': 'srf_timber', 'srfw_iron': 'env'})
    def _(p):
        # a gondola from the old supermarket: steel uprights, four shelves with price strips, what is left of the stock
        R = p.rnd; p.sc('dshelf')
        zs = (0.2, 0.74, 1.28, 1.8)
        tins = ('red', 'yellow', 'teal', 'blue', 'green', 'orange', 'cream')
        for k, z in enumerate(zs):
            for face in (0, 180):
                with p.at((0, 0, z + 0.03), rz=face):
                    x = -0.82
                    while x < 0.78:
                        q = R.random()
                        if q < (0.2 if face == 0 else 0.45): x += R.uniform(0.12, 0.3); continue
                        c = R.choice(tins)
                        if q < 0.55:                                       # tins, stacked two high here and there
                            for s in range(1 if R.random() < 0.6 else 2):
                                p.lathe([(0.066, 0), (0.066, 0.15), (0.055, 0.162), (0, 0.158)], 7, 'env', c, loc=(x + 0.07, -0.12 + R.uniform(-0.02, 0.02), s * 0.162))
                                p.lathe([(0.0685, 0.045), (0.0685, 0.105)], 7, 'env', 'cream', loc=(x + 0.07, -0.12, s * 0.162))
                            x += 0.155
                        elif q < 0.85:                                     # cartons
                            w, h = R.uniform(0.13, 0.22), R.uniform(0.2, 0.34); p.box((w, 0.14, h), (x + w / 2, -0.12, h / 2), 'env', c, rz=R.uniform(-9, 9)); p.box((w * 0.7, 0.012, h * 0.3), (x + w / 2, -0.196, h * 0.6), 'env', 'cream', rz=0); x += w + 0.025
                        else:                                              # a jar of something
                            p.lathe([(0.075, 0), (0.08, 0.04), (0.08, 0.15), (0.055, 0.19), (0.06, 0.2), (0.06, 0.235), (0, 0.235)], 7, 'env', R.choice(('apple_g', 'plum', 'orange')), loc=(x + 0.08, -0.12, 0)); x += 0.18
        for x, y, r in ((0.62, -0.34, 70), (-0.5, 0.33, 10)):              # fallen stock (inside the blocker's circle)
            p.tube([(x, y, 0.065), (x + 0.12, y + 0.05, 0.065)], 0.065, 'env', 'yellow', seg=7)
