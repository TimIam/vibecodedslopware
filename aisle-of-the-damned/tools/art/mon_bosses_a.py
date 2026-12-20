"""Dungeon bosses, set A (see monsters.py): the Rotting Root King (Root Cellar), Mother Mycel (Fungal Deeps)
and Old Freezerburn (Freezer Aisle). Built at real size. The game camera sits at (+X, -Y, up) and looks 44
degrees down, so faces lean back to look up at it and the props go on the front and the model's left (+X)."""
import math, random
from monlib import *
from monlib import _rotm, _align
from mathutils import Vector, Matrix, Euler, Quaternion
from mon_folk import basis, price_tag, tufts
from mon_things import blade, crystal, orb

rad = math.radians
import os
DEBUG = bool(os.environ.get('AOTD_BOSS_DEBUG'))        # prints floor-contact reports while building


# ------------------------------------------------------------------ helpers

class Blob:
    """A tilted ellipsoid you can put things on: at(az, el, out) -> (point, outward normal).
    az 0 = front (-Y), + toward +X (the model's left); el = degrees above the equator."""

    def __init__(self, c, r, rot=(0, 0, 0)):
        self.c = V(c).copy(); self.r = V(r).copy(); self.rot = rot; self.R = _rotm(rot)

    def at(self, az, el, out=0.0):
        a, e = rad(az), rad(el)
        u = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
        p = Vector((self.r.x * u.x, self.r.y * u.y, self.r.z * u.z))
        n = self.R @ Vector((u.x / self.r.x, u.y / self.r.y, u.z / self.r.z)).normalized()
        return self.c + self.R @ p + n * out, n

    def frame(self, az, el, out=0.0, roll=0.0):
        """Point and a rotation whose Z is the normal, Y runs up the surface, X across it."""
        p, n = self.at(az, el, out)
        up = self.R @ Vector((0, 0, 1))
        x = up.cross(n)
        if x.length < 1e-4:
            x = Vector((1, 0, 0))
        M = basis(n, x)
        if roll:
            M = M @ Matrix.Rotation(rad(roll), 3, 'Z')
        return p, M


def ribbon(m, pts, nrms, widths, thick, col, bone, mat='matte', thr=40):
    """Flat diamond-section strip lying on a surface: pts with their surface normals; width 0 closes an end."""
    pts = [V(p) for p in pts]
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(pts):
        tan = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        n = V(nrms[i]).normalized()
        s = n.cross(tan)
        if s.length < 1e-5:
            s = tan.orthogonal()
        s.normalize()
        w = widths[i]
        if w <= 1e-6:
            rings.append([bm.verts.new(p)])
        else:
            rings.append([bm.verts.new(p + s * w), bm.verts.new(p + n * thick), bm.verts.new(p - s * w), bm.verts.new(p - n * thick)])
    for a, b in zip(rings, rings[1:]):
        if len(a) == 1 and len(b) == 1:
            continue
        for k in range(4):
            k2 = (k + 1) % 4
            if len(a) == 1:
                bm.faces.new((a[0], b[k], b[k2]))
            elif len(b) == 1:
                bm.faces.new((a[k], a[k2], b[0]))
            else:
                bm.faces.new((a[k], a[k2], b[k2], b[k]))
    if len(rings[0]) == 4:
        bm.faces.new(rings[0][::-1])
    if len(rings[-1]) == 4:
        bm.faces.new(rings[-1])
    return m._add(bm, col, bone, mat, None, thr)


def crack(m, B, path, w, glow, dark_col, bone, lift=0.012):
    """Glowing jagged crack across a Blob: path = [(az, el), ...]. A dark lip with a glowing core."""
    n = len(path)
    P1 = [B.at(a, e, lift) for a, e in path]
    P2 = [B.at(a, e, lift + 0.02) for a, e in path]
    ws = [0.0 if i in (0, n - 1) else w * (1.0 if i % 2 else 0.7) for i in range(n)]
    ribbon(m, [p for p, _ in P1], [q for _, q in P1], [x * 2.1 + (0.02 if x else 0) for x in ws], 0.02, dark_col, bone)
    ribbon(m, [p for p, _ in P2], [q for _, q in P2], ws, 0.02, glow, bone, mat='glow')


def patch(m, fn, ns, nv, col, bone, mat='matte', depth=0.08, thr=180):
    """Curved shell on a surface: fn(s, v) -> (point, normal) for s, v in 0..1; closed, `depth` thick inward."""
    bm = bmesh.new()
    top = [[None] * (nv + 1) for _ in range(ns + 1)]; bot = [[None] * (nv + 1) for _ in range(ns + 1)]
    for i in range(ns + 1):
        for j in range(nv + 1):
            p, n = fn(i / ns, j / nv)
            top[i][j] = bm.verts.new(p); bot[i][j] = bm.verts.new(p - n * depth)
    for i in range(ns):
        for j in range(nv):
            bm.faces.new((top[i][j], top[i + 1][j], top[i + 1][j + 1], top[i][j + 1]))
            bm.faces.new((bot[i][j], bot[i][j + 1], bot[i + 1][j + 1], bot[i + 1][j]))
        bm.faces.new((top[i][0], bot[i][0], bot[i + 1][0], top[i + 1][0]))
        bm.faces.new((top[i][nv], top[i + 1][nv], bot[i + 1][nv], bot[i][nv]))
    for j in range(nv):
        bm.faces.new((top[0][j], top[0][j + 1], bot[0][j + 1], bot[0][j]))
        bm.faces.new((top[ns][j], bot[ns][j], bot[ns][j + 1], top[ns][j + 1]))
    return m._add(bm, col, bone, mat, None, thr)


def rootlet(m, p, d, L, r, col, bone, curl=(0, 0, 0), n=4):
    """Thin hanging root / hair / icicle: crisp, three points, tapering to a tip."""
    p, d = V(p), V(d).normalized()
    q = p + d * L * 0.55 + V(curl) * L * 0.3
    e = p + d * L + V(curl) * L
    return m.tube([p - d * r, q, e], [r, r * 0.62, r * 0.1], col, bone, fuse=None, n=n, sub=2)


def lift(az, deg, twist=0.0):
    """Pose rotation that raises (deg > 0) something pointing out along azimuth az (0 = front, + toward +X)."""
    a = rad(az); dx, dy = math.sin(a), -math.cos(a)
    return (deg * dy, -deg * dx, twist)


def aim(a, b, d, roll=0.0):
    """World rotation that turns the rest direction a->b to point along d."""
    v = (V(b) - V(a)).normalized(); d = V(d).normalized()
    R = v.rotation_difference(d).to_matrix()
    if roll:
        R = Matrix.Rotation(rad(roll), 3, d) @ R
    return R


def settle(m, targets, report=None):
    """Final-pose solver for death clips. targets: {bone: (world pivot position or None, world rotation or None)}
    (None = stay attached to the parent / keep the parent's rotation). Bones not listed ride their parent.
    Returns {bone: (local loc, local euler degrees)} to blend toward. report='name' prints how low each bone's
    geometry ends up (MONDBG lines), to check that the corpse rests on the floor."""
    order = []

    def visit(b):
        if b in order:
            return
        par = m.bones[b][1]
        if par:
            visit(par)
        order.append(b)
    for b in m.bones:
        visit(b)
    fin, local = {}, {}
    for b in order:
        hd, par = m.bones[b]
        if par is None:
            fin[b] = (hd.copy(), Matrix.Identity(3)); continue
        pp, pr = fin[par]
        rest = hd - m.bones[par][0]
        if b in targets:
            pos, rot = targets[b][0], targets[b][1]
            wr = pr if rot is None else _rotm(rot)
            wp = pp + pr @ rest if pos is None else V(pos)
            lr = pr.inverted() @ wr
            loc = pr.inverted() @ (wp - pp) - rest
            e = lr.to_euler('XYZ')
            local[b] = (loc, (math.degrees(e.x), math.degrees(e.y), math.degrees(e.z)), lr.to_quaternion())
            fin[b] = (wp, wr)
        else:
            fin[b] = (pp + pr @ rest, pr)
    if report:
        lo = {}
        for pc in m.pieces:
            b = pc['bone']; wp, wr = fin[b]; hd = m.bones[b][0]
            z = min((wp + wr @ (v - hd)).z for v in pc['v'])
            lo[b] = min(lo.get(b, 9e9), z)
        print("MONDBG %s rest: " % report + "  ".join("%s %.2f" % (b, z) for b, z in sorted(lo.items(), key=lambda kv: kv[1])))
    return local


def toward(local, b, a, hop=0.0):
    """Blend bone b toward its settle() pose: a = 0..1 (gravity on the way down, the turn takes the short way round)."""
    loc, e, q = local[b]
    r = Quaternion().slerp(q, max(0.0, min(1.0, a))).to_euler('XYZ')
    return P(loc=(loc.x * a, loc.y * a, loc.z * (a * a if loc.z < 0 else a) + hop), rot=(math.degrees(r.x), math.degrees(r.y), math.degrees(r.z)))


def via(localA, localB, b, a1, a2, hop=0.0):
    """Two-stage blend: toward the settle() pose in localA by a1, then on to the one in localB by a2."""
    la, _, qa = localA[b]; lb, _, qb = localB[b]
    a1 = max(0.0, min(1.0, a1)); a2 = max(0.0, min(1.0, a2))
    r = Quaternion().slerp(qa, a1).slerp(qb, a2).to_euler('XYZ')
    loc = (la * a1).lerp(lb, a2)
    return P(loc=(loc.x, loc.y, loc.z + hop), rot=(math.degrees(r.x), math.degrees(r.y), math.degrees(r.z)))


def plus(a, b):
    """Add two bone poses (loc and rot add, scale multiplies)."""
    return merge({'x': a}, {'x': b})['x']


def floor_check(m, checks, limit=-0.04):
    """Debug: print (MONDBG) which bones' geometry dips under the floor at given clip times.
    checks = [(clip, t), ...]. Uses the unfused pieces, so it is a close estimate of the skinned mesh."""
    for clip, t in checks:
        pose = m.pose_at(clip, t)
        W = {}

        def world(b):
            if b in W:
                return W[b]
            hd, par = m.bones[b]
            v = pose.get(b) or P()
            Rl = Euler((rad(v[3]), rad(v[4]), rad(v[5])), 'XYZ').to_matrix() @ Matrix.Diagonal(V(v[6:9]))
            if par is None:
                W[b] = (hd + V(v[0:3]), Rl)
            else:
                pp, pr = world(par)
                W[b] = (pp + pr @ (hd - m.bones[par][0] + V(v[0:3])), pr @ Rl)
            return W[b]
        lo = {}
        for pc in m.pieces:
            b = pc['bone']; wp, wr = world(b); hd = m.bones[b][0]
            z = min((wp + wr @ (v - hd)).z for v in pc['v'])
            lo[b] = min(lo.get(b, 9e9), z)
        bad = sorted(((z, b) for b, z in lo.items() if z < limit))
        print("MONDBG %s %s@%.2f low: %s" % (m.name, clip, t, "  ".join("%s %.2f" % (b, z) for z, b in bad) or "ok (min %.2f)" % min(lo.values())))


def burst(m, p, M, r, col, bone, points=12, inner=0.8, th=0.02, mat='matte'):
    """Starburst sticker: p centre, M a rotation whose Z is the surface normal."""
    pts = []
    for k in range(points * 2):
        a = math.tau * k / (points * 2)
        rr = r if k % 2 == 0 else r * inner
        pts.append(V(p) + M @ Vector((rr * math.cos(a), rr * math.sin(a), 0)))
    return m.fin(pts, th, col, bone, mat=mat)


def label(m, p, M, w, h, col, bone, bars=(), th=0.014, bevel=0.0):
    """Flat label on a surface with ink bars: bars = [(x, y, w, h, colour)] in label units (-0.5..0.5)."""
    p = V(p)
    m.box(p, (w, h, th), col, bone, rot=M, bevel=bevel)
    for (x, y, bw, bh, c) in bars:
        m.box(p + M @ Vector((x * w, y * h, th * 0.5)), (bw * w, bh * h, th * 0.6), c, bone, rot=M)


# ------------------------------------------------------------------ boss_root_king
# The Rotting Root King: a giant rotting turnip that is mostly face. Deep glowing eyes, a wide maw of root
# fangs with a working jaw, a battered gold crown grown over by beet leaves, a beard and cape of rootlets,
# two root arms with club fists, and a skirt of thick roots it drags itself along on. Reduced to clear.

