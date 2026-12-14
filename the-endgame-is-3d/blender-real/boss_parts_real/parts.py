# The default look's plug-in parts in the real look: the bull horns, the tufted tail and the claws. Same names, same
# attachment frames and the same builder interface as blender/boss_parts/default_parts.py (docs/boss-rig.md), so
# boss.py swaps these in for the toon ones.

import math
import random

from . import body as BODY


def horns_bull(B):
    """The 2D HORN path in 3D, as horn: thick ridged bases stained by the coat, a slow taper sweeping out, forward
    and up, a dark worn tip rubbed blunt. A collar of short hanks hides each root."""
    V = B.V
    for sy in (1, -1):
        rng = random.Random(5 + sy)
        ctrl = [(8.6, 1.3 * sy, 13.5), (8.7, 2.0 * sy, 14.2), (8.9, 4.5 * sy, 14.9), (9.9, 6.6 * sy, 15.9),
                (11.6, 7.4 * sy, 17.2), (13.1, 6.5 * sy, 18.3)]
        pts = B.catmull(ctrl, 4)
        n = len(pts)
        SIDES = 9

        def rad(t):
            r = 1.32 * (1 - t) ** 0.78 + 0.16
            r *= 1 + 0.085 * math.sin(t * 52) * (1 - B.smooth01(0.3, 0.62, t))      # growth rings near the base
            return r
        v, f, ts = B.sweep(pts, rad, SIDES, flat=0.92, cap_tip=True)
        # a blunt, slightly chipped end rather than a needle
        tip = v[-1]
        d = (pts[-1] - pts[-2]).normalized()
        v[-1] = tip - d * 0.28 + V(rng.uniform(-0.04, 0.04), rng.uniform(-0.04, 0.04), 0)

        def col(i, co, ts=ts):
            t = ts[i]
            k = B.lerp(0.5, 1.0, B.smooth01(0.02, 0.3, t))                           # stained where it leaves the fur
            k *= B.lerp(1.0, 0.86, 0.5 - 0.5 * math.sin(t * 52)) if t < 0.55 else 1.0    # darker in the grooves
            k *= B.lerp(1.0, 0.42, B.smooth01(0.6, 0.9, t))                          # dark tip
            k = B.lerp(k, 0.7, B.smooth01(0.96, 1.0, t))                             # the very end rubbed pale
            flute = 0.96 + 0.04 * math.cos((i % SIDES) * 2 * math.pi / SIDES * 3)
            return (k * flute, k * flute * 0.97, k * flute * 0.9)
        B.add(v, f, 'horn', B.HEAD, col)
        # the root: a mound of fur and a collar of short hanks lying along the horn
        c = V(8.75, 2.2 * sy, 14.0)
        vs, fs = B.sphere(c, (1.5, 1.45, 1.0), 10, 6)
        B.add(vs, fs, 'fur', B.HEAD, 0.92, fur=lambda i, co: (0.5, 0.4))
        out = (V(*ctrl[3]) - V(*ctrl[1])).normalized()
        s, nn, _ = B.frame_from(out)
        for k in range(5):
            a = 2 * math.pi * (k + 0.3) / 5
            sp = s * math.cos(a) + nn * math.sin(a)
            B.clump(c + sp * 0.75 - out * 0.3, (out * 0.8 + sp * 0.55).normalized(), rng.uniform(1.5, 2.0), 1.0,
                    (B.GRAV * 0.6 - sp * 0.5).normalized(), B.HEAD, shade=rng.uniform(0.9, 1.0), curl=0.4, nrm=sp,
                    thick=0.75)


def tail_tuft(B):
    """A heavy tail, thick at the rump and tapering, with a tassel of long hanks at its end and a fringe along it."""
    V = B.V
    rng = random.Random(7)
    pts = B.catmull(B.A['tail_path'], 5)
    SIDES = 9
    v, f, ts = B.sweep(pts, lambda t: B.lerp(1.15, 0.52, t ** 0.8), SIDES, cap_tip=False)
    B.add(v, f, 'fur', [B.tail_w(t) for t in ts], lambda i, co: 0.86, fur=lambda i, co, ts=ts: (B.lerp(0.75, 0.5, ts[i]), 0.8))
    n = len(pts)
    # the fringe under the tail
    for k in range(4):
        t = 0.2 + 0.2 * k
        i = int(t * (n - 1))
        p = pts[i]
        d = (pts[min(i + 1, n - 1)] - pts[i - 1]).normalized()
        for sy in (1, -1):
            B.clump(p + V(0, 0.3 * sy, -0.3), (d * 0.4 + B.GRAV + V(0, 0.3 * sy, 0)).normalized(), rng.uniform(2.2, 2.8),
                    1.15, B.GRAV, B.tail_w(t), shade=rng.uniform(0.8, 0.9), curl=0.25, nrm=V(0, sy, 0), thick=0.7)
    # the tassel
    tip = pts[-1]
    tdir = (pts[-1] - pts[-3]).normalized()
    s, n_, _ = B.frame_from(tdir)
    T3 = {'tail3': 1}
    for k in range(9):
        a = 2 * math.pi * k / 9
        spread = s * math.cos(a) + n_ * math.sin(a)
        d = tdir + spread * (0.5 if k % 2 else 0.8)
        B.clump(tip - tdir * 1.0 + spread * 0.2, d, rng.uniform(3.2, 4.2), 1.5, (B.GRAV + tdir * 0.3).normalized(),
                T3, shade=rng.uniform(0.68, 0.8), curl=0.45, nrm=spread, thick=0.8)
    B.clump(tip - tdir * 0.6, tdir, 4.2, 1.7, B.GRAV, T3, shade=0.8, curl=0.3, thick=0.85, big=True)


def claws(B, paw):
    """Four heavy curved claws, one on each toe: dark horn at the root, worn pale at the point. paw.c is the paw's
    centre, paw.tip_x its front edge, paw.s its size, paw.bone the bone it rides."""
    V, s = B.V, paw.s
    for ty, back in zip(BODY.TOE_Y, BODY.TOE_BACK):
        y = paw.c.y + ty * 1.08 * s
        x0 = paw.tip_x - (back + 0.55) * s
        splay = ty * 0.1
        pts = B.catmull([V(x0 - 0.3 * s, y, 0.82 * s), V(x0 + 0.35 * s, y + splay * s, 0.98 * s),
                         V(x0 + 1.05 * s, y + splay * 2 * s, 0.72 * s), V(x0 + 1.5 * s, y + splay * 2.6 * s, 0.12 * s)], 2)
        v, f, ts = B.sweep(pts, lambda t: (0.34 * (1 - t) ** 0.85 + 0.035) * s, 6, flat=1.15)
        B.add(v, f, 'claw', {paw.bone: 1},
              lambda i, co, ts=ts: (lambda k: (k, k * 0.97, k * 0.9))(B.lerp(0.5, 1.0, B.smooth01(0.1, 0.75, ts[i]))))


T = None        # the toon script's namespace: boss.py sets it

PARTS = {
    'horns_0_bull': horns_bull,
    'tail_0_tuft': tail_tuft,
    'limbs_0_claws': claws,
}
