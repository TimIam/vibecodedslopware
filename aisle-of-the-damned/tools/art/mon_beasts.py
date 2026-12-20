"""Beasts, bugs and birds: wolf, boar, crow, bat, spider, wasp, crab, eel, drake, lost umbrellas (see monsters.py).

Everything is read by a far, 44 degree orthographic camera, so each model is built from a few big shapes
with one loud feature (the wolf's head and ruff, the crab's claw, the eel's lantern ...).
"""
import math
from monlib import *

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
# Lean hunting canine: oversized head and jaw, pale neck ruff, deep chest, tucked waist, bushy tail.
# Neutral warm grey so the game can tint it tan, grey, icy white or dark.

@model('mon_wolf', tris=4600, size=1.2)
def mon_wolf(m):
    FUR = C('#8d837a'); PALE = C('#d6ccb9'); RUFF = C('#b3a898'); DARK = C('#4a433f'); MOUTH = C('#8a1a24'); NOSE = C('#1d1b20')
    m.keep_col(MOUTH, NOSE)
    m.bone('body', (0, 0.05, 0.7))
    m.bone('head', (0, -0.36, 0.86), 'body')
    m.bone('jaw', (0, -0.55, 0.88), 'head')
    m.bone('earL', (0.14, -0.5, 1.1), 'head'); m.bone('earR', (-0.14, -0.5, 1.1), 'head')
    m.bone('legFL', (0.17, -0.24, 0.62), 'body'); m.bone('legFR', (-0.17, -0.24, 0.62), 'body')
    m.bone('legBL', (0.17, 0.4, 0.6), 'body'); m.bone('legBR', (-0.17, 0.4, 0.6), 'body')
    m.bone('tail1', (0, 0.56, 0.78), 'body'); m.bone('tail2', (0, 0.86, 0.69), 'tail1')
    # trunk: deep chest, shoulder hump, tucked waist, haunches
    m.ell((0, -0.2, 0.68), (0.25, 0.32, 0.28), FUR, 'body')
    m.ell((0, -0.2, 0.84), (0.2, 0.24, 0.16), FUR, 'body')
    m.ell((0, 0.14, 0.7), (0.17, 0.3, 0.17), FUR, 'body')
    m.ell((0, 0.4, 0.69), (0.21, 0.24, 0.22), FUR, 'body')
    # neck + ruff
    m.cap((0, -0.3, 0.8), (0, -0.52, 0.95), 0.2, 0.18, FUR, 'head')
    m.ell((0, -0.36, 0.76), (0.3, 0.17, 0.28), RUFF, 'head')
    for a in (-140, -100, -60, 60, 100, 140):     # ruff tufts swept out and back (0 = straight up)
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        m.cap((sa * 0.2, -0.34, 0.78 + ca * 0.2), (sa * 0.35, -0.14, 0.77 + ca * 0.31), 0.1, 0.035, RUFF, 'head')
    for i, (y, z) in enumerate(((-0.42, 1.03), (-0.3, 1.0), (-0.17, 0.99))):     # dark mane tufts on top
        m.cap((0, y, z - 0.06), (0, y + 0.14, z + 0.09), 0.09, 0.03, DARK, 'head' if i == 0 else 'body')
    # head: big skull, long heavy muzzle
    m.ell((0, -0.6, 0.98), (0.215, 0.21, 0.185), FUR, 'head')
    m.ell((0, -0.7, 1.07), (0.16, 0.1, 0.06), FUR, 'head')                        # brow
    for sx in (1, -1):
        m.ell((sx * 0.16, -0.58, 0.9), (0.1, 0.12, 0.11), RUFF, 'head')           # cheek fluff
        m.cap((sx * 0.18, -0.53, 0.88), (sx * 0.29, -0.43, 0.8), 0.075, 0.03, RUFF, 'head')
    m.cap((0, -0.72, 0.96), (0, -0.98, 0.93), 0.13, 0.095, FUR, 'head')           # muzzle
    m.ball((0, -1.065, 0.955), 0.05, NOSE, 'head', mat='gloss', sub=1)
    m.cap((0, -0.58, 0.83), (0, -0.93, 0.71), 0.09, 0.06, FUR, 'jaw')             # lower jaw, hanging open
    m.ell((0, -0.76, 0.805), (0.07, 0.17, 0.03), MOUTH, 'jaw', rot=(-19, 0, 0), fuse=None, sub=1, mat='gloss')
    m.paint((0, -0.86, 1.04), (0.1, 0.22, 0.07), DARK, 0.6)                        # dark bridge of the nose
    m.paint((0, -0.8, 0.68), (0.12, 0.25, 0.08), PALE, 0.8)                        # pale chin
    for sx in (1, -1):
        m.cone((sx * 0.06, -0.99, 0.87), (sx * 0.065, -1.0, 0.75), 0.03, 0, TOOTH, 'head', n=5, mat='gloss')     # fangs
        m.teeth((sx * 0.095, -0.94, 0.86), (sx * 0.11, -0.76, 0.865), 3, 0.05, 0.024, (0, 0, -1), bone='head')
        m.cone((sx * 0.045, -0.92, 0.74), (sx * 0.05, -0.94, 0.85), 0.025, 0, TOOTH, 'jaw', n=5, mat='gloss')
        m.teeth((sx * 0.065, -0.87, 0.765), (sx * 0.08, -0.73, 0.805), 2, 0.04, 0.02, (0, 0, 1), bone='jaw')
        geye(m, (sx * 0.115, -0.765, 1.035), 0.05, (sx * 0.45, -1, 0.3), 'head', '#ffb81f', lid=DARK, ang=sx * -20)
        eb = 'earL' if sx > 0 else 'earR'
        flat_cone(m, (sx * 0.135, -0.53, 1.08), (sx * 0.215, -0.49, 1.37), 0.1, FUR, eb, flat=0.5)
        flat_cone(m, (sx * 0.14, -0.56, 1.1), (sx * 0.21, -0.525, 1.31), 0.06, DARK, eb, flat=0.4)
    # legs
    CLAW = C('#cfc4a8')
    for nm, sx in (('legFL', 1), ('legFR', -1)):
        x = sx * 0.17
        m.cap((x, -0.24, 0.6), (x * 1.06, -0.22, 0.34), 0.095, 0.065, FUR, nm)
        m.cap((x * 1.06, -0.22, 0.34), (x * 1.06, -0.27, 0.08), 0.06, 0.055, FUR, nm)
        m.ell((x * 1.06, -0.32, 0.05), (0.075, 0.105, 0.05), DARK, nm)
        for k in (-1, 0, 1):
            m.cone((x * 1.06 + k * 0.04, -0.4, 0.045), (x * 1.06 + k * 0.047, -0.455, 0.008), 0.016, 0, CLAW, nm, n=4)
    for nm, sx in (('legBL', 1), ('legBR', -1)):
        x = sx * 0.17
        m.ell((x, 0.4, 0.56), (0.105, 0.17, 0.2), FUR, nm)
        m.cap((x * 1.06, 0.36, 0.44), (x * 1.06, 0.52, 0.29), 0.075, 0.055, FUR, nm)
        m.cap((x * 1.06, 0.52, 0.29), (x * 1.06, 0.47, 0.08), 0.052, 0.05, FUR, nm)
        m.ell((x * 1.06, 0.42, 0.05), (0.075, 0.105, 0.05), DARK, nm)
        for k in (-1, 0, 1):
            m.cone((x * 1.06 + k * 0.04, 0.34, 0.045), (x * 1.06 + k * 0.047, 0.285, 0.008), 0.016, 0, CLAW, nm, n=4)
    # bushy tail
    m.tube([(0, 0.56, 0.78), (0, 0.72, 0.75), (0, 0.9, 0.67), (0, 1.06, 0.57), (0, 1.16, 0.5)], [0.075, 0.115, 0.135, 0.1, 0.03], FUR,
           bones=['tail1', 'tail1', 'tail2', 'tail2'])
    m.paint((0, 1.12, 0.52), (0.16, 0.17, 0.15), PALE, 0.9)
    m.paint((0, 0.0, 0.4), (0.2, 0.55, 0.13), PALE, 0.85)                          # belly
    m.paint((0, -0.42, 0.55), (0.2, 0.14, 0.2), PALE, 0.8)                         # chest bib
    m.paint((0, 0.22, 0.93), (0.15, 0.44, 0.12), DARK, 0.7)                        # saddle
    m.paint((0, 0.82, 0.82), (0.1, 0.22, 0.1), DARK, 0.6)                          # top of the tail
    for x, y in ((0.18, -0.27), (-0.18, -0.27), (0.18, 0.47), (-0.18, 0.47)):
        m.paint((x, y, 0.1), (0.1, 0.14, 0.16), DARK, 0.7)                         # socks
    rescale(m, 0.86)
    animate(m, 'quad', head='head', tail=['tail1', 'tail2'], legs=QUAD, attack='bite', death='fall', stride=32, dur_move=0.5, fall_drop=0.33)
    jaw_layers(m, 'jaw', open_=34, close=-9)
    ears = lambda a, b: {'earL': P(rot=(a, b, 0)), 'earR': P(rot=(a, -b, 0))}
    m.layer('idle', lambda t: ears(0, 7 * bump(t, 0.55, 0.6, 0.68) + 5 * bump(t, 0.7, 0.74, 0.8)))
    m.layer('move', lambda t: merge(ears(-14, 0), {'head': P(rot=(8, 0, 0))}))
    m.layer('attack', lambda t: ears(-35 * bump(t, 0.1, 0.4, 1.0), 0))
    m.layer('hit', lambda t: ears(-40 * bump(t, 0, 0.3, 1), 0))
    m.layer('death', lambda t: ears(-30 * seg(t, 0.1, 0.5), 0))


