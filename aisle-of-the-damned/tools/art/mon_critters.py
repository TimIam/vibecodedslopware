"""Small beasts, bugs, birds and blobs (see monsters.py)."""
import math
from monlib import *

# ------------------------------------------------------------------ mon_rat
# Big cellar rat: hunched, fat haunches, huge pink ears, buck teeth, glowing eyes, long bendy tail.

@model('mon_rat', tris=3600, size=0.6)
def mon_rat(m):
    FUR = C('#74605a'); BELLY = C('#b7a08a'); PINK = C('#e08c94'); DARK = C('#3d302e')
    m.keep_col(PINK)
    m.bone('body', (0, 0.08, 0.30))
    m.bone('head', (0, -0.26, 0.36), 'body')
    for nm, x, y in (('legFL', 0.15, -0.2), ('legFR', -0.15, -0.2), ('legBL', 0.19, 0.3), ('legBR', -0.19, 0.3)):
        m.bone(nm, (x, y, 0.2), 'body')
    m.bone('tail1', (0, 0.5, 0.26), 'body'); m.bone('tail2', (0, 0.8, 0.2), 'tail1'); m.bone('tail3', (0, 1.08, 0.24), 'tail2')
    # body
    m.ell((0, 0.02, 0.33), (0.22, 0.3, 0.2), FUR, 'body')
    m.ell((0, 0.26, 0.31), (0.27, 0.3, 0.26), FUR, 'body')             # fat haunches
    m.ell((0, -0.2, 0.37), (0.17, 0.2, 0.17), FUR, 'head')              # neck
    m.ell((0, -0.4, 0.4), (0.175, 0.2, 0.165), FUR, 'head')             # skull
    m.cap((0, -0.5, 0.36), (0, -0.7, 0.31), 0.105, 0.06, FUR, 'head')   # snout
    m.ell((0, -0.56, 0.3), (0.09, 0.13, 0.06), BELLY, 'head')           # chin
    m.paint((0, 0.1, 0.14), (0.2, 0.5, 0.14), BELLY, 0.9)
    m.paint((0, 0.2, 0.56), (0.12, 0.42, 0.1), DARK, 0.6)               # dark saddle
    # legs + paws
    for nm, x, y, r in (('legFL', 0.15, -0.2, 0.06), ('legFR', -0.15, -0.2, 0.06), ('legBL', 0.2, 0.3, 0.085), ('legBR', -0.2, 0.3, 0.085)):
        m.cap((x, y, 0.24), (x * 1.05, y - 0.03, 0.07), r, r * 0.8, FUR, nm)
        m.ell((x * 1.05, y - 0.09, 0.04), (0.06, 0.1, 0.04), PINK, nm)
        for k in (-1, 0, 1):
            m.cone((x * 1.05 + k * 0.035, y - 0.17, 0.035), (x * 1.05 + k * 0.045, y - 0.23, 0.01), 0.014, 0, TOOTH, nm, n=4)
    # tail
    m.tube([(0, 0.5, 0.27), (0, 0.66, 0.2), (0, 0.84, 0.17), (0.05, 1.02, 0.22), (0.1, 1.14, 0.34)], [0.06, 0.05, 0.04, 0.03, 0.018], PINK,
           bones=['tail1', 'tail1', 'tail2', 'tail3'], fuse='a')
    # ears
    for sx in (1, -1):
        m.ell((sx * 0.17, -0.34, 0.56), (0.105, 0.035, 0.12), FUR, 'head', rot=(-15, sx * 25, sx * -20), fuse=None)
        m.ell((sx * 0.172, -0.362, 0.56), (0.075, 0.02, 0.09), PINK, 'head', rot=(-15, sx * 25, sx * -20), fuse=None)
        m.eye((sx * 0.105, -0.52, 0.44), 0.05, (sx * 0.5, -1, 0.2), 'head', glow='#ffd23a', lid=DARK, lid_ang=sx * -22)
        for k in range(3):   # whiskers
            m.cone((sx * 0.06, -0.68, 0.3), (sx * (0.2 + 0.02 * k), -0.7 + 0.03 * k, 0.26 + 0.05 * k), 0.006, 0.001, light(BELLY, 0.4), 'head', n=3)
    m.ball((0, -0.75, 0.32), 0.035, PINK, 'head', mat='gloss')
    for sx in (1, -1):   # buck teeth
        m.box((sx * 0.018, -0.71, 0.245), (0.032, 0.02, 0.07), TOOTH, 'head', bevel=0.006, mat='gloss')
    # back tufts
    m.spikes([(0, -0.3 + 0.13 * i, 0.555 + 0.02 * math.sin(i * 1.3)) for i in range(6)], 0.08, 0.04, (0, 0.5, 1), DARK, 'body', n=4)
    animate(m, 'quad', head='head', tail=['tail1', 'tail2', 'tail3'], legs=[('legFL', 0), ('legFR', 0.5), ('legBL', 0.5), ('legBR', 0)],
            attack='bite', death='fall', stride=34, dur_move=0.45, fall_drop=0.12)


