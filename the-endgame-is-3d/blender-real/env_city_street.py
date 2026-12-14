# The Endgame is 3D, real look: the city's market and street pieces (tents, stalls, lamps, the fountain, rubble, ground
# marks), its canals and bridges, and the town walls. Part of env_city.py; footprints and names follow the toon twin
# (blender/env_city.py).

import math
import os
import random
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from env_city_kit import (K, TAU, TENT, cmul, srand, h01, stone_tone, masonry, quoins, foot_rubble, crack, barrel, crate,  # noqa: E402
                          sack, heap, lerp, clamp, smoothstep, fbm)
from env_city_houses import spire  # noqa: E402


# ------------------------------------------------------------------------------------------------ market

def tent(name, v):
    """Market tent 14 x 10, open to the street: a striped canvas sagging between its ridge pole and the eaves, a
    scalloped valance, poles, a trestle counter with the day's wares."""
    main, stripe = TENT[v]
    k = K(name, 50 + v)
    hw, hd = 7.0, 5.0
    ze, zr, zn = 5.4, 8.2, 4.8
    n = 7
    seg = 3

    def roof(y0, z0, t):          # from an eave up to the ridge, sagging
        return (lerp(y0, 0.4, t), lerp(z0, zr, t) - 0.32 * math.sin(math.pi * t))
    for i in range(n):
        xa, xb = -hw + 2 * hw * i / n, -hw + 2 * hw * (i + 1) / n
        c = main if i % 2 == 0 else stripe
        for j in range(seg):
            t0, t1 = j / seg, (j + 1) / seg
            (ya, za), (yb, zb) = roof(-hd, ze, t0), roof(-hd, ze, t1)
            k.face([(xa, ya, za), (xb, ya, za), (xb, yb, zb), (xa, yb, zb)], c, 0.96 + 0.06 * (j % 2), out=(0, -1, 1))
            (ya, za), (yb, zb) = roof(hd, zn, t0), roof(hd, zn, t1)
            k.face([(xb, ya, za), (xa, ya, za), (xa, yb, zb), (xb, yb, zb)], c, 0.96 + 0.06 * (j % 2), out=(0, 1, 1))
        # valance, scalloped
        xm = (xa + xb) / 2
        k.face([(xa, -hd, ze), (xm, -hd - 0.05, ze - 1.3), (xb, -hd, ze)], c, 0.86, out=(0, -1, 0))
        # back wall
        k.face([(xa, hd - 0.02, 0.1), (xb, hd - 0.02, 0.1), (xb, hd - 0.02, zn), (xa, hd - 0.02, zn)], c, 0.86, out=(0, -1, 0))
    for s in (-1, 1):
        x = s * hw
        k.face([(x, -hd, ze), (x, hd, zn), (x, 0.4, zr)], main, 0.92, out=(s, 0, 0))
        k.face([(x, 0.5, 0.1), (x, hd, 0.1), (x, hd, zn), (x, 0.5, ze - 0.3)], main, 0.88, out=(s, 0, 0))
        # poles: the front corner and the taller one under the ridge
        k.cyl((x - s * 0.15, -hd + 0.15), 0.17, 0, ze + 0.1, 'wood', 0.95, seg=5, cap='t')
        k.cyl((x - s * 0.15, 0.4), 0.19, 0, zr + 0.5, 'wood', 0.9, seg=5, cap='t')
        k.ball((x - s * 0.15, 0.4, zr + 0.6), 0.26, 'wood_dark', 1.0)
    k.box((-hw + 0.1, 0.34, zr - 0.08), (hw - 0.1, 0.46, zr + 0.06), 'wood', 0.9, skip='')
    # the counter: planks on trestles
    k.box((-4.7, -hd + 0.7, 2.25), (4.7, -hd + 3.0, 2.5), 'wood', 1.0, skip='')
    for xx in (-4.0, 4.0):
        k.box((xx - 0.2, -hd + 0.9, 0), (xx + 0.2, -hd + 2.8, 2.25), 'wood_dark', 1.0, skip='bt')
    k.face([(-4.7, -hd + 0.72, 0.5), (4.7, -hd + 0.72, 0.5), (4.7, -hd + 0.72, 2.25), (-4.7, -hd + 0.72, 2.25)], stripe, 0.8, out=(0, -1, 0))
    wares = [('fruit_red', 'fruit_yellow', 'fruit_green'), ('cloth_cream', 'cloth_blue', 'cloth_red'),
             ('fruit_green', 'fruit_yellow', 'fruit_red'), ('gold', 'bronze', 'cloth_cream')][v]
    for i, m in enumerate(wares):
        x = -3.0 + i * 3.0
        if v == 1:               # bolts of cloth
            for j in range(2):
                k.at((x, -hd + 1.5 + j * 0.75, 2.5 + 0.36), 0.1 * (i - 1), 0, math.pi / 2)
                k.cyl((0, 0), 0.36, -1.1, 1.1, m if j == 0 else wares[(i + 1) % 3], 1.0, seg=6, cap='tb')
                k.pop()
        elif v == 3:             # pots and pans
            if m == 'cloth_cream':
                sack(k, (x, -hd + 1.8, 2.5), r=0.8, h=1.2)
            else:
                k.lathe((x - 0.5, -hd + 1.8), [(0.45, 2.5), (0.75, 2.8), (0.7, 3.3), (0.45, 3.45), (0.5, 3.6), (0.4, 3.6)], m, 1.0, seg=7)
                k.lathe((x + 0.7, -hd + 1.6), [(0.35, 2.5), (0.5, 2.7), (0.35, 3.0), (0.3, 3.0)], m, 0.9, seg=6)
        else:                    # a basket of fruit
            k.lathe((x, -hd + 1.85), [(0.75, 2.5), (1.05, 3.0), (1.0, 3.0), (0.72, 2.6)], 'basket', 1.0, seg=8)
            for (dx, dy, dz) in ((-0.45, 0, 0), (0.45, 0.1, 0), (0, 0.5, 0.02), (0, -0.35, 0.05), (0.05, 0.08, 0.4)):
                k.ball((x + dx, -hd + 1.85 + dy, 3.02 + dz), 0.42, m, 0.92 + 0.14 * k.rng.random())
    # stock behind the counter
    crate(k, (-3.2, 2.6, 0), (1.3, 1.1, 0.8), 1.0, yaw=0.15)
    sack(k, (2.6, 2.4, 0), r=1.1, h=1.7)
    return k.finish(ao=0.6, ao_dist=4.0, dirt=1.0)


