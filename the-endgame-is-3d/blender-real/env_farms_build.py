# The Endgame is 3D, real look, Level 3 (the Farms): the buildings: the timber barn (three variants) and the round
# daub farmhouse (two), each standing and knocked flat. Sizes and the things the level module relies on (footprints,
# door to the south, the smoke hole at 18.9, wrecks no taller than 3) are the toon twin's (blender/env_farms.py);
# env_farms.py fits each object to its twin's box afterwards.

import math
import random
from mathutils import Vector, Matrix

from env_util import TAU, lerp, clamp, smoothstep, fbm
from env_farms_kit import (K, X, Y, Z, mul3, mix3, rz, Hip, roof_underlay, shingles, ridge_cap, hip_caps, thatch_coat, thatch_ridge,
                           cone_thatch, ligger_ring, planks, stone_course, door_leaf, opening, finish_solid)
from env_farms_crops import HAY_LOW, HAY_MID, HAY_TOP

BARN_W, BARN_D = 34.0, 18.0
WALL_H = 11.0
RIDGE_H = 23.0
FOOT = 1.35
HUT_R = 7.3

SHINGLE = ((1.0, 0.98, 0.95), (0.86, 0.87, 0.88), (0.96, 0.92, 0.86), (0.9, 0.91, 0.93))
THATCH = ((0.74, 0.69, 0.56), (0.88, 0.84, 0.7), (1.0, 0.96, 0.84))


def hay_heap(k, rnd, c, r, h, squash=(1.0, 0.6), segs=7, dark=1.0):
    k.lathe([(r, 0.0), (r * 0.72, h * 0.55), (r * 0.3, h * 0.92), (0, h)], segs, 'hay',
            lambda i, j: mul3(mix3(HAY_LOW, HAY_TOP, i / 3), dark * (0.92 + 0.08 * (j % 2))), center=c, squash=squash, phase=rnd.uniform(0, 3),
            rfn=lambda i, j, a: 1 + rnd.uniform(-0.1, 0.1))
    for i in range(5):
        a = rnd.uniform(0, TAU)
        o = Vector(c) + Vector((math.cos(a) * r * squash[0] * 0.8, math.sin(a) * r * squash[1] * 0.8, h * 0.25))
        k.spike(o, o + Vector((math.cos(a) * 0.8, math.sin(a) * 0.6, rnd.uniform(-0.2, 0.3))), 0.13, 'hay', mul3(HAY_MID, dark), mul3(HAY_TOP, dark))


def gable_roof(k, rnd, xh, ze, zr, yf, yb_fn, courses, tab, role, tints, lift=0.26, ragged=0.1):
    """A small roof with its ridge running north-south (the loft's): stepped courses on both slopes from the front
    edge yf back to where they meet the main roof, yb_fn(x, z)."""
    for sgn in (-1, 1):
        nrm = Vector((sgn * (zr - ze), 0, xh)).normalized()
        dn = Vector((sgn * xh, 0, -(zr - ze))).normalized()
        for c in range(courses):
            f0, f1 = c / courses, min(1.0, (c + 1.25) / courses)
            xa, xb = sgn * lerp(xh, 0, f0), sgn * lerp(xh, 0, f1)
            za, zb = lerp(ze, zr, f0), lerp(ze, zr, f1)
            y1 = yb_fn(abs(xa), za) + 0.5
            L = y1 - yf
            n = max(1, int(round(L / tab)))
            cuts = [yf] + [yf + (i + rnd.uniform(-0.2, 0.2) + (0.4 if c % 2 else 0)) / n * L for i in range(1, n)] + [y1]
            cuts = sorted(q for q in cuts if yf <= q <= y1)
            for ya, yb in zip(cuts, cuts[1:]):
                if yb - ya < 0.05:
                    continue
                lf = lift * rnd.uniform(0.7, 1.2)
                sh = dn * rnd.uniform(-ragged, ragged)
                tn = mul3(tints[c % len(tints)], rnd.uniform(0.8, 1.0))
                a = Vector((xa, ya + 0.02, za)) + sh + nrm * lf
                b = Vector((xa, yb - 0.02, za)) + sh + nrm * lf
                c2 = Vector((xb, yb - 0.02, zb)) + nrm * 0.03
                d2 = Vector((xb, ya + 0.02, zb)) + nrm * 0.03
                k.face([a, b, c2, d2], role, [tn, tn, mul3(tn, 0.86), mul3(tn, 0.86)], want=nrm)
                k.face([a - nrm * (lf + 0.05), b - nrm * (lf + 0.05), b, a], role, mul3(tn, 0.5), want=dn)
            # the cut ends over the front
            k.face([Vector((xa, yf, za)) - nrm * 0.1, Vector((xa, yf, za)) + nrm * lift, Vector((xb, yf, zb)) + nrm * 0.05, Vector((xb, yf, zb)) - nrm * 0.1],
                   role, mul3(tints[0], 0.55), want=(0, -1, 0))


def lucam(k, rnd, hip, wy, role, tints, thatch, yf):
    """The loft over the door: a boarded gable standing out over the doorway (so sacks and hay can be hoisted clear
    of the wall), a hatch with hay in it, a hoist beam with a rope and hook, its own little roof."""
    dw, z0, ze, zr = 3.4, WALL_H - 0.65, 15.4, 18.5

    def top(u):
        return lerp(zr - 0.4, ze - 0.1, abs(u - dw) / dw)
    hw, hh, hz = 1.6, 1.9, z0 + 0.75 + 1.9
    planks(k, rnd, (-dw, yf), (dw, yf), z0, ze, (0, -1), width=0.8, gaps=[(dw - hw, dw + hw, hz - hh, hz + hh)], top_fn=top, proud=0.07)
    opening(k, (0, yf, hz), X, Z, hw * 2, hh * 2, 0.6, ft=0.36)
    # the floor beam and the brackets under it
    k.beam((-dw - 0.2, yf + 0.1, z0 + 0.05), (dw + 0.2, yf + 0.1, z0 + 0.05), 0.6, 0.55, 'wood_dark', {'+z': 0.95, '*': 0.82})
    for sx in (-1, 1):
        k.beam((sx * (dw - 0.4), -wy - 0.3, z0 - 2.3), (sx * (dw - 0.4), yf + 0.1, z0 - 0.2), 0.38, 0.4, 'wood_dark', 0.8)
        # cheeks: weatherboards back to the roof
        for i in range(4):
            za, zb = lerp(z0, ze, i / 4), lerp(z0, ze, (i + 1) / 4) + 0.12
            ya, yb = hip.south_at(dw, za)[1] + 0.4, hip.south_at(dw, zb)[1] + 0.4
            tn = rnd.uniform(0.74, 0.95)
            o = sx * (dw + (0.07 if i % 2 else 0.0))
            k.face([(o, yf, za), (o, max(ya, yf + 0.1), za), (o, max(yb, yf + 0.1), zb), (o, yf, zb)], 'wood', [mul3(tn, 0.85), mul3(tn, 0.85), tn, tn], want=(sx, 0, 0))
    k.face([(-dw, yf, z0), (dw, yf, z0), (dw, -wy, z0), (-dw, -wy, z0)], 'wood_dark', 0.5, want=(0, 0, -1))
    # hay in the hatch, a leaf of the hatch standing open
    hay_heap(k, rnd, (0.2, yf + 0.1, hz - hh), 1.45, 1.5, squash=(1.0, 0.5), segs=6)
    door_leaf(k, rnd, (-hw - 0.1, yf - 0.2), hw * 1.05, hh * 2 - 0.1, math.radians(158), 1, hz - hh + 0.05, boards=3, both=True, th=0.18)
    # the roof and its bargeboards
    xh = dw + 0.95
    gable_roof(k, rnd, xh, ze - 0.55, zr, yf - 0.85, lambda x, z: hip.south_at(x, z)[1], 3 if thatch else 4, 5.0 if thatch else 1.5, role, tints,
               lift=0.5 if thatch else 0.26, ragged=0.22 if thatch else 0.1)
    for sx in (-1, 1):
        k.beam((sx * (xh + 0.05), yf - 0.9, ze - 0.75), (0, yf - 0.9, zr + 0.02), 0.22, 0.5, 'wood_dark', 0.82)
    k.beam((0, yf - 0.95, zr + 0.2), (0, hip.south_at(0, zr)[1] + 0.3, zr + 0.2), 0.5, 0.3, 'wood_dark', {'+z': 0.9, '*': 0.75})
    # the hoist
    k.beam((0, yf + 0.8, zr - 1.15), (0, yf - 1.05, zr - 1.05), 0.42, 0.44, 'wood_dark', 0.85)
    hook = Vector((0, yf - 0.75, zr - 1.3))
    k.rod(hook, hook - Z * 3.4, 0.07, sides=3, role='rope', tint=0.9, cap1=False, smooth=False)
    k.rod(hook - Z * 3.4, hook - Z * 4.0 + Y * 0.12, 0.09, 0.05, sides=4, role='metal_dark', tint=0.9)
    k.lathe([(0.0, -0.16), (0.3, -0.12), (0.3, 0.12), (0.0, 0.16)], 6, 'metal_dark', 0.85, center=hook + Z * 0.05, squash=(0.5, 1.0))
    return dw, zr


