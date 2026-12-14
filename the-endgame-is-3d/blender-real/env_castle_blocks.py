# The Endgame is 3D, real look, Level 7: the curtain wall's and the keep's 10 x 10 blocks and what goes on their
# sides (faces, battlements, torn sides), and the gate. See env_castle.py for the object list.
#
# A block in the real look is put together by js/levels3d/castle.js from parts, so that no stone is drawn on a side
# that stands against another block:
#   castle_<kind>_cap_<1|2><st>     the walk (wall) or the lead roof (keep) and the dark body under it (it casts the shadow)
#   castle_<kind>_face_<1..4><st>   one side's masonry, authored on the south side: turned to every side that is an edge
#   castle_<kind>_merlons[__stage2] the battlements of one side (as the toon set)
#   castle_<kind>_broken_<1..4>     a side whose neighbour fell: the wall in section (as the toon set; it is the whole
#                                   side here, nothing needs to be drawn behind it)
# castle_<kind>_<1..4><st> are still there (cap + south, east and west faces in one mesh) for anything that places
# blocks the toon way.

import math
import random
from mathutils import Vector, Matrix

from env_castle_kit import *  # noqa: F401,F403
from env_castle_kit import K, Wall, stone, split, half_table, plane, side, lump, moss, flame, weather, plain_ashlar, stone_col
from env_castle_kit import lerp, clamp, smoothstep, mul, mulc, mix, lin, rotz, vnoise, seed_of
from env_castle_kit import TAU, MORTAR, CORE, INK, WHITE, ROOM_DARK, ROOM_LIT, ROOM_FLOOR, PLANK, LINEN, BLANKET, GOLDP

WALL_H = 14.0        # wall walk; merlon tops at 17.2 (the rules shoot from 17)
KEEP_H = 22.0        # keep roof; merlon tops at 25.2
PARAPET = 1.2
MERLON = 2.0
HT = {'wall': WALL_H, 'keep': KEEP_H}
ROWS = {'wall': 8, 'keep': 12}
HALF = {k: half_table(k, n) for k, n in ROWS.items()}
OVER = 0.42          # how far the parapet stands out on its corbels
INSET = 1.45         # how far inside its faces a block's dark body stands (sockets, loops and breaches are in front of it)


def poly_stone(k, P, pts, d, col, bevel=0.14, shade=None, root=MORTAR, mat='stone'):
    """A dressed stone of any convex outline: pts are (s, z) round its cell."""
    n = len(pts)
    cs = sum(p[0] for p in pts) / n
    cz = sum(p[1] for p in pts) / n
    ins = []
    for s, z in pts:
        L = math.hypot(cs - s, cz - z)
        t = min(0.45, bevel * 1.3 / L) if L > 1e-6 else 0
        ins.append((lerp(s, cs, t), lerp(z, cz, t)))
    sh = shade or (lambda s, z: WHITE)
    out = P(cs, cz, 1.0) - P(cs, cz, 0.0)
    fc = [mulc(col, sh(s, z)) for s, z in ins]
    rc = [mul(mulc(col, sh(s, z)), root) for s, z in pts]
    k.face([P(s, z, d) for s, z in ins], mat, fc, out)
    for i in range(n):
        j = (i + 1) % n
        if math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) < 1e-4:
            continue
        k.face([P(*pts[i], 0.0), P(*pts[j], 0.0), P(*ins[j], d), P(*ins[i], d)], mat, [rc[i], rc[j], fc[j], fc[i]], out)


# ------------------------------------------------------------------------------------------------ openings

def loop(k, P, cx, z0, z1, rng, w=0.5, jamb=0.8, depth=0.85, zs=None, cross=None, lit=False, shade=None, base=1.0, d=0.16):
    """An arrow loop: a tall slot between two columns of jamb stones (zs: where their joints are), splayed inwards
    to the dark. cross: height of a cross arm. lit: candlelight behind it."""
    zs = zs or [z0, (z0 + z1) / 2, z1]
    sh = shade or (lambda s, z: WHITE)
    out = P(cx, z0, 1.0) - P(cx, z0, 0.0)
    for sg in (-1, 1):
        for za, zb in zip(zs, zs[1:]):
            c = stone_col(rng, base * 1.02)
            a, b = (cx - w / 2 - jamb, cx - w / 2) if sg < 0 else (cx + w / 2, cx + w / 2 + jamb)
            stone(k, P, a, b, za, zb, d, c, sh, 0.12, 'R' if sg < 0 else 'L')
            e = cx + sg * w / 2
            cc = mulc(c, sh(e, za))
            k.face([P(e, za, d), P(e, zb, d), P(e - sg * w * 0.18, zb, -depth), P(e - sg * w * 0.18, za, -depth)], 'stone',
                   [mul(cc, 0.62), mul(cc, 0.62), mul(cc, 0.22), mul(cc, 0.22)], P(cx, z0, 0) - P(e, z0, 0))
    # sill (sloped), head, the dark
    cc = mulc(stone_col(rng, base), sh(cx, z0))
    k.face([P(cx - w / 2, z0, d), P(cx + w / 2, z0, d), P(cx + w / 2, z0 + 0.35, -depth), P(cx - w / 2, z0 + 0.35, -depth)], 'stone',
           [mul(cc, 0.8), mul(cc, 0.8), mul(cc, 0.3), mul(cc, 0.3)], (0, 0, 1))
    k.face([P(cx - w / 2, z1, d), P(cx + w / 2, z1, d), P(cx + w / 2, z1, -depth), P(cx - w / 2, z1, -depth)], 'stone',
           [mul(cc, 0.4), mul(cc, 0.4), mul(cc, 0.2), mul(cc, 0.2)], (0, 0, -1))
    k.face([P(cx - w / 2, z0, -depth), P(cx + w / 2, z0, -depth), P(cx + w / 2, z1, -depth), P(cx - w / 2, z1, -depth)],
           'window_lit' if lit else 'hole', [WHITE, WHITE, (0.8, 0.62, 0.45), (0.8, 0.62, 0.45)] if lit else WHITE, out)
    if cross is not None:
        k.face([P(cx - w / 2 - jamb * 0.7, cross - 0.24, d + 0.07), P(cx + w / 2 + jamb * 0.7, cross - 0.24, d + 0.07),
                P(cx + w / 2 + jamb * 0.7, cross + 0.24, d + 0.07), P(cx - w / 2 - jamb * 0.7, cross + 0.24, d + 0.07)], 'hole', WHITE, out)


