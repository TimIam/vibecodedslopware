# The Endgame is 3D, real look, Level 3 (the Farms): what grows and stands in the fields: wheat, cabbages, haycocks,
# post-and-rail fence, the scarecrow, and the two far-field rows. Each maker returns one object built near the toon
# twin's size; env_farms.py fits it to the twin's box and names it.
#
# Crops are drawn double-sided and without shadows by the engine (js/world3d.js prop batches, js/levels3d/farms.js),
# and from one side only (the camera looks north and down), so their blades and leaves are single sheets whose faces
# look south-up, carrying a shading normal bent toward the sky: a field lights like the ground it stands on instead of
# going dark on the camera's side (the sun is behind the scenery).

import math
import random
from mathutils import Vector

import env_util as U
from env_util import TAU, lerp, clamp, smoothstep, fbm
from env_farms_kit import K, X, Y, Z, SOUTH_UP, mul3, mix3, finish_solid, ligger_ring

# ------------------------------------------------------------------------------------------------ wheat

W_FOOT = (0.42, 0.47, 0.26)     # green-gold in the shade at the foot
W_STEM = (0.70, 0.66, 0.38)
W_NECK = (0.86, 0.79, 0.48)
W_EAR = (0.92, 0.84, 0.54)
W_TIP = (1.0, 0.95, 0.70)


def _sky(tilt=0.0):
    def fn(co):
        return Vector((co.x * tilt, -0.22, 1.0))
    return fn


BACK = Vector((0.0, 0.03, -0.012))      # where a sheet's second face stands: a hair behind the first


def _stalk(k, rnd, base, lean, h, w=0.2, ear_l=1.25, ear_w=0.34, awn=True, tone=1.0, both=False):
    """One stalk of ripe wheat: a thin straw and a long nodding ear, flat sheets that look at the camera. both: a
    second face a hair behind each, looking north with the same sky normal, for a model that may be turned round."""
    base = Vector(base)
    top = base + Vector((lean[0], lean[1], h))
    sky = _sky()
    cf, cn = mul3(W_FOOT, tone), mul3(W_NECK, tone)
    d = (Vector((lean[0], lean[1], 0)) * 0.35 + Vector((rnd.uniform(-0.25, 0.25), rnd.uniform(-0.3, 0.0), 1))).normalized()
    s = (X - d * d.x).normalized()
    ce, ct = mul3(W_EAR, tone), mul3(W_TIP, tone)
    p1, p2, p3 = top + d * ear_l * 0.28, top + d * ear_l * 0.72, top + d * ear_l
    e = p3 + d * rnd.uniform(0.35, 0.6) + s * rnd.uniform(-0.3, 0.3)
    for sgn in ((1, -1) if both else (1,)):
        o = BACK if sgn < 0 else Vector()
        want = SOUTH_UP * sgn
        k.face([base - X * w / 2 + o, base + X * w / 2 + o, top + X * w * 0.26 + o, top - X * w * 0.26 + o], 'wheat', [cf, cf, cn, cn], want=want, nrm=sky)
        k.grid([[top - s * ear_w * 0.22 + o, top + s * ear_w * 0.22 + o], [p1 - s * ear_w * 0.5 + o, p1 + s * ear_w * 0.5 + o],
                [p2 - s * ear_w * 0.4 + o, p2 + s * ear_w * 0.4 + o]], 'wheat', lambda i, j: (cn, ce, ct)[i], smooth=True, want=want, nrm=sky)
        k.face([p2 - s * ear_w * 0.4 + o, p2 + s * ear_w * 0.4 + o, p3 + o], 'wheat', [ct, ct, ct], want=want, nrm=sky)
        if awn:
            k.face([p2 - s * ear_w * 0.3 + o, p2 + s * ear_w * 0.3 + o, e + o], 'wheat', [ce, ce, ct], want=want, nrm=sky)


def _tiller(k, rnd, base, a, h, reach, w=0.3, tone=1.0, both=False):
    """A leaf: up from the foot and arching over, green-gold."""
    base = Vector(base)
    d = Vector((math.cos(a), math.sin(a) * 0.5, 0))
    p = [base, base + d * reach * 0.35 + Z * h, base + d * reach + Z * h * 0.72]
    ws = [w, w * 0.85, w * 0.2]
    cs = [mul3(W_FOOT, tone * 0.9), mul3(mix3(W_FOOT, W_STEM, 0.45), tone), mul3(W_STEM, tone)]
    for sgn in ((1, -1) if both else (1,)):
        o = BACK if sgn < 0 else Vector()
        k.grid([[q - X * ww / 2 + o, q + X * ww / 2 + o] for q, ww in zip(p, ws)], 'wheat', lambda i, j: cs[i], smooth=True, want=SOUTH_UP * sgn, nrm=_sky())
