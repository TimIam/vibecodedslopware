"""Tusklings (the Rootlands Steppe, Snoutfall): yurts, sod longhouses and hide lodges. They barter, so a shop carries
a balance on its roof; the hunt is sacred, so the hall has its trophies, one of them a shopping cart."""
import math
from mathutils import Vector, noise as noise_
from bld_b_kit import P, tau, mix, srgb, nz, sstep, clamp
from bld_b_parts import *

T_FELT, T_HIDE, T_WOOD, T_BONE, T_SOD = 'srf_canvas', 'srfw_hide', 'srf_timber', 'srfw_bone', 'srf_thatch'
FELT = P(T_FELT, '#d9c39a', alt='#c6a878', hi='#ead9b4', n=0.6, f=0.7, grad=(0.84, 1.06), dirt=0.5)
FELT_D = P(T_FELT, '#b08a5a', alt='#94693f', hi='#c6a26c', n=0.7, f=0.8, grad=(0.82, 1.06), dirt=0.5)
RED = P(T_FELT, '#b23c2c', alt='#8e2c22', n=0.6, f=1.2, grad=(0.9, 1.08), dirt=0.2)
TEALC = P(T_FELT, '#2f8080', alt='#25606c', n=0.6, f=1.2, grad=(0.9, 1.08), dirt=0.2)
YEL = P(T_FELT, '#dfa63a', alt='#c08426', n=0.6, f=1.2, grad=(0.9, 1.08), dirt=0.2)
HIDE = P(T_HIDE, '#a87446', alt='#7c4e2c', hi='#c09060', n=0.9, f=0.8, grad=(0.8, 1.08), dirt=0.3)
HIDE_L = P(T_HIDE, '#cba271', alt='#a67a4a', hi='#dcb888', n=0.8, f=0.9, grad=(0.84, 1.08), dirt=0.3)
HIDE_D = P(T_HIDE, '#77492e', alt='#553420', hi='#8c5e3c', n=0.8, f=1.0, grad=(0.82, 1.1), dirt=0.3)
WOOD = P(T_WOOD, '#8a5a34', alt='#684226', hi='#a37044', n=0.7, f=1.8, jit=0.12, grad=(0.86, 1.08))
WOOD_L = WOOD.but(c='#b98450', alt='#946238', hi='#cf9e6c')
BONE = P(T_BONE, '#ecdfbe', alt='#d2ba8c', lo='#b0925f', hi='#f6eed6', n=0.6, f=1.2, grad=(0.86, 1.06), dirt=0.45)
SOD = P(T_SOD, '#83953c', alt='#a89a4a', hi='#9aa94c', n=0.9, f=0.7, grad=(0.78, 1.08), dirt=0.15)
EARTH = P('srfw_bone', '#7d5c3a', alt='#5f432a', n=0.8, f=1.6, grad=(0.8, 1.0), dirt=0.3)
HAY = P(T_SOD, '#d2aa58', alt='#b88c40', hi='#e6c47a', n=0.9, f=0.7, grad=(0.8, 1.08), dirt=0.15)
GRASS = P(T_SOD, '#96a444', alt='#c0ad58', lo='#6c7c34', hi='#c8ba62', dirt=0, jit=0.2, grad=(0.85, 1.1))
ROCK = P('srfw_bone', '#938a78', alt='#716a5a', up='#a9a088', n=0.8, f=1.4, grad=(0.78, 1.05), dirt=0.6)
IRONT = P(T_WOOD, '#5e5854', alt='#7e5e48', grad=(0.9, 1.1), dirt=0.2)
FIRE = P('glow_fire', '#fff')
PIG = P(T_BONE, '#dd8e7c', alt='#c56f60', dirt=0, grad=(0.82, 1.1))
INK = P(T_WOOD, '#2a1612', dirt=0, jit=0)


def twine(c1='#f3e9d2', c2='#c03c2c'):
    """Butcher's string, two colours laid together (needs t='v')."""
    a, z = srgb(c1), srgb(c2)
    return P(T_FELT, c1, dirt=0.1, jit=0, grad=(0.95, 1.02), fn=lambda p, n, t, c: mix(a, z, 1 if nz((t * 40, 0, 0), 1.0, 3) > 0.52 else 0))


ROPE = P(T_FELT, '#cfae6e', alt='#a8844a', dirt=0.1, grad=(0.9, 1.05))


def tusk(b, base, mid, tip, r=0.2, paint=BONE, seg=9, bands=True, n=4):
    """A curved tusk from base through mid to tip, with a lashed collar."""
    L = b.curve([base, mid, tip], n)
    b.tube(L, lambda t: r * (1 - 0.92 * t ** 1.7), paint, seg=seg, caps=(True, False), crease=85)
    if bands:
        p, q = L[1], L[2]
        b.tube([p, p.lerp(q, 0.55)], r * 1.1, RED, seg=seg, caps=(True, True), crease=40)


def zigzag(b, r, z0, z1, n, paint, tooth=0.5, r1=None):
    """A band of pointed teeth round a wall."""
    r1 = r if r1 is None else r1
    b.lathe([(r, z0), (r1, z1)], paint, seg=n * 2, crease=80, out=(0, 0, (z0 + z1) / 2),
            mod=lambda a, q, z: (q, z if z > (z0 + z1) / 2 else (z0 if round(a / tau * n * 2) % 2 else z0 + (z1 - z0) * tooth)))


def crown(b, r, z, poles=8, pr=0.5):
    """The smoke ring: a bent-wood hoop, crossed bows, roof poles poking through, firelight inside."""
    b.lathe([(r * 0.8, 0.0), (r * 0.82, 0.12), (r * 1.02, 0.1), (r, -0.14)], WOOD, seg=16, loc=(0, 0, z), out=(0, 0, z - 1), crease=35)
    b.disc(r * 0.82, (0, 0, z + 0.02), FIRE, seg=14)
    for a in (20, 110):
        q = math.radians(a)
        b.tube([(math.cos(q) * r * 0.95 * s, math.sin(q) * r * 0.95 * s, z + 0.1 + r * 0.42 * (1 - s * s)) for s in (-1, -0.6, 0, 0.6, 1)], 0.05, WOOD_L, seg=5, caps=(False, False))
    for i in range(poles):
        q = tau * i / poles + 0.2
        b.tube([(math.cos(q) * r, math.sin(q) * r, z), (math.cos(q) * r * 0.62, math.sin(q) * r * 0.62, z + pr * b.rnd.uniform(0.7, 1.1))], 0.04, WOOD, seg=5)


def yurt_roof(b, r0, z0, r1, z1, paint, poles=12, sag=0.05, seg=36, hem=0.07, belly=0.1, nr=4):
    """A felt cone, slack between its poles, with a weighted hem."""
    prof = [(r0 * 0.985, z0 - hem * 1.6), (r0, z0 - hem)]
    for i in range(nr + 1):
        t = i / nr
        prof.append((r0 + (r1 - r0) * t, z0 + (z1 - z0) * (t + belly * math.sin(math.pi * t))))
    b.lathe(prof, paint, seg=seg, crease=75, out=(0, 0, z0 - 1), mod=lambda a, r, z: (r, z - sag * (0.5 - 0.5 * math.cos(poles * a)) * sstep(r1, r0, r)))


def grass_line(b, pts, h=0.32, n=4, w=0.06):
    for x, y, z in pts:
        b.tuft(x, y, z - 0.03, GRASS, n=n, h=h, w=w, spread=0.14, lean=0.7)


def piggy(b, s=1.0):
    """A clay piggy bank, facing -y."""
    with b.at(scale=s):
        b.blob(0.34, (0, 0, 0.38), PIG, scale=(0.95, 1.2, 0.92), sub=2, amp=0.0)
        b.tube([(0, -0.36, 0.38), (0, -0.52, 0.37)], [0.13, 0.12], PIG, seg=8)
        for sx in (-1, 1):
            b.surf(1, 1, lambda u, v: (sx * (0.1 + 0.13 * u), -0.25 - 0.03 * v, 0.62 + 0.13 * v * (1 - u * 0.6)), PIG, thick=0.03)
            for sy in (-1, 1):
                b.tube([(sx * 0.17, sy * 0.2, 0.16), (sx * 0.17, sy * 0.2, 0)], 0.075, PIG, seg=6)
            tusk(b, (sx * 0.1, -0.42, 0.32), (sx * 0.17, -0.52, 0.36), (sx * 0.17, -0.5, 0.5), r=0.03, bands=False, seg=5, n=2)
        b.box((0.05, 0.22, 0.02), (0, 0, 0.695), INK, bev=0)


COP = P(T_WOOD, '#c0703e', alt='#94522e', hi='#e6a464', dirt=0, grad=(0.85, 1.15))