def lancet(k, P, cx, z0, z1, rng, w=1.5, jamb=0.65, depth=0.7, zs=None, lit=True, shade=None, sill=True):
    """A narrow window with a pointed head: leaded glass with candlelight behind it."""
    zs = zs or [z0, (z0 + z1) / 2, z1]
    sh = shade or (lambda s, z: WHITE)
    out = P(cx, z0, 1.0) - P(cx, z0, 0.0)
    d = 0.18
    zh = z1 - w * 0.75                     # where the head springs
    for sg in (-1, 1):
        for za, zb in zip(zs, zs[1:]):
            c = stone_col(rng, 1.03)
            a, b = (cx - w / 2 - jamb, cx - w / 2) if sg < 0 else (cx + w / 2, cx + w / 2 + jamb)
            stone(k, P, a, b, za, zb, d, c, sh, 0.12, 'R' if sg < 0 else 'L')
        e = cx + sg * w / 2
        cc = mulc(stone_col(rng), sh(e, z0))
        k.face([P(e, z0, d), P(e, z1, d), P(e, z1, -depth), P(e, z0, -depth)], 'stone',
               [mul(cc, 0.6), mul(cc, 0.6), mul(cc, 0.3), mul(cc, 0.3)], P(cx, z0, 0) - P(e, z0, 0))
        # the head: a stone filling each shoulder
        c = stone_col(rng, 1.04)
        k.face([P(e, zh, d), P(cx, z1, d), P(e, z1, d)], 'stone', mulc(c, sh(e, z1)), out)
        k.face([P(e, zh, d), P(cx, z1, d), P(cx, z1, -depth + 0.05), P(e, zh, -depth + 0.05)], 'stone', mul(c, 0.45),
               (P(cx, zh, 0) - P(e, z1, 0)))
    cc = mulc(stone_col(rng), sh(cx, z0))
    k.face([P(cx - w / 2, z0, d), P(cx + w / 2, z0, d), P(cx + w / 2, z0 + 0.2, -depth), P(cx - w / 2, z0 + 0.2, -depth)], 'stone',
           [mul(cc, 0.85), mul(cc, 0.85), mul(cc, 0.4), mul(cc, 0.4)], (0, 0, 1))
    k.face([P(cx - w / 2, z0, -depth), P(cx + w / 2, z0, -depth), P(cx + w / 2, zh, -depth), P(cx, z1, -depth), P(cx - w / 2, zh, -depth)],
           'hole', WHITE, out)
    if lit:
        # leaded glass with candlelight behind it: panes of amber, straw and rose between the cames
        g = 0.07
        zb = [z0 + 0.12, lerp(z0, zh, 0.34), lerp(z0, zh, 0.67), zh]
        tints = [(1.0, 0.86, 0.6), (1.0, 0.95, 0.78), (1.0, 0.7, 0.5), (0.95, 0.9, 0.62), (1.0, 0.8, 0.55), (1.0, 0.92, 0.7)]
        gr = random.Random(int(cx * 7 + z0 * 3))
        for j in range(3):
            for i, (a, b) in enumerate(((cx - w / 2 + g, cx - g), (cx + g, cx + w / 2 - g))):
                c = mul(gr.choice(tints), lerp(1.0, 0.72, j / 3) * gr.uniform(0.86, 1.0))
                k.face([P(a, zb[j] + g, -depth + 0.05), P(b, zb[j] + g, -depth + 0.05), P(b, zb[j + 1] - g, -depth + 0.05), P(a, zb[j + 1] - g, -depth + 0.05)],
                       'window_lit', [c, c, mul(c, 0.9), mul(c, 0.9)], out)
        for sg in (-1, 1):
            c = mul(gr.choice(tints), 0.66)
            k.face([P(cx + sg * g, zh + g, -depth + 0.05), P(cx + sg * (w / 2 - g), zh + g, -depth + 0.05), P(cx + sg * g, z1 - 0.3, -depth + 0.05)], 'window_lit', c, out)
    if sill:
        c = stone_col(rng, 1.04)
        lo, hi = P(cx - w / 2 - jamb - 0.2, z0 - 0.45, 0.0), P(cx + w / 2 + jamb + 0.2, z0, 0.42)
        o, u, n = P(0, 0, 0), P(1, 0, 0) - P(0, 0, 0), P(0, 0, 1) - P(0, 0, 0)
        a, b = cx - w / 2 - jamb - 0.2, cx + w / 2 + jamb + 0.2
        f = lambda s, z, dd: P(s, z, dd)
        k.face([f(a, z0 - 0.45, 0.42), f(b, z0 - 0.45, 0.42), f(b, z0, 0.42), f(a, z0, 0.42)], 'stone', c, out)
        k.face([f(a, z0, 0.42), f(b, z0, 0.42), f(b, z0, 0.1), f(a, z0, 0.1)], 'stone', c, (0, 0, 1))
        k.face([f(a, z0 - 0.45, 0.1), f(b, z0 - 0.45, 0.1), f(b, z0 - 0.45, 0.42), f(a, z0 - 0.45, 0.42)], 'stone', mul(c, 0.55), (0, 0, -1))
        for s_, sg in ((a, -1), (b, 1)):
            k.face([f(s_, z0 - 0.45, 0.1), f(s_, z0 - 0.45, 0.42), f(s_, z0, 0.42), f(s_, z0, 0.1)], 'stone', mul(c, 0.8), u * sg)


# ------------------------------------------------------------------------------------------------ faces

def damage(w, k, P, W, H, stage, drng, breach=True, bx=None, bz=None, big=1.0, lights=None):
    """Knocked-out stones, cracks along the joints and (breach) a hole into a torch-lit room, by stage. drng must be
    seeded the same for every stage of a face: everything is drawn from it in one order, so stage 2 is stage 1 and
    more (the same stones out, the same crack, the same hole grown wider), not a different wreck."""
    if stage <= 0:
        return
    rows = w.n
    rh = H / rows
    gone_all = [(drng.uniform(1.2, W - 1.2), drng.uniform(H * 0.35, H * 0.95)) for _ in range(4)]
    x = drng.uniform(W * 0.22, W * 0.78)
    r_end = int(rows * drng.uniform(0.2, 0.45))
    x2 = W - x + drng.uniform(-1, 1)
    cx = bx if bx is not None else drng.uniform(W * 0.32, W * 0.68)
    cz = bz if bz is not None else H * drng.uniform(0.32, 0.5)
    seeds = [drng.random() for _ in range(4)]
    # single stones out
    gone = gone_all[:(0, 2, 4)[stage]]
    w.knock(lambda s, z, c: any(abs(s - gx) < (c.s1 - c.s0) / 2 and abs(z - gz) < rh * 0.5 for gx, gz in gone), 0.4)
    # cracks
    w.crack(x, rows - 1, r_end, random.Random(seeds[0]))
    if stage >= 2:
        w.crack(x2, int(rows * 0.8), 1, random.Random(seeds[1]))
        pr = random.Random(seeds[2])
        n = 0
        for row in w.rows:      # stones started out of their beds
            for c in row:
                if not c.cuts and c.gone <= 0 and pr.random() < 0.12 and n < 5:
                    c.d += pr.uniform(0.12, 0.26)
                    n += 1
    if not breach:
        return
    r = (1.7 if H < 16 else 2.2) * big if stage == 1 else (2.5 if H < 16 else 3.2) * big
    tx, tz = cx - 0.55, cz + 0.3

    def col_of(s, z):
        return mix(ROOM_LIT, ROOM_DARK, clamp(math.hypot(s - tx, z - tz) / (r * 1.3)))

    def pred(s, z, c):
        return ((s - cx) / (r * 1.5)) ** 2 + ((z - cz) / (r * 1.45)) ** 2 < 1.0
    for ri, row in enumerate(w.rows):
        z0, z1 = w.zr(ri)
        for c in row:
            s, z = (c.s0 + c.s1) / 2, (z0 + z1) / 2
            if pred(s, z, c) and not (c.cuts and stage < 2):
                c.gone, c.gcol, c.gmat = 1.25, col_of(s, z), 'interior'
    out = P(cx, cz, 1.0) - P(cx, cz, 0.0)
    # the torch inside, and a few stones of the core left in the hole
    k.face([P(tx - 0.3, tz - 0.5, -1.12), P(tx + 0.3, tz - 0.5, -1.12), P(tx + 0.12, tz + 0.55, -1.12), P(tx - 0.12, tz + 0.55, -1.12)],
           'torch_glow', WHITE, out)
    k.face([P(tx - 0.12, tz - 1.3, -1.15), P(tx + 0.12, tz - 1.3, -1.15), P(tx + 0.12, tz - 0.5, -1.15), P(tx - 0.12, tz - 0.5, -1.15)],
           'interior', mul(PLANK, 0.5), out)
    if lights is not None:
        pp = P(tx, tz, -1.0)
        lights.append((pp.x, -pp.y, pp.z, 1))
    lr = random.Random(seeds[3])
    for i in range(2 + stage):
        s, z = cx + lr.uniform(-r, r) * 0.8, cz - r * lr.uniform(0.55, 0.9)
        sz = lr.uniform(0.7, 1.2)
        lump(k, P(s, z, -0.75), (sz * 1.3, sz, sz * 0.8), lr, col=mul(CORE, lr.uniform(0.8, 1.05)), tilt=0.5)


