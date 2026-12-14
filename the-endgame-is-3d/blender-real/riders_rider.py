# The Endgame is 3D, real look: the horse rider (imported by riders.py; see there for how to run).
#
# A lean veteran swordsman in travel-worn tan leathers: a laced jerkin with split skirts for the saddle, bracers and
# gloves, tall boots, a sun-bleached tan cloak hanging from the collar (it rides the `scarf` bone, so it streams
# behind him at the gallop), a teal neck wrap, short greying hair and a cropped beard, a longsword in the right hand
# and its empty scabbard on the left hip. Built to the heroes' proportions (blender-real/heroes_kit.py: 6.5 tall, the
# same torso, head and limb sections) so he belongs with them.
#
# Same contract as the toon rider (blender/riders.py): armature `rider`, the same 13 bones, clips idle 2 s / walk
# 0.8 s / ride 0.4 s / climb 0.8 s / attack 0.6 s / fall 1 s / death 1.2 s with the same key frames. Origin at his
# feet; in `ride` the origin is the seat, in `climb` and `attack` the point where he holds on.

import math
from riders_kit import *  # noqa: F401,F403

RIDER_PAL = {
    'skin': '#c4916e', 'sclera': '#d8d2c6', 'eye': '#2b1d16', 'skin_lip': '#a26a55', 'hair': '#7d6955',
    'cloth_main': '#ceb98e',          # the cloak: tan, his colour in the game
    'cloth_trim': '#467c74',          # the neck wrap, the same teal as the horse's blanket
    'cloth_dark': '#6e5d4b', 'leather': '#b49466', 'leather_dark': '#6e4e33', 'leather_grip': '#3d2c20',
    'belt': '#5a3d28', 'boots': '#5c412b', 'brass': '#b08c48', 'iron': '#6a6d72', 'blade': '#c2c7cd',
}

BW, BD, BULK, ABULK = 0.92, 0.94, 0.93, 0.86          # a lean build of the heroes' torso and limbs
# the heroes' torso: z, half width, depth to the front, depth to the back, centre x
TORSO = [
    (2.70, 0.34, 0.26, 0.30, 0.00), (2.92, 0.72, 0.42, 0.48, 0.00), (3.18, 0.80, 0.46, 0.52, -0.01),
    (3.48, 0.71, 0.44, 0.45, 0.00), (3.80, 0.64, 0.42, 0.40, 0.02), (4.12, 0.76, 0.50, 0.44, 0.03),
    (4.45, 0.92, 0.60, 0.50, 0.02), (4.78, 0.98, 0.58, 0.52, 0.00), (5.00, 0.84, 0.44, 0.48, -0.02),
    (5.16, 0.46, 0.28, 0.36, -0.03), (5.30, 0.27, 0.25, 0.27, -0.02), (5.52, 0.25, 0.25, 0.27, -0.03),
]
# the heroes' head: z from the eye line, centre x, half depth, half width
HC = V((0.03, 0, 5.93))
HEAD = [
    (-0.64, 0.24, 0.10, 0.10), (-0.585, 0.20, 0.19, 0.20), (-0.46, 0.13, 0.31, 0.30), (-0.32, 0.07, 0.40, 0.365),
    (-0.16, 0.03, 0.455, 0.405), (0.00, 0.01, 0.475, 0.42), (0.14, 0.01, 0.50, 0.43), (0.30, 0.00, 0.50, 0.43),
    (0.42, -0.01, 0.455, 0.395), (0.52, -0.02, 0.35, 0.30), (0.585, -0.02, 0.19, 0.16),
]
ARM_R = [(0.0, 0.26), (0.12, 0.37), (0.45, 0.33), (0.85, 0.265), (1.0, 0.25), (1.2, 0.285), (1.6, 0.235), (2.0, 0.175),
         (2.3, 0.16)]
LEG_R = [(0.0, 0.40), (0.25, 0.415), (0.6, 0.35), (0.9, 0.28), (1.0, 0.265), (1.12, 0.26), (1.35, 0.29), (1.7, 0.215),
         (2.0, 0.175)]
ARM_TS = [0, 0.12, 0.3, 0.55, 0.78, 0.92, 1.0, 1.08, 1.25, 1.6, 2.0]
LEG_TS = [0, 0.25, 0.5, 0.75, 0.9, 1.0, 1.1, 1.3, 1.65, 2.0]

SHO, ELB, WRI = (0, 0.97, 4.93), (0.0, 1.1, 3.85), (0.03, 1.14, 3.0)
HIP, KNEE, ANK = (0, 0.45, 3.12), (0.04, 0.47, 1.6), (0, 0.47, 0.45)
GRIP = V((0.04, 1.15, 2.72))            # the left fist's centre (mirror y for the right)
SWORD_D = V((1, 0, -0.8)).normalized()  # the blade's direction at rest, as the toon rider holds it
SEAT_DROP = 2.80                        # ride: how far the root drops so he sits on the origin (the horse's seat)


