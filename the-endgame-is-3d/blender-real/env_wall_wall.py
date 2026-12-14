# The Endgame is 3D, real look, Level 5: the wall itself: curtains, drum towers, the gatehouse, their damage stages,
# breaches and broken ends, the ivy, the ballista and its bolt. Every measure is the toon twin's
# (blender/env_wall.py): faces, walks, parapets and merlon tops stand where the rules shoot from and where the level
# module puts things; only what they are made of is new.
#
# The rules' prop is a 42-deep rect centred on world y 21 (y 0..42); the moat starts at y 42. A section's origin is
# that rect's centre, so the wall's south face (the one the boss bashes) is at local y = -21.

import bmesh
import math
import random
from mathutils import Vector, Matrix, Euler

from env_wall_kit import (K, Plane, Drum, Batter, Flat, south, north, east, west, hsh, warm, ashlar, arch_cut, voussoirs, crack,
                          near_line, boards, strap, slit, moss_tufts, ivy_leaves, reg, rbox, radial, STONE_MIX, RUBBLE_MIX, BRICK_MIX,
                          TAU, lerp, clamp, smoothstep, fbm, UP)

YF = -21.0        # curtain face
YB = -7.0         # curtain back (14 thick)
WALK = 30.0       # wall walk; arrows leave from z 32 (rules)
CUR_L = 40.0      # nominal curtain length; scale x to p.w (37..43)
TOW_PROUD = 3.0   # how far the drums stand out of the curtain line (into the moat)
TOW_FLOOR = 36.5  # tower platform; bolts leave from z 38 (rules)

# the courses every curtain and broken end shares, so the beds run on from one piece to the next
CUR_ROWS = [0.0, 2.3, 4.5] + [4.5 + 22.5 * i / 11 for i in range(1, 12)]
WALK_MIX = (('stone', 0.68), ('stone_light', 0.1), ('stone_dark', 0.22))


def knocked(n, stage, seed):
    """Which of n merlons are gone at this stage (stage - 1 of them from stage 2; the same ones as it gets worse)."""
    order = list(range(n))
    random.Random(seed).shuffle(order)
    return set(order[:max(0, stage - 1)])


def cap_tone(p, n):
    return warm(0.9, 0.3) if n.z > 0.5 else warm(0.88, 0.0)


def merlon(k, cx, hw, y0, y1, z0, z1, seed, gone=False):
    """A merlon on a south-facing parapet: two courses and a weathered coping, or its broken stump."""
    if gone:
        k.box((cx - hw, y0 + 0.1, z0), (cx + hw, y1, z0 + 0.6 + 0.5 * hsh(seed)), 'stone_light', warm(1.05, 0.4), jit=0.28, seed=seed)
        for i in range(2):
            k.stone((cx + (hsh(seed, i) - 0.5) * hw * 1.4, lerp(y0, y1, 0.3 + 0.4 * hsh(seed, i, 2)), z0 + 1.0), (1.7, 1.4, 1.0), seed + i,
                    'stone_light' if i else 'stone', 1.0, tilt=0.5)
        return
    S = south(y0)
    top = z1 - 0.6
    ashlar(k, S, cx - hw, cx + hw, z0, top, seed, rows=[z0, lerp(z0, top, 0.52), top], bw=(1.9, 3.2), relief=(0.02, 0.12), joint=0.08,
           groove=0.14, col=99, chip=0.3, back=None)
    k.box((cx - hw + 0.03, y0 + 0.14, z0), (cx + hw - 0.03, y1, top), 'stone', lambda p, n: warm(0.93 + 0.08 * hsh(seed, n.x), 0.2), nobottom=True)
    k.box((cx - hw - 0.14, y0 - 0.16, top), (cx + hw + 0.14, y1 + 0.12, z1), 'stone_light', cap_tone, bevel=0.3)


def string_course(k, S, u0, u1, z0, z1, d, seed, n, m='stone_light'):
    R = random.Random(seed)
    for i in range(n):
        a, b = lerp(u0, u1, i / n), lerp(u0, u1, (i + 1) / n)
        k.slab(S, a + 0.04, b - 0.04, z0, z1, d * R.uniform(0.92, 1.06), m, warm(R.uniform(0.92, 1.05), R.uniform(-1, 1)), bevel=0.24)


def hole_skip(hu, hz, w, h, seed):
    def skip(u, z):
        return ((u - hu) / (w / 2)) ** 2 + ((z - hz) / (h / 2)) ** 2 < 0.62 + 0.42 * hsh(seed, round(u * 2), round(z * 2))
    return skip


def hole_core(k, surf, hu, hz, w, h, seed):
    """Where the facing stones were knocked out: the rubble core of the wall shows, dark and rough, loose stones
    hanging on its lip."""
    sk = hole_skip(hu, hz, w * 1.12, h * 1.12, seed)
    ashlar(k, surf, hu - w * 0.62, hu + w * 0.62, hz - h * 0.62, hz + h * 0.62, seed + 3, course=(1.0, 1.5), bw=(1.2, 2.4), relief=(-0.3, 0.0),
           joint=0.1, groove=0.25, mix=(('stone_dark', 0.8), ('stone', 0.2)), tone=(0.5, 0.8), chip=0.0, col=99,
           skip=lambda u, z: not sk(u, z), back='crack')
    R = random.Random(seed)
    for i in range(4):
        u = hu + R.uniform(-w * 0.34, w * 0.34)
        p = surf.P(u, hz - h * 0.36 + R.uniform(-0.6, 0.8), R.uniform(0.5, 0.8))
        k.stone(p, (R.uniform(1.6, 2.6), R.uniform(1.2, 1.7), R.uniform(1.1, 1.6)), seed + i, 'stone_light' if i % 2 else 'stone', R.uniform(0.92, 1.08), tilt=0.5)


def damage_cracks(k, surf, stage, seed, u0, u1, z0, z1, zmin=5.0):
    """The cracks of a damage stage (two more with every stage); returns their lines."""
    R = random.Random(seed)
    cr = [(R.uniform(u0, u1), R.uniform(z0 + (z1 - z0) * 0.45, z1), R.uniform(8, 18), R.random()) for _ in range(6)]
    lines = []
    for u, zt, ln, sd in cr[:stage * 2]:
        lines += crack(k, surf, u, zt, ln + stage * 3, sd * 100 + seed, w=0.3 + 0.08 * stage, d=0.44, zmin=max(zmin, z0))
    return lines


# ================================================================================================ the curtain

