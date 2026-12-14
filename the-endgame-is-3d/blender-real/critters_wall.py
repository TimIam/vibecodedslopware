# The Endgame is 3D, real look (docs/SPEC-REAL.md): the Evil Cow of the City Wall (Level 5) and the street rat of the
# city and the castle yard (Levels 6 and 7). The stylized-realism twins of critter_evil_cow.glb (blender/
# critters_wall.py) and critter_rat.glb (blender/critters_city.py, which also builds the townsfolk: not here).
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender-real/critters_wall.py [-- [--only evil_cow,rat] [--preview <dir>]
#                                                                    [--stage <dir>] [--no-install]]
#
# Each file is built in the stage folder, compared with its toon twin in assets/ and, if it carries the whole
# contract, copied into assets-real/. Then run `node the-endgame-is-3d/tools/manifest.mjs`.
# See assets-real/README-critters-animals.md.

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
from critters_animals_kit import *  # noqa: E402,F401,F403
import critters_animals_kit as CK  # noqa: E402


# ================================================================================================ THE EVIL COW
#
# A big, placid black-and-white dairy cow with a brass bell on a red collar (the joke is that she looks harmless).
# For the cutscene she is two halves that meet on the plane x = 0: everything in front hangs from bones under
# `front`, everything behind from bones under `rear`, and each half is closed by a glowing blue face (`cow_core`,
# emissive, its own material) that cannot be seen until the halves part. 15 long, 5.4 wide, 9.5 to the horn tips.

EVIL_PAL = {
    'fur_light': '#d4ccb8', 'fur_dark': '#2c2724', 'nose': '#b98880', 'skin_udder': '#c79a8c', 'horn': '#cfc2a0',
    'hoof': '#372c25', 'ear_in': '#8a6a60', 'nostril': '#1c1412', 'eye': '#1a130f',
    'eye_hi': ('#ffffff', {'emit': '#ffffff', 'emit_strength': 0.6}),
    'cloth_red': '#8f3226', 'gold': '#b9933f',
    'cow_core': ('#3a5aff', {'emit': '#3a5aff', 'emit_strength': 2.0}),
}
EVIL_S = 1.33            # the dairy cow, a third bigger
EVIL_OX = 0.225          # and set so the cut (x = 0) is the middle of her barrel
EVIL_HORNS = [(-0.04, 0.38, 0.00, 0.18), (0.00, 0.76, 0.10, 0.165), (0.10, 1.08, 0.30, 0.135), (0.24, 1.24, 0.62, 0.10),
              (0.36, 1.24, 0.96, 0.055), (0.42, 1.16, 1.22, 0.0)]


def build_evil_cow():
    ox = EVIL_OX
    bones = [('root', (0, 0, 0), (0, 0, 0.75), None),
             ('front', (0, 0, 3.98), (1.5, 0, 3.98), 'root'),
             ('rear', (0, 0, 3.98), (-1.5, 0, 3.98), 'root'),
             ('head', (2.75 + ox, 0, 4.60), (4.6 + ox, 0, 5.2), 'front'),
             ('tail', (-4.3 + ox, 0, 5.5), (-4.75 + ox, 0, 3.0), 'rear')]
    for n, x, z in (('FL', 2.1, 3.55), ('FR', 2.1, 3.55), ('HL', -3.0, 3.95), ('HR', -3.0, 3.95)):
        y = COW_LEG_Y * (1 if n[1] == 'L' else -1)
        bones.append(('leg_' + n, (x + ox, y, z), (x + ox, y, 0.15), 'front' if n[0] == 'F' else 'rear'))
    ao = make_armature('evil_cow', bones)
    k = Kit(EVIL_PAL)
    spot = blotch(seed=4.3, sx=0.33, sy=0.38, sz=0.42, bias=0.03)

    def patch(co):          # big black patches; white belly, white lower thighs (the stockings are their own part)
        return spot(co) - 0.45 * (1 - sstep((co.z - 2.3) / 0.9))
    W = {'trunk': ('rear', 'front'), 'neck': ['front', 'head'], 'neck_joint': (0.18, 0.22), 'head': 'head', 'tail': 'tail', 'tail_from': 'rear',
         'leg': {n: ('leg_' + n, 'front' if n[0] == 'F' else 'rear') for n in ('FL', 'FR', 'HL', 'HR')}}
    B = Bovine(k, W, ox=ox, coat='fur_light', patch=('fur_dark', patch), head='fur_dark', blaze='fur_light', forelock='fur_light',
               switch='fur_dark', sock='fur_dark', sock_z=1.9, muzzle='nose', horns=EVIL_HORNS, seam='cow_core', udder_k=1.12)
    B.build()
    # the bell: a red collar round the neck, a brass bell under the throat
    nw = B.neck_w()

    def nring(q, off):
        c, t, perp, hw, rv, dn = B.neck_at(q)
        return ring(c, Y, perp, hw + off, rv + off, n=10, rv_dn=dn + off, p=2.2)
    k.loft([nring(0.40, 0.035), nring(0.47, 0.06), nring(0.54, 0.035)], 'cloth_red', nw, None, None, closed=False, cull=False, sharp=50)
    c, t, perp, hw, rv, dn = B.neck_at(0.47)
    top = c - perp * (dn + 0.03)
    k.limb([((top.x, 0, top.z + 0.04), 0.09, 0.09), ((top.x, 0, top.z - 0.10), 0.13, 0.13), ((top.x, 0, top.z - 0.34), 0.23, 0.21),
            ((top.x, 0, top.z - 0.52), 0.30, 0.27), ((top.x, 0, top.z - 0.56), 0.33, 0.30)], 'gold', nw, n=8, cap1='flat', sharp=40)
    k.ball((top.x, 0, top.z - 0.60), 0.085, 'nostril', nw, seg=(5, 3))
    me_ob = assemble('evil_cow', k, ao, grade=bovine_grade(), ao_dist=2.6, ao_strength=0.62)
    scale_rig(ao, me_ob, EVIL_S)
    evil_clips(ao, me_ob)
    report('evil_cow', ao, me_ob)
    return ao, me_ob


def evil_clips(ao, me_ob):
    s, ox = EVIL_S, EVIL_OX
    HOOF = {}
    for n in ('FL', 'FR', 'HL', 'HR'):
        y = COW_LEG_Y * (1 if n[1] == 'L' else -1) * s
        hx = (COW_HOOF_X[n[0]] + ox) * s
        HOOF[n + 't'] = ('leg_' + n, (hx + 0.42 * s, y, 0.0))
        HOOF[n + 'h'] = ('leg_' + n, (hx - 0.26 * s, y, 0.0))

    # ---- idle (3 s loop): breathes, lowers her head and chews, swishes her tail
    def idle(u):
        g = seq(u, [(0, 0), (0.12, 0), (0.3, 1), (0.72, 1), (0.9, 0), (1, 0)])
        chew = S(u * 9) * g
        return {
            'front': {'s': 1 + 0.010 * S(u * 2), 't': (0, 0, 0.03 * S(u * 2))},
            'rear': {'s': 1 + 0.010 * S(u * 2), 't': (0, 0, 0.03 * S(u * 2))},
            'head': {'r': [('y', 30 * g + 2.5 * chew + 2 * S(u * 2)), ('z', 6 * S(u, 0.2) * (1 - g)), ('x', 3 * chew)]},
            'tail': {'r': [('x', 24 * S(u * 3, 0.1)), ('y', 4 + 3 * S(u * 3))]},
        }
    clip(ao, 'idle', 90, idle)

    # ---- walk (1.2 s loop): a slow four-beat amble. The halves only roll about X: they stay closed on x = 0
    PH = {'HL': 0.0, 'FL': 0.25, 'HR': 0.5, 'FR': 0.75}
    DUTY = 0.66

    def walk(u):
        sup = support(u, PH, DUTY)
        sway = (sup['HL'] + sup['FL']) - (sup['HR'] + sup['FR'])
        out = {
            'front': {'r': [('x', -1.2 * sway)]},
            'rear': {'r': [('x', -1.2 * sway)]},
            'head': {'r': [('y', 6 + 5 * S(u * 2, 0.02)), ('z', -2 * S(u, 0.12))]},
            'tail': {'r': [('x', 15 * S(u, 0.3)), ('y', 4)]},
        }
        out.update(gait(u, PH, DUTY, 15, -15, 0.42))
        return stand(ao, out, HOOF)
    clip(ao, 'walk', 36, walk)

    # ---- run (0.5 s loop): a heavy bounding canter (the rules never make her run; here for completeness)
    RP = {'HL': 0.0, 'HR': 0.08, 'FL': 0.45, 'FR': 0.53}

    def run(u):
        out = {
            'root': {'r': [('y', 5 * S(u, 0.13))]},
            'head': {'r': [('y', -6 - 7 * S(u, 0.3))]},
            'tail': {'r': [('y', -55 + 12 * S(u, 0.5))]},
        }
        out.update(gait(u, RP, 0.38, 30, -30, 0.7))
        return stand(ao, out, HOOF, 0.3 * max(0.0, S(u, 0.62)))
    clip(ao, 'run', 15, run)

    # ---- death (1.2 s, holds): a startled hop, then over on her side, legs out stiff
    lie = settle(ao, me_ob, {'root': {'r': [('x', 91)], 't': (0, 0, 2.3)}, 'head': {'r': [('y', 14), ('x', 8)]},
                             'tail': {'r': [('y', 20)]},
                             'leg_FL': {'r': [('y', -16), ('x', 10)]}, 'leg_FR': {'r': [('y', -16), ('x', -4)]},
                             'leg_HL': {'r': [('y', 16), ('x', 10)]}, 'leg_HR': {'r': [('y', 16), ('x', -4)]}})['root']['t'][2]

    def death(u):
        hop = seq(u, [(0, 0), (0.15, 1), (0.3, 0)])
        over = seq(u, [(0.2, 0), (0.62, 1)])
        bump = seq(u, [(0.62, 0), (0.75, 1), (1.0, 0)])
        out = {
            'root': {'r': [('x', 88 * over + 3 * bump)], 't': (0, 0, 0.9 * hop + lie * over + 0.15 * bump * (1 - bump))},
            'head': {'r': [('y', -22 * hop + 14 * over), ('x', 8 * over)]},
            'tail': {'r': [('y', -40 * hop + 20 * over)]},
        }
        for n in ('FL', 'FR', 'HL', 'HR'):
            f = 1 if n[0] == 'F' else -1
            out['leg_' + n] = {'r': [('y', -f * (14 * hop + 16 * over)), ('x', (10 if n[1] == 'L' else -4) * over)]}
        return out
    clip(ao, 'death', 36, death, loop=False)

    # ---- float (1 s loop): hanging in the air, legs dangling, head up. In place: the engine lifts her.
    def hang(u, k=1.0):
        out = {
            'root': {'r': [('y', -4 * k + 1.5 * S(u)), ('x', 2 * S(u, 0.3))]},
            'head': {'r': [('y', -18 * k + 3 * S(u, 0.2))]},
            'tail': {'r': [('y', 12 * k), ('x', 8 * S(u, 0.4))]},
        }
        for i, n in enumerate(('FL', 'FR', 'HL', 'HR')):
            f = 1 if n[0] == 'F' else -1
            out['leg_' + n] = {'r': [('y', f * 12 * k + 6 * S(u, i * 0.23)), ('x', (5 if n[1] == 'L' else -5) * k)]}
        return out
    clip(ao, 'float', 30, lambda u: hang(u))

    # ---- split (1.6 s, holds): from the float pose the two halves drift 14 px apart each way and 4.2 up, legs
    # paddling, the blue core showing. Matches the 2D cutscene's t = 2.1 .. 3.7 s.
    def split(u):
        g = ease(u)
        out = hang((u * 1.6) % 1.0)
        out = merge(out, {
            'front': {'t': (14.0 * g, 0, 4.2 * g), 'r': [('y', -10 * g), ('x', 6 * g)]},
            'rear': {'t': (-14.0 * g, 0, 4.2 * g), 'r': [('y', 10 * g), ('x', -6 * g)]},
            'head': {'r': [('y', -10 * g)]},
        })
        for i, n in enumerate(('FL', 'FR', 'HL', 'HR')):
            out = merge(out, {'leg_' + n: {'r': [('y', 14 * g * S(u * 4, i * 0.25))]}})
        return out
    clip(ao, 'split', 48, split, loop=False)


# ================================================================================================ THE RAT
#
# A plump street rat: a hunched back, a long whiskered snout, round bare ears, beady eyes, pink paws and a long bare
# tail. Its coat is the material `fur`, which the city and the castle recolour black or brown (they repaint that
# role's vertices). 3.4 long and 1.45 high, with the tail 5.9 (the toon: the same). In the castle yard it is drawn
# rigid from its rest pose, so the rest pose is the rat standing.

RAT_PAL = {'fur': '#5e4a3a', 'skin': '#b58a84', 'skin_ear': '#a87a76', 'hair_whisker': '#a89f90', 'tooth': '#d8d0b8', 'eye': '#120e0c'}
RAT_TRUNK = [
    (-1.58, 0.82, 0.34, 0.18, 0.00),
    (-1.32, 1.12, 0.18, 0.52, 0.00),
    (-0.80, 1.38, 0.10, 0.72, 0.10),     # the haunches
    (-0.20, 1.40, 0.12, 0.70, 0.18),     # the hump of the back
    (0.35, 1.20, 0.16, 0.57, 0.22),      # the shoulders
    (0.75, 1.02, 0.24, 0.42, 0.20),
]
RAT_HEAD_A = (0.74, 0, 0.72)
RAT_HEAD_T = (0.975, 0, -0.22)
RAT_HEAD = [(-0.16, 0.36, 0.30, 0.32), (0.10, 0.43, 0.35, 0.35), (0.44, 0.37, 0.28, 0.29), (0.80, 0.23, 0.17, 0.19), (1.08, 0.12, 0.09, 0.11)]


def build_rat():
    bones = [('root', (0, 0, 0), (0, 0, 0.4), None),
             ('body', (-0.2, 0, 0.4), (-0.2, 0, 1.2), 'root'),
             ('head', (0.6, 0, 0.7), (0.6, 0, 1.3), 'body'),
             ('tail1', (-1.5, 0, 0.5), (-1.5, 0, 1.0), 'body'),
             ('tail2', (-2.7, 0, 0.3), (-2.7, 0, 0.8), 'tail1'),
             ('legs_F', (0.55, 0, 0.3), (0.55, 0, 0.7), 'root'),
             ('legs_B', (-0.9, 0, 0.3), (-0.9, 0, 0.7), 'root')]
    ao = make_armature('rat', bones)
    k = Kit(RAT_PAL, margin=0.012)
    T = Trunk(RAT_TRUNK, p=2.1, mid=0.42, n=10)
    Hd = Snout(RAT_HEAD_A, RAT_HEAD_T, RAT_HEAD, p=2.1, n=8)

    def coat(co):           # a darker stripe down the spine, a paler belly
        up = sstep((co.z - 0.95) / 0.4) * (1 - sstep((abs(co.y) - 0.2) / 0.35))
        return (1 - 0.18 * up) * (1 + 0.16 * (1 - sstep((co.z - 0.2) / 0.35)))
    k.loft(T.rings(), 'fur', 'body', soft=('b', 0.12), tint=coat)
    headw = chain(['body', (0.62, 0.16), 'head'], axis='x')
    k.loft(Hd.rings((-0.16, 0.10, 0.44, 0.80, 1.08)), 'fur', headw, soft=('b', 0.12), tint=coat, cap1=Hd.A + Hd.T * 1.14)
    k.ball(Hd.A + Hd.T * 1.15 + Hd.U * 0.01, (0.085, 0.085, 0.075), 'skin', 'head', seg=(6, 4))          # the nose
    for s in (1, -1):
        ep = Hd.side(0.46, 50, s, -0.012)
        k.ball(ep, (0.07, 0.055, 0.07), 'eye', 'head', seg=(6, 4), cull=False)
        # ears: thin round cups
        eb = Hd.A + Hd.T * 0.02 + Hd.U * 0.26 + Y * (0.30 * s)
        ed = V((-0.18, 0.50 * s, 1.0)).normalized()
        fc = V((0.85, 0.5 * s, 0.1)).normalized()
        k.tube([eb - ed * 0.04, eb + ed * 0.16, eb + ed * 0.34], [(0.13, 0.05), (0.25, 0.035), (0.20, 0.025)], 'skin_ear', 'head', n=7, ref=fc,
               cap1=eb + ed * 0.44)
        # whiskers
        wb = Hd.side(0.94, 100, s, 0.0)
        for dz, dx in ((0.10, 0.10), (-0.02, 0.0), (-0.12, 0.12)):
            k.lock([wb, wb + V((0.05 + dx, 0.22 * s, dz * 1.2)), wb + V((0.02 + dx, 0.44 * s, dz * 2.4))], 0.011, 0.008, 'hair_whisker', 'head', n=3,
                   ref=Z, cull=False)
        # forelegs: short furred arms and pink hands, under the shoulders
        k.limb([((0.52, 0.40 * s, 0.52), 0.20, 0.17), ((0.56, 0.42 * s, 0.26), 0.13, 0.11), ((0.58, 0.42 * s, 0.10), 0.10, 0.09)], 'fur',
               chain(['legs_F', (0.36, 0.14), 'body']), n=6, soft=('b', 0.12), tint=coat)
        k.ball((0.68, 0.43 * s, 0.065), (0.20, 0.10, 0.065), 'skin', 'legs_F', seg=(6, 3))
        for dy in (-0.07, 0.0, 0.07):
            k.lock([(0.80, (0.43 + dy) * s, 0.06), (0.92, (0.43 + dy * 1.5) * s, 0.05), (1.00, (0.43 + dy * 1.8) * s, 0.03)], 0.028, 0.022, 'skin',
                   'legs_F', n=3, ref=Z)
        # hind legs: a round haunch against the body, a long pink foot
        k.ball((-0.86, 0.56 * s, 0.50), (0.48, 0.26, 0.46), 'fur', chain(['legs_B', (0.30, 0.16), 'body']), rot=(0, -12, 0), seg=(7, 5),
               soft=('b', 0.12), tint=coat)
        k.ball((-0.72, 0.60 * s, 0.07), (0.36, 0.11, 0.07), 'skin', 'legs_B', seg=(6, 3))
        for dy in (-0.08, 0.0, 0.08):
            k.lock([(-0.44, (0.60 + dy) * s, 0.06), (-0.30, (0.60 + dy * 1.5) * s, 0.05), (-0.20, (0.60 + dy * 1.8) * s, 0.03)], 0.03, 0.024, 'skin',
                   'legs_B', n=3, ref=Z)
    # the incisors
    k.box(Hd.A + Hd.T * 1.02 - Hd.U * 0.115, (0.025, 0.04, 0.05), 'tooth', 'head', rot=(0, 13, 0))
    # the tail: long, bare, ringed, lying in a lazy S
    pts, rad = [], []
    for i in range(9):
        u = i / 8
        pts.append(V((-1.44 - 2.56 * u, 0.20 * math.sin(u * 5.2) * u ** 0.6, 0.52 - 0.40 * sstep(u / 0.4) + 0.10 * u * u)))
        rad.append(0.15 - 0.125 * u ** 0.8)
    tailw = chain(['tail2', (-2.7, 0.3), 'tail1', (-1.5, 0.14), 'body'], axis='x')
    k.tube(pts, rad, 'skin', tailw, n=5, ref=Z, cap1=pts[-1] + V((-0.08, 0, 0)),
           tint=lambda co: 0.86 + 0.14 * (0.5 + 0.5 * math.sin(co.x * 16.0)))
    def grade(co, n, m):
        g = 0.92 + 0.08 * max(0.0, n.z)
        d = lerp(0.84, 1.0, sstep(co.z / 0.4))
        return (g * d, g * d * 0.99, g * d * 0.96)
    me_ob = assemble('rat', k, ao, grade=grade, ao_dist=0.7, ao_strength=0.55, soft_d=0.12)
    rat_clips(ao)
    report('rat', ao, me_ob)
    return ao, me_ob


def rat_clips(ao):
    def idle(t):       # sits, sniffs, the tail curls
        sn = max(0.0, S(t * 3)) * (1 if t < 0.5 else 0.2)
        return {'body': {'r': [('y', -6 - 4 * sn)], 's': 1 + 0.02 * S(t * 2)}, 'head': {'r': [('y', -14 * sn), ('z', 16 * S(t))]},
                'tail1': {'r': [('z', 16 * S(t))]}, 'tail2': {'r': [('z', 24 * S(t, 0.15))]}}

    def walk(t):       # a quick creep: the paws go in pairs, the back flexes, the tail follows the turn of the hips
        return {'root': {'t': (0, 0, 0.04 * abs(S(t)))}, 'body': {'r': [('z', 5 * S(t)), ('y', 2 * S(t * 2))]}, 'head': {'r': [('z', -6 * S(t)), ('y', 3 * S(t * 2, 0.2))]},
                'legs_F': {'t': (0.25 * S(t), 0, 0.07 * max(0, C(t)))}, 'legs_B': {'t': (-0.25 * S(t), 0, 0.07 * max(0, -C(t)))},
                'tail1': {'r': [('z', 12 * S(t, 0.2))]}, 'tail2': {'r': [('z', 18 * S(t, 0.35))]}}

    def run(t):        # scurry: the body stretches and bunches, the tail streams out
        st = 1 + 0.16 * S(t)
        return {'root': {'t': (0, 0, 0.14 * max(0, S(t)))}, 'body': {'s': (st, 1 / st ** 0.5, 1 / st ** 0.5), 'r': [('y', 6 * S(t, 0.2))]},
                'head': {'r': [('y', 6 - 6 * S(t))], 't': (0.12 * S(t), 0, 0)},
                'legs_F': {'t': (0.5 * S(t), 0, 0.1)}, 'legs_B': {'t': (-0.5 * S(t), 0, 0.1)},
                'tail1': {'r': [('y', -12 + 6 * S(t)), ('z', 6 * S(t * 2))]}, 'tail2': {'r': [('y', -8 * S(t, 0.2)), ('z', 10 * S(t * 2, 0.2))]}}

    def death(t):      # flips onto its back, feet up
        f = seq(t, [(0, 0), (0.6, 190), (0.8, 172), (1, 180)])
        return {'root': {'r': [('x', f)], 't': (0, 0, seq(t, [(0, 0), (0.35, 1.3), (0.7, 1.42), (1, 1.42)]))},
                'head': {'r': [('z', seq(t, [(0, 0), (1, -20)]))]},
                'legs_F': {'t': (0, 0, -seq(t, [(0, 0), (1, 0.25)]))}, 'legs_B': {'t': (0, 0, -seq(t, [(0, 0), (1, 0.25)]))},
                'tail1': {'r': [('z', seq(t, [(0, 0), (1, 30)]))]}, 'tail2': {'r': [('z', seq(t, [(0, 0), (1, 40)]))]}}
    clip(ao, 'idle', 60, idle)
    clip(ao, 'walk', 12, walk)
    clip(ao, 'run', 8, run)
    clip(ao, 'death', 14, death, loop=False)


# ================================================================================================ run

BUILDERS = {'evil_cow': build_evil_cow, 'rat': build_rat}
FILES = {'evil_cow': 'critter_evil_cow.glb', 'rat': 'critter_rat.glb'}
SHOTS = {
    'evil_cow': dict(target=(0.5, 0, 4.6), dist=36, clips=[('idle', [0, 40]), ('walk', [0, 9, 18, 27]), ('run', [0, 5, 10]),
                                                           ('death', [6, 20, 36]), ('float', [0, 15]), ('split', [12, 24, 48])],
                     close=[((6.6, 0, 7.0), 14, 55, 8), ((6.6, 0, 7.0), 14, 8, 6), ((-1.0, 0, 4.8), 23, 110, 12)]),
    'rat': dict(target=(-0.6, 0, 0.6), dist=11, clips=[('idle', [0, 8]), ('walk', [0, 3, 6, 9]), ('run', [0, 2, 4, 6]), ('death', [5, 9, 14])],
                close=[((1.0, 0, 0.7), 4.5, 55, 12), ((1.0, 0, 0.7), 4.5, 8, 8), ((-0.4, 0, 0.6), 7, 115, 20)]),
}


def run():
    out = arg('--preview')
    only = (arg('--only') or ','.join(BUILDERS)).split(',')
    if out:
        out = os.path.abspath(out)
        os.makedirs(out, exist_ok=True)
    for kind, fn in BUILDERS.items():
        if kind not in only:
            continue
        reset()
        CLIPS.clear()
        r = fn()
        finish(FILES[kind], list(r))
        if out:
            preview(out, kind, r[0], r[1], **SHOTS[kind])
    print('[critters] done', [(d[0], d[1], 'ok' if not d[2] else 'MISMATCH') for d in CK.DONE])


if __name__ == '__main__':
    run()
