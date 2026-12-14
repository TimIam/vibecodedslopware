# The Endgame is 3D, real look: the farm cart and the horse that pulls it (Level 4, critter `cart`).
#
# Imported and run by critters_people.py (see there). Writes critter_cart.glb: the twin of the toon cart
# (blender/critters_village.py, assets/README-village.md): armature `cart`, mesh `cart_mesh`, the toon bones
# (root > body > neck, tail, leg_FL, leg_FR, leg_HL, leg_HR; root > cart > wheels) plus a `head` and four shins
# (shin_FL ...: the Level 1 horse's joints), clips idle 2.4 s / walk 0.8 s / run 0.4 s / death 0.9 s at 30 fps, the
# origin under the shafts midway, facing +X, the three loads in the mesh as roles load_sacks, load_hay, load_barrels.
#
# The horse is the Level 1 horse (riders_horse.py: the same barrel, neck, head and leg tables, imported) made a
# draught animal: broader, thicker in the leg, feathered at the fetlock, in a collar. Built with riders_kit.py.

import bpy, math, os, sys
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from riders_kit import *   # noqa: E402,F401,F403
import riders_horse as RH  # noqa: E402
import common_real as cr   # noqa: E402

LOADS = ('load_sacks', 'load_hay', 'load_barrels')
OX = 4.4                    # the horse's place in the file (the toon's HX)
OV = V((OX, 0, 0))
AXLE = V((-5.6, 0, 2.0))
WHEEL_R, BED_HW, BED_X0, BED_X1 = 2.0, 2.3, -8.6, -2.6
LEGS, KNEE, HOCK, HIP_H = RH.LEGS, RH.KNEE, RH.HOCK, RH.HIP_H

PAL = {
    'fur': '#8a5c38', 'fur_sock': '#cdc2aa', 'mane': '#2e231c', 'hoof': '#4a4037', 'muzzle': '#4d3b31', 'eye': '#1a130f',
    'leather': '#6a4529', 'leather_dark': '#3b2a1f', 'metal_dark': '#5f6368', 'brass': '#b08c48',
    'wood': '#8a6238', 'wood_dark': '#5c3f26',
    'load_sacks': '#c9b98f', 'load_hay': '#cdb468', 'load_barrels': '#a89074',
}


def ratio(to_hex, base_hex):
    a, b = cr.lin(to_hex), cr.lin(base_hex)
    return tuple(min(1.0, a[i] / max(b[i], 1e-4)) for i in range(3))


def sh(pts, wide=1.0):
    """Points of the Level 1 horse → their place in this file (and a broader barrel)."""
    return [V((p[0] + OX, p[1] * wide, p[2])) for p in pts]


BONES = [
    ('root', (0, 0, 0), (0, 0, 1), None),
    ('body', (OX - 0.6, 0, 3.9), (OX + 0.8, 0, 3.9), 'root'),
    ('neck', (OX + 2.2, 0, 4.45), (OX + 3.42, 0, 6.2), 'body'),
    ('head', (OX + 3.42, 0, 6.2), (OX + 4.7, 0, 4.95), 'neck'),
    ('tail', (OX - 2.56, 0, 4.72), (OX - 3.25, 0, 3.4), 'body'),
]
for _n, (_x, _y) in LEGS.items():
    if _n[0] == 'F':
        BONES.append(('leg_' + _n, (OX + _x - 0.02, _y, 2.95), (OX + _x + 0.02, _y, KNEE), 'body'))
        BONES.append(('shin_' + _n, (OX + _x + 0.02, _y, KNEE), (OX + _x + 0.04, _y, 0.1), 'leg_' + _n))
    else:
        BONES.append(('leg_' + _n, (OX + HIP_H[0], _y, HIP_H[1]), (OX - 2.50, _y, HOCK), 'body'))
        BONES.append(('shin_' + _n, (OX - 2.50, _y, HOCK), (OX + _x, _y, 0.1), 'leg_' + _n))
BONES += [('cart', (-5.6, 0, 2.4), (-4.0, 0, 2.4), 'root'), ('wheels', tuple(AXLE), (AXLE.x, 1.0, AXLE.z), 'cart')]
SOCKS = ('FL', 'HR')


# ------------------------------------------------------------------------------------------------ the horse

