# The Endgame is 3D, real look, Level 5: the town under the wall: cottages, stone houses, barns, watchtowers, hand
# carts, market stalls, what is left of them when the boss has been through (`__down`), and the rubble he pushes
# about. Footprints, wall and ridge heights, doors and chimneys are the toon twin's (blender/env_wall.py).

import bmesh
import math
import random
from mathutils import Vector, Matrix, Euler

from env_wall_kit import (K, Plane, Drum, Flat, south, north, east, west, hsh, warm, ashlar, arch_cut, voussoirs, boards, strap,
                          plank_door, window, slope, cone, thatch, gable_slopes, ridge_caps, chimney, moss_tufts, ivy_leaves, reg, backing, backing,
                          STONE_MIX, RUBBLE_MIX, TAU, lerp, clamp, smoothstep, fbm, UP)

SHUT = ('cloth_blue', 'cloth_green')
HOUSE_MIX = (('stone', 0.62), ('stone_light', 0.2), ('stone_dark', 0.18))


def door_u(W, v):
    return -W / 2 + W * (0.3 + (v % 3) * 0.15)


def tim(k, S, u0, u1, z0, z1, d=0.24, m='wood_dark', seed=0.0):
    k.slab(S, u0, u1, z0, z1, d, m, warm(0.86 + 0.2 * hsh(seed, u0, z0), 0.4 * (hsh(seed, z1) - 0.5)), back=0.0)


def brace(k, S, ua, za, ub, zb, w=0.6, d=0.22, m='wood_dark'):
    """A diagonal timber from (ua, za) to (ub, zb)."""
    k.slab_poly(S, [(ua - w / 2, za), (ua + w / 2, za), (ub + w / 2, zb), (ub - w / 2, zb)], d, m, 0.92, back=0.0)


def barrel(k, x, y, r=1.0, h=2.1, seed=1):
    """A water butt: bulging staves, two iron hoops, an open top."""
    R = random.Random(seed)
    n = 9
    prof = [(r * 0.84, 0.0), (r * 0.98, h * 0.28), (r, h * 0.5), (r * 0.98, h * 0.72), (r * 0.86, h)]
    for i in range(n):
        a0, a1 = i / n * TAU, (i + 1) / n * TAU
        t = warm(R.uniform(0.82, 1.06), R.uniform(-1, 1))
        for (ra, za), (rb, zb) in zip(prof, prof[1:]):
            k.face([(x + math.cos(a0) * ra, y + math.sin(a0) * ra, za), (x + math.cos(a1) * ra, y + math.sin(a1) * ra, za),
                    (x + math.cos(a1) * rb, y + math.sin(a1) * rb, zb), (x + math.cos(a0) * rb, y + math.sin(a0) * rb, zb)], 'wood', t,
                   hint=(math.cos((a0 + a1) / 2), math.sin((a0 + a1) / 2), 0))
    for z in (h * 0.2, h * 0.78):
        rr = r * 0.97
        k.lathe((x, y), [(rr + 0.05, z - 0.09), (rr + 0.05, z + 0.09)], n, 'metal_dark', 0.95, smooth=False)
    k.lathe((x, y), [(r * 0.8, h - 0.25)], n, 'window_dark', 1.0, cap_top=True)


def woodpile(k, x0, x1, y, seed=1, rows=3):
    """Split logs stacked against a wall (their ends to the south)."""
    R = random.Random(seed)
    z = 0.0
    for r in range(rows):
        x = x0 + (0.3 if r % 2 else 0.0)
        while x < x1 - 0.5 - r * 0.3:
            d = R.uniform(0.55, 0.8)
            c = Vector((x + d / 2, y, z + d / 2))
            t = warm(R.uniform(0.8, 1.05), R.uniform(-0.5, 1))
            tmp = bmesh.new()
            bmesh.ops.create_cone(tmp, cap_ends=True, cap_tris=False, segments=5, radius1=d / 2, radius2=d / 2, depth=1.5)
            q = Matrix.Rotation(math.pi / 2, 3, 'X') @ Matrix.Rotation(R.uniform(0, 1.2), 3, 'Z')
            for vv in tmp.verts:
                vv.co = c + q @ vv.co
            k.take(tmp, 'wood_light' if R.random() < 0.5 else 'wood', lambda p, n, t=t: tuple(v * (1.12 if n.y < -0.7 else 0.85) for v in t))
            x += d + 0.03
        z += 0.6


def plaster_wall(k, S, u0, u1, z0, z1, nu, nv, tone=1.0):
    k.grid(lambda s, t: S.P(lerp(u0, u1, s), lerp(z0, z1, t)), nu, nv, 'plaster', tone, hint=S.N((u0 + u1) / 2))


def gable_fill(k, S, hw, z0, top, m, nv=3, tone=0.96, d=0.0):
    """The triangle of a gable wall above z0 (apex at u = 0), in strips, so the weathering has something to hold."""
    for j in range(nv):
        za, zb = lerp(z0, top, j / nv), lerp(z0, top, (j + 1) / nv)
        wa, wb = hw * (1 - j / nv), hw * (1 - (j + 1) / nv)
        pts = [(-wa, za), (wa, za), (wb, zb), (-wb, zb)] if wb > 1e-6 else [(-wa, za), (wa, za), (0.0, zb)]
        k.patch(S, pts, d, m, tone)


def gable_cut(hw, z0, top):
    """cut() for ashlar: what lies outside a gable's rake."""
    def cut(za, zb):
        if zb <= z0 + 1e-6:
            return None
        w = max(0.0, hw * (1 - (zb - z0) / (top - z0)))
        return [(-1e6, -w), (w, 1e6)]
    return cut


def rake_boards(k, x, hw, eave, ridge, m, sx, w=0.6, t=0.3, lift=0.25):
    """Barge boards (or a stone coping) down the two rakes of a gable end at x."""
    for side in (-1, 1):
        a = Vector((x, side * (hw + 0.1), eave - 0.1 + lift))
        b = Vector((x, 0.0, ridge + lift))
        k.beam(a, b, t, w, m, lambda p, n: warm(1.0 if n.z > 0.3 else 0.84, 0.2))


# ================================================================================================ the cottage

