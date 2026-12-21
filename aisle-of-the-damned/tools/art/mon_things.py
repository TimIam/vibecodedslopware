"""Plants, elementals and constructs (see monsters.py): turnip, sporeling, treant, golem, clockwork,
frostling, wisp, dustling. The game camera sits at (+X, -Y, up), so props go on the front and the model's left."""
import math
from monlib_b import *
from monlib import _rotm, _align

# ------------------------------------------------------------------ helpers

def blade(m, pts, widths, thick, col, bone=None, side=(1, 0, 0), mat='matte', thr=40, fuse=None):
    """Leaf / flame tongue / shard: a diamond cross-section swept along pts. widths are half-widths along
    `side`; a width of 0 closes the blade to a point."""
    pts = [V(p) for p in pts]
    side = V(side).normalized()
    wmax = max(widths) or 1
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(pts):
        w = widths[i]
        tan = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        s = side - tan * side.dot(tan)
        if s.length < 1e-5:
            s = tan.orthogonal()
        s.normalize()
        n = tan.cross(s)
        t = thick * (0.4 + 0.6 * w / wmax)
        if w <= 1e-6:
            rings.append([bm.verts.new(p)])
        else:
            rings.append([bm.verts.new(p + s * w), bm.verts.new(p + n * t), bm.verts.new(p - s * w), bm.verts.new(p - n * t)])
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
    return m._add(bm, col, bone, mat, fuse, thr)


def on_ell(c, r, u):
    """Point and outward normal on an ellipsoid (centre c, radii r) along direction u."""
    u = V(u).normalized()
    p = Vector((c[0] + r[0] * u.x, c[1] + r[1] * u.y, c[2] + r[2] * u.z))
    n = Vector((u.x / r[0], u.y / r[1], u.z / r[2])).normalized()
    return p, n


def sticker(m, p, n, r, col, col2, bone, th=0.012):
    """Round produce sticker lying on a surface (p, normal n) with a coloured centre."""
    p, n = V(p), V(n).normalized()
    m.cyl(p - n * th, p + n * th, r, col, bone, n=10)
    m.cyl(p + n * th * 0.5, p + n * th * 1.6, r * 0.55, col2, bone, n=8)


def crystal(m, p0, p1, r, col, bone, n=5, mat='gloss', waist=0.3, base=0.45, tw=0.0, mid=(0.82, 0.7)):
    """Faceted crystal from p0 to its point p1: thin base, widest at `waist` of its length."""
    p0, p1 = V(p0), V(p1)
    L = (p1 - p0).length
    return m.lathe([(0, 0), (r * base, 0.0), (r, L * waist), (r * mid[0], L * mid[1]), (0, L)], col, bone, base=p0, axis=p1 - p0,
                   n=n, mat=mat, thr=30, rot=(0, 0, tw))


def orb(m, c, r, col, bone, mat='matte', n=8, squash=1.0):
    """Cheap smooth ball (64 triangles at n=8)."""
    prof = [(0, -r * squash)] + [(r * math.cos(math.radians(a)), r * squash * math.sin(math.radians(a))) for a in (-54, -18, 18, 54)] + [(0, r * squash)]
    return m.lathe(prof, col, bone, base=V(c), axis=(0, 0, 1), n=n, thr=180, mat=mat)


def prof_r(prof, z):
    """Radius of a lathe profile [(r, z), ...] at height z."""
    for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
        if z1 > z0 and z0 <= z <= z1:
            return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
    return prof[-1][0]


def fall_apart(m, targets, dur=1.2, wobble=None, extra=None):
    """Death clip for constructs: every listed bone flies to a final WORLD pivot position and WORLD rotation.
    targets: {bone: ((x, y, z), (rx, ry, rz), delay)}; bones not listed ride their parent. Works out the
    local pose through the hierarchy, so a child of a tumbling parent still lands where it is told to."""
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
    fin = {}       # bone -> (world pos, world rot matrix)
    local = {}     # bone -> (loc, euler deg)
    for b in order:
        hd, par = m.bones[b]
        if par is None:
            fin[b] = (hd.copy(), Matrix.Identity(3)); continue
        pp, pr = fin[par]
        rest = hd - m.bones[par][0]
        if b in targets:
            pos, rot, _ = targets[b]
            wr = _rotm(rot)
            lr = pr.inverted() @ wr
            loc = pr.inverted() @ (V(pos) - pp) - rest
            e = lr.to_euler('XYZ')
            local[b] = (loc, (math.degrees(e.x), math.degrees(e.y), math.degrees(e.z)))
            fin[b] = (V(pos), wr)
        else:
            fin[b] = (pp + pr @ rest, pr)

    def fn(t):
        p = {}
        for b, (loc, e) in local.items():
            d = targets[b][2]
            a = seg(t, 0.1 + d, 0.55 + d)
            g = a * a                                   # gravity on the way down, level slide sideways
            hop = bump(t, 0.56 + d, 0.64 + d, 0.76 + d) * 0.035 * m.size
            p[b] = P(loc=(loc.x * a, loc.y * a, loc.z * g + hop), rot=(e[0] * a, e[1] * a, e[2] * a))
        if wobble:
            k = bump(t, 0.0, 0.08, 0.2)
            p = merge(p, {wobble: P(rot=(-6 * k, 0, 5 * k), loc=(0, 0, 0.03 * m.size * k))})
        if extra:
            p = merge(p, extra(t))
        return p
    m.clip('death', dur, fn, False)


def plant(m, stride, depth, toe, heel=0.0, legs=(('legL', 0), ('legR', 0.5))):
    """Walk-cycle fix for stubby biped legs: lift each leg by exactly what its toe (or heel) would dip under
    the floor as it swings about the hip. depth = hip pivot height, toe / heel = reach in front / behind."""
    def dip(reach, th):
        r = math.hypot(reach, depth); f0 = math.atan2(depth, reach)
        return max(0.0, r * (math.sin(min(math.pi / 2, f0 + th)) - math.sin(f0)))

    def fn(t):
        p = {}
        for leg, ph in legs:
            th = math.radians(stride * sn(t, ph))
            p[leg] = P(loc=(0, 0, max(dip(toe, th), dip(heel, -th) if heel else 0.0)))
        return p
    m.layer('move', fn)


def slam_feet(m, legs=('legL', 'legR')):
    """Keep the feet on the floor through the stock 'slam': undo its crouch and hold the legs upright."""
    def fn(t):
        w = bump(t, 0.0, 0.3, 0.45); k = bump(t, 0.3, 0.5, 1.0)
        p = {'body': P(loc=(0, 0, 0.06 * m.size * k))}
        for leg in legs:
            p[leg] = P(rot=(14 * w - 24 * k, 0, 0))
        return p
    m.layer('attack', fn)


# ------------------------------------------------------------------ mon_turnip
# Angry walking turnip: the root is the head, a wild shock of leaves held by a produce rubber band,
# stubby root limbs, glowing scowl, price tag flapping off the band.

@model('mon_turnip', tris=8000, size=1.3)
def mon_turnip(m):
    b(m)
    TOP = C('#a552a6'); BOT = C('#efe2c2'); RT = C('#d3b98c'); LEAF = C('#4c9a3a'); BANDC = C('#2f7fd0'); GUM = C('#4a1626'); T_W = C('#f7efd6'); TAG = C('#f4e9b0'); YEL = C('#ffd23a')
    m.keep_col(BOT, RT, LEAF, BANDC, T_W, TAG, YEL); m.dirt = (C('#6b4a2e'), 0.3, 0.6); m.alias = {'srfw_bone': 'srfw_skin', 'srfw_cloth': 'srfw_paper'}; SK = 'srfw_skin'
    m.bone('body', (0, 0.02, 0.36)); m.bone('jaw', (0, 0.05, 0.52), 'body')
    stumps(m, (0.18, 0.02, 0.36), (0.22, -0.05, 0.22), (0.23, 0.02, 0.1), 0.13, 0.08)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, (sx * 0.42, 0.0, 0.62), 'body'); m.bone('fore' + nm, (sx * 0.62, -0.06, 0.48), 'arm' + nm)
    TP = V((0, 0.05, 1.06)); m.bone('band', TP, 'body'); m.bone('tag', TP + V((0.11, -0.09, 0.05)), 'band')
    for nm, d in (('leafA', (0, -0.3, 1)), ('leafB', (0.8, 0.4, 1)), ('leafC', (-0.8, 0.4, 1))):
        m.bone(nm, TP + V((0, 0, 0.1)) + V(d) * 0.05, 'band'); m.bone(nm + '2', TP + V((0, 0, 0.1)) + V(d).normalized() * 0.3, nm)
    g = m.group('root', voxel=0.0155, tris=3000, smooth=3, cavity=0.42)
    m.lathe([(0, 0.18), (0.13, 0.22), (0.3, 0.34), (0.425, 0.52), (0.465, 0.7), (0.43, 0.88), (0.32, 1.0), (0.17, 1.06), (0.1, 1.1), (0, 1.12)], TOP, 'body', n=26, fuse=g, mat=SK, thr=180)
    m.tube([(0, 0.05, 0.3), (0.02, 0.12, 0.17), (-0.01, 0.22, 0.12), (0.03, 0.33, 0.16)], [0.12, 0.06, 0.03, 0.008], BOT, 'body', fuse=g, mat=SK, n=8)          # tap root for a tail
    m.cap((-0.05, -0.4, 0.8), (-0.28, -0.32, 0.885), 0.07, 0.055, TOP, 'body', fuse=g, mat=SK); m.cap((0.05, -0.4, 0.8), (0.28, -0.32, 0.885), 0.07, 0.055, TOP, 'body', fuse=g, mat=SK)
    m.ell((0, -0.47, 0.7), (0.06, 0.055, 0.05), TOP, 'body', fuse=g, mat=SK, sub=1)
    m.cap((-0.2, -0.36, 0.43), (0.2, -0.36, 0.43), 0.075, 0.075, BOT, 'jaw', fuse=g, mat=SK)                                        # underbite
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.ell((sx * 0.27, -0.33, 0.62), (0.085, 0.07, 0.07), TOP, 'body', fuse=g, mat=SK, sub=1)
        m.tube([(sx * 0.38, 0.0, 0.64), (sx * 0.52, -0.01, 0.58), (sx * 0.63, -0.06, 0.47), (sx * 0.66, -0.17, 0.4)], [0.08, 0.062, 0.06, 0.055], RT, fuse=g, mat=SK, n=8, bones=['body', 'arm' + nm, 'fore' + nm, 'fore' + nm])
        for k, (dx, dz) in enumerate(((-0.07, 0.03), (0.0, 0.05), (0.075, 0.03), (0.02, -0.07))):
            m.tube([(sx * 0.66, -0.19, 0.39), (sx * (0.665 + dx), -0.27, 0.39 + dz * 0.6), (sx * (0.67 + dx * 1.5), -0.34, 0.34 + dz)], [0.034, 0.025, 0.008], RT, 'fore' + nm, fuse=g, mat=SK, n=6, sub=1)
        m.tube([(sx * 0.18, 0.02, 0.38), (sx * 0.22, -0.04, 0.23), (sx * 0.23, 0.0, 0.11)], [0.11, 0.085, 0.08], RT, fuse=g, mat=SK, n=8, bones=['leg' + nm, 'shin' + nm, 'foot' + nm])
        for ax, ay, L_ in ((-0.08, -0.17, 1), (0.01, -0.21, 1), (0.1, -0.15, 1), (0.02, 0.12, 0.8)):
            m.tube([(sx * 0.23, 0.0, 0.085), (sx * (0.23 + ax * 0.65), ay * 0.6, 0.05), (sx * (0.23 + ax * 1.15), ay * L_, 0.018)], [0.062, 0.04, 0.012], RT, 'foot' + nm, fuse=g, mat=SK, n=6, sub=1)
    m.sculpt(g, s_groove([(-0.27, -0.37, 0.575), (-0.12, -0.45, 0.535), (0, -0.47, 0.525), (0.12, -0.45, 0.535), (0.27, -0.37, 0.575)], 0.036, 0.055)); m.paint((0, -0.42, 0.54), (0.29, 0.12, 0.04), GUM, 1.0, 0.6, group=g)
    m.sculpt(g, s_groove([(-0.05, -0.48, 0.86), (-0.012, -0.47, 0.79)], 0.014, 0.02)); m.sculpt(g, s_groove([(0.05, -0.48, 0.86), (0.012, -0.47, 0.79)], 0.014, 0.02))
    m.sculpt(g, s_wrinkle((0, 0, 0.98), (0, 0, 1), 0.05, 0.011, 0.3)); m.sculpt(g, s_wrinkle((0, 0, 0.3), (0, 0, 1), 0.055, 0.012, 0.28, seed=8)); m.sculpt(g, s_ridge(7, 0.007, seed=5)); m.sculpt(g, s_lumps(3, 0.016))
    for x, y, z, s in ((0.33, -0.27, 0.8, 0.035), (-0.36, -0.2, 0.52, 0.03), (0.3, 0.3, 0.75, 0.045), (-0.2, 0.4, 0.8, 0.04)):
        m.sculpt(g, s_bulge((x, y, z), s, -0.018)); m.paint((x, y, z), s * 1.25, dark(RT, 0.6), 0.7, group=g)
    m.paint((0, 0, 0.36), (0.62, 0.62, 0.24), BOT, 0.95, 0.55, group=g); m.paint((0, 0, 1.12), (0.24, 0.24, 0.14), C('#6f8a3a'), 0.75, group=g); m.paint((0.1, -0.2, 0.98), (0.3, 0.25, 0.12), C('#bf6cbe'), 0.45, group=g)
    m.ell((0, -0.375, 0.535), (0.235, 0.075, 0.075), GUM, 'body', fuse=None, mat=SK, sub=2)
    # crooked teeth, both rows
    for i in range(8):
        u = -0.23 + 0.066 * i; y = -0.462 + 1.35 * u * u; lo = i % 2; z = 0.5 if lo else 0.578 + 0.5 * u * u
        m.bx((u, y, z), (0.052, 0.04, 0.062 + 0.02 * ((i * 5) % 3 == 0)), T_W, 'jaw' if lo else 'body', rot=(0, (-1) ** i * 7, -u * 95), mat='srfw_bone', bevel=0.013, taper=(0.72, 0.8) if lo else (1.15, 1))
    for sx in (1, -1):
        eyeball(m, (sx * 0.155, -0.385, 0.735), 0.077, (sx * 0.24, -1, 0.3), 'body', glow='#ffe04a', lid=dark(TOP, 0.7), lid_ang=sx * 20, lid_drop=0.36, lidmat=SK, bag=0.12); rivet(m, (sx * 0.15, -0.457, 0.748), (sx * 0.12, -1, 0.25), 0.027, BLACK, 'body', mat=SK, k=8)
    # ---- leaves: seven, one bitten, one yellowing
    for i, (a, el, L_, w, bn, c) in enumerate(((-100, 74, 0.72, 0.15, 'leafA', C('#5aa840')), (-30, 58, 0.78, 0.16, 'leafB', light(LEAF, 0.08)), (35, 64, 0.84, 0.16, 'leafB', dark(LEAF, 0.85)), (95, 66, 0.86, 0.16, 'leafC', LEAF), (152, 60, 0.8, 0.155, 'leafC', C('#a8a83a')), (212, 58, 0.76, 0.16, 'leafC', light(LEAF, 0.05)), (40, 86, 0.9, 0.14, 'leafA', C('#6fb84a')))):
        d = V((math.cos(rad(a)) * math.cos(rad(el)), math.sin(rad(a)) * math.cos(rad(el)), math.sin(rad(el)))); sd = V((-math.sin(rad(a)), math.cos(rad(a)), 0)); leaf3(m, TP + V((0, 0, 0.0)) + V((d.x, d.y, 0)) * 0.09, d, sd, L_, w, c, [bn, bn + '2'], curl=0.62 if i < 6 else 0.2, wave=0.026, seed=i, rib=C('#c9d58a'), stalk=0.24, notch=0.12 if i % 2 else 0.0, nu=6, nv=7)
    for z, k in ((0.1, 0.0), (0.135, 8.0)):
        m.torus(TP + V((0, 0, z)), 0.088, 0.02, BANDC, 'band', rot=(6 - k, k, 0), mat='srfw_paper', n=14, m=5)
    tagcard(m, TP + V((0.1, -0.075, 0.12)), 'tag', d=(0.35, -0.5, -0.75), side=(1, 0.5, 0.1), s=1.55)
    m.stud('root', (0.05, 0, 0.8), (1, -0.62, 0.35), lambda p, n: burst(m, p, n, 0.088, YEL, C('#d83a2a'), 'body'))

    lf = lambda t, k=1.0, f=2, bk=0.0: {x: R(bk * 0.4 + k * 4 * sn(t * f, p_), k * 4 * sn(t * f, p_ + 0.2), 0) for x, p_ in (('leafA', 0.0), ('leafB', 0.1), ('leafC', 0.2))} | {x + '2': R(bk + k * 9 * sn(t * f, p_ - 0.16), k * 7 * sn(t * f, p_), 0) for x, p_ in (('leafA', 0.0), ('leafB', 0.1), ('leafC', 0.2))}
    m.clip('idle', 2.2, lambda t: legs(m, merge({'body': T(0.01 * sn(t), 0, -0.014 + 0.014 * sn(t * 2), 0, 2.5 * sn(t), 0), 'jaw': R(3 + 3 * sn(t * 2, 0.2) - 8 * bump(t, 0.6, 0.64, 0.7) - 8 * bump(t, 0.7, 0.74, 0.8), 0, 0), 'armL': R(6 * sn(t * 2, 0.1), 0, 0), 'armR': R(6 * sn(t * 2, 0.2), 0, 0), 'foreL': R(-10, 0, 8 * sn(t * 2)), 'foreR': R(-10, 0, -8 * sn(t * 2)), 'tag': R(6 * sn(t * 2), 8 * sn(t), 0)}, lf(t, 0.7, 2))), True)
    gait(m, dur=0.5, step=0.6, lift=0.12, stance=0.48, bob=0.045, crouch=0.035, sway=0.035, lean=8, roll=9, yaw=12, arm=34, fore=14, bend=8, heel=14, toe=26, extra=lambda t: merge(lf(t, 1.0, 2, -12), {'jaw': R(8 + 6 * sn(t * 2, 0.3), 0, 0), 'tag': R(-20 + 22 * sn(t * 2), 14 * sn(t), 0)}))
    WIND = {'body': T(0, 0.12, 0.0, -26, 0, 0), 'jaw': R(24, 0, 0), 'armL': R(-70, -40, 0), 'armR': R(-70, 40, 0), 'leafA2': R(20, 0, 0), 'leafB2': R(20, 0, 0), 'leafC2': R(20, 0, 0)}
    HIT = {'body': T(0, -0.26, -0.08, 34, 0, 0), 'jaw': R(-9, 0, 0), 'armL': R(30, -20, 0), 'armR': R(30, 20, 0), 'leafA2': R(-46, 0, 0), 'leafB2': R(-46, 0, 0), 'leafC2': R(-46, 0, 0), '@L': T(0, -0.1, 0), '@R': T(0, 0.08, 0, 22), 'tag': R(-60, 0, 0)}
    m.clip('attack', 0.58, lambda t: legs(m, seq(t, [(0, {}), (0.28, WIND, 'o'), (0.43, HIT, 'I'), (0.56, {**HIT, 'leafA2': R(40, 0, 0), 'leafB2': R(40, 0, 0), 'leafC2': R(40, 0, 0)}, 'o'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.25, {'body': T(0, 0.08, -0.03, -16, -8, 10), 'jaw': R(18, 0, 0), 'armL': R(-50, -30, 0), 'armR': R(-50, 30, 0), 'leafA': R(-20, 0, 0), 'leafB': R(-20, 0, 0), 'leafC': R(-20, 0, 0), 'leafA2': R(-30, 0, 0), 'leafB2': R(-30, 0, 0), 'leafC2': R(-30, 0, 0), 'tag': R(-50, 0, 0)}, 'o'), (0.6, {'leafA2': R(18, 0, 0), 'leafB2': R(18, 0, 0), 'leafC2': R(18, 0, 0)}), (1, {})])), False)
    # death: rocks back, over it goes, roots in the air, and every leaf wilts at once
    WL = {'leafA': R(-24, 0, 0), 'leafB': R(10, 34, 0), 'leafC': R(10, -34, 0), 'leafA2': R(-50, 0, 0), 'leafB2': R(14, 44, 0), 'leafC2': R(14, -44, 0)}
    LY = {'body': T(0, 0.3, 0.06, -84, 0, 0), 'jaw': R(16, 0, 0), 'armL': R(-20, -20, 0), 'armR': R(-20, 20, 0), 'legL': R(-14, -14, 0), 'legR': R(-8, 14, 0), 'tag': R(-30, 0, 0)}
    m.clip('death', 1.1, lambda t: seq(t, [(0, {}), (0.12, {'body': T(0, -0.03, 0.02, 12, 0, 0), 'jaw': R(20, 0, 0), 'armL': R(-80, -50, 0), 'armR': R(-80, 50, 0)}, 'o'), (0.42, {**LY, 'legL': R(-30, -10, 0), 'legR': R(-30, 10, 0), 'shinL': R(20, 0, 0)}, 'I'), (0.5, {**LY, 'body': T(0, 0.3, 0.06, -96, 6, 0), 'legL': R(-44, -10, 0), 'shinR': R(30, 0, 0)}), (0.6, {**LY, 'body': T(0, 0.3, 0.06, -78, -4, 0), 'legR': R(-40, 10, 0), 'shinL': R(34, 0, 0)}), (0.7, LY), (0.9, {**LY, **WL}, 'o'), (1, {**LY, **WL})]), False)