def emit_face(k, kind, variant, stage, rng, drng, P=None, W=10.0, half=True, mossy=None, lights=None):
    """One side of a block, authored on the south side (the plane y = -5): bonded ashlar; odd courses end in half a
    stone at each edge, whose other half is the next block's. variant 0..3 (the toon blocks' seed % 4):
    wall 0 mossy foot, wall 2 an arrow loop, keep 1 a lit window, keep 3 a loop; the rest plain."""
    H, rows = HT[kind], ROWS[kind]
    P = P or side('S', 5, 5)
    base = 1.0 + (variant - 1.5) * 0.012
    w = Wall(P, W, H, rows, rng, half=HALF[kind] if half else None, base=base, cut_bottom=True)
    sh = weather(H, seed=variant * 7.3 + (3.1 if kind == 'keep' else 0.0), lo=0.72)
    cx = W / 2
    rh = H / rows
    bx = bz = None
    if kind == 'wall' and variant == 2:
        w.clear(cx - 1.05, cx + 1.05, 3, 6)
        loop(k, P, cx, 3 * rh, 6 * rh, rng, zs=[3 * rh, 4 * rh, 5 * rh, 6 * rh], cross=4.9 * rh, shade=sh)
        bx = drng.choice((2.3, W - 2.3))
    if kind == 'keep' and variant == 1:
        w.clear(cx - 1.4, cx + 1.4, 6, 9)
        lancet(k, P, cx, 6 * rh, 9 * rh, rng, zs=[6 * rh, 7 * rh, 8 * rh, 9 * rh], shade=sh)
        if lights is not None:
            lights.append((0.0, 5.3, 7.4 * rh, 0))
        bz = 3.2 * rh
    if kind == 'keep' and variant == 3:
        w.clear(cx - 1.05, cx + 1.05, 7, 10)
        loop(k, P, cx, 7 * rh, 10 * rh, rng, zs=[7 * rh, 8 * rh, 9 * rh, 10 * rh], shade=sh)
        bz = 3.4 * rh
    damage(w, k, P, W, H, stage, drng, bx=bx, bz=bz, lights=lights)
    green = (kind == 'wall' and variant == 0) if mossy is None else mossy

    def tint(s, z, c):
        if green and z < rh * 1.6:
            g = 1.0 if z < rh else 0.5
            return (c[0] * lerp(1, 0.74, g), c[1] * lerp(1, 0.9, g), c[2] * lerp(1, 0.6, g))
        return c
    w.emit(k, sh, tint)
    if green:
        mr = random.Random(seed_of('moss%d' % variant))
        for i in range(5):
            s = mr.uniform(0.8, W - 0.8)
            moss(k, P(s, 0.0, mr.uniform(0.25, 0.6)), mr.uniform(0.7, 1.3), mr.uniform(0.35, 0.8), mr, squash=(1.3, 0.7))
    return w


# ------------------------------------------------------------------------------------------------ caps