def curtain(stage, postern=False):
    k = K()
    L = CUR_L
    h = L / 2
    F = south(YF)
    S = Batter(F, 4.5, 1.7)
    seed = 900 if postern else 100
    rows = CUR_ROWS
    drips = []
    holes = [slit(k, F, 0.0, rows[7], rows[10])[:2] + (rows[7], rows[10])]
    drips.append((0.0, YF, rows[7] - 0.7, 6.0, 1.3, 0.55))
    cut = None
    skip = None
    hole_at = (9.5, 13.0)
    lines = damage_cracks(k, F, stage, seed + 4, -h + 3, h - 3, 3.0, 26.0) if stage else []
    if stage >= 3:
        skip = hole_skip(hole_at[0], hole_at[1], 12.5, 10.5, seed)
    if postern:
        # a bricked-up postern arch, 11 wide, left of centre (the old bridge used to land here)
        pu, pr, ps = -13.5, 5.5, 9.0
        ac = arch_cut(pu, pr, ps)
        cut = lambda za, zb: ac(za, zb) if za >= 4.4 else None       # noqa: E731
        B = south(YF + 0.05)
        ashlar(k, B, pu - pr, pu + pr, 4.5, ps + pr, seed + 7, course=(0.95, 1.2), bw=(1.9, 2.9), relief=(0.0, 0.1), joint=0.07, groove=0.14,
               mix=BRICK_MIX, tone=(0.74, 1.1), chip=0.1, col=99,
               skip=lambda u, z: (z > ps and (u - pu) ** 2 + (z - ps) ** 2 > (pr + 0.5) ** 2), missing=2)
        voussoirs(k, F, pu, pr, ps, 9, 1.7, d=0.5, key=0.5, seed=seed + 8)
        for sx in (-1, 1):
            for j, (za, zb) in enumerate(zip(rows[2:5], rows[3:6])):
                if za >= ps:
                    break
                w = 1.9 if (j + (sx > 0)) % 2 else 1.3
                a = pu + sx * pr
                k.slab(F, min(a, a + sx * w), max(a, a + sx * w), za + 0.05, min(zb, ps) - 0.05, 0.42, 'stone_light', warm(0.95 + 0.1 * hsh(seed, j, sx), 0.3), bevel=0.14)
        drips.append((pu, YF, ps + pr + 1.7, 5.0, 4.0, 0.35))
    ashlar(k, S, -h, h, 0.0, 27.0, seed + 2, rows=rows, bw=(3.2, 5.4), holes=holes, cut=cut, skip=skip, missing=stage, chip=0.16 + 0.05 * stage,
           pushed=near_line(lines, 3.2, 0.14, seed) if lines else None)
    if stage >= 3:
        hole_core(k, _Back(F), hole_at[0], hole_at[1], 12.5, 10.5, seed)
    # the body: its ends (a neighbour's breach bares them) and its back
    k.box((-h, YF + 1.0, 0.0), (h, YB, WALK - 0.2), 'stone_dark', lambda p, n: 0.82 if abs(n.x) > 0.5 else 0.9, nobottom=True)
    # wall walk: worn flagstones
    ashlar(k, Flat(WALK), -h, h, YF + 2.2, YB - 1.6, seed + 5, course=(3.2, 3.7), bw=(3.4, 6.0), relief=(0.0, 0.07), joint=0.07, groove=0.12,
           col=99, chip=0.0, mix=WALK_MIX, tone=(0.78, 0.98), bottoms=True)
    # string course, parapet, merlons
    string_course(k, F, -h, h, 27.0, 28.4, 0.6, seed + 6, 7)
    P = south(YF - 0.6)
    ashlar(k, P, -h, h, 28.4, 31.6, seed + 9, rows=[28.4, 30.0, 31.6], bw=(3.2, 5.4), relief=(0.02, 0.13), joint=0.08, groove=0.14, chip=0.2)
    k.box((-h, YF - 0.6 + 0.14, 28.4), (h, YF + 2.2, 31.6), 'stone', lambda p, n: warm(0.92, 0.3) if n.z > 0.5 else 0.88)
    gone = knocked(5, stage, seed + 1)
    for i in range(5):
        merlon(k, -16 + i * 8, 2.4, YF - 0.6, YF + 2.2, 31.6, 36.0, seed + 20 + i, i in gone)
    PB = south(YB - 1.6)
    ashlar(k, PB, -h, h, WALK, 31.55, seed + 11, rows=[WALK, 31.55], bw=(3.4, 5.6), relief=(0.02, 0.1), joint=0.08, groove=0.14, chip=0.15, col=99)
    k.box((-h, YB - 1.6 + 0.14, WALK - 0.1), (h, YB, 31.55), 'stone', 0.9, nobottom=True)
    R = random.Random(seed + 12)
    for i in range(6):
        a, b = lerp(-h, h, i / 6), lerp(-h, h, (i + 1) / 6)
        k.box((a + 0.03, YB - 1.8, 31.55), (b - 0.03, YB + 0.1, 32.0), 'stone_light', warm(R.uniform(0.96, 1.08), R.uniform(-1, 1)), bevel=0.16)
    # two stone spouts drain the walk through the parapet's foot; what runs out of them stains the face
    for u, ln in ((-9.0, 10.0), (14.5, 8.0)) if not postern else ((6.5, 9.0), (15.0, 7.5)):
        k.box((u - 0.5, YF - 1.5, 26.5), (u + 0.5, YF, 27.25), 'stone_dark', lambda p, n: 0.95 if n.z > 0.5 else 0.72, bevel=0.15)
        drips.append((u, YF, 26.6, ln, 1.25, 0.95))
    moss_tufts(k, S, -h + 2, h - 2, seed + 3, 5)
    nm = 'wl_curtain' + ('_postern' if postern else '') + ('__stage%d' % stage if stage else '')
    ob = k.obj(nm, wet=8.6, streaks=[(27.0, 11.0, 0.55), (36.0, 4.0, 0.3)], drips=drips, lichen=0.75, seed=seed, splash=0.0, ao=0.5, ao_dist=4.0)
    return reg(ob, '40 x 42 (scale x to p.w)', 'curtain' + (', bricked-up postern arch' if postern else ''))


class _Back:
    """A face set a little behind another (the wall's core)."""

    def __init__(self, surf, d=-0.3):
        self.s, self.d = surf, d

    def P(self, u, z, d=0.0):
        return self.s.P(u, z, d + self.d)

    def N(self, u, z=0.0):
        return self.s.N(u, z)

    def T(self, u):
        return self.s.T(u)

    def div(self, w):
        return self.s.div(w)


# ================================================================================================ the drum tower

def platform(k, c, r, z, seed):
    """A round floor of flagstones laid in rings."""
    R = random.Random(seed)
    rad = [0.0, r * 0.32, r * 0.66, r]
    for j, n in enumerate((1, 7, 12)):
        ra, rb = rad[j], rad[j + 1]
        ph = R.uniform(0, TAU)
        for i in range(n):
            t = warm(R.uniform(0.78, 0.98), R.uniform(-1, 1))
            m = 'stone_light' if R.random() < 0.12 else ('stone' if R.random() < 0.75 else 'stone_dark')
            zz = z + R.uniform(-0.03, 0.03)
            if j == 0:
                k.face([(c[0] + math.cos(a) * rb * 0.98, c[1] + math.sin(a) * rb * 0.98, zz) for a in [q / 8 * TAU for q in range(8)]], m, t, hint=UP)
                continue
            a0, a1 = ph + i / n * TAU + 0.04 / rb, ph + (i + 1) / n * TAU - 0.04 / rb
            am = (a0 + a1) / 2
            k.face([(c[0] + math.cos(a) * rr, c[1] + math.sin(a) * rr, zz) for a, rr in
                    ((a0, ra + 0.04), (am, ra + 0.04), (a1, ra + 0.04), (a1, rb - 0.04), (am, rb - 0.04), (a0, rb - 0.04))], m, t, hint=UP)
    k.lathe(c, [(r, z - 0.1)], 12, 'crack', 0.8, cap_top=True)