def horse(k):
    def dapple(co):
        return 1.0 + 0.05 * math.sin(co.x * 2.3 + co.z * 1.7) * math.sin(co.y * 3.1 + co.x * 0.9)
    WB = 1.1     # a draught barrel
    k.loft([sh(RH.barrel_ring(x, n=10), WB) for x in (-2.64, -2.36, -1.7, -0.8, 0.1, 1.0, 1.75, 2.25, 2.56)], 'fur', 'body',
           soft='body', tint=dapple)
    neckw = chain(['body', (0.30, 0.22), 'neck', (1.02, 0.10), 'head'], axis=along((OX + 1.8, 0, 4.1), (OX + 3.5, 0, 6.28)))
    k.tube(sh([(r[1], 0, r[2]) for r in RH.NECK]), [(r[3] * 1.12, r[4] * 1.06, r[5] * 1.06) for r in RH.NECK], 'fur', neckw, n=8,
           ref=RH.NECK_REF, p=2.2, soft='body', tint=dapple)

    def face(co):
        s = (co - OV - RH.HA).dot(RH.HT)
        return lerp(1.0, 0.72, sstep((s - 0.9) / 0.6))
    k.loft([sh(RH.head_ring(s, n=8)) for s in (-0.14, 0.08, 0.40, 0.75, 1.10, 1.45)], 'fur', 'head', cap1=None, soft='body',
           tint=face, closed=False)
    k.loft([sh(RH.head_ring(s, n=8)) for s in (1.45, 1.70, 1.90, 2.02)], 'muzzle', 'head', cap0=None, soft='body', closed=False,
           tint=lambda co: 0.6 if (co - OV - RH.HA).dot(RH.HT) > 1.8 and abs(co.y) > 0.1 else 1.0)
    for s in (1, -1):
        ep = OV + RH.head_pt(0.50, 90 - 66 * s, -0.035)
        k.ball(ep, (0.085, 0.07, 0.085), 'eye', 'head', seg=(5, 3), cull=False)
        k.ball(ep + RH.HU * 0.075 + RH.HT * -0.01, (0.15, 0.085, 0.07), 'fur', 'head', rot=(0, 47, 0), seg=(5, 3), soft='body')
        eb = OV + RH.HA + RH.HU * 0.30 + Y * (0.2 * s)
        ed = V((0.10, 0.16 * s, 1.0)).normalized()
        k.tube([eb - ed * 0.08, eb + ed * 0.14, eb + ed * 0.34], [(0.09, 0.08), (0.135, 0.07), (0.09, 0.045)], 'fur', 'head', n=5,
               ref=V((0.75, 0.66 * s, 0)), cap1=eb + ed * 0.6, soft='body')
    rows = []
    for s, wd in ((0.22, 6), (0.45, 15), (0.95, 7), (1.44, 9)):   # the blaze
        rows.append([OV + RH.head_pt(s, 90 + wd * j, 0.012) for j in (-1, 0, 1)])
    k.sheet(rows, 0.03, 'fur_sock', 'head', cull=False, closed=False)

    # legs: the Level 1 rows, fewer of them, thicker below the knee, long hair at the fetlock
    def leg(n, s):
        y0 = abs(LEGS[n][1])
        ys = lambda y: y * s
        sock = n in SOCKS
        T = 1.16
        if n[0] == 'F':
            w = chain(['shin_' + n, (KNEE, 0.17), 'leg_' + n, (3.30, 0.42), 'body'])
            up = [(4.4, 1.52, 0.58, 0.5, 0.26), (3.7, 1.74, 0.70, 0.7, 0.42),
                  (2.85, 1.74, 0.65, 0.48, 0.34), (2.20, 1.76, 0.61, 0.32, 0.27), (KNEE, 1.78, 0.60, 0.30, 0.26),
                  (1.50, 1.77, 0.60, 0.22, 0.2), (1.12, 1.76, 0.60, 0.2, 0.17)]
            lo = [(1.12, 1.76, 0.60, 0.2, 0.17), (0.74, 1.74, 0.60, 0.25, 0.21), (0.36, 1.86, 0.60, 0.27, 0.25)]
            hx = 1.86
        else:
            w = chain(['shin_' + n, (HOCK, 0.17), 'leg_' + n, (3.70, 0.50), 'body'])
            up = [(4.6, -1.64, 0.56, 0.66, 0.28), (3.8, -1.72, 0.70, 0.92, 0.46),
                  (2.90, -1.90, 0.66, 0.56, 0.35), (2.30, -2.32, 0.64, 0.34, 0.25), (HOCK, -2.50, 0.64, 0.32, 0.25),
                  (1.60, -2.46, 0.64, 0.23, 0.2), (1.15, -2.43, 0.64, 0.2, 0.17)]
            lo = [(1.15, -2.43, 0.64, 0.2, 0.17), (0.74, -2.41, 0.64, 0.25, 0.21), (0.36, -2.28, 0.64, 0.27, 0.25)]
            hx = -2.28
        thick = lambda z: T if z < 1.7 else 1.0 + (T - 1.0) * 0.5
        k.limb([((OX + x, ys(y), z), rx * thick(z), ry * thick(z)) for z, x, y, rx, ry in up], 'fur', w, n=6, soft='body', tint=dapple,
               cap1=None, closed=False)
        k.limb([((OX + x, ys(y), z), rx * T, ry * T) for z, x, y, rx, ry in lo], 'fur_sock' if sock else 'fur', w, n=6, soft='body',
               cap0=None, closed=False)
        k.limb([((OX + hx, ys(y0), 0.40), 0.27, 0.25), ((OX + hx + 0.04, ys(y0), 0.2), 0.34, 0.3), ((OX + hx + 0.08, ys(y0), 0.0), 0.41, 0.35)],
               'hoof', 'shin_' + n, n=6, cap1='flat', sharp=40)
        fx = OX + (1.74 if n[0] == 'F' else -2.41) - 0.17
        fm = 'fur_sock' if sock else 'mane'
        k.lock([(fx + 0.04, ys(y0), 0.95), (fx - 0.14, ys(y0), 0.62), (fx - 0.08, ys(y0), 0.24)], 0.26, 0.12, fm, 'shin_' + n, n=4, ref=X)
    for n in LEGS:
        leg(n, 1 if n[1] == 'L' else -1)

    # mane: a ridge along the crest, heavy locks down the near side, a forelock; a full tail
    def nk(q):
        c, t, perp, hw, rv, dn = RH.neck_at(q)
        return c + OV, t, perp, hw * 1.12, rv * 1.06, dn
    k.tube([nk(q)[0] + nk(q)[2] * (nk(q)[4] + 0.02) for q in (0.14, 0.4, 0.68, 0.9, 0.99)], [(0.1, 0.1), (0.12, 0.13), (0.12, 0.13), (0.1, 0.1), (0.08, 0.08)],
           'mane', neckw, n=4, ref=RH.NECK_REF)

    def mane_lock(q, s, L, wd, layer):
        c, t, perp, hw, rv, dn = nk(q)
        pts = []
        for d in (0.0, 0.2 * L + 0.05, 0.6 * L, L):
            e = max(-1.0, min(1.0, (rv - d) / rv))
            yy = hw * math.sqrt(max(0.0, 1 - e * e))
            pts.append(c + perp * (rv + 0.03 - d) + Y * (s * (yy + 0.05 + 0.05 * layer + 0.06 * (d / L) ** 3)) - t * ((0.10 + 0.22 * layer) * d))
        k.lock(pts, wd, 0.12, 'mane', neckw, n=4, ref=Y * s + perp * 0.4)
    for i, q in enumerate((0.2, 0.37, 0.54, 0.71, 0.88)):
        mane_lock(q, 1, 1.0 + 0.16 * math.sin(i * 2.1) - 0.3 * max(0.0, q - 0.75) / 0.25, 0.3, i % 2)
    for i, q in enumerate((0.33, 0.66)):
        mane_lock(q, -1, 0.5 + 0.1 * math.sin(i * 1.7), 0.3, i % 2)
    k.lock([OV + RH.HA + RH.HT * -0.06 + RH.HU * 0.36, OV + RH.head_pt(0.14, 90, 0.07), OV + RH.head_pt(0.5, 80, 0.06),
            OV + RH.head_pt(0.82, 86, 0.03)], 0.19, 0.08, 'mane', 'head', n=4, ref=RH.HU)
    spine = [(-2.56, 4.74), (-2.90, 4.60), (-3.17, 3.95), (-3.24, 3.05), (-3.17, 2.15), (-3.06, 1.42)]
    tailw = chain(['tail', (OX - 2.62, 0.12), 'body'], axis='x')
    for ox, oy, lf, wd in ((-0.1, 0.0, 1.0, 0.3), (0.05, 0.24, 0.9, 0.25), (0.05, -0.24, 0.86, 0.25)):
        pts = []
        for i, (x, z) in enumerate(spine):
            wk = (0.15, 0.6, 1.0, 1.15, 1.0, 0.5)[i]
            pts.append(V((OX + x + ox * wk + 0.06 * math.sin(i * 1.9 + oy * 9), oy * wk, 4.74 - (4.74 - z) * lf)))
        k.lock(pts, wd, 0.22, 'mane', tailw, n=5, ref=V((-1, oy * 2.0, 0.15)))

    # the harness: a padded collar with its hames, a back pad and girth, a bridle with blinkers, reins to the cart
    ax = V((0.84, 0, 0.54)).normalized()
    cc = V((OX + 2.02, 0, 4.22))
    k.torus(cc, ax, 0.98, 0.24, 'leather', 'body', seg=(10, 5), squash=1.22, cull=False, tint=lambda co: 0.8 + 0.2 * abs(math.sin(co.z * 4)))
    up = (Z - ax * Z.dot(ax)).normalized()
    for s in (1, -1):
        b = cc + up * 1.05 + Y * (0.34 * s) + ax * 0.1
        k.tube([cc + up * 0.2 + Y * (0.98 * s) + ax * 0.12, cc + up * 0.8 + Y * (0.66 * s) + ax * 0.12, b, b + up * 0.42 + Y * (0.1 * s)],
               [0.07, 0.07, 0.06, 0.05], 'metal_dark', 'body', n=4, ref=ax, cull=False)
        k.ball(b + up * 0.48 + Y * (0.1 * s), 0.085, 'brass', 'body', seg=(5, 3), cull=False)
    k.loft([sh(RH.barrel_ring(0.42, n=10, off=0.05), WB), sh(RH.barrel_ring(0.74, n=10, off=0.05), WB)], 'leather', 'body', None, None,
           closed=False, cull=False)
    k.loft([sh(RH.barrel_ring(0.3, n=5, off=0.1, a0=40, a1=140), WB), sh(RH.barrel_ring(0.86, n=5, off=0.1, a0=40, a1=140), WB)], 'leather_dark',
           'body', None, None, closed=False, cull=False)
    k.loft([sh(RH.head_ring(1.34, n=8, off=0.024)), sh(RH.head_ring(1.46, n=8, off=0.024))], 'leather', 'head', None, None, closed=False, cull=False)
    k.loft([sh(RH.head_ring(-0.02, n=8, off=0.03)), sh(RH.head_ring(0.09, n=8, off=0.03))], 'leather', 'head', None, None, closed=False, cull=False)
    reinw = chain(['cart', (0.6, 0.8), 'body', (OX + 1.95, 0.35), 'neck', (OX + 3.72, 0.3), 'head'], axis='x')
    for s in (1, -1):
        ang = lambda sv: 90 - s * lerp(78, 104, sv / 1.62)
        ss = (0.05, 0.7, 1.4)
        k.strap([OV + RH.head_pt(sv, ang(sv), 0.026) for sv in ss], [RH.head_nrm(sv, ang(sv)) for sv in ss], 0.08, 0.022, 'leather', 'head')
        k.box(OV + RH.head_pt(0.5, 90 - 78 * s, 0.07), (0.16, 0.02, 0.13), 'leather_dark', 'head', rot=(0, 47, 8 * s))        # a blinker
        bit = OV + RH.head_pt(1.68, 90 - s * 108, 0.05)
        pts = [bit, V((OX + 3.9, 0.46 * s, 4.95)), V((OX + 2.3, 0.86 * s, 5.2)), V((OX + 0.5, 0.5 * s, 5.05)), V((OX - 2.2, 0.4 * s, 4.9)),
               V((BED_X1 + 0.2, 0.3 * s, 4.2))]
        k.strap(pts, [Y * s] * 3 + [Z] * 3, 0.06, 0.022, 'leather_dark', reinw)


