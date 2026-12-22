# The fen's two creatures -> assets/critter_fen_steer.glb, assets/critter_fen_mino.glb
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender/critters_fen.py [-- --preview <dir>] [--only steer,mino]
#
# Each is ONE skinned mesh on a small armature, facing +X, origin at the feet, 1 m = 1 world px, 30 fps clips.
# Uses the part kit / clip / export helpers of riders.py (imported as a library; it builds nothing here).
# See assets/README-fen.md.

import bpy
import math
import os
import sys
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
_argv = sys.argv
sys.argv = sys.argv[:1] + ['--', '--only', 'none']          # riders.py runs on import: tell it to build nothing
import riders as RK  # noqa: E402
sys.argv = _argv
from riders import S, C, ease, seq, merge  # noqa: E402

ASSETS = RK.ASSETS
ACTS = {}


def arg(name, default=None):
    return ARGV[ARGV.index(name) + 1] if name in ARGV else default


def clip(ao, name, frames, keys, loop=True):
    act = RK.clip(ao, name, frames, keys, loop)
    ACTS.setdefault(ao.name, {})[name] = act
    return act


# ================================================================================================ THE SUICIDE STEER
#
# A small, round black-and-white steer with a black head, wide manic eyes, a pink muzzle, stubby pale horns, and a
# red powder keg strapped to its back with a lit fuse (our addition: it says "this one explodes" at a glance; hide the
# materials bomb / bomb_band / fuse / spark to get a plain cow, e.g. the evil cow on the wall). ~11 long, ~6 at the
# shoulder, rules radius 3.5.

STEER_MATS = {
    'fur': '#ece6d6', 'fur_spot': '#2a2420', 'horn': '#e6d9b8', 'nose': '#e0a8a0', 'hoof': '#3a2418',
    'eye': '#14100c', 'sclera': '#ffffff',
    'bomb': '#b53a2a', 'bomb_band': '#3d4350', 'leather': '#6a3e22', 'fuse': '#4a3828',
    'spark': ('#ffd24a', {'emit': '#ffb02a', 'strength': 3.0}),
}
STEER_LEGS = {'FL': (2.3, 1.05), 'FR': (2.3, -1.05), 'HL': (-2.4, 1.05), 'HR': (-2.4, -1.05)}
HIP_Z = 3.0


