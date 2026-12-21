"""Dungeon bosses, set A (see monsters.py): the Rotting Root King (Root Cellar), Mother Mycel (Fungal Deeps)
and Old Freezerburn (Freezer Aisle). Built at real size. The game camera sits at (+X, -Y, up) and looks 44
degrees down, so faces lean back to look up at it and the props go on the front and the model's left (+X)."""
import math, random
from monlib import *
from monlib import _rotm, _align
from monlib_c import boss, chain, smooth, nz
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


def crack(m, B, path, w, glow, dark_col, bone, lift=0.012, mat='skin', gbone=None):
    """Glowing jagged crack across a Blob: path = [(az, el), ...]. A dark lip with a glowing core."""
    n = len(path)
    P1 = [B.at(a, e, lift) for a, e in path]
    P2 = [B.at(a, e, lift + 0.02) for a, e in path]
    ws = [0.0 if i in (0, n - 1) else w * (1.0 if i % 2 else 0.7) for i in range(n)]
    ribbon(m, [p for p, _ in P1], [q for _, q in P1], [x * 2.1 + (0.02 if x else 0) for x in ws], 0.02, dark_col, bone, mat=mat)
    ribbon(m, [p for p, _ in P2], [q for _, q in P2], ws, 0.02, glow, gbone or bone, mat='glow')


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
# The Rotting Root King: a turnip that was never eaten, crowned for it. A potato sack for a robe with a collar of ermine
# mould, a crown whose points are radishes and whose jewels are price stickers (the last one says REDUCED), a braided rootlet
# beard, and in his side a split where the only thing still alive in him glows: a heart bound in the First Rope's thread.
# One arm has gone to root and does the ruling (the Taproot Slam); the other holds the Royal Decree, which is a receipt.
# Two sproutling pages carry his train. When he dies the crown rolls off and lands on one of them: long live the king.

def leaf(m, b0, d, L, h, w, droop, col, stem, bones, curl=0.12, seed=0, nu=4, nv=8):
    """One big beet leaf: a red stem, a folded, ruffled blade, weights from the base bone to the tip bone."""
    d = V(d).normalized(); sd = Vector((d.y, -d.x, 0)).normalized(); b0 = V(b0)
    path = [b0, b0 + d * L * 0.16 + V((0, 0, h * 0.55)), b0 + d * L * 0.48 + V((0, 0, h * 0.96)), b0 + d * L * 0.82 + V((0, 0, h * 0.9 - droop * 0.5)), b0 + d * L * 1.05 + V((0, 0, h * 0.62 - droop))]

    def at(t):
        x = t * (len(path) - 1); i = min(int(x), len(path) - 2); f = x - i
        p0, p1, p2, p3 = path[max(0, i - 1)], path[i], path[i + 1], path[min(len(path) - 1, i + 2)]
        return 0.5 * ((2 * p1) + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3)
    wt = (lambda u, v: {bones[0]: 1 - smooth(0.3, 0.75, v), bones[1]: smooth(0.3, 0.75, v)}) if len(bones) > 1 else bones[0]

    def pt(u, v):
        t = 0.2 + 0.8 * v
        p = at(t); tan = (at(min(1, t + 0.03)) - at(max(0, t - 0.03))).normalized()
        nrm = sd.cross(tan).normalized()
        if nrm.z < 0 and v < 0.5:
            nrm = -nrm
        s = u * 2 - 1
        ww = w * (0.10 + 0.98 * math.sin(math.pi * min(1, v * 0.93 + 0.07) ** 0.72)) * (1 if v < 0.999 else 0.03)
        ruff = 0.16 * w * math.sin(v * 19 + seed * 2.1 + (1.7 if s > 0 else 0)) * abs(s) ** 1.5
        return p + sd * (s * ww) + nrm * (abs(s) * ww * 0.42 + ruff) - V((0, 0, 1)) * curl * abs(s) ** 2 * w

    def cl(u, v):
        s = abs(u * 2 - 1)
        c = mix(stem, col, 0.25 + 0.75 * smooth(0.0, 0.2, s) if v < 0.8 else 1.0)
        c = mix(c, light(col, 0.22), 0.5 * smooth(0.55, 1.0, s))
        return mix(c, C('#b39a30'), 0.55 * smooth(0.72, 1.0, v))
    m.sheet(pt, nu, nv, 0.03, cl, mat='leaf', w=wt, thr=70)
    m.rope([at(t) for t in (0.0, 0.18, 0.4, 0.62)], [0.075, 0.06, 0.045, 0.02], stem, w=bones[0], mat='leaf', n=5, sub=2)


def page(m, c, bone, s, yaw, PUR, CRM, LEAF, ROOTC, hold):
    """A sproutling page: a small turnip in a paper ruff, holding up the king's train."""
    R = Euler((0, 0, rad(yaw)), 'XYZ').to_matrix(); c = V(c)
    q = lambda x, y, z: c + R @ Vector((x * s, y * s, z * s))
    prof = [(0, 0.1), (0.12, 0.12), (0.24, 0.24), (0.29, 0.4), (0.25, 0.56), (0.13, 0.66), (0, 0.68)]
    pc = m.lathe([(r * s, z * s) for r, z in prof], PUR, bone, base=c, n=12, thr=180, mat='skin')
    m.shade(pc, lambda p: mix(CRM, PUR, smooth(0.30, 0.46, (p - c).z / s + 0.05 * nz(p, 9))))
    for sx in (1, -1):
        m.cap(q(sx * 0.12, 0, 0.16), q(sx * 0.15, -0.02, 0.02), 0.055 * s, 0.045 * s, ROOTC, bone, fuse=None, mat='bark', n=6)
        m.ball(q(sx * 0.1, -0.245, 0.45), 0.058 * s, light(CRM, 0.5), bone, mat='skin', sub=1)
        m.ball(q(sx * 0.1, -0.29, 0.455), 0.03 * s, BLACK, bone, mat='skin', sub=1)
        h = q(sx * 0.2, -0.05, 0.36); e = V(hold) + R @ Vector((sx * 0.09 * s, 0, 0))
        m.rope([h, h.lerp(e, 0.5) + V((0, 0, -0.05 * s)), e], [0.05 * s, 0.042 * s, 0.05 * s], ROOTC, w=bone, mat='bark', n=5, sub=2)
    for k in range(3):
        a = rad(yaw + 120 * k + 20)
        leaf(m, q(0, 0, 0.64), (math.sin(a), -math.cos(a), 0), 0.3 * s, 0.34 * s, 0.11 * s, 0.0, LEAF, C('#b23a58'), [bone], nu=2, nv=4, seed=k)


