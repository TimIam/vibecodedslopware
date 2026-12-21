"""Town, road and camp props (see props.py): crates and barrels, lamps, fences, stalls, the well, the cart, the camp, the windmill."""
import math
from propkit import mix, shade, tau
from mathutils import Vector

PRODUCE = {   # what lies in a bin: (colour, radius, height, squash)
    'apple': ('apple', 0.062, 0.062), 'apple_g': ('apple_g', 0.062, 0.062), 'lemon': ('lemon', 0.052, 0.05), 'plum': ('plum', 0.048, 0.048), 'cabb': ('cabb', 0.115, 0.1),
    'potato': ('potato', 0.066, 0.05), 'pump': ('pump', 0.14, 0.1), 'beet': ('beet', 0.066, 0.066), 'bun': ('bread', 0.085, 0.06), 'orange': ('orange', 0.066, 0.066), 'egg': ('cream', 0.045, 0.055)}


def heap(p, kind, w, d, loc=(0, 0, 0), h=0.12, fill=0.95, seg=5, rows=1, up=1.0, base=True):
    """A mound of fruit filling w x d: the ones on top are drawn, the ones below are a dark bed."""
    c, r, rh = PRODUCE[kind]; x0, y0, z0 = loc
    if base: p.dome(0.5, (x0, y0, z0), 'env', shade(c, 0.45), h=h * 0.8, seg=8, rows=2, sx=w * 1.02, sy=d * 1.02, skirt=0)
    st = r * 1.72; nx, ny = max(1, int(w / st)), max(1, int(d / st))
    for i in range(nx):
        for j in range(ny):
            u, v = (i + 0.5 + (j % 2) * 0.3 - 0.15) / nx * 2 - 1, (j + 0.5) / ny * 2 - 1
            q = 1 - 0.9 * max(abs(u), abs(v)) ** 2.4
            if p.rnd.random() > fill: continue
            x, y = x0 + u * (w / 2 - r * 0.4), y0 + v * (d / 2 - r * 0.4); z = z0 + h * q * up + p.rnd.uniform(-0.012, 0.012)
            k = p.rnd.uniform(0.9, 1.12); col = mix(shade(c, p.rnd.uniform(0.82, 1.16)), '#f0c040', p.rnd.uniform(0, 0.22) if kind in ('apple', 'pump', 'orange') else 0)
            p.dome(r * k, (x, y, z), 'env', col, h=rh * k, seg=seg, rows=rows, skirt=0.5, o='nowear.nodirt')


def binful(p, kind, loc, rz=0.0, s=0.6, tilt=0.0, h=0.16, col=None, tag=True, fill=0.95):
    """An open crate (kbin) heaped with one kind of goods, its price on the front."""
    with p.at(loc, rz=rz, rot=(tilt, 0, 0)):
        with p.at(scale=s): p.sc('kbin', cols=col)
        heap(p, kind, 0.86 * s, 0.58 * s, (0, 0, 0.33 * s), h=h * s * 1.7, fill=fill)
        if tag: p.tag((s * 0.22, -0.385 * s, 0.24 * s), rx=-4, k=0.85)


def lantern(p, loc, s=1.0, glow='glow_warm', metal=None):
    with p.at(loc, scale=s):
        p.sc('klamp', mats={'glow_warm': glow, **({'srfw_iron': 'srfw_' + metal} if metal else {})}, cols={'iron': metal, 'iron_d': metal + '_d'} if metal else None)


def crate1(p, loc, s=0.72, rz=0.0, cols=None, tag=None, skip=()):
    with p.at(loc, rz=rz):
        with p.at(scale=s): p.sc('kcrate', cols=cols, skip=skip)
        if tag: p.tag((s * 0.14, -s * 0.5 - 0.012, s * 0.62), rz=0, k=1.35, col=tag)