def build_steer():
    bones = [
        ('root', (0, 0, 0), (0, 0, 1), None),
        ('body', (-1.0, 0, 4.0), (1.0, 0, 4.0), 'root'),
        ('head', (3.3, 0, 4.9), (5.0, 0, 5.2), 'body'),
        ('tail', (-3.7, 0, 5.0), (-4.1, 0, 3.4), 'body'),
    ]
    for n, (x, y) in STEER_LEGS.items():
        bones.append(('leg_' + n, (x, y, HIP_Z), (x, y, 0.1), 'body'))
    ao = RK.make_armature('fen_steer', bones)
    k = RK.Kit(STEER_MATS)
    # barrel, shoulder, rump
    k.ball((0, 0, 4.0), (3.6, 1.95, 1.9), 'fur', 'body', seg=(12, 7))
    k.ball((2.0, 0, 4.35), (1.6, 1.8, 1.8), 'fur', 'body', seg=(8, 4))
    k.ball((-2.3, 0, 4.2), (1.7, 1.85, 1.8), 'fur', 'body', seg=(8, 4))
    # black patches
    k.ball((1.3, 1.25, 4.7), (1.5, 0.85, 1.15), 'fur_spot', 'body', seg=(6, 3))
    k.ball((-1.9, -1.3, 4.5), (1.4, 0.85, 1.2), 'fur_spot', 'body', seg=(6, 3))
    k.ball((1.8, -1.35, 3.9), (1.0, 0.7, 1.0), 'fur_spot', 'body', seg=(6, 3))

    def neckw(co):
        t = max(0.0, min(1.0, (co.x - 3.0) / 1.2))
        return [('head', t), ('body', 1 - t)] if 0 < t < 1 else [('head' if t >= 1 else 'body', 1.0)]
    k.tube((2.8, 0, 4.6), (4.4, 0, 5.1), 1.4, 1.05, 'fur_spot', neckw, seg=8, caps=False)
    # head: black, long pink muzzle, small eyes (big ones read as bugged out), ears, horns
    k.ball((4.9, 0, 5.25), (1.3, 1.1, 1.1), 'fur_spot', 'head', seg=(8, 6))
    k.ball((6.0, 0, 4.8), (0.8, 0.82, 0.68), 'nose', 'head', seg=(6, 4))
    for s in (1, -1):
        k.ball((5.53, 0.84 * s, 5.64), (0.21, 0.21, 0.24), 'sclera', 'head', seg=(6, 3))
        k.ball((5.69, 0.93 * s, 5.66), 0.1, 'eye', 'head', seg=(8, 6))
        k.ball((4.5, 1.3 * s, 5.55), (0.3, 0.62, 0.34), 'fur_spot', 'head', rot=(-20 * s, 0, 0), seg=(6, 3))
        k.cone((4.7, 0.7 * s, 5.95), (5.0, 1.55 * s, 6.7), 0.34, 'horn', 'head', seg=5)
    # legs: white thigh, black sock, hoof
    for n, (x, y) in STEER_LEGS.items():
        k.tube((x, y, 3.2), (x, y, 1.6), 0.66, 0.5, 'fur', 'leg_' + n, seg=6, caps=False)
        k.tube((x, y, 1.6), (x, y, 0.5), 0.5, 0.42, 'fur_spot', 'leg_' + n, seg=6, caps=False)
        k.tube((x + 0.05, y, 0.5), (x + 0.05, y, 0.0), 0.48, 0.55, 'hoof', 'leg_' + n, seg=6, caps=False)
    # udder (the level's joke) and tail
    k.ball((-1.3, 0, 2.3), (0.8, 0.7, 0.5), 'nose', 'body', seg=(6, 3))
    k.tube((-3.6, 0, 5.1), (-4.15, 0, 2.9), 0.2, 0.14, 'fur', 'tail', seg=4, caps=False)
    k.ball((-4.2, 0, 2.6), (0.3, 0.3, 0.5), 'fur_spot', 'tail', seg=(4, 3))
    # the keg: strapped across the back, one iron band, a girth strap, a fuse with a spark
    k.tube((-1.5, 0, 6.45), (0.9, 0, 6.45), 0.95, 0.95, 'bomb', 'body', seg=8)
    k.tube((-0.6, 0, 6.45), (0.0, 0, 6.45), 1.03, 1.03, 'bomb_band', 'body', seg=8, caps=False)
    k.tube((-0.55, 0, 4.0), (-0.05, 0, 4.0), 2.0, 2.0, 'leather', 'body', seg=10, caps=False)
    k.tube((0.6, 0, 7.3), (1.0, 0.2, 8.0), 0.09, 0.07, 'fuse', 'body', seg=3, caps=False)
    k.ball((1.05, 0.22, 8.15), 0.26, 'spark', 'body', seg=(4, 3))
    me_ob = RK.skin('fen_steer', k, ao)
    steer_clips(ao)
    RK.report('fen_steer', ao, me_ob)
    return ao, me_ob


def upright(theta, xf=0.0):
    """Root pose for a steer reared up by `theta` degrees (negative = nose up) with its hind hooves at x = xf."""
    th = math.radians(theta)
    hx, hz = STEER_LEGS['HL'][0], HIP_Z
    x = hx * math.cos(th) + hz * math.sin(th)
    z = -hx * math.sin(th) + hz * math.cos(th)
    return {'r': [('y', theta)], 't': (xf - x, 0, HIP_Z - z)}


