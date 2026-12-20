"""Humanoid-ish monsters (see monsters.py): bandit, Vane enforcer, Shrunken, repossessor, skeleton, ghoul,
scarecrow, yeti, imp, gremlin. All stand on a shared biped() helper, then get dressed."""
import math, random
from monlib import *
from mathutils import Vector, Matrix, Euler

rad = math.radians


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

@model('mon_bandit', tris=4800, size=1.85)
def mon_bandit(m):
    LEA = C('#8f5d38'); HOOD = C('#55704f'); PANTS = C('#5e4c48'); BOOT = C('#35292a'); SKIN = C('#d9a77f'); MASK = C('#b93a2a')
    SACK = C('#c9ab70')
    m.keep_col(SKIN, SACK, MASK, BOOT)               # a variant recolours the hood, jerkin and trousers only
    r = biped(m, H=1.85, hunch=10, chest=(0.34, 0.235, 0.25), sh_w=0.35, head=(0.21, 0.22, 0.22), ua=0.29, fa=0.27,
              armR=dict(spread=22, swing=14, elbow=88, twist=22), armL=dict(spread=22, swing=6, elbow=26),
              skin=SKIN, top=LEA, sleeve=HOOD, pants=PANTS, boot=BOOT, boot_h=0.2, chestbone=True)
    Hc, S, Cc, Pc, Wc, u = r.Hc, r.S, r.Cc, r.Pc, r.Wc, r.u
    # hood, cowl, face in shadow
    m.ell(Hc + V((0, 0.03, 0.02)), (0.24, 0.25, 0.245), HOOD, 'head')
    m.cap(Hc + V((0, 0.13, 0.13)), Hc + V((0, 0.4, 0.02)), 0.13, 0.045, HOOD, 'head')
    m.ell(S + V((0, 0.03, 0.01)), (0.38, 0.27, 0.13), HOOD, 'chest', rot=(14, 0, 0))
    m.ell(Hc + V((0, -0.1, 0.0)), (0.175, 0.165, 0.17), dark(HOOD, 0.3), 'head', fuse=None)
    for sx in (1, -1):
        ceye(m, Hc + V((sx * 0.082, -0.24, 0.04)), 0.05, (sx * 0.15, -1, 0.3), 'head', white=C('#fff6d8'), pupil=0.5)
        m.box(Hc + V((sx * 0.085, -0.262, 0.098)), (0.13, 0.07, 0.035), HOOD, 'head', rot=(24, sx * 14, sx * 6), bevel=0.01)
    m.ell(Hc + V((0, -0.14, -0.09)), (0.195, 0.16, 0.1), MASK, 'head', fuse=None)
    m.fin([Hc + V((-0.15, -0.25, -0.13)), Hc + V((0.15, -0.25, -0.13)), Hc + V((0.02, -0.23, -0.36))], 0.03, MASK, 'head')
    # jerkin skirt, belt, buckle
    m.ell(Pc + V((0, 0, 0.03)), (0.275, 0.215, 0.15), LEA, 'body')
    band(m, Wc - u * 0.05, u, 0.265, 0.205, 0.07, BOOT, 'body')
    m.box(Wc - u * 0.05 + V((0, -0.205, 0)), (0.1, 0.03, 0.09), GOLD, 'body', rot=(14, 0, 0), bevel=0.012, mat='metal')
    m.paint(Cc + V((0, -0.2, 0.02)), (0.2, 0.12, 0.2), light(LEA, 0.18), 0.7)
    # spiked pauldron on the left shoulder
    sh = r.sh[1]
    m.ball(sh + V((0.03, 0, 0.06)), (0.16, 0.16, 0.11), C('#6e6a66'), 'armL', mat='metal')
    m.spikes([sh + V((0.03, 0, 0.15)), sh + V((0.13, 0.0, 0.1)), sh + V((0.02, 0.11, 0.11)), sh + V((0.02, -0.11, 0.11))], 0.12, 0.04,
             lambda p: (p - sh - V((0, 0, -0.08))), BONE, 'armL', n=5)
    for sx, nm in ((1, 'L'), (-1, 'R')):                # leather bracers
        band(m, r.hd[sx] - r.d2[sx] * 0.07, r.d2[sx], 0.1, 0.1, 0.12, dark(LEA, 0.6), 'arm' + nm, n=8)
    m.tint = 0.0                                     # props from here: a variant's tint leaves them alone
    # cleaver
    f = Fr(r.hc[-1], (25, 0, -40))
    m.cyl(f.p(0, 0, -0.1), f.p(0, 0, 0.16), 0.03, WOOD, 'armR', n=8)
    m.box(f.p(0, -0.08, 0.42), (0.04, 0.3, 0.52), C('#aab2ba'), 'armR', rot=f.r(), bevel=0.014, mat='metal')
    m.box(f.p(0, -0.225, 0.42), (0.022, 0.05, 0.5), C('#e4e9ee'), 'armR', rot=f.r(), bevel=0.008, mat='metal')
    m.box(f.p(0, 0.04, 0.6), (0.05, 0.06, 0.06), BLACK, 'armR', rot=f.r())
    price_tag(m, f.p(0, 0.07, 0.2), 'armR', (0, 0.3, -1), s=1.2)
    # loot sack on the back
    m.bone('sack', Cc + V((0, 0.2, 0.22)), 'chest')
    sc = Cc + V((-0.05, 0.37, -0.02))
    m.ell(sc, (0.25, 0.21, 0.29), SACK, 'sack', fuse='b', rot=(-10, 0, 10))
    m.ell(sc + V((0.0, 0.01, -0.15)), (0.28, 0.24, 0.2), SACK, 'sack', fuse='b')
    m.cap(sc + V((0.04, -0.03, 0.24)), sc + V((0.09, -0.06, 0.4)), 0.11, 0.09, SACK, 'sack', fuse='b')
    band(m, sc + V((0.065, -0.045, 0.33)), (0.3, -0.2, 1), 0.105, 0.105, 0.035, dark(LEA, 0.6), 'sack')
    m.box(sc + V((-0.1, 0.19, -0.1)), (0.14, 0.03, 0.14), C('#7f8f9a'), 'sack', rot=(10, 0, -18), bevel=0.008)
    m.cap(sc + V((0.07, -0.05, 0.38)), sc + V((-0.06, 0.02, 0.66)), 0.05, 0.045, C('#d9a35a'), 'sack', fuse=None, n=7)     # baguette
    m.cone(sc + V((0.13, -0.02, 0.38)), sc + V((0.2, 0.02, 0.6)), 0.045, 0.018, C('#3f9a4a'), 'sack', n=6, mat='gloss')     # bottle
    m.paint(sc + V((0, 0, -0.3)), (0.4, 0.4, 0.2), dark(SACK, 0.7), 0.6)
    # stolen basket in the left hand
    basket(m, Fr(r.hc[1] + V((0.02, -0.02, -0.3)), (0, 0, 12)), 'armL', C('#d8362c'))
    m.paint(r.an[1] + V((0, -0.1, 0)), (0.3, 0.4, 0.12), BOOT, 0.5); m.paint(r.an[-1] + V((0, -0.1, 0)), (0.3, 0.4, 0.12), BOOT, 0.5)
    m.tint = None
    walk(m, strike=30, attack='swipe', death='back', fall_drop=Pc.z - 0.26)
    m.layer('move', lambda t: {'sack': P(rot=(7 * sn(t * 2, 0.15), 0, 4 * sn(t)), loc=(0, 0, 0.02 * sn(t * 2, 0.3))), 'chest': P(rot=(0, 0, -4 * sn(t)))})
    m.layer('idle', lambda t: {'sack': P(rot=(2 * sn(t, 0.2), 0, 0)), 'chest': P(rot=(1.5 * sn(t), 0, 0))})
    m.layer('attack', lambda t: {'chest': P(rot=(-8 * bump(t, 0, 0.3, 0.45) + 14 * bump(t, 0.3, 0.5, 1), 0, 14 * bump(t, 0, 0.3, 0.45) - 22 * bump(t, 0.3, 0.5, 1))),
                                 'sack': P(rot=(-16 * bump(t, 0.35, 0.55, 1), 0, 0))})
    m.layer('hit', lambda t: {'sack': P(rot=(12 * bump(t, 0, 0.3, 1), 0, 0))})
    m.layer('death', lambda t: {'armR': P(rot=(0, 0, -80 * seg(t, 0.2, 0.6))), 'armL': P(rot=(0, 0, 35 * seg(t, 0.2, 0.6))),
                                'sack': P(loc=(0.62 * seg(t, 0.15, 0.6), -0.22 * seg(t, 0.15, 0.6), 0.25 * seg(t, 0.15, 0.6)), rot=(0, 0, 30 * seg(t, 0.15, 0.6)))})


# ------------------------------------------------------------------ mon_vane_enforcer
# Vane Consolidated security: stocky, red uniform, gold helmet with a dark visor and red crest, riot shield with the
# roof-over-a-V logo, baton.