def wheat(M, name, seed):
    """A clump of ripe wheat for one sown place: rules footprint r 2, about 8 x 4 x 5, wider along the row (x): three
    short drills of straws with nodding ears, leaves below. One material, one mesh (farms.js draws the standing wheat
    itself, swaying)."""
    rnd = random.Random(seed)
    k = K(M, 'wheat')
    n = 24
    for i in range(n):
        r = i % 3
        x0 = lerp(-3.45, 3.65, (i + 0.5) / n) + rnd.uniform(-0.25, 0.25)
        y0 = (-1.3, 0.0, 1.3)[r] + rnd.uniform(-0.3, 0.3)
        h = rnd.uniform(3.15, 3.8) + 0.12 * r
        _stalk(k, rnd, (x0, y0, 0.0), (x0 * 0.06 + rnd.uniform(-0.4, 0.45), rnd.uniform(-0.4, 0.25)), h, awn=i % 2 == 0, tone=rnd.uniform(0.88, 1.0))
    for i in range(10):
        x0 = lerp(-3.3, 3.5, (i + 0.5) / 10) + rnd.uniform(-0.3, 0.3)
        _tiller(k, rnd, (x0, rnd.uniform(-1.5, 1.4), 0.0), rnd.uniform(0, TAU), rnd.uniform(1.6, 2.7), rnd.uniform(0.9, 1.6), tone=rnd.uniform(0.85, 1.0))
    return k.finish(name)


def wheat_down(M, name, seed):
    """Trampled wheat: stalks pressed flat, pointing along +X (the instance is turned to the prop's fallA), the ears
    at the far end, on a mat of broken straw."""
    rnd = random.Random(seed + 77)
    k = K(M, 'wheat')
    up = lambda co: Vector((0, -0.1, 1))
    # the mat
    n = 9
    ring = []
    for i in range(n):
        a = i / n * TAU
        r = rnd.uniform(0.8, 1.05)
        ring.append(Vector((1.0 + math.cos(a) * 2.5 * r, math.sin(a) * 2.2 * r, 0.11)))
    c = k.bm.verts.new((1.0, 0.0, 0.17))
    vs = [k.bm.verts.new(p) for p in ring]
    for i in range(n):
        k.face([c, vs[i], vs[(i + 1) % n]], 'wheat', [mul3(W_STEM, 0.8), mul3(W_FOOT, 0.9), mul3(W_FOOT, 0.9)], want=Z, nrm=up)
    m = 11
    for i in range(m):
        y0 = lerp(-1.5, 1.5, i / (m - 1)) + rnd.uniform(-0.15, 0.15)
        a = (i / (m - 1) - 0.5) * 0.8 + rnd.uniform(-0.18, 0.18)
        d = Vector((math.cos(a), math.sin(a), 0))
        s = Vector((-d.y, d.x, 0))
        p0 = Vector((rnd.uniform(-1.55, -0.9), y0 * 0.6, 0.14))
        L = rnd.uniform(2.9, 3.7)
        p1 = p0 + d * L + Vector((0, 0, 0.08))
        tn = rnd.uniform(0.85, 1.0)
        k.face([p0 - s * 0.12, p0 + s * 0.12, p1 + s * 0.08, p1 - s * 0.08], 'wheat',
               [mul3(W_FOOT, tn), mul3(W_FOOT, tn), mul3(W_NECK, tn), mul3(W_NECK, tn)], want=Z, nrm=up)
        e0 = p1 - d * 0.05 + Vector((0, 0, 0.03))
        em = e0 + d * 0.55
        e1 = e0 + d * 1.35
        k.face([e0, em - s * 0.26, e1, em + s * 0.26], 'wheat', [mul3(W_EAR, tn), mul3(W_EAR, tn), mul3(W_TIP, tn), mul3(W_EAR, tn)], want=Z, nrm=up)
    return k.finish(name)


def field_wheat_row(M, name):
    """Scenery: 24 px of one sown row of standing wheat for the fields beyond the map (never trampled), set out every
    7 px in y and stretched to the field's width by the level. Other levels set it out turned half a turn as
    often as not, so every sheet in it has two faces (see _stalk)."""
    rnd = random.Random(905)
    k = K(M, 'wheat')
    n = 26
    for i in range(n):
        x0 = lerp(-11.3, 11.9, (i + 0.5) / n) + rnd.uniform(-0.3, 0.3)
        y0 = (-0.8, 0.0, 0.75)[i % 3] + rnd.uniform(-0.2, 0.2)
        _stalk(k, rnd, (x0, y0, 0.0), (rnd.uniform(-0.45, 0.5), rnd.uniform(-0.4, 0.25)), rnd.uniform(3.3, 3.95), awn=i % 3 == 0, tone=rnd.uniform(0.88, 1.0), both=True)
    for i in range(10):
        x0 = lerp(-11.2, 11.8, (i + 0.5) / 10) + rnd.uniform(-0.5, 0.5)
        _tiller(k, rnd, (x0, rnd.uniform(-0.9, 0.9), 0.0), rnd.uniform(0, TAU), rnd.uniform(1.7, 2.7), rnd.uniform(0.9, 1.6), tone=rnd.uniform(0.85, 1.0), both=True)
    return k.finish(name)