def tab(tbl, t):
    return crom([(a, b) for a, b in tbl], t)[0]


def torso_row(z):
    hw, xf, xb, cx = crom(TORSO, z)
    k = sstep((z - 5.05) / 0.2)
    return hw * lerp(BW, 1, k), xf * lerp(BD, 1, k), xb * lerp(BD, 1, k), cx


def torso_ring(z, grow=0.0, n=14, a0=None, a1=None):
    """Angles: 0 = his left side, 90 = front, 180 = right, 270 = back."""
    hw, xf, xb, cx = torso_row(z)
    return ring((cx, 0, z), Y, X, hw + grow, xf + grow, n=n, rv_dn=xb + grow, p=2.5, a0=a0, a1=a1)


def torso_pt(z, a, grow=0.0):
    return torso_ring(z, grow, n=2, a0=a, a1=a)[0]


def head_ring(z, grow=0.0, n=12, a0=None, a1=None):
    """Angles: 0 = the face, 90 = his left ear."""
    cx, rx, wy = crom(HEAD, z)
    return ring((HC.x + cx, 0, HC.z + z), X, Y, rx + grow, wy + grow, n=n, p=2.3, a0=a0, a1=a1)


def face_x(y, z, grow=0.0):
    cx, rx, wy = crom(HEAD, z)
    kk = 1 - (abs(y) / (wy + grow)) ** 2.3
    return HC.x + cx + (rx + grow) * (max(kk, 0) ** (1 / 2.3))


def arm_P(s, t):
    sho, elb, wri = V((SHO[0], SHO[1] * s, SHO[2])), V((ELB[0], ELB[1] * s, ELB[2])), V((WRI[0], WRI[1] * s, WRI[2]))
    if t <= 1:
        p = sho.lerp(elb, t)
        if t < 0.12:
            kk = 1 - t / 0.12
            p += V((0, -0.16 * s * kk, 0.05 * kk))
        p.x += 0.04 * math.sin(math.pi * t)
        return p
    return elb.lerp(wri, t - 1)


def leg_P(s, t):
    hip, knee, ank = V((HIP[0], HIP[1] * s, HIP[2])), V((KNEE[0], KNEE[1] * s, KNEE[2])), V((ANK[0], ANK[1] * s, ANK[2]))
    if t <= 1:
        p = hip.lerp(knee, t)
        p.x += 0.05 * math.sin(math.pi * t)
        return p
    p = knee.lerp(ank, t - 1)
    p.x -= 0.07 * math.sin(math.pi * (t - 1))
    return p


