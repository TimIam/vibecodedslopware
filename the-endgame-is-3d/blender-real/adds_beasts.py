# The Endgame is 3D, real look: the adds that are not people (blender-real/adds.py): the bone cow and the bone pig
# (one four-legged skeleton, two species), and the three that are not skeletons: the gnasher, the spitter and (in
# adds_necro.py) the necromancer. The cow, the pig, the gnasher and the spitter stand on the toon rigs unchanged
# (blender/adds.py builds the armature, every clip and the sockets; only the mesh is new).

import math, random
from adds_kit import *        # noqa: F401,F403

# ================================================================================================ bone cow / bone pig

Q_COL = {'shade': '#2a221a', 'bone': '#d0c096', 'tooth': '#dacfa8', 'socket': '#15100c', 'horn': '#8f8266', 'hoof': '#3d342c',
         'leather': '#6e4a2e', 'brass': '#b08a3c', 'brass_dark': '#6f5a2c', 'apple': '#a8372a', 'leaf': '#5d8a3c', 'wood': '#5c4028'}
Q_GLOW = {'glow_socket': ('#7cff8a', 2.2)}


def quad(B, arm, pig):
    """A cow's skeleton in the toon rig's cow space; the pig is the same plan mapped into its squashed rig with its
    own skull, tusks and tail (the toon pig is the cow build scaled 0.64, 0.95, 0.6)."""
    sx, sy, sz = (0.64, 0.95, 0.6) if pig else (1.0, 1.0, 1.0)
    rk = 1.05 if pig else 1.3
    bd = 0.55 if pig else 0.0          # the pig's barrel hangs lower between its legs
    Q = lambda x, y, z: V((x * sx, y * sy, z * sz))
    bn = 'bone'
    rnd = random.Random(5 if pig else 4)

    # the back: one column, vertebra by vertebra; the cow's tall spines over the shoulders
    sp = [(-3.7, 4.56), (-3.2, 4.68), (-2.7, 4.76), (-2.2, 4.8), (-1.7, 4.83), (-1.2, 4.85), (-0.7, 4.86), (-0.2, 4.86), (0.3, 4.85),
          (0.8, 4.83), (1.3, 4.8), (1.8, 4.74), (2.35, 4.6)]
    B.tube([Q(x, 0, z) for x, z in sp], [(0.2 if i % 2 == 0 else 0.14) * rk for i in range(len(sp))], bn, 'body', seg=5, tint=0.95)
    for x, h in ((1.9, 0.55), (1.5, 0.8), (1.1, 0.78), (0.7, 0.62), (0.3, 0.45), (-0.2, 0.32), (-0.8, 0.26), (-1.5, 0.26), (-2.2, 0.3)):
        if pig:
            h = 0.3 + 0.25 * h
        B.tube([Q(x, 0, 4.82), Q(x - 0.22, 0, 4.82 + h)], [(0.13 * rk, 0.06 * rk), (0.09 * rk, 0.04 * rk)], bn, 'body', seg=4, up=(1, 0, 0))
    # ribs: a barrel, the front ones down to the breastbone, the last ones short
    for i, (x0, k) in enumerate(((1.85, 0.82), (1.4, 0.95), (0.95, 1.0), (0.5, 1.0), (0.05, 0.97), (-0.4, 0.9), (-0.85, 0.78), (-1.3, 0.62))):
        for s in (1, -1):
            pts = [Q(x0, 0.16 * s, 4.74), Q(x0 - 0.06, 0.82 * k * s, 4.52), Q(x0 - 0.16, 1.28 * k * s, 3.9 - bd * 0.4), Q(x0 - 0.3, 1.24 * k * s, 3.25 - bd * 0.8)]
            if i < 5:
                pts.append(Q(x0 - 0.36, 0.64 * k * s, 2.72 - bd))
                if i < 4:
                    pts.append(Q(x0 - 0.3, 0.1 * s, 2.56 - bd))
            B.tube(pts, [(0.11 * rk, 0.055 * rk)] * len(pts), bn, 'body', seg=3, up=(1, 0, 0), tint=1.02 if i % 2 else 0.97)
    B.sphere(Q(0.4, 0, 3.72 - bd * 0.5), (1.3 * sx, 0.8 * sy, (0.8 + bd * 0.5) * sz), 'shade', 'body', seg=(7, 4))
    B.tube([Q(1.9, 0, 2.86 - bd * 0.6), Q(1.0, 0, 2.58 - bd), Q(-0.1, 0, 2.5 - bd)], [(0.1 * rk, 0.16 * rk), (0.09 * rk, 0.14 * rk), (0.05 * rk, 0.08 * rk)], bn, 'body',
           seg=4, up=(0, 0, 1))
    for s in (1, -1):
        # shoulder blade, hip bone (hook forward and out, pin behind), the bar under the socket
        B.plate([Q(2.08, 0.98 * s, 3.82), Q(2.32, 0.78 * s, 4.98), Q(1.7, 0.7 * s, 5.14), Q(1.18, 0.74 * s, 5.0)][::s], 0.1 * rk, bn, 'body', tint=0.94)
        B.plate([Q(-2.3, 0.22 * s, 4.86), Q(-2.2, 1.28 * s, 4.72), Q(-2.95, 1.0 * s, 3.9), Q(-3.98, 0.72 * s, 4.3), Q(-3.4, 0.2 * s, 4.7)][::s],
                0.14 * rk, bn, 'body', tint=0.98)
        B.tube([Q(-2.95, 0.92 * s, 3.86), Q(-3.5, 0.5 * s, 3.62), Q(-3.98, 0.7 * s, 4.26)], [0.13 * rk, 0.1 * rk, 0.12 * rk], bn, 'body', seg=3)
    # legs: each one bone of the rig, drawn with its real joints
    for s, fl, bl in ((1, 'leg_FL', 'leg_BL'), (-1, 'leg_FR', 'leg_BR')):
        y = 0.9 * s
        B.sphere(Q(2.0, y, 3.74), 0.24 * rk, bn, fl, seg=(5, 3))
        B.long_bone(Q(2.0, y, 3.74), Q(1.56, y, 2.86), 0.15 * rk, 0.22 * rk, 0.22 * rk, bn, fl)
        B.long_bone(Q(1.56, y, 2.82), Q(1.95, y, 1.56), 0.12 * rk, 0.22 * rk, 0.2 * rk, bn, fl)
        B.tube([Q(1.56, y, 2.84), Q(1.22, y, 3.12)], [0.11 * rk, 0.08 * rk], bn, fl, seg=3)              # the elbow's point
        B.long_bone(Q(1.95, y, 1.52), Q(2.0, y, 0.6), 0.1 * rk, 0.19 * rk, 0.17 * rk, bn, fl)
        B.sphere(Q(-3.0, y, 3.84), 0.25 * rk, bn, bl, seg=(5, 3))
        B.long_bone(Q(-3.0, y, 3.84), Q(-2.42, y, 2.76), 0.16 * rk, 0.22 * rk, 0.25 * rk, bn, bl)
        B.sphere(Q(-2.24, y, 2.74), (0.1 * rk, 0.12 * rk, 0.14 * rk), bn, bl, seg=(4, 3))
        B.long_bone(Q(-2.42, y, 2.72), Q(-3.3, y, 1.66), 0.12 * rk, 0.23 * rk, 0.18 * rk, bn, bl)
        B.tube([Q(-3.28, y, 1.6), Q(-3.66, y, 2.02)], [0.13 * rk, 0.09 * rk], bn, bl, seg=3)             # the hock's point
        B.long_bone(Q(-3.3, y, 1.62), Q(-3.06, y, 0.6), 0.1 * rk, 0.19 * rk, 0.17 * rk, bn, bl)
        for x, bone in ((2.0, fl), (-3.06, bl)):
            for d in (1, -1):
                yy = y + 0.13 * d * rk
                B.tube([Q(x, yy, 0.6), Q(x + 0.14, yy + 0.03 * d, 0.3)], [0.085 * rk, 0.1 * rk], bn, bone, seg=3)
                p0, p1, p2 = Q(x + 0.14, yy + 0.03 * d, 0.3), Q(x + 0.26, yy + 0.05 * d, 0.14), Q(x + 0.5, yy + 0.06 * d, 0.03)
                p0.z, p1.z, p2.z = 0.3 * max(sz, 0.8), 0.14, 0.03
                B.tube([p0, p1, p2], [(0.13 * rk, 0.12 * rk), (0.15 * rk, 0.13 * rk), (0.05 * rk, 0.04 * rk)], 'hoof', bone, seg=4, up=(0, 0, 1))
    # the neck
    nk = [(2.35, 4.6), (2.7, 4.8), (3.05, 5.0), (3.4, 5.17), (3.72, 5.32)]
    B.tube([Q(x, 0, z) for x, z in nk], [0.25 * rk, 0.18 * rk, 0.24 * rk, 0.17 * rk, 0.22 * rk], bn, 'neck', seg=5, tint=0.95)
    # the skull: sections along the muzzle (top, cheek, underside)
    if pig:
        st = [(3.3, 0.5, 5.0, 6.5, 0.44), (3.75, 0.7, 4.9, 6.7, 0.62), (4.4, 0.78, 4.86, 6.2, 0.7), (5.1, 0.58, 4.86, 5.8, 0.56),
              (5.8, 0.5, 4.86, 5.66, 0.5), (6.2, 0.52, 4.86, 5.72, 0.52)]
    else:
        st = [(3.4, 0.5, 5.1, 5.96, 0.44), (3.8, 0.68, 5.04, 6.14, 0.62), (4.4, 0.76, 5.0, 6.0, 0.66), (5.0, 0.54, 4.98, 5.62, 0.44),
              (5.6, 0.46, 4.96, 5.36, 0.36), (6.0, 0.46, 4.96, 5.24, 0.38)]
    rings = []
    for x, hw, z0, z1, tw in st:
        zm = z0 + (z1 - z0) * 0.45
        rings.append([Q(x, tw * 0.6, z1), Q(x, hw, zm), Q(x, hw * 0.8, z0), Q(x, -hw * 0.8, z0), Q(x, -hw, zm), Q(x, -tw * 0.6, z1)])
    B.loft(rings, bn, 'head', tint=1.03)
    for s in (1, -1):
        ex, ez = (4.45, 5.56)
        ey = 0.6 if pig else 0.72
        B.sphere(Q(ex, ey * s, ez), (0.2 * sx + 0.06, 0.1, 0.24 * sz + 0.06), 'socket', 'head', seg=(5, 3))
        B.sphere(Q(ex + 0.02, (ey + 0.08) * s, ez), (0.07, 0.05, 0.07), 'glow_socket', 'head', seg=(4, 2))
        # brow and cheek ridge
        B.tube([Q(ex - 0.45, ey * s, ez + 0.3), Q(ex, (ey + 0.12) * s, ez + 0.36), Q(ex + 0.45, ey * s, ez + 0.2)], 0.09 * rk, bn, 'head', seg=3)
        B.tube([Q(ex - 0.5, (ey + 0.02) * s, ez - 0.3), Q(ex + 0.1, (ey + 0.1) * s, ez - 0.36), Q(ex + 0.7, (ey - 0.12) * s, ez - 0.4)], 0.08 * rk, bn, 'head', seg=3)
        # nostril hollow
        B.sphere(Q(5.94 if not pig else 6.2, 0.17 * s, 5.14 if not pig else 5.3), (0.08, 0.09, 0.08), 'socket', 'head', seg=(4, 2))
        # cheek teeth above, the jaw's branch and bar with its own row below
        B.tube([Q(4.5, 0.34 * s, 4.98), Q(5.0, 0.3 * s, 4.95), Q(5.45, 0.26 * s, 4.94)], [(0.07 * rk + 0.02, 0.06)] * 3, 'tooth', 'head', seg=3, up=(0, 0, 1), jit=0)
        jx = 0.3 if pig else 0.0
        B.tube([Q(3.78, 0.52 * s, 5.22), Q(3.82, 0.5 * s, 4.62 - jx * 0.5), Q(4.4, 0.42 * s, 4.52 - jx * 0.5), Q(5.2 + jx, 0.24 * s, 4.56 - jx * 0.4), Q(5.74 + jx, 0.1 * s, 4.6 - jx * 0.3)],
               [(0.07, 0.16 * rk), (0.07, 0.2 * rk), (0.07, 0.16 * rk), (0.07, 0.12 * rk), (0.08, 0.1 * rk)], bn, 'jaw', seg=4, up=(0, s, 0), tint=0.97)
        B.tube([Q(4.5, 0.36 * s, 4.74), Q(5.0, 0.28 * s, 4.74), Q(5.45, 0.2 * s, 4.74)], [(0.06 * rk + 0.02, 0.05)] * 3, 'tooth', 'jaw', seg=3, up=(0, 0, 1), jit=0)
        if pig:
            B.tube([Q(5.2, 0.4 * s, 4.66), Q(5.36, 0.72 * s, 5.1), Q(5.24, 0.94 * s, 5.7), Q(4.96, 0.9 * s, 6.2)], [0.1, 0.09, 0.065, 0.0], 'tooth', 'jaw', seg=4)
        else:
            B.tube([Q(3.78, 0.55 * s, 5.98), Q(3.66, 1.05 * s, 6.14), Q(3.66, 1.46 * s, 6.42), Q(3.88, 1.6 * s, 6.98)], [0.27, 0.24, 0.16, 0.0], 'horn', 'head', seg=5,
                   tint=lambda p: 1.15 - 0.45 * sstep(6.0, 7.0, p.z))
    B.tube([Q(5.62, 0.18, 4.66), Q(5.8, 0, 4.68), Q(5.62, -0.18, 4.66)], [(0.05, 0.07)] * 3, 'tooth', 'jaw', seg=3, up=(0, 0, 1), jit=0)
    if pig:
        # the flat of the snout; the apple it was served with; a tail that kept its curl
        B.sphere(Q(6.22, 0, 5.28), (0.06, 0.5, 0.3), bn, 'head', seg=(6, 3), tint=0.92)
        ap = Q(6.1, 0, 4.72) + V((0.12, 0, -0.04))
        B.sphere(ap, (0.3, 0.32, 0.29), 'apple', 'jaw', seg=(7, 5), warp=lambda p: (p[0], p[1], p[2] * (1 - 0.18 * max(0, 1 - 4 * (p[0] ** 2 + p[1] ** 2)))))
        B.tube([ap + V((0, 0, 0.24)), ap + V((0.05, 0.03, 0.42))], [0.025, 0.02], 'wood', 'jaw', seg=3)
        B.leaf(ap + V((0.03, 0.02, 0.36)), (0.4, 0.5, 0.4), 0.36, 0.11, 'leaf', 'jaw', flat=0.3)
        t0 = Q(-3.7, 0, 4.6)
        pts = [t0] + [t0 + V((-0.22 - 0.07 * k + 0.26 * math.cos(k * 1.25 + 2.6), 0.09 * k - 0.1, 0.1 + 0.26 * math.sin(k * 1.25 + 2.6))) for k in range(1, 8)]
        B.tube(pts, [0.09, 0.075, 0.08, 0.065, 0.065, 0.05, 0.045, 0.0], bn, 'tail', seg=4)
    else:
        tl = [(-3.7, 4.6), (-4.1, 4.3), (-4.3, 3.9), (-4.4, 3.45), (-4.42, 3.0), (-4.38, 2.55), (-4.32, 2.15)]
        B.tube([Q(x, 0, z) for x, z in tl], [0.15, 0.1, 0.12, 0.08, 0.095, 0.065, 0.07], bn, 'tail', seg=4)
        # she kept her bell: a strap, a dented brass bell, the clapper
        ring = [Q(2.78 + 0.1 * math.sin(a), 0.36 * math.sin(a), 4.84 - 0.44 * math.cos(a) + 0.02) for a in (2 * pi * k / 8 for k in range(8))]
        B.tube(ring, (0.035, 0.1), 'leather', 'neck', seg=4, loop=True, up=(1, 0, 0))
        B.push((2.7, 0, 4.38), (0, 6, 0))
        B.lathe([(0.0, 0.03), (0.16, 0.02), (0.24, -0.1), (0.3, -0.42), (0.42, -0.62), (0.44, -0.68), (0.36, -0.66), (0.0, -0.5)], 'brass', 'neck', seg=8,
                tint=lambda p: 0.8 + 0.25 * max(0, noise3(p, 3.0)))
        B.sphere((0.05, 0, -0.74), 0.11, 'brass_dark', 'neck', seg=(5, 3))
        B.pop()
    return {'colors': dict(Q_COL), 'glow': dict(Q_GLOW), 'height': 4.2 if pig else 7.0, 'ao_dist': 0.9 if pig else 1.3}


