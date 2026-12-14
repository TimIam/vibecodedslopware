# The Endgame is 3D, real look: what each of the seven human skeletons wears and carries (blender-real/adds.py).
# One skeleton (adds_bones.human), dressed and armed per kind. Weapons are modelled where the idle stance holds them
# and carried back to the bind pose, so judge them in the clips, not in the rest pose.

import math, random
from adds_kit import *        # noqa: F401,F403
import adds_bones as AB
from adds_bones import SKH, SKULL_C, GRIP, WRIST, side

COLORS = {
    'bone': '#d0c096', 'tooth': '#dacfa8', 'socket': '#15100c', 'shade': '#2a221a',
    'cloth': '#8f7a5c', 'cloth_patch': '#66735f', 'cloth_trim': '#a83f33', 'cloth_rag': '#84705a', 'cloth_scarf': '#3f7468',
    'leather': '#6e4a2e', 'leather_dark': '#4a3122', 'strap': '#5a3d28', 'belt': '#4f3524', 'boots': '#503726',
    'rope': '#a8935e',
    'metal': '#9aa3ab', 'metal_mail': '#958f86', 'metal_dark': '#5d646b', 'blade': '#aab2b8',
    'wood': '#6f4c2c', 'wood_shield': '#74552f', 'paint_shield': '#8f3a30', 'staff': '#5c4028',
    'robe': '#434d86', 'robe_dark': '#2a3058', 'robe_in': '#1a1c3a',
    'leaf': '#5d8a3c', 'leaf_dry': '#8a7a3a', 'gold': '#c9a03a', 'gold_dark': '#8f7430', 'gold_hi': '#e6cc7a',
    'gem': '#c2352f', 'cape': '#7a1f1a', 'cape_in': '#4a1512', 'ermine': '#e6e2d8', 'ermine_spot': '#2a2019',
    'hat': '#b59f76', 'hat_band': '#3f7468',
}
GLOW = {'glow_socket': ('#7cff8a', 2.2)}


def frame(origin, z_dir, x_hint=(1, 0, 0)):
    z = V(z_dir).normalized()
    x = V(x_hint) - z * V(x_hint).dot(z)
    x.normalize()
    y = z.cross(x)
    m = Matrix((x, y, z)).transposed().to_4x4()
    m.translation = V(origin)
    return m


def ell(z, rx, ry, n, cx=0.0, cy=0.0, a0=0.0, a1=None, p=2.0):
    """A ring of n points on a (super)ellipse at height z; a0..a1 (radians) for an open arc."""
    full = a1 is None
    a1 = a0 + 2 * pi if full else a1
    out = []
    e = 2.0 / p
    for k in range(n):
        a = a0 + (a1 - a0) * (k / n if full else k / (n - 1))
        out.append(V((cx + spow(math.cos(a), e) * rx, cy + spow(math.sin(a), e) * ry, z)))
    return out


def ragged(ring, rnd, amt, up=0.25):
    """Tears a hem: every point of the ring moved up or down a little, some a lot."""
    out = []
    for p in ring:
        d = rnd.uniform(-amt, amt * up)
        if rnd.random() < 0.25:
            d += amt * 1.2
        out.append(V((p.x, p.y, p.z + d)))
    return out


def W_torso(p):
    t = sstep(3.45, 4.15, p.z)
    return {'hips': 1 - t, 'chest': t}


def W_skirt(k=0.7, top=3.3, bottom=1.2, split=0.3):
    def f(p):
        t = sstep(3.45, 4.15, p.z)
        a = sstep(top, bottom, p.z) * k
        sd = sstep(-split, split, p.y)
        return {'hips': (1 - a) * (1 - t), 'chest': (1 - a) * t, 'leg_L': a * sd, 'leg_R': a * (1 - sd)}
    return f


def W_arm(s, top=0.3):
    A, Hn, _ = side(s)
    sho, elb = SKH[A], SKH[Hn]

    def f(p):
        tsh = sstep(-top, 0.25, sho.z - p.z)
        tel = sstep(-0.2, 0.2, elb.z - p.z)
        return {'chest': 1 - tsh, A: tsh * (1 - tel), Hn: tsh * tel}
    return f


def W_cape(p):
    t = sstep(3.45, 4.15, p.z)
    a = sstep(2.6, 0.8, p.z) * 0.35
    sd = sstep(-0.5, 0.5, p.y)
    return {'hips': (1 - a) * (1 - t), 'chest': (1 - a) * t, 'leg_L': a * sd, 'leg_R': a * (1 - sd)}


def grip_idle(s, base):
    """The middle of the palm of side s where the idle stance carries it, and the matrix that carried it."""
    Hm = AB.hand_frame(s, base)
    return Hm @ V((GRIP.x, GRIP.y * s, GRIP.z)), Hm


def wrist_rest(s):
    return V((WRIST.x, WRIST.y * s, WRIST.z))


# ------------------------------------------------------------------------------------------------ pieces

def rag_tube(B, rings, mat, w, rnd, thick=0.035, rag=0.2, **kw):
    """A cloth tube (rings top to bottom) with a torn hem."""
    rings = [list(r) for r in rings]
    rings[-1] = ragged(rings[-1], rnd, rag)
    return B.sheet(rings, thick, mat, w, wrap=True, **kw)


