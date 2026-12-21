"""Mosskin (Sporewood, the Mulch Halls): homes under mushroom caps and inside stumps. Everything given comes back, so
they build with what others threw away: chimneys of food tins, bottle-end windows, a produce punnet for a garden."""
import math
from mathutils import Vector
from bld_b_kit import P, tau, mix, srgb, nz, sstep, clamp
from bld_b_parts import *

M_CAP, M_BARK, M_MOSS, M_WOOD = 'srfw_mushroom_cap', 'srfw_bark', 'srfw_moss', 'srf_timber'
STALK = P(M_CAP, '#dcc9a2', alt='#c4a878', lo='#8d8a55', hi='#e9dcb8', n=0.6, f=0.8, grad=(0.82, 1.05), dirt=0.45)
GILL = P(M_CAP, '#c98f6a', alt='#a86a50', grad=(0.8, 1.0), dirt=0)
PLUM = P(M_CAP, '#85406a', alt='#643878', hi='#a85872', n=0.8, f=0.55, grad=(0.72, 1.12), dirt=0)
RUSSET = P(M_CAP, '#b8482c', alt='#8e2f2a', hi='#dc7a3c', n=0.8, f=0.6, grad=(0.72, 1.12), dirt=0)
OCHRE = P(M_CAP, '#cf8d2c', alt='#a8641f', hi='#eab954', n=0.8, f=0.6, grad=(0.74, 1.1), dirt=0)
TEAL = P(M_CAP, '#2f8478', alt='#22616e', hi='#5cb898', n=0.8, f=0.35, grad=(0.7, 1.12), dirt=0)
WART = P(M_CAP, '#efe2c0', alt='#d8bf90', grad=(0.86, 1.06), dirt=0)
MOSS = P(M_MOSS, '#6d8a34', alt='#4c6e30', up='#9aac48', n=0.8, f=1.6, grad=(0.7, 1.12), dirt=0.2)
BARK = P(M_BARK, '#94704c', alt='#74543a', lo='#6a553c', hi='#ae8a5e', n=0.8, f=1.1, grad=(0.86, 1.08), dirt=0.25)
HEART = P(M_WOOD, '#c89a5e', alt='#a87440', dirt=0, grad=(1, 1))
TIMBER = P(M_WOOD, '#8a6038', alt='#6e4a2c', hi='#a0764a', n=0.7, f=1.8, jit=0.12, grad=(0.86, 1.06))
TIMBER_L = TIMBER.but(c='#b08a56', alt='#8e6a40', hi='#c8a26a')
DOOR = P(M_WOOD, '#4f6a3c', alt='#3c5434', hi='#6c8a48', n=0.7, f=2, jit=0.12)
TINM = P(M_WOOD, '#b9bcb8', alt='#9a7a5a', n=0.7, f=3, dirt=0.2)
STONE = P('srfw_moss', '#8c8a7a', alt='#6c7058', up='#7d9440', n=0.7, f=1.2, dirt=0.5)
IRONM = P(M_WOOD, '#56545a', alt='#7a5a44', grad=(0.9, 1.1), dirt=0.2)
LABELS = ['#c8402e', '#e0a83a', '#3f7fa0', '#e8dcc0', '#5a8a3c']


def capfn(cx, cy, r, h, ph, rim, moss=0.0):
    """Paint for a cap: radial streaks, a pale worn rim, a darker shoulder, moss that gathers in patches."""
    rim, ms = srgb(rim), srgb('#76813c')
    def fn(p, n, t, c):
        x, y = p.x - cx, p.y - cy
        a, q = math.atan2(y, x), math.hypot(x, y) / r
        s = 0.5 + 0.5 * math.sin(a * 11 + ph + 2.5 * nz((x, y, 0), 0.8))
        c = mix(c, (c[0] * 0.72, c[1] * 0.66, c[2] * 0.78), 0.55 * s * sstep(0.25, 0.8, q))
        c = mix(c, rim, 0.75 * sstep(0.9, 1.03, q + 0.05 * (s - 0.5)))
        if moss:
            m = sstep(0.64, 0.74, nz(p, 0.85, 13 + ph) + 0.12 * (nz(p, 2.6, 4) - 0.5)) * sstep(0.3, 0.7, n.z)
            c = mix(c, ms, 0.45 * moss * m)
        return c
    return fn


def cap_z(r, h, wave, ph, x, y):
    q, a = min(0.98, math.hypot(x, y) / r), math.atan2(y, x)
    th = math.acos(min(1, q ** (1 / 0.82)))
    return h * math.sin(th) ** 1.12 - wave * q * q * (math.sin(3 * a + ph) * 0.55 + math.sin(5 * a + ph * 2.3) * 0.3)


def cap(b, r, h, loc, paint, gill=GILL, stalk_r=0.5, seg=30, lip=0.16, warts=10, wart=WART, wave=0.1, tilt=(0, 0), gills=True, wr=0.24, ph=None, sticker=False, moss=0.0, rim='#e3bd94', squash=(1, 1), rings=8):
    """One toadstool cap, rim at loc: a rolled lip, a wavy edge, warts lying on the skin, pleated gills beneath."""
    ph = b.rnd.random() * 6 if ph is None else ph
    n = rings
    seg = max(12, round(seg * 0.86))
    prof = [(r * 0.9, -lip * 0.75), (r * 0.985, -lip * 0.6), (r, 0.0)]
    for i in range(1, n):
        a = (i / (n - 1)) * math.pi / 2
        prof.append((r * math.cos(a) ** 0.82 if i < n - 1 else 0, h * math.sin(a) ** 1.12))
    def mod(a, rr, z):
        k = (rr / r) ** 2
        w = math.sin(3 * a + ph) * 0.55 + math.sin(5 * a + ph * 2.3) * 0.3
        return rr * (1 + 0.035 * w * k), z - wave * w * k + 0.015 * math.sin(7 * a + ph) * k
    with b.at(loc, rot=(tilt[0], tilt[1], 0)):
        o = b.w((0, 0, 0))
        q = paint.but(fn=capfn(o.x, o.y, r, h, ph, rim, moss))
        b.lathe(prof, q, seg=seg, mod=mod, crease=75, out=(0, 0, -0.2), uvo=(0, 0), squash=squash)
        if gills:
            m = 2 * round(seg * 0.75)
            b.lathe([(stalk_r, -lip * 0.2 - 0.05), (r * 0.55, -lip * 0.75 - 0.02), (r * 0.9, -lip * 0.75)], gill, seg=m, crease=20, flip=True, out=(0, 0, 9), squash=squash,
                    mod=lambda a, rr, z: (mod(a, rr, 0)[0], z + mod(a, rr, 0)[1] + (0.07 * r * (1 if round(a / tau * m) % 2 else 0) * (1 - abs(rr / r - 0.55)) if rr < r * 0.88 else 0)))
        for k in range(int(round(moss * 5))):
            a, rr = ph + 1.1 + k * 0.5, r * (0.35 + 0.13 * (k % 3))
            x, y = math.cos(a) * rr * squash[0], math.sin(a) * rr * squash[1]
            mound(b, r * (0.13, 0.09, 0.11)[k % 3], (x, y, cap_z(r, h, wave, ph, x, y)), MOSS, h=0.17, seg=9)
        for k in range(warts):
            t = (k + 0.5) / warts
            rr = r * (0.16 + 0.68 * math.sqrt(t))
            a = k * 2.39996 + ph
            x, y = math.cos(a) * rr * squash[0], math.sin(a) * rr * squash[1]
            e = 0.05
            zz = lambda x, y: cap_z(r, h, wave, ph, x, y)
            nrm = Vector((-(zz(x + e, y) - zz(x - e, y)) / (2 * e), -(zz(x, y + e) - zz(x, y - e)) / (2 * e), 1)).normalized()
            s = wr * (1.35, 0.7, 1.0, 0.5, 0.85)[k % 5] * (1.1 - 0.35 * rr / r)
            rot = Vector((0, 0, 1)).rotation_difference(nrm).to_euler()
            with b.at((x, y, zz(x, y) - 0.015), rot=[math.degrees(v) for v in rot]):
                if sticker:
                    price_sticker(b, s * 1.5, k)
                else:
                    b.lathe([(s, -0.08), (s * 0.82, s * 0.13), (0, s * 0.22)], wart, seg=10, crease=85, mod=lambda a, q, zz: (q * (1 + 0.09 * math.sin(2 * a + k) + 0.05 * math.sin(3 * a)), zz))