def cottage(v):
    """wl_cottage: thatch over a timber frame filled with lime-washed daub, on a rubble footing. 18 x 12."""
    k = K()
    W, D, wh, rh = 18.0, 12.0, 8.6, 16.0
    seed = 500 + v
    F, B_, E, Wt = south(-D / 2), north(D / 2), east(W / 2), west(-W / 2)
    du = door_u(W, v)
    spots = sorted([-5.6, 0.0, 5.6], key=lambda u: -abs(u - du))[:2]
    # the daub panels
    pt = lambda p, n: warm(0.95 + 0.07 * hsh(seed, round(p.x / 3), round(p.z / 3)), 0.3)      # noqa: E731
    plaster_wall(k, F, -W / 2, W / 2, 1.2, wh, 9, 3, pt)
    for S in (E, Wt):
        plaster_wall(k, S, -D / 2, D / 2, 1.2, wh, 5, 3, pt)
        gable_fill(k, S, D / 2, wh, rh - 1.2, 'plaster', 3, pt)
    k.patch(B_, [(-W / 2, 0), (W / 2, 0), (W / 2, wh), (-W / 2, wh)], 0.0, 'plaster', 0.85)
    # the footing: one course of field stone
    for S, wd, hl in ((F, W, [(du - 1.7, du + 1.7, 0.0, 1.3)]), (E, D, []), (Wt, D, [])):
        ashlar(k, _out(S, 0.28), -wd / 2 - 0.28, wd / 2 + 0.28, 0.0, 1.3, seed + wd, rows=[0.0, 1.3], bw=(1.3, 2.5),
               relief=(0.0, 0.14), joint=0.1, groove=0.2, mix=RUBBLE_MIX, tone=(0.78, 1.04), chip=0.3, col=99, holes=hl, back='crack')
        k.slab(S, -wd / 2 - 0.28, wd / 2 + 0.28, 1.25, 1.34, 0.28, 'stone_dark', 0.8, back=0.0)
    # the frame: sill, posts, wall plate, a rail, braces
    for S, wd in ((F, W), (E, D), (Wt, D)):
        tim(k, S, -wd / 2, wd / 2, 1.3, 1.9, 0.26, seed=seed)
        tim(k, S, -wd / 2, wd / 2, wh - 1.2, wh - 0.3, 0.3, seed=seed + 1)
        for sx in (-1, 1):
            a = sx * (wd / 2 - 0.45)
            tim(k, S, a - 0.45, a + 0.45, 1.9, wh - 1.2, 0.28, seed=seed + sx)
    for S in (E, Wt):
        tim(k, S, -0.35, 0.35, 1.9, wh - 1.2, 0.24, seed=seed + 5)
        tim(k, S, -0.3, 0.3, wh - 0.3, rh - 1.6, 0.24, seed=seed + 6)                                 # king post
        for sx in (-1, 1):
            brace(k, S, sx * (D / 2 - 0.9), 1.9, sx * (D / 2 - 3.6), wh - 1.2)
            brace(k, S, sx * 3.4, wh - 0.3, sx * 0.4, wh + 3.4, w=0.5)
        window(k, S, (2.6 if S is E else -2.6), 3.6, 1.9, 2.1, hsh(seed, 7 + (S is E)) < 0.5, frame='wood_dark', depth=0.0)
    plank_door(k, F, du, 3.2, 5.5, seed, arch=0.0, d=0.1)
    tim(k, F, du - 2.1, du - 1.6, 1.3, wh - 1.2, 0.3, seed=seed + 2)
    tim(k, F, du + 1.6, du + 2.1, 1.3, wh - 1.2, 0.3, seed=seed + 3)
    tim(k, F, du - 2.1, du + 2.1, 5.55, 6.15, 0.34, seed=seed + 4)
    k.box((du - 1.9, -D / 2 - 1.3, 0.0), (du + 1.9, -D / 2 - 0.2, 0.42), 'stone', lambda p, n: warm(1.02 if n.z > 0.5 else 0.8, 0.2), bevel=0.1)   # door stone
    for i, u in enumerate(spots):
        lit = hsh(seed, i, 3) < 0.7
        window(k, F, u, 3.5, 2.3, 2.5, lit, frame='wood_dark', depth=0.0, shutters=SHUT[v % 2])
        tim(k, F, u - 2.05, u - 1.75, 1.9, wh - 1.2, 0.22, seed=seed + 8 + i)
        tim(k, F, u + 1.75, u + 2.05, 1.9, wh - 1.2, 0.22, seed=seed + 9 + i)
    far = max(spots, key=lambda u: abs(u - du))
    sgn = 1 if far > du else -1
    brace(k, F, sgn * (W / 2 - 0.9), 1.9, far + sgn * 2.2, wh - 1.2)
    # the thatch
    thatch(k, W, D, wh - 0.2, rh, 0.9, 1.3, seed, tiers=3, sag=0.7 + 0.3 * (v % 2), bulge=1.2, thick=0.85, step=0.42, rag=0.8)
    if v in (1, 3):      # a stubby chimney through the back slope
        cx = 4.5 if v == 1 else -5.0
        chimney(k, cx, 1.2, 4.0, wh + 3.0, rh + 0.9, seed + 5, w=2.8, pots=1)
    # what stands about the door
    side = -1 if du > 0 else 1
    if v % 2 == 0:
        barrel(k, du + side * 3.3, -D / 2 - 1.15, 0.95, 2.2, seed)
    else:
        woodpile(k, side * (W / 2 - 4.6) - 2.0, side * (W / 2 - 4.6) + 2.0, -D / 2 - 0.95, seed)
    ob = k.obj('wl_cottage_%d' % (v + 1), lichen=0.6, seed=seed, splash=1.1, ao=0.55, ao_dist=3.5)
    return reg(ob, '18 x 12', 'thatched half-timbered cottage')


def _out(S, d):
    """The plane S moved d outward."""
    return Plane(S.o + S.n * d, S.u, S.n)


# ================================================================================================ the stone house

HOUSE_ROWS = [0.0, 1.25, 2.45, 3.6, 5.0, 6.4, 7.2, 8.4, 9.6]


def house(v):
    """wl_house: coursed rubble, dressed quoins and window heads, a slate roof, a chimney. 20 x 14."""
    k = K()
    W, D, wh, rh = 20.0, 14.0, 9.6, 18.5
    seed = 600 + v
    F, E, Wt, B_ = south(-D / 2), east(W / 2), west(-W / 2), north(D / 2)
    du = door_u(W, v)
    spots = sorted([-6.2, 0.0, 6.2], key=lambda u: -abs(u - du))[:2]
    holes = [(du - 1.8, du + 1.8, 0.0, 6.4)]
    for i, u in enumerate(spots):
        holes.append(window(k, F, u, 3.6, 2.6, 2.8, hsh(seed, i, 3) < 0.7, frame='stone_light', depth=0.45, shutters=SHUT[(v + 1) % 2]))
    q = 1.5
    ashlar(k, F, -W / 2 + q, W / 2 - q, 0.0, wh, seed + 1, rows=HOUSE_ROWS, bw=(1.5, 3.0), relief=(0.0, 0.16), joint=0.09, groove=0.18, mix=HOUSE_MIX,
           tone=(0.8, 1.06), chip=0.2, col=99, holes=holes, back='crack')
    for S, sx in ((E, 1), (Wt, -1)):
        hl = [window(k, S, 0.0, 3.6, 2.4, 2.8, hsh(seed, 7 + sx) < 0.5, frame='stone_light', depth=0.45)]
        top = rh - 1.0
        rows = HOUSE_ROWS + [wh + (top - wh) * i / 5 for i in range(1, 6)]
        ashlar(k, S, -D / 2 + q, D / 2 - q, 0.0, top, seed + 2 + sx, rows=rows, bw=(2.2, 3.8), relief=(0.0, 0.16), joint=0.09, groove=0.18, mix=HOUSE_MIX,
               tone=(0.8, 1.06), chip=0.2, col=99, holes=hl, cut=gable_cut(D / 2 + 0.2, wh, top + 0.3), back=None)
        backing(k, S, -D / 2, D / 2, 0.0, wh, hl, 'stone_dark', -0.2)
        k.patch(S, [(-D / 2, wh), (D / 2, wh), (0, top)], -0.2, 'stone_dark', 0.7)
    k.patch(B_, [(-W / 2, 0), (W / 2, 0), (W / 2, wh), (-W / 2, wh)], 0.0, 'stone', 0.82)
    # long-and-short quoins at the four corners
    for S, wd in ((F, W), (E, D), (Wt, D)):
        for sx in (-1, 1):
            for j, (za, zb) in enumerate(zip(HOUSE_ROWS, HOUSE_ROWS[1:])):
                w = q + (0.9 if (j + (sx > 0) + (S is F)) % 2 else 0.0)
                a = sx * wd / 2
                k.slab(S, min(a, a - sx * w), max(a, a - sx * w), za + 0.04, zb - 0.04, 0.26, 'stone_light', warm(0.93 + 0.12 * hsh(seed, j, sx, wd), 0.3),
                       back=0.2)
    # the door under a stone lintel, a worn step
    plank_door(k, _out(F, -0.3), du, 3.6, 5.75, seed, d=0.1)
    for sx in (-1, 1):
        k.face([F.P(du + sx * 1.8, 0, 0.02), F.P(du + sx * 1.8, 0, -0.4), F.P(du + sx * 1.8, 5.8, -0.4), F.P(du + sx * 1.8, 5.8, 0.02)], 'stone_dark', 0.7, hint=(-sx, 0, 0))
    k.slab(F, du - 2.4, du + 2.4, 5.75, 6.4, 0.32, 'stone_light', warm(1.0, 0.3), back=0.4, bevel=0.12)
    k.box((du - 2.1, -D / 2 - 1.4, 0.0), (du + 2.1, -D / 2 - 0.1, 0.45), 'stone_light', lambda p, n: warm(1.0 if n.z > 0.5 else 0.8, 0.2), bevel=0.12)
    # the roof: slates in courses, a stone ridge, copings on the gables
    eave = wh - 0.5
    gable_slopes(k, W, D, eave, rh, 1.1, 1.0, 'roof_slate', seed, cw=1.25, ex=1.2, lift=0.13, sag=0.25, tone=(0.8, 1.1), rag=0.12, miss=0.012)
    ridge_caps(k, -W / 2 - 1.0, W / 2 + 1.0, 0.0, rh + 0.22, 'stone_dark', seed + 3, r=0.6, sag=0.25)
    for sx in (-1, 1):
        rake_boards(k, sx * (W / 2 + 0.95), D / 2 + 1.1, eave, rh, 'stone_light', sx, w=0.55, t=0.5)
    # eaves board under the slates
    k.box((-W / 2 - 0.9, -D / 2 - 1.0, eave - 0.45), (W / 2 + 0.9, -D / 2 - 0.1, eave - 0.05), 'wood_dark', 0.8)
    cx = (6.4, -6.4, 6.0, -5.6)[v]
    chimney(k, cx, 1.0, 4.4, wh + 3.0, rh + 2.6, seed + 5, w=3.4, pots=2)
    if v % 2:
        barrel(k, du + (3.4 if du < 0 else -3.4), -D / 2 - 1.2, 1.0, 2.3, seed)
    ob = k.obj('wl_house_%d' % (v + 1), lichen=0.7, seed=seed, splash=1.1, ao=0.55, ao_dist=3.5, streaks=[(wh - 0.5, 6.0, 0.4)])
    return reg(ob, '20 x 14', 'stone house, slate roof, chimney')


