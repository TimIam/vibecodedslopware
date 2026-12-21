"""Humanoid-ish monsters (see monsters.py): bandit, Vane enforcer, Shrunken, repossessor, skeleton, ghoul,
scarecrow, yeti, imp, gremlin. All stand on a shared biped() helper, then get dressed."""
import math, random
from monlib_b import *

NIGHT = C('#221c26')
from mathutils import Vector, Matrix, Euler

rad = math.radians


def fall_apart(*a, **k):
    from mon_things import fall_apart as f          # mon_things imports nothing from here, but keep the order free
    return f(*a, **k)


# ------------------------------------------------------------------ helpers

class Fr:
    """A local frame for props: p(x, y, z) -> world point, r(rot) -> world rotation for box(rot=...)."""

    def __init__(self, o, rot=(0, 0, 0)):
        self.o = V(o).copy()
        self.R = rot.to_3x3() if isinstance(rot, Matrix) else Euler([rad(a) for a in rot], 'XYZ').to_matrix()

    def p(self, x, y=0.0, z=0.0):
        return self.o + self.R @ Vector((x, y, z))

    def d(self, x, y=0.0, z=0.0):
        return self.R @ Vector((x, y, z))

    def r(self, rot=(0, 0, 0)):
        return self.R @ Euler([rad(a) for a in rot], 'XYZ').to_matrix()


def basis(z, x=(1, 0, 0)):
    """Rotation matrix whose local Z is z and local X is as close to x as it can be."""
    z = V(z).normalized(); x = V(x).copy()
    x = x - z * x.dot(z)
    if x.length < 1e-6:
        x = z.orthogonal()
    x.normalize()
    y = z.cross(x)
    return Matrix((x, y, z)).transposed()


def ceye(m, c, r, d=(0, -1, 0), bone=None, iris=BLACK, white=WHITE, pupil=0.58, lid=None, lid_ang=0, glow=None, core=False):
    """Cheap eye (160 tris): white ball + pupil, or a glowing ball. lid adds an angry brow."""
    c, d = V(c), V(d).normalized()
    if glow is not None:
        g = C(glow) if isinstance(glow, str) else glow
        m.ball(c, r, g, bone, mat='glow', sub=1)
        if core:            # a hotter centre (costs one more material, so off by default)
            m.ball(c + d * r * 0.6, r * 0.5, light(g, 0.7), bone, mat='glow', sub=1)
    else:
        m.ball(c, r, white, bone, mat='gloss', sub=1)
        m.ball(c + d * r * (1 - pupil * 0.5), r * pupil, iris, bone, mat='gloss', sub=1)
    if lid is not None:
        up = Vector((0, 0, 1))
        R = Matrix.Rotation(rad(lid_ang), 3, d) @ basis(up - d * up.dot(d), d.cross(up))
        m.box(c + up * r * 0.95 + d * r * 0.25, (r * 2.5, r * 1.5, r * 0.55), lid, bone, rot=R)


def band(m, c, axis, rx, ry, h, col, bone, mat='matte', n=14):
    """Elliptical belt / collar / cuff round axis, centred on c."""
    axis = V(axis).normalized()
    return m.lathe([(0, 0), (1, 0), (1, h), (0, h)], col, bone, base=V(c) - axis * h * 0.5, axis=axis, n=n, mat=mat, scale=(rx, ry, 1), thr=40)


def basket(m, f, bone, col, w=0.2, l=0.3, h=0.16, goods=True, handle=0.2):
    """Plastic shopping basket in frame f (x across, y along, z up; centred on the body of the basket)."""
    tx, ty = 1.22, 1.14
    m.box(f.p(0, 0, 0), (w, l, h), col, bone, rot=f.r(), bevel=0.014, taper=(tx, ty), mat='satin')
    W, L = w * tx, l * ty
    m.box(f.p(0, 0, h / 2 - 0.002), (W - 0.035, L - 0.035, 0.012), dark(col, 0.25), bone, rot=f.r())
    for sy in (1, -1):
        m.box(f.p(0, sy * L / 2, h / 2 - 0.012), (W + 0.02, 0.03, 0.03), light(col, 0.25), bone, rot=f.r(), mat='satin')
    for sx in (1, -1):
        m.box(f.p(sx * W / 2, 0, h / 2 - 0.012), (0.03, L + 0.02, 0.03), light(col, 0.25), bone, rot=f.r(), mat='satin')
        m.box(f.p(sx * (w * 0.5 * 1.08 + 0.004), 0, -0.01), (0.012, l * 0.8, 0.028), dark(col, 0.55), bone, rot=f.r((0, sx * 9, 0)))
    if handle:
        m.tube([f.p(-W / 2, 0, h / 2 - 0.02), f.p(-W * 0.42, 0, h / 2 + handle * 0.6), f.p(0, 0, h / 2 + handle),
                f.p(W * 0.42, 0, h / 2 + handle * 0.6), f.p(W / 2, 0, h / 2 - 0.02)], 0.016, C('#2c2c32'), bone, fuse=None, n=5, sub=2)
    if goods:
        m.cyl(f.p(-0.04, -0.07, h / 2 - 0.05), f.p(-0.05, -0.08, h / 2 + 0.07), 0.042, C('#cfd4da'), bone, n=8, mat='metal')
        m.cyl(f.p(-0.04, -0.07, h / 2 - 0.02), f.p(-0.048, -0.078, h / 2 + 0.045), 0.044, C('#d8483a'), bone, n=8)
        m.box(f.p(0.035, 0.06, h / 2 + 0.03), (0.1, 0.045, 0.17), C('#f0b429'), bone, rot=f.r((12, 8, 25)), bevel=0.008)
        m.cone(f.p(0.03, -0.04, h / 2 - 0.04), f.p(0.06, -0.02, h / 2 + 0.16), 0.035, 0.012, C('#3f9a4a'), bone, n=6, mat='gloss')


def price_tag(m, p, bone, d=(0, 0, -1), col=C('#f4e9b0'), s=1.0, side=(1, 0, 0)):
    """Dangling price tag on a string from point p."""
    p, d, side = V(p), V(d).normalized(), V(side).normalized()
    q = p + d * 0.09 * s
    m.cone(p, q, 0.006 * s, 0.006 * s, C('#3a3030'), bone, n=3)
    R = basis(d, side)
    m.box(q + d * 0.06 * s, (0.085 * s, 0.014 * s, 0.12 * s), col, bone, rot=R, bevel=0.006 * s)
    m.box(q + d * 0.075 * s + R @ Vector((0, -0.008 * s, 0)), (0.05 * s, 0.006 * s, 0.022 * s), RED, bone, rot=R)


class Rig:
    pass


def biped(m, H=1.85, hunch=12, hip=0.40, hip_w=0.15, pelvis=(0.25, 0.19, 0.17), waist=(0.24, 0.18, 0.2), chest=(0.32, 0.22, 0.24),
          sh_w=0.33, sh_r=1.25, neck=0.05, neck_r=0.08, head=(0.2, 0.21, 0.21), head_fwd=0.04, ua=0.3, fa=0.28,
          arm_r=(0.105, 0.09, 0.08), hand=0.11, spread=22, swing=6, elbow=30, twist=0, armL=None, armR=None,
          leg_r=(0.12, 0.1, 0.085), foot=(0.105, 0.2, 0.08), stance=1.3, knee=0.05, boot_h=0.0,
          skin=WHITE, top=None, sleeve=None, fore=None, glove=None, pants=None, boot=None,
          elbows=False, chestbone=False, fuse='a', arm_fuse=None, leg_fuse=None, y0=0.02):
    """Chunky biped: pelvis, waist, chest, neck, head, two arms with hands, two legs with feet.
    Bones: body (pelvis), [chest], head, armL/armR (shoulder), [foreL/foreR (elbow)], legL/legR (hip).
    Per-arm pose overrides: armL=dict(spread=, swing=, elbow=, twist=) (degrees: out from the side, forward,
    elbow bend forward, forearm turned inward). Returns a Rig of handy points:
      Pc pelvis, Wc waist, Cc chest, S shoulder-line centre, Hc head centre, u spine direction, cb chest bone name,
      sh/el/hd/hc[+1|-1] shoulder, elbow, wrist, hand centre; d1/d2 arm directions; hb hand bone; hj/an hip, ankle."""
    top = top or skin; sleeve = sleeve or top; fore = fore or sleeve; glove = glove or skin; pants = pants or top; boot = boot or pants
    arm_fuse = arm_fuse or fuse; leg_fuse = leg_fuse or fuse
    r = Rig()
    hz = H * hip
    Pc = V((0, y0, hz + pelvis[2] * 0.3))
    a = rad(hunch)
    u = V((0, -math.sin(a), math.cos(a)))
    sz = H - head[2] * 1.9 - neck
    T = (sz - Pc.z) / u.z
    S = Pc + u * T
    Wc = Pc + u * T * 0.3
    Cc = Pc + u * T * 0.68
    Hc = S + V((0, -head_fwd, neck + head[2] * 0.9))
    m.bone('body', Pc)
    cb = 'body'
    if chestbone:
        m.bone('chest', Pc + u * T * 0.42, 'body'); cb = 'chest'
    m.bone('head', S + V((0, -head_fwd * 0.5, neck * 0.5)), cb)
    m.ell(Pc, pelvis, pants, 'body', fuse=fuse)
    m.ell(Wc, waist, top, 'body', rot=(hunch, 0, 0), fuse=fuse)
    m.ell(Cc, chest, top, cb, rot=(hunch, 0, 0), fuse=fuse)
    m.cap(S - u * 0.05, Hc - V((0, 0, head[2] * 0.45)), neck_r * 1.15, neck_r, skin, 'head', fuse=fuse)
    m.ell(Hc, head, skin, 'head', fuse=fuse)
    r.sh, r.el, r.hd, r.hc, r.d1, r.d2, r.hb, r.hj, r.an = {}, {}, {}, {}, {}, {}, {}, {}, {}
    for sx, nm, ov in ((1, 'L', armL), (-1, 'R', armR)):
        p = dict(spread=spread, swing=swing, elbow=elbow, twist=twist, ua=ua, fa=fa); p.update(ov or {})
        Sh = S + V((sx * sh_w, 0.0, -0.03))
        sp, sw = rad(p['spread']), rad(p['swing'])
        d1 = V((sx * math.sin(sp) * math.cos(sw), -math.sin(sw), -math.cos(sp) * math.cos(sw))).normalized()
        El = Sh + d1 * p['ua']
        d2 = Matrix.Rotation(rad(-sx * p['twist']), 3, 'Z') @ (Matrix.Rotation(-rad(p['elbow']), 3, 'X') @ d1)
        Hd = El + d2 * p['fa']
        ab = m.bone('arm' + nm, Sh, cb)
        fb = m.bone('fore' + nm, El, ab) if elbows else ab
        m.ell(Sh, arm_r[0] * sh_r, sleeve, ab, fuse=arm_fuse)
        m.cap(Sh, El, arm_r[0], arm_r[1], sleeve, ab, fuse=arm_fuse)
        m.cap(El, Hd, arm_r[1], arm_r[2], fore, fb, fuse=arm_fuse)
        Hcn = Hd + d2 * hand * 0.55
        m.ell(Hcn, hand, glove, fb, fuse=arm_fuse)
        r.sh[sx], r.el[sx], r.hd[sx], r.hc[sx], r.d1[sx], r.d2[sx], r.hb[sx] = Sh, El, Hd, Hcn, d1, d2, fb
        Hj = V((sx * hip_w, Pc.y, hz))
        An = V((sx * hip_w * stance, Pc.y + 0.03, foot[2] * 1.25))
        Kn = Hj.lerp(An, 0.5) + V((0, -knee, 0))
        lb = m.bone('leg' + nm, Hj, 'body')
        m.cap(Hj, Kn, leg_r[0], leg_r[1], pants, lb, fuse=leg_fuse)
        m.cap(Kn, An, leg_r[1], leg_r[2], pants, lb, fuse=leg_fuse)
        if boot_h:
            m.cap(An, An.lerp(Kn, boot_h / max(1e-6, (Kn - An).length)), leg_r[2] * 1.18, leg_r[2] * 1.3, boot, lb, fuse=leg_fuse)
        m.ell((An.x + sx * 0.012, An.y - foot[1] * 0.45, foot[2]), foot, boot, lb, rot=(0, 0, sx * 9), fuse=leg_fuse)
        r.hj[sx], r.an[sx] = Hj, An
    r.Pc, r.Wc, r.Cc, r.S, r.Hc, r.u, r.T, r.cb, r.hz = Pc, Wc, Cc, S, Hc, u, T, cb, hz
    return r


def override(m, clip, fn):
    """Replace the stock poses of some bones in a clip: fn(t) -> {bone: pose} wins over the stock pose."""
    dur, base, loop = m.clips[clip]

    def f(t):
        p = dict(base(t)); p.update(fn(t)); return p
    m.clip(clip, dur, f, loop)


def tufts(m, pts, L, r, col, bone, d=(0, 0, 1), n=4, jit=0.25, seed=1, mat='matte', thr=50):
    """Shaggy fur / straw: crisp cones at pts pointing along d (a vector or fn(p)), with some scatter."""
    rnd = random.Random(seed)
    for p in pts:
        p = V(p)
        dd = V(d(p)) if callable(d) else V(d)
        dd = (dd.normalized() + Vector((rnd.uniform(-jit, jit), rnd.uniform(-jit, jit), rnd.uniform(-jit, jit)))).normalized()
        k = 1 + rnd.uniform(-0.3, 0.3)
        m.cone(p - dd * r * 0.6, p + dd * L * k, r, 0.0, col, bone, n=n, mat=mat, thr=thr)


def claws(m, hc, d, bone, n=3, L=0.14, r=0.022, col=BONE, spread=0.35, side=(1, 0, 0), curl=(0, 0, -0.15), off=0.04):
    """Fan of claws / long fingers from a hand centre along d."""
    hc, d, side = V(hc), V(d).normalized(), V(side).copy()
    side = side - d * side.dot(d)
    side.normalize()
    for i in range(n):
        k = (i - (n - 1) / 2) / max(1.0, (n - 1) / 2)
        dd = (d + side * k * spread + V(curl)).normalized()
        m.cone(hc + dd * off, hc + dd * (off + L), r, 0.002, col, bone, n=5)


def walk(m, strike=None, leg_rest=6, **kw):
    """Stock biped clips with counter-swinging arms and legs.
    strike: where the weapon arm (armR) ends its swipe, in degrees from rest. The stock swipe ends 60 degrees
    behind rest, which drags an arm that is already bent forward back past the hip; these end out in front."""
    kw.setdefault('head', 'head')
    kw.setdefault('legs', [('legL', 0.5), ('legR', 0.0)])
    kw.setdefault('arms', [('armL', 1), ('armR', -1)])
    animate(m, 'biped', **kw)
    if strike is not None:
        override(m, 'attack', lambda t: {'armR': P(rot=(-150 * bump(t, 0.0, 0.3, 0.45) + strike * bump(t, 0.3, 0.5, 1.0), 20 * bump(t, 0.0, 0.3, 0.45), 0))})
    if kw.get('death') == 'back':       # the stock pose kicks the feet 30 degrees down through the floor: lay the legs flat instead
        override(m, 'death', lambda t: {'legL': P(rot=(leg_rest * seg(t, 0.15, 0.62), -9 * seg(t, 0.15, 0.62), 0)),
                                        'legR': P(rot=((leg_rest + 3) * seg(t, 0.15, 0.62), 12 * seg(t, 0.15, 0.62), 0))})


# ------------------------------------------------------------------ mon_bandit
# Hooded raider: red bandana, leather jerkin, spiked pauldron, an oversized cleaver, a sack of stolen groceries on
# the back and a stolen shopping basket in the off hand.