# ------------------------------------------------------------------ mon_slime
# Jelly blob with a half-digested shopping haul inside its face: wobbly, glossy, drippy.

@model('mon_slime', tris=3000, size=0.75)
def mon_slime(m):
    G = C('#5fd24a'); GD = C('#2f8f3a'); GL = C('#c9f77e')
    m.bone('body', (0, 0, 0.0))
    m.bone('top', (0, 0, 0.42), 'body')
    m.bone('jaw', (0, -0.2, 0.2), 'body')
    m.ell((0, 0, 0.3), (0.46, 0.44, 0.36), G, 'body', mat='gloss')
    m.ell((0, 0, 0.1), (0.52, 0.5, 0.14), G, 'body', mat='gloss')
    m.ell((0, 0.02, 0.56), (0.26, 0.26, 0.2), G, 'top', mat='gloss')
    m.cap((0.05, 0.05, 0.66), (0.1, 0.1, 0.82), 0.09, 0.035, G, 'top', mat='gloss')           # the curl on top
    for a, r, s in ((20, 0.5, 0.11), (95, 0.52, 0.08), (160, 0.5, 0.12), (230, 0.53, 0.09), (300, 0.5, 0.1)):    # puddle lobes
        m.ell((r * math.cos(math.radians(a)), r * math.sin(math.radians(a)), 0.05), (s * 1.3, s * 1.3, 0.06), G, 'body', mat='gloss')
    m.paint((0, 0, 0.0), (0.7, 0.7, 0.2), GD, 0.85)
    m.paint((-0.12, -0.2, 0.62), (0.22, 0.22, 0.16), GL, 0.9)
    m.paint((0.25, -0.25, 0.25), (0.12, 0.12, 0.12), GL, 0.5)
    # face
    for sx in (1, -1):
        m.eye((sx * 0.16, -0.36, 0.4), 0.085, (sx * 0.25, -1, 0.15), 'body', iris=C('#1c3a16'), white=C('#f4ffe0'), pupil=0.55)
    m.ell((0, -0.4, 0.2), (0.17, 0.08, 0.075), C('#143416'), 'jaw', fuse=None, mat='gloss')   # mouth
    m.teeth((-0.12, -0.45, 0.25), (0.12, -0.45, 0.25), 4, 0.05, 0.022, (0, -0.1, -1), bone='body')
    # things it ate, poking out
    m.box((0.3, 0.12, 0.33), (0.16, 0.1, 0.2), C('#d8483a'), 'body', rot=(20, 30, 40), bevel=0.015)       # cereal box
    m.cyl((-0.34, 0.1, 0.22), (-0.42, 0.14, 0.38), 0.055, C('#c9ced6'), 'body', n=8, mat='metal')       # tin can
    m.cone((0.02, 0.36, 0.3), (0.06, 0.52, 0.42), 0.035, 0.03, BONE, 'body', n=6)                        # bone
    m.ball((0.07, 0.55, 0.44), 0.05, BONE, 'body', sub=1)
    for i, (x, y, z, r) in enumerate(((0.2, -0.3, 0.55, 0.035), (-0.3, -0.18, 0.5, 0.028), (-0.05, 0.2, 0.76, 0.03), (0.34, 0.2, 0.52, 0.025))):
        m.ball((x, y, z), r, GL, 'top' if z > 0.6 else 'body', mat='gloss', sub=1)                       # bubbles

    def wobble(t):
        return {'top': P(loc=(0.02 * sn(t), 0.02 * sn(t, 0.25), 0), rot=(6 * sn(t, 0.3), 6 * sn(t), 0), s=(1, 1, 1 + 0.08 * sn(t, 0.5)))}
    animate(m, 'hop', jaw='jaw', attack='lunge', death='melt')
    m.layer('idle', wobble); m.layer('move', wobble)
    m.layer('attack', lambda t: {'jaw': P(s=(1 + 0.5 * bump(t, 0.1, 0.4, 0.8), 1, 1 + 1.6 * bump(t, 0.1, 0.4, 0.8))), 'top': P(rot=(40 * bump(t, 0.3, 0.5, 1), 0, 0))})


# ------------------------------------------------------------------ mon_mimic
# Shipping crate that bites: slatted crate, toothy lid, long tongue, eyes in the dark gap, clawed feet.