# ------------------------------------------------------------------ mon_golem
# Pallet golem: a walking stack of shipping crates. Wide chest crate, crate fists, small crate head,
# a pallet strapped to its back, stretch-wrap round the middle and a glowing core in the gap.

def crate(m, c, size, bone, rot=None, wood=None, frame=None, courses=3, bevel=0.016, lid=True):
    """Framed plank crate: stepped plank courses, four corner posts, lid and base boards."""
    M = Model._M(c, rot)
    sx, sy, sz = size
    t = min(size) * 0.13
    h = (sz - t) / courses
    for k in range(courses):
        ins = t * (0.55 + 0.3 * (k % 2))
        m.box(M @ V((0, 0, -sz / 2 + t / 2 + h * (k + 0.5))), (sx - ins, sy - ins, h + 0.004), light(wood, 0.1 * (k % 2)) if k % 2 else wood,
              bone, rot=rot, bevel=bevel * 0.6)
    for ax in (1, -1):
        for ay in (1, -1):
            m.box(M @ V((ax * (sx / 2 - t * 0.6), ay * (sy / 2 - t * 0.6), 0)), (t * 1.2, t * 1.2, sz - 0.01), frame, bone, rot=rot, bevel=bevel)
    if lid:
        m.box(M @ V((0, 0, sz / 2 - t * 0.3)), (sx + 0.02, sy + 0.02, t * 0.75), frame, bone, rot=rot, bevel=bevel)
    m.box(M @ V((0, 0, -sz / 2 + t * 0.3)), (sx + 0.02, sy + 0.02, t * 0.75), frame, bone, rot=rot, bevel=bevel)


@model('mon_golem', tris=9000, size=2.2)
def mon_golem(m):
    b(m)
    WD = C('#b98a52'); FRM = C('#74502f'); STRAP = C('#e07a2a'); STEEL = C('#8d97a3'); INK = C('#b0261e'); LAB = C('#f1ead6'); OR = C('#f08a24'); STR = C('#e2bd62'); CORE = C('#ffb13a')
    m.keep_col(STRAP, STEEL, INK, LAB, OR, STR); m.alias = {'srfw_iron': 'srfw_iron', 'srfw_thatch': 'srfw_timber', 'srfw_cloth': 'srfw_paper', 'srfw_leaf': 'srfw_paper'}; m.dirt = (C('#4a3a28'), 0.3, 0.45)
    m.bone('body', (0, 0.02, 0.8)); m.bone('chest', (0, 0.04, 1.04), 'body'); m.bone('core', (0, -0.16, 1.4), 'chest'); m.bone('head', (0, -0.04, 1.78), 'chest'); m.bone('flap', (0, 0.2, 2.26), 'head'); m.bone('pallet', (0, 0.4, 1.3), 'chest')
    stumps(m, (0.25, 0.03, 0.76), (0.29, -0.06, 0.52), (0.31, 0.03, 0.3), 0.2, 0.2)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, (sx * 0.58, 0.02, 1.62), 'chest'); m.bone('fist' + nm, (sx * 0.8, -0.02, 1.2), 'arm' + nm)
    # ---- hips and legs
    crate3(m, (0, 0.03, 0.9), (0.6, 0.46, 0.27), 'body', wood=dark(WD, 0.88), courses=2, seed=3, lid=False)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.cone((sx * 0.25, 0.03, 0.8), (sx * 0.29, -0.05, 0.52), 0.085, 0.075, STEEL, 'leg' + nm, n=8, mat='srfw_iron'); m.cone((sx * 0.29, -0.05, 0.53), (sx * 0.31, 0.02, 0.3), 0.075, 0.09, dark(STEEL, 0.8), 'shin' + nm, n=8, mat='srfw_iron')
        for k in range(3):
            m.torus(V((sx * 0.25, 0.03, 0.76)).lerp(V((sx * 0.29, -0.05, 0.52)), 0.25 + 0.3 * k), 0.09, 0.018, dark(STEEL, 0.65), 'leg' + nm, rot=(-16, sx * -9, 0), mat='srfw_iron', n=9, m=4)
        crate3(m, (sx * 0.32, -0.02, 0.18), (0.42, 0.5, 0.34), 'foot' + nm, rot=(0, 0, sx * 8), wood=dark(WD, 0.92), courses=2, seed=11 + sx, nails=True)
        straw(m, (sx * 0.31, 0.02, 0.35), (sx * 0.2, -0.3, 1), 7, 0.17, 'foot' + nm, spread=1.0, seed=60 + sx, r=0.012)
    # ---- the chest: middle boards stove in, straw and light coming out
    F = crate3(m, (0, 0.04, 1.4), (1.0, 0.62, 0.7), 'chest', wood=WD, courses=4, seed=21, skip=(1, 2), depth=0.07, post=0.095, crisp=True)
    for z, L0, L1, r0, r1 in ((1.31, 0.26, 0.2, 6, -9), (1.49, 0.2, 0.27, -7, 5)):
        for sx, L_, rr in ((-1, L0, r0), (1, L1, r1)):
            m.bx((sx * (0.47 - L_ / 2), -0.262, z), (L_, 0.032, 0.155), mix(WD, C('#e0b878'), 0.25), 'chest', rot=(0, rr, sx * -9), bevel=0.01, taper=(0.72, 1)); m.cone((sx * (0.47 - L_ + 0.02), -0.275, z + 0.04), (sx * (0.47 - L_ - 0.09), -0.3, z + 0.02), 0.03, 0.002, C('#e8cc98'), 'chest', n=4, mat='srfw_timber')
        for y in (0.04,):
            for sx in (1, -1):
                m.bx((sx * 0.478, y, z), (0.034, 0.5, 0.155), mix(WD, C('#8d6238'), 0.2), 'chest', bevel=0.01)
        m.bx((0, 0.34, z), (0.86, 0.034, 0.155), WD, 'chest', bevel=0.01)
    m.ball((0, -0.17, 1.4), 0.16, CORE, 'core', mat='glow', sub=2)
    for i in range(12):
        a = math.tau * i / 12; p = V((0.19 * math.cos(a), -0.2, 1.4 + 0.15 * math.sin(a))); straw(m, p, (math.cos(a), -0.9, math.sin(a) * 0.9 - 0.15), 6, 0.2, 'chest', spread=0.7, seed=80 + i, r=0.012, bend=0.45)
    # stencils: this way up (it is not) and a cracked glass
    fy = -0.284
    for x in (0.27, 0.38):
        m.bx((x, fy, 1.69), (0.034, 0.012, 0.07), INK, 'chest', mat='srfw_paper', bevel=0.0); m.fin([(x - 0.042, fy, 1.665), (x + 0.042, fy, 1.665), (x, fy, 1.605)], 0.012, INK, 'chest', mat='srfw_paper')
    m.bx((0.325, fy, 1.592), (0.15, 0.012, 0.014), INK, 'chest', mat='srfw_paper', bevel=0.0); m.fin([(-0.36, fy, 1.72), (-0.26, fy, 1.72), (-0.285, fy, 1.655), (-0.335, fy, 1.655)], 0.012, INK, 'chest', mat='srfw_paper'); m.bx((-0.31, fy, 1.632), (0.018, 0.012, 0.05), INK, 'chest', mat='srfw_paper', bevel=0.0); m.bx((-0.31, fy, 1.604), (0.08, 0.012, 0.014), INK, 'chest', mat='srfw_paper', bevel=0.0)
    m.bx((0.3, -0.29, 1.135), (0.26, 0.012, 0.12), LAB, 'chest', rot=(0, 5, 0), mat='srfw_paper', bevel=0.0)
    for k in range(7):
        m.bx((0.21 + 0.028 * k, -0.299, 1.122 - 0.0025 * k), (0.011 + 0.007 * (k % 2), 0.008, 0.06), C('#2a2530'), 'chest', rot=(0, 5, 0), mat='srfw_paper', bevel=0.0)
    m.bx((0.3, -0.299, 1.174), (0.2, 0.008, 0.02), INK, 'chest', rot=(0, 5, 0), mat='srfw_paper', bevel=0.0)
    # cargo straps with a ratchet
    for x, tl in ((-0.17, 4), (0.17, -4)):
        for (c, s) in (((x, 0.04, 1.785), (0.075, 0.68, 0.014)), ((x, 0.375, 1.4), (0.075, 0.014, 0.76))):
            m.bx(c, s, STRAP, 'chest', mat='srfw_cloth', bevel=0.0)
    # ---- head
    crate3(m, (0, -0.1, 2.0), (0.56, 0.5, 0.45), 'head', wood=light(WD, 0.1), courses=3, seed=31, lid=False, gap=0.055, depth=0.06, post=0.07, crisp=True)
    for sx in (1, -1):
        m.bx((sx * 0.115, -0.338, 2.085), (0.115, 0.02, 0.05), CORE, 'head', mat='glow', bevel=0.0)
        m.bx((sx * 0.12, -0.358, 2.15), (0.2, 0.05, 0.05), FRM, 'head', rot=(0, sx * 17, 0), bevel=0.012); rivet(m, (sx * 0.12, -0.384, 2.15), (0, -1, 0), 0.012, STEEL, 'head', k=5)
    for i in range(7):                                                       # nails for teeth
        x = -0.165 + 0.055 * i; up_ = i % 2; z = 1.925 if up_ else 1.905; m.cone((x, -0.345, z - 0.03 * (1 if up_ else -1)), (x, -0.35, z + 0.036 * (1 if up_ else -1)), 0.012, 0.002, C('#c9ccd2'), 'head', n=4, mat='srfw_iron')
    straw(m, (0, -0.1, 2.22), (0, -0.2, 1), 22, 0.22, 'head', spread=1.7, seed=5, r=0.012, bend=0.5)
    for i in range(3):                                                       # the lid, hinged at the back, never quite shut
        m.bx(V((0, 0.2, 2.26)) + Euler((rad(-11), rad(4), 0)).to_matrix() @ V((0, -0.09 - 0.185 * i, 0.03)), (0.64 - 0.01 * i, 0.175, 0.038), mix(WD, C('#e6c388'), 0.2 + 0.2 * i), 'flap', rot=(-11, 4, 0), bevel=0.012)
    for sx in (1, -1):
        m.bx(V((0, 0.2, 2.26)) + Euler((rad(-11), rad(4), 0)).to_matrix() @ V((sx * 0.21, -0.27, 0.065)), (0.075, 0.56, 0.034), FRM, 'flap', rot=(-11, 4, 0), bevel=0.01)
    # ---- arms
    crate3(m, (-0.77, 0.02, 1.52), (0.38, 0.44, 0.42), 'armR', rot=(0, 7, 0), wood=dark(WD, 0.95), courses=2, seed=41); Fo = crate3(m, (0.78, 0.02, 1.5), (0.42, 0.46, 0.36), 'armL', rot=(0, -7, 0), wood=WD, courses=2, seed=42, lid=False)
    for x, y, z in ((-0.1, -0.12, 0.17), (0.09, -0.12, 0.18), (-0.02, 0.03, 0.22), (0.12, 0.09, 0.17), (-0.12, 0.12, 0.17)):
        o = Fo.p(x, y, z); m.ball(o, 0.098, mix(OR, C('#ffb03a'), abs(x) * 3), 'armL', mat='srfw_paper', sub=1); rivet(m, o + V((0.02, -0.02, 0.09)), (0.2, -0.2, 1), 0.014, C('#4a7a34'), 'armL', mat='srfw_paper', k=5)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.cone((sx * 0.78, 0.0, 1.32), (sx * 0.81, -0.05, 1.08), 0.075, 0.085, STEEL, 'arm' + nm, n=8, mat='srfw_iron')
        for k in range(2):
            m.torus((sx * (0.785 + 0.01 * k), -0.01 - 0.02 * k, 1.25 - 0.1 * k), 0.088, 0.02, dark(STEEL, 0.65), 'arm' + nm, rot=(-10, -sx * 6, 0), mat='srfw_iron', n=9, m=4)
        crate3(m, (sx * 0.83, -0.08, 0.84), (0.52, 0.55, 0.52), 'fist' + nm, rot=(0, -sx * 4, sx * 6), wood=mix(WD, C('#d8a866'), 0.3), courses=3, seed=50 + sx, post=0.085)
        for (c, s) in (((sx * 0.83, -0.08, 0.84), (0.556, 0.075, 0.57)), ((sx * 0.83, -0.08, 0.84), (0.075, 0.59, 0.57))):
            m.bx(c, s, STEEL if s[1] < 0.1 else STRAP, 'fist' + nm, rot=(0, -sx * 4, sx * 6), mat='srfw_iron' if s[1] < 0.1 else 'srfw_cloth', bevel=0.0)
    # ---- the pallet it came on
    PF = Fr((0, 0.52, 1.6), (-9, 0, 0))
    for k in range(5):
        m.bx(PF.p(0.01 * (-1) ** k, 0.06, -0.52 + 0.26 * k), (1.26 - 0.02 * (k % 3), 0.034, 0.185), mix(WD, C('#e0c08a'), 0.15 + 0.13 * (k % 3)), 'pallet', rot=PF.R.to_4x4(), bevel=0.012, warp=0.008, seed=70 + k, soft=True)
    for x in (-0.55, 0, 0.55):
        m.bx(PF.p(x, 0, 0), (0.1, 0.09, 1.26), FRM, 'pallet', rot=PF.R.to_4x4(), bevel=0.014)
    for z in (-0.52, 0.52):
        m.bx(PF.p(0, -0.055, z), (1.24, 0.03, 0.14), WD, 'pallet', rot=PF.R.to_4x4(), bevel=0.01)

    core = lambda t, k=0.1, f=2: {'core': P(s=1 + k * sn(t * f))}
    m.clip('idle', 2.6, lambda t: legs(m, merge({'body': T(0, 0, -0.01 + 0.01 * sn(t * 2), 0, 0, 0), 'chest': R(1.5 * sn(t * 2, 0.1), 0, 3 * sn(t)), 'head': R(0, 0, 14 * (seg(t, 0.1, 0.2) - seg(t, 0.45, 0.55)) - 10 * (seg(t, 0.6, 0.7) - seg(t, 0.9, 1.0))), 'flap': R(-3 * abs(sn(t * 2)) - 22 * bump(t, 0.2, 0.25, 0.32), 0, 0),
        'armL': R(2 * sn(t * 2, 0.2), 0, 0), 'armR': R(2 * sn(t * 2, 0.3), 0, 0), 'fistL': R(3 * sn(t, 0.3), 0, 4 * sn(t)), 'fistR': R(3 * sn(t, 0.1), 0, -4 * sn(t, 0.4)), 'pallet': R(1 * sn(t * 2, 0.2), 0, 0)}, core(t))), True)
    gait(m, dur=0.96, step=0.95, lift=0.14, stance=0.58, bob=0.055, crouch=0.07, sway=0.07, lean=5, roll=6, yaw=9, arm=22, fore=8, bend=2, foreL='fistL', foreR='fistR', heel=8, toe=13, head=0.9,
         extra=lambda t: merge({'flap': R(-16 * max(0, sn(t * 2, 0.1)) - 2, 0, 0), 'pallet': R(3 * sn(t * 2, 0.15), 0, 2 * sn(t))}, core(t, 0.14, 2)))
    WIND = {'body': T(0, 0.1, 0.0, -12, 0, 0), 'chest': R(-16, 0, 0), 'head': R(8, 0, 0), 'flap': R(-34, 0, 0), 'armL': R(-128, -10, 0), 'fistL': R(-30, 0, 0), 'armR': R(-128, 10, 0), 'fistR': R(-30, 0, 0), 'core': P(s=1.4)}
    HIT = {'body': T(0, -0.2, -0.14, 18, 0, 0), 'chest': R(16, 0, 0), 'head': R(-20, 0, 0), 'flap': R(4, 0, 0), 'armL': R(-44, 4, -6), 'fistL': R(10, 0, 0), 'armR': R(-44, -4, 6), 'fistR': R(10, 0, 0), 'core': P(s=1.1), 'pallet': R(8, 0, 0)}
    m.clip('attack', 0.62, lambda t: legs(m, seq(t, [(0, {}), (0.31, WIND, 'o'), (0.46, HIT, 'I'), (0.53, {**HIT, 'body': T(0, -0.2, -0.09, 15, 0, 0), 'flap': R(-40, 0, 0), 'pallet': R(-5, 0, 0)}, 'o'), (0.62, HIT, 's'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.22, {'body': T(0, 0.07, -0.03, -8, -3, 9), 'chest': R(-7, 0, 9), 'head': T(0, 0, 0.05, -10, 7, 8), 'flap': R(-62, 0, 0), 'core': P(s=1.3), 'armL': R(-12, -8, 0), 'armR': R(-18, 10, 0), 'fistL': R(-14, 0, 0), 'pallet': R(-6, 0, 0)}, 'o'), (0.6, {'flap': R(5, 0, 0)}), (1, {})])), False)
    # death: unpacked
    fall_apart(m, {
        'body': ((0.02, 0.1, 0.16), (0, 0, 14), 0.0), 'legL': ((0.42, -0.42, 0.1), (0, -88, 40), 0.03), 'shinL': ((0.72, -0.2, 0.1), (0, -88, -10), 0.05), 'footL': ((0.55, -0.12, 0.3), (0, 0, 24), 0.02),
        'legR': ((-0.35, -0.3, 0.1), (0, 88, -30), 0.05), 'shinR': ((-0.62, 0.1, 0.1), (0, 88, 20), 0.07), 'footR': ((-0.5, -0.3, 0.4), (90, 0, -14), 0.04),
        'chest': ((0.05, 0.14, 0.44), (7, -5, -12), 0.06), 'core': ((0.16, -0.86, 0.17), (0, 0, 60), 0.14), 'head': ((-0.42, -0.92, 0.3), (-88, 0, 35), 0.16), 'flap': ((-0.05, -1.35, 0.06), (-172, 0, 20), 0.2),
        'pallet': ((0, 1.0, 0.09), (-81, 0, 6), 0.1), 'armL': ((1.1, 0.3, 0.32), (0, 82, 30), 0.08), 'armR': ((-1.12, 0.35, 0.36), (0, -83, -20), 0.14), 'fistL': ((1.0, -0.62, 0.64), (0, 4, 40), 0.1), 'fistR': ((-1.02, -0.45, 0.3), (86, 0, -25), 0.18),
    }, dur=1.3, wobble='chest', extra=lambda t: {'core': P(s=(1 + 0.5 * bump(t, 0.02, 0.12, 0.3)) * max(0.35, 1 - 0.65 * seg(t, 0.55, 1.0)))})