@model('mon_vane_enforcer', tris=5200, size=1.85)
def mon_vane_enforcer(m):
    RED_ = C('#b81c28'); MAROON = C('#6e1622'); DK = C('#2a2428'); SKIN = C('#d8a47e'); GLD = C('#f0bd2e'); SHW = C('#eeeae0')
    m.keep_col(SKIN, GLD, SHW, DK)                   # a variant recolours the uniform, not the helmet, shield or skin
    r = biped(m, H=1.85, hunch=7, hip=0.38, hip_w=0.17, pelvis=(0.3, 0.22, 0.18), waist=(0.3, 0.225, 0.2), chest=(0.39, 0.265, 0.26), sh_w=0.41,
              head=(0.19, 0.2, 0.2), neck=0.03, neck_r=0.1, ua=0.31, fa=0.29, arm_r=(0.12, 0.105, 0.09), hand=0.115,
              armL=dict(spread=20, swing=32, elbow=62, twist=28), armR=dict(spread=24, swing=8, elbow=80, twist=25),
              leg_r=(0.15, 0.125, 0.11), foot=(0.13, 0.23, 0.09), stance=1.35, boot_h=0.22,
              skin=SKIN, top=RED_, pants=MAROON, boot=DK, glove=DK, chestbone=True)
    Hc, S, Cc, Pc, Wc, u = r.Hc, r.S, r.Cc, r.Pc, r.Wc, r.u
    # helmet (fused over the skull so only the jaw shows), visor, crest
    m.ell(Hc + V((0, 0.015, 0.035)), (0.225, 0.235, 0.21), GLD, 'head')
    m.ell(Hc + V((0, -0.05, -0.12)), (0.15, 0.15, 0.1), SKIN, 'head')
    m.ell(Hc + V((0, 0.12, -0.08)), (0.2, 0.14, 0.12), GLD, 'head')                           # neck guard
    m.ell(Hc + V((0, -0.1, 0.02)), (0.205, 0.16, 0.08), C('#16181e'), 'head', fuse=None, mat='gloss')
    m.box(Hc + V((0, -0.262, 0.025)), (0.2, 0.012, 0.022), C('#ffd060'), 'head', mat='glow')
    m.fin([Hc + V((0, -0.2, 0.2)), Hc + V((0, -0.12, 0.36)), Hc + V((0, 0.1, 0.4)), Hc + V((0, 0.27, 0.3)), Hc + V((0, 0.26, 0.12)), Hc + V((0, 0.05, 0.22))],
          0.1, RED_, 'head')
    # uniform trim
    for sx in (1, -1):
        sh = r.sh[sx]
        m.box(sh + V((sx * 0.03, 0, 0.13)), (0.24, 0.22, 0.06), GLD, 'arm' + ('L' if sx > 0 else 'R'), bevel=0.02, rot=(0, sx * 12, 0), mat='satin')
        m.box(r.hj[sx].lerp(r.an[sx], 0.5) + V((0, -0.14, 0.0)), (0.17, 0.08, 0.17), DK, 'leg' + ('L' if sx > 0 else 'R'), bevel=0.03)
    band(m, Wc - u * 0.06, u, 0.315, 0.24, 0.08, GLD, 'body', mat='satin')
    m.box(Wc - u * 0.06 + V((0, -0.24, 0)), (0.11, 0.03, 0.1), DK, 'body', rot=(7, 0, 0), bevel=0.012)
    m.box(Wc - u * 0.06 + V((-0.26, -0.1, -0.06)), (0.11, 0.1, 0.14), DK, 'body', rot=(0, 0, -30), bevel=0.02)
    for k in range(3):
        m.ball(Cc + V((0, -0.262 + 0.012 * k, 0.12 - 0.11 * k)), 0.026, GLD, 'chest', sub=1, mat='metal')
    m.paint(Cc + V((0, -0.25, 0.05)), (0.07, 0.1, 0.26), dark(RED_, 0.7), 0.8)                    # placket
    m.paint(Pc + V((0, 0, -0.02)), (0.4, 0.3, 0.1), MAROON, 1.0)
    m.tint = 0.0                                     # props from here: a variant's tint leaves them alone
    # riot shield on the left arm: white face, gold rim, the Vane roof-over-a-V in red
    f = Fr(r.hc[1] + V((0.06, -0.1, -0.08)), (-6, 0, 24))
    sw, sh_, th = 0.2, 1.02, 0.045
    for k, ang in ((-1, -24), (0, 0), (1, 24)):
        x = k * (sw * 0.5 + sw * 0.5 * math.cos(rad(24))); y = abs(k) * sw * 0.5 * math.sin(rad(24))
        m.box(f.p(x, y, 0), (sw + 0.012, th, sh_), SHW, 'armL', rot=f.r((0, 0, -ang)), bevel=0.012, mat='satin')
        m.box(f.p(x, y, sh_ / 2), (sw + 0.03, th + 0.02, 0.05), GLD, 'armL', rot=f.r((0, 0, -ang)), bevel=0.012, mat='satin')
        m.box(f.p(x, y, -sh_ / 2), (sw + 0.03, th + 0.02, 0.05), GLD, 'armL', rot=f.r((0, 0, -ang)), bevel=0.012, mat='satin')
    for k in (-1, 1):
        x = k * (sw * 0.5 + sw * math.cos(rad(24))); y = sw * math.sin(rad(24))
        m.box(f.p(x, y, 0), (0.04, th + 0.02, sh_ + 0.05), GLD, 'armL', rot=f.r((0, 0, -k * 24)), bevel=0.012, mat='satin')
    fy = -th / 2 - 0.008
    for k in (-1, 1):
        m.box(f.p(k * 0.1, fy, 0.2), (0.3, 0.02, 0.06), RED_, 'armL', rot=f.r((0, k * 32, 0)))
        m.box(f.p(k * 0.068, fy, -0.06), (0.26, 0.02, 0.055), RED_, 'armL', rot=f.r((0, -k * 62, 0)))
    m.box(f.p(0, fy, -0.36), (0.3, 0.016, 0.03), DK, 'armL', rot=f.r())                           # barcode-ish stripes
    for k in range(7):
        m.box(f.p(-0.12 + 0.04 * k, fy, -0.41), (0.012 + 0.008 * (k % 3), 0.016, 0.06), DK, 'armL', rot=f.r())
    # baton
    g = Fr(r.hc[-1], (38, 0, -8))
    m.cyl(g.p(0, 0, -0.14), g.p(0, 0, 0.56), 0.034, DK, 'armR', n=8, bevel=0.01)
    m.cyl(g.p(0, 0, 0.5), g.p(0, 0, 0.6), 0.04, GLD, 'armR', n=8, bevel=0.01, mat='metal')
    m.cyl(g.p(0, 0, 0.1), g.p(0.14, 0, 0.1), 0.026, DK, 'armR', n=6)
    m.tint = None
    walk(m, strike=30, attack='swipe', death='back', fall_drop=Pc.z - 0.3, stride=26)
    m.layer('move', lambda t: {'chest': P(rot=(0, 0, -3 * sn(t))), 'armL': P(rot=(-0.6 * 26 * 0.8 * sn(t, 0.0), 0, 0))})
    m.layer('idle', lambda t: {'chest': P(rot=(1.5 * sn(t), 0, 0))})
    m.layer('attack', lambda t: {'chest': P(rot=(-6 * bump(t, 0, 0.3, 0.45) + 12 * bump(t, 0.3, 0.5, 1), 0, 12 * bump(t, 0, 0.3, 0.45) - 20 * bump(t, 0.3, 0.5, 1))),
                                 'armL': P(rot=(-20 * bump(t, 0.3, 0.5, 1), 0, 0))})
    m.layer('death', lambda t: {'armR': P(rot=(0, 0, -80 * seg(t, 0.2, 0.6))), 'armL': P(rot=(42 * seg(t, 0.2, 0.6), 0, 0))})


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

@model('mon_shrunken', tris=3600, size=1.9)
def mon_shrunken(m):
    SK = C('#8d8d8d'); PALE = C('#c9c9c9'); DK = C('#4a4a4a'); RAG = C('#5c5c5c'); SACK = C('#737373')
    m.voxel = 0.021
    r = biped(m, H=1.9, hunch=24, y0=0.14, hip=0.44, hip_w=0.09, pelvis=(0.15, 0.12, 0.11), waist=(0.125, 0.105, 0.2), chest=(0.21, 0.155, 0.2),
              sh_w=0.22, sh_r=1.25, neck=0.12, neck_r=0.05, head=(0.15, 0.17, 0.2), head_fwd=0.14, arm_r=(0.062, 0.052, 0.046), hand=0.075,
              armR=dict(spread=11, swing=14, elbow=22, ua=0.45, fa=0.5), armL=dict(spread=16, swing=26, elbow=150, twist=10, ua=0.36, fa=0.34),
              leg_r=(0.072, 0.058, 0.05), foot=(0.075, 0.18, 0.05), stance=1.6, knee=0.1, skin=SK, glove=DK, boot=DK, elbows=True, chestbone=True)
    Hc, S, Cc, Pc, Wc, u = r.Hc, r.S, r.Cc, r.Pc, r.Wc, r.u
    shrunken_face(m, Hc, 'head', PALE)
    m.ell(Hc + V((0, 0.02, 0.1)), (0.14, 0.16, 0.13), SK, 'head')                           # tall bald crown
    m.paint(Cc + V((0, -0.14, 0.02)), (0.16, 0.1, 0.2), PALE, 0.5)
    m.paint(Wc + V((0, -0.1, 0)), (0.12, 0.08, 0.14), DK, 0.55)                             # hollow belly
    for sx in (1, -1):
        m.paint(r.an[sx] + V((0, -0.08, 0)), (0.2, 0.3, 0.2), DK, 0.8)
    m.paint(r.hd[-1], 0.2, DK, 0.8)
    long_fingers(m, r, -1, DK, L=0.22)
    # spine knobs down the hunched back
    m.spikes([Pc + u * r.T * k + V((0, 0.1 + 0.07 * math.sin(k * 3.0), 0)) for k in (0.2, 0.36, 0.52, 0.68, 0.84, 0.98)], 0.05, 0.035,
             lambda p: (0, 1, 0.5), DK, 'chest', n=4)
    # rags
    for i, (x, l) in enumerate(((-0.1, 0.3), (0.0, 0.42), (0.1, 0.26))):
        m.fin([Pc + V((x - 0.06, -0.125, 0.02)), Pc + V((x + 0.06, -0.125, 0.02)), Pc + V((x + 0.02 * (i - 1), -0.15, -l))], 0.02, RAG, 'body')
        m.fin([Pc + V((x + 0.06, 0.125, 0.02)), Pc + V((x - 0.06, 0.125, 0.02)), Pc + V((x, 0.15, -l * 0.8))], 0.02, RAG, 'body')
    band(m, Pc + V((0, 0, 0.03)), (0, 0, 1), 0.165, 0.135, 0.05, RAG, 'body', n=10)
    # the sack: neck in the left fist, over the shoulder, hanging down the back
    sh = r.sh[1]
    m.bone('sack', sh + V((0, 0.06, 0.08)), 'chest')
    m.tube([r.hc[1] + V((0, -0.02, -0.04)), sh + V((0.02, -0.02, 0.1)), sh + V((-0.03, 0.16, 0.06)), sh + V((-0.08, 0.27, -0.12))], [0.04, 0.045, 0.06, 0.09],
           SACK, 'sack', fuse='b')
    sc = sh + V((-0.1, 0.36, -0.42))
    m.ell(sc, (0.2, 0.17, 0.3), SACK, 'sack', fuse='b', rot=(-8, 0, 6))
    m.ell(sc + V((0, 0.02, -0.16)), (0.23, 0.2, 0.19), SACK, 'sack', fuse='b')
    m.paint(sc + V((0, 0, -0.34)), (0.4, 0.4, 0.2), DK, 0.5)
    m.box(sc + V((0.08, 0.17, -0.05)), (0.13, 0.03, 0.13), RAG, 'sack', rot=(8, 0, 20), bevel=0.008)
    price_tag(m, sh + V((-0.1, 0.36, -0.14)), 'sack', (0.4, 0.5, -1), col=PALE, s=1.3)
    walk(m, strike=-40, leg_rest=1, arms=[('armR', -1)], attack='swipe', death='back', fall_drop=Pc.z - 0.2, stride=24, lean=10, dur_move=0.95)
    m.layer('idle', lambda t: {'foreR': P(rot=(4 * sn(t, 0.4), 0, 0)), 'head': P(rot=(0, 5 * sn(t * 0.5, 0.2), 0)), 'sack': P(rot=(2 * sn(t, 0.3), 0, 0)),
                               'chest': P(rot=(2 * sn(t), 0, 0))})
    m.layer('move', lambda t: {'foreR': P(rot=(-12 + 14 * sn(t, 0.6), 0, 0)), 'sack': P(rot=(6 * sn(t * 2, 0.2), 0, 5 * sn(t))),
                               'chest': P(rot=(3 * sn(t * 2), 0, -4 * sn(t))), 'head': P(rot=(0, 6 * sn(t, 0.3), 0))})
    m.layer('attack', lambda t: {'foreR': P(rot=(-40 * bump(t, 0, 0.3, 0.45) + 30 * bump(t, 0.3, 0.5, 1), 0, 0)),
                                 'chest': P(rot=(-10 * bump(t, 0, 0.3, 0.45) + 20 * bump(t, 0.3, 0.5, 1), 0, 0)), 'sack': P(rot=(-14 * bump(t, 0.35, 0.55, 1), 0, 0))})
    m.layer('death', lambda t: {'foreR': P(rot=(18 * seg(t, 0.2, 0.6), 0, 0)), 'armR': P(rot=(0, 0, -55 * seg(t, 0.2, 0.6))), 'sack': P(loc=(0.15 * seg(t, 0.15, 0.6), -0.1 * seg(t, 0.15, 0.6), 0), rot=(0, 0, -90 * seg(t, 0.15, 0.6)))})


# ------------------------------------------------------------------ mon_repossessor
# A Shrunken in a debt collector's long coat and brimmed hat: chain sash, a chain with a big brass padlock in one
# hand, the repossession notice on a clipboard in the other, pale eyes burning under the brim.