def balance(b, z, span=1.75, tilt=5, post=1.4, pan=0.6, drop=0.98):
    """The trade scale: a post, a beam, two copper pans on ropes; a piggy bank against a heap of turnips."""
    b.beam((0, 0, z), (0, 0, z + post), 0.22, 0.22, WOOD, bev=0.05, taper=0.8)
    b.lathe([(0.18, 0), (0.24, 0.08), (0.12, 0.2), (0.15, 0.3), (0, 0.38)], COP, seg=9, loc=(0, 0, z + post + 0.05), crease=50)
    t = math.radians(tilt)
    for i, sx in enumerate((-1, 1)):
        e = Vector((sx * span, 0, z + post + sx * math.sin(t) * span))
        L = [(0, 0, z + post), (sx * span * 0.5, 0, z + post + 0.12 + sx * math.sin(t) * span * 0.5), e]
        b.tube(b.curve(L, 3), [0.13, 0.125, 0.12, 0.11, 0.1, 0.09, 0.07], WOOD_L, seg=7, caps=(False, True))
        b.lathe([(0.1, -0.06), (0.12, 0), (0.1, 0.06), (0, 0.08)], COP, seg=7, loc=e)
        pz, r = e.z - drop, pan
        for k in range(3):
            a = tau * k / 3 + 0.5
            b.tube([(e.x, e.y, e.z - 0.03), (e.x + math.cos(a) * r * 0.95, e.y + math.sin(a) * r * 0.95, pz + 0.13)], 0.022, ROPE, seg=4, caps=(False, False))
        b.lathe([(0.12, -0.07), (r * 0.7, 0.0), (r, 0.13), (r * 1.03, 0.16), (r * 0.94, 0.14), (r * 0.6, 0.05), (0, 0.02)], COP, seg=16, loc=(e.x, e.y, pz), crease=60, out=(e.x, e.y, pz + 0.05))
        with b.at((e.x, e.y, pz + 0.06), scale=pan / 0.6):
            if i == 0:
                with b.at((0, 0.02, 0), rz=20):
                    piggy(b, 0.95)
            else:
                turnips(b, 6, 0.32, 0.17)


TURNIP = P(T_BONE, '#f2e8dc', alt='#ead4d4', hi='#b04a74', dirt=0, grad=(0.94, 1.0))
GREENS = P(T_SOD, '#7ea83a', alt='#5c8a32', dirt=0, grad=(0.85, 1.15), jit=0.15)


def turnip(b, x, y, z, r, rot=None):
    with b.at((x, y, z), rot=rot or (b.rnd.uniform(-25, 25), b.rnd.uniform(-25, 25), 0)):
        b.lathe([(0.0, -r * 1.2), (r * 0.8, -r * 0.45), (r, r * 0.15), (r * 0.6, r * 0.75), (0, r * 0.85)], TURNIP, seg=8, crease=85)
        for k in range(3):
            a = k * 2.1 + x
            c, s = math.cos(a), math.sin(a)
            L = [(-0.02 * s, 0.02 * c, r * 0.7), (0.02 * s, -0.02 * c, r * 0.7), (c * r * 0.7 + 0.05 * s, s * r * 0.7 - 0.05 * c, r * 1.7), (c * r, s * r, r * 2.0), (c * r * 0.7 - 0.05 * s, s * r * 0.7 + 0.05 * c, r * 1.7)]
            b.ngon(L, GREENS, out=(-c, -s, 0.6)); b.ngon(L, GREENS, out=(c, s, -0.6))


def turnips(b, n, rad, r):
    for i in range(n):
        a, q = i * 2.4, rad * math.sqrt((i + 0.3) / n)
        turnip(b, math.cos(a) * q, math.sin(a) * q, r * (0.9 + (0.9 if i < n * 0.4 else 0)), r * b.rnd.uniform(0.85, 1.1))


def sausages(b, a, c, sag, n=7, r=0.07):
    a, c = Vector(a), Vector(c)
    S = P(T_HIDE, '#b0523a', alt='#8c3826', dirt=0, grad=(0.85, 1.12))
    f = lambda t: a.lerp(c, t) - Vector((0, 0, sag * 4 * t * (1 - t)))
    for i in range(n):
        p, q = f((i + 0.08) / n), f((i + 0.92) / n)
        d = Vector((0, 0, 0.02))
        b.tube([p, p.lerp(q, 0.25) - d, p.lerp(q, 0.75) - d, q], [0.015, r, r, 0.015], S, seg=6, caps=(False, False), crease=85)


def hide_flat(b, w, h, paint, sag=0.06, seg=16, thick=0.03):
    """A whole skin in the local x-y plane, facing +z: a body with four leg corners."""
    ph = b.rnd.random() * 6
    def f(u, v):
        a = tau * u
        k = 1 + 0.22 * max(0, math.cos(4 * (a - math.pi / 4))) + 0.05 * math.sin(3 * a + ph)
        return (math.cos(a) * w / 2 * k * v, math.sin(a) * h / 2 * k * v, sag * v * v * math.cos(2 * a) * 0.6)
    b.surf(seg, 2, f, paint, cu=True, out=(0, 0, -9), crease=85, thick=thick)


def boar_mask(b, s=1.0, c1=RED, c2=YEL):
    """A carved boar face for posts and gables, facing -y."""
    with b.at(scale=s):
        b.box((0.62, 0.34, 0.6), (0, 0, 0), c1, bev=0.12, axis='y')
        b.box((0.34, 0.3, 0.26), (0, -0.24, -0.14), c2, bev=0.07, axis='y')
        for sx in (-1, 1):
            b.box((0.07, 0.04, 0.09), (sx * 0.07, -0.4, -0.14), INK, bev=0)
            b.box((0.16, 0.05, 0.1), (sx * 0.17, -0.18, 0.12), BONE.but(dirt=0), bev=0, rot=(0, sx * 18, 0))
            b.box((0.06, 0.03, 0.06), (sx * 0.17, -0.215, 0.11), INK, bev=0)
            tusk(b, (sx * 0.2, -0.26, -0.22), (sx * 0.38, -0.36, -0.14), (sx * 0.36, -0.42, 0.16), r=0.07, bands=False, seg=6, n=2)
            b.surf(2, 1, lambda u, v: (sx * (0.18 + 0.3 * u), 0.02 + 0.06 * math.sin(u * 3), 0.14 + 0.16 * u + (0.24 * v) * (1 - u * 0.85)), c1, thick=0.04)


def rack(b, w, h, goods):
    """Two posts and a pole with skins and cloths hung over it."""
    for sx in (-1, 1):
        b.beam((sx * w / 2, 0, -0.05), (sx * w / 2 * 0.96, 0, h + 0.2), 0.12, 0.12, WOOD, bev=0.02)
        b.beam((sx * w / 2, 0.55, -0.05), (sx * w / 2, 0.02, h * 0.62), 0.09, 0.09, WOOD, bev=0.0)
    b.tube([(-w / 2 - 0.25, 0, h), (0, 0, h - 0.04), (w / 2 + 0.25, 0, h)], 0.055, WOOD_L, seg=6)
    n = len(goods)
    for i, (pt, hh) in enumerate(goods):
        x, ww = -w / 2 + w * (i + 0.5) / n, w / n * 0.86
        b.surf(3, 4, lambda u, v: (x + (u - .5) * ww * (1 - 0.25 * math.sin(v * 3.1) + (0.12 if v > .9 else 0)), -0.06 - 0.05 * math.sin(u * 3.1) - 0.04 * v, h + 0.06 - hh * v - (0.2 * abs(u - .5) if v > .9 else 0)), pt, out=(x, 9, h), thick=0.03, crease=80)


def shield(b, r, c1, c2, seg=12):
    """A round hide shield facing -y."""
    with b.at(rot=(90, 0, 0)):
        b.lathe([(r, -0.03), (r, 0.04), (r * 0.86, 0.08)], WOOD, seg=seg, crease=35, out=(0, 0, -0.5))
        b.lathe([(r * 0.86, 0.06), (r * 0.5, 0.11)], c1, seg=seg, out=(0, 0, -1))
        b.lathe([(r * 0.5, 0.11), (r * 0.24, 0.13)], c2, seg=seg, out=(0, 0, -1))
        b.lathe([(r * 0.24, 0.12), (r * 0.18, 0.22), (0, 0.25)], COP, seg=8, out=(0, 0, -1))


def hide_door(b, w, h, paint, side=1, n=8, y=-0.1):
    """Firelight in a doorway behind a hide drawn aside and tied."""
    b.ngon([(-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, 0, h), (-w / 2, 0, h)], P('glow_warm', '#fff'), out=(0, -1, 0))
    b.surf(n, 5, lambda u, v: (side * (-w / 2 + (w * 0.98 - w * 0.6 * sstep(0.2, 0.72, v) + w * 0.18 * sstep(.75, 1, v)) * u), y - 0.05 * math.cos(u * 5 * math.pi) * (0.4 + v), h - (h - 0.06) * v), paint, out=(0, 9, h / 2), thick=0.04, crease=80)
    b.box((w * 0.42, 0.13, 0.09), (-side * w * 0.3, y - 0.01, h * 0.34), YEL, bev=0.02, axis='x')


def fire_bowl(b, x, y, s=1.0):
    with b.at((x, y, 0), scale=s):
        for k in range(3):
            a = tau * k / 3 + 0.4
            b.beam((math.cos(a) * 0.4, math.sin(a) * 0.4, -0.03), (math.cos(a) * 0.18, math.sin(a) * 0.18, 0.62), 0.07, 0.07, IRONT, bev=0)
        b.lathe([(0.12, 0.42), (0.36, 0.55), (0.42, 0.72), (0.35, 0.7), (0, 0.62)], COP, seg=11, crease=50, out=(0, 0, 0.6))
        for k, (r, h) in enumerate(((0.2, 0.6), (0.13, 0.42), (0.12, 0.36))):
            a = k * 2.2
            b.lathe([(r * 0.7, 0), (r, h * 0.25), (r * 0.5, h * 0.65), (0, h)], FIRE, seg=6, loc=(math.cos(a) * 0.12 * (k > 0), math.sin(a) * 0.12 * (k > 0), 0.66))


