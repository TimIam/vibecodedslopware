# The other horns in the real look: ram, antlers, short (horns_3_none has no mesh). Rigid on `head`, rooted on the
# crown at (8.7, +-2.0, 14.2) like the bull horns, each root in a mound of fur with a collar of short hanks.

import math
import random

from . import kit as K
from .kit import V, lerp, smooth01, ivory, noise3, fbm


def collar(B, sy, out, c=None, n=5, seed=5, L=(1.5, 2.0)):
    """The root of a horn: a mound of fur and short hanks lying along the horn (as horns_0_bull has)."""
    rng = random.Random(seed + sy)
    c = c or V(8.75, 2.2 * sy, 14.0)
    vs, fs = B.sphere(c, (1.5, 1.45, 1.0), 10, 6)
    B.add(vs, fs, 'fur', B.HEAD, 0.92, fur=lambda i, co: (0.5, 0.4))
    out = out.normalized()
    s, nn, _ = B.frame_from(out)
    for k in range(n):
        a = 2 * math.pi * (k + 0.3) / n
        sp = s * math.cos(a) + nn * math.sin(a)
        B.clump(c + sp * 0.75 - out * 0.3, (out * 0.8 + sp * 0.55).normalized(), rng.uniform(*L), 1.0,
                (B.GRAV * 0.6 - sp * 0.5).normalized(), B.HEAD, shade=rng.uniform(0.9, 1.0), curl=0.4, nrm=sp, thick=0.75)


def horns_ram(B):
    """A ram's horns: a heavy keeled spiral beside each temple, out of the crown, back and down round the ear, forward
    and up again, the tip flicking out; deep growth rings all the way, a flat front face, the keel on the outside of
    the curl; stained dark in the grooves and at the root, worn pale along the keel, a dark blunt tip."""
    for sy in (1, -1):
        C = V(8.3, 4.9 * sy, 12.9)                     # the middle of the curl
        ax = V(0.0, 0.8 * sy, 0.6).normalized()        # the curl's axis: out and up
        u = V(1, 0, 0)
        w = ax.cross(u).normalized() * sy
        if w.z < 0:
            w = -w
        N, turns = 58, 1.3
        pts, cen = [V(8.75, 1.7 * sy, 13.2)], [C - ax * 1.4]
        for i in range(N + 1):
            t = i / N
            a = math.radians(75) + turns * 2 * math.pi * t
            r = lerp(3.0, 1.35, t ** 0.9)
            off = ax * lerp(-1.1, 1.7, t)
            pts.append(C + (u * math.cos(a) + w * math.sin(a)) * r + off)
            cen.append(C + off)
        n = len(pts)
        fr = []
        for i in range(n):
            d = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
            out = pts[i] - cen[i]
            out = (out - d * out.dot(d)).normalized()
            fr.append((d, d.cross(out).normalized(), out))
        SIDES = 9

        def rad(t, a, i):
            r = 1.3 * (1 - t) ** 0.62 + 0.1
            r *= lerp(0.8, 1.0, smooth01(0.0, 0.06, t))
            keel = max(0.0, math.sin(a)) ** 3                                # the outside of the curl
            flatf = max(0.0, math.cos(a - math.radians(200))) ** 2           # the flat front face
            r *= 1 + 0.2 * keel - 0.14 * flatf
            if t < 0.9:
                r *= 1.05 if i % 2 else 0.9                                   # crest / groove
            return r
        v, f, ts, ang = K.tube(pts, rad, SIDES, tip=True, root=True, fr=fr)

        def col(i, co):
            t, a = ts[i], ang[i]
            ring = i // SIDES
            k = lerp(0.52, 1.0, smooth01(0.0, 0.22, t))                       # stained where it leaves the fur
            if t < 0.9:
                k *= 1.0 if ring % 2 else 0.66                                # dark in the grooves
            k *= lerp(0.9, 1.08, max(0.0, math.sin(a)) ** 2)                  # the keel rubbed pale
            k *= lerp(0.9, 1.06, noise3(co, 1.4, 2))
            k *= lerp(1.0, 0.45, smooth01(0.82, 0.97, t))                     # dark tip
            return ivory(min(1.0, k))
        B.add(v, f, 'horn', B.HEAD, col)
        collar(B, sy, V(-0.4, 0.6 * sy, 0.5), seed=11)


