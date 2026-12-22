# The Endgame is 3D, real look (docs/SPEC-REAL.md): Level 3's livestock, the stylized-realism twins of
# blender/critters_farms.py: the same files, armatures, bone names, clip names and lengths, origins, facing and sizes.
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender-real/critters_farms.py [-- [--only cow,pig,chicken] [--preview <dir>]
#                                                                     [--stage <dir>] [--no-install]]
#
# Builds critter_cow.glb, critter_pig.glb, critter_chicken.glb in the stage folder (default: the system temp folder),
# compares each with its toon twin in assets/ and, if it carries the whole contract, copies it into assets-real/.
# Then run `node the-endgame-is-3d/tools/manifest.mjs`. See assets-real/README-critters-animals.md.
#
# static_poses(coll) gives the rigid meshes the farms' scenery file holds (corpse_cow, corpse_pig, corpse_chicken,
# chicken_rigid), as blender/critters_farms.py does for blender/env_farms.py: the same names, origins and sizes.

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
from critters_animals_kit import *  # noqa: E402,F401,F403
import critters_animals_kit as CK  # noqa: E402


# ------------------------------------------------------------------------------------------------ clips of a grazer

def grazer_clips(ao, me_ob, HOOF, P):
    """idle / graze / walk / run / death for a four-legged grazer with body, neck, head, tail and four one-bone legs
    (the cow and the pig). P: what differs between them. Returns the pose the death clip ends on."""
    k = P['k']

    def idle(t):
        nod = seq(t, [(0, 0), (0.55, 0), (0.62, 1), (0.72, 0), (1, 0)])
        return {'body': {'t': (0, 0.05 * k * S(t), 0.035 * k * S(t * 2)), 'r': [('x', 0.8 * S(t)), ('y', 0.5 * S(t * 2))]},
                'neck': {'r': [('y', 3 * S(t, 0.1)), ('z', 7 * S(t, 0.3))]},
                'head': {'r': [('z', 7 * S(t, 0.35)), ('x', 5 * nod), ('y', 2 * S(t * 2, 0.2))]},
                'tail': {'r': P['tail'](t)}}
    clip(ao, 'idle', 90, idle)

    # graze: the forehand lowered between scissored forelegs, the neck sloping down, the lips working at the grass
    G = P['graze']

    def graze(t):
        chew = S(t * 6)
        tug = seq(t % 0.5 * 2, [(0, 0), (0.55, 0), (0.7, 1), (0.85, 0), (1, 0)])
        return {'body': {'r': [('y', G['body']), ('x', 0.6 * S(t))]},
                'neck': {'r': [('y', G['neck'] + 2.5 * S(t) - G['tug'] * tug), ('z', 5 * S(t, 0.2))]},
                'head': {'r': [('y', G['head'] + 3.5 * chew + 1.8 * G['tug'] * tug), ('z', 4 * S(t, 0.3))]},
                'leg_FL': {'r': [('y', G['FL'])]}, 'leg_FR': {'r': [('y', G['FR'])]},
                'leg_HL': {'r': [('y', -G['body'])]}, 'leg_HR': {'r': [('y', -G['body'])]},
                'tail': {'r': P['tail'](t + 0.2)}}
    g0 = stand(ao, graze(0), HOOF)['root']['t'][2]
    clip(ao, 'graze', 90, lambda t: merge(graze(t), {'root': {'t': (0, 0, g0)}}))

    # walk: a four-beat walk, each hoof planted for two thirds of the stride; the back rises over the leg that
    # carries it, the weight rolls from side to side, the head nods down as each forefoot takes the load
    PH = {'HL': 0.0, 'FL': 0.25, 'HR': 0.5, 'FR': 0.75}
    wa, wl, duty = P['walk']

    def walk(t):
        sup = support(t, PH, duty)
        sway = (sup['HL'] + sup['FL']) - (sup['HR'] + sup['FR'])          # + = the weight is on the left legs
        fore = sup['FL'] + sup['FR']
        hind = sup['HL'] + sup['HR']
        out = {'body': {'r': [('x', -1.6 * sway), ('y', 1.4 * (fore - hind)), ('z', 2.2 * S(t, 0.12))], 't': (0, 0.10 * k * sway, 0)},
               'neck': {'r': [('y', P['carry'] + 6 * S(t * 2, 0.02)), ('z', -2.0 * S(t, 0.12))]},
               'head': {'r': [('y', -3 - 4 * S(t * 2, 0.10))]},
               'tail': {'r': P['tail'](t * 0.5 + 0.2)}}
        out.update(gait(t, PH, duty, wa, -wa, wl))
        return stand(ao, out, HOOF)
    clip(ao, 'walk', P['walk_frames'], walk)

    # run: a heavy gallop: both hind legs, then both fore; the back rocks, the tail goes up
    RP = {'HL': 0.0, 'HR': 0.10, 'FL': 0.46, 'FR': 0.56}
    ra, rl, rduty = P['run']

    def run(t):
        out = {'body': {'r': [('y', 6.5 * S(t, 0.13))]},
               'neck': {'r': [('y', -6 - 6 * S(t, 0.2))]}, 'head': {'r': [('y', -8 + 6 * S(t, 0.3))]},
               'tail': {'r': P['tail_run'](t)}}
        out.update(gait(t, RP, rduty, ra, -ra, rl))
        return stand(ao, out, HOOF, k * (0.22 * max(0.0, S(t, 0.62)) + 0.1 * max(0.0, S(t, 0.12))))
    clip(ao, 'run', P['run_frames'], run)

    # death: staggers, goes over on its side, one bounce, lies with its legs out stiff
    base = idle(0)
    roll, cz, hw = P['roll'], P['cz'], P['hw']
    rad = math.radians(roll)
    side = {'root': {'r': [('x', roll)], 't': (0, cz * math.sin(rad), -cz * math.cos(rad) + hw * 0.95)},
            'neck': {'r': [('x', -14), ('y', 16)]}, 'head': {'r': [('x', -10), ('y', -14)]},
            'tail': {'r': [('y', 38), ('x', 10)]},
            'leg_FL': {'r': [('y', -20), ('x', -6)]}, 'leg_FR': {'r': [('y', -6), ('x', 13)]},
            'leg_HL': {'r': [('y', 22), ('x', -6)]}, 'leg_HR': {'r': [('y', 8), ('x', 13)]}}
    side = settle(ao, me_ob, side)
    ty = side['root']['t'][1]
    stagger = stand(ao, {'root': {'r': [('x', roll * 0.2)], 't': (0, ty * 0.12, 0)},
                         'neck': {'r': [('y', -22)]}, 'head': {'r': [('y', -14)]},
                         'leg_FL': {'r': [('y', -26)]}, 'leg_FR': {'r': [('y', 18)]}, 'leg_HL': {'r': [('y', 18)]}, 'leg_HR': {'r': [('y', -18)]},
                         'tail': {'r': [('y', -60)]}}, HOOF, 0.1 * k)
    bounce = merge(side, {'root': {'t': (0, 0, 0.28 * k)}, 'leg_FL': {'r': [('y', -10)]}, 'leg_HL': {'r': [('y', 10)]}})
    clip(ao, 'death', 26, [(0, base), (5, stagger), (13, side), (17, bounce), (21, side), (26, side)], loop=False)
    return side


# ================================================================================================ COW
#
# A dairy cow of no particular breed: deep barrel, square bony quarters, a long face with a wide wet nose, short
# horns curving up, soft ears held out sideways, a full udder, a long tail with a dark switch. Brown with cream
# patches; the engine recolours `fur`, `fur_spot`, `fur_head`, `fur_dark` for the white one with dark patches.
# 11.2 long, 4.1 wide, 5.8 at the withers, 7.1 to the horn tips (the toon: 11.4 x 4.5 x 7.4).

COW_PAL = {
    'fur': '#8c5a36', 'fur_spot': '#d6cab0', 'fur_head': '#8c5a36', 'fur_dark': '#3a281d', 'muzzle': '#b58a7e',
    'skin_udder': '#c79a8c', 'horn': '#cdbf9c', 'hoof': '#3e332b', 'ear_in': '#a98272', 'nostril': '#2a1c18',
    'eye': '#1a130f', 'eye_hi': ('#ffffff', {'emit': '#ffffff', 'emit_strength': 0.6}),
}
COW_HORNS = [(-0.04, 0.36, 0.00, 0.175), (0.00, 0.72, 0.06, 0.16), (0.12, 1.02, 0.22, 0.13), (0.32, 1.18, 0.48, 0.095), (0.50, 1.21, 0.74, 0.055), (0.62, 1.17, 0.94, 0.0)]


def cow_hooves():
    pts = {}
    for n in ('FL', 'FR', 'HL', 'HR'):
        y = COW_LEG_Y * (1 if n[1] == 'L' else -1)
        hx = COW_HOOF_X[n[0]]
        pts[n + 't'] = ('leg_' + n, (hx + 0.42, y, 0.0))
        pts[n + 'h'] = ('leg_' + n, (hx - 0.26, y, 0.0))
    return pts


def build_cow():
    bones = [('root', (0, 0, 0), (0, 0, 0.6), None),
             ('body', (-1.6, 0, 4.0), (1.4, 0, 4.0), 'root'),
             ('neck', (2.3, 0, 4.3), (4.0, 0, 5.5), 'body'),
             ('head', (4.05, 0, 5.62), (5.6, 0, 4.3), 'neck'),
             ('tail', (-4.3, 0, 5.5), (-4.75, 0, 3.0), 'body')]
    for n, x, z in (('FL', 2.1, 3.55), ('FR', 2.1, 3.55), ('HL', -3.0, 3.95), ('HR', -3.0, 3.95)):
        y = COW_LEG_Y * (1 if n[1] == 'L' else -1)
        bones.append(('leg_' + n, (x, y, z), (x, y, 0.05), 'body'))
    ao = make_armature('cow', bones)
    k = Kit(COW_PAL)
    spot = blotch(seed=1.7, sx=0.36, sy=0.40, sz=0.46, bias=-0.07)

    def patch(co):          # cream patches on the body; the lower legs keep the coat
        return spot(co) - 0.5 * (1 - sstep((co.z - 1.2) / 1.2))
    W = {'trunk': 'body', 'neck': ['body', 'neck', 'head'], 'head': 'head', 'tail': 'tail', 'tail_from': 'body',
         'leg': {n: ('leg_' + n, 'body') for n in ('FL', 'FR', 'HL', 'HR')}}
    Bovine(k, W, patch=('fur_spot', patch), horns=COW_HORNS).build()
    me_ob = assemble('cow', k, ao, grade=bovine_grade(sock_dark=0.18), ao_dist=2.6, ao_strength=0.62)
    P = dict(k=1.0, walk_frames=24, run_frames=12, walk=(17, 0.34, 0.64), run=(33, 0.55, 0.36), carry=7,
             graze=dict(body=3.2, neck=60, head=-20, FL=-25, FR=17, tug=5), roll=96, cz=3.9, hw=1.95,
             tail=lambda t: [('x', 17 * S(t * 2)), ('y', 3 + 2 * S(t))],
             tail_run=lambda t: [('y', -58 + 12 * S(t * 2)), ('x', 8 * S(t))])
    final = grazer_clips(ao, me_ob, cow_hooves(), P)
    report('cow', ao, me_ob)
    return ao, me_ob, final


# ================================================================================================ PIG
#
# A farmyard sow: a long low barrel on short legs, heavy hams and jowls, a long snout with a flat wet disc, big
# ears that flop forward over small eyes, a curled tail, split trotters; pink skin, muddy to the belly, 7.4 long, 3.3 wide, 3.8 tall (the toon: 7.6 x 3.3 x 3.9).

PIG_PAL = {
    'skin': '#cf9a8e', 'snout': '#bf8480', 'skin_ear': '#b97f78', 'hoof': '#4a3a30',
    'nostril': '#3a2420', 'eye': '#1a130f', 'eye_hi': ('#ffffff', {'emit': '#ffffff', 'emit_strength': 0.6}),
}
PIG_TRUNK = [
    (-3.12, 2.95, 2.30, 0.28, 0.00),
    (-2.88, 3.32, 1.60, 0.92, 0.05),
    (-2.30, 3.58, 1.16, 1.40, 0.10),     # the hams
    (-1.50, 3.68, 1.00, 1.56, 0.14),
    (-0.60, 3.70, 0.92, 1.62, 0.18),     # the belly
    (0.30, 3.64, 0.98, 1.56, 0.22),
    (1.10, 3.50, 1.10, 1.42, 0.26),      # the shoulders
    (1.70, 3.30, 1.26, 1.22, 0.22),
    (2.15, 3.08, 1.42, 1.02, 0.15),      # what neck a pig has
]
PIG_HEAD_A = (2.22, 0, 2.52)
PIG_HEAD_T = (0.955, 0, -0.30)
PIG_HEAD = [
    (-0.34, 0.80, 0.62, 0.90),
    (0.00, 0.94, 0.70, 0.98),            # the skull and the jowls
    (0.42, 0.80, 0.58, 0.86),
    (0.82, 0.50, 0.42, 0.60),            # the snout
    (1.22, 0.39, 0.35, 0.42),
    (1.56, 0.40, 0.36, 0.40),
    (1.66, 0.38, 0.34, 0.38),            # the disc
]
PIG_FORE = [(2.25, 1.28, 0.66, 0.60, 0.30), (1.72, 1.38, 0.84, 0.60, 0.40), (1.26, 1.36, 0.86, 0.41, 0.33), (0.92, 1.38, 0.84, 0.31, 0.275),
            (0.58, 1.36, 0.82, 0.25, 0.23), (0.34, 1.40, 0.82, 0.27, 0.25)]
PIG_HIND = [(2.45, -1.78, 0.72, 0.86, 0.34), (1.92, -1.72, 0.94, 0.96, 0.50), (1.42, -1.62, 0.92, 0.66, 0.42), (1.06, -1.82, 0.86, 0.40, 0.31),
            (0.82, -1.86, 0.84, 0.29, 0.25), (0.56, -1.76, 0.83, 0.25, 0.23), (0.34, -1.70, 0.83, 0.27, 0.25)]
PIG_HOOF_X = {'F': 1.44, 'H': -1.64}
PIG_LEG_Y = 0.82


def build_pig():
    bones = [('root', (0, 0, 0), (0, 0, 0.5), None),
             ('body', (-1.2, 0, 2.2), (0.9, 0, 2.2), 'root'),
             ('neck', (1.3, 0, 2.3), (1.9, 0, 2.35), 'body'),
             ('head', (1.9, 0, 2.35), (3.2, 0, 2.0), 'neck'),
             ('tail', (-2.95, 0, 2.75), (-3.5, 0, 3.3), 'body')]
    for n, x in (('FL', 1.38), ('FR', 1.38), ('HL', -1.72), ('HR', -1.72)):
        y = PIG_LEG_Y * (1 if n[1] == 'L' else -1)
        bones.append(('leg_' + n, (x, y, 1.45), (x, y, 0.05), 'body'))
    ao = make_armature('pig', bones)
    k = Kit(PIG_PAL, margin=0.02)
    T = Trunk(PIG_TRUNK, p=2.3, mid=0.48, n=14)
    Hd = Snout(PIG_HEAD_A, PIG_HEAD_T, PIG_HEAD, p=2.3, n=10)

    def hide(co):           # the skin a little blotched, as a pig's is
        return 1.0 + 0.05 * math.sin(co.x * 2.9 + co.z * 2.1) * math.sin(co.y * 3.3 + co.x * 1.3)
    k.loft(T.rings(), 'skin', 'body', soft='b', tint=hide)
    # the jowls and the roll of fat behind the ears
    headw = chain(['body', (1.45, 0.30), 'neck', (2.0, 0.22), 'head'], axis='x')
    k.loft(Hd.rings((-0.34, 0.0, 0.42, 0.82, 1.22)), 'skin', headw, cap1=None, soft='b', tint=hide, closed=False)
    k.loft(Hd.rings((1.22, 1.56, 1.66)), 'snout', 'head', cap0=None, cap1='flat', soft='b', closed=False, sharp=58)
    for s in (1, -1):
        k.ball(Hd.side(0.30, 122, s, -0.22), (0.50, 0.26, 0.46), 'skin', headw, rot=(0, 17, 0), seg=(6, 4), soft='b', tint=0.97)
        ep = Hd.side(0.52, 46, s, -0.03)
        k.ball(ep, (0.075, 0.06, 0.075), 'eye', 'head', seg=(6, 4), cull=False)
        k.ball(ep + Hd.U * 0.075 - Hd.T * 0.01, (0.14, 0.075, 0.06), 'skin', 'head', rot=(0, 17, 0), seg=(5, 3), soft=('b', 0.12))
        k.ball(ep, (0.075, 0.06, 0.075), 'eye_hi', 'head', on=((0.35, 0.8 * s, 0.42), 14), cull=False)
        # nostrils on the disc, the line of the mouth
        k.ball(Hd.A + Hd.T * 1.665 + Hd.U * 0.03 + Y * (0.13 * s), (0.03, 0.055, 0.085), 'nostril', 'head', seg=(5, 3), cull=False)
        lp = [Hd.side(sv, a, s, 0.006) for sv, a in ((0.72, 132), (1.05, 136), (1.38, 142), (1.60, 152))]
        k.strap(lp, Y * s, 0.035, 0.012, 'nostril', 'head', cull=False)
        # ears: broad leaves that fold forward over the eyes
        eb = Hd.A + Hd.T * 0.02 + Hd.U * 0.56 + Y * (0.52 * s)
        pts = [eb - V((0.06, 0, 0.12)), eb + V((0.18, 0.10 * s, 0.26)), eb + V((0.56, 0.20 * s, 0.26)), eb + V((0.88, 0.26 * s, 0.04))]
        fc = V((0.25, 0.2 * s, 1.0)).normalized()
        k.tube(pts, [(0.20, 0.09), (0.36, 0.06), (0.34, 0.045), (0.18, 0.03)], 'skin', 'head', n=7, ref=fc, cap1=pts[-1] + V((0.2, 0.03 * s, -0.12)),
               soft=('b', 0.12), tint=0.96)
        k.tube([pts[1] - fc * 0.05 + X * 0.06, pts[2] - fc * 0.04, pts[3] - fc * 0.03], [(0.26, 0.02), (0.27, 0.02), (0.13, 0.015)], 'skin_ear', 'head', n=5,
               ref=-fc, cap0=pts[1] - fc * 0.04 - X * 0.1, cap1=pts[3] - fc * 0.02 + V((0.14, 0, -0.08)))
    # legs and trotters
    for n in ('FL', 'FR', 'HL', 'HR'):
        s = 1 if n[1] == 'L' else -1
        rows = PIG_FORE if n[0] == 'F' else PIG_HIND
        w = chain(['leg_' + n, (1.5, 0.3), 'body'])
        k.limb([((x, y * s, z), rx, ry) for z, x, y, rx, ry in rows], 'skin', w, n=8, soft='b', tint=hide)
        hx = PIG_HOOF_X[n[0]]
        cloven(k, (hx, PIG_LEG_Y * s, 0), 'hoof', 'leg_' + n, L=0.36, wd=0.19, h=0.35, gap=0.035)
    # the tail: one and a half turns of a corkscrew
    pts, rad = [], []
    for i in range(9):
        u = i / 8
        a = u * math.tau * 1.4
        pts.append(V((-3.02 - 0.50 * u + 0.05 * math.sin(a), 0.21 * math.sin(a) * min(1, u * 4), 2.78 + 0.30 * u + 0.21 * (1 - math.cos(a)) * min(1, u * 4))))
        rad.append(0.13 - 0.085 * u)
    k.tube(pts, rad, 'skin', chain(['tail', (-2.98, 0.1), 'body'], axis='x'), n=5, ref=X, cap1=pts[-1] + V((-0.06, 0, 0.05)))
    def grade(co, n, m):
        g = 1.0
        if m in ('skin', 'snout', 'skin_ear'):
            g *= 0.93 + 0.09 * max(0.0, n.z)
            mud = (1 - sstep((co.z - 0.5) / 1.5)) * (0.75 + 0.25 * math.sin(co.x * 3.7 + co.y * 5.1))     # mud to the belly
            c = (lerp(1.0, 0.56, mud), lerp(1.0, 0.47, mud), lerp(1.0, 0.40, mud))
            return (g * c[0], g * c[1], g * c[2])
        if m == 'hoof':
            return 0.85
        return g
    me_ob = assemble('pig', k, ao, grade=grade, ao_dist=0.9, ao_strength=0.55, soft_d=0.22)
    HOOF = {}
    for n in ('FL', 'FR', 'HL', 'HR'):
        y = PIG_LEG_Y * (1 if n[1] == 'L' else -1)
        HOOF[n + 't'] = ('leg_' + n, (PIG_HOOF_X[n[0]] + 0.34, y, 0.0))
        HOOF[n + 'h'] = ('leg_' + n, (PIG_HOOF_X[n[0]] - 0.2, y, 0.0))
    P = dict(k=0.55, walk_frames=16, run_frames=10, walk=(21, 0.16, 0.60), run=(36, 0.26, 0.36), carry=3,
             graze=dict(body=3.5, neck=14, head=14, FL=-17, FR=13, tug=4), roll=100, cz=2.3, hw=1.6,
             tail=lambda t: [('x', 10 * S(t * 4)), ('z', 14 * S(t * 2))],
             tail_run=lambda t: [('y', -20 + 10 * S(t * 2)), ('z', 12 * S(t))])
    final = grazer_clips(ao, me_ob, HOOF, P)
    report('pig', ao, me_ob)
    return ao, me_ob, final


# ================================================================================================ CHICKEN
#
# A white farmyard hen: a deep breast, a short hackled neck, a small head with a serrated red comb, wattles and a
# horn-yellow beak, wings folded over grey flight feathers, a tented tail, scaly yellow legs. 4.4 long, 2.2 wide,
# 4.0 tall (15% over life size so a hen still reads from the game camera, as the toon is). The game draws its hens
# from the rigid `chicken_rigid` in env_farms.glb (static_poses() below builds that one from this model).

HEN_PAL = {'feather': '#cfc8b6', 'feather_dark': '#a69d88', 'comb': '#a83228', 'beak': '#c79b48', 'beak_leg': '#b8923c',
           'eye': '#1a130f'}
HEN_S = 1.15
HEN_TRUNK = [
    (-1.22, 1.98, 1.64, 0.15, 0.00),
    (-0.96, 2.06, 1.22, 0.50, 0.00),
    (-0.50, 2.04, 0.86, 0.72, 0.10),
    (0.00, 2.00, 0.70, 0.80, 0.15),
    (0.45, 2.00, 0.74, 0.74, 0.20),
    (0.80, 2.02, 0.98, 0.54, 0.20),      # the breast
    (1.02, 1.95, 1.34, 0.26, 0.10),
]


def build_chicken():
    bones = [('root', (0, 0, 0), (0, 0, 0.4), None),
             ('body', (-0.5, 0, 1.4), (0.5, 0, 1.4), 'root'),
             ('head', (0.65, 0, 1.85), (1.1, 0, 2.7), 'body'),
             ('tail', (-0.8, 0, 1.6), (-1.6, 0, 2.6), 'body'),
             ('wing_L', (0.2, 0.7, 1.85), (-0.6, 0.85, 1.5), 'body'),
             ('wing_R', (0.2, -0.7, 1.85), (-0.6, -0.85, 1.5), 'body'),
             ('leg_L', (0.0, 0.36, 0.8), (0.0, 0.36, 0.05), 'body'),
             ('leg_R', (0.0, -0.36, 0.8), (0.0, -0.36, 0.05), 'body')]
    ao = make_armature('chicken', bones)
    k = Kit(HEN_PAL, margin=0.015)
    T = Trunk(HEN_TRUNK, p=2.1, mid=0.5, n=10)
    k.loft(T.rings(), 'feather', 'body', soft=('b', 0.15))
    # the neck and its hackles
    neckw = chain(['body', (0.30, 0.25), 'head'], axis=along((0.62, 0, 1.80), (1.10, 0, 2.72)))
    k.tube([(0.60, 0, 1.78), (0.82, 0, 2.15), (1.00, 0, 2.50), (1.10, 0, 2.72)], [(0.45, 0.43), (0.36, 0.34), (0.29, 0.28), (0.25, 0.24)],
           'feather', neckw, n=8, ref=V((-1, 0, 0.35)), soft=('b', 0.15))
    # the head: comb, beak, wattles, eyes
    k.ball((1.17, 0, 2.80), (0.36, 0.29, 0.31), 'feather', 'head', seg=(8, 5), soft=('b', 0.15))
    k.tube([(1.40, 0, 2.82), (1.62, 0, 2.77), (1.80, 0, 2.68)], [(0.13, 0.10), (0.09, 0.07), (0.035, 0.03)], 'beak', 'head', n=5, ref=Z,
           cap1=V((1.87, 0, 2.62)), sharp=50)
    k.tube([(1.40, 0, 2.72), (1.58, 0, 2.68), (1.72, 0, 2.64)], [(0.10, 0.05), (0.07, 0.04), (0.03, 0.02)], 'beak', 'head', n=4, ref=Z,
           cap1=V((1.76, 0, 2.63)), tint=0.85)
    for i, (x, h) in enumerate(((1.44, 0.10), (1.30, 0.22), (1.14, 0.28), (0.98, 0.22), (0.84, 0.10))):
        k.lock([(x + 0.02, 0, 3.02), (x - 0.01, 0, 3.12 + h * 0.55), (x - 0.07, 0, 3.14 + h)], 0.105, 0.04, 'comb', 'head', n=4, ref=Y, taper=[1.0, 0.8])
    k.tube([(1.46, 0, 3.04), (1.15, 0, 3.10), (0.82, 0, 3.02)], [(0.035, 0.07), (0.045, 0.09), (0.035, 0.07)], 'comb', 'head', n=4, ref=Z)
    for s in (1, -1):
        k.ball((1.43, 0.075 * s, 2.50), (0.085, 0.045, 0.16), 'comb', 'head', seg=(5, 3))
        k.ball((1.36, 0.245 * s, 2.88), (0.058, 0.045, 0.058), 'eye', 'head', seg=(5, 4), cull=False)
        # wings: a folded pad of coverts over the grey flight feathers
        wb = 'wing_L' if s > 0 else 'wing_R'
        k.ball((-0.08, 0.66 * s, 1.52), (0.82, 0.20, 0.47), 'feather', wb, rot=(0, 12, 0), seg=(7, 4), cull=False, tint=0.95)
        for j, (dz, L) in enumerate(((0.16, 0.74), (-0.02, 0.92), (-0.20, 0.80))):
            b0 = V((-0.30, 0.76 * s, 1.50 + dz))
            pts = [b0, b0 + V((-0.36 * L, 0.03 * s, -0.04)), b0 + V((-0.74 * L, 0.02 * s, -0.10)), b0 + V((-L, -0.04 * s, -0.13))]
            k.lock(pts, 0.17, 0.035, 'feather_dark', wb, n=4, ref=Y * s)
        # legs: a feathered thigh, a scaly shank, three toes forward and one back
        lb = 'leg_L' if s > 0 else 'leg_R'
        y = 0.36 * s
        k.ball((-0.02, y, 0.90), (0.30, 0.24, 0.30), 'feather', chain([lb, (0.85, 0.15), 'body']), seg=(6, 4), soft=('b', 0.15))
        k.limb([((0.00, y, 0.80), 0.075, 0.065), ((0.03, y, 0.40), 0.05, 0.045), ((0.04, y, 0.10), 0.065, 0.06)], 'beak_leg', lb, n=5)
        for dy, L in ((0.0, 0.46), (0.22, 0.36), (-0.22, 0.36)):
            tip = V((0.04 + L * math.cos(dy * 2.2), y + L * math.sin(dy * 2.2), 0.02))
            k.tube([(0.04, y, 0.075), (0.04 + (tip.x - 0.04) * 0.55, y + (tip.y - y) * 0.55, 0.05), tip], [0.05, 0.04, 0.02], 'beak_leg', lb, n=4, ref=Z)
        k.tube([(0.02, y, 0.08), (-0.20, y, 0.03)], [0.045, 0.02], 'beak_leg', lb, n=4, ref=Z)
    # the tail: a tent of long feathers, pale coverts at its root
    k.ball((-0.98, 0, 1.92), (0.36, 0.36, 0.34), 'feather', chain(['tail', (-0.9, 0.2), 'body'], axis='x'), seg=(6, 4), soft=('b', 0.15))
    for j, (ang, L, side, m) in enumerate(((78, 1.10, 0.0, 'feather_dark'), (66, 1.24, 0.6, 'feather_dark'), (66, 1.20, -0.6, 'feather_dark'),
                                           (52, 1.18, 1.0, 'feather'), (52, 1.14, -1.0, 'feather'), (38, 0.98, 1.3, 'feather'),
                                           (38, 0.96, -1.3, 'feather'))):
        a = math.radians(ang)
        d = V((-math.cos(a), 0, math.sin(a)))
        b0 = V((-0.92, 0.10 * side, 1.84))
        yo = 0.16 * side
        pts = [b0, b0 + d * (0.36 * L) + Y * (yo * 0.5), b0 + d * (0.74 * L) + Y * (yo * 0.9), b0 + d * L + Y * yo]
        k.lock(pts, 0.20, 0.03, m, 'tail', n=4, ref=Y if side >= 0 else -Y, tint=1.0 if m == 'feather' else 0.95)

    def grade(co, n, m):
        g = 1.0
        if m.startswith('feather'):
            g = 0.90 + 0.10 * max(0.0, n.z)
            d = lerp(0.80, 1.0, sstep(co.z / 1.1))         # yard dust on the belly
            return (g * d, g * d * 0.985, g * d * 0.95)
        return g
    me_ob = assemble('chicken', k, ao, grade=grade, ao_dist=0.9, ao_strength=0.55, soft_d=0.15)
    scale_rig(ao, me_ob, HEN_S)
    final = hen_clips(ao, me_ob)
    report('chicken', ao, me_ob)
    return ao, me_ob, final


def hen_clips(ao, me_ob):
    s = HEN_S
    FEET = {}
    for n, y in (('L', 0.36), ('R', -0.36)):
        FEET[n + 't'] = ('leg_' + n, (0.5 * s, y * s, 0.0))
        FEET[n + 'h'] = ('leg_' + n, (-0.2 * s, y * s, 0.0))

    def idle(t):       # looks about in jerks, as hens do
        jerk = seq(t, [(0, 0), (0.3, 0), (0.34, 1), (0.6, 1), (0.64, -0.6), (0.85, -0.6), (0.9, 0), (1, 0)])
        return {'body': {'t': (0, 0, 0.02 * S(t * 2))},
                'head': {'r': [('z', 24 * jerk), ('x', 9 * jerk)]},
                'tail': {'r': [('y', 4 * S(t * 2))]}}
    clip(ao, 'idle', 60, idle)

    def peck(t):       # two pecks: tips forward over her feet, tail up
        d = seq(t, [(0, 0), (0.15, 1), (0.25, 0.75), (0.35, 1), (0.5, 0), (0.65, 1), (0.75, 0.8), (0.85, 1), (1, 0)])
        return {'body': {'r': [('y', 40 * d)], 't': (0.18 * d, 0, -0.14 * d)},
                'head': {'r': [('y', 46 * d)]},
                'tail': {'r': [('y', -14 * d)]},
                'leg_L': {'r': [('y', -40 * d)]}, 'leg_R': {'r': [('y', -40 * d)]}}
    clip(ao, 'peck', 40, peck)

    def walk(t):       # the head stays behind and then darts forward at every step
        dart = seq((t * 2) % 1.0, [(0, -1), (0.6, 1), (0.75, -1), (1, -1)])
        out = {'body': {'r': [('x', 4 * S(t)), ('y', 2 * S(t * 2))]},
               'head': {'t': (0.16 * dart, 0, 0), 'r': [('y', 4 * dart)]},
               'tail': {'r': [('y', 6 * S(t * 2))]},
               'leg_L': {'r': [('y', -34 * S(t))], 't': (0, 0, 0.14 * max(0.0, C(t)))},
               'leg_R': {'r': [('y', 34 * S(t))], 't': (0, 0, 0.14 * max(0.0, -C(t)))}}
        return stand(ao, out, FEET)
    clip(ao, 'walk', 10, walk)

    def run(t):        # neck out, wings beating
        flap = 50 + 35 * S(t * 2)
        out = {'body': {'r': [('y', 14), ('x', 6 * S(t))]},
               'head': {'r': [('y', 16)], 't': (0.15, 0, 0)},
               'tail': {'r': [('y', -18)]},
               'wing_L': {'r': [('x', flap)]}, 'wing_R': {'r': [('x', -flap)]},
               'leg_L': {'r': [('y', -14 - 50 * S(t))], 't': (0, 0, 0.2 * max(0.0, C(t)))},
               'leg_R': {'r': [('y', -14 + 50 * S(t))], 't': (0, 0, 0.2 * max(0.0, -C(t)))}}
        return stand(ao, out, FEET, 0.12 * abs(S(t)))
    clip(ao, 'run', 8, run)

    base = idle(0)
    side = {'root': {'r': [('x', 100)], 't': (0, 1.3, 0.82)},
            'head': {'r': [('y', -26), ('x', 14)]}, 'tail': {'r': [('y', 20)]},
            'wing_L': {'r': [('x', 62)]}, 'wing_R': {'r': [('x', -20)]},
            'leg_L': {'r': [('y', -30), ('x', -12)]}, 'leg_R': {'r': [('y', 22), ('x', 10)]}}
    side = settle(ao, me_ob, side)
    hop = {'root': {'t': (0, 0.3, 1.1), 'r': [('x', 30)]}, 'wing_L': {'r': [('x', 85)]}, 'wing_R': {'r': [('x', -85)]},
           'head': {'r': [('y', -30)]}, 'leg_L': {'r': [('y', 30)]}, 'leg_R': {'r': [('y', -30)]}}
    clip(ao, 'death', 20, [(0, base), (5, hop), (11, side), (14, merge(side, {'root': {'t': (0, 0, 0.25)}})), (17, side), (20, side)], loop=False)
    return side


# ================================================================================================ rigid poses

BUILDERS = {'cow': build_cow, 'pig': build_pig, 'chicken': build_chicken}
FILES = {'cow': 'critter_cow.glb', 'pig': 'critter_pig.glb', 'chicken': 'critter_chicken.glb'}


def bake(ao, me_ob, spec, name, coll=None):
    """The skinned mesh frozen in a pose as a plain mesh object with its own copies of the materials."""
    apply_pose(ao, spec)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(me_ob.evaluated_get(dg))
    me.name = name
    ob = bpy.data.objects.new(name, me)
    (coll or bpy.context.scene.collection).objects.link(ob)
    for vg in list(ob.vertex_groups):
        ob.vertex_groups.remove(vg)
    ca = me.color_attributes
    if 'Color' in ca:
        ca.active_color = ca['Color']
        ca.render_color_index = ca.find('Color')
    rest_pose(ao)
    return ob


def static_poses(coll=None, kinds=('cow', 'pig', 'chicken')):
    """corpse_cow, corpse_pig, corpse_chicken (the death clips' last pose) and chicken_rigid (the hen standing), as
    plain meshes in the current scene: what env_farms.glb holds for the engine's instanced hens and bodies (the same
    names, origins and sizes as blender/critters_farms.py static_poses gives the toon file). Each mesh has its own
    copies of the materials, named by role with Blender's .001 suffix (the engine strips it), so the surfaces come
    out as on the live animal. Materials already in the scene are not touched; no rig or action is left behind."""
    pals = {'cow': COW_PAL, 'pig': PIG_PAL, 'chicken': HEN_PAL}
    mine = set()
    for kind in kinds:
        mine |= set(pals[kind])
    kept = {}
    for m in list(bpy.data.materials):          # (the kit makes its materials by name: keep the scene's own out of its way)
        if m.name in mine:
            kept[m] = m.name
            m.name = m.name + '__kept'
    out = []
    for kind in kinds:
        acts0 = set(bpy.data.actions)
        CLIPS.pop(kind, None)
        ao, me_ob, final = BUILDERS[kind]()
        made = [bake(ao, me_ob, final, 'corpse_' + kind, coll)]
        if kind == 'chicken':
            made.append(bake(ao, me_ob, {}, 'chicken_rigid', coll))
        own = {}
        for ob in made:
            for sl in ob.material_slots:
                if sl.material not in own:
                    own[sl.material] = sl.material.copy()
                sl.material = own[sl.material]
        arm, mesh = ao.data, me_ob.data
        bpy.data.objects.remove(me_ob)
        bpy.data.objects.remove(ao)
        bpy.data.armatures.remove(arm)
        bpy.data.meshes.remove(mesh)
        for a in set(bpy.data.actions) - acts0:
            bpy.data.actions.remove(a)
        for role in pals[kind]:                 # the build's own materials go: the next kind has other colours
            m = bpy.data.materials.get(role)
            if m is not None:
                bpy.data.materials.remove(m)
        out += made
    for m, nm in kept.items():
        m.name = nm
    return out


# ================================================================================================ run

SHOTS = {
    'cow': dict(target=(0.4, 0, 3.4), dist=27, clips=[('graze', [0, 20]), ('walk', [0, 3, 6, 9, 12, 18]), ('run', [0, 3, 6, 9]),
                                                      ('death', [5, 13, 26])],
                close=[((4.9, 0, 5.4), 11, 55, 8), ((4.9, 0, 5.4), 11, 8, 6), ((-1.0, 0, 3.6), 17, 110, 12)]),
    'pig': dict(target=(0.2, 0, 2.0), dist=18, clips=[('graze', [0, 20]), ('walk', [0, 2, 4, 6, 8, 12]), ('run', [0, 3, 5, 8]),
                                                      ('death', [5, 13, 26])],
                close=[((2.8, 0, 2.4), 8, 55, 10), ((2.8, 0, 2.4), 8, 8, 8), ((-0.6, 0, 2.2), 12, 110, 14)]),
    'chicken': dict(target=(0.1, 0, 1.9), dist=11, clips=[('idle', [22]), ('peck', [6, 14]), ('walk', [0, 3, 5, 8]), ('run', [0, 2, 4, 6]),
                                                          ('death', [5, 11, 20])],
                    close=[((1.0, 0, 2.9), 5, 55, 8), ((1.0, 0, 2.9), 5, 8, 6), ((-0.3, 0, 1.9), 8, 120, 18)]),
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
        ao, me_ob, final = fn()
        finish(FILES[kind], [ao, me_ob])
        if out:
            preview(out, kind, ao, me_ob, **SHOTS[kind])
    if flag('--statics') and out:
        # the rigid meshes env_farms.glb takes from here, lined up (also a check that static_poses leaves nothing behind)
        reset()
        obs = static_poses()
        for i, ob in enumerate(obs):
            ob.location = ((i - 1.5) * 10, 0, 0)
        print('[critters] statics', [(o.name, len(o.data.polygons), [s_.material.name for s_ in o.material_slots]) for o in obs],
              'left behind:', [o.name for o in bpy.data.objects if o not in obs], len(bpy.data.actions), 'actions')
        cr.preview_vertex_colors(obs)
        cr.studio(samples=24)
        cr.shoot(os.path.join(out, 'statics.png'), target=(0, 0, 2), dist=52, yaw=75, pitch=28, size=(1500, 700))
    print('[critters] done', [(d[0], d[1], 'ok' if not d[2] else 'MISMATCH') for d in CK.DONE])


if __name__ == '__main__':
    run()