def cow(B, arm):
    return quad(B, arm, False)


def pig(B, arm):
    return quad(B, arm, True)


# ================================================================================================ gnasher
# A small shaggy brute, all underbite: the boss's own breed in the size of a dog. Its coat is the boss's (the engine
# tints fur / fur_belly / fur_dark from the coat ramp), modelled as locks: no shell fur on adds.

G_COL = {'fur': '#7a5232', 'fur_belly': '#5c3a24', 'fur_dark': '#49301e', 'mouth': '#3a1212', 'tongue': '#a85a5a', 'tooth': '#dcd2ae',
         'eye': '#d9a92a', 'pupil': '#14100c', 'horn': '#8f8266', 'nose': '#241812', 'claw': '#2c241c', 'skin_gum': '#6a2a26'}


def gnasher(B, arm):
    rnd = random.Random(21)
    NECK = V((0.55, 0, 2.55))

    def W_bh(p):      # body ↔ head across the neck
        t = sstep(-0.25, 0.75, (p.x - 0.0) * 0.8 + (p.z - 2.35) * 0.6)
        return {'body': 1 - t, 'head': t}

    def W_leg(bone, x0):
        def f(p):
            t = sstep(1.75, 1.15, p.z)
            return {'body': 1 - t, bone: t}
        return f

    shade = lambda p: 0.82 + 0.2 * sstep(1.0, 3.2, p.z)
    # the trunk: deep chest, high shoulders, a small rump
    rings = []
    for x, cz, rz, ry in ((-2.05, 2.15, 0.55, 0.6), (-1.6, 2.1, 1.0, 1.1), (-0.8, 2.08, 1.24, 1.36), (0.0, 2.16, 1.36, 1.46), (0.6, 2.3, 1.3, 1.36), (1.0, 2.45, 1.05, 1.1)):
        ring = []
        for k in range(10):
            a = 2 * pi * k / 10
            ring.append(V((x, math.sin(a) * ry, cz + math.cos(a) * rz * (1.0 if math.cos(a) > 0 else 0.82))))
        rings.append(ring)
    B.loft(rings, 'fur', W_bh, tint=shade)
    B.sphere((-0.5, 0, 1.42), (1.25, 1.0, 0.5), 'fur_belly', 'body', seg=(8, 4), tint=0.9)
    # the head: a broad skull, heavy brow, the muzzle short and flat
    HC = V((1.35, 0, 2.95))
    B.sphere(HC, (1.2, 1.22, 0.95), 'fur', 'head', seg=(10, 6), tint=shade,
             warp=lambda p: (p[0] * (1.0 if p[0] < 0.2 else 0.86), p[1] * (1.0 - 0.18 * max(0, p[2])), p[2] * (1.0 if p[2] > 0 else 0.8)))
    B.sphere((2.15, 0, 2.72), (0.62, 0.8, 0.46), 'fur_belly', 'head', seg=(8, 4), tint=1.05)     # the muzzle
    B.sphere((2.72, 0, 2.86), (0.2, 0.3, 0.17), 'nose', 'head', seg=(6, 3))
    for s in (1, -1):
        # small eyes deep under the brow, a horn nub, a ragged ear
        B.sphere((2.18, 0.55 * s, 3.2), (0.12, 0.15, 0.13), 'eye', 'head', seg=(6, 4))
        B.sphere((2.275, 0.56 * s, 3.2), (0.04, 0.06, 0.09), 'pupil', 'head', seg=(4, 2))
        B.tube([(1.75, 0.15 * s, 3.52), (2.22, 0.55 * s, 3.42), (2.05, 0.98 * s, 3.26)], [(0.2, 0.14), (0.24, 0.15), (0.14, 0.1)], 'fur_dark', 'head', seg=5,
               up=(0, 0, 1))
        B.tube([(1.25, 0.6 * s, 3.62), (1.15, 0.86 * s, 4.1), (1.2, 1.0 * s, 4.42)], [0.25, 0.17, 0.0], 'horn', 'head', seg=5,
               tint=lambda p: 1.15 - 0.4 * sstep(3.7, 4.4, p.z))
        E = 'ear_L' if s > 0 else 'ear_R'
        B.tube([(0.85, 1.0 * s, 3.3), (0.6, 1.45 * s, 3.55), (0.3, 1.9 * s, 3.62), (0.05, 2.18 * s, 3.5)], [(0.2, 0.3), (0.12, 0.36), (0.08, 0.26), 0.0], 'fur', lambda p, E=E, s=s: {'head': 1 - sstep(1.0, 1.3, abs(p.y)), E: sstep(1.0, 1.3, abs(p.y))},
               seg=5, up=(0, 0, 1), tint=0.9)
        B.leaf((0.45, 1.6 * s, 3.5), (-0.3, 0.6 * s, -0.7), 0.5, 0.12, 'fur_dark', E, flat=0.4)
        # the upper fangs, over the lip
        B.tube([(2.42, 0.5 * s, 2.5), (2.5, 0.52 * s, 2.18)], [0.1, 0.0], 'tooth', 'head', seg=4)
    # the jaw: a scoop that sticks out past the face, gums, a fence of teeth, two tusks, the tongue
    B.sphere((1.55, 0, 1.98), (1.42, 1.3, 0.62), 'fur', 'jaw', seg=(10, 5), tint=0.92,
             warp=lambda p: (p[0], p[1] * (1 - 0.2 * max(0, p[0])), p[2] if p[2] < 0.25 else 0.25 + (p[2] - 0.25) * 0.3))
    B.sphere((1.62, 0, 2.2), (1.2, 1.08, 0.2), 'mouth', 'jaw', seg=(8, 3))
    B.tube([(1.2, 0, 2.3), (1.9, 0, 2.38), (2.5, 0, 2.34)], [(0.3, 0.1), (0.36, 0.11), (0.16, 0.06)], 'tongue', 'jaw', seg=5, up=(0, 1, 0))
    gum = []
    for a in (-80, -52, -26, 0, 26, 52, 80):
        r = math.radians(a)
        gum.append(V((1.55 + math.cos(r) * 1.24, math.sin(r) * 1.12, 2.3)))
    B.tube(gum, (0.09, 0.1), 'skin_gum', 'jaw', seg=3, up=(0, 0, 1))
    for a in (-70, -46, -24, -8, 8, 24, 46, 70):
        r = math.radians(a)
        big = abs(a) == 46
        p = V((1.55 + math.cos(r) * 1.24, math.sin(r) * 1.12, 2.32))
        h = 0.95 if big else 0.42 + 0.14 * rnd.random()
        B.tube([p, p + V((0.02 * math.cos(r), 0.02 * math.sin(r), h * 0.5)), p + V((-0.06 * math.cos(r), -0.04 * math.sin(r), h))],
               [0.17 if big else 0.11, 0.13 if big else 0.085, 0.0], 'tooth', 'jaw', seg=4, tint=1.0 if big else 0.95)
    # legs: bowed, thick, with dark paws and claws
    for s, fl, bl in ((1, 'leg_FL', 'leg_BL'), (-1, 'leg_FR', 'leg_BR')):
        y = 0.95 * s
        for x, bone, front in ((1.1, fl, True), (-1.25, bl, False)):
            B.tube([(x - (0.0 if front else 0.15), y * 0.92, 1.9), (x + (0.06 if front else -0.22), y * 1.06, 1.25), (x + (0.0 if front else 0.05), y * 1.02, 0.62), (x + 0.06, y, 0.26)],
                   [(0.5, 0.48), (0.42, 0.4), (0.33, 0.31), (0.34, 0.33)], 'fur', W_leg(bone, x), seg=7, caps=(False, True), tint=shade)
            B.sphere((x + 0.26, y, 0.2), (0.5, 0.4, 0.22), 'fur_dark', bone, seg=(7, 3))
            for d in (-1, 0, 1):
                B.tube([(x + 0.62, y + 0.2 * d, 0.2), (x + 0.86, y + 0.25 * d, 0.06)], [0.07, 0.0], 'claw', bone, seg=3)
            for j in range(2):       # shag at the elbow and hock
                B.leaf((x - 0.3, y * 1.05, 1.25 - 0.25 * j), (-0.6, 0.2 * s, -0.75), 0.6, 0.2, 'fur_dark', W_leg(bone, x), flat=0.45, bend=0.2)
    # the coat: a mane of locks down the neck and back, a ruff under the jaw, shag on the flanks, a tufted stub of a tail
    for i in range(9):
        t = i / 8
        x = 1.5 - t * 3.3
        z = 3.74 - 0.28 * t - 0.5 * max(0, t - 0.75) * 2 + (0.1 if i < 3 else 0)
        ln = 0.95 - 0.35 * abs(t - 0.3)
        for dy in ((0,) if i % 2 == 0 else (-0.4, 0.4)):
            B.leaf((x, dy, z - 0.3 - abs(dy) * 0.3), (-0.9, dy * 0.7, 0.36 - 0.2 * t), ln * 1.15, 0.4, 'fur_dark' if i in (0, 2) else 'fur', W_bh, flat=0.55, bend=0.7,
                   tint=1.02 - 0.1 * rnd.random())
    for i in range(7):
        a = math.radians(-78 + i * 26)
        B.leaf((0.95 + 0.2 * math.cos(a), math.sin(a) * 1.12, 2.2 - 0.25 * math.cos(a)), (-0.1, math.sin(a) * 0.4, -1), 0.8 - 0.2 * abs(math.sin(a)), 0.3, 'fur_belly', W_bh,
               flat=0.5, tint=0.95)
    for s in (1, -1):
        for x, z, ln in ((0.3, 2.9, 1.0), (-0.4, 2.95, 1.1), (-1.1, 2.85, 1.0), (-1.7, 2.6, 0.8), (-0.1, 2.2, 0.85), (-0.9, 2.15, 0.85), (0.5, 3.3, 0.9), (-0.7, 3.35, 0.9)):
            B.leaf((x, s * (1.28 if z > 2.5 else 1.4) * (1 - 0.1 * abs(x + 0.4)) * (0.8 if z > 3.2 else 1), z), (-0.6, 0.25 * s, -0.75), ln, 0.36, 'fur' if z > 2.5 else 'fur_belly', 'body', flat=0.5, bend=0.25,
                   tint=0.92 + 0.1 * rnd.random())
        B.leaf((1.2, 1.12 * s, 2.75), (-0.4, 0.5 * s, -0.8), 0.7, 0.26, 'fur', 'head', flat=0.5, bend=0.2)     # cheek ruff
    B.tube([(-1.95, 0, 2.3), (-2.45, 0, 2.75), (-2.7, 0, 3.3)], [0.3, 0.24, 0.16], 'fur_dark', lambda p: {'body': 1 - sstep(-2.0, -2.3, p.x), 'tail': sstep(-2.0, -2.3, p.x)}, seg=5)
    for d in ((-0.3, 0.2, 0.9), (-0.5, -0.2, 0.75), (-0.1, 0.0, 1.0), (-0.6, 0.0, 0.4)):
        B.leaf((-2.68, 0, 3.26), d, 0.6, 0.2, 'fur_dark', 'tail', flat=0.5)
    return {'colors': dict(G_COL), 'height': 4.6, 'ao_dist': 0.9}


