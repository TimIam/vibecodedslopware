# The Endgame is 3D, real look: the rider's horse (imported by riders.py; see there for how to run).
#
# A sturdy bay: brown coat, black points (mane, tail, lower legs), two white hind socks and a blaze, under a
# travelling saddle (blanket, girth, stirrups, a bedroll behind the cantle) and a plain bridle with reins.
# Same contract as the toon horse (blender/riders.py): armature `horse`, 14 bones, clips idle 2.4 s / gallop 0.4 s /
# death 1.5 s, an empty `seat` on the `saddle` bone, origin on the ground under the barrel, facing +X.

import math
from riders_kit import *  # noqa: F401,F403

HORSE_PAL = {
    'fur': '#95643c', 'fur_sock': '#cfc4ad', 'mane': '#33271f', 'hoof': '#4a4037', 'muzzle': '#4d3b31',
    'nostril': '#231a16', 'ear_in': '#5e4234', 'eye': '#1a130f',
    'eye_hi': ('#ffffff', {'emit': '#ffffff', 'emit_strength': 0.6}),
    'saddle': '#74492a', 'leather': '#6f4a2c', 'strap': '#5a3b26', 'cloth_trim': '#467c74', 'cloth_roll': '#8f7d5c',
    'brass': '#b08c48', 'iron': '#6a6d72',
}

# the barrel, back to front: (x, top, bottom, half-width, pinch of the top)
BARREL = [
    (-2.64, 4.30, 3.80, 0.26, 0.0),
    (-2.42, 4.74, 3.32, 0.68, 0.10),
    (-2.00, 5.00, 3.02, 0.95, 0.15),
    (-1.40, 5.03, 2.92, 1.02, 0.22),
    (-0.70, 4.88, 2.78, 1.07, 0.28),
    (0.00, 4.80, 2.64, 1.10, 0.32),
    (0.80, 4.84, 2.56, 1.08, 0.42),
    (1.40, 5.02, 2.60, 1.02, 0.55),
    (1.85, 5.08, 2.78, 0.95, 0.60),
    (2.25, 4.84, 3.10, 0.80, 0.42),
    (2.58, 4.40, 3.55, 0.42, 0.20),
]


def barrel(x):
    top, bot, hw, pinch = crom(BARREL, x)
    zc = bot + 0.47 * (top - bot)
    return zc, top - zc, zc - bot, hw, pinch


def barrel_ring(x, n=14, off=0.0, a0=None, a1=None):
    zc, up, dn, hw, pinch = barrel(x)
    return ring((x, 0, zc), Y, Z, hw + off, up + off, n=n, rv_dn=dn + off, p=2.25, pinch=pinch, a0=a0, a1=a1)


def barrel_pt(x, a, off=0.0):
    return barrel_ring(x, n=2, off=off, a0=a, a1=a)[0]


# the neck, chest to poll: (param, x, z, half-width, crest radius, throat radius)
NECK = [
    (0.00, 1.80, 4.05, 0.70, 1.02, 0.98),
    (0.25, 2.40, 4.52, 0.58, 0.84, 0.80),
    (0.50, 2.92, 5.13, 0.47, 0.67, 0.60),
    (0.75, 3.28, 5.77, 0.39, 0.54, 0.48),
    (1.00, 3.50, 6.28, 0.33, 0.43, 0.41),
]
NECK_REF = V((-1, 0, 0.6))


def neck_at(q):
    x, z, hw, rv, dn = crom(NECK, q)
    x2, z2 = crom(NECK, min(q + 0.02, 1.0))[:2]
    x1, z1 = crom(NECK, max(q - 0.02, 0.0))[:2]
    t = V((x2 - x1, 0, z2 - z1)).normalized()
    perp = V((-t.z, 0, t.x))
    return V((x, 0, z)), t, perp, hw, rv, dn