def tower(stage, banner=False):
    k = K()
    R0 = 11.0 if banner else 12.0
    cy = YF + R0 - TOW_PROUD
    c = (0.0, cy)
    seed = 300 if banner else 200
    D = Drum(0, cy, R0)
    DB = Batter(D, 5.0, 1.8)
    ro = R0 + 2.0          # parapet outer radius
    A = 2.0                # the half arc (radians from due south) that is laid stone by stone: all the camera can see
    rows = [0.0, 2.5, 5.0] + [5.0 + 29.2 * i / 14 for i in range(1, 15)]
    drips = []
    holes = []
    for u, r0, r1 in ((0.0, 10, 13), (-6.5, 5, 7), (6.5, 5, 7)):
        a, b = slit(k, D, u, rows[r0], rows[r1])[:2]
        holes.append((a, b, rows[r0], rows[r1]))
        p = D.P(u, 0)
        drips.append((p.x, p.y, rows[r0] - 0.7, 6.0, 1.3, 0.5))
    hole_at = (-10.0, 21.0) if banner else (-9.0, 23.0)
    lines = damage_cracks(k, D, stage, seed + 4, -R0 * 1.25, R0 * 1.25, 3.0, 31.0, zmin=5.5) if stage else []
    skip = hole_skip(hole_at[0], hole_at[1], 11.5, 10.0, seed) if stage >= 3 else None
    ashlar(k, DB, -R0 * A, R0 * A, 0.0, 34.2, seed + 2, rows=rows, bw=(3.0, 4.8), holes=holes, skip=skip, missing=stage,
           chip=0.16 + 0.05 * stage, pushed=near_line(lines, 3.2, 0.14, seed) if lines else None)
    if stage >= 3:
        hole_core(k, _Back(D), hole_at[0], hole_at[1], 11.5, 10.0, seed)
    th0, th1 = -math.pi / 2 + A, 1.5 * math.pi - A        # the back of the drum, plain
    k.lathe(c, [(R0 + 1.6, 0), (R0 - 0.1, 5), (R0 - 0.1, 34.2)], 6, 'stone', lambda p, n: warm(0.9, 0.2), a0=th0, a1=th1)
    # machicolation: stepped corbels carry the parapet out over the foot of the wall
    for i in range(16):
        th = (i + 0.5) / 16 * TAU
        if math.sin(th) > 0.5:
            continue
        t = warm(0.94 + 0.1 * hsh(seed, i), 0.3)
        rbox(k, c, th, R0 - 0.2, R0 + 1.1, 0.7, 31.5, 32.85, 'stone_light', t)
        rbox(k, c, th, R0 - 0.2, R0 + 2.0, 0.95, 32.85, 34.2, 'stone_light', t)
    k.lathe(c, [(R0, 34.2), (ro, 34.2)], 16, 'crack', 0.9, smooth=False)            # dark under the overhang
    Dp = Drum(0, cy, ro)
    ashlar(k, Dp, -ro * A, ro * A, 34.2, 37.6, seed + 9, rows=[34.2, 35.9, 37.6], bw=(3.0, 4.6), relief=(0.02, 0.13), joint=0.08, groove=0.14, chip=0.2)
    k.lathe(c, [(ro - 0.1, 34.2), (ro - 0.1, 37.6)], 6, 'stone', lambda p, n: warm(0.92, 0.2), a0=th0, a1=th1)
    k.lathe(c, [(ro - 0.14, 37.6), (R0 + 0.3, 37.6)], 16, 'stone', lambda p, n: warm(0.94, 0.3), smooth=False)
    k.lathe(c, [(R0 + 0.3, 37.6), (R0 + 0.3, TOW_FLOOR)], 16, 'stone', 0.84)
    platform(k, c, R0 + 0.3, TOW_FLOOR, seed + 13)
    # merlons on every other segment
    gone = knocked(8, stage, seed + 1)
    front = [5, 6, 4, 7, 3, 0, 2, 1]        # so the knocked ones are on the side the camera sees
    gone = set(front[i] for i in gone)
    for i in range(8):
        th = (i * 2 + 0.5) / 16 * TAU
        if i in gone:
            rbox(k, c, th, R0 + 0.3, R0 + 2.0, 2.5, 37.6, 38.3 + 0.4 * hsh(seed, i), 'stone_light', warm(1.05, 0.4), jit=0.25, seed=seed + i)
            q = Matrix.Rotation(th, 3, 'Z')
            k.stone(Vector((c[0], c[1], 38.9)) + q @ Vector((R0 + 1.1, 0.8, 0)), (1.6, 1.4, 1.0), seed + i, 'stone', 1.0, tilt=0.5)
            continue
        top = 42.9
        if math.sin(th) < 0.35:
            ashlar(k, radial(c, th, R0 + 2.0), -2.5, 2.5, 37.6, top, seed + 30 + i, rows=[37.6, 39.4, 41.2, top], bw=(1.9, 3.2), relief=(0.02, 0.12),
                   joint=0.08, groove=0.14, col=99, chip=0.3, back=None)
            rbox(k, c, th, R0 + 0.3, R0 + 2.0 - 0.14, 2.47, 37.6, top, 'stone', lambda p, n, i=i: warm(0.92 + 0.08 * hsh(seed, i, n.x), 0.2), nobottom=True)
        else:
            rbox(k, c, th, R0 + 0.3, R0 + 2.0, 2.5, 37.6, top, 'stone', warm(0.94, 0.2), nobottom=True)
        rbox(k, c, th, R0 + 0.16, R0 + 2.16, 2.64, top, 43.5, 'stone_light', cap_tone, bevel=0.3)
    if banner:
        # the city's banner: red cloth hung from an iron rod, a gold lozenge, a swallow tail
        y = cy - R0 - 0.75
        nu, nv = 8, 7

        def cloth(s, t, off=0.0):
            x = lerp(-3.6, 3.6, s)
            zb = 15.5 + 3.5 * (1 - abs(x) / 3.6)
            z = lerp(31.5, zb, t)
            fold = 0.3 * math.sin(x * 2.3 + 0.6) * (0.25 + 0.75 * t) + 0.12 * math.sin(x * 5.1 + z * 0.4) * t
            return Vector((x * (1 - 0.05 * t), y - 0.15 + fold - off, z))

        def ctone(p, n):
            v = smoothstep(15.0, 31.5, p.z)
            f = 0.8 + 0.3 * clamp(0.5 - (p.y - y + 0.15) * 1.2)
            return tuple(f * c for c in warm(lerp(0.78, 1.04, v), 0.2))
        vs = [[k.bm.verts.new(cloth(i / nu, j / nv)) for j in range(nv + 1)] for i in range(nu + 1)]
        for i in range(nu):
            for j in range(nv):
                f = k._f([vs[i][j], vs[i][j + 1], vs[i + 1][j + 1], vs[i + 1][j]], 'cloth_red', 1.0, True)
                for lp in f.loops:
                    cc = ctone(lp.vert.co, None)
                    lp[k.col] = (cc[0], cc[1], cc[2], 1.0)
        dev = [(0.5, 0.2), (0.74, 0.36), (0.5, 0.52), (0.26, 0.36)]       # the lozenge (s, t)
        cen = cloth(0.5, 0.36, 0.07)
        for (sa, ta), (sb, tb) in zip(dev, dev[1:] + dev[:1]):
            k.face([cen, cloth(sa, ta, 0.07), cloth(sb, tb, 0.07)], 'gold', 0.95, hint=(0, -1, 0))
        for i in range(nu):
            k.face([cloth(i / nu, 0.0, 0.06), cloth((i + 1) / nu, 0.0, 0.06), cloth((i + 1) / nu, 0.07, 0.06), cloth(i / nu, 0.07, 0.06)], 'gold', 0.9, hint=(0, -1, 0))
        k.rod([(-4.7, y, 31.75), (4.7, y, 31.75)], 0.28, 'metal_dark', 1.0, segs=6)
        for sx in (-1, 1):
            k.beam((sx * 4.3, y, 31.75), (sx * 4.3, y + 1.7, 31.75), 0.4, 0.4, 'metal_dark', 0.9)
            k.rock((sx * 4.85, y, 31.75), (0.8, 0.8, 0.8), seed + sx, 'metal_dark', 1.1, sub=1, jit=0.0, tilt=0.0, smooth=True)
    moss_tufts(k, Batter(Drum(0, cy, R0 + 0.3), 5.0, 1.8), -R0 * 1.4, R0 * 1.4, seed + 3, 5)
    nm = 'wl_tower' + ('_banner' if banner else '') + ('__stage%d' % stage if stage else '')
    ob = k.obj(nm, wet=8.6, streaks=[(31.5, 12.0, 0.6), (43.0, 4.0, 0.3)], drips=drips, lichen=0.75, seed=seed, splash=0.0, ao=0.5, ao_dist=4.0)
    return reg(ob, '%d x 42' % (R0 * 2), 'drum tower' + (', red banner (the two at the gate)' if banner else ''))