@model('mon_bandit', tris=9000, size=1.85)
def mon_bandit(m):
    b(m)
    HOOD = C('#5d7f4e'); HOODD = C('#39543a'); COAT = C('#93653c'); PANTS = C('#6d5a4c'); BOOT = C('#4a3226'); SKIN = C('#d99a6c'); MASK = C('#b02a24')
    SACK = C('#cdaf78'); STRAP = C('#5a3a26'); STEELC = C('#b4bcc4')
    m.keep_col(SKIN, SACK, MASK, BOOT, STRAP)
    m.dirt = (C('#54402e'), 0.42, 0.5)
    r = skeleton(m, H=1.80, hip=0.40, hunch=17, y0=0.08, sh_w=0.34, hip_w=0.15, stance=1.45, knee=0.09, neck=0.03, head_r=0.235, head_fwd=0.13, ua=0.29, fa=0.27, hand=0.12,
                 armR=dict(spread=30, swing=16, elbow=84, twist=20), armL=dict(spread=30, swing=14, elbow=62, twist=34), turn=14)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc
    # ---- coat: barrel chest, belly, a skirt to mid thigh
    g = m.group('coat', voxel=0.017, tris=1100)
    m.ell(Q(0.72), (0.35, 0.25, 0.27), COAT, 'chest', rot=(17, 0, 0), fuse=g, mat='srfw_leather')
    m.ell(Q(0.32, -0.02), (0.31, 0.25, 0.25), COAT, 'body', rot=(12, 0, 0), fuse=g, mat='srfw_leather')
    m.lathe([(0, 0), (0.365, 0), (0.37, 0.03), (0.33, 0.18), (0.27, 0.36), (0, 0.4)], COAT, 'body', base=Pc + V((0, 0.0, -0.27)), n=20, scale=(1, 0.84, 1), fuse=g, mat='srfw_leather', thr=180)
    m.sculpt(g, s_folds(Pc, 13, 0.024, Pc.z + 0.05, Pc.z - 0.25, seed=4))
    m.sculpt(g, s_wrinkle(Q(0.2), r.u, 0.085, 0.009, 0.3))
    m.paint(Pc + V((0, 0, -0.3)), (0.6, 0.6, 0.16), dark(COAT, 0.5), 0.8, group=g)
    m.paint(Q(0.6, -0.26), (0.24, 0.16, 0.3), light(COAT, 0.16), 0.7, group=g)
    # ---- shirt sleeves and hood share the tinted cloth
    g = m.group('cloth', voxel=0.016, tris=2000)
    for sx in (1, -1):
        nm = r.side(sx); sh, el, wr = r.sh[sx], r.el[sx], r.wr[sx]
        m.ell(sh, (0.15, 0.14, 0.14), HOOD, 'arm' + nm, fuse=g, mat='srfw_cloth')
        m.tube([sh, sh.lerp(el, 0.5) + V((sx * 0.015, 0, 0)), el], [0.125, 0.122, 0.105], HOOD, 'arm' + nm, fuse=g, mat='srfw_cloth', n=10)
        m.tube([el, el.lerp(wr, 0.45), wr - r.d2[sx] * 0.03], [0.105, 0.112, 0.092], HOOD, 'fore' + nm, fuse=g, mat='srfw_cloth', n=10)
        m.sculpt(g, s_wrinkle(el, r.d1[sx], 0.06, 0.012, 0.13, seed=5 + sx))
        m.sculpt(g, s_wrinkle(sh + r.d1[sx] * 0.1, r.d1[sx], 0.075, 0.009, 0.14, seed=9 + sx))
        # trousers: baggy, gathered into the boots
        hj, kn, an = r.hj[sx], r.kn[sx], r.an[sx]
        m.tube([hj + V((0, 0, 0.06)), hj.lerp(kn, 0.6), kn + V((0, -0.01, 0.02))], [0.155, 0.15, 0.125], PANTS, 'leg' + nm, fuse=g, mat='srfw_cloth', n=10)
        m.tube([kn, kn.lerp(an, 0.35), kn.lerp(an, 0.6)], [0.128, 0.135, 0.11], PANTS, 'shin' + nm, fuse=g, mat='srfw_cloth', n=10)
        m.sculpt(g, s_wrinkle(kn, (0, 0, 1), 0.065, 0.011, 0.15, seed=15 + sx))
    # hood: a deep cowl, its peak falling back, a mantle over the shoulders
    m.sculpt(g, s_folds(S, 11, 0.02, S.z + 0.04, S.z - 0.16, seed=8), mask=lambda P_: (np.hypot(P_[:, 0], P_[:, 1] - S.y) < 0.46) & (P_[:, 2] > S.z - 0.26))
    m.lathe([(0, 0), (0.44, 0), (0.455, 0.035), (0.33, 0.17), (0.2, 0.27), (0, 0.3)], HOOD, 'chest', base=S + V((0, 0.05, -0.17)), axis=(0, -0.24, 1), n=20, scale=(1, 0.78, 1), fuse=g, mat='srfw_cloth', thr=180)
    hood = [(100, 0.0), (0, 0)]
    m.ell(Hc + V((0, 0.05, 0.035)), (0.268, 0.262, 0.262), HOOD, 'head', fuse=g, mat='srfw_cloth')
    m.torus(Hc + V((0, -0.17, 0.02)), 0.2, 0.052, HOOD, 'head', rot=(78, 0, 0), fuse=g, mat='srfw_cloth', n=18, m=8)          # the rolled rim of the hood
    m.bone('peak', Hc + V((0, 0.2, 0.15)), 'head')
    m.tube([Hc + V((0, 0.08, 0.16)), Hc + V((0, 0.25, 0.23)), Hc + V((0.02, 0.4, 0.17)), Hc + V((0.05, 0.5, 0.02))], [0.19, 0.125, 0.075, 0.035], HOOD, fuse=g, mat='srfw_cloth', bones=['head', 'peak', 'peak'])
    m.sculpt(g, s_wrinkle(Hc + V((0, 0.33, 0.2)), (0.2, 1, -0.4), 0.105, 0.009, 0.15, seed=22, bend=2.0))
    m.sculpt(g, s_ridge(4.5, 0.012, seed=71), mask=lambda P_: sstep(P_[:, 2], S.z - 0.1, S.z + 0.12))
    m.paint(Hc + V((0, -0.17, 0.02)), (0.3, 0.09, 0.3), light(HOOD, 0.14), 0.7, group=g)
    m.paint(S + V((0, 0.05, -0.2)), (0.6, 0.55, 0.1), HOODD, 0.6, group=g)
    # ---- face: a tan nose and brows over a red bandana, all in the hood's shadow
    m.ell(Hc + V((0, -0.115, 0.02)), (0.185, 0.115, 0.185), mix(NIGHT, HOODD, 0.35), 'head', fuse=None, mat='srfw_cloth')
    g = m.group('skin', voxel=0.0115, tris=820, smooth=4)
    m.ell(Hc + V((0, -0.135, 0.03)), (0.155, 0.105, 0.1), SKIN, 'head', fuse=g, mat='srfw_skin')
    m.ell(Hc + V((0, -0.25, 0.0)), (0.046, 0.055, 0.05), SKIN, 'head', fuse=g, mat='srfw_skin')
    for sx in (1, -1):
        m.cap(Hc + V((sx * 0.03, -0.235, 0.088)), Hc + V((sx * 0.13, -0.205, 0.112)), 0.028, 0.022, C('#5b3520'), 'head', fuse=g, mat='srfw_skin')      # brows
        eyeball(m, Hc + V((sx * 0.078, -0.212, 0.042)), 0.052, (sx * 0.12, -1, 0.22), 'head', white=C('#fff3d6'), iris=C('#1d130e'), pupil=0.5, lid=SKIN, lid_ang=sx * 18, lid_drop=0.3)
    m.paint(Hc + V((0, -0.3, 0.0)), 0.075, C('#c4684a'), 0.6, group='skin')
    g2 = m.group('mask', voxel=0.013, tris=330)
    m.ell(Hc + V((0, -0.125, -0.085)), (0.2, 0.15, 0.1), MASK, 'head', fuse=g2, mat='srfw_cloth')
    m.bone('mask', Hc + V((0, -0.23, -0.12)), 'head')
    for z, w, y in ((-0.1, 0.175, -0.2), (-0.17, 0.14, -0.225), (-0.235, 0.09, -0.24), (-0.295, 0.04, -0.245)):
        m.ell(Hc + V((0, y, z)), (w, 0.055, 0.055), MASK, 'mask', fuse=g2, mat='srfw_cloth')
    m.sculpt(g2, s_folds(Hc + V((0, -0.05, 0)), 9, 0.009, Hc.z - 0.02, Hc.z - 0.2, seed=12))
    for x, z in ((-0.11, -0.05), (0.11, -0.05), (0.0, -0.1), (-0.075, -0.15), (0.075, -0.15), (0.0, -0.215), (-0.14, -0.11), (0.14, -0.11)):
        m.stud('mask', Hc + V((x, -0.12, z)), (x * 3, -1, 0.1), lambda p, n: m.fin([p + frame_zy(n, (0, 0, 1)) @ V((0.016 * math.cos(q), 0.016 * math.sin(q), 0.003)) for q in [math.tau * i / 6 for i in range(6)]], 0.006, C('#f6ecd8'), 'mask', mat='srfw_cloth'))
    # ---- hands
    f = Fr(r.hc[-1], (20, 0, -34))
    fist(m, r.hc[-1], f.d(0, 0, 1), f.d(0, -1, 0), 0.105, SKIN, 'foreR')
    fist(m, r.hc[1], (0.25, -0.2, 1), (0.1, -1, 0), 0.105, SKIN, 'foreL', thumb=-1)
    for sx in (1, -1):              # wrapped leather bracers
        nm = r.side(sx)
        for k in range(3):
            c = r.wr[sx] - r.d2[sx] * (0.01 + 0.052 * k)
            m.lathe([(0.09, 0), (0.108 + 0.004 * k, 0.006), (0.108 + 0.004 * k, 0.046), (0.09, 0.052)], mix(STRAP, COAT, 0.2 * k), 'fore' + nm, base=c - r.d2[sx] * 0.026, axis=r.d2[sx] + V((0.1 * (k - 1), 0, 0.08)), n=10, mat='srfw_leather', thr=40)
    for sx in (1, -1):
        boot(m, r, sx, BOOT, C('#2a1c16'), L=0.3, W=0.115, shaft=0.17, sr=0.098, cuff=light(BOOT, 0.12))
    m.group('boots', voxel=0.016, tris=460)
    m.sculpt('boots', s_wrinkle(r.an[1] + V((0, 0, 0.1)), (0, 0, 1), 0.05, 0.008, 0.1)); m.sculpt('boots', s_wrinkle(r.an[-1] + V((0, 0, 0.1)), (0, 0, 1), 0.05, 0.008, 0.1))
    # ---- belt, pouch, buckle
    m.belt('coat', Q(0.14), r.u, 0.085, STRAP, th=0.02, n=18)
    m.stud('coat', Q(0.14), (0.05, -1, 0), lambda p, n: (m.torus(p + n * 0.03, 0.055, 0.014, GOLD, 'body', rot=_align(n), mat='srfw_iron', n=8, m=4), m.bx(p + n * 0.03, (0.018, 0.02, 0.09), GOLD, 'body', mat='srfw_iron', bevel=0.004)))
    m.stud('coat', Q(0.08), (-0.8, -0.65, 0), lambda p, n: (m.bx(p + n * 0.05 - V((0, 0, 0.05)), (0.13, 0.085, 0.13), STRAP, 'body', rot=(0, 0, -50), mat='srfw_leather', bevel=0.025), m.bx(p + n * 0.07 - V((0, 0, 0.01)), (0.145, 0.085, 0.05), light(STRAP, 0.1), 'body', rot=(0, 0, -50), mat='srfw_leather', bevel=0.016)))
    m.patch('coat', Pc + V((0.17, -0.1, -0.12)), (0.6, -1, 0.1), 0.15, 0.13, C('#6f8f9a'), mat='srfw_cloth', stitch=C('#e8dcb8'), jag=0.012, seed=3, roll=12)
    m.tint = 0.0
    # ---- bandolier of stolen sausages
    SAUS = C('#a8482c')
    pts = [Q(1.0, -0.12, -0.24, 0.0), Q(0.8, -0.27, -0.1), Q(0.55, -0.31, 0.07), Q(0.3, -0.27, 0.21), Q(0.18, -0.16, 0.3)]

    def saus(skins):
        P_ = _resample(pts, 0.135)
        H = [m.outer(skins, ('coat', 'cloth'), p + V((0, -0.35, 0.05)), V((0, 1, -0.1))) for p in P_]
        for i in range(len(H) - 1):
            a, bb = H[i][0] + H[i][1] * 0.04, H[i + 1][0] + H[i + 1][1] * 0.04
            for pc in [sausage(m, a, bb, 0.047, mix(SAUS, C('#d27a48'), 0.25 * (i % 2)), 'chest')]:
                pc['w'] = [H[i][2]] * len(pc['v'])
    m.later(saus)
    # ---- saucepan lid strapped to the left shoulder
    sh = r.sh[1]; ax = V((0.62, -0.12, 0.8)).normalized(); bs = sh + ax * 0.085
    m.lathe([(0, 0.105), (0.05, 0.1), (0.12, 0.078), (0.17, 0.04), (0.185, 0.008), (0.205, 0.004), (0.205, -0.012), (0.18, -0.014), (0, 0.0)], STEELC, 'armL', base=bs, axis=ax, n=16, mat='srfw_iron', thr=50)
    m.lathe([(0.024, 0.09), (0.024, 0.125), (0.05, 0.135), (0.05, 0.16), (0.03, 0.172), (0, 0.172)], C('#35282a'), 'armL', base=bs, axis=ax, n=10, mat='srfw_leather')
    for a in (40, 160, 280):
        d = _align(ax) @ V((math.cos(rad(a)), math.sin(rad(a)), 0))
        rivet(m, bs + d * 0.155 + ax * 0.052, ax + d * 0.6, 0.018, light(STEELC, 0.4), 'armL')
    # ---- the cleaver, price tag still on
    m.cyl(f.p(0, 0, -0.13), f.p(0, 0, 0.17), 0.032, WOOD, 'foreR', n=8, bevel=0.01, mat='srfw_leather')
    for z in (-0.07, 0.11):
        rivet(m, f.p(0.03, 0, z), f.d(1, 0, 0), 0.015, GOLD, 'foreR')
    prof = [(0.05, 0.15), (0.05, 0.71), (-0.02, 0.75), (-0.24, 0.72), (-0.27, 0.68), (-0.275, 0.45), (-0.262, 0.4), (-0.27, 0.36), (-0.262, 0.215), (-0.2, 0.185), (-0.03, 0.17)]      # one chip out of the edge
    m.fin([f.p(0, y, z) for y, z in prof], 0.034, STEELC, 'foreR', mat='srfw_iron')
    edge = [(-0.2, 0.732), (-0.24, 0.722), (-0.287, 0.68), (-0.292, 0.45), (-0.277, 0.4), (-0.285, 0.36), (-0.277, 0.21), (-0.2, 0.18), (-0.215, 0.22), (-0.215, 0.7)]
    m.fin([f.p(0, y, z) for y, z in edge], 0.02, C('#f2f5f7'), 'foreR', mat='srfw_iron')
    m.fin([f.p(0, 0.0 + 0.028 * math.cos(a), 0.65 + 0.028 * math.sin(a)) for a in [math.tau * k / 8 for k in range(8)]], 0.042, NIGHT, 'foreR', mat='srfw_iron')
    m.bone('tag', f.p(0, 0.04, 0.2), 'foreR')
    tagcard(m, f.p(0, 0.035, 0.2), 'tag', (0, 0.35, -1), side=(1, 0.2, 0), s=1.5, mat='srfw_cloth')
    # ---- the haul
    sc = Q(0.78, 0.42, -0.04, 0.06)
    m.bone('sack', Q(0.95, 0.22, 0.05, 0.1), 'chest'); m.bone('loot', sc + V((0.05, 0.0, 0.36)), 'sack')
    g = m.group('sack', voxel=0.018, tris=980)
    m.ell(sc + V((0, 0.02, -0.12)), (0.36, 0.29, 0.31), SACK, 'sack', fuse=g, mat='srfw_canvas')
    m.ell(sc + V((0.02, 0, 0.12)), (0.29, 0.245, 0.28), SACK, 'sack', fuse=g, mat='srfw_canvas')
    m.ell(sc + V((0.21, 0.09, -0.1)), (0.17, 0.17, 0.16), SACK, 'sack', fuse=g, mat='srfw_canvas')            # something square-ish in there
    m.ell(sc + V((-0.2, 0.12, -0.2)), (0.17, 0.17, 0.16), SACK, 'sack', fuse=g, mat='srfw_canvas')
    m.lathe([(0.0, 0), (0.17, 0.0), (0.12, 0.08), (0.125, 0.11), (0.2, 0.2), (0.215, 0.235), (0.16, 0.225), (0.0, 0.17)], SACK, 'sack', base=sc + V((0.05, -0.01, 0.27)), axis=(0.12, -0.1, 1), n=16, fuse=g, mat='srfw_canvas', thr=180)
    m.sculpt(g, s_folds(sc + V((0.05, 0, 0)), 12, 0.026, sc.z - 0.02, sc.z + 0.36, seed=31, wob=0.6))
    m.sculpt(g, s_lumps(4.0, 0.022, seed=41))
    m.paint(sc + V((0, 0, -0.42)), (0.6, 0.6, 0.3), dark(SACK, 0.55), 0.75, group=g)
    m.paint(sc + V((0.05, -0.01, 0.52)), (0.3, 0.3, 0.07), light(SACK, 0.25), 0.8, group=g)
    m.belt('sack', sc + V((0.06, -0.015, 0.365)), (0.12, -0.1, 1), 0.035, STRAP, th=0.02, n=12, R=0.5, bone='sack')
    m.patch('sack', sc + V((0.02, 0.1, -0.02)), (0.35, 1, 0.55), 0.2, 0.18, C('#8c5a3c'), mat='srfw_canvas', stitch=C('#f0e4c4'), jag=0.014, seed=5, roll=-14)
    m.patch('sack', sc + V((-0.2, 0.1, 0.08)), (-0.7, 0.7, 0.5), 0.14, 0.14, C('#6d86a0'), mat='srfw_canvas', stitch=C('#f0e4c4'), jag=0.012, seed=6, roll=20)
    # baguette, leek, bottle
    o = sc + V((0.05, -0.01, 0.4))
    BRD = C('#cf8f45')
    a, bb = o + V((-0.03, 0.03, 0)), o + V((-0.15, 0.1, 0.46))
    m.tube([a, a.lerp(bb, 0.5), a.lerp(bb, 0.85), bb], [0.062, 0.066, 0.058, 0.03], BRD, 'loot', fuse=None, mat='srfw_canvas', n=9, sub=2)
    for k in range(4):
        c = a.lerp(bb, 0.4 + 0.15 * k) + V((0.02, -0.052, 0.02)); m.bx(c, (0.085, 0.03, 0.03), C('#f3d596'), 'loot', rot=(20, 40, 25), mat='srfw_canvas', bevel=0.012)
    a, bb = o + V((0.09, 0.02, 0)), o + V((0.22, 0.06, 0.27))
    m.tube([a, a.lerp(bb, 0.6), bb], [0.042, 0.04, 0.045], C('#eef0d0'), 'loot', fuse=None, mat='srfw_cloth', n=8, sub=1)
    d = (bb - a).normalized()
    for k in range(5):
        an_ = math.tau * k / 5; w = _align(d) @ V((math.cos(an_), math.sin(an_), 0))
        m.sheet(lambda uu, vv, w=w, bb=bb: bb - d * 0.05 + d * (0.3 * vv) + w * (0.02 + 0.14 * vv ** 2.2) + d.cross(w) * (uu - 0.5) * 0.085 * (1 - 0.8 * vv ** 2) - V((0, 0, 0.12 * vv ** 3)), 2, 4, 0.012, C('#5f9a3a'), 'loot', mat='srfw_cloth',
                vc=lambda uu, vv: mix(C('#c9dc8c'), C('#3f7a30'), min(1, vv * 1.5)))
    m.tint = None

    # ---- moves
    m.clip('idle', 2.6, lambda t: legs(m, {
        'body': T(0.012 * sn(t), 0, -0.012 + 0.008 * sn(t * 2), 0, 1.5 * sn(t), 0), 'chest': R(2 * sn(t * 2, 0.1), 0, 5 * sn(t, 0.1)),
        'head': R(-2 * sn(t * 2), 0, 26 * (seg(t, 0.12, 0.2) * (1 - seg(t, 0.42, 0.5)) - seg(t, 0.55, 0.63) * (1 - seg(t, 0.85, 0.95)))),          # checks over both shoulders
        'armR': R(3 * sn(t * 2, 0.2), 0, 0), 'foreR': R(-6 * bump(t, 0.6, 0.7, 0.85), 0, 14 * bump(t, 0.6, 0.7, 0.85)), 'armL': R(3 * sn(t * 2, 0.4), 0, 0),
        'peak': R(4 * sn(t * 2, 0.3), 0, 6 * sn(t, 0.2)), 'mask': R(5 * sn(t * 2, 0.1), 0, 0), 'sack': R(1.5 * sn(t * 2, 0.35), 0, 0), 'loot': R(2 * sn(t * 2, 0.5), 2 * sn(t, 0.4), 0),
        'tag': R(8 * sn(t * 2, 0.1), 6 * sn(t, 0.4), 0)}), True)
    gait(m, dur=0.58, step=0.86, lift=0.17, stance=0.5, bob=0.045, crouch=0.05, sway=0.03, lean=9, roll=4, yaw=8, arm=24, fore=12, bend=4, armk=(1.1, 0.7), extra=lambda t: {
        'peak': R(-12 + 10 * sn(t * 2, 0.35), 0, 9 * sn(t, 0.1)), 'mask': R(-10 + 9 * sn(t * 2, 0.2), 0, 0), 'sack': T(0, 0, 0.018 * sn(t * 2, 0.45), 6 * sn(t * 2, 0.2), 0, 5 * sn(t, 0.1)),
        'loot': R(9 * sn(t * 2, 0.4), 6 * sn(t, 0.3), 0), 'tag': R(26 * sn(t * 2, 0.1), 12 * sn(t, 0.2), 0)})
    WIND = {'body': T(0, 0.09, -0.05, -5, 0, 24), 'chest': R(-10, -6, 26), 'head': R(4, 0, -40), 'armR': R(-118, 34, 0), 'foreR': R(-34, 0, 0), 'armL': R(-34, -8, 0), 'sack': R(-8, 0, -8), '@L': T(0, -0.05, 0), 'peak': R(10, 0, 0), 'tag': R(40, 0, 0)}
    HIT = {'body': T(0, -0.2, -0.13, 15, 0, -20), 'chest': R(20, 4, -34), 'head': R(-14, 0, 34), 'armR': R(18, -8, 16), 'foreR': R(26, 0, 0), 'armL': R(34, 16, 0), 'sack': R(-20, 0, 12), '@L': T(0, -0.3, 0), '@R': T(0, 0.02, 0, 26), 'peak': R(-34, 0, 0), 'loot': R(-20, 0, 0), 'tag': R(-60, 0, 0)}
    m.clip('attack', 0.62, lambda t: legs(m, seq(t, [(0, {}), (0.27, WIND, 'o'), (0.42, HIT, 'I'), (0.58, {**HIT, 'sack': R(9, 0, 2), 'loot': R(12, 0, 0), 'peak': R(12, 0, 0)}, 'o'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.25, {'body': T(0.02, 0.12, -0.04, -14, 4, 12), 'chest': R(-16, 0, 14), 'head': R(-20, 8, -10), 'armR': R(-24, 20, 0), 'armL': R(-30, -26, 0), 'foreL': R(-20, 0, 0), 'sack': R(16, 0, 0), 'peak': R(-20, 0, 0), '@R': T(0, 0.12, 0)}, 'o'), (1, {})])), False)
    # death: the haul wins. The sack swings round, drags him over backwards and he ends up lying on his groceries' tag.
    z = Pc.z
    m.clip('death', 1.2, lambda t: {k: v for k, v in seq(t, [
        (0, {}), (0.14, {'body': T(0, 0.02, 0.03, -8, 0, 14), 'chest': R(-14, 0, 16), 'head': R(-20, 0, 0), 'armR': R(-80, 40, 0), 'armL': R(-90, -40, 0), 'sack': R(14, 0, 0)}, 'o'),
        (0.5, {'body': T(0.03, 0.22, -(z - 0.24), -84, 0, 10), 'chest': R(6, 0, 4), 'head': R(-14, 0, 12), 'armR': R(-20, 62, -30), 'foreR': R(20, 0, -20), 'armL': R(-10, -60, 20), 'legL': R(-34, -8, 0), 'shinL': R(34, 0, 0), 'legR': R(-60, 10, 0), 'shinR': R(62, 0, 0),
               'sack': T(0.46, -0.14, 0.2, 10, 0, 26), 'loot': R(-24, 10, 0), 'peak': R(-20, 0, 0)}, 'I'),
        (0.62, {'body': T(0.03, 0.24, -(z - 0.29), -80, 0, 11), 'chest': R(2, 0, 4), 'head': R(4, 0, 16), 'armR': R(-26, 64, -30), 'foreR': R(6, 0, -20), 'armL': R(-18, -62, 20), 'legL': R(-44, -8, 0), 'shinL': R(40, 0, 0), 'legR': R(-30, 10, 0), 'shinR': R(40, 0, 0),
                'sack': T(0.5, -0.12, 0.26, 4, 0, 34), 'loot': R(-4, 10, 0), 'peak': R(10, 0, 0)}, 'o'),
        (0.8, {'body': T(0.03, 0.25, -(z - 0.24), -88, 0, 12), 'chest': R(2, 0, 4), 'head': R(-6, 0, 26), 'armR': R(-6, 70, -34), 'foreR': R(6, 0, -30), 'armL': R(2, -66, 24), 'legL': R(4, -10, 0), 'shinL': R(4, 0, 0), 'legR': R(-4, 12, 0), 'shinR': R(12, 0, 0),
               'sack': T(0.52, -0.08, 0.22, 8, 0, 40), 'loot': R(-14, 24, 0), 'peak': R(-8, 0, 0), 'tag': R(0, 0, 40)}, 'I'),
        (1, {'body': T(0.03, 0.25, -(z - 0.24), -88, 0, 12), 'chest': R(2, 0, 4), 'head': R(-4, 0, 30), 'armR': R(-6, 74, -34), 'foreR': R(40, -30, -40), 'armL': R(2, -66, 24), 'legL': R(4, -10, 0), 'shinL': R(4, 0, 0), 'legR': R(-4, 12, 0), 'shinR': R(12, 0, 0),
             'sack': T(0.52, -0.08, 0.22, 6, 0, 42), 'loot': R(-10, 20, 0), 'peak': R(-8, 0, 0), 'tag': R(0, 0, 40)})]).items()}, False)


# ------------------------------------------------------------------ mon_vane_enforcer
# Vane Consolidated security: stocky, red uniform, gold helmet with a dark visor and red crest, riot shield with the
# roof-over-a-V logo, baton.

@model('mon_vane_enforcer', tris=8800, size=2.0)
def mon_vane_enforcer(m):
    b(m)
    COAT = C('#b02e2c'); COATD = C('#6e1a20'); BLACKC = C('#2c2a33'); SKIN = C('#c99074'); BR = C('#e8b23c'); SHUT = C('#e6e8ea'); WHITEC = C('#ece8e0')
    m.keep_col(SKIN, BLACKC, BR, SHUT, WHITEC); m.alias = {'gloss': 'srfw_leather', 'srfw_canvas': 'srfw_cloth'}
    r = skeleton(m, H=1.92, hip=0.44, hunch=5, y0=0.02, sh_w=0.36, hip_w=0.14, stance=1.35, knee=0.05, neck=0.04, head_r=0.22, head_fwd=0.03, ua=0.31, fa=0.28, hand=0.11,
                 armR=dict(spread=26, swing=10, elbow=78, twist=6), armL=dict(spread=22, swing=22, elbow=74, twist=-26), turn=10)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc
    M_ = 'srfw_cloth'
    g = m.group('coat', voxel=0.018, tris=2300)
    m.ell(Q(0.74, 0.0), (0.35, 0.235, 0.27), COAT, 'chest', fuse=g, mat=M_); m.ell(Q(0.3, 0), (0.285, 0.21, 0.25), COAT, 'body', fuse=g, mat=M_)
    m.ell(Q(0.8, -0.1), (0.27, 0.16, 0.19), COAT, 'chest', fuse=g, mat=M_)
    for sx in (1, -1):
        sleeve(m, g, r, sx, COAT, rr=(0.12, 0.108, 0.1), cut=0.05, wr=0.009, cap=1.18)
    m.sculpt(g, s_wrinkle(Q(0.22), r.u, 0.08, 0.007, 0.26)); m.sculpt(g, s_groove([Q(1.0, -0.2, -0.06), Q(0.6, -0.3, -0.09), Q(0.1, -0.3, -0.09)], 0.012, 0.016))
    m.paint(Q(0.82, -0.26), (0.26, 0.12, 0.16), light(COAT, 0.16), 0.55, group=g)
    skirt(m, Q(0.16, 0), (0.285, 0.215), (0.4, 0.34), 0.55, COAT, 'body', n=26, rows=5, k=8, amp=0.028, a0=-74, a1=254, seed=4, wfn=lambda u, v: coat_w()(math.cos(rad(-74 + 328 * u)) * 0.36, v), bell=0.9)
    # ---- trousers, boots
    g = m.group('trousers', voxel=0.018, tris=500)
    m.ell(Pc, (0.23, 0.18, 0.14), BLACKC, 'body', fuse=g, mat=M_)
    for sx in (1, -1):
        trouser(m, g, r, sx, BLACKC, rr=(0.13, 0.112, 0.1), end=0.6, wr=0.008); boot(m, r, sx, C('#1f1d26'), C('#0f0e14'), L=0.29, W=0.105, shaft=0.26, sr=0.095, cuff=C('#3a3844'))
    m.group('boots', voxel=0.017, tris=460)
    # ---- brass: buttons, belt, epaulettes, cuffs
    m.belt('coat', Q(0.17), r.u, 0.085, BLACKC, th=0.02, n=18)
    m.stud('coat', Q(0.17), (0, -1, 0), lambda p, n: (m.bx(p + n * 0.026, (0.13, 0.11, 0.022), BR, 'body', rot=frame_zy(n, (0, 0, 1)), mat='srfw_brass', bevel=0.012), m.bx(p + n * 0.036, (0.075, 0.055, 0.02), COATD, 'body', rot=frame_zy(n, (0, 0, 1)), mat='srfw_cloth', bevel=0.006)))
    for k in (0.42, 0.6, 0.78):
        for sx in (1, -1):
            m.stud('coat', Q(k, 0, sx * (0.085 + 0.03 * k)), (sx * 0.1, -1, 0.05), lambda p, n: rivet(m, p, n, 0.026, BR, 'chest', mat='srfw_brass', k=8))
    for sx in (1, -1):
        nm = r.side(sx); p = r.sh[sx] + V((sx * 0.02, 0, 0.125))
        m.bx(p, (0.2, 0.13, 0.028), BLACKC, 'arm' + nm, rot=(0, sx * 24, 0), mat=M_, bevel=0.01); m.lathe([(0, 0), (0.075, 0), (0.08, 0.015), (0.07, 0.035), (0, 0.04)], BR, 'arm' + nm, base=p + V((sx * 0.085, 0, -0.045)), axis=(sx * 0.42, 0, 0.9), n=12, mat='srfw_brass', scale=(1, 1, 1))
        for i in range(7):
            a = rad(-110 + 220 * i / 6); q = p + V((sx * 0.085, 0, -0.045)) + V((sx * 0.07 * math.cos(a), 0.075 * math.sin(a), -0.01)); m.cone(q, q + V((sx * 0.03 * math.cos(a), 0.015 * math.sin(a), -0.075)), 0.013, 0.01, light(BR, 0.15), 'arm' + nm, n=4, mat='srfw_brass')
        m.lathe([(0.09, 0), (0.118, 0.0), (0.122, 0.09), (0.1, 0.1)], BLACKC, 'fore' + nm, base=r.wr[sx] - r.d2[sx] * 0.15, axis=r.d2[sx], n=12, mat=M_); m.lathe([(0.1, 0), (0.126, 0.004), (0.126, 0.022), (0.1, 0.026)], BR, 'fore' + nm, base=r.wr[sx] - r.d2[sx] * 0.155, axis=r.d2[sx], n=12, mat='srfw_brass')
    # ---- neck, collar, tie
    m.lathe([(0.12, 0), (0.17, 0.02), (0.165, 0.11), (0.135, 0.12)], COAT, 'chest', base=S + V((0, 0.0, -0.03)), axis=(0, -0.12, 1), n=14, mat=M_)
    m.fin([S + V((x, y, z)) for x, y, z in ((-0.11, -0.155, 0.07), (0.11, -0.155, 0.07), (0.055, -0.245, -0.12), (0, -0.265, -0.2), (-0.055, -0.245, -0.12))], 0.02, WHITEC, 'chest', mat=M_)
    m.fin([S + V((x, y, z)) for x, y, z in ((-0.035, -0.19, 0.05), (0.035, -0.19, 0.05), (0.022, -0.21, 0.0), (0.05, -0.27, -0.16), (0, -0.285, -0.22), (-0.05, -0.27, -0.16), (-0.022, -0.21, 0.0))], 0.02, C('#1b1a22'), 'chest', mat=M_)
    # ---- a chin and an opinion
    g = m.group('skin', voxel=0.012, tris=620, smooth=4)
    m.ell(Hc + V((0, -0.02, -0.02)), (0.165, 0.175, 0.19), SKIN, 'head', fuse=g, mat='srfw_skin'); m.ell(Hc + V((0, -0.115, -0.13)), (0.135, 0.095, 0.085), SKIN, 'head', fuse=g, mat='srfw_skin')
    for sx in (1, -1):
        m.ell(Hc + V((sx * 0.038, -0.205, -0.15)), (0.045, 0.035, 0.045), SKIN, 'head', fuse=g, mat='srfw_skin', sub=1)
    m.cap(Hc + V((0, -0.19, 0.03)), Hc + V((0, -0.225, -0.035)), 0.026, 0.04, SKIN, 'head', fuse=g, mat='srfw_skin')
    m.sculpt(g, s_groove([Hc + V((-0.085, -0.17, -0.107)), Hc + V((0, -0.21, -0.088)), Hc + V((0.085, -0.17, -0.107))], 0.011, 0.018)); m.paint(Hc + V((0, -0.2, -0.095)), (0.1, 0.05, 0.02), C('#5c2f2a'), 0.8, group=g); m.paint(Hc + V((0, -0.15, -0.16)), (0.17, 0.12, 0.07), C('#8d6a5c'), 0.55, group=g)
    m.tube([Hc + V((-0.1, -0.2, -0.075)), Hc + V((0, -0.245, -0.06)), Hc + V((0.1, -0.2, -0.075))], [0.012, 0.032, 0.012], C('#2a1d18'), 'head', fuse=None, mat=M_, n=5, sub=2)                  # moustache, regulation width
    # ---- helmet: gold dome, black visor, and the company's roof for a crest
    H0 = Hc + V((0, 0.0, 0.04))
    m.lathe([(0.2, -0.05), (0.226, -0.03), (0.226, 0.03), (0.205, 0.105), (0.145, 0.165), (0.0, 0.195)], BR, 'head', base=H0 + V((0, 0.02, 0.03)), axis=(0, 0.3, 1), n=16, mat='srfw_brass', thr=70, scale=(1, 1.1, 1))
    m.lathe([(0.205, 0.0), (0.262, 0.0), (0.264, 0.016), (0.226, 0.03)], light(BR, 0.12), 'head', base=H0 + V((0, 0.0, 0.03)), axis=(0, 0.3, 1), n=18, mat='srfw_brass', scale=(1, 1.06, 1))
    m.sheet(lambda u, v: H0 + V((0.2 * math.sin((u - 0.5) * 2.2), -0.205 * math.cos((u - 0.5) * 2.2) - 0.02 + 0.02 * v, 0.03 - 0.085 * v)), 8, 1, 0.022, C('#17161d'), 'head', mat='srfw_leather', flip=True)
    for sx in (1, -1):
        m.bx(H0 + V((sx * 0.078, -0.226, -0.012)), (0.085, 0.018, 0.026), C('#ff5a3a'), 'head', rot=(0, sx * 16, sx * 18), mat='glow', bevel=0.004)
    R0 = H0 + V((0, 0.1, 0.225))
    for sx in (1, -1):                                       # two slopes, tiled, and a ridge
        m.bx(R0 + V((sx * 0.088, 0, 0.055)), (0.235, 0.36, 0.03), COAT, 'head', rot=(0, sx * 42, 0), mat='srfw_cloth', bevel=0.01, seg=1)
        for i in range(3):
            m.bx(R0 + V((sx * (0.045 + 0.05 * i), 0, 0.112 - 0.045 * i)), (0.03, 0.37, 0.02), light(COAT, 0.14), 'head', rot=(0, sx * 42, 0), mat='srfw_cloth', bevel=0.007)
    m.bx(R0 + V((0, 0, 0.135)), (0.05, 0.39, 0.035), BR, 'head', mat='srfw_brass', bevel=0.012); m.bx(R0 + V((0.09, 0.09, 0.13)), (0.05, 0.05, 0.12), BR, 'head', mat='srfw_brass', bevel=0.008); m.bx(R0 + V((0, 0, 0.0)), (0.2, 0.3, 0.1), BR, 'head', mat='srfw_brass', bevel=0.02)
    # ---- hands, baton
    f = Fr(r.hc[-1], (30, 0, -24))
    fist(m, r.hc[-1], f.d(0, 0, 1), f.d(0, -1, 0), 0.092, BLACKC, 'foreR', group='glove', mat='srfw_leather'); fist(m, r.hc[1], (0.1, 0, 1), (0.2, -1, 0), 0.092, BLACKC, 'foreL', group='glove', mat='srfw_leather', thumb=-1); m.group('glove', voxel=0.014, tris=480)
    m.lathe([(0, -0.16), (0.036, -0.155), (0.04, -0.13), (0.03, -0.11), (0.03, 0.09), (0.045, 0.1), (0.045, 0.125), (0.033, 0.135), (0.036, 0.5), (0.04, 0.6), (0, 0.61)], C('#26242e'), 'foreR', base=f.p(0, 0, 0), axis=f.d(0, 0, 1), n=10, mat='srfw_leather')
    for z in (0.44, 0.57):
        m.lathe([(0.03, 0), (0.047, 0.004), (0.047, 0.036), (0.03, 0.04)], BR, 'foreR', base=f.p(0, 0, z), axis=f.d(0, 0, 1), n=10, mat='srfw_brass')
    # ---- the shutter
    c = r.hc[1] + V((0.05, -0.14, -0.05)); m.bone('shield', r.hc[1], 'foreL')
    F = Matrix.Rotation(rad(14), 3, 'Z') @ Matrix.Rotation(rad(-6), 3, 'X'); W, H_ = 0.68, 1.06
    q = lambda x, y, z: c + F @ V((x, y, z))
    n_ = 9
    for i in range(n_):
        z = -H_ / 2 + H_ * (i + 0.5) / n_
        m.sheet(lambda u, v, z=z: q((u - 0.5) * W, 0.32 * (u - 0.5) ** 2 - 0.022 * math.sin(math.pi * v), z + (v - 0.5) * H_ / n_ * 0.98), 6, 2, 0.026, SHUT if i % 2 else dark(SHUT, 0.94), 'shield', mat='srfw_cloth', thr=35, back=0.6)
    for sx in (1, -1):
        m.bx(q(sx * W * 0.52, 0.085, 0), (0.055, 0.07, H_ + 0.02), C('#9aa3ad'), 'shield', rot=F, mat='srfw_brass', bevel=0.014)
    m.cyl(q(-W * 0.56, 0.05, H_ / 2 + 0.06), q(W * 0.56, 0.05, H_ / 2 + 0.06), 0.088, COAT, 'shield', n=12, bevel=0.012, mat='srfw_cloth')
    for sx in (1, -1):
        m.cyl(q(sx * W * 0.56, 0.05, H_ / 2 + 0.06), q(sx * W * 0.61, 0.05, H_ / 2 + 0.06), 0.1, BR, 'shield', n=12, bevel=0.01, mat='srfw_brass')
    m.bx(q(0, 0.02, -H_ / 2 - 0.02), (W * 1.06, 0.075, 0.075), BR, 'shield', rot=F, mat='srfw_brass', bevel=0.018)
    lg = lambda pts: m.fin([q(x, -0.052, z) for x, z in pts], 0.03, COAT, 'shield', mat='srfw_cloth')
    lg([(-0.25, 0.13), (0, 0.34), (0.25, 0.13), (0.25, 0.06), (0, 0.265), (-0.25, 0.06)]); lg([(-0.17, 0.08), (-0.08, 0.08), (0.0, -0.19), (0.08, 0.08), (0.17, 0.08), (0.045, -0.3), (-0.045, -0.3)])
    m.bx(q(0.0, -0.05, -0.41), (0.36, 0.02, 0.075), COAT, 'shield', rot=F, mat='srfw_cloth', bevel=0.006); m.bx(q(0.0, -0.062, -0.41), (0.28, 0.01, 0.022), WHITEC, 'shield', rot=F, mat='srfw_cloth', bevel=0.003)
    # keycard on its lanyard
    m.bone('card', Q(0.45, -0.24, -0.1), 'chest'); m.tube([S + V((-0.12, -0.14, 0.03)), Q(0.75, -0.285, -0.17), Q(0.45, -0.25, -0.12)], 0.011, C('#f0c83c'), 'chest', fuse=None, mat=M_, n=4, sub=2)
    m.bx(Q(0.36, -0.275, -0.12), (0.085, 0.016, 0.12), WHITEC, 'card', mat=M_, bevel=0.006); m.bx(Q(0.4, -0.285, -0.12), (0.06, 0.01, 0.045), C('#3a6fc0'), 'card', mat=M_, bevel=0.002)

    m.clip('idle', 2.6, lambda t: legs(m, {'body': T(0, 0, -0.004 + 0.006 * sn(t * 2), 0, 0, 0), 'chest': R(1.6 * sn(t * 2, 0.1), 0, 2 * sn(t)), 'head': R(0, 0, 22 * (seg(t, 0.12, 0.24) - seg(t, 0.42, 0.54)) - 22 * (seg(t, 0.56, 0.68) - seg(t, 0.86, 0.98))),
        'foreR': R(-16 * max(0, sn(t * 4)) * bump(t, 0.05, 0.3, 0.55), 0, 0), 'armL': R(1.5 * sn(t * 2, 0.3), 0, 0), 'card': R(5 * sn(t * 2), 5 * sn(t, 0.3), 0)}), True)          # taps the baton
    gait(m, dur=0.56, step=0.86, lift=0.13, stance=0.52, bob=0.03, crouch=0.025, sway=0.018, lean=5, roll=2.5, yaw=6, arm=28, fore=10, bend=4, armk=(0.15, 1.1), heel=24, toe=34, extra=lambda t: {'card': R(24 * sn(t * 2), 12 * sn(t), 0), 'armL': R(-6, 0, 0), 'shield': R(2 * sn(t * 2, 0.3), 0, 0)})
    # shuts the shutter in your face, then the baton
    WIND = {'body': T(0, 0.1, -0.04, -4, 0, -26), 'chest': R(-6, 0, -20), 'head': R(0, 0, 40), 'armL': R(16, 0, 10), 'foreL': R(10, 0, 0), 'armR': R(-60, 26, 0), 'foreR': R(-54, 0, 0), '@R': T(0, 0.1, 0)}
    BASH = {'body': T(0, -0.24, -0.09, 12, 0, 30), 'chest': R(10, 0, 28), 'head': R(-10, 0, -50), 'armL': R(-42, 6, -8), 'foreL': R(16, 0, 0), 'armR': R(-104, 34, 0), 'foreR': R(-40, 0, 0), '@L': T(0, -0.32, 0), '@R': T(0, 0.06, 0, 22), 'card': R(-60, 0, 0)}
    CLUB = {'body': T(0, -0.22, -0.1, 14, 0, -14), 'chest': R(12, 0, -28), 'head': R(-14, 0, 34), 'armL': R(4, 16, 0), 'armR': R(4, -8, 8), 'foreR': R(24, 0, 0), '@L': T(0, -0.32, 0), '@R': T(0, 0.06, 0, 26)}
    m.clip('attack', 0.62, lambda t: legs(m, seq(t, [(0, {}), (0.16, WIND, 'o'), (0.34, BASH, 'I'), (0.4, BASH), (0.56, CLUB, 'I'), (0.68, CLUB), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.22, {'body': T(0, 0.1, -0.03, -9, 0, 10), 'chest': R(-10, 0, 8), 'head': T(0, 0, 0.03, -16, 6, 0), 'armL': R(-18, 0, 0), 'armR': R(-20, 16, 0), 'card': R(40, 0, 0), '@R': T(0, 0.12, 0)}, 'o'), (1, {})])), False)
    # death: at attention to the last. Goes over backwards like a plank, bounces once, and the shutter comes down
    up_ = {'chest': R(-3, 0, 0), 'head': R(-8, 0, 0), 'armL': R(14, -8, 0), 'foreL': R(60, 0, 0), 'armR': R(-4, 8, 0), 'foreR': R(66, 0, 0)}
    tip = (0, 0.12, 0)
    def dead(t):
        a = 7 * bump(t, 0.05, 0.14, 0.22) - 7 * bump(t, 0.18, 0.28, 0.36)
        fall = -88 * seg(t, 0.32, 0.62) ** 2.2 + 5 * bump(t, 0.62, 0.69, 0.76)
        p = {k: [x * min(1, t / 0.12) if i < 6 else x for i, x in enumerate(v)] for k, v in up_.items()}
        p['body'] = pivot(m, (a + fall, 0, 0), tip=tip, to=(0, 0, 0.13 * seg(t, 0.45, 0.62)))
        k = seg(t, 0.4, 0.86); p['shield'] = T(-0.12 * k, -0.1 * k, 0.1 * k, -20 * k + 10 * bump(t, 0.84, 0.89, 0.95), 0, -8 * k)
        p['card'] = R(-30 * bump(t, 0.6, 0.68, 0.9), 0, 0)
        return p
    m.clip('death', 1.2, dead, False)