def vane(k, rnd, x, z):
    """The weathervane: an iron staff, the four winds, an arrow and a cock cut from plate."""
    I = 'metal_dark'
    k.rod((x, 0, z - 0.3), (x, 0, z + 3.3), 0.1, 0.06, sides=4, role=I, tint=0.9)
    k.rod((x - 1.25, 0, z + 1.35), (x + 1.25, 0, z + 1.35), 0.05, sides=3, role=I, tint=0.85, cap0=True, smooth=False)
    k.rod((x, -1.25, z + 1.35), (x, 1.25, z + 1.35), 0.05, sides=3, role=I, tint=0.85, cap0=True, smooth=False)
    k.lathe([(0, -0.2), (0.2, 0), (0, 0.2)], 5, I, 0.9, center=(x, 0, z + 1.35))
    k.rod((x - 1.6, 0, z + 2.1), (x + 1.7, 0, z + 2.1), 0.05, sides=3, role=I, tint=0.85, cap0=True, smooth=False)
    arrow = [(x + 1.3, z + 1.82), (x + 2.05, z + 2.1), (x + 1.3, z + 2.38)]
    tail = [(x - 1.95, z + 1.75), (x - 1.25, z + 2.1), (x - 1.95, z + 2.45), (x - 1.7, z + 2.1)]
    cock = [(x - 0.55, z + 2.15), (x + 0.5, z + 2.15), (x + 0.62, z + 2.62), (x + 0.95, z + 2.95), (x + 0.62, z + 3.3), (x + 0.3, z + 2.95),
            (x - 0.2, z + 2.7), (x - 0.7, z + 3.25), (x - 1.0, z + 2.85), (x - 0.75, z + 2.5)]
    for poly in (arrow, tail, cock):
        for sgn in (-1, 1):
            k.face([(px, sgn * 0.035, pz) for px, pz in poly], I, 0.8, want=(0, sgn, 0))


def barrel(k, rnd, c, r=0.95, h=2.3, water=True):
    """A rain butt: oak staves in iron hoops, standing water in it."""
    def tf(i, j):
        return (0.5 if i in (1, 3) else 0.85) * (0.9 if j % 2 else 1.0)
    k.lathe([(r * 0.86, 0.0), (r * 0.98, h * 0.2), (r * 1.06, h * 0.5), (r * 0.99, h * 0.8), (r * 0.88, h)], 10, 'wood', tf, center=c, smooth=True)
    if water:
        k.lathe([(0, h * 0.9), (r * 0.86, h * 0.9)], 10, 'water', 0.9, center=c, smooth=False)


def ladder(k, rnd, foot, top, w=1.3, rungs=8):
    foot, top = Vector(foot), Vector(top)
    for s in (-1, 1):
        k.beam(foot + X * s * w / 2, top + X * s * w / 2, 0.2, 0.28, 'wood', rnd.uniform(0.75, 0.9), up=(1, 0, 0))
    for i in range(rungs):
        p = foot.lerp(top, (i + 0.7) / (rungs + 0.4))
        k.rod(p - X * (w / 2 + 0.08), p + X * (w / 2 + 0.08), 0.085, sides=4, role='wood', tint=rnd.uniform(0.8, 0.95), cap0=True, smooth=False)


def wheel(k, rnd, c, r, lean=0.3, yaw=0.0):
    """A cart wheel leaning against a wall."""
    R = Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(-lean, 3, 'X')
    c = Vector(c)
    n = 12
    rings = []
    for (rr, dy) in ((r, -0.12), (r, 0.12), (r * 0.86, 0.12), (r * 0.86, -0.12)):
        rings.append([c + R @ Vector((math.cos(i / n * TAU) * rr, dy, math.sin(i / n * TAU) * rr)) for i in range(n)])
    rings.append(rings[0])
    k.grid(rings, 'wood_dark', lambda i, j: 0.72 + 0.14 * (j % 2), smooth=False, close=True)
    for i in range(8):
        a = i / 8 * TAU
        k.rod(c, c + R @ Vector((math.cos(a) * r * 0.88, 0, math.sin(a) * r * 0.88)), 0.08, sides=3, role='wood', tint=0.85, cap1=False, smooth=False)
    k.rod(c + R @ Vector((0, -0.3, 0)), c + R @ Vector((0, 0.3, 0)), 0.26, sides=6, role='wood_dark', tint=0.7, cap0=True)


def sack(k, rnd, c, s=1.0, a=0.0):
    k.lathe([(0.62 * s, 0.0), (0.8 * s, 0.5 * s), (0.7 * s, 1.15 * s), (0.3 * s, 1.5 * s), (0.42 * s, 1.72 * s)], 7, 'cloth_trim',
            lambda i, j: (0.7, 0.88, 0.95, 0.8, 0.9)[i] * (0.94 if j % 2 else 1.0), center=c, squash=(1.0, 0.8), phase=a, cap_top=True,
            rfn=lambda i, j, ang: 1 + rnd.uniform(-0.06, 0.06))