# the head, poll to lips, along HT from HA: (s, half-width, radius toward the forehead, radius toward the jaw)
HA = V((3.42, 0, 6.34))
HT = V((0.68, 0, -0.73)).normalized()
HU = V((0.73, 0, 0.68)).normalized()
HEAD = [
    (-0.14, 0.20, 0.20, 0.25),
    (0.08, 0.35, 0.33, 0.52),
    (0.40, 0.41, 0.36, 0.72),
    (0.75, 0.36, 0.31, 0.56),
    (1.10, 0.285, 0.27, 0.37),
    (1.45, 0.245, 0.25, 0.30),
    (1.70, 0.275, 0.26, 0.31),
    (1.90, 0.26, 0.22, 0.28),
    (2.02, 0.15, 0.12, 0.17),
]


def head_ring(s, n=10, off=0.0, a0=None, a1=None):
    hw, up, dn = crom(HEAD, s)
    return ring(HA + HT * s, Y, HU, hw + off, up + off, n=n, rv_dn=dn + off, p=2.5, a0=a0, a1=a1)


def head_pt(s, a, off=0.0):
    return head_ring(s, n=2, off=off, a0=a, a1=a)[0]


def head_nrm(s, a):
    return (head_pt(s, a, 0.2) - head_pt(s, a, 0.0)).normalized()


LEGS = {'FL': (1.76, 0.60), 'FR': (1.76, -0.60), 'HL': (-2.42, 0.64), 'HR': (-2.42, -0.64)}
KNEE, HOCK = 1.74, 1.92
HIP_H = (-1.75, 3.45)     # where the hind leg swings from (x, z)
SEAT_AT = V((-0.12, 0, 4.97))
HORSE_SCALE = 4.81 / 4.97   # modelled a touch large; scaled so the seat is 4.81 above the ground, as the toon horse's is


