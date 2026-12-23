# The Endgame is 3D: the king (castle level, unit cls 'king').
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender/king.py [-- [--preview <dir>] [--preview-only <dir>]]
#
# Writes the-endgame-is-3d/assets/hero_king.glb and refreshes assets/README-adds.md.
# He follows the hero contract (assets/README-heroes.md): armature "hero_rig", the same ten bones with the same
# rest pose as heroes.py, the same nine clip names, so the hero code path can play him; plus "cower".
# Gold plate (material cloth_main, the class colour), a crown with the red stone, a red cape. Slow and crunchy.

import bpy, math, os, sys
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import adds as A   # the shared kit: Body, finish, make_clip, stash, export, preview, write_readme

PI2 = math.pi * 2
SCALE = 1.08   # as the warrior: the 2D king is 3 px tall like the tank

BONES = [  # name, head, tail, parent: exactly heroes.py
    ('root',   (0, 0, 0),         (0, 0, 0.8),        None),
    ('hips',   (0, 0, 1.25),      (0, 0, 2.2),        'root'),
    ('chest',  (0, 0, 2.2),       (0, 0, 3.3),        'hips'),
    ('head',   (0, 0, 3.3),       (0, 0, 5.4),        'chest'),
    ('arm_L',  (0, 1.02, 3.05),   (0, 1.2, 2.35),     'chest'),
    ('hand_L', (0, 1.2, 2.35),    (0, 1.26, 1.7),     'arm_L'),
    ('arm_R',  (0, -1.02, 3.05),  (0, -1.2, 2.35),    'chest'),
    ('hand_R', (0, -1.2, 2.35),   (0, -1.26, 1.7),    'arm_R'),
    ('leg_L',  (0, 0.48, 1.3),    (0, 0.48, 0.3),     'hips'),
    ('leg_R',  (0, -0.48, 1.3),   (0, -0.48, 0.3),    'hips'),
]
NAMES = [b[0] for b in BONES]
HEAD_C = Vector((0, 0, 4.7))
HEAD_S = Vector((1.42, 1.5, 1.38))
COLOURS = {'cloth_main': '#ffd75a', 'gold': '#f2c84a', 'gold_dark': '#c8962a', 'gold_hi': '#fff2b0',
           'cape': '#8a1e18', 'gem': '#e0403a', 'hair': '#f2efe2', 'skin': '#f4c7a1', 'blush': '#f19a92',
           'eye': '#2b1c18', 'eye_hi': '#ffffff', 'mouth': '#9a3f33', 'ermine': '#f7f1e0', 'ermine_spot': '#2a1d14'}
A.SHINY.add('cloth_main')


def hx(y, z, grow=0.0):
    k = 1 - (y / HEAD_S.y) ** 2 - ((z - HEAD_C.z) / HEAD_S.z) ** 2
    return HEAD_S.x * math.sqrt(max(k, 0)) + grow


