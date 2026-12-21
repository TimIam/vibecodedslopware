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
    SAUS = C('#a8472c')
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
            R.append((math.sin(a) * 0.295, -0.4 + 0.1 * math.cos(a), 0.9 + math.cos(a) * 0.285))
        for k in range(7):
            link(R[k], R[k + 1], 'neck', 0.042)
        link(R[0], (-0.02, -0.52, 0.64), 'neck', 0.042); link(R[7], (0.06, -0.51, 0.62), 'neck', 0.042)
        m.ball((0.02, -0.53, 0.64), 0.034, dark(SAUS, 0.75), 'neck', sub=1, mat='gloss')
        m.bone('saus1', (0.06, -0.5, 0.62), 'neck'); m.bone('saus2', (0.12, -0.48, 0.47), 'saus1')
        link((0.05, -0.52, 0.63), (0.12, -0.49, 0.47), 'saus1', 0.043); link((0.12, -0.49, 0.47), (0.14, -0.48, 0.32), 'saus2', 0.043)
        link((-0.01, -0.52, 0.63), (-0.09, -0.5, 0.49), 'saus1', 0.043)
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
             'head': P(rot=(-18 * st + 6 * a, 6 * a, -6 * a)), 'jaw': P(rot=(26 * st + 16 * a, 0, 0)), 'lids': P(rot=(84 * a, 0, 0)), 'earL': P(rot=(-30 * a, 0, 0)), 'earR': P(rot=(-10 * a, 20 * a, 0)),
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
    m.keep_col(BEAK, HORN, LEG, GAPE)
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
    c0, rx, ry, rz = V((0, 0.38, 0.47)), 0.27, 0.31, 0.245; Ra = _rotm((-14, 0, 0))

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
# Hovering stinger: striped abdomen curled under on a pinched waist, four glassy wings, ember compound eyes.

@model('mon_wasp', tris=3800, size=0.8)
def mon_wasp(m):
    YEL = C('#f2b92a'); BLK = C('#2f2a36'); THX = C('#4a3b3a'); WING = C('#d6ecf2'); EYE = C('#ff5a1a'); LEG = C('#3a2f33')
    m.keep_col(BLK, WING, EYE, LEG)                  # a variant recolours the yellow bands and the thorax
    m.bone('body', (0, -0.02, 1.34))
    m.bone('head', (0, -0.2, 1.38), 'body')
    m.bone('abd1', (0, 0.14, 1.31), 'body'); m.bone('abd2', (0, 0.55, 1.13), 'abd1')
    m.bone('legs', (0, -0.02, 1.24), 'body')
    # thorax + fuzzy collar
    m.ell((0, -0.03, 1.35), (0.17, 0.2, 0.17), THX, 'body')
    m.ell((0, -0.16, 1.38), (0.15, 0.07, 0.14), YEL, 'body')
    m.ell((0, 0.1, 1.44), (0.1, 0.09, 0.06), YEL, 'body')
    # head: wide face, huge eyes, mandibles, antennae
    m.ell((0, -0.31, 1.38), (0.16, 0.12, 0.15), YEL, 'head')
    m.ell((0, -0.37, 1.3), (0.09, 0.08, 0.08), YEL, 'head')
    for sx in (1, -1):
        m.ell((sx * 0.125, -0.34, 1.42), (0.085, 0.085, 0.115), EYE, 'head', rot=(0, sx * 22, sx * 20), fuse=None, mat='glow', sub=2)
        m.ball((sx * 0.15, -0.4, 1.46), 0.03, light(EYE, 0.7), 'head', mat='glow', sub=1)
        m.cone((sx * 0.06, -0.41, 1.27), (sx * 0.015, -0.47, 1.19), 0.032, 0, BLK, 'head', n=5)
        limb(m, [(sx * 0.05, -0.38, 1.5), (sx * 0.13, -0.5, 1.64), (sx * 0.2, -0.66, 1.6)], [0.018, 0.016, 0.01], BLK, 'head', n=5)
    # abdomen: stacked bands, curling down and forward to the sting
    seg_ = [((0, 0.17, 1.3), 0.075, THX, 'abd1', 0), ((0, 0.28, 1.27), 0.13, YEL, 'abd1', -20), ((0, 0.39, 1.23), 0.17, BLK, 'abd1', -25), ((0, 0.5, 1.17), 0.19, YEL, 'abd1', -35),
            ((0, 0.6, 1.08), 0.185, BLK, 'abd2', -50), ((0, 0.67, 0.97), 0.16, YEL, 'abd2', -65), ((0, 0.7, 0.86), 0.125, BLK, 'abd2', -80), ((0, 0.69, 0.77), 0.085, YEL, 'abd2', -95)]
    for i, (c, r, col, b, tilt) in enumerate(seg_):
        m.ell(c, (r, r * 0.72, r) if i else (r, r, r), col, b, rot=(tilt, 0, 0))
    m.cone((0, 0.69, 0.76), (0, 0.58, 0.52), 0.045, 0, BLK, 'abd2', n=6, mat='gloss')         # sting
    m.ball((0, 0.582, 0.525), 0.024, C('#b6ff3a'), 'abd2', mat='glow', sub=1)                 # venom drop
    # wings: fore and hind pair, each on its own bone
    for sx in (1, -1):
        for nm, root, tip, w in (('F', (0.07, -0.06, 1.49), (0.8, 0.02, 1.84), 0.2), ('H', (0.07, 0.07, 1.47), (0.66, 0.3, 1.62), 0.16)):
            b = m.bone('wing%s%s' % (nm, 'L' if sx > 0 else 'R'), (sx * root[0], root[1], root[2]), 'body')
            r0 = V((sx * root[0], root[1], root[2])); t0 = V((sx * tip[0], tip[1], tip[2]))
            ax = (t0 - r0); side = ax.cross(Vector((0, 0, 1))).normalized() * (1 if sx > 0 else -1)     # toward the back
            pts = [r0, r0.lerp(t0, 0.35) - side * w * 0.35, r0.lerp(t0, 0.8) - side * w * 0.4, t0, r0.lerp(t0, 0.85) + side * w * 0.75, r0.lerp(t0, 0.4) + side * w * 0.8]
            m.fin(pts, 0.012, WING, b, mat='gloss')
            limb(m, [r0, r0.lerp(t0, 0.35) - side * w * 0.33, r0.lerp(t0, 0.8) - side * w * 0.38], [0.018, 0.014, 0.008], LEG, b, n=4)
    # legs, dangling
    for sx in (1, -1):
        for y, fx, fy, fz in ((-0.12, 0.2, -0.3, 1.0), (0.0, 0.3, -0.02, 0.9), (0.1, 0.26, 0.2, 0.98)):
            limb(m, [(sx * 0.1, y, 1.24), (sx * 0.26, y + (fy - y) * 0.3, 1.16), (sx * fx, fy, fz)], [0.03, 0.026, 0.01], LEG, 'legs', n=5)
    rescale(m, 0.95)
    animate(m, 'fly', head='head', attack='sting', death='drop', fall_drop=0.97, hover=0.12, bob=0.05)

    def buzz(f, amp=30, base=-6):
        def fn(t):
            a = base + amp * sn(t * f); b = base + amp * sn(t * f, 0.3)
            return {'wingFL': P(rot=(0, a, 0)), 'wingFR': P(rot=(0, -a, 0)), 'wingHL': P(rot=(0, b, 0)), 'wingHR': P(rot=(0, -b, 0))}
        return fn
    curl = lambda a, b: {'abd1': P(rot=(a, 0, 0)), 'abd2': P(rot=(b, 0, 0))}
    m.layer('idle', lambda t: merge(buzz(18)(t), curl(5 * sn(t), 7 * sn(t, 0.15)), {'legs': P(rot=(8 * sn(t), 0, 0))}))
    m.layer('move', lambda t: merge(buzz(9, 34)(t), curl(14, 6), {'legs': P(rot=(-24, 0, 0))}))
    m.layer('attack', lambda t: merge(buzz(5, 34)(t), curl(26 * bump(t, 0, 0.28, 0.42) - 58 * bump(t, 0.34, 0.5, 0.95), 16 * bump(t, 0, 0.28, 0.42) - 40 * bump(t, 0.34, 0.5, 0.95)),
                                      {'body': P(rot=(-22 * bump(t, 0.34, 0.5, 0.95), 0, 0)), 'head': P(rot=(14 * bump(t, 0.34, 0.5, 0.95), 0, 0))}))
    m.layer('hit', lambda t: merge(buzz(3, 24)(t), curl(-20 * bump(t, 0, 0.3, 1), 0)))
    m.layer('death', lambda t: merge(buzz(8, 30 * (1 - seg(t, 0.1, 0.5)), -30 * seg(t, 0.1, 0.55))(t), curl(-30 * seg(t, 0.2, 0.6), -40 * seg(t, 0.2, 0.6)),
                                     {'legs': P(rot=(0, 0, 0), s=1 - 0.25 * seg(t, 0.3, 0.7))}))


