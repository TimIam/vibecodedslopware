# The Endgame is 3D, real look: the pets (imported by riders.py; see there for how to run).
#
#   pet         the hunter's beast: a lean, deep-chested wolf-bear of a hunting dog, brown back, pale chest and
#               belly, dark legs, a ruff of fur round the neck, a thick brush of a tail
#   voidwalker  the warlock's shadow demon: a hunched slab of indigo dark that thins into smoke where its legs
#               should be, clawed forearms that hang to the ground, a horned head with two cold eyes, a core of
#               violet light behind dark ribs
#   imp         the warlock's imp: a wiry red fiend, bat ears, little horns, a whip of a tail with a barb, a ball of
#               fire in its right hand (material `flame`, its own material: the engine shows and hides it)
#
# Same contracts as the toon ones (blender/riders.py): the same armatures and bone names, clip names and lengths, hit
# frames (pet bite 0.3 s, voidwalker haymaker 0.33 s, imp throw 0.43 s), origins and sizes, the imp's `hand` empty.

import math
from riders_kit import *  # noqa: F401,F403


# ================================================================================================ the hunter's beast

PET_PAL = {'fur': '#86593a', 'fur_light': '#cdb992', 'fur_dark': '#5e422d', 'nose': '#1d1712', 'eye': '#2a1a10',
           'eye_hi': ('#ffffff', {'emit': '#ffffff', 'emit_strength': 0.6}), 'ear_in': '#a8745c', 'claw': '#3a2e26'}

# the trunk, back to front: (x, top, bottom, half-width, pinch)
PET_BODY = [
    (-1.44, 1.86, 1.50, 0.16, 0.0), (-1.26, 2.00, 1.28, 0.42, 0.1), (-0.90, 2.05, 1.20, 0.52, 0.15),
    (-0.40, 2.02, 1.26, 0.47, 0.2), (0.10, 2.06, 1.12, 0.54, 0.3), (0.55, 2.15, 1.00, 0.60, 0.4),
    (0.90, 2.20, 1.04, 0.56, 0.5), (1.15, 2.12, 1.22, 0.42, 0.3), (1.34, 1.96, 1.44, 0.22, 0.1),
]
PH_A = V((1.34, 0, 2.42))                    # the head's axis: from behind the skull ...
PH_T = V((0.94, 0, -0.33)).normalized()      # ... to the nose
PH_U = V((0.33, 0, 0.94)).normalized()
PET_HEAD = [(-0.12, 0.16, 0.16, 0.18), (0.08, 0.34, 0.30, 0.34), (0.28, 0.39, 0.33, 0.38), (0.46, 0.33, 0.28, 0.34),
            (0.60, 0.21, 0.17, 0.25), (0.82, 0.175, 0.15, 0.20), (0.98, 0.155, 0.135, 0.17), (1.07, 0.09, 0.08, 0.10)]


def pet_ring(x, n=12, off=0.0, a0=None, a1=None):
    top, bot, hw, pinch = crom(PET_BODY, x)
    zc = bot + 0.5 * (top - bot)
    return ring((x, 0, zc), Y, Z, hw + off, top - zc + off, n=n, rv_dn=zc - bot + off, p=2.2, pinch=pinch, a0=a0, a1=a1)


def pet_head_ring(s, n=10, off=0.0, a0=None, a1=None):
    hw, up, dn = crom(PET_HEAD, s)
    return ring(PH_A + PH_T * s, Y, PH_U, hw + off, up + off, n=n, rv_dn=dn + off, p=2.3, a0=a0, a1=a1)


def pet_head_pt(s, a, off=0.0):
    return pet_head_ring(s, n=2, off=off, a0=a, a1=a)[0]


