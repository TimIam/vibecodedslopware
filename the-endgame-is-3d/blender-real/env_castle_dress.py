# The Endgame is 3D, real look, Level 7: what lies about and what dresses the castle: rubble, ruins, the drawbridge,
# the moat's kerbs and fill, the city wall's tops, the ballista, the keep's door and steps, the banner.
# See env_castle.py for the object list.

import math
import random
from mathutils import Vector, Matrix

from env_castle_kit import K, Wall, stone, split, plane, side, drum, lump, moss, flame, weather, plain_ashlar, stone_col, grit_bed, heap
from env_castle_kit import lerp, clamp, smoothstep, mul, mulc, mix, lin, rotz, vnoise, seed_of, pol, wpol, radial, wrap
from env_castle_kit import TAU, SOUTH, MORTAR, CORE, INK, WHITE, ROOM_DARK
from env_castle_blocks import emit_merlons, emit_portal, PARAPET, MERLON, INSET
from env_castle_towers import TOWER_R


# ------------------------------------------------------------------------------------------------ rubble, ruins

def emit_rubble(k, rng, big=False):
    """A pile of fallen stone the boss can shove (r 3): a few big broken blocks, chips between them."""
    n = 7 if big else 5
    s = 1.25 if big else 1.0
    for j in range(n):
        a = j / n * TAU + rng.uniform(-0.4, 0.4)
        r = rng.uniform(0.6, 2.3) * s if j else 0.0
        size = (rng.uniform(1.7, 2.7) * s, rng.uniform(1.5, 2.2) * s, rng.uniform(1.1, 1.9) * s)
        z = size[2] * 0.42 + (1.0 * s if j == 0 else 0)
        lump(k, (r * math.cos(a) * 1.2, r * math.sin(a) * 0.85, z), size, rng, base=rng.choice((0.82, 0.9, 0.96, 1.0)))
    for j in range(4 if big else 3):
        a = rng.uniform(0, TAU)
        r = rng.uniform(1.8, 3.0) * s
        sz = rng.uniform(0.5, 0.9)
        lump(k, (r * math.cos(a) * 1.2, r * math.sin(a) * 0.9, sz * 0.3), (sz * 1.3, sz, sz * 0.7), rng, base=0.9, chip=0.0)


def emit_ruin(k, rng, w, n_stones, stubs=0, timbers=0):
    """The footprint a fallen block or tower leaves: a bed of crushed stone and dust, blocks strewn on it, and (the
    big ones) low stubs of wall at the rim and a couple of beams."""
    grit_bed(k, rng, w + 4, w + 4)
    for j in range(n_stones):
        x, y = rng.uniform(-w / 2 - 0.5, w / 2 + 0.5), rng.uniform(-w / 2 - 0.5, w / 2 + 0.5)
        s = rng.uniform(0.9, 1.9) * (1.25 if w > 20 else 1.0)
        lump(k, (x, y, 0.3 + s * 0.22), (s * 1.3, s, s * 0.7), rng, base=rng.choice((0.82, 0.92, 0.98)), tilt=0.25)
    for j in range(stubs):
        a = rng.uniform(0, TAU)
        x, y = clamp(math.cos(a) * w, -w / 2, w / 2) * 0.92, clamp(math.sin(a) * w, -w / 2, w / 2) * 0.92
        yaw = a + math.pi / 2
        for i in range(3):       # three stones of the bottom course still in their bed
            d = (i - 1) * 2.1
            lump(k, (x + math.cos(yaw) * d, y + math.sin(yaw) * d, 0.75), (2.2, 2.3, rng.uniform(1.3, 2.0)), rng, base=0.96, tilt=0.06, yaw=yaw, chip=0.5)
    for j in range(timbers):
        a = rng.uniform(0, TAU)
        p = Vector((rng.uniform(-w / 4, w / 4), rng.uniform(-w / 4, w / 4), 0.8))
        d = Vector((math.cos(a), math.sin(a), rng.uniform(-0.08, 0.12))) * rng.uniform(3.5, 5.5)
        k.bar(p - d, p + d, 0.8, 'wood', mul(WHITE, rng.uniform(0.55, 0.8)))