def barn(M, name, variant):
    """The barn: 34 x 18, boarded walls 11 tall in an oak frame on a fieldstone footing, a sagging hipped roof to 23
    with a loft standing out over the big double door (south, -Y). 1: split-shingle roof, doors shut and barred;
    2: shingles, doors standing open on a dark threshing floor with hay; 3: thatch with a block ridge, doors shut."""
    rnd = random.Random(100 + variant)
    thatch = variant == 3
    k = K(M)
    hx, hy = BARN_W / 2, BARN_D / 2
    wx, wy = hx - 0.5, hy - 0.5
    dw, dh = 11.0, 9.3
    TOP = WALL_H + 0.9
    PR = 0.22
    # ---- the footing and the threshold
    stone_course(k, rnd, (-hx, -hy), (hx, -hy), (0, -1), FOOT, gaps=[(hx - dw / 2 + 0.1, hx + dw / 2 - 0.1)])
    stone_course(k, rnd, (hx, -hy), (hx, hy), (1, 0), FOOT)
    stone_course(k, rnd, (hx, hy), (-hx, hy), (0, 1), FOOT, size=(3.0, 5.5))
    stone_course(k, rnd, (-hx, hy), (-hx, -hy), (-1, 0), FOOT)
    k.box((0, -hy + 0.2, 0.22), (dw / 2 + 0.1, 1.0, 0.22), 'stone', {'+z': 0.9, '*': 0.72}, skip='-z', jit=0.05, rnd=rnd)
    # ---- boarded walls
    WIN = [(-13.3, 6.45, 2.4, 2.7), (13.3, 6.5, 1.9, 2.1)]
    gaps = [(wx - dw / 2, wx + dw / 2, 0.0, dh + 0.35)] + [(wx + x - w / 2, wx + x + w / 2, z - h / 2, z + h / 2) for x, z, w, h in WIN]
    planks(k, rnd, (-wx, -wy), (wx, -wy), FOOT - 0.12, TOP, (0, -1), width=1.05, gaps=gaps)
    planks(k, rnd, (wx, -wy), (wx, wy), FOOT - 0.12, TOP, (1, 0), width=1.05)
    planks(k, rnd, (wx, wy), (-wx, wy), FOOT - 0.12, TOP, (0, 1), width=2.1)
    planks(k, rnd, (-wx, wy), (-wx, -wy), FOOT - 0.12, TOP, (-1, 0), width=1.05)
    # ---- the frame, proud of the boards

    def post(x, y, z0, z1, w=0.42):
        t = rnd.uniform(0.78, 0.92)
        k.box((x, y, (z0 + z1) / 2), (w, w, (z1 - z0) / 2), 'wood_dark', t, skip='-z+z')

    def rail(p0, p1, w=0.5, h=0.5, tint=0.85):
        t = tint * rnd.uniform(0.9, 1.0)
        k.beam(p0, p1, w, h, 'wood_dark', {'+z': min(1.0, t * 1.1), '*': t})
    for sx in (-1, 1):
        for sy in (-1, 1):
            post(sx * (wx + 0.06), sy * (wy + 0.06), FOOT, WALL_H + 0.2 if thatch else TOP, 0.5)     # (the thatch comes down low over its rounded corners)
    ys = -wy - PR
    for x in (-dw / 2 - 0.55, dw / 2 + 0.55):
        post(x, ys, 0.3, dh + 1.2, 0.48)
    for x in (-10.6, 10.6):
        post(x, ys, FOOT, TOP, 0.36)
    for (a, b) in ((-wx, -dw / 2 - 1.0), (dw / 2 + 1.0, wx)):
        rail((a, ys, FOOT + 0.2), (b, ys, FOOT + 0.2))
        rail((a, ys, 4.4), (b, ys, 4.4), 0.42, 0.44)
    rail((-dw / 2 - 1.35, ys - 0.06, dh + 0.85), (dw / 2 + 1.35, ys - 0.06, dh + 0.85), 0.62, 0.72, 0.9)
    for s in (-1, 1):
        rail((s * (wx - 0.6), ys, FOOT + 0.55), (s * 10.9, ys, 4.2), 0.36, 0.4, 0.8)
        rail((s * 10.3, ys, FOOT + 0.55), (s * 6.5, ys, 4.2), 0.36, 0.4, 0.8)
        x = s * (wx + PR)
        rail((x, -wy, FOOT + 0.2), (x, wy, FOOT + 0.2))
        rail((x, -wy, 5.6), (x, wy, 5.6), 0.42, 0.44)
        post(x, 0, FOOT, TOP, 0.36)
        rail((x, -wy + 0.6, FOOT + 0.55), (x, -0.4, 5.4), 0.36, 0.4, 0.8)
        rail((x, wy - 0.6, FOOT + 0.55), (x, 0.4, 5.4), 0.36, 0.4, 0.8)
    # ---- windows, one with a shutter hanging beside it
    for (x, z, w, h) in WIN:
        opening(k, (x, -wy, z), X, Z, w, h, 0.5)
    x, z, w, h = WIN[0]
    door_leaf(k, rnd, (x + w / 2 + 0.42, ys - 0.02), w * 0.62, h, math.radians(3), 1, z - h / 2, boards=3, th=0.16)
    # ---- the doors
    lw = dw / 2
    hy_ = -wy - 0.3
    if variant == 2:
        door_leaf(k, rnd, (-dw / 2, hy_), lw - 0.05, dh - 0.5, math.radians(166), 1, 0.5, both=True)
        door_leaf(k, rnd, (dw / 2, hy_), lw - 0.05, dh - 0.5, math.radians(140), -1, 0.5, both=True)
        # the threshing floor seen through the door: packed earth, dim boards, hay
        x0, x1, y0, y1, zf, zc = -dw / 2 + 0.05, dw / 2 - 0.05, -wy + 0.02, -wy + 7.0, 0.44, dh + 0.3
        k.face([(x0, y0, zf), (x1, y0, zf), (x1, y1, zf), (x0, y1, zf)], 'soil', [0.95, 0.95, 0.5, 0.5], want=Z)
        k.face([(x0, y1, zf), (x1, y1, zf), (x1, y1, zc), (x0, y1, zc)], 'hole', [0.9, 0.9, 0.5, 0.5], want=(0, -1, 0))
        k.face([(x0, y0, zf), (x0, y1, zf), (x0, y1, zc), (x0, y0, zc)], 'wood_dark', [0.7, 0.4, 0.4, 0.55], want=(1, 0, 0))
        k.face([(x1, y0, zf), (x1, y1, zf), (x1, y1, zc), (x1, y0, zc)], 'wood_dark', [0.7, 0.4, 0.4, 0.55], want=(-1, 0, 0))
        k.face([(x0, y0, zc), (x1, y0, zc), (x1, y1, zc), (x0, y1, zc)], 'hole', 0.6, want=(0, 0, -1))
        for px in (-3.3, 3.5):
            k.box((px, -wy + 5.2, (zf + zc) / 2), (0.36, 0.36, (zc - zf) / 2), 'wood_dark', 0.5, skip='-z+z')
        hay_heap(k, rnd, (-1.8, -wy + 3.6, zf), 3.0, 3.6, squash=(1.0, 0.7), dark=0.8)
        hay_heap(k, rnd, (2.6, -wy + 4.6, zf), 2.2, 2.2, squash=(1.0, 0.8), dark=0.7)
        hay_heap(k, rnd, (0.6, -wy - 0.9, 0.0), 4.4, 1.3, squash=(1.0, 0.45))
        # a hayfork against the jamb
        f0, f1 = Vector((dw / 2 - 0.6, -wy - 1.5, 0.1)), Vector((dw / 2 + 0.3, -wy - 0.5, 6.2))
        k.rod(f0, f1, 0.09, sides=4, role='wood', tint=0.9)
        d = (f1 - f0).normalized()
        for s in (-1, 0, 1):
            k.rod(f1 + X * s * 0.3, f1 + d * 1.2 + X * s * 0.36, 0.045, sides=3, role='metal_dark', tint=0.9, smooth=False)
        k.rod(f1 - X * 0.34, f1 + X * 0.34, 0.05, sides=3, role='metal_dark', tint=0.9, cap0=True, smooth=False)
    else:
        k.face([(-dw / 2, -wy + 0.05, 0.4), (dw / 2, -wy + 0.05, 0.4), (dw / 2, -wy + 0.05, dh + 0.4), (-dw / 2, -wy + 0.05, dh + 0.4)], 'hole', 0.8, want=(0, -1, 0))
        door_leaf(k, rnd, (-dw / 2, hy_), lw - 0.07, dh - 0.5, math.radians(1.5), 1, 0.5)
        door_leaf(k, rnd, (dw / 2, hy_), lw - 0.07, dh - 0.5, math.radians(3.5), -1, 0.5)
        # the bar across them, in two iron keeps
        rail((-3.6, hy_ - 0.62, 4.9), (3.6, hy_ - 0.66, 5.0), 0.3, 0.5, 0.95)
        for sx in (-2.6, 2.6):
            k.box((sx, hy_ - 0.6, 4.95), (0.16, 0.26, 0.42), 'metal_dark', 0.9, skip='+y')
    # ---- the roof
    if thatch:
        hip = Hip(hx + 2.1, hy + 2.1, 8.0, WALL_H - 1.6, RIDGE_H - 1.0, bell=1.0, sag=1.1)
        roof_underlay(k, Hip(hip.hx - 2.2, hip.hy - 2.2, hip.rx - 1.0, hip.z0 + 1.6, hip.z1 - 0.4, bell=1.0, sag=1.1), sink=0.0)
        rz_ = thatch_coat(k, rnd, hip.hx, hip.hy, hip.rx, hip.z0, hip.z1, layers=3, thick=1.0, sag=hip.sag, bell=hip.bell, tints=THATCH, seed=variant, round_k=0.3)
        thatch_ridge(k, rnd, hip.rx, rz_, tint=(1.0, 0.98, 0.86))
        yf = -hip.hy - 0.35
    else:
        hip = Hip(hx + 1.7, hy + 1.7, 8.5, WALL_H - 1.2, RIDGE_H - 0.6, bell=1.15, sag=1.0)
        roof_underlay(k, hip)
        yf = -hip.hy - 0.02

        def under_loft(p):
            return abs(p.x) < 4.2 and p.y < -1.0 and p.z < 17.6 - abs(p.x) * 0.85
        shingles(k, hip, rnd, 0, 10, 1.7, tints=SHINGLE, moss=0.16, skip=under_loft)
        shingles(k, hip, rnd, 1, 10, 1.8, tints=SHINGLE, moss=0.1)
        shingles(k, hip, rnd, 2, 9, 3.4, tints=SHINGLE, moss=0.3)
        shingles(k, hip, rnd, 3, 10, 1.8, tints=SHINGLE, moss=0.22)
        ridge_cap(k, hip, rnd)
        hip_caps(k, hip, rnd)
        vane(k, rnd, 6.5, hip.base(0, 0.5 + 6.5 / (2 * hip.rx), 1.0).z + 0.4)
        # moss cushions where the damp stays
        for (side, u, t) in ((0, 0.12, 0.08), (0, 0.9, 0.2), (3, 0.5, 0.15), (2, 0.4, 0.2), (2, 0.7, 0.5), (0, 0.22, 0.42)):
            c = hip.pt(side, u, t, 0.2)
            k.lathe([(0.75, -0.1), (0.5, 0.2), (0, 0.34)], 6, 'moss', lambda i, j: 0.8 + 0.1 * i, center=c, squash=(1.3, 1.0), phase=u * 5)
    lucam(k, rnd, hip, wy, 'thatch' if thatch else 'roof', THATCH if thatch else SHINGLE, thatch, yf)
    # ---- what stands about
    if variant == 1:
        ladder(k, rnd, (8.4, -wy - 2.3, 0.0), (8.4, -wy - 0.45, 8.6))
        barrel(k, rnd, (-8.4, -wy - 1.25, 0.0))
    elif variant == 3:
        wheel(k, rnd, (8.6, -wy - 1.0, 1.75), 1.75, lean=0.3)
        barrel(k, rnd, (-15.2, -wy - 1.3, 0.0), water=True)
        sack(k, rnd, (-8.3, -wy - 1.1, 0.0), 1.0, 0.3)
        sack(k, rnd, (-9.7, -wy - 1.0, 0.0), 0.9, 1.4)
    else:
        sack(k, rnd, (-8.0, -wy - 1.1, 0.0), 1.0, 0.8)
    return finish_solid(k.finish(name), RIDGE_H, 100 + variant, ao=0.62, ao_dist=5.0, green=0.42)


