"""Dungeon bosses, set A (see monsters.py): the Rotting Root King (Root Cellar), Mother Mycel (Fungal Deeps)
and Old Freezerburn (Freezer Aisle). Built at real size. The game camera sits at (+X, -Y, up) and looks 44
degrees down, so faces lean back to look up at it and the props go on the front and the model's left (+X)."""
import math, random
from monlib import *
from monlib import _rotm, _align
from monlib_c import boss, chain, smooth, nz, world_of, follow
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
@boss('boss_freezerburn', tris=27500, size=4.8)
def boss_freezerburn(m):
    """The roast at the bottom of the chest freezer, held for later until it woke up. Freezer burn on the flesh, butcher's twine still on,
    nightcap frozen stiff. He wears the freezer, swings the lid, and what he keeps for later sticks out of the ice on his fist."""
    MEAT = C('#8e2f34'); MEATL = C('#c4564c'); MEATD = C('#4e1a26'); FAT = C('#f0cfae'); BURN = C('#b99a86'); SNOW = C('#f4f7f4'); SNOWD = C('#9fc0d4'); ICE = C('#bfe6f2'); ICED = C('#5fa6c8')
    ENAM = C('#f2e2ba'); STRIPE = C('#d63c28'); CHROME = C('#aab4b8'); GASK = C('#2c2a30'); TWINE = C('#f0dca8'); CAPR = C('#d8322e'); CAPW = C('#f6ecd8'); INK = C('#7a1c1c'); DARK = C('#1c0c14'); GLOW = C('#6fe4ff')
    STEEL = C('#c8d0d6'); GOLDC = C('#f0b63a'); TAG = C('#f4e4b4')
    m.dirt = C('#c4d8e4'); m.dirt_h = 0.35; m.hue = 0.06; m.edge = 0.35; m.ao = 0.44; m.cool = (0.72, 0.76, 0.92)
    UP = V((0, 0.06, 0.32)); TB = V((0, -0.08, 0.50))                                                 # the freezer's floor
    CH = Blob(V((0, 0.12, 2.62)) + UP, (1.34, 0.94, 0.96), (10, 0, 0)); HC = V((0, -0.92, 2.94)) + UP; HD = Blob(HC, (0.66, 0.60, 0.60), (-24, 0, 0))
    # ---- skeleton
    m.bone('body', (0, 0.10, 1.0)); m.bone('chest', (0, 0.10, 1.75), 'body'); m.bone('head', V((0, -0.62, 2.80)) + UP, 'chest'); m.bone('jaw', HD.at(0, -20, -0.25)[0], 'head')
    m.bone('eyeL', HD.at(26, 13)[0], 'head'); m.bone('eyeR', HD.at(-26, 13)[0], 'head'); m.bone('brow', HD.at(0, 36)[0], 'head')
    m.bone('beard1', HD.at(0, -32)[0], 'head'); m.bone('beard2', HC + V((0, -0.44, -0.85)), 'beard1')
    NC = [HC + V((0, 0.10, 0.42)), HC + V((0.10, 0.36, 1.02)), HC + V((0.46, 0.34, 1.52)), HC + V((1.02, 0.10, 1.50)), HC + V((1.30, -0.16, 1.06))]
    m.bone('cap1', NC[0], 'head'); m.bone('cap2', NC[1], 'cap1'); m.bone('cap3', NC[2], 'cap2'); m.bone('pom', NC[3], 'cap3')
    SH = {1: V((1.22, 0.05, 2.92)) + UP, -1: V((-1.22, 0.05, 2.92)) + UP}; EL = {1: V((2.06, -0.06, 2.34)), -1: V((-2.12, 0.04, 2.42))}; WR = {1: V((2.06, -0.98, 1.66)), -1: V((-2.20, -0.74, 1.66))}
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, SH[sx], 'chest'); m.bone('fore' + nm, EL[sx], 'arm' + nm); m.bone('hand' + nm, WR[sx], 'fore' + nm)
        m.bone('leg' + nm, (sx * 0.66, 0.10, 0.92), 'body'); m.bone('foot' + nm, (sx * 0.70, 0.02, 0.24), 'leg' + nm)
    m.bone('lid', WR[-1] + V((0, -0.22, 0))); m.bone('teddy', TB + V((0.90, -0.42, 1.34)), 'body')
    m.bone('cord1', (-0.6, 0.98, 0.85), 'body'); m.bone('cord2', (-0.75, 1.65, 0.12), 'cord1'); m.bone('cord3', (-0.35, 2.35, 0.10), 'cord2')
    m.bone('crk', WR[1] + V((0, -0.35, -0.05)), 'handL'); m.bone('spk', (-1.0, -2.45, 0)); m.bone('mist1', HD.at(0, -16, 0.2)[0]); m.bone('mist2', HD.at(0, -16, 0.2)[0])

    # ---- the freezer (tools/art/sculta/bosses/freezer.sculta)
    m.part('freezer', {'enamel': (ENAM, 'paint_worn'), 'trim': (CHROME, 'paint_worn'), 'stripe': (STRIPE, 'paint_worn'), 'dark': (GASK, 'paint_worn')}, 'body', at=TB, thr=32, sub=0.45)
    fr = _rotm((90, 0, 0)); fy = TB.y - 0.80
    m.text('Coldwell', (0.0, fy - 0.035, TB.z + 0.945), fr, 0.16, CAPW, 'body', mat='cloth', font_w=2.4)
    pl = V((-0.72, fy - 0.05, TB.z + 0.40)); m.text('No. 1', pl, fr, 0.12, INK, 'body', mat='paint_worn', font_w=1.6)
    p = V((0.98, fy - 0.012, TB.z + 0.70)); q = V((-0.98, fy - 0.012, TB.z + 0.64))                       # magnets and a child's drawing, still on the door
    m.box(q, (0.46, 0.02, 0.34), CAPW, 'body', rot=fr @ _rotm((0, 0, 7)) @ _rotm((90, 0, 0)), mat='cloth')
    for (x, z, r, c) in ((-0.06, 0.02, 0.07, CAPR), (0.09, -0.05, 0.045, C('#3a8a4a'))):
        m.cyl(q + V((x, -0.008, z)), q + V((x, -0.022, z)), r, c, 'body', n=8, mat='cloth')
    m.ball(q + V((0.02, -0.02, 0.16)), (0.05, 0.03, 0.05), GOLDC, 'body', mat='cloth', sub=1); m.ball(p, (0.06, 0.035, 0.06), CAPR, 'body', mat='cloth', sub=1)
    # inside: light, frost, and the things nobody came back for
    for (y, l) in ((-0.62, 2.0), (0.62, 2.0)):
        m.box(TB + V((0, y, 1.235)), (l, 0.05, 0.10), GLOW, 'body', bevel=0.02, mat='glow')
    for sx in (1, -1):
        m.box(TB + V((sx * 1.17, 0, 1.235)), (0.05, 0.9, 0.10), GLOW, 'body', bevel=0.02, mat='glow')
    rnd = random.Random(5)
    snow = []
    for i in range(16):
        a = math.tau * i / 16; x = 1.05 * math.copysign(abs(math.cos(a)) ** 0.5, math.cos(a)); y = 0.52 * math.copysign(abs(math.sin(a)) ** 0.5, math.sin(a))
        snow.append(m.ell(TB + V((x, y, 1.20 + 0.05 * rnd.random())), (0.30, 0.24, 0.13 + 0.05 * rnd.random()), SNOW, 'body', fuse='sn', mat='snow'))
    for (x, y, w, h) in ((-0.8, -0.80, 0.34, 0.12), (0.25, -0.82, 0.46, 0.13), (1.0, -0.78, 0.24, 0.10), (-1.30, 0.1, 0.18, 0.12), (1.30, 0.25, 0.18, 0.11), (0.3, 0.82, 0.5, 0.13)):       # drifts over the rim
        snow.append(m.ell(TB + V((x, y, 1.40)), (w, 0.17, h), SNOW, 'body', fuse='sn', mat='snow')); snow.append(m.ell(TB + V((x, y * 1.05, 1.26)), (w * 0.7, 0.12, h * 1.5), SNOW, 'body', fuse='sn', mat='snow'))
    for i in range(15):                                                        # icicles off the rim
        x = -1.25 + 2.5 * i / 14 + rnd.uniform(-0.05, 0.05); L = 0.16 + 0.34 * abs(math.sin(i * 1.7)) * (0.4 if abs(x) < 0.45 or -1.2 < x < -0.55 else 1)
        a = V((x, fy - 0.075, TB.z + 1.30)); m.cone(a, a + V((0, -0.01, -L)), 0.05, 0.0, ICE, 'body', n=5, mat='ice')
    def pack(c, size, rot, col, band, txt=None, bone='body'):
        M = _rotm(rot); m.slab(c, size, col, bone, rot=M, bevel=0.03, sub=0.25, mat='cloth', wear=SNOW, amt=0.9); m.slab(V(c) - M @ V((0, 0, size[2] * 0.18)), (size[0] * 1.02, size[1] * 1.04, size[2] * 0.24), band, bone, rot=M, bevel=0, sub=0, mat='cloth')
        if txt:
            m.text(txt, V(c) + M @ V((0, -size[1] * 0.5 - 0.012, size[2] * 0.20)), M @ _rotm((90, 0, 0)), size[2] * 0.24, band, bone, mat='cloth', font_w=2.4)
    pack(TB + V((-0.92, -0.44, 1.48)), (0.46, 0.17, 0.60), (-12, -14, 8), C('#3f9a4c'), C('#f0e24a'), 'PEAS'); pack(TB + V((-0.52, -0.50, 1.36)), (0.36, 0.14, 0.44), (-16, 12, -6), C('#e8862e'), CAPW)
    f0 = TB + V((-1.12, 0.24, 1.35)); m.shade(m.tube([f0, f0 + V((-0.12, 0, 0.35)), f0 + V((-0.16, 0, 0.62))], [0.15, 0.11, 0.04], SNOWD, 'body', fuse=None, mat='ice', n=7, sub=2), lambda p: mix(ICED, SNOW, 0.4))
    m.fin([f0 + V((-0.15, 0, 0.56)), f0 + V((-0.42, 0, 0.92)), f0 + V((-0.18, 0, 0.80)), f0 + V((0.08, 0, 0.96))], 0.05, ICED, 'body', mat='ice')      # the fish that got away, slowly
    tc = m.bones['teddy'][0]; TED = C('#b8763e')                               # his bear
    tb = [m.ell(tc + V((0, 0, 0.02)), (0.20, 0.17, 0.22), TED, 'teddy', fuse='td', mat='cloth'), m.ell(tc + V((0, -0.03, 0.30)), (0.21, 0.19, 0.19), TED, 'teddy', fuse='td', mat='cloth'), m.ell(tc + V((0, -0.19, 0.26)), (0.10, 0.09, 0.08), TWINE, 'teddy', fuse='td', mat='cloth')]
    for sx in (1, -1):
        tb.append(m.ell(tc + V((sx * 0.16, 0, 0.46)), (0.08, 0.05, 0.08), TED, 'teddy', fuse='td', mat='cloth')); tb.append(m.cap(tc + V((sx * 0.15, -0.05, 0.10)), tc + V((sx * 0.32, -0.22, 0.02)), 0.075, 0.07, TED, 'teddy', fuse='td', mat='cloth'))
        m.ball(tc + V((sx * 0.08, -0.205, 0.345)), 0.026, DARK, 'teddy', mat='cloth', sub=1)
    m.share['td'] = 520; m.ball(tc + V((0, -0.275, 0.285)), (0.035, 0.03, 0.025), DARK, 'teddy', mat='cloth', sub=1)
    # the back: coil, motor, and the lead, with some of the wall still on the plug
    by = TB.y + 0.80
    m.slab((0.55, by + 0.12, TB.z + 0.36), (0.80, 0.26, 0.42), GASK, 'body', bevel=0.05, sub=0, mat='paint_worn'); m.lathe([(0, 0), (0.17, 0), (0.17, 0.08), (0.05, 0.10), (0, 0.10)], CHROME, 'body', base=(0.55, by + 0.24, TB.z + 0.36), axis=(0, 1, 0), n=10, thr=40, mat='paint_worn')
    coil = []
    for i in range(7):
        z = TB.z + 0.68 + 0.075 * i; s = 1 if i % 2 else -1; coil += [(-s * 1.0, by + 0.09, z), (s * 1.0, by + 0.09, z)]
    m._tube([V(p) for p in coil], [0.026] * len(coil), CHROME, 'body', None, 'paint_worn', 4, 1, 180)
    CO = [V((-0.6, by + 0.05, TB.z + 0.42)), V((-0.85, 1.25, 0.45)), V((-0.85, 1.65, 0.07)), V((-0.35, 1.95, 0.05)), V((-0.10, 2.25, 0.05)), V((-0.45, 2.55, 0.06)), V((-0.85, 2.62, 0.14))]
    m.rope(CO, 0.045, GASK, w=chain([(CO[0], 'cord1'), (CO[2], 'cord2'), (CO[4], 'cord3'), (CO[6], 'cord3')]), mat='paint_worn', n=5, sub=3)
    m.slab(CO[6] + V((-0.14, 0.02, 0.0)), (0.24, 0.20, 0.20), GASK, 'cord3', bevel=0.04, sub=0, mat='paint_worn')
    m.slab(CO[6] + V((-0.33, 0.02, 0.12)), (0.10, 0.44, 0.40), ENAM, 'cord3', rot=(0, 0, 4), bevel=0.02, sub=0, mat='paint_worn'); m.slab(CO[6] + V((-0.46, 0.04, 0.155)), (0.22, 0.62, 0.52), BURN, 'cord3', rot=(6, 4, 10), bevel=0.06, sub=0.2, mat='snow', warp=0.10)

    # ---- the roast
    veins = lambda p: smooth(0.86, 0.985, 1 - abs(nz(p, 1.25, 11) + 0.45 * nz(p, 3.0, 23)))
    def meat(p):
        c = mix(MEAT, MEATL, smooth(-0.2, 0.6, nz(p, 1.1, 3))); c = mix(c, MEATD, 0.6 * smooth(0.1, 0.6, nz(p, 0.9, 40)))
        c = mix(c, FAT, 0.9 * veins(p)); return mix(c, BURN, 0.85 * smooth(0.18, 0.42, nz(p, 1.35, 71)))                      # the grey-brown patches nobody trims off
    body = [m.ell((0, 0.06, 2.00), (0.98, 0.52, 0.95), MEAT, 'chest', mat='skin'), m.ell(CH.c, CH.r, MEAT, 'chest', rot=CH.rot, sub=3, mat='skin'), m.ell(V((0, 0.50, 3.12)) + UP, (1.02, 0.66, 0.60), MEAT, 'chest', mat='skin'),
            m.cap(V((0, -0.3, 2.78)) + UP, HC, 0.60, 0.52, MEAT, 'head', mat='skin'), m.ell(HC, HD.r, MEATL, 'head', rot=HD.rot, sub=3, mat='skin')]
    for sx, nm in ((1, 'L'), (-1, 'R')):
        body += [m.ell(SH[sx] + V((sx * 0.12, 0, 0.03)), (0.62, 0.62, 0.56), MEAT, 'arm' + nm, mat='skin'), m.ell(CH.at(sx * 30, -6, -0.10)[0], (0.60, 0.34, 0.42), MEAT, 'chest', mat='skin'),
                 m.tube([SH[sx] + V((sx * 0.1, 0, -0.05)), SH[sx].lerp(EL[sx], 0.6) + V((sx * 0.06, 0, 0.04)), EL[sx], EL[sx].lerp(WR[sx], 0.55) + V((sx * 0.06, 0, 0.0)), WR[sx]], [0.46, 0.44, 0.40, 0.46, 0.33], MEAT, bones=['arm' + nm, 'arm' + nm, 'fore' + nm, 'fore' + nm], mat='skin'),
                 m.ell(HD.at(sx * 40, -4, -0.03)[0], (0.22, 0.2, 0.2), MEATL, 'head', mat='skin'), m.ell(HD.at(sx * 86, 8, 0.0)[0], (0.10, 0.12, 0.17), MEATL, 'head', mat='skin')]
    body += [m.ell(HD.at(0, -40, 0.0)[0], (0.38, 0.24, 0.20), MEATL, 'jaw', mat='skin')]
    m.shade(body, meat)
    nose = m.ell(HD.at(0, 0, 0.12)[0], (0.20, 0.20, 0.17), C('#e0483c'), 'head', mat='skin')
    mouthc = [(HD.at(az, -20)[0], 0.17) for az in (-26, -9, 9, 26)]
    def carve(p, n):
        d = 0.022 * nz(p, 3.4, 5) + 0.012 * nz(p, 9, 2)
        for sx in (1, -1):
            d -= 0.12 * (1 - smooth(0.08, 0.28, (p - HD.at(sx * 26, 13)[0]).length))
        for c, r in mouthc:
            d -= 0.12 * (1 - smooth(r * 0.4, r * 1.1, (p - c).length))
        if p.y < 0.8:                                                        # the twine bites in: a fold every half metre round the chest
            k = abs(((p.z - 2.32) / 0.46 + 0.5) % 1 - 0.5) * 0.46
            if 2.05 < p.z < 3.6 and abs(p.x) < 1.25 and p.y > -0.95 and (p - HC).length > 0.8:
                d -= 0.055 * (1 - smooth(0.0, 0.12, k))
        return d
    m.disp('a', carve); m.voxel = {'a': 0.05, 'sn': 0.045, 'td': 0.02, 'fr': 0.035, 'cp': 0.03, 'ft': 0.04}; m.share['a'] = 6300; m.share['sn'] = 1500
    for c, r in mouthc:
        m.paint(c, r * 1.1, (DARK, 'a'), 1.0, hard=0.7)
    for sx in (1, -1):
        m.paint(HD.at(sx * 26, 13)[0], 0.30, (MEATD, 'a'), 0.95, hard=0.5)
    # twine: hoops, a zigzag over the front, a bow on the hump
    def surf(az, z, out=0.05):                                                 # a point on the chest at height z
        el = math.degrees(math.asin(max(-0.95, min(0.95, (z - CH.c.z) / CH.r.z)))); return CH.at(az, el, out)[0]
    for z in (2.32, 2.78, 3.24):
        pts = [surf(az, z, 0.03) for az in range(-180, 181, 20)]; m.rope(pts, 0.042, TWINE, w='chest', mat='cloth', n=5, sub=1)
    for k in range(9):
        az = -80 + 20 * k; m.rope([surf(az, 2.27, 0.05), surf(az + (10 if k % 2 else -10), 2.78, 0.07), surf(az, 3.28, 0.05)], 0.036, TWINE, w='chest', mat='cloth', n=4, sub=2)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        for f in (0.35, 0.75):
            c = EL[sx].lerp(WR[sx], f) + V((sx * 0.05, 0, 0)); m.torus(c, 0.45 if f < 0.5 else 0.41, 0.036, TWINE, 'fore' + nm, rot=_align(WR[sx] - EL[sx]), mat='cloth', n=14, m=5)
    # snow: brows, hump, shoulders; the beard hangs over the rim
    m.shade(nose, lambda p: C('#e0483c'))
    frost = [m.ell(V((0, 0.52, 3.58)) + UP, (0.86, 0.52, 0.24), SNOW, 'chest', fuse='fr', mat='snow'), m.ell(V((-0.45, 0.95, 3.25)) + UP, (0.5, 0.3, 0.34), SNOW, 'chest', fuse='fr', mat='snow'), m.ell(V((0.55, 0.92, 3.20)) + UP, (0.42, 0.3, 0.30), SNOW, 'chest', fuse='fr', mat='snow')]
    for sx, nm in ((1, 'L'), (-1, 'R')):
        frost += [m.ell(SH[sx] + V((sx * 0.16, 0.0, 0.48)), (0.48, 0.48, 0.20), SNOW, 'arm' + nm, fuse='fr', mat='snow'), m.ell(SH[sx] + V((sx * 0.50, 0.05, 0.26)), (0.24, 0.36, 0.22), SNOW, 'arm' + nm, fuse='fr', mat='snow'),
                  m.tube([HD.at(sx * 5, 30, 0.10)[0], HD.at(sx * 24, 43, 0.12)[0], HD.at(sx * 46, 36, 0.12)[0], HD.at(sx * 62, 48, 0.24)[0]], [0.09, 0.13, 0.11, 0.03], SNOW, 'brow', fuse='fr', mat='snow'),
                  m.tube([HD.at(sx * 4, -9, 0.12)[0], HD.at(sx * 22, -14, 0.24)[0], HD.at(sx * 42, -22, 0.27)[0], HD.at(sx * 60, -6, 0.34)[0]], [0.10, 0.16, 0.13, 0.02], SNOW, 'head', fuse='fr', mat='snow')]
    BW = chain([(HD.at(0, -30)[0], 'head'), (m.bones['beard1'][0] + V((0, 0, -0.1)), 'beard1'), (m.bones['beard2'][0], 'beard2'), (m.bones['beard2'][0] + V((0, 0, -0.8)), 'beard2')])
    for i in range(9):
        az = -64 + 16 * i; p, n = HD.at(az, -36 + 0.004 * az * az, 0.02); L = 1.30 - 0.013 * abs(az); w = 0.06 * (1 if i % 2 else -1)
        frost.append(m.skin(m.tube([p, p + n * 0.16 + V((w, 0, -L * 0.35)), p + n * 0.17 + V((-w, -0.05, -L * 0.7)), p + n * 0.12 + V((w * 0.6, -0.02, -L))], [0.15, 0.17, 0.12, 0.03], SNOW, 'beard1', fuse='fr', mat='snow'), BW))
        if i % 2 == 0:
            q = p + n * 0.20 + V((w * 0.6, -0.04, -L * 0.72)); m.skin(m.cone(q, q + V((0, 0, -0.50)), 0.065, 0, ICE, 'beard2', n=5, mat='ice'), BW)
    m.disp('fr', lambda p, n: 0.035 * nz(p, 5, 3) + 0.02 * nz(p, 12, 8)); m.disp('sn', lambda p, n: 0.03 * nz(p, 5, 3)); m.share['fr'] = 3300
    m.shade(frost + snow, lambda p: mix(SNOW, SNOWD, 0.55 * smooth(0.0, 0.7, nz(p, 2.0, 9))))
    for i in range(7):                                                        # what grew on him in there: a comb of ice down the hump
        a = -54 + 18 * i; p = V((math.sin(rad(a)) * 1.02, 0.74 + 0.16 * math.cos(rad(a)), 3.60 + 0.26 * math.cos(rad(a)))); d = V((math.sin(rad(a)) * 0.9, 0.75, 1.0)).normalized(); L = (0.55, 0.85, 0.7, 1.15, 0.8, 0.95, 0.5)[i]
        crystal(m, p - d * 0.15, p + d * L, 0.15 + 0.05 * (i % 2), ICE if i % 2 else ICED, 'chest', mat='ice')
        if i % 2:
            d2 = (d + V((0.4, 0.2, -0.3))).normalized(); crystal(m, p - d2 * 0.1, p + d2 * L * 0.55, 0.10, ICE, 'chest', mat='ice')
    # face
    for sx, nm in ((1, 'eyeL'), (-1, 'eyeR')):
        p, n = HD.at(sx * 26, 14, 0.0); look = (n + V((0, -0.4, 0.2))).normalized(); m.ball(p, 0.175, GLOW, nm, mat='glow', sub=2); m.ball(p + look * 0.15, 0.05, DARK, nm, mat='skin', sub=1)
        m.lathe([(0.215, 0.05), (0.19, 0.11), (0.12, 0.175), (0, 0.20)], MEAT, nm, base=p + n * 0.0, axis=(n * -0.45 + V((sx * -0.35, 0, 1))), n=11, thr=180, mat='skin')
    for i in range(6):
        az = -30 + 12 * i; p, n = HD.at(az, -12, 0.03); m.cone(p, p + V((0, -0.03, -0.17 - 0.05 * (i % 2))), 0.05, 0, ICE, 'head', n=5, mat='ice')
        if i < 5:
            p, n = HD.at(az + 6, -33, 0.10); m.cone(p, p + V((0, -0.02, 0.17)), 0.055, 0, FAT, 'jaw', n=5, mat='skin')
    p = HD.at(0, 0, 0.28)[0]; m.cone(p + V((0, 0.02, -0.08)), p + V((0, 0, -0.34)), 0.045, 0, ICE, 'head', n=5, mat='ice')               # and a drip on the end of the nose
    # nightcap: knitted, striped, frozen into the shape it was slept in
    NW = chain([(NC[0], 'head'), (NC[0] + V((0.0, 0.05, 0.25)), 'cap1'), (NC[1], 'cap2'), (NC[2], 'cap3'), (NC[3], 'pom'), (NC[4], 'pom')])
    cr = [0.60, 0.44, 0.30, 0.20, 0.12]
    def cone_cap(u, v):
        x = v * 4; i = min(3, int(x)); f = x - i; c0 = NC[max(0, i - 1)]; c1 = NC[i]; c2 = NC[i + 1]; c3 = NC[min(4, i + 2)]
        c = 0.5 * ((2 * c1) + (c2 - c0) * f + (2 * c0 - 5 * c1 + 4 * c2 - c3) * f * f + (3 * c1 - c0 - 3 * c2 + c3) * f ** 3); tan = ((c2 - c0) * (1 - f) + (c3 - c1) * f).normalized()
        e1 = tan.cross(V((0, -1, 0.15))).normalized(); e2 = tan.cross(e1); r = cr[i] + (cr[i + 1] - cr[i]) * f; r *= 1 + 0.05 * math.sin(v * 38) + 0.05 * math.sin(u * math.tau * 3 + v * 6) * v
        return c + (e1 * math.cos(u * math.tau) + e2 * math.sin(u * math.tau)) * r
    m.skin(m.sheet(cone_cap, 16, 20, 0.05, lambda u, v: CAPW if int(v * 10 + 0.5) % 2 else CAPR, mat='cloth', bone='cap1', closed=True), NW)
    band = [m.shade(m.tube([HC + _rotm(HD.rot) @ V((0.60 * math.cos(rad(a)), 0.54 * math.sin(rad(a)), 0.34)) for a in range(0, 361, 30)], [0.125] * 13, CAPW, 'head', fuse='cp', mat='cloth'), lambda p: CAPW)]
    m.disp('cp', lambda p, n: 0.02 * math.sin(math.atan2(p.x, -(p.y - HC.y)) * 20) + 0.015 * nz(p, 9)); m.share['cp'] = 560
    pm = NC[4] + V((0.06, -0.08, -0.12)); m.shade(m.ell(pm, 0.25, CAPW, 'pom', fuse='pm', mat='cloth'), lambda p: CAPW); m.disp('pm', lambda p, n: 0.05 * math.sin(p.x * 34) * math.sin(p.y * 31) * math.sin(p.z * 33)); m.voxel['pm'] = 0.024; m.share['pm'] = 280
    for k, (dx, dy, L) in enumerate(((0.05, -0.1, 0.42), (-0.10, 0.02, 0.30), (0.14, 0.06, 0.26))):
        m.cone(pm + V((dx, dy, -0.14)), pm + V((dx, dy, -0.14 - L)), 0.045, 0, ICE, 'pom', n=5, mat='ice')

    # ---- legs through the bottom of the box
    for sx, nm in ((1, 'L'), (-1, 'R')):
        g = [m.cap((sx * 0.66, 0.10, 0.70), (sx * 0.72, 0.04, 0.39), 0.40, 0.36, MEAT, 'leg' + nm, fuse='ft', mat='skin'), m.ell((sx * 0.74, -0.12, 0.20), (0.40, 0.50, 0.20), MEAT, 'foot' + nm, fuse='ft', mat='skin')]
        for j in range(4):
            fx = sx * 0.74 + (-0.27 + 0.18 * j); g.append(m.ell((fx, -0.56 + 0.05 * abs(j - 1.5), 0.135), (0.105, 0.14, 0.12), MEATL, 'foot' + nm, fuse='ft', mat='skin'))
            m.cone((fx, -0.60 + 0.05 * abs(j - 1.5), 0.15), (fx, -0.86 + 0.05 * abs(j - 1.5), 0.05), 0.06, 0, ICE, 'foot' + nm, n=5, mat='ice')
        m.shade(g, meat)
    m.share['ft'] = 1300
    # ---- right hand: the lid. It hangs from its strap like a shield; its own bone, so it can close on him at the end
    lc = WR[-1] + V((0.0, -0.30, -0.12)); LR = _rotm((94, 0, 0)) @ _rotm((0, 0, 90)); LS = 0.86
    m.part('freezer_lid', {'enamel': (ENAM, 'paint_worn'), 'trim': (CHROME, 'paint_worn'), 'dark': (GASK, 'paint_worn')}, 'lid', at=lc, rot=LR, s=LS, thr=32, sub=0.55)
    m.bones['lid'] = (lc.copy(), None)
    top = lambda x, y, o=0.0: lc + LR @ V((x * LS, y * LS, (0.21 + o) * LS))
    TR = LR @ _rotm((0, 0, -90))
    for s, x, h, c in (('KEEP', 0.52, 0.36, STRIPE), ('CLOSED', 0.08, 0.30, STRIPE)):
        m.text(s, top(x, 0), TR, h, c, 'lid', mat='cloth', font_w=2.0, res=2)
    tri = [top(-0.35 + 0.02, 0.0, 0.01), top(-0.88, 0.32, 0.01), top(-0.88, -0.32, 0.01)]; m.fin(tri, 0.03, GOLDC, 'lid', mat='paint_worn'); m.text('!', top(-0.70, 0, 0.03), TR, 0.30, DARK, 'lid', mat='paint_worn', font_w=3)
    ice = [((1.18, 0.55), 0.30, 0.22), ((-1.15, -0.5), 0.34, 0.2), ((1.22, -0.35), 0.24, 0.16)]
    for (x, y), r, h in ice:
        p = top(x, y, -0.02); n = LR @ V((0, 0, 1)); m.shade(m.ell(p, (r * 0.8, 0.13, r), SNOW, 'lid', fuse='sl', mat='snow'), lambda p: SNOW)
    m.voxel['sl'] = 0.03; m.share['sl'] = 420; m.disp('sl', lambda p, n: 0.03 * nz(p, 6))
    for j in range(5):                                                        # icicles along the edge that hits you
        a = lc + LR @ V(((-1.41) * LS, (-0.6 + 0.3 * j) * LS, 0.1)); m.cone(a, a + V((0, 0, -0.16 - 0.10 * (j % 2))), 0.055, 0, ICE, 'lid', n=5, mat='ice')
    h = WR[-1]; hd = [m.ell(h + V((0, -0.10, -0.02)), (0.30, 0.26, 0.27), MEATL, 'handR', mat='skin')]
    for j in range(4):
        fx = -0.24 + 0.16 * j; hd.append(m.tube([h + V((fx, -0.12, 0.14)), h + V((fx, -0.30, 0.20)), h + V((fx, -0.36, 0.06))], [0.095, 0.09, 0.07], MEATL, 'handR', mat='skin'))
    m.shade(hd, meat); m.torus(h + V((0, -0.24, 0.02)), 0.26, 0.05, GASK, 'lid', rot=(0, 90, 0), mat='paint_worn', n=12, m=5)
    # ---- left hand: gone into the block where he keeps things for later
    IB = WR[1] + V((0.02, -0.40, -0.10)); IR = _rotm((12, -8, 14)); bm_ = m.slab(IB, (1.02, 0.96, 0.92), ICE, 'handL', rot=IR, bevel=0.14, sub=0.3, mat='ice', wear=SNOW, warp=0.10, thr=30, amt=0.6)
    m.shade(bm_, lambda p: mix(ICED, ICE, smooth(0.25, 0.75, 0.5 + 0.5 * nz(p, 1.9, 5) + 0.3 * (p.z - IB.z))))
    for (x, y, z, L, r) in ((0.42, -0.36, 0.36, 0.42, 0.15), (-0.40, -0.44, 0.10, 0.50, 0.14), (0.52, 0.10, -0.05, 0.40, 0.13), (0.10, -0.50, -0.30, 0.44, 0.15), (-0.2, 0.05, 0.42, 0.30, 0.12)):
        d = V((x, y, z)).normalized(); crystal(m, IB + V((x, y, z)) * 0.75, IB + V((x, y, z)) * 0.75 + d * (L + 0.12), r, ICE, 'handL', mat='ice')
    # the first sale's blade, put by: hilt up
    sd = V((0.30, 0.16, 1)).normalized(); s0 = IB + V((0.12, -0.05, 0.36)); SX = _align(sd)
    m.fin([s0 + SX @ V(q) for q in ((-0.10, 0, -0.1), (0.10, 0, -0.1), (0.115, 0, 0.62), (-0.115, 0, 0.62))], 0.055, STEEL, 'handL', mat='paint_worn')
    m.slab(s0 + sd * 0.66, (0.52, 0.11, 0.10), GOLDC, 'handL', rot=SX, bevel=0.03, sub=0, mat='paint_worn'); m.cyl(s0 + sd * 0.70, s0 + sd * 0.98, 0.05, INK, 'handL', n=8, mat='cloth'); m.ball(s0 + sd * 1.04, 0.085, GOLDC, 'handL', mat='paint_worn', sub=1)
    tg = s0 + sd * 0.62 + SX @ V((-0.24, -0.02, 0)); TM = _rotm((78, 6, 14)); m.rope([tg, tg + V((-0.06, -0.10, -0.10))], 0.016, TWINE, w='handL', mat='cloth', n=4, sub=1)
    tc2 = tg + V((-0.10, -0.24, -0.26)); m.slab(tc2, (0.62, 0.36, 0.03), TAG, 'handL', rot=TM, bevel=0.012, sub=0, mat='cloth'); m.text('FOR', tc2 + TM @ V((0, 0.085, 0.022)), TM, 0.12, INK, 'handL', mat='cloth', font_w=2); m.text('LATER', tc2 + TM @ V((0, -0.07, 0.022)), TM, 0.125, INK, 'handL', mat='cloth', font_w=2)
    for k in range(6):                                                         # light in the ice that opens when he strikes
        a = k * 2.399; z = 1 - 2 * (k + 0.5) / 6; d0 = V((math.sqrt(1 - z * z) * math.cos(a), math.sqrt(1 - z * z) * math.sin(a), z)); t0 = d0.orthogonal().normalized(); pts = []
        for i in range(5):
            q = d0 + t0 * (i - 2) * 0.32 + d0.cross(t0) * (0.14 if i % 2 else -0.14); mxx = max(abs(q.x) / 0.54, abs(q.y) / 0.51, abs(q.z) / 0.49); pts.append(IB + IR @ (q / mxx) * 0.96)
        m.rope(pts, [0.008, 0.035, 0.045, 0.035, 0.008], GLOW, w='crk', mat='glow', n=4, sub=1)
    # USE BY: the tag on the twine
    ub = surf(34, 2.32, 0.22) + V((0.0, -0.02, 0.10)); UM = _rotm((70, 0, 18)); m.slab(ub, (0.66, 0.44, 0.03), TAG, 'chest', rot=UM, bevel=0.012, sub=0, mat='cloth'); m.text('USE BY', ub + UM @ V((0, 0.10, 0.022)), UM, 0.13, INK, 'chest', mat='cloth', font_w=2); m.text('YEAR 1', ub + UM @ V((0, -0.08, 0.022)), UM, 0.135, STRIPE, 'chest', mat='cloth', font_w=2)
    # the crop of spikes the lid drives up out of the floor, and his breath: both folded away until wanted
    sp = m.bones['spk'][0]
    for i in range(9):
        a = math.tau * i / 9 + 0.2; r = 1.30 + 0.35 * (i % 2); b = sp + V((r * math.cos(a), r * 0.85 * math.sin(a), -0.02)); d = V((math.cos(a) * 0.55, math.sin(a) * 0.55, 1)).normalized(); crystal(m, b, b + d * (1.0 + 0.55 * (i % 3) / 2), 0.25, ICE if i % 2 else ICED, 'spk', mat='ice')
    for nm, o in (('mist1', 0.0), ('mist2', 1.7)):
        c = m.bones[nm][0]
        for i in range(11):                                                    # a flurry, not a ball: it fans out from the mouth
            y = 0.12 * i; w = 0.10 + 0.34 * y; m.ball(c + V((w * math.sin(i * 2.4 + o), -y, 0.7 * w * math.cos(i * 2.1 + o) - 0.10 * y)), 0.035 + 0.035 * ((i * 7) % 4) / 3, SNOW, nm, mat='snow', sub=1)

    # ---- animation
    lidhome = V(m.bones['lid'][0]); shut = (TB + V((0, 0, 1.44)), (_rotm((0, 0, 0)) @ LR.inverted()).to_quaternion())
    TINY = 0.001
    def mist(t, k):                                                            # a puff that rolls out and thins; k = how much of it
        a = {}
        for nm, ph in (('mist1', 0.0), ('mist2', 0.5)):
            u = (t + ph) % 1.0; s = k * math.sin(math.pi * u) * (0.35 + 0.75 * u); a[nm] = P(loc=(0.12 * sn(u, ph), -1.3 * u * min(1, k * 1.4), -0.10 * u), s=max(TINY, s))
        return a
    def legs(t=None, amp=0.0):
        if t is None:
            return {}
        s1 = sn(t); return {'legL': P(rot=(-22 * amp * s1, 0, 0)), 'legR': P(rot=(22 * amp * s1, 0, 0)), 'footL': P(rot=(16 * amp * max(0, sn(t, 0.25)) + 10 * amp * s1, 0, 0)), 'footR': P(rot=(16 * amp * max(0, sn(t, 0.75)) - 10 * amp * s1, 0, 0))}
    def nap(a, b):
        return {'cap1': P(rot=(a * 0.4, b * 0.4, 0)), 'cap2': P(rot=(a * 0.6, b * 0.7, 0)), 'cap3': P(rot=(a * 0.8, b, 0)), 'pom': P(rot=(a * 1.4, b * 1.6, 0))}
    def hold(p, spk=TINY):
        p.setdefault('spk', P(s=spk)); return follow(m, p, 'lid', 'handR')

    def idle(t):
        br = sn(t); nod = seg(t, 0.30, 0.52) * (1 - seg(t, 0.56, 0.62)); shiv = sn(t * 9) * seg(t, 0.62, 0.66) * (1 - seg(t, 0.74, 0.86))      # he nods off, starts, shivers
        p = {'body': P(rot=(1.0 * sn(t, 0.1), 1.2 * sn(t, 0.3), 1.5 * sn(t, 0.2))), 'chest': P(rot=(2.0 * sn(t, 0.05) + 5 * nod, 1.0 * shiv, 0), s=(1 + 0.022 * br, 1 + 0.03 * br, 1 + 0.012 * br)), 'head': P(rot=(3 * sn(t, 0.1) + 17 * nod, 1.5 * shiv, 2 * shiv)),
             'jaw': P(rot=(4 + 8 * nod + 3 * abs(shiv), 0, 0)), 'brow': P(loc=(0, 0, -0.05 * nod + 0.04 * seg(t, 0.56, 0.60) * (1 - seg(t, 0.7, 0.8)))), 'eyeL': P(s=(1, 1, 1 - 0.65 * nod)), 'eyeR': P(s=(1, 1, 1 - 0.65 * nod)),
             'beard1': P(rot=(4 * sn(t, 0.25) - 10 * nod, 2 * sn(t, 0.1), 0)), 'beard2': P(rot=(5 * sn(t, 0.1), 3 * sn(t, 0.0), 0)), 'armL': P(rot=(2.5 * sn(t, 0.45), -2 * br, 0)), 'foreL': P(rot=(3 * sn(t, 0.55), 0, 0)), 'armR': P(rot=(2 * sn(t, 0.5), 2 * br, 0)), 'foreR': P(rot=(2 * sn(t, 0.6), 0, 0)),
             'teddy': P(rot=(0, 6 * sn(t, 0.2) + 3 * shiv, 0)), 'crk': P(s=0.9), 'cord1': P(rot=(2 * sn(t, 0.2), 0, 0))}
        return hold(merge(p, nap(4 * sn(t, 0.15) - 8 * nod, 3 * sn(t, 0.2)), mist(t, 0.8)))

    def move(t):                                                                # a waddle: the box swings side to side
        s1 = sn(t); s2 = abs(sn(t))
        p = {'body': P(loc=(0.07 * sn(t, 0.25), 0, 0.07 * s2 - 0.02), rot=(6, 7 * sn(t, 0.25), 6 * s1)), 'chest': P(rot=(4 + 3 * sn(t * 2, 0.1), -9 * sn(t, 0.20), -5 * s1)), 'head': P(rot=(-6 + 4 * sn(t * 2, 0.2), 5 * sn(t, 0.2), 0)), 'jaw': P(rot=(7, 0, 0)), 'beard1': P(rot=(9 * sn(t * 2, 0.3), 8 * sn(t, 0.1), 0)), 'beard2': P(rot=(8 * sn(t * 2, 0.15), 9 * sn(t, 0.0), 0)),
             'armL': P(rot=(20 * s1, -4, 0)), 'foreL': P(rot=(-8 + 8 * s1, 0, 0)), 'armR': P(rot=(-9 * s1 - 6, 3, 0)), 'foreR': P(rot=(-6 * s1 - 4, 0, 0)), 'teddy': P(loc=(0, 0, 0.05 * abs(sn(t, 0.1))), rot=(0, 12 * sn(t, 0.15), 0)), 'crk': P(s=0.9),
             'cord1': P(rot=(4 * sn(t * 2), 0, 8 * sn(t, 0.4))), 'cord2': P(rot=(0, 0, 10 * sn(t, 0.2))), 'cord3': P(rot=(0, 0, 14 * sn(t, 0.0)))}
        return hold(merge(p, legs(t, 1.0), nap(9 * sn(t * 2, 0.2), 9 * sn(t, 0.05)), mist(t, 0.5)))

    def attack(t):                                                              # Lid Slam
        w = seg(t, 0.0, 0.25) * (1 - seg(t, 0.31, 0.43)); k = seg(t, 0.31, 0.43) * (1 - seg(t, 0.64, 1.0)); j = bump(t, 0.40, 0.46, 0.66); f = seg(t, 0.05, 0.28) * (1 - seg(t, 0.6, 0.95)); up = bump(t, 0.41, 0.50, 0.92)
        p = {'body': P(loc=(0.05 * w, 0.16 * w - 0.20 * k, 0.05 * w - 0.05 * j), rot=(-7 * w + 9 * k, 4 * w - 3 * k, -16 * w + 14 * k)), 'chest': P(rot=(-20 * w + 24 * k, 9 * w - 4 * k, -14 * w + 14 * k), s=(1 + 0.05 * w, 1 + 0.05 * w, 1 + 0.04 * w - 0.05 * j)), 'head': P(rot=(14 * w - 24 * k, 0, 12 * w - 8 * k)),
             'jaw': P(rot=(16 * w + 32 * k, 0, 0)), 'brow': P(loc=(0, 0, -0.04 * f)), 'eyeL': P(s=1 + 0.35 * f), 'eyeR': P(s=1 + 0.35 * f), 'beard1': P(rot=(-18 * w + 26 * k, 0, 0)), 'beard2': P(rot=(-24 * w + 30 * j, 0, 0)),
             'armR': P(rot=(-122 * w - 17 * k, -10 * w + 2 * k, 6 * w)), 'foreR': P(rot=(-36 * w + 8 * k, 0, 0)), 'handR': P(rot=(16 * w + 67 * k, 0, 0)), 'armL': P(rot=(26 * w - 26 * k, -16 * w - 14 * k, 0)), 'foreL': P(rot=(-12 * w - 10 * k, 0, 0)), 'crk': P(s=0.9 + 0.22 * f),
             'legL': P(rot=(6 * w - 6 * k, 0, 0)), 'legR': P(rot=(6 * w - 6 * k, 0, 0)), 'teddy': P(loc=(0, 0, 0.30 * bump(t, 0.43, 0.56, 0.74)), rot=(-20 * j, 0, 0)), 'spk': P(loc=(0, 0, 0), s=max(TINY, 1.15 * up)), 'cord1': P(rot=(-8 * w + 8 * j, 0, 0))}
        return hold(merge(p, nap(-20 * w + 34 * j, 8 * w), {'mist1': P(loc=(0, -0.9 * k, -0.3 * k), s=max(TINY, 1.1 * bump(t, 0.32, 0.5, 0.85))), 'mist2': P(loc=(0.2, -1.5 * k, -0.5 * k), s=max(TINY, 1.2 * bump(t, 0.36, 0.56, 0.95)))}))

    def hit(t):
        k = bump(t, 0.0, 0.22, 1.0); r = sn(t * 3) * (1 - t)
        p = {'body': P(loc=(0, 0.14 * k, 0), rot=(-6 * k, 3 * r, 5 * k)), 'chest': P(rot=(-12 * k, 0, 6 * k), s=(1 + 0.04 * k, 1 + 0.04 * k, 1 - 0.05 * k)), 'head': P(rot=(-14 * k, 8 * k, 0)), 'jaw': P(rot=(22 * k, 0, 0)), 'beard1': P(rot=(-18 * k, 0, 0)), 'beard2': P(rot=(-20 * k, 0, 0)), 'eyeL': P(s=(1, 1, 1 - 0.7 * k)), 'eyeR': P(s=(1, 1, 1 - 0.7 * k)),
             'armL': P(rot=(-16 * k, -14 * k, 0)), 'armR': P(rot=(-10 * k, 10 * k, 0)), 'teddy': P(loc=(0, 0, 0.12 * k)), 'crk': P(s=0.9)}
        return hold(merge(p, nap(24 * r, 14 * k), {'mist1': P(s=TINY), 'mist2': P(s=TINY)}))

    def cast(t):
        """Freeze and Frostbolt: the block held up, alight, and the cold rolling off him."""
        sh = sn(t * 6); q = sn(t)
        p = {'body': P(rot=(-4 + q, 0, -8)), 'chest': P(rot=(-10 + 2 * q, 0, -10), s=1.02 + 0.01 * sh), 'head': P(rot=(4 + 3 * q, 0, 10)), 'jaw': P(rot=(26 + 5 * sh, 0, 0)), 'eyeL': P(s=1.3 + 0.06 * sh), 'eyeR': P(s=1.3 + 0.06 * sh), 'armL': P(rot=(-74 + 5 * q, -18, 0)), 'foreL': P(rot=(-30 + 4 * q, 0, 0)), 'crk': P(s=1.1 + 0.03 * sh), 'armR': P(rot=(-6, 6, 0)),
             'beard1': P(rot=(12 + 5 * sn(t * 3), 0, 0)), 'beard2': P(rot=(12 * sn(t * 3, 0.8), 0, 0)), 'teddy': P(rot=(0, 8 * sn(t * 3), 0))}
        return hold(merge(p, nap(-8 + 5 * sn(t * 2), 5 * q), mist(t * 2 % 1.0, 1.5)))

    def rage(t):
        sh = sn(t * 6)
        return follow(m, merge(idle(t), {'chest': P(rot=(4, 1.4 * sh, 0)), 'jaw': P(rot=(14, 0, 0)), 'eyeL': P(s=1.3), 'eyeR': P(s=1.3), 'crk': P(s=1.17), 'brow': P(loc=(0, 0, -0.05))}, mist(t * 2 % 1.0, 0.7)), 'lid', 'handR')

    # death: one last yawn, and he goes back to sleep. The box drops off its legs, he sinks into it like a duvet, and the lid he threw up
    # comes down on top. The nightcap is caught in the door; the block and the blade are left outside, for later.
    def death(t):
        yawn = seg(t, 0.0, 0.14) * (1 - seg(t, 0.24, 0.40)); drop = seg(t, 0.26, 0.40); a = seg(t, 0.28, 0.60); j = bump(t, 0.38, 0.43, 0.54); th = bump(t, 0.70, 0.735, 0.84); z = 1 - 0.60 * a; out = seg(t, 0.2, 0.5); fly = seg(t, 0.14, 0.72)
        p = {'body': P(loc=(0, 0, -0.42 * drop - 0.02 * th), rot=(-6 * yawn, 3 * j, 0), s=(1 + 0.02 * th, 1 + 0.02 * th, 1 - 0.04 * j - 0.03 * th)), 'chest': P(loc=(0, 0.02 * a, -0.62 * a), rot=(-14 * yawn, 8 * a, 0), s=(z, z, z * (1 - 0.18 * a))),
             'head': P(rot=(-18 * yawn + 20 * a, 14 * a, 0)), 'jaw': P(rot=(44 * yawn, 0, 0)), 'brow': P(loc=(0, 0, 0.06 * yawn)), 'eyeL': P(s=(1, 1, max(0.05, 1 - 0.55 * yawn - 0.95 * a))), 'eyeR': P(s=(1, 1, max(0.05, 1 - 0.55 * yawn - 0.95 * a))), 'beard1': P(rot=(-10 * yawn, 0, 0)), 'crk': P(s=0.9 - 0.25 * out),
             'legL': P(loc=(0, 0, 0.30 * drop), s=(1 - 0.4 * drop, 1 - 0.4 * drop, max(0.10, 1 - 0.95 * drop))), 'legR': P(loc=(0, 0, 0.30 * drop), s=(1 - 0.4 * drop, 1 - 0.4 * drop, max(0.10, 1 - 0.95 * drop))),
             'armR': P(rot=(-150 * seg(t, 0.06, 0.2) * (1 - a) - 20 * a, 12 * a, -30 * a)), 'foreR': P(rot=(-30 * a, 0, 0)), 'armL': P(rot=(-70 * yawn - 8 * a, -20 * yawn, 0)), 'foreL': P(rot=(-60 * yawn, 0, 0)),
             'teddy': P(loc=(-0.25 * a, 0.2 * a, -0.38 * a), rot=(0, -20 * a, 0)), 'spk': P(s=TINY), 'mist1': P(loc=(0, -0.8 * seg(t, 0.05, 0.4), 0.3 * seg(t, 0.05, 0.4)), s=max(TINY, 1.0 * bump(t, 0.05, 0.2, 0.45))), 'mist2': P(loc=(0, -1.0 * seg(t, 0.12, 0.5), 0.5 * seg(t, 0.12, 0.5)), s=max(TINY, 1.0 * bump(t, 0.12, 0.28, 0.55))),
             'cord1': P(rot=(16 * drop, 0, 0)), 'cord2': P(rot=(-16 * drop, 0, 0))}
        # the fist comes away and stands on the floor beside the box at its full size
        for nm, tgt, tr, a0, a1 in (('handL', V((2.12, -0.62, 0.86)), (0, 0, -14), 0.26, 0.52), ('cap1', TB + V((0.62, -0.72, 0.98)), (128, 0, -8), 0.30, 0.66)):
            k = seg(t, a0, a1); par = m.bones[nm][1]; pp, pr = world_of(m, p, par); hp = pp + pr @ (m.bones[nm][0] - m.bones[par][0])
            sc = V([pr.col[i].length for i in range(3)]); Rn = pr.normalized(); goal = hp.lerp(tgt, k) + V((0, 0, 0.5 * math.sin(math.pi * k)))
            wq = Rn.to_quaternion().slerp(_rotm(tr).to_quaternion(), k); lr = (Rn.to_quaternion().inverted() @ wq).to_euler('XYZ'); lo = pr.inverted() @ (goal - hp)
            p[nm] = P(loc=tuple(lo), rot=(math.degrees(lr.x), math.degrees(lr.y), math.degrees(lr.z)), s=tuple(1 / max(0.2, x) for x in sc))
        sw = bump(t, 0.72, 0.80, 0.90) - 0.5 * bump(t, 0.84, 0.90, 0.98); p['cap2'] = P(rot=(-60 * a + 20 * sw, 0, 0)); p['cap3'] = P(rot=(-20 * a + 26 * sw, -30 * a, 0)); p['pom'] = P(rot=(34 * sw, -20 * a, 0))
        follow(m, p, 'lid', 'handR'); pos, _q = world_of(m, p, 'lid'); q = _q.to_quaternion(); c = V((shut[0].x, shut[0].y, shut[0].z - 0.42)); l0 = pos.lerp(c, fly) + V((0, 0.0, 1.5 * math.sin(math.pi * min(1, fly)) + 0.10 * bump(t, 0.735, 0.77, 0.81)))
        e = q.slerp(shut[1], seg(t, 0.2, 0.66)).to_euler('XYZ'); d = l0 - lidhome; tilt = 5 * bump(t, 0.735, 0.77, 0.81); p['lid'] = P(loc=tuple(d), rot=(math.degrees(e.x) + tilt, math.degrees(e.y), math.degrees(e.z)), s=1 + (1 / LS * 1.0 - 1) * seg(t, 0.4, 0.7))
        return p

    if DEBUG:
        q = attack(0.46); print('MONDBG lid', [tuple(round(x, 2) for x in world_of(m, q, b)[0]) for b in ('handR', 'lid')], q['lid'][3:6])
    m.airborne = set()
    m.clip('idle', 3.6, idle, True); m.clip('move', 1.4, move, True); m.clip('attack', 0.62, attack, False); m.clip('hit', 0.36, hit, False)
    m.clip('death', 2.0, death, False); m.clip('cast', 1.6, cast, True); m.clip('rage', 1.2, rage, True)

