"""Beasts, bugs and birds: wolf, boar, crow, bat, spider, wasp, crab, eel, drake, lost umbrellas (see monsters.py).

Everything is read by a far, 44 degree orthographic camera, so each model is built from a few big shapes
with one loud feature (the wolf's head and ruff, the crab's claw, the eel's lantern ...).
"""
import math
from monlib_a import *

# ------------------------------------------------------------------ helpers

def limb(m, pts, radii, col, bone, n=6, mat='matte', thr=180):
    """Crisp jointed tube through pts (hard knees, no fusing): insect legs, ribs, stalks."""
    return m.tube(pts, radii, col, bone, fuse=None, mat=mat, n=n, sub=1, thr=thr)


def flat_cone(m, base, tip, r, col, bone, flat=0.4, n=6, mat='matte', spin=0):
    """Flattened cone (ears, feathers, plates). spin=90 turns the flat side."""
    L = (V(tip) - V(base)).length
    return m.lathe([(0, 0), (r, 0), (r * 0.72, L * 0.45), (0, L)], col, bone, base=base, axis=V(tip) - V(base), n=n, mat=mat,
                   rot=(0, 0, spin), scale=(1, flat, 1), thr=60)


def feather(m, base, tip, r, col, bone, flat=0.22, spin=0, n=6):
    """Blade feather: broad to near the end, then a blunt tip."""
    L = (V(tip) - V(base)).length
    return m.lathe([(0, 0), (r * 0.55, 0), (r, L * 0.4), (r * 0.92, L * 0.78), (r * 0.5, L * 0.95), (0, L)], col, bone, base=base, axis=V(tip) - V(base), n=n,
                   rot=(0, 0, spin), scale=(1, flat, 1), thr=60)


def repose(m, bones, pivot, rot):
    """Rotate everything bound to `bones` (pieces and bone pivots) round a point: tilt a finished head."""
    R = Euler([math.radians(a) for a in rot], 'XYZ').to_matrix(); pv = V(pivot)
    for pc in m.pieces:
        if pc['bone'] in bones:
            pc['v'] = [pv + R @ (v - pv) for v in pc['v']]
    for b in bones:
        h, par = m.bones[b]
        m.bones[b] = (pv + R @ (h - pv), par)


def rescale(m, s):
    """Scale everything built so far about the origin (call before animate)."""
    for pc in m.pieces:
        pc['v'] = [v * s for v in pc['v']]
    for b, (h, par) in list(m.bones.items()):
        m.bones[b] = (h * s, par)
    m.paints = [(p[0] * s, p[1] * s) + tuple(p[2:]) for p in m.paints]


def brow(m, c, r, d, col, bone, ang=0, w=2.3):
    """Soft angry brow over an eye at c (radius r) looking along d. ang rolls it round d (deg)."""
    c, f = V(c), V(d).normalized()
    sd = f.cross(Vector((0, 0, 1))).normalized(); u = sd.cross(f)
    M = Matrix.Rotation(math.radians(ang), 3, f) @ Matrix((sd, f, u)).transposed()
    m.box(c + u * r * 0.85 + f * r * 0.25, (r * w, r * 1.6, r * 0.7), col, bone, rot=M, bevel=r * 0.22)


def geye(m, c, r, d, bone, glow, lid=None, ang=0):
    """Glowing eye with an optional soft brow."""
    m.eye(c, r, d, bone, glow=glow)
    if lid is not None:
        brow(m, c, r, d, lid, bone, ang)


def scuttle(legs, amp=20, lift=16, f=1):
    """Leg cycle for legs that stick out sideways. legs: [(bone, side +1 left / -1 right, phase)]."""
    def fn(t):
        p = {}
        for b, sd, ph in legs:
            fw = sn(t * f, ph)
            up = max(0.0, sn(t * f, ph + 0.25))
            p[b] = P(rot=(0, -sd * lift * up, -sd * amp * fw))
        return p
    return fn


def jaw_layers(m, jaw, open_=32, pant=5, close=-6):
    """Lower jaw hinged at the back: + rx drops the chin."""
    m.layer('idle', lambda t: {jaw: P(rot=(pant * (0.5 + 0.5 * sn(t * 2)), 0, 0))})
    m.layer('move', lambda t: {jaw: P(rot=(pant * (0.5 + 0.5 * sn(t * 2)), 0, 0))})
    m.layer('attack', lambda t: {jaw: P(rot=(open_ * bump(t, 0.0, 0.32, 0.5) + close * bump(t, 0.45, 0.52, 0.7) + open_ * 0.35 * bump(t, 0.6, 0.75, 1.0), 0, 0))})
    m.layer('hit', lambda t: {jaw: P(rot=(open_ * 0.6 * bump(t, 0, 0.3, 1), 0, 0))})
    m.layer('death', lambda t: {jaw: P(rot=(open_ * 0.7 * seg(t, 0.0, 0.3), 0, 0))})


QUAD = [('legFL', 0), ('legFR', 0.5), ('legBL', 0.5), ('legBR', 0)]


# ------------------------------------------------------------------ mon_wolf
# Lean, deep-chested, all ruff and jaw, and wearing the butcher's best sausages like a scarf: it robbed the
# counter once and has had a reputation to keep up ever since. Neutral warm grey, so the game can tint it.

@beast('mon_wolf', tris=8900, size=1.2)
def mon_wolf(m):
    FUR = C('#94897d'); PALE = C('#e0d5c0'); RUFF = C('#b5a895'); DARK = C('#4b4441'); MOUTH = C('#a02a38'); NOSE = C('#1d1b20'); CLAW = C('#cfc4a8')
    SAUS = C('#c4502e')
    m.keep_col(MOUTH, NOSE)
    m.bone('body', (0, 0.26, 0.72)); m.bone('chest', (0, -0.02, 0.76), 'body'); m.bone('neck', (0, -0.26, 0.86), 'chest'); m.bone('head', (0, -0.46, 0.97), 'neck')
    m.bone('jaw', (0, -0.6, 0.9), 'head'); m.bone('lids', (0, -0.76, 1.06), 'head')
    m.bone('earL', (0.13, -0.5, 1.12), 'head'); m.bone('earR', (-0.13, -0.5, 1.12), 'head')
    TL = [(0, 0.6, 0.78), (0, 0.78, 0.77), (0, 0.98, 0.68), (0, 1.16, 0.56), (0, 1.28, 0.5)]
    m.bone('tail1', TL[0], 'body'); m.bone('tail2', TL[1], 'tail1'); m.bone('tail3', TL[2], 'tail2')
    # ---- trunk
    m.ell((0, -0.2, 0.68), (0.225, 0.3, 0.285), FUR, 'chest', mat='fur', sub=3)       # keel of the chest
    m.ell((0, -0.1, 0.83), (0.18, 0.26, 0.17), FUR, 'chest', mat='fur')               # withers
    m.ell((0, 0.16, 0.725), (0.155, 0.27, 0.165), FUR, 'body', mat='fur')             # waist
    m.ell((0, 0.4, 0.73), (0.185, 0.24, 0.19), FUR, 'body', mat='fur')
    m.cap((0, -0.24, 0.84), (0, -0.52, 0.98), 0.2, 0.165, FUR, 'neck', mat='fur')
    # ---- head: broad skull, long square muzzle, brows
    m.ell((0, -0.57, 1.02), (0.2, 0.2, 0.165), FUR, 'head', mat='fur', sub=3)
    m.cap((0, -0.7, 0.985), (0, -0.96, 0.955), 0.122, 0.082, FUR, 'head', mat='fur')
    m.ell((0, -0.96, 0.965), (0.078, 0.075, 0.066), FUR, 'head', mat='fur')
    for sx in (1, -1):
        m.ell((sx * 0.09, -0.69, 1.105), (0.085, 0.085, 0.045), FUR, 'head', mat='fur', rot=(20, sx * 16, 0))
        m.ell((sx * 0.055, -0.93, 0.925), (0.05, 0.09, 0.05), PALE, 'head', mat='fur')          # lips
        m.ell((sx * 0.15, -0.55, 0.94), (0.09, 0.12, 0.11), RUFF, 'head', mat='fur')
    m.cap((0, -0.6, 0.875), (0, -0.89, 0.8), 0.085, 0.052, FUR, 'jaw', mat='fur')
    # ---- legs
    for sx, f, b in ((1, 'legFL', 'legBL'), (-1, 'legFR', 'legBR')):
        x = sx * 0.165
        m.leg(f, (x * 0.9, -0.2, 0.66), (x * 1.08, -0.08, 0.43), (x * 1.05, -0.23, 0.115), 'chest')
        m.leg(b, (x * 0.8, 0.42, 0.7), (x * 1.1, 0.27, 0.49), (x * 1.05, 0.54, 0.29), 'body')
        m.ell((x * 0.98, -0.16, 0.56), (0.085, 0.135, 0.17), FUR, f, mat='fur', rot=(-24, 0, 0))
        m.cap((x * 1.08, -0.09, 0.43), (x * 1.05, -0.22, 0.13), 0.062, 0.042, FUR, f + '2', mat='fur')
        m.cap((x * 1.05, -0.23, 0.12), (x * 1.05, -0.27, 0.06), 0.045, 0.05, FUR, f + '3', mat='fur')
        m.ell((x * 0.98, 0.36, 0.6), (0.095, 0.165, 0.185), FUR, b, mat='fur', rot=(24, 0, 0))
        m.cap((x * 1.1, 0.3, 0.48), (x * 1.05, 0.52, 0.3), 0.078, 0.042, FUR, b + '2', mat='fur')
        m.cap((x * 1.05, 0.54, 0.28), (x * 1.05, 0.46, 0.07), 0.04, 0.042, FUR, b + '3', mat='fur')
        for nm, y in ((f + '3', -0.34), (b + '3', 0.39)):
            m.ell((x * 1.05, y + 0.03, 0.048), (0.072, 0.09, 0.045), DARK, nm, mat='fur')
            for k in (-1, 0, 1):
                m.ell((x * 1.05 + k * 0.042, y - 0.045 + 0.012 * abs(k), 0.036), (0.029, 0.045, 0.032), DARK, nm, mat='fur')
                m.claw((x * 1.05 + k * 0.044, y - 0.08 + 0.012 * abs(k), 0.036), (k * 0.12, -1, -0.12), 0.055, 0.015, nm, col=CLAW, n=4)
    # ---- tail
    m.tube(TL, [0.07, 0.1, 0.115, 0.085, 0.03], FUR, bones=['tail1', 'tail2', 'tail3', 'tail3'], mat='fur')
    m.fuse_tris = {'a': 3300}
    # ---- paint: dark cape from brow to tail, pale throat, belly, socks
    m.paint((0, 0.12, 0.98), (0.2, 0.72, 0.2), DARK, 0.95, 0.3)
    m.paint((0, -0.42, 1.16), (0.13, 0.3, 0.13), DARK, 0.8, 0.3)
    m.paint((0, -0.86, 1.07), (0.07, 0.24, 0.08), DARK, 0.85, 0.4)
    m.paint((0, 0.9, 0.86), (0.13, 0.32, 0.17), DARK, 0.85)
    m.paint((0, 1.24, 0.5), (0.18, 0.16, 0.16), PALE, 0.95)
    m.paint((0, 0.05, 0.47), (0.24, 0.55, 0.17), PALE, 0.9)
    m.paint((0, -0.45, 0.62), (0.22, 0.22, 0.26), PALE, 0.95)
    m.paint((0, -0.78, 0.8), (0.13, 0.3, 0.1), PALE, 0.95)
    for sx in (1, -1):
        m.paint((sx * 0.17, -0.74, 0.95), (0.08, 0.16, 0.08), PALE, 0.7)
        m.paint((sx * 0.1, -0.76, 1.115), (0.05, 0.05, 0.03), PALE, 0.8)          # the pale brow spots
        for y in (-0.27, 0.47):
            m.paint((sx * 0.175, y, 0.06), (0.11, 0.18, 0.2), DARK, 0.85)

    # ---- coat
    def flow(p, n):
        s = 1 if p.x > 0 else -1
        if p.y > 0.62:
            return Vector((n.x * 0.25, 1.0, -0.45 + n.z * 0.2))
        return Vector((s * 0.12, 1.0, -0.6 * abs(n.x) - 0.1))

    def region(p, n):
        if p.z < 0.44 or p.y < -0.56 or (n.z < -0.6 and p.y < 0.6):
            return 0
        if p.y > 0.66:
            return 1.25
        if p.y < -0.3:
            return 0 if p.z > 1.0 and p.y < -0.42 else 0.9
        return 0.9 if p.y < 0.12 else 0.72
    m.coat(region, flow, L=0.21, W=0.04, H=0.03, gap=0.092, lift=0.14, curl=0.1, tone=(0.55, 1.0, 1.42), bend=0.3, jit=0.14, soft=0.78)
    # the ruff: two collars of long pointed locks, swept back, darker on top, pale at the throat
    for ring, (cy, cz, rx, rz, L, n, b) in enumerate(((-0.33, 0.85, 0.205, 0.225, 0.3, 17, 'neck'), (-0.47, 0.94, 0.19, 0.18, 0.25, 15, 'neck'))):
        for k in range(n):
            a = math.tau * (k + 0.5 * ring) / n
            ca, sa = math.cos(a), math.sin(a)                      # a = 0: straight up
            c = mix(DARK, RUFF, smooth01((1 - ca) / 0.7)); c = mix(c, PALE, smooth01((-ca - 0.1) / 0.6))
            j = 1 + 0.2 * noise.noise(Vector((k * 1.7, ring * 3.1, 0.3)))
            out = V((sa, 0, ca))
            m.shard((sa * rx, cy, cz + ca * rz), out * (0.62 + 0.1 * ca) + V((0, 0.78, -0.22)), out, L * j, 0.052, 0.034, 'lock', (dark(c, 0.55), c, mix(light(c, 0.22), c, 0.2)), b, curl=0.18, bend=0.25 * math.sin(k * 2.3),
                    soft=0.7, closed=True)
    for sx in (1, -1):
        for (y, z, dx, dz, L) in ((-0.52, 1.0, 0.75, 0.1, 0.19), (-0.55, 0.94, 0.8, -0.2, 0.2), (-0.58, 0.88, 0.7, -0.5, 0.17)):        # cheeks
            m.shard((sx * 0.185, y, z), (sx * dx, 0.55, dz), (sx * 0.4, -0.6, 0.4), L, 0.05, 0.03, 'lock', (RUFF, mix(RUFF, PALE, 0.5), PALE), 'head', closed=True, soft=0.6)
        # elbows and hocks
        for (x, y, z, b, L) in ((0.18, -0.04, 0.45, 'legFL2', 0.13), (0.178, -0.09, 0.36, 'legFL2', 0.11), (0.175, 0.53, 0.38, 'legBL2', 0.15), (0.18, 0.44, 0.44, 'legBL2', 0.15)):
            m.shard((sx * x, y, z), (sx * 0.12, 0.7, -0.75), (sx * 0.3, 1, 0.2), L, 0.034, 0.02, 'lock', (dark(FUR, 0.6), FUR, PALE), b if sx > 0 else b.replace('L2', 'R2'), closed=True)
        # ---- ears
        eb = 'earL' if sx > 0 else 'earR'
        for r_, (L, W, off, col) in enumerate(((0.27, 0.088, 0.0, (FUR, DARK, DARK)), (0.215, 0.058, -0.018, (C('#a86a5c'), C('#c98d7c'), PALE)))):
            m.shard((sx * 0.13, -0.525 + off, 1.09), (sx * 0.3, 0.06, 1), (0, -1 if r_ else 1, 0.1) if r_ else (0, 1, 0.2), L, W, 0.03 if not r_ else 0.006, 'tuft', col, eb, closed=not r_, soft=0.3, tint=0.0 if r_ else None, curl=0.0)
        m.shard((sx * 0.1, -0.55, 1.1), (sx * 0.1, 0.0, 1), (0, -1, 0.2), 0.12, 0.028, 0.012, 'lock', (FUR, PALE, PALE), eb, closed=True)
        # ---- eyes, teeth
        m.orb((sx * 0.104, -0.735, 1.062), 0.05, (sx * 0.5, -1, 0.42), 'head', iris='#ffc02e', white=C('#33231c'), pupil=0.34, iris_r=1.0, glow=True, lid=DARK, lid_open=30, lid_tilt=24, lidbone='lids', n=9)
        m.claw((sx * 0.052, -0.985, 0.915), (sx * 0.05, -0.05, -1), 0.125, 0.023, 'head', curve=-0.2, up=(0, -1, 0))
        m.claw((sx * 0.045, -0.9, 0.82), (sx * 0.05, -0.2, 1), 0.085, 0.019, 'jaw', curve=0.2, up=(0, -1, 0))
        for k in range(3):
            m.claw((sx * (0.07 + 0.01 * k), -0.9 + 0.075 * k, 0.905), (0, 0, -1), 0.052 - 0.006 * k, 0.018, 'head', n=4, curve=0.1)
            m.claw((sx * (0.055 + 0.008 * k), -0.84 + 0.07 * k, 0.845 + 0.018 * k), (0, 0, 1), 0.04, 0.015, 'jaw', n=4, curve=0.1)
    m.ell((0, -1.035, 0.995), (0.045, 0.036, 0.034), NOSE, 'head', fuse=None, mat='gloss')
    m.ell((0, -0.74, 0.872), (0.07, 0.17, 0.022), MOUTH, 'jaw', rot=(-15, 0, 0), fuse=None, mat='gloss')
    m.ctube([(0.01, -0.68, 0.895), (0.012, -0.84, 0.86), (0.03, -0.955, 0.835), (0.045, -1.0, 0.775)], [0.032, 0.042, 0.04, 0.02], [MOUTH, C('#e0707a'), C('#ec8a8e'), C('#e0707a')], 'jaw', squash=(1.0, 0.3), n=7, sub=2, mat='gloss', tint=0.0)
    # ---- the sausages: once round the neck, the end over the shoulder
    with m.keep():
        def link(a, b, bone, r=0.036):
            a, b = V(a), V(b); mid = a.lerp(b, 0.5) + V((0, 0, -0.012))
            m.ctube([a, a.lerp(mid, 0.45), mid, b.lerp(mid, 0.45), b], [0.012, r * 0.96, r, r * 0.96, 0.012], [dark(SAUS, 0.6), SAUS, light(SAUS, 0.12), SAUS, dark(SAUS, 0.6)], bone, n=7, sub=1, mat='gloss')
        R = []
        for k in range(8):
            a = math.radians(-150 + 300 * k / 7)
            R.append((math.sin(a) * 0.315, -0.42 + 0.1 * math.cos(a), 0.9 + math.cos(a) * 0.31))
        for k in range(7):
            link(R[k], R[k + 1], 'neck', 0.056)
        link(R[0], (-0.02, -0.52, 0.64), 'neck', 0.052); link(R[7], (0.06, -0.51, 0.62), 'neck', 0.052)
        m.ball((0.02, -0.53, 0.64), 0.034, dark(SAUS, 0.75), 'neck', sub=1, mat='gloss')
        m.bone('saus1', (0.06, -0.5, 0.62), 'neck'); m.bone('saus2', (0.12, -0.48, 0.47), 'saus1')
        link((0.05, -0.52, 0.63), (0.12, -0.49, 0.47), 'saus1', 0.054); link((0.12, -0.49, 0.47), (0.14, -0.48, 0.32), 'saus2', 0.054)
        link((-0.01, -0.52, 0.63), (-0.09, -0.5, 0.49), 'saus1', 0.054)
    m.scale_all(0.86)
    k_ = 0.86
    # ---------------------------------------------------------------- motion
    F, H = [('legFL', 0.0), ('legFR', 0.14)], [('legBL', 0.56), ('legBR', 0.68)]
    for i in range(3):
        m.spring('tail%d' % (i + 1), V(TL[i + 1]) * k_, f=2.3, damp=0.3, limit=50)
    m.spring('saus1', V((0.12, -0.48, 0.47)) * k_, f=2.6, damp=0.18, limit=60); m.spring('saus2', V((0.14, -0.48, 0.32)) * k_, f=2.2, damp=0.18, limit=60)
    for b, sx in (('earL', 1), ('earR', -1)):
        m.spring(b, V((sx * 0.21, -0.5, 1.36)) * k_, f=7, damp=0.25, limit=35, gain=0.7)
    FA, HA = (0.09 * k_, 0.1 * k_), (0.12 * k_, 0.27 * k_)
    hang = lambda a: {'tail1': P(rot=(a, 0, 0))}

    def idle(t):            # breathes, sweeps the head low and sniffs, then looks up at you
        br = sn(t * 2); lo = pulse(t, 0.1, 0.24, 0.42, 0.55); look = pulse(t, 0.58, 0.64, 0.86, 0.94)
        return merge({'body': P(loc=(0, 0, 0.006 * br)), 'chest': P(rot=(4 * lo - 1.2 * br, 0, 0), s=(1 + 0.02 * br, 1, 1 + 0.015 * br)), 'neck': P(rot=(26 * lo - 5 * look, 0, 9 * lo - 12 * look)),
                      'head': P(rot=(-4 * lo + 2 * sn(t * 16) * lo, 5 * look, 7 * lo - 12 * look)), 'jaw': P(rot=(3 + 5 * (0.5 + 0.5 * sn(t * 8)) * (1 - lo) - 8 * lo, 0, 0)),
                      'earL': P(rot=(0, 10 * bump(t, 0.56, 0.6, 0.66), 0)), 'earR': P(rot=(0, -10 * bump(t, 0.7, 0.74, 0.8), 0)), 'tail1': P(rot=(-6, 0, 9 * sn(t))), 'tail2': P(rot=(0, 0, 10 * sn(t, -0.15))), 'tail3': P(rot=(0, 0, 10 * sn(t, -0.3)))},
                     lids(t, 0.05, 0.57, 0.9))
    m.clip('idle', 2.4, idle, True)

    def move(t):            # a rotary gallop: folds up in the middle, then reaches
        k = sn(t, 0.12)
        g = merge(gait(t, F, 0.34, 0.62, 0.2, arm=FA), gait(t, H, 0.32, 0.66, 0.18, arm=HA))
        return merge(g, {'body': P(loc=(0, 0.02 * k, 0.03 + 0.045 * sn(t, 0.45)), rot=(-9 * k, 0, 2 * sn(t))), 'chest': P(rot=(15 * k, 0, 0)), 'neck': P(rot=(8 - 9 * k, 0, 0)), 'head': P(rot=(4 - 2 * k, 0, 0)),
                         'jaw': P(rot=(8 + 5 * sn(t), 0, 0)), 'earL': P(rot=(-26, 0, 0)), 'earR': P(rot=(-26, 0, 0)), 'tail1': P(rot=(16 + 9 * k, 0, 0)), 'tail2': P(rot=(8, 0, 0)), 'saus1': P(rot=(34, 0, 0)), 'saus2': P(rot=(12, 0, 0))})
    m.clip('move', 0.5, move, True)

    def attack(t):          # gathers on the hind legs, snaps out and drags back with a shake
        w = pulse(t, 0.0, 0.16, 0.2, 0.32); k = snap(t, 0.24, 0.38) * (1 - seg(t, 0.55, 1.0)); sh = pulse(t, 0.4, 0.45, 0.58, 0.72)
        return {'body': P(loc=(0, 0.1 * w - 0.2 * k, -0.07 * w - 0.03 * k), rot=(-9 * w + 5 * k, 0, 0)), 'chest': P(rot=(-9 * w + 8 * k, 0, 6 * sn(t * 6) * sh)), 'neck': P(rot=(-26 * w + 16 * k, 0, 0)),
                'head': P(rot=(-6 * w - 14 * bump(t, 0.2, 0.3, 0.4) + 10 * k, 0, 16 * sn(t * 6, 0.08) * sh)), 'jaw': P(rot=(14 * w + 34 * bump(t, 0.14, 0.28, 0.37) - 6 * k, 0, 0)),
                'earL': P(rot=(-42 * max(w, k), 0, 0)), 'earR': P(rot=(-42 * max(w, k), 0, 0)), 'lids': P(rot=(22 * sh, 0, 0)), 'tail1': P(rot=(20 * w - 14 * k, 0, 0)),
                '#legFL': P(loc=(0.02 * k, 0.02 * w - 0.17 * k, 0.12 * bump(t, 0.12, 0.26, 0.38))), '#legFR': P(loc=(-0.02 * k, 0.02 * w - 0.08 * k, 0.07 * bump(t, 0.14, 0.27, 0.36))),
                '#legBL': P(rot=(12 * k, 0, 0), loc=(0, -0.045 * k, 0.018 * k)), '#legBR': P(rot=(12 * k, 0, 0), loc=(0, -0.045 * k, 0.018 * k))}
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.3, 1.0))
        return {'body': P(loc=(0.02 * k, 0.09 * k, -0.05 * k), rot=(-6 * k, 5 * k, 6 * k)), 'chest': P(rot=(-5 * k, 0, 7 * k)), 'neck': P(rot=(-14 * k, 0, 14 * k)), 'head': P(rot=(-14 * k, 10 * k, 16 * k)), 'jaw': P(rot=(26 * k, 0, 0)),
                'lids': P(rot=(80 * k, 0, 0)), 'earL': P(rot=(-45 * k, 0, 0)), 'earR': P(rot=(-45 * k, 0, 0)), 'tail1': P(rot=(-26 * k, 0, 0)), '#legFL': P(loc=(0, 0.02 * k, 0.07 * k), rot=(24 * k, 0, 0))}
    m.clip('hit', 0.36, hit, False)

    def death(t):           # staggers, sits, and tips over sideways with its tongue out; the tail thumps once
        st = pulse(t, 0.0, 0.1, 0.2, 0.36); a = seg(t, 0.24, 0.54); b = bump(t, 0.54, 0.62, 0.72); th = bump(t, 0.72, 0.78, 0.86)
        p = {'body': P(loc=(0.04 * a, 0.03 * st, 0.02 * st - 0.42 * a + 0.03 * b), rot=(-12 * st, 86 * a, 8 * a)), 'chest': P(rot=(-10 * st + 6 * a, 0, 0)), 'neck': P(rot=(-24 * st + 8 * a, 12 * a, -8 * a)),
             'head': P(rot=(-18 * st + 6 * a, 6 * a, -6 * a)), 'jaw': P(rot=(26 * st + 16 * a, 0, 0)), 'lids': P(rot=(112 * a, 0, 0)), 'earL': P(rot=(-30 * a, 0, 0)), 'earR': P(rot=(-10 * a, 20 * a, 0)),
             'tail1': P(rot=(0, 0, 10 * a + 26 * th)), 'tail2': P(rot=(0, 0, 8 * a + 14 * th)), 'saus1': P(rot=(0, -60 * a, 0)), 'saus2': P(rot=(0, -14 * a, 0))}
        for nm, fr, d in (('legFL', 1, 0.0), ('legFR', 1, 0.05), ('legBL', 0, 0.03), ('legBR', 0, 0.08)):
            k = seg(t, 0.12 + d, 0.42 + d); kick = 14 * sn(t * 4, d * 5) * bump(t, 0.5, 0.62, 0.8)
            p['#' + nm] = P(s=(1 - k, 1, 1)); p[nm] = P(rot=((-24 if fr else 20) * k + kick, 0, 0)); p[nm + '2'] = P(rot=((26 if fr else -18) * k, 0, 0)); p[nm + '3'] = P(rot=(26 * k, 0, 0))
        return p
    m.clip('death', 1.1, death, False)