def totem(b, x, y, h=3.0, s=1.0):
    with b.at((x, y, 0), scale=s):
        b.lathe([(0.34, -0.05), (0.3, h * 0.5), (0.26, h)], WOOD, seg=9, crease=60)
        cs = [(TEALC, YEL), (RED, YEL), (YEL, RED)]
        for i in range(3):
            with b.at((0, -0.12, 0.65 + i * h * 0.3), rz=(-8, 6, -3)[i], scale=1.15 - 0.08 * i):
                boar_mask(b, 1.0, *cs[i])
        b.surf(2, 1, lambda u, v: ((u - .5) * 2.0, 0.05, h * 0.93 + 0.18 * abs(u - .5) * 2 + 0.2 * v), RED, thick=0.07)
        for sx in (-1, 1):
            tusk(b, (sx * 0.16, 0, h), (sx * 0.5, 0, h + 0.2), (sx * 0.42, 0, h + 0.7), r=0.1, seg=7, n=3)


def stitched_tag(b, w, h, txt):
    price_tag(b, w, h, paper=PAPER.but(mat=T_FELT), num=txt, ink=P(T_FELT, '#8c2a20', dirt=0))


def grass_roof(b, ny, nx, f, layers, up=(0, 0, 0), sod=SOD):
    """A turf roof: f(side, t, x) -> point, t 0 at the eave to 1 at the ridge. Each layer (t0, t1, lift) is a thick
    strip hanging over the one below, its grass combed down to a ragged edge."""
    for sx in (-1, 1):
        for i, (t0, t1, lift) in enumerate(layers):
            def g(u, v):
                t = t0 + (t1 - t0) * v
                p = Vector(f(sx, t, u))
                q = Vector(f(sx, min(1, t + 0.02), u)) - Vector(f(sx, max(0, t - 0.02), u))
                k = lift * (1 - 0.55 * v)
                rag = (0.07 * math.sin(u * 61 + i) + 0.05 * math.sin(u * 103 + i * 2)) if v < 0.01 else 0
                n = Vector((0, sx * q.z, abs(q.y) if abs(q.y) > 1e-6 else 1e-6)).normalized()
                return p + n * k - q.normalized() * rag
            vs, fs = b.surf(nx, ny[i] if isinstance(ny, (list, tuple)) else ny, g, sod.but(jit=0.05, grad=(0.78 + 0.05 * i, 1.06)), out=up, crease=80, uvo=(b.rnd.random() * 2, 0))
            b.open_ok(fs)
            def lipf(u, v):
                p = Vector(g(u, 0)); q = Vector(f(sx, t0, u))
                return p.lerp(q - Vector((0, 0, 0.06)), v)
            b.open_ok(b.surf(nx, 1, lipf, EARTH.but(grad=(0.8, 0.95)), out=up, crease=80))
    with b.quiet():                                                              # hidden ceilings from side to side, facing straight down: the shadow needs an underside, the camera never sees it
        o = layers[0][2] + 0.1                                                    # as wide as the turf on top
        for t in (0, 0.62):
            q = [Vector(f(1, t, u)) for u in (0, 0.5, 1)] + [Vector(f(-1, t, u)) for u in (1, 0.5, 0)]
            b.ngon([(p.x, p.y + math.copysign(o, p.y), min(v.z for v in q) - 0.02) for p in q], EARTH, out=(0, 0, -1))
        for u0 in (0, 0.92):                                                      # and a lining where the roof sticks out past its gables
            for sx in (-1, 1):
                b.open_ok(b.surf(1, 6, lambda u, v: Vector(f(sx, v, u0 + 0.08 * u)) - Vector((0, 0, 0.03)), EARTH.but(grad=(0.4, 0.4)), out='down'))