def steer_clips(ao):
    def idle(t):
        return {'body': {'t': (0, 0, 0.05 * S(t * 2))},
                'head': {'r': [('y', 5 * S(t)), ('z', 7 * S(t, 0.2))]},
                'tail': {'r': [('x', 20 * S(t * 2))]}}
    clip(ao, 'idle', 60, idle)

    # walk: a plodding diagonal walk, 0.6 s per cycle, about 5.4 px per cycle (authored for 9 px/s)
    def walk(t):
        out = {'root': {'t': (0, 0, 0.1 * abs(S(t)))}, 'body': {'r': [('y', 2 * S(t * 2)), ('x', 3 * S(t))]},
               'head': {'r': [('y', 6 + 5 * S(t * 2, 0.1))]}, 'tail': {'r': [('x', 14 * S(t)), ('y', -6)]}}
        for n, p in {'FL': 0, 'HR': 0.05, 'FR': 0.5, 'HL': 0.55}.items():
            out['leg_' + n] = {'r': [('y', -26 * S(t, p))], 't': (0, 0, 0.25 * max(0, C(t, p)))}
        return out
    clip(ao, 'walk', 18, walk)

    # run: head down, bounding, 0.4 s per cycle (authored for 17 px/s)
    def run(t):
        out = {'root': {'t': (0, 0, 0.35 * max(0, S(t, 0.6)))}, 'body': {'r': [('y', 6 * S(t, 0.35))]},
               'head': {'r': [('y', 16 - 6 * S(t, 0.35))]}, 'tail': {'r': [('y', -50 + 10 * S(t))]}}
        for n, p in {'HL': 0.0, 'HR': 0.1, 'FL': 0.45, 'FR': 0.55}.items():
            out['leg_' + n] = {'r': [('y', -36 * S(t, p))], 't': (0, 0, 0.3 * max(0, C(t, p)))}
        return out
    clip(ao, 'run', 12, run)

    # death: there is no corpse (it explodes). A 0.3 s tell: it digs in, then swells and goes rigid.
    base = idle(0)
    dig = {'root': {'t': (0, 0, -0.3)}, 'body': {'s': 0.94}, 'head': {'r': [('y', 20)]},
           'leg_FL': {'r': [('y', -14)]}, 'leg_FR': {'r': [('y', -14)]}, 'leg_HL': {'r': [('y', 14)]}, 'leg_HR': {'r': [('y', 14)]}}
    swell = {'root': {'t': (0, 0, 0.5)}, 'body': {'s': 1.38}, 'head': {'r': [('y', -30)], 's': 1.1},
             'tail': {'r': [('y', -100)]},
             'leg_FL': {'r': [('y', -30), ('x', 24)]}, 'leg_FR': {'r': [('y', -30), ('x', -24)]},
             'leg_HL': {'r': [('y', 30), ('x', 24)]}, 'leg_HR': {'r': [('y', 30), ('x', -24)]}}
    clip(ao, 'death', 9, [(0, base), (3, dig), (9, swell)], loop=False)

    # the dance (boss dead): reared up on the hind legs, the near (right) foreleg flung up over the horns, the far
    # (left) foreleg held straight out to meet a partner's hoof 12 px away.
    def dance(pair):
        th = -66 if pair else -72

        def fn(t):
            bob = abs(S(t * (1 if pair else 2)))
            sway = 0 if pair else S(t)
            r = upright(th + 3 * sway, 1.0 if pair else 0.0)
            r['t'] = (r['t'][0] + 0.6 * sway, 0, r['t'][2] + 0.35 * bob)
            step = S(t * (1 if pair else 2))
            return {'root': r,
                    'body': {'r': [('x', 4 * sway)]},
                    'head': {'r': [('y', 58 + 6 * bob), ('x', 10 * step)]},
                    'tail': {'r': [('x', 30 * step), ('y', 40)]},
                    'leg_HL': {'r': [('y', -th + 9 * step)], 't': (0, 0, 0.3 * max(0, step))},
                    'leg_HR': {'r': [('y', -th - 9 * step)], 't': (0, 0, 0.3 * max(0, -step))},
                    'leg_FL': {'r': [('y', 20 + 5 * bob)]},
                    'leg_FR': {'r': [('y', -72 + 14 * step), ('x', -12)]}}
        return fn
    clip(ao, 'dance_solo', 30, dance(False))
    clip(ao, 'dance_pair', 15, dance(True))


# ================================================================================================ THE MINOTAUR
#
# "Four heroes tall": 25 px to the horn tips, shoulders 8.4 wide (11 with the arms), horn span 10.4, rules radius 6.
# Shaggy dark-brown bull's head low between heavy shoulders, long face, pale pink muzzle with a brass ring, small red
# glowing eyes, pale horns out then up; bare leathery arms, fur torso and digitigrade legs, black hooves, a ragged
# loincloth on a wide belt; a long-hafted axe with a broad crescent blade in the right hand (skinned to hand_R).
# The level's boss, one at a time, so it gets an add's budget (12 bones) rather than a critter's.

MINO_MATS = {
    'fur': '#5e3c28', 'fur_dark': '#38221a', 'skin': '#a8744e', 'cloth': '#6a2c20', 'leather': '#2e1c12',
    'horn': '#e8dcc0', 'hoof': '#1a120c', 'nose': '#e0a898', 'brass': ('#c8a050', {'rough': 0.4, 'metal': 0.5}),
    'wood': '#8e6436', 'metal': ('#aeb4c0', {'rough': 0.4, 'metal': 0.6}), 'metal_dark': '#5a6070',
    'glow': ('#ff3a1a', {'emit': '#ff3a1a', 'strength': 4.0}), 'nostril': '#14100c',
}
FIST = Vector((3.3, -4.9, 11.7))


