# The Endgame is 3D, real look: the necromancer (blender-real/adds.py). A tall, gaunt figure in rotten robes: a deep
# cowl with nothing in it but the dark and two green lights, bone hands, a crooked staff that holds a light in a claw
# of twigs, a skull on a cord at the belt.
#
# The toon rig (blender/adds.py NE_BONES: the same eleven names and hierarchy) is moved to a grown figure's
# proportions: the toon one is built round a hood as wide as its shoulders. The clips are the toon keys re-fitted
# (same names, lengths, loops and hit frames).

import math, random
from adds_kit import *        # noqa: F401,F403
import adds_bones as AB

NE_BONES = [
    ('root', (0, 0, 0), None), ('hips', (0, 0, 3.7), 'root'), ('chest', (0, 0, 4.6), 'hips'),
    ('head', (0, 0, 6.3), 'chest'),
    ('arm_L', (0, 1.2, 5.95), 'chest'), ('hand_L', (0, 1.42, 4.7), 'arm_L'),
    ('arm_R', (0, -1.2, 5.95), 'chest'), ('hand_R', (0, -1.42, 4.7), 'arm_R'),
    ('leg_L', (0, 0.55, 3.5), 'hips'), ('leg_R', (0, -0.55, 3.5), 'hips'), ('robe', (0, 0, 0.02), 'hips'),
]
NE_NAMES = [b[0] for b in NE_BONES]
NH = {b[0]: V(b[1]) for b in NE_BONES}
BASE = {'chest': (0, 10, 0), 'head': (0, -6, 0), 'arm_L': (10, -10, 0), 'hand_L': (0, -45, 0),
        'arm_R': (-6, -12, 0), 'hand_R': (0, -30, 0)}
WRIST = V((0.03, 1.5, 3.62))
GRIP = V((0.05, 1.5, 3.32))
HOOD = V((0.1, 0, 6.98))
PIPS = [('pip_1', 'root', (0, 0.8, 8.6)), ('pip_2', 'root', (0, -0.8, 8.6))]

COL = {'robe': '#7d4a8a', 'robe_dark': '#4e2f58', 'robe_rag': '#5e3a68', 'rope': '#a8935e', 'bone': '#d0c096', 'tooth': '#dacfa8', 'socket': '#15100c',
       'shade': '#100a14', 'wood': '#4c3524', 'shoe': '#241a1c'}
GLOW = {'glow_eye': ('#7cff8a', 2.6), 'staff_tip': ('#7cff8a', 1.4)}


def hand_frame(s):
    A, Hn = ('arm_L', 'hand_L') if s > 0 else ('arm_R', 'hand_R')
    return about(NH['chest'], eul(BASE['chest'])) @ about(NH[A], eul(BASE[A])) @ about(NH[Hn], eul(BASE[Hn]))


def ell(z, rx, ry, n, cx=0.0, cy=0.0, lobes=0, depth=0.0, ph=0.0):
    out = []
    for k in range(n):
        a = 2 * pi * k / n
        m = 1 + depth * math.cos(a * lobes + ph) if lobes else 1
        out.append(V((cx + math.cos(a) * rx * m, cy + math.sin(a) * ry * m, z)))
    return out


def ragged(ring, rnd, amt, up=0.2):
    out = []
    for p in ring:
        d = rnd.uniform(-amt * 0.4, amt * up)
        if rnd.random() < 0.3:
            d += amt
        out.append(V((p.x, p.y, max(0.06, p.z + d))))
    return out