# ------------------------------------------------------------------ mon_crab
# Fiddler crab the size of a cart: one absurd claw held high, googly eyes on stalks, barnacled shell.

@model('mon_crab', tris=5400, size=0.9)
def mon_crab(m):
    SH = C('#cc5a30'); SH2 = C('#8e3324'); CREAM = C('#edd5aa'); TIP = C('#3a2629'); BARN = C('#b7b3a2')
    m.keep_col(CREAM, TIP, BARN)
    m.bone('body', (0, 0.05, 0.36))
    m.bone('eyeL', (0.13, -0.26, 0.5), 'body'); m.bone('eyeR', (-0.13, -0.26, 0.5), 'body')
    m.bone('armL', (0.42, -0.16, 0.4), 'body'); m.bone('handL', (0.8, -0.3, 0.52), 'armL'); m.bone('pincerL', (0.86, -0.56, 0.78), 'handL')
    m.bone('armR', (-0.4, -0.2, 0.36), 'body')
    # shell
    m.ell((0, 0.05, 0.4), (0.52, 0.36, 0.2), SH, 'body')
    m.ell((0, 0.1, 0.5), (0.4, 0.27, 0.15), SH, 'body')
    m.ell((0, -0.2, 0.34), (0.3, 0.14, 0.12), CREAM, 'body')                       # face plate
    m.paint((0, 0.05, 0.22), (0.56, 0.4, 0.1), CREAM, 0.9)
    m.paint((0, 0.2, 0.62), (0.3, 0.2, 0.1), SH2, 0.55)
    for x, y in ((0.26, 0.02), (-0.24, 0.06), (0.0, 0.3)):
        m.paint((x, y, 0.6), (0.09, 0.08, 0.1), SH2, 0.6)
    for i in range(7):                                                              # spiked front rim
        a = math.radians(-60 + 20 * i)
        x, y = 0.52 * math.sin(a), 0.05 - 0.36 * math.cos(a)
        if abs(x) > 0.16:
            m.cone((x * 0.95, y * 0.95 + 0.01, 0.43), (x * 1.13, y * 1.16 - 0.02, 0.47), 0.045, 0, CREAM, 'body', n=5)
    for (x, y, r) in ((0.2, 0.22, 0.06), (-0.12, 0.26, 0.05), (-0.3, 0.1, 0.045), (0.02, 0.1, 0.04), (-0.22, 0.3, 0.035)):    # barnacles
        z = 0.5 + 0.15 * math.sqrt(max(0.0, 1 - (x / 0.4) ** 2 - ((y - 0.1) / 0.27) ** 2))
        m.cone((x, y, z - 0.03), (x, y, z + r * 0.9), r, r * 0.55, BARN, 'body', n=6)
        m.cyl((x, y, z + r * 0.9 - 0.004), (x, y, z + r * 0.9 + 0.004), r * 0.36, TIP, 'body', n=6)
    # mouth parts
    for sx in (1, -1):
        m.box((sx * 0.045, -0.335, 0.3), (0.075, 0.03, 0.11), dark(CREAM, 0.82), 'body', rot=(8, 0, sx * -8), bevel=0.012)
        # eyes on stalks
        eb = 'eyeL' if sx > 0 else 'eyeR'
        limb(m, [(sx * 0.13, -0.26, 0.48), (sx * 0.16, -0.33, 0.78)], [0.035, 0.03], SH, eb, n=6)
        m.ball((sx * 0.165, -0.34, 0.83), 0.08, WHITE, eb, mat='gloss', sub=2)
        m.ball((sx * 0.185, -0.395, 0.85), 0.042, BLACK, eb, mat='gloss', sub=1)
    # the big claw (its left: the side the camera sees)
    m.cap((0.42, -0.16, 0.4), (0.62, -0.26, 0.44), 0.12, 0.1, SH, 'armL', fuse='c')
    m.cap((0.62, -0.26, 0.44), (0.8, -0.3, 0.54), 0.1, 0.11, SH, 'armL', fuse='c')
    m.ell((0.86, -0.42, 0.62), (0.2, 0.27, 0.25), SH, 'handL', fuse='c')            # palm
    m.cap((0.86, -0.56, 0.5), (0.8, -0.86, 0.46), 0.13, 0.085, SH, 'handL', fuse='c')            # fixed finger
    m.cap((0.8, -0.86, 0.46), (0.74, -1.06, 0.52), 0.085, 0.03, CREAM, 'handL', fuse='c')
    m.cap((0.86, -0.56, 0.8), (0.82, -0.84, 0.82), 0.12, 0.085, SH, 'pincerL', fuse='c')         # thumb
    m.cap((0.82, -0.84, 0.82), (0.75, -1.04, 0.7), 0.085, 0.03, CREAM, 'pincerL', fuse='c')
    for i in range(3):
        m.cone((0.83 - 0.02 * i, -0.66 - 0.1 * i, 0.58 - 0.02 * i), (0.83 - 0.02 * i, -0.67 - 0.1 * i, 0.66 - 0.01 * i), 0.035, 0, CREAM, 'handL', n=5)
        m.cone((0.84 - 0.02 * i, -0.66 - 0.1 * i, 0.74 + 0.0 * i), (0.84 - 0.02 * i, -0.67 - 0.1 * i, 0.67), 0.035, 0, CREAM, 'pincerL', n=5)
    for (x, y, z) in ((1.0, -0.36, 0.72), (0.98, -0.5, 0.6), (0.92, -0.3, 0.84)):  # knobs on the palm
        m.cone((x - 0.04, y, z - 0.02), (x + 0.05, y + 0.01, z + 0.03), 0.04, 0, CREAM, 'handL', n=5)
    m.paint((0.9, -0.45, 0.42), (0.22, 0.4, 0.12), CREAM, 0.7)
    # the small claw
    m.cap((-0.4, -0.2, 0.36), (-0.52, -0.36, 0.3), 0.075, 0.065, SH, 'armR', fuse='c')
    m.ell((-0.5, -0.46, 0.3), (0.085, 0.12, 0.09), SH, 'armR', fuse='c')
    m.cone((-0.5, -0.52, 0.27), (-0.44, -0.7, 0.26), 0.05, 0, CREAM, 'armR', n=5)
    m.cone((-0.5, -0.52, 0.35), (-0.45, -0.68, 0.33), 0.045, 0, CREAM, 'armR', n=5)
    # walking legs
    legs = []
    for sx in (1, -1):
        for i, (hy, az) in enumerate(((0.02, 78), (0.16, 104), (0.28, 132))):
            a = math.radians(az)
            dx, dy = sx * math.sin(a), -math.cos(a)
            nm = 'leg%s%d' % ('L' if sx > 0 else 'R', i)
            hip = V((sx * 0.4, hy, 0.36))
            m.bone(nm, hip, 'body')
            knee = hip + V((dx * 0.3, dy * 0.3, 0.2)); foot = hip + V((dx * 0.52, dy * 0.52, -0.348))
            limb(m, [hip, knee], [0.075, 0.065], SH, nm, n=6)
            limb(m, [knee, knee.lerp(foot, 0.55), foot], [0.062, 0.045, 0.012], SH2, nm, n=6)
            m.ball(knee, 0.072, SH, nm, sub=1)
            legs.append((nm, sx, (0.0, 0.5, 0.0)[i] + (0 if sx > 0 else 0.5)))
    animate(m, 'quad', attack='lunge', death='fall', dur_move=0.5, bob=0.03)
    walk = scuttle(legs, amp=15, lift=12)
    eyes = lambda a, b=0: {'eyeL': P(rot=(a, b, 0)), 'eyeR': P(rot=(a, -b, 0))}
    m.layer('move', lambda t: merge(walk(t), eyes(8 * sn(t * 2)), {'armL': P(rot=(0, 0, 5 * sn(t)))}))
    m.layer('idle', lambda t: merge(eyes(0, 12 * bump(t, 0.2, 0.3, 0.45)), {'handL': P(rot=(-8 * sn(t), 0, 0)),
                                    'pincerL': P(rot=(-22 * bump(t, 0.55, 0.62, 0.69) - 22 * bump(t, 0.7, 0.77, 0.84), 0, 0)),
                                    'armR': P(rot=(0, 0, 10 * sn(t * 2)))}))
    m.layer('attack', lambda t: {'body': P(rot=(8 * bump(t, 0.0, 0.3, 0.45) - 12 * bump(t, 0.3, 0.5, 1.0), 0, 0)),          # feet stay planted
                                 'armL': P(rot=(-30 * bump(t, 0, 0.3, 0.45) + 8 * bump(t, 0.36, 0.5, 0.9), 0, -24 * bump(t, 0.36, 0.5, 0.9))),
                                 'handL': P(rot=(-28 * bump(t, 0, 0.3, 0.45) + 12 * bump(t, 0.36, 0.5, 0.9), 0, 0)),
                                 'pincerL': P(rot=(-42 * bump(t, 0, 0.3, 0.5) + 8 * bump(t, 0.45, 0.52, 0.9), 0, 0)),
                                 **eyes(-20 * bump(t, 0, 0.3, 0.6))})
    m.layer('hit', lambda t: merge(eyes(-25 * bump(t, 0, 0.3, 1), 20 * bump(t, 0, 0.3, 1)), {'pincerL': P(rot=(-30 * bump(t, 0, 0.3, 1), 0, 0)),
                                                                                              'body': P(rot=(10 * bump(t, 0.0, 0.25, 1.0), 0, 0))}))

    def death(t):
        a = seg(t, 0.15, 0.55); up = bump(t, 0.0, 0.14, 0.32); b = bump(t, 0.55, 0.64, 0.78)
        p = {'body': P(loc=(0, 0, 0.1 * up - 0.2 * a + 0.03 * b), rot=(-6 * up + 3 * a, 0, 10 * a)),
             'armL': P(rot=(4 * a - 20 * up, 6 * a, 0)), 'handL': P(rot=(8 * a, 0, 0)), 'pincerL': P(rot=(-35 * up + 12 * a, 0, 0)), 'armR': P(rot=(-8 * a, 0, 0)),
             'eyeL': P(rot=(20 * a, 70 * seg(t, 0.4, 0.8), 0)), 'eyeR': P(rot=(30 * a, -55 * seg(t, 0.45, 0.85), 0))}
        for nm, sd, ph in legs:
            p[nm] = P(rot=(0, -sd * (29 * a + 14 * up + 5 * sn(t * 6, ph) * bump(t, 0.5, 0.65, 0.95)), 0))
        return p
    m.clip('death', 1.1, death, False)


