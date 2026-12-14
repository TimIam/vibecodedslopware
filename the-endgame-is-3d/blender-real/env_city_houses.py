# The Endgame is 3D, real look: the city's buildings (houses, shops, pubs, the inn, the chapel), their damage stages,
# wrecks, ruins and laid-open interiors. Part of env_city.py; the footprints, names and layouts follow the toon twin
# (blender/env_city.py), the forms are rebuilt for the real look (docs/SPEC-REAL.md).

import math
import os
import random
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from env_city_kit import (K, TAU, TENT, cmul, srand, h01, stone_tone, masonry, quoins, foot_rubble, crack, roof_holes,  # noqa: E402
                          _holed, gable_roof, thatch_roof, window, door, chimney, barrel, crate, sack, heap, lerp, clamp,
                          smoothstep)

KINDS = {
    # wall material, wall height, roof material, inset of the street wall, timber?
    'city_house': dict(wall='stone', wh=12.0, timber=False, ins=1.0),
    'city_shop': dict(wall='plaster', wh=12.0, roof='roof_shingle', timber=True, ins=2.2),
    'city_pub': dict(wall='plaster', wh=10.5, roof='thatch', timber=True, ins=2.2),
    'city_inn': dict(wall='plaster', wh=15.0, roof='roof_tile', timber=True, ins=2.0),
    'city_chapel': dict(wall='stone', wh=12.5, roof='roof_slate', timber=False, ins=1.0),
}
NOMINAL = {'n': (24.0, 24.0), 'w': (42.0, 24.0), 'big': (40.0, 48.0)}
FR = 0.24        # how far the oak frame stands proud of the plaster


def gable(k, a, b, apex, m, rng, out, course=1.7, block=2.6, base=1.0, vary=0.16):
    """A gable end: the triangle a - b - apex (a and b at the same height), laid in courses when it is stone."""
    ax, ay, az = a
    bx, by, bz = b
    px, py, pz = apex
    n = max(1, round((pz - az) / course)) if course else 1
    for j in range(n):
        t0, t1 = j / n, (j + 1) / n
        l0, r0 = (lerp(ax, px, t0), lerp(ay, py, t0), lerp(az, pz, t0)), (lerp(bx, px, t0), lerp(by, py, t0), lerp(bz, pz, t0))
        l1, r1 = (lerp(ax, px, t1), lerp(ay, py, t1), lerp(az, pz, t1)), (lerp(bx, px, t1), lerp(by, py, t1), lerp(bz, pz, t1))
        W = math.hypot(r0[0] - l0[0], r0[1] - l0[1])
        nb = max(1, round(W / block)) if course else 1
        for i in range(nb):
            u0, u1 = i / nb, (i + 1) / nb
            q = [tuple(lerp(l0[c], r0[c], u0) for c in range(3)), tuple(lerp(l0[c], r0[c], u1) for c in range(3)),
                 tuple(lerp(l1[c], r1[c], u1) for c in range(3)), tuple(lerp(l1[c], r1[c], u0) for c in range(3))]
            if j == n - 1:
                q = q[:2] + [apex]
            k.face(q, m, stone_tone(rng, vary, base) if course else base, out=out)


def plaster_panel(k, x0, x1, y, z0, z1, rng, nx=1, nz=1, out=(0, -1, 0), base=1.0, axis='x', m='plaster'):
    """Limewashed infill between the timbers: a few quads so the baked light can vary, each a slightly different wash."""
    for i in range(nx):
        for j in range(nz):
            a0, a1 = lerp(x0, x1, i / nx), lerp(x0, x1, (i + 1) / nx)
            za, zb = lerp(z0, z1, j / nz), lerp(z0, z1, (j + 1) / nz)
            c = cmul(base, 0.94 + 0.09 * rng.random())
            if axis == 'x':
                k.face([(a0, y, za), (a1, y, za), (a1, y, zb), (a0, y, zb)], m, c, out=out)
            else:
                k.face([(y, a0, za), (y, a1, za), (y, a1, zb), (y, a0, zb)], m, c, out=out)


def dormer(k, x, yf, z0, roof_z_fn, yr, wallm, roofm, lit, wcol=1.0, frame='wood_dark'):
    """A small gabled dormer on the street slope: front at y = yf, running back into the roof."""
    hw_, h, pk = 1.75, 3.0, 1.5
    z1 = z0 + h

    def back(z):          # where the main roof reaches height z (searching north from yf)
        y = yf
        for _ in range(80):
            if roof_z_fn(x, y) >= z or y >= yr:
                break
            y += 0.15
        return y
    y1, yp = back(z1), back(z1 + pk)
    k.face([(x - hw_, yf, z0 - 0.4), (x + hw_, yf, z0 - 0.4), (x + hw_, yf, z1), (x, yf, z1 + pk), (x - hw_, yf, z1)], wallm, wcol, out=(0, -1, 0))
    # the window in its frame
    yg = yf - 0.06
    k.face([(x - 0.95, yg, z0 + 0.5), (x + 0.95, yg, z0 + 0.5), (x + 0.95, yg, z1 - 0.25), (x - 0.95, yg, z1 - 0.25)],
           'window_lit' if lit else 'window_glass', 1.0, out=(0, -1, 0))
    for (a, b) in (((x - 1.2, z0 + 0.25), (x + 1.2, z0 + 0.5)), ((x - 1.2, z1 - 0.25), (x + 1.2, z1)),
                   ((x - 1.2, z0 + 0.25), (x - 0.95, z1)), ((x + 0.95, z0 + 0.25), (x + 1.2, z1)), ((x - 0.08, z0 + 0.5), (x + 0.08, z1 - 0.25))):
        k.box((a[0], yf - 0.2, a[1]), (b[0], yf, b[1]), frame, 1.0, skip='nb')
    for s in (-1, 1):
        k.face([(x + s * hw_, yf, z0 - 0.4), (x + s * hw_, yf, z1), (x + s * hw_, y1, z1)], wallm, cmul(wcol, 0.92), out=(s, 0, 0))
        # its little roof: two lapped courses a side, a verge board on the front
        xe = x + s * (hw_ + 0.5)
        for (ta, tb, lift) in ((0.0, 0.55, 0.16), (0.5, 1.0, 0.16)):
            pa = (lerp(xe, x, ta), z1 - 0.35 + (pk + 0.45) * ta)
            pb = (lerp(xe, x, tb), z1 - 0.35 + (pk + 0.45) * tb)
            yb_a, yb_b = lerp(y1, yp, ta), lerp(y1, yp, tb)
            k.face([(pa[0], yf - 0.45, pa[1] + lift), (pb[0], yf - 0.45, pb[1] + 0.02), (pb[0], yb_b, pb[1] + 0.02), (pa[0], yb_a, pa[1] + lift)],
                   roofm, 0.84 + 0.2 * k.rng.random(), out=(s, 0, 1))
        k.face([(xe, yf - 0.47, z1 - 0.6), (x, yf - 0.47, z1 + pk - 0.15), (x, yf - 0.47, z1 + pk + 0.2), (xe, yf - 0.47, z1 - 0.2)], frame, 0.95,
               out=(0, -1, 0))


def spire(k, lo, hi, z0, zt, m, rng, bands=6, apex=None):
    """A four-sided spire in lapped bands of slates."""
    x0, y0 = lo
    x1, y1 = hi
    ap = apex or ((x0 + x1) / 2, (y0 + y1) / 2)
    cn = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    outs = [(0, -1, 0.4), (1, 0, 0.4), (0, 1, 0.4), (-1, 0, 0.4)]
    for s in range(4):
        a, b = cn[s], cn[(s + 1) % 4]
        for j in range(bands):
            t0, t1 = j / bands, min(1.0, (j + 1.2) / bands)
            nseg = max(1, round((bands - j) * 0.7))
            for i in range(nseg):
                u0, u1 = i / nseg, (i + 1) / nseg
                def P_(u, t, lift):
                    bx, by = lerp(a[0], b[0], u), lerp(a[1], b[1], u)
                    o = outs[s]
                    return (lerp(bx, ap[0], t) + o[0] * lift, lerp(by, ap[1], t) + o[1] * lift, lerp(z0, zt, t))
                col = (0.82 + 0.3 * rng.random()) * (0.9 + 0.1 * t1)
                q = [P_(u0, t0, 0.28), P_(u1, t0, 0.28), P_(u1, t1, 0.02), P_(u0, t1, 0.02)]
                if t1 >= 1.0:
                    q = q[:2] + [(ap[0], ap[1], zt)]
                k.face(q, m, col, out=outs[s])