def robe(B, rnd, mat='robe', dark='robe_dark', hood=True, open_chest=True):
    """A rotten robe to the ground: skirt, body, wide sleeves, a hood up or a cowl down."""
    n = 12
    grime = lambda p: 0.97 - 0.36 * sstep(2.4, 0.1, p.z) - 0.15 * max(0.0, noise3(p, 2.3))
    a0, a1 = (math.radians(24), math.radians(336)) if open_chest else (0, None)
    # the body: open down the breastbone so the ribs show
    top = [ell(5.06, 0.52, 0.66, n, cx=-0.08, a0=a0, a1=a1), ell(4.7, 0.7, 0.86, n, cx=0.0, a0=a0 * 0.8, a1=2 * pi - a0 * 0.8 if open_chest else None),
           ell(4.2, 0.72, 0.84, n, cx=0.02, a0=a0 * 0.45, a1=2 * pi - a0 * 0.45 if open_chest else None)]
    if open_chest:
        B.sheet(top, 0.04, mat, 'chest', wrap=False, tint=grime)
    else:
        B.sheet(top, 0.04, mat, 'chest', wrap=True, tint=grime)
    skirt = [ell(4.22, 0.72, 0.84, n, cx=0.02), ell(3.75, 0.62, 0.74, n), ell(3.2, 0.74, 0.84, n), ell(2.2, 0.92, 1.0, n),
             ell(1.1, 1.08, 1.14, n), ell(0.3, 1.2, 1.24, n)]
    rag_tube(B, skirt, mat, W_skirt(0.75, 3.2, 0.6), rnd, rag=0.4, tint=grime)
    # a rope round the waist, its end hanging
    B.tube(ell(3.78, 0.66, 0.78, 10), 0.055, 'rope', W_torso, seg=4, loop=True)
    B.tube([(0.6, 0.3, 3.76), (0.72, 0.36, 3.3), (0.74, 0.34, 2.8)], [0.05, 0.045, 0.06], 'rope', W_skirt(0.3), seg=4)
    for s in (1, -1):
        A, Hn, _ = side(s)
        y = 1.06 * s
        rings = [ell(5.08, 0.3, 0.3, 8, cy=y * 0.92), ell(4.6, 0.34, 0.33, 8, cy=y * 1.02), ell(3.9, 0.38, 0.36, 8, cy=1.2 * s),
                 ell(3.25, 0.46, 0.42, 8, cx=0.02, cy=1.25 * s), ell(2.85, 0.56, 0.48, 8, cx=0.03, cy=1.27 * s)]
        rag_tube(B, rings, mat, W_arm(s), rnd, rag=0.16, tint=grime)
    if hood:
        c = SKULL_C + V((-0.05, 0, 0.0))
        B.sphere(c, (0.84, 0.72, 0.74), mat, 'head', seg=(10, 7), cut=lambda v: v.x > 0.6 or (v.z < -0.8), thick=0.06,
                 warp=lambda p: (p[0] + 0.24 * max(0.0, p[2]) + 0.04, p[1], p[2]), tint=grime)
        # the point of the hood, fallen back
        B.tube([c + V((-0.6, 0, 0.42)), c + V((-1.0, 0, 0.3)), c + V((-1.22, 0, -0.1))], [(0.3, 0.26), (0.19, 0.16), 0.0], mat, 'head',
               seg=5, tint=grime)
    B.tube(ell(5.1, 0.5, 0.62, 10, cx=-0.14), (0.1, 0.14), dark, 'chest', seg=4, loop=True, up=(0, 0, 1))


def staff(B, s, base, top=7.1, tip='staff_tip', mat='staff'):
    """A gnarled staff planted on the ground in the idle stance, a light held in a claw of twigs at its top.
    → (the fist's grip frame in the bind pose, the light's place in the bind pose)."""
    g, Hm = grip_idle(s, base)
    inv = Hm.inverted()
    Hn = side(s)[1]
    foot = V((g.x + 0.1, g.y, 0.04))
    d = (g - foot).normalized()
    F = frame(g, d, (1, 0, 0))
    B.push_m(inv @ F)
    L0 = -(g - foot).length
    L1 = top - g.z
    pts = [(0, 0, L0), (0.05, 0.03, L0 * 0.55), (-0.03, -0.02, L0 * 0.2), (0, 0, 0), (0.04, -0.03, L1 * 0.3), (-0.05, 0.03, L1 * 0.62),
           (0.02, 0, L1 * 0.86), (0, 0, L1)]
    B.tube(pts, [0.07, 0.085, 0.08, 0.075, 0.085, 0.08, 0.095, 0.08], mat, Hn, seg=5)
    for k in range(3):
        a = 2 * pi * k / 3 + 0.5
        c, sn = math.cos(a), math.sin(a)
        B.tube([(0, 0, L1 - 0.1), (c * 0.24, sn * 0.24, L1 + 0.12), (c * 0.3, sn * 0.3, L1 + 0.42), (c * 0.14, sn * 0.14, L1 + 0.68)],
               [0.07, 0.06, 0.045, 0.0], mat, Hn, seg=4)
    tp = V((0, 0, L1 + 0.36))
    B.sphere(tp, 0.2, tip, Hn, seg=(7, 5))
    Gm = B.M.copy()
    B.pop()
    return Gm, Gm @ tp