@model('mon_repossessor', tris=5800, size=2.1)
def mon_repossessor(m):
    SK = C('#8f9296'); PALE = C('#c9cbcd'); DK = C('#4c4e52'); COAT = C('#34415f'); COAT2 = C('#4c5c84'); HAT = C('#262a36'); CHN = C('#9aa0a8')
    m.voxel = 0.024
    r = biped(m, H=1.97, hunch=13, y0=0.06, hip=0.45, hip_w=0.1, pelvis=(0.2, 0.15, 0.13), waist=(0.2, 0.155, 0.22), chest=(0.28, 0.185, 0.22),
              sh_w=0.31, sh_r=1.5, neck=0.11, neck_r=0.055, head=(0.15, 0.17, 0.2), head_fwd=0.1, arm_r=(0.09, 0.075, 0.062), hand=0.08,
              armR=dict(spread=20, swing=12, elbow=62, ua=0.42, fa=0.42), armL=dict(spread=16, swing=30, elbow=96, twist=32, ua=0.4, fa=0.36),
              leg_r=(0.075, 0.065, 0.06), foot=(0.09, 0.21, 0.065), stance=1.4, skin=SK, top=COAT, pants=dark(COAT, 0.55), boot=C('#1c1d24'), glove=SK,
              elbows=True, chestbone=True, leg_fuse='legs')
    Hc, S, Cc, Pc, Wc, u = r.Hc, r.S, r.Cc, r.Pc, r.Wc, r.u
    shrunken_face(m, Hc, 'head', PALE, glow='#e4ecff', eye=0.034)
    for sx in (1, -1):
        long_fingers(m, r, sx, DK, n=3 if sx > 0 else 4, L=0.16)
    # long coat: a skirt on its own bone, collar, lapels, brass buttons
    m.bone('coat', Wc, 'body')
    z0 = 0.2; hh = Wc.z + 0.04 - z0
    m.lathe([(0, 0), (0.36, 0), (0.375, 0.04), (0.33, hh * 0.45), (0.24, hh * 0.9), (0, hh)], COAT, 'coat', base=(0, Pc.y + 0.02, z0), fuse='a', n=14, scale=(1, 0.82, 1))
    m.paint((0, Pc.y, z0 - 0.05), (0.5, 0.45, 0.16), dark(COAT, 0.6), 0.8)
    m.lathe([(0.1, 0), (0.15, 0), (0.215, 0.15), (0.185, 0.15), (0.1, 0)], COAT2, 'chest', base=S + V((0, 0.02, -0.04)), axis=(0, -0.25, 1), n=12, thr=40)
    for sx in (1, -1):
        m.fin([S + V((sx * 0.02, -0.2, -0.06)), S + V((sx * 0.2, -0.15, -0.03)), S + V((sx * 0.17, -0.19, -0.25)), S + V((sx * 0.03, -0.2, -0.4))], 0.03, COAT2, 'chest')
        for k in range(2):
            m.ball(Wc + V((sx * 0.07, -0.168, 0.12 - 0.17 * k)), 0.028, BRASS, 'body', sub=1, mat='metal')
    band(m, Wc - u * 0.1, u, 0.215, 0.17, 0.06, HAT, 'body', n=12)
    # hat: wide brim, pinched crown, brass band
    h = Fr(Hc + V((0, 0.02, 0.12)), (-13, 0, 5))
    m.lathe([(0, -0.01), (0.3, -0.02), (0.325, 0.0), (0.3, 0.025), (0, 0.03)], HAT, 'head', base=h.p(0, 0, 0), axis=h.d(0, 0, 1), n=16, scale=(1, 1.1, 1), thr=40)
    m.lathe([(0.175, 0.0), (0.165, 0.17), (0.12, 0.215), (0, 0.2)], HAT, 'head', base=h.p(0, 0, 0.02), axis=h.d(0, 0, 1), n=12, thr=60)
    m.lathe([(0.182, 0.0), (0.18, 0.05)], BRASS, 'head', base=h.p(0, 0, 0.035), axis=h.d(0, 0, 1), n=12, mat='metal')
    # chain sash over the left shoulder
    ctr = Pc + u * r.T * 0.52
    sash = []
    for i in range(13):
        a = math.tau * i / 12
        x = math.cos(a)
        sash.append(ctr + V((0.275 * x, -0.2 * math.sin(a) * (1 + 0.1 * x), 0.26 * x)) + u * 0.0)
    m.chain(sash, link=0.075, r=0.027, col=light(CHN, 0.25), bone='chest')
    # chain and padlock swinging from the right hand
    hc = r.hc[-1]
    m.bone('chain1', hc, 'foreR'); m.bone('chain2', hc + V((0, -0.01, -0.2)), 'chain1')
    m.chain([hc + V((0, -0.01, -0.03)), hc + V((0, -0.01, -0.2)), hc + V((0, -0.01, -0.38))], link=0.06, r=0.02, col=CHN, bones=['chain1', 'chain2'])
    pl = Fr(hc + V((0, -0.01, -0.5)), (0, 0, 20))
    m.box(pl.p(0, 0, 0), (0.26, 0.11, 0.22), BRASS, 'chain2', rot=pl.r(), bevel=0.03, mat='metal')
    m.torus(pl.p(0, 0, 0.1), 0.075, 0.024, CHN, 'chain2', rot=pl.r((90, 0, 0)), mat='metal', n=12, m=5)
    m.ball(pl.p(0, -0.06, 0.02), (0.035, 0.012, 0.035), C('#e4ecff'), 'chain2', mat='glow', sub=1, rot=pl.r())
    m.box(pl.p(0, -0.06, -0.035), (0.024, 0.014, 0.06), C('#e4ecff'), 'chain2', rot=pl.r(), mat='glow')
    # the notice
    cb = Fr(r.hc[1] + V((-0.07, -0.07, 0.12)), (-32, 0, 14))
    m.box(cb.p(0, 0, 0), (0.28, 0.022, 0.38), C('#8a6238'), 'foreL', rot=cb.r(), bevel=0.01)
    m.box(cb.p(0, -0.016, -0.015), (0.235, 0.012, 0.32), C('#f1ece0'), 'foreL', rot=cb.r())
    m.box(cb.p(0, -0.024, 0.09), (0.19, 0.008, 0.055), RED, 'foreL', rot=cb.r())
    for k in range(3):
        m.box(cb.p(-0.02 + 0.015 * (k % 2), -0.024, 0.02 - 0.05 * k), (0.15 + 0.03 * (k % 2), 0.008, 0.016), C('#55565c'), 'foreL', rot=cb.r())
    m.box(cb.p(0, -0.02, 0.175), (0.11, 0.03, 0.045), CHN, 'foreL', rot=cb.r(), bevel=0.01, mat='metal')
    walk(m, strike=12, leg_rest=0, attack='swipe', death='back', fall_drop=Pc.z - 0.2, stride=13, lean=5, dur_move=0.95)
    sw = lambda t, a, ph=0.0: a * sn(t, ph)
    m.layer('idle', lambda t: {'chain1': P(rot=(sw(t, 5, 0.2), sw(t, 6), 0)), 'chain2': P(rot=(sw(t, 6, 0.05), sw(t, 9, -0.15), 0)),
                               'coat': P(rot=(sw(t, 1.2), 0, 0)), 'chest': P(rot=(sw(t, 1.5), 0, 0)), 'foreL': P(rot=(sw(t, 3, 0.3), 0, 0))})
    m.layer('move', lambda t: {'chain1': P(rot=(sw(t, 16, 0.3), sw(t, 6), 0)), 'chain2': P(rot=(sw(t, 18, 0.12), sw(t, 8, -0.1), 0)),
                               'coat': P(rot=(sw(t * 2, 3, 0.1), 0, sw(t, 3))), 'chest': P(rot=(0, 0, -sw(t, 3))),
                               'armL': P(rot=(-0.75 * 13 * 0.8 * sn(t), 0, 0))})
    m.layer('attack', lambda t: {'chain1': P(rot=(60 * bump(t, 0, 0.25, 0.45) - 75 * bump(t, 0.32, 0.5, 0.95), 0, 0)),
                                 'chain2': P(rot=(50 * bump(t, 0.05, 0.3, 0.5) - 60 * bump(t, 0.36, 0.56, 1.0), 0, 0)),
                                 'foreR': P(rot=(-30 * bump(t, 0, 0.3, 0.45) + 35 * bump(t, 0.3, 0.5, 1), 0, 0)),
                                 'chest': P(rot=(-8 * bump(t, 0, 0.3, 0.45) + 16 * bump(t, 0.3, 0.5, 1), 0, 10 * bump(t, 0, 0.3, 0.45) - 18 * bump(t, 0.3, 0.5, 1))),
                                 'coat': P(rot=(6 * bump(t, 0.3, 0.55, 1), 0, 0))})
    m.layer('hit', lambda t: {'chain1': P(rot=(25 * bump(t, 0, 0.35, 1), 0, 0)), 'chain2': P(rot=(30 * bump(t, 0.1, 0.5, 1), 0, 0)), 'coat': P(rot=(8 * bump(t, 0, 0.3, 1), 0, 0))})
    m.layer('death', lambda t: {'armR': P(rot=(0, 0, -60 * seg(t, 0.2, 0.6))), 'foreR': P(rot=(50 * seg(t, 0.2, 0.6), 0, 0)), 'foreL': P(rot=(60 * seg(t, 0.2, 0.6), 0, 0)),
                                'armL': P(rot=(30 * seg(t, 0.2, 0.6), 0, 70 * seg(t, 0.2, 0.6))),
                                'coat': P(rot=(-9 * seg(t, 0.2, 0.6), 0, 0), s=(1 + 0.12 * seg(t, 0.35, 0.7), 1 - 0.5 * seg(t, 0.35, 0.7), 1)),
                                'chain1': P(rot=(-80 * seg(t, 0.2, 0.6), 0, 0))})


# ------------------------------------------------------------------ mon_ghoul
# Hunched ghoul shopper: grey-green, big underbite full of teeth, long claws, torn shorts and half a shirt, a
# clearance sticker slapped on its back, still dragging its plastic shopping bag.