def emit_cap(k, kind, variant, stage, rng, drng, hw=5.0, body=True):
    """The top of a block and the dark body under it. wall: a flagged walk; keep: lead sheet in bays between rolls."""
    H = HT[kind]
    W = hw * 2
    if body:
        e = hw - INSET
        k.box((-e, -e, 0), (e, e, H - 0.03), 'stone', mul(CORE, 0.8), skip='BT')
    T = plane((-hw, -hw, H), (1, 0, 0), (0, 1, 0), (0, 0, 1))
    if kind != 'keep':
        w = Wall(T, W, W, int(round(W / 2.5)), rng, lens=(2.0, 3.4), depth=(0.03, 0.08), bevel=0.08, root=0.5, base=0.97, skew=0.012)

        def sh(s, z):
            n = vnoise(s * 0.33 + variant * 9.1, z * 0.33, 2.0)
            g = smoothstep(0.62, 0.8, n) * 0.5          # lichen and damp in patches
            kk = 0.9 + 0.1 * vnoise(s * 0.9, z * 0.9, variant + 5.0)
            return (kk * (1 - 0.08 * g), kk * (1 - 0.02 * g), kk * (1 - 0.16 * g))
        # (drng is the same for every stage of a cap: stage 2 is stage 1 and more)
        pts = [(drng.uniform(1.2, W - 1.2), drng.uniform(1.2, W - 1.2)) for _ in range(3)]
        crx, crs = drng.uniform(W * 0.25, W * 0.75), drng.random()
        cx, cy = drng.uniform(W * 0.35, W * 0.65), drng.uniform(W * 0.35, W * 0.65)
        if stage >= 1:
            pts = pts[:2 if stage == 1 else 3]
            w.knock(lambda s, z, c: any(abs(s - a) < 0.9 and abs(z - b) < 1.2 for a, b in pts), 0.22, col=mul(CORE, 0.6), keep_half=False)
            w.crack(crx, w.n - 1, 0, random.Random(crs), gap=0.09)
        if stage >= 2:
            w.knock(lambda s, z, c: abs(s - cx) < 1.7 and abs(z - cy) < 1.9, 1.1, col=ROOM_DARK, mat='interior', keep_half=False)
            for i in range(2):
                a = drng.uniform(0, math.pi)
                d = Vector((math.cos(a), math.sin(a), 0)) * 2.4
                k.bar(Vector((cx - hw, cy - hw, H - 0.55)) - d, Vector((cx - hw, cy - hw, H - 0.35 + 0.5 * i)) + d * 0.7, 0.45, 'wood',
                      mul(WHITE, drng.uniform(0.6, 0.85)))
        w.emit(k, sh)
        return
    # lead: bays 10/3 wide running north-south between wooden rolls, a lap half way down each
    n = int(round(W / (10.0 / 3)))
    bw = W / n
    holes = []
    hole = (drng.randrange(n), drng.uniform(0.3, 0.6))
    dull = [drng.random() < 0.3 for _ in range(n * 2)]
    if stage >= 2:
        holes.append(hole)
    for i in range(n):
        x0, x1 = -hw + i * bw, -hw + (i + 1) * bw
        lap = rng.uniform(-1.5, 1.5)
        for j, (y0, y1) in enumerate(((-hw, lap), (lap, hw))):
            c = mul(WHITE, rng.uniform(0.84, 1.0))
            if stage >= 1 and dull[i * 2 + j]:
                c = mul(c, 0.78)           # a dented, dull sheet
            z1 = H + 0.02 + (0.05 if j == 0 else 0.0)
            torn = any(h[0] == i for h in holes) and j == 0
            if torn:
                ym = lerp(y0, y1, holes[0][1])
                k.face([(x0, y0, z1), (x1, y0, z1), (x1, ym - 0.8, z1), (x0, ym + 0.4, z1)], 'roof_lead', c, (0, 0, 1))
                k.face([(x0, ym + 0.4, H - 0.8), (x1, ym - 0.8, H - 0.8), (x1, y1, H - 0.8), (x0, y1, H - 0.8)], 'interior', ROOM_DARK, (0, 0, 1))
                k.face([(x0, ym + 0.4, z1), (x1, ym - 0.8, z1), (x1, ym - 0.8, H - 0.8), (x0, ym + 0.4, H - 0.8)], 'stone', mul(CORE, 0.5), (0, 1, 0))
                k.bar((x0 - 0.4, ym + 1.2, H - 0.3), (x1 + 0.3, ym + 0.2, H + 0.25), 0.45, 'wood', mul(WHITE, 0.7))
                continue
            k.face([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], 'roof_lead',
                   lambda p, c=c: mul(c, 0.93 + 0.07 * vnoise(p.x * 0.6 + variant * 3.0, p.y * 0.6, 7.0)), (0, 0, 1))
            if j == 0:      # the lap's little step
                k.face([(x0, y1, H + 0.02), (x1, y1, H + 0.02), (x1, y1, z1), (x0, y1, z1)], 'roof_lead', mul(c, 0.6), (0, 1, 0))
        # the roll down the middle of the bay's east edge (centred in the block's thirds: bays tile across blocks)
    for i in range(n):
        xr = -hw + (i + 0.5) * bw
        c = mul(WHITE, rng.uniform(0.86, 0.98))
        k.face([(xr - 0.22, -hw, H + 0.06), (xr, -hw, H + 0.32), (xr, hw, H + 0.32), (xr - 0.22, hw, H + 0.06)], 'roof_lead', mul(c, 0.9), (-1, 0, 0.6))
        k.face([(xr + 0.22, -hw, H + 0.06), (xr, -hw, H + 0.32), (xr, hw, H + 0.32), (xr + 0.22, hw, H + 0.06)], 'roof_lead', c, (1, 0, 0.6))


# ------------------------------------------------------------------------------------------------ battlements

def emit_merlons(k, H, rng, L=10.0, yedge=-5.0, damaged=False, n=None, lens=(2.4, 3.9)):
    """Battlements for the south side of a footprint whose south edge is at yedge (turn it for the other sides): a
    parapet standing out on a row of corbels, merlons 2.6 wide every 5, sloped copings. 1.3 deep on the walk."""
    y1 = yedge + 1.3                                     # the walk side
    Po = plane((-L / 2, yedge, 0), (1, 0, 0), (0, 0, 1), (0, -1, 0))
    Pi = plane((L / 2, y1, 0), (-1, 0, 0), (0, 0, 1), (0, 1, 0))
    n = n or int(round(L / 5))
    sh = lambda s, z: mul(WHITE, 0.9 + 0.1 * vnoise(s * 0.5, z * 0.5, H))
    # corbels and the band they carry
    nc = int(round(L / 2.0))
    for i in range(nc):
        if damaged and i in (1, 2):
            continue
        cx = (i + 0.5) * L / nc
        c = stone_col(rng, 0.96)
        a, b = cx - 0.42, cx + 0.42
        k.face([Po(a, H - 1.75, 0.16), Po(b, H - 1.75, 0.16), Po(b, H - 0.62, OVER), Po(a, H - 0.62, OVER)], 'stone',
               [mul(c, 0.7), mul(c, 0.7), mul(c, 0.86), mul(c, 0.86)], (0, -1, -0.5))
        for s_, sg in ((a, -1), (b, 1)):
            k.face([Po(s_, H - 1.75, 0.16), Po(s_, H - 0.62, OVER), Po(s_, H - 0.62, 0.16)], 'stone', mul(c, 0.6), (sg, 0, 0))
    c = stone_col(rng, 1.0)
    k.face([Po(0, H - 0.62, 0.14), Po(L, H - 0.62, 0.14), Po(L, H - 0.62, OVER), Po(0, H - 0.62, OVER)], 'stone', mul(c, 0.5), (0, 0, -1))
    k.face([Po(0, H - 0.62, OVER), Po(L, H - 0.62, OVER), Po(L, H + 0.02, OVER), Po(0, H + 0.02, OVER)], 'stone',
           lambda p, c=c: mul(c, 0.9 + 0.1 * vnoise(p.x * 0.8, 3.0, H)), (0, -1, 0))
    # the parapet: one course outside and in, a coping that sheds water outwards
    Pp = plane((-L / 2, yedge - OVER, 0), (1, 0, 0), (0, 0, 1), (0, -1, 0))
    wo = Wall(Pp, L, PARAPET, 1, rng, z0=H, lens=lens, base=1.0, depth=(0.03, 0.08), bevel=0.1, cut_top=True, cut_bottom=True)
    wo.emit(k, sh)
    wi = Wall(Pi, L, PARAPET + 0.1, 1, rng, z0=H, lens=(3.0, 5.0), base=0.94, depth=(0.03, 0.07), bevel=0.1, cut_top=True, cut_bottom=True)
    wi.emit(k, sh)
    zt = H + PARAPET
    mer = [(-L / 2 + (i + 0.5) * L / n - 1.3, -L / 2 + (i + 0.5) * L / n + 1.3) for i in range(n)]
    xs = [-L / 2] + [x for m in mer for x in m] + [L / 2]
    cc = stone_col(rng, 1.0)
    for a, b in zip(xs[0::2], xs[1::2]):               # the embrasures' sills
        if b - a < 1e-3:
            continue
        k.face([(a, yedge - OVER - 0.06, zt), (b, yedge - OVER - 0.06, zt), (b, y1 + 0.05, zt + 0.14), (a, y1 + 0.05, zt + 0.14)], 'stone',
               lambda p: mul(cc, 0.92 + 0.08 * vnoise(p.x, p.y, 1.0)), (0, 0, 1))
    for i, (a, b) in enumerate(mer):
        c = stone_col(rng, 1.0)
        if damaged and i == 0:
            # struck off: a jagged stump
            wo2 = Wall(Pp, 2.6, 0.9, 1, rng, z0=zt, lens=(1.2, 1.5), depth=(0.03, 0.07), bevel=0.1, cut_bottom=True)
            wo2.P = plane((a, yedge - OVER, 0), (1, 0, 0), (0, 0, 1), (0, -1, 0))
            wo2.emit(k, sh)
            k.face([(a, y1, zt), (b, y1, zt), (b, y1, zt + 0.5), (a, y1, zt + 1.0)], 'stone', mul(c, 0.8), (0, 1, 0))
            k.face([(a, yedge - OVER, zt + 0.9), (b, yedge - OVER, zt + 0.9), (b, y1, zt + 0.5), (a, y1, zt + 1.0)], 'stone', mul(CORE, 1.1), (0, 0, 1))
            for xx, sg in ((a, -1), (b, 1)):
                k.face([(xx, yedge - OVER, zt), (xx, y1, zt), (xx, y1, zt + (1.0 if sg < 0 else 0.5)), (xx, yedge - OVER, zt + 0.9)], 'stone', mul(c, 0.85), (sg, 0, 0))
            lump(k, ((a + b) / 2 + 0.3, yedge + 0.2, zt + 1.1), (1.2, 1.0, 0.7), rng, col=mul(CORE, 1.15))
            continue
        Pm = plane((a, yedge - OVER, 0), (1, 0, 0), (0, 0, 1), (0, -1, 0))
        Wall(Pm, 2.6, MERLON - 0.3, 2, rng, z0=zt, lens=(2.6, 2.6), depth=(0.03, 0.08), bevel=0.1, cut_bottom=True).emit(k, sh)
        Pn = plane((b, y1, 0), (-1, 0, 0), (0, 0, 1), (0, 1, 0))
        Wall(Pn, 2.6, MERLON - 0.3, 1, rng, z0=zt, lens=(2.6, 2.6), base=0.94, depth=(0.02, 0.05), bevel=0.1, cut_bottom=True).emit(k, sh)
        ze = zt + MERLON - 0.3
        for xx, sg in ((a, -1), (b, 1)):
            k.face([(xx, yedge - OVER, zt), (xx, y1, zt), (xx, y1, ze), (xx, yedge - OVER, ze)], 'stone',
                   [mul(c, 0.8), mul(c, 0.8), mul(c, 0.92), mul(c, 0.92)], (sg, 0, 0))
        # the coping: a saddle, a little wider than the merlon
        ym = (yedge - OVER + y1) / 2
        o = 0.09
        c2 = stone_col(rng, 1.0)
        k.face([(a - o, yedge - OVER - o, ze), (b + o, yedge - OVER - o, ze), (b + o, ym, zt + MERLON), (a - o, ym, zt + MERLON)], 'stone', c2, (0, -1, 1))
        k.face([(a - o, y1 + o, ze), (b + o, y1 + o, ze), (b + o, ym, zt + MERLON), (a - o, ym, zt + MERLON)], 'stone', mul(c2, 0.95), (0, 1, 1))
        for xx, sg in ((a - o, -1), (b + o, 1)):
            k.face([(xx, yedge - OVER - o, ze), (xx, y1 + o, ze), (xx, ym, zt + MERLON)], 'stone', mul(c2, 0.85), (sg, 0, 0))


