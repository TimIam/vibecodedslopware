# The Endgame is 3D, real look, Level 7: the round towers, the keep tower's base (plinth, the drum in sixteen wedges,
# what is left of them), and towers lying where they fell. See env_castle.py for the object list.

import math
import random
from mathutils import Vector, Matrix

from env_castle_kit import K, Wall, stone, split, plane, side, drum, lump, moss, flame, weather, plain_ashlar, stone_col, grit_bed, heap
from env_castle_kit import lerp, clamp, smoothstep, mul, mulc, mix, lin, rotz, vnoise, seed_of, pol, wpol, radial, wrap
from env_castle_kit import TAU, SOUTH, MORTAR, CORE, INK, WHITE, ROOM_DARK, ROOM_LIT, ROOM_FLOOR, PLANK
from env_castle_blocks import loop, lancet, damage, emit_merlons, PARAPET, MERLON, OVER, HALF, ROWS, INSET, room_feature

TOWER_R = 14.5       # 30 px towers (2D draws radius w/2 - 1)
TOWER_H = 34.0       # walk of a 30 px tower; merlon tops 37.2 (rules: 37)
TOWER40_R = 19.5
TOWER40_H = 39.0     # merlon tops 42.2 (rules: 42)
PLINTH_H = 22.0      # level with the keep roof
DRUM_R = 19.0
DRUM_H = 12.0        # drum top = 34 = where the keep tower stands
DONJON_R = 14.0
DONJON_H = 24.0      # its own body; lit loops 8 above its foot = 42 over the ground (rules: 42)
BASE_TOP = PLINTH_H + DRUM_H
ARC = 2.05           # the half-angle, about south, of the side the game camera can see: full masonry there


def ring_face(k, R, a0, a1, z0, z1, col, out=1, n=None, mat='stone', flat=False):
    """A piece of a cylinder wall between two angles (out: 1 facing outwards, -1 inwards)."""
    cols = col if isinstance(col, list) else [col, col, col, col]
    o = pol(1, (a0 + a1) / 2) * out
    k.face([pol(R, a0, z0), pol(R, a1, z0), pol(R, a1, z1), pol(R, a0, z1)], mat, cols, o,
           normals=None if flat else (lambda p: radial(p) * out))


def emit_shaft(k, R, H, rng, drng, N=24, stage=0, loops=(), bite=False, batter=0.8, zfoot=0.0, base=1.0, body=True, seed=0.0, band=None,
               lights=None, back=True):
    """A round tower's wall from the ground to H: bonded ashlar on the side the camera sees, plain coursed stone round
    the back, a battered foot, arrow loops (angle, z, lit), damage by stage. Returns the Wall."""
    rows = int(round(H / 2.3))
    rh = H / rows
    bat = (lambda z: batter * max(0.0, 1.0 - (z - zfoot) / 4.2)) if batter else None
    a0 = SOUTH - ARC
    P = drum(R, a0, 1.0, bat)
    W = 2 * ARC * R
    seg = TAU * R / N
    w = Wall(P, W, H, rows, rng, lens=(seg * 0.8, seg * 1.2), nfn=radial, base=base, cut_bottom=True, depth=(0.08, 0.2), z0=zfoot)
    sh = weather(H, z0=zfoot, seed=seed + R, lo=0.7, foot=6.0)
    for a, zc, lit in loops:
        s = (a - a0) * R
        r0 = max(0, int((zc - zfoot - 2.4) / rh))
        r1 = min(rows, r0 + max(2, int(round(4.8 / rh))))
        w.clear(s - 1.15, s + 1.15, r0, r1)
        loop(k, P, s, zfoot + r0 * rh, zfoot + r1 * rh, rng, w=0.62, jamb=0.82, zs=[zfoot + r * rh for r in range(r0, r1 + 1)], lit=lit, shade=sh,
             cross=None if lit else zfoot + (r0 + r1) / 2 * rh + 0.5)
        if lit and lights is not None:
            lights.append((math.cos(a) * (R + 0.2), -math.sin(a) * (R + 0.2), zfoot + (r0 + r1) / 2 * rh, 0))
    BA = SOUTH - 0.62       # the bite: low on the left as the camera sees it
    # (drng is the same for every stage of a tower: stage 2 is stage 1 and more)
    gone = [(drng.uniform(ARC - 1.5, ARC + 1.5) * R, zfoot + drng.uniform(H * 0.25, H * 0.95)) for _ in range(9)]
    crk = [(int(rows * drng.uniform(0.75, 0.97)), int(rows * drng.uniform(0.3, 0.5)), drng.random()) for _ in range(5)]
    drng = random.Random(drng.random())
    if stage >= 1:
        gone = gone[:(0, 4, 9)[stage]]
        w.knock(lambda s, z, c: any(abs(s - gx) < (c.s1 - c.s0) / 2 and abs(z - gz) < rh * 0.5 for gx, gz in gone), 0.4)
        for da, (top, ln, sd) in list(zip((-0.35, 0.3, 0.75, -0.95, 1.2), crk))[:3 if stage == 1 else 5]:
            w.crack((ARC + da) * R, top, max(0, top - ln), random.Random(sd), wob=1.6)
    if bite:
        sb = (BA - a0) * R
        tx, tz = sb + 2.0, zfoot + 6.0

        def col_of(s, z):
            return mix(ROOM_LIT, ROOM_DARK, clamp(math.hypot(s - tx, z - tz) / 6.5))
        for ri, row in enumerate(w.rows):
            za, zb = w.zr(ri)
            for c in row:
                s, z = (c.s0 + c.s1) / 2, (za + zb) / 2
                if abs(s - sb) < 0.36 * R + (1.2 if ri % 2 else 0.0) - (z - zfoot) * 0.12 and z - zfoot < 9.5:
                    c.gone, c.gcol, c.gmat = 1.3, col_of(s, z), 'interior'
        o = P(sb, 1, 1) - P(sb, 1, 0)
        for s_ in range(3):      # the stair that wound up inside
            a, b = sb - 3.2 + s_ * 1.9, sb - 1.3 + s_ * 1.9
            zt = zfoot + 1.3 + s_ * 1.5
            k.face([P(a, zfoot + 0.1, -1.0), P(b, zfoot + 0.1, -1.0), P(b, zt, -1.0), P(a, zt, -1.0)], 'interior', lin('#5a5148'), o)
            k.face([P(a, zt, -1.0), P(b, zt, -1.0), P(b, zt, -1.28), P(a, zt, -1.28)], 'interior', lin('#6e6458'), (0, 0, 1))
        k.face([P(tx - 0.35, tz - 0.6, -1.1), P(tx + 0.35, tz - 0.6, -1.1), P(tx + 0.14, tz + 0.6, -1.1), P(tx - 0.14, tz + 0.6, -1.1)], 'torch_glow', WHITE, o)
        if lights is not None:
            pp = P(tx, tz, -0.6)
            lights.append((pp.x, -pp.y, pp.z, 1))
        for s_ in range(6):
            a = BA + drng.uniform(-0.45, 0.45)
            sz = drng.uniform(1.3, 2.3)
            lump(k, pol(R + drng.uniform(0.2, 2.2), a, zfoot + 0.4), (sz * 1.2, sz, sz * 0.7), drng, base=0.96)
    w.emit(k, sh)
    # round the back: plain courses (never seen by the game camera)
    if back:
        nb = max(3, int(round(N * (TAU - 2 * ARC) / TAU)))
        b0 = SOUTH + ARC
        for r in range(rows):
            za, zb = zfoot + r * rh, zfoot + (r + 1) * rh
            for i in range(nb):
                t0, t1 = b0 + (TAU - 2 * ARC) * i / nb, b0 + (TAU - 2 * ARC) * (i + 1) / nb
                c = mul(stone_col(rng, base), 0.9 * lerp(0.72, 1.0, smoothstep(0, 6, za - zfoot)))
                ba, bb = (bat(za) if bat else 0.0), (bat(zb) if bat else 0.0)
                k.face([pol(R + ba + 0.1, t0, za), pol(R + ba + 0.1, t1, za), pol(R + bb + 0.1, t1, zb), pol(R + bb + 0.1, t0, zb)], 'stone',
                       [mul(c, 0.8), mul(c, 0.8), c, c], pol(1, (t0 + t1) / 2), normals=radial)
    if band is not None:
        # a string course: a proud band right round
        for i in range(N):
            t0, t1 = i / N * TAU, (i + 1) / N * TAU
            c = stone_col(rng, 0.98)
            o = pol(1, (t0 + t1) / 2)
            k.face([pol(R + 0.1, t0, band - 0.45), pol(R + 0.1, t1, band - 0.45), pol(R + 0.42, t1, band - 0.2), pol(R + 0.42, t0, band - 0.2)], 'stone', mul(c, 0.7), o - Vector((0, 0, 1)))
            ring_face(k, R + 0.42, t0, t1, band - 0.2, band + 0.2, c)
            k.face([pol(R + 0.42, t0, band + 0.2), pol(R + 0.42, t1, band + 0.2), pol(R + 0.1, t1, band + 0.42), pol(R + 0.1, t0, band + 0.42)], 'stone', c, o + Vector((0, 0, 1)))
    if body:
        for i in range(N):
            t0, t1 = i / N * TAU, (i + 1) / N * TAU
            ring_face(k, R - INSET, t0, t1, zfoot, zfoot + H - 0.03, mul(CORE, 0.8))
    return w


