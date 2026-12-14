# The other leg counts in the real look: six legs, eight legs, none (a slug's foot). Four legs is the default and is
# cut from the fused body (legs_0_four).
#
# Six and eight: the front and back pairs are the default legs sculpted again from body.py's own muscles and paws
# (elbow / stifle down: the core keeps the upper legs), drawn a size thinner as the rig's paws are (boss_parts
# LEG_SCALE); the inner pairs (M; N and O) are splayed like a beetle's, knee out past the fur skirt, with the same
# kind of paw. Every leg is skinned over hip / knee / ankle.

import math
import random

import numpy as np
from mathutils import Vector

import boss_parts

from . import kit as K
from . import body as BODY
from .kit import V, lerp, smooth01, tint, noise3, MID, Ell, Cone, Box

LEG_TOP = 6.3          # the lower legs reach up into the core's stumps to here


def _fore(g):
    BODY.foreleg(g)
    g.floor(0.03)


def _hind(g):
    BODY.hindleg(g)
    g.floor(0.03)


IN_HIP, IN_KNEE, IN_ANKLE = (0.0, 4.8, 8.4), (0.0, 8.4, 7.2), (0.2, 8.6, 1.5)      # an inner leg, its hip at x = 0


def _inner(g):
    H, Kn, A = np.array(IN_HIP), np.array(IN_KNEE), np.array(IN_ANKLE)
    grp = [Cone(H + (0, -1.6, 0.3), Kn, 2.5, 1.75),                             # the thigh, out of the flank
           Ell((0.3, 6.6, 8.3), (1.5, 2.0, 1.6), (0, 0, 0)),                     # its muscle on top
           Ell(tuple(Kn + (0.1, 0.2, 0.0)), (1.45, 1.4, 1.5))]                   # the knee
    g.add(grp, 0.7, inner=0.5)
    low = [Cone(Kn + (0, 0.1, -0.3), A + (-0.1, 0, 0.5), 1.6, 1.15),             # the shin
           Ell((-0.45, 8.75, 5.0), (1.15, 1.2, 1.8), (0, 10, 0)),                # the calf
           Ell((0.15, 8.6, 1.9), (1.25, 1.35, 1.05)),                            # the hock
           Ell((-0.6, 8.6, 1.6), (0.85, 0.88, 0.9))]                             # the heel
    g.add(low, 0.5, inner=0.4)
    BODY.paw(g, (1.0, 8.6), 2.1)
    g.floor(0.03)


def _axis(pts, z):
    """The point of a leg's bone line (joints, top to bottom) at height z."""
    for a, b in zip(pts, pts[1:]):
        if z >= b[2]:
            t = 0.0 if a[2] == b[2] else max(0.0, min(1.0, (z - b[2]) / (a[2] - b[2])))
            return b[0] + (a[0] - b[0]) * t, b[1] + (a[1] - b[1]) * t
    return pts[-1][0], pts[-1][1]


def _leg(B, P, F, N, joints, pawc, s, sy, dx, weight, top):
    """One leg from a sculpted template (left side, size 1): thinned to size s round its bone line (the paw round
    its own middle, and lower), moved dx along x, mirrored for the right side."""
    T = K.T
    out_p, out_n = [], []
    for p, n in zip(P, N):
        x, y, z = p
        k = smooth01(top, top - 1.5, z)
        se = lerp(1.0, s, k)
        ax, ay = _axis(joints, z)
        b = smooth01(1.2, 2.6, z)
        ax, ay = lerp(pawc[0], ax, b), lerp(pawc[1], ay, b)
        x2, y2 = ax + (x - ax) * se, ay + (y - ay) * se
        z2 = z * s if z <= 2.5 else lerp(2.5 * s, top, (z - 2.5) / (top - 2.5)) if z < top else z
        out_p.append((x2 + dx, y2 * sy, z2))
        out_n.append((n[0], n[1] * sy, n[2]))
    P2, N2 = np.array(out_p), np.array(out_n)
    F2 = F if sy > 0 else [(a, c, b) for a, b, c in F]
    used = {i for f in F for i in f}
    wl = [weight(Vector((p[0] + dx, p[1] * sy, p[2]))) if i in used else None for i, p in enumerate(P)]

    def color(p, n):
        return K.mud(tint(K.coat(p, n)), p.z, 0.5, 2.4 * s)

    def fur(p, n):
        u, v = K.fur_uv_body(p, n)
        return (min(u, 0.8) * lerp(0.7, 1.0, s), v)
    K.add_mesh(P2, F2, N2, 'fur', wl, color, fur=fur)