# ------------------------------------------------------------------ mon_sporeling
# Mushroom creature: a big spotted red cap tipped back like a hat, a sleepy creepy face on the fat pale
# stalk, glowing gills under the rim and glowing spores circling it. Reduced-to-clear sticker on the cap.

@model('mon_sporeling', tris=6800, size=1.0)
def mon_sporeling(m):
    b(m)
    CAP = C('#c8372c'); CAPD = C('#7c1b24'); SPOT = C('#f6ead0'); STEM = C('#e6d3ae'); GILL = C('#e9b98c'); PUN = C('#5d7fa6'); GL = C('#9aff3c'); YEL = C('#ffd23a')
    m.keep_col(SPOT, STEM, GILL, PUN, YEL); m.dirt = (C('#6b5136'), 0.22, 0.55); m.alias = {'srfw_mushroom_gill': 'srfw_skin', 'srfw_cloth': 'srfw_paper'}
    m.bone('body', (0, 0.02, 0.24)); m.bone('cap', (0, 0.04, 0.66), 'body'); m.bone('spA', (0, 0.0, 0.75)); m.bone('spB', (0, 0.0, 0.6))
    stumps(m, (0.12, 0.02, 0.25), (0.135, -0.03, 0.16), (0.14, 0.01, 0.075), 0.09, 0.07)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, (sx * 0.23, 0.0, 0.45), 'body'); m.bone('fore' + nm, (sx * 0.36, -0.06, 0.36), 'arm' + nm)
    MG = 'srfw_mushroom_gill'
    g = m.group('stem', voxel=0.0125, tris=1700, smooth=4)
    m.lathe([(0, 0.17), (0.2, 0.18), (0.265, 0.28), (0.26, 0.42), (0.225, 0.56), (0.2, 0.7), (0, 0.75)], STEM, 'body', n=18, fuse=g, mat='srfw_skin', thr=180)
    m.ell((0, -0.225, 0.43), (0.055, 0.045, 0.045), STEM, 'body', fuse=g, mat='srfw_skin', sub=1)                       # nose
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.cap((sx * 0.045, -0.2, 0.555), (sx * 0.17, -0.165, 0.535), 0.034, 0.03, STEM, 'body', fuse=g, mat='srfw_skin')          # heavy brow
        m.tube([(sx * 0.2, 0, 0.47), (sx * 0.29, -0.02, 0.42), (sx * 0.36, -0.06, 0.355), (sx * 0.38, -0.13, 0.32)], [0.05, 0.05, 0.055, 0.05], STEM, fuse=g, mat='srfw_skin', n=8, bones=['body', 'arm' + nm, 'fore' + nm, 'fore' + nm])
        for k in (-1, 0, 1):
            m.ell((sx * 0.385 + k * 0.034, -0.17 - 0.012 * (1 - abs(k)), 0.31), (0.022, 0.034, 0.022), STEM, 'fore' + nm, fuse=g, mat='srfw_skin', sub=1)
        m.tube([(sx * 0.12, 0.02, 0.25), (sx * 0.135, -0.02, 0.16), (sx * 0.14, 0.0, 0.08)], [0.08, 0.072, 0.068], STEM, fuse=g, mat='srfw_skin', n=8, bones=['leg' + nm, 'shin' + nm, 'foot' + nm]); m.ell((sx * 0.145, -0.05, 0.048), (0.075, 0.105, 0.048), STEM, 'foot' + nm, rot=(0, 0, sx * 14), fuse=g, mat='srfw_skin')
    m.sculpt(g, s_ridge(12, 0.006, seed=4)); m.sculpt(g, s_wrinkle((0, -0.2, 0.33), (0, 0, 1), 0.045, 0.008, 0.16)); m.sculpt(g, s_groove([(-0.085, -0.25, 0.345), (-0.03, -0.27, 0.36), (0.04, -0.27, 0.352), (0.09, -0.25, 0.375)], 0.012, 0.02))
    m.paint((0, -0.26, 0.357), (0.115, 0.06, 0.02), C('#5a2c2a'), 0.9, group=g); m.paint((0, 0, 0.75), (0.3, 0.3, 0.14), C('#a98c72'), 0.7, group=g); m.paint((0, -0.27, 0.43), (0.06, 0.04, 0.05), C('#d99880'), 0.6, group=g)
    for sx in (1, -1):
        eyeball(m, (sx * 0.09, -0.2, 0.485), 0.052, (sx * 0.2, -1, 0.3), 'body', glow=GL, lid=dark(STEM, 0.72), lid_ang=sx * 10, lid_drop=0.46, lidmat='srfw_skin', bag=0.14); rivet(m, (sx * 0.093, -0.249, 0.487), (sx * 0.12, -1, 0.2), 0.02, BLACK, 'body', mat=MG)
    m.fin([(0.05, -0.262, 0.366), (0.08, -0.256, 0.372), (0.064, -0.262, 0.335)], 0.014, SPOT, 'body', mat=MG)
    # ---- cap: pulled to one side, lip curling under
    CT = Euler((rad(-27), rad(8), 0)).to_matrix(); O = V((0, 0.085, 0.71)); cq = lambda p: O + CT @ V(p); A = CT @ V((0, 0, 1))
    g = m.group('cap', voxel=0.0165, tris=2000, smooth=4); CM = 'srfw_mushroom_cap'
    m.lathe([(0.0, 0.04), (0.2, 0.02), (0.34, -0.05), (0.405, -0.09), (0.435, -0.06), (0.43, 0.025), (0.385, 0.15), (0.29, 0.27), (0.15, 0.34), (0.0, 0.365)], CAP, 'cap', base=O, axis=A, n=28, fuse=g, mat=CM, thr=180)
    m.sculpt(g, s_lumps(3.2, 0.028, seed=9)); m.sculpt(g, s_ridge(9, 0.005, seed=2))
    rnd = random.Random(8); sp = [(0.06, 0.0, 0.085), (0.23, 0.2, 0.07), (0.25, 1.45, 0.055), (0.24, 2.7, 0.075), (0.25, 3.95, 0.06), (0.22, 5.1, 0.08), (0.375, 0.75, 0.06), (0.385, 1.9, 0.07), (0.38, 3.3, 0.055), (0.385, 4.5, 0.075), (0.38, 5.55, 0.055), (0.44, 5.0, 0.04), (0.44, 0.15, 0.045), (0.44, 2.6, 0.04), (0.445, 3.9, 0.042)]
    for i, (rr, a, s) in enumerate(sp):
        z = 0.365 * math.sqrt(max(0, 1 - (rr / 0.45) ** 2)); p = cq((rr * math.cos(a), rr * math.sin(a), z)); n = (CT @ V((math.cos(a) * rr / 0.22, math.sin(a) * rr / 0.22, z / 0.13))).normalized()
        def wart(q, nn, s=s, i=i):
            F = frame_zy(nn, (0.3, 0.2, 1)); k = 8; m.fin([q + F @ V((s * (0.85 + 0.3 * rnd.random()) * math.cos(math.tau * j / k), s * (0.85 + 0.3 * rnd.random()) * math.sin(math.tau * j / k), -0.004)) for j in range(k)], 0.03, SPOT if i % 3 else dark(SPOT, 0.9), 'cap', mat=MG, thr=60)
        m.stud('cap', p - n * 0.1, n, wart)
    m.paint(cq((0, 0, -0.1)), (0.62, 0.62, 0.1), CAPD, 0.75, group=g); m.paint(cq((0.05, -0.05, 0.4)), (0.3, 0.3, 0.16), C('#ea6a45'), 0.55, group=g)
    # gills: a glowing hollow with ribs across it
    m.lathe([(0.21, -0.02), (0.38, -0.08)], GL, 'cap', base=O - A * 0.012, axis=A, n=22, mat='glow', thr=180)
    for i in range(26):
        a = math.tau * i / 26; u = V((math.cos(a), math.sin(a), 0)); t_ = V((-math.sin(a), math.cos(a), 0)) * 0.009
        m.fin([cq(u * 0.2 + V((0, 0, 0.0))), cq(u * 0.395 + V((0, 0, -0.072))), cq(u * 0.375 + V((0, 0, -0.11))), cq(u * 0.21 + V((0, 0, -0.055)))], 0.014, GILL, 'cap', mat=MG)
    m.stud('cap', cq((0.24, -0.22, 0.0)), CT @ V((0.72, -0.85, 0.42)), lambda p, n: (burst(m, p, n, 0.085, YEL, C('#d83a2a'), 'cap')))
    # ---- the punnet: pulp-board tray, torn film, a label
    PM = 'srfw_paper'
    def tray(u, v):
        a = math.tau * u; sq = 1 / max(abs(math.cos(a)), abs(math.sin(a))) ** 0.55; rr = (0.285 + 0.075 * v) * sq; return V((rr * math.cos(a), rr * math.sin(a) * 0.95 + 0.01, 0.15 + 0.19 * v + 0.007 * math.sin(a * 16)))
    m.sheet(tray, 32, 3, 0.024, PUN, 'body', mat=PM, closed=True, thr=50, back=0.55, vc=lambda u, v: mix(dark(PUN, 0.62), light(PUN, 0.16), v * 0.75 + 0.25 * (int(u * 32) % 2)))
    m.sheet(lambda u, v: tray(u, 1) * 1.0 + V((math.cos(math.tau * u) * 0.028 * math.sin(v * 3.14), math.sin(math.tau * u) * 0.028 * math.sin(v * 3.14), 0.02 * math.cos(v * 3.14))), 32, 2, 0.012, light(PUN, 0.2), 'body', mat=PM, closed=True, thr=50)
    m.lathe([(0, 0.155), (0.27, 0.16)], dark(PUN, 0.5), 'body', n=14, mat=PM)
    p = tray(0.815, 0.55); n_ = V((0.32, -1, 0.35)).normalized(); FL = frame_zy(n_, (0, 0, 1)); m.bx(p + n_ * 0.02, (0.17, 0.11, 0.012), SPOT, 'body', rot=FL.to_4x4(), mat=PM, bevel=0.004); m.bx(p + n_ * 0.028 + FL @ V((0, 0.03, 0)), (0.15, 0.03, 0.008), C('#3f8a46'), 'body', rot=FL.to_4x4(), mat=PM, bevel=0.0); m.bx(p + n_ * 0.028 + FL @ V((-0.02, -0.018, 0)), (0.09, 0.03, 0.008), C('#c8342c'), 'body', rot=FL.to_4x4(), mat=PM, bevel=0.0)
    # ---- a friend on its shoulder, and spores
    for q, s, tl in (((-0.2, 0.16, 0.38), 0.75, (-25, -18, 0)), ((0.1, 0.27, 0.37), 0.55, (-35, 10, 0))):
        F = Fr(q, tl); m.cone(F.p(0, 0, 0), F.p(0, 0, 0.12 * s), 0.032 * s, 0.026 * s, STEM, 'body', n=7, mat=MG); m.lathe([(0, 0.0), (0.075, -0.012), (0.085, 0.01), (0.06, 0.05), (0, 0.07)], CAP, 'body', base=F.p(0, 0, 0.11 * s), axis=F.d(0, 0, 1), n=9, mat=CM, scale=(s, s, s), thr=180)
    for i, (rr, a, z, s) in enumerate(((0.56, 0.4, 0.92, 0.028), (0.6, 1.9, 0.62, 0.02), (0.53, 3.3, 0.86, 0.024), (0.58, 4.9, 0.5, 0.03), (0.63, 5.7, 0.78, 0.018), (0.48, 2.6, 0.4, 0.022), (0.42, 4.2, 1.1, 0.02), (0.5, 1.1, 0.34, 0.016))):
        m.ball((rr * math.cos(a), rr * math.sin(a), z), s, GL, 'spA' if i % 2 else 'spB', mat='glow', sub=1)

    sp_ = lambda t, k=1.0, f=1: {'spA': T(0, 0, 0.05 * sn(t * 2), 0, 0, 360 * t * f, k), 'spB': T(0, 0, -0.05 * sn(t * 2, 0.3), 0, 0, -360 * t * f, k)}
    m.clip('idle', 2.4, lambda t: legs(m, merge({'body': T(0, 0, -0.012 + 0.012 * sn(t * 2), 0, 3 * sn(t), 0, 1), 'cap': T(0, 0, 0.008 * sn(t * 2, 0.15), 3 * sn(t * 2, 0.2) + 9 * bump(t, 0.6, 0.72, 0.8), 4 * sn(t, 0.12), 0), 'armL': R(5 * sn(t, 0.1), 6 * sn(t * 2), 0), 'armR': R(-5 * sn(t, 0.1), -6 * sn(t * 2), 0)}, sp_(t))), True)
    gait(m, dur=0.5, step=0.42, lift=0.09, stance=0.5, bob=0.035, crouch=0.02, sway=0.03, lean=7, roll=11, yaw=12, arm=40, fore=10, bend=6, heel=16, toe=26, extra=lambda t: merge({'cap': T(0, 0, 0.015 * sn(t * 2, 0.35), 7 * sn(t * 2, 0.3) - 3, -9 * sn(t, 0.42), 0)}, sp_(t)))
    WIND = {'body': T(0, 0.09, -0.06, -24, 0, 0), 'cap': T(0, 0, -0.04, -16, 0, 0), 'armL': R(30, -50, 0), 'armR': R(30, 50, 0)}
    HIT = {'body': T(0, -0.2, -0.05, 50, 0, 0), 'cap': T(0, 0, 0.05, 14, 0, 0), 'armL': R(60, -20, 0), 'armR': R(60, 20, 0), '@L': T(0, -0.07, 0), '@R': T(0, 0.05, 0, 20)}
    m.clip('attack', 0.58, lambda t: legs(m, merge(seq(t, [(0, {}), (0.3, WIND, 'o'), (0.44, HIT, 'I'), (0.56, {**HIT, 'body': T(0, -0.19, -0.05, 42, 0, 0), 'cap': T(0, 0, 0.0, -8, 0, 0)}, 'o'), (1, {})]), sp_(t, 1 + 0.45 * bump(t, 0.36, 0.52, 1)))), False)
    m.clip('hit', 0.36, lambda t: legs(m, merge(seq(t, [(0, {}), (0.25, {'body': T(0, 0.06, -0.04, -16, 8, 0), 'cap': T(0, 0, 0.09, -18, 10, 14), 'armL': R(-50, -40, 0), 'armR': R(-50, 40, 0)}, 'o'), (0.6, {'cap': T(0, 0, -0.03, 8, 0, 0)}), (1, {})]), sp_(t, 1 + 0.6 * bump(t, 0, 0.3, 1)))), False)
    # death: legs go, sits in its punnet, and the cap comes down over the lot with a puff
    SIT = {'body': T(0, 0, -0.14, 0, 0, 0), 'legL': R(-70, -20, 0), 'legR': R(-70, 20, 0), 'armL': R(-20, 20, 0), 'armR': R(-20, -20, 0)}
    SQ = 0.5; cs = (1 / 1.12, 1 / 1.12, 1 / SQ)
    END = {**SIT, 'cap': P((0.02, -0.04, -0.62), (22, -12, 24), cs), 'armL': R(-10, 40, 0), 'armR': R(-10, -40, 0), 'body': P((0, 0, -0.12), (0, 0, 0), (1.12, 1.12, SQ))}
    m.clip('death', 1.1, lambda t: merge(seq(t, [(0, {}), (0.12, {'body': T(0, 0.02, 0.04, -10, 0, 0), 'cap': T(0, 0, 0.12, -16, 0, 0), 'armL': R(-100, -30, 0), 'armR': R(-100, 30, 0)}, 'o'), (0.34, {**SIT, 'cap': T(0, 0, 0.14, -10, 0, 8), 'armL': R(-90, -30, 0), 'armR': R(-90, 30, 0)}, 'I'), (0.58, END, 'I'), (0.68, {**END, 'cap': P((0.02, -0.04, -0.52), (28, -6, 24), cs)}, 'o'), (0.78, END, 'I'), (1, END)]),
                                         sp_(0.4 * seg(t, 0, 1), (1 + 0.7 * bump(t, 0.52, 0.68, 1.4)) * max(0.02, 1 - seg(t, 0.82, 1.0)))), False)


# ------------------------------------------------------------------ mon_treant
# Wilted fruit tree that walks: thick twisted trunk with a groaning hollow face, heavy branch arms with
# twig fingers, a bare crown with a few yellowed leaves and rotten apples (one still has its sticker).

def apple(m, c, r, col, bone, n=9):
    c = V(c)
    return m.lathe([(0, -0.82 * r), (0.55 * r, -0.86 * r), (0.98 * r, -0.25 * r), (0.92 * r, 0.42 * r), (0.5 * r, 0.86 * r), (0, 0.66 * r)], col, bone,
                   base=c, axis=(0, 0, 1), n=n, thr=180, mat='satin')


