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

@model('mon_turnip', tris=4300, size=1.3)
def mon_turnip(m):
    PUR = C('#9a4aa6'); PURD = C('#5e2a70'); CRM = C('#eadcb8'); ROOT = C('#c7ad7c'); ROOTD = C('#8a7048')
    LEAF = C('#5cab3a'); LEAFD = C('#3c7c2e'); MOUTH = C('#2a0f24')
    m.keep_col(CRM, ROOT, ROOTD, LEAF, LEAFD, MOUTH)     # a variant recolours the purple skin; leaves, roots and the price tag stay
    BC = (0, 0, 0.57); BR = (0.39, 0.36, 0.37)
    m.bone('body', (0, 0, 0.26))
    for nm in ('leafA', 'leafB', 'leafC'):
        m.bone(nm, (0, 0, 0.9), 'body')
    m.bone('tag', (0.1, -0.06, 0.95), 'body')
    m.bone('armL', (0.33, -0.02, 0.54), 'body'); m.bone('armR', (-0.33, -0.02, 0.54), 'body')
    m.bone('legL', (0.17, 0, 0.26), 'body'); m.bone('legR', (-0.17, 0, 0.26), 'body')
    # the root
    m.ell(BC, BR, CRM, 'body')
    m.ell((0, 0.02, 0.33), (0.25, 0.23, 0.2), CRM, 'body')
    m.ell((0, 0, 0.9), (0.17, 0.16, 0.08), PUR, 'body')
    m.cap((0, 0.2, 0.3), (0.05, 0.38, 0.14), 0.07, 0.03, CRM, 'body')                # tap root, curled out the back
    m.paint((0, 0, 1.0), (0.6, 0.58, 0.66), PUR, 1.0, hard=0.86)
    m.paint((0, 0, 1.0), (0.3, 0.3, 0.2), PURD, 0.7)
    m.paint((0, -0.42, 0.66), (0.3, 0.2, 0.22), light(PUR, 0.28), 0.6)
    m.paint((0, -0.3, 0.3), (0.3, 0.25, 0.2), light(CRM, 0.4), 0.6)
    m.paint((0, 0.3, 0.2), (0.3, 0.4, 0.2), ROOT, 0.7)
    for (ux, uz, s) in ((0.9, -0.25, 0.05), (-0.8, -0.4, 0.06), (0.5, 0.15, 0.04)):   # dirt freckles on the back
        p, n = on_ell(BC, BR, (ux, 0.7, uz))
        m.paint(p, (s * 2, s * 2, s * 2), ROOTD, 0.6)
    # limbs (own skin so they never weld to the root)
    for sx, arm, leg in ((1, 'armL', 'legL'), (-1, 'armR', 'legR')):
        m.cap((sx * 0.31, -0.02, 0.54), (sx * 0.49, -0.1, 0.36), 0.075, 0.06, ROOT, arm, fuse='l')
        m.ell((sx * 0.51, -0.12, 0.33), (0.085, 0.085, 0.08), ROOT, arm, fuse='l')
        for k, (dx, dy) in enumerate(((0.07, -0.05), (0.02, -0.1), (-0.05, -0.07))):
            m.cone((sx * 0.51, -0.12, 0.31), (sx * (0.51 + dx), -0.12 + dy, 0.19), 0.028, 0.004, ROOTD, arm, n=5)
        m.cap((sx * 0.17, 0, 0.3), (sx * 0.19, -0.02, 0.09), 0.09, 0.08, ROOT, leg, fuse='l')
        m.ell((sx * 0.2, -0.08, 0.055), (0.1, 0.15, 0.055), ROOTD, leg, fuse='l')
        for k in (-1, 0, 1):
            m.cone((sx * 0.2 + k * 0.055, -0.17, 0.045), (sx * 0.2 + k * 0.075, -0.27, 0.012), 0.026, 0.004, ROOTD, leg, n=5)
    # face: glowing scowl
    for sx in (1, -1):
        p, n = on_ell(BC, BR, (sx * 0.43, -1, 0.5))
        m.ell(p - n * 0.035, (0.13, 0.07, 0.115), MOUTH, 'body', fuse=None, sub=2)               # dark socket
        m.eye(p + n * 0.012, 0.1, n + V((0, 0, 0.1)), 'body', glow='#ffe14a')
        m.box(p + n * 0.035 + V((sx * -0.02, 0, 0.112)), (0.19, 0.07, 0.08), PURD, 'body', rot=(-28, sx * -24, sx * 34), bevel=0.02)   # scowling brow
    mouth = lambda s: (0.46 * s, -1, -0.02 - 0.2 * s * s)                     # a frown across the front
    for s in (-1, -0.6, -0.2, 0.2, 0.6, 1):
        p, n = on_ell(BC, BR, mouth(s))
        m.ell(p - n * 0.02, (0.075, 0.055, 0.075 - 0.025 * abs(s)), MOUTH, 'body', fuse=None, mat='gloss', sub=1)
    for i in range(7):                                                        # jagged teeth, top row down, bottom row up
        s = -0.84 + 0.28 * i
        u = mouth(s)
        p, n = on_ell(BC, BR, (u[0], -1, u[2] + 0.17 - 0.05 * abs(s)))
        m.cone(p + n * 0.01 + V((0, 0, 0.02)), p + n * 0.045 - V((0, 0, 0.085 + 0.03 * (i % 2))), 0.034, 0.0, TOOTH, 'body', n=5, mat='gloss')
    for i in range(6):
        s = -0.7 + 0.28 * i
        u = mouth(s)
        p, n = on_ell(BC, BR, (u[0], -1, u[2] - 0.17 + 0.05 * abs(s)))
        m.cone(p + n * 0.01 - V((0, 0, 0.02)), p + n * 0.045 + V((0, 0, 0.075 + 0.025 * (i % 2))), 0.032, 0.0, TOOTH, 'body', n=5, mat='gloss')
    # leaves: wild hair
    spec = [  # azimuth deg (0 = front), reach, height, half-width
        (0, 0.3, 0.34, 0.11), (55, 0.42, 0.4, 0.125), (115, 0.47, 0.3, 0.11), (180, 0.38, 0.42, 0.13),
        (245, 0.47, 0.32, 0.11), (305, 0.42, 0.4, 0.125), (20, 0.1, 0.5, 0.11), (200, 0.14, 0.47, 0.1)]
    for i, (az, reach, h, w) in enumerate(spec):
        a = math.radians(az)
        dx, dy = math.sin(a), -math.cos(a)
        base = V((dx * 0.05, dy * 0.05, 0.93))
        pts = [base, base + V((dx * reach * 0.3, dy * reach * 0.3, h * 0.5)), base + V((dx * reach * 0.72, dy * reach * 0.72, h * 0.92)),
               base + V((dx * reach * 1.05, dy * reach * 1.05, h * 0.86))]
        blade(m, pts, [0.03, w, w * 0.85, 0], 0.03, LEAF if i % 2 == 0 else LEAFD, ('leafA', 'leafB', 'leafC')[i % 3], side=(-dy, dx, 0))
        m.cone(pts[0], pts[2], 0.02, 0.008, light(LEAF, 0.35), ('leafA', 'leafB', 'leafC')[i % 3], n=4)   # midrib
    m.tint = 0.0                                     # props from here: a variant's tint leaves them alone
    # produce rubber band, price tag, sticker
    m.torus((0, 0, 0.975), 0.095, 0.024, C('#3a6fd8'), 'body', mat='gloss', n=12, m=5)
    m.cone((0.09, -0.04, 0.975), (0.34, -0.14, 0.92), 0.008, 0.008, WHITE, 'tag', n=3)
    T0 = V((0.33, -0.14, 0.94)); ta = V((0.62, -0.5, -0.1)).normalized(); tb = V((0.1, -0.12, -1)).normalized()
    tq = lambda a, b: T0 + ta * a + tb * b
    m.fin([tq(0, 0.03), tq(0.07, -0.02), tq(0.19, -0.02), tq(0.19, 0.24), tq(0, 0.24)], 0.014, C('#f2ead0'), 'tag')
    tn = ta.cross(tb).normalized()
    if tn.y > 0:
        tn = -tn
    m.fin([tq(0.025, 0.1) + tn * 0.008, tq(0.165, 0.1) + tn * 0.008, tq(0.165, 0.17) + tn * 0.008, tq(0.025, 0.17) + tn * 0.008], 0.012, RED, 'tag')
    m.fin([tq(0.025, 0.19) + tn * 0.008, tq(0.12, 0.19) + tn * 0.008, tq(0.12, 0.215) + tn * 0.008, tq(0.025, 0.215) + tn * 0.008], 0.012, BLACK, 'tag')
    p, n = on_ell(BC, BR, (0.9, -0.2, 0.5))
    sticker(m, p, n, 0.065, GOLD, RED, 'body')

    m.tint = None
    animate(m, 'biped', arms=[('armL', 1), ('armR', -1)], legs=[('legL', 0), ('legR', 0.5)], attack='lunge', death='back',
            stride=28, lean=9, fall_drop=-0.11, dur_move=0.55, bob=0.06)
    plant(m, 28, 0.25, 0.27, 0.06)

    def sway(amp, f=1):
        return lambda t: {'leafA': P(rot=(amp * sn(t * f), amp * 0.6 * sn(t * f, 0.3), 0)), 'leafB': P(rot=(amp * 0.8 * sn(t * f, 0.35), amp * sn(t * f, 0.6), 0)),
                          'leafC': P(rot=(amp * sn(t * f, 0.7), amp * 0.7 * sn(t * f, 0.1), 0)), 'tag': P(rot=(amp * 1.5 * sn(t * f, 0.2), amp * 2 * sn(t * f, 0.5), 0))}
    m.layer('idle', sway(5))
    m.layer('idle', lambda t: {'body': P(rot=(0, 0, 4 * sn(t * 0.5))), 'armL': P(rot=(0, 6 * sn(t), 0)), 'armR': P(rot=(0, -6 * sn(t, 0.5), 0))})
    m.layer('move', sway(12, 2))
    m.layer('move', lambda t: {'body': P(rot=(0, 7 * sn(t), 0))})                                   # angry waddle
    m.layer('attack', lambda t: {b: P(rot=(-30 * bump(t, 0, 0.3, 0.45) + 55 * bump(t, 0.3, 0.5, 1.0), 0, 0), s=1 + 0.15 * bump(t, 0.3, 0.5, 0.9)) for b in ('leafA', 'leafB', 'leafC')})
    m.layer('attack', lambda t: {'armL': P(rot=(-50 * bump(t, 0, 0.3, 0.5), 30 * bump(t, 0.3, 0.5, 1), 0)), 'armR': P(rot=(-50 * bump(t, 0, 0.3, 0.5), -30 * bump(t, 0.3, 0.5, 1), 0))})
    m.layer('hit', lambda t: {'leafA': P(rot=(-25 * bump(t, 0, 0.25, 1), 0, 0)), 'leafB': P(rot=(0, 25 * bump(t, 0, 0.25, 1), 0)), 'leafC': P(rot=(0, -25 * bump(t, 0, 0.25, 1), 0)),
                              'tag': P(rot=(0, 40 * bump(t, 0, 0.3, 1), 0))})
    m.layer('death', lambda t: {'leafA': P(rot=(38 * seg(t, 0.4, 0.8), 0, 0)), 'leafB': P(rot=(38 * seg(t, 0.4, 0.8), 18 * seg(t, 0.5, 0.9), 0)),
                                'leafC': P(rot=(38 * seg(t, 0.4, 0.8), -18 * seg(t, 0.5, 0.9), 0)),
                                'legL': P(rot=(12 * sn(t * 4) * (1 - seg(t, 0.6, 1)), 0, 0)), 'legR': P(rot=(-12 * sn(t * 4) * (1 - seg(t, 0.6, 1)), 0, 0))})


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


