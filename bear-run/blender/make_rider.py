"""The rider (used on skis, the board and the snowmobile), with skis, poles and a snowboard.
Faces +Y here (-Z in the game). Every limb segment is its own object with its pivot at the joint, so
the game can bend hips, knees, ankles, shoulders and elbows; limbs are authored hanging straight down."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

JACKET, JACKET2, PANTS = srgb(0xc8281f), srgb(0x8f1510), srgb(0x1b2a4d)
HELMET, LENS, GLOVE, BOOT, PACK, SKIN = srgb(0xf1f3f5), srgb(0xff9a1a), srgb(0x16181b), srgb(0x25282d), srgb(0x2d6f9a), srgb(0xd9a583)
SKI, BOARD = srgb(0xffc21a), srgb(0x2d6f9a)
HIPZ, KNEEZ, ANKLEZ, SOLEZ = 0.88, 0.50, 0.14, 0.05
SHZ, ELZ, WRZ = 1.40, 1.11, 0.85
LEGX, SHX = 0.105, 0.215


def leg(sx):
    x = sx * LEGX
    thigh = loft('thigh', [(x, 0, 0.93, .05, .06), (x, 0, 0.9, .085, .095), (x, 0, 0.8, .09, .1), (x, 0, 0.66, .082, .088), (x, .005, 0.54, .072, .076), (x, .005, 0.47, .066, .07), (x, .005, 0.44, .04, .045)])
    paint(thigh, PANTS, 0.86, 0, 1.0)
    shin = loft('shin', [(x, .005, 0.56, .045, .05), (x, .005, 0.53, .068, .072), (x, .005, 0.45, .066, .074), (x, 0, 0.32, .062, .07), (x, 0, 0.22, .068, .076), (x, 0, 0.17, .074, .082), (x, 0, 0.165, .05, .06)])
    paint(shin, PANTS, 0.86, 0, 1.0)
    paint(shin, tuple(c * 0.55 for c in PANTS), 0.8, mask=lambda c: c[:, 2] < 0.2)          # cuff / gaiter
    # Ski boot: shell, cuff, sole, buckles.
    shell = loft('shell', [(x, -.105, .105, .03, .035, 3), (x, -.09, .11, .05, .055, 3), (x, 0, .115, .056, .062, 3), (x, .1, .105, .056, .052, 3), (x, .17, .095, .05, .042, 3), (x, .2, .09, .03, .028, 3)], k=10, axis='y')
    cuff = loft('cuff', [(x, -.02, .13, .05, .06), (x, -.01, .18, .062, .072, 3), (x, .005, .26, .06, .068, 3), (x, .01, .3, .058, .064, 3), (x, .01, .305, .04, .045)], k=10)
    sole = box('sole', (.108, .31, .028), (x, .045, SOLEZ + .014), bevel=.008)
    parts = [shell, cuff]
    for o in parts: paint(o, BOOT, 0.38, 0, 0)
    paint(sole, (0.01, 0.01, 0.012), 0.7)
    for i, (by, bz) in enumerate(((.09, .125), (.0, .2), (.0, .27))):
        b = box('buckle', (.012, .06 if i else .05, .016), (x + sx * (.06 if i else .055), by, bz), bevel=.003)
        paint(b, srgb(0xffc21a), 0.3, 0.9); parts.append(b)
    boot = join(parts + [sole], 'boot'); shade(boot)
    return thigh, shin, boot


def arm(sx):
    x = sx * SHX
    up = loft('arm', [(x - sx * .02, 0, 1.44, .04, .045), (x, 0, 1.42, .062, .068), (x + sx * .005, 0, 1.33, .064, .068), (x + sx * .005, 0, 1.2, .056, .06), (x + sx * .005, 0, 1.1, .05, .054), (x + sx * .005, 0, 1.07, .03, .035)], k=10)
    paint(up, JACKET, 0.82, 0, 1.0)
    paint(up, JACKET2, mask=lambda c: c[:, 2] > 1.33)                                            # shoulder yoke
    fx = x + sx * .005
    fore = loft('forearm', [(fx, 0, 1.15, .035, .04), (fx, 0, 1.12, .052, .056), (fx, 0, 1.0, .05, .052), (fx, 0, .9, .044, .047), (fx, 0, .87, .048, .052), (fx, 0, .865, .03, .035)], k=10)
    paint(fore, JACKET, 0.82, 0, 1.0)
    paint(fore, tuple(c * 0.25 for c in JACKET), 0.7, mask=lambda c: c[:, 2] < 0.895)             # cuff
    hand = loft('hand', [(fx, 0, .875, .03, .035), (fx, .003, .85, .042, .05), (fx, .008, .8, .044, .054), (fx, .012, .755, .038, .048), (fx, .014, .73, .022, .03)], k=10)
    thumb = ball('thumb', .022, (fx - sx * .04, .03, .8), (1, 1, 1.5), 8, 6)
    hand = join([hand, freeze(thumb)], 'hand'); shade(hand)
    paint(hand, GLOVE, 0.62, 0, 0.6)
    return up, fore, hand


def torso():
    t = loft('torso', [(0, 0, .82, .1, .08), (0, 0, .835, .178, .128), (0, .0, .95, .172, .122), (0, .005, 1.1, .182, .128), (0, .012, 1.25, .2, .135),
                       (0, .008, 1.36, .21, .125), (0, 0, 1.43, .14, .105), (0, 0, 1.475, .082, .084), (0, 0, 1.535, .08, .084), (0, 0, 1.54, .05, .055)], k=14)
    subsurf(t, 1)
    paint(t, JACKET, 0.82, 0, 1.0)
    paint(t, JACKET2, mask=lambda c: c[:, 2] > 1.33)                                             # yoke and collar
    paint(t, (0.03, 0.03, 0.035), 0.45, 0.3, 0, mask=lambda c: (np.abs(c[:, 0]) < 0.018) & (c[:, 1] > 0.05) & (c[:, 2] > 0.86))  # zip
    pack = box('pack', (.25, .1, .36), (0, -.165, 1.2), bevel=.04, segs=3)
    paint(pack, PACK, 0.8, 0, 1.0)
    paint(pack, tuple(c * 0.5 for c in PACK), mask=lambda c: c[:, 2] < 1.1)
    straps = [box('strap', (.035, .17, .018), (sx * .1, -.04, 1.405), bevel=.005) for sx in (-1, 1)]
    for s_ in straps: paint(s_, (0.02, 0.02, 0.025), 0.8, 0, 0.5)
    pelvis = loft('pelvis', [(0, 0, .76, .08, .07), (0, 0, .8, .15, .11), (0, 0, .87, .172, .122), (0, 0, .93, .16, .115), (0, 0, .95, .08, .07)], k=12)
    paint(pelvis, PANTS, 0.86, 0, 1.0)
    return join([t, pack] + straps, 'torso'), pelvis


def head():
    hz = 1.63
    skull = ball('skull', .098, (0, .008, hz - .005), (.92, 1.0, 1.08), 14, 10); freeze(skull); paint(skull, SKIN, 0.6)
    nose = ball('nose', .018, (0, .105, hz - .03), (1, 1, 1.5), 6, 5); freeze(nose); paint(nose, SKIN, 0.6)
    gaiter = loft('gaiter', [(0, 0, 1.5, .06, .065), (0, .004, 1.52, .082, .088), (0, .012, 1.57, .088, .1), (0, .016, 1.6, .084, .1), (0, .01, 1.605, .06, .07)], k=12)
    paint(gaiter, (0.03, 0.035, 0.045), 0.9, 0, 1.0)
    # Helmet: a dome down to the brow, plus a back-and-ears piece that comes lower. Clean cut rims.
    dome = ball('helmet', .122, (0, -.004, hz + .012), (.97, 1.06, 1.0), 16, 12); freeze(dome)
    cut(dome, (0, 0, hz + .018), (0, 0, -1))
    back = ball('helmetb', .122, (0, -.004, hz + .012), (.97, 1.06, 1.0), 16, 12); freeze(back)
    cut(back, (0, 0, hz + .02), (0, 0, 1)); cut(back, (0, 0, hz - .075), (0, 0, -1)); cut(back, (0, .012, hz - .03), (0, 1, 0.25))
    h = join([dome, back], 'helmet')
    sol = h.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = .012; sol.offset = 1; apply_mods(h)
    paint(h, HELMET, 0.28)
    paint(h, srgb(0x1f8a7a), 0.28, mask=lambda c: np.abs(c[:, 0]) < 0.03)                           # centre stripe
    # Goggles: a mirrored lens band, a dark frame behind it, and the strap round the helmet.
    def band(name, r, half, y_min, thick):
        o = ball(name, r, (0, .012, hz - .004), (.95, 1.0, 1.0), 24, 16); freeze(o)
        cut(o, (0, 0, hz - .004 + half), (0, 0, 1)); cut(o, (0, 0, hz - .004 - half), (0, 0, -1)); cut(o, (0, y_min, 0), (0, -1, 0))
        sol = o.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = thick; sol.offset = 1; apply_mods(o)
        return o
    lens = band('lens', .108, .032, .05, .006); paint(lens, LENS, 0.12, 0.85)
    frame = band('frame', .105, .044, .035, .006); paint(frame, (0.015, 0.015, 0.018), 0.5)
    ks = 20; SV, SF = [], []
    for j in range(ks + 1):                                                                        # strap: a flat band round the back
        a_ = math.radians(170 + j / ks * 200)
        x_, y_ = math.cos(a_) * .128 * .97, math.sin(a_) * .128 * 1.06 - .004
        SV += [(x_, y_, hz - .018), (x_, y_, hz + .016)]
    for j in range(ks):
        SF.append((j * 2, j * 2 + 2, j * 2 + 3, j * 2 + 1))
    strap = mesh_obj('strap', SV, SF)
    sol = strap.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = .004; apply_mods(strap)
    paint(strap, (0.02, 0.02, 0.025), 0.8, 0, 0.6)
    o = join([skull, nose, gaiter, h, lens, frame, strap], 'head'); shade(o)
    return o


def ski():
    """One ski, binding at the origin, tip toward +Y."""
    n = 16; V, F = [], []
    for i in range(n + 1):
        t = i / n; y = -0.82 + t * 1.75
        w = 0.058 - 0.014 * math.sin(t * math.pi) + (0.004 if t > 0.5 else 0)      # sidecut
        if t > 0.94: w *= 1 - ((t - 0.94) / 0.06) ** 2 * 0.75
        if t < 0.03: w *= 0.8
        z = 0.012 + (0.11 * ((t - 0.88) / 0.12) ** 2 if t > 0.88 else 0) + (0.02 * ((0.05 - t) / 0.05) ** 2 if t < 0.05 else 0)
        th = 0.012 + 0.012 * math.sin(min(1, t * 1.1) * math.pi)
        V += [(-w, y, z), (w, y, z), (w, y, z + th), (-w, y, z + th)]
    for i in range(n):
        a = i * 4
        for j in range(4):
            F.append((a + j, a + (j + 1) % 4, a + 4 + (j + 1) % 4, a + 4 + j))
    F += [(3, 2, 1, 0), (n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3)]
    o = mesh_obj('ski', V, F, smooth=False); fix_normals(o)
    paint(o, SKI, 0.35)
    paint(o, (0.02, 0.02, 0.025), 0.5, mask=lambda c: (c[:, 2] < 0.02))                             # base
    paint(o, srgb(0xe8442e), 0.35, mask=lambda c: (c[:, 1] > 0.45) & (c[:, 2] > 0.02))              # tip graphic
    toe = box('toe', (.07, .09, .035), (0, .2, .052), bevel=.008); heel = box('heel', (.075, .1, .05), (0, -.12, .06), bevel=.01)
    plate = box('plate', (.062, .42, .012), (0, .04, .04))
    for b in (toe, heel, plate): paint(b, (0.03, 0.03, 0.035), 0.45, 0.2)
    return join([o, toe, heel, plate], 'ski')


def pole():
    """Grip at the origin, tip 1.12 m down."""
    shaft = cyl('shaft', .008, (0, 0, -0.02), (0, 0, -1.1), 6, r2=.005); paint(freeze(shaft), (0.55, 0.57, 0.6), 0.3, 1.0)
    grip = loft('grip', [(0, 0, .06, .01, .012), (0, 0, .05, .018, .02), (0, 0, -.02, .015, .017), (0, 0, -.08, .013, .014), (0, 0, -.085, .008, .008)], k=8)
    paint(grip, (0.02, 0.02, 0.025), 0.7)
    bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=.045, radius2=.012, depth=.02, location=(0, 0, -1.04))
    basket = bpy.context.object; paint(freeze(basket), (0.03, 0.03, 0.035), 0.6)
    tip = cyl('tip', .005, (0, 0, -1.08), (0, 0, -1.12), 5, r2=.001); paint(freeze(tip), (0.4, 0.4, 0.42), 0.3, 1.0)
    return join([shaft, grip, basket, tip], 'pole')


def board():
    """Snowboard along Y, centred, twin tip."""
    n = 20; V, F = [], []
    for i in range(n + 1):
        t = i / n; y = -0.77 + t * 1.54; e = abs(t - 0.5) * 2
        w = 0.15 - 0.022 * math.sin(t * math.pi)
        if e > 0.82: w *= math.sqrt(max(0.0, 1 - ((e - 0.82) / 0.18) ** 2)) * 0.98 + 0.02
        z = 0.012 + (0.075 * ((e - 0.78) / 0.22) ** 2 if e > 0.78 else 0)
        V += [(-w, y, z), (w, y, z), (w, y, z + 0.014), (-w, y, z + 0.014)]
    for i in range(n):
        a = i * 4
        for j in range(4):
            F.append((a + j, a + (j + 1) % 4, a + 4 + (j + 1) % 4, a + 4 + j))
    F += [(3, 2, 1, 0), (n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3)]
    o = mesh_obj('board', V, F, smooth=False); fix_normals(o)
    paint(o, BOARD, 0.32)
    paint(o, (0.02, 0.02, 0.025), 0.5, mask=lambda c: c[:, 2] < 0.02)
    paint(o, srgb(0xffc21a), 0.32, mask=lambda c: (np.abs(c[:, 1]) < 0.09) & (c[:, 2] > 0.02))
    paint(o, srgb(0xf1f3f5), 0.32, mask=lambda c: (np.abs(np.abs(c[:, 1]) - 0.5) < 0.05) & (c[:, 2] > 0.02))
    parts = [o]
    for sy in (-1, 1):                                                                             # bindings
        base = box('bind', (.24, .12, .02), (0, sy * .26, .036), bevel=.006)
        back = box('hiback', (.03, .1, .16), (-.1, sy * .26, .11), bevel=.01)
        st = box('bstrap', (.2, .035, .012), (.0, sy * .26 + .0, .1), bevel=.004)
        for b in (base, back, st): paint(b, (0.03, 0.03, 0.035), 0.5, 0.1); parts.append(b)
    return join(parts, 'board')


def main():
    reset()
    src = painted_material()
    tor, pelvis = torso(); hd = head()
    limbs = {}
    for sx, tag in ((-1, 'L'), (1, 'R')):
        th, sh, bt = leg(sx); up, fo, ha = arm(sx)
        limbs[tag] = dict(thigh=th, shin=sh, boot=bt, arm=up, forearm=fo, hand=ha)
    sk = ski(); pl = pole(); bd = board()
    meshes = [tor, pelvis, hd, sk, pl, bd] + [o for d in limbs.values() for o in d.values()]
    for o in meshes:
        shade(o, o.name not in ('ski', 'board')); o.data.materials.clear(); o.data.materials.append(src)
    # Pivots at the joints, then the hierarchy.
    hips = empty('hips', (0, 0, HIPZ)); upper = empty('upper', (0, 0, HIPZ))
    set_origin(pelvis, (0, 0, HIPZ)); pelvis.name = 'pelvis'; parent(pelvis, hips)
    set_origin(tor, (0, 0, HIPZ)); tor.name = 'torso'; parent(upper, hips); parent(tor, upper)
    set_origin(hd, (0, 0, 1.5)); hd.name = 'head'; parent(hd, upper)
    for tag, sx in (('L', -1), ('R', 1)):
        d = limbs[tag]
        set_origin(d['thigh'], (sx * LEGX, 0, HIPZ)); set_origin(d['shin'], (sx * LEGX, .005, KNEEZ)); set_origin(d['boot'], (sx * LEGX, 0, ANKLEZ))
        set_origin(d['arm'], (sx * SHX, 0, SHZ)); set_origin(d['forearm'], (sx * (SHX + .005), 0, ELZ)); set_origin(d['hand'], (sx * (SHX + .005), 0, WRZ))
        for k_, o in d.items(): o.name = k_ + tag; o.data.name = k_ + tag
        parent(d['thigh'], hips); parent(d['shin'], d['thigh']); parent(d['boot'], d['shin'])
        parent(d['arm'], upper); parent(d['forearm'], d['arm']); parent(d['hand'], d['forearm'])
    rider = empty('rider'); parent(hips, rider)
    finish(meshes, 'rider', 1024, ao=0.45)
    if '--preview' in sys.argv:
        sk.location = (LEGX + .02, 0, 0); pl.location = (.5, 0, 1.15); bd.location = (1.2, 0, 0)
        sk2 = sk.copy(); link(sk2); sk2.location = (-LEGX - .02, 0, 0)
        body = [o for o in meshes if o not in (pl, bd)] + [sk2]
        sheet(os.path.join(TMP, 'pv_rider.png'), [body, [hd], [bd, pl]], az=(30, 150, 250), res=520, el=10)
        bpy.data.objects.remove(sk2, do_unlink=True)
        sk.location = (0, 0, 0); pl.location = (0, 0, 0); bd.location = (0, 0, 0)
    export_glb('rider', meshes + [hips, upper, rider], quality=88)

main()