@model('mon_treant', tris=9000, size=3.0)
def mon_treant(m):
    b(m)
    BK = C('#86644a'); BKD = C('#4a3428'); WOODL = C('#d9b27a'); LEAFC = C('#8a9438'); LF2 = C('#c08a32'); MOSS = C('#7d9440'); APP = C('#c8322a'); ROT = C('#7a4a26'); SIGN = C('#efe2bd'); INK = C('#b0281f'); AMB = C('#ffb02e')
    m.keep_col(APP, ROT, SIGN, INK, WOODL); m.dirt = (C('#3f3326'), 0.6, 0.55); m.alias = {'srfw_wax': 'srfw_paper', 'srfw_timber': 'srfw_paper', 'srfw_moss': 'srfw_leaf'}; BM = 'srfw_bark'
    m.bone('body', (0, 0.05, 0.9)); m.bone('trunk', (0, 0.05, 1.25), 'body'); m.bone('jaw', (0, -0.1, 1.72), 'trunk'); m.bone('crown', (0, 0.1, 2.3), 'trunk')
    m.bone('brL', (0.2, 0.1, 2.38), 'crown'); m.bone('brR', (-0.2, 0.08, 2.38), 'crown'); m.bone('brB', (0.02, 0.3, 2.35), 'crown')
    stumps(m, (0.24, 0.05, 0.88), (0.31, -0.08, 0.52), (0.33, 0.03, 0.2), 0.26, 0.2)
    g = m.group('bark', voxel=0.028, tris=3300, smooth=2, cavity=0.55)
    m.lathe([(0, 0.66), (0.3, 0.7), (0.4, 0.85), (0.36, 1.05), (0.34, 1.3), (0.38, 1.6), (0.42, 1.9), (0.39, 2.15), (0.3, 2.38), (0, 2.45)], BK, 'trunk', base=(0, 0.05, 0), n=22, fuse=g, mat=BM, thr=180)
    m.ell((0, 0.05, 0.86), (0.4, 0.33, 0.2), BK, 'body', fuse=g, mat=BM)
    m.cap((-0.06, -0.38, 2.04), (-0.3, -0.27, 2.14), 0.095, 0.08, BK, 'trunk', fuse=g, mat=BM); m.cap((0.06, -0.38, 2.04), (0.3, -0.27, 2.14), 0.095, 0.08, BK, 'trunk', fuse=g, mat=BM)
    m.tube([(0, -0.34, 1.98), (0.02, -0.47, 1.9), (0.03, -0.58, 1.86)], [0.085, 0.065, 0.045], BK, 'trunk', fuse=g, mat=BM, n=8)          # broken-off branch for a nose
    m.cap((-0.18, -0.3, 1.52), (0.18, -0.3, 1.52), 0.115, 0.115, BK, 'jaw', fuse=g, mat=BM); m.cap((-0.2, -0.33, 1.77), (0.2, -0.33, 1.77), 0.05, 0.05, BK, 'trunk', fuse=g, mat=BM)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, (sx * 0.38, 0.05, 2.02), 'trunk'); m.bone('fore' + nm, (sx * 0.88, -0.02, 1.56), 'arm' + nm)
        m.tube([(sx * 0.28, 0.05, 1.98), (sx * 0.55, 0.04, 1.93), (sx * 0.76, 0.0, 1.72), (sx * 0.88, -0.02, 1.54)], [0.17, 0.145, 0.115, 0.115], BK, fuse=g, mat=BM, n=9, bones=['trunk', 'arm' + nm, 'arm' + nm, 'fore' + nm])
        m.tube([(sx * 0.88, -0.02, 1.54), (sx * 0.97, -0.14, 1.28), (sx * 0.98, -0.3, 1.03), (sx * 0.96, -0.38, 0.9)], [0.12, 0.115, 0.14, 0.13], BK, 'fore' + nm, fuse=g, mat=BM, n=9)
        m.tube([(sx * 0.72, 0.03, 1.8), (sx * 0.86, 0.12, 1.96), (sx * 0.88, 0.14, 2.1)], [0.06, 0.04, 0.012], BK, 'arm' + nm, fuse=g, mat=BM, n=6)
        for dx, dy, dz, L_ in ((-0.13, -0.16, -0.2, 1), (-0.02, -0.26, -0.2, 1.05), (0.11, -0.2, -0.17, 1), (-0.12, 0.06, -0.12, 0.85)):
            o = V((sx * 0.96, -0.38, 0.9)); m.tube([o, o + V((sx * dx * 0.8, dy * 0.7, dz * 0.45)), o + V((sx * dx * 1.05, dy * 1.05 * L_, dz * 1.25 * L_))], [0.07, 0.05, 0.012], BK, 'fore' + nm, fuse=g, mat=BM, n=6, sub=1)
        m.tube([(sx * 0.22, 0.05, 0.92), (sx * 0.31, -0.06, 0.53), (sx * 0.33, 0.02, 0.24), (sx * 0.34, 0.0, 0.1)], [0.2, 0.16, 0.155, 0.17], BK, fuse=g, mat=BM, n=10, bones=['leg' + nm, 'shin' + nm, 'foot' + nm, 'foot' + nm])
        for ax, ay in ((-0.13, -0.3), (0.04, -0.4), (0.24, -0.26), (0.27, 0.06), (0.02, 0.26)):
            o = V((sx * 0.34, 0.0, 0.12)); m.tube([o, o + V((sx * ax * 0.6, ay * 0.6, -0.03)), o + V((sx * ax, ay, -0.095))], [0.11, 0.075, 0.018], BK, 'foot' + nm, fuse=g, mat=BM, n=6, sub=1)
    BR = {'brL': [(0.16, 0.1, 2.3), (0.38, 0.12, 2.58), (0.56, 0.06, 2.86), (0.74, 0.1, 3.04)], 'brR': [(-0.15, 0.06, 2.3), (-0.34, 0.02, 2.62), (-0.62, 0.05, 2.8), (-0.82, 0.02, 2.88)], 'brB': [(0.02, 0.22, 2.3), (0.06, 0.4, 2.62), (0.0, 0.52, 2.95), (0.1, 0.62, 3.12)], 'crown': [(-0.02, 0.05, 2.36), (-0.08, 0.02, 2.7), (0.02, -0.04, 3.0), (-0.04, -0.02, 3.2)]}
    for nm, pts in BR.items():
        m.tube(pts, [0.15, 0.1, 0.07, 0.03], BK, fuse=g, mat=BM, n=8, bones=['crown', nm, nm, nm])
    for nm, a, c in (('brL', (0.4, 0.11, 2.6), (0.66, -0.12, 2.68)), ('brR', (-0.36, 0.03, 2.64), (-0.5, -0.16, 2.86)), ('brB', (0.05, 0.42, 2.66), (0.28, 0.6, 2.74))):
        m.tube([a, V(a).lerp(V(c), 0.6) + V((0, 0, 0.04)), c], [0.055, 0.035, 0.01], BK, nm, fuse=g, mat=BM, n=6, sub=1)
    m.sculpt(g, s_bark(0.036, across=5.5, along=1.5, axis=(0.08, 0, 1), seed=6, plates=0.7)); m.sculpt(g, s_lumps(1.9, 0.035))
    for sx in (1, -1):
        m.sculpt(g, s_bulge((sx * 0.17, -0.36, 1.97), 0.095, -0.075)); m.paint((sx * 0.17, -0.34, 1.97), 0.12, C('#1f1512'), 1.0, 0.6, group=g)
        m.ball((sx * 0.165, -0.325, 1.965), 0.048, AMB, 'trunk', mat='glow', sub=1)
    m.sculpt(g, s_groove([(-0.26, -0.3, 1.63), (0, -0.42, 1.64), (0.26, -0.3, 1.63)], 0.06, 0.1)); m.paint((0, -0.36, 1.64), (0.3, 0.16, 0.075), C('#1f1512'), 1.0, 0.7, group=g); m.ell((0, -0.24, 1.64), (0.25, 0.09, 0.09), C('#1f1512'), 'trunk', fuse=None, mat=BM, sub=1)
    for i, x in enumerate((-0.2, -0.12, -0.035, 0.05, 0.13, 0.205)):
        lo = i % 2; y = -0.385 + 1.5 * x * x; m.cone((x, y, 1.585 if lo else 1.705), (x + 0.01, y - 0.02, 1.68 if lo else 1.6), 0.036, 0.006, C('#d8bb8c'), 'jaw' if lo else 'trunk', n=4, mat='srfw_timber')
    # a scar where a limb came off: rings
    m.stud('bark', (-0.3, 0.1, 1.28), (-0.9, -0.45, 0.1), lambda p, n: (m.lathe([(0.13, -0.02), (0.125, 0.02), (0.1, 0.012), (0, 0.016)], WOODL, 'trunk', base=p, axis=n, n=10, mat='srfw_timber'), m.lathe([(0.07, 0.013), (0.066, 0.022), (0.045, 0.022), (0.04, 0.014)], C('#a87a48'), 'trunk', base=p, axis=n, n=9, mat='srfw_timber')))
    m.scatter('bark', 60, 0.17, 0.034, lambda p, n: V((0, 0, -1)), region=lambda p, n: 1.0 if n.z > 0.25 and 0.3 < p.z < 2.4 else (0.8 if p.z < 1.52 and p.z > 1.36 and n.y < -0.4 and abs(p.x) < 0.24 else 0.0), lift=0.3, bend=0.7, seed=4, spacing=0.06, col=MOSS, tip=1.45, mat='srfw_leaf')
    # ---- wilted crown: clumps with loose leaves over them
    g = m.group('leaves', voxel=0.04, tris=850, smooth=3)
    for nm, c, rr in (('brL', (0.74, 0.08, 3.02), (0.36, 0.33, 0.25)), ('brL', (0.62, -0.14, 2.74), (0.2, 0.19, 0.14)), ('brR', (-0.8, 0.02, 2.92), (0.35, 0.32, 0.24)), ('brR', (-0.5, -0.17, 2.92), (0.2, 0.19, 0.15)), ('brB', (0.1, 0.62, 3.06), (0.37, 0.31, 0.26)), ('crown', (-0.04, -0.02, 3.22), (0.36, 0.33, 0.25))):
        m.ell(c, rr, LEAFC, nm, fuse=g, mat='srfw_leaf')
    m.sculpt(g, s_lumps(3.4, 0.07)); m.paint((0, 0, 2.7), (1.3, 1.0, 0.22), dark(LEAFC, 0.55), 0.8, group=g)
    m.paint((0.85, 0, 3.25), (0.4, 0.4, 0.25), LF2, 0.7, group=g); m.paint((-0.9, 0, 3.15), (0.35, 0.4, 0.2), light(LEAFC, 0.25), 0.6, group=g)
    m.scatter('leaves', 190, 0.17, 0.05, lambda p, n: V((n.x, n.y, -0.55)), lift=0.42, bend=0.6, seed=8, spacing=0.085, tip=1.4, root=0.7, flat=0.16, soft=0.35, mat='srfw_leaf', vary=0.35)
    # ---- what is left of the crop
    for bn, par, top, c, col, st in (('appA', 'brL', (0.56, -0.2, 2.68), (0.56, -0.24, 2.4), APP, C('#ffd23a')), ('appB', 'brR', (-0.62, -0.24, 2.82), (-0.63, -0.28, 2.56), ROT, None)):
        m.bone(bn, top, par); m.cone(top, V(c) + V((0, 0, 0.08)), 0.011, 0.011, BKD, bn, n=4, mat=BM); apple3(m, c, 0.118, col, bn, sticker=st, blush=C('#e8b03a') if st else C('#4a3320'))
    for c, bn, col in (((0.92, -0.2, 2.86), 'brL', APP), ((-0.97, -0.17, 2.76), 'brR', APP), ((-0.12, -0.3, 3.08), 'crown', APP)):
        apple3(m, c, 0.1, col, bn, blush=C('#e8b03a'))
    # ---- the sign, on two nails and a tilt
    SF = Fr((0.03, -0.375, 1.14), (3, 8, 2)); sq = lambda x, y, z: SF.p(x, y, z); SR = SF.R.to_4x4()
    for i, (z, w) in enumerate(((0.085, 0.58), (-0.085, 0.54))):
        m.bx(sq(0.01 * i, 0, z), (w, 0.04, 0.155), dark(SIGN, 0.95 - 0.08 * i), 'trunk', rot=SR, mat='srfw_timber', bevel=0.012, warp=0.006, seed=i + 3)
    m.bx(sq(0.2, 0.03, 0), (0.05, 0.03, 0.34), WOODL, 'trunk', rot=SR, mat='srfw_timber', bevel=0.008); m.bx(sq(-0.2, 0.03, 0), (0.05, 0.03, 0.34), WOODL, 'trunk', rot=SR, mat='srfw_timber', bevel=0.008)
    m.fin([sq(-0.15 + 0.062 * math.cos(math.tau * k / 9), -0.026, 0.03 + 0.06 * math.sin(math.tau * k / 9)) for k in range(9)], 0.012, INK, 'trunk', mat='srfw_paper'); m.bx(sq(-0.14, -0.026, 0.105), (0.016, 0.012, 0.045), C('#3f6a2c'), 'trunk', rot=SR, mat='srfw_paper', bevel=0.0)
    for x, z, w in ((0.06, 0.12, 0.2), (0.1, 0.06, 0.26), (-0.04, -0.075, 0.38), (-0.09, -0.125, 0.24)):
        m.bx(sq(x, -0.024, z), (w, 0.01, 0.026), C('#4a3426') if z > 0 else INK, 'trunk', rot=SR, mat='srfw_paper', bevel=0.0)
    for x, z in ((-0.24, 0.12), (0.24, 0.11), (0.22, -0.12)):
        rivet(m, sq(x, -0.022, z), SF.d(0, -1, 0), 0.017, C('#5c6068'), 'trunk', mat='srfw_paper')
    # ---- bushel basket hooked over the forearm
    m.bone('basket', (0.96, -0.1, 1.34), 'foreL'); B0 = V((1.0, -0.1, 0.92))
    m.sheet(lambda u, v: B0 + V(((0.15 + 0.065 * v) * math.cos(math.tau * u) * (1 + 0.035 * (int(u * 20) % 2)), (0.15 + 0.065 * v) * math.sin(math.tau * u) * (1 + 0.035 * (int(u * 20) % 2)), 0.24 * v)), 20, 2, 0.02, WOODL, 'basket', mat='srfw_timber', closed=True, thr=40, back=0.5, vc=lambda u, v: mix(C('#9c7444'), WOODL, 0.4 + 0.6 * (int(u * 20) % 2)))
    for z, rr in ((0.03, 0.17), (0.215, 0.222)):
        m.torus(B0 + V((0, 0, z)), rr, 0.016, C('#8a5f36'), 'basket', mat='srfw_timber', n=14, m=4)
    m.tube([B0 + V((0.21, 0, 0.21)), B0 + V((0.15, 0, 0.4)), B0 + V((-0.04, 0, 0.5)), B0 + V((-0.18, 0, 0.4)), B0 + V((-0.21, 0, 0.21))], 0.014, C('#8a5f36'), 'basket', fuse=None, mat='srfw_timber', n=4, sub=2)
    for x, y, z, c in ((-0.08, -0.07, 0.2, APP), (0.09, -0.05, 0.21, APP), (0.0, 0.09, 0.2, ROT), (0.01, -0.02, 0.28, APP)):
        apple3(m, B0 + V((x, y, z)), 0.088, c, 'basket', blush=C('#e8b03a'), tilt=(x * 200, y * 200, 0), n=7)

    bs = lambda t, k=1.0, f=2: {'crown': R(1.4 * k * sn(t * f, 0.1), 1.6 * k * sn(t * f, 0.3), 0), 'brL': R(2.5 * k * sn(t * f, 0.2), 3 * k * sn(t * f, 0.0), 0), 'brR': R(2.5 * k * sn(t * f, 0.35), 3 * k * sn(t * f, 0.2), 0), 'brB': R(3 * k * sn(t * f, 0.5), 2 * k * sn(t * f, 0.1), 0), 'appA': R(9 * k * sn(t * f, 0.05), 9 * k * sn(t * f, 0.3), 0), 'appB': R(9 * k * sn(t * f, 0.3), 9 * k * sn(t * f, 0.6), 0), 'basket': R(5 * k * sn(t * f, 0.15), 5 * k * sn(t * f, 0.4), 0)}
    m.clip('idle', 3.2, lambda t: legs(m, merge({'body': T(0.015 * sn(t), 0, -0.012 + 0.012 * sn(t * 2), 0, 1.2 * sn(t), 0), 'trunk': R(1.5 * sn(t * 2, 0.1), 1.6 * sn(t, 0.1), 4 * sn(t, 0.2)), 'jaw': R(3 + 3 * sn(t * 2, 0.2), 0, 0), 'armL': R(3 * sn(t * 2, 0.2), 0, 0), 'armR': R(3 * sn(t * 2, 0.35), 0, 0), 'foreR': R(-6 * bump(t, 0.5, 0.65, 0.85), 0, 0)}, bs(t))), True)
    gait(m, dur=1.05, step=1.15, lift=0.2, stance=0.58, bob=0.06, crouch=0.07, sway=0.09, lean=5, roll=5, yaw=8, arm=17, fore=9, bend=4, chest='trunk', hd='none', heel=10, toe=16, extra=lambda t: merge(bs(t - 0.1, 1.8), {'jaw': R(5 + 3 * sn(t * 2, 0.2), 0, 0), 'basket': R(14 * sn(t, 0.1), 0, 0)}))
    WIND = {'body': T(0, 0.12, 0.0, -10, 0, 22), 'trunk': R(-12, 0, 24), 'jaw': R(18, 0, 0), 'armR': R(-120, 30, 0), 'foreR': R(-30, 0, 0), 'armL': R(-10, -14, 0), 'crown': R(8, 0, 0), 'brL': R(9, 0, 0), 'brR': R(9, 0, 0), 'brB': R(9, 0, 0), 'appA': R(20, 0, 0), 'appB': R(20, 0, 0)}
    HIT = {'body': T(0, -0.26, -0.18, 16, 0, -16), 'trunk': R(16, 0, -26), 'jaw': R(10, 0, 0), 'armR': R(-22, -6, 14), 'foreR': R(14, 0, 0), 'armL': R(16, 0, 0), 'crown': R(-12, 0, 0), 'brL': R(-14, 0, 0), 'brR': R(-14, 0, 0), 'brB': R(-14, 0, 0), 'appA': R(-54, 0, 0), 'appB': R(-54, 0, 0), 'basket': R(-30, 0, 0), '@L': T(0, -0.36, 0), '@R': T(0, 0.02, 0, 16)}
    m.clip('attack', 0.62, lambda t: legs(m, seq(t, [(0, {}), (0.3, WIND, 'o'), (0.45, HIT, 'I'), (0.58, {**HIT, 'body': T(0, -0.25, -0.15, 13, 0, -16), 'crown': R(8, 0, 0), 'brL': R(10, 0, 0), 'brR': R(10, 0, 0), 'brB': R(10, 0, 0), 'appA': R(30, 0, 0), 'appB': R(30, 0, 0)}, 'o'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.24, {'body': T(0, 0.08, -0.03, -6, 0, 6), 'trunk': R(-9, 0, 9), 'jaw': R(20, 0, 0), 'crown': R(-9, 5, 0), 'brL': R(-12, 9, 0), 'brR': R(-12, -9, 0), 'brB': R(-14, 0, 0), 'appA': R(-44, 20, 0), 'appB': R(-44, -20, 0), 'armL': R(-14, -10, 0), 'armR': R(-18, 12, 0)}, 'o'), (0.6, {'crown': R(5, 0, 0), 'brL': R(7, 0, 0), 'brR': R(7, 0, 0), 'appA': R(24, 0, 0), 'appB': R(24, 0, 0)}), (1, {})])), False)
    # death: timber. Creaks forward, thinks better of it, goes over backwards and shakes the last apples loose
    def dead(t):
        a = 7 * bump(t, 0.0, 0.12, 0.25) - 85 * seg(t, 0.2, 0.62) ** 2.6 + 3 * bump(t, 0.62, 0.68, 0.76); d = seg(t, 0.35, 0.62); w = bump(t, 0.6, 0.66, 0.8); w2 = bump(t, 0.72, 0.8, 0.95); f_ = seg(t, 0.3, 0.6)
        p = {'body': pivot(m, (a, 0, 9 * d), tip=(0, 0.24, 0.0), to=(0, 0, 0.2 * d)), 'trunk': R(-3 * d, 0, 0), 'jaw': R(24 * bump(t, 0.1, 0.4, 0.75) + 9 * d, 0, 0), 'armL': R(-70 * bump(t, 0.05, 0.35, 0.62) - 6 * d, -40 * d, 0), 'armR': R(-90 * bump(t, 0.05, 0.4, 0.64) - 8 * d, 46 * d, 0), 'foreL': R(24 * d, 0, 0), 'foreR': R(30 * d, 0, 0)}
        for i, n_ in enumerate(('crown', 'brL', 'brR', 'brB')):
            p[n_] = R(9 * f_ * (1 - seg(t, 0.6, 0.64)) + (14 if n_ == 'brB' else 5) * w - 5 * w2, (0, 9, -9, 0)[i] * w + (0, -6, 6, 0)[i] * seg(t, 0.62, 0.8), 0)
        for n_, x, y, r_ in (('appA', 1.15, 1.9, 200), ('appB', -1.25, 1.6, -260)):
            k = seg(t, 0.56, 0.7); roll_ = seg(t, 0.68, 1.0); hop = 0.18 * bump(t, 0.68, 0.74, 0.81); top = 0.28 if n_ == 'appA' else 0.26
            put(m, p, n_, (x * (0.75 + 0.25 * roll_), y - 0.25 * roll_, 0.118 + hop), (90, 0, r_ * roll_ * 0.4), k)
        return p
    m.clip('death', 1.3, dead, False)