@model('mon_mimic', tris=4200, size=0.9)
def mon_mimic(m):
    WD = C('#a8773d'); WD2 = C('#7c5028'); IN = C('#2a0f14'); TNG = C('#d84a6a')
    m.bone('body', (0, 0, 0.16))
    m.bone('lid', (0, 0.3, 0.58), 'body')
    m.bone('tongue1', (0, -0.1, 0.5), 'body'); m.bone('tongue2', (0, -0.42, 0.42), 'tongue1')
    m.bone('eyes', (0, 0.02, 0.58), 'body')        # at the rim: squashing it flat tucks the eyes under a closed lid
    for nm, x, y in (('legFL', 0.3, -0.22), ('legFR', -0.3, -0.22), ('legBL', 0.3, 0.24), ('legBR', -0.3, 0.24)):
        m.bone(nm, (x, y, 0.2), 'body')
    W, D, Hh = 0.84, 0.66, 0.42
    z0 = 0.16
    # lower box: panels + corner posts + slats
    m.box((0, 0, z0 + Hh / 2), (W - 0.04, D - 0.04, Hh - 0.02), WD, 'body', bevel=0.012)
    m.box((0, 0, z0 + Hh - 0.005), (W - 0.1, D - 0.1, 0.02), IN, 'body')
    for sx in (1, -1):
        for sy in (1, -1):
            m.box((sx * (W / 2 - 0.03), sy * (D / 2 - 0.03), z0 + Hh / 2), (0.09, 0.09, Hh + 0.02), WD2, 'body', bevel=0.012)
    for k in range(3):
        zz = z0 + 0.07 + k * 0.14
        m.box((0, -D / 2 - 0.005, zz), (W - 0.1, 0.03, 0.1), light(WD, 0.08 + 0.05 * (k % 2)), 'body', bevel=0.008)
        m.box((0, D / 2 + 0.005, zz), (W - 0.1, 0.03, 0.1), WD, 'body', bevel=0.008)
        for sx in (1, -1):
            m.box((sx * (W / 2 + 0.005), 0, zz), (0.03, D - 0.1, 0.1), WD, 'body', bevel=0.008)
    m.box((0.18, -D / 2 - 0.022, z0 + 0.2), (0.2, 0.012, 0.13), C('#e8dcc0'), 'body', rot=(0, -8, 0))          # shipping label
    m.box((0.18, -D / 2 - 0.03, z0 + 0.22), (0.14, 0.008, 0.03), C('#c8281e'), 'body', rot=(0, -8, 0))
    # lid, propped open 33 degrees about its hinge (the eyes sit well forward, so the game camera, 44 degrees up, sees
    # them under the lid's front edge at every point of the idle; at 28 degrees with the eyes mid-box the lid hid them)
    hinge = V((0, D / 2, z0 + Hh)); ang = 33

    def L(p):   # lid-local (y from hinge toward front, z up) -> world
        y, z = -p[1], p[2]
        a = math.radians(ang)
        return (p[0], hinge.y + y * math.cos(a) + z * math.sin(a), hinge.z - y * math.sin(a) + z * math.cos(a))
    m.box(L((0, D / 2, 0.06)), (W, D, 0.1), WD, 'lid', rot=(-ang, 0, 0), bevel=0.014)
    m.box(L((0, D / 2, 0.0)), (W - 0.1, D - 0.1, 0.02), IN, 'lid', rot=(-ang, 0, 0))
    for k in range(4):
        m.box(L((-0.3 + 0.2 * k, D / 2, 0.12)), (0.16, D + 0.02, 0.03), light(WD, 0.06 + 0.05 * (k % 2)), 'lid', rot=(-ang, 0, 0), bevel=0.008)
    for sx in (1, -1):
        m.box(L((sx * (W / 2 - 0.02), D / 2, 0.06)), (0.07, D + 0.03, 0.13), WD2, 'lid', rot=(-ang, 0, 0), bevel=0.01)
    m.box(L((0, D - 0.01, 0.06)), (W + 0.02, 0.06, 0.13), WD2, 'lid', rot=(-ang, 0, 0), bevel=0.01)
    # teeth: lid row points down, box row points up
    la = L((-W / 2 + 0.07, D - 0.03, 0.0)); lb = L((W / 2 - 0.07, D - 0.03, 0.0))
    m.teeth(la, lb, 7, 0.13, 0.042, (0, 0.25, -1), bone='lid', jitter=0.35)
    m.teeth((-W / 2 + 0.07, -D / 2 + 0.03, z0 + Hh), (W / 2 - 0.07, -D / 2 + 0.03, z0 + Hh), 6, 0.1, 0.04, (0, -0.15, 1), bone='body', jitter=0.35)
    for sx in (1, -1):
        m.teeth((sx * (W / 2 - 0.04), -D / 2 + 0.1, z0 + Hh), (sx * (W / 2 - 0.04), 0.1, z0 + Hh), 3, 0.07, 0.035, (0, 0, 1), bone='body', jitter=0.3)
        m.eye((sx * 0.21, -0.11, z0 + Hh + 0.1), 0.078, (sx * 0.1, -1, 0.25), 'eyes', glow='#ffb020')
    m.ell((0, 0.05, z0 + Hh + 0.02), (0.36, 0.26, 0.1), IN, 'eyes', fuse=None)
    # tongue
    m.tube([(0, 0.05, z0 + Hh + 0.02), (0, -0.2, z0 + Hh + 0.07), (0.03, -0.42, z0 + Hh - 0.02), (0.08, -0.6, z0 + 0.22), (0.1, -0.7, z0 + 0.2)],
           [0.09, 0.1, 0.095, 0.08, 0.05], TNG, bones=['tongue1', 'tongue1', 'tongue2', 'tongue2'], fuse='t', mat='gloss')
    # feet
    for nm, x, y in (('legFL', 0.3, -0.22), ('legFR', -0.3, -0.22), ('legBL', 0.3, 0.24), ('legBR', -0.3, 0.24)):
        m.cap((x, y, 0.2), (x * 1.15, y - 0.04, 0.06), 0.075, 0.07, WD2, nm, fuse='f')
        m.ell((x * 1.15, y - 0.1, 0.045), (0.085, 0.12, 0.045), WD2, nm, fuse='f')
        for k in (-1, 0, 1):
            m.cone((x * 1.15 + k * 0.05, y - 0.18, 0.04), (x * 1.15 + k * 0.065, y - 0.27, 0.01), 0.022, 0, TOOTH, nm, n=4)
    animate(m, 'quad', jaw=None, legs=[('legFL', 0), ('legFR', 0.5), ('legBL', 0.5), ('legBR', 0)], attack='lunge', death='fall',
            stride=30, dur_move=0.5, fall_drop=0.0, bob=0.06)
    chomp = lambda t: {'lid': P(rot=(-20 * (0.5 + 0.5 * sn(t * 2)), 0, 0))}
    m.layer('idle', lambda t: {'lid': P(rot=(-6 * (0.5 + 0.5 * sn(t)), 0, 0)), 'tongue1': P(rot=(0, 0, 10 * sn(t))), 'tongue2': P(rot=(6 * sn(t, 0.2), 0, 14 * sn(t, 0.3)))})
    m.layer('move', lambda t: merge(chomp(t), {'tongue1': P(rot=(8 * sn(t * 2), 0, 12 * sn(t))), 'tongue2': P(rot=(0, 0, 20 * sn(t, 0.3)))}))
    duck = lambda k: {'eyes': P(loc=(0, 0, -0.03 * k), s=(1, 1, 1 - 0.93 * k))}     # k = 1: flat under the shut lid
    m.layer('attack', lambda t: {'lid': P(rot=(-45 * bump(t, 0.0, 0.3, 0.5) + 31 * bump(t, 0.4, 0.5, 0.9), 0, 0)),
                                 **duck(bump(t, 0.36, 0.46, 0.92)),
                                 'tongue1': P(rot=(-25 * bump(t, 0.1, 0.4, 0.9), 0, 0), s=(1, 1 + 0.5 * bump(t, 0.25, 0.45, 0.8), 1))})
    m.layer('hit', lambda t: {'lid': P(rot=(-30 * bump(t, 0, 0.3, 1), 0, 0))})
    m.clip('death', 1.1, lambda t: {'body': P(loc=(0, 0, -0.1 * seg(t, 0.2, 0.5)), rot=(0, 0, 8 * seg(t, 0.1, 0.5)), s=(1, 1, 1 - 0.1 * bump(t, 0.4, 0.5, 0.7))),
                                    'lid': P(rot=(-60 * bump(t, 0, 0.2, 0.5) + 32 * seg(t, 0.35, 0.55), 0, 0)),
                                    **duck(seg(t, 0.3, 0.46)),               # the eyes go out and sink before the lid lands on them
                                    'tongue1': P(rot=(18 * seg(t, 0.3, 0.7), 0, 25 * seg(t, 0.2, 0.7)), loc=(0, 0, -0.05 * seg(t, 0.3, 0.5)), s=(1, 1, 1 - 0.5 * seg(t, 0.3, 0.5))),
                                    'tongue2': P(rot=(10 * seg(t, 0.3, 0.8), 0, 30 * seg(t, 0.3, 0.8))),
                                    **{b: P(rot=(0, sd * 60 * seg(t, 0.2, 0.5), 0), loc=(0, 0, 0.06 * seg(t, 0.2, 0.5))) for b, sd in (('legFL', -1), ('legFR', 1), ('legBL', -1), ('legBR', 1))}}, False)