# ------------------------------------------------------------------------------------------------ the cart

def cart(k):
    def grain(co):
        return 0.86 + 0.14 * math.sin(co.x * 3.1 + co.y * 5.3 + co.z * 7.7) * math.sin(co.x * 1.3 - co.z * 2.1)
    W = 'cart'
    bx, bw = (BED_X0 + BED_X1) / 2, (BED_X1 - BED_X0) / 2
    k.box((bx, 0, 2.2), (bw, BED_HW, 0.2), 'wood', W, tint=grain)                                    # the bed
    for s in (1, -1):
        y = s * BED_HW
        for z, h, lean in ((2.86, 0.4, 0.06), (3.6, 0.3, 0.16)):                                    # two boards a side, leaning out
            k.box((bx, y + s * lean, z), (bw + 0.08, 0.09, h), 'wood', W, rot=(-8 * s, 0, 0), tint=lambda co, z=z: grain(co) * (0.92 if z > 3 else 1.0))
        for x in (BED_X0 + 0.5, bx, BED_X1 - 0.5):                                                  # the stakes that hold them
            k.box((x, y + s * 0.32, 3.2), (0.13, 0.1, 1.0), 'wood_dark', W, rot=(-8 * s, 0, 0))
        # a shaft from under the bed to the collar
        k.tube([(BED_X1 - 2.0, s * 1.45, 2.08), (BED_X1 + 0.3, s * 1.5, 2.2), (OX - 1.2, s * 1.52, 3.1), (OX + 1.5, s * 1.36, 3.72)],
               [(0.17, 0.14), (0.16, 0.14), (0.13, 0.12), (0.11, 0.1)], 'wood_dark', W, n=5, ref=Z, cull=False, tint=grain)
        k.box((OX + 0.6, s * 1.42, 3.52), (0.1, 0.05, 0.3), 'leather_dark', W)                           # the tug that carries it
    k.box((BED_X1 - 0.12, 0, 3.05), (0.12, BED_HW, 0.65), 'wood', W, tint=grain)                    # head board
    k.box((BED_X0 + 0.12, 0, 2.95), (0.12, BED_HW, 0.55), 'wood', W, tint=grain)                    # tail board
    k.box((BED_X1 + 0.35, 0, 3.5), (0.3, 1.5, 0.07), 'wood_dark', W, rot=(0, -8, 0))                # the driver's board
    k.box((AXLE.x, 0, AXLE.z - 0.05), (0.2, BED_HW + 0.5, 0.17), 'wood_dark', W)                    # the axle tree
    # ---- wheels: one bone. Eight spokes, sixteen felloes: any eighth of a turn looks the same, so the clips loop
    for s in (1, -1):
        c = V((AXLE.x, s * (BED_HW + 0.42), AXLE.z))

        def rim(co, c=c):
            r = math.hypot(co.x - c.x, co.z - c.z)
            return (0.42, 0.44, 0.47) if r > WHEEL_R - 0.11 else grain(co)          # the iron tyre
        k.torus(c, Y, WHEEL_R - 0.27, 0.36, 'wood', 'wheels', seg=(16, 4), sharp=40, tint=rim, cull=False)
        k.tube([c - Y * (0.34 * s), c + Y * (0.2 * s), c + Y * (0.5 * s)], [0.42, 0.44, 0.24], 'wood_dark', 'wheels', n=6, ref=X, sharp=40, cull=False,
               tint=lambda co, c=c: (0.5, 0.52, 0.55) if abs(co.y - c.y) > 0.4 else 1.0)
        for i in range(8):
            a = math.tau * i / 8
            d = V((math.cos(a), 0, math.sin(a)))
            k.tube([c + d * 0.36 + Y * (0.06 * s), c + d * (WHEEL_R - 0.5)], [(0.11, 0.15), (0.09, 0.12)], 'wood', 'wheels', n=3, ref=Y, cap0=None,
                   cap1=None, closed=False, cull=False, tint=0.92)