# ------------------------------------------------------------------ mon_boar
# A battering ram with a clearance sticker: a hump of bristles, a wedge of a head, and an apple it met at speed on
# one tusk. The sticker says how it was sold; nobody has managed to return it.

@beast('mon_boar', tris=8800, size=1.1)
def mon_boar(m):
    HIDE = C('#8a5a3c'); BACK = C('#4a2f24'); PALE = C('#c89a72'); SNOUT = C('#d68f7c'); HOOF = C('#3a302c'); IVORY = C('#f3e6bd'); MANE = C('#3b2822')
    m.keep_col(SNOUT, HOOF)
    m.bone('body', (0, 0.18, 0.56)); m.bone('chest', (0, -0.08, 0.6), 'body'); m.bone('head', (0, -0.36, 0.62), 'chest'); m.bone('jaw', (0, -0.52, 0.45), 'head')
    m.bone('lids', (0, -0.62, 0.74), 'head'); m.bone('earL', (0.17, -0.42, 0.86), 'head'); m.bone('earR', (-0.17, -0.42, 0.86), 'head')
    TL = [(0, 0.72, 0.68), (0.02, 0.84, 0.66), (0.05, 0.94, 0.58), (0.03, 1.0, 0.46)]
    m.bone('tail', TL[0], 'body'); m.bone('tail2', TL[1], 'tail')
    # ---- trunk: all shoulder, small behind
    m.ell((0, -0.1, 0.62), (0.32, 0.36, 0.34), HIDE, 'chest', mat='hide', sub=3)
    m.ell((0, -0.04, 0.82), (0.19, 0.3, 0.18), HIDE, 'chest', mat='hide', sub=3)        # the hump
    m.ell((0, 0.26, 0.58), (0.275, 0.34, 0.28), HIDE, 'body', mat='hide', sub=3)
    m.ell((0, 0.48, 0.6), (0.235, 0.25, 0.235), HIDE, 'body', mat='hide', sub=3)
    m.ell((0, 0.16, 0.42), (0.24, 0.36, 0.17), HIDE, 'body', mat='hide')
    # ---- head: a wedge, cheeks like saddlebags
    m.ell((0, -0.44, 0.64), (0.225, 0.24, 0.235), HIDE, 'head', mat='hide', sub=3)
    m.cap((0, -0.54, 0.62), (0, -0.88, 0.48), 0.175, 0.098, HIDE, 'head', mat='hide')
    m.cyl((0, -0.86, 0.487), (0, -0.965, 0.455), 0.108, SNOUT, 'head', n=14, mat='hide', fuse='a', bevel=0.02)
    for sx in (1, -1):
        m.ell((sx * 0.15, -0.5, 0.54), (0.105, 0.17, 0.135), HIDE, 'head', mat='hide')
        m.ell((sx * 0.105, -0.62, 0.765), (0.082, 0.085, 0.045), HIDE, 'head', mat='hide', rot=(22, sx * 18, 0))
        m.ell((sx * 0.085, -0.78, 0.45), (0.055, 0.12, 0.05), HIDE, 'head', mat='hide')
    m.cap((0, -0.5, 0.44), (0, -0.8, 0.385), 0.115, 0.07, HIDE, 'jaw', mat='hide')
    # ---- legs: thick at the top, dainty at the hoof
    for sx, f, b in ((1, 'legFL', 'legBL'), (-1, 'legFR', 'legBR')):
        x = sx * 0.2
        m.leg(f, (x * 0.95, -0.14, 0.5), (x * 1.05, -0.06, 0.3), (x * 1.02, -0.15, 0.115), 'chest')
        m.leg(b, (x * 0.9, 0.46, 0.52), (x * 1.05, 0.38, 0.34), (x * 1.0, 0.54, 0.17), 'body')
        m.ell((x * 1.0, -0.12, 0.44), (0.115, 0.15, 0.17), HIDE, f, mat='hide')
        m.cap((x * 1.05, -0.07, 0.33), (x * 1.02, -0.14, 0.13), 0.082, 0.05, HIDE, f + '2', mat='hide')
        m.cap((x * 1.02, -0.15, 0.12), (x * 1.02, -0.165, 0.07), 0.052, 0.058, HIDE, f + '3', mat='hide')
        m.ell((x * 0.98, 0.45, 0.46), (0.125, 0.18, 0.18), HIDE, b, mat='hide', rot=(20, 0, 0))
        m.cap((x * 1.05, 0.4, 0.34), (x * 1.0, 0.53, 0.18), 0.082, 0.048, HIDE, b + '2', mat='hide')
        m.cap((x * 1.0, 0.54, 0.17), (x * 1.0, 0.5, 0.07), 0.046, 0.055, HIDE, b + '3', mat='hide')
        for nm, y in ((f + '3', -0.175), (b + '3', 0.485)):
            for k in (-1, 1):
                m.lathe([(0, 0.0), (0.042, 0.0), (0.045, 0.02), (0.034, 0.085), (0, 0.09)], HOOF, nm, base=(x * 1.01 + k * 0.031, y - 0.02, 0), axis=(0, 0.16, 1), n=8, mat='gloss', scale=(0.82, 1.45, 1))
            m.claw((x * 1.01 + sx * 0.03, y + 0.075, 0.075), (0, 0.6, -0.6), 0.045, 0.018, nm, col=HOOF, n=4)
    m.fuse_tris = {'a': 3300}
    # ---- paint
    m.paint((0, 0.1, 1.0), (0.24, 0.8, 0.3), BACK, 1.0, 0.35)
    m.paint((0, -0.44, 0.9), (0.17, 0.24, 0.14), BACK, 0.9, 0.35)
    m.paint((0, 0.1, 0.28), (0.3, 0.7, 0.18), PALE, 0.75)
    m.paint((0, -0.72, 0.66), (0.1, 0.22, 0.12), PALE, 0.5)
    for sx in (1, -1):
        m.paint((sx * 0.2, -0.56, 0.5), (0.13, 0.17, 0.12), PALE, 0.85)                  # pale jowls
        for y in (-0.16, 0.5):
            m.paint((sx * 0.2, y, 0.07), (0.12, 0.14, 0.2), MANE, 0.9)

    # ---- bristles: short all over, long on the hump
    def flow(p, n):
        s = 1 if p.x > 0 else -1
        return Vector((s * 0.1, 1.0, -0.7 * abs(n.x)))

    def region(p, n):
        if p.z < 0.36 or p.y < -0.46 or n.z < -0.45:
            return 0
        if abs(p.x) < 0.08 and p.z > 0.75 and p.y < 0.6:
            return 0
        if p.x > 0.12 and 0.1 < p.y < 0.45 and p.z > 0.5:          # the sticker's flank stays short
            return 0
        return 0.75 + 0.5 * smooth01((p.z - 0.55) / 0.35) * (1 - smooth01((p.y - 0.05) / 0.4))
    m.coat(region, flow, L=0.17, W=0.03, H=0.022, gap=0.088, lift=0.16, curl=0.08, tone=(0.55, 0.95, 1.5), bend=0.3, jit=0.18, soft=0.7, mat='fur')
    top = lambda y: 0.865 + 0.145 * math.exp(-((y + 0.04) / 0.26) ** 2) - 0.1 * smooth01((y - 0.2) / 0.4) - 0.02 * smooth01((-y - 0.3) / 0.2)
    for i in range(19):                                              # the mohawk, two staggered rows
        y = -0.42 + 0.98 * i / 18
        big = math.exp(-((y + 0.08) / 0.3) ** 2)
        for sx in (1, -1):
            j = 0.85 + 0.3 * (0.5 + 0.5 * math.sin(i * 5.3 + sx * 1.9))
            m.shard((sx * 0.032, y + 0.025 * sx, top(y) - 0.045), (sx * (0.2 + 0.1 * math.sin(i * 2.1)), 0.62 - 0.2 * big, 1), (sx, -0.2, 0.2), (0.13 + 0.15 * big) * j, 0.038, 0.024, 'lock', (MANE, mix(MANE, BACK, 0.6), mix(HIDE, PALE, 0.55)),
                    'head' if y < -0.36 else 'chest' if y < 0.12 else 'body', closed=True, soft=0.5, bend=0.12 * sx)
    for sx in (1, -1):
        for (y, z, dz) in ((-0.42, 0.6, -0.1), (-0.44, 0.53, -0.4), (-0.48, 0.47, -0.7)):       # jowl whiskers
            m.shard((sx * 0.235, y, z), (sx * 0.65, 0.7, dz), (sx, -0.3, 0.3), 0.17, 0.042, 0.026, 'lock', (HIDE, PALE, light(PALE, 0.3)), 'head', closed=True, soft=0.6)
        eb = 'earL' if sx > 0 else 'earR'
        for r_, (L, W, off, col) in enumerate(((0.21, 0.092, 0.0, (HIDE, BACK, BACK)), (0.165, 0.062, -0.014, (SNOUT, C('#c98270'), PALE)))):
            m.shard((sx * 0.165, -0.425 + off, 0.825), (sx * 0.75, 0.2, 0.75), (0, -1 if r_ else 1, 0.1), L, W, 0.03 if not r_ else 0.006, 'tuft', col, eb, closed=not r_, soft=0.3, mat='hide' if not r_ else 'hide', tint=0.0 if r_ else None, curl=0.0)
        m.shard((sx * 0.25, -0.41, 0.94), (sx * 0.7, 0.3, 0.6), (0, 1, 0.2), 0.09, 0.026, 0.014, 'lock', (BACK, MANE, HIDE), eb, closed=True)
        # ---- face
        m.orb((sx * 0.12, -0.655, 0.715), 0.049, (sx * 0.6, -1, 0.5), 'head', iris='#ff6a2a', white=C('#2c1712'), pupil=0.34, iris_r=1.0, glow=True, lid=BACK, lid_open=26, lid_tilt=26, lidbone='lids', n=9, lid_mat='hide')
        m.ell((sx * 0.04, -0.968, 0.465), (0.021, 0.012, 0.03), C('#4a1e1c'), 'head', fuse=None, sub=1, mat='hide', rot=(0, sx * 14, 0))
        # tusks: big lowers sweeping out and up, small uppers
        m.ctube([(sx * 0.085, -0.76, 0.42), (sx * 0.155, -0.87, 0.42), (sx * 0.215, -0.94, 0.51), (sx * 0.2, -0.95, 0.645)], [0.034, 0.036, 0.026, 0.003], [C('#b98d4e'), IVORY, light(IVORY, 0.4), light(IVORY, 0.6)], 'jaw', n=7, sub=2, mat='gloss', tint=0.0)
        m.claw((sx * 0.1, -0.8, 0.47), (sx * 0.7, -0.4, 0.3), 0.09, 0.022, 'head', col=IVORY, curve=-0.4, n=5)
    m.ell((0, -0.7, 0.44), (0.06, 0.12, 0.02), C('#8c2c34'), 'jaw', fuse=None, mat='gloss', rot=(10, 0, 0))
    m.torus((0, -0.99, 0.41), 0.034, 0.0075, BRASS, 'head', rot=(74, 0, 0), n=12, m=5, mat='gloss')                     # nose ring
    # ---- tail
    m.ctube(TL, [0.034, 0.026, 0.02, 0.016], [HIDE, HIDE, BACK, BACK], bones=['tail', 'tail', 'tail2', 'tail2'], n=6, sub=2, mat='hide')
    for k in range(4):
        a = k * math.tau / 4 + 0.4
        m.shard((0.03, 1.0, 0.47), (0.35 * math.cos(a), 0.35 * math.sin(a) + 0.2, -1), (math.cos(a), math.sin(a), 0), 0.15, 0.028, 0.018, 'lock', (MANE, BACK, HIDE), 'tail2', closed=True)
    with m.keep():
        # ---- the apple, run through at speed, and the leaf it kept
        A = V((-0.206, -0.945, 0.585)); R = C('#c8241c')
        pc = m.lathe([(0, 0.012), (0.03, 0.0), (0.07, 0.018), (0.098, 0.07), (0.092, 0.125), (0.055, 0.158), (0.02, 0.148), (0, 0.128)], R, 'jaw', base=A - V((0, 0, 0.08)), axis=(0.1, -0.1, 1), n=12, mat='wax', thr=180)
        pc['vc'] = [mix(R, C('#e8b23a'), smooth01(((v - A).z + 0.075) / 0.06 - 0.5) * 0 + 0.55 * max(0, math.sin(math.atan2(v.y - A.y, v.x - A.x) * 2 + 1)) ** 3) if (v - A).z < 0.05 else mix(R, C('#7a8a2a'), 0.35) for v in pc['v']]
        m.ctube([A + V((0, 0, 0.055)), A + V((-0.01, 0.012, 0.115))], [0.007, 0.009], C('#5a3a20'), 'jaw', n=5, sub=1, mat='wax')
        m.shard(A + V((-0.005, 0.008, 0.09)), (-0.9, 0.3, 0.35), (0, -0.3, 1), 0.1, 0.03, 0.008, 'quill', C('#6fae3a'), 'jaw', mat='wax', closed=True, curl=0.2)
        # ---- the clearance sticker: a sunburst slapped on the rump, one corner peeling
        c0 = V((0.262, 0.28, 0.655)); n0 = V((0.86, 0.02, 0.5)).normalized(); e1 = n0.cross(V((0, 0, 1))).normalized() * -1; e2 = n0.cross(e1) * -1
        if e2.z < 0:
            e2 = -e2
        def star(r0, r1, n, off, col, mat='paper', peel=0.0):
            pts = [c0 + n0 * off]; fc = []
            for k in range(n * 2):
                a = math.tau * k / (n * 2); r = r0 if k % 2 == 0 else r1
                q = e1 * math.cos(a) * r + e2 * math.sin(a) * r
                sag = -0.55 * (q.length ** 2) + peel * max(0.0, (math.cos(a - 0.7) - 0.6)) * 0.3
                pts.append(c0 + q + n0 * (off + sag))
            for k in range(n * 2):
                t = (0, 1 + k, 1 + (k + 1) % (n * 2)); nn = (pts[t[1]] - pts[0]).cross(pts[t[2]] - pts[0])
                fc.append(t if nn.dot(n0) > 0 else (t[0], t[2], t[1]))
            m.sheet(pts, fc, [col] * len(pts), 'body', mat=mat, thick=0.008, thr=30)
        star(0.165, 0.13, 11, 0.02, C('#ffd21e'), peel=0.5)
        star(0.115, 0.11, 6, 0.03, C('#d8281c'))
        for (x, z, w, h) in ((-0.045, 0.03, 0.05, 0.014), (0.03, 0.03, 0.05, 0.014), (-0.03, -0.012, 0.035, 0.04), (0.02, -0.012, 0.035, 0.04), (0.0, -0.055, 0.1, 0.012)):          # "50 %", near enough
            q = c0 + e1 * x + e2 * z + n0 * 0.036
            v = [q + e1 * (sx * w / 2) + e2 * (sz * h / 2) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            f = [(0, 1, 2, 3)] if (v[1] - v[0]).cross(v[2] - v[0]).dot(n0) > 0 else [(3, 2, 1, 0)]
            m.mesh(v, f, C('#fff6dc'), 'body', 'paper', 30)
    # ---------------------------------------------------------------- motion
    F, H = [('legFL', 0.0), ('legFR', 0.5)], [('legBL', 0.55), ('legBR', 0.05)]
    m.spring('tail', TL[1], f=3.2, damp=0.25, limit=50); m.spring('tail2', TL[3], f=2.6, damp=0.2, limit=60)
    for b, sx in (('earL', 1), ('earR', -1)):
        m.spring(b, (sx * 0.32, -0.4, 0.98), f=5, damp=0.2, limit=40, gain=1.0)
    FA, HA = (0.05, 0.115), (0.08, 0.17)

    def idle(t):            # breathes like a bellows, scrapes a hoof, snorts
        br = sn(t * 2); sc = pulse(t, 0.12, 0.17, 0.46, 0.52); s2 = 0.5 - 0.5 * math.cos(max(0, min(1, (t - 0.17) / 0.29)) * math.tau * 2); sno = bump(t, 0.62, 0.66, 0.78)
        return merge({'body': P(loc=(0.012 * sc, 0, 0.005 * br)), 'chest': P(rot=(4 * sc, 0, 0), s=(1 + 0.022 * br, 1, 1 + 0.018 * br)), 'head': P(rot=(12 * sc - 13 * sno + 2 * br, 0, -7 * sc), loc=(0, -0.02 * sno, 0)), 'jaw': P(rot=(12 * sno, 0, 0)),
                      'earL': P(rot=(-20 * sno, 0, 0)), 'earR': P(rot=(-20 * sno + 10 * bump(t, 0.85, 0.88, 0.93), 0, 0)), 'tail': P(rot=(0, 0, 22 * sn(t * 3)))},
                     {'#legFR': P(loc=(0, -0.05 * sc + 0.15 * s2 * sc, 0.055 * sc * (1 - s2) + 0.004), rot=(18 * sc * s2, 0, 0))}, lids(t, 0.06, 0.6, 0.9))
    m.clip('idle', 2.4, idle, True)

    def move(t):            # a stiff trot, the weight thrown from shoulder to shoulder
        g = merge(gait(t, F, 0.46, 0.4, 0.11, arm=FA), gait(t, H, 0.46, 0.42, 0.11, arm=HA))
        return merge(g, {'body': P(loc=(0.014 * sn(t, 0.1), 0, 0.012 + 0.03 * sn(t * 2, 0.32)), rot=(2.5 * sn(t * 2, 0.1), 4 * sn(t, 0.1), 0)), 'chest': P(rot=(-3 * sn(t * 2, 0.1), 3 * sn(t, 0.12), 3 * sn(t))),
                         'head': P(rot=(8 + 5 * sn(t * 2, 0.55), 0, -3 * sn(t))), 'earL': P(rot=(-14, 0, 0)), 'earR': P(rot=(-14, 0, 0)), 'tail': P(rot=(18, 0, 12 * sn(t)))})
    m.clip('move', 0.5, move, True)

    def attack(t):          # drops the head, drives in, and hooks upward with the tusks
        w = pulse(t, 0.0, 0.16, 0.2, 0.32); k = snap(t, 0.22, 0.36) * (1 - seg(t, 0.56, 1.0)); hook = bump(t, 0.3, 0.42, 0.74)
        return {'body': P(loc=(0, 0.1 * w - 0.2 * k, -0.045 * w), rot=(5 * w - 5 * hook, 0, 0)), 'chest': P(rot=(9 * w - 10 * hook, 0, 0)), 'head': P(rot=(26 * w + 8 * k - 44 * hook, 7 * hook, 9 * hook)), 'jaw': P(rot=(16 * hook, 0, 0)),
                'earL': P(rot=(-35 * max(w, k), 0, 0)), 'earR': P(rot=(-35 * max(w, k), 0, 0)), 'tail': P(rot=(-35 * w, 0, 0)),
                '#legFL': P(loc=(0, 0.05 * w - 0.17 * k, 0.09 * bump(t, 0.12, 0.25, 0.36))), '#legFR': P(loc=(0, 0.05 * w - 0.13 * k, 0.07 * bump(t, 0.12, 0.26, 0.37))),
                '#legBL': P(rot=(16 * k, 0, 0), loc=(0, -0.04 * k, 0.02 * k)), '#legBR': P(rot=(16 * k, 0, 0), loc=(0, -0.04 * k, 0.02 * k))}
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.3, 1.0))
        return {'body': P(loc=(0.02 * k, 0.06 * k, -0.035 * k), rot=(-4 * k, 5 * k, 5 * k)), 'chest': P(rot=(-5 * k, 0, 5 * k)), 'head': P(rot=(-20 * k, 9 * k, 15 * k)), 'jaw': P(rot=(26 * k, 0, 0)), 'lids': P(rot=(80 * k, 0, 0)),
                'earL': P(rot=(-40 * k, 0, 0)), 'earR': P(rot=(-40 * k, 0, 0)), 'tail': P(rot=(-30 * k, 0, 0))}
    m.clip('hit', 0.36, hit, False)

    def death(t):           # the front goes first, chin on the floor; the rear follows after a think; then it rolls
        a = seg(t, 0.04, 0.24); b = seg(t, 0.24, 0.42); r = seg(t, 0.44, 0.7); bo = bump(t, 0.7, 0.77, 0.86); tw = bump(t, 0.8, 0.86, 0.94)
        p = {'body': P(loc=(0.05 * r, -0.03 * a, -0.1 * a * (1 - b) - 0.24 * b * (1 - r) - 0.27 * r + 0.02 * bo), rot=(16 * a * (1 - b), 82 * r, 5 * r)), 'chest': P(rot=(12 * a * (1 - r), 0, 0)), 'head': P(rot=(-22 * a * (1 - r) - 8 * r, 0, 6 * r)), 'jaw': P(rot=(8 * a + 16 * r, 0, 0)),
             'lids': P(rot=(60 * a + 50 * b, 0, 0)), 'earL': P(rot=(-25 * a, 0, 0)), 'earR': P(rot=(-25 * a, 0, 0)), 'tail': P(rot=(-30 * bo, 0, 0))}
        for nm, fr, k in (('legFL', 1, a), ('legFR', 1, a), ('legBL', 0, b), ('legBR', 0, b)):
            kk = max(k * 0.0, r)
            p['#' + nm] = P(loc=(0, (-0.12 if fr else -0.06) * k * (1 - r), 0), s=(1 - kk, 1, 1)); tt = 16 * tw * (1 if nm == 'legBL' else 0.3)
            p[nm] = P(rot=((-26 if fr else 16) * r + tt, 0, 0)); p[nm + '2'] = P(rot=((24 if fr else -14) * r, 0, 0)); p[nm + '3'] = P(rot=(18 * r, 0, 0))
        return p
    m.clip('death', 1.1, death, False)


# ------------------------------------------------------------------ mon_crow
# A shoplifter in a black coat: hunched, shaggy at the throat, far too much beak, a coin it is not giving back
# and the rest of the haul on a string round its neck (a key, a bottle cap, a price tag).