def horns_antlers(B):
    """A stag's antlers: from a knobbed burr on each side a beam sweeps out, up and back; a brow tine forward low
    down, a second tine above it, two tines off the beam and a forked top. Rough and stained brown along the beams
    (pearling), polished pale at the points."""
    for sy in (1, -1):
        rng = random.Random(3 + sy)

        def P(x, y, z):
            return V(x, y * sy, z)

        def branch(ctrl, r0, r1, n, sides, pale_from=0.55, rough=1.0, root=True, seed=0):
            pts, _ = K.resample(ctrl, n, 5)
            L = sum((b - a).length for a, b in zip(pts, pts[1:]))

            def rad(t, a, i):
                r = lerp(r0, r1, t ** 0.85) * (1 - smooth01(0.9, 1.0, t) * 0.75)
                r *= 1 + 0.07 * math.cos(2 * a)                                   # a little flattened
                r *= 1 + rough * 0.13 * (noise3((t * L * 1.6, a * 1.3, seed), 1.0, 7) - 0.5) * (1 - smooth01(0.3, 0.8, t))
                return r
            v, f, ts, ang = K.tube(pts, rad, sides, tip=True, root=root)

            def col(i, co):
                t = ts[i]
                k = lerp(0.5, 0.66, noise3(co, 2.2, 5))                           # brown, stained, grooved
                k *= 0.86 + 0.14 * math.cos(ang[i] * 3 + noise3(co, 0.5, 2) * 5)
                k = lerp(k, 1.0, smooth01(pale_from, 0.98, t))                    # polished points
                return ivory(k)
            B.add(v, f, 'horn', B.HEAD, col)
            return pts
        beam = branch([P(8.65, 1.7, 13.5), P(8.7, 2.0, 14.0), P(8.3, 3.6, 15.8), P(7.4, 5.5, 17.4), P(6.2, 7.3, 18.6),
                       P(4.8, 8.9, 19.5), P(3.5, 10.2, 20.2)], 0.98, 0.2, 16, 8, 0.72, seed=1)
        # the burr: a knobbed ring where the antler leaves the pedicle
        d = (beam[3] - beam[1]).normalized()
        v, f, rows = K.revolve(beam[2], d, [(0.9, -0.3), (1.38, -0.12), (1.42, 0.1), (1.0, 0.32)], 10,
                               wob=lambda k, i: 1 + (0.12 if k % 2 else -0.05) * (1 if i in (1, 2) else 0))
        B.add(v, f, 'horn', B.HEAD, lambda i, co: ivory(0.5 + 0.2 * noise3(co, 3.0, 1)), fix_winding=False)
        branch([P(8.4, 3.0, 14.9), P(9.6, 3.9, 15.3), P(11.0, 4.5, 16.3), P(11.7, 4.6, 17.7)], 0.56, 0.1, 7, 6, 0.4, seed=2)     # brow tine
        branch([P(8.1, 4.2, 16.3), P(9.2, 5.0, 16.9), P(10.2, 5.5, 18.0), P(10.5, 5.7, 19.0)], 0.5, 0.1, 6, 6, 0.4, seed=3)      # bez tine
        branch([P(7.2, 5.9, 17.6), P(8.4, 6.6, 18.7), P(9.2, 7.1, 20.3)], 0.55, 0.1, 6, 6, 0.4, seed=4)                         # forward tine
        branch([P(5.4, 8.2, 19.1), P(6.2, 9.4, 20.0), P(6.4, 10.4, 21.2)], 0.48, 0.1, 6, 6, 0.4, seed=5)                        # back tine
        branch([P(4.5, 9.2, 19.6), P(3.6, 9.3, 20.6), P(3.3, 9.0, 21.4)], 0.4, 0.08, 5, 5, 0.4, seed=6)                         # the fork
        collar(B, sy, V(-0.1, 0.7 * sy, 0.7), seed=17, n=4, L=(1.2, 1.6))


def horns_short(B):
    """Stubby cow horns: thick at the root, straight out sideways, a little up and forward, blunt; growth rings and
    a flaking skin at the root, cream in the middle, the last quarter dark and worn smooth, a chipped end."""
    for sy in (1, -1):
        rng = random.Random(9 + sy)
        ctrl = [(8.6, 1.4 * sy, 13.5), (8.7, 2.0 * sy, 13.9), (8.95, 3.6 * sy, 14.6), (9.3, 5.0 * sy, 15.3),
                (9.75, 6.2 * sy, 16.2)]
        pts, _ = K.resample(ctrl, 16, 5)
        SIDES = 9

        def rad(t, a, i):
            r = 1.2 * (1 - t) ** 0.5 + 0.2
            r *= 1 - 0.55 * smooth01(0.9, 1.0, t)                                 # the blunt end
            r *= 1 + 0.07 * math.sin(t * 46) * (1 - smooth01(0.25, 0.55, t))      # rings near the root
            r *= 1 + 0.05 * math.cos(2 * a + 0.6)
            return r
        v, f, ts, ang = K.tube(pts, rad, SIDES, tip=True, root=True)
        v[-2] = v[-2] + V(rng.uniform(-0.06, 0.06), 0, rng.uniform(-0.05, 0.05))

        def col(i, co):
            t = ts[i]
            k = lerp(0.56, 1.0, smooth01(0.03, 0.3, t))
            k *= lerp(1.0, 0.86, 0.5 - 0.5 * math.sin(t * 46)) if t < 0.5 else 1.0
            k *= lerp(0.92, 1.05, noise3(co, 1.6, 3))
            k *= lerp(1.0, 0.4, smooth01(0.64, 0.8, t))                           # the dark last quarter
            k = lerp(k, 0.62, smooth01(0.95, 1.0, t))                             # rubbed pale at the very end
            return ivory(k)
        B.add(v, f, 'horn', B.HEAD, col)
        collar(B, sy, V(0.15, 0.85 * sy, 0.5), seed=23)


PARTS = {
    'horns_1_ram': horns_ram,
    'horns_2_antlers': horns_antlers,
    'horns_4_short': horns_short,
}