# ------------------------------------------------------------------ the Shrunken (shared bits)

def shrunken_face(m, Hc, bone, pale, glow='#9aa3b8', eye=0.015):
    """Hollow face: pale mask, two dark eye holes with a faint light far inside, a gaping mouth."""
    m.paint(Hc + V((0, -0.15, -0.01)), (0.17, 0.12, 0.22), pale, 0.9)
    for sx in (1, -1):
        c = Hc + V((sx * 0.066, -0.138, 0.035))
        m.ball(c, (0.052, 0.034, 0.064), BLACK, bone, sub=1, rot=(0, sx * 14, 0))
        m.ball(c + V((0, -0.03, -0.005)), eye, C(glow), bone, mat='glow', sub=1)
    m.ball(Hc + V((0, -0.148, -0.105)), (0.036, 0.026, 0.06), BLACK, bone, sub=1)


def long_fingers(m, r, sx, col, n=4, L=0.2):
    side = Vector((0, -1, 0)) if abs(r.d2[sx].y) < 0.7 else Vector((1, 0, 0))
    claws(m, r.hc[sx], r.d2[sx], r.hb[sx], n=n, L=L, r=0.02, col=col, spread=0.32, side=side, curl=(0, -0.05, -0.1), off=0.03)


# ------------------------------------------------------------------ mon_shrunken
# A Shrunken: grey, hollow, hunched, arms to its knees, a sack of what it took over one shoulder. No colour at all.

@model('mon_shrunken', tris=7600, size=1.6)
def mon_shrunken(m):
    b(m)
    PALE = C('#a9a8ad'); SHIRT = C('#7d7f88'); VEST = C('#5a5b66'); TRO = C('#4b4a54'); SHOE = C('#38363e'); PAPER = C('#dcd9d2')
    m.alias = {'srfw_fur': 'srfw_cloth'}; m.dirt = (C('#5a5856'), 0.35, 0.5); m.hue = 0.025; m.cavity = 0.42; m.cool = 0.16
    r = skeleton(m, H=1.62, hip=0.43, hunch=26, y0=0.12, sh_w=0.2, sh_drop=0.07, hip_w=0.1, stance=1.35, knee=0.07, neck=-0.05, head_r=0.25, head_fwd=0.2, ua=0.34, fa=0.34, hand=0.13,
                 armR=dict(spread=12, swing=-2, elbow=14, twist=0), armL=dict(spread=13, swing=4, elbow=44, twist=16), turn=6)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc
    m.bone('lid', Hc + V((0, -0.1, 0.09)), 'head')
    g = m.group('skin', voxel=0.013, tris=2100, smooth=5)
    M_ = 'srfw_skin'
    m.ell(Hc + V((0, 0.035, 0.08)), (0.215, 0.235, 0.21), PALE, 'head', fuse=g, mat=M_)                       # an egg of a head, heavy at the back
    m.ell(Hc + V((0, -0.105, -0.06)), (0.14, 0.125, 0.155), PALE, 'head', fuse=g, mat=M_)
    m.cap(Hc + V((0, -0.2, 0.03)), Hc + V((0, -0.24, -0.05)), 0.026, 0.038, PALE, 'head', fuse=g, mat=M_)     # long nose
    m.tube([S + V((0, 0.02, -0.04)), S.lerp(Hc, 0.5) + V((0, 0.07, -0.02)), Hc + V((0, 0.08, -0.04))], [0.085, 0.07, 0.09], PALE, 'chest', fuse=g, mat=M_, n=9)
    for sx in (1, -1):
        nm = r.side(sx)
        m.ell(Hc + V((sx * 0.205, 0.02, 0.01)), (0.03, 0.055, 0.075), PALE, 'head', rot=(0, sx * 14, 0), fuse=g, mat=M_, sub=1)
        m.cap(Hc + V((sx * 0.03, -0.185, 0.155)), Hc + V((sx * 0.145, -0.135, 0.095)), 0.03, 0.026, PALE, 'head', fuse=g, mat=M_)        # brows that give up
        m.sculpt(g, s_bulge(Hc + V((sx * 0.088, -0.2, 0.05)), (0.06, 0.08, 0.06), -0.07)); m.paint(Hc + V((sx * 0.088, -0.16, 0.05)), (0.085, 0.1, 0.075), C('#2e2c36'), 0.95, 0.55, group=g)
        m.sculpt(g, s_bulge(Hc + V((sx * 0.105, -0.2, -0.035)), (0.05, 0.06, 0.022), 0.018))                                            # bags under the eyes
        wr, hc, d2 = r.wr[sx], r.hc[sx], r.d2[sx]
        m.cap(wr - d2 * 0.09, wr, 0.042, 0.038, PALE, 'fore' + nm, fuse=g, mat=M_)
        F = Fr(hc, frame_zy(d2, (sx, -0.3, 0)).to_4x4())
        m.ell(hc, (0.036, 0.055, 0.075), PALE, 'fore' + nm, rot=frame_zy(d2, (sx, -0.3, 0)), fuse=g, mat=M_)
        for i in range(4):
            y = -0.05 + 0.034 * i
            m.tube([F.p(0, y * 0.8, 0.05), F.p(-0.012, y * 1.15, 0.13), F.p(-0.045, y * 1.2, 0.2 - 0.012 * abs(i - 1.4))], [0.021, 0.019, 0.014], PALE, 'fore' + nm, fuse=g, mat=M_, n=6, sub=2)
        m.tube([F.p(0, -0.05, -0.02), F.p(-0.03, -0.085, 0.05), F.p(-0.045, -0.08, 0.1)], [0.022, 0.02, 0.015], PALE, 'fore' + nm, fuse=g, mat=M_, n=6, sub=2)
        m.ball(Hc + V((sx * 0.088, -0.142, 0.043)), 0.031, C('#cfe0ff'), 'head', mat='ember', sub=1)
    m.sculpt(g, s_groove([Hc + V((x, -0.23 + 2.2 * x * x, -0.135 - 3.2 * x * x)) for x in (-0.085, -0.045, 0, 0.045, 0.085)], 0.014, 0.022)); m.paint(Hc + V((0, -0.225, -0.14)), (0.1, 0.06, 0.03), C('#5c4e5a'), 0.8, group=g)
    m.sculpt(g, s_wrinkle(Hc + V((0, -0.12, 0.22)), (0, 0.4, 1), 0.04, 0.007, 0.12, seed=4)); m.sculpt(g, s_lumps(7, 0.005))
    m.paint(Hc + V((0, 0.02, 0.29)), (0.17, 0.17, 0.07), light(PALE, 0.35), 0.6, group=g); m.paint(Hc + V((0, 0.05, -0.12)), (0.26, 0.26, 0.09), dark(PALE, 0.65), 0.6, group=g)
    # the last of the hair: a thin fringe from ear to ear, and three strands combed over the top
    HR = mix(C('#6d6a72'), PALE, 0.2)
    m.scatter('skin', 70, 0.075, 0.02, lambda p, n: V((n.x * 0.35, n.y * 0.35 - 0.1, -1)), region=lambda p, n: 1.0 if (p.y > Hc.y + 0.01 and -0.06 < p.z - Hc.z < 0.12 and n.z < 0.75 and p.z > Hc.z - 0.06) else 0.0, lift=0.22, bend=0.5, col=HR, tip=1.35, root=0.75, seed=6, spacing=0.032, mat='srfw_fur', bone='head')
    for x, k in ((-0.06, 0.02), (0.005, 0.0), (0.07, 0.035)):
        m.tube([Hc + V((x * 0.7, 0.16, 0.225)), Hc + V((x + 0.01, 0.03, 0.302 - abs(x) * 0.4)), Hc + V((x * 1.1 + 0.02, -0.09, 0.285 - abs(x) * 0.5)), Hc + V((x * 1.2 + 0.035, -0.17, 0.22 - k)), Hc + V((x * 1.2 + 0.05, -0.215, 0.15 - k))], [0.004, 0.0085, 0.0085, 0.007, 0.002], HR, 'head', fuse=None, mat='srfw_fur', n=4, sub=2)
    # ---- uniform, three sizes too big now
    g = m.group('shirt', voxel=0.016, tris=1500)
    for sx in (1, -1):
        sleeve(m, g, r, sx, SHIRT, rr=(0.084, 0.078, 0.074), cut=0.05, wr=0.012, cap=1.0)
        m.lathe([(0.05, 0), (0.088, 0.0), (0.094, 0.05), (0.06, 0.055)], light(SHIRT, 0.2), 'fore' + r.side(sx), base=r.wr[sx] - r.d2[sx] * 0.09, axis=r.d2[sx], n=12, fuse=g, mat='srfw_cloth', thr=180)
        trouser(m, g, r, sx, TRO, rr=(0.115, 0.1, 0.1), end=0.92, wr=0.013)
    m.torus(S + V((0, 0.03, -0.01)), 0.1, 0.034, light(SHIRT, 0.22), 'chest', rot=(-24, 0, 0), fuse=g, mat='srfw_cloth', n=14, m=6)
    m.ell(Pc, (0.18, 0.15, 0.13), TRO, 'body', fuse=g, mat='srfw_cloth')
    g = m.group('vest', voxel=0.015, tris=1050)
    m.ell(Q(0.72, 0.01), (0.225, 0.17, 0.235), VEST, 'chest', rot=(30, 0, 0), fuse=g, mat='srfw_cloth')
    m.lathe([(0, 0), (0.255, 0), (0.26, 0.03), (0.215, 0.2), (0.185, 0.38), (0, 0.4)], VEST, 'body', base=Pc + V((0, 0.0, -0.1)), axis=(0, -0.42, 1), n=18, scale=(1, 0.78, 1), fuse=g, mat='srfw_cloth', thr=180)
    m.sculpt(g, s_folds(Pc, 9, 0.02, S.z - 0.1, Pc.z - 0.1, seed=6)); m.sculpt(g, s_wrinkle(Q(0.45), r.u, 0.09, 0.012, 0.25, seed=5))
    m.sculpt(g, s_groove([Q(1.0, -0.12), Q(0.7, -0.24), Q(0.3, -0.24), Q(-0.05, -0.24)], 0.012, 0.018))
    m.belt('vest', Q(0.02), r.u, 0.03, light(VEST, 0.16), th=0.008, n=16)
    for k in (0.65, 0.42, 0.2):
        m.stud('vest', Q(k, -0.1, 0.035), (0.05, -1, 0.1), lambda p, n: rivet(m, p, n, 0.02, C('#c9c6bd'), 'body', mat='srfw_bone'))
    m.stud('vest', Q(0.74, 0, -0.1), (-0.25, -1, 0.35), lambda p, n: m.bx(p + n * 0.008, (0.13, 0.065, 0.014), PAPER, 'chest', rot=frame_zy(n, (0.1, 0, 1)), mat='srfw_paper', bevel=0.005))        # nothing on the badge
    m.patch('vest', Q(0.1, 0, 0.12), (0.5, -1, 0), 0.11, 0.1, light(VEST, 0.18), stitch=PAPER, jag=0.01, seed=8, roll=-8)
    for sx in (1, -1):
        boot(m, r, sx, SHOE, C('#222026'), L=0.27, W=0.085, shaft=0.06, sr=0.062)
    m.group('boots', voxel=0.015, tris=340)
    # ---- the list
    F = Fr(r.hc[1] + r.d2[1] * 0.08, frame_zy((0.25, -1, 0.5), (0, 0, 1)).to_4x4())
    m.bone('sack', r.hc[1] + r.d2[1] * 0.1, 'foreL')
    m.sheet(lambda u, v: r.hc[1] + r.d2[1] * 0.06 + V((-0.02 + (u - 0.5) * 0.15, -0.05 - 0.05 * math.sin(v * 4.6), 0.03 - v * 0.42 + (0.05 if v > 0.95 else 0))), 2, 10, 0.008, PAPER, 'sack', mat='srfw_paper', back=0.88, thr=60, vc=lambda u, v: mix(PAPER, C('#8d8b90'), 0.45 if (int(v * 10) % 2 and v > 0.1) else 0))

    m.clip('idle', 3.0, lambda t: legs(m, {      # one long sigh
        'body': T(0.012 * sn(t), 0, -0.012 + 0.012 * sn(t, 0.0), 0, 2 * sn(t), 0), 'chest': R(-6 * seg(t, 0.1, 0.32) + 10 * seg(t, 0.36, 0.5) - 4 * seg(t, 0.6, 0.95), 0, 2 * sn(t, 0.2)), 'head': R(-8 * seg(t, 0.12, 0.34) + 16 * seg(t, 0.38, 0.54) - 8 * seg(t, 0.65, 0.98), 5 * sn(t, 0.1), 6 * sn(t, 0.4)),
        'armR': R(-3 * seg(t, 0.1, 0.32) + 6 * seg(t, 0.36, 0.5) - 3 * seg(t, 0.6, 0.95), 0, 0), 'armL': R(4 * sn(t, 0.4), 0, 0), 'foreL': R(-10 * bump(t, 0.62, 0.75, 0.95), 0, 0), 'sack': R(5 * sn(t * 2), 6 * sn(t, 0.3), 0)}), True)
    gait(m, dur=0.74, step=0.98, lift=0.09, stance=0.58, bob=0.03, crouch=0.05, sway=0.045, lean=9, roll=6, yaw=6, arm=16, fore=5, bend=2, head=0.2, toe=30, heel=10, extra=lambda t: {
        'head': R(6 + 6 * sn(t * 2, 0.35), 7 * sn(t, 0.25), 0), 'sack': R(24 * sn(t * 2, 0.2), 10 * sn(t), 0), 'armL': R(8, 0, 0), 'armR': R(12, 0, 0)})
    # it does not want to hit you. It raises both arms like a blanket and falls on you
    WIND = {'body': T(0, 0.08, 0.02, -26, 0, 0), 'chest': R(-22, 0, 0), 'head': R(-10, 14, 0), 'armR': R(-150, 16, 0), 'foreR': R(-24, 0, 0), 'armL': R(-140, -16, 0), 'foreL': R(-34, 0, 0), 'sack': R(-60, 0, 0), '@R': T(0, -0.04, 0)}
    HIT = {'body': T(0, -0.24, -0.13, 20, 0, 0), 'chest': R(20, 0, 0), 'head': R(8, -6, 0), 'armR': R(-26, 0, 12), 'armL': R(-34, 0, -12), 'foreR': R(10, 0, 0), 'foreL': R(6, 0, 0), 'sack': R(60, 0, 0), '@R': T(0, -0.34, 0), '@L': T(0, 0.03, 0, 26)}
    m.clip('attack', 0.62, lambda t: legs(m, seq(t, [(0, {}), (0.28, WIND, 'o'), (0.44, HIT, 'I'), (0.6, {**HIT, 'head': R(16, 6, 0), 'sack': R(-20, 0, 0)}, 'o'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.25, {'body': T(0, 0.1, -0.08, -10, 5, -12), 'chest': R(-12, 0, -10), 'head': R(-26, -18, 0), 'armR': R(-50, 20, 0), 'foreR': R(-70, 0, 0), 'armL': R(-50, -20, 0), 'foreL': R(-76, 0, 0), '@L': T(0, 0.12, 0)}, 'o'), (1, {})])), False)
    # death: sinks to its knees, looks up once, then folds up like laundry
    z = Pc.z; kz = 0.36
    KN = {'body': T(0, 0.02, -(z - kz), 6, 0, 0), 'chest': R(6, 0, 0), 'head': R(20, 0, 0), 'legL': R(-16, 0, 0), 'shinL': R(100, 0, 0), 'legR': R(-16, 0, 0), 'shinR': R(100, 0, 0), 'footL': R(44, 0, 0), 'footR': R(44, 0, 0), 'armL': R(6, -6, 0), 'armR': R(6, 6, 0), 'sack': R(-70, 0, 0)}
    LOOK = {**KN, 'chest': R(-26, 0, 0), 'head': R(-44, 8, 0), 'body': T(0, 0.02, -(z - kz), -4, 0, 0)}
    END = {'body': T(0, -0.02, -(z - 0.24), 40, 0, 6), 'chest': R(34, 0, 6), 'head': R(20, 22, 0), 'legL': R(-62, -6, 0), 'shinL': R(110, 0, 0), 'legR': R(-62, 6, 0), 'shinR': R(110, 0, 0), 'footL': R(46, 0, 0), 'footR': R(46, 0, 0), 'armL': R(-20, -30, 0), 'foreL': R(10, 0, 0), 'armR': R(-20, 34, 0), 'sack': R(-60, 0, 40)}
    m.clip('death', 1.3, lambda t: seq(t, [(0, {}), (0.26, KN, 'I'), (0.32, {**KN, 'head': R(28, 0, 0)}, 'o'), (0.52, LOOK, 's'), (0.6, LOOK), (0.85, END, 'I'), (1, {**END, 'chest': R(36, 0, 6), 'armL': R(-24, -34, 0), 'armR': R(-24, 38, 0)}, 'o')]), False)


# ------------------------------------------------------------------ mon_repossessor
# A Shrunken in a debt collector's long coat and brimmed hat: chain sash, a chain with a big brass padlock in one
# hand, the repossession notice on a clipboard in the other, pale eyes burning under the brim.