# ------------------------------------------------------------------ mon_clockwork
# Wind-up automaton: brass barrel on stubby legs, copper dome head with one big lens eye, pincer hands,
# a smokestack, and a big butterfly key in its back that never stops turning. Clearance tag on its ear bolt.

@model('mon_clockwork', tris=9000, size=1.4)
def mon_clockwork(m):
    b(m)
    BR = C('#cf9a3e'); COP = C('#b0633c'); IRN = C('#5c6470'); STL = C('#b6bec6'); ENA = C('#2f7d72'); CRE = C('#f2e8cf'); INK = C('#b4281f'); GLD = C('#ffd24a'); EYE = C('#ffe9a0'); TAG = C('#f4d84a')
    m.keep_col(STL, CRE, INK, GLD, TAG, IRN); m.dirt = (C('#4d3a28'), 0.25, 0.5); m.alias = {'srfw_copper': 'srfw_brass', 'srfw_wax': 'srfw_paper', 'gloss': 'srfw_paper'}; B = 'srfw_brass'; I_ = 'srfw_iron'
    m.bone('body', (0, 0.02, 0.44)); m.bone('chest', (0, 0.02, 0.62), 'body'); m.bone('coil', (0, 0.02, 0.86), 'body'); m.bone('head', (0, 0.02, 0.92), 'body'); m.bone('drawer', (0, 0.0, 1.0), 'head'); m.bone('flag', (0, 0.06, 1.55), 'head'); m.bone('crank', (-0.33, 0.02, 1.2), 'head')
    m.bone('smoke', (0.2, 0.19, 1.62), 'head'); m.bone('key', (0, 0.27, 0.68), 'chest'); m.bone('g1', (-0.075, -0.2, 0.7), 'chest'); m.bone('g2', (0.085, -0.2, 0.63), 'chest'); m.bone('g3', (0.055, -0.2, 0.765), 'chest')
    stumps(m, (0.14, 0.02, 0.44), (0.17, -0.06, 0.27), (0.175, 0.01, 0.12), 0.13, 0.09)
    # ---- barrel, riveted, with a window in it
    m.lathe([(0, 0.4), (0.14, 0.4), (0.22, 0.45), (0.262, 0.55), (0.27, 0.68), (0.25, 0.8), (0.2, 0.87), (0.13, 0.9), (0, 0.9)], COP, 'chest', base=(0, 0.02, 0), n=20, mat=B, thr=60)
    for z, rr in ((0.485, 0.247), (0.835, 0.238)):
        m.lathe([(rr - 0.02, -0.022), (rr + 0.012, -0.018), (rr + 0.012, 0.018), (rr - 0.02, 0.022)], BR, 'chest', base=(0, 0.02, z), n=20, mat=B, thr=40)
        for k in range(12):
            a = math.tau * (k + 0.5) / 12; n_ = V((math.cos(a), math.sin(a), 0)); rivet(m, V((0, 0.02, z)) + n_ * (rr + 0.01), n_, 0.014, STL, 'chest', mat=I_, k=5)
    wd = V((0, -1, 0.05)).normalized(); wc = V((0, -0.2, 0.68))
    m.lathe([(0.17, -0.03), (0.17, 0.062), (0.185, 0.072), (0.21, 0.066), (0.215, 0.03), (0.2, -0.03)], BR, 'chest', base=wc, axis=wd, n=20, mat=B, thr=40); m.lathe([(0.175, 0.0), (0, 0.0)], C('#2a1f1c'), 'chest', base=wc + wd * 0.012, axis=wd, n=14, mat=I_)
    for k in range(8):
        a = math.tau * k / 8 + 0.2; rivet(m, wc + wd * 0.07 + V((0.195 * math.cos(a), 0, 0.195 * math.sin(a))), wd, 0.011, STL, 'chest', mat=I_, k=5)
    cog(m, V((-0.075, -0.23, 0.7)), wd, 0.092, 9, 0.024, GLD, 'g1', mat=B, spokes=2, hole=0.24); cog(m, V((0.085, -0.225, 0.63)), wd, 0.075, 8, 0.024, STL, 'g2', mat=I_, hole=0.26); cog(m, V((0.055, -0.232, 0.765)), wd, 0.055, 7, 0.024, C('#e08a5a'), 'g3', mat=B, hole=0.3)
    # ---- legs and shoes
    for sx, nm in ((1, 'L'), (-1, 'R')):
        h_, k_, a_ = m.bones['leg' + nm][0], m.bones['shin' + nm][0], m.bones['foot' + nm][0]
        m.ball(h_, 0.068, IRN, 'leg' + nm, mat=I_, sub=1); m.cone(h_, k_, 0.05, 0.042, COP, 'leg' + nm, n=8, mat=B); m.cyl(k_ - V((0.05, 0, 0)), k_ + V((0.05, 0, 0)), 0.05, BR, 'shin' + nm, n=9, bevel=0.01, mat=B); m.cone(k_, a_, 0.04, 0.05, COP, 'shin' + nm, n=8, mat=B)
        D = Matrix.Rotation(rad(sx * 14), 3, 'Z'); q = lambda x, y, z: V((sx * 0.175, 0.0, 0)) + D @ V((x, y, z)); m.bx(q(0, -0.05, 0.022), (0.175, 0.28, 0.044), IRN, 'foot' + nm, rot=(0, 0, sx * 14), mat=I_, bevel=0.014)
        m.lathe([(0.08, 0.04), (0.084, 0.075), (0.066, 0.125), (0.035, 0.15), (0, 0.152)], BR, 'foot' + nm, base=q(0, -0.04, 0), n=10, mat=B, scale=(1, 1.5, 1), thr=70); rivet(m, q(0, -0.15, 0.085), D @ V((0, -1, 0.7)), 0.016, STL, 'foot' + nm, mat=I_)
    # ---- the till: drawer, key deck, dial eyes, crest
    W = 0.6
    m.bx((0, 0.02, 0.915), (W * 0.5, 0.3, 0.05), IRN, 'head', mat=I_, bevel=0.012); m.bx((0, 0.03, 0.955), (W + 0.05, 0.5, 0.04), BR, 'head', mat=B, bevel=0.014)
    m.bx((0, 0.12, 1.05), (W, 0.3, 0.17), COP, 'head', mat=B, bevel=0.012)
    m.bx((0, 0.02, 1.045), (W - 0.06, 0.4, 0.13), C('#241a18'), 'head', mat=I_, bevel=0.0)
    body_ = [(-0.23, 1.125), (-0.23, 1.165), (-0.075, 1.33), (-0.06, 1.375), (0.2, 1.375), (0.27, 1.3), (0.28, 1.125)]
    m.fin([(0, y, z) for y, z in body_], W, COP, 'head', mat=B, thr=30)
    for sx in (1, -1):                                       # cast side plates
        m.fin([(sx * (W / 2 + 0.008), y * 1.03 + 0.0, z + (0.012 if z > 1.2 else -0.004)) for y, z in body_], 0.028, BR, 'head', mat=B, thr=30); m.lathe([(0.075, 0), (0.07, 0.014), (0.045, 0.016), (0.03, 0.03), (0, 0.032)], GLD, 'head', base=(sx * (W / 2 + 0.018), 0.1, 1.235), axis=(sx, 0, 0), n=10, mat=B, thr=40)
    sl = V((0, 0.155, 0.165)).normalized(); sn_ = V((0, -0.165, 0.155)).normalized(); RS = frame_zy(sn_, sl)
    m.bx(V((0, -0.152, 1.2475)) + sn_ * 0.002, (W - 0.09, 0.2, 0.014), ENA, 'head', rot=RS.to_4x4(), mat='srfw_paper', bevel=0.004)
    for row in range(3):
        for i in range(5):
            p = V((-0.18 + 0.09 * i + (0.012 if row % 2 else 0), -0.152, 1.2475)) + sl * (-0.066 + 0.066 * row) + sn_ * 0.008; red = (row, i) in ((0, 4), (2, 0)); m.lathe([(0.012, 0), (0.012, 0.02), (0.031, 0.022), (0.031, 0.034), (0.024, 0.04), (0, 0.037)], INK if red else CRE if (i + row) % 4 else IRN, 'head', base=p, axis=sn_, n=8, mat='srfw_paper', thr=50)
    m.bx((0, 0.075, 1.47), (W * 0.93, 0.25, 0.2), COP, 'head', mat=B, bevel=0.022); m.bx((0, 0.075, 1.575), (W * 0.98, 0.29, 0.03), BR, 'head', mat=B, bevel=0.01); m.bx((0, 0.075, 1.385), (W * 0.98, 0.29, 0.026), BR, 'head', mat=B, bevel=0.009)
    for sx, rr in ((1, 0.098), (-1, 0.088)):                 # two dials for eyes, one a bit wide
        c = V((sx * 0.135, -0.05, 1.475)); d = V((sx * 0.06, -1, 0.16)).normalized(); m.lathe([(rr * 0.8, 0.0), (rr, 0.004), (rr * 1.05, 0.034), (rr * 0.94, 0.052), (rr * 0.8, 0.046)], BR, 'head', base=c, axis=d, n=14, mat=B, thr=40); m.lathe([(rr * 0.84, 0.03), (rr * 0.5, 0.036), (0, 0.038)], EYE, 'head', base=c, axis=d, n=12, mat='glow', thr=180)
        nd = V((-sx * 0.35, 0, -0.5)).normalized(); F = frame_zy(d, (0, 0, 1)); m.lathe([(0.03, 0.036), (0.026, 0.05), (0, 0.052)], C('#241a18'), 'head', base=c + F @ V((-sx * 0.008, -0.012, 0)), axis=d, n=8, mat=I_)
        m.bx(c + d * 0.052 + V((sx * 0.004, 0, rr * 0.86)), (rr * 2.3, 0.05, 0.036), IRN, 'head', rot=(-10, sx * 17, sx * 5), mat=I_, bevel=0.01)
    m.fin([(0.2 * math.cos(math.pi * k / 8), 0.09, 1.585 + 0.095 * math.sin(math.pi * k / 8) + (0.022 if k == 4 else 0)) for k in range(9)], 0.045, BR, 'head', mat=B, thr=50); m.lathe([(0.04, 0), (0.034, 0.014), (0, 0.018)], GLD, 'head', base=(0, 0.068, 1.625), axis=(0, -1, 0), n=8, mat=B)
    # drawer: bottom jaw, coins for teeth
    m.bx((0, -0.235, 1.045), (W - 0.03, 0.045, 0.135), BR, 'drawer', mat=B, bevel=0.014); m.bx((0, -0.02, 0.985), (W - 0.09, 0.42, 0.02), IRN, 'drawer', mat=I_, bevel=0.0)
    for sx in (1, -1):
        m.bx((sx * (W / 2 - 0.05), -0.02, 1.025), (0.018, 0.42, 0.08), IRN, 'drawer', mat=I_, bevel=0.0); rivet(m, (sx * 0.21, -0.259, 1.045), (0, -1, 0), 0.016, STL, 'drawer', mat=I_)
    m.tube([(-0.085, -0.255, 1.05), (-0.07, -0.3, 1.03), (0.07, -0.3, 1.03), (0.085, -0.255, 1.05)], 0.014, STL, 'drawer', fuse=None, mat=I_, n=5, sub=1); m.lathe([(0.026, 0), (0.024, 0.01), (0, 0.012)], C('#241a18'), 'drawer', base=(0, -0.258, 1.085), axis=(0, -1, 0), n=8, mat=I_)
    rnd = random.Random(3)
    for i in range(11):
        x = -0.21 + 0.042 * i; m.lathe([(0.034, -0.006), (0.034, 0.006), (0, 0.007)], GLD if i % 3 else STL, 'drawer', base=(x, -0.185 + 0.03 * (i % 2), 1.075), axis=(rnd.uniform(-0.3, 0.3), -1, rnd.uniform(0.1, 0.5)), n=8, mat=B)
    for i in range(8):
        m.lathe([(0.036, -0.006), (0.036, 0.006), (0, 0.007)], GLD if i % 4 else STL, 'drawer', base=(rnd.uniform(-0.2, 0.2), rnd.uniform(-0.12, 0.1), 1.01), axis=(rnd.uniform(-0.4, 0.4), rnd.uniform(-0.4, 0.4), 1), n=8, mat=B)
    # sale flag: hidden behind the crest until it loses its temper
    m.bone('flagc', (0, 0.12, 1.5), 'head'); m.cone((0, 0.13, 1.36), (0, 0.13, 1.6), 0.013, 0.013, IRN, 'flag', n=5, mat=I_); m.bx((0, 0.13, 1.525), (0.36, 0.018, 0.13), CRE, 'flag', mat='srfw_paper', bevel=0.005)
    for x, w in ((-0.1, 0.09), (0.04, 0.13)):
        m.bx((x, 0.118, 1.545), (w, 0.008, 0.03), INK, 'flag', mat='srfw_paper', bevel=0.0)
    m.bx((0, 0.118, 1.495), (0.27, 0.008, 0.022), INK, 'flag', mat='srfw_paper', bevel=0.0)
    # crank, chimney, key, tag
    m.cyl((-0.31, 0.02, 1.2), (-0.37, 0.02, 1.2), 0.036, IRN, 'crank', n=8, bevel=0.008, mat=I_); m.bx((-0.375, -0.05, 1.2), (0.024, 0.17, 0.036), BR, 'crank', mat=B, bevel=0.008); m.cone((-0.375, -0.12, 1.2), (-0.47, -0.12, 1.2), 0.012, 0.012, IRN, 'crank', n=5, mat=I_); m.lathe([(0, 0), (0.026, 0.01), (0.03, 0.04), (0.02, 0.07), (0, 0.075)], INK, 'crank', base=(-0.4, -0.12, 1.2), axis=(-1, 0, 0), n=7, mat='srfw_paper')
    m.lathe([(0.042, 0), (0.038, 0.13), (0.055, 0.14), (0.055, 0.17), (0.036, 0.172), (0.032, 0.14)], IRN, 'head', base=(0.2, 0.19, 1.57), n=9, mat=I_, thr=40)
    for p, r_ in (((0.2, 0.19, 1.78), 0.045), ((0.225, 0.2, 1.86), 0.06), ((0.2, 0.22, 1.96), 0.048)):
        m.ball(p, r_, C('#e6e2da'), 'smoke', mat='srfw_paper', sub=1)
    kd = V((0, 1, 0.12)).normalized(); K0 = V((0, 0.27, 0.68)); KF = frame_zy(kd, (0, 0, 1)); m.cyl(K0 - kd * 0.03, K0 + kd * 0.2, 0.026, STL, 'key', n=8, mat=I_)
    for sx in (1, -1):
        m.torus(K0 + kd * 0.24 + KF @ V((sx * 0.1, 0, 0)), 0.075, 0.024, STL, 'key', rot=KF.to_4x4(), mat=I_, n=11, m=5)
    tagcard(m, (0.31, -0.13, 1.0), 'crank' if False else 'head', d=(0.25, -0.1, -1), side=(0.35, 1, 0), s=1.15, col=TAG, ink=INK, string=0.04)
    # the spring nobody was meant to see
    coil(m, (0, 0.02, 0.8), (0, 0.02, 0.905), 0.085, 0.014, 4, STL, ['body', 'coil'], mat=I_)
    # ---- arms: ball joints, sleeves, parrot-beak claws
    for sx, nm in ((1, 'L'), (-1, 'R')):
        S0 = V((sx * 0.27, 0.02, 0.78)); E0 = V((sx * 0.43, -0.03, 0.6)); W0 = V((sx * 0.45, -0.25, 0.5)); m.bone('arm' + nm, S0, 'chest'); m.bone('fore' + nm, E0, 'arm' + nm); m.bone('claw' + nm, W0, 'fore' + nm); d = (W0 - E0).normalized()
        m.ball(S0, 0.072, BR, 'arm' + nm, mat=B, sub=1); m.cone(S0, E0, 0.034, 0.03, IRN, 'arm' + nm, n=7, mat=I_); m.cone(S0.lerp(E0, 0.3), S0.lerp(E0, 0.85), 0.046, 0.05, COP, 'arm' + nm, n=9, mat=B); m.ball(E0, 0.056, BR, 'fore' + nm, mat=B, sub=1); m.lathe([(0.03, 0.02), (0.055, 0.04), (0.066, 0.17), (0.075, 0.2), (0.06, 0.22), (0, 0.22)], COP, 'fore' + nm, base=E0, axis=d, n=10, mat=B, thr=40)
        F = Fr(W0, frame_zy(d, (0, 0, 1)).to_4x4()); m.cyl(F.p(-0.045, 0, 0.01), F.p(0.045, 0, 0.01), 0.032, STL, 'fore' + nm, n=8, bevel=0.006, mat=I_)
        for s2, bn in ((1, 'fore' + nm), (-1, 'claw' + nm)):
            m.fin([F.p(0, s2 * y, z) for y, z in ((0.012, -0.01), (0.07, 0.03), (0.098, 0.09), (0.075, 0.165), (0.018, 0.21), (0.04, 0.14), (0.045, 0.09), (0.018, 0.045))], 0.055, STL if s2 > 0 else light(STL, 0.1), bn, mat=I_, thr=45)

    ax = {'g1': (wd, 1.0), 'g2': (wd, -1.2), 'g3': (wd, -1.6), 'key': (kd, 1.0)}
    wk = lambda a: {n_: spin(m, n_, v, a * f) for n_, (v, f) in ax.items()}
    tick = lambda t, n_: (int(t * n_) + _ez(min(1, t * n_ % 1 * 1.6), 'b')) / n_
    sm = lambda t, k=1.0, f=1: {'smoke': T(0.03 * sn(t * f), 0, 0.16 * (t * f % 1), 0, 0, 0, max(0.05, k * math.sin(math.pi * min(1, (t * f % 1) * 1.02))))}
    DN = T(0, 0, -0.0)
    m.clip('idle', 2.4, lambda t: legs(m, merge({'body': T(0, 0, -0.008 + 0.008 * sn(t * 4), 0, 2 * sn(t), 0), 'head': R(0, 5 * (seg(t, 0.2, 0.26) - seg(t, 0.62, 0.68)), 16 * (seg(t, 0.2, 0.26) - seg(t, 0.44, 0.5)) - 14 * (seg(t, 0.44, 0.5) - seg(t, 0.62, 0.68))), 'drawer': T(0, -0.045 * bump(t, 0.74, 0.79, 0.86), 0), 'clawL': R(-16 * abs(sn(t * 2)), 0, 0), 'clawR': R(-16 * abs(sn(t * 2, 0.25)), 0, 0), 'armL': R(4 * sn(t * 2), 0, 0), 'armR': R(-4 * sn(t * 2), 0, 0), 'crank': R(8 * sn(t * 2), 0, 0)}, wk(360 * tick(t, 10)), sm(t, 1.0, 2))), True)
    gait(m, dur=0.52, step=0.58, lift=0.1, stance=0.5, bob=0.03, crouch=0.025, sway=0.04, lean=6, roll=9, yaw=9, arm=30, fore=10, bend=4, heel=12, toe=20, extra=lambda t: merge(wk(720 * t), sm(t, 1.2, 1), {'drawer': T(0, -0.05 * abs(sn(t)), 0), 'crank': R(-360 * t, 0, 0), 'head': T(0, 0, 0.012 * sn(t * 2, 0.3)), 'clawL': R(-20 * abs(sn(t)), 0, 0), 'clawR': R(-20 * abs(sn(t, 0.25)), 0, 0)}))
    UPF = T(0, 0, 0.24)
    WIND = {'body': T(0, 0.08, -0.03, -14, 0, 16), 'chest': R(-4, 0, 10), 'head': R(-8, 0, -20), 'armR': R(-110, 26, 0), 'foreR': R(-20, 0, 0), 'clawR': R(-44, 0, 0), 'armL': R(-30, -20, 0), 'crank': R(70, 0, 0)}
    HIT = {'body': T(0, -0.18, -0.06, 16, 0, -16), 'chest': R(6, 0, -18), 'head': R(-10, 0, 26), 'armR': R(-24, -4, 10), 'foreR': R(6, 0, 0), 'armL': R(20, 0, 0), 'drawer': T(0, -0.24, 0), 'flag': UPF, 'crank': R(-160, 0, 0), '@L': T(0, -0.2, 0), '@R': T(0, 0.02, 0, 18)}
    m.clip('attack', 0.6, lambda t: legs(m, merge(seq(t, [(0, {}), (0.29, WIND, 'o'), (0.42, HIT, 'I'), (0.62, {**HIT, 'body': T(0, -0.17, -0.05, 12, 0, -14), 'flag': T(0, 0, 0.215)}, 'b'), (0.8, {'drawer': T(0, -0.05, 0), 'flag': T(0, 0, 0.1)}), (1, {})]), wk(720 * seg(t, 0.2, 0.7)), sm(t, 1.6))), False)
    m.clip('hit', 0.36, lambda t: legs(m, merge(seq(t, [(0, {}), (0.24, {'body': T(0, 0.07, -0.02, -12, 0, 10), 'head': T(0, 0, 0.07, -10, 10, 10), 'drawer': T(0, -0.15, 0), 'flag': T(0, 0, 0.12), 'armL': R(-26, -20, 0), 'armR': R(-34, 24, 0), 'clawL': R(-40, 0, 0), 'clawR': R(-40, 0, 0)}, 'o'), (0.6, {'head': T(0, 0, -0.015, 4, 0, 0)}), (1, {})]), {'coil': P((0, 0, 0.07 * bump(t, 0, 0.24, 0.6)))}, sm(t, 1.8))), False)
    # death: runs down, tick by tick; then the head goes up on its spring, NO SALE, and lies down beside itself
    z = 0.44

    def dead(t):
        SL = {'body': T(0, 0, -0.17, 4, 0, 0), 'chest': R(8, 0, 0), 'legL': R(-52, -22, 0), 'shinL': R(66, 0, 0), 'legR': R(-52, 22, 0), 'shinR': R(66, 0, 0), 'footL': R(-14, 0, 0), 'footR': R(-14, 0, 0), 'armL': R(34, -6, 0), 'armR': R(34, 6, 0), 'foreL': R(24, 0, 0), 'foreR': R(24, 0, 0), 'clawL': R(-30, 0, 0), 'clawR': R(-30, 0, 0)}
        q = tick(min(1, t / 0.4), 4); p = seq(t, [(0, {}), (0.4, SL, 's'), (1, SL)]) if t > 0.4 else {k: [v[i] * q if i < 6 else v[i] for i in range(9)] for k, v in SL.items()}
        up_ = seg(t, 0.44, 0.56); hop = 0.34 * math.sin(math.pi * 0.5 * up_) + 0.05 * math.sin((t - 0.56) * 34) * math.exp(-(t - 0.56) * 12) * (t > 0.56) ; lay = seg(t, 0.66, 0.86) ** 1.8; bn = bump(t, 0.86, 0.9, 0.95)
        h = V((0.0, 0.0, hop)).lerp(V((0.36, -0.36, 0.06 + 0.05 * bn)), lay) if lay > 0 else V((0, 0, hop))
        p['head'] = T(h.x, h.y, h.z - 0.0, 22 * lay, 74 * lay + 5 * sn(t * 5) * up_ * (1 - lay) - 6 * bn, 14 * lay); p['coil'] = T(h.x * 0.93, h.y * 0.93, h.z + 0.02 * lay, 22 * lay, 74 * lay, 0)
        p['drawer'] = T(0, -0.24 * seg(t, 0.46, 0.54) + 0.03 * bn, 0); p['flag'] = T(0, 0, 0.24 * _ez(seg(t, 0.46, 0.56), 'b')); p['crank'] = R(-900 * seg(t, 0.44, 0.7), 0, 0)
        p.update(wk(200 * q + 1500 * seg(t, 0.42, 0.62))); p['smoke'] = T(0, 0, 0.3 * seg(t, 0.44, 0.7), 0, 0, 0, max(0.02, 2.2 * bump(t, 0.42, 0.54, 0.75)))
        return p
    m.clip('death', 1.4, dead, False)