@beast('mon_crow', tris=8600, size=0.9)
def mon_crow(m):
    INK = C('#3a4663'); DEEP = C('#1f2740'); SHEEN = C('#6a8bb8'); BEAK = C('#4a4038'); HORN = C('#8d7a5e'); LEG = C('#6b5a48'); GAPE = C('#b0404a')
    m.keep_col(BEAK, HORN, LEG, GAPE); m.ao_free = dict.fromkeys(('wingL', 'wingR', 'wtipL', 'wtipR'), 0.82)
    m.bone('body', (0, 0.06, 0.4)); m.bone('chest', (0, -0.06, 0.48), 'body'); m.bone('head', (0, -0.14, 0.66), 'chest'); m.bone('jaw', (0, -0.29, 0.7), 'head'); m.bone('lids', (0, -0.27, 0.79), 'head')
    m.bone('wingL', (0.17, -0.09, 0.57), 'chest'); m.bone('wingR', (-0.17, -0.09, 0.57), 'chest')
    m.bone('wtipL', (0.23, 0.17, 0.46), 'wingL'); m.bone('wtipR', (-0.23, 0.17, 0.46), 'wingR')
    m.bone('tail', (0, 0.27, 0.36), 'body'); m.bone('loot', (0, -0.22, 0.52), 'chest')
    # ---- body: a hunched teardrop
    m.ell((0, 0.05, 0.41), (0.19, 0.27, 0.185), INK, 'body', mat='feather', rot=(-26, 0, 0), sub=3)
    m.ell((0, -0.07, 0.5), (0.185, 0.17, 0.19), INK, 'chest', mat='feather', sub=3)
    m.cap((0, -0.08, 0.58), (0, -0.17, 0.72), 0.15, 0.14, INK, 'head', mat='feather')
    m.ell((0, -0.2, 0.76), (0.15, 0.165, 0.135), INK, 'head', mat='feather', sub=3)
    m.cap((0, 0.2, 0.36), (0, 0.33, 0.31), 0.12, 0.07, INK, 'body', mat='feather')
    for sx, nm in ((1, 'legL'), (-1, 'legR')):
        m.leg(nm, (sx * 0.095, 0.07, 0.33), (sx * 0.105, 0.125, 0.2), (sx * 0.11, 0.045, 0.045))
        m.cap((sx * 0.09, 0.05, 0.33), (sx * 0.105, 0.115, 0.215), 0.085, 0.04, INK, nm, mat='feather')
        m.ctube([(sx * 0.105, 0.125, 0.215), (sx * 0.108, 0.085, 0.12), (sx * 0.11, 0.045, 0.035)], [0.019, 0.015, 0.019], [LEG, light(LEG, 0.1), LEG], bones=[nm + '2', nm + '2', nm + '3'], n=6, sub=2, mat='bone', ridge=lambda u: 1 + 0.08 * math.cos(u * 40))
        for (dx, dy, L) in ((0.0, -1, 0.14), (0.55, -0.85, 0.12), (-0.5, -0.85, 0.11), (0.1, 1, 0.09)):
            d = V((dx * sx, dy, 0)).normalized(); b = V((sx * 0.11, 0.045, 0.026))
            m.ctube([b, b + d * L * 0.5 + V((0, 0, 0.014)), b + d * L + V((0, 0, -0.008))], [0.018, 0.016, 0.013], [LEG, light(LEG, 0.12), LEG], nm + '3', n=5, sub=2, mat='bone')
            m.claw(b + d * L + V((0, 0, -0.004)), d + V((0, 0, 0.1)), 0.05, 0.012, nm + '3', col=DEEP, curve=0.5, n=4)
    m.fuse_tris = {'a': 1900}
    m.paint((0, 0.05, 0.68), (0.13, 0.35, 0.2), DEEP, 0.9, 0.3); m.paint((0, -0.2, 0.88), (0.11, 0.2, 0.08), SHEEN, 0.35); m.paint((0, -0.2, 0.4), (0.18, 0.2, 0.2), DEEP, 0.7)

    # ---- feathers: scalloped on the breast, long at the throat and thighs
    def flow(p, n):
        s = 1 if p.x > 0 else -1
        if p.y < -0.12 and p.z < 0.7:
            return Vector((s * 0.15, 0.25, -1))
        return Vector((s * 0.25 * abs(n.x), 1.0, -0.62))

    def region(p, n):
        if p.y < -0.27 and p.z > 0.68:
            return 0
        if abs(p.x) > 0.1 and -0.02 < p.y < 0.3 and p.z < 0.62 and p.z > 0.32:       # under the wings
            return 0
        if p.z > 0.7:
            return 0.68
        if p.z < 0.24:
            return 0.6
        return 1.2 if p.y < -0.12 else 0.95
    m.coat(region, flow, L=0.115, W=0.034, H=0.014, gap=0.055, prof='feather', mat='feather', lift=0.15, curl=0.12, tone=(0.55, 0.95, 1.6), bend=0.12, jit=0.14, soft=0.7)
    for sx in (1, -1):
        for k in range(5):                                           # the shaggy beard
            a = (k - 2) * 0.32
            if sx > 0 or k != 2:
                m.shard((math.sin(a) * 0.12 + sx * 0.012, -0.2 - 0.05 * math.cos(a), 0.665 - 0.03 * (sx > 0)), (math.sin(a) * 0.7, -0.45, -0.85), (math.sin(a), -1, 0.1), 0.14 + 0.03 * math.cos(a), 0.03, 0.018, 'lock', (DEEP, INK, SHEEN), 'head', mat='feather', closed=True, curl=0.2)
        for k in range(3):                                           # a crest that will not lie flat
            m.shard((sx * (0.03 + 0.03 * k), -0.16 + 0.02 * k, 0.875 - 0.012 * k), (sx * (0.12 + 0.12 * k), 1, 0.42 - 0.12 * k), (0, -0.4, 1), 0.15 - 0.015 * k, 0.026, 0.016, 'lock', (DEEP, INK, SHEEN), 'head', mat='feather', closed=True, curl=-0.2)
        # ---- wing: shoulder cap, two rows of coverts, long primaries crossing over the tail
        wb, wt = ('wingL', 'wtipL') if sx > 0 else ('wingR', 'wtipR')
        m.ell((sx * 0.185, -0.03, 0.545), (0.055, 0.15, 0.1), INK, wb, mat='feather', fuse=None, rot=(-30, sx * 8, 0))
        for row, (n, L, W, y0, z0, y1, z1, c, out) in enumerate(((7, 0.36, 0.05, -0.02, 0.42, 0.2, 0.52, (DEEP, DEEP, INK), 0.205), (6, 0.2, 0.046, -0.07, 0.45, 0.13, 0.565, (DEEP, INK, SHEEN), 0.222), (5, 0.135, 0.042, -0.11, 0.5, 0.05, 0.6, (INK, mix(INK, SHEEN, 0.4), SHEEN), 0.235))):
            for k in range(n):
                u = k / (n - 1)
                b = V((sx * (out - 0.02 * abs(u - 0.4)), lerp(y0, y1, u), lerp(z0, z1, u)))
                d = V((sx * lerp(0.1, -0.12, u), lerp(0.62, 1.0, u), lerp(-0.72, -0.34, u)))
                m.shard(b, d, (sx, 0, 0.35), L * (0.8 + 0.45 * u if row == 0 else 1), W, 0.014, 'quill' if row == 0 else 'feather', c, wt if row == 0 and u > 0.3 else wb, mat='feather', closed=True, soft=0.35, lift=-0.05, curl=0.05, thr=50)
        # ---- eye
        m.orb((sx * 0.105, -0.285, 0.795), 0.05, (sx * 0.72, -1, 0.42), 'head', iris='#ffd23a', white=C('#141018'), pupil=0.42, iris_r=0.98, glow=True, lid=INK, lid_open=34, lid_tilt=20, lidbone='lids', n=9, lid_mat='feather')
        m.shard((sx * 0.055, -0.33, 0.845), (sx * 0.9, 0.75, 0.1), (0, -0.5, 1), 0.1, 0.03, 0.02, 'lock', (DEEP, DEEP, INK), 'head', mat='feather', closed=True)
        # nostril bristles
        m.shard((sx * 0.03, -0.35, 0.79), (sx * 0.25, -1, -0.12), (sx * 0.3, 0, 1), 0.12, 0.022, 0.014, 'lock', (DEEP, INK, INK), 'head', mat='feather', closed=True)
    # ---- beak: a heavy hooked upper, thinner lower, gape showing
    m.ctube([(0, -0.32, 0.755), (0, -0.44, 0.76), (0, -0.56, 0.725), (0, -0.625, 0.655)], [0.066, 0.056, 0.035, 0.006], [dark(BEAK, 0.7), BEAK, mix(BEAK, HORN, 0.5), HORN], 'head', n=8, sub=3, squash=(0.78, 1.0), mat='bone', tint=0.0)
    m.ctube([(0, -0.31, 0.7), (0, -0.43, 0.685), (0, -0.55, 0.675)], [0.048, 0.036, 0.007], [dark(BEAK, 0.6), BEAK, HORN], 'jaw', n=7, sub=2, squash=(0.85, 0.6), mat='bone', tint=0.0)
    m.ell((0, -0.4, 0.708), (0.03, 0.09, 0.012), GAPE, 'jaw', fuse=None, mat='gloss', sub=1)
    # ---- tail fan
    for k in range(7):
        a = (k - 3) * 0.17
        m.shard((math.sin(a) * 0.07, 0.29, 0.34 - 0.006 * abs(k - 3)), (math.sin(a), 0.95, -0.34), (0, 0.3, 1), 0.33 - 0.022 * abs(k - 3), 0.04, 0.012, 'feather', (DEEP, INK, mix(INK, SHEEN, 0.6)), 'tail', mat='feather', closed=True, soft=0.3, thr=50)
    with m.keep():
        # ---- the coin, held by its edge
        G = C('#f0b92c')
        m.lathe([(0, -0.009), (0.062, -0.009), (0.07, -0.012), (0.075, -0.006), (0.075, 0.006), (0.07, 0.012), (0.062, 0.009), (0, 0.009)], G, 'jaw', base=(0.0, -0.6, 0.69), axis=(0.35, -0.75, 0.75), n=16, mat='gold', thr=40)
        m.box((0.006, -0.612, 0.702), (0.018, 0.05, 0.012), light(G, 0.35), 'jaw', rot=(45, 0, -22), mat='gold')
        # ---- the haul: string, bow-headed key, bottle cap, price tag
        ST = C('#c9a26a')
        N = [(0.135, -0.02, 0.64), (0.15, -0.14, 0.58), (0.09, -0.245, 0.53), (0, -0.275, 0.505), (-0.09, -0.245, 0.53), (-0.15, -0.14, 0.58), (-0.135, -0.02, 0.64)]
        m.ctube(N, 0.0085, ST, 'chest', n=5, sub=2, mat='paper')
        k0 = V((-0.015, -0.29, 0.49))
        m.torus(k0 + V((0, 0, -0.035)), 0.03, 0.0095, BRASS, 'loot', rot=(80, 0, 8), n=12, m=5, mat='gold')
        m.cyl(k0 + V((0, 0, -0.06)), k0 + V((0.012, -0.004, -0.165)), 0.01, BRASS, 'loot', n=7, mat='gold')
        for z in (0.13, 0.155):
            m.box(k0 + V((0.032, -0.004, -z)), (0.034, 0.011, 0.014), BRASS, 'loot', mat='gold', bevel=0.002)
        cp = V((0.085, -0.275, 0.47))
        m.lathe([(0, 0.014), (0.032, 0.014), (0.038, 0.004), (0.045, -0.008), (0.036, -0.006), (0, 0.0)], C('#c8281e'), 'loot', base=cp, axis=(0.3, -1, 0.15), n=14, mat='gloss', thr=30)
        m.box(cp + V((0.004, -0.017, 0.002)), (0.03, 0.004, 0.012), WHITE, 'loot', rot=(0, 20, 17), mat='paper')
        tg = V((-0.1, -0.268, 0.45))
        pts = [tg + V(p) for p in ((0, 0, 0.055), (-0.036, 0.004, 0.028), (-0.036, -0.002, -0.06), (0.036, -0.01, -0.06), (0.036, -0.004, 0.028))]
        m.sheet(pts, [(0, 1, 2, 3, 4)], C('#fbf3dc'), 'loot', mat='paper', thick=0.006, thr=20)
        for i, z in enumerate((0.012, -0.012, -0.036)):
            m.box(tg + V((0, -0.0075, z)), (0.046 - 0.012 * i, 0.003, 0.01), C('#c8281e') if i == 0 else C('#3a3434'), 'loot', rot=(4, 0, 8), mat='paper')
    # ---------------------------------------------------------------- motion
    m.spring('loot', (0, -0.29, 0.36), f=3.0, damp=0.14, limit=45, gain=1.2)
    m.spring('tail', (0, 0.6, 0.24), f=4.5, damp=0.35, limit=30)
    m.spring('wtipL', (0.24, 0.5, 0.3), f=5, damp=0.35, limit=35); m.spring('wtipR', (-0.24, 0.5, 0.3), f=5, damp=0.35, limit=35)
    wings = lambda up, back: {'wingL': P(rot=(0, -up, -back)), 'wingR': P(rot=(0, up, back))}
    tips = lambda a: {'wtipL': P(rot=(0, -a * 0.4, -a)), 'wtipR': P(rot=(0, a * 0.4, a))}

    def idle(t):            # looks at you with one eye, then the other; ruffles; tosses the coin about
        q = lambda a, b: snap(t, a, a + 0.03) * (1 - snap(t, b, b + 0.03))
        l, r, ru = q(0.08, 0.36), q(0.4, 0.62), pulse(t, 0.7, 0.74, 0.84, 0.92)
        br = sn(t * 2)
        return merge({'body': P(loc=(0, 0, 0.004 * br + 0.01 * ru), rot=(0, 2.5 * sn(t * 14) * ru, 0)), 'chest': P(s=(1 + 0.02 * br + 0.05 * ru, 1, 1 + 0.015 * br)), 'head': P(rot=(6 * (l + r) - 10 * ru, 16 * l - 16 * r, 34 * l - 34 * r + 10 * sn(t * 12) * ru)),
                      'jaw': P(rot=(5 * bump(t, 0.24, 0.27, 0.3) + 5 * bump(t, 0.5, 0.53, 0.56), 0, 0)), 'tail': P(rot=(9 * bump(t, 0.36, 0.4, 0.46) + 6 * ru, 0, 0))},
                     wings(16 * ru + 5 * sn(t * 14) * ru, 9 * ru), lids(t, 0.2, 0.38, 0.62))
    m.clip('idle', 2.4, idle, True)

    def move(t):            # two-footed hops with the arms out, like somebody late for a bus
        c = seg(t, 0.0, 0.14) * (1 - seg(t, 0.14, 0.26)) + seg(t, 0.86, 1.0) * 0 + bump(t, 0.72, 0.84, 1.0); a = bump(t, 0.16, 0.46, 0.76)
        foot = lambda d: P(loc=(0, -0.13 * (0.5 - seg(t, 0.2, 0.74)) * -2 * 1.0 if 0.2 < t < 0.74 else (0.13 - 0.26 * ((t - 0.74) % 1.0) / 0.46 * 1.0) * -1.0, 0.13 * bump(t, 0.2 + d, 0.46, 0.74 + d)), rot=(30 * bump(t, 0.16, 0.3, 0.5) - 18 * bump(t, 0.5, 0.64, 0.78), 0, 0))
        return merge({'body': P(loc=(0, 0, 0.13 * a - 0.05 * c), rot=(9 * bump(t, 0.1, 0.3, 0.6) - 8 * bump(t, 0.5, 0.72, 0.95), 0, 0)), 'chest': P(rot=(4 * c, 0, 0)), 'head': P(rot=(-8 * a + 8 * c, 0, 0), loc=(0, -0.02 * a, 0)), 'tail': P(rot=(-14 * a + 10 * c, 0, 0))},
                     {'#legL': foot(0.0), '#legR': foot(0.03)}, wings(38 * a, 26 * a), tips(20 * a))
    m.clip('move', 0.5, move, True)

    def attack(t):          # rears with the wings up, then one, two pecks
        w = pulse(t, 0.0, 0.15, 0.2, 0.3); p1 = bump(t, 0.2, 0.31, 0.46); p2 = bump(t, 0.46, 0.57, 0.8); op = pulse(t, 0.02, 0.15, 0.6, 0.98)
        k = max(p1, p2 * 0.8)
        return merge({'body': P(loc=(0, 0.06 * w - 0.13 * k, 0.05 * w - 0.03 * k), rot=(-20 * w + 24 * k, 0, 0)), 'chest': P(rot=(-10 * w + 14 * k, 0, 0)), 'head': P(rot=(-22 * w + 16 * k, 0, 10 * p2 - 6 * p1), loc=(0, -0.05 * k, 0)),
                      'jaw': P(rot=(26 * bump(t, 0.1, 0.24, 0.32) + 18 * bump(t, 0.4, 0.5, 0.56), 0, 0)), 'tail': P(rot=(16 * w - 18 * k, 0, 0)), '#legL': P(loc=(0, -0.05 * k, 0)), '#legR': P(loc=(0, 0.02 * k, 0))},
                     wings(78 * w + 48 * op * (1 - w) - 24 * k, 44 * op), tips(34 * op))
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.3, 1.0))
        return merge({'body': P(loc=(0, 0.08 * k, 0.03 * k), rot=(-15 * k, 0, 9 * k)), 'head': P(rot=(-20 * k, 12 * k, 18 * k)), 'jaw': P(rot=(34 * k, 0, 0)), 'lids': P(rot=(80 * k, 0, 0)), '#legL': P(loc=(0.03 * k, -0.04 * k, 0.05 * k))}, wings(60 * k, 30 * k), tips(24 * k))
    m.clip('hit', 0.36, hit, False)

    def death(t):           # a flutter straight up, a pause for thought, and flat on its back with the feet curled
        up = bump(t, 0.0, 0.2, 0.5); fl = pulse(t, 0.0, 0.05, 0.3, 0.42); a = seg(t, 0.22, 0.5); b = bump(t, 0.5, 0.57, 0.66); tw = bump(t, 0.76, 0.8, 0.85) + bump(t, 0.88, 0.91, 0.95)
        p = merge({'body': P(loc=(0, 0.12 * a, 0.26 * up - 0.2 * a + 0.03 * b), rot=(-168 * a, 0, 16 * a)), 'head': P(rot=(-16 * a + 14 * b, 26 * a, 0)), 'jaw': P(rot=(26 * fl + 20 * a, 0, 0)), 'lids': P(rot=(112 * a, 0, 0)), 'tail': P(rot=(-10 * a, 0, 0)), 'loot': P(rot=(150 * a, 0, 0))},
                  wings(66 * fl * (0.6 + 0.4 * sn(t * 9)) + 74 * a, 26 * a + 20 * fl), tips(22 * a))
        for nm in ('legL', 'legR'):
            k = max(up, a); p['#' + nm] = P(s=(1 - min(1, k * 2), 1, 1)); p[nm] = P(rot=(-18 * a, 0, 0)); p[nm + '2'] = P(rot=(30 * a + 22 * tw * (nm == 'legL'), 0, 0)); p[nm + '3'] = P(rot=(50 * a, 0, 0))
        return p
    m.clip('death', 1.1, death, False)


# ------------------------------------------------------------------ mon_bat
# A furry little purse-snatcher: all ears and nerve, wings you can see the lamp through, and a pair of cherries it
# took from the fruit stall and cannot quite carry.