def _flat_door(k, rnd, c, a, w, h):
    """A door leaf lying on the ground."""
    R = rz(a)
    c = Vector(c)
    bw = w / 5
    for i in range(5):
        tn = rnd.uniform(0.7, 0.95)
        x0 = -w / 2 + i * bw
        z = rnd.uniform(0.0, 0.06)
        k.face([c + R @ Vector((x0 + 0.03, -h / 2, z)), c + R @ Vector((x0 + bw - 0.03, -h / 2, z)), c + R @ Vector((x0 + bw - 0.03, h / 2 - rnd.uniform(0, 0.4), z)),
                c + R @ Vector((x0 + 0.03, h / 2 - rnd.uniform(0, 0.4), z))], 'wood', tn, want=Z)
    for y in (-h * 0.36, 0, h * 0.36):
        k.beam(c + R @ Vector((-w / 2 + 0.1, y, 0.14)), c + R @ Vector((w / 2 - 0.1, y, 0.14)), 0.6, 0.2, 'wood_dark', {'+z': 0.88, '*': 0.65}, skip='-z')


def barn_down(M, name, variant):
    """The barn knocked flat (walkable: nothing stands higher than about 2.7): the roof down in two slabs either
    side of a ragged break with the rafters showing, splintered board stubs and tumbled footing stones round the
    edge, loose timbers, the doors lying in front."""
    rnd = random.Random(200 + variant)
    thatch = variant == 3
    role = 'thatch' if thatch else 'roof'
    tints = THATCH if thatch else SHINGLE
    k = K(M)
    hx, hy = BARN_W / 2, BARN_D / 2
    # the floor
    nx, ny = 7, 4
    rows = [[Vector((lerp(-hx + 0.7, hx - 0.7, i / nx), lerp(-hy + 0.7, hy - 0.7, j / ny), 0.1 + rnd.uniform(0, 0.12))) for i in range(nx + 1)] for j in range(ny + 1)]
    k.grid(rows, 'soil', lambda i, j: rnd.uniform(0.62, 0.9), smooth=True, want=Z)
    # the footing, breached here and there
    stone_course(k, rnd, (-hx, -hy), (hx, -hy), (0, -1), 0.95, gaps=[(11.0, 23.5), (29.0, 31.0)], jit=0.2, inner=True)
    stone_course(k, rnd, (hx, -hy), (hx, hy), (1, 0), 0.95, gaps=[(10.5, 14.0)], jit=0.2, inner=True)
    stone_course(k, rnd, (hx, hy), (-hx, hy), (0, 1), 0.95, gaps=[(6.0, 9.5), (22.0, 25.0)], size=(2.4, 4.4), jit=0.2, inner=True)
    stone_course(k, rnd, (-hx, hy), (-hx, -hy), (-1, 0), 0.95, gaps=[(3.0, 6.5)], jit=0.2, inner=True)
    for (x, y) in ((-3.5, -8.2), (4.6, -8.6), (15.8, 3.2), (-15.9, 6.0), (-9.0, 8.1), (12.6, -7.6), (2.0, 8.3)):
        k.box((x + rnd.uniform(-0.4, 0.4), y, 0.32), (rnd.uniform(0.5, 0.9), rnd.uniform(0.4, 0.6), 0.32), 'stone', {'+z': 0.9, '*': 0.75}, M=rz(rnd.uniform(0, 3)),
              skip='-z', jit=0.14, rnd=rnd)

    # splintered board stubs along the walls
    def stubs(p0, p1, out, keep):
        p0, p1 = Vector((p0[0], p0[1], 0.6)), Vector((p1[0], p1[1], 0.6))
        L = (p1 - p0).length
        d = (p1 - p0) / L
        out = Vector((out[0], out[1], 0))
        x = 0.0
        while x < L - 0.5:
            w = rnd.uniform(0.8, 1.25)
            if rnd.random() < keep * (0.75 if variant == 2 else 1.0):
                h = rnd.uniform(0.6, 2.0)
                lean = out * rnd.uniform(-0.3, 0.35) * h
                tn = rnd.uniform(0.7, 0.95)
                a, b = p0 + d * x, p0 + d * (x + w - 0.06)
                m = a.lerp(b, rnd.uniform(0.25, 0.75))
                k.face([a, b, b + Z * h * rnd.uniform(0.5, 0.9) + lean, m + Z * h + lean, a + Z * h * rnd.uniform(0.5, 0.9) + lean], 'wood',
                       [mul3(tn, 0.75), mul3(tn, 0.75), tn, tn, tn], want=out)
            x += w
    stubs((-hx + 0.6, -hy + 0.5), (-5.6, -hy + 0.5), (0, -1), 0.75)
    stubs((5.6, -hy + 0.5), (hx - 0.6, -hy + 0.5), (0, -1), 0.65)
    stubs((hx - 0.6, hy - 0.5), (-hx + 0.6, hy - 0.5), (0, 1), 0.4)
    stubs((-hx + 0.5, hy - 1), (-hx + 0.5, -hy + 1), (-1, 0), 0.5)
    stubs((hx - 0.5, -hy + 1), (hx - 0.5, hy - 1), (1, 0), 0.45)
    for (x, y) in ((-hx + 0.6, -hy + 0.6), (hx - 0.6, -hy + 0.6), (-hx + 0.6, hy - 0.6), (hx - 0.6, hy - 0.6), (-6.0, -hy + 0.5)):
        h = rnd.uniform(1.2, 2.4)
        k.box((x, y, 0.5 + h / 2), (0.5, 0.5, h / 2), 'wood_dark', {'+z': 0.9, '*': 0.75}, skip='-z', taper=(0.8, 0.85), top_off=(rnd.uniform(-0.2, 0.2), rnd.uniform(-0.2, 0.2)),
              top_dz=[rnd.uniform(-0.5, 0.2) for _ in range(4)])

    # the roof: a flattened ridge, broken across by a ragged crack
    def crack(y):
        u = clamp((y + 9.5) / 19.0, 0, 0.999)
        return lerp(4.5, -3.5, u) + [0.0, 1.6, -1.2, 1.4, -0.9, 0.6][int(u * 6)]
    YR = 0.6

    def slab(side, zr, tilt, gap, reach):
        def zf(x, y):
            s = clamp(((x - crack(y)) * side - gap) / 13.0)
            ridge = clamp(1 - abs(y - YR) / 9.3)
            z = 0.42 + zr * ridge ** 0.75 * (1.0 + tilt * (1 - s)) * (1 - 0.3 * s * s) + 0.14 * fbm(Vector((x * 0.3, y * 0.3, side * 2.0)), 2, variant)
            return clamp(z, 0.35, 2.6)
        nc = 5
        for half in (-1, 1):
            for c in range(nc):
                ya = YR + half * lerp(9.0, 0.0, c / nc)
                yb = YR + half * lerp(9.0, 0.0, min(1.0, (c + 1.25) / nc))
                xi = crack((ya + yb) / 2) + side * (gap + rnd.uniform(-0.5, 0.6))
                xo = side * (reach + rnd.uniform(-1.1, 0.7))
                n = max(1, int(round(abs(xo - xi) / (3.4 if thatch else 1.8))))
                for i in range(n):
                    if not thatch and rnd.random() < 0.17:
                        continue
                    xa = lerp(xi, xo, (i + rnd.uniform(-0.12, 0.12) * (i > 0)) / n)
                    xb = lerp(xi, xo, (i + 1) / n) - side * 0.03
                    lf = (0.5 if thatch else 0.26) * rnd.uniform(0.7, 1.2)
                    yj = ya + half * rnd.uniform(-0.15, 0.25)
                    tn = mul3(tints[c % len(tints)], rnd.uniform(0.66, 0.92))
                    A = Vector((xa, yj, zf(xa, yj) + lf))
                    B_ = Vector((xb, yj, zf(xb, yj) + lf))
                    C_ = Vector((xb, yb, zf(xb, yb) + 0.04))
                    D_ = Vector((xa, yb, zf(xa, yb) + 0.04))
                    if not thatch:
                        # knocked askew: turned a little about its middle, one corner kicked up
                        mid = (A + B_ + C_ + D_) / 4
                        R = rz(rnd.uniform(-0.3, 0.3) if rnd.random() < 0.6 else rnd.uniform(-0.08, 0.08))
                        kick = rnd.randrange(4) if rnd.random() < 0.3 else -1
                        pts = [mid + R @ (q - mid) + (Z * rnd.uniform(0.15, 0.4) if i_ == kick else Vector()) for i_, q in enumerate((A, B_, C_, D_))]
                        A, B_, C_, D_ = pts
                    k.face([A, B_, C_, D_], role, [tn, tn, mul3(tn, 0.86), mul3(tn, 0.86)], want=Z, smooth=thatch)
                    k.face([A - Z * (lf + 0.3), B_ - Z * (lf + 0.3), B_, A], role, mul3(tn, 0.5), want=(0, half, 0))
        # the sheet under it and its broken edge
        gx, gy = 5, 6
        P = []
        for j in range(gy + 1):
            y = lerp(YR - 9.0, YR + 9.0, j / gy)
            xi = crack(y) + side * (gap + 0.3)
            P.append([Vector((lerp(xi, side * (reach - 0.4), i / gx), y, zf(lerp(xi, side * (reach - 0.4), i / gx), y) - 0.06)) for i in range(gx + 1)])
        k.grid(P, 'wood_dark', 0.5, smooth=False, want=Z)
        for j in range(gy):
            a, b = P[j][0], P[j + 1][0]
            k.face([a, b, Vector((b.x, b.y, 0.12)), Vector((a.x, a.y, 0.12))], 'wood_dark', 0.42, want=(-side, 0, 0))
            a, b = P[j][gx], P[j + 1][gx]
            k.face([a, b, Vector((b.x, b.y, 0.12)), Vector((a.x, a.y, 0.12))], 'wood_dark', 0.5, want=(side, 0, 0))
    slab(-1, 1.55, 0.3, 0.9, 15.8)
    slab(1, 1.2, -0.25, 1.3, 15.6)
    # rafters and purlins lying across the slabs where the shingles have gone
    for (x, y, a, L) in ((-9.5, 3.4, 1.35, 4.2), (-4.2, -4.6, 1.75, 3.6), (8.2, -3.8, 1.4, 4.0), (11.8, 4.4, 1.9, 3.4), (-12.6, -2.0, 0.3, 3.0), (6.0, 2.2, 0.15, 3.8)):
        d = Vector((math.cos(a), math.sin(a), 0)) * L
        z = 1.0 + 1.2 * clamp(1 - abs(y - YR) / 9.3) ** 0.75
        tn = rnd.uniform(0.72, 0.88)
        k.beam((x - d.x, y - d.y, min(z + 0.25, 2.55)), (x + d.x, y + d.y, min(z + rnd.uniform(0.2, 0.6), 2.6)), 0.38, 0.38, 'wood_dark', {'+z': min(1.0, tn * 1.12), '*': tn})
    # rafters in the break, the ridge beam snapped across it
    for i in range(6):
        y = lerp(-7.5, 7.8, i / 5) + rnd.uniform(-0.5, 0.5)
        cx = crack(y)
        a = rnd.uniform(-0.5, 0.5)
        L = rnd.uniform(1.6, 2.6)
        k.beam((cx - math.cos(a) * L, y - math.sin(a) * L, rnd.uniform(0.5, 1.0)), (cx + math.cos(a) * L, y + math.sin(a) * L, rnd.uniform(1.2, 2.3)), 0.4, 0.4,
               'wood_dark', {'+z': 0.92, '*': 0.72})
    k.beam((crack(YR) - 5.5, YR - 0.4, 2.0), (crack(YR) + 0.6, YR + 0.2, 1.3), 0.6, 0.6, 'wood_dark', {'+z': 0.95, '*': 0.75})
    k.beam((crack(YR) + 1.4, YR + 0.5, 0.9), (crack(YR) + 6.5, YR - 0.3, 2.25), 0.6, 0.6, 'wood_dark', {'+z': 0.95, '*': 0.75})
    # loose timbers
    for (x, y, a, L, z) in [(-11.5, -5.5, 0.5, 4.6, 2.1), (9.5, 4.0, -0.7, 5.4, 2.2), (1.0, -10.0, 0.12, 3.8, 0.45), (15.2, -8.3, 1.9, 2.4, 0.45), (-14.0, 7.4, 0.2, 2.6, 0.5)]:
        d = Vector((math.cos(a), math.sin(a), 0)) * L
        tn = rnd.uniform(0.75, 0.9)
        k.beam((x - d.x, y - d.y, z), (x + d.x, y + d.y, z + rnd.uniform(-0.1, 0.3)), 0.85, 0.7, 'wood_dark', {'+z': min(1.0, tn * 1.15), '*': tn}, jit=0.05, rnd=rnd)
    # shingles (or straw) thrown clear
    for i in range(12):
        x, y = rnd.uniform(-16, 16), rnd.choice((-1, 1)) * rnd.uniform(7.6, 8.8)
        a = rnd.uniform(0, TAU)
        d = Vector((math.cos(a), math.sin(a), 0)) * rnd.uniform(0.5, 0.9)
        s = Vector((-d.y, d.x, 0)) * 0.6
        c = Vector((x, y, 0.2 + rnd.uniform(0, 0.25)))
        k.face([c - d - s, c + d - s, c + d + s, c - d + s], role, mul3(tints[i % len(tints)], rnd.uniform(0.7, 0.95)), want=Z)
    if variant == 2:
        hay_heap(k, rnd, (0.6, -hy - 0.1, 0.0), 3.8, 1.25, squash=(1.0, 0.55))
        hay_heap(k, rnd, (-7.0, -2.0, 0.4), 2.6, 1.2, squash=(1.0, 0.8), dark=0.85)
    else:
        _flat_door(k, rnd, (-2.6, -hy - 0.55, 0.28), 0.12, 5.2, 2.7)
        _flat_door(k, rnd, (3.9, -hy + 0.5, 0.5), -0.5, 5.2, 2.4)
    return finish_solid(k.finish(name), 3.0, 200 + variant, ao=0.55, ao_dist=1.6, green=0.25, damp=0.9)


