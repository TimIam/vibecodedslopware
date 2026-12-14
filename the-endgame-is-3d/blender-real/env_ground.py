# The Endgame is 3D, real look: what grows in the Clearing's meadow: wildflower clumps and grass tufts.
#
# Grass is instanced by the tens of thousands, so a tuft is 40-80 triangles: thin curved blades, each with BOTH faces
# (the `grass` material is single-sided) carrying one upward-leaning normal, so the meadow shades evenly from every
# side instead of half the blades going dark. Vertex colours run from a dark damp root to a pale tip. The engine bends
# a tuft in the wind by (height / 2.2)^2: the roots stay planted.

import math
import random
from mathutils import Vector

from env_util import TAU, UP, lerp, clamp, fit, center_xy
import env_trees as T


def blade(fol, base, h, width, d, lean, mi, tone=1.0, href=None, dry=0.0):
    """One blade from base: h tall, leaning along d (a flat direction) by lean. Two quads' worth: a quad and a tip."""
    base = Vector(base)
    d = Vector((d[0], d[1], 0)).normalized()
    side = Vector((-d.y, d.x, 0))
    href = href or h

    def at(t):
        return base + UP * (h * t * (1 - 0.3 * lean * t * t)) + d * (lean * h * t * t)

    def col(p):
        t = clamp((p.z - base.z) / href)
        l = lerp(0.46, 1.0, t ** 0.8) * tone
        return (l * (1 + (0.1 + dry) * t), l * (1 + 0.02 * t), l * (1 - 0.22 * t - dry * 0.4 * t))

    def nrm(t):
        return (UP * 1.0 + d * 0.35 * t).normalized()
    w0, w1 = width, width * 0.62
    b0, b1 = at(0.0), at(0.52)
    tip = at(1.0)
    q = [b0 - side * w0 / 2, b0 + side * w0 / 2, b1 + side * w1 / 2, b1 - side * w1 / 2]
    fol.poly(q, [(0, 0)] * 4, [nrm(0), nrm(0), nrm(0.5), nrm(0.5)], [col(p) for p in q], mi)
    t3 = [q[3], q[2], tip]
    fol.poly(t3, [(0, 0)] * 3, [nrm(0.5), nrm(0.5), nrm(1.0)], [col(p) for p in t3], mi)


def blades(fol, rng, at, count, spread, h, width, mi=0, href=None):
    """A clump of count blades round `at`: the middle ones tall and upright, the outer ones shorter and splayed."""
    at = Vector(at)
    href = href or h
    for i in range(count):
        a = i / count * TAU + rng.uniform(-0.5, 0.5)
        r = math.sqrt((i + 0.5) / count) * spread * rng.uniform(0.7, 1.0)
        hh = h * rng.uniform(0.6, 1.0) * (1.08 - 0.42 * r / max(spread, 1e-6))
        la = a + rng.uniform(-0.6, 0.6)
        blade(fol, at + Vector((math.cos(a) * r, math.sin(a) * r, 0)), hh, width * rng.uniform(0.8, 1.2), (math.cos(la), math.sin(la)),
              rng.uniform(0.25, 0.5) + 0.35 * r / max(spread, 1e-6), mi, tone=rng.uniform(0.86, 1.06), href=href,
              dry=0.12 if rng.random() < 0.2 else 0.0)


def flower(fol, rng, base, h, r, mi_stem, mi_petal, mi_center, petals=5):
    """A wildflower: a thin leaning stem (a three-sided prism) and an open head facing mostly up."""
    base = Vector(base)
    lean = Vector((rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), 0))
    top = base + lean * h + UP * h
    rs = (0.036, 0.022)
    rings = []
    for p, rr in zip((base, top), rs):
        rings.append([p + Vector((math.cos(k / 3 * TAU), math.sin(k / 3 * TAU), 0)) * rr for k in range(3)])
    for a, b in zip(rings, rings[1:]):
        for k in range(3):
            q = [a[k], a[(k + 1) % 3], b[(k + 1) % 3], b[k]]
            ns = [((p - base) * Vector((1, 1, 0))).normalized() * 0.4 + UP * 0.9 for p in q]
            cs = [(lerp(0.5, 0.9, clamp((p.z - base.z) / h)),) * 3 for p in q]
            fol.poly(q, [(0, 0)] * 4, ns, cs, mi_stem, double=False)
    T.flower_head(fol, top, r, petals, mi_petal, mi_center, lean * 1.5 + UP + Vector((rng.uniform(-0.25, 0.25), rng.uniform(-0.25, 0.25), 0)),
                  rng, cup=0.22)


def flowers(M, name, petal, seed, box, count=5, petals=5):
    rng = random.Random(seed)
    fol = T.Foliage()
    for i in range(count):
        a = i / count * TAU + rng.uniform(-0.4, 0.4)
        d = math.sqrt((i + 0.6) / count) * 0.78
        flower(fol, rng, (math.cos(a) * d, math.sin(a) * d * 0.8, 0), rng.uniform(0.5, 0.86), rng.uniform(0.24, 0.32), 0, 1, 2,
               petals=petals)
    # a few broad leaves at the foot
    for i in range(4):
        a = rng.uniform(0, TAU)
        blade(fol, (math.cos(a) * 0.3, math.sin(a) * 0.3, 0), rng.uniform(0.3, 0.5), 0.2, (math.cos(a), math.sin(a)), 0.9, 0,
              tone=0.95, href=0.9)
    ob = fol.obj(name, [M['grass'], M[petal], M['flower_center']])
    T.apply_nrm(ob)
    fit(ob, size=(box[0], box[1]), zmax=box[2], center=True)
    return ob


def grass_tuft(M, name, seed, count, h, spread, width, box):
    rng = random.Random(seed)
    fol = T.Foliage()
    blades(fol, rng, (0, 0, 0), count, spread, h, width, 0)
    ob = fol.obj(name, [M['grass']])
    T.apply_nrm(ob)
    fit(ob, size=(box[0], box[1]), zmax=box[2], center=True)
    return ob


def makers(M):
    return {
        'flowers_1': lambda: flowers(M, 'flowers_1', 'petal_white', 401, (1.89, 1.44, 0.92), petals=7),
        'flowers_2': lambda: flowers(M, 'flowers_2', 'petal_yellow', 402, (1.79, 2.11, 0.83), petals=5),
        'flowers_3': lambda: flowers(M, 'flowers_3', 'petal_pink', 403, (2.36, 1.92, 0.86), petals=5),
        'grass_tuft_1': lambda: grass_tuft(M, 'grass_tuft_1', 501, 10, 1.22, 0.5, 0.15, (1.57, 1.86, 1.22)),
        'grass_tuft_2': lambda: grass_tuft(M, 'grass_tuft_2', 502, 7, 0.98, 0.4, 0.14, (1.3, 1.17, 0.98)),
        'grass_tuft_3': lambda: grass_tuft(M, 'grass_tuft_3', 503, 13, 1.48, 0.66, 0.16, (2.13, 2.37, 1.48)),
    }
