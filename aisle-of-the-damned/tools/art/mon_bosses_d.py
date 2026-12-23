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
from mathutils import noise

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
    m.bone('head', (0, -0.1, 2.72), 'chest'); m.bone('jaw', HF.p(0, 0.12, -0.1), 'head'); m.bone('eyes', HF.p(0, -0.42, 0.38), 'head'); m.bone('eyf', HF.p(0.335, -0.42, 0.345), 'head'); m.bone('maw', HF.p(0, -0.08, -0.2), 'head')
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
        dangle(m, ['ca%d' % c, 'cb%d' % c], SF(ca(c), 5), freq=1.15, damp=0.3, hang=0.15, floor=0.05, lim=27,
               drive=lambda cl, t, c=c: V((math.sin(ca(c)), -math.cos(ca(c)), 0.25)) * (1.6 + 1.6 * sn(2 * t, 0.13 * c)))

    def cw(u, j):
        """Weights at u = 0..1 round the cape and row j."""
        if j != int(j):
            A_, B_, x = cw(u, int(j)), cw(u, int(j) + 1), j - int(j); return {b: A_.get(b, 0) * (1 - x) + B_.get(b, 0) * x for b in {**A_, **B_}}
        j = int(j)
        k = max(0, min(NC - 1, u * NC - .5)); lo = min(NC - 2, int(k)); w = {}
        for c, part in ((lo, 1 - k + lo), (lo + 1, k - lo)):
            for b, q in ({0: {'chest': 1}, 1: {'chest': 1}, 2: {'chest': .5, 'ca%d' % c: .5}, 3: {'ca%d' % c: 1}, 4: {'ca%d' % c: .3, 'cb%d' % c: .7}, 5: {'cb%d' % c: 1}}[j]).items():
                w[b] = w.get(b, 0) + part * q
        return {b: x for b, x in w.items() if x > .001}
    # one skin: down the outside, round the hem and up the lining, which is gathered in folds of its own
    NU = 42; ANG = lambda i: A0 + (A1 - A0) * i / NU; fold = lambda a: math.cos(17 * a + .9 * math.sin(2 * a)); vs, fs, vc, wl = [], [], [], []
    dip = lambda a: V((0, 0, -.07 - .05 * math.cos(17 * a + .9 * math.sin(2 * a)) - .05 * math.sin(3 * a))); LIN = C('#8a4fc4'); LIND = C('#1d0e33')
    for i in range(NU + 1):
        a = ANG(i); out = V((math.sin(a), -.86 * math.cos(a), .25)); fo = fold(a)
        row = [(SF(a, v) + (dip(a) if v == 5 else V((0, 0, 0))), mix(C('#6b2a1c'), C('#4a0f26'), v / 5) if v else VIO, v) for v in range(6)]
        hem_ = SF(a, 5) + dip(a); row += [(hem_ - out * .0 + V((0, 0, -.045)), YEL, 5), (hem_ - out * .055 + V((0, 0, -.03)), mix(YEL, ORG, .6), 5), (hem_ - out * .06 + V((0, 0, .06)), mix(YEL, ORG, .8), 5)]
        for v in (5, 4, 3, 2, 1, 0):
            d_ = .06 + (.035 + .045 * v / 5) * (1 + fo) * min(1, v / 1.5); lit = max(0, v / 5) ** 1.3
            row.append((SF(a, v) + (dip(a) + V((0, 0, .065)) if v == 5 else V((0, 0, 0))) - out * d_, mix(LIND, mix(VIOD, LIN, .5 - .5 * fo if v else 0), .12 + .88 * lit), v))
        for p_, c_, v in row:
            vs.append(p_); vc.append(list(c_)); wl.append(cw(i / NU, v))
    nr = len(row)
    for i in range(NU):
        for j in range(nr - 1):
            fs.append([i * nr + j, i * nr + j + 1, (i + 1) * nr + j + 1, (i + 1) * nr + j])
    f = fs[2]; no = (vs[f[1]] - vs[f[0]]).cross(vs[f[2]] - vs[f[0]])
    if no.dot(V((math.sin(A0), -math.cos(A0), 0))) < 0:
        fs = [f[::-1] for f in fs]
    pc = push(m, vs, fs, VIO, 'chest', CL, 180, None, None, wl); pc['vc'] = vc
    m.tube([SF(a, v) + V((math.sin(a), -math.cos(a), 0)) * -.03 for a, v in [(A0, x) for x in (0, 1, 2, 3, 4, 5)]], [.035] * 6, YEL, 'chest', fuse=None, mat=CL, n=5, sub=1); m.pieces[-1]['w'] = [cw(0, min(5, max(0, (2.84 - v.z) / .37))) for v in m.pieces[-1]['v']]
    m.tube([SF(a, v) + V((math.sin(a), -math.cos(a), 0)) * -.03 for a, v in [(A1, x) for x in (0, 1, 2, 3, 4, 5)]], [.035] * 6, YEL, 'chest', fuse=None, mat=CL, n=5, sub=1); m.pieces[-1]['w'] = [cw(1, min(5, max(0, (2.84 - v.z) / .37))) for v in m.pieces[-1]['v']]
    # and what a tag looks like from behind: bare card, a loop of string, two staples
    CARD = [C('#c79a5e'), C('#b5854c'), C('#d8b47c')]
    for k, (u, v, rl) in enumerate(((.05, 3.0, 8), (.14, 3.75, -10), (.22, 2.7, 5), (.31, 3.6, 12), (.4, 2.9, -7), (.5, 3.7, 6), (.59, 2.8, -12), (.68, 3.6, 9), (.77, 2.7, -5), (.86, 3.75, 11), (.95, 3.0, -8))):
        a = A0 + (A1 - A0) * u; inn = V((-math.sin(a), .86 * math.cos(a), -.25)).normalized(); up = (SF(a, v) - SF(a, v + .6)).normalized(); up = (up - inn * up.dot(inn)).normalized(); c = max(0, min(NC - 1, int(u * NC))); bn = 'cb%d' % c if v > 2.9 else 'ca%d' % c
        f = Fr(SF(a, v) + inn * .2, basis(up, (-inn).cross(up) * -1)); f = Fr(f.o, f.r((0, 0, 0)) if f.d(0, -1, 0).dot(inn) > 0 else f.r((0, 0, 180))); f = Fr(f.o, f.r((0, rl, 0)))
        plate(m, f, [(-.17, -.5), (.17, -.5), (.17, -.1), (.08, 0), (-.08, 0), (-.17, -.1)], .022, CARD[k % 3], bn, .006, mat=PA)
        m.torus(f.p(0, -.03, .02), .075, .011, IVO, bn, rot=f.r((90, 0, 0)), n=8, m=3, mat=PA)
        flat(m, f, [[(-.12, -.2 - .013), (-.03, -.2 - .013), (-.03, -.2 + .013), (-.12, -.2 + .013)], [(.03, -.23 - .013), (.12, -.21 - .013), (.12, -.21 + .013), (.03, -.23 + .013)]], STL, bn, PW, .027)
        if k % 2:
            flat(m, f, [[(-.11, -.45), (.1, -.45), (.1, -.43), (-.11, -.43)], [(-.11, -.38), (.04, -.38), (.04, -.36), (-.11, -.36)]], dark(CARD[k % 3], .5), bn, PA, .026)
    GR = [YEL, C('#f8ad20'), ORG, C('#e8591f'), C('#cf2a26'), C('#9c1730'), C('#6d1029')]; rn6 = random.Random(4)
    for r, (v, n, w, h) in enumerate(((0.55, 10, 0.36, 0.42), (1.2, 13, 0.38, 0.48), (1.85, 15, 0.4, 0.5), (2.5, 16, 0.43, 0.52), (3.2, 17, 0.46, 0.56), (3.95, 18, 0.48, 0.6), (4.5, 19, 0.5, 0.55))):
        rr_ = rnd if r < 6 else rn6                                         # the last row half hidden under the one before: it covers the hem
        for k in range(n):
            u = (k + 0.5) / n; a = A0 + (A1 - A0) * u + rr_.uniform(-0.02, 0.02); p, q = SF(a, v), SF(a, v + 0.6)
            up = (p - q).normalized(); tn = V((math.cos(a), 0.86 * math.sin(a), 0)).normalized(); nr = up.cross(tn); nr = -nr if nr.dot(V((math.sin(a), -math.cos(a), 0.3))) < 0 else nr
            up = (up - nr * 0.16).normalized(); xx = (-nr).cross(up)
            f = Fr(p + nr * ((0.05 if r < 6 else .035) + 0.026 * (k % 2)), basis(up, xx)); f = Fr(f.o, f.r((0, rr_.uniform(-6, 6), 0)))
            c = max(0, min(NC - 1, int(u * NC))); bn = 'chest' if v < 1.5 else ('ca%d' % c if v < 3 else 'cb%d' % c)
            n0_ = len(m.pieces); w_tag = cw(u, min(5, v + .35))             # it hangs between the cape's bones just as the cloth under it does: the rows never part
            hw = w / 2; col = mix(GR[r], WHT, 0.75) if (k * 5 + r * 3) % 11 == 0 else GR[r]
            # what became of this one: 0 left empty, 1 bar code, 2 the old price struck out, 3 torn, 4 stained
            q_ = k // 2; kind = 0 if k % 2 else ((1, 2, 3, 1, 4, 2), (2, 4, 1, 3, 1, 2, 4), (4, 1, 2, 0, 3, 1, 2, 4), (1, 3, 2, 1, 0, 4, 2, 1), (3, 0, 1, 2, 0, 4, 0, 1, 2), (0, 2, 0, 4, 1, 0, 3, 0, 1), (0, 3, 0, 0, 3, 0, 0, 3, 0, 0))[r][q_]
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
            if k % 2 and (r < 6 or k % 4 == 1):                            # the ones on top of their neighbours, and on the half that the row above leaves bare
                word(m, Fr(f.p(0, 0, -h * 0.93), f.R), ('$9', '-10%', '$4', '-50%', '$1', '-75%')[(k // 2 + 2 * r) % 6], h * 0.35, REDD if r < 4 or col != GR[r] else YEL, bn, mat=PA, lift=0.032, w=w * 0.84, fat=.22)
            for pc in m.pieces[n0_:]:
                pc['w'] = [w_tag] * len(pc['v'])
    # the body under it, thinning out to nothing
    rings(m, (0, 0.14, 1.28), Z, [(0.06, 0.0), (0.24, 0.12), (0.42, 0.4), (0.6, 0.72), (0.78, 1.05), (0.8, 1.25), (0.5, 1.46)], [INK, VIOD, VIOD, VIO, VIO, VIO], VIOD, 'skirt', n=16, mat=CL, sq=0.8, thr=80)

    MIL, MILD, BRN = C('#7c8a52'), C('#4b5638'), C('#5b4430')

    def rot_(c, p, k):
        """Damp has got into the cloth: k = how far (0..1), eaten in patches, green in the middle and brown round the edge."""
        n_ = .5 + .5 * noise.noise(p * 3.1) + .28 * noise.noise(p * 8.3 + V((7, 3, 1))); e = k + (n_ - .5) * 1.1
        if k <= 0 or e < .3:
            return c
        return mix(c, BRN, .75 * seg(e, .3, .44)) if e < .5 else mix(mix(c, BRN, .75), mix(MILD, MIL, max(0, min(1, n_))), .85 * seg(e, .5, .68))
    # ---- hood, bar code round the rim
    ax = HF.d(0, -1, 0)
    HP_ = [(0.05, -0.86), (0.2, -0.82), (0.36, -0.72), (0.5, -0.57), (0.63, -0.4), (0.72, -0.2), (0.78, 0.0), (0.79, 0.16), (0.8, 0.3), (0.74, 0.32), (0.7, 0.05), (0.55, -0.2), (0.0, -0.26)]; NH = 36
    hood = rings(m, HF.p(0, 0, 0.06), ax, HP_, [VIO] * 9 + [INK] * 3, VIO, 'head', n=NH, mat=CL, x=HF.d(1, 0, 0), sq=1.06, thr=180); hc_, hi_ = HF.p(0, 0, .06), HF.R.inverted(); hv = []

    def drape(ang, y):
        """The hood's cloth hangs in broad folds from the rim to the back: how much it stands out (metres) at an angle and depth."""
        k = seg(y, -.28, -.12) * (1 - seg(y, .7, .86)); return k * (.055 * math.cos(6 * ang + 1.4 * math.sin(ang) + 1.6 * y) + .022 * math.cos(13 * ang - 3 * y))
    for j, v in enumerate(hood['v']):
        q = hi_ @ (v - hc_); r_ = math.hypot(q.x, q.z); f_ = 0
        if j < 9 * NH and r_ > .02:
            f_ = drape(math.atan2(q.z, q.x), q.y); q = V((q.x * (1 + f_ / r_), q.y, q.z * (1 + f_ / r_))); hood['v'][j] = hc_ + HF.R @ q
        hv.append(list(INK if j >= 9 * NH else rot_(mix(mix(VIOD, VIO, .35), mix(VIOL, C('#9a6ad0'), .35), max(0, min(1, .5 + f_ * 8))), hc_ + HF.R @ q, seg(-q.z, -.35, .55) * .95)))
    hood['fc'], hood['vc'] = None, hv
    onh = lambda ang, y, up=.02: (lambda r_: hc_ + HF.R @ V((r_ * math.cos(ang), y, r_ * 1.06 * math.sin(ang))))((lambda h: next((a[0] + (b[0] - a[0]) * (h - a[1]) / (b[1] - a[1]) for a, b in zip(HP_[:8], HP_[1:9]) if a[1] <= h <= b[1]), .4))(-y) + drape(ang, y) + up)
    for a_, y_, R_, sd_ in ((rad(52), .2, .2, 1), (rad(128), .42, .23, 2), (rad(205), .3, .19, 3), (rad(335), .42, .17, 4)):      # rubbed bald: the nap is gone and the weave shows
        ring_ = lambda s_, up: [onh(a_ + s_ * R_ * (1 + .28 * math.sin(3 * x + sd_) + .16 * math.sin(7 * x + 2 * sd_)) * math.cos(x) / .78, y_ + s_ * R_ * (1 + .28 * math.sin(3 * x + sd_) + .16 * math.sin(7 * x + 2 * sd_)) * .8 * math.sin(x), up) for x in [math.tau * i / 14 for i in range(14)]]
        A_, B_ = ring_(1, .012), ring_(.72, .026); ce = onh(a_, y_, .034); vs = A_ + B_ + [ce]; fs = [[i, (i + 1) % 14, 14 + (i + 1) % 14, 14 + i] for i in range(14)] + [[14 + i, 14 + (i + 1) % 14, 28] for i in range(14)]
        if (vs[15] - vs[14]).cross(vs[28] - vs[14]).dot(ce - onh(a_, y_, -.2)) < 0:
            fs = [f[::-1] for f in fs]
        pc = push(m, vs, fs, VIO, 'head', CL, 180); pc['vc'] = [list(mix(VIO, VIOD, .5))] * 14 + [list(mix(C('#b3a2b8'), VIOL, .2))] * 14 + [list(C('#d8cbcf'))]
        for t_ in (-.45, -.15, .15, .45):
            q = [onh(a_ + t_ * R_ / .78, y_ + z_ * R_, .032) for z_ in (-.42, 0, .42)]; m.tube(q, [.007] * 3, C('#7f6a92'), 'head', fuse=None, mat=CL, n=3, sub=1)
    for a_ in (rad(24), rad(156), rad(90)):                                   # seams, sewn by somebody in a hurry
        m.tube([onh(a_, y, .008) for y in (-.26, -.05, .15, .35, .55, .74)], [.016, .02, .02, .02, .018, .012], VIOD, 'head', fuse=None, mat=CL, n=5, sub=2)
        if a_ != rad(90):
            for k in range(6):
                y = -.17 + .15 * k; d_ = (onh(a_, y + .05) - onh(a_, y - .05)).normalized(); up_ = (onh(a_, y, .1) - onh(a_, y, 0)).normalized(); rbox(m, onh(a_, y, .022), (.15, .03, .026), IVO, 'head', rot=Matrix((d_.cross(up_), d_, up_)).transposed() @ Matrix.Rotation(rad(18 if k % 2 else -12), 3, 'Z'), bevel=.007, mat=PA)
    for a_, y_, wd_, c_, ik_, rl in ((rad(-2), .2, '-90%', RED, WHT, 9), (rad(182), .24, '$0', YEL, REDD, -8)):      # the last markdown, nailed on
        n_ = (onh(a_, y_, .3) - onh(a_, y_, 0)).normalized(); f_ = Fr(onh(a_, y_, .05), basis(Z, n_.cross(Z) * -1)); f_ = Fr(f_.o, f_.r((-4, rl, 0)))
        f_ = f_ if f_.d(0, -1, 0).dot(n_) > 0 else Fr(f_.o, f_.r((0, 0, 180)))
        plate(m, f_, [(-.23, -.4), (.23, -.4), (.23, .1), (.12, .24), (-.12, .24), (-.23, .1)], .035, c_, 'head', .01, mat=PA); word(m, Fr(f_.p(0, 0, -.27), f_.R), wd_, .23, ik_, 'head', mat=PA, lift=.04, w=.4, fat=.22); m.ball(f_.p(0, -.04, .15), .045, STL, 'head', mat=PW, sub=1)
    rbox(m, onh(rad(62), .5, .02), (.3, .3, .03), C('#3f8f5a'), 'head', rot=HF.R @ Matrix.Rotation(rad(28), 3, 'Y') @ Matrix.Rotation(rad(-34), 3, 'X'), bevel=.01, mat=CL)      # and a patch
    m.tube([HF.p(0.05, 0.3, 0.44), HF.p(0.42, 0.56, 0.4), HF.p(0.78, 0.62, 0.24), HF.p(0.98, 0.54, -0.06)], [0.4, 0.26, 0.13, 0.03], VIO, 'head', fuse=None, mat=CL, n=10, sub=3)
    a = 0.0; k = 0; WD = [0.10, 0.05, 0.14, 0.05, 0.08, 0.17, 0.05, 0.11]
    while a < math.tau - 0.03:
        wd = min(WD[k % 8] * 1.15, math.tau - a); q = a + wd / 2; rr = 0.8
        rbox(m, HF.p(rr * math.cos(q), -0.32, 0.06 + rr * 1.06 * math.sin(q)), (0.13, 0.1, wd * rr * 1.04), WHT if k % 2 else INK, 'head', rot=HF.R @ Matrix.Rotation(-q, 3, 'Y'), bevel=0.008, mat=PA)
        a += wd; k += 1

    # ---- the face is a per cent sign, over the widest smile in retail. It cannot stop smiling: the corners are pinned up
    plate(m, Fr(HF.p(0, 0.02, 0.06), HF.R), [(0.72 * math.cos(math.tau * i / 18), 0.77 * math.sin(math.tau * i / 18)) for i in range(18)], 0.03, INK, 'head', 0.01, mat=CL, back=False)
    # It does not stay inside the hood: the eyes are out on domes, the grin pushes past the rim and wraps round it on both sides
    EY = {}
    for s, dz in ((-1, 0.055), (1, -0.035)):
        eb = 'eyes' if s < 0 else 'eyf'; e = EY[s] = Fr(HF.p(.335 * s, -.41, .38 + dz), HF.r((4, 0, 11 * s)))
        rings(m, e.p(0, .36, 0), e.d(0, -1, 0), [(.27, 0), (.255, .16), (.235, .29), (.19, .355), (0, .375)], [VIOD, VIO, VIOD, INK], VIOD, 'head', n=16, mat=CL, x=e.d(1, 0, 0), thr=180, cap=False)
        m.torus(e.p(0, -.0, 0), .172, .06, GLOW, eb, rot=e.r((90, 0, 0)), n=18, m=6, mat='glow'); m.ball(e.p(-.02 * s, -.035, -.02), .062, GLOW, eb, mat='glow', sub=2)
        m.tube([HF.p(.07 * s, -.47, .47 + dz), HF.p(.24 * s, -.51, .56 + dz), HF.p(.44 * s, -.485, .665 + dz), HF.p(.62 * s, -.36, .67 + dz)], [.04, .078, .07, .02], C('#8a55c8'), 'head', fuse=None, mat=CL, n=8, sub=2)
    rbox(m, HF.p(0, -0.42, 0.37), (0.075, 0.06, 0.5), GLOW, 'eyes', rot=HF.r((0, 24, 0)), bevel=0.02, mat='glow')
    DULL = C('#ffcf70')                                                    # the same sign with the current off: it is there all along, inside the lit one
    for s, e in EY.items():
        m.torus(e.p(0, .006, 0), .172, .046, DULL, 'head', rot=e.r((90, 0, 0)), n=16, m=5, mat=PA); m.ball(e.p(-.02 * s, -.02, -.02), .046, DULL, 'head', mat=PA, sub=1)
    rbox(m, HF.p(0, -0.41, 0.37), (0.055, 0.05, 0.47), DULL, 'head', rot=HF.r((0, 24, 0)), bevel=0.012, mat=PA)
    # the grin runs along a path q = -1..1 across the front, round the rim and a hand's breadth down the side of the hood
    PQ = [(0, -.6), (.23, -.578), (.44, -.515), (.63, -.43), (.78, -.33), (.88, -.215), (.92, -.09), (.92, .05)]
    def mp(q, inn=0.0):
        """x, y of the path, inn metres inside it; and the way it faces, as a turn about the head's z."""
        t = min(6.999, abs(q) * 7); i = int(t); u = t - i; g = lambda k: PQ[k] if k >= 0 else (-PQ[-k][0], PQ[-k][1]); a, b, c, d = g(i - 1), g(i), g(i + 1), g(min(7, i + 2)); f = lambda k: .5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3); df = lambda k: .5 * ((c[k] - a[k]) + 2 * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u + 3 * (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u)
        x, y, dx, dy = f(0), f(1), df(0), df(1); l_ = math.hypot(dx, dy); x -= dy / l_ * inn; y += dx / l_ * inn; sg = 1 if q >= 0 else -1; return x * sg, y, math.degrees(math.atan2(dy, dx)) * sg
    zu = lambda q: -.18 + .5 * abs(q) ** 1.6; zl = lambda q: zu(q) - .45 * max(0.0, 1 - abs(q) ** 3.2) ** .8; pt = lambda q, z, inn=0.0: (lambda a: HF.p(a[0], a[1], z))(mp(q, inn)); QS = [k / 11 for k in range(-11, 12)]
    jw = lambda q: 1 - seg(abs(q), .55, .92)
    pc = push(m, [pt(q, z, .11) for q in QS for z in (zl(q) - .02, zu(q) + .03)], [[2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1] for k in range(22)], GLOW, 'maw', 'glow')
    plate(m, Fr(HF.p(0, -.06, -.34), HF.r((-86, 0, 0))), [(-0.5, -0.1), (0.5, -0.1), (0.5, 0.2), (0.28, 0.36), (-0.28, 0.36), (-0.5, 0.2)], 0.04, INK, 'jaw', 0.01, mat=CL)

    def muzzle(rows, colf, wf):
        """Skin between the lip and the inside of the hood: rows of f(q) -> point."""
        n_ = len(QS); vs = [r(q) for r in rows for q in QS]; pc = push(m, vs, [[j * n_ + i, j * n_ + i + 1, (j + 1) * n_ + i + 1, (j + 1) * n_ + i] for j in range(len(rows) - 1) for i in range(n_ - 1)], VIOL, 'head', CL, 180, None, None, [wf(j, q) for j in range(len(rows)) for q in QS]); pc['vc'] = [list(colf(j, q)) for j in range(len(rows)) for q in QS]
        f = pc['f'][n_ // 2]; no = (vs[f[1]] - vs[f[0]]).cross(vs[f[2]] - vs[f[0]])
        if no.dot(HF.d(0, -1, .4 if rows[0](0).z < rows[-1](0).z else -.4)) < 0:
            pc['f'] = [x[::-1] for x in pc['f']]
        return pc
    HD_ = lambda j, q: {'head': 1.0}; lo_ = lambda q: 1 - .5 * seg(abs(q), .55, 1); up_r = lambda x_, y_, z_: HF.p(x_, y_, z_); ck_ = lambda q: math.exp(-((abs(q) - .66) / .17) ** 2)
    muzzle([lambda q: pt(q, zu(q) + .0, .0), lambda q: pt(q, zu(q) + (.1 + .05 * ck_(q)) * lo_(q), -.02 - .05 * ck_(q)), lambda q: pt(q, zu(q) + (.19 + .06 * ck_(q)) * lo_(q), .03 - .05 * ck_(q)), lambda q: pt(q, zu(q) + (.26 + .03 * ck_(q)) * lo_(q), .16), lambda q: (lambda a: HF.p(a[0] * .8, min(-.1, a[1] + .3), zu(q) + .27 * lo_(q)))(mp(q))],
           lambda j, q: (VIOL, mix(VIOL, C('#a06ad4'), .3 + .4 * ck_(q)), mix(VIOL, C('#a06ad4'), .7 * ck_(q)), VIO, VIOD)[j], HD_)
    muzzle([lambda q: pt(q, zl(q), .0), lambda q: pt(q, zl(q) - .09, .0), lambda q: pt(q, zl(q) - .15 + .06 * abs(q), .12), lambda q: (lambda a: HF.p(a[0] * .74, min(-.12, a[1] + .32), max(-.62, zl(q) - .1 + .1 * abs(q))))(mp(q))],
           lambda j, q: mix((VIOL, VIOL, VIO, VIOD)[j], C('#1f0f1c'), (.75, .7, .55, .3)[j] * max(0, min(1, .35 + .75 * math.sin(19 * q + 1.3) + .35 * math.sin(43 * q))) * (1 - seg(abs(q), .6, .95))), lambda j, q: (lambda k: {'jaw': k, 'head': 1 - k} if 0 < k < 1 else {'jaw' if k else 'head': 1.0})(jw(q) * (1, 1, .85, .3)[j]))

    def lip(zf, rf, dz, wf, col):
        pc = m.tube([pt(q, zf(q) + dz, -.02) for q in QS], [rf(q) for q in QS], col, 'head', fuse=None, mat=CL, n=8, sub=1); pc['w'] = []
        for v in pc['v']:
            q = min(QS, key=lambda q_: (pt(q_, zf(q_) + dz, -.02) - v).length); k = wf(q); pc['w'].append({'jaw': k, 'head': 1 - k} if 0 < k < 1 else {'jaw' if k else 'head': 1.0})
        pc['vc'] = [list(rot_(col, v, .5 if zf is zl else .3)) for v in pc['v']]
    LIPC = C('#8a55c8'); lip(zl, lambda q: .078 - .035 * abs(q) ** 3, -.03, jw, LIPC); lip(zu, lambda q: .05 + .022 * ck_(q) - .012 * abs(q) ** 6, .03, lambda q: 0.0, LIPC)
    for s in (1, -1):                                                      # the corners, folded up behind the cheek, and the tag pins that hold the smile where it is
        m.tube([pt(.93 * s, zu(1) - .12, -.03), pt(.985 * s, zu(1) - .02, -.045), pt(1.0 * s, zu(1) + .12, -.02), pt(.94 * s, zu(1) + .22, -.02)], [.03, .058, .046, .012], LIPC, 'head', fuse=None, mat=CL, n=7, sub=2)
        a_, b_ = pt(.9 * s, .16, -.05), pt(.97 * s, .44, -.17); m.cyl(a_, b_, .016, IVO, 'head', n=5, mat=BO); rbox(m, b_, (.15, .036, .04), RED, 'head', rot=HF.r((0, 40 * s, 70 * s)), bevel=.008, mat=BO); m.ball(a_, .034, IVO, 'head', mat=BO, sub=1)
    GUM = C('#6b3320')                                                     # gums, gone brown
    m.tube([pt(q, zu(q) - .012, .006) for q in QS], [.026 - .008 * abs(q) for q in QS], GUM, 'head', fuse=None, mat=CL, n=5, sub=1)
    pc = m.tube([pt(q, zl(q) + .02, .035) for q in QS[2:-2]], [.026] * 19, GUM, 'jaw', fuse=None, mat=CL, n=5, sub=1); pc['w'] = [(lambda k: {'jaw': k, 'head': 1 - k} if 0 < k < 1 else {'jaw' if k else 'head': 1.0})(jw(min(QS, key=lambda q_: (pt(q_, zl(q_), .035) - v).length))) for v in pc['v']]
    TW = C('#fff6dc'); TY = C('#f4dfa0')
    for k in range(17):                                                    # big flat shop-window teeth all the way round, one of them sold
        q = (k - 8) * .108; g_ = zu(q) - zl(q); L = max(.07, g_ * (.5, .58, .48, .56)[k % 4]); c = mix(TW, TY, abs(q)) if k % 4 else IVO; x, y, tn = mp(q, .035)
        if k == 10:
            c = YEL
        rbox(m, HF.p(x, y, zu(q) - L / 2 + .02), (.112 if abs(q) < .5 else .1, .06, L), c, 'head', rot=HF.r((0, 0, tn)) @ Matrix.Rotation(rad(-34 * q), 3, 'Y'), bevel=.02, mat=PA, grime=0, wear=0, fn=lambda v, L=L: V((v.x * (1 + .3 * v.z / L), v.y, v.z))); m.pieces[-1]['shade'] = .25
        if k in (6, 11):                                                   # cracked right through
            f = Fr(HF.p(x, y, zu(q) - L / 2 + .02), HF.r((0, 0, tn)) @ Matrix.Rotation(rad(-34 * q), 3, 'Y')); zz = [(.012, .5), (-.018, .22), (.02, .02), (-.01, -.22), (.024, -.5)]; e_ = .009
            flat(m, f, [[(a_[0] - e_, a_[1] * L), (b_[0] - e_, b_[1] * L), (b_[0] + e_, b_[1] * L), (a_[0] + e_, a_[1] * L)] for a_, b_ in zip(zz, zz[1:])] + [[(-.018, .22 * L), (-.045, .1 * L), (-.012, .17 * L)]], C('#4a2618'), 'head', PA, .034)
    for k in range(14):
        q = (k - 6.5) * .108; g_ = zu(q) - zl(q); L = max(.06, g_ * (.42, .34, .46)[k % 3]); x, y, tn = mp(q, .065); w_ = jw(q); o = HF.p(x, y, zl(q) - .02)
        if k in (4, 9):                                                    # two are tag barbs
            m.cone(o, HF.p(x, y - .02, zl(q) + L * 1.25), .045, .016, IVO, 'jaw', n=6, mat=BO); rbox(m, HF.p(x, y - .02, zl(q) + L * 1.25), (.12, .035, .035), IVO, 'jaw', rot=HF.R, bevel=.01, mat=BO)
        else:
            pc = rbox(m, HF.p(x, y, zl(q) + L / 2 - .02), (.1, .055, L), mix(TW, TY, abs(q)) if k % 3 else IVO, 'jaw', rot=HF.r((0, 0, tn)) @ Matrix.Rotation(rad(-34 * q), 3, 'Y'), bevel=.018, mat=PA, grime=0, wear=0, fn=lambda v, L=L: V((v.x * (1 - .3 * v.z / L), v.y, v.z)))
            pc = m.pieces[-1]; pc['shade'] = .25; pc['w'] = [{'jaw': w_, 'head': 1 - w_} if 0 < w_ < 1 else {'jaw' if w_ else 'head': 1.0}] * len(pc['v'])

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
    RU, RUD, CARD_ = C('#c26a26'), C('#5e2d14'), C('#a57c48')              # years of rain: rust from every bolt, and the paint is off the points
    run_ = lambda x, z, l_, w_: [(x - w_, z), (x + w_, z), (x + w_ * .75, z - l_ * .5), (x + w_ * .8, z - l_ * .74), (x + w_ * .1, z - l_), (x - w_ * .5, z - l_ * .7), (x - w_ * .45, z - l_ * .4)]
    for x, z, l_ in ((-.6, -.16, .3), (.6, -.16, .38), (0, -.42, .3), (0, .74, .12)):
        m.ball(BF.p(x, -.145, z), .05, STL, 'halo', mat=PW, sub=1); flat(m, Fr(BF.p(0, -.14, 0), BF.R), [run_(x, z, l_, .055)], RUD, 'halo', PW, .004); flat(m, Fr(BF.p(0, -.14, 0), BF.R), [run_(x - .008, z, l_ * .72, .03)], RU, 'halo', PW, .008)
    RB_ = Fr(BF.p(0, .052, 0), BF.R @ Matrix.Rotation(math.pi, 3, 'Z'))
    for s in (1, -1):
        for z, l_ in ((-.1, .24), (-.36, .3)):
            for o_ in (-.1, .1):
                flat(m, RB_, [run_(.73 * s + o_ * (1 if z > -.2 else .45), z, l_ * (1.25 if o_ > 0 else .8), .055)], RU, 'halo', PW, .008)
    for i_ in range(18):
        if i_ in bent or i_ % 5 == 2:
            continue
        a = math.tau * i_ / 18; j_ = .03 * math.sin(5 * i_); po = [(-.055, 1.22 + j_), (-.02, 1.18 + j_), (.008, 1.235), (.035, 1.19 - j_), (.058, 1.225), (.014, 1.325), (-.014, 1.325)]
        for F_, y_, sg in ((Fr(BF.p(0, -.085, 0), BF.R), .004, 1), (Fr(BF.p(0, 0, 0), RB_.R), .004, -1)):
            flat(m, F_, [[(sg * (x * math.cos(a) + z * math.sin(a)), z * math.cos(a) - x * math.sin(a)) for x, z in po][::sg]], CARD_, 'spin', PA, y_)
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
    def robe(s, L):
        """A wide sleeve in one skin: round, gathered in three deep folds at the elbow, hanging full, and flaring into the cuff."""
        d2 = (HA[s] - EL[s]).normalized(); P_ = [V((0.55 * s, 0.06, 2.52)), SH[s], SH[s].lerp(EL[s], .55), EL[s], EL[s].lerp(HA[s], .5), HA[s] - d2 * .15]; cr = lambda i, u: (lambda a, b, c, d: (b * 2 + (c - a) * u + (a * 2 - b * 5 + c * 4 - d) * u * u + (b * 3 - a - c * 3 + d) * u ** 3) * .5)(*[P_[max(0, min(5, i + k))] for k in (-1, 0, 1, 2)])
        T_ = [0, .5, 1, 1.45, 1.9, 2.25, 2.5, 2.7, 2.86, 3.0, 3.14, 3.3, 3.5, 3.8, 4.15, 4.5, 4.8, 5]; RD = lambda t: (.2, .33, .285, .255, .29, .335)[min(5, int(t))] * (1 - t % 1) + (.2, .33, .285, .255, .29, .335)[min(5, int(t) + 1)] * (t % 1); N = 16; vs, fs, vc, wl = [], [], [], []
        bn = ((SH[s] - EL[s]).normalized() + (HA[s] - EL[s]).normalized()).normalized()      # into the crook of the arm
        for t in T_:
            i = min(4, int(t)); u = t - i; c = cr(i, u); d = (cr(i, min(1, u + .02)) - cr(i, max(0, u - .02))).normalized(); x = (bn - d * bn.dot(d)).normalized(); y = d.cross(x); ne = math.exp(-((t - 3) / .62) ** 2)
            for k in range(N):
                a = math.tau * k / N; dr_ = x * math.cos(a) + y * math.sin(a); crook = .5 + .5 * math.cos(a); fd = ne * math.cos((t - 3) * 15.5) * (.02 + .032 * crook); lg = .022 * math.cos(4 * a + .8 * t) * (1 - ne) * min(1, t); sag = .07 * max(0, -dr_.z) * seg(t, 3.2, 4.4)
                r_ = RD(t) * (1 - .12 * ne * crook) + fd + lg + sag; vs.append(c + dr_ * r_); h_ = max(0, min(1, .5 + (fd + lg) * 15)); st = k % 4 == 1; vc.append(list(rot_(mix(mix(VIOD, VIO, .3), mix(VIOL, C('#9a6ad0'), .75 if st else .15), h_), vs[-1], seg(t, 3.0, 5.0) * .85)))
                w = seg(t, 2.6, 3.4); wl.append({'arm' + L: 1 - w, 'fore' + L: w} if 0 < w < 1 else {'fore' + L if w else 'arm' + L: 1.0})
        for i in range(len(T_) - 1):
            for k in range(N):
                q = (k + 1) % N; fs.append([i * N + k, i * N + q, (i + 1) * N + q, (i + 1) * N + k])
        if (vs[fs[40][1]] - vs[fs[40][0]]).cross(vs[fs[40][2]] - vs[fs[40][0]]).dot(vs[fs[40][0]] - vs[fs[40][0] // N * N + (fs[40][0] % N + 8) % N]) < 0:
            fs = [f[::-1] for f in fs]
        pc = push(m, vs, fs, VIO, 'arm' + L, CL, 180, None, None, wl); pc['vc'] = vc
    for s, L in ((1, 'L'), (-1, 'R')):
        d2 = (HA[s] - EL[s]).normalized()
        robe(s, L); hx = d2.cross(Z).normalized()
        rings(m, HA[s] - d2 * 0.2, d2, [(0.33, -.01), (0.385, 0.01), (0.4, 0.06), (0.385, 0.12), (0.3, 0.135), (0.23, 0.02), (0, 0.0)], [mix(YEL, ORG, .5), YEL, YEL, mix(YEL, ORG, .6), INK, INK], VIOD, 'fore' + L, n=22, mat=CL, thr=180)
        # what is left of the lining hangs out of the cuff: a cupped strip, torn along the bottom
        cu = HA[s] - d2 * .12; m.bone('sl' + L, cu + V((0, 0, -.28)), 'fore' + L); m.bone('sm' + L, cu + V((0, 0, -.58)), 'sl' + L); LN = (.3, .56, .44, .74, .5, .66, .36, .5, .24); g_ = []
        for i, ln in enumerate(LN):
            a_ = rad(-74 + 148 * i / 8); col_ = []
            for j in range(6):
                v_ = j / 5; r_ = .31 * (1 - .28 * v_) + .03 * math.cos(3 * a_ + 1) * v_; col_.append(cu + hx * math.sin(a_) * r_ + V((0, 0, -math.cos(a_) * r_ * (1 - .75 * v_) - .2 * v_ - ln * v_)) - d2 * (.05 + .1 * v_ * v_ + .06 * math.cos(2 * a_) * v_))
            g_.append(col_)
        sheet(m, g_, .024, VIO, mat=CL, w=lambda i, j, L=L: ({'fore' + L: 1.0}, {'fore' + L: .4, 'sl' + L: .6}, {'sl' + L: 1.0}, {'sl' + L: .5, 'sm' + L: .5}, {'sm' + L: 1.0}, {'sm' + L: 1.0})[j], colf=lambda i, j: mix(VIOL, VIO, j / 5) if j < 3 else mix(BRN, MIL, .5) if j == 3 else MILD, hem=C('#8d9663'))
        dangle(m, ['sl' + L, 'sm' + L], cu + V((0, 0, -.95)), freq=1.4, damp=0.2, lim=46)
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
    E3 = lambda x: Euler([math.radians(a) for a in x], 'XYZ').to_matrix(); B0 = lambda b: m.bones[b][0]; Rc = E3(tg['chest'][1]); HX = -52; Rh = Rc @ E3((HX, 0, 14));                                  # HX: the hood comes to rest on its back, face up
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
        r = seg(t, 0.02, 0.16); bite = seg(t, 0.2, 0.27); f = seg(t, 0.42, 0.66); q = r * (1 - f); sh = math.sin(t * 75) * bite * (1 - f); dim = seg(t, 0.56, 0.68); ON = 1.0 if t < .62 else (0.0 if t > .97 else (1.0 if math.sin(t * 97) + .7 * math.sin(t * 41) > -.15 else .1) * (1 - .3 * seg(t, .62, .97))); fk_ = max(bump(t, 0.3, 0.33, 0.36), bump(t, 0.38, 0.4, 0.43))
        return merge(nof, wax(t, 9, max(.02, 1 - dim)), tail(t, 1.0 - f), spin(60 * t), fingers(lambda k: 30 * f), {'chest': P(s=(max(0.08, 1 - 0.9 * fk_), 1, 1))},
                     {'body': P(loc=(0, 0.12 * r * (1 - f), 0.16 * q), rot=(-8 * q, 3 * sh, 0)), 'skirt': P(s=(1, 1, max(0.05, 1 - 0.95 * f))), 'head': P(loc=(0, -0.42 * f, -0.34 * f), rot=(-20 * q * (1 - bite) - 26 * bite * (1 - f) + HX * f, 6 * sh, 14 * f)),
                      'jaw': P(rot=(34 * r * (1 - bite) + 12 * f, 0, 0)), 'maw': P(s=max(0.03, (1 + 0.1 * r) * (1 - dim))), 'eyes': P(s=max(0.03, 1 + 0.2 * r - 1.2 * dim)), 'eyf': P(s=max(.03, (1 + .2 * r * (1 - f)) * ON)), 'rod0': P(loc=tuple(r0l * f), rot=(24 * bite * (1 - f) + r0e[0] * f, -34 * bite * (1 - f) + r0e[1] * f, -40 * bite * (1 - f) + r0e[2] * f)),
                      'lure': P(s=max(0.35, 1 - 0.65 * bite * (1 - f))), 'armR': P(rot=(-34 * q + 10 * f, 34 * q + 8 * f, 0)), 'foreR': P(rot=(-26 * q + 6 * f, 0, 0)), 'armL': P(rot=(-34 * q + 10 * f, -34 * q - 8 * f, 0)), 'foreL': P(rot=(-26 * q + 6 * f, 0, 0)),
                      'board': P(rot=(0, 0, 0)), 'orb0': P(loc=(0, 0, -0.72 * seg(t, 0.4, 0.7)), rot=(0, 0, 100 * seg(t, 0, 0.6))), 'orb1': P(loc=(0, 0, -1.05 * seg(t, 0.45, 0.8)), rot=(0, 0, -100 * seg(t, 0, 0.6)))})
    scatter2(m, tg, 2.5, last, hop=0.05)
    for n, (dur, fn, loop) in list(m.clips.items()):                       # his left eye is a part of its own, for that last second; till then the two are one
        if n != 'death':
            m.clips[n] = (dur, lambda t, fn=fn: (lambda p: {**p, 'eyf': p['eyes']} if 'eyes' in p else p)(fn(t)), loop)