def build_horse():
    reset()
    bones = [
        ('root', (0, 0, 0), (0, 0, 1), None),
        ('body', (-0.6, 0, 3.9), (0.8, 0, 3.9), 'root'),
        ('neck', (2.2, 0, 4.45), (3.42, 0, 6.2), 'body'),
        ('head', (3.42, 0, 6.2), (4.7, 0, 4.95), 'neck'),
        ('tail', (-2.56, 0, 4.72), (-3.25, 0, 3.4), 'body'),
        ('saddle', (-0.12, 0, 4.9), (-0.12, 0, 5.55), 'body'),
    ]
    for n, (x, y) in LEGS.items():
        if n[0] == 'F':
            bones.append(('leg_' + n, (x - 0.02, y, 2.95), (x + 0.02, y, KNEE), 'body'))
            bones.append(('shin_' + n, (x + 0.02, y, KNEE), (x + 0.04, y, 0.1), 'leg_' + n))
        else:
            bones.append(('leg_' + n, (HIP_H[0], y, HIP_H[1]), (-2.50, y, HOCK), 'body'))
            bones.append(('shin_' + n, (-2.50, y, HOCK), (x, y, 0.1), 'leg_' + n))
    ao = make_armature('horse', bones)
    k = Kit(HORSE_PAL)

    def dapple(co):
        return 1.0 + 0.05 * math.sin(co.x * 2.3 + co.z * 1.7) * math.sin(co.y * 3.1 + co.x * 0.9)

    # ---- barrel
    k.loft([barrel_ring(x) for x in (-2.64, -2.42, -2.0, -1.4, -0.7, 0.0, 0.8, 1.4, 1.85, 2.25, 2.56)], 'fur', 'body',
           soft='body', tint=dapple)

    # ---- neck
    neckw = chain(['body', (0.30, 0.22), 'neck', (1.02, 0.10), 'head'], axis=along((1.8, 0, 4.1), (3.5, 0, 6.28)))
    k.tube([(r[1], 0, r[2]) for r in NECK], [(r[3], r[4], r[5]) for r in NECK], 'fur', neckw, n=10, ref=NECK_REF,
           p=2.2, soft='body', tint=dapple)

    # ---- head: the skull in `fur`, the nose and lips in `muzzle`, sharing a ring
    def face(co):
        s = (co - HA).dot(HT)
        return lerp(1.0, 0.72, sstep((s - 0.9) / 0.6))
    k.loft([head_ring(s) for s in (-0.14, 0.08, 0.40, 0.75, 1.10, 1.45)], 'fur', 'head', cap1=None, soft='body',
           tint=face, closed=False)
    k.loft([head_ring(s) for s in (1.45, 1.70, 1.90, 2.02)], 'muzzle', 'head', cap0=None, soft='body', closed=False)
    for s in (1, -1):
        # the flat round cheek, the brow over the eye
        k.ball(head_pt(0.46, 90 - 118 * s, -0.10), (0.30, 0.10, 0.32), 'fur', 'head', rot=(0, 47, 0), seg=(8, 5),
               soft='body')
        ep = head_pt(0.50, 90 - 66 * s, -0.035)
        k.ball(ep, (0.085, 0.07, 0.085), 'eye', 'head', seg=(6, 4), cull=False)
        k.ball(ep + HU * 0.075 + HT * -0.01, (0.15, 0.085, 0.07), 'fur', 'head', rot=(0, 47, 0), seg=(6, 4), soft='body')
        k.ball(ep, (0.085, 0.07, 0.085), 'eye_hi', 'head', on=((0.35, 0.8 * s, 0.42), 14), cull=False)
        # nostrils: dark commas on the front corners of the nose
        k.ball(head_pt(1.86, 90 - 52 * s, -0.005), (0.075, 0.05, 0.10), 'nostril', 'head', rot=(0, 47, 18 * s), seg=(6, 4),
               cull=False)
        # ears: pricked, cupped forward and out
        eb = HA + HT * 0.0 + HU * 0.30 + Y * (0.2 * s)
        ed = V((0.10, 0.16 * s, 1.0)).normalized()
        facing = V((0.75, 0.66 * s, 0))
        k.tube([eb - ed * 0.08, eb + ed * 0.14, eb + ed * 0.34, eb + ed * 0.50], [(0.09, 0.08), (0.135, 0.07), (0.10, 0.05), (0.045, 0.03)],
               'fur', 'head', n=6, ref=facing, cap1=eb + ed * 0.6, soft='body')
        k.tube([eb + ed * 0.10 + facing * 0.045, eb + ed * 0.30 + facing * 0.04], [(0.075, 0.03), (0.055, 0.02)],
               'ear_in', 'head', n=5, ref=facing, cap0=eb + ed * 0.02 + facing * 0.04, cap1=eb + ed * 0.47 + facing * 0.02)
    # the blaze: a white star on the forehead running down the nose
    rows = []
    for s, wd in ((0.22, 6), (0.40, 15), (0.62, 8), (0.95, 6), (1.25, 7), (1.44, 9)):
        rows.append([head_pt(s, 90 + wd * j / 2, 0.012) for j in (-2, -1, 0, 1, 2)])
    k.sheet(rows, 0.03, 'fur_sock', 'head', cull=False, closed=False)

    # ---- legs
    def leg(n, s):
        x0, y0 = LEGS[n][0], abs(LEGS[n][1])
        ys = lambda y: y * s
        if n[0] == 'F':
            w = chain(['shin_' + n, (KNEE, 0.17), 'leg_' + n, (3.30, 0.42), 'body'])
            rows = [(4.45, 1.50, 0.56, 0.45, 0.22), (4.05, 1.62, 0.66, 0.64, 0.36), (3.55, 1.80, 0.70, 0.66, 0.40),
                    (3.05, 1.74, 0.68, 0.54, 0.36), (2.70, 1.74, 0.63, 0.42, 0.31), (2.30, 1.76, 0.61, 0.32, 0.26),
                    (1.98, 1.76, 0.60, 0.25, 0.22), (KNEE, 1.78, 0.60, 0.28, 0.245), (1.54, 1.77, 0.60, 0.205, 0.19),
                    (1.10, 1.76, 0.60, 0.175, 0.15), (0.74, 1.74, 0.60, 0.23, 0.19), (0.52, 1.79, 0.60, 0.175, 0.165),
                    (0.36, 1.86, 0.60, 0.235, 0.215)]
            k.limb([((x, ys(y), z), rx, ry) for z, x, y, rx, ry in rows], 'fur', w, n=10, soft='body', tint=dapple)
            hx = 1.86
        else:
            w = chain(['shin_' + n, (HOCK, 0.17), 'leg_' + n, (3.70, 0.50), 'body'])
            rows = [(4.70, -1.62, 0.52, 0.60, 0.22), (4.25, -1.72, 0.66, 0.84, 0.38), (3.75, -1.72, 0.70, 0.90, 0.44),
                    (3.30, -1.68, 0.70, 0.78, 0.40), (2.90, -1.90, 0.66, 0.54, 0.33), (2.45, -2.20, 0.64, 0.38, 0.26),
                    (2.12, -2.42, 0.64, 0.28, 0.215), (HOCK, -2.50, 0.64, 0.30, 0.225), (1.70, -2.47, 0.64, 0.215, 0.185),
                    (1.15, -2.43, 0.64, 0.185, 0.15)]
            sock = [(1.15, -2.43, 0.64, 0.185, 0.15), (0.74, -2.41, 0.64, 0.23, 0.19), (0.52, -2.35, 0.64, 0.175, 0.165),
                    (0.36, -2.28, 0.64, 0.235, 0.215)]
            k.limb([((x, ys(y), z), rx, ry) for z, x, y, rx, ry in rows], 'fur', w, n=10, soft='body', tint=dapple,
                   cap1=None, closed=False)
            k.limb([((x, ys(y), z), rx, ry) for z, x, y, rx, ry in sock], 'fur_sock', w, n=10, soft='body', cap0=None,
                   closed=False)
            hx = -2.28
        # hoof: a short flared cone, hard-edged, a little longer at the toe
        k.limb([((hx, ys(y0), 0.40), 0.245, 0.225), ((hx + 0.03, ys(y0), 0.2), 0.30, 0.26), ((hx + 0.07, ys(y0), 0.0), 0.36, 0.30)],
               'hoof', 'shin_' + n, n=8, cap1='flat', sharp=40)
        # the feather at the back of the fetlock
        fx = (1.74 if n[0] == 'F' else -2.41) - 0.17
        k.lock([(fx, ys(y0), 0.84), (fx - 0.06, ys(y0), 0.66), (fx - 0.03, ys(y0), 0.46)], 0.09, 0.07, 'mane', 'shin_' + n,
               n=4, ref=X)
    for n in LEGS:
        leg(n, 1 if n[1] == 'L' else -1)

    # ---- mane: a ridge along the crest, long locks down the left side, short ones over the right, a forelock
    crest = []
    for q in (0.14, 0.32, 0.5, 0.68, 0.86, 0.99):
        c, t, perp, hw, rv, dn = neck_at(q)
        crest.append(c + perp * (rv + 0.02))
    k.tube(crest, [(0.10, 0.10)] * 2 + [(0.11, 0.12)] * 3 + [(0.08, 0.08)], 'mane', neckw, n=5, ref=NECK_REF)

    def mane_lock(q, s, L, wd, layer):
        c, t, perp, hw, rv, dn = neck_at(q)
        pts = []
        for d in (0.0, 0.16 * L + 0.05, 0.50 * L, 0.80 * L, L):
            e = max(-1.0, min(1.0, (rv - d) / rv))
            yy = hw * math.sqrt(max(0.0, 1 - e * e))
            out = 0.05 + 0.05 * layer + (0.06 * (d / L) ** 3)       # the tip lifts off the neck a little
            pts.append(c + perp * (rv + 0.03 - d) + Y * (s * (yy + out)) - t * ((0.10 + 0.22 * layer) * d))
        k.lock(pts, wd, 0.11, 'mane', neckw, n=5, ref=Y * s + perp * 0.4)
    for i, q in enumerate((0.16, 0.23, 0.30, 0.37, 0.44, 0.51, 0.58, 0.65, 0.72, 0.79, 0.86, 0.92, 0.98)):
        mane_lock(q, 1, 0.92 + 0.16 * math.sin(i * 2.1) - 0.3 * max(0.0, q - 0.75) / 0.25, 0.17, i % 2)
    for i, q in enumerate((0.20, 0.34, 0.48, 0.62, 0.76, 0.90)):
        mane_lock(q, -1, 0.40 + 0.10 * math.sin(i * 1.7), 0.17, i % 2)
    for dy, L in ((0.07, 0.62), (-0.08, 0.5)):
        k.lock([HA + HT * -0.06 + HU * 0.36 + Y * dy * 0.5, head_pt(0.14, 90 - dy * 150, 0.06),
                head_pt(0.14 + L * 0.5, 90 - dy * 190, 0.05), head_pt(0.14 + L, 90 - dy * 150, 0.03)],
               0.15, 0.07, 'mane', 'head', n=5, ref=HU)

    # ---- tail: a dock and a full fall of heavy locks
    spine = [(-2.56, 4.74), (-2.90, 4.60), (-3.17, 3.95), (-3.24, 3.05), (-3.17, 2.15), (-3.06, 1.42)]
    tailw = chain(['tail', (-2.62, 0.12), 'body'], axis='x')
    for ox, oy, lf, wd in ((-0.12, 0.0, 1.0, 0.27), (0.02, 0.24, 0.93, 0.22), (0.02, -0.24, 0.88, 0.22),
                           (0.18, 0.12, 0.80, 0.20), (0.18, -0.13, 0.84, 0.20), (-0.04, 0.0, 0.62, 0.28)):
        pts = []
        for i, (x, z) in enumerate(spine):
            wk = (0.15, 0.6, 1.0, 1.15, 1.0, 0.5)[i]
            pts.append(V((x + ox * wk + 0.06 * math.sin(i * 1.9 + oy * 9), oy * wk, 4.74 - (4.74 - z) * lf)))
        k.lock(pts, wd, 0.21, 'mane', tailw, n=6, ref=V((-1, oy * 2.0, 0.15)))

    # ---- tack
    def drape(xs, span, off_out, off_in, n, m, w, **kw):
        secs = []
        for x in xs:
            a0, a1 = span(x)
            oo = off_out(x) if callable(off_out) else off_out
            secs.append(barrel_ring(x, n=n, off=oo, a0=a1, a1=a0) + barrel_ring(x, n=n, off=off_in, a0=a0, a1=a1))
        kw.setdefault('sharp', 55)
        return k.loft(secs, m, w, 'flat', 'flat', **kw)

    # the blanket, a darker band along its hems
    def hem(co):
        zc = barrel(co.x)[0]
        edge = min(abs(co.x + 1.02), abs(co.x - 0.94))
        return 0.72 if (co.z < zc - 0.22 or edge < 0.12) else 1.0
    drape((-1.02, -0.62, -0.12, 0.40, 0.94), lambda x: (-24, 204), 0.085, 0.015, 11, 'cloth_trim', 'body', tint=hem)
    # the saddle: a dished seat rising to the cantle behind and the pommel in front, flaps down both sides
    seat_off = lambda x: crom([(-0.84, 0.46), (-0.66, 0.40), (-0.34, 0.185), (0.08, 0.165), (0.40, 0.25), (0.62, 0.38)], x)[0]
    seat_span = lambda x: (90 - lerp(50, 32, sstep((x + 0.2) / 0.8)), 90 + lerp(50, 32, sstep((x + 0.2) / 0.8)))
    drape((-0.84, -0.66, -0.34, 0.08, 0.40, 0.62), seat_span, seat_off, 0.07, 7, 'saddle', 'saddle')
    for s in (1, -1):
        flap = (lambda x, s=s: (90 - s * 62, 90 - s * (112 - 22 * abs(x) / 0.5)))
        drape((-0.50, -0.20, 0.14, 0.50), flap, 0.135, 0.07, 6, 'saddle', 'saddle', tint=0.9)
    k.ball((0.66, 0, barrel(0.66)[0] + barrel(0.66)[1] + 0.42), (0.09, 0.11, 0.09), 'brass', 'saddle', seg=(6, 4))
    # the girth
    k.loft([barrel_ring(0.50, off=0.045), barrel_ring(0.72, off=0.045)], 'strap', 'body', None, None, closed=False,
           cull=False)
    # stirrups on their leathers
    for s in (1, -1):
        top = barrel_pt(0.12, 90 - s * 74, 0.15)
        iron = V((0.16, 1.07 * s, 2.72))
        k.strap([top, (top + iron) / 2 + V((0, 0.05 * s, 0)), iron + V((0, 0, 0.2))], Y * s, 0.10, 0.03, 'strap', 'saddle')
        k.torus(iron, X, 0.17, 0.032, 'iron', 'saddle', seg=(8, 4), squash=1.1)
    # a bedroll strapped behind the cantle
    bz = barrel(-1.04)[0] + barrel(-1.04)[1] + 0.27
    roll = lambda co: 0.6 if abs(abs(co.y) - 0.42) < 0.06 else (0.85 + 0.15 * math.sin(co.y * 9))
    k.tube([(-1.04, -0.78, bz), (-1.04, -0.70, bz), (-1.04, 0.0, bz + 0.02), (-1.04, 0.70, bz), (-1.04, 0.78, bz)],
           [0.12, 0.21, 0.22, 0.21, 0.12], 'cloth_roll', 'body', n=8, ref=Z, tint=roll)

    # the bridle: noseband, browband, crownpiece and throat-lash, cheek pieces, bit rings, reins
    k.loft([head_ring(1.34, off=0.022), head_ring(1.46, off=0.022)], 'strap', 'head', None, None, closed=False, cull=False)
    k.loft([head_ring(-0.02, off=0.03), head_ring(0.09, off=0.03)], 'strap', 'head', None, None, closed=False, cull=False)
    k.loft([head_ring(0.20, n=7, off=0.026, a0=8, a1=172), head_ring(0.29, n=7, off=0.026, a0=8, a1=172)], 'strap', 'head',
           None, None, closed=False, cull=False)
    reinw = chain(['body', (1.95, 0.35), 'neck', (3.72, 0.3), 'head'], axis='x')
    for s in (1, -1):
        ang = lambda sv: 90 - s * lerp(78, 104, sv / 1.62)
        ss = (0.05, 0.45, 0.9, 1.3, 1.62)
        k.strap([head_pt(sv, ang(sv), 0.024) for sv in ss], [head_nrm(sv, ang(sv)) for sv in ss], 0.075, 0.022, 'strap', 'head')
        bit = head_pt(1.68, 90 - s * 108, 0.05)
        k.torus(bit, Y, 0.075, 0.02, 'brass', 'head', seg=(6, 3))
        pts = [bit + V((-0.05, 0.02 * s, 0)), V((4.02, 0.42 * s, 4.98)), V((3.25, 0.52 * s, 4.93)), V((2.55, 0.55 * s, 5.12)),
               V((1.95, 0.42 * s, 5.26)), V((1.35, 0.20 * s, 5.22)), V((0.80, 0.07 * s, 5.26))]
        k.strap(pts, [Y * s] * 4 + [(Y * s + Z).normalized(), Z, Z], 0.07, 0.024, 'strap', reinw)

    def grade(co, n, m):
        g = 1.0
        if m == 'fur':                       # black points: the lower legs shade to near black
            g *= lerp(0.6, 1.0, sstep((co.z - 1.55) / 0.95))
            g *= 1.0 + 0.05 * max(0.0, n.z)  # sun on the back
            if co.z > 2.6 and n.z < -0.3:    # the belly a touch paler
                g *= 1.06
        if m in ('fur', 'fur_sock', 'hoof', 'mane'):
            d = lerp(0.80, 1.0, sstep(co.z / 0.9))     # dust on the feet
            return (g * d, g * d * 0.99, g * d * 0.97)
        if m in ('saddle', 'leather', 'strap'):
            g *= 0.9 + 0.1 * max(0.0, n.z)
        return g

    me_ob = assemble('horse', k, ao, grade=grade, ao_dist=2.4, ao_strength=0.6)
    scale_rig(ao, me_ob, HORSE_SCALE)
    seat = marker('seat', ao, 'saddle', SEAT_AT * HORSE_SCALE)
    horse_clips(ao)
    report('horse', ao, me_ob)
    return ao, me_ob, seat