# ================================================================================================ the barn

def barn(v):
    """wl_barn: weather-boarded, on a stone footing, a shingle roof, braced double doors, a hay-loft dormer. 28 x 16."""
    k = K()
    W, D, wh, rh = 28.0, 16.0, 10.0, 21.0
    seed = 700 + v
    F, B_, E, Wt = south(-D / 2), north(D / 2), east(W / 2), west(-W / 2)
    du = (-2.5, 2.5, 0.0, -4.0)[v]
    dw, dh = 8.6, 7.4
    boards(k, F, -W / 2, W / 2, 1.5, wh, seed + 1, bw=(1.0, 1.6), holes=[(du - dw / 2, du + dw / 2, 0.0, dh)])
    k.patch(B_, [(-W / 2, 0), (W / 2, 0), (W / 2, wh), (-W / 2, wh)], 0.0, 'wood', 0.8)
    for S, sx in ((E, 1), (Wt, -1)):
        boards(k, S, -D / 2, D / 2, 1.5, wh, seed + 2 + sx, bw=(1.0, 1.6))
        # the gable: boards cut to the rake
        R = random.Random(seed + 9 + sx)
        top = rh - 1.0
        x = -D / 2
        k.patch(S, [(-D / 2, wh), (D / 2, wh), (0, top)], -0.08, 'crack', 0.8)
        while x < D / 2 - 1e-6:
            w = min(R.uniform(1.0, 1.6), D / 2 - x)
            a, b = x + 0.04, x + w - 0.04
            x += w
            za, zb = wh + (top - wh) * (1 - abs(a) / (D / 2)), wh + (top - wh) * (1 - abs(b) / (D / 2))
            pts = [(a, wh + 0.1), (b, wh + 0.1), (b, zb), (a, za)]
            if a < 0 < b:
                pts = [(a, wh + 0.1), (b, wh + 0.1), (b, zb), (0, top), (a, za)]
            k.patch(S, pts, R.uniform(0.0, 0.06), 'wood' if R.random() < 0.75 else 'wood_dark', warm(R.uniform(0.84, 1.08), R.uniform(-1, 1)))
        tim(k, S, -D / 2, D / 2, wh - 0.2, wh + 0.4, 0.2, seed=seed)
    for S, wd, hl in ((F, W, [(du - dw / 2, du + dw / 2, 0.0, 1.5)]), (E, D, []), (Wt, D, [])):
        ashlar(k, _out(S, 0.34), -wd / 2 - 0.34, wd / 2 + 0.34, 0.0, 1.5, seed + wd, rows=[0.0, 1.5], bw=(1.4, 2.8), relief=(0.0, 0.15), joint=0.1,
               groove=0.2, mix=RUBBLE_MIX, tone=(0.78, 1.04), chip=0.3, col=99, holes=hl, back='crack')
        for sx in (-1, 1):
            a = sx * (wd / 2 - 0.5)
            tim(k, S, a - 0.5, a + 0.5, 1.5, wh, 0.2, seed=seed + sx)
    # the doors: two leaves of planks, ledged and braced, on long strap hinges
    R = random.Random(seed + 4)
    for sx in (-1, 1):
        c = du + sx * dw / 4
        hw = dw / 4 - 0.12
        n = 4
        for i in range(n):
            a, b = c - hw + 2 * hw * i / n + 0.03, c - hw + 2 * hw * (i + 1) / n - 0.03
            k.patch(F, [(a, 0.15), (b, 0.15), (b, dh - 0.05), (a, dh - 0.05)], 0.1 + R.uniform(0, 0.05), 'wood_dark' if R.random() < 0.6 else 'wood',
                    warm(R.uniform(0.84, 1.06), R.uniform(-1, 1)))
        for z in (0.9, dh - 1.5):
            tim(k, F, c - hw, c + hw, z, z + 0.6, 0.3, 'wood_light', seed + z)
            strap(k, F, c - sx * hw - (0.0 if sx < 0 else 2.6), c - sx * hw + (2.6 if sx < 0 else 0.0), z + 0.12, 0.34, 0.42)
        k.slab_poly(F, [(c - sx * hw, 1.5), (c - sx * hw + sx * 0.75, 1.5), (c + sx * hw, dh - 1.5), (c + sx * hw - sx * 0.75, dh - 1.5)][::sx],
                    0.28, 'wood_light', 0.92, back=0.0)
    k.patch(F, [(du - dw / 2, 0), (du + dw / 2, 0), (du + dw / 2, dh), (du - dw / 2, dh)], 0.0, 'crack', 0.8)
    tim(k, F, du - dw / 2 - 0.7, du + dw / 2 + 0.7, dh, dh + 0.9, 0.5, 'wood_dark', seed)
    for sx in (-1, 1):
        a = du + sx * (dw / 2 + 0.35)
        tim(k, F, a - 0.35, a + 0.35, 0.0, dh, 0.5, 'wood_dark', seed + sx)
    k.box((du - dw / 2, -D / 2 - 2.2, 0.0), (du + dw / 2, -D / 2, 0.3), 'stone', lambda p, n: warm(1.0 if n.z > 0.5 else 0.78, 0.2), taper=(0.96, 0.9))   # ramp stone
    # the roof
    eave = wh - 0.6
    gable_slopes(k, W, D, eave, rh, 1.3, 1.4, 'roof_shingle', seed, cw=1.2, ex=1.25, lift=0.16, sag=0.8, tone=(0.74, 1.1), tint=1.0, rag=0.22,
                 miss=0.02, slip=0.05, alt=('wood', 0.08))
    xs = [lerp(-W / 2 - 1.5, W / 2 + 1.5, i / 8) for i in range(9)]
    k.rod([Vector((x, 0, rh + 0.3 - 0.8 * (1 - (2 * i / 8 - 1) ** 2))) for i, x in enumerate(xs)], 0.42, 'wood_dark', 0.9, segs=4)
    for sx in (-1, 1):
        rake_boards(k, sx * (W / 2 + 1.35), D / 2 + 1.3, eave, rh, 'wood_dark', sx, w=0.7, t=0.3)
    k.box((-W / 2 - 1.2, -D / 2 - 1.2, eave - 0.5), (W / 2 + 1.2, -D / 2 - 0.1, eave - 0.05), 'wood_dark', 0.8)
    # the hay-loft dormer over the doors, its hoist beam, rope and hook
    lx = du
    Dm = south(-D / 2 - 0.4)
    boards(k, Dm, lx - 2.6, lx + 2.6, wh - 0.5, wh + 4.2, seed + 6, bw=(0.9, 1.3), holes=[(lx - 1.5, lx + 1.5, wh + 0.3, wh + 3.6)])
    k.patch(Dm, [(lx - 1.5, wh + 0.3), (lx + 1.5, wh + 0.3), (lx + 1.5, wh + 3.6), (lx - 1.5, wh + 3.6)], -0.3, 'crack', 0.9)
    k.rock((lx, -D / 2 - 0.3, wh + 1.0), (2.9, 1.0, 1.6), seed + 7, 'thatch', lambda p, n: warm(0.92, 0.5), sub=1, tilt=0.1, jit=0.12, smooth=True)   # hay in the door
    tim(k, Dm, lx - 1.9, lx + 1.9, wh - 0.2, wh + 0.3, 0.5, 'wood_light', seed)
    for sx in (-1, 1):
        k.face([(lx + sx * 2.6, -D / 2 - 0.4, wh - 0.5), (lx + sx * 2.6, -D / 2 + 4.5, wh - 0.5), (lx + sx * 2.6, -D / 2 + 4.5, wh + 4.2),
                (lx + sx * 2.6, -D / 2 - 0.4, wh + 4.2)], 'wood', 0.86, hint=(sx, 0, 0))
        slope(k, (lx + sx * 3.4, -D / 2 - 1.3, wh + 3.9) if sx < 0 else (lx + 3.4, -D / 2 + 5.4, wh + 3.9), (0, 1, 0) if sx < 0 else (0, -1, 0),
              (-sx * 3.4, 0, 2.7), 6.7, math.hypot(3.4, 2.7), 'roof_shingle', seed + 8 + sx, cw=1.2, ex=1.1, lift=0.14, tone=(0.74, 1.1), tint=1.0)
    k.patch(Dm, [(lx - 3.3, wh + 4.0), (lx + 3.3, wh + 4.0), (lx, wh + 6.55)], 0.02, 'wood', 0.84)
    k.beam((lx, -D / 2 - 3.0, wh + 5.7), (lx, -D / 2 - 0.4, wh + 5.7), 0.5, 0.5, 'wood_dark', 1.0)   # hoist beam
    k.rod([(lx, -D / 2 - 2.6, wh + 5.5), (lx, -D / 2 - 2.6, wh + 2.6)], 0.07, 'rope', 0.95, segs=3, cap=False)
    k.box((lx - 0.15, -D / 2 - 2.75, wh + 2.1), (lx + 0.15, -D / 2 - 2.45, wh + 2.6), 'metal_dark', 1.0)
    window(k, E, 0.0, 4.5, 2.6, 2.6, False, frame='wood_dark', depth=0.0, mullion=True)
    if v % 2 == 0:
        woodpile(k, du + dw / 2 + 2.0, du + dw / 2 + 6.0, -D / 2 - 1.0, seed, rows=3)
    else:
        barrel(k, du - dw / 2 - 2.2, -D / 2 - 1.3, 1.05, 2.3, seed)
    ob = k.obj('wl_barn_%d' % (v + 1), lichen=0.6, seed=seed, splash=1.3, ao=0.55, ao_dist=3.5, age=1.1)
    return reg(ob, '28 x 16', 'plank barn, shingle roof, hay-loft dormer')