# ================================================================================================ the gatehouse

GATE_L = 26.0
GYF = YF - 2.0       # the gatehouse stands 2 proud of the curtains
GYB = -4.0
GWALK = 30.5
ARCH_R, ARCH_Z = 9.0, 12.0
GATE_ROWS = [0.0, 2.25, 4.5] + [4.5 + 23.5 * i / 11 for i in range(1, 12)]


def arch_z(u):
    return ARCH_Z + math.sqrt(max(0.0, ARCH_R * ARCH_R - u * u))


def chain(k, a, b, m='metal_dark', link=0.95, w=0.5, t=0.2):
    """Links from a to b, every other one turned a quarter."""
    a, b = Vector(a), Vector(b)
    n = max(2, int(round((b - a).length / (link * 0.78))))
    for i in range(n):
        p, q = a.lerp(b, i / n), a.lerp(b, (i + 1) / n)
        mid = (p + q) / 2
        d = (q - p).normalized() * link / 2
        k.beam(mid - d, mid + d, w if i % 2 else t, t if i % 2 else w, m, 0.9 + 0.2 * hsh(i, a.x))


def gate(stage):
    k = K()
    h = GATE_L / 2
    F = south(GYF)
    S = Batter(F, 4.5, 1.5)
    seed = 400
    rows = GATE_ROWS
    zt = 28.0
    drips = []
    holes = []
    for u in (-11.2, 11.2):
        a, b = slit(k, F, u, rows[8], rows[10], w=0.8, splay=0.4)[:2]
        holes.append((a, b, rows[8], rows[10]))
        drips.append((u, GYF, rows[8] - 0.7, 6.0, 1.2, 0.5))
    lines = []
    if stage:
        R = random.Random(seed + 4)
        for i in range(stage * 2):
            sx = -1 if i % 2 else 1
            u = sx * R.uniform(10.2, 12.4) if i < 4 else R.uniform(-8, 8)
            lines += crack(k, F, u, R.uniform(18, 27.5) if i < 4 else 27.5, R.uniform(7, 12) if i < 4 else 4.5, seed + i,
                           w=0.3 + 0.08 * stage, d=0.44, zmin=5.0 if i < 4 else arch_z(u) + 2.6)
    ashlar(k, S, -h, h, 0.0, zt, seed + 2, rows=rows, bw=(2.8, 4.8), holes=holes, cut=arch_cut(0.0, ARCH_R, ARCH_Z, 0.25), missing=stage,
           chip=0.16 + 0.05 * stage, pushed=near_line(lines, 3.0, 0.14, seed) if lines else None)
    # the body, the sides that stand proud of the curtains, the walk
    k.box((-h, GYF + 1.75, 0.0), (h, GYB, GWALK - 0.2), 'stone_dark', lambda p, n: 0.86 if abs(n.x) > 0.5 else 0.9, nobottom=True)
    for sx, Sd in ((1, east(h)), (-1, west(-h))):
        u0, u1 = (GYF, YF + 0.4) if sx > 0 else (-YF - 0.4, -GYF)
        ashlar(k, Sd, u0, u1, 0.0, 32.2, seed + 40 + sx, rows=rows + [30.1, 32.2], bw=(1.6, 2.6), relief=(0.02, 0.14), joint=0.08,
               groove=0.14, col=99, chip=0.2)
    ashlar(k, Flat(GWALK), -h + 1.6, h - 1.6, GYF + 2.4, GYB - 1.6, seed + 5, course=(3.2, 3.8), bw=(3.2, 5.6), relief=(0.0, 0.07), joint=0.07,
           groove=0.12, col=99, chip=0.0, mix=WALK_MIX, tone=(0.78, 0.98), bottoms=True)
    # the passage: its reveal and the dark behind the drawbridge
    dep = 1.7
    n = 12
    pts = [(ARCH_R, 0.0)] + [(math.cos(math.pi * i / n) * ARCH_R, arch_z(math.cos(math.pi * i / n) * ARCH_R)) for i in range(n + 1)] + [(-ARCH_R, 0.0)]
    for (ua, za), (ub, zb) in zip(pts, pts[1:]):
        mid = Vector(((ua + ub) / 2, 0, (za + zb) / 2))
        k.face([F.P(ua, za, 0.05), F.P(ub, zb, 0.05), F.P(ub, zb, -dep), F.P(ua, za, -dep)], 'stone_dark', [0.95, 0.95, 0.55, 0.55],
               hint=(-mid.x, -0.2, ARCH_Z - mid.z))
    k.patch(F, pts, -dep, 'crack', 0.7)
    # the portcullis behind the boards (seen through the holes from stage 2)
    if stage >= 2:
        for u in (-6, -3, 0, 3, 6):
            k.slab(F, u - 0.32, u + 0.32, 0.0, arch_z(u) - 0.2, -dep + 0.45, 'metal_dark', 0.95, back=0.0)
        for z in (4.5, 9.0, 13.5):
            w = ARCH_R - 0.3 if z <= ARCH_Z else math.sqrt(ARCH_R ** 2 - (z - ARCH_Z) ** 2) - 0.3
            k.slab(F, -w, w, z - 0.28, z + 0.28, -dep + 0.5, 'metal_dark', 0.9, back=0.0)
    # the raised drawbridge: oak planks seen from underneath, two iron bands, a heavy heel beam
    Bd = south(GYF + 0.9)
    broken = {0: {}, 1: {}, 2: {2: (7.0, 12.5), 5: (10.0, 15.0)},
              3: {1: (4.0, 11.0), 2: (5.5, 16.0), 4: (8.0, 13.0), 5: (9.0, 18.5)}}[stage]
    R = random.Random(seed + 6)
    NB = 8
    for i in range(NB):
        u0, u1 = -ARCH_R + i * (2 * ARCH_R / NB) + 0.08, -ARCH_R + (i + 1) * (2 * ARCH_R / NB) - 0.08
        t = warm(R.uniform(0.9, 1.1), R.uniform(-1, 1))
        m = ('wood_light', 'wood', 'wood_light', 'wood')[i % 4]
        za, zb = arch_z(u0) - 0.25, arch_z(u1) - 0.25
        um = (u0 + u1) / 2
        d = R.uniform(0.0, 0.14)
        if i in broken:
            g0, g1 = broken[i]
            k.slab_poly(Bd, [(u0, 0.9), (u1, 0.9), (u1, g0 - 0.8), (um + 0.3, g0 + 0.9), (um - 0.2, g0 - 0.3), (u0, g0 - 1.4)], d, m, t, back=0.5)
            if g1 < min(za, zb) - 1.0:
                k.slab_poly(Bd, [(u0, g1 + 1.2), (um - 0.3, g1 - 0.9), (um + 0.2, g1 + 0.1), (u1, g1 + 0.6), (u1, zb), (u0, za)], d, m, t, back=0.5)
            for s in range(2):
                uu = um + (s - 0.5) * 1.0
                k.face([Bd.P(uu - 0.25, g0 - 0.6, d + 0.1), Bd.P(uu + 0.1, g0 + 1.7 + s * 0.6, d + 0.5), Bd.P(uu + 0.35, g0 - 0.7, d + 0.1)], 'splinter', 1.0, hint=(0, -1, 0))
        else:
            k.slab_poly(Bd, [(u0, 0.9), (u1, 0.9), (u1, zb), (u0, za)], d, m, t, back=0.5)
    k.slab(Bd, -ARCH_R + 0.1, ARCH_R - 0.1, 0.0, 1.0, 0.45, 'wood', 0.95, bevel=0.15)
    for z in (7.0, 17.2):
        w = ARCH_R - 0.2 if z + 1.2 <= ARCH_Z else math.sqrt(ARCH_R ** 2 - (z + 1.2 - ARCH_Z) ** 2) - 0.3
        segs = [(-w, w)]
        if stage >= 2:
            segs = [(-w, -3.2), (6.2, w)] if z < 12 else [(-w, -6.2), (3.4, w)]
            if stage == 2 and z > 12:
                segs = [(-w, 2.8), (6.4, w)]
        for a, b in segs:
            if b - a > 0.5:
                strap(k, Bd, a, b, z, 1.1, 0.42)
    if stage >= 1:
        R = random.Random(41)
        for i in range(3 + stage * 2):
            u = R.uniform(-7.5, 7.5)
            z = R.uniform(2.0, min(arch_z(u) - 5, 15.0))
            k.patch(Bd, [(u, z), (u + 0.3, z + R.uniform(2.5, 4.5)), (u + 0.55, z + 0.4)], 0.3, 'crack', 1.0)
    # voussoirs, and long-and-short jamb stones up to the springing
    voussoirs(k, F, 0.0, ARCH_R, ARCH_Z, 11, 2.2, d=0.55, key=0.7, seed=seed + 7)
    for sx in (-1, 1):
        for j, (za, zb) in enumerate(zip(rows[0:6], rows[1:7])):
            if za >= ARCH_Z - 0.1:
                break
            w = 2.7 if (j + (sx > 0)) % 2 else 1.9
            u0, u1 = (ARCH_R, ARCH_R + w) if sx > 0 else (-ARCH_R - w, -ARCH_R)
            dd = 0.5 + (1.5 * clamp((4.5 - (za + zb) / 2) / 4.5) if za < 4.5 else 0.0)
            k.slab(F, u0, u1, za + 0.05, min(zb, ARCH_Z) - 0.05, dd, 'stone_light', warm(0.94 + 0.1 * hsh(seed, j, sx), 0.3), bevel=0.16)
    # the chains from the bridge's top corners up into the gatehouse
    for sx in (-1, 1):
        k.slab(F, sx * 7 - 1.0, sx * 7 + 1.0, 24.3, 26.3, 0.4, 'stone_light', 0.98, bevel=0.14)
        k.patch(F, [(sx * 7 - 0.55, 24.7), (sx * 7 + 0.55, 24.7), (sx * 7 + 0.55, 25.9), (sx * 7 - 0.55, 25.9)], 0.42, 'crack', 0.8)
        if not (stage >= 3 and sx > 0):
            chain(k, Bd.P(sx * 6.6, 16.2, 0.5), F.P(sx * 7, 25.2, 0.5))
        else:
            chain(k, F.P(sx * 7, 25.2, 0.55), F.P(sx * 7.5, 19.2, 0.6))
    # a painted shield over the keystone
    k.slab_poly(F, [(-1.6, 27.7), (1.6, 27.7), (1.6, 25.5), (0, 23.9), (-1.6, 25.5)], 0.62, 'metal_dark', 0.9)
    k.slab_poly(F, [(-1.35, 27.45), (1.35, 27.45), (1.35, 25.6), (0, 24.3), (-1.35, 25.6)], 0.72, 'cloth_red', 1.0, back=0.0)
    k.patch(F, [(0, 27.0), (0.8, 25.95), (0, 24.9), (-0.8, 25.95)], 0.76, 'gold', 1.0)
    # a row of corbels carries the parapet; string course, parapet, merlons
    for i in range(13):
        u = -h + 1.0 + i * 2.0
        if abs(abs(u) - 7) < 1.2:
            continue
        k.slab(F, u - 0.6, u + 0.6, 26.5, 28.0, 0.75, 'stone_light', warm(0.92 + 0.1 * hsh(seed, i), 0.3), bevel=0.2)
    string_course(k, F, -h, h, 28.0, 29.3, 0.85, seed + 8, 5)
    P = south(GYF - 0.85)
    ashlar(k, P, -h, h, 29.3, 32.2, seed + 9, rows=[29.3, 30.75, 32.2], bw=(3.0, 5.0), relief=(0.02, 0.13), joint=0.08, groove=0.14, chip=0.2)
    k.box((-h, GYF - 0.85 + 0.14, 29.3), (h, GYF + 2.4, 32.2), 'stone', lambda p, n: warm(0.92, 0.3) if n.z > 0.5 else 0.88)
    gone = knocked(4, stage, seed + 1)
    for i in range(4):
        merlon(k, -9.75 + i * 6.5, 2.1, GYF - 0.85, GYF + 2.4, 32.2, 37.0, seed + 20 + i, i in gone)
    PB = south(GYB - 1.6)
    ashlar(k, PB, -h + 1.6, h - 1.6, GWALK, 31.95, seed + 11, rows=[GWALK, 31.95], bw=(3.2, 5.2), relief=(0.02, 0.1), joint=0.08, groove=0.14, chip=0.15, col=99)
    k.box((-h, GYB - 1.6 + 0.14, GWALK - 0.1), (h, GYB, 31.95), 'stone', 0.9, nobottom=True)
    k.box((-h, GYB - 1.8, 31.95), (h, GYB + 0.1, 32.4), 'stone_light', cap_tone, bevel=0.16)
    for sx in (-1, 1):       # side parapets (the gatehouse is taller and deeper than the curtain)
        x0, x1 = (h - 1.6, h) if sx > 0 else (-h, -h + 1.6)
        k.box((x0, GYF + 2.4, GWALK - 0.1), (x1, GYB - 1.6, 31.8), 'stone', lambda p, n: warm(0.95, 0.2), nobottom=True)
        k.box((x0 - 0.1, GYF + 2.4, 31.8), (x1 + 0.1, GYB - 1.6, 32.2), 'stone_light', cap_tone, bevel=0.16)
    moss_tufts(k, S, -h + 1, -ARCH_R - 1, seed + 3, 2)
    moss_tufts(k, S, ARCH_R + 1, h - 1, seed + 5, 2)
    nm = 'wl_gate' + ('__stage%d' % stage if stage else '')
    ob = k.obj(nm, wet=8.6, streaks=[(26.5, 9.0, 0.5), (37.0, 4.0, 0.3)], drips=drips, lichen=0.75, seed=seed, splash=0.0, ao=0.5, ao_dist=4.0)
    return reg(ob, '26 x 42', 'gatehouse, raised drawbridge in the arch' + ('; portcullis shows through the broken boards' if stage >= 2 else ''))