# ------------------------------------------------------------------------------------------------ the seven

def dress(B, kind, base):
    rnd = random.Random({'skeleton': 11, 'skel_tank': 12, 'skel_melee': 13, 'skel_caster': 14, 'skel_healer': 15,
                         'skel_rider': 16, 'skel_king': 17}[kind])
    spec = {'colors': dict(COLORS), 'glow': dict(GLOW), 'marks': [], 'rust': ('metal', 'blade', 'gold')}
    fn = {'skeleton': civilian, 'skel_tank': tank, 'skel_melee': blade_, 'skel_caster': caster, 'skel_healer': healer,
          'skel_rider': rider, 'skel_king': king}[kind]
    fn(B, base, rnd, spec)
    return spec


def civilian(B, base, rnd, spec):
    """A dead villager: his flat cap, his neckerchief, what is left of his trousers, the one shoe he was buried in."""
    AB.skull(B)
    AB.spine(B)
    AB.ribcage(B)
    AB.shoulders(B)
    AB.pelvis(B)
    for s in (1, -1):
        AB.arm(B, s)
    AB.leg(B, 1, foot=False)
    AB.leg(B, -1)
    c = SKULL_C
    # the cap: a flat crown pulled down on the brow, a stub of a peak
    B.sphere(c + V((-0.04, 0, 0.36)), (0.7, 0.6, 0.2), 'cloth', 'head', seg=(10, 4), rot=(0, 6, 0),
             warp=lambda p: (p[0], p[1], p[2] if p[2] > 0 else p[2] * 0.5), tint=0.95)
    B.tube(ell(6.13, 0.6, 0.5, 10, cx=c.x - 0.02), (0.05, 0.07), 'cloth', 'head', seg=4, loop=True, up=(0, 0, 1), tint=0.8)
    B.sheet([[c + V((0.42, 0.36, 0.25)), c + V((0.56, 0, 0.28)), c + V((0.42, -0.36, 0.25))],
             [c + V((0.74, 0.27, 0.18)), c + V((0.88, 0, 0.18)), c + V((0.74, -0.27, 0.18))]], 0.05, 'cloth', 'head', tint=0.85)
    # the neckerchief: a roll round the neck, the point hanging on the breastbone
    B.tube(ell(5.1, 0.34, 0.4, 8, cx=-0.14), (0.1, 0.12), 'cloth_trim', 'chest', seg=5, loop=True, up=(0, 0, 1))
    B.sheet([[V((0.18, 0.32, 5.06)), V((0.3, 0, 5.02)), V((0.18, -0.32, 5.06))], [V((0.5, 0.17, 4.8)), V((0.57, 0, 4.76)), V((0.5, -0.15, 4.8))],
             [V((0.6, 0.05, 4.42)), V((0.61, 0.02, 4.38)), V((0.6, -0.01, 4.42))]], 0.04, 'cloth_trim', 'chest', tint=0.88)
    # trousers: the seat and one leg to the knee, the other torn off at the thigh; a rope for a belt
    n = 10
    seat = [ell(3.84, 0.52, 0.76, n, cx=-0.02), ell(3.5, 0.56, 0.8, n, cx=-0.02), ell(3.12, 0.5, 0.78, n, cx=0.0), ell(2.96, 0.42, 0.74, n, cx=0.0)]
    B.sheet(seat, 0.04, 'cloth', {'hips': 1.0}, wrap=True, tint=lambda p: 0.95 - 0.12 * max(0, noise3(p, 2.0)))
    B.tube(ell(3.8, 0.55, 0.79, n, cx=-0.02), 0.05, 'rope', 'hips', seg=4, loop=True)
    for s, zs in ((1, (3.2, 2.6, 2.0, 1.55)), (-1, (3.2, 2.85, 2.6))):
        Lg = side(s)[2]
        rings = [ell(z, 0.36 - 0.03 * i, 0.36 - 0.03 * i, 8, cx=0.02, cy=(0.47 if z < 3.1 else 0.42) * s) for i, z in enumerate(zs)]
        w = (lambda Lg: (lambda p: {'hips': sstep(2.9, 3.25, p.z), Lg: 1 - sstep(2.9, 3.25, p.z)}))(Lg)
        rag_tube(B, rings, 'cloth', w, rnd, rag=0.22, tint=lambda p: 0.9 - 0.12 * max(0, noise3(p, 2.0)))
    B.plate([(0.33, 0.3, 2.5), (0.36, 0.62, 2.45), (0.36, 0.6, 2.05), (0.33, 0.34, 2.1)], 0.03, 'cloth_patch', 'leg_L')
    # the shoe
    y = 0.46
    B.tube([(-0.34, y, 0.16), (-0.2, y, 0.2), (0.1, y, 0.24), (0.42, y, 0.17), (0.72, y, 0.13), (0.88, y, 0.1)],
           [(0.13, 0.12), (0.17, 0.19), (0.17, 0.26), (0.19, 0.18), (0.18, 0.13), (0.08, 0.06)], 'leather', 'leg_L', seg=6, up=(0, 1, 0))
    B.tube([(-0.02, y, 0.3), (0.0, y, 0.62)], [(0.2, 0.17), (0.2, 0.18)], 'leather', 'leg_L', seg=6, up=(1, 0, 0), tint=0.9)
    B.box((0.25, y, 0.035), (1.2, 0.34, 0.07), 'leather_dark', 'leg_L')