def _inner_w(B, L):
    hip, knee, ankle, toe = B.joints(L)
    up, low, paw = B.leg_bones(L)
    par = B.leg_parent(L)

    def w(p):
        ds = (B.seg_dist(p, hip, knee)[0], B.seg_dist(p, knee, ankle)[0], B.seg_dist(p, ankle, toe)[0])
        raw = [math.exp(-(d / 1.05) ** 2) + 1e-5 for d in ds]
        t = sum(raw)
        body = 0.6 * smooth01(6.4, 4.6, abs(p.y))
        out = {up: raw[0] / t * (1 - body), low: raw[1] / t * (1 - body), paw: raw[2] / t * (1 - body), par: body}
        return B.norm_w(out)
    return w


def many(n):
    def build(B):
        T = K.T
        s = boss_parts.LEG_SCALE[n]
        tris = (0, 760, 600)[n]
        fore = K.sculpt('leg_fore', (0.2, 1.6, -0.3), (9.4, 8.2, 7.4), 0.1, _fore, tris, mirror=False)
        hind = K.sculpt('leg_hind', (-10.4, 1.6, -0.3), (-1.6, 8.2, 7.4), 0.1, _hind, tris, mirror=False)
        inner = K.sculpt('leg_inner', (-3.2, 2.6, -0.3), (4.6, 11.2, 10.6), 0.11, _inner, (0, 900, 760)[n], mirror=False)
        rng = random.Random(40 + n)
        for pair in boss_parts.LEG_SETS[n]:
            for side in 'LR':
                L = pair + side
                sy = 1 if side == 'L' else -1
                hip, knee, ankle, toe = B.joints(L)
                up, low, paw = B.leg_bones(L)
                if pair in 'FB':
                    P, F, N = fore if pair == 'F' else hind
                    keep = [f for f in F if (P[f[0]][2] + P[f[1]][2] + P[f[2]][2]) / 3 < LEG_TOP]
                    jl = [BODY.ELBOW, BODY.WRIST] if pair == 'F' else [BODY.STIFLE, BODY.HOCK]
                    pc = BODY.PAW_F if pair == 'F' else BODY.PAW_B
                    _leg(B, P, keep, N, [(j[0], j[1], j[2]) for j in jl], pc, s, sy, 0.0, T.body_w, LEG_TOP - 0.6)
                else:
                    P, F, N = inner
                    keep = [f for f in F if (P[f[0]][1] + P[f[1]][1] + P[f[2]][1]) / 3 > 3.6]
                    _leg(B, P, keep, N, [IN_HIP, IN_KNEE, IN_ANKLE], (1.0, 8.6), s, sy, hip.x - IN_HIP[0], _inner_w(B, L), 99.0)
                # feathering: a tuft behind the knee and a fetlock over the paw
                rear = V(-1, 0, 0)
                B.clump(knee + rear * 0.9 * s + V(0, 0, -0.4), (rear * 0.55 + B.GRAV).normalized(), rng.uniform(2.0, 2.6) * s, 1.2,
                        (B.GRAV + V(0.25, 0, 0)).normalized(), {up: 0.3, low: 0.7}, shade=rng.uniform(0.8, 0.9), curl=0.3,
                        nrm=rear, thick=0.75)
                B.clump(ankle + V(-0.6 * s, 0.3 * sy * s, 0.9 * s), (rear * 0.5 + V(0, 0.3 * sy, 0) + B.GRAV).normalized(),
                        rng.uniform(1.6, 2.0) * s, 1.2, B.GRAV, {low: 0.6, paw: 0.4}, shade=rng.uniform(0.76, 0.86), curl=0.35,
                        nrm=rear, thick=0.75)
    return build


