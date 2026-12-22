"""The Lost & Found's own two mid bosses (see monsters.py): The Odd Sock and The Heap of Unclaimed Things.
Madam Claimtag, who keeps them both, lives in mon_bosses_b.py. Second-edition kit (monlib_b.py)."""
import math, random
from monlib_b import *
from monlib_b import _wm, _eul, _frame, _resample
from monlib import _rotm, _align
from monlib_d import FONT, scatter2

FONT = dict(FONT, **{'2': [(0, 1.5, 1, 1.5), (1, 1.5, 1, .8), (1, .8, 0, .7), (0, .7, 0, 0), (0, 0, 1, 0)], '?': [(0, 1.5, 1, 1.5), (1, 1.5, 1, .8), (1, .8, .5, .7), (.5, .7, .5, .45), (.5, .1, .5, 0)]})
CREAM = C('#f6ecd4'); INK = C('#241c2c'); MANILA = C('#f0cd85')


# ------------------------------------------------------------------ helpers
def raw(m, v, f, col, bone, mat, thr=60, **kw):
    """A piece straight from vertices and faces, wound as given. kw: vc, w, fk ..."""
    pc = dict(v=[V(p) for p in v], f=[list(q) for q in f], col=col, bone=bone, mat=mat, fuse=None, thr=thr, tint=m.tint, aok=kw.pop('aok', m.aok), **kw)
    m.pieces.append(pc)
    return pc


def words(m, F, s, h, col, bone, mat='srfw_paper', th=None, gap=0.34, lift=0.012):
    """Stroke letters painted on a board: F(x, z, out) -> world point, read left to right along +x."""
    u = h / 1.5; th = th or h * 0.18; adv = (1 + gap) * u; x0 = -(len(s) * adv - gap * u) / 2; vs, fs = [], []
    for ch in s:
        for ax, az, bx, bz in FONT.get(ch, ()):
            a = Vector((x0 + ax * u, az * u)); b_ = Vector((x0 + bx * u, bz * u)); d = (b_ - a).normalized(); n = Vector((-d.y, d.x)) * th / 2; d = d * th / 2; o = len(vs)
            vs += [F(q.x, q.y, lift) for q in (a - d - n, b_ + d - n, b_ + d + n, a - d + n)]; fs.append((o, o + 1, o + 2, o + 3))
        x0 += adv
    if (vs[1] - vs[0]).cross(vs[2] - vs[0]).dot(F(0, 0, 1) - F(0, 0, 0)) < 0:
        fs = [q[::-1] for q in fs]
    return raw(m, vs, fs, col, bone, mat, 30, aok=0.3)


def chainw(keys):
    """Weights along a chain: [(s, bone), ...] -> fn(s) -> {bone: w}, blended smoothly between neighbours."""
    def fn(s):
        if s <= keys[0][0]:
            return {keys[0][1]: 1.0}
        for (a, x), (b_, y) in zip(keys, keys[1:]):
            if s <= b_:
                k = ease((s - a) / (b_ - a)); return {x: 1.0} if x == y or k < 0.01 else {y: 1.0} if k > 0.99 else {x: 1 - k, y: k}
        return {keys[-1][1]: 1.0}
    return fn


