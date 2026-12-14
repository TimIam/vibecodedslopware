# The Endgame is 3D, real look: Level 4's buildings: the four cottages, the inn (two looks), and their ruins.
# Sizes, footprints, door and chimney places are the toon twins' (blender/env_village.py, assets/README-village.md):
# the level module's smoke, roof fire and yard paths are laid out on them.

import math
import random
from mathutils import Vector

from env_util import TAU, lerp, clamp, smoothstep, fbm, n3
from env_village_kit import (Bld, Walls, TR, shade, mixhex, super_pt, window, plank_door, chimney, barrel_shape, shingles, ridge_tiles,
                             TIMBER, TIMBER_D, PLANK, STONE, FLOWERS)

THATCH = ['#d6b972', '#c2a25e']          # v & 1: this year's straw, older straw
DAUB = ['#e0d5b8', '#d3c29a']            # v > 1: limewash, ochre wash
DOOR = ['painted_teal', 'painted_red', 'painted_blue', None]
ROOFS = [('roof', '#b06849', '#8e5f48'), ('roof_grey', '#978f7e', '#7d735e')]

# chimney tops (x, y, z) per object, for the README and the level module's smoke
SMOKE = {}


# ------------------------------------------------------------------------------------------------ thatch

def thatch_roof(b, a, bb, cy, z_e, z_r, rh, tone, brow_x=None, N=32, thick=0.95, wall=(9.8, 5.8), seed=0, sag=0.4):
    """A hipped roof of combed straw in three coats, each lying over the one below with a ragged butt edge: the eave
    course (cut square and thick: the dark ends of the straw show; an eyebrow lifted over the door), the main coat,
    and a block-cut ridge pegged down under hazel liggers. Returns surf(t, i, off) -> a point on it (t 0 at the eave
    .. 1 at the ridge, i round the eave)."""
    rnd = random.Random(seed * 31 + 5)

    def brow(x, y, k):
        if brow_x is None or y > cy - bb * 0.35:
            return 0.0
        return 1.2 * k * math.exp(-((x - brow_x) / 2.6) ** 2)

    def pt(t, i, off=0.0, hx=None, hy=None, n=None, z=None, yc=cy, k=1.0, rag=0.0):
        hx = hx if hx is not None else lerp(a, rh + 0.35, t ** 0.97)
        hy = hy if hy is not None else lerp(bb, 0.2, t ** 0.95)
        n = n or lerp(7.0, 3.0, t ** 0.7)
        x, y = super_pt((i + 0.5) / N * TAU, hx, hy, n)
        y += yc * (1 - t)
        zz = z if z is not None else z_e + (z_r - z_e) * (1 - (1 - t) ** 1.16)
        zz -= sag * t * (1 - (x / a) ** 2)
        zz += 0.2 * n3((x * 0.3, y * 0.3, t * 2.0), seed) * (1 - t * 0.6) * (1 if z is None else 0.4)
        zz += brow(x, y, k * (1 - t) ** 2)
        d = math.hypot(x, y - yc * (1 - t)) or 1.0
        ux, uy = x / d, (y - yc * (1 - t)) / d
        if off:
            x += ux * off * 0.55
            y += uy * off * 0.55
            zz += off * 0.8
        if rag:
            x += ux * rag
            y += uy * rag
        return (x, y, zz)

    def ring(t, **kw):
        return [pt(t, i, **kw) for i in range(N)]

    jag = [(0.022 if i % 2 else -0.022) + (rnd.random() - 0.5) * 0.02 for i in range(N)]
    col = [0.9 + 0.16 * rnd.random() + 0.05 * math.sin(k * 1.9 + seed) for k in range(N)]
    old = mixhex(tone, '#8f8462', 0.45)                      # weathered straw, greyer
    cut = shade(mixhex(tone, '#6e5a36', 0.6), 0.74)          # the cut ends
    # the eave course
    under = ring(0, hx=wall[0], hy=wall[1], n=9.0, z=z_e - 0.25, yc=0.0)
    lip = [pt(0, i, hx=a - 0.16, hy=bb - 0.16, z=z_e - thick + (rnd.random() - 0.5) * 0.16, rag=(rnd.random() - 0.5) * 0.14) for i in range(N)]
    edge0 = [pt(0, i, rag=(rnd.random() - 0.5) * 0.1) for i in range(N)]
    rings = [under, lip, edge0] + [ring(t) for t in (0.1, 0.24, 0.4)]
    band = [shade(tone, 0.5), cut, shade(old, 0.86), shade(old, 0.95), old]
    b.loft(rings, 'thatch', None, smooth=True, seg_c=lambda i, k: shade(band[i], col[k] if i > 1 else 0.92 + 0.16 * ((k * 7) % 5) / 4), vary=0.6)
    # the main coat
    o1 = 0.3
    rings = [[pt(0.33 + jag[i], i, 0.02) for i in range(N)], [pt(0.33 + jag[i], i, o1) for i in range(N)], ring(0.48, off=o1), ring(0.62, off=o1),
             ring(0.76, off=o1)]
    band = [cut, shade(tone, 0.94), tone, shade(tone, 1.03)]
    b.loft(rings, 'thatch', None, smooth=True, seg_c=lambda i, k: shade(band[i], col[(k + 5) % N] if i else 1.0), vary=0.6)
    # the ridge coat, its lower edge cut in points
    o2 = 0.6
    rt = mixhex(tone, '#9a8558', 0.6)
    pts = [0.7 + (0.05 if i % 2 else -0.05) for i in range(N)]
    rings = [[pt(pts[i], i, o1 + 0.02) for i in range(N)], [pt(pts[i], i, o2) for i in range(N)], ring(0.88, off=o2), ring(1.0, off=o2 + 0.06)]
    b.loft(rings, 'thatch', None, cap_top='flat', smooth=True, seg_c=lambda i, k: shade((cut, rt, shade(rt, 1.05))[i], col[(k + 11) % N] if i else 1.0),
           vary=0.6)
    # liggers: split hazel rods pegged along the ridge coat, a zigzag of cross rods between them; one more along the eave
    hz = '#66513b'
    b.loft([ring(0.075 - 0.013, off=0.05), ring(0.075 + 0.013, off=0.07)], 'wood_dark', hz, smooth=False, vary=0.5)
    straight = [abs(pt(0.8, i)[0]) < rh + 1.4 for i in range(N)]
    for t in (0.79, 0.9):
        lo_, hi_ = ring(t - 0.013, off=o2 + 0.05), ring(t + 0.013, off=o2 + 0.07)
        for i in range(N):
            j = (i + 1) % N
            if straight[i] and straight[j] and abs(lo_[i][0] - lo_[j][0]) < 4:
                b.poly([lo_[i], lo_[j], hi_[j], hi_[i]], 'wood_dark', hz, vary=0.5)
    for i in range(N):
        if not (straight[i] and straight[(i + 1) % N]):
            continue
        p, q = (0.8, 0.89) if i % 2 == 0 else (0.89, 0.8)
        A, B_ = Vector(pt(p, i, o2 + 0.07)), Vector(pt(q, (i + 1) % N, o2 + 0.07))
        if (A - B_).length < 0.35 or (A - B_).length > 4:
            continue
        s = (B_ - A).normalized().cross(Vector((0, 0, 1)))
        if s.length < 1e-4:
            continue
        s = s.normalized() * 0.07
        b.quad_out([A - s, B_ - s, B_ + s, A + s], (0, 0, z_e), 'wood_dark', hz, 0.5)
    # the ridge roll: a fat sausage of straw along the top, bound with withies
    L = rh + 1.2
    xs = [-L, -L * 0.62, -L * 0.52, -0.06 * L, 0.06 * L, L * 0.52, L * 0.62, L]
    rr = []
    for x in xs:
        z = z_r - sag * (1 - (x / a) ** 2) + o2 * 0.8 + 0.05
        r = 0.95 * (0.7 if abs(x) == L else 1.0)
        rr.append([(x, math.cos((k + 0.5) / 8 * TAU) * r * 1.15, z + math.sin((k + 0.5) / 8 * TAU) * r * 0.9) for k in range(8)])
    light = shade(rt, 1.08)
    zt = z_r - sag * (1 - (L / a) ** 2) + o2 * 0.8
    b.loft(rr, 'thatch', None, band_c=[light, hz, light, hz, light, hz, light], smooth=True, cap_top=(L + 0.8, 0, zt - 0.45), cap_bot=(-L - 0.8, 0, zt - 0.45),
           vary=0.6)
    return pt