def helm(B, rnd):
    c = SKULL_C + V((-0.02, 0, 0.06))

    def dent(p):
        x, y, z = p
        d = max(0.0, 1 - ((x - 0.2) ** 2 + (y - 0.75) ** 2 + (z - 0.55) ** 2) / 0.16)
        k = 1 - 0.2 * d
        d2 = max(0.0, 1 - ((x + 0.6) ** 2 + (y + 0.5) ** 2 + (z - 0.6) ** 2) / 0.12)
        k -= 0.14 * d2
        return (x * k, y * k, z * k)
    B.sphere(c, (0.7, 0.6, 0.56), 'metal', 'head', seg=(10, 6), cut=lambda v: v.z < -0.3, thick=0.05, warp=dent)
    B.tube(ell(c.z - 0.16, 0.7, 0.6, 10, cx=c.x), (0.05, 0.07), 'metal_dark', 'head', seg=4, loop=True, up=(0, 0, 1))
    # the nasal, a ridge over the crown, what is left of the crest
    B.tube([c + V((0.66, 0, -0.1)), c + V((0.7, 0, -0.34)), c + V((0.66, 0, -0.62))], [(0.035, 0.1), (0.035, 0.09), (0.03, 0.07)], 'metal_dark',
           'head', seg=4, up=(1, 0, 0))
    ridge = [c + V((0.68 * math.cos(a), 0, 0.56 * math.sin(a) + 0.02)) for a in (math.radians(d) for d in (12, 45, 90, 135, 165))]
    B.tube(ridge, (0.05, 0.045), 'metal_dark', 'head', seg=4, up=(0, 1, 0))
    for i, t in enumerate((0.3, 0.5, 0.7)):
        a = math.radians(30 + 120 * t)
        p0 = c + V((0.68 * math.cos(a), 0, 0.56 * math.sin(a) + 0.04))
        ln = (0.5, 0.75, 0.42)[i]
        B.leaf(p0, (math.cos(a) * 0.5 - 0.5, rnd.uniform(-0.15, 0.15), math.sin(a) + 0.4), ln, 0.16, 'cloth_trim', 'head', flat=0.4,
               bend=0.25, tint=0.9 - 0.1 * i)


def round_shield(B, base, rnd):
    """A round board shield strapped to the left forearm: planks, an iron rim and boss, old red paint."""
    g, Hm = grip_idle(1, base)
    elb = Hm @ SKH['hand_L']
    fa = (g - elb).normalized()
    out = V((0.8, 0.58, 0.12))
    out = (out - fa * out.dot(fa)).normalized()
    cen = elb.lerp(g, 0.55) + out * 0.2
    F = frame(cen, out, fa)
    B.push_m(Hm.inverted() @ F)
    R = 1.12
    B.lathe([(0.0, 0.2), (0.5, 0.16), (0.95, 0.05), (R, 0.0), (R, -0.07), (0.6, -0.04), (0.0, 0.0)], 'wood_shield', 'hand_L',
            seg=10, tint=0.85)
    B.lathe([(0.0, 0.215), (0.5, 0.175), (0.93, 0.07), (0.93, 0.03), (0.0, 0.1)], 'paint_shield', 'hand_L', seg=10,
            tint=lambda p: 0.72 + 0.3 * max(0, noise3(p, 2.2)))
    B.tube([(math.cos(2 * pi * k / 10) * (R - 0.02), math.sin(2 * pi * k / 10) * (R - 0.02), -0.03) for k in range(10)], (0.075, 0.1), 'metal_dark',
           'hand_L', seg=4, loop=True, up=(0, 0, 1))
    B.sphere((0, 0, 0.17), (0.3, 0.3, 0.2), 'metal', 'hand_L', seg=(8, 4), cut=lambda v: v.z < -0.1)
    # a split in the boards and two arm straps behind
    B.box((0.5, 0.52, 0.12), (0.5, 0.035, 0.06), 'wood_shield', 'hand_L', rot=(0, 0, 40), tint=0.45)
    for x in (-0.3, 0.3):
        B.tube([(x, -0.2, -0.05), (x, -0.1, -0.32), (x, 0.1, -0.32), (x, 0.2, -0.05)], (0.05, 0.02), 'strap', 'hand_L', seg=4, up=(1, 0, 0))
    B.pop()


