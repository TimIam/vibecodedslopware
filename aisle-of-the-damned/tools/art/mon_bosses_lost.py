"""The Lost & Found's own two mid bosses (see monsters.py): The Odd Sock and The Heap of Unclaimed Things.
Madam Claimtag, who keeps them both, lives in mon_bosses_b.py. Second-edition kit (monlib_b.py)."""
import math, random
from monlib_b import *
from monlib_b import _wm, _eul, _frame, _resample
from monlib import _rotm, _align
from monlib_d import FONT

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
    m.ao = 0.5; m.cool = 0.14; up = 0.72; O = lambda x, y, z: V((x, y, z + up))
    # ---- skeleton
    m.bone('body', O(0, 0.38, 1.75)); m.bone('cuff', O(0, 0.32, 1.45), 'body'); m.bone('hem', O(0, 0.2, 0.75), 'cuff'); m.bone('chest', O(0, 0.5, 2.4), 'body'); m.bone('neck', O(0, 0.45, 3.0), 'chest'); m.bone('head', O(0, 0.1, 3.5), 'neck'); m.bone('jaw', O(0, 0.05, 3.32), 'head')
    m.bone('btnL', O(0.42, -1.24, 4.38), 'head'); m.bone('btnR', O(-0.40, -1.32, 4.24), 'head'); m.bone('tag', O(0.05, -0.38, 2.36), 'chest'); m.bone('peg', O(0.12, 0.62, 4.0), 'head')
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
        m.ball(O(sx, -0.52, 3.26 + 0.03 * (sx > 0)), r, C('#ffd84a'), 'head', mat='glow', sub=1)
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

    _scale(m, 0.9); _tally(m)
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
        return merge({'body': T(0, 0, 0.10 * sn(t * 2) + 0.07 * sob), 'head': R(8 - 6 * sob, 0, 14 * look), 'neck': R(4 - 3 * sob, 0, 6 * look), 'jaw': R(5 + 4 * sn(t * 2, 0.2) + 14 * sob, 0, 0),
                      'armL': R(4 * sn(t * 2, 0.1), -5 * sn(t * 2), 0), 'foreL': R(6 * sn(t * 2, 0.2), 0, -16 * look), 'handL': R(5 * sn(t * 3), 0, -20 * look), 'armR': R(5 * sn(t * 2, 0.6), 5 * sn(t * 2, 0.5), 0), 'foreR': R(6 * sn(t * 2, 0.7), 0, 14 * look), 'handR': R(-6 * look + 5 * sn(t * 3, 0.4), 0, 22 * look)},
                     wave(t, 3.0, 2), loose(t, 4, 9), strays(t, 3), nip(t, 0, 24, 6), OFF)

    def move(t):
        return merge({'body': T(0, 0, 0.12 * sn(t * 2), 16, 0, 0), 'chest': R(6), 'head': R(-16), 'jaw': R(10 + 5 * sn(t * 4)), 'cuff': R(8), 'hem': R(12), 'armL': R(-10 + 10 * sn(t * 2), 0, 0), 'armR': R(-10 + 10 * sn(t * 2, 0.5), 0, 0), 'foreL': R(8 * sn(t * 2, -0.1)), 'foreR': R(8 * sn(t * 2, 0.4))},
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
             'btnR': R(0, 0, 0), 'zap': P(s=TINY), 'orb': R(0, 0, 40 * seg(t, 0, 0.4))}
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