STICK_Y = P(M_CAP, '#f2c22e', alt='#e2a020', dirt=0, grad=(1, 1.04))
STICK_R = P(M_CAP, '#d23a28', dirt=0, grad=(1, 1), jit=0)


def price_sticker(b, r, k, txt=None):
    """A star-edged discount sticker, a little domed so it reads as stuck on."""
    n = 14
    b.lathe([(r, -0.02), (r, 0.035), (r * 0.9, 0.06), (0, 0.075)], STICK_Y, seg=n * 2, crease=30, mod=lambda a, q, z: (q * (1 if round(a / tau * n * 2) % 2 else 0.86), z))
    with b.at((0, 0, 0.075), rz=-45 + b.rnd.uniform(-14, 14), rot=(-90, 0, 0)):
        b.text(txt or ('½', '%', '2-4-1')[k % 3], r * (1.25 if not txt and k % 3 < 2 else 0.62), 0.02, STICK_R, bold=0.012 * r / 0.3)


def tin_chimney(b, loc, r=0.2, n=3, lean=0.05, smoke=True, labels=None):
    """A stove pipe made of food tins with both ends cut out."""
    x, y, z = loc
    hh = r * 2.1
    for i in range(n):
        lab = P(M_WOOD, (labels or LABELS)[(i + b.seed) % 5], dirt=0, jit=0.05, grad=(0.92, 1.06))
        with b.at((x + b.rnd.uniform(-lean, lean), y + b.rnd.uniform(-lean, lean), z + i * hh * 0.97), rot=(b.rnd.uniform(-4, 4), b.rnd.uniform(-4, 4), b.rnd.uniform(0, 90))):
            tin(b, r * (1 - 0.05 * i), hh, lab, TINM, seg=10, lid=False)
    zt = z + n * hh * 0.97
    with b.at((x, y, zt), rot=(9, -7, 0)):                                  # the last tin's lid, bent up as a cowl
        b.lathe([(r * 1.2, 0.13), (r * 1.22, 0.16), (0, 0.24)], TINM, seg=11, out=(0, 0, -2))
        for a in (0.5, 2.6, 4.7):
            b.beam((math.cos(a) * r * 0.8, math.sin(a) * r * 0.8, -0.05), (math.cos(a) * r * 0.9, math.sin(a) * r * 0.9, 0.16), 0.04, 0.02, TINM, bev=0)
    if smoke:
        b.disc(r * 0.8, (x, y, zt - 0.02), P('glow_warm', '#fff'), seg=9)


def toadstool(b, x, y, s, paint, z=0.0, lean=(0, 0), seg=9, warts=3):
    with b.at((x, y, z), rot=(lean[0], lean[1], b.rnd.uniform(0, 360)), scale=s):
        b.lathe([(0.17, -0.05), (0.12, 0.2), (0.1, 0.55), (0.13, 0.78)], STALK.but(dirt=0.2), seg=5)
        b.lathe([(0.1, 0.72), (0.42, 0.66), (0.48, 0.72), (0.4, 0.93), (0.22, 1.06), (0, 1.1)], paint, seg=seg, crease=80, out=(0, 0, 0.6))
        for k in range(warts):
            a = k * 2.4; q = 0.16 + 0.05 * k
            b.lathe([(0.07, 0), (0.05, 0.035), (0, 0.045)], WART, seg=6, loc=(math.cos(a) * q, math.sin(a) * q, 1.04 - q * q * 0.75), crease=80)


def bracket(b, a_deg, r0, z, w, d, t, paints, seg=10, droop=0.12):
    """A shelf fungus growing out of a trunk of radius r0 at angle a_deg: banded top, pale lip, porous belly."""
    band, mid, lipc = paints
    with b.at((0, 0, z), rz=a_deg):
        x0 = r0 - 0.12
        def f(u, k, zz, ph=b.rnd.random() * 6):
            a = math.pi * (u - 0.5)
            wob = 1 + 0.05 * math.sin(a * 7 + ph) + 0.03 * math.sin(a * 13)
            return (x0 + math.cos(a) * d * k * wob, math.sin(a) * w / 2 * (0.25 + 0.75 * k) * wob, zz - droop * k * k)
        for (k0, k1, z0, z1, pt) in ((0.0, 0.42, 0.12 * t, 0.0, band), (0.42, 0.74, 0.0, -0.02, mid), (0.74, 0.96, -0.02, -0.12, band.but(c=mix(band.c, mid.c, 0.3)))):
            b.surf(seg, 1, lambda u, v: f(u, k0 + (k1 - k0) * v, z0 + (z1 - z0) * v), pt, out='up', crease=85)
        ring = [(0.96, -0.12), (1.0, -0.12 - t * 0.35), (0.95, -0.12 - t * 0.8), (0.3, -0.12 - t * 1.15)]
        b.surf(seg, 3, lambda u, v: f(u, *ring[round(v * 3)]), lipc, out=(x0 + d * 0.3, 0, 0.2), crease=85)


BR_OCHRE = (P(M_CAP, '#a8602c', alt='#7e4424', dirt=0), P(M_CAP, '#d8953e', alt='#c07a30', dirt=0), P(M_CAP, '#f0dcae', alt='#d8b880', dirt=0, grad=(0.75, 1.05)))
BR_TEAL = (P(M_CAP, '#2c6f70', alt='#1f5560', dirt=0), P(M_CAP, '#5aa68c', alt='#3e8a80', dirt=0), P(M_CAP, '#f0e4bc', alt='#d8c490', dirt=0, grad=(0.75, 1.05)))


def root(b, a_deg, r0, r1, z0, w, paint=None, up=0.0, bend=0.0, seg=6, n=7):
    """A root running down the trunk and out over the ground."""
    a = math.radians(a_deg); c, s = math.cos(a), math.sin(a); tx, ty = -s, c
    pts = [(c * r0 * 0.93, s * r0 * 0.93, z0), (c * (r0 + 0.12), s * (r0 + 0.12), z0 * 0.5), (c * (r0 + (r1 - r0) * 0.45) + tx * bend * 0.4, s * (r0 + (r1 - r0) * 0.45) + ty * bend * 0.4, 0.14 + up), (c * r1 + tx * bend, s * r1 + ty * bend, -0.08)]
    b.tube(b.curve(pts, 3), lambda t: w * (1.0 - 0.72 * t), paint or BARK, seg=seg, caps=(False, False), crease=85, wob=0.05)


def porch(b, y, w=0.95, h=1.75, paint=RUSSET, z=0.0, front=-2.3, door_p=None, moss=0.0, hood=1.15, frame=TIMBER_L):
    """A little vestibule of root and stalk standing out from the wall, with its own cap over the door."""
    d = abs(front - y)
    pts = arch(w + 0.42, h + 0.25, 8)
    with b.at((0, front, z)):
        b.surf(len(pts) - 1, 2, lambda u, v: (pts[round(u * (len(pts) - 1))][0] * (1 + 0.12 * v), v * d, pts[round(u * (len(pts) - 1))][1] * (1 + 0.05 * v)), STALK, out=(0, d / 2, h / 2), crease=70, swap=True)
        # the face round the doorway
        inn = arch(w, h, 8)
        b.surf(len(pts) - 1, 1, lambda u, v: ((inn if v > .5 else pts)[round(u * (len(pts) - 1))][0], 0, (inn if v > .5 else pts)[round(u * (len(pts) - 1))][1]), STALK, out=(0, 1, 1), crease=70)
        with b.at((0, 0.02, 0.05)):
            door(b, door_p or DOOR, frame, IRONM, w=w, h=h, n=4, fr=0.15, window='glow_warm')
        if paint:
            cap(b, hood, 0.55, (0, 0.28, h + 0.22), paint, seg=16, rings=6, lip=0.13, warts=5, wr=0.17, wave=0.06, gills=False, stalk_r=0.3, tilt=(7, 0), moss=moss, squash=(1, 0.9))