def tank(B, base, rnd, spec):
    """From a warrior: a dented helm, a rusted mail shirt, one pauldron left, the board shield still strapped on."""
    AB.skull(B)
    AB.spine(B, lumbar=False)
    AB.shoulders(B, blades=False)
    for s in (1, -1):
        AB.arm(B, s)
        AB.leg(B, s)
    helm(B, rnd)
    # the mail shirt: off the shoulders to a torn hem at the thighs, short torn sleeves
    n = 10
    mail = lambda p: 0.9 + 0.1 * math.sin(p.z * 38) * math.sin(math.atan2(p.y, p.x) * 22)
    body = [ell(5.08, 0.5, 0.62, n, cx=-0.08), ell(4.92, 0.62, 0.95, n, cx=-0.05, p=2.4), ell(4.55, 0.74, 0.92, n, cx=0.0), ell(4.1, 0.72, 0.86, n, cx=0.02),
            ell(3.7, 0.6, 0.76, n), ell(3.3, 0.66, 0.84, n), ell(2.75, 0.74, 0.9, n)]
    rag_tube(B, body, 'metal_mail', W_skirt(0.45, 3.4, 2.4), rnd, thick=0.045, rag=0.22, tint=mail)
    for s in (1, -1):
        y = 1.06 * s
        rings = [ell(5.02, 0.27, 0.27, 6, cy=y * 0.95), ell(4.7, 0.29, 0.29, 6, cy=y * 1.02), ell(4.3, 0.3, 0.3, 6, cy=1.13 * s)]
        rag_tube(B, rings, 'metal_mail', W_arm(s), rnd, thick=0.04, rag=0.14, tint=mail)
    B.tube(ell(5.12, 0.4, 0.5, 8, cx=-0.12), (0.12, 0.1), 'metal', 'chest', seg=4, loop=True, up=(0, 0, 1))
    B.tube(ell(3.72, 0.64, 0.8, n), (0.11, 0.05), 'belt', W_torso, seg=4, loop=True, up=(0, 0, 1))
    B.box((0.66, 0, 3.72), (0.07, 0.24, 0.2), 'metal', W_torso, bevel=0.02)
    # the right pauldron: two lames
    for i, (r, z) in enumerate(((0.44, 5.12), (0.4, 4.86))):
        B.sphere((0, -1.1 - 0.04 * i, z), (r, r * 0.92, 0.3), 'metal', {'chest': 0.5 - 0.3 * i, 'arm_R': 0.5 + 0.3 * i}, seg=(8, 4),
                 cut=lambda v: v.z < -0.25, thick=0.05, tint=1.0 - 0.1 * i)
    round_shield(B, base, rnd)


def greatsword(B, s, base, rnd):
    g, Hm = grip_idle(s, base)
    d = V((0.3, -0.12 * (1 if s < 0 else -1), 0.94))
    F = frame(g, d, (1, 0, 0))
    B.push_m(Hm.inverted() @ F)
    Hn = side(s)[1]
    B.tube([(0, 0, -0.5), (0, 0, 0.3)], [0.07, 0.065], 'leather_dark', Hn, seg=6)
    B.sphere((0, 0, -0.58), (0.12, 0.12, 0.12), 'metal_dark', Hn, seg=(6, 4))
    B.tube([(-0.52, 0, 0.3), (-0.2, 0, 0.36), (0.2, 0, 0.36), (0.52, 0, 0.3)], [(0.05, 0.05), (0.07, 0.06), (0.07, 0.06), (0.05, 0.05)], 'metal_dark',
           Hn, seg=4, up=(0, 0, 1))
    # the blade: broad, notched where it met something hard, the point snapped off at a slant
    st = [(0.4, -0.2, 0.2), (1.2, -0.19, 0.19), (1.55, -0.19, 0.19), (1.68, -0.19, 0.07), (1.82, -0.18, 0.18), (2.6, -0.17, 0.17),
          (3.0, -0.16, 0.15), (3.22, -0.15, -0.02), (3.34, -0.15, -0.14)]
    B.blade(st, 0.085, 'blade', Hn, tint=lambda p: 0.95)
    Gm = B.M.copy()
    B.pop()
    return Gm


def blade_(B, base, rnd, spec):
    """From a rogue, a berserker or a paladin: a red headband, a strap of leather, a big notched blade."""
    Gm = greatsword(B, -1, base, rnd)
    AB.skull(B)
    AB.spine(B)
    AB.ribcage(B)
    AB.shoulders(B)
    AB.pelvis(B)
    AB.arm(B, 1)
    AB.arm(B, -1, hand='fist', grip=Gm)
    for s in (1, -1):
        AB.leg(B, s)
    c = SKULL_C
    # the headband, knotted behind, two tails
    B.tube(ell(c.z + 0.14, 0.565, 0.455, 10, cx=c.x), (0.1, 0.045), 'cloth_trim', 'head', seg=4, loop=True, up=(0, 0, 1))
    B.sphere(c + V((-0.6, 0.05, 0.14)), 0.1, 'cloth_trim', 'head', seg=(5, 3), tint=0.8)
    for dy, ln in ((0.16, 1.0), (-0.1, 0.8)):
        p0 = c + V((-0.62, 0.05, 0.14))
        B.ribbon([p0, p0 + V((-0.3, dy, -0.12)), p0 + V((-0.5, dy * 1.8, -0.5)), p0 + V((-0.52, dy * 2.2, -ln))], (0, 1, 0.2), [0.14, 0.17, 0.16, 0.08],
                 0.03, 'cloth_trim', 'head', tint=0.85)
    # a leather pauldron on the left, its strap across the ribs, a belt and a torn kilt
    B.sphere((0, 1.1, 5.08), (0.46, 0.44, 0.3), 'leather', {'chest': 0.5, 'arm_L': 0.5}, seg=(8, 4), cut=lambda v: v.z < -0.3, thick=0.06)
    B.sphere((0, 1.16, 4.82), (0.4, 0.38, 0.26), 'leather_dark', {'chest': 0.2, 'arm_L': 0.8}, seg=(8, 4), cut=lambda v: v.z < -0.3, thick=0.05)
    pts, nrm = [], []
    for t in range(10):
        a = 2 * pi * t / 10
        cx = math.cos(a)
        pts.append(V((0.03 + cx * (0.68 if cx > 0 else 0.56), 0.92 * math.sin(a), 4.56 + 0.5 * math.sin(a))))
        nrm.append(V((cx, math.sin(a), 0.15)))
    B.ribbon(pts + [pts[0]], nrm + [nrm[0]], 0.17, 0.04, 'strap', 'chest', caps=(False, False))
    n = 10
    B.tube(ell(3.74, 0.52, 0.78, n, cx=-0.02), (0.1, 0.05), 'belt', 'hips', seg=4, loop=True, up=(0, 0, 1))
    B.box((0.5, 0.05, 3.74), (0.07, 0.24, 0.2), 'metal_dark', 'hips', bevel=0.02)
    for a0, a1, zb in ((-60, 60, 2.2), (120, 240, 2.5)):
        rings = [ell(z, 0.52 + 0.08 * i, 0.78 + 0.04 * i, 6, cx=-0.02, a0=math.radians(a0), a1=math.radians(a1)) for i, z in enumerate((3.72, 3.2, zb))]
        rings[-1] = ragged(rings[-1], rnd, 0.3)
        B.sheet(rings, 0.035, 'cloth_rag', W_skirt(0.5, 3.4, 2.2), tint=lambda p: 0.9 - 0.2 * sstep(3.2, 2.2, p.z))
    # a bracer on the sword arm
    B.tube([(0.03, -1.22, 3.7), (0.03, -1.27, 3.15)], [0.17, 0.14], 'leather', 'hand_R', seg=6, caps=(True, True))