@model('mon_repossessor', tris=8600, size=2.1)
def mon_repossessor(m):
    b(m)
    COAT = C('#3f4358'); COATD = C('#23253a'); HAT = C('#2f3144'); GLV = C('#d9d4c6'); CH = C('#a9afb8'); PAPER = C('#f3eedd'); WD = C('#a5683a'); RED_ = C('#c8242a')
    m.keep_col(GLV, CH, PAPER, WD, RED_); m.dirt = (C('#4a463e'), 0.25, 0.35); m.alias = {'srfw_canvas': 'srfw_cloth', 'srfw_wax': 'srfw_cloth', 'srfw_leather': 'srfw_cloth', 'srfw_brass': 'srfw_iron'}
    r = skeleton(m, H=2.02, hip=0.46, hunch=13, y0=0.05, sh_w=0.27, sh_drop=0.05, hip_w=0.11, stance=1.25, knee=0.05, neck=0.05, head_r=0.2, head_fwd=0.1, ua=0.36, fa=0.35, hand=0.12,
                 armR=dict(spread=20, swing=16, elbow=74, twist=8), armL=dict(spread=16, swing=26, elbow=80, twist=22), turn=8)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc
    M_ = 'srfw_cloth'
    g = m.group('coat', voxel=0.019, tris=1900)
    m.ell(Q(0.75, 0.02), (0.26, 0.19, 0.27), COAT, 'chest', rot=(13, 0, 0), fuse=g, mat=M_); m.ell(Q(0.28, 0), (0.2, 0.165, 0.27), COAT, 'body', rot=(10, 0, 0), fuse=g, mat=M_)
    for sx in (1, -1):
        sleeve(m, g, r, sx, COAT, rr=(0.098, 0.09, 0.098), cut=0.06, wr=0.012, cap=1.1)
        m.lathe([(0.07, 0), (0.118, 0.0), (0.128, 0.13), (0.08, 0.13)], light(COAT, 0.1), 'fore' + r.side(sx), base=r.wr[sx] - r.d2[sx] * 0.17, axis=r.d2[sx], n=14, fuse=g, mat=M_, thr=180)
    m.sculpt(g, s_wrinkle(Q(0.2), r.u, 0.075, 0.01, 0.26)); m.sculpt(g, s_ridge(5, 0.006, seed=8))
    # skirts to the ankle, split up the front and moving with the legs
    skirt(m, Q(0.2, 0), (0.195, 0.165), (0.37, 0.35), 0.82, COAT, 'body', n=30, rows=7, k=9, amp=0.05, a0=-80, a1=260, seed=6, rag=0.12, wfn=lambda u, v: coat_w(0.16, 0.85)(math.cos(rad(-80 + 340 * u)) * 0.3, v), bell=0.85, off=(0, 0.03))
    m.bone('coat', S + V((0, 0.06, 0)), 'chest')
    skirt(m, S + V((0, 0.03, 0.05)), (0.13, 0.12), (0.43, 0.33), 0.36, COAT, 'coat', n=26, rows=4, k=11, amp=0.034, a0=-70, a1=250, seed=11, bell=0.6, wfn=lambda u, v: {'chest': 1 - v * 0.8, 'coat': v * 0.8}, tip=dark(COAT, 0.42))
    skirt(m, S + V((0, 0.03, 0.08)), (0.12, 0.11), (0.33, 0.26), 0.2, light(COAT, 0.07), 'chest', n=22, rows=3, k=9, amp=0.02, a0=-66, a1=246, seed=15, bell=0.6)
    m.sheet(lambda u, v: S + V(((0.14 + 0.07 * v) * math.cos(rad(-58 + 296 * u)), 0.03 + (0.13 + 0.06 * v) * math.sin(rad(-58 + 296 * u)), 0.03 + 0.2 * v - 0.05 * abs(math.sin(rad(-58 + 296 * u))) * v)), 14, 2, 0.022, COATD, 'chest', mat=M_, flip=False, back=1.3)            # collar up
    for k in (0.12, 0.32, 0.52, 0.72):
        for sx in (1, -1):
            m.stud('coat', Q(k, 0, sx * 0.065), (sx * 0.1, -1, 0), lambda p, n: rivet(m, p, n, 0.021, CH, 'chest' if k > 0.42 else 'body', k=6))
    # ---- legs, shoes that click
    g = m.group('trousers', voxel=0.018, tris=420)
    m.ell(Pc, (0.17, 0.14, 0.12), COATD, 'body', fuse=g, mat=M_)
    for sx in (1, -1):
        trouser(m, g, r, sx, COATD, rr=(0.1, 0.085, 0.078), end=0.95, wr=0.008); boot(m, r, sx, C('#1b1a22'), C('#0e0d14'), L=0.32, W=0.082, shaft=0.05, sr=0.06, toe=0.85, mat='srfw_cloth')
    m.group('boots', voxel=0.016, tris=330)
    # ---- nobody home
    m.ell(Hc + V((0, 0, -0.01)), (0.15, 0.165, 0.2), C('#0d0d16'), 'head', fuse=None, mat=M_)
    for sx in (1, -1):
        m.lathe([(0, -0.012), (0.042, -0.004), (0.035, 0.012), (0, 0.02)], C('#e9f4ff'), 'head', base=Hc + V((sx * 0.068, -0.152, -0.035)), axis=(sx * 0.3, -1, 0.1), n=8, mat='glow', scale=(1.25, 0.62, 1), rot=None)
    m.bone('hat', Hc + V((0, 0.0, 0.11)), 'head')
    HB = Hc + V((0, 0.005, 0.1)); Rh = Euler((rad(-22), rad(5), 0)).to_matrix(); hq = lambda p: HB + Rh @ V(p)
    m.sheet(lambda u, v: hq(((0.15 + 0.23 * v) * math.cos(math.tau * u), (0.165 + (0.24 if u < 0.5 else 0.17 + 0.07 * abs(math.cos(math.tau * u))) * v) * math.sin(math.tau * u), 0.02 - 0.03 * v + 0.05 * v * v * math.cos(2 * math.tau * u) - 0.07 * v * v * math.sin(math.tau * u))), 24, 2, 0.026, HAT, 'hat', mat=M_, closed=True, back=0.45, vc=lambda u, v: mix(dark(HAT, 0.8), light(HAT, 0.12), v))
    m.lathe([(0.175, 0.0), (0.168, 0.06), (0.158, 0.15), (0.15, 0.2), (0.12, 0.225), (0.05, 0.19), (0, 0.185)], HAT, 'hat', base=hq((0, 0, 0)), axis=Rh @ V((0, 0, 1)), n=16, mat=M_, thr=70, scale=(1, 1.1, 1))
    m.lathe([(0.165, 0.012), (0.186, 0.014), (0.181, 0.066), (0.165, 0.068)], RED_, 'hat', base=hq((0, 0, 0)), axis=Rh @ V((0, 0, 1)), n=16, mat=M_, scale=(1, 1.1, 1))
    m.bx(hq((0.1, -0.165, 0.1)), (0.12, 0.012, 0.075), PAPER, 'hat', rot=(-8, 14, 30), mat='srfw_paper', bevel=0.004); m.bx(hq((0.104, -0.174, 0.1)), (0.08, 0.008, 0.02), RED_, 'hat', rot=(-8, 14, 30), mat='srfw_paper', bevel=0.002)          # "PAID", crossed out
    # ---- chains and padlock
    def ch(skins):
        pts = [m.outer(skins, ('coat',), p + V((0, -0.4, 0)), (0, 1, 0))[0] + V((0, -0.035, 0)) for p in (Q(0.86, 0, 0.2), Q(0.66, 0, 0.12), Q(0.46, 0, 0.02), Q(0.28, 0, -0.08), Q(0.16, 0, -0.17))]
        n0 = len(m.pieces); chain(m, pts, 0.034, CH, 'chest', w=0.27)
    m.later(ch)
    m.bone('chain1', Q(0.28, -0.2, -0.08), 'chest'); m.bone('chain2', Q(0.16, -0.2, -0.16), 'body'); lp = Q(0.02, -0.24, -0.17)
    m.torus(lp + V((0, 0, 0.075)), 0.042, 0.012, CH, 'chain2', rot=(90, 0, 0), mat='srfw_iron', n=10, m=5); m.bx(lp, (0.13, 0.055, 0.12), GOLD, 'chain2', mat='srfw_brass', bevel=0.018)
    m.fin([lp + V((0.014 * math.cos(a), -0.03, 0.012 + 0.014 * math.sin(a))) for a in [math.tau * i / 6 for i in range(6)]], 0.008, BLACK, 'chain2', mat='srfw_iron'); m.bx(lp + V((0, -0.03, -0.018)), (0.01, 0.008, 0.035), BLACK, 'chain2', mat='srfw_iron', bevel=0.002)
    # ---- gloves
    f = Fr(r.hc[-1], (18, 0, -22)); fist(m, r.hc[-1], f.d(0, 0, 1), f.d(0, -1, 0), 0.082, GLV, 'foreR', group='glove', mat=M_)
    fist(m, r.hc[1], (0.9, -0.3, 0.25), (0.2, -1, 0.3), 0.08, GLV, 'foreL', group='glove', mat=M_, thumb=-1); m.group('glove', voxel=0.013, tris=520)
    # ---- the stamp
    m.lathe([(0, -0.17), (0.04, -0.165), (0.05, -0.135), (0.032, -0.1), (0.028, 0.06), (0.034, 0.22), (0.05, 0.3), (0.05, 0.33), (0.036, 0.35), (0, 0.35)], WD, 'foreR', base=f.p(0, 0, 0), axis=f.d(0, 0, 1), n=10, mat='srfw_timber')
    SR = f.R; sq = lambda x, y, z: f.p(x, y, z)
    m.bx(sq(0, -0.02, 0.44), (0.2, 0.36, 0.2), light(WD, 0.06), 'foreR', rot=SR, mat='srfw_timber', bevel=0.03, ends=0.8); m.bx(sq(0, -0.21, 0.44), (0.235, 0.045, 0.235), C('#2d2430'), 'foreR', rot=SR, mat=M_, bevel=0.012)
    m.bx(sq(0, -0.243, 0.44), (0.215, 0.028, 0.215), RED_, 'foreR', rot=SR, mat=M_, bevel=0.006)
    for z in (0.39, 0.44, 0.49):
        m.bx(sq(0, -0.262, z), (0.15 if z != 0.44 else 0.17, 0.016, 0.026), light(RED_, 0.25), 'foreR', rot=SR, mat=M_, bevel=0.004)
    m.bx(sq(0.0, -0.02, 0.546), (0.13, 0.26, 0.016), PAPER, 'foreR', rot=SR, mat='srfw_paper', bevel=0.004); m.bx(sq(0.0, -0.02, 0.556), (0.05, 0.19, 0.01), RED_, 'foreR', rot=SR, mat='srfw_paper', bevel=0.002)
    # ---- clipboard
    Fc = frame_zy((0.1, -0.62, 0.78), (0.12, 0.5, 1)); c = r.hc[1] + V((0.07, -0.05, 0.09)); cq = lambda x, y, z: c + Fc @ V((x, y, z)); RC = Fc.to_4x4()
    m.bone('board', r.hc[1], 'foreL'); m.bone('page', cq(0, 0.17, 0.02), 'board')
    m.bx(cq(0, 0, 0), (0.33, 0.44, 0.022), WD, 'board', rot=RC, mat='srfw_timber', bevel=0.012); m.bx(cq(0, -0.012, 0.014), (0.28, 0.37, 0.012), dark(PAPER, 0.9), 'board', rot=RC, mat='srfw_paper', bevel=0.003)
    m.sheet(lambda u, v: cq((u - 0.5) * 0.275, 0.17 - 0.36 * v, 0.024 + 0.03 * max(0, v - 0.6) ** 1.5 * 4 * (0.4 + u)), 3, 4, 0.006, PAPER, 'page', mat='srfw_paper', flip=True)
    m.bx(cq(0, 0.115, 0.03), (0.22, 0.05, 0.008), RED_, 'page', rot=RC, mat='srfw_paper', bevel=0.002)
    for i in range(3):
        m.bx(cq(-0.02 + 0.01 * i, 0.055 - 0.045 * i, 0.03), (0.2 - 0.03 * i, 0.014, 0.008), C('#4d4a58'), 'page', rot=RC, mat='srfw_paper', bevel=0.002)
    m.bx(cq(0, 0.2, 0.03), (0.13, 0.055, 0.035), CH, 'board', rot=RC, mat='srfw_iron', bevel=0.012); m.cyl(cq(0.19, 0.1, 0.02), cq(0.19, -0.08, 0.02), 0.011, C('#e0a82c'), 'board', n=6, mat='srfw_timber')

    m.clip('idle', 2.8, lambda t: legs(m, {'body': T(0, 0, 0.005 * sn(t * 2), 0, 0, 0), 'chest': R(1.5 * sn(t * 2, 0.1), 0, 0), 'head': R(16 * (seg(t, 0.1, 0.2) - seg(t, 0.55, 0.64)), 0, 14 * (seg(t, 0.1, 0.2) - seg(t, 0.55, 0.64))),       # consults the notice, then looks at you
        'foreL': R(-12 * (seg(t, 0.1, 0.2) - seg(t, 0.55, 0.64)), 0, 0), 'page': R(-28 * bump(t, 0.3, 0.38, 0.5), 0, 0), 'hat': R(-3 * seg(t, 0.62, 0.68) + 3 * seg(t, 0.8, 0.95), 0, 0), 'armR': R(2 * sn(t * 2, 0.3), 0, 0), 'coat': R(2.5 * sn(t * 2, 0.3), 0, 1.5 * sn(t)), 'chain2': R(4 * sn(t * 2, 0.2), 6 * sn(t), 0)}), True)
    gait(m, dur=0.66, step=1.1, lift=0.1, stance=0.55, bob=0.022, crouch=0.04, sway=0.015, lean=7, roll=2, yaw=5, arm=12, fore=6, bend=2, armk=(0.2, 1.0), head=1.0, heel=22, toe=36, extra=lambda t: {'coat': R(-13 + 5 * sn(t * 2, 0.2), 0, 4 * sn(t)), 'page': R(-22 + 14 * sn(t * 2, 0.3), 0, 0), 'chain2': R(20 * sn(t * 2), 14 * sn(t), 0), 'hat': R(-2 + 2 * sn(t * 2, 0.3), 0, 0)})
    WIND = {'body': T(0, 0.08, 0.02, -8, 0, 18), 'chest': R(-14, -4, 20), 'head': R(10, 0, -36), 'armR': R(-150, 22, 0), 'foreR': R(-20, 0, 0), 'armL': R(-10, 0, -10), 'coat': R(8, 0, 0), '@L': T(0, -0.05, 0)}
    HIT = {'body': T(0, -0.26, -0.16, 22, 0, -10), 'chest': R(22, 0, -24), 'head': R(-26, 0, 26), 'armR': R(-14, -4, 6), 'foreR': R(22, 0, 0), 'armL': R(24, 10, 0), 'coat': R(-26, 0, 0), 'page': R(-70, 0, 0), 'chain2': R(-40, 0, 0), 'hat': R(6, 0, 0), '@L': T(0, -0.42, 0), '@R': T(0, 0.03, 0, 28)}
    m.clip('attack', 0.62, lambda t: legs(m, seq(t, [(0, {}), (0.28, WIND, 'o'), (0.43, HIT, 'I'), (0.48, {**HIT, 'body': T(0, -0.26, -0.19, 24, 0, -10)}, 'o'), (0.64, {**HIT, 'coat': R(4, 0, 0), 'page': R(-10, 0, 0)}, 'o'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.24, {'body': T(0, 0.1, -0.02, -9, 0, -10), 'chest': R(-10, 0, -8), 'head': R(-12, 0, 8), 'hat': T(0, 0.02, 0.05, -14, 8, 0), 'armR': R(-14, 16, 0), 'armL': R(-24, 0, 0), 'coat': R(14, 0, 0), 'page': R(-50, 0, 0), '@L': T(0, 0.1, 0)}, 'o'), (0.6, {'hat': T(0, 0, 0, 4, 0, 0)}), (1, {})])), False)
    # death: there was never anyone in it. The coat empties, folds down on itself, and the hat follows, unhurried
    z = Pc.z
    D1 = {'body': T(0, 0.02, -(z - 0.17), 8, 0, 0), 'chest': T(0, 0, -0.16, 30, 0, 14), 'head': T(0, -0.04, -0.12, 20, 0, 0, 0.55), 'coat': T(0, 0, -0.05, 6, 0, 0), 'armR': R(-24, 52, 0), 'foreR': R(8, 0, -20), 'armL': R(-30, -54, 0), 'foreL': R(20, 0, 30),
          'legL': R(-84, -26, 0), 'shinL': R(12, 0, 0), 'legR': R(-84, 26, 0), 'shinR': R(12, 0, 0), 'footL': R(20, 0, 0), 'footR': R(20, 0, 0), 'page': R(-10, 0, 0)}

    def dead(t):
        p = seq(t, [(0, {}), (0.12, {'body': T(0, 0, 0.03, -4, 0, 0), 'head': R(-10, 0, 0), 'chest': R(-6, 0, 0)}, 'o'), (0.52, D1, 'I'), (0.62, {**D1, 'chest': T(0, 0, -0.13, 26, 0, 14)}, 'o'), (0.7, D1, 'I'), (1, D1)])
        # hat: solved in the world so it floats free of the coat
        k = seg(t, 0.14, 0.95); h0 = m.bones['hat'][0]; ks = 0.55 if t > 0.5 else 1 - 0.45 * seg(t, 0.12, 0.52)
        want = V((0.16 * math.sin(k * 7.5) * (1 - k), h0.y - 0.16 * k, h0.z + (0.56 - h0.z) * k ** 1.25)); Mh = _wm(m, p, 'head'); rest = h0 - m.bones['head'][0]; l = Mh.inverted() @ want - rest
        e = _eul(Mh.to_3x3().normalized().transposed() @ Euler((rad(-4 * (1 - k) + 6 * k), rad(24 * math.cos(k * 7.5) * (1 - k)), 0)).to_matrix())
        p['hat'] = P(tuple(l), e, 1 / max(0.2, p.get('head', T())[6]))
        return p
    m.clip('death', 1.3, dead, False)


# ------------------------------------------------------------------ mon_ghoul
# Hunched ghoul shopper: grey-green, big underbite full of teeth, long claws, torn shorts and half a shirt, a
# clearance sticker slapped on its back, still dragging its plastic shopping bag.

@model('mon_ghoul', tris=8800, size=1.7)
def mon_ghoul(m):
    b(m)
    SKINC = C('#8fa57a'); SKD = C('#566a50'); CARD = C('#8b4a62'); PANTS = C('#5d5a66'); TOOTH = C('#efe4bd'); NAIL = C('#3c3a30')
    m.keep_col(TOOTH, NAIL); m.alias = {'srfw_fur': 'srfw_cloth', 'srfw_paper': 'srfw_canvas'}
    m.dirt = (C('#4a4236'), 0.4, 0.5); m.cavity = 0.42
    r = skeleton(m, H=1.72, hip=0.41, hunch=38, y0=0.17, sh_w=0.29, hip_w=0.13, stance=1.7, knee=0.13, neck=-0.02, head_r=0.26, head_fwd=0.2, ua=0.34, fa=0.36, hand=0.14,
                 armR=dict(spread=30, swing=34, elbow=40, twist=14), armL=dict(spread=24, swing=16, elbow=30, twist=6), turn=16)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc
    m.bone('jaw', Hc + V((0, -0.03, -0.09)), 'head'); m.bone('belly', Q(0.3, -0.12), 'body')
    g = m.group('skin', voxel=0.014, tris=3000, smooth=4)
    M_ = 'srfw_skin'
    m.ell(Q(0.72, 0.03), (0.255, 0.2, 0.24), SKINC, 'chest', rot=(38, 0, 0), fuse=g, mat=M_)
    m.ell(Q(0.22, -0.15, 0, -0.04), (0.25, 0.225, 0.215), SKINC, 'belly', fuse=g, mat=M_)                              # the belly hangs
    m.ell(Q(0.1, 0.02), (0.23, 0.19, 0.18), SKINC, 'body', fuse=g, mat=M_)
    m.tube([Q(0.9, 0.05), S.lerp(Hc, 0.5) + V((0, 0.04, -0.03)), Hc + V((0, 0.05, -0.04))], [0.14, 0.12, 0.14], SKINC, 'chest', fuse=g, mat=M_, n=10)
    for i in range(4):                                                                                                 # spine knuckles
        m.ell(Q(0.5 + 0.15 * i, 0.19 - 0.012 * i), (0.035, 0.035, 0.045), light(SKINC, 0.12), 'chest', fuse=g, mat=M_, sub=1)
    # head: a boulder of a jaw under a small mean skull
    m.ell(Hc + V((0, 0.03, 0.08)), (0.2, 0.22, 0.175), SKINC, 'head', fuse=g, mat=M_)
    m.ell(Hc + V((0, -0.13, 0.02)), (0.165, 0.12, 0.1), SKINC, 'head', fuse=g, mat=M_)                                    # muzzle
    m.cap(Hc + V((-0.13, -0.13, 0.135)), Hc + V((0.13, -0.13, 0.135)), 0.047, 0.047, SKINC, 'head', fuse=g, mat=M_)        # brow
    m.ell(Hc + V((0, -0.25, 0.065)), (0.055, 0.045, 0.04), SKINC, 'head', fuse=g, mat=M_, sub=1)
    m.ell(Hc + V((0, -0.14, -0.135)), (0.215, 0.18, 0.09), SKINC, 'jaw', fuse=g, mat=M_)
    m.ell(Hc + V((0, -0.265, -0.125)), (0.155, 0.075, 0.075), SKINC, 'jaw', fuse=g, mat=M_)
    for sx in (1, -1):
        nm = r.side(sx)
        m.tube([Hc + V((sx * 0.17, 0.03, 0.08)), Hc + V((sx * 0.29, 0.06, 0.12)), Hc + V((sx * 0.38, 0.11, 0.05 + 0.05 * sx))], [0.06, 0.05, 0.015], SKINC, 'head', fuse=g, mat=M_, n=7)
        m.ell(Hc + V((sx * 0.185, -0.1, -0.03)), (0.05, 0.07, 0.06), SKINC, 'head', fuse=g, mat=M_, sub=1)
        el, wr = r.el[sx], r.wr[sx]; d2 = r.d2[sx]
        m.tube([el - r.d1[sx] * 0.12, el, el.lerp(wr, 0.4), wr], [0.075, 0.075, 0.082, 0.052], SKINC, 'fore' + nm, fuse=g, mat=M_, n=9)
        hc = r.hc[sx]
        m.ell(hc, (0.085, 0.055, 0.095), SKINC, 'fore' + nm, rot=frame_zy(d2, (0, -1, 0)), fuse=g, mat=M_)
        F = Fr(hc + d2 * 0.06, frame_zy(d2, (0, -1, 0)).to_4x4())
        for i, x in enumerate((-0.062, 0.0, 0.062)):
            p0, p1, p2 = F.p(x, 0, 0), F.p(x * 1.5, 0.045, 0.09), F.p(x * 1.6, 0.03 + 0.05, 0.17)
            m.tube([p0, p1, p2], [0.032, 0.03, 0.022], SKINC, 'fore' + nm, fuse=g, mat=M_, n=6, sub=2)
            m.cone(p2 - (p2 - p1) * 0.15, p2 + F.d(x * 0.2, -0.02, 0.085), 0.02, 0.002, NAIL, 'fore' + nm, n=5, mat='srfw_bone')
        p0, p1 = F.p(-sx * 0.07, -0.02, -0.06), F.p(-sx * 0.12, -0.09, 0.03)
        m.tube([p0, p0.lerp(p1, 0.6), p1], [0.034, 0.03, 0.02], SKINC, 'fore' + nm, fuse=g, mat=M_, n=6, sub=2); m.cone(p1, p1 + F.d(0, -0.02, 0.07), 0.018, 0.002, NAIL, 'fore' + nm, n=5, mat='srfw_bone')
        # shins; the right foot is bare, the left keeps its slipper
        kn, an = r.kn[sx], r.an[sx]
        m.tube([kn, kn.lerp(an, 0.5), an], [0.085, 0.075, 0.06], SKINC, 'shin' + nm, fuse=g, mat=M_, n=9)
        D = Matrix.Rotation(rad(sx * r.turn), 3, 'Z'); q = lambda x, y, z, An=an, D=D: V((An.x, An.y, 0)) + D @ V((x, y, z))
        m.ell(q(0, -0.03, 0.06), (0.075, 0.115, 0.062), SKINC, 'foot' + nm, rot=(0, 0, sx * r.turn), fuse=g, mat=M_)
        if sx < 0:
            for i in range(4):
                x = -0.075 + 0.05 * i
                m.tube([q(x * 0.8, -0.1, 0.055), q(x * 1.15, -0.17, 0.05), q(x * 1.25, -0.22, 0.025)], [0.034, 0.032, 0.026], SKINC, 'foot' + nm, fuse=g, mat=M_, n=6, sub=1)
                m.cone(q(x * 1.25, -0.23, 0.03), q(x * 1.3, -0.275, 0.014), 0.016, 0.003, NAIL, 'foot' + nm, n=4, mat='srfw_bone')
    m.sculpt(g, s_ridge(6, 0.008, seed=3)); m.sculpt(g, s_wrinkle(Hc + V((0, -0.12, 0.2)), (0, 0.4, 1), 0.045, 0.009, 0.13, seed=4)); m.sculpt(g, s_wrinkle(Q(0.35, -0.3), r.u, 0.07, 0.011, 0.2, seed=6))
    m.sculpt(g, s_groove([Hc + V((x, -0.33 + 1.6 * x * x, -0.065 - 0.9 * x * x)) for x in (-0.2, -0.1, 0, 0.1, 0.2)], 0.022, 0.028))
    m.paint(Hc + V((0, -0.3, -0.07)), (0.22, 0.1, 0.035), C('#5a2f3c'), 0.9, 0.5, 0.0, group=g)
    m.paint(Q(0.22, -0.34), (0.2, 0.14, 0.17), light(SKINC, 0.25), 0.55, group=g)
    m.paint(Hc + V((0, -0.17, 0.09)), (0.2, 0.09, 0.05), SKD, 0.75, group=g)
    m.paint(Hc + V((0, -0.3, 0.06)), 0.07, C('#a8747a'), 0.5, 0.4, 0.3, group=g)
    for x, y, z in ((0.12, 0.1, 0.22), (-0.14, 0.05, 0.2), (0.02, 0.17, 0.2)):
        m.paint(Hc + V((x, y, z)), 0.06, SKD, 0.7, group=g)
    m.paint(V((0, -0.05, 0)), (0.7, 0.6, 0.12), SKD, 0.6, group=g)
    # eyes: one big and one bigger
    eyeball(m, Hc + V((0.088, -0.165, 0.088)), 0.062, (0.15, -1, 0.35), 'head', glow='#ffd23a', lid=SKD, lid_ang=12, lid_drop=0.22, bag=0.14)
    eyeball(m, Hc + V((-0.085, -0.17, 0.085)), 0.048, (-0.1, -1, 0.35), 'head', glow='#ffd23a', lid=SKD, lid_ang=-22, lid_drop=0.34, bag=0.18)
    for sx, y, z, rr in ((0.088, -0.226, 0.111, 0.02), (-0.085, -0.216, 0.103, 0.014)):
        m.ball(Hc + V((sx, y, z)), rr, BLACK, 'head', mat='gloss', sub=1)
    # teeth stand up out of the jaw like loose change
    for x, h, rr in ((-0.135, 0.1, 0.027), (-0.075, 0.055, 0.022), (-0.02, 0.07, 0.024), (0.045, 0.045, 0.022), (0.095, 0.06, 0.022), (0.145, 0.115, 0.028)):
        p = Hc + V((x, -0.315 + 1.5 * x * x, -0.095)); m.cone(p, p + V((x * 0.12, -0.012, h)), rr, rr * 0.35, TOOTH, 'jaw', n=6, mat='srfw_bone')
    # combed over, still
    for i in range(7):
        a = -0.12 + 0.04 * i
        m.tube([Hc + V((-0.15, 0.03 + a * 0.4, 0.2)), Hc + V((-0.02, 0.0 + a * 0.7, 0.285 - abs(a) * 0.3)), Hc + V((0.13, 0.02 + a * 0.9, 0.24)), Hc + V((0.24, 0.05 + a, 0.12 - 0.02 * (i % 3)))], [0.012, 0.014, 0.012, 0.004], C('#3a3428'), 'head', fuse=None, mat='srfw_fur', n=3, sub=1)
    m.stud('skin', Hc + V((-0.05, -0.12, 0.2)), (-0.25, -0.62, 0.75), lambda p, n: burst(m, p + n * 0.012, n, 0.082, C('#ffcc1c'), C('#c81e1e'), 'head', up=(0.3, 0, 1)))
    # ---- the cardigan: open at the front, unravelled at the hem and the elbows
    g = m.group('knit', voxel=0.016, tris=1500)
    m.ell(Q(0.78, 0.075), (0.315, 0.235, 0.265), CARD, 'chest', rot=(38, 0, 0), fuse=g, mat='srfw_cloth')
    m.ell(Q(0.4, 0.09), (0.285, 0.2, 0.26), CARD, 'body', rot=(28, 0, 0), fuse=g, mat='srfw_cloth')
    for sx in (1, -1):
        sleeve(m, g, r, sx, CARD, rr=(0.12, 0.112, 0.1), fore=0.12, cut=0.0, wr=0.012)
        m.torus(r.el[sx] + r.d2[sx] * 0.035, 0.085, 0.024, light(CARD, 0.12), 'fore' + r.side(sx), rot=_align(r.d2[sx]), fuse=g, mat='srfw_cloth', n=12, m=6)
    m.torus(Q(0.97, 0.03), 0.155, 0.04, light(CARD, 0.14), 'chest', rot=(-20, 0, 0), fuse=g, mat='srfw_cloth', n=16, m=6)
    m.sculpt(g, s_folds(Q(0.4), 26, 0.007, S.z + 0.1, S.z - 0.1, seed=3, wob=0.3, sharp=1.0)); m.sculpt(g, s_wrinkle(Q(0.45, 0.2), r.u, 0.1, 0.012, 0.3, seed=8))
    skirt(m, Q(0.3, 0.04), (0.285, 0.215), (0.34, 0.29), 0.3, CARD, 'body', n=20, rows=3, k=9, amp=0.022, rag=0.5, a0=-42, a1=222, seed=9, off=(0, 0.02))
    m.patch('knit', r.el[-1] + V((-0.05, 0.1, 0.05)), (-0.7, 0.8, 0.3), 0.13, 0.13, C('#c09a5a'), stitch=C('#f0e4c4'), jag=0.012, seed=4, roll=10)
    g = m.group('trousers', voxel=0.017, tris=760)
    m.ell(Pc + V((0, 0, 0.0)), (0.235, 0.19, 0.15), PANTS, 'body', fuse=g, mat='srfw_cloth')
    for sx, e in ((1, 0.62), (-1, 0.22)):
        trouser(m, g, r, sx, PANTS, rr=(0.135, 0.115, 0.115), end=e)
        p = r.kn[sx].lerp(r.an[sx], e - 0.06)
        skirt(m, p, (0.112, 0.112), (0.125, 0.125), 0.09, PANTS, 'shin' + r.side(sx), n=10, rows=1, k=4, amp=0.01, rag=0.75, seed=20 + sx)
    # slipper
    an = r.an[1]; D = Matrix.Rotation(rad(r.turn), 3, 'Z'); q = lambda x, y, z: V((an.x, an.y, 0)) + D @ V((x, y, z))
    g = m.group('slip', voxel=0.014, tris=300)
    m.tint = 0.0
    m.ell(q(0, -0.09, 0.07), (0.115, 0.17, 0.075), C('#d889a0'), 'footL', rot=(0, 0, r.turn), fuse=g, mat='srfw_fur'); m.ell(q(0, 0.02, 0.05), (0.095, 0.1, 0.045), C('#d889a0'), 'footL', fuse=g, mat='srfw_fur')
    m.scatter('slip', 60, 0.05, 0.016, lambda p, n: V((0, 0.3, 0.5)), region=lambda p, n: 1.0 if n.z > -0.2 else 0, lift=0.6, seed=4, tip=1.4)
    for sx in (1, -1):
        m.ball(q(sx * 0.055, -0.19, 0.12), 0.028, WHITE, 'footL', mat='gloss', sub=1); rivet(m, q(sx * 0.055, -0.213, 0.125), D @ V((0, -1, 0.2)), 0.014, BLACK, 'footL', mat='gloss')
    # ---- bag for life
    hp = r.hc[1] + r.d2[1] * 0.1
    m.bone('bag', hp, 'foreL'); BAG = C('#e6dcc0'); GRN = C('#3f9a50')
    c = hp + V((0.02, -0.02, -0.12))
    tote(m, c, 'bag', w=0.34, d=0.17, h=0.36, col=BAG)
    for y in (-0.075, 0.075):
        m.tube([c + V((-0.09, y, -0.02)), c + V((-0.07, y * 0.6, 0.1)), c + V((0.0, y * 0.25, 0.15)), c + V((0.07, y * 0.6, 0.1)), c + V((0.09, y, -0.02))], 0.012, GRN, 'bag', fuse=None, mat='srfw_canvas', n=4, sub=2)
    ht = [(0.055 * 16 * math.sin(a) ** 3 / 16, 0.055 * (13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a)) / 15) for a in [math.tau * i / 14 for i in range(14)]]
    for y in (-1, 1):
        m.fin([c + V((x * 1.25, y * 0.105, -0.19 + z * 1.25)) for x, z in (ht if y < 0 else ht[::-1])], 0.012, GRN, 'bag', mat='srfw_canvas')
    bone_stick(m, c + V((-0.08, 0.0, -0.15)), c + V((-0.14, -0.02, 0.13)), 0.026, BONE, 'bag'); bone_stick(m, c + V((0.05, 0.03, -0.15)), c + V((0.12, 0.05, 0.09)), 0.022, BONE, 'bag')
    m.tint = None

    # ---- moves
    m.clip('idle', 2.6, lambda t: legs(m, {
        'body': T(0.02 * sn(t), 0, -0.02 + 0.012 * sn(t * 2), 2 * sn(t * 2, 0.1), 3 * sn(t), 0), 'chest': R(3 * sn(t * 2), 0, 4 * sn(t, 0.2)), 'belly': T(0, 0, -0.012 * sn(t * 2, 0.15), 0, 0, 0, 1 + 0.03 * sn(t * 2, 0.1)),
        'head': R(-4 * sn(t * 2, 0.1), 16 * (seg(t, 0.3, 0.36) - seg(t, 0.62, 0.7)), 8 * sn(t, 0.1)), 'jaw': R(5 + 5 * sn(t * 2, 0.2) + 10 * bump(t, 0.34, 0.4, 0.46) + 10 * bump(t, 0.46, 0.52, 0.58), 0, 0),
        'armR': R(4 * sn(t * 2, 0.3), 0, 4 * sn(t)), 'foreR': R(-6 * sn(t * 2, 0.4), 0, 0), 'armL': R(3 * sn(t, 0.3), 0, 0), 'bag': R(6 * sn(t * 2, 0.2), 5 * sn(t, 0.1), 0)}), True)
    gait(m, dur=0.68, step=1.0, lift=0.15, stance=0.53, bob=0.045, crouch=0.06, sway=0.05, lean=8, roll=7, yaw=10, arm=26, fore=16, bend=12, armk=(0.7, 1.2), limp=0.05, head=0.9, extra=lambda t: {
        'jaw': R(12 + 9 * sn(t * 2, 0.3), 0, 0), 'head': R(0, 9 * sn(t, 0.2), 0), 'belly': T(0, 0, 0.022 * sn(t * 2, 0.55), 0, 5 * sn(t, 0.2)), 'bag': R(20 * sn(t, 0.15), 14 * sn(t * 2, 0.3), 0), 'armR': R(-26, 0, 0), 'foreR': R(-14, 0, 0)})
    WIND = {'body': T(0, 0.1, -0.03, -24, 0, 0), 'chest': R(-22, 0, 0), 'head': R(-14, 0, 0), 'jaw': R(34, 0, 0), 'armR': R(-120, 30, 0), 'foreR': R(-26, 0, 0), 'armL': R(-104, -34, 0), 'foreL': R(-20, 0, 0), 'bag': R(70, 0, 0), '@L': T(0, 0, 0), '@R': T(0, -0.06, 0), 'belly': T(0, 0, 0.03)}
    HIT = {'body': T(0, -0.24, -0.14, 16, 0, 0), 'chest': R(16, 0, 0), 'head': R(-26, 0, 0), 'jaw': R(-6, 0, 0), 'armR': R(-16, 0, 26), 'foreR': R(-6, 0, 0), 'armL': R(-26, 0, -26), 'bag': R(-70, 0, 0), '@R': T(0, -0.36, 0), '@L': T(0, 0.02, 0, 26), 'belly': T(0, -0.03, -0.03)}
    m.clip('attack', 0.62, lambda t: legs(m, seq(t, [(0, {}), (0.28, WIND, 'o'), (0.43, HIT, 'I'), (0.52, {**HIT, 'jaw': R(16, 0, 0), 'bag': R(30, 0, 0)}, 's'), (0.6, {**HIT, 'jaw': R(-6, 0, 0), 'bag': R(-10, 0, 0)}, 's'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.25, {'body': T(-0.02, 0.13, -0.05, -18, -6, -14), 'chest': R(-14, 0, -12), 'head': R(-22, -24, 0), 'jaw': R(30, 0, 0), 'armR': R(-30, 30, 0), 'armL': R(-24, -30, 0), 'bag': R(40, 20, 0), 'belly': T(0, 0.02, 0.03), '@L': T(0, 0.14, 0)}, 'o'), (1, {})])), False)
    z = Pc.z

    def dead(t):       # one full pirouette, then the floor, then one last kick
        sp = 360 * (1 - (1 - min(1, t / 0.42)) ** 2)
        up_ = {'body': T(0, 0, 0.03, -14, 10 * math.sin(t * 20), 0), 'chest': R(-10, 0, 0), 'head': R(-24, 20, 0), 'jaw': R(34, 0, 0), 'armR': R(-20, 74, 0), 'armL': R(-20, -74, 0), 'bag': R(0, 60, 0), 'legR': R(-30, 0, 0), 'shinR': R(44, 0, 0)}
        fl = {'body': T(0, -0.24, -(z - 0.26), 64, 0, 0), 'chest': R(-16, 0, 0), 'head': R(16, 0, 34), 'jaw': R(4, 0, 0), 'armR': R(-150, 26, 0), 'armL': R(-140, -34, 0), 'foreR': R(20, 0, 0), 'bag': R(70, 0, 30), 'legL': R(6, -8, 0), 'legR': R(14, 10, 0), 'shinL': R(-2, 0, 0), 'shinR': R(4, 0, 0), 'footL': R(40, 0, 0), 'footR': R(40, 0, 0), 'belly': T(0, 0, 0, 0, 0, 0, 0.9)}
        kick = {**fl, 'legL': R(-6, -8, 0), 'shinL': R(74, 0, 0), 'body': T(0, -0.24, -(z - 0.3), 58, 0, 0)}
        p = seq(t, [(0, {}), (0.1, up_, 'o'), (0.42, up_), (0.6, fl, 'I'), (0.66, {**fl, 'body': T(0, -0.24, -(z - 0.32), 58, 0, 0)}, 'o'), (0.72, fl, 'I'), (0.82, kick, 'o'), (0.92, fl, 'I'), (1, fl)])
        p.setdefault('body', T())[5] += sp if t < 0.42 else 360
        return p
    m.clip('death', 1.3, dead, False)