def build_pet():
    reset()
    legs = {'FL': (0.74, 0.36), 'FR': (0.74, -0.36), 'HL': (-1.0, 0.38), 'HR': (-1.0, -0.38)}
    bones = [
        ('root', (0, 0, 0), (0, 0, 0.5), None),
        ('body', (-0.6, 0, 1.6), (0.6, 0, 1.6), 'root'),
        ('head', (1.02, 0, 2.0), (1.8, 0, 2.25), 'body'),
        ('tail', (-1.34, 0, 1.84), (-2.15, 0, 1.55), 'body'),
    ]
    for n, (x, y) in legs.items():
        bones.append(('leg_' + n, (x, y, 1.5), (x, y, 0.05), 'body'))
    ao = make_armature('pet', bones)
    k = Kit(PET_PAL, margin=0.02)

    def coat(co):       # a darker saddle along the spine, brindled a little
        d = sstep((co.z - 1.75) / 0.4) * (1 - sstep((abs(co.y) - 0.25) / 0.3))
        return (1 - 0.22 * d) * (0.94 + 0.06 * math.sin(co.x * 5.3 + co.y * 3.7))

    k.loft([pet_ring(r[0]) for r in PET_BODY], 'fur', 'body', soft=('b', 0.2), tint=coat)
    # the pale chest and belly: a bib under the trunk
    rows = [pet_ring(x, n=7, off=0.025, a0=204 + 10 * abs(x) / 1.3, a1=336 - 10 * abs(x) / 1.3) for x in (-1.08, -0.90, -0.40, 0.10, 0.55, 0.90)]
    k.sheet(rows, -0.03, 'fur_light', 'body', cull=False)
    k.ball((1.16, 0, 1.42), (0.26, 0.36, 0.36), 'fur_light', 'body', rot=(0, -20, 0), seg=(8, 6), soft=('b', 0.2))     # the chest

    # ---- neck and head
    neckw = chain(['body', (0.25, 0.3), 'head'], axis=along((0.9, 0, 1.75), (1.5, 0, 2.3)))
    k.tube([(0.85, 0, 1.72), (1.12, 0, 1.98), (1.36, 0, 2.22), (1.52, 0, 2.36)],
           [(0.46, 0.44, 0.50), (0.40, 0.38, 0.44), (0.35, 0.33, 0.37), (0.30, 0.28, 0.30)], 'fur', neckw, n=10,
           ref=V((-0.6, 0, 1)), soft=('b', 0.2), tint=coat)
    k.loft([pet_head_ring(s) for s in (-0.12, 0.08, 0.28, 0.46, 0.60)], 'fur', 'head', cap1=None, soft=('b', 0.12), closed=False,
           tint=coat)
    # the muzzle: brown on top, pale underneath and round the lips
    k.loft([pet_head_ring(s) for s in (0.60, 0.82, 0.98, 1.07)], 'fur_light', 'head', cap0=None, soft=('b', 0.12), closed=False)
    k.sheet([[pet_head_pt(s, 90 + w_ * j / 2, 0.01) for j in (-2, -1, 0, 1, 2)] for s, w_ in ((0.50, 52), (0.62, 50), (0.82, 46), (0.95, 40))],
            0.025, 'fur', 'head', cull=False, closed=False)
    k.ball(PH_A + PH_T * 1.07 + PH_U * 0.045, (0.085, 0.10, 0.07), 'nose', 'head', rot=(0, 19, 0), seg=(8, 5))
    for s in (1, -1):
        # cheek fur, brow, eye
        k.ball(pet_head_pt(0.30, 90 - 112 * s, -0.08), (0.20, 0.12, 0.20), 'fur', 'head', seg=(8, 5), soft=('b', 0.12), tint=0.95)
        ep = pet_head_pt(0.44, 90 - 52 * s, -0.028)
        k.ball(ep, (0.052, 0.05, 0.052), 'eye', 'head', seg=(6, 4), cull=False)
        k.ball(ep, (0.052, 0.05, 0.052), 'eye_hi', 'head', on=((0.55, 0.6 * s, 0.55), 15), cull=False)
        k.ball(ep + PH_U * 0.06 - PH_T * 0.02, (0.12, 0.07, 0.05), 'fur', 'head', rot=(0, 19, -20 * s), seg=(6, 4), soft=('b', 0.12))
        # the lip line
        lp = [pet_head_pt(sv, 90 - s * (128 + 8 * i), 0.006) for i, sv in enumerate((0.58, 0.72, 0.88, 1.0))]
        k.strap(lp, Y * s, 0.035, 0.012, 'nose', 'head', cull=False)
        # ears: thick, rounded triangles, set wide
        eb = PH_A + PH_T * 0.06 + PH_U * 0.24 + Y * (0.25 * s)
        ed = V((-0.10, 0.40 * s, 1.0)).normalized()
        facing = V((0.9, 0.42 * s, 0.1))
        k.tube([eb - ed * 0.06, eb + ed * 0.12, eb + ed * 0.26], [(0.17, 0.08), (0.18, 0.065), (0.13, 0.05)], 'fur', 'head', n=6,
               ref=facing, cap1=eb + ed * 0.36, soft=('b', 0.12))
        k.tube([eb + ed * 0.09 + facing * 0.05, eb + ed * 0.22 + facing * 0.045], [(0.10, 0.03), (0.07, 0.02)], 'ear_in', 'head', n=5,
               ref=facing, cap0=eb + ed * 0.02 + facing * 0.04, cap1=eb + ed * 0.30 + facing * 0.03)

    # ---- legs: the built-in bend of a dog's leg, dark from the knee down, round paws
    for n, (x0, y0) in legs.items():
        s = 1 if y0 > 0 else -1
        w = chain(['leg_' + n, (1.62, 0.3), 'body'])
        if n[0] == 'F':
            up = [(2.02, 0.80, 0.30, 0.34, 0.16), (1.62, 0.82, 0.36, 0.39, 0.23), (1.26, 0.70, 0.37, 0.30, 0.21), (0.92, 0.74, 0.36, 0.21, 0.18),
                  (0.56, 0.76, 0.36, 0.175, 0.155)]
            lo = [(0.56, 0.76, 0.36, 0.175, 0.155), (0.27, 0.78, 0.36, 0.16, 0.15), (0.13, 0.84, 0.36, 0.20, 0.17)]
            px = 0.90
        else:
            up = [(1.92, -0.92, 0.26, 0.30, 0.14), (1.64, -0.96, 0.37, 0.45, 0.26), (1.30, -0.90, 0.38, 0.40, 0.24), (1.02, -1.05, 0.38, 0.26, 0.19),
                  (0.74, -1.27, 0.38, 0.185, 0.15)]
            lo = [(0.74, -1.27, 0.38, 0.185, 0.15), (0.46, -1.22, 0.38, 0.15, 0.14),
                  (0.22, -1.14, 0.38, 0.15, 0.14), (0.13, -1.08, 0.38, 0.19, 0.165)]
            px = -1.0
        k.limb([((x, y * s, z), rx, ry) for z, x, y, rx, ry in up], 'fur', w, n=8, soft=('b', 0.2), cap1=None, closed=False, tint=coat)
        k.limb([((x, y * s, z), rx, ry) for z, x, y, rx, ry in lo], 'fur_dark', w, n=8, soft=('b', 0.2), cap0=None, closed=False)
        k.ball((px, 0.36 * s if n[0] == 'F' else 0.38 * s, 0.105), (0.25, 0.18, 0.105), 'fur_dark', 'leg_' + n, seg=(8, 4))
        for dy in (-0.09, 0.0, 0.09):
            k.ball((px + 0.2, (abs(y0) + dy) * s, 0.07), (0.085, 0.055, 0.06), 'fur_dark', 'leg_' + n, seg=(5, 3))

    # ---- the ruff: locks of long fur round the neck and over the shoulders, lying back; a ridge down the spine
    for i in range(11):
        a = math.radians(-150 + 300 * i / 10)       # round the neck, leaving the throat's underside
        ca, sa = math.cos(a), math.sin(a)           # 0 = the top
        L = 0.62 + 0.14 * math.sin(i * 2.3) - 0.12 * abs(sa)
        c = V((1.14, 0, 2.02))
        out = V((0, sa, ca * 0.92))
        base = c + out * 0.36 + X * 0.1
        pts = [base, base + V((-0.22 * L, 0, 0)) + out * 0.14, base + V((-0.62 * L, 0, 0)) + out * 0.16, base + V((-L, 0, 0)) + out * 0.06]
        k.lock(pts, 0.17, 0.085, 'fur_light' if abs(a) > 2.0 else 'fur', wmix('head', 'body', lambda co: sstep((1.25 - co.x) / 0.5)),
               n=5, ref=out, tint=coat)
    for i, x in enumerate((0.72, 0.36, 0.0, -0.4, -0.8)):
        top = crom(PET_BODY, x)[0]
        k.lock([(x + 0.16, 0, top - 0.05), (x - 0.08, 0, top + 0.045), (x - 0.42, 0, top + 0.0)], 0.2, 0.06, 'fur', 'body', n=5, ref=Z,
               tint=0.8, taper=[1.0, 0.85])

    # ---- the tail: a thick brush with a pale tip
    tailw = chain(['tail', (-1.38, 0.1), 'body'], axis='x')
    k.tube([(-1.30, 0, 1.84), (-1.60, 0, 1.76), (-1.94, 0, 1.58), (-2.22, 0, 1.40)], [0.16, 0.22, 0.24, 0.17], 'fur', tailw, n=7, ref=Z,
           tint=coat)
    for i in range(7):
        a = math.tau * i / 7 + 0.3
        ca, sa = math.cos(a), math.sin(a)
        d = V((-0.86, 0, -0.5))
        out = (Y * sa + V((0.5, 0, -0.86)) * ca)
        f = 0.2 + 0.4 * (i % 3) / 2
        base = V((-1.5, 0, 1.8)) + d * f + out * 0.17
        k.lock([base, base + d * 0.16 + out * 0.09, base + d * 0.36 + out * 0.07, base + d * 0.52], 0.15, 0.08, 'fur', tailw, n=5, ref=out,
               tint=coat)
    k.lock([(-2.14, 0, 1.46), (-2.28, 0, 1.35), (-2.40, 0, 1.22), (-2.48, 0, 1.08)], 0.22, 0.19, 'fur_light', 'tail', n=6, ref=Z,
           taper=[1.0, 0.95, 0.6])

    def grade(co, n, m):
        g = 0.92 + 0.08 * max(0.0, n.z)
        d = lerp(0.8, 1.0, sstep(co.z / 0.7))
        return (g * d, g * d * 0.99, g * d * 0.96)

    me_ob = assemble('pet', k, ao, grade=grade, ao_dist=1.4, ao_strength=0.6, soft_d=0.2)

    paws = {}
    for n, (x, y) in legs.items():
        px = 0.90 if n[0] == 'F' else -1.0
        paws[n + 'a'] = ('leg_' + n, (px + 0.28, y, 0.0))
        paws[n + 'b'] = ('leg_' + n, (px - 0.22, y, 0.0))

    def stand(spec, pad=0.0):
        """spec with its root lifted so the lowest paw is on the ground."""
        lift = -min(p.z for p in posed(ao, spec, paws).values()) + pad
        return merge(spec, {'root': {'t': (0, 0, lift)}})

    def idle(t):
        return {'body': {'t': (0, 0, 0.025 * S(t * 2)), 'r': [('y', 1.5 * S(t * 2))]},
                'head': {'r': [('z', 10 * S(t, 0.1)), ('x', 8 * seq(t, [(0, 0), (0.45, 0), (0.5, 1), (0.6, 0), (1, 0)])),
                               ('y', 3 * S(t * 2, 0.2))]},
                'tail': {'r': [('z', 22 * S(t * 3)), ('y', 4 * S(t))]}}
    clip(ao, 'idle', 60, idle)

    def walk(t):  # a springy trot, 0.4 s per cycle: diagonal pairs
        out = {'body': {'r': [('y', 2.5 * S(t * 2))]},
               'head': {'r': [('y', 6 - 4 * S(t * 2, 0.1))]}, 'tail': {'r': [('y', 16), ('z', 12 * S(t))]}}
        for n, p in {'FL': 0, 'HR': 0, 'FR': 0.5, 'HL': 0.5}.items():
            out['leg_' + n] = {'r': [('y', -30 * S(t, p))]}
        return stand(out, 0.04 * abs(S(t)))
    clip(ao, 'walk', 12, walk)

    base = idle(0)
    crouch = stand({'root': {'t': (-0.25, 0, 0)}, 'body': {'r': [('y', -9)]}, 'head': {'r': [('y', 14)]},
                    'leg_FL': {'r': [('y', -30)]}, 'leg_FR': {'r': [('y', -30)]}, 'leg_HL': {'r': [('y', 30)]},
                    'leg_HR': {'r': [('y', 30)]}, 'tail': {'r': [('y', 30)]}})
    lunge = stand({'root': {'t': (0.75, 0, 0)}, 'body': {'r': [('y', 10)]}, 'head': {'r': [('y', 6)]},
                   'leg_FL': {'r': [('y', -62)]}, 'leg_FR': {'r': [('y', -50)]}, 'leg_HL': {'r': [('y', 46)]},
                   'leg_HR': {'r': [('y', 40)]}, 'tail': {'r': [('y', 36)]}}, 0.25)
    clip(ao, 'attack', 18, [(0, base), (5, crouch), (9, lunge), (12, lunge), (18, base)], loop=False)

    side = {'root': {'r': [('x', 86)], 't': (0, 0, 0.56)}, 'head': {'r': [('x', 14), ('y', 16)]}, 'tail': {'r': [('x', -16), ('y', 10)]},
            'leg_FL': {'r': [('y', -30)]}, 'leg_FR': {'r': [('y', -18)]}, 'leg_HL': {'r': [('y', 28)]}, 'leg_HR': {'r': [('y', 16)]}}
    clip(ao, 'death', 24, [(0, base), (6, {'root': {'t': (0, 0, 0.35)}, 'body': {'r': [('x', 30)]}, 'head': {'r': [('y', -20)]}}),
                           (14, side), (17, merge(side, {'root': {'t': (0, 0, 0.1)}})), (24, side)], loop=False)
    report('pet', ao, me_ob)
    return ao, me_ob