def loads(k):
    """All three in the mesh, overlapping: the level shows one by seed (role load_sacks / load_hay / load_barrels)."""
    W = 'cart'
    kw = dict(cull=False, closed=False)
    floor = 2.4
    # sacks: four, slumped against one another, tied at the neck
    tie = ratio('#7a6a4a', PAL['load_sacks'])
    for i, (x, y, z, rz, ry) in enumerate(((-7.3, 0.75, 3.1, 14, 0), (-7.2, -0.95, 3.05, -24, 0), (-4.9, 0.1, 3.1, 80, 0), (-6.1, 0.2, 4.2, 96, 12))):
        k.ball((x, y, z), (1.45, 1.02, 0.72), 'load_sacks', W, rot=(0, ry, rz), seg=(7, 4),
               tint=lambda co, i=i, z=z: (0.92 - 0.06 * i) * (0.86 + 0.14 * math.sin(co.x * 9 + co.y * 7 + co.z * 5)) * (0.8 if co.z < z - 0.4 else 1), **kw)
        d = V((math.cos(math.radians(rz)), math.sin(math.radians(rz)), 0.16))
        p = V((x, y, z)) + d * 1.42
        k.lock([p - d * 0.1, p + d * 0.16, p + d * 0.4 + Z * 0.14], 0.22, 0.2, 'load_sacks', W, n=4, ref=Z, taper=[0.5, 1.0], tint=tie, **kw)
    # hay: heaped over the boards, loose stalks standing out of it
    def straw(co):
        g = 0.8 + 0.2 * math.sin(co.x * 6.1 + co.z * 9.3) * math.sin(co.y * 7.7 - co.z * 5.1) + 0.06 * (co.z - 4)
        return (min(1.0, g), min(1.0, g * 0.99), min(1.0, g * 0.93))
    cx = -5.6
    import random
    rnd = random.Random(5)
    secs = []
    for j, (c, ru, rv) in enumerate((((cx, 0, floor + 0.05), 2.8, 2.12), ((cx, 0, 3.3), 3.1, 2.5), ((cx - 0.05, 0.05, 4.3), 3.0, 2.55),
                                     ((cx, 0.1, 5.1), 2.4, 2.0), ((cx + 0.1, 0.1, 5.65), 1.4, 1.15))):
        sec = ring(c, X, Y, ru, rv, n=12, p=2.4)
        if j:   # a forked heap, not a loaf: every point pushed in or out a little
            sec = [p + (p - V(c)).normalized() * (rnd.random() - 0.5) * 0.4 + Z * (rnd.random() - 0.5) * 0.22 for p in sec]
        secs.append(sec)
    k.loft(secs, 'load_hay', W, None, V((cx + 0.1, 0.1, 5.95)), tint=straw, sharp=50, **kw)
    for i in range(8):
        a = math.tau * (i + rnd.random() * 0.6) / 8
        zz = 3.2 + rnd.random() * 2.0
        r = 1.0 - 0.5 * ((zz - 3.2) / 2.4) ** 2
        p = V((cx + math.cos(a) * 2.95 * r, math.sin(a) * 2.4 * r, zz))
        d = V((math.cos(a), math.sin(a), -0.1 - 0.5 * rnd.random()))
        k.lock([p - d * 0.2, p + d * 0.3, p + d * 0.75 - Z * 0.2], 0.2, 0.07, 'load_hay', W, n=3, ref=Z, tint=straw, **kw)
    # barrels: three on end, hooped
    stave, hoop, lid = ratio('#7a4e2e', PAL['load_barrels']), ratio('#55585c', PAL['load_barrels']), ratio('#8a6038', PAL['load_barrels'])
    for x, y in ((-7.35, 0.85), (-6.2, -1.0), (-4.3, 0.55)):
        def bt(co, x=x, y=y):
            h = co.z - floor
            if math.hypot(co.x - x, co.y - y) < 0.7:
                return lid
            if any(abs(h - hz) < 0.06 for hz in (0.36, 2.38)):
                return hoop
            g = 0.85 + 0.15 * math.sin(math.atan2(co.y - y, co.x - x) * 5)
            return tuple(c * g for c in stave)
        rows = [(0.0, 0.84), (0.14, 0.89), (0.36, 0.96), (0.6, 1.01), (1.37, 1.07), (2.14, 1.01), (2.38, 0.96), (2.6, 0.89), (2.74, 0.86)]
        k.limb([((x, y, floor + h), r, r) for h, r in rows], 'load_barrels', W, n=7, cap0=None, cap1=V((x, y, floor + 2.66)), tint=bt, **kw)