def build(B):
    rnd = random.Random(41)
    marks = list(PIPS)
    grime = lambda p: 1.0 - 0.3 * sstep(2.6, 0.1, p.z) - 0.12 * max(0.0, noise3(p, 1.9))
    # the staff first (the right fist closes on it): planted, crooked, a claw of twigs round the light
    Hm = hand_frame(-1)
    g = Hm @ V((GRIP.x, -GRIP.y, GRIP.z))
    foot = V((g.x + 0.25, g.y - 0.05, 0.04))
    F = AB_frame(g, (g - foot).normalized())
    B.push_m(Hm.inverted() @ F)
    L0, L1 = -(g - foot).length, 7.2 - g.z
    pts = [(0, 0, L0), (0.07, 0.04, L0 * 0.6), (-0.05, -0.03, L0 * 0.25), (0, 0, 0), (0.06, -0.04, L1 * 0.25), (-0.07, 0.05, L1 * 0.5), (0.08, 0.02, L1 * 0.74),
           (-0.04, -0.03, L1 * 0.9), (0, 0, L1)]
    B.tube(pts, [0.08, 0.1, 0.095, 0.09, 0.1, 0.09, 0.11, 0.1, 0.1], 'wood', 'hand_R', seg=5)
    B.tube([(0.08, 0.02, L1 * 0.74), (0.34, 0.1, L1 * 0.8), (0.4, 0.14, L1 * 0.86)], [0.06, 0.04, 0.0], 'wood', 'hand_R', seg=3)       # a broken twig
    for k in range(4):
        a = 2 * pi * k / 4 + 0.4
        c, sn = math.cos(a), math.sin(a)
        B.tube([(0, 0, L1 - 0.1), (c * 0.34, sn * 0.34, L1 + 0.16), (c * 0.42, sn * 0.42, L1 + 0.56), (c * 0.2, sn * 0.2, L1 + 0.9)], [0.085, 0.07, 0.05, 0.0], 'wood', 'hand_R',
               seg=4)
    tp = V((0, 0, L1 + 0.48))
    B.sphere(tp, 0.28, 'staff_tip', 'hand_R', seg=(8, 5))
    Gm = B.M.copy()
    B.pop()
    marks.append(('tip', 'hand_R', Gm @ tp))
    # the skirt: heavy cloth to the ground in deep folds, the hem in tatters
    n = 15
    sk = [(4.42, 0.74, 0.92, 0.0), (3.7, 0.86, 1.0, 0.02), (2.6, 1.14, 1.24, 0.05), (1.4, 1.48, 1.52, 0.075), (0.36, 1.8, 1.8, 0.1)]
    rings = [ell(z, rx, ry, n, lobes=5, depth=d, ph=0.6) for z, rx, ry, d in sk]
    rings[-1] = ragged(rings[-1], rnd, 0.55)
    B.sheet(rings, 0.05, 'robe', lambda p: {'robe': 1 - 0.2 * sstep(1.2, 0.2, p.z), 'leg_L': 0.2 * sstep(1.2, 0.2, p.z) * sstep(-0.3, 0.3, p.y),
                                              'leg_R': 0.2 * sstep(1.2, 0.2, p.z) * (1 - sstep(-0.3, 0.3, p.y))}, wrap=True, tint=grime)
    # an under-robe showing through the tears, darker
    B.loft([ell(3.6, 0.8, 0.94, 10), ell(1.6, 1.3, 1.36, 10), ell(0.5, 1.55, 1.58, 10)], 'robe_dark', 'robe', tint=lambda p: 0.8 - 0.3 * sstep(2.0, 0.3, p.z))
    # the body under the mantle
    B.loft([ell(4.2, 0.72, 0.9, 10), ell(4.9, 0.74, 1.02, 10), ell(5.6, 0.72, 1.16, 10, cx=-0.04), ell(6.02, 0.56, 1.06, 10, cx=-0.06), ell(6.24, 0.32, 0.46, 10, cx=-0.04)],
           'robe', 'chest', tint=grime)
    # the cord, its end, the skull on it
    B.tube(ell(4.32, 0.8, 0.98, 10), 0.06, 'rope', 'robe', seg=4, loop=True)
    B.tube([(0.74, 0.36, 4.3), (0.9, 0.44, 3.8), (0.98, 0.46, 3.3)], [0.05, 0.04, 0.04], 'rope', 'robe', seg=3)
    AB.skull(B, glow=False, wb='robe', wj='robe', c=V((1.12, 0.5, 2.95)), k=0.52)
    # the mantle: a short cape off the shoulders, torn
    mt = [ell(6.3, 0.44, 0.54, 12, cx=-0.02), ell(6.0, 0.86, 1.42, 12, cx=-0.04), ell(5.6, 0.98, 1.56, 12, cx=-0.02), ell(5.05, 1.0, 1.5, 12, cx=0.0)]
    mt[-1] = ragged(mt[-1], rnd, 0.3)
    B.sheet(mt, 0.06, 'robe_dark', lambda p: {'chest': 1 - 0.35 * sstep(0.9, 1.3, abs(p.y)), 'arm_L' if p.y > 0 else 'arm_R': 0.35 * sstep(0.9, 1.3, abs(p.y))}, wrap=True,
            tint=lambda p: 1.0 - 0.2 * sstep(5.9, 5.0, p.z))
    # sleeves: wide, the cuffs hanging in points; bone hands
    for s in (1, -1):
        A, Hn = ('arm_L', 'hand_L') if s > 0 else ('arm_R', 'hand_R')

        def w(p, A=A, Hn=Hn):
            tsh = sstep(6.2, 5.7, p.z)
            tel = sstep(4.9, 4.5, p.z)
            return {'chest': 1 - tsh, A: tsh * (1 - tel), Hn: tsh * tel}
        rr = [ell(6.0, 0.36, 0.34, 8, cy=1.14 * s), ell(5.4, 0.42, 0.4, 8, cy=1.28 * s), ell(4.7, 0.46, 0.44, 8, cy=1.42 * s), ell(4.0, 0.56, 0.5, 8, cx=0.02, cy=1.47 * s),
              ell(3.55, 0.7, 0.58, 8, cx=0.03, cy=1.5 * s)]
        last = []
        for q in rr[-1]:          # the cuff droops to a point behind the hand
            back = max(0.0, -(q.x - 0.03) / 0.7)
            last.append(V((q.x - 0.25 * back, q.y, q.z - 1.0 * back ** 2 + rnd.uniform(-0.12, 0.05))))
        rr[-1] = last
        B.sheet(rr, 0.05, 'robe', w, wrap=True, tint=grime)
        B.loft([ell(4.2, 0.4, 0.36, 6, cx=0.02, cy=1.47 * s), ell(3.72, 0.2, 0.18, 6, cx=0.03, cy=1.5 * s)], 'shade', Hn)
        wr = V((WRIST.x, WRIST.y * s, WRIST.z))
        B.tube([wr + V((0.05, 0, 0.5)), wr + V((0.05, 0, 0.0))], [0.06, 0.07], 'bone', Hn, seg=3)
        B.tube([wr + V((-0.06, 0, 0.5)), wr + V((-0.06, 0, 0.0))], [0.055, 0.05], 'bone', Hn, seg=3)
        if s > 0:
            AB.open_hand(B, s, wr, Hn, k=1.25)
        else:
            AB.fist(B, s, Gm, wr, k=1.2)
    # the cowl: deep, its peak fallen back; inside, the dark and two lights
    def brim(p):
        x, y, z = p
        return (x + 0.3 * max(0.0, z) + 0.05, y * (1 - 0.12 * max(0.0, x)), z)
    B.sphere(HOOD, (0.98, 0.84, 0.92), 'robe', 'head', seg=(12, 8), cut=lambda v: v.x > 0.56 or v.z < -0.78, thick=0.07, warp=brim, tint=lambda p: 0.95 - 0.1 * max(0, noise3(p, 2.1)))
    B.sphere(HOOD + V((-0.12, 0, -0.02)), (0.84, 0.72, 0.8), 'shade', 'head', seg=(8, 6))
    B.tube([HOOD + V((-0.5, 0, 0.62)), HOOD + V((-1.1, 0, 0.9)), HOOD + V((-1.62, 0, 0.62)), HOOD + V((-1.9, 0, 0.1))], [(0.46, 0.4), (0.3, 0.26), (0.16, 0.14), 0.0], 'robe', 'head',
           seg=6, tint=grime)
    for s in (1, -1):
        B.sphere(HOOD + V((0.69, 0.22 * s, 0.02)), (0.05, 0.11, 0.055), 'glow_eye', 'head', seg=(6, 3), rot=(-16 * s, 0, 0))
    # tatters hanging from the mantle and the hood, a shoe under the hem
    for a, ln in ((0.5, 1.1), (1.9, 0.8), (2.9, 1.3), (4.1, 0.9), (5.4, 1.2)):
        p = V((math.cos(a) * 0.98, math.sin(a) * 1.5, 5.12))
        B.ribbon([p, p + V((math.cos(a) * 0.04, math.sin(a) * 0.04, -ln * 0.5)), p + V((math.cos(a) * 0.02, math.sin(a) * 0.02, -ln))], (math.cos(a), math.sin(a), 0), [0.26, 0.2, 0.06], 0.035,
                 'robe_rag', 'chest', tint=0.85)
    for s in (1, -1):
        B.tube([(1.2, 0.55 * s, 0.16), (1.7, 0.58 * s, 0.18), (2.05, 0.6 * s, 0.1)], [(0.2, 0.26), (0.19, 0.24), (0.06, 0.08)], 'shoe', 'leg_L' if s > 0 else 'leg_R', seg=5, up=(0, 1, 0))
    return {'colors': dict(COL), 'glow': dict(GLOW), 'marks': marks, 'height': 8.0, 'ao_dist': 1.3}