@model('mon_golem', tris=6000, size=2.2)
def mon_golem(m):
    WD = C('#c49b60'); WD2 = C('#6e4b28'); WRAP = C('#d2e4e8'); INK = C('#b8322a'); STRAP = C('#33414c'); IN = C('#241a14')
    m.keep_col(WRAP, INK, STRAP, IN)                 # a variant recolours the crate wood; wrap, stencils and straps stay
    CORE = '#ffa62a'
    m.bone('body', (0, 0, 0.8))
    m.bone('chest', (0, 0, 1.52), 'body')
    m.bone('core', (0, -0.2, 1.56), 'chest')
    m.bone('head', (0, -0.06, 2.08), 'chest')
    m.bone('pallet', (0, 0.44, 1.6), 'chest')
    m.bone('flap', (0.5, 0.2, 1.36), 'chest')
    m.bone('armL', (0.74, 0, 1.6), 'chest'); m.bone('armR', (-0.74, 0, 1.6), 'chest')
    m.bone('fistL', (0.76, -0.04, 0.9), 'armL'); m.bone('fistR', (-0.76, -0.04, 0.9), 'armR')
    m.bone('legL', (0.3, 0, 0.62), 'body'); m.bone('legR', (-0.3, 0, 0.62), 'body')
    # legs: a crate boot each
    for sx, leg in ((1, 'legL'), (-1, 'legR')):
        crate(m, (sx * 0.31, -0.03, 0.248), (0.44, 0.54, 0.48), leg, wood=WD, frame=WD2, courses=2)
        m.box((sx * 0.3, 0, 0.56), (0.24, 0.26, 0.22), WD2, leg, bevel=0.02)
    # pelvis crate
    crate(m, (0, 0, 0.8), (0.82, 0.56, 0.36), 'body', wood=dark(WD, 0.9), frame=WD2, courses=2)
    # the core and its cage
    m.box((0, 0.02, 1.1), (0.46, 0.4, 0.3), WD2, 'body', bevel=0.03)             # waist block
    m.box((0, 0.02, 1.1), (0.5, 0.44, 0.07), STRAP, 'body', bevel=0.01)
    # chest: two crates side by side with the core glowing in the gap, one long lid board over both
    for sx in (1, -1):
        crate(m, (sx * 0.37, 0, 1.53), (0.42, 0.74, 0.62), 'chest', wood=WD, frame=WD2, courses=3, lid=False)
        m.box((sx * 0.37, 0, 1.56), (0.07, 0.83, 0.68), STRAP, 'chest', bevel=0.008)        # strapping band, over the lid
    m.box((0, 0, 1.845), (1.2, 0.8, 0.075), WD2, 'chest', bevel=0.016)
    m.box((0, 0.1, 1.53), (0.36, 0.5, 0.6), IN, 'chest')                                    # dark hollow behind the core
    m.ball((0, -0.2, 1.56), 0.215, C(CORE), 'core', mat='glow', sub=2)
    m.ball((0, -0.3, 1.58), 0.13, light(C(CORE), 0.7), 'core', mat='glow', sub=1)
    for k in (-1, 1):                                                         # straps holding the core in
        m.box((0, -0.385, 1.56 + k * 0.17), (0.36, 0.03, 0.045), STRAP, 'chest', rot=(0, k * 6, 0), bevel=0.008)
    fy = -0.37 + 0.012
    for k in range(2):                                                        # stretch-wrap round the chest, a little crooked
        m.box((0, 0, 1.3 + 0.075 * k), (1.19, 0.79, 0.09), WRAP if k == 0 else light(WRAP, 0.3), 'chest', rot=(0, 3 - 6 * k, 0), bevel=0.012, mat='gloss')
    m.fin([(0.59, 0.3, 1.34), (0.62, 0.42, 1.3), (0.72, 0.52, 1.06), (0.64, 0.62, 0.84), (0.58, 0.5, 0.98), (0.62, 0.36, 1.16)], 0.012, WRAP, 'flap', mat='gloss')   # loose tail of wrap
    # stencils: THIS SIDE UP arrows on its left crate, a FRAGILE block row on the right one
    for k in range(2):
        ax = 0.46 - 0.17 * k
        m.box((ax, fy - 0.015, 1.52), (0.05, 0.012, 0.14), INK, 'chest')
        m.fin([(ax - 0.07, fy - 0.015, 1.58), (ax + 0.07, fy - 0.015, 1.58), (ax, fy - 0.015, 1.7)], 0.012, INK, 'chest')
    m.box((0.375, fy - 0.015, 1.425), (0.26, 0.012, 0.022), INK, 'chest')
    for k in range(4):                                                        # FRAGILE
        m.box((-0.485 + 0.078 * k, fy - 0.015, 1.63), (0.055, 0.012, 0.1), INK, 'chest')
    m.box((-0.37, fy - 0.015, 1.545), (0.3, 0.012, 0.022), INK, 'chest')
    m.box((-0.37, fy - 0.015, 1.715), (0.3, 0.012, 0.022), INK, 'chest')
    # head crate with eyes in the slat gap
    crate(m, (0, -0.06, 2.08), (0.52, 0.48, 0.42), 'head', wood=light(WD, 0.08), frame=WD2, courses=2)
    m.box((0, -0.302, 2.1), (0.4, 0.03, 0.14), IN, 'head')
    for sx in (1, -1):
        m.box((sx * 0.1, -0.318, 2.1), (0.12, 0.03, 0.085), C(CORE), 'head', mat='glow', rot=(0, sx * -12, 0))
    m.box((0.02, -0.297, 1.965), (0.24, 0.025, 0.04), IN, 'head')                # grim slat mouth
    # arms: upper crate on a strap, big crate fists
    for sx, arm, fist in ((1, 'armL', 'fistL'), (-1, 'armR', 'fistR')):
        crate(m, (sx * 0.75, 0, 1.42), (0.36, 0.4, 0.52), arm, wood=dark(WD, 0.92), frame=WD2, courses=2)
        m.box((sx * 0.75, 0, 1.42), (0.385, 0.07, 0.545), STRAP, arm, bevel=0.008)
        m.box((sx * 0.75, -0.02, 1.14), (0.16, 0.16, 0.14), STRAP, arm, bevel=0.02)                 # wrist
        crate(m, (sx * 0.76, -0.04, 0.86), (0.5, 0.52, 0.5), fist, wood=WD, frame=WD2, courses=3)
        m.box((sx * 0.76, -0.04, 0.86), (0.535, 0.09, 0.535), STRAP, fist, bevel=0.008)
    # shipping label + barcode on the left fist (camera side)
    lx = 0.76 + 0.25 + 0.012
    m.box((lx, -0.14, 0.9), (0.012, 0.2, 0.16), C('#efe6cc'), 'fistL')
    for k in range(5):
        m.box((lx + 0.008, -0.21 + 0.035 * k, 0.87), (0.008, 0.014 + 0.008 * (k % 2), 0.07), BLACK, 'fistL')
    m.box((lx + 0.008, -0.14, 0.95), (0.008, 0.15, 0.025), INK, 'fistL')
    # the pallet strapped to its back, standing proud of the shoulders
    pr = (-8, 0, 0)
    PM = Model._M((0, 0.47, 1.62), pr)
    for k in range(5):
        m.box(PM @ V((0, 0.05, -0.48 + 0.24 * k)), (1.2, 0.03, 0.19), light(WD, 0.12) if k % 2 else WD, 'pallet', rot=pr, bevel=0.01)
    for sx in (-1, 0, 1):
        m.box(PM @ V((sx * 0.52, 0, 0)), (0.1, 0.09, 1.16), WD2, 'pallet', rot=pr, bevel=0.012)
    for k in (-1, 1):
        m.box(PM @ V((0, -0.05, k * 0.5)), (1.2, 0.03, 0.14), WD2, 'pallet', rot=pr, bevel=0.01)

    animate(m, 'biped', head='head', arms=[('armL', 1), ('armR', -1)], legs=[('legL', 0), ('legR', 0.5)], attack='slam', death='collapse',
            stride=20, lean=5, dur_move=1.0, bob=0.05, body='body')
    plant(m, 20, 0.62, 0.3, 0.24)
    slam_feet(m)
    pulse = lambda t: {'core': P(s=1 + 0.12 * sn(t * 2))}
    m.layer('idle', pulse); m.layer('move', pulse)
    m.layer('idle', lambda t: {'chest': P(rot=(1.5 * sn(t), 0, 2 * sn(t, 0.25))), 'flap': P(rot=(6 * sn(t), 5 * sn(t, 0.3), 0)),
                               'fistL': P(rot=(0, 0, 4 * sn(t))), 'fistR': P(rot=(0, 0, -4 * sn(t, 0.4)))})
    m.layer('move', lambda t: {'chest': P(rot=(0, 5 * sn(t), -6 * sn(t))), 'flap': P(rot=(18 * sn(t * 2), 10 * sn(t * 2, 0.3), 0)),
                               'pallet': P(rot=(2.5 * sn(t * 2), 0, 0)), 'body': P(rot=(0, 4 * sn(t), 0))})
    m.layer('attack', lambda t: {'core': P(s=1 + 0.5 * bump(t, 0.05, 0.3, 0.6)), 'chest': P(rot=(-10 * bump(t, 0, 0.3, 0.45) + 6 * bump(t, 0.3, 0.5, 1), 0, 0)),
                                 'flap': P(rot=(40 * bump(t, 0.3, 0.55, 1), 0, 0)),
                                 'armL': P(rot=(-22 * bump(t, 0.3, 0.5, 1.0), 0, 0)), 'armR': P(rot=(-22 * bump(t, 0.3, 0.5, 1.0), 0, 0))})
    m.layer('hit', lambda t: {'core': P(s=1 + 0.3 * bump(t, 0, 0.2, 1)), 'head': P(loc=(0, 0, 0.06 * bump(t, 0, 0.2, 0.8))), 'flap': P(rot=(-25 * bump(t, 0, 0.3, 1), 0, 0))})
    fall_apart(m, {
        'body': ((0, 0.05, 0.2), (0, 0, 14), 0.0),
        'legL': ((0.3, -0.3, 0.25), (0, -90, 20), 0.02), 'legR': ((-0.3, 0.05, 0.25), (0, 90, -10), 0.06),
        'chest': ((0.05, 0.12, 0.72), (6, -4, -12), 0.05),
        'core': ((0.15, -0.75, 0.2), (0, 0, 0), 0.12),
        'head': ((-0.35, -0.85, 0.25), (-90, 0, 35), 0.16),
        'pallet': ((0, 1.05, 0.08), (-82, 0, 6), 0.1),
        'armL': ((1.05, 0.25, 0.2), (0, 90, 30), 0.08), 'armR': ((-1.1, 0.3, 0.22), (0, -90, -20), 0.14),
        'fistL': ((1.0, -0.6, 0.27), (0, 0, 40), 0.1), 'fistR': ((-0.95, -0.45, 0.27), (90, 0, -25), 0.18),
        'flap': ((0.6, 0.5, 0.26), (0, 80, 0), 0.1),
    }, dur=1.3, wobble='chest', extra=lambda t: {'core': P(s=max(0.3, 1 - 0.7 * seg(t, 0.5, 1.0)))})


