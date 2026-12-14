# The Endgame is 3D, real look: the castle front the city ends at (curtain wall, the two gate towers, the gatehouse,
# their crack stages, breaches and torn ends) and the keep behind it. Part of env_city.py; footprints, heights and
# names follow the toon twin (blender/env_city.py): the rules shoot from these battlements.

import math
import os
import random
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from env_city_kit import (K, TAU, cmul, srand, h01, stone_tone, masonry, quoins, crack, heap, cone_roof, lerp, clamp,  # noqa: E402
                          smoothstep)
from env_city_street import merlon  # noqa: E402
from env_city_houses import spire  # noqa: E402

WALL_Y0, WALL_Y1 = 44.0, 74.0     # the curtain wall stands on world y 44..74 (30 thick); the face is at y = 74
WALL_H, TOWER_H = 46.0, 57.0


class _seq_rng:
    """Layout numbers come from the shared rng (same blocks at every stage); damage numbers from its own."""

    def __init__(self, rng, st, key):
        self.lay = rng
        self.d = random.Random(srand(key, 'stage', st))

    def random(self):
        return self.lay.random()

    def uniform(self, a, b):
        return self.d.uniform(a, b)

    def randrange(self, *a):
        return self.d.randrange(*a)

    def choice(self, s):
        return self.d.choice(s)


def cf_damage(k, st, rng, x0, x1, yf, H, mapfn=None, foot_y=None, outfn=None):
    """Crack stage st (1..4) on a south face at Blender y = yf spanning x0..x1 and z 0..H: long cracks, chips knocked
    out of the face, stones at the foot."""
    w = x1 - x0
    n = st * 2 + (1 if w > 30 else 0)
    for i in range(n):
        x = x0 + w * (i + 0.5) / n + rng.uniform(-2.5, 2.5)
        x = clamp(x, x0 + 1.5, x1 - 1.5)
        top = H - rng.uniform(4, 16)
        ln = rng.uniform(10, 14 + 6 * st)
        crack(k, x, top, ln, yf - 0.14, rng, width=0.42 + 0.13 * st, mapfn=mapfn, outfn=outfn, segl=3.0)
    for i in range(st * 2):        # chips knocked out of the face: a dark hollow with a paler broken rim
        x = rng.uniform(x0 + 2, x1 - 2)
        z = rng.uniform(5, H - 4)
        s = rng.uniform(1.2, 2.2 + 0.3 * st)
        q = [(x - s, z - s * 0.4), (x + s * 0.6, z - s * 0.7), (x + s, z + s * 0.3), (x - s * 0.2, z + s * 0.8)]
        q2 = [(x + (a - x) * 0.62, z + (b - z) * 0.62 - s * 0.08) for (a, b) in q]
        if mapfn:
            o = outfn(x, z) if outfn else None
            k.face([mapfn(a, b) for (a, b) in q], 'stone_dark', 0.85, out=o)
            k.face([mapfn(a + 0.001, b) for (a, b) in q2], 'crack', 1.0, out=o)
        else:
            k.face([(a, yf - 0.1, b) for (a, b) in q], 'stone_dark', 0.85, out=(0, -1, 0))
            k.face([(a, yf - 0.16, b) for (a, b) in q2], 'crack', 1.0, out=(0, -1, 0))
    fy = foot_y if foot_y is not None else yf
    for i in range(st * 2):        # stones at the foot
        s = rng.uniform(0.8, 1.6)
        k.block((rng.uniform(x0 + 1, x1 - 1), fy - rng.uniform(0.5, 4.0), s * 0.55), (s, s * 0.8, s * 0.55), 'stone',
                stone_tone(rng, 0.25, 0.95), yaw=rng.uniform(0, 3), roll=rng.uniform(-0.3, 0.3), rng=rng)


def merlons(k, x0, x1, y0, y1, z, rng, gone=(), step=7.0, wm=4.0, h=4.2, col=1.0, cap=True):
    n = max(1, round((x1 - x0) / step))
    for i in range(n):
        x = x0 + (x1 - x0) * (i + 0.5) / n
        if i in gone:
            # a broken stump
            k.block((x - 0.75, (y0 + y1) / 2, z + 0.6), (wm / 2 - 0.75, (y1 - y0) / 2, 0.6), 'stone', 0.9, rng=rng, jit=0.15)
            continue
        merlon(k, (x - wm / 2, y0, z), (x + wm / 2, y1, z + h), rng, cap=cap, base=col)


def arrow_slit(k, x, y, z0, z1):
    """A cross-shaped loop in a dressed surround, the dark behind it."""
    k.face([(x - 1.5, y - 0.12, z0 - 1), (x + 1.5, y - 0.12, z0 - 1), (x + 1.5, y - 0.12, z1 + 1), (x - 1.5, y - 0.12, z1 + 1)], 'stone_pale', 0.97,
           out=(0, -1, 0))
    k.face([(x - 0.42, y - 0.2, z0), (x + 0.42, y - 0.2, z0), (x + 0.42, y - 0.2, z1), (x - 0.42, y - 0.2, z1)], 'interior', 0.7, out=(0, -1, 0))
    zm = lerp(z0, z1, 0.62)
    k.face([(x - 1.1, y - 0.2, zm - 0.35), (x + 1.1, y - 0.2, zm - 0.35), (x + 1.1, y - 0.2, zm + 0.35), (x - 1.1, y - 0.2, zm + 0.35)], 'interior', 0.7,
           out=(0, -1, 0))