# ================================================================================================ the voidwalker

VOID_PAL = {'void': '#383d9c', 'void_hi': '#505bbc', 'void_dark': '#22234f', 'horn': '#34324c', 'claw': '#b9b2cc',
            'glow': ('#d8f0ff', {'emit': '#bfe6ff', 'emit_strength': 3.0}),
            'void_glow': ('#a99cff', {'emit': '#8c7cff', 'emit_strength': 1.2})}

# the trunk: (z, centre x, half depth, half width)
VOID_TRUNK = [
    (0.28, -0.42, 0.10, 0.10), (0.62, -0.22, 0.36, 0.38), (1.10, -0.04, 0.60, 0.66), (1.60, 0.02, 0.72, 0.84),
    (2.10, 0.08, 0.84, 1.10), (2.60, 0.16, 0.96, 1.40), (3.02, 0.20, 0.92, 1.46), (3.36, 0.14, 0.74, 1.08),
    (3.62, 0.06, 0.44, 0.60),
]


def void_ring(z, n=14, off=0.0, a0=None, a1=None):
    """Angles: 0 = front, 90 = its left."""
    cx, rx, ry = crom(VOID_TRUNK, z)
    return ring((cx, 0, z), X, Y, rx + off, ry + off, n=n, p=2.4, a0=a0, a1=a1)


