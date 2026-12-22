"""The Grand Closing's Doorbuster and Liquidator, third edition: rebuilt from nothing (they replace the ones in
mon_bosses_c.py: this module is loaded after it). Kit: monlib.py + monlib_d.py.

The Doorbuster is a crowd. Twenty-odd shoppers have been pushing at the same shop door since Thursday, and at some
point they became one animal: a gorilla of coats and elbows whose head is the door itself. The shutter drum over the
lintel has unrolled into two ram's horns, the shutter is half up, and inside it more shoppers are still trying to get
out. Gran rides on top. She was first in line and she would like everyone to know it.

The Liquidator sells shops. He rises out of a pool of black and red (he liquidates, and he is liquid), in a judge's wig made of
till rolls, with a gavel that has an axe on the other side. In his left hand is lot 1: a little shop with the lights still
on, and he is asking for bids. The signs of the shops he has closed hang from his chest.
"""
import math, random
from monlib import *
import monlib
from monlib_d import *
from monlib_d import _eul

rad = math.radians
X = Vector((1, 0, 0)); Y = Vector((0, 1, 0)); Z = Vector((0, 0, 1))


def stand(o, up, face):
    """Frame at o whose z is up and whose -y looks along face."""
    z = V(up).normalized(); y = -V(face); y = (y - z * y.dot(z)).normalized(); x = y.cross(z)
    return Fr(o, Matrix((x, y, z)).transposed())


# ------------------------------------------------------------------ a shopper

def sleeve(m, a, b, r0, r1, col, bone, n=5, mat='srfw_cloth', fold=.62):
    """One stretch of a sleeve: full in the middle, creased dark where it bends."""
    a, b = V(a), V(b); L = (b - a).length; dk = dark(col, fold)
    rings(m, a, b - a, [(r0 * .86, -.04 * L), (r0 * 1.08, .2 * L), (r0 * .5 + r1 * .56, .72 * L), (r1 * .92, L * 1.03)], [dk, col, dk], col, bone, n=n, mat=mat, thr=80, cap=False)


def shopper(m, f, s, bone, coat, skin, hat, eye, hands=(None, None), look=0, turn=0, trim=None, hair='beanie', legs=None, pants=None, shoes=None, scarf=None, elbow=(0.2, 0.2), shout=1.0, cut='coat', n=7, tilt=0, CL='srfw_cloth', SK='srfw_skin'):
    """One body of the crowd in frame f (origin at the pelvis, z up its spine, looking along -y); s = pelvis to crown in
    metres. hands: world points the hands hold. legs: world points of the feet. cut: coat, puffer (quilted) or jumper."""
    dk = dark(coat, 0.55); hi = light(coat, .1); trim = trim or dk; p = lambda x, y, z: f.p(x * s, y * s, z * s)
    if cut == 'puffer':
        prof = [(.18, -.07), (.235, .0), (.215, .035), (.255, .1), (.215, .165), (.262, .235), (.22, .305), (.272, .385), (.225, .455), (.235, .53), (.15, .63), (.1, .68)]; cols = [trim, dk, coat, dk, coat, dk, hi, dk, hi, coat, trim]
    elif cut == 'jumper':
        prof = [(.17, -.06), (.22, .0), (.215, .06), (.2, .1), (.21, .24), (.225, .34), (.24, .46), (.2, .6), (.09, .68)]; cols = [dk, trim, dk, coat, trim, coat, hi, dk]
    else:
        prof = [(.17, -.12), (.245, -.06), (.24, .02), (.195, .13), (.2, .18), (.225, .32), (.245, .46), (.2, .6), (.09, .68)]; cols = [dk, trim, coat, C('#241d24'), coat, hi, hi, dk]
    rings(m, f.o, f.d(0, 0, 1), [(a * s, b * s) for a, b in prof], cols, coat, bone, n=n, mat=CL, x=f.d(1, 0, 0), sq=0.76, thr=75, cap=False)
    fr = .205 * s                                                          # the front: a zip, a pull, two pockets
    flat(m, f, [([(-.02 * s, .0), (.02 * s, .0), (.02 * s, .54 * s), (-.02 * s, .54 * s)], trim), ([(-.006 * s, .02 * s), (.006 * s, .02 * s), (.006 * s, .5 * s), (-.006 * s, .5 * s)], C('#2a2228'))] + [([(x_ - .045 * s, .15 * s), (x_ + .045 * s, .165 * s), (x_ + .045 * s, .19 * s), (x_ - .045 * s, .175 * s)], dk) for x_ in (-.09 * s, .09 * s)], trim, bone, CL, fr)
    h = Fr(p(0, -.05, .82), f.r((look, tilt, turn))); q = lambda x, y, z: h.p(x * s, y * s, z * s)
    m.cyl(p(0, 0, .6), h.o, .075 * s, dark(skin, .75), bone, n=6, mat=SK)
    m.ell(h.o, (.15 * s, .155 * s, .178 * s), skin, bone, rot=h.R, fuse=None, mat=SK)
    m.cone(q(0, -.12, .035), q(0, -.2, -.03), .022 * s, .036 * s, light(skin, .15), bone, n=5, mat=SK, thr=100)
    m.ell(q(0, -.132, -.09), (.058 * s, .03 * s, .056 * s * shout), C('#1a0d10'), bone, rot=h.R, fuse=None, mat=SK, sub=1)
    for k in (1, -1):                                                      # white all round: they have been up since Thursday
        e = Fr(q(.062 * k, -.138, .036), h.r((-10, 0, 24 * k))); ri = [(math.sin(math.tau * j / 6) * .042 * s, math.cos(math.tau * j / 6) * .044 * s) for j in range(6)]
        flat(m, e, [(ri, C('#efe8da')), ([(x_ * 1.35, z_ * .5 + .058 * s) for x_, z_ in ri[:2] + ri[4:]], C('#3a2a22'))], skin, bone, SK, .004 * s); flat(m, e, [([(x_ * .38 - .006 * k * s, z_ * .4) for x_, z_ in ri[::2]] + [], C('#120c12')), ([(-x_ * .38 - .006 * k * s, -z_ * .4) for x_, z_ in ri[::2]], C('#120c12'))], skin, bone, SK, .009 * s)
    up = h.d(0, 0.12, 1)
    if hair == 'beanie':
        rings(m, q(0, .012, .055), up, [(.165 * s, -.02 * s), (.186 * s, .01 * s), (.18 * s, .06 * s), (.162 * s, .065 * s), (.14 * s, .135 * s), (.05 * s, .18 * s), (0, .185 * s)], [trim, trim, trim, hat, hat, hat], hat, bone, n=max(7, n - 1), mat=CL, thr=60, cap=False)
        m.ell(q(0, .035, .265), .06 * s, trim, bone, fuse=None, mat=CL, sub=1)
    elif hair == 'cap':
        rings(m, q(0, .012, .055), up, [(.166 * s, 0), (.168 * s, .05 * s), (.13 * s, .12 * s), (0, .145 * s)], None, hat, bone, n=7, mat=CL, thr=60, cap=False)
        m.box(q(0, -.21, .065), (.22 * s, .18 * s, .024 * s), trim, bone, rot=h.r((8, 0, 0)), bevel=.01 * s, mat=CL)
    elif hair == 'hood':
        rings(m, q(0, -.03, .0), h.d(0, 1, 0.1), [(.19 * s, -.1 * s), (.235 * s, -.07 * s), (.225 * s, -.01 * s), (.215 * s, .06 * s), (.17 * s, .16 * s), (.05 * s, .22 * s), (0, .22 * s)], [trim, trim, coat, coat, dk, coat], coat, bone, n=10, mat=CL, x=h.d(1, 0, 0), thr=60, cap=False)
    else:                                                                  # hair, with or without a bun
        m.ell(q(0, .04, .055), (.176 * s, .162 * s, .168 * s), hat, bone, rot=h.R, fuse=None, mat=CL)
        if hair == 'bun':
            m.ell(q(0, .07, .235), .09 * s, hat, bone, fuse=None, mat=CL, sub=2)
        else:
            m.ell(q(0, .12, -.08), (.15 * s, .08 * s, .17 * s), dark(hat, .8), bone, rot=h.R, fuse=None, mat=CL, sub=1)
    if scarf:
        m.torus(p(0, -.02, .64), .128 * s, .055 * s, scarf, bone, rot=f.R, n=9, m=4, mat=CL)
        m.box(p(.09, -.215, .46), (.09 * s, .03 * s, .32 * s), scarf, bone, rot=f.r((4, 8, 0)), mat=CL)
    for k, w in zip((1, -1), hands):
        if w is None:
            continue
        a = p(.2 * k, 0, .54); w = V(w); mid = a.lerp(w, .5) + f.d(k, 0.1, -.5).normalized() * elbow[0 if k > 0 else 1] * s; d = (w - mid).normalized()
        sleeve(m, a, mid, .1 * s, .082 * s, coat, bone, mat=CL); sleeve(m, mid, w - d * .075 * s, .084 * s, .06 * s, coat, bone, mat=CL)
        rings(m, w - d * .1 * s, d, [(.06 * s, -.005 * s), (.08 * s, .005 * s), (.074 * s, .055 * s)], None, trim, bone, n=6, mat=CL)
        hand(m, w, d, f.d(k, 0, 0), .115 * s, skin, bone, SK)
    for k, w in zip((1, -1), legs or ()):
        a = p(.11 * k, 0, -.02); w = V(w); mid = a.lerp(w, .5) + f.d(0, -.16 * s, 0.05 * s); e = w + V((0, 0, .1 * s))
        sleeve(m, a, mid, .13 * s, .11 * s, pants, bone, mat=CL); sleeve(m, mid, e, .11 * s, .085 * s, pants, bone, mat=CL)
        shoe(m, w, f.d(0, -1, 0), s, shoes or C('#2a2228'), bone)


def hand(m, w, d, side, r, col, bone, mat='srfw_skin', curl=0.35, spread=1.0):
    """A gripping hand: a palm and three fat fingers and a thumb."""
    B = basis(d, side); m.ell(w, (r * .55, r * .36, r * .6), col, bone, rot=B, fuse=None, mat=mat, sub=1)
    for k in range(3):
        o = V(w) + B @ V(((k - 1) * r * .36, 0, r * .4)); e = o + B @ V(((k - 1) * r * .22 * spread, -r * curl, r * .75))
        m.cone(o, e, r * .2, r * .11, col, bone, n=4, mat=mat, thr=100, cap=False)
    m.cone(V(w) + B @ V((r * .45, 0, 0)), V(w) + B @ V((r * .85, -r * .3, r * .42)), r * .2, r * .1, col, bone, n=4, mat=mat, thr=100, cap=False)


def shoe(m, w, toe, s, col, bone, mat='srfw_cloth'):
    y = -V((toe[0], toe[1], 0)).normalized(); R = Matrix((y.cross(Z), y, Z)).transposed(); w = V((w[0], w[1], 0))
    rbox(m, w + R @ V((0, -.07 * s, .065 * s)), (.17 * s, .34 * s, .11 * s), col, bone, rot=R, bevel=.035 * s, mat=mat)
    m.box(w + R @ V((0, -.08 * s, .02 * s)), (.185 * s, .37 * s, .04 * s), C('#e6dcc6'), bone, rot=R, mat=mat)


def bag(m, f, w, h, col, bone, words, ink, edge=None, mat='srfw_cloth'):
    """A paper carrier hanging from f.o, handle and all."""
    m.tube([f.p(-w * .22, 0, -.16), f.p(-w * .12, 0, -.02), f.p(w * .12, 0, -.02), f.p(w * .22, 0, -.16)], .012, dark(col, .5), bone, fuse=None, mat=mat, n=4, sub=1)
    rbox(m, f.p(0, 0, -.15 - h / 2), (w, w * .42, h), col, bone, rot=f.R, bevel=.012, mat=mat, fn=lambda v: V((v.x * (1 - .12 * v.z / h), v.y * (1 - .7 * v.z / h), v.z)))
    for r in (0, 180):
        q = Fr(f.p(0, 0, -.15 - h / 2), f.r((0, 0, r))); word(m, Fr(q.p(0, -w * .235, -h * .2), q.R), words, h * .42, ink, bone, edge, w=w * .8, mat=mat)


# ------------------------------------------------------------------ boss_doorbuster