@model('boss_root_king', tris=22000, size=3.9)
def boss_root_king(m):
    ROT = C('#643059'); ROTD = C('#2c1530'); PUR = C('#a2508e'); CRM = C('#ecdcae'); CRMD = C('#b89866')
    ROOT = C('#aa865a'); ROOTD = C('#4c3524'); BARK = C('#7b5a3c'); LEAF = C('#5ea636'); LEAFD = C('#32702c'); WILT = C('#b4a43c'); STEM = C('#b23a68')
    GLOW = C('#b4ff3c'); THROAT = C('#4f9a1e'); MOUTH = C('#1a0a16'); FANG = C('#efe2a8'); MOULD = C('#a9d2bc')
    m.noise = 0.1
    B = Blob((0, 0.1, 2.02), (1.1, 1.0, 1.06), (-10, 0, 0))
    O = V((0, 0.1, 0))
    Tc = B.at(0, 90)[0] + V((0, 0, -0.03))
    # ---- skeleton
    m.bone('body', (0, 0.1, 1.0))
    m.bone('jaw', (0, -0.42, 1.84), 'body')
    m.bone('beard', (0, -0.8, 1.2), 'jaw')
    EYES = []
    for sx, nm in ((1, 'eyeL'), (-1, 'eyeR')):
        p, n = B.at(sx * 27, 23)
        m.bone(nm, p, 'body'); EYES.append((sx, nm, p, n))
    SH = {1: V((0.86, -0.08, 2.3)), -1: V((-0.86, -0.08, 2.3))}
    EL = {1: V((1.26, -0.42, 1.52)), -1: V((-1.26, -0.42, 1.52))}
    FI = {1: V((0.95, -1.1, 0.47)), -1: V((-0.98, -1.12, 0.52))}
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, SH[sx], 'body'); m.bone('fore' + nm, EL[sx], 'arm' + nm)
    for nm in ('leafF', 'leafL', 'leafR', 'leafB'):
        m.bone(nm, Tc, 'body')
    m.bone('crown', Tc, 'body')
    m.bone('tag', Tc + V((0.52, -0.42, 0.06)), 'crown')
    m.bone('cape', B.at(180, 35)[0], 'body')
    RT = [(0, 0, 0.84), (1, 62, 1.0), (2, 122, 0.95), (3, 182, 1.02), (4, 240, 0.94), (5, 298, 1.0)]     # index, azimuth, reach
    RA, RB, RTIP = {}, {}, {}
    for i, az, L in RT:
        d = V((math.sin(rad(az)), -math.cos(rad(az)), 0))
        RA[i] = O + d * 0.42 + V((0, 0, 0.84)); RB[i] = O + d * 1.16 * L + V((0, 0, 0.3)); RTIP[i] = O + d * 1.78 * L + V((0, 0, 0.2))
        m.bone('r%da' % i, RA[i], 'body'); m.bone('r%db' % i, RB[i], 'r%da' % i)

    # ---- the bulb
    m.ell(B.c, B.r, ROT, 'body', rot=B.rot, sub=3)
    m.ell((0, 0.14, 1.28), (0.84, 0.8, 0.62), CRM, 'body')
    m.ell(Tc + V((0, 0, -0.08)), (0.6, 0.56, 0.24), ROT, 'body')
    m.cap(Tc + V((0, 0.12, -0.05)), Tc + V((0, 0.12, 0.34)), 0.2, 0.15, STEM, 'body')              # neck of the leaf bunch
    m.ell(O + V((0, 0, 0.84)), (0.78, 0.76, 0.5), CRMD, 'body')
    for sx in (1, -1):                                                        # cheeks and brow bone
        p, n = B.at(sx * 46, 2, -0.1)
        m.ell(p, (0.3, 0.26, 0.26), ROT, 'body')
        p, n = B.at(sx * 30, 40, -0.07)
        m.ell(p, (0.4, 0.22, 0.2), ROT, 'body', rot=(0, sx * 20, sx * -12))
    p, n = B.at(0, 11, 0.0)
    m.ell(p, (0.17, 0.17, 0.2), ROT, 'body')                                  # knobbly nose stub
    m.cap(p, p + V((0.05, -0.22, -0.05)), 0.12, 0.07, ROT, 'body')
    for (az, el, r) in ((100, -8, 0.2), (-112, 10, 0.24), (150, 44, 0.2), (-65, 50, 0.17), (205, -5, 0.22)):    # burls
        p, n = B.at(az, el, -0.05)
        m.ell(p, r, ROT, 'body')
    # mouth: upper lip ridge (fused), dark interior shell, a lower jaw that really opens
    AZM = 55
    el_u = lambda s: 3 - 13 * s * s
    el_l = lambda s: -29 + 19 * s * s
    el_b = lambda s: -56 + 46 * s * s
    m.tube([B.at(AZM * s, el_u(s) + 5, 0.02)[0] for s in (-1.08, -0.7, -0.35, 0, 0.35, 0.7, 1.08)], [0.08, 0.13, 0.14, 0.15, 0.14, 0.13, 0.08], ROT, 'body')

    def mouth_fn(s, v):
        s = (s * 2 - 1) * 0.985
        return B.at(AZM * s, el_u(s) + (el_b(s) - el_u(s)) * v, 0.03)
    patch(m, mouth_fn, 14, 6, MOUTH, 'body', depth=0.12)

    def throat_fn(s, v):
        s = (s * 2 - 1) * 0.3
        return B.at(AZM * s, -10 - 40 * s * s + (-13 + 80 * s * s) * v, 0.045)
    patch(m, throat_fn, 6, 3, THROAT, 'body', mat='glow', depth=0.03)

    def gullet_fn(s, v):
        s = (s * 2 - 1) * 0.13
        return B.at(AZM * s, -13 - 150 * s * s + (-7 + 300 * s * s) * v, 0.06)
    patch(m, gullet_fn, 4, 2, GLOW, 'body', mat='glow', depth=0.03)
    m.tube([B.at(AZM * s, el_l(s) - 10, 0.1)[0] for s in (-1.05, -0.7, -0.35, 0, 0.35, 0.7, 1.05)], [0.09, 0.16, 0.19, 0.2, 0.19, 0.16, 0.09], CRM, 'jaw', fuse='j')
    m.ell(B.at(0, -50, -0.1)[0], (0.62, 0.3, 0.32), CRM, 'jaw', fuse='j')
    m.ell(B.at(0, -62, 0.02)[0], (0.3, 0.24, 0.2), CRM, 'jaw', fuse='j')              # chin knob
    # fangs: root teeth, crooked
    rnd = random.Random(11)
    for i in range(9):
        s = -0.86 + 1.72 * i / 8
        p, n = B.at(AZM * s, el_u(s) + 1, 0.1)
        q = B.at(AZM * s + rnd.uniform(-3, 3), el_u(s) - 22, 0.2)[0]
        L = (0.36 if i in (2, 6) else 0.2 + 0.1 * rnd.random())
        d = (q - p).normalized()
        m.cone(p - d * 0.06, p + d * L, 0.085 if i in (2, 6) else 0.07, 0.0, FANG, 'body', n=5, mat='gloss')
    for i in range(8):
        s = -0.8 + 1.6 * i / 7
        p, n = B.at(AZM * s, el_l(s) - 4, 0.24)
        q = B.at(AZM * s + rnd.uniform(-3, 3), el_l(s) + 18, 0.3)[0]
        L = (0.4 if i in (1, 6) else 0.17 + 0.1 * rnd.random())
        d = (q - p).normalized()
        m.cone(p - d * 0.08, p + d * L, 0.09 if i in (1, 6) else 0.065, 0.0, FANG, 'jaw', n=5, mat='gloss')
    # eyes: deep sockets, glow, heavy angry brows
    for sx, nm, p, n in EYES:
        ps, M = B.frame(sx * 27, 23, -0.03)
        m.ell(ps, (0.3, 0.25, 0.1), MOUTH, 'body', rot=M, fuse=None, sub=2)
        m.eye(p + n * 0.05, 0.16, n + V((0, -0.1, 0.25)), nm, glow=GLOW)
        pb, Mb = B.frame(sx * 30, 38, 0.06, roll=sx * 24)
        m.ell(pb, (0.37, 0.13, 0.13), ROTD, 'body', rot=Mb, fuse=None, sub=2)
    # ---- colour
    m.paint((0, -0.1, 1.05), (1.25, 1.3, 1.0), CRM, 1.0, hard=0.72)                   # cream lower half
    m.paint((0, -0.75, 1.75), (0.9, 0.5, 0.6), light(CRM, 0.25), 0.7)                  # pale round the mouth
    m.paint(Tc, (0.7, 0.66, 0.36), ROTD, 0.6)                                          # dark rot at the crown
    m.paint(B.at(0, 48, 0)[0], (0.55, 0.4, 0.4), PUR, 0.6)
    for sx in (1, -1):
        m.paint(B.at(sx * 50, 6, 0)[0], (0.36, 0.36, 0.36), PUR, 0.65)
        m.paint(B.at(sx * 27, 23, 0)[0], (0.42, 0.3, 0.36), ROTD, 0.7)                 # dark round the eyes
    for (az, el, r) in ((120, 20, 0.4), (-95, -12, 0.45), (170, 50, 0.4), (215, 0, 0.5), (75, -30, 0.3), (-140, 30, 0.35)):
        m.paint(B.at(az, el, 0)[0], (r, r, r), ROTD, 0.85)                             # rot blotches
    for (az, el, r) in ((34, -48, 0.2), (-44, -52, 0.24), (100, -42, 0.26), (-112, -36, 0.24), (178, -42, 0.3), (68, -58, 0.16)):
        m.paint(B.at(az, el, 0)[0], (r, r, r), mix(CRMD, ROT, 0.4), 0.7)                # bruises on the pale flesh
    m.paint(O + V((0, 0, 0.5)), (1.0, 1.0, 0.5), ROOT, 0.8)
    m.paint(O, (2.6, 2.6, 0.22), ROOTD, 0.7)
    # glowing cracks
    for path in ([(5, 30), (-3, 43), (7, 52), (0, 62), (9, 72)],
                 [(47, 9), (57, 15), (64, 6), (74, 12), (81, 2), (92, 8)],
                 [(-50, -4), (-62, 5), (-70, -5), (-84, 2)],
                 [(150, 30), (165, 20), (172, 34), (190, 24), (200, 36)],
                 [(96, 42), (106, 32), (118, 40), (127, 27)],
                 [(-100, 40), (-112, 28), (-104, 16), (-118, 6)]):
        crack(m, B, path, 0.04, GLOW, MOUTH, 'body')
    # mould
    for k, (az, el, r) in enumerate(((86, 30, 0.3), (-78, 34, 0.26), (160, 8, 0.32), (-150, 52, 0.26), (28, 64, 0.2))):
        pc, n = B.at(az, el)
        m.paint(pc, (r, r, r), MOULD, 0.75)
        for j in range(4):
            p, n = B.at(az + (j - 1.5) * 9, el + (6 if j % 2 else -5), 0.0)
            orb(m, p, 0.07 + 0.02 * (j % 2), light(MOULD, 0.3), 'body', n=6, squash=0.6)

    # ---- root skirt
    for i, az, L in RT:
        d = V((math.sin(rad(az)), -math.cos(rad(az)), 0)); sd = V((d.y, -d.x, 0)); w = (0.14 if i % 2 else -0.12)
        pts = [O + d * 0.3 + V((0, 0, 0.9)), O + d * 0.78 + V((0, 0, 0.72)), O + d * 1.2 * L + sd * w + V((0, 0, 0.3)),
               O + d * 1.52 * L + sd * w * 0.4 + V((0, 0, 0.17)), O + d * 1.8 * L - sd * w * 0.9 + V((0, 0, 0.2))]
        m.tube(pts, [0.33, 0.3, 0.24, 0.15, 0.07], ROOT, bones=['r%da' % i, 'r%da' % i, 'r%db' % i, 'r%db' % i])
        m.paint(pts[4], (0.45, 0.45, 0.4), ROOTD, 0.8)
        for k, (f, sg) in enumerate(((0.72, 1), (0.9, -1))):                 # side rootlets
            p = pts[2].lerp(pts[3], 0.4 * k) + V((0, 0, 0.02))
            rootlet(m, p, d * 0.5 + sd * sg + V((0, 0, -0.12)), 0.5 - 0.1 * k, 0.07, ROOTD, 'r%db' % i, curl=(0, 0, 0.12))
    for k, az in enumerate((31, 92, 152, 211, 269, 330)):                     # stubby roots between (they ride the main roots)
        d = V((math.sin(rad(az)), -math.cos(rad(az)), 0))
        m.cap(O + d * 0.45 + V((0, 0, 0.7)), O + d * 1.02 + V((0, 0, 0.13)), 0.2, 0.09, ROOT, 'r%da' % k)

    # ---- arms: braided roots, thin at the shoulder, swelling into club fists
    for sx, nm in ((1, 'L'), (-1, 'R')):
        arm, fore = 'arm' + nm, 'fore' + nm
        k = 1.0 if sx > 0 else 1.16
        sh, el, fi = SH[sx], EL[sx], FI[sx]
        wr = el.lerp(fi, 0.7)
        core = [sh + V((-sx * 0.12, 0, 0.02)), sh.lerp(el, 0.4) + V((sx * 0.2, 0.02, 0.1)), el, el.lerp(wr, 0.55) + V((sx * 0.03, 0, -0.03)), wr]
        crad = [0.24, 0.2, 0.18, 0.24, 0.32 * k]
        m.tube(core, crad, mix(BARK, ROOTD, 0.5), bones=[arm, arm, fore, fore], fuse='arm')
        for ph, turns, r in ((0.0, 1.4, 0.125), (0.5, 1.2, 0.11)):            # strands twisting round the core
            pts, rr, bns = [], [], []
            for i in range(10):
                u = i / 9.0
                x = u * 4; j = min(3, int(x)); f = x - j
                c = core[j].lerp(core[j + 1], f); cr = crad[j] + (crad[j + 1] - crad[j]) * f
                tan = (core[j + 1] - core[j]).normalized()
                e1 = tan.cross(V((0, 1, 0.2))).normalized(); e2 = tan.cross(e1)
                a = math.tau * (ph + turns * u) * sx
                pts.append(c + (e1 * math.cos(a) + e2 * math.sin(a)) * (cr * 1.0)); rr.append(r * (0.8 + 0.5 * u)); bns.append(arm if u < 0.5 else fore)
            m.tube(pts, rr, light(ROOT, 0.12) if ph == 0.0 else CRMD, bones=bns[:-1], fuse='arm')
        m.ell(el + V((sx * 0.06, 0.08, 0.0)), (0.25, 0.25, 0.23), BARK, fore, fuse='arm')            # elbow knot
        m.ell(sh + V((sx * 0.06, 0.02, 0.04)), (0.34, 0.33, 0.3), ROT, arm, fuse='arm')              # shoulder
        m.ell(fi + V((0, 0.04, 0.02)), (0.44 * k, 0.42 * k, 0.4 * k), BARK, fore, fuse='arm')         # club fist
        for j in range(4):                                                    # fat root fingers curled onto the floor
            fx = 0.33 - 0.22 * j
            b0 = fi + V((sx * fx * k, -0.26 * k, 0.1 * k)); b1 = b0 + V((sx * fx * 0.25 * k, -0.3 * k, -0.02 * k)); b2 = b1 + V((0, -0.1 * k, -0.34 * k))
            b2.z = max(b2.z, 0.13 * k)
            m.tube([b0, b1, b2], [0.19 * k, 0.17 * k, 0.11 * k], BARK, fore, fuse='arm')
            m.cone(b2 + V((0, 0.0, 0.02)), b2 + V((sx * fx * 0.1, -0.2 * k, -0.08 * k)), 0.085 * k, 0.01, ROOTD, fore, n=5)
        t0 = fi + V((-sx * 0.36 * k, -0.02, -0.02))
        m.tube([t0, t0 + V((-sx * 0.2 * k, -0.2 * k, -0.02)), t0 + V((-sx * 0.22 * k, -0.42 * k, -0.2 * k))], [0.18 * k, 0.16 * k, 0.1 * k], BARK, fore, fuse='arm')   # thumb
        for j, (dx, dy, dz) in enumerate(((0.5, 0.25, 0.55), (0.0, 0.5, 0.6), (-0.45, 0.2, 0.6), (0.62, -0.1, 0.25))):
            dd = V((sx * dx, dy, dz)).normalized()
            m.cone(fi + dd * 0.3 * k, fi + dd * (0.64 + 0.07 * (j % 2)) * k, 0.09 * k, 0.014, CRMD if j % 2 else ROOTD, fore, n=5)   # snapped root stubs
        m.paint(fi + V((0, -0.2, 0)), (0.8 * k, 0.8 * k, 0.7 * k), ROOTD, 0.6)
        m.paint(fi + V((0, -0.1, 0.42 * k)), (0.4 * k, 0.4 * k, 0.2), ROOT, 0.6)                      # worn pale knuckles
        m.paint(sh + V((sx * 0.1, 0, 0.1)), (0.5, 0.5, 0.45), ROT, 0.9)
        m.paint(el + V((sx * 0.1, 0.1, 0)), (0.28, 0.28, 0.28), ROOT, 0.6)
        for j in range(5):                                                    # root hairs down the forearm
            p = el.lerp(wr, 0.15 + 0.2 * j) + V((sx * 0.2, 0.1, -0.02))
            rootlet(m, p, (sx * 0.6, 0.5, -0.8), 0.42 - 0.04 * j, 0.05, ROOTD, fore, curl=(0, 0, -0.1))
    ps, Ms = Blob(FI[1] + V((0, 0.04, 0.02)), (0.44, 0.42, 0.4)).frame(70, 38, 0.012)                 # produce sticker on a knuckle
    m.cyl(ps, ps + Ms @ Vector((0, 0, 0.02)), 0.13, C('#f4f0e6'), 'foreL', n=10)
    m.cyl(ps, ps + Ms @ Vector((0, 0, 0.03)), 0.085, C('#3a6fd8'), 'foreL', n=8)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        arm = 'arm' + nm; sh = SH[sx]
        p = sh + V((sx * 0.3, 0.05, 0.3))
        blade(m, [p, p + V((sx * 0.2, 0.05, 0.3)), p + V((sx * 0.48, 0.1, 0.42)), p + V((sx * 0.7, 0.12, 0.3))], [0.03, 0.15, 0.13, 0], 0.03, LEAF, arm, side=(0, 1, 0))
        blade(m, [p, p + V((sx * 0.05, 0.25, 0.25)), p + V((sx * 0.12, 0.5, 0.3)), p + V((sx * 0.14, 0.68, 0.16))], [0.03, 0.13, 0.11, 0], 0.03, LEAFD, arm, side=(1, 0, 0))

    # ---- crown: battered gold, grown over
    cax = V((0.16, -0.2, 1)).normalized(); CQ = _align(cax)
    cb = Tc + V((0.03, -0.1, -0.06))
    CR = 0.6
    m.lathe([(CR - 0.05, 0.02), (CR, 0.0), (CR + 0.04, 0.02), (CR + 0.04, 0.26), (CR, 0.28), (CR - 0.05, 0.26), (CR - 0.05, 0.02)], GOLD, 'crown', base=cb, axis=cax, n=18, mat='satin', thr=40)
    m.lathe([(CR + 0.05, 0.03), (CR + 0.075, 0.06), (CR + 0.05, 0.09)], dark(GOLD, 0.62), 'crown', base=cb, axis=cax, n=18, mat='satin', thr=40)
    m.lathe([(CR + 0.05, 0.19), (CR + 0.075, 0.22), (CR + 0.05, 0.25)], dark(GOLD, 0.62), 'crown', base=cb, axis=cax, n=18, mat='satin', thr=40)
    for k in range(8):
        a = math.tau * (k + 0.5) / 8
        o = V((math.cos(a), math.sin(a), 0)); tg = V((-math.sin(a), math.cos(a), 0))
        h = (0.2 if k == 2 else 0.42 + 0.12 * (k % 2))
        lean = 0.14 if k != 5 else 0.3
        tip = cb + CQ @ (o * (CR + lean) + V((0, 0, 0.26 + h)))
        m.fin([cb + CQ @ (o * CR + tg * 0.2 + V((0, 0, 0.25))), cb + CQ @ (o * CR - tg * 0.2 + V((0, 0, 0.25))), tip], 0.08, GOLD, 'crown', mat='satin')
        if k != 2:
            m.ball(tip, 0.08, light(GOLD, 0.3), 'crown', mat='satin', sub=1)
        g = cb + CQ @ (o * (CR + 0.05) + V((0, 0, 0.14)))
        m.ball(g, 0.07, RED if k % 2 == 0 else C('#3fae5a'), 'crown', mat='gloss', sub=1)
    # leaves: big beet leaves through the crown, some wilted
    spec = [  # azimuth, reach, height, half-width, colour, bone, droop
        (10, 0.2, 0.94, 0.3, LEAF, 'leafF', 0.0), (-40, 0.5, 0.84, 0.27, LEAFD, 'leafF', 0.05), (58, 1.0, 0.66, 0.3, LEAF, 'leafL', 0.25),
        (112, 1.25, 0.4, 0.28, WILT, 'leafL', 0.6), (160, 0.8, 0.85, 0.3, LEAFD, 'leafB', 0.1), (208, 1.2, 0.34, 0.27, WILT, 'leafB', 0.6),
        (-88, 1.05, 0.6, 0.29, LEAF, 'leafR', 0.3), (-135, 0.9, 0.74, 0.28, LEAFD, 'leafR', 0.15), (185, 0.25, 0.98, 0.26, LEAF, 'leafB', 0.0),
        (88, 0.55, 0.88, 0.24, LEAFD, 'leafL', 0.05), (-65, 0.4, 0.9, 0.24, LEAF, 'leafR', 0.0)]
    m.torus(Tc + V((0, 0.12, 0.3)), 0.2, 0.05, C('#3a6fd8'), 'body', mat='gloss', n=12, m=5)       # produce rubber band round the stems
    for i, (az, reach, h, w, col, bn, droop) in enumerate(spec):
        d = V((math.sin(rad(az)), -math.cos(rad(az)), 0)); sd = V((d.y, -d.x, 0))
        b0 = Tc + V((0, 0.12, 0.02)) + d * 0.12
        pts = [b0, b0 + d * reach * 0.22 + V((0, 0, h * 0.55)), b0 + d * reach * 0.55 + V((0, 0, h * 0.92)), b0 + d * reach * 0.85 + V((0, 0, h * 0.9 - droop * 0.4)),
               b0 + d * reach * 1.1 + V((0, 0, h * 0.62 - droop))]
        blade(m, pts, [0.05, w * 0.78, w, w * 0.7, 0], 0.035, col, bn, side=sd)
        m.tube([pts[0], pts[1], pts[2], pts[3]], [0.05, 0.04, 0.03, 0.015], STEM, bn, fuse=None, n=4, sub=1)
    # royal price tag swinging off the crown, REDUCED starburst on the brow
    tp = Tc + V((0.52, -0.42, 0.06))
    price_tag(m, tp, 'tag', d=(0.3, -0.35, -1), s=5.0, side=(1, 0.8, 0))
    ps, Ms = B.frame(66, 31, 0.012)
    burst(m, ps, Ms, 0.33, C('#ffd21e'), 'body', points=14, inner=0.82)
    label(m, ps + Ms @ Vector((0, 0, 0.016)), Ms, 0.5, 0.16, RED, 'body',
          bars=[(-0.34, 0, 0.1, 0.6, WHITE), (-0.2, 0, 0.1, 0.6, WHITE), (-0.06, 0, 0.1, 0.6, WHITE), (0.08, 0, 0.1, 0.6, WHITE), (0.22, 0, 0.1, 0.6, WHITE), (0.36, 0, 0.1, 0.6, WHITE)])
    label(m, ps + Ms @ Vector((0, 0.15, 0.016)), Ms, 0.26, 0.05, BLACK, 'body')
    label(m, ps + Ms @ Vector((0, -0.15, 0.016)), Ms, 0.2, 0.05, BLACK, 'body')
    # ---- beard and cape of rootlets
    rnd = random.Random(5)
    for i in range(11):
        s = -0.9 + 1.8 * i / 10
        p, n = B.at(AZM * s * 0.8, el_l(s) - 30 - 6 * (i % 2), 0.02)
        L = (0.95 - 0.5 * abs(s)) * (0.8 + 0.4 * rnd.random())
        rootlet(m, p, n * 0.25 + V((0, 0, -1)), L, 0.06, ROOT if i % 3 else CRMD, 'beard', curl=(rnd.uniform(-0.08, 0.08), -0.1, 0))
    pl, Ml = B.frame(183, 50, 0.012, roll=6)                                   # barcode label slapped on the back of its head
    label(m, pl, Ml, 0.74, 0.46, C('#f1ecdc'), 'body', bevel=0.004,
          bars=[(-0.4 + 0.062 * i, -0.08, 0.02 + 0.02 * ((i * 7) % 3 == 0), 0.56, BLACK) for i in range(14)] + [(0, 0.36, 0.86, 0.14, RED)])
    for k, (az, el, s, bn, B2) in enumerate(((0, 0, 0, 'armL', None), (0, 0, 0, 'armR', None), (148, 62, 0.95, 'body', B))):     # baby turnips budding on it
        if B2 is None:
            sx = 1 if bn == 'armL' else -1
            p0 = SH[sx] + V((sx * 0.02, 0.1, 0.3)); n = V((sx * 0.25, 0.25, 1)).normalized(); s = 1.0 if sx > 0 else 0.8
        else:
            p0, n = B2.at(az, el, -0.02)
        c = p0 + n * 0.16 * s
        m.lathe([(0, -0.2 * s), (0.1 * s, -0.16 * s), (0.2 * s, 0.0), (0.17 * s, 0.12 * s), (0.07 * s, 0.19 * s), (0, 0.2 * s)], PUR, bn, base=c, axis=n, n=8, thr=180, mat='satin')
        m.lathe([(0, -0.21 * s), (0.11 * s, -0.165 * s), (0.185 * s, -0.05 * s), (0.2 * s, 0.0)], CRM, bn, base=c + n * 0.004, axis=n, n=8, thr=180, mat='satin', scale=(1.03, 1.03, 1))
        for j in range(3):
            a = math.tau * (j / 3.0 + 0.1 * k)
            o = (basis(n) @ Vector((math.cos(a), math.sin(a), 0)))
            t0 = c + n * 0.18 * s
            blade(m, [t0, t0 + n * 0.16 * s + o * 0.08 * s, t0 + n * 0.3 * s + o * 0.24 * s, t0 + n * 0.28 * s + o * 0.42 * s], [0.02, 0.09 * s, 0.08 * s, 0], 0.02, LEAF if j % 2 else LEAFD, bn,
                  side=n.cross(o))
        for sgn in (1, -1):
            e = c + basis(n) @ Vector((sgn * 0.075 * s, -0.17 * s, 0.03 * s))
            m.ball(e, 0.032 * s, GLOW, bn, mat='glow', sub=1)
    for i in range(13):
        az = 122 + 116 * i / 12
        el = 14 + 10 * (i % 2)
        p, n = B.at(az, el, 0.0)
        q, _ = B.at(az, -5, 0.07)
        L = 0.8 + 0.6 * rnd.random()
        col = ROOT if i % 3 else ROOTD
        m.tube([p - n * 0.04, B.at(az, el * 0.4, 0.07)[0], q, q + V((n.x * 0.1, n.y * 0.1, -L * 0.6)), q + V((n.x * 0.16, n.y * 0.16, -L))], [0.06, 0.055, 0.05, 0.035, 0.008], col, 'cape',
               fuse=None, n=4, sub=1)

    # ---- animation
    ROOTS = [(i, az) for i, az, L in RT]
    LEAVES = (('leafF', 0.0, 0), ('leafL', 0.3, 62), ('leafR', 0.55, -84), ('leafB', 0.8, 180))

    def leaves(amp, f=1):
        return lambda t: {b: P(rot=lift(az, amp * sn(t * f, ph), amp * 0.6 * sn(t * f, ph + 0.3))) for b, ph, az in LEAVES}

    def level(pitch, roll=0.0):
        """Keep the root skirt on the floor while the body pitches forward (+) or rolls toward +X (+)."""
        return {'r%da' % i: P(rot=lift(az, pitch * math.cos(rad(az)) + roll * math.sin(rad(az)))) for i, az in ROOTS}

    def idle(t):
        p = {'body': P(rot=(1.2 * sn(t), 0, 1.6 * sn(t, 0.3)), s=(1 + 0.012 * sn(t, 0.25), 1 + 0.012 * sn(t, 0.25), 1 + 0.022 * sn(t))),
             'jaw': P(rot=(4 + 4 * sn(t, 0.15), 0, 0)), 'beard': P(rot=(4 * sn(t, 0.35), 3 * sn(t, 0.1), 0)),
             'cape': P(rot=(3 * sn(t, 0.5), 2 * sn(t, 0.2), 0)), 'tag': P(rot=(7 * sn(t, 0.2), 9 * sn(t, 0.45), 0)),
             'armL': P(rot=(2.5 * sn(t, 0.2), 2 * sn(t), 0)), 'armR': P(rot=(2.5 * sn(t, 0.6), -2 * sn(t), 0)),
             'foreL': P(rot=(-5 - 5 * sn(t, 0.3), 0, 0)), 'foreR': P(rot=(-3 * sn(t, 0.7), 0, 0)),
             'eyeL': P(s=1 + 0.07 * sn(t * 2)), 'eyeR': P(s=1 + 0.07 * sn(t * 2, 0.1))}
        for i, az in ROOTS:
            p['r%da' % i] = P(rot=lift(az, 3 * sn(t, i * 0.17), 3 * sn(t, i * 0.29)))
            p['r%db' % i] = P(rot=lift(az, 8 * sn(t * 2, i * 0.23), 7 * sn(t, i * 0.31 + 0.2)))
        return merge(p, leaves(3)(t))

    def move(t):
        p = {'body': P(loc=(0, 0, 0.1 * abs(sn(t))), rot=(4 + 2 * sn(t * 2), 5 * sn(t), 3 * sn(t, 0.25))),
             'jaw': P(rot=(6 + 5 * sn(t * 2, 0.2), 0, 0)), 'beard': P(rot=(10 * sn(t * 2, 0.4), 6 * sn(t), 0)),
             'cape': P(rot=(8 * sn(t * 2, 0.6), 5 * sn(t, 0.1), 0)), 'tag': P(rot=(14 * sn(t * 2, 0.2), 16 * sn(t, 0.45), 0)),
             'armL': P(rot=(-18 + 13 * sn(t), 0, 0)), 'armR': P(rot=(-18 + 13 * sn(t, 0.5), 0, 0)),
             'foreL': P(rot=(-12 + 8 * sn(t, 0.1), 0, 0)), 'foreR': P(rot=(-12 + 8 * sn(t, 0.6), 0, 0))}
        for i, az in ROOTS:
            ph = i / 6.0 * 2
            up = max(0.0, sn(t, ph))
            p['r%da' % i] = P(rot=lift(az, 2 + 13 * up, 12 * sn(t, ph + 0.25)))
            p['r%db' % i] = P(rot=lift(az, 3 + 16 * up + 6 * sn(t * 2, ph), 12 * sn(t, ph + 0.4)))
        return merge(p, leaves(8, 2)(t), level(4 + 2 * sn(t * 2), 5 * sn(t)))

    def attack(t):
        w = bump(t, 0.0, 0.3, 0.5); k = bump(t, 0.38, 0.55, 1.0); hit = seg(t, 0.4, 0.55) * (1 - seg(t, 0.7, 1.0))
        p = {'body': P(loc=(0, 0.16 * w - 0.4 * k, 0.12 * w - 0.05 * k), rot=(-13 * w + 13 * k, 0, 0)),
             'jaw': P(rot=(26 * w + 12 * k, 0, 0)), 'beard': P(rot=(-20 * w + 14 * k, 0, 0)), 'cape': P(rot=(14 * w - 16 * k, 0, 0)),
             'tag': P(rot=(-25 * w + 30 * k, 0, 0)),
             'armL': P(rot=(-118 * w - 17 * hit, 12 * w, 0)), 'armR': P(rot=(-124 * w - 17 * hit, -12 * w, 0)),
             'foreL': P(rot=(-38 * w + 6 * k, 0, 0)), 'foreR': P(rot=(-38 * w + 6 * k, 0, 0)),
             'eyeL': P(s=1 + 0.35 * w), 'eyeR': P(s=1 + 0.35 * w)}
        for i, az in ROOTS:
            p['r%da' % i] = P(rot=lift(az, -4 * w + 9 * k))
            p['r%db' % i] = P(rot=lift(az, 10 * w + 18 * k * (0.6 + 0.4 * sn(t * 3, i * 0.2))))
        return merge(p, leaves(12)(t * 2), {b: P(rot=lift(az, -14 * w + 22 * k)) for b, ph, az in LEAVES}, level(-13 * w + 15 * k))

    def hit(t):
        k = bump(t, 0.0, 0.25, 1.0)
        p = {'body': P(loc=(0, 0.2 * k, 0), rot=(-9 * k, 0, 6 * k), s=(1 + 0.05 * k, 1 + 0.05 * k, 1 - 0.06 * k)),
             'jaw': P(rot=(18 * k, 0, 0)), 'beard': P(rot=(-18 * k, 0, 0)), 'cape': P(rot=(12 * k, 0, 0)), 'tag': P(rot=(0, 35 * k, 0)),
             'armL': P(rot=(-22 * k, 16 * k, 0)), 'armR': P(rot=(-22 * k, -16 * k, 0)), 'eyeL': P(s=1 - 0.4 * k), 'eyeR': P(s=1 - 0.4 * k)}
        for i, az in ROOTS:
            p['r%db' % i] = P(rot=lift(az, 14 * k))
        return merge(p, {b: P(rot=lift(az, 20 * k * sn(t * 3, ph))) for b, ph, az in LEAVES}, level(-10 * k))

    # death: staggers, roars, topples onto its back with its roots in the air; the crown rolls off, the lights go out
    BR = Euler((rad(-74), rad(4), rad(10)), 'XYZ').to_matrix()
    tg = {'body': ((0.0, 0.35, 0.8), BR),
          'crown': ((1.55, -0.95, 0.09), Matrix.Rotation(rad(50), 3, 'Z') @ aim((0, 0, 0), (0.16, -0.2, 1), (0, 0, 1))), 'cape': (None, aim((0, 0, 0), (0, 0, -1), (0, 1, 0.3))),
          'tag': (None, aim((0, 0, 0), (0.3, -0.35, -1), (1, -0.4, -0.1))),
          'leafB': (None, aim((0, 0, 0), (0, 0.6, 0.8), (0, 1, 0.5))), 'leafL': (None, aim((0, 0, 0), (0.6, 0, 0.8), (0.8, 0.8, 0.45))),
          'leafR': (None, aim((0, 0, 0), (-0.6, 0, 0.8), (-0.8, 0.8, 0.45))),
          'armL': (None, aim(SH[1], EL[1], (1, 0.25, -0.62))), 'foreL': (None, aim(EL[1], FI[1], (0.55, -0.8, -0.16))),
          'armR': (None, aim(SH[-1], EL[-1], (-1, 0.2, -0.62))), 'foreR': (None, aim(EL[-1], FI[-1], (-0.6, -0.78, -0.16))),
          'jaw': (None, BR @ Euler((rad(30), 0, 0), 'XYZ').to_matrix())}
    droop = {0: (0.15, -1, -0.5), 1: (0.6, -0.8, -0.56), 2: (1, -0.1, 0.0), 3: (-0.6, 0.5, 0.06), 4: (-1, -0.25, -0.08), 5: (-0.6, -0.8, -0.62)}
    tipd = {0: (0.2, -0.6, -1), 1: (0.5, -0.9, -0.3), 2: (0.9, -0.3, 0.12), 3: (-0.9, 0.3, 0.1), 4: (-0.9, -0.4, 0.1), 5: (-0.5, -0.9, -0.3)}
    for i, az in ROOTS:
        tg['r%da' % i] = (None, aim(RA[i], RB[i], droop[i]))
        tg['r%db' % i] = (None, aim(RB[i], RTIP[i], tipd[i]))
    fin = settle(m, tg, report='root_king' if DEBUG else None)
    BACKUP = 30

    def death(t):
        st = bump(t, 0.0, 0.12, 0.3)                       # stagger and roar
        a = seg(t, 0.2, 0.6)                               # the fall
        land = bump(t, 0.6, 0.68, 0.8)
        out = seg(t, 0.72, 1.0)                            # lights out
        shake = (1 - a) * seg(t, 0.0, 0.1)
        p = {'body': merge({'b': toward(fin, 'body', a, hop=0.1 * land)}, {'b': P(loc=(0, 0, 0.1 * st), rot=(-6 * st, 0, 7 * sn(t * 7) * shake), s=(1 + 0.04 * land, 1 + 0.04 * land, 1 - 0.05 * land))})['b'],
             'crown': toward(fin, 'crown', seg(t, 0.22, 0.74), hop=0.25 * bump(t, 0.2, 0.36, 0.6) + 0.08 * bump(t, 0.74, 0.8, 0.9)),
             'jaw': merge({'b': toward(fin, 'jaw', seg(t, 0.0, 0.5))}, {'b': P(rot=(8 * st - 6 * land + 6 * out, 0, 0))})['b'],
             'beard': P(rot=(-30 * a + 12 * land, 0, 0)), 'cape': toward(fin, 'cape', seg(t, 0.2, 0.66)), 'tag': toward(fin, 'tag', seg(t, 0.3, 0.78)),
             'eyeL': P(s=max(0.02, 1 + 0.5 * st - out)), 'eyeR': P(s=max(0.02, 1 + 0.5 * st - seg(t, 0.78, 1.0)))}
        for b, dl in (('armL', 0.0), ('armR', 0.04), ('foreL', 0.06), ('foreR', 0.1)):
            aa = seg(t, 0.24 + dl, 0.66 + dl)
            p[b] = merge({'b': toward(fin, b, aa)}, {'b': P(rot=(-45 * st * (1 - aa) + 5 * bump(t, 0.66 + dl, 0.72 + dl, 0.84 + dl), 0, 0))})['b']
        for i, az in ROOTS:
            back = i in (2, 3, 4)
            aa = seg(t, 0.14, 0.5) if back else seg(t, 0.26 + 0.03 * i, 0.72 + 0.03 * i)      # the back roots must fold away before the bulb lands on them
            wr = (1 - seg(t, 0.5, 0.95)) * seg(t, 0.05, 0.3)
            up = (BACKUP * bump(t, 0.14, 0.4, 0.7)) if back else 0.0
            p['r%da' % i] = merge({'b': toward(fin, 'r%da' % i, aa)}, {'b': P(rot=lift(az, 10 * wr * sn(t * 5, i * 0.3) + up))})['b']
            p['r%db' % i] = merge({'b': toward(fin, 'r%db' % i, aa)}, {'b': P(rot=lift(az, 22 * wr * sn(t * 5, i * 0.3 + 0.2), 14 * wr * sn(t * 4, i * 0.2)))})['b']
        for b, ph, az in LEAVES:
            wob = P(rot=lift(az, 14 * shake * sn(t * 6, ph) + 9 * bump(t, 0.6, 0.7, 0.9)))
            p[b] = plus(toward(fin, b, seg(t, 0.25, 0.68)), wob) if b in fin else plus(P(rot=lift(az, -20 * seg(t, 0.4, 0.8))), wob)
        return p

    m.clip('idle', 3.2, idle, True)
    m.clip('move', 1.5, move, True)
    m.clip('attack', 0.62, attack, False)
    m.clip('hit', 0.36, hit, False)
    m.clip('death', 1.9, death, False)
    if DEBUG:
        floor_check(m, [('idle', 0.25), ('idle', 0.75), ('move', 0.25), ('move', 0.6), ('attack', 0.3), ('attack', 0.5), ('attack', 0.55), ('attack', 0.7), ('hit', 0.25)]
                    + [('death', x / 10) for x in range(1, 11)])
        if os.environ.get('AOTD_BOSS_DEBUG') == 'only':
            raise SystemExit(0)