# ------------------------------------------------------------------ mon_frostling
# Freezer-aisle ice creature: a jagged six-sided crystal with a glowing face and a cold core in its belly,
# icicle arms, a ring of floating shards for a crown, a bag of frozen peas stuck in its side. Rides a frost swirl.

@model('mon_frostling', tris=7800, size=1.25)
def mon_frostling(m):
    b(m)
    ICE = C('#8fcdf0'); ICD = C('#3a78b8'); SNOWC = C('#eef7fc'); BAG = C('#3f9a4c'); BAGW = C('#eaf2e4'); PEA = C('#86cc46'); GLOWC = C('#aef4ff'); LABEL = C('#e23b34'); YEL = C('#ffd23a')
    m.keep_col(SNOWC, BAG, BAGW, PEA, LABEL, YEL); m.cavity = 0.5; m.dirt = (ICD, 0.0, 0.0); m.alias = {'srfw_snow': 'srfw_snow', 'srfw_cloth': 'srfw_wax', 'srfw_paper': 'srfw_wax'}; IC = 'srfw_crystal'
    m.bone('body', (0, 0.02, 0.55)); m.bone('chest', (0, 0.02, 0.78), 'body'); m.bone('core', (0, -0.05, 0.62), 'body'); m.bone('head', (0, -0.02, 1.02), 'chest'); m.bone('crown', (0, 0.03, 1.28), 'head'); m.bone('bag', (0, 0.02, 0.5), 'body'); m.bone('swirl', (0, 0.0, 0.7))
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('sh' + nm, (sx * 0.24, 0.06, 0.98), 'chest'); m.bone('arm' + nm, (sx * 0.3, 0.0, 0.92), 'chest'); m.bone('fore' + nm, (sx * 0.47, -0.08, 0.72), 'arm' + nm)
    m.bone('shB', (0, 0.18, 0.92), 'chest')
    DEEP = dark(ICD, 0.4); LT = light(ICE, 0.35)
    # ---- the body: knapped blocks that never quite touch, snow packed in the joints
    m.chunk((0, 0.02, 0.58), (0.36, 0.3, 0.32), ICE, 'body', n=6, seed=4, low=ICD, bevel=0.0)
    m.chunk((0, 0.03, 0.86), (0.6, 0.4, 0.34), ICE, 'chest', cuts=[((0, -0.14, 0.08), (0, -0.8, 0.6)), ((0.2, 0, -0.1), (0.75, 0, -0.65)), ((-0.2, 0, -0.1), (-0.75, 0, -0.65))], n=6, seed=11, low=mix(ICD, ICE, 0.3), bevel=0.015)
    # the head: a skull with its face laid back to the camera, brows like slabs, a jaw that juts
    m.chunk((0, 0.02, 1.18), (0.45, 0.42, 0.38), ICE, 'head', cuts=[((0, -0.15, 0.03), (0, -0.82, 0.57)), ((0.19, 0, -0.08), (0.85, 0, -0.5)), ((-0.19, 0, -0.08), (-0.85, 0, -0.5))], n=9, seed=8, low=mix(ICD, ICE, 0.45), bevel=0.014, depth=(0.07, 0.17))
    m.chunk((0, -0.115, 1.015), (0.35, 0.29, 0.125), ICE, 'head', rot=(10, 0, 0), cuts=[((0.13, -0.1, 0), (0.7, -0.7, 0)), ((-0.13, -0.1, 0), (-0.7, -0.7, 0))], n=3, seed=5, low=ICD, bevel=0.013)
    on = lambda x, z, h=0.0: V((x, -0.135 + 0.695 * (z - 1.21), z)) + V((0, -0.82, 0.57)) * h      # a point on the face
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.fin([on(sx * x, z, 0.006) for x, z in ((0.012, 1.112), (0.05, 1.09), (0.17, 1.12), (0.2, 1.205), (0.13, 1.235), (0.02, 1.16))][::sx], 0.018, DEEP, 'head', mat=IC, thr=50)
        m.fin([on(sx * x, z, 0.02) for x, z in ((0.04, 1.125), (0.1, 1.117), (0.158, 1.15), (0.168, 1.2), (0.105, 1.175))][::sx], 0.02, GLOWC, 'head', mat='glow', thr=50)
        m.chunk(on(sx * 0.108, 1.222, 0.03), (0.225, 0.075, 0.07), LT, 'head', rot=(-35, sx * -24, sx * -10), n=3, seed=20 + sx, bevel=0.01)
        # arms: upper block, forearm block, a fist like an ice bucket
        m.chunk((sx * 0.355, -0.005, 0.865), (0.17, 0.17, 0.24), ICE, 'arm' + nm, rot=(12, sx * -42, 0), n=5, seed=30 + sx, low=ICD, bevel=0.0)
        m.chunk((sx * 0.475, -0.1, 0.7), (0.19, 0.19, 0.25), ICE, 'fore' + nm, rot=(38, sx * -10, 0), n=8, seed=40 + sx, low=mix(ICD, ICE, 0.4), bevel=0.012)
        m.chunk((sx * 0.51, -0.215, 0.545), (0.26, 0.25, 0.21), ICE, 'fore' + nm, rot=(20, 0, sx * 8), n=9, seed=50 + sx, low=mix(ICD, ICE, 0.4), bevel=0.014)
        for dx, dz in ((-0.08, -0.02), (0.0, -0.045), (0.08, -0.02)):
            m.cone((sx * 0.51 + dx, -0.3, 0.52 + dz), (sx * 0.51 + dx * 1.35, -0.45, 0.45 + dz), 0.047, 0.004, LT, 'fore' + nm, n=5, mat=IC)
        crystal(m, (sx * 0.52, -0.05, 0.66), (sx * 0.62, 0.05, 0.86), 0.045, LT, 'fore' + nm, mat=IC)
    m.bx((0, -0.13, 1.085), (0.29, 0.2, 0.03), DEEP, 'head', rot=(12, 0, 0), mat=IC, bevel=0.0)
    for x, h in ((-0.115, 0.06), (-0.04, 0.045), (0.045, 0.05), (0.12, 0.065)):                      # teeth
        m.cone((x, -0.235, 1.068), (x * 1.05, -0.25, 1.075 + h), 0.021, 0.003, SNOWC, 'head', n=4, mat=IC)
    # the cold heart, in a cleft
    hp = lambda x, z, h=0.0: V((x, -0.11 + 0.75 * (z - 0.94), z)) + V((0, -0.8, 0.6)) * h
    m.fin([hp(x, z, 0.004) for x, z in ((0, 0.83), (0.09, 0.885), (0.075, 0.96), (0, 1.0), (-0.075, 0.96), (-0.09, 0.885))], 0.018, DEEP, 'chest', mat=IC, thr=50)
    m.lathe([(0, -0.07), (0.05, -0.02), (0.045, 0.02), (0, 0.075)], GLOWC, 'core', base=hp(0, 0.915, 0.025), axis=(0, 0.6, 0.8), n=6, mat='glow', thr=20)
    # snow on the head and shoulders
    s_ = m.group('snow', voxel=0.02, tris=700, smooth=5)
    m.ell((0, 0.05, 1.37), (0.2, 0.17, 0.055), SNOWC, 'head', fuse=s_, mat='srfw_snow'); m.ell((0.25, 0.04, 1.025), (0.15, 0.15, 0.06), SNOWC, 'chest', fuse=s_, mat='srfw_snow'); m.ell((-0.25, 0.04, 1.025), (0.15, 0.15, 0.06), SNOWC, 'chest', fuse=s_, mat='srfw_snow'); m.ell((0, 0.16, 1.01), (0.2, 0.1, 0.06), SNOWC, 'chest', fuse=s_, mat='srfw_snow'); m.sculpt(s_, s_lumps(8, 0.02))
    for x, L_ in ((-0.2, 0.09), (0.2, 0.1)):
        m.cone((x, -0.04, 1.33), (x * 1.06, -0.05, 1.33 - L_), 0.022, 0.002, LT, 'head', n=5, mat=IC)
    # shards: crown, shoulders, back
    for p0, p1, r_, bn in (((0, 0.04, 1.3), (0.0, 0.1, 1.78), 0.075, 'crown'), ((0.1, 0.03, 1.29), (0.24, 0.08, 1.62), 0.06, 'crown'), ((-0.1, 0.03, 1.29), (-0.26, 0.07, 1.66), 0.062, 'crown'), ((0.04, 0.12, 1.28), (0.1, 0.32, 1.6), 0.055, 'crown'), ((-0.06, -0.06, 1.3), (-0.09, -0.1, 1.5), 0.04, 'crown'),
                           ((0.25, 0.05, 0.98), (0.47, 0.12, 1.36), 0.075, 'shL'), ((0.3, 0.0, 0.94), (0.56, -0.02, 1.16), 0.058, 'shL'), ((0.22, 0.12, 0.98), (0.34, 0.26, 1.24), 0.05, 'shL'), ((-0.25, 0.05, 0.98), (-0.5, 0.1, 1.32), 0.075, 'shR'), ((-0.3, 0.0, 0.94), (-0.54, -0.04, 1.12), 0.058, 'shR'), ((-0.22, 0.12, 0.98), (-0.32, 0.27, 1.27), 0.05, 'shR'),
                           ((0, 0.18, 0.92), (0.03, 0.48, 1.24), 0.075, 'shB'), ((0.09, 0.17, 0.82), (0.18, 0.42, 0.98), 0.055, 'shB'), ((-0.09, 0.17, 0.82), (-0.2, 0.42, 1.02), 0.055, 'shB')):
        crystal(m, p0, p1, r_, mix(ICE, SNOWC, 0.25), bn, mat=IC)
    # ---- the bag: printed film, torn open at the top, sealed and crimped at the bottom
    rnd = random.Random(6); N_ = 26; tear = [rnd.uniform(-1, 1) for _ in range(N_)]
    def bagp(u, v):
        i = int(round(u * N_)) % N_; a = math.tau * u; fl = 1 - v; top = 0.62 + 0.06 * tear[i] + 0.03 * (-1) ** i; z = 0.14 + (top - 0.14) * v
        rx = 0.1 + 0.2 * math.sin(math.pi * (0.12 + 0.62 * v)) + 0.09 * max(0, v - 0.75) * 4 * 0.6 + 0.07 * fl; ry = 0.03 + 0.2 * math.sin(math.pi * 0.62 * v ** 0.8 + 0.02) + 0.06 * max(0, v - 0.75) * 2.4
        k = 1 + 0.045 * math.sin(a * 7 + v * 6) * v * (1.3 - v) * 2 + 0.03 * math.sin(a * 13 + 2) * v
        return V((rx * k * math.cos(a), 0.02 + ry * k * math.sin(a), z))
    m.sheet(bagp, N_, 6, 0.014, BAG, 'bag', mat='srfw_wax', closed=True, thr=70, back=1.25, vc=lambda u, v: BAGW if 0.24 < v < 0.62 and abs(math.sin(math.pi * (u - 0.25))) > 0.3 else (dark(BAG, 0.75) if v < 0.1 else light(BAG, 0.35) if v > 0.95 else BAG))
    m.bx((0, 0.02, 0.105), (0.36, 0.022, 0.085), light(BAG, 0.2), 'bag', mat='srfw_wax', bevel=0.004)
    for k in range(9):
        m.bx((-0.16 + 0.04 * k, 0.006, 0.105), (0.012, 0.01, 0.08), dark(BAG, 0.6), 'bag', mat='srfw_wax', bevel=0.0)
    fr = lambda x, z, h: V((x, 0.02 - 0.235 * math.sqrt(max(0.1, 1 - (x / 0.31) ** 2)) - h, z))          # print on the front: a pod with a smile
    m.fin([fr(0.11 * math.cos(math.tau * k / 12) + 0.0, 0.36 + 0.055 * math.sin(math.tau * k / 12), 0.006) for k in range(12)], 0.018, dark(BAG, 0.8), 'bag', mat='srfw_wax', thr=60)
    for k in (-1, 0, 1):
        rivet(m, fr(0.055 * k, 0.362, 0.012), (0, -1, 0), 0.032, PEA, 'bag', mat='srfw_wax', k=8)
    burst(m, fr(0.19, 0.47, 0.02), V((0.5, -1, 0.2)), 0.065, YEL, LABEL, 'bag')
    # ---- peas
    for i in range(16):
        a = i * 2.4; rr = 0.5 + 0.13 * ((i * 7) % 5) / 5; m.ball((rr * math.cos(a), rr * math.sin(a), 0.42 + 0.052 * ((i * 5) % 13)), 0.029 + 0.008 * (i % 3), PEA if i % 4 else light(PEA, 0.35), 'swirl', mat='srfw_wax', sub=1)
    for i in range(9):
        a = math.tau * i / 9 + 0.2; m.ball((0.215 * math.cos(a), 0.02 + 0.19 * math.sin(a), 0.565 + 0.012 * (i % 3)), 0.034, PEA if i % 3 else light(PEA, 0.3), 'bag', mat='srfw_wax', sub=1)

    fl = lambda t, f=1, k=1.0: {'swirl': T(0, 0, 0.03 * sn(t * 2), 5 * sn(t), 5 * sn(t, 0.25), 360 * t * f, k), 'core': P(s=1 + 0.12 * sn(t * 2)), 'crown': R(1.5 * sn(t * 2, 0.2), 0, 0), 'shL': R(0, 2.5 * sn(t * 2, 0.1), 0), 'shR': R(0, -2.5 * sn(t * 2, 0.2), 0), 'shB': R(2.5 * sn(t * 2, 0.3), 0, 0)}
    m.clip('idle', 2.8, lambda t: merge({'body': T(0.02 * sn(t), 0, 0.03 * sn(t * 2), 0, 2 * sn(t), 4 * sn(t, 0.2)), 'chest': R(3 * sn(t * 2, 0.15), 0, 3 * sn(t)), 'head': R(-3 * sn(t * 2, 0.2), 6 * sn(t, 0.3), 8 * sn(t, 0.1)), 'bag': R(5 * sn(t * 2, 0.35), 5 * sn(t, 0.4), 0), 'armL': R(5 * sn(t * 2, 0.2), 4 * sn(t * 2), 0), 'armR': R(5 * sn(t * 2, 0.35), -4 * sn(t * 2), 0), 'foreL': R(-8 + 6 * sn(t * 2, 0.4), 0, 0), 'foreR': R(-8 + 6 * sn(t * 2, 0.5), 0, 0)}, fl(t)), True)
    m.clip('move', 0.9, lambda t: merge({'body': T(0.03 * sn(t), 0, 0.03 + 0.04 * sn(t * 2), 15, 4 * sn(t, 0.1), 5 * sn(t)), 'chest': R(3 * sn(t * 2), 0, -5 * sn(t)), 'head': R(-13, 0, 0), 'bag': R(20 + 9 * sn(t * 2, 0.3), 5 * sn(t, 0.3), 0), 'armL': R(32 + 12 * sn(t), -10, 0), 'armR': R(32 - 12 * sn(t), 10, 0), 'foreL': R(-14 + 8 * sn(t, 0.15), 0, 0), 'foreR': R(-14 - 8 * sn(t, 0.15), 0, 0)}, fl(t)), True)
    WIND = {'body': T(0, 0.12, 0.08, -12, 0, 0), 'chest': R(-14, 0, 0), 'head': R(6, 0, 0), 'armL': R(-128, -26, 0), 'armR': R(-128, 26, 0), 'foreL': R(-30, 0, 0), 'foreR': R(-30, 0, 0), 'core': P(s=1.5), 'crown': P((0, 0, 0.03), (0, 0, 0), 1.15)}
    HIT = {'body': T(0, -0.24, -0.06, 20, 0, 0), 'chest': R(22, 0, 0), 'head': R(-26, 0, 0), 'armL': R(-30, 14, 0), 'armR': R(-30, -14, 0), 'foreL': R(8, 0, 0), 'foreR': R(8, 0, 0), 'bag': R(-22, 0, 0), 'core': P(s=1.1)}
    m.clip('attack', 0.6, lambda t: merge(seq(t, [(0, {}), (0.29, WIND, 'o'), (0.43, HIT, 'I'), (0.56, {**HIT, 'bag': R(14, 0, 0)}, 'o'), (1, {})]), {'swirl': T(0, 0, 0, 0, 0, 360 * ease(t), 1 - 0.25 * bump(t, 0.1, 0.29, 0.4) + 0.4 * bump(t, 0.38, 0.52, 0.95))}), False)
    m.clip('hit', 0.36, lambda t: merge(seq(t, [(0, {}), (0.23, {'body': T(0, 0.12, 0.02, -14, 0, 10), 'chest': R(-12, 0, 8), 'head': R(-16, 10, 0), 'bag': R(20, 0, 0), 'shL': T(0.05, 0, 0.04), 'shR': T(-0.05, 0, 0.04), 'shB': T(0, 0.06, 0.03), 'crown': T(0, 0, 0.06), 'armL': R(-20, -26, 0), 'armR': R(-20, 26, 0)}, 'o'), (1, {})]), {'swirl': T(0, 0, 0, 0, 0, 20 * bump(t, 0, 0.3, 1), 1 + 0.3 * bump(t, 0, 0.25, 0.9))}), False)
    # death: cracks, drops, every shard its own way, the bag settles over nothing and the peas are everywhere
    fall_apart(m, {
        'body': ((0, 0.05, 0.2), (12, 8, 30), 0.0), 'bag': ((0.02, 0.0, 0.17), (-82, 0, 20), 0.06), 'chest': ((0.08, 0.16, 0.2), (62, 12, 40), 0.03), 'core': ((0.02, -0.5, 0.09), (0, 0, 0), 0.08), 'head': ((-0.32, -0.36, 0.17), (28, -34, 24), 0.1), 'crown': ((-0.62, -0.1, 0.1), (78, 0, 60), 0.06),
        'shL': ((0.72, 0.2, 0.09), (0, 74, 20), 0.05), 'shR': ((-0.66, 0.4, 0.09), (0, -76, -10), 0.08), 'shB': ((0.15, 0.8, 0.1), (-50, 0, 0), 0.04), 'armL': ((0.62, -0.28, 0.12), (0, 62, 10), 0.09), 'foreL': ((0.78, -0.5, 0.13), (70, 0, 30), 0.12), 'armR': ((-0.72, -0.5, 0.12), (0, -60, 0), 0.06), 'foreR': ((-0.55, -0.82, 0.13), (70, 0, -30), 0.1),
    }, dur=1.2, wobble='chest', extra=lambda t: {'swirl': P((0, 0, -0.5 * seg(t, 0.2, 0.55) ** 2 + 0.06 * bump(t, 0.55, 0.62, 0.7)), (0, 0, 50 * seg(t, 0, 0.7)), (1 + 0.55 * seg(t, 0.1, 0.6), 1 + 0.55 * seg(t, 0.1, 0.6), 1 - 0.93 * seg(t, 0.15, 0.55))), 'core': P(s=max(0.05, 1 + 0.6 * bump(t, 0, 0.1, 0.25) - 0.95 * seg(t, 0.5, 0.95)))})