# ================================================================================================ breaches

def breach(name, L, seed, kind, note):
    """Stage 4: the section is down. A low carpet of rubble the boss walks over (higher at the two ends), fallen
    ashlar. The broken wall ends are separate (wall_stub_l / wall_stub_r) because a side whose neighbour is also
    down has none."""
    k = K()
    h = L / 2
    R = random.Random(seed)
    y0, y1 = -24.5, -3.0

    def hgt(x, y):
        e = abs(x) / h
        fy = smoothstep(y0, y0 + 5.5, y) * smoothstep(y1, y1 - 5, y)
        fx = smoothstep(1.0, 0.86, e)
        return (1.1 + 5.2 * smoothstep(0.5, 0.95, e) + 1.0 * fbm((x * 0.3, y * 0.3, seed), 2)) * fy * fx

    # the mound: mortar, dust and small rubble, a ragged-edged blob (rings round the middle of the gap)
    na, nr = 18, 4
    cy0 = (y0 + y1) / 2
    cen = k.bm.verts.new((0, cy0, hgt(0, cy0)))
    rings = []
    for j in range(1, nr + 1):
        ring = []
        for i in range(na):
            a = i / na * TAU
            sq = max(abs(math.cos(a)), abs(math.sin(a))) ** 0.6
            rr = j / nr * (R.uniform(0.9, 1.06) if j == nr else 1.0) / sq
            x, y = math.cos(a) * (h + 0.8) * rr * 0.93, cy0 + math.sin(a) * (y1 - y0) / 2 * rr * 0.93
            x = clamp(x, -h - 1.2, h + 1.2)
            ring.append(k.bm.verts.new((x, y, 0.04 if j == nr else max(0.3, hgt(x, y)) + 0.25 * (hsh(seed, i, j) - 0.5))))
        rings.append(ring)
    dust = lambda p, n: warm(lerp(0.6, 0.9, hsh(seed, round(p.x * 0.9), round(p.y * 0.9))), 0.3)      # noqa: E731
    for i in range(na):
        k._f([cen, rings[0][i], rings[0][(i + 1) % na]], 'stone_dark', dust, False)
        for j in range(nr - 1):
            k._f([rings[j][i], rings[j + 1][i], rings[j + 1][(i + 1) % na], rings[j][(i + 1) % na]], 'stone_dark' if (i + j) % 3 else 'stone', dust, False)
    for i in range(46):       # small rubble
        x, y = R.uniform(-h + 1, h - 1), R.uniform(y0 + 2, y1 - 2)
        k.rock((x, y, hgt(x, y) + 0.3), (R.uniform(0.8, 1.4), R.uniform(0.7, 1.2), R.uniform(0.5, 0.8)), seed + 80 + i,
               ('stone_light', 'stone_dark', 'stone')[i % 3], R.uniform(0.85, 1.1), tilt=0.5)
    nb = 24
    for i in range(nb):       # fallen ashlar, bigger toward the two ends
        x = R.uniform(-h + 1.5, h - 1.5)
        y = R.uniform(y0 + 2.5, y1 - 2.5)
        e = abs(x) / h
        big = 1.0 + 2.2 * smoothstep(0.45, 0.9, e)
        s = (R.uniform(1.8, 3.0) * big * 0.75, R.uniform(1.5, 2.4) * big * 0.7, R.uniform(0.9, 1.5) * (0.6 + big * 0.5))
        z = hgt(x, y) + s[2] * 0.25
        light = R.random() < 0.25
        k.stone((x, y, z), s, seed + i, 'stone_light' if light else ('stone' if R.random() < 0.7 else 'stone_dark'), warm(R.uniform(0.76, 1.0), R.uniform(-1, 1)), tilt=0.35)
    if kind == 'gate':
        for i in range(5):       # drawbridge planks and a bent bit of portcullis
            x, y = R.uniform(-7, 7), R.uniform(-22, -12)
            a = R.uniform(0, TAU)
            ln = R.uniform(5, 8)
            d = Vector((math.cos(a), math.sin(a), R.uniform(-0.06, 0.1))) * ln / 2
            c = Vector((x, y, hgt(x, y) + 0.7))
            k.beam(c - d, c + d, 2.0, 0.5, ('wood', 'wood_light', 'wood_dark')[i % 3], R.uniform(0.82, 1.05))
            k.beam(c - d * 0.3 + UP * 0.28, c - d * 0.3 + UP * 0.28 + Vector((-d.y, d.x, 0)).normalized() * 1.0, 0.5, 0.12, 'metal_dark', 0.9)
        for i in range(3):
            c = Vector((-8.5 + i * 1.6, -9.0, 1.4))
            k.beam(c + Vector((0, -3.2, -0.3)), c + Vector((0.6, 3.0, 0.9)), 0.42, 0.42, 'metal_dark', 1.0)
        k.beam((-9.2, -8.0, 1.6), (-4.6, -8.4, 1.9), 0.42, 0.42, 'metal_dark', 1.0)
    if kind == 'tower':
        for i in range(2):       # curved lumps of the drum, their facing still on
            x = (-1 if i else 1) * h * 0.62
            cz = hgt(x, -17 + i * 6) + 1.5
            q = Euler((0.5 - i * 0.2, 0.25, 0.6 + i * 2.2)).to_matrix()
            m0 = k.mark()
            Dl = Drum(0, 9.0, 9.0)
            ashlar(k, Dl, -3.2, 3.2, -1.6, 1.6, seed + 60 + i, rows=[-1.6, 0.0, 1.6], bw=(2.2, 3.4), relief=(0.02, 0.14), chip=0.4, back='stone_dark', bottoms=True)
            k.lathe((0, 9.0), [(9.0 - 0.3, -1.7), (9.0 - 2.4, -1.2), (9.0 - 2.6, 1.1), (9.0 - 0.3, 1.7)], 3, 'stone_dark', 0.74,
                    a0=-math.pi / 2 - 0.36, a1=-math.pi / 2 + 0.36, smooth=False)
            for v in k.since(m0):
                v.co = Vector((x, -17 + i * 6, cz)) + q @ v.co
    # nothing stands higher than the toon twin's heap (the boss walks over the middle), nor far out of the section
    cap = {'wl_curtain__stage4': 7.4, 'wl_curtain_postern__stage4': 8.4, 'wl_tower__stage4': 6.4, 'wl_tower_banner__stage4': 7.8, 'wl_gate__stage4': 7.0}[name]
    for v in k.bm.verts:
        if v.co.z > cap:
            v.co.z = cap + 0.12 * math.sin(v.co.x * 3.1 + v.co.y * 1.7)
        if abs(v.co.x) > h + 0.7:
            v.co.x = math.copysign(h + 0.7 + 0.2 * math.sin(v.co.y * 2.3), v.co.x)
    ob = k.obj(name, lichen=0.3, seed=seed, splash=0.6, ao=0.6, ao_dist=3.0)
    return reg(ob, '%d x 42' % L, note)