@model('mon_ghoul', tris=4600, size=1.5)
def mon_ghoul(m):
    SK = C('#869b72'); BEL = C('#bcc8a0'); DK = C('#46553c'); RAG = C('#6e4b74'); RAG2 = C('#9a8560'); BAG = C('#ecebe6')
    r = biped(m, H=1.42, hunch=38, y0=0.24, hip=0.36, hip_w=0.14, pelvis=(0.22, 0.18, 0.15), waist=(0.2, 0.175, 0.2), chest=(0.3, 0.225, 0.24),
              sh_w=0.3, sh_r=1.3, neck=0.0, neck_r=0.1, head=(0.215, 0.22, 0.2), head_fwd=0.1, arm_r=(0.088, 0.078, 0.07), hand=0.1,
              armR=dict(spread=20, swing=32, elbow=38, ua=0.36, fa=0.38), armL=dict(spread=17, swing=-6, elbow=10, ua=0.36, fa=0.38),
              leg_r=(0.105, 0.088, 0.072), foot=(0.1, 0.2, 0.065), stance=1.55, knee=0.16, skin=SK, glove=DK, boot=DK, elbows=True, chestbone=True)
    Hc, S, Cc, Pc, Wc, u = r.Hc, r.S, r.Cc, r.Pc, r.Wc, r.u
    # head: heavy brow, underbite jaw on its own bone
    m.ell(Hc + V((0, -0.14, 0.09)), (0.2, 0.1, 0.06), SK, 'head', rot=(12, 0, 0))
    m.bone('jaw', Hc + V((0, 0.06, -0.1)), 'head')
    m.ell(Hc + V((0, -0.08, -0.19)), (0.2, 0.2, 0.085), SK, 'jaw', fuse='j')
    m.ell(Hc + V((0, -0.2, -0.2)), (0.15, 0.09, 0.075), SK, 'jaw', fuse='j')
    m.paint(Hc + V((0, -0.2, -0.26)), (0.22, 0.2, 0.08), BEL, 0.7)
    m.ball(Hc + V((0, -0.1, -0.12)), (0.17, 0.15, 0.06), C('#3a1620'), 'jaw', sub=1)
    m.teeth(Hc + V((-0.15, -0.2, -0.15)), Hc + V((0.15, -0.2, -0.15)), 6, 0.1, 0.034, (0, -0.1, 1), bone='jaw', jitter=0.5, arc=0.07)
    m.teeth(Hc + V((-0.13, -0.17, -0.06)), Hc + V((0.13, -0.17, -0.06)), 5, 0.06, 0.028, (0, -0.15, -1), bone='head', jitter=0.4, arc=0.05)
    for sx in (1, -1):
        ceye(m, Hc + V((sx * 0.095, -0.19, 0.055)), 0.058, (sx * 0.25, -1, 0.35), 'head', glow='#ffe14a', lid=DK, lid_ang=sx * 24)
        m.cone(Hc + V((sx * 0.17, 0.0, 0.02)), Hc + V((sx * 0.42, 0.1, 0.17)), 0.075, 0.0, SK, 'head', n=6, thr=180)
    tufts(m, [Hc + V((0.03 * k, 0.05 + 0.04 * abs(k), 0.2 - 0.01 * abs(k))) for k in (-2, -1, 0, 1, 2)], 0.13, 0.03, DK, 'head', d=(0, 0.6, 1), seed=3)
    m.paint(Cc + V((0, -0.24, -0.08)), (0.22, 0.14, 0.26), BEL, 0.75)
    # spine ridge
    m.spikes([Pc + u * r.T * k + V((0, 0.19 + 0.06 * math.sin(k * 3.1), 0.02)) for k in (0.3, 0.5, 0.7, 0.9, 1.06)], 0.07, 0.045, lambda p: (0, 0.8, 0.6), DK, 'chest', n=4)
    m.tint = 0.0                                     # rags and the bag from here: a variant's tint leaves them alone
    # torn clothes: shorts, half a shirt, the clearance sticker
    m.ell(Pc + V((0, 0, 0.0)), (0.245, 0.2, 0.16), RAG, 'body')
    for sx in (1, -1):
        m.paint(r.hj[sx] + V((sx * 0.03, 0, -0.1)), (0.16, 0.18, 0.14), RAG, 1.0, hard=0.85)
        for k in range(3):
            a = rad(-70 + 70 * k)
            c = r.hj[sx] + V((sx * 0.03 + sx * 0.12 * math.cos(a) * 0.6, -0.13 * math.sin(a + 1.2), -0.2))
            m.fin([c + V((-0.05, 0, 0.05)), c + V((0.05, 0, 0.05)), c + V((0.01 * k, -0.01, -0.1))], 0.03, RAG, 'leg' + ('L' if sx > 0 else 'R'))
        m.paint(r.an[sx] + V((0, -0.08, 0)), (0.22, 0.32, 0.16), DK, 0.75)
        m.paint(r.hd[sx], 0.2, DK, 0.7)
        claws(m, r.hc[sx] + V((0, 0, 0)), r.d2[sx], r.hb[sx], n=3, L=0.17, r=0.03, col=BONE, spread=0.4, off=0.05)
        claws(m, (r.an[sx].x + sx * 0.012, r.an[sx].y - 0.22, 0.04), (0, -1, 0), 'leg' + ('L' if sx > 0 else 'R'), n=3, L=0.07, r=0.022, col=BONE, spread=0.5, curl=(0, 0, -0.1), off=0.0)
    m.paint(Cc + V((0.2, 0.02, 0.06)), (0.24, 0.34, 0.24), RAG2, 0.95, hard=0.85)
    m.paint(r.sh[1] + V((0.02, 0, -0.06)), (0.17, 0.17, 0.2), RAG2, 0.95, hard=0.85)
    st = Fr(Cc + V((-0.09, 0.2, 0.13)), basis((0, 0.75, 0.66), (1, 0, 0)))
    m.cyl(st.p(0, 0, 0.0), st.p(0, 0, 0.02), 0.11, C('#f6d21e'), 'chest', n=10)
    m.box(st.p(0, 0, 0.024), (0.15, 0.05, 0.012), RED, 'chest', rot=st.r((0, 0, 20)))
    m.box(st.p(0.0, -0.055, 0.024), (0.08, 0.025, 0.012), RED, 'chest', rot=st.r((0, 0, 20)))
    # the shopping bag, dragged from the left hand
    hc = r.hc[1]
    m.bone('bag', hc, 'foreL')
    bg = Fr((hc.x + 0.05, hc.y + 0.2, 0.2), (-14, 0, 24))
    m.box(bg.p(0, 0, 0), (0.34, 0.2, 0.36), BAG, 'bag', rot=bg.r(), bevel=0.05, taper=(1.12, 0.75), mat='satin')
    m.box(bg.p(0, 0, 0.178), (0.3, 0.1, 0.02), C('#8a8a86'), 'bag', rot=bg.r())
    for sy in (1, -1):
        m.box(bg.p(0, sy * 0.098, -0.02), (0.17, 0.012, 0.15), RED, 'bag', rot=bg.r((sy * -5, 0, 0)), bevel=0.004)
        m.box(bg.p(0, sy * 0.102, -0.02), (0.09, 0.012, 0.035), BAG, 'bag', rot=bg.r((sy * -5, 0, 0)))
        m.tube([bg.p(-0.1, sy * 0.06, 0.17), bg.p(-0.07, sy * 0.03, 0.27), hc + V((0, 0.02, -0.04)), bg.p(0.07, sy * 0.03, 0.27), bg.p(0.1, sy * 0.06, 0.17)],
               0.014, BAG, 'bag', fuse=None, n=4, sub=2)
    m.cone(bg.p(0.07, 0.0, 0.12), bg.p(0.16, 0.02, 0.36), 0.04, 0.014, C('#3f9a4a'), 'bag', n=6, mat='gloss')
    m.cap(bg.p(-0.06, 0.0, 0.12), bg.p(-0.13, 0.04, 0.33), 0.03, 0.03, BONE, 'bag', fuse=None, n=6)
    m.ball(bg.p(-0.14, 0.05, 0.36), 0.045, BONE, 'bag', sub=1)
    m.tint = None
    walk(m, strike=-20, jaw='jaw', attack='swipe', death='fall', fall_drop=Pc.z - 0.24, stride=30, lean=4, dur_move=0.6)
    override(m, 'death', lambda t: {'armL': P(rot=(-70 * seg(t, 0.12, 0.6), 0, -36 * seg(t, 0.12, 0.6)))})
    m.layer('death', lambda t: {'head': P(rot=(0, -18 * seg(t, 0.12, 0.6), 0)), 'jaw': P(rot=(-18 * seg(t, 0.3, 0.7), 0, 0))})
    m.layer('idle', lambda t: {'jaw': P(rot=(-5 - 5 * sn(t), 0, 0)), 'foreR': P(rot=(5 * sn(t, 0.3), 0, 0)), 'bag': P(rot=(3 * sn(t, 0.4), 0, 0)),
                               'chest': P(rot=(2.5 * sn(t), 0, 0))})
    m.layer('move', lambda t: {'jaw': P(rot=(-8 - 6 * sn(t * 2), 0, 0)), 'bag': P(rot=(14 * sn(t, 0.2) + 0.8 * 30 * 0.8 * sn(t, 0.0) * -0.6, 0, 0), loc=(0, 0, 0.02 * abs(sn(t)))),
                               'chest': P(rot=(4 * sn(t * 2), 0, -5 * sn(t))), 'foreR': P(rot=(-10 * sn(t, 0.5), 0, 0))})
    m.layer('attack', lambda t: {'jaw': P(rot=(-34 * bump(t, 0.05, 0.4, 0.8), 0, 0)), 'foreR': P(rot=(-35 * bump(t, 0, 0.3, 0.45) + 30 * bump(t, 0.3, 0.5, 1), 0, 0)),
                                 'chest': P(rot=(-10 * bump(t, 0, 0.3, 0.45) + 16 * bump(t, 0.3, 0.5, 1), 0, 0)), 'bag': P(rot=(-25 * bump(t, 0.35, 0.55, 1), 0, 0))})
    m.layer('hit', lambda t: {'bag': P(rot=(20 * bump(t, 0, 0.35, 1), 0, 0))})


# ------------------------------------------------------------------ mon_skeleton
# A skeleton that used to work here: tattered store apron and name tag, a shopping basket strapped on as a
# shield, a big bone club with the price tag still on it. Every bone is its own crisp piece, so it can fall apart.

@model('mon_skeleton', tris=5600, size=1.8)
def mon_skeleton(m):
    BN = C('#e9dfc2'); BN2 = C('#bfb08c'); APR = C('#3a9a68'); BSK = C('#d8362c'); EYE = '#7dffb0'
    m.bone('body', (0, 0.03, 0.86)); m.bone('chest', (0, 0.03, 1.04), 'body'); m.bone('head', (0, -0.03, 1.45), 'chest'); m.bone('jaw', (0, -0.04, 1.5), 'head')

    def stick(a, b, r0, r1, bn, n=6):
        m.cap(a, b, r0, r1, BN, bn, fuse=None, n=n)
    # pelvis + spine
    for sx in (1, -1):
        m.ball((sx * 0.1, 0.03, 0.9), (0.12, 0.065, 0.1), BN, 'body', rot=(0, sx * 28, 0), sub=1)
    m.box((0, 0.04, 0.84), (0.13, 0.09, 0.1), BN2, 'body', bevel=0.03)
    for k in range(3):
        m.box((0, 0.045, 0.95 + 0.062 * k), (0.085, 0.08, 0.05), BN, 'body' if k < 2 else 'chest', bevel=0.014)
    stick((0, 0.05, 1.1), (0, 0.0, 1.4), 0.035, 0.03, 'chest')
    # ribs
    for i, (zc, rx, ry) in enumerate(((1.12, 0.17, 0.125), (1.2, 0.2, 0.145), (1.275, 0.215, 0.15), (1.345, 0.195, 0.135))):
        pts = []
        for k in range(11):
            a = rad(18 + 32.4 * k)
            pts.append((rx * math.sin(a), 0.0 - 0.012 * i + ry * math.cos(a), zc - 0.045 * (1 - math.cos(a)) / 2))
        m.tube(pts, 0.024, BN, 'chest', fuse=None, n=5, sub=1)
    m.box((0, -0.15, 1.2), (0.055, 0.03, 0.27), BN, 'chest', rot=(-4, 0, 0), bevel=0.012)
    m.box((0, -0.02, 1.4), (0.5, 0.05, 0.05), BN, 'chest', bevel=0.018)
    stick((0, 0.0, 1.38), (0, -0.04, 1.5), 0.034, 0.03, 'chest')
    # skull
    m.ball((0, -0.06, 1.62), (0.175, 0.195, 0.17), BN, 'head', sub=2)
    m.box((0, -0.17, 1.515), (0.2, 0.11, 0.11), BN, 'head', bevel=0.03)
    for sx in (1, -1):
        c = V((sx * 0.072, -0.228, 1.625))
        m.ball(c, (0.055, 0.03, 0.06), BLACK, 'head', sub=1, rot=(0, sx * 12, sx * 10))
        m.ball(c + V((0, -0.022, 0)), 0.024, C(EYE), 'head', mat='glow', sub=1)
        m.box((sx * 0.105, -0.2, 1.53), (0.05, 0.07, 0.05), BN2, 'head', bevel=0.015)
    m.box((0, -0.245, 1.555), (0.04, 0.02, 0.04), BLACK, 'head', rot=(0, 45, 0))
    m.teeth((-0.085, -0.222, 1.475), (0.085, -0.222, 1.475), 6, 0.04, 0.018, (0, 0, -1), bone='head')
    m.box((0, -0.14, 1.41), (0.19, 0.16, 0.05), BN, 'jaw', bevel=0.018)
    m.box((0, -0.21, 1.395), (0.1, 0.05, 0.06), BN, 'jaw', bevel=0.018)
    m.teeth((-0.075, -0.21, 1.43), (0.075, -0.21, 1.43), 5, 0.035, 0.017, (0, 0, 1), bone='jaw')
    # arms
    hands = {}
    for sx, nm, Sh, El, Wr in ((1, 'L', V((0.25, -0.01, 1.39)), V((0.34, -0.05, 1.08)), V((0.27, -0.34, 1.1))),
                               (-1, 'R', V((-0.25, -0.01, 1.39)), V((-0.39, -0.02, 1.1)), V((-0.43, -0.3, 1.25)))):
        ab = m.bone('arm' + nm, Sh, 'chest'); fb = m.bone('fore' + nm, El, ab)
        m.ball(Sh, 0.06, BN, ab, sub=1)
        stick(Sh, El, 0.038, 0.032, ab)
        m.ball(El, 0.045, BN, fb, sub=1)
        stick(El, Wr, 0.032, 0.026, fb)
        d = (Wr - El).normalized()
        m.box(Wr + d * 0.05, (0.075, 0.05, 0.1), BN, fb, rot=basis(d), bevel=0.015)
        hands[sx] = Wr + d * 0.06
    # legs
    for sx, nm in ((1, 'L'), (-1, 'R')):
        Hj = V((sx * 0.11, 0.03, 0.84)); Kn = V((sx * 0.14, -0.04, 0.46)); An = V((sx * 0.165, 0.04, 0.09))
        lb = m.bone('leg' + nm, Hj, 'body'); sb = m.bone('shin' + nm, Kn, lb)
        m.ball(Hj, 0.055, BN, lb, sub=1)
        stick(Hj, Kn, 0.048, 0.038, lb)
        m.ball(Kn, 0.052, BN, sb, sub=1)
        stick(Kn, An, 0.038, 0.03, sb)
        m.box((An.x + sx * 0.01, An.y - 0.07, 0.035), (0.1, 0.24, 0.06), BN, sb, rot=(0, 0, sx * 10), bevel=0.02)
    # apron, strap, pocket with a rusty price gun, name tag
    ay = -0.2
    m.fin([(-0.1, ay, 1.33), (0.1, ay, 1.33), (0.13, ay, 1.12), (0.23, ay, 1.05), (0.23, ay, 0.6), (0.15, ay, 0.5), (0.07, ay, 0.58), (-0.02, ay, 0.47),
           (-0.1, ay, 0.57), (-0.17, ay, 0.49), (-0.23, ay, 0.6), (-0.23, ay, 1.05), (-0.13, ay, 1.12)], 0.022, APR, 'chest')
    for sx in (1, -1):
        m.tube([(sx * 0.09, ay, 1.32), (sx * 0.09, -0.12, 1.41), (sx * 0.06, 0.02, 1.43)], 0.014, dark(APR, 0.7), 'chest', fuse=None, n=4, sub=2)
        m.tube([(sx * 0.22, ay, 1.03), (sx * 0.25, -0.05, 1.02), (sx * 0.12, 0.1, 1.0)], 0.012, dark(APR, 0.7), 'chest', fuse=None, n=4, sub=2)
    m.box((0, ay - 0.014, 0.8), (0.24, 0.014, 0.13), dark(APR, 0.72), 'chest', bevel=0.004)
    m.box((0.06, ay - 0.03, 0.89), (0.05, 0.035, 0.13), C('#9a5a30'), 'chest', rot=(0, 12, 0), bevel=0.01)
    m.box((0.085, ay - 0.03, 0.95), (0.11, 0.04, 0.045), C('#8a4a28'), 'chest', rot=(0, 12, 0), bevel=0.01)
    m.box((0.05, ay - 0.014, 1.2), (0.11, 0.014, 0.06), WHITE, 'chest', rot=(0, -6, 0))
    m.box((0.05, ay - 0.018, 1.222), (0.11, 0.014, 0.018), RED, 'chest', rot=(0, -6, 0))
    # basket shield: bottom faces out, the fist is inside it
    f = Fr(hands[1] + V((0.01, -0.07, -0.02)), (-90, 0, 22))
    basket(m, f, 'foreL', BSK, w=0.38, l=0.5, h=0.17, goods=False, handle=0)
    for k in (-1, 0, 1):
        m.box(f.p(0.1 * k, 0, -0.088), (0.03, 0.4, 0.012), dark(BSK, 0.55), 'foreL', rot=f.r())
    m.box(f.p(0.06, -0.1, -0.092), (0.13, 0.09, 0.012), C('#f4e9b0'), 'foreL', rot=f.r((0, 0, 14)))
    m.box(f.p(0.06, -0.1, -0.096), (0.08, 0.025, 0.012), RED, 'foreL', rot=f.r((0, 0, 14)))
    # bone club
    g = Fr(hands[-1], (32, 0, -12))
    m.cap(g.p(0, 0, -0.14), g.p(0, 0, 0.6), 0.04, 0.052, BN, 'foreR', fuse=None, n=7)
    for sx in (1, -1):
        m.ball(g.p(sx * 0.055, 0, 0.64), 0.075, BN, 'foreR', sub=1)
    m.ball(g.p(0, 0, -0.16), 0.055, BN2, 'foreR', sub=1)
    price_tag(m, g.p(0, 0.05, 0.42), 'foreR', (0, 0.2, -1), s=1.3)
    walk(m, strike=25, leg_rest=-4, jaw='jaw', attack='swipe', death='back', fall_drop=0.86 - 0.12, stride=28, lean=4)
    rattle = lambda t, k=1.0: {'jaw': P(rot=(-6 * k * (0.5 + 0.5 * sn(t * 3)), 0, 0))}
    m.layer('idle', lambda t: merge(rattle(t), {'chest': P(rot=(1.5 * sn(t), 0, 2 * sn(t, 0.25))), 'foreR': P(rot=(4 * sn(t, 0.3), 0, 0))}))
    m.layer('move', lambda t: merge(rattle(t * 2, 1.5), {'chest': P(rot=(0, 0, -5 * sn(t))), 'shinL': P(rot=(18 * max(0, sn(t, 0.75)), 0, 0)),
                                                         'shinR': P(rot=(18 * max(0, sn(t, 0.25)), 0, 0)), 'foreR': P(rot=(-8 * sn(t, 0.5), 0, 0)),
                                                         'armL': P(rot=(-0.7 * 28 * 0.8 * sn(t), 0, 0))}))
    m.layer('attack', lambda t: {'jaw': P(rot=(-30 * bump(t, 0.05, 0.4, 0.8), 0, 0)), 'foreR': P(rot=(-40 * bump(t, 0, 0.3, 0.45) + 35 * bump(t, 0.3, 0.5, 1), 0, 0)),
                                 'chest': P(rot=(-8 * bump(t, 0, 0.3, 0.45) + 14 * bump(t, 0.3, 0.5, 1), 0, 14 * bump(t, 0, 0.3, 0.45) - 22 * bump(t, 0.3, 0.5, 1))),
                                 'armL': P(rot=(-25 * bump(t, 0.3, 0.5, 1), 0, 0))})
    m.layer('hit', lambda t: {'jaw': P(rot=(-25 * bump(t, 0, 0.3, 1), 0, 0)), 'chest': P(rot=(-10 * bump(t, 0, 0.3, 1), 0, 0))})

    def scatter(t):     # after it lands on its back the pieces come apart (bone space: -y is up, +z is away from the feet)
        a = seg(t, 0.55, 0.9)
        return {'head': P(loc=(0.16 * a, -0.03 * a, 0.2 * a), rot=(-20 * a, 0, 75 * a)), 'jaw': P(loc=(-0.1 * a, 0, -0.08 * a), rot=(-40 * a, 0, -30 * a)),
                'foreL': P(loc=(0.12 * a, 0.0, -0.05 * a), rot=(0, 0, -40 * a)), 'foreR': P(loc=(-0.1 * a, 0.02 * a, 0.1 * a), rot=(0, 0, 50 * a)),
                'shinL': P(loc=(0.1 * a, -0.05 * a, -0.08 * a), rot=(-8 * a, 0, 35 * a)), 'shinR': P(loc=(-0.08 * a, -0.05 * a, -0.1 * a), rot=(-8 * a, 0, -25 * a)),
                'legL': P(rot=(0, 0, 16 * a)), 'legR': P(rot=(0, 0, -14 * a)), 'chest': P(loc=(0, 0, 0.06 * a), rot=(0, 0, -8 * a))}
    m.layer('death', scatter)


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