# ------------------------------------------------------------------ boss_mother_mycel
# Mother Mycel: a mushroom matriarch. A huge drooping violet cap set far back like a sun hat, a fringe of glowing
# gills hanging under its frilled rim, a stout pale stalk with a heavy-lidded smile, a ruff of shelf fungi, long
# arms ending in clusters of little mushrooms, a skirt of mycelium threads and a slow orbit of glowing spores.

def solid_of_revolution(m, prof, n, col, bone, M, mod=None, fuse=None, mat='matte', thr=180):
    """Closed lathe from pole to pole with an optional angular wobble: mod(r, z, phi) -> (r, z)."""
    bm = bmesh.new()
    rings = []
    for (r, z) in prof:
        if r <= 1e-6:
            rings.append([bm.verts.new((0, 0, z))])
        else:
            ring = []
            for k in range(n):
                phi = math.tau * k / n
                rr, zz = mod(r, z, phi) if mod else (r, z)
                ring.append(bm.verts.new((rr * math.cos(phi), rr * math.sin(phi), zz)))
            rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        if len(a) == 1 and len(b) == 1:
            continue
        for k in range(n):
            k2 = (k + 1) % n
            if len(a) == 1:
                bm.faces.new((a[0], b[k2], b[k]))
            elif len(b) == 1:
                bm.faces.new((a[k], a[k2], b[0]))
            else:
                bm.faces.new((a[k], a[k2], b[k2], b[k]))
    return m._add(bm, col, bone, mat, fuse, thr, M)


