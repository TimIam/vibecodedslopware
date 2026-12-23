"""The Grand Closing's Liquidator, fourth edition: rebuilt from nothing (it is loaded after mon_bosses_e.py, which keeps the
Doorbuster and the liquid helpers). Kit: monlib.py + monlib_d.py.

He sells shops, and he is the block as well as the auctioneer. He stands up out of a pool of black and red (he liquidates,
and he is liquid): a hunched mountain with a mantle of the stuff running off his shoulders, a judge's wig of till rolls, and
a face pushed out in front of it that is mostly smile. Over the right shoulder lies the gavel, which is an axe on the other
side. In his left hand, at chest height, is lot 1: a little shop with the lights still on. Hands of his own making come up out
of the pool round him, holding what is left of the last lots.
"""
import math, random
from monlib import *
import monlib
from monlib_d import *
from monlib_d import _eul, _rotm
from mon_bosses_e import stand, lathe2, _lining
from moncull import cull

rad = math.radians
X = Vector((1, 0, 0)); Y = Vector((0, 1, 0)); Z = Vector((0, 0, 1))
_g = lambda x, s: math.exp(-(x / s) ** 2)


def tri(d, s):
    """Right-handed axes from a main direction and a second one (made square to it)."""
    d = V(d).normalized(); s = V(s); s = (s - d * s.dot(d)).normalized(); return Matrix((d, s, d.cross(s))).transposed()