# ================================================================================================ the watchtower

def watch(v):
    """wl_watch: a round stone watchtower under a pointed hat. Circle r 7."""
    k = K()
    seed = 800 + v
    r0, r1, H = 6.7, 5.7, 17.0
    D = Drum(0, 0, r0, r1, H)
    A = 2.05
    da = (0.0, -2.2, 2.2, 0.0)[v]
    wu = (3.8, 3.0, -3.4, -4.2)[v]
    rows = [0.0, 1.9, 3.7, 5.6, 7.3, 9.0, 10.8, 12.6, 14.2, 15.8]
    holes = [(da - 1.55, da + 1.55, 0.0, 5.6)]
    holes.append(window(k, D, wu, 9.0, 1.3, 3.6, True, frame='stone_light', depth=0.4, mullion=False))
    holes.append(window(k, D, -wu * 2.2, 10.8, 1.1, 1.8, False, frame='stone_light', depth=0.4, mullion=False, sill=False))
    ashlar(k, D, -r0 * A, r0 * A, 0.0, 15.8, seed + 1, rows=rows, bw=(1.9, 3.3), relief=(0.0, 0.16), joint=0.09, groove=0.18, mix=HOUSE_MIX,
           tone=(0.8, 1.06), chip=0.2, col=99, holes=holes, back='crack')
    th0, th1 = -math.pi / 2 + A, 1.5 * math.pi - A
    k.lathe((0, 0), [(r0 - 0.1, 0), (lerp(r0, r1, 0.5) - 0.1, H / 2), (r1 - 0.1, 15.8)], 5, 'stone', lambda p, n: warm(0.88, 0.2), a0=th0, a1=th1)
    k.lathe((0, 0), [(r0 + 0.75, 0.0), (r0 + 0.75, 1.0), (r0 + 0.15, 1.9)], 14, 'stone_dark', lambda p, n: warm(0.9 + 0.1 * hsh(seed, round(p.x), round(p.y)), 0.2), smooth=False)
    k.lathe((0, 0), [(r1 - 0.05, 15.6), (r1 + 0.5, 15.8), (r1 + 1.1, H - 0.2), (r1 + 1.1, H + 0.3)], 14, 'stone_light', warm(1.0, 0.3), smooth=False)
    # the door in a dressed surround
    plank_door(k, Drum(0, 0, r0 - 0.3, r1 - 0.3, H), da, 2.9, 5.0, seed, arch=0.0, d=0.08, hinges=2)
    for sx in (-1, 1):
        k.slab(D, da + sx * 1.55 - 0.3, da + sx * 1.55 + 0.3, 0.0, 5.0, 0.24, 'stone_light', warm(0.97, 0.3), back=0.35)
    k.slab(D, da - 2.0, da + 2.0, 5.0, 5.75, 0.3, 'stone_light', warm(1.0, 0.3), back=0.35, bevel=0.1)
    k.slab(D, da - 1.7, da + 1.7, 0.0, 0.4, 1.0, 'stone_light', warm(0.95, 0.2), back=0.0)
    # the hat: two skirts of slate or shingle, a flared eave on rafter ends, a gilt ball
    roof = 'roof_slate' if v % 2 else 'roof_shingle'
    kw = dict(tone=(0.8, 1.1), tint=0.5) if v % 2 else dict(tone=(0.74, 1.1), tint=1.0)
    apex = H + 12.5
    k.lathe((0, 0), [(r1 + 0.9, H - 0.9), (8.5, H - 0.75)], 14, 'wood_dark', 0.62, smooth=False)
    for i in range(14):
        th = (i + 0.5) / 14 * TAU
        if math.sin(th) < 0.6:
            q = Matrix.Rotation(th, 3, 'Z')
            a = q @ Vector((r1 + 0.4, 0, H - 0.75))
            b = q @ Vector((8.55, 0, H - 0.55))
            k.beam(a, b, 0.3, 0.4, 'wood_dark', 0.8)
    cone(k, (0, 0), 8.6, H - 0.4, 5.0, H + 4.6, roof, seed + 2, around=20, ex=1.25, **kw)
    cone(k, (0, 0), 5.9, H + 4.2, 2.0, H + 9.6, roof, seed + 3, around=15, ex=1.2, tip=apex, **kw)
    k.rock((0, 0, apex + 0.5), (1.5, 1.5, 1.5), seed, 'gold', 1.0, sub=1, jit=0.0, tilt=0.0, smooth=True)
    k.beam((0, 0, apex - 0.8), (0, 0, apex + 0.3), 0.4, 0.4, 'gold', 0.9)
    ob = k.obj('wl_watch_%d' % (v + 1), lichen=0.7, seed=seed, splash=1.1, ao=0.55, ao_dist=3.5, streaks=[(15.6, 7.0, 0.4)])
    return reg(ob, 'circle r 7', 'round watchtower, %s cone roof' % ('slate' if v % 2 else 'shingle'))