def build():
    A.reset()
    B = A.Body(NAMES)
    plate, dark, hi = 'cloth_main', 'gold_dark', 'gold_hi'
    # greaves and sabatons
    for s, bone in ((1, 'leg_L'), (-1, 'leg_R')):
        B.cyl((0, 0.48 * s, 1.35), (0, 0.5 * s, 0.42), 0.36, 0.32, dark, bone, seg=8)
        B.sphere((0.04, 0.5 * s, 0.95), (0.4, 0.38, 0.26), plate, bone, seg=(8, 5))
        B.sphere((0.24, 0.5 * s, 0.28), (0.62, 0.4, 0.3), plate, bone, seg=(10, 6))
    # a stout barrel of a breastplate with a skirt of tassets
    B.sphere((0, 0, 1.62), (1.08, 1.14, 0.76), plate, 'hips', seg=(10, 5))
    B.tube([(0, 0, 1.0), (0, 0, 1.75)], [1.24, 1.08], dark, 'hips', seg=12)
    B.sphere((0.12, 0, 2.5), (1.12, 1.12, 1.04), plate, 'chest', seg=(12, 8))
    B.cyl((0.02, 0, 1.9), (0.02, 0, 2.12), 1.16, 1.15, dark, 'hips', seg=14)
    B.sphere((1.15, 0, 2.02), (0.14, 0.26, 0.22), hi, 'hips', seg=(6, 4))
    B.sphere((1.14, 0, 2.72), (0.16, 0.34, 0.34), hi, 'chest', seg=(8, 5))
    B.sphere((1.26, 0, 2.72), (0.1, 0.17, 0.17), 'gem', 'chest', seg=(6, 4))
    for y in (-0.62, 0.62):
        B.sphere((0.98, y, 3.0), 0.09, hi, 'chest', seg=(4, 3))
        B.sphere((1.04, y * 1.05, 2.3), 0.09, hi, 'chest', seg=(4, 3))
    # arms: pauldrons, plate sleeves, gauntlets
    for s, a, h in ((1, 'arm_L', 'hand_L'), (-1, 'arm_R', 'hand_R')):
        B.sphere((0, 1.0 * s, 3.0), 0.38, plate, a, seg=(8, 5))
        B.cyl((0, 1.03 * s, 3.0), (0, 1.2 * s, 2.35), 0.33, 0.3, plate, a, seg=8)
        B.cyl((0, 1.2 * s, 2.4), (0, 1.25 * s, 1.85), 0.31, 0.3, dark, h, seg=8)
        B.cyl((0, 1.24 * s, 2.0), (0, 1.25 * s, 1.86), 0.35, 0.35, hi, h, seg=8)
        B.sphere((0.02, 1.27 * s, 1.66), (0.35, 0.33, 0.34), dark, h, seg=(8, 5))
        B.sphere((0, 1.12 * s, 3.2), (0.64, 0.6, 0.46), dark, 'chest', seg=(10, 6))
        B.ring((0, 1.14 * s, 3.08), 0.62, 0.58, 0.07, hi, 'chest', n=10, seg=3)
    # the cape: from the shoulders to the heels, an ermine collar with its black tails
    B.tube([(-0.72, 0, 3.25), (-1.22, 0, 2.3), (-1.52, 0, 1.1), (-1.8, 0, 0.22)], [1.05, 1.3, 1.46, 1.58], 'cape',
           'chest', seg=10, flat=0.26)
    B.ring((-0.05, 0, 3.32), 0.95, 1.12, 0.3, 'ermine', 'chest', n=10, seg=4)
    for a in (35, 80, 125, 180, 235, 280, 325):
        r = math.radians(a)
        B.sphere((-0.05 + math.cos(r) * 0.98, math.sin(r) * 1.16, 3.5), (0.08, 0.08, 0.13), 'ermine_spot', 'chest',
                 seg=(4, 3))
    B.sphere((0.95, 0, 3.25), (0.16, 0.2, 0.2), 'gem', 'chest', seg=(6, 4))
    # head: a worried little face behind a very big moustache
    B.sphere(HEAD_C, HEAD_S, 'skin', 'head', seg=(14, 9))
    ez = 4.72
    for s in (1, -1):
        y = 0.5 * s
        B.sphere((hx(y, ez) - 0.07, y, ez), (0.12, 0.17, 0.22), 'eye', 'head', seg=(8, 6))
        B.sphere((hx(y, ez + 0.08) - 0.01, y - 0.03 * s + 0.03, ez + 0.08), (0.05, 0.055, 0.07), 'eye_hi', 'head',
                 seg=(6, 4))
        B.box((hx(y, 5.16) - 0.0, y, 5.16), (0.16, 0.6, 0.16), 'hair', 'head', rot=(-22 * s, 0, 0), smooth=True)
        B.sphere((hx(0.92 * s, 4.25) - 0.04, 0.92 * s, 4.25), (0.07, 0.24, 0.13), 'blush', 'head', seg=(8, 5))
        # the moustache: two fat sweeps that curl up past the cheeks
        b = Vector((hx(0.1, 4.2) - 0.02, 0.08 * s, 4.2))
        B.tube([b, (hx(0.6, 4.02) + 0.1, 0.62 * s, 4.02), (hx(1.1, 4.1) + 0.1, 1.15 * s, 4.1),
                (hx(1.4, 4.5) + 0.25, 1.52 * s, 4.52)], [0.24, 0.3, 0.22, 0.0], 'hair', 'head', seg=6)
    B.sphere((hx(0, 4.42) + 0.02, 0, 4.42), (0.22, 0.24, 0.2), 'blush', 'head', seg=(8, 5))
    B.sphere((hx(0, 3.82) - 0.06, 0, 3.82), (0.07, 0.16, 0.07), 'mouth', 'head', seg=(6, 4))
    B.sphere((hx(0, 3.62) - 0.2, 0, 3.6), (0.4, 0.5, 0.34), 'hair', 'head', seg=(8, 5))
    # white fringe round the back and sides, under the crown
    B.sphere((-0.14, 0, 4.78), (1.48, 1.58, 1.3), 'hair', 'head', seg=(12, 8),
             cut=lambda v: v.x > 0.3 or v.z > 0.62 or v.z < -0.75, thick=0.0)
    for s in (1, -1):
        B.sphere((0.3, 1.36 * s, 4.5), (0.36, 0.3, 0.5), 'hair', 'head', seg=(6, 4))
    # the crown
    c, r = Vector((0, 0, 5.55)), 1.2
    B.tube([c, c + Vector((0, 0, 0.5))], [r, r * 1.08], 'gold', 'head', seg=14, caps=False)
    B.ring(c + Vector((0, 0, 0.02)), r * 1.02, r * 1.02, 0.09, hi, 'head', n=14, seg=3)
    B.sphere(c + Vector((0, 0, 0.3)), (r * 1.0, r * 1.0, 0.62), 'cape', 'head', seg=(12, 5))
    for k in range(7):
        a = PI2 * k / 7
        ca, sa = math.cos(a), math.sin(a)
        tall = 1.3 if k == 0 else 1.05
        p = c + Vector((ca * r * 1.06, sa * r * 1.06, 0.45))
        tip = c + Vector((ca * r * 1.22, sa * r * 1.22, tall))
        B.cone(p, tip, 0.3, 'gold', 'head', seg=4)
        B.sphere(tip, 0.13, hi, 'head', seg=(6, 4))
    B.sphere(c + Vector((r * 1.06, 0, 0.26)), (0.12, 0.22, 0.22), 'gem', 'head', seg=(6, 4))
    B.sphere(c + Vector((0, 0, 0.95)), 0.2, hi, 'head', seg=(6, 4))
    arm, ob = A.finish('hero_king', B, BONES, COLOURS, SCALE, rig_name='hero_rig')
    A.stash(arm, clips(arm))
    return arm, ob