# ------------------------------------------------------------------------------------------------ build + clips

def bake_ao_loads(ob, strength=0.6, dist=2.6, samples=28):
    """Ambient occlusion with only one load on the cart at a time: the three overlap in the mesh, and baked together the
    sacks and the barrels would sit in the dark inside the hay. (common_real.bake_ao, per variant.)"""
    import random
    rnd = random.Random(7)
    me = ob.data
    me.calc_loop_triangles()
    mats = [s.material.name for s in ob.material_slots]
    role = [None] * len(me.vertices)
    tris = {}
    for t in me.loop_triangles:
        r = mats[t.material_index]
        r = r if r in LOADS else 'base'
        tris.setdefault(r, []).append(tuple(t.vertices))
        for vi in t.vertices:
            role[vi] = r
    verts = [v.co.copy() for v in me.vertices]
    dirs = []
    while len(dirs) < samples:
        d = V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(0.05, 1)))
        if 0.05 < d.length <= 1:
            dirs.append(d.normalized())
    occ = [1.0] * len(verts)
    for r in ['base'] + list(LOADS):
        if r not in tris:
            continue
        bvh = BVHTree.FromPolygons(verts, tris['base'] + (tris[r] if r != 'base' else []))
        for v in me.vertices:
            if role[v.index] != r:
                continue
            n = v.normal
            q = n.rotation_difference(Z).inverted()
            hit = 0.0
            for d in dirs:
                rr = q @ d
                h = bvh.ray_cast(v.co + n * 0.02, rr, dist)
                if h[0] is not None:
                    hit += 1.0 - (h[3] / dist) * 0.6
                elif rr.z < -1e-3:
                    t = -v.co.z / rr.z
                    if 0 < t < dist:
                        hit += 1.0 - (t / dist) * 0.6
            occ[v.index] = 1.0 - strength * hit / len(dirs)
    ca = me.color_attributes['Color']
    for li, loop in enumerate(me.loops):
        c = ca.data[li].color
        kk = occ[loop.vertex_index]
        c = (c[0] * kk, c[1] * kk, c[2] * kk)
        m = max(c)
        s = 0.36 / m if 1e-4 < m < 0.36 else 1.0
        ca.data[li].color = (max(0.2, min(1.0, c[0] * s)), max(0.2, min(1.0, c[1] * s)), max(0.2, min(1.0, c[2] * s)), 1.0)