# ================================================================================================ carts and stalls

def wheel(k, c, r, th, flat=False, spokes=8, seed=0, rot=None):
    """A spoked cart wheel: felloes under an iron tyre, a hub. Standing with its axle along Y, or lying flat."""
    c = Vector(c)
    R = rot if rot is not None else (Matrix.Identity(3) if flat else Matrix.Rotation(math.pi / 2, 3, 'X'))
    n = 12
    ri = r * 0.78

    def P(a, rr, z):
        return c + R @ Vector((math.cos(a) * rr, math.sin(a) * rr, z))
    for i in range(n):
        a0, a1 = i / n * TAU, (i + 1) / n * TAU
        t = warm(0.84 + 0.2 * hsh(seed, i), 0.3)
        for z, hint in ((th / 2, 1), (-th / 2, -1)):
            k.face([P(a0, ri, z), P(a1, ri, z), P(a1, r, z), P(a0, r, z)], 'wood_dark', t, hint=R @ Vector((0, 0, hint)))
        k.face([P(a0, r, -th / 2), P(a1, r, -th / 2), P(a1, r, th / 2), P(a0, r, th / 2)], 'metal_dark', 0.95, hint=R @ Vector((math.cos((a0 + a1) / 2), math.sin((a0 + a1) / 2), 0)))
        k.face([P(a0, ri, -th / 2), P(a1, ri, -th / 2), P(a1, ri, th / 2), P(a0, ri, th / 2)], 'wood_dark', 0.7, hint=R @ Vector((-math.cos((a0 + a1) / 2), -math.sin((a0 + a1) / 2), 0)))
    for i in range(spokes):
        a = (i + 0.5) / spokes * TAU
        k.beam(P(a, r * 0.2, 0), P(a, ri + 0.02, 0), th * 0.55, 0.2 * r / 1.9, 'wood_light', 0.9)
    tmp = bmesh.new()
    bmesh.ops.create_cone(tmp, cap_ends=True, cap_tris=False, segments=7, radius1=r * 0.26, radius2=r * 0.2, depth=th + 0.6)
    for vv in tmp.verts:
        vv.co = c + R @ vv.co
    k.take(tmp, 'wood_dark', lambda p, nn: warm(0.95, 0.2))


def hay_heap(k, c, size, seed, m='thatch', sub=2):
    """A soft heap of hay."""
    tmp = bmesh.new()
    bmesh.ops.create_icosphere(tmp, subdivisions=sub, radius=0.5)
    for vv in tmp.verts:
        d = vv.co.normalized()
        kk = 1 + 0.16 * fbm(d * 2.2 + Vector((seed, 0, 0)), 2) + 0.1 * hsh(seed, round(d.x * 5), round(d.y * 5), round(d.z * 5))
        z = d.z * kk * 0.5
        vv.co = Vector(c) + Vector((d.x * kk * size[0] * 0.5, d.y * kk * size[1] * 0.5, max(-0.35, z) * size[2]))
    k.take(tmp, m, lambda p, n: warm(0.84 + 0.22 * hsh(seed, round(p.x * 3), round(p.y * 3), round(p.z * 3)), 0.5), smooth=True)


def cart(v):
    """wl_cart: a two-wheeled hand cart, shafts toward +X. Load: hay (variant 2) or cut stone (variant 1). r 4."""
    k = K()
    seed = 1000 + v
    oak = lambda p, n: warm(1.02 if n.z > 0.5 else 0.88, 0.2)      # noqa: E731
    boards(k, Flat(2.5), -3.6, 3.2, -2.1, 2.1, seed, bw=(0.8, 1.1), vertical=False, back=None)
    k.box((-3.6, -2.1, 1.9), (3.2, 2.1, 2.48), 'wood_dark', 0.8)
    for sy, S in ((-1, south(-2.1 - 0.25)), (1, north(2.1 + 0.25))):
        boards(k, S, (-3.6 if sy < 0 else -3.2), (3.2 if sy < 0 else 3.6), 2.5, 4.0, seed + sy, bw=(0.7, 0.78), vertical=False, gap=0.1, back=None)
        k.box((-3.6, sy * 2.1 - 0.22, 2.5), (3.2, sy * 2.1 + 0.2, 3.98), 'wood_dark', 0.72)
        for x in (-3.3, -0.2, 2.9):
            k.box((x - 0.2, sy * 2.42 - 0.12, 2.3), (x + 0.2, sy * 2.42 + 0.12, 4.15), 'wood_light', oak)
        k.beam((3.2, sy * 1.5, 2.3), (6.6, sy * 1.5, 1.3), 0.42, 0.42, 'wood_light', oak)
        wheel(k, (-0.4, sy * 2.95, 1.9), 1.9, 0.4, seed=seed + sy)
    k.rod([(-0.4, -3.3, 1.9), (-0.4, 3.3, 1.9)], 0.2, 'metal_dark', 0.95, segs=5)
    k.box((-3.85, -2.1, 2.5), (-3.35, 2.1, 4.0), 'wood', oak)
    k.box((2.95, -2.1, 2.5), (3.45, 2.1, 3.6), 'wood', oak)
    k.rod([(6.4, -1.8, 1.35), (6.4, 1.8, 1.35)], 0.2, 'wood_light', 0.95, segs=5)
    k.beam((3.0, 0, 1.9), (3.3, 0, 0.0), 0.36, 0.36, 'wood_dark', 1.0)       # prop leg
    if v == 1:
        hay_heap(k, (-0.2, 0, 4.2), (6.6, 4.3, 3.0), seed)
        hay_heap(k, (1.4, 0.4, 5.0), (3.4, 2.8, 1.5), seed + 1)
    else:
        for i, (x, y, z, s) in enumerate([(-1.9, -0.6, 3.3, (2.4, 2.0, 1.7)), (0.6, 0.5, 3.4, (2.6, 2.2, 1.9)),
                                          (-0.8, 0.2, 4.7, (2.2, 1.8, 1.3)), (2.2, -0.7, 3.2, (1.6, 1.8, 1.5))]):
            k.stone((x, y, z), s, seed + i, 'stone_light' if i % 2 else 'stone', warm(0.94 + 0.05 * i, 0.3), tilt=0.12)
    ob = k.obj('wl_cart_%d' % (v + 1), lichen=0.2, seed=seed, splash=0.8, ao=0.6, ao_dist=2.0, age=0.9)
    return reg(ob, 'circle r 4', 'hand cart, load of %s' % ('hay' if v else 'cut stone'))


AWN = ('cloth_red', 'cloth_blue', 'cloth_green')
GOODS = ('goods_orange', 'goods_green', 'goods_red')