def caster(B, base, rnd, spec):
    """From a mage, a warlock or a hunter: a rotten blue robe with the hood up, a staff with a light in its claw."""
    Gm, tip = staff(B, -1, base)
    AB.skull(B)
    AB.spine(B, lumbar=False)
    AB.ribcage(B, n=3)
    AB.shoulders(B, blades=False)
    AB.arm(B, 1, humerus=False)
    AB.arm(B, -1, hand='fist', grip=Gm, humerus=False)
    for s in (1, -1):
        AB.leg(B, s, femur=False, shin=False)
    robe(B, rnd, hood=True)
    spec['glow']['staff_tip'] = ('#c27bff', 2.4)
    spec['marks'].append(('tip', 'hand_R', tip))


def healer(B, base, rnd, spec):
    """From a priest or a druid: a rotten green robe, a wreath gone dry, a stole, a green light over the left hand."""
    AB.skull(B)
    AB.spine(B, lumbar=False)
    AB.ribcage(B, n=3)
    AB.shoulders(B, blades=False)
    for s in (1, -1):
        AB.arm(B, s, humerus=False)
        AB.leg(B, s, femur=False, shin=False)
    spec['colors'].update({'robe': '#3f6f47', 'robe_dark': '#274a30'})
    robe(B, rnd, hood=False)
    c = SKULL_C
    # the wreath
    ring = ell(c.z + 0.2, 0.57, 0.46, 10, cx=c.x)
    B.tube(ring, 0.05, 'wood', 'head', seg=3, loop=True)
    for i, p in enumerate(ring):
        o = (p - V((c.x, 0, p.z))).normalized()
        for j in range(2):
            d = o * 0.5 + V((-o.y, o.x, 0)) * (0.7 if j else -0.7) + V((0, 0, 0.5 + 0.3 * rnd.random()))
            B.leaf(p, d, 0.36 + 0.1 * rnd.random(), 0.11, 'leaf' if (i + j) % 3 else 'leaf_dry', 'head', flat=0.3, seg=4)
    # the stole: two gold bands down the front, tattered ends
    for s in (1, -1):
        pts = [(-0.3, 0.42 * s, 5.14), (0.3, 0.46 * s, 5.04), (0.62, 0.4 * s, 4.6), (0.7, 0.36 * s, 4.0), (0.72, 0.34 * s, 3.3), (0.88, 0.34 * s, 2.5)]
        nr = [(0, 0, 1), (0.6, 0, 0.8), (1, 0, 0.2), (1, 0, 0), (1, 0, 0), (1, 0, 0.1)]
        B.ribbon(pts, nr, [0.26, 0.26, 0.24, 0.24, 0.24, 0.26], 0.04, 'gold', W_skirt(0.3, 3.0, 1.5), tint=lambda p: 0.9 - 0.25 * sstep(3.6, 2.5, p.z))
    # the light, over the open left hand where the idle stance holds it
    g, Hm = grip_idle(1, base)
    lp = Hm.inverted() @ (g + V((0.1, 0, 0.46)))
    B.sphere(lp, 0.2, 'hand_light', 'hand_L', seg=(7, 5))
    spec['glow']['hand_light'] = ('#7cff8a', 2.4)
    spec['marks'].append(('tip', 'hand_L', lp))


