# The parts painted on an eyeball: iris, pupil, catch-light, lid. Each is a cap, a round patch that follows the ball's
# own surface and stands off it by a hair, so the parts stack as clean circles. (They used to be small balls pushed into
# the big one: those cut through each other in flecks, and the catch-light stood off the eye as a loose white dot with an
# outline of its own.) Used by every toon and real script that draws an eye.

import math
import bmesh
from mathutils import Vector


def cap(look, deg, seg=12, rings=2, lift=1.0, tall=1.0):
    """A cap of the unit ball, `deg` degrees wide from its middle (which lies along `look`) to its rim, at radius
    `lift`; `tall` stretches it upwards. Returns (verts, faces), wound outwards."""
    d = Vector(look).normalized()
    a = Vector((0, 0, 1)).cross(d)
    a = a.normalized() if a.length > 1e-4 else Vector((0, 1, 0))
    b = d.cross(a)
    vs, fs = [d * lift], []
    for r in range(1, rings + 1):
        for s in range(seg):
            p = 2 * math.pi * s / seg
            u = (a * math.cos(p) + b * (math.sin(p) * tall)) * (math.radians(deg) * r / rings)
            t = u.length
            vs.append((d * math.cos(t) + u * (math.sin(t) / t)) * lift)
    for s in range(seg):
        fs.append((0, 1 + s, 1 + (s + 1) % seg))
        for r in range(rings - 1):
            i, j = 1 + r * seg, 1 + (r + 1) * seg
            fs.append((i + s, j + s, j + (s + 1) % seg, i + (s + 1) % seg))
    return vs, fs


def unit(bm, seg, on=None):
    """The unit ball the kits' ball() and sphere() start from; with on=(look, deg[, lift[, tall]]) only that cap of it, so
    ball(centre, radii of the eye, 'eye_hi', on=...) lies on the eye drawn with the same centre and radii."""
    if on is None:
        bmesh.ops.create_uvsphere(bm, u_segments=seg[0], v_segments=seg[1], radius=1.0)
        return
    vs, fs = cap(on[0], on[1], max(seg[0], 8), 2, on[2] if len(on) > 2 else 1.05,
                 on[3] if len(on) > 3 else 1.0)
    vs = [bm.verts.new(v) for v in vs]
    for f in fs:
        bm.faces.new([vs[i] for i in f])