def shroom(m, p, d, h, r, cap_col, stem_col, bone, n=8, eyes=None, mat='satin'):
    """Little mushroom: stem from p along d, a domed cap on top. eyes = glow colour gives it a face."""
    p, d = V(p), V(d).normalized()
    top = p + d * h
    m.cone(p - d * 0.06, top, r * 0.42, r * 0.3, stem_col, bone, n=6, cap=False)
    m.lathe([(0, r * 0.72), (r * 0.62, r * 0.56), (r, r * 0.04), (r * 0.94, -r * 0.14), (r * 0.3, -r * 0.02), (0, -r * 0.02)], cap_col, bone, base=top - d * r * 0.12, axis=d, n=n, thr=70, mat=mat)
    if eyes is not None:
        R = basis(d, (1, 0, 0))
        f = R @ Vector((0, -1, 0))
        for sg in (1, -1):
            m.ball(p + d * h * 0.62 + f * r * 0.36 + R @ Vector((sg * r * 0.2, 0, 0)), r * 0.11, eyes, bone, mat='glow', sub=1)
    return top


def bracket(m, p, out, r, col, rim, bone, tilt=14.0, h=0.13, n=9, ring=None):
    """Shelf fungus growing out of a surface: a half-buried dome with a pale edge. out = horizontal outward direction."""
    p = V(p); out = V((out[0], out[1], 0)).normalized()
    axis = (Vector((0, 0, 1)) * math.cos(rad(tilt)) - out * math.sin(rad(tilt))).normalized()
    c = p + out * r * 0.18
    m.lathe([(0, h), (r * 0.55, h * 0.86), (r * 0.9, h * 0.42), (r, 0.0), (r * 0.9, -0.05), (0, -0.07)], col, bone, base=c, axis=axis, n=n, thr=180, mat='satin')
    m.lathe([(r * 0.84, h * 0.5), (r * 1.04, 0.012), (r * 0.9, -0.06), (r * 0.84, h * 0.5)], rim, bone, base=c, axis=axis, n=n, thr=60, mat='satin')
    if ring is not None:
        m.lathe([(r * 0.4, h * 0.94 + 0.012), (r * 0.66, h * 0.76 + 0.012), (r * 0.66, h * 0.76 - 0.03), (r * 0.4, h * 0.94 - 0.03), (r * 0.4, h * 0.94 + 0.012)], ring, bone, base=c, axis=axis,
                n=n, thr=180, mat='satin')


