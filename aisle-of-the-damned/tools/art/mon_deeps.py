"""The mushroom people of the Fungal Deeps (see monsters.py): deep sporeling, spore hulk, glowbat, morel stalker.
They live in the dark, so each kind has a light of its own colour: mint, lime, rose, amber. Kit: monlib_b.py."""
import math, random
from monlib_b import *
from monlib_b import _hash, _align

CAPM, GILLM, SKINM = 'srfw_mushroom_cap', 'srfw_mushroom_gill', 'srfw_skin'


def dot(m, p, n, r, col, bone, h=0.5, mat='glow', k=7):
    """A soft raised spot on a skin."""
    n = V(n).normalized()
    m.lathe([(r, -0.012), (r * 0.94, r * h * 0.45), (r * 0.55, r * h), (0, r * h * 1.15)], col, bone, base=p, axis=n, n=k, mat=mat, thr=180)


def hand(m, bone, off, rot=(0, 0, 0)):
    """An '@' target for legs() used on an arm: the wrist moves by off and turns by rot about itself, not about the floor."""
    c = m.bones[bone][0]; ball, heel = m.sole; piv = V((0, -ball if rot[0] > 0 else heel, -c.z)); Rf = Euler([rad(a) for a in rot], 'XYZ').to_matrix()
    o = V(off) - (piv - Rf @ piv); return P((o.x, o.y, o.z), rot)


def drop(m, p, r, col, bone, mat='glow'):
    """A hanging light: a small bulb, fat end down."""
    p = V(p); m.lathe([(0, r * 1.5), (r * 0.45, r * 0.8), (r, 0), (r * 0.7, -r * 0.72), (0, -r)], col, bone, base=p, n=7, mat=mat, thr=180)


def grin(m, pts, n, L, r, bone, col=C('#efe6cc'), up=False, jag=0.35, seed=1, mat=GILLM, out=(0, -1, 0)):
    """Peg teeth along a mouth line."""
    rnd = random.Random(seed); P_ = [V(p) for p in pts]; F_ = []
    for i in range(len(P_) - 1):
        for j in range(8):
            F_.append(P_[i].lerp(P_[i + 1], j / 8))
    F_.append(P_[-1])
    for i in range(n):
        p = F_[int((i + 0.5) / n * (len(F_) - 1))]; k = 1 + rnd.uniform(-jag, jag); d = V((rnd.uniform(-0.12, 0.12), 0, 1 if up else -1))
        m.cone(p - d * r * 0.4, p + d * L * k, r, r * 0.35, col, bone, n=5, mat=mat, thr=40)


# ------------------------------------------------------------------ mon_deep_sporeling
# The hat is three sizes too big and it knows. Under it: two lamps for eyes, more grin than face, and a row of little
# gill lights on threads that swing when it waddles. Still wearing the tag from the Returns desk.