def curtain(k, x0, x1, cy, rng, st=0, slits=True, H=WALL_H, ends='we', proud_merlons=False):
    """A length of the curtain wall between x0 and x1 (object space); cy = the prop's centre in world y. A battered
    foot, coursed masonry, a string course, a parapet carried out on corbels, merlons with cap stones."""
    ys, yn = -(WALL_Y1 - cy), -(WALL_Y0 - cy)       # Blender y of the south face and of the back
    L = x1 - x0
    masonry(k, (x0, ys), (x1, ys), 0, 4.0, rng, (0, -1, 0.4), course=2.0, block=4.6, base=0.9,
            mapfn=lambda u, z: (x0 + u, ys - 1.6 * (1 - z / 4.0), z))
    masonry(k, (x0, ys), (x1, ys), 4.0, H - 5.2, rng, (0, -1, 0), course=2.3, block=4.6, grad=0.14)
    masonry(k, (x0, ys), (x1, ys), H - 4.0, H - 1.7, rng, (0, -1, 0), course=2.3, block=4.6)
    k.box((x0, ys - 0.5, H - 5.2), (x1, ys, H - 4.0), 'stone_pale', 0.95, skip='n' + ('' if 'w' in ends else 'w') + ('' if 'e' in ends else 'e'))
    masonry(k, (x1, yn), (x0, yn), 0, H, rng, (0, 1, 0), course=11.5, block=22.0, base=0.8)
    nf = max(2, round(L / 7.5))
    for i in range(nf):        # the wall walk
        xa, xb = lerp(x0, x1, i / nf), lerp(x0, x1, (i + 1) / nf)
        k.face([(xa, ys, H), (xb, ys, H), (xb, yn, H), (xa, yn, H)], 'stone_dark', stone_tone(rng, 0.12, 1.14), out=(0, 0, 1))
    if 'w' in ends:
        masonry(k, (x0, yn), (x0, ys), 0, H, rng, (-1, 0, 0), course=5.75, block=10.0, base=0.95)
    if 'e' in ends:
        masonry(k, (x1, ys), (x1, yn), 0, H, rng, (1, 0, 0), course=5.75, block=10.0, base=0.88)
    # the parapet, carried out over the face on a row of corbels
    po = 0.7
    nc = max(2, round(L / 2.6))
    for i in range(nc):
        x = lerp(x0, x1, (i + 0.5) / nc)
        k.box((x - 0.5, ys - po, H - 1.7), (x + 0.5, ys, H - 0.6), 'stone_pale', 0.9, skip='nt')
        k.face([(x - 0.5, ys - po, H - 1.7), (x + 0.5, ys - po, H - 1.7), (x + 0.5, ys, H - 2.6), (x - 0.5, ys, H - 2.6)], 'stone_pale', 0.8, out=(0, -1, -1))
    k.box((x0, ys - po, H - 0.6), (x1, ys + 2.4, H + 1.8), 'stone', 0.97, skip=('' if 'w' in ends else 'w') + ('' if 'e' in ends else 'e'))
    gone = set()
    n = max(1, round(L / 7.0))
    if st:
        while len(gone) < min(n - 1, st + (1 if st >= 3 else 0)):
            gone.add(rng.randrange(n))
    merlons(k, x0, x1, ys - po, ys + 2.4, H + 1.8, rng, gone, h=5.2 if proud_merlons else 4.2)
    k.box((x0, yn - 1.6, H), (x1, yn, H + 2.4), 'stone', 0.9, skip='b')
    if slits:
        ns = max(1, round(L / 24))
        for i in range(ns):
            arrow_slit(k, x0 + L * (i + 0.5) / ns, ys, 20, 27)
    # putlog holes: the sockets the builders' scaffold stood in
    for i in range(max(1, round(L / 9))):
        x = x0 + L * (i + 0.5) / max(1, round(L / 9)) + (h01(int(x0 * 7), i) - 0.5) * 2
        k.face([(x - 0.4, ys - 0.05, 12.2), (x + 0.4, ys - 0.05, 12.2), (x + 0.4, ys - 0.05, 13.0), (x - 0.4, ys - 0.05, 13.0)], 'crack', 1.0, out=(0, -1, 0))
        k.face([(x + 1.6, ys - 0.05, 32.4), (x + 2.4, ys - 0.05, 32.4), (x + 2.4, ys - 0.05, 33.2), (x + 1.6, ys - 0.05, 33.2)], 'crack', 1.0, out=(0, -1, 0))
    if st:
        cf_damage(k, st, rng, x0, x1, ys, H, foot_y=ys - 1.6)
    return ys, yn


def cf_wall(name, st=0, w=45.0):
    rng = random.Random(srand('cf_wall', w))
    k = K(name, 180)
    curtain(k, -w / 2, w / 2, 37.0, rng if st == 0 else _seq_rng(rng, st, 'cf_wall'), st)
    return k.finish(ao=0.5, ao_dist=7.0, dirt=3.5)