# ------------------------------------------------------------------ mon_wisp
# Floating light: a glowing core with a soft face, wrapped in a shell of flame tongues (plain colour so the
# game's tints read: only the core glows), three tails that trail and wave.

@model('mon_wisp', tris=6400, size=1.2)
def mon_wisp(m):
    b(m)
    SH = C('#4fbfae'); SHD = C('#1f6f7c'); TIPC = C('#c4fff0'); CORE = C('#8effe6'); TAG = C('#ecd9a6'); STRG = C('#c8563c'); MIT = C('#d8483a'); BRS = C('#d9a83c'); STL = C('#b9c2cc')
    m.keep_col(TAG, STRG, MIT, BRS, STL); m.cavity = 0.3; m.dirt = (SHD, 0.0, 0.0); m.alias = {'srfw_paper': 'srfw_cloth', 'srfw_iron': 'srfw_brass'}
    Z = 0.86; O = V((0, 0, Z)); m.bone('body', O); m.bone('core', O + V((0, -0.06, 0)), 'body'); m.bone('flT', O + V((0, 0.03, 0.27)), 'body'); m.bone('flT2', O + V((0.02, 0.07, 0.55)), 'flT'); m.bone('flL', O + V((0.24, 0.03, 0.12)), 'body'); m.bone('flR', O + V((-0.24, 0.03, 0.12)), 'body')
    for nm, x, y in (('tA', 0.0, 0.12), ('tB', 0.14, 0.02), ('tC', -0.14, 0.02)):
        m.bone(nm + '1', O + V((x, y, -0.22)), 'body'); m.bone(nm + '2', O + V((x * 1.5, y * 1.7 + 0.03, -0.46)), nm + '1')
    m.bone('tag', O + V((0.12, -0.27, -0.2)), 'body')
    MT = 'srfw_wax'; g = m.group('flame', voxel=0.0155, tris=3000, smooth=4)
    m.ell(O, (0.35, 0.32, 0.33), SH, 'body', fuse=g, mat=MT); m.ell(O + V((0, 0.03, 0.16)), (0.29, 0.27, 0.27), SH, 'body', fuse=g, mat=MT)
    m.tube([O + V(p) for p in ((0, 0.03, 0.26), (-0.05, 0.06, 0.45), (0.05, 0.1, 0.62), (0.15, 0.09, 0.76), (0.16, 0.03, 0.86))], [0.23, 0.165, 0.1, 0.05, 0.006], SH, fuse=g, mat=MT, n=10, bones=['body', 'flT', 'flT2', 'flT2', 'flT2'])
    for sx, nm in ((1, 'flL'), (-1, 'flR')):
        m.tube([O + V((sx * p[0], p[1], p[2])) for p in ((0.2, 0.03, 0.08), (0.36, 0.06, 0.17), (0.43, 0.09, 0.31), (0.38, 0.1, 0.43))], [0.15, 0.105, 0.055, 0.005], SH, fuse=g, mat=MT, n=9, bones=['body', nm, nm, nm])
        m.tube([O + V((sx * p[0], p[1], p[2])) for p in ((0.14, 0.13, 0.22), (0.24, 0.2, 0.38), (0.22, 0.24, 0.53))], [0.12, 0.07, 0.005], SH, fuse=g, mat=MT, n=8, bones=['body', nm, nm])
    for nm, x, y, L_ in (('tA', 0.0, 0.14, 1.15), ('tB', 0.16, 0.03, 0.95), ('tC', -0.16, 0.03, 0.9)):
        s = 1 if x >= 0 else -1; m.tube([O + V((x * 0.7, y, -0.14)), O + V((x * 1.1, y * 1.4, -0.3)), O + V((x * 1.5 + 0.03, y * 1.9 + 0.02, -0.45 * L_)), O + V((x * 1.8 + s * 0.07, y * 2.4 + 0.07, -0.56 * L_)), O + V((x * 1.9 + s * 0.12, y * 2.6 + 0.16, -0.58 * L_))], [0.19, 0.12, 0.075, 0.04, 0.005], SH, fuse=g, mat=MT, n=9, bones=['body', nm + '1', nm + '1', nm + '2', nm + '2'])
    def swirl(P_, N_):
        q = P_ - np.array(O); a = np.arctan2(q[:, 1], q[:, 0]); return 0.017 * np.sin(a * 5 + q[:, 2] * 11 + 1.3 * np.sin(q[:, 2] * 7)) * np.clip((q[:, 1] + 0.22) * 5, 0, 1)
    m.sculpt(g, swirl); m.sculpt(g, s_groove([O + V((-0.17, -0.3, 0.02)), O + V((0, -0.33, 0.02)), O + V((0.17, -0.3, 0.02))], 0.13, 0.02))
    def shade(P_, C_):
        q = P_ - np.array(O); r_ = np.sqrt((q ** 2).sum(1)); a = np.arctan2(q[:, 1], q[:, 0]); st_ = np.sin(a * 5 + q[:, 2] * 11 + 1.3 * np.sin(q[:, 2] * 7)); k = np.clip((r_ - 0.3) / 0.42, 0, 1)[:, None]; s_ = (np.clip(st_, 0, 1) * 0.4 * np.clip((q[:, 1] + 0.2) * 5, 0, 1))[:, None]
        C_ = C_ + (np.array(TIPC) - C_) * k * 0.85; C_ = C_ + (np.array(light(SH, 0.4)) - C_) * s_; dn = np.clip((-q[:, 2] - 0.05) * 2.2, 0, 0.6)[:, None] * (1 - k)
        return C_ + (np.array(SHD) - C_) * dn
    m.pattern(g, shade)
    # ---- face: a window into the light, and what is looking out of it
    f0 = O + V((0, 0.0, 0.03)); FT = Euler((rad(-24), 0, 0)).to_matrix(); on = lambda x, z, h=0.0: f0 + FT @ V((x, -(0.325 + h) * math.sqrt(max(0.05, 1 - (x / 0.4) ** 2 - (z / 0.42) ** 2)), z))
    ed = lambda a: (1 + 0.045 * math.sin(a * 5) + 0.03 * math.sin(a * 7 + 1))
    m.sheet(lambda u, v: on(0.235 * v * math.cos(math.tau * u) * ed(math.tau * u), 0.2 * v * math.sin(math.tau * u) * ed(math.tau * u) + 0.0, 0.024 - 0.024 * v ** 3), 30, 3, 0.012, CORE, 'core', mat='lamp', closed=True, flip=False, thr=180)
    INK = C('#0e2a38')
    for sx in (1, -1):                                               # half-shut, tilted eyes with a hot pupil
        m.sheet(lambda u, v, sx=sx: on(sx * 0.098 + 0.056 * math.cos(math.pi * u) * (1 if True else 1), 0.045 + (-0.052 * math.sin(math.pi * u)) * v + sx * 0.0 + 0.42 * (0.056 * math.cos(math.pi * u)) * sx, 0.034), 8, 2, 0.014, INK, 'core', mat=MT, thr=60)
        m.ball(on(sx * 0.09, 0.022, 0.046), 0.0165, C('#fff6c0'), 'core', mat='lamp', sub=1)
    gr = lambda u: -0.052 - 0.055 * math.cos(u * 1.35) + 0.03 * u
    m.sheet(lambda u, v: on(0.135 * (u * 2 - 1), gr(u * 2 - 1) + 0.0 - 0.05 * v * math.cos((u * 2 - 1) * 1.5), 0.032), 10, 1, 0.012, INK, 'core', mat=MT, thr=60)
    for u in (-0.62, -0.2, 0.22, 0.64):
        x = 0.135 * u; z = gr(u) - 0.002; m.cone(on(x, z, 0.045), on(x + 0.004, z - 0.04 * math.cos(u * 1.3), 0.045), 0.017, 0.002, TIPC, 'core', n=4, mat=MT)
    # ---- claim tag on a string
    m.tube([O + V(p) for p in ((-0.27, -0.13, -0.09), (-0.15, -0.29, -0.17), (0.0, -0.33, -0.2), (0.12, -0.31, -0.2), (0.26, -0.18, -0.1), (0.33, 0.04, -0.03), (0.0, 0.33, -0.02), (-0.33, 0.04, -0.03), (-0.27, -0.13, -0.09))], 0.013, STRG, 'body', fuse=None, mat='srfw_cloth', n=5, sub=2)
    tagcard(m, O + V((0.12, -0.32, -0.2)), 'tag', d=(0.05, -0.12, -1), side=(1, 0.2, 0.12), s=1.6, col=TAG, ink=STRG, string=0.05)
    # ---- never handed in
    ITS = {'itA': O + V((0.56, -0.1, 0.14)), 'itB': O + V((-0.42, -0.36, -0.12)), 'itC': O + V((-0.14, 0.55, 0.22))}
    for nm, q in ITS.items():
        m.bone(nm, q)
    q = ITS['itA']; F = Fr(q, (12, 24, 30)); m.ell(F.p(0, 0, 0.03), (0.066, 0.04, 0.078), MIT, 'itA', rot=F.R.to_4x4(), fuse=None, mat='srfw_cloth', sub=2); m.ell(F.p(0.068, 0, 0.0), (0.028, 0.028, 0.048), MIT, 'itA', rot=(F.R @ Euler((0, rad(38), 0)).to_matrix()).to_4x4(), fuse=None, mat='srfw_cloth', sub=1); m.lathe([(0.044, 0), (0.054, 0.006), (0.054, 0.045), (0.044, 0.05)], C('#f0e4cc'), 'itA', base=F.p(0, 0, -0.095), axis=F.d(0, 0, 1), n=9, mat='srfw_cloth')
    q = ITS['itB']; F = Fr(q, (0, 40, 40)); m.torus(F.p(0, 0, 0.09), 0.045, 0.014, BRS, 'itB', rot=(F.R @ Euler((rad(90), 0, 0)).to_matrix()).to_4x4(), mat='srfw_brass', n=10, m=5); m.cone(F.p(0, 0, 0.05), F.p(0, 0, -0.11), 0.012, 0.012, BRS, 'itB', n=6, mat='srfw_brass')
    for z, w in ((-0.1, 0.05), (-0.065, 0.036)):
        m.bx(F.p(w / 2, 0, z), (w, 0.014, 0.02), BRS, 'itB', rot=F.R.to_4x4(), mat='srfw_brass', bevel=0.004)
    q = ITS['itC']; F = Fr(q, (20, -35, 0)); m.ell(F.p(0, 0, 0.1), (0.04, 0.014, 0.056), STL, 'itC', rot=F.R.to_4x4(), fuse=None, mat='srfw_brass', sub=2); m.cone(F.p(0, 0, 0.055), F.p(0, 0, -0.12), 0.009, 0.014, STL, 'itC', n=5, mat='srfw_brass')

    def wav(t, a=8, f=1, bk=0.0):
        o = {'flT': R(a * 0.8 * sn(t * f, 0.1) + bk * 0.5, a * sn(t * f, 0.35), 0), 'flT2': R(a * 1.4 * sn(t * f, -0.08) + bk, a * 1.6 * sn(t * f, 0.17), 0), 'flL': R(a * 0.6 * sn(t * f, 0.6) + bk * 0.4, a * sn(t * f, 0.2), 0), 'flR': R(a * 0.6 * sn(t * f, 0.1) + bk * 0.4, -a * sn(t * f, 0.7), 0), 'core': P(s=1 + 0.03 * sn(t * 2 * f)), 'tag': R(a * sn(t * f, 0.2) + bk * 0.5, a * sn(t * f, 0.5), 0)}
        for i, n_ in enumerate(('tA', 'tB', 'tC')):
            o[n_ + '1'] = R(bk + a * 0.7 * sn(t * f, 0.3 + 0.3 * i), 0, a * sn(t * f, 0.2 + 0.35 * i)); o[n_ + '2'] = R(bk + a * 1.3 * sn(t * f, 0.12 + 0.3 * i), 0, a * 1.4 * sn(t * f, 0.0 + 0.35 * i))
        return o
    def orb_(t, k=1.0, drop=None):
        o = {}
        for i, (nm, q) in enumerate(ITS.items()):
            a = Matrix.Rotation(rad(-360 * t), 3, 'Z') @ ((q - O) * k); l = O + a + V((0, 0, 0.05 * sn(t * 2, i * 0.33))) - q; tl = (0, 0, 0)
            if drop is not None:
                d = drop(i); l.z += (0.05 - q.z) * d; tl = [x * d for x in ((80, 0, 0), (90, 0, 0), (75, 0, 20))[i]]
            o[nm] = P(tuple(l), (tl[0], tl[1], -360 * t + tl[2]))
        return o
    m.clip('idle', 3.0, lambda t: merge({'body': T(0.03 * sn(t), 0, 0.045 * sn(t * 2), 2 * sn(t * 2, 0.2), 4 * sn(t, 0.1), 5 * sn(t))}, wav(t, 8, 2), orb_(t)), True)
    m.clip('move', 1.0, lambda t: merge({'body': T(0.05 * sn(t), 0, 0.05 * sn(t * 2), 9 + 3 * sn(t * 2, 0.2), 7 * sn(t, 0.2), 4 * sn(t))}, wav(t, 11, 2, 24), orb_(t)), True)
    WIND = {'body': T(0, 0.16, 0.1, -26, 0, 0, 0.86), 'core': P(s=0.9), 'flL': R(0, -34, 0), 'flR': R(0, 34, 0)}
    HIT = {'body': T(0, -0.42, -0.08, 24, 0, 0, 1.16), 'core': P(s=1.14), 'flL': R(0, 26, -46), 'flR': R(0, -26, 46), 'flT': R(-40, 0, 0), 'flT2': R(-40, 0, 0), 'tag': R(-60, 0, 0)}
    m.clip('attack', 0.6, lambda t: merge(seq(t, [(0, {}), (0.28, WIND, 'o'), (0.42, HIT, 'I'), (0.56, {**HIT, 'body': T(0, -0.38, -0.05, 14, 0, 0, 1.05)}, 'o'), (1, {})]), wav(t, 10, 2, 0), orb_(ease(t), 1 - 0.3 * bump(t, 0.1, 0.28, 0.4) + 0.25 * bump(t, 0.36, 0.5, 0.9))), False)
    m.clip('hit', 0.36, lambda t: merge(seq(t, [(0, {}), (0.22, {'body': P((0, 0.14, 0.02), (-18, 10, 0), (1.18, 1.18, 0.74)), 'core': P(s=0.92), 'flT': R(-24, 0, 0), 'flT2': R(-34, 0, 0)}, 'o'), (0.55, {'body': P((0, 0.04, 0.02), (4, 0, 0), (0.9, 0.9, 1.14))}), (1, {})]), wav(t, 14, 2), orb_(0, 1 + 0.2 * bump(t, 0, 0.25, 0.8))), False)
    # death: swells up with indignation, goes out like a candle, and drops everything it was keeping
    def dead(t):
        k = seg(t, 0.0, 0.2); o = seg(t, 0.22, 0.46); s = max(0.004, (1 + 0.32 * k) * (1 - o))
        fall_ = lambda i: seg(t, 0.3 + 0.04 * i, 0.6 + 0.05 * i) ** 2 - 0.1 * bump(t, 0.6 + 0.05 * i, 0.67 + 0.05 * i, 0.76 + 0.05 * i)
        return merge(wav(t, 14, 3), {'body': P((0, 0, 0.1 * k + 0.12 * o), (0, 0, 40 * k + 260 * o), (s, s, s * (1 + 0.9 * o)))}, orb_(0.12 * seg(t, 0, 0.6), 1 + 0.12 * k, fall_))
    m.clip('death', 1.1, dead, False)