# ------------------------------------------------------------------------------------------------ cabbages

CB_HEART = (1.0, 1.0, 0.80)
CB_PALE = (0.86, 0.95, 0.68)
CB_MID = (0.66, 0.84, 0.60)
CB_OUT = (0.46, 0.68, 0.55)
CB_DARK = (0.35, 0.54, 0.46)
CB_RIB = (0.82, 0.93, 0.74)


def _cab_leaf(k, rnd, c, a, r0, r1, z1, w, tone=1.0, curl=0.35, rows=3, base=CB_OUT, edge=CB_DARK, z0=0.12):
    """One cabbage leaf from the stem outward: a dished sheet with a pale sunk midrib and a wavy edge."""
    c = Vector(c)
    d = Vector((math.cos(a), math.sin(a), 0))
    sd = Vector((-d.y, d.x, 0))
    P = []
    for i in range(rows + 1):
        t = i / rows
        ww = w * (0.42 + 2.1 * t * (1 - t) + 0.2 * t)
        r = lerp(r0, r1, t)
        z = z0 + z1 * (t ** 0.8) - curl * z1 * t ** 3
        P.append([c + d * (r - 0.1 * ww) - sd * ww / 2 + Z * (z + rnd.uniform(-0.07, 0.12)), c + d * r + Z * (z - 0.13 * ww),
                  c + d * (r - 0.1 * ww) + sd * ww / 2 + Z * (z + rnd.uniform(-0.07, 0.12))])

    def tf(i, j):
        t = i / rows
        col = CB_RIB if j == 1 else mix3(base, edge, 0.3 + 0.7 * t)
        return mul3(col, tone * (0.72 + 0.28 * smoothstep(0.0, 0.5, t)))
    k.grid(P, 'cabbage', tf, smooth=True, want=Z, nrm=lambda co: Vector(((co.x - c.x) * 0.22, (co.y - c.y) * 0.22 - 0.1, 1.0)))


def _cab_head(k, rnd, c, s=1.0, segs=8):
    c = Vector(c)
    prof = [(0.72 * s, 0.14), (1.2 * s, 0.62 * s), (1.34 * s, 1.22 * s), (1.08 * s, 1.86 * s), (0.5 * s, 2.24 * s), (0, 2.34 * s)]
    cols = [CB_DARK, CB_OUT, CB_MID, CB_PALE, CB_HEART, CB_HEART]
    lump = [[rnd.uniform(-0.06, 0.06) for _ in range(segs)] for _ in prof]
    k.lathe(prof, segs, 'cabbage', lambda i, j: mul3(cols[i], 0.93 + 0.07 * ((j + i) % 2)), smooth=True, center=c, phase=rnd.uniform(0, TAU),
            rfn=lambda i, j, a: 1 + lump[i][j], nrm=lambda co: Vector((co.x - c.x, co.y - c.y, (co.z - 0.5 * s) + 1.3)))


def _cabbage(k, rnd, c, s=1.0, outer=7, inner=3, segs=8):
    c = Vector(c)
    _cab_head(k, rnd, c, s, segs)
    ph = rnd.uniform(0, TAU)
    for i in range(inner):
        a = ph + (i + rnd.uniform(-0.15, 0.15)) / inner * TAU
        _cab_leaf(k, rnd, c, a, 0.55 * s, 1.62 * s, 1.75 * s, 1.75 * s, tone=rnd.uniform(0.92, 1.0), curl=-0.05, base=CB_MID, edge=CB_OUT, rows=2)
    ph += 0.4
    for i in range(outer):
        a = ph + (i + rnd.uniform(-0.2, 0.2)) / outer * TAU
        _cab_leaf(k, rnd, c, a, 0.8 * s, rnd.uniform(2.2, 2.6) * s, rnd.uniform(0.6, 1.2) * s, rnd.uniform(1.6, 2.1) * s, tone=rnd.uniform(0.84, 1.0),
                  curl=rnd.uniform(0.25, 0.7))


def cabbage(M, name, seed):
    """A cabbage: a tight pale head in wrapper leaves, a rosette of big blue-green outer leaves. Footprint r 2."""
    rnd = random.Random(seed)
    k = K(M, 'cabbage')
    _cabbage(k, rnd, (0, 0, 0), rnd.uniform(0.94, 1.04))
    return k.finish(name)