def emit_moatfill(k, rng):
    """One 6 x 6 cell of the moat filled with shoved rubble: its top about level with the bank, its body under water."""
    for j in range(6):
        x, y = rng.uniform(-2.1, 2.1), rng.uniform(-2.1, 2.1)
        s = (rng.uniform(2.4, 3.6), rng.uniform(2.2, 3.2), rng.uniform(2.6, 3.6))
        if j == 5:
            a = rng.uniform(0, 3)
            d = Vector((math.cos(a), math.sin(a), 0.2)) * 2.3
            k.bar(Vector((x, y, -0.1)) - d, Vector((x, y, -0.1)) + d, 0.85, 'wood', mul(WHITE, 0.6))
        else:
            lump(k, (x, y, -1.0 + rng.uniform(-0.3, 0.3)), s, rng, base=rng.choice((0.78, 0.86, 0.94)), tilt=0.3)
    k.box((-3, -3, -4.0), (3, 3, -1.2), 'grit', (0.55, 0.55, 0.55), skip='B')


# ------------------------------------------------------------------------------------------------ ground pieces

def emit_drawbridge(k, rng):
    """36 (E-W) x 22 (N-S), deck top 0.7: oak planks running north-south on cross beams, four battens spiked down
    across them, a wheel-guard beam down each side, iron straps, two chains lying slack on the deck, four piles."""
    W, D = 36.0, 22.0
    n = 12
    pw = W / n
    for i in range(n):
        x0, x1 = -W / 2 + i * pw + 0.07, -W / 2 + (i + 1) * pw - 0.07
        c = mul(WHITE, rng.uniform(0.7, 0.98))
        wear = lambda p, c=c: mul(c, (0.82 + 0.18 * vnoise(p.x * 0.3, p.y * 0.35, 3.0)) * (1.0 - 0.12 * smoothstep(7, 0, abs(p.x))))
        ya, yb = -D / 2 + rng.uniform(0, 0.25), D / 2 - rng.uniform(0, 0.25)
        ym = rng.uniform(-3, 3)
        k.face([(x0, ya, 0.7), (x1, ya, 0.7), (x1, ym, 0.72), (x0, ym, 0.72)], 'wood', wear, (0, 0, 1))
        k.face([(x0, ym, 0.72), (x1, ym, 0.72), (x1, yb, 0.7), (x0, yb, 0.7)], 'wood', wear, (0, 0, 1))
        k.face([(x0, ya, 0.1), (x1, ya, 0.1), (x1, ya, 0.7), (x0, ya, 0.7)], 'wood', mul(c, 0.62), (0, -1, 0))
        k.face([(x0, yb, 0.1), (x1, yb, 0.1), (x1, yb, 0.7), (x0, yb, 0.7)], 'wood', mul(c, 0.62), (0, 1, 0))
    # what shows between the planks, and the frame under them
    k.face([(-W / 2, -D / 2 + 0.1, 0.5), (W / 2, -D / 2 + 0.1, 0.5), (W / 2, D / 2 - 0.1, 0.5), (-W / 2, D / 2 - 0.1, 0.5)], 'wood', (0.2, 0.19, 0.19), (0, 0, 1))
    k.box((-W / 2 + 0.3, -D / 2 + 0.25, -1.6), (W / 2 - 0.3, D / 2 - 0.25, 0.5), 'wood', (0.34, 0.33, 0.33), skip='BT')
    for j in range(4):
        y = -D / 2 + 2.5 + j * 5.67
        k.box((-W / 2 + 1.6, y - 0.55, 0.7), (W / 2 - 1.6, y + 0.55, 1.02), 'wood', mul(WHITE, 0.6), skip='B', cols={'T': mul(WHITE, 0.74)})
        for i in range(7):
            x = lerp(-W / 2 + 3.4, W / 2 - 3.4, i / 6)
            k.obox((x, y, 1.1), (0.55, 0.55, 0.22), 'metal', (0.85, 0.85, 0.88), taper=0.4)
    for sx in (-1, 1):
        x = sx * (W / 2 - 0.75)
        k.box((x - 0.75, -D / 2, 0.0), (x + 0.75, D / 2, 1.75), 'wood', mul(WHITE, 0.55), skip='B', cols={'T': mul(WHITE, 0.72)})
        for y in (-D / 2 + 1.2, 0.0, D / 2 - 1.2):      # iron straps over the guard beam
            k.box((x - 0.82, y - 0.3, 0.0), (x + 0.82, y + 0.3, 1.82), 'metal', (0.62, 0.62, 0.66), skip='B')
        xc = sx * (W / 2 - 5.2)
        for j in range(9):       # the chain: links lying flat, then on edge
            y = -D / 2 + 1.4 + j * 2.4 + 0.3 * math.sin(j * 1.7)
            xj = xc + 0.35 * math.sin(j * 0.9 + sx)
            wl, hl = (0.9, 0.16) if j % 2 == 0 else (0.3, 0.5)
            k.obox((xj, y, 1.02 + hl / 2 if j % 2 else 0.82), (wl, 2.0, hl), 'metal', (0.6, 0.6, 0.64), rot=Matrix.Rotation(0.12 * math.sin(j * 2.3), 3, 'Z'), bottom=False)
        k.obox((xc, D / 2 - 0.9, 1.2), (1.1, 1.1, 0.9), 'metal', (0.55, 0.55, 0.58), taper=0.2)      # the ring bolt's plate
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.tube((sx * 14, sy * 6.5, -6.0), (sx * 14, sy * 6.5, 0.4), 1.05, 0.95, 'wood', (0.3, 0.29, 0.29), segs=7, cap=False, col1=(0.42, 0.4, 0.4))