def sign(k, sx, yo, yu, zs, board, emblem, sag=0.0):
    """A hanging sign: an iron bracket out from the wall, a painted board under it facing the street."""
    k.box((sx - 0.14, yo - 0.1, zs), (sx + 0.14, yu, zs + 0.28), 'iron', 1.0, skip='n')
    k.beam((sx, yu, zs - 1.6), (sx, yo + 1.0, zs), 0.2, 0.2, 'iron', 1.0, out=(1, 0, 0), faces='fs')
    for dx in (-1.2, 1.2):
        k.box((sx + dx - 0.06, yo + 0.12, zs - 0.6 - sag * (1 if dx > 0 else 0)), (sx + dx + 0.06, yo + 0.24, zs), 'iron', 1.0, skip='tb')
    z0, z1 = zs - 3.2 - sag, zs - 0.6
    k.box((sx - 1.75, yo, z0), (sx + 1.75 - sag * 2, yo + 0.36, z1 - sag * 0.5), 'wood_dark', 1.0, skip='')
    k.face([(sx - 1.5, yo - 0.03, z0 + 0.25), (sx + 1.5 - sag * 2, yo - 0.03, z0 + 0.25), (sx + 1.5 - sag * 2, yo - 0.03, z1 - 0.25 - sag * 0.5),
            (sx - 1.5, yo - 0.03, z1 - 0.25 - sag * 0.5)], board, 1.0, out=(0, -1, 0))
    k.face([(sx - 0.6, yo - 0.06, z0 + 0.8), (sx + 0.5 - sag, yo - 0.06, z0 + 0.8), (sx + 0.5 - sag, yo - 0.06, z1 - 0.8), (sx - 0.6, yo - 0.06, z1 - 0.8)],
           emblem, 1.0, out=(0, -1, 0))


def awning(k, x, aw, ya, yb, za, zb, main, stripe, n=5):
    """A striped shop awning: cloth sagging from the wall to a front rail, a scalloped valance, two props."""
    def pz(t):
        return lerp(za, zb, t) - 0.35 * math.sin(math.pi * t)
    seg = 3
    for s in range(n):
        xa, xb = x - aw / 2 + aw * s / n, x - aw / 2 + aw * (s + 1) / n
        c = main if s % 2 == 0 else stripe
        for j in range(seg):
            t0, t1 = j / seg, (j + 1) / seg
            k.face([(xa, lerp(ya, yb, t1), pz(t1)), (xb, lerp(ya, yb, t1), pz(t1)), (xb, lerp(ya, yb, t0), pz(t0)), (xa, lerp(ya, yb, t0), pz(t0))], c,
                   0.94 + 0.08 * (j % 2), out=(0, -1, 1))
        xm = (xa + xb) / 2
        k.face([(xa, yb, zb), (xm, yb - 0.04, zb - 0.95), (xb, yb, zb)], c, 0.85, out=(0, -1, 0))
    for s in (-1, 1):
        xp = x + s * (aw / 2 - 0.1)
        k.beam((xp, ya, za - 2.4), (xp, yb + 0.1, zb - 0.05), 0.16, 0.16, 'wood_dark', 1.0, out=(s, 0, 0), faces='fs')