def ring_corbels(k, R, zt, rng, N, over=0.6, drop=1.9, skip=()):
    """A ring of corbels carrying a band that stands `over` out from a round wall, its top at zt."""
    for i in range(N):
        t0, t1 = i / N * TAU, (i + 1) / N * TAU
        tm = (t0 + t1) / 2
        o = pol(1, tm)
        c = stone_col(rng, 1.0)
        if i not in skip:
            ta, tb = lerp(t0, t1, 0.22), lerp(t0, t1, 0.78)
            k.face([pol(R + 0.12, ta, zt - drop), pol(R + 0.12, tb, zt - drop), pol(R + over, tb, zt - 0.7), pol(R + over, ta, zt - 0.7)], 'stone',
                   [mul(c, 0.68), mul(c, 0.68), mul(c, 0.86), mul(c, 0.86)], o - Vector((0, 0, 0.5)))
            for tt, sg in ((ta, -1), (tb, 1)):
                k.face([pol(R + 0.12, tt, zt - drop), pol(R + over, tt, zt - 0.7), pol(R + 0.12, tt, zt - 0.7)], 'stone', mul(c, 0.6),
                       Vector((-math.sin(tt), math.cos(tt), 0)) * sg)
        k.face([pol(R + 0.05, t0, zt - 0.7), pol(R + 0.05, t1, zt - 0.7), pol(R + over, t1, zt - 0.7), pol(R + over, t0, zt - 0.7)], 'stone', mul(c, 0.48), (0, 0, -1))
        ring_face(k, R + over, t0, t1, zt - 0.7, zt + 0.02, mul(c, 0.94))