@model('boss_mother_mycel', tris=22000, size=3.7)
def boss_mother_mycel(m):
    MAG = C('#8c2f96'); PLUM = C('#3c1650'); PINK = C('#e088c4'); FRILL = C('#f6c6dc'); SPOT = C('#f7e9d8')
    STK = C('#f0e6d0'); STKD = C('#b29c84'); LID = C('#cbaec8'); BLUSH = C('#e8909c'); DARK = C('#221028')
    AMB = C('#d9892e'); AMBD = C('#96521e'); AMBL = C('#f6e2b0')
    GLOW = C('#4ff2dc'); GLOWL = light(GLOW, 0.7); DEEP = C('#0d4650')
    m.noise = 0.06
    m.ao = 0.66
    TILT = -26
    Cc = V((0, 0.62, 2.25)); CQ = _rotm((TILT, 0, 0)); CM = Matrix.Translation(Cc) @ CQ.to_4x4()
    cw = lambda r, phi, z: Cc + CQ @ Vector((r * math.cos(rad(phi)), r * math.sin(rad(phi)), z))        # cap-local polar -> world (phi 270 = front)
    H = Blob((0, -0.62, 1.78), (0.64, 0.6, 0.56), (-14, 0, 0))
    # ---- skeleton
    m.bone('body', (0, 0, 0.35))
    m.bone('chest', (0, -0.05, 0.8), 'body')
    m.bone('head', (0, -0.4, 1.45), 'chest')
    m.bone('jaw', (0, -0.8, 1.64), 'head')
    EYE = {}
    for sx, nm in ((1, 'lidL'), (-1, 'lidR')):
        EYE[sx] = H.at(sx * 25, 12)
        m.bone(nm, EYE[sx][0] - EYE[sx][1] * 0.05, 'head')
    m.bone('cap', (0, 0.25, 2.25), 'body')
    m.bone('bud', cw(0.55, 300, 1.0), 'cap')
    m.bone('tag', cw(1.98, 318, -0.12), 'cap')
    SH = {1: V((0.64, -0.3, 1.4)), -1: V((-0.64, -0.3, 1.4))}
    EL = {1: V((1.3, -0.5, 1.02)), -1: V((-1.3, -0.5, 1.02))}
    WR = {1: V((1.26, -1.12, 0.88)), -1: V((-1.22, -1.1, 0.8))}
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, SH[sx], 'body'); m.bone('fore' + nm, EL[sx], 'arm' + nm)
    SK = [(i, 30 + 60 * i) for i in range(6)]
    for i, az in SK:
        m.bone('sk%d' % i, (0.95 * math.sin(rad(az)), -0.95 * math.cos(rad(az)), 0.15), 'body')
    m.bone('spA', (0, 0.2, 1.8)); m.bone('spB', (0, 0.2, 1.8))

    # ---- stalk
    m.ell((0, 0.04, 0.31), (1.22, 1.18, 0.3), STK, 'body')
    m.ell((0, 0.0, 0.52), (0.94, 0.9, 0.52), STK, 'body')
    m.ell((0, -0.2, 1.0), (0.8, 0.76, 0.6), STK, 'chest')
    m.ell((0, -0.38, 1.42), (0.7, 0.62, 0.38), STK, 'chest')
    m.ell(H.c, H.r, STK, 'head', rot=H.rot, sub=3)
    m.tube([(0, -0.45, 1.85), (0, -0.1, 2.2), (0, 0.45, 2.5)], [0.46, 0.44, 0.52], STK, 'head')       # the neck runs back up into the cap
    p, n = H.at(0, -3)
    m.ell(p, (0.085, 0.09, 0.1), STK, 'head')                                 # button nose
    for sx in (1, -1):
        p, n = H.at(sx * 44, -12, -0.1)
        m.ell(p, (0.2, 0.18, 0.17), STK, 'head')                              # cheeks
    # mycelium skirt: thick threads fused to the foot, thin ones laid over the floor
    rnd = random.Random(3)
    for k in range(14):
        az = 360 * k / 14 + rnd.uniform(-8, 8)
        d = V((math.sin(rad(az)), -math.cos(rad(az)), 0)); sd = V((d.y, -d.x, 0))
        bn = 'sk%d' % (int(((az - 0) % 360) / 60) % 6)
        L = 0.72 + 0.2 * rnd.random(); w = rnd.uniform(-0.25, 0.25)
        pts = [d * 0.85 + V((0, 0.04, 0.2)), d * 1.2 + sd * w * 0.3 + V((0, 0.04, 0.17)), d * (1.2 + 0.4 * L) + sd * w + V((0, 0.04, 0.14)), d * (1.2 + 0.72 * L) + sd * w * 0.5 + V((0, 0.04, 0.11))]
        m.tube(pts, [0.2, 0.15, 0.11, 0.075], STK, bones=['body', bn, bn])
        e = pts[3]
        for j, (sg, LL) in enumerate(((1, 0.45), (-1, 0.38), (0.15, 0.55))):
            dd = (d + sd * sg * 0.9).normalized()
            q = e + dd * LL * 0.5 + sd * sg * 0.08; q.z = 0.08
            t = e + dd * LL + sd * (sg * 0.2 - w * 0.4); t.z = 0.04
            m.tube([e - d * 0.05, q, t], [0.06, 0.04, 0.012], light(STK, 0.3) if j % 2 else STK, bn, fuse=None, n=4, sub=2)
    # ---- the cap: one soft solid, painted in rings
    lob = 13

    def frill(r, z, phi):
        w = max(0.0, min(1.0, (r - 1.15) / 0.85)) ** 2
        rr = r * (1 + 0.05 * w * math.cos(lob * phi) + 0.025 * math.sin(3 * phi + 0.7) + 0.02 * math.sin(5 * phi + 2.0))
        zz = z + 0.085 * w * math.cos(lob * phi + 0.5) - 0.07 * w * math.sin(2 * phi + 1.0)
        return rr, zz
    TOP = [(0, 0.96), (0.45, 0.94), (0.9, 0.86), (1.3, 0.71), (1.62, 0.5), (1.84, 0.25), (1.97, 0.03), (2.03, -0.17)]
    solid_of_revolution(m, TOP + [(1.93, -0.2), (1.6, -0.05), (1.0, 0.04), (0, 0.08)], 64, MAG, 'cap', CM, mod=frill, fuse='cap', mat='satin')

    def cap_at(r, phi, out=0.0):
        """Point and normal on the cap's top surface (cap-local polar)."""
        for (r0, z0), (r1, z1) in zip(TOP, TOP[1:]):
            if r <= r1:
                k = (r - r0) / (r1 - r0); z = z0 + (z1 - z0) * k
                nr, nz = -(z1 - z0), (r1 - r0)
                L = math.hypot(nr, nz)
                n = CQ @ Vector((nr / L * math.cos(rad(phi)), nr / L * math.sin(rad(phi)), nz / L))
                return cw(r, phi, z) + n * out, n
        return cw(r, phi, TOP[-1][1]), CQ @ Vector((0, 0, 1))
    ax = CQ @ Vector((0, 0, 1))
    m.paint(Cc + ax * 1.0, (1.1, 1.1, 0.6), PLUM, 0.85)                           # dark crown
    for k in range(5):                                                        # lighter ring half way down
        p = cw(1.35, 72 * k + 20, 0.66)
        m.paint(p, (0.7, 0.7, 0.45), mix(MAG, PINK, 0.4), 0.4)
    m.paint(Cc - ax * 0.75, (2.2, 2.3, 0.62), PLUM, 0.9)                          # shadow underneath
    for k in range(26):                                                       # pink rim
        m.paint(cw(2.02, 360 * k / 26, -0.1), (0.42, 0.42, 0.36), PINK, 0.9)
    for k in range(lob):                                                      # pale tips on the frill
        p = cw(2.1, math.degrees((math.tau * k - 0.5) / lob), -0.12)
        m.paint(p, (0.26, 0.26, 0.22), FRILL, 0.9)
    # the stalk keeps its own colours where it sits inside the cap's paint
    m.paint((0, -0.2, 2.25), (0.62, 0.7, 0.4), mix(STK, PLUM, 0.5), 0.8)           # neck in shadow
    m.paint((0, 0, 0.0), (2.6, 2.6, 0.3), STKD, 0.6)
    m.paint((0, -0.6, 1.05), (0.6, 0.45, 0.5), light(STK, 0.5), 0.6)
    for k in range(16):                                                       # fibres up the stalk
        a = rad(360 * k / 16 + 9)
        m.paint((0.8 * math.sin(a), -0.2 - 0.76 * math.cos(a), 0.9), (0.07, 0.07, 0.55), STKD, 0.5)
    m.paint(H.at(0, 0, 0)[0], (0.6, 0.4, 0.55), light(STK, 0.55), 0.8)             # the face catches the light
    for sx in (1, -1):
        m.paint(H.at(sx * 46, -13)[0], (0.2, 0.2, 0.17), BLUSH, 0.75)
        m.paint(H.at(sx * 25, 12)[0], (0.24, 0.2, 0.22), mix(STK, PLUM, 0.4), 0.6)
    # spots
    spots = [(0.1, 40, 0.3), (0.72, 300, 0.26), (0.78, 200, 0.24), (0.8, 80, 0.22), (1.2, 255, 0.24), (1.25, 330, 0.2), (1.3, 20, 0.24), (1.25, 140, 0.26), (1.3, 205, 0.18),
             (1.66, 285, 0.17), (1.7, 235, 0.15), (1.68, 345, 0.18), (1.7, 60, 0.16), (1.66, 110, 0.19), (1.7, 170, 0.15), (1.72, 310, 0.11), (1.0, 110, 0.14), (0.5, 150, 0.15)]
    for (r, phi, s) in spots:
        p, n = cap_at(r, phi, -0.03)
        m.lathe([(0, s * 0.36), (s * 0.6, s * 0.3), (s, 0.02), (s * 0.96, -0.03), (0, -0.03)], SPOT, 'cap', base=p, axis=n, n=9, thr=70, mat='satin')
    # gills: a dark curtain under the rim with glowing strips
    GP = [(1.96, -0.17), (1.93, -0.3), (1.82, -0.43), (1.5, -0.47), (1.0, -0.33), (0.5, -0.1)]
    m.lathe([(0, 0.0)] + GP[::-1] + [(1.9, -0.1), (0, 0.02)], DEEP, 'cap', base=Cc, axis=ax, n=40, thr=50)
    NG = 44
    for k in range(NG):
        phi = 360 * (k + 0.5) / NG
        long = 1.0 + 0.3 * (k % 2)
        prof = [(1.965, -0.2), (1.945, -0.31), (1.85, -0.43 * long), (1.62, -0.49)]
        pts, nr = [], []
        for i, (r, z) in enumerate(prof):
            r2, z2 = prof[min(i + 1, 3)]; r1, z1 = prof[max(i - 1, 0)]
            t = Vector((r2 - r1, 0, z2 - z1)).normalized(); nn = Vector((-t.z, 0, t.x))
            if nn.x < 0:
                nn = -nn
            c, s = math.cos(rad(phi)), math.sin(rad(phi))
            pts.append(cw(r, phi, z) + CQ @ Vector((nn.x * c, nn.x * s, nn.z)) * 0.02); nr.append(CQ @ Vector((nn.x * c, nn.x * s, nn.z)))
        ribbon(m, pts, nr, [0.075, 0.085, 0.08, 0.03], 0.025, GLOW, 'cap', mat='glow')

    # ---- face: heavy lids, a thin knowing smile
    for sx, nm in ((1, 'lidL'), (-1, 'lidR')):
        p, n = EYE[sx]
        ps, M = H.frame(sx * 25, 12, -0.04)
        m.ell(ps, (0.21, 0.17, 0.08), DARK, 'head', rot=M, fuse=None, sub=2)
        m.eye(p + n * 0.01, 0.125, n + V((0, -0.2, -0.25)), 'head', glow=GLOW)
        pl, Ml = H.frame(sx * 25, 17.5, 0.035, roll=sx * -9)
        m.ell(pl, (0.2, 0.115, 0.1), LID, nm, rot=Ml, fuse=None, sub=2)       # heavy upper lid
        for j in range(3):                                                    # lashes
            a = Ml @ Vector((sx * (0.1 + 0.05 * j), -0.06 + 0.035 * j, 0.03))
            m.cone(pl + a, pl + a + Ml @ Vector((sx * 0.11, -0.03 + 0.05 * j, 0.03)), 0.02, 0.0, DARK, nm, n=4)
        pb = [H.at(sx * az, el, 0.02) for az, el in ((9, 27), (20, 34), (33, 33), (43, 25))]
        ribbon(m, [q for q, _ in pb], [q for _, q in pb], [0.0, 0.035, 0.03, 0.0], 0.02, mix(PLUM, STKD, 0.3), 'head')     # thin arched brow
    AZM = 37
    el_u = lambda s: -27 + 7 * s * s
    el_l = lambda s: -33 + 13 * s * s
    el_b = lambda s: -52 + 32 * s * s

    def mouth_fn(s, v):
        s = (s * 2 - 1) * 0.985
        return H.at(AZM * s, el_u(s) + (el_b(s) - el_u(s)) * v, 0.02)
    patch(m, mouth_fn, 10, 4, DARK, 'head', depth=0.08)
    m.tube([H.at(AZM * s, el_l(s) - 9, 0.035)[0] for s in (-1.02, -0.6, -0.2, 0.2, 0.6, 1.02)], [0.05, 0.085, 0.1, 0.1, 0.085, 0.05], STK, 'jaw', fuse='j')
    m.ell(H.at(0, -52, -0.07)[0], (0.3, 0.16, 0.16), STK, 'jaw', fuse='j')
    for i in range(7):                                                        # needle teeth just showing
        s = -0.72 + 1.44 * i / 6
        p, n = H.at(AZM * s, el_u(s) + 1, 0.03)
        q = H.at(AZM * s, el_u(s) - 12, 0.06)[0]
        m.cone(p, p + (q - p).normalized() * (0.07 + 0.02 * (i % 2)), 0.026, 0.0, TOOTH, 'head', n=4, mat='gloss')
    for sx in (1, -1):                                                        # the corners of the smile curl up
        pc = [H.at(sx * az, el, 0.022) for az, el in ((AZM - 2, -20.5), (AZM + 5, -17), (AZM + 9, -11))]
        ribbon(m, [q for q, _ in pc], [q for _, q in pc], [0.03, 0.028, 0.0], 0.02, DARK, 'head')
    m.ball(H.at(40, -27, 0.0)[0], 0.035, DARK, 'head', sub=1)                 # beauty spot

    # ---- the ring round her middle: a frilled apron
    def ruffle(r, z, phi):
        w = max(0.0, min(1.0, (r - 0.84) / 0.3))
        return r * (1 + 0.05 * w * math.cos(10 * phi)), z + 0.06 * w * math.cos(10 * phi + 1.0)
    AM = Matrix.Translation((0, -0.2, 0))
    solid_of_revolution(m, [(0, 1.16), (0.7, 1.16), (0.84, 1.08), (1.0, 0.93), (1.14, 0.8), (1.1, 0.77), (0.92, 0.88), (0.7, 0.98), (0, 0.98)], 40, PINK, 'chest', AM, mod=ruffle, mat='satin', thr=60)
    solid_of_revolution(m, [(0, 0.9), (1.0, 0.9), (1.15, 0.805), (1.2, 0.74), (1.16, 0.72), (1.08, 0.78), (0.9, 0.86), (0, 0.86)], 40, FRILL, 'chest', AM, mod=ruffle, mat='satin', thr=60)
    # ---- ruff of shelf fungi
    for k in range(11):
        az = 360 * k / 11 + 16
        hi = k % 2
        d = V((math.sin(rad(az)), -math.cos(rad(az)), 0))
        r = (0.46 if hi else 0.4) * (1.1 if abs(((az + 180) % 360) - 180) > 100 else 1.0)
        c = V((0, -0.36, 0)) + V((d.x * 0.62, d.y * 0.55, 1.5 if hi else 1.36))
        bracket(m, c, d, r, AMB if hi else mix(AMB, AMBD, 0.45), AMBL, 'chest', tilt=10 if hi else 20, ring=AMBD if hi else None)
    # ---- arms: long and drooping, lace cuffs, mushroom-cluster hands
    for sx, nm in ((1, 'L'), (-1, 'R')):
        arm, fore = 'arm' + nm, 'fore' + nm
        sh, el, wr = SH[sx], EL[sx], WR[sx]
        m.tube([sh + V((-sx * 0.2, 0, 0.0)), sh.lerp(el, 0.5) + V((sx * 0.08, 0, 0.1)), el, el.lerp(wr, 0.55) + V((sx * 0.04, 0, -0.04)), wr], [0.2, 0.17, 0.15, 0.13, 0.14], STK,
               bones=[arm, arm, fore, fore], fuse='arm')
        m.ell(el + V((sx * 0.03, 0.04, 0)), 0.17, STK, fore, fuse='arm')
        hd = wr + V((-sx * 0.04, -0.14, -0.1))
        m.ell(hd, (0.2, 0.2, 0.18), STK, fore, fuse='arm')
        dwr = (wr - el).normalized()
        m.lathe([(0.13, 0.06), (0.24, -0.02), (0.3, -0.12), (0.26, -0.1), (0.16, 0.0), (0.13, 0.06)], FRILL, fore, base=wr - dwr * 0.06, axis=-dwr, n=12, thr=60, mat='satin')    # cuff
        m.lathe([(0.14, 0.06), (0.22, 0.0), (0.26, -0.07), (0.22, -0.05), (0.14, 0.06)], PINK, fore, base=wr - dwr * 0.16, axis=-dwr, n=12, thr=60, mat='satin')
        for j, (dx, dy, dz, L, r) in enumerate(((0.34, -0.45, -0.7, 0.46, 0.16), (0.05, -0.7, -0.7, 0.56, 0.19), (-0.28, -0.5, -0.75, 0.48, 0.16), (0.5, -0.05, -0.75, 0.38, 0.14), (-0.45, -0.1, -0.5, 0.36, 0.15))):
            d = V((sx * dx, dy, dz)).normalized()
            shroom(m, hd + d * 0.12, d, L, r, MAG if j % 2 else mix(MAG, PINK, 0.5), STK, fore, n=7)
        m.paint(hd, (0.3, 0.3, 0.28), mix(STK, PINK, 0.35), 0.6)
        m.paint(sh, (0.34, 0.34, 0.3), STKD, 0.45)
    # ---- babies: on the cap, the shoulders and round her feet
    for j, (r, phi, h, s, lean) in enumerate(((0.5, 300, 0.36, 0.27, 0.1), (0.78, 322, 0.3, 0.21, 0.3), (0.3, 262, 0.36, 0.2, -0.1), (0.72, 276, 0.24, 0.16, 0.2), (1.45, 30, 0.3, 0.2, 0.3), (1.3, 175, 0.36, 0.24, 0.2))):
        p, n = cap_at(r, phi, -0.02)
        d = (n + V((0, 0, 0.9)) + V((lean, -lean * 0.5, 0))).normalized()
        shroom(m, p, d, h, s, mix(MAG, PINK, 0.55) if j % 2 else PINK, STK, 'bud' if j < 4 else 'cap', eyes=GLOW if j in (0, 1) else None)
    for sx in (1, -1):
        shroom(m, SH[sx] + V((sx * 0.1, 0.12, 0.22)), (sx * 0.5, 0.2, 1), 0.34, 0.2, PINK, STK, 'chest', eyes=GLOW if sx > 0 else None)
        shroom(m, SH[sx] + V((sx * 0.3, 0.02, 0.1)), (sx * 0.9, 0.1, 0.8), 0.24, 0.15, mix(MAG, PINK, 0.4), STK, 'arm' + ('L' if sx > 0 else 'R'))
    for (az, rr, h, s) in ((20, 1.28, 0.36, 0.2), (48, 1.4, 0.24, 0.15), (-64, 1.3, 0.3, 0.18), (150, 1.3, 0.34, 0.2), (-140, 1.36, 0.26, 0.16), (95, 1.32, 0.22, 0.14)):
        d = V((math.sin(rad(az)), -math.cos(rad(az)), 0))
        shroom(m, d * rr + V((0, 0.04, 0.1)), d * 0.25 + V((0, 0, 1)), h, s, mix(MAG, PINK, 0.3), STK, 'sk%d' % (int((az % 360) / 60) % 6))
    # ---- supermarket: weigh-scale label and a REDUCED burst on the cap, a price tag for an earring
    pl, nl = cap_at(1.12, 292, 0.012)
    Ml = basis(nl, CQ @ Vector((math.cos(rad(292 + 90)), math.sin(rad(292 + 90)), 0)))
    label(m, pl, Ml, 0.62, 0.42, C('#f3efe2'), 'cap', bevel=0.004,
          bars=[(-0.38 + 0.065 * i, -0.12, 0.022 + 0.02 * ((i * 5) % 3 == 0), 0.5, BLACK) for i in range(12)] + [(-0.1, 0.33, 0.7, 0.14, BLACK), (0.36, -0.1, 0.2, 0.5, RED)])
    pb, nb = cap_at(1.5, 328, 0.014)
    Mb = basis(nb, CQ @ Vector((math.cos(rad(328 + 90)), math.sin(rad(328 + 90)), 0)))
    burst(m, pb, Mb, 0.27, C('#ffd21e'), 'cap', points=12, inner=0.8)
    label(m, pb + Mb @ Vector((0, 0, 0.016)), Mb, 0.4, 0.13, RED, 'cap', bars=[(-0.3 + 0.15 * i, 0, 0.09, 0.6, WHITE) for i in range(5)])
    price_tag(m, cw(1.98, 318, -0.12), 'tag', d=(0.1, -0.1, -1), s=4.0, side=(1, 1, 0))
    # ---- spores
    for bone, ph, zs in (('spA', 20, (2.9, 1.0, 2.0, 0.55)), ('spB', 65, (1.5, 2.6, 0.7, 3.2))):
        for k in range(4):
            a = rad(ph + 90 * k)
            rr = 2.35 + 0.3 * ((k + (bone == 'spB')) % 2)
            c = V((rr * math.cos(a), 0.2 + rr * math.sin(a), zs[k]))
            s = 0.1 - 0.012 * k
            orb(m, c, s, GLOW, bone, 'glow', n=8)
            orb(m, c, s * 0.55, GLOWL, bone, 'glow', n=6)
            orb(m, c + V((0.22, 0.1, 0.16)), s * 0.45, GLOW, bone, 'glow', n=6)

    # ---- animation
    CHP = V((0, -0.05, 0.8))                                                  # chest pivot

    def lean(beta, roll=0.0):
        """Bend at the waist (beta > 0 forward, roll > 0 toward +X): the cap and arms hang off 'body', so carry them along."""
        R = Euler((rad(beta), rad(roll), 0), 'XYZ').to_matrix()
        p = {'chest': P(rot=(beta, roll, 0))}
        for b, pv in (('cap', V((0, 0.25, 2.25))), ('armL', SH[1]), ('armR', SH[-1])):
            d = R @ (pv - CHP) - (pv - CHP)
            p[b] = P(loc=tuple(d), rot=(beta, roll, 0))
        return p

    def skirt(amp, f=1, tw=0.5):
        return lambda t: {'sk%d' % i: P(rot=lift(az, amp * (0.55 + 0.5 * sn(t * f, i / 6.0)), amp * tw * sn(t * f, i / 6.0 + 0.3))) for i, az in SK}

    def orbit(t, k=1.0, s=1.0):
        return {'spA': P(rot=(0, 0, 360 * k * t), loc=(0, 0, 0.1 * sn(t * 2)), s=(s, s, 1)), 'spB': P(rot=(0, 0, -360 * k * t), loc=(0, 0, 0.12 * sn(t * 2, 0.3)), s=(s, s, 1))}

    def idle(t):
        blink = bump(t, 0.43, 0.46, 0.5) + bump(t, 0.86, 0.885, 0.91)
        p = {'body': P(s=(1 + 0.01 * sn(t, 0.25), 1 + 0.01 * sn(t, 0.25), 1 + 0.015 * sn(t))),
             'head': P(rot=(2.5 * sn(t, 0.1), 0, 3.5 * sn(t, 0.35))), 'jaw': P(rot=(2 + 2 * sn(t, 0.2), 0, 0)),
             'lidL': P(rot=(3 * sn(t, 0.6) + 30 * blink, 0, 0)), 'lidR': P(rot=(3 * sn(t, 0.6) + 30 * blink, 0, 0)),
             'bud': P(rot=(5 * sn(t * 2), 5 * sn(t * 2, 0.3), 0)), 'tag': P(rot=(8 * sn(t, 0.2), 10 * sn(t, 0.45), 0)),
             'foreL': P(rot=(-5 + 5 * sn(t, 0.3), 0, 0)), 'foreR': P(rot=(-5 + 5 * sn(t, 0.8), 0, 0))}
        p = merge(p, lean(1.5 * sn(t), 1.2 * sn(t, 0.3)), skirt(3.5)(t), orbit(t),
                  {'cap': P(loc=(0, 0, 0.03 * sn(t, 0.15)), rot=(2 * sn(t, 0.2), 1.5 * sn(t, 0.45), 0), s=(1 + 0.012 * sn(t * 2), 1 + 0.012 * sn(t * 2), 1 - 0.015 * sn(t * 2))),
                   'armL': P(rot=(2 * sn(t, 0.2), 2.5 * sn(t), 0)), 'armR': P(rot=(2 * sn(t, 0.7), -2.5 * sn(t), 0))})
        return p

    def move(t):
        p = {'body': P(loc=(0, 0, 0.05 + 0.05 * sn(t * 2))), 'head': P(rot=(-4 + 2 * sn(t * 2, 0.2), 0, -3 * sn(t))), 'jaw': P(rot=(3 + 2 * sn(t * 2), 0, 0)),
             'bud': P(rot=(9 * sn(t * 2, 0.1), 8 * sn(t, 0.3), 0)), 'tag': P(rot=(16 * sn(t * 2, 0.2), 14 * sn(t, 0.45), 0)),
             'foreL': P(rot=(-12 + 9 * sn(t, 0.15), 0, 0)), 'foreR': P(rot=(-12 + 9 * sn(t, 0.65), 0, 0))}
        p = merge(p, lean(6 + 2 * sn(t * 2), 3.5 * sn(t)), skirt(9, 1, 0.9)(t), orbit(t),
                  {'cap': P(loc=(0, 0, 0.05 * sn(t * 2, 0.2)), rot=(-5 + 4 * sn(t * 2, 0.25), -3 * sn(t, 0.1), 0)),
                   'armL': P(rot=(-16 + 8 * sn(t), 3 * sn(t), 0)), 'armR': P(rot=(-16 + 8 * sn(t, 0.5), -3 * sn(t), 0))})
        return p

    def attack(t):
        w = bump(t, 0.0, 0.3, 0.5); k = bump(t, 0.38, 0.55, 1.0); hitk = seg(t, 0.4, 0.55) * (1 - seg(t, 0.7, 1.0)); jig = bump(t, 0.5, 0.6, 0.85)
        # The slam: she rears, then drives the whole cap forward and down flat (it squashes wide on the hit). The cap
        # stays level instead of tipping over her brow, and her head comes up under the rim, so the game camera
        # (above and in front) sees the face and the open jaw right through the strike.
        p = {'body': P(loc=(0, 0.1 * w - 0.36 * k, 0.06 * w - 0.05 * k)), 'head': P(rot=(-10 * w - 9 * k, 0, 0), loc=(0, -0.1 * k, -0.03 * k)), 'jaw': P(rot=(14 * w + 26 * k, 0, 0)),
             'lidL': P(rot=(-16 * w - 22 * k, 0, 0)), 'lidR': P(rot=(-16 * w - 22 * k, 0, 0)),
             'bud': P(rot=(-18 * w + 26 * k, 0, 0)), 'tag': P(rot=(-25 * w + 35 * k, 0, 0)),
             'foreL': P(rot=(-42 * w + 4 * k, 0, 0)), 'foreR': P(rot=(-42 * w + 4 * k, 0, 0))}
        p = merge(p, lean(-11 * w + 12 * k), skirt(4, 2)(t), orbit(t, 0.6 * seg(t, 0.25, 1.0), 1 + 0.6 * k),
                  {'cap': P(loc=(0, 0.14 * k, 0.1 * w - 0.1 * k), rot=(-12 * w - 19 * k, 0, 0), s=(1 + 0.11 * jig, 1 + 0.11 * jig, 1 - 0.16 * jig)),
                   'armL': P(rot=(-125 * w - 20 * hitk, 22 * w, 0)), 'armR': P(rot=(-125 * w - 20 * hitk, -22 * w, 0))},
                  {'sk%d' % i: P(rot=lift(az, 9 * k)) for i, az in SK})
        return p

    def hit(t):
        k = bump(t, 0.0, 0.25, 1.0)
        p = {'head': P(rot=(-10 * k, 0, 8 * k)), 'jaw': P(rot=(16 * k, 0, 0)), 'lidL': P(rot=(32 * k, 0, 0)), 'lidR': P(rot=(32 * k, 0, 0)),
             'bud': P(rot=(0, 22 * k * sn(t * 3), 0)), 'tag': P(rot=(0, 40 * k, 0)), 'foreL': P(rot=(-24 * k, 0, 0)), 'foreR': P(rot=(-24 * k, 0, 0))}
        return merge(p, lean(-9 * k, 5 * k), orbit(t, 0.1, 1 + 0.35 * k),
                     {'cap': P(rot=(-7 * k, 7 * k * sn(t * 3), 0), s=(1 + 0.05 * k, 1 + 0.05 * k, 1 - 0.08 * k)),
                      'armL': P(rot=(-20 * k, 18 * k, 0)), 'armR': P(rot=(-20 * k, -18 * k, 0))},
                     {'sk%d' % i: P(rot=lift(az, 8 * k)) for i, az in SK})

    # death: a shudder, then the stalk withers and the great cap settles over her like a shroud; the spores wink out
    tg = {'cap': ((0, -0.1, 0.63), Euler((rad(22), rad(3), rad(8)), 'XYZ').to_matrix()),
          'tag': (None, aim((0, 0, 0), (0.1, -0.1, -1), (0.7, -0.7, -0.1))),
          'armL': ((0.95, -0.55, 0.44), aim(SH[1], EL[1], (0.9, -0.45, 0.0))), 'foreL': (None, aim(EL[1], WR[1], (0.75, -0.66, 0.16), roll=-40)),
          'armR': ((-0.95, -0.5, 0.44), aim(SH[-1], EL[-1], (-0.95, -0.3, 0.0))), 'foreR': (None, aim(EL[-1], WR[-1], (-0.85, -0.52, 0.16), roll=40))}
    fin = settle(m, tg, report='mother_mycel' if DEBUG else None)

    def death(t):
        st = bump(t, 0.0, 0.12, 0.3); col = seg(t, 0.22, 0.64); land = bump(t, 0.62, 0.7, 0.84); a = seg(t, 0.24, 0.66)
        shake = (1 - seg(t, 0.25, 0.5)) * seg(t, 0.0, 0.08)
        p = {'body': P(loc=(0, 0, 0.04 * land)),
             'chest': P(loc=(0, 0, -0.3 * col), rot=(-7 * st + 6 * sn(t * 8) * shake, 5 * sn(t * 7) * shake, 0), s=(1 + 0.25 * col, 1 + 0.25 * col, 1 - 0.72 * col)),
             'head': P(rot=(-12 * st + 30 * col, 0, 8 * col), s=1 - 0.3 * col), 'jaw': P(rot=(22 * st + 8 * col, 0, 0)),
             'lidL': P(rot=(-20 * st + 36 * seg(t, 0.3, 0.6), 0, 0)), 'lidR': P(rot=(-20 * st + 36 * seg(t, 0.34, 0.64), 0, 0)),
             'cap': plus(toward(fin, 'cap', a, hop=0.08 * st + 0.07 * land),
                         P(rot=(-8 * st + 5 * sn(t * 3) * (1 - a) * seg(t, 0.2, 0.3), 6 * sn(t * 3, 0.25) * (1 - a) * seg(t, 0.1, 0.3), 0), s=(1 + 0.06 * land, 1 + 0.06 * land, 1 - 0.1 * land))),
             'tag': toward(fin, 'tag', seg(t, 0.3, 0.7)), 'bud': P(rot=(14 * sn(t * 5) * (1 - seg(t, 0.6, 0.95)), 10 * land, 0)),
             'spA': P(rot=(0, 0, 200 * t), loc=(0, 0, 0.5 * seg(t, 0.2, 0.9)), s=max(0.01, 1 + 0.4 * st - seg(t, 0.45, 0.92))),
             'spB': P(rot=(0, 0, -200 * t), loc=(0, 0, 0.4 * seg(t, 0.2, 0.9)), s=max(0.01, 1 + 0.4 * st - seg(t, 0.5, 0.97)))}
        for b, dl in (('armL', 0.0), ('armR', 0.05), ('foreL', 0.04), ('foreR', 0.09)):
            aa = seg(t, 0.24 + dl, 0.64 + dl)
            p[b] = plus(toward(fin, b, aa), P(rot=(-50 * st * (1 - aa), 0, 0)))
        for i, az in SK:
            p['sk%d' % i] = P(rot=lift(az, 9 * st * (0.6 + 0.5 * sn(t * 4, i / 6.0)) + 5 * land))
        return p

    m.clip('idle', 3.6, idle, True)
    m.clip('move', 1.6, move, True)
    m.clip('attack', 0.62, attack, False)
    m.clip('hit', 0.36, hit, False)
    m.clip('death', 1.8, death, False)
    if DEBUG:
        floor_check(m, [('idle', 0.25), ('idle', 0.75), ('move', 0.25), ('move', 0.6), ('attack', 0.3), ('attack', 0.5), ('attack', 0.55), ('attack', 0.7), ('hit', 0.25)]
                    + [('death', x / 10) for x in range(1, 11)])
        if os.environ.get('AOTD_BOSS_DEBUG') == 'only':
            raise SystemExit(0)