@model('mon_scarecrow', tris=5200, size=2.2)
def mon_scarecrow(m):
    BUR = C('#c9a968'); SHIRT = C('#4c6fa0'); STRAW = C('#ecc640'); HAT = C('#5e432a'); ROPE = C('#7a5a34'); PATCH = C('#d8642c')
    m.keep_col(BUR, STRAW, ROPE, PATCH)              # a variant recolours the shirt and hat; sack, straw and rope stay
    m.bone('body', (0, 0, 0.0)); m.bone('chest', (0, 0.0, 0.95), 'body'); m.bone('head', (0, -0.01, 1.5), 'chest')
    # pole
    m.cyl((0, 0.03, 0.06), (0, 0.03, 0.95), 0.05, WOOD, 'body', n=8)
    m.cone((0, 0.03, 0.08), (0, 0.03, 0.0), 0.05, 0.02, dark(WOOD, 0.6), 'body', n=8)
    m.ball((0, 0.03, 0.03), (0.1, 0.1, 0.035), C('#4a3a2a'), 'body', sub=1)
    # shirt
    m.ell((0, 0, 1.27), (0.3, 0.2, 0.25), SHIRT, 'chest')
    m.ell((0, 0, 1.0), (0.25, 0.19, 0.24), SHIRT, 'chest')
    m.ell((0, 0, 0.84), (0.28, 0.21, 0.1), SHIRT, 'chest')
    m.paint((0, 0, 0.74), (0.5, 0.5, 0.14), dark(SHIRT, 0.6), 0.8)
    m.paint((0, -0.2, 1.2), (0.2, 0.12, 0.3), light(SHIRT, 0.2), 0.6)
    tufts(m, [(0.24 * math.cos(a), 0.18 * math.sin(a), 0.8) for a in [math.tau * k / 10 for k in range(10)]], 0.2, 0.035, STRAW, 'chest',
          d=lambda p: (p.x * 0.6, p.y * 0.6, -1), seed=5)
    band(m, (0, 0, 0.98), (0, 0, 1), 0.265, 0.205, 0.05, ROPE, 'chest', n=12)
    m.cap((0.05, -0.21, 0.98), (0.09, -0.24, 0.8), 0.022, 0.018, ROPE, 'chest', fuse=None, n=5)
    m.box((-0.12, -0.185, 1.3), (0.14, 0.03, 0.14), PATCH, 'chest', rot=(-8, 0, 12), bevel=0.008)
    m.box((0.13, -0.17, 1.1), (0.11, 0.03, 0.1), C('#8a9a5a'), 'chest', rot=(4, 0, -18), bevel=0.008)
    # arms on the crossbar
    for sx, nm in ((1, 'L'), (-1, 'R')):
        ab = m.bone('arm' + nm, (sx * 0.22, 0, 1.42), 'chest'); fb = m.bone('fore' + nm, (sx * 0.6, 0, 1.41), ab)
        m.cap((sx * 0.2, 0, 1.42), (sx * 0.6, 0, 1.41), 0.115, 0.1, SHIRT, ab)
        m.cap((sx * 0.6, 0, 1.41), (sx * 0.86, 0, 1.33), 0.1, 0.09, SHIRT, fb)
        m.cyl((sx * 0.8, 0, 1.35), (sx * 1.0, 0, 1.3), 0.03, WOOD, fb, n=6)
        e = V((sx * 0.9, 0, 1.32))
        band(m, e, (sx, 0, -0.3), 0.1, 0.1, 0.04, ROPE, fb, n=8)
        tufts(m, [e + V((sx * 0.02, 0.05 * math.cos(a), 0.05 * math.sin(a))) for a in [math.tau * k / 7 for k in range(7)]], 0.24, 0.035, STRAW, fb,
              d=lambda p, sx=sx, e=e: (sx * 1.0, (p.y - e.y) * 9, (p.z - e.z) * 9 - 0.45), seed=7 + sx)
        m.box((sx * 0.5, -0.1, 1.44), (0.12, 0.03, 0.1), PATCH if sx < 0 else C('#8a9a5a'), ab, rot=(0, 0, sx * 10), bevel=0.008)
    # sack head
    Hc = V((0, -0.02, 1.73))
    m.cap((0, 0, 1.47), (0, -0.01, 1.58), 0.11, 0.14, BUR, 'head')
    m.ell(Hc, (0.235, 0.225, 0.24), BUR, 'head')
    m.ell(Hc + V((0.08, 0.02, -0.12)), (0.17, 0.17, 0.13), BUR, 'head')
    m.paint(Hc + V((0, 0, -0.26)), (0.4, 0.4, 0.12), dark(BUR, 0.65), 0.7)
    band(m, (0, -0.005, 1.535), (0, 0, 1), 0.135, 0.135, 0.045, ROPE, 'head', n=10)
    tufts(m, [(0.12 * math.cos(a), 0.12 * math.sin(a), 1.52) for a in [math.tau * k / 8 for k in range(8)]], 0.15, 0.03, STRAW, 'head',
          d=lambda p: (p.x * 5, p.y * 5, -0.7), seed=11)

    def face(x, z, out=0.006):      # point on the front of the sack
        k = 1 - (x / 0.235) ** 2 - ((z - Hc.z) / 0.24) ** 2
        return V((x, Hc.y - 0.225 * math.sqrt(max(0.05, k)) - out, z))
    for sx in (1, -1):
        c = face(sx * 0.09, 1.775, 0.0)
        m.fin([c + V((-0.055, 0, -0.04)), c + V((0.055, 0, -0.04)), c + V((sx * -0.015, -0.005, 0.06))], 0.03, BLACK, 'head')
        m.ball(c + V((0, -0.018, -0.012)), 0.026, C('#ffa22a'), 'head', mat='glow', sub=1)
    pts = [face(-0.165 + 0.055 * k, 1.635 + 0.26 * (0.055 * k - 0.165) ** 2 * 8 + (0.03 if k % 2 else -0.03), 0.01) for k in range(7)]
    for a, b in zip(pts[:-1], pts[1:]):
        L = (b - a).length
        m.box((a + b) / 2, (L + 0.02, 0.02, 0.036), BLACK, 'head', rot=(0, -math.degrees(math.atan2(b.z - a.z, b.x - a.x)), 0))
    for p in pts[1:-1]:
        m.box(p, (0.016, 0.02, 0.085), BLACK, 'head')
    m.box(face(0.0, 1.715, 0.012), (0.06, 0.02, 0.06), PATCH, 'head', rot=(0, 45, 0))
    # floppy hat
    h = Fr((0, 0.05, 1.92), (-26, -6, 0))
    m.lathe([(0, 0.02), (0.31, -0.01), (0.38, -0.05), (0.39, -0.025), (0.32, 0.025), (0, 0.06)], HAT, 'head', base=h.p(0, 0, 0), axis=h.d(0, 0, 1), n=14, thr=50)
    m.tube([h.p(0, 0, 0.0), h.p(0, 0.01, 0.16), h.p(0.05, 0.07, 0.28), h.p(0.17, 0.15, 0.31)], [0.21, 0.165, 0.1, 0.035], HAT, 'head', fuse=None, n=8, sub=3)
    m.lathe([(0.212, 0.0), (0.2, 0.055)], PATCH, 'head', base=h.p(0, 0, 0.045), axis=h.d(0, 0, 1), n=12)
    m.box(h.p(0.14, -0.12, 0.12), (0.09, 0.02, 0.08), C('#8a9a5a'), 'head', rot=h.r((-20, 0, 40)), bevel=0.006)
    price_tag(m, h.p(0.17, 0.15, 0.31), 'head', (0.25, 0, -1), s=1.7)
    tufts(m, [h.p(0.21 * math.cos(a), 0.21 * math.sin(a), -0.03) for a in [rad(d) for d in (20, 60, 120, 160, 200, 340)]], 0.14, 0.028, STRAW, 'head',
          d=lambda p: (p.x * 3, (p.y + 0.01) * 3, -1), seed=13)
    m.tint = 0.0                                     # props from here: a variant's tint leaves them alone
    # crows
    m.bone('crowL', (0.56, 0, 1.52), 'armL'); m.bone('crowR', (-0.7, 0.0, 1.47), 'foreR')
    crow(m, Fr((0.56, 0, 1.52), (0, 0, 40)), 'crowL', 1.5)
    crow(m, Fr((-0.7, 0.0, 1.47), (0, 0, -20)), 'crowR', 1.4)
    m.size = 1.0
    m.tint = None
    animate(m, 'static', body='body', head='head', attack='spin', death='back', fall_drop=-0.14)
    m.size = 2.2

    def flap(t, a, ph=0.0):     # both arms down (+) / up (-) together, forearms trailing
        k = a * sn(t, ph); k2 = a * 0.8 * sn(t, ph - 0.15)
        return {'armL': P(rot=(0, k, 0)), 'armR': P(rot=(0, -k, 0)), 'foreL': P(rot=(0, k2, 0)), 'foreR': P(rot=(0, -k2, 0))}
    peck = lambda t, ph=0.0: 26 * bump((t + ph) % 1.0, 0.0, 0.08, 0.2)
    m.layer('idle', lambda t: merge(flap(t, 4), {'body': P(rot=(0, 1.5 * sn(t, 0.2), 0)), 'chest': P(rot=(1.5 * sn(t), 2 * sn(t, 0.1), 0)), 'head': P(rot=(0, 5 * sn(t, 0.3), 0)),
                                                'crowL': P(rot=(peck(t), 0, 0)), 'crowR': P(rot=(peck(t, 0.45), 0, 12 * sn(t)))}))

    def hop(t):
        h = max(0.0, sn(t)); land = bump(t, 0.5, 0.58, 0.8)
        return merge({'body': P(loc=(0, 0, 0.2 * h), rot=(9 - 7 * h, 0, 3 * sn(t, 0.25)), s=(1 + 0.04 * land, 1 + 0.04 * land, 1 - 0.07 * land)),
                      'chest': P(rot=(5 * sn(t, 0.15), 0, 0)), 'head': P(rot=(-6 + 6 * sn(t, 0.3), 0, 0)),
                      'crowL': P(loc=(0, 0, 0.06 * max(0, sn(t, 0.1))), rot=(8 * sn(t), 0, 0)), 'crowR': P(loc=(0, 0, 0.05 * max(0, sn(t, 0.2))))}, flap(t, 12, 0.12))
    m.clip('move', 0.62, hop, True)
    m.layer('attack', lambda t: merge(flap(0, 0), {'armL': P(rot=(0, -10 * bump(t, 0.15, 0.5, 0.9), 0)), 'armR': P(rot=(0, 10 * bump(t, 0.15, 0.5, 0.9), 0)),
                                                   'foreL': P(rot=(0, -16 * bump(t, 0.15, 0.5, 0.9), 0)), 'foreR': P(rot=(0, 16 * bump(t, 0.15, 0.5, 0.9), 0)),
                                                   'body': P(rot=(10 * bump(t, 0.3, 0.5, 0.9), 0, 0)), 'head': P(rot=(0, 0, -30 * bump(t, 0.1, 0.4, 0.8))),
                                                   'crowL': P(loc=(0, 0, 0.25 * bump(t, 0.1, 0.5, 0.95))), 'crowR': P(loc=(0, 0, 0.2 * bump(t, 0.1, 0.5, 0.95)))}))
    m.layer('hit', lambda t: merge(flap(0, 0), {'armL': P(rot=(0, -18 * bump(t, 0, 0.3, 1), 0)), 'armR': P(rot=(0, 18 * bump(t, 0, 0.3, 1), 0)),
                                                'chest': P(rot=(-10 * bump(t, 0, 0.3, 1), 0, 0)), 'crowL': P(loc=(0, 0, 0.18 * bump(t, 0, 0.3, 1))),
                                                'crowR': P(loc=(0, 0, 0.15 * bump(t, 0.05, 0.35, 1)))}))

    def fly(t):
        a = seg(t, 0.05, 0.5); sc = max(0.001, 1 - seg(t, 0.25, 0.55))
        return {'crowL': P(loc=(0.5 * a, 0, 1.0 * a), rot=(-30 * a, 0, 0), s=sc), 'crowR': P(loc=(-0.4 * a, 0, 1.1 * a), rot=(-30 * a, 0, 0), s=sc),
                'armL': P(rot=(0, 25 * seg(t, 0.2, 0.6), 0)), 'armR': P(rot=(0, -20 * seg(t, 0.2, 0.6), 0)), 'foreL': P(rot=(0, 20 * seg(t, 0.3, 0.7), 0)),
                'head': P(rot=(32 * seg(t, 0.3, 0.7), 0, 20 * seg(t, 0.3, 0.7)))}
    m.layer('death', fly)