# ------------------------------------------------------------------ mon_skeleton
# A skeleton that used to work here: tattered store apron and name tag, a shopping basket strapped on as a
# shield, a big bone club with the price tag still on it. Every bone is its own crisp piece, so it can fall apart.

@model('mon_skeleton', tris=8600, size=1.8)
def mon_skeleton(m):
    b(m)
    BN = C('#dccfa6'); BND = C('#8f7a58'); APR = C('#b8362c'); PAPER = C('#f2ecdc'); BASK = C('#d8402e')
    m.keep_col(APR, PAPER, BASK, BND); m.alias = {'srfw_wax': 'srfw_paper'}
    m.dirt = (C('#5c4c36'), 0.36, 0.55); m.cavity = 0.5
    r = skeleton(m, H=1.80, hip=0.45, hunch=14, y0=0.05, sh_w=0.27, hip_w=0.12, stance=1.5, knee=0.08, neck=0.04, head_r=0.235, head_fwd=0.09, ua=0.3, fa=0.29, hand=0.11,
                 armR=dict(spread=26, swing=12, elbow=86, twist=16), armL=dict(spread=24, swing=22, elbow=78, twist=-34), turn=12)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc
    B_ = 'srfw_bone'
    # ---- skull
    m.bone('jaw', Hc + V((0, 0.03, -0.1)), 'head')
    g = m.group('skull', voxel=0.0115, tris=1500, smooth=4, cavity=0.55)
    m.ell(Hc + V((0, 0.03, 0.06)), (0.205, 0.225, 0.185), BN, 'head', fuse=g, mat=B_)
    m.ell(Hc + V((0, -0.13, -0.05)), (0.125, 0.09, 0.085), BN, 'head', fuse=g, mat=B_)
    for sx in (1, -1):
        m.cap(Hc + V((sx * 0.03, -0.175, 0.095)), Hc + V((sx * 0.15, -0.13, 0.125)), 0.036, 0.03, BN, 'head', fuse=g, mat=B_)
        m.cap(Hc + V((sx * 0.07, -0.17, -0.045)), Hc + V((sx * 0.185, -0.04, -0.02)), 0.034, 0.03, BN, 'head', fuse=g, mat=B_)
        m.sculpt(g, s_bulge(Hc + V((sx * 0.085, -0.19, 0.035)), (0.062, 0.075, 0.055), -0.105))
        m.paint(Hc + V((sx * 0.085, -0.15, 0.035)), (0.075, 0.09, 0.066), C('#1c1418'), 1.0, 0.72, 0.0, group=g)
    m.sculpt(g, s_bulge(Hc + V((0, -0.215, -0.03)), (0.024, 0.05, 0.032), -0.05)); m.paint(Hc + V((0, -0.21, -0.03)), (0.03, 0.05, 0.042), C('#241a1a'), 1.0, 0.6, 0.0, group=g)
    m.sculpt(g, s_groove([Hc + V((0.08, -0.12, 0.2)), Hc + V((0.1, -0.03, 0.235)), Hc + V((0.055, 0.03, 0.25)), Hc + V((0.1, 0.1, 0.23))], 0.009, 0.016)); m.sculpt(g, s_lumps(9, 0.006))
    m.paint(Hc + V((0, 0.02, 0.26)), (0.16, 0.16, 0.06), light(BN, 0.35), 0.6, group=g); m.paint(Hc + V((0, 0.1, -0.1)), (0.24, 0.2, 0.1), BND, 0.7, group=g)
    g = m.group('jawb', voxel=0.011, tris=330)
    m.tube([Hc + V((-0.145, 0.0, -0.095)), Hc + V((-0.115, -0.12, -0.165)), Hc + V((0, -0.19, -0.18)), Hc + V((0.115, -0.12, -0.165)), Hc + V((0.145, 0.0, -0.095))], [0.03, 0.036, 0.044, 0.036, 0.03], BN, 'jaw', fuse=g, mat=B_, n=8)
    for i in range(6):
        x = -0.075 + 0.03 * i; y = -0.205 + 3.5 * x * x
        m.bx(Hc + V((x, y - 0.002, -0.108)), (0.026, 0.024, 0.04), light(BN, 0.4), 'head', mat=B_, bevel=0.007)
        if i != 2:
            m.bx(Hc + V((x, y + 0.005, -0.145 + 0.008 * (i % 2))), (0.025, 0.024, 0.036), light(BN, 0.32), 'jaw', mat=B_, bevel=0.007)
    for sx, rr in ((1, 0.033), (-1, 0.026)):
        m.ball(Hc + V((sx * 0.083, -0.122, 0.036)), rr, C('#7fd8ff'), 'head', mat='glow', sub=1)
    # ---- paper hat, soda-jerk fold
    H0 = Hc + V((0.02, 0.0, 0.155)); Rh = Euler((rad(-10), rad(10), rad(8))).to_matrix()
    boat = lambda u, v, k=1.0: H0 + Rh @ V((0.185 * k * math.cos(math.tau * u) * (1 - 0.94 * max(0, v) ** 1.6), 0.262 * k * math.sin(math.tau * u) * (1 + 0.04 * v), 0.105 * v + 0.05 * max(0, v) * abs(math.sin(math.tau * u)) ** 3))
    m.sheet(boat, 16, 3, 0.012, PAPER, 'head', mat='srfw_paper', closed=True, back=0.6, thr=40, vc=lambda u, v: mix(PAPER, C('#b9b2a4'), 0.5 * v * (1 - v) * 3))
    m.sheet(lambda u, v: boat(u, 0.42 * v - 0.06, 1.07), 16, 1, 0.012, C('#c8372c'), 'head', mat='srfw_paper', closed=True, thr=40)
    # ---- spine and ribs
    def vert(p, d, s, bone):
        m.lathe([(0.0, -0.028), (0.045, -0.024), (0.036, 0.0), (0.045, 0.024), (0, 0.028)], BN, bone, base=p, axis=d, n=8, mat=B_, scale=(s, s, s), thr=40)
        m.bx(p + V((0, 0.055 * s, -0.005)), (0.03 * s, 0.07 * s, 0.03 * s), BN, bone, rot=(-20, 0, 0), mat=B_, bevel=0.01)
    for i in range(8):
        k = 0.02 + i * 0.125; vert(Q(k, 0.045 + 0.02 * math.sin(k * 5)), r.u, 1.25 - 0.06 * i, 'body' if k < 0.42 else 'chest')
    vert(S.lerp(Hc, 0.35) + V((0, 0.04, 0)), (0, -0.4, 1), 0.9, 'chest')
    for i, (k, w, dp, dr) in enumerate(((0.92, 0.17, 0.16, 0.03), (0.76, 0.215, 0.19, 0.06), (0.6, 0.225, 0.19, 0.085), (0.45, 0.2, 0.165, 0.1))):
        o = Q(k, 0.05)
        for sx in (1, -1):
            pts = [o + V((sx * 0.03, 0.03, 0.0)), o + V((sx * w * 0.8, 0.045, 0.01)), o + V((sx * w, -dp * 0.45, -dr * 0.6)), o + V((sx * w * 0.72, -dp * 1.0, -dr)), o + V((sx * (0.03 if i < 3 else 0.1), -dp * 1.2, -dr * 0.8))]
            m.tube(pts, [0.02, 0.026, 0.028, 0.025, 0.018], BN, 'chest', fuse=None, mat=B_, n=5, sub=1)
    m.tube([Q(0.95, -0.14), Q(0.72, -0.2), Q(0.5, -0.19)], [0.034, 0.03, 0.022], BN, 'chest', fuse=None, mat=B_, n=6, sub=2)
    g = m.group('bones', voxel=0.013, tris=1250)
    for sx in (1, -1):
        nm = r.side(sx)
        m.tube([Pc + V((sx * 0.03, 0.05, 0.02)), Pc + V((sx * 0.13, 0.06, 0.07)), Pc + V((sx * 0.17, -0.02, 0.03)), Pc + V((sx * 0.1, -0.09, -0.05)), Pc + V((0, -0.1, -0.06))], [0.04, 0.045, 0.045, 0.04, 0.035], BN, 'body', fuse=g, mat=B_, n=8)
        m.tube([S + V((0, -0.05, 0.0)), S + V((sx * 0.14, -0.07, 0.02)), r.sh[sx]], [0.025, 0.026, 0.032], BN, 'chest', fuse=g, mat=B_, n=7)
        m.ell(Q(0.8, 0.13, sx * 0.15), (0.085, 0.025, 0.11), BN, 'chest', rot=(20, 0, sx * 14), fuse=g, mat=B_)
        for a, b_, bn, ra, rk in ((r.sh[sx], r.el[sx], 'arm' + nm, 0.034, 0.055), (r.el[sx], r.wr[sx], 'fore' + nm, 0.03, 0.046), (r.hj[sx], r.kn[sx], 'leg' + nm, 0.042, 0.066), (r.kn[sx], r.an[sx], 'shin' + nm, 0.036, 0.055)):
            m.tube([a, a.lerp(b_, 0.18), a.lerp(b_, 0.5), a.lerp(b_, 0.82), b_], [rk, ra * 1.15, ra * 0.92, ra * 1.1, rk], BN, bn, fuse=g, mat=B_, n=8)
        m.ell(r.kn[sx] + V((0, -0.045, 0.0)), (0.045, 0.03, 0.05), BN, 'shin' + nm, fuse=g, mat=B_, sub=1)
        an = r.an[sx]; D = Matrix.Rotation(rad(sx * r.turn), 3, 'Z'); q = lambda x, y, z, An=an, D=D: V((An.x, An.y, 0)) + D @ V((x, y, z))
        m.ell(q(0, 0.03, 0.05), (0.05, 0.06, 0.05), BN, 'foot' + nm, fuse=g, mat=B_, sub=1)
        for i in range(4):
            x = -0.055 + 0.037 * i
            m.tube([q(x * 0.5, 0.0, 0.07), q(x, -0.09, 0.055), q(x * 1.25, -0.18 + 0.4 * abs(x), 0.024)], [0.028, 0.021, 0.024], BN, 'foot' + nm, fuse=g, mat=B_, n=6, sub=2)
        fist(m, r.hc[sx], (0.1 * sx, -0.25, 1) if sx < 0 else (1, 0.2, 0.1), (0, -1, 0.1), 0.082, BN, 'fore' + nm, group=g, mat=B_, thumb=-sx)
    # ---- apron
    m.bone('apron', Q(0.12, -0.2), 'body')
    def ap(u, v):                                                       # bib over the ribs, skirt to the knees
        x = (u - 0.5) * 2; k = 1 - v
        if v < 0.42:
            w = 0.115 + 0.115 * (v / 0.42) ** 3; p = Q(0.86 - 0.7 * v / 0.42, -0.275 + 0.09 * abs(x) ** 2.0)
            return p + V((x * w, 0, 0))
        q_ = (v - 0.42) / 0.58; w = 0.23 + 0.05 * q_; fo = 0.045 * math.sin(x * 8 + 1) * q_
        return Q(0.16, -0.275 + 0.09 * abs(x) ** 2.0) + V((x * w, -0.035 * q_ + fo, -0.33 * q_ + 0.03 * q_ * math.sin(x * 5 + 2) + 0.05 * abs(x) ** 3 * q_))
    m.sheet(ap, 10, 8, 0.016, APR, mat='srfw_cloth', back=0.55, thr=60, wfn=lambda u, v: {'chest': 1.0} if v < 0.2 else {'chest': 0.5, 'body': 0.5} if v < 0.35 else {'body': 1.0} if v < 0.5 else {'apron': 1.0},
            vc=lambda u, v: mix(mix(APR, dark(APR, 0.45), max(0, v - 0.35) ** 1.3), C('#e0a23a'), 0.65 if abs(v - 0.93) < 0.05 else 0) if not (0.55 < v < 0.75 and 0.55 < u < 0.8) else C('#6d1c1e'))
    for sx in (1, -1):
        m.tube([Q(0.86, -0.27, sx * 0.105), Q(1.02, -0.12, sx * 0.115), Q(1.02, 0.06, sx * 0.09)], 0.016, dark(APR, 0.75), 'chest', fuse=None, mat='srfw_cloth', n=4, sub=2)
        m.tube([Q(0.17, -0.2, sx * 0.24), Q(0.2, 0.0, sx * 0.24), Q(0.18, 0.12, sx * 0.07)], 0.016, dark(APR, 0.75), 'body', fuse=None, mat='srfw_cloth', n=4, sub=2)
        m.tube([Q(0.18, 0.13, 0), Q(0.24, 0.17, sx * 0.09), Q(0.14, 0.18, sx * 0.13)], [0.014, 0.024, 0.02], APR, 'body', fuse=None, mat='srfw_cloth', n=4, sub=2)
    p = Q(0.68, -0.285, 0.07); m.bx(p, (0.13, 0.014, 0.075), PAPER, 'chest', rot=(14, 6, 4), mat='srfw_paper', bevel=0.005); m.bx(p + V((0, -0.008, 0.022)), (0.13, 0.012, 0.028), C('#2c6cc0'), 'chest', rot=(14, 6, 4), mat='srfw_paper', bevel=0.003)
    m.bx(p + V((-0.01, -0.012, -0.014)), (0.08, 0.008, 0.012), C('#33303a'), 'chest', rot=(14, 12, 4), mat='srfw_paper', bevel=0.002)
    # ---- club
    f = Fr(r.hc[-1], (24, 0, -28))
    a, e = f.p(0, 0, -0.14), f.p(0, 0, 0.56)
    m.tube([a, f.p(0, 0.01, 0.1), f.p(0, 0.02, 0.36), e], [0.034, 0.034, 0.046, 0.06], light(BN, 0.06), 'foreR', fuse=None, mat=B_, n=8, sub=2)
    for p_, rr in ((e + f.d(0.055, 0, 0.02), 0.082), (e + f.d(-0.05, 0, 0.035), 0.09), (a + f.d(0.03, 0, 0), 0.048), (a + f.d(-0.03, 0, 0), 0.044)):
        m.ball(p_, rr, light(BN, 0.12), 'foreR', mat=B_, sub=2 if rr > 0.08 else 1)
    m.torus(f.p(0, 0.012, 0.24), 0.052, 0.012, C('#c43b34'), 'foreR', rot=f.R.to_4x4(), mat='srfw_cloth', n=9, m=4)
    m.bone('tag', f.p(0, 0.05, 0.24), 'foreR'); tagcard(m, f.p(0, 0.055, 0.24), 'tag', (0, 0.5, -1), side=(1, 0.1, 0), s=1.35)
    # ---- the basket, worn on the forearm, mouth in, bottom out
    c = r.el[1].lerp(r.wr[1], 0.62); out = V((0.42, -0.9, 0.1)).normalized(); F = frame_zy(out, (0, 0, 1))
    m.bone('bask', c, 'foreL')
    W, Hh, dp = 0.27, 0.21, 0.19
    q = lambda x, y, z: c + F @ V((x, y, z))
    def rail(z, k, rr, col):
        pts = [q(x * W * k, y * Hh * k, z) for x, y in ((-1, -0.8), (-0.8, -1), (0.8, -1), (1, -0.8), (1, 0.8), (0.8, 1), (-0.8, 1), (-1, 0.8), (-1, -0.8))]
        for a_, b2 in zip(pts, pts[1:]):
            m.cone(a_, b2, rr, rr, col, 'bask', n=5, mat='srfw_wax')
    rail(-0.02, 1.06, 0.021, light(BASK, 0.1)); rail(0.09, 0.96, 0.013, BASK); rail(dp, 0.84, 0.018, BASK)
    for i in range(-3, 4):
        x = i / 3.4
        for y in (-1, 1):
            m.cone(q(x * W * 1.03, y * Hh * 1.03, -0.02), q(x * W * 0.84, y * Hh * 0.84, dp), 0.012, 0.012, BASK, 'bask', n=4, mat='srfw_wax')
        m.cone(q(x * W * 0.84, -Hh * 0.84, dp), q(x * W * 0.84, Hh * 0.84, dp), 0.012, 0.012, BASK, 'bask', n=4, mat='srfw_wax')
    for i in range(-2, 3):
        y = i / 2.5
        for x in (-1, 1):
            m.cone(q(x * W * 1.03, y * Hh * 1.03, -0.02), q(x * W * 0.84, y * Hh * 0.84, dp), 0.012, 0.012, BASK, 'bask', n=4, mat='srfw_wax')
        m.cone(q(-W * 0.84, y * Hh * 0.84, dp), q(W * 0.84, y * Hh * 0.84, dp), 0.012, 0.012, BASK, 'bask', n=4, mat='srfw_wax')
    m.bx(q(0, 0.02, dp + 0.012), (0.2, 0.12, 0.016), PAPER, 'bask', rot=F.to_4x4(), mat='srfw_paper', bevel=0.005); m.bx(q(0, 0.02, dp + 0.022), (0.15, 0.04, 0.01), C('#2c6cc0'), 'bask', rot=F.to_4x4(), mat='srfw_paper', bevel=0.003)

    m.clip('idle', 2.4, lambda t: legs(m, {
        'body': T(0.015 * sn(t), 0, -0.01 + 0.008 * sn(t * 2), 0, 2 * sn(t), 0), 'chest': R(2 * sn(t * 2, 0.1), 0, 6 * sn(t, 0.1)), 'head': R(3 * sn(t * 2, 0.2), 10 * sn(t, 0.2), 12 * sn(t, 0.05)),
        'jaw': R(4 + 12 * max(0, math.sin(math.tau * t * 7)) * bump(t, 0.5, 0.62, 0.74), 0, 0), 'armR': R(3 * sn(t * 2, 0.2), 0, 0), 'foreR': R(-5 * sn(t * 2, 0.3), 0, 0), 'armL': R(3 * sn(t * 2, 0.35), 0, 0),
        'apron': R(3 * sn(t * 2, 0.4), 0, 2 * sn(t)), 'tag': R(9 * sn(t * 2), 7 * sn(t, 0.3), 0)}), True)
    gait(m, dur=0.58, step=0.88, lift=0.2, stance=0.5, bob=0.05, crouch=0.045, sway=0.02, lean=8, roll=5, yaw=10, arm=30, fore=14, bend=2, armk=(0.45, 1.1), extra=lambda t: {
        'jaw': R(9 + 9 * sn(t * 2, 0.4), 0, 0), 'head': R(5 * sn(t * 2, 0.4), 7 * sn(t, 0.3), 0), 'apron': R(-14 + 10 * sn(t * 2, 0.2), 0, 6 * sn(t, 0.2)), 'tag': R(26 * sn(t * 2), 0, 0)})
    WIND = {'body': T(0, 0.08, -0.03, -8, 0, 26), 'chest': R(-10, -8, 30), 'head': R(2, 0, -48), 'jaw': R(24, 0, 0), 'armR': R(-128, 30, 0), 'foreR': R(-30, 0, 0), 'armL': R(-20, 0, -14), 'tag': R(40, 0, 0), '@L': T(0, -0.06, 0), 'apron': R(10, 0, 0)}
    HIT = {'body': T(0, -0.22, -0.12, 16, 0, -22), 'chest': R(20, 6, -38), 'head': R(-18, 0, 42), 'jaw': R(2, 0, 0), 'armR': R(10, -6, 18), 'foreR': R(20, 0, 0), 'armL': R(30, 10, 14), 'tag': R(-60, 0, 0), '@L': T(0, -0.34, 0), '@R': T(0, 0.02, 0, 30), 'apron': R(-34, 0, 0)}
    m.clip('attack', 0.62, lambda t: legs(m, seq(t, [(0, {}), (0.27, WIND, 'o'), (0.42, HIT, 'I'), (0.58, {**HIT, 'jaw': R(18, 0, 0), 'apron': R(4, 0, 0), 'tag': R(20, 0, 0)}, 'o'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.22, {'body': T(0, 0.12, -0.04, -14, 0, 12), 'chest': R(-14, 0, 12), 'head': T(0, 0.05, 0.05, -34, 12, 20), 'jaw': R(38, 0, 0), 'armR': R(-30, 24, 0), 'armL': R(-24, -20, 0), 'apron': R(-20, 0, 0), '@R': T(0, 0.12, 0)}, 'o'), (0.6, {'head': T(0, 0, 0, 10, 0, -6), 'jaw': R(4, 0, 0)}), (1, {})])), False)
    # death: every joint lets go; bones land in a heap, the skull comes down last, on top, still in its hat
    fl = {'body': (V((0.0, 0.02, 0.1)), (74, 0, 24), 0.12, 0.42), 'chest': (V((0.03, -0.08, 0.2)), (78, 10, -18), 0.1, 0.4), 'legL': (V((0.3, 0.05, 0.07)), (82, 0, 60), 0.0, 0.3), 'shinL': (V((0.26, -0.2, 0.07)), (86, 0, -50), 0.02, 0.34),
          'legR': (V((-0.28, 0.12, 0.07)), (88, 0, -70), 0.0, 0.32), 'shinR': (V((-0.2, -0.26, 0.07)), (84, 0, 24), 0.03, 0.36), 'armR': (V((-0.36, -0.12, 0.07)), (30, 80, 0), 0.05, 0.45), 'armL': (V((0.36, -0.24, 0.12)), (40, -70, 0), 0.08, 0.5)}
    fall_apart(m, {**{k: (tuple(v[0]), v[1], v[2]) for k, v in fl.items()}, 'head': ((0.02, -0.12, 0.4), (4, 14, -20), 0.28)}, dur=1.25)


# ------------------------------------------------------------------ mon_scarecrow
# Sackcloth scarecrow hopping on its one pole: stitched grin, ember eyes, straw hands on a crossbar, floppy hat,
# two crows that will not leave.