def void_pt(z, a, off=0.0):
    return void_ring(z, n=2, off=off, a0=a, a1=a)[0]


def build_voidwalker():
    reset()
    bones = [
        ('root', (0, 0, 0), (0, 0, 0.5), None),
        ('body', (0, 0, 0.5), (0, 0, 2.2), 'root'),
        ('chest', (0, 0, 2.2), (0, 0, 3.6), 'body'),
    ]
    for sd, s in (('L', 1), ('R', -1)):
        bones += [('arm_' + sd, (0.2, 1.32 * s, 3.0), (0.40, 1.66 * s, 1.85), 'chest'),
                  ('fist_' + sd, (0.40, 1.66 * s, 1.85), (0.62, 1.58 * s, 0.75), 'arm_' + sd)]
    ao = make_armature('voidwalker', bones)
    k = Kit(VOID_PAL, margin=0.03)

    def smoke(co):     # one gradient over the whole body: deep at the hem, lighter on the shoulders
        h = max(0.0, min(1.0, (co.z - 0.2) / 3.2)) ** 0.8
        kk = 0.50 + 0.50 * h
        return (kk * (0.86 + 0.14 * h), kk * (0.88 + 0.12 * h), min(1.0, kk * 1.04))

    bodyw = chain(['body', (2.1, 0.45), 'chest'])
    k.loft([void_ring(r[0]) for r in VOID_TRUNK], 'void', bodyw, cap1=V((0.02, 0, 3.74)), soft=('v', 0.3), tint=smoke)
    # the hunch: a lighter slab across the shoulders and the back of the neck
    k.ball((-0.12, 0, 3.30), (0.80, 1.20, 0.50), 'void_hi', 'chest', rot=(0, -12, 0), seg=(12, 7), soft=('v', 0.3), tint=smoke)
    # smoke: wisps peeling off the tapering body, and thinner ones rising from the back
    for i in range(9):          # torn ribbons of it round the hem, curling away as they thin
        a = math.tau * i / 9 + 0.4
        ca, sa = math.cos(a), math.sin(a)
        z0 = 1.30 - 0.30 * (i % 3) / 2
        cx, rx, ry = crom(VOID_TRUNK, z0)
        b = V((cx + rx * ca * 0.9, ry * sa * 0.9, z0))
        out = V((ca, sa, 0))
        tw = V((-sa, ca, 0))          # they wind round as they fall
        L = 0.85 + 0.25 * math.sin(i * 1.9)
        pts = [b, b + out * 0.10 + tw * 0.10 + Z * -0.40 * L, b + out * 0.16 + tw * 0.26 + Z * -0.78 * L,
               b + out * 0.34 + tw * 0.40 + Z * -1.0 * L, b + out * 0.56 + tw * 0.44 + Z * (-1.0 * L + 0.14)]
        pts = [V((p.x, p.y, max(p.z, 0.08))) for p in pts]
        k.lock(pts, 0.30, 0.07, 'void', 'body', n=5, ref=out + Z * 0.3, tint=smoke)
    for i, (x, y, L) in enumerate(((-0.66, 0.5, 0.7), (-0.74, -0.25, 0.95), (-0.5, -0.9, 0.6))):     # and off its back
        b = V((x, y, 3.30 - 0.1 * abs(y)))
        k.lock([b, b + V((-0.16, 0.05, 0.34 * L)), b + V((-0.44, -0.06, 0.62 * L)), b + V((-0.78, 0.07, 0.78 * L))], 0.24, 0.07, 'void',
               'chest', n=5, ref=V((-0.5, 0, 1)), tint=0.8)

    # ---- the head: sunk between the shoulders, a heavy brow, a dark face, two cold eyes, horns swept back
    hc = V((0.74, 0, 3.34))
    k.ball(hc, (0.46, 0.44, 0.44), 'void', 'chest', seg=(10, 7), soft=('v', 0.2), tint=0.92)
    k.ball(hc + V((0.20, 0, -0.30)), (0.30, 0.30, 0.22), 'void', 'chest', seg=(8, 5), soft=('v', 0.2), tint=0.8)       # the jaw
    k.ball(hc + V((0.30, 0, 0.0)), (0.22, 0.36, 0.26), 'void_dark', 'chest', seg=(8, 5))                               # the face's hollow
    k.tube([hc + V((0.30, -0.40, 0.14)), hc + V((0.46, -0.16, 0.20)), hc + V((0.46, 0.16, 0.20)), hc + V((0.30, 0.40, 0.14))],
           [0.08, 0.11, 0.11, 0.08], 'void', 'chest', n=6, ref=Z, tint=0.95)                                           # the brow
    for s in (1, -1):
        k.ball(hc + V((0.47, 0.19 * s, 0.03)), (0.07, 0.13, 0.055), 'glow', 'chest', rot=(-16 * s, 0, 14 * s), seg=(6, 4), cull=False)
        hb = hc + V((-0.02, 0.34 * s, 0.26))
        k.tube([hb, hb + V((-0.10, 0.22 * s, 0.26)), hb + V((-0.36, 0.34 * s, 0.44)), hb + V((-0.66, 0.30 * s, 0.50))],
               [0.15, 0.125, 0.085, 0.045], 'horn', 'chest', n=6, ref=Z, cap1=hb + V((-0.92, 0.20 * s, 0.46)))

    # ---- the core: violet light in the chest behind dark ribs
    k.ball((0.74, 0, 2.52), (0.36, 0.40, 0.52), 'void_glow', 'chest', seg=(10, 6), cull=False)
    for s in (1, -1):
        for j, (z, a1) in enumerate(((2.92, 20), (2.62, 9), (2.32, 14), (2.04, 26))):
            pts = [void_pt(z + 0.10 * (1 - i / 3), s * (88 - (88 - a1) * i / 3), 0.02 + 0.05 * math.sin(i / 3 * math.pi)) for i in range(4)]
            k.lock(pts + [pts[-1] + V((0.03, -0.12 * s, -0.05))], 0.10, 0.09, 'void_dark', bodyw, n=5,
                   ref=lambda i, p: V((p.x, p.y * 0.4, 0)), taper=[0.8, 1.0, 0.9, 0.6])

    # ---- arms: heavy shoulders, forearms like clubs, long claws
    def arm(sd, s):
        A, F = 'arm_' + sd, 'fist_' + sd
        sho, elb, wri = V((0.2, 1.36 * s, 3.02)), V((0.40, 1.66 * s, 1.85)), V((0.62, 1.58 * s, 1.06))
        aw = chain([F, (1.85, 0.2), A, (3.0, 0.3), 'chest'])
        k.ball(sho, (0.56, 0.52, 0.56), 'void_hi', wmix('chest', A, 0.5), seg=(10, 7), soft=('v', 0.3), tint=smoke)
        k.tube([sho, sho.lerp(elb, 0.5), elb, elb.lerp(wri, 0.3), elb.lerp(wri, 0.62), wri, wri + V((0.08, -0.02 * s, -0.2))],
               [0.40, 0.33, 0.31, 0.46, 0.52, 0.40, 0.30], 'void', aw, n=9, ref=X, soft=('v', 0.3), tint=smoke)
        # a ridge of shards along the forearm
        for f in (0.2, 0.5, 0.8):
            b = elb.lerp(wri, f) + V((-0.38, 0.1 * s, 0))
            k.tube([b + V((0.16, 0, -0.05)), b], [0.11, 0.09], 'void_dark', F, n=4, ref=Z, cap1=b + V((-0.26, 0.05 * s, 0.14)), sharp=30)
        # the hand: a knot of dark and four claws
        hd = wri + V((0.12, -0.03 * s, -0.36))
        k.ball(hd, (0.36, 0.34, 0.27), 'void', F, seg=(8, 5), soft=('v', 0.3), tint=0.72)
        for j, dy in enumerate((-0.24, -0.02, 0.2)):
            b = hd + V((0.22, dy * s * -1, -0.08))
            k.tube([b, b + V((0.24, 0, -0.14)), b + V((0.38, 0, -0.34))], [0.085, 0.07, 0.045], 'claw', F, n=5, ref=Z,
                   cap1=b + V((0.42, 0, -0.56)))
        b = hd + V((0.0, -0.30 * s, -0.02))
        k.tube([b, b + V((0.18, -0.10 * s, -0.16))], [0.08, 0.055], 'claw', F, n=5, ref=Z, cap1=b + V((0.30, -0.08 * s, -0.40)))
    mirror(arm)
    # shards down the spine
    for z, L in ((3.05, 0.5), (2.6, 0.62), (2.1, 0.5), (1.6, 0.36)):
        b = void_pt(z, 180, -0.1)
        k.tube([b, b + V((-0.2, 0, 0.06))], [0.17, 0.12], 'void_dark', bodyw, n=4, ref=Z, cap1=b + V((-0.2 - L, 0, 0.3 * L)), sharp=30)

    def grade(co, n, m):
        if m.startswith(('glow', 'void_glow')):
            return 1.0
        return 0.88 + 0.12 * max(0.0, n.z)

    me_ob = assemble('voidwalker', k, ao, grade=grade, ao_dist=1.8, ao_strength=0.55, floor=None, soft_d=0.3)

    def idle(t):  # hovers and sways (2 s)
        return {'root': {'t': (0, 0, 0.12 * S(t))}, 'body': {'r': [('x', 3 * S(t, 0.2))]},
                'chest': {'r': [('y', 3 * S(t, 0.3)), ('x', -3 * S(t, 0.2))]},
                'arm_L': {'r': [('x', 5 + 4 * S(t, 0.4))]}, 'arm_R': {'r': [('x', -5 - 4 * S(t, 0.45))]},
                'fist_L': {'r': [('y', -6 + 4 * S(t, 0.5))]}, 'fist_R': {'r': [('y', -6 + 4 * S(t, 0.55))]}}
    clip(ao, 'idle', 60, idle)

    def walk(t):  # glides with a lumbering sway (0.9 s)
        return {'root': {'t': (0, 0, 0.1 * abs(S(t)))}, 'body': {'r': [('y', 8), ('x', 6 * S(t))]},
                'chest': {'r': [('x', -4 * S(t)), ('z', 6 * S(t))]},
                'arm_L': {'r': [('x', 6), ('y', 20 * S(t))]}, 'arm_R': {'r': [('x', -6), ('y', -20 * S(t))]},
                'fist_L': {'r': [('y', -10 - 8 * S(t))]}, 'fist_R': {'r': [('y', -10 + 8 * S(t))]}}
    clip(ao, 'walk', 27, walk)

    base = idle(0)
    wind = {'chest': {'r': [('z', 30), ('y', -10)]}, 'arm_R': {'r': [('x', -34), ('y', 44)]}, 'fist_R': {'r': [('y', -50)]},
            'arm_L': {'r': [('x', 8), ('y', -14)]}, 'fist_L': {'r': [('y', -14)]}}
    punch = {'root': {'t': (0.4, 0, 0)}, 'chest': {'r': [('z', -25), ('y', 16)]}, 'arm_R': {'r': [('x', -12), ('y', -86)]},
             'fist_R': {'r': [('y', -16)]}, 'arm_L': {'r': [('x', 10), ('y', 22)]}, 'fist_L': {'r': [('y', -10)]}}
    clip(ao, 'attack', 21, [(0, base), (7, wind), (10, punch), (13, punch), (21, base)], loop=False)

    # death: sags, then pours down into a dark puddle
    sag = {'body': {'r': [('y', 10)]}, 'chest': {'r': [('y', 25)]}, 'arm_L': {'r': [('x', 20)]}, 'arm_R': {'r': [('x', -20)]}}
    melt = {'root': {'s': (1.35, 1.35, 0.1), 't': (0, 0, -0.02)}, 'chest': {'r': [('y', 30)]},
            'arm_L': {'r': [('x', 25)]}, 'arm_R': {'r': [('x', -25)]}}
    clip(ao, 'death', 36, [(0, base), (10, sag), (30, melt), (36, melt)], loop=False)
    report('voidwalker', ao, me_ob)
    return ao, me_ob