# ------------------------------------------------------------------ mon_sporeling
# Mushroom creature: a big spotted red cap tipped back like a hat, a sleepy creepy face on the fat pale
# stalk, glowing gills under the rim and glowing spores circling it. Reduced-to-clear sticker on the cap.

@model('mon_sporeling', tris=4300, size=1.0)
def mon_sporeling(m):
    CAP = C('#cc3628'); SPOT = C('#f6ecd2'); STK = C('#e6dabd'); STKD = C('#a48e68'); DARK = C('#2a1620')
    m.keep_col(SPOT, STK, STKD, DARK)                # a variant recolours the cap
    GLOW = C('#9dff3c')
    m.bone('body', (0, 0, 0.12))
    m.bone('cap', (0, 0.05, 0.62), 'body')
    m.bone('armL', (0.22, -0.03, 0.42), 'body'); m.bone('armR', (-0.22, -0.03, 0.42), 'body')
    m.bone('legL', (0.12, 0, 0.17), 'body'); m.bone('legR', (-0.12, 0, 0.17), 'body')
    m.bone('spA', (0, 0, 0.8), 'body'); m.bone('spB', (0, 0, 0.8), 'body')
    SC = (0, -0.05, 0.33); SR = (0.27, 0.26, 0.26)
    m.ell(SC, SR, STK, 'body')
    m.ell((0, 0.02, 0.56), (0.185, 0.18, 0.18), STK, 'body')
    m.paint((0, 0, 0.04), (0.45, 0.45, 0.2), STKD, 0.85)
    m.paint((0, -0.3, 0.36), (0.22, 0.14, 0.22), light(STK, 0.5), 0.7)
    m.paint((0, 0.05, 0.66), (0.3, 0.3, 0.14), STKD, 0.6)                      # shade under the cap
    for sx, arm, leg in ((1, 'armL', 'legL'), (-1, 'armR', 'legR')):
        m.cap((sx * 0.21, -0.03, 0.42), (sx * 0.34, -0.1, 0.27), 0.052, 0.045, STK, arm, fuse='l')
        m.ell((sx * 0.355, -0.115, 0.25), 0.06, STKD, arm, fuse='l')
        m.cap((sx * 0.12, 0, 0.2), (sx * 0.14, -0.02, 0.07), 0.08, 0.075, STK, leg, fuse='l')
        m.ell((sx * 0.145, -0.075, 0.048), (0.09, 0.125, 0.048), STKD, leg, fuse='l')
    # cap: a crisp dome tipped back, underside gills that glow
    R, H = 0.45, 0.35
    base = V((0, 0.07, 0.67)); axis = V((0, 0.47, 1)).normalized(); Q = _align(axis)
    prof = [(R * math.cos(math.radians(a)), H * math.sin(math.radians(a))) for a in (90, 72, 54, 37, 21, 8)]
    prof[0] = (0, H)
    prof += [(R * 1.015, -0.012), (R * 0.985, -0.05), (R * 0.87, -0.035), (0, 0.02)]
    m.lathe(prof, CAP, 'cap', base=base, axis=axis, n=18, thr=62, mat='satin')
    m.lathe([(0, 0.1), (R * 0.97, -0.03), (R * 0.985, -0.07), (R * 0.9, -0.078), (0.17, 0.03), (0, 0.03)], GLOW, 'cap', base=base - axis * 0.012, axis=axis, n=18, mat='glow')

    def dome(a, phi):
        a, phi = math.radians(a), math.radians(phi)
        p = V((R * math.cos(a) * math.cos(phi), R * math.cos(a) * math.sin(phi), H * math.sin(a)))
        n = V((math.cos(a) * math.cos(phi) / R, math.cos(a) * math.sin(phi) / R, math.sin(a) / H)).normalized()
        return base + Q @ p, Q @ n
    spots = [(86, 0, 0.1)] + [(52, 20 + 72 * k, 0.085 - 0.012 * (k % 2)) for k in range(5)] + [(21, -18 + 60 * k, 0.07 - 0.012 * (k % 2)) for k in range(6) if k != 0]
    for a, phi, r in spots:
        p, n = dome(a, phi)
        m.lathe([(0, r * 0.42), (r * 0.72, r * 0.3), (r, 0.0), (0, -0.01)], SPOT, 'cap', base=p - n * 0.006, axis=n, n=8, thr=80)
    p, n = dome(24, -22)                                                       # reduced-to-clear sticker
    sticker(m, p, n, 0.085, GOLD, RED, 'cap')
    # face: heavy-lidded eyes and a thin wide smile
    for sx in (1, -1):
        p, n = on_ell(SC, SR, (sx * 0.42, -1, 0.34))
        m.ell(p - n * 0.03, (0.1, 0.06, 0.085), DARK, 'body', fuse=None, sub=2)                               # dark socket
        m.eye(p + n * 0.0, 0.072, n + V((0, 0, -0.1)), 'body', glow=GLOW)
        m.ell(p + n * 0.008 + V((0, 0, 0.048)), (0.09, 0.08, 0.048), mix(STK, STKD, 0.6), 'body', fuse=None, sub=2, rot=(0, sx * 10, 0))   # heavy sleepy lid
    for i in range(7):
        s = -1 + i / 3.0
        p, n = on_ell(SC, SR, (0.42 * s, -1, -0.42 + 0.2 * s * s))
        m.ell(p - n * 0.012, (0.042, 0.03, 0.024 if abs(s) < 0.9 else 0.034), DARK, 'body', fuse=None, sub=1)
    # spores
    for bone, ph, zs in (('spA', 15, (1.02, 0.72, 0.9)), ('spB', 75, (0.62, 1.08, 0.8))):
        for k in range(3):
            a = math.radians(ph + 120 * k)
            rr = 0.5 + 0.06 * ((k + (bone == 'spB')) % 2)
            m.ball((rr * math.cos(a), rr * math.sin(a), zs[k]), 0.04 - 0.007 * k, GLOW, bone, mat='glow', sub=1)
            m.ball((rr * math.cos(a), rr * math.sin(a), zs[k]), 0.022, light(GLOW, 0.7), bone, mat='glow', sub=1)

    animate(m, 'biped', head='cap', arms=[('armL', 1), ('armR', -1)], legs=[('legL', 0), ('legR', 0.5)], attack='lunge', death='fall',
            stride=30, lean=6, dur_move=0.6, bob=0.05, fall_drop=-0.2)
    plant(m, 30, 0.17, 0.2, 0.04)
    orbit = lambda t: {'spA': P(rot=(0, 0, 360 * t), loc=(0, 0, 0.04 * sn(t * 2))), 'spB': P(rot=(0, 0, -360 * t), loc=(0, 0, 0.05 * sn(t * 2, 0.3)))}
    m.layer('idle', orbit); m.layer('move', orbit)
    m.layer('idle', lambda t: {'cap': P(loc=(0, 0, 0.012 * sn(t * 2)), s=(1 + 0.025 * sn(t * 2, 0.5), 1 + 0.025 * sn(t * 2, 0.5), 1 - 0.03 * sn(t * 2, 0.5))),
                               'body': P(rot=(0, 3 * sn(t), 0))})
    m.layer('move', lambda t: {'cap': P(loc=(0, 0, 0.035 * sn(t * 2, 0.15)), rot=(7 * sn(t * 2, 0.1), 5 * sn(t), 0)), 'body': P(rot=(0, 6 * sn(t), 0))})
    burst = lambda t: 1 + 0.55 * bump(t, 0.25, 0.5, 1.0)
    m.layer('attack', lambda t: {'spA': P(rot=(0, 0, 200 * seg(t, 0.2, 0.9)), s=burst(t)), 'spB': P(rot=(0, 0, -200 * seg(t, 0.2, 0.9)), s=burst(t)),
                                 'cap': P(rot=(-12 * bump(t, 0, 0.3, 0.45) + 30 * bump(t, 0.3, 0.5, 1.0), 0, 0), s=1 + 0.08 * bump(t, 0.3, 0.5, 0.9))})
    m.layer('hit', lambda t: {'cap': P(loc=(0, 0, 0.07 * bump(t, 0, 0.25, 0.8)), rot=(0, 10 * bump(t, 0, 0.3, 1), 0)), 'spA': P(s=1 + 0.5 * bump(t, 0, 0.3, 1)), 'spB': P(s=1 + 0.5 * bump(t, 0, 0.3, 1))})
    m.layer('death', lambda t: {'body': P(rot=(0, -22 * seg(t, 0.12, 0.6), 0)), 'cap': P(rot=(0, 8 * bump(t, 0.6, 0.7, 0.9), 0)),
                                'spA': P(s=max(0.01, 1 - seg(t, 0.2, 0.7)), loc=(0, 0, 0.2 * seg(t, 0, 0.7))), 'spB': P(s=max(0.01, 1 - seg(t, 0.3, 0.8)), loc=(0, 0, 0.2 * seg(t, 0, 0.8)))})


# ------------------------------------------------------------------ mon_treant
# Wilted fruit tree that walks: thick twisted trunk with a groaning hollow face, heavy branch arms with
# twig fingers, a bare crown with a few yellowed leaves and rotten apples (one still has its sticker).

def apple(m, c, r, col, bone, n=9):
    c = V(c)
    return m.lathe([(0, -0.82 * r), (0.55 * r, -0.86 * r), (0.98 * r, -0.25 * r), (0.92 * r, 0.42 * r), (0.5 * r, 0.86 * r), (0, 0.66 * r)], col, bone,
                   base=c, axis=(0, 0, 1), n=n, thr=180, mat='satin')


