# The beast under its coat: anatomy as signed-distance primitives, in the toon boss's DESIGN units and on its
# skeleton (blender/boss.py BONES): +X ahead, +Y its left, +Z up, ground at z = 0.
#
# Part highland bull, part bear: a deep chest hung between short pillar legs, a bison's hump over the shoulders
# sloping to a round rump, a thick short neck carrying the head low, a broad skull with a brow ridge and a long heavy
# snout. Modelled as the animal with its coat clipped short: the engine's fur shells and the hanks in coat.py add the
# shag. The upper head is part of this surface (the lower jaw, the nose leather, eyes and ears are head.py).
#
# build(bpy, vox, tris) -> dict(V, N, F, grid): the decimated fused surface (numpy verts and normals, face tuples)
# and the SDF grid (for normals and for the parts that need the exact surface). Results are cached on disk by the
# hash of this file and the arguments (a full-resolution build is about a minute).

import hashlib
import os
import tempfile
import time
import numpy as np

from .sdf import Ell, Cone, Grid, chain, to_mesh

# ---------------------------------------------------------------------------------------------- landmarks
# (the toon rig's joints; nothing here may move them)
SHOULDER, ELBOW, WRIST = (5.0, 4.7, 8.6), (3.4, 4.9, 4.8), (5.2, 5.0, 1.5)
HIP, STIFLE, HOCK = (-6.4, 4.6, 8.6), (-4.6, 4.8, 4.9), (-6.3, 4.8, 1.5)
HEAD_PIVOT = (9.6, 0.0, 11.4)
SKULL_C = (10.6, 0.0, 11.4)
JAW_PIVOT = (10.8, 0.0, 9.2)
ORBIT = (13.25, 2.2, 12.05)         # the hollow the default eye sits in (left)
EYE_LOOK = (0.76, 0.62, 0.04)       # the way it looks: ahead and out
EYE = (12.9, 1.9, 12.05)            # the eye's centre: boss.py finds the exact place on the finished surface
EYE_R = 0.58
PAW_F = (6.0, 5.0)                   # paw middles (x, y), as the toon Paw frames
PAW_B = (-5.6, 4.8)
TOE_Y = (-1.11, -0.37, 0.37, 1.11)   # four toes across a paw (times the paw's size); claws sit on these
TOE_BACK = (0.38, 0.0, 0.0, 0.38)    # the outer toes sit a little behind the middle two


def torso(g):
    # the big masses
    g.add(Ell((3.5, 0, 10.0), (5.2, 4.7, 4.9)), 0.0)                        # ribcage
    g.add(Ell((-2.4, 0, 9.8), (6.0, 4.9, 4.15)), 1.2)                       # barrel
    g.add(Ell((-7.5, 0, 9.9), (3.8, 4.2, 3.6)), 1.2)                        # rump
    g.add(Ell((2.7, 0, 13.6), (4.3, 2.5, 3.3), (0, -10, 0)), 1.3)           # the hump over the shoulders
    g.add(Ell((-2.2, 0, 12.3), (4.6, 2.5, 1.8), (0, -5, 0)), 1.2)           # the back line behind it
    g.add(Ell((-7.6, 0, 12.2), (2.6, 2.6, 1.4)), 0.9)                       # croup
    g.add(Ell((-6.6, 3.0, 12.3), (1.5, 1.2, 1.0)), 0.8)                     # hip bones
    # neck: short, thick, crested
    g.add(chain([(4.4, 0, 11.3), (7.6, 0, 11.2), (9.9, 0, 11.3)], [4.6, 3.95, 3.3], scale=(1, 0.96, 1)), 1.0)
    g.add(Ell((6.4, 0, 13.5), (3.2, 1.9, 2.0), (0, 16, 0)), 1.0)            # crest: hump to poll
    # brisket and throat
    g.add(Ell((6.5, 0, 7.4), (2.7, 2.9, 2.7)), 1.0)                         # brisket between the forelegs
    g.add(Ell((8.7, 0, 8.5), (2.2, 2.0, 2.0)), 0.9)                         # dewlap under the throat
    g.add(Ell((-9.9, 0, 10.8), (1.6, 1.5, 1.4)), 0.8)                       # tail head
    # hollows: the girth behind the elbow, the flank ahead of the thigh
    g.cut(Ell((0.6, 6.3, 7.6), (1.5, 1.6, 3.2)), 0.9)
    g.cut(Ell((-3.6, 6.2, 8.4), (1.5, 1.5, 2.6)), 0.9)