@beast('mon_bat', tris=7600, size=0.8)
def mon_bat(m):
    FUR = C('#6d4a6e'); DARKF = C('#3c2a44'); PALE = C('#c9a5a8'); SKIN = C('#a85a6c'); FILM = C('#8a4458'); BONEC = C('#5c3a4c')
    m.bone('body', (0, 0, 1.3)); m.bone('head', (0, -0.08, 1.4), 'body'); m.bone('jaw', (0, -0.17, 1.35), 'head'); m.bone('lids', (0, -0.2, 1.45), 'head')
    m.bone('earL', (0.1, -0.08, 1.52), 'head'); m.bone('earR', (-0.1, -0.08, 1.52), 'head'); m.bone('feet', (0, 0.1, 1.14), 'body'); m.bone('loot', (0, 0.12, 1.02), 'feet')
    m.ell((0, 0.05, 1.27), (0.155, 0.17, 0.175), FUR, 'body', mat='fur', sub=3)
    m.ell((0, -0.02, 1.34), (0.165, 0.15, 0.13), FUR, 'body', mat='fur')
    m.ell((0, -0.1, 1.44), (0.165, 0.15, 0.14), FUR, 'head', mat='fur', sub=3)
    m.ell((0, -0.2, 1.4), (0.085, 0.075, 0.06), PALE, 'head', mat='fur')
    m.ell((0, -0.17, 1.345), (0.07, 0.07, 0.035), PALE, 'jaw', mat='fur')
    m.fuse_tris = {'a': 1500}
    m.paint((0, 0.08, 1.47), (0.16, 0.24, 0.16), DARKF, 0.85, 0.3); m.paint((0, -0.09, 1.24), (0.16, 0.13, 0.17), PALE, 0.8)

    def flow(p, n):
        return Vector((0.5 * n.x, 0.9, -0.5 if p.z < 1.42 else 0.1))

    def region(p, n):
        if p.y < -0.17 or (p.z > 1.49 and abs(p.x) > 0.06):
            return 0
        return 1.0
    m.coat(region, flow, L=0.11, W=0.024, H=0.016, gap=0.05, lift=0.2, curl=0.1, tone=(0.5, 1.0, 1.65), bend=0.3, jit=0.16, soft=0.75)
    for k in range(9):                    # a feather boa of a ruff
        a = math.tau * k / 9 + 0.35
        m.shard((math.cos(a) * 0.13, -0.05 + 0.03 * math.sin(a), 1.35 + math.sin(a) * 0.1), (math.cos(a), 0.25, math.sin(a) * 0.8), (0, -1, 0.3), 0.13, 0.032, 0.02, 'lock', (DARKF, FUR, PALE if math.sin(a) < 0.2 else light(FUR, 0.3)), 'body', closed=True, soft=0.6, curl=0.2)
    for sx in (1, -1):
        eb = 'earL' if sx > 0 else 'earR'
        # ---- ears: tall cups with ribs
        c = V((sx * 0.1, -0.09, 1.52)); out = V((sx * 0.5, 0.05, 1)).normalized(); fr = V((sx * 0.2, -1, 0.15)); fr = (fr - out * fr.dot(out)).normalized(); sd = out.cross(fr)
        rows = ((0.0, 0.05, 0.0), (0.3, 0.095, -0.03), (0.62, 0.085, -0.02), (0.86, 0.045, 0.0), (1.0, 0.0, 0.015)); v, vc, f = [], [], []
        for side in (0, 1):
            for (u, w, d) in rows:
                for j in range(5):
                    x = (j / 2 - 1)
                    v.append(c + out * (0.29 * u) + sd * (w * x) + fr * (d * (1 - x * x) * 2 + 0.012 * abs(x) - side * 0.012))
                    vc.append((mix(SKIN, light(SKIN, 0.35), abs(x)) if j % 2 == 0 else dark(SKIN, 0.72)) if side == 0 else mix(DARKF, FUR, u))
        for side in (0, 1):
            for i in range(4):
                for j in range(4):
                    o = side * 25; q = (o + i * 5 + j, o + i * 5 + j + 1, o + i * 5 + j + 6, o + i * 5 + j + 5); nn = (v[q[1]] - v[q[0]]).cross(v[q[3]] - v[q[0]])
                    f.append(q if (nn.dot(fr) > 0) == (side == 0) else tuple(reversed(q)))
        m.mesh(v, f, vc, eb, 'hide', 60)
        m.shard(c + V((sx * 0.02, -0.03, 0.0)), out, fr, 0.12, 0.02, 0.012, 'lock', (DARKF, FUR, PALE), eb, closed=True)
        # ---- face
        m.orb((sx * 0.078, -0.215, 1.462), 0.052, (sx * 0.4, -1, 0.42), 'head', iris='#ffd53a', white=C('#241322'), pupil=0.46, iris_r=1.05, glow=True, lid=DARKF, lid_open=44, lid_tilt=14, lidbone='lids', n=10)
        m.claw((sx * 0.03, -0.25, 1.375), (0, 0.0, -1), 0.062, 0.013, 'head', curve=0.0, n=5)
        m.ell((sx * 0.02, -0.268, 1.424), (0.014, 0.012, 0.02), dark(SKIN, 0.5), 'head', fuse=None, mat='gloss', sub=1)
    m.shard((0, -0.262, 1.405), (0, -0.1, 1), (0, -1, 0.2), 0.075, 0.028, 0.014, 'tuft', SKIN, 'head', mat='hide', closed=True, soft=0.6)            # leaf nose
    m.ell((0, -0.2, 1.362), (0.045, 0.045, 0.012), C('#7a2036'), 'jaw', fuse=None, mat='gloss', sub=1)
    # ---- wings: arm, three fingers, a scalloped skin that sags between them
    for sx in (1, -1):
        s_ = 'L' if sx > 0 else 'R'
        X = lambda x, y, z: V((sx * x, y, z))
        S, E, W = X(0.12, 0.0, 1.37), X(0.33, 0.05, 1.45), X(0.5, -0.12, 1.45)
        w1 = m.bone('wing%s1' % s_, S, 'body'); w2 = m.bone('wing%s2' % s_, W, w1); w3 = m.bone('wing%s3' % s_, X(0.72, 0.02, 1.44), w2)
        T = [X(1.06, -0.03, 1.4), X(0.95, 0.27, 1.36), X(0.62, 0.42, 1.33)]; B = X(0.07, 0.24, 1.24)
        m.ctube([S, S.lerp(E, 0.5) + V((0, 0, 0.01)), E, W], [0.036, 0.024, 0.021, 0.02], [FUR, DARKF, BONEC, BONEC], bones=[w1, w1, w1, w2], n=6, sub=2, mat='hide')
        m.claw(W, X(0.25, -1, 0.5), 0.085, 0.015, w2, col=C('#d8c8a8'), curve=0.5)
        K = [W.lerp(t, 0.45) + V((0, -0.035, 0.022)) for t in T]
        for t, k in zip(T, K):
            m.ctube([W, k, t], [0.016, 0.011, 0.004], BONEC, bones=[w2, w2, w3], n=5, sub=3, mat='hide', caps=False)
        def ray(a, k, b, u):
            return a * ((1 - u) ** 2) + (k * 2 - (a + b) * 0.5) * (2 * u * (1 - u)) + b * (u * u)
        lines = [(lambda u, i=i: ray(W, K[i], T[i], u)) for i in range(3)] + [lambda u: E.lerp(X(0.36, 0.33, 1.31), u), lambda u: S.lerp(B, u)]
        v, vc, vw, va, f = [], [], [], [], []
        NU, SUBD = 5, 3; cols_ = 0
        for li in range(4):
            for j in range(SUBD + (1 if li == 3 else 0)):
                a = j / SUBD; sc = math.sin(math.pi * a)
                for iu in range(NU + 1):
                    u = iu / NU * (1 - 0.17 * sc)
                    p = lines[li](u).lerp(lines[li + 1](u), a) - V((0, 0, 0.05 * sc * math.sin(math.pi * min(1, u * 1.1)) + 0.004))
                    v.append(p); edge = smooth01((u - 0.55) / 0.45); vein = 1 - 0.45 * sc
                    vc.append(mix(mix(FILM, light(FILM, 0.35), sc * 0.8), dark(FILM, 0.55), max(edge * 0.55, 0.35 * (1 - sc)))); va.append(0.93 - 0.2 * sc)
                    out = max(0.0, (abs(p.x) - 0.6) / 0.3); hand = smooth01((abs(p.x) - 0.34) / 0.24)
                    w = {w3: min(1.0, out) * hand, w2: (1 - min(1.0, out)) * hand, w1: 1 - hand}
                    bd = smooth01((0.2 - abs(p.x)) / 0.12) * smooth01((p.y - 0.05) / 0.15)
                    w = {b: x * (1 - bd) for b, x in w.items() if x > 0.01}; w['body'] = w.get('body', 0) + bd
                    vw.append({b: x for b, x in w.items() if x > 0.01})
                cols_ += 1
        for c_ in range(cols_ - 1):
            for iu in range(NU):
                q = (c_ * (NU + 1) + iu, c_ * (NU + 1) + iu + 1, (c_ + 1) * (NU + 1) + iu + 1, (c_ + 1) * (NU + 1) + iu)
                nn = (v[q[1]] - v[q[0]]).cross(v[q[3]] - v[q[0]]); f.append(q if nn.z > 0 else tuple(reversed(q)))
        m.mesh(v, f, vc, w1, 'film', 180, w=vw, va=va, vt=[1.0] * len(v))
        # ---- feet
        m.ctube([X(0.06, 0.08, 1.16), X(0.065, 0.12, 1.09), X(0.035, 0.12, 1.035)], [0.026, 0.014, 0.013], [FUR, BONEC, BONEC], 'feet', n=5, sub=2, mat='hide')
        for k in (-1, 0, 1):
            m.claw(X(0.035, 0.12 + 0.016 * k, 1.035), X(-0.5, 0.25 * k, -1), 0.045, 0.009, 'feet', col=C('#d8c8a8'), n=4)
    with m.keep():         # ---- the cherries
        R = C('#c01830'); ST = C('#6a8a34'); top = V((0, 0.12, 1.005))
        m.bone('ch1', top, 'loot'); m.bone('ch2', top, 'loot')
        for b, (x, y, z, r) in (('ch1', (0.075, 0.09, 0.83, 0.074)), ('ch2', (-0.07, 0.14, 0.79, 0.07))):
            c = V((x, y, z)); m.ctube([top + V((0, 0, 0.02)), top.lerp(c, 0.5) + V((x * 0.35, 0, 0.02)), c + V((0, 0, r * 0.75))], [0.009, 0.007, 0.01], ST, b, n=5, sub=2, mat='wax')
            pc = m.ell(c, (r, r, r * 0.95), R, b, fuse=None, mat='wax', sub=3); m.ball(c + V((-0.02, -0.035, r * 0.68)), 0.014, (1, 0.9, 0.9), b, sub=1, mat='gloss')
        m.shard(top + V((0, 0, 0.012)), (0.5, 0.6, 0.35), (0, -0.2, 1), 0.13, 0.036, 0.01, 'quill', C('#5fa838'), 'loot', mat='wax', closed=True, curl=0.3)
    # ---------------------------------------------------------------- motion
    m.spring('ch1', (0.075, 0.09, 0.83), f=1.9, damp=0.12, limit=50); m.spring('ch2', (-0.07, 0.14, 0.79), f=2.1, damp=0.12, limit=50)
    for b, sx in (('earL', 1), ('earR', -1)):
        m.spring(b, (sx * 0.24, -0.08, 1.8), f=6, damp=0.2, limit=35, gain=1.0)

    def flap(t, n, amp=44, base=6, sweep=8, ph=0.0):
        a, b, c = sn(t * n, ph), sn(t * n, ph - 0.12), sn(t * n, ph - 0.22)
        out = {}
        for s_, sx in (('L', 1), ('R', -1)):
            out['wing%s1' % s_] = P(rot=(0, -sx * (base + amp * a), -sx * sweep * sn(t * n, ph + 0.25))); out['wing%s2' % s_] = P(rot=(0, -sx * (amp * 0.62 * b - 6), 0)); out['wing%s3' % s_] = P(rot=(0, -sx * (amp * 0.6 * c), 0))
        out['body'] = P(loc=(0, 0, -0.045 * a * amp / 44))
        return out

    def idle(t):            # flutters on the spot; the cherries keep pulling it down
        dip = bump(t, 0.5, 0.6, 0.8); look = pulse(t, 0.1, 0.15, 0.32, 0.4)
        return merge(flap(t, 8, 40), {'body': P(loc=(0.05 * sn(t), 0.03 * sn(t * 2), -0.12 * dip + 0.03 * sn(t)), rot=(6 + 12 * dip, 5 * sn(t), 0)), 'head': P(rot=(12 * look, 14 * look, 26 * look - 16 * dip)), 'earL': P(rot=(14 * bump(t, 0.3, 0.33, 0.38), 0, 0)), 'feet': P(rot=(8 * sn(t * 4), 0, 0))}, lids(t, 0.05, 0.55, 0.62, 0.9))
    m.clip('idle', 2.4, idle, True)
    m.clip('move', 0.5, lambda t: merge(flap(t, 2, 48, 4, 14), {'body': P(rot=(20, 0, 3 * sn(t)), loc=(0, 0, 0.02)), 'head': P(rot=(-14, 0, 0)), 'feet': P(rot=(26, 0, 0)), 'earL': P(rot=(-24, 0, 0)), 'earR': P(rot=(-24, 0, 0))}), True)

    def attack(t):          # climbs, folds, and arrives teeth first
        w = pulse(t, 0.0, 0.17, 0.21, 0.31); k = snap(t, 0.24, 0.36) * (1 - seg(t, 0.52, 1.0)); fo = bump(t, 0.2, 0.3, 0.42); sh = pulse(t, 0.36, 0.4, 0.55, 0.7)
        return merge(flap(t, 3, 40 * (1 - fo), 6 + 40 * w - 26 * k + 20 * fo, 8 + 34 * fo), {'body': P(loc=(0, 0.14 * w - 0.34 * k, 0.17 * w - 0.3 * k), rot=(-26 * w + 30 * k, 0, 8 * sn(t * 7) * sh)), 'head': P(rot=(-16 * w - 8 * k, 0, 12 * sn(t * 7, 0.1) * sh)), 'jaw': P(rot=(42 * bump(t, 0.1, 0.27, 0.38) + 8 * sh, 0, 0)), 'feet': P(rot=(30 * k - 14 * w, 0, 0)),
                     'earL': P(rot=(-34 * k, 0, 0)), 'earR': P(rot=(-34 * k, 0, 0))})
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.35, 1.0))
        return merge(flap(t, 2, 26, 26 * k), {'body': P(loc=(0.04 * k, 0.16 * k, 0.05 * k), rot=(-24 * k, 26 * k, 16 * k)), 'head': P(rot=(-14 * k, 0, 18 * k)), 'jaw': P(rot=(34 * k, 0, 0)), 'lids': P(rot=(88 * k, 0, 0))})
    m.clip('hit', 0.36, hit, False)

    def death(t):           # forgets to flap; notices; too late
        sp = seg(t, 0.0, 0.42); fall = max(0.0, (t - 0.06) / 0.36); f = min(1.0, fall * fall) if t > 0.06 else 0; b = bump(t, 0.42, 0.5, 0.6); la = seg(t, 0.4, 0.52); tw = bump(t, 0.72, 0.76, 0.82) + bump(t, 0.84, 0.88, 0.93)
        up = bump(t, 0.02, 0.14, 0.34)
        p = {'body': P(loc=(0, 0.02, -1.13 * f + 0.07 * b), rot=(-88 * sp, 0, 200 * sp * 0 + 14 * la)), 'head': P(rot=(-10 * la, 22 * la, 0)), 'jaw': P(rot=(30 * up + 24 * la, 0, 0)), 'lids': P(rot=(96 * la, 0, 0)), 'feet': P(rot=(-36 * la, 0, 0)), 'loot': P(loc=(0.16 * la, 0, 0), rot=(60 * la, 0, 40 * la)), 'earL': P(rot=(0, 24 * la, 0)), 'earR': P(rot=(0, -8 * la, 0))}
        for s_, sx in (('L', 1), ('R', -1)):
            fl = 40 * sn(t * 6) * up
            p['wing%s1' % s_] = P(rot=(0, -sx * (fl + 52 * f * (1 - la) - 4 * la + 9 * tw), 0)); p['wing%s2' % s_] = P(rot=(0, -sx * (fl * 0.6 + 26 * f * (1 - la)), -sx * 16 * la)); p['wing%s3' % s_] = P(rot=(0, -sx * (fl * 0.5 - 6 * la), 0))
        return p
    m.clip('death', 1.1, death, False)


# ------------------------------------------------------------------ mon_spider
# The Thicket Weaver has been through the till: a proper barcode across its back, on a label nobody can peel off.
# Fuzzy knees, eight eyes with opinions, and legs that never all agree.

@beast('mon_spider', tris=8800, size=0.65)
def mon_spider(m):
    HAIR = C('#5a4a78'); DARKS = C('#2e2644'); PALE = C('#b9a3cf'); JOINT = C('#e0a45a'); LABEL = C('#f6efdc'); INK = C('#1a1620'); FANG = C('#3a2030'); VEN = C('#b7f04a')
    m.bone('body', (0, 0, 0.36)); m.bone('abd', (0, 0.1, 0.38), 'body'); m.bone('fangs', (0, -0.27, 0.33), 'body'); m.bone('fangL', (0.05, -0.27, 0.31), 'fangs'); m.bone('fangR', (-0.05, -0.27, 0.31), 'fangs')
    m.bone('lids', (0, -0.25, 0.42), 'body')
    m.ell((0, -0.1, 0.36), (0.175, 0.2, 0.125), HAIR, 'body', mat='fur', sub=3)
    m.ell((0, -0.22, 0.375), (0.125, 0.1, 0.1), HAIR, 'body', mat='fur')
    m.ell((0, 0.38, 0.47), (0.27, 0.31, 0.245), HAIR, 'abd', mat='fur', rot=(-14, 0, 0), sub=3)
    m.ell((0, 0.62, 0.42), (0.13, 0.14, 0.12), HAIR, 'abd', mat='fur')
    m.cap((0, 0.02, 0.38), (0, 0.14, 0.41), 0.075, 0.085, HAIR, 'abd', mat='fur')
    m.fuse_tris = {'a': 1900}
    m.paint((0, 0.4, 0.68), (0.28, 0.36, 0.2), DARKS, 0.7, 0.3); m.paint((0, -0.08, 0.49), (0.12, 0.2, 0.08), DARKS, 0.8, 0.3); m.paint((0, 0.3, 0.25), (0.25, 0.3, 0.1), PALE, 0.5)
    # ---- the label sits on the skin; find the skin analytically
    c0, rx, ry, rz = V((0, 0.38, 0.47)), 0.27, 0.31, 0.245; Ra = rotm((-14, 0, 0))

    def back(x, w):          # x across, w along the back (metres of arc from the top)
        a = w / ry; e = V((x / rx, math.sin(a) * math.sqrt(max(0, 1 - (x / rx) ** 2)), math.cos(a) * math.sqrt(max(0, 1 - (x / rx) ** 2))))
        n = Ra @ V((e.x / rx, e.y / ry, e.z / rz)); return c0 + Ra @ V((e.x * rx, e.y * ry, e.z * rz)), n.normalized()

    def flow(p, n):
        return Vector((n.x * 0.5, 1.0, -0.2)) if p.y > 0.08 else Vector((n.x * 0.4, 0.9, 0.1))

    def region(p, n):
        if p.y > 0.12:
            if n.z > 0.45 and abs(p.x) < 0.2 and 0.18 < p.y < 0.58:
                return 0
            return 1.15
        return 0 if p.y < -0.2 else 0.62
    m.coat(region, flow, L=0.12, W=0.019, H=0.013, gap=0.056, lift=0.32, curl=0.12, tone=(0.45, 1.0, 1.9), bend=0.3, jit=0.2, soft=0.6)
    with m.keep():
        def patch(x0, x1, w0, w1, off, col, nx=6, nw=5, ragged=0.0):
            v, vc, f = [], [], []
            for j in range(nw + 1):
                for i in range(nx + 1):
                    x, w = lerp(x0, x1, i / nx), lerp(w0, w1, j / nw)
                    if ragged and (i in (0, nx) or j in (0, nw)):
                        x += ragged * math.sin(j * 4.1 + i); w += ragged * math.sin(i * 3.3 + j)
                    p, n = back(x, w); v.append(p + n * off); vc.append(col)
            for j in range(nw):
                for i in range(nx):
                    q = (j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i); nn = (v[q[1]] - v[q[0]]).cross(v[q[3]] - v[q[0]])
                    f.append(q if nn.z > 0 else tuple(reversed(q)))
            m.mesh(v, f, vc, 'abd', 'paper', 180)
        patch(-0.185, 0.185, -0.17, 0.2, 0.012, LABEL, ragged=0.007)
        patch(-0.2, 0.2, -0.185, 0.215, 0.004, dark(LABEL, 0.55), nx=6, nw=5, ragged=0.006)
        x = -0.155
        for w_, g in ((0.03, 0.014), (0.012, 0.014), (0.02, 0.02), (0.045, 0.014), (0.012, 0.012), (0.026, 0.02), (0.014, 0.014), (0.036, 0.0)):
            patch(x, x + w_, -0.145, 0.125, 0.018, INK, nx=1, nw=5); x += w_ + g
        for k in range(6):
            patch(-0.13 + 0.047 * k, -0.105 + 0.047 * k, 0.15, 0.178, 0.018, INK, nx=1, nw=1)
    # ---- eyes: two that mean it, six that are just looking
    for sx in (1, -1):
        m.orb((sx * 0.058, -0.292, 0.425), 0.05, (sx * 0.28, -1, 0.38), 'body', iris='#c8ff4a', white=C('#141020'), pupil=0.4, iris_r=1.05, glow=True, lid=DARKS, lid_open=36, lid_tilt=24, lidbone='lids', n=9)
        for (x, y, z, r) in ((0.12, -0.262, 0.44, 0.026), (0.1, -0.235, 0.478, 0.02), (0.145, -0.215, 0.462, 0.018)):
            m.ball((sx * x, y, z), r, C('#c8ff4a'), 'body', mat='lamp', sub=1); m.ball((sx * (x + 0.004), y - r * 0.72, z + 0.004), r * 0.5, INK, 'body', sub=1, mat='gloss')
        fb = 'fangL' if sx > 0 else 'fangR'
        m.ctube([(sx * 0.05, -0.27, 0.34), (sx * 0.056, -0.33, 0.315), (sx * 0.052, -0.35, 0.26)], [0.04, 0.045, 0.03], [HAIR, HAIR, DARKS], fb, n=7, sub=2, mat='hide')
        m.ctube([(sx * 0.052, -0.35, 0.27), (sx * 0.045, -0.37, 0.215), (sx * 0.022, -0.35, 0.15)], [0.024, 0.017, 0.003], [FANG, FANG, C('#e8d8c0')], fb, n=6, sub=2, mat='gloss')
        m.ball((sx * 0.022, -0.349, 0.143), 0.013, VEN, fb, mat='gloss', sub=1)
        for k in range(3):        # moustache
            m.shard((sx * (0.03 + 0.03 * k), -0.345, 0.355), (sx * (0.3 + 0.3 * k), -0.5, -0.5), (0, -1, 0.6), 0.075, 0.014, 0.01, 'lock', (DARKS, HAIR, PALE), 'fangs', closed=True)
        m.ctube([(sx * 0.1, -0.25, 0.34), (sx * 0.15, -0.38, 0.36), (sx * 0.13, -0.47, 0.25)], [0.028, 0.024, 0.03], [HAIR, HAIR, PALE], 'fangs', n=6, sub=2, mat='hide')       # feelers
    # ---- legs
    LEGS = []
    for i, (ang, kr, kz, ar) in enumerate(((-58, 0.43, 0.66, 0.74), (-20, 0.43, 0.67, 0.72), (18, 0.43, 0.68, 0.74), (56, 0.47, 0.7, 0.82))):
        for sx in (1, -1):
            nm = 'leg%s%d' % ('L' if sx > 0 else 'R', i)
            d = V((sx * math.cos(math.radians(ang)), math.sin(math.radians(ang)), 0)); o = V((0, -0.07, 0))
            hip, knee, ank, tip = o + d * 0.13 + V((0, 0, 0.36)), o + d * kr + V((0, 0, kz)), o + d * ar + V((0, 0, 0.13)), o + d * (ar + 0.05) + V((0, 0, 0.012))
            m.leg(nm, hip, knee, ank); LEGS.append((nm, sx, i, d))
            e1 = (knee - hip).normalized() * 0.035; e2 = (ank - knee).normalized() * 0.035
            m.ctube([hip, hip.lerp(knee, 0.45), knee - e1, knee + e2, knee.lerp(ank, 0.5), ank - e2 * 0.7, ank + (tip - ank) * 0.25, tip], [0.036, 0.042, 0.033, 0.034, 0.03, 0.022, 0.02, 0.005],
                    [HAIR, HAIR, JOINT, JOINT, DARKS, JOINT, DARKS, INK], bones=[nm, nm, nm, nm + '2', nm + '2', nm + '2', nm + '3', nm + '3'], n=6, sub=1, mat='hide')
            for (a, b, bn, ts, c_) in ((hip, knee, nm, (0.35, 0.7), HAIR), (knee, ank, nm + '2', (0.12, 0.45), HAIR)):
                dd = (b - a).normalized(); sd = V((0, 0, 1)).cross(dd).normalized(); u = dd.cross(sd)
                for t in ts:
                    for q in (u, sd, -sd):
                        m.shard(a.lerp(b, t) + q * 0.026, dd * 0.8 + q * 0.85, q, 0.085, 0.012, 0.009, 'tuft', (DARKS, c_, PALE), bn, closed=True)
    m.scale_all(0.92)
    for _i, L_ in enumerate(LEGS):
        pass
    # ---------------------------------------------------------------- motion
    def tap(t, *pairs):
        out = {}
        for nm, a, h, dx, dy in pairs:
            k = bump(t, a, a + 0.03, a + 0.07) + bump(t, a + 0.08, a + 0.11, a + 0.16)
            out['#' + nm] = P(loc=(dx * k, dy * k, h * k))
        return out

    def idle(t):            # breathing, drumming its fingers, settling the label
        br = sn(t * 2); sh = pulse(t, 0.62, 0.66, 0.78, 0.84)
        return merge({'body': P(loc=(0, 0, 0.012 * br), rot=(1.5 * sn(t), 0, 3 * sn(t))), 'abd': P(rot=(2.5 * br, 0, 7 * sn(t * 10) * sh), s=(1 + 0.025 * br, 1, 1 + 0.02 * br)), 'fangL': P(rot=(0, 9 * bump(t, 0.2, 0.24, 0.3), 0)), 'fangR': P(rot=(0, -9 * bump(t, 0.24, 0.28, 0.34), 0))},
                     tap(t, ('legL0', 0.1, 0.09, 0, -0.04), ('legL1', 0.14, 0.06, 0, -0.02), ('legR0', 0.42, 0.1, 0, -0.05), ('legR3', 0.7, 0.06, 0, 0.02)), lids(t, 0.05, 0.38, 0.6, deg=80))
    m.clip('idle', 2.4, idle, True)

    def move(t):            # two sets of four, front pair reaching
        p = {'body': P(loc=(0.01 * sn(t), 0, 0.012 * sn(t * 2, 0.1)), rot=(0, 2 * sn(t), 4 * sn(t))), 'abd': P(rot=(4 * sn(t * 2), 0, -8 * sn(t)))}
        for nm, sx, i, d in LEGS:
            ph = ((i + (0 if sx > 0 else 1)) % 2) * 0.5 + i * 0.06
            p.update({'#' + nm: step(t, ph, 0.55, 0.3, 0.13, arm=(0, 0.1), heel=0, reach=0)})
        return p
    m.clip('move', 0.44, move, True)

    def attack(t):          # rears up on the back four, front legs like a boxer, then all of it comes down
        w = pulse(t, 0.0, 0.17, 0.21, 0.32); k = snap(t, 0.25, 0.37) * (1 - seg(t, 0.54, 1.0)); bite = bump(t, 0.3, 0.4, 0.5) + bump(t, 0.48, 0.54, 0.64)
        p = {'body': P(loc=(0, 0.08 * w - 0.2 * k, 0.06 * w - 0.07 * k), rot=(-30 * w + 13 * k, 0, 0)), 'abd': P(rot=(20 * w - 12 * k, 0, 0)), 'fangL': P(rot=(-30 * w - 12 * k + 26 * bite, 22 * w, 0)), 'fangR': P(rot=(-30 * w - 12 * k + 26 * bite, -22 * w, 0)), 'lids': P(rot=(-12 * w, 0, 0))}
        for nm, sx, i, d in LEGS:
            if i == 0:
                p['#' + nm] = P(loc=(-0.05 * sx * w - 0.1 * sx * k, 0.08 * w - 0.22 * k, 0.55 * w + 0.03 * bump(t, 0.4, 0.5, 0.7)))
            elif i == 1:
                p['#' + nm] = P(loc=(0.04 * sx * w, 0.0 * w - 0.14 * k, 0.24 * w))
        return p
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.3, 1.0))
        p = {'body': P(loc=(0, 0.09 * k, -0.1 * k), rot=(-10 * k, 6 * k, 9 * k)), 'abd': P(rot=(16 * k, 0, 10 * k)), 'lids': P(rot=(80 * k, 0, 0)), 'fangL': P(rot=(0, 24 * k, 0)), 'fangR': P(rot=(0, -24 * k, 0))}
        for nm, sx, i, d in LEGS:
            if i == 0:
                p['#' + nm] = P(loc=(-0.12 * sx * k, 0.08 * k, 0.2 * k))
        return p
    m.clip('hit', 0.36, hit, False)

    def death(t):           # hops, rolls on its back, and folds up like a cheap umbrella; one leg reopens
        up = bump(t, 0.0, 0.16, 0.36); a = seg(t, 0.1, 0.4); b = bump(t, 0.4, 0.47, 0.56); cu = seg(t, 0.3, 0.62); tw = bump(t, 0.7, 0.76, 0.84)
        p = {'body': P(loc=(0, 0.0, 0.34 * up - 0.02 * a + 0.03 * b), rot=(0, 178 * a, 12 * a)), 'abd': P(rot=(-10 * a, 0, 0)), 'lids': P(rot=(90 * a, 0, 0)), 'fangL': P(rot=(0, 14 * a, 0)), 'fangR': P(rot=(0, -14 * a, 0))}
        for nm, sx, i, d in LEGS:
            ax = d.cross(V((0, 0, 1))); q = tw * (1 if nm == 'legR1' else 0.12) + 0.06 * sn(t * 9, i * 0.3) * a * (1 - cu)
            k = seg(t, 0.02, 0.14)
            p['#' + nm] = P(s=(1 - k, 1, 1)); p[nm] = P(rot=spin(ax, 10 * k - 72 * cu * (1 - q * 0.6))); p[nm + '2'] = P(rot=spin(ax, 26 * a * (1 - cu) - 58 * cu * (1 - q))); p[nm + '3'] = P(rot=spin(ax, -40 * cu * (1 - q)))
        return p
    m.clip('death', 1.2, death, False)