def building(name, kind, size, look=1, stage=0):
    """One building at its nominal footprint (NOMINAL[size]); the engine scales X to p.w and depth to p.h."""
    Kd = KINDS[kind]
    w, d = NOMINAL[size]
    lk = look if kind != 'city_shop' else 1
    lay = random.Random(srand(kind, size, lk))             # layout: the same at every stage
    dmg = random.Random(srand(kind, size, lk, 'dmg'))
    rseed = srand(kind, size, lk, 'roof')
    k = K(name, srand(kind, size, look) % 1000)
    wh, ins, timber = Kd['wh'], Kd['ins'], Kd['timber']
    hw, hd = w / 2, d / 2
    xw0, xw1 = -hw + 1.0, hw - 1.0
    yw0, yw1 = -hd + ins, hd - 1.0          # street wall, back wall
    big = size == 'big'
    roofm = Kd.get('roof')
    if kind == 'city_house':
        roofm = 'roof_tile' if look == 3 else 'roof_slate'
    ns = (kind == 'city_house' and look == 2 and size == 'n') or kind == 'city_chapel'
    wallm = Kd['wall']
    wcol = 1.0
    if kind == 'city_house':
        wcol = [(1.0, 1.0, 1.0), (0.94, 0.95, 0.98), (1.04, 0.98, 0.88)][look - 1]      # grey, cooler, warm sandstone
    rise = {'city_house': 9.5, 'city_shop': 9.5, 'city_pub': 9.5, 'city_inn': 12.0, 'city_chapel': 12.5}[kind]
    if ns and kind == 'city_house':
        rise = 9.0
    zr = wh + rise
    lean = dmg.choice([-1, 1]) * 0.035 if stage == 2 else 0.0
    span = hd if ns else hw
    sway = 0.55 + 0.35 * lay.random()

    def warp(v):
        # the ridge has settled: it dips in the middle and lifts at the ends; stage 2 leans and slumps
        z = v.z
        if z > wh:
            t = smoothstep(wh, zr, z)
            u = (v.y if ns else v.x) / span
            z += t * (0.25 - sway * (1 - u * u) + 0.12 * u)
        if stage == 2 and z > wh + 3:
            z -= 0.5
        return Vector((v.x + lean * v.z, v.y, z))
    k.warp = warp

    jet = 0.8 if kind == 'city_inn' else (0.6 if timber else 0.0)   # upper storey overhang
    yu = yw0 - jet
    zj = 7.2 if kind == 'city_inn' else 7.0

    # ---- walls
    if not timber:
        masonry(k, (xw0, yw0), (xw1, yw0), 1.0, wh, lay, (0, -1, 0), course=1.55, block=2.5, base=wcol)
        masonry(k, (xw0, yw1), (xw0, yw0), 0, wh, lay, (-1, 0, 0), course=2.4, block=4.2, base=wcol)
        masonry(k, (xw1, yw0), (xw1, yw1), 0, wh, lay, (1, 0, 0), course=2.4, block=4.2, base=cmul(wcol, 0.97))
        k.face([(xw1, yw1, 0), (xw0, yw1, 0), (xw0, yw1, wh), (xw1, yw1, wh)], wallm, cmul(wcol, 0.9), out=(0, 1, 0))
        # a plinth of darker stone along the street
        k.box((xw0 - 0.16, yw0 - 0.22, 0), (xw1 + 0.16, yw0 + 0.01, 1.05), 'stone_dark', 1.0, skip='nb')
        if kind == 'city_house':
            quoins(k, xw0, yw0, 1.05, wh, lay, 1)
            quoins(k, xw1, yw0, 1.05, wh, lay, -1)
    else:
        if kind == 'city_inn':
            # a stone ground floor under the timber upper storey
            masonry(k, (xw0, yw0), (xw1, yw0), 0, zj, lay, (0, -1, 0), course=1.5, block=2.6)
            masonry(k, (xw0, yw1), (xw0, yw0), 0, zj, lay, (-1, 0, 0), course=2.4, block=4.4)
            masonry(k, (xw1, yw0), (xw1, yw1), 0, zj, lay, (1, 0, 0), course=2.4, block=4.4)
            xu0, xu1 = xw0 - 0.3, xw1 + 0.3
            quoins(k, xw0, yw0, 0, zj - 0.5, lay, 1, h=1.6)
            quoins(k, xw1, yw0, 0, zj - 0.5, lay, -1, h=1.6)
        else:
            nbl = max(2, round((xw1 - xw0) / 6.6))
            plaster_panel(k, xw0, xw1, yw0, 0, zj, lay, nx=nbl, nz=2)
            plaster_panel(k, yw1, yw0, xw0, 0, zj, lay, nx=3, nz=1, out=(-1, 0, 0), axis='y')
            plaster_panel(k, yw0, yw1, xw1, 0, zj, lay, nx=3, nz=1, out=(1, 0, 0), axis='y', base=0.97)
            xu0, xu1 = xw0, xw1
        nbl = max(2, round((xw1 - xw0) / 6.6))
        plaster_panel(k, xu0, xu1, yu, zj, wh, lay, nx=nbl, nz=1)
        plaster_panel(k, yw1, yu, xu0, zj, wh, lay, nx=3, nz=1, out=(-1, 0, 0), axis='y')
        plaster_panel(k, yu, yw1, xu1, zj, wh, lay, nx=3, nz=1, out=(1, 0, 0), axis='y', base=0.97)
        k.face([(xu0, yu, zj), (xu1, yu, zj), (xu1, yw0, zj), (xu0, yw0, zj)], 'wood_dark', 0.7, out=(0, 0, -1))   # under the jetty
        k.face([(xw1, yw1, 0), (xw0, yw1, 0), (xw0, yw1, wh), (xw1, yw1, wh)], wallm, 0.9, out=(0, 1, 0))

    # ---- roof
    holes = roof_holes(dmg, stage)
    over = 1.0
    yr = 0.0
    if ns:
        # ridge runs north-south: build in a frame turned 90 degrees (local x = world y)
        run = hw - 1.0
        ze = wh - rise / run * over
        k.at((0, 0, 0), math.pi / 2)
        gable_roof(k, -hd + ins - 0.6, hd - 0.4, -hw, hw, 0.0, ze, ze, zr, roofm, rseed, holes,
                   fine=(1.35, 1.35) if kind == 'city_chapel' else (1.15, 1.15))
        k.pop()
        gable(k, (xw0, yw0, wh), (xw1, yw0, wh), (0, yw0, zr - 0.35), wallm, lay, (0, -1, 0), course=1.55, block=2.5, base=wcol)
        gable(k, (xw1, yw1, wh), (xw0, yw1, wh), (0, yw1, zr - 0.35), wallm, lay, (0, 1, 0), course=4.0, block=6.0, base=cmul(wcol, 0.9))
    else:
        yr = hd - 0.45 * d if not big else 0.0
        thatch = kind == 'city_pub'
        if thatch:
            over = 1.3
        ze_s = wh - rise / (yr - yu) * over
        ze_n = wh - rise / (yw1 - yr) * over
        ys_e = yu - over
        yn_e = yw1 + over
        if thatch:
            thatch_roof(k, -hw + 0.3, hw - 0.3, ys_e + 0.15, yn_e, yr, ze_s - 0.5, ze_n - 0.5, zr - 0.5, random.Random(rseed), holes, thick=1.0)
        else:
            gable_roof(k, -hw + 0.3, hw - 0.3, ys_e, yn_e, yr, ze_s, ze_n, zr, roofm, rseed, holes,
                       fine=(1.12, 1.6) if big else (1.0, 1.5))
        xg0, xg1 = (xw0, xw1) if not timber else (xu0, xu1)
        for x, o in ((xg0, -1), (xg1, 1)):
            a, b = ((x, yw1, wh), (x, yu, wh)) if o < 0 else ((x, yu, wh), (x, yw1, wh))
            if timber:
                k.face([a, b, (x, yr, zr - 0.35)], wallm, 0.97 if o < 0 else 0.94, out=(o, 0, 0))
            else:
                gable(k, a, b, (x, yr, zr - 0.35), wallm, lay, (o, 0, 0), course=2.4, block=4.2, base=wcol)

    def roof_z(x, y):
        if ns:
            return lerp(wh, zr, 1 - abs(x) / (hw - 1.0))
        if y < yr:
            return lerp(wh, zr, (y - yu) / (yr - yu))
        return lerp(wh, zr, (yw1 - y) / (yw1 - yr))

    # ---- chimneys and dormers
    chim = []
    if kind == 'city_house':
        chim = [(lay.choice([-1, 1]) * (hw - 4.5), 3.0)]
        if ns:
            chim = [(lay.choice([-1, 1]) * 4.0, lay.uniform(0, 5))]
    elif kind == 'city_inn':
        chim = [(-hw + 5.5, 6.0), (hw - 6.5, 10.0)]
    elif kind == 'city_shop':
        chim = [(lay.choice([-1, 1]) * (hw - 3.6), 5.0)]
    for i, (cx_, cy_) in enumerate(chim):
        zb = roof_z(cx_, cy_) - 1.5
        zt = zr + (2.2 if not big else 2.8)
        chimney(k, cx_, cy_, zb, zt, random.Random(srand(kind, size, lk, 'chim', i)),
                broken=(stage == 2 and i == 0) or (stage >= 1 and i == 1), pots=2 if big else 1,
                m='stone' if kind != 'city_shop' else 'stone_dark')
    dorm = []
    if not ns:
        if kind == 'city_house' and size == 'w' and look == 2:
            dorm = [-hw * 0.42, hw * 0.42]
        elif kind == 'city_shop' and size == 'w':
            dorm = [lay.choice([-1, 1]) * hw * 0.5]
        elif kind == 'city_inn':
            dorm = [-hw * 0.38, hw * 0.38]
    for i, dx in enumerate(dorm):
        yf = yu + (yr - yu) * 0.2
        u = (dx + hw - 0.3) / (2 * hw - 0.6)
        if any(s == 's' and abs(u - hu) < ru + 0.12 for (s, hu, ht, ru, rt) in holes):
            continue
        dormer(k, dx, yf, roof_z(dx, yf), roof_z, yr, wallm, roofm, lit=(i + look) % 2 == 0, wcol=wcol)

    # ---- the street front
    W = xw1 - xw0
    nb = max(2, round(W / 6.6))
    if kind == 'city_chapel':
        nb = 5
    bw = W / nb
    cx = [xw0 + bw * (i + 0.5) for i in range(nb)]
    di = lay.randrange(0, nb) if nb <= 3 else lay.randrange(1, nb - 1)
    if kind == 'city_chapel':
        di = nb // 2
    upper = wh >= 11.5 and kind != 'city_chapel'
    if timber:
        # the oak frame: sill, posts, the jetty beam on its joist ends, the wall plate, braces
        fr = 'wood_dark'
        if kind != 'city_inn':
            k.box((xw0 - 0.1, yw0 - FR, 0), (xw1 + 0.1, yw0, 0.6), fr, 0.9, skip='nb')
            for i in range(nb + 1):
                x = clamp(xw0 + bw * i, xw0 + 0.38, xw1 - 0.38)
                k.box((x - 0.38, yw0 - FR, 0.6), (x + 0.38, yw0, zj - 0.5), fr, 0.95 + 0.1 * lay.random(), skip='nbt')
        for i in range(nb + 1):
            x = clamp(xu0 + (xu1 - xu0) * i / nb, xu0 + 0.38, xu1 - 0.38)
            k.box((x - 0.38, yu - FR, zj + 0.4), (x + 0.38, yu, wh - 0.6), fr, 0.95 + 0.1 * lay.random(), skip='nbt')
        k.box((xu0 - 0.2, yu - FR - 0.12, zj - 0.45), (xu1 + 0.2, yu, zj + 0.42), fr, 0.95, skip='n')
        nj = max(4, round((xu1 - xu0) / 2.3))
        for i in range(nj + 1):          # the joist ends that carry the jetty
            x = lerp(xu0 + 0.3, xu1 - 0.3, i / nj)
            k.box((x - 0.2, yu - 0.2, zj - 0.9), (x + 0.2, yw0, zj - 0.45), fr, 0.85, skip='nt')
        k.box((xu0 - 0.2, yu - FR, wh - 0.62), (xu1 + 0.2, yu, wh), fr, 0.95, skip='ntb')
        for i in (0, nb - 1):
            if nb < 3 and i:
                continue
            xa, xb = xu0 + (xu1 - xu0) * i / nb + 0.4, xu0 + (xu1 - xu0) * (i + 1) / nb - 0.4
            if i:
                xa, xb = xb, xa
            k.beam((xa, yu, zj + 0.42), (xb, yu, wh - 0.62), 0.55, FR * 0.8, fr, 0.92, out=(0, -1, 0), faces='fs')
        for x, o in ((xu0, -1), (xu1, 1)):      # the frame of the side walls, seen down the alleys
            xs_ = x + o * 0.02
            k.beam((xs_, yu, zj), (xs_, yw1, zj), 0.9, FR * 0.7, fr, 0.9, out=(o, 0, 0), faces='f')
            k.beam((xs_, yu, wh - 0.3), (xs_, yw1, wh - 0.3), 0.6, FR * 0.7, fr, 0.9, out=(o, 0, 0), faces='f')
            for yy in (yu + 0.35, (yu + yw1) / 2, yw1 - 0.35):
                k.beam((xs_, yy, zj + 0.45), (xs_, yy, wh - 0.6), 0.7, FR * 0.7, fr, 0.92, out=(o, 0, 0), faces='f')
                if kind != 'city_inn':
                    k.beam((xs_, clamp(yy, yw0 + 0.35, yw1), 0), (xs_, clamp(yy, yw0 + 0.35, yw1), zj - 0.45),
                           0.7, FR * 0.7, fr, 0.92, out=(o, 0, 0), faces='f')
            if not ns:
                k.beam((xs_, yr, wh), (xs_, yr, zr - 1.2), 0.6, FR * 0.7, fr, 0.92, out=(o, 0, 0), faces='f')
                for sg in (-1, 1):
                    ya_ = yr + sg * (yr - yu if sg < 0 else yw1 - yr) * 0.5
                    k.beam((xs_, ya_, wh), (xs_, yr, wh + (zr - wh) * 0.55), 0.5, FR * 0.7, fr, 0.9, out=(o, 0, 0), faces='f')
    shut = 'paint_teal' if kind == 'city_house' and look != 2 else ('paint_red' if kind == 'city_house' else None)
    frame = 'wood_dark' if timber else 'stone_pale'
    lits = [lay.random() < 0.45 for _ in range(nb * 2)]
    if not any(lits):
        lits[lay.randrange(len(lits))] = True
    yl = yw0                      # the ground floor's street face
    for i in range(nb):
        x = cx[i]
        if i == di:
            if kind == 'city_chapel':
                door(k, x, yl, w=4.6, h=7.4, m='wood_dark', frame='stone_pale', col=1.15, arch=True)
            else:
                door(k, x, yl, w=3.4 if not big else 3.8, h=6.2, m='paint_teal' if (kind == 'city_house' and look == 2) else 'wood',
                     frame=frame, step='stone_pale' if kind in ('city_house', 'city_inn') else 'wood')
        elif kind == 'city_shop' and i == (di + 1 if di + 1 < nb else di - 1):
            # the shop window: small panes over a stall board, under a striped awning
            ww = min(bw - 1.2, 5.4)
            window(k, x, 2.0, yl, w=ww, h=3.6, lit=lits[i], frame='wood_dark', bars=(3, 1), proud=0.3)
            k.box((x - ww / 2 - 0.7, yl - 1.35, 1.1), (x + ww / 2 + 0.7, yl, 1.55), 'wood', 1.0, skip='nb')
            for j in range(3):                           # the day's goods on the board
                gx = x - ww / 2 + 0.5 + (ww - 1.0) * j / 2
                if j == 1:
                    sack(k, (gx, yl - 0.75, 1.55), r=0.5, h=0.85)
                else:
                    k.ball((gx, yl - 0.7, 1.9), 0.4, ['fruit_yellow', 'fruit_red', 'fruit_green'][j], 1.0, 0.8)
                    k.ball((gx + 0.6, yl - 0.9, 1.85), 0.33, ['fruit_yellow', 'fruit_red', 'fruit_green'][j], 0.9, 0.8)
            for s in (-1, 1):
                k.beam((x + s * (ww / 2 + 0.4), yl - 1.2, 0), (x + s * (ww / 2 + 0.4), yl - 1.2, 1.1), 0.3, 0.3, 'wood_dark', 1.0, out=(0, -1, 0), faces='fs')
            aw = min(bw + 0.6, 7.4)
            if stage < 2:
                main, stripe = TENT[(look - 1) % 4]
                awning(k, x, aw, yu - 0.05, -hd + 0.15, 7.0, 5.3, main, stripe)
            else:
                # stage 2: the awning is torn away; its props hang from the wall
                k.obox((x - aw / 2 + 0.4, yu - 1.2, 6.3), (0.14, 1.4, 0.14), 'wood_dark', 1.0, roll=0.5, skip='')
                k.obox((x + aw / 2 - 0.4, yu - 0.9, 5.6), (0.14, 1.4, 0.14), 'wood_dark', 1.0, roll=1.0, skip='')
        else:
            if kind == 'city_chapel':
                # tall lancet windows with stained glass in stone surrounds
                gm = ['window_blue', 'window_red', 'window_gold'][i % 3]
                outl = [(x - 1.05, 3.0), (x + 1.05, 3.0), (x + 1.05, 8.0), (x, 9.7), (x - 1.05, 8.0)]
                inl = [(x - 0.65, 3.4), (x + 0.65, 3.4), (x + 0.65, 7.8), (x, 9.0), (x - 0.65, 7.8)]
                k.face([(px, yl - 0.06, pz) for (px, pz) in inl], gm, 1.0, out=(0, -1, 0))
                for a in range(5):
                    b = (a + 1) % 5
                    k.face([(outl[a][0], yl - 0.3, outl[a][1]), (outl[b][0], yl - 0.3, outl[b][1]), (inl[b][0], yl - 0.3, inl[b][1]),
                            (inl[a][0], yl - 0.3, inl[a][1])], 'stone_pale', 0.96 + 0.06 * (a % 2), out=(0, -1, 0))
                    k.face([(inl[a][0], yl - 0.06, inl[a][1]), (inl[b][0], yl - 0.06, inl[b][1]), (inl[b][0], yl - 0.3, inl[b][1]),
                            (inl[a][0], yl - 0.3, inl[a][1])], 'stone_pale', 0.72)
                    if a in (1, 2, 3, 4):
                        k.face([(outl[a][0], yl, outl[a][1]), (outl[b][0], yl, outl[b][1]), (outl[b][0], yl - 0.3, outl[b][1]),
                                (outl[a][0], yl - 0.3, outl[a][1])], 'stone_pale', 0.92)
                k.face([(x - 0.07, yl - 0.1, 3.4), (x + 0.07, yl - 0.1, 3.4), (x + 0.07, yl - 0.1, 8.9), (x - 0.07, yl - 0.1, 8.9)], 'iron', 1.0, out=(0, -1, 0))
            else:
                window(k, x, 3.0, yl, w=min(2.4, bw - 2.6), h=2.8, lit=lits[i], shutters=shut if bw > 6 else None,
                       frame=frame, sill='stone_pale' if not timber or kind == 'city_inn' else None,
                       lintel='stone_pale' if not timber else None)
        if upper and (lay.random() < 0.85 or i == di):
            zu = 8.3 if wh < 14 else 9.6
            wu = min(2.2, bw - 2.8)
            window(k, x if not timber else lerp(xu0, xu1, (i + 0.5) / nb), zu, yu, w=wu, h=2.3, lit=lits[nb + i],
                   shutters=shut if bw > 6.2 else None, frame=frame, sill='stone_pale' if not timber else None,
                   lintel='stone_pale' if not timber else None)
            if timber:
                xx = lerp(xu0, xu1, (i + 0.5) / nb)           # studs from the jetty beam up to the sill
                for dx in (-wu / 2 - 0.1, wu / 2 + 0.1):
                    k.box((xx + dx - 0.17, yu - FR * 0.8, zj + 0.42), (xx + dx + 0.17, yu, zu - 0.3), 'wood_dark', 0.95, skip='nbt')
    if ns and kind == 'city_house':
        window(k, 0, wh + 2.2, yw0, w=1.8, h=2.0, lit=lay.random() < 0.5, frame=frame, sill='stone_pale')
    if kind == 'city_house' and size == 'w' and look == 1:
        # a flower box under one window
        i = (di + 2) % nb
        x = cx[i]
        k.box((x - 1.7, yw0 - 1.25, 1.75), (x + 1.7, yw0 - 0.6, 2.35), 'wood', 0.9, skip='nb')
        for j in range(5):
            gx = x - 1.3 + 0.65 * j
            k.ball((gx, yw0 - 0.95, 2.5), 0.42, 'leaf', 0.85 + 0.2 * lay.random(), 0.8)
            if j % 2 == 0:
                k.ball((gx + 0.15, yw0 - 1.05, 2.85), 0.26, 'cloth_red', 1.0)
    if kind in ('city_pub', 'city_inn'):
        sx = cx[di] + (bw * 0.5 if di < nb - 1 else -bw * 0.5)
        sign(k, sx, -hd + 0.5, yu, 9.6 if kind == 'city_inn' else 8.6, 'cloth_gold' if kind == 'city_pub' else 'cloth_red',
             'cloth_maroon' if kind == 'city_pub' else 'cloth_cream', sag=0.5 if stage == 2 else 0.0)
    if kind == 'city_pub':
        left = di > 0
        bx = cx[di] - bw * 0.62 if left else cx[di] + bw * 0.62
        barrel(k, (bx, -hd + 1.3, 0))
        if stage < 2:
            barrel(k, (bx + (-2.5 if left else 2.5), -hd + 1.25, 0), r=1.15, h=2.5)
        else:
            barrel(k, (bx + (-2.9 if left else 2.9), -hd + 1.3, 0), lying=True, yaw=0.4)
    if kind == 'city_inn':
        # a lantern on a bracket by the door, and a mounting bench
        lx = cx[di] - 2.9
        k.box((lx - 0.1, yl - 0.9, 6.5), (lx + 0.1, yl, 6.7), 'iron', 1.0, skip='n')
        k.box((lx - 0.4, yl - 1.0, 5.45), (lx + 0.4, yl - 0.2, 6.4), 'window_lit', 1.0, skip='')
        k.pyramid((lx - 0.55, yl - 1.15, 6.4), (lx + 0.55, yl - 0.05), 6.9, 'iron', 1.0)
        k.box((lx - 0.5, yl - 1.1, 5.3), (lx + 0.5, yl - 0.1, 5.45), 'iron', 1.0, skip='')
        bx0 = cx[di] + bw - 2.2
        k.box((bx0, yl - 1.6, 1.0), (bx0 + 4.4, yl - 0.3, 1.3), 'wood', 1.0, skip='n')
        for xx in (bx0 + 0.3, bx0 + 3.7):
            k.box((xx, yl - 1.5, 0), (xx + 0.4, yl - 0.4, 1.0), 'wood_dark', 1.0, skip='nbt')
    if kind == 'city_chapel':
        chapel_parts(k, lay, dmg, stage, hw, hd, wh, yw0, lean, warp)

    # ---- damage on the walls
    if stage >= 1:
        n = 2 if stage == 1 else 4
        for i in range(n):
            x = xw0 + W * (i + 0.5) / n + dmg.uniform(-1.5, 1.5)
            top = wh - dmg.uniform(0.2, 1.5)
            upper_wall = timber and top > zj
            crack(k, x, top, dmg.uniform(4, 4.6) if upper_wall else (dmg.uniform(5, 8) if stage == 1 else dmg.uniform(7, 11)),
                  (yu if timber else yw0) - 0.3, dmg, 0.34 if stage == 1 else 0.5)
        foot_rubble(k, xw0, xw1, yw0, dmg, 2 if stage == 1 else 5, 'plaster' if timber and kind != 'city_inn' else 'stone')
    if stage == 2:
        # a bite out of one top corner of the street wall: the dark inside, broken edges, and fallen tiles below
        s = dmg.choice([-1, 1])
        xc = xw1 if s > 0 else xw0
        yy = yu - 0.32
        k.face([(xc, yy, wh + 0.2), (xc - s * 5.5, yy, wh + 0.2), (xc - s * 3.6, yy, wh - 2.2), (xc - s * 2.2, yy, wh - 2.0),
                (xc, yy, wh - 4.6)], 'interior', 1.0, out=(0, -1, 0))
        if timber:
            for (ua, ub) in ((0.6, 1.9), (2.6, 3.4), (4.2, 5.0)):      # the laths left sticking out
                k.face([(xc - s * ua, yy - 0.04, wh - 2.4), (xc - s * ub, yy - 0.04, wh - 2.2), (xc - s * ub, yy - 0.04, wh - 1.9),
                        (xc - s * ua, yy - 0.04, wh - 2.1)], 'plaster_bare', 1.0, out=(0, -1, 0))
        for _ in range(4):
            k.obox((dmg.uniform(xw0, xw1), -hd + dmg.uniform(0.2, 1.2), 0.2), (0.85, 0.65, 0.16), roofm if roofm != 'thatch' else 'thatch_old',
                   dmg.uniform(0.8, 1.0), yaw=dmg.uniform(0, 3), roll=dmg.uniform(-0.2, 0.2), skip='b')
    k.warp = None
    return k.finish()


