"""mon_ember_hound: the Ember Warehouse's guard dog (docs/DUNGEONS-2.md). A pallet that caught fire and took it personally:
charred slats for ribs with the fire inside them, two-by-four legs, nails for teeth and claws, and a mane of its own smoke."""
import math
from monlib_a import *

HOT = C('#ff861a'); HOTTER = C('#ffd84a'); LAVA = HOT; CHAR = C('#2a2023')


def turn(z, x):
    """Rotation with local Z along z and local X near x."""
    z = V(z).normalized(); x = V(x); x = (x - z * x.dot(z)).normalized(); return Matrix((x, z.cross(x), z)).transposed()


@beast('mon_ember_hound', tris=8900, size=1.2)
def mon_ember_hound(m):
    WD = C('#8a5a34'); WD2 = C('#b98250'); NAIL = C('#aab2ba'); SM0 = C('#e0683a'); SM1 = C('#a79fae'); SM2 = C('#5c5566'); LAB = C('#f1ead6'); INK = C('#7a1c14')
    m.bone('body', (0, 0.26, 0.72)); m.bone('chest', (0, -0.02, 0.76), 'body'); m.bone('neck', (0, -0.26, 0.86), 'chest'); m.bone('head', (0, -0.46, 0.97), 'neck')
    m.bone('jaw', (0, -0.58, 0.9), 'head'); m.bone('earL', (0.13, -0.48, 1.12), 'head'); m.bone('earR', (-0.13, -0.48, 1.12), 'head')
    m.bone('mane1', (0, -0.3, 1.08), 'neck'); m.bone('mane2', (0, -0.06, 1.24), 'mane1'); m.bone('mane3', (0, 0.18, 1.36), 'mane2')
    TL = [(0, 0.6, 0.8), (0, 0.78, 0.86), (0, 0.94, 0.98), (0, 1.06, 1.12)]
    m.bone('tail1', TL[0], 'body'); m.bone('tail2', TL[1], 'tail1'); m.bone('tail3', TL[2], 'tail2')

    def board(p0, p1, w, th, bone, up=(0, 0, 1), col=WD, burn=0.55, cuts=None, warp=0.0, fire=None):
        """A burnt board from p0 to p1, its broad face toward up: black at the ends and in patches, singed orange beside the fire."""
        cuts = (0 if burn >= 0.6 else 1) if cuts is None else cuts; p0, p1 = V(p0), V(p1); d = p1 - p0; R_ = turn(d, up)                       # local X = up = thin way
        pc = m.plank((p0 + p1) * 0.5, (th, w, d.length), col, bone, rot=R_, cuts=cuts, rough=0.006, bevel=min(0.012, th * 0.4), warp=warp)
        out = []
        for v, c in zip(pc['v'], pc['vc']):
            t = (V(v) - p0).dot(d) / d.length_squared; e = smooth01((abs(t - 0.5) - 0.2) / 0.3)
            n = 0.5 + 0.5 * noise.noise(V(v) * 7.0 + Vector((3, 1, 7)))
            k = max(e * burn * 1.5, smooth01((n - 0.42) / 0.25) * burn)
            q = mix(c, CHAR, min(0.96, k))
            if fire is not None:
                q = mix(q, C('#e8622a'), 0.75 * max(0.0, 1 - (V(v) - V(fire)).length / 0.2))
            out.append(q)
        pc['vc'] = out
        return pc

    def nail(p, d, L, bone, r=0.013, curve=0.0, head=True):
        p, d = V(p), V(d).normalized(); m.cone(p, p + d * L, r, r * 0.12, NAIL, bone, n=4, mat='iron', cap=False, thr=180) if L > 0.052 else None; m.cone(p - d * 0.012, p + d * 0.004, r * 1.9, r * 1.9, NAIL, bone, n=5, mat='iron', thr=70) if head else None

    # ---- the fire it is built round
    m.ell((0, -0.13, 0.74), (0.165, 0.27, 0.195), LAVA, 'chest', fuse=None, mat='glow'); m.ell((0, 0.3, 0.74), (0.125, 0.26, 0.135), LAVA, 'body', fuse=None, mat='glow')
    m.cap((0, -0.28, 0.86), (0, -0.5, 0.97), 0.11, 0.09, LAVA, 'neck', fuse=None, mat='glow', n=8)
    # ---- ribs: slats round the barrel, deep in the chest and narrow at the waist, never quite parallel
    def hoop(y0, y1, rx, rz, cz, bone, angs, w, taper=1.0, sd=0):
        for i, a in enumerate(angs):
            a = math.radians(a); n = V((math.sin(a), 0, math.cos(a))); j = 0.02 * math.sin(i * 2.3 + sd)
            p = lambda y, k: V((n.x * rx * k, y, cz + n.z * rz * k + 0))
            board(p(y0 + j, 1.0) + V((0, 0, j)), p(y1 + j * 1.6, taper) - V((0, 0, j)), w, 0.03, bone, up=n, col=mix(WD, WD2, (i * 0.37) % 1), burn=0.42 + 0.3 * ((i * 5 + sd) % 3) / 2, warp=0.012)
    hoop(-0.42, 0.17, 0.225, 0.265, 0.735, 'chest', (26, 66, 106, 148, 212, 254, 294, 334), 0.1, 0.88)
    hoop(0.13, 0.62, 0.18, 0.175, 0.755, 'body', (30, 84, 140, 220, 276, 330), 0.094, 0.92, sd=4)
    # stringers: the three blocks a pallet stands on, one over the shoulders, one at the hips, nailed
    for (y, w, z, bone) in ((-0.22, 0.4, 1.02, 'chest'), (0.46, 0.33, 0.945, 'body')):
        board((-w / 2, y, z), (w / 2, y + 0.02, z - 0.012), 0.12, 0.07, bone, up=(0, 0, 1), col=WD2, burn=0.6)
        for sx in (1, -1):
            for dy in (-0.028, 0.03):
                nail((sx * w * 0.34, y + dy, z + 0.036), (0, 0, -1), 0.03, bone)
    # broken ends stood up along the spine
    for y, L_, a in ((0.02, 0.15, 0.5), (0.16, 0.12, 0.7), (0.3, 0.14, 0.4), (0.6, 0.12, 0.9)):
        bn = 'chest' if y < 0.1 else 'body'; m.shard((0.03 * math.sin(y * 40), y, 0.95), (0.3 * math.sin(y * 31), a, 1), (0, -1, 0.3), L_, 0.045, 0.02, 'tuft', (WD2, WD, CHAR), bn, mat='timber', closed=True)
    # a heat-treatment brand and a shipping label, still legible
    m.box((0.241, -0.14, 0.77), (0.012, 0.17, 0.12), LAB, 'chest', rot=(0, 4, 3), mat='matte'); m.box((0.249, -0.14, 0.80), (0.008, 0.13, 0.03), INK, 'chest', rot=(0, 4, 3), mat='matte')
    for k in range(6):
        m.box((0.2485, -0.195 + 0.022 * k, 0.748), (0.008, 0.007 + 0.006 * (k % 2), 0.045), CHAR, 'chest', rot=(0, 4, 3), mat='matte')
    board((-0.15, -0.415, 0.6), (0.13, -0.44, 0.87), 0.085, 0.03, 'chest', up=(0, -1, 0), col=WD2, burn=0.5); board((0.16, -0.42, 0.62), (-0.12, -0.405, 0.9), 0.08, 0.03, 'chest', up=(0, -1, 0), col=WD, burn=0.65)
    # ---- legs: two-by-fours with a coal in every joint
    for sx, f, b in ((1, 'legFL', 'legBL'), (-1, 'legFR', 'legBR')):
        x = sx * 0.19
        A = [(x, -0.2, 0.7), (x * 1.08, -0.06, 0.42), (x * 1.05, -0.23, 0.115)]; B = [(x * 0.86, 0.44, 0.74), (x * 1.08, 0.26, 0.49), (x * 1.05, 0.54, 0.29)]
        m.leg(f, *A, 'chest'); m.leg(b, *B, 'body')
        for (nm, P3, w0, w1) in ((f, A, 0.13, 0.09), (b, B, 0.16, 0.09)):
            a0, a1, a2 = (V(p) for p in P3); o = V((sx * 0.02, 0, 0))
            board(a0 + V((0, 0, 0.07)) + o, a1 - (a0 - a1).normalized() * 0.035 + o, w0, 0.062, nm, up=(1, 0, 0), col=WD2, burn=0.45, fire=a1)
            board(a0 + V((sx * 0.055, 0.02, 0.0)), a0.lerp(a1, 0.8) + V((sx * 0.055, 0.02, 0)), w0 * 0.55, 0.03, nm, up=(1, 0, 0), col=WD, burn=0.7, cuts=1)
            board(a1 - (a2 - a1).normalized() * 0.05 - o * 0.3, a2 - o * 0.3, w1, 0.055, nm + '2', up=(1, 0, 0), col=WD, burn=0.6, fire=a1)
            m.ball(a1 + o * 0.6, 0.052, LAVA, nm + '2', mat='glow', sub=1); nail(a1 + V((sx * 0.066, 0, 0)), (-sx, 0, 0), 0.05, nm, r=0.017); nail(a0 + V((sx * 0.095, 0.02, 0.01)), (-sx, 0, 0), 0.05, nm, r=0.017)
        # hock to paw, and paws of offcuts with a nail through each toe
        board((x * 1.05, 0.55, 0.3), (x * 1.05, 0.455, 0.07), 0.075, 0.055, b + '3', up=(1, 0, 0), col=WD, burn=0.8)
        for nm, y in ((f + '3', -0.27), (b + '3', 0.43)):
            m.plank((x * 1.05, y - 0.015, 0.05), (0.15, 0.17, 0.085), mix(WD, CHAR, 0.8), nm, bevel=0.018, cuts=1)
            for k in (-1, 0, 1):
                m.plank((x * 1.05 + k * 0.05, y - 0.115 + 0.012 * abs(k), 0.036), (0.044, 0.1, 0.055), mix(WD2, CHAR, 0.55), nm, rot=(0, 0, k * 8), bevel=0.012, cuts=0); m.cone((x * 1.05 + k * 0.056, y - 0.15 + 0.014 * abs(k), 0.044), (x * 1.05 + k * 0.066, y - 0.24 + 0.014 * abs(k), 0.012), 0.016, 0.002, NAIL, nm, n=4, mat='iron', cap=False, thr=180)
    # ---- neck
    for i, a in enumerate((25, 90, 150, 210, 270, 335)):
        a = math.radians(a); n = V((math.sin(a), 0.35 * math.cos(a), math.cos(a) * 0.9)).normalized(); c0, c1 = V((0, -0.24, 0.84)), V((0, -0.52, 0.985)); board(c0 + n * 0.175, c1 + n * 0.135, 0.095, 0.028, 'neck', up=n, col=mix(WD, WD2, i / 5), burn=0.6)
    # ---- head: crate boards nailed into a muzzle, a grin of nails, fire behind it all
    m.ell((0, -0.62, 1.0), (0.12, 0.15, 0.1), LAVA, 'head', fuse=None, mat='glow'); m.box((0, -0.8, 0.945), (0.13, 0.26, 0.05), LAVA, 'head', mat='glow')
    board((0, -0.42, 1.135), (0, -0.76, 1.085), 0.27, 0.04, 'head', up=(0, -0.15, 1), col=WD2, burn=0.5, cuts=2)                                  # skull
    board((0.012, -0.72, 1.075), (0, -1.02, 0.995), 0.17, 0.036, 'head', up=(0, -0.26, 1), col=WD, burn=0.45, cuts=2)                               # bridge
    for sx in (1, -1):
        board((sx * 0.15, -0.44, 1.03), (sx * 0.125, -0.77, 1.0), 0.17, 0.034, 'head', up=(sx, -0.1, 0.1), col=WD, burn=0.7)                        # cheeks
        board((sx * 0.118, -0.7, 0.985), (sx * 0.075, -1.03, 0.95), 0.1, 0.034, 'head', up=(sx, -0.14, 0.15), col=WD2, burn=0.55)                   # lips
        # brow boards, one split
        board((sx * 0.02, -0.785, 1.105), (sx * 0.185, -0.685, 1.175), 0.09, 0.034, 'head', up=(0, -0.8, 0.6), col=CHAR, burn=0.9, cuts=1)
        m.ball((sx * 0.1, -0.765, 1.055), 0.05, HOTTER, 'head', mat='glow', sub=2); m.ball((sx * 0.112, -0.81, 1.06), 0.017, BLACK, 'head', mat='matte', sub=1)
        eb = 'earL' if sx > 0 else 'earR'
        m.shard((sx * 0.12, -0.47, 1.12), (sx * 0.38, 0.22, 1), (sx * 0.2, -1, 0.2), 0.3, 0.075, 0.035, 'tuft', (WD2, WD, CHAR), eb, mat='timber', closed=True); m.shard((sx * 0.155, -0.46, 1.11), (sx * 0.7, 0.3, 1), (sx * 0.2, -1, 0.2), 0.19, 0.045, 0.03, 'tuft', (WD, CHAR, CHAR), eb, mat='timber', closed=True)
        for k, L_ in enumerate((0.13, 0.075, 0.085, 0.065, 0.075)):
            nail((sx * (0.075 + 0.009 * k), -1.0 + 0.062 * k, 0.935), (sx * 0.08 * math.sin(k * 3), -0.1, -1), L_, 'head', r=0.0135, head=False)
        for k, L_ in enumerate((0.1, 0.06, 0.07, 0.055)):
            nail((sx * (0.06 + 0.009 * k), -0.95 + 0.064 * k, 0.835 + 0.008 * k), (0, -0.1, 1), L_, 'jaw', r=0.0125, head=False)
        nail((sx * 0.09, -0.6, 1.14), (0, 0, -1), 0.03, 'head', r=0.016)
    m.plank((0, -1.035, 0.985), (0.095, 0.05, 0.07), CHAR, 'head', bevel=0.018, cuts=0)
    board((0, -0.58, 0.865), (0, -0.98, 0.8), 0.145, 0.036, 'jaw', up=(0, 0.16, -1), col=WD, burn=0.55, cuts=2); m.box((0, -0.77, 0.853), (0.1, 0.32, 0.02), LAVA, 'jaw', rot=(9, 0, 0), mat='glow')
    for sx in (1, -1):
        board((sx * 0.085, -0.6, 0.885), (sx * 0.062, -0.95, 0.825), 0.05, 0.028, 'jaw', up=(sx, 0, 0), col=WD2, burn=0.7)
    # ---- the smoke: puffs climbing off the neck, lit from underneath, the last ones letting go
    PUFF = [((0.0, -0.4, 1.12), 0.12, 'mane1'), ((0.1, -0.3, 1.08), 0.115, 'mane1'), ((-0.1, -0.28, 1.1), 0.125, 'mane1'), ((0.02, -0.24, 1.2), 0.13, 'mane1'), ((0.15, -0.2, 0.98), 0.09, 'mane1'), ((-0.16, -0.2, 0.99), 0.095, 'mane1'),
            ((-0.05, -0.1, 1.28), 0.12, 'mane2'), ((0.1, -0.1, 1.2), 0.105, 'mane2'), ((0.05, 0.04, 1.33), 0.11, 'mane2'), ((-0.1, 0.02, 1.22), 0.09, 'mane2'), ((-0.03, 0.15, 1.41), 0.09, 'mane3'), ((0.06, 0.22, 1.37), 0.07, 'mane3'), ((0.0, 0.3, 1.47), 0.062, 'mane3'), ((0.03, 0.4, 1.49), 0.035, 'mane3')]
    for c, r_, bn in PUFF:
        m.ell(c, (r_, r_ * 1.05, r_ * 0.95), SM1, bn, fuse='smoke', mat='matte')
    TP = [((0, 0.88, 0.98), 0.055, 'tail2'), ((0.02, 0.97, 1.06), 0.075, 'tail3'), ((-0.03, 1.06, 1.14), 0.07, 'tail3'), ((0.03, 1.13, 1.23), 0.055, 'tail3'), ((0, 1.22, 1.29), 0.034, 'tail3')]
    for c, r_, bn in TP:
        m.ell(c, r_, SM1, bn, fuse='smoke', mat='matte')
    m.fuse_tris = {'smoke': 1250}
    m.paint((0, -0.28, 1.0), (0.3, 0.32, 0.17), SM0, 0.95, 0.4); m.paint((0, -0.2, 1.22), (0.3, 0.3, 0.12), mix(SM1, WHITE, 0.25), 0.6); m.paint((0, 0.28, 1.45), (0.25, 0.3, 0.2), SM2, 0.9); m.paint((0, 0.86, 0.95), 0.12, SM0, 0.95); m.paint((0, 1.18, 1.25), 0.15, SM2, 0.9)
    # tongues of flame in the roots of the mane, and the tail: a splintered lath, burning
    for x, y, z, L_, bn in ((0.14, -0.36, 1.06, 0.27, 'mane1'), (-0.14, -0.34, 1.07, 0.18, 'mane1'), (0.18, -0.16, 1.02, 0.24, 'mane1'), (-0.18, -0.12, 1.03, 0.28, 'mane1'), (0.0, -0.47, 1.14, 0.2, 'mane1')):
        m.tube([(x, y, z), (x * 1.25, y + L_ * 0.3, z + L_ * 0.45), (x * 1.1, y + L_ * 0.75, z + L_)], [0.045, 0.035, 0.003], HOT, bn, fuse=None, mat='glow', n=6, sub=1)
    board((0, 0.56, 0.79), (0, 0.8, 0.88), 0.075, 0.03, 'tail1', up=(0, -0.3, 1), col=WD, burn=0.4, cuts=1); board((0, 0.77, 0.86), (0, 0.95, 0.99), 0.055, 0.026, 'tail2', up=(0, -0.6, 0.8), col=WD, burn=0.95, cuts=1)
    for sx in (1, -1, 0):
        m.tube([(sx * 0.02, 0.86, 0.94), (sx * 0.075, 0.95, 0.99), (sx * 0.06, 1.04 + 0.05 * (not sx), 1.09)], [0.042, 0.04, 0.003], HOT, 'tail3', fuse=None, mat='glow', n=6, sub=1)
    k_ = 0.9; m.scale_all(k_)

    # ---------------------------------------------------------------- motion (after the wolf's, looser: nothing in it is glued)
    F, H = [('legFL', 0.0), ('legFR', 0.14)], [('legBL', 0.56), ('legBR', 0.68)]
    for i in range(3):
        m.spring('tail%d' % (i + 1), V(TL[i + 1]) * k_, f=2.3, damp=0.3, limit=45)
    for i, q in enumerate(((0, -0.06, 1.24), (0, 0.18, 1.36), (0, 0.4, 1.49))):
        m.spring('mane%d' % (i + 1), V(q) * k_, f=1.9 - 0.3 * i, damp=0.35, limit=30 + 10 * i)
    for b, sx in (('earL', 1), ('earR', -1)):
        m.spring(b, V((sx * 0.21, -0.45, 1.36)) * k_, f=7, damp=0.25, limit=30, gain=0.6)
    FA, HA = (0.09 * k_, 0.1 * k_), (0.12 * k_, 0.27 * k_)
    puff = lambda t, k=1.0: {'mane1': P(s=1 + 0.05 * k * sn(t * 2)), 'mane2': P(loc=(0.015 * sn(t), 0, 0.02 * sn(t * 2, -0.2) * k), s=1 + 0.09 * k * sn(t * 2, -0.2)), 'mane3': P(loc=(0.03 * sn(t, -0.2), 0.02, 0.035 * sn(t * 2, -0.4) * k), s=1 + 0.16 * k * sn(t * 2, -0.4)), 'tail3': P(s=1 + 0.12 * k * sn(t * 3))}

    def idle(t):            # head low, ribs opening and closing like a bellows, then a look up
        br = sn(t * 2); lo = pulse(t, 0.08, 0.24, 0.46, 0.58); look = pulse(t, 0.6, 0.66, 0.86, 0.95)
        return merge({'body': P(loc=(0, 0, 0.006 * br)), 'chest': P(rot=(4 * lo - 1.2 * br, 0, 0), s=(1 + 0.045 * br, 1, 1 + 0.03 * br)), 'neck': P(rot=(24 * lo - 6 * look, 0, 12 * lo - 14 * look)),
                      'head': P(rot=(-4 * lo + 2 * sn(t * 16) * lo, 9 * look, 7 * lo - 12 * look)), 'jaw': P(rot=(4 + 7 * (0.5 + 0.5 * sn(t * 8)) * (1 - lo) - 6 * lo, 0, 0)),
                      'earL': P(rot=(0, 14 * bump(t, 0.56, 0.6, 0.66), 0)), 'earR': P(rot=(0, -14 * bump(t, 0.7, 0.74, 0.8), 0)), 'tail1': P(rot=(-6, 0, 12 * sn(t))), 'tail2': P(rot=(0, 0, 12 * sn(t, -0.15))), 'tail3': P(rot=(0, 0, 10 * sn(t, -0.3)))}, puff(t))
    m.clip('idle', 2.0, idle, True)

    def move(t):
        k = sn(t, 0.12)
        g = merge(gait(t, F, 0.34, 0.66, 0.2, arm=FA), gait(t, H, 0.32, 0.7, 0.18, arm=HA))
        return merge(g, {'body': P(loc=(0, 0.02 * k, 0.03 + 0.045 * sn(t, 0.45)), rot=(-9 * k, 0, 2 * sn(t))), 'chest': P(rot=(15 * k, 0, 0)), 'neck': P(rot=(8 - 9 * k, 0, 0)), 'head': P(rot=(4 - 2 * k, 0, 4 * sn(t))),
                         'jaw': P(rot=(12 + 9 * sn(t), 0, 0)), 'earL': P(rot=(-26, 0, 0)), 'earR': P(rot=(-26, 0, 0)), 'tail1': P(rot=(12 + 9 * k, 0, 0)), 'mane1': P(rot=(-14, 0, 0), s=(1, 1.1, 0.94)), 'mane2': P(rot=(-20, 0, 0), s=(0.95, 1.2, 0.95)), 'mane3': P(rot=(-14, 0, 0), s=(0.9, 1.25, 0.9))})
    m.clip('move', 0.5, move, True)

    def attack(t):
        w = pulse(t, 0.0, 0.16, 0.2, 0.32); k = snap(t, 0.24, 0.38) * (1 - seg(t, 0.55, 1.0)); sh = pulse(t, 0.4, 0.45, 0.58, 0.72)
        return {'body': P(loc=(0, 0.1 * w - 0.22 * k, -0.07 * w - 0.03 * k), rot=(-9 * w + 5 * k, 0, 0)), 'chest': P(rot=(-9 * w + 8 * k, 0, 6 * sn(t * 6) * sh), s=(1 + 0.08 * w, 1, 1 + 0.05 * w)), 'neck': P(rot=(-26 * w + 16 * k, 0, 0)),
                'head': P(rot=(-6 * w - 14 * bump(t, 0.2, 0.3, 0.4) + 10 * k, 0, 16 * sn(t * 6, 0.08) * sh)), 'jaw': P(rot=(16 * w + 38 * bump(t, 0.14, 0.28, 0.37) - 5 * k, 0, 0)),
                'earL': P(rot=(-42 * max(w, k), 0, 0)), 'earR': P(rot=(-42 * max(w, k), 0, 0)), 'tail1': P(rot=(20 * w - 14 * k, 0, 0)), 'mane1': P(s=1 + 0.22 * w), 'mane2': P(s=1 + 0.35 * w - 0.1 * k), 'mane3': P(s=1 + 0.4 * w - 0.2 * k),
                '#legFL': P(loc=(0.02 * k, 0.02 * w - 0.17 * k, 0.12 * bump(t, 0.12, 0.26, 0.38))), '#legFR': P(loc=(-0.02 * k, 0.02 * w - 0.08 * k, 0.07 * bump(t, 0.14, 0.27, 0.36))),
                '#legBL': P(rot=(12 * k, 0, 0), loc=(0, -0.045 * k, 0.018 * k)), '#legBR': P(rot=(12 * k, 0, 0), loc=(0, -0.045 * k, 0.018 * k))}
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.3, 1.0))
        return {'body': P(loc=(0.02 * k, 0.09 * k, -0.05 * k), rot=(-6 * k, 5 * k, 6 * k)), 'chest': P(rot=(-5 * k, 0, 7 * k), s=(1 + 0.12 * k, 1, 1 - 0.06 * k)), 'neck': P(rot=(-14 * k, 0, 14 * k)), 'head': P(rot=(-14 * k, 10 * k, 16 * k)), 'jaw': P(rot=(30 * k, 0, 0)),
                'earL': P(rot=(-45 * k, 0, 0)), 'earR': P(rot=(-45 * k, 0, 0)), 'tail1': P(rot=(-26 * k, 0, 0)), 'mane1': P(s=1 - 0.2 * k), 'mane2': P(s=1 + 0.3 * k), 'mane3': P(s=1 + 0.5 * k), '#legFL': P(loc=(0, 0.02 * k, 0.07 * k), rot=(24 * k, 0, 0))}
    m.clip('hit', 0.36, hit, False)

    def death(t):           # the legs go like a cheap table, it drops onto its boards, and the smoke goes up without it
        st = pulse(t, 0.0, 0.1, 0.2, 0.36); a = seg(t, 0.2, 0.5) ** 1.6; b = bump(t, 0.5, 0.58, 0.68); u = seg(t, 0.4, 1.0)
        p = {'body': P(loc=(0.04 * a, 0.03 * st, 0.02 * st - 0.41 * a + 0.03 * b), rot=(-10 * st, 14 * a, 6 * a)), 'chest': P(rot=(-10 * st + 4 * a, 8 * a, 0), s=(1 + 0.12 * a, 1, 1 - 0.12 * a)), 'neck': P(rot=(-24 * st + 34 * a, 8 * a, -16 * a)),
             'head': P(rot=(-18 * st - 10 * a, 16 * a, -14 * a)), 'jaw': P(rot=(26 * st + 6 * a, 0, 0)), 'earL': P(rot=(-60 * a, 0, 0)), 'earR': P(rot=(-20 * a, 40 * a, 0)), 'tail1': P(rot=(-40 * a, 0, 14 * a)), 'tail2': P(rot=(-20 * a, 0, 0)), 'tail3': P(s=max(0.05, 1 - u * 1.1)),
             'mane1': P(loc=(0, 0.05 * u, 0.1 * u), s=max(0.03, 1 - 1.1 * u)), 'mane2': P(loc=(0.05 * u, 0.1 * u, 0.55 * u), s=1 + 0.3 * u), 'mane3': P(loc=(-0.05 * u, 0.1 * u, 0.5 * u), s=1 + 0.2 * u)}
        for nm, sx, fr, d in (('legFL', 1, 1, 0.0), ('legFR', -1, 1, 0.04), ('legBL', 1, 0, 0.02), ('legBR', -1, 0, 0.06)):
            k = seg(t, 0.12 + d, 0.42 + d); p['#' + nm] = P(s=(1 - k, 1, 1)); p[nm] = P(rot=((-62 if fr else 58) * k, -sx * 26 * k, 0)); p[nm + '2'] = P(rot=((24 if fr else -44) * k, 0, 0)); p[nm + '3'] = P(rot=((30 if fr else 40) * k, 0, 0))
        return p
    m.clip('death', 1.2, death, False)