@model('boss_doorbuster', tris=28000, size=4.1)
def boss_doorbuster(m):
    STL = C('#a9bac6'); STLD = C('#5b6975'); RED = C('#c8261d'); YEL = C('#f0b00e'); BLK = C('#1b181f'); WHT = C('#f0ebdf'); CREAM = C('#ead9b4'); AMB = C('#ffa62a'); FIRE = C('#ff7a1c'); GLASS = C('#7fb9c2'); KRAFT = C('#c2935a'); RUST = C('#7a3f22')
    TEAL = C('#1d8a8c'); PETR = C('#17606c'); AQUA = C('#49a8a0'); MUST = C('#dc9a2a'); BRICK = C('#b8402a'); ORNG = C('#d4602a'); WINE = C('#8e2a34'); NAVY = C('#33528c'); JEAN = C('#4a628c'); SLAT = C('#5c6f94'); OLIVE = C('#74843c'); PLUM = C('#7a3f78')
    MASS = C('#54404e'); SKN = [C(x) for x in ('#e8b090', '#c08256', '#94603c', '#f2caac', '#d69c70')]
    CL, PW, SK = 'srfw_cloth', 'srfw_paint_worn', 'srfw_skin'
    d_style(m, {'matte': CL}, low=0.22, ao=0.46)
    m.voxel = 0.075; m.fuse_share = 560

    # ---- bones
    SH = {1: V((1.05, 0.12, 2.3)), -1: V((-1.05, 0.12, 2.3))}; EL = {1: V((1.66, 0.1, 1.5)), -1: V((-1.66, 0.1, 1.5))}; HA = {1: V((1.46, -0.66, 0.78)), -1: V((-1.46, -0.66, 0.78))}
    HF = Fr((0, -1.08, 2.3), (-16, 0, 0)); K_ = 0.93; H = lambda x, y=0.0, z=0.0: HF.p(x * K_, y * K_, z * K_)
    m.bone('body', (0, 0.3, 1.1)); m.bone('chest', (0, 0.25, 1.6), 'body'); m.bone('head', (0, -0.45, 2.3), 'chest')
    m.bone('jaw', H(0, 0.05, -0.68), 'head'); m.bone('eyes', H(0, -0.25, 0.24), 'head'); m.bone('maw', H(0, 0.1, -0.4), 'head'); m.bone('shut', H(0, -0.15, -0.1), 'head')
    LG = {}
    for s, L in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + L, SH[s], 'chest'); m.bone('fore' + L, EL[s], 'arm' + L); m.bone('hand' + L, HA[s], 'fore' + L); m.bone('door' + L, EL[s].lerp(HA[s], 0.5), 'fore' + L)
        LG[s] = (V((0.5 * s, 0.35, 1.1)), V((0.66 * s, 0.12, 0.64)), V((0.62 * s, 0.32, 0.2)))
        m.bone('leg' + L, LG[s][0], 'body'); m.bone('shin' + L, LG[s][1], 'leg' + L); m.bone('foot' + L, LG[s][2], 'shin' + L); plant_ik(m, 'leg' + L, 'shin' + L, 'foot' + L)
        for b in ('arm', 'fore', 'leg', 'shin'):
            m.bone('m' + b + L, m.bones[b + L][0], b + L)
    m.bone('mbody', (0, 0.3, 1.1), 'body'); m.bone('mchest', (0, 0.25, 1.9), 'chest')

    # ---- the core: a warm dusk between them, never a hole
    m.ell((0, 0.3, 1.15), (0.62, 0.48, 0.42), MASS, 'mbody'); m.ell((0, 0.14, 1.72), (0.84, 0.6, 0.6), MASS, 'mchest'); m.ell((0, 0.36, 2.2), (0.86, 0.6, 0.52), MASS, 'mchest'); m.ell((0, -0.3, 2.2), (0.5, 0.45, 0.42), MASS, 'mchest')
    for s, L in ((1, 'L'), (-1, 'R')):
        m.cap(SH[s] + V((-0.2 * s, 0, 0.05)), EL[s], 0.38, 0.28, PETR, 'marm' + L); m.cap(EL[s], HA[s] + V((0, 0, .05)), 0.27, 0.22, PETR, 'mfore' + L)
        m.cap(LG[s][0], LG[s][1], 0.34, 0.28, dark(JEAN, .7), 'mleg' + L); m.cap(LG[s][1], LG[s][2], 0.26, 0.22, dark(JEAN, .7), 'mshin' + L)

    # the ones further in: backs, elbows and hats. Every one ends in a cuff and a hand
    rl = random.Random(4)

    def lump(o, n, up, bone, i, s, fam, hats, skins=True):
        n = V(n).normalized(); f = stand(V(o), V(up) + n * .16 + V((rl.uniform(-.35, .35), 0, 0)), n); c = fam[i % len(fam)]; h = hats[(i * 3 + 1) % len(hats)]; t = (CREAM, dark(c, .55), light(c, .3))[i % 3]; sk = dark(SKN[i % 5], .8); d_ = dark(c, .55)
        rings(m, f.o, f.d(0, 0, 1), [(.2 * s, -.12 * s), (.222 * s, -.04 * s), (.188 * s, .03 * s), (.226 * s, .16 * s), (.16 * s, .37 * s), (.08 * s, .44 * s)], [t, d_, c, c, d_], c, bone, n=7, mat=CL, x=f.d(1, 0, 0), sq=.78, thr=80, cap=False)
        q = f.p(rl.uniform(-.03, .03), .02, .5 * s); rings(m, q, f.d(rl.uniform(-.3, .3), .25, 1), [(.1 * s, -.1 * s), (.145 * s, -.02 * s), (.148 * s, .03 * s), (.12 * s, .1 * s), (0, .16 * s)], [sk, t, h, h], h, bone, n=7, mat=CL, thr=80, cap=False)
        for k in (1, -1):
            a = f.p(.19 * k * s, 0, .29 * s); b_ = f.p((.36 + .05 * (i % 2)) * k * s, -.03 * s, rl.uniform(.02, .3) * s); e = f.p(rl.uniform(.24, .46) * k * s, -.03, rl.uniform(.4, .62) * s if (i + k) % 3 else -.12 * s); d = (e - b_).normalized()
            m.cone(a, b_, .084 * s, .07 * s, c, bone, n=5, mat=CL, cap=False, thr=80); m.cone(b_, e, .072 * s, .054 * s, c, bone, n=5, mat=CL, cap=False, thr=80)
            rings(m, e - d * .03 * s, d, [(.055 * s, -.02 * s), (.07 * s, 0), (.064 * s, .045 * s)], None, t, bone, n=5, mat=CL, cap=False); m.ell(e + d * .055 * s, .058 * s, sk, bone, fuse=None, mat=SK, sub=1)

    def peer(o, n, bone, sk, hat, s=.3, k=.62):                              # a face in the crush, half in shadow
        f = stand(V(o), (0, 0, 1), n); c = dark(SKN[sk], k); m.ell(f.o, (.42 * s, .4 * s, .5 * s), c, bone, rot=f.R, fuse=None, mat=SK, sub=2)
        rings(m, f.p(0, .02, .12 * s), f.d(0, .15, 1), [(.45 * s, 0), (.46 * s, .14 * s), (.34 * s, .36 * s), (0, .46 * s)], None, dark(hat, .75), bone, n=7, mat=CL, thr=80, cap=False)
        flat(m, f, [([(-.12 * s, -.32 * s), (.12 * s, -.32 * s), (.1 * s, -.12 * s), (-.1 * s, -.12 * s)], C('#1a0d10'))] + [([(x_ - .09 * s, .0), (x_ + .09 * s, .0), (x_ + .07 * s, .13 * s), (x_ - .07 * s, .13 * s)], C('#e8dfd0')) for x_ in (-.17 * s, .17 * s)] + [([(x_ - .03 * s, .03 * s), (x_ + .03 * s, .03 * s), (x_ + .03 * s, .1 * s), (x_ - .03 * s, .1 * s)], C('#120c12')) for x_ in (-.17 * s, .17 * s)], c, bone, SK, .41 * s)
    RD = [dark(mix(c, MASS, .3), .9) for c in (BRICK, WINE, ORNG)]; TL = [dark(mix(c, MASS, .25), .9) for c in (TEAL, PETR, AQUA)]; JN = [dark(mix(c, MASS, .25), .9) for c in (JEAN, NAVY, SLAT)]
    HW = [MUST, CREAM, C('#5a3a2a'), RED]; HC = [MUST, WHT, ORNG, C('#4a3026')]
    i = 0
    for az, el, fam, z_ in ((-62, 48, TL, 1.3), (62, 48, TL, 1.3), (0, 58, RD, 1.35), (-58, 6, RD, 1.2), (58, 6, RD, 1.2), (-66, -34, RD, 1.15), (66, -34, RD, 1.15)):
        a, e = rad(az), rad(el); d = V((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))); i += 1
        lump(V((0, 0.34, 2.0)) + V((d.x * .86, d.y * .62, d.z * .72)), d, (0, -.4 if el > 40 else -.1, 1), 'mchest', i, z_, fam, HW if fam is RD else HC)
    for k in (-1, 1):
        a = rad(62 * k); d = V((math.sin(a), math.cos(a), 0)); i += 1; lump(V((0, .28, 0.95)) + V((d.x * .56, d.y * .46, 0)), d, (0, 0, 1), 'mbody', i, 1.05, JN, HC)
    for s, L in ((1, 'L'), (-1, 'R')):
        for a, b, bn, u, rr, z_, fam in ((SH[s], EL[s], 'marm', .3, .3, 1.25, TL), (SH[s], EL[s], 'marm', .85, .25, 1.05, TL), (EL[s], HA[s], 'mfore', .6, .2, .95, TL), (LG[s][0], LG[s][1], 'mleg', .6, .25, 1.0, JN)):
            d = V((0.45 * s, 1, 0.1)).normalized(); i += 1; lump(a.lerp(b, u) + d * rr, d, a - b, bn + L, i, z_, fam, HC)
    for o, n, bn, sk, h_ in (((.27, -.2, 1.12), (.35, -1, .1), 'mbody', 1, MUST), ((-.27, -.2, 1.14), (-.35, -1, .1), 'mbody', 4, TEAL), ((0, -.44, 1.64), (0, -1, -.1), 'mchest', 0, WINE), ((.36, -.36, 1.5), (.3, -1, 0), 'mchest', 2, CREAM), ((-.38, -.36, 1.5), (-.3, -1, 0), 'mchest', 3, NAVY), ((.62, -.36, 1.95), (.6, -1, 0), 'mchest', 1, ORNG), ((-.62, -.36, 1.95), (-.6, -1, 0), 'mchest', 0, OLIVE)):
        peer(o, n, bn, sk, h_)

    # ---- the crowd. (bone name, parent, frame, size, coat ...)
    crowd = {}

    def body(nm, par, f, s, coat, sk, hat, **k):
        m.bone(nm, f.o, par); crowd[nm] = f; shopper(m, f, s, nm, coat, SKN[sk % 5], hat, AMB, **k)
    # the front: pushing, faces to you. Warm coats under the sill, cold sleeves either side
    body('s0', 'chest', stand((0.02, -0.6, 0.72), (0.05, -0.2, 1), (0, -1, 0.1)), 0.8, MUST, 0, NAVY, hands=((0.42, -1.0, 1.52), (-0.4, -1.0, 1.52)), look=-18, trim=WHT, scarf=RED, cut='puffer', shout=1.3)
    body('s1', 'chest', stand((0.54, -0.46, 0.84), (0.2, -0.2, 1), (0.45, -1, 0.1)), 0.74, ORNG, 2, OLIVE, hands=((1.0, -0.72, 1.9), (0.62, -0.98, 1.5)), look=-20, trim=CREAM, hair='cap')
    body('s2', 'chest', stand((-0.54, -0.46, 0.84), (-0.2, -0.2, 1), (-0.45, -1, 0.1)), 0.74, BRICK, 3, C('#5a3420'), hands=((-0.62, -0.98, 1.5), (-1.0, -0.7, 1.9)), look=-18, trim=CREAM, hair='bun', scarf=MUST)
    # the ridge: up and over, red to the crown
    body('s5', 'chest', stand((0.56, 0.34, 2.6), (0.12, -0.3, 1), (0.25, -1, -0.1)), 0.76, WINE, 3, MUST, hands=((0.95, -0.4, 3.12), (0.36, -0.5, 3.16)), look=-14, trim=CREAM)
    body('s6', 'chest', stand((-0.56, 0.34, 2.6), (-0.12, -0.28, 1), (-0.25, -1, -0.1)), 0.76, ORNG, 1, C('#2b1d1a'), hands=((-0.38, -0.5, 3.16), (-1.02, 0.2, 3.5)), look=-14, turn=-10, trim=WHT, hair='hair', cut='jumper')
    # the back has its own front: four who have had enough of this queue
    b0 = stand((0.0, 1.0, 1.72), (0.0, 0.1, 1), (0, 1, 0.12)); w0 = (V((-0.62, 1.4, 2.86)), V((0.62, 1.4, 2.86)))
    body('s8', 'chest', b0, 0.98, RED, 0, C('#6b3a1e'), hands=w0, look=-6, trim=WHT, hair='bun', cut='puffer', shout=1.6, scarf=MUST, n=10, elbow=(.1, .1))
    for nm, w, c, wd in (('bgA', w0[0], KRAFT, 'DEAL'), ('bgB', w0[1], WHT, 'SALE')):
        m.bone(nm, w, 's8'); bag(m, Fr(w + V((0, .02, .0)), (0, 0, 180 + (14 if nm == 'bgA' else -14))), .44, .42, c, nm, wd, RED, None if c is WHT else WHT); dangle(m, [nm], w + V((0, 0, -.45)), freq=1.3, damp=.15, lim=60)
    f = stand((0.7, 0.86, 1.72), (0.12, -0.1, 1), (-0.3, -1, 0)); body('s7', 'chest', f, 0.84, WINE, 2, MUST, hands=((0.62, 0.45, 2.62), (1.12, 0.5, 2.5)), look=-22, trim=MUST)      # climbing, with a pack for the week
    rbox(m, f.p(0, .27, .3), (.46, .26, .56), OLIVE, 's7', rot=f.R, bevel=.06, mat=CL); rbox(m, f.p(0, .42, .2), (.34, .1, .26), dark(OLIVE, .75), 's7', rot=f.R, bevel=.035, mat=CL); rings(m, f.p(-.3, .26, .66), f.d(1, 0, 0), [(.05, -.005), (.1, 0), (.105, .3), (.1, .6), (.05, .605)], [CREAM, NAVY, NAVY, CREAM], NAVY, 's7', n=9, mat=CL)
    f = stand((-0.72, 0.88, 1.66), (-0.1, 0.05, 1), (-0.35, 1, 0.1)); w = V((-1.18, 1.62, 2.5)); body('s3', 'chest', f, 0.86, OLIVE, 4, CREAM, hands=(w, (-0.42, 1.28, 1.72)), look=-14, turn=8, trim=CREAM, hair='hood', shout=.5, n=9)                            # taking a picture of it
    ph = stand(w + V((0, .02, .1)), (0, 0, 1), f.o + V((0, 0, .7)) - w); rbox(m, ph.o, (.15, .03, .27), BLK, 's3', rot=ph.R, bevel=.012, mat=CL); rbox(m, ph.p(0, -.018, .0), (.12, .008, .22), C('#bfe6ff'), 's3', rot=ph.R, bevel=.002, mat=CL)
    m.bone('kick', (0.36, 1.0, 1.35), 'chest')                               # and one who went in head first
    for k, (kn, ft) in enumerate((((.3, 1.42, 1.5), (.24, 1.62, 1.16)), ((.62, 1.36, 1.22), (.84, 1.64, 1.36)))):
        b = 'kick%d' % k; a = V((.36 + .16 * k, .92, 1.34)); m.bone(b, a, 'kick'); kn, ft = V(kn), V(ft); sleeve(m, a, kn, .13, .1, MUST, b, n=7); sleeve(m, kn, ft, .1, .075, MUST, b, n=7); d = (ft - kn).normalized(); m.cyl(ft - d * .02, ft + d * .08, .055, WHT, b, n=6, mat=CL)
        B_ = stand(ft + d * .12, -d, (0, .3, 1) if k == 0 else (.3, 1, .6)); rbox(m, B_.p(0, -.07, 0), (.13, .28, .1), [RED, TEAL][k], b, rot=B_.R, bevel=.03, mat=CL); m.box(B_.p(0, -.08, -.055), (.145, .3, .03), WHT, b, rot=B_.R, mat=CL)
    body('s9', 'body', stand((-0.12, 0.8, 0.94), (0.0, 0.1, 1), (-0.05, 1, 0.1)), 0.7, NAVY, 4, TEAL, hands=((0.26, 1.16, 1.36), (-0.56, 1.1, 1.42)), look=-14, trim=CREAM, cut='jumper')
    # arms: teal from the shoulder to the fist, a face at every joint
    for s, L, c1, c2, c3, h1, h2 in ((1, 'L', TEAL, AQUA, PETR, MUST, RED), (-1, 'R', TEAL, PETR, AQUA, ORNG, CREAM)):
        d1 = (SH[s] - EL[s]).normalized(); d2 = (EL[s] - HA[s]).normalized()
        body('a0' + L, 'arm' + L, stand(EL[s].lerp(SH[s], 0.12) + V((0.24 * s, -0.02, 0.05)), d1 + V((0.25 * s, 0, 0.2)), (s, -0.35, 0.3)), 0.82, c1, 1 if s > 0 else 3, h1, hands=(SH[s] + V((0.24 * s, -0.5, -0.1)), SH[s] + V((0.25 * s, 0.45, 0.0)))[::s], look=-14, trim=WHT, hair='beanie' if s > 0 else 'cap', cut='puffer')
        body('a1' + L, 'arm' + L, stand(EL[s].lerp(SH[s], 0.05) + V((-0.02 * s, -0.3, 0.0)), d1 + V((0, -0.1, 0.1)), (0.25 * s, -1, 0.1)), 0.7, c2, 2 if s > 0 else 0, h2, hands=(SH[s] + V((0.1, -0.52, 0.0)), SH[s] + V((-0.28, -0.48, -0.1))), look=-14, hair='hair' if s > 0 else 'beanie', trim=CREAM)
        body('a2' + L, 'fore' + L, stand(HA[s].lerp(EL[s], 0.12) + V((-0.1 * s, -0.22, 0.08)), d2 + V((0, -0.3, 0)), (-0.55 * s, -1, 0.2)), 0.62, c3, 4 if s > 0 else 1, h1, hands=(EL[s] + V((0.12, -0.42, 0.1)), EL[s] + V((-0.22, -0.4, 0.0))), look=-10, hair='hood' if s > 0 else 'bun', trim=MUST)
    # legs: two columns of denim, standing on each other's feet
    for s, L, c1, c2 in ((1, 'L', NAVY, SLAT), (-1, 'R', SLAT, NAVY)):
        k = LG[s][1]
        body('l0' + L, 'shin' + L, stand(k + V((0.12 * s, -0.24, -0.02)), (0.05 * s, -0.12, 1), (0.3 * s, -1, 0.1)), 0.64, c1, 0 if s > 0 else 2, MUST if s > 0 else RED, hands=(k + V((0.32, -0.12, 0.66)), k + V((-0.3, -0.1, 0.62))), look=-16, trim=CREAM, hair='beanie' if s < 0 else 'hair', cut='puffer' if s > 0 else 'coat')
        rnd = random.Random(3 + s); a = LG[s][2]
        for i in range(6):                                                 # far too many feet
            an = math.tau * i / 6 + 0.2; o = V((a.x + 0.05 * s, a.y - 0.08, 0)) + V((math.sin(an) * 0.32, -math.cos(an) * 0.34, 0)); col = [BRICK, WHT, C('#3a3340'), TEAL, MUST, WINE, WHT, ORNG][(i + (s > 0) * 3) % 8]
            sleeve(m, V((a.x, a.y, 0.6)).lerp(o, .3), o + V((0, 0, 0.09)), 0.14, 0.09, [JEAN, NAVY, SLAT][i % 3], 'foot' + L, n=6)
            shoe(m, o, (math.sin(an) + rnd.uniform(-.4, .4), -math.cos(an) - 0.25, 0), 0.8, col, 'foot' + L)

    # ---- fists: two shopping baskets, worn as gloves
    for s, L in ((1, 'L'), (-1, 'R')):
        f = stand(HA[s] + V((0, -0.06, -0.36)), (0, 0.32, 1), (0.1 * s, -1, 0.0)); b = 'hand' + L; g = lambda c, sz, col=RED, r=(0, 0, 0), bv=0.0: rbox(m, f.p(*c), sz, col, b, rot=f.r(r), bevel=bv, mat=PW) if bv else m.box(f.p(*c), sz, col, b, rot=f.r(r), mat=PW)
        g((0, 0, -0.2), (0.62, 0.72, 0.09), dark(RED, .7), bv=0.03)
        m.box(f.p(0, 0, 0.0), (0.58, 0.68, 0.38), dark(RED, .34), b, rot=f.R, mat=PW)
        for z, w in ((-0.06, 0.02), (0.07, 0.05)):
            for c, sz in (((0.31 + w / 2, 0, z), (0.05, 0.74 + w, 0.05)), ((-0.31 - w / 2, 0, z), (0.05, 0.74 + w, 0.05)), ((0, -0.36 - w / 2, z), (0.66 + w, 0.05, 0.05))):
                g(c, sz)
        for c, sz in (((0.36, 0, 0.2), (0.1, 0.86, 0.11)), ((-0.36, 0, 0.2), (0.1, 0.86, 0.11)), ((0, -0.41, 0.2), (0.8, 0.1, 0.11)), ((0, 0.41, 0.2), (0.8, 0.1, 0.11))):
            g(c, sz, light(RED, .08), bv=0.03)
        for i in range(4):
            q = -0.27 + 0.18 * i; g((q, -0.35, 0), (0.06, 0.05, 0.36), r=(6, 0, 0)); g((0.31, q * 1.1, 0), (0.05, 0.06, 0.36), r=(0, 6, 0)); g((-0.31, q * 1.1, 0), (0.05, 0.06, 0.36), r=(0, -6, 0))
        m.tube([f.p(-0.36, -0.1, 0.22), f.p(-0.34, -0.5, 0.34), f.p(0, -0.6, 0.38), f.p(0.34, -0.5, 0.34), f.p(0.36, -0.1, 0.22)], 0.03, STL, b, fuse=None, mat=PW, n=6, sub=1)

    # ---- forearms: the doors they took with them
    for s, L in ((1, 'L'), (-1, 'R')):
        ax = (EL[s] - HA[s]).normalized(); f = stand(EL[s].lerp(HA[s], 0.42) + V((0.3 * s, 0.06, 0.12)), ax + V((0, 0, 0.35)), (s, -0.18, 0.5)); b = 'door' + L
        D = lambda c, sz, col, bv=0.02, mat=PW, r=(0, 0, 0): rbox(m, f.p(*c), sz, col, b, rot=f.r(r), bevel=bv, mat=mat)
        m.box(f.p(0, 0, 0), (0.92, 0.04, 1.4), GLASS, b, rot=f.R, mat=CL)
        for c, sz in (((0.46, 0, 0), (0.13, 0.13, 1.6)), ((-0.46, 0, 0), (0.13, 0.13, 1.6)), ((0, 0, 0.74), (0.86, 0.12, 0.13)), ((0, 0, -0.72), (0.86, 0.12, 0.2))):
            D(c, sz, STL, 0.025)
        D((0, -0.09, -0.12), (0.84, 0.06, 0.08), YEL, 0.025)
        flat(m, f, [([(-0.3, -0.5), (-0.16, -0.5), (0.24, 0.5), (0.1, 0.5)], C('#cfeaea')), ([(0.0, -0.5), (0.06, -0.5), (0.36, 0.26), (0.36, 0.4)], C('#cfeaea'))], WHT, b, CL, 0.024)
        sg = Fr(f.p(0, -0.05, 0.34), f.r((0, 7 * s, 0))); c_ = RED if s < 0 else C('#2d7a45')
        plate(m, sg, [(-0.36, -0.18), (0.36, -0.18), (0.36, 0.18), (-0.36, 0.18)], 0.03, WHT, b, 0.01, mat=PW, back=False); flat(m, sg, [[(-.33, -.15), (.33, -.15), (.33, .15), (-.33, .15)]], c_, b, CL, .034)
        word(m, Fr(sg.p(0, 0, -0.1), sg.R), 'PULL' if s < 0 else 'PUSH', 0.2, WHT, b, dark(c_, .45), lift=0.038, w=0.56)
        for x, z, n_ in ((0.24 * s, -0.4, 7),):                                # where a shoulder went in
            flat(m, f, [[(x + .02 * math.sin(a), z - .02 * math.cos(a)), (x + r * math.cos(a), z + r * math.sin(a)), (x - .02 * math.sin(a), z + .02 * math.cos(a))] for a, r in [(math.tau * i / n_ + .3 * math.sin(i * 5), 0.16 + 0.12 * (i % 3)) for i in range(n_)]], WHT, b, CL, 0.03)

    # ---- the head is the door
    hb = lambda c, sz, col, bone='head', r=(0, 0, 0), bv=0.03, mat=PW, **k: rbox(m, H(*c), tuple(q * K_ for q in sz), col, bone, rot=HF.r(r), bevel=bv, mat=mat, **k)
    hb((0, 0.34, 0.02), (1.62, 0.36, 1.5), STLD, bv=.04); hb((0, 0.13, 0.3), (1.4, 0.2, 0.86), STLD, bv=.02)
    for s in (1, -1):
        hb((0.8 * s, -0.04, 0.0), (0.22, 0.4, 1.56), STL, bv=0.04)
        for z in (-0.45, 0.05, 0.5):
            hb((0.8 * s, -0.25, z), (0.08, 0.04, 0.08), STLD, bv=0.012)
        hb((0.8 * s, -0.05, -0.72), (0.3, 0.46, 0.22), YEL, bv=0.04); haz(m, Fr(H(0.8 * s, -0.27, -0.72), HF.R), 0.28, 0.19, 'head', th=0.02, sw=0.09)
    # the sign sits back over the lintel: it never roofs the eyes
    hb((0, 0.14, 0.87), (1.56, 0.34, 0.36), RED, bv=0.05); hb((0, -0.04, 0.875), (1.42, 0.04, 0.29), BLK, bv=0.012)
    word(m, Fr(H(0, -0.062, 0.785), HF.R), 'OPEN 5 AM', 0.18, YEL, 'head', None, w=1.2, lift=.004, fat=.2)
    # eyes: two lit panes under a frown, and something in each that looks back
    for s in (1, -1):
        e = Fr(H(0.375 * s, -0.02, 0.22), HF.R); fr_ = [(.35 * s, -.27), (.35 * s, .4), (-.35 * s, .22), (-.35 * s, -.27)]; pane = [(.3 * s, -.13), (.3 * s, .34), (-.31 * s, .13), (-.31 * s, -.12), (-.2 * s, -.215), (.18 * s, -.215)]
        o_ = (lambda P_: P_ if s < 0 else P_)
        plate(m, e, fr_, 0.1, BLK, 'head', 0.02, mat=PW, back=False); plate(m, Fr(e.p(0, -0.1, 0), e.R), pane, 0.05, AMB, 'eyes', 0.015, mat='glow', back=False)
        pu = e.p(-.09 * s, -.16, -.02); m.ell(pu, (.135, .022, .165), C('#ff3d0c'), 'eyes', rot=HF.r((0, 10 * s, 0)), fuse=None, mat='glow', sub=2); m.ell(e.p(-.1 * s, -.175, -.02), (.062, .03, .115), C('#1a0806'), 'eyes', rot=HF.r((0, 10 * s, 0)), fuse=None, mat=CL, sub=2); m.ell(e.p(-.125 * s, -.2, .04), (.02, .012, .028), WHT, 'eyes', rot=HF.R, fuse=None, mat=CL, sub=1)
        for q, sz in (((.13 * s, -.158, .0), (.016, .012, .4)), ((0, -.158, .02), (.6, .012, .016))):
            m.box(e.p(*q), sz, BLK, 'head', rot=e.R, mat=PW)
        hb((0.4 * s, -0.2, 0.53), (0.86, 0.17, 0.17), STL, r=(0, 17 * -s, 0), bv=0.035); hb((0.4 * s, -0.285, 0.505), (0.8, 0.03, 0.06), YEL, r=(0, 17 * -s, 0), bv=0.01)
        hb((0.42 * s, -0.12, -0.05), (0.7, 0.13, 0.08), STL, r=(0, 6 * s, 0), bv=0.02)      # a bag under each eye
    hb((0, -0.15, 0.18), (0.13, 0.2, 0.62), STL, fn=lambda v: V((v.x * (1.35 - 1.1 * v.z), v.y * (1.2 - .9 * v.z), v.z)))
    # the mouth: lit from inside, and who is in it
    hb((0, 0.13, -0.42), (1.36, 0.04, 0.62), FIRE, 'maw', mat='lamp', bv=.01)
    for i, (x, z, hr, c_, sk) in enumerate(((-0.4, -0.42, 'beanie', TEAL, 0), (0.0, -0.46, 'hair', PLUM, 3), (0.4, -0.42, 'hood', MUST, 1))):
        m.bone('in%d' % i, H(x, 0.02, z - 0.3), 'head'); f = Fr(H(x, 0.02, z - 0.3), HF.r((4, x * -14, 0)))
        o = f.p(0, -.02, .33); q = Fr(o, HF.r((-6, 0, x * 30))); b = 'in%d' % i; hc = [RED, C('#3a2418'), MUST][i]
        rings(m, f.p(0, .02, 0), f.d(0, 0, 1), [(.13, 0), (.14, .16), (.05, .25)], None, c_, b, n=7, mat=CL, x=f.d(1, 0, 0), sq=.7, cap=False, thr=80); m.ell(o, (.1, .09, .12), SKN[sk], b, rot=q.R, fuse=None, mat=SK)
        rings(m, q.p(0, .01, .03), q.d(0, .12, 1), [(.112, 0), (.118, .03), (.09, .09), (0, .12)], [WHT if i == 0 else hc, hc, hc], hc, b, n=8, mat=CL, cap=False, thr=80); m.ell(q.p(0, -.082, -.055), (.042, .02, .046), C('#1a0d10'), b, rot=q.R, fuse=None, mat=SK, sub=1)
        for k in (1, -1):
            m.ell(q.p(.04 * k, -.082, .02), (.027, .014, .028), WHT, b, rot=q.R, fuse=None, mat=SK, sub=1); m.ell(q.p(.04 * k, -.096, .02), (.01, .008, .012), C('#120c12'), b, rot=q.R, fuse=None, mat=SK, sub=1)
    # hands over the sill: gripping it, out and down. None of them is ever higher than the mouth
    for i, (x0, x1, dx, c_, sk) in enumerate(((-0.52, -0.6, -.55, OLIVE, 1), (-0.2, -0.24, -.2, WINE, 4), (0.2, 0.24, .2, NAVY, 0), (0.52, 0.6, .55, TEAL, 2))):
        a, w = H(x0, 0.0, -0.44), H(x1, -0.37, -0.62); b = 'gr%d' % i; m.bone(b, a, 'head'); d = (w - a).normalized(); sleeve(m, a, w - d * .05, .075, .062, c_, b, n=7)
        rings(m, w - d * .07, d, [(.06, -.005), (.078, .0), (.076, .045), (.04, .05)], None, WHT, b, n=7, mat=CL); hand(m, w + d * .03 + HF.d(0, 0, -.02), HF.d(dx, -.35, -1), HF.d(1 if i % 2 else -1, 0, 0), .16, SKN[sk], b, SK, curl=-.1, spread=1.6)
    a, w = H(0.0, 0.05, -0.36), H(0.08, -0.8, -0.56); m.bone('gr4', a, 'head'); d = (w - a).normalized(); mid = a.lerp(w, .5) + V((0, 0, .06))      # and one that wants you personally
    sleeve(m, a, mid, .1, .09, RED, 'gr4', n=8); sleeve(m, mid, w, .09, .075, RED, 'gr4', n=8); rings(m, w - d * .04, d, [(.07, 0), (.095, .01), (.09, .06), (.05, .065)], None, WHT, 'gr4', n=8, mat=CL); hand(m, w + d * .07 + HF.d(0, 0, .1), HF.d(.12, -.45, 1), HF.d(1, 0, 0), .27, SKN[0], 'gr4', SK, curl=.42, spread=1.9)
    # the shutter, half up, torn, and bent into a snarl
    lift = lambda v: V((v.x, v.y - .05 * v.x * v.x, v.z + 0.1 * math.cos(v.x * 2.1) - 0.07))
    for i in range(2):
        hb((0, -0.05 - 0.02 * i, -0.1 - 0.065 * i), (1.38, 0.05, 0.082), STL if i % 2 else mix(STL, STLD, .5), 'shut', r=(-14, 0, 0), bv=0.016, seg=0.34, fn=lift)
    hb((0, -0.1, -0.235), (1.38, 0.09, 0.075), YEL, 'shut', r=(-10, 0, 0), bv=0.02, seg=0.34, fn=lift)
    for i, x in enumerate((-.56, -.36, -.13, .12, .35, .56)):                  # torn slat ends: the upper teeth
        z = -.265 + .1 * math.cos(x * 2) - .07; l_ = (.17, .1, .18, .12, .17, .11)[i]; plate(m, Fr(H(x, -.08, z), HF.r((0, (i % 3 - 1) * 8, 0))), [(-.075, 0), (-.02 + .03 * (i % 2), -l_), (.075, 0)], .025, STL, 'shut', .006, mat=PW)
    # the sill for a jaw, floor bolts for teeth
    hb((0, -0.09, -0.78), (1.3, 0.42, 0.17), STL, 'jaw', bv=0.04); haz(m, Fr(H(0, -0.3, -0.78), HF.R), 1.2, 0.145, 'jaw', th=0.022, sw=0.11)
    for i in range(5):
        x = -0.4 + 0.2 * i; L_ = (0.16, 0.11, 0.18, .1, .15)[i]; rings(m, H(x, -0.2, -0.71), HF.d((i % 2 - .5) * .25, -0.1, 1), [(0.05, 0), (0.05, L_ * .7), (0.012, L_)], [STL, WHT], STL, 'jaw', n=7, mat=PW)
    # the drum it rolls up on: slats, lapped
    DR = [(0.0, 0), (0.22, 0)]; Dc = [STLD]
    for i in range(9):
        z = 2.0 * i / 9; DR += [(.27, z + .01), (.232, z + 2.0 / 9 - .005)]; Dc += [RUST, STL if i % 2 else mix(STL, STLD, .4)]
    rings(m, H(-1.0, 0.32, 0.98), HF.d(1, 0, 0), DR + [(0.0, 2.005)], Dc + [STLD], STL, 'head', n=12, mat=PW, thr=35, x=HF.d(0, 0, 1), cap=False)

    # ---- the horns it unrolled into: slats lapped like shingle, wound tight, torn to a point, and aimed at you
    for s, L in ((1, 'L'), (-1, 'R')):
        m.bone('horn' + L, H(0.9 * s, 0.3, 1.0), 'head'); N = 21

        yw = rad(68); F_ = Vector((s * math.sin(yw), -math.cos(yw), 0)); A_ = Vector((-s * math.cos(yw), -math.sin(yw), 0)); cc = Vector((1.06 * s, .34, .28))      # like a bighorn's: up, out, down and round, and the last of it comes forward past the door

        def at(u):
            a = rad(-6 + 300 * u ** .92); r_ = .6 * (1 - u) ** .8 + .15; go = ease(seg(u, .5, 1))
            return cc + F_ * (r_ * math.sin(a) * 1.04 + .66 * go) + Vector((0, 0, r_ * math.cos(a) - .16 * go)) + A_ * (.2 * u + .8 * go)
        vs, fs, fc = [], [], []
        sec = lambda W, T: [(-W / 2, -T * .22), (-W / 2, T * .28), (-W * .36, T / 2), (W * .36, T / 2), (W / 2, T * .28), (W / 2, -T * .22), (W * .3, -T / 2), (-W * .3, -T / 2)]
        for i in range(N):
            tip = i > N - 6; c = (YEL if i % 2 else BLK) if tip else (STL, mix(STL, STLD, .45), light(STL, .12), mix(STL, STLD, .25))[i % 4]; ed_ = RUST if tip else YEL; cen = []
            for q in range(2):
                u = (i + q) / N; p = at(min(1, u)); tn = (at(min(1, u + .012)) - at(max(0, u - .012))).normalized(); k = (1 - u) ** .85
                W = (.5 * k + .06) * (1.1 if q == 0 else .93) * (1.05 if i % 5 == 2 else 1); T = (.46 * k + .05) * (1.13 if q == 0 else .9)
                if i == N - 1 and q == 1:
                    W, T = .012, .012; p = p + tn * .1
                cx = (A_ - tn * A_.dot(tn)).normalized(); rd = tn.cross(cx).normalized() * (1 if s < 0 else -1)
                cen.append(H(*p)); vs += [H(*(p + cx * x_ + rd * y_)) for x_, y_ in sec(W, T)]
            o = 16 * i
            for k in range(8):
                j = (k + 1) % 8; qd = [o + k, o + j, o + 8 + j, o + 8 + k]; mid = sum((vs[x_] for x_ in qd), Vector()) / 4
                if (vs[qd[1]] - vs[qd[0]]).cross(vs[qd[2]] - vs[qd[0]]).dot(mid - (cen[0] + cen[1]) / 2) < 0:
                    qd.reverse()
                fs.append(qd); fc.append({2: c, 1: ed_, 3: ed_, 0: dark(c, .8), 4: dark(c, .8)}.get(k, dark(c, .55)))
            cp = list(range(o, o + 8)); back = cen[0] - cen[1]
            if (vs[cp[1]] - vs[cp[0]]).cross(vs[cp[2]] - vs[cp[0]]).dot(back) < 0:
                cp.reverse()
            fs.append(cp); fc.append(RUST if i else STLD)
        push(m, vs, fs, STL, 'horn' + L, PW, 28, None, fc)
        for u, l_, r in ((.2, .2, 24), (.41, .16, -30), (.6, .13, 35)):      # slats that came out of their track
            p = at(u); tn = (at(u + .01) - at(u - .01)).normalized(); W = .52 * (1 - u) ** .85 + .06; q_ = p + A_ * (W / 2 + l_ * .25); m.box(H(*q_), (l_, .085, .02), STL, 'horn' + L, rot=HF.R @ basis(tn.cross(A_), A_) @ Matrix.Rotation(rad(r), 3, 'Z'), mat=PW)

    # ---- the top of the pile: Gran, and a television
    LAV = C('#9a72bc'); GF = stand((0.02, 0.36, 3.02), (0, -0.12, 1), (0.06, -1, 0.1)); m.bone('gran', GF.o, 'chest')
    shopper(m, GF, 0.76, 'gran', LAV, SKN[3], C('#efeaf0'), AMB, hands=(None, None), look=-4, trim=CREAM, hair='bun', shout=1.5, scarf=WHT)
    g = lambda x, y, z: GF.p(x * .76, y * .76, z * .76)
    for k in (1, -1):                                                      # knees out, sensible shoes
        sleeve(m, g(.1 * k, -.02, .02), g(.24 * k, -.34, .06), .1, .085, C('#5c4a6e'), 'gran'); sleeve(m, g(.24 * k, -.34, .06), g(.26 * k, -.42, -.24), .085, .06, C('#5c4a6e'), 'gran'); rbox(m, g(.26 * k, -.5, -.28), (0.1, 0.22, 0.08), BLK, 'gran', rot=GF.R, bevel=0.025, mat=CL)
        m.torus(g(.062 * k, -.215, .855), 0.046, 0.009, YEL, 'gran', rot=GF.r((90, 0, 0)), n=8, m=3, mat=PW)
    a, w = g(-.2, 0, .54), g(-.3, -.78, .86); m.bone('point', a, 'gran'); mid = a.lerp(w, .5) + V((0, 0, -.05)); d = (w - mid).normalized()       # onward
    sleeve(m, a, mid, .074, .062, LAV, 'point'); sleeve(m, mid, w - d * .03, .062, .046, LAV, 'point'); rings(m, w - d * .05, d, [(.045, 0), (.058, .005), (.056, .035), (.03, .04)], None, CREAM, 'point', n=6, mat=CL); m.ell(w + d * .02, 0.05, SKN[3], 'point', fuse=None, mat=SK, sub=1); m.cone(w, w + d * 0.19, 0.024, 0.014, SKN[3], 'point', n=5, mat=SK)
    a, w = g(.2, 0, .54), g(.62, -.12, .98); m.bone('bag', a, 'gran'); mid = g(.46, 0, .6); d = (w - mid).normalized()
    sleeve(m, a, mid, .074, .062, LAV, 'bag'); sleeve(m, mid, w - d * .03, .062, .046, LAV, 'bag'); rings(m, w - d * .05, d, [(.045, 0), (.058, .005), (.056, .035), (.03, .04)], None, CREAM, 'bag', n=6, mat=CL); m.ell(w, 0.055, SKN[3], 'bag', fuse=None, mat=SK, sub=1)
    m.bone('purse', w, 'bag'); m.torus(w + V((0, 0, -0.1)), 0.1, 0.018, BLK, 'purse', rot=(90, 0, 60), n=9, m=3, mat=PW); rbox(m, w + V((0, 0, -0.33)), (0.4, 0.17, 0.28), RED, 'purse', rot=(0, 0, 60), bevel=0.05, mat=PW, fn=lambda v: V((v.x * (1 - .5 * v.z), v.y, v.z))); m.ell(w + V((-.07, -.05, -0.2)), 0.04, YEL, 'purse', fuse=None, mat=PW, sub=1)
    dangle(m, ['purse'], w + V((0, 0, -0.4)), freq=1.5, damp=0.15, lim=70)
    tk = Fr(g(0, -.215, .28), GF.r((-6, 0, 0))); plate(m, tk, [(-0.16, -0.1), (0.16, -0.1), (0.16, 0.1), (-0.16, 0.1)], 0.02, WHT, 'gran', 0.006, mat=CL, back=False); word(m, Fr(tk.p(0, 0, -.06), tk.R), '001', 0.12, RED, 'gran', lift=0.024, w=0.26)
    TV = Fr((-1.0, 0.24, 3.66), (-20, 8, -8)); m.bone('tv', TV.o, 's6')
    rbox(m, TV.o, (0.78, 0.15, 0.5), dark(KRAFT, .8), 'tv', rot=TV.R, bevel=0.02, mat=CL)
    for y, r in ((-0.075, 0), (0.075, 180)):
        q = Fr(TV.p(0, y, 0), TV.r((0, 0, r))); flat(m, q, [([(-.33, -.06), (.33, -.06), (.33, .21), (-.33, .21)], BLK), ([(-.3, -.035), (.3, -.035), (.3, .185), (-.3, .185)], C('#2f5a74'))], BLK, 'tv', CL, 0.006); flat(m, q, [([(-.3, -.035), (.3, -.035), (.3, .04), (.05, .1), (-.15, .03), (-.3, .07)], C('#386848'))], BLK, 'tv', CL, 0.011)
        word(m, Fr(q.p(0, 0, -.215), q.R), 'BIG TV', 0.125, C('#a01c16'), 'tv', None, w=.66, lift=.008, fat=.22)

    # ---- the impact: low, on the floor in front of it, clear of the face
    FX = V((0, -2.35, 0.12)); m.bone('hitfx', FX)
    for k in range(13):
        a = math.pi * k / 12; d = V((math.cos(a), -.25 - .75 * math.sin(a), 0.32 + .12 * (k % 2))).normalized()
        m.lathe([(0, 0), (0.075, 0.18), (0, 0.55 + 0.2 * (k % 3))], AMB, 'hitfx', base=FX + d * .45, axis=d, n=4, mat='glow')

    # ---- motion
    names = [n for n in crowd]; nofx = {'hitfx': P(s=0.02), 'gr4': P(s=0.02)}

    def level(p, want=0.0):
        """Keep the door upright whatever is carrying it: the face leans `want` degrees forward of its rest tilt (it
        rests 16 back, looking up at the high camera). The chest and body may bow; the door may not."""
        h = p.get('head') or P(); c = sum((p.get(b) or P())[3] for b in ('body', 'chest')); h = list(h); h[3] = want - c; p['head'] = h; return p

    def reach(s, to, k):
        """Swing a whole arm from rest so that its fist points along `to` from the shoulder, k of the way."""
        r0 = (HA[s] - SH[s]).normalized(); q = r0.rotation_difference(V(to).normalized()); e = _eul(Quaternion().slerp(q, k).to_matrix()); return P(rot=e)

    def mob(t, k=1.0, sp=1):                                               # nobody in here stands still
        out = {}
        for i, n in enumerate(names):
            q = 1 + (i * 7) % 3; o = i * 0.37; out[n] = P(rot=(3.2 * k * sn(sp * t, o), 2.6 * k * sn(sp * t, o + .3), 4.5 * k * sn(sp * t, o * 1.7 + .1 * q)))
        for i in range(3):
            out['in%d' % i] = P(loc=(0, -0.02 * k * abs(sn(sp * t, .3 * i)), 0.03 * k * sn(2 * sp * t, .33 * i)), rot=(5 * k * sn(sp * t, .3 * i), 7 * k * sn(sp * t, .2 + .3 * i), 0))
        for i in range(4):
            out['gr%d' % i] = P(rot=(2.5 * k * sn(2 * sp * t, .23 * i), 0, 3 * k * sn(sp * t, .31 * i)))
        for i in range(2):
            out['kick%d' % i] = P(rot=(18 * k ** .5 * sn(2 * sp * t, .5 * i), 0, 12 * sn(2 * sp * t, .5 * i + .2)))
        return out

    def gran(t, k=1.0):
        return {'gran': P(loc=(0, 0, .02 * k * sn(2 * t)), rot=(3 * k * sn(2 * t), 3 * sn(t), 5 * sn(t, .2))), 'point': P(rot=(8 * k * sn(2 * t, .2), 0, 8 * sn(t))), 'bag': P(rot=(9 * k * sn(2 * t, .4), 0, 0))}

    def idle(t):
        p = bump(t, .5, .6, .85); j = math.sin(t * 100) * p
        return level(merge(nofx, mob(t), gran(t), {'body': P(loc=(.03 * sn(t), 0, .025 * sn(2 * t)), rot=(1.5 * sn(2 * t, .1), 1.6 * sn(t), 0)), 'chest': P(rot=(1 + 2 * sn(2 * t, .15), 1.5 * sn(t, .1), 3 * sn(t, .05)), s=1 + .01 * sn(2 * t)),
                                             'head': P(rot=(0, 2 * sn(t, .3) + 1.2 * j, 9 * sn(t, .22))), 'jaw': P(rot=(3 + 3 * sn(2 * t, .6) + 9 * p, 0, 0)), 'shut': P(loc=(0, 0, .015 * sn(2 * t, .3) + .05 * p + .01 * j)), 'maw': P(s=1 + .03 * sn(3 * t)), 'eyes': P(s=1 + .015 * sn(2 * t)),
                                             'armR': P(rot=(3 * sn(2 * t, .2), 0, 0)), 'armL': P(rot=(3 * sn(2 * t, .45), 0, 0)), 'foreR': P(rot=(-3 * sn(2 * t, .2), 0, 0)), 'foreL': P(rot=(-3 * sn(2 * t, .45), 0, 0))}), 1.5 * sn(2 * t, .4) - 2 * p)
    m.clip('idle', 2.8, idle, True)

    def foot(ph):
        def mv(c, t):
            if c != 'move':
                return None
            u = (t + ph) % 1.0
            if u < .55:
                k = u / .55; return V((0, -.4 + .8 * k, 0)), (0, 0, 0)
            k = (u - .55) / .45; return V((0, .4 - .8 * ease(k), .3 * math.sin(math.pi * k))), (16 * math.sin(math.pi * k) * (2 * k - 1), 0, 0)
        return mv
    for _, q in m.d['post']:
        q['move'] = foot(0.0 if q['a'] == 'legL' else 0.5)

    def move(t):                                                           # a stampede on its knuckles, door up
        b = sn(2 * t, .1)
        return level(merge(nofx, mob(t, 2.0), gran(t, 2.5), {'body': P(loc=(.07 * sn(t, .05), 0, .06 * b - .05), rot=(8, 4 * sn(t, .05), 5 * sn(t, .3))), 'chest': P(rot=(7 + 2.5 * b, -3 * sn(t, .05), -9 * sn(t, .3))), 'head': P(loc=(0, -.06, .06), rot=(0, 0, 6 * sn(t, .3))), 'jaw': P(rot=(9 + 6 * b, 0, 0)), 'shut': P(loc=(0, 0, .04 + .03 * b)),
                                                       'armR': P(rot=(-24 * sn(t, .3) - 8, 0, 0)), 'foreR': P(rot=(-16 - 16 * sn(t, .12), 0, 0)), 'armL': P(rot=(24 * sn(t, .3) - 8, 0, 0)), 'foreL': P(rot=(-16 + 16 * sn(t, .12), 0, 0))}), 1 + 3 * b)
    m.clip('move', 0.84, move, True)

    def attack(t):                                                         # draw back, then the whole queue at once, knees bent and door first
        w = seg(t, 0, .25) * (1 - seg(t, .28, .39)); k = seg(t, .28, .39) * (1 - seg(t, .72, 1)); im = bump(t, .37, .43, .66); sh = math.sin(t * 90) * bump(t, .39, .42, .62); gr = seg(t, .3, .41) * (1 - seg(t, .66, .84))
        arm = {}
        for s, L in ((1, 'L'), (-1, 'R')):
            a = reach(s, (1.55 * s, -.35, .55), w); b_ = reach(s, (1.0 * s, -.75, -1.1), k); arm['arm' + L] = P(rot=(a[3] + b_[3], a[4] + b_[4], a[5] + b_[5])); arm['fore' + L] = P(rot=(-20 * w - 8 * k, 0, 0))
        return level(merge(mob(t, 1.4), gran(t, 1 + 2 * im), arm, {'hitfx': P(s=max(.02, 1.15 * im)), 'gr4': P(s=max(.02, 1.1 * gr), rot=(-6 * gr, 0, 8 * sh)), 'body': P(loc=(0, .3 * w - .55 * k, .05 * w - .24 * k + .02 * sh), rot=(-7 * w + 7 * k, 1.5 * sh, 0)), 'chest': P(rot=(-9 * w + 9 * k, 0, 0)), 'head': P(loc=(0, .16 * w - .5 * k, .05 * w + .1 * k), s=1 + .06 * k),
                                                        'jaw': P(rot=(24 * w + 14 * k, 0, 0)), 'shut': P(loc=(0, 0, .11 * w + .07 * k)), 'maw': P(s=1 + .05 * w), 'eyes': P(s=1 + .06 * (w + k)),
                                                        'gran': P(loc=(0, 0, .16 * bump(t, .36, .46, .7)), rot=(-14 * w + 22 * k, 0, 0)), 'bag': P(rot=(60 * w - 60 * k, 0, 0))}), 5 * w + 9 * k)
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = bump(t, 0, .24, 1); j = math.sin(t * 42) * (1 - t) * k
        return level(merge(nofx, mob(t, 1 + 2.5 * k), {'body': P(loc=(0, .1 * k, 0), rot=(-6 * k, 0, 4 * k)), 'chest': P(rot=(-8 * k, 3 * j, 6 * k), s=1 + .03 * k), 'head': P(rot=(0, 8 * j + 5 * k, -8 * k)), 'jaw': P(rot=(16 * k, 0, 0)), 'shut': P(loc=(0, 0, .06 * k)), 'armR': reach(-1, (-1.1, -.5, -.9), .7 * k), 'armL': reach(1, (1.1, -.5, -.9), .7 * k), 'eyes': P(s=(1, 1, 1 - .35 * k)), 'gran': P(rot=(-16 * k, 9 * j, 0))}), -2 * k)
    m.clip('hit', 0.36, hit, False)

    def rage(t):
        j = math.sin(math.tau * 11 * t); b = sn(3 * t)
        return level(merge(nofx, mob(t, 2.4, 2), gran(t, 3), {'body': P(loc=(.012 * j, 0, -.06 + .05 * b), rot=(6 + 3 * b, 0, 4 * sn(t))), 'chest': P(rot=(6 + 3 * b, 0, -6 * sn(t))), 'head': P(loc=(0, -.12, .04), rot=(0, 1.6 * j, 6 * sn(t))), 'jaw': P(rot=(20 + 4 * j, 0, 0)), 'shut': P(loc=(0, 0, .1 + .012 * j)), 'maw': P(s=1.04 + .02 * j), 'eyes': P(s=1.07 + .03 * j),
                                                        'armR': reach(-1, (-1.1, -.55, -.75 + .12 * b), 1), 'armL': reach(1, (1.1, -.55, -.75 - .12 * b), 1), 'foreR': P(rot=(-8 - 8 * b, 0, 0)), 'foreL': P(rot=(-8 + 8 * b, 0, 0))}), 2 + 3 * b)
    m.clip('rage', 1.2, rage, True)

    def cast(t):
        """Arms wide, mouth open: more of them are coming."""
        b = sn(2 * t); j = math.sin(math.tau * 8 * t)
        return level(merge(nofx, mob(t, 2.2, 2), gran(t, 2), {'body': P(loc=(0, .1, .02 * b - .02), rot=(-6 + 2 * b, 0, 0)), 'chest': P(rot=(-8 + 2 * b, 0, 4 * sn(t))), 'head': P(loc=(0, -.05, .04), rot=(0, 1.5 * j, 6 * sn(t, .1))), 'jaw': P(rot=(26 + 4 * j, 0, 0)), 'shut': P(loc=(0, 0, .13 + .008 * j)), 'maw': P(s=1.05 + .03 * b), 'eyes': P(s=1.07 + .03 * b),
                                                        'armR': reach(-1, (-1.6, -.45, .25 + .1 * b), 1), 'foreR': P(rot=(-20, 0, 0)), 'armL': reach(1, (1.6, -.45, .25 - .1 * b), 1), 'foreL': P(rot=(-20, 0, 0)), 'tv': P(rot=(0, 0, 6 * b))}), 6 + 2 * b)
    m.clip('cast', 1.6, cast, True)

    # death: the queue breaks up. Everybody falls over, the door falls on its face, and Gran is still first in line
    tg = {'head': ((0.0, -1.35, 0.92), (24, 5, 9), 0.42, 0.62, dict(hop=0.05)), 'body': ((0, 0.45, 0.42), (6, 0, 0), 0.36, 0.6, dict(hop=0.0)), 'gran': ((0.05, -0.75, 1.98), (0, 0, 8), 0.36, 0.66, dict(arc=0.1, hop=0.1)), 'tv': ((-2.3, -1.5, 0.14), (82, 0, 30), 0.4, 0.66, dict(arc=0.5, spin=(0, 0, 360), hop=0.08)),
          'doorL': ((2.35, -0.5, 0.16), (-20, -52, 14), 0.38, 0.6, dict(arc=0.3, hop=0.05)), 'doorR': ((-2.0, 0.7, 0.16), (-20, 52, -14), 0.4, 0.62, dict(arc=0.3, hop=0.05)), 'kick': ((.2, 1.6, .15), (-40, 0, 30), .34, .6, dict(arc=.3))}
    spots = [(-1.3, -1.9), (1.45, -1.75), (0.5, -2.5), (1.9, 0.6), (-1.95, 0.1), (1.0, 1.5), (-0.9, 1.6), (0.15, 1.9), (-1.7, 1.3), (1.85, 1.6), (2.25, -1.3), (1.3, -0.6), (2.6, 0.2), (-2.35, -0.7), (-1.35, -0.65), (-2.6, 0.9), (0.9, 0.6), (1.6, 0.2), (-0.95, 0.5), (-1.55, 0.55)]
    r2 = random.Random(11)
    for i, n in enumerate(names):
        x, y = spots[i % len(spots)]; z = 0.2; back = i % 3 != 0; f = crowd[n]; yaw = r2.uniform(-180, 180); want = Euler((rad(-24 if back else 14), rad(88 if i % 2 else -88), rad(yaw)), 'XYZ').to_matrix(); t0 = 0.3 + 0.012 * i
        if n in ('s5', 's6', 'a0L', 'a1R', 's7'):                            # some land on the coats
            x, y = {'s5': (.45, .5), 's6': (-.5, .35), 'a0L': (0, .95), 'a1R': (-.2, -.1), 's7': (.6, 1.1)}[n]; z = 0.98
        tg[n] = ((x, y, z), want @ f.R.inverted(), t0, t0 + 0.26 + 0.03 * (i % 3), dict(arc=0.35 + 0.12 * (i % 3), hop=0.05))

    def last(t):
        r = seg(t, .02, .2); f = seg(t, .34, .6); d = seg(t, .66, .9); sh = math.sin(t * 70) * r * (1 - seg(t, .3, .42)); fl = max(0.02, 1 - .97 * d)
        sq = (1 + .35 * f, 1 + .35 * f, 1 - .72 * f)
        out = merge(nofx, mob(t * .4, 2 * r * (1 - f)), {'body': P(loc=(0, .1 * r, 0), rot=(-6 * r, 3 * sh, 0)), 'chest': P(rot=(-8 * r * (1 - f), 3 * sh, 0)), 'head': P(rot=(-2 * r, 5 * sh, 0)), 'jaw': P(rot=(24 * r - 18 * d, 0, 0)), 'shut': P(loc=(0, 0, .1 * r - .3 * seg(t, .62, .68))), 'eyes': P(s=(1, 1, max(.04, 1 - .96 * d))), 'maw': P(s=fl),
                                                        'armR': reach(-1, (-1.6, -.4, -.2), r), 'armL': reach(1, (1.6, -.4, -.2), r), 'foreR': P(rot=(-20 * r * (1 - f), 0, 0)), 'foreL': P(rot=(-20 * r * (1 - f), 0, 0)), 'point': P(rot=(10 * sn(t * 3) * d, 0, 0)), 'mbody': P(s=sq), 'mchest': P(s=sq)})
        for L in 'LR':
            for b in ('arm', 'fore', 'leg', 'shin'):
                out['m' + b + L] = P(s=1 - .55 * f)
        return out
    scatter2(m, tg, 2.4, last, hop=0.05)