# ------------------------------------------------------------------ mon_eel
# Lantern eel reared up like a cobra out of its own coil: coral dorsal fin, needle underbite, and a
# glowing lure bobbing over its head.

@model('mon_eel', tris=4600, size=1.3)
def mon_eel(m):
    TEAL = C('#3d7f7a'); DEEP = C('#27505c'); BELLY = C('#e3d99a'); FIN = C('#e2625a'); LURE = '#7dffd8'; MOUTH = C('#5a1226')
    m.keep_col(BELLY, MOUTH)
    spine = [(-0.66, 0.5, 0.05), (-0.56, 0.06, 0.09), (-0.32, -0.3, 0.12), (0.12, -0.4, 0.14), (0.45, -0.14, 0.16), (0.44, 0.26, 0.18), (0.18, 0.42, 0.26),
             (0.02, 0.3, 0.58), (0.0, 0.26, 0.9), (0.0, 0.14, 1.14), (0.0, -0.1, 1.2)]
    rad = [0.035, 0.09, 0.125, 0.15, 0.165, 0.175, 0.185, 0.17, 0.15, 0.14, 0.14]
    NG = 6                                    # segments lying on the ground
    m.bone('body', (0.0, 0.0, 0.1))
    m.bone('up1', spine[6], 'body'); m.bone('up2', spine[7], 'up1'); m.bone('up3', spine[8], 'up2'); m.bone('neck', spine[9], 'up3')
    m.bone('head', spine[10], 'neck'); m.bone('jaw', (0, -0.16, 1.1), 'head')
    m.bone('lure1', (0, -0.28, 1.32), 'head'); m.bone('lure2', (0, -0.36, 1.74), 'lure1')
    segb = ['body'] * NG + ['up1', 'up2', 'up3', 'neck']
    m.tube(spine, rad, TEAL, bones=segb)
    # head: flat skull, long snout, longer lower jaw full of needles
    m.ell((0, -0.26, 1.21), (0.18, 0.24, 0.14), TEAL, 'head')
    m.cap((0, -0.38, 1.2), (0, -0.68, 1.15), 0.125, 0.085, TEAL, 'head')
    for sx in (1, -1):
        m.ell((sx * 0.12, -0.36, 1.29), (0.07, 0.09, 0.055), DEEP, 'head')        # brow lumps
    m.cap((0, -0.2, 1.08), (0, -0.5, 1.03), 0.12, 0.11, BELLY, 'jaw')
    m.cap((0, -0.5, 1.03), (0, -0.78, 1.05), 0.11, 0.08, BELLY, 'jaw')
    m.ell((0, -0.5, 1.1), (0.085, 0.24, 0.03), MOUTH, 'jaw', fuse=None, sub=1, mat='gloss')
    for sx in (1, -1):
        m.teeth((sx * 0.085, -0.5, 1.09), (sx * 0.03, -0.82, 1.1), 4, 0.1, 0.022, (sx * 0.15, -0.1, 1), bone='jaw', jitter=0.4)
        m.teeth((sx * 0.09, -0.45, 1.13), (sx * 0.04, -0.72, 1.1), 3, 0.06, 0.02, (0, 0, -1), bone='head', jitter=0.3)
        geye(m, (sx * 0.13, -0.43, 1.27), 0.05, (sx * 0.7, -1, 0.5), 'head', '#f2ff9a', lid=DEEP, ang=sx * -16)
        # pectoral fins
        m.fin([(sx * 0.1, 0.2, 1.16), (sx * 0.34, 0.24, 1.36), (sx * 0.58, 0.3, 1.3), (sx * 0.5, 0.34, 1.12), (sx * 0.62, 0.4, 0.96), (sx * 0.42, 0.4, 0.86), (sx * 0.4, 0.42, 0.7), (sx * 0.12, 0.3, 0.8)],
              0.02, FIN, 'neck')                                                    # frill fins flared like a hood
        for (a, b) in (((0.12, 0.2, 1.1), (0.58, 0.3, 1.3)), ((0.12, 0.24, 1.0), (0.62, 0.4, 0.96)), ((0.12, 0.28, 0.9), (0.4, 0.42, 0.7))):
            limb(m, [(sx * a[0], a[1], a[2]), (sx * b[0], b[1], b[2])], [0.022, 0.01], dark(FIN, 0.7), 'neck', n=4)
    # lure
    limb(m, [(0, -0.28, 1.32), (0, -0.26, 1.56), (0, -0.36, 1.74)], [0.032, 0.026, 0.022], DEEP, 'lure1', n=5)
    limb(m, [(0, -0.36, 1.74), (0, -0.54, 1.82), (0, -0.7, 1.76)], [0.022, 0.018, 0.014], DEEP, 'lure2', n=5)
    m.ball((0, -0.74, 1.7), 0.095, C(LURE), 'lure2', mat='glow', sub=2)
    m.ball((0, -0.77, 1.735), 0.055, light(C(LURE), 0.7), 'lure2', mat='glow', sub=1)
    # dorsal fin: one ragged sail per segment, on that segment's bone
    for i in range(1, len(spine) - 1):
        a, b = V(spine[i]), V(spine[i + 1])
        tan = (b - a).normalized()
        back = Vector((0, 0, 1)) if i < NG else (Vector((0, 1, 0)) - tan * tan.y).normalized()
        if i == NG:
            back = Vector((0.45, 0.6, 0.55)).normalized()
        h = 0.2 if i >= NG else 0.06 + 0.025 * i
        p0 = a + back * rad[i] * 0.8; p1 = b + back * rad[i + 1] * 0.8
        m.fin([p0, a + back * (rad[i] + h * 0.7), a.lerp(b, 0.45) + back * (rad[i] + h * 1.15), a.lerp(b, 0.7) + back * (rad[i] + h * 0.6), b + back * (rad[i + 1] + h * 0.75), p1],
              0.02, FIN, segb[i])
    # belly: pale front on the raised body, pale underside of the coil
    m.paint((0, 0.1, 0.78), (0.15, 0.17, 0.46), BELLY, 0.9)
    m.paint((0.0, 0.0, 0.02), (0.9, 0.8, 0.08), BELLY, 0.8)
    m.paint((0, 0.44, 0.8), (0.14, 0.14, 0.4), DEEP, 0.6)
    for i, (x, y, z) in enumerate(((0.17, 0.3, 0.66), (-0.16, 0.3, 0.78), (0.15, 0.24, 0.96), (0.5, 0.0, 0.3), (0.3, -0.42, 0.27), (-0.14, -0.5, 0.25), (-0.56, -0.16, 0.2), (0.4, 0.4, 0.36))):
        m.paint((x, y, z), 0.075, DEEP, 0.75)                                       # dark spots
    repose(m, ('head', 'jaw', 'lure1', 'lure2'), spine[10], (20, 0, 0))             # looking down its nose at you
    repose(m, ('lure1', 'lure2'), m.bones['lure1'][0], (-34, 0, 0))                 # ... with the lantern still held high
    rescale(m, 0.9)
    UP = ['up1', 'up2', 'up3', 'neck']

    def sway(t, amp, f=1.0, fwd=0.0):
        p = {}
        for i, b in enumerate(UP):
            p[b] = P(rot=(fwd * (1.0, 0.8, -0.4, -0.6)[i], amp * (1.0, 0.7, -0.9, -0.8)[i] * sn(t * f, -0.14 * i), 0))
        return p
    lure = lambda t, a, f=1.0: {'lure1': P(rot=(a * sn(t * f, 0.2), 0.6 * a * sn(t * f * 2), 0)), 'lure2': P(rot=(1.4 * a * sn(t * f, 0.05), 0, 0))}
    animate(m, 'serpent', head='head', attack='bite', death='fall')
    jaw_layers(m, 'jaw', open_=30, pant=6, close=-4)
    m.clip('idle', 2.6, lambda t: merge(sway(t, 7), lure(t, 10), {'body': P(s=(1 + 0.015 * sn(t), 1 + 0.015 * sn(t), 1 + 0.03 * sn(t, 0.5))),
                                                                  'head': P(rot=(3 * sn(t, 0.3), 0, 5 * sn(t * 0.5)))}), True)
    m.clip('move', 1.0, lambda t: merge(sway(t, 12, 1, 9), lure(t, 16, 1), {'body': P(rot=(0, 0, 7 * sn(t)), loc=(0, 0, 0)), 'head': P(rot=(0, 0, -7 * sn(t)))}), True)

    def attack(t):
        w = bump(t, 0.0, 0.3, 0.45); k = bump(t, 0.32, 0.5, 1.0)
        return merge({'up1': P(rot=(-12 * w + 19 * k, 0, 0)), 'up2': P(rot=(-14 * w + 20 * k, 0, 0)), 'up3': P(rot=(-10 * w + 12 * k, 0, 0)),
                      'neck': P(rot=(-8 * w + 4 * k, 0, 0)), 'head': P(rot=(-14 * w - 30 * k, 0, 0))}, lure(t, 30 * k, 2))
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = bump(t, 0.0, 0.25, 1.0)
        return merge({'up1': P(rot=(-12 * k, 8 * k, 0)), 'up2': P(rot=(-12 * k, -10 * k, 0)), 'up3': P(rot=(-8 * k, 0, 0)), 'head': P(rot=(-16 * k, 0, 10 * k))}, lure(t, 30 * k, 2))
    m.clip('hit', 0.36, hit, False)

    def death(t):
        a = seg(t, 0.15, 0.62); up = bump(t, 0.0, 0.15, 0.35); b = bump(t, 0.62, 0.7, 0.84)
        return {'up1': P(rot=(-10 * up + 20 * a - 4 * b, 26 * a, 0)), 'up2': P(rot=(-12 * up + 18 * a - 4 * b, 20 * a, 0)), 'up3': P(rot=(-8 * up + 20 * a, 10 * a, 0)),
                'neck': P(rot=(8 * a, 0, 0)), 'head': P(rot=(-20 * up - 30 * a, 0, 20 * a)), 'jaw': P(rot=(22 * bump(t, 0, 0.25, 0.6), 0, 0)),
                'lure1': P(rot=(40 * a, 20 * a, 0)), 'lure2': P(rot=(50 * a, 0, 0), s=1 - 0.5 * seg(t, 0.6, 1.0)), 'body': P(s=(1, 1, 1 - 0.06 * a))}
    m.layers.pop('death', None)
    m.clip('death', 1.2, death, False)