def cabbage_down(M, name, seed):
    """A trampled cabbage: the head burst and pressed flat, torn leaves thrown a little toward +X."""
    rnd = random.Random(seed + 31)
    k = K(M, 'cabbage')
    up = lambda co: Vector((0, -0.1, 1))
    k.lathe([(1.3, 0.08), (0.95, 0.42), (0.4, 0.58), (0, 0.6)], 7, 'cabbage', lambda i, j: (CB_OUT, CB_PALE, CB_HEART, CB_HEART)[i], center=(0.25, 0, 0),
            phase=rnd.uniform(0, TAU), squash=(1.15, 0.9), rfn=lambda i, j, a: 1 + rnd.uniform(-0.12, 0.12), nrm=lambda co: Vector((co.x * 0.3, co.y * 0.3, 1)))
    for i in range(9):
        a = rnd.uniform(0, TAU)
        r = rnd.uniform(0.7, 1.9)
        c = Vector((0.85 + math.cos(a) * r * 1.15, math.sin(a) * r * 0.85, rnd.uniform(0.07, 0.2)))
        t = rnd.uniform(0, TAU)
        d = Vector((math.cos(t), math.sin(t), 0))
        sd = Vector((-d.y, d.x, 0))
        L, wd = rnd.uniform(0.6, 1.0), rnd.uniform(0.4, 0.7)
        tn = (CB_DARK, CB_OUT, CB_MID)[i % 3]
        k.face([c - d * L, c - sd * wd + Z * 0.05, c + d * L * 0.2 + Z * 0.02], 'cabbage', [mul3(tn, 0.8), tn, CB_RIB], want=Z, nrm=up)
        k.face([c - d * L, c + d * L * 0.2 + Z * 0.02, c + sd * wd + Z * 0.05], 'cabbage', [mul3(tn, 0.8), CB_RIB, tn], want=Z, nrm=up)
        k.face([c - sd * wd + Z * 0.05, c + d * L, c + d * L * 0.2 + Z * 0.02], 'cabbage', [tn, mul3(tn, 1.05), CB_RIB], want=Z, nrm=up)
        k.face([c + d * L * 0.2 + Z * 0.02, c + d * L, c + sd * wd + Z * 0.05], 'cabbage', [CB_RIB, mul3(tn, 1.05), tn], want=Z, nrm=up)
    return k.finish(name)


def field_cabbage_row(M, name):
    """Scenery: three cabbages 8 apart for the fields beyond the map."""
    rnd = random.Random(907)
    k = K(M, 'cabbage')
    for i in range(3):
        _cabbage(k, rnd, (-8 + i * 8 + rnd.uniform(-0.5, 0.5), rnd.uniform(-0.45, 0.45), 0), rnd.uniform(0.92, 1.05), outer=6, inner=2, segs=6)
    return k.finish(name)


# ------------------------------------------------------------------------------------------------ hay

HAY_LOW = (0.74, 0.69, 0.5)
HAY_MID = (0.88, 0.84, 0.64)
HAY_TOP = (1.0, 0.96, 0.78)


def _prof_r(prof, z):
    for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
        if z0 <= z <= z1:
            return lerp(r0, r1, (z - z0) / max(1e-6, z1 - z0))
    return prof[-1][0]


