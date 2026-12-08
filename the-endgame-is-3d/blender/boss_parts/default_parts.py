# Three parts of the DEFAULT look, built through the plug-in interface as worked examples (see docs/boss-rig.md):
# the bull horns (rigid on one bone), the tufted tail (weights along a bone chain, fur locks) and the claws (a limb
# style: one call per paw). They are byte-for-byte the shapes the demo's fused mesh had.

import math
import random


def horns_bull(B):
    """Out from the crown behind the eyes, sweeping out, forward and curling in at the tips (the 2D HORN path in 3D).
    The roots sit back and up so the horns clear the eyes from the front-3/4 game camera."""
    for sy in (1, -1):
        pts = B.catmull([(8.7, 2.0 * sy, 14.2), (8.9, 4.5 * sy, 14.9), (9.9, 6.6 * sy, 15.9),
                         (11.6, 7.4 * sy, 17.2), (13.1, 6.5 * sy, 18.3)], 3)
        v, f, ts = B.sweep(pts, lambda t: 1.35 * (1 - t) ** 0.8 + 0.12, 7)
        B.add(v, f, 'horn', B.HEAD, lambda i, co, ts=ts: B.lerp(1.0, 0.68, B.smooth01(0.55, 1.0, ts[i])))
        # a band of fur round the horn root
        v, f = B.sphere((8.8, 2.4 * sy, 14.1), (1.25, 1.1, 0.9), 8, 5)
        B.add(v, f, 'fur', B.HEAD, 0.85)


def tail_tuft(B):
    V = B.V
    rng = random.Random(7)
    pts = B.catmull(B.A['tail_path'], 4)
    v, f, ts = B.sweep(pts, lambda t: B.lerp(1.25, 0.75, t), 7, cap_tip=False)
    B.add(v, f, 'fur', [B.tail_w(t) for t in ts], 0.78)
    # the tuft at the end of the tail
    tip = pts[-1]
    tdir = (pts[-1] - pts[-3]).normalized()
    s, n_, _ = B.frame_from(tdir)
    for k in range(9):
        a = 2 * math.pi * k / 9
        spread = s * math.cos(a) + n_ * math.sin(a)
        d = tdir + spread * (0.55 if k % 2 else 0.85)
        B.clump(tip - tdir * 0.9 + spread * 0.2, d, rng.uniform(2.3, 3.0), 1.35, (B.GRAV + tdir * 0.3).normalized(),
                {'tail3': 1}, shade=rng.uniform(0.6, 0.72), curl=0.45, nrm=spread)
    B.clump(tip - tdir * 0.6, tdir, 3.0, 1.5, B.GRAV, {'tail3': 1}, shade=0.75, curl=0.3)


def claws(B, paw):
    """Three curved pale claws on the front of one paw. paw.c is the paw's centre, paw.tip_x its front edge, paw.s
    its size (1 with four legs, 0.86 with six, 0.72 with eight), paw.bone the bone it rides."""
    V, s = B.V, paw.s
    for k in (-1, 0, 1):
        base = V(paw.tip_x - 0.35 * s, paw.c.y + k * 0.85 * s, 0.85 * s)
        pts = [base, base + V(0.55, k * 0.1, -0.05) * s, base + V(1.0, k * 0.15, -0.35) * s,
               base + V(1.2, k * 0.17, -0.8) * s]
        v, f, ts = B.sweep(pts, lambda t: (0.36 * (1 - t) + 0.04) * s, 4)
        B.add(v, f, 'claw', {paw.bone: 1}, lambda i, co, ts=ts: B.lerp(1.0, 0.8, ts[i]))


PARTS = {
    'horns_0_bull': horns_bull,
    'tail_0_tuft': tail_tuft,
    'limbs_0_claws': claws,
}