# ------------------------------------------------------------------ mon_drake
# Wingless fire lizard: horned skull, charred back plates with embers glowing between them, tan belly
# scutes, a tail like a felled tree. Rust red (tints to rime blue).

@model('mon_drake', tris=5900, size=1.5)
def mon_drake(m):
    RUST = C('#ab4a2b'); DEEP = C('#742c22'); TAN = C('#dcae6c'); CHAR = C('#3b2b2c'); EMBER = C('#ff8a1e'); HORN = C('#d8c8a2')
    m.keep_col(HORN, CHAR)
    m.bone('body', (0, 0.05, 0.68))
    m.bone('neck', (0, -0.55, 0.8), 'body'); m.bone('head', (0, -0.92, 1.0), 'neck'); m.bone('jaw', (0, -0.98, 0.92), 'head')
    m.bone('legFL', (0.34, -0.38, 0.6), 'body'); m.bone('legFR', (-0.34, -0.38, 0.6), 'body')
    m.bone('legBL', (0.34, 0.42, 0.58), 'body'); m.bone('legBR', (-0.34, 0.42, 0.58), 'body')
    m.bone('tail1', (0, 0.62, 0.66), 'body'); m.bone('tail2', (0, 1.0, 0.5), 'tail1'); m.bone('tail3', (0, 1.36, 0.34), 'tail2')
    # trunk
    m.ell((0, -0.34, 0.72), (0.36, 0.42, 0.36), RUST, 'body')
    m.ell((0, 0.1, 0.66), (0.39, 0.5, 0.34), RUST, 'body')
    m.ell((0, 0.46, 0.66), (0.33, 0.34, 0.3), RUST, 'body')
    m.cap((0, -0.58, 0.84), (0, -0.92, 1.0), 0.27, 0.22, RUST, 'neck')
    # head
    m.ell((0, -1.08, 1.04), (0.27, 0.3, 0.22), RUST, 'head')
    m.cap((0, -1.24, 1.0), (0, -1.56, 0.93), 0.2, 0.15, RUST, 'head')
    for sx in (1, -1):
        m.ell((sx * 0.17, -1.14, 1.2), (0.1, 0.15, 0.07), DEEP, 'head')            # brow ridge
        m.ell((sx * 0.07, -1.62, 1.0), (0.05, 0.06, 0.04), DEEP, 'head')           # nostril
        m.ell((sx * 0.24, -1.04, 0.94), (0.09, 0.14, 0.1), RUST, 'head')           # cheek
    m.cap((0, -1.0, 0.86), (0, -1.3, 0.72), 0.17, 0.14, TAN, 'jaw')
    m.cap((0, -1.3, 0.72), (0, -1.54, 0.66), 0.14, 0.1, TAN, 'jaw')
    m.ell((0, -1.3, 0.85), (0.13, 0.28, 0.05), EMBER, 'jaw', rot=(-16, 0, 0), fuse=None, sub=1, mat='glow')      # furnace mouth
    for sx in (1, -1):
        m.teeth((sx * 0.14, -1.24, 0.92), (sx * 0.1, -1.6, 0.88), 4, 0.09, 0.035, (0, 0, -1), bone='head', jitter=0.3)
        m.teeth((sx * 0.12, -1.2, 0.82), (sx * 0.08, -1.54, 0.74), 3, 0.09, 0.034, (0, 0, 1), bone='jaw', jitter=0.3)
        geye(m, (sx * 0.2, -1.25, 1.13), 0.05, (sx * 0.7, -1, 0.3), 'head', '#ffd23a', lid=CHAR, ang=sx * -18)
        # horns: big swept pair, cheek spikes
        m.tube([(sx * 0.17, -0.98, 1.18), (sx * 0.27, -0.82, 1.38), (sx * 0.3, -0.6, 1.52), (sx * 0.27, -0.42, 1.55)], [0.085, 0.07, 0.045, 0.008], HORN, 'head',
               fuse=None, n=6, sub=3)
        m.cone((sx * 0.27, -0.98, 0.98), (sx * 0.46, -0.84, 1.02), 0.055, 0, HORN, 'head', n=5)
        m.cone((sx * 0.25, -1.06, 0.9), (sx * 0.38, -0.96, 0.84), 0.045, 0, HORN, 'head', n=5)
    m.cone((0, -1.5, 1.07), (0, -1.46, 1.2), 0.05, 0, HORN, 'head', n=5)            # nose horn
    # legs: bowed out, heavy feet
    for nm, sx in (('legFL', 1), ('legFR', -1)):
        m.cap((sx * 0.32, -0.4, 0.62), (sx * 0.52, -0.36, 0.38), 0.17, 0.13, RUST, nm)
        m.cap((sx * 0.52, -0.36, 0.38), (sx * 0.5, -0.44, 0.1), 0.12, 0.1, RUST, nm)
        m.ell((sx * 0.5, -0.52, 0.07), (0.13, 0.17, 0.07), DEEP, nm)
        for k in (-1, 0, 1):
            m.cone((sx * 0.5 + k * 0.075, -0.64, 0.06), (sx * 0.5 + k * 0.095, -0.78, 0.01), 0.035, 0, HORN, nm, n=5)
    for nm, sx in (('legBL', 1), ('legBR', -1)):
        m.ell((sx * 0.34, 0.42, 0.56), (0.2, 0.27, 0.27), RUST, nm)
        m.cap((sx * 0.46, 0.34, 0.44), (sx * 0.52, 0.52, 0.24), 0.14, 0.1, RUST, nm)
        m.cap((sx * 0.52, 0.52, 0.24), (sx * 0.5, 0.46, 0.09), 0.1, 0.095, RUST, nm)
        m.ell((sx * 0.5, 0.38, 0.07), (0.13, 0.18, 0.07), DEEP, nm)
        for k in (-1, 0, 1):
            m.cone((sx * 0.5 + k * 0.075, 0.25, 0.06), (sx * 0.5 + k * 0.095, 0.11, 0.01), 0.035, 0, HORN, nm, n=5)
    # tail
    tail = [(0, 0.62, 0.66), (0, 1.0, 0.5), (0.04, 1.36, 0.34), (0.16, 1.66, 0.22), (0.32, 1.88, 0.16)]
    m.tube(tail, [0.28, 0.23, 0.18, 0.12, 0.05], RUST, bones=['tail1', 'tail2', 'tail3', 'tail3'])
    # charred back plates from skull to tail, an ember between each pair
    def back(y):
        if y < -0.55:
            return 0.86 + (-0.55 - y) * 0.47 + 0.24
        if y < 0.62:
            return 1.07 - 0.12 * ((y + 0.1) / 0.7) ** 2
        t = (y - 0.62) / 1.2
        return 0.92 - 0.6 * t
    ys = [-0.86, -0.68, -0.5, -0.3, -0.1, 0.1, 0.3, 0.5, 0.7, 0.9, 1.08, 1.26, 1.44, 1.6]
    for i, y in enumerate(ys):
        b = 'neck' if y < -0.55 else 'body' if y < 0.62 else 'tail1' if y < 1.0 else 'tail2' if y < 1.36 else 'tail3'
        x = 0.0 if y < 1.36 else 0.04 + (y - 1.36) * 0.4
        h = (0.2, 0.24, 0.28, 0.32, 0.34, 0.32, 0.28, 0.25, 0.22, 0.19, 0.16, 0.14, 0.11, 0.09)[i]
        z = back(y)
        flat_cone(m, (x, y, z - 0.08), (x, y + h * 0.5, z + h), h * 0.42, CHAR, b, flat=0.32, spin=90)
        if i < 11:
            m.ell((x, y + 0.09, back(y + 0.09) - 0.015), (0.045, 0.05, 0.035), EMBER, b, fuse=None, mat='glow', sub=1)
    # ember cracks on the shoulders and haunches
    for sx in (1, -1):
        for (c, r, pts) in (((0, -0.34, 0.72), (0.36, 0.42, 0.36), ((0.75, -0.2, 0.62), (0.86, 0.15, 0.48), (0.6, 0.35, 0.72))),
                            ((0, 0.46, 0.66), (0.33, 0.34, 0.3), ((0.7, 0.3, 0.64), (0.55, -0.3, 0.78)))):
            for (dx, dy, dz) in pts:
                d = V((sx * dx, dy, dz)).normalized()
                p = V(c) + Vector((d.x * r[0], d.y * r[1], d.z * r[2])) * 0.985
                m.ell(p, (0.03, 0.065, 0.03), EMBER, 'body', rot=(0, 0, sx * 25), fuse=None, mat='glow', sub=1)
    # paint: tan belly scutes and throat, dark back
    m.paint((0, 0.05, 0.34), (0.3, 0.75, 0.16), TAN, 0.9)
    m.paint((0, -0.74, 0.66), (0.2, 0.3, 0.16), TAN, 0.9)
    m.paint((0, 1.2, 0.2), (0.14, 0.7, 0.12), TAN, 0.8)
    m.paint((0, 0.0, 1.06), (0.22, 0.75, 0.16), DEEP, 0.7)
    m.paint((0, -1.2, 1.24), (0.2, 0.4, 0.1), DEEP, 0.6)
    m.paint((0.05, 1.3, 0.5), (0.14, 0.6, 0.14), DEEP, 0.6)
    for x, y in ((0.5, -0.5), (-0.5, -0.5), (0.5, 0.42), (-0.5, 0.42)):
        m.paint((x, y, 0.1), (0.16, 0.2, 0.16), DEEP, 0.7)
    rescale(m, 0.92)
    animate(m, 'quad', head='head', tail=['tail1', 'tail2', 'tail3'], legs=QUAD, attack='bite', death='fall', stride=24, dur_move=0.8, fall_drop=0.17, bob=0.05)
    jaw_layers(m, 'jaw', open_=32, pant=4, close=-12)
    m.layer('idle', lambda t: {'neck': P(rot=(3 * sn(t), 0, 5 * sn(t * 0.5, 0.2)))})
    m.layer('move', lambda t: {'neck': P(rot=(6, 0, 4 * sn(t))), 'body': P(rot=(0, 0, 3 * sn(t)))})
    m.layer('attack', lambda t: {'neck': P(rot=(-16 * bump(t, 0, 0.3, 0.45) + 8 * bump(t, 0.34, 0.5, 0.9), 0, 0)),
                                 'tail1': P(rot=(8 * bump(t, 0.0, 0.3, 0.45) - 12 * bump(t, 0.3, 0.5, 1.0), 0, 0)),       # tail stays off the floor
                                 'body': P(rot=(-6 * bump(t, 0.3, 0.5, 1.0), 0, 0), loc=(0, 0, 0.04 * bump(t, 0.3, 0.5, 1.0))),
                                 'legFR': P(rot=(-12 * bump(t, 0.3, 0.5, 1.0), 0, 0))})
    m.layer('hit', lambda t: {'neck': P(rot=(-10 * bump(t, 0, 0.3, 1), 0, 8 * bump(t, 0, 0.3, 1))), 'tail1': P(rot=(14 * bump(t, 0.0, 0.25, 1.0), 0, 0))})
    m.layer('death', lambda t: {'neck': P(rot=(-12 * bump(t, 0, 0.15, 0.4) + 6 * seg(t, 0.3, 0.6), 0, -30 * seg(t, 0.3, 0.6))),      # horns clear of the floor
                                'legFL': P(rot=(0, 58 * seg(t, 0.2, 0.6), 0)), 'legBL': P(rot=(0, 62 * seg(t, 0.2, 0.6), 0))})      # the legs it lands on fold under