# ================================================================================================ the imp

IMP_PAL = {'skin': '#a93a2d', 'skin_belly': '#c06a3e', 'skin_ear': '#7e2c26', 'horn': '#2c2421', 'claw': '#35282a',
           'teeth': '#d9cfb2', 'mouth': '#3a120a',
           'glow': ('#ffe07a', {'emit': '#ffd24a', 'emit_strength': 3.0}),
           'flame': ('#ffb030', {'emit': '#ff9a20', 'emit_strength': 4.0})}
IMP_HAND = V((0.46, -0.62, 1.28))     # the right palm, held up


def build_imp():
    reset()
    ao = make_armature('imp', [
        ('root', (0, 0, 0), (0, 0, 0.4), None),
        ('body', (0, 0, 0.9), (0, 0, 1.7), 'root'),
        ('head', (0.08, 0, 1.78), (0.08, 0, 2.6), 'body'),
        ('arm_L', (0.06, 0.38, 1.66), (0.1, 0.62, 1.0), 'body'),
        ('arm_R', (0.06, -0.38, 1.66), (0.1, -0.62, 1.0), 'body'),
        ('leg_L', (0, 0.24, 1.0), (0, 0.27, 0.0), 'body'),
        ('leg_R', (0, -0.24, 1.0), (0, -0.27, 0.0), 'body'),
        ('tail', (-0.26, 0, 0.98), (-0.95, 0, 0.9), 'body'),
    ])
    k = Kit(IMP_PAL, margin=0.015)
    SK = ('i', 0.1)

    def hide(co):       # leathery: mottled, darker down the spine
        m = 0.9 + 0.1 * math.sin(co.x * 13 + co.z * 9) * math.sin(co.y * 11 + co.z * 5)
        return m * (1 - 0.18 * sstep((-co.x - 0.05) / 0.25))

    # ---- the body: hunched, a hard little pot belly, ribs
    trunk = [(0.84, -0.05, 0.17, 0.19, 0.17), (1.00, -0.03, 0.26, 0.26, 0.24), (1.20, 0.03, 0.30, 0.31, 0.24), (1.42, 0.06, 0.27, 0.27, 0.25),
             (1.62, 0.07, 0.25, 0.36, 0.26), (1.76, 0.08, 0.17, 0.22, 0.19), (1.86, 0.09, 0.13, 0.14, 0.14)]
    bodyw = chain(['body', (1.80, 0.08), 'head'])
    k.loft([ring((cx, 0, z), Y, X, ry, rf, n=10, rv_dn=rb, p=2.2) for z, cx, rf, ry, rb in trunk], 'skin', bodyw, soft=SK, tint=hide)
    k.ball((0.20, 0, 1.16), (0.20, 0.23, 0.26), 'skin_belly', 'body', seg=(8, 6), soft=SK)
    for z in (1.34, 1.46, 1.58):      # ribs
        for s in (1, -1):
            pts = [V((0.06 + 0.25 * math.cos(math.radians(a)), s * 0.27 * math.sin(math.radians(a)) * (1.0 + (z - 1.3) * 0.5), z - 0.0006 * a))
                   for a in (100, 70, 40)]
            k.tube(pts, [0.03, 0.035, 0.02], 'skin', 'body', n=4, ref=Z, soft=SK, tint=1.0)
    for z, L in ((1.72, 0.13), (1.52, 0.16), (1.30, 0.14), (1.10, 0.10)):      # spines down the back
        xb = crom([(r[0], r[1] - r[4]) for r in trunk], z)[0]
        k.tube([(xb + 0.04, 0, z), (xb - 0.02, 0, z + 0.01)], [0.05, 0.04], 'horn', 'body', n=4, ref=Z, cap1=(xb - L, 0, z + 0.06))

    # ---- the head: big for the body, a jutting brow, a wide thin grin full of teeth
    hc = V((0.20, 0, 2.16))
    rows = [(-0.36, 0.14, 0.09, 0.09), (-0.30, 0.12, 0.20, 0.17), (-0.18, 0.06, 0.32, 0.27), (-0.04, 0.02, 0.37, 0.34),
            (0.10, 0.0, 0.38, 0.36), (0.22, -0.02, 0.33, 0.31), (0.30, -0.03, 0.21, 0.2)]
    k.loft([ring((hc.x + cx, 0, hc.z + z), X, Y, rx, ry, n=10, p=2.3) for z, cx, rx, ry in rows], 'skin', 'head',
           cap1=hc + V((-0.03, 0, 0.345)), soft=SK, tint=hide)

    def fx(y, z):
        cx, rx, ry = crom(rows, z)
        return hc.x + cx + rx * max(0.0, 1 - (abs(y) / ry) ** 2.3) ** (1 / 2.3)
    k.tube([(fx(0, 0.02) - 0.02, 0, hc.z + 0.03), (fx(0, -0.06) + 0.05, 0, hc.z - 0.07), (fx(0, -0.12) + 0.0, 0, hc.z - 0.13)],
           [(0.045, 0.04), (0.06, 0.045), (0.04, 0.03)], 'skin', 'head', n=5, ref=X, soft=SK)       # a snub nose
    k.tube([V((fx(0.3, 0.10) - 0.04, 0.30, hc.z + 0.07)), V((fx(0.13, 0.11) + 0.03, 0.13, hc.z + 0.115)), V((fx(0, 0.1) + 0.02, 0, hc.z + 0.085)),
            V((fx(0.13, 0.11) + 0.03, -0.13, hc.z + 0.115)), V((fx(0.3, 0.10) - 0.04, -0.30, hc.z + 0.07))],
           [0.04, 0.06, 0.05, 0.06, 0.04], 'skin', 'head', n=5, ref=Z, soft=SK, tint=0.85)        # the brow
    # the grin
    gr = [V((fx(yy, -0.2) + 0.004, yy, hc.z - 0.2 + 0.07 * (abs(yy) / 0.24) ** 2)) for yy in (-0.24, -0.14, 0.0, 0.14, 0.24)]
    k.strap(gr, X, 0.075, 0.012, 'mouth', 'head', cull=False)
    for yy in (-0.17, -0.085, 0.0, 0.085, 0.17):
        zz = hc.z - 0.2 + 0.07 * (abs(yy) / 0.24) ** 2
        k.tube([(fx(yy, -0.2) + 0.012, yy, zz + 0.03), (fx(yy, -0.2) + 0.015, yy, zz)], [(0.026, 0.02), (0.022, 0.018)], 'teeth', 'head',
               n=4, ref=X, cap1=(fx(yy, -0.2) + 0.016, yy, zz - 0.04), cull=False)
    for s in (1, -1):
        k.ball((fx(0.15 * s, 0.03) - 0.012, 0.15 * s, hc.z + 0.03), (0.035, 0.075, 0.042), 'glow', 'head', rot=(-22 * s, 0, 0), seg=(6, 4),
               cull=False)
        # bat ears: long leaves standing out and back
        eb = hc + V((-0.06, 0.30 * s, 0.06))
        ed = V((-0.38, 0.74 * s, 0.52)).normalized()
        facing = V((0.72, 0.2 * s, -0.3))
        k.tube([eb - ed * 0.04, eb + ed * 0.18, eb + ed * 0.40, eb + ed * 0.58], [(0.10, 0.05), (0.17, 0.035), (0.13, 0.025), (0.06, 0.018)],
               'skin', 'head', n=6, ref=facing, cap1=eb + ed * 0.74, soft=SK, tint=hide)
        k.tube([eb + ed * 0.14 + facing * 0.03, eb + ed * 0.42 + facing * 0.02], [(0.11, 0.02), (0.075, 0.015)], 'skin_ear', 'head', n=5,
               ref=facing, cap0=eb + ed * 0.04 + facing * 0.03, cap1=eb + ed * 0.6 + facing * 0.012)
        # horns: short, curving up and in
        hb = hc + V((0.06, 0.17 * s, 0.27))
        k.tube([hb - V((0, 0, 0.05)), hb + V((0.0, 0.05 * s, 0.13)), hb + V((-0.05, 0.05 * s, 0.26))], [0.075, 0.06, 0.04], 'horn', 'head', n=6,
               ref=X, cap1=hb + V((-0.14, 0.0, 0.42)))

    # ---- limbs: thin and knotted. One bone each, so the bends are built in.
    def limb(pts, radii, bone, m='skin', **kw):
        return k.tube(pts, radii, m, bone, n=6, ref=X, soft=SK, tint=hide, **kw)

    def side(sd, s):
        L, A = 'leg_' + sd, 'arm_' + sd
        legw = chain([L, (0.98, 0.1), 'body'])
        # crouched dog-legs: thigh forward, shin back, a long foot
        limb([(0.0, 0.22 * s, 1.02), (0.16, 0.27 * s, 0.82), (0.30, 0.30 * s, 0.62), (0.10, 0.30 * s, 0.42), (-0.10, 0.30 * s, 0.26),
              (-0.02, 0.30 * s, 0.11), (0.16, 0.31 * s, 0.07)], [0.15, 0.125, 0.095, 0.085, 0.065, 0.06, 0.07], legw)
        k.ball((0.24, 0.31 * s, 0.065), (0.15, 0.09, 0.06), 'skin', L, seg=(6, 4), soft=SK, tint=0.85)
        for dy in (-0.06, 0.0, 0.06):
            b = V((0.36, (0.31 + dy) * s, 0.06))
            k.tube([b - V((0.05, 0, 0)), b], [0.03, 0.028], 'claw', L, n=4, ref=Z, cap1=b + V((0.13, dy * s * 0.5, -0.03)))
        armw = chain(['body', (0.30, 0.08), A], axis=lambda co: abs(co.y))
        if s > 0:   # the left arm hangs, elbow out, claws loose
            pts = [(0.06, 0.34, 1.66), (0.04, 0.50, 1.44), (0.0, 0.62, 1.20), (0.10, 0.66, 0.98), (0.22, 0.64, 0.80)]
            hand, fd = V((0.27, 0.64, 0.72)), V((0.45, 0.0, -0.85)).normalized()
        else:       # the right arm is bent up, the palm open under the fire
            pts = [(0.06, -0.34, 1.66), (0.04, -0.52, 1.44), (0.02, -0.64, 1.18), (0.20, -0.64, 1.14), (0.36, -0.63, 1.20)]
            hand, fd = IMP_HAND + V((-0.02, 0, -0.03)), V((0.75, 0.0, 0.65)).normalized()
        limb(pts, [0.10, 0.085, 0.07, 0.065, 0.055], armw)
        k.ball(hand, (0.085, 0.085, 0.05), 'skin', A, rot=(0, -30 if s < 0 else 60, 0), seg=(6, 4), soft=SK, tint=0.9)
        side_ax = Y
        for j in (-1, 0, 1):
            b = hand + fd * 0.06 + side_ax * (0.055 * j)
            tip = b + fd * 0.2 + side_ax * (0.03 * j) + (Z * 0.08 if s < 0 else Z * -0.02)
            k.tube([b, b + (tip - b) * 0.55], [0.03, 0.024], 'claw', A, n=4, ref=Z, cap1=tip)
    mirror(side)

    # ---- the tail: a whip with a barb
    tp = [(-0.20, 0, 0.98), (-0.48, 0, 0.84), (-0.80, 0, 0.74), (-1.10, 0, 0.82), (-1.30, 0, 1.04), (-1.36, 0, 1.32), (-1.26, 0, 1.52)]
    k.tube(tp, [0.085, 0.065, 0.05, 0.042, 0.036, 0.03, 0.026], 'skin', chain(['tail', (-0.3, 0.08), 'body'], axis='x'), n=5, ref=Y,
           tint=hide)
    tb = V(tp[-1])
    td = V((0.5, 0, 0.87))
    k.loft([[tb + Y * 0.02 + X * 0.0, tb + V((-0.02, 0, 0)), tb - Y * 0.02, tb + V((0.02, 0, 0))],
            [tb + td * 0.1 + Y * 0.035, tb + td * 0.1 + V((-0.13, 0, 0.07)), tb + td * 0.1 - Y * 0.035, tb + td * 0.1 + V((0.13, 0, -0.07))]],
           'horn', 'tail', 'flat', tb + td * 0.36, sharp=30)

    # ---- the fire in its right hand: a core and licking tongues (material `flame`)
    fc = IMP_HAND + V((0.02, 0, 0.22))
    k.ball(fc, (0.17, 0.17, 0.19), 'flame', 'arm_R', seg=(8, 6), cull=False)
    for i in range(5):
        a = math.tau * i / 5
        o = V((math.cos(a), math.sin(a), 0))
        b = fc + o * 0.07 + Z * 0.06
        h = 0.34 + 0.12 * (i % 2)
        k.tube([b, b + o * 0.06 + Z * h * 0.45, b + o * -0.01 + Z * h * 0.8], [0.085, 0.065, 0.035], 'flame', 'arm_R', n=5, ref=o,
               cap1=b + o * 0.03 + Z * (h + 0.12), cull=False)

    def grade(co, n, m):
        if m in ('glow', 'flame'):
            return 1.0
        g = 0.9 + 0.1 * max(0.0, n.z)
        d = lerp(0.82, 1.0, sstep(co.z / 0.5))
        return (g * d, g * d, g * d * 0.97)

    me_ob = assemble('imp', k, ao, grade=grade, ao_dist=0.9, ao_strength=0.65, soft_d=0.1)
    hand = marker('hand', ao, 'arm_R', fc)

    toes = {sd: ('leg_' + sd, (0.42, 0.31 * s, 0.0)) for sd, s in (('L', 1), ('R', -1))}
    toes.update({sd + 'h': ('leg_' + sd, (-0.08, 0.30 * s, 0.03)) for sd, s in (('L', 1), ('R', -1))})

    def idle(t):  # bouncy little hop in place (1 s)
        h = abs(S(t))
        return {'root': {'t': (0, 0, 0.16 * h)}, 'head': {'r': [('z', 8 * S(t, 0.1)), ('x', 5 * S(t * 2))]},
                'tail': {'r': [('z', 22 * S(t)), ('y', 8 * S(t * 2))]},
                'arm_L': {'r': [('x', 6 + 10 * h)]}, 'arm_R': {'r': [('x', -4 - 6 * h), ('y', -6)]},
                'leg_L': {'r': [('y', -8 * h)]}, 'leg_R': {'r': [('y', -8 * h)]}}
    clip(ao, 'idle', 30, idle)

    def walk(t):  # scampers (0.4 s)
        spec = {'body': {'r': [('y', 12), ('x', 7 * S(t))]},
                'head': {'r': [('y', -10)]}, 'tail': {'r': [('z', 26 * S(t)), ('y', 14)]},
                'leg_L': {'r': [('y', -12 - 36 * S(t))]}, 'leg_R': {'r': [('y', -12 + 36 * S(t))]},
                'arm_L': {'r': [('x', 14), ('y', 30 * S(t))]}, 'arm_R': {'r': [('x', -8), ('y', -14 - 10 * S(t))]}}
        lift = -min(p.z for p in posed(ao, spec, toes).values())
        return merge(spec, {'root': {'t': (0, 0, lift + 0.06 * abs(S(t * 2)))}})
    clip(ao, 'walk', 12, walk)

    base = idle(0)
    wind = {'body': {'r': [('y', -14), ('z', 25)]}, 'head': {'r': [('y', -6), ('z', -18)]}, 'arm_R': {'r': [('x', -24), ('y', 96)]},
            'arm_L': {'r': [('x', 30), ('y', -40)]}, 'tail': {'r': [('y', 26)]}, 'leg_L': {'r': [('y', -16)]}}
    throw = {'root': {'t': (0.15, 0, 0.12)}, 'body': {'r': [('y', 20), ('z', -20)]}, 'head': {'r': [('y', -14), ('z', 14)]},
             'arm_R': {'r': [('x', -8), ('y', -62)]},
             'arm_L': {'r': [('x', 30), ('y', 34)]}, 'tail': {'r': [('y', -14)]}, 'leg_R': {'r': [('y', 20)]}}
    clip(ao, 'attack', 21, [(0, base), (9, wind), (13, throw), (16, throw), (21, base)], loop=False)

    pop = {'root': {'t': (0, 0, 0.7)}, 'body': {'r': [('y', -20)]}, 'arm_L': {'r': [('x', 70)]}, 'arm_R': {'r': [('x', -60)]},
           'leg_L': {'r': [('x', 26)]}, 'leg_R': {'r': [('x', -26)]}}
    down = {'root': {'r': [('y', -88)], 't': (0.2, 0, 0.36)}, 'head': {'r': [('z', 30), ('y', 10)]}, 'arm_L': {'r': [('x', 50)]},
            'arm_R': {'r': [('x', -50), ('y', 20)]}, 'leg_L': {'r': [('y', -26)]}, 'leg_R': {'r': [('y', 8)]}, 'tail': {'r': [('z', 40)]}}
    clip(ao, 'death', 27, [(0, base), (6, pop), (15, down), (18, merge(down, {'root': {'t': (0, 0, 0.1)}})), (27, down)],
         loop=False)
    report('imp', ao, me_ob)
    return ao, me_ob, hand
