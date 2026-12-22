"""The two room bosses of The Fungal Deeps (see monsters.py): Gillmaster Fenn and The Puffball Choir.
Both face -Y and are built a little under their size in the game: js/world.js scales Fenn by 1.15 and the choir by 1.4."""
import math, random
from monlib import *
from monlib import _rotm, _align
from monlib_c import boss, chain, smooth, nz, follow
from mathutils import Vector, Matrix
from mon_folk import basis
from mon_bosses_a import Blob, lift, shroomlet, plus

rad = math.radians
BR = (('F', 0), ('L', 90), ('B', 180), ('R', -90))


def quad(p, names, r0, r1, base, c=(0, 0, 0)):
    """Weights of a brim or a skirt: the middle rides on base, the rim on the four bones names+F/L/B/R."""
    q = V(p) - V(c); k = smooth(r0, r1, math.hypot(q.x, q.y)) * 0.92; a = math.atan2(q.x, -q.y); w = {base: 1 - k}
    for nm, az in BR:
        x = max(0.0, math.cos(a - rad(az))) ** 2
        if x * k > 0.01:
            w[names + nm] = x * k
    return w


def lerps(tab, x):
    """Smooth table lookup: tab = [(x, value), ...], x descending or ascending."""
    t = sorted(tab)
    if x <= t[0][0]:
        return t[0][1]
    for (a, u), (b, v) in zip(t, t[1:]):
        if x <= b:
            k = (x - a) / (b - a)
            return u + (v - u) * (k * k * (3 - 2 * k) * 0.5 + k * 0.5)
    return t[-1][1]


def dirz(az):
    return V((math.sin(rad(az)), -math.cos(rad(az)), 0))


def drops(m, names, col, n, c, r0, r1, z0, z1, s=0.03, seed=1):
    """Rings of drifting lit spores, one bone each."""
    rnd = random.Random(seed)
    for k, nm in enumerate(names):
        for i in range(n):
            a = math.tau * (i + k / len(names)) / n + k; r = rnd.uniform(r0, r1); z = z0 + (z1 - z0) * ((i * 5 + k * 2) % n) / (n - 1)
            m.ball(V(c) + V((r * math.sin(a), -r * math.cos(a), z)), s * rnd.uniform(0.7, 1.35), col, nm, mat='glow', sub=1)


