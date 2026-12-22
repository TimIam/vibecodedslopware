"""The dungeon kit (dun_*), the dungeon props (d_*) and the loot (see props.py). Everything here is tinted per dungeon by
js/scenery.js, so the stone is a neutral warm grey and the details are ones that any of them could have."""
import math
from propkit import mix, shade, tau
from props_town import heap, lantern
from mathutils import Vector


def register(prop, kit):
    DS = ('dstone', 'dstone', 'dstone_l', 'dstone_d')

    def dmoss(p, loc, r, h, **k): p.moss(loc, r, h, col='#5a6142', n=2, **k)          # cellar moss: grey, and glad of any light

    @kit('dun_floor', dirt=0.0, ao_d=0.35, ao_k=1.0, jit=0.05)
    def _(p):
        R = p.rnd; used = set()
        p.add([(-2, -2, -0.055), (2, -2, -0.055), (2, 2, -0.055), (-2, 2, -0.055)], [(0, 1, 2, 3)], 'srf_stone_smooth', 'grout')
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
                            p.add(f + m, [(0, 1, 2, 3)] + [(4 + k, 4 + (k + 1) % 4, (k + 1) % 4, k) for k in range(4)], 'srf_stone_smooth', shade(col, R.uniform(0.94, 1.05)))
                    else:
                        p.add(top + low, [(0, 1, 2, 3)] + [(4 + k, 4 + (k + 1) % 4, (k + 1) % 4, k) for k in range(4)], 'srf_stone_smooth', col)

    def wall_top(p, z, n=6, w=4.0, d=0.74, h=0.13):
        x = -w / 2
        for k in range(n):
            q = w / n * p.rnd.uniform(0.8, 1.2) if k < n - 1 else w / 2 - x
            p.stone(q - 0.015, d * p.rnd.uniform(0.95, 1.03), h, (x + q / 2, p.rnd.uniform(-0.01, 0.01), z + h / 2), 'srf_stone_smooth', p.rnd.choice(DS), bev=0.03, rough=0.012); x += q

    @kit('dun_wall', dirt=0.4, dirt_h=0.9, dirt_c='#3e4a3c', fold={'srfw_moss': 'env'})
    def _(p):
        R = p.rnd
        for f in (0, 180):
            with p.at(rz=f):
                p.ashlar(4.0, 2.8, -0.24, 0.0, 'dstone', '-y', 0.3, DS, 0.055)
                x = -2.0                                                         # the plinth: big rough blocks
                while x < 1.99:
                    w = R.uniform(0.8, 1.2); w = 2 - x if 2 - x - w < 0.5 else w
                    p.tile5(w - 0.02, 0.4, 0.14, (x + w / 2, -0.24, 0.2), 'srf_stone_smooth', R.choice(('dstone_d', 'dstone')), 0.05, 0.016); x += w
                # the shelf-edge strip these cellars were fitted with, price cards still in it, a length torn away
                a, b = (-1.98, 0.75) if f == 0 else (-0.6, 1.98)
                p.box((b - a, 0.05, 0.11), ((a + b) / 2, -0.315, 2.44), 'env', 'cream', bev=0.012); p.box((b - a, 0.02, 0.035), ((a + b) / 2, -0.345, 2.405), 'env', 'red_d')
                x = a + 0.3
                while x < b - 0.2:
                    p.tag((x, -0.352, 2.45), k=R.uniform(0.75, 1.0), col=R.choice(('white', 'yellow', 'cream')), bar=R.choice(('red', 'ink'))); x += R.uniform(0.45, 0.9)
                p.face_stones(4.0, 0.3, -0.24, course=0.3, brick=0.72, z0=2.6, depth=0.1, cols=('dstone_l', 'dstone'), bev=0.035, gap=0.02)
        wall_top(p, 2.9)
        for f in ('-x', '+x'): p.ashlar(0.46, 2.9, -1.99, 0.0, 'dstone', f, 0, DS)
        for x, z, L in ((-1.55, 2.95, 0.9), (0.4, 2.95, 1.3), (1.62, 2.95, 0.7)):   # roots that have come through the top
            p.tube([(x - 0.12, 0.12, z), (x - 0.04, -0.08, z + 0.125), (x + 0.03, -0.35, z + 0.07), (x + 0.1, -0.385, z - L * 0.4), (x - 0.03, -0.35, z - L * 0.75), (x + 0.05, -0.33, z - L)], [0.05, 0.055, 0.05, 0.036, 0.022, 0], 'env', '#6b5038', seg=6, caps=False)
        dmoss(p, (-0.9, -0.32, 0.4), 0.2, 0.07, sx=1.8, sy=0.5); dmoss(p, (1.3, -0.2, 3.02), 0.2, 0.04, sx=1.6, sy=0.9)

    @prop('d_wall_low', dirt=0.35, dirt_c='#3e4a3c', fold={'srfw_moss': 'env'})
    def _(p):
        R = p.rnd
        for f in ('-y', '+y'): p.ashlar(4.0, 0.6, -0.27, 0.0, 'dstone', f, 0.35, DS, 0.055)
        for f in ('-x', '+x'): p.ashlar(0.52, 0.6, -1.99, 0.0, 'dstone', f, 0, DS)
        wall_top(p, 0.56, 6, d=0.7, h=0.15)
        dmoss(p, (0.9, -0.05, 0.69), 0.2, 0.035, sx=1.7)

    @kit('dun_torch', dirt=0.0, ground=False)
    def _(p):
        p.sc('dtorch')
        p.tube([(0, -0.07, 1.62), (0.0, -0.07, 2.36)], [0.035, 0.055], 'srf_timber', 'wood_d', seg=6)
        p.lathe([(0.06, 2.28), (0.115, 2.34), (0.12, 2.46), (0.085, 2.54), (0, 2.56)], 7, 'srf_timber', 'char', loc=(0, -0.07, 0))
        p.flame((0, -0.07, 2.47), 0.5, 0.17, 4)

    @prop('d_shelf', dirt_h=0.4, fold={'srfw_iron': 'srfw_paint_worn', 'env': 'srfw_paint_worn'})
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
                        if q < (0.26 if face == 0 else 0.6): x += R.uniform(0.12, 0.3); continue
                        c = R.choice(tins)
                        if q < 0.55:                                       # tins, stacked two high here and there
                            for s in range(1 if R.random() < 0.6 else 2):
                                p.lathe([(0.066, 0), (0.066, 0.15), (0.055, 0.162), (0, 0.158)], 6, 'env', c, loc=(x + 0.07, -0.12 + R.uniform(-0.02, 0.02), s * 0.162))
                                p.lathe([(0.0685, 0.045), (0.0685, 0.105)], 6, 'env', 'cream', loc=(x + 0.07, -0.12, s * 0.162))
                            x += 0.155
                        elif q < 0.85:                                     # cartons
                            w, h = R.uniform(0.13, 0.22), R.uniform(0.2, 0.34); p.box((w, 0.14, h), (x + w / 2, -0.12, h / 2), 'env', c, rz=R.uniform(-9, 9)); p.box((w * 0.7, 0.012, h * 0.3), (x + w / 2, -0.196, h * 0.6), 'env', 'cream', rz=0); x += w + 0.025
                        else:                                              # a jar of something
                            p.lathe([(0.075, 0), (0.08, 0.04), (0.08, 0.15), (0.055, 0.19), (0.06, 0.2), (0.06, 0.235), (0, 0.235)], 7, 'env', R.choice(('apple_g', 'plum', 'orange')), loc=(x + 0.08, -0.12, 0)); x += 0.18
        for x, y, r in ((0.62, -0.34, 70), (-0.5, 0.33, 10)):              # fallen stock (inside the blocker's circle)
            p.tube([(x, y, 0.065), (x + 0.12, y + 0.05, 0.065)], 0.065, 'env', 'yellow', seg=7)

    @kit('dun_pillar', dirt=0.4, dirt_h=0.8, dirt_c='#3e4a3c', fold={'srfw_moss': 'env'})
    def _(p):
        S = 'srf_stone_smooth'
        p.stone(0.94, 0.94, 0.3, (0, 0, 0.15), S, 'dstone_d', bev=0.05, rough=0.02); p.stone(0.78, 0.78, 0.16, (0, 0, 0.38), S, 'dstone_l', bev=0.04)
        p.sc('dpil')
        for z in (1.25, 2.4): p.lathe([(0.31, z - 0.02), (0.29, z), (0.31, z + 0.02)], 16, S, 'grout', o='cyl')            # the joints between the drums
        for k in range(8):
            a = tau * (k + 0.5) / 8
            if k != 6 and k != 5: p.box((0.055, 0.05, 1.05), (math.cos(a) * 0.31, math.sin(a) * 0.31, 1.28), S, 'dstone_l', rz=math.degrees(a), bev=0)
        p.stone(0.72, 0.72, 0.16, (0, 0, 2.76), S, 'dstone_l', bev=0.045); p.stone(0.94, 0.94, 0.2, (0, 0, 2.94), S, 'dstone', bev=0.045)
        for k in range(4): a = tau * k / 4; p.stone(0.2, 0.2, 0.2, (math.cos(a) * 0.36, math.sin(a) * 0.36, 2.66), S, 'dstone_d', bev=0.05, rz=math.degrees(a) + 45)
        dmoss(p, (-0.3, -0.36, 0.3), 0.18, 0.06); p.tube([(0.3, 0.2, 3.0), (0.36, -0.2, 2.8), (0.33, -0.3, 2.3), (0.36, -0.2, 1.75), (0.3, -0.26, 1.35)], [0.045, 0.04, 0.03, 0.02, 0], 'env', 'wood_dd', seg=4, caps=False)

    @kit('dun_door', dirt=0.4, dirt_h=0.9, dirt_c='#3e4a3c', fold={'srfw_moss': 'env'})
    def _(p):
        R = p.rnd; S = 'srf_stone_smooth'
        for sx in (-1, 1):
            with p.at((sx * 1.5, 0, 0)):
                for f in ('-y', '+y'): p.ashlar(1.0, 2.6, -0.4, 0.0, 'dstone', f, 0.35, DS, 0.055)
                for f in ('-x', '+x'): p.ashlar(0.8, 2.6, -0.5, 0.0, 'dstone', f, 0.12, DS, 0.045)
                p.stone(1.1, 0.96, 0.36, (0, 0, 0.18), S, 'dstone_d', bev=0.05, rough=0.02); p.stone(1.08, 0.94, 0.16, (0, 0, 2.62), S, 'dstone_l', bev=0.04)
        for k in range(9):                                                      # wedge stones over the opening, the keystone standing out
            a0, a1 = math.pi * k / 9 + 0.012, math.pi * (k + 1) / 9 - 0.012; key = k == 4
            ri, ro = 1.0, 1.52 + (0.16 if key else R.uniform(-0.03, 0.04)); y = 0.5 if key else 0.43 + R.uniform(0, 0.02)
            v = [(math.cos(a) * r, yy, 2.68 + math.sin(a) * r * 0.86) for yy in (-y, y) for a, r in ((a0, ri), (a0, ro), (a1, ro), (a1, ri))]
            p.add(v, [(0, 1, 2, 3), (7, 6, 5, 4), (4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3)], S, shade(R.choice(DS), R.uniform(0.95, 1.1)))
        for f in (0, 180):                                                      # the masonry over the arch
            with p.at(rz=f):
                for sx in (-1, 1):
                    n = 6; low = [(sx * (2.0 if j == 0 else math.cos(j * math.pi / 2 / n) * 1.5), -0.37, 2.7 if j == 0 else 2.68 + math.sin(j * math.pi / 2 / n) * 1.29) for j in range(n + 1)]
                    pts = low + [(0, -0.37, 4.12), (sx * 2.0, -0.37, 4.12)]
                    p.add(pts, [tuple(range(len(pts)))[::sx]], 'srf_stone_block', 'dstone', 'wall')
        for sx in (-1, 1): p.ashlar(0.74, 1.44, -2.0, 2.7, 'dstone', '+x' if sx > 0 else '-x', 0, DS)
        x = -2.05
        for k in range(5): w = 0.82; p.stone(w - 0.02, 0.92 + R.uniform(-0.02, 0.03), 0.2, (x + w / 2, 0, 4.2), S, R.choice(DS), bev=0.045); x += w
        for sx in (-1, 1):
            with p.at((sx * 1.0, 0, 0), rz=sx * 70):
                with p.at((-sx * 0.5, 0, 0)):
                    with p.at(rz=0 if sx < 0 else 180): p.sc('ddor')
        p.sc('dsgn')
        for x, L in ((-1.3, 1.2), (1.05, 0.7)): p.tube([(x, 0, 4.3), (x + 0.05, -0.48, 4.24), (x + 0.1, -0.5, 4.2 - L * 0.5), (x, -0.47, 4.2 - L)], [0.05, 0.045, 0.03, 0], 'env', 'wood_dd', seg=4, caps=False)
        dmoss(p, (1.4, -0.42, 0.38), 0.24, 0.06, sy=0.5); dmoss(p, (-0.7, 0, 4.29), 0.32, 0.06)

    @kit('dun_stairs', dirt=0.2, dirt_c='#3e4a3c', fold={'srfw_moss': 'env', 'srfw_iron': 'env'})
    def _(p):
        # the way down: a stone kerb, worn treads sinking into a warm light, an iron rail and an exit arrow
        R = p.rnd; S = 'srf_stone_smooth'
        for sx in (-1, 1):
            for f in (('+x', '-x') if sx > 0 else ('-x', '+x')):
                with p.at((sx * 1.35, 0.1, 0)): p.ashlar(3.4, 0.44, -0.2, 0.0, 'dstone', f, 0.2, DS, 0.04)
            with p.at((sx * 1.35, 0.1, 0)): p.box((0.4, 0.05, 0.44), (0, -1.68, 0.22), S, 'dstone')
            for k in range(5): p.stone(0.48, 0.67, 0.15, (sx * 1.35, -1.25 + k * 0.68, 0.5), S, R.choice(DS), bev=0.04)
        p.ashlar(3.1, 0.44, -1.8, 0.0, 'dstone', '+y', 0.2, DS, 0.04); p.box((2.3, 0.05, 0.44), (0, 1.42, 0.22), S, 'dstone')
        for k in range(4): p.stone(0.74, 0.46, 0.15, (-1.13 + k * 0.755, 1.62, 0.5), S, R.choice(DS), bev=0.04)
        p.add([(-1.15, -1.55, 0.015), (1.15, -1.55, 0.015), (1.15, 1.42, 0.015), (-1.15, 1.42, 0.015)], [(0, 1, 2, 3)], 'env', '#0a080c', 'flat.nodirt')
        n = 6
        for i in range(n):                                                      # each tread darker and narrower than the last: it reads as depth
            k = 1.05 - i * 0.15; y = -1.36 + i * 0.45; w = 2.24 - i * 0.12
            p.add([(-w / 2, y - 0.17, 0.05), (w / 2, y - 0.17, 0.05), (w / 2 - 0.05, y + 0.16, 0.05), (-w / 2 + 0.05, y + 0.16, 0.05)], [(0, 1, 2, 3)], S, shade('dstone_l', k), 'nowear')
            p.add([(-w / 2, y - 0.21, 0.048), (w / 2, y - 0.21, 0.048), (w / 2, y - 0.17, 0.05), (-w / 2, y - 0.17, 0.05)], [(0, 1, 2, 3)], 'env', shade('yellow', k * 0.85), 'nowear')
        p.add([(-0.72, 1.12, 0.055), (0.72, 1.12, 0.055), (0.62, 1.4, 0.055), (-0.62, 1.4, 0.055)], [(0, 1, 2, 3)], 'glow_fire', '#ff8a2a')
        for x in (-1.35, 1.35): p.tube([(x, 1.55, 0.5), (x, 1.55, 1.12)], 0.03, 'env', 'iron', seg=6)
        p.tube([(-1.35, 1.55, 1.1), (1.35, 1.55, 1.1)], 0.028, 'env', 'iron', seg=6)
        p.box((0.86, 0.045, 0.36), (0, 1.5, 1.08), 'env', 'green_d', bev=0.015)                                    # a green board with a man running down an arrow
        p.box((0.3, 0.012, 0.07), (-0.12, 1.472, 1.08), 'env', 'white', o='tag'); p.add([(0.05, 1.466, 0.96), (0.05, 1.466, 1.2), (0.24, 1.466, 1.08)], [(0, 2, 1)], 'env', 'white', 'tag')
        dmoss(p, (-1.35, -0.6, 0.57), 0.2, 0.05); dmoss(p, (1.3, 1.5, 0.57), 0.22, 0.05)

    @kit('loot_chest', dirt=0.25, dirt_h=0.15, fold={'srfw_iron': 'srfw_brass'})
    def _(p):
        p.sc('lch'); n = 6
        pt = lambda a, r=1.0: (-math.cos(a) * 0.27 * r, 0.375 + math.sin(a) * 0.215 * r)
        for i in range(n):                                                      # the lid: six bevelled staves, brass hoops over them
            a0, a1 = math.pi * i / n + 0.02, math.pi * (i + 1) / n - 0.02
            (y0, z0), (y1, z1), (u0, w0), (u1, w1) = pt(a0), pt(a1), pt(a0, 0.86), pt(a1, 0.86)
            p.add([(-0.41, y0, z0), (0.41, y0, z0), (0.41, y1, z1), (-0.41, y1, z1), (-0.41, u0, w0), (0.41, u0, w0), (0.41, u1, w1), (-0.41, u1, w1)], [(0, 1, 2, 3), (4, 5, 1, 0), (6, 7, 3, 2), (5, 6, 2, 1), (7, 4, 0, 3)], 'srf_timber', p.rnd.choice(('wood', 'wood_d', 'wood')))
        for sx in (-1, 1): p.add([(sx * 0.395,) + pt(math.pi * i / n, 0.97) for i in range(n + 1)], [tuple(range(n + 1))[::sx]], 'srf_timber', 'wood_d')
        for x in (-0.36, 0.0, 0.36): p.sheet([[(x + d, *pt(math.pi * i / n, 1.07)) for d in ((0.045, -0.045) if x else (0.06, -0.06))] for i in range(n + 1)], 'srfw_brass', 'brass', 0.0)
        p.box((0.62, 0.02, 0.028), (0, -0.287, 0.388), 'glow_warm', '#ffd58a')
        g = [[(x, -0.29 - 0.05 * t + 0.03 * math.sin(t * 5), 0.37 - 0.2 * t) for x in (0.16, 0.27)] for t in (0, 0.35, 0.7, 1.0)]                      # a receipt, shut in the lid
        p.sheet(g, 'env', 'white', 0.004)
        for t in (0.3, 0.5, 0.7): p.box((0.07, 0.006, 0.01), (0.21, -0.296 - 0.05 * t + 0.03 * math.sin(t * 5), 0.37 - 0.2 * t), 'env', 'ink', o='tag')

    @kit('loot_crate', dirt=0.25, dirt_h=0.12)
    def _(p):
        from props_town import crate1
        crate1(p, (0, 0, 0), 0.62)
        p.tag((0.0, -0.325, 0.33), k=2.1, col='yellow'); p.box((0.66, 0.05, 0.05), (0, 0, 0.622), 'env', 'red'); p.box((0.05, 0.66, 0.05), (0, 0, 0.624), 'env', 'red')

    @prop('d_rubble', dirt=0.2)
    def _(p):
        R = p.rnd; S = 'srf_stone_smooth'
        for k in range(7):
            a, r, s = R.uniform(0, tau), (0.0 if k == 0 else R.uniform(0.3, 0.72)), (0.38 if k == 0 else R.uniform(0.14, 0.32))
            p.stone(s * 1.5, s, s * 0.75, (math.cos(a) * r, math.sin(a) * r, s * 0.28), S, R.choice(DS), bev=s * 0.13, rot=(R.uniform(-22, 22), R.uniform(-22, 22), R.uniform(0, 90)), rough=0.03)
        for k in range(6): a, r = R.uniform(0, tau), R.uniform(0.35, 0.85); p.blob(R.uniform(0.04, 0.08), (math.cos(a) * r, math.sin(a) * r, 0.03), S, R.choice(DS), sub=0, amp=0.2)
        p.box((0.6, 0.04, 0.1), (0.15, -0.35, 0.22), 'env', 'cream', rot=(20, 14, 24), bev=0.012); p.tag((0.12, -0.39, 0.22), rz=24, rx=-20, k=0.9)

    @prop('d_roots', dirt=0.0)
    def _(p):
        R = p.rnd
        for k in range(6):
            a = tau * k / 6 + R.uniform(-0.3, 0.3); L = R.uniform(0.95, 1.45); b = a
            pts = [(0, 0, 0.2)]
            for j in range(1, 5): b += R.uniform(-0.4, 0.4); q = L * j / 4; pts.append((math.cos((a + b) / 2) * q, math.sin((a + b) / 2) * q, (0.2, 0.17, 0.05, 0.0)[j - 1] + (0.1 if j == 2 else 0)))
            p.tube(pts, [0.17, 0.12, 0.09, 0.06, 0], 'srf_bark', 'wood_d', seg=6, caps=False)
            m = Vector(pts[2]); p.tube([m, m + Vector((math.cos(b + 0.8) * 0.3, math.sin(b + 0.8) * 0.3, -0.06)), m + Vector((math.cos(b + 0.6) * 0.5, math.sin(b + 0.6) * 0.5, -0.12))], [0.05, 0.035, 0], 'srf_bark', 'wood_d', seg=4, caps=False)
        p.blob(0.34, (0, 0, 0.16), 'srf_bark', 'wood_d', (1, 1, 0.9), sub=1, amp=0.25, flat=-0.2)
        for x, y, s in ((0.32, -0.3, 1.0), (0.46, -0.2, 0.7), (0.24, -0.42, 0.6)): p.tube([(x, y, 0), (x, y, 0.2 * s)], [0.03, 0.02], 'env', 'stalk', seg=4, caps=False); p.lathe([(0.02, 0.15 * s), (0.1 * s, 0.17 * s), (0.07 * s, 0.25 * s), (0, 0.28 * s)], 6, 'glow_green', '#8dff7a', loc=(x, y, 0))

    @prop('d_brazier', dirt=0.0)
    def _(p):
        p.sc('dbrz')
        for k in range(7): a = tau * k / 7; p.blob(0.12, (math.cos(a) * 0.27, math.sin(a) * 0.27, 1.38), 'srfw_iron', 'char', sub=0, amp=0.2)
        p.lathe([(0.3, 1.36), (0, 1.42)], 8, 'glow_fire', '#ff8a2a'); p.flame((0, 0, 1.38), 0.62, 0.34, 6)

    @prop('d_banner', dirt=0.3, dirt_h=1.2, ground=False)
    def _(p):
        # a sale banner nobody took down
        p.tube([(-0.53, -0.055, 2.68), (0.53, -0.055, 2.68)], 0.028, 'env', 'brass_d', seg=6)
        for sx in (-1, 1): p.dome(0.045, (sx * 0.53, -0.055, 2.68), 'env', 'brass', seg=6, rows=1, skirt=0.9)
        N = 7; lows = (0.95, 0.72, 0.9, 0.66, 1.02, 0.8, 0.98)
        g = [[(-0.45 + 0.9 * k / (N - 1), -0.055 - 0.02 * math.sin(k * 2.1 + z * 3), (2.67 - (2.67 - lows[k]) * z)) for k in range(N)] for z in (0, 0.3, 0.62, 0.88, 1.0)]
        p.sheet(g, 'srf_canvas', 'red_d', 0.014, cols=['red_d', 'red', 'red', 'red', 'red', 'red_d'])
        p.box((0.92, 0.02, 0.05), (0, -0.085, 2.5), 'env', 'yellow', o='tag'); p.box((0.92, 0.02, 0.04), (0, -0.085, 1.36), 'env', 'yellow', o='tag')
        with p.at((0, -0.088, 1.95), rot=(0, -24, 0)):                          # a percent sign, struck large
            p.box((0.075, 0.016, 0.62), (0, 0, 0), 'env', 'cream', rot=(0, 24, 0), o='tag')
        for x, z in ((-0.17, 2.12), (0.17, 1.78)): p.lathe([(0.055, 0), (0.115, 0), (0.115, 0.016), (0.055, 0.016), (0.055, 0)], 10, 'env', 'cream', loc=(x, -0.085, z), rot=(90, 0, 0), o='tag')

    @prop('d_icicles', dirt=0.0, ground=False)
    def _(p):
        R = p.rnd
        p.tube([(-0.98, 0, 2.86), (-0.4, 0.02, 2.88), (0.3, -0.02, 2.86), (0.98, 0, 2.88)], [0.04, 0.09, 0.08, 0.03], 'srfw_ice', 'ice', seg=5)
        for k in range(8): x = -0.9 + k * 0.257 + R.uniform(-0.05, 0.05); p.icicle((x, R.uniform(-0.05, 0.05), 2.88), R.uniform(0.3, 0.88), R.uniform(0.05, 0.085), mat='glow_ice' if k % 3 == 0 else 'srfw_ice')

    @prop('d_pallet', dirt=0.25, dirt_h=0.3, fold={'srfw_iron': 'env'})
    def _(p):
        from props_town import crate1, binful
        for y in (-0.5, 0.0, 0.5): p.box((1.16, 0.1, 0.08), (0, y, 0.05), 'srf_timber', 'wood_d')
        for k in range(5): p.beam((-0.48 + k * 0.24, -0.6, 0.12), (-0.48 + k * 0.24, 0.6, 0.12), 0.18, 0.045, col=p.rnd.choice(('wood_l', 'wood', 'wood_g')), bev=0.01)
        crate1(p, (-0.27, 0.2, 0.145), 0.52, rz=4, tag='white'); crate1(p, (0.3, 0.26, 0.145), 0.46, rz=-9, cols={'wood': 'wood_g'}); p.sack((0.26, -0.3, 0.145), 0.46, 0.22, 'burlap'); p.sack((-0.24, -0.32, 0.145), 0.36, 0.21, 'canvas', open_top='potato')