def stub(name, sx, seed):
    """The ragged end of the standing wall at one side of a breach. Origin: on the breached section's end line
    (x = section end), same y as the wall props. It steps down into the gap (toward +x for _l, -x for _r)."""
    k = K()
    R = random.Random(seed)
    F = south(YF)
    S = Batter(F, 4.5, 1.7)
    steps = [(0.0, 1.9, 27.0), (1.9, 3.5, 18.5), (3.5, 5.2, 9.5)]
    drips = []
    for i, (a, b, top) in enumerate(steps):
        x0, x1 = (a, b) if sx > 0 else (-b, -a)
        top += R.uniform(-1.5, 1.5)
        rows = [z for z in CUR_ROWS if z < top - 0.6] + [top]
        ashlar(k, S, x0, x1, 0.0, top, seed + i, rows=rows, bw=(1.4, 2.2), col=99, chip=0.45, relief=(0.03, 0.24), ends=(True, True))
        # the core behind the facing: rubble and mortar, bared on the side of the gap and on top
        k.box((x0, YF + 0.22, 0), (x1, YB, top - 0.1), 'stone_dark', lambda p, n: warm(0.66 + 0.22 * hsh(seed, round(p.z), round(p.y)), 0.2), jit=0.2,
              seed=seed + i, nobottom=True)
        C = (east if sx > 0 else west)(x1 if sx > 0 else x0)
        cu0, cu1 = (YF + 0.6, YB - 0.4) if sx > 0 else (-YB + 0.4, -YF - 0.6)
        zlo = steps[i + 1][2] - 1.0 if i < 2 else 0.0
        ashlar(k, C, cu0, cu1, zlo, top - 0.3, seed + 20 + i, course=(1.1, 1.7), bw=(1.3, 2.6), relief=(0.05, 0.5), joint=0.12, groove=0.2,
               mix=(('stone_dark', 0.7), ('stone', 0.3)), tone=(0.6, 0.9), chip=0.3, col=99, back='crack')
        # the pale fresh break on top, loose blocks
        k.box((x0 + 0.1, YF + 0.4, top - 0.25), (x1 - 0.1, YB - 0.4, top + 0.5), 'stone_light', warm(1.02, 0.4), jit=0.32, seed=seed + 9 + i)
        for j in range(2):
            y = R.uniform(YF + 1.5, YB - 1.5)
            k.stone(((x0 + x1) / 2, y, top + 1.0), (1.6, 2.2, 1.3), seed + i * 5 + j, 'stone_light' if j else 'stone', R.uniform(0.95, 1.1), tilt=0.4)
    # a bit of the string course and parapet still hanging on at the wall side
    x0, x1 = (0.0, 1.9) if sx > 0 else (-1.9, 0.0)
    k.box((x0, YF - 0.6, 26.0), (x1, YF + 2.0, 28.6), 'stone_light', warm(0.98, 0.3), jit=0.2, seed=seed + 30)
    lines = crack(k, F, sx * 1.2, 22.0, 12.0, seed + 40, w=0.6, d=0.42)
    moss_tufts(k, S, min(0, sx * 5), max(0, sx * 5), seed + 3, 1)
    ob = k.obj(name, wet=8.6, streaks=[(27.0, 11.0, 0.5)], lichen=0.6, seed=seed, splash=0.0, ao=0.5, ao_dist=4.0)
    return reg(ob, '5 x 14, up to 28 tall', 'broken wall end at the %s side of a breach (omit when s.open%s)' % (
        'west' if sx > 0 else 'east', 'L' if sx > 0 else 'R'))