def horse_clips(ao):
    hoof_pts = {}
    for n, (x, y) in LEGS.items():
        hx = 1.86 if n[0] == 'F' else -2.28
        hoof_pts[n + '_toe'] = ('shin_' + n, V((hx + 0.36, y, 0.0)) * HORSE_SCALE)
        hoof_pts[n + '_heel'] = ('shin_' + n, V((hx - 0.2, y, 0.0)) * HORSE_SCALE)

    joint_pts = dict(hoof_pts)
    for n, (x, y) in LEGS.items():
        joint_pts[n + '_knee'] = ('leg_' + n, V((x + 0.26, y, KNEE - 0.1) if n[0] == 'F' else (-2.76, y, HOCK)) * HORSE_SCALE)

    def low(spec, pts=None):
        return min(p.z for p in posed(ao, spec, pts or hoof_pts).values())

    # ---- idle: breathing, a slow reach down to graze and back, a look round, tail swish (2.4 s loop)
    def idle(t):
        g = seq(t, [(0, 0), (0.15, 0), (0.4, 1), (0.6, 1), (0.85, 0), (1, 0)])
        return {
            'body': {'t': (0, 0, 0.03 * S(t * 2))},
            'neck': {'r': [('y', 46 * g + 2 * S(t * 2))]},
            'head': {'r': [('y', 16 * g + 3 * g * S(t * 6)), ('z', 7 * S(t, 0.1) * (1 - g))]},
            'tail': {'r': [('z', 16 * S(t * 2, 0.2)), ('y', 4 + 4 * S(t, 0.3))]},
            'leg_FL': {'r': [('y', -5 * g)]}, 'leg_FR': {'r': [('y', 3 * g)]},
        }
    clip(ao, 'idle', 72, idle)

    # ---- gallop: hind, hind, fore, fore, then all four off the ground, gathered (0.4 s loop). Each leg: a short
    # straight stance sweeping back, then folded and thrown forward. The root height is fitted so the lowest hoof
    # stands on the ground while any leg is in its stance, with a small flight in between.
    PH = {'HL': 0.0, 'HR': 0.10, 'FL': 0.36, 'FR': 0.46}
    ST = 0.27

    def legs_at(t):
        out = {}
        for n, p0 in PH.items():
            ph = (t - p0) % 1.0
            if n[0] == 'F':
                A = seq(ph, [(0, 30), (ST, -36), (0.52, -14), (0.80, 40), (1.0, 30)])
                K = seq(ph, [(0, 0), (ST - 0.02, 4), (0.50, 96), (0.72, 64), (0.93, 4), (1.0, 0)])
                out['leg_' + n] = {'r': [('y', -A)]}
                out['shin_' + n] = {'r': [('y', K)]}
            else:
                A = seq(ph, [(0, 34), (ST, -30), (0.58, 0), (0.84, 40), (1.0, 34)])
                K = seq(ph, [(0, 10), (0.13, 18), (ST, 2), (0.56, 74), (0.80, 46), (1.0, 10)])
                out['leg_' + n] = {'r': [('y', -A)]}
                out['shin_' + n] = {'r': [('y', -K)]}
        return out

    def gallop_base(t):
        out = {
            'body': {'r': [('y', -5.5 * C(t, 0.13))]},
            'neck': {'r': [('y', 15 + 6 * C(t, 0.16))]},
            'head': {'r': [('y', -13 - 4 * C(t, 0.2))]},
            'tail': {'r': [('y', 46 + 9 * S(t, 0.5)), ('z', 5 * S(t * 2))]},
            'saddle': {},
        }
        out.update(legs_at(t))
        return out

    N = 12
    grounded = [any(((f / N - p0) % 1.0) <= ST + 1e-6 for p0 in PH.values()) for f in range(N)]
    dz = [(-low(gallop_base(f / N)) if grounded[f] else None) for f in range(N)]
    air = {}
    for f in range(N):          # the flight: carry the height across the gap, with a little rise
        if dz[f] is None:
            a = f
            while dz[a % N] is None:
                a -= 1
            b = f
            while dz[b % N] is None:
                b += 1
            u = (f - a) / (b - a)
            air[f] = lerp(dz[a % N], dz[b % N], u) + 0.22 * math.sin(math.pi * u)
    dz = [air.get(f, d) for f, d in enumerate(dz)]
    for f in range(N):          # never under the ground
        dz[f] = max(dz[f], -low(gallop_base(f / N)) + 0.0)
    dz = [(dz[(f - 1) % N] + 2 * dz[f] + dz[(f + 1) % N]) / 4 for f in range(N)]
    for f in range(N):
        dz[f] = max(dz[f], -low(gallop_base(f / N)))

    def gallop(t):
        f = int(round(t * N)) % N
        return merge(gallop_base(t), {'root': {'t': (0, 0, dz[f])}})
    clip(ao, 'gallop', N, gallop)
    print('[riders] horse gallop root heights', ['%.2f' % d for d in dz])

    # ---- death: throws its head up, the legs give, it goes down on its side and lies still (1.5 s, holds)
    stand = idle(0)
    rear = {'neck': {'r': [('y', -26)]}, 'head': {'r': [('y', -22)]}, 'tail': {'r': [('y', 30)]},
            'body': {'r': [('y', -4)]},
            'leg_FL': {'r': [('y', -24)]}, 'shin_FL': {'r': [('y', 55)]}}
    buckle = {'body': {'r': [('x', 12), ('y', 9)]}, 'neck': {'r': [('y', 26)]},
              'head': {'r': [('y', 18)]}, 'tail': {'r': [('y', 20)]},
              'leg_FL': {'r': [('y', -58)]}, 'shin_FL': {'r': [('y', 124)]},
              'leg_FR': {'r': [('y', -48)]}, 'shin_FR': {'r': [('y', 112)]},
              'leg_HL': {'r': [('y', -34)]}, 'shin_HL': {'r': [('y', -74)]},
              'leg_HR': {'r': [('y', -26)]}, 'shin_HR': {'r': [('y', -60)]}}
    buckle['root'] = {'t': (0, 0, -low(buckle, joint_pts))}
    side = {'root': {'r': [('x', 86)], 't': (0, 0, 1.0 * HORSE_SCALE)}, 'neck': {'r': [('y', 34), ('x', 8)]},
            'head': {'r': [('y', -6), ('x', 6)]}, 'tail': {'r': [('y', 26), ('x', -10)]},
            'leg_FL': {'r': [('y', -22)]}, 'shin_FL': {'r': [('y', 34)]},
            'leg_FR': {'r': [('y', -36)]}, 'shin_FR': {'r': [('y', 52)]},
            'leg_HL': {'r': [('y', -12)]}, 'shin_HL': {'r': [('y', -26)]},
            'leg_HR': {'r': [('y', -26)]}, 'shin_HR': {'r': [('y', -40)]}}
    clip(ao, 'death', 45, [(0, stand), (9, rear), (22, buckle), (34, side),
                           (38, merge(side, {'root': {'t': (0, 0, 0.1)}})), (45, side)], loop=False)
