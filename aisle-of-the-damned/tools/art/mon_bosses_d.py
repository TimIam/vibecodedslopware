"""The Loss Leader, second edition (it replaces the one in mon_bosses_b.py: this module is loaded after it).

An offer too good to be true, and it fishes with it. Under a hood edged with a bar code sits a face that is a per cent
sign; from the hood grows an anglerfish's rod with a shining FREE tag on the line; the mouth behind the tag is full of
the plastic barbs that hold price tags on. The cape is shingled with price tags that get redder toward the hem, the
board round its neck reads WAS $9 NOW $0, and where legs should be there is a sales chart, going down.
"""
import math, random
from monlib import *
from monlib_d import *
from monlib_d import _eul

rad = math.radians
X = Vector((1, 0, 0)); Y = Vector((0, 1, 0)); Z = Vector((0, 0, 1))


@model('boss_loss_leader', tris=27500, size=4.6)
def boss_loss_leader(m):
    VIO = C('#5b3192'); VIOL = C('#7446b0'); VIOD = C('#2c1650'); INK = C('#170d26'); IVO = C('#efe6cc'); IVOD = C('#c9b98f'); RED = C('#d62a22'); REDD = C('#8e1622'); YEL = C('#f8c622'); ORG = C('#f0861c')
    WHT = C('#f6f1e4'); STL = C('#a9b0ba'); GLOW = C('#ffc02c'); GRN = C('#3f8f5a')
    d_style(m, {'matte': 'srfw_cloth'}, low=0.12)
    m.voxel = 0.045; m.fuse_share = 1200
    CL, PA, BO, PW, RB = 'srfw_cloth', 'srfw_paper', 'srfw_bone', 'srfw_paint_worn', 'srfw_rubber'
    rnd = random.Random(9)

    # ---- bones
    HF = Fr((0, -0.42, 3.0), (-14, 0, 0))
    m.bone('body', (0, 0.12, 1.75)); m.bone('chest', (0, 0.12, 2.2), 'body'); m.bone('skirt', (0, 0.12, 2.1), 'chest')
    m.bone('head', (0, -0.1, 2.72), 'chest'); m.bone('jaw', HF.p(0, 0.12, -0.1), 'head'); m.bone('eyes', HF.p(0, -0.3, 0.38), 'head'); m.bone('maw', HF.p(0, -0.08, -0.2), 'head')
    m.bone('halo', (0, 0.5, 3.4), 'chest'); m.bone('spin', (0, 0.62, 3.86), 'halo')
    SH = {1: V((0.86, -0.05, 2.42)), -1: V((-0.86, -0.05, 2.42))}; EL = {1: V((1.5, -0.25, 2.12)), -1: V((-1.52, -0.3, 2.16))}; HA = {1: V((1.38, -1.02, 1.98)), -1: V((-1.42, -1.08, 2.06))}
    for s, L in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + L, SH[s], 'chest'); m.bone('fore' + L, EL[s], 'arm' + L); m.bone('hand' + L, HA[s], 'fore' + L)
    m.bone('gun', HA[1], 'handL')

    # ---- cape: a cloth cone, and the tags on it
    RR = [0.42, 0.92, 1.12, 1.28, 1.5, 1.78]; ZZ = [2.84, 2.58, 2.2, 1.8, 1.38, 0.98]
    lerp = lambda A, v: A[min(4, int(v))] + (A[min(4, int(v)) + 1] - A[min(4, int(v))]) * (v - min(4, int(v)))

    def SF(a, v):
        r = lerp(RR, v) * (1 + 0.035 * math.sin(a * 7) * v / 5); return V((r * math.sin(a), 0.14 - r * 0.86 * math.cos(a), lerp(ZZ, v)))
    A0, A1, NC = rad(42), rad(318), 7
    ca = lambda c: A0 + (A1 - A0) * (c + 0.5) / NC
    for c in range(NC):
        m.bone('ca%d' % c, SF(ca(c), 1.6), 'chest'); m.bone('cb%d' % c, SF(ca(c), 3.2), 'ca%d' % c)
        dangle(m, ['ca%d' % c, 'cb%d' % c], SF(ca(c), 5), freq=1.15, damp=0.3, hang=0.15, floor=0.05, lim=42,
               drive=lambda cl, t, c=c: V((math.sin(ca(c)), -math.cos(ca(c)), 0.25)) * (1.6 + 1.6 * sn(2 * t, 0.13 * c)))

    def cw(i, j):
        k = i / 2 - 0.5; lo = max(0, min(NC - 1, int(math.floor(k)))); hi = max(0, min(NC - 1, int(math.ceil(k)))); w = {}
        for c in (lo, hi):
            for b, q in ({0: {'chest': 1}, 1: {'chest': 1}, 2: {'chest': .5, 'ca%d' % c: .5}, 3: {'ca%d' % c: 1}, 4: {'ca%d' % c: .3, 'cb%d' % c: .7}, 5: {'cb%d' % c: 1}}[j]).items():
                w[b] = w.get(b, 0) + 0.5 * q
        return w
    g = [[SF(A0 + (A1 - A0) * i / (2 * NC), v) + V((0, 0, -0.18 if v == 5 and i % 2 else 0)) for v in range(6)] for i in range(2 * NC + 1)]
    sheet(m, g, 0.05, VIO, mat=CL, w=cw, colf=lambda i, j: mix(VIOL, VIOD, j / 5), hem=YEL)
    GR = [YEL, C('#f8ad20'), ORG, C('#e8591f'), C('#cf2a26'), C('#9c1730')]
    for r, (v, n, w, h) in enumerate(((0.55, 10, 0.36, 0.42), (1.2, 13, 0.38, 0.48), (1.85, 15, 0.4, 0.5), (2.5, 16, 0.43, 0.52), (3.2, 17, 0.46, 0.56), (3.95, 18, 0.48, 0.6))):
        for k in range(n):
            u = (k + 0.5) / n; a = A0 + (A1 - A0) * u + rnd.uniform(-0.02, 0.02); p, q = SF(a, v), SF(a, v + 0.6)
            up = (p - q).normalized(); tn = V((math.cos(a), 0.86 * math.sin(a), 0)).normalized(); nr = up.cross(tn); nr = -nr if nr.dot(V((math.sin(a), -math.cos(a), 0.3))) < 0 else nr
            up = (up - nr * 0.16).normalized(); xx = (-nr).cross(up)
            f = Fr(p + nr * (0.05 + 0.026 * (k % 2)), basis(up, xx)); f = Fr(f.o, f.r((0, rnd.uniform(-6, 6), 0)))
            c = max(0, min(NC - 1, int(u * NC))); bn = 'chest' if v < 1.5 else ('ca%d' % c if v < 3 else 'cb%d' % c)
            hw = w / 2; col = mix(GR[r], WHT, 0.75) if (k * 5 + r * 3) % 11 == 0 else GR[r]
            # what became of this one: 0 left empty, 1 bar code, 2 the old price struck out, 3 torn, 4 stained
            q_ = k // 2; kind = 0 if k % 2 else ((1, 2, 3, 1, 4, 2), (2, 4, 1, 3, 1, 2, 4), (4, 1, 2, 0, 3, 1, 2, 4), (1, 3, 2, 1, 0, 4, 2, 1), (3, 0, 1, 2, 0, 4, 0, 1, 2), (0, 2, 0, 4, 1, 0, 3, 0, 1))[r][q_]
            low_ = [(-hw, -h), (hw * .3, -h), (hw * .42, -h * .86), (hw * .7, -h * .84), (hw * .78, -h * .68), (hw, -h * .64)] if kind == 3 else [(-hw, -h), (hw, -h)]
            plate(m, f, low_ + [(hw, -hw * 0.55), (hw * 0.5, 0), (-hw * 0.5, 0), (-hw, -hw * 0.55)], 0.026, col, bn, 0.008, mat=PA)
            bar_ = lambda x0, x1, z0, z1: [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
            if kind == 1:
                xs_, x_ = [], -hw * .74
                for wd_ in (.05, .09, .04, .13, .05, .09, .04, .12):
                    xs_.append(bar_(x_, x_ + wd_ * w, -h * .82, -h * .44)); x_ += (wd_ + .045) * w
                flat(m, f, [bar_(-hw * .84, hw * .86, -h * .9, -h * .38)], WHT, bn, PA, .029); flat(m, f, xs_, INK, bn, PA, .032)
            elif kind == 2:
                word(m, Fr(f.p(0, 0, -h * .88), f.R), ('$99', '$40', '$75')[(q_ + r) % 3], h * .3, INK, bn, mat=PA, lift=.03, w=w * .74, fat=.2)
                flat(m, f, [[(-hw * .8, -h * .9), (-hw * .76, -h * .945), (hw * .82, -h * .54), (hw * .78, -h * .495)]], YEL if r > 3 else REDD, bn, PA, .035)
            elif kind == 3:
                flat(m, f, [bar_(-hw * .76, hw * .5, -h * .5, -h * .42), bar_(-hw * .76, hw * .16, -h * .64, -h * .56)], INK, bn, PA, .031)
            elif kind == 4:
                bl_ = lambda s_: [(-hw * .12 + s_ * hw * (.62 + .1 * math.sin(2.7 * i + k)) * math.cos(math.tau * i / 9), -h * .64 + s_ * h * (.27 + .05 * math.sin(3.1 * i + r)) * math.sin(math.tau * i / 9)) for i in range(9)]
                flat(m, f, [bl_(1)], mix(col, INK, .5), bn, PA, .029); flat(m, f, [bl_(.8)], mix(col, INK, .26), bn, PA, .032)
            flat(m, f, [[(0.035 * math.cos(x), -0.07 + 0.035 * math.sin(x)) for x in [math.tau * i / 5 for i in range(5)]]], INK, bn, PA, 0.032)
            if k % 2:                                                      # the ones on top of their neighbours, and on the half that the row above leaves bare
                word(m, Fr(f.p(0, 0, -h * 0.93), f.R), ('$9', '-10%', '$4', '-50%', '$1', '-75%')[(k // 2 + 2 * r) % 6], h * 0.35, REDD if r < 4 or col != GR[r] else YEL, bn, mat=PA, lift=0.032, w=w * 0.84, fat=.22)
    # the body under it, thinning out to nothing
    rings(m, (0, 0.14, 1.28), Z, [(0.06, 0.0), (0.24, 0.12), (0.42, 0.4), (0.6, 0.72), (0.78, 1.05), (0.8, 1.25), (0.5, 1.46)], [INK, VIOD, VIOD, VIO, VIO, VIO], VIOD, 'skirt', n=16, mat=CL, sq=0.8, thr=80)

    # ---- hood, bar code round the rim
    ax = HF.d(0, -1, 0)
    rings(m, HF.p(0, 0, 0.06), ax, [(0.05, -0.86), (0.34, -0.72), (0.62, -0.4), (0.78, 0.0), (0.8, 0.3), (0.74, 0.32), (0.7, 0.05), (0.55, -0.2), (0.0, -0.26)], [VIO, VIO, VIOL, VIOL, VIOL, INK, INK, INK], VIO, 'head', n=22, mat=CL, x=HF.d(1, 0, 0), sq=1.06, thr=80)
    m.tube([HF.p(0.05, 0.3, 0.44), HF.p(0.42, 0.56, 0.4), HF.p(0.78, 0.62, 0.24), HF.p(0.98, 0.54, -0.06)], [0.4, 0.26, 0.13, 0.03], VIO, 'head', fuse=None, mat=CL, n=10, sub=3)
    a = 0.0; k = 0; WD = [0.10, 0.05, 0.14, 0.05, 0.08, 0.17, 0.05, 0.11]
    while a < math.tau - 0.03:
        wd = min(WD[k % 8] * 1.15, math.tau - a); q = a + wd / 2; rr = 0.8
        rbox(m, HF.p(rr * math.cos(q), -0.32, 0.06 + rr * 1.06 * math.sin(q)), (0.13, 0.1, wd * rr * 1.04), WHT if k % 2 else INK, 'head', rot=HF.R @ Matrix.Rotation(-q, 3, 'Y'), bevel=0.008, mat=PA)
        a += wd; k += 1

    # ---- the face is a per cent sign, over the widest smile in retail. It cannot stop smiling: the corners are pinned up
    plate(m, Fr(HF.p(0, 0.02, 0.06), HF.R), [(0.72 * math.cos(math.tau * i / 18), 0.77 * math.sin(math.tau * i / 18)) for i in range(18)], 0.03, INK, 'head', 0.01, mat=CL, back=False)
    for s, dz in ((-1, 0.055), (1, -0.035)):
        m.torus(HF.p(0.335 * s, -0.24, 0.38 + dz), 0.165, 0.058, GLOW, 'eyes', rot=HF.r((90, 0, 0)), n=16, m=6, mat='glow')
        m.ball(HF.p(0.335 * s - .02 * s, -0.27, 0.36 + dz), 0.055, GLOW, 'eyes', mat='glow', sub=2)
        m.tube([HF.p(.12 * s, -.27, .575 + dz), HF.p(.33 * s, -.32, .675 + dz), HF.p(.52 * s, -.25, .63 + dz)], [.035, .06, .03], VIOL, 'head', fuse=None, mat=CL, n=7, sub=2)
    rbox(m, HF.p(0, -0.26, 0.37), (0.075, 0.06, 0.5), GLOW, 'eyes', rot=HF.r((0, 24, 0)), bevel=0.02, mat='glow')
    DULL = C('#a8761c')                                                    # the same sign with the current off: it is there all along, inside the lit one
    for s, dz in ((-1, 0.055), (1, -0.035)):
        m.torus(HF.p(0.335 * s, -0.235, 0.38 + dz), 0.165, 0.045, DULL, 'head', rot=HF.r((90, 0, 0)), n=16, m=5, mat=PA); m.ball(HF.p(0.335 * s - .02 * s, -0.255, 0.36 + dz), 0.042, DULL, 'head', mat=PA, sub=1)
    rbox(m, HF.p(0, -0.25, 0.37), (0.055, 0.05, 0.47), DULL, 'head', rot=HF.r((0, 24, 0)), bevel=0.012, mat=PA)
    W_ = .6; zu = lambda x: -.17 + .27 * (x / W_) ** 2; zl = lambda x: -.56 + .66 * (x / W_) ** 2; yy = lambda x: -.33 + .22 * x * x
    xs = [W_ * k / 7 for k in range(-7, 8)]
    vs = [HF.p(x, yy(x) + .16, z) for x in xs for z in (zl(x) - .02, zu(x) + .03)]; push(m, vs, [[2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1] for k in range(14)], GLOW, 'maw', 'glow')
    plate(m, Fr(HF.p(0, -.02, -.3), HF.r((-86, 0, 0))), [(-0.5, -0.1), (0.5, -0.1), (0.42, 0.18), (0.2, 0.28), (-0.2, 0.28), (-0.42, 0.18)], 0.04, INK, 'jaw', 0.01, mat=CL)
    curl = lambda z, up: [(-.6, z(-W_) + .0), (-.42, z(-.42)), (-.2, z(-.2)), (0, z(0)), (.2, z(.2)), (.42, z(.42)), (.6, z(W_))]
    m.tube([HF.p(x, yy(x) - .05, z - .03) for x, z in curl(zl, 0)], [.045, .062, .075, .08, .075, .062, .045], VIOL, 'jaw', fuse=None, mat=CL, n=8, sub=3)
    m.tube([HF.p(-.655, -.24, .37), HF.p(-.71, -.26, .27)] + [HF.p(x, yy(x) - .05, z + .03) for x, z in curl(zu, 1)] + [HF.p(.71, -.26, .27), HF.p(.655, -.24, .37)], [.012, .035, .062, .056, .05, .05, .05, .056, .062, .035, .012], VIOL, 'head', fuse=None, mat=CL, n=8, sub=3)
    for s in (1, -1):                                                      # cheeks, and the tag pins that hold the smile where it is
        m.ell(HF.p(.625 * s, -.25, .12), (.1, .085, .1), VIOL, 'head', rot=HF.R, fuse=None, mat=CL, sub=2)
        a_, b_ = HF.p(.6 * s, -.34, .15), HF.p(.75 * s, -.38, .33); m.cyl(a_, b_, .014, IVO, 'head', n=5, mat=BO); rbox(m, b_, (.13, .03, .035), RED, 'head', rot=HF.r((0, 40 * s, 0)), bevel=.008, mat=BO); m.ball(a_, .03, IVO, 'head', mat=BO, sub=1)
    for k in range(9):                                                     # big flat shop-window teeth, one of them sold
        x = -.46 + .115 * k; g_ = zu(x) - zl(x); L = g_ * (.5, .58, .48, .56)[k % 4]; c = C('#fffaf0') if k % 4 else IVO
        if k == 5:
            c = YEL
        rbox(m, HF.p(x, yy(x) + .02, zu(x) - L / 2 + .02), (.108, .06, L), c, 'head', rot=HF.r((0, -28 * x, 12 * x)), bevel=.02, mat=PA, grime=0, wear=0, fn=lambda v, L=L: V((v.x * (1 + .3 * v.z / L), v.y, v.z)))
    for k in range(8):
        x = -.4 + .115 * k; g_ = zu(x) - zl(x); L = g_ * (.46, .38, .5)[k % 3]; o = HF.p(x, yy(x) + .05, zl(x) - .02)
        if k in (2, 6):                                                    # two are tag barbs
            m.cone(o, HF.p(x, yy(x) + .02, zl(x) + L * 1.25), .045, .016, IVO, 'jaw', n=6, mat=BO); rbox(m, HF.p(x, yy(x) + .02, zl(x) + L * 1.25), (.12, .035, .035), IVO, 'jaw', rot=HF.R, bevel=.01, mat=BO)
        else:
            rbox(m, HF.p(x, yy(x) + .05, zl(x) + L / 2 - .02), (.1, .055, L), C('#fffaf0') if k % 3 else IVO, 'jaw', rot=HF.r((0, -30 * x, 12 * x)), bevel=.018, mat=PA, grime=0, wear=0, fn=lambda v, L=L: V((v.x * (1 - .3 * v.z / L), v.y, v.z)))

    # ---- the lure
    lp = [HF.p(0.1, -0.1, 0.86), HF.p(0.22, -0.18, 1.35), HF.p(0.62, -0.42, 1.56), HF.p(1.04, -0.78, 1.36)]
    m.bone('rod0', lp[0], 'head'); m.bone('rod1', lp[1], 'rod0'); m.bone('rod2', lp[2], 'rod1')
    hose(m, lp, [0.085, 0.06, 0.045, 0.03], IVO, bones=['rod0', 'rod1', 'rod2'], n=7, sub=3, mat=BO)
    rings(m, HF.p(0.09, -0.09, 0.8), (lp[1] - lp[0]), [(0.2, 0), (0.17, 0.06), (0.1, 0.12), (0.08, 0.2)], None, VIOD, 'head', n=9, mat=CL)
    for q in (0.9, 1.6, 2.3):
        t_ = Path_(lp, 0.05); rings(m, t_.pos(q), t_.tan(q), [(0.075, -0.03), (0.085, 0), (0.075, 0.03)], None, RED, 'rod%d' % min(2, int(q)), n=7, mat=PA)
    dangle(m, ['rod1', 'rod2'], lp[3], freq=2.6, damp=0.14, hang=0.0, lim=26)
    LT = lp[3]; m.bone('line', LT, 'rod2'); m.bone('lure', LT + V((0, 0, -0.42)), 'line'); LF = Fr(LT + V((0, 0, -0.42)), (10, 0, 0))
    m.cyl(LT, LT + V((0, 0, -0.42)), 0.016, IVO, 'line', n=4, mat=BO)
    dangle(m, ['line'], LT + V((0, 0, -0.42)), freq=1.5, damp=0.45, plumb=16); dangle(m, ['lure'], LF.p(0, 0, -0.45), freq=2.0, damp=0.45, hang=0.9, plumb=14, yaw=(LF.d(0, -1, 0), 42))
    tp = [(-0.31, -0.74), (0.31, -0.74), (0.31, -0.17), (0.16, 0.0), (-0.16, 0.0), (-0.31, -0.17)]
    plate(m, Fr(LF.p(0, 0.02, 0), LF.R), [(x * 1.13, (z + 0.37) * 1.1 - 0.37) for x, z in tp], 0.05, RED, 'lure', 0.012, mat=PA); plate(m, LF, tp, 0.05, GLOW, 'lure', 0.012, mat='glow')
    word(m, Fr(LF.p(0, 0, -0.5), LF.R), 'FREE', 0.25, REDD, 'lure', mat=PA, lift=0.056, w=0.54, fat=.22)
    bk_ = Fr(LF.p(0, .02, 0), LF.r((0, 0, 180))); plate(m, Fr(bk_.p(0, .03, 0), bk_.R), tp, .05, YEL, 'lure', .012, mat=PA, back=False)     # and the other side of the offer
    word(m, Fr(bk_.p(0, 0, -.4), bk_.R), 'FREE', .2, REDD, 'lure', mat=PA, lift=.03, w=.5, fat=.22)
    for z, w_ in ((-.53, 'TERMS'), (-.66, 'APPLY')):
        word(m, Fr(bk_.p(0, 0, z), bk_.R), w_, .085, REDD, 'lure', mat=PA, lift=.03, w=.42, fat=.2)
    m.torus(LF.p(0, -0.03, -0.09), 0.055, 0.018, INK, 'lure', rot=LF.r((90, 0, 0)), n=8, m=4, mat=PA)
    m.tube([LF.p(0.2, 0.0, -0.76), LF.p(0.22, 0, -0.98), LF.p(0.08, 0, -1.1), LF.p(-0.07, 0, -0.98)], [0.03, 0.03, 0.03, 0.022], STL, 'lure', fuse=None, mat=PW, n=5, sub=3); m.cone(LF.p(-0.07, 0, -0.98), LF.p(-0.05, 0, -0.82), 0.05, 0.004, STL, 'lure', n=4, mat=PW)

    # ---- the halo: a sale burst
    BF = Fr((0, 0.66, 3.86), (-30, 0, 0))
    bent = {4: 34, 11: -28, 17: 24}                                        # thick card with a cut edge, and a few of its points have been knocked about
    plate(m, BF, [((1.36 if i % 2 == 0 and i // 2 not in bent else 1.05) * math.sin(math.pi * i / 18), (1.36 if i % 2 == 0 and i // 2 not in bent else 1.05) * math.cos(math.pi * i / 18)) for i in range(36)], .085, YEL, 'spin', .026, mat=PA, col2=C('#c98a1a'), thr=30)
    for i_, dg in bent.items():
        a = math.tau * i_ / 18; g_ = Fr(BF.p(1.0 * math.sin(a), 0, 1.0 * math.cos(a)), BF.R @ Matrix.Rotation(a, 3, 'Y') @ Matrix.Rotation(rad(dg), 3, 'X')); plate(m, g_, [(-.19, -.02), (.19, -.02), (.02, .36), (-.02, .36)], .08, YEL, 'spin', .02, mat=PA, col2=C('#c98a1a'), thr=30)
    burst(m, Fr(BF.p(0, -0.085, 0), BF.R), 0.93, 1.04, 18, WHT, 'spin', PA, 0.03)
    for s in (1, -1):                                                      # and what holds it up: two shelf brackets, screwed to its back and to the shoulders
        q = [V((.62 * s, .56, 2.46)), V((.64 * s, .66, 2.84)), V((.7 * s, .68, 3.16)), BF.p(.73 * s, .075, -.36), BF.p(.73 * s, .075, -.1)]
        m.tube(q, [.05, .045, .042, .042, .042], STL, 'halo', fuse=None, mat=PW, n=6, sub=3)
        rbox(m, BF.p(.73 * s, .06, -.2), (.15, .05, .4), STL, 'halo', rot=BF.R, bevel=.014, mat=PW)
        for z in (-.33, -.07):
            m.ball(BF.p(.73 * s, .1, z), .036, IVOD, 'halo', mat=PW, sub=1)
    dsk = [(0.86 * math.cos(math.tau * i / 20), 0.86 * math.sin(math.tau * i / 20)) for i in range(20)]
    plate(m, Fr(BF.p(0, -0.09, 0), BF.R), dsk, 0.05, RED, 'halo', 0.012, mat=PA)
    word(m, Fr(BF.p(0, -0.14, 0.14), BF.R), 'SALE', 0.46, YEL, 'halo', REDD, mat=PA, lift=0.012, w=1.3, fat=.22)

    bk = Fr(BF.p(0, .012, 0), BF.R @ Matrix.Rotation(math.pi, 3, 'Z')); plate(m, Fr(bk.p(0, 0, 0), bk.R), dsk, .04, C('#a81c26'), 'halo', .012, mat=PA, back=False)
    for z, w_, h_, c in ((.44, 'ALL', .27, YEL), (.06, 'SALES', .29, WHT), (-.3, 'FINAL', .27, YEL)):
        word(m, Fr(bk.p(0, -.04, z), bk.R), w_, h_, c, 'halo', REDD, w=(.85, 1.35, 1.1)[('ALL', 'SALES', 'FINAL').index(w_)], mat=PA)
    # ---- somebody has been praying to it: candles in their own wax on the shoulders
    for i, (x, y, z, h_, r_) in enumerate(((.66, .02, 2.72, .42, .1), (.9, .2, 2.58, .27, .115), (.6, .36, 2.7, .24, .09), (-.68, .04, 2.7, .28, .11), (-.92, .18, 2.58, .44, .095), (-.58, .36, 2.7, .34, .1))):
        o = V((x, y, z)); ax_ = V((.12 * (1 if x > 0 else -1), .02, 1)); rings(m, o - V((0, 0, .06)), ax_, [(r_ * 1.9, 0), (r_ * 1.5, .05), (r_ * 1.02, .1), (r_ * 1.06, h_), (r_ * .9, h_ + .03), (r_ * .4, h_ + .01)], [IVOD, IVO, IVO, light(IVO, .3), IVOD], IVO, 'chest', n=9, mat=BO, thr=70)
        t_ = o - V((0, 0, .06)) + ax_.normalized() * (h_ + .02)
        for k in range(2):
            a = 2.1 * i + 2.6 * k; e_ = V((math.sin(a) * r_, -math.cos(a) * r_, 0)); m.cone(t_ + e_ * .95, t_ + e_ * 1.15 - V((0, 0, h_ * (.45 + .3 * k))), .02, .032, IVO, 'chest', n=5, mat=BO, thr=100)
        b = 'fl%d' % i; m.bone(b, t_ + V((0, 0, .02)), 'chest'); m.lathe([(0, 0), (.05, .06), (.042, .12), (0, .28)], GLOW, b, base=t_ + V((0, 0, .02)), n=6, mat='glow', thr=180)
    # stitches: the hood was a better mascot once
    for k in range(7):
        a = rad(50 + 13 * k); q = HF.p(.79 * math.cos(a) * 1.0, .1 + .03 * (k % 2), .06 + .79 * 1.06 * math.sin(a)); rbox(m, q, (.03, .2, .03), IVO, 'head', rot=HF.R @ Matrix.Rotation(-a, 3, 'Y'), bevel=.008, mat=PA)

    # ---- arms
    for s, L in ((1, 'L'), (-1, 'R')):
        d2 = (HA[s] - EL[s]).normalized()
        pinstripe(m, [V((0.6 * s, 0.05, 2.5)), SH[s], SH[s].lerp(EL[s], 0.6), EL[s], HA[s] - d2 * 0.12], [0.2, 0.3, 0.23, 0.21, 0.33], VIO, VIOL, ['arm' + L, 'arm' + L, 'arm' + L, 'fore' + L], k=7, sub=3, thin=0.3)
        rings(m, HA[s] - d2 * 0.2, d2, [(0.3, 0), (0.37, 0.02), (0.37, 0.12), (0.26, 0.13), (0.2, 0.02), (0, 0.0)], [YEL, YEL, YEL, INK, INK], VIOD, 'fore' + L, n=14, mat=CL)
        dr = [EL[s] + V((0, 0, -0.16)), EL[s].lerp(HA[s], 0.5) + V((0, 0, -0.22)), HA[s] - d2 * 0.14 + V((0, 0, -0.3))]     # the sleeve's hanging tail
        m.bone('sl' + L, dr[2] + V((0, 0, 0.12)), 'fore' + L); plate(m, Fr(dr[2] + V((0, 0.06, 0.1)), basis(Z, d2)), [(-0.62, 0.0), (0.03, 0.05), (0.05, -0.32), (-0.1, -0.62), (-0.22, -0.34), (-0.36, -0.44)], 0.04, VIOD, 'sl' + L, 0.01, mat=CL)
        dangle(m, ['sl' + L], dr[2] + V((0, 0, -0.5)), freq=1.4, damp=0.16, lim=50)
        m.ell(HA[s] + d2 * 0.08, (0.14, 0.17, 0.1), IVO, 'hand' + L, mat=BO)
    h, d2 = HA[-1], (HA[-1] - EL[-1]).normalized()                         # the free hand: come closer
    for k in range(4):
        b = 'f%d' % k; o = h + V((-0.13 + 0.09 * k, -0.17, 0.04)); m.bone(b, o, 'handR'); sp = -0.16 + 0.11 * k
        q = [o, o + V((sp * 0.6, -0.24, 0.12)), o + V((sp * 1.2, -0.46, 0.05)), o + V((sp * 1.4, -0.6, -0.16))]
        m.tube(q[:3], [0.05, 0.042, 0.036], IVO, b, fuse=None, mat=BO, n=6, sub=2); m.tube(q[2:], [0.045, 0.006], IVOD, b, fuse=None, mat=BO, n=5, sub=2)
        for z in q[1:3]:
            m.ball(z, 0.055, IVO, b, mat=BO, sub=1)
    m.tube([h + V((0.12, -0.02, 0)), h + V((0.3, -0.16, 0.08)), h + V((0.34, -0.36, 0.0))], [0.05, 0.042, 0.008], IVO, 'handR', fuse=None, mat=BO, n=6, sub=2)
    # the price gun
    G = Fr(HA[1] + V((0, -0.16, 0.05)), (6, 0, 4)); gb = lambda c, sz, col, mat=PW, rot=(0, 0, 0), bv=0.03, bn='gun': rbox(m, G.p(*c), sz, col, bn, rot=G.r(rot), bevel=bv, mat=mat)
    gb((0, 0.0, -0.04), (0.13, 0.17, 0.42), INK, RB, (-14, 0, 0)); gb((0, -0.12, 0.28), (0.24, 0.66, 0.28), YEL); gb((0, -0.12, 0.44), (0.17, 0.5, 0.08), RED); gb((0, -0.5, 0.22), (0.2, 0.16, 0.18), INK, RB); gb((0, -0.2, 0.02), (0.05, 0.05, 0.24), RED, PW, (22, 0, 0), 0.012)
    rings(m, G.p(-0.1, 0.16, 0.5), G.d(1, 0, 0), [(0.0, 0), (0.19, 0), (0.19, 0.2), (0.0, 0.2)], None, WHT, 'gun', n=14, mat=PA, thr=40)
    for s in (1, -1):
        rings(m, G.p(0.1 * s, 0.16, 0.5), G.d(s, 0, 0), [(0.0, 0), (0.1, 0.0), (0.1, 0.03), (0, 0.035)], None, RED, 'gun', n=10, mat=PW)
    for k in range(3):
        gb((0, -0.62 - 0.17 * k, 0.17 - 0.03 * k * k), (0.17, 0.15, 0.015), WHT if k % 2 == 0 else YEL, PA, (6 + 10 * k, 0, 0), 0.003)
    for k in range(4):
        m.cap(HA[1] + V((-0.09, -0.24, 0.12 - 0.075 * k)), HA[1] + V((0.09, -0.25, 0.11 - 0.075 * k)), 0.038, 0.036, IVO, 'handL', mat=BO)

    # ---- the board round its neck
    m.bone('board', (0, -0.62, 2.32), 'chest'); bf = Fr((-0.2, -0.8, 2.36), (-16, 5, 0)); L = 0.24
    for s in (1, -1):
        m.cyl((0.42 * s - 0.1, -0.42, 2.52), bf.p(0.34 * s, 0, -L), 0.018, IVO, 'board', n=4, mat=PA)
    rbox(m, bf.p(0, 0, -L - 0.3), (0.98, 0.07, 0.66), INK, 'board', rot=bf.R, bevel=0.02, mat=PA)
    for x, z, w, h_ in ((0, 0.02, 1.04, 0.07), (0, -0.62, 1.04, 0.07), (0.49, -0.3, 0.07, 0.68), (-0.49, -0.3, 0.07, 0.68)):
        rbox(m, bf.p(x, -0.02, -L + z), (w, 0.09, h_), ORG, 'board', rot=bf.R, bevel=0.018, mat=PW)
    txt(m, Fr(bf.p(0, -0.035, -L - 0.25), bf.R), 'WAS $9', 0.17, WHT, 'board', mat=PA, lift=0.01, w=0.8, th=0.036); word(m, Fr(bf.p(0, -0.035, -L - 0.55), bf.R), 'NOW $0', 0.23, YEL, 'board', mat=PA, lift=0.01, w=0.86, fat=.22)
    rbox(m, bf.p(0.02, -0.06, -L - 0.165), (0.86, 0.02, 0.035), RED, 'board', rot=bf.r((0, -7, 0)), bevel=0.004, mat=PA)
    dangle(m, ['board'], bf.p(0, 0, -L - 0.5), freq=1.2, damp=0.16, lim=36)

    # ---- the chart it stands on: sales, going down
    ch = [V(p) for p in ((-0.4, 0.1, 1.78), (-0.1, 0.0, 1.06), (0.3, -0.12, 1.4), (0.68, -0.26, 0.7), (0.94, -0.36, 0.98), (1.24, -0.48, 0.44))]
    TB = ['tail%d' % i for i in range(5)]
    for i in range(5):
        m.bone(TB[i], ch[i], 'body' if i == 0 else TB[i - 1])
        dr = (ch[i + 1] - ch[i]).normalized(); beam(m, ch[i] - dr * 0.09, ch[i + 1] + dr * 0.09, 0.22, 0.24, RED, TB[i], side=(0, 1, 0), bevel=0.03, mat=PW, seg=0.3)
        if i:
            rings(m, ch[i] + V((0, -0.13, 0)), (0, -1, 0), [(0.10, -0.29), (0.125, -0.27), (0.125, 0.0), (0.09, 0.03), (0, 0.03)], None, WHT, TB[i], n=10, mat=PA)
    dr = (ch[5] - ch[4]).normalized(); sd = dr.cross(Y).normalized(); af = Fr(ch[5], basis(-dr, sd if sd.x > 0 else -sd))
    plate(m, Fr(af.p(0, 0.12, 0), af.R), [(0.0, -0.37), (0.38, 0.14), (0.0, 0.05), (-0.38, 0.14)], 0.24, RED, TB[4], 0.03, mat=PW)

    # ---- loose tags in its wake
    for g_ in range(2):
        b = 'orb%d' % g_; m.bone(b, (0, 0.1, 0.9 + 0.5 * g_), 'body')
        for k in range(5):
            a = math.tau * (k + 0.5 * g_) / 5; R = 2.0 + 0.2 * (k % 2); f = Fr((R * math.sin(a), 0.1 - R * math.cos(a), 0.55 + 0.42 * g_ + 0.22 * (k % 3)), (rnd.uniform(-50, -20), rnd.uniform(-25, 25), math.degrees(a)))
            plate(m, f, [(-0.11, -0.3), (0.11, -0.3), (0.11, -0.06), (0.05, 0), (-0.05, 0), (-0.11, -0.06)], 0.02, GR[(k + g_) % 5], b, 0.006, mat=PA)
    # a bite of light
    m.bone('hitfx', (0, -1.45, 1.75), 'chest')
    for k in range(12):
        a = math.tau * k / 12; d = V((math.cos(a), -0.25, math.sin(a))).normalized(); o = V((0, -1.45, 1.75)) + d * 0.3
        m.lathe([(0, 0), (0.06, 0.16), (0, 0.5 + 0.2 * (k % 3))], GLOW, 'hitfx', base=o, axis=d, n=4, mat='glow')

    # ---- motion
    def tail(t, k=1.0, sp=1):
        return {TB[i]: P(rot=(4 * k * sn(sp * t, 0.1 * i), 5 * k * sn(sp * t, 0.16 * i), 7 * k * sn(sp * t, 0.22 * i))) for i in range(4)}

    def fingers(c):
        return {'f%d' % k: P(rot=(c(k), 0, 0)) for k in range(4)}
    nof = {'hitfx': P(s=0.02)}

    def wax(t, n=9, k=1.0):
        return {'fl%d' % i: P(rot=(9 * sn(n // 3 * t, .21 * i), 12 * sn((n // 3 + 1) * t, .37 * i), 0), s=(k, k, k * (1 + .22 * sn(n * t, .3 * i)))) for i in range(6)}

    def spin(a, s=1.0):                                                    # turn the burst in its own tilted plane
        e = _eul(Matrix.Rotation(rad(a), 3, BF.d(0, 1, 0))); return {'spin': P(rot=(e[0], e[1], e[2]), s=s)}

    def flick(x):                                                          # folds flat like a tag seen from the side
        return {'chest': P(s=(max(0.05, 1 - 0.95 * x), 1, 1 + 0.08 * x))}

    def idle(t):
        fl = max(bump(t, 0.80, 0.825, 0.85), 0.8 * bump(t, 0.87, 0.89, 0.91))
        return merge(nof, wax(t), tail(t), flick(fl), spin(20 * t), fingers(lambda k: 26 * max(0, sn(2 * t, 0.1 + 0.07 * k))),
                     {'body': P(loc=(0.05 * sn(t, 0.2), 0, 0.07 * sn(t)), rot=(2 * sn(t, 0.1), 1.5 * sn(t, 0.3), 0)), 'chest': P(rot=(2.5 * sn(t, 0.15), 1.5 * sn(t, 0.35), 5 * sn(t, 0.1))), 'head': P(rot=(3 * sn(t, 0.3), 5 * sn(t, 0.2), 9 * sn(t, 0.25))),
                      'jaw': P(rot=(4 + 4 * sn(2 * t, 0.2), 0, 0)), 'maw': P(s=1 + 0.02 * sn(2 * t, 0.2)), 'rod0': P(rot=(6 * sn(t, 0.4), 8 * sn(t, 0.1), 10 * sn(t, 0.05))), 'halo': P(rot=(0, 3 * sn(t, 0.4), 0)),
                      'armR': P(rot=(6 * sn(t, 0.2), 5 * sn(t, 0.1), 0)), 'foreR': P(rot=(-8 * sn(t, 0.3), 0, 6 * sn(t))), 'handR': P(rot=(-12 - 10 * sn(2 * t, 0.1), 0, 0)), 'armL': P(rot=(-4 * sn(t, 0.25), 4 * sn(t, 0.6), 0)), 'foreL': P(rot=(5 * sn(t, 0.5), 0, 5 * sn(t, 0.2))), 'handL': P(rot=(4 * sn(2 * t), 0, 6 * sn(t, 0.7))),
                      'orb0': P(loc=(0, 0, 0.08 * sn(t, 0.3)), rot=(0, 0, 72 * t)), 'orb1': P(loc=(0, 0, 0.1 * sn(t, 0.7)), rot=(0, 0, -72 * t))})
    m.clip('idle', 2.8, idle, True)

    def move(t):
        return merge(nof, wax(t, 6), tail(t, 2.2), spin(20 * t), fingers(lambda k: 8 * sn(t, 0.1 * k)),
                     {'body': P(loc=(0.06 * sn(t), 0, 0.08 + 0.06 * sn(2 * t)), rot=(9 + 2 * sn(2 * t, 0.2), 3 * sn(t, 0.1), 0)), 'chest': P(rot=(9 + 2 * sn(2 * t, 0.1), 0, 6 * sn(t, 0.2))), 'head': P(rot=(-20 + 3 * sn(2 * t, 0.3), 0, -5 * sn(t, 0.2))), 'jaw': P(rot=(7 + 5 * sn(2 * t), 0, 0)),
                      'rod0': P(rot=(12 * sn(2 * t, 0.2) - 6, 6 * sn(t), 0)), 'halo': P(rot=(-3 * sn(2 * t, 0.2), 4 * sn(t), 0)), 'armR': P(rot=(14 * sn(t), 0, 0)), 'foreR': P(rot=(-10 * sn(t, 0.1), 0, 0)), 'armL': P(rot=(-14 * sn(t), 0, 0)), 'foreL': P(rot=(10 * sn(t, 0.1), 0, 0)),
                      'orb0': P(rot=(0, 0, 72 * t)), 'orb1': P(rot=(0, 0, -72 * t))})
    m.clip('move', 1.0, move, True)

    def attack(t):
        w = seg(t, 0.0, 0.27) * (1 - seg(t, 0.29, 0.41)); k = seg(t, 0.29, 0.41) * (1 - seg(t, 0.58, 1.0)); op = seg(t, 0.05, 0.3) * (1 - seg(t, 0.37, 0.43)); im = bump(t, 0.38, 0.45, 0.68); r = 1 - seg(t, 0.6, 1.0)
        return merge(wax(t), tail(t, 1.0), spin(60 * seg(t, 0, 0.6)), fingers(lambda q: -26 * w + 40 * k),
                     {'hitfx': P(s=max(0.02, 1.15 * im), rot=(0, 60 * t, 0)), 'body': P(loc=(0, 0.42 * w - 0.62 * k, 0.24 * w + 0.03 * k), rot=(-9 * w + 14 * k, 0, 0)), 'chest': P(rot=(-13 * w + 13 * k, 0, 4 * w)), 'head': P(loc=(0, 0.1 * w - 0.34 * k, 0.1 * w), rot=(18 * w - 24 * k, 0, 0), s=1 + 0.05 * w + 0.12 * k),
                      'jaw': P(loc=(0, 0, -0.04 * op), rot=(34 * op + 3 * k, 0, 0)), 'maw': P(s=(1 + 0.02 * op, 1, 1 + 0.3 * op)), 'eyes': P(s=1 + 0.15 * (w + k)), 'rod0': P(rot=(6 * w - 24 * k, 12 * w, 30 * w + 14 * k)), 'halo': P(rot=(8 * w - 10 * k, 0, 0), s=1 + 0.1 * w),
                      'armR': P(rot=(-20 * w - 8 * k, 26 * w - 12 * k, -26 * w + 38 * k)), 'foreR': P(rot=(-40 * w + 14 * k, 0, -10 * w + 24 * k)), 'handR': P(rot=(-26 * w + 24 * k, 0, 0)),
                      'armL': P(rot=(-20 * w - 8 * k, -26 * w + 12 * k, 26 * w - 34 * k)), 'foreL': P(rot=(-34 * w + 10 * k, 0, 10 * w - 22 * k)), 'handL': P(rot=(-14 * w + 12 * k, 0, 0)), 'orb0': P(rot=(0, 0, 144 * seg(t, 0.2, 0.9))), 'orb1': P(rot=(0, 0, -144 * seg(t, 0.2, 0.9)))})
    m.clip('attack', 0.62, prompt(attack, .43, .58), False)

    def hit(t):
        k = bump(t, 0.0, 0.24, 1.0); j = math.sin(t * 46) * (1 - t) * k
        return merge(nof, wax(t), tail(t, 1.2), flick(0.6 * bump(t, 0.1, 0.22, 0.36)), {'body': P(loc=(0, 0.14 * k, 0.05 * k), rot=(-8 * k, 4 * j, 0)), 'chest': P(rot=(-7 * k, 3 * j, 8 * k)), 'head': P(rot=(17 * k, 10 * j, 10 * k)), 'jaw': P(rot=(13 * k, 0, 0)), 'halo': P(rot=(0, 10 * j, 0)),
                                                                                 'armR': P(rot=(-12 * k, 14 * k, 0)), 'armL': P(rot=(-12 * k, -14 * k, 0)), 'eyes': P(s=(1, 1, 1 - 0.35 * k))})
    m.clip('hit', 0.36, hit, False)

    def rage(t):
        j = math.sin(math.tau * 10 * t); b = sn(2 * t)
        return merge(nof, wax(t, 9, 1.6), tail(t, 1.8), spin(80 * t), fingers(lambda k: -10 + 16 * sn(2 * t, 0.1 * k)),
                     {'body': P(loc=(0.015 * j, 0, 0.12 + 0.06 * b), rot=(5 + 3 * b, 0, 0)), 'chest': P(rot=(4 + 3 * b, 0.6 * j, 7 * sn(t))), 'head': P(rot=(-4 + 5 * b, 2 * j, 8 * sn(t, 0.1))), 'jaw': P(loc=(0, 0, -0.02), rot=(22 + 7 * b, 0, 0)), 'maw': P(s=(1.01, 1, 1.18 + 0.03 * j)), 'eyes': P(s=1.12 + 0.04 * j),
                      'rod0': P(rot=(14 * sn(2 * t, 0.2), 10 * sn(t), 22 * sn(t, 0.1))), 'halo': P(rot=(0, 6 * b, 0), s=1.08 + 0.04 * b), 'armR': P(rot=(-16 + 6 * b, 20, -8 + 8 * b)), 'foreR': P(rot=(-24 + 8 * b, 0, 0)), 'armL': P(rot=(-16 - 6 * b, -20, 8 + 8 * b)), 'foreL': P(rot=(-20 - 8 * b, 0, 0)),
                      'orb0': P(loc=(0, 0, 0.25), rot=(0, 0, 144 * t)), 'orb1': P(loc=(0, 0, 0.3), rot=(0, 0, -144 * t))})
    m.clip('rage', 1.2, rage, True)

    def cast(t):
        """Look at the offer: the lure swings like a hypnotist's watch, the loose tags rise."""
        b = sn(2 * t)
        return merge(nof, wax(t, 9, 1.35), tail(t, 1.2), spin(60 * t), fingers(lambda k: -18 + 14 * sn(2 * t, 0.12 * k)),
                     {'body': P(loc=(0, 0.1, 0.16 + 0.05 * b), rot=(-4, 0, 0)), 'chest': P(rot=(-6 + 2 * b, 0, 0)), 'head': P(rot=(7 + 2 * b, 6 * sn(t, 0.25), -5 * sn(t))), 'jaw': P(rot=(14 + 6 * b, 0, 0)), 'maw': P(s=(1.01, 1, 1.12 + 0.05 * b)), 'eyes': P(s=1.1 + 0.1 * b),
                      'rod0': P(rot=(4, 24 * sn(t), 12 + 22 * sn(t))), 'halo': P(rot=(0, 4 * sn(t), 0), s=1.05 + 0.04 * b), 'armR': P(rot=(-34 + 6 * b, 34, -12)), 'foreR': P(rot=(-34 - 6 * b, 0, 0)), 'armL': P(rot=(-34 - 6 * b, -34, 12)), 'foreL': P(rot=(-34 + 6 * b, 0, 0)),
                      'orb0': P(loc=(0, 0, 0.55 + 0.1 * b), rot=(0, 0, 144 * t)), 'orb1': P(loc=(0, 0, 0.7 - 0.1 * b), rot=(0, 0, -144 * t))})
    m.clip('cast', 1.6, cast, True)

    # death: it cannot resist its own offer, bites the lure, and there is nothing under the cape
    tg = {'chest': ((0, 0.15, 0.62), (10, 0, 6), 0.42, 0.66, dict(hop=0.0)), 'halo': ((0.55, 1.1, 0.42), (-52, 0, 14), 0.44, 0.72, dict(arc=0.35, spin=(0, 0, 0), hop=0.12)),
          'tail0': ((-1.75, -0.6, 0.16), (-84, 0, -18), 0.38, 0.6, dict(arc=0.15, hop=0.06)), 'gun': ((2.1, -0.5, 0.16), (0, 88, 30), 0.42, 0.68, dict(arc=0.3, spin=(0, 0, 360), hop=0.08))}

    # the rod comes down beside the hood, and the offer lies on the floor at the end of its string, face up
    E3 = lambda x: Euler([math.radians(a) for a in x], 'XYZ').to_matrix(); B0 = lambda b: m.bones[b][0]; Rc = E3(tg['chest'][1]); HX = -38; Rh = Rc @ E3((HX, 0, 14));                                  # HX: the hood comes to rest on its back, face up
    ph_ = V(tg['chest'][0]) + Rc @ (B0('head') - B0('chest') + V((0, -.42, -.34)))
    SL = V((.62, -.4, -.2)); p_ = ph_ + Rh @ (B0('rod0') - B0('head')) + SL; r0l = Rh.inverted() @ SL; LL = [(lp[k + 1] - lp[k]).length for k in range(3)]; Rr = []; goal = .34
    for k, dv in enumerate(((.75, -.62, -.12), (.66, -.72, None), (.6, -.75, None))):
        dv = list(dv)
        if dv[2] is None:                                                  # as steep as it takes to bring the tip down to a string's length off the floor
            sz = max(-.985, min(.2, (goal - p_.z) * (.52 if k == 1 else 1) / LL[k])); hz = V((dv[0], dv[1], 0)).normalized() * math.sqrt(1 - sz * sz); dv = (hz.x, hz.y, sz)
        d_ = V(dv).normalized(); Rr.append((lp[k + 1] - lp[k]).rotation_difference(d_).to_matrix()); p_ = p_ + d_ * LL[k]
    sz = max(-1, (.07 - p_.z) / .42); d_ = V((.95, -.32, 0)).normalized() * math.sqrt(max(0, 1 - sz * sz)) + V((0, 0, sz)); Rl = V((0, 0, -1)).rotation_difference(d_).to_matrix()
    away = V((.8, -.6, 0)).normalized(); fz, fy_ = -away, V((0, 0, -1)); Rt = Matrix((fy_.cross(fz), fy_, fz)).transposed() @ LF.R.transposed()
    come_to_rest(m, 'death', 'rod1', Rr[1], .44, .64); come_to_rest(m, 'death', 'rod2', Rr[2], .46, .66); come_to_rest(m, 'death', 'line', Rl, .48, .68); come_to_rest(m, 'death', 'lure', Rt, .5, .7)
    r0e = [math.degrees(a) for a in (Rh.inverted() @ Rr[0]).to_euler('XYZ')]

    def last(t):
        r = seg(t, 0.02, 0.16); bite = seg(t, 0.2, 0.27); f = seg(t, 0.42, 0.66); q = r * (1 - f); sh = math.sin(t * 75) * bite * (1 - f); dim = seg(t, 0.72, 0.9); fk_ = max(bump(t, 0.3, 0.33, 0.36), bump(t, 0.38, 0.4, 0.43))
        return merge(nof, wax(t, 9, max(.02, 1 - dim)), tail(t, 1.0 - f), spin(60 * t), fingers(lambda k: 30 * f), {'chest': P(s=(max(0.08, 1 - 0.9 * fk_), 1, 1))},
                     {'body': P(loc=(0, 0.12 * r * (1 - f), 0.16 * q), rot=(-8 * q, 3 * sh, 0)), 'skirt': P(s=(1, 1, max(0.05, 1 - 0.95 * f))), 'head': P(loc=(0, -0.42 * f, -0.34 * f), rot=(-20 * q * (1 - bite) - 26 * bite * (1 - f) + HX * f, 6 * sh, 14 * f)),
                      'jaw': P(rot=(34 * r * (1 - bite) + 12 * f, 0, 0)), 'maw': P(s=max(0.03, (1 + 0.1 * r) * (1 - dim))), 'eyes': P(s=max(0.03, 1 + 0.2 * r - 1.2 * dim)), 'rod0': P(loc=tuple(r0l * f), rot=(24 * bite * (1 - f) + r0e[0] * f, -34 * bite * (1 - f) + r0e[1] * f, -40 * bite * (1 - f) + r0e[2] * f)),
                      'lure': P(s=max(0.35, 1 - 0.65 * bite * (1 - f))), 'armR': P(rot=(-34 * q + 10 * f, 34 * q + 8 * f, 0)), 'foreR': P(rot=(-26 * q + 6 * f, 0, 0)), 'armL': P(rot=(-34 * q + 10 * f, -34 * q - 8 * f, 0)), 'foreL': P(rot=(-26 * q + 6 * f, 0, 0)),
                      'board': P(rot=(0, 0, 0)), 'orb0': P(loc=(0, 0, -0.72 * seg(t, 0.4, 0.7)), rot=(0, 0, 100 * seg(t, 0, 0.6))), 'orb1': P(loc=(0, 0, -1.05 * seg(t, 0.45, 0.8)), rot=(0, 0, -100 * seg(t, 0, 0.6)))})
    scatter2(m, tg, 2.3, last, hop=0.05)