# ------------------------------------------------------------------ mon_yeti
# Big shaggy frost ape: huge arms and ice-crusted fists, small legs, white-blue fur, dark blue face, icicle beard.

@model('mon_yeti', tris=6000, size=2.4)
def mon_yeti(m):
    FUR = C('#dbe8f2'); FUR2 = C('#9fbbd6'); FACE = C('#35517f'); DKB = C('#2a4068'); ICE = C('#a9eaf6'); ICE2 = C('#e2fbff')
    m.keep_col(FACE, DKB, ICE, ICE2)                 # a variant recolours the fur; the face, hands and ice stay
    r = biped(m, H=2.28, hunch=24, y0=0.34, hip=0.26, hip_w=0.24, pelvis=(0.42, 0.34, 0.3), waist=(0.44, 0.36, 0.4), chest=(0.62, 0.45, 0.47),
              sh_w=0.5, sh_r=1.45, neck=-0.12, neck_r=0.2, head=(0.27, 0.28, 0.27), head_fwd=0.2, arm_r=(0.22, 0.2, 0.21), hand=0.27,
              spread=11, swing=10, elbow=20, ua=0.68, fa=0.66, leg_r=(0.21, 0.18, 0.16), foot=(0.19, 0.3, 0.11), stance=1.35, knee=0.1,
              skin=FUR, glove=DKB, boot=DKB, elbows=True, chestbone=True)
    Hc, S, Cc, Pc, Wc, u = r.Hc, r.S, r.Cc, r.Pc, r.Wc, r.u
    # hump, mane, face
    m.ell(S + V((0, 0.2, 0.02)), (0.5, 0.34, 0.3), FUR, 'chest', rot=(24, 0, 0))
    m.ell(Hc + V((0, 0.06, 0.08)), (0.31, 0.27, 0.24), FUR, 'head')
    m.ell(Hc + V((0, -0.2, 0.13)), (0.25, 0.12, 0.085), FUR, 'head', rot=(14, 0, 0))                 # brow
    m.ell(Hc + V((0, -0.24, -0.07)), (0.16, 0.11, 0.11), FACE, 'head')                             # muzzle
    m.paint(Hc + V((0, -0.27, -0.02)), (0.2, 0.13, 0.16), FACE, 1.0, hard=0.8)
    m.ball(Hc + V((0, -0.35, -0.04)), (0.06, 0.035, 0.04), DKB, 'head', sub=1)
    for sx in (1, -1):
        ceye(m, Hc + V((sx * 0.1, -0.275, 0.05)), 0.058, (sx * 0.2, -1, 0.3), 'head', glow='#9ff4ff')
        m.ell(Hc + V((sx * 0.25, 0.0, -0.06)), (0.13, 0.17, 0.2), FUR, 'head')                    # cheek ruff
    m.bone('jaw', Hc + V((0, -0.02, -0.14)), 'head')
    m.ell(Hc + V((0, -0.19, -0.21)), (0.18, 0.16, 0.085), FACE, 'jaw', fuse='j')
    m.ball(Hc + V((0, -0.2, -0.15)), (0.14, 0.12, 0.04), C('#1a2240'), 'jaw', sub=1)
    for sx in (1, -1):
        m.cone(Hc + V((sx * 0.1, -0.3, -0.2)), Hc + V((sx * 0.115, -0.33, -0.05)), 0.04, 0.0, TOOTH, 'jaw', n=5, mat='gloss')
    for i, (x, L) in enumerate(((-0.13, 0.2), (-0.07, 0.32), (0.0, 0.42), (0.07, 0.3), (0.13, 0.22), (-0.03, 0.2), (0.04, 0.24))):
        y = -0.3 + 0.05 * abs(x) / 0.13 + (0.09 if i > 4 else 0)
        m.cone(Hc + V((x, y, -0.25)), Hc + V((x * 1.1, y - 0.03, -0.25 - L)), 0.05, 0.0, ICE if i % 2 else ICE2, 'jaw', n=5, mat='gloss')
    # blue shadow fur low down, pale chest
    m.paint(Pc + V((0, 0, -0.2)), (0.9, 0.8, 0.5), FUR2, 0.75)
    m.paint(Cc + V((0, -0.42, -0.1)), (0.42, 0.25, 0.4), light(FUR, 0.5), 0.6)
    m.paint(S + V((0, 0.35, 0.1)), (0.6, 0.4, 0.3), FUR2, 0.45)
    for sx in (1, -1):
        m.paint(r.hd[sx] + V((0, 0, 0.1)), (0.34, 0.34, 0.3), FUR2, 0.7)
        m.paint(r.an[sx] + V((0, -0.1, 0)), (0.4, 0.5, 0.2), DKB, 0.8)
    # shag: crisp tufts over the shoulders, down the arms, on the crown and the hips
    back = lambda p: (p.x * 0.6, 1.0, 0.2)
    tufts(m, [S + V((x, 0.3 - 0.12 * abs(x), 0.27 - 0.1 * abs(x))) for x in (-0.5, -0.32, -0.15, 0.0, 0.16, 0.33, 0.5)], 0.22, 0.14, FUR, 'chest', n=5, thr=180, d=back, seed=2)
    tufts(m, [S + V((x, 0.48 - 0.1 * abs(x), 0.02 - 0.12 * abs(x))) for x in (-0.42, -0.2, 0.02, 0.22, 0.44)], 0.24, 0.14, FUR2, 'chest', n=5, thr=180, d=lambda p: (p.x * 0.4, 1, -0.45), seed=3)
    tufts(m, [Hc + V((x, 0.1 - 0.1 * abs(x), 0.3 - 0.2 * abs(x))) for x in (-0.2, -0.08, 0.05, 0.19)], 0.18, 0.1, FUR, 'head', n=5, thr=180, d=lambda p: (p.x - Hc.x, 0.4, 1), seed=4)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        sh, el, hd = r.sh[sx], r.el[sx], r.hd[sx]
        tufts(m, [sh + V((sx * 0.17, 0.05, 0.14)), sh + V((sx * 0.24, 0.0, 0.0)), sh + V((sx * 0.2, 0.12, -0.12))], 0.22, 0.14, FUR, 'arm' + nm, n=5, thr=180, d=(sx * 1, 0.3, 0.0), seed=5 + sx)
        tufts(m, [sh.lerp(el, k) + V((sx * 0.16, 0.12, 0)) for k in (0.35, 0.65, 0.95)], 0.26, 0.13, FUR, 'arm' + nm, n=5, thr=180, d=(sx * 0.6, 0.5, -0.9), seed=8 + sx)
        tufts(m, [el.lerp(hd, k) + V((sx * 0.14, 0.14, 0)) for k in (0.2, 0.45, 0.7, 0.92)], 0.3, 0.13, FUR2, 'fore' + nm, n=5, thr=180, d=(sx * 0.5, 0.6, -1.0), seed=11 + sx)
        tufts(m, [r.hj[sx] + V((sx * 0.2, 0.1, 0.0)), r.hj[sx] + V((sx * 0.16, 0.22, 0.12)), r.hj[sx] + V((sx * 0.08, -0.2, -0.12))], 0.2, 0.11, FUR2, 'leg' + nm,
              d=(sx * 0.7, 0.2, -0.8), seed=14 + sx)
        # ice: knuckle blocks, shoulder crystals
        hc = r.hc[sx]; d2 = r.d2[sx]
        for k in (-1, 0, 1):
            m.box(hc + d2 * 0.16 + V((sx * 0.0 + k * 0.13, -0.16, -0.02)), (0.13, 0.13, 0.16), ICE if k else ICE2, 'fore' + nm, rot=(20 * k, 12, 15 * k), bevel=0.03, mat='gloss')
        for (dx, dy, dz, L, rr) in ((0.1, 0.1, 0.2, 0.34, 0.085), (0.24, 0.02, 0.12, 0.24, 0.07), (0.0, 0.22, 0.2, 0.26, 0.07)):
            p = sh + V((sx * dx, dy, dz))
            m.cone(p - V((0, 0, 0.06)), p + V((sx * (0.25 + dx), dy * 0.8, 1)).normalized() * L, rr, rr * 0.12, ICE2 if dx > 0.2 else ICE, 'arm' + nm, n=5, mat='gloss')
        claws(m, (r.an[sx].x + sx * 0.02, r.an[sx].y - 0.34, 0.06), (0, -1, 0), 'leg' + nm, n=3, L=0.1, r=0.04, col=ICE2, spread=0.5, curl=(0, 0, -0.1), off=0.0)
    for (x, y, z, L, rr) in ((-0.2, 0.42, 0.0, 0.3, 0.09), (0.12, 0.5, -0.12, 0.36, 0.1), (0.3, 0.36, -0.1, 0.24, 0.075)):
        p = S + V((x, y, z))
        m.cone(p - V((0, 0.08, 0.0)), p + V((x * 0.6, 1, 0.9)).normalized() * L, rr, rr * 0.12, ICE, 'chest', n=5, mat='gloss')
    walk(m, jaw='jaw', attack='slam', death='fall', fall_drop=Pc.z - 0.64, stride=22, lean=3, dur_move=0.95)
    override(m, 'attack', lambda t: {b: P(rot=(-150 * bump(t, 0.0, 0.3, 0.45) - 58 * bump(t, 0.3, 0.5, 1.0), sd * -10 * bump(t, 0.0, 0.3, 0.45), 0))
                                     for b, sd in (('armL', 1), ('armR', -1))})
    m.layer('attack', lambda t: {'body': P(loc=(0, 0, 0.144 * bump(t, 0.3, 0.5, 1.0))), 'legL': P(rot=(-22 * bump(t, 0.3, 0.5, 1.0), 0, 0)), 'legR': P(rot=(-22 * bump(t, 0.3, 0.5, 1.0), 0, 0))})
    m.layer('attack', lambda t: {'foreL': P(rot=(-35 * bump(t, 0, 0.3, 0.45), 0, 0)), 'foreR': P(rot=(-35 * bump(t, 0, 0.3, 0.45), 0, 0)),
                                 'chest': P(rot=(-12 * bump(t, 0, 0.3, 0.45) + 14 * bump(t, 0.3, 0.5, 1), 0, 0)), 'jaw': P(rot=(-22 * bump(t, 0.2, 0.5, 0.95), 0, 0))})
    m.layer('idle', lambda t: {'chest': P(rot=(2 * sn(t), 0, 0), s=(1 + 0.015 * sn(t), 1 + 0.02 * sn(t), 1)), 'jaw': P(rot=(-4 - 4 * sn(t), 0, 0)),
                               'foreL': P(rot=(3 * sn(t, 0.2), 0, 0)), 'foreR': P(rot=(3 * sn(t, 0.6), 0, 0))})
    m.layer('move', lambda t: {'chest': P(rot=(3 * sn(t * 2), 5 * sn(t), -5 * sn(t))), 'foreL': P(rot=(-10 * sn(t, 0.1), 0, 0)), 'foreR': P(rot=(-10 * sn(t, 0.6), 0, 0)),
                               'body': P(rot=(0, 3 * sn(t, 0.25), 0))})
    m.layer('hit', lambda t: {'jaw': P(rot=(-26 * bump(t, 0, 0.3, 1), 0, 0))})
    m.layer('death', lambda t: {'jaw': P(rot=(-20 * seg(t, 0.3, 0.7), 0, 0)), 'foreL': P(rot=(-25 * seg(t, 0.2, 0.6), 0, 0))})
    # it lands on its left side: the arm underneath swings out in front and its shoulder tucks into the chest, so the
    # body lies on the floor (left as it was, the huge shoulder sat 27 cm under it; lifted clear, the body hovered)
    override(m, 'death', lambda t: {'armL': P(rot=(-75 * seg(t, 0.12, 0.6), 0, -22 * seg(t, 0.12, 0.6)), loc=(-0.27 * seg(t, 0.12, 0.6), -0.06 * seg(t, 0.12, 0.6), 0))})