def tent_down(name, v):
    """A trampled tent: the striped cloth lying in a rumpled oval with its two poles across it."""
    main, stripe = TENT[v]
    k = K(name, 60 + v)
    nx, ny = 10, 5
    rx, ry = 8.0, 4.5

    def pt(i, j):
        u, t = i / nx * 2 - 1, j / ny * 2 - 1
        # square -> disc, so the grid has an oval outline
        x = u * math.sqrt(max(0.0, 1 - t * t / 2)) * rx
        y = t * math.sqrt(max(0.0, 1 - u * u / 2)) * ry
        edge = max(abs(u), abs(t))
        z = 0.12 + (1 - edge ** 2) * (0.45 + 0.42 * math.sin(u * 7.6 + v) * math.cos(t * 4.6 + v * 0.7) + 0.2 * math.sin(u * 13 + t * 9))
        return Vector((x, y, max(0.1, z)))

    def nrm_at(i, j):
        e = 0.3
        a, b = pt(i + e, j) - pt(i - e, j), pt(i, j + e) - pt(i, j - e)
        return a.cross(b).normalized()
    for i in range(nx):
        for j in range(ny):
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            ns = {tuple(round(c, 3) for c in pt(*ij)): nrm_at(*ij) for ij in q}
            k.face([pt(*ij) for ij in q], main if (i // 2) % 2 == 0 else stripe, 0.9 + 0.12 * ((i + j) % 2), out=(0, 0, 1),
                   nrm=lambda co, ns=ns: ns.get(tuple(round(c, 3) for c in co), (0, 0, 1)))
    k.at((-1.5, 0.6, 1.0), 0.35 + 0.2 * v)
    k.at((0, 0, 0), 0, math.pi / 2)
    k.cyl((0, 0), 0.2, -6.5, 6.5, 'wood', 1.0, seg=5, cap='tb')
    k.pop()
    k.pop()
    k.at((2.0, -0.8, 0.95), -0.5 + 0.15 * v)
    k.at((0, 0, 0), 0, math.pi / 2)
    k.cyl((0, 0), 0.19, -5.0, 5.0, 'wood', 0.9, seg=5, cap='tb')
    k.pop()
    k.pop()
    return k.finish(ao=0.5, ao_dist=2.0, dirt=0.0)


def stall(name):
    """Fruit stall 10 x 6: a crate of red apples, a barrel with green ones, a small box of yellow fruit."""
    k = K(name, 71)
    crate(k, (-2.3, -0.1, 0), (2.5, 2.3, 1.45), 1.05, open_top='interior')
    for (x, y) in ((-3.6, -1.1), (-2.3, -1.2), (-1.0, -1.0), (-3.5, 0.5), (-2.2, 0.4), (-0.9, 0.7), (-3.0, -0.3), (-1.6, -0.2), (-2.9, 1.4), (-1.5, 1.5)):
        k.ball((x, y, 3.0 + 0.25 * h01(int(x * 10), int(y * 10))), 0.7, 'fruit_red', 0.9 + 0.2 * h01(int(x * 7), int(y * 3), 2))
    barrel(k, (2.9, 0.6, 0), r=1.9, h=3.6)
    for (x, y) in ((2.4, 0.3), (3.5, 0.9), (2.7, 1.3), (3.3, 0.0)):
        k.ball((x, y, 3.75), 0.62, 'fruit_green', 0.9 + 0.2 * h01(int(x * 10), 5))
    crate(k, (2.55, -2.0, 0), (1.85, 0.7, 0.72), 0.92, open_top='interior')
    for x in (1.4, 2.2, 3.0, 3.7):
        k.ball((x, -2.0, 1.5), 0.5, 'fruit_yellow', 0.92 + 0.16 * h01(int(x * 10), 9))
    return k.finish(ao=0.6, ao_dist=3.0, dirt=1.0)


def stall_down(name, v):
    rng = random.Random(srand('stalldown', v))
    k = K(name, 80 + v)
    for i in range(7):
        k.obox((rng.uniform(-3.8, 3.8), rng.uniform(-2.2, 2.2), 0.18 + 0.1 * i), (rng.uniform(1.4, 2.4), 0.45, 0.12), 'wood',
               rng.choice([0.85, 1.0, 1.12]), yaw=rng.uniform(0, TAU), roll=rng.uniform(-0.15, 0.15), skip='b')
    for m in ('fruit_red', 'fruit_red', 'fruit_yellow', 'fruit_green', 'fruit_red', 'fruit_green', 'fruit_yellow'):
        k.ball((rng.uniform(-4.2, 4.2), rng.uniform(-2.5, 2.5), 0.45), 0.55, m, rng.uniform(0.85, 1.05), squash=0.8)
    # a barrel hoop and its staves, splayed
    cx, cy = rng.uniform(-2, 2), rng.uniform(-1, 1)
    k.loft([k.ring((cx, cy), 1.7, 0.05, 8), k.ring((cx, cy), 1.75, 0.4, 8)], 'iron', 1.0)
    k.loft([k.ring((cx, cy), 1.6, 0.4, 8), k.ring((cx, cy), 1.6, 0.05, 8)], 'iron', 0.8)
    for i in range(4):
        a = TAU * i / 4 + rng.uniform(-0.3, 0.3)
        k.obox((cx + math.cos(a) * 1.9, cy + math.sin(a) * 1.9, 0.2), (1.5, 0.28, 0.08), 'wood', rng.uniform(0.85, 1.05), yaw=a, pitch=-0.15, skip='b')
    return k.finish(ao=0.5, ao_dist=2.0, dirt=0.0)


def lamp(name):
    """Street lamp: a stone foot, a wrought-iron post 9 tall, a lantern with its glowing panes."""
    k = K(name, 90)
    k.lathe((0, 0), [(0.95, 0), (0.95, 0.45), (0.7, 0.7), (0.5, 0.75)], 'stone_pale', 1.0, seg=8, smooth=False)
    k.lathe((0, 0), [(0.42, 0.72), (0.3, 1.2), (0.24, 1.3), (0.36, 1.45), (0.22, 1.7), (0.2, 6.0), (0.36, 6.2), (0.22, 6.35), (0.22, 6.6)],
            'iron', 1.0, seg=6)
    for (ax, ay) in ((0.55, 0), (-0.55, 0), (0, 0.55), (0, -0.55)):      # scrolled brackets under the lantern
        k.beam((ax * 0.4, ay * 0.4, 5.9), (ax * 1.3, ay * 1.3, 6.62), 0.1, 0.1, 'iron', 1.0, out=(-ay, ax, 0), faces='fs')
    k.box((-0.82, -0.82, 6.55), (0.82, 0.82, 6.8), 'iron', 1.0, skip='')
    k.box((-0.62, -0.62, 6.8), (0.62, 0.62, 8.25), 'lamp_glow', 1.0, skip='bt')
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.box((sx * 0.7 - 0.09, sy * 0.7 - 0.09, 6.8), (sx * 0.7 + 0.09, sy * 0.7 + 0.09, 8.3), 'iron', 1.0, skip='bt')
    k.box((-0.85, -0.85, 8.25), (0.85, 0.85, 8.4), 'iron', 1.0, skip='')
    k.pyramid((-1.0, -1.0, 8.4), (1.0, 1.0), 9.1, 'iron', 1.0)
    k.ball((0, 0, 9.15), 0.17, 'iron', 1.0)
    return k.finish(ao=0.45, ao_dist=2.5, dirt=0.8)


def rubble(name, v, big=False):
    """A pile of hewn blocks the boss can shove about: one on top of a ring of others, chips round them."""
    rng = random.Random(srand('rubble', v, big))
    k = K(name, 100 + v + (10 if big else 0))
    n = 7 if big else 5
    R = 4.4 if big else 3.0
    for i in range(n):
        a = TAU * i / (n - 1) + rng.uniform(-0.3, 0.3)
        r = (0.0 if i == 0 else rng.uniform(0.62, 0.8) * R)
        s = rng.uniform(0.75, 1.15) * (1.25 if big else 1.0) * (1.2 if i == 0 else 1.0)
        z = s * 0.62 + (1.1 if i == 0 else 0.0)
        k.block((math.cos(a) * r, math.sin(a) * r, z), (s, s * rng.uniform(0.7, 0.95), s * 0.62), 'stone',
                stone_tone(rng, 0.3, 0.98), yaw=rng.uniform(0, TAU), pitch=rng.uniform(-0.3, 0.3), roll=rng.uniform(-0.3, 0.3),
                rng=rng, jit=0.22, skip='b' if i else '')
    for i in range(6 if big else 4):
        a, r = rng.uniform(0, TAU), rng.uniform(0.5, 1.0) * R
        s = rng.uniform(0.25, 0.45)
        k.block((math.cos(a) * r, math.sin(a) * r, s * 0.5), (s, s * 0.8, s * 0.5), 'stone', stone_tone(rng, 0.3, 0.9), yaw=rng.uniform(0, 3),
                rng=rng, jit=0.3)
    return k.finish(ao=0.6, ao_dist=3.0, dirt=0.8)


def fountain(name, stage=0):
    """Round basin (rules radius 8) of twelve curb stones with a coping, a turned pedestal carrying an upper bowl.
    The spout is drawn by the engine from z = 7."""
    rng = random.Random(srand('fountain'))
    k = K(name, 110)
    n = 12
    R0, R1 = 8.6, 6.9
    broken = set()
    if stage >= 1:
        broken = {3}
    if stage >= 2:
        broken = {3, 4, 9}

    def radial(co):
        return Vector((co.x, co.y, 0))

    def inward(co):
        return Vector((-co.x, -co.y, 0))
    p = lambda r, a, z: (math.cos(a) * r, math.sin(a) * r, z)
    sub = 2
    for i in range(n):
        h = 2.55 if i not in broken else rng.uniform(0.9, 1.6)
        col = stone_tone(rng, 0.16)
        for q in range(sub):
            a0, a1 = TAU * (i + q / sub) / n, TAU * (i + (q + 1) / sub) / n
            k.face([p(R0, a0, 0), p(R0, a1, 0), p(R0, a1, h), p(R0, a0, h)], 'stone', col, out=(math.cos(a0), math.sin(a0), 0), nrm=radial)
            k.face([p(R1, a1, 0.5), p(R1, a0, 0.5), p(R1, a0, h), p(R1, a1, h)], 'stone', cmul(col, 0.92), out=(-math.cos(a0), -math.sin(a0), 0),
                   nrm=inward)
            if i in broken:
                hj = h + (0.35 if q else -0.2)
                k.face([p(R0, a0, h), p(R0, a1, hj), p(R1, a1, hj), p(R1, a0, h)], 'stone_dark', 1.0, out=(0, 0, 1))
            else:
                # the coping: paler, oversailing a little, with a joint between stones
                ga, gb = a0 + (0.012 if q == 0 else 0), a1 - (0.012 if q == sub - 1 else 0)
                cc = cmul(col, 1.0)
                k.face([p(R0 + 0.22, ga, 3.0), p(R0 + 0.22, gb, 3.0), p(R1 - 0.22, gb, 3.0), p(R1 - 0.22, ga, 3.0)], 'stone_pale', cc, out=(0, 0, 1))
                k.face([p(R0 + 0.22, ga, 2.55), p(R0 + 0.22, gb, 2.55), p(R0 + 0.22, gb, 3.0), p(R0 + 0.22, ga, 3.0)], 'stone_pale', cmul(cc, 0.94),
                       out=(math.cos(a0), math.sin(a0), 0), nrm=radial)
                k.face([p(R1 - 0.22, gb, 2.55), p(R1 - 0.22, ga, 2.55), p(R1 - 0.22, ga, 3.0), p(R1 - 0.22, gb, 3.0)], 'stone_pale', cmul(cc, 0.88),
                       out=(-math.cos(a0), -math.sin(a0), 0), nrm=inward)
        if i in broken:
            for (aa, s) in ((TAU * i / n, 1), (TAU * (i + 1) / n, -1)):
                if (i + (0 if s > 0 else 1)) % n in broken and s < 0:
                    continue
                k.face([p(R0, aa, h), p(R1, aa, h), p(R1, aa, 3.0), p(R0, aa, 3.0)], 'stone_dark', 0.95,
                       out=(-math.sin(aa) * s, math.cos(aa) * s, 0))
    wl = 2.1 if stage < 2 else 1.0
    k.face([p(R1, TAU * i / 24, wl) for i in range(24)], 'water', 1.0, out=(0, 0, 1))
    k.lathe((0, 0), [(1.9, 0.4), (1.9, wl + 0.5), (1.55, wl + 0.75), (1.2, wl + 1.0), (1.05, 4.4), (1.3, 4.65), (1.0, 4.9), (1.1, 5.2),
                     (2.4, 5.8), (3.3, 6.25), (3.4, 6.62), (3.05, 6.62), (2.8, 6.3)], 'stone_pale', 0.97, seg=14,
            colfn=lambda i, kk: 0.92 + 0.1 * ((i * 3 + kk) % 4) / 4)
    k.face(k.ring((0, 0), 2.85, 6.42, 14), 'water', 1.0, out=(0, 0, 1))
    k.lathe((0, 0), [(0.55, 6.4), (0.4, 6.9), (0.75, 7.25), (0.5, 7.7), (0.2, 8.0), (0, 8.3)], 'stone_pale', 1.0, seg=8)
    if stage >= 1:
        for a in (0.4, 2.6, 4.4, 5.6)[:2 + stage]:
            crack(k, 0, 2.5, 2.3, 0, rng, width=0.3, mapfn=lambda u, z, a=a: p(R0 + 0.03, a + u / R0, z),
                  outfn=lambda u, z, a=a: (math.cos(a), math.sin(a), 0), segl=0.8)
        for _ in range(3 + 2 * stage):
            a = TAU * (3.5 + rng.uniform(-1.2, 1.2)) / n
            r = rng.uniform(9.2, 11.0)
            s = rng.uniform(0.5, 0.9)
            k.block((math.cos(a) * r, math.sin(a) * r, s * 0.5), (s, s * 0.8, s * 0.5), 'stone', stone_tone(rng, 0.2, 0.95),
                    yaw=rng.uniform(0, 3), rng=rng)
        # water spilling out through the break
        a = TAU * 3.5 / n
        k.face([p(R0 - 0.3, a - 0.2, 0.05), p(R0 + 2.6, a - 0.32, 0.05), p(R0 + 3.2, a + 0.02, 0.05), p(R0 + 2.4, a + 0.3, 0.05), p(R0 - 0.3, a + 0.2, 0.05)],
               'water', 0.9, out=(0, 0, 1))
    return k.finish(ao=0.55, ao_dist=4.0, dirt=1.0)


def fountain_ruin(name):
    rng = random.Random(srand(name))
    k = K(name, 7)
    n = 12
    for i in range(n):
        if rng.random() < 0.3:
            continue
        a = TAU * (i + 0.5) / n
        h = rng.uniform(0.9, 2.4)
        k.block((math.cos(a) * 7.7, math.sin(a) * 7.7, h / 2), (0.9, 2.0, h / 2), 'stone', stone_tone(rng, 0.2), yaw=a, rng=rng, jit=0.12)
    k.lathe((0.3, -0.2), [(1.9, 0.1), (1.8, 0.7), (1.3, 1.0), (1.1, 1.5), (0, 1.3)], 'stone_pale', 0.92, seg=8)
    k.face([(math.cos(TAU * i / 10) * 5.5 * (0.85 + 0.25 * rng.random()), math.sin(TAU * i / 10) * 5.5 * (0.85 + 0.25 * rng.random()) - 0.6, 0.1)
            for i in range(10)], 'water', 0.85, out=(0, 0, 1))
    k.at((3.4, 2.2, 0.5), 0.8, 0.5, 0.3)       # the upper bowl, fallen
    k.lathe((0, 0), [(0.9, -0.4), (2.6, 0.2), (3.0, 0.55), (2.6, 0.5), (0.5, 0.0)], 'stone_pale', 0.9, seg=10)
    k.pop()
    for _ in range(8):
        a, r = rng.uniform(0, TAU), rng.uniform(2.5, 6.5)
        s = rng.uniform(0.4, 0.9)
        k.block((math.cos(a) * r, math.sin(a) * r, s * 0.45), (s, s * 0.8, s * 0.45), 'stone', stone_tone(rng, 0.25, 0.95), yaw=rng.uniform(0, 3), rng=rng)
    return k.finish(ao=0.55, ao_dist=3.0, dirt=0.8)


def decal_drain(name):
    """A gutter drain: a stone slab with an iron grating let into it."""
    k = K(name, 120)
    k.box((-1.6, -1.6, 0.0), (1.6, 1.6, 0.1), 'stone_dark', 1.0, skip='b')
    k.face([(-1.15, -1.15, 0.11), (1.15, -1.15, 0.11), (1.15, 1.15, 0.11), (-1.15, 1.15, 0.11)], 'interior', 0.7, out=(0, 0, 1))
    for x in (-0.86, -0.29, 0.29, 0.86):
        k.box((x - 0.13, -1.15, 0.1), (x + 0.13, 1.15, 0.17), 'iron', 1.0, skip='bns')
    k.box((-1.25, -0.1, 0.1), (1.25, 0.1, 0.15), 'iron', 1.0, skip='bew')
    return k.finish(ao=0.3, ao_dist=1.0, floor=None, dirt=0.0, grain=0.5, bleach=0.0)


def decal_straw(name):
    rng = random.Random(5)
    k = K(name, 121)
    for _ in range(11):
        k.obox((rng.uniform(-1.5, 1.5), rng.uniform(-1.0, 1.0), 0.06), (rng.uniform(0.9, 1.7), 0.07, 0.03), 'thatch',
               rng.uniform(0.8, 1.1), yaw=rng.uniform(0, TAU), skip='bnsew')
    return k.finish(ao=0.0, floor=None, dirt=0.0, grain=0.5, bleach=0.0)


def decal_puddle(name):
    k = K(name, 122)
    rs = [1.9, 1.6, 1.5, 1.7, 1.8, 1.4, 1.3, 1.6, 1.7, 1.5, 1.9, 1.6]
    k.face([(math.cos(TAU * i / 12) * rs[i] * 1.2, math.sin(TAU * i / 12) * rs[i] * 0.8, 0.04) for i in range(12)], 'water', 1.0, out=(0, 0, 1))
    return k.finish(ao=0.0, floor=None, dirt=0.0, grain=0.2, bleach=0.0)


# ------------------------------------------------------------------------------------------------ canals and bridges

def canal(name):
    """One whole canal, 320 x 18 (origin at its centre): quay walls down to the bed, coping stones on both banks,
    steps down to the water, mooring rings. The water surface is the engine's: it stands at about z = -1.6."""
    rng = random.Random(srand('canal'))
    k = K(name, 130)
    L, hd, zb = 320.0, 9.0, -6.5
    # the north quay wall (the one the camera sees): two courses above the water, the lower one green and damp, then
    # big plain blocks down to the bed
    masonry(k, (-L / 2, hd), (L / 2, hd), -1.3, 0.0, rng, (0, -1, 0), course=1.3, block=3.4, vary=0.2, base=0.9)
    masonry(k, (-L / 2, hd), (L / 2, hd), -2.6, -1.3, rng, (0, -1, 0), course=1.3, block=3.4, vary=0.2, base=(0.62, 0.74, 0.58))
    masonry(k, (-L / 2, hd), (L / 2, hd), zb, -2.6, rng, (0, -1, 0), course=3.9, block=20.0, vary=0.1, base=(0.5, 0.6, 0.5))
    masonry(k, (L / 2, -hd), (-L / 2, -hd), zb, 0.0, rng, (0, 1, 0), course=6.5, block=40.0, vary=0.1, base=0.66)
    # coping stones: a raised lip of pale stone along both banks
    for s in (1, -1):
        y0, y1 = (hd, hd + 2.4) if s > 0 else (-hd - 2.4, -hd)
        x = -L / 2
        while x < L / 2 - 1e-3:
            ln = min(rng.uniform(5.2, 8.0), L / 2 - x)
            if L / 2 - x - ln < 2.5:
                ln = L / 2 - x
            c = stone_tone(rng, 0.16, 1.0)
            xa, xb = x + 0.05, x + ln - 0.05
            k.face([(xa, y0, 0.7), (xb, y0, 0.7), (xb, y1, 0.7), (xa, y1, 0.7)], 'stone_pale', c, out=(0, 0, 1))
            k.face([(xa, y0, 0.0), (xb, y0, 0.0), (xb, y0, 0.7), (xa, y0, 0.7)], 'stone_pale', cmul(c, 0.9), out=(0, -1, 0))
            x += ln
        k.face([(L / 2, y1, 0.0), (-L / 2, y1, 0.0), (-L / 2, y1, 0.7), (L / 2, y1, 0.7)], 'stone_pale', 0.85, out=(0, 1, 0))
    # weed and moss where the wall meets the water
    for i in range(22):
        x0 = -L / 2 + 4 + (L - 14) * (i + rng.random() * 0.8) / 22
        w = rng.uniform(2.5, 6)
        k.face([(x0, hd - 0.1, -2.1), (x0 + w, hd - 0.1, -2.1), (x0 + w * 0.75, hd - 0.1, -1.0 - rng.uniform(0, 0.5)),
                (x0 + w * 0.3, hd - 0.1, -0.85 - rng.uniform(0, 0.4))], 'moss', rng.uniform(0.7, 0.95), out=(0, -1, 0))
    k.face([(-L / 2, -hd, zb), (L / 2, -hd, zb), (L / 2, hd, zb), (-L / 2, hd, zb)], 'interior', 1.0, out=(0, 0, 1))
    # two flights of steps down to the water, and iron mooring rings
    for x in (-118.0, 44.0):
        for j in range(4):
            k.box((x - 3, hd - 1.2 - j * 1.1, -0.65 * (j + 1)), (x + 3, hd, -0.65 * j), 'stone_pale', 0.95 - 0.07 * j, skip='bn')
    for x in (-140, -96, -62, -20, 14, 70, 102, 138):
        k.box((x - 0.12, hd - 0.3, -0.5), (x + 0.12, hd, -0.25), 'iron', 1.0, skip='n')
        ring_o = [(x + math.cos(TAU * i / 6) * 0.5, hd - 0.2, -0.85 + math.sin(TAU * i / 6) * 0.5) for i in range(6)]
        ring_i = [(x + math.cos(TAU * i / 6) * 0.32, hd - 0.2, -0.85 + math.sin(TAU * i / 6) * 0.32) for i in range(6)]
        for i in range(6):
            j = (i + 1) % 6
            k.face([ring_o[i], ring_o[j], ring_i[j], ring_i[i]], 'iron', 1.0, out=(0, -1, 0))
    return k.finish(ao=0.5, ao_dist=3.0, floor=None, dirt=0.0)


def canal_water(name):
    k = K(name, 131)
    k.face([(-160, -9, -2.2), (160, -9, -2.2), (160, 9, -2.2), (-160, 9, -2.2)], 'water', 1.0, out=(0, 0, 1))
    return k.finish(ao=0.0, floor=None, dirt=0.0, grain=0.0, bleach=0.0)


def canal_fill(name, v):
    """A 6 x 6 water cell filled with rubble up to street level (a causeway the boss made)."""
    rng = random.Random(srand('fill', v))
    k = K(name, 140 + v)
    k.face([(-3, -3, -1.5), (3, -3, -1.5), (3, 3, -1.5), (-3, 3, -1.5)], 'stone_dark', 0.7, out=(0, 0, 1))
    for i in range(6):
        s = rng.uniform(1.2, 1.8)
        x, y = (-1.6, 0.0, 1.6)[i % 3] + rng.uniform(-0.5, 0.5), (-1.5, 1.5)[i // 3] + rng.uniform(-0.5, 0.5)
        top = rng.uniform(-0.4, 0.35)
        k.block((x, y, top - s * 0.7), (s, s * rng.uniform(0.75, 1.0), s * 0.7), 'stone', stone_tone(rng, 0.3, 0.9),
                yaw=rng.uniform(0, TAU), pitch=rng.uniform(-0.15, 0.15), rng=rng, jit=0.2)
    for i in range(5):
        s = rng.uniform(0.35, 0.6)
        k.block((rng.uniform(-2.6, 2.6), rng.uniform(-2.6, 2.6), 0.2), (s, s * 0.8, s * 0.6), 'stone', stone_tone(rng, 0.3, 0.85), yaw=rng.uniform(0, 3),
                rng=rng, jit=0.3)
    k.obox((rng.uniform(-1, 1), rng.uniform(-1, 1), 0.1), (2.2, 0.32, 0.28), 'wood_dark', 1.1, yaw=rng.uniform(0, 3), skip='b')
    return k.finish(ao=0.55, ao_dist=2.5, floor=None, dirt=0.0)


def bridge(name):
    """Stone bridge 36 x 24 over an 18-wide canal: a flat deck of setts at street level, parapets with copings and
    end piers on the west and east edges, an arch ring below."""
    rng = random.Random(srand('bridge'))
    k = K(name, 150)
    hw, hd = 18.0, 12.0
    ny = 8
    for j in range(ny):        # the deck: courses of setts across the way
        ya, yb = -hd + 2 * hd * j / ny, -hd + 2 * hd * (j + 1) / ny
        x = -hw + 3
        off = (j % 2) * 1.9
        while x < hw - 3 - 1e-3:
            ln = min((3.8 if x > -hw + 3 or not off else off) * rng.uniform(0.85, 1.15), hw - 3 - x)
            if hw - 3 - x - ln < 1.2:
                ln = hw - 3 - x
            k.face([(x + 0.04, ya + 0.04, 0.12), (x + ln - 0.04, ya + 0.04, 0.12), (x + ln - 0.04, yb - 0.04, 0.12), (x + 0.04, yb - 0.04, 0.12)],
                   'cobble', stone_tone(rng, 0.2, 1.0), out=(0, 0, 1))
            x += ln
    k.face([(-hw + 3, -hd, 0.08), (hw - 3, -hd, 0.08), (hw - 3, hd, 0.08), (-hw + 3, hd, 0.08)], 'crack', 1.3, out=(0, 0, 1))
    for s in (-1, 1):
        x0, x1 = (hw - 3, hw) if s > 0 else (-hw, -hw + 3)
        xi, xo = (x0, x1) if s > 0 else (x1, x0)            # the deck side, the water side
        masonry(k, (xi, -hd + 2.6), (xi, hd - 2.6), 0.0, 3.2, rng, (-s, 0, 0), course=1.6, block=3.2)
        masonry(k, (xo, -hd + 2.6), (xo, hd - 2.6), 0.0, 3.2, rng, (s, 0, 0), course=1.6, block=3.2)
        y = -hd + 2.6
        while y < hd - 2.6 - 1e-3:           # coping stones
            ln = min(rng.uniform(3.0, 4.4), hd - 2.6 - y)
            if hd - 2.6 - y - ln < 1.5:
                ln = hd - 2.6 - y
            c = stone_tone(rng, 0.14)
            k.box((x0 - 0.3, y + 0.04, 3.2), (x1 + 0.3, y + ln - 0.04, 3.8), 'stone_pale', c, skip='b')
            y += ln
        for y in (-hd + 1.2, hd - 1.2):      # end piers
            masonry(k, (x0 - 0.4, y - 1.4), (x1 + 0.4, y - 1.4), 0, 4.6, rng, (0, -1, 0), course=1.55, block=2.0)
            masonry(k, (x1 + 0.4, y + 1.4), (x0 - 0.4, y + 1.4), 0, 4.6, rng, (0, 1, 0), course=2.3, block=3.8)
            masonry(k, (xi - s * 0.4, y - 1.4), (xi - s * 0.4, y + 1.4), 0, 4.6, rng, (-s, 0, 0), course=1.55, block=1.6)
            masonry(k, (xo + s * 0.4, y - 1.4), (xo + s * 0.4, y + 1.4), 0, 4.6, rng, (s, 0, 0), course=2.3, block=2.8)
            k.box((x0 - 0.6, y - 1.6, 4.6), (x1 + 0.6, y + 1.6, 4.95), 'stone_pale', 1.0, skip='')
            k.pyramid((x0 - 0.45, y - 1.45, 4.95), (x1 + 0.45, y + 1.45), 5.5, 'stone_pale', 0.96)
        # the outer face down to the water with the arch cut in it, its ring of voussoirs standing proud
        x = s * hw
        za = -6.5
        arch = [(-7.5 + 15 * i / 8, -1.2 - 4.6 * (1 - math.sin(math.pi * i / 8))) for i in range(9)]
        k.face([(x, -9, za), (x, -7.5, za), (x, -7.5, arch[0][1]), (x, -9, 0)], 'stone', 0.8, out=(s, 0, 0))
        k.face([(x, 7.5, za), (x, 9, za), (x, 9, 0), (x, 7.5, arch[8][1])], 'stone', 0.8, out=(s, 0, 0))
        for i in range(8):
            k.face([(x, arch[i][0], arch[i][1]), (x, arch[i + 1][0], arch[i + 1][1]), (x, arch[i + 1][0], 0), (x, arch[i][0], 0)],
                   'stone', 0.84 + 0.1 * rng.random(), out=(s, 0, 0))
            c = 1.0 if i % 2 else 0.9
            lo0, lo1 = arch[i], arch[i + 1]
            k.face([(x + s * 0.2, lo0[0], lo0[1]), (x + s * 0.2, lo1[0], lo1[1]), (x + s * 0.2, lo1[0] * 1.02, min(-0.1, lo1[1] + 1.1)),
                    (x + s * 0.2, lo0[0] * 1.02, min(-0.1, lo0[1] + 1.1))], 'stone_pale', c, out=(s, 0, 0))
        # the underside of the arch, seen along the canal
        for i in range(8):
            k.face([(x, arch[i][0], arch[i][1]), (x, arch[i + 1][0], arch[i + 1][1]), (x - s * 3.0, arch[i + 1][0], arch[i + 1][1]),
                    (x - s * 3.0, arch[i][0], arch[i][1])], 'stone_dark', 0.8, out=(0, -1 if i < 4 else 1, -1))
    return k.finish(ao=0.55, ao_dist=4.0, floor=None, dirt=0.0)


# ------------------------------------------------------------------------------------------------ walls

def merlon(k, lo, hi, rng, m='stone', cap=True, base=1.0):
    """One merlon: a block of the parapet with a weathered sloping cap stone."""
    x0, y0, z0 = lo
    x1, y1, z1 = hi
    c = stone_tone(rng, 0.16, base)
    if cap:
        k.box((x0, y0, z0), (x1, y1, z1 - 0.45), m, c, skip='bt')
        k.box((x0 - 0.12, y0 - 0.12, z1 - 0.45), (x1 + 0.12, y1 + 0.12, z1), 'stone_pale', cmul(c, 0.98), skip='b')
    else:
        k.box((x0, y0, z0), (x1, y1, z1), m, c, skip='b')


def side_wall(name, arch=False, mirror=False):
    """City side wall, one 49.5-long tile (4 tiles = the 198 px between canals). West side: city face = +X.
    Origin: centre of the 6-wide footprint. 20 tall + merlons along the outer edge."""
    rng = random.Random(srand('sidewall', arch))
    k = K(name, 160 + (1 if arch else 0), mirror=mirror)
    hl, H = 24.75, 20.0
    # the city face: a battered foot, coursed rubble above
    if not arch:
        masonry(k, (3.0, -hl), (3.0, hl), 0, 2.4, rng, (1, 0, 0.3), course=1.2, block=4.6, base=0.9,
                mapfn=lambda u, z: (3.0 + 0.7 * (1 - z / 2.4), -hl + u, z))
        masonry(k, (3.0, -hl), (3.0, hl), 2.4, H, rng, (1, 0, 0), course=2.2, block=4.6, grad=0.1)
    else:
        # round the culvert: the face in pieces either side and above the opening
        masonry(k, (3.0, -hl), (3.0, -9.6), 0, 6.8, rng, (1, 0, 0), course=2.27, block=4.6, base=0.94)
        masonry(k, (3.0, 9.6), (3.0, hl), 0, 6.8, rng, (1, 0, 0), course=2.27, block=4.6, base=0.94)
        masonry(k, (3.0, -hl), (3.0, hl), 6.8, H, rng, (1, 0, 0), course=2.2, block=4.6, grad=0.1)
    k.face([(-3, hl, 0), (-3, -hl, 0), (-3, -hl, H), (-3, hl, H)], 'stone', 0.82, out=(-1, 0, 0))
    for j in range(6):         # the wall walk: flags
        ya, yb = -hl + 49.5 * j / 6, -hl + 49.5 * (j + 1) / 6
        k.face([(-3, ya, H), (3, ya, H), (3, yb, H), (-3, yb, H)], 'stone_dark', stone_tone(rng, 0.14, 1.12), out=(0, 0, 1))
    k.face([(-3, -hl, 0), (3, -hl, 0), (3, -hl, H), (-3, -hl, H)], 'stone', 0.9, out=(0, -1, 0))
    k.face([(3, hl, 0), (-3, hl, 0), (-3, hl, H), (3, hl, H)], 'stone', 0.82, out=(0, 1, 0))
    for i in range(8):
        y = -hl + 49.5 * (i + 0.5) / 8
        merlon(k, (-3, y - 1.7, H), (-0.6, y + 1.7, H + 3.2), rng)
    k.box((-3, -hl, H), (-0.9, hl, H + 1.1), 'stone', 0.95, skip='bew')         # the parapet between the merlons
    k.box((2.2, -hl, H), (3.0, hl, H + 1.0), 'stone_pale', 0.92, skip='bns')     # a kerb on the town side
    # a string course under the walk, and putlog holes
    k.box((3.0, -hl, H - 1.6), (3.3, hl, H - 1.0), 'stone_pale', 0.9, skip='wns')
    for i in range(5):
        y = -hl + 49.5 * (i + 0.5) / 5 + rng.uniform(-1, 1)
        if arch and abs(y) < 11:
            continue
        k.face([(3.03, y - 0.35, 11.2), (3.03, y + 0.35, 11.2), (3.03, y + 0.35, 11.9), (3.03, y - 0.35, 11.9)], 'crack', 1.0, out=(1, 0, 0))
    if arch:
        # the culvert the canal runs out through: a dark mouth, a ring of voussoirs, an iron grille
        n = 10
        prof = [(-9 * math.cos(math.pi * i / n), 2.2 + 3.4 * math.sin(math.pi * i / n)) for i in range(n + 1)]
        k.face([(3.0, -9, -3.0)] + [(3.0, y, z) for (y, z) in prof] + [(3.0, 9, -3.0)], 'interior', 0.75, out=(1, 0, 0))
        for i in range(n):
            (ya, za), (yb, zb) = prof[i], prof[i + 1]
            am = math.pi * (i + 0.5) / n
            oy, oz = -math.cos(am) * 1.5, math.sin(am) * 1.5
            c = stone_tone(rng, 0.12, 1.0 if i % 2 else 0.92)
            q = [(3.28, ya, za), (3.28, yb, zb), (3.28, yb + oy, zb + oz), (3.28, ya + oy, za + oz)]
            k.face(q, 'stone_pale', c, out=(1, 0, 0))
            k.face([(3.0, ya + oy, za + oz), (3.0, yb + oy, zb + oz), (3.28, yb + oy, zb + oz), (3.28, ya + oy, za + oz)], 'stone_pale', c,
                   out=(0, oy, oz))
        for s in (-1, 1):       # the jambs down to the water
            k.box((3.0, s * 9 - (1.5 if s > 0 else 0), -3.0), (3.28, s * 9 + (0 if s > 0 else 1.5), 2.2), 'stone_pale', 0.92, skip='wb')
        for j in range(5):
            y = -6.6 + j * 3.3
            top = 2.2 + 3.4 * math.sqrt(max(0.0, 1 - (y / 9) ** 2)) - 0.1
            k.box((3.06, y - 0.16, -3.0), (3.36, y + 0.16, top), 'iron', 1.0, skip='bwt')
        for z in (0.2, 3.0):
            k.box((3.1, -8.6, z - 0.14), (3.4, 8.6, z + 0.14), 'iron', 1.0, skip='wns')
    return k.finish(ao=0.5, ao_dist=5.0, dirt=2.5)


def south_wall(name, ruin):
    """The south edge of the map, 320 x 14 (origin at its centre, world (160, 1343))."""
    rng = random.Random(srand('southwall', ruin))
    k = K(name, 170 + (1 if ruin else 0))
    if ruin:
        # a ragged bank of broken stone and dust where the wall was thrown down
        x = -160.0
        while x < 160:
            wseg = min(rng.uniform(16, 26), 160 - x)
            if 160 - x - wseg < 8:
                wseg = 160 - x
            heap(k, clamp(x + wseg / 2, -160 + wseg * 0.55, 160 - wseg * 0.55), rng.uniform(-0.6, 0.6), wseg * 0.55, rng.uniform(5.0, 6.4),
                 rng.uniform(1.4, 2.6), rng, m='grit', seg=9, rings=3)
            x += wseg
        for (sx, sw, sh) in ((14, 9, 11), (70, 7, 7), (118, 12, 13), (196, 8, 8), (251, 11, 12), (300, 7, 9)):
            x0 = sx - 160 - sw / 2
            masonry(k, (x0, -5.0), (x0 + sw, -5.0), 0, sh, rng, (0, -1, 0), course=1.9, block=3.3)
            masonry(k, (x0 + sw, 5.0), (x0, 5.0), 0, sh, rng, (0, 1, 0), course=3.8, block=6.0, base=0.86)
            masonry(k, (x0, 5.0), (x0, -5.0), 0, sh, rng, (-1, 0, 0), course=1.9, block=3.4, base=0.9, m='stone_dark')
            masonry(k, (x0 + sw, -5.0), (x0 + sw, 5.0), 0, sh, rng, (1, 0, 0), course=1.9, block=3.4, base=0.9, m='stone_dark')
            k.face([(x0, -5, sh), (x0 + sw, -5, sh), (x0 + sw, 5, sh), (x0, 5, sh)], 'stone_dark', 1.0, out=(0, 0, 1))
            # the broken top: what is left of the next courses, stepping down
            hh = rng.uniform(2, 3.5)
            k.block((x0 + sw * 0.225, 0, sh + hh / 2), (sw * 0.225, 5.0, hh / 2), 'stone', stone_tone(rng, 0.18), rng=rng, jit=0.05)
            k.block((x0 + sw * 0.6, -1.5, sh + 0.65), (sw * 0.15, 3.5, 0.65), 'stone', stone_tone(rng, 0.18, 0.92), rng=rng, jit=0.08)
            heap(k, x0 + sw / 2, -5.3, sw * 0.6, 1.0, 1.1, rng, m='moss', seg=7, rings=2, col=0.72)
        for _ in range(40):
            s = rng.uniform(0.9, 1.9)
            k.block((rng.uniform(-158, 158), rng.uniform(-7, 9), s * 0.55 + rng.uniform(0, 0.6)), (s, s * 0.8, s * 0.6), 'stone',
                    stone_tone(rng, 0.3, 0.95), yaw=rng.uniform(0, TAU), roll=rng.uniform(-0.3, 0.3), rng=rng, jit=0.2)
    else:
        H = 16.0
        for (x0, x1) in ((-160.0, -22.0), (22.0, 160.0)):
            masonry(k, (x0, -7.0), (x1, -7.0), 0, 2.4, rng, (0, -1, 0.3), course=1.2, block=4.8, base=0.9,
                    mapfn=lambda u, z, x0=x0: (x0 + u, -7.0 - 0.7 * (1 - z / 2.4), z))
            masonry(k, (x0, -7.0), (x1, -7.0), 2.4, H, rng, (0, -1, 0), course=2.27, block=4.8, grad=0.1)
            masonry(k, (x1, 7.0), (x0, 7.0), 0, H, rng, (0, 1, 0), course=8.0, block=23.0, base=0.84)
            n = int((x1 - x0) / 7)
            for i in range(n):
                xa, xb = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
                k.face([(xa, -7, H), (xb, -7, H), (xb, 7, H), (xa, 7, H)], 'stone_dark', stone_tone(rng, 0.14, 1.12), out=(0, 0, 1))
            xi = x1 if x1 < 0 else x0
            masonry(k, (xi, -7.0), (xi, 7.0), 0, H, rng, (1 if x1 < 0 else -1, 0, 0), course=2.27, block=3.5, base=0.9)
            k.box((x0, -7.3, H - 1.6), (x1, -7.0, H - 1.0), 'stone_pale', 0.9, skip='nwe')
            for i in range(n):
                x = x0 + (x1 - x0) * (i + 0.5) / n
                merlon(k, (x - 2, -7, H), (x + 2, -4.6, H + 3.2), rng)
                if i % 2 == 0:
                    merlon(k, (x - 2, 4.6, H), (x + 2, 7, H + 3.2), rng, cap=False, base=0.95)
            k.box((x0, -7, H), (x1, -5.0, H + 1.1), 'stone', 0.95, skip='bew')
        for s in (-1, 1):      # gateposts either side of the 44-wide opening
            x0, x1 = (s * 22 - 6, s * 22) if s < 0 else (s * 22, s * 22 + 6)
            masonry(k, (x0, -8.0), (x1, -8.0), 0, 21, rng, (0, -1, 0), course=1.9, block=2.6)
            masonry(k, (x1, 8.0), (x0, 8.0), 0, 21, rng, (0, 1, 0), course=5.2, block=6.0, base=0.86)
            masonry(k, (x0, 8.0), (x0, -8.0), 0, 21, rng, (-1, 0, 0), course=1.9, block=3.4, base=0.95)
            masonry(k, (x1, -8.0), (x1, 8.0), 0, 21, rng, (1, 0, 0), course=1.9, block=3.4, base=0.95)
            quoins(k, x0, -8.0, 0, 21, rng, 1, h=1.9, long=2.2, short=1.3)
            quoins(k, x1, -8.0, 0, 21, rng, -1, h=1.9, long=2.2, short=1.3)
            k.box((x0 - 0.6, -8.6, 21), (x1 + 0.6, 8.6, 22.2), 'stone_pale', 1.0, skip='')
            spire(k, (x0 - 0.3, -8.3), (x1 + 0.3, 8.3), 22.2, 26.5, 'roof_slate', rng, bands=4)
            # a lantern on a bracket, on the inside of the opening
            xl = s * 22 - s * 0.75
            k.box((xl - 0.45, -9.0, 9.0), (xl + 0.45, -8.1, 10.5), 'lamp_glow', 1.0, skip='')
            k.box((xl - 0.55, -9.1, 8.8), (xl + 0.55, -8.0, 9.0), 'iron', 1.0, skip='')
            k.pyramid((xl - 0.6, -9.15, 10.5), (xl + 0.6, -7.95), 11.1, 'iron', 1.0)
    return k.finish(ao=0.5, ao_dist=5.0, dirt=2.0)