def hay(M, name, v):
    """A haycock: hay forked up round a pole and combed down in layers, two straw ropes over the top weighted with
    stones. Footprint r 4 (4.4 at its widest), about 7 tall."""
    rnd = random.Random(500 + v)
    k = K(M, 'hay', 'wood_dark', 'rope', 'stone')
    H = [6.6, 7.3, 5.9][v]
    fat = [1.0, 0.92, 1.08][v]
    lean = Vector(([0.35, -0.5, 0.15][v], [0.1, 0.2, -0.3][v]))
    prof = [(3.7 * fat, 0.0), (4.3 * fat, 0.9), (4.15 * fat, 2.3), (3.45 * fat, 3.8), (2.4 * fat, 5.0), (1.2 * fat, 5.95), (0, 6.6)]
    prof = [(r, z * H / 6.6) for r, z in prof]
    segs = 12
    ph = rnd.uniform(0, TAU)

    def off(z):
        return (lean.x * z / H, lean.y * z / H)

    def lump(a, z):
        return 0.08 * fbm(Vector((math.cos(a) * 1.6, math.sin(a) * 1.6, z * 0.35)), 3, 40 + v)
    streak = [rnd.uniform(0.9, 1.0) for _ in range(segs)]

    def tf(i, j):
        t = i / (len(prof) - 1)
        return mul3(mix3(HAY_LOW, HAY_TOP, t ** 0.8), streak[j] * (0.94 if (i + j) % 2 else 1.0))
    k.lathe(prof, segs, 'hay', tf, smooth=True, phase=ph, rfn=lambda i, j, a: 1 + lump(a, prof[i][1]), off=lambda i: off(prof[i][1]))
    # the combed-down layers: each a skirt with a ragged hem standing proud of the one below
    for (za, zb, flare) in ((0.9, 0.52, 0.42), (0.62, 0.24, 0.5), (0.34, 0.04, 0.4)):
        za, zb = za * H, zb * H
        hem = [rnd.uniform(-0.3, 0.3) for _ in range(segs)]
        rows = [[], [], []]
        for j in range(segs):
            a = ph + (j + 0.5) / segs * TAU
            for row, z, ex in ((0, zb + hem[j] * 0.6 + 0.12, flare * 0.55), (1, zb + hem[j] * 0.6, flare), (2, za, 0.06)):
                r = _prof_r(prof, clamp(z, 0, H)) * (1 + lump(a, z)) + ex
                ox, oy = off(z)
                rows[row].append(Vector((ox + math.cos(a) * r, oy + math.sin(a) * r, max(z, 0.02))))
        rows[0] = [Vector((p.x * 0.9 + off(p.z)[0] * 0.1, p.y * 0.9 + off(p.z)[1] * 0.1, p.z)) for p in rows[0]]
        t0, t1 = zb / H, za / H
        k.grid(rows, 'hay', lambda i, j: mul3(mix3(HAY_LOW, HAY_TOP, (t0 if i < 2 else t1) ** 0.8), (0.5, 0.82, 1.0)[i] * streak[j]), smooth=True, close=True)
        for j in range(segs):
            if rnd.random() < 0.7:
                a, b = rows[1][j], rows[1][(j + 1) % segs]
                m = a.lerp(b, rnd.uniform(0.3, 0.7))
                d = Vector((m.x, m.y, 0)).normalized()
                k.face([a.lerp(m, 0.4), b.lerp(m, 0.4), m + d * rnd.uniform(0.1, 0.4) - Z * rnd.uniform(0.3, 0.7)], 'hay',
                       [mul3(HAY_MID, 0.8), mul3(HAY_MID, 0.8), mul3(HAY_LOW, 0.8)])
    # the pole
    top = Vector((lean.x, lean.y, H))
    k.rod(top - Z * 0.8, top + Vector((lean.x * 0.15, lean.y * 0.15, 0.95)), 0.2, 0.15, sides=5, role='wood_dark', tint=0.85)
    # two ropes over the top, a stone on each end
    for a0 in (ph + 0.5, ph + 0.5 + math.pi / 2):
        pts = []
        for s in (-1, 1):
            side = []
            for z in (0.26 * H, 0.5 * H, 0.74 * H, 0.93 * H):
                a = a0 + (0 if s > 0 else math.pi)
                r = _prof_r(prof, z) * (1 + lump(a, z)) + 0.16
                ox, oy = off(z)
                side.append(Vector((ox + math.cos(a) * r, oy + math.sin(a) * r, z)))
            pts.append(side)
        line = pts[0] + [top + Z * 0.12] + list(reversed(pts[1]))
        k.tube(line, [0.085] * len(line), 3, 'rope', 0.9, cap0=False, cap1=False, smooth=False)
        for end in (line[0], line[-1]):
            d = Vector((end.x, end.y, 0)).normalized()
            c = end + d * 0.25 - Z * 0.55
            k.rod(end, c + Z * 0.2, 0.06, sides=3, role='rope', tint=0.85, cap1=False, smooth=False)
            k.lathe([(0, -0.34), (0.36, -0.14), (0.4, 0.1), (0, 0.32)], 5, 'stone', lambda i, j: 0.8 + 0.05 * i + 0.06 * (j % 2), center=c, phase=rnd.uniform(0, 3),
                    squash=(1.0, 0.8))
    # loose wisps sticking out
    for i in range(9):
        a = rnd.uniform(0, TAU)
        z = rnd.uniform(0.15, 0.8) * H
        r = _prof_r(prof, z) * 0.96
        o = Vector((off(z)[0] + math.cos(a) * r, off(z)[1] + math.sin(a) * r, z))
        d = Vector((math.cos(a), math.sin(a), rnd.uniform(-0.2, 0.4))).normalized()
        k.spike(o, o + d * rnd.uniform(0.6, 1.1) - Z * 0.3, 0.14, 'hay', HAY_MID, HAY_TOP)
    return finish_solid(k.finish(name), H, 50 + v, ao=0.5, green=0.12, damp=1.6)