def register(model):
    @model('bld_house_tuskling', dirt='#6a5638')
    def _(b):
        b.alias = {'glow_fire': 'glow_warm'}
        # a yurt wrapped like a parcel: felt for paper, butcher's twine round it, a bow, and the weight on a tag
        R, WH, ZT = 2.28, 1.78, 3.62
        b.lathe([(R + 0.32, -0.05), (R + 0.24, 0.2), (R + 0.02, 0.36)], EARTH.but(up='#8f9a48', upk=0.8), seg=26, crease=70, mod=lambda a, r, z: (r * (1 + 0.035 * math.sin(5 * a) + 0.02 * math.sin(9 * a)), z * (1 + 0.2 * math.sin(4 * a))))
        b.lathe([(R, 0.1), (R + 0.03, 0.9), (R - 0.02, WH + 0.05)], FELT_D, seg=40, crease=70, mod=lambda a, r, z: (r + 0.03 * math.cos(20 * a), z))
        zigzag(b, R + 0.055, 0.92, 1.3, 14, RED, tooth=0.62)
        b.lathe([(R + 0.06, 1.28), (R + 0.075, 1.44)], YEL, seg=28, out=(0, 0, 1.3))
        yurt_roof(b, R + 0.42, WH, 0.5, ZT, FELT, poles=12, seg=48, sag=0.07, nr=5, belly=0.1)
        zigzag(b, R + 0.44, WH - 0.24, WH, 20, RED, tooth=0.0, r1=R + 0.43)
        zs = lambda r: WH + (ZT - WH) * ((R + 0.42 - r) / (R - 0.08) + 0.1 * math.sin(math.pi * (R + 0.42 - r) / (R - 0.08)))
        b.lathe([(1.55, zs(1.55) + 0.06), (1.56, zs(1.55) + 0.11), (1.0, zs(1.0) + 0.09), (0.5, zs(0.5) + 0.07)], HIDE_L, seg=36, crease=75, out=(0, 0, 1),
                mod=lambda a, r, z: (r * (1 + (0.1 * max(0, math.cos(6 * a + 1)) + 0.04 * math.sin(4 * a)) * sstep(0.9, 1.5, r)), z - 0.16 * max(0, math.cos(6 * a + 1)) * sstep(0.9, 1.5, r)))
        crown(b, 0.55, ZT + 0.05, pr=0.42)
        tw = twine()
        for k in range(4):
            a = tau * k / 4 + 0.5
            c, s = math.cos(a), math.sin(a)
            L = [(c * r, s * r, zs(r) + (0.17 if r < 1.6 else 0.06)) for r in (0.6, 1.0, 1.35, 1.66, 2.1, 2.69)] + [(c * (R + 0.42), s * (R + 0.42), WH - 0.24), (c * (R + 0.1), s * (R + 0.1), WH - 0.4), (c * (R + 0.1), s * (R + 0.1), 0.35)]
            b.tube(b.curve(L, 3), 0.055, tw, seg=5, caps=(False, False), t='v')
        L = [(math.cos(tau * i / 30) * 2.03, math.sin(tau * i / 30) * 2.03, zs(2.03) + 0.06) for i in range(31)]
        b.tube(L, 0.055, tw, seg=5, caps=(False, False), t='v')
        for k in range(24):                                                        # felt diamonds sewn round the skirt of the roof
            a0 = tau * (k + 0.5) / 24
            q = lambda r, da: (math.cos(a0 + da) * r, math.sin(a0 + da) * r, zs(r) + 0.05 - 0.07 * (0.5 - 0.5 * math.cos(12 * (a0 + da))) * sstep(0.5, R + 0.42, r))
            b.ngon([q(2.13, 0), q(2.36, 0.105), q(2.6, 0), q(2.36, -0.105)], (TEALC, RED)[k % 2], out=(0, 0, 1))
        with b.at((math.cos(-0.85) * 1.15, math.sin(-0.85) * 1.15, zs(1.15) + 0.2), rz=40, rot=(38, 0, 0)):
            for sx in (-1, 1):
                b.tube(b.curve([(0, 0, 0), (sx * 0.4, 0.02, 0.22), (sx * 0.62, 0, 0.05), (sx * 0.36, -0.02, -0.08), (0, 0, 0)], 3), 0.065, tw, seg=5, caps=(False, False), t='v')
                b.tube(b.curve([(0, 0, 0), (sx * 0.2, -0.2, 0.02), (sx * 0.3, -0.5, 0.0)], 3), 0.055, tw, seg=5, t='v')
            b.blob(0.13, (0, 0, 0.03), RED, sub=1, amp=0)
        with b.at((math.cos(-0.3) * 1.98, math.sin(-0.3) * 1.98, zs(1.98) + 0.14), rz=73, rot=(-50, 0, 0)):
            stitched_tag(b, 0.92, 0.56, '2.4 kg')
        with b.at((0, -R - 0.06, 0.08)):
            b.box((1.55, 0.34, 0.2), (0, -0.05, 1.85), WOOD, bev=0.05, axis='x')
            for sx in (-1, 1):
                b.box((0.2, 0.3, 1.8), (sx * 0.64, -0.02, 0.9), WOOD, bev=0.04, axis='z')
            with b.at((0, -0.02, 0)):
                hide_door(b, 1.12, 1.76, HIDE)
            with b.at((0, -0.2, 2.1), scale=0.64):
                boar_mask(b)
        for sx in (-1, 1):
            tusk(b, (sx * 0.92, -R - 0.36, -0.1), (sx * 1.14, -R - 0.5, 1.35), (sx * 0.3, -R - 0.5, 2.6), r=0.19)
        b.box((1.5, 0.62, 0.12), (0, -R - 0.42, 0.04), WOOD_L, bev=0.03, axis='x')
        with b.at((2.05, -1.72, 0), rz=38):
            for sx in (-0.72, 0.72):
                b.beam((sx, 0, -0.05), (sx, 0, 1.5), 0.09, 0.09, WOOD, bev=0.02)
            b.tube([(-0.9, 0, 1.45), (0.9, 0, 1.45)], 0.04, WOOD_L, seg=5)
            sausages(b, (-0.68, 0, 1.42), (0.68, 0, 1.42), 0.4, 6); sausages(b, (-0.6, 0.02, 1.42), (0.2, 0.02, 1.42), 0.62, 5)
        for i in range(7):
            x = -2.0 - 0.2 * (i % 4 if i < 4 else i - 3.5); z = 0.12 if i < 4 else 0.31
            b.tube([(x, -1.9, z), (x + 0.05, -1.25, z)], 0.1, WOOD, seg=7, cappaint=WOOD_L)
        stones(b, ROCK, [(math.cos(a) * 2.62, math.sin(a) * 2.62) for a in (0.2, 0.9, 1.5, 2.2, 2.9)], r=0.2)
        grass_line(b, [(math.cos(a) * 2.55, math.sin(a) * 2.55, 0.05) for a in (0.55, 1.2, 1.9, 2.55, 3.3, 5.75)])

    @model('bld_house_tuskling_b', dirt='#6a5638')
    def _(b):
        # a sod barrow: the roof is the kitchen garden, and everything on it is already priced
        W, Y0, Y1, H = 2.72, -1.75, 2.45, 3.2
        def shell(u, v, k=1.0, out=0.0):
            a = math.pi * u
            c, s = math.cos(a), math.sin(a)
            e = sstep(0.6, 1.0, v)                                        # the back rounds down into the ground
            w = (W * (1 - 0.75 * e ** 2) - 0.1 * v) * k + out
            h = H * (1 - 0.88 * e ** 2) + 0.2 * (1 - v) ** 2 + out
            x, z = -w * (abs(c) ** 0.8) * (1 if c > 0 else -1), h * (max(0, s) ** 0.78)
            y = Y0 + (Y1 - Y0) * v
            q = 0.1 * noise_.noise(Vector((x * 1.1, y * 1.1, z))) if s > 0.05 else 0
            return (x + q, y, z + q - 0.04)
        per = 7.4
        b.surf(22, 12, shell, SOD, out=(0, 0.3, 0.5), crease=80, uvm=lambda u, v, a, c: (c, (u if u < .5 else 1 - u) * per))
        b.surf(22, 1, lambda u, v: shell(u, 0.10, 1.0, 0.14 - 0.2 * v), SOD.but(grad=(0.9, 1.1)), out=(0, 3, 0.5), crease=80, uvm=lambda u, v, a, c: (c, (u if u < .5 else 1 - u) * per))
        def lipf(u, v):                                                    # a rolled turf edge over the gable
            p = Vector(shell(u, 0, 1.0, 0.14 * math.sin(math.pi * v))); p.y = Y0 + 0.42 * (1 - v) - 0.12
            return p
        b.surf(22, 3, lipf, SOD, out=(0, 0.3, 0.5), crease=80, uvm=lambda u, v, a, c: (c, (u if u < .5 else 1 - u) * per))
        with b.quiet():                                                     # and hidden ceilings under that edge, for the shadow
            for u in (0.12, 0.2, 0.3, 0.4):
                p, q = shell(u, 0), shell(1 - u, 0)
                b.ngon([(p[0], Y0 - 0.12, p[2]), (q[0], Y0 - 0.12, p[2]), (q[0], Y0 + 0.3, p[2]), (p[0], Y0 + 0.3, p[2])], EARTH, out=(0, 0, -1))
        for sx in (-1, 1):                                                  # bargeboards crossing into tusks
            L = []
            for u in (0.02, 0.1, 0.2, 0.3, 0.4, 0.47):
                p = Vector(shell(u if sx < 0 else 1 - u, 0)); L.append(Vector((p.x * 0.97, Y0 - 0.16, p.z * 0.97)))
            e = Vector((-sx * 0.42, Y0 - 0.16 - 0.05 * sx, H + 0.52))
            L.append(e)
            b.sweep(b.rect(0.16, 0.28, 0.04), b.curve(L, 2), WOOD, up=(0, -1, 0), crease=50)
            tusk(b, e, (e.x - sx * 0.5, e.y, e.z + 0.2), (e.x - sx * 0.72, e.y, e.z + 0.95), r=0.14)
        n = 11
        for i in range(n):                                                  # the gable: upright planks
            x = -2.35 + 4.7 * (i + 0.5) / n
            z = H * 1.03 * (max(0, 1 - (abs(x) / (W * 0.97)) ** 2.4)) ** 0.39 - 0.05
            z0 = 1.95 if abs(x) < 0.5 else 0
            b.box((4.7 / n * 0.96, 0.09, z - z0), (x, Y0 + 0.14 + b.rnd.uniform(-.02, .02), (z + z0) / 2), WOOD_L.but(jit=0.16), bev=0.02, axis='z', caps=(False, False))
        b.box((4.1, 0.2, 0.2), (0, Y0 + 0.04, 2.08), WOOD, bev=0.05, axis='x')
        with b.at((0, Y0 + 0.08, 0.04)):
            door(b, WOOD.but(c='#9c4230', alt='#7a3024', hi='#b4583e'), WOOD, IRONT, w=1.05, h=1.9, n=4, fr=0.16, flat=0.5)
        with b.at((0, Y0 - 0.05, 2.5), scale=0.78):
            boar_mask(b, c1=TEALC)
        for sx in (-1, 1):
            with b.at((sx * 1.42, Y0 + 0.08, 0.95)):
                arch_window(b, 0.6, 0.72, WOOD, 'glow_warm', bars=(1, 1), flat=0.6)
        for u, y in ((0.83, 0.35), (0.17, 0.45), (0.83, -0.85)):                 # eyebrow windows in the turf
            sx = 1 if u > .5 else -1
            p = shell(u, (y - Y0) / (Y1 - Y0))
            with b.at((p[0], y, p[2] - 0.34), rz=90 * sx):
                b.surf(8, 1, lambda q, v: (-math.cos(math.pi * q) * 0.66, -0.34 + 1.0 * v, math.sin(math.pi * q) * 0.7 + 0.04), SOD, out=(0, 0, -1), thick=0.14, crease=80)
                with b.at((0, -0.16, 0.02)):
                    arch_window(b, 0.92, 0.56, WOOD, 'glow_warm', bars=(2, 0), sill=True)
        with b.at((0, 2.12, 1.1), rz=180):                                    # the back: a root-cellar hatch and its light
            b.surf(8, 1, lambda q, v: (-math.cos(math.pi * q) * 0.82, -0.75 + 1.2 * v, math.sin(math.pi * q) * 0.82 + 0.04), SOD, out=(0, 0, -1), thick=0.16, crease=80)
            with b.at((0, -0.55, -0.05)):
                arch_window(b, 1.1, 0.72, WOOD, 'glow_warm', bars=(2, 1), sill=True)
        for r, u in enumerate((0.36, 0.5, 0.64)):                            # raked rows, turnips, price stakes
            L = [Vector(shell(u, 0.12 + 0.5 * i / 5)) + Vector((0, 0, 0.02)) for i in range(6)]
            b.tube(L, 0.17, EARTH, seg=6, crease=85, flat=0.7)
            for i in range(4):
                p = shell(u, 0.18 + 0.42 * i / 3)
                turnip(b, p[0], p[1], p[2] + 0.23, 0.18 + 0.03 * ((i + r) % 2), rot=(0, (u - 0.5) * 70, 0))
            p = shell(u, 0.09)
            with b.at((p[0], p[1] - 0.02, p[2] + 0.05), rot=(-14, (u - 0.5) * 60, 0)):
                b.beam((0, 0, -0.1), (0, 0, 0.42), 0.05, 0.03, WOOD_L, bev=0)
                with b.at((0, -0.03, 0.7)):
                    price_tag(b, 0.5, 0.28, paper=PAPER.but(mat=T_WOOD), num=('3g', '5g', '4g')[r])
        p = shell(0.42, 0.66)
        with b.at((p[0], p[1], p[2] - 0.1)):
            b.lathe([(0.34, -0.2), (0.3, 0.15), (0.22, 0.5), (0.28, 0.62), (0.2, 0.6)], P(T_WOOD, '#ba683e', alt='#94502e', dirt=0), seg=11, crease=50)
            b.disc(0.2, (0, 0, 0.56), FIRE, seg=9)
        for i in range(9):
            x = -1.05 - 0.23 * (i if i < 5 else i - 4.5); z = 0.13 + 0.2 * (i > 4)
            b.tube([(x, Y0 - 0.66, z), (x, Y0 - 0.05, z)], 0.115, WOOD, seg=7, cappaint=WOOD_L)
        with b.at((1.55, Y0 - 0.5, 0), rz=-12):
            crate(b, WOOD_L, 0.75, 0.5, 0.36, slats=2)
            with b.at((0, 0, 0.12)):
                turnips(b, 5, 0.26, 0.14)
        b.box((1.35, 0.55, 0.12), (0, Y0 - 0.45, 0.04), WOOD_L, bev=0.04, axis='x')
        stones(b, ROCK, [(sx * 2.7, y) for sx in (-1, 1) for y in (-1.5, -0.7, 0.2, 1.0)], r=0.24)
        grass_line(b, [shell(u, v) for u, v in ((0.12, 0.2), (0.2, 0.45), (0.1, 0.7), (0.88, 0.5), (0.9, 0.75), (0.5, 0.8), (0.27, 0.78), (0.72, 0.78))], h=0.4, n=5)
        grass_line(b, [(shell(u, 0)[0] * 1.03, Y0 - 0.02, shell(u, 0, 1, 0.1)[2]) for u in (0.2, 0.31, 0.42, 0.58, 0.69, 0.8)], h=0.3, n=5)

    @model('bld_house_tuskling_c', dirt='#6a5638')
    def _(b):
        # a hide lodge: poles crossed over a ridge, one great skin with the cuts marked on it like a butcher's chart
        L0, L1, W, H = -2.0, 2.1, 2.55, 3.75
        ridge = lambda y: H + 0.1 + 0.2 * ((y - 0.05) / 2.05) ** 2
        for y in (L0 - 0.14, 0.05, L1 + 0.14):
            for sx in (-1, 1):
                zt = ridge(y)
                b.tube([(sx * (W + 0.1), y, -0.1), (sx * 0.05, y + sx * 0.04, zt - 0.05), (-sx * 0.6, y + sx * 0.05, zt + 0.85)], 0.09, WOOD, seg=6, wob=0.03)
        b.tube([(0, L0 - 0.5, ridge(L0) - 0.02), (0, 0, ridge(0) - 0.12), (0, L1 + 0.45, ridge(L1) - 0.02)], 0.1, WOOD_L, seg=7)
        def skin(sx):
            def f(u, t):
                y = L0 + (L1 - L0) * u
                zt = ridge(y)
                hem = 0.12 + 0.1 * math.sin(u * 17 + sx) * (t > 0.95)
                sag = 0.15 * math.sin(math.pi * t) * abs(math.sin(math.pi * u * 2))
                return (sx * (W * t - 0.16 * math.sin(t * math.pi) - sag), y + (0 if 0.02 < u < 0.98 else 0.08 * math.sin(t * 9) * (1 if u > .5 else -1)), zt + (hem - zt) * t - sag * 0.5)
            return f
        for sx, pt in ((1, HIDE_L), (-1, HIDE_L.but(c='#bd8c5a', alt='#9a6a40'))):
            f = skin(sx)
            b.surf(14, 9, f, pt, out=(0, 0, 0.8), thick=0.05, crease=80)
            for (u0, u1, v0, v1, q) in ((0.0, 0.3, 0.02, 0.4, HIDE_D), (0.72, 1.0, 0.58, 0.94, HIDE), (0.04, 0.3, 0.64, 0.9, HIDE)):
                def g(u, v):
                    e = 0.02 * math.sin(u * 14 + v * 9)
                    p = Vector(f(clamp(u0 + (u1 - u0) * u + e), clamp(v0 + (v1 - v0) * v + e)))
                    return p + Vector((sx * 0.8, 0, 0.55)) * 0.07
                b.surf(5, 4, g, q, out=(0, 0, 0.8), crease=80)
            RL = P(T_FELT, '#a8301f', dirt=0, jit=0.05)                     # the cutting lines
            for a, c in (((0.34, 0.1), (0.34, 0.95)), ((0.68, 0.08), (0.68, 0.95)), ((0.34, 0.52), (0.98, 0.5)), ((0.04, 0.52), (0.34, 0.5)), ((0.52, 0.52), (0.5, 0.95))):
                n = 6
                o = Vector((sx * 0.8, 0, 0.55)) * 0.1
                at = lambda k: Vector(f(a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n)) + o
                for i in range(n):
                    b.beam(at(i + 0.15), at(i + 0.78), 0.1, 0.035, RL, bev=0, up=(sx * 0.8, 0, 0.55), caps=(False, False))
        b.floor(W * 1.9, L0, L1)
        for i in range(8):                                                      # lacing along the ridge
            y = L0 + 0.2 + (L1 - L0 - 0.4) * i / 7
            b.tube([(-0.22, y - 0.08, ridge(y) - 0.2), (0, y, ridge(y) + 0.09), (0.22, y + 0.08, ridge(y) - 0.2)], 0.045, ROPE, seg=4, caps=(False, False))
        for y, sgn in ((L0 + 0.1, -1), (L1 - 0.1, 1)):                          # gables: laced skins, a smoke gap above
            w = lambda z: W * (1 - z / (H + 0.1))
            b.surf(8, 5, lambda u, v: ((u - .5) * 2 * w(2.75 * v) * 0.97, y + sgn * 0.08 * math.cos(u * 6 * math.pi) * (1 - v), 0.02 + 2.75 * v), HIDE, out=(0, -sgn * 9, 1), crease=80)
            b.ngon([(-w(2.75) * 0.95, y - sgn * 0.03, 2.75), (w(2.75) * 0.95, y - sgn * 0.03, 2.75), (0, y - sgn * 0.03, H - 0.1)], P('glow_warm', '#fff'), out=(0, sgn, 0))
            b.beam((-w(2.75) * 1.05, y + sgn * 0.05, 2.75), (w(2.75) * 1.05, y + sgn * 0.05, 2.75), 0.13, 0.13, WOOD, bev=0.03)
        with b.at((0, L1 - 0.02, 1.35), rz=180):
            shield(b, 0.62, TEALC, YEL)
            for sx in (-1, 1):
                b.beam((sx * 1.25, -0.02, -1.0), (-sx * 0.8, -0.1, 1.15), 0.07, 0.07, WOOD_L, bev=0); b.lathe([(0.09, 0), (0, 0.32)], BONE, seg=5, loc=(-sx * 0.82, -0.1, 1.12))
        with b.at((0, L0 - 0.04, 0.05)):
            for sx in (-1, 1):
                b.box((0.18, 0.28, 1.9), (sx * 0.64, 0, 0.95), WOOD, bev=0.04, axis='z')
            b.box((1.8, 0.32, 0.22), (0, -0.02, 1.97), WOOD, bev=0.05, axis='x')
            with b.at((0, -0.08, 0)):
                hide_door(b, 1.12, 1.88, RED, side=-1)
            with b.at((0, -0.2, 2.24), scale=0.72):
                boar_mask(b, c1=YEL, c2=RED)
        for sx in (-1, 1):
            sausages(b, (sx * 0.12, L0 - 0.35, H - 0.1), (sx * 2.05, L0 - 0.42, 0.95), 0.18, 8, r=0.085)
        with b.at((1.85, -2.35, 0), rz=-16):
            for sx in (-0.55, 0.55):
                b.beam((sx, 0, -0.05), (sx, 0.05, 1.6), 0.08, 0.08, WOOD, bev=0.015)
            for z in (0.2, 1.5):
                b.beam((-0.68, 0, z), (0.68, 0, z), 0.07, 0.07, WOOD, bev=0.015)
            with b.at((0, -0.05, 0.85), rot=(90, 0, 0)):
                hide_flat(b, 0.86, 1.05, HIDE_D, thick=0.0)
        with b.at((-1.8, -2.3, 0)):
            b.lathe([(0.26, 0), (0.34, 0.1), (0.36, 0.42), (0.38, 0.46)], TEALC, seg=14, crease=60)
            b.disc(0.37, (0, 0, 0.46), HIDE_L, seg=14)
        stones(b, ROCK, [(sx * 2.65, y) for sx in (-1, 1) for y in (-1.6, -0.8, 0.0, 0.8, 1.6)], r=0.19)
        grass_line(b, [(2.7, -1.2, 0), (2.7, 0.45, 0), (-2.7, -0.4, 0), (-2.7, 1.25, 0), (1.2, 2.25, 0), (-0.9, 2.25, 0)])

    @model('bld_store_tuskling', dirt='#6a5638')
    def _(b):
        b.alias = {'glow_fire': 'glow_warm'}
        # the trade yurt: two tiers of roof with the light between them, and the house scales on top: a piggy bank
        # against its weight in turnips, a deal both sides may walk away from
        R, WH = 3.45, 2.15
        b.lathe([(R + 0.42, -0.05), (R + 0.32, 0.24), (R + 0.02, 0.42)], EARTH.but(up='#8f9a48', upk=0.8), seg=30, crease=70, mod=lambda a, r, z: (r * (1 + 0.03 * math.sin(5 * a) + 0.015 * math.sin(9 * a)), z * (1 + 0.2 * math.sin(4 * a))))
        b.lathe([(R, 0.1), (R + 0.04, 1.1), (R - 0.02, WH + 0.05)], FELT_D, seg=48, crease=70, mod=lambda a, r, z: (r + 0.035 * math.cos(24 * a), z))
        zigzag(b, R + 0.07, 1.05, 1.55, 18, TEALC, tooth=0.6); b.lathe([(R + 0.08, 1.52), (R + 0.09, 1.7)], YEL, seg=36, out=(0, 0, 1.6))
        b.lathe([(R + 0.07, 0.62), (R + 0.075, 0.74)], RED, seg=36, out=(0, 0, 0.6))
        yurt_roof(b, R + 0.5, WH, 1.6, 3.62, FELT, poles=16, seg=64, sag=0.09, nr=5, belly=0.11)
        zigzag(b, R + 0.53, WH - 0.32, WH + 0.02, 26, RED, tooth=0.0, r1=R + 0.51)
        zs = lambda r: WH + (3.62 - WH) * ((R + 0.5 - r) / (R + 0.5 - 1.6) + 0.11 * math.sin(math.pi * (R + 0.5 - r) / (R + 0.5 - 1.6)))
        # skins laid over the lower roof in turn
        for i in range(6):
            a0 = 60 * i + 14
            q = (HIDE, HIDE_L, HIDE_D)[i % 3]
            r0, r1 = 3.35, 1.62
            b.surf(8, 5, lambda u, v: (lambda a, r: (math.cos(a) * r, math.sin(a) * r, zs(r) + 0.075))(math.radians(a0 + (u - .5) * 40 * (1 + 0.25 * math.sin(v * 4 + i))), r0 + (r1 - r0) * v + (0.22 * math.cos(u * 9 + i) if v < .01 else 0)), q, out=(0, 0, -3), crease=80)
        b.lathe([(1.62, 3.5), (1.62, 4.18)], P('glow_warm', '#fff'), seg=20, out=(0, 0, 3.8))
        for i in range(20):                                                     # lattice before the light
            a, d = tau * i / 20, tau / 20 * 1.0
            for s in (-1, 1):
                b.beam((math.cos(a) * 1.68, math.sin(a) * 1.68, 3.52), (math.cos(a + s * d) * 1.68, math.sin(a + s * d) * 1.68, 4.2), 0.075, 0.05, WOOD, bev=0, up=(math.cos(a), math.sin(a), 0), caps=(False, False))
        yurt_roof(b, 2.25, 4.14, 0.6, 5.15, FELT.but(c='#e0b05a', alt='#c88f3a', hi='#ecc67c'), poles=10, seg=40, sag=0.07, nr=4, belly=0.12)
        zigzag(b, 2.27, 3.9, 4.15, 16, RED, tooth=0.0, r1=2.26)
        crown(b, 0.62, 5.2, pr=0.3, poles=6)
        with b.at((0, 0, 0), rz=-38):
            balance(b, 5.2, span=1.85, tilt=4, post=1.25, pan=0.66, drop=0.92)
        for a, c in ((25, RED), (155, TEALC), (205, YEL), (335, TEALC)):         # pennants on the eaves
            q = math.radians(a); x, y = math.cos(q) * 3.7, math.sin(q) * 3.7
            b.beam((x, y, 1.6), (x * 1.03, y * 1.03, 3.75), 0.07, 0.07, WOOD, bev=0)
            b.surf(5, 1, lambda u, v: (x * 1.03 + math.cos(q + 1.3) * 0.95 * u, y * 1.03 + math.sin(q + 1.3) * 0.95 * u, 3.68 - 0.5 * v * (1 - u) - 0.12 * u + 0.06 * math.sin(u * 6)), c, thick=0.02, out='keep')
        # the way in: tusks for doorposts, a hide awning on spears
        with b.at((0, -R - 0.05, 0.08)):
            for sx in (-1, 1):
                b.box((0.26, 0.36, 2.2), (sx * 0.92, -0.02, 1.1), WOOD, bev=0.05, axis='z')
            b.box((2.4, 0.4, 0.26), (0, -0.05, 2.25), WOOD, bev=0.06, axis='x')
            with b.at((0, -0.06, 0)):
                hide_door(b, 1.62, 2.14, RED, n=9)
        for sx in (-1, 1):
            tusk(b, (sx * 1.25, -R - 0.55, -0.12), (sx * 1.62, -R - 0.85, 1.7), (sx * 0.38, -R - 0.95, 3.35), r=0.27, seg=10, n=5)
        with b.at((0, -R - 0.42, 2.72), scale=1.15):
            boar_mask(b, c1=TEALC)
        b.box((2.0, 0.8, 0.14), (0, -R - 0.55, 0.05), WOOD_L, bev=0.04, axis='x')
        with b.at((-2.65, -3.72, 0), rz=-24):                                    # skins to look at, pots to haggle over
            rack(b, 2.3, 2.0, ((HIDE, 1.0), (RED, 0.75), (HIDE_L, 1.1), (TEALC, 0.7), (HIDE_D, 0.95)))
            b.box((2.2, 0.7, 0.1), (0, -0.5, 0.66), WOOD_L, bev=0.03, axis='x')
            for sx in (-1, 1):
                b.box((0.12, 0.6, 0.62), (sx * 0.92, -0.5, 0.31), WOOD, bev=0.02, axis='z')
            for i, c in enumerate((RED, YEL, TEALC)):
                b.lathe([(0.1, 0), (0.19, 0.12), (0.17, 0.26), (0.1, 0.33), (0.13, 0.38), (0, 0.34)], c, seg=9, loc=(-0.8 + i * 0.44, -0.5, 0.71), crease=60)
            with b.at((0.72, -0.5, 0.7)):
                turnips(b, 4, 0.2, 0.12)
        totem(b, 3.45, -3.2, h=2.75)
        fire_bowl(b, 1.95, -4.05, 0.95)
        for a in (0.35, 0.95, 1.6, 2.2, 2.85):
            stones(b, ROCK, [(math.cos(a) * 3.85, math.sin(a) * 3.85)], r=0.26)
        grass_line(b, [(math.cos(a) * 3.8, math.sin(a) * 3.8, 0.05) for a in (0.1, 0.65, 1.25, 1.9, 2.5, 3.2)], h=0.4)
        for i in range(5):                                                      # sacks round the back, somebody's payment
            with b.at((-0.6 + i * 0.52, 3.75 + 0.1 * (i % 2), 0)):
                sack(b, FELT_D if i % 2 else FELT, 0.27, 0.6, RED)

    def hall(b, X, W, zE, H, rise, layers, nx, sod=SOD):
        """A sod longhouse along x: a hogback ridge, bowed sides, laid turf. Returns its surface function."""
        def f(sy, t, u):
            x = -X + 2 * X * u
            k = (x / X) ** 2
            w, h = W * (1 - 0.13 * k), H + rise * k
            y = w * (1 - t ** 1.25)
            z = zE + 0.1 * k + (h - zE - 0.1 * k) * (t + 0.13 * math.sin(math.pi * t))
            return (x, sy * y, z)
        grass_roof(b, [3, 3, 3], nx, f, layers, up=(0, 0, zE - 1.5), sod=sod)
        return f

    @model('bld_store_tuskling_b', dirt='#6a5638')
    def _(b):
        b.trim = 2.4
        b.alias = {'glow_fire': 'glow_warm'}
        # the swap hall: a long sod back over an open front, hide awnings on carved posts, the scales hung at the corner
        X, W, zE, H = 4.05, 3.3, 1.75, 4.35
        with b.at((0, 0.55, 0)):
            f = hall(b, X, W, zE, H, 0.65, [(0.0, 0.42, 0.24), (0.34, 0.74, 0.2), (0.66, 1.0, 0.18)], 16, sod=HAY)
            b.tube([(-X + 2 * X * i / 10, 0, f(1, 1, i / 10)[2] + 0.14) for i in range(11)], 0.17, RED, seg=7, crease=85)
            for t in (0.3, 0.66):                                                 # sway poles hold the hay down, tied with string
                for sy in (-1, 1):
                    L = [Vector(f(sy, t, i / 8)) + Vector((0, sy * 0.16, 0.24)) for i in range(9)]
                    b.tube(L, 0.055, WOOD, seg=4)
            for i, (u, sy) in enumerate(((0.12, -1), (0.5, -1), (0.88, -1), (0.3, 1), (0.7, 1))):       # rugs airing on the roof
                q, q2 = ((TEALC, YEL), (RED, YEL), (HIDE, HIDE_D))[i % 3]
                for (t0, t1, pp, lf) in ((0.36, 0.97, q, 0.3), (0.44, 0.56, q2, 0.33), (0.76, 0.86, q2, 0.33)):
                    b.surf(2, 3 if lf < .32 else 1, lambda a, v: Vector(f(sy, t0 + (t1 - t0) * v, u + (a - .5) * 0.13)) + Vector((0, sy * lf * 0.55, lf * 0.8)), pp, out=(0, 0, 0), crease=80, thick=0.04 if lf < .32 else 0)
            for sx in (-1, 1):                                                  # gable ends
                n = 11
                for i in range(n):
                    y = -2.7 + 5.4 * (i + 0.5) / n
                    t = (1 - abs(y) / (W * 0.88)) ** 0.8 if abs(y) < W * 0.88 else 0
                    z = f(1, t, 1)[2] - 0.05
                    b.box((0.1, 5.4 / n * 0.96, z), (sx * (X - 0.35), y, z / 2), WOOD_L.but(jit=0.16), bev=0.02, axis='z', caps=(False, False))
                with b.at((sx * (X - 0.4), 0, 2.45), rz=90 * sx):
                    round_window(b, 0.5, WOOD, 'glow_warm', seg=12, t=0.14, depth=0.2)
                b.beam((sx * (X - 0.24), -2.75, 1.7), (sx * (X - 0.24), 2.75, 1.7), 0.2, 0.2, WOOD, bev=0.05)
                e = Vector(f(1, 1, 1 if sx > 0 else 0))
                for sy in (-1, 1):
                    a0 = Vector(f(sy, 0.0, 1 if sx > 0 else 0)); m = Vector(f(sy, 0.55, 1 if sx > 0 else 0))
                    b.sweep(b.rect(0.3, 0.16, 0.04), b.curve([a0 + Vector((sx * .06, 0, 0.0)), m + Vector((sx * .06, sy * .1, 0.12)), e + Vector((sx * .06, -sy * 0.25, 0.3))], 4), WOOD, up=(sx, 0, 0), crease=50)
                    q = e + Vector((sx * .06, -sy * 0.25, 0.3))
                    tusk(b, q, q + Vector((sx * 0.1, -sy * 0.42, 0.25)), q + Vector((sx * 0.2, -sy * 0.5, 0.95)), r=0.15, seg=8)
            # walls
            for sy in (-1, 1):
                for i in range(13):
                    x = -3.55 + 7.1 * i / 12
                    if sy < 0 and abs(x) < 0.95:
                        continue
                    b.box((0.56, 0.12, 1.95), (x, sy * 2.62, 0.95), WOOD_L.but(jit=0.16), bev=0.02, axis='z', caps=(False, False))
            for i in range(5):                                                  # buttress posts at the back
                x = -3.2 + 1.6 * i
                b.beam((x, 3.55, -0.05), (x, 2.75, 1.75), 0.18, 0.18, WOOD, bev=0.04, caps=(True, False)); b.burn(2)   # the top end is inside the wall
                if i < 4:
                    with b.at((x + 0.8, 2.72, 1.05), rz=180):
                        shield(b, 0.42, (RED, TEALC, YEL, RED)[i], (YEL, RED, TEALC, FELT)[i])
            with b.at((0, -2.62, 0.05)):
                for sx in (-1, 1):
                    b.box((0.26, 0.34, 2.05), (sx * 0.9, -0.02, 1.02), WOOD, bev=0.05, axis='z')
                hide_door(b, 1.6, 2.05, TEALC, n=9)
                b.floor(2.0, 0.1, 3.0)
            for sx in (-1, 1):
                with b.at((sx * 2.3, -2.7, 0.95)):
                    arch_window(b, 1.5, 0.85, WOOD, 'glow_warm', bars=(3, 0), flat=0.25, t=0.12)
            # smoke louvres
            for u in (0.3, 0.7):
                p = f(1, 1, u)
                with b.at((p[0], 0, p[2] + 0.1)):
                    b.box((0.8, 0.8, 0.4), (0, 0, 0.15), WOOD, bev=0.05, axis='x'); b.disc(0.3, (0, 0, 0.36), FIRE, seg=8)
                    b.surf(1, 2, lambda a, v: ((a - .5) * 1.15, -0.7 + 1.4 * v, 0.62 + 0.36 * (1 - abs(v - .5) * 2)), HIDE_D, out='up', thick=0.07)
                    for sx in (-1, 1):
                        for sy in (-1, 1):
                            b.beam((sx * 0.38, sy * 0.38, 0.3), (sx * 0.38, sy * 0.38, 0.75), 0.07, 0.07, WOOD, bev=0)
        # the awning: three skins on four tusk-tipped posts
        for i, x in enumerate((-3.75, -1.25, 1.25, 3.75)):
            b.beam((x, -3.85, -0.05), (x, -3.85, 2.05), 0.22, 0.22, WOOD, bev=0.05)
            with b.at((x, -3.98, 1.5), scale=0.6):
                boar_mask(b, 1.0, *((RED, YEL), (TEALC, YEL), (YEL, RED), (TEALC, RED))[i])
        b.tube([(-3.95, -3.85, 2.1), (0, -3.85, 2.05), (3.95, -3.85, 2.1)], 0.09, WOOD_L, seg=7)
        for i, (x0, x1, q) in enumerate(((-3.8, -1.2, RED), (-1.3, 1.3, FELT), (1.2, 3.8, TEALC))):
            b.surf(8, 5, lambda u, v: (x0 + (x1 - x0) * u, -1.95 - 2.25 * v, 2.62 - 0.5 * v - 0.16 * math.sin(math.pi * u) * math.sin(math.pi * v * 0.9) - (0.14 + 0.1 * (round(u * 8) % 2) if v > 0.99 else 0)), q, out='up', thick=0.04, crease=80)
        # counters and stock
        for sx in (-1, 1):
            b.box((2.1, 0.75, 0.12), (sx * 2.45, -3.35, 0.82), WOOD_L, bev=0.03, axis='x'); b.box((1.95, 0.1, 0.72), (sx * 2.45, -3.6, 0.4), WOOD, bev=0.02, axis='x')
        with b.at((2.0, -3.35, 0.9)):
            turnips(b, 6, 0.32, 0.15)
        with b.at((2.95, -3.32, 0.88), rz=25):
            piggy(b, 0.62)
        for i, c in enumerate((RED, YEL, TEALC, RED)):
            b.lathe([(0.1, 0), (0.2, 0.12), (0.18, 0.28), (0.1, 0.35), (0.14, 0.4), (0, 0.36)], c, seg=9, loc=(-3.2 + i * 0.46, -3.35, 0.88), crease=60)
        with b.at((0, 0.55, 0)):
            with b.at((0, -1.15, 0)):
                balance(b, 4.0, span=1.5, tilt=-5, post=1.95, pan=0.62, drop=0.95)
        stones(b, ROCK, [(sx * 4.0, y) for sx in (-1, 1) for y in (-1.6, -0.6, 0.5, 1.6, 2.6)], r=0.25)
        grass_line(b, [(sx * 4.05, y, 0) for sx in (-1, 1) for y in (-1.1, 1.1, 2.9)] + [f(sy, t, u) for sy, t, u in ((-1, 0.4, 0.25), (-1, 0.72, 0.5), (1, 0.45, 0.75), (1, 0.1, 0.5), (1, 0.7, 0.25))], h=0.42, n=5)

    @model('bld_capital_tuskling', dirt='#6a5638')
    def _(b):
        b.alias = {'glow_fire': 'glow_warm'}
        # Snoutfall's great hall: a hogbacked sod longhouse under the ribs of something enormous; over the door, on
        # the shield that every hunt hopes to fill, the head of a shopping cart; and the hall's loyalty hide
        X, W, zE, H = 5.35, 3.35, 1.55, 4.7
        f = hall(b, X, W, zE, H, 0.95, [(0.0, 0.4, 0.28), (0.33, 0.72, 0.24), (0.64, 1.0, 0.2)], 22)
        b.tube([(-X + 2 * X * i / 14, 0, f(1, 1, i / 14)[2] + 0.16) for i in range(15)], 0.19, SOD, seg=7, crease=85)
        for u in (0.05, 0.2, 0.34, 0.66, 0.8, 0.95):
            for sy in (-1, 1):
                L = [Vector(f(sy, t, u)) + Vector((0, sy * 0.22, 0.32)) for t in (0.0, 0.3, 0.6, 0.86)] + [Vector((f(1, 1, u)[0], -sy * 0.42, f(1, 1, u)[2] + 0.85))]
                b.tube(b.curve(L, 3), lambda t: 0.19 * (1 - 0.65 * t), BONE, seg=7, caps=(True, False), crease=85)
        for sx in (-1, 1):
            n = 11
            for i in range(n):
                y = -2.75 + 5.5 * (i + 0.5) / n
                t = max(0, 1 - abs(y) / (W * 0.87)) ** 0.8
                z = f(1, t, 1)[2] - 0.05
                b.box((0.1, 5.5 / n * 0.96, z), (sx * (X - 0.4), y, z / 2), WOOD_L.but(jit=0.16), bev=0.02, axis='z', caps=(False, False))
            with b.at((sx * (X - 0.45), 0, 2.75), rz=90 * sx):
                round_window(b, 0.55, WOOD, 'glow_warm', seg=12, t=0.15, depth=0.2)
            with b.at((sx * (X - 0.42), 0, 1.0), rz=90 * sx):
                shield(b, 0.55, RED, YEL)
            b.beam((sx * (X - 0.28), -2.8, 1.75), (sx * (X - 0.28), 2.8, 1.75), 0.22, 0.22, WOOD, bev=0.05)
            uu = 1 if sx > 0 else 0
            e = Vector(f(1, 1, uu))
            for sy in (-1, 1):
                a0, m = Vector(f(sy, 0.0, uu)), Vector(f(sy, 0.55, uu))
                q = e + Vector((sx * .08, -sy * 0.3, 0.35))
                b.sweep(b.rect(0.36, 0.18, 0.05), b.curve([a0 + Vector((sx * .08, 0, 0)), m + Vector((sx * .08, sy * .12, 0.14)), q], 4), WOOD, up=(sx, 0, 0), crease=50)
                tusk(b, q, q + Vector((sx * 0.05, -sy * 0.5, 0.05)), q + Vector((sx * 0.1, -sy * 0.75, 0.62)), r=0.19, seg=9)
        for sy in (-1, 1):
            for i in range(17):
                x = -4.8 + 9.6 * i / 16
                if sy < 0 and abs(x) < 1.35:
                    continue
                b.box((0.57, 0.12, 1.8), (x, sy * 2.7, 0.88), WOOD_L.but(jit=0.16), bev=0.0, axis='z', caps=(False, False))
        for x in (-4.1, -2.5, 2.5, 4.1):
            b.beam((x, -3.3, -0.05), (x, -2.8, 1.6), 0.2, 0.2, WOOD, bev=0.04)
        for i in range(6):
            x = -4.25 + 1.7 * i
            b.beam((x, 3.1, -0.05), (x, 2.85, 1.6), 0.2, 0.2, WOOD, bev=0.04)
        for x, c, d in ((-3.3, RED, YEL), (3.3, TEALC, YEL)):
            with b.at((x, -2.78, 0.95)):
                arch_window(b, 0.95, 0.72, WOOD, 'glow_warm', bars=(2, 0), flat=0.4)
        for i in range(5):
            with b.at((-3.4 + 1.7 * i, 2.8, 0.95), rz=180):
                shield(b, 0.42, (RED, TEALC, YEL, TEALC, RED)[i], (YEL, RED, TEALC, FELT, TEALC)[i], seg=10)
        for u in (0.27, 0.73):                                                  # smoke louvres
            p = f(1, 1, u)
            with b.at((p[0], 0, p[2] + 0.1)):
                b.box((0.95, 0.95, 0.45), (0, 0, 0.15), WOOD, bev=0.06, axis='x'); b.disc(0.36, (0, 0, 0.385), FIRE, seg=9)
                b.surf(1, 2, lambda a, v: ((a - .5) * 1.35, -0.82 + 1.64 * v, 0.72 + 0.42 * (1 - abs(v - .5) * 2)), HIDE_D, out='up', thick=0.08)
                for sx in (-1, 1):
                    for sy in (-1, 1):
                        b.beam((sx * 0.44, sy * 0.44, 0.3), (sx * 0.44, sy * 0.44, 0.85), 0.08, 0.08, WOOD, bev=0)
        # the porch: its own turf gable, tusks, the trophy
        def g(sx, t, u):
            y = -1.2 - 2.75 * u
            return (sx * 2.0 * (1 - t ** 1.15), y, 1.95 + (4.3 + 0.35 * u * u - 1.95) * (t + 0.1 * math.sin(math.pi * t)))
        with b.quiet():                                                         # its hidden ceiling and the lining of its overhang (see grass_roof)
            b.ngon([(sx * 2.28, y, 1.93) for sx, y in ((-1, -0.9), (1, -0.9), (1, -4.1), (-1, -4.1))], EARTH, out=(0, 0, -1))
            for sx in (-1, 1):
                b.open_ok(b.surf(4, 6, lambda u, v: Vector(g(sx, v, u)) - Vector((0, 0, 0.03)), EARTH.but(grad=(0.4, 0.4)), out='down'))
        for sx in (-1, 1):
            for i, (t0, t1, lift) in enumerate(((0.0, 0.55, 0.24), (0.46, 1.0, 0.18))):
                b.surf(6, 4, lambda u, v: Vector(g(sx, t0 + (t1 - t0) * v, u)) + Vector((sx * 0.5, 0, 0.85)) * lift * (1 - 0.5 * v), SOD, out=(0, -2.5, 0.5), crease=80, uvo=(0, 0))
                b.surf(6, 1, lambda u, v: Vector(g(sx, t0, u)) + Vector((sx * 0.5, 0, 0.85)) * lift * (1 - v) - Vector((0, 0, 0.05)) * v, EARTH, out=(0, -2.5, 2), crease=80)
            L = [Vector(g(sx, t, 1)) + Vector((0, -0.06, 0.1)) for t in (0, 0.35, 0.7)] + [Vector((-sx * 0.3, -4.0, 4.95))]
            b.sweep(b.rect(0.18, 0.34, 0.05), b.curve(L, 3), WOOD, up=(0, -1, 0), crease=50)
            tusk(b, L[-1], L[-1] + Vector((-sx * 0.6, 0, 0.1)), L[-1] + Vector((-sx * 0.9, -0.05, 0.95)), r=0.2, seg=9)
            b.box((0.34, 0.34, 2.35), (sx * 1.55, -3.7, 1.15), WOOD, bev=0.08, axis='z')
            with b.at((sx * 1.55, -3.9, 1.75), scale=0.85):
                boar_mask(b, 1.0, *((TEALC, YEL) if sx < 0 else (YEL, RED)))
        b.box((3.7, 0.3, 0.3), (0, -3.75, 2.3), WOOD, bev=0.07, axis='x')
        n = 7
        for i in range(n):
            x = -1.5 + 3.0 * (i + 0.5) / n
            t = max(0, 1 - abs(x) / 2.0) ** (1 / 1.15)
            z = g(1, t, 0.85)[2] - 0.05
            b.box((3.0 / n * 0.96, 0.09, z - 2.3), (x, -3.55, (z + 2.3) / 2), WOOD_L.but(jit=0.15), bev=0.0, axis='z', caps=(False, False))
        with b.at((0, -3.0, 0.1)):
            for sx in (-1, 1):
                b.box((0.4, 0.2, 2.25), (sx * 1.25, 0, 1.12), WOOD_L, bev=0.04, axis='z')
            with b.at((0, -0.05, 0)):
                hide_door(b, 2.1, 2.25, RED, n=11)
                b.floor(2.6, 0.1, 3.5)
        for i, y in enumerate((-3.55, -4.05)):
            b.box((3.0 - 0.3 * i, 0.55, 0.16), (0, y, 0.16 - 0.09 * i), WOOD_L, bev=0.04, axis='x')
        with b.at((0, -3.98, 3.08), scale=1.0):                                 # the trophy
            pts = [(-0.62, 0.5), (0.62, 0.5), (0.66, -0.05), (0.36, -0.55), (0, -0.78), (-0.36, -0.55), (-0.66, -0.05)]
            with b.at(rot=(90, 0, 0)):
                b.slab(pts[::-1], -0.02, 0.1, WOOD, bev=0.04)
            ST = P(T_WOOD, '#c9ced2', alt='#a8adb4', dirt=0, grad=(0.95, 1.15))
            fr = lambda u, v, d: Vector(((u - .5) * (0.86 + 0.14 * v) * (1 - 0.12 * d), -0.1 - d * 0.78, -0.32 + 0.66 * v + 0.05 * d))
            for v in (0, 0.33, 0.66, 1.0):
                for a, c in (((0, 0), (0, 1)), ((0, 1), (1, 1)), ((1, 1), (1, 0))):
                    b.beam(fr(a[0], v, a[1]), fr(c[0], v, c[1]), 0.035 if v < 1 else 0.07, 0.035 if v < 1 else 0.06, ST if v < 1 else RED, bev=0, caps=(False, False))
            for k in range(6):
                b.beam(fr(k / 5, 0, 1), fr(k / 5, 1, 1), 0.028, 0.028, ST, bev=0, caps=(False, False))
            for k in range(1, 4):
                for u in (0, 1):
                    b.beam(fr(u, 0, k / 4), fr(u, 1, k / 4), 0.028, 0.028, ST, bev=0, caps=(False, False))
            for sx in (-1, 1):
                tusk(b, fr(0.5 + sx * 0.35, 0.05, 0.95), fr(0.5 + sx * 0.7, 0.1, 1.25), fr(0.5 + sx * 0.62, 0.9, 1.35), r=0.075, bands=False, seg=7, n=3)
                b.box((0.13, 0.04, 0.13), fr(0.5 + sx * 0.24, 0.72, 1.04), BONE.but(dirt=0), bev=0); b.box((0.06, 0.03, 0.06), fr(0.5 + sx * 0.24, 0.7, 1.07), INK, bev=0)
        # the loyalty hide: nine hunts stamped, the tenth is free
        with b.at((-2.75, -4.35, 0), rz=-10):
            for sx in (-1, 1):
                b.beam((sx * 1.12, 0.06, -0.05), (sx * 1.0, 0.0, 2.35), 0.13, 0.13, WOOD, bev=0.03)
            for z in (0.35, 2.15):
                b.beam((-1.3, 0, z), (1.3, 0, z), 0.12, 0.12, WOOD, bev=0.03)
            with b.at((0, -0.08, 1.25), rot=(90, 0, 0)):
                hide_flat(b, 1.75, 1.42, HIDE_L, seg=20, sag=0.03)
                for i in range(10):
                    with b.at((-0.56 + 0.28 * (i % 5), 0.18 - 0.36 * (i // 5), 0.05), rz=b.rnd.uniform(-20, 20)):
                        if i < 9:
                            for sx in (-1, 1):
                                b.ngon([(sx * 0.02, -0.09, 0), (sx * 0.1, -0.05, 0), (sx * 0.08, 0.07, 0), (sx * 0.02, 0.1, 0)], P(T_WOOD, '#8c2a20', dirt=0, jit=0.1), out=(0, 0, 1))
                        else:
                            b.sweep(b.rect(0.035, 0.02, 0), [(math.cos(tau * k / 10) * 0.12, math.sin(tau * k / 10) * 0.12, 0) for k in range(11)], P(T_WOOD, '#2f7a4c', dirt=0), up=(0, 0, 1), caps=(False, False))
        totem(b, -4.75, -4.6, h=3.0)
        fire_bowl(b, 2.15, -4.1, 0.9)
        # the mud spring
        with b.at((4.75, -5.2, 0)):
            MUD = P(T_BONE, '#7c5234', alt='#5e3c26', dirt=0, grad=(1, 1.05), n=0.9, f=1.0)
            b.lathe([(2.05, 0.18), (1.4, 0.16), (0.7, 0.2), (0, 0.17)], MUD, seg=22, out='up', crease=85, mod=lambda a, r, z: (r, z + 0.035 * math.sin(3 * a + r * 4)))
            for x, y, r in ((0.5, 0.4, 0.3), (-0.7, -0.3, 0.22), (0.2, -0.9, 0.17), (-0.4, 0.9, 0.2), (1.1, -0.5, 0.15)):
                b.lathe([(r, 0), (r * 0.86, r * 0.42), (r * 0.4, r * 0.72), (0, r * 0.78)], MUD.but(c='#9a6c48'), seg=9, loc=(x, y, 0.16), crease=85)
            for i in range(15):
                a = tau * i / 15
                q = b.rnd.uniform(0.3, 0.44)
                b.blob(q, (math.cos(a) * 2.2, math.sin(a) * 2.2, 0.1), ROCK, scale=(1.15, 1, 0.75), sub=1, amp=0.16, rot=(0, 0, i * 40), crease=38)
            with b.at((-1.55, -1.75, 0), rz=-30):
                b.beam((0, 0, -0.05), (0, 0, 1.15), 0.09, 0.09, WOOD, bev=0.02)
                with b.at((0, -0.07, 1.5)):
                    stitched_tag(b, 0.95, 0.5, 'MUD 2g')
        stones(b, ROCK, [(sx * 5.3, y) for sx in (-1, 1) for y in (-1.8, -0.8, 0.8, 1.8, 2.6)], r=0.28)
        grass_line(b, [f(sy, t, u) for sy, t, u in ((-1, 0.4, 0.15), (-1, 0.7, 0.28), (-1, 0.4, 0.85), (1, 0.4, 0.75), (1, 0.7, 0.4), (1, 0.1, 0.5), (1, 0.42, 0.2), (-1, 0.72, 0.74))] + [(sx * 5.4, y, 0) for sx in (-1, 1) for y in (-1.3, 1.3)], h=0.45, n=5)