# ------------------------------------------------------------------------------------------------ the farmhouse

def woodpile(k, rnd, c, a, rows=(4, 3, 2), L=2.3, r=0.33):
    """Split logs stacked against the wall, their cut ends pale."""
    c = Vector(c)
    t = Vector((math.cos(a), math.sin(a), 0))
    o = Vector((-t.y, t.x, 0))
    for lv, n in enumerate(rows):
        for i in range(n):
            p = c + o * ((i - (n - 1) / 2) * r * 2.05) + Z * (r + lv * r * 1.75)
            j = rnd.uniform(-0.2, 0.2)
            tn = rnd.uniform(0.7, 0.9)
            rings = k.tube([p - t * (L / 2 + j), p + t * (L / 2 + j)], [r * rnd.uniform(0.85, 1.05)] * 2, 6, 'wood_dark', tn, cap0=False, cap1=False, smooth=False,
                           phase=rnd.uniform(0, 1))
            for ring, rev in ((rings[0], True), (rings[1], False)):
                vs = [v.co.copy() for v in ring]
                k.face(list(reversed(vs)) if rev else vs, 'wood', rnd.uniform(0.85, 1.0))


def hut(M, name, variant):
    """The farmhouse: a round wattle-and-daub house (drum radius 7.3 inside the rules' r 8) on a ring of
    fieldstones, under a deep thatch in coats bound with hazel, apex 18, the straw tied in a knot at the smoke hole
    (the chimney wisp starts at 18.9). Doorway to the south (-Y) with a plank door standing open, one small window,
    firewood stacked under the eave. 2 has two coats, moss on the north side and a patched roof."""
    rnd = random.Random(300 + variant)
    k = K(M)
    segs = 20
    wall_h = 8.4
    # ---- the stone ring
    n = 18
    for i in range(n):
        a = (i + 0.5) / n * TAU
        if abs(((a + math.pi / 2 + math.pi) % TAU) - math.pi) < 0.34:
            continue
        r = HUT_R + 0.28
        hh = rnd.uniform(0.38, 0.6)
        tn = rnd.uniform(0.78, 1.0)
        k.box((math.cos(a) * r, math.sin(a) * r, hh), (TAU * r / n / 2 - 0.05, 0.48, hh), 'stone_dark' if rnd.random() < 0.2 else 'stone',
              {'+z': tn, '*': tn * 0.9}, M=rz(a + math.pi / 2), skip='-z', jit=0.12, rnd=rnd, taper=(0.92, 0.9))
    # ---- the daub wall: lime-washed, lumpy, darker and greener at the foot
    prof = [(HUT_R + 0.1, 0.0), (HUT_R, 1.3), (HUT_R - 0.12, 4.6), (HUT_R - 0.26, wall_h)]

    def wt(i, j):
        return mul3([(0.74, 0.72, 0.66), (0.9, 0.89, 0.85), (1.0, 0.99, 0.96), (0.95, 0.94, 0.92)][i], 0.94 + 0.06 * ((j * 5 + variant + i) % 2))
    k.lathe(prof, segs, 'plaster', wt, smooth=True, phase=TAU / segs / 2,
            rfn=lambda i, j, a: 1 + 0.03 * fbm(Vector((math.cos(a) * 2.2, math.sin(a) * 2.2, i * 0.9)), 2, variant))
    # where the daub has fallen, the wattle shows
    for (deg, z, w, h) in ((-58, 1.6, 1.5, 1.2), (-128, 2.2, 1.2, 1.6), (20, 3.0, 1.6, 1.3)) if variant == 1 else ((-112, 1.7, 1.6, 1.3), (-40, 2.6, 1.1, 1.3), (160, 2.4, 1.5, 1.5)):
        a = math.radians(deg)
        nrm = Vector((math.cos(a), math.sin(a), 0))
        t = Vector((-nrm.y, nrm.x, 0))
        c = nrm * (HUT_R + 0.03) + Z * z
        ring = []
        for q in range(7):
            b = q / 7 * TAU
            rr = rnd.uniform(0.7, 1.05)
            off = t * math.cos(b) * w * rr
            ring.append(c + off + Z * math.sin(b) * h * rr - nrm * (off.length ** 2) / (2 * HUT_R) + nrm * 0.02)
        k.face(ring, 'wood_wattle', [rnd.uniform(0.6, 0.85) for _ in ring], want=nrm)
    # ---- the doorway: dark inside, oak posts and lintel, a stone step, the door standing open
    dw, dh = 2.0, 6.8
    y0 = -HUT_R - 0.12
    k.face([(-dw, y0, 0.3), (dw, y0, 0.3), (dw, y0, dh), (-dw, y0, dh)], 'hole', [1.0, 1.0, 0.5, 0.5], want=(0, -1, 0))
    for sx in (-1, 1):
        k.box((sx * (dw + 0.36), y0 - 0.08, dh / 2 + 0.2), (0.42, 0.45, dh / 2 + 0.2), 'wood_dark', rnd.uniform(0.8, 0.9), skip='-z')
    k.box((0, y0 - 0.14, dh + 0.5), (dw + 1.2, 0.52, 0.48), 'wood_dark', 0.9)
    k.box((0, y0 - 1.0, 0.28), (dw + 0.95, 1.05, 0.28), 'stone', {'+z': 0.92, '*': 0.76}, skip='-z', jit=0.07, rnd=rnd)
    door_leaf(k, rnd, (-dw + 0.02, y0 - 0.5), dw * 2 - 0.1, dh - 0.5, math.radians(148), 1, 0.55, boards=4, both=True, th=0.24)
    # ---- the window, south-east (1) or south-west (2), with a shutter
    wa = math.radians(-90 + (52 if variant == 1 else -50))
    wn = Vector((math.cos(wa), math.sin(wa), 0))
    right = Z.cross(wn)
    opening(k, wn * (HUT_R - 0.02) + Z * 4.9, right, Z, 1.9, 1.9, 0.25, ft=0.3)
    sc = wn * (HUT_R + 0.2) + Z * 4.9 + right * 1.9
    for i in range(3):
        tn = rnd.uniform(0.75, 0.95)
        a0, a1 = -0.62 + i * 0.42, -0.62 + (i + 1) * 0.42 - 0.03
        k.face([sc + right * a0 - Z * 0.95, sc + right * a1 - Z * 0.95, sc + right * a1 + Z * 0.95, sc + right * a0 + Z * 0.95], 'wood', tn, want=wn)
    # ---- the thatch
    lean = (0.5, 0.2) if variant == 1 else (-0.45, 0.3)
    if variant == 1:
        t1 = cone_thatch(k, rnd, 10.6, 6.7, 6.2, 11.4, 22, 1.0, THATCH, 0.1, ragged=0.42, seed=1)
        t2 = cone_thatch(k, rnd, 7.2, 10.7, 3.0, 15.0, 18, 0.85, THATCH, 0.35, ragged=0.32, off=(lean[0] * 0.3, lean[1] * 0.3), off_top=(lean[0] * 0.7, lean[1] * 0.7), lip=1.0, seed=2)
        t3 = cone_thatch(k, rnd, 3.8, 14.4, 0.6, 17.6, 12, 0.7, THATCH, 0.6, ragged=0.22, off=(lean[0] * 0.7, lean[1] * 0.7), off_top=lean, plump=0.3, lip=0.8, seed=3)
        for (tier, z, sg, sp) in ((t1, 9.1, 22, 11), (t2, 12.9, 18, 8), (t3, 16.0, 12, 0)):
            r, o = tier(z)
            ligger_ring(k, rnd, r + 0.08, z, o, segs=sg, spars=sp, slope=(0.9, 0))
    else:
        t1 = cone_thatch(k, rnd, 10.4, 6.9, 5.0, 12.6, 22, 1.1, THATCH, 0.25, ragged=0.5, off_top=(lean[0] * 0.4, lean[1] * 0.4), seed=4)
        t2 = cone_thatch(k, rnd, 6.0, 11.9, 0.6, 17.4, 16, 0.95, THATCH, 0.5, ragged=0.36, off=(lean[0] * 0.4, lean[1] * 0.4), off_top=lean, lip=1.0, plump=0.6, seed=5)
        for (tier, z, sg, sp) in ((t1, 9.7, 22, 11), (t2, 14.3, 16, 7)):
            r, o = tier(z)
            ligger_ring(k, rnd, r + 0.08, z, o, segs=sg, spars=sp, slope=(0.9, 0))
        # moss on the shady side, and a patch of new straw
        for i in range(6):
            a = math.radians(70 + i * 22 + rnd.uniform(-6, 6))
            r = 8.9 - (i % 3) * 1.25
            c = Vector((math.cos(a) * r, math.sin(a) * r, 6.9 + 1.1 + (10.4 - r) * 1.06 + 0.62))
            k.lathe([(1.5, -0.28), (1.0, 0.16), (0, 0.36)], 6, 'moss', lambda i_, j: 0.78 + 0.11 * i_, center=c, squash=(1.0, 0.75), phase=i * 1.3,
                    rfn=lambda i_, j, a_: 1 + rnd.uniform(-0.15, 0.15))
    # the knot at the smoke hole
    ax, ay = lean
    k.lathe([(0.6, 17.2), (0.45, 17.95), (0.62, 18.3), (1.0, 18.9), (0.55, 18.84)], 8, 'thatch', lambda i, j: mul3(THATCH[2], (0.8, 0.86, 0.9, 1.0, 0.6)[i] * (0.92 if j % 2 else 1.0)),
            center=(ax, ay, 0), rfn=lambda i, j, a: 1 + (0.22 if (i == 3 and j % 2) else 0), zfn=lambda i, j, a: rnd.uniform(-0.08, 0.08) if i >= 3 else 0)
    k.lathe([(0.53, 17.9), (0.57, 18.02), (0.53, 18.14)], 8, 'rope', 0.85, center=(ax, ay, 0))
    # ---- firewood under the eave, a bucket by the door
    wa2 = math.radians(-90 + (-46 if variant == 1 else 48))
    woodpile(k, rnd, (math.cos(wa2) * (HUT_R + 1.15), math.sin(wa2) * (HUT_R + 1.15), 0.0), wa2 + math.pi / 2)
    bx = 3.9 if variant == 1 else -3.9
    k.lathe([(0.5, 0.0), (0.62, 1.0)], 8, 'wood', lambda i, j: (0.6, 0.85)[i] * (0.9 if j % 2 else 1.0), center=(bx, y0 - 1.3, 0.0), smooth=True)
    k.lathe([(0.0, 0.82), (0.58, 0.82)], 8, 'water', 0.9, center=(bx, y0 - 1.3, 0.0), smooth=False)
    return finish_solid(k.finish(name), 18.0, 300 + variant, ao=0.62, ao_dist=4.0, green=0.5)