# ------------------------------------------------------------------ mon_wasp
# It went into the jam jar and came out wearing the lid. A gingham beret, jam on its chin, a waist like a wine glass
# and hazard tape all the way down to a sting that means business.

@beast('mon_wasp', tris=8200, size=0.8)
def mon_wasp(m):
    YEL = C('#e8a81e'); BLK = C('#1b1519'); FUZZ = C('#c98a2a'); LEG = C('#c47a1e'); JAM = C('#a01230'); WING = C('#e8dcb8')
    m.keep_col(BLK, JAM)
    m.bone('body', (0, -0.02, 1.34)); m.bone('head', (0, -0.17, 1.38), 'body'); m.bone('jawL', (0.035, -0.3, 1.3), 'head'); m.bone('jawR', (-0.035, -0.3, 1.3), 'head'); m.bone('hat', (0.03, -0.2, 1.5), 'head')
    m.bone('antL', (0.05, -0.29, 1.46), 'head'); m.bone('antR', (-0.05, -0.29, 1.46), 'head'); m.bone('lids', (0, -0.25, 1.41), 'head')
    m.bone('abd1', (0, 0.15, 1.33), 'body'); m.bone('abd2', (0, 0.42, 1.24), 'abd1'); m.bone('legs', (0, -0.05, 1.24), 'body'); m.bone('legsB', (0, 0.06, 1.24), 'body')
    m.ell((0, -0.01, 1.36), (0.155, 0.185, 0.15), FUZZ, 'body', mat='fur', sub=3)
    m.ell((0, -0.23, 1.38), (0.15, 0.105, 0.135), YEL, 'head', mat='chitin', sub=3)
    m.ell((0, -0.29, 1.31), (0.075, 0.06, 0.07), YEL, 'head', mat='chitin')
    m.cap((0, 0.12, 1.34), (0, 0.2, 1.325), 0.05, 0.03, BLK, 'body', mat='chitin')
    m.fuse_tris = {'a': 1500}
    m.paint((0, 0.02, 1.5), (0.09, 0.2, 0.08), BLK, 0.9, 0.4); m.paint((0, -0.3, 1.45), (0.05, 0.06, 0.07), BLK, 0.8)

    def region(p, n):
        return 0 if p.y < -0.15 or p.y > 0.13 else 1.0
    m.coat(region, lambda p, n: Vector((n.x * 0.5, 0.8, -0.3)), L=0.085, W=0.019, H=0.012, gap=0.042, lift=0.3, curl=0.1, tone=(0.4, 1.0, 1.7), bend=0.3, jit=0.2, soft=0.7)
    # ---- abdomen: nested bells, black then yellow
    A = [V((0, 0.17, 1.33)), V((0, 0.26, 1.325)), V((0, 0.37, 1.29)), V((0, 0.48, 1.225)), V((0, 0.57, 1.13)), V((0, 0.63, 1.02)), V((0, 0.655, 0.92))]
    Rr = (0.055, 0.115, 0.15, 0.152, 0.128, 0.09, 0.05)
    for i in range(6):
        ax = (A[i + 1] - A[i]); L = ax.length * 1.42; c = BLK if i % 2 == 0 else YEL; r0, r1 = Rr[i], Rr[i + 1]
        pc = m.lathe([(r0 * 0.55, -0.02), (r0 * 0.95, 0.0), (lerp(r0, r1, 0.6) * 1.03, L * 0.45), (r1 * 1.1, L * 0.86), (r1 * 1.08, L), (r1 * 0.7, L * 0.96)], c, 'abd1' if i < 2 else 'abd2', base=A[i], axis=ax, n=20, mat='chitin', thr=50)
        pc['tint'] = 0.0 if c == BLK else None
        dd = ax.normalized()
        vc = []
        for v in pc['v']:
            u = (v - A[i]).dot(dd) / L; vc.append(mix(dark(c, 0.55), light(c, 0.1), smooth01(u * 1.3)) if c == YEL else mix(c, light(c, 0.12), u))
        pc['vc'] = vc
        if c == YEL:          # the scallops on the tape
            for k in range(5):
                a = math.pi * (k - 2) / 5; u = dd.cross(V((1, 0, 0))).normalized(); u = u if u.z > 0 else -u; q = (u * math.cos(a) + V((1, 0, 0)) * math.sin(a))
                m.shard(A[i] + dd * L * 0.2 + q * (lerp(r0, r1, 0.4) * 1.05 + 0.004), dd + q * ((r1 - r0) / L), q, L * 0.55, 0.026, 0.006, 'tuft', BLK, 'abd1' if i < 2 else 'abd2', mat='chitin', closed=True, tint=0.0)
    m.ctube([A[6], A[6] + V((0, 0.005, -0.1)), A[6] + V((0, -0.035, -0.22))], [0.034, 0.018, 0.002], [BLK, C('#6a4030'), C('#f0dcb0')], 'abd2', n=7, sub=3, mat='gloss', tint=0.0)
    m.ball(A[6] + V((0, -0.036, -0.225)), 0.014, C('#b7f04a'), 'abd2', mat='gloss', sub=1)
    for sx in (1, -1):
        s_ = 'L' if sx > 0 else 'R'
        # ---- eyes: big wraparound ones, cross about it
        m.orb((sx * 0.092, -0.262, 1.405), 0.076, (sx * 0.62, -1, 0.35), 'head', iris='#ff5a26', white=C('#5a1410'), pupil=0.4, iris_r=1.1, glow=True, lid=BLK, lid_open=36, lid_tilt=24, low=-64, lidbone='lids', n=11, lid_mat='chitin')
        m.ctube([(sx * 0.045, -0.31, 1.455), (sx * 0.09, -0.4, 1.56), (sx * 0.15, -0.5, 1.54), (sx * 0.17, -0.55, 1.47)], [0.014, 0.011, 0.012, 0.017], [BLK, BLK, LEG, BLK], 'ant' + s_, n=5, sub=2, mat='chitin', tint=0.0)
        m.ctube([(sx * 0.05, -0.3, 1.285), (sx * 0.075, -0.36, 1.255), (sx * 0.02, -0.4, 1.225)], [0.024, 0.02, 0.004], [LEG, C('#8a3a1c'), BLK], 'jaw' + s_, n=6, sub=2, mat='gloss')
        # ---- legs, dangling
        for i, (bn, y, kx, ky, kz, fx, fy, fz) in enumerate((('legs', -0.1, 0.2, -0.2, 1.24, 0.17, -0.27, 1.02), ('legs', -0.02, 0.24, -0.03, 1.25, 0.22, -0.05, 0.98), ('legsB', 0.07, 0.22, 0.15, 1.25, 0.23, 0.26, 0.9))):
            m.ctube([(sx * 0.08, y, 1.26), (sx * kx, ky, kz), (sx * fx * 0.95, (ky + fy) / 2, (kz + fz) / 2), (sx * fx, fy, fz), (sx * (fx + 0.03), fy - 0.04, fz - 0.05)], [0.022, 0.024, 0.017, 0.013, 0.005], [BLK, LEG, LEG, BLK, BLK], bn, n=5, sub=1, mat='chitin')
        # ---- wings: amber glass with leading
        for nm, root, tipd, L, W, ph in (('wingF', (0.09, 0.0, 1.49), (0.82, 0.55, 0.32), 0.7, 0.13, 0), ('wingB', (0.085, 0.07, 1.46), (0.72, 0.85, 0.12), 0.48, 0.1, 1)):
            b = m.bone(nm + s_, (sx * root[0], root[1], root[2]), 'body'); r_ = V((sx * root[0], root[1], root[2])); d = V((sx * tipd[0], tipd[1], tipd[2])).normalized(); sd = V((0, 0, 1)).cross(d).normalized(); sd = sd if sd.y > 0 else -sd; u = d.cross(sd); u = u if u.z > 0 else -u
            rows = ((0.0, -0.1, 0.1), (0.16, -0.32, 0.4), (0.4, -0.5, 0.95), (0.65, -0.55, 1.15), (0.86, -0.42, 0.95), (1.0, 0.05, 0.4)); v, vc, va, f = [], [], [], []
            for (t, a, e) in rows:
                for j in range(5):
                    q = j / 4; v.append(r_ + d * (L * t) + sd * (W * lerp(a, e, q)) + u * (0.02 * math.sin(q * math.pi) + 0.03 * t * t)); edge = 1.0 if j == 0 or t == 0 else 0.0
                    vc.append(mix(mix(WING, C('#d8a24a'), 0.6 * (1 - t)), BLK, edge)); va.append(0.95 if edge else 0.5 + 0.12 * (j == 4))
            for i in range(5):
                for j in range(4):
                    q = (i * 5 + j, i * 5 + j + 1, i * 5 + j + 6, i * 5 + j + 5); nn = (v[q[1]] - v[q[0]]).cross(v[q[3]] - v[q[0]]); f.append(q if nn.dot(u) > 0 else tuple(reversed(q)))
            m.mesh(v, f, vc, b, 'film', 180, va=va, vt=[0.35] * len(v))
            for (t1, q1, t2, q2) in ((0.0, 0.0, 0.92, 0.2), (0.12, 0.4, 0.78, 0.75), (0.4, 0.28, 0.5, 0.95)):
                g = lambda t, q: r_ + d * (L * t) + sd * (W * lerp(-0.45, 1.0, q) * min(1, 0.25 + t * 2.4)) + u * (0.02 * math.sin(q * math.pi) + 0.03 * t * t + 0.004)
                m.ctube([g(t1, q1), g((t1 + t2) / 2, (q1 + q2) / 2), g(t2, q2)], [0.009, 0.007, 0.003], BLK, b, n=3, sub=1, caps=False, mat='chitin', tint=0.0)
    with m.keep():
        # ---- the lid: gingham over tin, frilled under a string, worn to one side
        c = V((0.035, -0.165, 1.52)); az = V((0.3, 0.1, 1)).normalized(); ax = V((1, 0, 0)); ax = (ax - az * ax.dot(az)).normalized(); ay = az.cross(ax)
        RW = ((0.0, 0.03), (0.045, 0.03), (0.09, 0.03), (0.121, 0.034), (0.13, 0.014), (0.124, -0.004), (0.165, -0.022), (0.176, -0.038)); N = 24; v, vc, f = [], [], []
        for i, (r, z) in enumerate(RW):
            for k in range(N):
                a = math.tau * k / N; rr = r * (1 + (0.06 * math.sin(a * 8) if i >= 6 else 0)); x, y = math.cos(a) * rr, math.sin(a) * rr
                v.append(c + ax * x + ay * y + az * (z + (0.01 * math.sin(a * 8 + 1) if i >= 6 else 0)))
                q = ((int(math.floor(x / 0.034 + 100)) % 2) + (int(math.floor(y / 0.034 + 100)) % 2)) if i < 5 else (k // 2 % 2) * 2 if i >= 6 else 1
                vc.append([C('#fbf4e6'), C('#e2736a'), C('#c41f24')][q])
        for i in range(len(RW) - 1):
            for k in range(N):
                f.append((i * N + k, (i + 1) * N + k, (i + 1) * N + (k + 1) % N, i * N + (k + 1) % N))
        for q in [tuple(reversed(q)) for q in f[6 * N:]]:
            f.append(q)
        nn = (v[f[3 * N][1]] - v[f[3 * N][0]]).cross(v[f[3 * N][2]] - v[f[3 * N][0]])
        if nn.dot(v[f[3 * N][0]] - c) < 0:
            f = [tuple(reversed(q)) for q in f]
        m.mesh(v, f, vc, 'hat', 'cloth', 50)
        cell, Rt = 0.0335, 0.118; v, vc, f = [], [], []          # the gingham itself: square cells laid over the dome, trimmed to the rim
        for iy in range(-4, 4):
            for ix in range(-4, 4):
                q = []
                for (dx, dy) in ((0, 0), (1, 0), (1, 1), (0, 1)):
                    x, y = (ix + dx) * cell, (iy + dy) * cell; r = math.hypot(x, y)
                    if r > Rt:
                        x, y = x * Rt / r, y * Rt / r; r = Rt
                    q.append(c + ax * x + ay * y + az * (0.0555 - 0.0165 * (r / Rt) ** 3.2))
                if (q[1] - q[0]).cross(q[3] - q[0]).length + (q[2] - q[1]).cross(q[3] - q[2]).length < 2e-4:
                    continue
                k = (ix % 2) + (iy % 2); col = [C('#fbf4e6'), C('#e0665c'), C('#b8161d')][k]; o = len(v); v += q; vc += [col] * 4; f.append((o, o + 1, o + 2, o + 3))
        if (v[f[20][1]] - v[f[20][0]]).cross(v[f[20][2]] - v[f[20][0]]).dot(az) < 0:
            f = [tuple(reversed(q)) for q in f]
        m.mesh(v, f, vc, 'hat', 'cloth', 180, nb=(az, 0.5))
        P0 = [c + (ax * math.cos(math.tau * k / 12) + ay * math.sin(math.tau * k / 12)) * 0.131 + az * 0.002 for k in range(13)]
        m.ctube(P0, 0.01, C('#d9b36a'), 'hat', n=5, sub=1, caps=False, mat='cloth')
        for s2 in (1, -1):
            b0 = c - ay * 0.132; m.ctube([b0, b0 - ay * 0.035 + ax * 0.05 * s2 + az * 0.03, b0 - ay * 0.03 + ax * 0.06 * s2 - az * 0.01, b0], [0.008, 0.008, 0.008, 0.006], C('#d9b36a'), 'hat', n=4, sub=2, mat='cloth')
            m.ctube([b0, b0 - ay * 0.03 + ax * 0.03 * s2 - az * 0.05], [0.008, 0.006], C('#d9b36a'), 'hat', n=4, sub=1, mat='cloth')
        # ---- jam
        m.ell((0.012, -0.342, 1.315), (0.042, 0.022, 0.034), JAM, 'head', fuse=None, mat='gloss', sub=2); m.ctube([(0.02, -0.35, 1.3), (0.024, -0.352, 1.25), (0.022, -0.348, 1.215)], [0.014, 0.009, 0.015], JAM, 'head', n=6, sub=2, mat='gloss')
    # ---------------------------------------------------------------- motion
    m.spring('abd2', A[6], f=2.6, damp=0.3, limit=35, gain=0.8); m.spring('legs', (0, -0.15, 0.98), f=2.4, damp=0.2, limit=40); m.spring('legsB', (0, 0.25, 0.88), f=2.0, damp=0.2, limit=45)
    for b, sx in (('antL', 1), ('antR', -1)):
        m.spring(b, (sx * 0.15, -0.5, 1.52), f=5, damp=0.15, limit=40)
    m.spring('hat', (0.06, -0.2, 1.72), f=5, damp=0.18, limit=14)

    def buzz(t, n, amp=34, base=8):
        out = {}
        for s_, sx in (('L', 1), ('R', -1)):
            out['wingF' + s_] = P(rot=(0, -sx * (base + amp * sn(t * n)), -sx * 6 * sn(t * n, 0.25))); out['wingB' + s_] = P(rot=(0, -sx * (base + amp * 0.9 * sn(t * n, -0.08)), 0))
        return out

    def idle(t):            # hangs in the air, twitches sideways, adjusts the hat
        z1, z2 = snap(t, 0.22, 0.28) * (1 - seg(t, 0.44, 0.56)), snap(t, 0.6, 0.66) * (1 - seg(t, 0.8, 0.94)); hat = bump(t, 0.44, 0.48, 0.52) + bump(t, 0.52, 0.55, 0.6)
        return merge(buzz(t, 22), {'body': P(loc=(0.12 * z1 - 0.1 * z2, 0.04 * sn(t), 0.035 * sn(t * 2)), rot=(4 * sn(t), 14 * bump(t, 0.2, 0.25, 0.32) - 14 * bump(t, 0.58, 0.63, 0.7), 0)), 'head': P(rot=(4, 8 * z1, 16 * z1 - 18 * z2)), 'abd1': P(rot=(5 * sn(t * 2, 0.2), 0, 0)), 'jawL': P(rot=(0, 0, 14 * hat)), 'jawR': P(rot=(0, 0, -14 * hat)), 'hat': P(rot=(-7 * hat, 0, 0))}, lids(t, 0.1, 0.46, 0.86, deg=84))
    m.clip('idle', 2.4, idle, True)
    m.clip('move', 0.5, lambda t: merge(buzz(t, 5, 36, 10), {'body': P(rot=(17, 3 * sn(t), 0), loc=(0, 0, 0.03 * sn(t * 2))), 'head': P(rot=(-13, 0, 3 * sn(t))), 'abd1': P(rot=(14 + 5 * sn(t * 2), 0, 0)), 'legs': P(rot=(26, 0, 0)), 'legsB': P(rot=(26, 0, 0))}), True)

    def attack(t):          # tucks the tail up under itself, and jabs
        w = pulse(t, 0.0, 0.17, 0.22, 0.32); k = snap(t, 0.24, 0.35) * (1 - seg(t, 0.5, 1.0))
        return merge(buzz(t, 6, 34, 8 + 26 * w), {'body': P(loc=(0, 0.14 * w - 0.32 * k, 0.12 * w - 0.12 * k), rot=(-16 * w - 46 * k, 0, 0)), 'head': P(rot=(16 * w + 36 * k, 0, 0)), 'abd1': P(rot=(-26 * w - 34 * k, 0, 0)), 'abd2': P(rot=(-24 * w - 30 * k, 0, 0)), 'jawL': P(rot=(0, 0, 26 * w)), 'jawR': P(rot=(0, 0, -26 * w)), 'legs': P(rot=(-30 * k, 0, 0)), 'legsB': P(rot=(20 * w - 40 * k, 0, 0))})
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.35, 1.0))
        return merge(buzz(t, 3, 24), {'body': P(loc=(0.04 * k, 0.16 * k, 0.06 * k), rot=(-22 * k, 18 * k, 18 * k)), 'head': P(rot=(-14 * k, 0, 14 * k)), 'hat': P(loc=(0, 0, 0.06 * k), rot=(-12 * k, 0, 0)), 'lids': P(rot=(86 * k, 0, 0)), 'antL': P(rot=(-26 * k, 0, 0)), 'antR': P(rot=(-26 * k, 0, 0))})
    m.clip('hit', 0.36, hit, False)

    def death(t):           # the engine cuts out: a spiral, a bounce, legs in the air. The hat lands last.
        f = max(0.0, min(1.0, (t - 0.05) / 0.38)) ** 2; la = seg(t, 0.4, 0.52); b = bump(t, 0.43, 0.51, 0.62); tw = bump(t, 0.72, 0.77, 0.83) + bump(t, 0.85, 0.88, 0.93); st = 1 - seg(t, 0.0, 0.3)
        h = seg(t, 0.4, 0.74); hb = bump(t, 0.36, 0.54, 0.74)
        p = merge(buzz(t, 9, 30 * st, 8), {'body': P(loc=(0, 0.05 * f, -1.17 * f + 0.08 * b), rot=(12 * f * (1 - la), 178 * seg(t, 0.12, 0.44), 300 * seg(t, 0.04, 0.46) + 60 * seg(t, 0.04, 0.46))), 'head': P(rot=(-18 * la, 0, 14 * la)), 'abd1': P(rot=(-30 * la, 0, 0)), 'abd2': P(rot=(-24 * la - 8 * tw, 0, 0)),
                                            'legs': P(rot=(-20 * la + 16 * tw, 0, 0)), 'legsB': P(rot=(16 * la - 12 * tw, 0, 0)), 'lids': P(rot=(92 * la, 0, 0)), 'hat': P(loc=(0.3 * h, -0.12 * h, -0.12 * h * 0 - 0.5 * hb + 0.24 * h), rot=(0, 180 * h * 0 + 14 * h, 90 * h))})
        for s_, sx in (('L', 1), ('R', -1)):
            p['wingF' + s_][4] += sx * 16 * la; p['wingB' + s_][4] += sx * 8 * la
        return p
    m.clip('death', 1.1, death, False)


# ------------------------------------------------------------------ mon_crab
# Escaped from the seafood counter's tank and still wearing its paperwork: a blue rubber band on the big claw and a
# lot number wired to its arm. Barnacles, a cracked shell, eyes that go wherever you go.