# ------------------------------------------------------------------ mon_dustling
# Dust-and-lint elemental: a scruffy ball of dust bunnies that tumbles along. Two mismatched four-hole buttons
# for eyes and a lost sock for a nightcap stay upright on a bone that cancels the roll; threads, a coin and tufts
# go round with the ball; a till receipt streams out behind.

def button(m, c, d, r, col, bone, thread=WHITE):
    c, d = V(c), V(d).normalized()
    Q = _align(d)
    m.cyl(c - d * 0.014, c + d * 0.018, r, col, bone, n=12, mat='gloss', bevel=0.008)
    m.torus(c + d * 0.018, r * 0.84, r * 0.14, light(col, 0.3), bone, rot=Q, mat='gloss', n=12, m=4)
    u = Q @ V((1, 0, 0)); v = Q @ V((0, 1, 0))
    for a, b in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
        h = c + (u * a + v * b) * r * 0.26
        m.cyl(h + d * 0.012, h + d * 0.025, r * 0.14, dark(col, 0.3), bone, n=6)
    for ang in (45, -45):
        m.box(c + d * 0.029, (r * 0.95, r * 0.12, 0.012), thread, bone, rot=Q @ Matrix.Rotation(math.radians(ang), 3, 'Z'))


@model('mon_dustling', tris=7600, size=0.8)
def mon_dustling(m):
    b(m)
    LINT = C('#a89cae'); LD = C('#665a72'); B1 = C('#d8432f'); B2 = C('#2f74c8'); SOCK = C('#f2ece0'); STRP = C('#d23c34'); ZIP = C('#c9ccd4'); TAPE = C('#3b4668'); PAP = C('#f6f1e2'); COIN = C('#f0bc3c'); THR = [C('#e8842c'), C('#4a9a4c'), C('#3a6fc0')]
    m.keep_col(B1, B2, SOCK, STRP, ZIP, TAPE, PAP, COIN, *THR); m.airborne = {'attack'}; m.dirt = (C('#5c5048'), 0.12, 0.5); m.alias = {'srfw_wax': 'srfw_paper', 'srfw_cloth': 'srfw_fur', 'srfw_canvas': 'srfw_fur'}
    O = V((0, 0.02, 0.42)); m.bone('body', O); m.bone('puff', V((0, 0.02, 0.12)), 'body'); m.bone('face', O + V((0, -0.2, 0.02)), 'body'); m.bone('hat', O + V((0.03, 0.05, 0.27)), 'body'); m.bone('hat2', O + V((0.13, 0.12, 0.45)), 'hat'); m.bone('hat3', O + V((0.3, 0.1, 0.42)), 'hat2'); m.bone('rcpt', O + V((-0.12, 0.27, 0.1)), 'body'); m.bone('rcpt2', O + V((-0.2, 0.5, 0.08)), 'rcpt')
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('foot' + nm, (sx * 0.15, 0.0, 0.1), 'body'); m.bone('arm' + nm, O + V((sx * 0.29, -0.03, -0.02)), 'body')
    g = m.group('lint', voxel=0.0165, tris=1500, smooth=4); FU = 'srfw_fur'
    m.ell(O, (0.32, 0.3, 0.29), LINT, 'puff', fuse=g, mat=FU); m.ell(O + V((0, 0.02, 0.14)), (0.25, 0.24, 0.19), LINT, 'puff', fuse=g, mat=FU); m.ell(O + V((0, 0.12, -0.08)), (0.27, 0.24, 0.2), LINT, 'puff', fuse=g, mat=FU)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.ell((sx * 0.15, -0.03, 0.07), (0.095, 0.125, 0.07), LINT, 'foot' + nm, fuse=g, mat=FU); m.ell(O + V((sx * 0.35, -0.08, -0.05)), (0.085, 0.085, 0.085), LINT, 'arm' + nm, fuse=g, mat=FU); m.cap(O + V((sx * 0.24, -0.02, 0.0)), O + V((sx * 0.34, -0.07, -0.05)), 0.06, 0.055, LINT, 'arm' + nm, fuse=g, mat=FU)
    m.sculpt(g, s_lumps(4.5, 0.035)); m.paint((0, 0, 0.05), (0.5, 0.5, 0.2), LD, 0.75, group=g); m.paint(O + V((0, 0, 0.33)), (0.35, 0.35, 0.16), light(LINT, 0.35), 0.7, group=g); m.paint(O + V((0, -0.26, 0.0)), (0.2, 0.1, 0.16), light(LINT, 0.22), 0.55, group=g)
    m.scatter('lint', 430, 0.088, 0.026, lambda p, n: V((-(p.y) + 0.3 * n.x, p.x + 0.3 * n.y, -0.35)), region=lambda p, n: 0.0 if p.z < 0.1 or (n.y < -0.4 and abs(p.x) < 0.21 and -0.12 < p.z - O.z < 0.24) else 1.0, lift=0.3, bend=0.75, seed=5, spacing=0.036, tip=1.35, root=0.74, jit=0.45, mat=FU, vary=0.45, soft=0.6)
    # ---- buttons, badly matched, and a zip
    def btn(p, n, r_, col, th, sq=False):
        F = frame_zy(n, (0.15, 0, 1)); m.lathe([(0, -0.01), (r_, -0.008), (r_ * 1.04, 0.01), (r_ * 0.92, 0.024), (r_ * 0.76, 0.024), (r_ * 0.68, 0.013), (0, 0.013)], col, 'face', base=p, axis=n, n=14, mat='srfw_wax', thr=45)
        for a in range(4):
            q = p + n * 0.014 + F @ V((r_ * 0.26 * (-1) ** a, r_ * 0.26 * (1 if a < 2 else -1), 0)); m.lathe([(r_ * 0.13, 0.0), (0, 0.001)], BLACK, 'face', base=q, axis=n, n=6, mat='srfw_wax')
        for s_ in (1, -1):
            m.bx(p + n * 0.019, (r_ * 0.11, r_ * 0.78, 0.012), th, 'face', rot=(F @ Euler((0, 0, rad(45 * s_))).to_matrix()).to_4x4(), mat=FU, bevel=0.0)
    m.stud('lint', O + V((0.108, 0, 0.115)), (0.28, -1, 0.42), lambda p, n: btn(p + n * 0.012, n, 0.092, B1, PAP)); m.stud('lint', O + V((-0.112, 0, 0.11)), (-0.28, -1, 0.42), lambda p, n: btn(p + n * 0.012, n, 0.07, B2, COIN))
    for sx, a in ((1, 24), (-1, 16)):                              # brows: two bits of thread
        m.stud('lint', O + V((sx * 0.115, 0, 0.212)), (sx * 0.28, -1, 0.5), lambda p, n, sx=sx, a=a: m.bx(p + n * 0.014, (0.13, 0.026, 0.026), LD, 'face', rot=(-15, sx * a, sx * 14), mat=FU, bevel=0.009))
    zz = lambda x: -0.015 - 0.045 * math.cos(x * 9) + 0.12 * abs(x) - (0.02 if x > 0.1 else 0)
    zp = [O + V((x, -0.345 * math.sqrt(1 - (x / 0.345) ** 2 - (zz(x) / 0.345) ** 2), zz(x))) for x in [-0.17 + 0.034 * k for k in range(11)]]
    m.strap('lint', zp, 0.078, TAPE, mat=FU, th=0.012, bone='face'); m.strap('lint', zp, 0.032, BLACK, mat=FU, th=0.018, bone='face')
    def teeth(skins):
        for i, q in enumerate(zp[:-1]):
            for j in range(2):
                p, n, *_ = skins['lint'].near(q.lerp(zp[i + 1], j * 0.5)); s_ = (-1) ** j; m.bx(p + n * 0.022 + V((0, 0, 0.012 * s_)), (0.016, 0.016, 0.026), ZIP, 'face', mat='srfw_brass', bevel=0.0)
        p, n, *_ = skins['lint'].near(zp[-1]); m.bx(p + n * 0.026, (0.03, 0.02, 0.04), ZIP, 'face', mat='srfw_brass', bevel=0.005); m.bx(p + n * 0.032 + V((0.012, 0, -0.05)), (0.02, 0.01, 0.06), ZIP, 'face', rot=(0, 16, 0), mat='srfw_brass', bevel=0.004)
    m.later(teeth)
    # ---- the odd sock
    SP = [O + V(p) for p in ((0.0, 0.04, 0.2), (0.03, 0.06, 0.32), (0.09, 0.1, 0.43), (0.2, 0.12, 0.475), (0.31, 0.1, 0.42), (0.37, 0.07, 0.3))]; SR_ = [0.175, 0.155, 0.12, 0.095, 0.085, 0.05]
    def sp3(v):
        x = v * (len(SP) - 1); i = min(int(x), len(SP) - 2); k = x - i; P0, P1, P2, P3 = SP[max(0, i - 1)], SP[i], SP[i + 1], SP[min(len(SP) - 1, i + 2)]; q = P1 * 2 + (P2 - P0) * k + (P0 * 2 - P1 * 5 + P2 * 4 - P3) * k * k + (P1 * 3 - P0 - P2 * 3 + P3) * k ** 3; return q * 0.5, SR_[i] + (SR_[i + 1] - SR_[i]) * k
    def sk_(u, v):
        c, r_ = sp3(v); c2, _ = sp3(min(1, v + 0.04)); c1, _ = sp3(max(0, v - 0.04)); d = (c2 - c1).normalized(); a = V((0, 1, 0)); a = (a - d * a.dot(d)).normalized(); b2 = d.cross(a); t = math.tau * u; w = r_ * (1 + 0.05 * math.sin(v * 34)) * (1.0 if v < 0.97 else 0.25); return c + (a * math.cos(t) + b2 * math.sin(t)) * w
    m.sheet(sk_, 14, 13, 0.014, SOCK, 'hat', mat='srfw_cloth', closed=True, thr=180, flip=True, vc=lambda u, v: STRP if int(v * 13 + 0.5) % 4 in (1, 2) else SOCK, wfn=lambda u, v: {'hat': max(0, 1 - v * 2.4), 'hat2': max(0, 1 - abs(v - 0.45) * 2.6), 'hat3': max(0.0, (v - 0.5) * 2)})
    m.torus(SP[0] + V((0, 0, 0.012)), 0.178, 0.026, STRP, 'hat', rot=(-8, 6, 0), mat='srfw_cloth', n=16, m=6); m.ball(SP[-1] + V((0.0, 0, -0.03)), 0.05, SOCK, 'hat3', mat=FU, sub=1)
    m.lathe([(0.03, 0), (0.026, 0.006), (0, 0.007)], C('#e8b48c'), 'hat2', base=sk_(0.62, 0.52), axis=(0.0, -0.8, 0.5), n=8, mat=FU)
    # ---- receipt, coin, threads
    RC = [O + V(p) for p in ((-0.1, 0.24, 0.12), (-0.14, 0.36, 0.2), (-0.17, 0.48, 0.1), (-0.21, 0.6, 0.12), (-0.24, 0.72, 0.02))]
    def rcp(u, v):
        x = v * 4; i = min(3, int(x)); k = x - i; k = k * k * (3 - 2 * k); return RC[i].lerp(RC[i + 1], k) + V(((u - 0.5) * 0.15, 0.02 * (u - 0.5), (0.012 * (-1) ** int(u * 6) if v > 0.98 else 0)))
    m.sheet(rcp, 6, 10, 0.007, PAP, 'rcpt', mat='srfw_paper', vc=lambda u, v: C('#8a8490') if (int(v * 10 + 0.5) % 2 and 0.1 < u < 0.75) else PAP, wfn=lambda u, v: {'rcpt': max(0, 1 - v * 1.6), 'rcpt2': min(1, v * 1.6)}, thr=60)
    m.stud('lint', O + V((0.2, 0, -0.08)), (1, -0.35, 0.15), lambda p, n: (m.lathe([(0.055, -0.008), (0.055, 0.008), (0.044, 0.012), (0.042, 0.007), (0, 0.007)], COIN, 'puff', base=p + n * 0.012, axis=n, n=12, mat='srfw_brass', thr=40)))
    rnd = random.Random(9)
    for i in range(6):
        a = i * 1.1 + 0.5; d = V((math.cos(a), math.sin(a), rnd.uniform(-0.2, 0.5))).normalized(); p = O + V((d.x * 0.29, d.y * 0.27, d.z * 0.27)); sd = d.orthogonal().normalized(); m.tube([p, p + d * 0.08 + sd * 0.05, p + d * 0.12 - sd * 0.03, p + d * 0.19 + sd * 0.02], 0.0085, THR[i % 3], 'puff', fuse=None, mat=FU, n=4, sub=2)

    sway = lambda t, k=1.0, f=1: {'hat': R(4 * k * sn(t * f, 0.1), 4 * k * sn(t * f, 0.3), 0), 'hat2': R(6 * k * sn(t * f, 0.0), 8 * k * sn(t * f, 0.2), 0), 'hat3': R(8 * k * sn(t * f, -0.1), 14 * k * sn(t * f, 0.1), 0), 'rcpt': R(8 * k * sn(t * f, 0.2), 0, 8 * k * sn(t * f)), 'rcpt2': R(14 * k * sn(t * f, 0.05), 0, 10 * k * sn(t * f, -0.1))}
    SQ = lambda k: P((0, 0, 0), (0, 0, 0), (1 + 0.55 * k, 1 + 0.55 * k, 1 - k))
    m.clip('idle', 2.2, lambda t: merge({'body': T(0, 0, 0, 0, 3 * sn(t), 4 * sn(t, 0.2)), 'puff': SQ(0.045 * sn(t * 2)), 'face': T(0, 0, -0.014 * sn(t * 2), 0, 5 * sn(t, 0.2), 0), 'hat': T(0, 0, -0.03 * sn(t * 2)), 'armL': R(0, 12 * sn(t * 2, 0.2), 0), 'armR': R(0, -12 * sn(t * 2, 0.2), 0)}, sway(t, 0.8, 1)), True)
    def move(t):          # scurry: two quick bounces on lint feet
        h = abs(math.sin(math.tau * t)); q = 1 - h; s_ = math.sin(math.tau * t); y = lambda ph: 0.14 * math.cos(math.tau * (t + ph)); z_ = lambda ph: 0.09 * max(0, math.sin(math.tau * (t + ph)))
        b_ = {'body': T(0, 0, 0.07 * h, 9, 9 * s_, 5 * s_), 'puff': SQ(0.12 * q - 0.05), 'face': T(0, 0, -0.03 * q, 0, 0, 0), 'hat': T(0, 0, -0.05 * q + 0.015), 'armL': R(-50 * s_, -14, 0), 'armR': R(50 * s_, 14, 0)}
        for nm, ph in (('footL', 0.0), ('footR', 0.5)):
            b_[nm] = T(0, y(ph), z_(ph) - 0.07 * h, -9 + 20 * math.sin(math.tau * (t + ph)), 0, 0)
        return merge(b_, sway(t, 1.6, 2), {'rcpt': R(18, 0, 0)})
    m.clip('move', 0.46, move, True)

    def attack(t):        # squash, then the whole ball of it comes over in one roll
        w = bump(t, 0.0, 0.22, 0.32); a = seg(t, 0.28, 0.66); air = bump(t, 0.28, 0.44, 0.64); land = bump(t, 0.6, 0.68, 0.82); bk = seg(t, 0.78, 1.0)
        return merge({'body': T(0, 0.07 * w - 0.46 * a * (1 - bk), 0.34 * air + 0.03 * bump(t, 0.78, 0.88, 1.0), -16 * w + 360 * ease(a), 0, 0), 'puff': SQ(0.28 * w - 0.12 * air + 0.26 * land), 'face': T(0, 0, -0.05 * w - 0.05 * land), 'hat': T(0, 0, -0.11 * w - 0.1 * land), 'armL': R(0, -60 * air + 20 * w, 0), 'armR': R(0, 60 * air - 20 * w, 0)}, {'hat2': R(-40 * air + 30 * land, 0, 0), 'hat3': R(-50 * air + 40 * land, 0, 0), 'rcpt': R(-30 * air, 0, 0), 'rcpt2': R(-40 * air, 0, 0)})
    m.clip('attack', 0.62, attack, False)
    m.clip('hit', 0.36, lambda t: merge(seq(t, [(0, {}), (0.22, {'body': T(0, 0.12, 0.05, -20, 0, 14), 'puff': SQ(0.2), 'face': T(0, 0.02, -0.04), 'hat': T(0, 0, 0.05, -24, 0, 0), 'armL': R(0, -50, 0), 'armR': R(0, 50, 0)}, 'o'), (0.55, {'puff': SQ(-0.12), 'hat': T(0, 0, 0.03, 8, 0, 0)}), (1, {})]), sway(t, 2.0, 2)), False)
    # death: sneezes itself flat. A felt mat, two buttons on top, and the sock comes down last
    def dead(t):
        k = -0.22 * bump(t, 0.0, 0.14, 0.24) + 0.86 * seg(t, 0.2, 0.42) - 0.1 * bump(t, 0.42, 0.5, 0.6); d = seg(t, 0.2, 0.42); h = seg(t, 0.42, 0.72) ** 2; up_ = seg(t, 0.2, 0.44)
        p = {'body': T(0, 0, -0.02 * d), 'puff': SQ(k), 'face': T(0, 0.12 * d, -0.255 * d + 0.12 * bump(t, 0.4, 0.5, 0.6), -76 * d, 0, 0), 'armL': T(0.16 * d, -0.06 * d, -0.3 * d, 0, 30 * d, 0), 'armR': T(-0.16 * d, -0.06 * d, -0.3 * d, 0, -30 * d, 0), 'footL': T(0.12 * d, -0.2 * d, 0, 0, 0, 30 * d), 'footR': T(-0.12 * d, -0.2 * d, 0, 0, 0, -30 * d), 'rcpt': T(0, 0.12 * d, -0.4 * d, 0, 0, 20 * d)}
        z = 0.12 * d + 0.3 * math.sin(math.pi * 0.5 * up_) * (1 - h) - 0.6 * h; p['hat'] = T(0.12 * h, 0.1 * h, z, 12 * h, 16 * sn(t * 3) * (1 - h) * d + 30 * h, 60 * h); p['hat2'] = R(20 * h, 30 * h, 0); p['hat3'] = R(0, 24 * h, 0)
        return p
    m.clip('death', 1.1, dead, False)