def hut_down(M, name, variant):
    """The farmhouse knocked flat (walkable: nothing above 3): the thatch in a slumped heap inside a broken ring of
    daub wall stubs with their wattle sticking up, the roof poles through it, the door and its timbers lying south."""
    rnd = random.Random(400 + variant)
    k = K(M)
    k.lathe([(0, 0.1), (3.6, 0.12), (7.0, 0.1)], 12, 'soil', lambda i, j: rnd.uniform(0.62, 0.9), smooth=True)
    off = (0.6, -0.3) if variant == 1 else (-0.7, 0.4)
    hs = 14
    prof = [(6.5, 0.1), (6.2, 0.75), (5.2, 1.4), (3.6, 2.05), (1.8, 2.5), (0, 2.6)]
    k.lathe(prof, hs, 'thatch', lambda i, j: mul3(mix3(THATCH[0], THATCH[2], i / 5), 0.9 + 0.1 * ((j * 3 + variant + i) % 2)), smooth=True, center=(off[0], off[1], 0),
            rfn=lambda i, j, a: 1 + 0.16 * fbm(Vector((math.cos(a) * 1.7, math.sin(a) * 1.7, i * 0.8)), 2, variant) + (0.06 if j % 2 else 0),
            zfn=lambda i, j, a: 0.3 * fbm(Vector((math.cos(a) * 2.3, math.sin(a) * 2.3, i * 1.3)), 2, variant + 4) if 0 < i < 5 else 0, phase=rnd.uniform(0, 1))
    # slabs of the old coats lying on the heap, their butt ends up
    for i in range(5):
        a = rnd.uniform(0, TAU)
        r = rnd.uniform(2.2, 4.6)
        c = Vector((off[0] + math.cos(a) * r, off[1] + math.sin(a) * r, 2.5 - r * 0.38))
        t = Vector((-math.sin(a), math.cos(a), 0))
        o = Vector((math.cos(a), math.sin(a), 0))
        w, L = rnd.uniform(1.4, 2.2), rnd.uniform(1.2, 1.8)
        tn = rnd.uniform(0.8, 1.0)
        P = [[c - t * w + o * L - Z * 0.5, c + o * L * 1.1 - Z * 0.45, c + t * w + o * L - Z * 0.5], [c - t * w * 0.9 + Z * 0.15, c + Z * 0.3, c + t * w * 0.9 + Z * 0.15],
             [c - t * w * 0.6 - o * L * 0.7, c - o * L * 0.8 + Z * 0.1, c + t * w * 0.6 - o * L * 0.7]]
        k.grid(P, 'thatch', lambda i_, j: mul3(THATCH[(1, 2, 2)[i_]], tn * (0.8, 1.0, 0.92)[i_]), smooth=True, want=Z)
    # the topknot, fallen to one side
    k.lathe([(0.9, 0.0), (0.45, 0.9), (0.75, 1.45)], 6, 'thatch', lambda i, j: mul3(THATCH[2], 0.9), center=(off[0] + 3.4, off[1] + 2.2, 1.05), cap_top=True)
    # daub wall stubs: 14 places round the ring, about a third gone; wattle stakes stand out of the broken tops
    n = 14
    gone = {1, 5, 6, 10, 12} if variant == 1 else {0, 3, 8, 9, 13}
    for i in range(n):
        a = (i + 0.5) / n * TAU
        c = Vector((math.cos(a) * (HUT_R - 0.35), math.sin(a) * (HUT_R - 0.35), 0))
        if i in gone:
            if rnd.random() < 0.6:      # a lump of fallen daub
                k.box((c.x * 1.06, c.y * 1.06, 0.3), (rnd.uniform(0.6, 1.0), 0.5, 0.3), 'plaster', {'+z': 0.85, '*': 0.7}, M=rz(a + rnd.uniform(0, 2)), skip='-z', jit=0.14, rnd=rnd)
            continue
        h = rnd.uniform(1.0, 2.6)
        tn = rnd.uniform(0.8, 0.98)
        k.box((c.x, c.y, h / 2), (1.55, 0.6, h / 2), 'plaster', {'+z': mul3(tn, (0.7, 0.62, 0.5)), '*': mul3(tn, (0.92, 0.9, 0.86))},
              M=rz(a + math.pi / 2), skip='-z', taper=(0.82, 0.8), top_dz=[rnd.uniform(-0.7, 0.2) for _ in range(4)], jit=0.08, rnd=rnd)
        t = Vector((-math.sin(a), math.cos(a), 0))
        for s in (-0.8, 0.0, 0.8):
            if rnd.random() < 0.7:
                p = c + t * (s + rnd.uniform(-0.2, 0.2)) + Z * (h - 0.5)
                k.rod(p, p + Z * rnd.uniform(0.5, 0.95) + t * rnd.uniform(-0.2, 0.2), 0.08, 0.05, sides=3, role='wood_wattle', tint=0.8, smooth=False)
    # the stone ring, some of it kicked out
    m = 18
    for i in range(m):
        if rnd.random() < 0.3:
            continue
        a = (i + 0.5) / m * TAU + rnd.uniform(-0.05, 0.05)
        r = HUT_R + 0.3 + (rnd.uniform(0.2, 0.9) if rnd.random() < 0.25 else 0)
        if abs(((a + math.pi / 2 + math.pi) % TAU) - math.pi) < 0.34:
            continue
        hh = rnd.uniform(0.25, 0.42)
        k.box((math.cos(a) * r, math.sin(a) * r, hh), (TAU * r / m / 2 - 0.1, 0.42, hh), 'stone', {'+z': 0.9, '*': 0.78}, M=rz(a + math.pi / 2 + rnd.uniform(-0.3, 0.3)),
              skip='-z', jit=0.12, rnd=rnd)
    # roof poles through the heap, the door and its timbers
    for (x, y, a, L, z) in [(-2.5, 1.0, 0.9, 4.6, 2.3), (2.8, -2.2, -0.5, 4.2, 2.1), (0.5, 3.4, 2.4, 3.6, 2.2), (-3.4, -2.6, 0.2, 3.2, 1.7)]:
        d = Vector((math.cos(a), math.sin(a), 0)) * L
        k.rod((x - d.x, y - d.y, max(z - 0.9, 0.3)), (x + d.x, y + d.y, min(z + 0.35, 2.65)), 0.28, 0.2, sides=6, role='wood_dark', tint=0.72, tint1=0.9, cap0=True)
    k.beam((-2.6, -7.9, 0.45), (3.2, -7.5, 0.5), 0.6, 0.55, 'wood_dark', {'+z': 0.9, '*': 0.72})
    _flat_door(k, rnd, (1.0, -8.35, 0.12), 0.25, 3.8, 1.5)
    k.box((0, -HUT_R - 1.05, 0.25), (2.7, 0.75, 0.25), 'stone', {'+z': 0.92, '*': 0.76}, skip='-z', jit=0.07, rnd=rnd)
    return finish_solid(k.finish(name), 3.0, 400 + variant, ao=0.55, ao_dist=1.6, green=0.25, damp=0.9)