@model('mon_treant', tris=5900, size=3.0)
def mon_treant(m):
    BARK = C('#80603e'); BARKD = C('#46301f'); BARKL = C('#ad8a5c'); HOLLOW = C('#170e0c'); LEAF = C('#b4ab3a'); LEAFD = C('#86802c')
    APPLE = C('#a83c2c'); ROT = C('#4c2a1a'); MOSS = C('#6c7a36')
    EYE = '#ffb52e'
    m.bone('body', (0, 0, 0.55))
    m.bone('trunk', (0, 0, 1.2), 'body')
    m.bone('crown', (0, -0.02, 2.05), 'trunk')
    m.bone('brL', (0.3, 0, 2.35), 'crown'); m.bone('brR', (-0.3, 0, 2.35), 'crown'); m.bone('brB', (0, 0.1, 2.4), 'crown')
    m.bone('appA', (0.72, 0.03, 2.62), 'brL'); m.bone('appB', (-0.6, -0.02, 2.75), 'brR')
    m.bone('armL', (0.4, -0.02, 1.88), 'trunk'); m.bone('foreL', (0.83, -0.08, 1.4), 'armL')
    m.bone('armR', (-0.4, -0.02, 1.88), 'trunk'); m.bone('foreR', (-0.83, -0.08, 1.4), 'armR')
    m.bone('legL', (0.22, 0, 0.62), 'body'); m.bone('legR', (-0.22, 0, 0.62), 'body')
    # trunk
    m.noise = 0.13
    spine = [(0, 0.02, 0.45), (0.06, 0.05, 0.95), (-0.07, 0.0, 1.5), (0.02, -0.07, 2.0), (0, -0.04, 2.24)]
    rad = [0.47, 0.4, 0.44, 0.42, 0.3]
    m.tube(spine, rad, BARK, bones=['body', 'trunk', 'trunk', 'crown'])

    def trunk_at(z):                                                         # centre and radius of the trunk at height z
        for i in range(len(spine) - 1):
            if z <= spine[i + 1][2] or i == len(spine) - 2:
                k = max(0.0, min(1.0, (z - spine[i][2]) / (spine[i + 1][2] - spine[i][2])))
                return V(spine[i]).lerp(V(spine[i + 1]), k), rad[i] + (rad[i + 1] - rad[i]) * k
    for ph, turns, r in ((40, 0.85, 0.085), (220, 0.8, 0.075), (130, 0.6, 0.065)):   # ropes of bark twisting up the trunk
        pts, bns = [], []
        for i in range(8):
            z = 0.4 + 1.55 * i / 7
            c, rr = trunk_at(z)
            a = math.radians(ph + 360 * turns * i / 7)
            pts.append(c + V((math.cos(a), math.sin(a), 0)) * (rr - 0.015))
            bns.append('body' if z < 0.8 else 'trunk' if z < 1.85 else 'crown')
        m.tube(pts, r, BARK, bones=bns[:-1])
    m.ell((0, -0.36, 2.02), (0.4, 0.15, 0.12), BARK, 'crown', rot=(14, 0, 0))                      # brow ridge
    m.ell((0.36, -0.05, 1.25), (0.15, 0.17, 0.2), BARK, 'trunk')                                   # burls
    m.ell((-0.37, 0.1, 0.95), (0.14, 0.16, 0.18), BARK, 'trunk')
    m.cap((0.02, -0.4, 1.66), (0.08, -0.66, 1.74), 0.075, 0.05, BARKL, 'crown')                    # snapped branch nose
    m.paint((0, -0.62, 1.5), (0.45, 0.36, 0.95), BARKL, 0.45)
    for i in range(22):                                                      # bark furrows
        a = math.radians(i * 360 / 22 + 11)
        z = 0.7 + 1.05 * ((i * 5) % 7) / 6.0
        c, rr = trunk_at(z)
        m.paint(c + V((math.cos(a), math.sin(a), 0)) * rr, (0.07, 0.07, 0.36), BARKD if i % 3 else light(BARKL, 0.15), 0.75)
    m.paint((0, 0, 0.0), (1.2, 1.2, 0.45), BARKD, 0.8)
    m.paint((0, 0.2, 2.3), (0.5, 0.45, 0.32), MOSS, 0.7)
    # face: knot-hole eyes, hollow mouth
    for sx, r in ((1, 0.125), (-1, 0.095)):
        c = V((sx * 0.185, -0.415, 1.8 + 0.02 * sx))
        m.torus(c, r, 0.04, BARKD, 'crown', rot=(90, 0, 0), n=10, m=5)
        m.ell(c + V((0, 0.035, 0)), (r, 0.06, r), HOLLOW, 'crown', fuse=None, sub=1)
        m.eye(c + V((0, 0.0, 0)), r * 0.55, (0, -1, 0.2), 'crown', glow=EYE)
    m.ell((0, -0.4, 1.36), (0.2, 0.08, 0.23), HOLLOW, 'trunk', fuse=None, sub=2)
    m.ell((0.07, -0.39, 1.12), (0.1, 0.06, 0.1), HOLLOW, 'trunk', fuse=None, sub=1)
    for k, (x, up) in enumerate(((-0.13, 1), (0.0, 1), (0.13, 1), (-0.08, -1), (0.07, -1))):
        z0 = 1.36 + up * 0.2 * math.sqrt(max(0.05, 1 - (x / 0.2) ** 2))
        m.cone((x, -0.455, z0 + up * 0.03), (x * 0.9, -0.48, z0 - up * (0.12 + 0.04 * (k % 2))), 0.05, 0.0, BARKL, 'trunk', n=5)
    # arms: heavy clubs
    for sx, arm, fore in ((1, 'armL', 'foreL'), (-1, 'armR', 'foreR')):
        m.tube([(sx * 0.3, -0.02, 1.94), (sx * 0.6, -0.04, 1.86), (sx * 0.76, -0.1, 1.4), (sx * 0.78, -0.3, 0.98)], [0.22, 0.21, 0.19, 0.21], BARK,
               bones=[arm, arm, fore])
        m.ell((sx * 0.78, -0.34, 0.9), (0.23, 0.23, 0.21), BARK, fore)
        m.ell((sx * 0.8, -0.06, 1.42), (0.2, 0.2, 0.17), BARK, fore)                                 # elbow knot
        m.cap((sx * 0.66, -0.02, 1.92), (sx * 0.88, 0.05, 2.12), 0.1, 0.06, BARK, arm)              # shoulder stub
        h = V((sx * 0.78, -0.36, 0.86))
        for k, d in enumerate(((0.15, -0.45, -0.85), (-0.12, -0.6, -0.7), (0.38, -0.15, -0.9), (-0.36, -0.42, -0.45))):
            d = V((sx * d[0], d[1], d[2])).normalized()
            L = 0.5 - 0.05 * k
            m.cone(h + d * 0.1, h + d * L, 0.065, 0.008, BARKD, fore, n=6)
        m.cone((sx * 0.88, 0.05, 2.12), (sx * 1.0, 0.1, 2.34), 0.04, 0.006, BARKD, arm, n=5)
        m.paint((sx * 0.78, -0.36, 0.8), (0.34, 0.34, 0.34), BARKD, 0.6)
        m.paint((sx * 0.6, 0.02, 2.02), (0.3, 0.26, 0.16), MOSS, 0.65)
    # root legs
    for sx, leg in ((1, 'legL'), (-1, 'legR')):
        m.tube([(sx * 0.22, 0, 0.62), (sx * 0.32, -0.02, 0.32), (sx * 0.36, -0.05, 0.13)], [0.27, 0.23, 0.22], BARK, leg)
        for (tx, ty, r) in ((0.44, -0.6, 0.12), (0.78, -0.12, 0.11), (0.52, 0.4, 0.11), (0.12, -0.46, 0.09)):
            m.cap((sx * 0.36, -0.05, 0.13), (sx * tx, ty, 0.05), r, 0.045, BARK, leg)
    # crown: bare branches
    m.tube([(0.1, -0.03, 2.1), (0.4, 0.0, 2.45), (0.7, 0.05, 2.62), (0.86, 0.0, 2.96)], [0.17, 0.125, 0.09, 0.05], BARK, bones=['crown', 'brL', 'brL'])
    m.tube([(-0.1, -0.03, 2.1), (-0.38, 0.03, 2.5), (-0.6, -0.04, 2.8), (-0.82, 0.02, 2.86)], [0.17, 0.12, 0.085, 0.05], BARK, bones=['crown', 'brR', 'brR'])
    m.tube([(0, 0.0, 2.15), (0.05, 0.12, 2.6), (-0.04, 0.2, 3.02)], [0.16, 0.1, 0.05], BARK, bones=['crown', 'brB'])
    m.tube([(0, -0.1, 2.1), (-0.12, -0.3, 2.42), (-0.2, -0.42, 2.66)], [0.12, 0.08, 0.045], BARK, bones=['crown', 'brR'])
    twigs = [  # start, end, bone
        ((0.7, 0.05, 2.62), (0.84, 0.14, 2.76), 'brL'), ((0.5, 0.02, 2.52), (0.56, -0.22, 2.84), 'brL'), ((0.86, 0, 2.96), (0.74, -0.08, 3.16), 'brL'),
        ((-0.6, -0.04, 2.8), (-0.52, 0.1, 3.1), 'brR'), ((-0.82, 0.02, 2.86), (-0.9, 0.08, 2.98), 'brR'), ((-0.38, 0.03, 2.5), (-0.62, 0.16, 2.56), 'brR'),
        ((0.05, 0.12, 2.6), (0.3, 0.26, 2.86), 'brB'), ((-0.04, 0.2, 3.02), (0.08, 0.16, 3.2), 'brB'), ((-0.2, -0.42, 2.66), (-0.1, -0.52, 2.88), 'brR'),
        ((0.02, 0.15, 2.8), (-0.24, 0.3, 2.94), 'brB'), ((0.3, 0.0, 2.36), (0.34, -0.26, 2.6), 'brL'), ((-0.22, 0.0, 2.3), (-0.42, -0.2, 2.44), 'brR')]
    for i, (a, b, bn) in enumerate(twigs):
        m.cone(a, b, 0.045, 0.01, BARKD, bn, n=5)
        b = V(b); d = (b - V(a)).normalized()
        if i in (2, 7):
            continue                                                         # bare tips
        droop = V((d.x * 0.6, d.y * 0.6, -0.5)).normalized()
        side = d.cross(V((0, 0, 1))).normalized()
        for j in range(2):
            dd = (droop + side * 0.75 * (j * 2 - 1)).normalized()
            L = 0.46 - 0.1 * j
            blade(m, [b - d * 0.03, b + dd * L * 0.35 + d * 0.04, b + dd * L * 0.75, b + dd * L], [0.03, 0.125, 0.1, 0], 0.03, LEAF if (i + j) % 2 else LEAFD, bn,
                  side=side * (1 if j else -1) + V((0, 0, 0.5)))
    # rotten apples
    def hang(top, L, r, bone, col=APPLE, stick=None):
        top = V(top); c = top - V((0, 0, L + r * 0.7))
        m.cone(top, c + V((0, 0, r * 0.6)), 0.014, 0.012, BARKD, bone, n=4)
        apple(m, c, r, col, bone)
        m.ell(c + V((-r * 0.5, -r * 0.45, -r * 0.2)), (r * 0.5, r * 0.5, r * 0.55), ROT, bone, fuse=None, sub=1)      # bruise
        if stick:
            n = V(stick).normalized()
            sticker(m, c + n * r * 0.93, n, r * 0.5, C('#f0e6c0'), C('#4a8ad0'), bone, th=0.008)
    hang((0.72, 0.03, 2.62), 0.12, 0.17, 'appA', stick=(0.6, -0.6, 0.35))
    hang((-0.6, -0.02, 2.76), 0.1, 0.145, 'appB', col=mix(APPLE, ROT, 0.3))
    hang((0.12, -0.3, 2.42), 0.06, 0.13, 'crown', col=mix(APPLE, C('#b89a3a'), 0.4))
    hang((0.05, 0.14, 2.62), 0.08, 0.125, 'brB')

    animate(m, 'biped', head='crown', arms=[('armL', 1), ('armR', -1)], legs=[('legL', 0), ('legR', 0.5)], attack='slam', death='back',
            stride=18, lean=4, dur_move=1.1, bob=0.06, fall_drop=-0.04)
    plant(m, 18, 0.57, 0.6, 0.4)
    slam_feet(m)
    sway = lambda a, f=1: (lambda t: {'brL': P(rot=(a * sn(t * f, 0.1), a * 0.8 * sn(t * f), 0)), 'brR': P(rot=(a * sn(t * f, 0.45), -a * 0.8 * sn(t * f, 0.3), 0)),
                                      'brB': P(rot=(a * sn(t * f, 0.7), a * 0.5 * sn(t * f, 0.2), 0)),
                                      'appA': P(rot=(a * 3 * sn(t * f, 0.2), a * 3 * sn(t * f, 0.45), 0)), 'appB': P(rot=(a * 3 * sn(t * f, 0.6), a * 2.5 * sn(t * f, 0.1), 0))})
    m.layer('idle', sway(2.5))
    m.layer('idle', lambda t: {'trunk': P(rot=(1.5 * sn(t), 0, 2 * sn(t, 0.3))), 'foreL': P(rot=(4 * sn(t, 0.2), 0, 0)), 'foreR': P(rot=(4 * sn(t, 0.6), 0, 0))})
    m.layer('move', sway(6, 2))
    m.layer('move', lambda t: {'trunk': P(rot=(3 * sn(t * 2), 5 * sn(t), -5 * sn(t))), 'body': P(rot=(0, 3 * sn(t), 0)),
                               'foreL': P(rot=(-12 + 8 * sn(t), 0, 0)), 'foreR': P(rot=(-12 + 8 * sn(t, 0.5), 0, 0))})
    m.layer('attack', lambda t: merge(sway(10)(t * 2), {'foreL': P(rot=(-35 * bump(t, 0, 0.3, 0.5) + 25 * bump(t, 0.35, 0.5, 1), 0, 0)),
                                                        'foreR': P(rot=(-35 * bump(t, 0, 0.3, 0.5) + 25 * bump(t, 0.35, 0.5, 1), 0, 0)),
                                                        'armL': P(rot=(-32 * bump(t, 0.3, 0.5, 1.0), 0, 0)), 'armR': P(rot=(-32 * bump(t, 0.3, 0.5, 1.0), 0, 0)),
                                                        'trunk': P(rot=(-8 * bump(t, 0, 0.3, 0.45) + 10 * bump(t, 0.3, 0.5, 1), 0, 0))}))
    m.layer('hit', lambda t: {k: [x * bump(t, 0, 0.3, 1) * 4 for x in v[:6]] + [1, 1, 1] for k, v in sway(4)(t * 2).items()})
    m.layer('death', lambda t: {'brL': P(rot=(12 * seg(t, 0.4, 0.62), 0, 0)), 'brR': P(rot=(12 * seg(t, 0.4, 0.62), 0, 0)), 'brB': P(rot=(34 * seg(t, 0.35, 0.62), 0, 0)),
                                'appA': P(rot=(60 * seg(t, 0.3, 0.7), 0, 0)), 'appB': P(rot=(60 * seg(t, 0.3, 0.7), 0, 0)),
                                'foreL': P(rot=(-25 * seg(t, 0.4, 0.8), 0, 0)), 'foreR': P(rot=(-25 * seg(t, 0.4, 0.8), 0, 0)),
                                'legL': P(rot=(-38 * seg(t, 0.15, 0.62), 0, 0)), 'legR': P(rot=(-22 * seg(t, 0.15, 0.62), 0, 0))})


