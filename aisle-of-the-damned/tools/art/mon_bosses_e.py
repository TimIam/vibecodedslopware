"""The Grand Closing's Doorbuster, third edition: rebuilt from nothing (it replaces the one in mon_bosses_c.py: this
module is loaded after it). The Liquidator, who used to live here, is in mon_bosses_f.py. Kit: monlib.py + monlib_d.py.

The Doorbuster is a crowd. Twenty-odd shoppers have been pushing at the same shop door since Thursday, and at some
point they became one animal: a gorilla of coats and elbows whose head is the door itself. The shutter drum over the
lintel has unrolled into two ram's horns, the shutter is half up, and inside it more shoppers are still trying to get
out. Gran rides on top. She was first in line and she would like everyone to know it.

It has two legs, and each of them is a man in overalls. Shoppers you meet face to face (expr=...) get mug(): a full
face with an expression of its own. The rest get plainface(). The hand that comes out for you is grab().
"""
import colorsys, math, random, zlib
from monlib import *
import monlib, monlib_d
from monlib_d import *
from monlib_d import _eul, bone_order
from moncull import paint, contact, cull, vertex_paint, _tree

rad = math.radians
X = Vector((1, 0, 0)); Y = Vector((0, 1, 0)); Z = Vector((0, 0, 1))


def stand(o, up, face):
    """Frame at o whose z is up and whose -y looks along face."""
    z = V(up).normalized(); y = -V(face); y = (y - z * y.dot(z)).normalized(); x = y.cross(z)
    return Fr(o, Matrix((x, y, z)).transposed())


# ------------------------------------------------------------------ a shopper

def cloth_tone(col, k):
    """The same cloth in a fold (k below 0) or on the crest of one."""
    return mix(col, dark(col, .42), min(1, -k)) if k < 0 else mix(col, light(col, .3), min(1, k))


def limb(m, pts, r, col, bone, n=8, mat='srfw_cloth', seed=0.0, leg=False):
    """An arm or a leg of cloth in one skin, from pts[0] round the joint pts[1] to pts[2]; r its three radii. It bends without a
    seam: pinched and dark inside the joint, stretched and worn outside it, and the folds run across it from there."""
    a, k_, b = (V(p) for p in pts); u1, u2 = (k_ - a).normalized(), (b - k_).normalized(); L1, L2 = (k_ - a).length, (b - k_).length; rb = .3 * min(L1, L2); out = u1 - u2; out = out.normalized() if out.length > .05 else u1.orthogonal().normalized()
    md = (u1 + u2).normalized() if (u1 + u2).length > .05 else u1; vs, fs, vc = [], [], []; J = k_ + out * r[1] * .06
    ST = [(a - u1 * .05 * L1, u1, r[0] * .9, 0), (a + u1 * L1 * .36, u1, r[0] * .6 + r[1] * .46, 0), (k_ - u1 * rb, (u1 * 2 + md).normalized(), r[1] * 1.05, .55), (J, md, r[1] * 1.0, 1), (k_ + u2 * rb, (u2 * 2 + md).normalized(), r[1] * 1.04, .5), (k_.lerp(b, .68), u2, (r[1] + r[2]) * .52, 0), (b, u2, r[2] * .94, 0)]
    for i, (c, d, q, j) in enumerate(ST):
        x = (out - d * out.dot(d)).normalized(); y = d.cross(x)
        for h in range(n):
            t = math.tau * (h + .5 * (i % 2)) / n; co = math.cos(t); rr = q * (1 + .07 * j * co - (.1 if i == 3 else -.05) * j * max(0, -co)); vs.append(c + (x * co + y * math.sin(t)) * rr)
            f_ = .34 * math.sin(3 * t + 2.1 * i + seed) + (-.75 * max(0, -co) + .55 * max(0, co)) * j - (.8 if i == 0 else .35 if i == 6 else 0); vc.append(list(cloth_tone(col, f_)))
    for i in range(len(ST) - 1):
        for h in range(n):
            g, o0, o1 = (h + 1) % n, i * n, (i + 1) * n
            fs += [[o0 + h, o0 + g, o1 + h], [o0 + g, o1 + g, o1 + h]] if i % 2 == 0 else [[o0 + h, o1 + g, o1 + h], [o0 + h, o0 + g, o1 + g]]
    if leg:                                                                # closed at both ends: one looks up a trouser leg from behind
        fs += [[h for h in range(n)][::-1], [6 * n + h for h in range(n)]]
    pc = push(m, vs, fs, col, bone, mat, 180); pc['vc'] = vc; return pc


def sleeve(m, a, b, r0, r1, col, bone, n=7, mat='srfw_cloth', fold=.62):
    """One straight stretch of a sleeve: full in the middle, creased dark where it goes in."""
    a, b = V(a), V(b); L = (b - a).length; pc = rings(m, a, b - a, [(r0 * .9, -.04 * L), (r0 * 1.07, .3 * L), (r0 * .45 + r1 * .56, .72 * L), (r1 * .92, L * 1.03)], None, col, bone, n=n, mat=mat, thr=180, cap=False)
    pc['fc'] = None; pc['vc'] = [list(cloth_tone(col, (-.7, .22, .1, -.4)[i] + .3 * math.sin(3 * math.tau * h / n + 2 * i))) for i in range(4) for h in range(n)]; return pc