def build_cart():
    reset()
    ao = make_armature('cart', BONES)
    k = Kit(PAL)
    horse(k)
    cart(k)
    loads(k)

    def grade(co, n, m):
        g = 1.0
        if m == 'fur':
            g *= lerp(0.66, 1.0, sstep((co.z - 1.55) / 0.95))       # dark points
            g *= 1.0 + 0.05 * max(0.0, n.z)
            if co.z > 2.6 and n.z < -0.3:
                g *= 1.06
        if m in ('fur', 'fur_sock', 'hoof', 'mane'):
            d = lerp(0.78, 1.0, sstep(co.z / 0.9))                  # dust on the feet
            return (g * d, g * d * 0.99, g * d * 0.96)
        if m.startswith('wood'):
            d = lerp(0.8, 1.0, sstep(co.z / 2.2))                   # road dirt thrown up from the wheels
            return (d * (0.95 + 0.05 * n.z), d * 0.98, d * 0.94)
        if m.startswith('leather'):
            g *= 0.9 + 0.1 * max(0.0, n.z)
        return g
    me_ob = assemble('cart', k, ao, grade=grade, ao_dist=2.6, ao_strength=0.0)
    bake_ao_loads(me_ob)
    clips(ao)
    report('cart', ao, me_ob)
    return ao, me_ob