@model('mon_deep_sporeling', tris=8200, size=1.2)
def mon_deep_sporeling(m):
    b(m)
    CAPC = C('#6a45c4'); HI = C('#c06ae0'); RIM = C('#33207a'); STEM = C('#d6cbe2'); FLUSH = C('#a47cc0'); GILL = C('#b9a6e0'); GL = C('#4dffc8'); INK = C('#1b1030')
    m.dirt = (C('#4a3d5c'), 0.2, 0.5); m.alias = {'srfw_paper': SKINM, GILLM: SKINM}
    m.bone('body', (0, 0.02, 0.24)); m.bone('cap', (0, 0.06, 0.66), 'body'); m.bone('tip', (0, 0.2, 1.1), 'cap'); m.bone('eyes', (0, -0.06, 0.5), 'body'); m.bone('jaw', (0, -0.1, 0.36), 'body')
    m.bone('tag', (0.17, -0.2, 0.33), 'body')
    stumps(m, (0.14, 0.02, 0.24), (0.16, -0.03, 0.155), (0.165, 0.01, 0.075), 0.1, 0.08)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, (sx * 0.25, -0.02, 0.44), 'body'); m.bone('fore' + nm, (sx * 0.39, -0.09, 0.36), 'arm' + nm)
    # ---- a pear of a body
    g = m.group('stem', voxel=0.0125, tris=2300, smooth=4)
    m.lathe([(0, 0.14), (0.2, 0.15), (0.3, 0.24), (0.31, 0.34), (0.27, 0.46), (0.235, 0.58), (0.2, 0.72), (0.17, 0.86), (0, 0.9)], STEM, 'body', n=20, fuse=g, mat=SKINM, thr=180)
    m.ell((0, -0.2, 0.335), (0.19, 0.1, 0.075), STEM, 'jaw', fuse=g, mat=SKINM)                      # the under lip
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.ell((sx * 0.17, -0.18, 0.43), (0.07, 0.06, 0.055), STEM, 'body', fuse=g, mat=SKINM)        # cheeks
        m.tube([(sx * 0.2, 0, 0.47), (sx * 0.31, -0.03, 0.42), (sx * 0.39, -0.09, 0.355), (sx * 0.4, -0.18, 0.33)], [0.055, 0.05, 0.055, 0.052], STEM, fuse=g, mat=SKINM, n=8, bones=['body', 'arm' + nm, 'fore' + nm, 'fore' + nm])
        for k in (-1, 0, 1):
            m.cap((sx * 0.4 + k * 0.03, -0.18, 0.33), (sx * 0.405 + k * 0.052, -0.25 + 0.012 * abs(k), 0.315), 0.024, 0.019, STEM, 'fore' + nm, fuse=g, mat=SKINM)
        m.tube([(sx * 0.14, 0.02, 0.25), (sx * 0.16, -0.02, 0.16), (sx * 0.165, 0.0, 0.08)], [0.09, 0.08, 0.075], STEM, fuse=g, mat=SKINM, n=8, bones=['leg' + nm, 'shin' + nm, 'foot' + nm])
        m.ell((sx * 0.175, -0.06, 0.05), (0.09, 0.125, 0.05), STEM, 'foot' + nm, rot=(0, 0, sx * 16), fuse=g, mat=SKINM)
    MO = [(-0.2, -0.19, 0.425), (-0.12, -0.27, 0.375), (0, -0.3, 0.362), (0.12, -0.27, 0.375), (0.2, -0.19, 0.425)]
    m.sculpt(g, s_groove(MO, 0.022, 0.055)); m.sculpt(g, s_ridge(11, 0.006, seed=4)); m.sculpt(g, s_wrinkle((0, 0.1, 0.24), (0, 0, 1), 0.05, 0.008, 0.2))
    for sx in (1, -1):
        m.sculpt(g, s_bulge((sx * 0.095, -0.245, 0.52), 0.075, -0.035)); m.paint((sx * 0.095, -0.23, 0.515), (0.1, 0.1, 0.095), INK, 0.9, 0.62, group=g)
        m.paint((sx * 0.19, -0.2, 0.43), 0.075, C('#e27fb8'), 0.6, group=g)
    for a, b_ in zip(MO, MO[1:]):
        for j in range(3):
            m.paint(V(a).lerp(V(b_), j / 3) + V((0, 0.02, 0)), 0.042, INK, 1.0, 0.6, group=g)
    m.paint((0, 0, 0.86), (0.34, 0.34, 0.24), INK, 0.85, group=g); m.paint((0, 0.05, 0.2), (0.36, 0.36, 0.13), FLUSH, 0.6, group=g)
    grin(m, [(-0.165, -0.22, 0.42), (-0.1, -0.268, 0.4), (0, -0.29, 0.392), (0.1, -0.268, 0.4), (0.165, -0.22, 0.42)], 9, 0.034, 0.017, 'body', seed=3)
    grin(m, [(-0.13, -0.25, 0.362), (0, -0.292, 0.342), (0.13, -0.25, 0.362)], 6, 0.03, 0.016, 'jaw', up=True, seed=6)
    for sx, r in ((1, 0.062), (-1, 0.05)):                                                            # one eye bigger than the other
        c = V((sx * 0.097, -0.222, 0.517)); d = V((sx * 0.18, -1, 0.12)).normalized()
        m.lathe([(r * math.sin(rad(a)), r * math.cos(rad(a))) for a in (112, 85, 58, 30, 0)], GL, 'eyes', base=c, axis=d, n=11, mat='glow', thr=180)
        m.lathe([(r * 0.36, 0), (r * 0.3, r * 0.12), (0, r * 0.16)], INK, 'eyes', base=c + d * r * 0.92 + V((-sx * 0.012, 0, 0.006)), axis=d, n=8, mat=GILLM, thr=180)
    # ---- the hat: a drooping bell with a bent tip
    CT = Euler((rad(-31), rad(6), 0)).to_matrix(); O = V((0, 0.1, 0.775)); cq = lambda p: O + CT @ V(p); A = CT @ V((0, 0, 1))
    g = m.group('cap', voxel=0.0165, tris=2300, smooth=3)
    PR = [(0.0, 0.05), (0.2, 0.03), (0.36, -0.05), (0.455, -0.15), (0.505, -0.185), (0.53, -0.13), (0.505, 0.0), (0.425, 0.14), (0.3, 0.26), (0.18, 0.35), (0.1, 0.44), (0, 0.47)]
    m.lathe(PR, CAPC, 'cap', base=O, axis=A, n=30, fuse=g, mat=CAPM, thr=180)
    m.tube([cq((0, 0.0, 0.3)), cq((0, 0.03, 0.44)), cq((0.03, 0.13, 0.55)), cq((0.06, 0.24, 0.53))], [0.17, 0.105, 0.062, 0.04], CAPC, fuse=g, mat=CAPM, n=9, bones=['cap', 'tip', 'tip', 'tip'])
    Oi, Ci = np.array(O), np.array(CT.transposed())

    def rim(P_, N_):                                                                                  # pleats: the hem hangs in soft folds
        q = (P_ - Oi) @ Ci.T; a = np.arctan2(q[:, 1], q[:, 0]); k = sstep(np.hypot(q[:, 0], q[:, 1]), 0.27, 0.5)
        return np.outer((0.032 * np.sin(a * 5 + 0.8) + 0.016 * np.sin(a * 11)) * k, np.array(A))
    m.sculpt(g, rim); m.sculpt(g, s_lumps(3.4, 0.02, seed=9)); m.sculpt(g, s_ridge(8, 0.006, seed=2))
    m.paint(cq((0, 0, -0.17)), (0.66, 0.66, 0.15), RIM, 0.85, group=g); m.paint(cq((0, 0, 0.36)), (0.34, 0.34, 0.24), HI, 0.7, group=g); m.paint(cq((0.05, 0.22, 0.54)), 0.14, light(HI, 0.45), 0.8, group=g)
    m.paint(O + A * -0.05, (0.34, 0.34, 0.1), INK, 0.9, group=g)
    for i, (rr, a, s) in enumerate(((0.2, 5.2, 0.062), (0.24, 0.3, 0.05), (0.25, 1.9, 0.056), (0.23, 3.5, 0.048), (0.37, 4.4, 0.055), (0.385, 5.55, 0.066), (0.37, 0.95, 0.055), (0.385, 2.6, 0.06), (0.37, 3.6, 0.042), (0.46, 4.95, 0.04), (0.47, 6.15, 0.036), (0.47, 1.6, 0.04), (0.465, 3.1, 0.036), (0.46, 0.45, 0.03), (0.29, 4.75, 0.03), (0.3, 1.15, 0.028))):
        z = 0.0 + 0.36 * (1 - (rr / 0.52) ** 1.7); p = cq((rr * math.cos(a), rr * math.sin(a), z)); n = (CT @ V((math.cos(a) * rr * 1.7, math.sin(a) * rr * 1.7, 0.55))).normalized()
        m.stud('cap', p, n, lambda q, nn, s=s: dot(m, q, nn, s, GL, 'cap', 0.42))
    # gills over a lit hollow
    m.lathe([(0.2, 0.0), (0.33, -0.06), (0.43, -0.145)], GL, 'cap', base=O - A * 0.02, axis=A, n=24, mat='lamp', thr=180)
    for i in range(30):
        a = math.tau * i / 30; u = V((math.cos(a), math.sin(a), 0))
        m.fin([cq(u * 0.19 + V((0, 0, 0.02))), cq(u * 0.34 + V((0, 0, -0.055))), cq(u * 0.445 + V((0, 0, -0.15))), cq(u * 0.4 + V((0, 0, -0.17))), cq(u * 0.21 + V((0, 0, -0.07)))], 0.013, GILL, 'cap', mat=GILLM)
    # little lights on threads all round the hem
    for i, (a, L, r) in enumerate(((4.05, 0.1, 0.026), (5.35, 0.13, 0.03), (5.95, 0.07, 0.022), (0.75, 0.12, 0.028), (1.7, 0.08, 0.022), (2.5, 0.13, 0.03), (3.35, 0.08, 0.024))):
        bn = m.bone('dr%d' % i, cq((0.47 * math.cos(a), 0.47 * math.sin(a), -0.17)), 'cap'); p = m.bones[bn][0]
        m.cone(p + V((0, 0, 0.02)), p - V((0, 0, L)), 0.007, 0.005, GILL, bn, n=4, mat=GILLM, cap=False); drop(m, p - V((0, 0, L + r)), r, GL, bn)
    # ---- the tag nobody came back for
    tagcard(m, (0.2, -0.265, 0.33), 'tag', d=(0.08, -0.12, -1), side=(1, 0.42, 0), s=1.15, col=C('#f2e2b4'), ink=C('#c8342c'), string=0.05)

    def lights(t, k=1.0, f=2):
        return {**{'dr%d' % i: R(9 * k * sn(t * f, i * 0.23), 9 * k * sn(t * f, i * 0.31 + 0.2), 0) for i in range(7)}, 'tag': R(6 * k * sn(t * f, 0.1), 8 * k * sn(t * f, 0.4), 0)}
    blink = lambda t, a: P(s=(1, 1, 1 - 0.94 * bump(t, a, a + 0.025, a + 0.055)))
    m.clip('idle', 2.8, lambda t: legs(m, merge({'body': P((0.012 * sn(t), 0, -0.012 + 0.012 * sn(t * 2)), (0, 3.5 * sn(t), 5 * sn(t, 0.2)), (1 + 0.015 * sn(t * 2, 0.5), 1 + 0.015 * sn(t * 2, 0.5), 1)), 'cap': T(0, 0, 0.012 * sn(t * 2, 0.12), 3 * sn(t * 2, 0.2) - 12 * pulse_(t, 0.56, 0.6, 0.72, 0.78), 5 * sn(t, 0.1), 0),
                                                 'tip': R(5 * sn(t * 2, 0.35), 9 * sn(t, 0.3), 0), 'eyes': P(s=(1, 1, blink(t, 0.3)[8] * blink(t, 0.56)[8])), 'jaw': R(5 * sn(t * 2, 0.6), 0, 0), 'armL': R(6 * sn(t, 0.1), 7 * sn(t * 2), 0), 'armR': R(-6 * sn(t, 0.1), -7 * sn(t * 2), 0)}, lights(t))), True)
    gait(m, dur=0.56, step=0.44, lift=0.1, stance=0.5, bob=0.045, crouch=0.02, sway=0.045, lean=6, roll=14, yaw=14, arm=34, fore=10, bend=6, heel=16, toe=26,
         extra=lambda t: merge({'cap': T(0, 0, 0.022 * sn(t * 2, 0.35), 7 * sn(t * 2, 0.3) - 3, -13 * sn(t, 0.42), 0), 'tip': R(10 * sn(t * 2, 0.1), 16 * sn(t, 0.2), 0), 'armL': R(0, -26, 0), 'armR': R(0, 26, 0)}, lights(t, 2.4)))
    # throws its whole hat at you, face first, mouth open
    WIND = {'body': T(0, 0.1, -0.07, -24, 0, 0), 'cap': T(0, 0, -0.05, -22, 0, 0), 'tip': R(18, 0, 0), 'jaw': R(16, 0, 0), 'armL': R(30, -60, 0), 'armR': R(30, 60, 0)}
    HIT = {'body': T(0, -0.24, -0.03, 46, 0, 0), 'cap': T(0, -0.02, 0.06, 6, 0, 0), 'tip': R(-34, 0, 0), 'jaw': R(26, 0, 0), 'eyes': P(s=1.25), 'armL': R(70, -20, 0), 'armR': R(70, 20, 0), '@L': T(0, -0.08, 0), '@R': T(0, 0.06, 0, 22)}
    m.clip('attack', 0.6, lambda t: legs(m, merge(seq(t, [(0, {}), (0.3, WIND, 'o'), (0.43, HIT, 'I'), (0.56, {**HIT, 'body': T(0, -0.22, -0.04, 38, 0, 0), 'cap': T(0, 0, 0, -10, 0, 0), 'tip': R(20, 0, 0)}, 'o'), (1, {})]), lights(t, 3.5 * bump(t, 0.2, 0.5, 1.1)))), False)
    # spore puff: puffs up, shakes its hat, the lights blaze
    CH = {'body': P((0, 0, 0.0), (-8, 0, 0), (1.1, 1.1, 1.04)), 'cap': T(0, 0, 0.03, -8, 0, 0), 'jaw': R(8, 0, 0), 'armL': R(-30, -80, 0), 'armR': R(-30, 80, 0)}
    m.clip('cast', 0.9, lambda t: legs(m, merge({k: list(v) for k, v in CH.items()}, {'cap': R(0, 9 * sn(t * 4), 10 * sn(t * 4, 0.25)), 'tip': R(0, 16 * sn(t * 4, 0.1), 0)}, lights(t, 3, 4))), True)
    m.clip('hit', 0.36, lambda t: legs(m, merge(seq(t, [(0, {}), (0.25, {'body': T(0, 0.07, -0.05, -18, 9, 0), 'cap': T(0, 0, 0.12, -16, 12, 16), 'tip': R(-20, 20, 0), 'jaw': R(20, 0, 0), 'eyes': P(s=(1.2, 1.2, 0.35)), 'armL': R(-50, -50, 0), 'armR': R(-50, 50, 0)}, 'o'), (0.6, {'cap': T(0, 0, -0.03, 8, 0, 0)}), (1, {})]), lights(t, 4 * bump(t, 0, 0.3, 1)))), False)
    # death: sits down hard, and the hat comes down over everything like a candle snuffer
    SIT = {'body': T(0, 0, -0.14), 'legL': R(-70, -20, 0), 'legR': R(-70, 20, 0)}; SQ = 0.45; cs = (1 / 1.1, 1 / 1.1, 1 / SQ)
    END = {**SIT, 'body': P((0, 0, -0.12), (0, 0, 0), (1.1, 1.1, SQ)), 'cap': P((0.02, -0.03, -0.56), (18, -10, 20), cs), 'tip': R(-40, 30, 0), 'eyes': P(s=(1, 1, 0.05)), 'armL': R(-10, 42, 0), 'armR': R(-10, -42, 0)}
    out_ = lambda t: {'dr%d' % i: P((0, 0, 0), (0, 0, 0), max(0.02, 1 - seg(t, 0.55 + i * 0.05, 0.62 + i * 0.05))) for i in range(7)}
    m.clip('death', 1.2, lambda t: merge(seq(t, [(0, {}), (0.12, {'body': T(0, 0.02, 0.04, -10, 0, 0), 'cap': T(0, 0, 0.16, -16, 0, 0), 'eyes': P(s=1.3), 'jaw': R(24, 0, 0), 'armL': R(-100, -30, 0), 'armR': R(-100, 30, 0)}, 'o'),
                                                 (0.36, {**SIT, 'cap': T(0, 0, 0.2, -10, 0, 8), 'eyes': P(s=1.2), 'armL': R(-90, -30, 0), 'armR': R(-90, 30, 0)}, 'I'), (0.58, END, 'I'), (0.68, {**END, 'cap': P((0.02, -0.03, -0.47), (26, -4, 20), cs)}, 'o'), (0.78, END, 'I'), (1, END)]), out_(t)), False)