@beast('mon_crab', tris=8900, size=0.9)
def mon_crab(m):
    SH = C('#c8502c'); TOP = C('#a5341f'); PALE = C('#f0c08a'); TIPC = C('#3a2420'); BARN = C('#d8d2c0'); BAND = C('#2f78d8')
    m.bone('body', (0, 0.05, 0.4)); m.bone('eyeL', (0.13, -0.27, 0.5), 'body'); m.bone('eyeR', (-0.13, -0.27, 0.5), 'body'); m.bone('mouth', (0, -0.33, 0.36), 'body'); m.bone('lids', (0, 0, 0.6), 'body')
    m.bone('armL', (0.4, -0.18, 0.4), 'body'); m.bone('handL', (0.72, -0.3, 0.46), 'armL'); m.bone('pincerL', (0.8, -0.58, 0.72), 'handL')
    m.bone('armR', (-0.38, -0.2, 0.38), 'body'); m.bone('handR', (-0.62, -0.36, 0.42), 'armR'); m.bone('pincerR', (-0.63, -0.53, 0.56), 'handR'); m.bone('tag', (0.58, -0.25, 0.42), 'armL')
    # ---- shell: a wide shield, humped, with a chin
    m.ell((0, 0.06, 0.42), (0.5, 0.36, 0.17), SH, 'body', mat='chitin', sub=3)
    m.ell((0, 0.05, 0.5), (0.38, 0.29, 0.155), SH, 'body', mat='chitin', sub=3)
    m.ell((0, 0.05, 0.32), (0.4, 0.3, 0.13), PALE, 'body', mat='chitin', sub=3)
    m.ell((0, -0.24, 0.39), (0.22, 0.12, 0.1), SH, 'body', mat='chitin')
    for sx in (1, -1):
        m.ell((sx * 0.2, 0.0, 0.565), (0.14, 0.16, 0.095), SH, 'body', mat='chitin'); m.ell((sx * 0.13, 0.2, 0.55), (0.12, 0.13, 0.09), SH, 'body', mat='chitin')
    m.fuse_tris = {'a': 1500}
    m.paint((0, 0.05, 0.68), (0.4, 0.34, 0.2), TOP, 0.85, 0.25); m.paint((0, 0.05, 0.22), (0.5, 0.42, 0.17), PALE, 0.95, 0.5)
    rnd = random.Random(4)
    for k in range(9):
        a = rnd.random() * math.tau; r = 0.1 + 0.22 * rnd.random(); m.paint((math.cos(a) * r * 1.2, 0.05 + math.sin(a) * r * 0.85, 0.6), (0.045 + 0.03 * rnd.random(), 0.045, 0.1), PALE, 0.7)
    # ---- under the shell: the tail flap in four plates, breastplates either side (seen by everyone who wins)
    for k in range(4):
        m.ell((0, 0.27 - 0.1 * k, 0.215 - 0.012 * (k in (1, 2))), (0.17 - 0.032 * k, 0.062, 0.03), dark(PALE, (0.86, 0.95, 0.88, 0.98)[k]), 'body', fuse=None, mat='chitin', sub=2)
    for sx in (1, -1):
        for k in range(3):
            m.ell((sx * (0.235 - 0.02 * k), 0.17 - 0.13 * k, 0.225), (0.1, 0.055, 0.03), dark(PALE, 0.9 - 0.08 * (k % 2)), 'body', rot=(0, sx * -14, sx * 18), fuse=None, mat='chitin', sub=1)
    # ---- rim: saw-toothed, bigger to the sides
    for sx in (1, -1):
        for k in range(7):
            a = math.radians(-62 + 24 * k); q = V((sx * math.cos(a) * 0.485, 0.06 + math.sin(a) * 0.345, 0.435))
            m.claw(q, (sx * math.cos(a), math.sin(a) * 0.8 - 0.35, 0.22), 0.1 - 0.008 * abs(k - 2), 0.038, 'body', col=light(SH, 0.25), curve=-0.2, n=5, mat='chitin')
        # ---- eyes on stalks
        e = 'eyeL' if sx > 0 else 'eyeR'; c = V((sx * 0.155, -0.33, 0.72 + 0.015 * sx))
        m.ctube([(sx * 0.12, -0.26, 0.46), (sx * 0.15, -0.31, 0.57), c - V((0, 0, 0.05))], [0.045, 0.036, 0.046], [SH, light(SH, 0.15), SH], e, n=8, sub=2, mat='chitin')
        m.bone('lid' + ('L' if sx > 0 else 'R'), c, e)
        m.orb(c, 0.088, (sx * 0.1, -1, 0.42), e, iris='#3d2a18', white=C('#fbf3dc'), pupil=0.62, iris_r=0.66, lid=TOP, lid_open=50 if sx > 0 else 38, lid_tilt=16, low=-60, lidbone='lid' + ('L' if sx > 0 else 'R'), n=11, lid_mat='chitin')
        # ---- mouth: a pair of folding doors with whiskers
        m.ell((sx * 0.045, -0.345, 0.37), (0.045, 0.025, 0.07), PALE, 'mouth', fuse=None, mat='chitin', rot=(0, sx * 8, 0))
        m.ctube([(sx * 0.06, -0.35, 0.41), (sx * 0.1, -0.44, 0.44), (sx * 0.09, -0.5, 0.36)], [0.016, 0.012, 0.004], [SH, PALE, PALE], 'mouth', n=5, sub=2, mat='chitin')
    m.ell((0, -0.335, 0.36), (0.05, 0.02, 0.05), C('#4a1418'), 'mouth', fuse=None, mat='gloss', sub=1)
    # ---- arms and claws
    def claw_(sx, arm, hand, pin, S, H, K, up):
        """arm S -> K, palm at H, scale K"""
        X = lambda x, y, z: V((x * sx, y, z))
        m.ctube([S, S.lerp(H[0], 0.5) + V((sx * 0.02, 0.03, 0.05)), H[0]], [0.07 * K, 0.075 * K, 0.06 * K], [SH, light(SH, 0.08), SH], arm, n=8, sub=2, mat='chitin')
        m.ball(H[0], 0.075 * K, PALE, hand, mat='chitin', sub=2)
        c, d, u = H[1], H[2].normalized(), up; u = (u - d * u.dot(d)).normalized(); s_ = d.cross(u)
        # palm
        m.ctube([H[0] + d * 0.02, c - d * 0.07 * K, c + d * 0.05 * K, c + d * 0.16 * K], [0.07 * K, 0.155 * K, 0.17 * K, 0.12 * K], [PALE, SH, TOP, SH], hand, n=12, sub=3, squash=(0.72, 1.12), mat='chitin', up=u)
        for k in range(4):         # knuckles
            m.claw(c - d * (0.07 - 0.06 * k) * K + u * 0.165 * K, u + d * 0.2, 0.05 * K, 0.026 * K, hand, col=light(SH, 0.3), curve=0.1, n=5, mat='chitin')
        lo = [c + d * 0.1 * K - u * 0.09 * K, c + d * 0.27 * K - u * 0.115 * K, c + d * 0.42 * K - u * 0.04 * K]
        m.ctube(lo, [0.09 * K, 0.068 * K, 0.01 * K], [SH, PALE, TIPC], hand, n=8, sub=3, mat='chitin', squash=(0.8, 1.0), up=u)
        hi = [c + d * 0.09 * K + u * 0.08 * K, c + d * 0.27 * K + u * 0.14 * K, c + d * 0.44 * K + u * 0.03 * K]
        m.ctube(hi, [0.088 * K, 0.075 * K, 0.01 * K], [SH, SH, TIPC], pin, n=8, sub=3, mat='chitin', squash=(0.8, 1.0), up=u)
        for k in range(4):
            t = 0.2 + 0.055 * k
            m.claw(c + d * t * K - u * (0.05 + 0.005 * k) * K, u, 0.04 * K, 0.019 * K, hand, n=4, col=C('#fff2d4')); m.claw(c + d * (t + 0.02) * K + u * (0.075 - 0.01 * k) * K, -u, 0.035 * K, 0.017 * K, pin, n=4, col=C('#fff2d4'))
        return c, d, u, s_
    cL, dL, uL, sL = claw_(1, 'armL', 'handL', 'pincerL', V((0.4, -0.18, 0.42)), (V((0.72, -0.28, 0.45)), V((0.79, -0.42, 0.6)), V((-0.12, -0.72, 0.6))), 1.22, V((0.1, 0.6, 0.8)))
    claw_(-1, 'armR', 'handR', 'pincerR', V((-0.38, -0.2, 0.4)), (V((-0.62, -0.34, 0.41)), V((-0.65, -0.45, 0.48)), V((0.1, -0.85, 0.45))), 0.74, V((-0.1, 0.5, 0.85)))
    # ---- walking legs
    LEGS = []
    for i, ang in enumerate((-6, 24, 54)):
        for sx in (1, -1):
            nm = 'leg%s%d' % ('L' if sx > 0 else 'R', i); d = V((sx * math.cos(math.radians(ang)), math.sin(math.radians(ang)), 0)); o = V((sx * 0.1, 0.08, 0))
            hip, knee, ank, tip = o + d * 0.27 + V((0, 0, 0.36)), o + d * 0.52 + V((0, 0, 0.5)), o + d * 0.7 + V((0, 0, 0.2)), o + d * 0.72 + V((0, 0, 0.0))
            m.leg(nm, hip, knee, ank); LEGS.append((nm, sx, i, d)); e1 = (knee - hip).normalized() * 0.04; e2 = (ank - knee).normalized() * 0.04
            m.ctube([hip, hip.lerp(knee, 0.5), knee - e1, knee + e2, knee.lerp(ank, 0.5), ank - e2 * 0.6, ank + (tip - ank) * 0.2, tip], [0.05, 0.062, 0.048, 0.05, 0.046, 0.034, 0.034, 0.006],
                    [SH, SH, PALE, PALE, SH, PALE, SH, TIPC], bones=[nm, nm, nm, nm + '2', nm + '2', nm + '2', nm + '3', nm + '3'], n=7, sub=1, mat='chitin', squash=(0.75, 1.1))
            m.claw(knee + V((0, 0, 0.03)), d * 0.6 + V((0, 0, 1)), 0.05, 0.02, nm + '2', col=PALE, n=4, mat='chitin')
    with m.keep():
        # ---- barnacles
        for (x, y, z, r) in ((-0.2, 0.17, 0.635, 0.055), (-0.115, 0.245, 0.61, 0.038), (-0.26, 0.09, 0.62, 0.034), (0.25, 0.22, 0.58, 0.04)):
            n = V((x * 0.8, (y - 0.05) * 1.0, 0.42)).normalized()
            m.lathe([(r * 1.25, -0.02), (r, 0.02), (r * 0.6, r * 0.95), (r * 0.42, r * 0.9), (r * 0.3, r * 0.35), (0, r * 0.3)], BARN, 'body', base=V((x, y, z)), axis=n, n=9, mat='bone', thr=35)
        # ---- the band: wide, blue, round both halves of the big claw, twisted where it has been fought with
        bc = cL + dL * 0.33; N = 18; v, vc, f = [], [], []
        for k in range(N):
            a = math.tau * k / N; q = uL * (math.sin(a) * 0.245 + 0.012) + sL * (math.cos(a) * 0.095); tw = 0.012 * math.sin(a * 3)
            o_ = (uL * math.sin(a) + sL * math.cos(a) * 1.6).normalized()
            for (w, t) in ((-0.032, 0.0), (-0.032, 0.016), (0.032, 0.016), (0.032, 0.0)):
                v.append(bc + q + dL * (w + tw) + o_ * t); vc.append(BAND if t else dark(BAND, 0.6))
        for k in range(N):
            for j in range(4):
                f.append((k * 4 + j, k * 4 + (j + 1) % 4, ((k + 1) % N) * 4 + (j + 1) % 4, ((k + 1) % N) * 4 + j))
        bw = [{'pincerL': smooth01(0.5 + 0.7 * math.sin(math.tau * (i // 4) / N)), 'handL': 1 - smooth01(0.5 + 0.7 * math.sin(math.tau * (i // 4) / N))} for i in range(len(v))]
        m.mesh(v, f, vc, 'handL', 'rubber', 40, w=[{b: x for b, x in w.items() if x > 0.01} for w in bw], fix=True)
        # ---- the lot tag, wired to the arm
        m.torus((0.575, -0.235, 0.455), 0.088, 0.009, STEEL, 'armL', rot=(0, 72, 18), n=14, m=5, mat='gloss')
        t0 = V((0.585, -0.27, 0.375)); pts = [t0 + V(p) for p in ((0, 0, 0.02), (-0.05, 0.004, -0.02), (-0.055, -0.03, -0.17), (0.055, -0.03, -0.17), (0.05, 0.004, -0.02))]
        m.sheet(pts, [(0, 1, 2, 3, 4)], C('#ffe27a'), 'tag', mat='paper', thick=0.008, thr=20)
        for (x, z, w, h) in ((0, -0.05, 0.07, 0.014), (-0.024, -0.1, 0.02, 0.05), (0.01, -0.1, 0.02, 0.05), (0.034, -0.1, 0.01, 0.05)):
            m.box(t0 + V((x, -0.012 + z * 0.2, z)), (w, 0.005, h), C('#b0201c') if z > -0.06 else BLACK, 'tag', rot=(-11, 0, 0), mat='paper')
    m.scale_all(0.95)
    # ---------------------------------------------------------------- motion
    m.spring('tag', V((0.585, -0.3, 0.2)) * 0.95, f=2.6, damp=0.14, limit=60, gain=1.2)
    for b, sx in (('eyeL', 1), ('eyeR', -1)):
        m.spring(b, V((sx * 0.155, -0.33, 0.8)) * 0.95, f=5.5, damp=0.16, limit=28)
    lid = lambda k: {'lidL': P(rot=(k, 0, 0)), 'lidR': P(rot=(k, 0, 0))}

    def idle(t):            # eyes go separate ways; the big claw strains at the band
        br = sn(t * 2); st = pulse(t, 0.2, 0.28, 0.46, 0.52); q = st * (0.7 + 0.3 * sn(t * 16)); bl = max(bump(t, 0.1, 0.13, 0.16), bump(t, 0.62, 0.65, 0.68))
        return merge({'body': P(loc=(0, 0, 0.012 * br), rot=(0, 2 * sn(t), 0)), 'eyeL': P(rot=(0, 10 * sn(t, 0.1), 16 * pulse(t, 0.55, 0.6, 0.8, 0.86))), 'eyeR': P(rot=(8 * sn(t, 0.4), 0, -18 * pulse(t, 0.6, 0.66, 0.88, 0.94))), 'armL': P(rot=(-7 * st, 0, 5 * q)), 'handL': P(rot=(-6 * st, 0, 3 * sn(t * 16) * st)), 'pincerL': P(rot=(-9 * q, 0, 0)),
                      'pincerR': P(rot=(-22 * (bump(t, 0.7, 0.73, 0.76) + bump(t, 0.77, 0.8, 0.83)), 0, 0)), 'armR': P(rot=(-6 * pulse(t, 0.66, 0.7, 0.84, 0.9), 0, 0)), 'mouth': P(loc=(0, 0, 0.008 * sn(t * 6)))}, lid(84 * bl))
    m.clip('idle', 2.4, idle, True)

    def move(t):
        p = {'body': P(loc=(0.03 * sn(t), 0, 0.02 * sn(t * 2)), rot=(0, 5 * sn(t), 5 * sn(t, 0.25))), 'armL': P(rot=(-5 + 5 * sn(t * 2), 0, 0)), 'armR': P(rot=(-5 - 5 * sn(t * 2), 0, 0))}
        for nm, sx, i, d in LEGS:
            p['#' + nm] = step(t, ((i + (0 if sx > 0 else 1)) % 2) * 0.5 + i * 0.07, 0.55, 0.28, 0.12, arm=(0, 0.19), heel=0, reach=0)
        return p
    m.clip('move', 0.46, move, True)

    def attack(t):          # winds the big claw right back over the shell and brings it round like a mallet
        w = pulse(t, 0.0, 0.17, 0.22, 0.31); k = snap(t, 0.24, 0.36) * (1 - seg(t, 0.52, 1.0)); sn_ = bump(t, 0.4, 0.45, 0.52)
        return {'body': P(loc=(0, 0.08 * w - 0.14 * k, 0.03 * w - 0.05 * k), rot=(-12 * w + 10 * k, -6 * w + 5 * k, 14 * w - 20 * k)), 'armL': P(rot=(-44 * w + 26 * k, -10 * w, 16 * w - 34 * k)), 'handL': P(rot=(-34 * w + 24 * k, 0, 10 * w - 16 * k)), 'pincerL': P(rot=(-24 * w - 8 * k + 14 * sn_, 0, 0)),
                'armR': P(rot=(-16 * w, 0, -14 * w + 10 * k)), 'pincerR': P(rot=(-26 * w, 0, 0)), 'eyeL': P(rot=(-10 * w + 16 * k, 0, 0)), 'eyeR': P(rot=(-10 * w + 16 * k, 0, 0)), 'lidL': P(rot=(26 * k, 0, 0)), 'lidR': P(rot=(26 * k, 0, 0))}
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.3, 1.0))
        return merge({'body': P(loc=(0.03 * k, 0.07 * k, -0.11 * k), rot=(-7 * k, 8 * k, 6 * k)), 'armL': P(rot=(-16 * k, 0, -12 * k)), 'armR': P(rot=(-16 * k, 0, 12 * k)), 'eyeL': P(rot=(26 * k, 0, 0), s=(1, 1, 1 - 0.25 * k)), 'eyeR': P(rot=(26 * k, 0, 0), s=(1, 1, 1 - 0.25 * k)), 'pincerR': P(rot=(-26 * k, 0, 0))}, lid(88 * k))
    m.clip('hit', 0.36, hit, False)

    def death(t):           # flips clean over like a dropped plate, rocks, and every leg lets go
        up = bump(t, 0.0, 0.18, 0.4); a = seg(t, 0.08, 0.42); rock = math.sin((t - 0.42) * 24) * max(0, 1 - (t - 0.42) / 0.4) * (t > 0.42); cu = seg(t, 0.36, 0.66); tw = bump(t, 0.76, 0.81, 0.88)
        p = merge({'body': P(loc=(0, 0, 0.34 * up - 0.05 * a), rot=(-6 * rock, 178 * a + 9 * rock, 8 * a)), 'armL': P(rot=(-20 * up - 14 * a, -34 * a, 10 * a)), 'handL': P(rot=(-14 * a, 0, 0)), 'pincerL': P(rot=(-14 * a, 0, 0)), 'armR': P(rot=(-20 * up - 10 * a, 28 * a, 0)), 'pincerR': P(rot=(-26 * a - 14 * tw, 0, 0)), 'eyeL': P(rot=(20 * a, 0, 24 * a)), 'eyeR': P(rot=(34 * a, 0, -20 * a)), 'tag': P(rot=(150 * a, 0, 0))}, lid(60 * a))
        for nm, sx, i, d in LEGS:
            ax = d.cross(V((0, 0, 1))); k = seg(t, 0.02, 0.14); q = tw * (nm == 'legR2')
            p['#' + nm] = P(s=(1 - k, 1, 1)); p[nm] = P(rot=spin(ax, 8 * sn(t * 7, i * 0.3) * a * (1 - cu) - 34 * cu)); p[nm + '2'] = P(rot=spin(ax, -46 * cu * (1 - q))); p[nm + '3'] = P(rot=spin(ax, -20 * cu))
        return p
    m.clip('death', 1.1, death, False)


# ------------------------------------------------------------------ mon_eel
# Something from the bottom of the ice bath. It hangs a real shop lantern, brass, price still on, in front of a
# mouthful of needles, and waits for you to come and see what is on special.

@beast('mon_eel', tris=8800, size=1.3)
def mon_eel(m):
    TEAL = C('#3f8f86'); DEEP = C('#1f4a58'); BELLY = C('#e6dca2'); FIN = C('#e0604e'); MOUTH = C('#6e1430'); BR = C('#d0a040'); SPOT = C('#8fd8b0')
    m.keep_col(BELLY, MOUTH)
    S = [V(p) for p in ((-0.7, 0.54, 0.05), (-0.62, 0.1, 0.09), (-0.36, -0.3, 0.13), (0.1, -0.42, 0.15), (0.45, -0.16, 0.17), (0.45, 0.25, 0.19), (0.17, 0.43, 0.28), (0.02, 0.33, 0.58), (0.0, 0.29, 0.9), (0.0, 0.15, 1.15), (0.0, -0.09, 1.22))]
    Rr = [0.03, 0.085, 0.13, 0.165, 0.185, 0.195, 0.2, 0.185, 0.165, 0.155, 0.15]
    m.bone('body', (0.0, 0.0, 0.1))
    B = []
    for i in range(6):
        B.append(m.bone('c%d' % i, S[i], 'body'))
    m.bone('up1', S[6], 'body'); m.bone('up2', S[7], 'up1'); m.bone('up3', S[8], 'up2'); m.bone('neck', S[9], 'up3'); B += ['up1', 'up2', 'up3', 'neck', 'neck']
    m.bone('head', S[10], 'neck'); m.bone('jaw', (0, -0.14, 1.13), 'head'); m.bone('lids', (0, -0.24, 1.36), 'head')
    m.bone('lure1', (0, -0.22, 1.42), 'head'); m.bone('lure2', (0.05, -0.42, 1.74), 'lure1'); m.bone('lamp', (0.27, -0.66, 1.74), 'lure2')

    def spl(u):
        i = min(len(S) - 2, int(u)); t = u - i; a, b, c, d = S[max(0, i - 1)], S[i], S[i + 1], S[min(len(S) - 1, i + 2)]
        return 0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3), lerp(Rr[i], Rr[i + 1], t), i, t
    def topv(u, tan):        # which way is "back": up on the floor, behind on the neck
        up = V((0, 0, 1)).lerp(V((0, 1, 0.12)), smooth01((u - 6.0) / 1.4)); up = up.lerp(V((0, 0.25, 1)), smooth01((u - 9) / 1.0)); return (up - tan * up.dot(tan)).normalized()
    for i in range(len(S) - 1):       # skin: overlapping capsules, one bone each
        for j in range(3):
            p, r, _, _ = spl(i + j / 3); q, r2, _, _ = spl(i + (j + 1) / 3); m.cap(p, q, r, r2, TEAL, B[i], mat='scales')
    # ---- head: flat, wide, all hinge
    m.ell((0, -0.16, 1.27), (0.2, 0.23, 0.15), TEAL, 'head', mat='scales', sub=3)
    m.ell((0, -0.36, 1.255), (0.185, 0.17, 0.085), TEAL, 'head', mat='scales', sub=3)
    for sx in (1, -1):
        m.ell((sx * 0.105, -0.27, 1.355), (0.09, 0.1, 0.07), TEAL, 'head', mat='scales')
        m.ell((sx * 0.165, -0.12, 1.2), (0.07, 0.13, 0.1), TEAL, 'head', mat='scales')
    m.ell((0, -0.32, 1.09), (0.19, 0.24, 0.07), TEAL, 'jaw', mat='scales', sub=3); m.ell((0, -0.49, 1.115), (0.14, 0.08, 0.06), TEAL, 'jaw', mat='scales')
    m.fuse_tris = {'a': 3900}; m.voxels = {'a': 0.02}

    def tone(p, n, c):
        up = smooth01((p.z - 0.4) / 0.3); under = lerp(-n.z, -n.y * 0.9 - n.z * 0.3, up * (1 - smooth01((p.z - 1.16) / 0.1)))
        if p.z > 1.0 and p.y < -0.05:
            under = max(-n.z, 0.9 if p.z < 1.1 else -1)
        k = noise.noise(p * 7.5); c = mix(c, DEEP, 0.85 * smooth01((lerp(n.z, n.y, up) - 0.25) / 0.5)); ring = smooth01((k - 0.12) / 0.14)
        c = mix(c, DEEP, 0.55 * smooth01((math.sin(p.x * 9 + 2.2 * k) * math.cos(p.y * 9 + p.z * 11 + 2 * k) - 0.15) / 0.2) * smooth01(0.8 - under)); c = mix(c, SPOT, 0.85 * ring * smooth01(0.7 - abs(under)))
        return mix(c, BELLY, smooth01((under - 0.15) / 0.35))
    m.tones.append(tone)
    # ---- the back fin: a torn coral sail on spines, all the way down
    ruf, ruc, ruw, rua, f = [], [], [], [], []
    N = 40
    for k in range(N + 1):
        u = 0.15 + (9.35 - 0.15) * k / N; p, r, i, t = spl(u); q, _, _, _ = spl(min(9.99, u + 0.03)); tan = (q - p).normalized(); up = topv(u, tan)
        h = (0.05 + 0.15 * math.sin(math.pi * min(1, u / 9.6)) ** 0.7) * (1 - 0.6 * math.exp(-((u - 6.3) / 0.9) ** 2)) * (1.0 if k % 2 == 0 else 0.66) * (0.8 + 0.3 * noise.noise(Vector((k * 0.9, 1, 2))))
        w = {B[i]: 1 - t, B[min(i + 1, len(B) - 1)]: t} if B[i] != B[min(i + 1, len(B) - 1)] else {B[i]: 1.0}
        for (e, hh) in ((0, -0.03), (0, h * 0.5), (0, h)):
            ruf.append(p + up * (r + hh) - tan * (hh * 0.7 if hh > 0 else 0)); ruc.append(mix(dark(FIN, 0.55), light(FIN, 0.25), max(0, hh) / 0.2) if k % 2 else dark(FIN, 0.6)); ruw.append(w); rua.append(0.95 if k % 2 == 0 else 0.82)
    for k in range(N):
        for j in range(2):
            f.append((k * 3 + j, k * 3 + j + 1, k * 3 + 4 + j, k * 3 + 3 + j))
    m.mesh(ruf, f, ruc, 'body', 'film', 180, w=ruw, va=rua, vt=[0.25] * len(ruf))
    for sx in (1, -1):
        # ---- side fins behind the head, gills
        v, vc, va, f = [], [], [], []; o = V((sx * 0.15, 0.06, 1.17)); n = 6
        for k in range(n):
            a = math.radians(-64 + 116 * k / (n - 1)); d = V((sx * 0.62, 0.72 * math.cos(a) + 0.1, math.sin(a) * 0.95)).normalized(); L = 0.3 * (1 - 0.12 * abs(k - 2.5)) 
            v += [o + V((0, 0.012 * k, 0.03 * math.sin(a))), o + d * L * 0.55, o + d * L]; vc += [DEEP, FIN, light(FIN, 0.3)]; va += [1, 0.9, 0.85]
            m.ctube([o, o + d * L * 0.55, o + d * L * 1.06], [0.012, 0.009, 0.003], dark(FIN, 0.55), 'neck', n=4, sub=1, caps=False, mat='gloss')
            if k < n - 1:
                f += [(k * 3, k * 3 + 1, k * 3 + 4, k * 3 + 3), (k * 3 + 1, k * 3 + 2, k * 3 + 5, k * 3 + 4)]
        for k in range(n - 1):       # scalloped edge
            v[k * 3 + 2] = v[k * 3 + 2]
        m.mesh(v, f, vc, 'neck', 'film', 180, va=va, vt=[0.25] * len(v))
        for k in range(3):
            m.shard((sx * (0.158 - 0.004 * k), 0.02 + 0.06 * k, 1.17 - 0.02 * k), (sx * 0.1, 0.25, -1), (sx, 0, 0), 0.13, 0.017, 0.012, 'quill', (MOUTH, FIN, MOUTH), 'neck', mat='gloss', closed=True, tint=0.0)
        # ---- eyes, whiskers, teeth
        m.orb((sx * 0.12, -0.325, 1.385), 0.068, (sx * 0.55, -1, 0.42), 'head', iris='#ffe04a', white=C('#16242c'), pupil=0.36, iris_r=1.05, glow=True, lid=DEEP, lid_open=38, lid_tilt=20, lidbone='lids', n=10, lid_mat='scales')
        m.ctube([(sx * 0.15, -0.44, 1.21), (sx * 0.25, -0.52, 1.16), (sx * 0.27, -0.5, 1.02), (sx * 0.31, -0.52, 0.93)], [0.016, 0.012, 0.009, 0.003], [TEAL, FIN, FIN, light(FIN, 0.3)], 'head', n=5, sub=2, mat='gloss')
        for k in range(6):
            a = math.radians(12 + 17 * k); x, y = math.sin(a) * 0.17, -0.34 - math.cos(a) * 0.17
            m.claw((sx * x, y, 1.215), (sx * 0.1, -0.12, -1), 0.1 if k % 2 == 0 else 0.065, 0.015, 'head', curve=-0.1, n=5, up=(0, -1, 0)); m.claw((sx * x * 0.95, y - 0.02, 1.13), (sx * 0.12, -0.2, 1), 0.13 if k % 2 else 0.075, 0.016, 'jaw', curve=-0.12, n=5, up=(0, 1, 0))
        m.ell((sx * 0.05, -0.525, 1.3), (0.014, 0.014, 0.01), DEEP, 'head', fuse=None, mat='gloss', sub=1)
    m.ell((0, -0.3, 1.145), (0.15, 0.2, 0.03), MOUTH, 'jaw', fuse=None, mat='gloss', sub=2, tint=0.0) if False else m.ell((0, -0.3, 1.145), (0.15, 0.2, 0.03), MOUTH, 'jaw', fuse=None, mat='gloss', sub=2)
    m.ell((0, -0.3, 1.19), (0.15, 0.18, 0.02), dark(MOUTH, 0.6), 'head', fuse=None, mat='gloss', sub=2)
    # ---- the rod and the lantern
    m.ctube([(0, -0.2, 1.4), (0.0, -0.29, 1.61), (0.05, -0.42, 1.75), (0.17, -0.58, 1.81), (0.27, -0.66, 1.74)], [0.036, 0.024, 0.017, 0.014, 0.012], [TEAL, DEEP, TEAL, FIN, FIN], bones=['lure1', 'lure1', 'lure2', 'lure2', 'lure2'], n=6, sub=2, mat='scales', ridge=lambda u: 1 + 0.12 * math.sin(u * 40))
    with m.keep():
        c = V((0.27, -0.66, 1.54))
        m.torus(c + V((0, 0, 0.185)), 0.03, 0.009, BR, 'lamp', rot=(90, 0, 0), n=10, m=5, mat='brass')
        m.lathe([(0, 0.165), (0.02, 0.16), (0.03, 0.14), (0.085, 0.11), (0.1, 0.085), (0.092, 0.075), (0, 0.08)], BR, 'lamp', base=c, n=10, mat='brass', thr=35)
        m.lathe([(0, -0.115), (0.075, -0.115), (0.092, -0.1), (0.092, -0.08), (0.07, -0.07), (0, -0.07)], BR, 'lamp', base=c, n=10, mat='brass', thr=35)
        m.lathe([(0, -0.075), (0.052, -0.07), (0.07, -0.02), (0.07, 0.03), (0.055, 0.08), (0, 0.085)], C('#7dffd8'), 'lamp', base=c, n=10, mat='glow', thr=180)
        for k in range(4):
            a = math.tau * (k + 0.5) / 4; q = V((math.cos(a) * 0.084, math.sin(a) * 0.084, 0)); m.cyl(c + q + V((0, 0, -0.08)), c + q + V((0, 0, 0.085)), 0.0085, BR, 'lamp', n=5, mat='brass')
        t0 = c + V((0.075, -0.06, -0.1)); m.sheet([t0 + V(p) for p in ((0, 0, 0.01), (-0.034, 0, -0.02), (-0.034, -0.012, -0.11), (0.034, -0.012, -0.11), (0.034, 0, -0.02))], [(0, 1, 2, 3, 4)], C('#fff3cf'), 'lamp', mat='gloss', thick=0.006, thr=20)
        for z in (-0.045, -0.075):
            m.box(t0 + V((0, -0.0115 + z * 0.12 + 0.004, z)), (0.045, 0.004, 0.012), C('#c8281e'), 'lamp', rot=(-7, 0, 0), mat='gloss')
    # ---------------------------------------------------------------- motion
    m.spring('lamp', (0.27, -0.66, 1.4), f=1.7, damp=0.12, limit=50, gain=1.0); m.spring('lure2', (0.27, -0.66, 1.74), f=2.6, damp=0.25, limit=30, gain=0.7)

    def coil(t, amp, f=1.0):         # a wave running down the loop
        out = {}
        for i in range(6):
            a = S[min(i + 1, 10)] - S[max(i - 1, 0)]; a.z = 0; a.normalize(); s_ = V((a.y, -a.x, 0)); k = amp * sn(t * f, i * 0.17) * (1.25 - 0.13 * i); out['c%d' % i] = P(loc=(s_.x * k, s_.y * k, 0.008 * sn(t * f, i * 0.17 + 0.25)))
        return out

    def neck(t, amp, f=1.0):
        return {b: P(rot=(0.4 * amp * sn(t * f, 0.1 - 0.13 * i), 0.6 * amp * sn(t * f, -0.13 * i), 0)) for i, b in enumerate(('up1', 'up2', 'up3', 'neck'))}

    def idle(t):
        g = bump(t, 0.6, 0.68, 0.8)
        return merge(coil(t, 0.025), neck(t, 8), {'head': P(rot=(3 * sn(t) - 8 * g, -4 * sn(t, -0.3), 12 * sn(t, 0.2))), 'jaw': P(rot=(4 + 3 * sn(t * 2) + 22 * g, 0, 0)), 'lure1': P(rot=(5 * sn(t, 0.3), 6 * sn(t), 0))}, lids(t, 0.1, 0.46, 0.92, deg=90))
    m.clip('idle', 2.6, idle, True)
    m.clip('move', 0.8, lambda t: merge(coil(t, 0.085), neck(t, 9), {'body': P(rot=(0, 0, 5 * sn(t)), loc=(0.02 * sn(t), 0, 0)), 'up1': P(rot=(9, 0, 0)), 'head': P(rot=(-6, 0, -5 * sn(t))), 'jaw': P(rot=(7 + 4 * sn(t * 2), 0, 0)), 'lure1': P(rot=(-8, 0, 0))}), True)

    def attack(t):          # draws up into an S and strikes over the top of its own lamp
        w = pulse(t, 0.0, 0.18, 0.23, 0.31); k = snap(t, 0.25, 0.36) * (1 - seg(t, 0.52, 1.0)); sh = pulse(t, 0.38, 0.42, 0.54, 0.66)
        return merge(coil(t, 0.04, 2), {'body': P(loc=(0, 0.02 * w - 0.1 * k, 0)), 'up1': P(rot=(-20 * w + 26 * k, 0, 0)), 'up2': P(rot=(-16 * w + 30 * k, 0, 0)), 'up3': P(rot=(12 * w + 18 * k, 0, 6 * sn(t * 7) * sh)), 'neck': P(rot=(22 * w - 16 * k, 0, 0)), 'head': P(rot=(2 * w - 40 * k, 0, 12 * sn(t * 7) * sh)),
                     'jaw': P(rot=(46 * bump(t, 0.12, 0.28, 0.38) + 5 * sh, 0, 0)), 'lure1': P(rot=(-46 * w - 38 * k, 0, 0)), 'lids': P(rot=(34 * k, 0, 0))})
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.3, 1.0))
        return {'body': P(loc=(0, 0.04 * k, 0)), 'up1': P(rot=(-13 * k, 8 * k, 0)), 'up2': P(rot=(-10 * k, 7 * k, 0)), 'neck': P(rot=(-12 * k, 0, 12 * k)), 'head': P(rot=(-10 * k, 0, 12 * k)), 'jaw': P(rot=(30 * k, 0, 0)), 'lids': P(rot=(88 * k, 0, 0)), 'lure1': P(rot=(-26 * k, 0, 0))}
    m.clip('hit', 0.36, hit, False)

    def death(t):           # goes rigid, sways, and comes down like a felled lamp post; the lamp rolls to a stop
        st = pulse(t, 0.0, 0.1, 0.26, 0.36); a = seg(t, 0.24, 0.52); a = a * a; b = bump(t, 0.52, 0.59, 0.68); ro = sn((t - 0.6) * 3) * max(0, 1 - t) * (t > 0.6)
        return merge(coil(t, 0.03 * (1 - a), 3), {'up1': P(rot=(-12 * st + 34 * a, 30 * a, 0)), 'up2': P(rot=(-10 * st + 28 * a - 4 * b, 20 * a, 0)), 'up3': P(rot=(14 * a - 5 * b, 12 * a, 0)), 'neck': P(rot=(-8 * st + 6 * a, 4 * a, 0)), 'head': P(rot=(-14 * st - 34 * a - 6 * b, 24 * a, 0)), 'jaw': P(rot=(34 * st + 14 * a + 10 * b, 0, 0)),
                                                    'lids': P(rot=(108 * a, 0, 0)), 'lure1': P(rot=(-20 * st + 14 * a, 0, 24 * a)), 'lamp': P(rot=(0, 26 * ro, 0))})
    m.clip('death', 1.2, death, False)