def emit_kerb(k, rng):
    """Moat kerb, 16 long (E-W) x 3 x 1.1: three big dressed stones. Tiled along both banks."""
    xs = [-8.0, -8.0 + rng.uniform(4.6, 6.0), 8.0 - rng.uniform(4.6, 6.0), 8.0]
    T = plane((-8, -1.5, 0.9), (1, 0, 0), (0, 1, 0), (0, 0, 1))
    for a, b in zip(xs, xs[1:]):
        c = stone_col(rng, 0.97)
        stone(k, T, a + 8, b + 8, 0.0, 3.0, 0.2, c, None, 0.2, rng=rng, skew=0.02)
        for sd, y in (('S', -1.5), ('N', 1.5)):
            P = plane((-8, y, 0), (1, 0, 0), (0, 0, 1), (0, -1 if sd == 'S' else 1, 0))
            k.face([P(a + 8, 0, 0), P(b + 8, 0, 0), P(b + 8, 0.9, 0), P(a + 8, 0.9, 0)], 'stone',
                   [mul(c, 0.55), mul(c, 0.55), mul(c, MORTAR + 0.2), mul(c, MORTAR + 0.2)], P.n)


def emit_sidewall(k, rng):
    """The city wall's top down the west edge of the map south of the moat: 5 wide (x) x 53 long (y) x 12, battlements
    on the east (inner) side. Turned half a turn for the east edge."""
    H, L = 12.0, 53.0
    k.box((-2.5 + 0.03, -L / 2 + 0.03, 0), (2.5 - INSET, L / 2 - 0.03, H - 0.03), 'stone', mul(CORE, 0.8), skip='BT')
    PE = plane((2.5, -L / 2, 0), (0, 1, 0), (0, 0, 1), (1, 0, 0))
    sh = weather(H, seed=61.0, lo=0.72)
    w = Wall(PE, L, H, 7, rng, lens=(3.0, 4.6), cut_bottom=True)
    w.clear(L / 2 - 1.05, L / 2 + 1.05, 3, 6)
    from env_castle_blocks import loop
    loop(k, PE, L / 2, 3 * H / 7, 6 * H / 7, rng, zs=[r * H / 7 for r in (3, 4, 5, 6)], cross=4.9 * H / 7, shade=sh)
    w.emit(k, sh)
    PS = plane((-2.5, -L / 2, 0), (1, 0, 0), (0, 0, 1), (0, -1, 0))
    Wall(PS, 5.0, H, 7, rng, lens=(2.2, 3.0), cut_bottom=True).emit(k, sh)
    plain_ashlar(k, plane((-2.5, L / 2, 0), (0, -1, 0), (0, 0, 1), (-1, 0, 0)), L, H, 6, rng, base=0.9)
    plain_ashlar(k, plane((2.5, L / 2, 0), (-1, 0, 0), (0, 0, 1), (0, 1, 0)), 5.0, H, 6, rng, base=0.9)
    T = plane((2.5, -L / 2, H), (0, 1, 0), (-1, 0, 0), (0, 0, 1))
    Wall(T, L, 5.0, 2, rng, lens=(2.6, 4.2), depth=(0.03, 0.08), bevel=0.08, root=0.5, base=0.97, skew=0.012).emit(
        k, lambda s, z: mul(WHITE, 0.9 + 0.1 * vnoise(s * 0.4, z * 0.4, 9.0)))
    km = K()
    emit_merlons(km, H, rng, L, -2.5, n=9, lens=(3.0, 4.6))
    k.merge(km, rotz(math.pi / 2))