def clips(ao):
    hoof = {}
    for n, (x, y) in LEGS.items():
        hx = OX + (1.86 if n[0] == 'F' else -2.28)
        hoof[n + '_toe'] = ('shin_' + n, V((hx + 0.42, y, 0.0)))
        hoof[n + '_heel'] = ('shin_' + n, V((hx - 0.2, y, 0.0)))
    joints = dict(hoof)
    for n, (x, y) in LEGS.items():
        joints[n + '_knee'] = ('leg_' + n, V((OX + x + 0.26, y, KNEE - 0.1) if n[0] == 'F' else (OX - 2.76, y, HOCK)))

    def low(spec, pts=None):
        return min(p.z for p in posed(ao, spec, pts or hoof).values())

    # idle (2.4 s loop): the horse breathes, lowers its head, rests a hind foot, flicks its tail. The cart stands.
    def idle(t):
        g = seq(t, [(0, 0), (0.2, 0), (0.42, 1), (0.6, 1), (0.82, 0), (1, 0)])
        return {
            'body': {'t': (0, 0, 0.03 * S(t * 2))},
            'neck': {'r': [('y', 26 * g + 2 * S(t * 2)), ('z', 5 * S(t, 0.1) * (1 - g))]},
            'head': {'r': [('y', 10 * g + 2 * g * S(t * 6))]},
            'tail': {'r': [('z', 16 * S(t * 2, 0.2)), ('y', 4 + 4 * S(t, 0.3))]},
            'leg_FL': {'r': [('y', -4 * g)]},
        }
    clip(ao, 'idle', 72, idle)

    # walk (0.8 s loop): a four-beat plod. The wheels turn an eighth... a quarter of a turn a cycle = 3.1 px, so the
    # natural pace is about 4 px/s, as the toon cart's.
    ph = {'HL': 0.0, 'FL': 0.25, 'HR': 0.5, 'FR': 0.75}

    def walk_base(t):
        out = {
            'body': {'r': [('x', 1.5 * S(t))]},
            'neck': {'r': [('y', 6 * S(t * 2, 0.1) + 5)]},
            'head': {'r': [('y', -3 * S(t * 2, 0.2))]},
            'tail': {'r': [('z', 8 * S(t))]},
            'cart': {'t': (0, 0, 0.03 * S(t * 2, 0.3)), 'r': [('y', 0.8 * S(t * 2))]},
            'wheels': {'r': [('y', 90 * t)]},
        }
        for n, p in ph.items():
            lift = max(0.0, C(t, p)) ** 1.5
            fore = n[0] == 'F'
            out['leg_' + n] = {'r': [('y', -17 * S(t, p) - (7 if fore else -4) * lift)]}
            out['shin_' + n] = {'r': [('y', (44 if fore else -34) * lift)]}
        return out

    def walk(t):
        b = walk_base(t)
        return merge(b, {'body': {'t': (0, 0, -low(b))}})
    clip(ao, 'walk', 24, walk)

    # run (0.4 s loop): bolting. The Level 1 horse's gallop (hind, hind, fore, fore, a moment in the air), the cart
    # rattling and bouncing behind; the wheels turn three quarters of a turn a cycle = 9.4 px (23.6 px/s).
    PH = {'HL': 0.0, 'HR': 0.10, 'FL': 0.36, 'FR': 0.46}
    ST = 0.27

    def run_base(t):
        out = {
            'body': {'r': [('y', -5.5 * C(t, 0.13))]},
            'neck': {'r': [('y', 15 + 6 * C(t, 0.16))]},
            'head': {'r': [('y', -13 - 4 * C(t, 0.2))]},
            'tail': {'r': [('y', 46 + 9 * S(t, 0.5)), ('z', 5 * S(t * 2))]},
            'cart': {'t': (0, 0, 0.1 + 0.12 * S(t * 2, 0.2)), 'r': [('y', -2.5 + 2.5 * S(t, 0.1)), ('x', 3.0 * S(t * 2))]},
            'wheels': {'r': [('y', 270 * t)]},
        }
        for n, p0 in PH.items():
            q = (t - p0) % 1.0
            if n[0] == 'F':
                A = seq(q, [(0, 30), (ST, -36), (0.52, -14), (0.80, 40), (1.0, 30)])
                Kk = seq(q, [(0, 0), (ST - 0.02, 4), (0.50, 96), (0.72, 64), (0.93, 4), (1.0, 0)])
                out['leg_' + n] = {'r': [('y', -A)]}
                out['shin_' + n] = {'r': [('y', Kk)]}
            else:
                A = seq(q, [(0, 34), (ST, -30), (0.58, 0), (0.84, 40), (1.0, 34)])
                Kk = seq(q, [(0, 10), (0.13, 18), (ST, 2), (0.56, 74), (0.80, 46), (1.0, 10)])
                out['leg_' + n] = {'r': [('y', -A)]}
                out['shin_' + n] = {'r': [('y', -Kk)]}
        return out
    N = 12
    grounded = [any(((f / N - p0) % 1.0) <= ST + 1e-6 for p0 in PH.values()) for f in range(N)]
    dz = [(-low(run_base(f / N)) if grounded[f] else None) for f in range(N)]
    air = {}
    for f in range(N):
        if dz[f] is None:
            a = f
            while dz[a % N] is None:
                a -= 1
            b = f
            while dz[b % N] is None:
                b += 1
            u = (f - a) / (b - a)
            air[f] = lerp(dz[a % N], dz[b % N], u) + 0.2 * math.sin(math.pi * u)
    dz = [air.get(f, d) for f, d in enumerate(dz)]
    dz = [(dz[(f - 1) % N] + 2 * dz[f] + dz[(f + 1) % N]) / 4 for f in range(N)]
    for f in range(N):
        dz[f] = max(dz[f], -low(run_base(f / N)))

    def run(t):
        return merge(run_base(t), {'body': {'t': (0, 0, dz[int(round(t * N)) % N])}})
    clip(ao, 'run', N, run)

    # death (0.9 s, holds): the horse throws its head up, goes down on its side; the cart tips over after it. (The
    # level shows the wreck from env_village.glb at once, as 2D does: this is only seen if it does not.)
    stand = idle(0)
    rear = {'neck': {'r': [('y', -26)]}, 'head': {'r': [('y', -20)]}, 'tail': {'r': [('y', 30)]}, 'body': {'r': [('y', -6)]},
            'leg_FL': {'r': [('y', -24)]}, 'shin_FL': {'r': [('y', 55)]}, 'cart': {'r': [('y', -4)]}}
    down = {'body': {'r': [('x', 84)], 't': (0, -0.9, -2.72)}, 'neck': {'r': [('y', 30), ('x', 8)]}, 'head': {'r': [('y', -6), ('x', 6)]},
            'tail': {'r': [('y', 26), ('x', -10)]},
            'leg_FL': {'r': [('y', -22)]}, 'shin_FL': {'r': [('y', 34)]}, 'leg_FR': {'r': [('y', -36)]}, 'shin_FR': {'r': [('y', 52)]},
            'leg_HL': {'r': [('y', -12)]}, 'shin_HL': {'r': [('y', -26)]}, 'leg_HR': {'r': [('y', -26)]}, 'shin_HR': {'r': [('y', -40)]},
            'cart': {'r': [('x', 58), ('y', 6)], 't': (0, -1.6, -0.4)}, 'wheels': {'r': [('y', 45)]}}
    clip(ao, 'death', 27, [(0, stand), (7, rear), (20, down), (23, merge(down, {'body': {'t': (0, 0, 0.18)}})), (27, down)], loop=False)