def crow(m, f, bone, s=1.0):
    K = C('#32323f')
    m.ball(f.p(0, 0.02 * s, 0.1 * s), (0.075 * s, 0.125 * s, 0.08 * s), K, bone, sub=1, rot=f.r((-22, 0, 0)))
    m.ball(f.p(0, -0.09 * s, 0.185 * s), 0.06 * s, K, bone, sub=1)
    m.cone(f.p(0, -0.13 * s, 0.185 * s), f.p(0, -0.25 * s, 0.16 * s), 0.028 * s, 0, C('#eaa21e'), bone, n=4)
    m.fin([f.p(-0.045 * s, 0.1 * s, 0.085 * s), f.p(0.045 * s, 0.1 * s, 0.085 * s), f.p(0.06 * s, 0.3 * s, 0.04 * s), f.p(-0.06 * s, 0.3 * s, 0.04 * s)], 0.018 * s, K, bone)
    for sx in (1, -1):
        m.ball(f.p(sx * 0.04 * s, -0.125 * s, 0.2 * s), 0.016 * s, C('#ffa22a'), bone, mat='glow', sub=1)
        m.ball(f.p(sx * 0.065 * s, 0.05 * s, 0.1 * s), (0.03 * s, 0.13 * s, 0.06 * s), light(K, 0.12), bone, sub=1, rot=f.r((-22, 0, sx * -6)))
        m.cone(f.p(sx * 0.03 * s, 0.01 * s, 0.04 * s), f.p(sx * 0.035 * s, 0.0, -0.01 * s), 0.01 * s, 0.01 * s, C('#eaa21e'), bone, n=3)


@model('mon_scarecrow', tris=8800, size=2.1)
def mon_scarecrow(m):
    b(m)
    SACK = C('#d8bd8a'); SHIRT = C('#a8442e'); OVER = C('#47618a'); HATC = C('#c79a45'); POLE = C('#8a6744'); STR = C('#dfb650'); CROW = C('#2b2a38')
    m.keep_col(SACK, HATC, POLE, STR, CROW); m.airborne = {'move'}; m.dirt = (C('#5a452c'), 0.4, 0.5); m.alias = {'srfw_canvas': 'srfw_cloth', 'gloss': 'srfw_cloth', 'srfw_feather': 'srfw_cloth'}
    Zh = 0.86; Pc = V((0, 0.02, Zh)); Sh = V((0, 0.0, 1.42)); Hc = V((0.01, -0.05, 1.72))
    m.bone('body', Pc); m.bone('chest', V((0, 0.02, 1.08)), 'body'); m.bone('head', V((0, -0.01, 1.52)), 'chest'); m.bone('hat', Hc + V((0, 0.03, 0.14)), 'head')
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, Sh + V((sx * 0.16, 0, 0)), 'chest'); m.bone('fore' + nm, Sh + V((sx * 0.52, 0, 0)), 'arm' + nm); m.bone('leg' + nm, V((sx * 0.13, 0.0, 0.8)), 'body'); m.bone('shin' + nm, V((sx * 0.17, -0.02, 0.5)), 'leg' + nm)
    # the pole and the crossbar: one is a fence post, the other a broom
    m.tube([V((0, 0.05, 0.0)), V((0.006, 0.05, 0.5)), V((-0.006, 0.05, 1.0))], [0.045, 0.052, 0.05], POLE, 'body', fuse=None, mat='srfw_timber', n=8, sub=2)
    m.cone(V((0, 0.05, 0.1)), V((0, 0.05, 0.0)), 0.06, 0.03, dark(POLE, 0.5), 'body', n=8, mat='srfw_timber')
    for z in (0.16, 0.2):
        m.torus(V((0, 0.05, z)), 0.055, 0.012, C('#cdb98a'), 'body', rot=(6, 0, 0), mat='srfw_cloth', n=9, m=4)
    M_ = 'srfw_cloth'
    g = m.group('shirt', voxel=0.018, tris=1900)
    m.ell(V((0, 0.0, 1.24)), (0.26, 0.19, 0.25), SHIRT, 'chest', fuse=g, mat=M_); m.ell(V((0, -0.02, 1.02)), (0.25, 0.2, 0.2), SHIRT, 'body', fuse=g, mat=M_); m.ell(V((0, 0.0, 1.4)), (0.21, 0.14, 0.1), SHIRT, 'chest', fuse=g, mat=M_)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        a, e, w = Sh + V((sx * 0.14, 0, 0)), Sh + V((sx * 0.52, 0, -0.03)), Sh + V((sx * 0.8, -0.01, 0.0))
        m.tube([a, a.lerp(e, 0.5) + V((0, 0, -0.03)), e], [0.12, 0.115, 0.105], SHIRT, 'arm' + nm, fuse=g, mat=M_, n=10); m.tube([e, e.lerp(w, 0.5) + V((0, 0, -0.015)), w], [0.105, 0.108, 0.115], SHIRT, 'fore' + nm, fuse=g, mat=M_, n=10)
        m.sculpt(g, s_wrinkle(e, (sx, 0, 0.2), 0.07, 0.014, 0.17, seed=5 + sx)); m.sculpt(g, s_wrinkle(a, (sx, 0, 0.4), 0.085, 0.012, 0.18, seed=8 + sx))
        straw(m, w + V((-sx * 0.05, 0, 0)), (sx, -0.1, -0.1), 15, 0.27, 'fore' + nm, spread=0.55, seed=3 + sx, r=0.013)
        skirt(m, w + V((0, 0, 0)), (0.01, 0.01), (0.01, 0.01), 0.01, SHIRT, 'fore' + nm, n=3, rows=1) if False else None
        m.torus(w - V((sx * 0.055, 0, 0)), 0.108, 0.016, C('#cdb98a'), 'fore' + nm, rot=(0, 90, 0), mat=M_, n=12, m=5)
    m.pattern(g, p_plaid((C('#e8b45a'), C('#6d2430')), size=0.115, w=0.36, axes=((1, 0.0, 0), (0, 0.25, 1))))
    m.sculpt(g, s_lumps(5, 0.014))
    # ---- dungarees: bib, straps, and two empty legs that flap
    g = m.group('over', voxel=0.017, tris=1250)
    m.ell(V((0, 0.0, 0.93)), (0.265, 0.215, 0.19), OVER, 'body', fuse=g, mat=M_)
    m.ell(V((0, -0.15, 1.16)), (0.15, 0.06, 0.17), OVER, 'body', rot=(-6, 0, 0), fuse=g, mat=M_)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.tube([V((sx * 0.12, 0, 0.9)), V((sx * 0.155, -0.01, 0.68)), V((sx * 0.17, -0.02, 0.52))], [0.15, 0.125, 0.115], OVER, 'leg' + nm, fuse=g, mat=M_, n=10); m.tube([V((sx * 0.17, -0.02, 0.54)), V((sx * 0.185, -0.02, 0.4)), V((sx * 0.2, -0.01, 0.29))], [0.115, 0.11, 0.12], OVER, 'shin' + nm, fuse=g, mat=M_, n=10)
        m.sculpt(g, s_wrinkle(V((sx * 0.17, -0.02, 0.55)), (0, 0, 1), 0.075, 0.015, 0.17, seed=21 + sx))
        straw(m, V((sx * 0.2, -0.01, 0.33)), (sx * 0.1, -0.05, -1), 9, 0.2, 'shin' + nm, spread=0.45, seed=13 + sx, bend=0.0)
        m.strap('shirt', [V((sx * 0.13, -0.2, 1.3)), V((sx * 0.15, -0.1, 1.44)), V((sx * 0.14, 0.06, 1.46)), V((sx * 0.06, 0.2, 1.25)), V((sx * 0.02, 0.22, 1.05))], 0.055, light(OVER, 0.08), mat=M_, th=0.018)
        rivet(m, V((sx * 0.115, -0.222, 1.285)), (0, -1, 0.1), 0.026, GOLD, 'body', mat=M_)
    m.sculpt(g, s_folds(Pc, 11, 0.014, 1.02, 0.86, seed=3)); m.paint(V((0, -0.1, 0.62)), (0.35, 0.3, 0.09), light(OVER, 0.3), 0.6, group=g)
    m.patch('over', V((0.17, 0, 0.62)), (0.3, -1, 0), 0.15, 0.15, C('#c9843c'), stitch=C('#f3e8cc'), jag=0.012, seed=2, roll=10); m.patch('shirt', V((-0.16, 0, 1.2)), (-0.6, -1, 0.1), 0.13, 0.13, C('#6f8f58'), stitch=C('#f3e8cc'), jag=0.012, seed=5, roll=-14)
    m.stud('over', V((0.0, 0, 1.12)), (0, -1, 0.1), lambda p, n: m.bx(p + n * 0.006, (0.15, 0.11, 0.02), light(OVER, 0.1), 'body', rot=frame_zy(n, (0, 0, 1)), mat=M_, bevel=0.008))
    straw(m, V((0.05, -0.2, 1.17)), (0.2, -0.6, 1), 7, 0.15, 'body', seed=31, spread=0.5); straw(m, V((0.22, -0.13, 1.02)), (0.8, -0.8, 0.2), 8, 0.17, 'body', seed=33, spread=0.6)
    # ---- the sack for a head: tied neck, printed mill mark, a face somebody drew on
    g = m.group('head', voxel=0.0145, tris=1250)
    m.ell(Hc, (0.215, 0.205, 0.22), SACK, 'head', fuse=g, mat='srfw_canvas'); m.ell(Hc + V((0, -0.02, -0.1)), (0.2, 0.19, 0.15), SACK, 'head', fuse=g, mat='srfw_canvas')
    m.lathe([(0, 0), (0.19, 0.0), (0.2, 0.02), (0.1, 0.1), (0.1, 0.13), (0.17, 0.22), (0, 0.24)], SACK, 'head', base=V((0, -0.02, 1.395)), n=16, fuse=g, mat='srfw_canvas', thr=180)
    m.sculpt(g, s_folds(V((0, -0.02, 0)), 13, 0.02, 1.62, 1.5, seed=9)); m.sculpt(g, s_lumps(5, 0.014)); m.sculpt(g, s_ridge(6, 0.006, seed=4))
    m.belt('head', V((0, -0.02, 1.51)), (0, 0, 1), 0.035, C('#7a4a2a'), mat=M_, th=0.02, n=12, R=0.5, bone='head')
    m.stitches('head', [Hc + V((-0.15, -0.3, -0.07)), Hc + V((-0.08, -0.3, -0.115)), Hc + V((0.0, -0.3, -0.125)), Hc + V((0.08, -0.3, -0.105)), Hc + V((0.16, -0.28, -0.05))], C('#3a2620'), L=0.062, r=0.009, step=0.045, mat=M_)
    m.strap('head', [Hc + V((-0.15, -0.3, -0.07)), Hc + V((-0.08, -0.3, -0.115)), Hc + V((0.0, -0.3, -0.125)), Hc + V((0.08, -0.3, -0.105)), Hc + V((0.16, -0.28, -0.05))], 0.016, C('#3a2620'), mat=M_, th=0.006)
    for sx, rr in ((1, 0.06), (-1, 0.05)):
        def eye(p, n, rr=rr, sx=sx):
            F = frame_zy(n, (0.2 * sx, 0, 1)); m.lathe([(0, 0.004), (rr, 0.0), (rr * 1.05, 0.012), (rr * 0.85, 0.022), (rr * 0.7, 0.014), (0, 0.014)], C('#2a2028'), 'head', base=p, axis=n, n=10, mat=M_)
            m.ball(p + n * 0.016, rr * 0.42, C('#ffb02e'), 'head', mat='glow', sub=1)
        m.stud('head', Hc + V((sx * 0.088, 0, 0.035)), (sx * 0.25, -1, 0.15), eye)
        m.strap('head', [Hc + V((sx * 0.02, -0.3, 0.085)), Hc + V((sx * 0.09, -0.3, 0.115)), Hc + V((sx * 0.165, -0.25, 0.145))], 0.024, C('#3a2620'), mat=M_, th=0.01)
    m.stud('head', Hc + V((0, 0, -0.03)), (0, -1, 0.05), lambda p, n: m.fin([p + frame_zy(n, (0, 0, 1)) @ V((x, y, 0.004)) for x, y in ((0, 0.035), (0.032, -0.02), (-0.032, -0.02))], 0.01, C('#3a2620'), 'head', mat=M_))
    m.patch('head', Hc + V((0.15, 0, -0.03)), (1, -0.45, 0), 0.1, 0.11, C('#b98a4e'), mat='srfw_canvas', stitch=C('#3a2620'), jag=0.01, seed=7, roll=12)
    straw(m, V((0, -0.03, 1.45)), (0, -0.4, -0.1), 14, 0.17, 'chest', spread=1.6, seed=8)
    # ---- hat
    HB = Hc + V((0.0, 0.055, 0.12)); Rh = Euler((rad(-30), rad(-10), 0)).to_matrix(); hq = lambda p: HB + Rh @ V(p); rnd = random.Random(4); ed = [rnd.uniform(-1, 1) for _ in range(28)]
    m.sheet(lambda u, v: hq(((0.17 + (0.25 + 0.03 * ed[int(round(u * 28)) % 28]) * v) * math.cos(math.tau * u), (0.17 + (0.25 + 0.03 * ed[int(round(u * 28)) % 28]) * v) * math.sin(math.tau * u), 0.02 + 0.03 * math.sin(math.tau * u * 3 + 1) * v - 0.08 * v * v)), 28, 3, 0.022, HATC, 'hat', mat='srfw_thatch', closed=True, back=0.5, vc=lambda u, v: mix(dark(HATC, 0.75), light(HATC, 0.22), v * (0.7 + 0.3 * math.sin(u * 140))))
    m.lathe([(0.185, 0.0), (0.175, 0.08), (0.15, 0.17), (0.09, 0.24), (0.0, 0.25)], HATC, 'hat', base=hq((0, 0, 0)), axis=Rh @ V((0.15, 0.1, 1)), n=14, mat='srfw_thatch', thr=60)
    m.lathe([(0.17, 0.012), (0.198, 0.014), (0.192, 0.062), (0.17, 0.062)], SHIRT, 'hat', base=hq((0, 0, 0)), axis=Rh @ V((0.15, 0.1, 1)), n=14, mat=M_)
    # ---- two crows
    def crow_(nm, p, yaw, s, parent):
        F = Fr(p, (0, 0, yaw)); m.bone(nm, p, parent); m.bone(nm + 'h', F.p(0, -0.09 * s, 0.13 * s), nm); w = {}
        m.lathe([(0, -0.14), (0.045, -0.1), (0.08, 0.0), (0.066, 0.07), (0, 0.11)], CROW, nm, base=F.p(0, 0, 0.1 * s), axis=F.d(0, -1, 0.75), n=8, mat='srfw_feather', thr=80, scale=(s, s, s))
        m.ball(F.p(0, -0.105 * s, 0.2 * s), 0.058 * s, light(CROW, 0.05), nm + 'h', mat='srfw_feather', sub=1); m.cone(F.p(0, -0.14 * s, 0.2 * s), F.p(0, -0.25 * s, 0.175 * s), 0.027 * s, 0.004, C('#d9a032'), nm + 'h', n=5, mat='srfw_cloth')
        m.fin([F.p(x * s, y * s, z * s) for x, y, z in ((-0.03, 0.09, 0.05), (0.03, 0.09, 0.05), (0.06, 0.25, -0.01), (0, 0.27, -0.012), (-0.06, 0.25, -0.01))], 0.02 * s, dark(CROW, 0.8), nm, mat='srfw_feather')
        for sx in (1, -1):
            wn = nm + ('l' if sx > 0 else 'r'); m.bone(wn, F.p(sx * 0.055 * s, -0.04 * s, 0.14 * s), nm)
            m.fin([F.p(sx * x * s, y * s, z * s) for x, y, z in ((0.065, -0.07, 0.14), (0.085, 0.02, 0.15), (0.06, 0.17, 0.04), (0.075, 0.05, 0.05), (0.085, -0.04, 0.08))], 0.02 * s, light(CROW, 0.1), wn, mat='srfw_feather'); rivet(m, F.p(sx * 0.045 * s, -0.135 * s, 0.215 * s), F.d(sx, -0.6, 0.2), 0.012 * s, C('#ff5038'), nm + 'h', mat='glow', k=5)
    crow_('crowL', Sh + V((0.42, 0.0, 0.085)), -25, 1.0, 'armL'); crow_('crowR', hq((-0.05, 0.02, 0.235)), 40, 0.8, 'hat')

    def hop(t, rot, to=(0, 0, 0)):
        return pivot(m, rot, tip=(0, 0.05, 0), to=to)
    m.clip('idle', 2.6, lambda t: {'body': hop(t, (2 * sn(t), 2.5 * sn(t, 0.25), 0)), 'chest': R(2 * sn(t * 2), 0, 4 * sn(t, 0.1)), 'head': R(3 * sn(t * 2, 0.1), 10 * sn(t, 0.1), 8 * sn(t, 0.3)), 'hat': R(2 * sn(t * 2, 0.4), 0, 0),
        'armL': R(0, 3 * sn(t, 0.2), 0), 'armR': R(0, 3 * sn(t, 0.2), 0), 'foreL': R(0, 4 + 4 * sn(t * 2, 0.2), 0), 'foreR': R(0, -4 - 4 * sn(t * 2, 0.3), 0), 'legL': R(6 * sn(t, 0.1), -3 * sn(t, 0.2), 0), 'legR': R(-6 * sn(t, 0.15), -3 * sn(t, 0.3), 0), 'shinL': R(6 * sn(t, 0.35), 0, 0), 'shinR': R(-6 * sn(t, 0.35), 0, 0),
        'crowLh': R(26 * bump(t, 0.2, 0.24, 0.3) + 26 * bump(t, 0.3, 0.34, 0.4), 0, 50 * (seg(t, 0.55, 0.58) - seg(t, 0.8, 0.83))), 'crowRh': R(0, 0, -60 * (seg(t, 0.4, 0.43) - seg(t, 0.68, 0.71))), 'crowR': R(12 * bump(t, 0.84, 0.88, 0.93), 0, 0)}, True)

    def move(t):          # one big hop: squash, launch, sail, thump
        air = bump(t, 0.22, 0.56, 0.9); up_ = max(0, math.sin(math.pi * seg(t, 0.2, 0.86))) if 0.2 < t < 0.86 else 0; q = t * math.tau
        y = -0.42 * seg(t, 0.2, 0.86) + 0.42 * (t if t < 0.2 else t) * 0
        lean = 16 * math.cos((t - 0.12) * math.tau) * -1
        slide = 0.24 * (0.5 - seg(t, 0.2, 0.86)) + (0.0 if t < 0.2 else 0) ; slide = 0.24 * math.cos(math.pi * seg(t, 0.2, 0.86)) * -1 if t >= 0.2 else -0.24 + 0.48 * 0
        yy = {True: 0.24 * (-1 + 2 * (t + 0.14) / 0.34), False: 0.24 * math.cos(math.pi * (t - 0.2) / 0.66)}[t < 0.2 or t > 0.86] if t < 0.2 else (0.24 * math.cos(math.pi * (t - 0.2) / 0.66) if t <= 0.86 else 0.24 * (-1 + 2 * (t - 0.86) / 0.34))
        sq = -0.05 * bump(t, 0.02, 0.12, 0.2) - 0.06 * bump(t, 0.86, 0.94, 1.02)
        p = {'body': hop(t, (10 + lean, 0, 5 * sn(t, 0.3)), to=(0, yy, 0.27 * up_)), 'chest': T(0, 0, sq * 0.8, -8 * up_ + 10 * bump(t, 0.84, 0.92, 1.05), 0, 0), 'head': R(-10 + 14 * bump(t, 0.84, 0.93, 1.06) - 12 * up_, 6 * sn(t), 0), 'hat': T(0, 0, 0.05 * bump(t, 0.6, 0.82, 0.94), 8 * up_, 0, 0),
             'armL': R(0, 24 * up_ - 16, -6), 'armR': R(0, -24 * up_ + 16, 6), 'foreL': R(0, 30 * bump(t, 0.3, 0.6, 0.9) - 12, 0), 'foreR': R(0, -30 * bump(t, 0.3, 0.6, 0.9) + 12, 0),
             'legL': R(-34 * math.cos(q - 1.2) + 6, -6 * up_, 0), 'legR': R(-34 * math.cos(q - 1.9) + 6, 6 * up_, 0), 'shinL': R(20 + 22 * math.cos(q - 2.4), 0, 0), 'shinR': R(20 + 22 * math.cos(q - 3.0), 0, 0),
             'crowL': T(0, 0, 0.05 * up_), 'crowLl': R(0, -60 * up_ * abs(math.sin(q * 3)), 0), 'crowLr': R(0, 60 * up_ * abs(math.sin(q * 3)), 0), 'crowR': T(0, 0, 0.09 * bump(t, 0.5, 0.75, 0.95)), 'crowRl': R(0, -70 * up_ * abs(math.sin(q * 3)), 0), 'crowRr': R(0, 70 * up_ * abs(math.sin(q * 3)), 0)}
        return p
    m.clip('move', 0.6, move, True)

    def attack(t):       # winds up against the post, then goes round like a turnstile
        a = -70 * seg(t, 0, 0.24) + 430 * (1 - (1 - seg(t, 0.24, 0.74)) ** 2.4) if t > 0.24 else -70 * seg(t, 0, 0.24)
        k = bump(t, 0.22, 0.44, 0.85); w = bump(t, 0.0, 0.2, 0.3)
        return {'body': hop(t, (4 * w + 13 * k, 0, a)), 'chest': R(0, 0, -20 * w + 16 * k), 'head': R(0, 0, 30 * w - 24 * k), 'armL': R(0, -10 * w - 6 * k, 26 * w - 12 * k), 'armR': R(0, 10 * w + 6 * k, 26 * w - 12 * k), 'foreL': R(0, 0, -34 * k), 'foreR': R(0, 0, -34 * k), 'legL': R(0, -50 * k, 0), 'legR': R(0, 50 * k, 0), 'shinL': R(0, -20 * k, 0), 'shinR': R(0, 20 * k, 0),
                'hat': T(0, 0, 0.03 * k, 0, 0, -30 * k), 'crowL': T(0, 0, 0.16 * k), 'crowR': T(0, 0, 0.14 * k), 'crowLl': R(0, -70 * k * abs(math.sin(t * 40)), 0), 'crowLr': R(0, 70 * k * abs(math.sin(t * 40)), 0), 'crowRl': R(0, -70 * k * abs(math.sin(t * 40)), 0), 'crowRr': R(0, 70 * k * abs(math.sin(t * 40)), 0)}
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = math.exp(-4.5 * t) * math.sin(min(1, t) * math.tau * 1.5) * 1.6 * (1 - t)
        return {'body': hop(t, (-20 * k, 6 * k, 0)), 'chest': R(-12 * k, 0, 10 * k), 'head': R(-26 * k, 14 * k, 0), 'hat': T(0, 0, 0.09 * bump(t, 0, 0.3, 0.7)), 'legL': R(-30 * k, 0, 0), 'legR': R(-24 * k, 0, 0), 'foreL': R(0, 30 * k, 0), 'foreR': R(0, -30 * k, 0), 'crowLl': R(0, -70 * bump(t, 0, 0.3, 0.8), 0), 'crowLr': R(0, 70 * bump(t, 0, 0.3, 0.8), 0), 'crowL': T(0, 0, 0.1 * bump(t, 0, 0.3, 0.8))}
    m.clip('hit', 0.36, hit, False)

    def dead(t):        # creaks one way, then the other, then down; the crows leave him to it
        a = 14 * bump(t, 0.0, 0.12, 0.24) - 86 * seg(t, 0.24, 0.6) ** 2.2 + 5 * bump(t, 0.6, 0.67, 0.74); d = seg(t, 0.4, 0.66)
        fl = lambda t0: max(0.001, 1 - seg(t, t0 + 0.42, t0 + 0.6))
        c = lambda t0, x, y: T(x * seg(t, t0, t0 + 0.6), y * seg(t, t0, t0 + 0.6), 1.7 * seg(t, t0, t0 + 0.6) ** 0.8, 0, 0, 0, fl(t0)); fw = abs(math.sin(t * 50))
        p = {'body': hop(t, (a, 0, 10 * d), to=(0, 0, 0.09 * d)), 'chest': R(-4 * d, 0, 6 * d), 'head': R(-10 * d, 30 * d, 0), 'hat': T(0, 0.0, 0.03 * d, 0, 0, 0), 'armL': R(0, 0, 14 * d), 'armR': R(0, 0, 24 * d), 'foreL': R(0, 0, -30 * d), 'foreR': R(0, 0, 30 * d),
             'legL': R(30 * bump(t, 0.3, 0.55, 0.7) - 8 * d, -16 * d, 0), 'legR': R(20 * bump(t, 0.3, 0.6, 0.75) - 8 * d, 20 * d, 0), 'shinL': R(12 * d, 0, 0)}
        for nm, t0, x, y in (('crowL', 0.2, 0.5, 0.3), ('crowR', 0.12, -0.5, -0.2)):
            p[nm] = c(t0, x, y); p[nm + 'l'] = R(0, -95 * fw * min(1, t * 6), 0); p[nm + 'r'] = R(0, 95 * fw * min(1, t * 6), 0)
        return p
    m.clip('death', 1.2, dead, False)


# ------------------------------------------------------------------ mon_yeti
# Big shaggy frost ape: huge arms and ice-crusted fists, small legs, white-blue fur, dark blue face, icicle beard.