def moss_on(b, surf, spots):
    for t, i, r in spots:
        x, y, z = surf(t, i, 0.0)
        b.blob((x, y, z - 0.08), (r, r * 0.8, r * 0.38), 'moss', None, seg=(6, 2), half=True)


# ------------------------------------------------------------------------------------------------ cottage

def cottage(v):
    """Wattle and daub in an oak frame on a rubble plinth, under thatch. Variants as the 2D art keys them:
    thatch (v & 1), wash (v > 1), the door's side and paint, lit windows (v 1), the chimney's end, none on v 3."""
    name = 'cottage_%d' % (v + 1)
    b = Bld(name, seed=10 + v)
    tone = THATCH[v & 1]
    daub = DAUB[1 if v > 1 else 0]
    side = -1 if (v & 2) else 1
    lit = v == 1
    paint = DOOR[v]
    hw, hd = 9.5, 5.5
    zs, zt = 1.15, 7.9
    # plinth: a dark core, one course of fieldstones round it
    b.box((-9.8, -5.8, 0), (9.8, 5.8, zs), 'stone_dark', '#6f685c', skip='b')
    P = Walls(b, 9.8, 5.8)
    P.courses('S', -10.0, 10.0, 0.0, zs, 1, 2.1, d=0.24, seed=v + 1)
    for face in ('E', 'W'):
        P.courses(face, -6.0, 6.0, 0.0, zs, 1, 2.3, d=0.24, seed=v + 5 + (face == 'E'))
    P.courses('N', -10.0, 10.0, 0.0, zs, 1, 3.4, d=0.2, seed=v + 9, pillow=False)
    # daub panels
    b.box((-hw, -hd, zs), (hw, hd, zt), 'plaster', daub, skip='bt')
    W = Walls(b, hw, hd)
    D = 0.3                                               # how far the frame stands proud
    # corner posts (they show on both faces), sills and wall plates
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box((sx * 9.35 - 0.5, sy * 5.35 - 0.5, zs), (sx * 9.35 + 0.5, sy * 5.35 + 0.5, zt), 'wood_dark', TIMBER, skip='bt', vary=1.4)
    xd = side * 5.9
    xw = (0.2 * side, -side * 6.1)
    for face, h in (('S', hw), ('E', hd), ('W', hd)):
        W.box(face, -h + 0.5, h - 0.5, zs, zs + 0.62, D, 'wood_dark', TIMBER_D, vary=1.4)
        W.box(face, -h + 0.5, h - 0.5, zt - 0.62, zt, D, 'wood_dark', TIMBER, vary=1.4)
    # south: studs, a rail at sill height, braces up to the plate, the door, two windows
    for px in (-3.1 * side - 0.2, 3.2 * side):
        W.box('S', px - 0.36, px + 0.36, zs + 0.62, zt - 0.62, D, 'wood_dark', TIMBER, vary=1.4)
    lo, hi = min(xw) - 2.9, max(xw) + 2.9
    W.box('S', max(-8.85, lo), min(8.85, hi), 3.05, 3.55, D, 'wood_dark', TIMBER, vary=1.4)
    far = -side * 8.85
    W.timber('S', (far, 3.6), (far + side * 1.3, zt - 0.62), 0.55, D * 0.9, c=TIMBER_D)
    W.timber('S', (xd - side * 2.3, zs + 0.62), (xd - side * 3.0, 3.05), 0.5, D * 0.9, c=TIMBER_D)
    # (under the eyebrow the wall runs up into the thatch)
    W.rect('S', xd - 3.0, xd + 3.0, zt - 0.3, zt + 1.4, 'plaster', daub, 0.0)
    W.box('S', xd - 2.6, xd + 2.6, zt + 0.2, zt + 0.75, D, 'wood_dark', TIMBER)
    plank_door(W, xd, zs, 3.2, 5.5, paint=paint, tones=PLANK[1:])
    b.box((xd - 2.3, -6.85, 0), (xd + 2.3, -5.8, 0.6), 'stone', STONE[2], taper=(0.93, 0.9), skip='bn', vary=0.6)
    for i, x in enumerate(xw):
        window(W, 'S', x, 4.0, 2.3, 2.3, lit, shutters=paint or 'wood', flowers=v + i * 2, b=b)
    # gable ends: a rail, a middle stud, two braces, a small window at the far end from the chimney
    for face in ('E', 'W'):
        W.box(face, -5.0, 5.0, 3.05, 3.55, D, 'wood_dark', TIMBER, vary=1.4)
        W.timber(face, (-4.5, 3.6), (-2.0, zt - 0.62), 0.55, D * 0.9, c=TIMBER_D)
        W.timber(face, (4.5, 3.6), (2.0, zt - 0.62), 0.55, D * 0.9, c=TIMBER_D)
        W.box(face, -0.3, 0.3, zs + 0.62, 3.05, D, 'wood_dark', TIMBER, vary=1.4)
    window(W, 'E' if side < 0 else 'W', 0.0, 4.5, 1.5, 1.6, lit, frame=0.34, mullions=0)
    # north (never seen from the game's camera): the frame as flat timbers
    for u in (-3.2, 3.2):
        W.rect('N', u - 0.36, u + 0.36, zs, zt, 'wood_dark', TIMBER, 0.06)
    for z0, z1 in ((zs, zs + 0.62), (3.05, 3.55), (zt - 0.62, zt)):
        W.rect('N', -hw + 0.5, hw - 0.5, z0, z1, 'wood_dark', TIMBER, 0.08)
    # roof: little overhang to the south, so the wall, door and windows show from the game's camera
    surf = thatch_roof(b, 11.17, 7.0, 0.27, 8.0, 17.4, 4.7, tone, brow_x=xd, seed=20 + v)
    if v != 3:
        cx = -6.4 if (v & 1) else 6.4
        top = chimney(b, cx, 1.6, 14.6, 19.6, 2.9, seed=v + 1)
        SMOKE[name] = (cx, 1.6, round(top, 2))
    moss_on(b, surf, [(0.16, (10 + v * 5) % 32, 0.95), (0.27, (19 + v * 3) % 32, 0.75), (0.1, (25 + v * 7) % 32, 0.85), (0.2, (2 + v) % 32, 0.6)])
    return b.finish(ao=0.62, ao_dist=5.0)