# ================================================================================================ ivy

def ivy(v):
    """Optional dressing for a standing wall face: ivy creeping up from the water. Origin on the face's foot line
    (place at world y 42, any x along a curtain); woody stems on the stone, leaf cards standing off it."""
    k = K()
    R = random.Random(70 + v)
    out = Vector((0, -1, 0))
    stems = []
    if v == 0:      # one old stem climbing, 7 wide, 15 tall
        main = [Vector((R.uniform(-0.5, 0.5) + 1.6 * math.sin(i * 0.9), -0.42, 0.2 + i * 1.75)) for i in range(9)]
        stems.append((main, 0.24))
        for i in (2, 4, 5, 7):
            sgn = 1 if i % 2 else -1
            p = main[i]
            stems.append(([p, p + Vector((sgn * 1.3, 0, 0.9)), p + Vector((sgn * 2.6, 0, 1.3 + R.uniform(0, 1.2))), p + Vector((sgn * 3.2, 0, 2.6))], 0.12))
    else:           # a low spread, 12 wide, 9 tall
        for j in range(4):
            x0 = -3.6 + j * 2.4 + R.uniform(-0.5, 0.5)
            top = 4.5 + 4.0 * abs(math.sin(j * 2.1 + 0.7))
            n = 5
            stems.append(([Vector((x0 + (R.uniform(-0.8, 0.8) if i else 0) + (j - 1.5) * 0.3 * i, -0.42, 0.2 + top * i / (n - 1))) for i in range(n)], 0.16))
    pts = []
    for line, r in stems:
        k.rod(line, r * 0.8, 'wood_light', warm(0.9, 0.3), segs=4, radii=[r * 0.8 * (1 - 0.6 * i / (len(line) - 1)) for i in range(len(line))])
        for a, b in zip(line, line[1:]):
            n = max(1, int((b - a).length / 0.75))
            for i in range(n):
                p = a.lerp(b, (i + R.random()) / n)
                for _ in range(2):
                    pts.append(p + Vector((R.uniform(-1.1, 1.1), 0, R.uniform(-0.7, 0.9))))
    lo = (-2.6, 0.6) if v == 0 else (-4.2, 0.6)
    hi = (2.6, 13.6) if v == 0 else (4.0, 7.4)
    pts = [p for p in pts if lo[0] < p.x < hi[0] and lo[1] < p.z < hi[1]]
    ivy_leaves(k, pts, 70 + v, size=(1.7, 2.5), out=out, density=1.0)
    ob = k.obj('wall_ivy_%d' % (v + 1), lichen=0.0, seed=70 + v, splash=0.0, ao=0.0, weather=1.0)
    return reg(ob, ('7 wide, 15 tall', '12 wide, 9 tall')[v], 'ivy for a standing curtain face (optional; hide it when the section is breached)')