# ------------------------------------------------------------------ mon_clockwork
# Wind-up automaton: brass barrel on stubby legs, copper dome head with one big lens eye, pincer hands,
# a smokestack, and a big butterfly key in its back that never stops turning. Clearance tag on its ear bolt.

@model('mon_clockwork', tris=5200, size=1.2)
def mon_clockwork(m):
    BR = C('#d8a53a'); BRD = C('#8a5f20'); BRL = C('#f2d070'); COP = C('#c06c3c'); IR = C('#3b3f47'); ST = C('#b6bec8'); LENS = C('#4fe4ff')
    m.bone('body', (0, 0, 0.26))
    m.bone('head', (0, 0, 0.84), 'body')
    m.bone('key', (0, 0.34, 0.54), 'body')
    m.bone('armL', (0.39, 0, 0.66), 'body'); m.bone('armR', (-0.39, 0, 0.66), 'body')
    m.bone('legL', (0.16, 0, 0.26), 'body'); m.bone('legR', (-0.16, 0, 0.26), 'body')
    m.bone('smoke', (0.16, 0.15, 1.3), 'head')
    # barrel
    prof = [(0, 0.2), (0.25, 0.2), (0.315, 0.27), (0.36, 0.4), (0.375, 0.52), (0.36, 0.64), (0.315, 0.77), (0.25, 0.83), (0, 0.83)]
    m.lathe(prof, BR, 'body', n=16, thr=50, mat='satin')
    surf = lambda a, z, out=0.0: (V((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0)) * (prof_r(prof[1:-1], z) + out) + V((0, 0, z)))
    nrm = lambda a: V((math.sin(math.radians(a)), -math.cos(math.radians(a)), 0))
    for z in (0.3, 0.74):                                                     # hoops and rivets
        r = prof_r(prof[1:-1], z) + 0.014
        m.cyl((0, 0, z - 0.032), (0, 0, z + 0.032), r, BRD, 'body', n=16, mat='satin', bevel=0.008)
        for k in range(8):
            a = 22.5 + 45 * k
            m.cone(surf(a, z, 0.008), surf(a, z, 0.04), 0.026, 0.014, BRL, 'body', n=5, mat='satin')
    for k in range(8):                                                        # stave seams
        a = 45 * k
        m.box(surf(a, 0.52, -0.004), (0.018, 0.02, 0.36), BRD, 'body', rot=(0, 0, a))
    for k in range(3):                                                        # grill mouth
        m.box(surf(-4, 0.38 + 0.065 * k, 0.004), (0.2 - 0.03 * abs(k - 1), 0.03, 0.034), IR, 'body', rot=(0, 0, -4), bevel=0.008)
    g = surf(40, 0.6)                                                         # pressure gauge
    m.cyl(g - nrm(40) * 0.02, g + nrm(40) * 0.035, 0.105, BRD, 'body', n=12, mat='satin', bevel=0.01)
    m.cyl(g + nrm(40) * 0.03, g + nrm(40) * 0.045, 0.082, WHITE, 'body', n=12)
    m.box(g + nrm(40) * 0.05 + V((0, 0, 0.02)), (0.018, 0.012, 0.085), RED, 'body', rot=(0, 35, 40))
    lb = surf(84, 0.47, 0.004)                                                # barcode label on its flank
    m.box(lb, (0.19, 0.012, 0.13), C('#efe6cc'), 'body', rot=(0, 0, 84))
    for k in range(5):
        m.box(lb + nrm(84) * 0.006 + V((0, 0.07 - 0.035 * k, -0.01)), (0.014 + 0.01 * (k % 2), 0.012, 0.075), BLACK, 'body', rot=(0, 0, 84))
    # head: dome, lens eye, ear bolts
    m.cyl((0, 0, 0.82), (0, 0, 0.88), 0.2, IR, 'head', n=12, mat='satin')
    m.lathe([(0, 0), (0.28, 0), (0.288, 0.05), (0.264, 0.14), (0.2, 0.22), (0.1, 0.265), (0, 0.275)], COP, 'head', base=(0, 0, 0.87), n=16, thr=50, mat='satin')
    m.cyl((0, 0, 0.862), (0, 0, 0.905), 0.296, BRD, 'head', n=16, mat='satin', bevel=0.008)
    for k in range(6):
        a = 30 + 60 * k
        m.cone(nrm(a) * 0.29 + V((0, 0, 0.884)), nrm(a) * 0.325 + V((0, 0, 0.884)), 0.022, 0.012, BRL, 'head', n=5, mat='satin')
    dl = V((0, -1, 0.3)).normalized()
    c0 = V((0, -0.19, 0.99)); c1 = c0 + dl * 0.17
    m.cyl(c0, c1, 0.15, IR, 'head', n=12, mat='satin', bevel=0.012)
    m.cyl(c1 - dl * 0.03, c1 + dl * 0.012, 0.168, BRL, 'head', n=12, mat='satin', bevel=0.01)
    m.cyl(c1, c1 + dl * 0.022, 0.128, LENS, 'head', n=12, mat='glow')
    m.cyl(c1 + dl * 0.02, c1 + dl * 0.03, 0.05, BLACK, 'head', n=10, mat='gloss')
    m.ball(c1 + dl * 0.03 + V((0.045, 0, 0.05)), 0.022, (1, 1, 1), 'head', mat='glow', sub=1)
    m.box(c1 + V((0, 0.03, 0.185)), (0.34, 0.1, 0.05), BRD, 'head', rot=(-20, 9, 0), bevel=0.015, mat='satin')       # brow plate
    for sx in (1, -1):
        m.cyl((sx * 0.25, 0.02, 1.0), (sx * 0.36, 0.02, 1.0), 0.05, IR, 'head', n=8, mat='satin')
        m.cyl((sx * 0.35, 0.02, 1.0), (sx * 0.385, 0.02, 1.0), 0.07, BRD, 'head', n=8, mat='satin', bevel=0.008)
    # smokestack
    m.cyl((0.12, 0.1, 1.04), (0.16, 0.15, 1.28), 0.055, IR, 'head', n=8, mat='satin')
    m.cyl((0.155, 0.144, 1.25), (0.163, 0.154, 1.3), 0.078, BRD, 'head', n=10, mat='satin', bevel=0.008)
    orb(m, (0.17, 0.17, 1.36), 0.05, C('#b9bcc2'), 'smoke')
    orb(m, (0.2, 0.21, 1.43), 0.065, C('#cfd1d6'), 'smoke')
    orb(m, (0.245, 0.2, 1.45), 0.045, C('#c4c6cc'), 'smoke')
    # clearance tag on the left ear bolt
    m.cone((0.37, 0.02, 0.97), (0.41, -0.02, 0.86), 0.007, 0.007, WHITE, 'head', n=3)
    T0 = V((0.36, 0.0, 0.87)); ta = V((0.75, -0.66, 0)).normalized(); tb = V((0.05, -0.05, -1)).normalized(); tn = V((0.66, 0.75, 0)) * -0.009
    tq = lambda a, b, o=0: T0 + ta * a + tb * b - tn * o
    m.fin([tq(0.02, 0), tq(0.1, 0), tq(0.13, 0.04), tq(0.13, 0.2), tq(0, 0.2), tq(0, 0.03)], 0.014, RED, 'head')
    m.fin([tq(0.015, 0.09, 1), tq(0.115, 0.09, 1), tq(0.115, 0.15, 1), tq(0.015, 0.15, 1)], 0.012, C('#f6ecd0'), 'head')
    # legs and boots
    for sx, leg, arm in ((1, 'legL', 'armL'), (-1, 'legR', 'armR')):
        m.cyl((sx * 0.16, 0, 0.28), (sx * 0.17, 0, 0.08), 0.06, IR, leg, n=8, mat='satin')
        m.lathe([(0, 0), (0.118, 0), (0.124, 0.04), (0.092, 0.1), (0, 0.122)], COP, leg, base=(sx * 0.17, -0.045, 0), n=10, thr=50, mat='satin', scale=(1, 1.5, 1))
        m.cyl((sx * 0.17, 0, 0.075), (sx * 0.17, 0, 0.12), 0.078, BRD, leg, n=8, mat='satin', bevel=0.008)
        # arm: shoulder ball, two rods, pincer
        sh = V((sx * 0.39, 0, 0.66)); el = V((sx * 0.51, -0.03, 0.46)); wr = V((sx * 0.49, -0.25, 0.38))
        orb(m, sh, 0.09, BR, arm, 'satin')
        m.cyl(sh, el, 0.04, IR, arm, n=6, mat='satin')
        orb(m, el, 0.058, BRD, arm, 'satin')
        m.cyl(el, wr, 0.04, IR, arm, n=6, mat='satin')
        m.cyl(wr + V((0, 0.03, 0.01)), wr + V((0, -0.06, -0.02)), 0.066, BR, arm, n=8, mat='satin', bevel=0.008)
        m.torus(wr + V((0, -0.165, -0.03)), 0.11, 0.038, ST, arm, rot=(0, 0, -40), mat='satin', n=14, m=6, arc=0.72)
    # the key
    kz = 0.54
    m.cyl((0, 0.3, kz), (0, 0.41, kz), 0.08, BRD, 'body', n=10, mat='satin', bevel=0.01)
    m.cyl((0, 0.36, kz), (0, 0.62, kz), 0.038, ST, 'key', n=8, mat='satin')
    m.box((0, 0.64, kz), (0.12, 0.1, 0.075), ST, 'key', bevel=0.016, mat='satin')
    for sx in (1, -1):
        m.torus((sx * 0.175, 0.65, kz), 0.125, 0.042, ST, 'key', mat='satin', n=12, m=6)

    animate(m, 'biped', head='head', arms=[('armL', 1), ('armR', -1)], legs=[('legL', 0), ('legR', 0.5)], attack='swipe', death='collapse',
            stride=30, lean=5, dur_move=0.5, bob=0.03)
    plant(m, 30, 0.26, 0.23, 0.14)
    spin =lambda turns: (lambda t: {'key': P(rot=(0, 360 * turns * t, 0))})
    m.layer('idle', spin(2)); m.layer('move', spin(1)); m.layer('attack', spin(2)); m.layer('hit', spin(0.5))
    puff = lambda t: {'smoke': P(loc=(0, 0, 0.03 * sn(t * 2)), s=1 + 0.22 * sn(t * 2, 0.2))}
    m.layer('idle', puff); m.layer('move', puff)
    m.layer('idle', lambda t: {'head': P(rot=(0, 0, 16 * sn(t))), 'body': P(rot=(0, 2 * sn(t * 4), 0)),
                               'armL': P(rot=(4 * sn(t * 2), 0, 0)), 'armR': P(rot=(4 * sn(t * 2, 0.5), 0, 0))})
    m.layer('move', lambda t: {'body': P(rot=(0, 9 * sn(t), 0)), 'head': P(rot=(0, -6 * sn(t), 0), loc=(0, 0, 0.015 * sn(t * 2)))})
    m.layer('attack', lambda t: {'head': P(rot=(0, 0, -25 * bump(t, 0, 0.3, 0.5)), loc=(0, 0, 0.05 * bump(t, 0.3, 0.45, 0.7))),
                                 'armL': P(rot=(-60 * bump(t, 0.25, 0.5, 0.9), 0, 0)), 'smoke': P(s=1 + 0.8 * bump(t, 0.3, 0.5, 1), loc=(0, 0, 0.1 * bump(t, 0.3, 0.6, 1)))})
    m.layer('hit', lambda t: {'head': P(loc=(0, 0, 0.11 * bump(t, 0, 0.2, 0.9)), rot=(0, 14 * sn(t * 3) * (1 - t), 0)), 'smoke': P(s=1 + 0.6 * bump(t, 0, 0.3, 1))})
    fall_apart(m, {
        'body': ((-0.12, 0.05, 0.385), (0, 90, 15), 0.04),
        'head': ((0.2, -0.75, 0.3), (-100, 0, -40), 0.0),
        'key': ((-0.3, 0.8, 0.05), (0, 0, 35), 0.1),
        'armL': ((0.7, -0.3, 0.17), (0, -70, 25), 0.06), 'armR': ((-0.75, 0.05, 0.17), (0, 70, -15), 0.12),
        'legL': ((0.3, 0.3, 0.13), (0, -90, 30), 0.14), 'legR': ((-0.16, 0, 0.26), (0, 0, -25), 0.0),
    }, dur=1.2, wobble='body', extra=lambda t: {'key': P(rot=(0, 720 * (1 - (1 - t) ** 2), 0)), 'smoke': P(s=max(0.01, 1 - seg(t, 0.1, 0.5)), loc=(0, 0, 0.2 * seg(t, 0, 0.5)))})