def knife(B, s, base):
    g, Hm = grip_idle(s, base)
    F = frame(g, V((0.62, 0.0, 0.78)), (1, 0, -0.5))
    B.push_m(Hm.inverted() @ F)
    Hn = side(s)[1]
    B.tube([(0, 0, -0.3), (0, 0, 0.2)], [0.065, 0.06], 'leather_dark', Hn, seg=5)
    B.box((0, 0, 0.23), (0.34, 0.1, 0.07), 'metal_dark', Hn)
    B.blade([(0.27, -0.12, 0.14), (0.9, -0.12, 0.17), (1.3, -0.1, 0.12), (1.62, -0.1, -0.1)], 0.06, 'blade', Hn)
    Gm = B.M.copy()
    B.pop()
    return Gm


def rider(B, base, rnd, spec):
    """The Weird Guy's skeleton: his wide felt hat with its teal band, what is left of his scarf, riding boots, a
    knife."""
    Gm = knife(B, -1, base)
    AB.skull(B)
    AB.spine(B)
    AB.ribcage(B)
    AB.shoulders(B)
    AB.pelvis(B)
    AB.arm(B, 1)
    AB.arm(B, -1, hand='fist', grip=Gm)
    for s in (1, -1):
        AB.leg(B, s, foot=False)
    c = SKULL_C
    # the hat: a wide brim gone wavy, a dented crown
    zb = c.z + 0.24
    brim = []
    for rr, dz in ((0.5, 0.0), (0.95, -0.03), (1.42, 0.04)):
        ring = []
        for k in range(12):
            a = 2 * pi * k / 12
            wave = 0.1 * math.sin(a * 2 + 0.6) * (rr / 1.42) + (0.08 * rr if abs(math.sin(a)) > 0.8 else 0)
            ring.append(V((c.x - 0.02 + math.cos(a) * rr * 1.05, math.sin(a) * rr, zb + dz + wave)))
        brim.append(ring)
    B.sheet(brim, 0.05, 'hat', 'head', wrap=True, tint=lambda p: 0.82 + 0.16 * sstep(0.5, 1.4, math.hypot(p.x, p.y)))
    B.loft([ell(zb, 0.56, 0.47, 10, cx=c.x - 0.02), ell(zb + 0.3, 0.52, 0.43, 10, cx=c.x - 0.02), ell(zb + 0.56, 0.42, 0.33, 10, cx=c.x - 0.04),
            ell(zb + 0.62, 0.26, 0.16, 10, cx=c.x - 0.04), [V((c.x - 0.04, 0, zb + 0.54))]], 'hat', 'head', caps=(False, False))
    B.tube(ell(zb + 0.1, 0.57, 0.48, 10, cx=c.x - 0.02), (0.1, 0.03), 'hat_band', 'head', seg=4, loop=True, up=(0, 0, 1))
    # the scarf: a roll round the neck, one long tail down the back
    B.tube(ell(5.1, 0.36, 0.42, 8, cx=-0.14), (0.12, 0.13), 'cloth_scarf', 'chest', seg=5, loop=True, up=(0, 0, 1))
    B.ribbon([(-0.45, 0.2, 5.08), (-0.72, 0.3, 4.7), (-0.74, 0.34, 4.0), (-0.66, 0.3, 3.3)], (-1, 0.2, 0), [0.4, 0.46, 0.4, 0.2], 0.04, 'cloth_scarf',
             'chest', tint=lambda p: 0.95 - 0.25 * sstep(4.6, 3.3, p.z))
    # belt, a torn leather apron front and back, the boots
    n = 10
    B.tube(ell(3.74, 0.52, 0.78, 8, cx=-0.02), (0.11, 0.05), 'belt', 'hips', seg=4, loop=True, up=(0, 0, 1))
    B.box((0.5, 0, 3.74), (0.07, 0.26, 0.22), 'gold_dark', 'hips')
    for a0, a1, zb2 in ((-75, 75, 2.5), (105, 255, 2.15)):
        rings = [ell(z, 0.52 + 0.07 * i, 0.78 + 0.04 * i, 6, cx=-0.02, a0=math.radians(a0), a1=math.radians(a1)) for i, z in enumerate((3.72, 3.2, zb2))]
        rings[-1] = ragged(rings[-1], rnd, 0.24)
        B.sheet(rings, 0.045, 'leather', W_skirt(0.5, 3.4, 2.2), tint=lambda p: 0.95 - 0.2 * sstep(3.2, 2.2, p.z))
    for s in (1, -1):
        y = 0.46 * s
        Lg = side(s)[2]
        B.tube([(0.03, y, 1.62), (0.02, y, 1.3), (0.0, y, 0.7), (-0.02, y, 0.3), (-0.06, y, 0.12)], [(0.25, 0.25), (0.22, 0.22), (0.19, 0.19), (0.2, 0.19), (0.22, 0.2)],
               'boots', Lg, seg=7, tint=lambda p: 0.8 + 0.2 * sstep(0.2, 1.4, p.z))
        B.tube([(-0.32, y, 0.15), (-0.1, y, 0.2), (0.3, y, 0.2), (0.66, y, 0.14), (0.9, y, 0.1)], [(0.12, 0.13), (0.18, 0.2), (0.17, 0.19), (0.16, 0.13), (0.07, 0.06)],
               'boots', Lg, seg=6, up=(0, 1, 0), tint=0.85)
        B.box((0.24, y, 0.035), (1.22, 0.34, 0.07), 'leather_dark', Lg)