# ------------------------------------------------------------------------------------------------ torn sides

ROOMS = 4


def room_feature(k, P, f, mid, fz, x0, x1, D, rng):
    """What stands in a room seen in section (f: 0 table and candle, 1 bed, 2 barrels under a banner, 3 hearth), set
    against its back wall at depth D. Returns where its light is (s, z)."""
    out = P(mid, fz, 1.0) - P(mid, fz, 0.0)

    def bx(a, b, za, zb, col, d0=None, d1=None):
        """a relief box standing against the back wall"""
        d0 = -D + 0.02 if d0 is None else d0
        d1 = -D + 0.7 if d1 is None else d1
        k.face([P(a, za, d1), P(b, za, d1), P(b, zb, d1), P(a, zb, d1)], 'interior', col, out)
        k.face([P(a, zb, d0), P(b, zb, d0), P(b, zb, d1), P(a, zb, d1)], 'interior', mul(col, 1.15), (0, 0, 1))
        for s_, sg in ((a, -1), (b, 1)):
            k.face([P(s_, za, d0), P(s_, za, d1), P(s_, zb, d1), P(s_, zb, d0)], 'interior', mul(col, 0.7), P(s_ + sg, za, 0) - P(s_, za, 0))

    def glow(s, z, w, h, d=None):
        d = -D + 0.5 if d is None else d
        k.face([P(s - w / 2, z - h / 2, d), P(s + w / 2, z - h / 2, d), P(s + w * 0.2, z + h / 2, d), P(s - w * 0.2, z + h / 2, d)], 'torch_glow', WHITE, out)

    OAK, OAKD = lin('#8a5c34'), lin('#5e3d22')
    if f == 0:
        bx(mid - 1.8, mid + 1.2, fz + 1.5, fz + 1.9, OAK, d1=-D + 1.2)
        bx(mid - 1.5, mid - 1.2, fz, fz + 1.5, OAKD, d1=-D + 1.0)
        bx(mid + 0.6, mid + 0.9, fz, fz + 1.5, OAKD, d1=-D + 1.0)
        glow(mid - 0.4, fz + 2.45, 0.4, 0.9, -D + 0.8)
        bx(x1 - 1.45, x1 - 1.15, fz + 2.6, fz + 3.6, OAKD, d1=-D + 0.3)
        glow(x1 - 1.3, fz + 4.2, 0.7, 1.1, -D + 0.35)
        return (x1 - 1.3, fz + 4.2)
    if f == 1:
        bx(mid - 2.4, mid + 1.8, fz, fz + 1.1, BLANKET, d1=-D + 1.3)
        bx(mid - 2.4, mid - 1.2, fz + 1.1, fz + 1.6, LINEN, d1=-D + 1.2)
        bx(mid + 1.8, mid + 2.2, fz, fz + 2.3, OAKD, d1=-D + 1.35)
        bx(x0 + 1.15, x0 + 1.45, fz + 2.7, fz + 3.7, OAKD, d1=-D + 0.3)
        glow(x0 + 1.3, fz + 4.3, 0.7, 1.1, -D + 0.35)
        return (x0 + 1.3, fz + 4.3)
    if f == 2:
        for b0 in (-1.6, 0.6):
            bx(mid + b0, mid + b0 + 1.7, fz, fz + 2.2, OAK, d1=-D + 1.1)
            for zz in (0.6, 1.5):
                bx(mid + b0 - 0.04, mid + b0 + 1.74, fz + zz, fz + zz + 0.22, mul((0.2, 0.2, 0.22), 1.0), d1=-D + 1.14)
        bx(mid - 0.9, mid + 0.9, fz + 3.1, fz + 5.3, BLANKET, d1=-D + 0.12)
        bx(mid - 0.4, mid + 0.4, fz + 4.0, fz + 4.6, GOLDP, d1=-D + 0.16)
        bx(x1 - 1.35, x1 - 1.05, fz + 2.2, fz + 3.1, OAKD, d1=-D + 0.3)
        glow(x1 - 1.2, fz + 3.6, 0.6, 1.0, -D + 0.35)
        return (x1 - 1.2, fz + 3.6)
    bx(mid - 2.0, mid + 2.0, fz, fz + 3.2, lin('#5a5148'), d1=-D + 0.5)
    bx(mid - 1.3, mid + 1.3, fz, fz + 2.3, mul(ROOM_DARK, 0.5), d1=-D + 0.54)
    glow(mid, fz + 0.9, 1.9, 1.6, -D + 0.6)
    return (mid, fz + 0.9)