# ------------------------------------------------------------------ mon_frostling
# Freezer-aisle ice creature: a jagged six-sided crystal with a glowing face and a cold core in its belly,
# icicle arms, a ring of floating shards for a crown, a bag of frozen peas stuck in its side. Rides a frost swirl.

@model('mon_frostling', tris=4200, size=1.25)
def mon_frostling(m):
    ICE = C('#74bfe8'); ICEL = C('#bfe6f8'); ICED = C('#3a7cb8'); FROST = C('#eaf6ff'); GLOW = C('#a6f4ff'); BAG = C('#3fae5a')
    m.bone('body', (0, 0, 0.62))
    m.bone('core', (0, -0.16, 0.36), 'body')
    m.bone('crown', (0, 0.12, 1.1), 'body')
    m.bone('armL', (0.34, 0, 0.78), 'body'); m.bone('armR', (-0.34, 0, 0.78), 'body')
    m.bone('shL', (0.2, 0.08, 0.7), 'body'); m.bone('shR', (-0.2, 0.08, 0.7), 'body'); m.bone('shB', (0, 0.2, 0.6), 'body')
    m.bone('swirl', (0, 0, 0.05))
    # main crystal: six-sided, leaning back so its broad front facets (and the face on them) look up at the camera
    prof = [(0, 0), (0.1, 0.09), (0.26, 0.3), (0.35, 0.5), (0.3, 0.72), (0.15, 0.83), (0, 0.88)]
    base = V((0, -0.08, 0.14)); axis = V((0, 0.25, 1)).normalized(); Q = _align(axis); WX = 1.22
    BODY = C('#4a8fcd'); SOCK = C('#12365f'); CORE = C('#36d6ff')
    m.lathe(prof, BODY, 'body', base=base, axis=axis, n=6, thr=25, mat='gloss', scale=(WX, 1, 1))
    F = lambda x, z, out=0.012: base + Q @ V((x, -prof_r(prof, z) * 0.866 - out, z))      # a point on the front facet
    for sx in (1, -1):
        m.fin([F(sx * 0.02, 0.545, 0.008), F(sx * 0.182, 0.7, 0.008), F(sx * 0.2, 0.55, 0.008), F(sx * 0.1, 0.515, 0.008)], 0.014, SOCK, 'body')
        m.fin([F(sx * 0.045, 0.56, 0.02), F(sx * 0.168, 0.675, 0.02), F(sx * 0.18, 0.57, 0.02), F(sx * 0.1, 0.54, 0.02)], 0.016, GLOW, 'body', mat='glow')
    top = [(-0.165 + 0.055 * i, 0.47 if i % 2 == 0 else 0.415) for i in range(7)]
    zig = lambda dz0, dz1, out: [F(x, z + dz0, out) for (x, z) in top] + [F(x, z + dz1, out) for (x, z) in reversed(top)]
    m.fin(zig(0.016, -0.056, 0.008), 0.014, SOCK, 'body')
    m.fin(zig(0.0, -0.04, 0.02), 0.016, GLOW, 'body', mat='glow')
    # the cold core in its belly
    cc = F(0, 0.215, -0.03)
    orb(m, cc, 0.125, CORE, 'core', 'glow', n=10)
    orb(m, cc + V((0, -0.075, 0.02)), 0.07, light(CORE, 0.75), 'core', 'glow')
    for a in (30, 150, 270):
        d = V((math.cos(math.radians(a)), 0, math.sin(math.radians(a))))
        crystal(m, cc + V((0, 0.03, 0)) + d * 0.18, cc + V((0, -0.15, 0)) + d * 0.08, 0.05, ICEL, 'body', n=4, base=0.8)
    # shard clusters
    crystal(m, (0.2, 0.0, 0.7), (0.58, 0.04, 1.0), 0.115, ICEL, 'shL')
    crystal(m, (0.22, 0.1, 0.6), (0.62, 0.22, 0.7), 0.09, ICED, 'shL', tw=20)
    crystal(m, (0.15, 0.14, 0.8), (0.3, 0.28, 1.16), 0.09, ICE, 'shL', tw=10)
    crystal(m, (-0.2, 0.0, 0.72), (-0.54, 0.02, 1.08), 0.11, ICE, 'shR', tw=15)
    crystal(m, (-0.22, 0.1, 0.56), (-0.62, 0.16, 0.62), 0.085, ICED, 'shR')
    crystal(m, (-0.14, 0.16, 0.8), (-0.34, 0.34, 1.1), 0.085, ICEL, 'shR', tw=30)
    crystal(m, (0, 0.2, 0.62), (0.02, 0.56, 0.98), 0.125, ICED, 'shB')
    crystal(m, (0.1, 0.2, 0.5), (0.3, 0.5, 0.38), 0.08, ICE, 'shB', tw=12)
    crystal(m, (-0.1, 0.2, 0.5), (-0.26, 0.48, 0.3), 0.075, ICED, 'shB')
    for sx in (1, -1):                                                        # lower skirt of spikes
        crystal(m, (sx * 0.1, 0.0, 0.42), (sx * 0.26, -0.02, 0.16), 0.07, ICED, 'body', tw=sx * 20)
        # icicle arms
        arm = 'armL' if sx > 0 else 'armR'
        crystal(m, (sx * 0.3, 0, 0.8), (sx * 0.58, -0.05, 0.56), 0.09, ICE, arm, base=0.7, waist=0.45)
        crystal(m, (sx * 0.55, -0.02, 0.64), (sx * 0.52, -0.4, 0.2), 0.1, ICEL, arm, waist=0.2, mid=(0.5, 0.6), base=0.6)
        crystal(m, (sx * 0.56, -0.08, 0.56), (sx * 0.76, -0.16, 0.38), 0.055, ICED, arm, n=4)
        crystal(m, (sx * 0.54, -0.1, 0.5), (sx * 0.42, -0.34, 0.36), 0.05, ICE, arm, n=4)
    crystal(m, (0, 0.1, 0.4), (0.03, 0.26, 0.18), 0.065, ICE, 'body')
    # floating crown: five identical shards, so a 72 degree turn loops
    for k in range(5):
        a = math.radians(72 * k + 18)
        d = V((math.cos(a), math.sin(a), 0))
        crystal(m, d * 0.17 + V((0, 0.12, 1.07)), d * 0.27 + V((0, 0.12, 1.32)), 0.065, FROST, 'crown', tw=k * 72 + 18)
    m.tint = 0.0                                     # props from here: a variant's tint leaves them alone
    # the bag of frozen peas, half frozen in
    br = (12, 18, -38)
    BM = Model._M((0.29, -0.2, 0.5), br)
    m.box(BM @ V((0, 0, 0)), (0.26, 0.08, 0.32), BAG, 'body', rot=br, bevel=0.025)
    m.box(BM @ V((0, -0.006, 0.03)), (0.265, 0.08, 0.1), C('#f4f0e0'), 'body', rot=br, bevel=0.01)
    m.box(BM @ V((0.06, -0.045, 0.03)), (0.07, 0.012, 0.07), RED, 'body', rot=br)
    m.box(BM @ V((0, 0, 0.165)), (0.27, 0.05, 0.03), light(BAG, 0.3), 'body', rot=br, bevel=0.008)
    m.tint = None
    # frost swirl on the floor
    for j in range(2):
        pts = []
        for i in range(8):
            a = math.radians(j * 180 + 310 * i / 7)
            rr = 0.1 + 0.36 * i / 7
            pts.append((rr * math.cos(a), rr * math.sin(a), 0.1 - 0.05 * i / 7 + 0.012 * math.sin(i * 1.3)))
        m.tube(pts, [0.075, 0.07, 0.065, 0.058, 0.05, 0.042, 0.032, 0.022], FROST, 'swirl')
    m.ell((0, 0, 0.075), (0.17, 0.17, 0.06), FROST, 'swirl')
    m.ell((0, 0, 0.13), (0.09, 0.09, 0.1), FROST, 'swirl')
    m.paint((0, 0, 0.0), (0.7, 0.7, 0.05), C('#bcdcf2'), 0.7)
    m.fuse_share = 1500
    m.noise = 0.03

    animate(m, 'hover', arms=[('armL', 1), ('armR', -1)], attack='cast', death='collapse', hover=0.09)
    def drift(f, cz):
        return lambda t: {'crown': P(rot=(0, 0, cz * t), loc=(0, 0, 0.025 * sn(t * 2, 0.2))), 'swirl': P(rot=(0, 0, 180 * f * t)),
                          'core': P(s=1 + 0.12 * sn(t * 2)), 'shL': P(loc=(0.012 * sn(t, 0.1), 0, 0.012 * sn(t, 0.3))), 'shR': P(loc=(-0.012 * sn(t, 0.5), 0, 0.012 * sn(t, 0.7))),
                          'shB': P(loc=(0, 0.012 * sn(t, 0.2), 0.01 * sn(t, 0.6)))}
    m.layer('idle', drift(1, 72)); m.layer('move', drift(2, 144))
    m.layer('attack', lambda t: {'crown': P(rot=(0, 0, 360 * seg(t, 0.05, 0.9)), loc=(0, 0, 0.1 * bump(t, 0, 0.3, 0.6)), s=1 + 0.35 * bump(t, 0.3, 0.5, 1)),
                                 'core': P(s=1 + 0.6 * bump(t, 0.2, 0.45, 0.9)), 'swirl': P(rot=(0, 0, 360 * t), s=(1 + 0.3 * bump(t, 0.3, 0.5, 1), 1 + 0.3 * bump(t, 0.3, 0.5, 1), 1)),
                                 'shL': P(loc=(0.06 * bump(t, 0.3, 0.5, 1), 0, 0)), 'shR': P(loc=(-0.06 * bump(t, 0.3, 0.5, 1), 0, 0))})
    m.layer('hit', lambda t: {'crown': P(loc=(0, 0, 0.1 * bump(t, 0, 0.25, 1)), rot=(0, 0, 36 * bump(t, 0, 0.3, 1))), 'core': P(s=1 - 0.3 * bump(t, 0, 0.2, 1)),
                              'shL': P(loc=(0.05 * bump(t, 0, 0.25, 1), 0, 0)), 'shR': P(loc=(-0.05 * bump(t, 0, 0.25, 1), 0, 0)), 'shB': P(loc=(0, 0.05 * bump(t, 0, 0.25, 1), 0))})
    fall_apart(m, {
        'body': ((0.0, 0.1, 0.38), (-78, 0, 20), 0.03),
        'crown': ((-0.4, -0.55, 0.1), (0, 0, 80), 0.0),
        'armL': ((0.5, -0.3, 0.1), (0, -80, 30), 0.05), 'armR': ((-0.55, -0.1, 0.1), (0, 80, -30), 0.1),
        'shL': ((0.75, 0.45, 0.12), (0, -70, 40), 0.02), 'shR': ((-0.7, 0.4, 0.14), (0, 70, -30), 0.08), 'shB': ((0.15, 0.8, 0.12), (60, 0, 15), 0.12),
        'core': ((0.1, -0.7, 0.12), (0, 0, 0), 0.1),
    }, dur=1.2, wobble='body', extra=lambda t: {'core': P(s=max(0.35, 1 - 0.65 * seg(t, 0.5, 1.0))),
                                                'swirl': P(rot=(0, 0, 200 * t), s=(1 + 0.5 * seg(t, 0, 0.6), 1 + 0.5 * seg(t, 0, 0.6), max(0.02, 1 - seg(t, 0.2, 0.8))))})