# ------------------------------------------------------------------ mon_boar
# Wild boar: a wedge of shoulder and skull on short legs. Tusks, a dark bristle ridge, a snapped spear in
# its hide and a clearance sticker somebody managed to slap on its flank.

@model('mon_boar', tris=4600, size=1.1)
def mon_boar(m):
    HIDE = C('#80583b'); BELLY = C('#ad8862'); DARK = C('#57422f'); SNOUT = C('#cf9783'); TUSK = C('#efe6c8')
    m.keep_col(SNOUT, TUSK)
    m.bone('body', (0, 0.1, 0.58))
    m.bone('head', (0, -0.36, 0.62), 'body')
    m.bone('earL', (0.2, -0.44, 0.84), 'head'); m.bone('earR', (-0.2, -0.44, 0.84), 'head')
    m.bone('legFL', (0.22, -0.18, 0.46), 'body'); m.bone('legFR', (-0.22, -0.18, 0.46), 'body')
    m.bone('legBL', (0.2, 0.42, 0.46), 'body'); m.bone('legBR', (-0.2, 0.42, 0.46), 'body')
    m.bone('tail', (0, 0.72, 0.66), 'body')
    # trunk
    m.ell((0, -0.1, 0.66), (0.35, 0.4, 0.37), HIDE, 'body')        # shoulders
    m.ell((0, 0.12, 0.52), (0.31, 0.42, 0.26), HIDE, 'body')       # barrel
    m.ell((0, 0.42, 0.58), (0.28, 0.32, 0.3), HIDE, 'body')        # rump
    m.ell((0, -0.02, 0.98), (0.09, 0.42, 0.1), DARK, 'body')       # ridge base
    # head: heavy wedge
    m.ell((0, -0.46, 0.6), (0.25, 0.27, 0.25), HIDE, 'head')
    m.cap((0, -0.6, 0.53), (0, -0.84, 0.44), 0.165, 0.12, HIDE, 'head')
    m.ell((0, -0.66, 0.4), (0.13, 0.2, 0.085), BELLY, 'head')      # lower jaw
    m.cyl((0, -0.86, 0.445), (0, -0.955, 0.43), 0.125, SNOUT, 'head', n=10, bevel=0.03)
    for sx in (1, -1):
        m.ball((sx * 0.05, -0.955, 0.445), 0.03, DARK, 'head', sub=1)
        # tusks: big lower pair sweeping up and out, small upper pair
        m.tube([(sx * 0.11, -0.7, 0.38), (sx * 0.2, -0.78, 0.42), (sx * 0.245, -0.82, 0.56), (sx * 0.2, -0.8, 0.7)], [0.05, 0.05, 0.04, 0.008], TUSK, 'head',
               fuse=None, n=6, sub=3, mat='gloss')
        m.cone((sx * 0.13, -0.74, 0.5), (sx * 0.22, -0.84, 0.44), 0.03, 0.0, TUSK, 'head', n=5, mat='gloss')
        geye(m, (sx * 0.15, -0.645, 0.7), 0.042, (sx * 0.5, -1, 0.5), 'head', '#ff4a2a', lid=DARK, ang=sx * -22)
        eb = 'earL' if sx > 0 else 'earR'
        flat_cone(m, (sx * 0.19, -0.42, 0.8), (sx * 0.33, -0.44, 0.93), 0.09, HIDE, eb, flat=0.45)
        flat_cone(m, (sx * 0.2, -0.445, 0.81), (sx * 0.31, -0.46, 0.91), 0.055, SNOUT, eb, flat=0.35)
    m.paint((0, -0.74, 0.56), (0.2, 0.2, 0.14), DARK, 0.5)         # dark muzzle
    # legs: short and thick, cloven hooves
    for nm, x, y, r in (('legFL', 0.22, -0.2, 0.105), ('legFR', -0.22, -0.2, 0.105), ('legBL', 0.21, 0.44, 0.095), ('legBR', -0.21, 0.44, 0.095)):
        if y > 0:
            m.ell((x * 0.95, y - 0.02, 0.46), (0.13, 0.18, 0.2), HIDE, nm)
        m.cap((x, y, 0.44), (x * 1.04, y - 0.02, 0.15), r, r * 0.72, HIDE, nm)
        for k in (1, -1):
            m.cone((x * 1.04 + k * 0.035, y - 0.04, 0.006), (x * 1.04 + k * 0.03, y - 0.03, 0.15), 0.052, 0.04, DARK, nm, n=6)
        m.paint((x * 1.04, y - 0.02, 0.14), (0.12, 0.12, 0.2), DARK, 0.75)
    # bristle ridge
    def top(y):
        return 1.05 - 0.38 * max(0.0, (y - 0.0) / 0.7) ** 1.4 - 0.9 * max(0.0, -0.25 - y) ** 1.2
    pts = [(0.012 * (-1) ** i, -0.52 + 0.105 * i, top(-0.52 + 0.105 * i)) for i in range(11)]
    for i, p in enumerate(pts):
        L = 0.17 - 0.008 * i
        m.cone((p[0], p[1], p[2] - 0.05), (p[0], p[1] + 0.07, p[2] + L), 0.06, 0, DARK, 'head' if i < 2 else 'body', n=4)
    # curly tail with a tuft
    limb(m, [(0, 0.72, 0.66), (0, 0.82, 0.72), (0.05, 0.86, 0.66), (0.02, 0.9, 0.58)], [0.03, 0.026, 0.022, 0.02], HIDE, 'tail', n=5)
    m.ell((0.02, 0.91, 0.54), (0.04, 0.04, 0.07), DARK, 'tail', fuse=None, sub=1)
    m.tint = 0.0                                     # props from here: a variant's tint leaves them alone
    # snapped spear in the right shoulder
    m.cyl((-0.1, 0.04, 0.9), (-0.3, 0.2, 1.36), 0.024, WOOD, 'body', n=6)
    m.cone((-0.3, 0.2, 1.36), (-0.33, 0.22, 1.43), 0.024, 0.004, light(WOOD, 0.25), 'body', n=5)
    m.cyl((-0.215, 0.13, 1.165), (-0.24, 0.15, 1.225), 0.032, C('#b8322a'), 'body', n=6)
    m.fin([(-0.235, 0.15, 1.21), (-0.2, 0.33, 1.14), (-0.2, 0.3, 1.02), (-0.22, 0.16, 1.1)], 0.012, C('#b8322a'), 'body')
    # clearance sticker on the near flank
    m.box((0.335, 0.2, 0.7), (0.014, 0.2, 0.15), C('#f4d43c'), 'body', rot=(8, 14, 6), bevel=0.004)
    m.box((0.343, 0.2, 0.675), (0.012, 0.16, 0.05), C('#c8281e'), 'body', rot=(8, 14, 6))
    m.paint((0, 0.1, 0.3), (0.26, 0.6, 0.16), BELLY, 0.85)
    m.paint((0, 0.1, 0.95), (0.2, 0.6, 0.14), DARK, 0.45)
    rescale(m, 0.9)
    m.tint = None
    animate(m, 'quad', head='head', tail=['tail'], legs=QUAD, attack='lunge', death='fall', stride=30, dur_move=0.5, fall_drop=0.17, bob=0.05)
    ears = lambda a: {'earL': P(rot=(a, 0, 0)), 'earR': P(rot=(a, 0, 0))}
    m.layer('idle', lambda t: merge(ears(10 * bump(t, 0.3, 0.35, 0.42)), {'head': P(rot=(6 * bump(t, 0.6, 0.7, 0.85), 0, 0)),
                                                                          'legFR': P(rot=(-22 * bump(t, 0.6, 0.68, 0.76) - 22 * bump(t, 0.76, 0.84, 0.92), 0, 0))}))
    m.layer('move', lambda t: {'head': P(rot=(10, 0, 0))})
    m.layer('attack', lambda t: {'head': P(rot=(24 * bump(t, 0.0, 0.3, 0.42) - 46 * bump(t, 0.36, 0.5, 0.9), 0, 0))})     # head down, then the gore