TORCHES = {}        # object name -> [(x, y south, z)] of its lights, in the object's own frame (for the README and the level module)


def emit_broken(k, kind, feature, rng):
    """What a block shows on a side whose neighbour has fallen, authored on the south side: the wall in section. The
    two skins of dressed stone stand at the edges, the rubble core between them is torn back into a room (two floors in
    the keep) with a torch still burning in it, joists stick out, stone lies spilled at the foot. Returns the lights."""
    H = HT[kind]
    rows = ROWS[kind]
    rh = H / rows
    P = side('S', 5, 5)
    W = 10.0
    D = 2.3                               # how deep the rooms go
    x0, x1 = 1.5, W - 1.5
    floors = [0.9] + ([H * 0.52] if kind == 'keep' else [])
    tops = ([H * 0.52 - 0.9] if kind == 'keep' else []) + [H - 1.7]
    out = Vector((0, -1, 0))
    core = lambda: mul(CORE, rng.uniform(0.78, 1.02))
    lights = []
    # the core, in rough panels round the rooms
    zs = [0.0] + [v for fz, tz in zip(floors, tops) for v in (fz, tz)] + [H]
    for i, (za, zb) in enumerate(zip(zs, zs[1:])):
        solid = i % 2 == 0
        spans = [(0.0, W)] if solid else [(0.0, x0), (x1, W)]
        for a, b in spans:
            n = max(1, int(round((b - a) / 2.5)))
            for j in range(n):
                sa, sb = lerp(a, b, j / n), lerp(a, b, (j + 1) / n)
                dd = [rng.uniform(0.0, 0.3) for _ in range(4)]
                c = core()
                k.face([P(sa, za, dd[0]), P(sb, za, dd[1]), P(sb, zb, dd[2]), P(sa, zb, dd[3])], 'stone',
                       [mul(c, 0.75), mul(c, 0.75), c, c], out)
    for fi, (fz, tz) in enumerate(zip(floors, tops)):
        f = (feature + fi) % ROOMS
        lx, lz = 0.0, 0.0
        # back wall in a 3 x 2 grid so the torch's light can fall off across it; then sides, ceiling, floor
        sx = [x0, lerp(x0, x1, 0.33), lerp(x0, x1, 0.67), x1]
        sz = [fz, (fz + tz) / 2, tz]
        tmp = K()
        lx, lz = room_feature(tmp, P, f, W / 2, fz, x0, x1, D, rng)
        k.merge(tmp)
        lit = lambda s, z: mix(ROOM_LIT, ROOM_DARK, clamp(math.hypot(s - lx, (z - lz) * 0.9) / 5.2) ** 0.8)
        for a, b in zip(sx, sx[1:]):
            for za, zb in zip(sz, sz[1:]):
                pts = [(a, za), (b, za), (b, zb), (a, zb)]
                k.face([P(s, z, -D) for s, z in pts], 'interior', [lit(s, z) for s, z in pts], out)
        for s_, sg in ((x0, 1), (x1, -1)):
            k.face([P(s_, fz, 0.1), P(s_, fz, -D), P(s_, tz, -D), P(s_, tz, 0.1)], 'interior',
                   [mul(lit(s_, fz), 0.5), lit(s_, fz), lit(s_, tz), mul(lit(s_, tz), 0.5)], (sg, 0, 0))
        k.face([P(x0, tz, 0.1), P(x1, tz, 0.1), P(x1, tz, -D), P(x0, tz, -D)], 'interior', mul(ROOM_DARK, 0.8), (0, 0, -1))
        k.face([P(x0, fz, 0.25), P(x1, fz, 0.25), P(x1, fz, -D), P(x0, fz, -D)], 'interior',
               [mul(ROOM_FLOOR, 0.7), mul(ROOM_FLOOR, 0.7), mul(ROOM_FLOOR, 1.25), mul(ROOM_FLOOR, 1.25)], (0, 0, 1))
        # the floor's edge: a plank on joist ends, one joist hanging out
        k.face([P(x0, fz - 0.28, 0.25), P(x1, fz - 0.28, 0.25), P(x1, fz, 0.25), P(x0, fz, 0.25)], 'wood', mul(WHITE, 0.62), out)
        for j in range(4):
            s = lerp(x0 + 0.6, x1 - 0.6, j / 3)
            k.box((s - 5 - 0.22, -5.5, fz - 0.75), (s - 5 + 0.22, -4.7, fz - 0.28), 'wood', mul(WHITE, rng.uniform(0.5, 0.7)), skip='N')
        s = rng.uniform(x0 + 1, x1 - 1) - 5
        k.bar((s, -4.8, fz - 0.5), (s + rng.uniform(-0.8, 0.8), -7.0, fz - 1.3 - rng.uniform(0, 0.6)), 0.42, 'wood', mul(WHITE, 0.66))
        lights.append((lx - 5, 5.0 - D + 0.5, lz, 1))
    # the two skins in section: each course's stone runs a different way into the core (toothing)
    for sg in (-1, 1):
        for r in range(rows):
            za, zb = r * rh, (r + 1) * rh
            wdt = rng.uniform(0.9, 1.9) if r % 2 else rng.uniform(0.6, 1.2)
            a, b = (0.0, wdt) if sg < 0 else (W - wdt, W)
            stone(k, P, a, b, za, zb, rng.uniform(0.25, 0.75), stone_col(rng, 0.98), lambda s, z: mul(WHITE, lerp(0.74, 1, smoothstep(0, 5, z))),
                  0.16, ('B' if r == 0 else ''), rng=rng, skew=0.05)
    # the head of the tear, lumps of core hanging on, the spill
    for i in range(4):
        lump(k, P(rng.uniform(1.6, W - 1.6), H - rng.uniform(0.5, 1.1), 0.45), (rng.uniform(1.6, 2.6), 1.1, rng.uniform(1.0, 1.7)), rng, base=1.0)
    for i in range(4 if kind == 'wall' else 7):
        sgn = -1 if i % 2 else 1
        z = lerp(2.0, H - 2.5, (i // 2 + rng.uniform(0.1, 0.9)) / (2 if kind == 'wall' else 4))
        lump(k, P(W / 2 + sgn * rng.uniform(2.6, 3.4), z, 0.35), (rng.uniform(1.2, 1.9), 0.9, rng.uniform(1.1, 1.8)), rng,
             col=mul(CORE, rng.uniform(0.95, 1.25)))
    for i in range(5):
        lump(k, (rng.uniform(-4, 4), -5.9 - rng.uniform(0, 1.2), 0.35), (rng.uniform(1.1, 2.0), rng.uniform(0.9, 1.5), rng.uniform(0.6, 1.0)), rng,
             base=0.94, tilt=0.25)
    return lights


# ------------------------------------------------------------------------------------------------ whole blocks

def emit_block(k, kind, variant, stage, name_seed):
    """A block the toon way: cap, south, east and west faces in one mesh (the north face is a plain panel)."""
    H = HT[kind]
    emit_cap(k, kind, variant % 2, stage, random.Random(seed_of('castle_%s_cap_%d' % (kind, variant % 2 + 1))),
             random.Random(seed_of('castle_%s_cap_%d:damage' % (kind, variant % 2 + 1))))
    # (the cheap masonry all round: the level module builds blocks from the parts in this look; these whole blocks
    # are for anything that still places them the toon way)
    for sd in 'SEW':
        plain_ashlar(k, side(sd, 5, 5), 10.0, H, ROWS[kind], random.Random(seed_of('%s%s' % (name_seed, sd))), shade=weather(H, seed=variant * 3.0, lo=0.72))
    c = stone_col(random.Random(variant), 0.8)
    k.face([(5, 5, 0), (-5, 5, 0), (-5, 5, H), (5, 5, H)], 'stone', [mul(c, 0.7), mul(c, 0.7), c, c], (0, 1, 0))


# ------------------------------------------------------------------------------------------------ the gate

def arch_h(x, w, hs, ht):
    c = max(0.0, ((ht - hs) ** 2 - (w / 2) ** 2) / w)
    rho = c + w / 2
    d = rho * rho - (abs(x) + c) ** 2
    return hs + math.sqrt(max(0.0, d))


def arch_x(z, w, hs, ht):
    """Half-width of the pointed arch at height z."""
    if z <= hs:
        return w / 2
    if z >= ht:
        return 0.0
    c = max(0.0, ((ht - hs) ** 2 - (w / 2) ** 2) / w)
    rho = c + w / 2
    return max(0.0, math.sqrt(max(0.0, rho * rho - (z - hs) ** 2)) - c)


def emit_portal(k, P, cx, AW, HS, HT_, rng, zs, ring=1.5, depth=2.3, grille=True, doors=True, n=7, shade=None, torches=None,
                plank_n=10, door_depth=None, strap=True):
    """A pointed archway in a wall face: voussoirs, the spandrels up to zs[-1], a tunnel back to a pair of oak doors,
    a portcullis down in front of them. The stones of the face must have been cleared from cx +- (AW / 2 + ring) up
    to zs[-1]. torches: a list to which the bracket torches' places (s, z, d) are added."""
    sh = shade or (lambda s, z: WHITE)
    out = P(cx, 1, 1.0) - P(cx, 1, 0.0)
    WO, HO = AW + 2 * ring, HT_ + ring * 1.05
    top = zs[-1]
    d = 0.24
    # jambs
    for sg in (-1, 1):
        zj = [0.0, HS * 0.5, HS]
        for za, zb in zip(zj, zj[1:]):
            a, b = (cx - WO / 2, cx - AW / 2) if sg < 0 else (cx + AW / 2, cx + WO / 2)
            stone(k, P, a, b, za, zb, d, stone_col(rng, 1.02), sh, 0.16, ('B' if za == 0 else ''))
    # voussoirs
    for sg in (-1, 1):
        for i in range(n):
            t0, t1 = i / n, (i + 1) / n
            # points along the inner arch by height, from the springing to the apex
            za, zb = lerp(HS, HT_, 1 - (1 - t0) ** 1.6), lerp(HS, HT_, 1 - (1 - t1) ** 1.6)
            zoa, zob = lerp(HS, HO, 1 - (1 - t0) ** 1.6), lerp(HS, HO, 1 - (1 - t1) ** 1.6)
            pts = [(cx + sg * arch_x(za, AW, HS, HT_), za), (cx + sg * arch_x(zoa, WO, HS, HO), zoa),
                   (cx + sg * arch_x(zob, WO, HS, HO), zob), (cx + sg * arch_x(zb, AW, HS, HT_), zb)]
            poly_stone(k, P, pts, d + (0.05 if i % 2 else 0.0), stone_col(rng, 1.04 if i % 2 else 0.98), 0.13, sh)
    # spandrels: one stone a course between the ring and the edge of the cleared field
    for sg in (-1, 1):
        for za, zb in zip(zs, zs[1:]):
            if zb <= HS + 1e-6:
                continue
            za2 = max(za, HS)
            e = cx + sg * WO / 2
            xa, xb = cx + sg * arch_x(za2, WO, HS, HO), cx + sg * arch_x(zb, WO, HS, HO)
            pts = [(e, za2), (xa, za2), (xb, zb), (e, zb)]
            if abs(xa - e) < 0.05:
                pts = [(e, za2), (xb, zb), (e, zb)]
            mid = [(p[0], p[1]) for p in pts]
            poly_stone(k, P, mid if sg < 0 else mid[::-1], rng.uniform(0.1, 0.2), stone_col(rng), 0.13, sh)
    # the tunnel: the soffit and the jamb reveals, darker inwards
    m = 10
    prof = [(-AW / 2, 0.0)] + [(-AW / 2 + AW * i / (2 * m), arch_h(-AW / 2 + AW * i / (2 * m), AW, HS, HT_)) for i in range(2 * m + 1)] + [(AW / 2, 0.0)]
    cc = stone_col(rng, 0.96)
    for (xa, za), (xb, zb) in zip(prof, prof[1:]):
        k.face([P(cx + xa, za, d), P(cx + xb, zb, d), P(cx + xb, zb, -depth), P(cx + xa, za, -depth)], 'stone',
               [mul(cc, 0.62), mul(cc, 0.62), mul(cc, 0.2), mul(cc, 0.2)], P(cx, HS * 0.8, 0) - P(cx + (xa + xb) / 2, (za + zb) / 2, 0))
    dd = -depth if door_depth is None else -door_depth
    if doors:
        # two leaves of oak planks, iron straps and studs
        pw = AW / plank_n
        for i in range(plank_n):
            a, b = -AW / 2 + i * pw + 0.05, -AW / 2 + (i + 1) * pw - 0.05
            c = mul(WHITE, rng.uniform(0.8, 1.0))
            pts = [(a, 0.05), (b, 0.05), (b, arch_h(b, AW, HS, HT_))]
            if a < 0 < b:
                pts.append((0.0, arch_h(0, AW, HS, HT_)))
            pts.append((a, arch_h(a, AW, HS, HT_)))
            k.face([P(cx + x, z, dd + 0.05) for x, z in pts], 'wood', [mul(c, 0.7 if z < 0.5 else 1.0) for x, z in pts], out)
        k.face([P(cx + x, z, dd) for x, z in prof], 'hole', WHITE, out)
        if strap:
            for z in (HS * 0.45, HS * 1.25, HS * 1.95):
                hw = arch_x(z + 0.3, AW, HS, HT_) - 0.25
                if hw > 0.8:
                    k.face([P(cx - hw, z - 0.28, dd + 0.12), P(cx + hw, z - 0.28, dd + 0.12), P(cx + hw, z + 0.28, dd + 0.12), P(cx - hw, z + 0.28, dd + 0.12)],
                           'metal', (0.62, 0.62, 0.64), out)
            k.face([P(cx - 0.09, 0.05, dd + 0.1), P(cx + 0.09, 0.05, dd + 0.1), P(cx + 0.09, HT_ - 0.2, dd + 0.1), P(cx - 0.09, HT_ - 0.2, dd + 0.1)], 'hole', WHITE, out)
    else:
        k.face([P(cx + x, z, dd) for x, z in prof], 'hole', WHITE, out)
    if grille:
        g = -0.75
        bw = 0.34
        ic = (0.72, 0.72, 0.75)
        nb = 8
        for i in range(1, nb):
            x = -AW / 2 + i * AW / nb
            zt = arch_h(x, AW, HS, HT_) - 0.05
            a, b = P(cx + x, 0.0, g), P(cx + x, zt, g)
            k.face([P(cx + x - bw / 2, 0.45, g + bw / 2), P(cx + x + bw / 2, 0.45, g + bw / 2), P(cx + x + bw / 2, zt, g + bw / 2), P(cx + x - bw / 2, zt, g + bw / 2)],
                   'metal', ic, out)
            for s2 in (-1, 1):
                k.face([P(cx + x + s2 * bw / 2, 0.45, g + bw / 2), P(cx + x + s2 * bw / 2, zt, g + bw / 2), P(cx + x + s2 * bw / 2, zt, g - bw / 2),
                        P(cx + x + s2 * bw / 2, 0.45, g - bw / 2)], 'metal', mul(ic, 0.7), P(cx + s2, 0, 0) - P(cx, 0, 0))
            k.face([P(cx + x - bw / 2, 0.45, g + bw / 2), P(cx + x + bw / 2, 0.45, g + bw / 2), P(cx + x, 0.0, g)], 'metal', mul(ic, 0.85), out)
        z = 2.3
        while z < HT_ - 1.0:
            hw = arch_x(z + 0.2, AW, HS, HT_) - 0.05
            if hw > 0.8:
                k.face([P(cx - hw, z - bw / 2, g + bw / 2 + 0.02), P(cx + hw, z - bw / 2, g + bw / 2 + 0.02), P(cx + hw, z + bw / 2, g + bw / 2 + 0.02),
                        P(cx - hw, z + bw / 2, g + bw / 2 + 0.02)], 'metal', mul(ic, 1.05), out)
                k.face([P(cx - hw, z + bw / 2, g + bw / 2 + 0.02), P(cx + hw, z + bw / 2, g + bw / 2 + 0.02), P(cx + hw, z + bw / 2, g - bw / 2),
                        P(cx - hw, z + bw / 2, g - bw / 2)], 'metal', mul(ic, 0.9), (0, 0, 1))
            z += 2.15
    # the threshold
    c = stone_col(rng, 0.9)
    k.face([P(cx - AW / 2, 0.06, d), P(cx + AW / 2, 0.06, d), P(cx + AW / 2, 0.06, -depth), P(cx - AW / 2, 0.06, -depth)], 'stone',
           [mul(c, 0.8), mul(c, 0.8), mul(c, 0.35), mul(c, 0.35)], (0, 0, 1))
    if torches is not None:
        for sg in (-1, 1):
            s, z = cx + sg * (WO / 2 + 1.0), HS + 3.4
            # an iron bracket and a cresset
            k.bar(P(s, z - 1.1, 0.1), P(s, z - 0.2, 0.9), 0.2, 'metal', (0.6, 0.6, 0.62))
            k.obox(P(s, z, 0.9), (0.7, 0.7, 0.5), 'metal', (0.55, 0.55, 0.58), taper=-0.3, bottom=True)
            flame(k, P(s, z + 0.2, 0.9), 0.75, 1.5)
            torches.append((s, z + 0.9, 0.9))


def emit_gate(k, stage, rng, drng, lights=None):
    """The gatehouse, 20 x 20: the same courses as the curtain wall (its faces run on into it), a pointed archway with
    the portcullis down before shut doors on the south, a plainer door to the yard on the north, the walk and both
    rows of battlements."""
    H = WALL_H
    rows = ROWS['wall']
    rh = H / rows
    k.box((-10 + 0.03, -10 + 2.7, 0), (10 - 0.03, 10 - 1.3, H - 0.03), 'stone', mul(CORE, 0.8), skip='BT')
    AW, HS, HT_ = 13.0, 4.0, 10.6
    ring = 1.5
    zs = [i * rh for i in range(8)]                  # the portal's field: seven courses, 12.25
    for sd in 'SN':
        P = side(sd, 10, 10)
        sh = weather(H, seed=11.0 if sd == 'S' else 23.0, lo=0.72)
        w = Wall(P, 20.0, H, rows, rng, half=HALF['wall'], base=1.0, cut_bottom=True)
        w.clear(10 - AW / 2 - ring, 10 + AW / 2 + ring, 0, 7)
        if sd == 'S':
            damage(w, k, P, 20.0, H, stage, drng, breach=False)
            ex, es = drng.choice((1.4, 18.6)), drng.random()
            if stage >= 1:
                w.crack(ex, rows - 1, 2, random.Random(es))
        w.emit(k, sh)
        tl = [] if sd == 'S' else None
        emit_portal(k, P, 10.0, AW, HS, HT_, rng, zs, ring=ring, depth=2.3 if sd == 'S' else 0.9, grille=(sd == 'S'), n=7 if sd == 'S' else 5,
                    shade=sh, torches=tl)
        if tl and lights is not None:
            for s, z, d in tl:
                p = P(s, z, d)
                lights.append((p.x, -p.y, p.z, 1))
    for sd in 'EW':
        P = side(sd, 10, 10)
        plain_ashlar(k, P, 20.0, H, rows, rng, shade=weather(H, seed=5.0, lo=0.72))
    T = plane((-10, -10, H), (1, 0, 0), (0, 1, 0), (0, 0, 1))
    w = Wall(T, 20.0, 20.0, 7, rng, lens=(2.4, 4.0), depth=(0.03, 0.08), bevel=0.08, root=0.5, base=0.97, skew=0.012)
    pts = [(drng.uniform(2, 18), drng.uniform(3, 17)) for _ in range(6)]
    tx, ts = drng.uniform(5, 15), drng.random()
    if stage >= 1:
        pts = pts[:3 * stage]
        w.knock(lambda s, z, c: any(abs(s - a) < 1.0 and abs(z - b) < 1.4 for a, b in pts), 0.22, col=mul(CORE, 0.6))
        w.crack(tx, 6, 0, random.Random(ts), gap=0.09)
    w.emit(k, lambda s, z: mul(WHITE, 0.9 + 0.1 * vnoise(s * 0.4, z * 0.4, 9.0)))
    emit_merlons(k, H, rng, 20.0, -10.0, damaged=stage >= 2)
    kn = K()
    emit_merlons(kn, H, rng, 20.0, -10.0, damaged=False)
    k.merge(kn, rotz(math.pi))