# ------------------------------------------------------------------ mon_wisp
# Floating light: a glowing core with a soft face, wrapped in a shell of flame tongues (plain colour so the
# game's tints read: only the core glows), three tails that trail and wave.

@model('mon_wisp', tris=3400, size=1.2)
def mon_wisp(m):
    TEAL = C('#4cb8a8'); TEALD = C('#2a7873'); TEALL = C('#a9efd9'); CORE = C('#35c4ad'); INK = C('#0a2224')
    CZ = 1.12
    m.bone('body', (0, 0, CZ))
    m.bone('core', (0, -0.08, CZ), 'body')
    m.bone('flT', (0, 0.04, CZ + 0.24), 'body'); m.bone('flL', (0.24, 0.06, CZ + 0.08), 'body'); m.bone('flR', (-0.24, 0.06, CZ + 0.08), 'body')
    for nm, x in (('tA', 0.0), ('tB', 0.16), ('tC', -0.16)):
        m.bone(nm + '1', (x, 0.1, CZ - 0.2), 'body'); m.bone(nm + '2', (x * 1.4, 0.24, CZ - 0.42), nm + '1')
    m.voxel = 0.013
    m.noise = 0.05
    # shell of flame
    m.ell((0, 0.06, CZ), (0.32, 0.3, 0.31), TEAL, 'body')
    m.tube([(0, 0.03, CZ + 0.18), (0.05, 0.08, CZ + 0.34), (-0.04, 0.15, CZ + 0.45), (0.03, 0.2, CZ + 0.53)], [0.22, 0.14, 0.08, 0.028], TEAL, bones=['body', 'flT', 'flT'])
    m.cap((0.0, -0.08, CZ + 0.27), (0.06, -0.25, CZ + 0.4), 0.085, 0.028, TEAL, 'flT')                 # forelock over the face
    for sx, fl in ((1, 'flL'), (-1, 'flR')):
        m.tube([(sx * 0.2, 0.05, CZ + 0.05), (sx * 0.37, 0.1, CZ + 0.17), (sx * 0.44, 0.16, CZ + 0.31), (sx * 0.4, 0.2, CZ + 0.41)], [0.16, 0.105, 0.06, 0.024], TEAL,
               bones=['body', fl, fl])
        m.cap((sx * 0.2, 0.02, CZ - 0.12), (sx * 0.42, 0.14, CZ - 0.2), 0.115, 0.03, TEAL, 'body')      # cheek tongue
        m.paint((sx * 0.42, 0.18, CZ + 0.38), 0.18, TEALL, 0.85)
        m.paint((sx * 0.42, 0.14, CZ - 0.2), 0.14, TEALL, 0.7)
    tails = (('tA', [(0, 0.1, CZ - 0.18), (0.02, 0.2, CZ - 0.36), (-0.03, 0.28, CZ - 0.52), (0.02, 0.33, CZ - 0.64)], [0.18, 0.115, 0.065, 0.024]),
             ('tB', [(0.16, 0.06, CZ - 0.14), (0.25, 0.16, CZ - 0.3), (0.23, 0.26, CZ - 0.44), (0.3, 0.3, CZ - 0.54)], [0.125, 0.09, 0.052, 0.022]),
             ('tC', [(-0.16, 0.06, CZ - 0.14), (-0.24, 0.17, CZ - 0.32), (-0.26, 0.25, CZ - 0.47), (-0.2, 0.32, CZ - 0.58)], [0.125, 0.09, 0.052, 0.022]))
    for nm, pts, rr in tails:
        m.tube(pts, rr, TEAL, bones=[nm + '1', nm + '1', nm + '2'])
        m.paint(pts[-1], 0.2, TEALL, 0.85)
    m.paint((0, 0.2, CZ + 0.5), 0.2, TEALL, 0.85)
    m.paint((0.06, -0.25, CZ + 0.4), 0.12, TEALL, 0.8)
    m.paint((0, 0.4, CZ), (0.45, 0.28, 0.45), TEALD, 0.65)
    m.paint((0, -0.22, CZ), (0.4, 0.16, 0.4), TEALL, 0.55)                    # lit by the core
    # the glowing core and its face
    m.ball((0, -0.08, CZ), 0.25, CORE, 'core', mat='lamp', sub=2)          # round 3: was 'ember', which did not read as a light in a dark dungeon
    cy = lambda x, z: -0.08 - math.sqrt(max(0.0, 0.25 ** 2 - x * x - z * z))
    CC = V((0, -0.08, CZ))
    FR = Matrix.Rotation(math.radians(-20), 3, 'X')         # round 3: the whole face is tipped 20 degrees up the core, toward the camera
    F = lambda p: CC + FR @ (V(p) - CC)
    with m.keep():
        for sx in (1, -1):
            ex, ez = sx * 0.1, 0.07
            m.ell(F((ex, cy(0.1, ez) + 0.006, CZ + ez)), (0.062, 0.026, 0.074), INK, 'core', fuse=None, mat='gloss', sub=2, rot=FR @ _rotm((-16, 0, sx * 34)))       # slanted almond
            # heavy lid in the core's own glow, cutting the top inner corner off the eye: a sly, half-shut look
            m.ell(F((ex - sx * 0.03, cy(0.07, ez + 0.07) - 0.012, CZ + ez + 0.072)), (0.085, 0.03, 0.04), CORE, 'core', fuse=None, mat='lamp', sub=2, rot=FR @ _rotm((-20, 0, sx * 30)))
            # lit pupils, both glancing the same way (toward its left): it has seen your purse
            m.ball(F((ex + 0.022, cy(0.1, ez - 0.012) - 0.018, CZ + ez - 0.012)), 0.021, C('#eafff4'), 'core', mat='glow', sub=1)
        # The grin (round 3): ONE smooth crescent laid on the core, shallow along the top and deep along the bottom,
        # corners turned up and one hitched higher, with a pale strip of teeth under the top lip and two little
        # fangs. Round 2 strung eleven ink blobs along the arc, which read as a row of beads.
        def on(x, z, off=0.0):                                                   # a point on the core's surface (+off outward), in the tipped face
            d = V((x, -math.sqrt(max(1e-6, 0.25 ** 2 - x * x - z * z)), z)).normalized()
            return CC + FR @ (d * (0.25 + off))

        def band(us, top, bot, out, col, mat):
            bm = bmesh.new()
            rows = []
            for u in us:
                x = 0.15 * u
                rows.append([bm.verts.new(on(x, top(u), out)), bm.verts.new(on(x, bot(u), out)), bm.verts.new(on(x, bot(u), -0.02)), bm.verts.new(on(x, top(u), -0.02))])
            for a, b in zip(rows, rows[1:]):
                for k in range(4):
                    bm.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))
            bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1])
            m._add(bm, col, 'core', mat, None, 180)
        mid = lambda u: -0.098 + 0.07 * u * u + 0.014 * u
        lip = lambda u: mid(u) + 0.004 + 0.018 * (1 - u * u)
        chin = lambda u: mid(u) - 0.004 - 0.062 * max(0.0, 1 - u * u) ** 0.85
        band([k / 10.0 - 1 for k in range(21)], lip, chin, 0.008, INK, 'gloss')
        band([0.74 * (k / 7.0 - 1) for k in range(15)], lambda u: lip(u) - 0.004, lambda u: lip(u) - 0.008 - 0.02 * (1 - u * u) ** 0.5, 0.014, C('#d9fff0'), 'glow')
        for u in (0.42, -0.42):                                                  # two fangs hanging from the teeth
            x, z = 0.15 * u, lip(u) - 0.022
            m.cone(on(x, z, 0.012), on(x * 1.02, z - 0.04, 0.02), 0.017, 0.0, C('#eafff4'), 'core', n=4, mat='glow')
        for sx in (1, -1):                                                       # soft cheeks: a paler glow under each eye
            m.ell(on(sx * 0.17, -0.03, -0.004), (0.036, 0.012, 0.026), light(CORE, 0.45), 'core', fuse=None, mat='lamp', sub=2, rot=FR @ _rotm((0, 0, sx * 40)))
    # loose sparks of itself
    for (p, bn) in (((0.5, 0.12, CZ + 0.16), 'flL'), ((-0.48, 0.1, CZ - 0.02), 'flR'), ((0.12, 0.42, CZ - 0.32), 'tA2'), ((-0.16, 0.12, CZ + 0.4), 'flT')):
        p = V(p)
        blade(m, [p, p + V((0.01, 0.01, 0.07)), p + V((-0.01, 0.02, 0.15))], [0.0, 0.035, 0.0], 0.035, TEALL, bn, side=(1, 0, 0))

    animate(m, 'hover', tail=['tA1', 'tA2'], attack='lunge', death='poof', hover=0.14)

    def wave(a, f=1, back=0):
        return lambda t: {'tB1': P(rot=(back + a * 0.6 * sn(t * f, 0.3), 0, a * sn(t * f, 0.2))), 'tB2': P(rot=(back * 0.5, 0, a * 1.3 * sn(t * f, 0.0))),
                          'tC1': P(rot=(back + a * 0.6 * sn(t * f, 0.8), 0, a * sn(t * f, 0.6))), 'tC2': P(rot=(back * 0.5, 0, a * 1.3 * sn(t * f, 0.4))),
                          'tA1': P(rot=(back + a * 0.5 * sn(t * f, 0.5), 0, 0)), 'tA2': P(rot=(back * 0.5 + a * 0.6 * sn(t * f, 0.3), 0, 0)),
                          'flT': P(rot=(a * 0.7 * sn(t * f, 0.1), a * 0.9 * sn(t * f, 0.35), 0), s=(1, 1, 1 + 0.06 * sn(t * f * 2))),
                          'flL': P(rot=(a * 0.5 * sn(t * f, 0.6), a * 0.8 * sn(t * f, 0.2), 0)), 'flR': P(rot=(a * 0.5 * sn(t * f, 0.1), -a * 0.8 * sn(t * f, 0.7), 0)),
                          'core': P(s=1 + 0.05 * sn(t * 2))}
    m.layer('idle', wave(8)); m.layer('move', wave(13, 2, back=24))
    m.layer('attack', lambda t: merge(wave(16, 2)(t), {'core': P(s=1 + 0.35 * bump(t, 0.25, 0.5, 0.9)), 'flT': P(s=1 + 0.4 * bump(t, 0.25, 0.5, 1.0)),
                                                       'flL': P(s=1 + 0.3 * bump(t, 0.25, 0.5, 1.0), rot=(0, -20 * bump(t, 0, 0.3, 0.5), 0)),
                                                       'flR': P(s=1 + 0.3 * bump(t, 0.25, 0.5, 1.0), rot=(0, 20 * bump(t, 0, 0.3, 0.5), 0))}))
    m.layer('hit', lambda t: {'core': P(s=1 - 0.25 * bump(t, 0, 0.25, 1)), 'flT': P(rot=(-30 * bump(t, 0, 0.25, 1), 0, 0)), 'flL': P(rot=(0, 25 * bump(t, 0, 0.25, 1), 0)),
                              'flR': P(rot=(0, -25 * bump(t, 0, 0.25, 1), 0)), 'tA1': P(rot=(30 * bump(t, 0, 0.3, 1), 0, 0)), 'tB1': P(rot=(30 * bump(t, 0, 0.3, 1), 0, 0)),
                              'tC1': P(rot=(30 * bump(t, 0, 0.3, 1), 0, 0))})
    m.layer('death', lambda t: merge(wave(20, 3)(t), {'core': P(s=1 + 0.4 * bump(t, 0, 0.12, 0.3))}))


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