def clips(arm):
    # the base pose: hands clasped over the belly, fretting
    base = {'arm_L': (20, -14, 0), 'arm_R': (-20, -14, 0), 'hand_L': (0, -72, -38), 'hand_R': (0, -72, 38),
            'chest': (0, -3, 0)}
    loose = {'hand_L': (0, 34, 38), 'hand_R': (0, 34, -38)}   # undo the clasp: arms hanging as a hero's
    acts = []
    mk = lambda name, keys: acts.append(A.make_clip(arm, name, keys, base))

    def idle(f):
        s, s2, s8 = math.sin(PI2 * f / 48), math.sin(PI2 * f / 24), math.sin(PI2 * f / 6)
        look = 26 * math.sin(PI2 * f / 48) * (1 if f < 24 else 1)
        return {'head': (0, 3 + 2 * s2, look), 'chest': (0, -2 * s2, 4 * s), 'hips@': (0, 0, -0.05 + 0.05 * s2),
                'hand_L': (0, 5 * s8, 4 * s8), 'hand_R': (0, -5 * s8, 4 * s8),
                'arm_L': (2 * s8, 0, 0), 'arm_R': (2 * s8, 0, 0)}
    mk('idle', A.K(range(0, 49), idle))

    def walk(f):   # a heavy, belly-first shuffle
        s, c = math.sin(PI2 * f / 24), math.cos(PI2 * f / 24)
        return {'leg_L': (0, -17 * s, 0), 'leg_R': (0, 17 * s, 0), 'hips': (7 * s, -5, -5 * s),
                'chest': (-4 * s, -3, 6 * s), 'head': (-3 * s, 6, -4 * s),
                'hips@': (0, 0, 0.2 * abs(c) - 0.14), 'hand_L': (0, 4 * c, 0), 'hand_R': (0, -4 * c, 0)}
    mk('walk', A.K(range(0, 25, 2), walk))

    def run(f):    # a panicked waddle, arms flung up
        s, c = math.sin(PI2 * f / 16), math.cos(PI2 * f / 16)
        return dict(loose, **{'leg_L': (0, -40 * s, 0), 'leg_R': (0, 40 * s, 0),
                              'arm_L': (14 + 14 * s, -146, 0), 'arm_R': (-14 + 14 * s, -146, 0),
                              'hand_L': (25 * s, 30 + 72, 38), 'hand_R': (25 * s, 30 + 72, -38),
                              'hips': (8 * s, 12, -8 * s), 'chest': (-5 * s, 6, 12 * s), 'head': (8 * s, -14, 0),
                              'hips@': (0, 0, 0.3 * abs(c))})
    mk('run', A.K(range(0, 17, 2), run))

    # he never attacks: attack_melee = shaking his fist
    fist = lambda k: dict({'arm_R': (-10, -150, 0), 'hand_R': (0, 72 - 30 + k, -38), 'chest': (0, -6, -10),
                           'head': (0, -8, 8), 'hips@': (0, 0, 0.1)})
    mk('attack_melee', [(0, {}), (4, fist(-25)), (7, fist(25)), (10, fist(-25)), (13, fist(20)), (18, {})])
    # attack_ranged = pointing: GUARDS!
    point = {'arm_R': (4, -76, 0), 'hand_R': (0, 62, -38), 'arm_L': (10, 10, 0), 'chest': (0, 6, 14),
             'head': (0, -6, -8), 'hips@': (0.1, 0, 0)}
    mk('attack_ranged', [(0, {}), (4, {'arm_R': (-10, 20, 0), 'chest': (0, -6, -14)}), (8, point),
                         (11, dict(point, **{'arm_R': (4, -70, 0)})), (14, point), (20, {})])

    def cast(f):   # both hands held out to ward the boss off, trembling
        w = math.sin(PI2 * f / 24) * 4
        t = math.sin(PI2 * f / 4) * 2
        return {'arm_L': (-18, -64 + w, 0), 'arm_R': (18, -64 - w, 0), 'hand_L': (0, 60 + t, 38),
                'hand_R': (0, 60 - t, -38), 'chest': (0, -12, 0), 'head': (0, -4 + t, 0), 'hips@': (-0.15, 0, -0.1)}
    mk('cast', [(0, {})] + A.K(range(2, 23), cast) + [(24, {})])

    def heal(f):   # arms up, pleading
        w = math.sin(PI2 * f / 24)
        return {'arm_L': (12 + 5 * w, -140, 0), 'arm_R': (-12 - 5 * w, -140, 0), 'hand_L': (0, 82, 38),
                'hand_R': (0, 82, -38), 'chest': (0, -10, 0), 'head': (0, -18, 0), 'hips@': (0, 0, 0.1 + 0.06 * w)}
    mk('heal', [(0, {})] + A.K((4, 8, 12, 16, 20), heal) + [(24, {})])

    def stun(f):
        k = PI2 * f / 24
        c, s = math.cos(k), math.sin(k)
        return dict(loose, **{'head': (14 * c, 10 * s, 0), 'chest': (6 * s, 6 * c, 0), 'hips': (0, -4, 0),
                              'arm_L': (5 + 8 * s, 30, 0), 'arm_R': (-5 + 8 * s, 30, 0),
                              'hand_L': (0, 64, 38), 'hand_R': (0, 64, -38), 'leg_L': (6, 0, 0),
                              'leg_R': (-6, 0, 0), 'hips@': (0, 0, -0.15)})
    mk('stunned', A.K(range(0, 25, 3), stun))

    flat = dict(loose)
    death = [
        (0, {}),
        (5, dict(flat, **{'root': (0, -25, 0), 'chest': (0, -15, 0), 'head': (0, -20, 0), 'arm_L': (30, 0, 0),
                          'arm_R': (-30, 0, 0), 'root@': (0, 0, 0.3)})),
        (14, dict(flat, **{'root': (0, -90, 0), 'root@': (0, 0, 1.25), 'head': (0, 10, 0), 'arm_L': (50, -6, 0),
                           'arm_R': (-50, -6, 0), 'leg_L': (10, -30, 0), 'leg_R': (-10, -30, 0)})),
        (18, dict(flat, **{'root': (0, -84, 0), 'root@': (0, 0, 1.5), 'head': (0, 4, 0), 'arm_L': (60, -26, 0),
                           'arm_R': (-60, -26, 0), 'leg_L': (12, -45, 0), 'leg_R': (-12, -45, 0)})),
        (24, dict(flat, **{'root': (0, -90, 0), 'root@': (0, 0, 1.25), 'head': (0, 12, 0), 'arm_L': (55, -11, 0),
                           'arm_R': (-55, -11, 0), 'leg_L': (12, -20, 0), 'leg_R': (-12, -20, 0)}))]
    mk('death', death)

    def cower(f):  # crouched, both hands over the crown, shaking
        t = math.sin(PI2 * f / 4)
        w = math.sin(PI2 * f / 24)
        return {'hips@': (-0.35, 0, -0.42 + 0.03 * t), 'hips': (0, 10, 0), 'leg_L': (14, -34, 0),
                'leg_R': (-14, -34, 0), 'chest': (0, 30 + 2 * w, 2.5 * t), 'head': (0, 14, -2.5 * t),
                'arm_L': (8, -160 + 3 * t, 0), 'arm_R': (-8, -160 - 3 * t, 0),
                'hand_L': (-50, 62, 38), 'hand_R': (50, 62, -38)}
    mk('cower', A.K(range(0, 25), cower))
    return acts