def cottage_down(v):
    """What is left: two slabs of fallen thatch with the broken rafters showing between them, stumps of daub with
    their wattle sticking up, loose timbers, the door on its back, the chimney's stones. Nothing over 3 high."""
    name = 'cottage_%d__down' % (v + 1)
    b = Bld(name, seed=40 + v, ground=0.08)
    R = b.rnd
    tone = shade(THATCH[v & 1], 0.9)
    daub = DAUB[1 if v > 1 else 0]
    flip = -1 if (v & 2) else 1
    # the trodden floor, dust and crumbled daub
    b.poly([(10.4 * math.cos(k / 14 * TAU) * (1 + 0.06 * math.sin(k * 2.3 + v)),
             7.2 * math.sin(k / 14 * TAU) * (1 + 0.07 * math.cos(k * 1.7 + v)), 0.08) for k in range(14)], 'soil_dust', None)
    # wall stumps with wattle
    stubs = [(-7.6, -5.5, 4.2, 0), (0.6 * flip, -5.5, 3.4, 0), (7.4, -5.5, 3.6, 0), (-9.5, -1.5, 5.0, 90),
             (-9.5, 3.6, 2.6, 90), (9.5, 1.0, 5.6, 90), (-5.6, 5.5, 5.4, 0), (1.5, 5.5, 4.4, 0), (7.2, 5.5, 3.4, 0)]
    for i, (x, y, L, rz) in enumerate(stubs):
        h = 1.0 + 1.5 * R.random()
        zs = [(R.random() - 0.5) * 1.2 for _ in range(4)]
        M = TR(x, y, 0, rz + (R.random() - 0.5) * 8)
        b.box((-L / 2, -0.5, 0), (L / 2, 0.5, 0.55), 'stone', STONE[1 + i % 3], M, taper=(1.0, 0.9), vary=1.6)
        b.box((-L / 2 + 0.1, -0.4, 0.5), (L / 2 - 0.1, 0.4, h), 'plaster', shade(daub, 0.8 + 0.15 * R.random()), M, taper=(0.9, 0.8), zs=zs, vary=3.0,
              top_c=shade(mixhex(daub, '#8a6a48', 0.6), 0.8))
        for k in range(2):
            sx = (R.random() - 0.5) * (L - 1.2)
            b.beam(M @ Vector((sx, 0, h - 0.4)), M @ Vector((sx + (R.random() - 0.5) * 0.5, 0, min(3.0, h + 0.35 + R.random() * 0.4))), 0.14, 0.14,
                   'wood_dark', TIMBER_D, n=(1, 0, 0), vary=1.0)
    for sx, sy in ((-1, -1), (1, -1), (1, 1)):
        b.box((-0.5, -0.5, 0), (0.5, 0.5, 1.8 + R.random()), 'wood_dark', TIMBER,
              TR(sx * 9.4, sy * 5.4, 0, R.random() * 20, (R.random() - 0.5) * 16), zs=[0.4, -0.3, 0.2, -0.2], skip='b')
    # between the slabs: bare earth and the rafters that came down first
    for i in range(4):
        t = (i + 0.5) / 4
        x, y = lerp(-6.4, 6.2, t) * flip, lerp(3.8, -3.6, t)
        b.plank((x, y, 0.15 + 0.1 * (i % 2)), 4.6 + R.random() * 2.0, 0.42, 0.4, 'wood_dark', TIMBER, 118 * flip + (R.random() - 0.5) * 30,
                (R.random() - 0.5) * 8, split=0.5)

    def slab(cx, cy, hx, hy, rz, zmax, sd):
        nx, ny = 6, 4
        M = TR(cx, cy, 0, rz)
        rows = []
        for j in range(ny + 1):
            row = []
            for i in range(nx + 1):
                u, w = -1 + 2 * i / nx, -1 + 2 * j / ny
                e = max(abs(u), abs(w))
                rag = 1 + 0.11 * n3((u * 2.3, w * 2.3, sd), sd) + (0.07 * math.sin(i * 2.4 + j * 1.3 + sd) if e > 0.99 else 0)
                x = u * hx * rag
                y = w * hy * (1 + 0.12 * n3((u * 2, w * 2, sd + 5), sd))
                z = 0.16 if e > 0.99 else zmax * (0.62 + 0.55 * n3((u * 1.6, w * 1.6, sd + 9), sd) + 0.16 * math.sin(i * 2.1 + j)) * (1.0 if e < 0.6 else 0.8)
                row.append(b.v((x, y, max(0.16, z)), M))
            rows.append(row)
        for j in range(ny):
            for i in range(nx):
                rim = i in (0, nx - 1) or j in (0, ny - 1)
                b.f([rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]], 'thatch',
                    shade(mixhex(tone, '#8f8462', 0.5 * R.random()), (0.62 if rim else 0.84) + 0.2 * R.random()), True)
    slab(-3.6 * flip, -1.9, 5.6, 3.4, 28 * flip, 2.1, v + 1)
    slab(3.9 * flip, 2.0, 5.4, 3.3, 28 * flip, 1.8, v + 7)
    # loose timbers
    for i in range(5):
        L = 5 + 6 * R.random()
        a = R.random() * 180
        x, y = (R.random() - 0.5) * 15, (R.random() - 0.5) * 9
        b.plank((x, y, 0.5 + 1.3 * R.random()), L, 0.7, 0.62, 'wood_dark', (TIMBER, TIMBER_D)[i & 1], a, (R.random() - 0.5) * 22, split=0.6 * (i & 1))
    # the door, flat on its back
    M = TR(5.9 * (-1 if (v & 2) else 1), -6.7, 0.12, (R.random() - 0.5) * 50)
    for i in range(4):
        b.box((-1.6 + i * 0.8 + 0.03, -2.75, 0), (-0.8 + i * 0.8 - 0.03, 2.75, 0.26), DOOR[v] or 'wood', 0.84 + 0.16 * R.random() if DOOR[v] else PLANK[1 + i % 3], M,
              skip='b')
    for yy in (-1.6, 1.5):
        b.box((-1.5, yy - 0.15, 0.26), (1.5, yy + 0.15, 0.36), 'metal_dark', None, M, skip='b')
    # chimney stones
    if v != 3:
        cx = -6.8 if (v & 1) else 6.8
        for i in range(8):
            a = R.random() * TAU
            d = R.random() * 2.6
            b.rock((cx + math.cos(a) * d, 2.6 + math.sin(a) * d * 0.8, 0), (1.3 + R.random(), 1.1 + R.random(), 0.8 + R.random() * 1.2),
                   'stone', STONE[i % 4], R.random() * 90, n=4 + (i % 2))
    for i in range(5):
        b.rock(((R.random() - 0.5) * 20, (-1) ** i * (6.6 + R.random()), 0), (1.3, 1.0, 0.5 + R.random() * 0.5), 'plaster', daub,
               R.random() * 90, top=0.6, vary=3, n=5)
    return b.finish(ao=0.5, ao_dist=3.0)