def pulse_(t, a, b_, c, d):
    """0 -> 1 over a..b, held to c, back by d."""
    return seg(t, a, b_) * (1 - seg(t, c, d))


def cells(Q, seed=1):
    """Distance to the nearest and second nearest point of a jittered grid (n, 3): how far to a cell's wall."""
    i = np.floor(Q); d1 = np.full(len(Q), 9.0); d2 = np.full(len(Q), 9.0)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                j = i + (dx, dy, dz); c = j + 0.5 + 0.33 * np.stack([_hash(j[:, 0], j[:, 1], j[:, 2], seed + k) for k in range(3)], 1)
                d = np.linalg.norm(Q - c, axis=1); near = d < d1
                d2 = np.where(near, d1, np.minimum(d2, d)); d1 = np.where(near, d, d1)
    return d1, d2


def shelf(m, p, out, up, R, D, bone, seed=1, th=0.055, cup=0.05, cols=None, nu=10, nv=4, arc=100):
    """A bracket fungus: a half dish growing out of a surface, ringed like a tree from dark root to pale rim."""
    p, out = V(p), V(out).normalized(); out = (out - V((0, 0, 0.34))).normalized(); th *= 1.35; up = V(up); up = (up - out * up.dot(out)).normalized(); side = out.cross(up); ph = seed * 1.7
    cols = cols or SHELF
    def fn(u, v):
        a = rad(-arc + 2 * arc * u); w = v * (1 + 0.07 * math.sin(a * 4 + ph) + 0.05 * math.sin(a * 7 + ph * 2))
        return p + side * math.sin(a) * R * w + out * math.cos(a) * D * w + up * (cup * D * v * v + 0.09 * R * math.sin(a * 5 + ph) * v * v)
    return m.sheet(fn, nu, nv, lambda u, v: th * (1.25 - 0.75 * v), cols[2], bone, mat=CAPM, vc=lambda u, v: dark(cols[min(len(cols) - 1, int(round(v * nv)))], 0.92 + 0.16 * (int(u * nu) % 2)), back=0.72, thr=60)


SHELF = [C('#3a2018'), C('#8c3416'), C('#dc6a1e'), C('#f6a838'), C('#fff0c4')]


def tiny(m, p, d, s, bone, cap, stem=C('#e8dcc0'), glow=False):
    """A small mushroom growing on something bigger."""
    F = _align(V(d)); p = V(p); q = p + F @ V((0, 0, 0.12 * s))
    m.cone(p - F @ V((0, 0, 0.02)), q, 0.03 * s, 0.022 * s, stem, bone, n=6, mat=GILLM, cap=False)
    m.lathe([(0.02, -0.004), (0.082, -0.022), (0.09, 0.004), (0.062, 0.05), (0, 0.072)], cap, bone, base=q, axis=F @ V((0, 0, 1)), n=9, mat='glow' if glow else CAPM, scale=(s, s, s), thr=180)


# ------------------------------------------------------------------ mon_spore_hulk
# An ape made of what grows on dead trees. Shelf fungus for shoulders, enoki for tusks, and on its back a puffball that
# breathes, and that you should not be standing next to when it stops.