def foreleg(g):
    S, E_, W = np.array(SHOULDER), np.array(ELBOW), np.array(WRIST)
    grp = []
    grp.append(Ell((4.4, 4.2, 10.4), (2.6, 1.9, 3.9), (0, -16, 0)))          # shoulder blade and its muscle
    grp.append(Ell((6.0, 4.75, 8.5), (1.9, 1.75, 2.1)))                      # point of the shoulder
    grp.append(Cone(S + (0.2, 0.0, 0), E_ + (0.1, 0, 0.2), 2.4, 1.9))        # upper arm
    grp.append(Ell((2.7, 4.6, 7.0), (1.8, 1.7, 2.5), (0, 18, 0)))            # triceps
    grp.append(Ell((2.4, 4.9, 5.0), (1.0, 0.9, 1.0)))                        # point of the elbow
    g.add(grp, 0.8, inner=0.55)
    low = []
    low.append(Cone(E_ + (0.15, 0, 0), W + (-0.1, 0, 0.5), 1.85, 1.35))      # forearm
    low.append(Ell((4.4, 5.25, 3.75), (1.35, 1.35, 1.7), (0, -25, 0)))       # its muscle, outside and ahead
    low.append(Ell((3.4, 4.75, 3.6), (1.05, 1.15, 1.6), (0, -25, 0)))        # and behind
    low.append(Ell((5.25, 5.0, 1.85), (1.4, 1.5, 1.05)))                     # wrist
    g.add(low, 0.5, inner=0.4)
    paw(g, PAW_F, 2.15)


def hindleg(g):
    H, S, K = np.array(HIP), np.array(STIFLE), np.array(HOCK)
    grp = []
    grp.append(Ell((-6.6, 3.9, 8.8), (3.2, 2.2, 3.7), (0, 12, 0)))           # haunch
    grp.append(Cone(H, S + (0, 0, 0.1), 2.6, 1.95))                          # thigh
    grp.append(Ell((-4.5, 4.5, 6.8), (1.7, 1.65, 2.5), (0, -22, 0)))         # front of the thigh
    grp.append(Ell((-8.1, 4.2, 6.6), (1.55, 1.65, 2.7), (0, 8, 0)))          # hamstring
    grp.append(Ell((-4.15, 4.8, 5.0), (1.25, 1.3, 1.25)))                    # stifle
    g.add(grp, 0.8, inner=0.55)
    low = []
    low.append(Cone(S + (-0.2, 0, 0), K + (0.1, 0, 0.5), 1.75, 1.22))        # gaskin
    low.append(Ell((-6.0, 4.8, 3.95), (1.3, 1.3, 1.6), (0, 28, 0)))          # calf
    low.append(Ell((-6.4, 4.8, 1.9), (1.25, 1.35, 1.05)))                    # hock
    low.append(Ell((-7.1, 4.8, 1.6), (0.85, 0.88, 0.9)))                     # heel
    g.add(low, 0.5, inner=0.4)
    paw(g, PAW_B, 2.05)


def paw(g, c, reach):
    """A broad flat paw round the toon paw frame: a pad of a foot and four toes. reach: the paw's front edge."""
    x, y = c
    grp = [Ell((x + 0.1, y, 1.0), (2.05, 2.05, 1.0)),                        # the foot
           Ell((x - 0.4, y, 1.45), (1.55, 1.6, 0.95))]                       # its instep, up to the wrist / hock
    g.add(grp, 0.45, inner=0.5)
    toes = [Ell((x + reach - 0.85 - b, y + ty * 1.08, 0.66), (0.85, 0.5, 0.62)) for ty, b in zip(TOE_Y, TOE_BACK)]
    g.add(toes, 0.22)


def head(g):
    # skull: a bull's broad flat forehead on a bear's skull
    g.add(Ell(SKULL_C, (3.1, 3.1, 3.0)), 0.9)                                 # cranium
    g.add(Ell((8.9, 0, 13.4), (1.7, 3.0, 1.35)), 0.8)                         # poll: the broad crown the horns leave
    g.add(Ell((11.3, 0, 13.25), (2.2, 2.45, 1.1), (0, 18, 0)), 0.7)           # forehead
    g.add(Ell((10.7, 0, 9.8), (2.2, 2.5, 1.8)), 0.8)                          # the back of the jaw, under the ears
    g.add(Ell((11.5, 2.3, 10.5), (1.7, 0.95, 1.4), (0, 0, -12)), 0.6)         # cheek bone
    # snout: long and heavy, set below the forehead (a stop), narrower than the skull, square at the end
    g.add(chain([(12.2, 0, 10.5), (15.0, 0, 10.28), (16.9, 0, 10.12)], [1.95, 1.6, 1.36], scale=(1, 1.05, 0.95)), 0.7)
    g.add(Ell((14.4, 0, 11.42), (2.7, 0.85, 0.6), (0, 6, 0)), 0.6)            # bridge of the nose
    g.add(Ell((16.75, 0, 10.2), (0.95, 1.5, 1.0)), 0.4)                       # the end of the muzzle
    g.add(Ell((15.0, 1.45, 9.55), (2.5, 0.55, 0.95), (0, 3, 4)), 0.4)         # flews (the upper lips' hang)
    # brow: a ridge over each eye, meeting over the stop
    g.add(Ell((12.5, 1.5, 12.72), (1.25, 1.3, 0.7), (0, 14, 16)), 0.45)
    g.add(Ell((12.65, 0, 12.4), (1.0, 1.2, 0.75), (0, 10, 0)), 0.6)
    g.add(Ell((12.9, 1.78, 12.6), (0.9, 1.05, 0.32), (20, 16, 28)), 0.2)      # a shelf of bone over the eye, low towards the nose
    # the orbit: a soft hollow under the brow for the eye to sit in
    g.cut(Ell(ORBIT, (0.7, 0.55, 0.48), (0, 10, 30)), 0.4)
    # the mouth: the roof is hollow between the flews, for the lower jaw's teeth and tongue
    g.cut(Ell((14.2, 0, 8.72), (3.15, 1.3, 0.85), (0, 4, 0)), 0.18)
    g.cut(Ell((11.6, 0, 8.3), (1.6, 1.5, 1.0)), 0.3)                          # and behind it, the throat
    g.cut(Ell((15.85, 1.95, 9.25), (0.6, 0.5, 0.8)), 0.2)                     # the lip lifts over each tusk
    g.cut(Ell((17.6, 0.68, 10.4), (0.9, 0.5, 0.42)), 0.1)                     # room behind the nostrils of the nose leather