# ------------------------------------------------------------------ mon_imp
# Fire imp: pot belly, big head, horns, bat ears, a tail that ends in a flame, glowing cracks, and a giant lit match.

def flame(m, p, d, bone, s=1.0, outer='#ff9a22', inner='#ffe36a'):
    p, d = V(p), V(d).normalized()
    m.ball(p + d * 0.05 * s, 0.075 * s, C(outer), bone, mat='glow', sub=1)
    m.cone(p + d * 0.06 * s, p + d * 0.3 * s, 0.066 * s, 0.0, C(outer), bone, n=6, mat='glow')
    m.cone(p + d * 0.02 * s, p + d * 0.2 * s, 0.04 * s, 0.0, C(inner), bone, n=5, mat='glow')
    m.ball(p + d * 0.05 * s, 0.045 * s, C(inner), bone, mat='glow', sub=1)


@model('mon_imp', tris=4400, size=1.2)
def mon_imp(m):
    SK = C('#cb4a2c'); BEL = C('#f0a058'); DK = C('#621f1c'); HORN = C('#3a2a2e'); GLOW = '#ff9a22'
    m.keep_col(HORN)
    r = biped(m, H=1.0, hunch=10, y0=0.04, hip=0.29, hip_w=0.1, pelvis=(0.2, 0.17, 0.14), waist=(0.245, 0.225, 0.2), chest=(0.21, 0.18, 0.15),
              sh_w=0.225, sh_r=1.2, neck=0.0, neck_r=0.08, head=(0.24, 0.225, 0.2), head_fwd=0.03, arm_r=(0.066, 0.058, 0.052), hand=0.078,
              armR=dict(spread=42, swing=20, elbow=85, twist=18, ua=0.19, fa=0.19), armL=dict(spread=48, swing=10, elbow=55, twist=10, ua=0.19, fa=0.19),
              leg_r=(0.09, 0.075, 0.062), foot=(0.085, 0.16, 0.055), stance=1.6, knee=0.07, skin=SK, glove=DK, boot=DK, arm_fuse='arms')
    Hc, S, Cc, Pc, Wc, u = r.Hc, r.S, r.Cc, r.Pc, r.Wc, r.u
    m.paint(Wc + V((0, -0.2, -0.02)), (0.2, 0.14, 0.2), BEL, 0.9)
    m.paint(Hc + V((0, -0.2, -0.08)), (0.2, 0.12, 0.12), BEL, 0.55)
    for sx in (1, -1):
        m.paint(r.an[sx] + V((0, -0.06, 0)), (0.18, 0.26, 0.12), DK, 0.8)
        m.paint(r.hd[sx], 0.13, DK, 0.7)
    # face: glowing eyes and mouth, fangs, brow
    m.ell(Hc + V((0, -0.16, 0.085)), (0.21, 0.09, 0.05), SK, 'head', rot=(10, 0, 0))
    for sx in (1, -1):
        ceye(m, Hc + V((sx * 0.1, -0.2, 0.03)), 0.062, (sx * 0.2, -1, 0.3), 'head', glow='#ffe36a', lid=DK, lid_ang=sx * 26)
        m.ball(Hc + V((sx * 0.112, -0.258, 0.045)), (0.012, 0.012, 0.04), BLACK, 'head', sub=1)
    m.ball(Hc + V((0, -0.205, -0.085)), (0.13, 0.04, 0.045), C(GLOW), 'head', mat='glow', sub=1)
    m.teeth(Hc + V((-0.11, -0.235, -0.055)), Hc + V((0.11, -0.235, -0.055)), 5, 0.05, 0.022, (0, 0, -1), bone='head', jitter=0.4, arc=0.012)
    for sx in (1, -1):
        m.cone(Hc + V((sx * 0.085, -0.235, -0.12)), Hc + V((sx * 0.09, -0.245, -0.05)), 0.022, 0.0, TOOTH, 'head', n=5, mat='gloss')
        # horns
        m.tube([Hc + V((sx * 0.12, -0.02, 0.15)), Hc + V((sx * 0.2, -0.02, 0.27)), Hc + V((sx * 0.21, -0.06, 0.38)), Hc + V((sx * 0.15, -0.1, 0.43))],
               [0.062, 0.05, 0.032, 0.008], HORN, 'head', fuse=None, n=6, sub=2)
        # bat ears on their own bones
        eb = m.bone('ear' + ('L' if sx > 0 else 'R'), Hc + V((sx * 0.22, 0.02, 0.02)), 'head')
        e0 = Hc + V((sx * 0.2, 0.02, 0.0))
        m.fin([e0 + V((0, 0, 0.1)), e0 + V((sx * 0.34, 0.06, 0.26)), e0 + V((sx * 0.27, 0.05, 0.08)), e0 + V((sx * 0.3, 0.06, -0.06)), e0 + V((sx * 0.17, 0.03, -0.02)),
               e0 + V((sx * 0.12, 0.02, -0.12)), e0 + V((0, 0, -0.08))][::sx], 0.035, SK, eb)
        m.fin([e0 + V((sx * 0.03, -0.022, 0.06)), e0 + V((sx * 0.26, 0.035, 0.19)), e0 + V((sx * 0.2, 0.025, 0.05)), e0 + V((sx * 0.1, 0.0, -0.04))][::sx], 0.012, BEL, eb)
    # cracks
    bf = lambda x, z: Wc + V((x, -0.225 * math.sqrt(max(0.05, 1 - (x / 0.245) ** 2 - (z / 0.2) ** 2)) - 0.004, z))
    crack = [(-0.07, 0.11), (-0.01, 0.05), (-0.06, -0.01), (0.02, -0.07), (-0.01, -0.13)]
    for (x0, z0), (x1, z1) in zip(crack[:-1], crack[1:]):
        a, b = bf(x0, z0), bf(x1, z1)
        m.box((a + b) / 2, ((b - a).length + 0.01, 0.014, 0.022), C(GLOW), 'body', rot=(0, -math.degrees(math.atan2(b.z - a.z, b.x - a.x)), 0), mat='glow')
    a, b = bf(-0.01, 0.05), bf(0.07, 0.07)
    m.box((a + b) / 2, ((b - a).length, 0.014, 0.018), C(GLOW), 'body', rot=(0, -math.degrees(math.atan2(b.z - a.z, b.x - a.x)), 0), mat='glow')
    m.box(Hc + V((0.08, -0.17, 0.155)), (0.1, 0.014, 0.02), C(GLOW), 'head', rot=(40, 30, 0), mat='glow')
    # tail with a flame tip
    t0 = Pc + V((0, 0.13, -0.02))
    pts = [t0, t0 + V((0, 0.22, -0.1)), t0 + V((0.04, 0.42, -0.04)), t0 + V((0.09, 0.52, 0.16)), t0 + V((0.08, 0.5, 0.34))]
    m.bone('tail1', pts[0], 'body'); m.bone('tail2', pts[2], 'tail1'); m.bone('tail3', pts[3], 'tail2')
    m.tube(pts, [0.07, 0.058, 0.048, 0.04, 0.034], SK, bones=['tail1', 'tail1', 'tail2', 'tail3'], fuse='a')
    m.bone('flame', pts[4], 'tail3')
    flame(m, pts[4] - V((0, 0, 0.03)), (0, -0.1, 1), 'flame', 1.0)
    m.spikes([Pc + u * r.T * k + V((0, 0.2 - 0.06 * k, 0.0)) for k in (0.25, 0.6, 0.95)], 0.07, 0.04, (0, 1, 0.5), HORN, 'body', n=4)
    m.tint = 0.0                                     # props from here: a variant's tint leaves them alone
    # giant match
    g = Fr(r.hc[-1], (22, 0, -14))
    m.box(g.p(0, 0, 0.22), (0.045, 0.045, 0.82), C('#e2c184'), 'armR', rot=g.r(), bevel=0.008)
    m.ball(g.p(0, 0, 0.66), (0.065, 0.065, 0.085), C('#8c2a22'), 'armR', sub=1, rot=g.r())
    m.bone('mflame', g.p(0, 0, 0.7), 'armR')
    flame(m, g.p(0, 0, 0.7), g.d(0, 0, 1) + V((0, 0, 0.5)), 'mflame', 0.8)
    m.tint = None
    walk(m, tail=['tail1', 'tail2', 'tail3'], attack='cast', death='back', fall_drop=Pc.z - 0.2, stride=34, dur_move=0.5)
    flick = lambda t: {'flame': P(s=(1 + 0.12 * sn(t * 5), 1 + 0.12 * sn(t * 5), 1 + 0.3 * sn(t * 5, 0.3)), rot=(0, 8 * sn(t * 3), 0)),
                       'mflame': P(s=(1 + 0.12 * sn(t * 4, 0.5), 1 + 0.12 * sn(t * 4, 0.5), 1 + 0.3 * sn(t * 4, 0.1)))}
    ears = lambda t, a, f=1.0: {'earL': P(rot=(0, a * sn(t * f), a * 0.6 * sn(t * f, 0.2))), 'earR': P(rot=(0, -a * sn(t * f), -a * 0.6 * sn(t * f, 0.2)))}
    m.layer('idle', lambda t: merge(flick(t), ears(t, 7), {'body': P(loc=(0, 0, 0.012 * sn(t * 2)))}))
    m.layer('move', lambda t: merge(flick(t), ears(t, 14, 2)))
    m.layer('attack', lambda t: merge(flick(t), ears(t, 10, 2), {'flame': P(s=1 + 0.9 * bump(t, 0.25, 0.5, 0.95)), 'mflame': P(s=1 + 1.4 * bump(t, 0.25, 0.5, 0.95))}))
    m.layer('hit', lambda t: merge(flick(t), {'earL': P(rot=(0, 30 * bump(t, 0, 0.3, 1), 0)), 'earR': P(rot=(0, -30 * bump(t, 0, 0.3, 1), 0))}))
    m.layer('death', lambda t: {'flame': P(s=max(0.02, 1 - seg(t, 0.35, 0.9))), 'mflame': P(s=max(0.02, 1 - seg(t, 0.3, 0.8))),
                                'earL': P(rot=(0, 25 * seg(t, 0.2, 0.6), 0)), 'earR': P(rot=(0, -25 * seg(t, 0.2, 0.6), 0))})
    m.layer('death', lambda t: {'tail1': P(rot=(-92 * seg(t, 0.15, 0.6), 0, 0)), 'tail2': P(rot=(70 * seg(t, 0.15, 0.6), 0, 0)), 'tail3': P(rot=(50 * seg(t, 0.15, 0.6), 0, 0))})