def knit(m, pts, rad, wales, rows, colf, wf, mat='srfw_cloth', x0=(1, 0, 0), relief=0.02, shape=None, open0=None, vee=0.36, sub=16):
    """A knitted tube along pts: every row of stitches is two rings of the mesh and every wale two columns, so the stripes
    fall on rows and the V of the stitch shows in the shape and in the paint. colf(row, s, a) -> colour, wf(s) -> weights,
    shape(s, a, x, y) -> (x, y) bends the section. Angle 90 is the side T x X: the back of an upright sock, the top of a
    level one. The far end closes if its radius is small; open0 = colour of a floor laid a little way inside the near end."""
    P_ = [V(p) for p in pts]; fine, rf = [], []
    for i in range(len(P_) - 1):
        p0, p1, p2, p3 = P_[max(0, i - 1)], P_[i], P_[i + 1], P_[min(len(P_) - 1, i + 2)]
        r0, r1, r2, r3 = rad[max(0, i - 1)], rad[i], rad[i + 1], rad[min(len(P_) - 1, i + 2)]
        for k in range(sub + (i == len(P_) - 2)):
            t = k / sub; cr = lambda a, b_, c, d: 0.5 * ((2 * b_) + (c - a) * t + (2 * a - 5 * b_ + 4 * c - d) * t * t + (-a + 3 * b_ - 3 * c + d) * t ** 3)
            fine.append(cr(p0, p1, p2, p3)); rf.append(max(0.004, cr(r0, r1, r2, r3)))
    L = [0.0]
    for a, b_ in zip(fine, fine[1:]):
        L.append(L[-1] + (b_ - a).length)
    tot = L[-1]; n = 2 * wales; NR = 2 * rows + 1; h = tot / rows

    def at(d):
        d = max(0.0, min(tot, d)); i = min(len(L) - 2, max(0, next((j for j in range(len(L) - 1) if L[j + 1] >= d), len(L) - 2))); k = (d - L[i]) / max(1e-9, L[i + 1] - L[i])
        T = (fine[min(i + 2, len(fine) - 1)] - fine[max(i - 1, 0)]).normalized()
        return fine[i].lerp(fine[i + 1], k), rf[i] + (rf[i + 1] - rf[i]) * k, T
    v, f, vc, w = [], [], [], []; X = V(x0); mean = sum(rf) / len(rf)
    for j in range(NR):
        s = j / (NR - 1); row = min(rows - 1, j // 2); c, r, T = at(s * tot); X = (X - T * X.dot(T)).normalized(); Y = T.cross(X); crest = j % 2
        fade = min(1.0, r / (mean * 0.5)); ww = wf(s)
        for k in range(n):
            a = math.tau * k / n; odd = k % 2; rr = r + relief * fade * (1.0 if crest and not odd else -0.55 if odd else -0.25)
            x, y = rr * math.cos(a), rr * math.sin(a)
            if shape:
                x, y = shape(s, a, x, y)
            v.append(c + X * x + Y * y + T * (h * vee * fade * (0.5 if odd else -0.5) * (0 if j in (0, NR - 1) else 1)))
            base = colf(row, s, a); q = (1.14 if crest else 0.72) * (0.74 if odd else 1.06); vc.append(tuple(min(1.0, z * q) for z in base)); w.append(ww)
    for j in range(NR - 1):
        for k in range(n):
            f.append((j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k))
    i1 = len(v); c, r, T = at(tot); v.append(c + T * r * 0.4); vc.append(vc[-1]); w.append(wf(1.0))
    f += [((NR - 1) * n + k, (NR - 1) * n + (k + 1) % n, i1) for k in range(n)]
    pc = raw(m, v, f, colf(0, 0, 0), next(iter(wf(0))), mat, 180, vc=vc, w=w)
    if open0 is not None:                # the hem turns in, and there is a dark inside
        c, r, T = at(tot * 0.0); c2, r2, _ = at(h * 1.2); X = V(x0); X = (X - T * X.dot(T)).normalized(); Y = T.cross(X)
        q = [c + (X * math.cos(math.tau * k / n) + Y * math.sin(math.tau * k / n)) * r * (0.99) for k in range(n)] + [c2 + (X * math.cos(math.tau * k / n) + Y * math.sin(math.tau * k / n)) * r2 * 0.86 for k in range(n)] + [c2 + T * r * 0.3]
        g = [(k, n + k, n + (k + 1) % n, (k + 1) % n) for k in range(n)] + [(n + k, 2 * n, n + (k + 1) % n) for k in range(n)]
        raw(m, q, g, open0, next(iter(wf(0))), mat, 180, w=[wf(0)] * len(q), vc=[mix(colf(0, 0, 0), open0, 0.4)] * n + [open0] * (n + 1))
    return pc


def peg(m, c, rot, s, bone, wood=C('#d9a860')):
    """A wooden clothes peg, jaws along local -Z."""
    F = Fr(c, rot)
    for sg in (1, -1):
        m.bx(F.p(sg * 0.055 * s, 0, 0), (0.075 * s, 0.13 * s, 0.86 * s), mix(wood, C('#a86c34'), 0.25 if sg > 0 else 0.0), bone, rot=(F.R @ Euler((0, rad(sg * -5), 0)).to_matrix()), bevel=0.016 * s, mat='srfw_timber', edge=1.35)
    m.torus(F.p(0, 0, -0.08 * s), 0.105 * s, 0.028 * s, C('#a9b2bd'), bone, rot=F.R @ Euler((rad(90), 0, 0)).to_matrix(), mat='gloss', n=8, m=4)


def button(m, c, d, r, col, bone, holes=4, glow=None, up=(0, 0, 1), dish=0.62, cross=True, rim=None):
    """A sewn-on button: raised rim, dished middle, holes, and the thread that holds it, which glows."""
    c = V(c); d = V(d).normalized(); F = _frame(d, up); t = r * 0.24; q = lambda x, y, z: c + F @ V((x * r, y * r, z))
    m.lathe([(0, -t * 0.5), (r * 0.94, -t * 0.5), (r, 0), (r * 0.96, t * 0.7), (r * 0.82, t), (r * dish, t * 0.35), (0, t * 0.25)], col, bone, base=c, axis=d, n=20, mat='gloss', thr=40)
    if rim:
        m.torus(c + d * t * 0.85, r * 0.86, r * 0.045, rim, bone, rot=F, mat='gloss', n=20, m=4)
    hs = [(-.2, .2), (.2, .2), (.2, -.2), (-.2, -.2)] if holes == 4 else [(-.22, 0), (.22, 0)]
    for x, y in hs:
        m.lathe([(r * 0.115, 0), (r * 0.115, 0.012), (0, 0.012)], INK, bone, base=q(x, y, t * 0.3), axis=d, n=8, mat='gloss', thr=30)
    if glow:
        for a, b_ in (((hs[0], hs[2]), (hs[1], hs[3])) if holes == 4 and cross else ((hs[0], hs[1]), (hs[2], hs[3])) if holes == 4 else ((hs[0], hs[1]),)):
            m.tube([q(a[0], a[1], t * 0.3), q((a[0] + b_[0]) / 2, (a[1] + b_[1]) / 2, t * 0.95), q(b_[0], b_[1], t * 0.3)], [r * 0.08, r * 0.125, r * 0.08], glow, bone, fuse=None, mat='glow', n=5, sub=2)


def bolt(m, a, b_, r, col, bone, k=5, amp=0.12, seed=1):
    """A crackle of static: a jagged glowing line."""
    a, b_ = V(a), V(b_); rnd = random.Random(seed); d = (b_ - a).normalized(); s1 = d.orthogonal().normalized(); s2 = d.cross(s1); pts = [a]
    for i in range(1, k):
        pts.append(a.lerp(b_, i / k) + (s1 * rnd.uniform(-1, 1) + s2 * rnd.uniform(-1, 1)).normalized() * amp * (1 if i % 2 else -1))
    pts.append(b_)
    for p, q in zip(pts, pts[1:]):
        m.cone(p, q, r, r * 0.7, col, bone, n=4, mat='glow')


def bigtag(m, top, bone, d, w, h, lines, col=MANILA, string=0.2, side=(1, 0, 0), ink=INK):
    """A big manila claim tag that hangs from top and faces d; lines = [(text, height, z from the middle, colour)]."""
    top = V(top); d = V(d).normalized(); X = V(side); X = (X - d * X.dot(d)).normalized(); Z = d.cross(X) * -1; Z = Z if Z.z > 0 else -Z
    c = top - Z * (string + h / 2); F = lambda x, z, o=0.0: c + X * x + Z * z + d * o; k = w * 0.26; th = 0.045
    m.rope([top, F(0.02, h / 2 + string * 0.4), F(0, h / 2 - 0.07)], 0.02, CREAM, bone, n=4)
    m.fin([F(-w / 2, -h / 2), F(w / 2, -h / 2), F(w / 2, h / 2 - k), F(w / 2 - k, h / 2), F(-w / 2 + k, h / 2), F(-w / 2, h / 2 - k)], th, col, bone, mat='srfw_paper')
    m.torus(F(0, h / 2 - 0.09, th * 0.5), 0.05, 0.02, RED, bone, rot=_frame(d, (0, 0, 1)), mat='srfw_paper', n=10, m=4)
    for s, sz, z, cc in lines:
        words(m, lambda x, z_, o, z=z: F(x, z + z_, th * 0.5 + o), s, sz, cc or ink, bone)
    return F


# ------------------------------------------------------------------ boss_odd_sock
# Half of a pair. Somebody lost it in the year of the First Sale, the other one was found, and nobody told it. It rises
# out of its own unravelling hem like a hand is still in it (nobody has checked), looks down at you with two buttons that
# never matched, and opens a mouth with nothing in it but dark. Far back in the dark there are two small eyes. The strays
# that circle it are all singles too.
@model('boss_odd_sock', tris=27900, size=5.0)
def boss_odd_sock(m):
    b(m)
    ROSE = C('#e23a62'); ROSED = C('#8f1d44'); WOOL = C('#fbf0d8'); TEAL = C('#1f9a9c'); MUST = C('#f5b22e'); NAVY = C('#34448f'); LILAC = C('#a884dc'); DARK = C('#0d0714'); GHOST = C('#66f0ff'); PALE = C('#a9eef2'); PINK = C('#ff9fb4'); LINT = C('#b9b2c8')
    m.alias = {'srfw_canvas': 'srfw_cloth', 'srfw_paper': 'srfw_cloth'}
    m.ao = 0.5; m.cool = 0.14; up = 0.56; O = lambda x, y, z: V((x, y, z + up))
    # ---- skeleton
    m.bone('body', O(0, 0.38, 1.75)); m.bone('cuff', O(0, 0.32, 1.45), 'body'); m.bone('hem', O(0, 0.2, 0.75), 'cuff'); m.bone('chest', O(0, 0.5, 2.4), 'body'); m.bone('neck', O(0, 0.45, 3.0), 'chest'); m.bone('head', O(0, 0.1, 3.5), 'neck'); m.bone('jaw', O(0, 0.05, 3.32), 'head')
    m.bone('btnL', O(0.42, -1.24, 4.38), 'head'); m.bone('btnR', O(-0.40, -1.32, 4.24), 'head'); m.bone('tag', O(0.05, -0.40, 2.18), 'chest'); m.bone('peg', O(0.12, 0.62, 4.0), 'head')
    SH = {'L': O(0.52, 0.42, 2.52), 'R': O(-0.52, 0.42, 2.44)}; EL = {'L': O(1.28, 0.16, 2.20), 'R': O(-1.22, 0.2, 1.94)}; WR = {'L': O(1.62, -0.52, 2.62), 'R': O(-1.52, -0.42, 1.80)}
    HD = {'L': O(1.52, -1.35, 2.86), 'R': O(-1.40, -1.28, 1.92)}
    for k in 'LR':
        m.bone('arm' + k, SH[k], 'chest'); m.bone('fore' + k, EL[k], 'arm' + k); m.bone('hand' + k, WR[k], 'fore' + k); m.bone('nip' + k, WR[k] + V((0, -0.1, -0.08)), 'hand' + k)
    ctr = O(0, 0.2, 1.35); m.bone('orb', ctr); m.bone('zap', O(0, 0.0, 2.4), 'body')
    for i in range(4):
        a = math.tau * i / 4 + 0.6; m.bone('tn%d' % i, O(0.7 * math.cos(a), 0.12 + 0.6 * math.sin(a), 0.42), 'hem')

    # ---- the sock itself
    pts = [O(0, 0.10, 0.28), O(0, 0.20, 0.72), O(0, 0.34, 1.35), O(0, 0.48, 2.05), O(0, 0.52, 2.70), O(0, 0.28, 3.30), O(0, -0.28, 3.62), O(0, -0.92, 3.58), O(0, -1.42, 3.28), O(0, -1.70, 2.99), O(0, -1.79, 2.89)]
    rr = [1.02, 0.90, 0.72, 0.68, 0.70, 0.78, 0.84, 0.82, 0.68, 0.40, 0.06]
    wales, rows = 26, 46; BW = chainw([(0.0, 'hem'), (0.10, 'hem'), (0.24, 'cuff'), (0.36, 'body'), (0.47, 'chest'), (0.58, 'neck'), (0.68, 'head')])

    def shape(s, a, x, y):
        k = sstep(np.array([s]), 0.62, 0.72)[0]; hb = math.exp(-((s - 0.585) / 0.055) ** 2) * max(0.0, math.sin(a)) ** 1.6        # the heel at the back of the head
        y += 0.26 * hb
        if y < 0:
            y *= 1 - 0.80 * k
        return x * (1 + 0.10 * k + 0.05 * hb), y

    def scol(row, s, a):
        sa = math.sin(a)
        if row < 7:                                                                    # ribbed cuff
            c = MUST if row in (2, 3, 6) else WOOL
        else:
            c = ROSE if (row - 7) % 6 < 3 else WOOL
        d = math.hypot((s - 0.585) / 0.085, (a - math.pi / 2) / 1.15)
        if d < 1:
            c = TEAL if d < 0.86 else dark(TEAL, 0.6)
        if s > 0.845:
            c = TEAL if row > 39 else dark(TEAL, 0.6)
        if s > 0.655 and sa < -0.12:
            c = mix(PINK, ROSED, 0.35) if sa > -0.45 else mix(DARK, ROSED, 0.10)
        return mix(c, PALE, 0.85 * max(0, 1 - s / 0.22) ** 1.1) if s < 0.22 else c
    knit(m, pts, rr, wales, rows, scol, BW, relief=0.034, shape=shape, open0=C('#1c3a52'))
    # lower jaw
    jp = [O(0, 0.36, 3.02), O(0, -0.10, 3.08), O(0, -0.58, 2.92), O(0, -0.96, 2.62), O(0, -1.18, 2.36), O(0, -1.26, 2.25)]
    JW = chainw([(0.0, 'neck'), (0.10, 'neck'), (0.34, 'jaw')])

    def jshape(s, a, x, y):
        return x * 1.06, y * (0.18 if y > 0 else 0.72)

    def jcol(row, s, a):
        sa = math.sin(a)
        if sa > 0.12:
            return mix(PINK, ROSED, 0.35) if sa < 0.45 else mix(DARK, ROSED, 0.12)
        return (TEAL if row > 14 else dark(TEAL, 0.6)) if row > 13 else ROSE if row % 6 < 3 else WOOL
    knit(m, jp, [0.62, 0.70, 0.70, 0.60, 0.36, 0.05], 20, 18, jcol, JW, relief=0.03, shape=jshape)
    m.ball(O(0, -0.04, 3.32), (0.60, 0.34, 0.32), DARK, 'head', mat='srfw_cloth', sub=2)
    for sx, r in ((0.17, 0.085), (-0.13, 0.066)):                                                    # it has always been in there
        m.ball(O(sx, -0.66, 3.07 + 0.03 * (sx > 0)), r, C('#ffd84a'), 'head', mat='glow', sub=1)
    # somebody sewed the mouth shut once
    for i, x in enumerate((-0.52, -0.2, 0.14, 0.5)):
        y = -1.50 + 0.5 * abs(x) ** 1.7; L = (0.34, 0.2, 0.42, 0.26)[i]
        m.rope([O(x, y + 0.02, 3.02), O(x + 0.03, y + 0.02, 2.88), O(x - 0.02, y + 0.06, 2.86 - L)], 0.024, CREAM, 'head', n=4, sub=2)

    # ---- the buttons: a coat's and a cardigan's
    e0 = m.bones['btnL'][0]; button(m, e0, (0.14, -0.90, 0.36), 0.47, C('#ffcf3c'), 'btnL', 4, GHOST, rim=C('#c97f18'))
    e1 = m.bones['btnR'][0] + V((0, -0.05, -0.04)); button(m, e1, (-0.22, -0.92, 0.26), 0.34, C('#3f66e0'), 'btnR', 2, GHOST, rim=C('#9fc0ff'), up=(0.5, 0, 1))
    m.rope([O(-0.34, -0.84, 4.28), O(-0.36, -1.04, 4.36), m.bones['btnR'][0] + V((0, -0.02, 0.0))], 0.026, CREAM, 'head', n=4)
    m.rope([O(-0.26, -0.90, 4.26), O(-0.50, -1.12, 4.20)], 0.02, CREAM, 'head', n=4)
    for sx, z, k in ((1, 4.98, 1.0), (-1, 4.76, 0.85)):                                              # eyebrows of grey yarn, as sad as they go
        m.rope([O(sx * 0.06, -1.12, z + 0.02), O(sx * 0.32, -1.20, z - 0.02), O(sx * 0.66 * k + sx * 0.05, -1.14, z - 0.20), O(sx * 0.92 * k + sx * 0.05, -1.02, z - 0.48)], [0.05, 0.085, 0.075, 0.03], C('#5b3f86'), 'head', n=6, sub=3)
    for p, L in ((e0 + V((0.12, -0.02, -0.40)), 0.52), (e0 + V((-0.10, -0.06, -0.41)), 0.30), (e1 + V((-0.04, 0.02, -0.27)), 0.40)):              # tears of yarn
        q = p + V((0.05 if p.x > 0 else -0.05, -0.10, -L)); m.tube([p, p.lerp(q, 0.5) + V((0, -0.03, 0)), q], [0.018, 0.022, 0.03], GHOST, 'head', fuse=None, mat='glow', n=5, sub=1); m.lathe([(0, -0.085), (0.055, -0.03), (0.045, 0.03), (0, 0.13)], GHOST, 'head', base=q, n=7, mat='glow', thr=180)
    # a peg nobody took off
    peg(m, m.bones['peg'][0] + V((0.03, 0.12, 0.42)), (-28, 14, 24), 1.15, 'peg')

    # ---- washing line, pegs and the claim tag
    ring = [O(0.80 * math.cos(a), 0.40 + 0.80 * math.sin(a), 2.74 + 0.20 * math.sin(a)) for a in [math.tau * i / 12 for i in range(13)]]
    m.rope(ring, 0.042, C('#e8dcb8'), 'chest', n=5, sub=2)
    for a, r in ((-150, 10), (-122, -8), (-34, 6), (10, -12), (150, 9)):
        p = O(0.83 * math.cos(rad(a)), 0.40 + 0.83 * math.sin(rad(a)), 2.66 + 0.20 * math.sin(rad(a))); peg(m, p + V((0, 0, 0.02)), (0, r, a + 90), 0.52, 'chest', C('#e8bd78') if r > 0 else C('#7fd0c0'))
    bigtag(m, m.bones['tag'][0], 'tag', (0.10, -1, 0.16), 0.74, 0.92, [('LOST', 0.20, 0.06, RED), ('1 OF 2', 0.135, -0.24, INK)], string=0.16)
    # darned
    m.sheet(lambda u, v: O(-0.60 + 0.02 * math.sin(v * 6), 0, 0) + V((-0.10 - 0.05 * math.sin(math.pi * u), 0.12 + 0.44 * u, 1.62 + 0.46 * v)), 5, 5, 0.03, NAVY, 'body', mat='srfw_cloth', vc=lambda u, v: NAVY if int(u * 5) % 2 == int(v * 5) % 2 else LILAC)

    # ---- unravelling
    rnd = random.Random(4)
    for i in range(12):
        a = math.tau * i / 12 + 0.1; j = min(range(4), key=lambda k: abs(math.remainder(a - (math.tau * k / 4 + 0.6), math.tau))); p = O(0.98 * math.cos(a), 0.10 + 0.98 * math.sin(a), 0.30); L = (0.44, 0.62, 0.34, 0.7)[i % 4]; w = rnd.uniform(-0.12, 0.12)
        q = [p, p + V((0.10 * math.cos(a) + w, 0.10 * math.sin(a), -L * 0.35)), p + V((-w, 0.03, -L * 0.7)), p + V((w * 0.6, 0.06 * math.sin(a), -L))]
        m.tube(q, [0.045, 0.04, 0.036, 0.02], (WOOL, ROSE, MUST)[i % 3], 'tn%d' % j, fuse=None, mat='srfw_cloth', n=5, sub=2)
        m.tube([q[2], q[3], q[3] + V((-w * 0.6, 0, -0.12))], [0.03, 0.05, 0.008], GHOST, 'tn%d' % j, fuse=None, mat='glow', n=5, sub=1)
    m.ball(O(0, 0.12, 0.62), (0.55, 0.55, 0.22), GHOST, 'hem', mat='lamp', sub=2)

    # ---- its hands are smaller socks with opinions
    def hand(k, c1, c2, toe, kind):
        sh, el, wr, hd = SH[k], EL[k], WR[k], HD[k]; sx = 1 if k == 'L' else -1; nm = lambda s: s + k; d = (hd - wr).normalized()
        W = chainw([(0.0, 'chest'), (0.10, 'arm' + k), (0.30, 'arm' + k), (0.42, 'fore' + k), (0.60, 'fore' + k), (0.70, 'hand' + k)])

        def col(row, s, a):
            if row > 19 or (row in (11, 12) and math.sin(a) < 0):
                return toe
            if s > 0.70 and math.sin(a) < -0.2:
                return DARK
            if kind == 'argyle':
                return c2 if (row + int(round(a / math.tau * 16))) % 8 < 3 else c1
            return c1 if row % 4 < 2 else c2

        def shp(s, a, x, y):
            q = sstep(np.array([s]), 0.64, 0.74)[0]; return x * (1 + 0.15 * q), y * (1 - 0.75 * q) if y < 0 else y
        x0 = (0, 1, 0) if abs((el - sh).normalized().y) < 0.9 else (1, 0, 0)
        # start side: chosen so that the back of the hand ends up on top
        T0 = (el - sh).normalized(); X = V((1, 0, 0)); path = [sh, sh.lerp(el, 0.55) + V((0, 0.03, 0.05)), el, el.lerp(wr, 0.6) + V((0, 0.02, -0.02)), wr, wr.lerp(hd, 0.45), wr.lerp(hd, 0.85), hd]
        T = d; want = (V((1, 0, 0)) - T * T.x).normalized(); fr = _resample(path, 0.02); tn = [(b_ - a).normalized() for a, b_ in zip(fr, fr[1:])]; X = want
        for t in reversed(tn):
            X = (X - t * X.dot(t)).normalized()
        knit(m, path, [0.20, 0.17, 0.19, 0.18, 0.24, 0.31, 0.25, 0.03], 9, 24, col, W, relief=0.018, shape=shp, x0=X)
        s_ = want; u_ = T.cross(s_); u_ = u_ if u_.z > 0 else -u_
        j0 = wr + d * 0.02 - u_ * 0.10; j1 = j0 + d * 0.62 - u_ * 0.22
        knit(m, [j0, j0.lerp(j1, 0.4), j0.lerp(j1, 0.8), j1], [0.22, 0.25, 0.20, 0.03], 7, 8, lambda row, s, a: DARK if math.sin(a) > 0.2 else toe if row > 5 else c1 if row % 4 < 2 else c2, lambda s: {'nip' + k: 1.0}, relief=0.015, x0=want, shape=lambda s, a, x, y: (x * 1.1, y * (0.2 if y > 0 else 0.75)))
        e = wr + d * 0.40 + u_ * 0.30
        if kind == 'argyle':                                                          # the cross one, one eye left
            button(m, e + s_ * 0.02, d * 0.8 + u_ * 0.6, 0.15, C('#ff7a3c'), 'hand' + k, 2, GHOST, up=s_ + u_); m.rope([e + s_ * -0.16 + u_ * 0.18, e + u_ * 0.12 + d * 0.06, e + s_ * 0.18 + u_ * 0.2], 0.03, INK, 'hand' + k, n=4)
        else:
            for q, r, c in ((0.13, 0.125, C('#ff5a7a')), (-0.13, 0.095, C('#f2f2f6'))):
                button(m, e + s_ * q, d * 0.8 + u_ * 0.6, r, c, 'hand' + k, 2, GHOST, up=s_ * 0.3 + u_)
            m.rope([e + s_ * -0.24 + u_ * 0.10, e + s_ * -0.1 + u_ * 0.19], 0.025, INK, 'hand' + k, n=4); m.rope([e + s_ * 0.1 + u_ * 0.22, e + s_ * 0.28 + u_ * 0.12], 0.025, INK, 'hand' + k, n=4)
    hand('L', NAVY, MUST, C('#ff7a3c'), 'stripe'); hand('R', C('#3aa05a'), C('#f0e0a8'), ROSE, 'argyle')

    # ---- the other singles
    ST = [(LILAC, WOOL, TEAL), (C('#46a86a'), C('#f7e08a'), ROSE), (C('#ff7a3c'), WOOL, NAVY), (NAVY, C('#8fd0ff'), MUST), (PINK, C('#c83a5a'), WOOL), (C('#e6e2ee'), C('#8a86a0'), C('#e84040'))]
    for i, (c1, c2, toe) in enumerate(ST):
        a = math.tau * i / 6; c = ctr + V((2.05 * math.cos(a), 1.95 * math.sin(a), 0.45 * math.sin(a * 2 + 0.7) + (0.25 if i % 2 else -0.15))); m.bone('o%d' % i, c, 'orb'); tg = V((-math.sin(a), math.cos(a), 0)); s = (1.0, 0.8, 1.1, 0.85, 1.0, 0.9)[i]; tilt = Matrix.Rotation(rad((14, -22, 30, -10, 40, -30)[i]), 3, V((math.cos(a), math.sin(a), 0)))
        q = lambda f_, z: c + tilt @ (tg * f_ + V((0, 0, z))) * s
        knit(m, [q(-0.08, 0.50), q(-0.05, 0.22), q(-0.02, -0.06), q(0.12, -0.27), q(0.36, -0.33), q(0.50, -0.33)], [0.17, 0.145, 0.15, 0.17, 0.14, 0.03], 6, 12, lambda row, s_, a_, c1=c1, c2=c2, toe=toe: toe if row > 9 or row < 1 or (row in (5, 6) and math.sin(a_) * 1 < -0.2) else (c1 if row % 3 else c2), lambda s_, i=i: {'o%d' % i: 1.0}, relief=0.012 * s, open0=DARK)
        m.tube([q(-0.08, 0.5), q(-0.20, 0.64), q(-0.38, 0.60)], [0.02, 0.018, 0.006], GHOST, 'o%d' % i, fuse=None, mat='glow', n=4, sub=2)
    # static: only there while it crackles
    for i, (p, q) in enumerate((((0.8, -0.2, 1.4), (1.7, -0.6, 2.2)), ((-0.8, 0.0, 1.2), (-1.7, -0.5, 1.7)), ((0.5, -0.7, 0.8), (0.0, -0.5, 1.9)), ((0.7, 0.9, 2.2), (0.5, 0.9, 3.4)), ((-0.8, 0.6, 2.6), (-1.0, -0.4, 3.6)), ((0.9, -0.9, 3.4), (1.2, -0.4, 2.6)))):
        bolt(m, O(*p), O(*q), 0.032, GHOST, 'zap', seed=i + 3, amp=0.15)

    _scale(m, 0.87); _tally(m)
    # ---- motion
    TINY = 0.001; OFF = {'zap': P(s=TINY)}

    def wave(t, amp, f=1, side=3.0):
        return {b_: R(amp * sn(t * f, -0.13 * i), side * sn(t * f, 0.25 - 0.13 * i), 0) for i, b_ in enumerate(('chest', 'neck', 'head'))} | {'cuff': R(-amp * 1.2 * sn(t * f, 0.1), -side * sn(t * f, 0.35), 0), 'hem': R(-amp * 1.8 * sn(t * f, 0.0), -side * 1.5 * sn(t * f, 0.25), 0)}

    def loose(t, f=2, a=9):
        return {'tn%d' % i: R(a * sn(t * f, 0.21 * i), a * sn(t * f, 0.21 * i + 0.3), 0) for i in range(4)} | {'tag': R(4 * sn(t * f, 0.2), 6 * sn(t * f, 0.05), 0), 'btnR': R(5 * sn(t * f, 0.3), 12 * sn(t * f, 0.1), 0), 'peg': R(3 * sn(t * f, 0.4), 0, 0)}

    def strays(t, f=2, turn=1, a=16):
        return {'orb': R(0, 0, 360 * turn * t)} | {'o%d' % i: T(0, 0, 0.12 * sn(t * f, i * 0.37), a * sn(t * f, i * 0.31), a * 0.7 * sn(t * f, i * 0.17 + 0.2), 0) for i in range(6)}

    def nip(t, a, b_, f=2):
        return {'nipL': R(a + b_ * max(0, sn(t * f)), 0, 0), 'nipR': R(a + b_ * max(0, sn(t * f, 0.4)), 0, 0)}

    def idle(t):                                           # it sighs, and its hands talk about you
        sob = bump(t, 0.60, 0.63, 0.67) + 0.7 * bump(t, 0.68, 0.71, 0.76); look = seg(t, 0.12, 0.2) - seg(t, 0.44, 0.52)
        return merge({'body': T(0, 0, 0.10 * sn(t * 2) + 0.07 * sob), 'head': R(15 - 6 * sob, 0, 14 * look), 'neck': R(4 - 3 * sob, 0, 6 * look), 'jaw': R(8 + 4 * sn(t * 2, 0.2) + 14 * sob, 0, 0),
                      'armL': R(4 * sn(t * 2, 0.1), -5 * sn(t * 2), 0), 'foreL': R(6 * sn(t * 2, 0.2), 0, -16 * look), 'handL': R(5 * sn(t * 3), 0, -20 * look), 'armR': R(5 * sn(t * 2, 0.6), 5 * sn(t * 2, 0.5), 0), 'foreR': R(6 * sn(t * 2, 0.7), 0, 14 * look), 'handR': R(-6 * look + 5 * sn(t * 3, 0.4), 0, 22 * look)},
                     wave(t, 3.0, 2), loose(t, 4, 9), strays(t, 3), nip(t, 0, 24, 6), OFF)

    def move(t):
        return merge({'body': T(0, 0, 0.12 * sn(t * 2), 16, 0, 0), 'chest': R(6), 'head': R(-9), 'jaw': R(10 + 5 * sn(t * 4)), 'cuff': R(8), 'hem': R(12), 'armL': R(-10 + 10 * sn(t * 2), 0, 0), 'armR': R(-10 + 10 * sn(t * 2, 0.5), 0, 0), 'foreL': R(8 * sn(t * 2, -0.1)), 'foreR': R(8 * sn(t * 2, 0.4))},
                     wave(t, 5.0, 2, 5.0), loose(t, 4, 14), strays(t, 4), nip(t, 4, 16, 4), OFF)

    def attack(t):                                         # rears back and swallows
        w = bump(t, 0.0, 0.13, 0.30); k = seg(t, 0.13, 0.34) * (1 - seg(t, 0.52, 1.0)); sn_ = bump(t, 0.13, 0.27, 0.42)
        return merge({'body': T(0, 0.22 * w - 0.85 * k, 0.16 * w - 0.35 * k, -10 * w + 26 * k), 'chest': R(-14 * w + 22 * k), 'neck': R(-16 * w + 16 * k), 'head': R(-20 * w + 4 * k), 'jaw': R(22 * w + 34 * sn_ - 8 * k * (1 - sn_)), 'cuff': R(10 * w - 26 * k), 'hem': R(8 * w - 24 * k),
                      'armL': R(-34 * w + 30 * k, -20 * w, 18 * w - 34 * k), 'armR': R(-34 * w + 30 * k, 20 * w, -18 * w + 34 * k), 'nipL': R(30 * w + 26 * sn_), 'nipR': R(30 * w + 26 * sn_)}, loose(t, 2, 14 * k), {'orb': R(0, 0, 50 * k)}, OFF)

    def hit(t):
        k = bump(t, 0, 0.22, 1.0)
        return merge({'body': T(0.05 * k, 0.32 * k, 0.05 * k, -14 * k, 0, 10 * k), 'chest': R(-10 * k), 'neck': R(-14 * k), 'head': R(-14 * k, 10 * k, 8 * k), 'jaw': R(20 * k), 'cuff': R(16 * k), 'hem': R(18 * k), 'armL': R(-30 * k, -22 * k, 0), 'armR': R(-30 * k, 22 * k, 0), 'btnR': R(-30 * k, 24 * k, 0), 'tag': R(-24 * k)}, {'orb': R(0, 0, -24 * k)}, OFF)

    def cast(t):                                           # the dark in its mouth takes a breath in
        q = 0.5 + 0.5 * sn(t * 2)
        return merge({'body': T(0, 0.10, 0.30 + 0.08 * sn(t), -10), 'chest': R(-10), 'neck': R(-6), 'head': R(-4 + 3 * sn(t * 4)), 'jaw': R(36 + 7 * q), 'cuff': R(10), 'hem': R(12), 'armL': R(-46 + 6 * sn(t * 2), -34, 0), 'armR': R(-46 + 6 * sn(t * 2, 0.5), 34, 0), 'foreL': R(-24 + 5 * sn(t * 4)), 'foreR': R(-24 + 5 * sn(t * 4, 0.5)), 'zap': P(rot=(0, 0, 90 * (int(t * 8) % 4)), s=(1 + 0.1 * q) if int(t * 16) % 4 != 3 else TINY)},
                     wave(t, 3, 2), loose(t, 4, 18), strays(t, 2, 1, 26), nip(t, 26, 16, 4))

    def rage(t):
        return merge({'body': T(0.05 * sn(t * 4), 0, 0.12 + 0.05 * sn(t * 2), 8, 0, 6 * sn(t)), 'head': R(4, 0, 12 * sn(t, 0.2)), 'jaw': R(20 + 12 * sn(t * 4)), 'armL': R(-30 + 14 * sn(t * 2), -20, 0), 'armR': R(-30 + 14 * sn(t * 2, 0.5), 20, 0), 'zap': P(rot=(0, 0, 90 * (int(t * 6) % 4)), s=1.0 if int(t * 12) % 3 != 2 else TINY)},
                     wave(t, 6, 1, 8), loose(t, 3, 20), strays(t, 2, 1, 24), nip(t, 20, 22, 3))

    def death(t):                                          # whoever was wearing it lets go
        g = bump(t, 0.0, 0.10, 0.26); a = seg(t, 0.16, 0.50); c = seg(t, 0.26, 0.62); f = seg(t, 0.36, 0.74); fl = seg(t, 0.3, 0.8)
        p = {'root': P(s=(1 + 0.14 * fl, 1 + 0.10 * fl, 1 - 0.52 * fl)), 'body': T(0.1 * a, 0.75 * a, 0.25 * g - 1.75 * a * a, -8 * g + 38 * a, 0, 8 * a), 'cuff': P((0, 0, 0), (-14 * a, 0, 0), (1 + 0.12 * fl, 1 + 0.1 * fl, 1 - 0.35 * fl)), 'hem': P((0, 0, 0), (-14 * a, 0, 0), (1.08, 1.05, 1 - 0.3 * fl)),
             'chest': R(-16 * g + 26 * c, 0, 8 * c), 'neck': R(-18 * g + 6 * c, 6 * f, 12 * f), 'head': P((0, 0, 0), (-14 * g - 18 * f, 8 * f, 16 * f), 1), 'jaw': R(40 * g - 4 * f), 'armL': R(-50 * g + 40 * a, 24 * c, 0), 'armR': R(-50 * g + 44 * a, -24 * c, 0), 'foreL': R(20 * c), 'foreR': R(26 * c),
             'peg': T(0, -0.25 * f, -0.95 * f, -62 * f), 'zap': P(s=TINY), 'orb': R(0, 0, 40 * seg(t, 0, 0.4))}
        for i in range(6):
            h = m.bones['o%d' % i][0].z; u = seg(t, 0.10 + 0.05 * i, 0.44 + 0.05 * i); p['o%d' % i] = T(0, 0, -(h - 0.20) * u * u, (60, -70, 80, 64, -80, 72)[i] * u, 30 * u, 0)
        return p
    m.clip('idle', 5.2, idle, True); m.clip('move', 2.8, move, True); m.clip('attack', 0.62, attack, False); m.clip('hit', 0.36, hit, False)
    m.clip('death', 2.0, death, False); m.clip('cast', 1.6, cast, True); m.clip('rage', 1.2, rage, True)


def _tally(m, label=''):
    """Triangles so far (build helper)."""
    import collections
    c = collections.Counter()
    for p in m.pieces:
        c[p['mat'] if not p['fuse'] else 'fuse:' + p['fuse']] += sum(len(f) - 2 for f in p['f'])
    print('MON tally %s %s %d %s' % (m.name, label, sum(c.values()), dict(c)))


def _scale(m, k):
    """The whole model k times as big, bones and all (after the last piece, before the clips)."""
    seen = set()
    for p in m.pieces:
        for v in p['v']:
            if id(v) not in seen:
                seen.add(id(v)); v *= k
    m.bones = {b_: (hd * k, par) for b_, (hd, par) in m.bones.items()}


# ------------------------------------------------------------------ boss_heap_of_unclaimed
# Everything nobody came back for, in the order it was handed in, stood up one night and started asking for people instead.
# The wardrobe does the eating (the hangers are its teeth, and there is still a sleeve in there feeling about for the owner),
# two lamps that were never a pair do the looking, a steamer trunk does the hitting, and a bear on top thinks he is driving.
def case(m, c, size, rot, col, bone, strap=None, trim=C('#e9b84a'), stick=(), handle=True, seam=True):
    """A suitcase: w wide, d deep (thin), h high, the handle on top (+z), the face at -y."""
    F = Fr(c, rot); w, d, h = size; dk = dark(col, 0.45); bx = lambda p, s, cc, mat='srfw_leather', **k: m.bx(F.p(*p), s, cc, bone, rot=F.R, mat=mat, **k)
    bx((0, 0, 0), (w, d, h), col, bevel=min(w, d, h) * 0.12, edge=1.3, vc=lambda v: mix(dark(col, 0.68), light(col, 0.06), min(1, max(0, 0.5 + (F.R.transposed() @ (v - V(c))).z / h))))
    if seam:
        bx((0, d * 0.10, 0), (w + 0.022, 0.05, h + 0.022), dk, bevel=0)
    for x in (-1, 1):
        for y in (-1, 1):
            for z in (-1, 1):
                k = min(w, d, h) * 0.24; bx((x * (w - k) / 2 + x * 0.010, y * (d - k) / 2 + y * 0.010, z * (h - k) / 2 + z * 0.010), (k, k, k), trim, 'gloss', bevel=0)
    if strap:
        for x in (-0.27, 0.27):
            bx((x * w, 0, 0), (w * 0.085, d + 0.035, h + 0.035), strap, bevel=0); bx((x * w, -d / 2 - 0.02, h * 0.16), (w * 0.12, 0.03, h * 0.12), trim, 'gloss', bevel=0)
    else:
        for x in (-0.28, 0.28):
            bx((x * w, -d * 0.12, h / 2 + 0.012), (w * 0.1, d * 0.28, 0.03), trim, 'gloss', bevel=0)
    if handle:
        m.tube([F.p(-w * 0.13, 0, h / 2 - 0.01), F.p(-w * 0.11, 0, h / 2 + 0.10), F.p(w * 0.11, 0, h / 2 + 0.10), F.p(w * 0.13, 0, h / 2 - 0.01)], 0.028, dk, bone, fuse=None, mat='srfw_leather', n=5, sub=1)
    for x, z, s, cc, r in stick:                                                                   # where it has been
        a = [(F.p(x * w + s * (px * math.cos(r) - pz * math.sin(r)), -d / 2 - 0.006, z * h + s * (px * math.sin(r) + pz * math.cos(r)))) for px, pz in ((-1, -.62), (1, -.62), (1, .62), (-1, .62))]; n = F.d(0, -1, 0)
        raw(m, a + [q.lerp(sum(a, V((0, 0, 0))) / 4, 0.42) + n * 0.006 for q in a], [(0, 1, 2, 3), (4, 5, 6, 7)], cc, bone, 'srfw_paper', 30, vc=[cc] * 4 + [light(cc, 0.65)] * 4)
    return F


def brolly_shut(m, a, b_, r, col, bone, hook=True, hcol=C('#8a4f26'), band=CREAM):
    """A rolled umbrella with its spike at b_ and its crook behind a."""
    a, b_ = V(a), V(b_); d = (b_ - a).normalized(); L = (b_ - a).length; s = d.orthogonal().normalized(); u = d.cross(s)
    pc = m.lathe([(r * 0.35, 0), (r * 1.15, L * 0.05), (r, L * 0.30), (r * 0.8, L * 0.55), (r * 0.36, L * 0.82), (0.018, L * 0.86), (0.014, L)], col, bone, base=a, axis=d, n=8, mat='srfw_cloth', thr=60)
    pc['vc'] = [tuple(x * (1.15 if i % 2 else 0.68) for x in (col if (v - a).dot(d) < L * 0.83 else STEEL)) for i, v in enumerate(pc['v'])]
    m.torus(a + d * L * 0.32, r * 1.0, r * 0.22, band, bone, rot=_align(d), mat='srfw_cloth', n=8, m=4)
    if hook:
        m.tube([a + d * 0.02, a - d * 0.16, a - d * 0.27 + s * 0.05, a - d * 0.27 + s * 0.15, a - d * 0.17 + s * 0.18], 0.032, hcol, bone, fuse=None, mat='srfw_timber', n=5, sub=2)


@model('boss_heap_of_unclaimed', tris=27900, size=4.6)
def boss_heap_of_unclaimed(m):
    b(m)
    WOOD = C('#a8622e'); WOODL = C('#d18f4a'); WOODD = C('#5d2f18'); BRS = C('#f0bd4a'); DARK = C('#0c0610'); BULB = C('#ffc23a'); RED_ = C('#d8383a'); TEAL = C('#1f9a94'); MUST = C('#efaf2f'); NAVY = C('#35508f'); PLUM = C('#7c3f8c'); MINT = C('#8fd6b4'); CORAL = C('#f2755a'); TAN = C('#c98a4c'); COCOA = C('#7a4526'); PINK = C('#f59ab0'); OLIVE = C('#7f8f3a'); BEAR = C('#c9914e'); GREEN = C('#2f8f56')
    m.alias = {'srfw_canvas': 'srfw_cloth', 'srfw_paper': 'srfw_cloth'}; m.ao = 0.5; m.cool = 0.14; m.dirt = (C('#4a3a4c'), 0.5, 0.35)
    # ---- skeleton
    m.bone('body', (0, 0.35, 1.05)); m.bone('top', (0, 0.55, 2.45), 'body'); m.bone('ward', (0, -0.40, 0.85), 'body')
    for k, sx in (('L', 1), ('R', -1)):
        m.bone('door' + k, (sx * 0.82, -1.22, 1.9), 'ward'); m.bone('leg' + k, (sx * 0.80, 0.30, 1.0), 'body')
    m.bone('t1', (0.04, -0.95, 1.38), 'ward'); m.bone('t2', (0.06, -1.62, 1.24), 't1'); m.bone('t3', (0.10, -1.92, 0.80), 't2'); m.bone('glim', (0, -0.66, 1.9), 'ward')
    m.bone('stL', (0.92, 0.20, 2.75), 'top'); m.bone('eyeL', (0.92, -0.72, 3.62), 'stL'); m.bone('bulbL', (0.90, -0.98, 3.56), 'eyeL')
    m.bone('stR', (-0.95, 0.10, 2.70), 'top'); m.bone('stR2', (-1.42, 0.0, 3.28), 'stR'); m.bone('eyeR', (-0.92, -0.70, 3.36), 'stR2'); m.bone('bulbR', (-0.90, -0.94, 3.28), 'eyeR')
    m.bone('bear', (0.0, -0.40, 3.12), 'top'); m.bone('bhead', (0.0, -0.42, 3.62), 'bear'); m.bone('barmL', (0.2, -0.48, 3.48), 'bear'); m.bone('barmR', (-0.2, -0.48, 3.48), 'bear')
    m.bone('tree', (0.42, 0.95, 2.9), 'top'); m.bone('brol', (-0.95, 1.0, 2.7), 'top')
    m.bone('armL', (1.30, 0.25, 2.25), 'body'); m.bone('foreL', (2.02, -0.02, 1.72), 'armL'); m.bone('handL', (2.02, -0.72, 1.55), 'foreL'); m.bone('fg1', (1.86, -0.95, 1.52), 'handL'); m.bone('fg2', (2.24, -0.95, 1.52), 'handL')
    m.bone('armR', (-1.30, 0.25, 2.25), 'body'); m.bone('foreR', (-2.00, -0.02, 1.62), 'armR'); m.bone('fistR', (-2.00, -0.80, 1.05), 'foreR'); m.bone('tag', (0.62, -1.42, 0.0 + 1.02), 'ward')

    # ---- the clothes in the middle, and what they are stuffed into
    LUMP = [((0, 0.60, 1.55), (1.20, 0.95, 0.85), PLUM, 'body'), ((0.95, 0.35, 1.35), (0.62, 0.66, 0.55), NAVY, 'body'), ((-0.95, 0.40, 1.30), (0.62, 0.66, 0.55), TEAL, 'body'), ((0.15, 1.20, 1.20), (0.85, 0.55, 0.60), CORAL, 'body'),
            ((0.98, 0.35, 2.15), (0.58, 0.62, 0.50), MUST, 'body'), ((-1.00, 0.35, 2.10), (0.58, 0.60, 0.52), RED_, 'body'), ((0.1, 0.95, 2.20), (0.85, 0.62, 0.55), OLIVE, 'top'), ((0.55, 0.15, 2.72), (0.52, 0.52, 0.34), MINT, 'top'), ((-0.55, 0.15, 2.68), (0.55, 0.52, 0.36), PINK, 'top'),
            ((0.62, -0.15, 0.95), (0.45, 0.5, 0.34), RED_, 'body'), ((-0.62, -0.15, 0.95), (0.45, 0.5, 0.34), MUST, 'body')]
    m.group('cl', voxel=0.05, tris=5200, smooth=2)
    for c, r, col, bn in LUMP:
        m.ell(c, r, col, bn, fuse='cl', mat='srfw_cloth', sub=3, rot=(c[0] * 12, c[1] * 20, c[0] * 25))
    for k, sx, c1, c2 in (('L', 1, OLIVE, NAVY), ('R', -1, COCOA, PLUM)):                                # trouser-leg legs
        m.ell((sx * 0.80, 0.30, 0.86), (0.44, 0.46, 0.36), c1, 'leg' + k, fuse='cl', mat='srfw_cloth'); m.cap((sx * 0.82, 0.28, 0.80), (sx * 0.84, 0.18, 0.46), 0.36, 0.34, c2, 'leg' + k, fuse='cl', mat='srfw_cloth')
    m.sculpt('cl', s_ridge(2.1, 0.085)); m.sculpt('cl', s_ridge(4.6, 0.040, seed=5)); m.sculpt('cl', s_lumps(1.3, 0.05))
    m.pattern('cl', lambda P_, C_: C_ * np.where((np.abs(P_[:, 0]) > 0.5) & (P_[:, 2] > 1.75) & (np.sin(P_[:, 2] * 26 + P_[:, 1] * 6) > 0.45), 1.55, 1.0)[:, None])

    # sleeves that still hold out hope
    for pts, c1, c2, n_ in (([(0.95, 0.62, 2.30), (1.42, 0.66, 1.95), (1.58, 0.60, 1.40), (1.50, 0.50, 0.98)], CORAL, CREAM, 3), ([(-0.95, 0.75, 2.25), (-1.38, 0.92, 1.85), (-1.48, 0.90, 1.30), (-1.36, 0.80, 0.92)], NAVY, MUST, 4), ([(0.50, -0.05, 3.00), (0.86, -0.12, 2.72), (1.10, -0.16, 2.30), (1.06, -0.20, 1.98)], TEAL, CREAM, 2)):
        knit(m, pts, [0.21, 0.20, 0.18, 0.16], 7, 15, lambda row, s, a, c1=c1, c2=c2, n_=n_: c2 if row > 12 or row % n_ == 0 else c1, lambda s: {'body': 1.0}, relief=0.016)

    # ---- feet: a wheeled case and a trunk
    case(m, (0.86, -0.02, 0.29), (0.82, 1.10, 0.42), (0, 0, 6), C('#2f7fc0'), 'legL', None, STEEL, ((-0.2, 0.05, 0.12, RED_, 0.2),), handle=False)
    for x in (0.55, 1.17):
        for y in (-0.44, 0.40):
            m.cyl((x - 0.05, y, 0.085), (x + 0.05, y, 0.085), 0.085, INK, 'legL', n=9, mat='gloss')
    case(m, (-0.86, -0.04, 0.26), (0.84, 1.14, 0.50), (0, 0, -7), COCOA, 'legR', TAN, BRS, handle=False)

    # ---- the wardrobe
    Y0, Y1, Z0, Z1, W2 = -1.20, -0.40, 0.72, 2.86, 0.86; tb = lambda c, s, col, bone='ward', **k: m.bx(c, s, col, bone, **{**dict(mat='srfw_timber', bevel=0.022, edge=1.35), **k})
    with m.st(aok=0.7):
        for sx in (1, -1):
            tb((sx * (W2 - 0.04), (Y0 + Y1) / 2, (Z0 + Z1) / 2), (0.09, Y1 - Y0, Z1 - Z0), WOOD, vc=lambda v: mix(WOODD, WOOD, min(1, 0.35 + (v.z - Z0) / 1.6)))
            m.lathe([(0, 0), (0.09, 0.0), (0.12, 0.07), (0.07, 0.15), (0.10, 0.24), (0, 0.24)], WOODD, 'ward', base=(sx * 0.70, Y0 + 0.10, Z0 - 0.22), n=8, mat='srfw_timber')
        tb((0, (Y0 + Y1) / 2, Z1), (2 * W2, Y1 - Y0, 0.10), WOOD); tb((0, Y0 + 0.02, Z1 + 0.08), (2 * W2 + 0.16, 0.24, 0.10), WOODL); tb((0, Y0 + 0.0, Z1 + 0.17), (2 * W2 + 0.30, 0.34, 0.08), WOOD)
        crest = [(-0.95, 0), (0.95, 0), (0.92, 0.10), (0.60, 0.16), (0.34, 0.36), (0, 0.44), (-0.34, 0.36), (-0.60, 0.16), (-0.92, 0.10)]
        m.fin([V((x, Y0 - 0.04, Z1 + 0.20 + z)) for x, z in crest], 0.11, WOODL, 'ward', mat='srfw_timber', thr=30); m.ball((0, Y0 - 0.12, Z1 + 0.38), (0.12, 0.05, 0.12), BRS, 'ward', mat='gloss', sub=1)
        for sx in (1, -1):
            m.torus((sx * 0.34, Y0 - 0.10, Z1 + 0.30), 0.10, 0.028, BRS, 'ward', rot=(90, 0, 0), mat='gloss', n=10, m=4)
        # the drawer is the lower lip
        tb((0, Y0 + 0.12, 0.94), (2 * W2 - 0.10, 0.62, 0.38), WOOD, vc=lambda v: mix(WOODD, WOOD, 0.7)); tb((0, Y0 - 0.21, 0.94), (2 * W2 - 0.02, 0.09, 0.42), WOODL); tb((0, Y0 - 0.265, 0.94), (2 * W2 - 0.34, 0.03, 0.24), WOOD)
        for sx in (1, -1):
            m.ball((sx * 0.40, Y0 - 0.33, 0.95), (0.075, 0.07, 0.075), BRS, 'ward', mat='gloss', sub=1)
    m.bx((0, Y1 - 0.02, 1.95), (2 * W2 - 0.1, 0.06, 1.7), DARK, 'ward', bevel=0, mat='srfw_timber'); m.bx((0, -0.78, 1.17), (2 * W2 - 0.1, 0.7, 0.04), C('#d8581c'), 'ward', bevel=0, mat='srfw_timber')
    m.ball((0, -0.50, 1.80), (0.76, 0.08, 0.80), C('#ff5a24'), 'glim', mat='ember', sub=2)
    # what hangs in the back of the throat: coats, seen dark against the glow
    for x, c, z in ((-0.50, C('#3a1a34'), 1.52), (0.16, C('#1f2440'), 1.72), (0.56, C('#4a2a1c'), 1.40)):
        m.sheet(lambda u, v, x=x, z=z: V((x + (u - 0.5) * (0.20 + 0.12 * v), -0.80 + 0.05 * math.sin(u * 9 + v * 3), 2.50 - (2.50 - z) * v)), 5, 3, 0.05, c, 'ward', mat='srfw_cloth')
    m.cyl((-W2 + 0.08, -0.98, 2.64), (W2 - 0.08, -0.98, 2.64), 0.03, BRS, 'ward', n=6, mat='gloss')
    for i, x in enumerate((-0.62, -0.31, 0.02, 0.34, 0.63)):                                         # the upper teeth
        s = (1.0, 1.15, 0.95, 1.2, 1.0)[i]; y = -1.02 - 0.03 * (i % 2); top = V((x, y, 2.66)); c = (WOODL, C('#f3e6cc'), CORAL, C('#f3e6cc'), WOODL)[i]
        m.tube([top + V((0, 0, 0.03)), top + V((0.03, 0, -0.01)), top + V((0, 0, -0.12))], 0.014, STEEL, 'ward', fuse=None, mat='gloss', n=4, sub=1)
        m.fin([top + V((q[0] * s, 0, q[1] * s)) for q in ((0, -0.08), (0.15, -0.20), (0.13, -0.24), (0.0, -0.62), (-0.13, -0.24), (-0.15, -0.20))], 0.05, c, 'ward', mat='srfw_timber', thr=30)
    for i, x in enumerate((-0.66, -0.40, -0.14, 0.36, 0.64)):                                          # the lower ones are umbrella spikes and a shoe tree
        z = (0.42, 0.55, 0.34, 0.50, 0.40)[i]; m.lathe([(0, 0), (0.085, 0), (0.10, 0.08), (0.05, z * 0.6), (0.02, z * 0.66), (0.012, z)], (NAVY, RED_, C('#f3e6cc'), TEAL, MUST)[i], 'ward', base=(x, -1.20, 1.15), n=7, mat='srfw_cloth', thr=50)
    for k, sx in (('L', 1), ('R', -1)):                                                                 # doors
        with m.st(aok=0.25):
            c = V((sx * 0.425, Y0 - 0.05, 1.94)); bn = 'door' + k; tb(c, (0.83, 0.08, 1.46), WOOD, bn, vc=lambda v: mix(WOODD, WOOD, min(1, 0.5 + (v.z - 1.2) / 1.6)))
            for z, h in ((0.36, 0.56), (-0.36, 0.56)):
                for sy in (-1, 1):
                    if k == 'L' and sy < 0:
                        continue
                    tb(c + V((0, sy * 0.045, z)), (0.60, 0.05, h), WOODL, bn, bevel=0.03); tb(c + V((0, sy * 0.066, z)), (0.40, 0.03, h - 0.2), WOOD, bn, bevel=0.014)
            m.ball((sx * 0.09, Y0 - 0.15, 1.94), 0.06, BRS, bn, mat='gloss', sub=1)
            if k == 'L':                                                                                # the mirror
                tb(c + V((0, -0.05, 0)), (0.62, 0.05, 1.24), BRS, bn, bevel=0.03); m.bx(c + V((0, -0.08, 0)), (0.50, 0.012, 1.10), C('#a9d4e6'), bn, mat='gloss', bevel=0.0, vc=lambda v: mix(C('#5f86b8'), C('#e4f6fb'), min(1, max(0, 0.5 + (v.x - 0.42) + (v.z - 1.94) * 0.6))))
                for a, b_ in (((0.30, 2.30), (0.46, 2.02)), ((0.46, 2.02), (0.40, 1.78)), ((0.46, 2.02), (0.62, 1.90)), ((0.46, 2.02), (0.60, 2.22))):
                    q, w_ = V((a[0], Y0 - 0.140, a[1])), V((b_[0], Y0 - 0.140, b_[1])); m.cone(q, w_, 0.008, 0.012, C('#38507a'), bn, n=3, mat='gloss')
            for z in (0.5, -0.5):
                m.cyl((sx * 0.85, Y0 - 0.09, 1.94 + z - 0.08), (sx * 0.85, Y0 - 0.09, 1.94 + z + 0.08), 0.03, BRS, bn, n=6, mat='gloss')

    # ---- a sleeve with somebody's glove on the end
    TW = chainw([(0.0, 't1'), (0.3, 't1'), (0.55, 't2'), (0.8, 't3')])
    VEL = C('#b01f4a'); knit_ = lambda row, s, a: BRS if row in (13, 14) else mix(VEL, C('#5a0f30'), 0.4 * (0.5 + 0.5 * math.cos(a * 3)))
    knit(m, [(0.02, -0.70, 1.32), (0.05, -1.15, 1.42), (0.06, -1.52, 1.34), (0.08, -1.80, 1.02), (0.10, -1.98, 0.72)], [0.17, 0.18, 0.17, 0.17, 0.22], 7, 15, knit_, TW, relief=0.014)
    H = V((0.10, -2.0, 0.70)); hd = V((0.02, -0.35, -0.9)).normalized(); fw = V((0, -0.94, 0.36)); GL = C('#fbf6ea')
    m.ell(H + hd * 0.14, (0.15, 0.09, 0.17), GL, 't3', rot=(-20, 0, 0), fuse=None, mat='srfw_cloth', sub=2)
    for i in range(4):
        p = H + hd * 0.26 + V((-0.12 + 0.08 * i, 0, 0)); L = (0.16, 0.2, 0.19, 0.15)[i]; q = p + (hd * 0.7 + fw * 0.4).normalized() * L * 0.6 + V(((i - 1.5) * 0.03, 0, 0)); m.tube([p, q, q + (fw * 0.9 + hd * 0.1).normalized() * L * 0.7], [0.046, 0.044, 0.034], GL, 't3', fuse=None, mat='srfw_cloth', n=6, sub=1)
    p = H + hd * 0.1 + V((0.13, -0.02, 0)); m.tube([p, p + V((0.10, -0.05, -0.05)), p + V((0.13, -0.14, -0.08))], [0.048, 0.044, 0.034], GL, 't3', fuse=None, mat='srfw_cloth', n=6, sub=1)

    # ---- the eyes: a standard lamp and a desk lamp
    def pole(pts, bones, r=0.045, col=BRS):
        for (a, b_), bn in zip(zip(pts, pts[1:]), bones):
            m.cyl(a, b_, r, col, bn, n=7, mat='gloss'); m.ball(b_, r * 1.7, light(col, 0.15), bn, mat='gloss', sub=1)
    pole([(0.92, 0.25, 2.55), (1.02, 0.22, 3.10), (1.02, -0.05, 3.62), (0.93, -0.50, 3.68)], ['stL'] * 3)
    def eye_(k, c, d, R, col, col2, pleat, pup, tilt):
        c = V(c); d = V(d).normalized(); F = _frame(d, (tilt, 0, 1)); bn = 'eye' + k; n = 24 if pleat else 16; L = R * (1.15 if pleat else 0.95)
        prof = (lambda v: 0.52 + 0.48 * v ** 0.9) if pleat else (lambda v: 0.25 + 0.75 * math.sin(math.pi / 2 * min(1, v * 1.02)) ** 0.8)
        pc = m.sheet(lambda u, v: c + F @ V((math.cos(math.tau * u) * R * prof(v) * (1 + (0.035 if pleat and int(round(u * n)) % 2 else 0)), math.sin(math.tau * u) * R * prof(v) * (1 + (0.035 if pleat and int(round(u * n)) % 2 else 0)), L * (v - 1))), n, 4, 0.035, col, bn, closed=True, mat='srfw_cloth' if pleat else 'gloss', thr=60, back=1.0, flip=False,
                     vc=lambda u, v: col2 if v > 0.95 or v < 0.05 else mix(col, col2, 0.25 * (int(round(u * n)) % 2)) if pleat else mix(dark(col, 0.7), light(col, 0.12), v))
        m.lathe([(0, 0), (R * prof(0) * 0.95, 0), (R * prof(0) * 0.9, 0.05), (R * 0.2, 0.08), (0.05, 0.14)], col2, bn, base=c - d * (L - 0.01), axis=-d, n=10, mat='gloss', thr=40)
        if pleat:                                                                                        # fringe
            for i in range(24):
                a = math.tau * i / 24; p = c + F @ V((math.cos(a) * R, math.sin(a) * R, 0)); m.cone(p, p + d * 0.10 + V((0, 0, -0.07)), 0.026, 0.012, (BRS, RED_)[i % 2], bn, n=3, mat='srfw_cloth')
        else:
            m.torus(c, R * 1.0, 0.03, light(col2, 0.2), bn, rot=F, mat='gloss', n=18, m=5)
        m.ball(c - d * 0.03, R * 0.74, BULB, 'bulb' + k, mat='glow', sub=3)
        pc = m.lathe([(0, 0.05), (pup * 0.9, 0.012), (pup, -0.05), (0, -0.08)], DARK, bn, base=c + d * R * 0.72 + V(((-0.05 if k == 'L' else 0.05), 0, -0.02)), axis=d, n=12, mat='gloss', thr=180)
        # half a lid: the glass has gone brown at the top
        m.lathe([(R * 0.80 * math.sin(rad(a)), R * 0.80 * math.cos(rad(a))) for a in (62, 45, 25, 0)], dark(col, 0.55), bn, base=c - d * 0.03, axis=F @ V((0.0, 1.0, 0.10)), n=14, mat='srfw_cloth' if pleat else 'gloss', thr=80)
    eye_('L', (0.90, -1.02, 3.52), (-0.06, -1, 0.34), 0.52, C('#f6dfa8'), CORAL, True, 0.13, 0.30)
    m.rope([(1.14, -1.04, 3.30), (1.15, -1.06, 3.12), (1.14, -1.06, 2.98)], 0.014, BRS, 'eyeL', n=4); m.ball((1.14, -1.06, 2.94), 0.04, BRS, 'eyeL', mat='gloss', sub=1)
    for o in (0.05, -0.05):
        pole([V((-0.95 + o, 0.14, 2.55)), V((-1.42 + o, 0.02, 3.28))], ['stR'], 0.026, STEEL); pole([V((-1.42 + o, 0.02, 3.28)), V((-0.96 + o, -0.52, 3.50))], ['stR2'], 0.026, STEEL)
    coil(m, (-1.02, 0.12, 2.75), (-1.34, 0.05, 3.15), 0.055, 0.012, 7, C('#c9d0d8'), 'stR', mat='gloss', n=3, seg_=6)
    eye_('R', (-0.90, -0.96, 3.26), (0.10, -1, 0.30), 0.42, GREEN, C('#e9c65a'), False, 0.10, -0.42)

    # ---- luggage
    ST = lambda *c: tuple((x, z, 0.10, col, r) for x, z, col, r in c)
    case(m, (-0.05, 1.42, 1.75), (1.85, 0.72, 1.22), (-10, 0, 184), COCOA, 'body', TAN, BRS, ST((0.02, 0.2, RED_, 0.3), (-0.12, -0.2, MINT, -0.2)))
    case(m, (0.98, 1.10, 2.50), (1.05, 0.42, 0.76), (8, 24, 205), CORAL, 'top', None, STEEL, ST((0.1, 0.1, NAVY, 0.2), (-0.2, -0.15, MUST, -0.3)))
    case(m, (-0.72, 0.62, 2.86), (1.05, 0.80, 0.42), (4, -14, 18), TEAL, 'top', C('#f0dca8'), BRS, handle=False)
    case(m, (0.10, 0.55, 3.10), (1.30, 0.95, 0.40), (-3, 6, -10), TAN, 'top', COCOA, BRS, ST((-0.3, 0.0, RED_, 0.0), (0.02, 0.0, NAVY, 0.1)))
    case(m, (0.02, 0.62, 3.46), (0.92, 0.70, 0.34), (0, -5, 14), PLUM, 'top', None, BRS, ST((0.25, 0.0, MUST, 0.1),))
    for c, r, h, col, c2, bn, ax in (((-0.34, 0.74, 3.62), 0.33, 0.36, PINK, C('#fff0f2'), 'top', (0.08, 0.02, 1)), ((1.30, 0.30, 2.42), 0.36, 0.34, C('#f3e6cc'), RED_, 'armL', (0.75, -0.1, 0.6))):       # hat boxes, striped
        pc = m.lathe([(0, 0), (r * 0.94, 0), (r * 0.94, h * 0.72), (r, h * 0.72), (r, h), (r * 0.9, h * 1.06), (0, h * 1.08)], col, bn, base=c, axis=ax, n=16, mat='srfw_cloth', thr=40); pc['fk'] = [1.0] * len(pc['f'])
        q = V(c) + V(ax).normalized() * h * 0.36; m.torus(q, r * 0.95, 0.035, c2, bn, rot=_align(ax), mat='srfw_cloth', n=14, m=4)
    # ---- the arm that hits: a carpet, a golf bag, a steamer trunk
    def roll(a, b_, r, col, c2, bn, swirl=True):
        a, b_ = V(a), V(b_); d = (b_ - a).normalized(); L = (b_ - a).length
        pc = m.lathe([(0, 0.02), (r * 0.5, 0.0), (r, 0.03), (r * 1.02, L * 0.18), (r, L * 0.20), (r, L * 0.80), (r * 1.02, L * 0.82), (r, L - 0.03), (r * 0.5, L), (0, L - 0.02)], col, bn, base=a, axis=d, n=12, mat='srfw_cloth', thr=70)
        pc['vc'] = [c2 if i // 12 in (3, 6) or int((v - a).dot(d) / L * 40) in (1, 38) else col for i, v in enumerate(pc['v'])]
        for t in (0.28, 0.72):
            m.torus(a + d * L * t, r * 1.02, 0.035, COCOA, bn, rot=_align(d), mat='srfw_leather', n=12, m=4)
        if swirl:
            for o, s_ in ((a, -1), (b_, 1)):
                F = _frame(d, (0, 0, 1)); m.tube([o + d * s_ * 0.015 + F @ V((math.cos(q * 1.1) * r * (0.92 - q * 0.075), math.sin(q * 1.1) * r * (0.92 - q * 0.075), 0)) for q in range(11)], 0.028, c2, bn, fuse=None, mat='srfw_cloth', n=4, sub=1)
    roll((-1.10, 0.30, 2.42), (-2.05, -0.02, 1.62), 0.34, C('#b8323c'), C('#f2c56a'), 'armR')
    a, b_ = V((-2.02, 0.12, 1.72)), V((-2.0, -0.72, 1.12)); d = (b_ - a).normalized()
    pc = m.lathe([(0, 0), (0.24, 0.0), (0.26, 0.06), (0.24, 0.14), (0.25, 0.86), (0.29, 0.90), (0.29, 1.0), (0, 1.0)], GREEN, 'foreR', base=a, axis=d, n=12, mat='srfw_leather', thr=45); pc['vc'] = [CREAM if i // 12 in (1, 2, 4, 5) else dark(GREEN, 0.8) for i in range(len(pc['v']))][:len(pc['v'])]
    for i, (x, z, L) in enumerate(((0.10, 0.10, 0.62), (-0.09, 0.12, 0.50), (0.0, 0.02, 0.74))):
        F = _frame(-d, (0, 0, 1)); o = a + F @ V((x, z, 0)); e = o - d * L + F @ V((x, z, 0)) * 0.6; m.cyl(o + d * 0.1, e, 0.022, STEEL, 'foreR', n=5, mat='gloss'); m.ball(e, (0.10, 0.07, 0.07), (WOODL, STEEL, RED_)[i], 'foreR', mat='gloss', sub=1)
    case(m, (-2.0, -1.10, 0.78), (1.12, 0.92, 0.92), (18, 4, 6), C('#8f3f2a'), 'fistR', C('#e0a860'), BRS, ST((0.02, 0.24, MINT, 0.15), (-0.02, -0.26, MUST, -0.2)), handle=True)
    # ---- the arm that grabs: a duffel bag, a case, and four umbrellas for fingers
    roll((1.12, 0.28, 2.36), (2.06, 0.0, 1.70), 0.31, NAVY, C('#f0e6cc'), 'armL', swirl=False)
    case(m, (2.03, -0.34, 1.62), (0.50, 0.92, 0.62), (6, 0, 4), MUST, 'foreL', COCOA, STEEL, handle=True)
    for i, (x, z, c, bn) in enumerate(((1.80, 1.72, RED_, 'fg1'), (2.26, 1.74, TEAL, 'fg2'), (1.86, 1.42, PLUM, 'fg1'), (2.22, 1.42, C('#3a3444'), 'fg2'))):
        q = V((x, -0.70, z)); e = q + V(((x - 2.03) * 0.95, -1.0, -0.30 + (0.25 if z > 1.6 else -0.25))); brolly_shut(m, q, e, 0.115, c, bn, hook=False)

    # ---- toys and other people's hobbies
    c = V((-1.32, 0.72, 2.62)); r = 0.36; pc = m.ball(c, r, RED_, 'armR', mat='gloss', sub=3); pc['vc'] = [(RED_, CREAM, C('#3f7fe0'), CREAM, MUST, CREAM)[int((math.atan2((v - c).y, (v - c).x) / math.tau + 0.5) * 6) % 6] for v in pc['v']]
    dk = V((1.36, 0.10, 2.98)); m.ball(dk, (0.20, 0.25, 0.15), C('#ffd62b'), 'armL', mat='gloss', sub=2); m.ball(dk + V((0, -0.15, 0.20)), 0.13, C('#ffd62b'), 'armL', mat='gloss', sub=2); m.cone(dk + V((0, -0.25, 0.19)), dk + V((0, -0.40, 0.17)), 0.06, 0.03, C('#f07a20'), 'armL', n=6, mat='gloss')
    for sx in (1, -1):
        m.ball(dk + V((sx * 0.07, -0.25, 0.25)), 0.026, INK, 'armL', mat='gloss', sub=1)
    for x, rz, c, L in ((-0.42, 16, C('#e84a4a'), 2.2), (-0.12, 7, C('#e84a4a'), 2.3)):                          # skis
        F = Fr((x, 1.62, 1.9), (6, -rz, 0)); m.bx(F.p(0, 0, L * 0.32), (0.14, 0.045, L), c, 'body', rot=F.R, mat='gloss', bevel=0.015, vc=lambda v: CREAM if int(v.z * 5) % 5 == 1 else c); m.bx(F.p(0, -0.05, L * 0.86), (0.14, 0.04, 0.24), c, 'body', rot=F.R @ Euler((rad(28), 0, 0)).to_matrix(), mat='gloss', bevel=0.015)
    F = Fr((1.05, 1.42, 2.7), (12, 34, 10)); m.torus(F.p(0, 0, 0.72), 0.27, 0.035, C('#e9e0c8'), 'top', rot=F.R @ Euler((rad(90), 0, 0)).to_matrix(), mat='gloss', n=14, m=5); m.cyl(F.p(0, 0, -0.1), F.p(0, 0, 0.46), 0.04, COCOA, 'top', n=6, mat='srfw_leather')
    for i in range(-2, 3):
        w = math.sqrt(max(0, 0.27 ** 2 - (i * 0.09) ** 2)); m.cone(F.p(i * 0.09, 0, 0.72 - w), F.p(i * 0.09, 0, 0.72 + w), 0.008, 0.008, CREAM, 'top', n=3, mat='gloss'); m.cone(F.p(-w, 0, 0.72 + i * 0.09), F.p(w, 0, 0.72 + i * 0.09), 0.008, 0.008, CREAM, 'top', n=3, mat='gloss')
    for a, b_, c in (((0.2, 1.4, 2.6), (0.75, 2.0, 3.5), NAVY), ((-0.9, 1.3, 2.3), (-1.65, 1.75, 3.0), C('#e0a02c')), ((1.0, 1.1, 1.9), (1.85, 1.6, 2.6), PLUM)):
        brolly_shut(m, b_, a, 0.11, c, 'top' if a[2] > 2.4 else 'body')

    # ---- the coat tree is its antlers
    pole([(0.42, 0.95, 2.7), (0.46, 0.98, 4.55)], ['tree'], 0.05, WOODL); m.ball((0.46, 0.98, 4.66), 0.085, BRS, 'tree', mat='gloss', sub=1)
    for i in range(6):
        a = math.tau * i / 6 + 0.25; dx, dy = math.cos(a), math.sin(a); z = 4.40 - 0.32 * (i % 2); m.tube([(0.46, 0.98, z - 0.08), (0.46 + dx * 0.26, 0.98 + dy * 0.26, z - 0.10), (0.46 + dx * 0.46, 0.98 + dy * 0.46, z + 0.12), (0.46 + dx * 0.44, 0.98 + dy * 0.44, z + 0.30)], [0.04, 0.036, 0.032, 0.026], WOOD, 'tree', fuse=None, mat='srfw_timber', n=5, sub=2)
        if i in (0, 3, 4):                                                                                    # hats
            hc, hb = ((C('#3a3444'), RED_), (C('#d9b070'), TEAL), (PLUM, MUST))[(0, 3, 4).index(i)]; p = V((0.46 + dx * 0.44, 0.98 + dy * 0.44, z + 0.20)); ax = V((dx * 0.5, dy * 0.5, 1)).normalized()
            m.lathe([(0, 0.0), (0.36, -0.02), (0.37, 0.01), (0.19, 0.035), (0.185, 0.12)], hc, 'tree', base=p, axis=ax, n=14, mat='srfw_cloth', thr=60); m.lathe([(0.192, 0.03), (0.19, 0.12)], hb, 'tree', base=p, axis=ax, n=14, mat='srfw_cloth', thr=60); m.lathe([(0.185, 0.12), (0.17, 0.26), (0.10, 0.30), (0, 0.27)], hc, 'tree', base=p, axis=ax, n=14, mat='srfw_cloth', thr=60)
    # a scarf left on it
    m.sheet(lambda u, v: V((0.70 + 0.35 * v + 0.05 * math.sin(v * 6), 1.10 + 0.5 * v, 4.30 - 1.25 * v + 0.25 * v * v)) + V((0.02, -0.12, 0.05)) * ((u - 0.5) * 2.2), 2, 14, 0.035, RED_, 'tree', mat='srfw_cloth', vc=lambda u, v: MUST if int(v * 14.01) % 4 < 2 else RED_)

    # ---- one umbrella is open, indoors. That is where the luck went.
    F = Fr((-0.95, 1.0, 2.7), (-16, -30, 0)); tip = 1.62; RU = 0.98
    def can(u, v):
        g = (u * 8) % 1.0; sc = math.sin(math.pi * g); r = RU * v * (1 - 0.10 * sc * v); a = math.tau * u; return F.p(r * math.cos(a), r * math.sin(a), tip - 0.46 * v ** 1.9 - 0.05 * sc * v)
    m.sheet(can, 32, 4, 0.02, TEAL, 'brol', closed=True, mat='srfw_cloth', flip=True, thr=50, back=0.6, vc=lambda u, v: BRS if v > 0.96 else ((TEAL, CREAM)[int(u * 7.999) % 2]))
    m.cyl(F.p(0, 0, -0.1), F.p(0, 0, tip + 0.18), 0.026, STEEL, 'brol', n=6, mat='gloss')

    # ---- the bear
    B0 = V((0, -0.40, 3.12)); bb = lambda x, y, z: B0 + V((x, y, z)); m.group('br', voxel=0.028, tris=1500, smooth=3)
    fz = lambda c, r, bn, col=BEAR: m.ell(c, r, col, bn, fuse='br', mat='srfw_cloth')
    fz(bb(0, 0, 0.26), (0.27, 0.23, 0.29), 'bear'); fz(bb(0, -0.03, 0.70), (0.26, 0.24, 0.23), 'bhead'); fz(bb(0, -0.23, 0.63), (0.12, 0.10, 0.09), 'bhead', light(BEAR, 0.45))
    for k, sx in (('L', 1), ('R', -1)):
        fz(bb(sx * 0.20, 0.0, 0.89), (0.10, 0.06, 0.10), 'bhead'); m.cap(bb(sx * 0.17, -0.10, 0.08), bb(sx * 0.27, -0.42, 0.06), 0.11, 0.12, BEAR, 'bear', fuse='br', mat='srfw_cloth'); m.cap(bb(sx * 0.21, -0.06, 0.40), bb(sx * 0.34, -0.33, 0.44), 0.085, 0.09, BEAR, 'barm' + k, fuse='br', mat='srfw_cloth')
        m.lathe([(0.085, 0), (0.08, 0.02), (0, 0.025)], light(BEAR, 0.5), 'bear', base=bb(sx * 0.28, -0.535, 0.06), axis=(0.2 * sx, -1, 0.05), n=9, mat='srfw_cloth', thr=40)
    m.paint(bb(0, -0.22, 0.26), (0.17, 0.12, 0.2), light(BEAR, 0.45), 1.0, group='br'); m.sculpt('br', s_lumps(9, 0.010))
    m.ball(bb(0.10, -0.235, 0.765), 0.045, INK, 'bhead', mat='gloss', sub=1); button(m, bb(-0.10, -0.245, 0.77), (-0.15, -1, 0.15), 0.075, C('#e8e0f0'), 'bhead', 4, None, cross=False); m.ball(bb(0, -0.335, 0.675), (0.045, 0.03, 0.032), INK, 'bhead', mat='gloss', sub=1)
    m.rope([bb(0.06, -0.325, 0.585), bb(0, -0.33, 0.60), bb(-0.07, -0.322, 0.565)], 0.012, INK, 'bhead', n=3)
    pc = m.lathe([(0.22, 0), (0.24, 0.05), (0.27, 0.15), (0.20, 0.19), (0, 0.18)], NAVY, 'bhead', base=bb(0, -0.02, 0.86), axis=(0.10, -0.10, 1), n=12, mat='srfw_cloth', thr=50); m.sheet(lambda u, v: bb((u - 0.5) * 0.36, -0.20 - 0.14 * v * math.sin(math.pi * (0.15 + 0.7 * u)), 0.87 - 0.03 * v), 6, 2, 0.02, INK, 'bhead', mat='gloss'); m.ball(bb(0, -0.27, 0.97), (0.05, 0.02, 0.05), BRS, 'bhead', mat='gloss', sub=1)      # the driver's cap
    for sx, bn, e in ((1, 'barmL', (0.80, -0.62, 3.40)), (-1, 'barmR', (-0.76, -0.55, 3.22))):                   # reins
        p = bb(sx * 0.35, -0.36, 0.45); m.rope([p, p.lerp(V(e), 0.5) + V((0, -0.05, -0.14)), V(e)], 0.018, RED_, 'top', n=4, sub=2)

    # ---- cloth round the bottom, tags
    GAR = (RED_, NAVY, MUST, TEAL, PLUM, CORAL, OLIVE, PINK)
    m.skirt = None
    skirt(m, (0, 0.52, 1.22), (1.28, 0.98), (1.42, 1.18), 0.74, PLUM, 'body', n=30, rows=3, k=11, amp=0.07, rag=0.5, a0=-42, a1=222, th=0.03, seed=8, vc=lambda u, v: tuple(x * (1.05 - 0.45 * v) * (1.2 if int(u * 60) % 2 else 0.85) for x in GAR[int(u * 11.99) % 8]))
    bigtag(m, m.bones['tag'][0], 'tag', (0.05, -1, 0.12), 0.40, 0.50, [('LOST', 0.105, 0.0, RED)], string=0.10)
    bigtag(m, (-2.0, -1.62, 1.12), 'fistR', (0, -1, 0.25), 0.48, 0.66, [('NOT', 0.13, -0.02, INK), ('MINE', 0.13, -0.24, INK)], string=0.10)
    bigtag(m, (1.14, -1.06, 2.95), 'eyeL', (0, -1, 0.1), 0.34, 0.42, [('?', 0.2, -0.12, RED)], string=0.06, col=C('#ffc7cf'))
    _tally(m)

    # ---- motion
    OPEN = 74

    def doors(a, b_=None):
        return {'doorL': R(0, 0, a), 'doorR': R(0, 0, -(a if b_ is None else b_))}

    def bulb(k=1.0, j=None):
        return {'bulbL': P(s=k), 'bulbR': P(s=k if j is None else j)}

    def junk(t, f=1, a=3.0):
        return {'tree': R(a * sn(t * f, 0.1), a * 1.3 * sn(t * f, 0.35), 0), 'brol': R(a * sn(t * f, 0.5), a * sn(t * f, 0.2), a * 3 * sn(t * f, 0.4)), 'tag': R(5 * sn(t * f, 0.3), 7 * sn(t * f, 0.1), 0)}

    def idle(t):                                           # it breathes through the doors; the glove feels about; the bear salutes
        br = sn(t); look = seg(t, 0.10, 0.18) - seg(t, 0.44, 0.52); bl = 1 - 0.92 * bump(t, 0.60, 0.615, 0.63) - 0.7 * bump(t, 0.635, 0.65, 0.67); sal = bump(t, 0.68, 0.76, 0.92)
        return merge({'body': P((0, 0, 0.02 * br), (0, 1.2 * sn(t, 0.2), 0), (1 + 0.012 * br, 1 + 0.012 * br, 1 + 0.018 * br)), 'top': R(1.5 * br, 2.0 * sn(t, 0.15), 0), 'ward': R(-3 + 1.5 * br, 0, 0), 't1': R(-4 + 4 * sn(t * 2), 0, 9 * sn(t)), 't2': R(6 * sn(t * 2, 0.2), 0, 13 * sn(t, -0.1)), 't3': R(-10 + 14 * sn(t * 2, 0.35), 0, 18 * sn(t, -0.2)),
                      'stL': R(3 * br, 0, 0), 'eyeL': R(4 * sn(t, 0.2), 0, 20 * look), 'stR': R(0, 3 * br, 0), 'stR2': R(0, 4 * sn(t, 0.3), 0), 'eyeR': R(-4 * sn(t, 0.3), 0, 12 * look - 14 * bump(t, 0.72, 0.8, 0.95)), 'armL': R(3 * br, -2 * br, 0), 'foreL': R(4 * sn(t, 0.2), 0, 0), 'fg1': R(0, 0, 6 * sn(t * 2)), 'fg2': R(0, 0, -6 * sn(t * 2)), 'armR': R(2 * sn(t, 0.4), 2 * br, 0),
                      'bhead': R(3 * sn(t * 2), 0, 14 * look), 'barmR': R(-105 * sal, 0, 26 * sal), 'glim': P(s=(1, 1, 1 + 0.1 * br))}, doors(OPEN + 9 * br, OPEN - 6 + 9 * sn(t, 0.1)), bulb(bl), junk(t))

    def move(t):                                           # it does not so much walk as keep nearly falling over in one direction
        s = sn(t); lift = lambda ph: max(0.0, sn(t, ph))
        return merge({'body': T(0.10 * s, 0, 0.05 * abs(sn(t, 0.25)), 5 + 2 * sn(t * 2), 7 * s, 5 * sn(t, 0.25)), 'top': R(-2 * sn(t * 2, 0.2), -5 * sn(t, -0.05), 0), 'ward': R(-3, 2 * sn(t, 0.1), 0), 'legL': T(0, -0.30 * sn(t, 0.25) * 1.0, 0.20 * lift(0.5), 14 * sn(t, 0.25), -5 * s, 0), 'legR': T(0, 0.30 * sn(t, 0.25), 0.20 * lift(0.0), -14 * sn(t, 0.25), -5 * s, 0),
                      'armL': R(18 * sn(t, 0.25), -4, 0), 'foreL': R(-8 + 6 * s, 0, 0), 'armR': R(-18 * sn(t, 0.25), 4, 0), 'foreR': R(-6 - 6 * s, 0, 0), 't1': R(-6, 0, 12 * sn(t, 0.1)), 't2': R(8 * sn(t * 2), 0, 16 * s), 't3': R(10 * sn(t * 2, 0.2), 0, 20 * sn(t, -0.1)), 'eyeL': R(5 * sn(t * 2, 0.2)), 'eyeR': R(5 * sn(t * 2, 0.4)), 'stL': R(4 * sn(t * 2, 0.1), 3 * s, 0), 'stR': R(4 * sn(t * 2, 0.3), 3 * s, 0),
                      'bear': T(0, 0, 0.05 * abs(s), 0, 4 * s, 0), 'barmL': R(-30 + 22 * sn(t * 2)), 'barmR': R(-30 + 22 * sn(t * 2)), 'bhead': R(5 * sn(t * 2, 0.2))}, doors(OPEN - 14 + 22 * sn(t * 2), OPEN - 14 + 22 * sn(t * 2, 0.15)), bulb(), junk(t, 1, 6))

    def attack(t):                                         # trunk up, trunk down, and the doors go bang
        w = bump(t, 0.0, 0.14, 0.32); k = seg(t, 0.15, 0.33) * (1 - seg(t, 0.55, 1.0)); shut = bump(t, 0.20, 0.33, 0.62)
        return merge({'body': T(0, 0.10 * w - 0.42 * k, 0.05 * w - 0.05 * k, -9 * w + 15 * k, 0, -10 * w + 12 * k), 'top': R(-6 * w + 9 * k), 'ward': R(-10 * w + 9 * k), 'armR': R(-120 * w + 14 * k, 14 * w, 0), 'foreR': R(-30 * w + 8 * k), 'armL': R(-62 * w + 10 * k, -16 * w, -22 * k), 'foreL': R(-20 * w, 0, -16 * k), 'fg1': R(0, 0, -16 * w + 14 * k), 'fg2': R(0, 0, 16 * w - 14 * k),
                      't1': R(-20 * w - 16 * k), 't2': R(-26 * k), 't3': R(-30 * k), 'eyeL': R(-12 * w + 8 * k), 'eyeR': R(-12 * w + 8 * k), 'barmL': R(-80 * w), 'barmR': R(-80 * w), 'tree': R(-8 * w + 12 * k), 'brol': R(-8 * w + 14 * k)}, doors(OPEN + 34 * w - 66 * shut), bulb(1 + 0.12 * k))

    def hit(t):
        k = bump(t, 0, 0.22, 1.0)
        return merge({'body': T(0.04 * k, 0.16 * k, 0, -8 * k, 3 * k, 7 * k), 'top': R(-7 * k, 5 * k, 0), 'ward': R(-5 * k), 'stL': R(-14 * k), 'stR': R(-12 * k), 'eyeL': R(-14 * k, 0, 12 * k), 'eyeR': R(-10 * k, 0, -14 * k), 'armL': R(-16 * k, -12 * k, 0), 'armR': R(-14 * k, 10 * k, 0), 't1': R(-22 * k), 't2': R(-20 * k), 'bear': T(0, 0, 0.12 * k, -8 * k), 'barmL': R(-110 * k), 'barmR': R(-110 * k), 'tree': R(-14 * k, 10 * k, 0), 'brol': R(-12 * k, -10 * k, 0)}, doors(OPEN - 40 * k), bulb(1 - 0.5 * k, 1 - 0.8 * k))

    def cast(t):                                           # everything in the wardrobe wants out at once
        q = 0.5 + 0.5 * sn(t * 2); z = sn(t * 8)
        return merge({'body': T(0.012 * z, 0.06, 0.02 * q, -7), 'top': R(-3 + 1.2 * z, 1.2 * sn(t * 8, 0.3), 0), 'ward': R(-6 + 1.5 * z, 0.8 * z, 0), 'armL': R(-58 + 6 * sn(t), -26, 0), 'foreL': R(-18), 'armR': R(-58 + 6 * sn(t, 0.5), 26, 0), 'foreR': R(-14), 'fg1': R(0, 0, -14 + 8 * z), 'fg2': R(0, 0, 14 - 8 * z), 't1': R(-34 + 6 * sn(t * 4), 0, 20 * sn(t)), 't2': R(-40 + 10 * sn(t * 4, 0.2), 0, 20 * sn(t, -0.1)), 't3': R(-34 + 14 * sn(t * 4, 0.4), 0, 24 * sn(t, -0.2)),
                      'eyeL': R(-8 + 4 * z), 'eyeR': R(-8 - 4 * z), 'glim': P(s=1.12 + 0.12 * q), 'barmL': R(-120 + 14 * sn(t * 4)), 'barmR': R(-120 + 14 * sn(t * 4, 0.5)), 'bear': T(0, 0, 0.03 * abs(z))}, doors(112 + 5 * z, 112 - 5 * z), bulb(1.05 + 0.08 * z), junk(t, 4, 4))

    def rage(t):
        s = sn(t * 2)
        return merge({'body': T(0.05 * s, 0, 0.04 * abs(s), 3, 4 * s, 3 * sn(t)), 'top': R(2 * sn(t * 4), -4 * s, 0), 'ward': R(-4 + 3 * sn(t * 4)), 'armL': R(-30 + 14 * s, -10, 0), 'armR': R(-30 - 14 * s, 10, 0), 't1': R(-16, 0, 16 * s), 't2': R(-12, 0, 20 * sn(t * 2, -0.1)), 't3': R(-10, 0, 24 * sn(t * 2, -0.2)), 'eyeL': R(0, 0, 10 * s), 'eyeR': R(0, 0, -10 * s), 'barmL': R(-100 + 20 * sn(t * 4)), 'barmR': R(-100 + 20 * sn(t * 4, 0.5))},
                     doors(58 + 34 * sn(t * 4), 58 + 34 * sn(t * 4)), bulb(1 + 0.1 * sn(t * 6)), junk(t, 2, 6))
    m.clip('idle', 4.0, idle, True); m.clip('move', 1.5, move, True); m.clip('attack', 0.62, attack, False); m.clip('hit', 0.36, hit, False); m.clip('cast', 1.6, cast, True); m.clip('rage', 1.2, rage, True)

    def last(t):                                           # the lights go first
        fl = 1.0 if t < 0.05 else (0.15 if int(t * 60) % 2 else 1.0) if t < 0.22 else 0.001
        return merge({'body': R(-7 * bump(t, 0, 0.1, 0.24), 5 * sn(t * 7) * (1 - seg(t, 0, 0.25)), 0), 'doorL': R(0, 0, OPEN + 60 * seg(t, 0.1, 0.4)), 'doorR': R(0, 0, -(OPEN + 40 * seg(t, 0.12, 0.45))), 'bulbL': P(s=fl), 'bulbR': P(s=fl), 'glim': P(s=max(0.001, 1 - seg(t, 0.2, 0.5))), 't1': R(-20 * bump(t, 0, 0.15, 0.5) + 14 * seg(t, 0.4, 0.7)), 't2': R(10 * seg(t, 0.4, 0.7)), 'barmL': R(-120 * bump(t, 0.05, 0.25, 0.62)), 'barmR': R(-120 * bump(t, 0.05, 0.25, 0.62)), 'fg1': R(0, 0, -30 * seg(t, 0.3, 0.6)), 'fg2': R(0, 0, 34 * seg(t, 0.3, 0.6))})
    scatter2(m, {'body': ((0, 0.45, 0.10), (4, -6, 8), 0.20, 0.50), 'top': ((0.15, 0.75, 1.10), (-12, 14, -18), 0.24, 0.56), 'ward': ((0.05, -1.15, 0.42), (-58, 6, -8), 0.18, 0.48, dict(hop=0.08)), 'legL': ((1.25, 0.1, 0.62), (0, 32, 26), 0.18, 0.40), 'legR': ((-1.25, 0.1, 0.62), (0, -30, -24), 0.18, 0.40),
                 'armL': ((1.55, 0.35, 1.05), (10, 24, 20), 0.18, 0.48), 'foreL': ((2.35, 0.0, 0.42), (6, 10, 28), 0.18, 0.44), 'handL': ((2.55, -0.75, 0.30), (-4, 0, 30), 0.2, 0.46), 'armR': ((-1.55, 0.35, 1.0), (8, -26, -16), 0.16, 0.46), 'foreR': ((-2.35, 0.1, 0.40), (30, -8, -24), 0.16, 0.42), 'fistR': ((-2.55, -0.95, 0.76), (-18, 0, -30), 0.14, 0.38, dict(hop=0.12)),
                 'stL': ((1.45, -0.5, 1.05), (38, 16, 14), 0.24, 0.60), 'stR': ((-1.4, -0.5, 1.0), (30, -18, -10), 0.22, 0.58), 'tree': ((0.75, 1.2, 1.0), (-52, 40, 0), 0.26, 0.62), 'brol': ((-1.5, 1.35, 0.8), (-10, -40, 0), 0.26, 0.66), 'bear': ((0.05, 0.05, 1.62), (-6, 5, 10), 0.34, 0.66, dict(arc=0.45, hop=0.10))}, 2.0, extra=last)