def emit_keep_steps(k, rng):
    """Three shallow steps, 22 wide, 7.5 deep, 1.8 high, worn in the middle. Origin on the ground at the keep's south
    face (the plane y = 0). The king stands here."""
    for i in range(3):
        hw = 11 - i * 1.0
        d = 7.5 - i * 2.4
        z0, z1 = i * 0.6, (i + 1) * 0.6
        T = plane((-hw, -d, z1 - 0.06), (1, 0, 0), (0, 1, 0), (0, 0, 1))
        wear = lambda s, z, hw=hw: mul(WHITE, 1.0 - 0.1 * smoothstep(5.0, 0.0, abs(s - hw)))
        Wall(T, hw * 2, 2.4 if i < 2 else d, 1, rng, lens=(3.6, 5.2), depth=(0.05, 0.08), bevel=0.09, root=0.55).emit(k, wear)
        F = plane((-hw, -d, 0), (1, 0, 0), (0, 0, 1), (0, -1, 0))
        Wall(F, hw * 2, 0.6 - 0.06, 1, rng, z0=z0, lens=(3.6, 5.2), depth=(0.02, 0.05), bevel=0.07, root=0.6, base=0.9, cut_bottom=True,
             cut_top=True).emit(k, None)
        c = stone_col(rng, 0.85)
        for sx in (-1, 1):
            k.face([(sx * hw, -d, z0), (sx * hw, -0.05, z0), (sx * hw, -0.05, z1), (sx * hw, -d, z1)], 'stone', mul(c, 0.8), (sx, 0, 0))
        if i < 2:
            # what the next step stands on
            k.face([(-hw, -d + 2.4, z1 - 0.02), (hw, -d + 2.4, z1 - 0.02), (hw, -0.05, z1 - 0.02), (-hw, -0.05, z1 - 0.02)], 'stone', mul(c, 0.6), (0, 0, 1))


def cloth(k, x0, x1, top, h, yf, rng, nx=8, nz=10, tail=3.6, fold=0.32, mat='cloth_red', back=True, seed=0.0):
    """A hanging banner between x0 and x1 from z = top down h, swallow-tailed: its folds run down it and open out
    towards the foot. yf(x, z) -> the plane it hangs in. Returns surf(x, z) -> point (to lay a device on it)."""
    w = x1 - x0
    xm = (x0 + x1) / 2

    def surf(x, z):
        u = (x - x0) / w
        v = clamp((top - z) / h, 0, 1.3)
        dy = fold * math.sin(u * math.pi * 3 + seed) * (0.25 + 0.75 * v) + 0.45 * math.sin(u * math.pi) * (0.2 + 0.8 * v) + 0.18 * v * math.sin(v * 4.0 + seed)
        return Vector((x, yf(x, z) - 0.12 - dy, z))

    def pt(i, j):
        x = lerp(x0, x1, i / nx)
        z = top - j / nz * h
        if j == nz:
            z -= tail * abs(i / nx - 0.5) * 2 - tail * 0.5
        return surf(x, z)

    def nrm(p):
        e = 0.2
        a = surf(p.x + e, p.z) - surf(p.x - e, p.z)
        b = surf(p.x, p.z + e) - surf(p.x, p.z - e)
        n = a.cross(b)
        if n.y > 0:
            n = -n
        return n.normalized()
    for i in range(nx):
        for j in range(nz):
            pts = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)]
            cols = []
            for p in pts:
                u = (p.x - x0) / w
                v = (top - p.z) / h
                crease = 0.5 + 0.5 * math.cos(u * math.pi * 3 + seed)          # darker down in the folds
                cols.append(mul(WHITE, (0.74 + 0.26 * crease) * lerp(1.0, 0.84, clamp(v)) * (0.94 + 0.06 * vnoise(p.x, p.z * 0.4, seed))))
            k.face(pts, mat, cols, (0, -1, 0), normals=nrm)
            if back:
                k.face([p + Vector((0, 0.07, 0)) for p in pts], mat, [mul(c, 0.5) for c in cols], (0, 1, 0))
    return surf