def _slug(g):
    g.add(Ell((-1.2, 0, 3.4), (11.2, 5.5, 3.7)), 0.0)                          # the body of the foot
    g.add(Ell((3.5, 4.7, 4.3), (3.2, 2.9, 2.9)), 1.3)                          # it swallows the stumps of the legs
    g.add(Ell((-5.9, 4.5, 4.3), (3.5, 3.1, 2.9)), 1.3)
    g.add(Ell((-1.0, 0, 0.7), (12.7, 6.9, 0.95)), 0.9)                         # the skirt that lies on the ground
    g.add(Ell((-13.2, 0, 0.6), (2.2, 1.6, 0.7)), 0.8)                          # drawn out to a point behind
    for k in range(13):                                                        # the skirt's rim, in slow ruffles
        a = math.pi * (k + 0.5) / 13
        g.add(Ell((-1.0 + 12.5 * math.cos(a), 6.75 * math.sin(a), 0.45), (1.25, 1.25, 0.5)), 0.35)
    for x in (6.5, 2.0, -3.0, -8.0):                                           # folds where the foot bunches
        g.cut(Ell((x, 6.2, 2.9), (0.5, 1.6, 2.2), (0, 0, -18)), 0.9)
    g.floor(0.03)


def slug(B):
    """No legs: the beast rides a slug's foot. A muscular mound under the belly that swallows the stumps of the legs,
    folded where it bunches, spreading into a skirt with a ruffled rim that lies on the ground and trails to a point
    behind. The coat thins down its sides to bare, mottled skin. The front third rides the `slug` bone, which reaches
    ahead and draws back in `walk`."""
    P, F, N = K.sculpt('slug', (-16.0, 0, -0.3), (12.6, 8.4, 7.6), 0.13, _slug, 2600)

    def w(co):
        k = 0.7 * smooth01(-3.0, 7.0, co.x)
        sp = smooth01(-2.0, 4.0, co.x)
        return {'body': (1 - sp) * (1 - k) + 1e-4, 'spine': sp * (1 - k) + 1e-4, 'slug': k}
    edge = lambda p: p[2] - (1.5 + 0.7 * (noise3(p, 0.35, 3) - 0.5))       # noqa: E731
    P, N, FA, FB, _ = K.split(P, F, N, edge)

    def furcol(p, n):
        c = MID * lerp(0.62, 0.92, smooth01(0.0, 3.6, edge(p))) * lerp(0.9, 1.08, noise3(p, 0.4, 1))
        return tint(c * lerp(0.82, 1.0, smooth01(-0.4, 0.5, n.z)))

    def skincol(p, n):
        k = lerp(0.86, 1.0, smooth01(0.15, 1.3, p.z)) * lerp(0.86, 1.06, smooth01(0.35, 0.65, noise3(p, 0.6, 6)))
        e, rid = K.cells(p, 1.1, 4)
        k *= lerp(0.86, 1.0, smooth01(0.01, 0.08, e))
        return (min(1.0, k), min(1.0, k * 0.98), min(1.0, k * 0.95))
    K.add_mesh(P, FA, N, 'fur', w, furcol, fur=lambda p, n: (lerp(0.0, 0.85, smooth01(0.0, 2.6, edge(p))), lerp(0.5, 1.0, smooth01(0.6, -0.3, n.z))))
    K.add_mesh(P, FB, N, 'skin', w, skincol)


PARTS = {
    'legs_1_six': many(1),
    'legs_2_eight': many(2),
    'legs_3_none': slug,
}