# ------------------------------------------------------------------------------------------------ inn

def hip_roof(b, a, bb, cy, z_e, z_r, rh, role, tone, rows=8, w=1.75, seed=0, wall=(15.95, 8.95), alt=None):
    """A hipped roof in courses of tiles (or shingles): the south, east and west slopes tile by tile, the north one
    (never seen from the game's camera) in plain courses; half-round capping on the ridge and the hips; a fascia
    and a boarded soffit under the eave."""
    y0, y1 = cy - bb, cy + bb
    SW, SE, NE, NW = (-a, y0, z_e), (a, y0, z_e), (a, y1, z_e), (-a, y1, z_e)
    g = 0.25
    # (a plain dark roof just under the tiles, so no gap between them shows daylight)
    lo = 0.16
    under = [(-a + 0.2, y0 + 0.2, z_e - lo), (a - 0.2, y0 + 0.2, z_e - lo), (a - 0.2, y1 - 0.2, z_e - lo), (-a + 0.2, y1 - 0.2, z_e - lo)]
    b.loft([under, [(-rh, -g, z_r - lo), (rh, -g, z_r - lo), (rh, g, z_r - lo), (-rh, g, z_r - lo)]], role, shade(tone, 0.45), smooth=False, cap_top='flat', vary=0.3)
    shingles(b, (SW, SE, (rh, -g, z_r), (-rh, -g, z_r)), rows, w, role, tone, seed=seed, alt=alt)
    shingles(b, (SE, NE, (rh, g, z_r), (rh, -g, z_r)), rows, w, role, tone, seed=seed + 1, alt=alt)
    shingles(b, (NW, SW, (-rh, -g, z_r), (-rh, g, z_r)), rows, w, role, tone, seed=seed + 2, alt=alt)
    shingles(b, (NE, NW, (-rh, g, z_r), (rh, g, z_r)), rows, w, role, tone, seed=seed + 3, cheap=True)
    cap = shade(tone, 1.08)
    ridge_tiles(b, (-rh - 0.5, 0, z_r + 0.2), (rh + 0.5, 0, z_r + 0.2), 8, role, cap, seed=seed)
    for (ex, ey, n) in ((-a, y0, 7), (a, y0, 7), (a, y1, 4), (-a, y1, 4)):
        ridge_tiles(b, (ex, ey, z_e + 0.25), (math.copysign(rh, ex), 0, z_r + 0.2), n, role, cap, r=0.5, seed=seed + int(ex + ey))
    # fascia and soffit
    ring_w = [(-wall[0], -wall[1], z_e - 0.1), (wall[0], -wall[1], z_e - 0.1), (wall[0], wall[1], z_e - 0.1), (-wall[0], wall[1], z_e - 0.1)]
    ring_l = [(-a + 0.1, y0 + 0.1, z_e - 0.42), (a - 0.1, y0 + 0.1, z_e - 0.42), (a - 0.1, y1 - 0.1, z_e - 0.42), (-a + 0.1, y1 - 0.1, z_e - 0.42)]
    ring_e = [(-a + 0.1, y0 + 0.1, z_e + 0.12), (a - 0.1, y0 + 0.1, z_e + 0.12), (a - 0.1, y1 - 0.1, z_e + 0.12), (-a + 0.1, y1 - 0.1, z_e + 0.12)]
    b.loft([ring_w, ring_l, ring_e], 'wood_dark', None, smooth=False, band_c=[shade(TIMBER_D, 0.8), TIMBER], vary=0.6)


