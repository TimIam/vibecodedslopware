"""Town, road and camp props (see props.py): crates and barrels, lamps, fences, stalls, the well, the cart, the camp, the windmill."""
import math
from propkit import mix, shade, tau
from mathutils import Vector

E_awning = []          # the striped awning, for the other modules

PRODUCE = {   # what lies in a bin: (colour, radius, height, squash)
    'apple': ('apple', 0.062, 0.062), 'apple_g': ('apple_g', 0.062, 0.062), 'lemon': ('lemon', 0.052, 0.05), 'plum': ('plum', 0.048, 0.048), 'cabb': ('cabb', 0.115, 0.1),
    'potato': ('potato', 0.066, 0.05), 'pump': ('pump', 0.14, 0.1), 'beet': ('beet', 0.066, 0.066), 'bun': ('bread', 0.085, 0.06), 'orange': ('orange', 0.066, 0.066), 'egg': ('cream', 0.045, 0.055)}


def heap(p, kind, w, d, loc=(0, 0, 0), h=0.12, fill=0.95, seg=6, rows=2, up=1.0, base=True):
    """A mound of fruit filling w x d: the ones on top are drawn, the ones below are a dark bed."""
    c, r, rh = PRODUCE[kind]; x0, y0, z0 = loc; r *= 1.16; rh *= 1.16
    if base: p.dome(0.5, (x0, y0, z0), 'env', shade(c, 0.45), h=h * 0.8, seg=8, rows=1, sx=w * 1.02, sy=d * 1.02, skirt=0)
    st = r * 1.72; nx, ny = max(1, int(w / st)), max(1, int(d / st))
    for i in range(nx):
        for j in range(ny):
            u, v = (i + 0.5 + (j % 2) * 0.3 - 0.15) / nx * 2 - 1, (j + 0.5) / ny * 2 - 1
            q = 1 - 0.9 * max(abs(u), abs(v)) ** 2.4
            if p.rnd.random() > fill: continue
            x, y = x0 + u * (w / 2 - r * 0.4), y0 + v * (d / 2 - r * 0.4); z = z0 + h * q * up + p.rnd.uniform(-0.012, 0.012)
            k = p.rnd.uniform(0.9, 1.12); col = mix(shade(c, p.rnd.uniform(0.82, 1.16)), '#f0c040', p.rnd.uniform(0, 0.22) if kind in ('apple', 'pump', 'orange') else 0)
            p.dome(r * k, (x, y, z), 'env', col, h=rh * k, seg=seg, rows=rows, skirt=0.25, o='nowear.nodirt')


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
            h = 1.06 + (0.1 if x == 0 else -0.02); t = 0.04 if x == 0 else p.rnd.uniform(-0.03, 0.0)
            p.beam((x, 0, -0.02), (x + t, t, h), 0.19, 0.17, 'srf_timber', 'wood_d' if x else 'wood_g', bev=0.045, taper=0.86); p.box((0.13, 0.12, 0.02), (x + t, t, h + 0.004), 'srf_timber', 'wood_p', o='nowear')
        for z, y, c in ((0.4, -0.085, 'wood'), (0.8, -0.09, 'wood_l')):                      # split rails: they bow and overlap at the posts
            for x0, x1 in ((-1.06, 0.07), (-0.07, 1.06)):
                p.beam((x0, y, z + p.rnd.uniform(-0.05, 0.05)), (x1, y, z + p.rnd.uniform(-0.05, 0.05)), 0.085, 0.17, 'srf_timber', c if x0 < -0.5 else 'wood_g', bev=0.034, bow=p.rnd.uniform(-0.04, 0.04), taper=0.88)
        p.moss((0.03, 0.02, 1.15), 0.11, 0.04, n=1) ; p.rope([(-0.97, -0.17, 0.72), (-0.89, -0.05, 0.74), (-0.97, 0.12, 0.76), (-1.0, -0.02, 0.9), (-0.92, -0.17, 0.84)], 0.018); p.fold['srfw_moss'] = 'env'; p.tag((0.42, -0.145, 0.77), k=1.0)

    @prop('fence_stone')
    def _(p):
        R = p.rnd
        for r, (h, d) in enumerate(((0.25, 0.54), (0.22, 0.46), (0.19, 0.38))):
            z = (0, 0.24, 0.45)[r]; x = -1.0
            while x < 0.98:
                w = min(R.uniform(0.3, 0.5), 1.0 - x)
                if 1.0 - x - w < 0.16: w = 1.0 - x
                p.stone(w - 0.012, d * R.uniform(0.92, 1.04), h, (x + w / 2, R.uniform(-0.015, 0.015), z + h / 2), 'srf_stone_smooth', R.choice(('stone', 'stone_w', 'stone_l', 'stone_c')), bev=0.045, rough=0.02); x += w
        x = -0.99
        while x < 0.95:                                                                         # the coping: slabs on edge
            w = min(R.uniform(0.17, 0.27), 0.99 - x); p.stone(w - 0.01, 0.44, 0.17, (x + w / 2, 0, 0.7), 'srf_stone_smooth', R.choice(('stone_l', 'stone', 'stone_w')), bev=0.035, rot=(0, R.uniform(-9, 9), 0), rough=0.015); x += w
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
        p.box((0.3, 0.3, 0.14), (0, 0, 0.07), 'srf_stone_smooth', 'stone', bev=0.035, taper=0.9)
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
        for sx, y0, y1, u0, u1, c in ((-1, -1.05, -0.45, 0.42, 0.72, 'blue'), (1, 0.35, 1.0, 0.3, 0.62, 'yellow'), (-1, 0.55, 0.9, 0.62, 0.82, 'hide'), (1, -1.1, -0.7, 0.6, 0.85, 'teal')):
            f = lambda y, u, sx=sx: (sx * (X * u + 0.4 * max(0, u - 0.75)) + sx * 0.035, y, (Z - 0.16 * math.sin(math.pi * (y + Y) / 2 / Y)) * (1 - u) + 0.1 - 0.117 * math.sin(math.pi * u) * (0.6 + 0.4 * math.sin(math.pi * (y + Y) / 2 / Y)))
            g = [[f(y0, u0), f(y0 + 0.04, u1)], [f((y0 + y1) / 2, u0 - 0.02), f((y0 + y1) / 2, u1 + 0.02)], [f(y1, u0 + 0.02), f(y1 - 0.03, u1)]]; p.sheet([r[::sx] for r in g], 'srf_canvas', c, 0.012)
        for sx in (-1, 1): p.sheet([[f2 for f2 in ((sx * (X * u + 0.4 * max(0, u - 0.75)) + sx * 0.03, -Y + 2 * Y * i / 6, (Z - 0.16 * math.sin(math.pi * i / 6)) * (1 - u) + 0.075 - 0.117 * math.sin(math.pi * u) * (0.6 + 0.4 * math.sin(math.pi * i / 6))) for u in (0.88, 1.0))][::sx] for i in range(7)], 'srf_canvas', 'red_d', 0.012)
        p.sheet([[(sx * 0.17, y, Z - 0.16 * math.sin(math.pi * (y + Y) / 2 / Y) + (0.07 if sx == 0 else -0.14)) for sx in (-1, 0, 1)] for y in (-1.56, -0.75, 0, 0.75, 1.56)], 'srf_canvas', 'red', 0.02)
        with p.at(rz=0):                                                                         # back wall and the two front flaps, one folded open
            p.add([(-1.1, 1.42, 0.02), (1.1, 1.42, 0.02), (0.02, 1.44, 1.8), (0, 1.36, 0.9)], [(0, 3, 2), (3, 1, 2), (0, 1, 3)], 'srf_canvas', 'canvas_d', 'cloth')
            p.add([(-1.1, 1.47, 0.02), (1.1, 1.47, 0.02), (0.02, 1.48, 1.8)], [(0, 2, 1)], 'srf_canvas', 'wood_dd', 'cloth')
        p.sheet([[(0.0, -1.36, 1.74), (0.5, -1.36, 0.9), (1.08, -1.36, 0.05)], [(-0.02, -1.38, 1.2), (0.3, -1.44, 0.62), (0.62, -1.4, 0.03)], [(-0.02, -1.39, 0.9), (0.1, -1.4, 0.45), (0.22, -1.36, 0.02)]], 'srf_canvas', 'canvas', 0.02)
        p.sheet([[(-1.08, -1.36, 0.05), (-0.5, -1.36, 0.9), (0.0, -1.36, 1.74)], [(-1.0, -1.5, 0.08), (-0.62, -1.52, 0.72), (-0.1, -1.44, 1.55)], [(-0.86, -1.58, 0.05), (-0.74, -1.62, 0.62), (-0.3, -1.5, 1.3)]], 'srf_canvas', 'canvas_d', 0.02)
        for y in (-1.52, 1.5):
            p.beam((-0.05, y, 0), (0.0, y, 2.1), 0.075, 0.075, col='wood_d', bev=0.02)
        p.beam((0, -1.62, 2.0), (0, 1.6, 2.0), 0.06, 0.06, col='wood', bev=0.015)
        for sx in (-1, 1):
            for y in (-1.45, 0.05, 1.45):
                p.rope([(sx * 1.16, y, 0.16), (sx * 1.3, y * 1.03, 0.03)], 0.014); p.beam((sx * 1.3, y * 1.03, -0.02), (sx * 1.34, y * 1.03, 0.14), 0.045, 0.045, col='wood_dd', bev=0.01)
        with p.at((0.68, 0.35, 0.8), rot=(0, 60, 14)): p.box((0.34, 0.3, 0.02), (0, 0, 0.0), 'srf_canvas', 'burlap_d')     # a patch
        p.tube([(-0.35, -1.3, 0.09), (0.45, -1.32, 0.09)], 0.1, 'srf_canvas', 'green', seg=7)     # the bedroll in the doorway

    @prop('campfire', dirt=0.0)
    def _(p):
        R = p.rnd
        p.dome(0.56, (0, 0, 0), 'env', '#2a2522', h=0.05, seg=10, rows=2, skirt=0)
        for k in range(9):
            a = tau * k / 9 + R.uniform(-0.1, 0.1); r = 0.51
            p.stone(0.26, 0.2, 0.2 * R.uniform(0.8, 1.2), (math.cos(a) * r, math.sin(a) * r, 0.08), 'srf_stone_smooth', R.choice(('stone', 'stone_d', 'stone_w')), bev=0.06, rz=math.degrees(a) + 90 + R.uniform(-15, 15), rough=0.03)
        for k in range(5):
            a = tau * k / 5 + 0.3; c, s = math.cos(a), math.sin(a)
            p.tube([(c * 0.4, s * 0.4, 0.05), (c * 0.03, s * 0.03, 0.42)], [0.065, 0.05], 'srf_timber', R.choice(('char', 'wood_dd', 'char')), seg=6)
            p.dome(0.06, (c * 0.2, s * 0.2, 0.05), 'glow_red', '#ff4a20', seg=5, rows=1, h=0.05, skirt=0)
        p.flame((0, 0, 0.1), 0.66, 0.26, 5)
        p.fold = {'glow_red': 'glow_fire'}

    @prop('lamp_post_fae', fold={'srfw_iron': 'env'})
    def _(p):
        # driftwood curling over, a shell shade, a drop of sea light
        p.tube([(0, 0, 0), (0.05, 0.02, 0.6), (-0.05, 0, 1.3), (0.0, 0, 2.0), (0.14, 0, 2.55), (0.38, 0, 2.76), (0.56, 0, 2.68)], [0.13, 0.095, 0.085, 0.075, 0.062, 0.05, 0.028], 'srf_timber', '#cfc4b0', seg=7)
        p.tube([(-0.04, 0, 1.2), (-0.12, 0, 1.55), (-0.1, 0.02, 1.82)], [0.045, 0.034, 0], 'srf_timber', '#cfc4b0', seg=5, caps=False)
        for z in (0.55, 0.63, 0.71): p.lathe([(0.115, z - 0.03), (0.122, z), (0.1, z + 0.03)], 7, 'env', 'teal', loc=(0.04, 0.01, 0))
        p.lathe([(0.255, 2.44), (0.2, 2.56), (0.1, 2.68), (0.0, 2.73)], 10, 'env', 'shell', loc=(0.56, 0, 0), ribs=0.1)
        p.lathe([(0.24, 2.44), (0.1, 2.62), (0, 2.66)][::-1], 10, 'env', 'pearl', loc=(0.56, 0, 0), ribs=0.1)
        p.lathe([(0, 2.1), (0.11, 2.2), (0.145, 2.33), (0.09, 2.48), (0, 2.53)], 7, 'glow_cyan', 'cream', loc=(0.56, 0, 0))
        for k in range(3):
            a = tau * k / 3; p.dome(0.09, (math.cos(a) * 0.14, math.sin(a) * 0.14, 0.02), 'env', p.rnd.choice(('shell', 'pearl', 'sand')), h=0.09, seg=6, rows=1)
        p.rope([(0.66, 0, 2.45), (0.68, 0, 2.2), (0.66, 0.0, 2.02)], 0.01, 'teal'); p.dome(0.035, (0.66, 0, 1.99), 'env', 'shell', seg=5, rows=1)

    @prop('lamp_post_shadow')
    def _(p):
        # the vanishing quarter: iron that leans in to look at you, a violet flame in a cage
        I = 'srfw_iron'
        p.box((0.32, 0.32, 0.18), (0, 0, 0.09), I, 'shadow', bev=0.04, taper=0.8)
        p.tube([(0, 0, 0.1), (0.03, 0, 1.0), (-0.02, 0, 2.0), (0.04, 0, 2.7), (0.2, 0, 3.08), (0.42, 0, 3.12), (0.53, 0, 2.96)], [0.075, 0.06, 0.055, 0.05, 0.045, 0.036, 0.024], I, 'shadow', seg=6)
        p.tube([(0.02, 0, 2.5), (0.22, 0, 2.56), (0.3, 0, 2.76), (0.18, 0, 2.86), (0.13, 0, 2.74)], [0.03, 0.03, 0.026, 0.02, 0], I, 'shadow', seg=5, caps=False)
        for z in (0.55, 1.6): p.lathe([(0.075, z - 0.05), (0.1, z), (0.075, z + 0.05)], 6, I, 'shadow_l')
        with p.at((0.53, 0, 2.95), scale=1.2): p.sc('klamp', mats={'glow_warm': 'glow_violet'}, cols={'iron': 'shadow_l', 'iron_d': 'shadow'})
        for k in range(3):
            a = tau * k / 3 + 0.6; p.tube([(math.cos(a) * 0.1, math.sin(a) * 0.1, 0.16), (math.cos(a) * 0.26, math.sin(a) * 0.26, 0.05), (math.cos(a) * 0.36, math.sin(a) * 0.36, 0.0)], [0.035, 0.03, 0], I, 'shadow', seg=4, caps=False)

    @prop('lamp_lot')
    def _(p):
        p.sc('lot')

    @prop('signpost', fold={'srfw_iron': 'env', 'srf_stone_smooth': 'env'})
    def _(p):
        p.sc('sgn'); lantern(p, (0.36, -0.02, 2.05), 0.95)
        p.tube([(0.05, 0, 2.5), (0.25, -0.01, 2.56), (0.36, -0.02, 2.44), (0.36, -0.02, 2.05)], 0.018, 'env', 'iron', seg=4)
        for k in range(6):
            a = tau * k / 6; p.stone(0.2, 0.17, 0.17, (math.cos(a) * 0.15, math.sin(a) * 0.15, 0.06), 'env', p.rnd.choice(('stone', 'stone_w', 'stone_l')), bev=0.05, rz=math.degrees(a), rough=0.02)
        p.box((0.42, 0.02, 0.05), (0.42, -0.02, 2.31), 'env', 'ink', rot=(0, -3, 14)); p.box((0.3, 0.02, 0.05), (-0.36, -0.12, 1.84), 'env', 'ink', rot=(0, 4, 16))
        p.tag((-0.02, -0.08, 1.32), k=1.25); p.tuft((0.16, 0.1, 0), 3, 0.22)

    def cart_goods(p):
        heap(p, 'pump', 1.0, 0.75, (0, 0.5, 0.98), h=0.2, seg=7)
        heap(p, 'cabb', 1.0, 0.55, (0.0, -0.2, 0.98), h=0.14, seg=6)
        p.sack((-0.33, -0.72, 0.84), 0.5, 0.22, 'burlap', rz=10, tag='white'); p.sack((0.2, -0.72, 0.84), 0.42, 0.2, 'canvas', open_top='straw_l')

    @prop('cart')
    def _(p):
        for k in range(5): p.beam((-0.5 + k * 0.25, -0.98, 0.76), (-0.5 + k * 0.25, 1.0, 0.76), 0.235, 0.06, col=p.rnd.choice(('wood', 'wood_l')), bev=0.012)
        for sx in (-1, 1):
            for z, c in ((0.92, 'wood_l'), (1.08, 'wood')): p.beam((sx * 0.64, -0.99, z), (sx * 0.68, 1.02, z), 0.05, 0.13, col=c, bev=0.015)
            for y in (-0.9, 0.05, 0.92): p.beam((sx * 0.68, y, 0.68), (sx * 0.72, y, 1.2), 0.07, 0.07, col='wood_d', bev=0.015)
            p.beam((sx * 0.5, 0.9, 0.7), (sx * 0.42, -2.2, 0.62), 0.085, 0.1, col='wood_d', bev=0.02, bow=0.05)
            with p.at((sx * 0.77, 0.15, 0.51), rot=(0, 90, 0)): p.sc('kwheel', mats={'srfw_iron': 'env'})
        p.beam((-0.78, 0.15, 0.51), (0.78, 0.15, 0.51), 0.09, 0.09, col='wood_dd')
        p.beam((-0.46, -2.05, 0.63), (0.46, -2.05, 0.63), 0.07, 0.07, col='wood')
        p.beam((-0.62, 1.02, 0.98), (0.62, 1.02, 0.98), 0.05, 0.3, col='wood_l', bev=0.015); p.tag((0.2, 1.06, 0.98), rz=180, k=1.5)
        cart_goods(p)

    def awning(p, c1, c2, z0=2.02, zr=2.66, z1=2.36, X=1.5, y0=-0.92, yr=0.12, y1=1.0, n=8, mat='srf_canvas'):
        """Striped canvas over a ridge: it sags between the stripes, and hangs in scallops at the front and back."""
        cols = [c1 if k % 2 else c2 for k in range(n)]; N = 2 * n + 1
        def pt(k, y, z, sag): return (-X + 2 * X * k / (N - 1), y, z - (sag if k % 2 else 0) - 0.05 * math.sin(math.pi * k / (N - 1)))
        rows = [[pt(k, y0, z0, 0.03) for k in range(N)], [pt(k, (y0 + yr) / 2, (z0 + zr) / 2 - 0.05, 0.035) for k in range(N)], [pt(k, yr, zr, 0.012) for k in range(N)], [pt(k, y1, z1, 0.03) for k in range(N)]]
        p.sheet(rows, mat, 'cream', 0.02, cols=[c for c in cols for _ in (0, 1)])
        for y, z, f in ((y0, z0, 1), (y1, z1, -1)):                              # valance: every stripe ends in a rounded tongue
            for k in range(n):
                A, M, B = (pt(2 * k + i, y, z, 0.03) for i in (0, 1, 2)); w = B[0] - A[0]; d = 0.17 + p.rnd.uniform(-0.01, 0.015)
                q = [A, (A[0], y - f * 0.02, A[2] - d), (A[0] + w * 0.28, y - f * 0.03, A[2] - d - 0.065), (A[0] + w * 0.72, y - f * 0.03, A[2] - d - 0.065), (B[0], y - f * 0.02, B[2] - d), B, M]
                p.add(q, [(0, 1, 2, 3, 4, 5, 6)[::f]], mat, shade(cols[k], 0.95), 'cloth')
    E_awning.append(awning)

    def stall(p, c1, c2):
        p.sc('stl'); awning(p, c1, c2)
        for x in (-0.86, 0.86): p.beam((x, -0.95, 0.02), (x, -0.62, 0.72), 0.07, 0.07, col='wood_d', bev=0.015)       # legs of the display rack

    STALL = dict(fold={'srfw_iron': 'env'})

    @prop('stall_a', **STALL)
    def _(p):
        # greengrocer: raked bins spilling over, pumpkins on the ground, onions and a lantern hung from the rail
        stall(p, 'red', 'cream')
        for k, g in enumerate(('apple', 'lemon', 'cabb', 'orange')): binful(p, g, (-1.02 + k * 0.68, -0.83, 0.6), s=0.64, tilt=24, h=0.15)
        for k, g in enumerate(('beet', 'apple_g')): binful(p, g, (-0.6 + k * 1.1, -0.12, 0.98), s=0.6, tilt=8, h=0.14, tag=False, fill=0.7)
        p.sack((1.3, -0.95, 0), 0.5, 0.24, 'burlap', open_top='bread'); p.dome(0.2, (-1.34, -0.94, 0.12), 'env', 'pump', h=0.15, seg=9, rows=2); p.tube([(-1.34, -0.94, 0.24), (-1.31, -0.95, 0.33)], [0.03, 0.02], 'env', 'green_d', seg=4)
        lantern(p, (1.12, -0.5, 2.18), 0.85)
        for k in range(5): p.dome(0.055, (-1.18 + (k % 2) * 0.05, -0.5, 1.95 - k * 0.075), 'env', 'bread' if k % 2 else 'white', seg=5, rows=1, skirt=0.6)

    @prop('stall_b', **STALL)
    def _(p):
        # baker and cheesemonger
        stall(p, 'blue', 'cream')
        binful(p, 'bun', (-1.0, -0.83, 0.6), s=0.66, tilt=24, h=0.16); binful(p, 'egg', (0.42, -0.83, 0.6), s=0.6, tilt=24, h=0.12, fill=0.7)
        with p.at((-0.3, -0.83, 0.6), rot=(24, 0, 0)):                          # long loaves standing in a crate
            with p.at(scale=0.62): p.sc('kbin')
            for k in range(6): p.tube([(-0.22 + k * 0.09, 0.05, 0.1), (-0.24 + k * 0.095, -0.02 + (k % 2) * 0.07, 0.5 + (k % 3) * 0.05)], [0.055, 0.04], 'env', p.rnd.choice(('bread', 'bread_d', '#e0ac60')), seg=6)
        for x, y, z, r, c in ((1.03, -0.78, 0.72, 0.24, 'cheese'), (1.05, -0.76, 0.86, 0.19, 'cheese_r'), (0.75, -0.05, 1.05, 0.25, 'cheese'), (0.75, -0.05, 1.19, 0.2, 'cheese_r'), (0.16, -0.02, 1.05, 0.22, 'cream')):
            p.lathe([(r * 0.95, -0.07), (r, -0.045), (r, 0.045), (r * 0.95, 0.07), (0, 0.072)], 10, 'env', c, loc=(x, y, z))
        p.add([(0.75, -0.05, 1.28), (0.95, -0.12, 1.28), (0.9, 0.08, 1.28), (0.75, -0.05, 1.36), (0.95, -0.12, 1.36), (0.9, 0.08, 1.36)], [(3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], 'env', 'cheese')
        for k in range(4): p.dome(0.11, (-0.95 + k * 0.23, -0.1 + (k % 2) * 0.16, 1.02), 'env', 'bread', h=0.09, seg=7, rows=2)
        p.box((0.5, 0.05, 0.32), (1.06, -0.9, 0.34), 'env', 'ink', bev=0.015, rot=(-12, 0, 0)); p.box((0.34, 0.02, 0.03), (1.06, -0.945, 0.4), 'env', 'cream', rot=(-12, 0, 0)); p.box((0.24, 0.02, 0.03), (1.02, -0.93, 0.32), 'env', 'cream', rot=(-12, 0, 0))
        for k in range(4): p.tube([(-1.16 + k * 0.11, -0.44, 2.14), (-1.16 + k * 0.11, -0.46, 1.96), (-1.13 + k * 0.11, -0.45, 1.8)], [0.02, 0.042, 0.03], 'env', 'red_d', seg=5)
        lantern(p, (1.12, -0.5, 2.18), 0.85)

    @prop('stall_c', **STALL)
    def _(p):
        # preserves and odd potions, jars in rows, bolts of cloth
        stall(p, 'green', 'yellow')
        R = p.rnd
        for r in range(2):
            p.box((2.3, 0.24, 0.05), (-0.05, -0.68 - r * 0.24, 0.92 - r * 0.24), 'srf_timber', 'wood_l', bev=0.012)
            for k in range(9):
                c = R.choice(('plum', 'apple', 'orange', 'apple_g', 'teal', 'lemon', 'beet')); x = -1.08 + k * 0.262
                p.lathe([(0.07, 0), (0.09, 0.03), (0.09, 0.15), (0.055, 0.19), (0.06, 0.235), (0, 0.24)], 7, 'env', c, loc=(x, -0.69 - r * 0.24, 0.945 - r * 0.24)); p.lathe([(0.068, 0.19), (0.07, 0.235), (0, 0.246)], 6, 'env', 'cream', loc=(x, -0.69 - r * 0.24, 0.945 - r * 0.24))
        for k, c in enumerate(('violet', 'red', 'teal', 'yellow', 'blue')): p.tube([(-1.05 + k * 0.17, -0.25, 1.06 + (k % 2) * 0.12), (-1.05 + k * 0.17, 0.4, 1.06 + (k % 2) * 0.12)], 0.085, 'srf_canvas', c, seg=7)
        binful(p, 'plum', (0.72, -0.05, 0.98), s=0.62, tilt=8, h=0.14, tag=False); p.tag((0.1, -0.945, 0.7), k=1.3); p.tag((-0.85, -0.7, 0.88), k=1.1, col='yellow')
        with p.at((1.3, -0.9, 0), rz=20, scale=0.7): p.sc('kbarrel', cols={'wood': 'wood_g'})
        lantern(p, (1.12, -0.5, 2.18), 0.85)

    @prop('well', fold={'srfw_moss': 'env', 'srfw_iron': 'env', 'srf_canvas': 'env'})
    def _(p):
        p.lathe([(0.0, 0.3), (0.68, 0.3), (0.7, 0.7)], 12, 'env', 'stone_d'); p.lathe([(0.7, 0.45), (0, 0.45)], 12, 'water', 'blue')
        p.ring_stones(0.93, 0.0, 0.66, 3, 11, cols=('stone', 'stone_w', 'stone_l', 'stone_d'), depth=0.1, bev=0.045, rough=0.018, r1=0.9)
        for k in range(11):
            with p.at(rz=k * 360 / 11 + 8): p.stone(0.5, 0.34, 0.15, (0, -0.86, 0.72), col=p.rnd.choice(('stone_l', 'stone', 'stone_w')), bev=0.045, rough=0.016)
        p.sc('wel')
        for f in (0, 180):
            with p.at(rz=f): p.roof(2.5, 0.82, 0.62, (0, -0.82, 2.32), 3, seg=4)
        for sx in (-1, 1): p.add([(sx * 1.13, -0.66, 2.34), (sx * 1.13, 0.66, 2.34), (sx * 1.13, 0, 2.88)], [(0, 1, 2)[::sx]], 'srf_timber', 'wood')
        p.tube([(-1.29, 0, 2.97), (0, 0, 2.95), (1.29, 0, 2.97)], 0.085, 'srf_tile_clay', 'roof_d', seg=6)
        p.rope([(0.05, -0.14, 1.86), (0.05, -0.14, 1.12)], 0.018)
        with p.at((0.05, -0.14, 0.82), scale=0.95): p.sc('kbucket')
        p.tube([(-0.1, -0.14, 1.12), (0.05, -0.14, 1.19), (0.2, -0.14, 1.12)], 0.012, 'env', 'iron', seg=4)
        p.moss((-0.62, -0.62, 0.78), 0.2, 0.05); p.moss((0.7, -0.75, 0.05), 0.24, 0.13)
        p.tag((0.33, -1.03, 0.4), rz=20, k=1.3)

    @prop('bench')
    def _(p):
        p.sc('bnc')

    def wisps(p, n, r, z0, z1, L=0.3, col='straw_l', mat='srf_thatch'):
        for _ in range(n):
            a = p.rnd.uniform(0, tau); z = p.rnd.uniform(z0, z1); q = r(z); x, y = math.cos(a), math.sin(a); s = p.rnd.uniform(-0.4, 0.4)
            p.add([(x * q - y * 0.03, y * q + x * 0.03, z), (x * q + y * 0.03, y * q - x * 0.03, z), (x * (q + L * 0.5) - y * s * L, y * (q + L * 0.5) + x * s * L, z - L * 0.6)], [(0, 1, 2)], mat, col, 'nowear.nodirt')

    @prop('haystack')
    def _(p):
        prof = [(1.02, 0.0), (1.16, 0.25), (1.13, 0.75), (0.98, 1.2), (0.74, 1.62), (0.42, 1.98), (0.14, 2.24), (0, 2.3)]
        i = len(p.p); p.lathe(prof, 13, 'srf_thatch', 'straw', o='cyl'); p._rough(p.p[i], 0.09, 1.7)
        def R(z):
            for (r0, a), (r1, b) in zip(prof, prof[1:]):
                if a <= z <= b: return r0 + (r1 - r0) * (z - a) / max(1e-6, b - a)
            return 1.0
        wisps(p, 34, R, 0.3, 2.1)
        i = len(p.p); p.lathe([(0.5, 1.8), (0.56, 1.86), (0.3, 2.14), (0.08, 2.36), (0, 2.38)], 9, 'srf_thatch', '#e4c868', o='cyl'); p._rough(p.p[i], 0.05)
        for a in (0.6, 2.6): p.rope([(math.cos(a) * 1.18, math.sin(a) * 1.18, 0.5), (math.cos(a) * 0.86, math.sin(a) * 0.86, 1.48), (0, 0, 2.36), (-math.cos(a) * 0.86, -math.sin(a) * 0.86, 1.48), (-math.cos(a) * 1.18, -math.sin(a) * 1.18, 0.5)], 0.022, mat='srf_timber')
        p.beam((0.62, -1.2, 0.0), (0.42, -0.6, 1.95), 0.05, 0.05, col='wood_d', bev=0.012)              # the pitchfork
        for k in (-1, 0, 1): p.tube([(0.42, -0.6, 1.9), (0.42 + k * 0.1, -0.58, 2.02), (0.4 + k * 0.1, -0.5, 2.28)], [0.02, 0.02, 0.006], 'srf_timber', 'iron', seg=4)

    @prop('hay_bale')
    def _(p):
        with p.at((0, 0, 0.59), rot=(0, 90, 0)):
            i = len(p.p); p.lathe([(0, -0.5), (0.3, -0.53), (0.55, -0.5), (0.605, -0.4), (0.6, 0.0), (0.605, 0.4), (0.55, 0.5), (0.3, 0.53), (0, 0.5)], 12, 'srfw_thatch', 'straw'); p._rough(p.p[i], 0.03, 3)
            for z in (-0.27, 0.27): p.lathe([(0.6, z - 0.03), (0.625, z), (0.6, z + 0.03)], 12, 'srfw_thatch', 'straw_d')
            for sg in (-1, 1):                                                                            # the rolled ends: a spiral
                p.tube([(math.cos(a) * (0.05 + a * 0.028), math.sin(a) * (0.05 + a * 0.028), sg * 0.535) for a in [k * 0.9 for k in range(19)]], 0.022, 'srfw_thatch', 'straw_d', seg=3, caps=False)
        wisps(p, 8, lambda z: 0.45, 0.25, 0.9, 0.2, mat='srfw_thatch')

    @prop('scarecrow', fold={'srfw_thatch': 'env'})
    def _(p):
        R = p.rnd
        p.beam((0, 0.03, 0), (0.03, 0.03, 2.2), 0.085, 0.085, col='wood_d', bev=0.02); p.beam((-0.92, 0.02, 1.62), (0.94, 0.02, 1.72), 0.07, 0.07, col='wood_d', bev=0.018)
        p.lathe([(0.3, 0.86), (0.27, 1.0), (0.24, 1.35), (0.28, 1.66), (0.15, 1.8), (0.0, 1.82)], 9, 'srf_canvas', 'blue_d', sy=0.62)      # a shop apron over an old shirt
        p.sheet([[(-0.2, -0.215, 1.6), (0, -0.23, 1.62), (0.2, -0.215, 1.6)], [(-0.24, -0.22, 1.2), (0, -0.25, 1.2), (0.24, -0.22, 1.2)], [(-0.3, -0.24, 0.78), (0, -0.27, 0.7), (0.29, -0.24, 0.8)]], 'srf_canvas', 'cream', 0.01)
        p.tag((0.08, -0.262, 1.32), k=1.5, col='yellow')
        for sx in (-1, 1):
            z = 1.67 + sx * 0.05
            p.tube([(sx * 0.2, 0.02, 1.66), (sx * 0.5, 0.02, z), (sx * 0.74, 0.02, z - 0.02)], [0.14, 0.11, 0.13], 'srf_canvas', 'blue_d', seg=7)
            for k in range(6): p.tube([(sx * 0.72, 0.02, z), (sx * R.uniform(0.86, 0.98), 0.02 + R.uniform(-0.1, 0.1), z + R.uniform(-0.18, 0.08))], [0.025, 0], 'env', 'straw_l', seg=3, caps=False)
        for k in range(8): p.tube([(R.uniform(-0.2, 0.2), R.uniform(-0.1, 0.1), 0.9), (R.uniform(-0.28, 0.28), R.uniform(-0.15, 0.15), R.uniform(0.5, 0.7))], [0.03, 0], 'env', 'straw', seg=3, caps=False)
        p.blob(0.215, (0.03, -0.02, 2.02), 'srf_canvas', 'burlap', (1, 0.95, 1.08), sub=1, amp=0.04)
        for sx in (-1, 1): p.box((0.055, 0.02, 0.06), (0.03 + sx * 0.08, -0.215, 2.06), 'env', 'ink', rot=(0, 40, 0))
        p.box((0.17, 0.02, 0.02), (0.03, -0.205, 1.93), 'env', 'ink', rot=(0, 6, 0))
        with p.at((0.03, 0, 2.17), rot=(8, -9, 0)):                                                       # straw hat
            p.lathe([(0.42, -0.03), (0.4, 0.0), (0.2, 0.03), (0.17, 0.2), (0.1, 0.27), (0, 0.28)], 9, 'env', 'straw_l'); p.lathe([(0.0, 0.0), (0.42, -0.035)], 9, 'env', 'straw_d'); p.lathe([(0.21, 0.03), (0.195, 0.1)], 9, 'env', 'red')
        with p.at((-0.62, 0, 1.79), rz=30):                                                               # and a crow, not at all worried
            p.tube([(0.17, 0, 0.1), (0.05, 0, 0.13), (-0.1, 0, 0.08), (-0.27, 0, 0.0)], [0.05, 0.085, 0.07, 0.02], 'env', '#2c2a36', seg=6); p.dome(0.065, (0.17, 0, 0.18), 'env', '#2c2a36', seg=6, rows=1, skirt=0.7); p.tube([(0.21, 0, 0.19), (0.32, 0, 0.17)], [0.03, 0], 'env', 'straw_d', seg=4, caps=False)

    @prop('windmill', ao_d=1.6, dirt_h=1.0, fold={'srfw_iron': 'env', 'srfw_moss': 'env', 'srf_stone_block': 'srf_stone_smooth', 'srf_canvas': 'srf_plaster', 'srfw_brass': 'env'})
    def _(p):
        R = p.rnd; n = 12
        p.lathe([(2.28, 0), (2.12, 1.6)], n, 'srf_stone_block', 'stone', o='cyl'); p.ring_stones(2.27, 0, 1.6, 4, n, cols=('stone', 'stone_w', 'stone_l'), depth=0.1, bev=0.05, r1=2.12, rough=0.0, chip=0.6)
        p.lathe([(2.12, 1.55), (2.38, 1.56), (2.38, 1.7), (2.1, 1.72)], n, 'srf_timber', 'wood_d', phase=0.5, o='cyl')
        body = lambda z: 2.08 - (z - 1.6) * 0.106
        p.lathe([(body(1.6), 1.6), (body(3.4), 3.4), (body(5.2), 5.2), (body(7.35), 7.35)], n, 'srf_plaster', 'plaster', phase=0.5, o='cyl')
        for k in range(n):                                                      # timber ribs and braces: half-timbered, a little crooked
            a = tau * k / n; f = lambda z, a=a: ((body(z) + 0.02) * math.sin(a), -(body(z) + 0.02) * math.cos(a), z); up = (math.sin(a), -math.cos(a), 0)
            p.beam(f(1.6), f(7.35), 0.17, 0.13, col=R.choice(('wood_d', 'wood_dd')), bev=0.025, up=up)
            if k % 3 == 1: p.beam(f(3.6), f(5.3, tau * (k + 1) / n), 0.13, 0.1, col='wood_d', bev=0, up=up)
        for z in (3.5, 5.4, 7.3): p.lathe([(body(z) + 0.02, z - 0.1), (body(z) + 0.12, z - 0.08), (body(z) + 0.12, z + 0.08), (body(z) + 0.02, z + 0.1)], n, 'srf_timber', 'wood_d', phase=0.5, o='cyl')
        p.cone_roof([(1.95, 7.3), (1.72, 7.78), (1.42, 8.22), (1.08, 8.62), (0.7, 9.0), (0.3, 9.36), (0.08, 9.6)], 14, col='roof')
        p.lathe([(0.13, 9.42), (0.16, 9.55), (0.05, 9.7), (0, 9.95)], 6, 'env', 'brass')
        w, h = 1.06, 2.1                                                        # the door, its stone frame and step
        p.box((w, 0.2, h), (0, -2.22, h / 2), 'srf_timber', 'green_d', bev=0.02)
        for k in range(3): p.box((0.04, 0.03, h - 0.1), (-0.26 + k * 0.26, -2.325, h / 2), 'srf_timber', 'wood_dd')
        for sx in (-1, 1): p.stone(0.26, 0.3, h + 0.1, (sx * 0.66, -2.2, (h + 0.1) / 2), col='stone_l', bev=0.045)
        p.stone(1.7, 0.36, 0.3, (0, -2.18, h + 0.22), col='stone_l', bev=0.05); p.stone(1.4, 0.55, 0.16, (0, -2.45, 0.08), col='stone', bev=0.04)
        for a, z in ((0, 4.55), (105, 4.4), (-110, 6.2), (180, 4.5)):
            with p.at(rz=a):
                q = body(z); p.box((0.62, 0.12, 0.8), (0, -q, z), 'glow_warm', 'cream')
                for x in (-0.36, 0.36): p.box((0.12, 0.18, 1.0), (x, -q - 0.03, z), 'srf_timber', 'wood_dd', bev=0.02)
                for zz in (-0.46, 0.0, 0.46): p.box((0.84 if zz else 0.6, 0.2 if zz else 0.1, 0.1 if zz else 0.05), (0, -q - 0.04, z + zz), 'srf_timber', 'wood_dd', bev=0.015 if zz else 0)
        with p.at((0, -2.0, 7.45), rot=(-4, 0, 0)):
            p.box((0.5, 1.2, 0.5), (0, 0.45, 0), 'srf_timber', 'wood_d', bev=0.05); p.sc('hub')
            with p.at((0, -0.12, 0), rot=(90, 0, 0)):
                for k in range(4):
                    with p.at(rz=k * 90 + 24):
                        p.sc('sail'); torn = k == 2; ny = 4 if torn else 7
                        p.sheet([[(0.03, 0.9 + j * 0.56, 0.05 + 0.03 * (j % 2)), (0.48, 0.9 + j * 0.56, 0.1 + 0.05 * (j % 2)), (0.93, 0.9 + j * 0.56 - (0.35 if torn and j == ny - 1 else 0), 0.05)] for j in range(ny)], 'srf_canvas', 'cream' if k % 2 else 'canvas', 0.02, under=0.8)
        p.sack((1.05, -2.32, 0), 0.6, 0.27, 'canvas', tag='white'); p.sack((1.5, -2.02, 0), 0.52, 0.25, 'burlap'); p.moss((-1.5, -1.75, 0.06), 0.4, 0.2)

    @prop('gate_arch', fold={'srfw_iron': 'env', 'srfw_moss': 'env'})
    def _(p):
        cols = ('stone', 'stone_w', 'stone_l')
        for sx in (-1, 1):
            with p.at((sx * 2.2, 0, 0)):
                for f in ('-y', '+y', '+x', '-x'): p.ashlar(0.72, 3.2, -0.36, 0.2, 'stone', f, 0.5, cols)
                p.stone(0.98, 0.98, 0.42, (0, 0, 0.21), col='stone', bev=0.07); p.stone(1.0, 1.0, 0.2, (0, 0, 3.44), col='stone_l', bev=0.05); p.stone(0.8, 0.8, 0.16, (0, 0, 3.62), col='stone', bev=0.05)
                p.lathe([(0.34, 3.7), (0.38, 3.82), (0.3, 4.05), (0.1, 4.22), (0, 4.25)], 8, 'srf_stone_smooth', 'stone_l', o='cyl')
                p.moss((0.1, -0.1, 3.7), 0.3, 0.08); p.moss((-sx * 0.3, -0.45, 0.1), 0.3, 0.2, sy=0.6)
            lantern(p, (sx * 1.62, -0.02, 2.76), 1.15); p.tube([(sx * 1.62, -0.02, 3.3), (sx * 1.62, -0.02, 2.74)], 0.015, 'env', 'iron_d', seg=4)
        p.sc('gat')
        p.box((2.2, 0.02, 0.08), (0, -0.085, 2.86), 'env', 'red_d')
        for k in range(5): p.box((0.3, 0.02, 0.1), (-0.8 + k * 0.4, -0.085, 2.66), 'env', 'ink', rot=(0, p.rnd.uniform(-3, 3), 0))       # a painted notice: opening hours, long weathered away

    @prop('dun_entrance', ao_d=1.4, fold={'srfw_iron': 'env', 'env_ds': 'env', 'srf_timber': 'env'})
    def _(p):
        # a cellar mouth in a hummock: dressed arch, steps down, a staff-only board somebody took seriously
        R = p.rnd; cols = ('dstone', 'dstone_l', 'stone_w')
        i = len(p.p); p.blob(1.0, (0, 2.5, 0.0), 'env', '#6f8f42', (4.4, 3.05, 3.55), sub=4, amp=0.13, flat=-0.02, freq=1.7)
        q = p.p[i]; q.v = [(x, max(y, -0.55) if abs(x) < 2.2 else y, z) for x, y, z in q.v]
        for sx in (-1, 1):
            with p.at((sx * 1.52, -1.25, 0)):
                for f in ('-y', '+x', '-x'): p.ashlar(0.9, 2.8, -0.44, 0.2, 'dstone', f, 0.45, cols, 0.06)
                p.stone(1.12, 1.1, 0.44, (0, 0, 0.22), col='dstone', bev=0.07)
                p.stone(1.04, 1.02, 0.18, (0, 0, 3.0), col='dstone_l', bev=0.05)
                p.box((0.1, 0.34, 0.1), (0, -0.62, 1.86), 'env', 'iron', bev=0.02, rot=(-24, 0, 0)); p.lathe([(0.06, 1.9), (0.15, 2.02), (0.17, 2.12), (0.11, 2.12)], 7, 'env', 'iron', loc=(0, -0.78, 0)); p.flame((0, -0.78, 2.08), 0.55, 0.19, 4)
        for k in range(9):                                                      # the arch: wedge stones, the keystone larger
            a0, a1 = math.pi * k / 9 + 0.012, math.pi * (k + 1) / 9 - 0.012; ri, ro = 1.08, 1.72 + (0.12 if k == 4 else R.uniform(-0.04, 0.04)); y0, y1 = -1.74 - (0.1 if k == 4 else R.uniform(0, 0.05)), -0.8
            v = [(math.cos(a) * r, y, 2.92 + math.sin(a) * r * 0.86) for y in (y0, y1) for a, r in ((a0, ri), (a0, ro), (a1, ro), (a1, ri))]
            p.add(v, [(0, 1, 2, 3), (4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3)], 'srf_stone_smooth', shade(R.choice(cols), R.uniform(0.92, 1.1)))
        p.box((2.1, 0.2, 3.75), (0, -0.72, 1.87), 'env', '#17131c'); p.box((1.5, 0.06, 0.6), (0, -0.84, 0.34), 'glow_fire', '#ff8a2a')
        for k in range(3): p.stone(2.5 + k * 0.52, 0.5, 0.17, (0, -1.78 - k * 0.45, 0.25 - k * 0.08), col=R.choice(('dstone', 'dstone_l')), bev=0.045)
        p.box((1.72, 0.09, 0.46), (0.05, -1.86, 2.8), 'env', 'wood_l', rot=(0, 5, 0), bev=0.02); p.box((1.3, 0.02, 0.07), (0.05, -1.91, 2.89), 'env', 'red_d', rot=(0, 5, 0)); p.box((1.0, 0.02, 0.07), (0.02, -1.91, 2.73), 'env', 'ink', rot=(0, 5, 0))
        for sx in (-1, 1): p.rope([(sx * 0.72, -1.84, 3.0), (sx * 0.86, -1.78, 3.4)], 0.02, 'iron')
        for x, y, s in ((-3.1, -0.9, 0.75), (3.2, -0.6, 0.95), (2.6, -1.7, 0.45), (-2.55, -1.75, 0.35), (-3.9, 0.6, 0.6)): p.blob(s, (x, y, s * 0.25), 'srf_stone_smooth', R.choice(('stone', 'stone_w', 'dstone')), (1.2, 1, 0.85), sub=1, amp=0.2, flat=-s * 0.3)
        for x, L in ((-1.0, 0.9), (-0.42, 0.55), (0.62, 1.15), (1.2, 0.7)):         # roots that have found their way over the lintel
            z = 2.92 + math.sqrt(max(0, 1.72 ** 2 - x * x)) * 0.86
            p.tube([(x * 0.9, -0.5, z + 0.12), (x, -1.5, z + 0.05), (x * 1.04, -1.84, z - 0.12), (x * 1.0 + 0.07, -1.82, z - L * 0.5), (x * 1.08, -1.86, z - L)], [0.08, 0.07, 0.05, 0.03, 0], 'env', 'wood_dd', seg=5, caps=False)
        for a, t, s in ((0.3, 0.5, 0.62), (1.2, 0.75, 0.5), (2.2, 0.62, 0.7), (2.9, 0.4, 0.55), (4.2, 0.7, 0.45), (0.0, 0.85, 0.4), (3.3, 0.8, 0.42)):         # bedrock coming through the turf
            c, h = math.cos(t * 1.57), math.sin(t * 1.57); p.stone(s * 1.7, s * 1.3, s * 0.9, (math.cos(a) * 4.3 * c, 2.5 + math.sin(a) * 2.95 * c, 3.5 * h), col=R.choice(('stone', 'stone_w', 'stone_c')), bev=s * 0.3, rot=(R.uniform(-20, 20), R.uniform(-20, 20), R.uniform(0, 90)), rough=0.06)
        for k in range(34):                                                      # tussocks: short domes of lighter grass, thick at the crown
            a = k * 2.4; t = 0.25 + 0.7 * ((k * 0.618) % 1); c, h = math.cos(t * 1.57), math.sin(t * 1.57); s = R.uniform(0.22, 0.5); p.dome(s, (math.cos(a) * 4.35 * c, 2.5 + math.sin(a) * 3.0 * c, 3.5 * h - 0.02), 'env', R.choice(('#7fa04a', '#87a850', '#5f7f38', '#94ac58')), h=s * 0.45, seg=8, rows=2, skirt=0.2, amp=0.12)
        for k in range(9): a = tau * k / 9; p.tuft((math.cos(a) * 3.2, 2.5 + math.sin(a) * 2.2, 2.05 if abs(math.cos(a)) < 0.9 else 1.6), 4, 0.5, '#86a24c', 0.4)