def register(model):
    @model('bld_house_mosskin', dirt='#40422a')
    def _(b):
        # a plum toadstool: the cap is the roof, a frill is the eaves, food tins make the chimney
        ph = 0.9
        lob = lambda a, r, z: (r * (1 + 0.17 * max(0, 1 - z / 1.0) * (0.5 + 0.5 * math.cos(6 * a + ph)) + 0.03 * math.sin(3 * a)), z)
        b.lathe([(2.1, -0.05), (1.86, 0.22), (1.66, 0.65), (1.56, 1.3), (1.5, 2.1), (1.55, 2.8), (1.72, 3.2)], STALK, seg=30, mod=lob, crease=80)
        R, H, T = 2.72, 1.75, (9, -4)
        cap(b, R, H, (0, 0.06, 3.0), PLUM, stalk_r=1.55, seg=32, lip=0.3, warts=13, wr=0.36, wave=0.17, tilt=T, ph=0.4, moss=0.9)
        fr = 14                                                             # the frill round the stem
        b.lathe([(1.5, 2.62), (1.84, 2.52), (2.08, 2.18)], WART.but(c='#ead9b0', alt='#c79a86'), seg=fr * 2, crease=60, thick=0.05, out=(0, 0, 0),
                mod=lambda a, r, z: (r + 0.10 * (r - 1.5) * math.cos(fr * a), z + 0.07 * (r - 1.5) / 0.6 * math.cos(fr * a) + 0.08 * math.sin(3 * a)))
        porch(b, -1.4, front=-2.42, paint=RUSSET, hood=1.02)
        for sx in (-1, 1):                                                  # roots hugging the porch
            b.tube(b.curve([(sx * 1.3, -2.7, -0.08), (sx * 0.95, -2.5, 0.22), (sx * 0.82, -2.36, 0.9), (sx * 0.7, -2.3, 1.5), (sx * 0.72, -1.7, 2.0)], 4), lambda t: 0.19 * (1 - 0.55 * t), BARK, seg=7, caps=(False, False), crease=85, wob=0.05)
        b.lathe([(0.62, -0.05), (0.6, 0.1), (0.52, 0.13), (0, 0.13)], STONE, seg=10, loc=(0.0, -2.62, 0), squash=(1, 0.36), mod=lambda a, r, z: (r * (1 + 0.06 * math.sin(3 * a)), z), crease=40)
        for a, z in ((50, 1.55), (-52, 1.45), (112, 1.5), (180, 1.6), (246, 1.45)):
            with b.at((0, 0, z), rz=a):
                with b.at((0, -1.6, 0)):
                    round_window(b, 0.3, TIMBER_L, 'glow_warm', seg=11, t=0.11)
        for a, s, y in ((42, 1.0, -1.72), (208, 0.9, -1.6)):                  # dormers pushed up through the cap
            with b.at((0, 0.06, 3.0), rot=(T[0], T[1], 0)):
                with b.at((0, 0, 0), rz=a):
                    with b.at((0, y, 0.98), scale=s):
                        b.lathe([(0.48, -0.55), (0.44, 0.0), (0.46, 0.42)], STALK.but(dirt=0), seg=12)
                        with b.at((0, -0.43, 0.1)):
                            round_window(b, 0.26, TIMBER_L, 'glow_warm', seg=10, t=0.09)
                        cap(b, 0.74, 0.46, (0, 0, 0.44), RUSSET, seg=14, lip=0.12, warts=4, wr=0.13, wave=0.04, gills=False, tilt=(8, 0), rings=6)
        tin_chimney(b, (0.75, 0.95, 4.3), r=0.25, n=3)
        for x, y, r in ((-2.1, -1.1, 0.4), (2.2, 0.5, 0.42), (-1.75, 1.5, 0.45), (0.9, 2.15, 0.4)):
            mound(b, r, (x, y, 0), MOSS, h=0.2, seg=11)
        toadstool(b, 2.2, -1.1, 0.85, RUSSET); toadstool(b, 2.45, -0.6, 0.5, RUSSET, lean=(6, 10)); toadstool(b, -2.35, -0.45, 0.62, OCHRE, lean=(-5, -8)); toadstool(b, -1.4, 2.15, 0.75, RUSSET)
        b.beam((-1.62, -2.35, -0.05), (-1.58, -2.35, 0.95), 0.08, 0.08, TIMBER, bev=0.01)       # the letter box: a tin on a stick
        with b.at((-1.58, -2.58, 1.06), rot=(-90, 0, 0)):
            tin(b, 0.15, 0.42, P(M_WOOD, '#c8402e', dirt=0), TINM, seg=10)
        for k in range(8):                                                  # glow-spores under the edge
            a = tau * k / 8 + 0.3
            x, y, z = math.cos(a) * 2.36, math.sin(a) * 2.36 + 0.06, 2.62 - math.sin(a) * -0.32
            b.tube([(x, y, z + 0.2), (x, y, z)], 0.012, STALK, seg=3, caps=(False, False))
            drop(b, 0.09, (x, y, z - 0.06), P('glow_green', '#fff'))

    @model('bld_house_mosskin_b', dirt='#40422a')
    def _(b):
        # three toadstools in the punnet they were sold in: thin chip-wood walls, a price stake, best-before long gone
        W, D, H = 4.7, 4.3, 0.82
        CHIP = P(M_WOOD, '#c9a468', alt='#a98248', hi='#d8b97e', n=0.7, f=1.6, jit=0.1)
        for sx in (-1, 1):                                                  # punnet sides lean out, two slats and a rim
            for k, (z0, z1) in enumerate(((0.02, 0.34), (0.42, 0.72))):
                b.beam((sx * (W / 2 + z0 * 0.14), -D / 2 - z0 * .1, (z0 + z1) / 2), (sx * (W / 2 + z0 * 0.14), D / 2 + z0 * .1, (z0 + z1) / 2), 0.06, z1 - z0, CHIP, bev=0.015, seg=3, wob=0.03)
            b.beam((sx * (W / 2 + 0.12), -D / 2 - 0.16, H), (sx * (W / 2 + 0.12), D / 2 + 0.16, H), 0.16, 0.13, TIMBER, bev=0.03, seg=3, wob=0.03)
        for k, (z0, z1) in enumerate(((0.02, 0.34), (0.42, 0.72))):
            b.beam((-W / 2 - z0 * .1, D / 2 + z0 * 0.14, (z0 + z1) / 2), (W / 2 + z0 * .1, D / 2 + z0 * 0.14, (z0 + z1) / 2), 0.06, z1 - z0, CHIP, bev=0.015, seg=3, wob=0.03)
            for x0, x1 in ((-W / 2, -0.62), (0.62, W / 2)):
                b.beam((x0, -D / 2 - z0 * 0.14, (z0 + z1) / 2), (x1, -D / 2 - z0 * 0.14, (z0 + z1) / 2), 0.06, z1 - z0, CHIP, bev=0.015, seg=2, wob=0.03)
        b.beam((-W / 2 - 0.16, D / 2 + 0.12, H), (W / 2 + 0.16, D / 2 + 0.12, H), 0.16, 0.13, TIMBER, bev=0.03, seg=3, wob=0.03)
        for x0, x1 in ((-W / 2 - 0.16, -0.62), (0.62, W / 2 + 0.16)):
            b.beam((x0, -D / 2 - 0.12, H), (x1, -D / 2 - 0.12, H), 0.16, 0.13, TIMBER, bev=0.03, seg=2, wob=0.03)
        for sx in (-1, 1):
            for sy in (-1, 1):
                b.beam((sx * (W / 2 - 0.02), sy * (D / 2 - 0.02), -0.05), (sx * (W / 2 + 0.1), sy * (D / 2 + 0.1), H + 0.16), 0.2, 0.2, TIMBER, bev=0.04)
            b.beam((sx * 0.62, -D / 2, -0.05), (sx * 0.62, -D / 2 - 0.1, H + 0.12), 0.16, 0.16, TIMBER, bev=0.03)
        SOIL = P(M_MOSS, '#5d4a2e', alt='#43351f', up='#6f7f36', n=0.8, f=1.5, upk=0.95, grad=(0.8, 1.05), dirt=0)
        b.surf(9, 8, lambda u, v: ((u - .5) * W, (v - .5) * D, 0.5 + 0.22 * nz((u * W, v * D, 0), 0.9, 2) + 0.2 * math.exp(-((u - .42) ** 2 + (v - .6) ** 2) * 12) - (0.45 * sstep(0.45, 0.05, v) * sstep(0.16, 0.08, abs(u - .5)))), SOIL, out='up')
        # ramp through the gap
        for i in range(4):
            b.box((1.1, 0.3, 0.07), (0, -D / 2 - 0.36 + i * 0.3, 0.09 + i * 0.12), TIMBER, bev=0.015, axis='x', rot=(18, 0, b.rnd.uniform(-2, 2)))
        # the three
        def stalk(x, y, r, h, z=0.45, ph=0.0):
            b.lathe([(r * 1.45, 0), (r * 1.18, 0.3), (r, 0.9), (r * 0.96, h * 0.7), (r * 1.1, h + 0.15)], STALK, seg=22, loc=(x, y, z), crease=80, mod=lambda a, q, zz: (q * (1 + 0.1 * max(0, 1 - zz / 0.8) * math.cos(5 * a + ph) + 0.025 * math.sin(3 * a)), zz))
        stalk(-0.35, 0.55, 1.06, 2.5)
        cap(b, 2.15, 1.7, (-0.35, 0.55, 3.0), RUSSET, stalk_r=1.0, seg=30, lip=0.24, warts=11, wr=0.3, wave=0.13, tilt=(8, 5), ph=2.1, moss=0.8)
        stalk(1.35, -0.35, 0.72, 1.4)
        cap(b, 1.45, 0.95, (1.35, -0.35, 1.95), OCHRE, stalk_r=0.7, seg=24, lip=0.18, warts=8, wr=0.21, wave=0.08, tilt=(6, 12), ph=4.4)
        stalk(-1.62, -1.05, 0.45, 0.75)
        cap(b, 0.92, 0.6, (-1.62, -1.05, 1.3), OCHRE, stalk_r=0.42, seg=18, lip=0.12, warts=6, wr=0.15, wave=0.05, tilt=(4, -10), ph=1.0)
        with b.at((-0.02, 0, 0)):
            porch(b, -0.3, front=-1.18, paint=None, z=0.42, h=1.72)
        bracket(b, -90, 1.18, 2.42, 1.7, 0.85, 0.22, (RUSSET, RUSSET.but(c='#d47838', alt='#c05a30'), BR_OCHRE[2]), seg=14)
        for x, y, r, a, z in ((-0.35, 0.55, 1.05, -62, 1.9), (-0.35, 0.55, 1.05, 150, 1.9), (-0.35, 0.55, 1.05, 225, 2.1), (1.35, -0.35, 0.72, 25, 1.35), (1.35, -0.35, 0.72, 110, 1.3), (-1.62, -1.05, 0.45, -30, 0.95)):
            with b.at((x, y, z)):
                with on_wall(b, a, r * 0.98, 0):
                    round_window(b, 0.27 if r > .5 else 0.17, TIMBER_L, 'glow_warm', seg=10, t=0.09)
        with b.at((-0.35, 0.55, 3.0), rot=(8, 5, 0)):
            with b.at((0.55, -1.25, 0.95), rz=24):
                b.lathe([(0.4, -0.5), (0.37, 0.0), (0.38, 0.36)], STALK.but(dirt=0), seg=11)
                with b.at((0, -0.36, 0.08)):
                    round_window(b, 0.22, TIMBER_L, 'glow_warm', seg=9, t=0.08)
                cap(b, 0.62, 0.4, (0, 0, 0.38), OCHRE, seg=13, lip=0.1, warts=3, wr=0.12, wave=0.03, gills=False, rings=6)
        tin_chimney(b, (-1.1, 1.35, 4.2), r=0.22, n=3)
        # the price stake
        b.beam((2.0, -1.78, 0.3), (2.05, -1.85, 1.75), 0.09, 0.05, TIMBER_L, bev=0.01)
        with b.at((2.05, -1.9, 2.0), rot=(-8, 6, 24)):
            price_tag(b, 1.0, 0.56, num='3 for 2')
        toadstool(b, 0.95, 1.55, 0.7, OCHRE, z=0.55); toadstool(b, -1.9, 0.2, 0.5, RUSSET, z=0.55); toadstool(b, 1.9, 0.95, 0.42, RUSSET, z=0.55)
        for x, y, r in ((0.95, -1.6, 0.4), (-1.0, -1.7, 0.32), (1.5, 1.7, 0.4), (-1.9, 1.5, 0.45), (2.0, 0.5, 0.3)):
            mound(b, r, (x, y, 0.55), MOSS, h=0.2, seg=10)

    @model('bld_house_mosskin_c', dirt='#40422a')
    def _(b):
        # a felled giant's stump: rings for a roof, brackets for awnings, bottle ends for windows
        ph = 1.7
        def bark(a, r, z):
            fl = max(0, 1 - z / 1.3)
            rd = 0.045 * math.sin(13 * a + 2 * math.sin(z * 1.1)) + 0.03 * math.sin(23 * a + z)
            return r * (1 + 0.2 * fl * fl * (0.5 + 0.5 * math.cos(5 * a + ph)) + rd * (1 - 0.3 * fl)), z + (0 if z < 2.6 else rim(a) * (z - 2.6) / 0.5)
        def rim(a):
            return 0.18 * math.sin(2 * a + 0.6) + 0.13 * math.sin(5 * a) + 0.08 * math.sin(11 * a + 1) + 1.0 * math.exp(-((math.sin((a - 1.9) / 2)) ** 2) * 9)
        S = 42
        b.lathe([(2.32, -0.05), (2.12, 0.3), (1.98, 0.8), (1.9, 1.5), (1.9, 2.2), (1.95, 2.75), (1.97, 3.1)], BARK, seg=S, mod=bark, crease=62)
        b.lathe([(1.97, 3.1), (1.78, 3.12), (1.72, 2.95)], P(M_WOOD, '#d9b074', alt='#b98a50', dirt=0), seg=S, mod=lambda a, r, z: (bark(a, r, 3.1)[0], z + rim(a) * (1 if r > 1.75 else 0.35)), crease=40, out='up')
        # tree rings, a little dished
        for i in range(6):
            r1, r0 = 1.76 * (1 - i / 6), 1.76 * (1 - (i + 1) / 6)
            b.lathe([(r1, 2.98 - 0.02 * i), (r0, 2.97 - 0.02 * i)] if i < 5 else [(r1, 2.88), (0, 2.88)], HEART.but(c=('#cfa468', '#a9743c')[i % 2], alt=('#b98a50', '#8f5f30')[i % 2]), seg=20, out='up', mod=lambda a, r, z: (r * (1 + 0.03 * math.sin(3 * a + 1)), z + rim(a) * 0.3 * max(0, r / 1.76 - 0.5)))
        # brackets: over the door, over the windows, stepping round and up the back to the roof garden
        bracket(b, -90, 1.98, 2.62, 2.3, 0.92, 0.26, BR_OCHRE, seg=16)
        bracket(b, -30, 1.92, 2.05, 1.5, 0.7, 0.2, BR_OCHRE); bracket(b, -146, 1.92, 2.15, 1.6, 0.8, 0.2, BR_OCHRE)
        for i, a in enumerate((36, 72, 108, 146)):
            bracket(b, a, 1.92, 0.85 + 0.5 * i, 1.25, 0.72, 0.18, BR_OCHRE, seg=10)
        with b.at((0, -1.98, 0.05)):
            door(b, DOOR, TIMBER_L, IRONM, w=1.05, h=1.95, n=4, fr=0.17, window='glow_green')
        # bottle ends set in the bark
        BOT = P(M_WOOD, '#3f5a3a', dirt=0)
        for a, z, n in ((36, 1.35, 7), (-38, 1.4, 7), (112, 2.4, 4), (178, 1.6, 7), (240, 1.5, 7)):
            with on_wall(b, a, 1.88 if z > .9 else 2.0, z, tilt=-3):
                for k in range(n):
                    q = 0 if k == 0 else 1
                    x, zz = q * 0.34 * math.cos(tau * k / 6), q * 0.34 * math.sin(tau * k / 6)
                    with b.at((x, -0.03, zz)):
                        gl = ('glow_green', 'glow_warm', 'glow_green')[k % 3]
                        b.sweep(b.rect(0.05, 0.14, 0), [(math.cos(tau * i / 8) * 0.155, 0, math.sin(tau * i / 8) * 0.155) for i in range(9)], BOT, up=(0, -1, 0), caps=(False, False))
                        b.ngon([(math.cos(tau * i / 8) * 0.155, -0.04, math.sin(tau * i / 8) * 0.155) for i in range(8)], P(gl, '#fff'), out=(0, -1, 0))
        # the roof garden: a glass-lidded stair, a grove, tins, washing on a line
        toadstool(b, -0.75, 0.85, 1.75, PLUM, z=2.9, seg=18, warts=6, lean=(-4, -6)); toadstool(b, -1.25, 0.15, 1.0, PLUM, z=2.92, lean=(3, -12)); toadstool(b, 0.1, 1.35, 0.9, RUSSET, z=2.92)
        tin_chimney(b, (0.95, 0.55, 2.85), r=0.25, n=3)
        with b.at((0.35, -0.75, 2.88)):
            b.lathe([(0.46, 0), (0.46, 0.16), (0.38, 0.2)], TIMBER_L, seg=10, crease=30)
            b.lathe([(0.38, 0.18), (0.3, 0.36), (0, 0.44)], P('glow_green', '#fff'), seg=10)
            for k in range(5):
                a = tau * k / 5
                b.tube([(math.cos(a) * 0.39, math.sin(a) * 0.39, 0.18), (math.cos(a) * 0.31, math.sin(a) * 0.31, 0.38), (0, 0, 0.46)], 0.025, TIMBER_L, seg=4, caps=(False, False))
        for x, y, r in ((-1.2, -0.8, 0.5), (1.3, -0.3, 0.36), (0.9, 1.3, 0.5), (-0.6, -1.3, 0.35)):
            mound(b, r, (x, y, 2.93), MOSS, h=0.2, seg=10)
        for a, r in ((-60, 0.5), (20, 0.55), (165, 0.6), (250, 0.5)):
            q = math.radians(a)
            mound(b, r, (math.cos(q) * 2.3, math.sin(q) * 2.3, 0), MOSS, h=0.24, seg=10)
        for a, r1, w, bd in ((-52, 2.95, 0.3, 0.3), (-128, 2.95, 0.3, -0.3), (12, 2.85, 0.34, -0.4), (88, 2.8, 0.3, 0.3), (168, 2.85, 0.32, 0.4), (222, 2.8, 0.26, 0.2)):
            root(b, a, 1.95, r1, 0.95, w, bend=bd)
        toadstool(b, 1.7, -2.05, 0.75, RUSSET); toadstool(b, 2.05, -1.75, 0.45, RUSSET); toadstool(b, -2.3, -1.35, 0.6, OCHRE)
        b.lathe([(0.62, -0.05), (0.6, 0.12), (0.5, 0.15), (0, 0.15)], STONE, seg=10, loc=(0, -2.45, 0), squash=(1, 0.55), crease=40)

    def log_uv_bark(b, x0, x1, r, zc, paint, seg=26, nx=16, ph=0.0, squash=1.0):
        """A fallen trunk along x."""
        def f(u, v):
            a = tau * u + math.pi
            x = x0 + (x1 - x0) * v
            q = r * (1 + 0.035 * math.sin(9 * a + 1.5 * math.sin(x * 0.8 + ph)) + 0.02 * math.sin(17 * a + x) + 0.03 * math.sin(x * 1.3 + ph) + 0.05 * sstep(0.12, 0, min(v, 1 - v)))
            return (x, math.sin(a) * q, zc + math.cos(a) * q * squash)
        b.surf(seg, nx, f, paint, cu=True, out=((x0 + x1) / 2, 0, zc), crease=70, swap=True)

    def ring_end(b, r, sx, glow='glow_warm'):
        """The sawn end of a log in the local x-z plane facing -y: rings, a split, a round window."""
        rr = [1.0, 0.9, 0.78, 0.66, 0.54, 0.42]
        cols = ('#8a5c34', '#d8ab6a', '#b98548', '#d3a462', '#a97640')
        for i in range(5):
            b.surf(18, 1, lambda u, v: (lambda a, q: (math.cos(a) * q, -0.03 * i, math.sin(a) * q))(tau * u, r * (rr[i] + (rr[i + 1] - rr[i]) * v) * (1 + 0.02 * math.sin(3 * tau * u + 1))), HEART.but(c=cols[i], alt=None, jit=0.03), cu=True, out=(0, 5, 0), crease=80)
        with b.at((0, -0.16, 0)):
            round_window(b, r * 0.42, TIMBER_L, glow, seg=12, t=0.13, depth=0.2)

    @model('bld_store_mosskin', dirt='#40422a')
    def _(b):
        # the Returns Counter: a fallen trunk hollowed into a shop, a teal cap stuck all over with price stickers
        # over the door, a chute that takes anything back, and the compost bays where it all goes
        R, ZC = 1.95, 1.72
        log_uv_bark(b, -4.12, 4.12, R, ZC, BARK.but(up='#6f7f3a', upk=0.6), seg=26, nx=14, ph=0.6)
        for sx in (-1, 1):
            with b.at((sx * 4.13, 0, ZC), rz=90 * sx):
                ring_end(b, R * 0.98, sx)
        # moss and its garden along the back of the log
        for x, y, r in ((-3.3, 0.2, 0.8), (-2.3, -0.4, 0.55), (-3.7, -0.7, 0.4), (2.6, 0.3, 0.75), (3.6, -0.2, 0.6), (3.0, -0.9, 0.4)):
            mound(b, r, (x, y, ZC + math.sqrt(R * R - y * y) - 0.05), MOSS, h=0.26, seg=11)
        toadstool(b, -3.6, 0.35, 1.7, PLUM, z=3.45, seg=16, warts=6, lean=(-3, -10)); toadstool(b, -2.8, 0.75, 1.1, PLUM, z=3.3, lean=(-12, 6)); toadstool(b, 3.7, 0.4, 1.35, RUSSET, z=3.4, seg=14, warts=5, lean=(0, 10)); toadstool(b, 3.0, 0.8, 0.8, RUSSET, z=3.3)
        tin_chimney(b, (2.35, 0.35, 3.45), r=0.27, n=4)
        # skylights: jam-jar lids of green glass
        for x in (-1.9, 1.75):
            with b.at((x, -0.75, ZC + 1.72), rot=(24, 0, 0)):
                b.lathe([(0.44, -0.15), (0.44, 0.1), (0.36, 0.16)], TIMBER_L, seg=12, crease=30)
                b.lathe([(0.37, 0.12), (0.26, 0.26), (0, 0.32)], P('glow_green', '#fff'), seg=10)
                b.beam((-0.38, 0, 0.2), (0.38, 0, 0.2), 0.05, 0.24, TIMBER_L, bev=0); b.beam((0, -0.38, 0.2), (0, 0.38, 0.2), 0.05, 0.24, TIMBER_L, bev=0)
        # the entrance stalk and its cap
        with b.at((0, -1.5, 0)):
            b.lathe([(2.0, -0.05), (1.72, 0.3), (1.5, 0.9), (1.38, 1.8), (1.34, 2.8), (1.42, 3.7), (1.62, 4.1)], STALK, seg=28, crease=80, mod=lambda a, r, z: (r * (1 + 0.15 * max(0, 1 - z / 1.1) * (0.5 + 0.5 * math.cos(6 * a + 0.6)) + 0.03 * math.sin(3 * a)), z))
            cap(b, 3.05, 1.75, (0, 0.1, 3.95), TEAL, stalk_r=1.4, seg=34, lip=0.3, warts=9, wr=0.42, wave=0.17, tilt=(9, 3), ph=1.2, sticker=True, rim='#cfe0b0', moss=0.6)
            for a, z in ((-52, 2.55), (52, 2.5)):
                with on_wall(b, a, 1.36, z):
                    round_window(b, 0.3, TIMBER_L, 'glow_warm', seg=11, t=0.11)
        with b.at((0, -1.3, 0)):
            porch(b, -1.4, front=-2.35, paint=None, w=1.15, h=1.95)
        bracket(b, -90, 3.02, 2.75, 2.5, 1.0, 0.3, BR_TEAL, seg=16)
        b.lathe([(0.85, -0.05), (0.83, 0.12), (0.7, 0.16), (0, 0.16)], STONE, seg=11, loc=(0, -3.95, 0), squash=(1, 0.5), crease=40)
        # left: the counter cut into the log, under an awning of shelf fungus
        with b.at((-2.95, -1.82, 1.02)):
            arch_window(b, 1.9, 1.15, TIMBER, 'glow_warm', bars=(3, 0), sill=False, flat=0.45, t=0.14, depth=0.5)
            b.box((2.3, 0.75, 0.12), (0, -0.38, -0.06), TIMBER_L, bev=0.03, axis='x')
            for sx in (-0.9, 0.9):
                b.beam((sx, -0.62, -0.1), (sx, -0.2, -0.75), 0.11, 0.11, TIMBER, bev=0.02)
            produce(b, [RUSSET, OCHRE, WART], 7, (-0.95, -0.6, -0.35, -0.25), r=0.12, z=0.02)
            produce(b, [P(M_CAP, '#7a9a3a', dirt=0)], 6, (-0.1, -0.6, 0.3, -0.25), r=0.12, z=0.02)
            with b.at((0.75, -0.42, 0)):
                tin(b, 0.13, 0.26, P(M_WOOD, '#3f7fa0', dirt=0), TINM, seg=9)
        with b.at((-2.95, 0, 0)):
            bracket(b, -90, 1.85, 2.72, 2.7, 1.25, 0.3, BR_OCHRE, seg=16)
        # right: the returns chute
        with b.at((2.95, -1.86, 1.25)):
            ring = [(math.cos(tau * i / 14) * 0.62, 0, math.sin(tau * i / 14) * 0.52) for i in range(15)]
            b.ngon([(p[0], 0.0, p[2]) for p in ring[:-1]], DARK, out=(0, -1, 0))
            b.sweep(b.rect(0.24, 0.3, 0.07), ring, STALK.but(c='#e6c79a', alt='#d09a78', dirt=0), up=(0, -1, 0), caps=(False, False))
            b.surf(5, 5, lambda u, v: ((u - .5) * 0.9, 0.1 - 1.35 * v, -0.36 - 0.62 * v * v + 0.09 * math.cos(u * tau) + 0.05), P(M_CAP, '#c8566a', alt='#a83e58', dirt=0), out='up', thick=0.08)
            with b.at((0, -0.06, 0.98), rot=(8, 0, -3)):
                b.box((1.9, 0.08, 0.46), (0, 0, 0), TIMBER_L, bev=0.03, axis='x')
                with b.at((0, -0.05, 0)):
                    b.text('RETURNS', 0.4, 0.03, P(M_WOOD, '#5a2418', dirt=0), bold=0.01)
        for i, (x, y, rr) in enumerate(((3.75, -2.75, 12), (2.25, -2.95, -18))):                      # what came back today
            with b.at((x, y, 0), rz=rr):
                crate(b, TIMBER_L, 0.72, 0.56, 0.44, fill=P(M_MOSS, '#5d4a2e', dirt=0))
                toadstool(b, 0.1, 0.05, 0.42, (OCHRE, RUSSET)[i], z=0.3, warts=0); toadstool(b, -0.18, -0.08, 0.3, (OCHRE, RUSSET)[i], z=0.3, warts=0)
        for x, z, r in ((-2.4, 2.35, 0.34), (0, 2.55, 0.42), (2.4, 2.35, 0.34)):                 # windows over the bays
            with b.at((x, math.sqrt(R * R - (z - ZC) ** 2) - 0.02, z), rz=180, rot=(-14, 0, 0)):
                round_window(b, r, TIMBER_L, 'glow_warm', seg=11, t=0.12)
        with b.at((1.2, 0, 0)):
            bracket(b, 90, 1.88, 2.5, 1.3, 0.62, 0.2, BR_OCHRE, seg=9)
        # compost bays behind
        for i in range(4):
            x = -3.6 + i * 2.4
            for y in (2.2, 2.95, 3.7):
                b.box((0.13, 0.13, 1.05), (x, y, 0.5), TIMBER, bev=0.02, axis='z', caps=(False, True))
            for z in (0.24, 0.55, 0.86):
                b.box((0.07, 1.7, 0.24), (x, 2.95, z), TIMBER_L, bev=0.0, axis='y')
        for i in range(3):
            x = -2.4 + i * 2.4
            for z in (0.24, 0.55, 0.86):
                b.box((2.3, 0.07, 0.24), (x, 3.74, z), TIMBER_L, bev=0.0, axis='x')
            hh = (0.75, 0.55, 0.95)[i]
            mound(b, 1.02, (x, 2.85, 0.05), P(M_MOSS, ('#5b4326', '#6e6a30', '#4a3a24')[i], alt=('#7a5c34', '#8a5a34', '#5e7a34')[i], n=0.9, f=2.6, dirt=0), h=hh, seg=14, sq=(1, 0.78))
            for k in range(3):
                drop(b, 0.08, (x + b.rnd.uniform(-.5, .5), 2.8 + b.rnd.uniform(-.4, .4), hh * 0.86), P('glow_green', '#fff'))
        for a, r1, w, bd, x in ((-72, 1.2, 0.24, 0.2, 3.75), (252, 1.2, 0.24, -0.2, -3.75)):
            with b.at((x, -0.9, 0)):
                root(b, a, 0.4, r1, 0.7, w, bend=bd)

    @model('bld_store_mosskin_b', dirt='#40422a')
    def _(b):
        # the covered market: two tiers of sticker-spotted cap on a ring of stems, counters between them, lit gills
        N = 8
        b.lathe([(3.95, -0.05), (3.9, 0.14), (3.7, 0.2), (0, 0.22)], STONE.but(up='#6c7a44'), seg=30, crease=40, squash=(1, 0.94), mod=lambda a, r, z: (r * (1 + 0.02 * math.sin(5 * a)), z))
        b.lathe([(2.05, 0.1), (1.92, 0.6), (1.86, 1.8), (1.95, 3.2)], STALK.but(lo='#a89a68'), seg=26, crease=80)
        for i in range(N):
            a = tau * (i + 0.5) / N - math.pi / 2
            x, y = math.cos(a) * 3.05, math.sin(a) * 2.9
            b.tube(b.curve([(x * 1.08, y * 1.08, -0.05), (x, y, 0.5), (x * 0.99, y * 0.99, 1.8), (x * 1.06, y * 1.06, 3.3)], 3), [0.38, 0.33, 0.28, 0.25, 0.23, 0.22, 0.22, 0.24, 0.27, 0.32], STALK, seg=7, caps=(False, False), crease=85)
            b.lathe([(0.24, 0), (0.42, -0.06), (0.46, -0.16)], WART.but(c='#ead9b0'), seg=12, loc=(x * 1.02, y * 1.02, 2.5), thick=0.03, out=(x, y, 0), mod=lambda q, r, z: (r, z + 0.03 * math.cos(6 * q)))
        cap(b, 4.42, 1.75, (0, 0, 3.35), TEAL, stalk_r=1.9, seg=40, lip=0.34, warts=9, wr=0.4, wave=0.15, tilt=(4, 2), ph=2.6, sticker=True, rim='#cfe0b0', moss=1.0)
        b.lathe([(1.5, 4.5), (1.42, 5.0), (1.5, 5.55)], STALK.but(dirt=0), seg=18, crease=80)
        for i in range(7):
            with on_wall(b, 360 * i / 7 + 12, 1.42, 5.08):
                round_window(b, 0.27, TIMBER_L, 'glow_green', bars=False, seg=9, t=0.09)
        cap(b, 2.35, 1.2, (0, 0, 5.5), OCHRE, stalk_r=1.4, seg=28, lip=0.24, warts=9, wr=0.26, wave=0.1, tilt=(6, 4), ph=0.8, rim='#f0dcae')
        tin_chimney(b, (0.6, 0.75, 6.35), r=0.22, n=2)
        with b.at((0, -0.35, 0.18)):
            porch(b, -1.4, front=-1.75, paint=None, w=1.2, h=1.95)
        for a in (-52, 52, 104, 150, 210, 256):
            with on_wall(b, a, 1.88, 1.75):
                round_window(b, 0.34, TIMBER_L, 'glow_warm', seg=11, t=0.11)
        # counters between the stems, all but the way in
        goods = [RUSSET, P(M_CAP, '#8aa03c', dirt=0), OCHRE, P(M_CAP, '#8a4a8a', dirt=0), P(M_CAP, '#d8c8a0', dirt=0), RUSSET, P(M_CAP, '#6f8f3a', dirt=0)]
        for i in range(1, N):
            a = tau * i / N
            with b.at((math.sin(a) * 3.0, -math.cos(a) * 2.86, 0.18), rz=math.degrees(a)):
                b.box((1.75, 0.62, 0.1), (0, 0, 0.78), TIMBER_L, bev=0, axis='x', rot=(12, 0, 0))
                b.box((1.7, 0.08, 0.6), (0, -0.2, 0.36), TIMBER, bev=0, axis='x')
                produce(b, goods[i - 1], 5, (-0.75, -0.2, 0.7, 0.2), r=0.15, z=0.8, seg=6)
        for i in range(N):
            a = tau * (i + 0.0) / N - math.pi / 2
            x, y = math.cos(a) * 3.55, math.sin(a) * 3.4
            b.tube([(x, y, 3.2), (x, y, 2.75)], 0.013, STALK, seg=3, caps=(False, False)); drop(b, 0.13, (x, y, 2.66), P('glow_green', '#fff'), seg=7)
        with b.at((1.55, -3.55, 0.1), rz=14):                                # a tag the size of a door
            b.beam((0, 0, 0), (0, 0, 1.55), 0.1, 0.1, TIMBER, bev=0.02)
            with b.at((0, -0.08, 1.75)):
                price_tag(b, 1.15, 0.62, num='FRESH-ISH')
        for x, y, r in ((-3.4, -2.0, 0.5), (3.5, 1.8, 0.55), (-2.9, 2.7, 0.5)):
            mound(b, r, (x, y, 0.05), MOSS, h=0.25, seg=11)
        toadstool(b, -3.75, -2.35, 0.8, PLUM); toadstool(b, 3.9, 1.35, 0.7, RUSSET); toadstool(b, -3.35, 2.6, 0.9, PLUM)

    @model('bld_capital_mosskin', dirt='#40422a')
    def _(b):
        # the Mulch Halls: a stump older than the kingdom, terraces of shelf fungus, a grove for a crown, and a
        # returns desk where the ticket says you are next, in a manner of speaking
        ph = 0.5
        def rim(a):
            return 0.25 * math.sin(2 * a + 0.4) + 0.2 * math.sin(5 * a + 1) + 0.13 * math.sin(11 * a) + 1.25 * math.exp(-(math.sin((a - 2.3) / 2) ** 2) * 10) + 0.8 * math.exp(-(math.sin((a - 0.5) / 2) ** 2) * 16)
        def bark(a, r, z):
            fl = max(0, 1 - z / 2.2)
            rd = 0.045 * math.sin(15 * a + 2 * math.sin(z * 0.8)) + 0.028 * math.sin(27 * a + z) + 0.02 * math.sin(7 * a - z)
            return r * (1 + 0.24 * fl * fl * (0.5 + 0.5 * math.cos(6 * a + ph)) + rd * (1 - 0.3 * fl)), z + (0 if z < 5.4 else rim(a) * (z - 5.4) / 0.9)
        S = 46
        b.lathe([(3.2, -0.05), (2.95, 0.4), (2.72, 1.1), (2.6, 2.1), (2.55, 3.2), (2.58, 4.3), (2.66, 5.3), (2.72, 6.3)], BARK, seg=S, mod=bark, crease=62)
        b.lathe([(2.72, 6.3), (2.48, 6.32), (2.42, 5.6)], P(M_WOOD, '#d9b074', alt='#b98a50', dirt=0), seg=S, mod=lambda a, r, z: (bark(a, r, 3.1)[0], z + (rim(a) if r > 2.45 else 0)), crease=40, out='up')
        SO = P(M_MOSS, '#5d4a2e', alt='#6f7f36', n=0.9, f=1.1, dirt=0)
        b.lathe([(2.46, 5.6), (1.7, 5.72), (0.95, 5.62), (0.8, 5.5)], SO, seg=26, out='up', crease=80)
        # the pit in the middle, glowing with everything ever returned
        b.lathe([(0.98, 5.62), (0.98, 5.84), (0.8, 5.84), (0.78, 5.45)], TIMBER_L, seg=16, out='up', crease=30)
        b.lathe([(0.8, 5.5), (0.45, 5.62), (0, 5.68)], P('glow_green', '#fff'), seg=14, out='up')
        for i in range(9):
            a = i * 2.4; q = 0.12 + 0.07 * i
            with b.at((math.cos(a) * q, math.sin(a) * q, 5.66), rot=(b.rnd.uniform(-40, 40), b.rnd.uniform(-40, 40), i * 50)):
                tin(b, 0.09, 0.18, P(M_WOOD, LABELS[i % 5], dirt=0), TINM, seg=7) if i % 2 else b.box((0.2, 0.14, 0.12), (0, 0, 0), P(M_WOOD, LABELS[i % 5], dirt=0), bev=0)
        # terraces with rails, stepping round the trunk; small brackets are the stairs between them
        def terrace(a, z, w, d, br, posts=6):
            bracket(b, a, 2.55, z, w, d, 0.42, br, seg=15, droop=0.08)
            with b.at((0, 0, z), rz=a):
                pp = []
                for i in range(posts):
                    q = math.pi * ((i + 0.5) / posts - 0.5) * 0.94
                    x, y = 2.43 + math.cos(q) * d * 0.88, math.sin(q) * w / 2 * 0.92
                    b.beam((x, y, -0.1), (x, y, 0.5), 0.07, 0.07, TIMBER, bev=0.0)
                    pp.append((x, y, 0.46))
                b.tube(pp, 0.03, TIMBER_L, seg=4)
        terrace(-52, 2.95, 3.7, 1.45, BR_TEAL, 7); terrace(18, 4.55, 3.4, 1.35, BR_OCHRE, 6); terrace(-150, 3.7, 3.6, 1.4, BR_OCHRE, 7); terrace(110, 2.9, 3.7, 1.4, BR_TEAL, 7)
        for i in range(6):
            bracket(b, -26 + 9.5 * i, 2.56, 3.15 + 0.23 * i, 0.72, 0.62, 0.16, BR_OCHRE, seg=7)
        for i in range(5):
            bracket(b, -118 - 5 * i, 2.62, 1.0 + 0.5 * i, 0.8, 0.62, 0.16, BR_OCHRE, seg=7)
        # doors and windows on the terraces
        for a, z in ((-52, 2.95), (18, 4.55), (-150, 3.7), (110, 2.9)):
            with on_wall(b, a + 90, 2.62, z - 0.02):
                door(b, DOOR, TIMBER_L, IRONM, w=0.8, h=1.45, n=3, fr=0.13, window='glow_warm', straps=False)
            for da, dz in ((-24, 0.85), (24, 0.8)):
                with on_wall(b, a + 90 + da, 2.6, z + dz):
                    round_window(b, 0.27, TIMBER_L, 'glow_warm', seg=10, t=0.1)
        for a, z in ((36, 1.5), (-42, 1.55), (100, 1.4), (160, 1.6), (215, 1.5), (270, 1.6)):
            with on_wall(b, a, 2.74, z, tilt=-4):
                round_window(b, 0.36, TIMBER_L, 'glow_warm', seg=12, t=0.13)
        # the great door under two crossing roots
        with b.at((0, -2.78, 0.12)):
            door(b, DOOR, TIMBER_L, IRONM, w=1.9, h=2.45, n=6, fr=0.24)
        for sx in (-1, 1):
            b.tube(b.curve([(sx * 1.9, -3.75, -0.1), (sx * 1.45, -3.35, 0.4), (sx * 1.28, -3.0, 1.5), (sx * 0.9, -2.82, 2.6), (-sx * 0.15, -2.78, 2.98)], 4), lambda t: 0.34 * (1 - 0.6 * t), BARK, seg=8, caps=(False, False), crease=85, wob=0.06)
        for i, (y, w) in enumerate(((-3.1, 1.25), (-3.55, 1.05))):
            b.lathe([(w, -0.05), (w, 0.2 - 0.08 * i), (w * 0.92, 0.24 - 0.08 * i), (0, 0.24 - 0.08 * i)], STONE, seg=12, loc=(0, y, 0), squash=(1, 0.42), crease=40)
        with b.at((-0.55, -3.5, 3.35), rot=(-12, -4, 0)):                       # NOW SERVING
            b.box((2.7, 0.14, 0.98), (0, 0, 0), TIMBER, bev=0.05, axis='x')
            b.box((2.46, 0.04, 0.76), (0, -0.08, 0), P(M_WOOD, '#1f2418', dirt=0), bev=0.0, axis='x')
            with b.at((0, -0.11, 0.19)):
                b.text('NOW SERVING', 0.31, 0.015, P(M_WOOD, '#f0e4c0', dirt=0))
            with b.at((0, -0.11, -0.16)):
                b.text('0000003', 0.44, 0.02, P('glow_green', '#fff'))
        for sx in (-1, 1):
            b.tube([(-0.55 + sx * 1.1, -3.45, 3.8), (-0.5 + sx * 0.9, -2.7, 4.5)], 0.035, TIMBER_L, seg=4, caps=(False, False))
        # the crown: the elders' grove
        def big(x, y, z0, z1, r, h, paint, rs, ph, tilt, **k):
            b.tube(b.curve([(x * 0.75, y * 0.75, z0), (x * 0.95, y * 0.95, (z0 + z1) / 2), (x, y, z1 + 0.15)], 3), lambda t: rs * (1.25 - 0.45 * t + 0.25 * t * t), STALK.but(dirt=0), seg=12, caps=(False, False), crease=85)
            cap(b, r, h, (x, y, z1), paint, stalk_r=rs, ph=ph, tilt=tilt, **k)
        big(-0.75, 1.05, 5.5, 7.7, 2.5, 1.55, PLUM, 0.55, 0.4, (7, -5), seg=32, lip=0.26, warts=12, wr=0.34, wave=0.14, moss=0.6)
        big(1.55, 0.95, 5.5, 7.0, 1.5, 1.0, RUSSET, 0.36, 2.0, (4, 14), seg=22, lip=0.2, warts=8, wr=0.24, wave=0.09)
        big(-1.75, -0.55, 5.6, 6.6, 1.0, 0.7, OCHRE, 0.26, 3.0, (10, -14), seg=18, lip=0.14, warts=6, wr=0.17, wave=0.06, rings=7)
        with b.at((-0.75, 1.05, 0)):
            for a, z in ((-20, 7.0), (60, 6.9)):
                with on_wall(b, a, 0.55, z):
                    round_window(b, 0.2, TIMBER_L, 'glow_warm', seg=9, t=0.08)
        tin_chimney(b, (1.75, -0.75, 5.55), r=0.24, n=4)
        for x, y, r in ((0.4, -1.8, 0.5), (1.9, 0.1, 0.4), (-1.0, -1.6, 0.4), (0.7, 1.9, 0.5)):
            mound(b, r, (x, y, 5.62), MOSS, h=0.24, seg=10)
        # strings of spore lamps, roots, moss
        for (a0, z0), (a1, z1) in (((-100, 5.4), (-20, 5.6)), ((-20, 5.6), (60, 5.7)), ((130, 5.6), (215, 5.5))):
            A = [(math.cos(math.radians(a)) * 2.95, math.sin(math.radians(a)) * 2.95, z) for a, z in ((a0, z0), (a1, z1))]
            m = ((A[0][0] + A[1][0]) * 0.72, (A[0][1] + A[1][1]) * 0.72, (z0 + z1) / 2 - 0.3)
            L = b.curve([A[0], m, A[1]], 4)
            b.tube(L, 0.02, STALK, seg=3, caps=(False, False))
            for q in L[1:-1:1]:
                drop(b, 0.09, (q.x, q.y, q.z - 0.13), P('glow_green', '#fff'), seg=5)
        for a, r1, w, bd in ((-50, 4.3, 0.46, 0.5), (-130, 4.2, 0.46, -0.5), (5, 4.4, 0.5, -0.6), (62, 4.05, 0.42, 0.5), (118, 4.0, 0.44, -0.4), (182, 4.25, 0.5, 0.6), (222, 3.9, 0.36, 0.4)):
            root(b, a, 2.7, r1, 1.5, w, bend=bd, seg=8)
        for a, r, q in ((-70, 3.5, 0.6), (30, 3.4, 0.65), (92, 3.3, 0.6), (150, 3.4, 0.6), (205, 3.3, 0.6)):
            q2 = math.radians(a); mound(b, q, (math.cos(q2) * r, math.sin(q2) * r, 0), MOSS, h=0.3, seg=11)
        toadstool(b, 2.35, -2.75, 1.1, RUSSET, warts=5); toadstool(b, 2.85, -2.35, 0.65, RUSSET); toadstool(b, -2.6, -2.7, 0.9, PLUM, warts=5); toadstool(b, -3.3, 1.9, 1.0, OCHRE); toadstool(b, 3.1, 2.0, 0.9, PLUM)