def hay_down(M, name, v):
    """A flattened haycock: a low ragged mat of loose hay about 13 x 8, wisps lying every way on it and thrown out
    past its edge, the pole and one of the rope stones in it."""
    rnd = random.Random(520 + v)
    k = K(M, 'hay', 'wood_dark', 'rope', 'stone')
    segs = 16
    edge = [rnd.uniform(0.7, 1.12) for _ in range(segs)]
    streak = [rnd.uniform(0.84, 1.0) for _ in range(segs)]
    prof = [(5.6, 0.04), (5.0, 0.2), (3.9, 0.36), (2.4, 0.47), (1.0, 0.54), (0, 0.55)]

    def hz(x, y):
        return 0.13 * fbm(Vector((x * 0.6, y * 0.6, v * 3.0)), 3, 61 + v)
    k.lathe(prof, segs, 'hay', lambda i, j: mul3(mix3(HAY_LOW, HAY_TOP, (i / 5) ** 0.7), streak[j] * (0.92 if (i + j) % 2 else 1.0)), smooth=True,
            phase=rnd.uniform(0, TAU), squash=(1.12, 0.7), rfn=lambda i, j, a: edge[j] if i < 2 else lerp(edge[j], 1.0, 0.6),
            zfn=lambda i, j, a: hz(math.cos(a) * prof[i][0], math.sin(a) * prof[i][0]) if i > 1 else 0)
    for i in range(26):
        a = rnd.uniform(0, TAU)
        r = rnd.uniform(0.2, 1.08) ** 0.6
        c = Vector((math.cos(a) * r * 5.9, math.sin(a) * r * 3.7, max(0.1, 0.56 - r * 0.46) + rnd.uniform(0.03, 0.09)))
        t = a + rnd.uniform(-1.1, 1.1)
        d = Vector((math.cos(t), math.sin(t), 0)) * rnd.uniform(0.7, 1.5)
        s = Vector((-d.y, d.x, 0)).normalized() * rnd.uniform(0.1, 0.2)
        tn = (HAY_TOP, HAY_MID, mul3(HAY_MID, 0.9))[i % 3]
        up = Z * rnd.uniform(0.0, 0.08)
        k.face([c - d - s, c - d + s, c + d + s * 0.3 + up, c + d - s * 0.3 + up], 'hay', [mul3(tn, 0.82), mul3(tn, 0.82), tn, tn], want=Z)
    a = rnd.uniform(-0.5, 0.5)
    p0 = Vector((-2.2, rnd.uniform(-1, 1), 0.4))
    k.rod(p0, p0 + Vector((math.cos(a) * 4.6, math.sin(a) * 4.6, 0.1)), 0.18, 0.14, sides=5, role='wood_dark', tint=0.8, cap0=True)
    c = Vector((rnd.uniform(1.5, 3.5), rnd.uniform(-2.2, 2.2), 0.3))
    k.lathe([(0.38, -0.1), (0.42, 0.1), (0, 0.3)], 5, 'stone', lambda i, j: 0.8 + 0.07 * i, center=c)
    return finish_solid(k.finish(name), 1.0, 60 + v, ao=0.3, ao_dist=1.2, green=0.08, damp=0.4)


# ------------------------------------------------------------------------------------------------ fence

def _rail(k, rnd, p0, p1, r, sag, role='wood', tone=1.0, sides=6, splinter=False):
    """A split rail: a riven length of oak, never straight, flatter than it is deep, its ends cut on the slant."""
    p0, p1 = Vector(p0), Vector(p1)
    n = 3
    pts = [p0.lerp(p1, i / n) + Vector((0, rnd.uniform(-0.05, 0.05), -sag * math.sin(i / n * math.pi) + rnd.uniform(-0.05, 0.05))) for i in range(n + 1)]
    rad = [r * rnd.uniform(0.85, 1.05) for _ in pts]
    tn = [mul3((1.0, 0.99, 0.96), tone * rnd.uniform(0.82, 1.0)) for _ in pts]
    k.tube(pts, rad, sides, role, lambda i: tn[i], cap0=True, cap1=True, smooth=False, phase=rnd.uniform(0, 1), flat=0.62, up=(0, 0, 1))
    if splinter:
        d = (pts[-1] - pts[-2]).normalized()
        for i in range(3):
            o = pts[-1] + Vector((0, rnd.uniform(-0.12, 0.12), rnd.uniform(-0.1, 0.1)))
            k.spike(o - d * 0.1, o + d * rnd.uniform(0.3, 0.7), 0.09, role, tn[-1], mul3(tn[-1], 1.0))
    return pts


def _post(k, rnd, x, y, h, r=0.4, role='wood_dark', lean=(0, 0), sides=6, z0=0.0, broken=False):
    """A riven post, its head cut to shed the rain (or snapped off)."""
    b = Vector((x, y, z0))
    t = Vector((x + lean[0], y + lean[1], z0 + h))
    pts = [b, b.lerp(t, 0.5) + Vector((rnd.uniform(-0.04, 0.04), rnd.uniform(-0.04, 0.04), 0)), t]
    tn = rnd.uniform(0.84, 1.0)
    rings = k.tube(pts, [r * 1.08, r * 0.96, r * 0.86], sides, role, lambda i: tn * (0.7, 0.92, 1.0)[i], cap0=False, cap1=False, smooth=False,
                   phase=rnd.uniform(0, 1))
    top = rings[-1]
    if broken:
        for v in top:
            tip = v.co + Vector((rnd.uniform(-0.08, 0.08), rnd.uniform(-0.08, 0.08), rnd.uniform(0.15, 0.7)))
            k.face([v.co, t - Z * 0.1, tip], role, [tn, tn * 0.8, tn * 1.0])
        vs = [k.bm.verts.new(v.co) for v in top]
        c = k.bm.verts.new(t - Z * 0.12)
        for i in range(sides):
            k.face([vs[i], vs[(i + 1) % sides], c], role, tn * 0.75, want=Z)
    else:
        apex = k.bm.verts.new(t + Vector((rnd.uniform(-0.1, 0.1), rnd.uniform(-0.1, 0.1), r * 0.45)))
        vs = [k.bm.verts.new(v.co) for v in top]
        for i in range(sides):
            k.face([vs[i], vs[(i + 1) % sides], apex], role, tn * 1.0, want=Z)
    return t