def inn(v, name=None):
    """A coaching inn: a rubble ground floor, a jettied half-timbered floor over it on the joist ends, a tall hipped
    roof (v 0 clay tiles, v 1 grey shingles), lit windows, the sign on its bracket right of the door."""
    name = name or 'inn_%d' % (v + 1)
    b = Bld(name, seed=60 + v)
    role, tone, alt = ROOFS[v]
    hw, hd = 15.5, 8.5
    z1, z2 = 7.3, 13.5
    side = -1 if v else 1
    # ground floor: a dark core, coursed rubble on it (in pillows where the camera looks, flat elsewhere)
    b.box((-hw, -hd, 0), (hw, hd, z1), 'stone_dark', '#6f685c', skip='bt')
    G = Walls(b, hw, hd)
    holes = [(-2.9, 2.9, 0.0, 6.9), (-12.4, -8.6, 2.9, 6.3), (8.6, 12.4, 2.9, 6.3)]
    _courses_holes(G, 'S', -16.0, 16.0, 0.0, z1, 6, 2.5, holes, seed=v + 1)
    for face in ('E', 'W'):
        _courses_holes(G, face, -9.0, 9.0, 0.0, z1, 6, 2.6, [(1.0, 4.0, 3.0, 6.2)], seed=v + 3 + (face == 'E'), pillow=False)
    G.courses('N', -16.0, 16.0, 0.0, z1, 3, 5.0, d=0.12, seed=v + 7, pillow=False)
    # quoins: big dressed stones up the two south corners
    for sx in (-1, 1):
        for k in range(5):
            L = 1.9 if k % 2 else 1.3
            b.box((sx * 16.05 - (L if sx > 0 else 0), -9.05, k * 1.45 + 0.03), (sx * 16.05 + (0 if sx > 0 else L), -8.4, (k + 1) * 1.45 - 0.03), 'stone',
                  STONE[2 + k % 2], skip='bn', vary=0.8)
    plank_door(G, 0.0, 0.7, 4.6, 5.5, tones=PLANK[:3], leaves=2, depth=0.5)
    b.box((-3.5, -10.0, 0), (3.5, -8.6, 0.7), 'stone', STONE[2], taper=(0.95, 0.9), skip='bn', vary=0.6)
    for x in (-10.5, 10.5):
        window(G, 'S', x, 3.3, 2.9, 2.6, True, shutters='painted_green', flowers=int(x) % 5, b=b, depth=0.5, mullions=2)
    for face in ('E', 'W'):
        window(G, face, 2.5, 3.4, 2.4, 2.4, True, depth=0.4)
    # the jetty: joist ends on the south wall, the bressumer beam round the building
    for i in range(15):
        x = -14.7 + i * 2.1
        G.box('S', x - 0.26, x + 0.26, z1 - 0.62, z1 - 0.05, 0.85, 'wood_dark', TIMBER_D, vary=1.4)
    b.box((-hw - 0.75, -hd - 0.75, z1 - 0.08), (hw + 0.75, hd + 0.75, z1 + 0.72), 'wood_dark', TIMBER, skip='', vary=0.8)
    # upper floor: plaster in an oak frame
    uw, ud = hw + 0.45, hd + 0.45
    za = z1 + 0.72
    b.box((-uw, -ud, za), (uw, ud, z2), 'plaster', DAUB[0], skip='bt')
    U_ = Walls(b, uw, ud)
    D = 0.3
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box((sx * (uw - 0.15) - 0.5, sy * (ud - 0.15) - 0.5, za), (sx * (uw - 0.15) + 0.5, sy * (ud - 0.15) + 0.5, z2), 'wood_dark', TIMBER,
                  skip='bt', vary=1.4)
    for face, h in (('S', uw), ('E', ud), ('W', ud)):
        U_.box(face, -h + 0.35, h - 0.35, z2 - 0.6, z2, D, 'wood_dark', TIMBER, vary=1.4)
        U_.box(face, -h + 0.35, h - 0.35, 9.0, 9.42, D, 'wood_dark', TIMBER_D, vary=1.4)
    for x in (-8.5, -2.6, 2.6, 8.5):
        U_.box('S', x - 0.34, x + 0.34, za, z2 - 0.6, D, 'wood_dark', TIMBER, vary=1.4)
    # (a saltire in the middle bay, struts in the bays under the rail)
    U_.timber('S', (-2.2, 9.5), (2.2, z2 - 0.65), 0.46, D * 0.85, c=TIMBER_D)
    U_.timber('S', (2.2, 9.5), (-2.2, z2 - 0.65), 0.46, D * 0.95, c=TIMBER_D)
    for x in (-14.2, -5.55, 5.55, 14.2):
        U_.box('S', x - 0.22, x + 0.22, za, 9.0, D * 0.9, 'wood_dark', TIMBER_D, vary=1.4)
    for x in (-11.5, -5.5, 5.5, 11.5):
        window(U_, 'S', x, 9.82, 2.7, 2.5, True, shutters='painted_green', frame=0.36)
    for face in ('E', 'W'):
        window(U_, face, 0.0, 9.82, 2.6, 2.5, True, frame=0.36)
        U_.timber(face, (-7.6, 9.5), (-4.4, z2 - 0.65), 0.5, D * 0.9, c=TIMBER_D)
        U_.timber(face, (7.6, 9.5), (4.4, z2 - 0.65), 0.5, D * 0.9, c=TIMBER_D)
        for u in (-3.2, 3.2):
            U_.box(face, u - 0.3, u + 0.3, za, z2 - 0.6, D, 'wood_dark', TIMBER, vary=1.4)
    for u in (-9.0, -3.0, 3.0, 9.0):
        U_.rect('N', u - 0.34, u + 0.34, za, z2, 'wood_dark', TIMBER, 0.06)
    U_.rect('N', -uw, uw, z2 - 0.6, z2, 'wood_dark', TIMBER, 0.08)
    # the hanging sign, right of the door: an arm out of the bressumer on a strut, a board in an iron-bound frame
    sx = 5.0
    y0 = -hd - 0.75
    b.beam((sx, y0 + 0.3, 7.0), (sx, y0 - 2.2, 7.0), 0.42, 0.42, 'wood_dark', TIMBER_D, n=(0, 0, 1))
    b.beam((sx, y0 + 0.2, 5.4), (sx, y0 - 1.5, 6.85), 0.3, 0.3, 'wood_dark', TIMBER_D, n=(1, 0, 0))
    ys = y0 - 1.6
    b.box((sx - 1.75, ys - 0.14, 3.95), (sx + 1.75, ys + 0.14, 6.45), 'wood_dark', '#4a392b', skip='')
    b.poly([(sx - 1.45, ys - 0.17, 4.25), (sx + 1.45, ys - 0.17, 4.25), (sx + 1.45, ys - 0.17, 6.15), (sx - 1.45, ys - 0.17, 6.15)], 'painted_sign', None)
    # (a tankard on it)
    b.poly([(sx - 0.55, ys - 0.2, 4.6), (sx + 0.4, ys - 0.2, 4.6), (sx + 0.48, ys - 0.2, 5.8), (sx - 0.63, ys - 0.2, 5.8)], 'brass', None)
    b.poly([(sx + 0.45, ys - 0.2, 4.85), (sx + 0.95, ys - 0.2, 4.95), (sx + 0.95, ys - 0.2, 5.5), (sx + 0.47, ys - 0.2, 5.6)], 'brass', 0.8)
    for dx in (-1.25, 1.25):
        b.box((sx + dx - 0.07, ys - 0.07, 6.45), (sx + dx + 0.07, ys + 0.07, 6.8), 'metal_dark', None, skip='bt')
    hip_roof(b, 17.1, 10.0, 0.35, z2, 25.2, 7.5, role, tone, seed=70 + v, alt=alt)
    cx = -11.0 if v else 11.0
    top = chimney(b, cx, 2.6, 19.4, 28.0, 3.7, pots=2, seed=30 + v)
    SMOKE[name] = (cx, 2.6, round(top, 2))
    return b.finish(ao=0.62, ao_dist=6.0)