def king(B, base, rnd, spec):
    """The Bone King: a tarnished crown with its red stone, rags of ermine on the shoulders, the red cape in
    tatters, his chain of office on the ribs."""
    AB.skull(B)
    AB.spine(B)
    AB.ribcage(B)
    AB.shoulders(B)
    AB.pelvis(B)
    for s in (1, -1):
        AB.arm(B, s)
        AB.leg(B, s)
    c = SKULL_C
    # the crown: a band, eight points (two bent, one gone), the stone in front
    zc = c.z + 0.24
    n = 10
    tarn = lambda p: 0.8 + 0.25 * max(0, noise3(p, 3.1))
    band = [ell(zc, 0.59, 0.48, n, cx=c.x), ell(zc + 0.26, 0.61, 0.5, n, cx=c.x)]
    B.sheet(band, 0.05, 'gold', 'head', wrap=True, tint=tarn)
    for k in range(8):
        if k == 5:
            continue
        a = 2 * pi * k / 8
        p0 = V((c.x + math.cos(a) * 0.6, math.sin(a) * 0.49, zc + 0.24))
        lean = V((math.cos(a), math.sin(a), 0)) * (0.5 if k in (2, 6) else 0.12)
        tipp = p0 + V((0, 0, 0.44 if k % 2 == 0 else 0.3)) + lean * 0.4
        B.tube([p0, tipp], [(0.11, 0.035), (0.02, 0.02)], 'gold', 'head', seg=4, up=(-math.sin(a), math.cos(a), 0), tint=tarn)
        B.sphere(tipp, 0.06, 'gold_hi', 'head', seg=(4, 2))
    B.sphere(V((c.x + 0.62, 0, zc + 0.13)), (0.06, 0.1, 0.11), 'gem', 'head', seg=(6, 4))
    B.sphere(c + V((0, 0, 0.3)), (0.52, 0.42, 0.26), 'cape', 'head', seg=(6, 3), tint=0.8)
    # ermine: a collar in two torn pieces, black tails on it
    for a0, a1 in ((35, 150), (200, 335)):
        rings = [ell(5.22, 0.42, 0.5, 6, cx=-0.14, a0=math.radians(a0), a1=math.radians(a1)),
                 ell(5.1, 0.76, 1.08, 6, cx=-0.1, a0=math.radians(a0), a1=math.radians(a1)),
                 ell(4.7, 0.86, 1.24, 6, cx=-0.08, a0=math.radians(a0), a1=math.radians(a1))]
        rings[-1] = ragged(rings[-1], rnd, 0.2)
        B.sheet(rings, 0.15, 'ermine', {'chest': 1.0}, tint=lambda p: 0.84 + 0.16 * max(0, noise3(p, 2.6)))
        for t in (0.2, 0.5, 0.8):
            a = math.radians(a0 + (a1 - a0) * t)
            p = V((-0.09 + math.cos(a) * 0.9, math.sin(a) * 1.22, 4.98))
            B.leaf(p, (math.cos(a) * 0.3, math.sin(a) * 0.3, -1), 0.3, 0.08, 'ermine_spot', 'chest', flat=0.6, seg=3)
    # the cape: from the shoulders to the heels, holed and frayed
    rows = []
    for z, xb, hw in ((5.02, -0.52, 0.86), (4.4, -0.68, 0.95), (3.6, -0.72, 1.0), (2.6, -0.84, 1.08), (1.5, -0.98, 1.14), (0.5, -1.1, 1.18)):
        rows.append([V((xb + 0.28 * (abs(t) ** 1.6), hw * t, z)) for t in (-1, -0.66, -0.33, 0, 0.33, 0.66, 1)])
    rows[-1] = ragged(rows[-1], rnd, 0.5, up=0.1)
    B.sheet(rows, 0.045, 'cape', W_cape, tint=lambda p: 0.95 - 0.3 * sstep(2.5, 0.3, p.z) - 0.1 * max(0, noise3(p, 1.7)))
    # the chain of office and its medallion; a gold belt with a rag of velvet
    ch = [V((-0.2, 0.5, 5.08)), V((0.3, 0.52, 4.95)), V((0.56, 0.3, 4.55)), V((0.62, 0, 4.36)), V((0.56, -0.3, 4.55)), V((0.3, -0.52, 4.95)), V((-0.2, -0.5, 5.08))]
    B.tube(ch, (0.055, 0.04), 'gold_dark', 'chest', seg=4, up=(1, 0, 0), tint=tarn)
    B.sphere((0.66, 0, 4.24), (0.06, 0.15, 0.15), 'gold', 'chest', seg=(5, 3), tint=tarn)
    n = 8
    B.tube(ell(3.74, 0.52, 0.78, n, cx=-0.02), (0.11, 0.05), 'gold_dark', 'hips', seg=4, loop=True, up=(0, 0, 1), tint=tarn)
    rings = [ell(z, 0.52 + 0.06 * i, 0.5 + 0.03 * i, 5, cx=-0.02, a0=math.radians(-50), a1=math.radians(50)) for i, z in enumerate((3.72, 3.1, 2.3))]
    rings[-1] = ragged(rings[-1], rnd, 0.3)
    B.sheet(rings, 0.04, 'cape_in', W_skirt(0.5, 3.4, 2.2))