# ------------------------------------------------------------------ boss_gillmaster_fenn
@boss('boss_gillmaster_fenn', tris=26500, size=3.2)
def boss_gillmaster_fenn(m):
    """Returns clerk, grade two, since before the shop closed. Nothing has been handed in for a year, so he has stamped everything else VOID.
    The damp got into him: he has swollen out of his waistcoat (red tape holds it) and his hat was not a hat to begin with."""
    CAP = C('#7a3cc0'); CAPD = C('#3c1a72'); CAPL = C('#b888f0'); RIM = C('#e6d2f4'); WART = C('#f2e4c4'); GILL = C('#d8d098'); GILLD = C('#7c6a58')
    FL = C('#e2d0b4'); FLP = C('#c98a9c'); FLD = C('#6e5068'); DARK = C('#1d0f1c'); TOOTH_ = C('#e8d48e')
    VEST = C('#c08a20'); VESTL = C('#e0b448'); VESTD = C('#6a4410'); SHIRT = C('#ece2c8'); SHIRTD = C('#9a9a70'); TROU = C('#2f4a52'); SHOE = C('#5e3220'); TIE = C('#b81c34')
    TAPE = C('#d8202c'); PAPER = C('#f6eed8'); INK = C('#3a1a5e'); BRASS = C('#e8ac34'); WOOD = C('#8e4a24'); WOODL = C('#d08a4c'); RUB = C('#c4183c'); GLOW = C('#b6ff2e'); MOSS = C('#6d8a3a')
    m.dirt = C('#33402a'); m.dirt_h = 0.4; m.hue = 0.08; m.edge = 0.4; m.ao = 0.46; m.cool = (0.76, 0.74, 0.90)
    HC = V((0, -0.14, 1.80)); H = Blob(HC, (0.36, 0.34, 0.38), (-16, 0, 0))
    CC = V((0, 0.10, 2.04)); CR = _rotm((-20, 0, 0))
    SH = {1: V((0.46, 0.0, 1.40)), -1: V((-0.46, 0.0, 1.40))}; EL = {1: V((0.90, -0.16, 1.24)), -1: V((-0.94, -0.06, 1.10))}; WR = {1: V((0.98, -0.60, 1.50)), -1: V((-1.08, -0.48, 1.22))}
    # ---- skeleton
    m.bone('hips', (0, 0.02, 0.52)); m.bone('body', (0, 0.02, 0.60), 'hips'); m.bone('belly', (0, -0.05, 0.92), 'body'); m.bone('chest', (0, 0.02, 1.18), 'body')
    m.bone('head', (0, 0.0, 1.50), 'chest'); m.bone('jaw', H.at(0, -10, -0.2)[0], 'head'); m.bone('tash', H.at(0, -14, 0.0)[0], 'head')
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('eye' + nm, H.at(sx * 27, 12)[0], 'head'); m.bone('lid' + nm, H.at(sx * 27, 18)[0], 'head')
        m.bone('arm' + nm, SH[sx], 'chest'); m.bone('fore' + nm, EL[sx], 'arm' + nm); m.bone('hand' + nm, WR[sx], 'fore' + nm)
        m.bone('leg' + nm, (sx * 0.24, 0.03, 0.50), 'hips'); m.bone('foot' + nm, (sx * 0.29, 0.03, 0.12), 'leg' + nm)
    m.bone('cap', CC, 'head')
    SPINE = [V((0, 0, 0.0)), V((0, -0.09, 0.36)), V((0.02, -0.13, 0.78)), V((0.08, 0.02, 1.16)), V((0.17, 0.32, 1.30)), V((0.25, 0.58, 1.12))]
    m.bone('tip1', CC + CR @ SPINE[2], 'cap'); m.bone('tip2', CC + CR @ SPINE[4], 'tip1'); m.bone('ptag', CC + CR @ SPINE[5], 'tip2')
    for nm, az in BR:
        m.bone('br' + nm, CC + CR @ (dirz(az) * 0.50), 'cap')
    HL = WR[1] + V((0, -0.09, 0.0)); HRr = WR[-1] + V((0, -0.09, 0.0))
    m.bone('lantern', HL + V((0, 0, -0.04)), 'handL'); m.bone('flame', HL + V((0, 0, -0.60)), 'lantern'); m.bone('stamp', HRr, 'handR')
    for nm in ('spA', 'spB', 'spC'):
        m.bone(nm, (0, 0.05, 1.3))
    DRIP = [(28, 0.30), (-32, 0.22), (74, 0.42), (-84, 0.34), (128, 0.26), (-140, 0.40), (176, 0.30), (52, 0.18), (-60, 0.16)]

    # ---- the hat: a wizard's, grown rather than bought
    def spine(t):
        x = t * (len(SPINE) - 1); i = min(int(x), len(SPINE) - 2); f = x - i
        p0, p1, p2, p3 = SPINE[max(0, i - 1)], SPINE[i], SPINE[i + 1], SPINE[min(len(SPINE) - 1, i + 2)]
        return 0.5 * ((2 * p1) + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3)
    VB = 0.60
    def capl(a, v):
        if v < VB:                                                            # the crown, tip first
            t = 1 - v / VB; c = spine(t); tan = (spine(min(1, t + 0.02)) - spine(max(0, t - 0.02))).normalized(); y = tan.cross(V((1, 0, 0))).normalized(); x = y.cross(tan)
            r = lerps([(0, 0.50), (0.12, 0.43), (0.3, 0.335), (0.5, 0.25), (0.72, 0.15), (0.9, 0.095), (0.97, 0.075), (1.0, 0.012)], t)
            r *= 1 + 0.07 * math.sin(t * 34 + 1.4 * math.sin(a)) * smooth(0.05, 0.25, t) * (1 - t * 0.6)                       # it has been sat on: creases
            r *= 1 + 0.05 * math.sin(3 * a + 5 * t)
            return c + x * math.sin(a) * r - y * math.cos(a) * r
        k = (v - VB) / (1 - VB); f = smooth(-0.1, 0.85, math.cos(a)); r = 0.50 + 0.62 * k ** 0.92 - 0.33 * f * k * k
        r *= 1 + 0.045 * math.sin(5 * a + 0.8) * k + 0.03 * math.sin(11 * a) * k
        z = -0.02 * k + 0.10 * math.sin(k * math.pi) * 0.5 - 0.26 * k * k * (1 - f) + 0.20 * k ** 1.8 * f + 0.075 * math.sin(4 * a + 1.1) * k * k + 0.03 * math.sin(9 * a) * k * k
        return V((r * math.sin(a), -r * math.cos(a), z))
    cp = lambda a, v: CC + CR @ capl(a, v)
    def capw(p):
        q = CR.inverted() @ (V(p) - CC)
        if q.z > 0.40:
            return chain([(SPINE[1], 'cap'), (SPINE[2], 'tip1'), (SPINE[3], 'tip1'), (SPINE[4], 'tip2'), (SPINE[5], 'tip2')])(q)
        return quad(q, 'br', 0.50, 0.98, 'cap')
    def capcol(u, v):
        if v < VB:
            c = mix(CAPL, CAP, smooth(0.0, 0.32, v)); return mix(c, CAPD, 0.55 * smooth(0.42, 0.60, v) + 0.16 * math.sin(v * 58 + 1.4 * math.sin(u * math.tau)))
        k = (v - VB) / (1 - VB); s = math.sin(u * math.tau * 26 + 2 * math.sin(k * 5))
        c = mix(CAPD, CAP, smooth(0.0, 0.35, k)); c = mix(c, CAPL, 0.55 * smooth(0.45, 0.95, k) * (0.6 + 0.4 * s)); return mix(c, RIM, 0.9) if v > 0.975 else c
    m.skin(m.sheet(lambda u, v: cp(u * math.tau, 0.004 + 0.996 * v), 44, 20, 0.045, capcol, mat='mushroom_cap', bone='cap', closed=True), capw)
    def unn(a, v):                                                           # straight out of the underside
        e = 0.012; n = (capl(a + 0.03, v) - capl(a - 0.03, v)).cross(capl(a, min(1, v + e)) - capl(a, max(VB, v - e))).normalized(); return n if n.z < 0 else -n
    def under(a, w):                                                         # w 0 at the head, 1 at the rim
        v = VB + 0.02 + (0.968 - VB) * w; q = capl(a, v) + unn(a, v) * 0.04; q.z -= 0.07 * (1 - w); s = 1 - 0.42 * (1 - w) ** 2; return CC + CR @ V((q.x * s, q.y * s, q.z))
    m.skin(m.sheet(lambda u, v: under(-u * math.tau, v), 44, 5, 0.02, lambda u, v: mix(GILLD, GILL, 0.15 + 0.5 * v), mat='mushroom_cap', bone='cap', closed=True), capw)
    for i in range(40):                                                       # gills, every other one lit
        a = math.tau * (i + 0.5) / 40; lit = i % 2 == 0; w0 = 0.02 if i % 2 else 0.12; vs, fs = [], []; sd = CR @ V((math.cos(a), math.sin(a), 0)) * (0.017 if lit else 0.02)
        for j, h in enumerate((0.0, 0.10, 0.12, 0.09, 0.0)):
            w = w0 + (0.97 - w0) * j / 4; q = under(a, w); dn = CR @ unn(a, VB + 0.02 + (0.968 - VB) * w); vs += [q + sd, q + dn * h, q - sd]
        for j in range(4):
            b = j * 3; fs += [[b, b + 3, b + 4, b + 1], [b + 1, b + 4, b + 5, b + 2]]
        m.pieces.append(dict(v=vs, f=fs, col=GLOW if lit else GILL, bone='cap', mat='glow' if lit else 'mushroom_cap', fuse=None, thr=180, tint=0.0, wf=capw))
    def onc(az, v):
        a = rad(az); p = cp(a, v); e = 0.02; n = (cp(a, min(1, v + e)) - cp(a, max(0, v - e))).cross(cp(a + e, v) - cp(a - e, v)).normalized(); return p, (n if n.dot(CR @ V((math.sin(a) * 0.5, -math.cos(a) * 0.5, 1))) > 0 else -n)
    rnd = random.Random(5)
    for az, v, r in ((18, .80, .13), (-28, .88, .10), (52, .70, .08), (70, .86, .15), (112, .78, .10), (150, .88, .13), (-170, .76, .12), (-128, .87, .15), (-92, .74, .09), (-66, .85, .12), (-8, .70, .07), (200, .92, .07), (96, .94, .07), (-44, .94, .06),
                     (24, .40, .10), (-46, .33, .085), (80, .30, .09), (-104, .42, .10), (140, .36, .09), (-10, .24, .065), (46, .19, .05), (180, .26, .07), (-80, .16, .045)):
        p, n = onc(az, v); M = basis(n, V((1, 0.2, 0))); k = rnd.randint(5, 7); ph = rnd.random() * 6; rr = [r * rnd.uniform(0.8, 1.2) for _ in range(k)]; vs = [p + n * (0.03 + 0.38 * r)]; fs = []
        for hg, sc in ((0.025 + 0.2 * r, 0.62), (-0.03, 1.0)):
            for q in range(k):
                t = ph + math.tau * q / k; vs.append(p + M @ V((math.cos(t) * rr[q] * sc, math.sin(t) * rr[q] * sc, hg)))
        for q in range(k):
            q2 = (q + 1) % k; fs += [[0, 1 + q, 1 + q2], [1 + q, 1 + k + q, 1 + k + q2, 1 + q2]]
        m.pieces.append(dict(v=vs, f=fs, col=WART, bone='cap', mat='mushroom_cap', fuse=None, thr=50, tint=0.0, wf=capw))
    # the hat band is till roll and still says what the desk was for
    def bandp(u, v, o=0.0):
        a = u * math.tau; t = 0.055 + 0.115 * v; c = spine(t); r = lerps([(0, 0.50), (0.12, 0.43), (0.3, 0.335)], t) * (1 + 0.05 * math.sin(3 * a + 5 * t)) + 0.035 + o; return CC + CR @ (c + V((r * math.sin(a), -r * math.cos(a), 0)))
    m.sheet(bandp, 36, 1, 0.022, PAPER, mat='paper', bone='cap', closed=True)
    for ln in (0.0, 1.0):
        m.rope([bandp(i / 24, ln, 0.012) for i in range(25)], 0.014, TAPE, w='cap', mat='paper', n=4, sub=1)
    for g in (0, 1, 2):
        for i, ch in enumerate('RETURNS'):
            u = g / 3 + (i - 3) * 0.040; p = bandp(u, 0.5, 0.032); dx = (bandp(u + 0.01, 0.5) - bandp(u - 0.01, 0.5)).normalized(); up = (bandp(u, 1) - bandp(u, 0)).normalized()
            m.text(ch, p, Matrix((dx, up, dx.cross(up))).transposed(), 0.125, INK, 'cap', mat='paper', font_w=2.6)
    p, n = onc(-58, 0.52); M = basis(n, CR @ V((0, 0, 1)))                    # a pencil through the band
    m.cyl(p + n * 0.05 - M @ V((0.10, 0, 0)), p + n * 0.09 + M @ V((0.42, 0, 0)), 0.028, VESTL, 'cap', n=6, mat='paper'); m.cone(p + n * 0.05 - M @ V((0.10, 0, 0)), p + n * 0.043 - M @ V((0.19, 0, 0)), 0.028, 0.0, WOODL, 'cap', n=6, mat='paper'); m.ball(p + n * 0.09 + M @ V((0.43, 0, 0)), 0.036, FLP, 'cap', mat='paper', sub=1)
    TP = m.bones['ptag'][0]                                                   # what is left of a price tag swings from the point
    m.rope([TP + V((0, 0, 0.02)), TP + V((0.0, 0.02, -0.15))], 0.012, TIE, w='ptag', mat='paper', n=4, sub=1)
    TM = basis(V((0.62, 0.45, 0.25)), V((-0.6, 0.8, 0))); tc = TP + V((0.0, 0.02, -0.29)); m.slab(tc, (0.32, 0.26, 0.02), PAPER, 'ptag', rot=TM, bevel=0.01, sub=0.12, wear=VESTL, mat='paper')
    m.text('0.00', tc + TM @ V((0, 0, 0.014)), TM, 0.12, TAPE, 'ptag', mat='paper', font_w=2.4); m.text('0.00', tc - TM @ V((0, 0, 0.014)), TM @ _rotm((0, 180, 0)), 0.12, TAPE, 'ptag', mat='paper', font_w=2.4)
    for i, (az, L) in enumerate(DRIP):                                        # what drips from the rim is alive
        a = rad(az); p = cp(a, 0.985); q = p + V((0, 0, -L)); m.skin(m.rope([p + V((0, 0, 0.015)), p.lerp(q, 0.45) + V((0.01, 0, 0)), q], [0.032, 0.013, 0.017], GLOW, bone='cap', mat='glow', n=5, sub=1), lambda x, p=p: capw(p))
        for pc in (m.lathe([(0, -0.052), (0.036, -0.030), (0.042, -0.002), (0.022, 0.045), (0, 0.075)], GLOW, 'cap', base=q, n=7, thr=180, mat='glow'),):
            m.skin(pc, lambda x, p=p: capw(p))
    for az, v, r in ((36, .47, .030), (4, .39, .024), (60, .35, .028), (-20, .16, .02), (100, .48, .03), (-62, .44, .026), (150, .46, .03), (30, .27, .022), (44, .90, .026), (92, .83, .034), (132, .92, .028), (172, .84, .03), (-108, .82, .03), (-148, .93, .026), (-50, .78, .024), (118, .68, .026), (10, .92, .02), (62, .76, .022)):
        p, n = onc(az, v); m.skin(m.lathe([(r * 1.25, -0.012), (r, 0.014), (0, 0.026)], GLOW, 'cap', base=p + n * 0.022, axis=n, n=7, thr=180, mat='glow'), lambda x, p=p: capw(p))      # lit freckles
    for az, v, h, s in ((158, 0.80, 0.24, 0.085), (166, 0.90, 0.16, 0.06), (118, 0.92, 0.15, 0.055), (-150, 0.70, 0.2, 0.07)):
        p, n = onc(az, v); shroomlet(m, p, (n + V((0, 0, 1))).normalized(), h, s, GILL, WART, 'cap')

    # ---- the clerk: head
    def flesh(p):
        c = mix(FLD, FL, smooth(1.35, 1.75, p.z)); c = mix(c, FLP, 0.35 * smooth(0.0, 0.6, nz(p, 2.6, 4))); return mix(c, FLD, 0.6 * smooth(1.98, 2.10, p.z))
    hd = [m.ell(HC, H.r, FL, 'head', mat='skin', rot=H.rot, sub=3), m.cap((0, 0.02, 1.36), (0, -0.04, 1.62), 0.25, 0.27, FL, 'head', mat='skin'), m.ell(H.at(0, -46, -0.02)[0], (0.24, 0.17, 0.15), FL, 'jaw', mat='skin')]
    for sx in (1, -1):
        hd += [m.ell(H.at(sx * 50, -22, -0.03)[0], (0.16, 0.15, 0.17), FL, 'head', mat='skin'), m.ell(H.at(sx * 66, -44, 0.0)[0], (0.13, 0.13, 0.15), FL, 'jaw', mat='skin'), m.ell(H.at(sx * 27, -1, 0.0)[0], (0.11, 0.07, 0.06), FL, 'head', mat='skin')]     # cheeks, jowls, bags
        hd.append(m.ell(H.at(sx * 92, 4, 0.04)[0], (0.05, 0.09, 0.12), FLP, 'head', mat='skin'))
    m.shade(hd, flesh)
    nose = [m.cap(H.at(0, 22, 0.0)[0], H.at(0, 2, 0.13)[0], 0.055, 0.105, FLP, 'head', mat='skin'), m.ell(H.at(0, -4, 0.17)[0], (0.135, 0.12, 0.115), FLP, 'head', mat='skin')]
    for sx in (1, -1):
        nose.append(m.ell(H.at(sx * 15, -7, 0.08)[0], (0.07, 0.07, 0.06), FLP, 'head', mat='skin'))
    m.shade(nose, lambda p: mix(FLP, C('#b84a68'), 0.75 * smooth(0.30, 0.02, (p - H.at(0, -4, 0.24)[0]).length)))
    MC = [(H.at(40 * s, -30 + 7 * s * s)[0], 0.10 * (1 - 0.5 * abs(s))) for s in (-0.9, -0.55, -0.2, 0.2, 0.55, 0.9)]
    def carve(p, n):
        d = 0.006 * nz(p, 9, 3)
        for sx in (1, -1):
            d -= 0.045 * (1 - smooth(0.05, 0.15, (p - H.at(sx * 27, 12)[0]).length))
        for c, r in MC:
            d -= 0.075 * (1 - smooth(r * 0.5, r * 1.1, (p - c).length))
        for sx in (1, -1):                                                    # forehead and eye wrinkles
            q = p - H.at(sx * 27, -7)[0]; d -= 0.014 * (1 - smooth(0.004, 0.02, abs(q.z + 0.25 * q.x * sx))) * (1 - smooth(0.08, 0.13, q.length))
        return d
    m.disp('a', carve); m.voxel = {'a': 0.018}; m.share['a'] = 2750
    for c, r in MC:
        m.paint(c, r * 1.15, (DARK, 'a'), 1.0, hard=0.7)
    for sx in (1, -1):
        m.paint(H.at(sx * 27, 8)[0], (0.15, 0.15, 0.14), (FLD, 'a'), 0.9, hard=0.45); m.paint(H.at(sx * 52, -16, 0.05)[0], 0.13, (C('#d8607c'), 'a'), 0.55, hard=0.1)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        big = 1.22 if sx < 0 else 1.0; p, n = H.at(sx * 27, 13, -0.018); look = (n + V((0, -0.4, 0.18))).normalized()
        m.ball(p, 0.092 * big, GLOW, 'eye' + nm, mat='glow', sub=2); m.ball(p + look * 0.078 * big, 0.032, DARK, 'eye' + nm, mat='skin', sub=1)
        m.lathe([(0.112 * big, -0.012), (0.11 * big, 0.03), (0.082 * big, 0.075), (0.045 * big, 0.10), (0, 0.108)], FLP, 'lid' + nm, base=p + n * 0.006 + V((0, 0, 0.005 if sx < 0 else -0.012)), axis=(n * (-0.22 if sx > 0 else -0.45) + V((sx * 0.30, 0, 1))), n=12, thr=180, mat='skin')
        m.rope([H.at(sx * 7, 35 if sx < 0 else 28, 0.03)[0], H.at(sx * 24, 40 if sx < 0 else 30, 0.05)[0], H.at(sx * 46, 27 if sx < 0 else 15, 0.05)[0], H.at(sx * 58, 6, 0.09)[0]], [0.022, 0.042, 0.034, 0.006], GILL, w='head', mat='mushroom_cap', n=5, sub=2)
    q, nn = H.at(-27, 12, 0.085); GM = basis((nn + V((0, 0, 0.12))).normalized(), V((1, 0, 0)))      # a jeweller's glass, for finding fault
    m.torus(q, 0.135, 0.018, BRASS, 'head', rot=GM, mat='gold', n=16, m=5)
    m.rope([q + GM @ V((-0.135, 0, 0)), H.at(-62, 0, 0.13)[0], H.at(-70, -46, 0.17)[0], V((-0.24, -0.33, 1.32))], 0.010, BRASS, w=chain([(H.at(-62, 0)[0], 'head'), (V((-0.24, -0.33, 1.32)), 'chest')]), mat='gold', n=4, sub=3)
    m.rope([H.at(43 * s, -36 + 12 * s * s, 0.03)[0] for s in (-1, -0.5, 0, 0.5, 1)], [0.012, 0.04, 0.05, 0.04, 0.012], FLP, w='jaw', mat='skin', n=6, sub=1)
    for i, (s, h) in enumerate(((-0.62, 0.085), (-0.30, 0.06), (0.06, 0.075), (0.42, 0.10), (0.70, 0.05))):
        b = H.at(43 * s, -34 + 12 * s * s, 0.0)[0]; m.box(b + V((0, -0.01, h * 0.4)), (0.062, 0.04, h), TOOTH_, 'jaw', rot=(10, (-8, 6, -4, 10, 0)[i], 43 * s), bevel=0.012, mat='skin')
    for sx in (1, -1):                                                        # a moustache of gill threads
        for k in range(7):
            f = k / 6; b = H.at(sx * (4 + 20 * f), -17 + 2 * f, 0.10 - 0.03 * f)[0]; e = b + V((sx * (0.05 + 0.26 * f), -0.05 + 0.05 * f, -0.25 + 0.03 * f + 0.02 * (k % 2)))
            m.rope([b, b.lerp(e, 0.45) + V((sx * 0.035, -0.055, 0.05)), e], [0.036, 0.042, 0.007], mix(GILL, WART, 0.35 + 0.35 * (k % 2)), w='tash', mat='mushroom_cap', n=5, sub=2)

    # ---- the uniform and what has come out of it
    PX = [(1.56, .24), (1.46, .40), (1.32, .46), (1.15, .53), (.95, .62), (.78, .61), (.62, .52), (.50, .40)]; PY = [(1.56, .22), (1.46, .31), (1.32, .37), (1.15, .46), (.95, .59), (.78, .57), (.62, .46), (.50, .34)]
    bc = lambda z: V((0, 0.02 - 0.07 * smooth(1.35, 0.9, z), z))
    wbody = lambda p: ({'chest': smooth(1.05, 1.28, p.z), 'body': 1 - smooth(1.05, 1.28, p.z)} if p.z > 1.28 or p.y > -0.1 else (lambda k, c: {'belly': k * (1 - c), 'chest': c, 'body': (1 - k) * (1 - c)})(smooth(-0.1, -0.4, p.y) * 0.9, smooth(1.05, 1.28, p.z)))
    body = [m.ell(bc(0.86) + V((0, -0.02, 0)), (0.60, 0.575, 0.42), FL, 'body', fuse='b', mat='skin', sub=3), m.cap((0, 0.0, 1.0), (0, 0.02, 1.36), 0.44, 0.30, FL, 'chest', fuse='b', mat='skin'), m.ell(bc(1.36), (0.44, 0.32, 0.20), FL, 'chest', fuse='b', mat='skin')]
    m.shade(body, lambda p: mix(mix(FLP, FL, smooth(0.45, 0.95, p.z)), FLD, 0.5 * smooth(0.02, 0.0, abs(math.sin(p.z * 26)) * 0.05) + 0.25 * smooth(0.1, 0.6, nz(p, 5, 9)))); m.skin(body, wbody)
    m.disp('b', lambda p, n: 0.012 * math.sin(p.z * 52 + 2 * nz(p, 3)) * smooth(0.6, 0.8, p.z) * smooth(1.2, 1.05, p.z)); m.share['b'] = 1150; m.voxel['b'] = 0.03
    GAP = [(1.50, 44), (1.34, 25), (1.20, 4.5), (1.05, 15), (.90, 21), (.76, 14), (.665, 4.5), (.58, 17), (.50, 30)]
    def cloth(z0, z1, off, gap, frill=0.0):
        def fn(u, v):
            z = z0 + (z1 - z0) * v; g = gap(z) if gap else 0; a = rad(g + (360 - 2 * g) * u); d = min(u, 1 - u)
            zz = z - frill * (0.09 * smooth(0.10, 0.0, d) * smooth(0.7, 1, v) + 0.03 * abs(math.sin(u * 43)) * smooth(0.8, 1, v)); f = 0.010 * math.sin(a * 17 + 3 * z) * smooth(0.75, 0.55, z)
            return bc(z) + V(((lerps(PX, z) + off + f) * math.sin(a), -(lerps(PY, z) + off + f) * math.cos(a), zz - z))
        return fn
    def vestc(u, v):
        z = 1.47 - 0.93 * v; d = min(u, 1 - u); s = 0.5 + 0.5 * math.sin(u * math.tau * 21); c = mix(VEST, VESTD, 0.55 * smooth(0.75, 1.0, s) + 0.22 * smooth(0.0, 0.5, nz((u * 9, z * 3, 2), 1.0)))
        c = mix(c, MOSS, 0.95 * smooth(-0.05, 0.30, nz((math.sin(u * 6.3) * 2, math.cos(u * 6.3) * 2, z * 3), 1.0, 7))); return VESTL if d < 0.012 or v > 0.95 else c
    hol = {(8, 9), (8, 10), (9, 10), (33, 7), (30, 3), (5, 11), (6, 11), (36, 10), (37, 10), (36, 11), (20, 10), (25, 6)}
    m.skin(m.sheet(cloth(1.47, 0.54, 0.045, lambda z: lerps(GAP, z), 1.0), 42, 13, 0.03, vestc, mat='cloth', bone='body', hole=lambda i, j: (i, j) in hol), wbody)
    m.skin(m.sheet(cloth(1.56, 1.16, 0.022, lambda z: lerps([(1.56, 16), (1.40, 10), (1.28, 5), (1.16, 12)], z)), 30, 6, 0.02, lambda u, v: mix(SHIRT, SHIRTD, 0.5 * v), mat='cloth', bone='chest'), wbody)
    m.skin(m.sheet(cloth(0.66, 0.46, 0.02, None), 28, 2, 0.03, lambda u, v: TROU, mat='cloth', bone='body', closed=True), wbody)
    vp = lambda a, z, o: bc(z) + V(((lerps(PX, z) + 0.045 + o) * math.sin(rad(a)), -(lerps(PY, z) + 0.045 + o) * math.cos(rad(a)), 0))
    for z in (1.20, 0.665):                                                    # two buttons doing the work of six
        m.lathe([(0, 0.03), (0.035, 0.03), (0.05, 0.012), (0.05, -0.01), (0, -0.01)], BRASS, 'belly' if z < 1 else 'chest', base=vp(0, z, 0.02), axis=(0, -1, 0.1), n=10, thr=50, mat='gold')
    for (a0, z0), (a1, z1) in (((-34, 1.05), (33, 0.80)), ((-33, 0.82), (34, 1.03))):            # red tape
        P1 = [vp(a0 + (a1 - a0) * i / 6, z0 + (z1 - z0) * i / 6, 0.022 + 0.018 * math.sin(math.pi * i / 6)) for i in range(7)]
        up = V((0, 0, 1)); m.skin(m.sheet(lambda u, v, P1=P1: P1[round(u * 6)] + up * (0.075 * (v - 0.5)), 6, 1, 0.012, lambda u, v: TAPE, mat='paper', bone='belly'), wbody)
        for e in (P1[0], P1[-1]):
            m.skin(m.box(e, (0.10, 0.02, 0.09), dark(TAPE, 0.8), 'belly', rot=(0, 0, math.degrees(math.atan2(e.x, -e.y))), mat='paper'), wbody)
    for i, (x, z) in enumerate(((0.0, 1.47), )):                               # collar and bow tie
        for sx in (1, -1):
            m.fin([(0.03 * sx, -0.31, 1.47), (0.24 * sx, -0.23, 1.55), (0.27 * sx, -0.25, 1.42), (0.13 * sx, -0.37, 1.36)], 0.022, SHIRT, 'chest', mat='cloth')
            m.skin(m.sheet(lambda u, v, sx=sx: V((sx * (0.02 + 0.19 * u), -0.385 + 0.05 * u - 0.025 * math.sin(v * math.pi), 1.43 + (v - 0.5) * (0.05 + 0.17 * u) + 0.012 * math.sin(u * 9))), 3, 4, 0.03, lambda u, v: mix(TIE, dark(TIE, 0.5), 0.6 * (1 - u)), mat='cloth', bone='chest'), lambda p: {'chest': 1.0})
        m.ball((0, -0.40, 1.43), (0.04, 0.035, 0.045), TIE, 'chest', mat='cloth', sub=1)
    p = vp(39, 1.24, 0.035); n = V((math.sin(rad(36)), -math.cos(rad(36)), 0.28)).normalized(); M = basis(n, V((1, 0.7, -0.10)))      # the badge
    m.slab(p, (0.30, 0.18, 0.02), PAPER, 'chest', rot=M, bevel=0.01, sub=0, mat='paper'); m.slab(p + M @ V((0, 0.055, 0.008)), (0.302, 0.07, 0.02), TAPE, 'chest', rot=M, bevel=0, sub=0, mat='paper')
    m.text('HAPPY TO HELP', p + M @ V((0, 0.055, 0.021)), M, 0.026, PAPER, 'chest', mat='paper', font_w=2); m.text('FENN', p + M @ V((0, -0.028, 0.014)), M, 0.088, INK, 'chest', mat='paper', font_w=2.6)
    p = vp(-41, 1.26, 0.02)                                                    # a pocket of unread slips
    M = basis(V((-0.6, -0.75, 0.25)), V((0.75, -0.6, 0.05)))
    for k, (x, r, c) in enumerate(((-0.05, 8, PAPER), (0.02, -6, C('#f2c8d0')), (0.06, 14, PAPER))):
        m.slab(p + M @ V((x, 0.06, 0.012 * k)), (0.10, 0.20, 0.010), c, 'chest', rot=M @ _rotm((0, 0, r)), bevel=0, sub=0, mat='paper')
    m.slab(p + M @ V((0, -0.05, 0.03)), (0.21, 0.13, 0.03), VESTD, 'chest', rot=M, bevel=0.012, sub=0, mat='cloth')
    for az, z, h, s in ((-150, 1.44, 0.16, 0.075), (-128, 1.45, 0.11, 0.055), (140, 1.36, 0.14, 0.065), (158, 0.95, 0.12, 0.08), (122, 0.86, 0.10, 0.06), (-140, 0.80, 0.11, 0.07), (82, 1.47, 0.10, 0.05)):
        q = vp(az, z, -0.02); d = dirz(az); shroomlet(m, q, (d + V((0, 0, 0.9 if z > 1.3 else 0.35))).normalized(), h, s, CAPL, WART, 'chest' if z > 1.15 else 'body')
    # arms
    for sx, nm in ((1, 'L'), (-1, 'R')):
        W = chain([(SH[sx], 'arm' + nm), (EL[sx], 'fore' + nm), (WR[sx], 'hand' + nm), (WR[sx] + V((0, -0.4, 0)), 'hand' + nm)]); cut = EL[sx].lerp(WR[sx], 0.42)
        sl = [m.tube([SH[sx] + V((-sx * 0.14, 0.0, 0.0)), SH[sx] + V((sx * 0.10, 0, 0.02)), SH[sx].lerp(EL[sx], 0.6) + V((0, 0, -0.02)), EL[sx] + V((0, 0.02, -0.03)), cut], [0.16, 0.20, 0.165, 0.19, 0.125], SHIRT, bones=['arm' + nm] * 2 + ['fore' + nm] * 2, fuse='s' + nm, mat='cloth', n=10)]
        m.shade(sl, lambda p, c=EL[sx]: mix(SHIRT, SHIRTD, 0.75 * smooth(0.05, 0.5, nz(p, 4, 3)) + 0.4 * smooth(0.18, 0.0, (p - c).length))); m.skin(sl, W)
        m.disp('s' + nm, lambda p, n, W=W: 0.016 * math.sin((p.x * 1.0 + p.y * 1.3) * 44 + 2 * nz(p, 5)) + 0.01 * nz(p, 11)); m.share['s' + nm] = 620; m.voxel['s' + nm] = 0.022
        ax = (WR[sx] - EL[sx]).normalized()
        m.skin(m.torus(cut, 0.125, 0.036, SHIRTD, 'fore' + nm, rot=_align(ax), mat='cloth', n=12, m=6), W)
        g = SH[sx].lerp(EL[sx], 0.52); m.torus(g, 0.178, 0.024, TIE, 'arm' + nm, rot=_align(EL[sx] - SH[sx]), mat='cloth', n=12, m=5)          # sleeve garters
        f = [m.tube([cut - ax * 0.05, cut.lerp(WR[sx], 0.5) + V((0, 0, -0.015)), WR[sx]], [0.098, 0.095, 0.068], FL, 'fore' + nm, fuse='h' + nm, mat='skin'), m.ell(WR[sx] + V((0, -0.075, 0.0)), (0.105, 0.115, 0.095), FL, 'hand' + nm, fuse='h' + nm, mat='skin')]
        gx = V((-0.24, -0.26, 0.93)).normalized() if sx < 0 else V((1, 0, 0)); side = basis(gx, V((0, -1, 0)))                       # fingers wrapped round what they hold
        hc = HRr if sx < 0 else HL
        for j in range(4):
            c = hc + gx * (-0.105 + 0.07 * j); r = 0.082 if sx < 0 else 0.062
            f.append(m.tube([c + side @ V((r * math.cos(rad(t)), r * math.sin(rad(t)), 0)) for t in (150, 80, 5, -70)] if sx < 0 else [c + side @ V((r * math.cos(rad(t)), r * math.sin(rad(t)), 0)) for t in (-150, -80, -5, 70)], [0.044, 0.044, 0.042, 0.03], FL, 'hand' + nm, fuse='h' + nm, mat='skin', n=6, sub=2))
        m.skin(f, W); m.shade(f, lambda p, w=WR[sx]: mix(mix(FL, FLP, 0.35 + 0.4 * smooth(0.0, 0.5, nz(p, 6))), INK, 0.65 * smooth(0.11, 0.24, (p - w).length))); m.share['h' + nm] = 720; m.voxel['h' + nm] = 0.0135      # ink to the knuckles
    # legs and good brown shoes
    for sx, nm in ((1, 'L'), (-1, 'R')):
        L = [m.cap((sx * 0.23, 0.03, 0.50), (sx * 0.28, 0.03, 0.15), 0.245, 0.165, TROU, 'leg' + nm, fuse='l' + nm, mat='cloth')]; m.shade(L, lambda p: mix(TROU, dark(TROU, 0.55), smooth(0.3, 0.12, p.z))); m.disp('l' + nm, lambda p, n: 0.014 * math.sin(p.z * 60 + 3 * p.x * 5)); m.share['l' + nm] = 330; m.voxel['l' + nm] = 0.03
        o = V((sx * 0.30, 0, 0)); sh = [m.ell(o + V((0, 0.03, 0.09)), (0.125, 0.15, 0.095), SHOE, 'foot' + nm, fuse='o' + nm, mat='cloth'), m.ell(o + V((sx * 0.03, -0.19, 0.085)), (0.135, 0.17, 0.08), SHOE, 'foot' + nm, fuse='o' + nm, mat='cloth')]
        m.shade(sh, lambda p: mix(dark(SHOE, 0.5), light(SHOE, 0.16), smooth(0.02, 0.16, p.z))); m.share['o' + nm] = 260; m.voxel['o' + nm] = 0.022
        m.slab(o + V((sx * 0.015, -0.085, 0.020)), (0.225, 0.42, 0.040), dark(SHOE, 0.45), 'foot' + nm, bevel=0.02, sub=0, mat='cloth')
        for k in range(2):
            m.rope([o + V((-0.07, -0.13 - 0.07 * k, 0.155 - 0.012 * k)), o + V((0.0, -0.14 - 0.07 * k, 0.172 - 0.012 * k)), o + V((0.08, -0.12 - 0.07 * k, 0.155 - 0.012 * k))], 0.012, SHIRT, w='foot' + nm, mat='cloth', n=4, sub=1)
    shroomlet(m, (0.36, -0.30, 0.13), (0.3, -0.2, 1), 0.10, 0.05, CAPL, WART, 'footL')

    # ---- the gill lantern
    LP = HL + V((0, 0, -0.0)); m.torus(LP + V((0, 0, -0.07)), 0.088, 0.016, BRASS, 'lantern', rot=(90, 0, 0), mat='gold', n=14, m=5)
    m.part('fenn_lantern', {'brass': (BRASS, 'gold'), 'cap': (CAP, 'mushroom_cap')}, 'lantern', at=LP, s=1.12, sub=0.09)
    for i in range(12):
        a = math.tau * i / 12; d = V((math.sin(a), -math.cos(a), 0)); s = V((d.y, -d.x, 0)) * 0.012; vs, fs = [], []
        lit = i % 2 == 0; q = 0.80 if lit else 1.0
        for z, r in ((-0.40, 0.05), (-0.45, 0.185 * q), (-0.60, 0.225 * q), (-0.74, 0.19 * q), (-0.825, 0.05)):
            vs += [LP + V((0, 0, z)) + s * 2.4, LP + V((0, 0, z)) + d * r, LP + V((0, 0, z)) - s * 2.4]
        for j in range(4):
            b = j * 3; fs += [[b, b + 1, b + 4, b + 3], [b + 1, b + 2, b + 5, b + 4]]
        m.pieces.append(dict(v=vs, f=fs, col=GLOW if lit else GILL, bone='flame' if lit else 'lantern', mat='glow' if lit else 'mushroom_cap', fuse=None, thr=40, tint=0.0))
    m.ball(LP + V((0, 0, -0.61)), (0.085, 0.085, 0.19), GLOW, 'flame', mat='glow', sub=2)
    # ---- VOID
    gx = V((-0.24, -0.26, 0.93)).normalized(); SM = basis(gx, V((1, 0, 0)))
    m.part('fenn_stamp', {'wood': (WOOD, 'paper'), 'brass': (BRASS, 'gold'), 'rubber': (RUB, 'paper')}, 'stamp', at=HRr, rot=SM, s=1.0, sub=0.12)
    m.text('VOID', HRr + SM @ V((0, 0, 0.888)), SM, 0.20, PAPER, 'stamp', mat='paper', font_w=3)
    for a, w in ((0, 0.252), (180, 0.252)):
        FM = SM @ _rotm((0, 0, a)) @ _rotm((90, 0, 0)); m.slab(HRr + SM @ _rotm((0, 0, a)) @ V((0, -0.268, 0.68)), (0.40, 0.13, 0.02), PAPER, 'stamp', rot=FM, bevel=0.01, sub=0, mat='paper'); m.text('NO RECEIPT', HRr + SM @ _rotm((0, 0, a)) @ V((0, -0.281, 0.68)), FM, 0.052, TAPE, 'stamp', mat='paper', font_w=2.2)
    drops(m, ('spA', 'spB', 'spC'), GLOW, 9, (0, 0.05, -1.1 + 1.3), 0.85, 1.35, 0.0, 1.9, 0.026, 4)

    # ---- animation
    def brim(amp, f=1, up=0.0, ph=0.0):
        return lambda t: {'br' + nm: P(rot=lift(az, up + amp * sn(t * f, ph + 0.15 * i))) for i, (nm, az) in enumerate(BR)}
    def spores(t, s=1.0, rise=0.0, spin=1.0):
        return {nm: P(loc=(0, 0, 0.14 * sn(t, k / 3) + rise * (1, 0.7, 1.3)[k]), rot=(0, 0, (40, -40, 40)[k] * spin * t), s=s) for k, nm in enumerate(('spA', 'spB', 'spC'))}
    def hat(a, b, c=0.0):                                                      # the point of the hat always arrives late
        return {'cap': P(rot=(a, c, 0)), 'tip1': P(rot=(b, c * 1.4, 0)), 'tip2': P(rot=(b * 1.3, c * 1.8, 0)), 'ptag': P(rot=(b * 2.2, c * 3, 0))}

    def idle(t):                                                               # breathes, checks the stamp, sighs, looks for the queue
        br = sn(t); bl = bump(t, 0.20, 0.225, 0.26) + bump(t, 0.70, 0.725, 0.76); look = seg(t, 0.34, 0.42) * (1 - seg(t, 0.58, 0.66)); sigh = bump(t, 0.70, 0.80, 0.98)
        p = {'body': P(loc=(0.02 * sn(t, 0.2), 0, 0.008 * br), rot=(1.0 * br, 1.8 * sn(t, 0.2), 0)), 'belly': P(loc=(0, -0.012 * sn(t, -0.08), 0), s=(1 + 0.022 * sn(t, -0.05), 1 + 0.03 * sn(t, -0.05), 1)), 'chest': P(rot=(1.6 * sn(t, 0.05) + 4 * sigh, -1.2 * sn(t, 0.2), 3 * look), s=(1 + 0.014 * br, 1 + 0.014 * br, 1 + 0.010 * br)),
             'head': P(rot=(2.5 * sn(t, 0.08) + 5 * sigh, 6 * look, -20 * look + 3 * sn(t, 0.4))), 'jaw': P(rot=(2 * sn(t, 0.15) + 9 * sigh, 0, 0)), 'tash': P(rot=(-7 * sigh, 3 * sn(t * 2), 0)), 'lidL': P(rot=(34 * bl, 0, 0)), 'lidR': P(rot=(52 * bl - 8 * look, 0, 0)), 'eyeR': P(s=1 + 0.08 * look),
             'armL': P(rot=(3 * sn(t, 0.3), -2.5 * br, 0)), 'foreL': P(rot=(3 * sn(t, 0.35), 0, 0)), 'handL': P(rot=(-6 * sn(t, 0.32), 0, 0)), 'lantern': P(rot=(4 * sn(t, 0.1), 6 * sn(t, 0.4), 0)), 'flame': P(s=1 + 0.06 * sn(t * 2)),
             'armR': P(rot=(2.5 * sn(t, 0.55), 2 * br, 0)), 'foreR': P(rot=(3 * sn(t, 0.6) - 7 * look, 0, 0)), 'handR': P(rot=(5 * look, 3 * sn(t, 0.7), 14 * look))}
        return merge(p, hat(1.2 * sn(t, -0.05), 4 * sn(t, -0.15) + 5 * sigh, 1.6 * sn(t, 0.1)), brim(2.4)(t), spores(t))

    def move(t):                                                               # a waddle: too much belly for the legs
        s1 = sn(t * 2, 0.05); g = sn(t)
        p = {'hips': P(loc=(0.035 * g, 0, 0.03 * abs(sn(t, 0.25))), rot=(0, 0, -5 * g)), 'body': P(rot=(6 + 1.5 * s1, 6.5 * g, 7 * g)), 'belly': P(loc=(0.02 * sn(t, -0.12), 0, 0.022 * sn(t * 2, -0.1)), s=(1 + 0.02 * s1, 1, 1 - 0.02 * s1)), 'chest': P(rot=(2, -4 * g, -10 * g)), 'head': P(rot=(-6 + 2 * s1, -4 * g, 3 * g)), 'jaw': P(rot=(3 + 3 * s1, 0, 0)), 'tash': P(rot=(6 * s1, 5 * g, 0)),
             'legL': P(rot=(30 * g, 0, 0), loc=(0, 0, 0.05 * max(0, sn(t, 0.25)))), 'legR': P(rot=(-30 * g, 0, 0), loc=(0, 0, 0.05 * max(0, sn(t, 0.75)))), 'footL': P(rot=(-14 * g - 8 * sn(t, 0.25), 0, 0)), 'footR': P(rot=(14 * g + 8 * sn(t, 0.25), 0, 0)),
             'armL': P(rot=(-9 * g - 5, 0, 0)), 'foreL': P(rot=(-5 * g, 0, 0)), 'handL': P(rot=(8 * g, 0, 0)), 'lantern': P(rot=(16 * sn(t, 0.32), 7 * sn(t * 2), 0)), 'flame': P(s=1 + 0.05 * s1),
             'armR': P(rot=(14 * g, 3, 0)), 'foreR': P(rot=(7 * sn(t, -0.05), 0, 0)), 'handR': P(rot=(6 * s1, 0, 0))}
        return merge(p, hat(2 * sn(t * 2, -0.1), 6 + 8 * sn(t * 2, -0.22), 5 * sn(t, -0.12)), brim(4.5, 2, 1)(t), spores(t, 1, 0, 1.0))

    def attack(t):                                                             # up over the hat and down: VOID
        w = seg(t, 0.0, 0.26) * (1 - seg(t, 0.32, 0.44)); k = seg(t, 0.32, 0.44) * (1 - seg(t, 0.64, 1.0)); j = bump(t, 0.41, 0.47, 0.66); f = seg(t, 0.04, 0.28) * (1 - seg(t, 0.6, 0.95))
        p = {'hips': P(loc=(0, 0.06 * w - 0.12 * k, -0.05 * k), rot=(0, 0, -10 * w + 8 * k)), 'body': P(loc=(0, 0.04 * w - 0.05 * k, 0), rot=(-10 * w + 20 * k, 6 * w - 4 * k, -14 * w + 16 * k), s=(1, 1, 1 + 0.03 * w - 0.05 * j)), 'belly': P(loc=(0, -0.03 * j, -0.05 * j + 0.03 * w), s=(1 + 0.07 * j, 1 + 0.05 * j, 1)), 'chest': P(rot=(-10 * w + 13 * k, 0, -12 * w + 14 * k)),
             'head': P(rot=(12 * w - 20 * k, 0, 14 * w - 12 * k)), 'jaw': P(rot=(8 * w + 24 * k, 0, 0)), 'tash': P(rot=(-26 * k, 0, 0)), 'lidL': P(rot=(-30 * f, 0, 0)), 'lidR': P(rot=(-18 * f, 0, 0)), 'eyeL': P(s=1 + 0.28 * f), 'eyeR': P(s=1 + 0.28 * f),
             'armR': P(rot=(-96 * w + 10 * k, -26 * w + 10 * k, 20 * k)), 'foreR': P(rot=(-34 * w + 34 * k, 0, 0)), 'handR': P(rot=(-22 * w + 34 * k, 0, 0)), 'armL': P(rot=(16 * w - 26 * k, -14 * k, 0)), 'foreL': P(rot=(8 * w - 14 * k, 0, 0)), 'lantern': P(rot=(-20 * w + 34 * k, 10 * j, 0)), 'flame': P(s=1 + 0.30 * f),
             'legL': P(rot=(-14 * k, 0, 0)), 'legR': P(rot=(14 * k, 0, 0))}
        return merge(p, hat(-4 * w - 6 * k, -14 * w + 30 * j, 0), {'br' + nm: P(rot=lift(az, 10 * w - 16 * j)) for nm, az in BR}, spores(0, 1 + 0.6 * j, 0.25 * j, 0))

    def hit(t):
        k = bump(t, 0.0, 0.22, 1.0); r = sn(t * 3) * (1 - t)
        p = {'body': P(loc=(0, 0.10 * k, 0), rot=(-12 * k, 3 * r, 8 * k), s=(1 + 0.04 * k, 1 + 0.04 * k, 1 - 0.05 * k)), 'belly': P(loc=(0, 0.02 * r, 0.05 * r), s=(1 + 0.08 * k, 1 - 0.08 * k, 1 + 0.04 * r)), 'chest': P(rot=(-9 * k, 0, 0)), 'head': P(rot=(-14 * k, 12 * k, 6 * r)), 'jaw': P(rot=(20 * k, 0, 0)), 'tash': P(rot=(-20 * k, 0, 0)), 'lidL': P(rot=(40 * k, 0, 0)), 'lidR': P(rot=(60 * k, 0, 0)),
             'armL': P(rot=(-18 * k, -14 * k, 0)), 'armR': P(rot=(-14 * k, 14 * k, 0)), 'lantern': P(rot=(28 * k, 14 * r, 0)), 'flame': P(s=1 - 0.4 * k)}
        return merge(p, hat(9 * k, 24 * k - 10 * r, -8 * k), brim(0, 1, 15 * r)(t), spores(0, 1, 0.12 * k, 0))

    def cast(t):                                                               # the lantern goes up, the gills come on, everybody gets sleepy
        sh = sn(t * 4); q = sn(t)
        p = {'body': P(loc=(0, 0, 0.012 * q), rot=(-6 + 1.5 * q, -3, 6 + 3 * q)), 'belly': P(s=(1.04 + 0.03 * sn(t * 2), 1.04 + 0.03 * sn(t * 2), 1)), 'chest': P(rot=(-8 + 2 * q, -4, 8)), 'head': P(rot=(-8 + 3 * sn(t * 2), 6 * q, 8)), 'jaw': P(rot=(16 + 7 * sn(t * 3), 0, 0)), 'tash': P(rot=(-12 + 5 * sn(t * 3), 0, 0)), 'lidL': P(rot=(-30, 0, 0)), 'lidR': P(rot=(-16, 0, 0)), 'eyeL': P(s=1.22 + 0.06 * sh), 'eyeR': P(s=1.22 + 0.06 * sh),
             'armL': P(rot=(-46 + 5 * q, -18, 0)), 'foreL': P(rot=(-26 + 5 * q, 0, 0)), 'handL': P(rot=(30, 0, 0)), 'lantern': P(rot=(40 + 10 * sn(t * 2, 0.2), 20 + 14 * sn(t * 2), 0)), 'flame': P(s=1.32 + 0.09 * sh), 'armR': P(rot=(-8 - 4 * q, 16, 0)), 'foreR': P(rot=(-8 - 5 * q, 0, 0)), 'handR': P(rot=(0, -10, 10 * q))}
        return merge(p, hat(2 * sn(t * 2), -10 + 8 * sn(t * 2, -0.15), 4 * q), brim(5, 2, 10)(t), spores(t, 1.45, 0.30, 1.0))

    def rage(t):
        sh = sn(t * 5)
        return merge(idle(t), {'body': P(rot=(5, 1.4 * sh, 0)), 'chest': P(rot=(4, 0, 0)), 'jaw': P(rot=(12 + 6 * sh, 0, 0)), 'lidL': P(rot=(-34, 0, 0)), 'lidR': P(rot=(-14, 0, 0)), 'eyeL': P(s=1.3), 'eyeR': P(s=1.15), 'flame': P(s=1.25 + 0.08 * sh), 'handR': P(rot=(14 * abs(sn(t * 2)), 0, 0)), 'foreR': P(rot=(16 * abs(sn(t * 2)), 0, 0))}, brim(3, 5, 6)(t), spores(0, 1.5, 0.12, 0))

    def death(t):                                                              # over he goes, belly up; the hat settles over his face and the lantern gutters
        g = bump(t, 0.0, 0.10, 0.28); a = seg(t, 0.20, 0.52); a = a * a; j = bump(t, 0.50, 0.56, 0.70); jj = sn(t * 6) * smooth(0.5, 0.55, t) * (1 - smooth(0.6, 0.95, t)); out = seg(t, 0.45, 0.85); up = seg(t, 0.1, 0.95); lt = seg(t, 0.55, 0.78)
        p = {'hips': P(loc=(0, 0.16 * a, 0.03 * a), rot=(8 * g - 80 * a, 0, 5 * a)), 'body': P(rot=(-10 * g - 6 * a, 0, 0), s=(1 + 0.06 * j, 1 - 0.10 * j, 1)), 'belly': P(loc=(0, -0.03 * a, 0.05 * jj), s=(1 + 0.10 * a + 0.05 * jj, 1 + 0.10 * a, 1 + 0.05 * jj)), 'chest': P(rot=(-8 * g, 0, 0)), 'head': P(rot=(-14 * g + 18 * a, 0, 14 * a)), 'jaw': P(rot=(26 * g + 14 * a, 0, 0)), 'tash': P(rot=(-20 * g - 24 * a, 0, 0)),
             'lidL': P(rot=(-30 * g + 40 * a, 0, 0)), 'lidR': P(rot=(-20 * g + 60 * a, 0, 0)), 'eyeL': P(s=max(0.05, 1 + 0.3 * g - 0.95 * out)), 'eyeR': P(s=max(0.05, 1 + 0.3 * g - 0.95 * out)),
             'armL': P(rot=(-50 * g * (1 - a) - 10 * a, -30 * g + 14 * a, 0)), 'foreL': P(rot=(-20 * g + 20 * a, 0, 0)), 'handL': P(rot=(30 * a, 0, 0)), 'lantern': P(rot=(60 * g + 40 * a, 30 * a, 0)), 'flame': P(s=max(0.03, 1 + 0.4 * g - 0.97 * out + 0.25 * bump(t, 0.72, 0.76, 0.80))),
             'armR': P(rot=(-60 * g * (1 - a) + 26 * a, 30 * g - 12 * a, 0)), 'foreR': P(rot=(-20 * g + 20 * a, 0, 0)), 'handR': P(rot=(-24 * a, 0, 0)), 'legL': P(rot=(-34 * a + 10 * jj, 0, 8 * a)), 'legR': P(rot=(-14 * a - 10 * jj, 0, -10 * a)), 'footL': P(rot=(-20 * a, 0, 0)), 'footR': P(rot=(-14 * a, 0, 0)),
             'spA': P(loc=(0, 0.4 * up, 1.2 * up), rot=(0, 0, 60 * up), s=max(0.01, (1 + 1.6 * g) * (1 - seg(t, 0.55, 1.0)))), 'spB': P(loc=(0, 0.4 * up, 1.6 * up), rot=(0, 0, -50 * up), s=max(0.01, (1 + 1.6 * g) * (1 - seg(t, 0.5, 0.9)))), 'spC': P(loc=(0, 0.3 * up, 0.8 * up), rot=(0, 0, 40 * up), s=max(0.01, (1 + 1.6 * g) * (1 - seg(t, 0.6, 1.0))))}
        c = {'cap': P(loc=(0, -0.10 * lt, 0.16 * bump(t, 0.5, 0.62, 0.78)), rot=(-8 * g + 34 * a + 22 * lt, 0, 8 * lt)), 'tip1': P(rot=(-20 * g + 20 * a, 0, 0)), 'tip2': P(rot=(-20 * g + 16 * a, 0, 0)), 'ptag': P(rot=(30 * a, 0, 0))}
        return merge(p, c, {'br' + nm: P(rot=lift(az, 14 * g - (0 if nm == 'B' else 16) * lt - 8 * j)) for nm, az in BR})

    m.clip('idle', 4.0, idle, True); m.clip('move', 0.95, move, True); m.clip('attack', 0.70, attack, False); m.clip('hit', 0.36, hit, False)
    m.clip('death', 2.0, death, False); m.clip('cast', 1.6, cast, True); m.clip('rage', 1.2, rage, True)