def build_rider():
    reset()
    bones = [
        ('root', (0, 0, 0), (0, 0, 0.6), None),
        ('hips', (0, 0, 3.05), (0, 0, 3.8), 'root'),
        ('chest', (0, 0, 3.8), (0, 0, 5.1), 'hips'),
        ('head', (0, 0, 5.24), (0, 0, 6.4), 'chest'),
        ('scarf', (-0.50, 0, 5.02), (-0.72, 0, 3.6), 'chest'),
    ]
    for sd, s in (('L', 1), ('R', -1)):
        bones += [
            ('arm_' + sd, (0, 0.97 * s, 4.93), (0, 1.1 * s, 3.85), 'chest'),
            ('forearm_' + sd, (0, 1.1 * s, 3.85), (0.03, 1.14 * s, 2.85), 'arm_' + sd),
            ('leg_' + sd, (0, 0.45 * s, 3.12), (0.04, 0.47 * s, 1.6), 'hips'),
            ('shin_' + sd, (0.04, 0.47 * s, 1.6), (0, 0.47 * s, 0.3), 'leg_' + sd),
        ]
    ao = make_armature('rider', bones)
    k = Kit(RIDER_PAL, margin=0.02)

    def worn(lo=0.9, f=5.0):
        return lambda co: lo + (1 - lo) * (0.5 + 0.5 * math.sin(co.x * f + co.z * f * 1.3) * math.sin(co.y * f * 0.8 + co.z * 2.1))

    # ---- the jerkin on the torso, the neck
    bodyw = chain(['hips', (3.75, 0.32), 'chest'])
    k.loft([torso_ring(z, 0.035) for z in (2.74, 2.92, 3.18, 3.48, 3.80, 4.12, 4.45, 4.78, 5.00, 5.15)], 'leather', bodyw,
           tint=worn())
    neckw = chain(['chest', (5.30, 0.14), 'head'])
    k.loft([torso_ring(z, 0.0, n=10) for z in (5.06, 5.18, 5.30, 5.42, 5.58)], 'skin', neckw)
    # the lacing down the front and a collar
    for z in (4.05, 4.3, 4.55, 4.8):
        p = torso_pt(z, 90, 0.045)
        k.box(p, (0.02, 0.13, 0.025), 'leather_dark', 'chest', rot=(18 if int(z * 20) % 2 else -18, 0, 0), cull=False)
    # the belt and its buckle, a pouch on the right hip
    k.loft([torso_ring(3.40, 0.03), torso_ring(3.42, 0.075), torso_ring(3.60, 0.075), torso_ring(3.62, 0.03)], 'belt', 'hips',
           None, None, closed=False, cull=False, sharp=40)
    k.box(torso_pt(3.51, 90, 0.085), (0.03, 0.12, 0.11), 'brass', 'hips', bevel=0.02)
    k.box(torso_pt(3.36, 205, 0.12), (0.17, 0.10, 0.17), 'leather_dark', 'hips', rot=(0, 0, -62), bevel=0.04)

    def side(sd, s):
        L, SH, A, F = 'leg_' + sd, 'shin_' + sd, 'arm_' + sd, 'forearm_' + sd
        legw = chain([SH, (1.6, 0.2), L, (3.08, 0.2), 'hips'])
        armw = chain([F, (3.85, 0.17), A, (4.88, 0.17), 'chest'])

        def leg_tube(t0, t1, grow, m, n=10, flare=None, **kw):
            ts = [t0] + [t for t in LEG_TS if t0 + 0.03 < t < t1 - 0.03] + [t1]
            return k.tube([leg_P(s, t) for t in ts], [tab(LEG_R, t) * BULK + grow + (flare(t) if flare else 0) for t in ts], m, legw,
                          n=n, ref=X, **kw)

        def arm_tube(t0, t1, grow, m, n=8, flare=None, **kw):
            ts = [t0] + [t for t in ARM_TS if t0 + 0.03 < t < t1 - 0.03] + [t1]
            return k.tube([arm_P(s, t) for t in ts], [tab(ARM_R, t) * ABULK + grow + (flare(t) if flare else 0) for t in ts], m, armw,
                          n=n, ref=X, **kw)

        # ---- legs: wool breeches, tall boots with a turned-down cuff, a heel and a sole
        leg_tube(0.0, 1.22, 0.02, 'cloth_dark', tint=worn(0.88, 7))
        leg_tube(1.16, 2.03, 0.075, 'boots', tint=worn(0.85, 9))
        leg_tube(1.10, 1.24, 0.135, 'boots', n=8, tint=0.86)
        y = 0.47 * s
        secs = []
        for x, hw, h, zc in ((-0.36, 0.10, 0.20, 0.24), (-0.30, 0.22, 0.42, 0.27), (-0.05, 0.27, 0.62, 0.36),
                             (0.22, 0.29, 0.50, 0.30), (0.52, 0.30, 0.36, 0.22), (0.78, 0.26, 0.28, 0.18), (0.93, 0.13, 0.16, 0.14)):
            sec = []
            for i in range(10):
                a = math.tau * i / 10
                zz = zc + math.copysign(abs(math.sin(a)) ** 0.75, math.sin(a)) * h / 2
                sec.append(V((x, y + math.copysign(abs(math.cos(a)) ** 0.8, math.cos(a)) * hw, max(zz, 0.05))))
            secs.append(sec)
        k.loft(secs, 'boots', SH, tint=worn(0.85, 9))
        k.box((0.27, y, 0.04), (0.64, 0.285, 0.04), 'leather_dark', SH, bevel=0.02)
        k.box((-0.30, y, 0.10), (0.13, 0.22, 0.10), 'leather_dark', SH, bevel=0.02)       # the heel
        # ---- the jerkin's skirt: a flap over each thigh (it follows the leg), split front and back for the saddle
        rows = []
        for z, gr, a0, a1 in ((3.30, 0.08, -58, 150), (3.00, 0.10, -62, 156), (2.60, 0.11, -60, 158), (2.18, 0.115, -52, 152)):
            t = (HIP[2] - z) / (HIP[2] - KNEE[2])
            c = leg_P(s, max(t, 0.0))
            r = tab(LEG_R, max(t, 0.0)) * BULK + gr
            row = []
            for i in range(8):
                a = math.radians(a0 + (a1 - a0) * i / 7)
                row.append(V((c.x + r * math.cos(a), c.y + s * r * math.sin(a) * 1.04, z)))
            rows.append(row)
        skirtw = chain([L, (3.12, 0.26), 'hips'])
        k.sheet(rows, 0.045 * s, 'leather', skirtw, tint=worn(0.82, 6), cull=False)

        # ---- arms: the jerkin's sleeve to the elbow, a laced bracer, a gloved fist
        arm_tube(0.0, 1.06, 0.035, 'leather', tint=worn())
        arm_tube(1.02, 1.12, 0.07, 'leather_dark', tint=0.9)
        arm_tube(1.08, 1.97, 0.05, 'leather_dark', tint=worn(0.84, 11))
        arm_tube(1.80, 1.98, 0.075, 'leather_dark', tint=0.82)
        g = V((GRIP.x, GRIP.y * s, GRIP.z))
        if s < 0:       # the sword hand: closed round the grip
            k.box(g, (0.17, 0.18, 0.20), 'leather_dark', F, rot=(0, 128.7, 0), bevel=0.07)
            k.tube([g + V((0.10, 0.12, 0.14)), g + V((0.20, 0.04, 0.10)), g + V((0.19, -0.10, 0.04))], [0.085, 0.08, 0.06],
                   'leather_dark', F, n=6)
        else:           # the rein hand: a loose fist
            k.box(g + V((0.02, 0, -0.03)), (0.16, 0.17, 0.21), 'leather_dark', F, rot=(0, 14, 0), bevel=0.07)
            k.tube([g + V((0.10, -0.12, 0.12)), g + V((0.20, -0.05, 0.02)), g + V((0.20, 0.04, -0.12))], [0.085, 0.08, 0.06],
                   'leather_dark', F, n=6)
    mirror(side)

    k.ball((0.0, -0.95, 4.98), (0.33, 0.30, 0.30), 'leather', wmix('chest', 'arm_R', 0.4), seg=(8, 6), tint=worn())
    # ---- a layered leather spaulder on the left shoulder (the side he turns to the enemy)
    spw = wmix('chest', 'arm_L', lambda co: sstep((co.y - 0.85) / 0.5) * 0.65)
    k.ball((0.0, 1.02, 5.02), (0.42, 0.40, 0.30), 'leather_dark', spw, rot=(-18, 0, 0), seg=(10, 6), tint=worn(0.85, 8))
    k.ball((0.0, 1.16, 4.80), (0.40, 0.34, 0.30), 'leather_dark', spw, rot=(-34, 0, 0), seg=(10, 6), tint=worn(0.8, 8))
    # its strap across the chest
    sp = [torso_pt(4.98, 62, 0.05), torso_pt(4.62, 100, 0.05), torso_pt(4.22, 140, 0.05), torso_pt(3.95, 176, 0.05)]
    k.strap(sp, [(p - V((0, 0, p.z))).normalized() for p in sp], 0.11, 0.03, 'belt', 'chest', cull=False)

    # ---- the head: the heroes' skull, a weathered face with small eyes, cropped beard, greying hair swept back
    F = ('face', 0.07)
    k.loft([head_ring(r[0]) for r in HEAD], 'skin', 'head', cap1=V((HC.x - 0.02, 0, HC.z + 0.615)), soft=F)
    z = HC.z
    k.tube([(face_x(0, 0.05) - 0.03, 0, z + 0.05), (face_x(0, -0.08) + 0.05, 0, z - 0.08),
            (face_x(0, -0.2) + 0.09, 0, z - 0.2), (face_x(0, -0.27) - 0.01, 0, z - 0.275)],
           [(0.05, 0.045), (0.06, 0.05), (0.085, 0.06), (0.06, 0.03)], 'skin', 'head', n=6, ref=X, soft=F)
    for s in (1, -1):
        y = 0.185 * s
        ex = face_x(y, 0.0)
        k.ball((face_x(y, 0.085) - 0.03, y, z + 0.092), (0.075, 0.15, 0.05), 'skin', 'head', rot=(8 * s, 0, 0), seg=(8, 4), soft=F)
        k.ball((face_x(0.27 * s, -0.14) - 0.06, 0.27 * s, z - 0.14), (0.09, 0.12, 0.09), 'skin', 'head', seg=(8, 4), soft=F)
        k.ball((ex - 0.035, y, z), (0.045, 0.088, 0.046), 'sclera', 'head', seg=(6, 4))
        k.ball((ex - 0.012, y - 0.008 * s, z - 0.004), (0.028, 0.042, 0.042), 'eye', 'head', seg=(6, 4))
        k.ball((ex - 0.028, y, z + 0.036), (0.056, 0.10, 0.026), 'skin', 'head', rot=(0, 0, 0), seg=(8, 4), soft=F)   # the lid
        k.tube([(face_x(0.07 * s, 0.1) + 0.012, 0.07 * s, z + 0.092), (face_x(0.2 * s, 0.135) + 0.016, 0.2 * s, z + 0.128),
                (face_x(0.32 * s, 0.1) + 0.006, 0.32 * s, z + 0.098)], [0.028, 0.032, 0.016], 'hair', 'head', n=5, ref=X)
        ey = crom(HEAD, -0.06)[2] * s
        k.ball((HC.x - 0.03, ey + 0.012 * s, z - 0.06), (0.075, 0.035, 0.115), 'skin', 'head', rot=(0, -12, 12 * s), seg=(8, 5),
               soft=F)
        # the moustache
        k.lock([(face_x(0, -0.31) + 0.01, 0.015 * s, z - 0.315), (face_x(0.1 * s, -0.34) + 0.022, 0.1 * s, z - 0.345),
                (face_x(0.19 * s, -0.42) + 0.01, 0.19 * s, z - 0.43)], 0.06, 0.035, 'hair', 'head', n=5, ref=X, taper=[1.0, 0.85])
    k.ball((face_x(0, -0.4) - 0.012, 0, z - 0.4), (0.035, 0.115, 0.024), 'skin_lip', 'head', seg=(8, 4))
    # the beard: a cropped shell round the jaw, longer at the chin
    grey = lambda co: 0.78 + 0.22 * (0.5 + 0.5 * math.sin(co.y * 31 + co.z * 17) * math.sin(co.x * 23))
    for s in (1, -1):       # along the jaw from the ear, leaving the mouth clear
        rows = [head_ring(zz, gr, n=6, a0=s * a0, a1=s * a1)
                for zz, gr, a0, a1 in ((-0.24, 0.035, 98, 70), (-0.38, 0.05, 104, 50), (-0.51, 0.06, 108, 26), (-0.63, 0.065, 112, 2))]
        k.sheet(rows, 0.045 * s, 'hair', 'head', tint=grey, cull=False)
    k.tube([(face_x(0, -0.50) + 0.02, 0, z - 0.485), (face_x(0, -0.58) + 0.05, 0, z - 0.60), (face_x(0, -0.64) + 0.0, 0, z - 0.72)],
           [(0.13, 0.05), (0.15, 0.085), (0.09, 0.06)], 'hair', 'head', n=6, ref=X, tint=grey)
    # hair: a cap swept back off the brow, locks over the nape
    rows = [[V((HC.x - 0.02 + 0.05 * math.cos(math.radians(a)), 0.05 * math.sin(math.radians(a)), z + 0.70))
             for a in [4 + 352 * j / 12 for j in range(13)]]]
    for zz, A in ((0.585, 4), (0.52, 8), (0.42, 26), (0.30, 50), (0.14, 72), (0.0, 100), (-0.16, 118), (-0.30, 136)):
        rows.append(head_ring(zz, 0.085, n=13, a0=A, a1=360 - A))
    k.sheet(rows, 0.07, 'hair', 'head', tint=grey, cull=False)
    for i, (a, L) in enumerate(((165, 0.60), (195, 0.55), (132, 0.44), (228, 0.46))):
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        top = 0.50
        pts = []
        for j, f in enumerate((0.0, 0.3, 0.65, 1.0)):
            zz = top - L * f * 1.25
            cx, rx, wy = crom(HEAD, max(zz, -0.5))
            out = 0.04 + 0.05 * math.sin(f * math.pi) + (0.10 * f * f if zz < -0.2 else 0)
            pts.append(V((HC.x + cx + (rx + out) * ca * (0.85 if i == 5 else 1), (wy + out) * sa, HC.z + zz)))
        k.lock(pts, 0.17, 0.07, 'hair', 'head', n=5, ref=V((ca, sa, 0.2)), tint=grey)
    for dy in (0.16, -0.05, -0.24):      # swept back over the crown
        pts = [V((face_x(dy, 0.42) - 0.05, dy, z + 0.44)), V((HC.x + 0.12, dy * 1.2, z + 0.64)), V((HC.x - 0.28, dy * 1.3, z + 0.66)),
               V((HC.x - 0.55, dy * 1.2, z + 0.42))]
        k.lock(pts, 0.15, 0.06, 'hair', 'head', n=5, ref=Z, tint=grey)

    # ---- the neck wrap, the hood rolled on his shoulders, the cloak down his back (bone `scarf`)
    k.torus((-0.03, 0, 5.20), Z, 0.36, 0.15, 'cloth_trim', neckw, seg=(10, 5), squash=1.0, tint=worn(0.85, 12))
    k.ball((-0.50, 0, 5.06), (0.25, 0.54, 0.17), 'cloth_main', 'chest', rot=(0, 22, 0), seg=(10, 6), tint=worn(0.82, 9))

    def cloak_pt(z, u):
        t = (5.16 - z) / 3.21
        hw = lerp(0.72, 1.12, t ** 0.8)
        xb = -(0.50 + 0.16 * sstep(t / 0.25) + 0.05 * t + 0.10 * t * math.sin(t * math.pi * 1.7))
        fold = 0.09 * sstep(t / 0.35) * math.cos(u * math.pi * 2.5)
        return V((xb + 0.30 * abs(u) ** 2.2 * (1 - 0.4 * t) - fold, hw * u, z + 0.07 * abs(u) * t))
    rows = [[cloak_pt(zz, -1 + 2 * j / 10) for j in range(11)] for zz in (5.16, 4.92, 4.55, 4.05, 3.45, 2.85, 2.35, 1.95)]

    def cloakw(co):
        kk = sstep((4.98 - co.z) / 0.8)
        return [('chest', 1 - kk), ('scarf', kk)] if 0 < kk < 1 else [('scarf' if kk >= 1 else 'chest', 1.0)]

    def cloak_tint(co):
        t = (5.16 - co.z) / 3.21
        d = lerp(1.0, 0.66, sstep((t - 0.72) / 0.28))           # road dirt on the hem
        b = 0.88 + 0.12 * math.cos(co.y / 1.12 * math.pi * 2.5)   # the folds' hollows
        return (d * b, d * b * 0.97, d * b * 0.92)
    k.sheet(rows, -0.04, 'cloth_main', cloakw, tint=cloak_tint, cull=False)
    k.ball((-0.36, 0.30, 5.08), 0.07, 'brass', 'chest', seg=(6, 4))        # the cloak pin

    # ---- the longsword in the right fist, pointing forward and down at rest; the scabbard on the left hip
    hand = V((GRIP.x, -GRIP.y, GRIP.z))
    d = SWORD_D
    nrm = V((d.z, 0, -d.x))          # the blade's flat faces this way (so the camera above sees the broad side)
    FR = 'forearm_R'
    k.tube([hand - d * 0.46, hand + d * 0.40], [0.058, 0.066], 'leather_grip', FR, n=6, ref=nrm)
    k.ball(hand - d * 0.55, (0.12, 0.12, 0.12), 'brass', FR, seg=(6, 4))
    gq = V((1, 0, 0)).rotation_difference(d).to_euler()
    k.box(hand + d * 0.44, (0.06, 0.52, 0.07), 'iron', FR, rot=tuple(math.degrees(a) for a in gq), bevel=0.02)
    blade = []
    for f, wd, th in ((0.50, 0.17, 0.045), (1.6, 0.155, 0.04), (2.9, 0.125, 0.032), (3.42, 0.075, 0.022)):
        c = hand + d * f
        blade.append([c + Y * wd, c + nrm * th, c - Y * wd, c - nrm * th])
    k.loft(blade, 'blade', FR, 'flat', hand + d * 3.68, flat=True)
    sc0, sc1 = V((0.16, 0.84, 3.42)), V((-1.15, 1.04, 1.62))
    k.tube([sc0, sc0.lerp(sc1, 0.5), sc1], [(0.1, 0.055), (0.09, 0.05), (0.06, 0.04)], 'leather_dark', 'hips', n=6, ref=Y,
           tint=worn(0.82, 10))
    k.tube([sc1 + (sc1 - sc0).normalized() * -0.06, sc1 + (sc1 - sc0).normalized() * 0.14], [(0.072, 0.05), (0.04, 0.03)], 'brass',
           'hips', n=6, ref=Y)
    k.tube([sc0 + (sc1 - sc0).normalized() * -0.04, sc0 + (sc1 - sc0).normalized() * 0.12], [(0.115, 0.07), (0.115, 0.07)], 'brass',
           'hips', n=6, ref=Y)

    def grade(co, n, m):
        g = 1.0
        if m in ('boots', 'leather_dark', 'cloth_dark') and co.z < 1.2:
            d_ = lerp(0.74, 1.0, sstep(co.z / 0.9))             # dust on the boots
            return (d_, d_ * 0.98, d_ * 0.94)
        if m in ('leather', 'cloth_main', 'cloth_dark', 'leather_dark'):
            g *= 0.9 + 0.1 * max(0.0, n.z)                      # sun-bleached where it faces the sky
        return g

    me_ob = assemble('rider', k, ao, grade=grade, ao_dist=1.6, ao_strength=0.55, soft_d=0.16)
    rider_clips(ao)
    report('rider', ao, me_ob)
    return ao, me_ob