# ------------------------------------------------------------------ mon_gremlin
# Knee-high gear gremlin: an abacus where its belly should be, huge ears, glowing goggles, a cog turning on its
# back, a wrench as long as it is tall.

@model('mon_gremlin', tris=4600, size=0.85)
def mon_gremlin(m):
    SK = C('#3fa898'); BEL = C('#9adcc0'); DK = C('#1f5c5a'); WD = C('#9c6a36'); WD2 = C('#6e4826'); LENS = '#e8ff7a'
    r = biped(m, H=0.74, hunch=6, y0=0.03, hip=0.25, hip_w=0.085, pelvis=(0.15, 0.12, 0.09), waist=(0.15, 0.125, 0.13), chest=(0.16, 0.12, 0.1),
              sh_w=0.2, sh_r=1.2, neck=0.0, neck_r=0.06, head=(0.21, 0.185, 0.155), head_fwd=0.02, arm_r=(0.046, 0.04, 0.038), hand=0.06,
              armR=dict(spread=40, swing=20, elbow=85, twist=15, ua=0.14, fa=0.14), armL=dict(spread=50, swing=5, elbow=40, ua=0.14, fa=0.14),
              leg_r=(0.058, 0.05, 0.045), foot=(0.08, 0.14, 0.045), stance=1.7, knee=0.04, skin=SK, glove=DK, boot=DK, arm_fuse='arms')
    Hc, S, Cc, Pc, Wc, u = r.Hc, r.S, r.Cc, r.Pc, r.Wc, r.u
    m.voxel = 0.012
    for sx in (1, -1):
        m.paint(r.an[sx] + V((0, -0.05, 0)), (0.16, 0.22, 0.09), DK, 0.8)
        m.paint(r.hd[sx], 0.1, DK, 0.7)
    m.paint(Hc + V((0, -0.17, -0.07)), (0.19, 0.1, 0.09), BEL, 0.7)
    # abacus belly
    ab = Fr(Wc + V((0, -0.115, 0.02)), (6, 0, 0))
    W, Hh, D, t = 0.4, 0.31, 0.1, 0.045
    m.box(ab.p(0, 0.03, 0), (W - 0.04, 0.03, Hh - 0.04), C('#2a2430'), 'body', rot=ab.r())
    for sz in (1, -1):
        m.box(ab.p(0, 0, sz * (Hh - t) / 2), (W, D, t), WD, 'body', rot=ab.r(), bevel=0.014)
    for sx in (1, -1):
        m.box(ab.p(sx * (W - t) / 2, 0, 0), (t, D + 0.01, Hh + 0.01), WD2, 'body', rot=ab.r(), bevel=0.014)
    cols = (C('#e2452e'), C('#f2c230'), C('#4a8fe0'))
    for row in range(3):
        z = (1 - row) * 0.075
        m.cyl(ab.p(-W / 2 + 0.03, -0.01, z), ab.p(W / 2 - 0.03, -0.01, z), 0.009, BRASS, 'body', n=5, mat='metal')
        for x in ((-0.12, -0.075, 0.04, 0.085, 0.13), (-0.13, 0.0, 0.045, 0.09, 0.135), (-0.13, -0.085, -0.04, 0.08, 0.125))[row]:
            m.lathe([(0, -0.02), (0.036, 0), (0, 0.02)], cols[row], 'body', base=ab.p(x, -0.01, z), axis=ab.d(1, 0, 0), n=7, mat='gloss', thr=30)
    # head: ears, goggles, grin, nose
    for sx in (1, -1):
        eb = m.bone('ear' + ('L' if sx > 0 else 'R'), Hc + V((sx * 0.19, 0.02, 0.02)), 'head')
        e0 = Hc + V((sx * 0.17, 0.02, 0.0))
        m.fin([e0 + V((0, 0, 0.08)), e0 + V((sx * 0.2, 0.03, 0.2)), e0 + V((sx * 0.36, 0.07, 0.22)), e0 + V((sx * 0.26, 0.05, 0.08)), e0 + V((sx * 0.14, 0.02, -0.04)),
               e0 + V((0, 0, -0.07))][::sx], 0.035, SK, eb)
        m.fin([e0 + V((sx * 0.04, -0.022, 0.05)), e0 + V((sx * 0.2, 0.01, 0.16)), e0 + V((sx * 0.29, 0.035, 0.18)), e0 + V((sx * 0.14, 0.0, 0.01))][::sx], 0.012, BEL, eb)
        gc = Hc + V((sx * 0.092, -0.168, 0.04))
        gd = V((sx * 0.18, -1, 0.2)).normalized()
        m.torus(gc, 0.07, 0.022, BRASS, 'head', rot=basis(gd), mat='metal', n=10, m=5)
        m.ball(gc + gd * 0.004, (0.062, 0.062, 0.03), C(LENS), 'head', mat='glow', sub=1, rot=basis(gd))
        m.ball(gc + gd * 0.03 + V((sx * -0.012, 0, -0.008)), 0.022, BLACK, 'head', sub=1)
    band(m, Hc + V((0, 0.01, 0.045)), (0, 0.1, 1), 0.213, 0.19, 0.04, WD2, 'head', n=12)
    m.cone(Hc + V((0, -0.17, -0.02)), Hc + V((0, -0.27, -0.035)), 0.035, 0.008, DK, 'head', n=6)
    m.ball(Hc + V((0, -0.165, -0.085)), (0.115, 0.03, 0.028), C('#143432'), 'head', sub=1)
    m.teeth(Hc + V((-0.09, -0.19, -0.07)), Hc + V((0.09, -0.19, -0.07)), 6, 0.035, 0.016, (0, -0.1, -1), bone='head', jitter=0.3, arc=0.012)
    tufts(m, [Hc + V((x, 0.0, 0.15)) for x in (-0.03, 0.03)], 0.09, 0.022, DK, 'head', d=(0, 0.3, 1), seed=2)
    # cog on its back
    cf = Fr(S + V((0, 0.3, -0.07)), (62, 0, 0))            # the cog lies back like a shell: its axle is the frame's y
    m.bone('cog', cf.o, 'body')
    m.cyl(S + V((0, 0.06, -0.12)), cf.p(0, 0.05, 0), 0.04, WD2, 'cog', n=6)
    m.cyl(cf.p(0, -0.03, 0), cf.p(0, 0.03, 0), 0.19, C('#e2ae3c'), 'cog', n=12, mat='metal')
    m.cyl(cf.p(0, -0.035, 0), cf.p(0, 0.035, 0), 0.13, C('#b8842c'), 'cog', n=12, mat='metal')
    m.cyl(cf.p(0, -0.04, 0), cf.p(0, 0.055, 0), 0.06, WD2, 'cog', n=8)
    for k in range(8):
        a = math.tau * k / 8
        m.box(cf.p(0.225 * math.cos(a), 0, -0.225 * math.sin(a)), (0.11, 0.06, 0.09), C('#e2ae3c'), 'cog', rot=cf.r((0, math.degrees(a), 0)), bevel=0.008, mat='metal')

    def turn(deg):          # pose that turns the cog about its tilted axle
        e = (cf.R @ Matrix.Rotation(rad(deg), 3, 'Y') @ cf.R.inverted()).to_euler('XYZ')
        return {'cog': P(rot=(math.degrees(e.x), math.degrees(e.y), math.degrees(e.z)))}
    # wrench
    g = Fr(r.hc[-1], (24, 0, -16))
    m.box(g.p(0, 0, 0.18), (0.022, 0.045, 0.56), C('#aeb6be'), 'armR', rot=g.r(), bevel=0.008, mat='metal')
    m.box(g.p(0, 0, 0.48), (0.03, 0.15, 0.06), C('#aeb6be'), 'armR', rot=g.r(), bevel=0.01, mat='metal')
    for sy in (1, -1):
        m.box(g.p(0, sy * 0.058, 0.54), (0.03, 0.045, 0.1), C('#aeb6be'), 'armR', rot=g.r((sy * -8, 0, 0)), bevel=0.01, mat='metal')
    m.ball(g.p(0, 0, -0.11), 0.035, C('#aeb6be'), 'armR', sub=1, mat='metal')
    walk(m, strike=28, attack='swipe', death='back', fall_drop=Pc.z - 0.14, stride=36, dur_move=0.42, speed=1.3)
    spin = lambda t, n=1: turn(360 * n * t)
    ears = lambda t, a, f=1.0: {'earL': P(rot=(0, a * sn(t * f), a * 0.5 * sn(t * f, 0.2))), 'earR': P(rot=(0, -a * sn(t * f), -a * 0.5 * sn(t * f, 0.2)))}
    m.layer('idle', lambda t: merge(spin(t), ears(t, 8, 2), {'head': P(rot=(0, 6 * sn(t * 2, 0.1), 0))}))
    m.layer('move', lambda t: merge(spin(t), ears(t, 16, 2)))
    m.layer('attack', lambda t: merge(spin(t, 2), ears(t, 12, 2)))
    m.layer('hit', lambda t: merge(spin(t, -1), {'earL': P(rot=(0, 30 * bump(t, 0, 0.3, 1), 0)), 'earR': P(rot=(0, -30 * bump(t, 0, 0.3, 1), 0))}))
    def cog_off(t):         # the cog works loose, rolls clear and settles flat beside the body
        a = seg(t, 0.3, 0.75)
        e = (Matrix.Rotation(rad(-62 * a), 3, 'X') @ cf.R @ Matrix.Rotation(rad(540 * ease(min(1.0, t * 1.4))), 3, 'Y') @ cf.R.inverted()).to_euler('XYZ')
        return {'cog': P(loc=(0.5 * a, -0.2 * a, 0.12 * a), rot=(math.degrees(e.x), math.degrees(e.y), math.degrees(e.z))),
                'earL': P(rot=(0, 30 * seg(t, 0.2, 0.6), 0)), 'earR': P(rot=(0, -30 * seg(t, 0.2, 0.6), 0))}
    m.layer('death', cog_off)