@boss('boss_root_king', tris=27500, size=4.6)
def boss_root_king(m):
    PUR = C('#8e3a72'); PURL = C('#c0659a'); PURD = C('#4a1c40'); CRM = C('#ecd9a6'); CRMD = C('#a8966c'); ROT = C('#3b2a26'); GREY = C('#8b8f7c')
    ROOT = C('#7f6a55'); ROOTL = C('#b9a180'); ROOTD = C('#43342a'); LEAF = C('#4f9a34'); LEAFD = C('#2c6a34'); WILT = C('#a89a34'); STEM = C('#9c2444')
    GLOW = C('#a6ff3a'); MOUTH = C('#1c0d14'); FANG = C('#ead9a0'); SACK = C('#a3936f'); SACKD = C('#6f6148'); INK = C('#2a3a6a'); PAPER = C('#f3ecd8'); FUZZ = C('#e9ece0')
    GOLDC = C('#f4bf2c')
    m.dirt = C('#3c2a1a'); m.hue = 0.08
    B = Blob((0, 0.12, 2.22), (1.40, 1.24, 1.24), (-13, 0, 0))
    O = V((0, 0.1, 0)); Tc = B.at(0, 90)[0] + V((0, 0, -0.04))
    # ---- skeleton
    m.bone('body', (0, 0.1, 1.0)); m.bone('bulb', (0, 0.1, 0.62), 'body')
    m.bone('jaw', (0, -0.5, 1.98), 'bulb'); m.bone('cracks', B.c, 'bulb')      # the light in the cracks: scaled under 1 it sinks into the flesh and goes out
    m.bone('beard1', (0, -1.0, 1.45), 'jaw'); m.bone('beard2', (0, -1.16, 0.95), 'beard1')
    m.bone('heart', (0, 0, 0), 'bulb')
    EYES = []
    for sx, nm in ((1, 'eyeL'), (-1, 'eyeR')):
        p, n = B.at(sx * 25, 25)
        m.bone(nm, p, 'bulb'); m.bone('brow' + nm[-1], B.at(sx * 27, 42)[0], 'bulb'); EYES.append((sx, nm, p, n))
    SH = {1: V((1.12, 0.0, 2.72)), -1: V((-1.16, 0.0, 2.78))}
    EL = {1: V((2.02, 0.02, 1.98)), -1: V((-2.12, -0.22, 2.0))}
    FI = {1: V((2.18, -0.98, 1.98)), -1: V((-1.78, -1.32, 0.76))}
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, SH[sx], 'body'); m.bone('fore' + nm, EL[sx], 'arm' + nm)
    m.bone('hand', FI[1], 'foreL')
    m.bone('veins', FI[-1], 'foreR')
    m.bone('scroll1', FI[1] + V((0, -0.1, -0.35)), 'hand'); m.bone('scroll2', FI[1] + V((0, -0.16, -0.95)), 'scroll1')
    LV = (('F', -8), ('L', 82), ('B', 176), ('R', -98))
    m.bone('crown', Tc, 'body')
    for nm, az in LV:
        d = V((math.sin(rad(az)), -math.cos(rad(az)), 0))
        m.bone('lf%s1' % nm, Tc, 'body'); m.bone('lf%s2' % nm, Tc + d * 0.55 + V((0, 0, 0.95)), 'lf%s1' % nm)
    m.bone('sticker', Tc + V((0.66, -0.55, 0.3)), 'crown')
    CP = [(-0.0, 1.02, 2.75), (0.0, 1.55, 1.75), (0.0, 1.95, 0.85), (0.0, 2.6, 0.2)]
    for i, p in enumerate(CP):
        m.bone('cape%d' % i, p, 'body' if i == 0 else 'cape%d' % (i - 1))
    PG = {1: V((0.95, 3.18, 0)), -1: V((-0.95, 3.12, 0))}
    m.bone('pageL', PG[1]); m.bone('pageR', PG[-1])
    RT = [(0, 4, 0.92), (1, 66, 1.04), (2, 126, 0.98), (3, 184, 1.0), (4, 236, 0.98), (5, 300, 1.02)]
    RA, RB, RTIP = {}, {}, {}
    for i, az, L in RT:
        d = V((math.sin(rad(az)), -math.cos(rad(az)), 0))
        RA[i] = O + d * 0.45 + V((0, 0, 0.86)); RB[i] = O + d * 1.24 * L + V((0, 0, 0.32)); RTIP[i] = O + d * 1.98 * L + V((0, 0, 0.18))
        m.bone('r%da' % i, RA[i], 'body'); m.bone('r%db' % i, RB[i], 'r%da' % i)

    # ---- the bulb: sunken eyes, a maw and the split in his side are carved into the skin
    pH, nH = B.at(49, -9)
    m.bones['heart'] = (pH - nH * 0.1, 'bulb')
    band = lambda p: smooth(1.62, 2.18, p.z + 0.16 * nz(p, 1.3) + 0.10 * nz(p, 4.0, 9) + 0.10 * p.y)

    def flesh(p):
        c = mix(CRM, mix(PUR, PURL, 0.5 + 0.5 * nz(p, 1.6, 40)), band(p))
        c = mix(c, PURD, 0.75 * smooth(2.95, 3.5, p.z + 0.12 * nz(p, 3)))
        c = mix(c, CRMD, 0.55 * smooth(0.25, 0.75, nz(p, 1.9, 12)) * (1 - band(p)))
        return mix(c, ROT, 0.85 * smooth(0.30, 0.52, nz(p, 1.15, 63)))                    # where it has gone
    bulb = [m.ell(B.c, B.r, PUR, 'bulb', rot=B.rot, sub=3, mat='skin'),
            m.ell((0, 0.16, 1.34), (1.02, 0.96, 0.78), CRM, 'bulb', mat='skin'),
            m.ell(Tc + V((0, 0.03, -0.1)), (0.74, 0.7, 0.3), PURD, 'bulb', mat='skin'),
            m.ell(O + V((0, 0, 0.86)), (0.86, 0.84, 0.5), CRMD, 'bulb', mat='skin')]
    for sx in (1, -1):
        bulb.append(m.ell(B.at(sx * 44, 3, -0.10)[0], (0.36, 0.3, 0.32), PUR, 'bulb', mat='skin'))              # cheeks
        bulb.append(m.ell(B.at(sx * 27, 41, -0.08)[0], (0.46, 0.24, 0.2), PUR, 'bulb', mat='skin', rot=(0, sx * 22, sx * -12)))
        bulb.append(m.cap(B.at(sx * 13, 9, 0.05)[0], B.at(sx * 50, -13, 0.03)[0], 0.13, 0.05, PUR, 'bulb', mat='skin'))      # the folds of a sneer
    for (az, el, r) in ((104, -4, 0.26), (-116, 16, 0.3), (152, 40, 0.24), (-70, 46, 0.2), (206, -8, 0.3), (70, 50, 0.18)):
        bulb.append(m.ell(B.at(az, el, -0.06)[0], r, PUR, 'bulb', mat='skin'))
    m.shade(bulb, flesh)
    p, n = B.at(0, 13, 0.02)                                                    # a nose that is a smaller turnip
    nose = [m.ell(p + n * 0.1, (0.24, 0.25, 0.23), PURL, 'bulb', mat='skin'), m.cap(p + n * 0.24, p + n * 0.52 + V((0.05, 0, -0.16)), 0.13, 0.03, CRM, 'bulb', mat='skin')]
    m.shade(nose, lambda q: mix(PURL, CRM, smooth(0.22, 0.42, (q - p).dot(n))))
    AZM = 47
    el_u = lambda s: 0 - 9 * s * s
    el_l = lambda s: -25 + 17 * s * s
    m.shade([m.tube([B.at(AZM * s, el_u(s) + 4, 0.03)[0] for s in (-1.08, -0.7, -0.35, 0, 0.35, 0.7, 1.08)], [0.08, 0.13, 0.15, 0.13, 0.15, 0.13, 0.08], PUR, 'bulb', mat='skin')],
            lambda q: mix(flesh(q), PURL, 0.4))
    mouthc = [(B.at(AZM * s, (el_u(s) + el_l(s)) / 2 - 4)[0], 0.30 * (1 - 0.45 * abs(s))) for s in (-0.85, -0.5, -0.2, 0.2, 0.5, 0.85)]

    def carve(p, n):
        d = 0.012 * math.sin(p.z * 34 + 4 * nz(p, 1.2)) * (0.3 + 0.7 * band(p)) + 0.022 * nz(p, 4.5, 3) + 0.012 * nz(p, 11, 8)      # growth rings, lumps
        for sx, nm, e, en in EYES:
            q = p - e
            d -= 0.17 * (1 - smooth(0.12, 0.34, math.sqrt((q.x * 0.85) ** 2 + q.y ** 2 * 0.6 + q.z ** 2)))
        for c, r in mouthc:
            d -= 0.13 * (1 - smooth(r * 0.45, r * 1.05, (p - c).length))
        q = p - pH
        d -= 0.34 * (1 - smooth(0.2, 0.54, math.sqrt(q.x ** 2 * 1.5 + q.y ** 2 * 1.5 + q.z ** 2 * 0.62) * (1 + 0.25 * nz(p, 5, 70))))
        return d
    m.disp('a', carve)
    for c, r in mouthc:
        m.paint(c, r * 1.1, (MOUTH, 'a'), 1.0, hard=0.72)
    for sx, nm, e, en in EYES:
        m.paint(e, (0.40, 0.4, 0.33), (ROT, 'a'), 0.95, hard=0.55)
    m.paint(pH, (0.5, 0.5, 0.7), (MOUTH, 'a'), 1.0, hard=0.66)
    m.paint(pH, (0.72, 0.7, 0.92), (ROT, 'a'), 0.7, hard=0.5)
    # the jaw
    jaw = [m.tube([B.at(AZM * s, el_l(s) - 10, 0.12)[0] for s in (-1.05, -0.7, -0.35, 0, 0.35, 0.7, 1.05)], [0.1, 0.18, 0.22, 0.23, 0.22, 0.18, 0.1], CRM, 'jaw', fuse='j', mat='skin'),
           m.ell(B.at(0, -46, -0.06)[0], (0.66, 0.34, 0.34), CRM, 'jaw', fuse='j', mat='skin')]
    m.shade(jaw, lambda p: mix(CRM, mix(PURL, CRMD, 0.5), 0.5 * smooth(0.0, 0.7, nz(p, 2.4, 5)) + 0.25))
    m.share['j'] = 800
    rnd = random.Random(11)
    for i in range(8):
        s = -0.84 + 1.68 * i / 7
        p, n = B.at(AZM * s, el_u(s) + 1, 0.08); q = B.at(AZM * s + rnd.uniform(-3, 3), el_u(s) - 22, 0.2)[0]
        d = (q - p).normalized(); L = 0.42 if i in (2, 5) else 0.2 + 0.12 * rnd.random()
        m.cone(p - d * 0.08, p + d * L, 0.11 if i in (2, 5) else 0.09, 0.0, FANG, 'bulb', n=5, mat='skin')
    for i in range(7):
        s = -0.8 + 1.6 * i / 6
        p, n = B.at(AZM * s, el_l(s) - 4, 0.24); q = B.at(AZM * s + rnd.uniform(-3, 3), el_l(s) + 18, 0.3)[0]
        d = (q - p).normalized(); L = 0.44 if i in (1, 5) else 0.17 + 0.1 * rnd.random()
        m.cone(p - d * 0.1, p + d * L, 0.12 if i in (1, 5) else 0.09, 0.0, FANG, 'jaw', n=5, mat='skin')
    # half-shut royal eyes under root brows
    for sx, nm, p, n in EYES:
        c = p + n * 0.02; look = (n + V((0, -0.35, 0.25))).normalized()
        m.ball(c, 0.235, GLOW, nm, mat='glow', sub=2)
        m.ball(c + look * 0.185, 0.075, MOUTH, nm, mat='skin', sub=1)
        pl, Ml = B.frame(sx * 25, 25, -0.03)
        m.shade(m.lathe([(0.285, 0.0), (0.27, 0.09), (0.205, 0.19), (0.11, 0.25), (0, 0.27)], PURD, nm, base=c, axis=(n * -0.42 + V((sx * -0.30, 0, 1))), n=12, thr=180, mat='skin'),
                lambda q: mix(PUR, PURD, 0.4))
        b0, _ = B.at(sx * 7, 31, 0.17); b1, _ = B.at(sx * 25, 43, 0.24); b2, _ = B.at(sx * 45, 41, 0.19); b3, _ = B.at(sx * 58, 48, 0.28)
        for k, (dz, r) in enumerate(((0.0, 0.11), (0.09, 0.075), (-0.07, 0.07))):
            m.rope([b0 + V((0, 0, dz * 0.4)), b1 + V((0, 0, dz)), b2 + V((0, 0, dz * 1.2)), b3 + V((sx * 0.07 * k, 0, dz * 2.2 + 0.05 * k))], [r, r * 1.05, r * 0.8, 0.015],
                   mix(ROOTL, ROOTD, 0.45 + 0.2 * k), w='brow' + nm[-1], mat='bark', n=6, sub=2)
    # moustache and beard: pale rootlets gathered into three braids with gold rings
    BC = chain([((0, -0.8, 1.85), 'jaw'), (m.bones['beard1'][0], 'beard1'), (m.bones['beard2'][0], 'beard2'), ((0, -1.2, 0.5), 'beard2')])
    for sx in (1, -1):
        p, n = B.at(sx * 6, 3, 0.22)
        m.rope([p, B.at(sx * 22, 0, 0.36)[0], B.at(sx * 40, -13, 0.38)[0], B.at(sx * 54, -26, 0.36)[0], B.at(sx * 58, -14, 0.46)[0]], [0.06, 0.13, 0.12, 0.08, 0.012], mix(FUZZ, ROOTL, 0.3), w='bulb', mat='bark', n=7, sub=3)
        m.rope([p + V((0, 0, 0.04)), B.at(sx * 20, 5, 0.34)[0], B.at(sx * 37, -4, 0.40)[0], B.at(sx * 50, -8, 0.42)[0]], [0.05, 0.09, 0.075, 0.012], ROOTL, w='bulb', mat='bark', n=6, sub=2)
    for k, (az, L, r) in enumerate(((-17, 0.95, 0.15), (0, 1.3, 0.18), (16, 1.02, 0.15), (-31, 0.6, 0.1), (30, 0.62, 0.1))):
        p, n = B.at(az, -40, 0.12)
        cx = [p + n * 0.02, p + n * 0.2 + V((0, 0, -L * 0.3)), p + n * 0.2 + V((0, -0.02, -L * 0.65)), p + n * 0.16 + V((0.03 * (k - 1), -0.06, -L))]
        for ph in (0.0, 0.5):
            pts, rr = [], []
            for i in range(9):
                u = i / 8; x = u * 3; j = min(2, int(x)); f = x - j
                c = cx[j].lerp(cx[j + 1], f); a = math.tau * (ph + 1.6 * u)
                pts.append(c + V((math.cos(a), math.sin(a) * 0.8, 0)) * r * 0.42 * (1 - 0.7 * u)); rr.append(r * (0.72 - 0.5 * u))
            m.rope(pts, rr, mix(FUZZ, ROOTL, 0.25 if ph else 0.6), w=BC, mat='bark', n=5, sub=1)
        if k < 3:
            c = cx[2].lerp(cx[3], 0.3)
            m.skin(m.lathe([(r * 0.62, -0.05), (r * 0.8, 0), (r * 0.62, 0.05)], GOLDC, 'beard2', base=c, axis=cx[3] - cx[2], n=8, thr=60, mat='gold'), BC)
    # the heart: bound in the First Rope's thread
    hc = pH - nH * 0.10
    m.ball(hc, (0.30, 0.27, 0.36), GLOW, 'heart', mat='glow', sub=2)
    up = V((0, 0, 1)); sdh = nH.cross(up).normalized(); HM = Matrix((sdh, up, nH)).transposed()
    for a, tilt in ((0, 14), (0, -34), (1, 8)):
        R = HM @ Euler((rad(90) if a == 0 else 0, 0, 0), 'XYZ').to_matrix() @ Euler((rad(tilt), rad(tilt * 0.7), 0), 'XYZ').to_matrix()
        m.torus(hc, 0.335 if a == 0 else 0.36, 0.042, SACK, 'heart', rot=R, mat='canvas', n=16, m=5)
    k0 = hc + nH * 0.34 + V((0, 0, 0.05))
    m.ball(k0, 0.07, SACK, 'heart', mat='canvas', sub=1)
    m.rope([k0, k0 + nH * 0.13 + V((0, 0, -0.14)), k0 + nH * 0.14 + V((0.03, 0, -0.5)), k0 + nH * 0.2 + V((0.08, 0, -0.85))], [0.035, 0.034, 0.032, 0.045], SACK, w='heart', mat='canvas', n=5, sub=2)
    for i in range(7):                                                       # splinters of rind round the split
        a = math.tau * (i + 0.3) / 7
        q0 = pH + HM @ Vector((0.42 * math.cos(a), 0.58 * math.sin(a), 0.0)) - nH * 0.02
        inward = (pH + nH * 0.24 - q0).normalized()
        m.cone(q0 - inward * 0.12, q0 + inward * (0.22 + 0.09 * (i % 3)), 0.11, 0.0, mix(PUR, CRM, 0.55), 'bulb', n=5, mat='skin')
    for path in ([(6, 53), (-2, 60), (5, 68)], [(54, 6), (63, 13), (72, 4), (84, 12), (96, 3), (104, 9)], [(-52, -2), (-63, 7), (-72, -4), (-86, 4)], [(38, -6), (33, 4), (40, 10)], [(150, 22), (164, 12), (172, 26), (190, 16)], [(28, -34), (20, -44), (26, -54)]):
        crack(m, B, path, 0.05, GLOW, MOUTH, 'bulb', gbone='cracks')

    # ---- root skirt
    def ridges(p, n):
        return 0.034 * (1 - abs(nz(p, 3.1, 21)) * 2.2) + 0.014 * nz(p, 9, 5)
    m.disp('arm', ridges); m.disp('root', ridges)
    bark = lambda p: mix(mix(ROOTD, ROOT, smooth(0.05, 0.8, p.z)), ROOTL, 0.65 * smooth(0.05, 0.55, nz(p, 2.6, 17)))
    for i, az, L in RT:
        d = V((math.sin(rad(az)), -math.cos(rad(az)), 0)); sd = V((d.y, -d.x, 0)); w = (0.2 if i % 2 else -0.18)
        pts = [O + d * 0.34 + V((0, 0, 0.94)), O + d * 0.84 + V((0, 0, 0.78)), O + d * 1.28 * L + sd * w + V((0, 0, 0.33)), O + d * 1.66 * L + sd * w * 0.3 + V((0, 0, 0.17)), O + d * 2.0 * L - sd * w * 1.1 + V((0, 0, 0.13))]
        m.shade(m.tube(pts, [0.36, 0.34, 0.27, 0.17, 0.07], ROOT, bones=['r%da' % i, 'r%da' % i, 'r%db' % i, 'r%db' % i], fuse='root', mat='bark'), bark)
        for k, sg in enumerate((1, -1)):
            p = pts[2].lerp(pts[3], 0.45 * k)
            e = p + (d * 0.55 + sd * sg * 0.8) * (0.62 - 0.12 * k)
            m.shade(m.tube([p, p.lerp(e, 0.5) + V((0, 0, 0.03)), V((e.x, e.y, 0.08))], [0.15, 0.11, 0.04], ROOT, bone='r%db' % i, fuse='root', mat='bark'), bark)
    for k, az in enumerate((35, 96, 155, 210, 268, 332)):
        d = V((math.sin(rad(az)), -math.cos(rad(az)), 0))
        m.shade(m.cap(O + d * 0.5 + V((0, 0, 0.78)), O + d * 1.16 + V((0, 0, 0.13)), 0.24, 0.1, ROOT, 'r%da' % k, fuse='root', mat='bark'), bark)
    m.share['root'] = 3900

    # ---- arms
    def strands(core, crad, w, turns, r, cols, n=10):
        for q, ph in enumerate((0.0, 0.34, 0.67)):
            pts, rr = [], []
            for i in range(n):
                u = i / (n - 1); x = u * (len(core) - 1); j = min(len(core) - 2, int(x)); f = x - j
                c = core[j].lerp(core[j + 1], f); cr = crad[j] + (crad[j + 1] - crad[j]) * f
                tan = (core[j + 1] - core[j]).normalized(); e1 = tan.cross(V((0, 1, 0.2))).normalized(); e2 = tan.cross(e1)
                a = math.tau * (ph + turns * u)
                pts.append(c + (e1 * math.cos(a) + e2 * math.sin(a)) * cr * 0.95); rr.append(r * (0.8 + 0.7 * u * cr / max(crad)))
            m.shade(m.rope(pts, rr, cols[q], w=w, mat='bark', n=6, sub=2), lambda p, c=cols[q]: mix(c, bark(p), 0.35))
    # the ruling arm: a taproot as thick as a hero, ending in a knuckled club
    sh, el, fi = SH[-1], EL[-1], FI[-1]
    WR = chain([(sh, 'armR'), (el, 'foreR'), (fi, 'foreR')])
    core = [sh + V((0.15, 0, 0)), sh.lerp(el, 0.5) + V((-0.12, 0, 0.16)), el, el.lerp(fi, 0.5) + V((-0.12, 0, 0)), fi + V((0, 0.12, 0.2))]
    crad = [0.34, 0.33, 0.36, 0.46, 0.56]
    m.shade(m.tube(core, crad, ROOT, bones=['armR', 'armR', 'foreR', 'foreR'], fuse='arm', mat='bark'), bark)
    strands(core, crad, WR, -1.15, 0.17, (ROOTL, ROOT, CRMD))
    m.shade(m.ell(sh + V((-0.08, 0, 0.08)), (0.56, 0.54, 0.5), PUR, 'armR', fuse='arm', mat='bark'), lambda p: mix(PUR, ROT, 0.5 * smooth(0, 0.6, nz(p, 3))))
    m.shade(m.ell(fi + V((0, 0.05, 0.03)), (0.74, 0.68, 0.64), ROOT, 'foreR', fuse='arm', mat='bark'), bark)
    for j in range(4):                                                       # knuckles and curled root fingers
        fx = 0.52 - 0.35 * j
        b0 = fi + V((fx, -0.42, 0.30)); b1 = fi + V((fx * 1.12, -0.78, 0.10)); b2 = fi + V((fx * 1.06, -0.72, -0.46))
        m.shade(m.tube([b0, b1, b2], [0.24, 0.235, 0.17], ROOT, bone='foreR', fuse='arm', mat='bark'), bark)
        m.ell(b0 + V((0, -0.12, 0.1)), 0.2, ROOTL, 'foreR', fuse='arm', mat='bark')
        m.cone(b2 + V((0, 0, 0.05)), b2 + V((fx * 0.1, -0.24, -0.10)), 0.13, 0.0, ROOTD, 'foreR', n=6, mat='bark')
    m.shade(m.tube([fi + V((0.55, -0.1, 0.0)), fi + V((0.86, -0.42, -0.02)), fi + V((0.72, -0.72, -0.3))], [0.25, 0.22, 0.13], ROOT, bone='foreR', fuse='arm', mat='bark'), bark)
    for j, (dx, dy, dz, L) in enumerate(((-0.75, 0.35, 0.55, 0.5), (-0.2, 0.75, 0.5, 0.42), (-0.95, -0.15, 0.1, 0.4), (0.35, 0.5, 0.75, 0.36))):     # snapped-off side roots
        dd = V((dx, dy, dz)).normalized(); a = fi + dd * 0.55
        m.cone(a, a + dd * L, 0.15, 0.05, ROOTL if j % 2 else ROOT, 'foreR', n=7, mat='bark')
        m.ball(a + dd * L, 0.055, CRM, 'foreR', mat='bark', sub=1)
    for j in range(6):
        p = el.lerp(fi, 0.05 + 0.12 * j) + V((-0.40, 0.12, -0.05))
        rootlet(m, p, (-0.7, 0.5, -0.8), 0.5 - 0.04 * j, 0.055, ROOTD, 'foreR', curl=(0, 0, -0.15)); m.pieces[-1]['mat'] = 'bark'
    # the signing arm: thin, courtly, with the decree
    sh, el, fi = SH[1], EL[1], FI[1]
    WL = chain([(sh, 'armL'), (el, 'foreL'), (fi, 'hand'), (fi + V((0, -0.4, 0)), 'hand')])
    core = [sh + V((-0.15, 0, 0)), sh.lerp(el, 0.5) + V((0.12, 0, 0.12)), el, el.lerp(fi, 0.5) + V((0.05, 0, -0.04)), fi]
    crad = [0.24, 0.2, 0.17, 0.17, 0.15]
    m.shade(m.tube(core, crad, ROOT, bones=['armL', 'armL', 'foreL', 'foreL'], fuse='arm', mat='bark'), bark)
    strands(core, crad, WL, 1.3, 0.10, (ROOTL, ROOT, CRMD))
    m.shade(m.ell(sh + V((0.05, 0, 0.05)), (0.42, 0.42, 0.38), PUR, 'armL', fuse='arm', mat='bark'), lambda p: mix(PUR, ROT, 0.4 * smooth(0, 0.6, nz(p, 3))))
    m.shade(m.ell(fi, (0.24, 0.24, 0.2), ROOT, 'hand', fuse='arm', mat='bark'), bark)
    for j in range(4):
        fx = -0.18 + 0.125 * j
        m.shade(m.tube([fi + V((fx, -0.1, 0.08)), fi + V((fx * 1.2, -0.36, 0.14)), fi + V((fx * 1.2, -0.46, -0.05))], [0.085, 0.075, 0.05], ROOTL, bone='hand', fuse='arm', mat='bark'), bark)
    m.shade(m.tube([fi + V((-0.2, 0, 0.02)), fi + V((-0.3, -0.2, -0.05)), fi + V((-0.2, -0.36, -0.10))], [0.09, 0.075, 0.05], ROOTL, bone='hand', fuse='arm', mat='bark'), bark)
    m.share['arm'] = 4300
    # the Royal Decree: a till receipt as long as he is, curling on the floor
    s0 = fi + V((0.02, -0.40, 0.10))
    SW = chain([(s0, 'hand'), (m.bones['scroll1'][0], 'scroll1'), (m.bones['scroll2'][0], 'scroll2'), (s0 + V((0, -0.1, -1.8)), 'scroll2')])
    prof = [(0.16, 0.10), (0.02, 0.17), (-0.03, 0.0), (-0.05, -0.3), (0.02, -0.7), (-0.04, -1.1), (0.0, -1.45), (-0.12, -1.66), (-0.34, -1.72), (-0.42, -1.60), (-0.32, -1.52), (-0.24, -1.60)]
    PW = 0.37

    def scr(u, v):
        x = v * (len(prof) - 1); i = min(int(x), len(prof) - 2); f = x - i
        y = prof[i][0] + (prof[i + 1][0] - prof[i][0]) * f; z = prof[i][1] + (prof[i + 1][1] - prof[i][1]) * f
        return s0 + V(((u - 0.5) * 2 * PW * (1 + 0.04 * math.sin(v * 23)), y + 0.05 * math.sin(v * 9 + u * 2.4), z))
    pc = m.sheet(scr, 5, 22, 0.02, lambda u, v: mix(PAPER, C('#c9ac74'), 0.7 * smooth(0.75, 1.0, abs(u * 2 - 1)) + 0.12), mat='canvas', bone='scroll1'); m.skin(pc, SW)
    face = Euler((rad(90), 0, 0), 'XYZ').to_matrix()

    def on(z, x):                                                                     # point on the receipt's face at height z (from its top), x across
        for i in range(2, len(prof) - 1):
            if prof[i + 1][1] <= z <= prof[i][1]:
                f = (prof[i][1] - z) / (prof[i][1] - prof[i + 1][1]); y = prof[i][0] + (prof[i + 1][0] - prof[i][0]) * f
                v = (i + f) / (len(prof) - 1); u = x / (2 * PW) + 0.5
                return s0 + V((x, y + 0.05 * math.sin(v * 9 + u * 2.4) - 0.022, z))
    m.skin(m.text('DECREE', on(-0.36, 0), face, 0.17, INK, 'scroll1', mat='canvas'), SW)
    for k in range(8):
        z = -0.54 - 0.10 * k; w = (0.40, 0.30, 0.44, 0.26, 0.38, 0.42, 0.24, 0.36)[k]
        for x0, ww in ((-0.27 + w / 2, w), (0.24, 0.12)):
            m.skin(m.box(on(z, x0), (ww * (1 if k < 7 else 1), 0.012, 0.05), INK if k != 6 else RED, 'scroll1', mat='canvas'), SW)
    q = on(-1.30, 0.12)
    m.skin(m.cyl(q + V((0, 0.02, 0)), q + V((0, -0.05, 0)), 0.15, C('#b01c24'), 'scroll2', n=12, mat='skin'), SW)
    m.skin(m.cyl(q + V((0, 0, 0)), q + V((0, -0.065, 0)), 0.09, C('#d8433c'), 'scroll2', n=10, mat='skin'), SW)
    for sx in (1, -1):
        m.skin(m.fin([q + V((sx * 0.02, 0, -0.08)), q + V((sx * 0.13, -0.01, -0.36)), q + V((sx * 0.06, -0.01, -0.31)), q + V((-sx * 0.0, -0.01, -0.36))], 0.02, C('#b01c24'), 'scroll2', mat='canvas'), SW)

    # ---- the robe: a potato sack, and a collar of ermine mould
    CW = chain([(CP[0], 'cape0'), (CP[1], 'cape1'), (CP[2], 'cape2'), (CP[3], 'cape3'), ((0, 3.0, 0.1), 'cape3')])

    def cape(u, v):
        a = rad(82 + 196 * u); fold = math.sin(u * math.pi * 11) * (0.03 + 0.10 * v) + 0.05 * math.sin(u * 23 + 1) * v
        d = V((math.sin(a), -math.cos(a), 0)); back = max(0.0, -math.cos(a))
        r = 1.10 + 0.62 * v + 0.10 * math.sin(v * math.pi) + fold; z = 2.95 - 2.62 * v - 0.12 * abs(u * 2 - 1) * (1 - v)
        train = smooth(0.62, 1.0, v) * back
        return V((d.x * r * (1 - 0.20 * train), 0.12 + d.y * r * 0.98 + train * 1.05, max(0.06, z - 0.12 * train) + 0.10 * math.sin(u * 37) * v * (1 - train)
                  + 0.36 * smooth(0.72, 1.0, v) * back * sum(math.exp(-((d.x * r * (1 - 0.2 * train) - x) / 0.26) ** 2) for x in (0.92, -0.92))))
    def cape_col(u, v):
        s = u * math.pi * 11
        c = mix(SACK, SACKD, 0.35 + 0.35 * math.sin(s + 0.6)); c = mix(c, ROT, 0.6 * smooth(0.82, 1.0, v))
        return mix(c, C('#7d2a3a'), 0.95) if abs(v - 0.90) < 0.035 or abs(v - 0.80) < 0.02 else c
    m.skin(m.sheet(cape, 34, 12, 0.05, cape_col, mat='canvas', bone='cape0'), CW)

    def on_cape(x, v):                                                                # a frame on the outside of the sack's back
        u = 0.5 - x / 3.0
        p = V(cape(u, v)); a = V(cape(u - 0.02, v)); b = V(cape(u, v - 0.03)); ex = (a - p).normalized(); ey = (b - p).normalized(); n = ex.cross(ey).normalized()
        if n.y < 0:
            n = -n; ex = -ex
        return p + n * 0.19, Matrix((ex, n.cross(ex), n)).transposed()
    for s, v, h in (('GRADE', 0.24, 0.30), ('C', 0.42, 0.56), ('POTATOES', 0.60, 0.22)):
        p, M = on_cape(0, v); m.skin(m.text(s, p, M, h, C('#7d2a3a'), 'cape1', mat='canvas', font_w=2.0), CW)
    rnd = random.Random(4)
    m.voxel = {'col': 0.045}
    for i in range(22):
        a = rad(66 + 228 * i / 21); d = V((math.sin(a), -math.cos(a), 0)); r = 1.12 + 0.05 * (i % 2)
        c = V((d.x * r * 1.02, 0.12 + d.y * r, 2.96 - 0.20 * abs(i / 10.5 - 1) + 0.05 * (i % 2)))
        m.shade(m.ell(c, (0.27, 0.27, 0.235 + 0.04 * rnd.random()), FUZZ, 'cape0', fuse='col', mat='canvas'), lambda p: mix(FUZZ, C('#b9c4a4'), 0.55 * smooth(-0.1, 0.6, nz(p, 3.3))))
        if i % 2 == 0:
            t = c + d * 0.24 + V((0, 0, 0.06))
            m.rope([t, t + d * 0.06 + V((0, 0, -0.16)), t + d * 0.05 + V((0.0, 0, -0.27))], [0.05, 0.045, 0.008], BLACK, w='cape0', mat='canvas', n=5, sub=1)
    m.disp('col', lambda p, n: 0.05 * nz(p, 6, 2) + 0.03 * nz(p, 13, 4)); m.share['col'] = 1700

    # ---- crown: gold, radish points, jewels that are price stickers
    cax = V((0.17, 0.16, 1)).normalized(); CQ = _align(cax); cb = Tc + V((0.03, -0.20, 0.02)); CR = 0.86
    pc = m.lathe([(CR - 0.06, 0.02), (CR + 0.01, -0.02), (CR + 0.09, 0.04), (CR + 0.05, 0.10), (CR + 0.06, 0.38), (CR + 0.12, 0.44), (CR + 0.06, 0.50), (CR - 0.05, 0.48), (CR - 0.06, 0.02)], GOLDC, 'crown', base=cb, axis=cax, n=28, mat='gold', thr=40)
    m.shade(pc, lambda p: mix(GOLDC, C('#a8641a'), 0.5 * smooth(0.1, 0.6, nz(p, 2.8, 9))))
    for k in range(8):
        a = math.tau * (k + 0.5) / 8; o = V((math.cos(a), math.sin(a), 0)); tg = V((-math.sin(a), math.cos(a), 0)); h = 0.66 + 0.2 * (k % 2); ln = 0.12 if k != 3 else 0.42
        tip = cb + CQ @ (o * (CR + ln) + V((0, 0, 0.44 + h)))
        base = [cb + CQ @ (o * (CR + 0.03) + tg * w + V((0, 0, 0.44))) for w in (0.33, -0.33)]
        mid = [cb + CQ @ (o * (CR + ln * 0.35) + tg * w + V((0, 0, 0.44 + h * 0.45))) for w in (0.17, -0.17)]
        m.fin([base[0], base[1], mid[1], tip, mid[0]], 0.10, GOLDC, 'crown', mat='gold')
        if k != 6:                                                                   # a radish on every point but the one it lost
            ax = CQ @ (o * 0.35 + V((0, 0, 1))).normalized()
            pc = m.lathe([(0, -0.13), (0.10, -0.09), (0.145, 0.02), (0.10, 0.12), (0.03, 0.16), (0.012, 0.30), (0, 0.34)], C('#d42a4a'), 'crown', base=tip + ax * 0.06, axis=ax, n=9, thr=180, mat='skin')
            m.shade(pc, lambda p, t=tip, x=ax: mix(C('#d42a4a'), C('#f8efe0'), smooth(0.12, 0.2, (p - t).dot(x))))
    for k, (a, c1, c2) in enumerate(((-90, '#ffd21e', '#c8281e'), (-38, '#f4ecd8', '#2f62b8'), (12, '#f4ecd8', '#3a8a44'), (-142, '#f4ecd8', '#c8281e'), (150, '#f4ecd8', '#2f62b8'), (70, '#ffd21e', '#c8281e'))):
        o = CQ @ V((math.cos(rad(a)), math.sin(rad(a)), 0)); M = basis(o, CQ @ V((-math.sin(rad(a)), math.cos(rad(a)), 0))); p = cb + CQ @ V((0, 0, 0.24)) + o * (CR + 0.08)
        if k in (0, 5):
            burst(m, p, M, 0.27, C(c1), 'crown', points=12, inner=0.8, mat='canvas')
            m.text('50%', p + o * 0.02, M @ Euler((0, 0, rad(-8)), 'XYZ').to_matrix(), 0.19, C(c2), 'crown', mat='canvas', font_w=2)
        else:
            m.cyl(p - o * 0.02, p + o * 0.02, 0.15, C(c1), 'crown', n=12, mat='canvas'); m.cyl(p, p + o * 0.035, 0.10, C(c2), 'crown', n=10, mat='canvas')
    # REDUCED: the newest sticker, slapped on the brow over an older price, flapping
    ps, Ms = B.frame(60, 40, 0.05, roll=-10); m.bones['sticker'] = (ps + Ms @ Vector((-0.34, 0, 0)), 'bulb')
    m.box(ps - Ms @ Vector((0.03, 0.07, 0.02)), (0.78, 0.36, 0.02), PAPER, 'sticker', rot=Ms, mat='canvas')
    m.slab(ps, (0.80, 0.36, 0.025), C('#ff7a1a'), 'sticker', rot=Ms, bevel=0.01, sub=0.2, mat='canvas', wear=C('#ffb050'))
    m.text('REDUCED', ps + Ms @ Vector((0, 0.02, 0.02)), Ms, 0.145, C('#2a1208'), 'sticker', mat='canvas', font_w=1.6)

    # ---- greens
    G = [(-6, 0.10, 1.85, 0.34, 0.0, LEAF, 'F'), (-50, 0.45, 1.8, 0.36, 0.0, LEAFD, 'F'), (40, 0.5, 1.75, 0.36, 0.0, LEAF, 'F'), (74, 1.45, 1.12, 0.38, 0.55, LEAF, 'L'), (112, 1.2, 1.4, 0.34, 0.2, LEAFD, 'L'),
         (152, 1.55, 0.95, 0.36, 0.85, WILT, 'B'), (184, 0.7, 1.72, 0.36, 0.05, LEAF, 'B'), (214, 1.35, 1.2, 0.36, 0.5, LEAFD, 'B'), (-88, 1.5, 1.05, 0.38, 0.6, LEAF, 'R'), (-122, 1.0, 1.5, 0.34, 0.15, LEAF, 'R'), (-68, 1.75, 0.62, 0.30, 1.0, WILT, 'R'), (100, 0.35, 1.9, 0.30, 0.0, LEAFD, 'L')]
    for i, (az, L, h, w, dr, c, bn) in enumerate(G):
        d = V((math.sin(rad(az)), -math.cos(rad(az)), 0))
        leaf(m, Tc + d * 0.2 + V((0, 0.16, 0.02)), d, L, h, w, dr, c, STEM, ['lf%s1' % bn, 'lf%s2' % bn], seed=i)
    # mould blooms on his back and shoulder
    for (az, el, k) in ((132, 30, 5), (-140, 36, 5), (196, 12, 4)):
        for j in range(k):
            p, n = B.at(az + (j - k / 2) * 9, el + (7 if j % 2 else -6), -0.01)
            orb(m, p, 0.10 + 0.035 * (j % 2), mix(FUZZ, C('#a9d2bc'), 0.5), 'bulb', n=7, squash=0.6, mat='canvas')
    # ---- the pages
    for sx, nm in ((1, 'pageL'), (-1, 'pageR')):
        page(m, PG[sx], nm, 1.0 if sx > 0 else 0.86, 0 if sx > 0 else 8, PURL, CRM, LEAF, ROOTL, PG[sx] + V((-sx * 0.10, -0.42, 0.40)))

    # veins of rot that push out through the club when it strikes
    for k in range(7):
        a = k * 2.399; z = 1 - 2 * (k + 0.5) / 7
        d0 = V((math.sqrt(1 - z * z) * math.cos(a), math.sqrt(1 - z * z) * math.sin(a), z)); t0 = d0.orthogonal().normalized()
        pts = []
        for i in range(6):
            q = (d0 + t0 * (i - 2.5) * 0.34 + d0.cross(t0) * (0.16 if i % 2 else -0.16)).normalized(); q.z = max(q.z, -0.28)
            pts.append(FI[-1] + V((q.x * 0.55, 0.02 + q.y * 0.52, 0.03 + q.z * 0.48)))
        m.rope(pts, [0.01, 0.05, 0.06, 0.06, 0.05, 0.01], GLOW, w='veins', mat='glow', n=4, sub=1)

    # ---- animation
    def beat(t, n=2):
        x = (t * n) % 1.0
        return bump(x, 0.0, 0.09, 0.26) + 0.6 * bump(x, 0.24, 0.34, 0.6)

    def level(pitch, roll=0.0):
        return {'r%da' % i: P(rot=lift(az, pitch * math.cos(rad(az)) + roll * math.sin(rad(az)))) for i, az, L in RT}

    def greens(amp, f=1, bend=0.0):
        def fn(t):
            p = {}
            for k, (nm, az) in enumerate(LV):
                p['lf%s1' % nm] = P(rot=lift(az, bend * 0.5 + amp * sn(t * f, k * 0.23), amp * 0.5 * sn(t * f, k * 0.31)))
                p['lf%s2' % nm] = P(rot=lift(az, bend + amp * 1.7 * sn(t * f, k * 0.23 - 0.14)))
            return p
        return fn

    def robe(a, sway=0.0):
        return {'cape0': P(rot=(a * 0.25, 0, sway * 0.4)), 'cape1': P(rot=(a * 0.5, 0, sway)), 'cape2': P(rot=(a * 0.45, 0, sway)), 'cape3': P(rot=(-a * 0.9, 0, sway * 0.8))}

    def small(t, k):                                   # a page shifting from foot to foot, k = which one
        return P(loc=(0, 0, 0.07 * abs(sn(t * 2, k * 0.3)) * (1 if k else 0.4)), rot=(4 * sn(t * 2, 0.2 + k * 0.2), 6 * sn(t * 2, k * 0.4), 5 * sn(t, k * 0.5)))

    def idle(t):
        br = sn(t)
        p = {'body': P(rot=(1.4 * sn(t, 0.05), 1.0 * sn(t, 0.3), 2.2 * sn(t, 0.3))), 'bulb': P(s=(1 + 0.016 * sn(t, 0.3), 1 + 0.016 * sn(t, 0.3), 1 + 0.028 * br)),
             'jaw': P(rot=(5 + 5 * sn(t, 0.15), 0, 0)), 'beard1': P(rot=(4 * sn(t, 0.3), 4 * sn(t, 0.1), 0)), 'beard2': P(rot=(7 * sn(t, 0.15), 6 * sn(t, -0.05), 0)),
             'heart': P(s=1 + 0.17 * beat(t, 3)), 'crown': P(loc=(0, 0, 0.03 * br), rot=(1.5 * sn(t, 0.4), 2 * sn(t, 0.2), 0)), 'veins': P(s=0.9),
             'browL': P(loc=(0, 0, 0.05 * sn(t, 0.6)), rot=(0, 5 * sn(t, 0.6), 0)), 'browR': P(loc=(0, 0, 0.02 * sn(t, 0.2))),
             'armR': P(rot=(2.2 * sn(t, 0.55), -1.5 * br, 0)), 'foreR': P(rot=(-3 * sn(t, 0.65), 0, 0)), 'armL': P(rot=(4 * sn(t, 0.2), 3 * br, 0)), 'foreL': P(rot=(-6 - 6 * sn(t, 0.3), 0, 4 * sn(t, 0.5))),
             'hand': P(rot=(5 * sn(t, 0.42), 0, 6 * sn(t, 0.1))), 'scroll1': P(rot=(4 + 5 * sn(t, 0.5), 3 * sn(t, 0.2), 0)), 'scroll2': P(rot=(-3 + 7 * sn(t, 0.36), 0, 0)),
             'sticker': P(rot=(0, 7 * max(0, sn(t * 2, 0.2)), 0)), 'pageL': small(t, 0), 'pageR': small(t, 1), 'eyeL': P(s=1 + 0.05 * beat(t, 3)), 'eyeR': P(s=1 + 0.05 * beat(t, 3))}
        for i, az, L in RT:
            p['r%da' % i] = P(rot=lift(az, 2.5 * sn(t, i * 0.17), 3 * sn(t, i * 0.29)))
            p['r%db' % i] = P(rot=lift(az, 5 * sn(t * 2, i * 0.23), 8 * sn(t, i * 0.31 + 0.2)))
        return merge(p, greens(3.5)(t), robe(2 * sn(t, 0.4), 1.5 * sn(t, 0.15)), level(1.4 * sn(t, 0.05), 1.0 * sn(t, 0.3)))

    def move(t):
        s1 = sn(t); reach = sn(t, 0.0); plant_ = max(0.0, -sn(t, 0.25))      # the club swings out, digs in and hauls the rest of him after it
        up = max(0.0, sn(t, 0.25))
        p = {'body': P(loc=(0, -0.05 * s1, 0.05 * abs(s1)), rot=(6 + 4 * sn(t, 0.1), -4 * sn(t, 0.2), 6 * sn(t, 0.05))), 'bulb': P(s=(1 + 0.02 * s1, 1, 1 - 0.03 * sn(t * 2, 0.1))),
             'jaw': P(rot=(7 + 6 * sn(t * 2, 0.2), 0, 0)), 'beard1': P(rot=(8 * sn(t * 2, 0.3), 8 * s1, 0)), 'beard2': P(rot=(12 * sn(t * 2, 0.15), 9 * sn(t, -0.1), 0)), 'heart': P(s=1 + 0.2 * beat(t, 2)), 'veins': P(s=0.9),
             'crown': P(loc=(0, 0, 0.05 * abs(sn(t, 0.1))), rot=(4 * sn(t * 2, 0.4), 5 * s1, 0)),
             'armR': P(rot=(-13 - 15 * reach, 10 * up, 0)), 'foreR': P(rot=(-6 - 14 * up - 4 * reach, 0, 0)), 'armL': P(rot=(-6 + 12 * sn(t, 0.5), 4 * s1, 0)), 'foreL': P(rot=(-8 + 6 * sn(t, 0.6), 0, 0)), 'hand': P(rot=(6 * sn(t, 0.7), 0, 0)),
             'scroll1': P(rot=(12 + 10 * sn(t * 2, 0.4), 8 * s1, 0)), 'scroll2': P(rot=(12 * sn(t * 2, 0.2), 6 * s1, 0)), 'sticker': P(rot=(0, 10 * max(0, sn(t * 2)), 0)),
             'pageL': P(loc=(0, 0, 0.16 * abs(sn(t * 2))), rot=(-8, 8 * sn(t * 2), 0)), 'pageR': P(loc=(0, 0, 0.16 * abs(sn(t * 2, 0.25))), rot=(-8, 8 * sn(t * 2, 0.25), 0))}
        for i, az, L in RT:
            ph = i / 3.0; u = max(0.0, sn(t, ph))
            p['r%da' % i] = P(rot=lift(az, 1 + 12 * u, 13 * sn(t, ph + 0.25))); p['r%db' % i] = P(rot=lift(az, 2 + 18 * u + 5 * sn(t * 2, ph), 13 * sn(t, ph + 0.4)))
        return merge(p, greens(7, 2, -4)(t), robe(9 + 5 * sn(t * 2, 0.3), 3 * s1), level(6 + 4 * sn(t, 0.1), -4 * sn(t, 0.2)))

    def attack(t):
        w = seg(t, 0.0, 0.25) * (1 - seg(t, 0.31, 0.44)); k = seg(t, 0.31, 0.44) * (1 - seg(t, 0.64, 1.0)); j = bump(t, 0.41, 0.47, 0.66); f = seg(t, 0.05, 0.3) * (1 - seg(t, 0.6, 0.95))
        p = {'body': P(loc=(0.06 * w, 0.22 * w - 0.50 * k, 0.16 * w - 0.05 * j), rot=(-15 * w + 11 * k, 7 * w - 6 * k, -20 * w + 20 * k)), 'bulb': P(s=(1 - 0.05 * w + 0.07 * j, 1 - 0.04 * w + 0.07 * j, 1 + 0.08 * w - 0.10 * j)),
             'jaw': P(rot=(12 * w + 34 * k, 0, 0)), 'beard1': P(rot=(-24 * w + 26 * k, 10 * w - 14 * k, 0)), 'beard2': P(rot=(-26 * w + 34 * j, 0, 0)), 'cracks': P(s=1 + 0.03 * f), 'heart': P(s=1 + 0.75 * f), 'veins': P(s=0.9 + 0.42 * f),
             'crown': P(loc=(0, -0.04 * w, -0.03 * w + 0.20 * bump(t, 0.44, 0.54, 0.74)), rot=(-7 * w + 12 * j, 6 * j, 0)), 'browL': P(loc=(0, 0, -0.05 * f), rot=(0, 10 * f, 0)), 'browR': P(loc=(0, 0, -0.05 * f), rot=(0, -10 * f, 0)),
             'armR': P(rot=(-128 * w - 15 * k, -14 * w + 8 * k, 14 * w)), 'foreR': P(rot=(-46 * w - 7 * k, 0, 0)), 'armL': P(rot=(26 * w - 34 * k, 16 * w + 14 * k, 0)), 'foreL': P(rot=(10 * w - 22 * k, 0, 0)), 'hand': P(rot=(14 * w - 24 * k, 0, 10 * j)),
             'scroll1': P(rot=(-30 * w + 44 * k, 14 * w - 14 * k, 0)), 'scroll2': P(rot=(-24 * w + 40 * j, 0, 0)), 'sticker': P(rot=(0, 50 * j, 0)),
             'eyeL': P(s=1 + 0.35 * f), 'eyeR': P(s=1 + 0.35 * f), 'pageL': P(loc=(0, 0, 0.34 * bump(t, 0.44, 0.58, 0.76)), rot=(0, 0, 0)), 'pageR': P(loc=(0, 0, 0.40 * bump(t, 0.46, 0.61, 0.8)), rot=(0, 10 * j, 0))}
        for i, az, L in RT:
            p['r%da' % i] = P(rot=lift(az, 7 * k - 3 * w)); p['r%db' % i] = P(rot=lift(az, 8 * w + 24 * j * (0.6 + 0.4 * sn(t * 3, i * 0.2))))
        return merge(p, {b: P(rot=lift(az, (-12 if b[-1] == '1' else -22) * w + (16 if b[-1] == '1' else 34) * j)) for nm, az in LV for b in ('lf%s1' % nm, 'lf%s2' % nm)}, robe(-8 * w + 26 * k), level(-15 * w + 11 * k, 7 * w - 6 * k))

    def hit(t):
        k = bump(t, 0.0, 0.22, 1.0); r = sn(t * 3) * (1 - t)
        p = {'body': P(loc=(0, 0.22 * k, 0), rot=(-11 * k, 4 * r, 8 * k)), 'bulb': P(s=(1 + 0.06 * k, 1 + 0.05 * k, 1 - 0.08 * k)), 'jaw': P(rot=(24 * k, 0, 0)), 'beard1': P(rot=(-22 * k, 0, 0)), 'beard2': P(rot=(-26 * k, 0, 0)),
             'heart': P(s=1 - 0.3 * k), 'veins': P(s=0.9), 'crown': P(loc=(0, 0.05 * k, 0.12 * k), rot=(-10 * k, 12 * k, 0)), 'armR': P(rot=(-10 * k, -10 * k, 0)), 'armL': P(rot=(-26 * k, 18 * k, 0)), 'scroll1': P(rot=(30 * k, 0, 0)), 'scroll2': P(rot=(24 * k, 0, 0)),
             'eyeL': P(s=1 - 0.45 * k), 'eyeR': P(s=1 - 0.45 * k), 'sticker': P(rot=(0, 40 * k, 0)), 'pageL': P(loc=(0, 0, 0.08 * k)), 'pageR': P(loc=(0, 0, 0.12 * k))}
        for i, az, L in RT:
            p['r%db' % i] = P(rot=lift(az, 14 * k))
        return merge(p, greens(0, 1, 26 * r)(t), robe(8 * k), level(-11 * k, 4 * r))

    def cast(t):
        """The Royal Decree: the receipt held up to be read, the maw bellowing it."""
        sh = sn(t * 6); q = sn(t)
        p = {'body': P(loc=(0, 0.05, 0.05), rot=(-9 + 2 * q, 2 * sh * 0.3, 8 + 3 * q)), 'bulb': P(s=(1 + 0.02 * sh, 1 + 0.02 * sh, 1.05 + 0.02 * q)), 'jaw': P(rot=(26 + 9 * sn(t * 4), 0, 0)), 'beard1': P(rot=(-8 + 6 * sn(t * 4, 0.3), 0, 0)), 'beard2': P(rot=(9 * sn(t * 4, 0.15), 0, 0)),
             'heart': P(s=1.45 + 0.16 * sn(t * 4)), 'veins': P(s=1.12 + 0.05 * sn(t * 4)), 'crown': P(loc=(0, 0, 0.03 + 0.02 * sh)), 'armL': P(rot=(-62 + 4 * q, 18, 0)), 'foreL': P(rot=(-34 + 5 * sn(t * 2), 0, 0)), 'hand': P(rot=(88 + 5 * sn(t * 2, 0.3), 0, 0)),
             'scroll1': P(rot=(4 + 7 * sn(t * 2, 0.4), 4 * q, 0)), 'scroll2': P(rot=(9 * sn(t * 2, 0.2), 0, 0)), 'armR': P(rot=(-14, -8 + 2 * q, 0)), 'foreR': P(rot=(-10, 0, 0)), 'eyeL': P(s=1.25 + 0.08 * sh), 'eyeR': P(s=1.25 + 0.08 * sh),
             'browL': P(loc=(0, 0, 0.07)), 'browR': P(loc=(0, 0, 0.07)), 'pageL': P(loc=(0, 0, 0.12 * abs(sn(t * 2)))), 'pageR': P(loc=(0, 0, 0.12 * abs(sn(t * 2, 0.25))))}
        for i, az, L in RT:
            p['r%db' % i] = P(rot=lift(az, 10 + 9 * sn(t * 2, i * 0.2)))
        return merge(p, greens(5, 3, 8)(t), robe(8 + 4 * sn(t * 2)), level(-9 + 2 * q))

    def rage(t):
        """Under a third of his health: he shakes, the heart hammers and the rot shows through."""
        sh = sn(t * 5)
        return merge(idle(t), {'body': P(rot=(5, 1.2 * sh, 0)), 'jaw': P(rot=(12 + 4 * sh, 0, 0)), 'heart': P(s=1.35 + 0.12 * sh), 'veins': P(s=1.28), 'eyeL': P(s=1.25), 'eyeR': P(s=1.25), 'armR': P(rot=(-9, 0, 2 * sh)),
                               'browL': P(loc=(0, 0, -0.05), rot=(0, 9, 0)), 'browR': P(loc=(0, 0, -0.05), rot=(0, -9, 0))}, greens(4, 5)(t), level(5))

    # death: he roars, the heart flares and goes out, and with nothing but grey inside him he caves in like last month's pumpkin.
    # The crown jumps off, tumbles down his back and lands round one of the pages, who gives a small royal hop.
    def death(t):
        st = bump(t, 0.0, 0.10, 0.26); shk = seg(t, 0.02, 0.12) * (1 - seg(t, 0.24, 0.34)); c1 = seg(t, 0.22, 0.42); c2 = seg(t, 0.40, 0.60); a = 0.45 * c1 + 0.55 * c2; j = bump(t, 0.40, 0.46, 0.56) + bump(t, 0.58, 0.64, 0.76)
        out = seg(t, 0.20, 0.5); fl = bump(t, 0.0, 0.14, 0.30); cr = seg(t, 0.26, 0.72)
        sq = 1 - 0.56 * a - 0.05 * j; top = lambda z: (z - 0.62) * (sq - 1) - 0.30 * a
        tw = 7 * sn(t * 9) * shk
        p = {'body': P(loc=(0, 0.05 * a, -0.28 * a), rot=(-10 * st + 7 * a, tw + 5 * a, 6 * a)), 'bulb': P(s=(1 + 0.24 * a + 0.04 * j, 1 + 0.2 * a + 0.04 * j, sq + 0.10 * st)),
             'cracks': P(s=1 + 0.02 * fl - 0.12 * seg(t, 0.3, 0.6)), 'jaw': P(rot=(34 * st + 30 * a, 0, 0)), 'beard1': P(rot=(-26 * st - 40 * a, 0, 0)), 'beard2': P(rot=(-30 * a, 10 * a, 0)), 'heart': P(s=max(0.02, 1 + 0.9 * fl - 0.98 * out)), 'veins': P(s=0.9 + 0.4 * fl),
             'eyeL': P(s=max(0.03, 1 + 0.5 * fl - 0.97 * seg(t, 0.36, 0.62))), 'eyeR': P(s=max(0.03, 1 + 0.5 * fl - 0.97 * seg(t, 0.46, 0.8))), 'browL': P(rot=(0, -14 * a, 0)), 'browR': P(rot=(0, 14 * a, 0)),
             'sticker': P(rot=(0, 60 * j + 25 * a, 0)),
             'cape0': P(loc=(0, 0.12 * a, top(2.75) + 0.28 * a), rot=(-5 * a, 0, 0), s=(1 + 0.18 * a, 1 + 0.12 * a, 1 - 0.50 * a)), 'cape1': P(rot=(5 * a, 0, 0)), 'cape2': P(rot=(4 * a, 0, 3 * a)),
             'armR': P(loc=(-0.22 * a, 0, top(2.78) + 0.28 * a), rot=(-70 * st * (1 - a) - 20 * a, 22 * a, -16 * a)), 'foreR': P(rot=(-20 * st - 34 * a, 6 * a, 0)), 'armL': P(loc=(0.24 * a, 0, top(2.72) + 0.28 * a), rot=(-60 * st * (1 - a) - 4 * a, -26 * a, 14 * a)),
             'foreL': P(rot=(-26 * st + 44 * a, 0, 0)), 'hand': P(rot=(30 * a, 0, 0)), 'scroll1': P(rot=(30 * st - 48 * a, 0, 0)), 'scroll2': P(rot=(-24 * a, 0, 10 * a)),
             'pageR': P(loc=(-0.25 * a, 0.95 * a, 0.18 * bump(t, 0.24, 0.32, 0.42) + 0.14 * bump(t, 0.60, 0.68, 0.78)), rot=(0, 0, 40 * seg(t, 0.7, 0.85)))}
        # the crown: carried by the body until it jumps, then along an arc onto the page
        end = PG[1] + V((0.75, 0.35, 0.0)); s0c = Tc; hopz = 1.15 * 4 * cr * (1 - cr)
        pos = s0c.lerp(end + V((0, 0, 0.15)), cr) + V((0, 0, hopz - 0.02))
        rel = seg(t, 0.24, 0.32)
        ride = V((0, 0, top(3.45) * (1 - rel) + 0.12 * st)); loc = (pos - s0c) * rel + ride * (1 - rel) if t < 0.99 else pos - s0c
        want = Quaternion(Vector((1, 0, 0)), rad(-360 * cr)) if cr < 1 else Quaternion()
        upright = Quaternion().slerp(_align(cax).to_quaternion().inverted(), cr)
        e = (want @ upright).to_matrix().to_euler('XYZ')
        bodyR = Euler([rad(x) for x in p['body'][3:6]], 'XYZ').to_matrix(); bl = Vector(p['body'][0:3]); hb = m.bones['body'][0]
        world = Tc + loc                                       # the crown bone hangs from the body: undo what the body does to it
        lo = bodyR.inverted() @ (world - hb - bl) - (Tc - hb); re = (bodyR.inverted() @ e.to_matrix()).to_euler('XYZ')
        bounce = bump(t, 0.72, 0.78, 0.88)
        p['crown'] = P(loc=(lo.x, lo.y, lo.z + 0.10 * bounce), rot=tuple(math.degrees(x) for x in re))
        p['pageL'] = P(loc=(0.75 * a, 0.35 * a, 0.30 * bump(t, 0.84, 0.91, 0.99)), rot=(0, 10 * sn(t * 4) * seg(t, 0.8, 0.9) * (1 - seg(t, 0.94, 1.0)), -170 * seg(t, 0.74, 0.86)), s=(1, 1, 1 - 0.28 * bump(t, 0.68, 0.74, 0.84)))
        for i, az, L in RT:
            wr = seg(t, 0.05, 0.2) * (1 - seg(t, 0.4, 0.75))
            p['r%da' % i] = P(rot=lift(az, 13 * a + 6 * wr * sn(t * 6, i * 0.3))); p['r%db' % i] = P(rot=lift(az, -8 * a + 20 * wr * abs(sn(t * 5, i * 0.3)), 12 * wr * sn(t * 4, i * 0.2)))
        for k, (nm, az) in enumerate(LV):
            p['lf%s1' % nm] = plus(P(loc=(0, 0, top(3.45) + 0.28 * a)), P(rot=lift(az, (-14 if nm == 'F' else -40) * a + 14 * tw / 7 + 8 * j))); p['lf%s2' % nm] = P(rot=lift(az, (-30 if nm == 'F' else -40) * a + 18 * j + 14 * st))
        return merge(p, level(-10 * st + 7 * a, tw + 5 * a))

    m.airborne = set()
    m.clip('idle', 3.6, idle, True)
    m.clip('move', 1.5, move, True)
    m.clip('attack', 0.62, attack, False)
    m.clip('hit', 0.36, hit, False)
    m.clip('death', 2.0, death, False)
    m.clip('cast', 1.6, cast, True)
    m.clip('rage', 1.2, rage, True)