# ------------------------------------------------------------------ boss_liquidator

def lathe2(m, c, prof, n, colf, col, bone, mat, w=None, thr=80, sq=1.0, off=None, rot=None, cap=False):
    """Upright lathe whose colour follows angle and height. prof [(radius, z)], colf(angle from the front in degrees -180..180, i),
    off(i, a) -> Vector added; w(i) -> weights of ring i."""
    R = _rot3(rot); vs, fs, fc, wl = [], [], [], []; c = V(c)
    for i, (r, z) in enumerate(prof):
        for k in range(n):
            a = math.tau * k / n; p = V((math.sin(a) * r, -math.cos(a) * r * (sq[i] if isinstance(sq, (list, tuple)) else sq), z)) + (off(i, a) if off else V((0, 0, 0)))
            vs.append(c + R @ p); wl.append(w(i) if w else {bone: 1.0})
    for i in range(len(prof) - 1):
        for k in range(n):
            q = (k + 1) % n; fs.append([i * n + k, i * n + q, (i + 1) * n + q, (i + 1) * n + k]); a = math.degrees(math.tau * (k + .5) / n); fc.append(colf(a - 360 if a > 180 else a, i))
    if cap:
        fs.append(list(range((len(prof) - 1) * n, len(prof) * n))); fc.append(None)
    return push(m, vs, fs, col, bone, mat, thr, None, fc, wl)


