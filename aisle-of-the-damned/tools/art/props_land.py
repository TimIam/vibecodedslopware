"""What the regions are dressed with: old stones, ruins, graves, mines, wrecks, car parks, landmarks (see props.py)."""
import math
from propkit import mix, shade, tau
from props_town import heap, binful, lantern, crate1
from mathutils import Vector


def register(prop, kit):
    ST = ('stone', 'stone_w', 'stone_l'); S = 'srf_stone_smooth'
    MOSSY = dict(fold={'srfw_moss': 'env', 'srfw_iron': 'env'})

    def rubble(p, spots, cols=ST, mat=S):
        for x, y, s in spots: p.stone(s * 2.1, s * 1.7, s * 1.35, (x, y, s * 0.45), mat, p.rnd.choice(cols), bev=s * 0.42, rot=(p.rnd.uniform(-14, 14), p.rnd.uniform(-14, 14), p.rnd.uniform(0, 90)), rough=s * 0.16)

    def arch_stones(p, r, z, d, n=9, t=0.5, cols=ST, k0=0, k1=None, squash=1.0, key=True, mat=S):
        for k in range(k0, n if k1 is None else k1):
            a0, a1 = math.pi * k / n + 0.014, math.pi * (k + 1) / n - 0.014; mid = key and k == n // 2
            ro = r + t + (0.12 if mid else p.rnd.uniform(-0.04, 0.05)); y = d / 2 + (0.06 if mid else p.rnd.uniform(-0.01, 0.02))
            v = [(math.cos(a) * q, yy, z + math.sin(a) * q * squash) for yy in (-y, y) for a, q in ((a0, r), (a0, ro), (a1, ro), (a1, r))]
            p.add(v, [(0, 1, 2, 3), (7, 6, 5, 4), (4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3)], mat, shade(p.rnd.choice(cols), p.rnd.uniform(0.92, 1.1)))

    def pillar(p, w, h, loc=(0, 0, 0), col='stone', proud=0.35, cols=ST, faces=('-y', '+y', '+x', '-x')):
        with p.at(loc):
            for f in faces: p.ashlar(w, h, -w / 2, 0.0, col, f, proud, cols, 0.05)

    def poly_slab(p, outline, y0, y1, mat, col, bev=0.05, o=''):
        """An upright slab cut to an outline of (x, z), front at y0, back at y1, its edges rounded."""
        cx = sum(q[0] for q in outline) / len(outline); cz = sum(q[1] for q in outline) / len(outline); n = len(outline)
        ins = lambda q: (cx + (q[0] - cx) * (1 - bev / max(0.1, abs(q[0] - cx) + 0.01)) if abs(q[0] - cx) > bev else q[0], cz + (q[1] - cz) * (1 - bev / max(0.1, abs(q[1] - cz) + 0.01)) if q[1] > cz else q[1])
        inn = [ins(q) for q in outline]
        v = [(x, y0, z) for x, z in inn] + [(x, y0 + bev, z) for x, z in outline] + [(x, y1 - bev, z) for x, z in outline] + [(x, y1, z) for x, z in inn]
        f = [tuple(range(n)), tuple(range(4 * n - 1, 3 * n - 1, -1))] + [(k * n + i, (k + 1) * n + i, (k + 1) * n + (i + 1) % n, k * n + (i + 1) % n) for k in range(3) for i in range(n)]
        p.add(v, f, mat, col, o)

    # ---------------------------------------------------------------- old stones
    @prop('totem', **MOSSY)
    def _(p):
        for k in range(6): a = tau * k / 6; p.stone(0.36, 0.3, 0.3, (math.cos(a) * 0.38, math.sin(a) * 0.38, 0.12), col=p.rnd.choice(ST), bev=0.07, rz=math.degrees(a), rough=0.03)
        for i, (z, r, c1, c2) in enumerate(((0.12, 0.345, 'red_d', 'straw'), (1.0, 0.335, 'straw', 'teal'), (1.86, 0.32, 'teal', 'red'))):
            p.lathe([(r * 0.9, z), (r, z + 0.08), (r * 1.02, z + 0.5), (r * 0.94, z + 0.84)], 9, 'srf_timber', 'wood', phase=0.5, o='cyl')
            p.lathe([(r * 0.93, z + 0.02), (r * 1.1, z + 0.05), (r * 1.1, z + 0.14), (r * 0.95, z + 0.17)], 9, 'env', c1, phase=0.5)
            y = -r * 0.97; e = z + 0.52
            for k in range(9):                                                    # teeth of paint all the way round
                a0, a1 = tau * k / 9, tau * (k + 1) / 9; q = r * 1.035; g = lambda a, zz: (math.sin(a) * q, -math.cos(a) * q, zz); p.add([g(a0, z + 0.8), g(a1, z + 0.8), g((a0 + a1) / 2, z + 0.6)], [(0, 2, 1)], 'env', (c2, 'cream')[k % 2], 'tag')
            for k in (3, 4, 5, 6): a = tau * (k + 0.5) / 10 + 0.3; p.box((0.17, 0.05, 0.2), (math.sin(a) * r * 1.0, -math.cos(a) * r * 1.0, z + 0.36), 'env', (c1, c2)[k % 2], rz=math.degrees(a), rot=None)
            for sx in (-1, 1):                                                  # heavy brow, a bored eye, tusks
                p.box((0.28, 0.17, 0.11), (sx * 0.13, y - 0.05, e + 0.13), 'env', c1, rot=(8, -sx * 16, 0), bev=0.03)
                p.dome(0.075, (sx * 0.135, y - 0.02, e), 'env', 'cream', h=0.05, seg=7, rows=1, rot=(90, 0, 0)); p.box((0.05, 0.03, 0.075), (sx * 0.125, y - 0.075, e - 0.005), 'env', 'ink')
                p.tube([(sx * 0.12, y - 0.12, e - 0.24), (sx * 0.19, y - 0.2, e - 0.2), (sx * 0.21, y - 0.2, e - 0.03)], [0.045, 0.035, 0], 'env', 'bone', seg=5, caps=False)
                if i == 1: p.box((0.05, 0.24, 0.34), (sx * r * 1.02, 0, e - 0.02), 'env', c2, bev=0.02, rot=(0, sx * 10, 0))
            p.box((0.27, 0.24, 0.21), (0, y - 0.07, e - 0.15), 'env', c2, taper=0.75, bev=0.045); p.box((0.19, 0.03, 0.035), (0, y - 0.19, e - 0.2), 'env', 'ink')
        for sx in (-1, 1):
            for L, z, c in ((0.54, 2.62, 'red'), (0.45, 2.47, 'straw'), (0.34, 2.33, 'teal')): p.box((L, 0.07, 0.14), (sx * (0.24 + L / 2), 0.03, z + L * 0.12), 'env', c, rot=(0, -sx * 22, 0), bev=0.025)
        p.lathe([(0.3, 2.68), (0.34, 2.74), (0.27, 2.83), (0.12, 3.0), (0, 3.13)], 8, 'env', 'red_d'); p.lathe([(0.342, 2.74), (0.3, 2.8)], 8, 'env', 'straw_l')
        p.tag((0.1, -0.375, 1.02), k=1.4, rz=4)

    @prop('standing_stone', **MOSSY)
    def _(p):
        # a menhir with a price sign cut in it, long ago, in a script that still glows
        i = len(p.p)
        out = [(-0.48, -0.05), (0.42, -0.05), (0.4, 0.8), (0.33, 1.6), (0.3, 2.2), (0.08, 2.62), (-0.2, 2.68), (-0.36, 2.2), (-0.42, 1.2)]
        ring = [(-0.44, -0.24), (-0.1, -0.31), (0.36, -0.27), (0.47, -0.05), (0.38, 0.22), (0.0, 0.31), (-0.38, 0.24), (-0.52, 0.0)]; n = 8; v = []
        for z, s, dx, dy in ((-0.05, 1.0, 0, 0), (0.55, 0.98, 0.0, 0), (1.35, 0.88, -0.02, 0), (2.05, 0.74, -0.04, 0.01), (2.42, 0.56, -0.08, 0.02)): v += [(x * s + dx, y * (s * 0.4 + 0.6) + dy, z + (0.22 * -x if z > 2.2 else 0.0)) for x, y in ring]
        v.append((-0.2, 0.02, 2.7)); f = [(r * n + k, r * n + (k + 1) % n, (r + 1) * n + (k + 1) % n, (r + 1) * n + k) for r in range(4) for k in range(n)] + [(4 * n + k, 4 * n + (k + 1) % n, 5 * n) for k in range(n)]
        p.add(v, f, S, 'stone_c', 'round')
        for f0 in (0, 180):
            with p.at((-0.03, 0, 0), rz=f0):
                for q, z, a in ((0.36, 1.62, 45), (0.36, 1.62, -45)): p.box((q, 0.03, 0.06), (0, -0.285, z), 'glow_cyan', '#6af0ff', rot=(0, a, 0))
                for z, w in ((1.18, 0.34), (1.05, 0.24)): p.box((w, 0.03, 0.055), (0, -0.295, z), 'glow_cyan', '#6af0ff', rot=(0, 4, 0))
        for sx in (-1, 1):
            for k in range(3): p.box((0.03, 0.2 - 0.05 * k, 0.05), (sx * 0.46 - 0.01, 0.0, 1.34 - 0.13 * k), 'glow_cyan', '#6af0ff')
        p.dome(0.62, (0, 0, -0.02), 'env', 'dirt', h=0.13, seg=9, rows=1, amp=0.2)
        p.moss((-0.16, 0, 2.58), 0.24, 0.07); p.moss((0.3, -0.24, 0.05), 0.24, 0.16); p.moss((-0.2, 0.3, 0.08), 0.22, 0.2); p.stone(0.3, 0.24, 0.2, (-0.45, -0.2, 0.05), col='stone_c', bev=0.06, rz=20, rough=0.03)
        p.tuft((0.44, 0.1, 0), 3, 0.3); p.fold['env_ds'] = 'env'

    @prop('gravestone', **MOSSY)
    def _(p):
        # REDUCED TO CLEAR
        p.stone(0.94, 0.42, 0.2, (0, 0, 0.08), col='stone_d', bev=0.045, rough=0.02)
        with p.at((0, 0.02, 0.12), rot=(-4, 3, 0)):
            out = [(-0.34, 0), (0.34, 0), (0.355, 0.7), (0.28, 0.94), (0.12, 1.08), (-0.12, 1.08), (-0.28, 0.94), (-0.355, 0.7)]
            poly_slab(p, out, -0.1, 0.1, S, 'stone', 0.045)
            p.box((0.46, 0.02, 0.05), (0, -0.108, 0.78), S, 'stone_d', o='nowear'); p.box((0.34, 0.02, 0.05), (0, -0.108, 0.66), S, 'stone_d', o='nowear'); p.box((0.4, 0.02, 0.05), (0, -0.108, 0.54), S, 'stone_d', o='nowear')
        p.tag((0.13, -0.13, 0.45), rx=-4, rz=-8, k=1.4, col='yellow'); p.moss((-0.24, 0, 1.12), 0.14, 0.05, n=2); p.moss((0.3, -0.16, 0.14), 0.16, 0.08, n=2)
        p.dome(0.09, (-0.26, -0.24, 0.02), 'env', 'apple', seg=6, rows=1); p.dome(0.08, (-0.1, -0.28, 0.02), 'env', 'pump', h=0.06, seg=6, rows=1)

    @prop('crypt', ao_d=1.4, fold={'srfw_moss': 'env', 'srfw_iron': 'env'})
    def _(p):
        R = p.rnd
        for f, w, y in (('-y', 3.5, -2.08), ('+y', 3.5, -2.05), ('+x', 4.1, -1.75), ('-x', 4.1, -1.75)): p.ashlar(w, 0.34, y, 0.0, 'stone_d', f, 0, ST)
        p.box((3.5, 4.1, 0.03), (0, 0, 0.34), S, 'stone_d')
        for f, w, y in (('-y', 3.0, -1.7), ('+y', 3.0, -1.75), ('+x', 3.5, -1.5), ('-x', 3.5, -1.5)): p.ashlar(w, 2.42, y, 0.33, 'stone', f, 0.24, ST, 0.055)
        for sx in (-1, 1):
            for sy in (-1, 1): p.box((0.3, 0.3, 2.42), (sx * 1.45, sy * 1.65, 1.54), S, 'stone_l', bev=0.05)
        for sx in (-1, 1): p.stone(0.28, 4.1, 0.2, (sx * 1.6, 0, 2.82), col='stone_l', bev=0.045, rough=0.01)
        for rz in (90, 270):
            with p.at(rz=rz): p.roof(4.16, 1.82, 0.98, (0, -1.8, 2.86), 4, 'srf_shingle_slate', 'slate', seg=4)
        for sy in (-1, 1): p.add([(-1.6, sy * 1.72, 2.86), (1.6, sy * 1.72, 2.86), (0, sy * 1.72, 3.72)], [(0, 1, 2)[::-sy]], 'srf_stone_block', 'stone', 'wall')
        p.tube([(0, -2.12, 3.85), (0, 0, 3.8), (0, 2.12, 3.84)], 0.08, S, 'stone_l', seg=6)
        # the door: deep, dark, violet at the crack; two columns and a lintel with the hours of business
        p.box((1.16, 0.1, 1.95), (0, -1.72, 1.3), 'env', '#17121c'); p.box((0.1, 0.05, 1.75), (0.12, -1.78, 1.22), 'glow_violet', '#c08aff')
        p.box((0.54, 0.1, 1.86), (-0.3, -1.86, 1.27), S, 'stone_d', rz=0, bev=0.03); p.box((0.5, 0.1, 1.86), (0.52, -1.96, 1.27), S, 'stone_d', rz=48, bev=0.03)
        for sx in (-1, 1):
            p.lathe([(0.2, 0.34), (0.2, 0.46), (0.145, 0.52), (0.13, 2.2), (0.2, 2.32), (0.2, 2.42)], 9, S, 'stone_l', loc=(sx * 0.98, -1.92, 0), o='cyl')
        p.stone(2.5, 0.5, 0.3, (0, -1.9, 2.57), col='stone_l', bev=0.05)
        for k in range(4): p.box((0.3, 0.02, 0.07), (-0.6 + k * 0.4, -2.155, 2.58), S, 'stone_d', o='nowear')
        p.lathe([(0, -0.19), (0.13, -0.1), (0.15, 0.03), (0.08, 0.16), (0, 0.18)], 8, 'glow_violet', '#c08aff', loc=(0, -1.86, 3.12)); p.lathe([(0.24, -0.06), (0.27, 0), (0.24, 0.06)], 10, S, 'stone_l', loc=(0, -1.77, 3.12), rot=(90, 0, 0))
        p.stone(1.5, 0.5, 0.18, (0, -2.0, 0.42), col='stone', bev=0.04)
        p.moss((-1.0, 0.6, 3.36), 0.4, 0.09, rot=(0, -28, 0)); p.moss((-1.5, -1.95, 0.36), 0.28, 0.12); p.moss((1.5, 1.2, 2.94), 0.3, 0.07)
        for x, L in ((-1.38, 1.5), (-1.1, 0.8)): p.tube([(x, -1.6, 2.95), (x, -1.86, 2.8), (x + 0.06, -1.84, 2.8 - L * 0.5), (x - 0.04, -1.83, 2.8 - L)], [0.05, 0.045, 0.03, 0], 'env', 'green_d', seg=4, caps=False)

    @prop('shrine', **MOSSY)
    def _(p):
        # the harvest moon, hung like a store sign over a table of offerings
        p.lathe([(1.06, 0), (1.06, 0.24)], 10, 'srf_stone_block', 'stone', o='cyl')
        for k in range(10): a = tau * k / 10; p.stone(0.64, 0.44, 0.14, (math.cos(a) * 0.86, math.sin(a) * 0.86, 0.26), col=p.rnd.choice(ST), bev=0.04, rz=math.degrees(a) + 90)
        p.lathe([(0.66, 0.3), (0, 0.32)], 10, S, 'stone_d'); p.stone(1.25, 0.62, 0.24, (0, -0.02, 0.44), col='stone_l', bev=0.05)
        for sx in (-1, 1):
            p.beam((sx * 0.7, 0.1, 0.28), (sx * 0.62, 0.1, 2.3), 0.19, 0.19, col='wood_r', bev=0.035); p.lathe([(0.2, 0.26), (0.17, 0.44)], 8, S, 'stone', loc=(sx * 0.7, 0.1, 0))
        p.beam((-0.95, 0.1, 2.0), (0.95, 0.1, 2.0), 0.13, 0.15, col='wood_r', bev=0.03)
        for f in (0, 180):
            with p.at((0, 0.1, 0), rz=f): p.roof(2.1, 0.46, 0.3, (0, -0.46, 2.34), 2, 'srf_tile_clay', 'roof', seg=4)
        p.tube([(-1.08, 0.1, 2.74), (0, 0.1, 2.66), (1.08, 0.1, 2.74)], 0.075, 'srf_tile_clay', 'roof_d', seg=6)
        with p.at((0, 0.1, 1.42)):
            p.lathe([(0.33, 0), (0.4, 0.0), (0.42, 0.05), (0.4, 0.1), (0.33, 0.1)], 14, 'env', 'brass', loc=(0, 0.05, 0), rot=(90, 0, 0)); p.lathe([(0, 0), (0.34, 0), (0.34, 0.06), (0, 0.06)], 14, 'glow_warm', '#ffd58a', loc=(0, 0.03, 0), rot=(90, 0, 0))
        p.rope([(-0.62, 0.08, 1.9), (-0.3, 0.02, 1.8), (0, 0, 1.84), (0.3, 0.02, 1.8), (0.62, 0.08, 1.9)], 0.028, 'straw_l')
        for x in (-0.42, 0.42): p.add([(x - 0.07, 0.0, 1.8), (x + 0.07, 0.0, 1.8), (x + 0.02, -0.02, 1.52), (x - 0.09, -0.02, 1.55)], [(0, 3, 2, 1), (0, 1, 2, 3)], 'env', 'white', 'tag')
        p.dome(0.2, (0.02, -0.16, 0.62), 'env', 'pump', h=0.15, seg=9, rows=2); p.tube([(0.02, -0.16, 0.74), (0.05, -0.17, 0.82)], 0.022, 'env', 'green_d', seg=4)
        for x, y, c in ((0.34, -0.18, 'apple'), (0.45, -0.1, 'apple'), (0.4, -0.23, 'apple_g'), (-0.3, -0.2, 'beet')): p.dome(0.075, (x, y, 0.59), 'env', c, seg=6, rows=1)
        for x, h in ((-0.46, 0.2), (-0.55, 0.13)): p.lathe([(0.045, 0), (0.045, h), (0, h)], 6, 'env', 'cream', loc=(x, -0.05, 0.56)); p.lathe([(0, 0), (0.022, 0.03), (0, 0.1)], 4, 'glow_warm', '#ffd58a', loc=(x, -0.05, 0.56 + h))
        p.tag((0.12, -0.36, 0.44), k=1.3); p.moss((-0.8, -0.5, 0.3), 0.24, 0.07); p.moss((0.7, 0.6, 0.3), 0.22, 0.06)

    @prop('ruin_column', **MOSSY)
    def _(p):
        p.stone(0.9, 0.9, 0.24, (0, 0, 0.1), col='stone_d', bev=0.05, rough=0.02); p.lathe([(0.42, 0.2), (0.43, 0.3), (0.36, 0.36)], 12, S, 'stone_l', o='cyl')
        for z0, h, r, dx, a, c in ((0.36, 0.95, 0.35, 0, 0, 'stone'), (1.32, 0.9, 0.335, 0.02, 9, 'stone_l'), (2.23, 0.72, 0.32, -0.025, 21, 'stone_w')):
            i = len(p.p); p.lathe([(r * 0.95, z0), (r, z0 + 0.035), (r * 0.985, z0 + h - 0.035), (r * 0.93, z0 + h), (0, z0 + h + (0.1 if z0 > 2 else 0))], 12, S, c, loc=(dx, 0, 0), ribs=0.05, phase=a / 30, o='cyl'); p._rough(p.p[i], 0.02 if z0 < 2 else 0.05)
        p.blob(0.17, (0.1, 0.05, 2.96), S, 'stone_w', (1, 1, 0.9), sub=1, amp=0.25)
        with p.at((0.93, 0.18, 0.3), rot=(0, 86, 28)): i = len(p.p); p.lathe([(0, -0.45), (0.3, -0.45), (0.325, -0.4), (0.32, 0.38), (0.28, 0.44), (0, 0.4)], 12, S, 'stone_l', ribs=0.05); p._rough(p.p[i], 0.03)
        rubble(p, ((0.55, -0.34, 0.14), (-0.42, 0.4, 0.12), (1.3, -0.24, 0.1))); p.moss((-0.1, -0.1, 0.36 + 0.0), 0.4, 0.05); p.moss((0.95, 0.15, 0.6), 0.2, 0.06); p.moss((0.0, 0.05, 2.95), 0.2, 0.06)

    @prop('ruin_wall', **MOSSY)
    def _(p):
        R = p.rnd; C = 0.4
        for x0, w, n in ((-1.8, 0.8, 5), (-1.0, 0.7, 6), (-0.3, 0.6, 4), (0.3, 0.6, 2), (0.9, 0.9, 1)):        # a stepped break: every block of it carries whole courses
            h = n * C
            for f in ('-y', '+y'):
                with p.at((x0 + w / 2, 0, 0)): p.ashlar(w, h, -0.24, 0.0, 'stone', f, 0.38, ST, 0.055)
            for sx in (-1, 1): p.add([(x0 + (w if sx > 0 else 0), -0.24 * sx, 0), (x0 + (w if sx > 0 else 0), 0.24 * sx, 0), (x0 + (w if sx > 0 else 0), 0.24 * sx, h), (x0 + (w if sx > 0 else 0), -0.24 * sx, h)], [(0, 1, 2, 3)], 'srf_stone_block', 'stone', 'wall')
            k = 2 if w > 0.65 else 1
            for j in range(k): p.stone(w / k - 0.03, 0.54, 0.22 * R.uniform(0.8, 1.3), (x0 + w * (j + 0.5) / k, 0, h + 0.06), col=R.choice(ST), bev=0.05, rough=0.025, rz=R.uniform(-5, 5))
        p.box((0.62, 0.06, 0.5), (-1.35, -0.3, 1.28), 'env', 'cream', rot=(0, 7, 0), bev=0.02); p.box((0.62, 0.02, 0.13), (-1.35, -0.335, 1.42), 'env', 'red_d', rot=(0, 7, 0), o='nowear')     # half of an old poster board
        for z, w in ((1.26, 0.4), (1.14, 0.28)): p.box((w, 0.02, 0.05), (-1.38, -0.335, z), 'env', 'ink', rot=(0, 7, 0))
        rubble(p, ((1.35, -0.46, 0.27), (0.62, -0.42, 0.18), (0.5, 0.48, 0.24), (1.6, 0.36, 0.15), (0.15, -0.5, 0.12)))
        p.moss((-0.7, 0, 2.52), 0.3, 0.08); p.moss((0.55, 0.05, 0.92), 0.26, 0.07); p.moss((1.35, -0.05, 0.52), 0.32, 0.08); p.moss((-1.5, -0.36, 0.04), 0.3, 0.14)
        p.tube([(-1.62, -0.1, 2.12), (-1.62, -0.34, 2.0), (-1.55, -0.33, 1.5), (-1.68, -0.32, 0.9)], [0.05, 0.045, 0.03, 0], 'env', 'green_d', seg=4, caps=False)

    @prop('ruin_arch', **MOSSY)
    def _(p):
        pillar(p, 0.8, 2.4, (-1.4, 0, 0)); pillar(p, 0.8, 2.0, (1.4, 0, 0))
        for x, h in ((-1.4, 2.4), (1.4, 2.0)): p.stone(0.98, 0.98, 0.3, (x, 0, 0.12), col='stone_d', bev=0.05, rough=0.02); p.stone(0.95, 0.95, 0.18, (x, 0, h + 0.06), col='stone_l', bev=0.045)
        arch_stones(p, 1.0, 2.55, 0.78, 9, 0.52, k0=3); p.stone(0.5, 0.7, 0.36, (1.36, 0.05, 2.3), col='stone_w', bev=0.05, rz=14, rot=None)      # the right springing has gone; the rest holds out of habit
        for k in range(3): p.stone(0.62, 0.6, 0.3, (-0.92 + k * 0.6, 0, 3.98 - abs(k - 1.3) * 0.12), col=p.rnd.choice(ST), bev=0.05, rough=0.03)
        rubble(p, ((1.9, -0.55, 0.36), (1.0, -0.72, 0.2), (2.05, 0.1, 0.22), (0.5, 0.32, 0.16)))
        p.moss((-0.3, 0, 4.14), 0.4, 0.09); p.moss((1.36, 0.05, 2.48), 0.28, 0.07); p.moss((-1.5, -0.44, 0.26), 0.26, 0.1); p.tube([(-1.1, -0.3, 3.7), (-1.2, -0.48, 3.3), (-1.12, -0.47, 2.7), (-1.22, -0.46, 1.9)], [0.05, 0.045, 0.03, 0], 'env', 'green_d', seg=4, caps=False)

    @prop('ruin_stall', fold={'srfw_iron': 'env'})
    def _(p):
        R = p.rnd
        p.beam((-1.24, 0.6, 0), (-1.12, 0.62, 2.0), 0.12, 0.12, col='wood_g', bev=0.025); p.beam((1.22, 0.6, 0), (1.3, 0.58, 1.2), 0.12, 0.12, col='wood_g', bev=0.025); p.beam((-1.2, -0.62, 0), (-1.24, -0.7, 1.5), 0.11, 0.11, col='wood_g', bev=0.025)
        with p.at((0.02, -0.05, 0.62), rot=(0, 11, 0)):
            for k in range(4): p.beam((-1.28 + R.uniform(-0.05, 0.05), -0.5 + k * 0.33, 0), (1.28 - (0.5 if k == 1 else R.uniform(0, 0.1)), -0.5 + k * 0.33, 0), 0.3, 0.06, col=R.choice(('wood_g', 'wood_p', 'wood')), bev=0.014)
        for k in range(4): p.beam((-1.0 + k * 0.5, -0.62, 0), (-1.0 + k * 0.52, -0.6, 0.78 - k * 0.1 if k != 2 else 0.35), 0.3, 0.05, col=R.choice(('wood_g', 'wood')), bev=0.012, up=(0, 1, 0))
        n = 8; cols = ['red_d', 'canvas'] * 4                                    # the awning, down on one side
        g = []
        for t in (0, 0.33, 0.66, 1.0): g.append([(-1.28 + 2.1 * k / n * (1 - 0.1 * t), 0.72 - 1.62 * t, 1.96 - 0.85 * (k / n) - 0.42 * t - 0.16 * math.sin(math.pi * k / n) - 0.12 * math.sin(math.pi * t) - (R.uniform(0, 0.25) if t == 1.0 else 0)) for k in range(n + 1)])
        p.sheet([r[::-1] for r in g], 'srf_canvas', 'canvas', 0.02, cols=cols)
        crate1(p, (0.95, -0.74, -0.05), 0.5, rz=24, cols={'wood': 'wood_g', 'wood_l': 'wood_p'}); p.dome(0.42, (0.3, -0.85, 0), 'env', 'dirt', h=0.12, seg=8, rows=1, sx=1.3); p.tag((-0.55, -0.7, 0.62), rz=0, k=1.5)
        for x, y in ((0.1, -0.9), (0.32, -0.78), (0.5, -0.95)): p.dome(0.09, (x, y, 0.1), 'env', 'dirt_d', h=0.07, seg=5, rows=1)

    # ---------------------------------------------------------------- works, mines, car parks
    @prop('pipe_vent', fold={'srfw_brass': 'srfw_copper'})
    def _(p):
        p.sc('vnt')

    @prop('gear_half', fold={'srfw_brass': 'srfw_copper'})
    def _(p):
        with p.at((0.05, -0.12, 0.08), rot=(82, 0, 8)): p.sc('ghf')
        for x, y, r in ((-1.45, -0.2, 0.42), (1.4, 0.1, 0.5), (0.2, -0.45, 0.35), (-0.5, 0.25, 0.4)): p.dome(r, (x, y, 0), 'env', 'dirt', h=r * 0.42, seg=8, rows=1, sx=1.3, amp=0.2)

    @prop('rail', fold={'srfw_iron': 'env'})
    def _(p):
        R = p.rnd
        for y in (-0.76, -0.25, 0.26, 0.77): p.beam((-0.74 + R.uniform(-0.03, 0.03), y, 0.05), (0.74, y + R.uniform(-0.04, 0.04), 0.05), 0.22, 0.12, col=R.choice(('wood_d', 'wood_g', 'wood')), bev=0.025)
        for sx in (-1, 1):
            for w, z, h in ((0.12, 0.12, 0.025), (0.035, 0.145, 0.05), (0.075, 0.178, 0.028)): p.add([(sx * 0.5 + a * w / 2, y, z + b * h / 2) for y in (-1, 1) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3), (7, 6, 5, 4), (4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3)], 'env', 'iron_l' if z > 0.17 else 'rust_d', 'nowear')
        for x, y in ((-0.2, 0.0), (0.25, 0.5), (0.1, -0.52), (-0.68, 0.02), (0.7, -0.5)): p.blob(0.09, (x, y, 0.02), 'env', 'stone_d', sub=0, amp=0.2)

    @prop('minecart', fold={'srfw_paint_worn': 'srfw_iron'})
    def _(p):
        R = p.rnd; p.sc('mct'); p.dome(0.5, (0, 0, 1.0), 'env', '#3e3a40', h=0.22, seg=9, rows=2, sx=0.95, sy=1.45, amp=0.12, skirt=0)
        for k in range(9): a = k * 2.4; q = 0.13 + 0.09 * (k % 4); x, y = math.cos(a) * q * 1.0, math.sin(a) * q * 1.7; p.blob(R.uniform(0.11, 0.17), (x, y, 1.19 - q * 0.2), 'env', ('gold', '#5a5660', 'copper', '#4a464e', 'stone_c')[k % 5], sub=0 if k % 2 else 1, amp=0.25)
        p.tag((0.0, -0.66, 0.86), k=2.0, rx=9)

    @prop('mine_frame', ao_d=1.4, fold={'srfw_iron': 'env', 'srfw_moss': 'env'})
    def _(p):
        R = p.rnd
        i = len(p.p); p.blob(1.0, (0, 1.75, 0.5), 'srfw_stone_rubble', 'stone_d', (2.6, 1.25, 2.55), sub=3, amp=0.16, flat=-0.55, freq=1.3)
        q = p.p[i]; q.v = [(x, max(y, 0.42) if abs(x) < 1.35 and z < 2.85 else y, z) for x, y, z in q.v]
        for sx in (-1, 1):
            p.beam((sx * 1.38, -0.02, 0), (sx * 1.18, 0, 2.86), 0.3, 0.3, col='wood_d', bev=0.05); p.beam((sx * 1.26, -0.02, 1.95), (sx * 0.6, -0.02, 2.8), 0.17, 0.17, col='wood', bev=0.03)
            p.beam((sx * 1.32, 0.42, 0), (sx * 1.14, 0.42, 2.8), 0.22, 0.22, col='wood_dd', bev=0.03); p.stone(0.46, 0.46, 0.22, (sx * 1.38, 0, 0.08), col='stone', bev=0.05)
        p.beam((-1.72, -0.02, 2.98), (1.72, 0.0, 3.03), 0.34, 0.36, col='wood', bev=0.05); p.beam((-1.5, 0.42, 2.9), (1.5, 0.42, 2.9), 0.24, 0.24, col='wood_dd', bev=0.03)
        for k in range(5): p.beam((-1.2 + k * 0.6, -0.3, 3.23 + (k % 2) * 0.02), (-1.2 + k * 0.6, 0.8, 3.27), 0.52, 0.07, col=R.choice(('wood_g', 'wood')), bev=0.015)
        p.box((2.5, 0.05, 2.85), (0, 0.5, 1.42), 'env', '#141018')
        p.box((1.2, 0.07, 0.44), (-0.25, -0.24, 2.98), 'env', 'yellow', rot=(0, -4, 0), bev=0.02)                # AISLE CLOSED, in hazard stripes
        for k in range(4): p.add([(-0.76 + k * 0.29, -0.282, 2.8 - k * -0.02), (-0.62 + k * 0.29, -0.282, 2.81 + k * 0.02), (-0.5 + k * 0.29, -0.282, 3.16 + k * 0.02), (-0.64 + k * 0.29, -0.282, 3.15 + k * 0.02)], [(0, 1, 2, 3)], 'env', 'ink', 'tag')
        lantern(p, (1.0, -0.26, 2.42), 1.1); p.beam((-0.34, -0.4, 0.06), (-0.34, 0.45, 0.06), 0.06, 0.07, 'env', 'rust', bev=0); p.beam((0.34, -0.4, 0.06), (0.34, 0.45, 0.06), 0.06, 0.07, 'env', 'rust', bev=0)
        rubble(p, ((-2.0, -0.05, 0.36), (2.1, 0.1, 0.4), (1.72, -0.3, 0.2), (-1.72, -0.28, 0.17))); p.moss((-0.7, 1.7, 2.95), 0.6, 0.14); p.moss((1.3, 1.5, 2.55), 0.4, 0.12)

    @prop('toll_tower', ao_d=1.6, dirt_h=1.0, fold={'srfw_moss': 'env', 'srf_canvas': 'env', 'srf_timber': 'srf_timber'})
    def _(p):
        for f in ('-y', '+y', '+x', '-x'): p.ashlar(3.0, 0.44, -1.5, 0.0, 'stone_d', f, 0, ST); p.ashlar(2.6, 5.2, -1.3, 0.4, 'stone', f, 0.22, ST, 0.06)
        for f in range(4):
            with p.at(rz=f * 90):
                p.box((3.0, 0.3, 0.13), (0, -1.36, 0.46), S, 'stone_l', rot=(12, 0, 0))
                for k in range(4): p.box((0.24, 0.42, 0.34), (-1.17 + k * 0.78, -1.44, 5.44), S, 'stone_d')
                p.stone(3.24, 0.62, 0.24, (0, -1.31, 5.73), col='stone_l', bev=0.05)
                for k in range(3): p.stone(0.6, 0.46, 0.55, (-1.3 + k * 1.08, -1.38, 6.1), col=p.rnd.choice(ST), bev=0.06, rough=0.02)
                for sx in (-1,): 
                    for z in (0.8, 1.6, 2.4, 3.2, 4.0, 4.8): p.box((0.42, 0.42, 0.36), (sx * 1.14, -1.14, z + 0.2), S, p.rnd.choice(('stone_l', 'stone_w')), rot=(0, 0, p.rnd.uniform(-2, 2)))          # quoins at the corners
        p.box((2.5, 2.5, 0.1), (0, 0, 5.78), 'srf_timber', 'wood_g')
        p.sc('tol')
        for sx in (-1, 1): p.stone(0.28, 0.26, 1.96, (sx * 0.66, -1.36, 1.43), col='stone_l', bev=0.045)
        arch_stones(p, 0.52, 2.42, 0.3, 5, 0.34, squash=0.55) if False else p.stone(1.7, 0.34, 0.34, (0, -1.36, 2.58), col='stone_l', bev=0.05)
        for f, z in ((0, 3.7), (90, 3.2), (180, 4.0), (270, 4.1)):
            with p.at(rz=f):
                p.box((0.34, 0.06, 0.86), (0, -1.31, z), 'glow_warm', 'cream')
                for sx in (-1, 1): p.box((0.17, 0.2, 1.08), (sx * 0.25, -1.36, z), S, 'stone_l')
                p.box((0.74, 0.24, 0.17), (0, -1.37, z + 0.58), S, 'stone_l'); p.box((0.74, 0.28, 0.13), (0, -1.38, z - 0.52), S, 'stone_l'); p.box((0.05, 0.04, 0.86), (0, -1.36, z), 'env', 'ink')
        g = [[(-0.98 + 0.1 * (k % 2) * 0 + 0.68 * k / 3 - 0.0, -1.47 - 0.03 * math.sin(k * 2 + j), 5.25 - 1.75 * t - (0.16 if j == 3 and k in (0, 3) else 0)) for k in range(4)] for j, t in enumerate((0, 0.35, 0.7, 1.0))]
        p.sheet(g, 'srf_canvas', 'yellow', 0.015); p.tube([(-1.06, -1.47, 5.27), (-0.22, -1.47, 5.27)], 0.03, 'env', 'wood_d', seg=5); p.lathe([(0.12, 0), (0.2, 0), (0.2, 0.015), (0.12, 0.015), (0.12, 0)], 10, 'env', 'ink', loc=(-0.64, -1.5, 4.5), rot=(90, 0, 0), o='tag'); p.box((0.05, 0.016, 0.5), (-0.64, -1.512, 4.5), 'env', 'ink', o='tag')
        for k in range(6): p.box((0.6, 0.12, 0.13), (1.38 + k * 0.56, -1.72, 1.06), 'env', 'red' if k % 2 else 'white', bev=0.0, o='nowear')                             # the toll bar
        lantern(p, (0.95, -1.62, 2.5), 1.2); p.box((0.05, 0.3, 0.05), (0.95, -1.5, 3.02), 'env', 'iron'); p.tag((0.0, -1.405, 1.75), k=2.4, col='yellow')
        p.moss((-1.3, -1.42, 0.54), 0.36, 0.1); p.moss((1.2, 1.45, 0.54), 0.36, 0.1); p.moss((1.2, -1.2, 6.36), 0.24, 0.06)

    @prop('burnt_frame', dirt=0.2)
    def _(p):
        R = p.rnd; T = 'srf_timber'; C = 'char'
        for x, y, a, b, h in ((-2, -1.45, 0.1, 0.05, 3.2), (2, -1.45, -0.18, 0.0, 2.2), (-2, 1.45, 0.14, -0.08, 2.6), (2, 1.45, 0.0, -0.05, 3.35)):
            p.beam((x, y, 0), (x + a, y + b, h - 0.25), 0.27, 0.27, T, C, bev=0.05); p.tube([(x + a, y + b, h - 0.3), (x + a * 1.1 + 0.03, y + b, h)], [0.12, 0.02], T, '#16120f', seg=5)
        p.beam((-2.05, -1.45, 2.55), (2.02, -1.45, 1.6), 0.22, 0.25, T, C, bev=0.04, bow=-0.1); p.beam((-1.95, -1.5, 2.3), (-1.95, 1.5, 2.05), 0.2, 0.22, T, C, bev=0.04)
        p.beam((-0.3, -1.3, 0.1), (1.1, 1.5, 1.25), 0.2, 0.22, T, C, bev=0.04); p.beam((1.95, 1.4, 2.7), (0.1, 1.2, 0.2), 0.18, 0.2, T, '#3a302a', bev=0.04); p.beam((-1.9, 1.35, 1.2), (0.4, 1.4, 1.15), 0.15, 0.18, T, C, bev=0.03)
        p.box((4.1, 3.0, 0.1), (0, 0, 0.0), 'env', '#4a4340', bev=0.04)
        for k in range(9): x = -1.8 + k * 0.45; y0, y1 = -1.4 + R.uniform(0, 0.5), 1.4 - R.uniform(0, 1.0); p.beam((x, y0, 0.07), (x + R.uniform(-0.05, 0.05), y1, 0.07), 0.36, 0.05, T, R.choice((C, '#3b302a', '#4c3d33')), bev=0.01)
        for x, y, r in ((-0.9, 0.45, 0.5), (0.95, -0.55, 0.42), (1.4, 0.8, 0.34)):
            p.dome(r, (x, y, 0.06), 'env', '#5a504a', h=r * 0.4, seg=8, rows=1, amp=0.2)
            for k in range(3): a = k * 2.1; p.dome(r * 0.22, (x + math.cos(a) * r * 0.45, y + math.sin(a) * r * 0.45, 0.06 + r * 0.24), 'glow_fire', '#ff8a2a', h=r * 0.16, seg=5, rows=1)
        p.flame((-0.9, 0.45, 0.2), 0.5, 0.2, 3, core='glow_fire')
        with p.at((0.5, 0.6, 0.12), rot=(0, 14, 24), scale=0.8): p.sc('kcrate', cols={'wood': 'char', 'wood_l': '#3a302a', 'wood_d': 'char'}, only=('foot', 'side', 'slat')) if False else None
        p.lathe([(0.25, 0), (0.25, 0.5), (0.22, 0.5), (0.22, 0.1)], 9, 'env', 'rust_d', loc=(-1.35, -0.75, 0.08), rot=(0, 9, 0))

    @prop('shadow_house', ao_d=1.4, dirt_c='#241f36', dirt=0.6, dirt_h=1.2, fold={'srfw_iron': 'env', 'srf_stone_block': 'srf_planks'})
    def _(p):
        # a terrace house as somebody half remembers it: everything leans, one window is still up
        R = p.rnd; i0 = 0; W, D, H = 2.0, 1.68, 3.0
        for f, w, y in (('-y', 4.0, -D), ('+y', 4.0, -D), ('+x', 2 * D, -W), ('-x', 2 * D, -W)):
            with p.at(rz={'-y': 0, '+x': 90, '+y': 180, '-x': 270}[f]): p.add([(-w / 2, y, 0), (w / 2, y, 0), (w / 2, y, H), (-w / 2, y, H)], [(0, 1, 2, 3)], 'srf_planks', 'shadow', 'wall')
        for x in (-W, W):
            for y in (-D, D): p.beam((x, y, 0), (x, y, H), 0.24, 0.24, col='shadow_d', bev=0.04)
        for sy in (-1, 1): p.beam((-2.06, sy * D, 2.98), (2.06, sy * D, 2.98), 0.2, 0.2, col='shadow_d', bev=0.04); p.beam((-2.0, sy * D, 1.5), (2.0, sy * D, 1.5), 0.1, 0.14, col='shadow_d', bev=0.02)
        for sx in (-1, 1): p.add([(sx * W, -D, H), (sx * W, D, H), (sx * W, 0, H + 1.5)], [(0, 1, 2)[::sx]], 'srf_planks', 'shadow_l', 'wall')
        for f in (0, 180):
            with p.at(rz=f): p.roof(4.6, D + 0.3, 1.66, (0, -D - 0.3, 2.92), 6, 'srf_shingle_wood', 'shadow_d', seg=5, wob=0.05)
        p.tube([(-2.3, 0, 4.62), (0, 0, 4.5), (2.3, 0, 4.66)], 0.1, 'srf_timber', 'shadow_d', seg=5)
        p.box((0.5, 0.5, 1.1), (1.1, 0.75, 4.1), 'srf_brick' if False else 'srf_timber', 'shadow', bev=0.05)
        for q in range(2): p.box((0.44 if q else 0.98, 0.1 if q else 0.14, 1.72 if q else 1.9), (-0.8 if not q else -1.12, -D - 0.03 if not q else -D - 0.16, 0.94), 'env' if not q else 'srf_timber', '#120e18' if not q else 'shadow_l', rz=0 if not q else 28)
        for sx in (-1, 1): p.beam((-0.8 + sx * 0.56, -D - 0.06, 0), (-0.8 + sx * 0.54, -D - 0.06, 2.0), 0.14, 0.16, col='shadow_d', bev=0.02)
        p.beam((-1.45, -D - 0.06, 2.02), (-0.14, -D - 0.06, 2.0), 0.16, 0.18, col='shadow_d', bev=0.03)
        def win(x, z, w, h):
            p.box((w, 0.06, h), (x, -y0 - 0.03, z), 'glow_violet', '#c08aff')
            for a, b, c, d in ((-w / 2 - 0.05, 0, 0.12, h + 0.2), (w / 2 + 0.05, 0, 0.12, h + 0.2), (0, 0, 0.05, h)): p.box((c, 0.14, d), (x + a, -y0 - 0.05, z + b), 'srf_timber', 'shadow_d')
            for b in (-h / 2 - 0.05, h / 2 + 0.05, 0.05): p.box((w + 0.26, 0.15 if b != 0.05 else 0.12, 0.11 if b != 0.05 else 0.05), (x, -y0 - 0.05, z + b), 'srf_timber', 'shadow_d')
            p.box((0.3, 0.05, h + 0.1), (x + w / 2 + 0.26, -y0 - 0.05, z - 0.06), 'srf_timber', 'shadow_l', rot=(0, 9, 0))
        y0 = D; win(0.9, 1.92, 0.78, 0.86)
        with p.at(rz=90): y0 = W; win(0.35, 1.95, 0.7, 0.8)
        with p.at(rz=180): y0 = D; win(0.2, 1.95, 0.7, 0.8)
        for k in range(3): a = R.uniform(-1.8, 1.8); p.box((0.55, 0.07, 0.16), (a, -D - 0.35 - k * 0.08, 0.05 + 0.02 * k), 'srf_timber', 'shadow_l', rz=R.uniform(-40, 40))
        p.box((0.9, 0.05, 0.42), (0.9, -D - 0.08, 1.0), 'env', 'violet', rot=(0, 9, 0), bev=0.015); p.box((0.6, 0.02, 0.07), (0.9, -D - 0.11, 1.05), 'env', 'white', rot=(0, 9, 0)); p.box((0.4, 0.02, 0.06), (0.9, -D - 0.11, 0.92), 'env', 'white', rot=(0, 9, 0))        # CLOSING DOWN

    @prop('shop_cart')
    def _(p):
        p.sc('scr')
        for x, y, z, c, s in ((-0.08, 0.2, 0.6, 'yellow', 0.2), (0.12, 0.0, 0.58, 'teal', 0.17)): p.box((s, s * 0.8, s * 1.3), (x, y, z + s * 0.3), 'srfw_paint_worn', c, rz=20, bev=0.0)

    @prop('traffic_cone')
    def _(p):
        p.sc('cne')

    @prop('pallet', fold={'srfw_iron': 'env'})
    def _(p):
        p.sc('plt'); R = p.rnd
        for x, y, z, w, d, h, rz, c in ((-0.28, -0.27, 0.165, 0.52, 0.5, 0.42, 3, '#c49a68'), (0.28, -0.28, 0.165, 0.5, 0.5, 0.38, -3, '#b98d5a'), (-0.27, 0.28, 0.165, 0.5, 0.5, 0.42, 0, '#b98d5a'), (0.29, 0.28, 0.165, 0.52, 0.5, 0.42, 4, '#cda271'), (-0.12, -0.02, 0.59, 0.56, 0.5, 0.36, 14, '#c49a68')):
            p.box((w, d, h), (x, y, z + h / 2), 'env', c, rz=rz, bev=0.018)
            p.box((0.09, d + 0.012, h + 0.012), (x, y, z + h / 2), 'env', 'canvas_d', rz=rz, o='nowear.tag')
            with p.at((x, y, z), rz=rz): p.tag((w * 0.24, -d / 2 - 0.012, h * 0.62), k=1.0)
        p.box((0.3, 0.26, 0.2), (0.3, 0.2, 0.7), 'env', 'red_d', rz=-14, bev=0.015); p.rope([(-0.56, -0.02, 0.17), (-0.55, -0.02, 0.6), (-0.4, -0.02, 0.97), (0.14, -0.02, 0.97), (0.55, -0.02, 0.6), (0.56, -0.02, 0.17)], 0.014, 'ink')

    # ---------------------------------------------------------------- the coast
    @prop('wreck', ao_d=1.0, fold={'srfw_iron': 'env', 'srfw_moss': 'env'})
    def _(p):
        R = p.rnd; rib = []
        p.beam((0, -3.0, 0.32), (0, 2.95, 0.1), 0.34, 0.32, col='wood_d', bev=0.06, bow=-0.06); p.beam((0, -2.9, 0.3), (0, -3.0, 2.1), 0.3, 0.34, col='wood_d', bev=0.06)
        def hull(y, a):                                                           # a point on the hull's side: a runs from the keel up
            w = 1.34 * (1 - (abs(y + 0.2) / 3.3) ** 2.6); return (w * math.sin(a * 1.5) ** 0.8, 0.12 + 2.3 * (a ** 1.7) * (0.86 + 0.14 * abs(y) / 3))
        for k in range(7):
            y = -2.5 + k * 0.85
            for sx in (-1, 1):
                top = (1.0, 0.85, 1.05, 0.62, 0.95, 0.5, 0.8)[(k + (3 if sx > 0 else 0)) % 7]; pts = [(0, y, 0.2)]
                for j in range(1, 5): a = top * j / 4; x, z = hull(y, a); pts.append((sx * x, y, z))
                p.tube(pts, [0.13, 0.12, 0.105, 0.09, 0.055], 'srf_timber', R.choice(('wood_g', 'wood_d')), seg=5)
        for sx in (-1, 1):                                                       # the strakes that are left
            for j, (a, y0, y1) in enumerate(((0.2, -2.9, 2.5), (0.34, -2.9, 1.9 if sx > 0 else 2.6), (0.48, -2.85, 0.6 if sx > 0 else 2.0), (0.62, -2.8, -0.6 if sx > 0 else 0.9), (0.76, -2.75, -1.5 if sx > 0 else -0.5))):
                n = 5; g = [[], []]
                for i in range(n + 1):
                    y = y0 + (y1 - y0) * i / n
                    for r, da in ((0, 0.066), (1, -0.066)): x, z = hull(max(-2.95, min(2.6, y)), a + da); g[r].append((sx * (x + 0.07), y, z))
                p.sheet([g[0][::sx], g[1][::sx]], 'srf_timber', R.choice(('wood', 'wood_g', 'blue_d' if j == 3 else 'wood')), 0.05, under=0.7)
        p.beam((0.1, 0.3, 0.2), (0.75, 0.9, 3.6), 0.2, 0.2, col='wood', bev=0.05, taper=0.6); p.beam((0.1, 0.95, 2.72), (1.55, 0.6, 2.5), 0.1, 0.1, col='wood_d', bev=0.02)
        p.sheet([[(0.14, 0.82, 2.68), (0.6, 0.7, 2.6), (1.1, 0.62, 2.56), (1.5, 0.55, 2.48)], [(0.1, 0.7, 2.1), (0.62, 0.45, 2.0), (1.08, 0.4, 2.05), (1.48, 0.42, 1.95)], [(0.2, 0.76, 1.55), (0.55, 0.5, 1.3), (0.98, 0.5, 1.62), (1.3, 0.44, 1.35)]], 'srf_canvas', 'canvas', 0.02)
        p.rope([(0.72, 0.86, 3.45), (0.2, -1.2, 1.7), (0, -2.9, 1.95)], 0.022); crate1(p, (-0.62, 1.55, 0.18), 0.56, rz=24, cols={'wood': 'wood_g', 'wood_l': 'wood_p'}); p.dome(1.0, (-0.6, 1.5, -0.05), 'env', 'sand', h=0.3, seg=9, rows=1, sx=0.9, sy=1.4, amp=0.12); p.dome(0.8, (0.7, -2.0, -0.05), 'env', 'sand', h=0.28, seg=8, rows=1, sx=1.0, sy=1.5, amp=0.12)
        p.tag((-0.12, -3.19, 1.55), k=2.4, rz=0); p.moss((-0.5, -2.3, 0.5), 0.3, 0.09, col='green_d')

    @prop('buoy', fold={'srfw_iron': 'srfw_paint_worn'})
    def _(p):
        M = 'srfw_paint_worn'
        p.lathe([(0, -0.05), (0.34, -0.05), (0.4, 0.06), (0.4, 0.3), (0.32, 0.42), (0.1, 0.46), (0, 0.46)], 10, M, 'red'); p.lathe([(0.405, 0.12), (0.415, 0.15), (0.415, 0.25), (0.405, 0.28)], 10, M, 'white')
        for k in range(4): a = tau * (k + 0.5) / 4; p.tube([(math.cos(a) * 0.26, math.sin(a) * 0.26, 0.4), (math.cos(a) * 0.11, math.sin(a) * 0.11, 1.26)], 0.022, M, 'iron_l', seg=4)
        p.lathe([(0.15, 0.82), (0.17, 0.84), (0.15, 0.86)], 8, M, 'iron_l'); p.lathe([(0.16, 1.24), (0.16, 1.3), (0, 1.3)], 8, M, 'iron'); p.lathe([(0.09, 1.3), (0.12, 1.42), (0.09, 1.54)], 8, 'glow_cyan', '#6af0ff'); p.lathe([(0.15, 1.53), (0.13, 1.58), (0, 1.69)], 8, M, 'iron')
        p.box((0.28, 0.02, 0.2), (0, -0.2, 0.72), M, 'yellow', rot=(-10, 0, 0)); p.box((0.2, 0.014, 0.04), (0, -0.215, 0.74), M, 'ink', rot=(-10, 0, 0))

    @prop('tidepool', fold={'srfw_moss': 'env'})
    def _(p):
        R = p.rnd
        for k in range(11): a = tau * k / 11 + R.uniform(-0.1, 0.1); s = R.uniform(0.26, 0.44); p.stone(s * 2.5, s * 1.8, s * 1.4, (math.cos(a) * 1.28, math.sin(a) * 1.02, 0.08), S, R.choice(('stone', 'stone_w', 'stone_c')), bev=s * 0.45, rot=(R.uniform(-10, 10), R.uniform(-10, 10), math.degrees(a) + 90 + R.uniform(-12, 12)), rough=s * 0.14)
        p.lathe([(1.14, 0.03), (0, 0.03)][::-1], 14, 'env', 'sand_d', sy=0.82); p.lathe([(1.2, 0.1), (0, 0.1)], 14, 'water', '#3fa8b8', sy=0.82)
        for x, y, c, s in ((0.35, 0.2, 'orange', 0.2), (-0.62, -0.55, 'violet', 0.16)):                       # starfish
            for k in range(5): a = tau * k / 5 + 0.3; p.tube([(x, y, 0.13), (x + math.cos(a) * s * 0.6, y + math.sin(a) * s * 0.6, 0.12), (x + math.cos(a) * s, y + math.sin(a) * s, 0.09)], [s * 0.3, s * 0.22, 0], 'env', c, seg=4, caps=False)
        for x, y, c in ((-0.35, 0.3, 'pink'), (0.75, -0.4, 'teal_l'), (-0.1, -0.35, 'shell')):
            for k in range(5): a = tau * k / 5; p.tube([(x, y, 0.05), (x + math.cos(a) * 0.05, y + math.sin(a) * 0.05, 0.16), (x + math.cos(a) * 0.12, y + math.sin(a) * 0.12, 0.23)], [0.04, 0.03, 0.012], 'env', c, seg=3, caps=False)
        p.moss((1.1, 0.5, 0.26), 0.22, 0.06, col='green_d'); p.moss((-1.1, -0.45, 0.24), 0.2, 0.06, col='green_d'); p.dome(0.13, (0.5, -1.05, 0.12), 'env', 'shell', h=0.1, seg=7, rows=1)

    # ---------------------------------------------------------------- landmarks and leftovers
    @prop('spore_pod')
    def _(p):
        for x, y, r, h, rx, ry in ((0, 0.05, 0.42, 1.05, 0, 0), (0.6, -0.12, 0.27, 0.68, 0, 16), (-0.5, -0.2, 0.24, 0.56, 8, -16)):
            with p.at((x, y, 0), rot=(rx, ry, 0)):
                p.lathe([(r * 0.7, -0.04), (r * 0.95, h * 0.18), (r, h * 0.42), (r * 0.78, h * 0.72), (r * 0.5, h * 0.88)], 9, 'env', 'cap_p', ribs=0.16); p.lathe([(r * 0.52, h * 0.86), (r * 0.62, h * 0.95), (r * 0.44, h * 0.92), (r * 0.2, h * 0.84)], 9, 'env', 'stalk'); p.lathe([(r * 0.44, h * 0.86), (0, h * 0.95)], 8, 'glow_green', '#8dff7a')
                for k in range(6): a = tau * k / 6 + 0.4; p.dome(r * 0.13, (math.cos(a) * r * 0.97, math.sin(a) * r * 0.97, h * (0.36 + 0.14 * (k % 2))), 'glow_cyan' if k % 3 == 0 else 'env', '#6af0ff' if k % 3 == 0 else 'violet_l', h=r * 0.07, seg=5, rows=1, rot=(0, 90, 0) if False else None)
        for k in range(5): a = tau * k / 5 + 0.2; p.tube([(math.cos(a) * 0.35, math.sin(a) * 0.3, 0.1), (math.cos(a) * 0.62, math.sin(a) * 0.45, 0.05), (math.cos(a) * 0.84, math.sin(a) * 0.52, -0.02)], [0.08, 0.05, 0], 'env', 'stalk_d', seg=5, caps=False)

    @prop('milestone', **MOSSY)
    def _(p):
        # how far to the next checkout
        i = len(p.p); poly_slab(p, [(-0.32, -0.05), (0.32, -0.05), (0.31, 0.62), (0.2, 0.92), (0, 1.02), (-0.2, 0.92), (-0.31, 0.62)], -0.17, 0.14, S, 'stone_w', 0.06); p.rough(0.02, i)
        for z, w in ((0.7, 0.26), (0.54, 0.38), (0.4, 0.3)): p.box((w, 0.02, 0.055), (0, -0.178, z), S, 'stone_d', o='nowear')
        p.add([(-0.13, -0.184, 0.18), (0.05, -0.184, 0.13), (0.05, -0.184, 0.24), (0.17, -0.184, 0.18)], [(0, 1, 3), (0, 3, 2)], 'env', 'red_d', 'tag'); p.moss((-0.1, 0, 0.94), 0.17, 0.06, n=2); p.moss((0.3, -0.14, 0.02), 0.2, 0.12); p.stone(0.2, 0.18, 0.16, (-0.32, -0.16, 0.04), col='stone', bev=0.05, rz=20, rough=0.02); p.tuft((-0.3, 0.12, 0), 3, 0.28); p.fold['env_ds'] = 'env'

    @prop('statue_broken', ao_d=1.0, **MOSSY)
    def _(p):
        # the Founder, one arm raised to a shelf that is no longer there; the head is over by the plinth, still smiling
        p.stone(1.5, 1.4, 0.3, (0, 0, 0.12), col='stone_d', bev=0.06, rough=0.02)
        for f in ('-y', '+y', '+x', '-x'): p.ashlar(1.04, 0.8, -0.52, 0.27, 'stone', f, 0.3, ST, 0.05)
        p.stone(1.24, 1.24, 0.16, (0, 0, 1.13), col='stone_l', bev=0.045); p.box((0.66, 0.03, 0.34), (0, -0.59, 0.7), 'env', 'brass', bev=0.012); [p.box((w, 0.02, 0.045), (0, -0.61, z), 'env', 'ink') for z, w in ((0.77, 0.4), (0.67, 0.5))]
        V = '#6d9486'; M = 'srfw_stone_smooth'
        p.lathe([(0.4, 1.2), (0.36, 1.5), (0.27, 1.95), (0.34, 2.28), (0.3, 2.48), (0.14, 2.6), (0.12, 2.7), (0.0, 2.74)], 16, M, V, sy=0.75, ribs=0.13)
        p.sheet([[(-0.2, -0.27, 2.36), (0.2, -0.27, 2.36)], [(-0.24, -0.27, 1.95), (0.24, -0.27, 1.95)], [(-0.34, -0.35, 1.3), (0.34, -0.35, 1.3)]], M, shade(V, 1.2), 0.03); p.box((0.18, 0.03, 0.24), (0.08, -0.325, 1.62), M, shade(V, 0.8)); p.tube([(-0.28, -0.06, 1.95), (0, -0.27, 1.93), (0.28, -0.06, 1.95), (0, 0.22, 1.95), (-0.28, -0.06, 1.95)], 0.035, M, shade(V, 0.85), seg=4)
        p.tube([(-0.26, 0, 2.36), (-0.56, -0.06, 2.5), (-0.6, -0.16, 2.92)], [0.14, 0.12, 0.085], M, V, seg=7); p.tube([(0.3, 0, 2.38), (0.46, -0.05, 2.16), (0.44, -0.09, 2.05)], [0.13, 0.11, 0.09], M, V, seg=7); p.box((0.36, 0.2, 0.26), (-0.6, -0.2, 2.98), M, shade(V, 1.15), rot=(6, 10, 12), bev=0.03)
        with p.at((0.88, -0.66, 0.24), rot=(24, 62, 10)): p.blob(0.27, (0, 0, 0), M, V, (0.95, 1, 1.1), sub=2, amp=0.03); p.lathe([(0.3, 0.1), (0.25, 0.14), (0.24, 0.3), (0, 0.33)], 9, M, shade(V, 0.85)); [p.dome(0.04, (sx * 0.1, -0.25, 0.02), M, shade(V, 0.5), h=0.02, seg=5, rows=1, rot=(80, 0, 0)) for sx in (-1, 1)]; p.box((0.17, 0.03, 0.03), (0, -0.265, -0.1), M, shade(V, 0.5))
        rubble(p, ((-0.95, -0.4, 0.22), (1.05, 0.2, 0.16), (-0.8, 0.5, 0.15))); p.moss((-0.4, 0.35, 1.2), 0.24, 0.06); p.moss((0.55, -0.55, 0.28), 0.24, 0.08); p.tube([(0.3, -0.56, 1.2), (0.36, -0.66, 0.9), (0.3, -0.64, 0.4)], [0.05, 0.04, 0], 'env', 'green_d', seg=4, caps=False)

    @prop('obelisk', fold={'srfw_moss': 'env', 'env_ds': 'env'})
    def _(p):
        p.stone(1.5, 1.5, 0.26, (0, 0, 0.08), col='sand_d', bev=0.06, rough=0.02); p.stone(1.12, 1.12, 0.26, (0, 0, 0.33), col='sand', bev=0.05)
        with p.at((0, 0, 0.44), rot=(0, 5, 0)):
            for f in range(4):
                with p.at(rz=f * 90): p.add([(-0.4, -0.4, 0), (0.4, -0.4, 0), (0.27, -0.27, 2.95), (-0.27, -0.27, 2.95)], [(0, 1, 2, 3)], S, 'sand', 'wall'); p.add([(-0.27, -0.27, 2.95), (0.27, -0.27, 2.95), (0, 0, 3.62)], [(0, 1, 2)], 'env', 'brass')
            for f in (0, 180):                                                  # a till roll of carved prices, top to bottom
                with p.at(rz=f):
                    for k in range(10): z = 0.35 + k * 0.255; y = -0.4 + 0.13 * z / 2.95 - 0.008; w = (0.42, 0.26, 0.36, 0.2, 0.4)[k % 5]; p.box((w * (1 - k * 0.03), 0.02, 0.07), (-0.02, y, z), S, 'sand_d', o='nowear')
                    p.box((0.34, 0.025, 0.05), (0, -0.285, 2.72), 'env', 'red_d')
        p.dome(0.8, (0.45, 0.2, 0.0), 'env', 'sand', h=0.36, seg=9, rows=1, amp=0.14); p.stone(0.4, 0.32, 0.26, (-0.66, -0.7, 0.1), col='sand', bev=0.06, rz=24, rough=0.03); p.stone(0.26, 0.24, 0.18, (0.6, -0.8, 0.06), col='sand_d', bev=0.05, rz=50, rough=0.03)

    @prop('tusk_arch', fold={'srfw_iron': 'env', 'srf_canvas': 'env', 'env_ds': 'env'})
    def _(p):
        for sx in (-1, 1):
            a, b, c = Vector((sx * 1.95, 0, -0.1)), Vector((sx * 0.12, 0, 4.12)), Vector((sx * 2.75, 0, 3.0)); P = [(1 - t) ** 2 * a + 2 * t * (1 - t) * c + t * t * b for t in [k / 8 for k in range(9)]]
            p.tube(P, [0.33 * (1 - (k / 8) ** 2.0) + 0.02 for k in range(9)], 'srfw_bone', 'bone', seg=9)
            for t in (0.16, 0.21, 0.44): q = (1 - t) ** 2 * a + 2 * t * (1 - t) * c + t * t * b; d = (2 * (1 - t) * (c - a) + 2 * t * (b - c)).normalized() * 0.1; p.tube([q, q + d], 0.35 * (1 - t ** 2) + 0.02, 'env', 'red_d' if t != 0.21 else 'straw', seg=9)
            for k in range(6): u = tau * k / 6; p.stone(0.4, 0.32, 0.34, (sx * 1.95 + math.cos(u) * 0.36, math.sin(u) * 0.36, 0.1), col=p.rnd.choice(ST), bev=0.08, rz=math.degrees(u), rough=0.04)
            p.rope([(sx * 1.98, -0.24, 2.4), (sx * 1.7, -0.3, 1.7)], 0.015); p.dome(0.13, (sx * 1.7, -0.32, 1.55), 'env', 'bone', h=0.17, seg=7, rows=2); [p.box((0.05, 0.03, 0.06), (sx * 1.7 + e * 0.055, -0.44, 1.59), 'env', 'ink') for e in (-1, 1)]
        p.rope([(-1.86, -0.05, 2.75), (-0.9, -0.1, 2.42), (0, -0.12, 2.32), (0.9, -0.1, 2.42), (1.86, -0.05, 2.75)], 0.035)
        for k, c in enumerate(('red', 'straw', 'teal', 'red', 'straw', 'teal', 'red')):
            x = -1.35 + k * 0.45; z = 2.33 + (x / 1.86) ** 2 * 0.42; p.sheet([[(x - 0.17, -0.12, z), (x + 0.17, -0.12, z)], [(x - 0.05, -0.16, z - 0.42), (x + 0.07, -0.16, z - 0.45)]], 'srf_canvas', c, 0.012)

    @prop('ribcage')
    def _(p):
        P = [(0, -1.5, 0.35), (0, -0.8, 1.55), (0, 0, 1.98), (0, 0.8, 1.72), (0, 1.55, 0.95)]
        p.tube(P, [0.12, 0.17, 0.19, 0.17, 0.09], 'srfw_bone', 'bone_d', seg=7)
        for k in range(7):
            y = -1.1 + k * 0.38; z = 1.98 - (y / 1.55) ** 2 * (1.1 if y < 0 else 0.75); w = 1.9 * math.sqrt(max(0.1, 1 - (y / 2.0) ** 2)); p.dome(0.14, (0, y, z + 0.08), 'srfw_bone', 'bone_d', h=0.16, seg=5, rows=1)
            for sx in (-1, 1):
                if (k, sx) in ((4, 1), (6, -1)): p.tube([(sx * 0.1, y, z), (sx * w * 0.5, y, z * 1.0), (sx * w * 0.72, y, z * 0.8)], [0.1, 0.09, 0.05], 'srfw_bone', 'bone', seg=5); continue
                p.tube([(sx * 0.1, y, z), (sx * w * 0.55, y - 0.03, z * 1.0), (sx * w * 0.98, y - 0.05, z * 0.62), (sx * w * 1.0, y - 0.06, z * 0.25), (sx * w * 0.86, y - 0.06, -0.1)], [0.1, 0.1, 0.09, 0.075, 0.05], 'srfw_bone', 'bone', seg=6)
        for x, y, r in ((1.3, 0.9, 0.7), (-1.4, -0.4, 0.7), (0.3, -1.2, 0.5)): p.dome(r, (x, y, -0.04), 'env', 'sand', h=r * 0.3, seg=8, rows=1, amp=0.15)
        p.tag((0.12, -1.2, 1.2), k=2.6, rz=8)

    # ---------------------------------------------------------------- farm, road and camp
    @prop('trough', fold={'srfw_iron': 'env', 'srf_stone_smooth': 'env'})
    def _(p):
        for y in (-0.28, 0.28): p.box((1.72, 0.07, 0.4), (0, y, 0.4), 'srf_timber', 'wood', rot=(8 if y > 0 else -8, 0, 0), bev=0.018)
        for x in (-0.84, 0.84): p.box((0.08, 0.66, 0.46), (x, 0, 0.38), 'srf_timber', 'wood_d', bev=0.02); p.beam((x, -0.32, 0), (x, -0.3, 0.34), 0.1, 0.1, col='wood_d', bev=0.02); p.beam((x, 0.32, 0), (x, 0.3, 0.34), 0.1, 0.1, col='wood_d', bev=0.02)
        for x in (-0.4, 0.4): p.box((0.06, 0.68, 0.42), (x, 0, 0.385), 'env', 'iron', bev=0.0, taper=1.0) if False else p.box((0.06, 0.74, 0.05), (x, 0, 0.2), 'env', 'iron')
        p.box((1.62, 0.54, 0.03), (0, 0, 0.52), 'water', '#4a90a8'); p.box((1.7, 0.5, 0.05), (0, 0, 0.22), 'srf_timber', 'wood_d')
        with p.at((0.4, -0.6, 0), scale=0.85): p.sc('kbucket')
        p.dome(0.075, (-0.3, 0.05, 0.53), 'env', 'apple', seg=6, rows=1); p.dome(0.07, (0.15, -0.08, 0.53), 'env', 'apple_g', seg=6, rows=1); p.tuft((-0.75, -0.42, 0), 4, 0.24); p.fold['env_ds'] = 'env'

    @prop('woodpile', fold={'srfw_iron': 'env'})
    def _(p):
        R = p.rnd
        for x in (-1.12, 1.12):
            for y in (-0.42, 0.44): p.beam((x, y, 0), (x, y, 1.5 if y < 0 else 1.8), 0.1, 0.1, col='wood_d', bev=0.02)
        p.beam((-1.2, -0.42, 1.5), (1.2, -0.42, 1.5), 0.09, 0.09, col='wood_d', bev=0.015); p.beam((-1.2, 0.44, 1.8), (1.2, 0.44, 1.8), 0.09, 0.09, col='wood_d', bev=0.015); p.roof(2.66, 1.16, 0.42, (0, -0.62, 1.46), 3, 'srf_shingle_wood', 'wood_g', seg=4)
        for r in range(5):
            for k in range(8 - r % 2):
                x = -0.96 + (k + (r % 2) * 0.5) * 0.27; rr = R.uniform(0.12, 0.145); z = 0.14 + r * 0.23; L = R.uniform(0.36, 0.44); y = R.uniform(-0.04, 0.04)
                p.tube([(x, -L + y, z), (x, L + y, z)], rr, 'srf_bark', R.choice(('wood_d', 'wood_dd', 'wood_g')), seg=6, caps=False)
                p.add([(x + math.cos(tau * j / 6) * rr, -L + y - 0.002, z + math.sin(tau * j / 6) * rr) for j in range(6)], [tuple(range(6))], 'env', R.choice(('#d8b27a', '#c99a62', '#e2c08c')), 'nowear')
        p.lathe([(0, 0), (0.24, 0), (0.23, 0.36), (0, 0.38)], 9, 'srf_bark', 'wood_d', loc=(1.0, -0.72, 0)) if False else p.lathe([(0.27, 0), (0.24, 0.1), (0.235, 0.34), (0, 0.36)], 9, 'srf_bark', 'wood_d', loc=(1.18, -0.66, 0))
        p.beam((1.12, -0.7, 0.36), (1.32, -0.6, 0.92), 0.045, 0.045, col='wood_l', bev=0.01); p.box((0.05, 0.24, 0.13), (1.12, -0.7, 0.4), 'env', 'steel', rz=30, rot=None, bev=0.01)

    @prop('beehive', fold={'srf_thatch': 'srfw_thatch'})
    def _(p):
        for z, y in ((0.42, 0.0),):
            for k in range(3): p.beam((-0.88, -0.2 + k * 0.2, z), (0.88, -0.2 + k * 0.2, z), 0.18, 0.05, col=p.rnd.choice(('wood', 'wood_l')), bev=0.012)
        for x in (-0.74, 0.74):
            for y in (-0.2, 0.2): p.beam((x, y, 0), (x * 0.95, y, 0.4), 0.075, 0.075, col='wood_d', bev=0.015)
        for x, s, c in ((-0.48, 1.0, 'straw'), (0.12, 1.12, 'straw_d'), (0.62, 0.82, 'straw')):
            prof = []
            for k in range(6): t = k / 5; r = 0.235 * math.sqrt(max(0, 1 - (t * 0.96) ** 2.3)); prof += [(r * s, (0.02 + t * 0.44) * s), ((r + 0.028) * s, (0.055 + t * 0.44) * s)]
            p.lathe(prof + [(0, 0.55 * s)], 10, 'srfw_thatch', c, loc=(x, 0, 0.445)); p.box((0.1 * s, 0.03, 0.055), (x, -0.25 * s, 0.5), 'env', 'ink'); p.box((0.2 * s, 0.1, 0.02), (x, -0.27 * s, 0.46), 'env', 'wood_d')
        p.lathe([(0.055, 0), (0.07, 0.03), (0.07, 0.12), (0.05, 0.15), (0, 0.15)], 7, 'env', 'orange', loc=(-0.8, -0.18, 0.445)); p.tag((0.12, -0.31, 0.4), k=1.2)
        for x, y, z in ((-0.2, -0.33, 0.8), (0.4, -0.35, 0.95), (0.75, -0.3, 0.62)): p.dome(0.028, (x, y, z), 'env', 'yellow', seg=5, rows=1, skirt=0.8)

    @prop('wheat_sheaf')
    def _(p):
        R = p.rnd
        for x, y, h, rx, ry in ((-0.3, 0.05, 1.18, 0, -8), (0.12, 0.2, 1.26, -6, 5)):
            with p.at((x, y, 0), rot=(rx, ry, 0)):
                p.lathe([(0.27, 0), (0.2, h * 0.3), (0.125, h * 0.5), (0.2, h * 0.72), (0.27, h * 0.85), (0.12, h * 0.94), (0, h * 0.95)], 9, 'srf_thatch', 'straw', o='cyl', ribs=0.12); p.lathe([(0.14, h * 0.46), (0.155, h * 0.5), (0.14, h * 0.54)], 9, 'env', 'red_d')
                for k in range(10): a = tau * k / 10; q = 0.12 + 0.1 * (k % 2); p.tube([(math.cos(a) * q, math.sin(a) * q, h * 0.8), (math.cos(a) * (q + 0.05), math.sin(a) * (q + 0.05), h * 0.93), (math.cos(a) * (q + 0.13), math.sin(a) * (q + 0.13), h * 1.0)], [0.02, 0.042, 0], 'env', 'straw_l', seg=4, caps=False)
        with p.at((-0.05, -0.5, 0.17), rot=(0, 88, 12)): p.lathe([(0.17, -0.55), (0.12, -0.05), (0.17, 0.25), (0.2, 0.4), (0, 0.5)], 8, 'srf_thatch', 'straw_d', o='cyl', ribs=0.12); p.lathe([(0.125, -0.1), (0.14, -0.05), (0.125, 0)], 8, 'env', 'red_d')

    @prop('wagon_wreck', ao_d=0.8, fold={'srfw_iron': 'env', 'srf_canvas': 'srf_canvas'})
    def _(p):
        R = p.rnd
        with p.at((0, 0.1, 0.42), rot=(4, 17, 0)):
            for k in range(6): p.beam((-0.7 + k * 0.28, -1.3 + (0.4 if k == 2 else 0), 0.2), (-0.7 + k * 0.28, 1.35, 0.2), 0.26, 0.06, col=R.choice(('wood', 'wood_g', 'wood_l')), bev=0.013)
            for sx in (-1, 1):
                for z in (0.34, 0.53): p.beam((sx * 0.88, -1.3 + (0.7 if sx > 0 and z > 0.4 else 0), z), (sx * 0.9, 1.35, z), 0.05, 0.16, col=R.choice(('wood', 'wood_l')), bev=0.015)
                for y in (-1.1, 0.1, 1.25): p.beam((sx * 0.92, y, 0.1), (sx * 0.95, y, 0.68), 0.08, 0.08, col='wood_d', bev=0.015)
            for y in (-0.85, 0.95): p.beam((-1.0, y, 0.05), (1.0, y, 0.05), 0.12, 0.12, col='wood_dd', bev=0.02)
            for k, y in enumerate((-0.9, 0.1, 1.1)): pts = [(-0.9 * math.cos(a) , y, 0.6 + math.sin(a) * 0.95) for a in [math.pi * j / 7 for j in range(8 if k else 5)]]; p.tube(pts, 0.03, 'srf_timber', 'wood_d', seg=5)
            g = [[(-0.93 * math.cos(a), y + (R.uniform(-0.12, 0.12) if y < -0.2 or j == 7 else 0), 0.62 + math.sin(a) * 0.98 - (0.06 if i % 2 else 0)) for j, a in enumerate([math.pi * j / 7 for j in range(8)])][: 7] for i, y in enumerate((-0.15, 0.3, 0.75, 1.2))]
            p.sheet(g[::-1], 'srf_canvas', 'canvas', 0.02)
            with p.at((-1.06, -0.85, 0.0), rot=(0, 90, 0), scale=0.92): p.sc('kwheel', mats={'srfw_iron': 'env'})
        with p.at((1.12, -1.15, 0.08), rot=(4, -8, 0), scale=0.95): p.sc('kwheel', mats={'srfw_iron': 'env'})
        crate1(p, (0.95, -0.35, 0), 0.46, rz=33, cols={'wood': 'wood_g'}); p.sack((-0.72, -1.45, 0.02), 0.5, 0.24, 'burlap', lying=True, rz=40); p.beam((-0.2, -1.2, 0.35), (0.3, -1.75, 0.05), 0.09, 0.09, col='wood_d', bev=0.02)
        for x, y in ((0.55, -1.05), (0.42, -0.9), (0.68, -0.86), (0.2, -1.4)): p.dome(0.075, (x, y, 0.03), 'env', 'apple', seg=6, rows=1)
        p.tuft((-1.3, 0.8, 0), 4, 0.35); p.fold['env_ds'] = 'env'

    @prop('fallen_tree', ao_d=0.8, **MOSSY)
    def _(p):
        B = 'srf_bark'
        i = len(p.p); p.tube([(-1.7, 0, 0.62), (-0.9, 0.05, 0.5), (0.2, 0.0, 0.42), (1.3, -0.1, 0.36), (2.3, -0.12, 0.3)], [0.52, 0.44, 0.39, 0.33, 0.27], B, '#8a7458', seg=11, caps=False); p._rough(p.p[i], 0.05, 1.6)
        p.lathe([(0, 0), (0.12, 0.0), (0.125, 0.004), (0.2, 0.004), (0.27, 0.0)][::-1], 11, 'env', '#d2ab74', loc=(2.31, -0.12, 0.3), rot=(0, 90, 0)); p.lathe([(0.1, 0.012), (0.15, 0.012)][::-1], 11, 'env', '#a87c4c', loc=(2.31, -0.12, 0.3), rot=(0, 90, 0))
        for k in range(9):                                                      # the root plate, torn out of the ground
            a = tau * k / 9; L = 0.75 + 0.35 * ((k * 5) % 3) / 2; p.tube([(-1.6, 0, 0.62), (-1.95, math.cos(a) * L * 0.55, 0.62 + math.sin(a) * L * 0.55), (-2.2 - 0.25 * (k % 2), math.cos(a + 0.2) * L, 0.62 + math.sin(a + 0.2) * L)], [0.24, 0.14, 0], B, '#6e5a44', seg=5, caps=False)
        p.lathe([(0, 0.04), (0.45, 0.02), (0.62, -0.08), (0.4, -0.2)][::-1], 9, 'env', 'dirt', loc=(-1.86, 0, 0.62), rot=(0, -90, 0)); p.dome(0.7, (-2.1, 0, -0.02), 'env', 'dirt', h=0.2, seg=8, rows=1, sy=1.5, amp=0.15)
        for a, b, c, r in (((0.6, 0.2, 0.55), (0.8, 0.75, 0.95), (0.7, 1.15, 1.5), 0.13), ((1.3, -0.3, 0.45), (1.55, -0.85, 0.5), (1.9, -1.2, 0.85), 0.11), ((-0.1, 0.1, 0.75), (0.1, 0.15, 1.15), (0.05, 0.3, 1.5), 0.1)): p.tube([a, b, c], [r, r * 0.75, r * 0.2], B, '#7c6850', seg=5)
        p.moss((-0.5, 0.05, 0.92), 0.42, 0.1, sx=1.7); p.moss((0.8, -0.05, 0.74), 0.34, 0.08, sx=1.6)
        for x, y, s in ((-0.2, -0.38, 1.0), (0.05, -0.38, 0.75), (-0.42, -0.4, 0.7)): p.lathe([(0.17 * s, 0), (0.16 * s, 0.05), (0.05 * s, 0.075), (0, 0.075)], 7, 'env', 'cap_r' if False else 'orange', loc=(x, y, 0.55 + s * 0.06), sy=0.8)
        with p.at((-1.05, -0.42, 0.52), rot=(-12, 0, 0)): p.tag((0, -0.05, 0), k=2.2, col='yellow')

    @prop('bedroll')
    def _(p):
        p.sheet([[(-0.4, 0.9, 0.05), (0, 0.92, 0.08), (0.4, 0.9, 0.05)], [(-0.42, 0.2, 0.05), (0, 0.2, 0.1), (0.42, 0.2, 0.05)], [(-0.42, -0.55, 0.06), (0, -0.55, 0.12), (0.42, -0.55, 0.06)]], 'srf_cloth', 'blue', 0.04); p.sheet([[(-0.43, -0.1, 0.09), (0, -0.1, 0.15), (0.43, -0.1, 0.09)], [(-0.43, -0.62, 0.09), (0, -0.62, 0.16), (0.43, -0.62, 0.09)]], 'srf_cloth', 'red_d', 0.02)
        p.tube([(-0.34, -0.8, 0.12), (0, -0.82, 0.14), (0.34, -0.8, 0.12)], [0.1, 0.13, 0.1], 'srf_cloth', 'cream', seg=8)
        with p.at((0.68, -0.45, 0)): p.box((0.36, 0.28, 0.42), (0, 0, 0.23), 'srf_cloth', 'hide_d', bev=0.06); p.box((0.38, 0.32, 0.12), (0, -0.01, 0.44), 'srf_cloth', 'hide', bev=0.04); p.tube([(-0.22, 0, 0.57), (0.22, 0, 0.57)], 0.09, 'srf_cloth', 'green', seg=8); p.box((0.05, 0.03, 0.2), (0, -0.17, 0.36), 'env', 'brass'); p.box((0.24, 0.08, 0.16), (0, -0.17, 0.17), 'srf_cloth', 'hide', bev=0.02)
        p.lathe([(0.055, 0), (0.06, 0.1), (0.05, 0.1), (0.05, 0.03)], 7, 'env', 'steel', loc=(0.55, 0.2, 0)); p.dome(0.06, (0.62, 0.34, 0.03), 'env', 'apple', seg=6, rows=1); p.box((0.16, 0.22, 0.03), (-0.58, -0.6, 0.02), 'env', 'yellow', rz=20)

    @prop('cook_pot', fold={'srfw_iron': 'env', 'srf_timber': 'env'})
    def _(p):
        for k in range(3): a = tau * k / 3 + 0.5; p.tube([(math.cos(a) * 0.58, math.sin(a) * 0.58, 0), (-math.cos(a) * 0.07, -math.sin(a) * 0.07, 1.72)], [0.04, 0.03], 'env', 'wood_d', seg=5)
        p.lathe([(0.07, 1.5), (0.085, 1.53), (0.07, 1.56)], 7, 'env', 'rope'); p.rope([(0, 0, 1.5), (0, 0, 0.92)], 0.014, 'iron'); p.tube([(-0.25, 0, 0.72), (-0.18, 0, 0.88), (0, 0, 0.94), (0.18, 0, 0.88), (0.25, 0, 0.72)], 0.014, 'env', 'iron', seg=4)
        p.lathe([(0, 0.34), (0.16, 0.35), (0.27, 0.45), (0.28, 0.6), (0.23, 0.7), (0.27, 0.74), (0.22, 0.74), (0.2, 0.66)], 11, 'env', 'iron_d'); p.lathe([(0.215, 0.68), (0, 0.7)], 11, 'env', 'orange'); [p.dome(0.045, (x, y, 0.69), 'env', c, seg=5, rows=1) for x, y, c in ((0.07, 0.05, 'cabb'), (-0.08, 0.02, 'cream'), (0.0, -0.1, 'beet'))]
        p.tube([(0.1, 0.05, 0.6), (0.24, 0.12, 1.02)], 0.02, 'env', 'wood_l', seg=5)
        for k in range(7): a = tau * k / 7; p.stone(0.19, 0.15, 0.15, (math.cos(a) * 0.36, math.sin(a) * 0.36, 0.05), col=p.rnd.choice(ST), bev=0.045, rz=math.degrees(a) + 90, rough=0.02)
        for k in range(3): a = k * 1.05; p.tube([(math.cos(a) * 0.26, math.sin(a) * 0.26, 0.05), (-math.cos(a) * 0.26, -math.sin(a) * 0.26, 0.09)], 0.045, 'env', 'char', seg=5)
        p.lathe([(0.08, 0), (0.14, 0.05), (0.12, 0.05), (0, 0.02)], 8, 'env', 'red', loc=(0.42, -0.42, 0)); p.fold['srf_stone_smooth'] = 'env'

    @prop('drying_rack', fold={'srfw_iron': 'env'})
    def _(p):
        for sx in (-1, 1): p.beam((sx * 1.18, -0.42, 0), (sx * 1.14, 0.06, 1.95), 0.075, 0.075, col='wood_d', bev=0.018); p.beam((sx * 1.18, 0.44, 0), (sx * 1.14, -0.06, 1.95), 0.075, 0.075, col='wood_d', bev=0.018); p.tube([(sx * 1.15, -0.09, 1.76), (sx * 1.15, 0.09, 1.8)], 0.07, 'env', 'rope', seg=5)
        p.tube([(-1.3, 0, 1.84), (0, 0, 1.8), (1.3, 0, 1.84)], 0.045, 'srf_timber', 'wood', seg=6); p.tube([(-1.25, -0.2, 1.12), (1.25, -0.2, 1.14)], 0.032, 'srf_timber', 'wood', seg=5)
        p.sheet([[(-0.98 + 0.86 * k / 4, -0.05 - 0.02 * (k % 2), 1.84) for k in range(5)], [(-1.02 + 0.92 * k / 4, -0.16 - 0.05 * (k % 2), 1.35) for k in range(5)], [(-1.08 + 0.98 * k / 4 , -0.2 - 0.04 * (k % 2), 0.92 - (0.16 if k in (0, 4) else 0.0 if k == 2 else 0.08)) for k in range(5)]], 'srf_hide', '#d8b488', 0.02)
        for k in range(5): x = 0.14 + k * 0.22; c = ('fish', 'red_d', 'fish', 'wood_r', 'fish')[k]; p.rope([(x, 0, 1.8), (x, -0.02, 1.66)], 0.008); p.tube([(x, -0.02, 1.68), (x, -0.03, 1.5), (x, -0.03, 1.26), (x, -0.03, 1.2)], [0.02, 0.07, 0.03, 0.075] if c == 'fish' else [0.03, 0.06, 0.07, 0.03], 'env', c, seg=6, flat=0.5)
        p.lathe([(0.2, 0), (0.26, 0.2), (0.22, 0.2), (0, 0.12)], 9, 'env', 'burlap_d', loc=(0.6, -0.72, 0)); heap(p, 'potato', 0.36, 0.36, (0.6, -0.72, 0.16), h=0.07, base=False); p.fold['srf_hide'] = 'srf_hide'

    # ---------------------------------------------------------------- boats, ice roads, yards
    @prop('rowboat', fold={'srfw_iron': 'env', 'srf_canvas': 'env'})
    def _(p):
        n = 8; sec = []
        for i in range(n + 1):
            t = i / n; y = -1.42 + 2.76 * t; w = 0.5 * math.sin(math.pi * (0.1 + 0.82 * t) ** 0.9) ** 0.6 if t < 0.98 else 0.3; w = max(0.03, w if i else 0.03); z = 0.5 + 0.17 * (2 * t - 1) ** 2
            sec.append([(-w, y, z), (-w * 0.92, y, z * 0.55), (-w * 0.6, y, 0.1), (0, y, 0.02), (w * 0.6, y, 0.1), (w * 0.92, y, z * 0.55), (w, y, z)])
        p.sheet(sec, 'srf_timber', 'wood', 0.045, cols=['blue', 'wood_l', 'wood', 'wood', 'wood_l', 'blue'], under=0.8)
        for s in (0, 6): p.tube([q[s] for q in sec], 0.032, 'srf_timber', 'wood_d', seg=5)
        p.box((0.6, 0.06, 0.42), (0, 1.33, 0.4), 'srf_timber', 'wood_d', bev=0.015)
        for y, w in ((-0.55, 0.78), (0.3, 0.92), (0.95, 0.8)): p.box((w, 0.22, 0.045), (0, y, 0.42), 'srf_timber', 'wood_l', bev=0.012)
        p.tube([(0.75, -0.75, 0.05), (0.35, 0.2, 0.52), (0.18, 0.75, 0.62)], 0.026, 'srf_timber', 'wood_l', seg=5); p.box((0.17, 0.5, 0.03), (0.95, -1.18, 0.03), 'srf_timber', 'wood_l', rz=25, bev=0.01); p.rope([(0, -1.4, 0.62), (0.25, -1.55, 0.05), (0.6, -1.5, 0.02), (0.65, -1.3, 0.02), (0.4, -1.28, 0.02)], 0.02)
        p.lathe([(0.12, 0), (0.17, 0.02), (0.17, 0.26), (0.14, 0.26), (0.14, 0.06)], 8, 'env', 'steel', loc=(0.05, -0.05, 0.1)); heap(p, 'lemon', 0.24, 0.24, (0.05, -0.05, 0.3), h=0.05, base=False); p.tag((-0.47, 0.5, 0.36), rz=-90, k=1.6)

    @prop('net_rack', fold={'srfw_iron': 'env', 'srf_canvas': 'env'})
    def _(p):
        for x in (-1.5, 0, 1.5): p.beam((x, 0, 0), (x * 1.02, 0, 2.05), 0.09, 0.09, col='wood_g', bev=0.02)
        p.tube([(-1.7, 0, 1.96), (0, 0, 1.92), (1.7, 0, 1.96)], 0.045, 'srf_timber', 'wood_g', seg=6)
        X = [(-1.45 + k * 0.29) for k in range(11)]; low = [0.55 + 0.3 * math.sin(k * 1.3) + 0.35 * abs(k - 5) / 5 for k in range(11)]
        def at(k, t): return Vector((X[k] + 0.03 * math.sin(t * 9 + k), -0.07 - 0.2 * math.sin(math.pi * t * 0.8), 1.94 - (1.94 - low[k]) * t))
        rows = 5
        for r in range(rows):                                                   # the net: thin flat strips crossing, not a grey sheet
            for k in range(10):
                a, b = at(k, r / rows), at(k + 1, (r + 1) / rows); c, d = at(k + 1, r / rows), at(k, (r + 1) / rows)
                for u, v in ((a, b), (c, d)): p.add([u + Vector((-0.012, 0, 0)), u + Vector((0.012, 0, 0)), v + Vector((0.012, 0, 0)), v + Vector((-0.012, 0, 0))], [(0, 3, 2, 1)], 'env_ds', '#7a9a8c', 'nowear')
        for k in range(0, 11, 2): q = at(k, 1.0); p.dome(0.07, (q.x, q.y - 0.02, q.z), 'env', 'red' if k % 4 else 'cream', seg=6, rows=1, skirt=0.8)
        p.tube([(-1.1, -0.45, 0.13), (-0.75, -0.42, 0.13)], 0.13, 'env', 'orange', seg=7); p.rope([(0.9 + 0.2 * math.cos(a), -0.42 + 0.15 * math.sin(a), 0.03 + 0.006 * a) for a in [k * 0.8 for k in range(16)]], 0.028); p.tag((1.5, -0.06, 1.35), k=1.5)

    @prop('sled', dirt=0.4, dirt_c='snow_s', dirt_h=0.2, fold={'srfw_iron': 'env', 'srfw_snow': 'env'})
    def _(p):
        for sx in (-1, 1): p.tube([(sx * 0.4, 1.2, 0.05), (sx * 0.4, -0.9, 0.05), (sx * 0.4, -1.2, 0.16), (sx * 0.38, -1.3, 0.42), (sx * 0.3, -1.22, 0.56)], 0.04, 'srf_timber', 'wood_r', seg=6); [p.beam((sx * 0.4, y, 0.05), (sx * 0.36, y, 0.36), 0.06, 0.06, col='wood_d', bev=0.012) for y in (-0.75, 0.05, 0.9)]
        for k in range(4): p.beam((-0.36 + k * 0.24, -1.05, 0.38), (-0.36 + k * 0.24, 1.2, 0.38), 0.21, 0.045, col=p.rnd.choice(('wood', 'wood_l')), bev=0.01)
        p.tube([(-0.36, 1.18, 0.36), (-0.36, 1.2, 1.16), (0, 1.2, 1.24), (0.36, 1.2, 1.16), (0.36, 1.18, 0.36)], 0.03, 'srf_timber', 'wood_r', seg=6)
        crate1(p, (0.0, 0.72, 0.4), 0.56, rz=3, tag='white'); p.sack((-0.14, 0.12, 0.4), 0.56, 0.24, 'burlap'); p.sack((0.17, -0.3, 0.4), 0.48, 0.22, 'canvas'); p.box((0.5, 0.4, 0.3), (-0.05, -0.72, 0.56), 'env', 'blue', rz=5, bev=0.03); p.box((0.52, 0.1, 0.31), (-0.05, -0.72, 0.565), 'env', 'white', rz=5)
        p.snowcap((0.0, 0.72, 0.96), 0.27, 0.09); p.snowcap((-0.05, -0.72, 0.71), 0.2, 0.06); p.rope([(-0.3, -1.25, 0.5), (-0.1, -1.6, 0.18), (0.0, -1.98, 0.03), (0.12, -1.6, 0.16), (0.3, -1.25, 0.5)], 0.018); lantern(p, (0.36, 1.1, 0.88), 0.7)

    @prop('ore_pile')
    def _(p):
        R = p.rnd; i = len(p.p); p.dome(1.45, (0, 0, -0.05), 'env', '#5a5258', h=0.62, seg=12, rows=3, amp=0.16, sy=0.92, skirt=0.1)
        for k in range(17):
            a = k * 2.4; q = 1.3 * math.sqrt((k + 0.5) / 17); z = 0.6 * (1 - (q / 1.45) ** 2); s = R.uniform(0.17, 0.32) * (1.15 - 0.3 * q / 1.3); gold = k % 4 == 1
            p.stone(s * 1.9, s * 1.6, s * 1.5, (math.cos(a) * q, math.sin(a) * q * 0.92, z + s * 0.1), 'env', 'gold' if k % 8 == 1 else 'copper' if gold else R.choice(('#6e6670', '#847a80', '#5c555e')), bev=s * 0.4, rot=(R.uniform(-35, 35), R.uniform(-35, 35), R.uniform(0, 90)), rough=s * 0.14)
        p.beam((0.9, -1.2, 0.05), (0.35, -0.55, 0.88), 0.05, 0.05, 'env', 'wood_l', bev=0.01); p.box((0.26, 0.03, 0.32), (0.94, -1.26, 0.1), 'env', 'steel', rot=(-40, 0, 40), bev=0.0); p.tag((-0.35, -1.25, 0.28), rx=-20, k=2.4, rz=-10)

    @prop('scaffold', fold={'srfw_iron': 'env', 'srf_canvas': 'env', 'env_ds': 'env'})
    def _(p):
        R = p.rnd
        for x in (-0.95, 0.95):
            for y in (-0.6, 0.6): p.tube([(x, y, 0), (x + R.uniform(-0.03, 0.03), y, 3.2 if y > 0 else 2.95)], 0.055, 'srf_timber', 'wood_g', seg=6)
        for z in (1.1, 2.3):
            for y in (-0.6, 0.6): p.tube([(-1.02, y, z), (1.02, y, z)], 0.045, 'srf_timber', 'wood', seg=5)
            for x in (-0.95, 0.95): p.tube([(x, -0.68, z - 0.06), (x, 0.68, z - 0.06)], 0.045, 'srf_timber', 'wood', seg=5); [p.dome(0.08, (x, y, z), 'env', 'rope', seg=5, rows=1, skirt=0.9) for y in (-0.6, 0.6)]
            for k in range(4): p.beam((-1.0, -0.48 + k * 0.32, z + 0.08), (1.0 + (0.3 if k == 1 else 0), -0.48 + k * 0.32, z + 0.08), 0.28, 0.05, col=R.choice(('wood_l', 'wood', 'wood_g')), bev=0.012)
        p.tube([(-0.95, 0.63, 0.1), (0.95, 0.63, 2.2)], 0.04, 'srf_timber', 'wood_g', seg=5)
        for sx in (-1, 1): p.beam((1.22 + sx * 0.18, -0.75, 0), (1.04 + sx * 0.18, -0.6, 2.5), 0.06, 0.06, col='wood_l', bev=0.012)
        for k in range(7): t = 0.1 + k * 0.13; p.tube([(1.22 - 0.18 * t - 0.2, -0.75 + 0.15 * t, 2.5 * t), (1.22 - 0.18 * t + 0.2, -0.75 + 0.15 * t, 2.5 * t)], 0.026, 'srf_timber', 'wood_l', seg=4)
        with p.at((-0.55, 0.1, 1.22), scale=0.8): p.sc('kbucket')
        for x, y in ((0.2, 0.2), (0.45, 0.25), (0.32, 0.22)): p.box((0.22, 0.11, 0.09), (x, y, 2.45 + (0.09 if x == 0.32 else 0)), 'env', 'brick', rz=8, bev=0.012)
        p.sheet([[(-0.9, -0.66, 2.3), (-0.4, -0.7, 2.32), (0.1, -0.66, 2.3)], [(-0.92, -0.7, 1.75), (-0.4, -0.76, 1.7), (0.08, -0.7, 1.78)], [(-0.86, -0.66, 1.3), (-0.4, -0.72, 1.22), (0.02, -0.66, 1.4)]], 'srf_canvas', 'cone', 0.012)

    @prop('drum_fire', dirt=0.3)
    def _(p):
        p.sc('drm'); M = 'srfw_paint_worn'
        for k in range(4): a = tau * (k + 0.5) / 4; p.box((0.09, 0.03, 0.13), (math.sin(a) * 0.268, -math.cos(a) * 0.268, 0.46), 'glow_fire', '#ff8a2a', rz=math.degrees(a))
        for k in range(4): a = k * 1.6; p.beam((math.cos(a) * 0.05, math.sin(a) * 0.05, 0.6), (math.cos(a) * 0.2, math.sin(a) * 0.2, 1.05), 0.06, 0.06, M, 'char', bev=0)
        p.lathe([(0.23, 0.74), (0, 0.8)], 10, 'glow_fire', '#ff8a2a'); p.flame((0, 0, 0.72), 0.6, 0.22, 4); p.box((0.34, 0.24, 0.24), (0.48, 0.05, 0.12), M, 'red_d', rz=12, bev=0.02)

    @prop('dumpster', dirt=0.4)
    def _(p):
        M = 'srfw_paint_worn'; R = p.rnd; p.sc('dmp'); p.box((0.4, 0.02, 0.07), (0, -0.552, 0.77), M, 'green_d', o='tag'); p.box((0.28, 0.02, 0.06), (0, -0.552, 0.66), M, 'green_d', o='tag')
        p.box((0.82, 0.8, 0.05), (0.44, 0, 0.98), M, 'black')
        for x, y, z, s, c, sub in ((0.25, -0.12, 1.08, 0.27, '#3a3a48', 2), (0.68, 0.12, 1.06, 0.24, '#44424e', 2), (1.2, -0.62, 0.22, 0.28, '#3a3a48', 2), (1.32, -0.2, 0.16, 0.2, '#50505c', 1)): p.blob(s, (x, y, z), M, c, (1, 1, 0.85), sub=sub, amp=0.2, flat=-0.22); p.tube([(x, y, z + s * 0.6), (x + 0.02, y, z + s * 1.15)], [0.05, 0.07], M, c, seg=5)
        p.box((0.44, 0.34, 0.03), (0.42, -0.3, 1.2), M, '#c49a68', rot=(30, 10, 20)); p.dome(0.08, (0.95, -0.85, 0.04), M, 'cabb', seg=6, rows=1); p.tube([(1.45, -0.62, 0.05), (1.52, -0.66, 0.05)], 0.05, M, 'steel', seg=6)

    @prop('tire_stack', fold={'srfw_paint_worn': 'srfw_paint_worn'})
    def _(p):
        def tyre(loc, rot=(0, 0, 0), r=0.44):
            with p.at(loc, rot=rot): p.lathe([(r * 0.56, 0.03), (r * 0.62, 0), (r * 0.9, 0.0), (r, 0.04), (r, 0.17), (r * 0.9, 0.21), (r * 0.62, 0.21), (r * 0.56, 0.18), (r * 0.56, 0.03)], 12, 'srfw_paint_worn', 'rubber', ribs=0.0); [p.box((0.03, 0.05, 0.14), (math.sin(tau * k / 12) * r * 1.0, -math.cos(tau * k / 12) * r * 1.0, 0.105), 'srfw_paint_worn', '#2a2a2e', rz=math.degrees(tau * k / 12)) for k in range(12)] if False else None
        for k, (x, y) in enumerate(((-0.3, 0.1), (-0.26, 0.08), (-0.33, 0.12), (-0.28, 0.07), (-0.31, 0.1))): tyre((x, y, k * 0.21), (0, 0, k * 11))
        tyre((0.42, 0.16, 0.0)); tyre((0.28, -0.24, 0.13), (62, 0, 24)); p.lathe([(0.445, 0.45), (0.45, 0.47), (0.45, 0.58), (0.445, 0.6)], 12, 'srfw_paint_worn', 'white', loc=(-0.31, 0.1, 0.02)) if False else None
        with p.at((-0.3, 0.08, 1.05), scale=0.32): p.sc('cne', mats=None)

    @prop('billboard', dirt_h=0.8, fold={'srfw_iron': 'env', 'srf_canvas': 'env', 'env_ds': 'env'})
    def _(p):
        for x in (-1.3, 1.3): p.beam((x, 0, 0), (x, 0, 3.95), 0.16, 0.16, col='wood_d', bev=0.03); p.beam((x, 1.2, 0), (x, 0.05, 2.6), 0.11, 0.11, col='wood_d', bev=0.02)
        for k in range(6): p.box((3.6, 0.06, 0.34), (0, -0.12, 1.95 + k * 0.345), 'srf_timber', p.rnd.choice(('cream', '#e4d6b4', '#f0e2c0')), bev=0.012)
        for z in (1.72, 3.9): p.box((3.76, 0.14, 0.11), (0, -0.12, z), 'srf_timber', 'wood_d', bev=0.02)
        for x in (-1.84, 1.84): p.box((0.11, 0.14, 2.24), (x, -0.12, 2.81), 'srf_timber', 'wood_d', bev=0.02)
        p.box((3.58, 0.02, 0.5), (0, -0.16, 3.5), 'env', 'red', o='nowear')                                             # EVERYTHING MUST GO: the letters went first
        for k in range(8):
            if k not in (3, 6): p.box((0.26, 0.02, 0.3), (-1.42 + k * 0.4, -0.18, 3.5), 'env', 'white', rot=(0, p.rnd.uniform(-5, 5) if k != 4 else 24, 0))
        p.lathe([(0, 0), (0.55, 0), (0.55, 0.02), (0, 0.02)], 10, 'env', 'yellow', loc=(1.05, -0.155, 2.5), rot=(90, 0, 0)); [p.box((w, 0.02, 0.1), (1.05, -0.19, z), 'env', 'red_d', rot=(0, -8, 0)) for z, w in ((2.62, 0.6), (2.4, 0.72))]
        p.dome(0.34, (-0.85, -0.16, 2.25), 'env', 'apple', h=0.06, seg=10, rows=1, rot=(90, 0, 0), skirt=0); p.dome(0.27, (-0.2, -0.16, 2.2), 'env', 'pump', h=0.06, seg=10, rows=1, rot=(90, 0, 0), skirt=0); p.box((0.08, 0.02, 0.18), (-0.82, -0.18, 2.62), 'env', 'green_d', rot=(0, 20, 0))
        p.sheet([[(0.2, -0.17, 2.42), (0.52, -0.2, 2.4)], [(0.1, -0.36, 2.05), (0.5, -0.42, 2.0)]], 'srf_canvas', 'cream', 0.01)
        for x in (-1.1, 0, 1.1): p.tube([(x, -0.12, 3.95), (x, -0.42, 4.05), (x, -0.46, 3.98)], 0.022, 'env', 'iron', seg=4); p.lathe([(0.1, -0.06), (0.03, 0.04), (0, 0.05)], 7, 'env', 'iron', loc=(x, -0.47, 3.98)); p.lathe([(0, -0.045), (0.085, -0.05)], 7, 'glow_red', '#ff6a50', loc=(x, -0.47, 3.98))