def cf_tower(name, side, st=0):
    """A gate tower prop, 50 x 80 (centre world y 40): the round tower (r 17, centred 8 px off the prop centre, away
    from the gate, world y 63) and the stub of curtain between it and the gate. side = -1 west, +1 east (its mirror)."""
    lay = random.Random(srand('cf_tower'))
    rng = _seq_rng(lay, st, 'cf_tower') if st else lay
    k = K(name, 190, mirror=side > 0)
    cx, cy = -8.0, -(63.0 - 40.0)     # built as the west tower
    R, H = 17.0, TOWER_H
    seg = 20
    # the stub of curtain from the tower to the gate (first: its face is behind the drum's)
    ys, yn = curtain(k, cx + R - 4.0, 25.0, 40.0, lay, 0, slits=False, ends='e')
    k.drum((cx, cy), R + 1.2, 0, 3.8, 'stone', lay, seg=seg, rows=2, r1=R, base=0.9)                   # the battered foot
    k.drum((cx, cy), R, 3.8, H - 6, 'stone', lay, seg=seg, rows=14, grad=0.12)
    k.drum((cx, cy), R + 0.6, H - 12.6, H - 11.6, 'stone_pale', lay, seg=seg, rows=1, vary=0.08, base=0.95)   # a string course
    # the fighting top: carried out on corbels, a parapet, merlons with cap stones
    for i in range(seg * 2):
        a = TAU * (i + 0.5) / (seg * 2)
        k.at((cx + math.cos(a) * R, cy + math.sin(a) * R, 0), a)
        k.box((-0.1, -0.55, H - 7.3), (1.5, 0.55, H - 6.0), 'stone_pale', 0.9, skip='wt')
        k.face([(1.5, -0.55, H - 7.3), (1.5, 0.55, H - 7.3), (-0.05, 0.55, H - 8.6), (-0.05, -0.55, H - 8.6)], 'stone_pale', 0.8, out=(1, 0, -1))
        k.pop()
    k.drum((cx, cy), R + 1.6, H - 6.0, H - 3.4, 'stone', lay, seg=seg, rows=1)
    k.drum((cx, cy), R + 1.6, H - 3.4, H, 'stone', lay, seg=seg, rows=1)
    k.face(list(reversed(k.ring((cx, cy), R + 1.6, H - 6.0, seg))), 'stone_dark', 0.8, out=(0, 0, -1))
    nflag = 10
    for i in range(nflag):      # the roof of the tower: flags laid in wedges
        a0, a1 = TAU * i / nflag, TAU * (i + 1) / nflag
        k.face([(cx, cy, H - 3.2), (cx + math.cos(a0) * (R - 0.6), cy + math.sin(a0) * (R - 0.6), H - 3.4),
                (cx + math.cos(a1) * (R - 0.6), cy + math.sin(a1) * (R - 0.6), H - 3.4)], 'stone_dark', stone_tone(lay, 0.12, 1.12), out=(0, 0, 1))
    gone = set()
    if st:
        while len(gone) < st + 1:
            gone.add(rng.randrange(seg // 2))
    for i in range(seg):
        a0, a1 = TAU * i / seg, TAU * (i + 1) / seg
        am = (a0 + a1) / 2
        tall = i % 2 == 0 and (i // 2) not in gone
        h1 = H + 4.6 if tall else (H + 1.3 if i % 2 else H + 0.6)
        c = stone_tone(lay, 0.16)
        ro, ri = R + 1.6, R - 0.6
        P = lambda r, a, z: (cx + math.cos(a) * r, cy + math.sin(a) * r, z)
        radial = lambda co, cc=Vector((cx if side < 0 else -cx, cy, 0)): Vector((co.x - cc.x, co.y - cc.y, 0))
        inward = lambda co, cc=Vector((cx if side < 0 else -cx, cy, 0)): Vector((cc.x - co.x, cc.y - co.y, 0))
        k.face([P(ro, a0, H), P(ro, a1, H), P(ro, a1, h1), P(ro, a0, h1)], 'stone', c, out=(math.cos(am), math.sin(am), 0), nrm=radial)
        k.face([P(ri, a1, H - 3.4), P(ri, a0, H - 3.4), P(ri, a0, h1), P(ri, a1, h1)], 'stone', cmul(c, 0.9), out=(-math.cos(am), -math.sin(am), 0),
               nrm=inward)
        if tall:
            k.face([P(ro + 0.12, a0, h1), P(ro + 0.12, a1, h1), P(ri - 0.12, a1, h1), P(ri - 0.12, a0, h1)], 'stone_pale', c, out=(0, 0, 1))
            for (aa, sg) in ((a0, -1), (a1, 1)):
                k.face([P(ro, aa, H + 1.3), P(ri, aa, H + 1.3), P(ri, aa, h1), P(ro, aa, h1)], 'stone', cmul(c, 0.92),
                       out=(-math.sin(aa) * sg, math.cos(aa) * sg, 0))
        else:
            k.face([P(ro, a0, h1), P(ro, a1, h1), P(ri, a1, h1), P(ri, a0, h1)], 'stone_dark' if i % 2 == 0 else 'stone_pale', c, out=(0, 0, 1))

    def on(u, z, proud=0.18):        # u = px along the wall from the tower's south point (+ = east)
        a = -math.pi / 2 + u / R
        return (cx + math.cos(a) * (R + proud), cy + math.sin(a) * (R + proud), z)

    def outv(u, z):
        a = -math.pi / 2 + u / R
        return (math.cos(a), math.sin(a), 0)

    def onf(uz, m, col, proud=0.18):
        um = sum(p[0] for p in uz) / len(uz)
        k.face([on(u, z, proud) for (u, z) in uz], m, col, out=outv(um, 0))
    # the banner: long, red, swallow-tailed, hung from a pole in soft folds, a gold crown on it; a lit window under it
    zb1, zb0 = 42.0, 20.0
    k.at((0, 0, 0))
    a_l, a_r = on(-5.6, zb1 + 1.3, 0.75), on(5.6, zb1 + 1.3, 0.75)
    k.beam(a_l, a_r, 0.5, 0.5, 'wood_dark', 1.0, out=(0, 0, 1), faces='fse')
    k.pop()
    nfold = 6
    for i in range(nfold):
        ua, ub = -4.5 + 9.0 * i / nfold, -4.5 + 9.0 * (i + 1) / nfold
        pa, pb = 0.3 + 0.32 * (i % 2), 0.3 + 0.32 * ((i + 1) % 2)
        for (za, zb_) in ((zb0 + 4.5, (zb0 + 4.5 + zb1 + 1) / 2), ((zb0 + 4.5 + zb1 + 1) / 2, zb1 + 1)):
            k.face([on(ua, za, pa), on(ub, za, pb), on(ub, zb_, pb), on(ua, zb_, pa)], 'cloth_red', 0.9 + 0.14 * (i % 2), out=outv((ua + ub) / 2, 0))
    onf([(-4.5, zb0 + 4.5), (-1.5, zb0 + 4.5), (-3.6, zb0)], 'cloth_red', 0.92, 0.45)
    onf([(1.5, zb0 + 4.5), (4.5, zb0 + 4.5), (3.6, zb0)], 'cloth_red', 0.92, 0.45)
    onf([(-1.5, zb0 + 4.5), (1.5, zb0 + 4.5), (0, zb0 + 2.6)], 'cloth_red', 0.85, 0.45)
    for (ua, ub, zt2) in ((-2.6, -1.2, 37.4), (-0.9, 0.9, 38.2), (1.2, 2.6, 37.4)):      # the crown: a band and three points
        onf([(ua, 34.4), (ub, 34.4), ((ua + ub) / 2, zt2)], 'gold', 1.0, 0.78)
    onf([(-2.6, 32.6), (2.6, 32.6), (2.6, 34.6), (-2.6, 34.6)], 'gold', 1.0, 0.78)
    onf([(-2.1, 8.0), (2.1, 8.0), (2.1, 14.6), (0, 16.5), (-2.1, 14.6)], 'stone_pale', 1.0, 0.12)
    onf([(-1.2, 9.0), (1.2, 9.0), (1.2, 14.0), (0, 15.2), (-1.2, 14.0)], 'window_lit', 1.0, 0.2)
    onf([(-0.1, 9.0), (0.1, 9.0), (0.1, 15.0), (-0.1, 15.0)], 'iron', 1.0, 0.26)
    onf([(-1.2, 11.9), (1.2, 11.9), (1.2, 12.1), (-1.2, 12.1)], 'iron', 1.0, 0.26)
    for (u0, zz) in ((-13.0, 30.0), (12.0, 22.0)):            # arrow loops round the drum
        onf([(u0 - 1.2, zz - 1), (u0 + 1.2, zz - 1), (u0 + 1.2, zz + 7), (u0 - 1.2, zz + 7)], 'stone_pale', 0.97, 0.1)
        onf([(u0 - 0.4, zz), (u0 + 0.4, zz), (u0 + 0.4, zz + 6), (u0 - 0.4, zz + 6)], 'interior', 0.7, 0.16)
    if st:
        cf_damage(k, st, rng, -20.0, 4.0, 0, H - 6, mapfn=lambda x, z: on(x - cx, z, 0.15), foot_y=cy - R,
                  outfn=lambda x, z: outv(x - cx, z))
        cf_damage(k, max(1, st - 1), rng, cx + R + 1, 25.0, ys, WALL_H, foot_y=ys - 1.6)
    return k.finish(ao=0.5, ao_dist=7.0, dirt=3.5)


def arch_pts(hw, zs, zt, n=6):
    """Half-outline of a pointed arch: from the spring (hw, zs) to the point (0, zt)."""
    out = []
    am = math.pi / 2 * 0.72
    for i in range(n + 1):
        a = am * i / n
        out.append((hw * (math.cos(a) - math.cos(am)) / (1 - math.cos(am)), zs + (zt - zs) * math.sin(a) / math.sin(am)))
    return out


def cf_gate(name, st=0):
    """The gatehouse, 26 x 74: a pointed arch in a moulded stone hood, iron-bound oak doors, the portcullis down in
    front of them, prouder merlons, a torch either side, the crowned banner over the arch."""
    lay = random.Random(srand('cf_gate'))
    rng = _seq_rng(lay, st, 'cf_gate') if st else lay
    k = K(name, 200)
    w = 26.0
    H = WALL_H + 5.0
    ys, yn = curtain(k, -w / 2, w / 2, 37.0, rng, st, slits=False, H=H, proud_merlons=True)
    hw, zs, zt = 8.5, 17.0, 29.0
    half = arch_pts(hw, zs, zt)
    outline = [(-hw, 0)] + [(-x, z) for (x, z) in half] + [(x, z) for (x, z) in reversed(half[:-1])] + [(hw, 0)]
    y = ys - 0.22
    k.face([(x, y, z) for (x, z) in outline], 'interior', 0.8, out=(0, -1, 0))
    # oak double doors, set back in the dark: planks, iron straps, studs
    yd = y - 0.12
    for s in (-1, 1):
        npl = 4
        for i in range(npl):
            xa, xb = 0.15 + (hw - 1.15) * i / npl, 0.15 + (hw - 1.15) * (i + 1) / npl
            top = lambda xx: (zs - 0.5) + (zt - 1.6 - zs + 0.5) * (1 - (xx / (hw - 1.0)) ** 1.7)
            k.face([(s * xa, yd, 0), (s * xb, yd, 0), (s * xb, yd, top(xb)), (s * xa, yd, top(xa))], 'wood', 0.78 + 0.2 * lay.random(), out=(0, -1, 0))
        for zz in (5.0, 12.5):
            k.face([(s * 0.2, yd - 0.08, zz), (s * (hw - 1.1), yd - 0.08, zz), (s * (hw - 1.1), yd - 0.08, zz + 1.0), (s * 0.2, yd - 0.08, zz + 1.0)],
                   'iron', 1.0, out=(0, -1, 0))
    # the portcullis: a grid of iron-shod bars
    yp = ys - 0.95
    for i in range(6):
        x = -hw + 1.2 + (2 * hw - 2.4) * i / 5
        top = zs + (zt - zs) * (1 - abs(x) / hw) ** 0.8 - 0.8
        lean = (rng.uniform(-0.8, 0.8) if st >= 3 else 0.0)
        k.beam((x, yp + 0.4, 1.2), (x + lean, yp + 0.4, top), 0.9, 0.4, 'iron', 1.0, out=(0, -1, 0), faces='fs')
        k.face([(x - 0.45, yp, 1.2), (x + 0.45, yp, 1.2), (x, yp + 0.2, 0.0)], 'iron', 1.2, out=(0, -1, 0))
    for zz in (5.0, 10.0, 15.0, 20.0):
        xw = hw * 0.98 if zz < zs else hw * (1 - (zz - zs) / (zt - zs)) ** 0.9
        k.box((-xw, yp - 0.1, zz), (xw, yp + 0.3, zz + 0.9), 'iron', 1.08, skip='nwe')
    # the stone hood: jambs and voussoirs standing proud
    for s in (-1, 1):
        x0, x1 = (s * hw - (0 if s > 0 else 2.0), s * hw + (2.0 if s > 0 else 0))
        masonry(k, (x0, ys - 1.6), (x1, ys - 1.6), 0, zs, lay, (0, -1, 0), course=2.1, block=2.4, m='stone_pale', vary=0.1)
        k.face([(s * (hw + 2.0), ys - 1.6, 0), (s * (hw + 2.0), ys, 0), (s * (hw + 2.0), ys, zs), (s * (hw + 2.0), ys - 1.6, zs)], 'stone_pale', 0.92,
               out=(s, 0, 0))
        k.face([(s * hw, ys - 1.6, 0), (s * hw, ys - 0.2, 0), (s * hw, ys - 0.2, zs), (s * hw, ys - 1.6, zs)], 'stone_pale', 0.78, out=(-s, 0, 0))
        hi = arch_pts(hw, zs, zt)
        ho = arch_pts(hw + 2.0, zs, zt + 2.6)
        for i in range(len(hi) - 1):
            c = stone_tone(lay, 0.1, 1.0 if i % 2 else 0.93)
            k.face([(s * hi[i][0], ys - 1.6, hi[i][1]), (s * hi[i + 1][0], ys - 1.6, hi[i + 1][1]),
                    (s * ho[i + 1][0], ys - 1.6, ho[i + 1][1]), (s * ho[i][0], ys - 1.6, ho[i][1])], 'stone_pale', c, out=(0, -1, 0))
            k.face([(s * ho[i][0], ys - 1.6, ho[i][1]), (s * ho[i + 1][0], ys - 1.6, ho[i + 1][1]),
                    (s * ho[i + 1][0], ys, ho[i + 1][1]), (s * ho[i][0], ys, ho[i][1])], 'stone_pale', cmul(c, 1.03), out=(s * 0.5, 0, 1))
            k.face([(s * hi[i][0], ys - 1.6, hi[i][1]), (s * hi[i + 1][0], ys - 1.6, hi[i + 1][1]),
                    (s * hi[i + 1][0], ys - 0.2, hi[i + 1][1]), (s * hi[i][0], ys - 0.2, hi[i][1])], 'stone_pale', cmul(c, 0.72), out=(-s * 0.5, 0, -1))
    k.box((-hw - 2.6, ys - 2.2, zt + 3.4), (hw + 2.6, ys, zt + 5.0), 'stone_pale', 0.97, skip='n')
    # the banner over the arch: red, with the crown
    k.box((-3.6, ys - 0.5, zt + 12.3), (3.6, ys - 0.1, zt + 12.8), 'wood_dark', 1.0, skip='n')
    for i in range(4):
        xa, xb = -3 + 1.5 * i, -3 + 1.5 * (i + 1)
        pa, pb = 0.2 + 0.25 * (i % 2), 0.2 + 0.25 * ((i + 1) % 2)
        lo_a, lo_b = zt + 6.5 + abs(xa) * 0.9, zt + 6.5 + abs(xb) * 0.9
        k.face([(xa, ys - pa, lo_a), (xb, ys - pb, lo_b), (xb, ys - pb, zt + 12.4), (xa, ys - pa, zt + 12.4)], 'cloth_red', 0.92 + 0.12 * (i % 2),
               out=(0, -1, 0))
    k.face([(-1.5, ys - 0.6, zt + 9.0), (1.5, ys - 0.6, zt + 9.0), (1.5, ys - 0.6, zt + 10.0), (1.9, ys - 0.6, zt + 11.6),
            (0.8, ys - 0.6, zt + 10.7), (0, ys - 0.6, zt + 12.0), (-0.8, ys - 0.6, zt + 10.7), (-1.9, ys - 0.6, zt + 11.6),
            (-1.5, ys - 0.6, zt + 10.0)], 'gold', 1.0, out=(0, -1, 0))
    # torches in iron brackets
    for s in (-1, 1):
        x = s * 11.6
        k.box((x - 0.2, ys - 1.9, 18.0), (x + 0.2, ys, 18.4), 'iron', 1.0, skip='n')
        k.lathe((x, ys - 1.95), [(0.28, 17.6), (0.4, 20.6), (0.62, 21.2), (0.5, 21.4)], 'wood_dark', 0.9, seg=6)
        k.lathe((x, ys - 1.95), [(0.5, 21.3), (0.85, 22.2), (0.55, 23.3), (0, 24.0)], 'lamp_glow', 1.0, seg=6)
    return k.finish(ao=0.5, ao_dist=7.0, dirt=3.5)


def cf_tear(name, side):
    """The torn end of the standing wall beside a breach. `l` stands on the west edge of the gap (the wall carries
    on to the west of it), `r` on the east edge (its mirror). Origin: the gap's edge on the wall's centre line."""
    rng = random.Random(srand('cf_tear'))
    k = K(name, 210, mirror=side == 'r')
    ys, yn = -15.0, 15.0
    steps = [(0.0, 46.0), (1.8, 39.0), (3.4, 31.0), (4.2, 24.0), (6.0, 15.0), (7.4, 7.5), (9.5, 2.5)]
    for i, (x, h) in enumerate(steps):
        x1 = steps[i + 1][0] if i + 1 < len(steps) else x + 2.2
        xa = -0.6 if i == 0 else x
        h0 = steps[i + 1][1] if i + 1 < len(steps) else 0.0
        y0, y1 = ys + rng.uniform(0, 0.8), yn - rng.uniform(0, 0.8)
        # the faced skin on the south, the broken core (darker, rougher) to the east and on top
        masonry(k, (xa, y0), (x1, y0), 0, h, rng, (0, -1, 0), course=2.3, block=2.6)
        masonry(k, (x1, y1), (xa, y1), 0, h, rng, (0, 1, 0), course=7.0, block=5.0, base=0.85)
        masonry(k, (x1, y0), (x1, y1), h0, h, rng, (1, 0, 0), course=2.6, block=4.2, m='stone_dark', vary=0.3, base=1.0)
        k.face([(xa, y0, h), (x1, y0, h), (x1, y1, h), (xa, y1, h)], 'stone_dark', stone_tone(rng, 0.2, 1.05), out=(0, 0, 1))
        # stones left sticking out of the break
        for _ in range(2):
            s = rng.uniform(0.6, 1.1)
            k.block((x1 + s * 0.3, rng.uniform(y0 + 2, y1 - 2), rng.uniform(h0 + s, max(h0 + s + 0.1, h - s))), (s, s * 1.2, s * 0.7), 'stone',
                    stone_tone(rng, 0.25), yaw=rng.uniform(-0.3, 0.3), rng=rng, jit=0.2, skip='w')
    heap(k, 9.5, 0, 4.5, 14.0, 2.2, rng, m='grit', seg=9, rings=2)
    for _ in range(7):
        s = rng.uniform(1.0, 1.8)
        k.block((rng.uniform(4, 12), rng.uniform(ys, yn), s * 0.55 + 0.4), (s, s * 0.8, s * 0.55), 'stone', stone_tone(rng, 0.25, 0.95),
                yaw=rng.uniform(0, 3), rng=rng, jit=0.2)
    return k.finish(ao=0.5, ao_dist=6.0, dirt=3.0)


def cf_breach(name, kind, w, cy, side=-1):
    """What lies in a breached section: a low fan of broken stone and dust spilling 30 px south of the foot and
    banked along the sides of the passage, beams, and for the gate the split doors and the twisted portcullis. The
    middle stays low (the boss walks in over it)."""
    rng = random.Random(srand('breach', kind, w))
    k = K(name, 220, mirror=(kind == 'tower' and side > 0))
    ys, yn = -(WALL_Y1 - cy), -(WALL_Y0 - cy)
    hw = w / 2

    def low(x, y):             # 0.35 in the middle of the passage, 1 at its sides
        return 0.35 + 0.65 * min(1.0, abs(x) / hw) ** 2
    # the dust and small stuff everything lies in
    heap(k, 0, ys - 9, hw + 1.0, 17.0, 1.5, rng, m='grit', seg=14, rings=3, hfn=low)
    heap(k, 0, (ys + yn) / 2 + 3, hw + 0.5, 18.0, 1.3, rng, m='grit', seg=12, rings=3, hfn=low)
    n = int(w * 1.25)
    for i in range(n):
        x = rng.uniform(-hw - 1, hw + 1)
        edge = abs(x) / hw                         # 0 in the middle of the passage, 1 at its sides
        t = rng.random()
        if t < 0.55:                               # the fan in front
            y = ys - rng.uniform(0, 30) * (1 - 0.35 * rng.random())
            hmax = 1.2 + 2.2 * edge ** 2 + 1.5 * max(0, 1 - abs(y - ys) / 10)
        else:                                      # along the passage, banked at the sides
            y = rng.uniform(ys, yn + 8)
            x = (hw - rng.uniform(0, 7) * (0.5 + 0.5 * rng.random())) * rng.choice([-1, 1]) if rng.random() < 0.75 else x
            edge = abs(x) / hw
            hmax = 1.0 + 5.0 * edge ** 3
        s = rng.uniform(0.9, 2.2)
        hh = min(hmax, s * 1.3) * rng.uniform(0.5, 1.0)
        k.block((x, y, hh * 0.5 + 0.25), (s, s * rng.uniform(0.7, 0.95), hh * 0.5 + 0.05), 'stone', stone_tone(rng, 0.32, 0.95),
                yaw=rng.uniform(0, TAU), roll=rng.uniform(-0.25, 0.25), rng=rng, jit=0.2)
    for i in range(max(2, int(w / 14))):
        k.obox((rng.uniform(-hw + 4, hw - 4), ys - rng.uniform(-6, 16), 1.5), (rng.uniform(3.5, 6.0), 0.45, 0.4),
               'wood_dark' if i % 2 else 'wood', 1.05, yaw=rng.uniform(0, TAU), pitch=rng.uniform(-0.12, 0.12), skip='b')
    # footings where the wall stood
    x = -hw
    while x < hw:
        ln = rng.uniform(4, 8)
        if abs(x + ln / 2) > hw * 0.45 or rng.random() < 0.4:
            hh = rng.uniform(0.4, 1.0) + 2.0 * (abs(x + ln / 2) / hw) ** 3
            x1 = min(hw, x + ln)
            k.block(((x + x1) / 2, ys + 1.75, hh / 2), ((x1 - x) / 2, 1.25, hh / 2), 'stone_dark', stone_tone(rng, 0.2, 1.0), rng=rng, jit=0.08)
        x += ln
    if kind == 'tower':
        # the stump of the round tower: a broken ring
        cx, cyy = -8.0, -(63.0 - cy)
        for i in range(14):
            if rng.random() < 0.3:
                continue
            a = TAU * (i + 0.5) / 14
            h = rng.uniform(1.0, 3.2) * (0.6 + 0.4 * abs(math.cos(a)))
            k.block((cx + math.cos(a) * 15.6, cyy + math.sin(a) * 15.6, h / 2), (1.4, 3.6, h / 2), 'stone', stone_tone(rng, 0.22),
                    yaw=a, rng=rng, jit=0.1)
        # the banner, in the dust
        k.at((cx + 3, cyy - 22, 0.5), 0.5)
        for i in range(4):
            xa, xb = -2.6 + 1.3 * i, -2.6 + 1.3 * (i + 1)
            k.face([(xa, -5, 0.1 + 0.25 * (i % 2)), (xb, -5, 0.1 + 0.25 * ((i + 1) % 2)), (xb, 5, 0.2 + 0.25 * ((i + 1) % 2)), (xa, 5, 0.2 + 0.25 * (i % 2))],
                   'cloth_red', 0.85 + 0.12 * (i % 2), out=(0, 0, 1))
        k.pop()
    if kind == 'gate':
        for i in range(6):                         # split door planks lying flat
            k.obox((rng.uniform(-8, 8), ys - rng.uniform(2, 20), 0.75 + 0.1 * i), (rng.uniform(4.5, 7.5), 1.1, 0.22), 'wood',
                   rng.choice([0.8, 0.95]), yaw=math.pi / 2 + rng.uniform(-0.6, 0.6), skip='b')
        k.at((1.5, ys - 12, 1.7), 0.35, 0.05, 0.08)   # the portcullis, twisted across them
        for i in range(6):
            x = -7 + 14 * i / 5
            k.box((x - 0.4, -9 + 0.5 * math.sin(i * 1.3), -0.2), (x + 0.4, 9 + 0.8 * math.cos(i), 0.25), 'iron', 1.0, skip='b')
        for j in range(4):
            y = -7 + 14 * j / 3
            k.box((-7.6, y - 0.4, 0.0), (7.6, y + 0.4, 0.4), 'iron', 1.1, skip='b')
        k.pop()
    return k.finish(ao=0.55, ao_dist=3.5, dirt=0.0)


def castle_backdrop(name):
    """The castle beyond the wall, for the view north of y = 0 (the boss walks off that way). Origin: world (160, 0);
    everything lies north of it (Blender +Y 58..128)."""
    rng = random.Random(srand('backdrop'))
    k = K(name, 230)
    # the inner curtain
    y0, y1, H = 58.0, 70.0, 62.0
    masonry(k, (-175, y0), (175, y0), 0, H, rng, (0, -1, 0), course=5.2, block=11.0, grad=0.2, base=0.94)
    k.face([(-175, y0, H), (175, y0, H), (175, y1, H), (-175, y1, H)], 'stone_dark', 1.1, out=(0, 0, 1))
    k.box((-175, y0 - 0.8, H - 5.5), (175, y0, H - 4.0), 'stone_pale', 0.92, skip='nwe')
    n = round(350 / 11.0)
    for i in range(n):
        x = -175 + 350 * (i + 0.5) / n
        k.box((x - 3.25, y0, H), (x + 3.25, y0 + 3.0, H + 5.5), 'stone', stone_tone(rng, 0.14, 0.95), skip='b')
    k.box((-175, y0, H), (175, y0 + 3.0, H + 2.0), 'stone', 0.92, skip='bwe')
    # the keep
    kx0, kx1, ky0, ky1, KH = -42.0, 42.0, 78.0, 128.0, 112.0
    masonry(k, (kx0, ky0), (kx1, ky0), 0, KH, rng, (0, -1, 0), course=5.6, block=10.5, grad=0.2)
    masonry(k, (kx0, ky1), (kx0, ky0), 0, KH, rng, (-1, 0, 0), course=11.2, block=16.0, base=0.95)
    masonry(k, (kx1, ky0), (kx1, ky1), 0, KH, rng, (1, 0, 0), course=11.2, block=16.0, base=0.85)
    for s in (-1, 1):          # clasping corner buttresses
        xb = kx0 if s < 0 else kx1
        masonry(k, (xb - 3.5, ky0 - 1.6), (xb + 3.5, ky0 - 1.6), 0, KH + 2, rng, (0, -1, 0), course=5.6, block=3.6, m='stone_pale', vary=0.1, base=0.93)
        k.face([(xb + s * 3.5, ky0 - 1.6, 0), (xb + s * 3.5, ky0 + 6, 0), (xb + s * 3.5, ky0 + 6, KH + 2), (xb + s * 3.5, ky0 - 1.6, KH + 2)], 'stone_pale',
               0.85, out=(s, 0, 0))
        k.face([(xb - s * 3.5, ky0 - 1.6, 0), (xb - s * 3.5, ky0, 0), (xb - s * 3.5, ky0, KH + 2), (xb - s * 3.5, ky0 - 1.6, KH + 2)], 'stone_pale',
               0.8, out=(-s, 0, 0))
    k.box((kx0, ky0 - 0.8, KH - 7.0), (kx1, ky0, KH - 5.0), 'stone_pale', 0.92, skip='nwe')
    k.face([(kx0, ky0, KH), (kx1, ky0, KH), (kx1, ky1, KH), (kx0, ky1, KH)], 'stone_dark', 1.1, out=(0, 0, 1))
    nm = 8
    for i in range(nm):
        x = kx0 + (kx1 - kx0) * (i + 0.5) / nm
        k.box((x - 3.0, ky0, KH), (x + 3.0, ky0 + 3.5, KH + 6.0), 'stone', stone_tone(rng, 0.14), skip='b')
    k.box((kx0, ky0, KH), (kx1, ky0 + 3.5, KH + 2.2), 'stone', 0.95, skip='bwe')
    spire(k, (kx0 + 8, ky0 + 8), (kx1 - 8, ky1 - 8), KH, KH + 34, 'roof_slate', rng, bands=9)
    k.cyl((0, (ky0 + ky1) / 2), 0.5, KH + 33, KH + 38, 'iron', 1.0, seg=5, cap='')
    k.ball((0, (ky0 + ky1) / 2, KH + 36), 2.2, 'gold', 1.0, 1.3)
    for (x, z, lit) in ((-22, 78, True), (0, 82, False), (22, 78, True), (-12, 96, False), (12, 96, True)):
        k.face([(x - 3.9, ky0 - 0.25, z - 1), (x + 3.9, ky0 - 0.25, z - 1), (x + 3.9, ky0 - 0.25, z + 9.4), (x, ky0 - 0.25, z + 13.8), (x - 3.9, ky0 - 0.25, z + 9.4)],
               'stone_pale', 0.95, out=(0, -1, 0))
        k.face([(x - 3, ky0 - 0.4, z), (x + 3, ky0 - 0.4, z), (x + 3, ky0 - 0.4, z + 9), (x, ky0 - 0.4, z + 12.5), (x - 3, ky0 - 0.4, z + 9)],
               'window_lit' if lit else 'window_glass', 1.0, out=(0, -1, 0))
        k.face([(x - 0.25, ky0 - 0.5, z), (x + 0.25, ky0 - 0.5, z), (x + 0.25, ky0 - 0.5, z + 12), (x - 0.25, ky0 - 0.5, z + 12)], 'stone_pale', 0.9, out=(0, -1, 0))
    # two great round towers with slate caps, and banners
    for s in (-1, 1):
        cx, cyy, R, TH = s * 96.0, 80.0, 19.0, 92.0
        k.drum((cx, cyy), R, 0, TH, 'stone', rng, seg=16, rows=13, grad=0.16)
        k.drum((cx, cyy), R + 0.9, TH - 9, TH - 7.5, 'stone_pale', rng, seg=16, rows=1, vary=0.08, base=0.93)
        k.lathe((cx, cyy), [(R, TH), (R + 2.5, TH + 4)], 'stone_pale', 0.9, seg=16, smooth=True)
        cone_roof(k, (cx, cyy), R + 3.2, TH + 4, TH + 44, 'roof_slate', rng, seg=16, courses=9, th=0.6)
        k.cyl((cx, cyy), 0.45, TH + 43, TH + 56, 'wood_dark', 1.0, seg=5, cap='t')
        for i in range(3):       # a pennant, rippling
            xa, xb = cx + 0.4 + 4.2 * i, cx + 0.4 + 4.2 * (i + 1)
            ha, hb = 3.5 * (1 - i / 3), 3.5 * (1 - (i + 1) / 3)
            wa, wb = 0.8 * math.sin(i * 1.7), 0.8 * math.sin((i + 1) * 1.7)
            k.face([(xa, cyy + wa, TH + 52 - ha), (xb, cyy + wb, TH + 52 - hb - 0.6), (xb, cyy + wb, TH + 52 + hb - 0.6), (xa, cyy + wa, TH + 52 + ha)],
                   'cloth_red', 0.9 + 0.12 * (i % 2), out=(0, -1, 0))
        k.face([(cx - 3.4, cyy - R - 0.25, 65), (cx + 3.4, cyy - R - 0.25, 65), (cx + 3.4, cyy - R - 0.25, 75.4), (cx, cyy - R - 0.25, 79.2),
                (cx - 3.4, cyy - R - 0.25, 75.4)], 'stone_pale', 0.95, out=(0, -1, 0))
        k.face([(cx - 2.5, cyy - R - 0.4, 66), (cx + 2.5, cyy - R - 0.4, 66), (cx + 2.5, cyy - R - 0.4, 75), (cx, cyy - R - 0.4, 78),
                (cx - 2.5, cyy - R - 0.4, 75)], 'window_lit', 1.0, out=(0, -1, 0))
    # two slimmer turrets behind
    for s in (-1, 1):
        cx, cyy = s * 150.0, 96.0
        k.drum((cx, cyy), 12, 0, 80, 'stone', rng, seg=12, rows=10, base=0.95, grad=0.14)
        k.lathe((cx, cyy), [(12, 78), (13.6, 80)], 'stone_pale', 0.9, seg=12)
        cone_roof(k, (cx, cyy), 14.5, 80, 110, 'roof_slate', rng, seg=12, courses=7, base=0.95, th=0.5)
    return k.finish(ao=0.5, ao_dist=14.0, dirt=6.0)