def _courses_holes(W, face, u0, u1, z0, z1, rows, L, holes, seed=0, pillow=True, d=0.22):
    """Walls.courses round door and window openings: holes = [(u0, u1, z0, z1)]."""
    rnd = random.Random(seed * 131 + 7)
    h = (z1 - z0) / rows
    for r in range(rows):
        za, zb = z0 + r * h, z0 + (r + 1) * h
        zc = (za + zb) / 2
        blocked = sorted((a, c) for a, c, p, q in holes if p < zc < q)
        u = u0
        first = True
        while u < u1 - 0.01:
            skip = next(((a, c) for a, c in blocked if a - 0.01 <= u < c), None)
            if skip:
                u = skip[1]
                continue
            w = L * (0.65 + 0.7 * rnd.random())
            if first and r % 2:
                w *= 0.55
            first = False
            lim = min([a for a, c in blocked if a > u] + [u1])
            if u + w > lim - L * 0.35:
                w = lim - u
            c = STONE[int(rnd.random() * 5.999)]
            g = 0.05
            dd = d * (0.75 + 0.5 * rnd.random())
            if pillow:
                W.prism(face, [(u + g, za + g), (u + w - g, za + g), (u + w - g, zb - g), (u + g, zb - g)], dd, 'stone', shade(c, 0.74), 0.0, vary=1.5,
                        front_c=c, inset=0.15)
            else:
                W.rect(face, u + g, u + w - g, za + g, zb - g, 'stone', c, dd * 0.5, vary=1.5)
            u += w