def AB_frame(origin, z_dir, x_hint=(1, 0, 0)):
    z = V(z_dir).normalized()
    x = V(x_hint) - z * V(x_hint).dot(z)
    x.normalize()
    y = z.cross(x)
    m = Matrix((x, y, z)).transposed().to_4x4()
    m.translation = V(origin)
    return m


# ------------------------------------------------------------------------------------------------ clips

def clips(arm):
    T = TOON
    PI2 = math.pi * 2
    base = BASE
    acts = []

    def idle(f):
        s, s2 = math.sin(PI2 * f / 48), math.sin(PI2 * f / 24)
        return {'chest': (2 * s, 2 * s2, 0), 'head': (0, 3 * s2, 10 * s), 'hips@': (0, 0, 0.08 * s2),
                'arm_R': (0, 3 * s2, 0), 'hand_R': (0, -3 * s2, 0), 'arm_L': (3 * s2, 4 * s, 0),
                'hand_L': (0, 6 * s2, 0)}
    acts.append(T.make_clip(arm, 'idle', T.K(range(0, 49, 2), idle), base))

    def walk(f):
        s, c = math.sin(PI2 * f / 24), math.cos(PI2 * f / 24)
        return {'hips': (4 * s, 3, 0), 'hips@': (0, 0, 0.12 * abs(c) - 0.06), 'chest': (-3 * s, 4, 5 * s),
                'head': (0, 2 * c, -4 * s), 'leg_L': (0, -12 * s, 0), 'leg_R': (0, 12 * s, 0),
                'arm_L': (0, 12 * s, 0), 'arm_R': (0, -5 * s, 0), 'hand_R': (0, 5 * s, 0)}
    acts.append(T.make_clip(arm, 'walk', T.K(range(0, 25, 2), walk), base))

    # RISE: the staff goes up, the free hand claws at the sky
    atk = [(0, {}),
           (1, {'chest': (0, 8, 0), 'hips@': (0, 0, -0.2), 'arm_R': (0, 10, 0)}),
           (3, {'arm_R': (-14, -74, 0), 'hand_R': (0, 74, 0), 'arm_L': (34, -150, 0), 'hand_L': (0, 40, 0),
                'chest': (0, -18, 0), 'head': (0, -16, 0), 'hips@': (0, 0, 0.35)}),
           (6, {'arm_R': (-14, -70, 0), 'hand_R': (0, 70, 0), 'arm_L': (30, -140, 0), 'hand_L': (0, 30, 0),
                'chest': (0, -14, 0), 'head': (0, -12, 6), 'hips@': (0, 0, 0.25)}),
           (10, {})]
    acts.append(T.make_clip(arm, 'attack', atk, base))
    # soul steal: the free hand thrown forward
    cast = [(0, {}),
            (1, {'arm_L': (20, 30, 0), 'chest': (0, 0, 16)}),
            (3, {'arm_L': (-6, -84, 0), 'hand_L': (0, 40, 0), 'chest': (0, 12, -16), 'head': (0, -4, 8),
                 'hips@': (0.25, 0, 0)}),
            (7, {'arm_L': (-4, -70, 0), 'hand_L': (0, 30, 0), 'chest': (0, 8, -8)}),
            (12, {})]
    acts.append(T.make_clip(arm, 'cast', cast, base))

    spawn = [(0, {'root@': (0, 0, -9.6), 'arm_R': (-10, -40, 0), 'hand_R': (0, 40, 0)}),
             (8, {'root@': (0, 0, -4.6), 'arm_R': (-10, -50, 0), 'hand_R': (0, 50, 0), 'head': (0, -10, 0)}),
             (14, {'root@': (0, 0, 0.25), 'arm_L': (30, -40, 0), 'chest': (0, -10, 0)}),
             (17, {'hips@': (0, 0, -0.2), 'chest': (0, 6, 0)}),
             (20, {})]
    acts.append(T.make_clip(arm, 'spawn', spawn, base))

    # the robe was the only thing holding him up
    def at(bone, pos, rot):
        return ((pos[0] - NH[bone].x, pos[1] - NH[bone].y, pos[2] - NH[bone].z), rot)
    flat = {'robe*': (1.25, 1.25, 0.08), 'chest*': 0.3, 'chest!': at('chest', (-0.2, 0, 0.32), (0, -30, 0)),
            'arm_L!': at('arm_L', (0.2, 0.9, 0.42), (84, 0, 24)), 'hand_L!': at('hand_L', (-0.3, 2.05, 0.36), (82, 0, 40)),
            'arm_R!': at('arm_R', (-0.4, -0.8, 0.42), (-84, 0, -20)), 'hand_R!': at('hand_R', (0.6, -1.6, 0.86), (0, 58, 0)),
            'head!': at('head', (0.7, 0.2, 0.33), (0, 38, 14))}
    mid = T.mix({}, flat, 0.55)
    mid['head!'] = at('head', (0.2, 0.05, 4.0), (0, 12, 6))
    death = [(0, {}),
             (3, {'hips@': (0, 0, 0.25), 'arm_L': (40, -60, 0), 'head': (0, -20, 0)}),
             (9, mid), (15, flat),
             (17, dict(flat, **{'head!': at('head', (0.7, 0.2, 0.52), (0, 34, 14))})),
             (20, flat)]
    acts.append(T.make_clip(arm, 'death', death, base))
    return acts