@model('mon_spore_hulk', tris=8900, size=2.1)
def mon_spore_hulk(m):
    b(m)
    MYC = C('#8a7268'); DEEP = C('#3a2a34'); PALE = C('#ded2c0'); PUFF = C('#f0e6b8'); SCAB = C('#8a4e20'); GL = C('#b8ff3a'); INK = C('#1d1418')
    m.dirt = (C('#3d3226'), 0.45, 0.6); m.alias = {'srfw_paper': SKINM, GILLM: SKINM}
    m.bone('body', (0, 0.42, 0.86)); m.bone('chest', (0, 0.18, 1.12), 'body'); m.bone('head', (0, -0.42, 1.42), 'chest'); m.bone('jaw', (0, -0.52, 1.28), 'head'); m.bone('puff', (0, 0.26, 1.5), 'chest'); m.bone('eyes', (0, -0.72, 1.43), 'head')
    m.sole = (0.16, 0.12)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        s_ = lambda x, y, z: V((sx * x, y, z))
        m.bone('arm' + nm, s_(0.54, -0.12, 1.48), 'chest'); m.bone('fore' + nm, s_(0.86, 0.1, 0.92), 'arm' + nm); m.bone('fist' + nm, s_(0.74, -0.34, 0.33), 'fore' + nm)
        m.bone('leg' + nm, s_(0.27, 0.5, 0.8), 'body'); m.bone('shin' + nm, s_(0.4, 0.22, 0.47), 'leg' + nm); m.bone('foot' + nm, s_(0.38, 0.5, 0.14), 'shin' + nm)
    g = m.group('hide', voxel=0.026, tris=3000, smooth=3, cavity=0.5); BM = 'srfw_bark'
    m.ell((0, 0.02, 1.32), (0.5, 0.42, 0.4), MYC, 'chest', fuse=g, mat=BM, sub=3); m.ell((0, 0.4, 0.98), (0.34, 0.32, 0.3), MYC, 'body', fuse=g, mat=BM)
    m.ell((0, -0.24, 1.16), (0.36, 0.25, 0.26), MYC, 'chest', fuse=g, mat=BM)
    m.ell((0, -0.58, 1.44), (0.27, 0.26, 0.24), MYC, 'head', fuse=g, mat=BM); m.ell((0, -0.72, 1.36), (0.2, 0.15, 0.13), MYC, 'head', fuse=g, mat=BM); m.cap((0, -0.2, 1.4), (0, -0.5, 1.42), 0.27, 0.22, MYC, 'head', fuse=g, mat=BM)
    m.ell((0, -0.68, 1.2), (0.275, 0.21, 0.105), MYC, 'jaw', fuse=g, mat=BM)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        s_ = lambda x, y, z: V((sx * x, y, z))
        m.tube([s_(0.42, -0.08, 1.5), s_(0.64, -0.06, 1.36), s_(0.8, 0.05, 1.12), s_(0.86, 0.1, 0.92)], [0.25, 0.25, 0.19, 0.16], MYC, fuse=g, mat=BM, n=10, bones=['chest', 'arm' + nm, 'arm' + nm, 'arm' + nm])
        m.tube([s_(0.86, 0.1, 0.92), s_(0.85, -0.06, 0.72), s_(0.79, -0.24, 0.5), s_(0.74, -0.34, 0.33)], [0.165, 0.205, 0.2, 0.17], MYC, 'fore' + nm, fuse=g, mat=BM, n=10)
        m.ell(s_(0.73, -0.38, 0.2), (0.2, 0.18, 0.19), MYC, 'fist' + nm, fuse=g, mat=BM)
        for k in range(4):
            m.ell(s_(0.6 + 0.088 * k, -0.53 + 0.02 * abs(k - 1.5), 0.13 + 0.01 * (k % 2)), (0.056, 0.08, 0.105), MYC, 'fist' + nm, fuse=g, mat=BM)
        m.tube([s_(0.22, 0.48, 0.86), s_(0.34, 0.34, 0.64), s_(0.4, 0.22, 0.46)], [0.23, 0.2, 0.15], MYC, 'leg' + nm, fuse=g, mat=BM, n=9)
        m.tube([s_(0.4, 0.22, 0.46), s_(0.4, 0.38, 0.28), s_(0.38, 0.5, 0.15)], [0.15, 0.135, 0.12], MYC, 'shin' + nm, fuse=g, mat=BM, n=9)
        m.ell(s_(0.39, 0.4, 0.09), (0.15, 0.24, 0.09), MYC, 'foot' + nm, fuse=g, mat=BM)
    m.sculpt(g, s_bark(0.03, across=7, along=1.6, axis=(0, 0.3, 1), seed=8, plates=0.35)); m.sculpt(g, s_lumps(2.4, 0.03))
    m.paint((0, 0.1, 0.95), (0.7, 0.7, 0.3), DEEP, 0.8, group=g); m.paint((0, -0.4, 1.1), (0.34, 0.24, 0.28), PALE, 0.7, group=g)
    for sx in (1, -1):
        m.sculpt(g, s_bulge((sx * 0.105, -0.8, 1.44), 0.085, -0.055)); m.paint((sx * 0.105, -0.8, 1.44), (0.1, 0.1, 0.085), INK, 1, 0.65, group=g)
        m.lathe([(0.064 * math.sin(rad(a)), 0.064 * math.cos(rad(a))) for a in (112, 80, 45, 0)], GL, 'eyes', base=(sx * 0.115, -0.775, 1.44), axis=(sx * 0.2, -1, 0.1), n=10, mat='glow', thr=180); m.lathe([(0.02, 0), (0.016, 0.01), (0, 0.014)], INK, 'eyes', base=(sx * 0.12, -0.838, 1.446), axis=(sx * 0.1, -1, 0.1), n=7, mat=SKINM, thr=180); m.paint((sx * 0.045, -0.87, 1.37), 0.035, INK, 1, 0.6, group=g)
        m.paint((sx * 0.74, -0.5, 0.12), (0.26, 0.22, 0.2), DEEP, 0.75, group=g); m.paint((sx * 0.86, 0.1, 0.92), 0.24, DEEP, 0.6, group=g)
    MO = [(-0.21, -0.72, 1.275), (-0.1, -0.86, 1.272), (0, -0.89, 1.268), (0.1, -0.86, 1.272), (0.21, -0.72, 1.275)]
    m.sculpt(g, s_groove(MO, 0.035, 0.07))
    for a, b_ in zip(MO, MO[1:]):
        for j in range(3):
            m.paint(V(a).lerp(V(b_), j / 3) + V((0, 0.03, 0)), 0.07, INK, 1, 0.6, group=g)
    grin(m, [(-0.12, -0.84, 1.24), (0, -0.87, 1.235), (0.12, -0.84, 1.24)], 5, 0.055, 0.03, 'jaw', up=True, seed=4, col=C('#e6d8ae'))
    for sx, n_ in ((1, 2), (-1, 3)):                                                                  # enoki tusks
        for k in range(n_):
            p = V((sx * (0.17 + 0.035 * k), -0.8 + 0.05 * k, 1.23)); d = V((sx * (0.25 + 0.25 * k), -0.35 + 0.2 * k, 1)).normalized(); L = (0.24, 0.17, 0.12)[k]
            m.tube([p, p + d * L * 0.5 + V((sx * 0.02, -0.02, 0)), p + d * L], [0.024, 0.018, 0.016], PUFF, 'jaw', fuse=None, mat=GILLM, n=6, sub=1)
            m.lathe([(0.012, -0.01), (0.042, -0.012), (0.04, 0.016), (0, 0.042)], C('#f6a838'), 'jaw', base=p + d * L, axis=d, n=8, mat=CAPM, thr=180)
    # ---- shelves: brow, crown, shoulder tiers, elbows, hips
    U = (0, 0, 1)
    shelf(m, (0, -0.62, 1.6), (0, -1, 0.3), U, 0.31, 0.24, 'head', 3, th=0.06)
    shelf(m, (0, -0.44, 1.68), (0, -1, 0.5), U, 0.22, 0.22, 'head', 5, th=0.05)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        s_ = lambda x, y, z: V((sx * x, y, z)); e = 0 if sx > 0 else 7
        shelf(m, s_(0.32, -0.08, 1.7), s_(1, -0.12, 0.3), U, 0.42, 0.44, 'chest', 1 + e, th=0.085, nu=12)
        shelf(m, s_(0.54, -0.1, 1.5), s_(1, -0.2, 0.06), U, 0.38, 0.38, 'arm' + nm, 2 + e, th=0.08, nu=12)
        shelf(m, s_(0.7, -0.02, 1.28), s_(1, 0.0, -0.12), U, 0.29, 0.3, 'arm' + nm, 3 + e, th=0.07)
        shelf(m, s_(0.86, 0.12, 0.82), s_(0.75, 0.8, 0.1), U, 0.22, 0.24, 'fore' + nm, 4 + e, th=0.06)
        shelf(m, s_(0.86, 0.0, 0.62), s_(1, 0.35, 0.05), U, 0.16, 0.18, 'fore' + nm, 5 + e, th=0.05, nu=8, nv=4)
        shelf(m, s_(0.3, 0.62, 1.02 + 0.06 * (sx > 0)), s_(0.7, 0.8, 0.1), U, 0.22, 0.26, 'body', 6 + e, th=0.06)
        shelf(m, s_(0.42, 0.16, 0.5), s_(0.4, -1, 0.2), U, 0.13, 0.13, 'leg' + nm, 8 + e, th=0.045, nu=8, nv=4)
    shelf(m, (0.04, 0.68, 0.94), (0, 1, 0.1), U, 0.24, 0.24, 'body', 11, th=0.06)
    # ---- the puffball
    g = m.group('puff', voxel=0.024, tris=1500, smooth=2, cavity=0.55); O = V((0, 0.3, 1.86)); Rx = (0.55, 0.54, 0.5)
    m.ell(O, Rx, PUFF, 'puff', fuse=g, mat=SKINM, sub=3); m.cap((0, 0.24, 1.5), (0, 0.28, 1.7), 0.4, 0.42, PUFF, 'puff', fuse=g, mat=SKINM)
    VENT = [((0.1, -0.5, 1), 0.105), ((-0.75, 0.0, 0.7), 0.07), ((0.85, 0.15, 0.55), 0.075), ((0.05, 0.85, 0.65), 0.085), ((-0.45, -0.75, 0.45), 0.055), ((0.55, -0.65, 0.3), 0.05), ((-0.6, 0.75, 0.2), 0.06)]
    on = lambda d: O + V([V(d).normalized()[i] * Rx[i] for i in range(3)])
    for d, r in VENT:
        p = on(d); n = V(d).normalized(); m.sculpt(g, s_bulge(p, r * 1.7, 0.075)); m.sculpt(g, s_bulge(p + n * 0.05, r * 0.85, -0.11)); m.paint(p + n * 0.02, r * 2.1, C('#d6e85a'), 0.85, 0.45, group=g); m.paint(p, r * 1.0, C('#6d8a1c'), 1, 0.6, group=g)
        m.stud('puff', p, n, lambda q, nn, r=r: m.lathe([(r * 1.05, -0.03), (r * 0.9, 0.024), (r * 0.5, 0.05), (0, 0.06)], GL, 'puff', base=q, axis=nn, n=9, mat='glow', thr=180))
    def scabs(P_, C_):
        d1, d2 = cells(P_ * 6.5, 5); k = sstep(d2 - d1, 0.1, 0.3) * sstep(P_[:, 2], 1.45, 1.8) * 0.95
        k = k * (1 - np.clip(sum(np.exp(-(np.linalg.norm(P_ - np.array(on(d)), axis=1) / (r * 2.0)) ** 4) for d, r in VENT), 0, 1))
        return C_ + (np.array(SCAB) - C_) * k[:, None]
    m.pattern(g, scabs); m.sculpt(g, lambda P_, N_: 0.018 * sstep((lambda c: c[1] - c[0])(cells(P_ * 6.5, 5)), 0.05, 0.25) * sstep(P_[:, 2], 1.5, 1.95))
    m.paint((0, 0.28, 1.45), (0.6, 0.6, 0.22), DEEP, 0.7, group=g)
    for p, d, s in (((0.36, 0.52, 1.5), (0.5, 0.7, 0.8), 1.2), ((0.46, 0.42, 1.44), (0.9, 0.4, 0.7), 0.85), ((-0.4, 0.5, 1.46), (-0.6, 0.7, 0.8), 1.1), ((-0.3, 0.62, 1.38), (-0.3, 1, 0.6), 0.8), ((0.24, -0.34, 1.62), (0.3, -0.6, 1), 0.8), ((-0.27, -0.3, 1.64), (-0.4, -0.5, 1), 1.0)):
        tiny(m, p, d, s, 'chest', C('#c8481e') if s > 0.9 else GL, glow=s <= 0.9)

    # ---------------------------------------------------------------- motion: four limbs on IK ('%L', '%R' = fists)
    def ape(p):
        fist = {'@' + k[1]: v for k, v in p.items() if k[0] == '%'}
        return legs(m, {**legs(m, {k: v for k, v in p.items() if k[0] != '%'}), **fist}, up='arm', lo='fore', ft='fist')
    beat = lambda t: 0.045 * sn(t) + 0.03 * max(0, sn(t * 2, 0.1)); puff = lambda t, k=1.0: {'puff': P(s=(1 + k * beat(t), 1 + k * beat(t), 1 + 1.3 * k * beat(t)))}
    m.clip('idle', 2.6, lambda t: ape(merge({'body': T(0.02 * sn(t), 0, -0.02 + 0.018 * sn(t), 0, 0, 0), 'chest': R(2.5 * sn(t, 0.1), 2 * sn(t), 0), 'head': R(4 * sn(t, 0.2), 0, 16 * (pulse_(t, 0.1, 0.18, 0.36, 0.46) - pulse_(t, 0.56, 0.64, 0.8, 0.9))), 'jaw': R(5 + 5 * sn(t, 0.3), 0, 0), 'eyes': P(s=(1, 1, 1 - 0.94 * bump(t, 0.47, 0.5, 0.53)))}, puff(t))), True)

    def move(t):
        c = math.cos(math.tau * t); c2 = math.cos(2 * math.tau * (t - 0.12))
        p = {'body': T(0.04 * c, 0, -0.05 + 0.035 * c2, 3 + 3 * c2, 5 * c, 7 * c), 'chest': R(-3 * c2, -7 * c, -13 * c), 'head': R(3 * c2, 4 * c, 8 * c), 'jaw': R(8 + 6 * c2, 0, 0)}
        for k, ph in (('@L', 0.5), ('@R', 0.0)):
            p[k] = feet_at(t + ph, 0.62, 0.13, 0.56, 10, 24)
        for k, ph in (('%L', 0.06), ('%R', 0.56)):
            f = feet_at(t + ph, 0.74, 0.2, 0.54, 0, 26); p[k] = f
        return ape(merge(p, puff(t * 2, 0.9)))
    m.clip('move', 0.8, move, True)
    # both fists up over the puffball, and down
    UP_ = {'body': T(0, 0.1, 0.06, -20, 0, 0), 'chest': R(-26, 0, 0), 'head': R(14, 0, 0), 'jaw': R(34, 0, 0), 'puff': P(s=1.18), '%L': hand(m, 'fistL', (-0.2, 0.1, 1.85), (-150, 0, 0)), '%R': hand(m, 'fistR', (0.2, 0.1, 1.85), (-150, 0, 0))}
    DN_ = {'body': T(0, -0.16, -0.14, 20, 0, 0), 'chest': R(20, 0, 0), 'head': R(-22, 0, 0), 'jaw': R(10, 0, 0), 'puff': P(s=(1.12, 1.12, 0.8)), '%L': hand(m, 'fistL', (-0.36, -0.62, 0.0), (14, 0, 0)), '%R': hand(m, 'fistR', (0.36, -0.62, 0.0), (14, 0, 0))}
    m.clip('attack', 0.74, lambda t: ape(seq(t, [(0, {}), (0.36, UP_, 'o'), (0.5, DN_, 'I'), (0.66, {**DN_, 'puff': P(s=(0.97, 0.97, 1.1)), 'body': T(0, -0.14, -0.1, 16, 0, 0)}, 'o'), (1, {})])), False)
    # spore cloud: hunches, and the ball blows
    m.clip('cast', 1.0, lambda t: ape(merge({'body': T(0, 0, -0.1 + 0.01 * sn(t * 8), 12, 0, 0), 'chest': R(16, 1.5 * sn(t * 8, 0.2), 0), 'head': R(-24, 0, 6 * sn(t * 4)), 'jaw': R(26, 0, 0)}, {'puff': P(s=1.16 + 0.12 * sn(t * 2))})), True)
    m.clip('hit', 0.38, lambda t: ape(seq(t, [(0, {}), (0.25, {'body': T(0.03, 0.09, -0.03, -8, 5, 0), 'chest': R(-10, 7, 10), 'head': R(-16, 0, 20), 'jaw': R(24, 0, 0), 'eyes': P(s=(1.2, 1, 0.3)), 'puff': P(s=(1.16, 1.16, 0.84))}, 'o'), (0.6, {'puff': P(s=(0.95, 0.95, 1.08))}), (1, {})])), False)
    # death: the ball swells to bursting, goes, and there is nothing left to hold the rest up
    BIG = {'body': T(0, 0.05, 0.05, -10, 0, 0), 'chest': R(-14, 0, 0), 'head': R(10, 0, 0), 'jaw': R(36, 0, 0), 'puff': P(s=1.42), 'eyes': P(s=1.4)}
    FLAT = {'body': T(0.0, -0.15, -0.56, 12, 0, 6), 'chest': R(10, 5, 0), 'head': R(8, 12, 24), 'jaw': R(16, 0, 0), 'eyes': P(s=(1, 1, 0.05)), 'puff': P((0, 0.05, -0.06), (0, 0, 0), (1.12, 1.12, 0.22)), '%L': hand(m, 'fistL', (0.42, -0.45, -0.12), (60, 0, -30)), '%R': hand(m, 'fistR', (-0.46, -0.25, -0.12), (60, 0, 30)), '@L': T(0.12, 0.25, 0.0, 40), '@R': T(-0.16, 0.2, 0, 40)}
    m.clip('death', 1.2, lambda t: ape(seq(t, [(0, {}), (0.2, BIG, 'o'), (0.25, {**BIG, 'puff': P(s=(1.5, 1.5, 0.6)), 'body': T(0, 0, -0.05, 8, 0, 0)}, 'i'), (0.55, FLAT, 'I'), (0.64, {**FLAT, 'body': T(0, -0.15, -0.53, 10, 0, 6), 'chest': R(6, 5, 0)}, 'o'), (0.74, FLAT, 'I'), (1, FLAT)])), False)