def crescent(k, hx, hy, zc, R=3.4, th=0.16):
    """The axe blade: a broad crescent in the XZ plane, its edge toward +X, bolted to the haft at (hx, hy)."""
    import bmesh
    n = 9
    prof = [(hx + 0.55, zc + 1.3)]
    for i in range(n):
        a = math.radians(78 - 156 * i / (n - 1))
        prof.append((hx + 0.5 + R * math.cos(a) * (1.0 if 0 < i < n - 1 else 1.05), zc + R * math.sin(a)))
    prof.append((hx + 0.55, zc - 1.3))
    bm = bmesh.new()
    a_ = [bm.verts.new((x, hy + th, z)) for x, z in prof]
    b_ = [bm.verts.new((x, hy - th, z)) for x, z in prof]
    m = len(prof)
    # fan each side from the middle of the haft edge so the concave shape triangulates cleanly
    ca = bm.verts.new((hx + 1.9, hy + th * 1.6, zc))
    cb = bm.verts.new((hx + 1.9, hy - th * 1.6, zc))
    for i in range(m):
        j = (i + 1) % m
        bm.faces.new([ca, a_[j], a_[i]])
        bm.faces.new([cb, b_[i], b_[j]])
        bm.faces.new([a_[i], a_[j], b_[j], b_[i]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return k._add(bm, 'metal', 'hand_R', flat=True)


def build_mino():
    bones = [
        ('root', (0, 0, 0), (0, 0, 1), None),
        ('hips', (0, 0, 9.0), (0, 0, 11.0), 'root'),
        ('chest', (0, 0, 11.6), (0, 0, 16.0), 'hips'),
        ('head', (0.3, 0, 17.6), (1.6, 0, 20.0), 'chest'),
    ]
    for sfx, s in (('L', 1), ('R', -1)):
        bones += [
            ('arm_' + sfx, (0, 4.4 * s, 16.3), (0.2, 4.8 * s, 12.4), 'chest'),
            ('hand_' + sfx, (0.2, 4.8 * s, 12.4), (3.3, 4.9 * s, 11.7), 'arm_' + sfx),
            ('leg_' + sfx, (0, 1.9 * s, 9.0), (0.9, 1.9 * s, 4.6), 'hips'),
            ('shin_' + sfx, (0.9, 1.9 * s, 4.6), (-0.1, 1.9 * s, 0.3), 'leg_' + sfx),
        ]
    ao = RK.make_armature('fen_mino', bones)
    k = RK.Kit(MINO_MATS)
    # hips: loincloth over a fur pelvis, wide belt with a brass boss
    k.ball((0, 0, 9.6), (2.2, 2.9, 1.9), 'fur', 'hips', seg=(6, 3))
    k.tube((0, 0, 10.4), (0, 0, 6.8), 2.75, 2.95, 'cloth', 'hips', seg=8, squash=(0.82, 1.0), caps=False)
    k.box((2.3, 0, 7.4), (0.18, 1.3, 1.9), 'cloth', 'hips', rot=(0, -6, 0))
    k.tube((0, 0, 9.9), (0, 0, 10.9), 2.85, 2.8, 'leather', 'hips', seg=8, squash=(0.84, 1.0), caps=False)
    k.ball((2.4, 0, 10.4), (0.3, 0.6, 0.6), 'brass', 'hips', seg=(4, 3))
    # torso: belly, deep chest, the shoulder bar
    k.ball((0.2, 0, 11.6), (2.3, 3.0, 2.0), 'fur', 'hips', seg=(8, 5))
    k.ball((0.1, 0, 14.0), (2.7, 3.8, 3.0), 'fur', 'chest', seg=(10, 6))
    k.ball((-0.2, 0, 16.0), (2.4, 4.4, 1.9), 'fur', 'chest', seg=(10, 5))
    # mane down the neck and between the shoulders
    k.ball((-1.1, 0, 18.3), (1.7, 2.5, 1.9), 'fur_dark', 'chest', seg=(6, 4))
    k.ball((-1.7, 0, 16.2), (1.2, 2.3, 1.7), 'fur_dark', 'chest', seg=(6, 3))
    k.ball((1.3, 0, 16.2), (1.3, 2.0, 1.3), 'fur_dark', 'chest', seg=(6, 3))     # chest ruff
    # head: skull, long face, muzzle with a ring, brow, red eyes, ears, horns
    k.ball((0.6, 0, 19.7), (2.3, 2.25, 2.1), 'fur', 'head', seg=(8, 5))
    k.tube((1.2, 0, 19.3), (3.5, 0, 18.1), 1.9, 1.45, 'fur', 'head', seg=8, caps=False)
    k.ball((3.8, 0, 17.95), (1.25, 1.5, 1.15), 'nose', 'head', seg=(6, 4))
    k.tube((4.55, -0.13, 17.0), (4.55, 0.13, 17.0), 0.6, 0.6, 'brass', 'head', seg=6, caps=False)
    k.ball((2.1, 0, 20.55), (1.0, 2.1, 0.6), 'fur_dark', 'head', rot=(0, 20, 0), seg=(6, 3))
    k.ball((-0.2, 0, 21.5), (1.5, 1.5, 0.9), 'fur_dark', 'head', seg=(6, 3))     # forelock
    for s in (1, -1):
        k.ball((2.55, 1.2 * s, 19.75), (0.46, 0.55, 0.5), 'glow', 'head', seg=(4, 3))
        k.ball((4.75, 0.55 * s, 18.1), (0.15, 0.22, 0.2), 'nostril', 'head', seg=(6, 4))
        k.ball((-0.1, 2.7 * s, 20.1), (0.5, 1.1, 0.55), 'fur', 'head', rot=(-25 * s, 0, 0), seg=(4, 3))
        k.tube((0.4, 1.8 * s, 20.9), (0.5, 4.3 * s, 21.4), 0.95, 0.82, 'horn', 'head', seg=6, caps=False)
        k.tube((0.5, 4.2 * s, 21.3), (0.9, 5.0 * s, 23.2), 0.82, 0.55, 'horn', 'head', seg=6, caps=False)
        k.cone((0.9, 5.0 * s, 23.1), (1.5, 5.2 * s, 25.0), 0.55, 'horn', 'head', seg=6)
    # arms: bare skin, heavy forearms, leather bracers, fists
    for sfx, s in (('L', 1), ('R', -1)):
        a, h = 'arm_' + sfx, 'hand_' + sfx
        k.ball((0, 4.4 * s, 16.2), (1.8, 1.7, 1.8), 'skin', a, seg=(6, 4))
        k.tube((0, 4.4 * s, 16.2), (0.2, 4.8 * s, 12.5), 1.5, 1.3, 'skin', a, seg=7, caps=False)
        k.ball((0.2, 4.8 * s, 12.4), 1.32, 'skin', h, seg=(6, 3))
        k.tube((0.2, 4.8 * s, 12.4), (2.8, 4.9 * s, 11.8), 1.3, 1.15, 'skin', h, seg=7, caps=False)
        k.tube((1.3, 4.85 * s, 12.15), (2.6, 4.9 * s, 11.85), 1.36, 1.28, 'leather', h, seg=7, caps=False)
        k.ball((3.3, 4.9 * s, 11.7), (1.2, 1.15, 1.2), 'skin', h, seg=(6, 4))
    # legs: digitigrade fur legs, black hooves
    for sfx, s in (('L', 1), ('R', -1)):
        lg, sh = 'leg_' + sfx, 'shin_' + sfx
        y = 1.9 * s
        k.tube((0, y, 9.3), (0.9, y, 4.6), 1.95, 1.35, 'fur', lg, seg=7, caps=False)
        k.ball((0.9, y, 4.6), 1.35, 'fur', sh, seg=(6, 3))
        k.tube((0.9, y, 4.6), (-0.15, y, 1.1), 1.3, 0.9, 'fur', sh, seg=7, caps=False)
        k.tube((0.0, y, 1.1), (0.35, y, 0.0), 0.95, 1.25, 'hoof', sh, seg=7)
    # tail
    k.tube((-2.0, 0, 9.6), (-3.5, 0, 5.6), 0.35, 0.25, 'fur', 'hips', seg=4, caps=False)
    k.ball((-3.6, 0, 5.1), (0.5, 0.5, 0.85), 'fur_dark', 'hips', seg=(6, 3))
    # the axe, held upright in the right fist: haft 15 long, iron collar, crescent blade forward, back spike
    hx, hy = FIST.x, FIST.y
    k.tube((hx, hy, 9.4), (hx, hy, 24.4), 0.5, 0.5, 'wood', 'hand_R', seg=6)
    k.tube((hx, hy, 20.6), (hx, hy, 23.8), 0.78, 0.78, 'metal_dark', 'hand_R', seg=6)
    crescent(k, hx, hy, 22.2)
    k.cone((hx - 0.6, hy, 22.2), (hx - 2.6, hy, 22.5), 0.75, 'metal', 'hand_R', seg=4, squash=(0.4, 1.0))
    k.ball((hx, hy, 9.3), 0.65, 'brass', 'hand_R', seg=(4, 3))
    me_ob = RK.skin('fen_mino', k, ao)
    hand = RK.marker('hand', ao, 'hand_R', FIST)
    mino_clips(ao)
    RK.report('fen_mino', ao, me_ob)
    return ao, me_ob, hand


def mino_clips(ao):
    def idle(t):
        b = S(t)
        return {'chest': {'r': [('y', 3 + 1.5 * b)], 't': (0, 0, 0.12 * b)},
                'head': {'r': [('y', 4 - 2 * b), ('z', 5 * S(t, 0.3))]},
                'arm_L': {'r': [('x', 6 + 2 * b)]}, 'arm_R': {'r': [('x', -5 - 2 * b)]},
                'hand_L': {'r': [('y', -12)]}}
    clip(ao, 'idle', 60, idle)

    def legs(t, amp, lift, lean=0.0, ph=0.0):
        out = {}
        for sfx, p in (('L', ph), ('R', ph + 0.5)):
            out['leg_' + sfx] = {'r': [('y', -lean - amp * S(t, p))]}
            out['shin_' + sfx] = {'r': [('y', lift * max(0, C(t, p)) + amp * 0.3 * max(0, -S(t, p)))]}
        return out

    # walk: a heavy stride, 0.8 s per cycle, ~13.5 px per cycle (authored for 17 px/s)
    def walk(t):
        out = legs(t, 22, 34)
        out.update({
            'root': {'t': (0, 0, -0.3 * abs(S(t)))},
            'hips': {'r': [('z', 6 * S(t)), ('x', 3 * S(t))]},
            'chest': {'r': [('y', 7), ('z', -12 * S(t))]},
            'head': {'r': [('y', 3 * S(t * 2)), ('z', 6 * S(t))]},
            'arm_L': {'r': [('y', 26 * S(t)), ('x', 6)]}, 'hand_L': {'r': [('y', -14 - 10 * S(t))]},
            'arm_R': {'r': [('y', -6 * S(t)), ('x', -5)]},
        })
        return out
    clip(ao, 'walk', 24, walk)

    # charge: head down, horns first, the axe trailing; 0.33 s per cycle (the rules run him at 125 px/s)
    def charge(t):
        out = legs(t, 42, 60, lean=18)
        out.update({
            'root': {'t': (0.6, 0, -1.3 + 0.5 * abs(S(t)))},
            'hips': {'r': [('y', 18)]},
            'chest': {'r': [('y', 22), ('z', -8 * S(t))]},
            'head': {'r': [('y', 30)]},
            'arm_L': {'r': [('y', 20 + 30 * S(t)), ('x', 14)]}, 'hand_L': {'r': [('y', -50)]},
            'arm_R': {'r': [('y', 36), ('x', -12)]}, 'hand_R': {'r': [('y', 28)]},
        })
        return out
    clip(ao, 'charge', 10, charge)
    clip(ao, 'run', 10, charge)

    # wind: pawing the ground before the charge (0.8 s loop): crouched, horns lowered, the left hoof scraping back
    def wind(t):
        paw = S(t * 2)
        return {
            'root': {'t': (0, 0, -1.3)},
            'hips': {'r': [('y', 16)]},
            'chest': {'r': [('y', 26 + 3 * S(t * 4))], 't': (0, 0, 0.1 * S(t * 4))},
            'head': {'r': [('y', 30 + 4 * paw)]},
            'leg_R': {'r': [('y', -34)]}, 'shin_R': {'r': [('y', 30)]},
            'leg_L': {'r': [('y', -30 - 26 * paw)]}, 'shin_L': {'r': [('y', 22 + 40 * max(0, C(t * 2)))]},
            'arm_L': {'r': [('y', 24), ('x', 18)]}, 'hand_L': {'r': [('y', -40)]},
            'arm_R': {'r': [('y', 30), ('x', -14)]}, 'hand_R': {'r': [('y', 20)]},
        }
    clip(ao, 'wind', 24, wind)

    base = idle(0)

    # swing (0.5 s, the blow lands at 0.22 s = frame 6.6): axe back, over the top, down, through, recover
    back = {'chest': {'r': [('y', -12), ('z', -22)]}, 'head': {'r': [('y', -6)]},
            'arm_R': {'r': [('y', -172), ('x', -8)]}, 'hand_R': {'r': [('y', 32)]},
            'arm_L': {'r': [('y', -40), ('x', 10)]}, 'hand_L': {'r': [('y', -30)]},
            'leg_L': {'r': [('y', -8)]}}
    over = {'chest': {'r': [('y', -4), ('z', -10)]}, 'head': {'r': [('y', 0)]},
            'arm_R': {'r': [('y', -140), ('x', -6)]}, 'hand_R': {'r': [('y', 62)]},
            'arm_L': {'r': [('y', -20), ('x', 10)]}, 'hand_L': {'r': [('y', -30)]},
            'root': {'t': (0.5, 0, -0.2)}, 'leg_L': {'r': [('y', -16)]}, 'leg_R': {'r': [('y', 8)]}}
    down = {'root': {'t': (1.4, 0, -0.9)}, 'hips': {'r': [('y', 10)]},
            'chest': {'r': [('y', 32), ('z', 18)]}, 'head': {'r': [('y', 6)]},
            'arm_R': {'r': [('y', -22), ('x', -4)]}, 'hand_R': {'r': [('y', 86)]},
            'arm_L': {'r': [('y', 40), ('x', 16)]}, 'hand_L': {'r': [('y', -40)]},
            'leg_L': {'r': [('y', -34)]}, 'shin_L': {'r': [('y', 16)]}, 'leg_R': {'r': [('y', 8)]}, 'shin_R': {'r': [('y', 10)]}}
    thru = merge(down, {'chest': {'r': [('y', 6), ('z', 8)]}, 'arm_R': {'r': [('y', 26)]}, 'hand_R': {'r': [('y', 8)]}})
    clip(ao, 'swing', 15, [(0, base), (3, back), (5, over), (7, down), (11, thru), (15, base)], loop=False)

    # roar (0.6 s raise + 0.6 s held, shaking): axe overhead, head thrown back, both arms up
    def roar(t):
        up = ease(t / 0.5)
        dip = math.sin(min(1.0, t / 0.5) * math.pi) * (1 - up) * 2
        sh = S(t * 9) * (1 if t > 0.5 else 0)
        return {
            'root': {'t': (0, 0, -0.8 * dip - 0.2 * up)},
            'hips': {'r': [('y', -4 * up)]},
            'chest': {'r': [('y', 3 + 16 * dip - 16 * up + 1.5 * sh)]},
            'head': {'r': [('y', 4 + 14 * dip - 40 * up + 3 * sh)]},
            'arm_R': {'r': [('y', -160 * up), ('x', -5 - 14 * up)]}, 'hand_R': {'r': [('y', 68 * up + 3 * sh)]},
            'arm_L': {'r': [('y', -150 * up), ('x', 6 + 22 * up)]}, 'hand_L': {'r': [('y', -12 - 40 * up - 4 * sh)]},
            'leg_L': {'r': [('x', 8 * up), ('y', -6 * up)]}, 'leg_R': {'r': [('x', -8 * up), ('y', 6 * up)]},
        }
    clip(ao, 'roar', 36, roar, loop=False)

    # laugh (the gloat when the boss is dead): head back, belly shaking, the free fist on the hip
    def laugh(t):
        h = S(t * 2)
        return {
            'root': {'t': (0, 0, 0.25 * abs(h) - 0.2)},
            'chest': {'r': [('y', -10 + 5 * h)], 't': (0, 0, 0.2 * h)},
            'head': {'r': [('y', -30 + 9 * h)]},
            'arm_L': {'r': [('x', 34), ('y', 10)], 't': (0, 0, 0.3 * h)}, 'hand_L': {'r': [('x', -80), ('y', -20)]},
            'arm_R': {'r': [('x', -8 - 3 * h)], 't': (0, 0, 0.3 * h)},
        }
    clip(ao, 'laugh', 20, laugh)

    # death: staggers, drops to his knees and slumps over the axe (the engine melts him into the swamp from here)
    stag = {'root': {'t': (-0.8, 0, -0.3)}, 'chest': {'r': [('y', -14), ('z', 10)]}, 'head': {'r': [('y', -24)]},
            'arm_L': {'r': [('y', -30), ('x', 30)]}, 'arm_R': {'r': [('y', 14), ('x', -10)]},
            'leg_R': {'r': [('y', 14)]}}
    knees = {'root': {'t': (0, 0, -5.4)}, 'hips': {'r': [('y', 8)]},
             'leg_L': {'r': [('y', -56)]}, 'shin_L': {'r': [('y', 116)]},
             'leg_R': {'r': [('y', -48)]}, 'shin_R': {'r': [('y', 108)]},
             'chest': {'r': [('y', 14)]}, 'head': {'r': [('y', 26)]},
             'arm_L': {'r': [('y', -10), ('x', 10)]}, 'arm_R': {'r': [('y', -20), ('x', -8)]}, 'hand_R': {'r': [('y', 14)]}}
    slump = merge(knees, {'root': {'t': (0, 0, -0.3)}, 'chest': {'r': [('y', 30)]}, 'head': {'r': [('y', 22)]},
                          'arm_L': {'r': [('y', -26)]}, 'arm_R': {'r': [('y', -22)]}, 'hand_R': {'r': [('y', 10)]}})
    clip(ao, 'death', 36, [(0, base), (8, stag), (20, knees), (30, slump), (36, slump)], loop=False)


# ================================================================================================ stills + previews

def baked(ao, me_ob, clip_name, frame, name, coll):
    """The skinned mesh frozen at a clip frame, as a plain mesh object (for staged preview scenes)."""
    ao.animation_data_create()
    ao.animation_data.action = ACTS[ao.name][clip_name]
    bpy.context.scene.frame_set(int(frame))
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(me_ob.evaluated_get(dg))
    ob = bpy.data.objects.new(name, me)
    (coll or bpy.context.scene.collection).objects.link(ob)
    return ob


def build_static(coll=None):
    out = {}
    ao, me = build_steer()
    for nm, cl, f in (('steer_walk', 'walk', 4), ('steer_dance', 'dance_pair', 3), ('steer_death', 'death', 9)):
        out[nm] = baked(ao, me, cl, f, nm, coll)
    bpy.data.objects.remove(me)
    bpy.data.objects.remove(ao)
    for m in {s_.material for o in out.values() for s_ in o.material_slots}:
        m.name = 'steer_' + m.name          # the Minotaur reuses role names with other colours (stills only)
    ao, me, hand = build_mino()
    for nm, cl, f in (('mino_idle', 'idle', 0), ('mino_swing', 'swing', 7), ('mino_roar', 'roar', 24)):
        out[nm] = baked(ao, me, cl, f, nm, coll)
    for o in (me, hand, ao):
        bpy.data.objects.remove(o)
    return out


def sheet(path, ao, cam, c, shots, cols, elev, dist=60.0):
    fns = []
    for clip_name, frame, yaw in shots:
        def fn(clip_name=clip_name, frame=frame, yaw=yaw):
            ao.animation_data.action = ACTS[ao.name][clip_name]
            bpy.context.scene.frame_set(int(frame))
            RK.aim(cam, c, yaw, elev, dist)
        fns.append(fn)
    RK.render_sheet(path, fns, cols)


def preview(name, ao, me_ob, size, center, poses, out):
    os.makedirs(out, exist_ok=True)
    RK.toon_preview([me_ob])
    cam, c, _ = RK.preview_setup(size, center, res=400)
    ao.animation_data_create()
    # turnaround at a low angle, then the game's 52 degrees from the south (the model faces screen right)
    sheet(os.path.join(out, name + '_turn.png'), ao, cam, c,
          [('idle', 0, y) for y in (-90, 0, 90, 180)] + [('idle', 0, -60)], 5, 18)
    sheet(os.path.join(out, name + '_poses.png'), ao, cam, c, [(cl, f, -65) for cl, f in poses], 6, 52)


def main():
    only = set((arg('--only') or 'steer,mino').split(','))
    out = arg('--preview')
    out = os.path.abspath(out) if out else None
    if 'steer' in only:
        RK.reset()
        ao, me = build_steer()
        RK.export(os.path.join(ASSETS, 'critter_fen_steer.glb'), [ao, me])
        if out:
            preview('fen_steer', ao, me, 15, (0.5, 0, 4.2), [
                ('idle', 0), ('walk', 0), ('walk', 5), ('walk', 9), ('walk', 14), ('run', 3),
                ('run', 8), ('death', 3), ('death', 9), ('dance_solo', 0), ('dance_solo', 8), ('dance_pair', 4)], out)
    if 'mino' in only:
        RK.reset()
        ao, me, hand = build_mino()
        RK.export(os.path.join(ASSETS, 'critter_fen_mino.glb'), [ao, me, hand])
        if out:
            preview('fen_mino', ao, me, 34, (1.0, 0, 12.0), [
                ('idle', 0), ('walk', 0), ('walk', 6), ('walk', 12), ('walk', 18), ('charge', 2),
                ('charge', 7), ('wind', 3), ('wind', 9), ('swing', 3), ('swing', 5), ('swing', 7),
                ('swing', 11), ('roar', 8), ('roar', 24), ('laugh', 5), ('death', 20), ('death', 36)], out)
    for k_, v in RK.CLIPS.items():
        print('[fen] clips', k_, [(n, f, round(f / RK.FPS, 2), 'loop' if lp else 'once') for n, f, lp in v])


if __name__ == '__main__':
    main()