def rider_clips(ao):
    DOWN = V((0, 0, -1))

    def ground(spec, pts, pad=0.0):
        """The root lift that puts the lowest of pts on the ground."""
        return -min(p.z for p in posed(ao, spec, pts).values()) + pad
    feet = {}
    for sd, s in (('L', 1), ('R', -1)):
        feet['toe' + sd] = ('shin_' + sd, (0.9, 0.47 * s, 0.0))
        feet['heel' + sd] = ('shin_' + sd, (-0.36, 0.47 * s, 0.0))
        feet['knee' + sd] = ('leg_' + sd, (0.30, 0.47 * s, 1.6))

    # ---- idle: standing easy, breathing, sword lowered, the cloak stirring (2 s loop)
    def idle(t):
        b = S(t)
        return {
            'hips': {'t': (0, 0, 0.03 * b)},
            'chest': {'r': [('y', 2 + 1.5 * b)]},
            'head': {'r': [('y', -3 - 1.0 * b), ('z', 4 * S(t, 0.2))]},
            'arm_L': {'r': [('x', 7), ('y', -6 + 2 * b)]},
            'forearm_L': {'r': [('y', -12)]},
            'arm_R': {'r': [('x', -9), ('y', -14 + 2 * b)]},
            'forearm_R': {'r': [('y', -10)]},
            'leg_L': {'r': [('x', 3)]}, 'leg_R': {'r': [('x', -3)]},
            'scarf': {'r': [('y', 5 + 3 * S(t, 0.1)), ('x', 3 * S(t * 2, 0.3))]},
        }
    clip(ao, 'idle', 60, idle)

    # ---- walk: back to his horse (0.8 s loop)
    def walk(t):
        s = S(t)
        return {
            'root': {'t': (0, 0, 0.08 * abs(C(t)) - 0.05)},
            'hips': {'r': [('z', 6 * s)]},
            'chest': {'r': [('y', 6), ('z', -8 * s)]},
            'head': {'r': [('y', -6), ('z', 4 * s)]},
            'leg_L': {'r': [('y', -28 * s)]}, 'shin_L': {'r': [('y', 34 * max(0, -C(t, 0.1)) + 6)]},
            'leg_R': {'r': [('y', 28 * s)]}, 'shin_R': {'r': [('y', 34 * max(0, C(t, 0.1)) + 6)]},
            'arm_L': {'r': [('x', 7), ('y', 22 * s)]}, 'forearm_L': {'r': [('y', -18)]},
            'arm_R': {'r': [('x', -9), ('y', -14 - 8 * s)]}, 'forearm_R': {'r': [('y', -12)]},
            'scarf': {'r': [('y', 20 + 6 * S(t * 2)), ('x', 4 * s)]},
        }
    clip(ao, 'walk', 24, walk)

    # ---- ride: seated in the saddle (origin = seat), leaning in, sword raised, reins in the left hand.
    # 0.4 s loop = the horse's gallop cycle, so they bob together. The thighs lie along the saddle flaps, the
    # lower legs hang down the horse's sides.
    def ride(t):
        b = S(t)
        out = {
            'root': {'t': (0, 0, -SEAT_DROP + 0.10 * b)},
            'hips': {'r': [('y', 6 + 4 * C(t))]},
            'chest': {'r': [('y', 14 + 4 * b)]},
            'head': {'r': [('y', -16 - 4 * b)]},
            'arm_L': {'r': [('x', 8), ('y', -40 + 4 * b)]}, 'forearm_L': {'r': [('y', -58), ('z', 28)]},
            'arm_R': {'r': [('x', -24), ('y', -118 + 6 * b)]}, 'forearm_R': {'r': [('y', -24)]},
            'scarf': {'r': [('y', 64 + 8 * S(t * 2)), ('x', 8 * S(t, 0.25))]},
        }
        for sd, s in (('L', 1), ('R', -1)):
            Q = aim(DOWN, (0.60, 0.50 * s, -0.62))
            # (undo the hips' forward pitch so the thighs stay on the saddle)
            qh = R([('y', -(6 + 4 * C(t)))])
            out['leg_' + sd] = {'r': qh @ Q}
            out['shin_' + sd] = {'r': aim(DOWN, Q.inverted() @ V((-0.22, -0.20 * s, -0.95)))}
        return out
    clip(ao, 'ride', 12, ride)

    # ---- climb: lying along the boss's back, hauling himself through the fur toward the weak spot (0.8 s loop).
    # Origin = where his belly meets the fur; he faces +X (the way he climbs).
    def climb_pose(t):
        s = S(t)
        return {
            'root': {'r': [('y', 72)], 't': (-2.52, 0, 0.67 + 0.06 * abs(s))},
            'chest': {'r': [('y', 6)]},
            'head': {'r': [('y', -48)]},
            'arm_L': {'r': [('x', 14), ('y', -150 + 34 * s)]}, 'forearm_L': {'r': [('y', -20 + 20 * max(0, s))]},
            'arm_R': {'r': [('x', -14), ('y', -150 - 34 * s)]}, 'forearm_R': {'r': [('y', -20 + 20 * max(0, -s))]},
            'leg_L': {'r': [('x', 12), ('y', -40 - 26 * s)]}, 'shin_L': {'r': [('y', 85 + 10 * s)]},
            'leg_R': {'r': [('x', -12), ('y', -40 + 26 * s)]}, 'shin_R': {'r': [('y', 85 - 10 * s)]},
            'scarf': {'r': [('y', -5 + 3 * S(t * 2))]},
        }
    clip(ao, 'climb', 24, climb_pose)

    # ---- attack: the stab into the weak spot, from the climbing grip (0.6 s, plays once, ends back in the grip)
    c0 = climb_pose(0)
    rear = {
        'root': {'r': [('y', 28)], 't': (-1.03, 0, 0.0)},
        'chest': {'r': [('y', -10)]}, 'head': {'r': [('y', -6)]},
        'arm_L': {'r': [('x', -10), ('y', -175)]}, 'forearm_L': {'r': [('y', -40)]},
        'arm_R': {'r': [('x', 10), ('y', -175)]}, 'forearm_R': {'r': [('y', -40)]},
        'leg_L': {'r': [('x', 12), ('y', -95)]}, 'shin_L': {'r': [('y', 120)]},
        'leg_R': {'r': [('x', -12), ('y', -95)]}, 'shin_R': {'r': [('y', 120)]},
        'scarf': {'r': [('y', 26)]},
    }
    stab = {
        'root': {'r': [('y', 58)], 't': (-2.06, 0, 0.38)},
        'chest': {'r': [('y', 20)]}, 'head': {'r': [('y', -30)]},
        'arm_L': {'r': [('x', -14), ('y', -40)]}, 'forearm_L': {'r': [('y', 25)]},
        'arm_R': {'r': [('x', 14), ('y', -40)]}, 'forearm_R': {'r': [('y', 25)]},
        'leg_L': {'r': [('x', 12), ('y', -80)]}, 'shin_L': {'r': [('y', 110)]},
        'leg_R': {'r': [('x', -12), ('y', -80)]}, 'shin_R': {'r': [('y', 110)]},
        'scarf': {'r': [('y', -6)]},
    }
    clip(ao, 'attack', 18, [(0, c0), (6, rear), (9, stab), (12, stab), (18, c0)], loop=False)

    # ---- fall: shaken off and flung: tumbles backward, lands flat on his back centred on the origin (head toward
    # -X), lies dazed (1 s, holds the last pose)
    up = idle(0)
    fly = {
        'root': {'r': [('y', -60)], 't': (1.75, 0, 2.1)},
        'chest': {'r': [('y', -10)]}, 'head': {'r': [('y', 20)]},
        'arm_L': {'r': [('x', 70), ('y', -60)]}, 'forearm_L': {'r': [('y', -30)]},
        'arm_R': {'r': [('x', -70), ('y', -80)]}, 'forearm_R': {'r': [('y', -20)]},
        'leg_L': {'r': [('x', 10), ('y', -50)]}, 'shin_L': {'r': [('y', 60)]},
        'leg_R': {'r': [('x', -10), ('y', -20)]}, 'shin_R': {'r': [('y', 30)]},
        'scarf': {'r': [('y', 40)]},
    }
    flat = {
        'root': {'r': [('y', -90)], 't': (3.1, 0, 0.70)},
        'head': {'r': [('y', 6), ('x', 10)]},
        'arm_L': {'r': [('x', 62)]}, 'forearm_L': {'r': [('y', -20)]},
        'arm_R': {'r': [('x', -66), ('y', -4)]}, 'forearm_R': {'r': [('y', -8)]},
        'leg_L': {'r': [('x', 12), ('y', -18)]}, 'shin_L': {'r': [('y', 26)]},
        'leg_R': {'r': [('x', -8)]},
        'scarf': {'r': [('y', 3)]},
    }
    bounce = merge(flat, {'root': {'t': (0, 0, 0.5)}, 'leg_L': {'r': [('y', -30)]}, 'arm_L': {'r': [('y', -30)]}})
    clip(ao, 'fall', 30, [(0, up), (7, fly), (14, flat), (18, bounce), (22, flat), (30, flat)], loop=False)

    # ---- death: staggers, knees buckle, falls on his face, the sword arm flung out (1.2 s, holds)
    stag = {
        'root': {'r': [('y', -10)]}, 'chest': {'r': [('y', -14)]}, 'head': {'r': [('y', -20)]},
        'arm_L': {'r': [('x', 30), ('y', -30)]}, 'forearm_L': {'r': [('y', -40)]},
        'arm_R': {'r': [('x', -30), ('y', -10)]}, 'forearm_R': {'r': [('y', -20)]},
        'leg_L': {'r': [('y', -14)]}, 'leg_R': {'r': [('y', 10)]}, 'scarf': {'r': [('y', -8)]},
    }
    kneel = {
        'root': {'r': [('y', 20)]}, 'chest': {'r': [('y', 16)]}, 'head': {'r': [('y', 16)]},
        'arm_L': {'r': [('x', 10), ('y', 10)]}, 'arm_R': {'r': [('x', -14), ('y', -30)]}, 'forearm_R': {'r': [('y', -30)]},
        'leg_L': {'r': [('y', -70)]}, 'shin_L': {'r': [('y', 110)]},
        'leg_R': {'r': [('y', -50)]}, 'shin_R': {'r': [('y', 100)]}, 'scarf': {'r': [('y', 6)]},
    }
    kneel['root']['t'] = (0, 0, ground(kneel, feet, 0.0))
    down = {
        'root': {'r': [('y', 90)], 't': (-3.2, 0, 0.60)}, 'head': {'r': [('z', 50), ('y', -10)]},
        'arm_L': {'r': [('x', 24), ('y', -40)]}, 'forearm_L': {'r': [('y', -30)]},
        'arm_R': {'r': [('x', -60), ('y', -100)]}, 'forearm_R': {'r': [('y', 10)]},
        'leg_L': {'r': [('x', 6), ('y', -8)]}, 'shin_L': {'r': [('y', 20)]},
        'leg_R': {'r': [('x', -6)]}, 'shin_R': {'r': [('y', 10)]},
        'scarf': {'r': [('y', 8), ('x', 6)]},
    }
    clip(ao, 'death', 36, [(0, up), (8, stag), (16, kneel), (26, down), (30, merge(down, {'root': {'t': (0, 0, 0.15)}})),
                           (36, down)], loop=False)