# ------------------------------------------------------------------ mon_deep_glowbat
# Two halves of one toadstool that learned to flap. The lamp inside shows through the skin of the wings; the gills
# underneath are the last thing a moth sees.

@model('mon_deep_glowbat', tris=7800, size=0.9)
def mon_deep_glowbat(m):
    b(m)
    TOP = C('#c62a3a'); TOPD = C('#74142e'); SPOT = C('#fff0d8'); FUZZ = C('#5a4468'); PALE = C('#d9c6d2'); GILL = C('#e8a088'); GL = C('#ff6a4a'); EAR = C('#f0a050'); INK = C('#1c0e1c')
    m.alias = {GILLM: SKINM, 'srfw_paper': SKINM}
    m.bone('body', (0, 0, 1.34)); m.bone('head', (0, -0.1, 1.42), 'body'); m.bone('jaw', (0, -0.17, 1.36), 'head'); m.bone('eyes', (0, -0.2, 1.45), 'head'); m.bone('earL', (0.09, -0.08, 1.55), 'head'); m.bone('earR', (-0.09, -0.08, 1.55), 'head'); m.bone('tail', (0, 0.14, 1.26), 'body'); m.bone('tail2', (0, 0.2, 1.12), 'tail'); m.bone('feet', (0, 0.05, 1.2), 'body')
    FM = 'srfw_fur'
    g = m.group('fuzz', voxel=0.012, tris=1300, smooth=3)
    m.ell((0, 0.04, 1.32), (0.15, 0.18, 0.155), FUZZ, 'body', fuse=g, mat=FM, sub=3); m.ell((0, -0.1, 1.45), (0.17, 0.15, 0.145), FUZZ, 'head', fuse=g, mat=FM, sub=3); m.ell((0, -0.21, 1.4), (0.09, 0.07, 0.055), PALE, 'head', fuse=g, mat=FM); m.ell((0, -0.18, 1.345), (0.075, 0.07, 0.035), PALE, 'jaw', fuse=g, mat=FM)
    m.paint((0, -0.08, 1.27), (0.14, 0.14, 0.15), PALE, 0.85, group=g); m.paint((0, -0.25, 1.375), (0.09, 0.05, 0.018), INK, 1, 0.6, group=g)
    m.scatter('fuzz', 130, 0.095, 0.02, lambda p, n: V((0.4 * n.x, 0.9, -0.4)), region=lambda p, n: 0.0 if p.y < -0.17 or (p.z > 1.53 and abs(p.x) > 0.05) else 1.0, lift=0.45, bend=0.3, seed=3, spacing=0.042, tip=1.7, root=0.6, mat=FM)
    for sx, e in ((1, 'earL'), (-1, 'earR')):
        m.sculpt(g, s_bulge((sx * 0.08, -0.235, 1.47), 0.06, -0.03)); m.paint((sx * 0.08, -0.235, 1.47), 0.085, INK, 0.95, 0.65, group=g)
        c = V((sx * 0.082, -0.2, 1.47)); d = V((sx * 0.34, -1, 0.16)).normalized(); r = 0.062
        m.lathe([(r * math.sin(rad(a)), r * math.cos(rad(a))) for a in (112, 85, 58, 30, 0)], GL, 'eyes', base=c, axis=d, n=11, mat='glow', thr=180)
        m.lathe([(r * 0.2, 0), (r * 0.15, r * 0.12), (0, r * 0.14)], INK, 'eyes', base=c + d * r * 0.95, axis=d, n=8, mat=GILLM, thr=180, scale=(1.0, 2.6, 1) if False else (1, 1, 1))
        m.cone((sx * 0.038, -0.255, 1.375), (sx * 0.034, -0.26, 1.295), 0.015, 0.002, SPOT, 'head', n=5, mat=GILLM)
        m.fin([c + V((sx * -0.085, -0.075, 0.02)), c + V((sx * 0.075, -0.04, 0.085)), c + V((sx * 0.06, -0.01, 0.12)), c + V((sx * -0.08, -0.03, 0.06))], 0.022, dark(FUZZ, 0.7), 'eyes' if False else 'head', mat=FM)     # brow
        # ears: chanterelle trumpets
        o = V((sx * 0.085, -0.07, 1.54)); ax = V((sx * 0.55, -0.12, 1)).normalized(); F = _align(ax)
        def ear(u, v, F=F, o=o, sx=sx):
            a = math.tau * u; rr = 0.022 + 0.1 * v ** 1.9 * (1 + 0.14 * math.sin(a * 5 + sx)); return o + F @ V((rr * math.cos(a), rr * math.sin(a), 0.25 * v * (1 + 0.1 * math.cos(a * 2 + 1)))) + V((0, -0.06, 0)) * v * v
        m.sheet(ear, 12, 4, 0.012, EAR, e, mat=GILLM, closed=True, flip=True, thr=180, vc=lambda u, v: dark(mix(C('#a8482a'), light(EAR, 0.35), v ** 1.3), 1.0 if int(u * 12) % 2 else 0.72), back=0.55)
    # ---- wings
    A0, A1 = rad(-58), rad(80)
    for sx, s_ in ((1, 'L'), (-1, 'R')):
        S = V((0.09, 0.02, 1.38)); w1 = m.bone('wing%s1' % s_, (sx * 0.1, 0.02, 1.38), 'body'); w2 = m.bone('wing%s2' % s_, (sx * 0.42, 0.04, 1.47), w1)
        def pt(u, v, dz=0.0, sx=sx):
            a = A0 + (A1 - A0) * u; q = u * 2 - 1
            R_ = 0.76 * (1 - 0.05 * q * q - 0.22 * q ** 6) * (1 + 0.045 * math.cos(u * math.tau * 5) * v * v)
            z = 0.2 * math.sin(min(1.0, v * 0.86) * math.pi * 0.72) - 0.13 * v ** 4 - 0.12 * q * q * v
            p = S + V((R_ * v * math.cos(a), R_ * v * math.sin(a), z + dz)); return V((sx * p.x, p.y, p.z))
        def wt(p):
            k = float(sstep(abs(p.x), 0.32, 0.56)); return {w1: 1 - k, w2: k}
        N1 = 14
        sh = lambda v0, v1, dz, **k: m.sheet(lambda u, v: pt(u, v0 + (v1 - v0) * v, dz), N1, k.pop('nv', 3), k.pop('th', 0.02), k.pop('col', TOP), None, wfn=lambda u, v: wt(pt(u, v0 + (v1 - v0) * v)), flip=(sx < 0), thr=180, **k)
        sh(0.03, 0.72, 0.012, th=0.03, mat=CAPM, nv=4, vc=lambda u, v: mix(TOPD, light(TOP, 0.06), min(1, v * 1.25)), back=0.6)
        sh(0.70, 0.965, 0.012, th=0.022, mat='ember', col=C('#ff5a48'), nv=2, vc=lambda u, v: mix(C('#d23a48'), C('#ffa078'), v))
        sh(0.955, 1.02, 0.006, th=0.03, mat='glow', col=GL, nv=1)
        sh(0.12, 0.95, -0.05, th=0.012, mat='lamp', col=GL, nv=3)
        for i in range(13):                                          # gills, with the lamp shining between them
            u = (i + 0.5) / 13
            def gl(a, v, u=u):
                vv = 0.1 + 0.87 * v; return pt(u, vv, -0.05 - a * 0.07 * math.sin(math.pi * min(1, 0.12 + 0.86 * v)) ** 0.6)
            m.sheet(gl, 1, 4, 0.009, GILL, None, mat=GILLM, wfn=lambda a, v, u=u: wt(pt(u, 0.1 + 0.87 * v)), thr=60, vc=lambda a, v: mix(light(GILL, 0.3), dark(GILL, 0.4), a))
        for u, v, r in ((0.5, 0.42, 0.06), (0.2, 0.55, 0.05), (0.8, 0.52, 0.055), (0.36, 0.7, 0.042), (0.66, 0.73, 0.046), (0.12, 0.8, 0.034), (0.9, 0.78, 0.034), (0.5, 0.86, 0.036), (0.3, 0.33, 0.034), (0.72, 0.3, 0.03)):
            p = pt(u, v, 0.022); n = (pt(u + 0.03, v) - pt(u - 0.03, v)).cross(pt(u, v + 0.03) - pt(u, v - 0.03)); n = n if n.z > 0 else -n
            k = len(m.pieces); dot(m, p, n, r, SPOT, w1, 0.35, mat=GILLM); m.pieces[k]['w'] = [wt(p)] * len(m.pieces[k]['v'])
    # ---- feet, and three threads with a spark on each
    for sx in (1, -1):
        for k in (-1, 0, 1):
            m.cone((sx * 0.055, 0.03, 1.2), (sx * (0.06 + 0.02 * k), -0.01 + 0.012 * abs(k), 1.12), 0.014, 0.004, INK, 'feet', n=4, mat=GILLM)
    for i, (x, L) in enumerate(((-0.05, 0.2), (0.0, 0.3), (0.055, 0.24))):
        a, e_ = V((x, 0.17, 1.24)), V((x * 1.9, 0.26, 1.24 - L)); mid = a.lerp(e_, 0.5) + V((0, 0.03, 0))
        m.tube([a, mid], [0.012, 0.008], PALE, 'tail', fuse=None, mat=GILLM, n=4, sub=1); m.tube([mid, e_], [0.008, 0.005], PALE, 'tail2', fuse=None, mat=GILLM, n=4, sub=1); drop(m, e_ - V((0, 0, 0.02)), 0.026, GL, 'tail2')

    def flap(t, n, amp=40, base=4, sweep=8, ph=0.0):
        a, c = sn(t * n, ph), sn(t * n, ph - 0.16); out = {}
        for s_, sx in (('L', 1), ('R', -1)):
            out['wing%s1' % s_] = P(rot=(0, -sx * (base + amp * a), -sx * sweep * sn(t * n, ph + 0.25))); out['wing%s2' % s_] = P(rot=(0, -sx * (amp * 0.55 * c - 5), 0))
        out['body'] = P(loc=(0, 0, -0.05 * a * amp / 40)); out['tail'] = R(10 * sn(t * n, ph - 0.3), 0, 0); out['tail2'] = R(16 * sn(t * n, ph - 0.45), 0, 0)
        return out
    bl = lambda t, a: {'eyes': P(s=(1, 1, 1 - 0.95 * bump(t, a, a + 0.03, a + 0.06)))}
    m.clip('idle', 2.4, lambda t: merge(flap(t, 5, 34), bl(t, 0.4), {'body': P((0.05 * sn(t), 0.03 * sn(t * 2), 0.04 * sn(t, 0.2)), (6, 5 * sn(t), 0)), 'head': R(10 * pulse_(t, 0.1, 0.16, 0.34, 0.42), 18 * pulse_(t, 0.5, 0.56, 0.74, 0.82), 22 * pulse_(t, 0.1, 0.16, 0.34, 0.42)), 'earL': R(16 * bump(t, 0.3, 0.34, 0.4), 0, 0), 'earR': R(16 * bump(t, 0.6, 0.64, 0.7), 0, 0)}), True)
    m.clip('move', 0.5, lambda t: merge(flap(t, 2, 44, 2, 14), {'body': P((0, 0, 0.02), (20, 0, 3 * sn(t))), 'head': R(-14, 0, 0), 'tail': R(34, 0, 0), 'earL': R(-24, 0, 0), 'earR': R(-24, 0, 0)}), True)

    def attack(t):          # claps shut like a book and comes out of it teeth first
        w = pulse_(t, 0.0, 0.18, 0.22, 0.32); k = seg(t, 0.24, 0.38) * (1 - seg(t, 0.55, 1.0)); fo = bump(t, 0.05, 0.26, 0.38); sh = pulse_(t, 0.36, 0.4, 0.55, 0.7)
        return merge(flap(t, 3, 34 * (1 - fo), 4 + 46 * fo - 30 * k), {'body': P((0, 0.14 * w - 0.36 * k, 0.17 * w - 0.28 * k), (-26 * w + 30 * k, 0, 8 * sn(t * 7) * sh)), 'head': R(-16 * w - 10 * k, 0, 12 * sn(t * 7, 0.1) * sh), 'jaw': R(48 * bump(t, 0.1, 0.27, 0.38) + 10 * sh, 0, 0), 'eyes': P(s=1 + 0.2 * k), 'earL': R(-34 * k, 0, 0), 'earR': R(-34 * k, 0, 0)})
    m.clip('attack', 0.62, attack, False)
    m.clip('cast', 0.6, lambda t: merge(flap(t, 3, 16, 20), {'body': R(-20, 0, 0), 'head': R(-10, 0, 5 * sn(t * 6)), 'jaw': R(46 + 5 * sn(t * 6), 0, 0), 'earL': R(0, 20, 0), 'earR': R(0, -20, 0)}), True)

    def hit(t):
        k = seg(t, 0.0, 0.16) * (1 - seg(t, 0.35, 1.0))
        return merge(flap(t, 2, 24, 24 * k), {'body': P((0.04 * k, 0.16 * k, 0.05 * k), (-24 * k, 26 * k, 16 * k)), 'head': R(-14 * k, 0, 18 * k), 'jaw': R(34 * k, 0, 0), 'eyes': P(s=(1, 1, 1 - 0.8 * k))})
    m.clip('hit', 0.36, hit, False)

    def death(t):           # spins down like a dropped plate and lands gills up, wings spread
        f = 0 if t < 0.06 else min(1.0, ((t - 0.06) / 0.4) ** 2); la = seg(t, 0.42, 0.56); bo = bump(t, 0.46, 0.54, 0.64); tw = bump(t, 0.74, 0.78, 0.84) + bump(t, 0.86, 0.9, 0.95)
        p = {'body': P((0, 0.02, -1.16 * f + 0.09 * bo), (-10 * f, 172 * seg(t, 0.04, 0.46), 0)), 'root': P(rot=(0, 0, 200 * seg(t, 0.02, 0.5))), 'head': R(24 * la, 0, 20 * la), 'jaw': R(30 * la, 0, 0), 'eyes': P(s=(1, 1, 1 - 0.95 * la)), 'tail': R(-30 * la, 0, 0), 'feet': R(-30 * la, 0, 0)}
        for s_, sx in (('L', 1), ('R', -1)):
            p['wing%s1' % s_] = R(0, -sx * (34 * f * (1 - la) + 2 * la - 10 * tw), 0); p['wing%s2' % s_] = R(0, -sx * (24 * f * (1 - la) - 6 * la - 8 * tw), 0)
        return p
    m.clip('death', 1.2, death, False)