# ================================================================================================ spitter
# A rooted pod that spits: a ribbed gourd of a body, a snout that ends in thick lips ringed with thorns, cheek sacs
# that fill, two eyes on stalks, a sprout, roots.

S_COL = {'skin_pod': '#a5482e', 'skin_pod_dark': '#6e2c1c', 'skin_sac': '#c9774c', 'lip': '#5e1f16', 'mouth': '#1e0a08', 'sclera': '#d8d0b4', 'pupil': '#120c08',
         'eye': '#7a8a2a', 'leaf': '#5d8a3c', 'leaf_dark': '#3f6a2c', 'root': '#5a4028', 'horn_thorn': '#3a2a1c', 'skin_wart': '#b46a3e'}
S_GLOW = {'glow_spit': ('#9ae03a', 2.0)}


def spitter(B, arm):
    rnd = random.Random(31)

    def W_bh(p):
        t = sstep(2.3, 3.5, p.z)
        return {'body': 1 - t, 'head': t}

    def lobed(cz, R, Hh, n, lobes, depth, rows, zlo=-1.0, zhi=1.0, cx=0.0, power=1.0):
        rings = []
        for j in range(rows + 1):
            v = zlo + (zhi - zlo) * j / rows
            rr = math.sqrt(max(0.0, 1 - v * v)) ** power
            if rr < 1e-3:
                rings.append([V((cx, 0, cz + v * Hh))])
                continue
            ring = []
            for k in range(n):
                a = 2 * pi * k / n
                ring.append(V((cx + math.cos(a) * R * rr * (1 + depth * math.cos(a * lobes)), math.sin(a) * R * rr * (1 + depth * math.cos(a * lobes)), cz + v * Hh)))
            rings.append(ring)
        return rings

    mott = lambda p: 0.86 + 0.16 * sstep(0.5, 4.5, p.z) + 0.08 * noise3(p, 1.3)
    # the body: a gourd with eight ribs, squat on the ground; a darker seam in each groove
    B.loft(lobed(1.95, 2.45, 2.0, 16, 8, 0.07, 7, zlo=-0.9, zhi=0.92), 'skin_pod', W_bh, tint=mott)
    for k in range(8):
        a = 2 * pi * (k + 0.5) / 8
        pts = []
        for v in (-0.8, -0.4, 0.0, 0.4, 0.75):
            rr = math.sqrt(1 - v * v) * 2.45 * 0.945
            pts.append(V((math.cos(a) * rr, math.sin(a) * rr, 1.95 + v * 2.0)))
        B.tube(pts, [(0.03, 0.09), (0.05, 0.12), (0.05, 0.13), (0.05, 0.12), (0.03, 0.08)], 'skin_pod_dark', W_bh, seg=3, up=(0, 0, 1))
    # the head: a smaller bulb on top, drawn out forward into the snout
    B.loft(lobed(3.6, 1.95, 1.4, 12, 6, 0.05, 6, zlo=-0.7, zhi=1.0, cx=0.2), 'skin_pod', W_bh, tint=mott)
    sn = [(1.3, 1.25, 1.2), (1.8, 0.98, 0.98), (2.15, 0.8, 0.8), (2.35, 0.74, 0.74)]
    rings = [[V((x, math.sin(2 * pi * k / 10) * ry, 3.3 + math.cos(2 * pi * k / 10) * rz)) for k in range(10)] for x, ry, rz in sn]
    B.loft(rings, 'skin_pod', lambda p: {'head': 1 - sstep(2.0, 2.3, p.x), 'jaw': sstep(2.0, 2.3, p.x)}, caps=(False, True), tint=mott)
    # lips: a thick wet ring, the dark of the throat, the glob that forms in it, thorns round the mouth
    lp = [V((2.42, math.sin(2 * pi * k / 10) * 0.7, 3.3 + math.cos(2 * pi * k / 10) * 0.7)) for k in range(10)]
    B.tube(lp, (0.3, 0.27), 'lip', 'jaw', seg=6, loop=True, up=(1, 0, 0))
    B.sphere((2.42, 0, 3.3), (0.16, 0.6, 0.6), 'mouth', 'jaw', seg=(8, 4))
    B.sphere((2.55, 0, 3.3), 0.5, 'glow_spit', 'spit', seg=(7, 5))
    for k in range(8):
        a = 2 * pi * (k + 0.5) / 8
        p = V((2.3, math.sin(a) * 0.98, 3.3 + math.cos(a) * 0.98))
        B.tube([p, p + V((0.5, math.sin(a) * 0.26, math.cos(a) * 0.26))], [0.1, 0.0], 'horn_thorn', 'jaw', seg=4)
    for s, ch, ey in ((1, 'cheek_L', 'eye_L'), (-1, 'cheek_R', 'eye_R')):
        # a cheek sac, veined; an eye on a stalk with a heavy lid
        B.sphere((1.15, 1.6 * s, 2.95), (0.9, 0.8, 0.9), 'skin_sac', ch, seg=(8, 5), tint=lambda p: 0.85 + 0.2 * abs(noise3(p, 2.6)))
        for j in range(3):
            a = math.radians(-50 + j * 50)
            B.tube([(1.15 + 0.3 * math.cos(a), 1.6 * s + 0.7 * s, 2.95 + 0.3 * math.sin(a)), (1.15 + 0.85 * math.cos(a), 1.6 * s + 0.36 * s, 2.95 + 0.8 * math.sin(a))],
                   [0.05, 0.03], 'skin_pod_dark', ch, seg=3)
        B.tube([(0.2, 0.85 * s, 4.3), (0.22, 0.92 * s, 4.75), (0.34, 0.95 * s, 5.2), (0.5, 0.95 * s, 5.5)], [0.3, 0.2, 0.18, 0.22], 'skin_pod', lambda p, ey=ey: {'head': 1 - sstep(4.4, 4.8, p.z), ey: sstep(4.4, 4.8, p.z)},
               seg=6, tint=mott)
        B.sphere((0.58, 0.95 * s, 5.58), 0.3, 'sclera', ey, seg=(8, 5))
        B.sphere((0.83, 0.95 * s, 5.6), (0.07, 0.13, 0.13), 'eye', ey, seg=(6, 3))
        B.sphere((0.875, 0.95 * s, 5.6), (0.04, 0.05, 0.09), 'pupil', ey, seg=(4, 2))
        B.sphere((0.5, 0.95 * s, 5.66), (0.38, 0.37, 0.33), 'skin_pod_dark', ey, seg=(8, 4), cut=lambda v: v.x > 0.35 and v.z < 0.45, thick=0.05)
    # warts, a sprout of leaves on the crown, sepals round the foot
    for _ in range(7):
        a, v = rnd.uniform(0.6, 5.7), rnd.uniform(-0.5, 0.6)
        rr = math.sqrt(1 - v * v) * 2.4
        r = rnd.uniform(0.16, 0.28)
        B.sphere((math.cos(a) * rr, math.sin(a) * rr, 1.95 + v * 2.0), (r, r, r * 0.8), 'skin_wart', W_bh, seg=(6, 3))
    for d, ln in (((0.25, 0.7, 0.8), 1.5), ((0.1, -0.8, 0.6), 1.3), ((-0.7, 0.1, 0.7), 1.1)):
        B.leaf((-0.3, 0, 4.9), d, ln, 0.36, 'leaf', 'head', flat=0.25, bend=0.25, seg=5)
    B.tube([(-0.3, 0, 4.8), (-0.4, 0, 5.3), (-0.3, 0.05, 5.7)], [0.12, 0.08, 0.05], 'leaf_dark', 'head', seg=4)
    B.sphere((-0.28, 0.06, 5.82), (0.16, 0.16, 0.22), 'leaf_dark', 'head', seg=(5, 3))
    for k in range(7):
        a = 2 * pi * k / 7 + 0.3
        B.leaf((math.cos(a) * 1.5, math.sin(a) * 1.5, 0.35), (math.cos(a), math.sin(a), 0.5), 1.7, 0.5, 'leaf_dark', 'body', flat=0.2, bend=0.3, seg=5,
               tint=0.9 + 0.2 * rnd.random())
    # roots: three that writhe (their own bones), two that only hold on
    for a, bone, ln in ((60, 'tendril_1', 1.0), (180, 'tendril_2', 1.0), (300, 'tendril_3', 1.0), (118, 'root', 0.7), (242, 'root', 0.7)):
        r = math.radians(a)
        c, sn_ = math.cos(r), math.sin(r)
        B.tube([(c * 1.6, sn_ * 1.6, 0.55), (c * (1.8 + 1.0 * ln), sn_ * (1.8 + 1.0 * ln), 0.42), (c * (1.8 + 1.8 * ln) - sn_ * 0.3, sn_ * (1.8 + 1.8 * ln) + c * 0.3, 0.2),
                (c * (1.8 + 2.5 * ln) - sn_ * 0.5, sn_ * (1.8 + 2.5 * ln) + c * 0.5, 0.06)], [0.44, 0.34, 0.2, 0.0], 'root', bone, seg=5)
        B.tube([(c * (1.8 + 1.0 * ln), sn_ * (1.8 + 1.0 * ln), 0.35), (c * (1.8 + 1.5 * ln) + sn_ * 0.5, sn_ * (1.8 + 1.5 * ln) - c * 0.5, 0.08)], [0.16, 0.0], 'root', bone, seg=3)
    return {'colors': dict(S_COL), 'glow': dict(S_GLOW), 'height': 6.0, 'ao_dist': 1.2}