# ------------------------------------------------------------------ boss_mother_mycel
@boss('boss_mother_mycel', tris=27500, size=4.8)
def boss_mother_mycel(m):
    """The Returns steward, waiting at an empty desk since the shop closed. She has grown into the desk, the queue and the hat;
    the sign says she will be back in five minutes, the ticket machine is still on 001 and the smile is company policy."""
    CAP = C('#c22a38'); CAPD = C('#7c1430'); CAPL = C('#ee5c46'); WART = C('#f6e6c6'); GILL = C('#f7c690'); GILLD = C('#d06a4a')
    FL = C('#f3dcc2'); FLP = C('#e89a90'); FLD = C('#8a3a48'); VEIL = C('#ffcf9a'); VEILD = C('#f08a68'); LIP = C('#d01c3e'); DARK = C('#2a0c18')
    PAPER = C('#f4ecd8'); CARD = C('#e8804e'); TAPE = C('#ffe0a0'); INK = C('#5a1a20'); WOOD = C('#bc4c32'); BRASS = C('#f0b93a'); GLOW = C('#ffa03c')
    m.dirt = C('#5a2c30'); m.hue = 0.09; m.edge = 0.35; m.ao = 0.46; m.cool = (0.80, 0.70, 0.86)
    HC = V((0, -0.10, 2.86)); HR = V((0.66, 0.60, 0.70))
    H = Blob(HC, HR, (-17, 0, 0))
    CC = V((0, 0.50, 2.98)); CR = _rotm((-35, 0, 0))
    # ---- skeleton
    m.bone('body', (0, 0.05, 0.5)); m.bone('chest', (0, 0.05, 1.78), 'body'); m.bone('head', (0, 0.0, 2.42), 'chest'); m.bone('jaw', H.at(0, -8, -0.2)[0], 'head')
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('eye' + nm, H.at(sx * 27, 14)[0], 'head'); m.bone('lid' + nm, H.at(sx * 27, 20)[0], 'head')
    m.bone('cap', CC, 'head')
    BR = (('F', 0), ('L', 90), ('B', 180), ('R', -90))
    for nm, az in BR:
        m.bone('br' + nm, CC + CR @ V((math.sin(rad(az)) * 0.95, -math.cos(rad(az)) * 0.95, 0.35)), 'cap')
    SH = {1: V((0.62, 0.0, 2.12)), -1: V((-0.62, 0.0, 2.12))}; EL = {1: V((1.52, -0.12, 1.66)), -1: V((-1.60, -0.10, 1.74))}; WR = {1: V((1.74, -0.98, 2.10)), -1: V((-1.78, -1.04, 1.92))}
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, SH[sx], 'chest'); m.bone('fore' + nm, EL[sx], 'arm' + nm); m.bone('hand' + nm, WR[sx], 'fore' + nm)
    m.bone('tk1', WR[1] + V((0.0, -0.3, -0.45)), 'handL'); m.bone('tk2', WR[1] + V((0.0, -0.3, -1.05)), 'tk1')
    for nm, az in BR:
        d = V((math.sin(rad(az)), -math.cos(rad(az)), 0)); m.bone('sk' + nm, d * 0.8 + V((0, 0.05, 1.25)), 'body')
    m.bone('lantern', (0, 0.05, 0.85), 'body'); m.bone('sign', (0, -0.98, 1.60), 'chest')
    KIDS = ((38, 1.86, 0.62), (-34, 1.80, 0.5), (112, 1.96, 0.54), (-122, 1.98, 0.6), (184, 1.95, 0.5))
    for i, (az, r, s) in enumerate(KIDS):
        m.bone('kid%d' % i, (r * math.sin(rad(az)), 0.05 - r * math.cos(rad(az)), 0))
    m.bone('spA', (0, 0.1, 1.6)); m.bone('spB', (0, 0.1, 1.6)); m.bone('spC', (0, 0.1, 1.6))

    def quad(p, names, r0, r1, base, c=V((0, 0.05, 0))):
        q = p - c; r = math.hypot(q.x, q.y); k = smooth(r0, r1, r) * 0.92
        a = math.atan2(q.x, -q.y); w = {base: 1 - k}
        for nm, az in BR:
            x = max(0.0, math.cos(a - rad(az))) ** 2
            if x * k > 0.01:
                w[names + nm] = x * k
        return w
    # ---- the hat: a sun hat with its brim turned up in front, so the lit gills frame the face
    def cp(a, v, o=0.0):
        f = smooth(-0.15, 0.80, math.cos(a)); th = v * rad(97); k = smooth(0.50, 1.0, v) * f
        r = 2.05 * math.sin(th) * (1 + 0.035 * math.sin(5 * a + 1) * v) - 0.55 * k
        z = 1.10 * math.cos(th) ** 0.8 if th < rad(90) else -0.10 * (v - 0.93) / 0.07
        z += 1.30 * k - (0.34 + 0.12 * math.sin(6 * a + 0.6)) * smooth(0.6, 1.0, v) * (1 - f)
        n = V((math.sin(a) * math.sin(th), -math.cos(a) * math.sin(th), 0.4 + math.cos(th))).normalized()
        return CC + CR @ (V((r * math.sin(a), -r * math.cos(a), z + 0.05)) + n * (0.045 * nz((math.sin(a) * 3, math.cos(a) * 3, v * 4), 1.0, 5)) + V((0, 0, o)))
    CAPW = lambda p: quad(CR.inverted() @ (p - CC), 'br', 0.95, 1.7, 'cap', V((0, 0, 0)))
    def capcol(u, v):
        s = math.sin(u * math.tau * 23 + 3 * math.sin(v * 5)) * smooth(0.6, 1.0, v)
        c = mix(CAPL, CAP, smooth(0.05, 0.55, v)); c = mix(c, CAPD, 0.75 * smooth(0.62, 0.95, v) + 0.10 * s)
        return mix(c, WART, 0.85) if v > 0.965 else c
    m.skin(m.sheet(lambda u, v: cp(u * math.tau, 0.02 + 0.98 * v), 40, 13, 0.07, capcol, mat='mushroom_cap', bone='cap', closed=True), CAPW)
    def under(a, w):
        v = 0.24 + 0.755 * w
        q = cp(a, v); c0 = CC + CR @ V((0, 0, 0.1)); inn = (CC + CR @ V((0, 0, 0.55)) - q)
        return q + inn.normalized() * (0.05 + 0.20 * (1 - w) + 0.05 * math.sin(w * math.pi))
    m.skin(m.sheet(lambda u, v: under(u * math.tau, v), 40, 6, 0.03, lambda u, v: mix(GILLD, GILL, 0.2 + 0.4 * v), mat='mushroom_gill', bone='cap', closed=True), CAPW)
    for i in range(44):                                                    # gills: tall blades, every third one lit
        a = math.tau * (i + 0.5) / 44; lit = i % 3 == 0; w0 = 0.08 if i % 2 == 0 else 0.34
        pts, nr = [], []
        for j in range(5):
            w = w0 + (0.985 - w0) * j / 4; q = under(a, w); inn = (CC + CR @ V((0, 0, 0.45)) - q).normalized(); pts.append(q + inn * 0.02); nr.append(inn)
        hh = (0.0, 0.14, 0.16, 0.12, 0.0)
        bm_pts = [(p, p + n * h) for p, n, h in zip(pts, nr, hh)]; side = V((math.cos(a), math.sin(a), 0)) * (0.022 if lit else 0.028)
        vs, fs = [], []
        for p, q in bm_pts:
            vs += [p + side, q, p - side]
        for j in range(4):
            b = j * 3; fs += [[b, b + 3, b + 4, b + 1], [b + 1, b + 4, b + 5, b + 2]]
        m.pieces.append(dict(v=vs, f=fs, col=GLOW if lit else GILL, bone='cap', mat='glow' if lit else 'mushroom_gill', fuse=None, thr=180, tint=0.0, wf=CAPW))
    rnd = random.Random(21)
    WT = [(20, .30, .17), (-38, .42, .20), (74, .50, .24), (128, .36, .21), (-100, .52, .25), (172, .55, .27), (-150, .34, .19), (48, .68, .15), (108, .72, .18), (150, .77, .17), (-168, .80, .19), (-128, .74, .17), (-72, .74, .14), (200, .40, .13), (-18, .60, .13), (84, .28, .12), (-60, .20, .13), (136, .56, .12), (-112, .30, .10), (92, .87, .12), (-92, .88, .11), (188, .66, .10)]
    for az, v, r in WT:                                                    # torn scraps of the veil she hatched from
        a = rad(az); p = cp(a, v); n = (cp(a, v, 0.0) - (CC + CR @ V((0, 0, -0.7)))).normalized()
        M = basis(n, V((1, 0.2, 0))); k = rnd.randint(5, 7); ph = rnd.random() * 6
        rr = [r * rnd.uniform(0.78, 1.18) for _ in range(k)]; vs = [p + n * 0.13 * (0.6 + r * 2)]; fs = []
        for hgt, sc in ((0.075, 0.62), (-0.05, 1.0)):
            for q in range(k):
                t = ph + math.tau * q / k; vs.append(p + M @ V((math.cos(t) * rr[q] * sc, math.sin(t) * rr[q] * sc, hgt)))
        for q in range(k):
            q2 = (q + 1) % k; fs += [[0, 1 + q, 1 + q2], [1 + q, 1 + k + q, 1 + k + q2, 1 + q2]]
        m.pieces.append(dict(v=vs, f=fs, col=WART, bone='cap', mat='mushroom_cap', fuse=None, thr=50, tint=0.0, wf=CAPW))
    # things that were brought back, and grew in: parcels, a boot, the old best-before stamp as a hat pin
    def on(az, v, o=0.0, spin=0.0, lean=0.0):
        p = cp(rad(az), v); n = (p - (CC + CR @ V((0, 0, -1.2)))).normalized(); M = basis(n, V((1, 0, 0))) @ _rotm((lean, 0, spin)); return p + n * o, M
    def parcel(az, v, size, spin, lean, txt=None):
        p, M = on(az, v, size[2] * 0.30, spin, lean); sx, sy, sz = size
        m.slab(p, size, CARD, 'cap', rot=M, bevel=0.03, sub=0.3, wear=C('#dcae74'), mat='paper')
        m.slab(p + M @ V((0, 0, sz * 0.5)), (sx * 1.012, sy * 0.20, 0.02), TAPE, 'cap', rot=M, bevel=0, sub=0, mat='paper')
        m.slab(p - M @ V((0, sy * 0.5, -sz * 0.2)), (sx * 0.0 + sy * 0.2, 0.02, sz * 0.42), TAPE, 'cap', rot=M, bevel=0, sub=0, mat='paper')
        if txt:
            F = M @ _rotm((90, 0, 0)); q = p - M @ V((0, sy * 0.5 + 0.012, 0))
            m.text(txt, q + M @ V((0, 0, -sz * 0.08)), F @ _rotm((0, 0, 9)), sz * 0.30, C('#c01828'), 'cap', mat='paper', font_w=2.2)
        return p, M
    parcel(152, 0.30, (0.92, 0.70, 0.56), 14, 8, 'RETURN')
    p, M = on(146, 0.27, 0.62, 30, 6)
    m.slab(p, (0.52, 0.46, 0.36), C('#a87444'), 'cap', rot=M, bevel=0.03, sub=0.2, wear=C('#dcae74'), mat='paper'); m.slab(p + M @ V((0, 0, 0.18)), (0.10, 0.47, 0.02), C('#c01828'), 'cap', rot=M, bevel=0, sub=0, mat='paper'); m.slab(p + M @ V((0, 0, 0.18)), (0.53, 0.10, 0.02), C('#c01828'), 'cap', rot=M, bevel=0, sub=0, mat='paper')
    parcel(-118, 0.44, (0.56, 0.46, 0.40), -24, -12, None)
    p, M = on(-66, 0.50, 0.10, -30, 0)                                     # a boot
    m.shade(m.tube([p + M @ V((0, 0.10, 0.50)), p + M @ V((0, 0.10, 0.22)), p + M @ V((0, 0.02, 0.04)), p + M @ V((0, -0.28, 0.0))], [0.15, 0.14, 0.16, 0.11], WOOD, 'cap', fuse=None, mat='paper', n=8, sub=2), lambda q: mix(WOOD, DARK, 0.3))
    m.torus(p + M @ V((0, 0.10, 0.52)), 0.145, 0.035, TAPE, 'cap', rot=M, mat='paper', n=10, m=5)
    p, M = on(92, 0.36, 0.0, 0, 24)                                       # the best-before stamp
    m.lathe([(0, 0.0), (0.05, 0.0), (0.05, 0.42), (0.16, 0.44), (0.17, 0.50), (0.08, 0.56), (0.06, 0.70), (0.13, 0.80), (0.12, 0.92), (0, 0.98)], WOOD, 'cap', base=p, axis=M @ V((0, 0, 1)), n=10, thr=60, mat='paper')
    m.lathe([(0.055, 0.40), (0.18, 0.42), (0.18, 0.47), (0.055, 0.48)], BRASS, 'cap', base=p, axis=M @ V((0, 0, 1)), n=10, thr=60, mat='gold')
    for az, v, h, s in ((170, 0.18, 0.95, 0.15), (124, 0.42, 0.38, 0.12), (110, 0.44, 0.28, 0.09), (-100, 0.36, 0.45, 0.12), (-88, 0.33, 0.30, 0.08)):
        p, M = on(az, v); shroomlet(m, p, M @ V((0, 0, 1)), h, s, CAPL, WART, 'cap')
    # NOW SERVING 001: the queue display, on a bent neck out of the crown
    p, M = on(8, 0.16, 0.0); q0 = p; q1 = p + V((0, 0.02, 0.42)); DM = _rotm((50, 0, 0)); DP = q1 + V((0, -0.02, 0.20))
    m.rope([q0 - V((0, 0, 0.1)), q0.lerp(q1, 0.6) + V((0.05, 0.06, 0)), q1], [0.07, 0.05, 0.05], BRASS, w='cap', mat='gold', n=7, sub=2)
    m.slab(DP, (1.02, 0.56, 0.16), CAPD, 'cap', rot=DM, bevel=0.04, sub=0.3, mat='paper', wear=FLP)
    m.slab(DP + DM @ V((0, -0.05, 0.085)), (0.90, 0.34, 0.03), DARK, 'cap', rot=DM, bevel=0.0, sub=0, mat='paper')
    m.text('NOW SERVING', DP + DM @ V((0, 0.195, 0.088)), DM, 0.082, PAPER, 'cap', mat='paper', font_w=1.8)
    m.text('001', DP + DM @ V((0, -0.05, 0.106)), DM, 0.27, GLOW, 'cap', mat='glow', font_w=2.4)

    # ---- the steward: face, bodice, sleeves
    def flesh(p):
        c = mix(FLD, FL, smooth(0.35, 1.9, p.z)); c = mix(c, FLP, 0.45 * smooth(0.0, 0.7, nz(p, 1.8, 4)))
        return mix(c, FLP, 0.5 * smooth(2.45, 2.15, p.z) * smooth(1.6, 2.0, p.z))
    torso = [m.cap((0, 0.05, 0.62), (0, 0.05, 1.9), 0.56, 0.36, FL, 'body', mat='skin'), m.ell((0, 0.02, 2.0), (0.56, 0.42, 0.42), FL, 'chest', mat='skin'), m.ell((0, -0.24, 2.06), (0.42, 0.24, 0.24), FL, 'chest', mat='skin'),
             m.cap((0, 0.05, 2.1), (0, -0.02, 2.65), 0.27, 0.25, FL, 'head', mat='skin'), m.ell(HC, HR, FL, 'head', mat='skin', rot=H.rot, sub=3)]
    for sx in (1, -1):
        torso.append(m.ell(H.at(sx * 38, -8, -0.03)[0], (0.25, 0.20, 0.20), FLP, 'head', mat='skin'))                             # cheeks held up by policy
        torso.append(m.ell(H.at(sx * 72, -30, -0.05)[0], (0.16, 0.18, 0.24), FL, 'head', mat='skin'))                             # jowls
    torso.append(m.ell(H.at(0, -52, -0.02)[0], (0.24, 0.18, 0.14), FL, 'jaw', mat='skin'))
    for i in range(9):                                                      # feet: ropes of mycelium feeling across the floor
        a = rad(i * 40 + 12); d = V((math.sin(a), -math.cos(a), 0)); s = V((d.y, -d.x, 0)) * (0.18 if i % 2 else -0.15); L = 1.0 + 0.25 * (i % 3)
        torso.append(m.tube([d * 0.35 + V((0, 0.05, 0.36)), d * 0.75 + s + V((0, 0.05, 0.13)), d * (1.0 * L) - s * 0.6 + V((0, 0.05, 0.07)), d * (1.35 * L) + s + V((0, 0.05, 0.035))], [0.20, 0.12, 0.07, 0.03], FLD, 'body', mat='skin'))
    m.shade(torso, flesh)
    p, n = H.at(0, 1, 0.0)
    m.shade(m.tube([H.at(0, 22, -0.03)[0], H.at(0, 8, 0.09)[0], H.at(0, -4, 0.17)[0], H.at(0, -7, 0.05)[0]], [0.06, 0.09, 0.11, 0.06], FLP, 'head', mat='skin'), lambda q: FLP)
    el_u = lambda s: -21 + 21 * s * s
    el_l = lambda s: -40 + 38 * s * s
    mouthc = [(H.at(50 * s, (el_u(s) + el_l(s)) / 2)[0], 0.135 * (1 - 0.55 * abs(s))) for s in (-0.9, -0.68, -0.44, -0.2, 0, 0.2, 0.44, 0.68, 0.9)]
    def carve(p, n):
        d = 0.010 * nz(p, 7, 3) + 0.018 * math.sin(math.atan2(p.x, -p.y) * 13 + 3 * nz(p, 1.3)) * smooth(1.7, 1.2, p.z)
        for sx in (1, -1):
            d -= 0.085 * (1 - smooth(0.08, 0.26, (p - H.at(sx * 27, 13)[0]).length))
        for c, r in mouthc:
            d -= 0.09 * (1 - smooth(r * 0.5, r * 1.1, (p - c).length))
        for k in range(3):                                                  # the lines a smile leaves
            for sx in (1, -1):
                q = p - H.at(sx * (60 + 6 * k), -12 + 6 * k)[0]; d -= 0.02 * (1 - smooth(0.01, 0.05, abs(q.z * 0.5 + abs(q.y) * 0.8 - 0.0))) * (1 - smooth(0.1, 0.25, q.length))
        return d
    m.disp('a', carve); m.voxel = {'a': 0.036}; m.share['a'] = 4350
    for c, r in mouthc:
        m.paint(c, r * 1.15, (DARK, 'a'), 1.0, hard=0.7)
    for sx in (1, -1):
        m.paint(H.at(sx * 27, 13)[0], (0.30, 0.3, 0.25), (FLD, 'a'), 0.85, hard=0.45); m.paint(H.at(sx * 40, -8)[0], 0.22, (CAPL, 'a'), 0.55, hard=0.1)
    m.skin(m.rope([H.at(52 * s, el_u(s) + 5, 0.04 + 0.02 * (1 - abs(s)))[0] for s in (-1.04, -0.75, -0.4, -0.12, 0, 0.12, 0.4, 0.75, 1.04)], [0.018, 0.062, 0.085, 0.10, 0.07, 0.10, 0.085, 0.062, 0.018], LIP, w='head', mat='skin', n=6, sub=1), lambda q: {'head': 1.0})
    m.rope([H.at(52 * s, el_l(s) - 5, 0.05 + 0.03 * (1 - abs(s)))[0] for s in (-1.02, -0.7, -0.35, 0, 0.35, 0.7, 1.02)], [0.015, 0.06, 0.085, 0.10, 0.085, 0.06, 0.015], LIP, w='jaw', mat='skin', n=6, sub=1)
    for i in range(11):                                                      # small, even, far too many
        s = -0.86 + 1.72 * i / 10; a0 = H.at(50 * s, el_u(s) + 2, -0.01)[0]; a1 = H.at(50 * s, el_u(s) - 10 + 5 * abs(s), 0.02)[0]
        M = basis(H.at(50 * s, el_u(s))[1], V((1, 0, 0))); m.box(a0.lerp(a1, 0.5), (0.085, (a1 - a0).length * 1.1, 0.05), PAPER, 'head', rot=M, bevel=0.015, mat='skin')
        if abs(s) < 0.75:
            a0 = H.at(50 * s + 4, el_l(s) - 2, 0.0)[0]; a1 = H.at(50 * s + 4, el_l(s) + 7, 0.02)[0]; m.box(a0.lerp(a1, 0.5), (0.08, 0.09, 0.05), PAPER, 'jaw', rot=M, bevel=0.015, mat='skin')
    for sx, nm in ((1, 'L'), (-1, 'R')):
        p, n = H.at(sx * 27, 14, -0.05); look = (n + V((0, -0.3, 0.25))).normalized()
        m.ball(p, 0.165, GLOW, 'eye' + nm, mat='glow', sub=2); m.ball(p + look * 0.135, 0.05, DARK, 'eye' + nm, mat='skin', sub=1)
        m.lathe([(0.20, -0.02), (0.195, 0.05), (0.15, 0.13), (0.08, 0.18), (0, 0.195)], CAPL, 'lid' + nm, base=p + n * 0.01, axis=(n * -0.30 + V((sx * 0.42, 0, 1))), n=12, thr=180, mat='skin')
        for k in range(4):                                                   # lashes
            b = H.at(sx * (22 + 8 * k), 14 - 1.5 * k, 0.10)[0]; m.cone(b, b + V((sx * (0.02 + 0.05 * k), -0.13, 0.01 - 0.02 * k)), 0.022, 0, DARK, 'lid' + nm, n=4, mat='skin')
        m.rope([H.at(sx * 10, 33, 0.02)[0], H.at(sx * 26, 41, 0.05)[0], H.at(sx * 46, 27, 0.03)[0]], [0.018, 0.035, 0.012], CAPD, w='head', mat='skin', n=5, sub=2)      # brows, tired and hopeful
        q, nn = H.at(sx * 24, 5, 0.17); GM = basis((nn + V((0, 0, 0.25))).normalized(), V((1, 0, 0)))                      # half-moon glasses low on the nose
        m.torus(q, 0.185, 0.022, BRASS, 'head', rot=GM, mat='gold', n=14, m=5, arc=1.0)
        m.rope([q + V((sx * 0.18, 0, 0)), H.at(sx * 62, 6, 0.10)[0], H.at(sx * 84, 4, 0.04)[0]], 0.018, BRASS, w='head', mat='gold', n=4, sub=1)
        m.rope([H.at(sx * 84, 4, 0.05)[0], H.at(sx * 88, -32, 0.13)[0], V((sx * 0.44, -0.30, 2.16)), V((sx * 0.30, -0.45, 1.98))], 0.016, BRASS, w=chain([(H.at(sx * 84, 4)[0], 'head'), (V((sx * 0.3, -0.45, 1.98)), 'chest')]), mat='gold', n=4, sub=2)      # on a chain
    m.rope([H.at(-14, 5, 0.18)[0], H.at(0, 9, 0.22)[0], H.at(14, 5, 0.18)[0]], 0.02, BRASS, w='head', mat='gold', n=4, sub=2)
    for i in range(16):                                                       # hair: hyphae let down from under the hat
        az = 66 + 228 * i / 15; p, n = H.at(az, 26, -0.02); L = 0.95 + 0.35 * math.sin(i * 2.3); sd = V((-n.y, n.x, 0)) * (0.12 if i % 2 else -0.12)
        m.rope([p, p + n * 0.20 + V((0, 0, -L * 0.3)), p + n * 0.24 + sd + V((0, 0, -L * 0.7)), p + n * 0.34 - sd + V((0, 0, -L))], [0.085, 0.08, 0.055, 0.01], mix(VEIL, FLP, 0.25 + 0.3 * (i % 2)), w=chain([(p, 'head'), (p + V((0, 0, -0.6)), 'chest'), (p + V((0, 0, -1.4)), 'chest')]), mat='mushroom_gill', n=5, sub=2)
    for i in range(13):                                                       # a fringe, combed for the interview
        az = -72 + 144 * i / 12; p, n = H.at(az, 74 - 8 * abs(i - 6) / 6, -0.03); q, nq = H.at(az * 0.9 + (6 if i % 2 else -6), 47 - 14 * abs(i - 6) / 6, 0.05); e, ne = H.at(az * 0.95, 33 - 16 * abs(i - 6) / 6 + (5 if i % 2 else 0), 0.09)
        m.rope([p, p.lerp(q, 0.5) + n * 0.07, q, e], [0.06, 0.10, 0.085, 0.012], mix(VEIL, FLP, 0.25 + 0.3 * (i % 2)), w='head', mat='mushroom_gill', n=5, sub=2)
    # bodice: three rows of bracket fungus, banded like turkey tail
    for row, (z, rr, k, w) in enumerate(((2.10, 0.50, 9, 0.30), (1.88, 0.47, 9, 0.29), (1.66, 0.46, 9, 0.30))):
        for i in range(k):
            a = math.tau * (i + 0.5 * (row % 2)) / k; d = V((math.sin(a), -math.cos(a), 0)); sd = V((math.cos(a), math.sin(a), 0)); c = V((0, 0.03, z)) + V((d.x * rr * 1.06, d.y * rr * 0.86, 0))
            m.sheet(lambda u, v, c=c, d=d, sd=sd, w=w: c + sd * ((u - 0.5) * 2 * w * math.sin(0.35 + v * 1.25)) + d * (0.02 + 0.22 * v * math.cos((u - 0.5) * 1.5)) - V((0, 0, 0.30 * v - 0.10 * v * v + 0.10 * (2 * u - 1) ** 2 * v)) + V((0, 0, 0.12)),
                    4, 3, 0.035, lambda u, v: (CAPD, CAPL, GILL, WART)[min(3, int(v * 3.999))], mat='mushroom_cap', bone='chest')
    # puffball sleeves and long gloved arms
    for sx, nm in ((1, 'L'), (-1, 'R')):
        W = chain([(SH[sx], 'arm' + nm), (EL[sx], 'fore' + nm), (WR[sx], 'hand' + nm), (WR[sx] + V((0, -0.5, 0.1)), 'hand' + nm)])
        c = SH[sx] + V((sx * 0.14, 0, 0.05))
        m.shade(m.ell(c, (0.36, 0.35, 0.33), WART, 'arm' + nm, fuse='s' + nm, mat='mushroom_cap', sub=3), lambda p, c=c: mix(WART, CAPL, 0.85 * smooth(0.02, -0.30, p.z - c.z)))
        m.disp('s' + nm, lambda p, n: 0.022 * math.sin(p.x * 31) * math.sin(p.z * 33) + 0.015 * nz(p, 9)); m.share['s' + nm] = 420
        g = [m.tube([SH[sx] + V((sx * 0.2, 0, 0)), SH[sx].lerp(EL[sx], 0.6) + V((0, 0, 0.04)), EL[sx], EL[sx].lerp(WR[sx], 0.5) + V((sx * 0.05, 0, -0.03)), WR[sx]], [0.17, 0.155, 0.17, 0.155, 0.12], FL, bones=['arm' + nm, 'arm' + nm, 'fore' + nm, 'fore' + nm], fuse='g', mat='skin')]
        m.shade(g, lambda p, sx=sx: mix(FL, CAP, smooth(1.0, 1.32, abs(p.x) + 0.5 * max(0, -p.y - 0.2))))
        h = WR[sx] + V((0, -0.14, 0.02)); m.shade(m.ell(h, (0.18, 0.21, 0.14), CAP, 'hand' + nm, fuse='g', mat='skin'), lambda p: CAP)
        for j in range(4):
            fx = -0.135 + 0.09 * j; b = h + V((fx, -0.14, 0.05))
            m.tube([b, b + V((fx * 0.3, -0.15, 0.03)), b + V((fx * 0.1, -0.20, -0.12)), b + V((0, -0.10, -0.17))], [0.062, 0.058, 0.050, 0.03], CAP, 'hand' + nm, fuse='g', mat='skin')
        m.tube([h + V((-sx * 0.10, 0, 0)), h + V((-sx * 0.18, -0.10, -0.07)), h + V((-sx * 0.10, -0.20, -0.13))], [0.066, 0.06, 0.04], CAP, 'hand' + nm, fuse='g', mat='skin')
        m.skin(m.torus(EL[sx].lerp(WR[sx], 0.16), 0.21, 0.07, VEIL, 'fore' + nm, rot=_align(WR[sx] - EL[sx]), mat='mushroom_gill', n=12, m=6), W)
    m.share['g'] = 1900; m.voxel['g'] = 0.022
    # DENIED: the stamp, as big as a customer
    h = WR[-1] + V((0, -0.26, -0.06)); ax = V((-0.06, -0.12, -1)).normalized(); SM = _align(ax * -1)
    m.lathe([(0, 0.60), (0.16, 0.57), (0.21, 0.45), (0.16, 0.30), (0.08, 0.20), (0.075, -0.16), (0.10, -0.30), (0.20, -0.36), (0.22, -0.44)], WOOD, 'handR', base=h, axis=ax * -1, n=12, thr=60, mat='paper')
    m.lathe([(0.075, -0.30), (0.235, -0.34), (0.235, -0.40), (0.10, -0.41)], BRASS, 'handR', base=h, axis=ax * -1, n=12, thr=50, mat='gold')
    SB = h + ax * 0.58
    SB = SB + ax * 0.06
    m.slab(SB, (1.22, 0.74, 0.40), WOOD, 'handR', rot=SM, bevel=0.05, sub=0.25, wear=C('#cf8a50'), mat='paper'); m.slab(SB + ax * 0.25, (1.14, 0.68, 0.14), C('#c01828'), 'handR', rot=SM, bevel=0.02, sub=0, mat='paper')
    m.text('DENIED', SB - SM @ V((0, 0.378, 0)), SM @ _rotm((90, 0, 0)), 0.26, PAPER, 'handR', mat='paper', font_w=2.2)
    # tickets: 002, still waiting to be called
    s0 = WR[1] + V((0.0, -0.32, -0.02)); TW = chain([(s0, 'handL'), (m.bones['tk1'][0], 'tk1'), (m.bones['tk2'][0], 'tk2'), (s0 + V((0, 0, -1.9)), 'tk2')])
    m.cyl(s0 + V((-0.17, 0.02, 0.06)), s0 + V((0.17, 0.02, 0.06)), 0.17, PAPER, 'handL', n=14, mat='paper'); m.cyl(s0 + V((-0.18, 0.02, 0.06)), s0 + V((0.18, 0.02, 0.06)), 0.06, CAPD, 'handL', n=8, mat='paper')
    tz = lambda v: (0.0, -0.17 - 0.05 * math.sin(v * 9) + 0.14 * smooth(0.8, 1, v), 0.06 - 1.72 * v)
    m.skin(m.sheet(lambda u, v: s0 + V(((u - 0.5) * (0.30 if round(v * 20) % 5 else 0.25), 0, 0)) + V(tz(v)), 2, 20, 0.018, lambda u, v: PAPER if int(v * 4) % 2 else mix(PAPER, CAPL, 0.35), mat='paper', bone='tk1'), TW)
    for k in range(4):
        m.skin(m.text('002', s0 + V(tz(0.125 + 0.25 * k)) + V((0, -0.024, 0)), _rotm((90, 0, 0)), 0.17, INK, 'tk1', mat='paper', font_w=1.6), TW)

    # ---- the gown
    SKW = lambda p: quad(p, 'sk', 0.55, 1.35, 'body')
    def over(u, v):                                                           # an overskirt of cap flesh, open at the front
        a = rad(26 + 308 * u); f = 0.5 + 0.5 * math.cos(u * math.tau * 7); r = 0.40 + 0.86 * math.sin(v * 1.40) + 0.05 * math.sin(u * math.tau * 14) * v; z = 1.86 - (0.62 + 0.26 * f) * v ** 1.2
        return V((r * math.sin(a), 0.05 - r * math.cos(a), z))
    m.skin(m.sheet(over, 42, 7, 0.06, lambda u, v: mix(WART, WART, 1) if v > 0.93 else mix(CAPL, CAPD, 0.15 + 0.6 * v + 0.2 * math.sin(u * math.tau * 14)), mat='mushroom_cap', bone='body'), SKW)
    def veil(a, v):                                                           # the lace: a stinkhorn's net, lit from inside
        r = 0.72 + 1.06 * math.sin(min(1.0, v * 1.02) * 1.45) ** 1.1 + 0.05 * math.sin(a * 6) * v; z = 1.52 - 1.40 * v ** 1.12
        return V((r * math.sin(a), 0.05 - r * math.cos(a), z))
    K = 15
    for k in range(K):
        for sg in (1, -1):
            pts = [veil(math.tau * k / K + sg * math.tau * 2.5 / K * v, v) for v in (0, 0.2, 0.4, 0.6, 0.8, 1.0)]
            m.shade(m.rope(pts, [0.028, 0.036, 0.042, 0.05, 0.056, 0.06], VEIL, w=SKW, mat='mushroom_gill', n=5, sub=1), lambda p: mix(VEIL, VEILD, 0.75 * smooth(1.2, 0.2, p.z)))
    hem = [veil(math.tau * i / 60, 1.0 + 0.03 * math.sin(i * math.tau / 4)) for i in range(61)]
    m.shade(m.rope(hem, 0.07, VEIL, w=SKW, mat='mushroom_gill', n=5, sub=1), lambda p: mix(VEIL, VEILD, 0.55))
    for k in range(13):                                                       # spore sacs: the light under the lace
        a = math.tau * k / 13; lvl = k % 3; r = 0.74 + 0.10 * (k % 2); z = (0.62, 0.95, 1.22)[lvl]
        c = V((r * math.sin(a) * (1.12, 1.0, 0.82)[lvl], 0.05 - r * math.cos(a) * (1.12, 1.0, 0.82)[lvl], z)); m.lathe([(0, -0.30), (0.15, -0.21), (0.21, -0.05), (0.15, 0.12), (0.04, 0.24)], GLOW, 'lantern', base=c, n=8, thr=180, mat='glow')
        m.rope([c + V((0, 0, 0.17)), c * 0.9 + V((0, 0, 0.42)), V((c.x * 0.5, c.y * 0.5, c.z + 0.40))], [0.035, 0.025, 0.03], FLP, w='body', mat='skin', n=4, sub=1)
    # BACK IN 5 MINUTES
    sc = V((0, -1.36, 1.10)); SMx = _rotm((62, 0, 0))
    m.slab(sc, (1.24, 0.74, 0.07), PAPER, 'sign', rot=SMx, bevel=0.03, sub=0.22, wear=CARD, mat='paper', warp=0.02, amt=0.9)
    m.text('BACK IN', sc + SMx @ V((0, 0.17, 0.055)), SMx, 0.19, INK, 'sign', mat='paper', font_w=2); m.text('5 MINUTES', sc + SMx @ V((0, -0.11, 0.055)), SMx, 0.175, C('#c01828'), 'sign', mat='paper', font_w=2)
    for sx in (1, -1):
        m.rope([sc + SMx @ V((sx * 0.5, 0.34, 0.03)), V((sx * 0.42, -0.98, 1.68)), V((sx * 0.26, -0.46, 1.98))], 0.022, WOOD, w=chain([(sc + SMx @ V((sx * 0.5, 0.34, 0)), 'sign'), (V((sx * 0.26, -0.46, 1.98)), 'chest')]), mat='paper', n=4, sub=2)
    for x, y, h, s in ((0.55, -0.30, 0.20, 0.085), (0.43, -0.34, 0.13, 0.06), (-0.56, 0.33, 0.16, 0.07)):
        shroomlet(m, sc + SMx @ V((x, y, 0.03)), V((x * 0.4, -0.5, 1)), h, s, CAPL, WART, 'sign')

    # ---- the children, waiting with her
    for i, (az, r, s) in enumerate(KIDS):
        b = m.bones['kid%d' % i][0]; d = V((math.sin(rad(az)), -math.cos(rad(az)), 0)); nm = 'kid%d' % i; sd = V((-d.y, d.x, 0)); h = s
        m.lathe([(0.0, 0.0), (0.30 * s, 0.0), (0.34 * s, 0.12 * s), (0.27 * s, 0.45 * s), (0.21 * s, 0.72 * s), (0, 0.74 * s)], FL, nm, base=b, n=9, thr=180, mat='skin')
        cb = b + V((0, 0, 0.60 * s)); cx = (V((0, 0, 1)) - d * 0.22 + sd * (0.12 if i % 2 else -0.12)).normalized()
        m.shade(m.lathe([(0.12 * s, 0.03 * s), (0.60 * s, -0.04 * s), (0.66 * s, 0.05 * s), (0.56 * s, 0.26 * s), (0.34 * s, 0.44 * s), (0, 0.52 * s)], CAP, nm, base=cb, axis=cx, n=11, thr=180, mat='mushroom_cap'), lambda p, cb=cb, s=s, cx=cx: mix(WART, mix(CAPL, CAP, 0.6), smooth(-0.02, 0.10 * s, (p - cb).dot(cx))))
        for q in range(4):
            a = q * 1.7 + i; t = cb + _align(cx) @ V((0.36 * s * math.cos(a), 0.36 * s * math.sin(a), 0.43 * s)); m.ball(t, (0.09 * s, 0.09 * s, 0.05 * s), WART, nm, mat='mushroom_cap', rot=_align(cx), sub=1)
        for sx in (1, -1):
            e = b + d * 0.27 * s + sd * sx * 0.12 * s + V((0, 0, 0.42 * s)); m.ball(e, 0.062 * s, GLOW, nm, mat='glow', sub=1)
    # ---- spores: three rings that drift, and burst when she stamps
    for k, nm in enumerate(('spA', 'spB', 'spC')):
        for i in range(9):
            a = math.tau * (i + k / 3) / 9 + k; r = 1.55 + 0.55 * math.sin(i * 2.1 + k); z = 0.5 + 0.38 * ((i * 5 + k * 2) % 9); m.ball((r * math.sin(a), 0.1 - r * math.cos(a), z), 0.036 + 0.016 * (i % 3), GLOW, nm, mat='glow', sub=1)

    # ---- animation
    def brim(amp, f=1, up=0.0, ph=0.0):
        return lambda t: {'br' + nm: P(rot=lift(az, up + amp * sn(t * f, ph + 0.12 * i))) for i, (nm, az) in enumerate(BR)}
    def gown(amp, f=1, out=0.0):
        return lambda t: {'sk' + nm: P(rot=lift(az, out + amp * sn(t * f, 0.2 + 0.25 * i), amp * 0.7 * sn(t * f, 0.25 * i))) for i, (nm, az) in enumerate(BR)}
    def kids(t, hop=0.06, f=2):
        return {'kid%d' % i: P(loc=(0, 0, hop * abs(sn(t * f / 2, i * 0.21))), rot=(5 * sn(t * f, i * 0.3), 8 * sn(t, i * 0.37), 10 * sn(t, i * 0.23))) for i in range(5)}
    def spores(t, s=1.0, rise=0.0, spin=1.0):
        return {'spA': P(loc=(0, 0, 0.18 * sn(t) + rise), rot=(0, 0, 40 * spin * t), s=s), 'spB': P(loc=(0, 0, 0.18 * sn(t, 0.33) + rise * 0.7), rot=(0, 0, -40 * spin * t), s=s), 'spC': P(loc=(0, 0, 0.18 * sn(t, 0.66) + rise * 1.3), rot=(0, 0, 40 * spin * t), s=s)}

    def idle(t):
        br = sn(t); bl = bump(t, 0.60, 0.635, 0.68)                             # she looks down at the door, looks up, keeps smiling
        look = seg(t, 0.28, 0.36) * (1 - seg(t, 0.52, 0.62))
        p = {'body': P(rot=(1.2 * sn(t, 0.1), 1.6 * sn(t, 0.25), 2.5 * sn(t, 0.3))), 'chest': P(loc=(0, 0, 0.02 * br), rot=(2 * sn(t, 0.05), -1.6 * sn(t, 0.2), 0), s=(1 + 0.012 * br, 1 + 0.018 * br, 1)),
             'head': P(rot=(4 * sn(t, 0.1) + 6 * look, 5 * sn(t, 0.15) + 9 * look, 12 * look)), 'cap': P(rot=(1.5 * sn(t, -0.05), 2.5 * sn(t, 0.05) - 3 * look, 0)), 'jaw': P(rot=(3 + 2.5 * sn(t, 0.2), 0, 0)),
             'lidL': P(rot=(26 * bl + 4 * look, 0, 0)), 'lidR': P(rot=(26 * bl + 4 * look, 0, 0)), 'armL': P(rot=(3 * sn(t, 0.2), -2 * br, 0)), 'foreL': P(rot=(4 * sn(t, 0.3) - 5 * look, 0, 5 * sn(t, 0.1))), 'handL': P(rot=(6 * sn(t, 0.4), 0, 0)),
             'armR': P(rot=(2.5 * sn(t, 0.5), 2 * br, 0)), 'foreR': P(rot=(3 * sn(t, 0.6), 0, 0)), 'handR': P(rot=(4 * sn(t, 0.7), 3 * sn(t, 0.4), 0)), 'tk1': P(rot=(6 * sn(t, 0.2), 5 * sn(t, 0.45), 0)), 'tk2': P(rot=(9 * sn(t, 0.05), 6 * sn(t, 0.3), 0)),
             'lantern': P(s=1 + 0.09 * sn(t * 2)), 'sign': P(rot=(2.5 * sn(t, 0.3), 3 * sn(t, 0.1), 0))}
        return merge(p, brim(2.2)(t), gown(2.2)(t), kids(t, 0.05), spores(t))

    def move(t):                                                              # she glides; the gown does the walking
        s1 = sn(t * 2)
        p = {'body': P(loc=(0, 0, 0.04 + 0.04 * s1), rot=(7 + 1.5 * s1, 3 * sn(t), 4 * sn(t, 0.1))), 'chest': P(rot=(-3 + 2 * sn(t * 2, 0.2), -4 * sn(t, 0.1), 0)), 'head': P(rot=(-3 + 2 * sn(t * 2, 0.3), 3 * sn(t, 0.2), 0)), 'cap': P(rot=(-3 * sn(t * 2, 0.1), 3 * sn(t, 0.0), 0)), 'jaw': P(rot=(5, 0, 0)),
             'armL': P(rot=(14 * sn(t, 0.1), -4, 0)), 'foreL': P(rot=(8 * sn(t, 0.0), 0, 0)), 'handL': P(rot=(10 * sn(t, 0.9), 0, 0)), 'armR': P(rot=(-10 * sn(t, 0.1), 4, 0)), 'foreR': P(rot=(-6 * sn(t), 0, 0)), 'handR': P(rot=(6 * sn(t, 0.2), 0, 0)),
             'tk1': P(rot=(16 + 8 * sn(t * 2, 0.4), 6 * sn(t), 0)), 'tk2': P(rot=(14 * sn(t * 2, 0.2), 0, 0)), 'lantern': P(loc=(0, 0.04 * s1, 0), rot=(5 * sn(t * 2, 0.3), 6 * sn(t, 0.2), 0), s=1 + 0.06 * s1), 'sign': P(rot=(-7 + 6 * sn(t * 2, 0.3), 5 * sn(t), 0))}
        kd = {'kid%d' % i: P(loc=(0, 0, 0.22 * abs(sn(t * 1.5 if False else t, i * 0.2)) if i % 2 else 0.22 * abs(sn(t, 0.25 + i * 0.13))), rot=(-10, 8 * sn(t * 2, i * 0.3), 0)) for i in range(5)}
        return merge(p, brim(4, 2, 2)(t), gown(7, 2, 3)(t), kd, spores(t))

    def attack(t):                                                            # arm up, hat flares, and DENIED
        w = seg(t, 0.0, 0.25) * (1 - seg(t, 0.31, 0.43)); k = seg(t, 0.31, 0.43) * (1 - seg(t, 0.62, 1.0)); j = bump(t, 0.40, 0.46, 0.66); f = seg(t, 0.04, 0.28) * (1 - seg(t, 0.6, 0.95))
        p = {'body': P(loc=(0.10 * w, 0.16 * w - 0.34 * k, 0.05 * w - 0.03 * j), rot=(-9 * w + 8 * k, 7 * w - 5 * k, -24 * w + 24 * k), s=(1, 1, 1 + 0.04 * w - 0.05 * j)), 'chest': P(rot=(-10 * w + 12 * k, 4 * w - 4 * k, -10 * w + 10 * k)),
             'head': P(rot=(8 * w - 9 * k, -4 * w, 10 * w - 8 * k)), 'jaw': P(rot=(10 * w + 24 * k, 0, 0)), 'cap': P(loc=(0, 0, 0.05 * w - 0.06 * j), rot=(-5 * w - 15 * k + 6 * j, 0, 0), s=1 + 0.05 * f), 'lidL': P(rot=(-22 * f, 0, 0)), 'lidR': P(rot=(-22 * f, 0, 0)), 'eyeL': P(s=1 + 0.30 * f), 'eyeR': P(s=1 + 0.30 * f),
             'armR': P(rot=(-118 * w - 16 * k, -30 * w + 6 * k, 16 * w)), 'foreR': P(rot=(-44 * w + 34 * k, 0, 0)), 'handR': P(rot=(-26 * w - 34 * k, 0, 0)), 'armL': P(rot=(20 * w - 30 * k, -20 * w - 16 * k, 0)), 'foreL': P(rot=(14 * w - 26 * k, 0, 0)), 'handL': P(rot=(10 * w - 20 * k, 0, 0)),
             'tk1': P(rot=(-34 * w + 46 * k, 0, 0)), 'tk2': P(rot=(-30 * w + 44 * j, 0, 0)), 'lantern': P(s=1 + 0.42 * f), 'sign': P(rot=(-16 * w - 30 * j, 6 * j, 0))}
        return merge(p, {'br' + nm: P(rot=lift(az, 13 * w - 20 * j)) for nm, az in BR}, {'sk' + nm: P(rot=lift(az, -5 * w + 16 * j)) for nm, az in BR}, {'kid%d' % i: P(loc=(0, 0, 0.30 * bump(t, 0.42 + 0.015 * i, 0.55 + 0.015 * i, 0.72 + 0.015 * i)), rot=(12 * w, 0, 0)) for i in range(5)},
                     spores(0, 1 + 0.55 * j, 0.3 * j, 0))

    def hit(t):
        k = bump(t, 0.0, 0.22, 1.0); r = sn(t * 3) * (1 - t)
        p = {'body': P(loc=(0, 0.16 * k, 0), rot=(-8 * k, 3 * r, 7 * k), s=(1 + 0.04 * k, 1 + 0.04 * k, 1 - 0.05 * k)), 'chest': P(rot=(-12 * k, 0, 0)), 'head': P(rot=(-10 * k, 9 * k, 0)), 'cap': P(loc=(0, 0.03 * k, 0.06 * k), rot=(9 * k, -8 * k, 0)), 'jaw': P(rot=(18 * k, 0, 0)), 'lidL': P(rot=(26 * k, 0, 0)), 'lidR': P(rot=(26 * k, 0, 0)),
             'armL': P(rot=(-20 * k, -16 * k, 0)), 'armR': P(rot=(-16 * k, 14 * k, 0)), 'tk1': P(rot=(26 * k, 0, 0)), 'tk2': P(rot=(20 * k, 0, 0)), 'lantern': P(s=1 - 0.2 * k), 'sign': P(rot=(-20 * k, 6 * r, 0))}
        return merge(p, brim(0, 1, 15 * r)(t), gown(0, 1, 9 * k)(t), spores(0, 1, 0.12 * k, 0), {'kid%d' % i: P(loc=(0, 0, 0.12 * k), s=(1 + 0.1 * k, 1 + 0.1 * k, 1 - 0.15 * k)) for i in range(5)})

    def cast(t):
        """Drain and Spore Cloud: arms open like a counter flap, every gill alight, the spores climbing."""
        sh = sn(t * 4); q = sn(t)
        p = {'body': P(loc=(0, 0, 0.06 + 0.03 * q), rot=(-5 + 1.5 * q, 0, 3 * q)), 'chest': P(rot=(-10 + 2 * q, 0, 0)), 'head': P(rot=(-6 + 3 * sn(t * 2), 4 * q, 0)), 'cap': P(loc=(0, 0, 0.05), s=1.05 + 0.015 * sh), 'jaw': P(rot=(18 + 5 * sh, 0, 0)), 'lidL': P(rot=(-20, 0, 0)), 'lidR': P(rot=(-20, 0, 0)), 'eyeL': P(s=1.25 + 0.06 * sh), 'eyeR': P(s=1.25 + 0.06 * sh),
             'armL': P(rot=(-34 + 5 * q, -26, 0)), 'foreL': P(rot=(-20 + 5 * q, 0, 0)), 'armR': P(rot=(-34 - 5 * q, 26, 0)), 'foreR': P(rot=(-20 - 5 * q, 0, 0)), 'handR': P(rot=(20, 0, 0)), 'lantern': P(s=1.36 + 0.10 * sh), 'tk1': P(rot=(20 + 12 * sn(t * 2), 0, 0)), 'tk2': P(rot=(16 * sn(t * 2, 0.8), 0, 0)), 'sign': P(rot=(-12 + 4 * sn(t * 2), 0, 0))}
        return merge(p, brim(4, 2, 9)(t), gown(4, 2, 7)(t), kids(t, 0.16, 2), spores(t, 1.8, 0.45, 1.0))

    def rage(t):
        sh = sn(t * 5)
        return merge(idle(t), {'chest': P(rot=(4, 1.2 * sh, 0)), 'jaw': P(rot=(14 + 5 * sh, 0, 0)), 'lidL': P(rot=(-24, 0, 0)), 'lidR': P(rot=(-14, 0, 0)), 'eyeL': P(s=1.3), 'eyeR': P(s=1.15), 'lantern': P(s=1.25 + 0.07 * sh), 'cap': P(rot=(0, 1.0 * sh, 0))}, brim(3, 5, 6)(t), spores(0, 1.5, 0.15, 0))

    # death: the smile holds, the light goes, the last breath leaves as spores; she sinks into the gown and the hat comes down over
    # her like a lid. One child pushes up under the brim to look.
    def death(t):
        gasp = bump(t, 0.0, 0.10, 0.26); a = 0.35 * seg(t, 0.18, 0.40) + 0.65 * seg(t, 0.38, 0.62); j = bump(t, 0.58, 0.64, 0.76); out = seg(t, 0.12, 0.5); fl = bump(t, 0.0, 0.12, 0.28); up = seg(t, 0.10, 0.9); d2 = seg(t, 0.55, 0.8)
        peek = seg(t, 0.80, 0.92)
        p = {'body': P(loc=(0, 0.02 * a, -0.46 * a + 0.10 * gasp), rot=(-5 * gasp + 4 * a, 6 * a, 5 * a), s=(1 + 0.12 * a + 0.05 * j, 1 + 0.12 * a + 0.05 * j, 1 + 0.03 * gasp - 0.56 * a - 0.03 * j)),
             'chest': P(loc=(0, 0, -0.30 * a), rot=(-12 * gasp + 12 * a, 0, 0)), 'head': P(loc=(0, 0.02 * a, -0.30 * a), rot=(-12 * gasp + 16 * a, 5 * a, 0)), 'cap': P(loc=(0, -0.22 * a, -0.52 * a + 0.06 * j), rot=(-8 * gasp + 24 * a, -7 * a + 4 * j, 0), s=1 + 0.05 * gasp),
             'jaw': P(rot=(20 * gasp + 4 * a, 0, 0)), 'lidL': P(rot=(-20 * gasp + 30 * a, 0, 0)), 'lidR': P(rot=(-20 * gasp + 30 * a, 0, 0)), 'eyeL': P(s=max(0.03, 1 + 0.3 * fl - 0.97 * seg(t, 0.35, 0.6))), 'eyeR': P(s=max(0.03, 1 + 0.3 * fl - 0.97 * seg(t, 0.4, 0.65))),
             'lantern': P(s=max(0.02, 1 + 0.55 * fl - 0.98 * out)), 'sign': P(loc=(0.15 * d2, -1.02 * d2, -0.35 * d2 + 0.25 * bump(t, 0.55, 0.68, 0.80)), rot=(-22 * gasp - 24 * d2, -10 * d2, 0)),
             'armR': P(rot=(-60 * gasp * (1 - a) + 16 * a, -4 * a, -10 * a)), 'foreR': P(rot=(-20 * gasp + 24 * a, 0, 0)), 'handR': P(rot=(-20 * a, 0, 20 * a)), 'armL': P(rot=(-60 * gasp * (1 - a) + 20 * a, 6 * a, 10 * a)), 'foreL': P(rot=(-20 * gasp + 26 * a, 0, 0)), 'handL': P(rot=(20 * a, 0, 0)),
             'tk1': P(rot=(-30 * a, 0, 0)), 'tk2': P(rot=(-40 * a, 0, 0)),
             'spA': P(loc=(0, 0, 1.5 * up), rot=(0, 0, 70 * up), s=max(0.01, (1 + 1.8 * fl) * (1 - seg(t, 0.55, 1.0)))), 'spB': P(loc=(0, 0, 2.1 * up), rot=(0, 0, -60 * up), s=max(0.01, (1 + 1.8 * fl) * (1 - seg(t, 0.5, 0.9)))), 'spC': P(loc=(0, 0, 1.0 * up), rot=(0, 0, 40 * up), s=max(0.01, (1 + 1.8 * fl) * (1 - seg(t, 0.6, 1.0))))}
        kd = {'kid%d' % i: P(loc=(0.35 * math.sin(rad(az)) * a, -0.35 * math.cos(rad(az)) * a, 0.22 * bump(t, 0.40 + 0.03 * i, 0.48 + 0.03 * i, 0.58 + 0.03 * i)), rot=(0, 0, 0), s=(1 + 0.10 * j, 1 + 0.10 * j, 1 - 0.16 * j)) for i, (az, r, s) in enumerate(KIDS)}
        kd['kid0'] = plus(kd['kid0'], P(loc=(0, 0, 0.10 * bump(t, 0.84, 0.90, 0.97)), rot=(0, 0, 150 * peek)))
        return merge(p, {'br' + nm: P(rot=lift(az, 14 * gasp - (62 if nm == 'F' else 8) * a - 10 * j)) for nm, az in BR}, {'sk' + nm: P(rot=lift(az, 8 * gasp + 14 * a + 5 * j)) for nm, az in BR}, kd)

    m.clip('idle', 3.6, idle, True); m.clip('move', 1.5, move, True); m.clip('attack', 0.62, attack, False); m.clip('hit', 0.36, hit, False)
    m.clip('death', 2.0, death, False); m.clip('cast', 1.6, cast, True); m.clip('rage', 1.2, rage, True)


def shroomlet(m, p, ax, h, r, cap_col, rim, bone):
    """A small mushroom growing out of something."""
    p = V(p); ax = V(ax).normalized(); bend = V((ax.y, -ax.x, 0)) * h * 0.2
    t = p + ax * h
    m.rope([p - ax * 0.05, p.lerp(t, 0.5) + bend, t], [r * 0.34, r * 0.26, r * 0.24], rim, w=bone, mat='mushroom_cap', n=5, sub=1)
    pc = m.lathe([(r * 0.2, 0.0), (r * 0.98, -r * 0.16), (r, 0.02), (r * 0.72, r * 0.52), (0, r * 0.82)], cap_col, bone, base=t, axis=ax, n=9, thr=180, mat='mushroom_cap')
    return m.shade(pc, lambda q: mix(rim, cap_col, smooth(-r * 0.05, r * 0.25, (q - t).dot(ax))))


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
