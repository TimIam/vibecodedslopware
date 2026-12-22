"""Each people's own market stall and lamp, and the set dressing of the Tinker Terraces and the Cold Chain (see props.py)."""
import math
from propkit import mix, shade, tau
from props_town import heap, binful, lantern, crate1


def register(prop, kit):
    BRASS = dict(fold={'srfw_brass': 'srfw_copper'})

    def cap(p, loc, r, h, col, spot='cream', seg=14, gill=True, spots=9, mat='srfw_mushroom_cap', tilt=(0, 0, 0)):
        """A mushroom cap: swollen, its rim curled in, gills like folded paper beneath, warts that sit where they like."""
        with p.at(loc, rot=tilt):
            i = len(p.p); p.lathe([(r * 0.93, -h * 0.1), (r, 0.0), (r * 0.97, h * 0.2), (r * 0.82, h * 0.52), (r * 0.52, h * 0.84), (r * 0.2, h * 0.98), (0, h)], seg, mat, col); p._rough(p.p[i], r * 0.035, 1.4)
            if gill:
                p.lathe([(r * 0.16, -h * 0.03), (r * 0.6, h * 0.0), (r * 0.94, -h * 0.09)], seg * 2, 'env', 'gill', ribs=0.07)
            for k in range(spots):
                a = k * 2.4; t = 0.25 + 0.6 * ((k * 0.37) % 1); q = r * t; z = h * (1 - t ** 2.3) * 0.99
                p.dome(r * p.rnd.uniform(0.07, 0.14), (math.cos(a) * q, math.sin(a) * q, z), 'env', spot, h=r * 0.05, seg=6, rows=1, skirt=0.2, o='nowear', rot=(-math.sin(a) * t * 38, math.cos(a) * t * 38, 0))

    def shroom(p, loc, h=0.2, r=0.09, col='cap_r', glow=None, lean=0):
        with p.at(loc, rot=(lean, 0, 0)):
            p.tube([(0, 0, 0), (0, 0, h * 0.8)], [r * 0.38, r * 0.26], 'env', 'stalk', seg=5, caps=False)
            p.lathe([(r * 0.3, h * 0.7), (r, h * 0.74), (r * 0.72, h * 1.02), (0, h * 1.16)], 7, glow or 'env', col)

    @prop('stall_moss', fold={'srfw_moss': 'env', 'srf_canvas': 'env'})
    def _(p):
        R = p.rnd
        p.tube([(-1.35, -0.1, 0.76), (-0.4, -0.13, 0.78), (0.5, -0.08, 0.77), (1.35, -0.1, 0.76)], [0.27, 0.29, 0.28, 0.25], 'srf_bark', 'wood', seg=9)     # the log counter, adzed flat on top
        p.box((2.62, 0.5, 0.06), (0, -0.1, 1.0), 'srf_timber', 'wood_l', bev=0.015)
        for sx in (-1, 1): p.lathe([(0.36, 0), (0.27, 0.12), (0.25, 0.56)], 8, 'srf_bark', 'wood_d', loc=(sx * 0.9, -0.1, 0), o='cyl')
        p.tube([(0.1, 0.8, 0), (0.0, 0.76, 0.7), (-0.06, 0.66, 1.7), (0, 0.45, 2.9)], [0.4, 0.29, 0.24, 0.3], 'env', 'stalk', seg=10)
        p.lathe([(0.27, 2.24), (0.5, 2.1), (0.53, 2.14), (0.26, 2.34)], 10, 'env', 'stalk_d', loc=(-0.02, 0.58, 0), ribs=0.12)       # the ring on the stalk
        cap(p, (0, 0.4, 2.72), 1.86, 1.02, 'cap_r', seg=16, spots=13)
        for k, (c, col) in enumerate((('cap_p', 0), ('#d09a3a', 0), ('cap_t', 0), ('cap_r', 0))):
            x = -0.98 + k * 0.65
            with p.at((x, -0.22, 1.03), rot=(12, 0, 0)):
                p.lathe([(0.2, 0), (0.26, 0.13), (0.24, 0.15), (0.2, 0.09), (0, 0.09)], 9, 'env', 'burlap_d')
                for j in range(6): a = j * 1.05; q = 0.12 if j else 0; shroom(p, (math.cos(a) * q, math.sin(a) * q, 0.07), 0.17, 0.085, c, lean=R.uniform(-14, 14))
                if k % 2 == 0: p.tag((0.08, -0.27, 0.06), k=1.0)
        for sx, z in ((-1.25, 2.05), (1.2, 2.2), (0.55, 2.32)):
            p.rope([(sx, -0.5, 2.7), (sx, -0.5, z + 0.14)], 0.012, 'wood_d'); p.lathe([(0, -0.14), (0.1, -0.11), (0.13, 0.02), (0.08, 0.12), (0, 0.14)], 7, 'glow_green', 'cream', loc=(sx, -0.5, z)); p.lathe([(0.1, 0.09), (0.1, 0.15), (0, 0.17)], 7, 'env', 'wood_d', loc=(sx, -0.5, z))
        for x, y, h, c in ((-1.4, -0.75, 0.42, 'cap_t'), (-1.15, -0.85, 0.25, 'cap_t'), (1.4, -0.7, 0.34, '#d09a3a'), (0.75, 1.1, 0.55, 'cap_p')): shroom(p, (x, y, 0), h, h * 0.42, c)
        p.moss((-0.3, 0.8, 0.03), 0.45, 0.16); p.moss((0.95, -0.25, 0.05), 0.35, 0.12)

    @prop('stall_brass', **BRASS)
    def _(p):
        R = p.rnd; p.sc('bst')
        n = 7; X = 1.42                                                        # the barrel roof: beaten copper sheets, one gone green, brass ribs over the seams
        for s in range(4):
            x0, x1 = -X + 2 * X * s / 4, -X + 2 * X * (s + 1) / 4; c = ('copper', 'verdi', 'copper', 'copper_d')[s]
            g = [[(x, -math.cos(math.pi * k / n) * 0.97, 2.24 + math.sin(math.pi * k / n) * 0.62) for x in (x0, x1)] for k in range(n + 1)]
            p.sheet(g, 'srfw_copper', c, 0.035)
        for x in (-X, -X / 2, 0, X / 2, X): p.tube([(x, -math.cos(math.pi * k / n) * 1.0, 2.24 + math.sin(math.pi * k / n) * 0.65) for k in range(n + 1)], 0.032, 'srfw_brass', 'brass', seg=4)
        for x, r, c in ((-0.95, 0.24, 'brass'), (-0.38, 0.17, 'copper'), (0.12, 0.27, 'brass')):       # gears on the counter, leaning on one another
            with p.at((x, -0.28, 1.0 + r * 0.75), rot=(-58, 0, R.uniform(-10, 10)), scale=r * 2): p.sc('kpinion', cols={'copper': c}, mats={'srfw_copper': 'env', 'srfw_brass': 'env', 'srfw_iron': 'env'})
        for k in range(5): p.lathe([(0.05, 0), (0.06, 0.04), (0.055, 0.17), (0.02, 0.2), (0.02, 0.24), (0, 0.24)], 7, 'srfw_brass', R.choice(('brass', 'copper', 'steel')), loc=(0.6 + k * 0.15, -0.45 + (k % 2) * 0.17, 1.0))
        p.box((0.4, 0.3, 0.26), (0.9, 0.3, 1.13), 'srf_timber', 'wood_r', bev=0.02); p.lathe([(0.05, 0), (0.11, 0.16), (0.17, 0.24)], 9, 'srfw_brass', 'brass', loc=(0.9, 0.3, 1.26), rot=(50, 0, 0))
        with p.at((-1.0, -0.98, 2.2), scale=0.95): p.sc('klamp', mats={'srfw_iron': 'srfw_brass'}, cols={'iron': 'brass', 'iron_d': 'brass_d'})
        with p.at((0, -1.02, 2.62), rot=(78, 0, 0), scale=0.62): p.sc('kgear')
        p.tag((-0.5, -0.8, 0.94), k=1.3); p.tag((0.85, -0.8, 0.94), k=1.3, col='yellow')

    def tusk(p, a, b, c, r, col='bone', seg=8, bands=True):
        pts = [a, tuple(a[i] * 0.45 + b[i] * 0.55 + (c[i] * 0.12) for i in range(3)), b]
        a, b, c = Vector(a), Vector(b), Vector(c); P = [(1 - t) ** 2 * a + 2 * t * (1 - t) * c + t * t * b for t in [k / 6 for k in range(7)]]
        p.tube(P, [r * (1 - (k / 6) ** 1.8) for k in range(7)], 'srfw_bone', col, seg=seg)
        if bands:
            for t in (0.1, 0.17): q = (1 - t) ** 2 * a + 2 * t * (1 - t) * c + t * t * b; q2 = q + (c - a).normalized() * 0.07; p.tube([q, q2], r * 1.08, 'srfw_bone', 'red_d', seg=seg)
    from mathutils import Vector
    p_tusk.append(tusk)

    @prop('stall_tusk', fold={'srfw_hide': 'srf_hide', 'srf_canvas': 'env', 'srfw_iron': 'env'})
    def _(p):
        R = p.rnd
        for sx in (-1, 1): tusk(p, (sx * 1.42, 0.55, 0), (sx * 0.3, 0.45, 2.68), (sx * 1.9, 0.5, 1.9), 0.21)
        p.tube([(-1.35, 0.42, 2.2), (0, 0.42, 2.27), (1.35, 0.42, 2.2)], 0.05, 'srf_timber', 'wood_d', seg=6)
        for sx in (-1, 1): p.beam((sx * 1.44, -0.92, 0), (sx * 1.42, -0.9, 1.86), 0.09, 0.09, col='wood_d', bev=0.02)
        p.tube([(-1.5, -0.9, 1.84), (1.5, -0.9, 1.84)], 0.045, 'srf_timber', 'wood_d', seg=6)
        N = 9                                                                   # stitched hides: a ragged edge, a sag, one red panel
        g = [[(-1.5 + 3.0 * k / (N - 1), 0.5 - 1.55 * t, 2.32 - 0.45 * t - 0.12 * math.sin(math.pi * t) - (0.05 if k % 2 else 0) - (R.uniform(0.02, 0.16) if j == 4 else 0)) for k in range(N)] for j, t in enumerate((0, 0.25, 0.55, 0.85, 1.0))]
        p.sheet([r[::-1] for r in g], 'srf_hide', 'hide', 0.03, cols=['hide', 'hide', '#a87a4c', 'hide', 'red_d', 'hide_d', 'hide', '#c49a68'])
        for k in (2, 4, 5, 7): x = -1.5 + 3.0 * k / (N - 1); [p.tube([(-x - 0.05, y, z), (-x + 0.05, y - 0.03, z + 0.01)], 0.012, 'env', 'bone', seg=3) for y, z in ((0.25, 2.3), (-0.05, 2.2), (-0.35, 2.08), (-0.65, 1.98))]
        for k in range(3): p.beam((-1.2, -0.52 + k * 0.32, 0.66), (1.2, -0.52 + k * 0.32, 0.66), 0.3, 0.09, col=R.choice(('wood', 'wood_l')), bev=0.02)
        for sx in (-1, 1): p.lathe([(0.3, 0), (0.24, 0.1), (0.25, 0.62)], 8, 'srf_timber', 'wood_d', loc=(sx * 0.95, -0.2, 0), o='cyl')
        for k, (c, m) in enumerate((('red', 'red_d'), ('straw', 'wood_r'), ('orange', 'teal'), ('green', 'red_d'))):                          # bowls of spice in cones, a drum
            x = -0.92 + k * 0.42; p.lathe([(0.1, 0), (0.19, 0.12), (0.17, 0.13), (0, 0.11)], 9, 'env', m, loc=(x, -0.42, 0.71)); p.lathe([(0.165, 0.12), (0.06, 0.25), (0, 0.29)], 8, 'env', c, loc=(x, -0.42, 0.71))
        p.lathe([(0.2, 0), (0.25, 0.1), (0.24, 0.4), (0.21, 0.42)], 9, 'srf_hide', 'red_d', loc=(0.92, -0.2, 0.71)); p.lathe([(0.23, 0.39), (0.0, 0.42)], 9, 'srf_hide', 'bone', loc=(0.92, -0.2, 0.71))
        for k in range(4):                                                      # hams and a row of teeth on strings
            x = -0.85 + k * 0.5; z = 2.18; p.rope([(x, 0.4, z), (x, 0.4, z - 0.16)], 0.012); p.lathe([(0, -0.52), (0.1, -0.46), (0.14, -0.3), (0.07, -0.14), (0.03, -0.1)], 7, 'env', 'red_d' if k % 2 else 'wood_r', loc=(x, 0.4, z)); p.lathe([(0.05, -0.12), (0.04, -0.02), (0, 0)], 5, 'env', 'bone', loc=(x, 0.4, z))
        for k in range(3): a = tau * k / 3; p.tube([(1.35 + math.cos(a) * 0.2, -1.2 + math.sin(a) * 0.2, 0), (1.35 - math.cos(a) * 0.05, -1.2 - math.sin(a) * 0.05, 0.42)], 0.025, 'env', 'iron', seg=4)
        p.lathe([(0.08, 0.32), (0.2, 0.42), (0.25, 0.54), (0.2, 0.54), (0, 0.46)], 8, 'env', 'iron', loc=(1.35, -1.2, 0)); p.flame((1.35, -1.2, 0.48), 0.45, 0.2, 4)
        p.tag((-0.5, -0.7, 0.62), k=1.5); p.sack((-1.35, -1.0, 0), 0.5, 0.24, 'hide', open_top='straw_l')

    @prop('stall_fae', fold={'srfw_iron': 'env'})
    def _(p):
        R = p.rnd; W = '#cfc4b0'
        for sx in (-1, 1):
            p.tube([(sx * 1.28, -0.66, 0), (sx * 1.2, -0.6, 0.8), (sx * 1.27, -0.62, 1.6), (sx * 1.16, -0.55, 2.3)], [0.09, 0.07, 0.062, 0.05], 'srf_timber', W, seg=6)
            p.tube([(sx * 1.25, 0.72, 0), (sx * 1.2, 0.66, 1.1), (sx * 1.12, 0.6, 2.36)], [0.09, 0.07, 0.055], 'srf_timber', W, seg=6)
        for k in range(5): p.beam((-1.36, -0.56 + k * 0.28, 0.96), (1.36, -0.56 + k * 0.28, 0.96), 0.265, 0.055, col=mix(W, 'wood_l', R.uniform(0, 0.6)), bev=0.012)
        n = 6                                                                   # the counter skirt: cloth caught up in swags with a shell at each knot
        for k in range(n): x0 = -1.3 + 2.6 * k / n; w = 2.6 / n; p.sheet([[(x0, -0.7, 0.92), (x0 + w / 2, -0.75, 0.92), (x0 + w, -0.7, 0.92)], [(x0, -0.7, 0.52), (x0 + w / 2, -0.78, 0.26), (x0 + w, -0.7, 0.52)]], 'srf_cloth', 'teal' if k % 2 else 'teal_l', 0.012); p.dome(0.06, (x0, -0.75, 0.9), 'env', 'shell', h=0.05, seg=6, rows=1)
        # the canopy: one great scallop shell, ribs running to the back
        N, X = 17, 1.5; cols = ['pearl', 'shell'] * 8; back = (0, 0.85, 2.2)
        rows = []
        for t in (0.04, 0.35, 0.7, 1.0):
            row = []
            for k in range(N):
                a = math.pi * (0.03 + 0.94 * k / (N - 1)); q = t * (1.0 + (0.05 if k % 2 else -0.02) * t)
                row.append((-math.cos(a) * X * q, 0.85 - math.sin(a) * 1.68 * q - 0.0, 2.2 + 0.42 * math.sin(math.pi * min(1, t * 0.72)) - (0.05 if k % 2 else 0) * t - 0.13 * t * t - 0.12 * abs(math.cos(a)) * t))
            rows.append(row)
        p.sheet(rows[::-1], 'env', 'pearl', 0.03, cols=cols)
        p.dome(0.2, back, 'env', 'shell', h=0.2, seg=8, rows=2)
        for k, c in enumerate(('glow_cyan', None, 'glow_cyan', None, 'glow_cyan')):
            p.lathe([(0.055, 0), (0.09, 0.04), (0.085, 0.18), (0.04, 0.24), (0.045, 0.28), (0, 0.29)], 7, c or 'env', '#8ef2ff' if c else ('', 'pink', '', 'violet', '')[k], loc=(-1.0 + k * 0.32, -0.42, 0.99)); 
            if c: p.lathe([(0.055, 0.25), (0.055, 0.31), (0, 0.32)], 6, 'env', 'wood_l', loc=(-1.0 + k * 0.32, -0.42, 0.99))
        with p.at((0.82, -0.4, 0.99), rot=(12, 0, 0)):
            p.lathe([(0.26, 0), (0.33, 0.12), (0.28, 0.12), (0, 0.06)], 10, 'env', 'burlap')
            for k in range(7): a = k * 0.9; q = 0.17 if k else 0; p.dome(0.115, (math.cos(a) * q, math.sin(a) * q, 0.11), 'env', ('orange', 'pink', 'teal_l', 'violet', 'shell', 'yellow', 'pink')[k], h=0.1, seg=6, rows=1)
        for x, z in ((-1.2, 1.95), (1.2, 1.9), (0.0, 2.0)):
            p.rope([(x, -0.75, 2.24), (x, -0.75, z)], 0.01, W); p.lathe([(0, -0.17), (0.12, -0.1), (0.14, 0.0), (0.12, 0.1), (0.04, 0.16), (0, 0.17)], 8, 'glow_cyan', 'cream', loc=(x, -0.75, z - 0.14))
        p.tag((-0.55, -0.8, 0.98), k=1.2); p.tuft((1.3, 0.8, 0), 4, 0.4, 'teal')

    @prop('lamp_post_moss')
    def _(p):
        p.tube([(0, 0, 0), (0.05, 0, 0.4), (-0.03, 0, 1.1), (0.06, 0, 1.9), (0.22, 0, 2.5)], [0.17, 0.105, 0.09, 0.08, 0.1], 'env', 'stalk', seg=8)
        p.lathe([(0.09, 1.72), (0.19, 1.62), (0.2, 1.65), (0.09, 1.8)], 9, 'env', 'stalk_d', loc=(0.05, 0, 0), ribs=0.14)
        p.lathe([(0.1, 2.36), (0.42, 2.42)], 12, 'glow_green', 'cream', loc=(0.22, 0, 0)); cap(p, (0.22, 0, 2.44), 0.48, 0.38, 'cap_t', 'teal_l', seg=11, gill=False, spots=6)
        shroom(p, (-0.17, 0.08, 0), 0.5, 0.17, 'cap_t'); shroom(p, (-0.1, -0.2, 0), 0.3, 0.12, 'cap_t'); p.moss((0.05, 0.02, 0.02), 0.22, 0.1, n=2); p.fold = {'srfw_moss': 'env'}

    @prop('lamp_post_brass', **BRASS)
    def _(p):
        p.sc('blp')

    @prop('lamp_post_tusk', fold={'srfw_iron': 'env', 'srf_canvas': 'env'})
    def _(p):
        p.beam((0, 0, 0), (0.04, 0, 2.3), 0.15, 0.15, col='wood_d', bev=0.035, taper=0.8)
        for sx in (-1, 1): tusk(p, (sx * 0.05, 0, 1.75), (sx * 0.3, 0, 2.86), (sx * 0.72, 0, 2.1), 0.075, seg=6, bands=False)
        for z in (1.68, 1.74, 1.8, 1.86, 0.6): p.tube([(0.03, 0, z), (0.031, 0, z + 0.045)], 0.105, 'env', 'red_d' if z != 1.74 else 'straw', seg=8)
        p.lathe([(0.1, 2.24), (0.24, 2.34), (0.27, 2.46), (0.21, 2.46), (0, 2.4)], 8, 'env', 'iron', loc=(0.04, 0, 0)); p.flame((0.04, 0, 2.42), 0.52, 0.22, 4)
        for sx, c, L in ((-1, 'red', 0.62), (1, 'straw', 0.45)): p.sheet([[(0.02, -0.09 * sx, 1.7), (0.02 - sx * 0.0, -0.12 * sx, 1.7 - L * 0.5)], [(-0.4 * (1 if sx < 0 else -1) * -1, -0.05, 1.52), (-0.02 + sx * 0.12, -0.08, 1.7 - L)]], 'srf_canvas', c, 0.01)
        for k in range(5): a = tau * k / 5; p.stone(0.2, 0.17, 0.16, (math.cos(a) * 0.16, math.sin(a) * 0.16, 0.06), 'env', R_choice(p, ('stone', 'stone_w')), bev=0.045, rz=math.degrees(a), rough=0.02)
        p.dome(0.09, (0.03, -0.12, 1.35), 'env', 'bone', h=0.12, seg=6, rows=2); p.box((0.05, 0.02, 0.05), (-0.0, -0.215, 1.38), 'env', 'ink'); p.box((0.05, 0.02, 0.05), (0.07, -0.215, 1.38), 'env', 'ink')      # somebody's skull, small, polite

    # ---------------------------------------------------------------- the Terraces
    @prop('terrace_wall', fold={'srfw_moss': 'env', 'srfw_brass': 'env'})
    def _(p):
        cols = ('stone', 'stone_w', 'stone_l')
        for f in ('-y', '+y'): p.ashlar(2.0, 0.8, -0.28, 0.0, 'stone', f, 0.35, cols, 0.05)
        for f in ('-x', '+x'): p.ashlar(0.56, 0.8, -1.0, 0.0, 'stone', f, 0, cols)
        for x, w in ((-0.68, 0.64), (-0.02, 0.66), (0.67, 0.66)): p.stone(w - 0.015, 0.66, 0.12, (x, 0, 0.82), col=p.rnd.choice(cols), bev=0.035, rough=0.01)
        for x in (-1.0, 1.0): p.box((0.075, 0.7, 0.17), (x * 0.985, 0, 0.8), 'env', 'brass', bev=0.015)
        p.tube([(0.35, -0.2, 0.42), (0.35, -0.4, 0.4)], 0.07, 'env', 'copper', seg=7); p.moss((0.35, -0.34, 0.02), 0.16, 0.06, n=2)

    @prop('pipe_run', **BRASS)
    def _(p):
        p.sc('prn'); p.fold = {'srfw_brass': 'srfw_copper', 'srfw_iron': 'srfw_copper', 'srfw_stone_smooth': 'env'}

    @prop('boiler', fold={'srfw_brass': 'srfw_copper'})
    def _(p):
        p.sc('blr')
        for x, y, r in ((-0.75, -0.75, 0.2), (-0.5, -0.92, 0.14), (-0.95, -0.5, 0.15)): p.blob(r, (x, y, r * 0.4), 'env', '#3a3638', sub=1, amp=0.2, flat=-r * 0.4)      # the coal it eats

    @prop('cog_pile', fold={'srfw_brass': 'srfw_copper'})
    def _(p):
        for loc, s, rot, big, c in (((0.0, 0.05, 0.11), 1.45, (3, -2, 10), 1, None), ((0.52, 0.3, 0.26), 0.95, (10, -8, 30), 0, None), ((-0.42, 0.4, 0.42), 0.85, (62, 0, 40), 1, 'copper'), ((0.12, -0.55, 0.24), 0.62, (-8, 14, 0), 0, 'steel'), ((-0.62, -0.42, 0.08), 0.55, (0, 0, 20), 0, 'brass')):
            with p.at(loc, rot=rot, scale=s): p.sc('kgear' if big else 'kpinion', cols=({'brass': c, 'brass_d': c} if big else {'copper': c}) if c else None)
        p.tube([(-0.9, -0.1, 0.06), (0.0, -0.85, 0.09)], 0.05, 'srfw_iron', 'iron_l', seg=6); p.box((0.14, 0.14, 0.16), (0.75, -0.45, 0.07), 'srfw_iron', 'iron', rz=30, bev=0.03)

    @prop('chimney_stack', dirt_h=1.0, fold={'srfw_iron': 'env'})
    def _(p):
        p.stone(1.3, 1.3, 0.3, (0, 0, 0.15), col='stone', bev=0.06); p.box((1.06, 1.06, 0.62), (0, 0, 0.58), 'srf_brick', 'brick', o='wall')
        p.stone(1.18, 1.18, 0.14, (0, 0, 0.94), col='stone_l', bev=0.04)
        p.lathe([(0.52, 0.96), (0.44, 3.2), (0.36, 5.55)], 10, 'srf_brick', 'brick', o='cyl')
        for z in (2.2, 3.7): r = 0.52 - (z - 0.96) * 0.035; p.lathe([(r, z - 0.07), (r + 0.045, z - 0.05), (r + 0.045, z + 0.05), (r, z + 0.07)], 10, 'env', 'iron')
        p.lathe([(0.36, 5.4), (0.46, 5.52), (0.46, 5.68), (0.4, 5.74), (0.42, 5.94), (0.3, 5.96), (0.27, 5.8), (0, 5.78)], 10, 'srf_brick', 'brick_d', o='cyl')
        p.lathe([(0.27, 5.82), (0, 5.84)], 10, 'glow_fire', '#ff8a2a')
        p.box((0.5, 0.08, 0.42), (0, -0.55, 0.56), 'env', 'iron', bev=0.02); p.box((0.32, 0.03, 0.24), (0, -0.6, 0.56), 'glow_fire', '#ff8a2a')
        for x in (-0.08, 0.08): p.box((0.035, 0.03, 0.3), (x, -0.615, 0.56), 'env', 'iron_d')
        for k in range(9): p.box((0.3, 0.04, 0.035), (0, 0.55 - k * 0.012, 1.3 + k * 0.45), 'env', 'iron')

    @prop('workbench', fold={'srfw_iron': 'env', 'srfw_copper': 'env'})
    def _(p):
        p.sc('wbn')
        with p.at((0.2, 0.18, 1.0), scale=0.34): p.sc('kpinion')
        crate1(p, (0.32, 0.02, 0.345), 0.44, rz=10, cols={'wood': 'wood_g'}); p.sack((-0.35, 0.0, 0.345), 0.42, 0.19, 'burlap')
        p.lathe([(0.07, 0), (0.08, 0.15), (0.05, 0.17), (0, 0.17)], 7, 'env', 'red', loc=(-0.15, -0.28, 0.97)); lantern(p, (0.82, 0.24, 1.53), 0.95); p.fold['glow_warm'] = 'glow_warm'

    # ---------------------------------------------------------------- the Cold Chain
    COLD = dict(dirt=0.45, dirt_c='snow_s', dirt_h=0.35)

    def shard(p, loc, h, r, rot=(0, 0, 0), mat='srfw_ice', col='ice'):
        with p.at(loc, rot=rot): p.lathe([(r * 0.8, -0.1), (r, h * 0.2), (r * 0.62, h * 0.74), (0, h)], 5, mat, col, phase=p.rnd.random(), o='flat')
    shards.append(shard)

    @prop('frozen_crate', **COLD)
    def _(p):
        crate1(p, (0.0, 0, 0.02), 0.86, rz=14, tag='white'); crate1(p, (0.78, 0.34, 0.0), 0.62, rz=-20, cols={'wood': 'wood_g', 'wood_l': 'wood_p'})
        i = len(p.p); p.blob(0.72, (0.42, 0.3, 0.3), 'srfw_ice', 'ice', (1.15, 0.85, 0.95), sub=1, amp=0.2, flat=-0.3, o='flat')
        for x, y, h, r, rot in ((-0.5, -0.42, 0.85, 0.17, (10, -16, 0)), (-0.33, -0.56, 0.5, 0.12, (22, -6, 0)), (1.0, -0.2, 0.75, 0.16, (8, 18, 0)), (0.55, -0.42, 0.42, 0.12, (20, 8, 0))): shard(p, (x, y, 0), h, r, rot)
        p.snowcap((0.02, 0.02, 0.86), 0.44, 0.17); p.snowcap((0.78, 0.36, 0.6), 0.36, 0.14); p.snowcap((-0.3, 0.42, 0.02), 0.4, 0.16, sx=1.3); p.snowcap((0.9, -0.5, 0.0), 0.34, 0.12)
        for k in range(4): p.icicle((-0.28 + k * 0.17, -0.47 + k * 0.045, 0.82), 0.18 + 0.12 * (k % 2), 0.035, mat='srfw_ice')

    @prop('freezer_chest', **COLD)
    def _(p):
        p.sc('frz')
        p.box((1.84, 0.84, 0.05), (0, 0, 0.84), 'srfw_ice', 'ice_l')
        for k in range(5): p.box((0.24, 0.16, 0.1), (-0.72 + k * 0.33, -0.1 + (k % 2) * 0.2, 0.9), 'env', p.rnd.choice(('red', 'yellow', 'teal', 'violet')), rz=p.rnd.uniform(-30, 30), bev=0.015)
        p.box((1.5, 0.08, 0.05), (0, 0.36, 0.885), 'glow_ice', 'ice_l')
        with p.at((0, 0.5, 0.93), rot=(-42, 0, 0)):
            p.box((1.96, 0.94, 0.035), (0, -0.48, 0.04), 'srfw_ice', 'ice_l')
            for y in (-0.03, -0.95): p.box((2.04, 0.08, 0.09), (0, y, 0.04), 'srfw_paint_worn', 'steel', bev=0.02)
            for x in (-0.99, 0.99): p.box((0.08, 0.98, 0.09), (x, -0.49, 0.04), 'srfw_paint_worn', 'steel', bev=0.02)
            p.snowcap((-0.45, -0.35, 0.05), 0.4, 0.12, sx=1.2)
        for k in range(9): p.icicle((-0.92 + k * 0.22, -0.53, 0.86), p.rnd.uniform(0.14, 0.42), 0.045, mat='srfw_ice')
        p.snowcap((1.05, -0.32, 0.0), 0.5, 0.26); p.snowcap((-0.95, -0.55, 0.0), 0.36, 0.17, sx=1.4); p.snowcap((0.2, 0.62, 0.0), 0.5, 0.3, sx=1.7)

    @prop('snow_cairn', **COLD)
    def _(p):
        z = 0.0; R = p.rnd
        for i, r in enumerate((0.72, 0.58, 0.46, 0.35, 0.24)):
            x, y = R.uniform(-0.07, 0.07), R.uniform(-0.07, 0.07); h = r * 0.92
            p.stone(r * 1.75, r * 1.55, h, (x, y, z + h / 2), col=R.choice(('stone', 'stone_c', 'stone_d')), bev=r * 0.3, rz=i * 37, rough=0.05, rot=None)
            if i % 2 == 0 or i == 4: p.snowcap((x, y, z + h - 0.03), r * 0.74, 0.12, seg=8)
            z += h * 0.97
        p.beam((0.2, 0.12, 0), (0.28, 0.1, 3.3), 0.06, 0.06, col='wood_d', bev=0.015)
        p.sheet([[(0.28, 0.1, 3.18), (0.55, 0.05, 3.2), (0.82, 0.12, 3.08)], [(0.27, 0.1, 2.72), (0.5, 0.16, 2.86), (0.8, 0.08, 2.98)]], 'srf_canvas', 'red', 0.01)
        p.snowcap((0, 0, 0.0), 0.95, 0.24, seg=11); p.fold = {'srf_canvas': 'srf_timber'}

    @prop('frost_banner', **COLD)
    def _(p):
        R = p.rnd
        for k in range(6): a = tau * k / 6; p.stone(0.32, 0.26, 0.28, (math.cos(a) * 0.22, math.sin(a) * 0.22, 0.12), col=R.choice(('stone', 'stone_c')), bev=0.07, rz=math.degrees(a), rough=0.03)
        p.snowcap((0, 0, 0.2), 0.38, 0.16)
        p.beam((0, 0, 0), (0, 0, 4.36), 0.13, 0.13, col='wood_d', bev=0.03, taper=0.8); p.beam((-0.16, -0.02, 3.92), (1.14, -0.02, 3.92), 0.075, 0.075, col='wood_d', bev=0.018); p.beam((0.02, 0, 3.5), (0.42, 0, 3.88), 0.055, 0.055, col='wood_d', bev=0.012)
        p.lathe([(0.1, 4.32), (0.13, 4.4), (0, 4.5)], 6, 'env', 'brass')
        def cloth(z, x, k): return (x, -0.06 - 0.09 * math.sin(k * 1.7 + z * 2.1) * (1 - z), 3.86 - 2.1 * z)
        rows = []
        for j, t in enumerate((0, 0.3, 0.62, 0.86, 1.0)):
            rows.append([(lambda q: (q[0], q[1], q[2] - ((0.34 if k in (1, 3) else 0.0 if k != 2 else 0.12) + 0.03) * (j == 4) + 0.1 * (j == 4)))(cloth(t, -0.06 + 1.1 * k / 4, k)) for k in range(5)])
        p.sheet(rows, 'srf_canvas', 'blue', 0.015, cols=['#5b86cc', '#8db6e8', '#8db6e8', '#5b86cc'])
        with p.at((0.49, -0.17, 2.95)):                                                                  # the Cold Chain's mark: a six-armed flake with a price tag's hole in it
            for k in range(3): p.box((0.06, 0.015, 0.62), (0, 0, 0), 'env', 'ice_l', rot=(0, k * 60, 0), o='tag')
            for k in range(6): a = tau * k / 6; p.box((0.17, 0.014, 0.045), (math.sin(a) * 0.2, 0, math.cos(a) * 0.2), 'env', 'ice_l', rot=(0, math.degrees(a), 0), o='tag')
        for k in range(6): p.icicle((-0.05 + k * 0.21, -0.03, 3.9), 0.16 + 0.12 * (k % 2), 0.03, mat='env')
        p.snowcap((0.5, -0.02, 3.95), 0.3, 0.06, sx=2.0, sy=0.3, seg=7); p.fold = {'srf_stone_smooth': 'env', 'srfw_snow': 'env'}

    @prop('ice_arch', dirt=0.0, ao_d=1.2)
    def _(p):
        R = p.rnd                                                                                       # two leaning walls of clear ice that met overhead
        P = [(-2.35, 0, -0.2), (-2.2, 0.1, 0.9), (-1.75, 0.05, 1.95), (-0.95, 0, 2.75), (0.05, -0.05, 3.05), (1.0, 0, 2.72), (1.75, 0.05, 1.9), (2.2, 0, 0.9), (2.35, 0.05, -0.2)]
        i = len(p.p); p.tube(P, [0.72, 0.58, 0.5, 0.42, 0.4, 0.44, 0.5, 0.58, 0.7], 'srfw_ice', 'ice', seg=7, o='flat'); p._rough(p.p[i], 0.16, 1.3)
        for x, y, h, r, rot in ((-2.3, -0.55, 1.5, 0.3, (14, -8, 0)), (-1.8, -0.75, 0.9, 0.22, (20, 6, 0)), (2.35, -0.5, 1.3, 0.3, (12, 10, 0)), (2.5, 0.6, 1.0, 0.26, (-14, 8, 0)), (-2.5, 0.6, 1.1, 0.26, (-12, -8, 0)), (-1.2, 0.0, 2.5 + 0.9, 0.0001, (0, 0, 0))):
            if r > 0.01: shard(p, (x, y, 0), h, r, rot)
        for x in (-1.35, -0.8, -0.4, 0.15, 0.6, 1.2, 1.5): z = 2.7 - x * x * 0.42; p.icicle((x, R.uniform(-0.12, 0.12), z), R.uniform(0.35, 0.95), 0.08, mat='srfw_ice')
        p.snowcap((0.0, 0, 3.36), 0.55, 0.16, sx=1.7, sy=0.7); p.snowcap((-1.45, 0.02, 2.66), 0.36, 0.14, sx=1.2, rot=(0, -38, 0)); p.snowcap((1.5, 0.02, 2.62), 0.36, 0.14, sx=1.2, rot=(0, 38, 0))
        for sx in (-1, 1): p.snowcap((sx * 2.25, -0.1, 0.0), 0.72, 0.32, sx=1.0, sy=1.3)
        p.box((0.5, 0.36, 0.4), (-2.05, -0.36, 0.95), 'env', 'red_d', rot=(10, 20, 14), bev=0.02); p.tag((-2.02, -0.58, 0.98), k=1.6)                # stock, still in there

    @prop('snowman', **COLD)
    def _(p):
        for r, z in ((0.52, 0.4), (0.38, 1.08), (0.27, 1.62)): p.blob(r, (0, 0, z), 'srfw_snow', 'snow', (1, 1, 0.94), sub=2 if r > 0.3 else 1, amp=0.03, o='snow.nowear')
        p.snowcap((0.1, 0.05, 0), 0.62, 0.2)
        for sx in (-1, 1): p.tube([(sx * 0.32, 0, 1.12), (sx * 0.66, -0.04, 1.32), (sx * 0.9, -0.08, 1.52)], [0.03, 0.025, 0.012], 'env', 'wood_dd', seg=4); p.tube([(sx * 0.72, -0.05, 1.36), (sx * 0.9, -0.05, 1.32)], [0.016, 0.006], 'env', 'wood_dd', seg=3)
        for sx in (-1, 1): p.dome(0.04, (sx * 0.1, -0.235, 1.7), 'env', 'ink', h=0.04, seg=5, rows=1, rot=(80, 0, 0))
        p.tube([(0, -0.24, 1.61), (0.02, -0.5, 1.57)], [0.05, 0], 'env', 'cone', seg=6, caps=False)
        for z in (0.95, 1.1, 1.25): p.dome(0.035, (0, -0.36 - (0.02 if z == 1.1 else 0), z), 'env', 'ink', h=0.03, seg=5, rows=1, rot=(85, 0, 0))
        p.lathe([(0.29, 1.38), (0.33, 1.42), (0.29, 1.47)], 10, 'env', 'red'); p.tube([(0.2, -0.26, 1.42), (0.24, -0.38, 1.25), (0.25, -0.4, 1.02)], [0.06, 0.06, 0.05], 'env', 'red', seg=5, flat=0.4)
        with p.at((0, 0, 1.86), rot=(-6, 8, 0)): p.lathe([(0.3, 0), (0.3, 0.03), (0.2, 0.04), (0.17, 0.3), (0, 0.31)], 10, 'env', 'yellow'); p.lathe([(0.205, 0.04), (0.2, 0.1)], 10, 'env', 'ink')          # a store-brand bucket for a hat
        p.tag((-0.12, -0.43, 0.98), rz=-14, k=1.5); p.fold = {'srf_timber': 'env'}


def R_choice(p, a): return p.rnd.choice(a)


p_tusk, shards = [], []