# ------------------------------------------------------------------ boss_freezerburn
# Old Freezerburn: a frost giant wedged in a supermarket chest freezer, which he drags along by his fists.
# White enamel box with chrome trim, a red price strip, an energy label, one glass lid shoved aside, ice and frozen
# food spilling out; above it a hulking ice-blue torso, frost-crusted arms, an icicle beard and cold glowing eyes.

def carton(m, c, size, col, bone, rot=None, band=None, disc=None, bevel=0.012):
    """Frozen-food box: a bevelled carton with an optional white band and a round picture on its top face."""
    M = Model._M(c, rot)
    sx, sy, sz = size
    m.box(c, size, col, bone, rot=rot, bevel=bevel)
    if band is not None:
        m.box(M @ V((0, sy * 0.22, 0)), (sx + 0.006, sy * 0.3, sz + 0.006), band, bone, rot=rot)
    if disc is not None:
        R = _rotm(rot)
        m.cyl(M @ V((-sx * 0.12, -sy * 0.14, sz * 0.5 - 0.004)), M @ V((-sx * 0.12, -sy * 0.14, sz * 0.5 + 0.008)), min(sx, sy) * 0.28, disc, bone, n=10)


def glass_lid(m, c, size, bone, rot, glass, frame, cracks=None):
    """Sliding freezer lid: a glass pane in a chrome frame with a grab bar."""
    M = Model._M(c, rot)
    w, d, h = size
    m.box(c, (w - 0.05, d - 0.05, h * 0.6), glass, bone, rot=rot, mat='gloss')
    for sy in (1, -1):
        m.box(M @ V((0, sy * (d / 2 - 0.03), 0)), (w, 0.07, h), frame, bone, rot=rot, bevel=0.012, mat='satin')
    for sx in (1, -1):
        m.box(M @ V((sx * (w / 2 - 0.03), 0, 0)), (0.07, d, h), frame, bone, rot=rot, bevel=0.012, mat='satin')
    m.box(M @ V((w * 0.28, 0, h * 0.5 + 0.02)), (0.06, d * 0.5, 0.045), frame, bone, rot=rot, bevel=0.012, mat='satin')
    for (x0, y0, x1, y1) in (cracks or ()):
        a = M @ V((x0 * w, y0 * d, h * 0.32)); b = M @ V((x1 * w, y1 * d, h * 0.32))
        m.cone(a, b, 0.012, 0.004, WHITE, bone, n=3)


def scale_about(m, bones, pivot, s):
    """Scale everything bound to `bones` (pieces and the bone pivots) about a point: an oversized head, say.
    Call it before the paints for that part are added."""
    pv = V(pivot)
    for pc in m.pieces:
        if pc['bone'] in bones:
            pc['v'] = [pv + (v - pv) * s for v in pc['v']]
    for b in bones:
        h, par = m.bones[b]
        m.bones[b] = (pv + (h - pv) * s, par)