KING_SHEETS = [
    ('turn_front', 'idle', 0, -60, 'side'), ('turn_side', 'idle', 0, 0, 'side'), ('turn_back', 'idle', 0, 130, 'side'),
    ('game', 'idle', 0, -30, 'game'), ('idle12', 'idle', 12, -60, 'side'), ('walk6', 'walk', 6, -20, 'side'),
    ('run4', 'run', 4, -20, 'side'), ('melee7', 'attack_melee', 7, -40, 'side'),
    ('ranged8', 'attack_ranged', 8, -30, 'side'), ('cast8', 'cast', 8, -30, 'side'), ('heal8', 'heal', 8, -50, 'side'),
    ('stunned6', 'stunned', 6, -50, 'side'), ('death24', 'death', 24, -30, 'side'),
    ('cower6', 'cower', 6, -50, 'side'), ('cower_game', 'cower', 6, -30, 'game'),
]


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

    def opt(name):
        return argv[argv.index(name) + 1] if name in argv else None
    path = os.path.join(A.ASSETS, 'hero_king.glb')
    if not opt('--preview-only'):
        arm, ob = build()
        tris = A.tri_count(ob)
        A.export(path, [arm, ob])
        print('KING tris=%d bones=%d -> %s (%d bytes)' % (tris, len(arm.data.bones), path, os.path.getsize(path)))
        print('README', A.write_readme())
    out = opt('--preview') or opt('--preview-only')
    if out:
        # one sheet: the king in every pose side by side would need many imports; render each pose on its own
        files = [('king', path)]
        hero = os.path.join(A.ASSETS, 'hero_warrior.glb')
        if os.path.exists(hero):
            files.append(('warrior', hero))   # a hero beside him for scale
        skel = os.path.join(A.ASSETS, 'add_skel_king.glb')
        if os.path.exists(skel):
            files.append(('skel_king', skel))
        A.preview(out, files, KING_SHEETS, tag='king', gap=10)


if __name__ == '__main__':
    main()
