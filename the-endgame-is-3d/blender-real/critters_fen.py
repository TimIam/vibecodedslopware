# The Endgame is 3D, real look (docs/SPEC-REAL.md): the fen's two creatures (Level 8), the stylized-realism twins of
# blender/critters_fen.py: critter_fen_steer.glb (the Suicide Steer) and critter_fen_mino.glb (the Minotaur). The
# same armatures, bone names, clip names and lengths, hit frames, origins, facing, sizes and the `hand` empty.
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender-real/critters_fen.py [-- [--only steer,mino] [--preview <dir>]
#                                                                   [--stage <dir>] [--no-install]]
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


# ================================================================================================ THE SUICIDE STEER
#
# A small, thick-necked black-and-white steer with a black head, a white rim to its staring eyes, stubby wide horns,
# and a powder keg strapped across its back with a lit fuse (it says "this one explodes" at a glance). 11 long,
# 5.9 at the hump, 8 to the spark; rules radius 3.5.

STEER_PAL = {
    'fur': '#d0c8b4', 'fur_spot': '#2a2522', 'horn': '#cbbd98', 'nose': '#b3857c', 'skin_udder': '#c79a8c', 'hoof': '#34271f',
    'ear_in': '#7c5f56', 'nostril': '#1c1412', 'eye': '#14100c', 'sclera': '#d9d4c8',
    'wood_keg': '#7a5a38', 'paint_red': '#9a3527', 'bomb': '#4a4f58', 'bomb_band': '#3d4350', 'leather': '#5e3c24',
    'fuse': '#5a4630', 'spark': ('#ffd24a', {'emit': '#ffb02a', 'emit_strength': 3.0}),
}
STEER_LX = 0.92
STEER_OX = 0.41
STEER_HORNS = [(-0.04, 0.42, 0.00, 0.21), (-0.02, 0.84, 0.06, 0.195), (0.06, 1.20, 0.22, 0.16), (0.20, 1.42, 0.50, 0.10), (0.32, 1.46, 0.80, 0.0)]
STEER_HIP = (-3.0, 3.95)     # the hind legs swing from here (the cow's own units, before the shift)


def build_steer():
    fx = lambda x: (x + 0.5) * STEER_LX - 0.5 + STEER_OX
    dF, dH = fx(2.1) - 2.1, fx(-3.0) + 3.0
    bones = [('root', (0, 0, 0), (0, 0, 1), None),
             ('body', (-1.0, 0, 4.0), (1.0, 0, 4.0), 'root'),
             ('head', (2.75 + dF, 0, 4.60), (4.6 + dF, 0, 5.2), 'body'),
             ('tail', (-4.3 + dH, 0, 5.5), (-4.75 + dH, 0, 3.0), 'body')]
    for n, x, z in (('FL', 2.1 + dF, 3.55), ('FR', 2.1 + dF, 3.55), ('HL', -3.0 + dH, 3.95), ('HR', -3.0 + dH, 3.95)):
        y = COW_LEG_Y * (1 if n[1] == 'L' else -1)
        bones.append(('leg_' + n, (x, y, z), (x, y, 0.1), 'body'))
    ao = make_armature('fen_steer', bones)
    k = Kit(STEER_PAL)
    spot = blotch(seed=8.1, sx=0.36, sy=0.40, sz=0.44, bias=0.0)

    def patch(co):
        return spot(co) - 0.4 * (1 - sstep((co.z - 2.3) / 0.9)) + 0.5 * sstep((co.x - 2.6 - dF) / 0.8)     # the neck goes black
    W = {'trunk': 'body', 'neck': ['body', 'head'], 'neck_joint': (0.18, 0.22), 'head': 'head', 'tail': 'tail', 'tail_from': 'body',
         'leg': {n: ('leg_' + n, 'body') for n in ('FL', 'FR', 'HL', 'HR')}}
    B = Bovine(k, W, ox=STEER_OX, lx=STEER_LX, coat='fur', patch=('fur_spot', patch), head='fur_spot', forelock='fur_spot',
               switch='fur_spot', sock='fur_spot', sock_z=1.9, muzzle='nose', sclera='sclera', eye_hi=None, horns=STEER_HORNS,
               neck_k=1.22, hump=0.30, head_k=1.06, udder_k=0.62, dewlap=1.2)
    B.build()
    T = B.trunk

    # ---- the keg: oak staves, three iron hoops, a band of red paint, lying along the spine in a leather harness
    kx0, kx1 = fx(-1.75), fx(0.55)
    kz = max(T.at(x)[0] + T.at(x)[1] for x in (kx0, (kx0 + kx1) / 2, kx1)) + 0.60
    xs = [kx0 + (kx1 - kx0) * u for u in (0.0, 0.03, 0.5, 0.97, 1.0)]
    rr = [0.66, 0.72, 0.90, 0.72, 0.66]
    stave = lambda co: 0.86 + 0.14 * (0.5 + 0.5 * math.sin(math.atan2(co.z - kz, co.y) * 7.0))
    k.tube([(x, 0, kz) for x in xs], rr, 'wood_keg', 'body', n=10, ref=Z, cap0='flat', cap1='flat', sharp=38, tint=stave)
    for u, r, w_ in ((0.10, 0.775, 0.10), (0.50, 0.915, 0.12), (0.90, 0.775, 0.10)):
        x = kx0 + (kx1 - kx0) * u
        k.tube([(x - w_, 0, kz), (x + w_, 0, kz)], [r, r], 'bomb_band', 'body', n=10, ref=Z, cap0=None, cap1=None, closed=False, cull=False, sharp=40)
    for u0, u1 in ((0.58, 0.80),):
        k.tube([(kx0 + (kx1 - kx0) * u0, 0, kz), (kx0 + (kx1 - kx0) * u1, 0, kz)], [0.905, 0.875], 'paint_red', 'body', n=10, ref=Z,
               cap0=None, cap1=None, closed=False, cull=False)
    # the harness: a girth round the barrel of the steer, two straps over the keg
    for u in (0.30, 0.70):
        x = kx0 + (kx1 - kx0) * u
        k.loft([T.ring(x - 0.13, off=0.045), T.ring(x + 0.13, off=0.045)], 'leather', 'body', None, None, closed=False, cull=False, sharp=50)
        k.tube([(x - 0.10, 0, kz), (x + 0.10, 0, kz)], [0.93, 0.93], 'leather', 'body', n=10, ref=Z, cap0=None, cap1=None, closed=False,
               cull=False, sharp=40)
    # the bung, the fuse and its spark
    bx = kx0 + (kx1 - kx0) * 0.5
    k.limb([((bx, 0, kz + 0.86), 0.17, 0.17), ((bx, 0, kz + 1.0), 0.15, 0.15)], 'bomb', 'body', n=6, cap0=None, cap1='flat', sharp=40)
    fz = kz + 1.0
    fuse = [V((bx, 0, fz - 0.05)), V((bx + 0.05, 0.03, fz + 0.25)), V((bx + 0.20, 0.10, fz + 0.50)), V((bx + 0.42, 0.18, fz + 0.66))]
    k.tube(fuse, [0.055, 0.05, 0.045, 0.04], 'fuse', 'body', n=4, ref=Y)
    sp = fuse[-1] + V((0.06, 0.02, 0.06))
    k.ball(sp, 0.17, 'spark', 'body', seg=(5, 3), cull=False)
    for d in ((1, 0.2, 0.6), (-0.5, 0.8, 0.5), (0.2, -0.9, 0.3), (-0.6, -0.3, 0.7)):
        d = V(d).normalized()
        k.lock([sp + d * 0.08, sp + d * 0.24, sp + d * 0.40], 0.045, 0.045, 'spark', 'body', n=3, ref=d.orthogonal(), cull=False)
    me_ob = assemble('fen_steer', k, ao, grade=bovine_grade(), ao_dist=2.6, ao_strength=0.62)
    steer_clips(ao, me_ob, dF, dH)
    report('fen_steer', ao, me_ob)
    return ao, me_ob


def steer_clips(ao, me_ob, dF, dH):
    HOOF = {}
    for n in ('FL', 'FR', 'HL', 'HR'):
        y = COW_LEG_Y * (1 if n[1] == 'L' else -1)
        hx = COW_HOOF_X[n[0]] + (dF if n[0] == 'F' else dH)
        HOOF[n + 't'] = ('leg_' + n, (hx + 0.42, y, 0.0))
        HOOF[n + 'h'] = ('leg_' + n, (hx - 0.26, y, 0.0))
    HIND = {k_: v for k_, v in HOOF.items() if k_[0] == 'H'}
    hipx, hipz = STEER_HIP[0] + dH, STEER_HIP[1]

    def idle(t):
        return {'body': {'t': (0, 0, 0.04 * S(t * 2)), 'r': [('x', 0.8 * S(t))]},
                'head': {'r': [('y', 6 + 5 * S(t)), ('z', 8 * S(t, 0.2))]},
                'tail': {'r': [('x', 22 * S(t * 2)), ('y', 4)]}}
    clip(ao, 'idle', 60, idle)

    # walk: a short-striding, head-low plod, 0.6 s a cycle (authored for 9 px/s)
    PH = {'HL': 0.0, 'FL': 0.25, 'HR': 0.5, 'FR': 0.75}
    DUTY = 0.62

    def walk(t):
        sup = support(t, PH, DUTY)
        sway = (sup['HL'] + sup['FL']) - (sup['HR'] + sup['FR'])
        out = {'body': {'r': [('x', -2.0 * sway), ('y', 1.5 * S(t * 2)), ('z', 2.5 * S(t, 0.12))], 't': (0, 0.10 * sway, 0)},
               'head': {'r': [('y', 12 + 6 * S(t * 2, 0.05)), ('z', -3 * S(t, 0.12))]},
               'tail': {'r': [('x', 14 * S(t)), ('y', 6)]}}
        out.update(gait(t, PH, DUTY, 18, -18, 0.36))
        return stand(ao, out, HOOF)
    clip(ao, 'walk', 18, walk)

    # run: head down, bounding, 0.4 s a cycle (authored for 17 px/s)
    RP = {'HL': 0.0, 'HR': 0.10, 'FL': 0.46, 'FR': 0.56}

    def run(t):
        out = {'body': {'r': [('y', 6 * S(t, 0.13))]},
               'head': {'r': [('y', 24 - 6 * S(t, 0.35))]}, 'tail': {'r': [('y', -52 + 10 * S(t)), ('x', 8 * S(t * 2))]}}
        out.update(gait(t, RP, 0.36, 33, -33, 0.55))
        return stand(ao, out, HOOF, 0.22 * max(0.0, S(t, 0.62)) + 0.1 * max(0.0, S(t, 0.12)))
    clip(ao, 'run', 12, run)

    # death: there is no corpse (it explodes). A 0.3 s tell: it digs in, then swells and goes rigid.
    base = idle(0)
    dig = {'root': {'t': (0, 0, -0.3)}, 'body': {'s': 0.94}, 'head': {'r': [('y', 24)]},
           'leg_FL': {'r': [('y', -14)]}, 'leg_FR': {'r': [('y', -14)]}, 'leg_HL': {'r': [('y', 14)]}, 'leg_HR': {'r': [('y', 14)]}}
    swell = {'root': {'t': (0, 0, 0.5)}, 'body': {'s': 1.38}, 'head': {'r': [('y', -30)], 's': 1.1},
             'tail': {'r': [('y', -100)]},
             'leg_FL': {'r': [('y', -30), ('x', 24)]}, 'leg_FR': {'r': [('y', -30), ('x', -24)]},
             'leg_HL': {'r': [('y', 30), ('x', 24)]}, 'leg_HR': {'r': [('y', 30), ('x', -24)]}}
    clip(ao, 'death', 9, [(0, base), (3, dig), (9, swell)], loop=False)

    # the dance (boss dead): reared up on the hind legs, the near (right) foreleg flung up over the horns, the far
    # (left) foreleg held straight out to meet a partner's hoof 12 px away.
    def upright(theta, xf=0.0):
        """The root for a steer reared up by theta degrees (negative = nose up), its hind hooves under x = xf."""
        th = math.radians(theta)
        x = hipx * math.cos(th) + hipz * math.sin(th)
        z = -hipx * math.sin(th) + hipz * math.cos(th)
        return {'r': [('y', theta)], 't': (xf - x, 0, hipz - z)}

    def dance(pair):
        th = -64 if pair else -70

        def fn(t):
            bob = abs(S(t * (1 if pair else 2)))
            sway = 0 if pair else S(t)
            r = upright(th + 3 * sway, 1.0 if pair else 0.0)
            r['t'] = (r['t'][0] + 0.6 * sway, 0, r['t'][2] + 0.35 * bob)
            step = S(t * (1 if pair else 2))
            sp = {'root': r,
                  'body': {'r': [('x', 4 * sway)]},
                  'head': {'r': [('y', 52 + 6 * bob), ('x', 10 * step)]},
                  'tail': {'r': [('x', 30 * step), ('y', 40)]},
                  'leg_HL': {'r': [('y', -th + 9 * step)], 't': (0, 0, 0.3 * max(0, step))},
                  'leg_HR': {'r': [('y', -th - 9 * step)], 't': (0, 0, 0.3 * max(0, -step))},
                  'leg_FL': {'r': [('y', 20 + 5 * bob)]},
                  'leg_FR': {'r': [('y', -72 + 14 * step), ('x', -12)]}}
            return stand(ao, sp, HIND, 0.3 * bob)
        return fn
    clip(ao, 'dance_solo', 30, dance(False))
    clip(ao, 'dance_pair', 15, dance(True))


# ================================================================================================ THE MINOTAUR
#
# "Four heroes tall": 25 to the horn tips, shoulders 9 wide (11.6 with the arms), horn span 10.4, rules radius 6.
# A bull's head carried low between mountainous shoulders: a long heavy face, a wet nose with a brass ring, small
# burning eyes under a shelf of brow, pale horns sweeping out and up. A mane of dark shag over the neck, the
# shoulders and down the spine; a deep furred chest and belly; bare leathery arms with studded bracers; a ragged
# loincloth on a broad belt; the hind legs of a bull on black cloven hooves; a tufted tail. In his right fist a
# long-hafted axe with one broad crescent blade (skinned to hand_R; the empty `hand` marks the fist).
# The rig is the toon's, bone for bone at the same rest positions, so the toon's nine clips are used as written
# (walk, charge, run and wind are fitted to the ground).

MINO_PAL = {
    # (the coat, hide, cloth and leather are the colours fen.js MINO_TINT asks for: he is met in the half dark)
    'fur': '#86583a', 'fur_dark': '#523426', 'skin': '#b98460', 'cloth': '#983a2c', 'leather': '#664228', 'horn': '#d2c5a2',
    'hoof': '#2a1f18', 'nose': '#b0867a', 'nostril': '#1a100c', 'ear_in': '#7a5446', 'brass': '#b08c48',
    'wood': '#6e4c2c', 'metal': '#8a9098', 'metal_dark': '#4a4f58', 'tooth': '#cfc6ac',
    'glow': ('#ff3a1a', {'emit': '#ff3a1a', 'emit_strength': 4.0}),
}
FIST = V((3.3, -4.9, 11.7))
# the trunk, crotch to the root of the neck: (z, centre x, half depth, half width)
MINO_TORSO = [
    (7.90, 0.00, 1.20, 1.90),
    (8.60, 0.00, 1.95, 2.75),
    (9.40, 0.00, 2.15, 3.00),        # the hips
    (10.40, 0.05, 2.05, 2.78),       # the waist
    (11.60, 0.20, 2.30, 2.95),       # the belly
    (13.00, 0.25, 2.70, 3.55),       # the ribs
    (14.50, 0.25, 3.05, 4.20),       # the chest
    (15.80, 0.00, 2.80, 4.50),       # the shoulders
    (16.90, -0.35, 2.35, 3.70),      # the yoke of muscle behind the neck
    (17.90, -0.55, 1.90, 2.60),
    (18.70, -0.60, 1.20, 1.60),
]
MINO_HEAD_A = (0.05, 0, 20.35)
MINO_HEAD_T = (0.80, 0, -0.60)
MINO_HEAD = [
    (-0.70, 0.90, 0.75, 0.95),
    (0.00, 1.95, 1.30, 1.75),        # the poll: a broad flat brow
    (0.90, 2.15, 1.42, 2.35),        # the eyes, the deep jaw
    (2.00, 1.78, 1.22, 2.05),
    (3.10, 1.36, 1.05, 1.52),        # the bridge of the nose
    (4.00, 1.30, 1.00, 1.26),
    (4.70, 1.46, 1.00, 1.20),        # the muzzle flares
    (5.20, 1.30, 0.86, 1.04),
    (5.52, 0.72, 0.44, 0.58),
]


class Column:
    """A body standing along +Z: rows = [(z, centre x, half depth, half width)]."""

    def __init__(self, rows, p=2.3, n=14):
        self.rows, self.p, self.n = rows, p, n

    def ring(self, z, n=None, off=0.0, a0=None, a1=None):
        """Angles: 0 = the front, 90 = its left, 180 = the back."""
        cx, rx, ry = crom(self.rows, z)
        return ring((cx, 0, z), X, Y, rx + off, ry + off, n=n or self.n, p=self.p, a0=a0, a1=a1)

    def pt(self, z, a, off=0.0):
        return self.ring(z, n=2, off=off, a0=a, a1=a)[0]

    def nrm(self, z, a):
        return (self.pt(z, a, 0.3) - self.pt(z, a, 0.0)).normalized()


def shag(k, b, nn, d, L, m, w, width=0.55, thick=0.22, lift=0.35, tint=None, n=4):
    """One lock of long coat from b (on a surface whose normal is nn) hanging or streaming along d."""
    b, nn, d = V(b), V(nn).normalized(), V(d).normalized()
    pts = [b - nn * (0.25 * lift), b + nn * lift + d * (0.28 * L), b + nn * (lift * 1.1) + d * (0.68 * L), b + nn * (lift * 0.45) + d * L]
    return k.lock(pts, width, thick, m, w, n=n, ref=nn, tint=tint)


def crescent(k, hx, hy, zc, R=3.5, th=0.24):
    """The axe blade: a broad crescent in the XZ plane, its edge toward +X, thick at the haft and ground to an edge."""
    n = 9
    root = [(hx + 0.30 + 0.25 * math.sin(math.pi * i / (n - 1)), zc + 1.55 - 3.1 * i / (n - 1)) for i in range(n)]
    mid = []
    edge = []
    for i in range(n):
        a = math.radians(80 - 160 * i / (n - 1))
        edge.append((hx + 0.45 + R * math.cos(a) * (1.0 if 0 < i < n - 1 else 1.06), zc + R * math.sin(a) * 1.02))
        mid.append((hx + 0.40 + R * 0.72 * math.cos(a), zc + R * 0.80 * math.sin(a)))
    bm = bmesh.new()
    rows = []
    for prof, t in ((root, th), (mid, th * 0.55), (edge, 0.0)):
        if t > 0:
            rows.append(([bm.verts.new((x, hy + t, z)) for x, z in prof], [bm.verts.new((x, hy - t, z)) for x, z in prof]))
        else:
            vs = [bm.verts.new((x, hy, z)) for x, z in prof]
            rows.append((vs, vs))
    for (a0, b0), (a1, b1) in zip(rows, rows[1:]):
        for i in range(n - 1):
            bm.faces.new((a0[i], a0[i + 1], a1[i + 1], a1[i]))
            bm.faces.new((b0[i + 1], b0[i], b1[i], b1[i + 1]))
        for i in (0, n - 1):                     # the top and bottom flanks
            f = (a0[i], a1[i], b1[i], b0[i]) if a1[i] is not b1[i] else (a0[i], a1[i], b0[i])
            bm.faces.new(f if i == 0 else f[::-1])
    a0, b0 = rows[0]
    for i in range(n - 1):
        bm.faces.new((b0[i], b0[i + 1], a0[i + 1], a0[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ex = max(x for x, z in edge)
    return k.add(bm, 'metal', 'hand_R', sharp=28, cull=False,
                 tint=lambda co: lerp(0.62, 1.0, sstep((co.x - hx - 1.6) / (ex - hx - 1.6))) * (0.9 + 0.1 * math.sin(co.z * 3.1)))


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
    ao = make_armature('fen_mino', bones)
    k = Kit(MINO_PAL, margin=0.05)
    Tr = Column(MINO_TORSO, p=2.35, n=14)
    Hd = Snout(MINO_HEAD_A, MINO_HEAD_T, MINO_HEAD, p=2.5, n=12)

    def brindle(co):
        return 1.0 + 0.07 * math.sin(co.x * 1.3 + co.z * 0.9) * math.sin(co.y * 1.1 + co.z * 0.7)
    torsow = chain(['hips', (11.3, 0.9), 'chest'])
    k.loft([Tr.ring(r[0]) for r in MINO_TORSO], 'fur', torsow, soft=('b', 0.6), tint=brindle)
    # the chest and the belly: slabs of muscle under the coat
    for s in (1, -1):
        k.ball((2.35, 1.85 * s, 14.55), (1.15, 1.95, 1.45), 'fur', 'chest', rot=(0, -8, 0), seg=(8, 5), soft=('b', 0.6), tint=brindle)
        k.ball((-0.55, 2.5 * s, 16.75), (1.7, 2.0, 1.25), 'fur', 'chest', rot=(14 * s, 0, 0), seg=(7, 4), soft=('b', 0.6), tint=brindle)
    k.ball((1.75, 0, 11.9), (1.3, 2.3, 1.7), 'fur', torsow, seg=(8, 5), soft=('b', 0.6), tint=brindle)

    # ---- neck and head
    neckw = chain(['chest', (18.3, 0.8), 'head'])
    k.tube([(-0.55, 0, 17.3), (-0.45, 0, 18.5), (-0.15, 0, 19.5), (0.2, 0, 20.2)], [(2.5, 2.0), (2.25, 1.9), (2.0, 1.7), (1.7, 1.3)], 'fur', neckw, n=10,
           ref=X, soft=('b', 0.6), tint=brindle)
    face = lambda co: 1.0 - 0.14 * sstep(((co - Hd.A).dot(Hd.T) - 2.6) / 1.6)
    k.loft(Hd.rings((-0.70, 0.0, 0.90, 2.00, 3.10, 4.00)), 'fur', 'head', cap1=None, soft=('b', 0.5), tint=face, closed=False)
    k.loft(Hd.rings((4.00, 4.70, 5.20, 5.52)), 'nose', 'head', cap0=None, soft=('b', 0.5), closed=False,
           tint=lambda co: 1.0 - 0.3 * sstep(((co - Hd.A).dot(Hd.T) - 4.9) / 0.6))
    for s in (1, -1):
        # the cheek, the shelf of brow, the small burning eye deep under it
        k.ball(Hd.side(1.25, 114, s, -0.45), (1.05, 0.42, 1.10), 'fur', 'head', rot=(0, 37, 0), seg=(7, 4), soft=('b', 0.5), tint=0.96)
        ep = Hd.side(1.02, 56, s, -0.14)
        k.ball(ep, (0.27, 0.21, 0.24), 'glow', 'head', seg=(6, 4), cull=False)
        k.ball(ep + Hd.U * 0.34 - Hd.T * 0.12 + Y * (0.02 * s), (0.82, 0.42, 0.30), 'fur_dark', 'head', rot=(0, 37, -12 * s), seg=(7, 4), soft=('m', 0.3))
        k.ball(ep - Hd.U * 0.30 + Hd.T * 0.1, (0.5, 0.22, 0.16), 'fur', 'head', rot=(0, 37, 0), seg=(5, 3), soft=('b', 0.4), tint=0.85)
        # nostrils, the line of the mouth
        k.ball(Hd.side(5.22, 44, s, -0.04), (0.20, 0.14, 0.27), 'nostril', 'head', rot=(0, 37, 22 * s), seg=(6, 4), cull=False)
        lp = [Hd.side(sv, a, s, 0.015) for sv, a in ((3.7, 128), (4.3, 132), (4.9, 138), (5.35, 150))]
        k.strap(lp, Y * s, 0.10, 0.03, 'nostril', 'head', cull=False)
        # ears, low and out under the horns
        eb = Hd.A + Hd.T * 0.55 + Hd.U * 0.25 + Y * (1.85 * s)
        ed = V((-0.30, 1.0 * s, -0.10)).normalized()
        fc = V((0.80, 0.25 * s, -0.50)).normalized()
        k.tube([eb - ed * 0.3, eb + ed * 0.5, eb + ed * 1.2, eb + ed * 1.8], [(0.24, 0.22), (0.52, 0.17), (0.52, 0.12), (0.26, 0.08)], 'fur', 'head', n=7,
               ref=fc, cap1=eb + ed * 2.15, soft=('b', 0.4), tint=0.92)
        k.tube([eb + ed * 0.5 + fc * 0.14, eb + ed * 1.25 + fc * 0.10], [(0.34, 0.06), (0.34, 0.04)], 'ear_in', 'head', n=5, ref=fc,
               cap0=eb + ed * 0.1 + fc * 0.1, cap1=eb + ed * 1.85 + fc * 0.06)
        # horns: out from the poll, then up and a little forward, ridged at the root and dark at the tip
        hp = [V((0.25, 1.55 * s, 20.85)), V((0.30, 2.90 * s, 21.15)), V((0.42, 4.00 * s, 21.65)), V((0.66, 4.75 * s, 22.55)),
              V((1.02, 5.12 * s, 23.75)), V((1.50, 5.20 * s, 25.0))]
        k.tube(hp[:-1], [0.98, 0.94, 0.84, 0.68, 0.42], 'horn', 'head', n=8, ref=X, cap1=hp[-1],
               tint=lambda co: lerp(1.0, 0.40, sstep((co.z - 22.6) / 2.2)) * ((0.88 + 0.12 * math.sin(abs(co.y) * 9.0)) if abs(co.y) < 3.6 else 1.0))
    # the brass ring through his nose
    rc = Hd.A + Hd.T * 5.42 - Hd.U * 0.62
    k.torus(rc, Y, 0.52, 0.085, 'brass', 'head', seg=(8, 3))
    # two lower teeth showing at the corners of the mouth
    for s in (1, -1):
        tp = Hd.side(4.55, 138, s, 0.0)
        k.lock([tp - Hd.U * 0.05, tp + Hd.U * 0.22 + Y * 0.04 * s, tp + Hd.U * 0.46 + Y * 0.05 * s], 0.11, 0.09, 'tooth', 'head', n=4, ref=Y * s)

    # ---- arms: bare, heavy, the forearms carried forward
    def arm(sfx, s):
        a, h = 'arm_' + sfx, 'hand_' + sfx
        sh, el, wr = V((0, 4.4 * s, 16.3)), V((0.2, 4.8 * s, 12.4)), V((2.75, 4.9 * s, 11.82))
        fist = V((3.3, 4.9 * s, 11.7))
        upw = chain(['chest', (-0.16, 0.16), a, (1.0, 0.15), h], axis=along(sh, el))
        low = chain([a, (0.0, 0.22), h], axis=along(el, wr))
        sk = lambda co: 1.0 + 0.06 * math.sin(co.z * 1.7 + co.x * 2.3)
        # the shoulder cap and the upper arm (a swell of biceps in front, triceps behind)
        k.ball(sh + V((0, 0.25 * s, 0.15)), (1.95, 1.75, 1.85), 'skin', wmix('chest', a, lambda co: sstep((abs(co.y) - 3.4) / 1.6)), seg=(8, 5),
               soft=('s' + sfx, 0.5), tint=sk)
        d = (el - sh)
        pts = [sh + d * t for t in (0.05, 0.30, 0.55, 0.80, 1.0)]
        k.tube(pts, [(1.50, 1.55), (1.48, 1.72), (1.38, 1.62), (1.24, 1.34), (1.30, 1.36)], 'skin', upw, n=8, ref=X, soft=('s' + sfx, 0.5), tint=sk)
        # the forearm, thick below the elbow; the bracer; the fist
        fd = (wr - el)
        fp = [el + fd * t for t in (-0.06, 0.22, 0.50, 0.80, 1.0)]
        k.tube(fp, [(1.22, 1.30), (1.36, 1.44), (1.26, 1.30), (1.08, 1.10), (1.0, 0.98)], 'skin', low, n=8, ref=Z, soft=('s' + sfx, 0.5), tint=sk)
        bp = [el + fd * t for t in (0.40, 0.62, 0.90)]
        k.tube(bp, [1.42, 1.34, 1.22], 'leather', h, n=8, ref=Z, cap0=None, cap1=None, closed=False, cull=False, sharp=45)
        for t in (0.40, 0.90):
            k.torus(el + fd * t, fd, 1.44 if t < 0.5 else 1.23, 0.10, 'leather', h, seg=(8, 3))
        for j in range(2):
            c = el + fd * 0.64 + (Z * (0.5 - j) * 1.4 + Y * s * 0.7).normalized() * 1.37
            k.ball(c, 0.17, 'brass', h, seg=(4, 2))
        k.ball(fist, (1.12, 1.08, 1.16), 'skin', h, seg=(7, 5), soft=('s' + sfx, 0.4), tint=sk)
        for j, dz in enumerate((0.72, 0.26, -0.22, -0.68)):      # the knuckles and the fingers closed round the haft
            k.tube([fist + V((0.55, 0.62 * s, dz)), fist + V((1.02, 0.15 * s, dz)), fist + V((0.72, -0.52 * s, dz)), fist + V((0.2, -0.72 * s, dz))],
                   [0.30, 0.31, 0.27, 0.22], 'skin', h, n=5, ref=Z, tint=0.94)
        k.tube([fist + V((0.2, 0.35 * s, 0.95)), fist + V((0.85, 0.05 * s, 1.12)), fist + V((1.0, -0.45 * s, 0.9))], [0.33, 0.30, 0.22], 'skin', h, n=5, ref=Z,
               tint=0.94)
        # a tuft of coat at the elbow
        for j, (dx, dz, L) in enumerate(((-0.9, 0.0, 1.5), (-0.7, 0.7, 1.2), (-0.8, -0.6, 1.3))):
            shag(k, el + V((dx, 0.3 * s, dz)), V((-1, 0, 0.2)), V((-0.5, 0, -1)), L, 'fur_dark', a, width=0.45, thick=0.2, lift=0.25)
    arm('L', 1)
    arm('R', -1)

    # ---- legs: a bull's hind legs, standing on the toes
    def leg(sfx, s):
        lg, shn = 'leg_' + sfx, 'shin_' + sfx
        y = 1.9 * s
        w = chain([shn, (4.6, 0.7), lg, (8.7, 0.8), 'hips'])
        # (z, x, half depth, half width)
        thigh = [(9.6, -0.05, 1.75, 1.55), (8.6, 0.10, 2.15, 1.85), (7.4, 0.45, 2.05, 1.80), (6.2, 0.75, 1.75, 1.58), (5.2, 0.92, 1.45, 1.38),
                 (4.5, 0.86, 1.30, 1.26)]
        shin = [(4.5, 0.86, 1.30, 1.26), (3.8, 0.45, 1.22, 1.12), (3.0, -0.15, 1.02, 0.96), (2.3, -0.62, 0.92, 0.84), (1.9, -0.70, 0.74, 0.74),
                (1.45, -0.50, 0.66, 0.70), (1.05, -0.22, 0.76, 0.80), (0.95, -0.05, 0.80, 0.84)]
        k.limb([((x, y, z), rx, ry) for z, x, rx, ry in thigh], 'fur', w, n=10, soft=('b', 0.6), tint=brindle, cap1=None, closed=False)
        k.limb([((x, y, z), rx, ry) for z, x, rx, ry in shin], 'fur', w, n=10, soft=('b', 0.6),
               tint=lambda co: brindle(co) * lerp(0.74, 1.0, sstep((co.z - 1.0) / 2.6)), cap0=None, closed=False)
        cloven(k, (0.12, y, 0), 'hoof', shn, L=1.30, wd=0.74, h=1.02, gap=0.11, splay=0.08)
        for dy in (0.42, -0.42):
            k.ball((-0.75, y + dy, 1.25), (0.26, 0.2, 0.32), 'hoof', shn, seg=(4, 2))
        # the shag of the thigh and the feather over the hoof
        trows = [(r[0], r[1], r[2], r[3]) for r in thigh[::-1]]
        for j, (z, a, L) in enumerate(((8.2, 200, 2.2), (7.6, 110 * s, 2.0), (7.0, 180, 2.1), (6.3, 60 * s, 1.7), (5.8, 150 * s, 1.9), (8.4, 30 * s, 1.6))):
            aa = math.radians(a)
            cx = crom(trows, z)
            nn = V((math.cos(aa), math.sin(aa), 0))
            b = V((cx[0] + nn.x * cx[1], y + nn.y * cx[2], z))
            shag(k, b, nn, V((-0.1, 0, -1)), L, 'fur', w, width=0.62, thick=0.24, lift=0.3, tint=lambda co: brindle(co) * 0.9)
        for j, a in enumerate((20, 100, 180, 260, 330)):
            aa = math.radians(a)
            nn = V((math.cos(aa), math.sin(aa), 0))
            b = V((-0.25 + nn.x * 0.7, y + nn.y * 0.72, 1.75))
            shag(k, b, nn, V((0.05, 0, -1)), 1.15, 'fur_dark', shn, width=0.42, thick=0.18, lift=0.22)
    leg('L', 1)
    leg('R', -1)

    # ---- the belt and the loincloth
    k.loft([Tr.ring(9.85, off=0.10), Tr.ring(10.4, off=0.16), Tr.ring(10.95, off=0.10)], 'leather', 'hips', None, None, closed=False, cull=False, sharp=50)
    k.ball(Tr.pt(10.4, 0, 0.14), (0.26, 0.72, 0.72), 'brass', 'hips', seg=(8, 4))
    for a in (38, -38, 142, -142, 90, -90):
        k.ball(Tr.pt(10.4, a, 0.18), 0.19, 'brass', 'hips', seg=(4, 2))

    def flap(a0, a1, z1, rag, tintk):
        rows = []
        for i, z in enumerate((10.1, 9.2, 8.2, 7.3, z1)):
            row = []
            for j in range(6):
                a = a0 + (a1 - a0) * j / 5
                zz = z if i < 4 else z1 + rag[j]
                zc = min(max(zz, 7.95), 10.4)
                p = Tr.pt(zc, a, 0.14 + 0.05 * i)
                row.append(V((p.x, p.y, zz)))
            rows.append(row)
        k.sheet(rows, 0.09, 'cloth', 'hips', cull=False, closed=False,
                tint=lambda co: tintk * lerp(0.72, 1.0, sstep((co.z - z1) / 1.6)) * (0.92 + 0.08 * math.sin(co.y * 4.0 + co.z * 2.0)))
    flap(-34, 34, 5.9, (0.5, -0.2, 0.3, -0.3, 0.15, 0.6), 1.0)
    flap(146, 214, 6.4, (0.4, -0.3, 0.2, -0.1, 0.5, -0.2), 0.88)
    # the tail
    tp = [V((-2.0, 0, 9.5)), V((-2.7, 0, 8.9)), V((-3.3, 0, 7.6)), V((-3.6, 0, 6.2)), V((-3.6, 0, 5.2))]
    k.tube(tp, [0.42, 0.36, 0.30, 0.25, 0.22], 'fur', 'hips', n=6, ref=X, tint=brindle)
    for j, (dx, dy, L) in enumerate(((0, 0, 1.9), (0.15, 0.2, 1.6), (0.15, -0.2, 1.7), (-0.2, 0.1, 1.5), (-0.15, -0.15, 1.8))):
        b = tp[-1] + V((dx * 0.5, dy * 0.5, 0.4))
        k.lock([b, b + V((dx, dy, -0.3 * L)), b + V((dx * 1.7, dy * 1.7, -0.7 * L)), b + V((dx * 1.2, dy * 1.2, -L))], 0.34, 0.24, 'fur_dark', 'hips', n=5,
               ref=V((dx, dy, 0)) if (dx or dy) else X)

    # ---- the mane: dark shag over the neck, across the shoulders and down the spine; a ruff on the chest
    rows_ = []
    for z, n_, L in ((19.9, 5, 2.2), (18.9, 6, 2.6), (17.8, 7, 2.9), (16.7, 8, 2.8)):
        for j in range(n_):
            a = 180 + (j - (n_ - 1) / 2) * (190 / n_) + (7 if (int(z * 10) % 2) else -7)
            rows_.append((z, a, L * (0.85 + 0.3 * ((j * 7 + int(z)) % 3) / 2)))
    for z, a, L in rows_:
        sy = math.sin(math.radians(a))
        if z > 18.6:
            c = V((-0.35, 0, z))
            aa = math.radians(a)
            nn = V((math.cos(aa), math.sin(aa), 0.15)).normalized()
            b = c + V((nn.x * 2.0, nn.y * 2.15, 0))
        else:
            b = Tr.pt(z, a, 0.0)
            nn = (Tr.nrm(z, a) + Z * 0.25).normalized()
        d = V((-0.45 if abs(a - 180) < 60 else 0.0, 0.25 * (1 if sy > 0 else -1) * (1 if abs(a - 180) > 40 else 0), -1))
        shag(k, b, nn, d, L, 'fur_dark', neckw if z > 17.5 else 'chest', width=0.78, thick=0.30, lift=0.55)
    for z, L in ((15.6, 2.2), (14.3, 2.0), (13.0, 1.8), (11.8, 1.5)):          # the spine
        b = Tr.pt(z, 180, 0.0)
        shag(k, b, V((-1, 0, 0.2)), V((-0.25, 0, -1)), L, 'fur_dark', torsow, width=0.62, thick=0.26, lift=0.4)
    for j, (a, z, L) in enumerate(((0, 16.6, 2.3), (26, 16.9, 2.0), (-26, 16.9, 2.1), (52, 17.0, 1.7), (-52, 17.0, 1.8), (14, 15.7, 1.6), (-14, 15.7, 1.7))):
        b = Tr.pt(z, a, 0.0)
        shag(k, b, (Tr.nrm(z, a) + Z * 0.2).normalized(), V((0.15, 0, -1)), L, 'fur_dark', 'chest', width=0.70, thick=0.28, lift=0.45)
    # the forelock between the horns, the beard under the jaw
    for j, (dy, L) in enumerate(((0.0, 1.5), (0.7, 1.2), (-0.7, 1.25), (1.3, 0.9), (-1.3, 0.95))):
        b0 = Hd.A + Hd.U * 1.25 - Hd.T * 0.35 + Y * dy
        k.lock([b0, Hd.pt(0.25, 90 - dy * 26, 0.30), Hd.pt(0.25 + L * 0.6, 90 - dy * 30, 0.26), Hd.pt(0.25 + L, 90 - dy * 30, 0.10)], 0.58, 0.26, 'fur_dark',
               'head', n=5, ref=Hd.U)
    for j, (sv, dy, L) in enumerate(((2.3, 0.0, 1.9), (1.7, 0.6, 1.6), (1.7, -0.6, 1.7), (3.0, 0.3, 1.3), (3.0, -0.3, 1.2))):
        b = Hd.pt(sv, 270 + dy * 22, -0.1)
        shag(k, b, -Hd.U, V((-0.25, 0, -1)), L, 'fur_dark', 'head', width=0.5, thick=0.24, lift=0.2)

    # ---- the axe: an ash haft bound with leather, an iron socket, one great crescent, a spike behind
    hx, hy = FIST.x, FIST.y
    k.tube([(hx, hy, 9.4), (hx, hy, 14.0), (hx, hy, 20.6), (hx, hy, 24.3)], [0.44, 0.42, 0.40, 0.36], 'wood', 'hand_R', n=6, ref=X, sharp=40,
           tint=lambda co: 0.85 + 0.15 * math.sin(co.z * 0.9 + 1.0))
    for z0, z1 in ((10.3, 11.0), (12.5, 13.3)):
        k.tube([(hx, hy, z0), (hx, hy, z1)], [0.50, 0.50], 'leather', 'hand_R', n=6, ref=X, cap0=None, cap1=None, closed=False, cull=False)
    k.tube([(hx, hy, 20.5), (hx, hy, 20.9), (hx, hy, 23.5), (hx, hy, 23.9)], [0.60, 0.72, 0.72, 0.60], 'metal_dark', 'hand_R', n=6, ref=X, sharp=30)
    crescent(k, hx, hy, 22.2)
    k.tube([(hx - 0.5, hy, 22.2), (hx - 1.5, hy, 22.3), (hx - 2.7, hy, 22.6)], [(0.75, 0.30), (0.5, 0.22), (0.12, 0.08)], 'metal', 'hand_R', n=4, ref=Z,
           cap1=V((hx - 2.9, hy, 22.68)), sharp=30, tint=0.8)
    k.tube([(hx, hy, 23.9), (hx, hy, 24.9)], [0.36, 0.05], 'metal_dark', 'hand_R', n=5, ref=X, cap1=V((hx, hy, 25.0)), sharp=30)
    k.ball((hx, hy, 9.3), 0.6, 'brass', 'hand_R', seg=(6, 4))

    def grade(co, n, m):
        g = 1.0
        if m.startswith('fur'):
            g *= 0.90 + 0.12 * max(0.0, n.z)
            d = lerp(0.72, 1.0, sstep(co.z / 3.0))          # fen mud up the shins
            return (g * d, g * d * 0.98, g * d * 0.93)
        if m == 'skin':
            return 0.92 + 0.08 * max(0.0, n.z)
        if m == 'hoof':
            return 0.8
        return g
    me_ob = assemble('fen_mino', k, ao, grade=grade, ao_dist=5.0, ao_strength=0.62, soft_d=0.6)
    hand = marker('hand', ao, 'hand_R', FIST)
    mino_clips(ao)
    report('fen_mino', ao, me_ob)
    return ao, me_ob, hand


def mino_clips(ao):
    HOOF = {}
    for sfx, s in (('L', 1), ('R', -1)):
        HOOF[sfx + 't'] = ('shin_' + sfx, (1.3, 1.9 * s, 0.0))
        HOOF[sfx + 'h'] = ('shin_' + sfx, (-0.5, 1.9 * s, 0.0))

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
            'hips': {'r': [('z', 6 * S(t)), ('x', 3 * S(t))]},
            'chest': {'r': [('y', 7), ('z', -12 * S(t))]},
            'head': {'r': [('y', 3 * S(t * 2)), ('z', 6 * S(t))]},
            'arm_L': {'r': [('y', 26 * S(t)), ('x', 6)]}, 'hand_L': {'r': [('y', -14 - 10 * S(t))]},
            'arm_R': {'r': [('y', -6 * S(t)), ('x', -5)]},
        })
        return stand(ao, out, HOOF)
    clip(ao, 'walk', 24, walk)

    # charge: head down, horns first, the axe trailing; 0.33 s per cycle (the rules run him at 125 px/s)
    def charge(t):
        out = legs(t, 42, 60, lean=18)
        out.update({
            'root': {'t': (0.6, 0, 0)},
            'hips': {'r': [('y', 18)]},
            'chest': {'r': [('y', 22), ('z', -8 * S(t))]},
            'head': {'r': [('y', 30)]},
            'arm_L': {'r': [('y', 20 + 30 * S(t)), ('x', 14)]}, 'hand_L': {'r': [('y', -50)]},
            'arm_R': {'r': [('y', 36), ('x', -12)]}, 'hand_R': {'r': [('y', 28)]},
        })
        return stand(ao, out, HOOF, 0.35 * abs(S(t)))
    clip(ao, 'charge', 10, charge)
    clip(ao, 'run', 10, charge)

    # wind: pawing the ground before the charge (0.8 s loop): crouched, horns lowered, the left hoof scraping back
    WFOOT = {k_: v for k_, v in HOOF.items() if k_[0] == 'R'}

    def wind(t):
        paw = S(t * 2)
        return {
            'hips': {'r': [('y', 16)]},
            'chest': {'r': [('y', 26 + 3 * S(t * 4))], 't': (0, 0, 0.1 * S(t * 4))},
            'head': {'r': [('y', 30 + 4 * paw)]},
            'leg_R': {'r': [('y', -34)]}, 'shin_R': {'r': [('y', 30)]},
            'leg_L': {'r': [('y', -30 - 26 * paw)]}, 'shin_L': {'r': [('y', 22 + 40 * max(0, C(t * 2)))]},
            'arm_L': {'r': [('y', 24), ('x', 18)]}, 'hand_L': {'r': [('y', -40)]},
            'arm_R': {'r': [('y', 30), ('x', -14)]}, 'hand_R': {'r': [('y', 20)]},
        }
    w0 = stand(ao, wind(0.125), WFOOT)['root']['t'][2]
    clip(ao, 'wind', 24, lambda t: merge(wind(t), {'root': {'t': (0, 0, w0)}}))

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


# ================================================================================================ run

BUILDERS = {'steer': build_steer, 'mino': build_mino}
FILES = {'steer': 'critter_fen_steer.glb', 'mino': 'critter_fen_mino.glb'}
SHOTS = {
    'steer': dict(target=(0.5, 0, 4.0), dist=30, clips=[('idle', [0]), ('walk', [0, 4, 9, 13]), ('run', [0, 3, 6, 9]), ('death', [3, 9]),
                                                        ('dance_solo', [0, 8, 15, 22]), ('dance_pair', [0, 4, 8])],
                  close=[((5.0, 0, 5.2), 12, 55, 8), ((5.0, 0, 5.2), 12, 8, 6), ((-0.3, 0, 5.4), 16, 110, 22)]),
    'mino': dict(target=(0.6, 0, 12.5), dist=68, clips=[('idle', [0]), ('walk', [0, 6, 12, 18]), ('charge', [2, 7]), ('wind', [3, 9]),
                                                        ('swing', [3, 5, 7, 11]), ('roar', [8, 24]), ('laugh', [5]), ('death', [8, 20, 36])],
                 close=[((2.0, 0, 19.5), 26, 50, 4), ((2.0, 0, 19.5), 26, 5, 0), ((0.5, 0, 13.0), 40, 130, 14)]),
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