# ------------------------------------------------------------------ boss_puffball_choir
@boss('boss_puffball_choir', tris=27000, size=2.6)
def boss_puffball_choir(m):
    """Bass, alto and soprano on one stalk, in one gown, because the gown was returned and nobody else wanted it. They know one hymn.
    The soprano is always sharp. When all three hold the note the light comes up out of their throats."""
    PUF = C('#ffe6bc'); PUFL = C('#fff4d6'); PUFD = C('#a98a72'); CROWN = C('#a8794e'); SPINE_ = C('#dcc6a0'); LIP = C('#b4566a'); LIPD = C('#7c2440'); DARK = C('#24101a'); TONG = C('#e8788c'); CHEEK = C('#f0907e'); TOOTH_ = C('#fbf4e0')
    ROBE = C('#a81c3c'); ROBEL = C('#dc3c50'); ROBED = C('#4c0c28'); COTTA = C('#f6f0e2'); COTTAD = C('#b9a7b0'); GOLDC = C('#f2b838'); STOLE = C('#5a2c8e'); PAPER = C('#f8f0dc'); INK = C('#3a1a34'); GLOW = C('#ffb43c'); WOOD = C('#7a3f22')
    m.dirt = C('#3c2430'); m.dirt_h = 0.3; m.hue = 0.07; m.edge = 0.35; m.ao = 0.44; m.cool = (0.92, 0.78, 0.84)
    #        centre               radii               tilt           neck foot        mouth (azimuth, elevation, half width, half height)
    HS = [(V((-0.43, -0.10, 1.42)), V((0.50, 0.46, 0.45)), (-14, -9, -10), V((-0.20, 0.0, 1.00)), (0, -17, 25, 20)),
          (V((0.50, -0.08, 1.47)), V((0.36, 0.34, 0.345)), (-14, 10, 14), V((0.24, 0.0, 1.02)), (0, -15, 19, 24)),
          (V((0.14, 0.10, 2.18)), V((0.255, 0.245, 0.27)), (-20, 3, 4), V((0.04, 0.06, 1.05)), (0, -14, 23, 31))]
    B = [Blob(c, r, t) for c, r, t, _, _ in HS]
    # ---- skeleton
    m.bone('body', (0, 0.0, 0.35)); m.bone('chest', (0, 0.0, 0.85), 'body')
    NK = []
    for i, (c, r, t, nf, mo) in enumerate(HS):
        nk = B[i].at(0, -90, -0.02)[0]; NK.append(nk)
        if i == 2:
            m.bone('n2a', nf + V((0, 0, 0.10)), 'chest'); m.bone('n2b', (0.07, 0.10, 1.52), 'n2a')
        m.bone('h%d' % i, nk, 'chest' if i < 2 else 'n2b'); m.bone('j%d' % i, B[i].at(0, -10, -r.y * 0.75)[0], 'h%d' % i)
        m.bone('g%d' % i, B[i].at(0, mo[1], -0.20 * r.x / 0.36)[0], 'h%d' % i); m.bone('p%d' % i, B[i].at(0, 90, -0.02)[0], 'h%d' % i); m.bone('f%d' % i, c, 'h%d' % i); m.bone('e%d' % i, B[i].at(0, 22)[0], 'h%d' % i)
    for nm, az in BR:
        m.bone('sk' + nm, dirz(az) * 0.42 + V((0, 0.02, 0.80)), 'body'); m.bone('co' + nm, dirz(az) * 0.36 + V((0, 0.0, 0.98)), 'chest')
    SH = {1: V((0.42, -0.02, 0.98)), -1: V((-0.42, -0.02, 0.98))}; EL = {1: V((0.86, -0.24, 0.80)), -1: V((-0.90, -0.10, 0.86))}; WR = {1: V((0.52, -0.66, 0.92)), -1: V((-1.10, -0.50, 1.12))}
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, SH[sx], 'chest'); m.bone('fore' + nm, EL[sx], 'arm' + nm); m.bone('hand' + nm, WR[sx], 'fore' + nm); m.bone('slv' + nm, EL[sx].lerp(WR[sx], 0.75) + V((0, 0, -0.08)), 'fore' + nm)
    m.bone('book', WR[1] + V((-0.10, -0.12, 0.04)), 'handL'); m.bone('stole', (0.05, -0.46, 0.95), 'chest'); m.bone('tag', (0.62, -0.50, 0.62), 'skL')
    for nm in ('spA', 'spB', 'spC'):
        m.bone(nm, (0, 0, 1.55))
    BABY = ((-62, 0.98, 0.17), (28, 1.02, 0.13), (128, 1.0, 0.18), (-140, 1.02, 0.14))
    for i, (az, r, s) in enumerate(BABY):
        m.bone('b%d' % i, dirz(az) * r)

    # ---- three heads
    for i, (c, r, t, nf, mo) in enumerate(HS):
        H = B[i]; h, g = 'h%d' % i, 'H%d' % i; k = r.x / 0.36; az0, me, mw, mh = mo; R1 = H.R
        loc = lambda p, H=H: (lambda q: V((q.x / H.r.x, q.y / H.r.y, q.z / H.r.z)))(H.R.transposed() @ (V(p) - H.c))
        up = R1 @ V((0, 0, 1))
        pcs = [m.ell(c, r, PUF, h, rot=H.rot, fuse=g, mat='mushroom_cap', sub=3)]
        for sx in (1, -1):                                                    # singer's cheeks
            pcs.append(m.ell(H.at(sx * (mw + 27), me + 10, -0.03 * k)[0], (0.10 * k, 0.085 * k, 0.09 * k), PUF, h, fuse=g, mat='mushroom_cap'))
        pcs.append(m.ell(H.at(0, me - mh - 12, -0.05 * k)[0], (0.15 * k, 0.09 * k, 0.07 * k), PUF, h, fuse=g, mat='mushroom_cap'))
        def skinc(p, loc=loc, i=i, k0=k ** 0.5):
            q = loc(p); a = mix(PUFD, PUF, smooth(-0.95, -0.25, q.z)); a = mix(a, PUFL, 0.5 * smooth(0.0, 0.6, -q.y) * smooth(-0.3, 0.3, q.z)); a = mix(a, SPINE_, 0.6 * smooth(0.35, 0.8, q.z + 0.12 * nz(p, 5, i))); a = mix(a, PUFD, 0.45 * smooth(0.18, 0.5, nz(p, 7 / k0, i + 3)) * smooth(-0.5, 0.3, q.y + 0.4 * q.z)); return mix(a, CROWN, 0.7 * smooth(0.86, 0.98, q.z))
        m.shade(pcs, skinc)
        def hw(p, loc=loc, h=h, i=i, me=me, mw=mw):                           # below the middle of the mouth the skin belongs to the jaw
            q = loc(p); az = math.degrees(math.atan2(q.x, -q.y)); el = math.degrees(math.asin(max(-1, min(1, q.z / max(1e-6, q.length))))); w = smooth(me + 9, me - 13, el) * smooth(mw + 52, mw + 2, abs(az)) * smooth(-82, -52, el)
            return {h: 1 - w, 'j%d' % i: w}
        m.skin(pcs, hw)
        def dent(p, n, H=H, me=me, mw=mw, mh=mh, k=k, loc=loc, i=i):
            q = loc(p); az = math.degrees(math.atan2(q.x, -q.y)); el = math.degrees(math.asin(max(-1, min(1, q.z / max(1e-6, q.length))))); d = math.hypot(az / mw, (el - me) / mh); o = 0.006 * nz(p, 8, i)
            if q.y < 0:
                o -= 0.20 * k * (1 - smooth(0.62, 1.02, d))
                for sx in (1, -1):
                    o -= 0.030 * k * (1 - smooth(0.5, 1.2, math.hypot((az - sx * 25) / 15, (el - 24) / 13)))
            return o - 0.05 * k * (1 - smooth(0.10, 0.26, math.hypot(q.x, q.y))) * (1 if q.z > 0 else 0)
        m.disp(g, dent); m.share[g] = (1900, 1500, 1150)[i]; m.voxel = dict(m.voxel or {}, **{g: 0.021 * k ** 0.6})
        m.paint(H.at(0, me, -0.10 * k)[0], (0.70 * r.x * math.sin(rad(mw)) * 1.55, 0.26 * k, r.z * math.sin(rad(mh)) * 1.12), (DARK, g), 1.0, hard=0.72)
        for sx in (1, -1):
            m.paint(H.at(sx * (mw + 28), me + 10, 0.03)[0], 0.12 * k, (CHEEK, g), 0.85, hard=0.2); m.paint(H.at(sx * 25, 24)[0], (0.085 * k, 0.09 * k, 0.075 * k), (mix(PUFD, LIPD, 0.4), g), 0.65, hard=0.3)
        ring = lambda th, s=1.0, o=0.02, me=me, mw=mw, mh=mh, H=H, k=k: H.at(mw * s * math.cos(rad(th)), me + mh * s * math.sin(rad(th)), o * k)[0]
        m.rope([ring(a) for a in range(0, 181, 20)], [0.022 * k] + [0.028 * k] * 3 + [0.034 * k, 0.026 * k, 0.034 * k] + [0.028 * k] * 2 + [0.022 * k], LIP, w=h, mat='mushroom_cap', n=6, sub=1)
        m.skin(m.rope([ring(a) for a in range(180, 361, 20)], [0.022 * k, 0.029 * k, 0.034 * k, 0.038 * k, 0.040 * k, 0.040 * k, 0.038 * k, 0.034 * k, 0.029 * k, 0.022 * k], LIP, bone='j%d' % i, mat='mushroom_cap', n=6, sub=1), lambda p, hw=hw, i=i, h=h: hw(p))
        m.ball(H.at(0, me - mh * 0.05, -0.165 * k)[0], ((0.17, 0.115, 0.115)[i] * k, 0.05 * k, (0.115, 0.135, 0.145)[i] * k), GLOW, 'g%d' % i, mat='glow', sub=2, rot=H.rot)                          # the note, on its way up
        m.shade(m.ell(H.at(0, me - mh * 0.78, -0.050 * k)[0], ((0.10, 0.07, 0.07)[i] * k, 0.10 * k, 0.030 * k), TONG, 'j%d' % i, fuse=None, mat='mushroom_cap', rot=(H.rot[0] - 16, H.rot[1], H.rot[2])), lambda p: TONG)
        if i == 0:                                                           # bass: the uvula, and two good teeth
            u0 = H.at(0, me + mh * 0.8, -0.10 * k)[0]; m.rope([u0, u0 - up * 0.05 * k, u0 - up * 0.095 * k], [0.018 * k, 0.014 * k, 0.026 * k], TONG, w=h, mat='mushroom_cap', n=5, sub=1)
            for s in (-0.30, 0.26):
                p, n = H.at(mw * s, me - mh * 0.86, -0.005); m.box(p + up * 0.035, (0.07, 0.035, 0.085), TOOTH_, 'j0', rot=basis(-n.cross(R1 @ V((1, 0, 0))), R1 @ V((1, 0, 0))), bevel=0.014, mat='mushroom_cap')
        elif i == 1:                                                         # alto: a gap
            for s in (-0.42, 0.42):
                p, n = H.at(mw * s, me + mh * 0.80, -0.005); m.box(p - up * 0.022, (0.055, 0.028, 0.055), TOOTH_, h, rot=H.rot, bevel=0.01, mat='mushroom_cap')
        else:
            for s in (-0.5, 0.0, 0.5):
                p, n = H.at(mw * s, me + mh * (0.86 - 0.2 * abs(s)), -0.005); m.box(p - up * 0.012, (0.030, 0.02, 0.032), TOOTH_, h, rot=H.rot, bevel=0.006, mat='mushroom_cap')
        for sx in (1, -1):                                                   # eyes
            E = lambda da, de, o=0.0, sx=sx, H=H: H.at(sx * (25 + da), 24 + de, o)[0]
            if i == 1:                                                       # lost in it
                m.rope([E(-13, 3, 0.012), E(-7, -5, 0.022), E(0, -8, 0.028), E(8, -5, 0.026), E(14, 3, 0.016)], [0.007, 0.014, 0.017, 0.014, 0.006], DARK, w='e1', mat='mushroom_cap', n=5, sub=2)
                for q in range(3):
                    b = E(-4 + 8 * q, -7 + 2.5 * q, 0.03); m.cone(b, b + (b - H.c).normalized() * 0.03 + V((sx * 0.018 * q, 0, -0.022)), 0.009, 0, DARK, 'e1', n=4, mat='mushroom_cap')
                m.rope([E(-13, 21, 0.02), E(0, 27, 0.03), E(14, 21, 0.02)], [0.008, 0.017, 0.006], CROWN, w='e1', mat='mushroom_cap', n=5, sub=2)
            else:
                p, n = H.at(sx * 25, 24, -0.02 * k); er = 0.070 * k if i == 0 else 0.108 * k; look = (n + (V((0.10, -0.2, 0.05)) if i == 0 else V((-0.0, 0.0, 0.75)))).normalized()
                m.ball(p, er, TOOTH_, 'e%d' % i, mat='mushroom_cap', sub=2); m.ball(p + look * er * 0.80, er * (0.42 if i == 0 else 0.30), DARK, 'e%d' % i, mat='mushroom_cap', sub=1)
                if i == 0:                                                   # the bass has sung this before
                    m.lathe([(0.086 * k, -0.004), (0.083 * k, 0.03 * k), (0.058 * k, 0.062 * k), (0, 0.080 * k)], SPINE_, 'e0', base=p + n * 0.006, axis=(n * -0.10 + V((-sx * 0.24, 0, 1))), n=11, thr=180, mat='mushroom_cap')
                    for q in range(5):
                        b = E(-15 + 8 * q, 17 - abs(q - 1.5) * 1.5, 0.01); m.rope([b, b + (b - H.c).normalized() * 0.055 + V((sx * 0.02, 0, 0.02)), b + (b - H.c).normalized() * 0.075 + V((sx * (0.05 + 0.012 * q), 0, -0.035))], [0.026, 0.026, 0.004], CROWN, w='e0', mat='mushroom_cap', n=5, sub=1)
                else:
                    m.rope([E(-14, 27, 0.01), E(-2, 36, 0.02), E(14, 30, 0.01)], [0.006, 0.014, 0.005], CROWN, w='e2', mat='mushroom_cap', n=5, sub=2)
        # spines on the crown, and the pore the breath leaves by
        n_ = (230, 190, 140)[i]
        for q in range(n_):                                                  # warts: pyramids, thick on top and thinning toward the face
            f = (q + 0.5) / n_; el = math.degrees(math.asin(0.985 - 1.35 * f)); az = (q * 137.508 + 180) % 360 - 180
            clear = smooth(30, 62, el) if abs(az) < 62 else 1.0
            if clear < 0.12 or (abs(az) < 72 and el < 40):
                continue
            p, n = H.at(az, el, -0.006); g_ = (0.45 + 0.55 * smooth(-30, 60, el)) * (0.75 + 0.5 * ((q * 0.618) % 1)) * k ** 0.75; L = 0.052 * g_; R_ = 0.034 * g_; M = basis((n + up * 0.25).normalized(), V((1, 0, 0))) @ _rotm((0, 0, q * 47)); vs = [p + M @ V((R_ * math.cos(w), R_ * math.sin(w), 0)) for w in (0, math.pi / 2, math.pi, math.pi * 1.5)] + [p + n * L]
            m.pieces.append(dict(v=vs, f=[[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], col=SPINE_, bone=h, mat='mushroom_cap', fuse=None, thr=20, tint=0.0, vc=[mix(PUF, SPINE_, 0.6)] * 4 + [mix(PUFL, CROWN, 0.75 * smooth(10, 70, el))]))
        pc, pn = H.at(0, 90, -0.012 * k); PM = basis(pn, V((1, 0, 0))); m.lathe([(0.115 * k, -0.02 * k), (0.085 * k, 0.012 * k), (0, 0.022 * k)], GLOW, 'p%d' % i, base=pc, axis=pn, n=9, thr=180, mat='glow')
        for q in range(7):                                                   # its torn lip
            a = math.tau * q / 7 + i; d = PM @ V((math.cos(a), math.sin(a), 0)); s = PM @ V((-math.sin(a), math.cos(a), 0)); b = pc + d * 0.112 * k; hh = (0.075 + 0.03 * (q % 2)) * k
            m.pieces.append(dict(v=[b - s * 0.062 * k, b + s * 0.062 * k, b + d * 0.06 * k + pn * hh, b + d * 0.04 * k - pn * 0.03 * k], f=[[0, 2, 1], [0, 1, 3], [1, 2, 3], [2, 0, 3]], col=SPINE_, bone=h, mat='mushroom_cap', fuse=None, thr=60, tint=0.0, vc=[SPINE_, SPINE_, CROWN, CROWN]))
        for q in range((13, 10, 7)[i]):                                      # freckles that light when it sings
            az = 55 + 250 * ((q * 0.618) % 1); el = -10 + 62 * ((q * 0.371 + 0.2) % 1); p, n = H.at(az, el, -0.012 * k); r0 = (0.020 + 0.010 * (q % 3)) * k; m.lathe([(r0 * 1.2, -0.01), (r0, 0.018 * k), (0, 0.026 * k)], GLOW, 'f%d' % i, base=p, axis=n, n=7, thr=180, mat='glow')
        # neck and ruff
        nb = V((nf.x * 1.1, nf.y, 0.90)); cw = (lambda p: {'chest': 1.0}) if i < 2 else None; nr = (0.21, 0.165, 0.115)[i]
        if i < 2:
            q = m.tube([nb, nf + V((0, 0, 0.06)), NK[i] + up * 0.10 * k], [nr * 1.25, nr, nr * 1.1], PUFD, 'chest', fuse='n', mat='mushroom_cap', n=10); m.skin(q, chain([(nb, 'chest'), (nf, 'chest'), (NK[i], h)]))
        else:
            q = m.tube([nb, nf + V((0, 0, 0.12)), V((0.07, 0.12, 1.45)), V((0.09, 0.12, 1.68)), NK[i] + up * 0.08], [nr * 1.6, nr * 1.05, nr * 0.86, nr * 0.86, nr * 1.05], PUFD, 'chest', fuse='n', mat='mushroom_cap', n=10); m.skin(q, chain([(nb, 'chest'), (nf + V((0, 0, 0.1)), 'n2a'), (V((0.07, 0.10, 1.52)), 'n2b'), (NK[2], 'h2')]))
        m.shade(q, lambda p, NK=NK[i]: mix(PUFD, PUF, smooth(0.15, 0.6, 0.5 + 0.5 * math.sin(p.z * 44))))
        ax = (up + V((0, 0, 0.6))).normalized(); rc = NK[i] - up * 0.045 * k; RM = basis(ax, V((1, 0, 0))); N = (17, 14, 11)[i]; r0, r1 = nr * 1.02, nr * 1.02 + (0.20, 0.16, 0.125)[i]
        def ruff(u, v, rc=rc, RM=RM, N=N, r0=r0, r1=r1, k=k):                # a starched ruff
            a = u * math.tau; rr = r0 + (r1 - r0) * v; return rc + RM @ V((rr * math.sin(a), -rr * math.cos(a), 0.052 * k * math.sin(a * N) * smooth(0.05, 0.6, v) + 0.05 * v * k))
        m.sheet(ruff, N * 4, 2, 0.014, lambda u, v: mix(COTTAD, COTTA, smooth(0, 0.7, v)), mat='cloth', bone=h if i < 2 else 'h2', closed=True)
    m.share['n'] = 620; m.voxel['n'] = 0.026

    # ---- one gown for the three of them
    SKW = lambda p: quad(p, 'sk', 0.40, 0.80, 'body', (0, 0.02, 0)) if p.z < 0.74 else {'chest': smooth(0.74, 0.96, p.z), 'body': 1 - smooth(0.74, 0.96, p.z)}
    def gown(u, v):
        a = u * math.tau; z = 1.06 - 1.03 * v; r = 0.33 + 0.20 * smooth(0, 0.22, v) + 0.36 * v ** 1.5; fo = smooth(0.25, 0.9, v)
        r += fo * (0.045 * math.sin(a * 13 + 0.7 * math.sin(a * 2)) + 0.03 * math.sin(a * 5 + 1)); z += 0.022 * math.sin(a * 13 + 1.2) * v
        return V((r * 1.14 * math.sin(a), 0.02 - r * math.cos(a), z))
    def gownc(u, v):
        s = math.sin(u * math.tau * 13 + 0.7 * math.sin(u * math.tau * 2)); c = mix(ROBE, ROBEL if s > 0 else ROBED, 0.62 * abs(s) * smooth(0.2, 0.7, v)); return GOLDC if 0.875 < v < 0.93 else mix(c, ROBED, 0.5 * smooth(0.93, 1.0, v))
    m.skin(m.sheet(gown, 66, 15, 0.03, gownc, mat='cloth', bone='body', closed=True), SKW)
    COW = lambda p: quad(p, 'co', 0.42, 0.70, 'chest')
    def cotta(u, v):
        a = u * math.tau; z = 1.13 - 0.50 * v - 0.035 * abs(math.sin(a * 8)) * smooth(0.8, 1.0, v); r = 0.33 + 0.24 * smooth(0, 0.35, v) + 0.17 * v + 0.028 * math.sin(a * 16 + 0.5) * smooth(0.3, 1, v)
        return V((r * 1.14 * math.sin(a), 0.01 - r * math.cos(a), z))
    m.skin(m.sheet(cotta, 72, 10, 0.02, lambda u, v: mix(mix(COTTA, COTTAD, 0.55 * (0.5 - 0.5 * math.sin(u * math.tau * 16 + 0.5)) * smooth(0.2, 1, v)), C('#fffaf0'), 0.6 * smooth(0.86, 1.0, v)), mat='cloth', bone='chest', closed=True, hole=lambda i, j: (j == 7 and i % 2 == 0) or (j == 8 and i % 4 == 1)), COW)
    for sx in (1, -1):                                                        # the stole: it says what it says
        def st(u, v, sx=sx):
            x = sx * (0.30 - 0.17 * smooth(0, 0.35, v)) + (u - 0.5) * 0.17; z = 1.12 - 0.76 * v - 0.05 * (1 - abs(2 * u - 1)) * smooth(0.9, 1, v); r = 0.36 + 0.24 * smooth(0, 0.3, v) + 0.23 * v; return V((x, -math.sqrt(max(0.01, (r + 0.045) ** 2 - (x / 1.14) ** 2)) + 0.01, z))
        m.sheet(st, 2, 9, 0.018, lambda u, v: GOLDC if v > 0.93 or 0.80 < v < 0.84 else mix(STOLE, dark(STOLE, 0.6), 0.5 * v), mat='cloth', bone='stole', w=lambda u, v: {'chest': 1 - smooth(0.1, 0.5, v), 'stole': smooth(0.1, 0.5, v)})
        for k in range(5):
            b = st(k / 4, 1.0); m.rope([b, b + V((0, -0.01, -0.06))], [0.014, 0.018], GOLDC, w='stole', mat='cloth', n=4, sub=1)
        for q, ch in enumerate('%0%' if sx > 0 else '0FF'):                   # a cross would have cost extra
            c = st(0.5, 0.42 + 0.115 * q); d = (st(0.5, 0.44 + 0.115 * q) - st(0.5, 0.40 + 0.115 * q)).normalized(); X = V((1, 0, 0)); nn = (-d).cross(-X).normalized(); nn = nn if nn.y < 0 else -nn
            m.skin(m.text(ch if sx < 0 else ('5', '0', '%')[q], c + nn * 0.016, basis(nn, X), 0.080, GOLDC, 'stole', mat='cloth', font_w=2.4), lambda p: {'stole': 1.0})
    # roots under the hem, and four who are too young for the choir
    for q in range(9):
        a = rad(q * 40 + 10); d = V((math.sin(a) * 1.12, -math.cos(a), 0)); s = V((d.y, -d.x, 0)) * (0.10 if q % 2 else -0.10); m.rope([d * 0.6 + V((0, 0, 0.09)), d * 0.88 + s * 0.6 + V((0, 0, 0.05)), d * (1.06 + 0.06 * (q % 3)) - s * 0.3 + V((0, 0, 0.016))], [0.055, 0.042, 0.010], PUFD, w='body', mat='mushroom_cap', n=5, sub=2)
    for i, (az, r, s) in enumerate(BABY):
        b = m.bones['b%d' % i][0]; d = dirz(az); sd = V((-d.y, d.x, 0)); nm = 'b%d' % i; c = b + V((0, 0, s * 0.92))
        m.shade(m.lathe([(0.35 * s, 0.0), (0.42 * s, 0.10 * s), (0.86 * s, 0.42 * s), (1.0 * s, 0.95 * s), (0.80 * s, 1.52 * s), (0.36 * s, 1.80 * s), (0.10 * s, 1.92 * s), (0, 1.86 * s)], PUF, nm, base=b, n=11, thr=180, mat='mushroom_cap'), lambda p, b=b, s=s: mix(mix(PUFD, PUF, smooth(0.1, 0.7, (p.z - b.z) / s)), CROWN, 0.8 * smooth(1.35, 1.9, (p.z - b.z) / s)))
        n = (d + V((0, 0, 0.22))).normalized(); M = basis(n, sd); m.ball(c + n * s * 0.96, (0.20 * s, 0.24 * s, 0.10 * s), DARK, nm, rot=M, mat='mushroom_cap', sub=1); m.ball(c + n * s * 1.02 - V((0, 0, 0.05 * s)), (0.11 * s, 0.13 * s, 0.08 * s), GLOW, nm, rot=M, mat='glow', sub=1)
        for sx in (1, -1):
            e = c + (d + sd * sx * 0.42 + V((0, 0, 0.52))).normalized() * s * 1.0; m.rope([e - sd * 0.13 * s, e + V((0, 0, -0.07 * s)) + d * 0.03 * s, e + sd * 0.13 * s], [0.03 * s, 0.05 * s, 0.03 * s], DARK, w=nm, mat='mushroom_cap', n=4, sub=1)
    # ---- arms: one keeps the book, one keeps the time
    for sx, nm in ((1, 'L'), (-1, 'R')):
        a = 'arm' + nm; f = 'fore' + nm; e = EL[sx]; w = WR[sx]; ax = (w - e).normalized(); PATH = [SH[sx] + V((-sx * 0.10, 0, -0.02)), SH[sx].lerp(e, 0.5) + V((0, 0, 0.03)), e, e.lerp(w, 0.45), e.lerp(w, 0.82)]
        SX = basis(ax, V((0, 0, -1))); AX2 = (e - SH[sx]).normalized(); SX2 = basis(AX2, V((0, 0, -1)))
        def slv(u, v, PATH=PATH, SX=SX, SX2=SX2):                            # bell sleeves, long underneath
            x = v * 4; i = min(3, int(x)); c = PATH[i].lerp(PATH[i + 1], x - i); r = lerps([(0, .17), (1, .16), (2, .175), (3, .19), (4, .25)], x); M = SX2 if v < 0.4 else SX; an = u * math.tau; low = max(0.0, math.cos(an)); r += 0.012 * math.sin(an * 7) * v
            return c + M @ V((math.cos(an) * r * (1 + 0.75 * low * smooth(0.5, 1, v)), math.sin(an) * r, 0))
        W = lambda u, v, a=a, f=f, nm=nm: (lambda k, q: {a: 1 - k, f: k * (1 - q), 'slv' + nm: k * q})(smooth(0.35, 0.62, v), smooth(0.62, 1.0, v) * max(0.0, math.cos(u * math.tau)))
        m.sheet(slv, 18, 9, 0.02, lambda u, v: COTTA if v > 0.86 else mix(ROBE, ROBEL if math.sin(u * math.tau * 7) > 0 else ROBED, 0.45 * v + 0.1), mat='cloth', bone=a, closed=True, w=W)
        h = [m.tube([e.lerp(w, 0.3), e.lerp(w, 0.7), w], [0.085, 0.075, 0.062], PUFD, f, fuse='g' + nm, mat='mushroom_cap'), m.ell(w + ax * 0.05, (0.088, 0.088, 0.080), PUF, 'hand' + nm, fuse='g' + nm, mat='mushroom_cap')]
        if sx > 0:                                                           # fingers under the book
            for j in range(3):
                b = w + V((-0.03 - 0.07 * j, -0.05, -0.015)); h.append(m.tube([b, b + V((-0.03, -0.09, -0.02)), b + V((-0.05, -0.17, 0.05))], [0.036, 0.034, 0.024], PUF, 'handL', fuse='gL', mat='mushroom_cap', n=6, sub=2))
        else:
            for j in range(4):
                b = w + V((-0.055 + 0.038 * j, -0.10, 0.03 - 0.01 * j)); d = V((-0.05 + 0.03 * j, -0.10, 0.10 if j else 0.13)); h.append(m.tube([b, b + d * 0.6, b + d * 0.9 + V((0, -0.05, -0.05 if j < 2 else 0.05))], [0.034, 0.032, 0.022], PUF, 'handR', fuse='gR', mat='mushroom_cap', n=6, sub=2))
        m.shade(h, lambda p, w=w: mix(PUFD, PUF, smooth(0.16, 0.02, (p - w).length))); m.share['g' + nm] = 560; m.voxel['g' + nm] = 0.014
    b0 = WR[-1] + V((0.0, -0.13, 0.06)); bd = V((0.16, -0.42, 0.80)).normalized()      # the baton is a candle, and candles are extra
    m.lathe([(0, -0.10), (0.022, -0.10), (0.032, -0.06), (0.026, 0.0), (0.024, 0.40), (0.030, 0.42), (0, 0.415)], PAPER, 'handR', base=b0, axis=bd, n=7, thr=60, mat='paper'); m.lathe([(0.026, 0.06), (0.052, 0.10), (0.050, 0.115), (0.026, 0.12)], GOLDC, 'handR', base=b0, axis=bd, n=8, thr=50, mat='paper')
    m.bone('wick', b0 + bd * 0.42, 'handR'); m.lathe([(0, 0.0), (0.036, 0.035), (0.040, 0.07), (0.020, 0.13), (0, 0.20)], GLOW, 'wick', base=b0 + bd * 0.42, axis=(bd + V((0, 0, 1))).normalized(), n=7, thr=180, mat='glow')
    # the hymnal
    BC = WR[1] + V((-0.13, -0.17, 0.09)); BM = basis(V((0.22, -0.34, 0.92)), V((1, 0.12, 0)))
    for sx in (1, -1):
        def pg(u, v, sx=sx, o=0.0):
            return BC + BM @ V((sx * 0.29 * u, 0.40 * (v - 0.5), 0.050 * math.sin(min(1, u * 1.15) * math.pi) * (1 - 0.35 * u) + 0.075 * u + o))
        m.sheet(lambda u, v, pg=pg, sx=sx: pg(u if sx > 0 else 1 - u, v), 5, 2, 0.030, lambda u, v: mix(PAPER, C('#d8b98a'), 0.6 * (abs(v - 0.5) > 0.45)), mat='paper', bone='book')
        m.slab(BC + BM @ V((sx * 0.155, 0, 0.005)), (0.33, 0.46, 0.026), STOLE, 'book', rot=BM @ _rotm((0, -sx * 14, 0)), bevel=0.012, sub=0, mat='paper')
        for ln in range(4):                                                   # one stave a page is plenty
            m.rope([pg(uu, 0.24 + 0.055 * ln, sx, 0.021) for uu in (0.12, 0.5, 0.9)], 0.0042, INK, w='book', mat='paper', n=3, sub=2)
        for q, (uu, vv) in enumerate(((0.24, 0.30), (0.44, 0.38), (0.62, 0.27), (0.80, 0.41))):
            p = pg(uu, vv, sx, 0.024); m.ball(p, (0.020, 0.015, 0.006), INK, 'book', rot=BM, mat='paper', sub=1); m.box(p + BM @ V((0.017, 0.05, 0.002)), (0.007, 0.10, 0.006), INK, 'book', rot=BM, mat='paper')
        T = BM @ _rotm((0, -sx * 10, 0)); p = pg(0.52, 0.80, sx, 0.036); m.text('NO RETURN' if sx < 0 else 'No. 3', p, T, 0.031 if sx < 0 else 0.055, C('#b81c34'), 'book', mat='paper', font_w=2.2)
    # 3 FOR 1
    TC = m.bones['tag'][0]; TM = basis(V((0.62, -0.72, 0.25)), V((0.75, 0.62, 0))); tc = TC + V((0.05, -0.06, -0.20)); m.rope([TC + V((-0.02, 0.05, 0.03)), tc + TM @ V((0, 0.13, 0.0))], 0.010, GOLDC, w='tag', mat='paper', n=4, sub=1)
    m.slab(tc, (0.32, 0.25, 0.022), C('#ffd23c'), 'tag', rot=TM, bevel=0.012, sub=0.11, wear=PAPER, mat='paper'); m.text('3 FOR 1', tc + TM @ V((0, -0.02, 0.014)), TM, 0.054, C('#c0142c'), 'tag', mat='paper', font_w=2.8)
    # ---- the hymn itself: lit notes going round
    rnd = random.Random(9)
    for k, nm in enumerate(('spA', 'spB', 'spC')):
        for i in range(5):
            a = math.tau * (i + k / 3) / 5 + k; r = 1.02 + 0.26 * math.sin(i * 2.1 + k); p = V((r * math.sin(a), -r * math.cos(a), 0.95 + 0.30 * ((i * 2 + k) % 5))); s = 0.75 + 0.35 * rnd.random(); T = _rotm((0, 0, math.degrees(a) + 0)); y = 0.21 * s
            m.ball(p, (0.050 * s, 0.026 * s, 0.038 * s), GLOW, nm, rot=T @ _rotm((0, -18, 0)), mat='glow', sub=1); m.box(p + T @ V((0.043 * s, 0, y / 2)), (0.013, 0.013, y), GLOW, nm, rot=T, mat='glow')
            if i % 2:
                q = p + T @ V((0.15 * s, 0, 0.02 * s)); m.ball(q, (0.050 * s, 0.026 * s, 0.038 * s), GLOW, nm, rot=T @ _rotm((0, -18, 0)), mat='glow', sub=1); m.box(q + T @ V((0.043 * s, 0, y / 2)), (0.013, 0.013, y), GLOW, nm, rot=T, mat='glow'); m.box(p + T @ V((0.118 * s, 0, y + 0.01 * s)), (0.165 * s, 0.018, 0.034 * s), GLOW, nm, rot=T @ _rotm((0, -8, 0)), mat='glow')
            else:
                m.box(p + T @ V((0.078 * s, 0, y - 0.030 * s)), (0.085 * s, 0.014, 0.024 * s), GLOW, nm, rot=T @ _rotm((0, 38, 0)), mat='glow')

    # ---- animation. sing(i, o): head i opens by o (-1 shut .. 0 as built .. 1 full voice) and its lights come up with it
    def sing(i, o, tilt=(0, 0, 0)):
        k = max(0.0, o); s = min(0.0, o)
        return {'h%d' % i: P(rot=(tilt[0] - 3 * k, tilt[1], tilt[2]), s=(1 + 0.05 * k, 1 + 0.05 * k, 1 + 0.03 * k)), 'j%d' % i: P(rot=(9 * k + 26 * s, 0, 0)), 'g%d' % i: P(loc=(0, -0.045 * k * (1.4, 1, .7)[i], 0), s=max(0.05, 1 + 0.30 * k + 0.75 * s)), 'p%d' % i: P(s=max(0.1, 1 + 0.35 * k + 0.35 * s)), 'f%d' % i: P(s=1 + 0.028 * k + 0.07 * s), 'e%d' % i: P(loc=(0, 0, 0.012 * k))}
    def cloth(amp, f=1, out=0.0):
        return lambda t: {**{'sk' + nm: P(rot=lift(az, out + amp * sn(t * f, 0.2 + 0.25 * i), amp * 0.6 * sn(t * f, 0.25 * i))) for i, (nm, az) in enumerate(BR)}, **{'co' + nm: P(rot=lift(az, out * 0.9 + amp * 0.8 * sn(t * f, 0.1 + 0.25 * i))) for i, (nm, az) in enumerate(BR)}, 'stole': P(rot=(-amp * 0.7 * sn(t * f, 0.1) - out * 0.6, amp * 0.5 * sn(t * f), 0)), 'tag': P(rot=(3 * amp * sn(t * f, 0.0), 2.4 * amp * sn(t * f, 0.3), 0))}
    def notes(t, s=1.0, rise=0.0, spin=1.0):
        return {nm: P(loc=(0, 0, 0.14 * sn(t, k / 3) + rise * (1, 0.6, 1.4)[k]), rot=(0, 0, (72, -72, 72)[k] * spin * t), s=s) for k, nm in enumerate(('spA', 'spB', 'spC'))}
    def babies(t, hop=0.03, f=2):
        return {'b%d' % i: P(loc=(0, 0, hop * abs(sn(t * f / 2, i * 0.21))), rot=(4 * sn(t * f, i * 0.3), 7 * sn(t, i * 0.37), 0), s=(1 - 0.05 * sn(t * f, i * 0.2), 1 - 0.05 * sn(t * f, i * 0.2), 1 + 0.07 * sn(t * f, i * 0.2))) for i in range(4)}

    def idle(t):                                                               # rehearsal: oom, pah, and the soprano a little after
        b = sn(t); o0 = 0.55 * bump(t, 0.0, 0.10, 0.24) + 0.55 * bump(t, 0.50, 0.60, 0.74); o1 = 0.55 * bump(t, 0.22, 0.32, 0.48) + 0.55 * bump(t, 0.70, 0.80, 0.98); o2 = 0.9 * bump(t, 0.36, 0.44, 0.66)
        p = {'body': P(rot=(1.0 * sn(t, 0.1), 2.6 * b, 0), s=(1, 1, 1 + 0.010 * sn(t * 2))), 'chest': P(rot=(1.4 * sn(t * 2, 0.1), 2.4 * sn(t, -0.06), 0), s=(1 + 0.014 * sn(t * 2), 1 + 0.02 * sn(t * 2), 1)), 'n2a': P(rot=(3 * sn(t, 0.2), 6 * sn(t, -0.1), 0)), 'n2b': P(rot=(4 * sn(t * 2, 0.1) - 6 * o2, 8 * sn(t, -0.2), 0), s=(1 - 0.04 * o2, 1 - 0.04 * o2, 1 + 0.10 * o2)),
             'armL': P(rot=(2 * sn(t * 2), 0, 0)), 'foreL': P(rot=(3 * sn(t, 0.2), 0, 0)), 'book': P(rot=(3 * sn(t, 0.3), 0, 0)), 'armR': P(rot=(-5 * sn(t * 2, 0.1), 5 * sn(t * 2, 0.35), 0)), 'foreR': P(rot=(-13 * sn(t * 2, 0.05), 0, 12 * sn(t * 2, 0.30))), 'handR': P(rot=(-12 * sn(t * 2, -0.04), 0, 10 * sn(t * 2, 0.22))), 'slvL': P(rot=(5 * sn(t * 2, -0.1), 0, 0)), 'slvR': P(rot=(10 * sn(t * 2, -0.12), 0, 0)), 'wick': P(s=(1, 1, 1 + 0.14 * sn(t * 5)))}
        return merge(p, sing(0, o0 - 0.45 * (1 - min(1, o0 * 2)), (0, 3 * sn(t, 0.05), 0)), sing(1, o1 - 0.40 * (1 - min(1, o1 * 2)), (0, 4 * sn(t, 0.12), 0)), sing(2, o2 - 0.5 * (1 - min(1, o2 * 2)), (0, 3 * sn(t, 0.0), 0)), cloth(2.0)(t), babies(t), notes(t))

    def move(t):                                                               # a shuffle in step, gown first, heads after
        s1 = sn(t * 2); g = sn(t)
        p = {'body': P(loc=(0.03 * g, 0, 0.035 * abs(sn(t, 0.25))), rot=(7 + 1.5 * s1, 6 * g, 8 * g)), 'chest': P(rot=(-3 + 2 * sn(t * 2, -0.1), -3 * g, -8 * g)), 'n2a': P(rot=(-4 + 6 * sn(t * 2, -0.12), 7 * sn(t, -0.1), 0)), 'n2b': P(rot=(-3 + 9 * sn(t * 2, -0.22), 9 * sn(t, -0.2), 0)),
             'armL': P(rot=(6 * g, 0, 0)), 'foreL': P(rot=(-4 * g, 0, 0)), 'book': P(rot=(5 * s1, 0, 0)), 'armR': P(rot=(-12 * g, 0, 0)), 'foreR': P(rot=(-10 * sn(t, 0.1), 0, 0)), 'handR': P(rot=(-8 * s1, 0, 0)), 'slvL': P(rot=(14 * sn(t * 2, -0.15), 0, 0)), 'slvR': P(rot=(18 * sn(t * 2, -0.15), 0, 0)), 'wick': P(rot=(-24, 0, 0), s=(1, 1, 1 + 0.2 * s1))}
        return merge(p, sing(0, -0.55 + 0.45 * s1, (-3 + 5 * sn(t * 2, -0.1), 6 * sn(t, -0.08), 0)), sing(1, -0.5 - 0.4 * s1, (-3 + 6 * sn(t * 2, -0.16), 7 * sn(t, -0.14), 0)), sing(2, 0.2 + 0.4 * s1, (0, 6 * sn(t, -0.25), 0)), cloth(7, 2, 3)(t), babies(t, 0.16, 2), notes(t, 1, 0, 1.0))

    def attack(t):                                                             # breath in, and one loud wrong chord
        w = seg(t, 0.0, 0.28) * (1 - seg(t, 0.32, 0.44)); k = seg(t, 0.32, 0.44) * (1 - seg(t, 0.66, 1.0)); j = bump(t, 0.38, 0.46, 0.68); sh = sn(t * 14) * k
        p = {'body': P(loc=(0, 0.06 * w - 0.20 * k, 0), rot=(-9 * w + 15 * k, 0, 0), s=(1 - 0.03 * w + 0.03 * j, 1 - 0.03 * w + 0.03 * j, 1 + 0.06 * w - 0.05 * j)), 'chest': P(rot=(-10 * w + 11 * k, 0, 0), s=(1 + 0.09 * w - 0.03 * j, 1 + 0.12 * w - 0.03 * j, 1 + 0.02 * w)), 'n2a': P(rot=(-20 * w + 24 * k, 0, 0)), 'n2b': P(rot=(-24 * w + 30 * k, 3 * sh, 0), s=(1, 1, 1 - 0.10 * w + 0.16 * k)),
             'armL': P(rot=(12 * w + 4 * k, 20 * k, 0)), 'foreL': P(rot=(10 * w + 6 * k, 0, 26 * k)), 'book': P(rot=(-6 * w + 14 * k, 0, 0)), 'armR': P(rot=(-60 * w + 16 * k, 20 * w, 0)), 'foreR': P(rot=(-50 * w + 40 * k, 0, 0)), 'handR': P(rot=(-30 * w + 52 * k, 0, 0)), 'slvR': P(rot=(20 * w - 26 * k, 0, 0)), 'slvL': P(rot=(12 * w - 16 * k, 0, 0)), 'wick': P(s=1 + 0.5 * k)}
        return merge(p, sing(0, -0.95 * w + 1.35 * k, (-8 * w + 10 * k, -6 * k + sh, 0)), sing(1, -0.95 * w + 1.35 * k, (-8 * w + 10 * k, 8 * k - sh, 0)), sing(2, -0.95 * w + 1.4 * k, (-6 * w + 6 * k, sh * 2, 0)), {nm: v for nm, v in cloth(0, 1, -6 * w + 15 * j)(t).items()}, {'b%d' % i: P(loc=(0, 0, 0.16 * bump(t, 0.40 + 0.015 * i, 0.52 + 0.015 * i, 0.70 + 0.015 * i)), s=(1 + 0.1 * w, 1 + 0.1 * w, 1 - 0.16 * w)) for i in range(4)}, notes(0, 1 - 0.25 * w + 0.45 * j, 0.10 * j, 0))

    def hit(t):
        k = bump(t, 0.0, 0.22, 1.0); r = sn(t * 3) * (1 - t)
        p = {'body': P(loc=(0, 0.12 * k, 0), rot=(-10 * k, 4 * r, 5 * k), s=(1 + 0.04 * k, 1 + 0.04 * k, 1 - 0.06 * k)), 'chest': P(rot=(-8 * k, 0, 0)), 'n2a': P(rot=(-18 * k, 10 * r, 0)), 'n2b': P(rot=(-26 * k, 14 * r, 0)), 'armL': P(rot=(12 * k, 14 * k, 0)), 'armR': P(rot=(-18 * k, 14 * k, 0)), 'book': P(rot=(-6 * k, 0, 10 * r)), 'slvL': P(rot=(20 * k, 0, 0)), 'slvR': P(rot=(20 * k, 0, 0)), 'e0': P(loc=(0, 0, 0.02 * k)), 'e1': P(loc=(0, 0, 0.02 * k))}
        return merge(p, sing(0, -0.9 * k, (-14 * k, -10 * k, 0)), sing(1, 0.6 * k, (-10 * k, 14 * k, 8 * k)), sing(2, 0.9 * k, (-12 * k, 10 * r, 0)), cloth(0, 1, 9 * k)(t), {'b%d' % i: P(s=(1 + 0.12 * k, 1 + 0.12 * k, 1 - 0.2 * k)) for i in range(4)}, notes(0, 1, 0.12 * k, 0))

    def cast(t):                                                               # Harmony
        v = sn(t * 6); q = sn(t)
        p = {'body': P(loc=(0, 0, 0), rot=(-1 + 1.0 * q, 3 * q, 0), s=(1, 1, 1.02 + 0.008 * v)), 'chest': P(rot=(-3, 2 * q, 0), s=(1.05 + 0.012 * v, 1.06 + 0.012 * v, 1.02)), 'n2a': P(rot=(-3 + 2 * q, 5 * sn(t, 0.2), 0)), 'n2b': P(rot=(-1, 6 * sn(t, 0.1), 0), s=(0.95, 0.95, 1.16 + 0.03 * v)),
             'armL': P(rot=(8 + 4 * q, 10, 0)), 'foreL': P(rot=(4, 0, 10)), 'book': P(rot=(-2 + 4 * q, 0, 0)), 'armR': P(rot=(-52 + 10 * sn(t * 2), 14, 0)), 'foreR': P(rot=(-26 + 18 * sn(t * 2, 0.1), 0, 14 * sn(t * 2, 0.3))), 'handR': P(rot=(-10 + 20 * sn(t * 2, 0.0), 0, 0)), 'slvR': P(rot=(24 + 12 * sn(t * 2, -0.1), 0, 0)), 'slvL': P(rot=(14 + 6 * sn(t * 2), 0, 0)), 'wick': P(s=1.4 + 0.2 * v)}
        return merge(p, sing(0, 1.05 + 0.12 * v, (1, -5 + 3 * q, 0)), sing(1, 1.05 - 0.12 * v, (1, 6 + 3 * q, 0)), sing(2, 1.15 + 0.15 * v, (2, 3 * q, 0)), cloth(4, 2, 7)(t), babies(t, 0.14, 4), notes(t, 1.35, 0.16, 1.0))

    def rage(t):
        v = sn(t * 5)
        return merge(idle(t), {'body': P(rot=(3, 2.0 * v, 0)), 'n2b': P(rot=(0, 8 * v, 0)), 'armR': P(rot=(-20 + 14 * sn(t * 3), 0, 0)), 'wick': P(s=1.3)}, sing(0, 0.6 + 0.3 * v), sing(1, 0.6 - 0.3 * v), sing(2, 0.6 + 0.4 * v), cloth(3, 5, 5)(t))

    def death(t):                                                              # the bass goes flat, the alto follows, and the soprano will not let go of the note
        g = bump(t, 0.0, 0.08, 0.22); a0 = seg(t, 0.14, 0.42); a1 = seg(t, 0.24, 0.54); a = seg(t, 0.18, 0.60); hold = seg(t, 0.05, 0.16) * (1 - seg(t, 0.62, 0.74)); a2 = seg(t, 0.66, 0.84); j = bump(t, 0.56, 0.62, 0.74); j2 = bump(t, 0.83, 0.88, 0.96); up = seg(t, 0.08, 0.95); out = seg(t, 0.40, 0.75)
        p = {'body': P(loc=(0, 0.03 * a, -0.14 * a), rot=(-6 * g + 3 * a, 0, 6 * a), s=(1 + 0.20 * a + 0.04 * j, 1 + 0.20 * a + 0.04 * j, 1 - 0.52 * a - 0.04 * j)), 'chest': P(rot=(-10 * g + 5 * a, 0, 0), s=(1, 1, 1 + 0.35 * a)),
             'n2a': P(rot=(-14 * g + 12 * a - 6 * a2, 6 * sn(t * 4) * hold + 34 * a2, 0)), 'n2b': P(rot=(-14 * g - 8 * hold + 20 * a2, 8 * sn(t * 4, 0.1) * hold + 74 * a2, 0), s=(1, 1, 1 + 0.35 * hold)),
             'armL': P(rot=(-30 * g + 24 * a, 14 * a, 0)), 'foreL': P(rot=(-10 * g + 20 * a, 0, 0)), 'handL': P(rot=(16 * a, 0, 0)), 'book': P(loc=(-0.05 * a, -0.16 * a, 0), rot=(20 * a, 0, 14 * a)), 'armR': P(rot=(-50 * g + 30 * a, -10 * a, 0)), 'foreR': P(rot=(-30 * g + 34 * a, 0, 0)), 'handR': P(rot=(40 * a, 0, 0)), 'wick': P(s=max(0.03, 1 + 0.6 * g - out)),
             'spA': P(loc=(0, 0, 0.9 * up), rot=(0, 0, 90 * up), s=max(0.01, (1 + 0.6 * g) * (1 - seg(t, 0.6, 1.0)))), 'spB': P(loc=(0, 0, 0.6 * up), rot=(0, 0, -70 * up), s=max(0.01, (1 + 0.6 * g) * (1 - seg(t, 0.5, 0.95)))), 'spC': P(loc=(0, 0, 1.2 * up), rot=(0, 0, 60 * up), s=max(0.01, (1 + 0.6 * g) * (1 - seg(t, 0.65, 1.0))))}
        def head(i, x, tilt, flat):                                            # each lets its air out as it lands
            q = sing(i, 1.2 * g - 0.95 * x, tilt); q['g%d' % i][6:9] = [max(0.03, (1 + 0.3 * g) * (1 - x))] * 3; q['f%d' % i][6:9] = [1 + 0.03 * g - 0.10 * x] * 3; q['p%d' % i][6:9] = [max(0.05, 1 + 0.5 * bump(x, 0, 0.4, 1) - 0.85 * x)] * 3
            hs = q['h%d' % i]; hs[6] *= 1 + 0.10 * x; hs[7] *= 1 + 0.10 * x; hs[8] *= 1 - flat * x; return q
        out_ = merge(p, head(0, a0, (18 * a0, -30 * a0, 0), 0.28), head(1, a1, (22 * a1, 34 * a1, 0), 0.26), head(2, a2, (-10 * hold, 0, 0), 0.22), {'h2': P(rot=(0, 5 * sn(t * 9) * hold, 0), s=1 + 0.06 * hold), 'j2': P(rot=(12 * hold, 0, 0)), 'g2': P(s=1 + 0.35 * hold)}, cloth(0, 1, 6 * g + 20 * a + 4 * j)(t),
                     {'b%d' % i: P(loc=(dirz(az).x * 0.22 * a, dirz(az).y * 0.22 * a, 0.18 * bump(t, 0.56 + 0.02 * i, 0.64 + 0.02 * i, 0.73 + 0.02 * i) + 0.08 * j2), s=(1, 1, 1 - 0.12 * a)) for i, (az, r, s) in enumerate(BABY)})
        return out_

    m.clip('idle', 3.6, idle, True); m.clip('move', 1.0, move, True); m.clip('attack', 0.70, attack, False); m.clip('hit', 0.36, hit, False)
    m.clip('death', 2.4, death, False); m.clip('cast', 1.8, cast, True); m.clip('rage', 1.2, rage, True)


if __name__ == "__main__":
    import monlib
    monlib.run()
