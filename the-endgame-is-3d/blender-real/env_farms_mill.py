# The Endgame is 3D, real look, Level 3 (the Farms): the windmill on the skyline north of the map (scenery, never a
# prop) and its sails. The sails are their own object with the origin on the hub, Blender (0, -7.6, 25): the level
# turns them about the windshaft (Blender Y, three's Z), clockwise as the camera sees them.

import math
import random
from mathutils import Vector, Matrix

from env_util import TAU, lerp, clamp, fbm
from env_farms_kit import K, X, Y, Z, mul3, mix3, rz, cone_thatch, ligger_ring, door_leaf, opening, finish_solid
from env_farms_build import THATCH

HUB = Vector((0.0, -7.6, 25.0))


def windmill(M, name):
    """A tower mill: a tapering round tower of rubble under lime render (the stone showing at the foot and where the
    render has come away), an oak door up two steps, small windows up the stair, a thatched cap with the windshaft
    through its face. Tower r 7.2 at the ground, 33.5 to the top of the cap, door south (-Y)."""
    rnd = random.Random(55)
    k = K(M)
    segs = 20
    ph = TAU / segs / 2
    # ---- the foot: a course of big stones
    n = 16
    for i in range(n):
        a = (i + 0.5) / n * TAU
        if abs(((a + math.pi / 2 + math.pi) % TAU) - math.pi) < 0.2:
            continue
        r = 7.25
        hh = rnd.uniform(0.75, 1.0)
        tn = rnd.uniform(0.78, 1.0)
        k.box((math.cos(a) * r, math.sin(a) * r, hh), (TAU * r / n / 2 - 0.05, 0.55, hh), 'stone_dark' if rnd.random() < 0.25 else 'stone', {'+z': tn, '*': tn * 0.9},
              M=rz(a + math.pi / 2), skip='-z', jit=0.14, rnd=rnd, taper=(0.94, 0.85))
    # ---- the tower
    prof = [(7.05, 0.0), (6.85, 2.0), (6.2, 8.0), (5.55, 14.5), (5.05, 20.0), (4.85, 24.0)]

    def tr(z):
        for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
            if z0 <= z <= z1:
                return lerp(r0, r1, (z - z0) / (z1 - z0))
        return prof[-1][0]

    def wt(i, j):
        return mul3([(0.72, 0.7, 0.64), (0.88, 0.87, 0.83), (0.97, 0.96, 0.93), (1.0, 0.99, 0.96), (0.98, 0.97, 0.95), (0.9, 0.89, 0.87)][i], 0.94 + 0.06 * ((j * 3 + i) % 2))
    k.lathe(prof, segs, 'plaster', wt, smooth=True, phase=ph, rfn=lambda i, j, a: 1 + 0.02 * fbm(Vector((math.cos(a) * 2, math.sin(a) * 2, i * 0.8)), 2, 9))
    # where the render has come away
    for (deg, z, w, h) in ((-62, 4.4, 2.0, 2.4), (-118, 10.5, 1.6, 2.0), (-80, 17.5, 1.3, 1.7), (-20, 9.0, 1.7, 1.5), (-150, 3.2, 1.6, 1.6), (40, 13.0, 1.8, 2.2)):
        a = math.radians(deg)
        nrm = Vector((math.cos(a), math.sin(a), 0))
        t = Vector((-nrm.y, nrm.x, 0))
        ring = []
        for q in range(8):
            b = q / 8 * TAU
            rr = rnd.uniform(0.72, 1.05)
            off = t * math.cos(b) * w * rr
            zz = z + math.sin(b) * h * rr
            R = tr(clamp(zz, 0, 24))
            ring.append(nrm * (R + 0.05 - (off.length ** 2) / (2 * R)) + off + Z * zz)
        c = k.bm.verts.new(nrm * (tr(z) + 0.09) + Z * z)
        vs = [k.bm.verts.new(p) for p in ring]
        for q in range(8):
            k.face([c, vs[q], vs[(q + 1) % 8]], 'stone', [rnd.uniform(0.75, 0.95)] * 3, want=nrm)
    # ---- the door, up two steps
    k.box((0, -7.75, 0.22), (2.6, 0.95, 0.22), 'stone', {'+z': 0.92, '*': 0.76}, skip='-z', jit=0.07, rnd=rnd)
    k.box((0, -7.45, 0.62), (2.2, 0.6, 0.22), 'stone', {'+z': 0.95, '*': 0.78}, skip='-z', jit=0.06, rnd=rnd)
    y0 = -6.98
    k.face([(-1.6, y0, 0.8), (1.6, y0, 0.8), (1.6, y0 + 0.5, 6.6), (-1.6, y0 + 0.5, 6.6)], 'hole', [0.9, 0.9, 0.5, 0.5], want=(0, -1, 0.1))
    for sx in (-1, 1):
        k.beam((sx * 1.95, y0 - 0.12, 0.8), (sx * 1.95, y0 + 0.4, 6.7), 0.5, 0.5, 'wood_dark', rnd.uniform(0.8, 0.9), up=(1, 0, 0))
    k.box((0, y0 + 0.3, 7.05), (2.55, 0.5, 0.42), 'wood_dark', 0.9)
    door_leaf(k, rnd, (-1.6, y0 - 0.25), 3.15, 5.6, math.radians(12), 1, 0.85, boards=4, th=0.22)
    # ---- windows up the stair
    for (deg, z, w, h) in ((-90, 14.2, 1.7, 2.3), (-52, 9.4, 1.4, 1.9), (-128, 19.2, 1.3, 1.7)):
        a = math.radians(deg)
        wn = Vector((math.cos(a), math.sin(a), 0))
        opening(k, wn * (tr(z) + 0.02) + Z * z, Z.cross(wn), (Z - wn * 0.105).normalized(), w, h, 0.3, ft=0.28)
    # ---- the cap
    k.lathe([(5.2, 23.2), (5.5, 23.7), (5.2, 24.2)], segs, 'wood_dark', 0.8, smooth=False, phase=ph)       # the curb the cap turns on
    t1 = cone_thatch(k, rnd, 6.6, 23.2, 3.4, 28.5, 20, 1.0, THATCH, 0.2, ragged=0.35, lip=1.0, seed=6)
    t2 = cone_thatch(k, rnd, 4.2, 27.8, 0.45, 33.0, 14, 0.85, THATCH, 0.5, ragged=0.25, lip=0.8, seed=7)
    for (tier, z, sg, sp) in ((t1, 25.5, 20, 10), (t2, 30.2, 14, 6)):
        r, o = tier(z)
        ligger_ring(k, rnd, r + 0.08, z, o, segs=sg, spars=sp, slope=(0.8, 0))
    k.lathe([(0.42, 32.6), (0.3, 33.1), (0.5, 33.3), (0, 33.5)], 6, 'wood_dark', 0.85)
    # the windshaft and the beam it rests on
    k.tube([(0, -3.6, 25.0), (0, -7.45, 25.0)], [0.75, 0.6], 8, 'wood_dark', lambda i: 0.75 + 0.1 * i, cap0=False, cap1=True, smooth=True)
    k.box((0, -5.9, 24.0), (2.2, 0.5, 0.42), 'wood_dark', 0.8)
    for sx in (-1, 1):
        k.beam((sx * 1.8, -5.9, 24.2), (sx * 0.9, -6.0, 26.6), 0.4, 0.4, 'wood_dark', 0.78)
    return finish_solid(k.finish(name), 33.5, 55, ao=0.6, ao_dist=5.0, green=0.4, damp=3.0)