@model('boss_liquidator', tris=28000, size=4.6)
def boss_liquidator(m):
    INK = C('#141018'); INK2 = C('#2b2030'); BLD = C('#a3121c'); BLD2 = C('#5c0c18'); BLD3 = C('#c8202a'); HOT = C('#ff2a1c'); WRM = C('#ffc24a'); GLD = C('#d8a53a'); GLDD = C('#8a5f1e')
    WHT = C('#f3ecdc'); PAP = C('#e9e0ca'); PNK = C('#d8a0a0'); STL = C('#aeb8c2'); WOOD_ = C('#7a3f22'); WOODD = C('#4a2414'); BRK = C('#b0573c'); SLT = C('#3f5566'); CRM = C('#f0dcb0'); TEA = C('#2f8a86')
    monlib.MATS['liquid'] = (0.16, 0.0)
    LQ, PW, PA, TI = 'liquid', 'srfw_paint_worn', 'srfw_paper', 'srfw_timber'
    d_style(m, {'matte': LQ}, low=0.0, ao=0.5, cool=(0.72, 0.66, 0.98), warm=(1.06, 1.02, 0.98), dirt=C('#1a0a10'))
    m.voxel = 0.05; m.fuse_share = 1300; m.noise = 0.12; m.floor = {'death'}; m.planted = set()

    # ---- bones. The right arm is the one he works with
    SH = {1: V((1.12, 0.1, 2.72)), -1: V((-1.2, 0.1, 2.8))}; EL = {1: V((1.88, 0.22, 1.92)), -1: V((-1.8, 0.2, 1.74))}; HA = {1: V((1.92, -0.66, 1.4)), -1: V((-1.56, -0.98, 1.92))}
    m.bone('body', (0, 0.12, 0.5)); m.bone('waist', (0, 0.12, 1.3), 'body'); m.bone('chest', (0, 0.12, 2.0), 'waist'); m.bone('head', (0, -0.18, 2.95), 'chest'); HF = Fr((0, -0.8, 3.36), (-13, 0, 0)); H = HF.p
    m.bone('jaw', H(0, 0.12, -0.12), 'head'); m.bone('eyes', H(0, -0.3, 0.17), 'head')
    for s, L in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + L, SH[s], 'chest'); m.bone('fore' + L, EL[s], 'arm' + L); m.bone('hand' + L, HA[s], 'fore' + L)
    m.bone('gavel', HA[-1], 'handR'); m.bone('shop', HA[1] + V((0.02, -0.12, 0.16)), 'handL'); m.bone('pool', (0, 0.05, 0.0))

    # ---- the pool: a fat lip that stands proud of the floor, and rings run through it
    R_ = lambda a: 1.74 + .2 * math.sin(3 * a + .6) + .17 * math.sin(5 * a) + .09 * math.sin(8 * a + 1) + .05 * math.sin(13 * a)
    N_ = 44; RP = [(.68, .045, INK), (.76, .08, BLD2), (.83, .05, INK), (.92, .1, BLD), (.985, .1, BLD), (1.03, .0, BLD2)]
    vs = [V((0, .1, .05))]; fs = []; fc = []
    for q_, z, _ in RP:
        vs += [V((math.sin(math.tau * k / N_) * R_(math.tau * k / N_) * q_, .1 - math.cos(math.tau * k / N_) * R_(math.tau * k / N_) * q_, z)) for k in range(N_)]
    for k in range(N_):
        n_ = (k + 1) % N_; fs.append([0, 1 + k, 1 + n_]); fc.append(INK)
        for j in range(len(RP) - 1):
            fs.append([1 + j * N_ + k, 1 + (j + 1) * N_ + k, 1 + (j + 1) * N_ + n_, 1 + j * N_ + n_]); fc.append(RP[j + 1][2])
    push(m, vs, fs, INK, 'pool', LQ, 180, None, fc, None)
    # and when he goes, he leaves some behind
    # A tongue of it with the pool's own fat rim, wandering, thinning to nothing, and three drops that did not keep up
    m.bone('smear', (0, 1.1, 0.0), 'pool'); m.bone('smear2', (0, 2.5, 0.0), 'smear'); NR = 17; vs, fs, fc, wl = [], [], [], []; way = lambda y: .2 * math.sin(1.55 * y + .4)
    sw = lambda y: (lambda k: {'smear': 1 - k, 'smear2': k})(ease(seg(y, .8, 2.2)))
    CS = ((-1, 0), (-.95, .72), (-.86, 1), (-.72, .5), (0, .55), (.72, .5), (.86, 1), (.95, .72), (1, 0))
    for i in range(NR + 1):
        q = i / NR; y = -.5 + 3.6 * q; bd = max(0.0, 1 - q ** 3.2) ** .55; h_ = .105 * (1 - .55 * q) * min(1, .25 + 3 * bd)
        for u, k_ in CS:
            w = (1.02 - .56 * q) * bd * (1 + (.24 * math.sin(3.7 * y + (.5 if u < 0 else 2.9)) + .08 * math.sin(7.9 * y + (0 if u < 0 else 1.7))) * min(1, 2 * q)) + .004; vs.append(V((way(y) + w * u, 1.1 + y, h_ * k_))); wl.append(sw(y))
    n_ = len(CS)
    for i in range(NR):
        for j in range(n_ - 1):
            fs.append([n_ * i + j, n_ * i + j + 1, n_ * (i + 1) + j + 1, n_ * (i + 1) + j]); fc.append(BLD if j in (0, 1, 6, 7) else BLD2 if j in (2, 5) else INK)
    for x, y, r_, l_ in ((.16, 3.42, .15, 1.35), (-.2, 3.3, .085, 1.2), (.02, 3.86, .085, 1.6)):
        o = len(vs)
        for rr_, z_ in ((1, 0), (.86, .5), (.5, .72)):
            for k in range(10):
                a = math.tau * k / 10; vs.append(V((way(y) + x + math.sin(a) * r_ * rr_, 1.1 + y - math.cos(a) * r_ * rr_ * (l_ if math.cos(a) > 0 else 1), r_ * z_ * .55))); wl.append({'smear2': 1.0})
        for j in range(2):
            for k in range(10):
                n2 = (k + 1) % 10; fs.append([o + 10 * j + k, o + 10 * j + n2, o + 10 * j + 10 + n2, o + 10 * j + 10 + k]); fc.append(BLD if j == 0 else BLD3)
        fs.append([o + 20 + k for k in range(10)]); fc.append(BLD)
    push(m, vs, fs, INK, 'smear', LQ, 180, None, fc, wl)

    # ---- the gown that stands up out of it: one skin, thirteen folds as deep as an arm. Its columns of points run down the folds with
    # them, so that a highlight does too; it stands open over the waistcoat and is tucked under the sash
    NF, SP = 13, 6; NG = NF * SP; ZG = [2.32, 2.1, 1.88, 1.68, 1.5, 1.33, 1.16, .98, .8, .62, .46, .32, .2, .11, .05]
    GP = [(-1, 1.72), (.05, 1.66), (.11, 1.56), (.2, 1.44), (.32, 1.32), (.46, 1.21), (.62, 1.11), (.8, 1.0), (.98, .92), (1.16, .86), (1.33, .82), (1.5, .8), (1.68, .82), (1.88, .87), (2.1, .95), (2.32, 1.02), (9, 1.02)]
    GR = lambda z: next(b[1] + (a[1] - b[1]) * (b[0] - z) / (b[0] - a[0]) for a, b in zip(GP, GP[1:]) if z <= b[0]); FA = (1, .74, 1.1, .8, 1.16, .7, 1.05, .9, .76, 1.14, .8, 1.06, .72); vs, vc, wl = [], [], []
    for z0 in ZG:
        for k in range(NG):
            fi, u = k // SP, (k % SP) / SP; ph = k / NG * math.tau; a = ph + .045 * math.sin(3 * ph + 1) + .3 * (1 - z0 / 1.8) * (1 if z0 < 1.8 else 0) + .02 * math.sin(4 * z0 + 5 * ph) * seg(z0, .2, .7)
            dg = abs((math.degrees(a) + 180) % 360 - 180); op = ease((dg - 36) / 20); z = z0 if z0 < 1.5 else 1.5 + (z0 - 1.5) * op
            f_ = math.sin(math.pi * u) ** .75; am = (.05 + .15 * (1 - seg(z, .35, 1.75))) * (1 - .35 * seg(.2 - z, 0, .16)) * (FA[fi] * (1 - u) + FA[(fi + 1) % NF] * u) * (.35 + .65 * max(op, 1 - seg(z, 1.15, 1.5)))
            r_ = GR(z) + am * (1.5 * f_ - .7); r_ = r_ + (.57 - r_) * (1 - op) * seg(z, 1.2, 1.48); sq_ = .85 - .09 * seg(z, 1.7, 2.3)
            vs.append(V((math.sin(a) * r_, .13 - math.cos(a) * r_ * sq_, z)))
            rd = max(ease(1.5 - abs(fi - c_ + u - .5) * 2.6) * (1 if t1 > (1.7 - z) > t0 else max(0, 1 - 5 * min(abs(1.7 - z - t0), abs(1.7 - z - t1)))) for c_, t0, t1 in ((1, .75, 9), (3, .1, 9), (5, .9, 9), (8, .0, 9), (11, .3, 9), (12, 1.0, 9)))
            vc.append(list(mix(mix(mix(INK, BLD2, .12), mix(INK2, BLD2, .35), f_), mix(BLD2, BLD3, .75 * f_), max(rd * (.35 + .65 * f_), .55 * (1 - seg(z, .04, .16))))))
            w = {}
            for b, x in (('pool', .76 * (1 - seg(z, .08, .5))), ('body', (.24 + .76 * seg(z, .08, .5)) * (1 - seg(z, .95, 1.5))), ('waist', seg(z, .95, 1.5) * (1 - seg(z, 1.65, 2.15))), ('chest', seg(z, 1.65, 2.15))):
                if x > .004:
                    w[b] = x
            wl.append(w)
    pc = push(m, vs, [[(j + 1) * NG + k, (j + 1) * NG + (k + 1) % NG, j * NG + (k + 1) % NG, j * NG + k] for j in range(len(ZG) - 1) for k in range(NG)], INK, 'body', LQ, 180, None, None, wl); pc['vc'] = vc
    # ---- the hunch, and the two arms: the right one could lift a market hall
    m.ell((0, .22, 2.62), (1.12, .62, .5), INK, 'chest'); m.ell((0, .16, 2.15), (.78, .5, .5), INK, 'chest'); m.ell((0, .3, 2.92), (.62, .5, .34), INK, 'chest'); m.cap((0, .1, 2.8), H(0, .2, -.15), .42, .4, INK, 'head')
    for s, L in ((1, 'L'), (-1, 'R')):
        k_ = 1.0 if s > 0 else 1.02; m.ell(SH[s] + V((.06 * s, 0, .02)), (.42 * k_ ** .5, .42 * k_ ** .5, .36 * k_ ** .5), INK, 'arm' + L); 
        for k in range(3):                                                 # drips off the sleeve. Each hangs by itself: down is down, wherever the arm goes
            p = EL[s].lerp(HA[s], .12 + .26 * k) + V((0, 0, -.2 * k_)); l_ = (.42, .62, .34)[k]; b = 'dp%s%d' % (L, k); q_ = p + V((0, 0, .16)); m.bone(b, q_, 'fore' + L)
            m.tube([q_, p, p + V((0, 0, -l_ * .7)), p + V((0, 0, -l_))], [.09, .085, .035, .06], INK if k % 2 else BLD, b, fuse=None, mat=LQ, n=6, sub=2); dangle(m, [b], p + V((0, 0, -l_)), freq=1.8, damp=.3, plumb=20)

    # the sleeves: one skin each from inside the mantle to the cuff, so that they can fold right up. Gathered at the elbow in
    # ridges, and red has run down them from the shoulder and round the forearm
    for sd_ in (-1, 1):
        a_, e_, w_ = SH[sd_], EL[sd_], HA[sd_]; A_n, F_n = ('armL', 'foreL') if sd_ > 0 else ('armR', 'foreR'); u1 = (e_ - a_).normalized(); u2 = (w_ - e_).normalized(); L1_, L2_ = (e_ - a_).length, (w_ - e_).length; bk = (u1 - u2).normalized()
        P0, P3 = a_ - u1 * .16, w_ - u2 * .16; rb = .42                          # rb: how far from the elbow the bend begins
        def spine(t):
            """Where the sleeve runs, t in metres from the elbow (minus: up the arm): straight, a round bend, straight."""
            if t <= -rb: return e_ + u1 * t, u1
            if t >= rb: return e_ + u2 * t, u2
            k = (t + rb) / (2 * rb); A, B, C_ = e_ - u1 * rb, e_, e_ + u2 * rb; return A * (1 - k) ** 2 + B * 2 * k * (1 - k) + C_ * k * k, ((B - A) * (1 - k) + (C_ - B) * k).normalized()
        T0, T1 = -L1_ - .16, L2_ - .16; TS_ = [T0 + (T1 - T0) * q for q in ((0, .1, .2, .29, .36, .42, .465, .51, .555, .6, .65, .72, .8, .9, 1) if sd_ < 0 else (0, .16, .3, .4, .46, .52, .58, .65, .75, .88, 1))]; NS = 18 if sd_ < 0 else 14; hx = u1.cross(u2).normalized(); vs, fs, vc, wl = [], [], [], []
        RR_ = lambda t: (.46 - .13 * ease((t - T0) / .8)) if t < -.35 else .33 + .0 * t if t < .3 else .33 - .045 * ease((t - .3) / .5)
        RUN = [(0, .9, .30), (62, .62, .24), (128, 1.0, .27), (200, .74, .26), (262, .5, .24), (312, 1.1, .22)]      # red: angle, how far down it got (share of the way), half width in radians
        for i, t in enumerate(TS_):
            c, d = spine(t); o_ = d.cross(hx).normalized(); o_ = o_ if o_.dot(bk) > 0 or abs(t) > rb else -o_; ne = _g(t, .34)
            for k in range(NS):
                a = math.tau * k / NS; out_ = math.cos(a); rg = .034 * ne * math.sin(t * 34 + .9 * out_) * (1 - .35 * out_)      # gathers, deeper on the inside
                red_ = 0.0
                for h_, ln, wd in RUN:
                    e2 = (a - rad(h_ + 26 * math.sin(t * 3 + h_)) + math.pi) % math.tau - math.pi; u_ = (t - T0) / (T1 - T0) / ln; red_ = max(red_, ease(1.35 - abs(e2) / wd) * (1 if u_ < .86 else max(0, 1 - ((u_ - .86) / .14) ** 2)))
                r_ = RR_(t) * (1 + .05 * ne * out_) + rg + .028 * red_ - (.03 * ne if out_ < -.3 else 0); vs.append(c + (o_ * out_ + hx * math.sin(a)) * r_)
                base = mix(INK, INK2, max(0, min(1, .5 + rg * 16))); vc.append(list(mix(base, mix(BLD, BLD3, max(0, min(1, .4 + rg * 14 + .4 * max(0, out_)))), min(1, red_ * 1.2)))); w = ease((t + .30) / .60); wl.append({A_n: 1 - w, F_n: w} if .01 < w < .99 else {F_n if w > .5 else A_n: 1.0})
        for i in range(len(TS_) - 1):
            for k in range(NS):
                q = (k + 1) % NS; fs.append([i * NS + k, i * NS + q, (i + 1) * NS + q, (i + 1) * NS + k])
        if (vs[fs[0][1]] - vs[fs[0][0]]).cross(vs[fs[0][2]] - vs[fs[0][0]]).dot(vs[fs[0][0]] - spine(T0)[0]) < 0:
            fs = [f[::-1] for f in fs]
        pc = push(m, vs, fs, INK, A_n, LQ, 180, None, None, wl); pc['vc'] = vc

    # ---- front: a red waistcoat, gold buttons, under the mantle
    def cv(a, i):
        a = abs(a); return BLD if a < 40 - 2 * i else (GLD if a < 45 - 2 * i else INK)
    TP = [(.6, 1.5), (.63, 1.72), (.78, 2.0), (.95, 2.3), (1.0, 2.56), (.86, 2.84)]; TS = [.84, .82, .78, .72, .68, .66]
    lathe2(m, (0, .1, 0), TP, 40, cv, INK, 'chest', LQ, sq=TS, w=lambda i: {'waist': 1.0} if i == 0 else {'waist': .5, 'chest': .5} if i == 1 else {'chest': 1.0})
    for k in range(4):
        z = 1.68 + .2 * k; j = max(i for i in range(5) if TP[i][1] <= z); u = (z - TP[j][1]) / (TP[j + 1][1] - TP[j][1]); r_ = (TP[j][0] * (1 - u) + TP[j + 1][0] * u) * (TS[j] * (1 - u) + TS[j + 1] * u); m.ell((0, .1 - r_ - .02, z), (.055, .035, .055), GLD, 'chest', fuse=None, mat=PW, sub=1)
    lathe2(m, (0, .11, 0), [(.56, 1.38), (.67, 1.42), (.67, 1.57), (.56, 1.61)], 22, lambda a, i: GLD if abs(a) < 14 else BLD, BLD, 'waist', LQ, sq=.84)     # a sash over the join

    # ---- the mantle: it has been poured over him and it has not finished running
    MP = [(.5, 3.2), (.98, 3.26), (1.42, 3.2), (1.76, 3.0), (1.92, 2.68), (1.93, 2.5), (1.91, 2.32), (1.8, 2.27), (1.7, 2.5)]; MSQ = [.62, .62, .6, .58, .56, .56, .56, .56, .56]
    def cr1(P_, t):
        i = max(0, min(len(P_) - 2, int(math.floor(t)))); u = t - i; g = lambda k: P_[max(0, min(len(P_) - 1, k))]; f = lambda a, b, c, d: .5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3); q = (g(i - 1), g(i), g(i + 1), g(i + 2))
        return tuple(f(*x) for x in zip(*q)) if isinstance(q[0], tuple) else f(*q)
    def bkk(a):
        return 180 - (lambda d: min(d, 360 - d))(math.degrees(a) % 360)
    wave = lambda a: .5 + .5 * math.cos(9 * a + .9 * math.sin(a))              # 1 on the crest of a fold, 0 in the valley
    def run(a):
        """How far below the shoulder line the mantle has run at angle a from the front."""
        bk_ = bkk(a); fr = 180 - bk_
        return wave(a) ** 1.5 * (.55 + .4 * math.sin(2.7 * a + 1.4)) * (1 - .66 * _g(bk_, 46)) * (1 - .7 * _g(fr, 22)) + .1 * wave(a) * _g(bk_, 50) - .34 * _g(fr, 26) + .02
    def MS(a, t):
        """The mantle's outside at angle a, t = 0 at the neck, 5 at the hem, 6 under it, 8 inside."""
        a = a % math.tau; r0, z0 = cr1(MP, t); sq_ = cr1(MSQ, t); x_, y_ = math.sin(a), -math.cos(a); fo = 2 * wave(a) - 1; rp = (.055 + .062 * _g(bkk(a), 62)) * fo * min(1, t / 2.6); right = .05 * max(0, -x_) * ease(t - .4)
        return V((x_ * r0 * (1 + rp + right), .16 + y_ * r0 * (sq_ + .6 * rp), z0 + .1 * abs(x_) ** 3 * ease(t - .6) * (1 - ease((t - 4) / 1.5)) + right * 1.6 - run(a) * ease((t - 2.6) / 3.4)))
    def mw(t, a):
        x_ = abs(math.sin(a)); w = .62 * ease((x_ - .5) / .42) * min(1, t / 3); b = 'armL' if math.sin(a) > 0 else 'armR'; return {'chest': 1 - w, b: w} if w > .02 else {'chest': 1}
    def al(k, n):
        """The angle of column k of n: the same number of them on every fold, one right on each crest and each valley."""
        x = math.tau * k / n; a = x
        for _ in range(6):
            a = x - .1 * math.sin(a)
        return a
    def poured(NA, rows, colf, lift, bone='chest'):
        """A skin over the mantle: rows of (t(a), how proud of it), all the way round."""
        vs, vc, wl = [], [], []
        for j, (tf, up) in enumerate(rows):
            for k in range(NA):
                a = al(k, NA); t = tf(a) if callable(tf) else tf; p = MS(a, t)
                if up:
                    n_ = (MS(a + .03, t) - MS(a - .03, t)).cross(MS(a, t + .05) - MS(a, max(0, t - .05))).normalized(); n_ = n_ if n_.dot(p - V((0, .16, 2.4))) > 0 else -n_; p = p + n_ * up
                vs.append(p); vc.append(list(colf(a, t, j))); wl.append(mw(t, a))
        fs = [[(j + 1) * NA + k, (j + 1) * NA + (k + 1) % NA, j * NA + (k + 1) % NA, j * NA + k] for j in range(len(rows) - 1) for k in range(NA)]
        pc = push(m, vs, fs, BLD, bone, LQ, 180, None, None, wl); pc['vc'] = vc; return pc
    def mcol(a, t, j):
        w = wave(a); return C('#2c0710') if t > 6.6 else mix(BLD3, C('#ff5a44'), .7) if 5.6 < t < 5.9 else mix(mix(BLD2, C('#3a0710'), .45 * _g(bkk(a), 70)), BLD3 if t > 4 else mix(BLD, BLD3, .35), w ** .8)
    poured(90, [(t, 0) for t in (.6, 1.4, 2.0, 2.5, 2.95, 3.4, 3.9, 4.45, 4.95, 5.35, 5.75, 6.2, 7, 8)], mcol, 0)
    # and a second pour on top of the first, black: it lies over the red with a lip of its own, and its tongues run down the folds
    def tongue(a):
        w = ease(.5 + .5 * math.cos(7 * a + 1.2 + .5 * math.sin(2 * a))) * (.56 + .44 * math.sin(3 * a + 2)); return 2.35 + 2.2 * w * (1 - .35 * _g(180 - bkk(a), 40))
    poured(96, [(0, .06), (lambda a: 1.5, .06), (lambda a: 1.5 + (tongue(a) - 1.5) * .5, .055), (lambda a: 1.5 + (tongue(a) - 1.5) * .86, .055), (lambda a: tongue(a) + .02, .045), (lambda a: tongue(a) + .09, -.02)], lambda a, t, j: C('#f0382c') if j == 4 else INK2 if j >= 2 else INK, 0)
    # the third is red again and comes out from under the collar in broad tongues: from above, and from behind, he is not a black lump
    def fresh(a):
        w = ease(.98 * (.5 + .5 * math.cos(6 * a + .5 * math.sin(3 * a + 1)))) ** 1.25; return .7 + (2.0 + .5 * math.sin(2 * a + .6)) * w
    poured(90, [(0, .1), (lambda a: fresh(a) * .45, .105), (lambda a: fresh(a) * .8, .105), (lambda a: fresh(a), .095), (lambda a: fresh(a) + .12, .02)], lambda a, t, j: (BLD, mix(BLD, BLD3, .7), BLD3, C('#ee3a2a'), C('#ee3a2a'))[j], 0)

    # collar: it stands up behind the wig in two blades, and one of them has got the better of the other
    # It is a wave of the stuff that stopped halfway: thick, rolled over at the lip, two horns that curl back, and low in the middle
    # so that the wig shows from behind. Black at the root, red where it thins, with ribs where it ran down again
    NK = 38; SEC = [(0, 0), (.3, 0), (.58, 0), (.82, 0), (.97, 0), (1.05, .5), (.97, 1), (.7, 1), (.3, 1), (0, 1)]; RIB = ((-104, 7, .8), (-52, 6, .62), (-22, 5, .9), (24, 6, .85), (50, 5, .6), (92, 7, .75)); vs, fs, vc = [], [], []
    ck = lambda dg: .27 - .2 * _g(dg + 2, 30) + (.95 * _g(dg - 74, 19) if dg > 0 else .88 * _g(dg + 77, 19)) - .16 * ease((abs(dg) - 108) / 20)
    for i in range(NK + 1):
        dg = -128 + 256 * i / NK; a = rad(dg); pk = ck(dg); hn = _g(dg - 74, 24) if dg > 0 else .95 * _g(dg + 77, 24); th = .075 * (1 - .3 * hn) * min(1, .4 + 12 * (1 - abs(dg) / 128)); d_ = V((math.sin(a), math.cos(a) * .7, 0)).normalized()
        rb_ = lambda t: sum(_g(dg - g_, w_) * ease((t - 1 + l_) / .25) for g_, w_, l_ in RIB)
        for t, in_ in SEC:
            r_ = .78 + .34 * t ** 1.3 + hn * .84 * t ** 2.2; p = V((math.sin(a) * r_, .3 + math.cos(a) * r_ * .62 + .1 * t + .2 * hn * t ** 3, 3.08 + (pk + .04) * (t - .22 * hn * max(0, t - .62) ** 1.5)))
            k = min(1, rb_(t)); p = p + (d_ * (.034 * k * (1 - .5 * t)) if in_ == 0 else -d_ * th * in_ if in_ == 1 else -d_ * th * .5); vs.append(p)
            c = mix(BLD2, BLD, t) if in_ == 1 else mix(C('#ff4232'), C('#ffa030'), ease(hn * 1.6 - .5)) if in_ == .5 else mix(INK if t < .3 else INK2, mix(BLD, BLD3, max(0, t * pk - .5)), min(1, max(ease((t * pk - .1) / .34), k * ease((t - .05) / .25))))
            if hn > .25:                                       # the horns' outer sides burn out to brass at the tip: that is what shows from anywhere above
                c = mix(c, mix(C('#f07818'), C('#ffbe3a'), ease((t - .75) / .25)), ease((t - .3) / .25) * ease((hn - .25) / .35))
            vc.append(list(c))
    ns_ = len(SEC); fs = [[i * ns_ + j, (i + 1) * ns_ + j, (i + 1) * ns_ + j + 1, i * ns_ + j + 1] for i in range(NK) for j in range(ns_ - 1)]
    o_ = sum((vs[x_] for x_ in fs[NK // 2 * (ns_ - 1)]), Vector()) / 4; q_ = fs[NK // 2 * (ns_ - 1)]
    if (vs[q_[1]] - vs[q_[0]]).cross(vs[q_[2]] - vs[q_[0]]).dot(o_ - V((0, 0, o_.z))) < 0:
        fs = [f[::-1] for f in fs]
    pc = push(m, vs, fs, INK, 'chest', LQ, 180, None, None, None); pc['vc'] = vc

    # ---- the cape: black outside, red inside, running into the pool
    RW = [(2.84, 1.02, .6), (2.4, 1.16, .76), (1.8, 1.2, .9), (1.2, 1.25, 1.05), (.6, 1.38, 1.24), (.06, 1.7, 1.58)]; NC = 5; NX = 32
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
    g = [[CP(rad(-100 + 200 * i / NX), j / 2) for j in range(1, 11)] for i in range(NX + 1)]
    pc = sheet(m, g, .05, INK, mat=LQ, w=lambda i, j: cw(i, j + 1), hem=BLD); nc_ = 2 * NX * 9; pc['fc'] = [None] * nc_ + pc['fc'][nc_:]
    pc['vc'] = [list(ccol(i - .5, j)) for i in range(NX + 1) for j in range(1, 11)]; pc['vc'] += [[x * .72 for x in c] for c in pc['vc']]; _lining(pc, V((0, -.3, 1.6)), BLD)

    # the crests melt: runs of it come down the folds and spread where they land
    for k, a in enumerate((-100, -50, 0, 50, 100)):
        a_ = rad(a); c_ = max(0, min(NC - 1, int((a + 100) / 200 * NC))); st = (2.9, 2.2, 3.3, 2.5, 2.8)[k]; col = BLD if k != 2 else INK2; out_ = lambda j, o_: CP(a_, j) + V((math.sin(a_), math.cos(a_), 0)) * o_
        m.tube([out_(st, -.02), out_(st + .4, .02), out_(4.2, .03), out_(4.75, .05)], [.03, .055, .1, .15], col, 'cq%d' % c_, fuse=None, mat=LQ, n=7, sub=2)
        q = out_(5, .0); dr = V((math.sin(a_), math.cos(a_), 0)); sd = V((dr.y, -dr.x, 0)); w_ = .3 + .05 * (k % 3); ln = .24 + .1 * ((k * 2) % 3)
        vs = [V((q.x, q.y, .1))]; fs = []; fc = []
        for ri, (rr_, z_) in enumerate(((.8, .11), (1.0, 0.0))):
            for h_ in range(12):
                b_ = math.tau * h_ / 12; e_ = math.cos(b_); vs.append(V((q.x, q.y, z_)) + dr * (rr_ * (e_ * (ln + .22) + .1)) + sd * (rr_ * math.sin(b_) * w_ * (1 - .3 * max(0, e_))))
        for h_ in range(12):
            n_ = (h_ + 1) % 12; fs += [[0, 1 + n_, 1 + h_], [1 + h_, 1 + n_, 13 + n_, 13 + h_]]; fc += [col, col]
        push(m, vs, fs, col, 'pool', LQ, 180, None, fc, None)

    # the last banner any shop puts up: paper, pinned at the corners, sagging into the folds, torn along the bottom
    def onback(x, z, up=.72, lift=.05):
        lo, hi = 0.0, 5.0
        for _ in range(16):
            j = (lo + hi) / 2; lo, hi = (j, hi) if CP(math.pi * 0, j, up).z > z else (lo, j)
        j = (lo + hi) / 2; rr = RW[min(4, int(j))][1] * (1 + .1); a = -x / rr; q = CP(a, j, up); return q + V((math.sin(a), math.cos(a), .12)).normalized() * lift, cw0((a + rad(100)) / rad(200) * NX, max(0, min(5, int(round(j)))))
    for k, (w, z, col) in enumerate((('ALL', 1.86, C('#f6cf2e')), ('MUST', 1.38, C('#d5281f')), ('GO', .9, C('#f6cf2e')))):
        W_, H_ = .66 + .05 * k, .21; ink = C('#a3101a') if k != 1 else C('#fff8e8'); tl = (.05, -.04, .03)[k]
        gx_ = [-1 + 2 * i / 12 for i in range(13)]; tear = [0, .05, -.02, .06, 0, .03, -.03, .07, .01, .05, -.02]; gg, ww = [], []
        for i, u in enumerate(gx_):
            row = [onback(u * W_, z + tl * u + zz - .03 * (1 - u * u)) for zz in (H_, 0, -H_ + tear[(i + 3 * k) % 11])]; gg.append([q[0] for q in row]); ww.append([q[1] for q in row])
        sheet(m, gg[::-1], .02, col, mat=PA, w=lambda i, j, ww=ww[::-1]: ww[i][j], thr=60, hem=dark(col, .75))
        for lay_, (th, c, lf) in enumerate(((.1, dark(col, .42) if k == 1 else C('#fff3c4'), .07), (.06, ink, .08))):
            vs, fs, wl = [], [], []; h_ = .27; u_ = h_ / 1.5; n_ = len(w); full = (n_ * 1.42 - .42) * u_; kx = min(1.35, 1.1 / full); x0 = -full * kx / 2
            for ch in w:                                                   # each stroke is cut short enough to lie down with the paper
                for ax, az, bx, bz in FONT[ch]:
                    a = Vector((x0 + ax * u_ * kx, az * u_)); b = Vector((x0 + bx * u_ * kx, bz * u_)); d = (b - a).normalized(); nn = Vector((-d.y, d.x)) * th / 2; a = a - d * th / 2; b = b + d * th / 2; ns = max(1, int(round((b - a).length / .1))); o = len(vs)
                    for i in range(ns + 1):
                        for sg in (-1, 1):
                            v = a.lerp(b, i / ns) + nn * sg; q, w_ = onback(v.x, z + v.y - h_ / 2 + tl * v.x / W_ - .01, lift=lf); vs.append(q); wl.append(w_)
                    fs += [[o + 2 * i, o + 2 * i + 2, o + 2 * i + 3, o + 2 * i + 1] for i in range(ns)]
                x0 += 1.42 * u_ * kx
            push(m, vs, fs, c, 'chest', PA, 60, None, None, wl)
        for u in (-1, 1):
            q, w_ = onback(u * W_ * .93, z + tl * u + H_ * .78, lift=.07); m.ell(q, .045, GLD, 'chest', fuse=None, mat=PW, sub=1); m.pieces[-1]['w'] = [w_] * len(m.pieces[-1]['v'])

    # ---- the face: one mask of it, pushed out in front of the wig. Brows, cheekbones, a long nose, and then the smile
    ZF = [-.8, -.76, -.7, -.62, -.52, -.42, -.32, -.24, -.17, -.11, -.05, .01, .07, .13, .19, .25, .31, .38, .46, .54]
    def WF(z):
        ks = [(-.8, .1), (-.76, .19), (-.66, .32), (-.5, .45), (-.3, .56), (-.05, .62), (.2, .62), (.4, .54), (.54, .4)]
        for (a, b), (c, d) in zip(ks, ks[1:]):
            if z <= c:
                return b + (d - b) * (z - a) / (c - a)
        return .4
    brow = lambda x: .235 + .36 * abs(x); gu = lambda x: -.235 + .8 * x * x; gl = lambda x: -.56 + 2.18 * x * x      # the mouth, top and bottom; its corners are at .485
    def fy(x, z, deep=True):
        """Depth of the face at (x, z) in head space: forward is minus."""
        W = WF(z); u = max(-1, min(1, x / W)); y = .12 - .42 * math.sqrt(max(0, 1 - (u * .96) ** 2)) ** .8; ax = abs(x)
        y += .1 * max(0, (z - .3) / .24) ** 2
        y -= .13 * _g(z - brow(x), .062) * ease((.56 - ax) / .14) * (.75 + .25 * ease(ax / .1))
        if z < .27:
            t = max(0, min(1, (.27 - z) / .34)); y -= (.04 + .17 * t) * _g(ax, .055 + .035 * t) * ease((z + .16) / .08)
        y -= .1 * _g(z - (-.035 + .3 * max(0, ax - .2)), .055) * ease((ax - .14) / .16) * ease((.62 - ax) / .1)
        y += .06 * _g(math.hypot((ax - .25) / 1.25, z - .15), .1)
        y -= .1 * _g(math.hypot(x * .8, z + .68), .13)
        return y
    def fcol(x, z):
        ax = abs(x); k = max(_g(z - brow(x) - .01, .055) * ease((.55 - ax) / .1), _g(z - (-.03 + .3 * max(0, ax - .2)), .045) * ease((ax - .12) / .12), _g(ax, .06) * ease((z + .16) / .08) * ease((.26 - z) / .1), .3 * _g(math.hypot(x * .8, z + .7), .13))
        so = min(1, 1.6 * _g(math.hypot((ax - .25) / 1.35, z - .13), .12)); return mix(mix(mix(INK, BLD2, .3), BLD3, min(1, 1.1 * k ** 1.25)), INK, so)
    NU = 26; US = [math.sin(math.pi / 2 * (-1 + 2 * i / NU)) * .55 + .45 * (-1 + 2 * i / NU) for i in range(NU + 1)]; vs, vc, wl = [], [], []
    jw = lambda z, x: ease((gl(min(.45, abs(x))) + .07 - z) / .12) if abs(x) < .46 else ease((-.12 - z) / .3)
    for z in ZF:
        for u in US:
            x = u * WF(z); y = fy(x, z); vs.append(H(x, y, z)); vc.append(list(fcol(x, z))); w = jw(z, x); wl.append({'jaw': w, 'head': 1 - w} if 0 < w < 1 else {'jaw' if w >= 1 else 'head': 1.0})
    n_ = NU + 1; fs = [[j * n_ + i, j * n_ + i + 1, (j + 1) * n_ + i + 1, (j + 1) * n_ + i] for j in range(len(ZF) - 1) for i in range(NU)]
    pc = push(m, vs, fs, BLD, 'head', LQ, 180, None, None, wl); pc['vc'] = vc
    m.ell(H(0, .16, .06), (.55, .36, .55), INK, 'head'); m.ell(H(0, .2, -.42), (.36, .26, .3), INK, 'jaw', fuse='b')
    for x, l_ in ((-.13, .26), (.08, .4), (.22, .2)):
        m.tube([H(x, fy(x, -.7), -.7), H(x, -.2, -.78 - l_ * .5), H(x, -.2, -.78 - l_)], [.07, .034, .05], BLD if l_ > .3 else INK, 'jaw', fuse=None, mat=LQ, n=7, sub=2)
    # the smile: one clean crescent from ear to ear, lit from behind, and five teeth, all of them his
    XS = [-.485 + .97 * i / 16 for i in range(17)]; my = lambda x: fy(x, -.3) - .035
    vs = []; wl = []; fs = []
    for x in XS:
        a_, b_ = gl(x), gu(x)
        for q in range(3):
            z = a_ + (b_ - a_) * q / 2; vs.append(H(x, my(x) + .012 * (1 - q) ** 2, z)); wl.append({'jaw': 1.0} if q == 0 else {'jaw': .4, 'head': .6} if q == 1 else {'head': 1.0})
    fs = [[3 * i + q, 3 * i + 3 + q, 3 * i + 4 + q, 3 * i + 1 + q] for i in range(16) for q in range(2)]; push(m, vs, fs, HOT, 'head', 'glow', 180, None, None, wl)
    m.tube([H(x, my(x) - .012, gu(x) + .02) for x in XS[::2]], [.02, .032, .036, .036, .034, .036, .036, .032, .02], BLD3, 'head', fuse=None, mat=LQ, n=6, sub=1)       # lips
    m.tube([H(x, my(x) - .01, gl(x) - .02) for x in XS[::2]], [.02, .03, .036, .04, .042, .04, .036, .03, .02], BLD3, 'jaw', fuse=None, mat=LQ, n=6, sub=1)
    for k, x in enumerate((-.32, -.165, 0, .165, .32)):
        g_ = gu(x) - gl(x); L_ = g_ * (.86, .8, .76, .84, .8)[k]; c = GLD if k == 3 else C('#fffaf0'); a_ = math.degrees(math.atan2(my(x + .03) - my(x - .03), .06))
        rbox(m, H(x, my(x) - .03, gu(x) - L_ / 2 + .012), (.15, .06, L_), c, 'head', rot=HF.r((0, -math.degrees(math.atan(1.6 * x)) * .55, a_)), bevel=.022, mat=PA if k != 3 else PW, grime=0, wear=0, fn=lambda v, L_=L_: V((v.x * (1 + .16 * v.z / L_), v.y, v.z)))
    # eyes: one is a slash, the other an eyeglass, for valuations. They are the same width, and the brightest things about him
    ey = fy(-.25, .14) - .1; plate(m, Fr(H(-.255, ey, .14), HF.r((0, 0, -16))), [(-.22, .15), (-.17, .015), (-.03, -.065), (.19, -.1), (.13, .01), (-.02, .08)], .06, HOT, 'eyes', .012, mat='glow'); plate(m, Fr(H(-.255, ey - .05, .14), HF.r((0, 0, -16))), [(-.13, .072), (-.1, .026), (-.01, -.018), (.1, -.045), (.06, -.006), (-.02, .025)], .03, WRM, 'eyes', .006, mat='glow', back=False)
    e = Fr(H(.265, ey - .03, .14), HF.r((-4, 0, 12))); m.bone('lens', e.o, 'eyes')
    m.torus(e.o, .168, .036, GLD, 'eyes', rot=e.r((90, 0, 0)), n=18, m=6, mat=PW); m.ell(e.p(0, .01, 0), (.145, .035, .145), WRM, 'lens', rot=e.R, fuse=None, mat='glow', sub=2); m.ell(e.p(-.02, -.03, -.005), (.045, .014, .062), INK, 'lens', rot=e.R, fuse=None, mat=LQ, sub=1)
    m.bone('lids', H(0, -.2, .14), 'head')                                 # and shut for good, when the time comes
    for s in (1, -1):
        c_ = V((.262 * s, fy(.262, .14) - .012, .14)); m.ell(H(*c_), (.17, .075, .115), C('#e0564a'), 'lids', rot=HF.r((0, -14 * s, 14 * s)), fuse=None, mat=LQ, sub=2)
        m.tube([H(c_.x + x * s, c_.y - y, c_.z + z) for x, y, z in ((-.17, .02, -.035), (-.09, .07, -.075), (.02, .078, -.075), (.12, .05, -.03), (.18, .0, .03))], [.012, .02, .022, .018, .01], INK, 'lids', fuse=None, mat=LQ, n=5, sub=2)
    mc = [e.p(.16, .0, -.04), H(.56, -.2, -.24), H(.54, -.16, -.62)]; m.bone('fob', mc[0], 'head'); m.tube(mc, .014, GLD, 'fob', fuse=None, mat=PW, n=4, sub=3); dangle(m, ['fob'], mc[2], freq=1.7, damp=.12, lim=30)

    # ---- the wig: till rolls, set well back from the cheeks
    red = C('#d5342c'); m.bone('wig', H(0, .28, .3), 'head')               # it comes off, once

    def roll(p, ax, r, L_, bone, n=10, back=False):
        pr = [(r, 0), (r, L_)] if back else [(r * .3, .012), (r * .5, 0), (r * .94, 0), (r, .016), (r, L_ - .016), (r * .94, L_), (r * .5, L_), (r * .3, L_ - .012)]
        rings(m, V(p) - V(ax).normalized() * L_ / 2, ax, [(0, .0)] + pr + [(0, L_)] if back else pr, [PNK, WHT, PNK] if back else [INK, PNK, WHT, WHT, WHT, PNK, INK], WHT, bone, n=n, mat=PA, thr=50)
    m.ell(H(0, .28, .3), (.56, .4, .46), PAP, 'wig', fuse=None, mat=PA)
    for x, y, z, ry in ((-.45, -.02, .5, 18), (-.155, -.12, .62, 5), (.155, -.12, .62, -5), (.45, -.02, .5, -18)):       # the fringe
        roll(H(x, y, z), HF.d(math.cos(rad(ry)), .5 * x, -math.sin(rad(ry))), .165, .29, 'wig')
    for x, ry in ((-.33, 12), (0, 0), (.33, -12)):
        roll(H(x, .14, .82 - .35 * abs(x)), HF.d(math.cos(rad(ry)), .3 * x, -math.sin(rad(ry))), .165, .31, 'wig')
    for z, n__ in ((.62, 3), (.28, 4)):
        for k in range(n__):
            a = rad(-54 + 108 * k / (n__ - 1)); roll(H(math.sin(a) * .58, .2 + math.cos(a) * .42, z), HF.d(math.cos(a), -math.sin(a), 0), .16, .36, 'wig', n=8, back=True)
    for s, L in ((1, 'L'), (-1, 'R')):                                     # and two falls of them, down to the mantle and no further: the cheeks stay clear
        for k, (x, y, z) in enumerate(((.64, .36, .3), (.68, .38, -.02))):
            roll(H(x * s, y, z), HF.d(1, .12 * s, 0), .17, .32, 'wig')

    def strip(nm, top, dirs, wd, par, floor=.05):                          # receipts, printed and unrolling
        pts = [V(top)]; bs = []
        for d in dirs:
            pts.append(pts[-1] + V(d))
        for k in range(len(dirs)):
            b = '%s%d' % (nm, k); m.bone(b, pts[k], par if k == 0 else bs[-1]); bs.append(b)
        sd = V((1, 0, 0)); g = []
        for k in range(len(pts)):
            g.append([pts[k] + sd * wd * q for q in (-.5, .5)])
            if k < len(pts) - 1:
                g.append([pts[k].lerp(pts[k + 1], .5) + sd * wd * q for q in (-.5, .5)])
        sheet(m, g, .02, WHT, mat=PA, colf=lambda i, j: WHT if i % 2 else PAP, hem=red, w=lambda i, j: {bs[min(len(bs) - 1, i // 2)]: 1.0})
        for k in range(len(dirs)):
            mid = pts[k].lerp(pts[k + 1], .5); f = stand(mid, pts[k] - pts[k + 1], (0, 1, .2)); ln = V(dirs[k]).length
            flat(m, f, [[(-wd * .36, z), (wd * w_, z), (wd * w_, z + .03), (-wd * .36, z + .03)] for z, w_ in ((-.4 * ln, .3), (-.2 * ln, .1), (0, .34), (.2 * ln, .2))], INK, bs[k], PA, .016)
        dangle(m, bs, pts[-1], freq=.9, damp=.22, hang=.4, floor=floor, lim=50, drive=lambda c, t: (1.0 * sn(t, .2), 1.6 + 1.4 * sn(2 * t), .6))
    for i, x in enumerate((-.2, .18)):
        strip('rc%d' % i, H(x, .6, .3), [(x * .5, .32, -.08), (x * .8, .16, -.18 - .04 * i)], .26, 'wig')

    # ---- hands and cuffs
    for s, L in ((1, 'L'), (-1, 'R')):
        k_ = 1.0 if s > 0 else 1.02; d2 = (HA[s] - EL[s]).normalized(); rings(m, HA[s] - d2 * .28 * k_, d2, [(.27 * k_, 0), (.33 * k_, .02), (.33 * k_, .12 * k_), (.26 * k_, .14 * k_), (.2 * k_, .05)], [GLD, GLD, GLD, INK], GLD, 'fore' + L, n=16, mat=PW); rings(m, HA[s] - d2 * .15 * k_, d2, [(.2 * k_, 0), (.23 * k_, .04), (.17 * k_, .13)], None, WHT, 'fore' + L, n=12, mat=PA)
    # ---- the gavel, which is also the axe: it lies over the shoulder, blade out
    D0 = V((-.16, .64, .75)).normalized(); S0 = V((1, .25, 0)); S0 = (S0 - D0 * S0.dot(D0)).normalized(); hd, gx = D0, S0
    h0 = HA[-1] - hd * .85; GL_ = 1.95; h1 = HA[-1] + hd * GL_; q_ = GL_ + .85
    m.cyl(h0, h1 + hd * .3, .066, WOODD, 'gavel', n=10, mat=TI)
    for u in (.02, .5, 1.15, 1.8, 2.5):
        rings(m, h0 + hd * u, hd, [(.074, 0), (.094, .02), (.094, .08), (.074, .1)], None, GLD if u < 2 else GLDD, 'gavel', n=9, mat=PW)
    m.ell(h0 - hd * .06, .12, GLD, 'gavel', fuse=None, mat=PW)
    prof_ = [(.0, -.78), (.36, -.78), (.42, -.73), (.42, -.58), (.36, -.54), (.35, -.44), (.29, -.38), (.29, -.1), (.33, -.06), (.33, .1), (.29, .14), (.29, .3), (.22, .34), (.18, .42), (0, .42)]
    rings(m, h1, -gx, prof_, [WOOD_, GLDD, WOOD_, GLD, WOODD, WOOD_, WOOD_, GLD, GLD, GLD, WOOD_, WOOD_, GLD, GLD], WOOD_, 'gavel', n=18, mat=TI, thr=40)
    for r, z0, z1, c in ((.435, -.72, -.6, GLD), (.345, -.06, .1, GLD)):
        rings(m, h1, -gx, [(r - .03, z0 - .015), (r, z0), (r, z1), (r - .03, z1 + .015)], None, c, 'gavel', n=18, mat=PW, cap=False)
    bf = Fr(h1, Matrix((-gx, hd.cross(-gx), hd)).transposed()); K = 1.12                  # x: out along the blade, z: along the haft
    arc = [(.98 + .1 * math.cos(rad(q)), .74 * math.sin(rad(q))) for q in (-90, -60, -30, 0, 30, 60, 90)]; bl = [(.36, -.14), (.62, -.24), (.86, -.8)] + [(x + .16 * math.cos(math.asin(max(-1, min(1, z / .8)))), z) for x, z in arc[1:-1]] + [(.86, .8), (.62, .24), (.36, .14)]; bl = [(x * K, z * K) for x, z in bl]
    plate(m, Fr(bf.p(0, .035, 0), bf.R), bl, .07, STL, 'gavel', .03, mat=PW); edge = [(x + .035, z) for x, z in bl[2:-2]]
    m.tube([bf.p(x, 0, z) for x, z in edge], .036, HOT, 'gavel', fuse=None, mat='glow', n=6, sub=2)
    for x, z, l_ in ((1.1, -.8, .34), (1.2, .1, .26)):
        o = bf.p(x, 0, z); m.tube([o + V((0, 0, .06)), o - V((0, 0, l_ * .6)), o - V((0, 0, l_))], [.045, .02, .036], BLD, 'gavel', fuse=None, mat=LQ, n=6, sub=2)
    # the hand round the haft: a palm behind it, four fingers and a thumb right round
    o = HA[-1]; e1 = (o - EL[-1]); e1 = (e1 - hd * e1.dot(hd)).normalized(); e2 = hd.cross(e1); wrap = lambda c, th, r: c + (e1 * math.cos(rad(th)) + e2 * math.sin(rad(th))) * r
    m.ell(o - e1 * .13, (.2, .17, .27), WHT, 'handR', rot=basis(hd, e1), fuse=None, mat=PA)
    for k in range(4):
        c = o + hd * (.2 - .135 * k); m.tube([wrap(c, th, r) for th, r in ((150, .22), (90, .19), (25, .175), (-45, .16), (-95, .13))], [.072, .078, .074, .066, .05], WHT, 'handR', fuse=None, mat=PA, n=7, sub=2); m.ell(wrap(c, -100, .13), (.055, .055, .055), BLD, 'handR', fuse=None, mat=LQ, sub=1)
    m.tube([wrap(o + hd * .1, 210, .24), wrap(o + hd * .26, 265, .19), wrap(o + hd * .3, 320, .17)], [.085, .075, .055], WHT, 'handR', fuse=None, mat=PA, n=7, sub=2)

    # ---- lot 1: a shop, with the lights on
    sf = Fr(HA[1] + V((.02, -.14, .2)), (8, -6, 14)); q = lambda x, y, z: sf.p(x, y, z); sb = lambda c, sz, col, mat=PW, r=(0, 0, 0), bv=.012: rbox(m, q(*c), sz, col, 'shop', rot=sf.r(r), bevel=bv, mat=mat)
    sb((0, 0, .02), (.9, .72, .09), C('#6b6660')); sb((0, .04, .36), (.76, .54, .62), BRK); sb((0, .04, .69), (.86, .64, .07), CRM)
    rbox(m, q(0, .04, .86), (.84, .62, .3), SLT, 'shop', rot=sf.R, bevel=.02, mat=PW, fn=lambda v: V((v.x * (.78 - 1.2 * v.z if v.z > 0 else 1), v.y * (.6 - 1.2 * v.z if v.z > 0 else 1), v.z)))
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
    for x, y, l_ in ((-.3, -.3, .34), (.38, .1, .4)):
        o = q(x, y, 0); m.tube([o + V((0, 0, .04)), o - V((0, 0, l_ * .6)), o - V((0, 0, l_))], [.05, .022, .04], INK if l_ > .35 else BLD, 'shop', fuse=None, mat=LQ, n=6, sub=2)
    o = HA[1]; m.ell(o + V((0, -.02, -.02)), (.2, .2, .12), WHT, 'handL', rot=sf.R, fuse=None, mat=PA)
    for k, (dx, dy) in enumerate(((-.46, .06), (-.44, -.24), (-.18, -.5), (.16, -.5), (.5, -.16))):      # it does not mean to put it down
        a = o + sf.d(dx * .3, dy * .3 - .04, -.0); b_ = q(dx * .8, dy * .85 - .02, -.1); c = q(dx * 1.08, dy * 1.05 - .02, .06); e = q(dx * 1.0, dy * .9, .25)
        m.tube([a, b_, c, e], [.075, .068, .058, .04], WHT, 'handL', fuse=None, mat=PA, n=7, sub=2); m.cone(c.lerp(e, .7), e + (e - c).normalized() * .12, .05, .012, BLD, 'handL', n=6, mat=LQ)

    # ---- what he has sold already, well clear of his front
    ch = [V((-1.02, -.7, 2.5)), V((-.58, -.94, 2.18)), V((-.02, -1.06, 1.98)), V((.54, -.96, 1.96)), V((.98, -.68, 2.24))]; pt = Path_(ch, .1); m.bone('chain', (0, -.5, 2.5), 'chest')
    for k in range(24):
        u = 4 * (k + .5) / 24; m.torus(pt.pos(u), .06, .018, GLDD if k % 2 else GLD, 'chain', rot=basis(pt.tan(u).orthogonal(), pt.tan(u)) if k % 2 else basis(pt.tan(u).cross(pt.tan(u).orthogonal()), pt.tan(u)), n=6, m=3, mat=PW)
    for i, (u, w, c, ik) in enumerate(((.8, 'TOYS', TEA, WHT), (2.0, 'CAFE', CRM, BLD), (3.3, 'PETS', C('#e0a040'), INK))):
        o = pt.pos(u) + V((0, -.05, 0)); b = 'sg%d' % i; m.bone(b, o, 'chain'); f = Fr(o, (0, (7, -4, -8)[i], (-14, 0, 20)[i]))
        for s in (1, -1):
            m.cyl(o, f.p(.13 * s, 0, -.12), .01, GLDD, b, n=4, mat=PW)
        rbox(m, f.p(0, 0, -.27), (.66, .05, .36), c, b, rot=f.R, bevel=.02, mat=PA); word(m, Fr(f.p(0, -.025, -.365), f.R), w, .2, ik, b, (INK, WHT, CRM)[i], lift=.006, w=.5, mat=PA)
        dangle(m, [b], f.p(0, 0, -.3), freq=1.5, damp=.14, lim=30)

    # ---- in the pool: hands of the same stuff, and what they are holding on to
    def claw(k, o, top, grip, col, item):
        """A liquid arm from o on the floor up to top; its hand is closed on whatever item(f, bone) builds at top."""
        b = 'clw%d' % k; o, top = V(o), V(top); m.bone(b, o, 'pool'); d = (top - o); out_ = V((o.x, o.y - .1, 0)).normalized(); f = stand(top, grip[0], grip[1]); w_ = f.p(0, .2, -.06); el_ = o.lerp(top, .5) + out_ * .1 + f.d(0, 1, 0) * .3
        m.tube([o + V((0, 0, -.05)) - out_ * .06, o + V((0, 0, .16)), el_, w_], [.34, .2, .135, .115], col, b, fuse=None, mat=LQ, n=8, sub=2)
        item(f, b); m.ell(f.p(0, .1, -.02), (.17, .1, .15), col, b, rot=f.R, fuse=None, mat=LQ, sub=2)
        for i in range(4):                                                 # over the top edge and down the front of it
            x = -.15 + .1 * i; m.tube([f.p(x * .8, .1, .06), f.p(x, .06, .2 + .02 * (i % 2)), f.p(x * 1.1, -.07, .2), f.p(x * 1.15, -.09, .06 - .04 * (i % 2))], [.055, .05, .046, .034], col, b, fuse=None, mat=LQ, n=6, sub=2)
        p = el_; m.tube([p, p + V((0, 0, -.2)), p + V((0, 0, -.34))], [.08, .03, .045], BLD, b, fuse=None, mat=LQ, n=6, sub=2)

    def shut_(f, b):                                                       # a length of roller shutter
        for i in range(5):
            rbox(m, f.p(.05, 0, .08 - .135 * i), (.84, .05, .13), (STL, C('#8b97a4'))[i % 2], b, rot=f.r((9, 0, 0)), bevel=.012, mat=PW)
        rbox(m, f.p(.05, 0, -.6), (.9, .08, .08), C('#f0b00e'), b, rot=f.R, bevel=.015, mat=PW)

    def sign_(words, c, ik, ed, w=1.0, h=.6):
        def go(f, b):
            rbox(m, f.p(0, 0, -.17), (w, .05, h), c, b, rot=f.R, bevel=.015, mat=PW); word(m, Fr(f.p(0, -.026, -.42), f.R), words, .3, ik, b, ed, lift=.006, w=w * .86, mat=PA); word(m, Fr(f.p(0, .026, -.42), f.r((0, 0, 180))), words, .3, ik, b, None, lift=.006, w=w * .86, mat=PA)
        return go

    def awn_(f, b):                                                        # somebody's awning, stripes and all
        for i in range(6):
            rbox(m, f.p(-.32 + .13 * i, -.02, -.16), (.13, .05, .6), C('#2d7a45') if i % 2 else WHT, b, rot=f.r((14, 0, 0)), bevel=.01, mat=PW); m.cyl(f.p(-.32 + .13 * i, .055, -.44), f.p(-.32 + .13 * i, .005, -.44), .065, C('#2d7a45') if i % 2 else WHT, b, n=8, mat=PW)
    claw(0, (1.42, -.98, 0), (1.72, -1.2, .82), (V((.35, .1, 1)), V((.35, -1, .15))), INK2, shut_)
    claw(1, (-1.42, -.98, 0), (-1.78, -1.25, .98), (V((-.22, .12, 1)), V((-.3, -1, .2))), INK2, sign_('SOLD', WHT, C('#c01f1c'), None))
    claw(2, (1.6, .95, 0), (1.95, 1.12, 1.02), (V((.2, -.1, 1)), V((.8, .55, .25))), BLD, awn_)
    claw(3, (-1.55, 1.0, 0), (-1.9, 1.2, .9), (V((-.2, -.05, 1)), V((-.75, .65, .25))), BLD, sign_('SHUT', TEA, WHT, None, .95))
    for i, (x, y, r) in enumerate(((.62, -1.3, .13), (-.55, -1.35, .09), (1.3, -.2, .1))):
        b = 'bub%d' % i; m.bone(b, (x, y, .03), 'pool'); m.ell((x, y, .05), (r, r, r * .8), BLD if i != 1 else INK2, b, fuse=None, mat=LQ)
    for i in range(2):                                                     # rings of light run out across it
        b = 'rip%d' % i; m.bone(b, (0, .1, .045), 'pool'); m.torus((0, .1, .06), 1.0, .022, HOT, b, n=26, m=3, mat='glow')
    for i, p in enumerate((HA[-1] + V((-.3, .3, -.4)), HA[1] + V((.1, .3, -.35)), V((1.25, -.45, 2.05)))):
        b = 'dr%d' % i; m.bone(b, p, 'pool'); m.lathe([(0, -.07), (.045, -.03), (.05, .0), (.03, .06), (0, .16)], BLD, b, base=p, n=7, mat=LQ, thr=180)

    # ---- the blow: a crown of it where the gavel lands, and a ring that runs out from there
    HIT = V((-.98, -3.0, 0)); m.bone('hitfx', HIT + V((0, 0, .02))); m.bone('shock', HIT + V((0, 0, .03)))
    for k in range(12):
        a = math.tau * k / 12; d = V((math.cos(a), math.sin(a), .9 if k % 2 else .5)).normalized(); o = HIT + V((math.cos(a), math.sin(a), 0)) * .5
        m.lathe([(0, 0), (.09, .2), (.03, .55 + .1 * (k % 3)), (.055, .7 + .1 * (k % 3)), (0, .8 + .1 * (k % 3))], HOT if k % 2 else BLD, 'hitfx', base=o, axis=d, n=5, mat='glow' if k % 2 else LQ, thr=120)
    m.torus(HIT + V((0, 0, .04)), 1.0, .05, HOT, 'shock', n=28, m=4, mat='glow')

    # ---- motion. Both hands are driven to where they have to be; the arms follow
    B0 = tri(D0, S0); C0 = {}
    def grip_(keys, t):
        """Gavel hand: keys (t, hand, haft direction, direction of the striking face), eased between."""
        a = keys[0]; b = keys[-1]
        for k0, k1 in zip(keys, keys[1:]):
            if k0[0] <= t <= k1[0]:
                a, b = k0, k1; break
        else:
            a = b = keys[-1] if t > keys[-1][0] else keys[0]
        u = 0 if a is b else (t - a[0]) / (b[0] - a[0]); u = (u ** 2.2 if len(b) > 4 and b[4] == 'in' else ease(u)); qa = (tri(a[2], a[3]) @ B0.inverted()).to_quaternion(); qb = (tri(b[2], b[3]) @ B0.inverted()).to_quaternion()
        if qa.dot(qb) < 0:
            qb.negate()
        return V(a[1]).lerp(V(b[1]), u) - HA[-1], qa.slerp(qb, u).to_matrix()
    REST = (HA[-1], D0, S0); UP = (V((-1.5, -.15, 3.62)), V((-.3, .72, .62)), V((.1, -.62, .75))); OVER = (V((-1.3, -1.1, 3.2)), V((-.1, -.25, 1)), V((0, -1, -.25))); DOWN = (V((-1.02, -1.05, .782)), V((.02, -1, 0)), V((0, 0, -1)))
    ATK = [(0, *REST), (.25, *UP), (.29, *UP), (.35, *OVER), (.4, *DOWN, 'in'), (.56, *DOWN), (1, *REST)]
    sway = lambda t, k=1.0: V((.03 * k * sn(t), .02 * k * sn(2 * t), .04 * k * sn(2 * t, .12)))

    def right(c, t):
        if c == 'death':
            return None
        if c == 'attack':
            return grip_(ATK, pt_(t))
        if c in ('rage', 'cast'):
            b = sn(2 * t); j = math.sin(math.tau * 10 * t); return grip_([(0, V((-1.85, -.72 if c == 'rage' else -.4, 3.0 + .12 * b)), V((-.34 + .02 * j, .1 - .06 * b, 1)), V((1, -.35, 0)))], 0)
        q = grip_([(0, *REST)], 0); r = q[1]
        if c == 'move':
            return sway(t, 1.8) + V((0, -.2, -.1)), Euler((rad(6 * sn(2 * t, .1) + 5), 0, rad(3 * sn(t)))).to_matrix() @ r
        if c == 'hit':
            k = bump(t, 0, .24, 1); return V((-.12 * k, .12 * k, .08 * k)), Euler((rad(-8 * k), rad(-7 * k), 0)).to_matrix() @ r
        return sway(t), Euler((rad(2.5 * sn(2 * t, .1)), rad(1.5 * sn(t)), 0)).to_matrix() @ r

    def left(c, t):
        if c == 'death':
            return None
        w = seg(t, 0, .27) * (1 - seg(t, .28, .4)); k = seg(t, .28, .4) * (1 - seg(t, .6, 1))
        if c == 'attack':
            t = pt_(t); w = seg(t, 0, .27) * (1 - seg(t, .28, .4)); k = seg(t, .28, .4) * (1 - seg(t, .6, 1)); return V((.2 * w + .25 * k, .3 * w - .15 * k, .15 * w - .25 * k)), (0, 0, 10 * w + 14 * k)
        if c == 'cast':
            b = sn(2 * t); return V((-.12, .1, 1.8 + .08 * b)), (0, 4 * sn(t), 14 * sn(t))
        if c == 'rage':
            b = sn(2 * t); return V((.12, .1, .25 + .1 * b)), (3 * math.sin(math.tau * 10 * t), 5 * b, 0)
        if c == 'move':
            return sway(t, 1.8) + V((0, -.12, -.06)), (4 * sn(2 * t), 4 * sn(t), 0)
        if c == 'hit':
            q = bump(t, 0, .24, 1); return V((.1 * q, .1 * q, .1 * q)), (0, 14 * q, 0)
        lk = bump(t, .3, .42, .68); return sway(t) + V((-.04 * lk, 0, .1 * lk)), (5 * sn(2 * t, .5), 4 * math.sin(t * 60) * lk, 5 * sn(t))
    pt_ = prompt(lambda x: x, .4, .56)
    plant_ik(m, 'armR', 'foreR', 'handR', bend=(-.55, 1, -.75), clips=(), move=right); plant_ik(m, 'armL', 'foreL', 'handL', bend=(1, .5, -.55), clips=(), move=left)

    def wet(t, k=1.0, trail=False):                                        # trail: he is on the move, and it shows on the floor
        out = {'smear': P(loc=(.05 * sn(t, .5), 0, 0), rot=(0, 0, 5 * sn(t, .25)), s=(1 + .04 * sn(2 * t, .3), .98 + .04 * sn(2 * t), 1)) if trail else P(s=(.55, .12, .5))}
        if trail:
            out['smear2'] = P(rot=(0, 0, 13 * sn(t, .0)))
        for i in range(2):
            u = (t + .5 * i) % 1.0; out['rip%d' % i] = P(s=(.25 + 1.35 * u, .25 + 1.2 * u, max(.05, 1 - u)))
        for i in range(3):
            u = (t + .34 * i) % 1.0; out['bub%d' % i] = P(s=max(.02, 1.25 * ease(min(1, u / .8)) * (1 - seg(u, .86, .9))))
            u = (t + .3 * i + .1) % 1.0; z0 = m.bones['dr%d' % i][0].z; f = seg(u, 0, .35); g_ = max(0, (u - .35) / .4); out['dr%d' % i] = P(loc=(0, 0, -min(z0, 9 * g_ * g_ * .8 * z0 / 2)), s=max(.02, f * (1 - seg(u, .68, .76))))
        for i in range(4):
            out['clw%d' % i] = P(loc=(0, 0, .03 * sn(t, .3 * i)), rot=((3 + 2 * k ** .5) * sn(t, .27 * i), (4 + 2 * k ** .5) * sn(t, .31 * i + .2), 6 * sn(t, .2 * i)))
        out['pool'] = P(s=(1 + .02 * k * sn(t), 1 + .02 * k * sn(t, .25), 1)); return out
    nofx = {'hitfx': P(s=.02), 'shock': P(s=.02), 'lids': P(s=.02)}

    def patter(t, n, a=1.0):                                               # going once going twice who will give me five
        return {'jaw': P(rot=(a * (3 + 8 * abs(math.sin(math.pi * n * t)) * (.6 + .4 * math.sin(math.tau * t * 2))), 0, 0))}

    def idle(t):
        lk = bump(t, .3, .42, .68)                                         # looks at the shop, gives it a little shake
        return merge(nofx, wet(t), patter(t, 10, .3 + .8 * bump(t, .62, .7, .98)), {'body': P(rot=(1.0 * sn(t, .1), 1.6 * sn(t), 0), s=(1 - .012 * sn(2 * t), 1 - .012 * sn(2 * t), 1)), 'waist': P(loc=(0, 0, .03 * sn(2 * t)), rot=(1.5 * sn(2 * t, .1), -1.5 * sn(t, .1), 0)), 'chest': P(rot=(1 + 2 * sn(2 * t, .2), 1.5 * sn(t, .4), 3 * sn(t, .05) + 4 * lk)),
                                                                             'head': P(loc=(-.12 * (1 - lk), -.2, 0), rot=(2 * sn(2 * t, .4) + 6 * lk, 3 * sn(t, .2) - 5 * lk, -20 + 5 * sn(t, .3) + 38 * lk)), 'eyes': P(s=(1, 1, 1 - .9 * bump(t, .2, .215, .23)))})
    m.clip('idle', 3.2, idle, True)

    def move(t):                                                           # he does not walk: he is poured
        b = sn(2 * t)
        return merge(nofx, wet(t, 3, True), patter(t, 6, .5), {'pool': P(s=(.94 + .03 * b, 1.08 - .04 * b, 1.1)), 'body': P(loc=(.05 * sn(t), 0, 0), rot=(9 + 2 * b, 3 * sn(t), 0)), 'waist': P(rot=(4 + 3 * sn(2 * t, .2), 4 * sn(t, .2), 5 * sn(t))), 'chest': P(rot=(-3 + 3 * sn(2 * t, .4), -4 * sn(t, .3), -7 * sn(t, .1))), 'head': P(loc=(-.14, -.22, 0), rot=(-9 - 3 * b, 0, -20 + 5 * sn(t, .2)))})
    m.clip('move', 1.1, move, True)

    def attack(t):                                                         # sold. It lands on frame 8 of 20 and stays down for five
        w = seg(t, 0, .25) * (1 - seg(t, .29, .4)); k = seg(t, .29, .4) * (1 - seg(t, .57, 1)); on = 1 if t > .395 else 0;      # (fx: the splash is still nothing on the key where it lands, and out one frame later)
        fx = 1 if t > .41 else 0; im = fx * (1 - seg(t, .5, .72)); sq_ = on * (1 - seg(t, .42, .62)); rp = seg(t, .4, .75); sh = math.sin(t * 95) * im * .6
        return merge(wet(t), {'lids': P(s=.02), 'hitfx': P(s=max(.02, (.75 + .45 * seg(t, .4, .5)) * im)), 'shock': P(s=max(.02, fx * (.45 + 1.1 * rp)) if rp < 1 else .02), 'pool': P(s=(1 + .1 * sq_, 1 + .1 * sq_, 1 + .25 * sq_)), 'rip0': P(s=(1 + .4 * sq_, 1 + .4 * sq_, 1 + sq_)),
                              'body': P(loc=(0, .12 * w - .16 * k, -.06 * k), rot=(-6 * w + 9 * k, 0, 0), s=(1 + .09 * sq_, 1 + .09 * sq_, 1 + .04 * w - .09 * sq_)), 'waist': P(loc=(0, 0, .08 * w - .1 * k), rot=(-7 * w + 14 * k, 0, 10 * w - 8 * k)), 'chest': P(rot=(-9 * w + 15 * k + sh, 6 * w - 8 * k, 14 * w - 12 * k)), 'head': P(loc=(.12 * w + .24 * k, 0, 0), rot=(2 * w - 30 * k, 4 * w + 13 * k, -12 * w + 16 * k)), 'jaw': P(rot=(12 * w + 20 * k, 0, 0)), 'eyes': P(s=1 + .15 * (w + k)),
                              **{'clw%d' % i: P(loc=(0, 0, .12 * sq_), rot=(-10 * w + 12 * k, 0, 0)) for i in range(4)}})
    m.clip('attack', 0.66, prompt(attack, .4, .56), False)

    def hit(t):
        k = bump(t, 0, .24, 1); j = math.sin(t * 44) * (1 - t) * k
        return merge(nofx, wet(t), {'body': P(rot=(-5 * k, 2 * j, 0), s=(1 + .08 * k, 1 + .08 * k, 1 - .05 * k)), 'waist': P(rot=(-6 * k, 4 * j, 5 * k)), 'chest': P(rot=(-6 * k, 3 * j, 5 * k)), 'head': P(rot=(-10 * k, 8 * j, -10 * k)), 'jaw': P(rot=(20 * k, 0, 0)), 'eyes': P(s=(1, 1, 1 - .6 * k))})
    m.clip('hit', 0.36, hit, False)

    def rage(t):
        j = math.sin(math.tau * 10 * t); b = sn(2 * t)
        return merge(nofx, wet(2 * t, 4), patter(t, 12, 1.6), {'body': P(rot=(2 * b, 3 * sn(t), 0), s=(1 + .03 * b, 1 + .03 * b, 1.04)), 'waist': P(loc=(0, 0, .08 + .04 * b), rot=(3 * b, 0, 5 * sn(t))), 'chest': P(rot=(3 + 3 * b, .6 * j, 7 * sn(t))), 'chain': P(loc=(0, -.08, 0)), 'head': P(rot=(4 * b - 3, 1.5 * j, 8 * sn(t, .1))), 'eyes': P(s=1.12 + .05 * j)})
    m.clip('rage', 1.2, rage, True)

    def cast(t):
        """Attention, shoppers: the lot goes up beside his head and the patter starts."""
        b = sn(2 * t); j = math.sin(math.tau * 8 * t)
        return merge(nofx, wet(2 * t, 3), patter(t, 16, 1.8), {'body': P(rot=(-3 + b, 0, 0), s=(1, 1, 1.05)), 'waist': P(loc=(0, 0, .1 + .03 * b), rot=(-3, 0, 0)), 'chest': P(rot=(-4 + 1.5 * b, .4 * j, 4 + 3 * sn(t))), 'chain': P(loc=(0, -.08, 0)), 'head': P(rot=(-2 + 3 * b, j, -5 + 5 * sn(t, .1))), 'eyes': P(s=1.1 + .06 * b)})
    m.clip('cast', 1.6, cast, True)

    # death: liquidated. He goes down into his own pool, hands and all; the wig floats, the gavel falls, and the little
    # shop lands on its feet with the lights on
    gd = tri((.45, -.85, .16), (.3, .1, -1)) @ B0.inverted()                 # flat out, blade in the air, resting on its striking face
    tg = {'shop': ((.75, -1.55, .06), (-8, 6, -20), .34, .58, dict(arc=.5, hop=.12)), 'gavel': ((-2.1, .1, .42), gd, .32, .56, dict(arc=.3, hop=.06, then=(V((-1.75, -.05, .2)), tri((-.5, -.86, .075), (.86, -.5, .2)) @ B0.inverted(), .66, .8))), 'waist': ((0, .12, -3.8), (6, 0, 0), .2, .86, dict(hop=0, )), 'head': ((-.15, .02, .22), (-54, 6, 8), .22, .82, dict(hop=.03))}
    Rh = _rotm((-54, 6, 8)); wl_ = Rh.inverted() @ V((-.02, .6, -.3))     # the head tips back to look up at whoever did it, grinning, and the wig slides off behind

    def last(t):
        r = seg(t, .02, .16); d = seg(t, .25, .85); sh = math.sin(t * 80) * r * (1 - d)
        wo = ease((t - .7) / .22); return merge(nofx, wet(t, 2), {'lids': P(s=max(1, 50 * seg(t, .62, .78))), 'wig': P(loc=tuple(wl_ * wo), rot=(12 * wo, 0, 9 * wo))}, {'dr%d' % i: P(s=.02) for i in range(3)}, {'clw%d' % i: P(loc=(0, 0, -.5 * seg(t, .3 + .07 * i, .75 + .05 * i)), rot=((-1 if i < 2 else 1) * 40 * d, (-25 if i % 2 else 25) * d, 0)) for i in range(4)}, {'pool': P(s=(1 + .35 * d, 1 + .3 * d, 1)), 'body': P(loc=(0, 0, -1.7 * d), rot=(0, 2 * sh, 0)), 'chest': P(rot=(-10 * r, 3 * sh, 0)), 'head': P(rot=(-10 * r, 5 * sh, 0)), 'jaw': P(rot=(28 * r * (1 - .7 * d), 0, 0)), 'eyes': P(s=max(.02, 1 - seg(t, .6, .8))),
                                       'armR': P(rot=(-40 * r, 20 * r, 0)), 'foreR': P(rot=(-20 * r, 0, 0)), 'armL': P(rot=(-60 * r, -20 * r, 0)), 'foreL': P(rot=(-20 * r, 0, 0))})
    scatter2(m, tg, 2.6, last, hop=0.05, g=1.6)
    cull(m)