def inn_down(iv):
    """The inn fallen open: its plan, 32 x 18, in stumps of rubble wall, with what stood in it. iv & 1 mirrors the
    plan east-west, iv >> 1 moves the clutter (as the 2D interior does)."""
    b = Bld('inn_%d__down' % (iv + 1), seed=80 + iv, mirror=bool(iv & 1), ground=0.06)
    R = b.rnd
    alt = iv >> 1
    # floorboards on a dark bed, a couple gone
    b.poly([(-15.6, -8.7, 0.05), (15.6, -8.7, 0.05), (15.6, 8.7, 0.05), (-15.6, 8.7, 0.05)], 'soil', '#4e3c28')
    tones = ['#86694a', '#775c40', '#8f7250', '#7e6246']
    for i in range(12):
        y0, y1 = -8.6 + i * 1.433 + 0.04, -8.6 + (i + 1) * 1.433 - 0.04
        cut = -15.4 + (i * 7.3 + alt * 5) % 9 + 8
        for x0, x1 in ((-15.4, cut - 0.05), (cut + 0.05, 15.4)):
            if (i + alt) % 7 == 3 and x0 > -15:
                continue
            b.poly([(x0, y0, 0.13), (x1, y0, 0.13), (x1, y1, 0.13), (x0, y1, 0.13)], 'wood', tones[(i * 3 + int(x0)) % 4], vary=0.8)
    # rubble wall stumps, a doorway gap in the south wall
    stubs = [(-10.5, -8.9, 9.0, 0, 2.6), (9.6, -8.9, 10.8, 0, 2.2), (-15.9, -3.0, 9.5, 90, 2.0),
             (-15.9, 5.6, 5.5, 90, 3.2), (15.9, -4.4, 7.6, 90, 2.9), (15.9, 4.2, 8.0, 90, 1.8),
             (-10.6, 8.9, 9.6, 0, 3.4), (0.0, 8.9, 9.0, 0, 2.3), (10.4, 8.9, 10.0, 0, 3.0)]
    for i, (x, y, L, rz, h) in enumerate(stubs):
        h *= 0.82
        M = TR(x, y, 0, rz)
        rows = max(1, int(round(h / 1.15)))
        for r in range(rows):
            n = max(2, int(round(L / 2.3)))
            off = 0.5 if r % 2 else 0.0
            for k in range(n + (1 if off else 0)):
                x0 = -L / 2 + (k - off) * L / n
                x1 = x0 + L / n
                x0, x1 = max(x0, -L / 2), min(x1, L / 2)
                if x1 - x0 < 0.3 or (r == rows - 1 and r > 0 and R.random() < 0.4):
                    continue
                hh = h / rows * (1.0 if r < rows - 1 else 0.7 + 0.5 * R.random())
                b.rock(((x0 + x1) / 2, (R.random() - 0.5) * 0.12, r * h / rows), (x1 - x0 - 0.06, 1.5, hh), 'stone', STONE[int(R.random() * 5.99)], 0,
                       top=0.86, M=M)
    # timber partitions: bedrooms at the back (north), split in two
    b.box((-15.0, 1.5, 0.1), (-2.2, 2.1, 1.3), 'wood_dark', TIMBER, zs=[0, 0.5, 0.5, 0], vary=1.4)
    b.box((2.0, 1.5, 0.1), (15.0, 2.1, 1.1), 'wood_dark', TIMBER, zs=[0.4, 0, 0, 0.4], vary=1.4)
    b.box((-0.3, 2.1, 0.1), (0.3, 8.1, 1.2), 'wood_dark', TIMBER_D, zs=[0, 0, 0.6, 0.6], vary=1.4)
    for px in (-12.0, -6.0, 6.5, 12.5):
        b.box((px - 0.3, 1.45, 0.1), (px + 0.3, 2.15, 2.2 + 0.6 * R.random()), 'wood_dark', TIMBER_D, zs=[0.3, -0.2, 0.1, -0.3], vary=1.4)
    # beds: a boarded frame, a straw mattress, a blanket thrown back, a pillow
    for i, (bx, blanket) in enumerate(((-9.0 + alt * 2.0, 'cloth_red'), (8.0 - alt * 1.5, ('cloth_blue', 'cloth_green')[alt]))):
        M = TR(bx, 5.2, 0.1, (R.random() - 0.5) * 14)
        b.box((-2.3, -3.3, 0), (2.3, 3.3, 0.75), 'wood', PLANK[1], M, vary=1.2)
        b.box((-2.3, 3.1, 0), (2.3, 3.4, 1.9), 'wood', PLANK[0], M, vary=1.2)
        b.box((-2.1, -3.1, 0.75), (2.1, 3.0, 1.1), 'cloth', None, M, skip='b', taper=(0.96, 0.98))
        b.box((-2.25, -3.2, 0.95), (2.25, 0.9, 1.28), blanket, None, M, skip='b', taper=(0.95, 0.97), zs=[0, 0.05, 0.12, 0.02])
        b.box((-2.25, 0.5, 1.2), (2.25, 1.2, 1.42), blanket, 0.8, M, skip='b', taper=(0.96, 0.8))
        b.blob((0, 2.2, 1.3), (1.4, 0.65, 0.32), 'cloth', '#e4dcc4', seg=(6, 3), M=M)
    # hearth in the west wall: a hood of stone, ash and embers
    for (lo, hi) in (((-15.3, -5.4, 0), (-12.6, -4.3, 3.2)), ((-15.3, -1.7, 0), (-12.6, -0.6, 3.0)), ((-15.3, -4.3, 0), (-14.3, -1.7, 3.3))):
        b.box(lo, hi, 'stone', STONE[0], taper=(0.95, 0.95), vary=1.6, skip='b')
    b.poly([(-14.3, -4.3, 0.16), (-10.9, -4.5, 0.16), (-10.7, -1.5, 0.16), (-14.3, -1.7, 0.16)], 'stone_dark', '#5a5248')
    b.blob((-12.8, -3.0, 0.16), (1.1, 0.9, 0.32), 'stone_dark', '#4a4540', seg=(6, 2), half=True)
    for ex, ey in ((-12.9, -3.2), (-12.5, -2.7), (-13.1, -2.6)):
        b.pyramid((ex, ey, 0.34), 0.3, 0.34, 'ember', None, 4)
    # the bar: an L on the east side, mugs on it, two barrels behind, one rolled out
    b.box((8.2, -6.4, 0.1), (9.8, 0.2, 1.75), 'wood', PLANK[0], vary=1.2, skip='bt')
    b.box((9.8, -1.4, 0.1), (14.6, 0.2, 1.75), 'wood', PLANK[0], skip='bwt', vary=1.2)
    b.box((8.0, -6.6, 1.75), (10.0, 0.4, 1.98), 'wood', PLANK[3], skip='b', vary=0.6)
    b.box((10.0, -1.6, 1.75), (14.8, 0.4, 1.98), 'wood', PLANK[2], skip='b', vary=0.6)
    for mx, my in ((9.0, -4.4 + alt), (12.4 - alt, -0.6)):
        b.lathe([(0.3, 1.98), (0.34, 2.6)], 6, 'metal', '#a8a69c', TR(mx, my), cap_top=(0, 0, 2.5), smooth=True)
    for bx, by in ((12.2, -5.6), (13.9, -3.4)):
        barrel_shape(b, TR(bx, by, 0.1), segs=8, r=1.25, h=2.7)
    barrel_shape(b, TR(3.6 - alt * 5.5, -5.6 + alt * 1.2, 1.2, 30 + alt * 50, 90), segs=8, r=1.2, h=2.6)
    # a table and a stool, another table on its side
    tx = -4.6 + alt * 2.2
    b.box((tx - 2.1, -5.7, 1.35), (tx + 2.1, -2.7, 1.6), 'wood', PLANK[3], skip='', vary=1.0)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box((tx + sx * 1.7 - 0.18, -4.2 + sy * 1.2 - 0.18, 0.1), (tx + sx * 1.7 + 0.18, -4.2 + sy * 1.2 + 0.18, 1.35), 'wood', PLANK[1], skip='bt')
    b.lathe([(0.6, 0.85), (0.62, 1.0)], 7, 'wood', PLANK[2], TR(tx - 3.1, -4.4), cap_top='fan', smooth=False)
    for k in range(3):
        a = k / 3 * TAU + 0.4
        b.beam((tx - 3.1 + 0.4 * math.cos(a), -4.4 + 0.4 * math.sin(a), 0.9), (tx - 3.1 + 0.62 * math.cos(a), -4.4 + 0.62 * math.sin(a), 0.1), 0.14, 0.14,
               'wood', PLANK[0], n=(math.cos(a), math.sin(a), 0), ends=False)
    M = TR(2.6 - alt * 6.0, -1.2 - alt * 0.6, 0.1, 25 + alt * 40, 18)
    b.box((-1.9, -0.13, 0), (1.9, 0.13, 2.6), 'wood', PLANK[3], M, skip='')
    for sx in (-1, 1):
        b.box((sx * 1.5 - 0.15, 0.13, 0.3), (sx * 1.5 + 0.15, 1.4, 0.6), 'wood', PLANK[1], M, skip='')
    # loose stones and the fallen roof timbers
    for i in range(5):
        b.rock(((R.random() - 0.5) * 22, -6.9 + R.random() * 3 if i < 3 else 6.0 + R.random(), 0.1), (1.2 + R.random() * 0.6, 1.1, 0.7 + R.random() * 0.4), 'stone',
               STONE[i % 4], R.random() * 90, n=5)
    b.plank((-5.0 + alt * 3, 4.0 - alt * 2, 1.3), 13.0, 0.85, 0.75, 'wood_dark', TIMBER, 18 - alt * 40, 4, split=0.8)
    b.plank((5.5 - alt * 2, -3.2 + alt * 6.5, 1.5), 10.0, 0.85, 0.75, 'wood_dark', TIMBER_D, -32 + alt * 22, -5, split=0.7)
    b.plank((-9.0 + alt * 4, -6.2, 0.3), 6.0, 0.6, 0.5, 'wood_dark', TIMBER, 8 + alt * 20, 2)
    # a few roof tiles that did not burn
    role, tone, _ = ROOFS[iv & 1]
    for i in range(7):
        b.box((-0.55, -0.4, 0), (0.55, 0.4, 0.12), role, shade(tone, 0.8 + 0.25 * R.random()), TR((R.random() - 0.5) * 26, (R.random() - 0.5) * 14, 0.16 + 0.1 * R.random(),
              R.random() * 180, (R.random() - 0.5) * 20), skip='b')
    return b.finish(ao=0.5, ao_dist=3.0)