def crown(k, surf, cx, cz, s=1.0, mat='gold'):
    """The king's device: a crown, laid on a cloth."""
    def P(x, z):
        return surf(cx + x * s, cz + z * s) + Vector((0, -0.07, 0))
    k.face([P(-2.1, -1.3), P(2.1, -1.3), P(2.3, 0.2), P(-2.3, 0.2)], mat, WHITE, (0, -1, 0))
    for x in (-1.85, 0, 1.85):
        k.face([P(x - 0.75, 0.2), P(x + 0.75, 0.2), P(x, 1.9)], mat, WHITE, (0, -1, 0))
    k.face([P(-2.3, -1.9), P(2.3, -1.9), P(2.1, -1.5), P(-2.1, -1.5)], mat, mul(WHITE, 0.85), (0, -1, 0))


def gold_ball(k, ctr, r, mat='gold'):
    ctr = Vector(ctr)
    ring = [ctr + Vector((0, math.cos(i / 6 * TAU) * r, math.sin(i / 6 * TAU) * r)) for i in range(6)]
    for i in range(6):
        j = (i + 1) % 6
        for sg in (-1, 1):
            tip = ctr + Vector((sg * r, 0, 0))
            k.face([ring[i], ring[j], tip], mat, WHITE, (ring[i] + ring[j]) / 2 - ctr + Vector((sg * r * 0.5, 0, 0)), normals=lambda p: p - ctr)


def emit_banner(k, rng, R=TOWER_R, top=29.0, w=8.5, h=17.0):
    """A red banner with a gold crown on a tower's south face, hung from a pole on two iron brackets. Origin: the
    tower's centre on the ground (so it turns with the tower)."""
    y = -(R + 1.25)
    k.tube((-w / 2 - 1.0, y, top + 0.3), (w / 2 + 1.0, y, top + 0.3), 0.3, 0.3, 'wood', mul(WHITE, 0.7), segs=7, cap=False)
    for sx in (-1, 1):
        gold_ball(k, (sx * (w / 2 + 1.2), y, top + 0.3), 0.5)
        k.bar((sx * (w / 2 + 0.5), y, top + 0.3), (sx * (w / 2 + 0.5), -(R - 0.6), top + 0.3), 0.28, 'metal', (0.6, 0.6, 0.62))
        k.bar((sx * (w / 2 + 0.5), y + 0.2, top + 0.2), (sx * (w / 2 + 0.5), -(R - 0.2), top - 1.3), 0.2, 'metal', (0.55, 0.55, 0.58))
    surf = cloth(k, -w / 2, w / 2, top + 0.25, h + 0.25, lambda x, z: y - 0.2, rng, seed=0.7)
    crown(k, surf, 0.0, top - h * 0.42)
    # the hem: a band of gold above the tails
    for i in range(8):
        xa, xb = lerp(-w / 2, w / 2, i / 8), lerp(-w / 2, w / 2, (i + 1) / 8)
        za = top - h * 0.86
        o = Vector((0, -0.05, 0))
        k.face([surf(xa, za) + o, surf(xb, za) + o, surf(xb, za + 0.5) + o, surf(xa, za + 0.5) + o], 'gold', mul(WHITE, 0.9), (0, -1, 0))


def emit_ballista(k, rng):
    """A ballista for a tower top, about 9 long, facing +X: a stock on a swivel post over a cross-shaped foot, a
    bow of two arms, its cord drawn back, a bolt in the slide, a windlass."""
    W_ = lambda f: mul(WHITE, f)
    for a in (0.0, math.pi / 2):
        d = Vector((math.cos(a), math.sin(a), 0)) * (2.6 if a == 0 else 2.0)
        k.bar(Vector((0, 0, 0.25)) - d, Vector((0, 0, 0.25)) + d, 0.55, 'wood', W_(0.62), h=0.5)
    k.tube((0, 0, 0.4), (0, 0, 1.5), 0.5, 0.42, 'wood', W_(0.66), segs=6, cap=False)
    for sg in (-1, 1):
        k.bar((0, sg * 0.3, 0.5), (0, sg * 1.5, 0.3), 0.26, 'wood', W_(0.55))
    k.bar((-3.6, 0, 1.75), (4.3, 0, 1.75), 1.0, 'wood', W_(0.8), h=0.6)              # the stock
    k.bar((-2.9, 0, 2.12), (4.5, 0, 2.12), 0.42, 'wood', W_(0.6), h=0.16)            # the slide
    for sg in (-1, 1):
        k.bar((3.7, sg * 0.4, 1.8), (2.9, sg * 2.6, 1.9), 0.5, 'wood', W_(0.88), h=0.46)
        k.bar((2.9, sg * 2.6, 1.9), (1.9, sg * 4.6, 1.95), 0.36, 'wood', W_(0.92), h=0.34)
        k.bar((1.95, sg * 4.55, 1.95), (-2.5, sg * 0.12, 2.25), 0.1, 'metal', (0.7, 0.68, 0.6))   # the cord
        k.box((3.3, sg * 0.75 - 0.3, 1.45), (4.1, sg * 0.75 + 0.3, 2.15), 'metal', (0.6, 0.6, 0.63))
    k.bar((-2.3, 0, 2.3), (4.7, 0, 2.3), 0.16, 'wood', W_(0.5))                      # the bolt
    for a in (0, math.pi / 2):
        d = Vector((0, math.cos(a), math.sin(a))) * 0.42
        k.face([Vector((4.6, 0, 2.3)) - d, Vector((4.6, 0, 2.3)) + d, (6.0, 0, 2.3)], 'metal', (0.95, 0.95, 1.0), Vector((0, -math.sin(a), math.cos(a))))
        k.face([Vector((4.6, 0, 2.3)) + d, Vector((4.6, 0, 2.3)) - d, (6.0, 0, 2.3)], 'metal', (0.85, 0.85, 0.9), Vector((0, math.sin(a), -math.cos(a))))
    k.tube((-3.2, -1.0, 1.9), (-3.2, 1.0, 1.9), 0.32, 0.32, 'wood', W_(0.58), segs=6)
    for sg in (-1, 1):
        k.bar((-3.2, sg * 1.1, 1.3), (-3.2, sg * 1.1, 2.5), 0.14, 'metal', (0.6, 0.6, 0.63))