# ================================================================================================ ballista

def ballista():
    """Sits on a tower's platform (tower local (0, cy, 36.5); see README). Points along +X; origin at its pivot."""
    k = K()
    oak = lambda p, n: warm(1.04 if n.z > 0.5 else 0.9, 0.2)      # noqa: E731
    # the turntable and its post, two raking struts
    k.lathe((0, 0), [(2.5, 0.0), (2.5, 0.45), (2.2, 0.55)], 10, 'wood_dark', 0.9, smooth=False, cap_top=True)
    k.lathe((0, 0), [(2.55, 0.12), (2.55, 0.32)], 10, 'metal_dark', 1.0, smooth=False)
    k.box((-0.7, -0.7, 0.5), (0.7, 0.7, 1.6), 'wood_dark', oak, bevel=0.1)
    for sy in (-1, 1):
        k.beam((-2.4, sy * 1.6, 0.45), (0.4, sy * 0.6, 1.9), 0.5, 0.5, 'wood', 0.95)
    # the stock, grooved for the bolt, the windlass at its tail
    k.box((-4.6, -0.55, 1.5), (4.4, 0.55, 2.15), 'wood', oak, bevel=0.08)
    k.box((-4.6, -0.2, 2.15), (4.3, 0.2, 2.2), 'wood_dark', 0.7)
    k.box((-4.9, -0.85, 1.55), (-3.4, 0.85, 2.6), 'wood_dark', oak, bevel=0.1)
    k.rod([(-4.15, -1.5, 2.15), (-4.15, 1.5, 2.15)], 0.33, 'wood_light', 0.95, segs=6)
    for sy in (-1, 1):
        k.beam((-4.15, sy * 1.5, 1.45), (-4.15, sy * 1.5, 2.85), 0.22, 0.22, 'metal_dark', 1.0)
        k.beam((-4.15, sy * 1.5 - 0.6, 2.15), (-4.15, sy * 1.5 + 0.6, 2.15), 0.22, 0.22, 'metal_dark', 1.0)
    # the bow: two arms sprung in rope skeins inside an iron-bound frame, the string drawn back to the nut
    k.box((2.4, -1.9, 1.35), (3.4, 1.9, 1.6), 'wood_dark', oak)
    k.box((2.4, -1.9, 2.6), (3.4, 1.9, 2.85), 'wood_dark', oak)
    for sy in (-1, 1):
        k.box((2.5, sy * 1.9 - 0.22, 1.35), (3.3, sy * 1.9 + 0.22, 2.85), 'wood_dark', oak)
        k.box((2.5, sy * 0.72 - 0.16, 1.6), (3.3, sy * 0.72 + 0.16, 2.6), 'wood_dark', oak)
        k.lathe((2.9, sy * 1.3), [(0.34, 1.62), (0.4, 2.1), (0.34, 2.58)], 6, 'rope', lambda p, n: warm(0.82 + 0.3 * hsh(round(p.z * 9)), 0.3))
        k.box((2.38, sy * 1.9 - 0.26, 1.9), (3.42, sy * 1.9 + 0.26, 2.3), 'metal_dark', 1.0)
        arm = [(2.9, sy * 1.3, 2.1), (2.3, sy * 2.9, 2.1), (1.2, sy * 4.5, 2.12)]
        k.rod(arm, 0.3, 'wood_light', 0.98, segs=5, radii=[0.34, 0.27, 0.18])
        k.rod([(1.2, sy * 4.5, 2.12), (-3.1, sy * 0.22, 2.42)], 0.07, 'rope', 0.95, segs=3, cap=False)
        k.box((0.9, sy * 4.5 - 0.2, 1.95), (1.5, sy * 4.5 + 0.2, 2.3), 'metal_dark', 1.1)
    k.box((-3.4, -0.3, 2.2), (-2.8, 0.3, 2.62), 'metal_dark', 1.0)                      # the nut
    # the bolt on the rail
    k.rod([(-3.0, 0, 2.5), (4.7, 0, 2.5)], 0.2, 'wood_light', 0.9, segs=5)
    tmp = bmesh.new()
    bmesh.ops.create_cone(tmp, cap_ends=True, cap_tris=True, segments=4, radius1=0.5, radius2=0.0, depth=1.7)
    q = Matrix.Rotation(math.pi / 2, 3, 'Y')
    for v in tmp.verts:
        v.co = Vector((5.4, 0, 2.5)) + q @ v.co
    k.take(tmp, 'metal_dark', 1.15)
    for v in k.bm.verts:
        v.co *= 1.25
    ob = k.obj('ballista', lichen=0.0, seed=5, splash=0.0, ao=0.55, ao_dist=1.5, age=0.8)
    return reg(ob, '13.5 long x 11.5 wide', 'tower ballista, 3.7 tall, loaded; faces +X, origin at the pivot: aim it with rotation.y')


def ballista_bolt():
    """Projectile: centred on its middle, points along +X (like props.glb's arrow)."""
    k = K()
    k.rod([(-5.5, 0, 0), (3.5, 0, 0)], 0.42, 'wood', lambda p, n: warm(0.95, 0.2), segs=6)
    k.rod([(3.3, 0, 0), (3.9, 0, 0)], 0.56, 'metal_dark', 0.95, segs=6)
    tmp = bmesh.new()
    bmesh.ops.create_cone(tmp, cap_ends=True, cap_tris=True, segments=4, radius1=0.95, radius2=0.0, depth=2.2)
    q = Matrix.Rotation(math.pi / 2, 3, 'Y')
    for v in tmp.verts:
        v.co = Vector((4.5, 0, 0)) + q @ v.co
    k.take(tmp, 'metal_dark', 1.15)
    for i in range(3):
        a = i / 3 * TAU + 0.5
        d = Vector((0, math.cos(a), math.sin(a)))
        pts = [Vector((-5.5, 0, 0)) + d * 0.3, Vector((-5.7, 0, 0)) + d * 1.5, Vector((-3.6, 0, 0)) + d * 1.3, Vector((-2.8, 0, 0)) + d * 0.3]
        k.face(pts, 'splinter', [0.8, 1.0, 1.0, 0.8], hint=Vector((1, 0, 0)).cross(d))
    ob = k.obj('ballista_bolt', lichen=0.0, seed=6, splash=0.0, ao=0.0, floor=None, age=0.3)
    return reg(ob, '11 long', 'ballista bolt, iron head, three vanes; centred on its middle, +X = flight direction')