# ------------------------------------------------------------------ mon_crow
# Carrion bird on foot: heavy horn beak, shaggy throat, folded wings it flares when it pecks, tail fan,
# and a stolen coin it will not let go of. Slate plumage (tints to gull white or grouse brown).

@model('mon_crow', tris=3900, size=0.9)
def mon_crow(m):
    PL = C('#535a72'); DARK = C('#2d3042'); CHEST = C('#7a839c'); HORN = C('#dba63c'); HTIP = C('#6e4a20')
    m.keep_col(HORN, HTIP, dark(HORN, 0.8))          # a gull or a grouse keeps the horn beak and legs
    m.bone('body', (0, 0.02, 0.4))
    m.bone('head', (0, -0.12, 0.6), 'body')
    m.bone('jaw', (0, -0.27, 0.74), 'head')
    m.bone('wingL', (0.17, -0.08, 0.56), 'body'); m.bone('wingR', (-0.17, -0.08, 0.56), 'body')
    m.bone('tail', (0, 0.24, 0.37), 'body')
    m.bone('legL', (0.095, 0.03, 0.3), 'body'); m.bone('legR', (-0.095, 0.03, 0.3), 'body')
    # body: plump teardrop, chest high
    m.ell((0, 0.05, 0.42), (0.19, 0.28, 0.2), PL, 'body', rot=(-22, 0, 0))
    m.ell((0, -0.1, 0.47), (0.175, 0.17, 0.19), CHEST, 'body')
    m.cap((0, -0.1, 0.56), (0, -0.17, 0.7), 0.12, 0.105, PL, 'head')
    for x, y, z in ((0, -0.2, 0.63), (0.06, -0.17, 0.62), (-0.06, -0.17, 0.62)):       # shaggy throat hackles
        m.cap((x, y, z), (x * 1.3, y - 0.07, z - 0.12), 0.055, 0.02, CHEST, 'head')
    m.ell((0, -0.2, 0.77), (0.135, 0.15, 0.13), PL, 'head')
    for x, y, z in ((0, -0.1, 0.86), (0.05, -0.08, 0.83), (-0.05, -0.08, 0.83)):       # ragged crest
        m.cap((x, y, z), (x * 1.6, y + 0.13, z + 0.06), 0.05, 0.018, DARK, 'head')
    # beak: deep and hooked, lower half on the jaw bone
    m.lathe([(0, 0), (0.08, 0), (0.06, 0.14), (0.022, 0.27), (0, 0.3)], HORN, 'head', base=(0, -0.29, 0.785), axis=(0, -1, -0.26), n=6, mat='gloss', scale=(0.8, 1, 1), thr=70)
    m.cone((0, -0.565, 0.725), (0, -0.59, 0.64), 0.026, 0, HTIP, 'head', n=5, mat='gloss')
    m.lathe([(0, 0), (0.055, 0), (0.035, 0.12), (0, 0.22)], dark(HORN, 0.8), 'jaw', base=(0, -0.29, 0.72), axis=(0, -1, -0.3), n=6, mat='gloss', scale=(0.8, 1, 1), thr=70)
    m.cyl((-0.016, -0.575, 0.665), (0.016, -0.575, 0.665), 0.075, GOLD, 'head', n=12, mat='metal', bevel=0.008)   # the coin
    m.cyl((-0.02, -0.575, 0.665), (0.02, -0.575, 0.665), 0.045, light(GOLD, 0.35), 'head', n=8, mat='metal')
    for sx in (1, -1):
        m.eye((sx * 0.112, -0.285, 0.805), 0.05, (sx * 1, -0.6, 0.35), 'head', white=C('#ffc928'), iris=BLACK, pupil=0.5)   # a magpie's greedy gold eye
        m.ell((sx * 0.1, -0.27, 0.86), (0.055, 0.1, 0.035), DARK, 'head', rot=(-24, sx * 20, 0))        # scowling feather brow
        wb = 'wingL' if sx > 0 else 'wingR'
        # folded wing: own skin so it can lift off the body
        m.ell((sx * 0.185, -0.07, 0.54), (0.075, 0.11, 0.1), PL, wb, fuse='w')
        m.ell((sx * 0.2, 0.07, 0.45), (0.06, 0.27, 0.15), DARK, wb, rot=(-27, 0, 0), fuse='w')
        for k, (dy, dz, L) in enumerate(((0.0, 0.0, 0.3), (-0.05, 0.06, 0.24), (-0.1, 0.1, 0.18))):    # primaries
            b0 = V((sx * 0.21, 0.24 + dy, 0.36 + dz))
            feather(m, b0, b0 + V((sx * 0.01, 0.89, -0.46)).normalized() * L, 0.06, dark(DARK, 0.85), wb, flat=0.3, spin=90)
        for k in range(3):                                                             # secondaries along the lower edge
            b0 = V((sx * 0.235, -0.04 + 0.1 * k, 0.44 - 0.035 * k))
            feather(m, b0, b0 + V((sx * 0.02, 0.1, -0.15)), 0.06, DARK if k % 2 else dark(DARK, 0.85), wb, flat=0.3, spin=90)
        m.paint((sx * 0.25, 0.0, 0.5), (0.06, 0.16, 0.06), CHEST, 0.55)                # pale wing bar
        # legs: feather trousers, horn shanks, big toes
        lb = 'legL' if sx > 0 else 'legR'
        x = sx * 0.095
        m.ell((x, 0.03, 0.27), (0.075, 0.09, 0.1), PL, lb)
        limb(m, [(x, 0.04, 0.22), (x, 0.065, 0.03)], [0.026, 0.022], HORN, lb)
        for dx, dy in ((-0.07, -0.13), (0.0, -0.16), (0.07, -0.13), (0.0, 0.1)):
            m.cone((x, 0.06, 0.03), (x + dx, 0.06 + dy, 0.012), 0.022, 0.006, HORN, lb, n=5)
    # tail fan
    for k in (-2, -1, 0, 1, 2):
        feather(m, (k * 0.03, 0.2, 0.39), (k * 0.11, 0.58 - abs(k) * 0.04, 0.22), 0.075, DARK if k % 2 == 0 else dark(DARK, 0.8), 'tail', flat=0.2)
    m.paint((0, 0.12, 0.6), (0.14, 0.26, 0.1), DARK, 0.5)
    animate(m, 'biped', head='head', legs=[('legL', 0), ('legR', 0.5)], tail=['tail'], attack='bite', death='fall', stride=30, lean=10,
            fall_drop=0.15, dur_move=0.5)
    wl = lambda a, f=0: {'wingL': P(rot=(f, -a, 0)), 'wingR': P(rot=(f, a, 0))}
    jaw_layers(m, 'jaw', open_=26, pant=0, close=0)
    m.layer('idle', lambda t: merge(wl(3 + 3 * sn(t) + 30 * bump(t, 0.72, 0.78, 0.9)),
                                    {'head': P(rot=(0, 16 * bump(t, 0.2, 0.28, 0.5), 22 * bump(t, 0.2, 0.3, 0.5)))}))      # cocks its head, ruffles
    m.layer('move', lambda t: merge(wl(26 + 16 * sn(t * 2)), {'head': P(rot=(10 * sn(t * 2), 0, 0))}))
    m.layer('attack', lambda t: merge(wl(70 * bump(t, 0.0, 0.3, 0.8)), {'head': P(rot=(30 * bump(t, 0.35, 0.5, 0.8), 0, 0))}))
    m.layer('hit', lambda t: wl(50 * bump(t, 0, 0.3, 1)))
    m.layer('death', lambda t: {'wingL': P(rot=(0, -55 * bump(t, 0, 0.2, 0.5), 0)), 'wingR': P(rot=(0, 55 * bump(t, 0, 0.2, 0.5) + 28 * seg(t, 0.4, 0.7), 0))})   # the wing on top flops open