# ------------------------------------------------------------------ mon_morel_stalker
# The most expensive thing in the produce aisle, and it knows how to wait. Folded up it is a tall morel in a skirt.
# Unfolded it is a mantis with a head full of holes, and there is something looking out of the holes.

@model('mon_morel_stalker', tris=8800, size=2.4)
def mon_morel_stalker(m):
    b(m)
    RIB = C('#ad8058'); PIT = C('#2a1a1a'); STEM = C('#e6d9ba'); SHADE = C('#8b7466'); VEIL = C('#cbb089'); HORN = C('#3a2a34'); EDGE = C('#ffe2a0'); GL = C('#ffae1e'); INK = C('#160e10')
    m.dirt = (C('#4a3b2c'), 0.5, 0.55); m.alias = {'srfw_paper': SKINM, 'srfw_cloth': SKINM, GILLM: SKINM}; m.sole = (0.16, 0.08)
    m.bone('body', (0, 0.04, 1.0)); m.bone('chest', (0, 0.05, 1.28), 'body'); m.bone('head', (0, 0.0, 1.66), 'chest'); m.bone('jaw', (0, -0.08, 1.74), 'head'); m.bone('eyes', (0, 0.02, 2.0), 'head'); m.bone('skirt', (0, 0.04, 1.12), 'body'); m.bone('tag', (0.12, -0.13, 1.5), 'chest')
    for sx, nm in ((1, 'L'), (-1, 'R')):
        s_ = lambda x, y, z: V((sx * x, y, z))
        m.bone('leg' + nm, s_(0.1, 0.04, 0.98), 'body'); m.bone('shin' + nm, s_(0.33, -0.13, 0.66), 'leg' + nm); m.bone('foot' + nm, s_(0.27, 0.04, 0.12), 'shin' + nm)
        m.bone('arm' + nm, s_(0.15, 0.02, 1.52), 'chest'); m.bone('fore' + nm, s_(0.46, 0.06, 1.72), 'arm' + nm); m.bone('blade' + nm, s_(0.56, -0.4, 1.62), 'fore' + nm)
    g = m.group('stem', voxel=0.0145, tris=2500, smooth=3); SM = SKINM
    m.tube([(0, 0.05, 0.92), (0, 0.06, 1.1), (0, 0.05, 1.3), (0, 0.03, 1.5), (0, 0.0, 1.72), (0, 0.0, 1.86)], [0.11, 0.1, 0.12, 0.135, 0.09, 0.09], STEM, fuse=g, mat=SM, n=12, bones=['body', 'body', 'chest', 'chest', 'head', 'head'])
    for sx, nm in ((1, 'L'), (-1, 'R')):
        s_ = lambda x, y, z: V((sx * x, y, z))
        m.tube([s_(0.07, 0.04, 1.02), s_(0.21, -0.05, 0.88), s_(0.33, -0.13, 0.67)], [0.08, 0.05, 0.05], STEM, 'leg' + nm, fuse=g, mat=SM, n=8); m.tube([s_(0.33, -0.13, 0.66), s_(0.31, -0.06, 0.4), s_(0.27, 0.04, 0.1)], [0.054, 0.036, 0.048], STEM, 'shin' + nm, fuse=g, mat=SM, n=8)
        m.cap(s_(0.33, -0.12, 0.66), s_(0.4, -0.24, 0.78), 0.045, 0.012, STEM, 'shin' + nm, fuse=g, mat=SM); m.cap(s_(0.47, 0.07, 1.73), s_(0.56, 0.2, 1.86), 0.045, 0.012, STEM, 'fore' + nm, fuse=g, mat=SM)          # thorns at knee and elbow
        for ax, ay in ((-0.09, -0.2), (0.1, -0.23), (0.2, 0.0), (0.0, 0.17)):                         # roots for toes
            o = s_(0.27, 0.04, 0.1); m.tube([o, o + V((sx * ax * 0.55, ay * 0.55, -0.03)), o + V((sx * ax, ay, -0.082))], [0.05, 0.034, 0.012], STEM, 'foot' + nm, fuse=g, mat=SM, n=6, sub=1)
        m.tube([s_(0.09, 0.03, 1.5), s_(0.26, 0.09, 1.56), s_(0.46, 0.06, 1.72)], [0.075, 0.05, 0.048], STEM, 'arm' + nm, fuse=g, mat=SM, n=8); m.ell(s_(0.47, 0.07, 1.73), 0.062, STEM, 'fore' + nm, fuse=g, mat=SM)
        m.tube([s_(0.46, 0.06, 1.72), s_(0.53, -0.16, 1.74), s_(0.56, -0.4, 1.62)], [0.048, 0.056, 0.05], STEM, 'fore' + nm, fuse=g, mat=SM, n=8)
    m.sculpt(g, s_folds((0, 0.04, 0), 11, 0.011, 0.0, 0.3)); m.sculpt(g, s_lumps(5, 0.012)); m.sculpt(g, s_wrinkle((0, 0.03, 1.32), (0, 0, 1), 0.06, 0.01, 0.16))
    m.paint((0, 0.04, 0.86), (0.4, 0.4, 0.3), SHADE, 0.75, group=g); m.paint((0, 0, 1.76), (0.2, 0.2, 0.14), SHADE, 0.9, group=g)
    for sx in (1, -1):
        m.paint((sx * 0.35, -0.14, 0.68), 0.16, C('#a05a3a'), 0.8, group=g); m.paint((sx * 0.28, 0.0, 0.1), (0.36, 0.36, 0.34), C('#5a4038'), 0.8, group=g); m.paint((sx * 0.47, 0.07, 1.73), 0.12, C('#a05a3a'), 0.8, group=g); m.paint((sx * 0.56, -0.4, 1.62), 0.16, HORN, 0.9, group=g)
    # ---- the head: a honeycomb steeple, leaning
    g = m.group('morel', voxel=0.0145, tris=3300, smooth=1, cavity=0.6); HZ = 1.72
    m.lathe([(0, 0.03), (0.13, 0.0), (0.225, 0.02), (0.27, 0.12), (0.275, 0.25), (0.245, 0.42), (0.19, 0.58), (0.115, 0.72), (0.045, 0.8), (0, 0.81)], RIB, 'head', base=(0, 0.0, HZ), axis=(0.03, 0.05, 1), n=26, fuse=g, mat=CAPM, thr=180)
    def comb(P_):
        a = np.arctan2(P_[:, 1], P_[:, 0]); z = P_[:, 2] - HZ; K = 9
        q = np.stack([np.cos(a) * K / math.tau * 1.05, np.sin(a) * K / math.tau * 1.05, z * 5.6 + 0.12 * np.sin(a * 3)], 1) + 40
        d1, d2 = cells(q, 12); return sstep(d2 - d1, 0.1, 0.42)                                       # 0 on a rib, 1 in a pit
    EY = [(-0.1, 1.985, 0.058), (0.095, 2.01, 0.072), (-0.01, 2.175, 0.05), (-0.18, 2.15, 0.036), (0.165, 2.21, 0.038), (0.05, 2.33, 0.03)]
    face = lambda P_: np.clip(np.exp(-(((P_ - np.array((0, -0.25, 1.84))) / np.array((0.19, 0.2, 0.075))) ** 2).sum(1) * 1.4), 0, 1)
    m.sculpt(g, lambda P_, N_: (0.026 - 0.075 * comb(P_)) * (1 - 0.85 * face(P_)) * sstep(P_[:, 2], HZ + 0.02, HZ + 0.1))
    m.pattern(g, lambda P_, C_: C_ + (np.array(PIT) - C_) * (comb(P_) ** 1.2 * (1 - 0.8 * face(P_)) * 0.92)[:, None])
    m.paint((0, 0.02, 2.55), (0.3, 0.3, 0.3), C('#8a4a2c'), 0.55, group=g); m.paint((0, 0, 1.74), (0.34, 0.34, 0.09), SHADE, 0.6, group=g)
    hr = lambda z: 0.29 * math.sqrt(max(0.05, 1 - ((z - 1.93) / 0.66) ** 2))
    for i, (x, z, r) in enumerate(EY):
        y = -math.sqrt(max(0.001, hr(z) ** 2 - x * x)); p = V((x, y, z)); n = V((x, y, 0.06)).normalized()
        m.sculpt(g, s_bulge(p, r * 1.7, -0.05)); m.paint(p, r * 2.4, INK, 1, 0.7, group=g)
        m.lathe([(r * math.sin(rad(a)), r * math.cos(rad(a))) for a in (115, 85, 55, 28, 0)], GL, 'eyes', base=p - n * r * 0.3, axis=n, n=9, mat='glow', thr=180)
        if i < 3:
            m.lathe([(r * 0.34, 0), (r * 0.28, r * 0.14), (0, r * 0.18)], INK, 'eyes', base=p + n * r * 0.66, axis=n, n=7, mat=SKINM, thr=180)
    MO = [(-0.18, -0.19, 1.87), (-0.09, -0.27, 1.825), (0.01, -0.29, 1.83), (0.1, -0.26, 1.82), (0.18, -0.19, 1.875)]
    m.sculpt(g, s_groove(MO, 0.032, 0.085))
    for a, b_ in zip(MO, MO[1:]):
        for j in range(3):
            m.paint(V(a).lerp(V(b_), j / 3) + V((0, 0.03, 0)), 0.062, INK, 1, 0.62, group=g)
    grin(m, [(-0.15, -0.215, 1.868), (-0.08, -0.262, 1.85), (0.01, -0.28, 1.852), (0.09, -0.258, 1.848), (0.15, -0.215, 1.87)], 10, 0.06, 0.0125, 'head', seed=8, col=C('#f4e6bc')); grin(m, [(-0.13, -0.225, 1.812), (0.01, -0.272, 1.79), (0.13, -0.222, 1.812)], 8, 0.05, 0.012, 'head', up=True, seed=5, col=C('#f4e6bc'))
    # ---- the veil: a torn skirt that hides the knees when it folds
    def veil(u, v):
        a = math.tau * u; rr = 0.12 + 0.24 * v ** 0.8 * (1 + 0.13 * math.sin(a * 6)); return V((rr * math.cos(a), 0.05 + rr * math.sin(a), 1.16 - 0.27 * v ** 1.5 - 0.045 * v * (int(u * 24) % 2) - 0.03 * v * math.sin(a * 3)))
    m.sheet(veil, 24, 4, 0.014, VEIL, 'skirt', mat=SKINM, closed=True, flip=True, thr=60, vc=lambda u, v: dark(mix(SHADE, light(VEIL, 0.35), v), 1.0 if int(u * 24) % 2 else 0.74), back=0.5)
    # ---- scythes: gill grown hard, sharp on the inside, a lit edge
    for sx, nm in ((1, 'L'), (-1, 'R')):
        W = V((sx * 0.56, -0.4, 1.62)); K = [W + V((0, 0.05, 0.05)), W + V((sx * 0.03, -0.2, 0.04)), W + V((sx * 0.02, -0.44, -0.12)), W + V((-sx * 0.02, -0.6, -0.42)), W + V((-sx * 0.05, -0.6, -0.8))]
        def cr(t, K=K):
            t = min(0.9999, max(0, t)) * 4; i = int(t); k = t - i; q = lambda j: K[max(0, min(4, j))]; a, b_, c, d = q(i - 1), q(i), q(i + 1), q(i + 2)
            return 0.5 * ((2 * b_) + (c - a) * k + (2 * a - 5 * b_ + 4 * c - d) * k * k + (3 * b_ - a - 3 * c + d) * k ** 3)
        def inn(t):
            d = (cr(t + 0.02) - cr(t - 0.02)).normalized(); return V((1, 0, 0)).cross(d).normalized() * -1
        wd = lambda t: (0.05 + 0.1 * math.sin(math.pi * min(1, t * 1.05 + 0.12)) ** 0.8) * (1 - t ** 5) + 0.002
        N_ = 11
        def bl(u, v, sx=sx):
            nk = 0.018 * (int(v * N_) % 2) * (u > 0.8) * (v < 0.6)
            return cr(v) + inn(v) * (wd(v) * (u - 0.35) * 1.3 + nk) + V((sx * 0.012 * math.sin(u * 3.1), 0, 0))
        m.sheet(bl, 3, N_, lambda u, v: 0.075 * (1 - u) ** 0.8 * (1 - 0.75 * v) + 0.004, HORN, 'blade' + nm, mat=CAPM, thr=30, vc=lambda u, v: mix(mix(HORN, C('#8a5a4a'), v * 0.8), EDGE, max(0, u - 0.45) * 1.7), back=0.95)
        m.sheet(lambda u, v, sx=sx: bl(1.0, 0.12 + v * 0.88) + inn(0.12 + v * 0.88) * (u - 0.5) * 0.016, 1, N_, 0.007, GL, 'blade' + nm, mat='glow', thr=60)
    tagcard(m, (0.11, -0.13, 1.52), 'tag', d=(0.05, -0.12, -1), side=(1, 0.3, 0), s=1.5, col=C('#f6eac0'), ink=C('#c8342c'), string=0.05)
    for p, d, s in (((0.1, 0.1, 1.42), (0.7, 0.6, 0.6), 0.75), ((-0.11, 0.08, 1.3), (-0.9, 0.3, 0.5), 0.6)):
        tiny(m, p, d, s, 'chest', RIB)

    # ---------------------------------------------------------------- motion
    # lurk: legs folded under the veil, scythes flat down the stem, holes dark. A mushroom, honestly.
    HIDE = {'body': T(0, 0, -0.56), 'chest': T(0, 0, -0.1), 'head': T(0, 0, -0.1, 0, 0, 172), 'eyes': P((0, 0.05, 0), (0, 0, 0), 0.66), 'skirt': P(s=(0.92, 0.92, 1.9)), '@L': T(-0.12, -0.02, 0), '@R': T(0.12, 0.02, 0), 'tag': P(s=1)}

    def lurk(t):
        w = pulse_(t, 0.6, 0.64, 0.74, 0.78)                                                         # once in a while it peeks over its shoulder
        p = legs(m, merge({k: list(v) for k, v in HIDE.items()}, {'body': P(s=(1 + 0.012 * sn(t), 1 + 0.012 * sn(t), 1)), 'head': R(1.2 * sn(t, 0.1), 1.6 * sn(t * 2, 0.3), -62 * w), 'eyes': P((0, -0.05 * w, 0), (0, 0, 0), 1 + 0.5 * w), 'tag': R(5 * sn(t * 2), 0, 0)}))
        return legs(m, {**p, '@L': hand(m, 'bladeL', (-0.4, 0.42, -1.3), (212, 0, 14)), '@R': hand(m, 'bladeR', (0.4, 0.42, -1.3), (212, 0, -14)), '@pole': P((0, 0.5, -1))}, up='arm', lo='fore', ft='blade')
    m.clip('lurk', 4.0, lurk, True)
    tw = lambda t, a: bump(t, a, a + 0.03, a + 0.09)
    m.clip('idle', 2.6, lambda t: legs(m, {'body': T(0.03 * sn(t), 0, -0.07 + 0.015 * sn(t * 2), 6, 0, 0), 'chest': R(6 + 2 * sn(t * 2, 0.1), 3 * sn(t, 0.1), 0), 'head': R(-8 + 3 * sn(t * 2, 0.2), 16 * pulse_(t, 0.2, 0.23, 0.5, 0.54) - 12 * pulse_(t, 0.7, 0.73, 0.9, 0.94), 0), 'eyes': P(s=(1, 1, 1 - 0.95 * tw(t, 0.55))),
                                           'armL': R(0, 5 * sn(t), 6 * sn(t)), 'armR': R(0, -5 * sn(t, 0.2), -6 * sn(t, 0.2)), 'foreL': R(-8 * sn(t, 0.1), 0, 0), 'foreR': R(-8 * sn(t, 0.35), 0, 0), 'bladeL': R(20 * tw(t, 0.3) + 5 * sn(t), 0, 0), 'bladeR': R(20 * tw(t, 0.62) + 5 * sn(t, 0.4), 0, 0), 'tag': R(7 * sn(t * 2, 0.2), 0, 0), 'skirt': R(2 * sn(t * 2), 2 * sn(t), 0)}), True)
    gait(m, dur=0.62, step=0.9, lift=0.24, stance=0.5, bob=0.05, crouch=0.13, sway=0.03, lean=22, roll=4, yaw=10, arm=14, fore=8, bend=0, head=0.9, heel=14, toe=34, narrow=0.03,
         extra=lambda t: {'skirt': R(-14 + 8 * sn(t * 2, 0.2), 6 * sn(t), 0), 'tag': R(20 * sn(t * 2), 0, 0), 'head': R(0, 7 * sn(t * 2, 0.1), 0), 'bladeL': R(-14 + 10 * sn(t, 0.2), 0, 0), 'bladeR': R(-14 + 10 * sn(t, 0.7), 0, 0)})
    # opens both arms like a gate, and shuts it
    OPEN = {'body': T(0, 0.12, 0.0, -10, 0, 0), 'chest': R(-16, 0, 0), 'head': R(8, 14, 0), 'eyes': P(s=1.15), 'armL': R(-20, -34, -30), 'armR': R(-20, 34, 30), 'foreL': R(-48, 0, -34), 'foreR': R(-48, 0, 34), 'bladeL': R(-52, 0, 0), 'bladeR': R(-52, 0, 0)}
    m.clip('cast', 0.8, lambda t: legs(m, merge({q: list(v) for q, v in OPEN.items()}, {'head': R(0, 8 * sn(t * 2), 0), 'bladeL': R(9 * sn(t * 4), 0, 0), 'bladeR': R(9 * sn(t * 4, 0.5), 0, 0), 'skirt': R(3 * sn(t * 4), 0, 0)})), True)      # a cleave on its way: arms wide, blades ringing
    SHUT = {'body': T(0, -0.3, -0.2, 26, 0, 0), 'chest': R(24, 0, 0), 'head': R(-20, 0, 0), 'eyes': P(s=1.25), 'armL': R(20, 8, 16), 'armR': R(20, -8, -16), 'foreL': R(26, 0, 40), 'foreR': R(26, 0, -40), 'bladeL': R(24, 0, 0), 'bladeR': R(24, 0, 0), 'skirt': R(-26, 0, 0), '@L': T(0, -0.34, 0), '@R': T(0, 0.2, 0, 26)}
    m.clip('attack', 0.6, lambda t: legs(m, seq(t, [(0, {}), (0.32, OPEN, 'o'), (0.46, SHUT, 'I'), (0.62, {**SHUT, 'body': T(0, -0.27, -0.17, 20, 0, 0)}, 'o'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.25, {'body': T(0.03, 0.12, -0.05, -14, 6, 0), 'chest': R(-16, 10, 14), 'head': R(-14, -26, 20), 'eyes': P(s=(1.1, 1.1, 0.3)), 'armL': R(-20, -40, 0), 'armR': R(-20, 40, 0), 'skirt': R(16, 0, 0), 'tag': R(40, 0, 0)}, 'o'), (0.6, {'head': R(6, 10, -4)}), (1, {})])), False)
    # death: cut down like a mushroom. The head comes off its stem, bounces once, and one hole goes on looking
    KN = {'body': T(0, 0, -0.3, -6, 0, 0), 'chest': R(-14, 0, 0), 'head': T(0, -0.02, 0.12, -16, 20, 0), 'eyes': P(s=1.2), 'armL': R(-40, -60, 0), 'armR': R(-40, 60, 0)}
    LIE = {'body': T(0, 0.12, -0.86, -80, 0, 10), 'chest': R(-6, 0, 8), 'armL': R(-10, -20, 40), 'armR': R(-10, 26, -30), 'foreL': R(-20, 0, 30), 'foreR': R(-10, 0, -20), 'bladeL': R(-30, 40, 0), 'bladeR': R(-20, -30, 0), 'legL': R(20, 12, 0), 'legR': R(8, -16, 0), 'shinL': R(20, 0, 0), 'shinR': R(34, 0, 0), 'skirt': R(-10, 0, 0)}

    def death(t):
        k = seg(t, 0.2, 0.6); a = legs(m, seq(t, [(0, {}), (0.2, KN, 'o')])); p = seq(k, [(0, a), (1, LIE, 'I')]) if t > 0.2 else a
        f = max(0.0, min(1.0, (t - 0.2) / 0.32)); r = seg(t, 0.2, 0.86); h = 1.66 + 0.1 * (1 - f) - 1.4 * f * f if t < 0.52 else 0.26 + 0.2 * math.sin(math.pi * min(1, (t - 0.52) / 0.18))
        if t > 0.2:
            put(m, p, 'head', (0.1 * r, -0.75 * r, h), (-16 + 100 * r + 6, 20 * (1 - r), 46 * r), min(1.0, (t - 0.2) / 0.05), 1.0)
            p['eyes'] = P(s=(1.1, 1.1, 1 - 0.95 * seg(t, 0.74, 0.8) + 0.9 * bump(t, 0.86, 0.9, 0.96)))
        return p
    m.clip('death', 1.3, death, False)