# ------------------------------------------------------------------ mon_drake
# A dragon at the awkward age: bull horns, a furnace belly showing through the cracks, wings that are more of a
# plan than a thing, and the scorched red oven mitt of whoever last tried to take something away from it.

@beast('mon_drake', tris=8900, size=1.5)
def mon_drake(m):
    RUST = C('#b04a2c'); DEEP = C('#5e241c'); TAN = C('#e6b878'); HORN = C('#efdcae'); CHAR = C('#38262a'); EMB = '#ff8a24'; MOUTH = C('#8a1c22'); MITT = C('#ee4030')
    m.keep_col(TAN, HORN, MOUTH)
    m.bone('body', (0, 0.2, 0.7)); m.bone('chest', (0, -0.15, 0.74), 'body'); m.bone('neck', (0, -0.52, 0.84), 'chest'); m.bone('head', (0, -0.86, 1.0), 'neck'); m.bone('jaw', (0, -0.94, 0.92), 'head'); m.bone('lids', (0, -1.05, 1.13), 'head')
    TL = [(0, 0.62, 0.68), (0, 1.0, 0.52), (0.05, 1.36, 0.36), (0.16, 1.66, 0.24), (0.32, 1.9, 0.2)]
    m.bone('tail1', TL[0], 'body'); m.bone('tail2', TL[1], 'tail1'); m.bone('tail3', TL[2], 'tail2'); m.bone('tail4', TL[3], 'tail3')
    m.bone('wingL', (0.2, -0.08, 1.02), 'chest'); m.bone('wingR', (-0.2, -0.08, 1.02), 'chest'); m.bone('mitt', (-0.27, -1.02, 1.42), 'head')
    K = dict(mat='scales')
    m.ell((0, -0.2, 0.72), (0.37, 0.4, 0.35), RUST, 'chest', sub=3, **K); m.ell((0, 0.14, 0.68), (0.35, 0.4, 0.31), RUST, 'body', sub=3, **K); m.ell((0, 0.46, 0.68), (0.3, 0.32, 0.29), RUST, 'body', sub=3, **K)
    m.cap((0, -0.38, 0.84), (0, -0.84, 1.02), 0.255, 0.19, RUST, 'neck', **K)
    m.ell((0, -0.95, 1.05), (0.235, 0.24, 0.19), RUST, 'head', sub=3, **K); m.cap((0, -1.06, 1.02), (0, -1.36, 0.955), 0.165, 0.115, RUST, 'head', **K)
    m.cap((0, -0.96, 0.9), (0, -1.32, 0.84), 0.13, 0.08, RUST, 'jaw', **K)
    for sx in (1, -1):
        m.ell((sx * 0.125, -1.09, 1.145), (0.09, 0.11, 0.05), RUST, 'head', rot=(18, sx * 18, 0), **K); m.ell((sx * 0.175, -0.93, 0.98), (0.09, 0.14, 0.11), RUST, 'head', **K); m.ell((sx * 0.065, -1.4, 1.0), (0.05, 0.055, 0.045), RUST, 'head', **K)
    m.tube(TL, [0.255, 0.2, 0.145, 0.09, 0.035], RUST, bones=['tail1', 'tail2', 'tail3', 'tail4'], **K)
    for sx, f, b in ((1, 'legFL', 'legBL'), (-1, 'legFR', 'legBR')):
        x = sx * 0.33
        m.leg(f, (x, -0.32, 0.66), (x * 1.24, -0.2, 0.4), (x * 1.18, -0.38, 0.12), 'chest'); m.leg(b, (x * 0.95, 0.44, 0.64), (x * 1.24, 0.3, 0.42), (x * 1.14, 0.55, 0.17), 'body')
        m.ell((x * 1.08, -0.27, 0.55), (0.15, 0.19, 0.22), RUST, f, rot=(-20, 0, 0), **K); m.cap((x * 1.24, -0.22, 0.42), (x * 1.18, -0.37, 0.15), 0.112, 0.08, RUST, f + '2', **K)
        m.ell((x * 1.06, 0.4, 0.54), (0.16, 0.24, 0.23), RUST, b, rot=(24, 0, 0), **K); m.cap((x * 1.24, 0.32, 0.42), (x * 1.14, 0.53, 0.2), 0.115, 0.07, RUST, b + '2', **K); m.cap((x * 1.14, 0.55, 0.18), (x * 1.14, 0.5, 0.07), 0.068, 0.07, RUST, b + '3', **K)
        for nm, y in ((f + '3', -0.43), (b + '3', 0.44)):
            m.ell((x * 1.16, y, 0.058), (0.12, 0.14, 0.055), RUST, nm, **K)
            for k in (-1, 0, 1):
                m.ell((x * 1.16 + k * 0.072, y - 0.11 + 0.016 * abs(k), 0.045), (0.042, 0.065, 0.042), RUST, nm, **K); m.claw((x * 1.16 + k * 0.076, y - 0.155 + 0.016 * abs(k), 0.045), (k * 0.16, -1, 0.02), 0.095, 0.028, nm, col=CHAR, curve=0.45, n=5)
    m.fuse_tris = {'a': 3100}
    m.paint((0, 0.0, 1.06), (0.26, 0.9, 0.24), DEEP, 0.95, 0.3); m.paint((0, -1.12, 1.22), (0.16, 0.36, 0.12), DEEP, 0.8); m.paint((0.05, 1.2, 0.66), (0.2, 0.75, 0.24), DEEP, 0.85)
    m.paint((0, 0.05, 0.36), (0.32, 0.8, 0.17), TAN, 0.95); m.paint((0, -0.66, 0.66), (0.2, 0.36, 0.24), TAN, 0.95); m.paint((0, -1.18, 0.8), (0.16, 0.34, 0.1), TAN, 0.95); m.paint((0.05, 1.2, 0.3), (0.16, 0.7, 0.14), TAN, 0.8)
    for sx in (1, -1):
        for y in (-0.42, 0.48):
            m.paint((sx * 0.38, y, 0.06), (0.2, 0.26, 0.24), DEEP, 0.9)

    def tone(p, n, c):       # a soot-black back running down into rust, a hot chest
        top = smooth01((n.z - 0.3) / 0.45) * smooth01((0.2 - abs(p.x)) / 0.14); k = noise.noise(p * 5)
        c = mix(c, DEEP, 0.8 * smooth01(top + 0.3 * k)); c = mix(c, C('#d9682e'), 0.45 * smooth01((0.1 - n.z) / 0.5) * smooth01((p.z - 0.4) / 0.2))
        return mix(c, DEEP, 0.5 * smooth01((k - 0.2) / 0.15))
    m.tones.append(tone)
    # ---- scales: big shingles over the shoulders and down the tail
    def flow(p, n):
        return Vector((n.x * 0.2, 1.0, -0.4 * abs(n.x)))

    def region(p, n):
        if p.z < 0.42 and p.y < 0.7 or n.z < -0.25 or abs(p.x) < 0.09 and n.z > 0.5 or p.y < -0.98:
            return 0
        if p.y > 0.7:
            return 0.95 * (1 - 0.55 * smooth01((p.y - 0.7) / 1.0))
        return 0.62 if p.y < -0.5 else 1.0
    m.coat(region, flow, L=0.165, W=0.066, H=0.02, gap=0.122, prof='scale', mat='scales', lift=0.24, curl=0.03, sink=0.003, tone=(0.42, 0.95, 1.5), bend=0.05, jit=0.16, soft=0.45, thr=50)
    # ---- throat and belly plates
    for k in range(9):
        y = -0.92 + 0.115 * k; z = 0.865 - 0.34 * smooth01((y + 0.95) / 0.62); w = 0.13 + 0.09 * smooth01((y + 0.9) / 0.5)
        m.shard((0, y - 0.05, z + 0.02), (0, 1, -0.35 if y < -0.4 else 0.0), (0, -0.4, -1), 0.17, w, 0.035, 'scale', (dark(TAN, 0.6), TAN, light(TAN, 0.25)), 'neck' if y < -0.45 else 'chest' if y < 0 else 'body', mat='hide', closed=True, soft=0.6, tint=0.0)
    # ---- back plates, an ember breathing between each pair
    def back(y):
        if y < -0.5:
            return 1.1 + (-0.5 - y) * 0.27
        if y < 0.62:
            return 1.075 - 0.13 * ((y + 0.1) / 0.72) ** 2
        return 0.93 - 0.475 * (y - 0.62)
    ys = [-0.74, -0.56, -0.38, -0.18, 0.03, 0.24, 0.45, 0.66, 0.87, 1.07, 1.26, 1.44, 1.6]; hs = [0.17, 0.22, 0.27, 0.32, 0.34, 0.31, 0.27, 0.23, 0.2, 0.17, 0.14, 0.11, 0.08]
    for i, y in enumerate(ys):
        b = 'neck' if y < -0.5 else 'chest' if y < 0 else 'body' if y < 0.62 else 'tail1' if y < 1.0 else 'tail2' if y < 1.36 else 'tail3'; x = 0.0 if y < 1.1 else (y - 1.1) * 0.24; h = hs[i]; sd = 0.035 * (1 if i % 2 else -1) * (y < 1.0)
        m.shard((x + sd, y, back(y) - 0.06), (sd * 2.5, 0.42, 1), (0, -1, 0.35), h * 1.15, h * 0.42, 0.03, 'scale', (mix(CHAR, C(EMB), 0.35), CHAR, C('#8a5a4a')), b, mat='hide', closed=True, soft=0.35, tint=0.35, thr=40, curl=-0.1)
        if i < 11:
            m.ell((x, y + 0.1, back(y + 0.1) - 0.008), (0.036, 0.075, 0.022), C(EMB), b, fuse=None, mat='glow', sub=1)
    # ---- cracks: thin branching seams of fire on shoulder, haunch and throat
    for sx in (1, -1):
        for (c, r, bn, path) in (((0, -0.2, 0.72), (0.37, 0.4, 0.35), 'chest', ((0.85, -0.55, 0.35), (0.9, -0.3, 0.15), (0.95, -0.12, 0.35), (0.86, 0.15, 0.3), (0.85, 0.3, 0.55))), ((0, -0.2, 0.72), (0.37, 0.4, 0.35), 'chest', ((0.95, -0.12, 0.35), (0.8, -0.1, 0.65), (0.66, -0.25, 0.8))),
                                 ((0, 0.46, 0.68), (0.3, 0.32, 0.29), 'body', ((0.8, -0.6, 0.5), (0.9, -0.2, 0.45), (0.8, 0.05, 0.7), (0.72, 0.4, 0.66))), ((0, 0.14, 0.68), (0.35, 0.4, 0.31), 'body', ((0.93, -0.25, 0.1), (0.97, 0.1, 0.25), (0.9, 0.35, 0.05)))):
            pts = [V(c) + Vector((sx * d.x * r[0], d.y * r[1], d.z * r[2])) * 1.005 for d in (V(q).normalized() for q in path)]
            m.ctube(pts, [0.006] + [0.021] * (len(pts) - 2) + [0.005], C(EMB), bn, n=4, sub=2, caps=False, mat='glow', squash=(1.0, 0.8))
        # ---- eyes, horns, frill, teeth
        m.orb((sx * 0.15, -1.12, 1.105), 0.056, (sx * 0.75, -1, 0.42), 'head', iris='#ffd02a', white=C('#2a0f10'), pupil=0.5, iris_r=1.05, slit=0.72, glow=True, lid=DEEP, lid_open=28, lid_tilt=26, lidbone='lids', n=10, lid_mat='scales')
        m.ctube([(sx * 0.13, -0.93, 1.17), (sx * 0.27, -0.88, 1.29), (sx * 0.33, -0.98, 1.44), (sx * 0.28, -1.12, 1.58)], [0.066, 0.06, 0.042, 0.004], [C('#6a4630'), mix(HORN, C('#a87a4a'), 0.5), HORN, light(HORN, 0.4)], 'head', n=8, sub=3, mat='gloss', tint=0.0, ridge=lambda u: 1 + 0.07 * math.sin(u * 60) * (1 - u))
        m.claw((sx * 0.055, -1.38, 1.05), (sx * 0.15, -0.35, 1), 0.12, 0.034, 'head', col=HORN, curve=-0.2, n=6)
        for k in range(4):
            a = math.radians(18 + 26 * k); m.claw((sx * (0.19 + 0.015 * math.cos(a)), -0.82 + 0.02 * k, 1.13 - 0.075 * k), (sx * 0.8, 0.85, 0.45 - 0.42 * k), 0.17 - 0.022 * k, 0.034, 'head', col=CHAR, curve=0.1, n=5, mat='hide')
        for k in range(5):
            m.claw((sx * (0.09 + 0.012 * k), -1.4 + 0.085 * k, 0.905), (sx * 0.08, -0.05, -1), 0.1 if k == 0 else 0.055, 0.021, 'head', curve=0.0, n=5)
            if k < 4:
                m.claw((sx * (0.07 + 0.012 * k), -1.34 + 0.09 * k, 0.865), (sx * 0.1, 0, 1), 0.085 if k == 1 else 0.05, 0.018, 'jaw', curve=0.0, n=5)
        m.ell((sx * 0.05, -1.452, 1.0), (0.018, 0.012, 0.016), C('#ffb04a'), 'head', fuse=None, mat='glow', sub=1)
        # ---- wings: optimistic
        s_ = 'wingL' if sx > 0 else 'wingR'; X = lambda x, y, z: V((sx * x, y, z)); S0 = X(0.2, -0.1, 1.0); EL = X(0.36, -0.02, 1.2); T = [X(0.66, 0.12, 1.36), X(0.62, 0.32, 1.22), X(0.48, 0.44, 1.08), X(0.24, 0.34, 0.99)]
        m.ctube([S0, S0.lerp(EL, 0.5) + V((0, -0.01, 0)), EL], [0.05, 0.036, 0.032], [RUST, DEEP, DEEP], s_, n=6, sub=2, mat='scales'); m.claw(EL, X(0.1, -0.6, 0.9), 0.08, 0.02, s_, col=CHAR, n=4)
        for t in T[:3]:
            m.ctube([EL, EL.lerp(t, 0.5) + V((0, -0.01, 0.03)), t], [0.025, 0.017, 0.005], DEEP, s_, n=5, sub=2, caps=False, mat='scales')
        v, vc, f = [], [], []; R_ = T[:3] + [T[3]]
        for i in range(3):
            for j in range(4 if i == 2 else 3):
                a = j / 3; e = R_[i].lerp(R_[i + 1], a); sc = math.sin(math.pi * a)
                for u in (0.0, 0.35, 0.7, 1.0):
                    uu = u * (1 - 0.2 * sc); st = EL.lerp(S0, max(0, (i + a - 2)) if i + a > 2 else 0); q = st.lerp(e, uu) + V((0, -0.008, 0.03 * math.sin(math.pi * uu) * (1 - sc) - 0.025 * sc * uu)); v.append(q); vc.append(mix(mix(C('#e8843a'), RUST, 0.35 + 0.4 * (1 - sc)), CHAR, 0.75 * smooth01((uu - 0.72) / 0.25)))
        nr = len(v) // 4
        for a in range(nr - 1):
            for u in range(3):
                f.append((a * 4 + u, a * 4 + u + 1, a * 4 + u + 5, a * 4 + u + 4))
        m.sheet(v, f, vc, s_, mat='hide', thick=0.006, thr=180)
    m.ell((0, -1.14, 0.893), (0.085, 0.2, 0.02), MOUTH, 'jaw', fuse=None, mat='gloss', rot=(9, 0, 0))
    m.ctube([(0, -1.08, 0.9), (0, -1.25, 0.885), (0.0, -1.35, 0.9)], [0.04, 0.045, 0.01], [MOUTH, C('#d0484a'), C('#e86a5a')], 'jaw', n=7, sub=2, squash=(1.0, 0.35), mat='gloss', tint=0.0)
    with m.keep():          # ---- the mitt: quilted, singed, speared through the palm by the right horn
        c = V((-0.32, -1.04, 1.5)); q_ = 1.45; ax = V((0.18, -0.35, 1)).normalized(); s_ = V((1, 0.2, 0)); s_ = (s_ - ax * s_.dot(ax)).normalized(); n_ = ax.cross(s_)
        prof = [(a * q_, b * q_, d * q_) for a, b, d in ((-0.15, 0.078, 0.055), (-0.13, 0.092, 0.06), (-0.075, 0.084, 0.052), (-0.06, 0.09, 0.058), (0.02, 0.1, 0.066), (0.1, 0.098, 0.06), (0.16, 0.075, 0.046), (0.195, 0.03, 0.022))]; v, vc, f = [], [], []; N = 12
        for i, (z, w, d) in enumerate(prof):
            for k in range(N):
                a = math.tau * k / N; q = c + ax * z + s_ * (math.cos(a) * w) + n_ * (math.sin(a) * d); v.append(q); vc.append(C('#fff0cf') if i < 3 else mix(mix(MITT, dark(MITT, 0.72), (k + i) % 2), CHAR, 0.85 * smooth01((z - 0.17) / 0.12)))
        for i in range(len(prof) - 1):
            for k in range(N):
                f.append((i * N + k, i * N + (k + 1) % N, (i + 1) * N + (k + 1) % N, (i + 1) * N + k))
        v += [c + ax * 0.21 * q_, c - ax * 0.135 * q_]; vc += [CHAR, dark(MITT, 0.4)]
        for k in range(N):
            f += [((len(prof) - 1) * N + k, (len(prof) - 1) * N + (k + 1) % N, len(v) - 2), ((k + 1) % N, k, len(v) - 1)]
        m.mesh(v, f, vc, 'mitt', 'hide', 180, fix=True)
        m.ctube([c + (s_ * -0.07 - ax * 0.03) * q_, c + (s_ * -0.135 + ax * 0.03) * q_, c + (s_ * -0.155 + ax * 0.09) * q_], [0.066, 0.064, 0.034], [MITT, MITT, mix(MITT, CHAR, 0.6)], 'mitt', n=8, sub=2, mat='hide', squash=(1, 0.95)); m.torus(c - ax * 0.25 + s_ * 0.05, 0.036, 0.01, C('#fff0cf'), 'mitt', rot=(80, 0, 20), n=9, m=4, mat='hide')
    m.scale_all(0.92); kk = 0.92
    # ---------------------------------------------------------------- motion
    F, H = [('legFL', 0.0), ('legFR', 0.5)], [('legBL', 0.75), ('legBR', 0.25)]; FA, HA = (0.12 * kk, 0.11 * kk), (0.16 * kk, 0.15 * kk)
    for i in range(4):
        m.spring('tail%d' % (i + 1), V(TL[i + 1]) * kk, f=1.7, damp=0.4, limit=32, gain=0.7)
    m.spring('mitt', V((-0.33, -1.03, 1.68)) * kk, f=4, damp=0.15, limit=20)

    def idle(t):            # breathes like a forge; the wings try something; a cough of heat
        br = sn(t); fl = pulse(t, 0.56, 0.6, 0.74, 0.82); w = 22 * sn((t - 0.56) * 22) * fl; hu = bump(t, 0.3, 0.36, 0.46)
        return merge({'body': P(loc=(0, 0, 0.01 * br)), 'chest': P(s=(1 + 0.03 * br, 1, 1 + 0.02 * br), rot=(-1.5 * br, 0, 0)), 'neck': P(rot=(3 * br - 9 * hu, 0, 7 * sn(t, 0.2))), 'head': P(rot=(-3 * br + 6 * hu, 0, 8 * sn(t, 0.1))), 'jaw': P(rot=(4 + 3 * br + 22 * hu, 0, 0)),
                      'wingL': P(rot=(0, -w - 8 * fl, 0)), 'wingR': P(rot=(0, w + 8 * fl, 0)), 'tail1': P(rot=(3 * sn(t, 0.2), 0, 6 * sn(t))), 'tail2': P(rot=(0, 0, 8 * sn(t, -0.15))), 'tail3': P(rot=(0, 0, 10 * sn(t, -0.3))), 'tail4': P(rot=(0, 0, 12 * sn(t, -0.45)))}, lids(t, 0.08, 0.5, 0.88, deg=84))
    m.clip('idle', 2.4, idle, True)

    def move(t):            # a heavy walk: shoulders roll, head counters, tail follows the hips
        g = merge(gait(t, F, 0.62, 0.42, 0.15, arm=FA, heel=30), gait(t, H, 0.62, 0.42, 0.13, arm=HA, heel=26))
        return merge(g, {'body': P(loc=(0.02 * sn(t, 0.05), 0, 0.016 * sn(t * 2, 0.3)), rot=(1.5 * sn(t * 2), 4 * sn(t, 0.05), 4 * sn(t, 0.2))), 'chest': P(rot=(0, -3 * sn(t), -6 * sn(t, 0.2))), 'neck': P(rot=(7 + 3 * sn(t * 2, 0.5), 0, 4 * sn(t, 0.2))), 'head': P(rot=(-4 + 3 * sn(t * 2, 0.4), 0, 3 * sn(t, 0.1))), 'jaw': P(rot=(5, 0, 0)),
                         'wingL': P(rot=(0, -6 * sn(t * 2), 0)), 'wingR': P(rot=(0, 6 * sn(t * 2), 0)), 'tail1': P(rot=(4, 0, -8 * sn(t, 0.2))), 'tail2': P(rot=(0, 0, -9 * sn(t, 0.05))), 'tail3': P(rot=(0, 0, -10 * sn(t, -0.1)))})
    m.clip('move', 0.8, move, True)

    def attack(t):          # rears its neck, wings up, and bites down with its whole front end
        w = pulse(t, 0.0, 0.18, 0.23, 0.32); k = snap(t, 0.25, 0.37) * (1 - seg(t, 0.55, 1.0)); sh = pulse(t, 0.4, 0.44, 0.56, 0.7)
        return {'body': P(loc=(0, 0.09 * w - 0.2 * k, -0.02 * w), rot=(-8 * w + 5 * k, 0, 0)), 'chest': P(rot=(-10 * w + 8 * k, 0, 0)), 'neck': P(rot=(-34 * w + 26 * k, 0, 6 * sn(t * 6) * sh)), 'head': P(rot=(4 * w - 12 * k, 0, 10 * sn(t * 6, 0.1) * sh)), 'jaw': P(rot=(12 * w + 42 * bump(t, 0.13, 0.28, 0.38) + 4 * sh, 0, 0)),
                'wingL': P(rot=(0, -46 * w - 14 * k, 0)), 'wingR': P(rot=(0, 46 * w + 14 * k, 0)), 'tail1': P(rot=(12 * w - 10 * k, 0, 10 * k)), 'tail2': P(rot=(0, 0, 14 * k)), 'lids': P(rot=(20 * k, 0, 0)),
                '#legFR': P(loc=(0, 0.03 * w - 0.2 * k, 0.16 * w + 0.05 * bump(t, 0.2, 0.28, 0.36)), rot=(-14 * w, 0, 0)), '#legFL': P(loc=(0, -0.08 * k, 0.04 * bump(t, 0.2, 0.28, 0.36)))}
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.3, 1.0))
        return {'body': P(loc=(0.02 * k, 0.07 * k, -0.04 * k), rot=(-4 * k, 4 * k, 4 * k)), 'neck': P(rot=(-18 * k, 0, 12 * k)), 'head': P(rot=(-12 * k, 10 * k, 12 * k)), 'jaw': P(rot=(26 * k, 0, 0)), 'lids': P(rot=(84 * k, 0, 0)), 'wingL': P(rot=(0, -30 * k, 0)), 'wingR': P(rot=(0, 30 * k, 0)), 'tail1': P(rot=(8 * k, 0, 0))}
    m.clip('hit', 0.36, hit, False)

    def death(t):           # one great breath in, nothing comes out, legs go to the four corners, chin last
        up = pulse(t, 0.0, 0.16, 0.26, 0.4); a = seg(t, 0.3, 0.54); b = bump(t, 0.54, 0.61, 0.7); n2 = seg(t, 0.42, 0.62); nb = bump(t, 0.62, 0.68, 0.76)
        p = {'body': P(loc=(0, 0.02 * up, 0.03 * up - 0.33 * a + 0.025 * b), rot=(-6 * up, 3 * a, 0)), 'chest': P(rot=(-9 * up, 0, 0), s=(1 + 0.1 * up + 0.05 * a, 1, 1 + 0.08 * up - 0.04 * a)), 'neck': P(rot=(-28 * up + 18 * n2 - 3 * nb, 0, 16 * n2)), 'head': P(rot=(-8 * up - 12 * n2 - 5 * nb, 13 * n2, 10 * n2)), 'jaw': P(rot=(26 * up + 9 * n2 + 6 * nb, 0, 0)),
             'lids': P(rot=(104 * n2, 0, 0)), 'wingL': P(rot=(0, -40 * up + 34 * a, 0)), 'wingR': P(rot=(0, 40 * up - 34 * a, 0)), 'tail1': P(rot=(9 * up + 5 * a - 5 * b, 0, 6 * a)), 'tail2': P(rot=(4 * a - 3 * b, 0, 9 * a)), 'tail3': P(rot=(1 * a, 0, 14 * a)), 'tail4': P(rot=(3 * a, 0, 16 * a)), 'mitt': P(rot=(0, -20 * nb, 0))}
        for nm, sx, fr in (('legFL', 1, 1), ('legFR', -1, 1), ('legBL', 1, 0), ('legBR', -1, 0)):
            p['#' + nm] = P(loc=(sx * 0.2 * a, (-0.2 if fr else 0.16) * a, 0), rot=(0, 0, sx * 26 * a))
        return p
    m.clip('death', 1.1, death, False)