# ------------------------------------------------------------------ mon_bat
# Cave bat, always airborne: radar-dish ears, fangs, ribbed wing membranes on two bones a side.

@model('mon_bat', tris=3400, size=0.8)
def mon_bat(m):
    FUR = C('#6e5a78'); RUFF = C('#9a86a0'); SKIN = C('#93506a'); RIB = C('#4a3a52'); PINK = C('#e79aa8'); MOUTH = C('#5a1020')
    m.keep_col(PINK, MOUTH)
    m.bone('body', (0, 0, 1.3))
    m.bone('head', (0, -0.05, 1.4), 'body')
    m.bone('earL', (0.09, -0.06, 1.54), 'head'); m.bone('earR', (-0.09, -0.06, 1.54), 'head')
    m.bone('feet', (0, 0.08, 1.12), 'body')
    m.ell((0, 0.03, 1.27), (0.155, 0.15, 0.2), FUR, 'body')
    m.ell((0, -0.07, 1.31), (0.14, 0.11, 0.12), RUFF, 'body')                       # chest ruff
    for x in (0.08, -0.08, 0):
        m.cap((x, -0.1, 1.3), (x * 1.5, -0.15, 1.2), 0.06, 0.025, RUFF, 'body')
    m.ell((0, -0.1, 1.47), (0.15, 0.145, 0.135), FUR, 'head')
    m.ell((0, -0.22, 1.44), (0.085, 0.07, 0.06), RUFF, 'head')                      # snout
    m.ball((0, -0.285, 1.465), 0.032, PINK, 'head', sub=1, mat='gloss')
    m.ell((0, -0.235, 1.395), (0.065, 0.05, 0.035), MOUTH, 'head', fuse=None, sub=1, mat='gloss')
    for sx in (1, -1):
        m.cone((sx * 0.04, -0.262, 1.41), (sx * 0.042, -0.275, 1.31), 0.02, 0, TOOTH, 'head', n=5, mat='gloss')     # fangs
        geye(m, (sx * 0.075, -0.215, 1.51), 0.042, (sx * 0.4, -1, 0.3), 'head', '#ffe23a', lid=RIB, ang=sx * -20)
        eb = 'earL' if sx > 0 else 'earR'
        flat_cone(m, (sx * 0.085, -0.07, 1.53), (sx * 0.25, -0.03, 1.88), 0.12, FUR, eb, flat=0.35)
        flat_cone(m, (sx * 0.09, -0.095, 1.56), (sx * 0.235, -0.055, 1.82), 0.075, PINK, eb, flat=0.25)
        m.cap((sx * 0.06, 0.08, 1.12), (sx * 0.075, 0.12, 0.99), 0.04, 0.025, FUR, 'feet')
        for k in (-1, 1):
            m.cone((sx * 0.075 + k * 0.015, 0.12, 0.99), (sx * 0.075 + k * 0.03, 0.1, 0.92), 0.012, 0, RIB, 'feet', n=4)
        # wing
        w1 = m.bone('wingL1' if sx > 0 else 'wingR1', (sx * 0.12, 0.0, 1.36), 'body')
        w2 = m.bone('wingL2' if sx > 0 else 'wingR2', (sx * 0.46, -0.1, 1.43), w1)
        sh = V((sx * 0.12, 0.0, 1.36)); el = V((sx * 0.3, -0.03, 1.47)); wr = V((sx * 0.46, -0.1, 1.43))
        t1 = V((sx * 0.76, -0.02, 1.37)); t2 = V((sx * 0.68, 0.25, 1.28)); t3 = V((sx * 0.44, 0.38, 1.21)); hip = V((sx * 0.1, 0.14, 1.14))
        sc = lambda a, b, k=0.24: a.lerp(b, 0.5).lerp(wr, k)
        m.cap(sh, el, 0.05, 0.036, FUR, w1)
        m.cap(el, wr, 0.036, 0.028, RIB, w1)
        m.fin([sh, el, wr, t3, sc(t3, hip, 0.3), hip], 0.014, SKIN, w1)
        m.fin([wr, t1, sc(t1, t2), t2, sc(t2, t3), t3], 0.014, SKIN, w2)
        for tp in (t1, t2, t3):
            limb(m, [wr, tp], [0.022, 0.008], RIB, w2, n=5)
        m.cone(wr, wr + V((sx * 0.03, -0.1, 0.07)), 0.02, 0, TOOTH, w2, n=4)          # thumb claw
    m.paint((0, 0.1, 1.42), (0.12, 0.14, 0.12), RIB, 0.5)
    animate(m, 'fly', head='head', wings=[('wingL1', 1), ('wingR1', -1)], attack='bite', death='drop', fall_drop=0.96, hover=0.1, bob=0.05)
    tips = lambda a: {'wingL2': P(rot=(0, a, 0)), 'wingR2': P(rot=(0, -a, 0))}
    ears = lambda a: {'earL': P(rot=(a, 0, 0)), 'earR': P(rot=(a, 0, 0))}
    m.layer('idle', lambda t: merge(tips(22 * sn(t * 4, -0.2)), ears(8 * sn(t * 2)), {'feet': P(rot=(12 * sn(t * 2), 0, 0))}))
    m.layer('move', lambda t: merge(tips(26 * sn(t * 2, -0.2)), ears(-16), {'feet': P(rot=(-30, 0, 0))}))
    m.layer('attack', lambda t: merge(tips(24 * sn(t * 3, -0.2)), ears(-30 * bump(t, 0.2, 0.5, 1)), {'head': P(rot=(18 * bump(t, 0.3, 0.5, 0.9), 0, 0))}))
    m.layer('hit', lambda t: tips(25 * bump(t, 0, 0.25, 1)))
    m.layer('death', lambda t: merge(tips(-30 * seg(t, 0.1, 0.55)), ears(-40 * seg(t, 0.1, 0.5))))