def windmill_sails(M, name):
    """Four common sails on their stocks, 36 across, modelled round the hub in the XZ plane, facing -Y: a lattice of
    laths behind each stock's trailing side with sailcloth spread over it (two full, two reefed half-way)."""
    rnd = random.Random(56)
    k = K(M)
    for q in range(4):
        a = q * TAU / 4 + 0.35
        u = Vector((math.cos(a), 0, math.sin(a)))
        v = Vector((-math.sin(a), 0, math.cos(a)))
        # the stock
        M3 = Matrix((u, Y, v)).transposed()
        tn = rnd.uniform(0.8, 0.92)
        k.box(u * 9.6, (9.4, 0.22, 0.3), 'wood_dark', {'*': tn, '-y': min(1.0, tn * 1.1)}, M=M3, taper=(1.0, 0.7))
        # the lattice
        u0, u1 = 4.4, 18.4

        def wd(s):
            return lerp(3.3, 4.5, s)
        for frac in (0.5, 1.0):
            k.rod(u * u0 + v * (0.3 + wd(0) * frac) + Y * 0.1, u * u1 + v * (0.3 + wd(1) * frac) + Y * 0.1, 0.1, sides=3, role='wood', tint=0.85, cap0=True, smooth=False)
        nb = 9
        for i in range(nb + 1):
            s = i / nb
            p = u * lerp(u0, u1, s) + Y * 0.16
            k.rod(p + v * 0.2, p + v * (0.36 + wd(s)), 0.075, sides=3, role='wood', tint=rnd.uniform(0.75, 0.9), cap0=False, smooth=False)
        # the cloth: laced to the stock, bellied a little, rolled back toward the stock on the reefed sails
        reach = 1.0 if q % 2 == 0 else 0.55
        rows = []
        nr = 7
        for i in range(nr + 1):
            s = i / nr
            row = []
            for j in range(3):
                f = j / 2 * reach
                belly = 0.28 * math.sin(f / reach * math.pi) * (0.6 + 0.4 * math.sin(s * math.pi))
                flap = rnd.uniform(-0.06, 0.06) if j == 2 else 0.0
                row.append(u * (lerp(u0 + 0.2, u1 - 0.2, s)) + v * (0.36 + wd(s) * f + flap) + Y * (-0.05 - belly))
            rows.append(row)
        tn = rnd.uniform(0.86, 1.0)
        for sgn in (-1, 1):
            R2 = [[p + Y * (0.035 * sgn) for p in row] for row in rows]
            k.grid(R2, 'cloth_trim', lambda i, j: mul3((1.0, 0.98, 0.94), tn * (0.9 + 0.1 * (i % 2)) * (1.0 if sgn < 0 else 0.8) * (0.86 if j == 0 else 1.0)),
                   smooth=True, want=(0, sgn, 0))
        if reach < 1.0:
            # the furled part: a roll of cloth along the reef line
            pts = [rows[i][2] + Y * 0.02 for i in range(nr + 1)]
            k.tube(pts, [0.2] * len(pts), 5, 'cloth_trim', lambda i: 0.78 + 0.1 * (i % 2), cap0=True, cap1=True, smooth=True)
    # the hub: the poll end of the windshaft with the stocks through it, an iron band and a cap
    k.tube([(0, 0.3, 0), (0, -0.3, 0), (0, -0.62, 0)], [1.0, 0.95, 0.7], 8, 'wood_dark', lambda i: (0.72, 0.85, 0.9)[i], cap0=False, cap1=True, smooth=True)
    k.tube([(0, -0.1, 0), (0, -0.3, 0)], [1.03, 1.03], 8, 'metal_dark', 0.85, cap0=False, cap1=False, smooth=True)
    return k.finish(name)


def sails(M, name):
    ob = windmill_sails(M, name)
    finish_solid(ob, 36.0, 56, ao=0.4, ao_dist=1.5, floor=None, green=0.0, damp=None)
    ob.location = HUB
    return ob