# ------------------------------------------------------------------ mon_lost_umbrella
# Lost property that stopped waiting. Four umbrellas that fly like bats: a bank manager's black brolly, a spotted
# navy one, a beach stripe, and a child's frog. Each has a claim tag nobody came for and an eye in the tear.

def _brolly(m, i, hub, R, tilt, yaw, cols, torn, hcol, eye, dots=None, frog=False, trim=None):
    """One umbrella. The canopy is two halves hinged on its front-back line, like wings. Gore k runs from rib k to
    rib k+1, counted from its right-hand rib round by the back; torn: gore -> 'gone' | 'half'."""
    hub = V(hub); Rm = (Matrix.Rotation(math.radians(yaw), 3, 'Z') @ Matrix.Rotation(math.radians(tilt), 3, 'X'))
    L_ = lambda x, y, z: hub + Rm @ Vector((x, y, z))
    ub = m.bone('u%d' % i, hub, 'body'); bl, br = m.bone('u%dL' % i, hub, ub), m.bone('u%dR' % i, hub, ub); hb = m.bone('u%dh' % i, L_(0, 0, -0.12), ub); lb = m.bone('u%dlid' % i, L_(*eye[0]), eye[3](bl, br, ub)); tb = m.bone('u%dtag' % i, L_(0, -0.02, -1.02 * R - 0.12), hb)
    H = 0.4 * R
    def dome(a, r):          # a: angle, r 0..1; scallops between ribs, sag of the cloth
        g = (a / (math.pi / 4)) % 1.0; sc = math.sin(math.pi * g); rr = R * r * (1 - 0.1 * sc * r * r)
        return L_(math.cos(a) * rr, math.sin(a) * rr, -H * r ** 1.9 - 0.035 * R * sc * r)
    def wt(p):
        x = (Rm.inverted() @ (p - hub)).x; k = smooth01(0.5 + x / (0.22 * R)); return {b: w for b, w in ((bl, k), (br, 1 - k)) if w > 0.01}
    RS = (0.05, 0.3, 0.56, 0.8, 1.0); NA = 3
    for k in range(8):
        st = torn.get(k)
        if st == 'gone':
            for q in (0.06, 0.94):       # shreds left on the ribs
                a = (k + q) * math.pi / 4; p0 = dome(a, 0.5); m.shard(p0, dome(a + (0.18 if q < 0.5 else -0.18), 0.85) - p0, Rm @ V((0, 0, 1)), 0.3 * R, 0.05 * R, 0.004, 'tuft', dark(cols[k % len(cols)], 0.8), max(wt(p0), key=wt(p0).get), mat='cloth', closed=True)
            continue
        c = cols[k % len(cols)]; v, vc, w, f = [], [], [], []; nr = len(RS) if st != 'half' else 4
        for ri in range(nr):
            for j in range(NA + 1):
                a = (k + j / NA) * math.pi / 4; r = RS[ri]
                if st == 'half' and ri == nr - 1:
                    r += (0.1, -0.16, 0.05, -0.12)[j]
                p = dome(a, r); sh = 0.72 + 0.4 * math.sin(math.pi * j / NA) + 0.1 * (r - 0.5); col = tuple(min(1, x * sh) for x in c)
                if trim and ri == len(RS) - 1:
                    col = trim
                v.append(p); vc.append(col if not (st == 'half' and ri == nr - 1) else dark(col, 0.5)); w.append(wt(p))
        for ri in range(nr - 1):
            for j in range(NA):
                f.append((ri * 4 + j, ri * 4 + j + 1, ri * 4 + j + 5, ri * 4 + j + 4))
        nn = (v[f[-1][1]] - v[f[-1][0]]).cross(v[f[-1][3]] - v[f[-1][0]])
        if nn.dot(Rm @ V((0, 0, 1))) < 0:
            f = [tuple(reversed(q)) for q in f]
        m.sheet(v, f, vc, bl, mat='cloth', thick=0.006, w=w, thr=50)
        if dots and st is None:
            for (g, r, s) in ((0.5, 0.45, 0.05), (0.27, 0.75, 0.058), (0.75, 0.8, 0.052)):
                a = (k + g) * math.pi / 4; c0 = dome(a, r); e1 = (dome(a + 0.05, r) - c0).normalized(); e2 = (dome(a, r + 0.05) - c0).normalized(); n_ = e1.cross(e2).normalized(); n_ = n_ if n_.dot(Rm @ V((0, 0, 1))) > 0 else -n_
                pv = [c0 + n_ * 0.014] + [c0 + (e1 * math.cos(math.tau * q / 8) + e2 * math.sin(math.tau * q / 8)) * s * R * 1.5 + n_ * 0.009 for q in range(8)]; ff = [(0, 1 + q, 1 + (q + 1) % 8) for q in range(8)]
                if (pv[1] - pv[0]).cross(pv[2] - pv[0]).dot(n_) < 0:
                    ff = [tuple(reversed(q)) for q in ff]
                m.mesh(pv, ff, dots, bl, 'cloth', 60, w=[wt(c0)] * 9, tint=0.0)
    for k in range(8):           # ribs: a bright line on top of each seam, bent ends poking out
        a = k * math.pi / 4; e = 1.1 if torn.get(k) == 'gone' or torn.get((k - 1) % 8) == 'gone' else 1.05; pts = [dome(a, r) + Rm @ V((0, 0, 0.006)) for r in (0.04, 0.5, 1.0)]; pts.append(pts[-1] + (pts[-1] - pts[-2]) * 0.18 + V((0, 0, 0.1 * R * (1 if e > 1.06 else 0))))
        b = max(wt(pts[2]), key=wt(pts[2]).get); m.ctube(pts, [0.009, 0.009, 0.008, 0.006], C('#aab0b8'), b, n=4, sub=1, caps=False, mat='gloss', tint=0.0); m.ball(pts[-1], 0.014, STEEL, b, mat='gloss', sub=1, )
        if k % 2:
            m.ctube([L_(0, 0, -0.52 * R), dome(a, 0.52) - V((0, 0, 0.01))], 0.006, C('#7a8088'), b, n=3, sub=1, caps=False, mat='gloss', tint=0.0)
    # ---- pole, ferrule, crook
    with m.keep():
        m.ctube([L_(0, 0, 0.1), L_(0, 0, 0.02), L_(0, 0, -0.5 * R), L_(0, 0, -1.02 * R)], [0.012, 0.016, 0.015, 0.015], C('#9aa0a8'), hb, n=6, sub=1, mat='gloss'); m.claw(L_(0, 0, 0.06), Rm @ V((0, 0, 1)), 0.11 * R + 0.05, 0.02, ub, col=STEEL, n=6, curve=0.0); m.lathe([(0.0, 0.03), (0.04, 0.024), (0.06, 0.0)], dark(cols[0], 0.6), ub, base=L_(0, 0, 0.004), axis=Rm @ V((0, 0, 1)), n=9, mat='cloth', thr=60)
        z = -1.0 * R; h = 0.13 * R + 0.02
        m.ctube([L_(0, 0, z), L_(0, 0, z - 0.2 * R), L_(0, -0.35 * h, z - 0.2 * R - 0.9 * h), L_(0, -1.4 * h, z - 0.2 * R - 1.0 * h), L_(0, -1.9 * h, z - 0.2 * R - 0.2 * h)], [0.026, 0.028, 0.028, 0.027, 0.022], [light(hcol, 0.15), hcol, hcol, hcol, light(hcol, 0.1)], hb, n=7, sub=3, mat='wax')
        # claim tag
        o = L_(0, -0.03, z - 0.05); m.ctube([o, o + V((0, -0.02, -0.07))], 0.004, C('#d8b878'), tb, n=3, sub=1, caps=False, mat='cloth')
        q = [o + V(p) for p in ((0, -0.02, -0.06), (-0.04, -0.02, -0.09), (-0.04, -0.035, -0.21), (0.04, -0.035, -0.21), (0.04, -0.02, -0.09))]; m.sheet(q, [(0, 1, 2, 3, 4)], C('#f2d68a'), tb, mat='cloth', thick=0.006, thr=20)
        m.box(o + V((0, -0.0345, -0.14)), (0.05, 0.005, 0.016), C('#8a2a20'), tb, rot=(-7, 0, 0), mat='cloth'); m.box(o + V((0, -0.0375, -0.172)), (0.05, 0.005, 0.01), INKY, tb, rot=(-7, 0, 0), mat='cloth')
    # ---- the eye in the tear
    ec, er, ir, _ = eye; c0 = L_(*ec); d = (Rm @ V((0, -0.55, 0.8)) + V((0, -0.35, 0))).normalized(); pb = _(bl, br, ub)
    if frog:
        G = cols[0]
        for sx in (1, -1):
            c1 = L_(sx * 0.42 * R, -0.42 * R, -0.03 * R); b1 = bl if sx > 0 else br; m.ell(c1 - d * 0.02, (er * 1.25,) * 3, G, b1, fuse=None, mat='cloth', sub=2)
            m.bone('u%dlid%s' % (i, 'L' if sx > 0 else 'R'), c1, b1); m.orb(c1 + d * 0.03, er, d + V((sx * 0.12, 0, 0)), b1, iris=ir, white=C('#fbf6e2'), pupil=0.6, iris_r=0.72, glow=False, lid=dark(G, 0.85), lid_open=44, lid_tilt=8, lidbone='u%dlid%s' % (i, 'L' if sx > 0 else 'R'), n=10, lid_mat='cloth')
        return ub, bl, br, hb, ['u%dlidL' % i, 'u%dlidR' % i], hub, R, Rm @ V((0, 1, 0))
    m.orb(c0, er, d, pb, iris=ir, white=C('#fdf3d6'), pupil=0.46, iris_r=0.82, glow=True, lid=dark(cols[0], 0.8), lid_open=46, lid_tilt=0, lidbone=lb, n=12, lid_mat='cloth', low=-48)
    for k in range(7):           # torn threads round the hole
        a = math.tau * k / 7; s_ = d.orthogonal().normalized(); t_ = d.cross(s_); q = s_ * math.cos(a) + t_ * math.sin(a); m.shard(c0 + q * er * 0.95 - d * er * 0.15, q + d * 0.45, d, er * 0.55, er * 0.24, 0.004, 'tuft', dark(cols[0], 0.7), pb, mat='cloth', closed=True)
    return ub, bl, br, hb, [lb], hub, R, Rm @ V((0, 1, 0))


INKY = C('#2a2430')


@beast('mon_lost_umbrella', tris=8900, size=2.0)
def mon_lost_umbrella(m):
    m.bone('body', (0, 0, 1.4))
    left, right, mid = (lambda l, r, u: l), (lambda l, r, u: r), (lambda l, r, u: u); U = []
    BLACK_ = C('#454552'); NAVY = C('#2f4fa0'); RED_ = C('#cf4a3e'); CREAM = C('#f3e6c8'); FROG = C('#58a83c')
    U.append(_brolly(m, 0, (0.18, -0.48, 1.74), 0.62, 14, 8, [BLACK_], {4: 'gone', 0: 'half'}, C('#8a5a30'), ((0.24, -0.3, -0.07), 0.105, '#ffd83a', left), trim=C('#2a2a34')) + (0.0,))
    U.append(_brolly(m, 1, (-0.86, 0.08, 1.52), 0.54, 12, -26, [NAVY], {1: 'gone', 3: 'half'}, C('#d8c8a0'), ((0.16, -0.28, -0.05), 0.09, '#7dffd8', left), dots=CREAM) + (0.3,))
    U.append(_brolly(m, 2, (0.88, 0.34, 1.36), 0.54, 14, 28, [RED_, CREAM], {1: 'gone'}, C('#3a3a44'), ((-0.18, -0.27, -0.05), 0.09, '#ffd83a', right)) + (0.6,))
    U.append(_brolly(m, 3, (-0.04, 0.86, 1.84), 0.42, 18, -6, [FROG, light(FROG, 0.12)], {3: 'half'}, C('#f0b92c'), ((0, -0.2, 0), 0.075, '#2a2018', mid), frog=True) + (0.8,))
    for i, u in enumerate(U):
        m.spring('u%dtag' % i, V(u[5]) + V((0, 0, -1.02 * u[6] - 0.34)), f=2.6, damp=0.14, limit=60); m.spring('u%dh' % i, V(u[5]) + V((0, 0, -1.2 * u[6])), f=1.6, damp=0.35, limit=26, gain=0.8)

    def wings(u, a):             # + = wings up
        return {u[1]: P(rot=spin(u[7], -a)), u[2]: P(rot=spin(u[7], a))}

    def flock(t, f, flap, base, bob, sway, n=2):
        p = {}
        for u in U:
            a = sn(t * f * n, u[8]); p.update(wings(u, base + flap * a)); p[u[0]] = P(loc=(0.04 * sn(t * f, u[8] + 0.3), 0, bob * -sn(t * f * n, u[8] - 0.08) + 0.05 * sn(t * f, u[8])), rot=(sway * 0.5 * sn(t * f, u[8] + 0.2), sway * 0.4 * sn(t * f, u[8]), sway * sn(t * f, u[8])))
        return p

    def wink(t, *at):
        out = {}
        for i, a in enumerate(at):
            for b in U[i][4]:
                out[b] = P(rot=(92 * bump(t, a, a + 0.03, a + 0.07), 0, 0))
        return out
    m.clip('idle', 2.4, lambda t: merge(flock(t, 1, 24, 8, 0.05, 7, 3), wink(t, 0.1, 0.36, 0.6, 0.8)), True)
    m.clip('move', 0.7, lambda t: merge(flock(t, 1, 32, 10, 0.06, 6, 1), {u[0]: P(rot=(13, 0, 0)) for u in U}), True)

    def attack(t):          # they snap half shut, points first, and jab one after another
        p = {}
        for n, u in enumerate(U):
            o = 0.035 * n; w = pulse(t, 0.0, 0.15 + o, 0.2 + o, 0.3 + o); k = snap(t, 0.23 + o, 0.33 + o) * (1 - seg(t, 0.52 + o, 0.97)); p.update(wings(u, 46 * w - 58 * k)); p[u[0]] = P(loc=(0, 0.16 * w - (0.42 + 0.05 * n) * k, 0.12 * w - 0.2 * k), rot=(-20 * w + 74 * k, 0, 0))
            for b in u[4]:
                p[b] = P(rot=(30 * k - 12 * w, 0, 0))
        return p
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.35, 1.0)); p = {}
        for n, u in enumerate(U):
            sd = 1 if n % 2 else -1; p.update(wings(u, 60 * k)); p[u[0]] = P(loc=(0.05 * sd * k, 0.13 * k, 0.05 * k), rot=(-20 * k, 14 * sd * k, 12 * sd * k))
            for b in u[4]:
                p[b] = P(rot=(88 * k, 0, 0))
        return p
    m.clip('hit', 0.36, hit, False)

    def death(t):           # blown inside out, then folded, then down: one, two, three, and the frog last
        p = {}
        for n, u in enumerate(U):
            d0 = 0.04 + 0.09 * n; inv = bump(t, d0, d0 + 0.1, d0 + 0.26); a = max(0.0, min(1.0, (t - d0 - 0.08) / 0.34)); a = a * a; la = seg(t, d0 + 0.3, d0 + 0.46); b = bump(t, d0 + 0.42, d0 + 0.49, d0 + 0.58); sd = 1 if n % 2 == 0 else -1
            p.update(wings(u, 76 * inv * (1 - la) - 58 * la)); p[u[0]] = P(loc=(sd * 0.1 * a, -0.06 * a, 0.12 * inv - (u[5].z - 0.42 * u[6] - 0.1) * a + 0.06 * b), rot=(0, sd * 84 * la, sd * (34 * a)))
            for q in u[4]:
                p[q] = P(rot=(94 * la, 0, 0))
        return p
    m.clip('death', 1.3, death, False)