@model('boss_freezerburn', tris=22000, size=3.65)
def boss_freezerburn(m):
    ICE = C('#62a8e0'); ICEL = C('#b6e0f8'); ICED = C('#2f66a8'); NAVY = C('#15254a'); FROST = C('#f2faff')
    GLOW = C('#7fe9ff'); ENAM = C('#eef1ec'); ENAMD = C('#bfc8ca'); CHROME = C('#aab6c2'); REDS = C('#d42a22'); GLASS = C('#96cfe6'); DARK = C('#131a2a')
    m.noise = 0.08
    W, D, Z0, ZT, FY = 2.1, 1.3, 0.1, 1.02, 0.03
    fy, by = FY - D / 2, FY + D / 2
    H = Blob((0, -0.38, 2.72), (0.46, 0.45, 0.48), (-8, 0, 0))
    HP = V((0, -0.2, 2.4)); HS = 1.22                                          # the head is built small, then blown up about the neck
    hp = lambda p: HP + (V(p) - HP) * HS
    SH = {1: V((0.9, 0.0, 2.28)), -1: V((-0.9, 0.0, 2.28))}
    EL = {1: V((1.28, -0.42, 1.5)), -1: V((-1.26, -0.4, 1.5))}
    WR = {1: V((0.86, -1.02, 0.8)), -1: V((-0.8, -1.0, 0.76))}
    FI = {1: V((0.72, -1.2, 0.46)), -1: V((-0.66, -1.16, 0.42))}
    KS = {1: 1.12, -1: 1.0}                                                    # his left is the club arm
    # ---- skeleton
    m.bone('body', (0, FY, 0.1))
    BP = V((0, FY, 0.1))
    RIDERS = {'lid': V((0.76, FY, 1.12)), 'box1': V((0.1, fy - 0.05, 1.07)), 'box3': V((-0.5, -0.32, 1.2))}      # loose things: they ride the freezer until it throws them
    for b, pv in RIDERS.items():
        m.bone(b, pv)
    m.bone('box2', (0.1, -1.75, 0.06))
    m.bone('cord1', (-0.7, by, 0.22)); m.bone('cord2', (-0.35, by + 0.66, 0.05), 'cord1')
    m.bone('waist', (0, 0.05, 1.0), 'body')
    m.bone('chest', (0, 0.0, 1.55), 'waist')
    m.bone('back', (0, 0.6, 2.3), 'chest')
    m.bone('head', (0, -0.16, 2.46), 'chest')
    m.bone('jaw', (0, -0.42, 2.6), 'head')
    EYE = {}
    for sx, nm in ((1, 'eyeL'), (-1, 'eyeR')):
        EYE[sx] = H.at(sx * 25, 9)
        m.bone(nm, EYE[sx][0], 'head')
    MC = V((0, -1.02, 2.5))
    m.bone('mist1', MC, 'head'); m.bone('mist2', MC, 'head')
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, SH[sx], 'chest'); m.bone('fore' + nm, EL[sx], 'arm' + nm); m.bone('spike' + nm, SH[sx] + V((sx * 0.15, 0.05, 0.3)), 'arm' + nm)

    # ---- the chest freezer
    m.box((0, FY, (Z0 + ZT) / 2), (W, D, ZT - Z0), ENAM, 'body', bevel=0.07, mat='gloss')
    for sx in (1, -1):
        for sy in (1, -1):
            m.cyl((sx * (W / 2 - 0.16), FY + sy * (D / 2 - 0.16), 0.0), (sx * (W / 2 - 0.16), FY + sy * (D / 2 - 0.16), Z0 + 0.03), 0.075, DARK, 'body', n=8)
    for sy in (1, -1):
        m.box((0, FY + sy * (D / 2 - 0.045), ZT + 0.025), (W + 0.04, 0.11, 0.08), CHROME, 'body', bevel=0.02, mat='satin')
    for sx in (1, -1):
        m.box((sx * (W / 2 - 0.035), FY, ZT + 0.025), (0.11, D + 0.02, 0.08), CHROME, 'body', bevel=0.02, mat='satin')
    m.box((0, FY, ZT - 0.02), (W - 0.2, D - 0.2, 0.06), DARK, 'body')
    m.box((0, fy - 0.01, Z0 + 0.06), (W - 0.12, 0.03, 0.09), ENAMD, 'body', bevel=0.01)                 # kick strip
    m.box((0, fy - 0.014, ZT - 0.13), (W - 0.14, 0.035, 0.17), REDS, 'body', bevel=0.012)                # price strip
    for i, x in enumerate((-0.76, -0.32, 0.26, 0.72)):
        m.box((x, fy - 0.036, ZT - 0.13), (0.3, 0.014, 0.13), WHITE, 'body')
        m.box((x - 0.06, fy - 0.045, ZT - 0.115), (0.12, 0.008, 0.06), BLACK, 'body')
        m.box((x + 0.08, fy - 0.045, ZT - 0.15), (0.08, 0.008, 0.035), REDS if i % 2 else BLACK, 'body')
    FM = basis((0, -1, 0), (1, 0, 0))
    burst(m, (-0.52, fy - 0.012, 0.48), FM, 0.3, C('#ffd21e'), 'body', points=12, inner=0.8)
    label(m, V((-0.52, fy - 0.03, 0.48)), FM, 0.42, 0.14, REDS, 'body', bars=[(-0.3 + 0.15 * i, 0, 0.09, 0.6, WHITE) for i in range(5)])
    label(m, V((0.62, fy - 0.006, 0.6)), FM, 0.4, 0.13, C('#2f66c8'), 'body', bars=[(-0.25 + 0.17 * i, 0, 0.1, 0.5, WHITE) for i in range(4)], bevel=0.004)   # brand badge
    SM = basis((1, 0, 0), (0, 1, 0))                                           # the +X end: vent grille and energy label
    m.box((W / 2 + 0.004, FY + 0.26, 0.34), (0.03, 0.56, 0.3), DARK, 'body', bevel=0.008)
    for k in range(4):
        m.box((W / 2 + 0.02, FY + 0.26, 0.23 + 0.07 * k), (0.02, 0.5, 0.025), ENAMD, 'body')
    label(m, V((W / 2 + 0.008, FY - 0.3, 0.56)), SM, 0.36, 0.52, WHITE, 'body',
          bars=[(-0.28 + 0.07 * i, 0.28 - 0.14 * i, 0.3 + 0.14 * i, 0.1, c) for i, c in enumerate((C('#2e9a48'), C('#8cc63e'), C('#f2d21e'), C('#f08a1e'), REDS))] + [(0, 0.44, 0.9, 0.08, BLACK)])
    rnd = random.Random(8)
    for i in range(12):                                                       # icicles under the rim
        x = -0.94 + 1.88 * i / 11
        L = 0.14 + 0.24 * rnd.random()
        m.cone((x, fy - 0.035, ZT - 0.01), (x + 0.01, fy - 0.04, ZT - 0.01 - L), 0.05, 0.0, ICEL if i % 2 else FROST, 'body', n=5, mat='gloss')
    for i in range(6):
        y = fy + 0.14 + 0.2 * i
        L = 0.16 + 0.3 * rnd.random()
        m.cone((W / 2 + 0.03, y, ZT - 0.02), (W / 2 + 0.035, y, ZT - 0.02 - L), 0.05, 0.0, FROST if i % 2 else ICEL, 'body', n=5, mat='gloss')
    for (c, r, rot) in (((0.76, fy - 0.01, 0.34), (0.3, 0.03, 0.22), (0, 20, 0)), ((-0.9, fy - 0.01, 0.74), (0.2, 0.03, 0.16), (0, -30, 0)), ((W / 2 + 0.005, FY + 0.3, 0.78), (0.03, 0.34, 0.16), (10, 0, 0)),
                        ((-0.66, by + 0.01, 0.42), (0.26, 0.03, 0.2), (0, 10, 0)), ((-W / 2 - 0.005, FY - 0.1, 0.5), (0.03, 0.4, 0.3), (-15, 0, 0))):
        m.ell(c, r, FROST, 'body', rot=rot, fuse=None, sub=2)                 # frost bloom on the enamel
    # lids: one still in its track and cracked, the other shoved aside and propped on the ice
    glass_lid(m, (-0.72, FY, ZT + 0.09), (0.64, D - 0.1, 0.05), 'body', (0, 0, 0), GLASS, CHROME, cracks=((-0.3, -0.3, 0.1, 0.05), (0.1, 0.05, 0.35, -0.2), (0.1, 0.05, 0.2, 0.36), (-0.1, 0.4, 0.1, 0.05)))
    LIDR = (5, 21, 9)
    glass_lid(m, (0.94, FY + 0.06, ZT + 0.27), (0.76, D - 0.1, 0.05), 'lid', LIDR, GLASS, CHROME)
    # ice heaped round his middle, spilling over the rim
    for (c, r) in (((0.52, -0.38, 1.06), (0.42, 0.26, 0.2)), ((-0.28, -0.44, 1.04), (0.36, 0.22, 0.18)), ((0.58, 0.34, 1.06), (0.36, 0.26, 0.2)), ((-0.38, 0.42, 1.02), (0.4, 0.2, 0.16)),
                   ((0.1, -0.52, 1.06), (0.3, 0.16, 0.16)), ((0.86, -0.02, 1.02), (0.2, 0.36, 0.2))):
        m.ell(c, r, FROST, 'body', fuse='ice', mat='gloss')
    for (a, b, r0, r1) in (((0.4, fy + 0.04, 1.08), (0.42, fy - 0.07, 0.7), 0.13, 0.06), ((-0.14, fy + 0.04, 1.06), (-0.15, fy - 0.07, 0.8), 0.11, 0.05), ((0.78, fy + 0.04, 1.08), (0.8, fy - 0.07, 0.62), 0.12, 0.05),
                           ((W / 2 - 0.02, -0.2, 1.06), (W / 2 + 0.07, -0.22, 0.74), 0.12, 0.05)):
        m.cap(a, b, r0, r1, FROST, 'body', fuse='ice', mat='gloss')
    for i, (x, y, z, s, col) in enumerate(((0.66, -0.32, 1.24, 0.2, ICEL), (0.36, -0.5, 1.22, 0.16, ICE), (-0.22, -0.48, 1.19, 0.18, ICEL), (0.7, 0.32, 1.24, 0.2, ICE), (-0.42, 0.42, 1.16, 0.17, ICEL),
                                           (0.9, 0.0, 1.18, 0.15, ICE), (0.52, -0.08, 1.22, 0.14, ICEL), (0.02, -0.6, 1.18, 0.13, ICE))):
        m.box((x, y, z), (s, s, s), col, 'body', rot=(17 * i, 31 * i, 43 * i), bevel=s * 0.14, mat='gloss')
    # frozen food
    B1R = (58, 0, 12)
    carton(m, (0.1, fy - 0.1, 1.09), (0.52, 0.52, 0.07), C('#e2582a'), 'box1', rot=B1R, band=C('#f6e9c8'), disc=C('#f2c15a'))           # pizza, half out
    carton(m, (0.14, -1.78, 0.065), (0.4, 0.26, 0.11), C('#2f66c8'), 'box2', rot=(0, 0, 24), band=WHITE, disc=C('#f0a030'))            # fish fingers on the floor
    carton(m, (-0.2, -1.62, 0.055), (0.3, 0.38, 0.09), C('#f2c230'), 'box2', rot=(0, 0, -18), band=REDS, bevel=0.025)                  # oven chips
    B3R = (12, 8, -32)
    carton(m, (-0.5, -0.32, 1.22), (0.34, 0.24, 0.09), C('#3fae5a'), 'box3', rot=B3R, band=C('#f4f0e0'), bevel=0.03)                    # peas
    m.cyl((0.44, 0.36, 1.16), (0.52, 0.42, 1.34), 0.14, C('#ee8eac'), 'body', n=10, bevel=0.02)                                         # ice-cream tub
    m.cyl((0.515, 0.416, 1.33), (0.53, 0.428, 1.365), 0.15, C('#f6e9c8'), 'body', n=10, bevel=0.01)
    # power cord trailing behind
    cp = [(-0.7, by - 0.02, 0.22), (-0.78, by + 0.26, 0.06), (-0.56, by + 0.52, 0.045), (-0.3, by + 0.7, 0.045), (0.08, by + 0.78, 0.045), (0.4, by + 0.62, 0.045)]
    m.tube(cp, 0.04, DARK, bones=['cord1', 'cord1', 'cord1', 'cord2', 'cord2'], fuse=None, n=5, sub=2)
    PM = basis((0.9, -0.44, 0), (0, 0, 1))
    m.box(V(cp[-1]) + V((0.07, -0.035, 0.01)), (0.1, 0.14, 0.1), DARK, 'cord2', rot=PM, bevel=0.02)
    for sg in (1, -1):
        q = V(cp[-1]) + V((0.11, -0.055, 0.01)) + PM @ Vector((0, sg * 0.035, 0))
        m.cyl(q, q + PM @ Vector((0, 0, 0.08)), 0.012, CHROME, 'cord2', n=5, mat='satin')

    # ---- the giant: torso
    m.ell((0, 0.05, 1.2), (0.6, 0.5, 0.5), ICE, 'waist')
    m.ell((0, 0.02, 1.56), (0.76, 0.56, 0.48), ICE, 'chest')
    m.ell((0, -0.06, 2.0), (0.92, 0.62, 0.56), ICE, 'chest')
    for sx in (1, -1):
        m.ell((sx * 0.38, -0.5, 2.08), (0.4, 0.24, 0.3), ICE, 'chest')                                # slabs of chest
    m.ell((0, 0.14, 2.4), (0.68, 0.48, 0.3), ICE, 'chest')
    m.ell((0, 0.42, 2.16), (0.6, 0.38, 0.48), ICE, 'chest')                                           # hump
    # ---- head (built at 1 : 1.22, scaled up below)
    m.cap((0, -0.02, 2.36), (0, -0.26, 2.6), 0.36, 0.34, ICE, 'head')
    m.ell(H.c, H.r, ICE, 'head', rot=H.rot, sub=3)
    m.ell(H.at(0, 28, -0.04)[0], (0.5, 0.2, 0.15), ICE, 'head', rot=(-8, 0, 0))                        # brow shelf
    pn, nn = H.at(0, -2, 0.02)
    m.ell(pn, (0.12, 0.15, 0.2), ICE, 'head')
    m.cap(pn + V((0, 0, 0.06)), pn + V((0, -0.2, -0.1)), 0.11, 0.09, ICE, 'head')                      # craggy nose
    for sx in (1, -1):
        m.ell(H.at(sx * 47, -6, -0.06)[0], (0.2, 0.17, 0.2), ICE, 'head')                             # cheekbones
    AZM = 42
    el_u = lambda s: -22 + 6 * s * s
    el_l = lambda s: -31 + 13 * s * s
    el_b = lambda s: -54 + 30 * s * s

    def mouth_fn(s, v):
        s = (s * 2 - 1) * 0.985
        return H.at(AZM * s, el_u(s) + (el_b(s) - el_u(s)) * v, 0.02)
    patch(m, mouth_fn, 10, 4, DARK, 'head', depth=0.08)
    m.tube([H.at(AZM * s, el_l(s) - 10, 0.09)[0] for s in (-1.04, -0.6, -0.2, 0.2, 0.6, 1.04)], [0.08, 0.13, 0.15, 0.15, 0.13, 0.08], ICE, 'jaw', fuse='j')
    m.ell(H.at(0, -54, 0.0)[0], (0.36, 0.26, 0.2), ICE, 'jaw', fuse='j')
    for i in range(6):                                                        # teeth: small above, tusks below
        s = -0.75 + 1.5 * i / 5
        p, n = H.at(AZM * s, el_u(s) + 1, 0.04)
        q = H.at(AZM * s, el_u(s) - 14, 0.08)[0]
        m.cone(p, p + (q - p).normalized() * 0.09, 0.04, 0.0, FROST, 'head', n=4, mat='gloss')
    for i, s in enumerate((-0.66, -0.3, 0.0, 0.3, 0.66)):
        p, n = H.at(AZM * s, el_l(s) - 3, 0.17)
        q = H.at(AZM * s * 1.04, el_l(s) + 20, 0.24)[0]
        big = i in (0, 4)
        m.cone(p - (q - p).normalized() * 0.04, p + (q - p).normalized() * (0.3 if big else 0.1), 0.075 if big else 0.04, 0.0, FROST, 'jaw', n=5, mat='gloss')
    for sx, nm in ((1, 'eyeL'), (-1, 'eyeR')):                                # eyes under a frost brow
        p, n = EYE[sx]
        ps, M = H.frame(sx * 25, 9, -0.03)
        m.ell(ps, (0.17, 0.13, 0.07), DARK, 'head', rot=M, fuse=None, sub=2)
        m.eye(p + n * 0.03, 0.1, n + V((0, -0.1, 0.3)), nm, glow=GLOW)
        pb, Mb = H.frame(sx * 26, 30, 0.07, roll=sx * 17)
        m.box(pb, (0.44, 0.17, 0.15), FROST, 'head', rot=Mb, bevel=0.045)
        for j in range(3):                                                    # icicles off the brow
            a = pb + Mb @ Vector((sx * (0.06 + 0.12 * j), -0.07, 0.03))
            m.cone(a, a + V((0, -0.03, -0.1 - 0.05 * j)), 0.035, 0.0, ICEL, 'head', n=4, mat='gloss')
        a, _ = H.at(sx * 9, -15, 0.06)                                         # moustache
        b = H.at(sx * 50, -26, 0.2)[0] + V((sx * 0.1, 0, -0.16))
        m.cone(a, b, 0.085, 0.0, FROST, 'head', n=5, mat='gloss')
    rnd = random.Random(21)
    for i in range(11):                                                       # beard of icicles on the jaw
        s = -1 + 2 * i / 10
        p, n = H.at(56 * s, -50 + 16 * s * s - 4 * (i % 2), 0.06)
        L = (0.86 - 0.5 * abs(s)) * (0.85 + 0.3 * rnd.random())
        r = 0.105 - 0.03 * abs(s)
        m.cone(p + V((0, 0, 0.08)), p + n * 0.12 * L + V((0.03 * s, -0.04 * L, -L)), r, 0.0, FROST if i % 2 else ICEL, 'jaw', n=5, mat='gloss')
    for i, (az, el, L, r) in enumerate(((0, 68, 0.42, 0.13), (38, 60, 0.36, 0.11), (-40, 60, 0.34, 0.11), (80, 48, 0.3, 0.1), (-84, 48, 0.28, 0.1), (160, 70, 0.3, 0.1))):
        p, n = H.at(az, el, -0.06)                                             # crown of ice swept back off his skull
        crystal(m, p, p + (n * 0.6 + V((0, 0.45, 0.7))).normalized() * L, r, ICEL if i % 2 else FROST, 'head', tw=20 * i)
    for bone, off in (('mist1', V((0.0, 0, 0))), ('mist2', V((0.08, -0.04, 0.05)))):                  # breath
        c = (HP + (MC - HP) / HS) + off
        orb(m, c, 0.085, GLOW, bone, 'glow', n=8)
        orb(m, c + V((0.13, -0.09, 0.07)), 0.06, GLOW, bone, 'glow', n=6)
        orb(m, c + V((-0.12, -0.05, -0.05)), 0.05, GLOW, bone, 'glow', n=6)
        orb(m, c + V((0.03, -0.14, 0.1)), 0.04, GLOW, bone, 'glow', n=6)
        orb(m, c + V((0.0, -0.03, 0.012)), 0.05, light(GLOW, 0.7), bone, 'glow', n=6)
    scale_about(m, ('head', 'jaw', 'eyeL', 'eyeR', 'mist1', 'mist2'), HP, HS)
    m.bones['mist1'] = (MC.copy(), 'head'); m.bones['mist2'] = (MC.copy(), 'head')

    # ---- arms: frost-crusted, knuckles on the floor in front of the freezer
    for sx, nm in ((1, 'L'), (-1, 'R')):
        arm, fore = 'arm' + nm, 'fore' + nm
        k = KS[sx]
        sh, el, wr, fi = SH[sx], EL[sx], WR[sx], FI[sx]
        m.ell(sh + V((sx * 0.08, 0, 0.04)), (0.47, 0.45, 0.45), ICE, arm, fuse=arm)
        m.tube([sh, sh.lerp(el, 0.5) + V((sx * 0.1, 0, 0.06)), el, el.lerp(wr, 0.55) + V((sx * 0.06, 0.02, 0)), wr], [0.36, 0.32, 0.26, 0.31 * k, 0.33 * k], ICE, bones=[arm, arm, fore, fore], fuse=arm)
        m.ell(sh.lerp(el, 0.45) + V((sx * 0.1, -0.06, 0.02)), (0.31, 0.31, 0.36), ICE, arm, fuse=arm)        # bicep
        m.ell(el + V((sx * 0.04, 0.1, 0)), 0.28, ICE, fore, fuse=arm)
        m.ell(el.lerp(wr, 0.5) + V((sx * 0.07, 0.04, 0.03)), (0.36 * k, 0.36 * k, 0.4 * k), ICE, fore, fuse=arm)    # forearm
        m.ell(fi + V((0, 0.04, 0.03)), (0.4 * k, 0.41 * k, 0.36 * k), ICE, fore, fuse=arm)                  # fist
        for j in range(4):
            fx = 0.3 - 0.2 * j
            b0 = fi + V((sx * fx * k, -0.25 * k, 0.08 * k)); b1 = b0 + V((sx * fx * 0.2 * k, -0.26 * k, -0.03 * k)); b2 = b1 + V((0, -0.05 * k, -0.3 * k))
            b2.z = max(b2.z, 0.13 * k)
            m.tube([b0, b1, b2], [0.17 * k, 0.155 * k, 0.11 * k], ICE, fore, fuse=arm)
        t0 = fi + V((-sx * 0.32 * k, -0.04, -0.02))
        m.tube([t0, t0 + V((-sx * 0.17 * k, -0.2 * k, -0.02)), t0 + V((-sx * 0.17 * k, -0.36 * k, -0.17 * k))], [0.16 * k, 0.145 * k, 0.1 * k], ICE, fore, fuse=arm)
        # frost on top, navy underneath
        m.paint(el.lerp(wr, 0.55), (0.66, 0.66, 0.7), mix(ICED, NAVY, 0.3), 0.9, hard=0.8)        # the forearm runs darker
        m.paint(fi + V((0, -0.2, -0.1)), (0.7, 0.7, 0.56), mix(ICED, NAVY, 0.45), 0.9)
        m.paint(fi + V((0, -0.34, -0.22)), (0.6, 0.5, 0.3), NAVY, 0.85)                                # fingers
        m.paint(el + V((-sx * 0.16, -0.16, -0.2)), (0.32, 0.36, 0.42), NAVY, 0.7)
        m.paint(sh + V((-sx * 0.16, -0.1, -0.42)), (0.34, 0.4, 0.34), NAVY, 0.7)
        m.paint(sh + V((sx * 0.1, 0.02, 0.38)), (0.56, 0.52, 0.3), FROST, 0.92)
        m.paint(el.lerp(wr, 0.4) + V((sx * 0.16, 0.2, 0.3)), (0.36, 0.38, 0.34), FROST, 0.8)
        m.paint(fi + V((0, 0.04, 0.38 * k)), (0.42 * k, 0.42 * k, 0.22), FROST, 0.9)
        # knuckle blocks, forearm shards, elbow spike
        for j in range(4):
            fx = 0.3 - 0.2 * j
            m.box(fi + V((sx * fx * k, -0.26 * k, 0.29 * k)), (0.18 * k, 0.2 * k, 0.15 * k), ICEL if j % 2 else FROST, fore, rot=(-16, 9 * (j - 1.5), sx * 14 * (j - 1.5)), bevel=0.035, mat='gloss')
        for j, (f, L, r) in enumerate(((0.18, 0.4, 0.1), (0.45, 0.5, 0.115), (0.72, 0.38, 0.095))):
            p = el.lerp(wr, f) + V((sx * 0.27 * k, 0.16, 0.14))
            crystal(m, p - V((sx * 0.1, 0.05, 0.05)), p + V((sx * 0.75, 0.5, 0.45)).normalized() * L * k, r * k, ICEL if j % 2 else FROST, fore, tw=25 * j)
        crystal(m, el + V((sx * 0.1, 0.18, 0.0)), el + V((sx * 0.4, 0.56, 0.1)), 0.12, ICEL, fore)
        SB = Blob(sh + V((sx * 0.08, 0, 0.04)), (0.47, 0.45, 0.45))                                    # fissures
        for path in ([(sx * 30, 30), (sx * 44, 12), (sx * 34, -4), (sx * 50, -22)], [(sx * 110, 26), (sx * 96, 8), (sx * 112, -8)]):
            pp = [SB.at(a, e, 0.03) for a, e in path]
            ribbon(m, [p for p, _ in pp], [q for _, q in pp], [0.0 if i in (0, len(path) - 1) else 0.045 for i in range(len(path))], 0.02, NAVY, arm)
        FB = Blob(el.lerp(wr, 0.5) + V((sx * 0.07, 0.04, 0.03)), (0.36 * k, 0.36 * k, 0.4 * k))
        for path in ([(sx * 20, 40), (sx * 8, 20), (sx * 24, 2), (sx * 10, -18)], [(sx * 70, 10), (sx * 84, -8), (sx * 72, -26)]):
            pp = [FB.at(a, e, 0.03) for a, e in path]
            ribbon(m, [p for p, _ in pp], [q for _, q in pp], [0.0 if i in (0, len(path) - 1) else 0.045 for i in range(len(path))], 0.02, NAVY, fore)
    # shoulder crystals (the left stack is the big one) and a ridge down the back
    for sx, nm, spec in ((1, 'L', ((0.1, 0.0, 0.3, 0.84, 0.19, (0.25, 0.1, 1)), (0.34, -0.1, 0.2, 0.66, 0.15, (0.8, -0.1, 0.8)), (-0.1, 0.22, 0.26, 0.7, 0.15, (-0.1, 0.5, 1)),
                                    (0.38, 0.2, 0.12, 0.5, 0.13, (1, 0.5, 0.45)), (0.1, -0.28, 0.24, 0.44, 0.12, (0.2, -0.5, 1)))),
                         (-1, 'R', ((0.1, 0.02, 0.3, 0.64, 0.16, (0.3, 0.1, 1)), (0.34, -0.06, 0.18, 0.46, 0.13, (0.9, 0.0, 0.7)), (-0.05, 0.24, 0.24, 0.5, 0.13, (0, 0.6, 1))))):
        for j, (dx, dy, dz, L, r, d) in enumerate(spec):
            p = SH[sx] + V((sx * dx, dy, dz))
            dd = V((sx * d[0], d[1], d[2])).normalized()
            crystal(m, p - dd * 0.12, p + dd * L, r, (FROST, ICEL, ICE)[j % 3], 'spike' + nm, tw=30 * j)
    m.box((0.2, by + 0.012, 0.52), (1.3, 0.03, 0.6), DARK, 'body', bevel=0.01)                         # condenser coil on the back
    for k in range(6):
        m.box((0.2, by + 0.03, 0.27 + 0.1 * k), (1.22, 0.025, 0.035), CHROME, 'body', mat='satin')
    m.box((-0.72, by + 0.008, 0.82), (0.3, 0.014, 0.16), C('#d8dde0'), 'body')                         # rating plate
    m.box((-0.72, by + 0.016, 0.85), (0.22, 0.008, 0.03), BLACK, 'body')
    for j, (y, z, L, r) in enumerate(((0.5, 2.56, 0.74, 0.18), (0.7, 2.3, 0.88, 0.2), (0.76, 1.98, 0.72, 0.18), (0.66, 1.66, 0.52, 0.15))):
        x = 0.08 * (-1) ** j
        crystal(m, (x, y - 0.12, z - 0.08), V((x, y, z)) + V((x * 2, 0.8, 0.62)).normalized() * L, r, (ICEL, FROST, ICE)[j % 3], 'back', tw=36 * j)
        crystal(m, (x - 0.3, y - 0.16, z - 0.2), V((x - 0.3, y - 0.06, z - 0.14)) + V((-0.5, 0.8, 0.4)).normalized() * L * 0.6, r * 0.7, ICE, 'back', tw=20 * j, n=4)
    # ---- colour on the torso and head
    m.paint((0, 0.02, 1.04), (0.72, 0.62, 0.42), NAVY, 0.9)                           # dark where he goes into the box
    m.paint((0, 0.0, 1.5), (0.95, 0.75, 0.4), mix(ICE, ICED, 0.6), 0.6)
    m.paint((0, -0.5, 1.84), (0.74, 0.3, 0.15), NAVY, 0.7)                            # under the chest slabs
    m.paint((0, -0.62, 2.08), (0.1, 0.2, 0.32), NAVY, 0.6)
    m.paint((0, -0.5, 1.5), (0.44, 0.26, 0.3), ICEL, 0.55)                            # pale belly
    m.paint((0, -0.36, 2.42), (0.46, 0.36, 0.17), NAVY, 0.8)                          # throat
    m.paint((0, 0.2, 2.7), (0.86, 0.6, 0.3), FROST, 0.9)                              # frost across the shoulders and hump
    m.paint((0, -0.48, 2.38), (0.82, 0.3, 0.14), ICEL, 0.6)
    m.paint(hp(H.at(0, 80, 0)[0]), (0.6, 0.6, 0.32), FROST, 0.92)                     # frosted skull
    m.paint(hp(H.at(0, -56, 0.05)[0]), (0.46, 0.36, 0.24), ICEL, 0.6)
    m.paint(hp(H.at(0, -80, 0.0)[0]), (0.5, 0.4, 0.2), NAVY, 0.6)
    for sx in (1, -1):
        m.paint(hp(H.at(sx * 25, 9)[0]), (0.25, 0.2, 0.2), NAVY, 0.75)
        m.paint(hp(H.at(sx * 80, -10)[0]), (0.25, 0.3, 0.4), mix(ICE, ICED, 0.7), 0.6)
    for (c, r) in (((0.52, -0.38, 1.12), 0.5), ((-0.28, -0.44, 1.1), 0.42), ((0.58, 0.34, 1.12), 0.45), ((-0.38, 0.42, 1.08), 0.44), ((0.86, -0.02, 1.08), 0.36), ((0.1, -0.54, 1.12), 0.34)):
        m.paint(c, (r, r * 0.8, 0.24), FROST, 1.0)                                    # the heap stays white
    for (c, r) in (((0.42, fy - 0.06, 0.74), 0.18), ((0.8, fy - 0.06, 0.66), 0.18), ((-0.15, fy - 0.06, 0.82), 0.16), ((W / 2 + 0.06, -0.22, 0.78), 0.18)):
        m.paint(c, (r, r, r), ICEL, 0.8)                                               # blue in the drips
    CB = Blob((0, -0.06, 2.0), (0.92, 0.62, 0.56)); BB = Blob((0, 0.02, 1.56), (0.76, 0.56, 0.48))
    for Bx, path in ((BB, [(-12, 30), (-4, 12), (-14, -4), (-6, -22), (-16, -40)]), (BB, [(40, 20), (30, 4), (44, -12), (36, -30)]), (CB, [(-64, 30), (-54, 14), (-66, 2), (-58, -16)]),
                     (CB, [(118, 40), (132, 26), (124, 10), (140, -4)]), (CB, [(200, 36), (214, 22), (206, 8)]), (BB, [(150, 20), (162, 2), (152, -14)])):
        pp = [Bx.at(a, e, 0.03) for a, e in path]
        ribbon(m, [p for p, _ in pp], [q for _, q in pp], [0.0 if i in (0, len(path) - 1) else 0.05 for i in range(len(path))], 0.02, NAVY, 'chest')
    ps, Ms = Blob(SH[1] + V((0.08, 0, 0.04)), (0.47, 0.45, 0.45)).frame(72, 8, 0.014)                   # use-by sticker slapped on his shoulder
    burst(m, ps, Ms, 0.23, C('#ffd21e'), 'armL', points=12, inner=0.8)
    label(m, ps + Ms @ Vector((0, 0, 0.016)), Ms, 0.32, 0.105, REDS, 'armL', bars=[(-0.3 + 0.15 * i, 0, 0.09, 0.6, WHITE) for i in range(5)])

    # ---- animation
    def puff(u):
        env = min(1.0, u * 5) * (1 - seg(u, 0.7, 1.0))
        return P(loc=(0, -0.75 * u, 0.3 * u - 0.12 * u * u), s=max(0.01, (0.4 + 1.1 * u) * env))

    def breath(t, k=1.0):
        return {'mist1': puff((t * k) % 1.0), 'mist2': puff((t * k + 0.5) % 1.0)}

    def ride(bp):
        """The loose lid and boxes follow the freezer (pose bp of 'body')."""
        R = Euler((rad(bp[3]), rad(bp[4]), rad(bp[5])), 'XYZ').to_matrix(); T = V(bp[0:3])
        out = {}
        for b, pv in RIDERS.items():
            d = T + R @ (pv - BP) - (pv - BP)
            out[b] = P(loc=tuple(d), rot=(bp[3], bp[4], bp[5]))
        return out

    def idle(t):
        br = sn(t)
        p = {'chest': P(rot=(1.5 * sn(t, 0.05), 0, 0), s=(1 + 0.018 * br, 1 + 0.03 * br, 1 + 0.012 * br)),
             'waist': P(rot=(1.2 * sn(t, 0.5), 0, 1.6 * sn(t, 0.3))), 'head': P(rot=(2.5 * sn(t, 0.15), 0, 6 * sn(t, 0.4))),
             'jaw': P(rot=(4 + 4 * sn(t, 0.2), 0, 0)), 'armL': P(rot=(-1.5 + 1.5 * sn(t, 0.3), 1.5 * sn(t), 0)), 'armR': P(rot=(-1.5 + 1.5 * sn(t, 0.8), -1.5 * sn(t), 0)),
             'foreL': P(rot=(-3 + 3 * sn(t, 0.4), 0, 0)), 'foreR': P(rot=(-3 + 3 * sn(t, 0.9), 0, 0)),
             'lid': P(rot=(0, 1.5 * sn(t * 4) * bump(t, 0.2, 0.3, 0.5), 0)), 'cord2': P(rot=(0, 0, 5 * sn(t))),
             'eyeL': P(s=1 + 0.08 * sn(t * 2)), 'eyeR': P(s=1 + 0.08 * sn(t * 2, 0.1)), 'back': P(rot=(1.5 * sn(t, 0.2), 0, 0))}
        return merge(p, breath(t))

    def move(t):
        r = bump(t, 0.0, 0.2, 0.42); pull = bump(t, 0.36, 0.6, 0.92); hop = bump(t, 0.46, 0.66, 0.86); land = bump(t, 0.82, 0.9, 1.0)
        pitch = -7 * bump(t, 0.44, 0.58, 0.74) + 4 * bump(t, 0.7, 0.84, 0.96)
        p = {'body': P(loc=(0, 0, 0.22 * hop + 0.013 * abs(pitch)), rot=(pitch, 0, 1.5 * sn(t))),
             'waist': P(rot=(9 * r - 9 * pull - 0.6 * pitch, 0, 0), s=(1 + 0.03 * land, 1 + 0.03 * land, 1 - 0.06 * land)), 'chest': P(rot=(4 * r - 3 * pull, 0, 0)),
             'head': P(rot=(-5 * r + 7 * pull, 0, 0)), 'jaw': P(rot=(3 + 7 * pull, 0, 0)),
             'armL': P(rot=(-34 * r + 10 * pull, 0, 0)), 'armR': P(rot=(-34 * r + 10 * pull, 0, 0)),
             'foreL': P(rot=(-16 * r + 5 * pull, 0, 0)), 'foreR': P(rot=(-16 * r + 5 * pull, 0, 0)),
             'lid': P(loc=(0, 0, 0.07 * hop), rot=(0, 6 * land * sn(t * 8), 0)), 'box1': P(rot=(8 * land, 0, 0), loc=(0, 0, 0.05 * hop)),
             'box3': P(loc=(0, 0, 0.07 * hop), rot=(0, 0, 10 * land)), 'box2': P(loc=(0, 0, 0.04 * bump(t, 0.86, 0.92, 1.0))),
             'cord1': P(rot=(0, 0, 8 * sn(t, 0.1))), 'cord2': P(rot=(0, 0, 16 * sn(t, -0.15))),
             'spikeL': P(rot=(4 * land, 0, 0)), 'spikeR': P(rot=(4 * land, 0, 0)), 'back': P(rot=(-5 * land + 3 * r, 0, 0))}
        return merge(p, breath(t), ride(p['body']))

    def attack(t):
        w = bump(t, 0.0, 0.3, 0.5); k = bump(t, 0.38, 0.55, 1.0); hitk = seg(t, 0.4, 0.55) * (1 - seg(t, 0.7, 1.0)); j = bump(t, 0.52, 0.62, 0.86)
        p = {'body': P(loc=(0, -0.12 * k, 0.03 * k + 0.02 * w), rot=(-2 * w + 4 * k, 0, 0)),
             'waist': P(rot=(-13 * w + 20 * k, 0, 0)), 'chest': P(rot=(-7 * w + 9 * k, 0, 0)), 'head': P(rot=(-16 * w + 10 * k, 0, 0)),
             'jaw': P(rot=(30 * w + 16 * k, 0, 0)),
             'armL': P(rot=(-122 * w - ARMC * hitk, 14 * w, 0)), 'armR': P(rot=(-126 * w - ARMC * hitk, -14 * w, 0)),
             'foreL': P(rot=(-42 * w + 8 * k, 0, 0)), 'foreR': P(rot=(-42 * w + 8 * k, 0, 0)),
             'lid': P(loc=(0, 0, 0.14 * j), rot=(0, 9 * j, 0)), 'box1': P(loc=(0, 0, 0.1 * j), rot=(10 * j, 0, 0)), 'box3': P(loc=(0, 0, 0.12 * j)),
             'box2': P(loc=(0, 0, 0.12 * j), rot=(0, 0, 20 * j)),
             'mist1': P(loc=(0, -0.5 * k, 0.1 * k), s=max(0.01, 0.2 + 1.5 * k)), 'mist2': P(loc=(0, -0.9 * k, 0.3 * k), s=max(0.01, 0.2 + 1.2 * k)),
             'eyeL': P(s=1 + 0.4 * w), 'eyeR': P(s=1 + 0.4 * w), 'back': P(rot=(-6 * w + 8 * k, 0, 0)),
             'cord2': P(rot=(0, 0, 14 * j))}
        return merge(p, ride(p['body']))

    def hit(t):
        k = bump(t, 0.0, 0.25, 1.0)
        bp = P(loc=(0, 0.05 * k, 0.035 * k), rot=(-2.5 * k, 0, 0))
        return merge(ride(bp), {'body': bp, 'waist': P(rot=(-9 * k, 0, 5 * k)), 'chest': P(rot=(-4 * k, 0, 0)),
                      'head': P(rot=(-12 * k, 0, 9 * k)), 'jaw': P(rot=(18 * k, 0, 0)), 'armL': P(rot=(-16 * k, 12 * k, 0)), 'armR': P(rot=(-16 * k, -12 * k, 0)),
                      'lid': P(loc=(0, 0, 0.06 * k), rot=(0, 8 * k * sn(t * 4), 0)), 'box1': P(rot=(9 * k, 0, 0)), 'box3': P(loc=(0, 0, 0.05 * k)),
                      'eyeL': P(s=1 - 0.45 * k), 'eyeR': P(s=1 - 0.45 * k), 'back': P(rot=(6 * k, 0, 0))}, breath(0.3 + 0.3 * t))
    ARMC = 44

    # death: a last roar, then giant and freezer topple over backwards; the lid and the frozen food go flying, the eyes go out
    RX = lambda a: Euler((rad(a), 0, 0), 'XYZ').to_matrix()
    RZ = lambda a: Matrix.Rotation(rad(a), 3, 'Z')
    BR = RX(-90); FZ = 0.0
    def flat(Rp, a, b, z=0.0):
        """World rotation for a forearm: carried by its parent's rotation Rp, then tipped the short way until it lies level."""
        v = (Rp @ (V(b) - V(a))).normalized(); vf = Vector((v.x, v.y, z)).normalized()
        return v.rotation_difference(vf).to_matrix() @ Rp
    RAL = aim(SH[1], EL[1], (1, 0.5, -0.3)); RAR = aim(SH[-1], EL[-1], (-1, 0.25, -0.3))
    tg = {'body': ((0, -0.36, 0.7), BR), 'chest': (None, BR @ RX(7)), 'head': (None, BR @ RX(7) @ RX(-26)),
          'armL': (None, RAL), 'foreL': (None, flat(RAL, EL[1], WR[1], FZ)), 'armR': (None, RAR), 'foreR': (None, flat(RAR, EL[-1], WR[-1], FZ)),
          'lid': ((1.15, -1.6, 0.07), RZ(28) @ _rotm(LIDR).inverted()), 'box1': ((-0.5, -1.25, 0.06), RZ(-25) @ _rotm(B1R).inverted()),
          'box3': ((-1.45, -0.7, 0.07), RZ(50) @ _rotm(B3R).inverted()), 'cord1': ((-1.5, -0.25, 0.22), RZ(100))}
    fin = settle(m, tg, report='freezerburn' if DEBUG else None)
    UAL = aim(SH[1], EL[1], (0.9, 0.1, 0.5)); UAR = aim(SH[-1], EL[-1], (-0.9, 0.1, 0.5))        # arms thrown wide on the way down
    wide = settle(m, dict(tg, armL=(None, UAL), foreL=(None, flat(UAL, EL[1], WR[1], 0.6)), armR=(None, UAR), foreR=(None, flat(UAR, EL[-1], WR[-1], 0.6))))

    def death(t):
        st = bump(t, 0.0, 0.14, 0.34); a = seg(t, 0.24, 0.62); land = bump(t, 0.62, 0.7, 0.84); flail = bump(t, 0.2, 0.42, 0.66)
        p = {'body': plus(toward(fin, 'body', a, hop=0.2 * bump(t, 0.24, 0.44, 0.62) + 0.05 * land), P(rot=(3 * st, 0, 2.5 * sn(t * 8) * st))),
             'waist': P(rot=(-10 * st + 6 * land, 0, 0)),
             'chest': plus(toward(fin, 'chest', seg(t, 0.34, 0.7)), P(rot=(-6 * st - 8 * land, 0, 0))),
             'head': plus(toward(fin, 'head', seg(t, 0.4, 0.74)), P(rot=(-14 * st + 10 * bump(t, 0.3, 0.45, 0.6), 0, 6 * sn(t * 6) * st))),
             'jaw': P(rot=(32 * st + 20 * seg(t, 0.55, 0.9), 0, 0)),
             'lid': toward(fin, 'lid', seg(t, 0.2, 0.62), hop=0.9 * bump(t, 0.2, 0.38, 0.62) + 0.06 * bump(t, 0.62, 0.68, 0.78)),
             'box1': toward(fin, 'box1', seg(t, 0.24, 0.66), hop=0.7 * bump(t, 0.24, 0.42, 0.66)),
             'box3': toward(fin, 'box3', seg(t, 0.28, 0.72), hop=0.8 * bump(t, 0.28, 0.46, 0.72)),
             'box2': P(loc=(0, 0, 0.12 * land), rot=(0, 0, 25 * seg(t, 0.62, 0.8))),
             'cord1': toward(fin, 'cord1', seg(t, 0.22, 0.56), hop=0.3 * bump(t, 0.22, 0.38, 0.56)), 'cord2': P(rot=(0, 0, 30 * flail - 20 * seg(t, 0.6, 0.9))),
             'mist1': P(s=max(0.01, 1 + 1.5 * st - seg(t, 0.2, 0.45)), loc=(0, -0.4 * st, 0.3 * st)), 'mist2': P(s=max(0.01, 1 + 1.2 * st - seg(t, 0.25, 0.5)), loc=(0, -0.6 * st, 0.4 * st)),
             'eyeL': P(s=max(0.02, 1 + 0.5 * st - seg(t, 0.74, 0.98))), 'eyeR': P(s=max(0.02, 1 + 0.5 * st - seg(t, 0.78, 1.0))),
             'back': P(s=max(0.05, 1 - seg(t, 0.5, 0.62)))}
        for b, dl in (('armL', 0.0), ('armR', 0.04), ('foreL', 0.05), ('foreR', 0.09)):
            p[b] = plus(via(wide, fin, b, seg(t, 0.26 + dl, 0.6 + dl), seg(t, 0.64 + dl * 2, 0.84 + dl * 2)), P(rot=(-40 * st * (1 - seg(t, 0.26, 0.5)), 0, 0)))
        return p

    m.clip('idle', 3.4, idle, True)
    m.clip('move', 1.3, move, True)
    m.clip('attack', 0.62, attack, False)
    m.clip('hit', 0.36, hit, False)
    m.clip('death', 1.9, death, False)
    if DEBUG:
        floor_check(m, [('idle', 0.25), ('idle', 0.75), ('move', 0.2), ('move', 0.5), ('move', 0.6), ('move', 0.75), ('move', 0.9), ('attack', 0.3), ('attack', 0.5), ('attack', 0.55), ('attack', 0.7), ('hit', 0.25)]
                    + [('death', x / 10) for x in range(1, 11)])
        if os.environ.get('AOTD_BOSS_DEBUG') == 'only':
            raise SystemExit(0)
