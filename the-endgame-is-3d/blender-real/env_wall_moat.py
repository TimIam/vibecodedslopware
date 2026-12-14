# The Endgame is 3D, real look, Level 5: the moat and its bank (rubble pads for filled cells, the old bridge's piles,
# reeds, a lily pad, the drawbridge's landing and chain posts) and the city behind the wall (three backdrop houses, a
# church spire, the keep). Measures are the toon twin's (blender/env_wall.py).
#
# The city houses are drawn a hundred and more at a time, in fog, from above: they are kept light (a few hundred
# triangles) and spend them on the roof. The spire and the keep stand once or twice in a picture.

import bmesh
import math
import random
from mathutils import Vector, Matrix, Euler

from env_wall_kit import (K, Plane, Drum, Flat, south, north, east, west, hsh, warm, ashlar, boards, strap, window, slope, cone, ridge_caps,
                          reg, rbox, radial, STONE_MIX, RUBBLE_MIX, TAU, lerp, clamp, smoothstep, fbm, UP)
from env_wall_wall import chain, cap_tone


# ================================================================================================ the moat

def moat_fill(v):
    """A filled water cell (6 x 6): a pad of rubble just above the water. Square on purpose: grid-true."""
    k = K()
    seed = 2300 + v
    R = random.Random(seed)
    # the packed fill: a lumpy square pad, its skirt going down under the water
    n = 4

    def top(s, t):
        x, y = lerp(-2.9, 2.9, s), lerp(-2.9, 2.9, t)
        e = max(abs(x), abs(y)) / 2.9
        return Vector((x, y, 0.95 - 0.5 * smoothstep(0.6, 1.0, e) + 0.22 * fbm((x * 0.6, y * 0.6, seed), 2)))
    k.grid(top, n, n, 'stone_dark', lambda p, nn: warm(0.78 + 0.2 * hsh(seed, round(p.x * 2), round(p.y * 2)), 0.2), smooth=False)
    for (ax, ay, bx, by, hint) in ((-2.9, -2.9, 2.9, -2.9, (0, -1, 0)), (2.9, -2.9, 2.9, 2.9, (1, 0, 0)), (2.9, 2.9, -2.9, 2.9, (0, 1, 0)), (-2.9, 2.9, -2.9, -2.9, (-1, 0, 0))):
        for i in range(n):
            a = Vector((lerp(ax, bx, i / n), lerp(ay, by, i / n), 0))
            b = Vector((lerp(ax, bx, (i + 1) / n), lerp(ay, by, (i + 1) / n), 0))
            ta = top((a.x + 2.9) / 5.8, (a.y + 2.9) / 5.8)
            tb = top((b.x + 2.9) / 5.8, (b.y + 2.9) / 5.8)
            k.face([ta, tb, Vector((b.x * 1.02, b.y * 1.02, -2.0)), Vector((a.x * 1.02, a.y * 1.02, -2.0))], 'stone_dark', [0.72, 0.72, 0.45, 0.45], hint=hint)
    mats = ('stone', 'stone_dark', 'wood', 'stone_light', 'wood_dark', 'stone')
    for i in range(6):
        x, y = -1.7 + (i % 3) * 1.7 + R.uniform(-0.3, 0.3), -0.95 + (i // 3) * 1.9 + R.uniform(-0.3, 0.3)
        m = mats[(i + v) % 6]
        if m.startswith('wood'):
            a = R.uniform(0, math.pi)
            d = Vector((math.cos(a), math.sin(a), 0)) * 1.6
            k.beam(Vector((x, y, 1.15)) - d, Vector((x, y, 1.3)) + d, 0.7, 0.55, m, lambda p, nn: warm(1.0 if nn.z > 0.5 else 0.82, 0.2))
        else:
            k.stone((x, y, 1.15), (R.uniform(1.6, 2.2), R.uniform(1.5, 2.0), R.uniform(0.9, 1.4)), seed + i, m, warm(R.uniform(0.88, 1.08), R.uniform(-1, 1)), tilt=0.35)
    for i in range(5):
        k.rock((R.uniform(-2.3, 2.3), R.uniform(-2.3, 2.3), 0.85), (0.8, 0.7, 0.5), seed + 20 + i, ('stone', 'stone_light', 'stone_dark')[i % 3], R.uniform(0.85, 1.05), tilt=0.5)
    ob = k.obj('moat_fill_%d' % (v + 1), wet=0.5, lichen=0.0, seed=seed, splash=0.0, ao=0.55, ao_dist=1.5, floor=None)
    return reg(ob, '6 x 6 (one water cell)', 'rubble pad for a filled cell (g.water.a == 2); top at +1.7, skirt down to -2 under the water')


def bridge_pile(v):
    """What is left of the old bridge: an oak pile standing out of the water, rotten at the top."""
    k = K()
    seed = 2400 + v
    R = random.Random(seed)
    H = (5.2, 3.6)[v]
    lean = Vector(((0.5, -0.9)[v], (0.2, 0.4)[v], 0))
    segs = 9
    zs = [-3.0, -0.4, 0.5, H * 0.45, H * 0.8, H]
    rings = []
    for j, z in enumerate(zs):
        c = lean * (max(0.0, z) / H)
        r = 1.12 - 0.05 * j
        ring = []
        for i in range(segs):
            a = i / segs * TAU
            rr = r * (1 + 0.07 * math.sin(a * 3 + seed) + 0.05 * hsh(seed, i))       # not quite round, grooved
            zz = z
            if j == len(zs) - 1:
                zz += (0.9 * hsh(seed, i, 7) - 0.2) if v == 1 else 0.12 * hsh(seed, i, 7)
            ring.append(k.bm.verts.new((c.x + math.cos(a) * rr, c.y + math.sin(a) * rr, zz)))
        rings.append(ring)
    for j in range(len(zs) - 1):
        for i in range(segs):
            i2 = (i + 1) % segs
            t = warm(0.84 + 0.2 * hsh(seed, i), 0.3)
            f = k._f([rings[j][i], rings[j][i2], rings[j + 1][i2], rings[j + 1][i]], 'wood_dark' if j < 3 else 'wood', t, True)
    cen = lean + Vector((0, 0, H - (0.5 if v == 1 else 0.1)))
    top = rings[-1]
    for i in range(segs):
        k.face([cen, top[i].co, top[(i + 1) % segs].co], 'wood_light' if v == 1 else 'wood', [0.7, 1.05, 1.05], hint=UP)       # the end grain, checked from the heart
    if v == 0:
        k.lathe((lean.x * 0.75, lean.y * 0.75), [(1.02, H * 0.72), (1.02, H * 0.72 + 0.4)], segs, 'metal_dark', 0.9, smooth=False)
    else:
        for i in range(3):
            a = R.uniform(0, TAU)
            b = lean + Vector((math.cos(a) * 0.5, math.sin(a) * 0.5, H - 0.2))
            k.face([b, b + Vector((0.3, 0.1, 0)), b + Vector((0.2 * math.cos(a), 0.2 * math.sin(a), R.uniform(0.7, 1.1)))], 'splinter', [0.8, 0.8, 1.05], hint=(math.cos(a), math.sin(a), 0.3))
    # weed and moss where the water laps it
    k.lathe((0, 0), [(1.75, 0.02), (1.5, 0.35), (1.22, 0.95)], segs, 'moss', lambda p, nn: warm(0.8 + 0.3 * hsh(seed, round(p.x * 3), round(p.y * 3)), 0.3), smooth=True)
    ob = k.obj('bridge_pile_%d' % (v + 1), wet=1.6, lichen=0.0, seed=seed, splash=0.0, ao=0.5, ao_dist=1.5, floor=None, age=1.2)
    return reg(ob, '2 across', 'old bridge pile, %.1f tall (3 more under the water line)' % H)


def reeds(v):
    """A clump of reeds: long creased blades, the second kind with brown heads (bulrush)."""
    k = K()
    seed = 2500 + v
    R = random.Random(seed)
    n = (9, 10)[v]
    for i in range(n):
        a = R.uniform(0, TAU)
        r = R.uniform(0.0, 1.15)
        base = Vector((math.cos(a) * r, math.sin(a) * r, 0))
        hgt = R.uniform(3.6, 6.0)
        ld = Vector((math.cos(a + 0.5), math.sin(a + 0.5), 0))
        lean = R.uniform(0.08, 0.34)
        side = Vector((-ld.y, ld.x, 0))
        head = v == 1 and i % 3 == 0
        tone = R.uniform(0.8, 1.08)
        dry = R.random() < 0.25
        segs = 3
        prev = None
        for j in range(segs + 1):
            t = j / segs
            p = base + Vector((0, 0, hgt * t)) + ld * lean * hgt * t * t * (1.6 if not head else 0.5)
            w = (0.3 if head else 0.42) * (1 - t * 0.85)
            c = tone * lerp(0.7, 1.1, t)
            col = (c * (1.12 if dry else 1.0), c, c * (0.75 if dry else 1.0)) if not (dry and t > 0.6) else (c * 1.2, c * 1.05, c * 0.7)
            row = (p - side * w, p + ld * w * 0.35, p + side * w, col)
            if prev:
                for a0, a1, b0, b1 in ((prev[0], prev[1], row[0], row[1]), (prev[1], prev[2], row[1], row[2])):
                    if j == segs:
                        k.face([a0, a1, p], 'reed', [prev[3], prev[3], col], hint=ld, smooth=True)
                    else:
                        k.face([a0, a1, b1, b0], 'reed', [prev[3], prev[3], col, col], hint=ld, smooth=True)
            prev = row
        if head:
            tip = base + Vector((0, 0, hgt)) + ld * lean * hgt * 0.5
            k.rod([tip - Vector((0, 0, 1.75)), tip - Vector((0, 0, 0.25))], 0.26, 'reed_head', lambda p, nn: warm(0.9 + 0.2 * hsh(seed, round(p.z * 5)), 0.3), segs=5)
            k.rod([tip - Vector((0, 0, 0.25)), tip + Vector((0, 0, 0.5))], 0.05, 'reed', 0.9, segs=3)
    ob = k.obj('reeds_%d' % (v + 1), lichen=0.0, seed=seed, splash=0.0, ao=0.0, weather=0.0)
    return reg(ob, '~2.5 across', 'reeds %s, 4-6 tall (double-sided blades)' % ('with brown heads' if v else 'plain'))


def lily_pad():
    """A lily pad lying on the water, a white flower open beside its notch."""
    k = K()
    n = 11
    ring = [Vector((math.cos(i / n * TAU * 0.92 + 0.3) * 1.6, math.sin(i / n * TAU * 0.92 + 0.3) * 1.25, 0.1 + 0.05 * (i % 2))) for i in range(n + 1)]
    mid = [Vector((p.x * 0.55, p.y * 0.55, 0.16)) for p in ring]
    for i in range(n):
        k.face([Vector((0, 0, 0.14)), mid[i], mid[i + 1]], 'lily', [1.12, 1.0, 1.0], hint=UP, smooth=True)
        k.face([mid[i], ring[i], ring[i + 1], mid[i + 1]], 'lily', [1.0, 0.82 + 0.1 * (i % 2), 0.82 + 0.1 * (i % 2), 1.0], hint=UP, smooth=True)
    c = Vector((0.5, 0.35, 0.2))
    for ring_i, (cnt, rr, up, sc) in enumerate(((7, 0.62, 0.22, 0.95), (5, 0.38, 0.42, 1.05))):
        for i in range(cnt):
            a = i / cnt * TAU + ring_i * 0.4
            d = Vector((math.cos(a), math.sin(a), 0))
            s = Vector((-d.y, d.x, 0))
            k.face([c + d * 0.08, c + d * rr * 0.6 + s * 0.17 + UP * up * 0.5, c + d * rr + UP * up, c + d * rr * 0.6 - s * 0.17 + UP * up * 0.5], 'petal_white',
                   [0.85 * sc, sc, 1.05 * sc, sc], hint=UP, smooth=True)
    k.rock(c + UP * 0.3, (0.3, 0.3, 0.28), 1, 'goods_orange', 1.1, sub=1, jit=0.0, smooth=True)
    ob = k.obj('lily_pad', lichen=0.0, seed=1, splash=0.0, ao=0.0, weather=0.0)
    return reg(ob, '3.2 x 2.5', 'lily pad with a white bud, lies on the water')


def landing():
    """The drawbridge's outer landing: worn flagstones on a kerbed bed, 31 x 13, centred world (861, 77)."""
    k = K()
    k.box((-15.5, -6.5, -0.5), (15.5, 6.5, 0.5), 'stone_dark', lambda p, n: warm(0.8, 0.2), nobottom=True)
    ashlar(k, Flat(0.62), -15.3, 15.3, -6.3, 6.3, 26, course=(2.9, 3.4), bw=(3.6, 6.2), relief=(0.0, 0.2), joint=0.09, groove=0.14, col=99, chip=0.2,
           mix=(('stone', 0.6), ('stone_light', 0.22), ('stone_dark', 0.18)), tone=(0.84, 1.06), bottoms=True, missing=0, back='crack')
    ob = k.obj('drawbridge_landing', lichen=0.5, seed=26, splash=0.0, ao=0.5, ao_dist=1.5)
    return reg(ob, '31 x 13', 'cut-stone slab where the drawbridge lands, 0.85 tall; place at world (861, 77)')


def chain_post():
    """A drawbridge chain post: an eight-sided stone bollard, an iron band and ring, a few links hanging from it."""
    k = K()
    tone = lambda p, n: warm(0.9 + 0.12 * hsh(3, round(p.x * 2), round(p.y * 2), round(p.z)), 0.3)      # noqa: E731
    k.lathe((0, 0), [(1.45, 0.0), (1.45, 0.7), (1.12, 1.0), (1.0, 3.9), (1.2, 4.15), (1.25, 4.6), (0.85, 5.1), (0.0, 5.2)], 8, 'stone', tone, smooth=False, a0=TAU / 16,
            a1=TAU + TAU / 16)
    k.lathe((0, 0), [(1.1, 3.1), (1.1, 3.55)], 8, 'metal_dark', 0.95, smooth=False, a0=TAU / 16, a1=TAU + TAU / 16)
    k.beam((0, -1.05, 3.32), (0, -1.6, 3.32), 0.3, 0.3, 'metal_dark', 1.0)
    chain(k, (0, -1.6, 3.3), (0.1, -1.75, 0.5), link=0.8, w=0.42, t=0.16)
    ob = k.obj('chain_post', lichen=0.6, seed=3, splash=0.8, ao=0.5, ao_dist=1.5)
    return reg(ob, '2 x 2', 'drawbridge chain post, 5.2 tall; two of them at world (847, 72) and (874, 72)')


# ================================================================================================ the city behind

def strips(k, S, u0, u1, z0, z1, m, nu, nv, tone):
    k.grid(lambda s, t: S.P(lerp(u0, u1, s), lerp(z0, z1, t)), nu, nv, m, tone, hint=S.N((u0 + u1) / 2))


def frame(k, S, u0, u1, z0, z1, seed, studs=3, braces=True, d=0.2, rail=None):
    """An oak frame on a plastered wall: sill and plate, posts, studs, a rail, corner braces."""
    t = lambda i: warm(0.84 + 0.2 * hsh(seed, i), 0.3)      # noqa: E731
    k.slab(S, u0, u1, z0, z0 + 0.55, d + 0.06, 'wood_dark', t(1), back=0.0)
    k.slab(S, u0, u1, z1 - 0.55, z1, d + 0.06, 'wood_dark', t(2), back=0.0)
    for i in range(studs + 2):
        u = lerp(u0 + 0.3, u1 - 0.3, i / (studs + 1))
        w = 0.3 if i in (0, studs + 1) else 0.2
        k.slab(S, u - w, u + w, z0 + 0.55, z1 - 0.55, d, 'wood_dark', t(3 + i), back=0.0)
    if rail:
        k.slab(S, u0, u1, rail - 0.2, rail + 0.2, d, 'wood_dark', t(9), back=0.0)
    if braces:
        for sx, ua in ((1, u0 + 0.6), (-1, u1 - 0.6)):
            ub = ua + sx * (u1 - u0) / (studs + 1) * 0.9
            k.slab_poly(S, [(ua - 0.22, z0 + 0.55), (ua + 0.22, z0 + 0.55), (ub + 0.22, z1 - 0.55), (ub - 0.22, z1 - 0.55)], d - 0.02, 'wood_dark', t(11 + sx), back=0.0)


def small_window(k, S, u, z, w, h, lit, frame_m='wood_dark', shut=None):
    k.patch(S, [(u - w / 2, z), (u + w / 2, z), (u + w / 2, z + h), (u - w / 2, z + h)], 0.07, 'window_lit' if lit else 'window_dark', 1.0)
    k.slab(S, u - w / 2 - 0.3, u + w / 2 + 0.3, z - 0.35, z, 0.32, frame_m, 0.92, back=0.0)
    k.slab(S, u - 0.09, u + 0.09, z, z + h, 0.14, frame_m, 0.8, back=0.0)
    if shut:
        for sx in (-1, 1):
            c = u + sx * (w / 2 + 0.5)
            k.slab(S, c - 0.45, c + 0.45, z, z + h, 0.16, shut, 0.9 + 0.1 * sx, back=0.0)


def dormer(k, x, y0, z0, w, h, depth, roof, lit, seed, wall='plaster'):
    """A little gabled window standing out of a south slope: its front at y0, its sill at z0."""
    F = south(y0)
    k.patch(F, [(x - w / 2, z0), (x + w / 2, z0), (x + w / 2, z0 + h), (x, z0 + h + w * 0.45), (x - w / 2, z0 + h)], 0.0, wall, lambda p, n: warm(0.95, 0.3))
    small_window(k, F, x, z0 + 0.5, w * 0.5, h - 0.7, lit)
    for sx in (-1, 1):
        k.face([(x + sx * w / 2, y0, z0), (x + sx * w / 2, y0 + depth, z0 + depth * 0.9), (x + sx * w / 2, y0 + depth, z0 + h), (x + sx * w / 2, y0, z0 + h)], wall, 0.8, hint=(sx, 0, 0))
        O = Vector((x + sx * (w / 2 + 0.3), y0 - 0.35, z0 + h - 0.15))
        if sx < 0:
            slope(k, O, (0, 1, 0), (w / 2 + 0.3, 0, w * 0.45 + 0.15), depth + 0.35, math.hypot(w / 2 + 0.3, w * 0.45 + 0.15), roof, seed + sx, cw=1.5, ex=1.2, lift=0.14, hang=0.1)
        else:
            slope(k, O + Vector((0, depth + 0.35, 0)), (0, -1, 0), (-(w / 2 + 0.3), 0, w * 0.45 + 0.15), depth + 0.35, math.hypot(w / 2 + 0.3, w * 0.45 + 0.15), roof, seed + sx, cw=1.5,
                  ex=1.2, lift=0.14, hang=0.1)


def stack(k, cx, y0, y1, z0, z1, seed, pots=2, w=2.6):
    """A chimney stack for the skyline: plain shaft in three lifts, a cap, clay pots."""
    R = random.Random(seed)
    n = 3
    for i in range(n):
        za, zb = lerp(z0, z1, i / n), lerp(z0, z1, (i + 1) / n)
        t = warm(R.uniform(0.8, 1.0), R.uniform(-1, 1))
        k.box((cx - w / 2, y0, za), (cx + w / 2, y1, zb - 0.06), 'stone' if i != 1 else 'stone_dark', lambda p, nn, t=t: tuple(v * (1.0 if nn.y < 0.5 else 0.85) for v in t), nobottom=True)
    k.box((cx - w / 2 - 0.3, y0 - 0.3, z1), (cx + w / 2 + 0.3, y1 + 0.3, z1 + 0.6), 'stone_light', cap_tone, bevel=0.15)
    for i in range(pots):
        px = cx + (i - (pots - 1) / 2) * 1.2
        k.lathe((px, (y0 + y1) / 2), [(0.5, z1 + 0.6), (0.4, z1 + 1.5), (0.5, z1 + 1.6)], 5, 'roof_tile', warm(0.9, 0.3), smooth=True, cap_top=True)


def city_house(v):
    """Backdrop houses for inside the wall: tall and narrow under steep roofs, lamp-lit windows on the south side.
    1: a jettied timber-framed house under clay tiles. 2: a stone merchant's house, its crow-stepped gable to the
    street, slated. 3: a low old house, plaster and oak under brown thatch."""
    k = K()
    seed = 3000 + v
    W, D, wh, rh = ((13.0, 11.0, 17.0, 27.0), (15.0, 12.0, 21.0, 32.0), (12.0, 12.0, 14.0, 24.0))[v]
    wall = ('plaster', 'stone', 'plaster')[v]
    roof = ('roof_tile', 'roof_slate', 'thatch_dark')[v]
    F, E, Wt, B_ = south(-D / 2), east(W / 2), west(-W / 2), north(D / 2)
    wt = lambda p, n: warm(0.9 + 0.1 * hsh(seed, round(p.x / 4), round(p.z / 5)), 0.3)      # noqa: E731
    jet = 0.7 if v == 0 else 0.0                  # the upper floor's jetty
    fz = 8.2 if v == 0 else wh                    # where the upper floor begins
    strips(k, F, -W / 2, W / 2, 0, fz, wall if v else 'stone', 3, 2, wt)
    if jet:
        FJ = south(-D / 2 - jet)
        strips(k, FJ, -W / 2 - 0.2, W / 2 + 0.2, fz, wh, wall, 3, 2, wt)
        k.face([(-W / 2 - 0.2, -D / 2 - jet, fz), (W / 2 + 0.2, -D / 2 - jet, fz), (W / 2 + 0.2, -D / 2, fz), (-W / 2 - 0.2, -D / 2, fz)], 'wood_dark', 0.6, hint=(0, 0, -1))
        for sx in (-1, 1):
            k.face([(sx * (W / 2 + 0.2), -D / 2 - jet, fz), (sx * (W / 2 + 0.2), -D / 2, fz), (sx * (W / 2 + 0.2), -D / 2, wh), (sx * (W / 2 + 0.2), -D / 2 - jet, wh)], wall, 0.86, hint=(sx, 0, 0))
        for i in range(5):       # the joist ends that carry it
            u = lerp(-W / 2 + 0.6, W / 2 - 0.6, i / 4)
            k.box((u - 0.3, -D / 2 - jet - 0.1, fz - 0.7), (u + 0.3, -D / 2, fz), 'wood_dark', 0.85)
    for S in (E, Wt):
        strips(k, S, -D / 2, D / 2, 0, wh, wall, 1, 2, lambda p, n: warm(0.86, 0.3))
    k.patch(B_, [(-W / 2, 0), (W / 2, 0), (W / 2, wh), (-W / 2, wh)], 0.0, wall, 0.8)
    eave = wh - (1.0 if v == 1 else 0.6)
    lit = lambda i: hsh(seed, i) < 0.6      # noqa: E731
    if v == 1:      # gable to the street: ridge along Y, the gable crow-stepped
        top = rh - 1.0
        for S in (F, B_):
            k.patch(S, [(-W / 2, wh), (W / 2, wh), (0, top)], 0.0, wall, lambda p, n: warm(0.95, 0.3))
        hw = W / 2 + 0.4
        L = math.hypot(hw, rh - eave)
        for sx in (-1, 1):
            O = (sx * hw, -D / 2 + 0.5, eave) if sx > 0 else (-hw, D / 2 + 0.6, eave)
            slope(k, O, (0, 1, 0) if sx > 0 else (0, -1, 0), (-sx * hw, 0, rh - eave), D + 0.1, L, roof, seed + sx, cw=1.7, ex=1.6, lift=0.16, tone=(0.78, 1.1), rag=0.12)
        k.beam((0, -D / 2 + 0.5, rh + 0.05), (0, D / 2 + 0.7, rh + 0.05), 0.7, 0.5, 'stone_dark', lambda p, n: warm(0.95, 0.2))
        ns = 4
        for sx in (-1, 1):       # crow steps
            for j in range(ns):
                za, zb = lerp(wh - 0.6, top + 1.2, j / ns), lerp(wh - 0.6, top + 1.2, (j + 1) / ns)
                ua, ub = (W / 2 + 0.3) * (1 - j / ns), (W / 2 + 0.3) * (1 - (j + 1) / ns) - 0.15
                k.box((min(sx * ua, sx * ub), -D / 2 - 0.25, za - 1.2), (max(sx * ua, sx * ub), -D / 2 + 0.85, zb + 0.45), 'stone',
                      lambda p, n, j=j: warm((0.96 if n.z > 0.5 else 0.9) * (0.9 + 0.08 * hsh(seed, j, sx)), 0.3), nobottom=True)
        k.box((-0.9, -D / 2 - 0.3, top - 0.6), (0.9, -D / 2 + 0.85, top + 2.3), 'stone', cap_tone, bevel=0.2)
        small_window(k, F, 0.0, wh + 1.6, 1.9, 2.8, True, 'stone_light')
        for z in (7.2, 14.0):
            k.slab(F, -W / 2, W / 2, z - 0.35, z + 0.3, 0.25, 'stone_light', lambda p, n: warm(0.96, 0.3), back=0.0, bevel=0.1)
        for sx in (-1, 1):
            for j in range(6):
                w = 1.7 if j % 2 else 1.1
                a = sx * W / 2
                k.slab(F, min(a, a - sx * w), max(a, a - sx * w), j * wh / 6 + 0.15, (j + 1) * wh / 6 - 0.15, 0.2, 'stone_light', warm(0.9 + 0.1 * hsh(seed, j, sx), 0.3), back=0.0)
        k.slab_poly(F, [(-1.7, 0), (1.7, 0), (1.7, 4.2), (0, 5.6), (-1.7, 4.2)], 0.22, 'stone_light', warm(0.96, 0.3), back=0.0)
        k.patch(F, [(-1.2, 0), (1.2, 0), (1.2, 4.0), (0, 4.9), (-1.2, 4.0)], 0.26, 'wood_dark', 0.85)
        for i, (u, z) in enumerate([(-4.4, 2.2), (4.4, 2.2), (-3.6, 8.6), (3.6, 8.6), (-3.6, 15.4), (3.6, 15.4), (0.0, 9.0)]):
            small_window(k, F, u, z, 1.9, 2.9 if i else 2.6, lit(i), 'stone_light')
        stack(k, -4.9, 1.0, 3.6, wh + 3.0, rh + 1.2, seed + 5, pots=2)
    else:
        for S in (E, Wt):
            k.patch(S, [(-D / 2, wh), (D / 2, wh), (0, rh - 1.0)], 0.0, wall, lambda p, n: warm(0.9, 0.3))
        hw = D / 2 + 1.2 + jet * 0.5
        cyr = -jet * 0.5
        L = math.hypot(hw, rh - eave)
        if v == 0:
            kw = dict(cw=1.5, ex=1.5, lift=0.16, tone=(0.74, 1.1), tint=0.8, rag=0.12, slip=0.04)
            slope(k, (-W / 2 - 1.0, cyr - hw, eave), (1, 0, 0), (0, hw, rh - eave), W + 2.0, L, roof, seed, alt=('roof_shingle', 0.06), **kw)
            slope(k, (W / 2 + 1.0, cyr + hw, eave), (-1, 0, 0), (0, -hw, rh - eave), W + 2.0, L, roof, seed + 1, coarse=True, **kw)
            ridge_caps(k, -W / 2 - 1.0, W / 2 + 1.0, cyr, rh + 0.2, 'roof_tile', seed + 2, n=6, r=0.5, tone=(0.74, 1.0))
            dormer(k, -2.6, cyr - hw * 0.68, eave + (rh - eave) * 0.3, 3.0, 2.4, 3.2, roof, True, seed + 7)
            frame(k, FJ, -W / 2 - 0.2, W / 2 + 0.2, fz, wh, seed, studs=4, rail=fz + (wh - fz) * 0.38)
            k.slab(F, -W / 2, W / 2, 0.0, 1.0, 0.2, 'stone_dark', 0.85, back=0.0)
            k.slab(F, -4.9, -2.5, 0.0, 6.0, 0.14, 'wood_dark', 0.82, back=0.0)                     # the door
            k.slab(F, -5.3, -2.1, 6.0, 6.6, 0.3, 'wood_dark', 0.95, back=0.0)
            small_window(k, F, 2.6, 2.6, 4.2, 3.2, lit(0))                                     # the shop window
            k.slab(F, 0.2, 5.0, 5.9, 6.3, 0.9, 'cloth_green', lambda p, n: warm(1.0 if n.z > 0.3 else 0.8, 0.2), back=0.0)   # its pentice
            for i, u in enumerate((-3.5, 3.5)):
                small_window(k, FJ, u, fz + 3.6, 2.2, 2.8, lit(2 + i), shut=SHUT_C[i])
            for sx, S in ((1, E), (-1, Wt)):
                k.slab(S, -D / 2, D / 2, wh - 0.5, wh, 0.15, 'wood_dark', 0.85, back=0.0)
                k.slab(S, -0.25, 0.25, wh, rh - 2.0, 0.15, 'wood_dark', 0.85, back=0.0)
            stack(k, 3.5, 1.0, 3.6, wh + 2.5, rh + 1.5, seed + 5, pots=2)
        else:
            import env_wall_kit as KIT
            KIT.thatch(k, W, D, eave, rh, 1.2, 1.0, seed, tiers=2, sag=0.5, bulge=0.9, thick=0.9, step=0.4, rag=0.8, nx=6, m='thatch_dark', ridge_m='thatch_dark', ligger=None)
            frame(k, F, -W / 2, W / 2, 1.0, wh - 0.4, seed, studs=3, rail=wh * 0.52)
            k.slab(F, -W / 2 - 0.1, W / 2 + 0.1, 0.0, 1.0, 0.24, 'stone_dark', 0.85, back=0.0)
            k.slab(F, 1.6, 3.8, 1.0, 6.2, 0.14, 'wood_dark', 0.82, back=0.0)
            for i, (u, z) in enumerate([(-3.2, 3.2), (-3.2, wh * 0.52 + 1.6), (2.8, wh * 0.52 + 1.6)]):
                small_window(k, F, u, z, 2.0, 2.4, lit(i), shut=SHUT_C[i % 2] if i else None)
            for sx, S in ((1, E), (-1, Wt)):
                k.slab(S, -D / 2, D / 2, wh - 0.5, wh, 0.15, 'wood_dark', 0.85, back=0.0)
                k.slab(S, -0.25, 0.25, wh, rh - 2.0, 0.15, 'wood_dark', 0.85, back=0.0)
            stack(k, -3.0, 1.0, 3.6, wh + 2.5, rh + 1.5, seed + 5, pots=1)
    ob = k.obj('city_house_%d' % (v + 1), lichen=0.6, seed=seed, splash=1.5, ao=0.5, ao_dist=4.0, samples=10, age=1.0)
    return reg(ob, '%d x %d' % (W, D), 'backdrop house, %d tall, %s roof' % (rh, roof.replace('roof_', '').replace('_dark', '')))


SHUT_C = ('cloth_blue', 'cloth_green')


def lancet(k, S, u, z, w, h, lit, d=0.3):
    """A pointed window: a dressed surround standing proud, the glass in it."""
    pts = lambda g: [(u - w / 2 - g, z - g), (u + w / 2 + g, z - g), (u + w / 2 + g, z + h * 0.72), (u, z + h + g * 1.4), (u - w / 2 - g, z + h * 0.72)]      # noqa: E731
    k.slab_poly(S, pts(0.45), d, 'stone_light', warm(0.98, 0.3), back=0.0)
    k.patch(S, pts(0.0), d + 0.04, 'window_lit' if lit else 'window_dark', 1.0)


def city_spire():
    """A church tower and its slated spire, 59 tall: one lit window, louvred belfry lights, a gilt ball."""
    k = K()
    w, hb = 4.6, 34.0
    rows = [hb * i / 13 for i in range(14)]
    F = south(-w)
    ashlar(k, F, -w, w, 0.0, hb, 31, rows=rows, bw=(2.2, 3.8), relief=(0.0, 0.18), joint=0.1, groove=0.2, tone=(0.82, 1.06), chip=0.15, col=99, back='stone_dark')
    for S in (east(w), west(-w)):
        ashlar(k, S, -w, w, 0.0, hb, 32 + S.n.x, rows=rows[::2] + [hb], bw=(3.2, 5.0), relief=(0.0, 0.18), joint=0.1, groove=0.2, tone=(0.8, 1.02), chip=0.0, col=99,
               back='stone_dark')
    k.patch(north(w), [(-w, 0), (w, 0), (w, hb), (-w, hb)], 0.0, 'stone', 0.8)
    for sx in (-1, 1):       # clasping buttresses on the street corners, stepping in twice
        for (z0, z1, d) in ((0, 12, 1.0), (12, 23, 0.65), (23, 31, 0.35)):
            k.box((sx * w - (0.9 if sx > 0 else d), -w - d, z0), (sx * w + (d if sx > 0 else 0.9), -w + 0.9, z1), 'stone_light', lambda p, n: warm(1.04 if n.z > 0.5 else 0.92, 0.3),
                  bevel=0.3, nobottom=True)
    lancet(k, F, 0.0, 21.5, 2.0, 6.0, True)
    for u in (-1.6, 1.6):       # belfry lights with louvres
        k.slab_poly(F, [(u - 1.2, 27.2), (u + 1.2, 27.2), (u + 1.2, 30.9), (u, 32.4), (u - 1.2, 30.9)], 0.28, 'stone_light', warm(0.97, 0.3), back=0.0)
        k.patch(F, [(u - 0.8, 27.6), (u + 0.8, 27.6), (u + 0.8, 30.8), (u, 31.8), (u - 0.8, 30.8)], 0.3, 'crack', 0.9)
        for j in range(4):
            k.slab(F, u - 0.8, u + 0.8, 27.8 + j * 0.8, 28.15 + j * 0.8, 0.42, 'wood_dark', 0.85, back=0.0)
    k.slab(F, -w - 0.1, w + 0.1, 12.0, 12.8, 0.4, 'stone_light', warm(1.0, 0.3), bevel=0.2)
    k.box((-w - 0.55, -w - 0.55, hb), (w + 0.55, w + 0.55, hb + 1.4), 'stone_light', cap_tone, bevel=0.35)
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.box((sx * (w + 0.1) - 0.7, sy * (w + 0.1) - 0.7, hb + 1.4), (sx * (w + 0.1) + 0.7, sy * (w + 0.1) + 0.7, hb + 4.6), 'stone_light', cap_tone, taper=(0.3, 0.3))
    cone(k, (0, 0), 5.3, hb + 1.4, 3.0, hb + 10.0, 'roof_slate', 33, around=14, ex=1.5, tone=(0.8, 1.1))
    cone(k, (0, 0), 3.0, hb + 10.0, 0.7, hb + 21.5, 'roof_slate', 34, around=10, ex=1.5, tone=(0.8, 1.1), tip=hb + 24.0, hang=0.0)
    k.rock((0, 0, hb + 24.4), (1.5, 1.5, 1.5), 3, 'gold', 1.0, sub=1, jit=0.0, tilt=0.0, smooth=True)
    ob = k.obj('city_spire', lichen=0.7, seed=31, splash=1.5, ao=0.5, ao_dist=4.0, streaks=[(hb, 10.0, 0.5), (12.0, 6.0, 0.4)])
    return reg(ob, '10 x 10', 'backdrop church spire, 59 tall, slate, gold tip, one lit window')


def city_keep():
    """The castle keep behind the gate: a great square tower, two round turrets on its street corners under slate
    caps, lit lancets, the city's flag."""
    k = K()
    W, D, H = 32.0, 22.0, 50.0
    F = south(-D / 2)
    rows = [H * i / 15 for i in range(16)]
    ashlar(k, F, -W / 2 + 3.0, W / 2 - 3.0, 0.0, H, 41, rows=rows, bw=(4.0, 6.5), relief=(0.0, 0.22), joint=0.12, groove=0.22, tone=(0.82, 1.05), chip=0.15,
           col=99, back='stone_dark')
    for S in (east(W / 2), west(-W / 2)):
        strips(k, S, -D / 2, D / 2, 0, H, 'stone', 2, 5, lambda p, n: warm(0.82 + 0.1 * hsh(41, round(p.y / 5), round(p.z / 6)), 0.3))
    k.patch(north(D / 2), [(-W / 2, 0), (W / 2, 0), (W / 2, H), (-W / 2, H)], 0.0, 'stone', 0.78)
    k.slab(F, -W / 2 + 4.0, W / 2 - 4.0, H - 4.5, H - 3.0, 0.8, 'stone_light', warm(0.98, 0.3), bevel=0.3)
    for i in range(11):       # corbels under the parapet
        u = -W / 2 + 6.0 + i * 2.0
        k.slab(F, u - 0.5, u + 0.5, H - 6.2, H - 4.5, 0.7, 'stone_light', warm(0.9 + 0.1 * hsh(41, i), 0.3))
    for i in range(6):
        cx = -W / 2 + 2.9 + i * 5.25
        if abs(cx) > W / 2 - 5:
            continue
        k.box((cx - 1.7, -D / 2 - 0.6, H), (cx + 1.7, -D / 2 + 2.0, H + 3.5), 'stone', lambda p, n: warm(0.96, 0.2), nobottom=True)
        k.box((cx - 1.85, -D / 2 - 0.75, H + 3.5), (cx + 1.85, -D / 2 + 2.15, H + 4.0), 'stone_light', cap_tone, bevel=0.3)
    k.box((-W / 2, -D / 2 - 0.6, H - 3.0), (W / 2, -D / 2 + 2.0, H + 0.6), 'stone', lambda p, n: warm(1.0 if n.z > 0.5 else 0.92, 0.2))
    k.box((-W / 2, -D / 2 + 2.0, H - 0.1), (W / 2, D / 2, H + 1.6), 'stone', lambda p, n: warm(0.98 if n.z > 0.5 else 0.86, 0.2))
    A = 2.5
    for sx in (-1, 1):
        cc = (sx * W / 2, -D / 2)
        Dt = Drum(cc[0], cc[1], 4.6, 4.4, H + 5.0)
        trows = [(H + 5.0) * i / 16 for i in range(17)]
        ashlar(k, Dt, -4.6 * A, 4.6 * A, 0.0, H + 5.0, 42 + sx, rows=trows, bw=(3.0, 4.6), relief=(0.0, 0.2), joint=0.12, groove=0.2, tone=(0.82, 1.05), chip=0.1, col=99)
        k.lathe(cc, [(4.45, 0), (4.25, H + 5.0)], 4, 'stone', 0.84, a0=-math.pi / 2 + A, a1=1.5 * math.pi - A)
        k.lathe(cc, [(4.4, H + 5.0), (5.4, H + 5.0)], 10, 'crack', 1.0, smooth=False)
        k.lathe(cc, [(5.4, H + 5.0), (5.4, H + 7.5)], 10, 'stone_light', lambda p, n: warm(0.94 + 0.1 * hsh(sx, round(p.x), round(p.y)), 0.3), smooth=False)
        cone(k, cc, 5.9, H + 7.3, 0.6, H + 15.8, 'roof_slate', 43 + sx, around=14, ex=1.5, tone=(0.8, 1.1), tip=H + 17.0)
        p = Dt.P(0.0, 0)
        k.slab(Dt, -0.5, 0.5, 30.0, 34.5, 0.06, 'crack', 0.9, back=0.0)
        k.slab(Dt, -0.5, 0.5, 44.0, 48.0, 0.06, 'crack', 0.9, back=0.0)
    for i, (u, z) in enumerate([(-8, 30), (0, 30), (8, 30), (-8, 18), (8, 18), (0, 40)]):
        lancet(k, F, u, z, 2.4, 5.0, i not in (1, 4))
    # the great door
    k.slab_poly(F, [(-3.6, 0), (3.6, 0), (3.6, 7.5), (0, 11.0), (-3.6, 7.5)], 0.4, 'stone_light', warm(0.97, 0.3), back=0.0)
    k.patch(F, [(-2.8, 0), (2.8, 0), (2.8, 7.3), (0, 10.0), (-2.8, 7.3)], 0.44, 'wood_dark', 0.85)
    # the flag
    k.rod([(0, 0, H + 1.6), (0, 0, H + 13.0)], 0.28, 'wood_dark', 0.9, segs=5)

    def flag(s, t):
        x = 0.3 + 6.7 * s
        return Vector((x, 0.45 * math.sin(s * 5.0) * s, H + 12.6 - 4.0 * t - 0.8 * s + (0.9 * (1 - abs(2 * t - 1)) * s if s > 0.7 else 0.0) * 0))
    k.grid(flag, 6, 3, 'cloth_red', lambda p, n: warm(0.86 + 0.2 * abs(math.sin(p.x * 2.5)), 0.2), hint=(0, -1, 0), smooth=True)
    ob = k.obj('city_keep', lichen=0.6, seed=41, splash=2.0, ao=0.5, ao_dist=5.0, streaks=[(H - 4.5, 14.0, 0.55), (H + 5.0, 10.0, 0.4)])
    return reg(ob, '32 x 22', 'backdrop castle keep, 54 to the merlons, turrets to 67, flag to 63; stands behind the gate (world x 860)')