@model('mon_yeti', tris=9000, size=2.3)
def mon_yeti(m):
    b(m)
    FUR = C('#aabfce'); FURD = C('#6f8ba3'); FACE = C('#5d7894'); ICE = C('#a6e2f5'); TOOTHC = C('#f0ead2'); NAIL = C('#3b4653'); STICK = C('#dcb67c'); SNOWC = C('#eaf4fa')
    LOL = [(C('#e8427a'), C('#ffd1dd')), (C('#ff9a2a'), C('#ffe08a')), (C('#54b848'), C('#c8f07a')), (C('#7a4ad0'), C('#e86ac0')), (C('#e23a34'), C('#ffd23a')), (C('#2fa8d8'), C('#b8f0ff'))]
    m.keep_col(ICE, TOOTHC, NAIL, STICK, SNOWC, *[c for l in LOL for c in l]); m.alias = {'srfw_snow': 'srfw_fur', 'srfw_timber': 'srfw_bone'}
    r = skeleton(m, H=2.2, hip=0.36, hunch=30, y0=0.2, sh_w=0.47, sh_drop=0.02, hip_w=0.2, stance=1.35, knee=0.1, neck=-0.12, head_r=0.29, head_fwd=0.26, ua=0.42, fa=0.42, hand=0.2,
                 armR=dict(spread=24, swing=22, elbow=28, twist=6), armL=dict(spread=24, swing=16, elbow=34, twist=6), turn=14, ball=0.18, heel=0.1)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc
    M_ = 'srfw_fur'
    m.bone('jaw', Hc + V((0, -0.05, -0.1)), 'head')
    g = m.group('fur', voxel=0.027, tris=2500, smooth=3)
    m.ell(Q(0.78, 0.04), (0.5, 0.36, 0.38), FUR, 'chest', rot=(30, 0, 0), fuse=g, mat=M_); m.ell(Q(0.28, -0.04), (0.4, 0.35, 0.34), FUR, 'body', fuse=g, mat=M_); m.ell(Pc, (0.36, 0.3, 0.26), FUR, 'body', fuse=g, mat=M_)
    m.ell(Q(1.0, 0.1), (0.34, 0.28, 0.24), FUR, 'chest', fuse=g, mat=M_)
    m.ell(Hc + V((0, 0.05, 0.06)), (0.27, 0.27, 0.27), FUR, 'head', fuse=g, mat=M_); m.ell(Hc + V((0, -0.06, -0.12)), (0.25, 0.2, 0.17), FUR, 'jaw', fuse=g, mat=M_)
    for sx in (1, -1):
        nm = r.side(sx); sh, el, wr = r.sh[sx], r.el[sx], r.wr[sx]
        m.ell(sh, (0.24, 0.23, 0.23), FUR, 'arm' + nm, fuse=g, mat=M_); m.tube([sh, sh.lerp(el, 0.5), el], [0.2, 0.18, 0.165], FUR, 'arm' + nm, fuse=g, mat=M_, n=10); m.tube([el, el.lerp(wr, 0.5), wr], [0.17, 0.2, 0.18], FUR, 'fore' + nm, fuse=g, mat=M_, n=10)
        hj, kn, an = r.hj[sx], r.kn[sx], r.an[sx]
        m.tube([hj + V((0, 0, 0.05)), hj.lerp(kn, 0.6), kn], [0.2, 0.19, 0.16], FUR, 'leg' + nm, fuse=g, mat=M_, n=10); m.tube([kn, kn.lerp(an, 0.5), an + V((0, 0, 0.02))], [0.165, 0.17, 0.17], FUR, 'shin' + nm, fuse=g, mat=M_, n=10)
        m.ell(Hc + V((sx * 0.22, 0.02, -0.06)), (0.09, 0.14, 0.16), FUR, 'head', fuse=g, mat=M_)
    m.sculpt(g, s_bark(0.03, across=7, along=2.2, axis=(0, 0, 1), seed=5, plates=0.2)); m.sculpt(g, s_lumps(3, 0.02))
    m.paint(Q(0.35, -0.38), (0.3, 0.2, 0.34), light(FUR, 0.35), 0.6, group=g); m.paint(V((0, 0, 0)), (0.8, 0.8, 0.42), FURD, 0.6, group=g); m.paint(Q(1.0, 0.1, 0, 0.26), (0.7, 0.5, 0.2), light(FUR, 0.3), 0.55, group=g)
    def flow(p, n):
        if p.z > Hc.z - 0.2 and (p - Hc).length < 0.42:
            return V((p.x * 1.8, 0.75, -0.55)) if p.y > Hc.y - 0.1 else V((p.x * 2.5, 0.1, -1))
        return V((p.x * 0.35, 0.18, -1))
    fr = lambda p, n: 0.0 if (n.y < -0.35 and (p - (Hc + V((0, -0.2, 0)))).length < 0.22) or n.z < -0.55 else 1.0
    m.scatter('fur', 330, 0.24, 0.05, flow, region=fr, lift=0.3, bend=0.45, seed=3, spacing=0.095, tip=1.32, root=0.62, soft=0.5, mat=M_, vary=0.3)
    # ---- face: hide, brow, underbite
    g = m.group('face', voxel=0.016, tris=1050, smooth=4); FM = 'srfw_hide'
    m.ell(Hc + V((0, -0.14, 0.03)), (0.19, 0.14, 0.18), FACE, 'head', fuse=g, mat=FM); m.cap(Hc + V((-0.14, -0.225, 0.115)), Hc + V((0.14, -0.225, 0.115)), 0.058, 0.058, FACE, 'head', fuse=g, mat=FM)
    m.ell(Hc + V((0, -0.27, -0.02)), (0.12, 0.08, 0.07), FACE, 'head', fuse=g, mat=FM); m.ell(Hc + V((0, -0.33, 0.02)), (0.06, 0.035, 0.035), FACE, 'head', fuse=g, mat=FM, sub=1)
    m.ell(Hc + V((0, -0.2, -0.14)), (0.18, 0.13, 0.075), FACE, 'jaw', fuse=g, mat=FM)
    for sx in (1, -1):
        nm = r.side(sx); an = r.an[sx]; D = Matrix.Rotation(rad(sx * r.turn), 3, 'Z'); q = lambda x, y, z, An=an, D=D: V((An.x, An.y, 0)) + D @ V((x, y, z))
        m.ell(q(0, -0.08, 0.075), (0.15, 0.2, 0.08), FACE, 'foot' + nm, rot=(0, 0, sx * r.turn), fuse=g, mat=FM)
        for i in range(3):
            x = -0.09 + 0.09 * i; m.ell(q(x, -0.24, 0.055), (0.052, 0.07, 0.05), FACE, 'foot' + nm, fuse=g, mat=FM, sub=1); m.cone(q(x, -0.28, 0.06), q(x * 1.1, -0.36, 0.02), 0.03, 0.004, NAIL, 'foot' + nm, n=5, mat='srfw_bone')
    m.sculpt(g, s_wrinkle(Hc + V((0, -0.26, 0.15)), (0, 0.3, 1), 0.045, 0.008, 0.14)); m.paint(Hc + V((0, -0.34, 0.02)), (0.09, 0.06, 0.05), dark(FACE, 0.45), 0.7, group=g); m.paint(Hc + V((0, -0.3, -0.085)), (0.18, 0.09, 0.04), dark(FACE, 0.3), 0.9, group=g); m.paint(Hc + V((0, -0.28, 0.14)), (0.2, 0.08, 0.05), light(FACE, 0.2), 0.6, group=g)
    for sx in (1, -1):
        eyeball(m, Hc + V((sx * 0.082, -0.255, 0.052)), 0.045, (sx * 0.15, -1, 0.3), 'head', glow='#ffe36a', lid=FACE, lid_ang=sx * 18, lid_drop=0.3, lidmat=FM); rivet(m, Hc + V((sx * 0.084, -0.297, 0.066)), (sx * 0.1, -1, 0.3), 0.017, BLACK, 'head', mat=FM)
        m.cone(Hc + V((sx * 0.11, -0.3, -0.12)), Hc + V((sx * 0.125, -0.335, 0.03)), 0.033, 0.006, TOOTHC, 'jaw', n=6, mat='srfw_bone'); m.cone(Hc + V((sx * 0.045, -0.325, -0.11)), Hc + V((sx * 0.048, -0.335, -0.045)), 0.022, 0.006, TOOTHC, 'jaw', n=5, mat='srfw_bone')
    # ---- fists frozen solid
    IC = 'srfw_ice'
    for sx in (1, -1):
        nm = r.side(sx); d2 = r.d2[sx]; c = r.wr[sx] + d2 * 0.15
        g = m.group('ice' + nm, voxel=0.018, tris=420, smooth=2, cavity=0.7)
        m.ell(c, (0.19, 0.19, 0.2), ICE, 'fore' + nm, fuse=g, mat=IC); m.ell(c + V((0, -0.07, -0.05)), (0.17, 0.14, 0.15), ICE, 'fore' + nm, fuse=g, mat=IC); m.sculpt(g, s_planes(6.5, 0.032, seed=20 + sx)); m.paint(c + V((0, 0, 0.17)), (0.3, 0.3, 0.13), SNOWC, 0.85, group=g); m.paint(c + V((0, 0, -0.2)), (0.3, 0.3, 0.16), C('#4aa0cc'), 0.7, group=g)
        for i in range(5):
            a = rad(-150 + 72 * i + 20 * sx); o = V((math.cos(a) * 0.12, math.sin(a) * 0.12, 0.05)); m.cone(c + o * 0.8, c + o * 2.2 + V((0, 0, 0.1 + 0.03 * (i % 2))), 0.052, 0.004, light(ICE, 0.25), 'fore' + nm, n=5, mat=IC)
    # ---- the lollies
    for i, (k, x, L_, tilt) in enumerate(((1.12, 0.13, 0.34, 18), (1.04, -0.15, 0.36, -20), (0.8, 0.17, 0.42, 22), (0.66, -0.16, 0.42, -20), (0.42, 0.15, 0.36, 20), (0.24, -0.12, 0.32, -16))):
        c1, c2 = LOL[i]
        def lolly(p, n, L_=L_, x=x, c1=c1, c2=c2, i=i, tilt=tilt):
            d = (n * 0.9 + V((x * 1.6, 0.25, 0.55))).normalized(); F = frame_zy(d, (0, 1, 0.3)); w = 0.115
            m.bx(p + d * 0.0, (0.036, 0.026, 0.3), STICK, 'chest', rot=F, mat='srfw_timber', bevel=0.008); prof = [(w * 0.98, 0.0), (w, L_ * 0.55), (w * 0.86, L_ * 0.82), (w * 0.5, L_ * 0.97), (0, L_)]
            pc = m.lathe([(0, 0), (w * 0.9, 0)] + prof[1:], c1, 'chest', base=p + d * 0.1, axis=d, n=10, mat=IC, scale=(1, 1, 1), thr=60, rot=None)
            pc['vc'] = [mix(c2, c1, 1.0 if (v - (p + d * 0.1)).dot(d) > L_ * 0.5 else 0.0) if i % 2 == 0 else mix(c1, c2, 1.0 if (v - (p + d * 0.1)).dot(d) > L_ * 0.5 else 0.0) for v in pc['v']]
            for s_ in (1, -1):
                m.bx(p + d * (0.1 + L_ * 0.45) + F @ V((0, s_ * w * 0.95, 0)), (0.03, 0.02, L_ * 0.5), light(c1, 0.35), 'chest', rot=F, mat=IC, bevel=0.008)
            m.lathe([(0.14, -0.05), (0.13, 0.03), (0.08, 0.075), (0, 0.085)], SNOWC, 'chest', base=p + d * 0.02, axis=n, n=9, mat='srfw_snow', thr=180)
        m.stud('fur', Q(k, 0.1, x), (x * 0.9, 1, 0.75), lolly)

    m.clip('idle', 2.6, lambda t: legs(m, {'body': T(0.02 * sn(t), 0, -0.015 + 0.015 * sn(t * 2), 0, 1.5 * sn(t), 0), 'chest': R(3 * sn(t * 2, 0.08), 0, 3 * sn(t, 0.2)), 'head': R(-3 * sn(t * 2, 0.1), 5 * sn(t, 0.2), 10 * sn(t, 0.1)), 'jaw': R(4 + 4 * sn(t * 2, 0.15), 0, 0),
        'armL': R(3 * sn(t * 2, 0.25), 0, 3 * sn(t)), 'armR': R(3 * sn(t * 2, 0.3), 0, 3 * sn(t))}), True)
    # knuckles swing low; every step lands
    gait(m, dur=0.74, step=1.15, lift=0.17, stance=0.54, bob=0.06, crouch=0.07, sway=0.06, lean=7, roll=6, yaw=11, arm=30, fore=14, bend=8, armk=(1, 1), head=0.9, extra=lambda t: {'jaw': R(8 + 5 * sn(t * 2, 0.3), 0, 0), 'head': R(4 * sn(t * 2, 0.4), 0, 0)})
    WIND = {'body': T(0, 0.12, 0.03, -24, 0, 0), 'chest': R(-26, 0, 0), 'head': R(-4, 0, 0), 'jaw': R(26, 0, 0), 'armL': R(-122, -8, 0), 'foreL': R(-44, 0, 0), 'armR': R(-122, 8, 0), 'foreR': R(-44, 0, 0), '@L': T(0, 0, 0), '@R': T(0, 0, 0)}
    HIT = {'body': T(0, -0.2, -0.2, 24, 0, 0), 'chest': R(20, 0, 0), 'head': R(-36, 0, 0), 'jaw': R(20, 0, 0), 'armL': R(-22, 6, -10), 'foreL': R(8, 0, 0), 'armR': R(-22, -6, 10), 'foreR': R(8, 0, 0), '@L': T(0.03, 0, 0), '@R': T(-0.03, 0, 0)}
    m.clip('attack', 0.62, lambda t: legs(m, seq(t, [(0, {}), (0.3, WIND, 'o'), (0.45, HIT, 'I'), (0.52, {**HIT, 'body': T(0, -0.2, -0.15, 21, 0, 0)}, 'o'), (0.6, HIT, 's'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.25, {'body': T(0, 0.1, -0.03, -10, -4, 12), 'chest': R(-10, 0, 10), 'head': R(-14, 12, 14), 'jaw': R(24, 0, 0), 'armL': R(-16, -14, 0), 'armR': R(-26, 16, 0)}, 'o'), (1, {})])), False)
    # death: sits down, very surprised, thinks about it, and goes over sideways
    z = Pc.z; SIT = {'body': T(0, 0.12, -(z - 0.3), -10, 0, 0), 'chest': R(-4, 0, 0), 'head': R(6, 0, 0), 'legL': R(-74, -20, 0), 'shinL': R(12, 0, 0), 'legR': R(-74, 20, 0), 'shinR': R(12, 0, 0), 'armL': R(-6, -10, 0), 'armR': R(-6, 10, 0), 'jaw': R(4, 0, 0)}
    END = {**SIT, 'body': T(0.3, 0.16, -(z - 0.38), -8, 82, 0), 'chest': R(6, 8, 0), 'head': R(10, 10, 0), 'jaw': R(18, 0, 0), 'armL': R(-50, 10, 0), 'armR': R(-30, -14, 0), 'legL': R(-50, -8, 0), 'legR': R(-60, -10, 0), 'shinR': R(40, 0, 0), 'shinL': R(20, 0, 0)}
    m.clip('death', 1.3, lambda t: seq(t, [(0, {}), (0.1, {'body': T(0, -0.02, 0.03, -10, 0, 0), 'armL': R(-60, -40, 0), 'armR': R(-60, 40, 0), 'jaw': R(30, 0, 0), 'head': R(-16, 0, 0)}, 'o'), (0.36, SIT, 'I'), (0.42, {**SIT, 'body': T(0, 0.12, -(z - 0.36), -12, 0, 0), 'head': R(-8, 0, 0)}, 'o'), (0.48, SIT, 'I'), (0.62, {**SIT, 'body': T(-0.02, 0.12, -(z - 0.3), -10, -9, 0), 'head': R(0, -14, 0)}), (0.84, END, 'I'), (0.9, {**END, 'body': T(0.3, 0.16, -(z - 0.41), -8, 76, 0)}, 'o'), (1, END, 'I')]), False)


# ------------------------------------------------------------------ mon_imp
# Fire imp: pot belly, big head, horns, bat ears, a tail that ends in a flame, glowing cracks, and a giant lit match.

def flame(m, p, d, bone, s=1.0, outer='#ff9a22', inner='#ffe36a'):
    p, d = V(p), V(d).normalized()
    m.ball(p + d * 0.05 * s, 0.075 * s, C(outer), bone, mat='glow', sub=1)
    m.cone(p + d * 0.06 * s, p + d * 0.3 * s, 0.066 * s, 0.0, C(outer), bone, n=6, mat='glow')
    m.cone(p + d * 0.02 * s, p + d * 0.2 * s, 0.04 * s, 0.0, C(inner), bone, n=5, mat='glow')
    m.ball(p + d * 0.05 * s, 0.045 * s, C(inner), bone, mat='glow', sub=1)


@model('mon_imp', tris=8000, size=1.25)
def mon_imp(m):
    b(m)
    SK = C('#b8402c'); SKD = C('#6a1f22'); BEL = C('#e08a4a'); HORN = C('#3a2a2c'); WOODC = C('#dcb47a'); BOX = C('#d8a028'); BOXB = C('#2c5aa8'); TIP = C('#b02a2a'); T_W = C('#f4ead0'); PAPER = C('#f2e8d0')
    m.keep_col(HORN, WOODC, BOX, BOXB, TIP, T_W, PAPER); m.alias = {'srfw_wax': 'srfw_paper', 'srfw_leather': 'srfw_paper'}
    r = skeleton(m, H=1.12, hip=0.36, hunch=16, y0=0.05, sh_w=0.17, hip_w=0.085, stance=1.7, knee=0.09, neck=0.0, head_r=0.225, head_fwd=0.06, ua=0.2, fa=0.2, hand=0.08,
                 armR=dict(spread=44, swing=18, elbow=78, twist=10), armL=dict(spread=40, swing=26, elbow=84, twist=20), ankle=0.07, ball=0.1, heel=0.04, turn=18)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc; M_ = 'srfw_skin'
    m.bone('jaw', Hc + V((0, 0.0, -0.06)), 'head'); m.bone('tail1', Pc + V((0, 0.12, 0.0)), 'body'); m.bone('tail2', Pc + V((0, 0.33, 0.02)), 'tail1'); m.bone('tail3', Pc + V((0.05, 0.47, 0.16)), 'tail2'); m.bone('flame', Pc + V((0.13, 0.455, 0.27)), 'tail3'); m.bone('earL', Hc + V((0.17, 0, 0.03)), 'head'); m.bone('earR', Hc + V((-0.17, 0, 0.03)), 'head')
    g = m.group('skin', voxel=0.0115, tris=3000, smooth=4)
    m.ell(Q(0.3, -0.045), (0.155, 0.15, 0.155), SK, 'body', fuse=g, mat=M_); m.ell(Q(0.78, 0.0), (0.145, 0.115, 0.13), SK, 'chest', fuse=g, mat=M_); m.ell(Pc, (0.13, 0.115, 0.1), SK, 'body', fuse=g, mat=M_)
    m.ell(Hc + V((0, 0.02, 0.05)), (0.215, 0.2, 0.17), SK, 'head', fuse=g, mat=M_); m.ell(Hc + V((0, -0.06, -0.06)), (0.19, 0.155, 0.1), SK, 'head', fuse=g, mat=M_); m.cone(Hc + V((0, -0.15, 0.02)), Hc + V((0, -0.33, -0.015)), 0.055, 0.012, SK, 'head', n=9, fuse=g, mat=M_)
    m.ell(Hc + V((0, -0.075, -0.125)), (0.15, 0.13, 0.05), SK, 'jaw', fuse=g, mat=M_); m.cone(Hc + V((0, -0.15, -0.14)), Hc + V((0, -0.2, -0.235)), 0.05, 0.01, SK, 'jaw', n=8, fuse=g, mat=M_)
    m.cap(S, Hc, 0.06, 0.07, SK, 'chest', fuse=g, mat=M_)
    for sx in (1, -1):
        nm = r.side(sx)
        m.cap(Hc + V((sx * 0.025, -0.165, 0.09)), Hc + V((sx * 0.145, -0.115, 0.145)), 0.032, 0.026, SK, 'head', fuse=g, mat=M_)
        m.tube([Hc + V((sx * 0.17, 0.0, 0.02)), Hc + V((sx * 0.3, 0.03, 0.06)), Hc + V((sx * 0.44, 0.07, 0.14))], [0.062, 0.055, 0.008], SK, 'ear' + nm, fuse=g, mat=M_, n=8); m.sculpt(g, s_groove([Hc + V((sx * 0.21, -0.05, 0.03)), Hc + V((sx * 0.31, -0.03, 0.065)), Hc + V((sx * 0.38, 0.0, 0.1))], 0.025, 0.025)); m.paint(Hc + V((sx * 0.29, -0.03, 0.06)), (0.11, 0.05, 0.05), SKD, 0.7, group=g)
        sh, el, wr = r.sh[sx], r.el[sx], r.wr[sx]
        m.tube([S.lerp(sh, 0.4), sh, sh.lerp(el, 0.5), el], [0.06, 0.055, 0.05, 0.043], SK, 'arm' + nm, fuse=g, mat=M_, n=8); m.tube([el, el.lerp(wr, 0.4), wr], [0.043, 0.048, 0.036], SK, 'fore' + nm, fuse=g, mat=M_, n=8)
        hj, kn, an = r.hj[sx], r.kn[sx], r.an[sx]
        m.tube([hj, hj.lerp(kn, 0.4), kn], [0.085, 0.08, 0.052], SK, 'leg' + nm, fuse=g, mat=M_, n=8); m.tube([kn, kn.lerp(an, 0.4), an], [0.052, 0.054, 0.036], SK, 'shin' + nm, fuse=g, mat=M_, n=8)
        D = Matrix.Rotation(rad(sx * r.turn), 3, 'Z'); q = lambda x, y, z, An=an, D=D: V((An.x, An.y, 0)) + D @ V((x, y, z))
        m.ell(q(0, -0.04, 0.045), (0.052, 0.085, 0.045), SK, 'foot' + nm, rot=(0, 0, sx * r.turn), fuse=g, mat=M_)
        for x in (-0.042, 0, 0.042):
            m.tube([q(x * 0.7, -0.09, 0.04), q(x * 1.3, -0.15, 0.03)], [0.027, 0.02], SK, 'foot' + nm, fuse=g, mat=M_, n=6, sub=1); m.cone(q(x * 1.3, -0.155, 0.032), q(x * 1.45, -0.2, 0.01), 0.015, 0.002, HORN, 'foot' + nm, n=4, mat='srfw_bone')
    m.tube([Pc + V((0, 0.09, 0.0)), Pc + V((0, 0.22, -0.03)), Pc + V((0, 0.33, 0.02)), Pc + V((0.03, 0.42, 0.1)), Pc + V((0.07, 0.47, 0.2)), Pc + V((0.13, 0.46, 0.29))], [0.055, 0.04, 0.032, 0.027, 0.023, 0.018], SK, fuse=g, mat=M_, bones=['tail1', 'tail1', 'tail2', 'tail2', 'tail3', 'tail3'])
    f = Fr(r.hc[-1], (4, 0, -8)); fist(m, r.hc[-1], f.d(0, 0, 1), f.d(0.2, -1, 0), 0.066, SK, 'foreR')
    F = Fr(r.hc[1], frame_zy(r.d2[1], (0, -0.4, 1)).to_4x4()); m.ell(F.p(0, 0, 0), (0.05, 0.03, 0.05), SK, 'foreL', rot=F.R, fuse=g, mat=M_)
    for i, x in enumerate((-0.05, -0.012, 0.03, 0.062)):
        a_, b2 = F.p(x * 0.8, 0, 0.03), F.p(x * 1.5, 0.035, 0.1); m.tube([a_, a_.lerp(b2, 0.6), b2 + F.d(0, 0.03, 0.02)], [0.022, 0.019, 0.013], SK, 'foreL', fuse=g, mat=M_, n=6, sub=1); m.cone(b2 + F.d(0, 0.025, 0.015), b2 + F.d(0, 0.055, 0.065), 0.013, 0.002, HORN, 'foreL', n=4, mat='srfw_bone')
    m.sculpt(g, s_wrinkle(Hc + V((0, -0.13, 0.15)), (0, 0.3, 1), 0.035, 0.007, 0.1)); m.sculpt(g, s_ridge(9, 0.005, seed=6))
    m.paint(Q(0.3, -0.19), (0.115, 0.08, 0.13), BEL, 0.75, group=g); m.paint(V((0, -0.05, 0)), (0.5, 0.45, 0.16), SKD, 0.7, group=g); m.paint(Hc + V((0, 0.05, 0.22)), (0.2, 0.2, 0.09), light(SK, 0.15), 0.6, group=g); m.paint(Pc + V((0.1, 0.46, 0.27)), 0.12, SKD, 0.8, group=g)
    m.fin([Pc + V((0.13, 0.455, 0.27)) + V(p) for p in ((0, 0, 0), (-0.06, 0.01, 0.02), (0.03, 0, 0.14), (0.085, -0.01, -0.02))], 0.03, SKD, 'flame', mat=M_)
    # grin, wall to wall
    m.sheet(lambda u, v: Hc + V((0.155 * math.sin((u - 0.5) * 2.5), -0.215 * math.cos((u - 0.5) * 2.0) - 0.004, -0.095 + 0.055 * abs(u - 0.5) ** 1.5 * 4 - 0.052 * v * math.cos((u - 0.5) * 2.9))), 10, 1, 0.02, C('#2a0f14'), 'head', mat=M_, flip=True)
    for i in range(9):
        u = 0.1 + 0.1 * i; p = Hc + V((0.155 * math.sin((u - 0.5) * 2.5), -0.215 * math.cos((u - 0.5) * 2.0) - 0.016, -0.095 + 0.055 * abs(u - 0.5) ** 1.5 * 4)); s_ = 1.25 if i in (1, 7) else 0.85
        m.cone(p + V((0, 0, 0.004)), p + V((0, -0.004, -0.045 * s_)), 0.0175, 0.004, T_W, 'head', n=4, mat='srfw_bone')
    for sx in (1, -1):
        eyeball(m, Hc + V((sx * 0.082, -0.152, 0.065)), 0.05, (sx * 0.2, -1, 0.3), 'head', glow='#ffd84a', lid=SKD, lid_ang=sx * 24, lid_drop=0.28); m.bx(Hc + V((sx * 0.086, -0.202, 0.08)), (0.012, 0.012, 0.05), BLACK, 'head', rot=(-16, 0, sx * 14), mat=M_, bevel=0.004)
        m.tube([Hc + V((sx * 0.105, -0.05, 0.16)), Hc + V((sx * 0.16, -0.07, 0.25)), Hc + V((sx * 0.14, -0.13, 0.345))], [0.042, 0.032, 0.006], HORN, 'head', fuse=None, mat='srfw_bone', n=7, sub=2); m.lathe([(0.03, 0), (0.05, 0.004), (0.046, 0.028), (0.03, 0.03)], light(HORN, 0.2), 'head', base=Hc + V((sx * 0.11, -0.05, 0.165)), axis=(sx * 0.5, -0.1, 0.85), n=8, mat='srfw_bone')
    # ---- the match
    top = f.p(0, 0, 0.66); m.tube([f.p(0.004, 0, -0.3), f.p(-0.004, 0, 0.1), f.p(0.002, 0, 0.44)], [0.027, 0.028, 0.026], WOODC, 'foreR', fuse=None, mat='srfw_timber', n=6, sub=1)
    m.tube([f.p(0.002, 0, 0.42), f.p(-0.012, 0.0, 0.53), f.p(0.012, 0, 0.62)], [0.027, 0.026, 0.024], C('#33262a'), 'foreR', fuse=None, mat='srfw_timber', n=6, sub=1)
    m.lathe([(0, -0.02), (0.04, 0), (0.052, 0.05), (0.04, 0.1), (0, 0.115)], C('#4a1c1e'), 'foreR', base=f.p(0.012, 0, 0.6), axis=f.d(0.1, 0, 1), n=8, mat='srfw_paper', thr=180)
    m.bone('mflame', f.p(0.012, 0, 0.66), 'foreR'); flame3(m, f.p(0.012, 0, 0.68), f.d(0, 0.05, 1), 'mflame', 1.15)
    # ---- the box on its back: printed sleeve, striker, drawer pushed out, spares
    Bc = Q(0.68, 0.22, 0.0, 0.04); RB = Euler((rad(14), rad(10), 0)).to_matrix(); bq = lambda x, y, z: Bc + RB @ V((x, y, z)); m.bone('box', Q(0.75, 0.12), 'chest'); PM = 'srfw_paper'
    m.bx(bq(0, 0, 0), (0.29, 0.145, 0.36), BOX, 'box', rot=RB, mat=PM, bevel=0.01); m.bx(bq(0, 0.076, 0), (0.24, 0.012, 0.3), BOXB, 'box', rot=RB, mat=PM, bevel=0.004)
    m.fin([bq(0.082 * math.cos(a), 0.088, 0.02 + 0.082 * math.sin(a)) for a in [math.tau * i / 10 for i in range(10)]], 0.012, PAPER, 'box', mat=PM); m.fin([bq(x, 0.098, z) for x, z in ((0, 0.085), (0.045, 0.02), (0.028, -0.035), (-0.028, -0.035), (-0.045, 0.02))], 0.01, TIP, 'box', mat=PM)
    for x in (-1, 1):
        m.bx(bq(x * 0.148, 0, 0), (0.012, 0.105, 0.32), C('#4a3028'), 'box', rot=RB, mat=PM, bevel=0.003)
    m.bx(bq(0, 0.09, -0.11), (0.16, 0.01, 0.025), PAPER, 'box', rot=RB, mat=PM, bevel=0.002)
    m.bx(bq(0, 0, 0.21), (0.26, 0.115, 0.1), dark(PAPER, 0.85), 'box', rot=RB, mat=PM, bevel=0.008); m.bx(bq(0, 0, 0.262), (0.225, 0.085, 0.006), C('#5a4636'), 'box', rot=RB, mat=PM, bevel=0.0)
    for i, (x, y, h_, t_) in enumerate(((-0.08, 0.01, 0.1, -10), (-0.035, -0.015, 0.15, 4), (0.01, 0.02, 0.09, -3), (0.05, -0.01, 0.17, 9), (0.088, 0.015, 0.11, 14))):
        a_, b2 = bq(x, y, 0.22), bq(x + h_ * math.sin(rad(t_)), y, 0.26 + h_); m.cone(a_, b2, 0.014, 0.014, WOODC, 'box', n=4, mat='srfw_timber'); m.ball(b2, 0.026, TIP, 'box', mat=PM, sub=1)
    for sx in (1, -1):
        m.tube([bq(sx * 0.1, -0.07, 0.14), S + V((sx * 0.115, -0.03, 0.04)), Q(0.75, -0.125, sx * 0.1), Q(0.4, -0.1, sx * 0.15), bq(sx * 0.12, -0.07, -0.14)], 0.016, C('#5a3a26'), 'chest', fuse=None, mat='srfw_leather', n=4, sub=2)

    fl = lambda t, k=1.0: {'mflame': R(6 * sn(t * 3, 0.1) * k, 8 * sn(t * 2) * k, 0), 'mflame2': T(0, 0, 0.02 * sn(t * 4) * k, 10 * sn(t * 5, 0.2) * k, 14 * sn(t * 3, 0.3) * k, 0)}
    tl = lambda t, k=1.0: {'earL': R(0, 9 * sn(t * 2, 0.1) * k, 8 * sn(t) * k), 'earR': R(0, -9 * sn(t * 2, 0.2) * k, -8 * sn(t) * k), 'flame': R(0, 16 * sn(t, 0.4) * k, 0), 'tail1': R(0, 0, 14 * sn(t) * k), 'tail2': R(8 * sn(t * 2, 0.1) * k, 0, 18 * sn(t, 0.15) * k), 'tail3': R(12 * sn(t * 2, 0.2) * k, 0, 22 * sn(t, 0.3) * k)}
    m.clip('idle', 2.0, lambda t: legs(m, merge({'body': T(0.012 * sn(t), 0, -0.015 + 0.015 * abs(sn(t * 2)), 0, 4 * sn(t), 0), 'chest': R(3 * sn(t * 2), 0, 6 * sn(t, 0.1)), 'head': R(-3 * sn(t * 2, 0.1), 10 * sn(t, 0.1), 8 * sn(t)), 'jaw': R(3 + 4 * max(0, sn(t * 6)) * bump(t, 0.5, 0.62, 0.78), 0, 0),
        'armR': R(4 * sn(t * 2, 0.2), 0, 0), 'foreL': R(0, 14 * sn(t * 2), 0), 'box': R(3 * sn(t * 2, 0.3), 0, 0)}, fl(t), tl(t))), True)
    gait(m, dur=0.44, step=0.62, lift=0.14, stance=0.44, bob=0.05, crouch=0.035, sway=0.02, lean=16, roll=6, yaw=10, arm=26, fore=16, bend=6, armk=(1.2, 0.4), head=0.9, extra=lambda t: merge({'mflame': R(-26, 0, 0), 'mflame2': R(-24, 0, 0), 'box': R(7 * sn(t * 2, 0.2), 0, 5 * sn(t)), 'jaw': R(5 * sn(t * 2, 0.3) + 4, 0, 0), 'armR': R(-20, 0, 0)}, fl(t), tl(t, 0.8)))
    WIND = {'body': T(0, 0.06, -0.03, -12, 0, 30), 'chest': R(-10, 0, 26), 'head': R(4, 0, -44), 'jaw': R(16, 0, 0), 'armR': R(-70, 50, 0), 'foreR': R(-10, 0, 0), 'armL': R(-40, -20, 0), 'mflame': R(-20, 0, 0)}
    HIT = {'body': T(0, -0.16, -0.07, 18, 0, -26), 'chest': R(14, 0, -36), 'head': R(-20, 0, 46), 'jaw': R(8, 0, 0), 'armR': R(-10, 10, 10), 'foreR': R(62, 0, 0), 'armL': R(20, 20, 0), '@L': T(0, -0.22, 0), '@R': T(0, 0.02, 0, 28), 'mflame': R(-40, 0, 0), 'mflame2': T(0, 0, 0.06, -30, 0, 0, 1.3)}
    m.clip('attack', 0.55, lambda t: legs(m, merge(seq(t, [(0, {}), (0.26, WIND, 'o'), (0.42, HIT, 'I'), (0.58, {**HIT, 'mflame': R(20, 0, 0)}, 'o'), (1, {})]), tl(t, 1.4))), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.25, {'body': T(0, 0.1, 0.0, -20, 0, -14), 'chest': R(-14, 0, -12), 'head': R(-24, 16, 0), 'jaw': R(30, 0, 0), 'armR': R(-30, 40, 0), 'armL': R(-60, -40, 0), 'mflame2': T(0, 0, 0, 0, 0, 0, 0.6), 'box': R(16, 0, 0), 'tail1': R(-30, 0, 0), '@L': T(0, 0.08, 0.04, 20)}, 'o'), (1, {})])), False)
    # death: looks up, blows the match out by falling on it. Over the handle, onto its face, legs up, box empties
    z = Pc.z; END = {'body': T(0, -0.24, -(z - 0.16), 100, 0, 0), 'chest': R(10, 0, 0), 'head': R(-34, 0, 24), 'jaw': R(12, 0, 0), 'armR': R(-60, 60, 0), 'foreR': R(20, 0, -40), 'armL': R(-90, -50, 0), 'legL': R(10, -12, 0), 'legR': R(16, 12, 0), 'shinL': R(6, 0, 0), 'shinR': R(4, 0, 0), 'footL': R(40, 0, 0), 'footR': R(40, 0, 0), 'box': T(0, 0.0, 0.03, 12, 0, 16), 'tail1': R(24, 0, 0), 'tail2': R(10, 0, 20), 'tail3': R(-20, 0, 0)}
    UPL = {**END, 'body': T(0, -0.24, -(z - 0.18), 108, 0, 0), 'legL': R(-30, -14, 0), 'shinL': R(76, 0, 0), 'legR': R(-20, 14, 0), 'shinR': R(84, 0, 0), 'tail1': R(60, 0, 0)}
    fz = lambda t: {'mflame': T(0, 0, 0, 0, 0, 0, max(0.02, 1 - seg(t, 0.36, 0.5))), 'mflame2': T(0, 0, 0, 0, 0, 0, max(0.05, 1 - 0.6 * seg(t, 0.1, 0.4)))}
    m.clip('death', 1.1, lambda t: merge(seq(t, [(0, {}), (0.14, {'body': T(0, 0.04, 0.02, -14, 0, 0), 'head': R(-10, 0, 0), 'jaw': R(26, 0, 0), 'armL': R(-80, -50, 0), 'armR': R(-20, 30, 0)}, 'o'), (0.42, UPL, 'I'), (0.56, {**UPL, 'shinL': R(60, 0, 0), 'shinR': R(96, 0, 0)}), (0.7, {**UPL, 'shinL': R(90, 0, 0), 'shinR': R(66, 0, 0)}), (0.86, END, 'I'), (1, END)]), fz(t)), False)