# ------------------------------------------------------------------ mon_lost_umbrella
# A flock of lost-property umbrellas that learned to fly like bats: torn canopies flapping in two halves,
# bent ribs, hooked handles dangling, one eye glowing in the shade under each.

def _umbrella(m, i, hub, R, col, tilt, yaw, torn, bent, hcol, lift=26, eye='#ffe23a'):
    """One umbrella. The canopy is two halves hinged on the front-back line through the hub and held up in
    a V like a bat's wings (lift). torn: gore -> 'gone' | 'half' | 'eye' (a hole by the hub with the eye in it). Gore k runs from rib k to
    rib k+1 (ribs every 45 degrees from +X round to the back): 0-1 back left, 2-3 back right, 4-5 front right,
    6-7 front left."""
    ub = m.bone('u%d' % i, hub, 'body')
    bl = m.bone('u%dL' % i, hub, ub); br = m.bone('u%dR' % i, hub, ub)
    Mx = Matrix.Translation(V(hub)) @ (Matrix.Rotation(math.radians(yaw), 4, 'Z') @ Matrix.Rotation(math.radians(-tilt), 4, 'X'))
    ang = [math.radians(45 * k) for k in range(8)]

    def W(p, sd=0):
        p = V(p)
        if sd:
            a = math.radians(-sd * lift)
            p = V((p.x * math.cos(a) + p.z * math.sin(a), p.y, -p.x * math.sin(a) + p.z * math.cos(a)))
        return Mx @ p
    ring = lambda f, z: [V((f * R * math.cos(a), f * R * math.sin(a), z * R)) for a in ang]
    r1 = ring(0.32, -0.035); r2 = ring(0.66, -0.16); rim = ring(1.0, -0.4)
    apex = V((0, 0, 0.02))
    under = dark(col, 0.6)
    for k in range(8):
        k1 = (k + 1) % 8
        sd = 1 if k in (0, 1, 6, 7) else -1
        b = bl if sd > 0 else br
        c = col if k % 2 == 0 else light(col, 0.1)
        mode = torn.get(k)
        if mode == 'eye':       # a hole torn by the hub, and the eye that looks out of it
            ca = math.radians(45 * k + 22.5)
            rad = V((math.cos(ca), math.sin(ca), 0))
            ec = rad * 0.43 * R + V((0, 0, -0.1 * R)); er = 0.2 * R
            e = W(ec, sd); d = (W(ec + rad * 0.45 + V((0, 0, 0.8)), sd) - e).normalized()
            m.ball(e, er, C(eye), b, mat='glow', sub=2)
            m.ball(e + d * er * 0.64, er * 0.52, BLACK, b, mat='gloss', sub=1)
            m.ball(e + d * er * 0.98 + V((0.3, -0.3, 0.3)) * er, er * 0.2, (1, 1, 1), b, mat='glow', sub=1)
            m.ell(W(rad * 0.42 * R + V((0, 0, -0.2 * R)), sd), (0.25 * R, 0.25 * R, 0.07 * R), BLACK, b, fuse=None, sub=1)
            m.fin([W(apex, sd), W(r1[k], sd), W(r1[k].lerp(r1[k1], 0.3) * 0.8, sd)], 0.014, c, b)                    # tatters round the hole
            m.fin([W(r1[k1], sd), W(r2[k1], sd), W(r2[k1].lerp(r2[k], 0.3), sd), W(r1[k1].lerp(r2[k], 0.25), sd)], 0.014, c, b)
            m.fin([W(r2[k], sd), W(r2[k].lerp(r2[k1], 0.35), sd), W(r1[k].lerp(r2[k], 0.6).lerp(r2[k1], 0.2), sd)], 0.014, c, b)
            sag = rim[k].lerp(rim[k1], 0.5) * 0.92 + V((0, 0, 0.04 * R))
            m.fin([W(r2[k], sd), W(rim[k], sd), W(sag, sd), W(rim[k1], sd), W(r2[k1], sd)], 0.016, c, b)
            continue
        m.fin([W(apex, sd), W(r1[k], sd), W(r1[k1], sd)], 0.016, c, b)
        if mode == 'gone':      # only rags left on the two ribs
            m.fin([W(r1[k], sd), W(r2[k], sd), W(r1[k].lerp(r1[k1], 0.45) + V((0, 0, -0.04 * R)), sd)], 0.014, c, b)
            m.fin([W(r1[k1], sd), W(r1[k1].lerp(r1[k], 0.35) + V((0, 0, -0.05 * R)), sd), W(r2[k1].lerp(rim[k1], 0.4), sd), W(r2[k1], sd)], 0.014, c, b)
            m.fin([W(r2[k1].lerp(rim[k1], 0.5), sd), W(rim[k1], sd), W(rim[k1] * 0.9 + V((0, 0, -0.34 * R)), sd), W(r2[k1].lerp(rim[k1], 0.5) * 0.92 + V((0, 0, -0.2 * R)), sd)],
                  0.012, under, b)
            continue
        m.fin([W(r1[k], sd), W(r2[k], sd), W(r2[k1], sd), W(r1[k1], sd)], 0.016, c, b)
        if mode == 'half':      # ripped along one rib, the flap hangs
            m.fin([W(r2[k], sd), W(rim[k], sd), W(rim[k].lerp(rim[k1], 0.4) * 0.82, sd), W(r2[k1], sd)], 0.014, c, b)
            m.fin([W(rim[k], sd), W(rim[k] * 0.97 + V((0, 0, -0.3 * R)), sd), W(rim[k].lerp(rim[k1], 0.3) * 0.9 + V((0, 0, -0.12 * R)), sd)], 0.012, under, b)
            continue
        sag = rim[k].lerp(rim[k1], 0.5) * 0.92 + V((0, 0, 0.04 * R))
        m.fin([W(r2[k], sd), W(rim[k], sd), W(sag, sd), W(rim[k1], sd), W(r2[k1], sd)], 0.016, c, b)
    run = V((0, 0, -0.5 * R))                                                       # the runner on the shaft
    for k in range(8):
        sd = 0 if k in (2, 6) else 1 if k in (0, 1, 7) else -1
        b = ub if sd == 0 else bl if sd > 0 else br
        if k in bent:
            pts = [apex, r1[k], r2[k], rim[k] * 0.84 + V((0, 0, 0.1 * R)), rim[k] * 0.92 + V((0, 0, 0.5 * R))]
        else:
            pts = [apex, r1[k], r2[k], rim[k] * 1.08 + V((0, 0, -0.03 * R))]
        limb(m, [W(q, sd) for q in pts], [0.022] * (len(pts) - 1) + [0.012], STEEL, b, n=4, mat='metal')
        if k not in bent:
            m.ball(W(rim[k] * 1.08 + V((0, 0, -0.03 * R)), sd), 0.026, light(col, 0.3), b, sub=1)      # rib tip bead
        if k % 2 == 0:
            limb(m, [W(run), W(r2[k] * 0.98, sd)], [0.013, 0.01], IRON, ub, n=3, mat='metal')        # stretcher
    m.cone(W((0, 0, 0.0)), W((0, 0, 0.17)), 0.028, 0.008, STEEL, ub, n=5, mat='metal')          # ferrule
    m.cyl(W((0, 0, 0.03)), W((0, 0, -0.05)), 0.055, IRON, ub, n=6)                               # hub
    m.cyl(W(run + V((0, 0, 0.03))), W(run + V((0, 0, -0.03))), 0.042, IRON, ub, n=6)
    Ls = 0.7 * R + 0.1
    m.cyl(W((0, 0, 0.0)), W((0, 0, -Ls)), 0.02, STEEL, ub, n=5, mat='metal')
    # broken lower shaft + hook handle, hanging straight down from the break
    J = W((0, 0, -Ls))
    hb = m.bone('u%dh' % i, J, ub)
    limb(m, [J, J + V((0, 0, -0.16))], [0.02, 0.02], STEEL, hb, n=5, mat='metal')
    m.cyl(J + V((0, 0, -0.12)), J + V((0, 0, -0.3)), 0.038, hcol, hb, n=6, bevel=0.008)
    hr = 0.075
    m.torus(J + V((hr, 0, -0.3)), hr, 0.036, hcol, hb, rot=(-90, 0, 0), arc=0.5, n=10, m=5)
    m.ball(J + V((2 * hr, 0, -0.3)), 0.04, hcol, hb, sub=1)
    return ub, bl, br, hb