def drape(m, pcs, f, grid, col, bone, mat='srfw_cloth', lift=.006, puff=None, tones=None):
    """Something sewn on: grid[i][j] = (x, z) in the frame f, laid on whatever of pcs it meets from the front (-y), so that it
    follows the body under it. puff(i, j): how much further it stands out."""
    tr = _tree(pcs); d = f.d(0, 1, 0); N, M = len(grid), len(grid[0]); P_ = []
    for i, row in enumerate(grid):
        for j, (x, z) in enumerate(row):
            o = f.p(x, -1.2, z); h = tr.ray_cast(o, d, 1.25); P_.append(None if h[0] is None else h[0] - d * (lift + (puff(i, j) if puff else 0)))
    q = [p for p in P_ if p is not None]
    if not q:
        return None
    vs = [p if p is not None else min(q, key=lambda x: (x - f.p(grid[i // M][i % M][0], 0, grid[i // M][i % M][1])).length) for i, p in enumerate(P_)]
    fs = [[i * M + j, i * M + j + 1, (i + 1) * M + j + 1, (i + 1) * M + j] for i in range(N - 1) for j in range(M - 1)]
    if (vs[fs[0][1]] - vs[fs[0][0]]).cross(vs[fs[0][2]] - vs[fs[0][0]]).dot(d) > 0:
        fs = [x[::-1] for x in fs]
    pc = push(m, vs, fs, col, bone, mat, 180, wear=0)
    if tones:
        pc['vc'] = [list(tones(i, j)) for i in range(N) for j in range(M)]
    return pc


def strip_(m, h, R, u, l, x0, x1, n, col, bone, mat, lift):
    """A painted strip between two curves z = l(x) and z = u(x), wrapped on the front of an ellipsoid head of radii R."""
    vs, fs = [], []
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n; a, b = l(x), u(x)
        for z in (a, max(a + 1e-4, b)):
            vs.append(h.p(x, -R[1] * math.sqrt(max(.05, 1 - (x / R[0]) ** 2 - (z / R[2]) ** 2)) - lift, z))
    for i in range(n):
        fs.append([2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1])
    push(m, vs, fs, col, bone, mat, 180, wear=0, grime=0)


def mug(m, h, s, skin, bone, expr, shape=(1, 1, 1), browc=None, SK='srfw_skin'):
    """A face worth standing next to: head at h, s = the shopper's size. expr: greed (grinning at the bargain), grit (teeth
    clenched, pushing), scream, squash (flat against the glass). shape stretches the skull."""
    R = (.152 * s * shape[0], .155 * s * shape[1], .18 * s * shape[2]); q = lambda x, y, z: h.p(x * s, y * s, z * s); dkc = dark(skin, .5); browc = browc or C('#2b1d1a'); BK = C('#160a0e'); TT = C('#fbf5e6'); LIP = mix(dark(skin, .6), C('#a02a2a'), .45); rosy = mix(skin, C('#d8483a'), .38); K = R[0] / .152
    m.ell(h.o, R, skin, bone, rot=h.R, fuse=None, mat=SK, sub=2)
    jaw = {'scream': .06, 'greed': .02, 'grit': .035, 'squash': .0}[expr]; m.ell(h.p(0, -.03 * s, -R[2] * .52 - jaw * s * .4), (R[0] * .84, R[1] * .84, R[2] * .56 + jaw * s * .3), skin, bone, rot=h.R, fuse=None, mat=SK, sub=2)
    sur = lambda x, z: -R[1] * math.sqrt(max(.05, 1 - (x / R[0]) ** 2 - (z / R[2]) ** 2))
    for k in (1, -1):
        m.ell(h.p(R[0] * .98 * k, .01 * s, -.005 * s), (.026 * s, .034 * s, .048 * s), dark(skin, .88), bone, rot=h.R, fuse=None, mat=SK, sub=1)
        x = .088 * s * k * shape[0]; z = -.03 * s; m.ell(h.p(x, sur(x, z) + .012 * s, z), (.046 * s, .03 * s, .034 * s), rosy, bone, rot=h.r((0, 0, 30 * k)), fuse=None, mat=SK, sub=1)      # cheeks, red from the cold
    if expr == 'squash':
        m.ell(h.p(0, sur(0, 0) + .004 * s, .0), (.06 * s, .022 * s, .04 * s), rosy, bone, rot=h.R, fuse=None, mat=SK, sub=1)
    else:
        rings(m, h.p(0, sur(0, .05 * s) + .02 * s, .055 * s), h.d(0, -.62, -.62), [(.016 * s, 0), (.028 * s, .05 * s), (.044 * s, .085 * s), (.034 * s, .115 * s), (0, .125 * s)], None, light(skin, .12), bone, n=5, mat=SK, x=h.d(1, 0, 0), thr=180, cap=False)
    # eyes: domes with a lid, each expression with its own pair
    ew = {'greed': (1.0, 1.22), 'grit': (.8, .8), 'scream': (1.28, 1.15), 'squash': (1.1, .5)}[expr]; lid = {'greed': (.5, .3), 'grit': (.38, .38), 'scream': (0, 0), 'squash': (.2, 0)}[expr]; bt = {'greed': 14, 'grit': -26, 'scream': 24, 'squash': 10}[expr]; bz = {'greed': .115, 'grit': .078, 'scream': .135, 'squash': .1}[expr]
    for i, k in enumerate((1, -1)):
        r = .044 * s * ew[i] * shape[0]; x = .064 * s * k * shape[0]; z = .04 * s; e = Fr(h.p(x, sur(x, z) + .008 * s, z), h.r((-8, 0, 20 * k)))
        if expr == 'squash' and k < 0:                                     # this one is shut
            strip_(m, h, R, lambda x_: z + .012 * s, lambda x_: z - .004 * s - 6 * (x_ - x) ** 2 / s, x - .045 * s, x + .045 * s, 4, dkc, bone, SK, .006 * s)
        else:
            rings(m, e.o, e.d(0, -1, 0), [(r, 0), (r * .8, .02 * s), (0, .032 * s)], None, C('#f6f0e4'), bone, n=7, mat=SK, x=e.d(1, 0, 0), thr=180, cap=False)
            pr = r * (.34 if expr == 'scream' else .46); pc = (-.12 * r * k if expr != 'greed' else .2 * r, {'greed': -.25, 'grit': -.1}.get(expr, 0) * r); rings(m, e.p(pc[0], -.021 * s, pc[1]), e.d(0, -1, 0), [(pr, 0), (pr * .7, .009 * s), (0, .0125 * s)], None, C('#120a10'), bone, n=5, mat=SK, x=e.d(1, 0, 0), thr=180, cap=False)
            if lid[i]:                                                     # the lid comes down with the brow
                c0 = r * (1 - 2 * lid[i]); ph = math.acos(max(-1, min(1, c0 / r))); pts = [(math.sin(a) * r * 1.12, math.cos(a) * r * 1.12) for a in [ph - 2 * ph * j / 6 for j in range(7)]]; flat(m, Fr(e.o, e.r((0, (bt * .5) * k, 0))), [pts], dark(skin, .8), bone, SK, .031 * s)
        b0 = h.p(x + .004 * s * k, sur(x, bz * s) - .014 * s, bz * s * shape[2]); B0_ = h.r((-14, bt * k, 18 * k)); w0 = .052 * s * shape[0]; rings4(m, [b0 + B0_ @ V((-w0 * k, .008 * s, -.004 * s)), b0 + B0_ @ V((0, -.004 * s, .006 * s)), b0 + B0_ @ V((w0 * k, .016 * s, -.01 * s))], [.015 * s, .02 * s, .008 * s], [browc] * 2, bone, 'srfw_cloth', B0_ @ Y)
    J = R; lf = .01 * s; R2 = (R[0] * .98, R[1] * 1.06, R[2] * 1.12)
    def band_(u, l, w, c, li, n=6):
        strip_(m, h, R2, lambda x: u(x / s) * s, lambda x: l(x / s) * s, -w * s, w * s, n, c, bone, SK, li * s)
    if expr == 'greed':                                                    # ear to ear, one of them gold
        w = .108; cu = lambda x: -.062 + 4.2 * x * x; cl = lambda x: -.142 + 11 * x * x
        band_(lambda x: cu(x) + .014, lambda x: cl(x) - .014, w + .01, LIP, .004); band_(cu, cl, w, BK, .008); band_(lambda x: cu(x) - .003, lambda x: (cu(x) * .42 + cl(x) * .58), w * .94, TT, .012)
        strip_(m, h, R2, lambda x: (cu(x / s) - .003) * s, lambda x: (cu(x / s) * .42 + cl(x / s) * .58) * s, .02 * s, .045 * s, 1, C('#e0a92e'), bone, SK, .016 * s)
    elif expr == 'grit':
        w = .09; cu = lambda x: -.07 - 2.0 * x * x; cl = lambda x: -.138 - 1.2 * x * x + 3 * abs(x) ** 3
        band_(lambda x: cu(x) + .016, lambda x: cl(x) - .016, w + .014, LIP, .004); band_(cu, cl, w, TT, .009); band_(lambda x: (cu(x) + cl(x)) / 2 + .004, lambda x: (cu(x) + cl(x)) / 2 - .004, w, BK, .013)
        for i in range(5):
            x = -.06 + .03 * i; strip_(m, h, R2, lambda x_: cu(x) * s, lambda x_: cl(x) * s, (x - .0028) * s, (x + .0028) * s, 1, BK, bone, SK, .0135 * s)
    elif expr == 'scream':
        w = .062; el_ = lambda x: math.sqrt(max(0, 1 - (x / (w * 1.02)) ** 2)); cu = lambda x: -.122 + .068 * el_(x); cl = lambda x: -.122 - .078 * el_(x)
        band_(lambda x: -.122 + .084 * math.sqrt(max(0, 1 - (x / .078) ** 2)), lambda x: -.122 - .094 * math.sqrt(max(0, 1 - (x / .078) ** 2)), .0765, LIP, .003, 8); band_(cu, cl, w, BK, .007, 8); band_(lambda x: cu(x) - .004, lambda x: max(cl(x), cu(x) - .03), w * .8, TT, .011); band_(lambda x: -.165 + .022 * el_(x * 1.6), lambda x: cl(x) + .006, w * .6, C('#b8384a'), .011)
    else:                                                                  # pressed on the pane: lips first
        m.ell(h.p(0, -R[1] * 1.0, -.095 * s), (.052 * s, .02 * s, .034 * s), LIP, bone, rot=h.R, fuse=None, mat=SK, sub=1); m.ell(h.p(0, -R[1] * 1.0 - .012 * s, -.095 * s), (.022 * s, .014 * s, .016 * s), BK, bone, rot=h.R, fuse=None, mat=SK, sub=1)
    return R


def plainface(m, h, s, skin, bone, mood, SK='srfw_skin'):
    """The same for people further back: a head, a nose, and a painted face in one of four moods."""
    q = lambda x, y, z: h.p(x * s, y * s, z * s); R = (.15 * s, .155 * s, .178 * s); BK = C('#1a0d10'); TT = C('#efe8da')
    m.ell(h.o, R, skin, bone, rot=h.R, fuse=None, mat=SK)
    m.cone(q(0, -.12, .035), q(0, -.2, -.03), .022 * s, .036 * s, light(skin, .15), bone, n=5, mat=SK, thr=100)
    st = lambda u, l, w, c, li, n=4: strip_(m, h, R, lambda x: u(x / s) * s, lambda x: l(x / s) * s, -w * s, w * s, n, c, bone, SK, li * s)
    if mood == 'greed':
        st(lambda x: -.055 + 4 * x * x, lambda x: -.135 + 12 * x * x, .1, BK, .008); st(lambda x: -.06 + 4 * x * x, lambda x: -.095 + 8 * x * x, .085, TT, .014)
    elif mood == 'grit':
        st(lambda x: -.05, lambda x: -.13, .085, BK, .008, 3); st(lambda x: -.06, lambda x: -.087, .073, TT, .014, 3); st(lambda x: -.093, lambda x: -.12, .073, TT, .014, 3)
    elif mood == 'oh':
        st(lambda x: -.09 - 5 * x * x, lambda x: -.115 - 3 * x * x, .06, dark(skin, .3), .008, 3)
    else:
        m.ell(q(0, -.132, -.09), (.056 * s, .03 * s, .062 * s), BK, bone, rot=h.R, fuse=None, mat=SK, sub=1)
    bt, bz, ez = {'greed': (12, .1, .85), 'grit': (-22, .07, .8), 'oh': (18, .095, 1), 'scream': (20, .105, 1.12)}[mood]
    for k in (1, -1):                                                      # white all round: they have been up since Thursday
        e = Fr(q(.062 * k, -.138, .036), h.r((-10, 0, 24 * k))); ri = [(math.sin(math.tau * j / 7) * .04 * s, math.cos(math.tau * j / 7) * .044 * s * ez) for j in range(7)]
        flat(m, e, [(ri, TT)], skin, bone, SK, .005 * s); flat(m, e, [([(x_ * .4 - .006 * k * s, z_ * .42) for x_, z_ in ri[:5]] , C('#120c12')), ([(x_ * .4 - .006 * k * s, z_ * .42) for x_, z_ in ri[4:] + ri[:1]], C('#120c12'))], skin, bone, SK, .01 * s)
        c, w_ = rad(bt * k), .05 * s; flat(m, e, [[(-w_ * math.cos(c) - d * math.sin(c), (bz - .036) * s + w_ * math.sin(c) + d2), (w_ * math.cos(c), (bz - .036) * s - w_ * math.sin(c) + d2)][::1] + [(w_ * math.cos(c), (bz - .036) * s - w_ * math.sin(c) + .02 * s), (-w_ * math.cos(c), (bz - .036) * s + w_ * math.sin(c) + .02 * s)] for d, d2 in ((0, 0),)], C('#3a2a22'), bone, SK, .008 * s)


def shopper(m, f, s, bone, coat, skin, hat, eye, hands=(None, None), look=0, turn=0, trim=None, hair='beanie', legs=None, pants=None, shoes=None, scarf=None, elbow=(0.2, 0.2), shout=1.0, cut='coat', n=7, tilt=0, CL='srfw_cloth', SK='srfw_skin', expr=None, shape=(1, 1, 1), brow=None, mood=None, fine=False):
    """One body of the crowd in frame f (origin at the pelvis, z up its spine, looking along -y); s = pelvis to crown in
    metres. expr: one of mug()'s faces, for the ones at the front (smooth and in full); mood: a cheaper painted one for the rest. hands: world points the hands hold. legs: world points of the feet. cut: coat, puffer (quilted) or jumper."""
    dk = dark(coat, 0.55); hi = coat; trim = trim or dk; p = lambda x, y, z: f.p(x * s, y * s, z * s)
    if cut == 'puffer':                                                    # down in tubes: a full curve between two pulled-in seams
        prof, cols = [(.17, -.1), (.228, -.075), (.222, -.012)], [dk, trim, trim]
        for q, r in enumerate((.248, .262, .264)):
            z = .2 * q; prof += [(r * .92, z + .012), (r * 1.03, z + .1), (r * .93, z + .188)]; cols += [coat, hi if q == 2 else coat, dk]
        prof += [(.15, .65), (.095, .69)]; cols += [coat, trim]; cols = cols[:len(prof) - 1]
    elif cut == 'overall':                                                 # a check shirt in bib and brace
        prof = [(.2, -.1), (.25, -.02), (.248, .08), (.228, .17), (.232, .22), (.25, .34), (.262, .46), (.2, .61), (.09, .68)]; cols = [pants, pants, pants, light(pants, .35), coat, hi, coat, dk]
    elif cut == 'jumper':
        prof = [(.17, -.06), (.22, .0), (.215, .06), (.2, .1), (.21, .24), (.225, .34), (.24, .46), (.2, .6), (.09, .68)]; cols = [dk, trim, dk, coat, trim, coat, hi, dk]
    else:
        prof = [(.17, -.12), (.245, -.06), (.24, .02), (.195, .13), (.2, .18), (.225, .32), (.245, .46), (.2, .6), (.09, .68)]; cols = [dk, trim, coat, C('#241d24'), coat, hi, hi, dk]
    BD = rings(m, f.o, f.d(0, 0, 1), [(a * s, b * s) for a, b in prof], cols, coat, bone, n=n, mat=CL, x=f.d(1, 0, 0), sq=0.76, thr=180, cap=False); vertex_paint(BD)
    for q_, v in enumerate(BD['v']):                                       # folds: they start at the belt and the armpits and die out between
        l_ = f.R.transposed() @ (v - f.o); g_ = math.atan2(l_.x, -l_.y); BD['vc'][q_] = list(cloth_tone(BD['vc'][q_], (.3 if cut != 'puffer' else .16) * math.sin(5 * g_ + 9 * l_.z / s + s * 40) + .35 * seg(l_.z / s, .2, .5) - .3 * max(0, abs(math.sin(g_)) - .6)))
    flap = lambda x0, x1, z0, z1, c, nx=2, nz=2, lf=.006, **k: drape(m, [BD], f, [[((x0 + (x1 - x0) * j / (nx - 1)) * s, (z0 + (z1 - z0) * i / (nz - 1)) * s) for j in range(nx)] for i in range(nz)], c, bone, CL, lf * s, **k)
    if cut == 'overall':
        lp_ = light(pants, .45)
        flap(-.135, .135, .13, .43, pants, 5, 4, .017, tones=lambda i, j: lp_ if i == 3 else cloth_tone(pants, .2 if j in (1, 2, 3) else -.25)); flap(-.075, .075, .235, .36, dark(pants, .66), 3, 2, .03); flap(-.08, .08, .33, .365, lp_, 3, 2, .037)
        for k in (1, -1):
            m.tube([p(.1 * k, -.2, .41), p(.13 * k, -.17, .53), p(.11 * k, -.03, .66), p(.05 * k, .17, .5)], .024 * s, lp_, bone, fuse=None, mat=CL, n=4, sub=1); m.ell(p(.1 * k, -.222, .4), .026 * s, C('#e8c040'), bone, fuse=None, mat=CL, sub=1)
    else:
        if mood != 'back':                                                 # the front: a zip in its placket, two pocket flaps
            flap(-.024, .024, -.03, .57, mix(trim, dk, .25), 2, 7, .005); flap(-.0075, .0075, -.02, .55, C('#2a2228'), 2, 6, .012)
            for x_ in (-.105, .105):
                flap(x_ - .05, x_ + .05, .1, .15, dk, 2, 2, .008)
    h = Fr(p(0, -.05, .82), f.r((look, tilt, turn))); q = lambda x, y, z: h.p(x * s, y * s, z * s)
    m.cyl(p(0, 0, .6), h.o, .075 * s, dark(skin, .75), bone, n=6, mat=SK)
    if mood == 'back':
        m.ell(h.o, (.15 * s, .155 * s, .178 * s), skin, bone, rot=h.R, fuse=None, mat=SK, sub=1)
    elif expr:
        mug(m, h, s, skin, bone, expr, shape, brow, SK)
    else:
        plainface(m, h, s, skin, bone, mood or ('scream', 'grit', 'greed', 'oh')[zlib.crc32(bone.encode()) % 4], SK)
    q0 = q; q = lambda x, y, z: q0(x * shape[0], y * shape[1], z * shape[2] if z < .2 else z + .178 * (shape[2] - 1))
    up = h.d(0, 0.12, 1)
    if hair == 'beanie':
        rings(m, q(0, .012, .055), up, [(.165 * s, -.02 * s), (.186 * s, .015 * s), (.176 * s, .065 * s), (.142 * s, .135 * s), (0, .188 * s)], [trim, trim, hat, hat], hat, bone, n=max(8, n - 1), mat=CL, thr=180, cap=False)
        m.ell(q(0, .035, .265), .06 * s, trim, bone, fuse=None, mat=CL, sub=1)
    elif hair == 'cap':
        rings(m, q(0, .012, .055), up, [(.166 * s, 0), (.168 * s, .05 * s), (.13 * s, .12 * s), (0, .145 * s)], None, hat, bone, n=9, mat=CL, thr=180, cap=False)
        m.box(q(0, -.21, .065), (.22 * s, .18 * s, .024 * s), trim, bone, rot=h.r((8, 0, 0)), bevel=.01 * s, mat=CL)
    elif hair == 'hood':
        rings(m, q(0, -.03, .0), h.d(0, 1, 0.1), [(.19 * s, -.1 * s), (.235 * s, -.07 * s), (.225 * s, 0), (.18 * s, .15 * s), (0, .225 * s)], [trim, trim, coat, dk], coat, bone, n=9, mat=CL, x=h.d(1, 0, 0), thr=180, cap=False)
    else:                                                                  # hair, with or without a bun
        m.ell(q(0, .04, .055), (.176 * s, .162 * s, .168 * s), hat, bone, rot=h.R, fuse=None, mat=CL)
        if hair == 'bun':
            m.ell(q(0, .07, .235), .09 * s, hat, bone, fuse=None, mat=CL, sub=2)
        else:
            m.ell(q(0, .12, -.08), (.15 * s, .08 * s, .17 * s), dark(hat, .8), bone, rot=h.R, fuse=None, mat=CL, sub=1)
    if scarf:
        m.torus(p(0, -.02, .63), .128 * s, .058 * s, scarf, bone, rot=f.R, n=9, m=4, mat=CL); sc_ = m.pieces[-1]; sc_['vc'] = [list(cloth_tone(scarf, .5 * math.sin(i_ * 2.4))) for i_ in range(len(sc_['v']))]
        flap(.045, .15, .27, .62, scarf, 3, 6, .008, puff=lambda i, j: (.022 if j == 1 else 0) * s, tones=lambda i, j: light(scarf, .55) if i in (0, 2) else cloth_tone(scarf, .3 if j == 1 else -.5))
    for k, w in zip((1, -1), hands):
        if w is None:
            continue
        a = p(.2 * k, 0, .54); w = V(w); mid = a.lerp(w, .5) + f.d(k, 0.1, -.5).normalized() * elbow[0 if k > 0 else 1] * s; d = (w - mid).normalized(); mid = mid
        limb(m, (a, mid, w - d * .075 * s), (.104 * s, .086 * s, .064 * s), coat, bone, n=7, mat=CL, seed=k + s * 9)
        rings(m, w - d * .1 * s, d, [(.06 * s, -.005 * s), (.08 * s, .005 * s), (.074 * s, .055 * s)], None, trim, bone, n=8 if expr else 7, mat=CL, thr=70)
        hand(m, w, d, f.d(k, 0, 0), .122 * s, skin, bone, SK, fine=fine)
    for k, w in zip((1, -1), legs or ()):
        a = p(.11 * k, 0, -.02); w = V(w); mid = a.lerp(w, .5) + f.d(0, -.16 * s, 0.05 * s); e = w + V((0, 0, .1 * s))
        limb(m, (a, mid, e), (.13 * s, .112 * s, .088 * s), pants, bone, mat=CL)
        shoe(m, w, f.d(0, -1, 0), s, shoes or C('#2a2228'), bone)


def hand(m, w, d, side, r, col, bone, mat='srfw_skin', curl=0.35, spread=1.0, fine=True):
    """A hand at w pointing along d (its palm looks to -(d x side)): a flat palm, four fingers with a bend in them, a thumb."""
    B = basis(d, side); w = V(w); pt = lambda x, y, z: w + B @ V((x * r, y * r, z * r)); dk = dark(col, .74)
    rings(m, pt(0, 0, -.55), B @ Z, [(.34 * r, 0), (.52 * r, .5 * r), (.56 * r, .85 * r), (.4 * r, 1.05 * r)], None, col, bone, n=6, mat=mat, x=B @ X, sq=.56, thr=180)
    if not fine:
        for k in range(3):
            u = k - 1; q0, q1, q2 = pt(u * .34, 0, .3), pt(u * .42 * spread, -curl * .3 - .04, .8), pt(u * .46 * spread, -curl - .02, (1.15, 1.32, 1.1)[k]); rings4(m, [q0, q1, q2], [r * .2, r * .19, r * .09], [col, light(col, .1)], bone, mat, B @ X, n=3)
        rings4(m, [pt(.3, 0, -.2), pt(.7, -curl * .4, .18), pt(.8, -curl * .9, .55)], [r * .22, r * .19, r * .09], [col, light(col, .12)], bone, mat, B @ X, n=3); return
    for k in range(4):
        u = k - 1.5; ln = (.78, .98, .92, .7)[k]; q0, q1, q2 = pt(u * .27, 0, .3), pt(u * .36 * spread, -curl * .3 - .04, .36 + ln * .52), pt(u * .4 * spread, -curl - .02, .36 + ln)
        rings4(m, [q0, q1, q2, q2 + (q2 - q1) * .22], [r * .155, r * .16, r * .12, r * .05], [col, dk if k % 2 else col, light(col, .12)], bone, mat, B @ X)
    rings4(m, [pt(.3, 0, -.2), pt(.7, -curl * .4, .18), pt(.8, -curl * .9, .55)], [r * .2, r * .17, r * .08], [col, light(col, .12)], bone, mat, B @ X)


def rings4(m, pts, rr, cols, bone, mat, side, n=4, sq=1.0):
    """A thin limb through pts, one section at each, a colour for every stretch: what a finger is made of."""
    vs, fs, fc = [], [], []; N = len(pts)
    for i, p in enumerate(pts):
        t = (V(pts[min(N - 1, i + 1)]) - V(pts[max(0, i - 1)])).normalized(); x = (side - t * side.dot(t)).normalized(); y = t.cross(x)
        vs += [V(p) + (x * math.cos(math.tau * (k + .5) / n) + y * math.sin(math.tau * (k + .5) / n) * sq) * rr[i] for k in range(n)]
    for i in range(N - 1):
        for k in range(n):
            q = (k + 1) % n; fs.append([i * n + k, i * n + q, (i + 1) * n + q, (i + 1) * n + k]); fc.append(cols[i])
    fs.append([(N - 1) * n + k for k in range(n)]); fc.append(cols[-1]); return push(m, vs, fs, cols[0], bone, mat, 180, None, fc, wear=0)


def grab(m, w, d, side, r, col, bone, mat='srfw_skin'):
    """The one hand that comes for you, seen from a metre away: a wedge of a palm with its two pads, fingers with knuckles,
    two bends and nails, and a thumb that stands apart. It is spread, and closing."""
    B = basis(d, side); w = V(w); pt = lambda x, y, z: w + B @ V((x * r, y * r, z * r)); dk = mix(dark(col, .6), C('#8a2f28'), .35); lt = light(col, .16); pk = mix(col, C('#e08a78'), .4); NAIL = C('#f6d9c8')
    n = 10; vs, fs, fc = [], [], []; SEC = [(-.95, .34, .3, 0), (-.72, .37, .28, 0), (-.42, .54, .29, .05), (-.05, .66, .27, .06), (.28, .7, .23, .03), (.46, .64, .17, 0)]
    for z, a, b, o in SEC:
        for k in range(n):
            t = math.tau * k / n; c_, s_ = math.cos(t), math.sin(t); vs.append(pt(math.copysign(abs(c_) ** .72, c_) * a + o, math.copysign(abs(s_) ** .8, s_) * b, z))
    for i in range(len(SEC) - 1):
        for k in range(n):
            q = (k + 1) % n; fs.append([i * n + k, i * n + q, (i + 1) * n + q, (i + 1) * n + k]); fc.append(pk if k in (6, 7, 8) and i in (2, 3) else col)
    fs.append([(len(SEC) - 1) * n + k for k in range(n)]); fc.append(col); push(m, vs, fs, col, bone, mat, 180, None, fc, wear=0)
    m.ell(pt(.42, -.2, -.28), (r * .3, r * .17, r * .42), light(pk, .08), bone, rot=B @ Matrix.Rotation(rad(-24), 3, 'Y'), fuse=None, mat=mat, sub=1); m.ell(pt(-.36, -.2, -.34), (r * .24, r * .13, r * .42), light(pk, .08), bone, rot=B, fuse=None, mat=mat, sub=1)
    for x0, z0, x1, z1 in ((-.5, .12, .34, .3), (-.42, -.06, .3, .12)):       # the lines of the palm
        rings4(m, [pt(x0, -.255, z0), pt((x0 + x1) / 2, -.292, (z0 + z1) / 2 - .05), pt(x1, -.27, z1)], [.014 * r, .026 * r, .012 * r], [dk, dk], bone, mat, B @ Z, n=3)
    FI = [(-.5, .98, -27, .135), (-.17, 1.3, -8, .155), (.18, 1.38, 8, .16), (.52, 1.18, 25, .155)]

    def finger(o, dr, up, L, rr, bend):
        """Three bones and two bends; up is the way it closes."""
        pts, rs, cs = [V(o)], [rr * 1.02], []; d_ = V(dr).normalized(); ax = d_.cross(V(up)).normalized(); p = V(o)
        for q, (ln, bd) in enumerate(((.44, bend[0]), (.32, bend[1]), (.26, bend[2]))):
            d_ = Matrix.Rotation(rad(bd), 3, ax) @ d_; a = p; e = p + d_ * ln * L; w0, w1 = ((1.0, .9), (.92, .78), (.8, .62))[q]
            pts += [a.lerp(e, .8), e]; rs += [rr * (w0 + w1) * .47, rr * w1 * 1.13]; cs += [lt if q == 2 else col, dk if q < 2 else lt]; p = e
        pts.append(p + d_ * rr * .5); rs.append(rr * .3); cs.append(lt)
        rings4(m, pts, rs, cs, bone, mat, ax, n=4); bk = (ax.cross(d_)).normalized(); bk = bk if bk.dot(V(up)) < 0 else -bk; o_ = p - d_ * rr * .42 + bk * rr * .5       # the nail is on the back of it
        N_ = Matrix((ax, d_, ax.cross(d_))).transposed(); m.ell(o_, (rr * .5, rr * .66, rr * .2), NAIL, bone, rot=N_, fuse=None, mat=mat, sub=1)
    clo = B @ V((0, -1, 0))
    for x, L, a, rr in FI:
        o = pt(x, 0, .36); finger(o, B @ V((math.sin(rad(a)), .16, math.cos(rad(a)))), clo, L * r, rr * r, (4, 30, 34)); m.ell(pt(x, .12, .4), (r * .15, r * .1, r * .13), lt, bone, rot=B, fuse=None, mat=mat, sub=1)
    finger(pt(.52, -.04, -.32), B @ V((.86, -.22, .5)), B @ V((-.35, -.9, .1)), 1.12 * r, .185 * r, (0, 16, 26))


def shoe(m, w, toe, s, col, bone, mat='srfw_cloth'):
    """On the floor at w, pointing along toe."""
    y = -V((toe[0], toe[1], 0)).normalized(); shoe_(m, Fr(V((w[0], w[1], .078 * s)), Matrix((y.cross(Z), y, Z)).transposed()), s, col, bone, mat)


def shoe_(m, f, s, col, bone, mat='srfw_cloth'):
    """A shoe: ankle over f.o, toe along -y of f, the floor .078 s under it. A round sole with its welt, a toe cap, a tongue."""
    n = 8; SOLE = C('#d9cdb4'); wt = dark(col, .4); cp = light(col, .34); OUT = [(math.sin(math.tau * k / n), -math.cos(math.tau * k / n)) for k in range(n)]; vs, fs, vc = [], [], []
    ol = lambda x, y: (x * (.093 + .014 * max(0, -y)) * (1 - .12 * max(0, y)), -.08 + y * .19)
    for q, (k, z, c) in enumerate(((.94, 0, dark(SOLE, .6)), (1.02, .012, SOLE), (1.0, .038, SOLE), (.94, .05, wt), (.8, .112, col), (.5, .15, dark(col, .7)))):
        for x, y in OUT:
            u, v = ol(x, y); v0 = -.08 if q < 4 else (-.06 if q == 4 else .03); h = z if q < 4 else z * (1 - .2 * max(0, -y) * (q - 3)); vs.append(f.p(u * k * s, (v0 + (v + .08) * k) * s, (h - .078) * s)); vc.append(list(cp if q in (3, 4) and y < -.55 else wt if q == 4 and -.55 < y < -.1 else c))
    for q in range(5):
        for k in range(n):
            g = (k + 1) % n; fs.append([q * n + k, q * n + g, (q + 1) * n + g, (q + 1) * n + k])
    fs += [[k for k in range(n)][::-1], [5 * n + k for k in range(n)]]; pc = push(m, vs, fs, col, bone, mat, 180, wear=0); pc['vc'] = vc
    if (vs[fs[0][1]] - vs[fs[0][0]]).cross(vs[fs[0][2]] - vs[fs[0][0]]).dot(vs[0] - f.o) < 0:
        pc['f'] = [x[::-1] for x in fs]
    return pc


def trouser(m, hip, kn, an, r, col, th, sh, n=7, knee=None):
    """A trouser leg in one skin from hip to cuff, bending at the knee: thigh bone th over it, shin bone sh under it."""
    hip, kn, an = V(hip), V(kn), V(an); u1, u2 = (kn - hip).normalized(), (an - kn).normalized(); md = (u1 + u2).normalized(); L1, L2 = (kn - hip).length, (an - kn).length; fw = (md.cross(u1.cross(u2))).normalized() if u1.cross(u2).length > 1e-4 else Y
    fw = fw if fw.dot(kn - (hip + an) / 2) > 0 else -fw; dk, kc = dark(col, .55), knee or light(col, .22); vs, fs, vc, wl = [], [], [], []
    ST = [(hip - u1 * .13 + Z * .02, u1, r[0] * .86, 0, dk), (hip + u1 * L1 * .42, u1, r[0] * 1.02, 0, col), (kn - u1 * L1 * .2, (u1 * 2 + u2).normalized(), r[1] * 1.03, .15, col), (kn + fw * r[1] * .12, md, r[1] * 1.0, .5, kc), (kn + u2 * L2 * .22, (u1 + u2 * 2).normalized(), r[1] * .97, .85, col), (kn.lerp(an, .66), u2, r[2] * 1.08, 1, col), (an + u2 * .035, u2, r[2] * .94, 1, dk)]
    for p, t, q, w, c in ST:
        x = (fw - t * fw.dot(t)).normalized(); y = t.cross(x)
        for k in range(n):
            a = math.tau * k / n; vs.append(p + (x * math.cos(a) + y * math.sin(a)) * q); wl.append({th: 1 - w, sh: w} if 0 < w < 1 else {sh if w else th: 1.0}); vc.append(list(c if c is not kc or math.cos(a) > .3 else dk))
    for i in range(len(ST) - 1):
        for k in range(n):
            q = (k + 1) % n; fs.append([i * n + k, i * n + q, (i + 1) * n + q, (i + 1) * n + k])
    fs += [[k for k in range(n)][::-1], [6 * n + k for k in range(n)]]; pc = push(m, vs, fs, col, th, 'srfw_cloth', 180, None, None, wl); pc['vc'] = vc; return pc


def hump(m, a, b, out, w, d, col, trim, bone, wt=None, bow=.1):
    """A coat bent over its work, from the hem at a to the collar at b, its back towards out; w across, d deep. Only the
    back is there: a half belt with two buttons, a vent under it, a yoke over the shoulders, and the folds they pull. wt(t) -> weights along it."""
    a, b = V(a), V(b); ax = (b - a).normalized(); L = (b - a).length; o_ = V(out); o_ = (o_ - ax * o_.dot(ax)).normalized(); sd = ax.cross(o_)
    ANG = (-126, -82, -42, -9, 9, 42, 82, 126); dk = dark(col, .4); bl = mix(dark(col, .62), trim, .16)
    ST = [(-.08, .9, trim), (-.01, .98, trim), (-.008, 1.0, col), (.1, .9, dk), (.11, .925, bl), (.18, .925, bl), (.19, .9, dk), (.4, 1.01, col), (.74, 1.075, col), (.76, 1.04, dk), (1.0, .8, trim), (1.1, .46, dark(trim, .5))]
    vs, fs, vc, wl = [], [], [], []; n = len(ANG); sp = lambda t, g, q: a + ax * L * t + o_ * bow * math.sin(math.pi * max(0, min(1, t))) + (o_ * math.cos(rad(g)) * d + sd * math.sin(rad(g)) * w) * q
    for i, (t, r, c) in enumerate(ST):
        for k, g in enumerate(ANG):
            up_ = max(0, 1 - abs(t - .34) / .3) if t > .19 else 0; fo = math.sin(rad(g) * 7 + 1.3 * (t > .5)); q = r * (1 + .03 * fo * up_) * (.95 if k in (3, 4) and i in (2, 3) else 1); vs.append(sp(t, g, q)); wl.append(wt(max(0, min(1, t))) if wt else {bone: 1.0})
            vc.append(list(cloth_tone(c, (.55 * fo * up_ + .22 * math.sin(rad(g) * 5 + 6 * t) - .5 * max(0, abs(g) / 128 - .5)) if c is col else 0) if not (k in (3, 4) and i in (2, 3)) else dk))
    fs = [[i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k] for i in range(len(ST) - 1) for k in range(n - 1)]
    if (vs[fs[24][1]] - vs[fs[24][0]]).cross(vs[fs[24][2]] - vs[fs[24][0]]).dot(o_) < 0:
        fs = [f[::-1] for f in fs]
    for g in (-24, 24):
        m.ell(sp(.145, g, .95), .026, light(trim, .2), bone, fuse=None, mat='srfw_cloth', sub=1); m.pieces[-1]['w'] = [wt(.145) if wt else {bone: 1.0}] * len(m.pieces[-1]['v'])
    pc = push(m, vs, fs, col, bone, 'srfw_cloth', 180, None, None, wl, grime=.55); pc['vc'] = vc; return pc


def grow(m, k):
    """Everything k times as big. The motion is baked first, so feet stay where they were planted: whoever calls this has
    to have divided the ground speed by k."""
    monlib_d._bake_motion(m); m.d['dangles'], m.d['post'] = [], []
    for p in m.pieces:
        p['v'] = [v * k for v in p['v']]
    m.bones = {n: (o * k, par) for n, (o, par) in m.bones.items()}
    m.voxel = m.voxel and m.voxel * k

    def big(fn):
        return lambda t: {b: [q * k for q in list(v)[:3]] + list(v)[3:] for b, v in fn(t).items()}
    m.clips = {n: (d, big(fn), lp) for n, (d, fn, lp) in m.clips.items()}


def bag(m, f, w, h, col, bone, words, ink, edge=None, mat='srfw_cloth'):
    """A paper carrier hanging from f.o, handle and all."""
    m.tube([f.p(-w * .22, 0, -.16), f.p(-w * .12, 0, -.02), f.p(w * .12, 0, -.02), f.p(w * .22, 0, -.16)], .012, dark(col, .5), bone, fuse=None, mat=mat, n=4, sub=1)
    rbox(m, f.p(0, 0, -.15 - h / 2), (w, w * .42, h), col, bone, rot=f.R, bevel=.012, mat=mat, fn=lambda v: V((v.x * (1 - .12 * v.z / h), v.y * (1 - .7 * v.z / h), v.z)))
    for r in (0, 180):
        q = Fr(f.p(0, 0, -.15 - h / 2), f.r((0, 0, r))); word(m, Fr(q.p(0, -w * .235, -h * .2), q.R), words, h * .42, ink, bone, edge, w=w * .8, mat=mat)


# ------------------------------------------------------------------ boss_doorbuster

@model('boss_doorbuster', tris=28000, size=4.6)
def boss_doorbuster(m):
    STL = C('#a9bac6'); STLD = C('#5b6975'); RED = C('#c8261d'); YEL = C('#f0b00e'); BLK = C('#1b181f'); WHT = C('#f0ebdf'); CREAM = C('#ead9b4'); AMB = C('#ffa62a'); FIRE = C('#ff7a1c'); GLASS = C('#7fb9c2'); KRAFT = C('#c2935a'); RUST = C('#7a3f22')
    TEAL = C('#1d8a8c'); PETR = C('#17606c'); AQUA = C('#49a8a0'); MUST = C('#dc9a2a'); BRICK = C('#b8402a'); ORNG = C('#d4602a'); WINE = C('#8e2a34'); NAVY = C('#33528c'); JEAN = C('#4a628c'); SLAT = C('#5c6f94'); OLIVE = C('#74843c'); PLUM = C('#7a3f78')
    MASS = C('#54404e'); SKN = [C(x) for x in ('#e8b090', '#c08256', '#94603c', '#f2caac', '#d69c70')]
    CL, PW, SK = 'srfw_cloth', 'srfw_paint_worn', 'srfw_skin'
    d_style(m, {'matte': CL}, low=0.22, ao=0.46)
    m.voxel = 0.075; m.fuse_share = 350; BIG = 1.15

    crowdb = []
    # ---- bones
    SH = {1: V((1.05, 0.12, 2.3)), -1: V((-1.05, 0.12, 2.3))}; EL = {1: V((1.66, 0.1, 1.5)), -1: V((-1.66, 0.1, 1.5))}; HA = {1: V((1.46, -0.66, 0.78)), -1: V((-1.46, -0.66, 0.78))}
    HF = Fr((0, -1.08, 2.3), (-16, 0, 0)); K_ = 0.93; H = lambda x, y=0.0, z=0.0: HF.p(x * K_, y * K_, z * K_)
    m.bone('body', (0, 0.3, 1.1)); m.bone('chest', (0, 0.25, 1.6), 'body'); m.bone('head', (0, -0.45, 2.3), 'chest')
    m.bone('jaw', H(0, 0.05, -0.68), 'head'); m.bone('eyes', H(0, -0.25, 0.24), 'head'); m.bone('maw', H(0, 0.1, -0.4), 'head'); m.bone('shut', H(0, -0.15, -0.1), 'head')
    for s, L in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + L, SH[s], 'chest'); m.bone('fore' + L, EL[s], 'arm' + L); m.bone('hand' + L, HA[s], 'fore' + L); m.bone('door' + L, EL[s].lerp(HA[s], 0.5), 'fore' + L)
        for b in ('arm', 'fore'):
            m.bone('m' + b + L, m.bones[b + L][0], b + L)
    m.bone('mbody', (0, 0.3, 1.1), 'body'); m.bone('mchest', (0, 0.25, 1.9), 'chest')

    # ---- the core: a warm dusk between them, never a hole
    m.ell((0, 0.26, 1.42), (0.5, 0.42, 0.36), MASS, 'mbody'); m.ell((0, 0.14, 1.78), (0.68, 0.5, 0.5), MASS, 'mchest'); m.ell((0, 0.34, 2.2), (0.8, 0.54, 0.5), C('#b4603c'), 'mchest'); m.ell((0, -0.26, 2.2), (0.46, 0.38, 0.4), MASS, 'mchest')
    # and round it, the scrum: on either side two people with a shoulder to the back of the door and one underneath, all of
    # them real backs. Their hands go where the door goes, so there is never daylight between it and them
    HD = lambda x, y, z: H(x, y, z)
    for s, L in ((1, 'L'), (-1, 'R')):
        gp = 'gp' + L; m.bone(gp, HD(.8 * s, .5, -.4), 'head')
        W1, W2 = (lambda t, b='sa' + L: {b: 1 - .4 * t * t, gp: .4 * t * t}), (lambda t, b='sb' + L: {b: 1 - .4 * t * t, gp: .4 * t * t})
        ca, cb, cc_, ha, hb_ = ((C('#c9482f'), C('#2f8f86'), C('#74467e'), C('#ecd9ac'), C('#e0962c')) if s > 0 else (C('#48a59c'), C('#7a9a4a'), C('#4c5f98'), C('#d8392c'), C('#c9582f')))
        for nm, a, b, out, w_, d_, c_, t_, W, ht, z_ in (('sa' + L, (.46 * s, .5, 2.06), (.6 * s, -.24, 2.36), (.75 * s, -.1, .5), .37, .4, ca, CREAM, W1, ha, -.12), ('sb' + L, (.5 * s, .52, 1.6), (.68 * s, -.32, 1.86), (s, -.1, .12), .33, .36, cb, light(cb, .4), W2, hb_, -.52)):
            m.bone(nm, a, 'mchest'); crowdb.append(nm); hump(m, a, b, out, w_, d_, c_, t_, nm, W); a, b = V(a), V(b); ax = (b - a).normalized(); u_ = V(out).normalized()
            q = b + ax * .13 + u_ * .05; wh = W(1.0); up_ = (ax * .75 + u_ * .6).normalized(); rings(m, q, up_, [(.155, -.04), (.18, .0), (.17, .07), (.125, .15), (0, .2)], [light(ht, .3), ht, ht, dark(ht, .85)], ht, nm, n=7, mat=CL, cap=False, thr=180)['w'] = [wh] * 29
            m.ell(q - up_ * .08, .14, SKN[(1, 3)[s > 0]], nm, fuse=None, mat=SK, sub=1)['w'] = None
            # the arm on the outside, straight at the frame, and the fingers round it
            e = HD(.86 * s, .5, z_); a0 = b - ax * .1 + u_ * .16 + V((.1 * s, 0, -.08)); mid = a0.lerp(e, .5) + V((.13 * s, .1, -.1)); d = (e - mid).normalized(); dk_ = dark(c_, .6)
            pc = rings4(m, [a0, mid, e - d * .1, e - d * .05], [.125, .105, .08, .085], [c_, c_, t_], nm, CL, Z, n=6); pc['w'] = [w for w in (W(.8), {nm: .5, gp: .5}, {gp: 1.0}, {gp: 1.0}) for _ in range(6)]
            m.ell(e, (.07, .06, .085), SKN[(3, 0)[s > 0]], gp, fuse=None, mat=SK, sub=1)
            for i in range(4):
                z = z_ - .085 + .066 * i; rings4(m, [HD(.86 * s, .47, z), HD(.95 * s, .4, z), HD(.93 * s, .24, z)], [.036, .042, .026], [SKN[(3, 0)[s > 0]], light(SKN[(3, 0)[s > 0]], .15)], gp, SK, HF.d(0, 0, 1), n=3)
        hump(m, (.26 * s, .44, 1.44), (.46 * s, -.34, 1.5), (.75 * s, 0, -.6), .3, .33, light(cc_, .22), CREAM, 'mchest', bow=.05)
        hump(m, (.42 * s, .62, 1.32), (.46 * s, .58, 2.12), (.35 * s, 1, .1), .36, .3, (C('#c07a3e'), C('#a8527c'))[s > 0], CREAM, 'mchest')
    # its own two sleeves are one big warm colour, so that from above there is one animal and not twenty people
    SLV = C('#eba233')
    for s, L in ((1, 'L'), (-1, 'R')):
        m.cap(SH[s] + V((-0.2 * s, 0, 0.05)), EL[s], 0.38, 0.28, SLV, 'marm' + L); m.cap(EL[s], HA[s] + V((0, 0, .05)), 0.27, 0.22, SLV, 'mfore' + L)

        for u, c_, r_ in ((.38, RED, .352), (.58, CREAM, .336)):
            d_ = (EL[s] - SH[s]).normalized(); rings(m, SH[s].lerp(EL[s], u) + V((-.2 * s, 0, .05)) * (1 - u), d_, [(r_ - .03, -.05), (r_ + .012, -.035), (r_ + .004, .055), (r_ - .04, .07)], None, c_, 'marm' + L, n=10, mat=CL, cap=False, thr=180)

    # the ones further in: backs, elbows and hats. Every one ends in a cuff and a hand
    rl = random.Random(4)

    def lump(o, n, up, bone, i, s, fam, hats, skins=True):
        n = V(n).normalized(); f = stand(V(o), V(up) + n * .16 + V((rl.uniform(-.35, .35), 0, 0)), n); c = fam[i % len(fam)]; h = hats[(i * 3 + 1) % len(hats)]; t = (CREAM, dark(c, .55), light(c, .3))[i % 3]; sk = dark(SKN[i % 5], .8); d_ = dark(c, .55)
        rings(m, f.o, f.d(0, 0, 1), [(.2 * s, -.12 * s), (.222 * s, -.04 * s), (.188 * s, .03 * s), (.226 * s, .16 * s), (.16 * s, .37 * s), (.08 * s, .44 * s)], [t, d_, c, c, d_], c, bone, n=7, mat=CL, x=f.d(1, 0, 0), sq=.78, thr=180, cap=False)
        q = f.p(rl.uniform(-.03, .03), .02, .5 * s); rings(m, q, f.d(rl.uniform(-.3, .3), .25, 1), [(.1 * s, -.1 * s), (.145 * s, -.02 * s), (.148 * s, .03 * s), (.12 * s, .1 * s), (0, .16 * s)], [sk, t, h, h], h, bone, n=7, mat=CL, thr=180, cap=False)
        for k in (1 if (i + (up.x > 0)) % 2 else -1,):                     # one arm each: the other is under somebody
            a = f.p(.19 * k * s, 0, .29 * s); b_ = f.p((.36 + .05 * (i % 2)) * k * s, -.03 * s, rl.uniform(.02, .3) * s); e = f.p(rl.uniform(.24, .46) * k * s, -.03, rl.uniform(.4, .62) * s if (i + k) % 3 else -.12 * s); d = (e - b_).normalized()
            limb(m, (a, b_, e), (.086 * s, .074 * s, .056 * s), c, bone, n=6)
            rings(m, e - d * .03 * s, d, [(.055 * s, -.02 * s), (.07 * s, 0), (.064 * s, .045 * s)], None, t, bone, n=5, mat=CL, cap=False); m.ell(e + d * .055 * s, .058 * s, sk, bone, fuse=None, mat=SK, sub=1)

    TL = [dark(mix(c, MASS, .25), .9) for c in (TEAL, PETR, AQUA)]
    HC = [MUST, WHT, ORNG, C('#4a3026')]
    i = 0
    for s, L in ((1, 'L'), (-1, 'R')):
        for a, b, bn, u, rr, z_, fam in ((SH[s], EL[s], 'marm', .8, .25, 1.1, TL),):
            d = V((0.45 * s, 1, 0.1)).normalized(); i += 1; lump(a.lerp(b, u) + d * rr, d, a - b, bn + L, i, z_, fam, HC)


    # ---- the crowd. (bone name, parent, frame, size, coat ...)
    crowd = {}

    def body(nm, par, f, s, coat, sk, hat, **k):
        m.bone(nm, f.o, par); crowd[nm] = f; shopper(m, f, s, nm, coat, SKN[sk % 5], hat, AMB, **k)
    # the front: pushing, faces to you. Warm coats under the sill, cold sleeves either side
    body('s0', 'root', stand((0.02, -0.7, 0.68), (0.04, -0.26, 1), (0, -1, 0.1)), 0.8, MUST, 0, NAVY, hands=((0.42, -1.0, 1.52), (-0.4, -1.0, 1.52)), look=-18, trim=WHT, scarf=RED, cut='puffer', expr='grit', shape=(1.12, 1, .96), n=9)
    body('s1', 'root', stand((0.56, -0.62, 0.72), (0.12, -0.28, 1), (0.05, -1, 0.1)), 0.74, ORNG, 2, OLIVE, hands=((1.0, -0.72, 1.9), (0.62, -0.98, 1.5)), look=-20, trim=CREAM, hair='cap', expr='greed', shape=(.94, 1, 1.12), brow=C('#1a1210'), n=9)
    body('s2', 'root', stand((-0.56, -0.62, 0.72), (-0.12, -0.28, 1), (0.1, -1, 0.1)), 0.74, BRICK, 3, C('#5a3420'), hands=((-0.62, -0.98, 1.5), (-1.0, -0.7, 1.9)), look=-18, trim=CREAM, hair='bun', scarf=MUST, expr='scream', shape=(1, 1, 1.05), brow=C('#4a2a18'), n=9)
    # whoever holds it up has legs of his own: hips, knees and ankles, and he runs on them
    runners = {}

    def legs_(nm, f, S, feet, knees, r, pc, sc, cuff=None, ph=0.0, hip=(.11, 0, -.02), toe=.25):
        """feet, knees: rest points for his left (+x of the frame) and right."""
        o0 = m.bones[nm][0]
        for i, k in enumerate((1, -1)):
            h_ = f.p(hip[0] * k, hip[1], hip[2]); an = V(feet[i]) + V((0, 0, .13)); kn = V(knees[i]); a, b, c = (nm + x + 'ab'[i] for x in ('th', 'sn', 'ft'))
            m.bone(a, h_, nm); m.bone(b, kn, a); m.bone(c, an, b); trouser(m, h_, kn, an, r, pc, a, b); d = (an - kn).normalized()
            if cuff:
                rings(m, an - d * .045, d, [(r[2] * .98, 0), (r[2] * 1.3, .005), (r[2] * 1.27, .07), (r[2] * .9, .075)], None, cuff, b, n=7, mat=CL, thr=60, cap=False)
            shoe(m, feet[i], f.d(toe * k, -1, 0), S, sc[i % len(sc)], c)
            ax = (an - h_).normalized(); bend = kn - h_; bend = bend - ax * bend.dot(ax)
            plant_ik(m, a, b, c, bend=bend, clips=(), move=lambda cl, t, i=i, nm=nm: gait(cl, t, nm, ph + .5 * i))
        runners[nm] = f

    for nm, x_, pc_, sc_, ph in (('s1', .56, JEAN, (WHT, TEAL), .25), ('s2', -.56, NAVY, (BRICK, MUST), .0)):
        f = crowd[nm]; ft = [V((x_ + .16 * k, -.54 - .06 * k, 0)) for k in (1, -1)]; legs_(nm, f, .8, ft, [V((x_ + .18 * k, -.84, .42)) for k in (1, -1)], (.13, .11, .085), pc_, sc_, None, ph)
        m.ell(f.p(0, .02, -.05), (.195, .165, .13), pc_, nm, rot=f.R, fuse=None, mat=CL)
    f = crowd['s0']; runners['s0'] = f                                       # the one in the middle has given up on the floor: he hangs on, knees drawn up
    m.ell(f.p(0, .03, -.04), (.19, .16, .13), OLIVE, 's0', rot=f.R, fuse=None, mat=CL)
    for i, k in enumerate((1, -1)):
        kn, ft = f.p(.17 * k, -.3, -.02 - .05 * i), f.p(.15 * k, -.13 + .05 * i, -.34); b = 'dg%d' % i; m.bone(b, f.p(.1 * k, 0, -.02), 's0'); limb(m, (f.p(.1 * k, .13, .0), kn, ft + f.d(0, 0, -.03)), (.135, .11, .086), OLIVE, b, leg=True); shoe_(m, Fr(ft + f.d(0, 0, -.02), f.r((14, 0, 10 * k))), .78, PLUM, b)
    # the ridge: up and over, red to the crown
    body('s6', 'chest', stand((-0.56, 0.34, 2.6), (-0.12, -0.28, 1), (-0.25, -1, -0.1)), 0.76, C('#e8653a'), 1, C('#2b1d1a'), hands=((-0.38, -0.5, 3.16), (-1.02, 0.2, 3.5)), look=-14, turn=-10, trim=CREAM, hair='hair', cut='jumper')
    # the back has its own front: four who have had enough of this queue
    b0 = stand((0.0, 1.0, 1.72), (0.0, 0.1, 1), (0, 1, 0.12)); w0 = (V((-0.62, 1.4, 2.86)), V((0.62, 1.4, 2.86)))
    body('s8', 'chest', b0, 0.98, RED, 0, C('#6b3a1e'), hands=w0, look=-6, trim=WHT, hair='bun', cut='puffer', shout=1.6, scarf=MUST, n=10, elbow=(.1, .1))
    for nm, w, c, wd in (('bgA', w0[0], C('#fbe9b0'), 'DEAL'), ('bgB', w0[1], WHT, 'SALE')):
        m.bone(nm, w, 's8'); bag(m, Fr(w + V((0, .02, .0)), (0, 0, 180 + (14 if nm == 'bgA' else -14))), .56, .52, c, nm, wd, RED, None); dangle(m, [nm], w + V((0, 0, -.5)), freq=1.3, damp=.15, lim=60)
    f = stand((0.7, 0.86, 1.72), (0.12, -0.1, 1), (-0.3, -1, 0)); body('s7', 'chest', f, 0.84, C('#e07a30'), 2, MUST, hands=((0.62, 0.45, 2.62), (1.12, 0.5, 2.5)), look=-22, trim=MUST, mood='back')      # climbing, with a pack for the week
    rbox(m, f.p(0, .27, .3), (.46, .26, .56), OLIVE, 's7', rot=f.R, bevel=.06, mat=CL); m.box(f.p(0, .42, .2), (.34, .1, .26), dark(OLIVE, .75), 's7', rot=f.R, mat=CL); rings(m, f.p(-.3, .26, .66), f.d(1, 0, 0), [(.05, -.005), (.1, 0), (.105, .3), (.1, .6), (.05, .605)], [CREAM, NAVY, NAVY, CREAM], NAVY, 's7', n=7, mat=CL)
    f = stand((-0.72, 0.6, 1.7), (-0.2, 0.42, 1), (-0.35, 1, 0.1)); w = V((-1.18, 1.62, 2.5)); body('s3', 'chest', f, 0.86, OLIVE, 4, CREAM, hands=(w, (-0.42, 1.28, 1.72)), look=-14, turn=8, trim=CREAM, hair='hood', shout=.5, n=8)                            # taking a picture of it
    kn, ft_ = f.p(-.24, -.36, .06), f.p(-.34, -.44, -.2); limb(m, (f.p(-.1, .06, -.02), kn, ft_), (.13, .112, .084), C('#6b4a34'), 's3', leg=True); shoe_(m, Fr(ft_ + V((0, 0, -.02)), stand((0, 0, 0), (0, -.25, 1), f.d(-.2, -1, 0)).R), .82, MUST, 's3')      # one leg over whoever is under him
    ph = stand(w + V((0, .02, .1)), (0, 0, 1), f.o + V((0, 0, .7)) - w); m.box(ph.o, (.15, .03, .27), BLK, 's3', rot=ph.R, mat=CL); flat(m, Fr(ph.p(0, -.015, 0), ph.R), [[(-.06, -.11), (.06, -.11), (.06, .11), (-.06, .11)]], C('#bfe6ff'), 's3', CL, .004)
    m.bone('kick', (0, 1.0, 1.6), 'chest')                                   # she has not touched the ground since Thursday
    for k, x in enumerate((.13, -.13)):
        b = 'kick%d' % k; a = V((x, 1.0, 1.62)); m.bone(b, a, 'kick'); kn, ft = V((x * 1.5, 1.22 - .05 * k, 1.36)), V((x * (1.2 + k), 1.16 + .16 * k, 1.04 + .07 * k)); limb(m, (a, kn, ft), (.135, .112, .076), PLUM, b, n=9, seed=k, leg=True); d = (ft - kn).normalized()
        B_ = stand(ft + d * .06, -d, (x * 1.5, 1, -.3)); rings(m, ft - d * .05, d, [(.07, 0), (.088, .01), (.084, .075), (.06, .085)], None, WHT, b, n=8, mat=CL, cap=False, thr=180); shoe_(m, Fr(B_.p(0, 0, .01), B_.R), .82, MUST, b)
    # two who got up on the shoulders for a better view: whatever side you come from, this is a crowd
    for s, L, c_, sk, ht, hr_, md in ((1, 'L', C('#f4e4bc'), 4, RED, 'cap', 'greed'), (-1, 'R', C('#e2432e'), 1, C('#241a1c'), 'hair', 'scream')):
        f = stand((1.02 * s, .5, 2.42), (.3 * s, -.02, 1), (s, -.42, .05)); w = V((1.62 * s, -.3, 3.12)); body('rd' + L, 'chest', f, .8, c_, sk, ht, hands=((w, V((1.42 * s, .72, 2.5))) if s < 0 else (V((1.42 * s, .72, 2.5)), w)), look=-4, trim=WHT, hair=hr_, cut='puffer' if s > 0 else 'coat', mood=md, n=8)
        g = stand(w + V((.02 * s, 0, .2)), (.12 * s, -.3, 1), (s, -.25, .1)); plate(m, g, [(-.24, -.17), (.24, -.17), (.24, .17), (-.24, .17)], .02, WHT, 'rd' + L, .006, mat=CL)
        word(m, Fr(g.p(0, 0, -.1), g.R), ('-70%', 'MINE')[s < 0], .2, RED, 'rd' + L, w=.4, lift=.012, mat=CL); flat(m, Fr(g.p(0, .02, 0), g.r((0, 0, 180))), [[(-.16, z), (.16, z), (.16, z + .04), (-.16, z + .04)] for z in (-.08, .04)], C('#c9bfa8'), 'rd' + L, CL, .006)
    # arms: teal from the shoulder to the fist, a face at every joint
    for s, L, c1, c2, c3, h1, h2 in ((1, 'L', TEAL, AQUA, PETR, MUST, RED), (-1, 'R', TEAL, PETR, AQUA, ORNG, CREAM)):
        d1 = (SH[s] - EL[s]).normalized(); d2 = (EL[s] - HA[s]).normalized()
        body('a2' + L, 'fore' + L, stand(HA[s].lerp(EL[s], 0.12) + V((-0.1 * s, -0.22, 0.08)), d2 + V((0, -0.3, 0)), (-0.55 * s, -1, 0.2)), 0.62, c3, 4 if s > 0 else 1, h1, hands=((EL[s] + V((-0.08, -0.4, 0.12)), EL[s] + V((-0.3, -0.4, 0.0))) if s > 0 else (EL[s] + V((0.3, -0.4, 0.0)), EL[s] + V((0.08, -0.4, 0.12)))), look=-10, hair='hood' if s > 0 else 'bun', trim=MUST)
    # behind, under each side of it, stands somebody who lifts with his back. This is not how you lift
    DEN, CUF = C('#5f86bd'), C('#dfe8f4'); bearer = {}
    for s, L, sh_c, sk, ht, hr_, ex, shp in ((1, 'L', C('#c8462c'), 0, YEL, 'beanie', 'grit', (1.08, 1, .98)), (-1, 'R', C('#d99a2c'), 2, C('#7a4426'), 'hair', 'scream', (.98, 1, 1.08))):
        f = stand((.66 * s, .74, .62), (-.1 * s, .1, 1), (.34 * s, 1, -.02)); b = 'bear' + L; bearer[L] = f; m.bone(b, f.o, 'root'); S_ = .74
        shopper(m, f, S_, b, sh_c, SKN[sk], ht, AMB, hands=[(V((.98 * s, .98, 1.5)), V((.34 * s, .98, 1.5)))[q] for q in ((1, 0) if s > 0 else (0, 1))], look=8, turn=0, trim=dark(sh_c, .6), hair=hr_, pants=DEN, cut='overall', expr=ex, shape=shp, n=9, elbow=(.12, .12))
        m.ell(f.p(0, 0, -.05), (.21, .18, .14), DEN, b, rot=f.R, fuse=None, mat=CL, sub=1)
        g_ = lambda x, y, z: (lambda q: V((q.x, q.y, z)))(f.p(x, y, 0)); legs_(b, f, .82, [g_(.17 * k, -.08, 0) for k in (1, -1)], [g_(.19 * k, -.2, .38) for k in (1, -1)], (.135, .118, .095), DEN, (C('#3a3340') if s > 0 else C('#7a4426'),), CUF, .12 if s > 0 else .37, hip=(.1, 0, -.03))

    HB = 1.13; PV = H(0, -.05, -.86); SC = lambda p: PV + (V(p) - PV) * HB      # the door is made to one size and hung a size bigger, from its sill up
    # ---- fists: two shopping baskets, worn as gloves
    for s, L in ((1, 'L'), (-1, 'R')):
        f = stand(HA[s] + V((0, -0.06, -0.36)), (0, 0.32, 1), (0.1 * s, -1, 0.0)); b = 'hand' + L; g = lambda c, sz, col=RED, r=(0, 0, 0), bv=0.0: rbox(m, f.p(*c), sz, col, b, rot=f.r(r), bevel=bv, mat=PW) if bv else m.box(f.p(*c), sz, col, b, rot=f.r(r), mat=PW)
        g((0, 0, -0.2), (0.62, 0.72, 0.09), dark(RED, .7))
        m.box(f.p(0, 0, 0.0), (0.58, 0.68, 0.38), dark(RED, .34), b, rot=f.R, mat=PW)
        for z, w in ((-0.06, 0.02), (0.07, 0.05)):
            for c, sz in (((0.31 + w / 2, 0, z), (0.05, 0.74 + w, 0.05)), ((-0.31 - w / 2, 0, z), (0.05, 0.74 + w, 0.05)), ((0, -0.36 - w / 2, z), (0.66 + w, 0.05, 0.05))):
                g(c, sz)
        for c, sz, v_ in (((0.36, 0, 0.2), (0.1, 0.86, 0.11), .03), ((-0.36, 0, 0.2), (0.1, 0.86, 0.11), .03), ((0, -0.41, 0.2), (0.8, 0.1, 0.11), .03), ((0, 0.41, 0.2), (0.8, 0.1, 0.11), 0)):
            g(c, sz, light(RED, .08), bv=v_)
        for i in range(4):
            q = -0.27 + 0.18 * i; g((q, -0.35, 0), (0.06, 0.05, 0.36), r=(6, 0, 0)); g((0.31, q * 1.1, 0), (0.05, 0.06, 0.36), r=(0, 6, 0)); g((-0.31, q * 1.1, 0), (0.05, 0.06, 0.36), r=(0, -6, 0))
        m.tube([f.p(-0.36, -0.1, 0.22), f.p(-0.34, -0.5, 0.34), f.p(0, -0.6, 0.38), f.p(0.34, -0.5, 0.34), f.p(0.36, -0.1, 0.22)], 0.03, STL, b, fuse=None, mat=PW, n=6, sub=1)

    # ---- forearms: the doors they took with them, and who was still using them
    DF = {}
    for s, L in ((1, 'L'), (-1, 'R')):
        ax = (EL[s] - HA[s]).normalized(); f = DF[L] = stand(EL[s].lerp(HA[s], 0.44) + V((0.3 * s, 0.02, 0.1)), ax, (s, -0.12, 0.3)); b = 'door' + L; sx = 1 if f.d(1, 0, 0).y > 0 else -1; HW_, HH = .41, .7

        def bent(p):                                                       # the top corner at the back met a wall
            q = max(0.0, p.x * sx / HW_ + p.z / HH - .95); return p + V((-sx * .1 * q, -.3 * q * q, -.05 * q))
        D = lambda c, sz, col, bv=0.02, mat=PW, r=(0, 0, 0), seg=None, warp=False: rbox(m, f.p(*c), sz, col, b, rot=f.r(r), bevel=bv, mat=mat, seg=seg, fn=(lambda v, c=V(c): bent(v + c) - c) if warp else None)
        plate(m, Fr(f.p(0, .02, 0), f.R), [(x * sx, z) for x, z in ([(-.37, -.62), (.37, -.62), (.37, .12), (.2, .2), (.24, .38), (.06, .4), (.02, .64), (-.37, .64)][::sx])], .04, GLASS, b, .004, mat=CL)
        D((HW_ * sx, 0, 0), (.12, .13, 2 * HH + .1), STL, .025, seg=.5, warp=True); D((-HW_ * sx, 0, 0), (.12, .13, 2 * HH + .1), STL, .025)
        D((0, 0, HH), (2 * HW_ - .1, .12, .13), STL, .025, seg=.5, warp=True); D((0, 0, -HH), (2 * HW_ - .1, .12, .18), STL, .025)
        flat(m, f, [([(x * sx, z) for x, z in q][::sx], C('#cfeaea')) for q in ([(-.3, -.6), (-.2, -.6), (-.02, .1), (-.12, .1)], [(-.12, -.6), (-.08, -.6), (.1, .1), (.06, .1)])], WHT, b, CL, .024)
        D((0, -0.1, -0.47), (.78, 0.06, 0.075), YEL, 0.02)
        sg = Fr(f.p(-.05 * sx, -0.075, 0.42), f.r((0, 6 * s, 0))); c_ = RED if s < 0 else C('#2d7a45')
        plate(m, sg, [(-0.3, -0.16), (0.3, -0.16), (0.3, 0.16), (-0.3, 0.16)], 0.03, WHT, b, 0.01, mat=PW, back=False); flat(m, sg, [[(-.275, -.135), (.275, -.135), (.275, .135), (-.275, .135)]], c_, b, CL, .034)
        word(m, Fr(sg.p(0, 0, -0.09), sg.R), 'PULL' if s < 0 else 'PUSH', 0.18, WHT, b, None, lift=0.04, w=0.47)
        star = lambda r0, r1, n_, j=0: [(math.sin(math.tau * i / n_) * (r0 if i % 2 else r1 * (1 + .18 * math.sin(i * 4 + j))), -.06 + math.cos(math.tau * i / n_) * (r0 if i % 2 else r1 * (1 + .18 * math.sin(i * 4 + j)))) for i in range(n_)]
        fan = lambda P_: [[(0, -.06), P_[i], P_[(i + 1) % len(P_)]] for i in range(len(P_))]
        hf = stand(f.p(0, -.0, -.06), V((0, 0, 1)) + f.d(0, 0, .5), f.d(0, -1, -.08)); hs = 1.0; sk = SKN[(3, 4)[s < 0]]
        if s < 0:                                                          # head first through a door marked PULL
            flat(m, f, fan(star(.2, .36, 18)[::-1]), WHT, b, CL, .03); flat(m, f, fan(star(.17, .25, 18, 1)[::-1]), BLK, b, CL, .036)
            h = Fr(hf.p(0, -.17, .02), hf.r((-6, 8, 10))); mug(m, h, hs, sk, b, 'scream', (1.02, 1, 1.02), C('#7a2f14'), SK); rings(m, hf.p(0, .03, -.09), h.o - hf.p(0, .03, -.09), [(.1, 0), (.082, .16)], None, dark(sk, .8), b, n=8, mat=SK, cap=False, thr=180)
            rings(m, h.p(0, .02, .05), h.d(0, .3, 1), [(.16, -.02), (.172, .03), (.15, .11), (0, .16)], None, C('#a8431c'), b, n=9, mat=CL, cap=False, thr=180)
            a, w = f.p(.21, .0, -.22), f.p(.3, -.3, -.36); d = (w - a).normalized(); sleeve(m, a, w - d * .04, .085, .068, TEAL, b, n=7); rings(m, w - d * .07, d, [(.06, 0), (.082, .005), (.08, .05), (.05, .055)], None, WHT, b, n=7, mat=CL); hand(m, w + d * .04, d + V((0, 0, .5)), f.d(1, 0, 0), .12, sk, b, SK, curl=.2, spread=1.5)
        else:                                                              # and one who pushed, and is still pushing
            flat(m, f, [[(.27 * math.cos(math.tau * i / 12), -.04 + .24 * math.sin(math.tau * i / 12)) for i in range(12)]], C('#dff0ee'), b, CL, .03)
            mug(m, Fr(hf.p(0, .02, 0), hf.R), hs * 1.1, sk, b, 'squash', (1.16, .92, 1.0), C('#3a2418'), SK); rings(m, hf.p(0, .02, .07), hf.d(0, .1, 1), [(.2, -.03), (.21, .02), (.17, .11), (0, .16)], [WHT, RED, RED], RED, b, n=9, mat=CL, cap=False, thr=180)
            for k in (1, -1):
                hand(m, f.p(.27 * k, -.045, -.17), f.d(.3 * k, 0, 1), f.d(-k, 0, 0), .13, light(sk, .2), b, SK, curl=-.05, spread=1.5)
        for xs_, z0 in ((-sx, -.2), (sx, -.38)):                           # hands round the edge of it, from the inside
            for i in range(4):
                z = z0 + .085 * i; e = HW_ * xs_; rings4(m, [f.p(e * .92, .09, z), f.p(e * 1.2, .05, z), f.p(e * 1.2, -.07, z + .01), f.p(e * .86, -.1, z + .015)], [.04, .048, .046, .028], [SKN[(1, 2)[s > 0]], dark(SKN[(1, 2)[s > 0]], .8), light(SKN[(1, 2)[s > 0]], .12)], b, SK, f.d(0, 0, 1), n=3)

    # ---- the head is the door
    hb = lambda c, sz, col, bone='head', r=(0, 0, 0), bv=0.03, mat=PW, **k: rbox(m, H(*c), tuple(q * K_ for q in sz), col, bone, rot=HF.r(r), bevel=bv, mat=mat, **k)
    hb((0, 0.34, 0.02), (1.62, 0.36, 1.5), STLD, bv=.04); hb((0, 0.13, 0.3), (1.4, 0.2, 0.86), STLD, bv=.02)
    for s in (1, -1):
        hb((0.8 * s, -0.04, 0.0), (0.22, 0.4, 1.56), STL, bv=0.04)
        for z in (-0.45, 0.05, 0.5):
            m.box(H(0.8 * s, -0.25, z), (0.075, 0.04, 0.075), STLD, 'head', rot=HF.R, mat=PW)
        hb((0.8 * s, -0.05, -0.72), (0.3, 0.46, 0.22), YEL, bv=0.04); haz(m, Fr(H(0.8 * s, -0.27, -0.72), HF.R), 0.28, 0.19, 'head', th=0.02, sw=0.09)
    hb((0, -.03, 1.075), (1.7, .2, .06), C('#ffe9a8'), bv=.02)                 # the lamp ledge along the top: the brightest line on it, so that one sees from above where the head ends
    # the sign sits back over the lintel: it never roofs the eyes
    hb((0, 0.14, 0.87), (1.56, 0.34, 0.36), RED, bv=0.05); hb((0, -0.04, 0.875), (1.42, 0.04, 0.29), BLK, bv=0.012)
    word(m, Fr(H(0, -0.062, 0.785), HF.R), 'OPEN 5 AM', 0.18, YEL, 'head', None, w=1.2, lift=.004, fat=.2)
    # eyes: two lit panes under a frown, and something in each that looks back
    for s in (1, -1):
        e = Fr(H(0.375 * s, -0.02, 0.22), HF.R); fr_ = [(.35 * s, -.27), (.35 * s, .4), (-.35 * s, .22), (-.35 * s, -.27)]; pane = [(.3 * s, -.13), (.3 * s, .34), (-.31 * s, .13), (-.31 * s, -.12), (-.2 * s, -.215), (.18 * s, -.215)]
        o_ = (lambda P_: P_ if s < 0 else P_)
        plate(m, e, fr_, 0.1, BLK, 'head', 0.02, mat=PW, back=False); plate(m, Fr(e.p(0, -0.1, 0), e.R), pane, 0.05, AMB, 'eyes', 0.015, mat='glow', back=False)
        pu = e.p(-.09 * s, -.16, -.02); E_ = Fr(pu, HF.r((0, 10 * s, 0))); rings(m, E_.o, E_.d(0, -1, 0), [(.165, -.004), (.13, .012), (0, .02)], None, C('#ff3d0c'), 'eyes', n=16, mat='glow', x=E_.d(0, 0, 1), sq=.82, thr=180, cap=False); rings(m, E_.p(-.01 * s, -.016, 0), E_.d(0, -1, 0), [(.115, 0), (.09, .018), (0, .026)], None, C('#1a0806'), 'eyes', n=12, mat=CL, x=E_.d(0, 0, 1), sq=.54, thr=180, cap=False); m.ell(e.p(-.125 * s, -.2, .04), (.02, .012, .028), WHT, 'eyes', rot=HF.R, fuse=None, mat=CL, sub=1)
        for q, sz in (((.13 * s, -.158, .0), (.016, .012, .4)), ((0, -.158, .02), (.6, .012, .016))):
            m.box(e.p(*q), sz, BLK, 'head', rot=e.R, mat=PW)
        hb((0.4 * s, -0.2, 0.53), (0.86, 0.17, 0.17), STL, r=(0, 17 * -s, 0), bv=0.035); hb((0.4 * s, -0.285, 0.505), (0.8, 0.03, 0.06), YEL, r=(0, 17 * -s, 0), bv=0.01)
        hb((0.42 * s, -0.12, -0.05), (0.7, 0.13, 0.08), STL, r=(0, 6 * s, 0), bv=0.02)      # a bag under each eye
    hb((0, -0.15, 0.18), (0.13, 0.2, 0.62), STL, fn=lambda v: V((v.x * (1.35 - 1.1 * v.z), v.y * (1.2 - .9 * v.z), v.z)))
    # the mouth: lit from inside, and who is in it
    hb((0, 0.13, -0.42), (1.36, 0.04, 0.62), FIRE, 'maw', mat='lamp', bv=.01)
    for i, (x, z, hr, c_, sk) in enumerate(((-0.4, -0.42, 'beanie', TEAL, 0), (0.0, -0.46, 'hair', PLUM, 3), (0.4, -0.42, 'hood', MUST, 1))):
        m.bone('in%d' % i, H(x, 0.02, z - 0.3), 'head'); f = Fr(H(x, 0.02, z - 0.3), HF.r((4, x * -14, 0)))
        o = f.p(0, -.03, (.4, .43, .41)[i]); q = Fr(o, HF.r((-6, (8, 0, -6)[i], x * 30))); b = 'in%d' % i; hc = [RED, C('#8a4a1e'), MUST][i]; hs = (.72, .76, .7)[i]; sh_ = ((1.1, 1, .95), (.96, 1, 1.1), (1.12, .9, .95))[i]
        rings(m, f.p(0, .02, 0), f.d(0, 0, 1), [(.13, 0), (.15, .14), (.06, .25)], None, c_, b, n=8, mat=CL, x=f.d(1, 0, 0), sq=.7, cap=False, thr=180); mug(m, q, hs, SKN[sk], b, ('greed', 'scream', 'squash')[i], sh_, None if i != 1 else C('#5a3014'), SK)
        k_ = hs / .72; rings(m, q.p(0, .012, .04), q.d(0, .14, 1), [(.124 * k_ * sh_[0], -.01), (.128 * k_ * sh_[0], .035), (.1 * k_ * sh_[0], .1), (0, .135)], [WHT if i == 0 else hc, hc, hc], hc, b, n=11, mat=CL, cap=False, thr=180)
        if i == 0:
            m.ell(q.p(0, .03, .185), .035, WHT, b, fuse=None, mat=CL, sub=1)
        elif i == 1:                                                       # she did her hair for this
            for k in (1, -1):
                m.tube([q.p(.1 * k, .02, .06), q.p(.15 * k, .0, -.04), q.p(.13 * k, -.01, -.16)], [.045, .055, .035], hc, b, fuse=None, mat=CL, n=5, sub=1)
        else:
            m.torus(q.p(0, -.0, -.0), .15, .036, hc, b, rot=q.r((90, 0, 0)), n=11, m=4, mat=CL)
    # hands over the sill: gripping it, out and down. None of them is ever higher than the mouth
    for i, (x0, x1, dx, c_, sk) in enumerate(((-0.52, -0.6, -.55, OLIVE, 1), (-0.2, -0.24, -.2, WINE, 4), (0.2, 0.24, .2, NAVY, 0), (0.52, 0.6, .55, TEAL, 2))):
        a, w = H(x0, 0.0, -0.44), H(x1, -0.35, -0.70); b = 'gr%d' % i; m.bone(b, a, 'head'); d = (w - a).normalized(); sleeve(m, a, w - d * .05, .075, .062, c_, b, n=7)
        rings(m, w - d * .07, d, [(.06, -.005), (.078, .0), (.076, .045), (.04, .05)], None, WHT, b, n=7, mat=CL); hand(m, w + d * .03 + HF.d(0, 0, -.02), HF.d(dx, -.35, -1), HF.d(1 if i % 2 else -1, 0, 0), .135, SKN[sk], b, SK, curl=.25, spread=1.25, fine=True)
    zmin = lambda b, R, o: min((R @ (v - o)).z for pc in m.pieces if pc['bone'] == b for v in pc['v'])      # how far below its bone a part reaches once it is turned
    FG = zmin('handL', Matrix.Identity(3), HA[1]) + HA[1].z
    a, w = H(-0.06, 0.05, -0.46), H(-0.14, -0.66, -0.8); m.bone('gr4', a, 'head'); d = (w - a).normalized(); mid = a.lerp(w, .5) + V((0, 0, .06))      # and one that wants you personally
    limb(m, (a, mid, w), (.1, .092, .076), RED, 'gr4'); rings(m, w - d * .04, d, [(.07, 0), (.095, .01), (.09, .06), (.05, .065)], None, WHT, 'gr4', n=8, mat=CL); grab(m, w - d * .01 + HF.d(.03, -.5, 1).normalized() * .15, HF.d(.03, -.5, 1), HF.d(1, 0, 0), .235, SKN[0], 'gr4', SK)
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
        x = -0.4 + 0.2 * i; L_ = (0.16, 0.11, 0.18, .1, .15)[i]; rings(m, H(x, -0.2, -0.71), HF.d((i % 2 - .5) * .25, -0.1, 1), [(0.05, 0), (0.05, L_ * .7), (0.012, L_)], [STL, WHT], STL, 'jaw', n=5, mat=PW)
    # the drum it rolls up on: slats, lapped
    DR = [(0.0, 0), (0.22, 0)]; Dc = [STLD]
    for i in range(6):
        z = 2.0 * i / 6; DR += [(.27, z + .01), (.232, z + 2.0 / 6 - .005)]; Dc += [RUST, STL if i % 2 else mix(STL, STLD, .4)]
    rings(m, H(-1.0, 0.32, 0.98), HF.d(1, 0, 0), DR + [(0.0, 2.005)], Dc + [STLD], STL, 'head', n=8, mat=PW, thr=50, x=HF.d(0, 0, 1), cap=False)

    # ---- the horns it unrolled into: slats lapped like shingle, wound tight, torn to a point, and aimed at you
    for s, L in ((1, 'L'), (-1, 'R')):
        m.bone('horn' + L, H(0.9 * s, 0.3, 1.0), 'head'); N = 15

        yw = rad(68); F_ = Vector((s * math.sin(yw), -math.cos(yw), 0)); A_ = Vector((-s * math.cos(yw), -math.sin(yw), 0)); cc = Vector((1.06 * s, .34, .28))      # like a bighorn's: up, out, down and round, and the last of it comes forward past the door

        def at(u):
            a = rad(-6 + 300 * u ** .92); r_ = .6 * (1 - u) ** .8 + .15; go = ease(seg(u, .5, 1))
            return cc + F_ * (r_ * math.sin(a) * 1.04 + .66 * go) + Vector((0, 0, r_ * math.cos(a) - .16 * go)) + A_ * (.2 * u + .8 * go)
        vs, fs, fc = [], [], []
        sec = lambda W, T: [(-W / 2, -T * .22), (-W / 2, T * .28), (-W * .36, T / 2), (W * .36, T / 2), (W / 2, T * .28), (W / 2, -T * .22), (W * .3, -T / 2), (-W * .3, -T / 2)]
        for i in range(N):
            tip = i > N - 5; c = (YEL if i % 2 else BLK) if tip else (STL, mix(STL, STLD, .45), light(STL, .12), mix(STL, STLD, .25))[i % 4]; ed_ = RUST if tip else YEL; cen = []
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
    LAV = C('#9a72bc'); GF = stand(V((0.02, 0.36, 3.02)) + SC(H(0, .32, 1.25)) - H(0, .32, 1.25), (0, -0.12, 1), (0.06, -1, 0.1)); m.bone('gran', GF.o, 'chest')
    shopper(m, GF, 0.76, 'gran', LAV, SKN[3], C('#efeaf0'), AMB, hands=(None, None), look=-4, trim=CREAM, hair='bun', shout=1.5, scarf=WHT)
    g = lambda x, y, z: GF.p(x * .76, y * .76, z * .76)
    for k in (1, -1):                                                      # knees out, sensible shoes
        limb(m, (g(.1 * k, -.02, .02), g(.24 * k, -.34, .06), g(.26 * k, -.42, -.22)), (.1, .088, .062), C('#5c4a6e'), 'gran', n=7); shoe_(m, Fr(g(.26 * k, -.43, -.27), GF.R), .62, C('#3a2c30'), 'gran')
        m.torus(g(.062 * k, -.215, .855), 0.046, 0.009, YEL, 'gran', rot=GF.r((90, 0, 0)), n=7, m=3, mat=PW)
    a, w = g(-.2, 0, .54), g(-.3, -.78, .86); m.bone('point', a, 'gran'); mid = a.lerp(w, .5) + V((0, 0, -.05)); d = (w - mid).normalized()       # onward
    limb(m, (a, mid, w - d * .03), (.076, .064, .048), LAV, 'point', n=7); rings(m, w - d * .05, d, [(.045, 0), (.058, .005), (.056, .035), (.03, .04)], None, CREAM, 'point', n=6, mat=CL); m.ell(w + d * .02, 0.05, SKN[3], 'point', fuse=None, mat=SK, sub=1); m.cone(w, w + d * 0.19, 0.024, 0.014, SKN[3], 'point', n=5, mat=SK)
    a, w = g(.2, 0, .54), g(.62, -.12, .98); m.bone('bag', a, 'gran'); mid = g(.46, 0, .6); d = (w - mid).normalized()
    limb(m, (a, mid, w - d * .03), (.076, .064, .048), LAV, 'bag', n=7); rings(m, w - d * .05, d, [(.045, 0), (.058, .005), (.056, .035), (.03, .04)], None, CREAM, 'bag', n=6, mat=CL); m.ell(w, 0.055, SKN[3], 'bag', fuse=None, mat=SK, sub=1)
    m.bone('purse', w, 'bag'); m.torus(w + V((0, 0, -0.1)), 0.1, 0.018, BLK, 'purse', rot=(90, 0, 60), n=9, m=3, mat=PW); rbox(m, w + V((0, 0, -0.33)), (0.4, 0.17, 0.28), RED, 'purse', rot=(0, 0, 60), bevel=0.05, mat=PW, fn=lambda v: V((v.x * (1 - .5 * v.z), v.y, v.z))); m.ell(w + V((-.07, -.05, -0.2)), 0.04, YEL, 'purse', fuse=None, mat=PW, sub=1)
    dangle(m, ['purse'], w + V((0, 0, -0.4)), freq=1.5, damp=0.15, lim=70)
    tk = Fr(g(0, -.215, .28), GF.r((-6, 0, 0))); plate(m, tk, [(-0.16, -0.1), (0.16, -0.1), (0.16, 0.1), (-0.16, 0.1)], 0.02, WHT, 'gran', 0.006, mat=CL, back=False); word(m, Fr(tk.p(0, 0, -.06), tk.R), '001', 0.12, RED, 'gran', lift=0.024, w=0.26)
    TV = Fr((-1.0, 0.24, 3.66), (-20, 8, -8)); m.bone('tv', TV.o, 's6')
    rbox(m, TV.o, (0.96, 0.17, 0.62), light(KRAFT, .25), 'tv', rot=TV.R, bevel=0.02, mat=CL)
    for y, r in ((-0.085, 0), (0.085, 180)):
        q = Fr(TV.p(0, y, 0), TV.r((0, 0, r))); X_ = lambda pts: [(x * 1.24, z * 1.24) for x, z in pts]
        flat(m, q, [(X_([(-.34, -.06), (.34, -.06), (.34, .22), (-.34, .22)]), BLK), (X_([(-.31, -.035), (.31, -.035), (.31, .195), (-.31, .195)]), C('#9fdcf0')), (X_([(-.35, -.22), (.35, -.22), (.35, -.08), (-.35, -.08)]), WHT)], BLK, 'tv', CL, 0.006); flat(m, q, [(X_([(-.31, -.035), (.31, -.035), (.31, .04), (.05, .1), (-.15, .03), (-.31, .07)]), C('#4f9a58'))], BLK, 'tv', CL, 0.011)
        word(m, Fr(q.p(0, 0, -.262), q.R), 'BIG TV', 0.15, C('#c01c14'), 'tv', None, w=.8, lift=.012, fat=.22)

    # ---- the impact: low, on the floor in front of it, clear of the face
    FX = V((0, -2.35, 0.12)); m.bone('hitfx', FX)
    for k in range(9):
        a = math.pi * k / 8; d = V((math.cos(a), -.25 - .75 * math.sin(a), 0.32 + .12 * (k % 2))).normalized()
        m.lathe([(0, 0), (0.075, 0.18), (0, 0.55 + 0.2 * (k % 3))], AMB, 'hitfx', base=FX + d * .45, axis=d, n=4, mat='glow')

    # ---- the door a size up, with everything that hangs on it
    kids = {'head'}
    for b in bone_order(m):
        if m.bones[b][1] in kids:
            kids.add(b)
    for pc in m.pieces:
        w = pc.get('w'); pc['v'] = [v.lerp(SC(v), sum(x for b, x in w[i].items() if b in kids) if w and w[i] else float(pc['bone'] in kids)) for i, v in enumerate(pc['v'])]
    for b in kids:
        m.bones[b] = (SC(m.bones[b][0]), m.bones[b][1])

    # ---- light and shade by rank: the door and its eyes lead, the horns and the arm doors come second, and the crowd stays
    # under them in two families, wine and brown, navy and teal. Three things may shout: a red jacket, a television, one bag
    FACE = {b for b in kids if b[:2] != 'gp'}; LOUD = {'s8', 'tv', 'bgB'}; SECOND = {'doorL', 'doorR', 'handL', 'handR'}; GRAN = {'gran', 'point', 'bag', 'purse'}

    def rank(c, p, pc):
        b, mt = pc['bone'], pc['mat']
        if mt in monlib.GLOW_PEAK or b == 'hitfx':
            return c
        lo, hi = min(c), max(c); sat = (hi - lo) / hi if hi > 1e-4 else 0
        if b in FACE:
            if mt == PW and sat < .5 and hi > .05:                         # bare steel: pale and a little warm against the blue floor, and lighter the higher it is
                k = .2 + .4 * seg(p.z, 1.7, 3.3); return [min(1, x * (1 + .5 * k) + (y - x) * k * .5) for x, y in zip(c, C('#fff0d2'))]
            return c
        if b in LOUD:
            return c
        if b in SECOND:
            return [x * (.8 if mt == SK else .72) for x in c]
        low = .7 + .3 * seg(p.z, .25, 2.5)
        if mt == SK:
            return [x * .88 * (.35 + .65 * low) for x in c]
        r_, g_, b_ = (max(0, x) ** (1 / 2.2) for x in c); h, sa, v = colorsys.rgb_to_hsv(r_, g_, b_)
        if b in GRAN:
            low = 1.0; v *= 1.12
        q = h - 1 if h > .68 else h; grey = 1 - seg(sa, .1, .3)               # smooth all the way: a fold must not change its family half way down
        hf, vf = (-.035 + .095 * seg(q, .0, .07), .87) if q < .16 else (.5 + .105 * seg(q, .48, .58), .86)
        base = colorsys.hsv_to_rgb(hf % 1, sa * .78, v * vf); gr = colorsys.hsv_to_rgb(.07, .2, v * .64)      # what was cream is the grey of a coat that has been leaned on
        return [max(0, x * (1 - grey) + y * grey) ** 2.2 * low for x, y in zip(base, gr)]
    contact(m, .07, .45, lambda pc: pc['bone'] not in FACE and pc['mat'] not in monlib.GLOW_PEAK); paint(m, rank)

    # ---- motion
    names = [n for n in crowd]; nofx = {'hitfx': P(s=0.02), 'gr4': P(s=0.02)}

    def level(p, want=0.0):
        """Keep the door upright whatever is carrying it: the face leans `want` degrees forward of its rest tilt (it
        rests 16 back, looking up at the high camera). The chest and body may bow; the door may not."""
        h = p.get('head') or P(); c = sum((p.get(b) or P())[3] for b in ('body', 'chest')); h = list(h); h[3] = want - c; p['head'] = h; return carry(p)

    BO = bone_order(m)

    def carry(p):
        """The five who stand under it are nobody's limbs: each goes where the load goes, and stays upright on his own legs."""
        W = fk(m, {b: p[b] for b in ('body', 'chest') if b in p}, BO)
        for nm, (par, kx, lean, zlo) in HOLD.items():
            o = m.bones[nm][0]; q = W[par] @ (o - m.bones[par][0]) - o; e = p.get(nm) or P(); yaw = (p.get('body') or P())[5] + ((p.get('chest') or P())[5] if par == 'chest' else 0); fall = max(0.0, -q.z)
            z = max(zlo - o.z, q.z) if q.z < 0 else q.z * .25; p[nm] = P(loc=(q.x * kx + e[0], q.y * kx + e[1], z + e[2]), rot=(e[3] + lean * min(1.0, fall / .3), e[4], yaw * .5 + e[5]))
        return p
    HOLD = {'bearL': ('body', .9, -4, .635), 'bearR': ('body', .9, -4, .635), 's1': ('chest', .95, 24, .555), 's2': ('chest', .95, 24, .555), 's0': ('chest', .95, 16, .5)}

    home = {}

    def gait(cl, t, nm, ph):
        """Feet: at the run, two short quick steps to every one of the giant's; otherwise down, until the hips have gone too far."""
        if cl == 'death':
            return None
        if cl == 'move':                                                   # planted for half of a 0.267 s step: it goes back 4.4 x 0.133 = 0.587 m in that time, however his hips swing
            if nm not in home:
                q_ = [m.clips[cl][1](i / 12).get(nm) or P() for i in range(12)]; home[nm] = [sum(x[i] for x in q_) / 12 for i in (0, 1)]
            dx, dy = home[nm]; u = (2 * t + ph) % 1.0; T_ = .2933 / BIG; b_ = nm[0] == 'b'; x0 = dy + (-.02 if b_ else .1)
            if u < .5:
                k = u / .5; return V((dx, x0 - T_ + 2 * T_ * k, 0)), (0, 0, 0)
            k = (u - .5) / .5; w = math.sin(math.pi * k); return V((dx, x0 + T_ - 2 * T_ * ease(k), .17 * w ** .8)), ((-1 if b_ else 1) * 0 + 38 * w * (1.2 - 1.6 * k), 0, 0)
        p = m.clips[cl][1](t).get(nm) or P(); dx, dy = p[0], p[1]; d = Vector((dx, dy, 0)); l_ = d.length; d = d * max(0.0, 1 - .1 / l_) if l_ > 1e-6 else d
        st = .07 * max(0.0, sn(2 * t, ph)) ** 1.5 if cl == 'rage' else 0; return d + V((0, 0, st)), (0, 0, 0)

    def reach(s, to, k):
        """Swing a whole arm from rest so that its fist points along `to` from the shoulder, k of the way."""
        r0 = (HA[s] - SH[s]).normalized(); q = r0.rotation_difference(V(to).normalized()); e = _eul(Quaternion().slerp(q, k).to_matrix()); return P(rot=e)

    def mob(t, k=1.0, sp=1):                                               # nobody in here stands still
        out = {}
        for i, n in enumerate(names):
            q = 1 + (i * 7) % 3; o = i * 0.37; out[n] = P(rot=(3.2 * k * sn(sp * t, o), 2.6 * k * sn(sp * t, o + .3), 4.5 * k * sn(sp * t, o * 1.7 + .1 * q)))
        for i, n in enumerate(crowdb):                                     # the scrum heaves, one after the other
            out[n] = P(loc=(0, -.035 * k ** .5 * max(0, sn(2 * sp * t, .27 * i)), 0), rot=(0, 2.2 * k ** .5 * sn(sp * t, .27 * i), 3 * k ** .5 * sn(2 * sp * t, .27 * i)))
        for i, L in enumerate('LR'):                                       # the two who carry it: a tremble in the knees
            out['bear' + L] = P(loc=(0, 0, -.012 * k ** .5 * abs(sn(4 * sp * t, .3 * i))), rot=(1.4 * k ** .5 * sn(2 * sp * t, .4 * i), 1.6 * k ** .5 * sn(4 * sp * t, .2 * i), 0))
        for i in range(2):
            out['dg%d' % i] = P(rot=(-(9 + 5 * i) * k ** .5 * sn(2 * sp * t, .5 * i), 0, 0))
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

    # it runs at 4.4 m/s: a planted foot or fist has to go back exactly that fast, so half of a 0.533 s cycle covers 1.17 m
    CYC = 16 / 30; TR = 4.4 / BIG * CYC * .5 / 2

    def step(ph, lift, dy=0.0, dz=0.0, heel=26, toe=0.0):
        def mv(c, t):
            if c != 'move':
                return None
            u = (t + ph) % 1.0
            if u < .5:                                                     # down, and going back with the floor
                k = u / .5; return V((0, dy - TR + 2 * TR * k, dz)), (toe * seg(k, .7, 1), 0, 0)
            k = (u - .5) / .5; w = math.sin(math.pi * k); return V((0, dy + TR - 2 * TR * ease(k), dz + lift * w ** .8)), (toe * (1 - seg(k, 0, .3)) + heel * w * (1.3 - 2 * k), 0, 0)
        return mv
    for s, L in ((1, 'L'), (-1, 'R')):                                     # the crates are knuckles: each lands with the opposite foot, takes the weight and shoves
        plant_ik(m, 'arm' + L, 'fore' + L, 'hand' + L, bend=(.75 * s, .65, .1), clips=(), move=step(0.46 if s > 0 else 0.96, .42, dy=-.18, dz=-FG, heel=30))

    def move(t):                                                           # a stampede on its knuckles, door up
        b = sn(2 * t, .08); w = sn(t, .0)
        return level(merge(nofx, mob(t, 2.0), gran(t, 2.5), {'body': P(loc=(.05 * w, 0, .045 * b - .23), rot=(9, 5 * w, 14 * sn(t, .25))), 'chest': P(loc=(0, 0, -.02), rot=(8 + 3 * b, -8 * w, -20 * sn(t, .25))), 'head': P(loc=(0, -.06, .06), rot=(0, 3 * w, 7 * sn(t, .25))), 'jaw': P(rot=(9 + 6 * b, 0, 0)), 'shut': P(loc=(0, 0, .04 + .03 * b))}), 1 + 3 * b)
    m.clip('move', CYC, move, True)

    def attack(t):                                                         # draw back, then the whole queue at once, knees bent and door first
        w = seg(t, 0, .25) * (1 - seg(t, .28, .39)); k = seg(t, .28, .39) * (1 - seg(t, .72, 1)); im = bump(t, .37, .43, .66); sh = math.sin(t * 90) * bump(t, .39, .42, .62); gr = seg(t, .3, .41) * (1 - seg(t, .66, .84))
        arm = {}
        for s, L in ((1, 'L'), (-1, 'R')):
            a = reach(s, (1.55 * s, -.35, .55), w); b_ = reach(s, (1.0 * s, -.75, -1.1), k); arm['arm' + L] = P(rot=(a[3] + b_[3], a[4] + b_[4], a[5] + b_[5])); arm['fore' + L] = P(rot=(-20 * w - 8 * k, 0, 0))
        return level(merge(mob(t, 1.4), gran(t, 1 + 2 * im), arm, {'hitfx': P(s=max(.02, 1.15 * im)), 'gr4': P(s=max(.02, 1.1 * gr), rot=(-6 * gr, 0, 8 * sh)), 'body': P(loc=(0, .3 * w - .72 * k, .05 * w - .22 * k + .02 * sh), rot=(-7 * w + 7 * k, 1.5 * sh, 0)), 'chest': P(rot=(-9 * w + 9 * k, 0, 0)), 'head': P(loc=(0, .06 * w - .32 * k, .05 * w + .1 * k), s=1 + .06 * k),
                                                        'jaw': P(rot=(24 * w + 14 * k, 0, 0)), 'shut': P(loc=(0, 0, .11 * w + .07 * k)), 'maw': P(s=1 + .05 * w), 'eyes': P(s=1 + .06 * (w + k)),
                                                        'gran': P(loc=(0, 0, .16 * bump(t, .36, .46, .7)), rot=(-14 * w + 22 * k, 0, 0)), 'bag': P(rot=(60 * w - 60 * k, 0, 0))}), 5 * w + 9 * k)
    m.clip('attack', 0.62, prompt(attack, .43, .62), False)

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
          'doorL': ((2.35, -0.5, 0.16), None, 0.38, 0.6, dict(arc=0.3, hop=0.05)), 'doorR': ((-2.0, 0.7, 0.16), None, 0.4, 0.62, dict(arc=0.3, hop=0.05)), 'kick': ((.2, 1.6, .15), (-40, 0, 30), .34, .6, dict(arc=.3))}
    for s, L in ((1, 'L'), (-1, 'R')):                                     # whoever was pushing lets go
        tg['gp' + L] = ((.95 * s, -.1, .3), (30, 0, 40 * s), .36, .56, dict(hop=0.0))
    e3 = lambda x: Euler([rad(a) for a in x], 'XYZ').to_matrix()
    for s, L in ((1, 'L'), (-1, 'R')):
        W_ = stand((0, 0, 0), (.35 * s, 1, 0) if s > 0 else (-1, .3, 0), (.1 * s, -.12, 1)).R @ DF[L].R.inverted(); x, y, _ = tg['door' + L][0]; tg['door' + L] = (V((x, y, .13)) - W_ @ (DF[L].o - m.bones['door' + L][0]) * 1.0, W_) + tg['door' + L][2:]
        f = bearer[L]; W_ = stand((0, 0, 0), (.75 * s, 1, .06), (.1 * s, -.05, 1)).R @ f.R.inverted(); tg['bear' + L] = (V((.72 * s, 1.15, .2)), W_, .3 if s > 0 else .34, .56, dict(arc=.1, hop=.05))      # flat on their backs, at last
    # Gran rides the lintel down: her seat goes to the top of the fallen drum
    HP, HR = V(tg['head'][0]), e3(tg['head'][1]); D0 = HP + HR @ (SC(H(0, .32, .98)) - m.bones['head'][0]); tg['gran'] = (D0 + V((0, -.02, .23)), (-6, 0, 8), 0.4, 0.62, dict(arc=0.06, hop=0.06))
    for s, L in ((1, 'L'), (-1, 'R')):                                     # arms fall outwards, and each crate tips over on the floor
        ra = (EL[s] - SH[s]).rotation_difference(V((1.0 * s, -.25, -.12))).to_matrix(); rf = (HA[s] - EL[s]).rotation_difference(V((.35 * s, -1, -.06))).to_matrix(); A_ = V((.95 * s, .35, .3)); E_ = A_ + ra @ (EL[s] - SH[s]); W_ = E_ + rf @ (HA[s] - EL[s])
        tg['arm' + L] = (A_, ra, .36, .6, dict(hop=.0)); tg['fore' + L] = (E_, rf, .36, .6, dict(hop=.0)); hr = e3((14, 96 * s, 20 * s)); tg['hand' + L] = (V((W_.x + .12 * s, W_.y - .1, -zmin('hand' + L, hr, HA[s]))), hr, .36, .6, dict(hop=.06))
    spots = [(-1.3, -1.9), (1.45, -1.75), (0.5, -2.5), (1.9, 0.6), (-1.95, 0.1), (1.0, 1.5), (-0.9, 1.6), (0.15, 1.9), (-1.7, 1.3), (1.85, 1.6), (2.25, -1.3), (1.3, -0.6), (2.6, 0.2), (-2.35, -0.9), (-1.35, -0.65), (-2.6, 0.9), (0.9, 0.6), (1.6, 0.2), (-0.95, 0.5), (-1.55, 0.55)]
    r2 = random.Random(11)
    for i, n in enumerate(names):
        x, y = spots[i % len(spots)]; z = 0.2; back = i % 3 != 0; f = crowd[n]; yaw = r2.uniform(-180, 180); want = Euler((rad(-24 if back else 14), rad(88 if i % 2 else -88), rad(yaw)), 'XYZ').to_matrix(); t0 = 0.3 + 0.012 * i
        if n in ('s5', 's6', 's7'):                            # some land on the coats
            x, y = {'s5': (.45, .5), 's6': (-.5, .35), 's7': (.6, 1.1)}[n]; z = 0.98
        tg[n] = ((x, y, z), want @ f.R.inverted(), t0, t0 + 0.26 + 0.03 * (i % 3), dict(arc=0.35 + 0.12 * (i % 3), hop=0.05))

    def last(t):
        r = seg(t, .02, .2); f = seg(t, .34, .6); d = seg(t, .66, .9); sh = math.sin(t * 70) * r * (1 - seg(t, .3, .42)); fl = max(0.02, 1 - .97 * d)
        sq = (1 + .35 * f, 1 + .35 * f, 1 - .72 * f)
        out = merge(nofx, mob(t * .4, 2 * r * (1 - f)), {'body': P(loc=(0, .1 * r, 0), rot=(-6 * r, 3 * sh, 0)), 'chest': P(rot=(-8 * r * (1 - f), 3 * sh, 0)), 'head': P(rot=(-2 * r, 5 * sh, 0)), 'jaw': P(rot=(24 * r - 18 * d, 0, 0)), 'shut': P(loc=(0, 0, .1 * r - .3 * seg(t, .62, .68))), 'eyes': P(s=(1, 1, max(.04, 1 - .96 * d))), 'maw': P(s=fl),
                                                        'armR': reach(-1, (-1.6, -.4, -.2), r), 'armL': reach(1, (1.6, -.4, -.2), r), 'foreR': P(rot=(-20 * r * (1 - f), 0, 0)), 'foreL': P(rot=(-20 * r * (1 - f), 0, 0)), 'point': P(rot=(10 * sn(t * 3) * d, 0, 0)), 'mbody': P(s=sq), 'mchest': P(loc=(0, .1 * f, -.62 * f), s=(1 + .12 * f, 1 + .2 * f, 1 - .62 * f))})
        for L in 'LR':
            for b in ('arm', 'fore'):
                out['m' + b + L] = P(s=1 - .55 * f)
        return out
    scatter2(m, tg, 2.4, last, hop=0.05); grow(m, BIG); cull(m, lambda pc: pc['bone'][:-1][-2:] in ('th', 'sn', 'ft') or pc['bone'][:2] == 'dg')


# ------------------------------------------------------------------ liquid (used by mon_bosses_f.py)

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


def _lining(pc, c, col):
    """Paint the side of a sheet that looks at c."""
    v, fc = pc['v'], pc['fc']
    for i, f in enumerate(pc['f']):
        if pc['e'][i]:
            continue
        n = (v[f[1]] - v[f[0]]).cross(v[f[2]] - v[f[0]]); o = sum((v[k] for k in f), Vector()) / len(f)
        if n.dot(c - o) > 0:
            h = max(0.0, min(1.0, o.z / 3.2)); fc[i] = mix(dark(col, .55), col, h)