def emit_flat_top(k, R, H, rng, N, stage=0):
    """A flat tower top: the parapet on its corbels, merlons on every other bay with saddle copings, a flagged walk and
    a trapdoor."""
    Ro, Ri = R + 0.6, R - 1.1
    gone = (N // 2 + 2, N - 2) if stage >= 2 else ()
    ring_corbels(k, R, H, rng, N, over=0.6, skip=((N * 3 // 4 + 1,) if stage >= 2 else ()))
    sh = lambda s, z: mul(WHITE, 0.9 + 0.1 * vnoise(s * 0.5, z, R))
    P = drum(Ro, 0.0)
    Wall(P, TAU * Ro, PARAPET, 1, rng, z0=H, lens=(TAU * Ro / N, TAU * Ro / N), nfn=radial, depth=(0.03, 0.08), bevel=0.1, cut_top=True,
         cut_bottom=True).emit(k, sh)
    zt = H + PARAPET
    for i in range(N):
        t0, t1 = i / N * TAU, (i + 1) / N * TAU
        tm = (t0 + t1) / 2
        o = pol(1, tm)
        c = stone_col(rng, 0.98)
        ring_face(k, Ri, t0, t1, H, zt + 0.12, [mul(c, 0.72), mul(c, 0.72), mul(c, 0.9), mul(c, 0.9)], out=-1)
        merl = i % 2 == 0 and i not in gone
        if not merl:
            k.face([pol(Ro + 0.05, t0, zt), pol(Ro + 0.05, t1, zt), pol(Ri - 0.04, t1, zt + 0.13), pol(Ri - 0.04, t0, zt + 0.13)], 'stone', c, (0, 0, 1))
            if i % 2 == 0:       # struck off: a stump
                lump(k, pol((Ro + Ri) / 2, tm, zt + 0.3), (2.2, 1.5, 0.9), rng, col=mul(CORE, 1.15), yaw=tm + math.pi / 2)
            continue
        b0, b1 = t0 + 0.06 * TAU / N, t1 - 0.06 * TAU / N
        ze = zt + MERLON - 0.3
        cm = stone_col(rng, 1.0)
        Pm = drum(Ro, b0)
        Wall(Pm, (b1 - b0) * Ro, MERLON - 0.3, 2, rng, z0=zt, lens=(9, 9), nfn=radial, depth=(0.03, 0.08), bevel=0.1, cut_bottom=True).emit(k, sh)
        ring_face(k, Ri, b0, b1, zt, ze, [mul(cm, 0.8), mul(cm, 0.8), mul(cm, 0.92), mul(cm, 0.92)], out=-1)
        for bb, sg in ((b0, -1), (b1, 1)):
            k.face([pol(Ri, bb, zt), pol(Ro, bb, zt), pol(Ro, bb, ze), pol(Ri, bb, ze)], 'stone', [mul(cm, 0.78), mul(cm, 0.78), mul(cm, 0.9), mul(cm, 0.9)],
                   Vector((-math.sin(bb), math.cos(bb), 0)) * sg)
        rm = (Ro + Ri) / 2
        c2 = stone_col(rng, 1.0)
        e = 0.012
        k.face([pol(Ro + 0.09, b0 - e, ze), pol(Ro + 0.09, b1 + e, ze), pol(rm, b1 + e, zt + MERLON), pol(rm, b0 - e, zt + MERLON)], 'stone', c2, o + Vector((0, 0, 1)))
        k.face([pol(Ri - 0.09, b0 - e, ze), pol(Ri - 0.09, b1 + e, ze), pol(rm, b1 + e, zt + MERLON), pol(rm, b0 - e, zt + MERLON)], 'stone', mul(c2, 0.95), -o + Vector((0, 0, 1)))
        for bb, sg in ((b0 - e, -1), (b1 + e, 1)):
            k.face([pol(Ro + 0.09, bb, ze), pol(Ri - 0.09, bb, ze), pol(rm, bb, zt + MERLON)], 'stone', mul(c2, 0.85), Vector((-math.sin(bb), math.cos(bb), 0)) * sg)
    # the walk: grout, two rings of flags and a middle stone
    k.face([pol(Ri, i / N * TAU, H - 0.03) for i in range(N)], 'stone', mul(CORE, 0.75), (0, 0, 1))
    hole = stage >= 2
    hc = Vector((-1.5, -3.0, 0))
    rings = [(Ri - 0.02, Ri * 0.58, N // 2), (Ri * 0.58, Ri * 0.2, max(4, N // 4)), ]
    for ra, rb, n in rings:
        off = rng.uniform(0, 1)
        for i in range(n):
            t0, t1 = (i + off) / n * TAU, (i + 1 + off) / n * TAU
            g = 0.06
            pts = [pol(ra - g, t0 + g / ra, H), pol(ra - g, t1 - g / ra, H), pol(rb + g, t1 - g / rb, H), pol(rb + g, t0 + g / rb, H)]
            ctr = sum(pts, Vector()) / 4
            if hole and (ctr - hc - Vector((0, 0, H))).length < 4.4:
                continue
            c = mul(stone_col(rng, 0.97), 0.9 + 0.1 * vnoise(ctr.x * 0.4, ctr.y * 0.4, 3.0))
            # (a wide flag is bent in the middle so it follows the ring)
            tm = (t0 + t1) / 2
            k.face([pts[0], pol(ra - g, tm, H), pts[1], pts[2], pol(rb + g, tm, H), pts[3]], 'stone', c, (0, 0, 1))
    k.face([pol(Ri * 0.2 - 0.06, i / 8 * TAU, H) for i in range(8)], 'stone', stone_col(rng, 0.95), (0, 0, 1))
    if hole:
        pts = []
        hr = random.Random(5)
        for i in range(9):
            a = i / 9 * TAU
            pts.append(Vector((hc.x + math.cos(a) * 4.4 * hr.uniform(0.8, 1.1), hc.y + math.sin(a) * 3.2 * hr.uniform(0.8, 1.1), H - 0.02)))
        k.face(pts, 'interior', ROOM_DARK, (0, 0, 1))
        k.bar((-6.5, -4.6, H + 0.1), (1.6, -1.6, H + 0.9), 0.75, 'wood', mul(WHITE, 0.72))
        k.bar((-4.0, -1.0, H + 0.2), (3.0, -4.4, H + 0.6), 0.75, 'wood', mul(WHITE, 0.6))
    else:
        y0 = R * 0.3
        k.box((-1.9, y0 - 1.9, H), (1.9, y0 + 1.9, H + 0.3), 'wood', mul(WHITE, 0.62), skip='B', cols={'T': mul(WHITE, 0.82)})
        for x in (-1.2, 1.2):
            k.box((x - 0.22, y0 - 1.95, H + 0.3), (x + 0.22, y0 + 1.95, H + 0.42), 'metal', (0.7, 0.7, 0.72), skip='B')
        k.box((-0.3, y0 - 0.3, H + 0.42), (0.3, y0 + 0.3, H + 0.55), 'metal', (0.8, 0.8, 0.82), skip='B')


def emit_cone(k, R, z0, height, mat, rng, N, eave=1.7, hole=False, bands=8):
    """A witch-hat roof: rows of slates (or tiles), each row lapping the one below, a lead cap and a gilt finial."""
    prof = []
    for i in range(bands + 1):
        t = i / bands
        prof.append(((R + eave) * (1 - t) ** 1.45, z0 - 0.4 + height * t ** 0.9))
    for i in range(N):           # under the eave
        t0, t1 = i / N * TAU, (i + 1) / N * TAU
        k.face([pol(R - 0.3, t0, z0 - 0.4), pol(R - 0.3, t1, z0 - 0.4), pol(R + eave, t1, z0 - 0.4), pol(R + eave, t0, z0 - 0.4)], mat,
               (0.42, 0.42, 0.44), (0, 0, -1))
        k.face([pol(R + eave, t0, z0 - 0.4), pol(R + eave, t1, z0 - 0.4), pol(R + eave + 0.02, t1, z0 - 0.1), pol(R + eave + 0.02, t0, z0 - 0.1)], mat,
               (0.6, 0.6, 0.62), pol(1, (t0 + t1) / 2))
    for b in range(bands):
        (r0, za), (r1, zb) = prof[b], prof[b + 1]
        lap = 0.32 * (1 - b / bands * 0.5)
        r0b = r0 + (lap * 2.2 if b else 0)        # each row laps the one below and stands a slate's thickness proud
        zab = za - (lap if b else -0.3)
        slope = Vector((zb - zab, 0, r0b - r1)).normalized()
        n = N if r0 > 5.5 else N // 2
        off = 0.5 if b % 2 else 0
        last = r1 < 0.05

        def nrm(p, slope=slope):
            rr = radial(p)
            return Vector((rr.x * slope.x, rr.y * slope.x, slope.z))
        for i in range(n):
            t0, t1 = (i + off) / n * TAU, (i + 1 + off) / n * TAU
            tm = (t0 + t1) / 2
            if hole and b in (1, 2, 3) and abs(wrap(tm - (SOUTH - 0.5))) < 0.42 + 0.1 * (b == 2):
                pts = [pol(r0b - 0.5, t0, zab), pol(r0b - 0.5, t1, zab), pol(r1 - 0.5, t1, zb), pol(r1 - 0.5, t0, zb)]
                k.face(pts, 'interior', ROOM_DARK, pol(1, tm))
                if b == 2 and i % 2:
                    k.bar((pts[0] + pts[3]) / 2 + pol(0.3, tm), (pts[1] + pts[2]) / 2 + pol(0.3, tm), 0.5, 'wood', mul(WHITE, 0.7))
                continue
            sun = 0.92 + 0.08 * vnoise(tm * 3.0, b * 1.3, R)
            c = mul(WHITE, rng.uniform(0.8, 1.0) * sun)
            c = (c[0] * rng.uniform(0.96, 1.0), c[1] * rng.uniform(0.97, 1.0), c[2])
            lo = mul(c, 0.86)
            if last:
                k.face([pol(r0b, t0, zab), pol(r0b, t1, zab), Vector((0, 0, zb))], mat, [lo, lo, c], pol(1, tm), normals=nrm)
            else:
                k.face([pol(r0b, t0, zab), pol(r0b, t1, zab), pol(r1, t1, zb), pol(r1, t0, zb)], mat, [lo, lo, c, c], pol(1, tm), normals=nrm)
    # the cap and the finial
    tip = z0 - 0.4 + height
    k.tube((0, 0, tip - 2.2), (0, 0, tip + 0.5), 1.15, 0.28, 'roof_lead', mul(WHITE, 0.9), segs=8)
    for s_ in (1,):
        ctr = Vector((0, 0, tip + 1.2))
        r = 0.85
        ring = [ctr + Vector((math.cos(i / 6 * TAU) * r, math.sin(i / 6 * TAU) * r, 0)) for i in range(6)]
        for i in range(6):
            j = (i + 1) % 6
            o = (ring[i] + ring[j]) / 2 - ctr
            k.face([ring[i], ring[j], ctr + Vector((0, 0, r))], 'gold', WHITE, o + Vector((0, 0, 0.5)), normals=lambda p, ctr=ctr: (p - ctr))
            k.face([ring[j], ring[i], ctr - Vector((0, 0, r))], 'gold', mul(WHITE, 0.8), o - Vector((0, 0, 0.5)), normals=lambda p, ctr=ctr: (p - ctr))
    k.tube((0, 0, tip + 1.9), (0, 0, tip + 3.0), 0.2, 0.02, 'gold', WHITE, segs=5, cap=False)


def emit_tower(k, R, H, roof, stage, rng, drng, N=24, lit=False, tile=False, cone_h=20.0, lights=None):
    """A round tower: lit = the gate towers (candlelit loops either side of the banner), tile = the keep tower."""
    bite = stage >= 2
    if tile:
        loops = [(SOUTH, 8.0, True), (SOUTH + 0.85, 8.0, True), (SOUTH - 0.85, 8.0, True), (SOUTH + 0.42, 16.5, False), (SOUTH - 0.42, 16.5, False)]
    elif lit:
        loops = [(SOUTH + 0.92, H * 0.6, True), (SOUTH - 0.92, H * 0.6, True), (SOUTH + 1.5, H * 0.34, False)]
    else:
        loops = [(SOUTH, H * 0.45, False), (SOUTH + 0.9, H * 0.66, False), (SOUTH - 0.9, H * 0.66, False)]
    if bite:
        loops = [l for l in loops if not (abs(wrap(l[0] - (SOUTH - 0.62))) < 0.55 and l[1] < 12)]
    emit_shaft(k, R, H, rng, drng, N=N, stage=stage, loops=loops, bite=bite, batter=0.0 if tile else 0.8, seed=3.0 if tile else 0.0,
               band=None if tile else H * 0.62 + 4.2, lights=lights)
    if not tile:
        mr = random.Random(int(R * 10) + (7 if roof == 'flat' else 0))
        for s_ in range(8):
            a = SOUTH + mr.uniform(-1.9, 1.9)
            if bite and abs(a - (SOUTH - 0.62)) < 0.5:
                continue
            moss(k, pol(R + 0.75, a, 0.0), mr.uniform(0.8, 1.3), mr.uniform(0.45, 0.9), mr, squash=(1.0, 1.0))
    if roof == 'flat':
        emit_flat_top(k, R, H, rng, N, stage)
    else:
        ring_corbels(k, R, H - 0.3, rng, N, over=0.5, drop=1.7)
        emit_cone(k, R, H, cone_h, 'roof_tile' if tile else 'roof_slate', rng, N, hole=stage >= 2)


# ------------------------------------------------------------------------------------------------ plinth, drum, heaps

def lead_roof(k, hw, H, rng, bay=4.0):
    n = int(round(hw * 2 / bay))
    bw = hw * 2 / n
    for i in range(n):
        x0, x1 = -hw + i * bw, -hw + (i + 1) * bw
        for j in range(4):
            y0, y1 = -hw + j * hw / 2, -hw + (j + 1) * hw / 2
            c = mul(WHITE, rng.uniform(0.84, 1.0))
            zz = H + 0.02 + 0.04 * (3 - j)
            k.face([(x0, y0, zz), (x1, y0, zz), (x1, y1, zz), (x0, y1, zz)], 'roof_lead',
                   lambda p, c=c: mul(c, 0.93 + 0.07 * vnoise(p.x * 0.5, p.y * 0.5, 7.0)), (0, 0, 1))
        xr = x0 + bw / 2
        c = mul(WHITE, rng.uniform(0.86, 0.98))
        k.face([(xr - 0.25, -hw, H + 0.06), (xr, -hw, H + 0.4), (xr, hw, H + 0.4), (xr - 0.25, hw, H + 0.06)], 'roof_lead', mul(c, 0.9), (-1, 0, 0.6))
        k.face([(xr + 0.25, -hw, H + 0.06), (xr, -hw, H + 0.4), (xr, hw, H + 0.4), (xr + 0.25, hw, H + 0.06)], 'roof_lead', c, (1, 0, 0.6))


def emit_core(k):
    """The heart of the drum (real look only: castle_base_core): a rough round pier of rubble masonry the keep tower
    still stands on when the wedges round it are cut away."""
    H = PLINTH_H
    cr = random.Random(31)
    for i in range(12):
        t0, t1 = i / 12 * TAU, (i + 1) / 12 * TAU
        for j in range(3):
            za, zb = H + j * DRUM_H / 3, H + (j + 1) * DRUM_H / 3 - 0.04
            c = mul(CORE, cr.uniform(0.95, 1.3))
            r0, r1 = 7.4 * cr.uniform(0.94, 1.04), 7.4 * cr.uniform(0.94, 1.04)
            k.face([pol(r0, t0, za), pol(r0, t1, za), pol(r1, t1, zb), pol(r1, t0, zb)], 'stone', [mul(c, 0.7), mul(c, 0.7), c, c], pol(1, (t0 + t1) / 2))


def emit_plinth(k, stage, rng, lit=True, roof=True, lights=None):
    """The square foot of the keep tower, 40 x 40 x 22: big foundation stones, two tall windows to the south, a lead
    roof. Stages crack it and knock stones off its top."""
    drng = random.Random(900 + stage)
    H = PLINTH_H
    e = 20 - INSET
    k.box((-e, -e, 0), (e, e, H - 0.03), 'stone', mul(CORE, 0.8), skip='BT')
    rows = 8
    rh = H / rows
    for sd in 'SEW':
        P = side(sd, 20, 20)
        sh = weather(H, seed=40.0 + ord(sd), lo=0.7, foot=7.0)
        w = Wall(P, 40.0, H, rows, rng, lens=(3.6, 5.6), base=0.97, depth=(0.12, 0.3), bevel=0.18, cut_bottom=True)
        if sd == 'S':
            for sx in (5.0, 35.0):
                w.clear(sx - 1.6, sx + 1.6, 3, 6)
                lancet(k, P, sx, 3 * rh, 6 * rh - 0.4, rng, w=1.8, jamb=0.7, zs=[3 * rh, 4 * rh, 5 * rh, 6 * rh - 0.4], lit=(lit and stage == 0), shade=sh)
                stone(k, P, sx - 1.6, sx + 1.6, 6 * rh - 0.4, 6 * rh, 0.2, stone_col(rng, 1.03), sh, 0.1)
                if lit and stage == 0 and lights is not None:
                    lights.append((sx - 20, 20.2, 4.4 * rh, 0))
        if stage:
            n = (4, 8)[stage - 1] // (1 if sd == 'S' else 3)
            for i in range(n):
                top = int(rows * drng.uniform(0.7, 1.0))
                w.crack(drng.uniform(3, 37), min(rows - 1, top), max(0, top - int(rows * drng.uniform(0.3, 0.55))), drng, gap=0.16, wob=2.0)
            gone = [drng.uniform(4, 36) for _ in range(2 * stage)] if sd == 'S' else [drng.uniform(4, 36) for _ in range(stage)]
            w.knock(lambda s, z, c: z > H - rh and any(abs(s - g) < 3.0 for g in gone) and not (abs(abs(s - 20) - 15) < 2.5), 0.55)
            w.knock(lambda s, z, c: H - 2 * rh < z < H - rh and any(abs(s - g) < 1.4 for g in gone), 0.4)
        w.emit(k, sh)
    c = stone_col(rng, 0.8)
    k.face([(20, 20, 0), (-20, 20, 0), (-20, 20, H), (20, 20, H)], 'stone', [mul(c, 0.7), mul(c, 0.7), c, c], (0, 1, 0))
    if roof:
        lead_roof(k, 20.0, H, rng)
    else:
        k.face([(-20, -20, H), (20, -20, H), (20, 20, H), (-20, 20, H)], 'roof_lead', mul(WHITE, 0.9), (0, 0, 1))


def emit_wedge(k, i, rng, cut_faces=True, z0=PLINTH_H, h=DRUM_H, lights=None):
    """Wedge i of the drum: world angles i/16 .. (i+1)/16 of a turn (0 = east, a quarter turn = south). Its outer
    stones, its piece of the parapet with one merlon, its slice of the walk, and the two faces it shows when its
    neighbours are cut away: the wall in section and a dark room."""
    a0, a1 = i / 16 * TAU, (i + 1) / 16 * TAU
    am = (a0 + a1) / 2
    z1 = z0 + h
    R = DRUM_R
    out = wpol(1, am)
    rows = 6
    rh = h / rows
    # world angle a -> Blender angle -a: the drum runs from -a1 to -a0
    P = drum(R, -a1, 1.0)
    W = (a1 - a0) * R
    sh = weather(h, z0=z0, seed=i * 1.7, lo=0.8, foot=4.0, green=0.0)
    w = Wall(P, W, h, rows, rng, z0=z0, lens=(W * 0.45, W * 0.62), nfn=radial, depth=(0.08, 0.18), cut_bottom=True,
             half=[None if r % 2 == 0 else dict(w=W * 0.5, col=stone_col(random.Random(r * 7 + 3)), d=0.13) for r in range(rows)])
    w.emit(k, sh)
    Ri = R - 1.5
    c = stone_col(rng, 1.0)
    # parapet + a merlon
    Pp = drum(R + 0.02, -a1, 1.0)
    Wall(Pp, W, PARAPET, 1, rng, z0=z1 - 0.02, lens=(W, W), nfn=radial, depth=(0.04, 0.08), bevel=0.1, cut_top=True, cut_bottom=True,
         half=None).emit(k, None)
    k.face([wpol(Ri, a0, z1), wpol(Ri, a1, z1), wpol(Ri, a1, z1 + PARAPET + 0.1), wpol(Ri, a0, z1 + PARAPET + 0.1)], 'stone',
           [mul(c, 0.72), mul(c, 0.72), mul(c, 0.9), mul(c, 0.9)], -out)
    b0, b1 = lerp(a0, a1, 0.24), lerp(a0, a1, 0.76)
    m0, m1 = z1 + PARAPET, z1 + PARAPET + MERLON
    for ta, tb in ((a0, b0), (b1, a1)):
        k.face([wpol(R + 0.1, ta, m0), wpol(R + 0.1, tb, m0), wpol(Ri, tb, m0 + 0.12), wpol(Ri, ta, m0 + 0.12)], 'stone', c, (0, 0, 1))
    cm = stone_col(rng, 1.0)
    ze = m1 - 0.3
    Pm = drum(R + 0.02, -b1, 1.0)
    Wall(Pm, (b1 - b0) * R, MERLON - 0.3, 1, rng, z0=m0, lens=(9, 9), nfn=radial, depth=(0.04, 0.08), bevel=0.1, cut_bottom=True).emit(k, None)
    k.face([wpol(Ri, b0, m0), wpol(Ri, b1, m0), wpol(Ri, b1, ze), wpol(Ri, b0, ze)], 'stone', mul(cm, 0.84), -out)
    rm = (R + Ri) / 2
    k.face([wpol(R + 0.12, b0, ze), wpol(R + 0.12, b1, ze), wpol(rm, b1, m1), wpol(rm, b0, m1)], 'stone', cm, out + Vector((0, 0, 1)))
    k.face([wpol(Ri - 0.08, b0, ze), wpol(Ri - 0.08, b1, ze), wpol(rm, b1, m1), wpol(rm, b0, m1)], 'stone', mul(cm, 0.95), -out + Vector((0, 0, 1)))
    for b, sg in ((b0, -1), (b1, 1)):
        t = wpol(1, b + sg * math.pi / 2)
        k.face([wpol(Ri, b, m0), wpol(R + 0.1, b, m0), wpol(R + 0.1, b, ze), wpol(rm, b, m1), wpol(Ri, b, ze)], 'stone', mul(cm, 0.86), t)
    # the walk
    cf = stone_col(rng, 0.97)
    k.face([wpol(12.6, a0, z1), wpol(12.6, a1, z1), wpol(Ri, a1, z1), wpol(Ri, a0, z1)], 'stone', cf, (0, 0, 1))
    k.face([Vector((0, 0, z1)), wpol(12.4, a0, z1), wpol(12.4, a1, z1)], 'stone', mul(stone_col(rng, 0.9), 0.86), (0, 0, 1))
    if cut_faces:
        for a, sg in ((a0, -1), (a1, 1)):
            t = wpol(1, a + sg * math.pi / 2)       # outward from the wedge
            e = t * 0.02
            lit = (i + (sg > 0)) % 3 == 0
            lx = 7.7
            col = (lambda r_, z_: mix(ROOM_LIT, ROOM_DARK, clamp(math.hypot(r_ - lx, z_ - (z0 + 8.1)) / 6.0))) if lit else (lambda r_, z_: mul(CORE, lerp(0.34, 0.62, clamp(r_ / 16.0)) * lerp(0.8, 1.0, clamp((z_ - z0) / 12.0))))
            rs = [0.0, 5.0, 10.0, R - 3]
            for ra, rb in zip(rs, rs[1:]):
                pts = [(ra, z0), (rb, z0), (rb, z1 - 1.2), (ra, z1 - 1.2)]
                k.face([wpol(r_, a, z_) + e for r_, z_ in pts], 'interior', [col(r_, z_) for r_, z_ in pts], t)
            # the wall in section, the floor of the walk, a floor inside
            for r_ in range(3):
                za, zb = z0 + r_ * h / 3, z0 + (r_ + 1) * h / 3 + (PARAPET if r_ == 2 else 0)
                cs = stone_col(rng, 1.0)
                wd = 3.0 - (0.7 if r_ % 2 else 0.0)
                k.face([wpol(R - wd, a, za) + e, wpol(R, a, za) + e, wpol(R, a, zb) + e, wpol(R - wd, a, zb) + e], 'stone',
                       [mul(cs, 0.8), mul(cs, 0.6), mul(cs, 0.66), mul(cs, 0.86)], t)
            cs = stone_col(rng, 0.95)
            k.face([wpol(1, a, z1 - 1.2) + e, wpol(R - 3, a, z1 - 1.2) + e, wpol(R - 3, a, z1) + e, wpol(1, a, z1) + e], 'stone', mul(cs, 0.85), t)
            e2 = t * 0.12
            k.face([wpol(1, a, z0 + 5.2) + e2, wpol(R - 3, a, z0 + 5.2) + e2, wpol(R - 3, a, z0 + 5.8) + e2, wpol(1, a, z0 + 5.8) + e2], 'wood', mul(WHITE, 0.6), t)
            if lit:
                e3 = t * 0.18
                k.face([wpol(7.2, a, z0 + 7.3) + e3, wpol(8.2, a, z0 + 7.3) + e3, wpol(8.0, a, z0 + 8.9) + e3, wpol(7.4, a, z0 + 8.9) + e3], 'torch_glow', WHITE, t)
                if lights is not None:
                    pp = wpol(lx, a, z0 + 8.1) + t * 0.5
                    lights.append((pp.x, -pp.y, pp.z, 1))
            elif (i + (sg > 0)) % 3 == 1:
                k.face([wpol(5.5, a, z0 + 0.2) + e2, wpol(8.5, a, z0 + 0.2) + e2, wpol(8.5, a, z0 + 2.2) + e2, wpol(5.5, a, z0 + 2.2) + e2], 'interior', lin('#6a4628'), t)


def emit_debris(k, i, rng, z0=PLINTH_H):
    """The mound a cut wedge leaves on the plinth roof."""
    a0, a1 = i / 16 * TAU, (i + 1) / 16 * TAU

    def clampsq(p):
        return Vector((clamp(p.x, -18.6, 18.6), clamp(p.y, -18.6, 18.6), p.z))

    for j in range(6):
        r = lerp(11.5, 22, (j + rng.uniform(0.1, 0.9)) / 6)
        s = rng.uniform(2.0, 3.4)
        p = clampsq(wpol(r, rng.uniform(a0, a1), z0 + s * 0.3))
        lump(k, p, (s * 1.2, s, s * 0.75), rng, base=rng.choice((0.84, 0.92, 0.98)))
    if i % 3 == 0:
        p = clampsq(wpol(15.5, (a0 + a1) / 2, z0 + 1.9))
        ang = -(a0 + a1) / 2 + rng.uniform(-0.5, 0.5)
        d = Vector((math.cos(ang), math.sin(ang), rng.uniform(-0.15, 0.15))) * 3.7
        k.bar(p - d, p + d, 0.85, 'wood', mul(WHITE, 0.72))


def emit_mound(k, rng, R, h, z0, lumps, timbers=3, squash=1.0):
    """A heap of broken stone: a low dome of grit with lumps all over it."""
    rings = [(R, 0.0), (R * 0.72, h * 0.5), (R * 0.4, h * 0.85), (0.0, h)]
    N = 12
    wob = [[rng.uniform(0.86, 1.12) for _ in range(N)] for _ in rings]

    def Pt(ri, i):
        r, z = rings[ri]
        a = i % N / N * TAU
        return Vector((r * wob[ri][i % N] * math.cos(a), r * wob[ri][i % N] * math.sin(a) * squash, z0 + z))

    def nrm(p):
        d = Vector((p.x, p.y / squash, 0))
        return Vector((0, 0, 1)) if d.length < 1e-3 else (d.normalized() * 0.55 + Vector((0, 0, 0.8))).normalized()

    for ri in range(3):
        for i in range(N):
            c = mul(WHITE, rng.uniform(0.74, 0.98))
            if ri == 2:
                k.face([Pt(2, i), Pt(2, i + 1), Pt(3, 0)], 'grit', c, (0, 0, 1), normals=nrm)
            else:
                k.face([Pt(ri, i), Pt(ri, i + 1), Pt(ri + 1, i + 1), Pt(ri + 1, i)], 'grit', c, (0, 0, 1), normals=nrm)
    for j in range(lumps):
        a = rng.uniform(0, TAU)
        t = math.sqrt(rng.uniform(0.02, 1.0))
        r = R * 0.95 * t
        z = z0 + h * (1 - t ** 1.5) * 0.9 + 0.5
        s = lerp(1.3, 0.75, t) * R / 17
        lump(k, (r * math.cos(a), r * math.sin(a) * squash, z), (rng.uniform(2.6, 4.6) * s, rng.uniform(2.2, 3.6) * s, rng.uniform(1.6, 2.8) * s), rng,
             base=rng.choice((0.84, 0.9, 0.96, 1.0)))
    for j in range(timbers):
        a = rng.uniform(0, TAU)
        r = R * rng.uniform(0.2, 0.55)
        yaw = rng.uniform(0, TAU)
        d = Vector((math.cos(yaw), math.sin(yaw), rng.uniform(-0.4, 0.4))) * R * 0.3
        p = Vector((r * math.cos(a), r * math.sin(a) * squash, z0 + h * 0.75))
        k.bar(p - d, p + d, 1.0, 'wood', mul(WHITE, rng.uniform(0.6, 0.85)))


def emit_stump_ring(k, rng, z0=BASE_TOP, R=13.0, h=6.0, N=14):
    """What is left of the keep tower's wall on the drum (old saves): a jagged ring."""
    hs = [h * rng.uniform(0.35, 1.0) for _ in range(N)]
    for i in range(N):
        t0, t1 = i / N * TAU, (i + 1) / N * TAU
        tm = (t0 + t1) / 2
        h0, h1 = hs[i], hs[(i + 1) % N]
        hm = max(h0, h1) * rng.uniform(0.6, 1.0)
        c = stone_col(rng, 1.0)
        zm = z0 + min(h0, hm) * 0.5
        # two courses of stone outside
        k.face([pol(R, t0, z0), pol(R, t1, z0), pol(R, t1, zm), pol(R, t0, zm)], 'stone', [mul(c, 0.75), mul(c, 0.75), c, c], pol(1, tm), normals=radial)
        c2 = stone_col(rng, 1.0)
        k.face([pol(R + 0.05, t0, zm + 0.08), pol(R + 0.05, t1, zm + 0.08), pol(R + 0.05, t1, z0 + hm), pol(R + 0.05, t0, z0 + h0)], 'stone', c2, pol(1, tm), normals=radial)
        k.face([pol(R - 2.2, t0, z0), pol(R - 2.2, t1, z0), pol(R - 2.2, t1, z0 + hm), pol(R - 2.2, t0, z0 + h0)], 'stone', mul(c, 0.6), -pol(1, tm))
        k.face([pol(R - 2.2, t0, z0 + h0), pol(R - 2.2, t1, z0 + hm), pol(R, t1, z0 + hm), pol(R, t0, z0 + h0)], 'stone', mul(CORE, 1.2), (0, 0, 1))
        k.face([pol(R - 2.2, t1, z0 + hm), pol(R, t1, z0 + hm), pol(R, t1, z0 + h1), pol(R - 2.2, t1, z0 + h1)], 'stone', mul(CORE, 1.0),
               Vector((-math.sin(t1), math.cos(t1), 0)) * (1 if hm > h1 else -1))
    k.face([pol(R - 2.2, i / N * TAU, z0 + 0.08) for i in range(N)], 'interior', ROOM_DARK, (0, 0, 1))


# ------------------------------------------------------------------------------------------------ fallen towers

def wall_chunk(k, c, rng, L=6.0, Hh=3.2, T=1.6, yaw=0.0, tilt=0.3, curve=0.5, mat='stone'):
    """A slab of a round tower's wall that came down in one piece: its dressed face up, courses showing, the rubble core
    on its broken edges."""
    c = Vector(c)
    rot = Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(tilt, 3, 'Y') @ Matrix.Rotation(rng.uniform(-0.15, 0.15), 3, 'X')
    nx, ny = 3, 2
    top = {}
    for i in range(nx + 1):
        for j in range(ny + 1):
            u, v = i / nx - 0.5, j / ny - 0.5
            edge = (i in (0, nx)) or (j in (0, ny))
            x = u * L * (rng.uniform(0.86, 1.06) if edge else 1.0)
            y = v * Hh * (rng.uniform(0.84, 1.06) if edge else 1.0)
            z = T / 2 - curve * (v * 2) ** 2 * 0.5
            top[(i, j)] = Vector((x, y, z))
    for i in range(nx):
        for j in range(ny):
            col = stone_col(rng, 0.98)
            ring = [top[(i, j)], top[(i + 1, j)], top[(i + 1, j + 1)], top[(i, j + 1)]]
            ctr = sum(ring, Vector()) / 4
            ins = [p.lerp(ctr, 0.07) + Vector((0, 0, 0.06)) for p in ring]
            k.face([c + rot @ p for p in ins], mat, col, rot @ Vector((0, 0, 1)))
            for a in range(4):
                b = (a + 1) % 4
                k.face([c + rot @ ring[a], c + rot @ ring[b], c + rot @ ins[b], c + rot @ ins[a]], mat, mul(col, 0.55), rot @ Vector((0, 0, 1)))
    # broken edges
    for (i0, j0, i1, j1) in [(i, 0, i + 1, 0) for i in range(nx)] + [(i + 1, ny, i, ny) for i in range(nx)] + \
            [(0, j + 1, 0, j) for j in range(ny)] + [(nx, j, nx, j + 1) for j in range(ny)]:
        a, b = top[(i0, j0)], top[(i1, j1)]
        dn = Vector((0, 0, -T))
        col = mul(CORE, rng.uniform(0.85, 1.15))
        o = ((a + b) / 2)
        o = Vector((o.x, o.y, 0))
        k.face([c + rot @ a, c + rot @ b, c + rot @ (b + dn), c + rot @ (a + dn)], mat, [col, col, mul(col, 0.7), mul(col, 0.7)], rot @ o)


def emit_fallen(k, rng, length, roof, r0=8.0):
    """A tower lying where it fell: along +X from r0 to length, 16 wide, never more than about 4 high. Slabs of its
    wall lie course on course like fallen dominoes on a bed of rubble; its battlements or its roof are strewn beyond."""
    L = length - r0
    N = 9
    for i in range(N):           # the bed
        t0, t1 = i / N, (i + 1) / N
        x0, x1 = r0 - 2 + (L + 4) * t0, r0 - 2 + (L + 4) * t1
        w0, w1 = lerp(8.2, 6.2, t0) * rng.uniform(0.92, 1.08), lerp(8.2, 6.2, t1) * rng.uniform(0.92, 1.08)
        if i == 0:
            w0 *= 0.6
        if i == N - 1:
            w1 *= 0.55
        c = mul(WHITE, rng.uniform(0.74, 0.98))
        for sg in (-1, 1):
            k.face([(x0, 0, 0.55), (x1, 0, 0.55), (x1, sg * w1, 0.05), (x0, sg * w0, 0.05)], 'grit', [c, c, mul(c, 0.75), mul(c, 0.75)], (0, 0, 1),
                   normals=lambda p, sg=sg: Vector((0, sg * 0.25 if abs(p.y) > 0.1 else 0, 1)))
    rows = int(L / 5.4)
    for r in range(rows):
        t = (r + 0.5) / rows
        x = r0 + L * t
        hw = lerp(6.0, 4.2, t)
        n = 2
        for j in range(n):
            y = lerp(-hw, hw, (j + 0.5) / n) + rng.uniform(-0.5, 0.5)
            wall_chunk(k, (x + rng.uniform(-0.7, 0.7), y, 1.25 + rng.uniform(0, 0.5)), rng, L=rng.uniform(4.6, 5.8), Hh=rng.uniform(4.6, 6.0), T=1.5,
                       yaw=rng.uniform(-0.25, 0.25), tilt=-rng.uniform(0.18, 0.42), curve=0.9 if j == 0 else -0.9)
    # loose stone between and round them
    for j in range(int(L * 0.7)):
        x = rng.uniform(r0 - 1, length + 2)
        t = (x - r0) / L
        y = rng.uniform(-1, 1) * lerp(8.0, 6.0, clamp(t))
        s = rng.uniform(1.1, 2.1)
        lump(k, (x, y, 0.3 + s * 0.25 + (0.5 if abs(y) < 3 else 0.0)), (s * 1.25, s, s * 0.7), rng, base=rng.choice((0.84, 0.92, 0.98)))
    xe = length
    if roof == 'flat':
        for j in range(6):       # merlons
            y = lerp(-5.5, 5.5, j / 5)
            lump(k, (xe + rng.uniform(0.5, 4.0), y + rng.uniform(-0.6, 0.6), 0.9), (2.6, 2.4, 1.7), rng, base=1.0, tilt=0.5, chip=0.3)
    else:
        mat = 'roof_tile' if roof == 'donjon' else 'roof_slate'
        for j in range(11):      # the roof, in sheets of slates still on their battens
            a = lerp(-1.1, 1.1, j / 10)
            d = rng.uniform(2.5, 9.5)
            p = Vector((xe - 2.5 + math.cos(a) * d, math.sin(a) * d * 0.9, 0.55))
            yaw = a + rng.uniform(-0.5, 0.5)
            R3 = Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(rng.uniform(-0.35, 0.1), 3, 'Y')
            sz = rng.uniform(2.8, 4.4)
            for rr in range(2):
                q0, q1 = -sz / 2 + rr * sz / 2, -sz / 2 + (rr + 1) * sz / 2
                pts = [p + R3 @ Vector(q) for q in ((q0, -sz * lerp(0.45, 0.3, rr), 0.12 * rr), (q1, -sz * lerp(0.33, 0.2, rr), 0.12 * rr + 0.1),
                                                    (q1, sz * lerp(0.33, 0.2, rr), 0.12 * rr + 0.1), (q0, sz * lerp(0.45, 0.3, rr), 0.12 * rr))]
                pts = [Vector((q.x, q.y, max(0.25, q.z + 0.5))) for q in pts]
                c = mul(WHITE, rng.uniform(0.78, 1.0))
                k.face(pts, mat, c, (0, 0, 1))
                k.face([q - Vector((0, 0, 0.22)) for q in pts], mat, mul(c, 0.5), (0, 0, -1))
        if rng.random() < 2:
            p = Vector((xe + 5.0, rng.uniform(-2, 2), 0.6))
            k.bar(p - Vector((3.2, 0.8, 0.1)), p + Vector((3.2, 0.6, 0.3)), 0.7, 'wood', mul(WHITE, 0.7))
        ctr = Vector((xe + 10.5, rng.uniform(-1, 1), 0.85))
        r = 0.8
        ring = [ctr + Vector((math.cos(i / 6 * TAU) * r, math.sin(i / 6 * TAU) * r, 0)) for i in range(6)]
        for i in range(6):
            j = (i + 1) % 6
            o = (ring[i] + ring[j]) / 2 - ctr
            k.face([ring[i], ring[j], ctr + Vector((0, 0, r))], 'gold', WHITE, o + Vector((0, 0, 0.5)), normals=lambda p, ctr=ctr: (p - ctr))
            k.face([ring[j], ring[i], ctr - Vector((0, 0, r))], 'gold', mul(WHITE, 0.8), o - Vector((0, 0, 0.5)), normals=lambda p, ctr=ctr: (p - ctr))