@model('mon_lost_umbrella', tris=5600, size=2.0)
def mon_lost_umbrella(m):
    m.bone('body', (0, 0, 1.4))
    specs = [  # hub, radius, canopy colour, tilt back, yaw, torn gores, bent ribs, handle colour, flap phase
        ((0.2, -0.5, 1.74), 0.6, C('#3a3a46'), 16, 10, {6: 'eye', 4: 'gone', 0: 'half'}, {4}, C('#8a5a30'), 0.0),
        ((-0.84, 0.1, 1.52), 0.52, C('#30488e'), 12, -28, {6: 'eye', 3: 'half', 1: 'gone'}, {2}, C('#d8c8a0'), 0.3),
        ((0.86, 0.36, 1.34), 0.5, C('#b4524c'), 14, 30, {5: 'eye', 1: 'gone', 7: 'half'}, {1}, C('#2c2c34'), 0.6),
        ((-0.02, 0.88, 1.84), 0.4, C('#3f8a82'), 18, -8, {6: 'eye', 3: 'half'}, {4}, C('#c8281e'), 0.8),
    ]
    U = []
    for i, (hub, R, col, tilt, yaw, torn, bent, hcol, ph) in enumerate(specs):
        ub, bl, br, hb = _umbrella(m, i, hub, R, col, tilt, yaw, torn, bent, hcol)
        U.append((ub, bl, br, hb, ph, hub, R))
    animate(m, 'hover', attack='lunge', death='drop', hover=0.1, fall_drop=0.0)

    def flock(t, f=1, flap=22, base=8, bob=0.07, sway=6):
        p = {}
        for ub, bl, br, hb, ph, hub, R in U:
            a = flap * sn(t * f * 2, ph)
            p[ub] = P(loc=(0, 0, bob * sn(t * f, ph)), rot=(sway * 0.5 * sn(t * f, ph + 0.2), 0, sway * sn(t * f, ph)))
            p[bl] = P(rot=(0, a, 0)); p[br] = P(rot=(0, -a, 0))
            p[hb] = P(rot=(10 * sn(t * f, ph + 0.4), 8 * sn(t * f * 2, ph), 0))
        return p
    m.layer('idle', lambda t: flock(t))
    m.layer('move', lambda t: flock(t, 1, 30, 10, 0.1, 9))

    def attack(t):
        w = bump(t, 0.0, 0.3, 0.45); k = bump(t, 0.34, 0.5, 0.95)
        p = {}
        for n, (ub, bl, br, hb, ph, hub, R) in enumerate(U):
            a = 62 * w - 24 * k
            p[ub] = P(loc=(0, 0.12 * w - (0.3 + 0.08 * n) * k, 0.1 * w - 0.12 * k), rot=(-14 * w + 26 * k, 0, 0))
            p[bl] = P(rot=(0, a, 0)); p[br] = P(rot=(0, -a, 0)); p[hb] = P(rot=(-30 * k, 0, 0))
        return p
    m.layer('attack', attack)
    m.layer('hit', lambda t: {b: P(rot=(0, sd * -32 * bump(t, 0, 0.25, 1), 0)) for ub, bl, br, hb, ph, hub, R in U for b, sd in ((bl, 1), (br, -1))})

    def death(t):
        p = {'body': P()}
        for n, (ub, bl, br, hb, ph, hub, R) in enumerate(U):
            d0 = 0.05 + 0.12 * n
            a = seg(t, d0, d0 + 0.45); fl = bump(t, 0.0, d0 + 0.05, d0 + 0.3)
            fold = 78 * a + 20 * fl * sn(t * 7, ph)
            sd = 1 if n % 2 == 0 else -1
            p[ub] = P(loc=(sd * 0.12 * a, -0.1 * a, -(hub[2] - 0.36 * R - 0.16) * a * a + 0.05 * bump(t, d0 + 0.45, d0 + 0.52, d0 + 0.62)),
                      rot=(0, sd * 86 * a, sd * 40 * a))
            p[bl] = P(rot=(0, fold, 0)); p[br] = P(rot=(0, -fold, 0)); p[hb] = P(rot=(20 * a, 0, 0))
        return p
    m.clip('death', 1.3, death, False)