# ------------------------------------------------------------------ mon_spider
# Low crawler: eight jointed legs arched above a fat abdomen with a warning mark, a cluster of green eyes.

@model('mon_spider', tris=4600, size=0.65)
def mon_spider(m):
    BODY = C('#5c4c72'); DARK = C('#35293f'); KNEE = C('#9a84b8'); MARK = C('#ee4a2c'); FANG = C('#e8dcc0')
    m.keep_col(MARK, FANG)
    m.bone('body', (0, 0, 0.3))
    m.bone('abd', (0, 0.08, 0.32), 'body')
    m.bone('fangs', (0, -0.26, 0.26), 'body')
    m.ell((0, -0.1, 0.29), (0.19, 0.21, 0.14), BODY, 'body')                        # cephalothorax
    m.ell((0, -0.2, 0.34), (0.13, 0.1, 0.09), BODY, 'body')
    m.ell((0, 0.32, 0.37), (0.28, 0.33, 0.26), BODY, 'abd')                         # abdomen
    m.ell((0, 0.6, 0.3), (0.1, 0.1, 0.09), DARK, 'abd')                             # spinneret
    # warning mark: raised patches of another colour fuse into crisp shapes on the skin
    m.ell((0, 0.2, 0.585), (0.1, 0.075, 0.05), MARK, 'abd')
    m.ell((0, 0.39, 0.6), (0.15, 0.1, 0.05), MARK, 'abd')
    m.ell((0, 0.29, 0.615), (0.045, 0.08, 0.03), MARK, 'abd')
    for sx in (1, -1):
        m.ell((sx * 0.2, 0.46, 0.5), (0.05, 0.07, 0.04), MARK, 'abd')
    m.paint((0, 0.36, 0.14), (0.3, 0.36, 0.14), DARK, 0.7)
    m.paint((0, -0.1, 0.4), (0.12, 0.16, 0.06), DARK, 0.5)
    for i, (x, y, z) in enumerate(((0.12, 0.56, 0.52), (-0.12, 0.56, 0.52), (0, 0.63, 0.44), (0.2, 0.3, 0.55), (-0.2, 0.3, 0.55))):   # bristles
        m.cone((x, y, z), (x * 1.5, y + 0.1, z + 0.1), 0.03, 0, DARK, 'abd', n=4)
    # eyes: two big, four small
    for sx in (1, -1):
        geye(m, (sx * 0.055, -0.29, 0.37), 0.045, (sx * 0.3, -1, 0.5), 'body', '#8dff4a')
        m.ball((sx * 0.13, -0.25, 0.375), 0.028, C('#8dff4a'), 'body', mat='glow', sub=1)
        m.ball((sx * 0.05, -0.22, 0.43), 0.024, C('#8dff4a'), 'body', mat='glow', sub=1)
        # fangs
        m.cap((sx * 0.06, -0.27, 0.27), (sx * 0.075, -0.36, 0.17), 0.055, 0.04, DARK, 'fangs')
        m.cone((sx * 0.075, -0.36, 0.2), (sx * 0.04, -0.38, 0.05), 0.032, 0, FANG, 'fangs', n=5, mat='gloss')
        limb(m, [(sx * 0.13, -0.25, 0.26), (sx * 0.17, -0.37, 0.24), (sx * 0.15, -0.44, 0.14)], [0.03, 0.028, 0.012], BODY, 'fangs', n=5)   # pedipalp
    # legs
    legs = []
    for sx in (1, -1):
        for i, (az, reach) in enumerate(((28, 0.72), (66, 0.66), (108, 0.66), (146, 0.74))):
            a = math.radians(az)
            dx, dy = sx * math.sin(a), -math.cos(a)
            nm = 'leg%s%d' % ('L' if sx > 0 else 'R', i)
            hip = V((dx * 0.15, -0.08 + dy * 0.14, 0.29))
            m.bone(nm, hip, 'body')
            knee = V((dx * 0.37, -0.08 + dy * 0.36, 0.7 + (0.05 if i in (0, 3) else 0)))
            shin = V((dx * reach * 0.82, -0.08 + dy * reach * 0.82, 0.36))
            foot = V((dx * reach, -0.08 + dy * reach, 0.01))
            limb(m, [hip, knee], [0.055, 0.05], DARK, nm)
            limb(m, [knee, shin], [0.048, 0.036], BODY, nm)
            limb(m, [shin, foot], [0.034, 0.01], DARK, nm)
            m.ball(knee, 0.062, KNEE, nm, sub=1)
            legs.append((nm, sx, 0.0 if (i + (0 if sx > 0 else 1)) % 2 == 0 else 0.5))
    rescale(m, 0.86)
    animate(m, 'quad', attack='bite', death='fall', dur_move=0.45, bob=0.02)
    walk = scuttle(legs, amp=17, lift=13)
    front = lambda a: {'legL0': P(rot=(0, -a, 0)), 'legR0': P(rot=(0, a, 0))}
    m.layer('move', lambda t: merge(walk(t), {'abd': P(rot=(4 * sn(t * 2), 0, 3 * sn(t)))}))
    m.layer('idle', lambda t: merge(front(14 * bump(t, 0.5, 0.58, 0.7)), {'abd': P(rot=(3 * sn(t), 0, 0), s=1 + 0.03 * sn(t)),
                                                                         'fangs': P(rot=(10 * bump(t, 0.1, 0.16, 0.24) + 10 * bump(t, 0.24, 0.3, 0.4), 0, 0))}))
    m.layer('attack', lambda t: merge(front(42 * bump(t, 0.0, 0.3, 0.55)), {'fangs': P(rot=(-30 * bump(t, 0.0, 0.3, 0.45) + 14 * bump(t, 0.4, 0.5, 0.9), 0, 0)),
                                                                            'abd': P(rot=(-14 * bump(t, 0, 0.3, 0.6), 0, 0)),
                                                                            'body': P(rot=(8 * bump(t, 0.0, 0.3, 0.45) - 12 * bump(t, 0.3, 0.5, 1.0), 0, 0), loc=(0, 0, 0.03 * bump(t, 0.3, 0.5, 1.0)))}))
    m.layer('hit', lambda t: {b: P(rot=(0, -sd * 14 * bump(t, 0, 0.3, 1), 0)) for b, sd, ph in legs})

    def death(t):
        a = seg(t, 0.08, 0.5); up = bump(t, 0.0, 0.2, 0.5); curl = seg(t, 0.4, 0.95)
        p = {'body': P(loc=(0, 0.1 * a, 0.4 * up + 0.07 * a), rot=(0, 180 * a, 25 * a)), 'abd': P(rot=(-8 * curl, 0, 0))}
        for b, sd, ph in legs:
            p[b] = P(rot=(0, sd * (-25 * up + 52 * curl + 5 * sn(t * 5, ph) * (1 - curl) * a), 0))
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