def _rot3(rot):
    return Matrix.Identity(3) if rot is None else rot if isinstance(rot, Matrix) else Euler([rad(a) for a in rot], 'XYZ').to_matrix()


@model('boss_liquidator', tris=28000, size=4.6)
def boss_liquidator(m):
    INK = C('#141018'); INK2 = C('#2b2030'); BLD = C('#a3121c'); BLD2 = C('#5c0c18'); HOT = C('#ff2a1c'); WRM = C('#ffc24a'); GLD = C('#d8a53a'); GLDD = C('#8a5f1e')
    WHT = C('#f3ecdc'); PAP = C('#e9e0ca'); PNK = C('#d8a0a0'); STL = C('#aeb8c2'); WOOD_ = C('#7a3f22'); WOODD = C('#4a2414'); BRK = C('#b0573c'); SLT = C('#3f5566'); CRM = C('#f0dcb0'); TEA = C('#2f8a86')
    monlib.MATS['liquid'] = (0.16, 0.0)
    LQ, PW, PA, TI = 'liquid', 'srfw_paint_worn', 'srfw_paper', 'srfw_timber'
    d_style(m, {'matte': LQ}, low=0.0, ao=0.5, cool=(0.72, 0.66, 0.98), warm=(1.06, 1.02, 0.98), dirt=C('#1a0a10'))
    m.voxel = 0.05; m.fuse_share = 5200; m.noise = 0.12; m.floor = {'death'}; m.planted = set()

    # ---- bones
    SH = {1: V((0.92, 0.12, 2.86)), -1: V((-0.92, 0.12, 2.86))}; EL = {1: V((1.52, -0.02, 2.2)), -1: V((-1.56, 0.1, 2.16))}; HA = {1: V((1.28, -0.92, 2.12)), -1: V((-1.4, -0.72, 1.86))}
    m.bone('body', (0, 0.12, 0.5)); m.bone('waist', (0, 0.12, 1.3), 'body'); m.bone('chest', (0, 0.12, 2.0), 'waist'); m.bone('head', (0, -0.08, 3.12), 'chest'); HF = Fr((0, -0.24, 3.42), (-8, 0, 0)); H = HF.p
    m.bone('jaw', H(0, 0.02, -0.12), 'head'); m.bone('eyes', H(0, -0.28, 0.12), 'head')
    for s, L in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + L, SH[s], 'chest'); m.bone('fore' + L, EL[s], 'arm' + L); m.bone('hand' + L, HA[s], 'fore' + L)
    m.bone('gavel', HA[-1], 'handR'); m.bone('shop', HA[1] + V((0.02, -0.12, 0.16)), 'handL'); m.bone('pool', (0, 0.05, 0.0))

    # ---- the pool, and the column that stands up out of it
    m.ell((0, 0.1, 0.0), (1.35, 1.15, 0.1), INK, 'pool'); rn = random.Random(8)
    for k in range(9):
        a = math.tau * k / 9 + .2; r = 1.25 + .28 * math.sin(k * 2.3); m.ell((r * math.sin(a), .1 - r * .9 * math.cos(a), 0.0), (.34 + .1 * (k % 3), .3 + .08 * (k % 2), .07), BLD2 if k % 2 else INK, 'pool')
    # its edge is a fat lip, it stands proud of the floor, and rings run through it
    R_ = lambda a: 1.72 + .2 * math.sin(3 * a + .6) + .17 * math.sin(5 * a) + .09 * math.sin(8 * a + 1) + .05 * math.sin(13 * a)
    N_ = 48; RP = [(.44, .06, INK), (.52, .085, BLD2), (.58, .055, INK), (.7, .055, INK), (.77, .08, BLD2), (.82, .05, INK), (.88, .055, BLD2), (.93, .1, BLD), (.98, .105, BLD), (1.02, .06, BLD), (1.03, .0, BLD2)]
    vs = [V((0, .1, .06))]; fs = []; fc = []
    for q_, z, _ in RP:
        vs += [V((math.sin(math.tau * k / N_) * R_(math.tau * k / N_) * q_, .1 - math.cos(math.tau * k / N_) * R_(math.tau * k / N_) * q_, z)) for k in range(N_)]
    for k in range(N_):
        n_ = (k + 1) % N_; fs.append([0, 1 + k, 1 + n_]); fc.append(INK)
        for j in range(len(RP) - 1):
            fs.append([1 + j * N_ + k, 1 + (j + 1) * N_ + k, 1 + (j + 1) * N_ + n_, 1 + j * N_ + n_]); fc.append(RP[j + 1][2])
    push(m, vs, fs, INK, 'pool', LQ, 180, None, fc, None)
    for k, (a, r, h_) in enumerate(((20, 1.36, .15), (74, 1.5, .12), (128, 1.44, .17), (205, 1.5, .13), (262, 1.42, .18), (318, 1.52, .11))):       # it stands up in blobs where it was spilled
        a = rad(a); c = V((r * math.sin(a), .1 - r * .97 * math.cos(a), .04)); m.ell(c, (h_ * 1.5, h_ * 1.35, h_), BLD if k % 2 else INK2, 'pool', fuse=None, mat=LQ, sub=2)
    # and when he goes, he leaves some behind
    m.bone('smear', (0, 1.1, 0.0), 'pool'); rows = [(-.5, 1.0, .05), (.2, 1.05, .055), (.9, .82, .05), (1.5, .92, .045), (2.1, .6, .04), (2.6, .66, .035), (3.0, .34, .03), (3.25, .05, .02)]; vs = []; fs = []; fc = []
    for i, (y, w, z) in enumerate(rows):
        x0 = .16 * math.sin(y * 1.8); vs += [V((x0 + w * u, 1.1 + y, z * k_)) for u, k_ in ((-1, 0), (-.9, 1.7), (-.72, 1), (0, 1.1), (.72, 1), (.9, 1.7), (1, 0))]
    for i in range(len(rows) - 1):
        for j in range(6):
            fs.append([7 * i + j, 7 * i + j + 1, 7 * i + 8 + j, 7 * i + 7 + j]); fc.append(BLD if j in (0, 1, 4, 5) else INK if j == 2 else BLD2)
    push(m, vs, fs, INK, 'smear', LQ, 180, None, fc, None)
    for y, x, r_ in ((2.2, -.95, .13), (3.3, .75, .1), (4.1, -.4, .14)):
        m.ell((x, y, .03), (r_, r_ * 1.3, r_ * .6), BLD, 'smear', fuse=None, mat=LQ, sub=2)
    m.cap((0, .15, .1), (0, .14, 1.5), .72, .46, INK, 'body'); m.cap((0, .14, 1.3), (0, .12, 1.8), .46, .5, INK, 'waist')
    for k in range(13):                                                    # it runs down him and out across the floor
        a = math.tau * k / 13; sa, ca = math.sin(a), -math.cos(a); w = .1 * math.sin(k * 1.9); c = BLD if k % 3 == 1 else INK if k % 3 else INK2; tw = .35
        q = [V((sa * .4, .13 + ca * .32, 1.75)), V((math.sin(a + tw * .3) * .52, .13 - math.cos(a + tw * .3) * .44, 1.2)), V((math.sin(a + tw * .7) * (.74 + w), .13 - math.cos(a + tw * .7) * (.62 + w), .6)), V((math.sin(a + tw) * (1.12 + w), .1 - math.cos(a + tw) * (.95 + w), .12)), V((math.sin(a + tw * 1.2) * (1.45 + 1.6 * w), .1 - math.cos(a + tw * 1.2) * (1.25 + 1.4 * w), .03))]
        m.tube(q, [.13, .17, .2, .17, .1], c, bones=['waist', 'body', 'body', 'pool', 'pool'], n=8, sub=2)
    # ---- shoulders, sleeves: the coat is wet all the way through
    m.ell((0, .16, 2.62), (.86, .5, .42), INK, 'chest'); m.ell((0, .2, 2.2), (.6, .4, .5), INK, 'chest')
    for s, L in ((1, 'L'), (-1, 'R')):
        m.ell(SH[s] + V((.05 * s, 0, .06)), (.42, .4, .34), INK, 'arm' + L); d2 = (HA[s] - EL[s]).normalized()
        m.cap(SH[s], EL[s], .32, .25, INK, 'arm' + L); m.cap(EL[s], HA[s] - d2 * .24, .25, .31, INK, 'fore' + L)
        for k in range(5):                                                 # drips off the shoulder and the sleeve
            u = k / 4; p = SH[s].lerp(EL[s], .1 + .75 * u) + V((.16 * s, (-.22 if k % 2 else .16), -.1)); l_ = (.42, .26, .55, .3, .4)[k]
            m.tube([p + V((0, 0, .15)), p, p + V((0, 0, -l_ * .7)), p + V((0, 0, -l_))], [.1, .09, .04, .06], BLD if k % 2 == 0 else INK, 'arm' + L, n=7, sub=2)
        for k in range(3):
            p = EL[s].lerp(HA[s], .25 + .28 * k) + V((0, 0, -.2)); l_ = (.5, .72, .38)[k]
            m.tube([p + V((0, 0, .15)), p, p + V((0, 0, -l_ * .7)), p + V((0, 0, -l_))], [.13, .1, .045, .07], INK if k % 2 else BLD, 'fore' + L, n=7, sub=2)

    # ---- front: a red waistcoat, wide lapels
    def cv(a, i):
        a = abs(a); return BLD if a < 34 - 2 * i else (GLD if a < 38 - 2 * i else INK)
    lathe2(m, (0, .12, 0), [(.52, 1.5), (.5, 1.72), (.58, 2.0), (.7, 2.3), (.78, 2.56), (.7, 2.8)], 48, cv, INK, 'chest', LQ, sq=[.86, .84, .8, .76, .72, .7], w=lambda i: {'waist': 1.0} if i == 0 else {'waist': .5, 'chest': .5} if i == 1 else {'chest': 1.0})
    for k in range(4):
        m.ell((0, -.36 - .024 * k, 1.68 + .22 * k), (.05, .035, .05), GLD, 'chest', fuse=None, mat=PW, sub=2)
    for s in (1, -1):                                                      # lapels
        f = stand((.3 * s, -.5, 2.42), (.18 * s, .12, 1), (.38 * s, -1, .22))
        plate(m, f, [(-.26 * s, -.72), (.0, -.42), (.28 * s, -.12), (.2 * s, .02), (.34 * s, .12), (.16 * s, .42), (-.1 * s, .4)], .05, INK2, 'chest', .015, mat=LQ); plate(m, Fr(f.p(0, .02, 0), f.R), [(-.3 * s, -.8), (.03 * s, -.46), (.33 * s, -.13), (.25 * s, .02), (.39 * s, .13), (.2 * s, .46), (-.12 * s, .44)], .04, BLD, 'chest', .012, mat=LQ)
    # collar: stands up behind the wig like a blade
    cg = []
    for i in range(13):
        a = rad(-122 + 244 * i / 12); u = abs(i - 6) / 6; pk = .5 + .3 * math.sin(math.pi * min(1, u * 1.25)) - .12 * u + (.12 if i % 2 == 0 else 0)
        cg.append([V((math.sin(a) * r_, .1 + math.cos(a) * r_ * .8 + .05 * j, 2.78 + pk * j / 3 - .12 * u)) for j, r_ in enumerate((.52, .68, .84, 1.04))])
    pc = sheet(m, cg, .05, INK, 'chest', mat=LQ, hem=GLD, thr=70); _lining(pc, V((0, 0, 3.2)), BLD)

    lathe2(m, (0, .12, 0), [(.46, 1.4), (.575, 1.43), (.575, 1.57), (.46, 1.6)], 24, lambda a, i: GLD if abs(a) < 14 else BLD, BLD, 'waist', LQ, sq=.86)     # a sash over the join
    # ---- the cape: black outside, red inside, running into the pool
    RW = [(2.84, .74, .5), (2.4, .98, .7), (1.8, 1.08, .88), (1.2, 1.16, 1.04), (.6, 1.32, 1.24), (.06, 1.68, 1.58)]; NC = 5; NX = 32; cb = {}
    fold = lambda a, j: (.02 + .19 * (max(0, j) / 5) ** .85) * (math.cos(a * 7.2) + .28 * math.cos(a * 14.4)) + .035 * math.sin(3 * a + .8) * j / 5      # four deep folds, rounded at the crest and sharp in the valley
    def CP(a, j, up=0.0):
        l_ = int(max(0, min(4, math.floor(j)))); return CP0(a, l_, up).lerp(CP0(a, l_ + 1, up), j - l_)
    CP0 = lambda a, j, up=0.0: V((math.sin(a) * RW[j][1] * (1 + fold(a, j) * (1 - up) + up * (.03 + .24 * (j / 5) ** .85)), .16 + math.cos(a) * RW[j][2] * (1 + fold(a, j) * (1 - up) + up * (.03 + .24 * (j / 5) ** .85)), RW[j][0]))
    for c in range(NC):
        a = rad(-100 + 200 * (c + .5) / NC); m.bone('cp%d' % c, CP(a, 1), 'chest'); m.bone('cq%d' % c, CP(a, 3), 'cp%d' % c)
        dangle(m, ['cp%d' % c, 'cq%d' % c], CP(a, 5), freq=1.0, damp=.35, hang=.0, lim=24, floor=.04, drive=lambda cl, t, c=c: V((0, 1.4 + 1.6 * sn(t, .17 * c), 0)))

    def cw(i, jj):
        a_ = cw0(i, jj // 2); b_ = cw0(i, (jj + 1) // 2); return {k: (a_.get(k, 0) + b_.get(k, 0)) / 2 for k in set(a_) | set(b_)}

    def cw0(i, j):
        x = i / NX * NC - .5; lo = max(0, min(NC - 1, int(math.floor(x)))); hi = max(0, min(NC - 1, lo + (1 if x > lo else 0))); u = max(0, min(1, x - lo)); w = {}
        for c, q in ((lo, 1 - u), (hi, u)):
            for b, z in ({0: {'chest': 1}, 1: {'chest': .7, 'cp%d' % c: .3}, 2: {'cp%d' % c: 1}, 3: {'cp%d' % c: .5, 'cq%d' % c: .5}, 4: {'cq%d' % c: 1}, 5: {'cq%d' % c: 1}}[j]).items():
                w[b] = w.get(b, 0) + z * q
        return {b: x_ for b, x_ in w.items() if x_ > .01}
    hang = [.0, .35, .1, .5, .22, .42, .05, .3]                               # how far up each run of red has soaked

    def ccol(i, j):
        a = rad(-100 + 200 * (i + .5) / NX); c_ = .5 + .5 * math.cos(a * 7.2); wet_ = seg(j / 10, .82 - .5 * c_ - .3 * hang[int(i + .5) % 8], .98); return mix(mix(dark(INK, .7), INK2, c_), mix(BLD2, BLD, c_), wet_)
    g = [[CP(rad(-100 + 200 * i / NX), j / 2) + V((0, 0, (.12 if i % 4 == 0 else 0) if j == 0 else 0)) for j in range(11)] for i in range(NX + 1)]
    pc = sheet(m, g, .05, INK, mat=LQ, w=cw, hem=BLD); nc_ = 2 * NX * 10; pc['fc'] = [None] * nc_ + pc['fc'][nc_:]
    pc['vc'] = [list(ccol(i - .5, j)) for i in range(NX + 1) for j in range(11)]; pc['vc'] += [[x * .72 for x in c] for c in pc['vc']]; _lining(pc, V((0, -.3, 1.6)), BLD)

    # the crests melt: runs of it come down the folds, over the hem and out across the floor
    for k, a in enumerate((-100, -50, 0, 50, 100)):
        a_ = rad(a); c_ = max(0, min(NC - 1, int((a + 100) / 200 * NC))); st = (2.9, 2.2, 3.3, 2.5, 2.8)[k]; col = BLD if k != 2 else INK2; out_ = lambda j, o_: CP(a_, j) + V((math.sin(a_), math.cos(a_), 0)) * o_
        m.tube([out_(st, -.02), out_(st + .4, .02), out_(4.2, .03), out_(4.75, .05)], [.03, .055, .1, .15], col, 'cq%d' % c_, fuse=None, mat=LQ, n=8, sub=2)
        q = out_(5, .0); dr = V((math.sin(a_), math.cos(a_), 0)); sd = V((dr.y, -dr.x, 0)); w_ = .3 + .05 * (k % 3); ln = .3 + .13 * ((k * 2) % 3)      # and each one spreads where it lands
        vs = [V((q.x, q.y, .1))]; fs = []; fc = []
        for ri, (rr_, z_) in enumerate(((.45, .1), (.78, .115), (.95, .07), (1.0, 0.0))):
            for h_ in range(14):
                b_ = math.tau * h_ / 14; e_ = math.cos(b_); vs.append(V((q.x, q.y, z_)) + dr * (rr_ * (e_ * (ln + .22) + .1)) + sd * (rr_ * math.sin(b_) * w_ * (1 - .3 * max(0, e_))))
        for h_ in range(14):
            n_ = (h_ + 1) % 14; fs.append([0, 1 + n_, 1 + h_]); fc.append(col)
            for ri in range(3):
                fs.append([1 + ri * 14 + h_, 1 + ri * 14 + n_, 15 + ri * 14 + n_, 15 + ri * 14 + h_]); fc.append(col)
        push(m, vs, fs, col, 'pool', LQ, 180, None, fc, None)
    for k, (a, j, l_) in enumerate(((-75, 2.2, .5), (-27, 1.6, .6), (24, 2.0, .45), (72, 1.7, .55))):    # and drips in the valleys, still on their way
        a_ = rad(a); c_ = max(0, min(NC - 1, int((a + 100) / 200 * NC))); p0, p1 = CP(a_, j), CP(a_, j + l_ * 1.6); o_ = V((math.sin(a_), math.cos(a_), 0)) * .035; m.tube([p0 + o_, p0.lerp(p1, .6) + o_, p1 + o_ * 1.4], [.016, .028, .06], BLD, 'cp%d' % c_ if j < 2 else 'cq%d' % c_, fuse=None, mat=LQ, n=7, sub=2)

    # the last banner any shop puts up: paper, pinned at the corners, sagging into the folds, torn along the bottom
    def onback(x, z, up=.72, lift=.05):
        lo, hi = 0.0, 5.0
        for _ in range(16):
            j = (lo + hi) / 2; lo, hi = (j, hi) if CP(math.pi * 0, j, up).z > z else (lo, j)
        j = (lo + hi) / 2; rr = RW[min(4, int(j))][1] * (1 + .1); a = -x / rr; q = CP(a, j, up); return q + V((math.sin(a), math.cos(a), .12)).normalized() * lift, cw0((a + rad(100)) / rad(200) * NX, max(0, min(5, int(round(j)))))
    for k, (w, z, col) in enumerate((('ALL', 1.92, C('#f6cf2e')), ('MUST', 1.44, C('#d5281f')), ('GO', .96, C('#f6cf2e')))):
        W_, H_ = .62 + .05 * k, .21; ink = C('#a3101a') if k != 1 else C('#fff8e8'); tl = (.05, -.04, .03)[k]
        gx_ = [-1 + 2 * i / 16 for i in range(17)]; tear = [0, .05, -.02, .06, 0, .03, -.03, .07, .01, .05, -.02]; gg, ww = [], []
        for i, u in enumerate(gx_):
            row = [onback(u * W_, z + tl * u + zz - .03 * (1 - u * u)) for zz in (H_, H_ * .33, -H_ * .33, -H_ + tear[(i + 3 * k) % 11])]; gg.append([q[0] for q in row]); ww.append([q[1] for q in row])
        sheet(m, gg[::-1], .02, col, mat=PA, w=lambda i, j, ww=ww[::-1]: ww[i][j], thr=60, hem=dark(col, .75))
        for lay_, (th, c, lf) in enumerate(((.1, dark(col, .42) if k == 1 else C('#fff3c4'), .07), (.06, ink, .08))):
            vs, fs, wl = [], [], []; h_ = .27; u_ = h_ / 1.5; n_ = len(w); full = (n_ * 1.42 - .42) * u_; kx = min(1.35, 1.0 / full); x0 = -full * kx / 2
            for ch in w:                                                   # each stroke is cut short enough to lie down with the paper
                for ax, az, bx, bz in FONT[ch]:
                    a = Vector((x0 + ax * u_ * kx, az * u_)); b = Vector((x0 + bx * u_ * kx, bz * u_)); d = (b - a).normalized(); nn = Vector((-d.y, d.x)) * th / 2; a = a - d * th / 2; b = b + d * th / 2; ns = max(1, int(round((b - a).length / .08))); o = len(vs)
                    for i in range(ns + 1):
                        for sg in (-1, 1):
                            v = a.lerp(b, i / ns) + nn * sg; q, w_ = onback(v.x, z + v.y - h_ / 2 + tl * v.x / W_ - .01, lift=lf); vs.append(q); wl.append(w_)
                    fs += [[o + 2 * i, o + 2 * i + 2, o + 2 * i + 3, o + 2 * i + 1] for i in range(ns)]
                x0 += 1.42 * u_ * kx
            push(m, vs, fs, c, 'chest', PA, 60, None, None, wl)
        for u in (-1, 1):
            q, w_ = onback(u * W_ * .93, z + tl * u + H_ * .78, lift=.07); pc = m.ell(q, .045, GLD, 'chest', fuse=None, mat=PW, sub=1); m.pieces[-1]['w'] = [w_] * len(m.pieces[-1]['v'])
    # ---- the head: tar with a smile in it
    m.ell(H(0, 0, .1), (.31, .32, .4), INK, 'head'); m.ell(H(0, -.06, -.16), (.25, .25, .24), INK, 'head'); m.cap((0, .08, 2.75), H(0, .05, -.1), .22, .2, INK, 'head')
    m.cap(H(0, -.26, .16), H(0, -.4, .0), .045, .07, INK2, 'head')                          # a beak of a nose, kept clear of the smile
    for s in (1, -1):                                                      # planes: brow and cheekbone, each with one edge the light has caught
        for bk_, th_, c, g_ in (([(.03, .2), (.13, .165), (.33, .3), (.31, .42), (.1, .33)], .1, INK2, 0), ([(.02, .185), (.13, .145), (.345, .285), (.33, .31), (.13, .18), (.03, .215)], .115, BLD, 1)):
            plate(m, Fr(H(0, -.2, 0), HF.R), [(x * s, z) for x, z in bk_], th_, c, 'head', .012, mat=LQ, fn=lambda v: V((v.x, v.y + 1.1 * v.x * v.x, v.z)))
        for bk_, th_, c in (([(.17, .02), (.36, .1), (.35, -.02), (.29, -.12)], .1, INK2), ([(.15, .02), (.37, .115), (.365, .08), (.17, -.005)], .115, BLD)):
            plate(m, Fr(H(0, -.17, 0), HF.R), [(x * s, z) for x, z in bk_], th_, c, 'head', .012, mat=LQ, fn=lambda v: V((v.x, v.y + 1.1 * v.x * v.x, v.z)))
    m.ell(H(0, -.1, -.37), (.27, .26, .13), INK, 'jaw', fuse='b'); m.cap(H(0, -.2, -.42), H(0, -.3, -.66), .13, .04, INK, 'jaw', fuse='b')
    for x, l_ in ((-.13, .24), (.11, .32), (.2, .16)):
        m.tube([H(x, -.2, -.42), H(x, -.24, -.42 - l_ * .6), H(x, -.24, -.42 - l_)], [.06, .028, .04], BLD if l_ > .3 else INK, 'jaw', fuse='b', n=6, sub=2)
    plate(m, Fr(H(-.15, -.27, .1), HF.r((0, 0, -14))), [(-.1, .055), (-.085, -.005), (.02, -.03), (.09, -.015), (.085, .0)], .03, HOT, 'eyes', .006, mat='glow')      # one eye is a slit
    e = Fr(H(.155, -.355, .1), HF.r((-4, 0, 14))); m.bone('lens', e.o, 'eyes')                   # the other is an eyeglass, for valuations, and it is the brightest thing about him
    m.torus(e.o, .125, .026, GLD, 'eyes', rot=e.r((90, 0, 0)), n=18, m=6, mat=PW); m.ell(e.p(0, .01, 0), (.108, .03, .108), WRM, 'lens', rot=e.R, fuse=None, mat='glow', sub=2); m.ell(e.p(-.012, -.022, -.005), (.034, .014, .044), INK, 'lens', rot=e.R, fuse=None, mat=LQ, sub=1)
    m.bone('fob', H(.27, -.34, .08), 'head'); mc = [H(.27, -.34, .08), H(.37, -.38, -.2), H(.35, -.38, -.52)]; m.tube(mc, .012, GLD, 'fob', fuse=None, mat=PW, n=4, sub=3); dangle(m, ['fob'], mc[2], freq=1.7, damp=.12, lim=40)
    # the grin: one crescent, corner to corner, lit from behind. Seven teeth, all of them his
    gu = lambda x: -.13 + 1.25 * x * x; gl = lambda x: -.37 + 3.0 * x * x; gd = lambda x: -.3 + .95 * x * x; XS = [-.36 + .06 * i for i in range(13)]; X0 = .36
    vs = [H(x, gd(x) + .035, z) for x in XS for z in (gl(x) - .025, gu(x) + .035)]; push(m, vs, [[2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1] for i in range(12)], HOT, 'head', 'glow')
    for k in range(7):
        x = -.27 + .09 * k; a_, b_ = gl(x), gu(x); mid = (a_ + b_) / 2 + .01; c = GLD if k == 2 else C('#fff9ea')
        for z0, z1, b in ((mid + .008, b_ + .012, 'head'), (a_ + .0, mid - .008, 'jaw')):
            if z1 - z0 > .02:
                rbox(m, H(x, gd(x) - .01, (z0 + z1) / 2), (.08, .05, z1 - z0), c, b, rot=HF.r((0, -70 * x, 40 * x)), bevel=.014, mat=PA, grime=0, wear=0)
    # ---- the wig: till rolls
    red = C('#d5342c')

    def roll(p, ax, r, L_, bone, n=10):
        rings(m, V(p) - V(ax).normalized() * L_ / 2, ax, [(r * .3, .012), (r * .5, 0), (r * .92, 0), (r, .014), (r, L_ - .014), (r * .92, L_), (r * .5, L_), (r * .3, L_ - .012)], [INK, PNK, WHT, WHT, WHT, PNK, INK], WHT, bone, n=n, mat=PA, thr=50)
    m.ell(H(0, .08, .28), (.35, .36, .32), PAP, 'head', fuse=None, mat=PA)
    for j, (el, n_, r) in enumerate(((14, 7, .13), (40, 6, .125), (66, 4, .115))):
        for k in range(n_):
            a = rad(-118 + 236 * (k + .5) / n_) if j else rad(-126 + 252 * k / (n_ - 1)); ce, se = math.cos(rad(el)), math.sin(rad(el))
            if j == 0 and abs(k - 3) < 0:
                continue
            d = HF.d(math.sin(a) * ce, math.cos(a) * ce, se); roll(H(0, .06, .27) + d * .4, HF.d(math.cos(a), -math.sin(a), .0), r, .3 if j else .28, 'head')
    for x in (-.24, 0, .24):                                               # the fringe
        roll(H(x * 1.12, -.24 - .05 * (x == 0), .5 + .06 * (x == 0)), HF.d(1, x * 1.2, 0), .125, .25, 'head')
    roll(H(0, .02, .74), HF.d(1, 0, 0), .15, .34, 'head')
    for s, L in ((1, 'L'), (-1, 'R')):                                     # two long falls of them to the chest
        pts = [H(.5 * s, .04, .2), H(.58 * s, .0, -.08), H(.6 * s, -.08, -.36), H(.58 * s, -.16, -.62), H(.54 * s, -.22, -.86)]; bs = []
        for k in range(4):
            b = 'wig%s%d' % (L, k); m.bone(b, pts[k], 'head' if k == 0 else bs[-1]); bs.append(b); c = pts[k].lerp(pts[k + 1], .45)
            for dy in ((-.1, .14) if k < 2 else (0,)):
                roll(c + V((0, dy, 0)), (1, .1 * s, 0), .145 - .008 * k, .3 - .02 * k, b)
        dangle(m, bs, pts[4], freq=1.6, damp=.2, lim=26)
    HC_ = V((0, 0, 3.05)); swell(m, ['head', 'jaw', 'eyes', 'lens', 'fob'] + ['wig%s%d' % (L, k) for L in 'LR' for k in range(4)], HC_, 1.22)      # the face carries the room

    def strip(nm, top, dirs, wd, par, floor=.05):                          # receipts, printed and unrolling
        pts = [V(top)]; bs = []
        for d in dirs:
            pts.append(pts[-1] + V(d))
        for k in range(len(dirs)):
            b = '%s%d' % (nm, k); m.bone(b, pts[k], par if k == 0 else bs[-1]); bs.append(b)
        sd = V((1, 0, 0)); g = []
        for k in range(len(pts)):
            g.append([pts[k] + sd * wd * q for q in (-.5, .5)]);
            if k < len(pts) - 1:
                g.append([pts[k].lerp(pts[k + 1], .5) + sd * wd * q for q in (-.5, .5)])
        sheet(m, g, .02, WHT, mat=PA, colf=lambda i, j: WHT if i % 2 else PAP, hem=red, w=lambda i, j: {bs[min(len(bs) - 1, i // 2)]: 1.0})
        for k in range(len(dirs)):
            mid = pts[k].lerp(pts[k + 1], .5); f = stand(mid, pts[k] - pts[k + 1], (0, 1, .2)); ln = V(dirs[k]).length
            flat(m, f, [[(-wd * .36, z), (wd * w_, z), (wd * w_, z + .03), (-wd * .36, z + .03)] for z, w_ in ((-.4 * ln, .3), (-.2 * ln, .1), (0, .34), (.2 * ln, .2))], INK, bs[k], PA, .016)
        dangle(m, bs, pts[-1], freq=.9, damp=.22, hang=.4, floor=floor, lim=50, drive=lambda c, t: (1.0 * sn(t, .2), 1.6 + 1.4 * sn(2 * t), .6))
    for i, x in enumerate((-.22, .04, .27)):
        strip('rc%d' % i, HC_ + (H(x, .46, .25) - HC_) * 1.22, [(x * .5, .34, -.32), (x * .4, .2, -.5), (x * .3, .16, -.55), (x * .5, .22, -.5 - .1 * i)], .24, 'head')
    # cravat
    for k, (w, z) in enumerate(((.34, 2.98), (.4, 2.84), (.32, 2.7))):
        plate(m, stand((0, -.42 - .05 * k, z), (0, .1, 1), (0, -1, .15)), [(-w / 2, -.17), (-w / 4, -.1), (0, -.2), (w / 4, -.1), (w / 2, -.17), (w * .3, .08), (-w * .3, .08)], .04, WHT if k % 2 == 0 else PAP, 'chest', .012, mat=PA)
    m.ell((0, -.5, 2.99), (.07, .05, .07), HOT, 'chest', fuse=None, mat='glow', sub=2); m.torus((0, -.49, 2.99), .085, .02, GLD, 'chest', rot=(90, 0, 0), n=12, m=5, mat=PW)

    # ---- hands: auctioneer's gloves, fingers dipped
    for s, L in ((1, 'L'), (-1, 'R')):
        d2 = (HA[s] - EL[s]).normalized(); rings(m, HA[s] - d2 * .26, d2, [(.27, 0), (.33, .02), (.33, .11), (.26, .13), (.2, .05)], [GLD, GLD, GLD, INK], GLD, 'fore' + L, n=16, mat=PW); rings(m, HA[s] - d2 * .15, d2, [(.2, 0), (.23, .04), (.19, .13)], None, WHT, 'fore' + L, n=12, mat=PA)
    # ---- the gavel, which is also the axe
    hd = V((-.1, .06, 1)).normalized(); h0 = HA[-1] - hd * .85; h1 = HA[-1] + hd * 1.75; GF = stand(h1, hd, (1, 0, 0)); gx = V((0, -1, .06)).normalized(); gx = (gx - hd * gx.dot(hd)).normalized()
    m.cyl(h0, h1 + hd * .3, .062, WOODD, 'gavel', n=10, mat=TI)
    for u in (.02, .5, 1.05, 1.62, 2.3):
        rings(m, h0 + hd * u, hd, [(.07, 0), (.088, .02), (.088, .08), (.07, .1)], None, GLD if u < 2 else GLDD, 'gavel', n=10, mat=PW)
    m.ell(h0 - hd * .06, .11, GLD, 'gavel', fuse=None, mat=PW)
    prof = [(.0, -.78), (.36, -.78), (.42, -.73), (.42, -.58), (.36, -.54), (.35, -.44), (.29, -.38), (.29, -.1), (.33, -.06), (.33, .1), (.29, .14), (.29, .3), (.22, .34), (.18, .42), (0, .42)]
    rings(m, h1, -gx, [(r, -z if False else z) for r, z in prof], [WOOD_, GLDD, WOOD_, GLD, WOODD, WOOD_, WOOD_, GLD, GLD, GLD, WOOD_, WOOD_, GLD, GLD], WOOD_, 'gavel', n=18, mat=TI, thr=40)
    for r, z0, z1, c in ((.435, -.72, -.6, GLD), (.345, -.06, .1, GLD)):
        rings(m, h1, -gx, [(r - .03, z0 - .015), (r, z0), (r, z1), (r - .03, z1 + .015)], None, c, 'gavel', n=18, mat=PW, cap=False)
    sidev = hd.cross(gx).normalized(); bf = Fr(h1, Matrix((-gx, sidev, hd)).transposed() if Matrix((-gx, sidev, hd)).determinant() > 0 else Matrix((-gx, -sidev, hd)).transposed())
    arc = [(.98 + .1 * math.cos(rad(q)) - .0, .74 * math.sin(rad(q))) for q in (-90, -60, -30, 0, 30, 60, 90)]; bl = [(.36, -.14), (.62, -.24), (.86, -.8)] + [(x + .16 * math.cos(math.asin(max(-1, min(1, z / .8)))), z) for x, z in arc[1:-1]] + [(.86, .8), (.62, .24), (.36, .14)]; bl = [q for i, q in enumerate(bl) if (V((q[0], 0, q[1])) - V((bl[i - 1][0], 0, bl[i - 1][1]))).length > .02]
    plate(m, Fr(bf.p(0, .035, 0), bf.R), bl, .07, STL, 'gavel', .03, mat=PW); edge = [(x + .035, z) for x, z in bl[2:-2]]
    m.tube([bf.p(x, 0, z) for x, z in edge], .034, HOT, 'gavel', fuse=None, mat='glow', n=6, sub=2)
    for x, z, l_ in ((1.0, -.72, .34), (.86, -.5, .22), (1.13, -.3, .2)):
        o = bf.p(x, 0, z); m.tube([o + V((0, 0, .06)), o - V((0, 0, l_ * .6)), o - V((0, 0, l_))], [.045, .02, .036], BLD, 'gavel', fuse=None, mat=LQ, n=7, sub=2)
    # right hand round the haft
    o = HA[-1]; m.ell(o + V((-.07, .06, 0)), (.15, .15, .19), WHT, 'handR', fuse=None, mat=PA)
    for k in range(4):
        c = o + hd * (.13 - .095 * k); m.tube([c + V((-.17, .03, 0)), c + V((-.13, -.12, 0)), c + V((.03, -.15, -.01)), c + V((.13, -.05, -.02))], [.055, .056, .052, .04], WHT, 'handR', fuse=None, mat=PA, n=7, sub=2); m.ell(c + V((.13, -.02, -.02)), (.045, .05, .045), BLD, 'handR', fuse=None, mat=LQ, sub=1)
    m.tube([o + V((-.06, .14, .1)), o + V((.08, .14, .16)), o + V((.14, .02, .18))], [.06, .055, .04], WHT, 'handR', fuse=None, mat=PA, n=7, sub=2)

    # ---- lot 1: a shop, with the lights on
    sf = Fr(HA[1] + V((.02, -.14, .2)), (8, -6, 14)); q = lambda x, y, z: sf.p(x, y, z); sb = lambda c, sz, col, mat=PW, r=(0, 0, 0), bv=.012: rbox(m, q(*c), sz, col, 'shop', rot=sf.r(r), bevel=bv, mat=mat)
    sb((0, 0, .02), (.9, .72, .09), C('#6b6660')); sb((0, .04, .36), (.76, .54, .62), BRK); sb((0, .04, .69), (.86, .64, .07), CRM)
    m.lathe([(.55, 0), (.36, .3), (.0, .3)], SLT, 'shop', base=q(0, .04, .72), axis=sf.d(0, 0, 1), n=4, mat=PW, thr=20, rot=None) if False else rbox(m, q(0, .04, .86), (.84, .62, .3), SLT, 'shop', rot=sf.R, bevel=.02, mat=PW, fn=lambda v: V((v.x * (.78 - 1.2 * v.z if v.z > 0 else 1), v.y * (.6 - 1.2 * v.z if v.z > 0 else 1), v.z)))
    sb((.24, .14, 1.05), (.12, .12, .26), BRK); sb((.24, .14, 1.19), (.16, .16, .05), CRM)
    for x, w in ((-.2, .26),):
        rbox(m, q(x, -.235, .3), (w, .02, .3), WRM, 'shop', rot=sf.R, bevel=.005, mat='glow'); sb((x, -.25, .3), (.02, .03, .32), CRM); sb((x, -.25, .13), (w + .08, .07, .05), CRM); sb((x, -.25, .3), (w + .02, .03, .02), CRM)
    sb((.2, -.235, .24), (.24, .03, .42), TEA); rbox(m, q(.2, -.255, .33), (.14, .02, .18), WRM, 'shop', rot=sf.R, bevel=.005, mat='glow'); m.ell(q(.28, -.27, .22), .02, GLD, 'shop', fuse=None, mat=PW, sub=1)
    for s in (1, -1):
        rbox(m, q(.385 * s, .06, .36), (.02, .2, .24), WRM, 'shop', rot=sf.R, bevel=.005, mat='glow'); sb((.392 * s, .06, .36), (.03, .02, .26), CRM); sb((.392 * s, .06, .36), (.03, .22, .02), CRM)
    for k in range(7):                                                     # striped awning
        rbox(m, q(-.36 + .12 * k, -.34, .53), (.12, .26, .03), BLD if k % 2 == 0 else WHT, 'shop', rot=sf.r((26, 0, 0)), bevel=.008, mat=PW)
    sb((0, -.3, .72), (.88, .05, .24), WHT); sb((0, -.29, .72), (.94, .04, .3), BLD); word(m, Fr(q(0, -.326, .645), sf.R), 'OUR SHOP', .15, INK, 'shop', w=.78, lift=.004, mat=PA)
    tag(m, 'lot', 'shop', q(.42, -.3, .5), ['LOT', '1'], size=(.3, .42), col=C('#f8d24a'), ink=BLD, string=.12, h=.13)
    for x, y, l_ in ((-.3, -.3, .34), (.1, -.33, .22), (.38, .1, .4), (-.4, .15, .28)):
        o = q(x, y, 0); m.tube([o + V((0, 0, .04)), o - V((0, 0, l_ * .6)), o - V((0, 0, l_))], [.05, .022, .04], INK if l_ > .3 else BLD, 'shop', fuse=None, mat=LQ, n=7, sub=2)
    o = HA[1]; m.ell(o + V((0, -.02, -.02)), (.2, .2, .12), WHT, 'handL', rot=sf.R, fuse=None, mat=PA)
    for k, (dx, dy) in enumerate(((-.46, .06), (-.44, -.24), (-.18, -.5), (.16, -.5), (.5, -.16))):      # it does not mean to put it down
        a = o + sf.d(dx * .3, dy * .3 - .04, -.0); b_ = q(dx * .8, dy * .85 - .02, -.1); c = q(dx * 1.08, dy * 1.05 - .02, .06); e = q(dx * 1.0, dy * .9, .25)
        m.tube([a, b_, c, e], [.075, .068, .058, .04], WHT, 'handL', fuse=None, mat=PA, n=7, sub=2); m.cone(c.lerp(e, .7), e + (e - c).normalized() * .12, .05, .012, BLD, 'handL', n=7, mat=LQ)

    # ---- what he has sold already
    ch = [V((-.86, -.42, 2.86)), V((-.5, -.62, 2.42)), V((-.02, -.68, 2.14)), V((.46, -.6, 2.06)), V((.78, -.3, 2.2))]; pt = Path_(ch, .1)
    for k in range(26):
        u = 4 * (k + .5) / 26; m.torus(pt.pos(u), .052, .016, GLDD if k % 2 else GLD, 'chest', rot=basis(pt.tan(u).orthogonal(), pt.tan(u)) if k % 2 else basis(pt.tan(u).cross(pt.tan(u).orthogonal()), pt.tan(u)), n=6, m=3, mat=PW)
    for i, (u, w, c, ik) in enumerate(((.8, 'TOYS', TEA, WHT), (2.0, 'CAFE', CRM, BLD), (3.35, 'PETS', C('#e0a040'), INK))):
        o = pt.pos(u) + V((0, -.05, 0)); b = 'sg%d' % i; m.bone(b, o, 'chest'); f = Fr(o, (0, (7, -4, -8)[i], (-14, 0, 20)[i]))
        for s in (1, -1):
            m.cyl(o, f.p(.13 * s, 0, -.12), .01, GLDD, b, n=4, mat=PW)
        rbox(m, f.p(0, 0, -.27), (.66, .05, .36), c, b, rot=f.R, bevel=.02, mat=PA); word(m, Fr(f.p(0, -.025, -.365), f.R), w, .2, ik, b, (INK, WHT, CRM)[i], lift=.006, w=.5, mat=PA)
        dangle(m, [b], f.p(0, 0, -.3), freq=1.5, damp=.14, lim=45)
    # ---- in the pool: what is left of the stock
    for i, (x, y, r) in enumerate(((-1.18, -.78, (62, 12, 20)), (1.25, .5, (-20, 28, 60)))):
        f = Fr((x, y, .12), r); b = 'sunk%d' % i; m.bone(b, f.o, 'pool')
        if i == 0:
            rbox(m, f.o, (.62, .05, .34), WHT, b, rot=f.R, bevel=.015, mat=PW); word(m, Fr(f.p(0, -.025, -.075), f.R), 'CLOSED', .16, C('#c01f1c'), b, lift=.006, w=.54, mat=PA)
        else:
            for k in range(5):
                rbox(m, f.p(-.2 + .1 * k, 0, 0), (.025, .42, .3), C('#c8261d'), b, rot=f.R, bevel=.006, mat=PW)
            for z in (-.14, 0, .14):
                for s in (1, -1):
                    rbox(m, f.p(0, .21 * s, z), (.5, .03, .04), C('#c8261d'), b, rot=f.R, bevel=.008, mat=PW)
    for i, (x, y, r) in enumerate(((.85, -.95, .13), (-.75, -1.12, .09), (1.3, -.35, .1))):
        b = 'bub%d' % i; m.bone(b, (x, y, .03), 'pool'); m.ell((x, y, .05), (r, r, r * .8), BLD if i != 1 else INK2, b, fuse=None, mat=LQ)
    for i in range(2):                                                     # rings of light run out across it
        b = 'rip%d' % i; m.bone(b, (0, .1, .045), 'pool'); m.torus((0, .1, .06), 1.0, .022, HOT, b, n=36, m=3, mat='glow')
    for i, p in enumerate((HA[-1] + V((-.1, .4, -.3)), HA[1] + V((.1, .3, -.35)), V((.98, -.2, 2.3)))):
        b = 'dr%d' % i; m.bone(b, p, 'pool'); m.lathe([(0, -.07), (.045, -.03), (.05, .0), (.03, .06), (0, .16)], BLD, b, base=p, n=7, mat=LQ, thr=180)

    # ---- the blow: a crown of it
    FX = V((.2, -1.3, .1)); m.bone('hitfx', FX)
    for k in range(14):
        a = math.tau * k / 14; d = V((math.cos(a), math.sin(a), 1.1 if k % 2 else .7)).normalized(); o = FX + V((math.cos(a), math.sin(a), 0)) * .5
        m.lathe([(0, 0), (.09, .2), (.03, .55 + .1 * (k % 3)), (.055, .7 + .1 * (k % 3)), (0, .8 + .1 * (k % 3))], HOT if k % 2 else BLD, 'hitfx', base=o, axis=d, n=5, mat='glow' if k % 2 else LQ, thr=120)

    # ---- motion
    def wet(t, k=1.0, trail=False):                                        # trail: he is on the move, and it shows on the floor
        out = {'smear': P(loc=(.05 * sn(t, .5), 0, 0), rot=(0, 0, 5 * sn(t, .25)), s=(1 + .06 * sn(2 * t, .3), .95 + .12 * sn(2 * t), 1)) if trail else P(s=(.55, .12, .5))}
        for i in range(2):
            u = (t + .5 * i) % 1.0; out['rip%d' % i] = P(s=(.25 + 1.35 * u, .25 + 1.2 * u, max(.05, 1 - u)))
        for i in range(3):
            u = (t + .34 * i) % 1.0; out['bub%d' % i] = P(s=max(.02, 1.25 * ease(min(1, u / .8)) * (1 - seg(u, .86, .9))))
            u = (t + .3 * i + .1) % 1.0; z0 = m.bones['dr%d' % i][0].z; f = seg(u, 0, .35); g_ = max(0, (u - .35) / .4); out['dr%d' % i] = P(loc=(0, 0, -min(z0, 9 * g_ * g_ * .8 * z0 / 2)), s=max(.02, f * (1 - seg(u, .68, .76))))
        out['sunk0'] = P(loc=(0, 0, .02 * sn(t)), rot=(3 * sn(t, .2), 4 * sn(t), 0)); out['sunk1'] = P(loc=(0, 0, .02 * sn(t, .4)), rot=(4 * sn(t, .6), 3 * sn(t, .3), 0)); out['pool'] = P(s=(1 + .02 * k * sn(t), 1 + .02 * k * sn(t, .25), 1))
        return out
    nofx = {'hitfx': P(s=.02)}

    def patter(t, n, a=1.0):                                               # going once going twice who will give me five
        return {'jaw': P(rot=(a * (7 + 9 * abs(math.sin(math.pi * n * t)) * (.6 + .4 * math.sin(math.tau * t * 2))), 0, 0))}

    def idle(t):
        lk = bump(t, .3, .42, .68)                                         # looks at the shop, gives it a little shake
        return merge(nofx, wet(t), patter(t, 10, .3 + .8 * bump(t, .62, .7, .98)), {'body': P(rot=(1.0 * sn(t, .1), 1.6 * sn(t), 0), s=(1 - .012 * sn(2 * t), 1 - .012 * sn(2 * t), 1)), 'waist': P(loc=(0, 0, .03 * sn(2 * t)), rot=(1.5 * sn(2 * t, .1), -1.5 * sn(t, .1), 0)), 'chest': P(rot=(2 + 2 * sn(2 * t, .2), 1.5 * sn(t, .4), 4 * sn(t, .05) + 5 * lk)),
                                                                             'head': P(rot=(2 * sn(2 * t, .4) + 7 * lk, 3 * sn(t, .2) - 5 * lk, 5 * sn(t, .3) + 24 * lk)), 'armL': P(rot=(-4 - 3 * sn(2 * t, .3) - 10 * lk, 0, 0)), 'foreL': P(rot=(-3 * sn(2 * t) - 6 * lk, 0, 0)), 'handL': P(rot=(5 * sn(2 * t, .5), 4 * math.sin(t * 60) * lk, 5 * sn(t))),
                                                                             'armR': P(rot=(3 * sn(2 * t, .15), 2 * sn(t), 0)), 'handR': P(rot=(5 * sn(2 * t, .4), 5 * sn(t, .2), 0)), 'eyes': P(s=(1, 1, 1 - .9 * bump(t, .2, .215, .23)))})
    m.clip('idle', 3.2, idle, True)

    def move(t):                                                           # he does not walk: he is poured
        b = sn(2 * t)
        return merge(nofx, wet(t, 3, True), patter(t, 6, .5), {'pool': P(s=(.94 + .03 * b, 1.08 - .04 * b, 1.1)), 'body': P(loc=(.05 * sn(t), 0, 0), rot=(9 + 2 * b, 3 * sn(t), 0)), 'waist': P(rot=(4 + 3 * sn(2 * t, .2), 4 * sn(t, .2), 5 * sn(t))), 'chest': P(rot=(-3 + 3 * sn(2 * t, .4), -4 * sn(t, .3), -7 * sn(t, .1))), 'head': P(rot=(-8 - 3 * b, 0, 5 * sn(t, .2))), 'armL': P(rot=(-8 + 8 * sn(t, .3), 0, 0)), 'armR': P(rot=(-6 - 10 * sn(t, .3), 0, 0)), 'handR': P(rot=(8 * sn(t, .4), 0, 0))})
    m.clip('move', 1.1, move, True)

    def attack(t):                                                         # sold
        w = seg(t, 0, .27) * (1 - seg(t, .28, .39)); k = seg(t, .28, .39) * (1 - seg(t, .58, 1)); im = bump(t, .38, .43, .7); sh = math.sin(t * 95) * bump(t, .39, .42, .6)
        return merge(wet(t), {'hitfx': P(loc=(.2, -1.6, 0), s=max(.02, 1.15 * im)), 'body': P(loc=(0, .1 * w - .2 * k, 0), rot=(-7 * w + 9 * k, 0, 0)), 'waist': P(rot=(-8 * w + 12 * k, 0, -10 * w + 8 * k)), 'chest': P(rot=(-9 * w + 12 * k + sh, 0, -13 * w + 13 * k)), 'head': P(rot=(4 * w - 14 * k, 0, 18 * w - 14 * k)), 'jaw': P(rot=(16 * w + 26 * k, 0, 0)), 'eyes': P(s=1 + .15 * (w + k)),
                              'armR': P(rot=(-108 * w - 30 * k, 12 * w, 14 * k)), 'foreR': P(rot=(-26 * w + 4 * k, 0, 0)), 'handR': P(rot=(22 * w + 88 * k, 0, 0)), 'armL': P(rot=(14 * w - 6 * k, -14 * w - 10 * k, 0)), 'foreL': P(rot=(-8 * w, 0, 10 * w))})
    m.clip('attack', 0.66, attack, False)

    def hit(t):
        k = bump(t, 0, .24, 1); j = math.sin(t * 44) * (1 - t) * k
        return merge(nofx, wet(t), {'body': P(rot=(-5 * k, 2 * j, 0), s=(1 + .08 * k, 1 + .08 * k, 1 - .05 * k)), 'waist': P(rot=(-6 * k, 4 * j, 5 * k)), 'chest': P(rot=(-6 * k, 3 * j, 5 * k)), 'head': P(rot=(-10 * k, 8 * j, -12 * k)), 'jaw': P(rot=(24 * k, 0, 0)), 'armR': P(rot=(10 * k, 0, 0)), 'armL': P(rot=(-12 * k, -6 * k, 0)), 'eyes': P(s=(1, 1, 1 - .6 * k))})
    m.clip('hit', 0.36, hit, False)

    def rage(t):
        j = math.sin(math.tau * 10 * t); b = sn(2 * t)
        return merge(nofx, wet(2 * t, 4), patter(t, 12, 1.5), {'body': P(rot=(2 * b, 3 * sn(t), 0), s=(1 + .03 * b, 1 + .03 * b, 1.04)), 'waist': P(loc=(0, 0, .08 + .04 * b), rot=(3 * b, 0, 5 * sn(t))), 'chest': P(rot=(3 + 3 * b, .6 * j, 7 * sn(t))), 'head': P(rot=(4 * b, 1.5 * j, 8 * sn(t, .1))), 'eyes': P(s=1.15 + .05 * j),
                                                                   'armR': P(rot=(-62 + 10 * b, 8, 0)), 'foreR': P(rot=(-14, 0, 0)), 'handR': P(rot=(38 - 18 * b, 0, 0)), 'armL': P(rot=(-30 - 10 * b, -12, 0)), 'foreL': P(rot=(-14, 0, 8 * b)), 'handL': P(rot=(0, 5 * j, 0))})
    m.clip('rage', 1.2, rage, True)

    def cast(t):
        """Attention, shoppers: the lot goes up over his head and the patter starts."""
        b = sn(2 * t); j = math.sin(math.tau * 8 * t)
        return merge(nofx, wet(2 * t, 3), patter(t, 16, 1.9), {'body': P(rot=(-3 + b, 0, 0), s=(1, 1, 1.05)), 'waist': P(loc=(0, 0, .1 + .03 * b), rot=(-4, 0, 0)), 'chest': P(rot=(-5 + 1.5 * b, .4 * j, 6 + 3 * sn(t))), 'head': P(rot=(-6 + 3 * b, j, -5 + 5 * sn(t, .1))), 'eyes': P(s=1.1 + .08 * b),
                                                                   'armL': P(rot=(-74 + 5 * b, -18, 0)), 'foreL': P(rot=(-20, 0, 0)), 'handL': P(rot=(80, 3 * j, 0)), 'armR': P(rot=(-28 + 6 * b, 14, 0)), 'foreR': P(rot=(-10, 0, 0)), 'handR': P(rot=(34 + 9 * b, 0, 0))})
    m.clip('cast', 1.6, cast, True)

    # death: liquidated. He goes down into his own pool; the wig floats, the gavel falls, and the little shop lands on
    # its feet with the lights on
    tg = {'shop': ((.35, -1.55, .06), (-8, 6, -20), .34, .58, dict(arc=.5, hop=.12)), 'gavel': ((-1.55, -.9, .42), (84, 0, -30), .32, .56, dict(arc=.3, hop=.08)), 'waist': ((0, .12, -3.6), (6, 0, 0), .2, .86, dict(hop=0, )), 'head': ((-.35, .35, -.1), (-14, 12, 24), .22, .82, dict(hop=.03))}

    def last(t):
        r = seg(t, .02, .16); d = seg(t, .25, .85); sh = math.sin(t * 80) * r * (1 - d); br = seg(t, .8, .95)
        return merge(nofx, wet(t, 2), {'dr%d' % i: P(s=.02) for i in range(3)}, {'pool': P(s=(1 + .35 * d, 1 + .3 * d, 1)), 'body': P(loc=(0, 0, -1.7 * d), rot=(0, 2 * sh, 0)), 'chest': P(rot=(-10 * r, 3 * sh, 0)), 'head': P(rot=(-10 * r, 5 * sh, 0)), 'jaw': P(rot=(34 * r, 0, 0)), 'eyes': P(s=max(.02, 1 - seg(t, .6, .8))),
                                       'armR': P(rot=(-90 * r, 20 * r, 0)), 'foreR': P(rot=(-20 * r, 0, 0)), 'armL': P(rot=(-100 * r, -20 * r, 0)), 'foreL': P(rot=(-20 * r, 0, 0))})
    scatter2(m, tg, 2.6, last, hop=0.05, g=1.6)


def _lining(pc, c, col):
    """Paint the side of a sheet that looks at c."""
    v, fc = pc['v'], pc['fc']
    for i, f in enumerate(pc['f']):
        if pc['e'][i]:
            continue
        n = (v[f[1]] - v[f[0]]).cross(v[f[2]] - v[f[0]]); o = sum((v[k] for k in f), Vector()) / len(f)
        if n.dot(c - o) > 0:
            h = max(0.0, min(1.0, o.z / 3.2)); fc[i] = mix(dark(col, .55), col, h)