def chapel_parts(k, lay, dmg, stage, hw, hd, wh, yw0, lean, warp):
    """The rose window in the gable, buttresses, and the bell tower at the north-west corner."""
    zc = wh + 3.6
    n = 12
    ro = [(math.cos(TAU * i / n) * 2.7, zc + math.sin(TAU * i / n) * 2.7) for i in range(n)]
    ri = [(math.cos(TAU * i / n) * 2.05, zc + math.sin(TAU * i / n) * 2.05) for i in range(n)]
    cols = ['window_gold', 'window_blue', 'window_red']
    for i in range(n):
        j = (i + 1) % n
        k.face([(ro[i][0], yw0 - 0.3, ro[i][1]), (ro[j][0], yw0 - 0.3, ro[j][1]), (ri[j][0], yw0 - 0.3, ri[j][1]), (ri[i][0], yw0 - 0.3, ri[i][1])],
               'stone_pale', 0.95 + 0.08 * (i % 2), out=(0, -1, 0))
        k.face([(ri[i][0], yw0 - 0.06, ri[i][1]), (ri[j][0], yw0 - 0.06, ri[j][1]), (ri[j][0], yw0 - 0.3, ri[j][1]), (ri[i][0], yw0 - 0.3, ri[i][1])],
               'stone_pale', 0.7)
        k.face([(0, yw0 - 0.06, zc), (ri[i][0], yw0 - 0.06, ri[i][1]), (ri[j][0], yw0 - 0.06, ri[j][1])], cols[(i // 2) % 3], 1.0, out=(0, -1, 0))
    for i in range(0, n, 2):       # tracery: spokes
        k.beam((0, yw0 - 0.06, zc), (ri[i][0], yw0 - 0.06, ri[i][1]), 0.16, 0.1, 'stone_pale', 0.95, out=(0, -1, 0), faces='f')
    for s in (-1, 1):              # stepped buttresses at the front corners
        x0, x1 = (s * (hw - 1.0) - 0.9, s * (hw - 1.0) + 0.7)
        k.box((x0, yw0 - 1.3, 0), (x1, yw0, 7.0), 'stone', 0.97, skip='nb')
        k.face([(x0, yw0 - 1.3, 7.0), (x1, yw0 - 1.3, 7.0), (x1, yw0, 9.2), (x0, yw0, 9.2)], 'stone_pale', 1.0, out=(0, -1, 1))
        for o, xx in ((-1, x0), (1, x1)):
            k.face([(xx, yw0 - 1.3, 7.0), (xx, yw0, 7.0), (xx, yw0, 9.2)], 'stone', 0.92, out=(o, 0, 0))
    k.warp = (lambda v: Vector((v.x + lean * v.z * 0.5, v.y, v.z))) if stage == 2 else None
    tx0, ty1 = -hw + 3.0, hd - 2.0
    tx1, ty0 = tx0 + 14.0, ty1 - 14.0
    th = 33.0 if stage < 2 else 26.0
    trng = random.Random(srand('chapel_tower'))
    masonry(k, (tx0, ty0), (tx1, ty0), 0, th, trng, (0, -1, 0), course=2.2, block=3.4)
    masonry(k, (tx1, ty0), (tx1, ty1), 0, th, trng, (1, 0, 0), course=2.2, block=3.4, base=0.97)
    masonry(k, (tx0, ty1), (tx0, ty0), 0, th, trng, (-1, 0, 0), course=3.3, block=5.0)
    k.face([(tx1, ty1, 0), (tx0, ty1, 0), (tx0, ty1, th), (tx1, ty1, th)], 'stone', 0.9, out=(0, 1, 0))
    quoins(k, tx0, ty0, wh + 6, th, trng, 1, h=2.2, long=2.4, short=1.4)
    quoins(k, tx1, ty0, wh + 6, th, trng, -1, h=2.2, long=2.4, short=1.4)
    k.box((tx0 - 0.3, ty0 - 0.3, th - 10.4), (tx1 + 0.3, ty1 + 0.3, th - 9.7), 'stone_pale', 1.0, skip='')     # a string course under the belfry
    for xx in (tx0 + 4.4, tx0 + 9.6):       # belfry openings with louvres
        prof = [(xx - 1.3, th - 8.5), (xx + 1.3, th - 8.5), (xx + 1.3, th - 4.2), (xx, th - 2.9), (xx - 1.3, th - 4.2)]
        k.face([(px, ty0 - 0.08, pz) for (px, pz) in prof], 'interior', 1.0, out=(0, -1, 0))
        for j in range(4):
            zz = th - 8.2 + j * 1.05
            k.face([(xx - 1.25, ty0 - 0.1, zz), (xx + 1.25, ty0 - 0.1, zz), (xx + 1.25, ty0 - 0.4, zz - 0.45), (xx - 1.25, ty0 - 0.4, zz - 0.45)],
                   'wood_dark', 1.0, out=(0, -1, 1))
        k.box((xx - 1.6, ty0 - 0.3, th - 8.9), (xx + 1.6, ty0, th - 8.5), 'stone_pale', 1.0, skip='nb')
    prof = [(ty0 + 5.6, th - 8.5), (ty0 + 8.4, th - 8.5), (ty0 + 8.4, th - 4.2), (ty0 + 7.0, th - 2.9), (ty0 + 5.6, th - 4.2)]
    k.face([(tx1 + 0.08, py, pz) for (py, pz) in prof], 'interior', 1.0, out=(1, 0, 0))
    for j in range(4):
        zz = th - 8.2 + j * 1.05
        k.face([(tx1 + 0.1, ty0 + 5.65, zz), (tx1 + 0.1, ty0 + 8.35, zz), (tx1 + 0.4, ty0 + 8.35, zz - 0.45), (tx1 + 0.4, ty0 + 5.65, zz - 0.45)],
               'wood_dark', 1.0, out=(1, 0, 1))
    if stage < 2:
        k.box((tx0 - 0.5, ty0 - 0.5, th), (tx1 + 0.5, ty1 + 0.5, th + 0.9), 'stone_pale', 1.0, skip='')
        ax = (tx0 + tx1) / 2 + (1.2 if stage == 1 else 0)
        spire(k, (tx0 - 0.2, ty0 - 0.2), (tx1 + 0.2, ty1 + 0.2), th + 0.9, th + 11.5, 'roof_slate', random.Random(srand('spire')), bands=6,
              apex=(ax, (ty0 + ty1) / 2))
        k.cyl((ax, (ty0 + ty1) / 2), 0.14, th + 11.2, th + 13.0, 'iron', 1.0, seg=4, cap='')
        k.ball((ax, (ty0 + ty1) / 2, th + 12.3), 0.7, 'gold', 1.0, 1.2)
    else:
        # the spire is gone: a jagged open top
        k.face([(tx0 + 0.5, ty0 + 0.5, th - 0.3), (tx1 - 0.5, ty0 + 0.5, th - 0.3), (tx1 - 0.5, ty1 - 0.5, th - 0.3),
                (tx0 + 0.5, ty1 - 0.5, th - 0.3)], 'interior', 0.9, out=(0, 0, 1))
        k.face([(tx0, ty0, th), (tx1, ty0, th), (tx1, ty0 + 1.2, th), (tx0, ty0 + 1.2, th)], 'stone', 0.95, out=(0, 0, 1))
        k.face([(tx1 - 1.2, ty0, th), (tx1, ty0, th), (tx1, ty1, th), (tx1 - 1.2, ty1, th)], 'stone', 0.95, out=(0, 0, 1))
        k.face([(tx0, ty0, th), (tx0 + 1.2, ty0, th), (tx0 + 1.2, ty1, th), (tx0, ty1, th)], 'stone', 0.95, out=(0, 0, 1))
        k.block((tx0 + 2.3, ty0 + 0.6, th + 1.5), (2.3, 0.6, 1.5), 'stone', 0.95, rng=dmg)
        k.block((tx1 - 0.6, ty0 + 3.0, th + 0.9), (0.6, 3.0, 0.9), 'stone', 0.9, rng=dmg)
        k.block((tx0 + 4.0, ty1 - 0.6, th + 1.1), (4.0, 0.6, 1.1), 'stone', 0.9, rng=dmg)
    if stage >= 1:
        crack(k, tx0 + 7, th - 1, 12, ty0 - 0.1, dmg, 0.5)
    k.warp = warp


# ------------------------------------------------------------------------------------------------ wrecks and ruins

def wreck(name, kind, size):
    """A knocked-down timber building: fallen roof, beams and plaster over the plot, under 3 tall."""
    w, d = NOMINAL[size]
    roofm = KINDS[kind]['roof']
    rng = random.Random(srand('wreck', kind, size))
    k = K(name, srand(name) % 1000)
    hw, hd = w / 2 - 2.2, d / 2 - 2.2
    area = w * d
    # the dust and broken daub everything lies in
    heap(k, 0, 0, hw + 0.8, hd + 0.8, 0.9, rng, m='plaster_bare', seg=12, rings=3, col=0.95)
    # slabs of fallen roof, each a few tiles (or a mat of thatch), lying nearly flat
    for _ in range(max(5, int(area / (95 if area < 1200 else 135)))):
        sx, sy = rng.uniform(3.5, 6.5), rng.uniform(2.5, 4.5)
        cx, cy = rng.uniform(-hw + sx * 0.6, hw - sx * 0.6), rng.uniform(-hd + sy * 0.6, hd - sy * 0.6)
        k.at((cx, cy, rng.uniform(0.7, 1.4)), rng.uniform(0, TAU), rng.uniform(-0.14, 0.14), rng.uniform(-0.14, 0.14))
        if roofm == 'thatch':
            sd = rng.random() * 9
            k.loft([[(-sx, -sy, 0.0), (sx, -sy, 0.0), (sx, sy, 0.0), (-sx, sy, 0.0)],
                    [(-sx * 0.8, -sy * 0.8, 0.55), (sx * 0.8, -sy * 0.8, 0.5), (sx * 0.8, sy * 0.8, 0.6), (-sx * 0.8, sy * 0.8, 0.5)],
                    [(0, 0, 0.7)]], 'thatch', 1.0, colfn=lambda i, kk: (0.72, 0.95, 1.02)[i] * (0.92 + 0.12 * ((kk + int(sd)) % 2)))
        else:
            nx, ny = max(2, int(sx / 1.5)), 3
            for i in range(nx):
                for j in range(ny):
                    if rng.random() < 0.18:
                        continue
                    xa, xb = -sx + 2 * sx * i / nx, -sx + 2 * sx * (i + 1) / nx
                    ya, yb = -sy + 2 * sy * j / ny, -sy + 2 * sy * (j + 1.2) / ny
                    k.face([(xa + 0.03, ya, 0.3), (xb - 0.03, ya, 0.3), (xb - 0.03, yb, 0.06), (xa + 0.03, yb, 0.06)], roofm,
                           rng.uniform(0.74, 1.08), out=(0, 0, 1))
            k.box((-sx, -sy, -0.12), (sx, sy, 0.04), 'wood', 0.75, skip='b')
        k.pop()
    # plaster panels in their broken frames
    for _ in range(max(3, int(area / (220 if area < 1200 else 300)))):
        sx, sy = rng.uniform(2.0, 3.4), rng.uniform(1.6, 2.6)
        cx, cy = rng.uniform(-hw + 3, hw - 3), rng.uniform(-hd + 2.5, hd - 2.5)
        k.at((cx, cy, rng.uniform(0.5, 1.0)), rng.uniform(0, TAU), rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1))
        k.box((-sx, -sy, 0), (sx, sy, 0.3), 'plaster', rng.uniform(0.9, 1.0), skip='b')
        k.box((-sx - 0.3, -sy - 0.4, 0.02), (sx + 0.3, -sy + 0.25, 0.55), 'wood_dark', 1.0, skip='b')
        k.box((-sx - 0.35, -sy, 0.02), (-sx + 0.25, sy * 0.7, 0.5), 'wood_dark', 0.95, skip='b')
        k.pop()
    # beams at every angle
    for _ in range(max(5, int(area / (110 if area < 1200 else 130)))):
        L = rng.uniform(3.0, 8.0)
        cx, cy = rng.uniform(-hw + 2, hw - 2), rng.uniform(-hd + 2, hd - 2)
        yaw = rng.uniform(0, TAU)
        L = min(L, 0.9 * min(hw - abs(cx), hd - abs(cy)) + 3.0)
        k.obox((cx, cy, rng.uniform(1.1, 1.9)), (L, 0.42, 0.38), 'wood_dark' if rng.random() < 0.6 else 'wood', rng.uniform(0.9, 1.15),
               yaw=yaw, pitch=rng.uniform(-0.12, 0.12), skip='b')
    for _ in range(max(4, int(area / (150 if area < 1200 else 320)))):
        s = rng.uniform(0.5, 1.0)
        k.block((rng.uniform(-hw, hw), rng.uniform(-hd, hd), s * 0.5 + 0.3), (s, s * 0.8, s * 0.5), 'stone', stone_tone(rng, 0.25, 0.95),
                yaw=rng.uniform(0, 3), rng=rng)
    if kind == 'city_pub':
        barrel(k, (hw - 3, -hd + 2, 0.3), lying=True, yaw=0.8)
    return k.finish(ao=0.55, ao_dist=3.0, dirt=0.0)


def stub_ring(k, w, d, rng, gap=0.3, hmin=1.0, hmax=3.0, door_gap=None, thick=2.0, seg=(3.0, 6.0)):
    """Broken wall stubs round a rectangle w x d (centred): what is left of a building. Each stub is a couple of
    courses with a ragged, stepped top."""
    hw, hd = w / 2 - 0.6, d / 2 - 0.6
    per = [((-hw, -hd), (hw, -hd)), ((hw, -hd), (hw, hd)), ((hw, hd), (-hw, hd)), ((-hw, hd), (-hw, -hd))]
    for si, (a, b) in enumerate(per):
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
        nxn, nyn = uy, -ux         # outward
        s = 0.0
        first = True
        while s < L - 0.5:
            ln = min(rng.uniform(*seg), L - s)
            mid = s + ln / 2
            skip = rng.random() < gap and not first
            if door_gap and si == 0 and abs(mid - (L / 2 + door_gap[0])) < door_gap[1]:
                skip = True
            corner = s < 0.1 or s + ln > L - 0.6
            if corner:
                skip = False       # corners stand longest
            if not skip:
                h = rng.uniform(hmin, hmax) * (1.25 if corner else 1.0)
                cx, cy = a[0] + ux * mid - nxn * thick / 2, a[1] + uy * mid - nyn * thick / 2
                yaw = math.atan2(uy, ux)
                # two or three stones along the stub, stepping down toward its broken end
                nst = max(2, round(ln / 2.2))
                for q in range(nst):
                    hq = h * (1.0 if q == 0 or corner else rng.uniform(0.45, 0.95))
                    off = -ln / 2 + ln * (q + 0.5) / nst
                    k.block((cx + ux * off, cy + uy * off, hq / 2), (ln / nst / 2 + 0.02, thick / 2, hq / 2), 'stone',
                            stone_tone(rng, 0.24, 0.97), yaw=yaw, rng=rng, jit=0.1)
            s += ln
            first = False


def grit(k, w, d, rng, n, m='stone'):
    for _ in range(n):
        s = rng.uniform(0.35, 0.9)
        k.block((rng.uniform(-w / 2 + 3, w / 2 - 3), rng.uniform(-d / 2 + 3, d / 2 - 3), s * 0.45), (s, s * 0.8, s * 0.45), m,
                stone_tone(rng, 0.28, 0.92), yaw=rng.uniform(0, 3), rng=rng)


def ruin(name, size):
    w, d = NOMINAL[size]
    rng = random.Random(srand('ruin', size))
    k = K(name, srand(name) % 1000)
    stub_ring(k, w, d, rng, seg=(3.5, 7.0))
    grit(k, w, d, rng, 6 if size == 'n' else 9)
    # moss creeping over the oldest stubs
    for _ in range(4):
        s = rng.choice([-1, 1])
        y = rng.uniform(-d / 2 + 3, d / 2 - 3)
        heap(k, s * (w / 2 - 1.5), y, 1.5, 2.2, 0.55, rng, m='moss', seg=7, rings=2, col=0.72)
    return k.finish(ao=0.6, ao_dist=3.0, dirt=1.0)


def bed(k, bx, by, yaw, blanket):
    k.at((bx, by, 0.15), yaw)
    k.box((-2.2, -3.6, 0.5), (2.2, 3.6, 1.1), 'wood', 0.95, skip='b')
    for sx in (-2.0, 2.0):
        for sy in (-3.4, 3.4):
            k.box((sx - 0.25, sy - 0.25, 0), (sx + 0.25, sy + 0.25, 1.5 if sy > 0 else 1.2), 'wood_dark', 1.0, skip='b')
    k.box((-2.1, 3.3, 1.1), (2.1, 3.6, 2.2), 'wood_dark', 0.95, skip='b')
    k.loft([[(-2.05, -3.45, 1.1), (2.05, -3.45, 1.1), (2.05, 1.7, 1.1), (-2.05, 1.7, 1.1)],
            [(-1.9, -3.3, 1.6), (1.9, -3.3, 1.55), (1.9, 1.5, 1.62), (-1.9, 1.5, 1.58)], [(0.2, -0.9, 1.72)]], blanket, 1.0,
           colfn=lambda i, kk: (0.85, 1.0, 1.05)[i])
    k.loft([[(-1.5, 2.0, 1.1), (1.5, 2.0, 1.1), (1.5, 3.2, 1.1), (-1.5, 3.2, 1.1)],
            [(-1.3, 2.15, 1.55), (1.3, 2.15, 1.55), (1.3, 3.05, 1.55), (-1.3, 3.05, 1.55)], [(0, 2.6, 1.68)]], 'cloth_cream', 1.0,
           colfn=lambda i, kk: (0.85, 1.0, 1.04)[i])
    k.pop()


def interior_inn(name, alt, mirror=False):
    """What is left inside a flattened inn: floorboards, beds, the bar, barrels, tables, the hearth. All under 3."""
    w, d = NOMINAL['big']
    rng = random.Random(srand('inn_in', alt))
    k = K(name, 31 + alt, mirror=mirror)
    hw, hd = w / 2, d / 2
    n = 12
    for i in range(n):         # floorboards, in two lengths
        ya, yb = -hd + 2 + (d - 4) * i / n, -hd + 2 + (d - 4) * (i + 1) / n
        xm = rng.uniform(-6, 6)
        for (xa, xb) in ((-hw + 2, xm), (xm, hw - 2)):
            k.face([(xa, ya + 0.04, 0.15), (xb, ya + 0.04, 0.15), (xb, yb - 0.04, 0.15), (xa, yb - 0.04, 0.15)], 'wood',
                   rng.uniform(0.72, 0.95), out=(0, 0, 1))
    k.face([(-hw + 2, -hd + 2, 0.12), (hw - 2, -hd + 2, 0.12), (hw - 2, hd - 2, 0.12), (-hw + 2, hd - 2, 0.12)], 'interior', 1.0, out=(0, 0, 1))
    stub_ring(k, w, d, rng, gap=0.25, hmax=2.8, door_gap=(-4 if alt else 5, 3.2), seg=(7.0, 12.0))
    py = hd - 0.4 * d          # the timber partition, 40 % in from the north wall
    gapx = -6 if alt else 7
    for xa, xb in ((-hw + 2, gapx - 2.5), (gapx + 2.5, hw - 2)):
        k.box((xa, py - 0.45, 0.15), (xb, py + 0.45, 0.9), 'wood_dark', 1.0, skip='b')
        nst = max(2, round((xb - xa) / 3.0))
        for q in range(nst + 1):
            x = lerp(xa + 0.4, xb - 0.4, q / nst)
            hh = rng.uniform(0.3, 1.0)
            k.block((x, py, 0.9 + hh / 2), (0.36, 0.36, hh / 2), 'wood_dark', 1.05, rng=rng, jit=0.25, skip='b')
    # two beds in the back rooms
    for i, (bx, by) in enumerate(((-hw + 7, hd - 8), (hw - 8, hd - 7) if not alt else (-hw + 17, hd - 8))):
        bed(k, bx, by, (0.0, 0.25)[i], ['cloth_red', 'cloth_blue', 'cloth_green'][(i + alt) % 3])
    # hearth on the west wall with embers
    hy = -4 if not alt else -10
    k.block((-hw + 3.05, hy - 2.6, 1.4), (1.55, 0.6, 1.25), 'stone', 0.95, rng=rng, jit=0.08)
    k.block((-hw + 3.05, hy + 2.6, 1.2), (1.55, 0.6, 1.05), 'stone', 0.9, rng=rng, jit=0.08)
    k.block((-hw + 2.05, hy, 1.55), (0.55, 2.0, 1.4), 'stone', 0.85, rng=rng, jit=0.08)
    k.face([(-hw + 2.7, hy - 1.8, 0.3), (-hw + 4.6, hy - 1.8, 0.3), (-hw + 4.6, hy + 1.8, 0.3), (-hw + 2.7, hy + 1.8, 0.3)],
           'interior', 0.8, out=(0, 0, 1))
    k.obox((-hw + 3.6, hy - 0.3, 0.6), (0.3, 1.1, 0.25), 'wood_dark', 0.7, yaw=0.3, skip='b')
    k.block((-hw + 3.6, hy + 0.2, 0.55), (0.55, 0.7, 0.25), 'lamp_glow', 1.0, rng=rng, jit=0.3, skip='b')
    # the L-shaped bar with mugs, barrels behind it
    bx, by = (hw - 13, -hd + 9) if not alt else (hw - 12, -hd + 13)
    k.box((bx, by, 0.15), (bx + 9.5, by + 2.2, 2.5), 'wood', 1.0, skip='b')
    k.box((bx - 0.2, by - 0.2, 2.5), (bx + 9.7, by + 2.4, 2.72), 'wood_dark', 1.05, skip='b')
    k.box((bx, by + 2.2, 0.15), (bx + 2.2, by + 8.0, 2.5), 'wood', 0.95, skip='b')
    k.box((bx - 0.2, by + 2.4, 2.5), (bx + 2.4, by + 8.2, 2.72), 'wood_dark', 1.05, skip='b')
    for mx in (bx + 3.2, bx + 6.4):
        k.cyl((mx, by + 1.1), 0.42, 2.72, 3.45, 'bronze', 1.0, seg=6, cap='t', capcol=0.5)
    barrel(k, (bx + 6.5, by + 5.5, 0.15), r=1.5, h=2.8)
    barrel(k, (bx + 9.8, by + 6.0, 0.15), r=1.4, h=2.6)
    barrel(k, (bx + 4.5, by + 10.5, 0.15), r=1.4, h=2.9, lying=True, yaw=0.9)
    # two tables (one tipped) and a stool
    tx, ty = (-6, -hd + 11) if not alt else (-9, -hd + 7)
    k.box((tx - 2.6, ty - 1.7, 1.9), (tx + 2.6, ty + 1.7, 2.3), 'wood', 1.1, skip='')
    for sx in (-2.1, 2.1):
        for sy in (-1.3, 1.3):
            k.box((tx + sx - 0.22, ty + sy - 0.22, 0.15), (tx + sx + 0.22, ty + sy + 0.22, 1.9), 'wood_dark', 1.0, skip='bt')
    k.obox((tx + 7.5, ty + 3.5, 1.5), (2.4, 0.22, 1.5), 'wood', 1.05, yaw=0.5, roll=0.35, skip='')
    k.cyl((tx - 4.6, ty + 0.4), 0.8, 1.2, 1.5, 'wood', 0.95, seg=7, cap='t')
    for a in range(3):
        k.cyl((tx - 4.6 + math.cos(a * 2.1) * 0.55, ty + 0.4 + math.sin(a * 2.1) * 0.55), 0.14, 0.15, 1.2, 'wood_dark', 1.0, seg=4, cap='')
    for _ in range(3):         # fallen stones
        s = rng.uniform(0.8, 1.3)
        k.block((rng.uniform(-hw + 5, hw - 5), rng.uniform(-hd + 4, hd - 4), 0.15 + s * 0.5), (s, s * 0.8, s * 0.5), 'stone',
                stone_tone(rng, 0.2, 0.95), yaw=rng.uniform(0, 3), rng=rng)
    return k.finish(ao=0.6, ao_dist=3.5, dirt=0.0)


def interior_chapel(name, alt, mirror=False):
    """Inside the flattened chapel: flagstones, pews, the altar, the fallen bell, the font, shards of glass."""
    w, d = NOMINAL['big']
    rng = random.Random(srand('chapel_in', alt))
    k = K(name, 41 + alt, mirror=mirror)
    hw, hd = w / 2, d / 2
    nxs, nys = 6, 8
    for i in range(nxs):       # flagstones, a path of paler ones up the aisle
        for j in range(nys):
            xa, xb = -hw + 2 + (w - 4) * i / nxs, -hw + 2 + (w - 4) * (i + 1) / nxs
            ya, yb = -hd + 2 + (d - 4) * j / nys, -hd + 2 + (d - 4) * (j + 1) / nys
            aisle = i in (2, 3)
            k.face([(xa + 0.05, ya + 0.05, 0.15), (xb - 0.05, ya + 0.05, 0.15), (xb - 0.05, yb - 0.05, 0.15), (xa + 0.05, yb - 0.05, 0.15)],
                   'stone_pale' if aisle else 'stone_dark', stone_tone(rng, 0.2, 0.9 if aisle else 1.0), out=(0, 0, 1))
    k.face([(-hw + 2, -hd + 2, 0.12), (hw - 2, -hd + 2, 0.12), (hw - 2, hd - 2, 0.12), (-hw + 2, hd - 2, 0.12)], 'crack', 1.0, out=(0, 0, 1))
    stub_ring(k, w, d, rng, gap=0.22, hmax=2.9, door_gap=(0, 3.4), seg=(7.0, 12.0))
    # tower base at the north-west, filled with fallen stone, and the cracked bell beside it
    tx0, ty1 = -hw + 3.0, hd - 2.0
    for (a, b) in (((tx0, ty1 - 14), (tx0 + 14, ty1 - 12.4)), ((tx0 + 12.4, ty1 - 14), (tx0 + 14, ty1))):
        hh = rng.uniform(2.0, 3.0)
        k.block(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.15 + hh / 2), ((b[0] - a[0]) / 2, (b[1] - a[1]) / 2, hh / 2), 'stone', 0.95, rng=rng, jit=0.05)
    for _ in range(4):
        s = rng.uniform(1.0, 1.7)
        k.block((tx0 + rng.uniform(2.5, 10), ty1 - rng.uniform(2.5, 10), 0.15 + s * 0.5), (s, s * 0.85, s * 0.5), 'stone',
                stone_tone(rng, 0.2, 0.95), yaw=rng.uniform(0, 3), rng=rng)
    bx, by = tx0 + 18.5, ty1 - 8.5 - (3 if alt else 0)
    k.at((bx, by, 1.5), 0.6 if not alt else 2.2, math.pi / 2 - 0.25)
    k.lathe((0, 0), [(2.35, -2.0), (2.2, -1.75), (1.75, -0.9), (1.4, 0.0), (1.25, 0.45), (0.5, 0.75), (0, 0.8)], 'bronze', 1.0, seg=10)
    k.face(list(reversed(k.ring((0, 0), 2.2, -1.98, 10))), 'interior', 0.8, out=(0, 0, -1))
    k.pop()
    # chancel wall with an arch gap, the altar behind it
    cy = hd - 0.3 * d
    for xa, xb in ((-hw + 17.5, -3.2), (3.2, hw - 2)):
        if xb - xa > 1:
            hh = rng.uniform(1.6, 2.6)
            k.block(((xa + xb) / 2, cy, 0.15 + hh / 2), ((xb - xa) / 2, 0.8, hh / 2), 'stone', 0.95, rng=rng, jit=0.06)
    ax, ay = (6.5 if not alt else 4.0), hd - 6.5
    k.box((ax - 4, ay - 1.5, 0.15), (ax + 4, ay + 1.5, 2.4), 'stone_pale', 1.0, skip='b')
    k.box((ax - 4.2, ay - 1.7, 2.1), (ax + 4.2, ay + 1.7, 2.6), 'cloth_cream', 1.0, skip='b')
    k.box((ax - 1.0, ay - 1.75, 1.3), (ax + 1.0, ay + 1.75, 2.66), 'cloth_red', 1.0, skip='b')
    k.lathe((ax, ay), [(0.5, 2.66), (0.18, 2.8), (0.18, 3.2), (0.55, 3.45), (0.45, 3.7), (0, 3.75)], 'gold', 1.0, seg=7)
    k.lathe((ax - 6.3, ay), [(0.5, 0.15), (0.14, 0.4), (0.14, 2.7), (0.4, 2.9), (0, 3.0)], 'gold', 0.95, seg=6)        # a candle stand
    k.at((ax + 7.0, ay - 2.5, 0.45), 0.7, math.pi / 2)                                                                   # the other one, down
    k.lathe((0, 0), [(0.5, -1.5), (0.14, -1.25), (0.14, 1.1), (0.4, 1.3), (0, 1.4)], 'gold', 0.9, seg=6)
    k.pop()
    # pews either side of the aisle
    for r in range(4):
        for s in (-1, 1):
            if rng.random() < 0.2:
                continue
            px = s * (2.4 + 3.6)
            py = -hd + 7.5 + r * 4.4
            sh = rng.uniform(-0.8, 0.8) if rng.random() < 0.4 else 0.0
            k.at((px + sh, py, 0.15), sh * 0.3)
            k.box((-3.4, -0.8, 0.75), (3.4, 0.6, 1.0), 'wood', rng.uniform(0.9, 1.1), skip='b')
            k.box((-3.4, 0.6, 0.0), (3.4, 0.85, 2.3), 'wood', 0.9, skip='b')
            for xx in (-3.4, 3.15):
                k.box((xx, -0.85, 0), (xx + 0.25, 0.85, 1.6), 'wood_dark', 1.0, skip='b')
            k.pop()
    # the font, by the door
    fx, fy = (hw - 7, -hd + 7) if not alt else (-hw + 7, -hd + 7)
    k.lathe((fx, fy), [(1.5, 0.15), (1.3, 0.5), (0.8, 0.9), (0.8, 1.5), (1.9, 2.1), (1.95, 2.5), (1.45, 2.5), (1.35, 2.3)], 'stone_pale', 1.0, seg=8)
    k.face(k.ring((fx, fy), 1.38, 2.36, 8), 'water', 1.0, out=(0, 0, 1))
    # stained-glass shards along the walls
    for i in range(9):
        s = rng.choice([-1, 1])
        x = s * (hw - rng.uniform(3, 5.5))
        y = rng.uniform(-hd + 4, hd - 16)
        a = rng.uniform(0, TAU)
        r = rng.uniform(0.7, 1.3)
        k.face([(x + math.cos(a) * r, y + math.sin(a) * r, 0.22), (x + math.cos(a + 2.2) * r, y + math.sin(a + 2.2) * r, 0.22),
                (x + math.cos(a + 4.1) * r * 0.8, y + math.sin(a + 4.1) * r * 0.8, 0.22)],
               ['window_blue', 'window_red', 'window_gold', 'window_green'][i % 4], 1.0, out=(0, 0, 1))
    for _ in range(3):
        s = rng.uniform(0.8, 1.3)
        k.block((rng.uniform(-hw + 5, hw - 5), rng.uniform(-hd + 4, hd - 14), 0.15 + s * 0.5), (s, s * 0.8, s * 0.5), 'stone',
                stone_tone(rng, 0.2, 0.95), yaw=rng.uniform(0, 3), rng=rng)
    return k.finish(ao=0.6, ao_dist=3.5, dirt=0.0)