def run(out, shots=None):
    ao, me_ob = build_cart()
    path = cr.export_glb(os.path.join(out, 'critter_cart.glb'), [ao, me_ob], animations=True)
    per = {}
    for p in me_ob.data.polygons:
        mn = me_ob.material_slots[p.material_index].material.name
        per[mn] = per.get(mn, 0) + len(p.vertices) - 2
    tot = sum(per.values())
    print('PEOPLE cart       tris=%5d (%d without a load; loads %s) bones=%d mats=%d -> %s (%d bytes)' % (
        tot, tot - sum(per.get(l, 0) for l in LOADS), ' / '.join(str(per.get(l, 0)) for l in LOADS), len(ao.data.bones),
        len(me_ob.data.materials), path, os.path.getsize(path)))
    if shots:
        from people_kit import hide_roles
        os.makedirs(shots, exist_ok=True)
        cr.preview_vertex_colors([me_ob])
        cr.studio(samples=24)
        bpy.context.scene.view_settings.view_transform = 'Standard'
        only = lambda i: (lambda: (hide_roles(me_ob, [l for j, l in enumerate(LOADS) if j != i]), set_action(ao, 'idle', 0)))
        tg = dict(target=(0.4, 0, 3.2), dist=46, lens=60)
        sheet(os.path.join(shots, 'cart_turn.png'),
              [(only(0), dict(yaw=-70, pitch=10, **tg)), (only(1), dict(yaw=35, pitch=14, **tg)), (only(2), dict(yaw=150, pitch=16, **tg)),
               (only(1), dict(yaw=-90, pitch=52, **tg)), (only(0), dict(target=(OX + 2, 0, 4.4), dist=20, yaw=40, pitch=10)),
               (only(2), dict(target=(-5.6, 0, 3), dist=22, yaw=-140, pitch=24))], cols=3, size=(760, 520))
        at = lambda c, f: (lambda: (hide_roles(me_ob, LOADS[1:]), set_action(ao, c, f)))
        sheet(os.path.join(shots, 'cart_poses.png'),
              [(at(c, f), dict(yaw=-80, pitch=8, **tg)) for c, f in (('idle', 36), ('walk', 0), ('walk', 6), ('walk', 12), ('walk', 18),
                                                                   ('run', 0), ('run', 3), ('run', 6), ('run', 9), ('death', 7), ('death', 20), ('death', 27))],
              cols=4, size=(640, 380))