def register(prop, kit):
    WOODY = dict(fold={'srf_planks': 'srf_timber'})

    @prop('crate', **WOODY)
    def _(p):
        crate1(p, (0, 0, 0), tag='white')

    @prop('crates', **WOODY)
    def _(p):
        crate1(p, (-0.42, -0.05, 0), 0.74, rz=-4, tag='white')
        crate1(p, (0.45, 0.02, 0), 0.66, rz=9, cols={'wood_l': 'wood', 'wood_d': 'wood_dd'})
        crate1(p, (-0.28, 0.02, 0.715), 0.6, rz=21, cols={'wood': 'wood_g', 'wood_l': 'wood_p'}, skip=())
        binful(p, 'apple', (0.36, -0.68, 0), rz=-8, s=0.62)
        p.sack((0.47, 0.05, 0.62), h=0.44, r=0.22, rz=30, lying=False, lean=6)

    @prop('barrel', **WOODY)
    def _(p):
        p.sc('kbarrel')

    @prop('barrels', **WOODY)
    def _(p):
        with p.at((-0.37, 0.1, 0), rz=20): p.sc('kbarrel', cols={'wood': 'wood_r'})
        with p.at((0.36, 0.16, 0), rz=100, scale=0.98): p.sc('kbarrel')
        with p.at((0.02, -0.62, 0.35), rz=8, rot=(0, 90, 0)):            # one on its side, tapped, dripping into a bucket
            with p.at((0, 0, -0.45)): p.sc('kbarrel', cols={'wood': 'wood_g'})
        with p.at((0.36, 0.16, 0.9), scale=0.9): p.sc('kbucket')
        heap(p, 'plum', 0.22, 0.22, (0.36, 0.16, 1.1), h=0.06)
        for x in (-0.2, 0.24): p.box((0.12, 0.5, 0.12), (x, -0.62, 0.06), 'srf_timber', 'wood_dd', bev=0.02)

    @prop('sacks')
    def _(p):
        p.sack((-0.22, 0.03, 0), 0.72, 0.3, 'burlap', rz=15, tag='white')
        p.sack((0.27, 0.06, 0), 0.6, 0.27, 'burlap_d', rz=70)
        p.sack((0.02, -0.12, 0.0), 0.42, 0.24, 'canvas', rz=0, open_top='straw_l')
        p.sack((0.05, 0.09, 0.6), 0.5, 0.21, 'burlap', rz=-25, lean=8)

    @prop('fence')
    def _(p):
        for x in (-1.0, 0.0, 1.0):
            h = 1.02 + p.rnd.uniform(-0.05, 0.03); t = p.rnd.uniform(-0.025, 0.025)
            p.beam((x, 0, -0.02), (x + t, t, h), 0.125, 0.115, 'srf_timber', p.rnd.choice(('wood_g', 'wood_d')), bev=0.028, taper=0.88)
        for z, y, c in ((0.4, -0.055, 'wood'), (0.78, -0.06, 'wood_l')):                      # split rails: they bow and overlap at the posts
            for x0, x1 in ((-1.06, 0.07), (-0.07, 1.06)):
                p.beam((x0, y, z + p.rnd.uniform(-0.05, 0.05)), (x1, y, z + p.rnd.uniform(-0.05, 0.05)), 0.055, 0.115, 'srf_timber', c, bev=0.022, bow=p.rnd.uniform(-0.03, 0.03), taper=0.9)
        p.tuft((-0.97, -0.05, 0), 3, 0.24, 'leaf_l'); p.tuft((0.06, 0.04, 0), 3, 0.2, 'leaf')
        p.fold = {'env_ds': 'srf_timber'} if False else {}

    @prop('fence_stone')
    def _(p):
        R = p.rnd
        for r, (h, d) in enumerate(((0.25, 0.54), (0.22, 0.46), (0.19, 0.38))):
            z = (0, 0.24, 0.45)[r]; x = -1.0
            while x < 0.98:
                w = min(R.uniform(0.3, 0.5), 1.0 - x)
                if 1.0 - x - w < 0.16: w = 1.0 - x
                p.stone(w - 0.012, d * R.uniform(0.92, 1.04), h, (x + w / 2, R.uniform(-0.015, 0.015), z + h / 2), 'srfw_stone_rubble', R.choice(('stone', 'stone_w', 'stone_l', 'stone_c')), bev=0.045, rough=0.02); x += w
        x = -0.99
        while x < 0.95:                                                                         # the coping: slabs on edge
            w = min(R.uniform(0.17, 0.27), 0.99 - x); p.stone(w - 0.01, 0.44, 0.17, (x + w / 2, 0, 0.7), 'srfw_stone_rubble', R.choice(('stone_l', 'stone', 'stone_w')), bev=0.035, rot=(0, R.uniform(-9, 9), 0), rough=0.015); x += w
        p.moss((-0.5, -0.1, 0.74), 0.2, 0.05); p.moss((0.62, 0.12, 0.62), 0.17, 0.08); p.moss((0.2, -0.26, 0.05), 0.2, 0.1, sx=1.6, sy=0.5)

    @prop('fence_chain')
    def _(p):
        for x in (-1.75, 0.0, 1.75):
            p.tube([(x, 0, 0), (x, 0, 1.92), (x, -0.16, 2.14)], 0.035, 'srfw_iron', 'iron_l', seg=6)
            p.box((0.2, 0.2, 0.1), (x, 0, 0.05), 'env', 'stone', bev=0.03, taper=0.85)
        for z in (0.12, 1.02, 1.88): p.tube([(-1.78, 0.0, z), (0, 0.0, z - 0.02), (1.78, 0.0, z)], 0.02, 'srfw_iron', 'iron_l', seg=4)
        n = 10                                                                                  # the mesh: flat diagonals, thick enough to read at play height
        for k in range(-5, n + 1):
            for sg in (1, -1):
                x0 = -1.75 + 3.5 * k / n; pts = []
                a, b = x0, x0 + 1.76
                za, zb = 0.12, 1.88
                if a < -1.75: za += (-1.75 - a); a = -1.75
                if b > 1.75: zb -= (b - 1.75); b = 1.75
                if zb - za < 0.1: continue
                q = 0.011
                P = [(a * sg, 0.004 * sg, za), (b * sg, 0.004 * sg, zb)]
                p.add([(P[0][0] - q, P[0][1], P[0][2]), (P[0][0] + q, P[0][1], P[0][2]), (P[1][0] + q, P[1][1], P[1][2]), (P[1][0] - q, P[1][1], P[1][2])], [(0, 1, 2, 3), (3, 2, 1, 0)], 'srfw_iron', 'steel', 'nowear.nodirt')
        for y in (-0.16, -0.08): p.tube([(-1.8, y, 2.14 - (0.16 + y) * 1.2), (-0.9, y, 2.1 - (0.16 + y) * 1.2), (0, y, 2.14 - (0.16 + y) * 1.2), (0.9, y, 2.1 - (0.16 + y) * 1.2), (1.8, y, 2.14 - (0.16 + y) * 1.2)], 0.012, 'srfw_iron', 'rust', seg=3)
        p.tag((-0.72, -0.03, 1.28), k=2.2, col='yellow', bar='ink')                             # a notice, long out of date
        p.add([(0.55, -0.03, 0.2), (0.85, -0.05, 0.16), (0.9, -0.04, 0.5), (0.62, -0.03, 0.54)], [(0, 1, 2, 3), (3, 2, 1, 0)], 'env', 'cream')

    @prop('lamp_post', **WOODY)
    def _(p):
        for a in range(4):
            with p.at(rz=a * 90): p.beam((0.2, 0, 0.05), (0.05, 0, 0.44), 0.075, 0.09, col='wood_dd', bev=0.02)
        p.box((0.3, 0.3, 0.14), (0, 0, 0.07), 'srfw_stone_block', 'stone', bev=0.035, taper=0.9)
        p.beam((0, 0, 0.05), (0.02, 0, 3.02), 0.145, 0.145, col='wood_d', bev=0.035, taper=0.82)
        p.beam((-0.13, 0, 2.77), (0.68, 0, 2.86), 0.085, 0.1, col='wood', bev=0.025)
        p.beam((0.05, 0, 2.33), (0.42, 0, 2.79), 0.065, 0.07, col='wood_d', bev=0.018)
        p.lathe([(0.12, 2.98), (0.13, 3.02), (0, 3.12)], 4, 'srfw_iron', 'iron', phase=0.5)
        for z in (0.5, 2.6): p.box((0.18, 0.18, 0.06), (0.004, 0, z), 'srfw_iron', 'iron', bev=0.012)
        lantern(p, (0.53, 0, 2.79), 1.25)
        p.box((0.36, 0.035, 0.24), (0.01, -0.1, 1.62), 'srf_timber', 'wood_p', rot=(0, -5, 0), bev=0.012); p.tag((0.0, -0.125, 1.63), rz=0, k=1.2)

    @prop('tent')
    def _(p):
        # a ridge tent of heavy canvas: sagging ridge, flaps tied back, a patch, pegs and guys
        X, Y, Z = 1.12, 1.5, 1.92; N = 7
        def roof(sx):
            g = []
            for i in range(N):
                t = i / (N - 1); y = -Y + 2 * Y * t; sag = 0.16 * math.sin(math.pi * t); row = []
                for k in range(5):
                    u = k / 4; bel = 0.13 * math.sin(math.pi * u) * (0.6 + 0.4 * math.sin(math.pi * t)); flare = 0.1 * max(0, u - 0.75) * 4
                    row.append((sx * (X * u + flare), y, (Z - sag) * (1 - u) + 0.05 - bel * 0.9 + 0.035 * math.sin(t * 21 + k)))
                g.append(row[::sx])
            return g
        for sx in (-1, 1):
            p.sheet(roof(sx), 'srf_canvas', 'canvas', 0.03)
        p.sheet([[(sx * 0.17, y, Z - 0.16 * math.sin(math.pi * (y + Y) / 2 / Y) + (0.07 if sx == 0 else -0.14)) for sx in (-1, 0, 1)] for y in (-1.56, -0.75, 0, 0.75, 1.56)], 'srf_canvas', 'red', 0.02)
        with p.at(rz=0):                                                                         # back wall and the two front flaps, one folded open
            p.add([(-1.1, 1.42, 0.02), (1.1, 1.42, 0.02), (0.02, 1.44, 1.8), (0, 1.36, 0.9)], [(0, 3, 2), (3, 1, 2), (0, 1, 3)], 'srf_canvas', 'canvas_d', 'cloth')
            p.add([(-1.1, 1.42, 0.02), (1.1, 1.42, 0.02), (0.02, 1.44, 1.8)], [(0, 2, 1)], 'srf_canvas', 'wood_dd', 'cloth')
        p.sheet([[(0.0, -1.36, 1.74), (0.5, -1.36, 0.9), (1.08, -1.36, 0.05)], [(-0.02, -1.38, 1.2), (0.3, -1.44, 0.62), (0.62, -1.4, 0.03)], [(-0.02, -1.39, 0.9), (0.1, -1.4, 0.45), (0.22, -1.36, 0.02)]], 'srf_canvas', 'canvas', 0.02)
        p.sheet([[(-1.08, -1.36, 0.05), (-0.5, -1.36, 0.9), (0.0, -1.36, 1.74)], [(-1.0, -1.5, 0.08), (-0.62, -1.52, 0.72), (-0.1, -1.44, 1.55)], [(-0.86, -1.58, 0.05), (-0.74, -1.62, 0.62), (-0.3, -1.5, 1.3)]], 'srf_canvas', 'canvas_d', 0.02)
        for y in (-1.52, 1.5):
            p.beam((-0.05, y, 0), (0.0, y, 2.1), 0.075, 0.075, col='wood_d', bev=0.02)
        p.beam((0, -1.62, 2.0), (0, 1.6, 2.0), 0.06, 0.06, col='wood', bev=0.015)
        for sx in (-1, 1):
            for y in (-1.45, 0.05, 1.45):
                p.rope([(sx * 1.16, y, 0.16), (sx * 1.3, y * 1.03, 0.03)], 0.014); p.beam((sx * 1.3, y * 1.03, -0.02), (sx * 1.34, y * 1.03, 0.14), 0.045, 0.045, col='wood_dd', bev=0.01)
        p.sheet([[(0.5, -0.2, 1.045), (0.86, -0.18, 0.43)], [(0.52, 0.32, 1.05), (0.84, 0.3, 0.46)]], 'srf_canvas', 'blue', 0.0)
        p.shift(len(p.p) - 2, __import__('mathutils').Matrix.Translation((0.05, 0, 0.0)))
        p.tube([(-0.35, -1.3, 0.09), (0.45, -1.32, 0.09)], 0.1, 'srf_canvas', 'green', seg=7)     # the bedroll in the doorway

    @prop('campfire', dirt=0.0)
    def _(p):
        R = p.rnd
        p.dome(0.56, (0, 0, 0), 'env', '#2a2522', h=0.05, seg=10, rows=2, skirt=0)
        for k in range(9):
            a = tau * k / 9 + R.uniform(-0.1, 0.1); r = 0.51
            p.stone(0.26, 0.2, 0.2 * R.uniform(0.8, 1.2), (math.cos(a) * r, math.sin(a) * r, 0.08), 'srfw_stone_rubble', R.choice(('stone', 'stone_d', 'stone_w')), bev=0.06, rz=math.degrees(a) + 90 + R.uniform(-15, 15), rough=0.03)
        for k in range(5):
            a = tau * k / 5 + 0.3; c, s = math.cos(a), math.sin(a)
            p.tube([(c * 0.4, s * 0.4, 0.05), (c * 0.03, s * 0.03, 0.42)], [0.065, 0.05], 'srf_timber', R.choice(('char', 'wood_dd', 'char')), seg=6)
            p.dome(0.06, (c * 0.2, s * 0.2, 0.05), 'glow_red', '#ff4a20', seg=5, rows=1, h=0.05, skirt=0)
        p.flame((0, 0, 0.1), 0.66, 0.26, 5)
        p.fold = {'glow_red': 'glow_fire'}