@model('mon_dustling', tris=4300, size=0.8)
def mon_dustling(m):
    G = C('#958f9c'); GD = C('#625c6a'); GL = C('#c2bcc8'); FOOT = C('#403a48')
    C0 = V((0, 0, 0.38))
    m.bone('body', C0)
    m.bone('face', C0, 'body')                                                # same pivot as the ball: cancels its roll
    m.bone('hat', (0, 0.0, 0.66), 'face')
    m.bone('rcpt', (0.14, 0.26, 0.42), 'face')
    m.bone('footL', (0.14, -0.04, 0.1), 'face'); m.bone('footR', (-0.14, -0.04, 0.1), 'face')
    m.noise = 0.14

    def sph(i, n, ph=0.0):
        z = 1 - 2 * (i + 0.5) / n
        a = i * 2.39996 + ph
        s = math.sqrt(max(0.0, 1 - z * z))
        return V((s * math.cos(a), s * math.sin(a), z))
    m.ell(C0, 0.31, G, 'body')
    for i in range(18):                                                       # dust bunnies
        d = sph(i, 18)
        r = 0.095 + 0.04 * ((i * 7) % 5) / 4
        m.ell(C0 + d * 0.25, r, (G, GL, GD, G, GL)[i % 5], 'body')
    for i in range(30):                                                       # lint tufts
        d = sph(i, 30, 1.0)
        t = d.cross(V((0.3, 0.5, 0.8))).normalized()
        L = 0.385 + 0.03 * (i % 3)
        if (C0 + d * L + t * 0.05).z < 0.03:
            continue                                                         # nothing pokes through the floor
        m.cone(C0 + d * 0.28, C0 + d * L + t * 0.05, 0.05, 0.0, (GD, GL, G)[i % 3], 'body', n=4)
    for i, col in enumerate((C('#d8483a'), C('#3a7ad0'), GOLD, WHITE, C('#d8483a'))):   # stray threads
        d = sph(i * 3, 16, 2.2)
        t1 = d.cross(V((0.2, 0.9, 0.4))).normalized(); t2 = d.cross(t1)
        m.tube([C0 + d * 0.3, C0 + d * 0.41 + t1 * 0.05, C0 + d * 0.46 + t1 * 0.12 + t2 * 0.04, C0 + d * 0.42 + t1 * 0.18, C0 + d * 0.36 + t1 * 0.14 - t2 * 0.04],
               0.011, col, 'body', fuse=None, n=4, sub=2)
    d = V((0.72, -0.6, -0.2)).normalized()                                    # the lost coin
    ax = (d + V((0.2, 0.1, 0.6))).normalized()
    p = C0 + d * 0.36
    m.cyl(p - ax * 0.012, p + ax * 0.012, 0.08, GOLD, 'body', n=12, mat='gloss', bevel=0.005)
    m.cyl(p - ax * 0.016, p + ax * 0.016, 0.055, light(GOLD, 0.4), 'body', n=10, mat='gloss')
    m.tint = 0.0                                     # buttons, sock and receipt from here: a variant's tint leaves them alone
    # face: button eyes
    for sx, r, col in ((1, 0.105, C('#d23c30')), (-1, 0.088, C('#2f6fce'))):
        d = V((sx * 0.4, -1, 0.42)).normalized()
        button(m, C0 + d * 0.385, d, r, col, 'face')
    for k in range(5):                                                        # stitched mouth
        s = (k - 2) / 2.0
        d = V((0.2 * s, -1, -0.1 + 0.06 * s * s)).normalized()
        m.box(C0 + d * 0.39, (0.045, 0.014, 0.014), FOOT, 'face', rot=(0, 30 * (1 if k % 2 else -1), 12 * s))
    # the sock, worn like a nightcap
    SR = C('#cf3a30'); SW = C('#f2ece0')
    m.tube([(0, 0.0, 0.61), (0.015, 0.015, 0.7)], 0.125, SR, 'hat', fuse=None, n=10, sub=2)
    m.tube([(0.015, 0.015, 0.69), (0.05, 0.03, 0.76), (0.12, 0.05, 0.8)], [0.108, 0.104, 0.098], SW, 'hat', fuse=None, n=10, sub=2)
    m.tube([(0.115, 0.05, 0.798), (0.17, 0.065, 0.805)], 0.101, SR, 'hat', fuse=None, n=10, sub=1)
    m.tube([(0.165, 0.065, 0.805), (0.24, 0.085, 0.79), (0.3, 0.1, 0.75)], [0.097, 0.093, 0.088], SW, 'hat', fuse=None, n=10, sub=2)
    orb(m, (0.325, 0.105, 0.73), 0.092, SR, 'hat', n=10)
    # till receipt streaming out behind
    blade(m, [(0.14, 0.26, 0.42), (0.2, 0.4, 0.34), (0.2, 0.54, 0.3), (0.28, 0.66, 0.16), (0.27, 0.8, 0.12)], [0.055] * 5, 0.007, C('#f6f2e6'), 'rcpt', side=(1, -0.1, 0.25))
    for k in range(5):
        y = 0.36 + 0.09 * k
        z = 0.375 - 0.058 * k
        m.box((0.2 + 0.016 * k, y, z + 0.014), (0.07 - 0.02 * (k % 2), 0.014, 0.006), GD, 'rcpt', rot=(-30, -14, 0))
    for sx, foot in ((1, 'footL'), (-1, 'footR')):
        m.ell((sx * 0.14, -0.1, 0.045), (0.075, 0.11, 0.045), FOOT, foot, fuse='f')
    m.paint((0, 0, 0.0), (0.5, 0.5, 0.16), GD, 0.6)
    m.paint((0, -0.3, 0.5), (0.3, 0.2, 0.25), GL, 0.4)

    m.tint = None
    animate(m, 'roll', attack='lunge', death='poof', dur_move=0.8, bob=0.05)
    m.airborne = {'attack'}                           # its attack is a hop and a full tumble: the one model meant to leave the floor
    m.layer('move', lambda t: {'face': P(rot=(-360 * t, 0, 0)), 'hat': P(rot=(10 * sn(t * 2), 8 * sn(t * 2, 0.3), 0)),
                               'rcpt': P(rot=(14 * sn(t * 2), 0, 16 * sn(t * 2, 0.25))), 'footL': P(rot=(40 * sn(t * 2), 0, 0)), 'footR': P(rot=(40 * sn(t * 2, 0.5), 0, 0))})
    m.layer('idle', lambda t: {'body': P(rot=(4 * sn(t), 0, 5 * sn(t, 0.25))), 'face': P(rot=(-4 * sn(t), 0, -5 * sn(t, 0.25))), 'hat': P(rot=(5 * sn(t, 0.2), 6 * sn(t), 0)),
                               'rcpt': P(rot=(6 * sn(t), 0, 8 * sn(t, 0.3)))})
    m.layer('attack', lambda t: {'body': P(rot=(360 * seg(t, 0.25, 0.6), 0, 0), loc=(0, 0, 0.18 * bump(t, 0.2, 0.42, 0.62))),
                                 'face': P(rot=(-360 * seg(t, 0.25, 0.6), 0, 0)), 'hat': P(rot=(-25 * bump(t, 0.2, 0.4, 0.8), 0, 0)),
                                 'rcpt': P(rot=(30 * bump(t, 0.2, 0.45, 0.9), 0, 0))})
    m.layer('hit', lambda t: {'hat': P(loc=(0, 0, 0.06 * bump(t, 0, 0.25, 0.9)), rot=(0, 20 * bump(t, 0, 0.3, 1), 0)), 'rcpt': P(rot=(0, 0, 25 * bump(t, 0, 0.3, 1)))})