# ------------------------------------------------------------------ mon_gremlin
# Knee-high gear gremlin: an abacus where its belly should be, huge ears, glowing goggles, a cog turning on its
# back, a wrench as long as it is tall.

@model('mon_gremlin', tris=8600, size=1.35)
def mon_gremlin(m):
    b(m)
    SK = C('#7d9a58'); SKD = C('#4d6640'); LEA = C('#7a4d2e'); BR = C('#c9943a'); ST = C('#aab2ba'); WOODC = C('#a06a3a'); LENS = C('#9dff6a'); T_W = C('#efe6c8'); PANTS = C('#5b6172')
    BD = [C('#d8402e'), C('#f0b52c'), C('#3f8fd0'), C('#e8e2d0')]
    m.keep_col(BR, ST, WOODC, T_W, *BD); m.alias = {'srfw_wax': 'srfw_timber', 'srfw_bone': 'srfw_skin', 'srfw_cloth': 'srfw_leather'}; m.dirt = (C('#4a3d30'), 0.25, 0.5)
    r = skeleton(m, H=1.24, hip=0.34, hunch=20, y0=0.08, sh_w=0.21, hip_w=0.1, stance=1.6, knee=0.09, neck=-0.02, head_r=0.25, head_fwd=0.11, ua=0.24, fa=0.24, hand=0.1,
                 armR=dict(spread=36, swing=14, elbow=74, twist=10), armL=dict(spread=36, swing=22, elbow=66, twist=16), ankle=0.08, ball=0.11, heel=0.05, turn=18)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc; M_ = 'srfw_skin'
    m.bone('jaw', Hc + V((0, -0.02, -0.08)), 'head')
    g = m.group('skin', voxel=0.013, tris=2600, smooth=4)
    m.ell(Q(0.32, -0.03), (0.2, 0.19, 0.19), SK, 'body', fuse=g, mat=M_); m.ell(Q(0.82, 0.02), (0.185, 0.15, 0.15), SK, 'chest', fuse=g, mat=M_); m.cap(S, Hc, 0.08, 0.09, SK, 'chest', fuse=g, mat=M_)
    m.ell(Hc + V((0, 0.04, 0.05)), (0.23, 0.22, 0.17), SK, 'head', fuse=g, mat=M_); m.ell(Hc + V((0, -0.09, -0.04)), (0.18, 0.14, 0.1), SK, 'head', fuse=g, mat=M_); m.ell(Hc + V((0, -0.115, -0.13)), (0.16, 0.125, 0.055), SK, 'jaw', fuse=g, mat=M_)
    m.tube([Hc + V((0, -0.17, 0.03)), Hc + V((0, -0.28, 0.02)), Hc + V((0, -0.34, -0.035))], [0.05, 0.05, 0.038], SK, 'head', fuse=g, mat=M_, n=8)
    for sx in (1, -1):
        nm = r.side(sx); sh, el, wr = r.sh[sx], r.el[sx], r.wr[sx]; m.bone('ear' + nm, Hc + V((sx * 0.2, 0.03, 0.05)), 'head')
        pts = [Hc + V((sx * 0.17, 0.03, 0.04)), Hc + V((sx * 0.33, 0.06, 0.11)), Hc + V((sx * 0.5, 0.11, 0.17)), Hc + V((sx * 0.62, 0.15, 0.15))]
        m.ell(pts[1], (0.14, 0.035, 0.095), SK, 'ear' + nm, rot=(0, -sx * 22, sx * 14), fuse=g, mat=M_); m.tube(pts, [0.06, 0.055, 0.04, 0.008], SK, 'ear' + nm, fuse=g, mat=M_, n=8); m.ell(Hc + V((sx * 0.44, 0.1, 0.13)), (0.1, 0.028, 0.06), SK, 'ear' + nm, rot=(0, -sx * 12, sx * 14), fuse=g, mat=M_)
        m.sculpt(g, s_bulge(Hc + V((sx * 0.35, 0.02, 0.11)), (0.13, 0.05, 0.06), -0.022)); m.paint(Hc + V((sx * 0.34, 0.02, 0.11)), (0.15, 0.05, 0.065), C('#c07a62'), 0.7, group=g)
        m.tube([S.lerp(sh, 0.4), sh, sh.lerp(el, 0.5), el], [0.075, 0.068, 0.06, 0.05], SK, 'arm' + nm, fuse=g, mat=M_, n=8); m.tube([el, el.lerp(wr, 0.4), wr], [0.05, 0.058, 0.045], SK, 'fore' + nm, fuse=g, mat=M_, n=8)
        kn, an = r.kn[sx], r.an[sx]; m.tube([kn, kn.lerp(an, 0.4), an], [0.062, 0.064, 0.045], SK, 'shin' + nm, fuse=g, mat=M_, n=8)
        D = Matrix.Rotation(rad(sx * r.turn), 3, 'Z'); q = lambda x, y, z, An=an, D=D: V((An.x, An.y, 0)) + D @ V((x, y, z)); m.ell(q(0, -0.04, 0.05), (0.07, 0.1, 0.05), SK, 'foot' + nm, rot=(0, 0, sx * r.turn), fuse=g, mat=M_)
        for x in (-0.058, 0, 0.058):
            m.tube([q(x * 0.7, -0.1, 0.045), q(x * 1.25, -0.175, 0.032)], [0.036, 0.03], SK, 'foot' + nm, fuse=g, mat=M_, n=6, sub=1)
        m.cap(Hc + V((sx * 0.04, -0.19, 0.115)), Hc + V((sx * 0.17, -0.13, 0.15)), 0.028, 0.024, SK, 'head', fuse=g, mat=M_)
    m.sculpt(g, s_wrinkle(Hc + V((0, -0.05, 0.2)), (0, 0.5, 1), 0.04, 0.008, 0.13)); m.sculpt(g, s_ridge(8, 0.006)); m.paint(Hc + V((0, -0.33, -0.03)), 0.075, C('#b06a52'), 0.65, 0.4, 0.4, group=g); m.paint(V((0, 0, 0)), (0.5, 0.5, 0.2), SKD, 0.7, group=g); m.paint(Hc + V((0, 0.05, 0.24)), (0.22, 0.2, 0.08), light(SK, 0.16), 0.55, group=g)
    f = Fr(r.hc[-1], (26, 0, -26)); fist(m, r.hc[-1], f.d(0, 0, 1), f.d(0, -1, 0), 0.08, SK, 'foreR')
    F = Fr(r.hc[1], frame_zy(r.d2[1], (0, -0.4, 1)).to_4x4()); m.ell(F.p(0, 0, 0), (0.062, 0.036, 0.062), SK, 'foreL', rot=F.R, fuse=g, mat=M_)
    for x in (-0.06, -0.015, 0.035, 0.075):
        a_, b2 = F.p(x * 0.8, 0, 0.035), F.p(x * 1.5, 0.04, 0.13); m.tube([a_, a_.lerp(b2, 0.6), b2 + F.d(0, 0.035, 0.02)], [0.027, 0.025, 0.017], SK, 'foreL', fuse=g, mat=M_, n=6, sub=1)
    # teeth, wild hair
    m.sheet(lambda u, v: Hc + V((0.13 * math.sin((u - 0.5) * 2.4), -0.225 * math.cos((u - 0.5) * 1.9), -0.092 + 0.035 * abs(u - 0.5) * 2 - 0.03 * v)), 6, 1, 0.02, C('#2c1c1c'), 'head', mat=M_, flip=True)
    for x, h_ in ((-0.09, -0.05), (-0.05, 0.035), (-0.012, -0.04), (0.03, 0.04), (0.065, -0.035), (0.1, 0.05)):
        p = Hc + V((x, -0.222 + 2.0 * x * x, -0.112 if h_ > 0 else -0.088)); m.cone(p, p + V((0, -0.006, h_)), 0.017, 0.005, T_W, 'head' if h_ < 0 else 'jaw', n=4, mat='srfw_bone')
    m.scatter('skin', 34, 0.17, 0.02, lambda p, n: V((p.x * 2, 0.8, 0.8)), region=lambda p, n: 1.0 if n.z > 0.35 and (p - (Hc + V((0, 0.1, 0.17)))).length < 0.13 else 0.0, lift=0.75, bend=0.3, seed=2, spacing=0.026, col=C('#5a3a2c'), tip=1.6, mat=M_, droop=(0, 0.4, 0.2))
    # ---- goggles
    m.belt('skin', Hc + V((0, 0.0, 0.075)), (0, 0.12, 1), 0.045, LEA, mat='srfw_leather', th=0.014, n=16, R=0.6, bone='head')
    for sx, rr in ((1, 0.082), (-1, 0.07)):
        c = Hc + V((sx * 0.088, -0.175, 0.075)); d = V((sx * 0.22, -1, 0.3)).normalized()
        m.lathe([(rr * 0.85, -0.04), (rr * 1.05, -0.03), (rr * 1.08, 0.03), (rr * 1.18, 0.034), (rr * 1.18, 0.056), (rr * 0.88, 0.058), (rr * 0.86, 0.03)], BR, 'head', base=c, axis=d, n=12, mat='srfw_brass', thr=35); m.lathe([(rr * 0.88, 0.03), (rr * 0.6, 0.046), (0, 0.052)], LENS, 'head', base=c, axis=d, n=10, mat='glow', thr=180)
        rivet(m, c + d * 0.05 + V((0.0, 0, -0.006)), d, rr * 0.36, BLACK, 'head', mat=M_, k=8)
    # ---- dungaree shorts, tool belt
    g = m.group('shorts', voxel=0.016, tris=640)
    m.ell(Pc + V((0, 0, 0.02)), (0.2, 0.18, 0.13), PANTS, 'body', fuse=g, mat='srfw_cloth')
    for sx in (1, -1):
        trouser(m, g, r, sx, PANTS, rr=(0.105, 0.092, 0.09), end=0.12, wr=0.009)
    m.sculpt(g, s_folds(Pc, 9, 0.012, Pc.z + 0.05, Pc.z - 0.1)); m.belt('shorts', Pc + V((0, 0, 0.09)), (0, -0.15, 1), 0.06, LEA, mat='srfw_leather', th=0.02, n=16)
    m.stud('shorts', Pc + V((0, 0, 0.04)), (0.85, -0.45, 0), lambda p, n: (m.bx(p + n * 0.035, (0.11, 0.07, 0.11), LEA, 'body', rot=frame_zy((0, 0, 1), n), mat='srfw_leather', bevel=0.018), m.cyl(p + n * 0.045, p + n * 0.045 + V((0.01, 0, 0.13)), 0.016, BD[0], 'body', n=6, mat='srfw_timber', bevel=0.004), m.bx(p + n * 0.02 + V((0, 0, 0.09)), (0.02, 0.012, 0.13), ST, 'body', mat='srfw_iron', bevel=0.003)))
    # ---- the abacus
    A0 = Q(0.5, -0.235); RA = Euler((rad(-4), 0, 0)).to_matrix(); aq = lambda x, y, z: A0 + RA @ V((x, y, z)); W, H_ = 0.36, 0.33; m.bone('aba', Q(0.5, -0.1), 'body')
    for z in (-1, 1):
        m.bx(aq(0, 0, z * H_ / 2), (W + 0.05, 0.065, 0.045), WOODC, 'aba', rot=RA, mat='srfw_timber', bevel=0.012, seg=2, warp=0.004)
    for x in (-1, 1):
        m.bx(aq(x * W / 2, 0, 0), (0.042, 0.06, H_ + 0.02), WOODC, 'aba', rot=RA, mat='srfw_timber', bevel=0.012); rivet(m, aq(x * W / 2, -0.034, H_ / 2), RA @ V((0, -1, 0)), 0.013, BR, 'aba', mat='srfw_brass'); rivet(m, aq(x * W / 2, -0.034, -H_ / 2), RA @ V((0, -1, 0)), 0.013, BR, 'aba', mat='srfw_brass')
    m.bx(aq(0, 0.028, 0), (W, 0.012, H_), C('#3a2820'), 'aba', rot=RA, mat='srfw_timber', bevel=0.0)
    for i in range(4):
        z = H_ * (0.36 - 0.24 * i); m.cone(aq(-W / 2, -0.005, z), aq(W / 2, -0.005, z), 0.007, 0.007, ST, 'aba', n=4, mat='srfw_iron')
        m.bone('b%da' % i, aq(-0.1, 0, z), 'aba'); m.bone('b%db' % i, aq(0.1, 0, z), 'aba'); na = (3, 2, 4, 1)[i]
        for j in range(5):
            x = -W / 2 + 0.045 + 0.043 * j if j < na else W / 2 - 0.045 - 0.043 * (4 - j)
            m.lathe([(0.012, -0.018), (0.032, 0.0), (0.012, 0.018)], BD[(i + (j == na - 1) * 2) % 4], 'b%d%s' % (i, 'a' if j < na else 'b'), base=aq(x, -0.005, z), axis=(1, 0, 0), n=7, mat='srfw_wax', thr=40)
    for sx in (1, -1):
        m.tube([aq(sx * W * 0.42, 0, H_ / 2), S + V((sx * 0.13, -0.07, 0.03)), S + V((sx * 0.1, 0.08, 0.0)), Q(0.6, 0.18, sx * 0.04)], 0.018, LEA, 'chest', fuse=None, mat='srfw_leather', n=4, sub=2)
    # ---- the spring in its back
    Kc = Q(0.62, 0.21); m.bone('cog', Kc, 'chest'); kd = V((0, 0.95, 0.3)).normalized()
    cog(m, Kc + kd * 0.045, kd, 0.17, 10, 0.045, BR, 'cog', spokes=2); m.cyl(Kc - kd * 0.05, Kc + kd * 0.17, 0.028, ST, 'cog', n=8, mat='srfw_iron'); KF = frame_zy(kd, (0, 0, 1))
    for sx in (1, -1):
        m.torus(Kc + kd * 0.2 + KF @ V((sx * 0.075, 0, 0)), 0.055, 0.02, BR, 'cog', rot=(KF @ Euler((rad(90), 0, 0)).to_matrix()).to_4x4() if False else KF.to_4x4(), mat='srfw_brass', n=10, m=5)
    cog(m, Kc + V((0.13, 0.0, 0.14)), kd, 0.085, 8, 0.04, ST, 'cog2' if m.bone('cog2', Kc + V((0.13, 0.0, 0.14)), 'chest') else 'cog2', mat='srfw_iron')
    # ---- spanner
    m.bx(f.p(0, 0, 0.13), (0.032, 0.062, 0.62), ST, 'foreR', rot=f.R, mat='srfw_iron', bevel=0.012, taper=(1, 1.2)); hd = [(-0.075, 0.42), (-0.1, 0.5), (-0.095, 0.585), (-0.045, 0.64), (-0.04, 0.55), (0.0, 0.515), (0.04, 0.55), (0.045, 0.64), (0.095, 0.585), (0.1, 0.5), (0.075, 0.42)]
    m.fin([f.p(0, y, z) for y, z in hd], 0.055, light(ST, 0.1), 'foreR', mat='srfw_iron'); m.torus(f.p(0, 0, -0.2), 0.045, 0.02, light(ST, 0.1), 'foreR', rot=(f.R @ Euler((0, rad(90), 0)).to_matrix()).to_4x4(), mat='srfw_iron', n=9, m=5)
    m.lathe([(0.03, 0), (0.046, 0.004), (0.046, 0.12), (0.03, 0.124)], BD[0], 'foreR', base=f.p(0, 0, -0.06), axis=f.d(0, 0, 1), n=8, mat='srfw_leather')

    def beads(t, k):
        return {'b%da' % i: T(k * 0.03 * max(0, sn(t * 2, i * 0.23)), 0, 0) for i in range(4)} | {'b%db' % i: T(-k * 0.03 * max(0, sn(t * 2, 0.5 + i * 0.31)), 0, 0) for i in range(4)}
    gear = lambda a: {'cog': spin(m, 'cog', kd, a), 'cog2': spin(m, 'cog2', kd, -a * 1.25)}
    m.clip('idle', 2.4, lambda t: legs(m, merge({'body': T(0.012 * sn(t), 0, -0.012 + 0.012 * sn(t * 2), 0, 2 * sn(t), 0), 'chest': R(3 * sn(t * 2), 0, 4 * sn(t, 0.1)), 'head': R(8 * bump(t, 0.1, 0.25, 0.5) - 4, 14 * sn(t, 0.1), 0), 'jaw': R(4 + 5 * max(0, sn(t * 5)) * bump(t, 0.1, 0.3, 0.5), 0, 0), 'earL': R(0, 9 * sn(t * 2), 14 * bump(t, 0.6, 0.64, 0.7)), 'earR': R(0, -9 * sn(t * 2), -14 * bump(t, 0.7, 0.74, 0.8)),
        'armL': R(-22 * bump(t, 0.08, 0.25, 0.5), 0, 14 * bump(t, 0.08, 0.25, 0.5)), 'foreL': R(-12 * bump(t, 0.08, 0.25, 0.5), 0, 0)}, beads(t, 1.0 if t < 0.55 else 0.2), gear(360 * int(t * 10) / 10 + 36 * _ez(t * 10 % 1, 'b')))), True)
    gait(m, dur=0.46, step=0.66, lift=0.13, stance=0.46, bob=0.045, crouch=0.04, sway=0.025, lean=12, roll=7, yaw=9, arm=30, fore=14, bend=6, armk=(1.1, 0.6), head=0.9, extra=lambda t: merge(beads(t, 1.6), gear(720 * t), {'earL': R(0, 20 * sn(t * 2, 0.2), 16), 'earR': R(0, -20 * sn(t * 2, 0.2), -16), 'jaw': R(6 + 5 * sn(t * 2), 0, 0), 'aba': R(3 * sn(t * 2, 0.2), 0, 3 * sn(t))}))
    WIND = {'body': T(0, 0.07, 0.02, -12, 0, 24), 'chest': R(-14, 0, 24), 'head': R(4, 0, -36), 'jaw': R(18, 0, 0), 'armR': R(-128, 26, 0), 'foreR': R(-30, 0, 0), 'armL': R(-30, -30, 0), 'earL': R(0, -20, 0), 'earR': R(0, 20, 0)}
    HIT = {'body': T(0, -0.2, -0.08, 18, 0, -20), 'chest': R(18, 0, -30), 'head': R(-20, 0, 40), 'jaw': R(4, 0, 0), 'armR': R(4, -6, 12), 'foreR': R(20, 0, 0), 'armL': R(24, 16, 0), 'earL': R(0, 30, 24), 'earR': R(0, -30, -24), '@L': T(0, -0.28, 0), '@R': T(0, 0.02, 0, 28)}
    m.clip('attack', 0.58, lambda t: legs(m, merge(seq(t, [(0, {}), (0.27, WIND, 'o'), (0.42, HIT, 'I'), (0.58, HIT), (1, {})]), {'b%da' % i: T(0.05 * bump(t, 0.38, 0.46, 0.8), 0, 0) for i in range(4)}, gear(360 * seg(t, 0.25, 0.7)))), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.25, {'body': T(0, 0.1, 0.0, -16, 0, 12), 'chest': R(-14, 0, 12), 'head': R(-20, -18, 0), 'jaw': R(28, 0, 0), 'armR': R(-24, 34, 0), 'armL': R(-50, -36, 0), 'earL': R(0, 34, 0), 'earR': R(0, -34, 0), '@R': T(0, 0.09, 0.03, 16)} | {'b%da' % i: T(0.05, 0, 0) for i in range(4)}, 'o'), (1, {})])), False)
    # death: the mainspring lets go. Spun off its feet, flat on its back, beads everywhere, one last tick
    z = Pc.z

    def dead(t):
        sp = 900 * (seg(t, 0.06, 0.5) ** 1.3); LY = {'body': T(0, 0.22, -(z - 0.27), -78, 0, 0), 'chest': R(4, 0, 0), 'head': R(8, 0, 18), 'jaw': R(20, 0, 0), 'armR': R(-10, 60, 0), 'armL': R(-6, -64, 0), 'legL': R(-26, -14, 0), 'shinL': R(34, 0, 0), 'legR': R(-6, 14, 0), 'shinR': R(14, 0, 0), 'earL': R(0, 24, 0), 'earR': R(0, -24, 0)}
        SPN = {'body': T(0, 0, 0.06, -8, 0, 0), 'chest': R(-8, 0, 0), 'head': R(-14, 0, 0), 'jaw': R(30, 0, 0), 'armR': R(-20, 62, 0), 'armL': R(-20, -62, 0), 'legL': R(0, -26, 0), 'legR': R(0, 26, 0), 'earL': R(0, 40, 0), 'earR': R(0, -40, 0)}
        p = seq(t, [(0, {}), (0.12, SPN, 'o'), (0.48, SPN), (0.66, LY, 'I'), (0.72, {**LY, 'body': T(0, 0.22, -(z - 0.31), -72, 0, 0)}, 'o'), (0.78, LY, 'I'), (1, LY)]); p.setdefault('body', T())[5] += min(sp, 720 + 0) if t < 0.5 else 720
        for i in range(4):
            for j, sd in enumerate('ab'):
                k = seg(t, 0.3 + 0.03 * i, 0.72 + 0.04 * j); a = i * 1.9 + j * 2.6; p['b%d%s' % (i, sd)] = T(0.34 * k * math.cos(a), -(0.3 * k + 0.28 * math.sin(math.pi * k)), 0.3 * k * math.sin(a), 300 * k, 90 * k, 0)
        p.update(gear(1500 * seg(t, 0.0, 0.7) + 36 * _ez(seg(t, 0.84, 0.92), 'b'))); return p
    m.clip('death', 1.2, dead, False)