def make_grid(vox):
    g = Grid((-12.6, 0, -0.4), (18.6, 7.4, 17.4), vox, mirror=True)
    torso(g)
    foreleg(g)
    hindleg(g)
    head(g)
    g.floor(0.03)
    return g


# The surface is decimated in a stretched copy of space: the head blown up (it keeps more triangles: it is what the
# camera looks at), the legs squeezed along their length (toes and joints would otherwise take a third of them).
HEAD_GAIN, LEG_SQUEEZE, LEG_TOP = 0.6, 0.55, 5.6


def _hs(x):
    t = np.clip((x - 8.6) / 1.8, 0, 1)
    return 1 + HEAD_GAIN * t * t * (3 - 2 * t)


def warp(P):
    P = P.copy()
    z = P[:, 2]
    P[:, 2] = np.where(z < LEG_TOP, LEG_TOP - (LEG_TOP - z) * LEG_SQUEEZE, z)
    s = _hs(P[:, 0])[:, None]
    c = np.array(HEAD_PIVOT)
    return c + (P - c) * s


def unwarp(Q):
    c = np.array(HEAD_PIVOT)
    lo = np.full(len(Q), -40.0)
    hi = np.full(len(Q), 40.0)
    for _ in range(48):                  # x' = cx + (x - cx) * s(x) rises with x: bisect
        mid = (lo + hi) / 2
        f = c[0] + (mid - c[0]) * _hs(mid)
        lo = np.where(f < Q[:, 0], mid, lo)
        hi = np.where(f < Q[:, 0], hi, mid)
    x = (lo + hi) / 2
    s = _hs(x)
    P = np.stack([x, c[1] + (Q[:, 1] - c[1]) / s, c[2] + (Q[:, 2] - c[2]) / s], 1)
    z = P[:, 2]
    P[:, 2] = np.where(z < LEG_TOP, LEG_TOP - (LEG_TOP - z) / LEG_SQUEEZE, z)
    return P


def build(bpy, vox=0.1, tris=22000, cache=True, log=print):
    here = os.path.dirname(os.path.abspath(__file__))
    h = hashlib.sha1()
    for f in ('body.py', 'sdf.py'):
        h.update(open(os.path.join(here, f), 'rb').read())
    h.update(repr((vox, tris)).encode())
    path = os.path.join(tempfile.gettempdir(), 'endgame_boss_real_body_%s.npz' % h.hexdigest()[:16])
    t0 = time.time()
    g = make_grid(vox)
    log('body: SDF grid %s, %.1f s' % (tuple(g.n), time.time() - t0))
    if cache and os.path.exists(path):
        d = np.load(path, allow_pickle=True)
        V, F = d['V'], [tuple(f) for f in d['F']]
        log('body: surface from cache', path)
    else:
        t0 = time.time()
        V0, F0 = g.mesh()
        log('body: surface nets %d quads, %.1f s' % (len(F0), time.time() - t0))
        t0 = time.time()
        V, F = to_mesh(bpy, 'body_sdf', V0, F0, smooth_iter=2, tris=tris, warp=warp, unwarp=unwarp)
        log('body: decimated to %d triangles, %.1f s' % (sum(len(f) - 2 for f in F), time.time() - t0))
        Fa = np.empty(len(F), object)
        Fa[:] = F
        np.savez(path, V=V, F=Fa)
    N = g.grad(V)
    return dict(V=V, N=N, F=F, grid=g)