def basket(k, c, r, h, goods, seed):
    """A wicker basket heaped with fruit."""
    R = random.Random(seed)
    k.lathe((c[0], c[1]), [(r * 0.7, c[2]), (r, c[2] + h * 0.6), (r * 0.96, c[2] + h)], 8, 'rope', lambda p, n: warm(0.8 + 0.25 * hsh(seed, round(p.z * 6)), 0.4), smooth=False)
    k.lathe((c[0], c[1]), [(r * 0.9, c[2] + h - 0.12)], 8, goods, 0.6, cap_top=True)
    for i in range(6):
        a = R.uniform(0, TAU)
        d = R.uniform(0, r * 0.55)
        k.rock((c[0] + math.cos(a) * d, c[1] + math.sin(a) * d, c[2] + h + R.uniform(-0.05, 0.25)), (0.75, 0.75, 0.7), seed + i, goods, R.uniform(0.85, 1.1),
               sub=1, jit=0.02, smooth=True)


def stall(v):
    """wl_stall: a market stall, counter to the south, a striped awning. 12 x 8."""
    k = K()
    seed = 1100 + v
    oak = lambda p, n: warm(1.02 if n.z > 0.5 else 0.88, 0.2)      # noqa: E731
    for sx in (-1, 1):
        k.box((sx * 5.4 - 0.3, -3.6, 0), (sx * 5.4 + 0.3, -3.0, 7.0), 'wood_dark', oak)
        k.box((sx * 5.4 - 0.3, 3.0, 0), (sx * 5.4 + 0.3, 3.6, 8.8), 'wood_dark', oak)
        k.beam((sx * 5.4, -3.3, 6.85), (sx * 5.4, 3.3, 8.65), 0.3, 0.3, 'wood_dark', 0.9)
    k.beam((-5.6, -3.3, 6.9), (5.6, -3.3, 6.9), 0.3, 0.3, 'wood_dark', 0.9)
    k.beam((-5.6, 3.3, 8.7), (5.6, 3.3, 8.7), 0.3, 0.3, 'wood_dark', 0.9)
    # the counter: a boarded front, a thick top
    boards(k, south(-3.7), -5.6, 5.6, 0.2, 3.4, seed, bw=(1.0, 1.5))
    for sx in (-1, 1):
        boards(k, (east if sx > 0 else west)(sx * 5.6), -3.7 if sx > 0 else 0.9, -0.9 if sx > 0 else 3.7, 0.2, 3.4, seed + sx, bw=(0.9, 1.4))
    k.box((-5.9, -4.0, 3.4), (5.9, -0.7, 3.85), 'wood_light', oak, bevel=0.08)
    # crates and sacks behind, baskets of fruit on the counter
    k.box((-5.3, 2.0, 0), (-2.6, 3.4, 2.3), 'wood', oak)
    k.box((-4.9, 2.1, 2.3), (-2.9, 3.3, 4.3), 'wood_light', oak)
    k.box((2.4, 2.0, 0), (5.2, 3.4, 2.6), 'wood', oak)
    k.rock((0.4, 2.7, 1.2), (3.0, 1.9, 2.4), seed + 9, 'cloth_cream', lambda p, n: warm(0.86 + 0.14 * clamp(n.z), 0.4), sub=1, jit=0.06, tilt=0.15, smooth=True)
    k.rock((3.7, 2.7, 3.3), (2.4, 1.4, 1.5), seed + 10, 'cloth_cream', lambda p, n: warm(0.82 + 0.14 * clamp(n.z), 0.5), sub=1, jit=0.06, tilt=0.15, smooth=True)
    for i in range(4):
        basket(k, (-4.2 + i * 2.8, -2.35 + 0.3 * (i % 2), 3.85), 1.05, 0.8, GOODS[(i + v) % 3], seed + i * 7)
    # the awning: striped cloth sagging between its poles, a scalloped valance
    n = 6
    x0, x1, yb, yf, zb, zf = -6.6, 6.6, 3.9, -4.6, 9.3, 7.3
    nx, ny = 12, 4

    def A(s, t):
        x = lerp(x0, x1, s)
        sag = 0.45 * (1 - (2 * s - 1) ** 2) * math.sin(t * math.pi) + 0.3 * (1 - (2 * s - 1) ** 2) * (1 - t)
        return Vector((x, lerp(yf, yb, t), lerp(zf, zb, t) - sag + 0.06 * math.sin(s * 23 + t * 5)))
    for i in range(nx):
        m = AWN[v] if (i * n // nx) % 2 == 0 else 'cloth_cream'
        for j in range(ny):
            pts = [A(i / nx, j / ny), A((i + 1) / nx, j / ny), A((i + 1) / nx, (j + 1) / ny), A(i / nx, (j + 1) / ny)]
            k.face(pts, m, [warm(0.9 + 0.12 * hsh(seed, round(p.x * 2), round(p.y * 2)), 0.3) for p in pts], hint=UP, smooth=True)
        a, b = A(i / nx, 0), A((i + 1) / nx, 0)
        drop = 1.5 if i % 2 == 0 else 1.0
        k.face([a, b, b + Vector((0, -0.12, -drop * (1.0 if i % 2 else 0.55))), a + Vector((0, -0.12, -drop * (0.55 if i % 2 else 1.0)))], m, [0.95, 0.95, 0.72, 0.72], hint=(0, -1, 0))
    ob = k.obj('wl_stall_%d' % (v + 1), lichen=0.0, seed=seed, splash=0.8, ao=0.6, ao_dist=3.0, age=0.8)
    return reg(ob, '12 x 8', 'market stall, %s-and-cream awning' % AWN[v][6:])


# ---- ruins (state 'down'): flat, readable from above, the boss walks over them (nothing above 2.6)

def ruin_patch(k, W, D, seed, grow=1.0):
    """The burnt floor: char with drifts of pale ash."""
    R = random.Random(seed)
    n = 16
    ring, inner = [], []
    for i in range(n):
        a = i / n * TAU
        sq = max(abs(math.cos(a)), abs(math.sin(a)))
        r = R.uniform(0.88, 1.1) / (sq ** 0.7)
        ring.append(Vector((math.cos(a) * (W / 2 + grow) * r * 0.82, math.sin(a) * (D / 2 + grow) * r * 0.82, 0.1)))
        inner.append(Vector((math.cos(a + 0.2) * W * 0.3 * r, math.sin(a + 0.2) * D * 0.3 * r, 0.17)))
    mid = [a * 0.55 for a in ring]
    for i in range(n):
        j = (i + 1) % n
        c0, c1 = R.uniform(0.8, 1.15), R.uniform(0.8, 1.15)
        k.face([Vector((0, 0, 0.14)), mid[i] + UP * 0.04, mid[j] + UP * 0.04], 'char', [1.1, c0, c1], hint=UP)
        k.face([mid[i] + UP * 0.04, ring[i], ring[j], mid[j] + UP * 0.04], 'char', [c0, 0.7, 0.7, c1], hint=UP)
        if i % 3 != 1:
            k.face([Vector((0, 0, 0.2)), inner[i], inner[j]], 'ash', R.uniform(0.8, 1.05), hint=UP)


def charred(k, a, b, w, h, m, seed):
    """A burnt timber: a beam whose arrises are eaten away, split across here and there."""
    a, b = Vector(a), Vector(b)
    n = max(1, int((b - a).length / 3.0))
    R = random.Random(int(seed * 91) + 1)
    for i in range(n):
        p, q = a.lerp(b, i / n), a.lerp(b, (i + 1) / n - 0.04)
        ww, hh = w * R.uniform(0.8, 1.05), h * R.uniform(0.75, 1.0)
        d = (q - p)
        rot = Vector((1, 0, 0)).rotation_difference(d.normalized()).to_matrix() @ Matrix.Rotation(R.uniform(-0.3, 0.3), 3, 'X')
        c = (p + q) / 2
        L = d.length
        k.box(c - Vector((L / 2, ww / 2, hh / 2)), c + Vector((L / 2, ww / 2, hh / 2)), m, lambda pp, nn: warm(R.uniform(0.8, 1.15), 0.2), rot=rot, bevel=min(ww, hh) * 0.25,
              jit=0.05, seed=seed + i)


def fallen_beams(k, W, D, seed, n, mats=('char', 'wood_dark'), maxlen=None, zmax=1.3):
    R = random.Random(seed)
    for i in range(n):
        ln = R.uniform(4.0, maxlen or max(5.0, W / 2))
        a = R.uniform(0, math.pi)
        x, y = R.uniform(-W / 2 + 2, W / 2 - 2), R.uniform(-D / 2 + 1.5, D / 2 - 1.5)
        d = Vector((math.cos(a), math.sin(a), 0)) * ln / 2
        over = max(abs(x) + abs(d.x) - W / 2 - 0.8, abs(y) + abs(d.y) - D / 2 - 0.8, 0.0)       # keep it on the plot
        if over > 0:
            d *= max(0.3, 1 - over / max(abs(d.x), abs(d.y), 1e-3))
        lift = R.uniform(0.0, zmax - 0.6) if i % 3 == 0 else 0.0
        charred(k, Vector((x, y, 0.55)) - d, Vector((x, y, 0.55 + lift)) + d, 0.95, 0.85, mats[i % len(mats)], seed + i)


def ruin_frame(k, W, D, seed, post_m='char'):
    """Burnt sill beams round the footprint and a few stumps of posts: the plan of the house is still there."""
    R = random.Random(seed)
    for (ax, ay, bx, by) in ((-W / 2, -D / 2, W / 2, -D / 2), (-W / 2, D / 2, W / 2, D / 2),
                             (-W / 2, -D / 2, -W / 2, D / 2), (W / 2, -D / 2, W / 2, D / 2)):
        a, b = Vector((ax, ay, 0.45)), Vector((bx, by, 0.45))
        t0 = 0.0
        while t0 < 1.0:
            t1 = min(1.0, t0 + R.uniform(0.3, 0.55))
            if R.random() < 0.8:
                charred(k, a.lerp(b, t0 + 0.02), a.lerp(b, t1 - 0.03), 0.9, 0.9, 'wood_dark' if R.random() < 0.4 else 'char', seed + t0 * 7 + ax)
            t0 = t1
    for sx in (-1, 1):
        for sy in (-1, 1):
            if R.random() < 0.8:
                hgt = R.uniform(1.2, 2.5)
                k.box((sx * W / 2 - 0.5, sy * D / 2 - 0.5, 0), (sx * W / 2 + 0.5, sy * D / 2 + 0.5, hgt), post_m, R.uniform(0.9, 1.1), taper=(0.55, 0.65), jit=0.14,
                      seed=seed + sx + sy * 3)
    for i in range(7):      # footing stones still in place along the front
        x = -W / 2 + (i + 0.5) * W / 7 + R.uniform(-0.6, 0.6)
        if R.random() < 0.7:
            k.stone((x, -D / 2 - 0.3, 0.45), (R.uniform(1.4, 2.2), 1.1, 0.9), seed + 40 + i, 'stone_dark' if i % 2 else 'stone', warm(R.uniform(0.6, 0.85), 0.2), tilt=0.12, yaw=R.uniform(-0.2, 0.2))


def cottage_down(v):
    k = K()
    W, D = 18.0, 12.0
    seed = 1500 + v
    ruin_patch(k, W, D, seed)
    ruin_frame(k, W, D, seed + 1)
    fallen_beams(k, W, D, seed + 2, 5)
    R = random.Random(seed + 3)
    for i in range(3):       # scorched thatch
        hay_heap(k, (R.uniform(-5, 5), R.uniform(-3, 3), 0.45), (R.uniform(3.5, 5.5), R.uniform(2.5, 3.5), 1.5), seed + i, 'thatch_dark')
    hx, hy = R.uniform(-6, 6), R.uniform(2, 4)
    for i in range(4):
        k.stone((hx + (i % 2) * 1.5 - 0.7, hy + (i // 2) * 1.2 - 0.6, 0.6 + 0.5 * (i == 3)), (1.6, 1.3, 1.0), seed + 7 + i, 'stone' if i % 2 else 'stone_dark', warm(0.62 + 0.1 * i, 0.2), tilt=0.2)
    ob = k.obj('wl_cottage_%d__down' % (v + 1), lichen=0.0, seed=seed, splash=0.0, ao=0.6, ao_dist=2.0, age=0.3)
    return reg(ob, '18 x 12', 'burnt-out cottage: sill beams, fallen timbers, scorched thatch (max 2.6 tall)')


def barn_down(v):
    k = K()
    W, D = 28.0, 16.0
    seed = 1600 + v
    ruin_patch(k, W, D, seed)
    ruin_frame(k, W, D, seed + 1)
    fallen_beams(k, W, D, seed + 2, 7, maxlen=12.0)
    R = random.Random(seed + 3)
    for i in range(4):       # fallen panels of shingles
        x, y = R.uniform(-9, 9), R.uniform(-3.5, 3.5)
        a = R.uniform(-0.5, 0.5) + (math.pi if i % 2 else 0.0)
        ux = Vector((math.cos(a), math.sin(a), R.uniform(-0.03, 0.03)))
        us = Vector((-math.sin(a), math.cos(a), R.uniform(0.02, 0.1)))
        slope(k, Vector((x, y, 0.5)) - ux * 2.6 - us * 1.8, ux, us, 5.2, 3.6, 'roof_shingle', seed + 20 + i, cw=1.2, ex=1.2, lift=0.14, tone=(0.45, 0.8), tint=1.0, miss=0.15,
              alt=('char', 0.3), hang=0.0)
    hay_heap(k, (R.uniform(-8, 8), R.uniform(-4, 4), 0.5), (4.6, 3.6, 2.2), seed + 9)                    # the hay that did not burn
    ob = k.obj('wl_barn_%d__down' % (v + 1), lichen=0.0, seed=seed, splash=0.0, ao=0.6, ao_dist=2.0, age=0.3)
    return reg(ob, '28 x 16', 'burnt-out barn (max 2.6 tall)')


def cart_down(v):
    k = K()
    seed = 1700 + v
    ruin_patch(k, 8.0, 7.0, seed, grow=0.6)
    R = random.Random(seed)
    wheel(k, (R.uniform(-2.5, -1.5), R.uniform(1.0, 2.0), 0.5), 1.9, 0.4, flat=True, seed=seed)
    wheel(k, (R.uniform(1.0, 2.2), R.uniform(-2.2, -1.2), 0.8), 1.9, 0.4, seed=seed + 1, rot=Euler((0.42, 0.2, R.uniform(0, TAU))).to_matrix())
    for i in range(4):
        ln = R.uniform(3.0, 6.0)
        a = R.uniform(0, math.pi)
        x, y = R.uniform(-2, 2), R.uniform(-1.5, 1.5)
        d = Vector((math.cos(a), math.sin(a), 0)) * ln / 2
        k.beam(Vector((x, y, 0.45)) - d, Vector((x, y, 0.45 + (0.5 if i == 0 else 0.0))) + d, 0.9, 0.3, ('wood', 'wood_dark', 'wood_light')[i % 3], warm(R.uniform(0.8, 1.05), 0.2))
    if v == 1:
        hay_heap(k, (0.5, 0.3, 0.5), (4.4, 3.6, 2.0), seed + 3)
    else:
        for i in range(3):
            k.stone((R.uniform(-2, 2.5), R.uniform(-2, 2), 0.8), (2.0, 1.7, 1.4), seed + 4 + i, 'stone_light' if i % 2 else 'stone', warm(1.0, 0.3), tilt=0.3)
    ob = k.obj('wl_cart_%d__down' % (v + 1), lichen=0.0, seed=seed, splash=0.0, ao=0.6, ao_dist=2.0, age=0.6)
    return reg(ob, 'circle r 4', 'smashed cart: a wheel, planks, the spilled load')


def stall_down(v):
    k = K()
    seed = 1800 + v
    W, D = 12.0, 8.0
    ruin_patch(k, W, D, seed, grow=0.6)
    R = random.Random(seed)
    for i in range(5):
        ln = R.uniform(3.5, 7.0)
        a = R.uniform(0, math.pi)
        x, y = R.uniform(-W / 2 + 2, W / 2 - 2), R.uniform(-D / 2 + 1.5, D / 2 - 1.5)
        d = Vector((math.cos(a), math.sin(a), 0)) * ln / 2
        k.beam(Vector((x, y, 0.4)) - d, Vector((x, y, 0.4 + (R.uniform(0.2, 0.6) if i % 3 == 0 else 0.0))) + d, 0.8 if i % 2 else 0.4, 0.3 if i % 2 else 0.4,
               ('wood', 'wood_dark', 'wood_light')[i % 3], warm(R.uniform(0.8, 1.05), 0.2))
    # the awning lying crumpled: a rag in its colour and a cream scrap
    for i, m in enumerate((AWN[v], 'cloth_cream')):
        cx, cy = (-2.2, 0.6) if i == 0 else (2.6, -1.2)
        a = R.uniform(0, TAU)

        def pt(s, t, cx=cx, cy=cy, a=a, i=i):
            x, y = (s - 0.5) * (5.6 - i * 1.6), (t - 0.5) * (3.8 - i)
            z = 0.7 + 0.45 * math.sin(s * 7 + i) * math.cos(t * 5) + 0.2 * math.sin(s * 15 + t * 11)
            return Vector((cx + x * math.cos(a) - y * math.sin(a), cy + x * math.sin(a) + y * math.cos(a), z))
        k.grid(pt, 6, 4, m, lambda p, n: warm(lerp(0.7, 1.05, clamp((p.z - 0.3) / 0.9)), 0.3), smooth=True)
    for i in range(7):
        k.rock((R.uniform(-4.5, 4.5), R.uniform(-3.4, -1.0), 0.45), (0.8, 0.8, 0.7), seed + i, GOODS[(i + v) % 3], R.uniform(0.85, 1.1), sub=1, jit=0.03, smooth=True)
    k.lathe((R.uniform(-2, 2), R.uniform(1.5, 3.0)), [(0.75, 0.1), (1.05, 0.6), (1.0, 0.9)], 8, 'rope', lambda p, n: warm(0.85, 0.4), smooth=False)
    ob = k.obj('wl_stall_%d__down' % (v + 1), lichen=0.0, seed=seed, splash=0.0, ao=0.6, ao_dist=2.0, age=0.6)
    return reg(ob, '12 x 8', 'flattened stall: the awning in a heap, spilled goods')


# ================================================================================================ rubble (pushable)

def stones(v):
    k = K()
    seed = 2000 + v
    lay = [((-1.2, -0.5, 1.2), (3.3, 2.9, 2.4)), ((1.4, 0.6, 1.0), (2.8, 2.5, 2.0)), ((0.3, -1.6, 0.8), (2.2, 2.0, 1.6)),
           ((0.0, 0.4, 2.4), (2.3, 2.0, 1.5))]
    for i, (c, s) in enumerate(lay):
        q = Matrix.Rotation(v * 2.1, 3, 'Z')
        c2 = q @ Vector(c)
        k.stone(c2, s, seed + i, 'stone_light' if i in (3, 1) else 'stone', warm(0.9 + 0.06 * i, 0.3), tilt=0.5, chip=0.3)
    R = random.Random(seed)
    for i in range(4):
        a = R.uniform(0, TAU)
        k.rock((math.cos(a) * 2.4, math.sin(a) * 2.4, 0.3), (0.9, 0.8, 0.6), seed + 9 + i, 'stone_dark' if i % 2 else 'stone', R.uniform(0.85, 1.05), tilt=0.5)
    if v == 2:
        k.beam((-3.0, 1.8, 0.5), (2.6, 2.6, 1.6), 0.7, 0.7, 'wood', warm(0.95, 0.2))
    ob = k.obj('wl_stones_%d' % (v + 1), lichen=0.4, seed=seed, splash=0.5, ao=0.6, ao_dist=2.0)
    return reg(ob, 'circle r 3', 'heap of four broken stones' + (' and a stick' if v == 2 else ''))


def timber_heap(v):
    k = K()
    seed = 2100 + v
    a = (0.5, 2.2, 1.3)[v]
    d1 = Vector((math.cos(a), math.sin(a), 0)) * 3.6
    d2 = Vector((math.cos(a + 1.25), math.sin(a + 1.25), 0)) * 3.2
    oak = lambda p, n: warm(1.04 if n.z > 0.5 else 0.86, 0.2)      # noqa: E731
    k.beam(Vector((0, 0, 0.65)) - d1, Vector((0, 0, 0.65)) + d1, 1.25, 1.2, 'wood', oak)
    k.beam(Vector((0.3, 0.2, 1.3)) - d2, Vector((0.3, 0.2, 2.2)) + d2, 1.2, 1.15, 'wood_light', oak)
    R = random.Random(seed)
    for sgn in (-1, 1):       # the broken ends: long splinters
        e = Vector((0, 0, 0.65)) + d1 * sgn
        u = d1.normalized() * sgn
        side = Vector((-u.y, u.x, 0))
        for j in range(4):
            b = e + side * (j - 1.5) * 0.3 + UP * R.uniform(-0.4, 0.4)
            k.face([b - side * 0.16, b + side * 0.16, b + u * R.uniform(0.5, 1.3) + UP * R.uniform(-0.1, 0.3)], 'splinter', [0.85, 0.85, 1.05], hint=UP)
    s = Vector((math.cos(a + 2.4), math.sin(a + 2.4), 0)) * 2.2
    k.face([s + Vector((0, 0, 0.2)), s * 1.9 + Vector((0.5, 0.3, 0.9)), s * 1.1 + Vector((0.9, -0.5, 0.25))], 'splinter', 1.0, hint=UP)
    k.beam(s * 0.4 + UP * 0.25, s * 1.25 + UP * 0.3, 0.5, 0.35, 'wood_dark', oak)
    ob = k.obj('wl_timber_%d' % (v + 1), lichen=0.0, seed=seed, splash=0.5, ao=0.6, ao_dist=2.0, age=0.8)
    return reg(ob, 'circle r 3', 'two crossed beams and a splinter')


def block(v):
    k = K()
    seed = 2200 + v
    yaw = (0.15, -0.35, 0.6)[v]
    k.stone((0, 0, 2.15), (6.4, 5.4, 4.3), seed, 'stone', lambda p, n: warm(1.1 if n.z > 0.7 else (1.0 if n.y < 0 else 0.86), 0.3), tilt=0.04, yaw=yaw, chip=0.16)
    q = Matrix.Rotation(yaw, 3, 'Z')
    S = Plane(q @ Vector((0, -2.72, 0)), q @ Vector((1, 0, 0)), q @ Vector((0, -1, 0)))
    k.patch(S, [(-2.5, 0.9), (2.5, 0.9), (2.5, 1.1), (-2.5, 1.1)], 0.03, 'stone_dark', 0.85)      # a tooled margin
    k.patch(S, [(-2.5, 3.3), (2.5, 3.3), (2.5, 3.5), (-2.5, 3.5)], 0.03, 'stone_dark', 0.85)
    R = random.Random(seed)
    for i in range(3 if v != 1 else 4):       # what broke off it
        a = R.uniform(0, TAU)
        k.stone((math.cos(a) * 3.4, math.sin(a) * 2.9, 0.4), (R.uniform(1.0, 1.6), R.uniform(0.9, 1.3), R.uniform(0.6, 0.9)), seed + 2 + i, 'stone_light', warm(1.02, 0.3), tilt=0.5)
    ob = k.obj('wl_block_%d' % (v + 1), lichen=0.5, seed=seed, splash=0.6, ao=0.6, ao_dist=2.0)
    return reg(ob, 'circle r 3.5', 'one cut ashlar block')


timber = timber_heap