def fence(M, name, seed):
    """One 8 px run of post-and-rail fence along X: two riven posts 4 apart (a row of segments has evenly spaced
    posts) and two split rails nailed to their south faces. Footprint 8 x 2, about 3.8 tall."""
    rnd = random.Random(seed)
    k = K(M, 'wood', 'wood_dark')
    for sx in (-2.0, 2.0):
        _post(k, rnd, sx + rnd.uniform(-0.08, 0.08), 0.06, rnd.uniform(3.35, 3.8), lean=(rnd.uniform(-0.14, 0.14), rnd.uniform(-0.1, 0.1)))
    for i, z in enumerate((1.4, 2.8)):
        dz = rnd.uniform(-0.2, 0.2)
        y = -0.2 if i == 0 else -0.16
        _rail(k, rnd, (-4.0, y, z - dz), (4.0, y + rnd.uniform(-0.05, 0.05), z + dz), 0.33, rnd.uniform(0.0, 0.14), tone=rnd.uniform(0.9, 1.0))
    return finish_solid(k.finish(name), 3.8, seed, ao=0.5, ao_dist=1.2, green=0.3, damp=1.1)


def fence_down(M, name, seed):
    """A flattened fence segment: the rails snapped and lying at odd angles, one post broken off at the ground,
    the other pulled out and lying."""
    rnd = random.Random(seed + 5)
    k = K(M, 'wood', 'wood_dark')
    spots = [(-1.7, 0.9, 0.5, 2.2), (1.3, -0.8, -0.35, 1.8), (0.5, 1.6, 2.3, 1.5), (-0.6, -1.9, 0.1, 1.3)]
    for i, (x, y, a, L) in enumerate(spots):
        a += rnd.uniform(-0.3, 0.3)
        L *= rnd.uniform(0.9, 1.15)
        d = Vector((math.cos(a), math.sin(a), 0)) * L
        z = 0.24 + 0.1 * (i % 2)
        _rail(k, rnd, (x - d.x, y - d.y, z), (x + d.x, y + d.y, z + rnd.uniform(0.0, 0.3)), 0.3, 0.0, tone=rnd.uniform(0.85, 1.0), splinter=True)
    _post(k, rnd, -2.0 + rnd.uniform(-0.2, 0.2), -0.1, rnd.uniform(0.6, 1.0), lean=(0.2, 0.1), broken=True)
    p0 = Vector((1.2, 0.5, 0.36))
    a = rnd.uniform(2.2, 3.0)
    k.tube([p0, p0 + Vector((math.cos(a) * 2.9, math.sin(a) * 2.9, 0.12))], [0.4, 0.33], 6, 'wood_dark', lambda i: 0.8 + 0.15 * i, cap0=True, cap1=True, smooth=False)
    return finish_solid(k.finish(name), 1.2, seed + 9, ao=0.4, ao_dist=0.9, green=0.2, damp=0.6)


# ------------------------------------------------------------------------------------------------ scarecrow