def emit_keep_door(k, rng, lights=None):
    """The keep's doorway, a frontispiece in relief for its south face (the plane y = 0, origin on the ground): a
    pointed arch of oak doors in a frame of dressed stone, a gilt crown over it, a torch each side, and two long
    banners of the king's colours."""
    P = plane((-6, -0.5, 0), (1, 0, 0), (0, 0, 1), (0, -1, 0))
    AW, HS, HT_ = 8.0, 4.5, 10.0
    ring = 1.3
    zs = [0.0, 2.25, 4.5, 6.4, 8.3, 10.2, 11.7]
    emit_portal(k, P, 6.0, AW, HS, HT_, rng, zs, ring=ring, depth=0.22, grille=False, n=5, plank_n=6, door_depth=0.2)
    WO = AW + 2 * ring
    c = stone_col(rng, 0.95)
    for sx in (-1, 1):
        x = sx * WO / 2
        k.face([(x, -0.5, 0), (x, 0.0, 0), (x, 0.0, zs[-1]), (x, -0.5, zs[-1])], 'stone', mul(c, 0.6), (sx, 0, 0))
    # a drip mould over it
    k.box((-WO / 2 - 0.3, -0.95, zs[-1]), (WO / 2 + 0.3, 0.0, zs[-1] + 0.55), 'stone', mul(c, 0.95), skip='N', cols={'B': mul(c, 0.5)})
    # the crown over the arch
    flat = lambda x, z: Vector((x, -0.74, z))
    crown(k, flat, 0.0, 11.05, s=0.42)
    # torches
    for sx in (-1, 1):
        s, z = 6.0 + sx * (WO / 2 + 1.5), 7.4
        k.bar(P(s, z - 1.1, -0.4), P(s, z - 0.2, 0.5), 0.2, 'metal', (0.6, 0.6, 0.62))
        k.obox(P(s, z, 0.5), (0.7, 0.7, 0.5), 'metal', (0.55, 0.55, 0.58), taper=-0.3, bottom=True)
        flame(k, P(s, z + 0.2, 0.5), 0.7, 1.4)
        if lights is not None:
            p = P(s, z + 0.9, 0.5)
            lights.append((p.x, -p.y, p.z, 1))
    # two long banners either side
    for sx in (-1, 1):
        x = sx * 9.5
        k.tube((x - 2.3, -0.75, 17.5), (x + 2.3, -0.75, 17.5), 0.26, 0.26, 'wood', mul(WHITE, 0.7), segs=6)
        for e in (-1, 1):
            k.bar((x + e * 2.0, -0.75, 17.5), (x + e * 2.0, -0.05, 17.5), 0.2, 'metal', (0.6, 0.6, 0.62))
        surf = cloth(k, x - 1.8, x + 1.8, 17.4, 9.2, lambda xx, z: -0.6, rng, nx=4, nz=6, tail=1.6, fold=0.14, back=False, seed=sx * 1.3)
        crown(k, surf, x, 12.9, s=0.5)