def scarecrow(M, name):
    """Scenery: a scarecrow on a cross of poles: a sack head with button eyes under a floppy straw hat, a patched
    coat with a rope belt, straw at the cuffs and hem. About 8 x 4 x 9.5."""
    rnd = random.Random(77)
    k = K(M, 'wood_dark', 'cloth_main', 'cloth_trim', 'hay', 'thatch', 'rope')
    # the cross
    k.tube([(0, 0, 0), (0.1, 0, 4.0), (0.25, 0, 8.3)], [0.27, 0.24, 0.2], 6, 'wood_dark', lambda i: 0.7 + 0.12 * i, cap1=False, smooth=False)
    k.tube([(-3.5, 0, 5.95), (0.1, 0, 6.3), (3.5, 0, 6.55)], [0.17, 0.2, 0.17], 5, 'wood_dark', 0.85, cap0=True, cap1=True, smooth=False)
    # the coat: a tunic hanging from the bar, its hem in rags
    segs = 12
    hem = [rnd.uniform(-0.25, 0.55) if j % 2 else rnd.uniform(-0.5, 0.1) for j in range(segs)]
    prof = [(1.62, 2.7), (1.52, 3.5), (1.3, 4.55), (1.18, 4.75), (1.3, 5.0), (1.2, 6.0), (0.95, 6.55), (0.42, 6.85)]

    def fold(i, j, a):
        return 1 + 0.07 * math.sin(a * 5 + i * 0.6) * (1 - i / 8) + (0.05 if i in (0, 1) and j % 3 == 0 else 0)

    def ct(i, j):
        l = (0.62, 0.78, 0.9, 0.7, 0.92, 1.0, 0.98, 0.9)[i]
        return mul3((1.0, 0.98, 0.96), l * (0.9 if j % 2 else 1.0))
    k.lathe(prof, segs, 'cloth_main', ct, smooth=True, center=(0.12, 0, 0), squash=(1.0, 0.58), rfn=fold, zfn=lambda i, j, a: hem[j] if i == 0 else 0)
    ligger_ring(k, rnd, 1.22, 4.75, (0.12, 0), segs=12, role='rope', rad=0.08, tint=0.9)
    k.rod((0.9, -0.72, 4.7), (1.05, -0.8, 3.6), 0.07, sides=3, role='rope', tint=0.85, smooth=False)
    # patches
    for (a, z, w, h) in ((-1.9, 3.7, 0.5, 0.55), (-1.1, 5.6, 0.42, 0.4)):
        c = Vector((0.12 + math.cos(a) * 1.5, math.sin(a) * 0.9, z))
        n = Vector((math.cos(a), math.sin(a) * 1.7, 0.1)).normalized()
        t = n.cross(Z).normalized()
        k.face([c - t * w - Z * h + n * 0.1, c + t * w - Z * h * 0.8 + n * 0.1, c + t * w * 0.9 + Z * h + n * 0.06, c - t * w + Z * h * 0.9 + n * 0.06],
               'cloth_trim', 0.84, want=n)
    # sleeves on the bar, straw bursting from the cuffs
    for s in (-1, 1):
        z = 6.25 + 0.3 * s * 0.45
        pts = [Vector((s * 0.7, 0, z - 0.05 * s)), Vector((s * 1.9, 0, z + 0.07 * s - 0.12)), Vector((s * 2.95, 0, z + 0.14 * s - 0.05))]
        k.tube(pts, [0.6, 0.52, 0.46], 8, 'cloth_main', lambda i: (0.95, 0.84, 0.72)[i], cap0=False, cap1=False, smooth=True, flat=1.25, up=(0, 1, 0))
        o = pts[-1]
        for i in range(7):
            d = Vector((s * 1.0, rnd.uniform(-0.6, 0.6), rnd.uniform(-0.9, 0.5))).normalized()
            k.spike(o - Vector((s * 0.15, 0, 0)), o + d * rnd.uniform(0.6, 1.05), 0.13, 'hay', HAY_MID, HAY_TOP)
    # straw at the hem
    for i in range(8):
        a = i / 8 * TAU + rnd.uniform(-0.2, 0.2)
        o = Vector((0.12 + math.cos(a) * 1.3, math.sin(a) * 0.75, 2.9))
        k.spike(o, o + Vector((math.cos(a) * 0.3, math.sin(a) * 0.2, -rnd.uniform(0.6, 1.1))), 0.14, 'hay', HAY_MID, HAY_LOW)
    # the sack head, tied at the neck, lolling a little
    hc = (0.22, -0.05, 0)
    k.lathe([(0.5, 6.7), (0.98, 7.3), (1.06, 7.85), (0.9, 8.4), (0.45, 8.75), (0, 8.85)], 9, 'cloth_trim', lambda i, j: (0.72, 0.9, 1.0, 0.96, 0.9, 0.9)[i] * (0.95 if j % 2 else 1.0),
            center=hc, rfn=lambda i, j, a: 1 + 0.04 * math.sin(a * 3 + i), off=lambda i: (0.03 * i, -0.02 * i))
    ligger_ring(k, rnd, 0.62, 6.82, (0.22, -0.05), segs=8, role='rope', rad=0.07, tint=0.85)
    for sx in (-0.38, 0.42):
        c = Vector((0.3 + sx, -1.0, 7.95))
        ring = [c + Vector((math.cos(i / 6 * TAU) * 0.16, -0.05, math.sin(i / 6 * TAU) * 0.16)) for i in range(6)]
        k.face(ring, 'wood_dark', 0.45, want=(0, -1, 0))
    k.face([(0.0, -1.0, 7.45), (0.6, -1.02, 7.42), (0.62, -1.02, 7.5), (0.0, -1.0, 7.53)], 'wood_dark', 0.45, want=(0, -1, 0))
    # the hat: a floppy straw brim and a dented crown
    brim = [rnd.uniform(-0.28, 0.16) for _ in range(12)]
    k.lathe([(2.05, 8.3), (1.5, 8.42), (1.0, 8.55), (0.92, 8.9), (0.72, 9.32), (0, 9.5)], 12, 'thatch',
            lambda i, j: (0.72, 0.86, 0.8, 0.95, 1.0, 0.96)[i] * (0.93 if j % 2 else 1.0), center=(0.3, -0.05, 0),
            zfn=lambda i, j, a: brim[j] if i == 0 else (brim[j] * 0.4 if i == 1 else 0), rfn=lambda i, j, a: 1 + (0.06 * math.sin(a * 4) if i == 0 else 0))
    k.lathe([(1.5, 8.38), (2.05, 8.26)], 12, 'thatch', 0.5, center=(0.3, -0.05, 0), zfn=lambda i, j, a: brim[j] * (0.4 if i == 0 else 1.0) - 0.04,
            rfn=lambda i, j, a: 1 + (0.06 * math.sin(a * 4) if i == 1 else 0))
    ligger_ring(k, rnd, 0.99, 8.62, (0.3, -0.05), segs=10, role='cloth_main', rad=0.09, tint=0.8)
    return finish_solid(k.finish(name), 9.5, 77, ao=0.55, ao_dist=2.0, green=0.12, damp=1.5)
