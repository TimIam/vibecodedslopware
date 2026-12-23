"""The packs of the Ember Warehouse (docs/DUNGEONS-2.md): warehouse imp, slag golem, night crew. The hound is in mon_ember_hound.py.
Vane's Lot 1 has been burning for years and the shift never ended. Dark sooty bodies with one bright safety colour each, so
they read on a floor lit orange: a yellow hard hat, a traffic cone, lime tape and a blue torch flame."""
import math, random
from monlib_b import *
from mon_things import fall_apart
from ember_kit import *
from monlib_b import _wm, _eul, _ez, _resample

rad = math.radians
SOOT = C('#2b2327'); HOT = C('#ff9a1e'); HOTTER = C('#ffd84a'); LAVA = C('#ff8218')
PW = 'srfw_paint_worn'


def molten(pc, hi=0.78, lo=0.3):
    """Paint a body of slag: hot in the middle, crusting toward its rim. Never so hot that the crust (js/ember-mat.js) melts away."""
    hi, lo = 0.2 + hi * 0.38, 0.1 + lo * 0.25
    c = sum(pc['v'], Vector()) / len(pc['v']); e = [max(0.02, max(abs(v[i] - c[i]) for v in pc['v'])) for i in range(3)]
    return hot(pc, lambda v: heat(hi - (hi - lo) * min(1.0, Vector([(v[i] - c[i]) / e[i] for i in range(3)]).length / 1.3) ** 1.5))


def blaze(m, p, d, bone, s=1.0):
    """A thrown handful of fire on two bones (bone, bone + '2'): one tall tongue, three that lick round it."""
    p, d = V(p), V(d).normalized(); a = d.orthogonal().normalized(); b_ = d.cross(a); m.bone(bone + '2', p + d * 0.12 * s, bone)
    core(m.ball(p + d * 0.03 * s, 0.085 * s, HOTTER, bone, mat='fire', sub=2), p, (0.1 * s,) * 3, 1.0, 0.7)
    tongue(m, p - d * 0.04 * s, d, 0.46 * s, 0.1 * s, bone, side=a, n=7, st=6, tip=bone + '2')
    for k in range(3):
        q = a * math.cos(k * 2.1 + 0.4) + b_ * math.sin(k * 2.1 + 0.4); tongue(m, p + q * 0.045 * s, d + q * 0.45, (0.3 - 0.04 * k) * s, 0.055 * s, bone, side=q, curl=-0.3)


def lit_from(col, p, r, k=0.6, to=C('#e0602a')):
    """Paint for things beside a fire: warmer the nearer they are to p."""
    p = V(p)
    return lambda v: mix(col, to, k * max(0.0, 1 - (v - p).length / r) ** 1.5)


def aim(m, pose, U, Fd, B, rest, up='armR', lo='foreR', par='chest'):
    """Set an arm by where it points in the model: U the upper arm, Fd the forearm, B what the fist holds. rest = the same three at rest."""
    Rc = _wm(m, pose, par).to_3x3().normalized(); u0, f0, b0 = rest

    def Fm(x, y):
        x = V(x).normalized(); y = V(y); y = (y - x * y.dot(x)).normalized(); return Matrix((x, y, x.cross(y))).transposed()
    R1 = u0.normalized().rotation_difference(Rc.transposed() @ V(U).normalized()).to_matrix(); W1 = Rc @ R1
    pose[up] = P(rot=_eul(R1)); pose[lo] = P(rot=_eul(W1.transposed() @ Fm(Fd, B) @ Fm(f0, b0).transposed()))
    return pose


def aims(m, t, keys):
    """[(time, U, Fd, B, ease)...] -> the three directions at t."""
    a = keys[0]
    for b_ in keys[1:]:
        if t <= b_[0]:
            k = _ez((t - a[0]) / (b_[0] - a[0]), b_[4]); return [V(x).normalized().slerp(V(y).normalized(), min(1.0, max(0.0, k))) for x, y in zip(a[1:4], b_[1:4])]
        a = b_
    return [V(x) for x in a[1:4]]


# ------------------------------------------------------------------ mon_warehouse_imp
# Squat furnace imp of the loading dock: a potbelly stove for a stomach with its little door swinging, horns pushed
# through a company hard hat, a box cutter as long as its arm and a lit fuse for a tail. It is the thing that goes off.

@model('mon_warehouse_imp', tris=8800, size=1.1)
def mon_warehouse_imp(m):
    b(m)
    m.slim = True; SK = C('#8c3a30'); BEL = C('#c4683c'); HORN = C('#e6d3a6'); HAT = C('#ffd01c'); VEST = C('#a8d61e'); TAPE = C('#f2f0dc'); IRON_ = C('#4b4a52'); TEAL = C('#2a8f9c'); ST = C('#c3cad0'); CORD = C('#e2cfa0'); T_W = C('#f4ead0')
    m.alias = {'srfw_bone': 'srfw_skin', 'srfw_canvas': 'srfw_cloth', 'srfw_leather': 'srfw_cloth', 'srfw_iron': PW, 'srfw_paper': 'srfw_cloth', 'srfw_wax': 'srfw_skin'}
    r = skeleton(m, H=1.0, hip=0.3, hunch=12, y0=0.05, sh_w=0.215, hip_w=0.125, stance=1.35, knee=0.07, neck=0.0, head_r=0.2, head_fwd=0.07, ua=0.2, fa=0.2, hand=0.09,
                 armR=dict(spread=42, swing=20, elbow=70, twist=6), armL=dict(spread=46, swing=30, elbow=88, twist=10), ankle=0.07, ball=0.1, heel=0.05, turn=20)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc; M_ = 'srfw_skin'
    m.bone('jaw', Hc + V((0, 0.02, -0.07)), 'head'); m.bone('earL', Hc + V((0.2, 0.02, 0.0)), 'head'); m.bone('earR', Hc + V((-0.2, 0.02, 0.0)), 'head'); m.bone('hat', Hc + V((0, 0.16, 0.08)), 'head')
    TL = [Pc + V(p) for p in ((0, 0.14, 0.02), (0, 0.29, -0.06), (0.04, 0.42, 0.04), (0.12, 0.5, 0.24), (0.14, 0.52, 0.48), (0.08, 0.49, 0.7), (0.05, 0.53, 0.89))]
    m.bone('tail1', TL[0], 'body'); m.bone('tail2', TL[2], 'tail1'); m.bone('tail3', TL[4], 'tail2'); m.bone('spark', TL[6], 'tail3'); m.bone('fume', TL[6], 'tail3'); m.bone('trail', r.hc[-1], 'foreR'); m.bone('cutsp', r.hc[-1], 'foreR')
    # ---- body: all stomach
    g = m.group('skin', voxel=0.0115, tris=2700, smooth=4)
    Bc = Q(0.36, -0.05)
    m.ell(Bc, (0.225, 0.215, 0.205), SK, 'body', fuse=g, mat=M_); m.ell(Q(0.85, 0.02), (0.18, 0.135, 0.13), SK, 'chest', fuse=g, mat=M_); m.ell(Pc + V((0, 0.03, 0.0)), (0.17, 0.15, 0.11), SK, 'body', fuse=g, mat=M_)
    m.ell(Hc + V((0, 0.0, 0.0)), (0.235, 0.2, 0.165), SK, 'head', fuse=g, mat=M_); m.ell(Hc + V((0, -0.08, -0.075)), (0.215, 0.15, 0.085), SK, 'head', fuse=g, mat=M_); m.cap(S, Hc, 0.09, 0.09, SK, 'chest', fuse=g, mat=M_)
    m.cap(Hc + V((0, -0.17, 0.03)), Hc + V((0, -0.265, 0.0)), 0.058, 0.05, SK, 'head', fuse=g, mat=M_); m.ell(Hc + V((0, -0.3, -0.004)), (0.07, 0.064, 0.056), SK, 'head', fuse=g, mat=M_)        # a snout that clears the peak, and a round red nose on it
    m.ell(Hc + V((0, -0.115, -0.168)), (0.185, 0.14, 0.05), SK, 'jaw', fuse=g, mat=M_)                         # underbite
    for sx in (1, -1):
        nm = r.side(sx); eb = 'ear' + nm
        m.cap(Hc + V((sx * 0.03, -0.185, 0.095)), Hc + V((sx * 0.17, -0.13, 0.12)), 0.034, 0.028, SK, 'head', fuse=g, mat=M_)
        m.tube([Hc + V((sx * 0.19, 0.02, 0.0)), Hc + V((sx * 0.35, 0.03, 0.02)), Hc + V((sx * 0.56, 0.07, 0.12))], [0.075, 0.074, 0.009], SK, eb, fuse=g, mat=M_, n=8)
        m.sculpt(g, s_groove([Hc + V((sx * 0.23, -0.04, 0.0)), Hc + V((sx * 0.34, -0.045, 0.02)), Hc + V((sx * 0.47, 0.0, 0.075))], 0.03, 0.03)); m.paint(Hc + V((sx * 0.35, -0.045, 0.02)), (0.16, 0.05, 0.05), C('#e0703a'), 0.6, group=g)
        sh, el, wr = r.sh[sx], r.el[sx], r.wr[sx]
        m.tube([S.lerp(sh, 0.4), sh, sh.lerp(el, 0.5), el], [0.075, 0.07, 0.056, 0.048], SK, 'arm' + nm, fuse=g, mat=M_, n=8); m.tube([el, el.lerp(wr, 0.45), wr], [0.05, 0.062, 0.045], SK, 'fore' + nm, fuse=g, mat=M_, n=8)
        hj, kn, an = r.hj[sx], r.kn[sx], r.an[sx]
        m.tube([hj, hj.lerp(kn, 0.4), kn], [0.1, 0.095, 0.066], SK, 'leg' + nm, fuse=g, mat=M_, n=8); m.tube([kn, an], [0.066, 0.05], SK, 'shin' + nm, fuse=g, mat=M_, n=8)
        D = Matrix.Rotation(rad(sx * r.turn), 3, 'Z'); q = lambda x, y, z, An=an, D=D: V((An.x, An.y, 0)) + D @ V((x, y, z))
        m.ell(q(0, -0.045, 0.05), (0.07, 0.105, 0.05), SK, 'foot' + nm, rot=(0, 0, sx * r.turn), fuse=g, mat=M_)
        for x in (-0.05, 0, 0.05):
            m.tube([q(x * 0.8, -0.1, 0.042), q(x * 1.3, -0.16, 0.034)], [0.032, 0.024], SK, 'foot' + nm, fuse=g, mat=M_, n=6, sub=1); m.cone(q(x * 1.3, -0.165, 0.036), q(x * 1.45, -0.215, 0.01), 0.017, 0.002, HORN, 'foot' + nm, n=4, mat='srfw_bone')
    f = Fr(r.hc[-1], (-14, 0, -10)); fist(m, r.hc[-1], f.d(0, 0, 1), f.d(0.2, -1, 0), 0.074, SK, 'foreR')
    F = Fr(r.hc[1], frame_zy(r.d2[1], (0, -0.4, 1)).to_4x4()); m.ell(F.p(0, 0, 0), (0.06, 0.036, 0.056), SK, 'foreL', rot=F.R, fuse=g, mat=M_)
    for x in (-0.056, -0.018, 0.022, 0.066):
        a_, b2 = F.p(x * 0.8, 0, 0.03), F.p(x * 1.45, 0.03, 0.105); m.tube([a_, a_.lerp(b2, 0.6), b2 + F.d(0, 0.03, 0.02)], [0.025, 0.022, 0.016], SK, 'foreL', fuse=g, mat=M_, n=6, sub=1); m.cone(b2 + F.d(0, 0.025, 0.015), b2 + F.d(0, 0.06, 0.065), 0.014, 0.002, HORN, 'foreL', n=4, mat='srfw_bone')
    m.sculpt(g, s_wrinkle(Hc + V((0, -0.17, 0.1)), (0, 0.3, 1), 0.035, 0.007, 0.1)); m.sculpt(g, s_ridge(8, 0.006, seed=6))
    for sx in (1, -1): m.sculpt(g, s_bulge(Hc + V((sx * 0.097, -0.17, 0.052)), 0.07, -0.022)); m.paint(Hc + V((sx * 0.097, -0.17, 0.052)), (0.085, 0.09, 0.08), C('#5a1c22'), 0.6, group=g)
    m.paint(Bc + V((0, -0.17, 0)), (0.17, 0.12, 0.17), BEL, 0.85, group=g); m.paint(V((0, -0.05, 0.02)), (0.5, 0.45, 0.2), SOOT, 0.85, group=g); m.paint(Hc + V((0, -0.32, 0)), 0.095, C('#f0602e'), 0.9, group=g)
    # hot at the furnace, cold away from it: orange round the door, maroon down the back, under the jaw and out to the ears
    MAR = C('#5a1c2e'); m.paint(Bc + V((0, -0.17, -0.02)), (0.32, 0.23, 0.3), C('#ff8a30'), 0.95, group=g); m.paint(Bc + V((0, 0.26, 0.08)), (0.34, 0.24, 0.4), MAR, 0.8, group=g); m.paint(Hc + V((0, 0.2, 0.0)), (0.26, 0.17, 0.26), MAR, 0.75, group=g); m.paint(Hc + V((0, -0.08, -0.23)), (0.19, 0.17, 0.07), MAR, 0.8, group=g)
    for a, L_ in ((62, 0.1), (90, 0.13), (118, 0.09), (150, 0.07), (30, 0.07)):                                   # soot licked up out of the door
        q0 = Bc + V((0.15 * math.cos(rad(a)), -0.2, 0.15 * math.sin(rad(a)))); m.paint(q0 + V((0.02 * math.cos(rad(a)), 0.02, L_ * 0.5)), (0.022, 0.09, L_), SOOT, 0.85, group=g)
    for sx in (1, -1):
        m.paint(Hc + V((sx * 0.33, 0.05, 0.02)), (0.15, 0.12, 0.13), MAR, 0.7, group=g)
        m.paint(r.hc[sx], 0.2, SOOT, 0.85, group=g); m.paint(Hc + V((sx * 0.55, 0.07, 0.115)), 0.12, SOOT, 0.8, group=g); m.paint(Hc + V((sx * 0.15, -0.16, -0.06)), (0.09, 0.09, 0.06), C('#c0503a'), 0.6, group=g)
    # ---- the stove: a cast ring, fire behind the bars, the door hanging open
    dn = V((0, -1, 0.16)).normalized(); Dc = Bc + dn * 0.205; FD = frame_zy(dn, (0, 0, 1))
    dq = lambda x, y, z=0.0: Dc + FD @ V((x, y, z))
    sgx = 1 if (FD @ V((1, 0, 0))).x > 0 else -1
    hot(m.lathe([(0.0, 0.004), (0.07, 0.004), (0.118, 0.004)], HOT, 'body', base=Dc, axis=dn, n=12, mat='fire'), lambda v: heat(1.0 - 0.62 * ((v - Dc).length / 0.118) ** 1.5))
    for i, (x, h) in enumerate(((-0.055, 0.075), (0.0, 0.12), (0.052, 0.085))):
        tongue(m, dq(x, -0.1, 0.012), dq(x * 0.8, 0.1, 0.02) - dq(x, -0.1, 0.012), h * 1.75, 0.034, 'body', side=(1 if x < 0 else -1, 0, 0), flat=0.35)
    m.torus(Dc + dn * 0.008, 0.128, 0.026, IRON_, 'body', rot=FD.to_4x4(), mat='srfw_iron', n=16, m=6)
    for x in (-0.062, 0, 0.062):
        h = math.sqrt(0.125 ** 2 - x * x); m.cone(dq(x, -h, 0.026), dq(x, h, 0.026), 0.0115, 0.0115, IRON_, 'body', n=5, mat='srfw_iron')
    for a, L_, wd in ((205, 34, 0.013), (236, 26, 0.011), (322, 36, 0.013), (347, 24, 0.01), (22, 22, 0.01), (158, 24, 0.01)):                 # the belly is cracking round its door
        ca, sa = math.cos(rad(a)), math.sin(rad(a)); el_ = lambda th, o: Bc + V([x_ * r_ for x_, r_ in zip((FD @ V((ca * math.sin(rad(th)) - sa * o * 5, sa * math.sin(rad(th)) + ca * o * 5, math.cos(rad(th))))).normalized(), (0.229, 0.219, 0.209))]); v = [el_(40, wd), el_(40, -wd), el_(40 + L_ * 0.45, wd * 0.2 + 0.014), el_(40 + L_ * 0.45, -wd * 0.9 + 0.014), el_(40 + L_, -0.004)]
        fc = [[0, 1, 3, 2], [2, 3, 4]]; fc = fc if (v[1] - v[0]).cross(v[3] - v[0]).dot(dn) > 0 else [q[::-1] for q in fc]; raw(m, v, fc, [heat(0.95), heat(0.95), heat(0.7), heat(0.7), heat(0.35)], 'body')
    m.bone('door', dq(sgx * 0.145, 0, 0.03), 'body'); DR = FD @ Matrix.Rotation(rad(-sgx * 118), 3, 'Y')
    dd = lambda x, y, z=0.0: dq(sgx * 0.145, 0, 0.03) + DR @ V((x, y, z))
    pc = m.lathe([(0, -0.011), (0.105, -0.011), (0.118, 0), (0.105, 0.013), (0.06, 0.016), (0, 0.02)], IRON_, 'door', base=dd(-sgx * 0.12, 0), axis=DR @ V((0, 0, 1)), n=12, mat='srfw_iron'); m.torus(dd(-sgx * 0.2, 0, 0.02), 0.024, 0.007, ST, 'door', rot=DR.to_4x4(), mat='srfw_iron', n=8, m=4)
    for k in range(6):
        a = math.tau * (k + 0.5) / 6; rivet(m, dq(0.128 * math.cos(a), 0.128 * math.sin(a), 0.03), dn, 0.013, ST, 'body', k=5)
    # ---- hi-vis vest, open where it would have melted
    ragv = [(i * 7919 % 13) / 13 for i in range(27)]
    vest = lambda u, v, o=0.0: Q(1.02 - (0.84 + 0.05 * ragv[int(round(u * 26))] * (v > 0.9)) * v, 0.0) + V(((0.17 + o + 0.09 * v ** 0.7) * math.cos(rad(-42 + 264 * u)), 0.02 - 0.01 * v + (0.13 + o + 0.105 * v ** 0.8) * math.sin(rad(-42 + 264 * u)), -0.018 * math.sin(u * 37) * v)); vw = lambda u, v: {'chest': 1 - min(1, v * 1.4), 'body': min(1, v * 1.4)}
    m.sheet(vest, 26, 5, 0.018, VEST, mat='srfw_cloth', vc=lambda u, v: mix(VEST, C('#1c1712'), 0.9 * max(0, v - 0.76) / 0.24 + 0.16 * max(0, math.sin(u * 40))), flip=True, back=0.45, wfn=vw)
    # the reflective bands are strips of their own: silver with a hard dark border
    for v0, v1, o, col in ((0.41, 0.69, 0.011, C('#26282c')), (0.455, 0.645, 0.019, TAPE)):
        m.sheet(lambda u, v, v0=v0, v1=v1, o=o: vest(0.004 + 0.992 * u, v0 + (v1 - v0) * v, o), 18, 1, 0.012, col, mat='srfw_cloth', flip=True, wfn=lambda u, v, v0=v0, v1=v1: vw(u, v0 + (v1 - v0) * v))
    for sx in (1, -1):
        for u0, u1, o, col in ((0.0, 1.0, 0.0, VEST), (0.2, 0.8, 0.010, C('#26282c')), (0.32, 0.68, 0.017, TAPE)):
            m.sheet(lambda u, v, sx=sx, u0=u0, u1=u1, o=o: Q(1.0, 0) + V((sx * (0.1 + 0.085 * (u0 + (u1 - u0) * u)), 0.13 - 0.29 * v, 0.055 + o + 0.055 * math.sin(math.pi * v) - 0.03 * (u0 + (u1 - u0) * u) - 0.05 * v)), 1, 5, 0.014, col, 'chest', mat='srfw_cloth', back=0.6, flip=sx < 0)
    m.paint(Q(0.3, 0.0), (0.3, 0.3, 0.07), C('#4a1a18'), 0.7, group=g)
    # ---- a real mouth: a pit along the grin with the furnace showing at the back of it, gums inside the lips, teeth rooted in the gums
    mo = lambda u, o=0.0, z=0.0: Hc + V(((0.205 - o * 0.8) * math.sin((u - 0.5) * 2.4), -(0.218 - o) * math.cos((u - 0.5) * 1.9), -0.108 + 0.05 * abs(u - 0.5) ** 1.5 * 4 + z)); arc = lambda o, z, a=0.05, n=9: [mo(a + (1 - 2 * a) * i / (n - 1), o, z) for i in range(n)]
    GUM = C('#6a1a24'); PIT = C('#1c070a')
    m.sculpt(g, s_groove(arc(0.0, -0.03), 0.03, 0.085)); m.sculpt(g, s_groove(arc(0.0, 0.014), 0.016, -0.012)); m.sculpt(g, s_groove(arc(0.0, -0.078), 0.016, -0.012))
    for i in range(13):
        m.paint(mo(0.03 + 0.94 * i / 12, 0.03, -0.03), (0.036, 0.085, 0.042), PIT, 1.0, 0.95, group=g)
    m.tube(arc(0.026, -0.004, 0.06), [0.012] + [0.019] * 7 + [0.012], GUM, 'head', fuse=None, mat=M_, n=6, sub=1); m.tube(arc(0.03, -0.062, 0.08), [0.012] + [0.018] * 7 + [0.012], GUM, 'jaw', fuse=None, mat=M_, n=6, sub=1)
    v = [mo(0.1 + 0.8 * i / 8, 0.058, z) for i in range(9) for z in (0.0, -0.06)]; raw(m, v, [[i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2] for i in range(8)], [heat(0.3 - 0.26 * abs(i - 4) / 4 - 0.1 * z) for i in range(9) for z in (0, 1)], 'head')
    for i, tt in enumerate(((0.034, 0.036, -8), (0.043, 0.05, 5), (0.037, 0.042, -4), (0.047, 0.056, 3), (0.044, 0.05, -5), None, (0.04, 0.046, 9), (0.03, 0.034, -6))):       # one was a warranty claim
        if not tt: continue
        w_, h_, tl_ = tt
        u = 0.11 + 0.78 * i / 7; e = mo(u + 0.01, 0.02) - mo(u - 0.01, 0.02); yaw = math.degrees(math.atan2(e.y, e.x))
        m.bx(mo(u, 0.02, -0.012 - h_ * 0.42), (w_, 0.022, h_ + 0.012), mix(T_W, C('#c99a4e'), 0.1 + 0.25 * (i * 5 % 3) / 2), 'head', rot=(0, tl_, yaw), mat='srfw_bone', bevel=0.007, soft=True)
    for i, (h_, tl_) in enumerate(((0.024, 6), (0.03, -7), (0.022, 4), (0.032, -3), (0.025, 8))):
        u = 0.29 + 0.42 * i / 4; e = mo(u + 0.01, 0.02) - mo(u - 0.01, 0.02); m.bx(mo(u, 0.028, -0.056 + h_ * 0.3), (0.036, 0.02, h_ + 0.012), mix(T_W, C('#c99a4e'), 0.4), 'jaw', rot=(0, tl_, math.degrees(math.atan2(e.y, e.x))), mat='srfw_bone', bevel=0.006, soft=True)
    for sx in (1, -1):
        p0 = mo(0.5 + sx * 0.31, 0.036, -0.072); L_ = 1.0 if sx > 0 else 0.82                                     # tusks grow from inside the lower lip and curl out over the upper one
        m.tube([p0, p0 + V((sx * 0.016, -0.034, 0.03)) , p0 + V((sx * 0.034, -0.044, 0.085 * L_)), p0 + V((sx * 0.03, -0.03, 0.142 * L_))], [0.025, 0.025, 0.018, 0.002], T_W, 'jaw', fuse=None, mat='srfw_bone', n=7, sub=2)
        # eyes: coals behind round lids, one wide open and one that has seen too much
        rr, pu, dr, ang = (0.068, 27, 0.17, 20) if sx > 0 else (0.057, 17, 0.36, -20); c = Hc + V((sx * 0.097, -0.158, 0.052)); d = V((sx * 0.14, -1, 0.2)).normalized(); a_ = d.cross(V((0, 0, 1))).normalized(); b_ = a_.cross(d); v, vc = [c + d * rr], [heat(0.0)]
        rg = ((pu * 0.7, 0.0), (pu, 0.03), (pu + 4, 0.93), (pu + 17, 0.86), (58, 0.7), (76, 0.5), (96, 0.24)); n = 16
        for th, h_ in rg:
            for k in range(n):
                a = math.tau * k / n; q = d * math.cos(rad(th)) + (a_ * math.cos(a) + b_ * math.sin(a)) * math.sin(rad(th)); v.append(c + q * rr); vc.append(heat(h_ - (0.3 * s01(q.dot(b_), 0.25, 0.75) if h_ > 0.1 else 0)))         # darker where the lid shades it
        fc = [[0, 1 + k, 1 + (k + 1) % n] for k in range(n)] + [[1 + j * n + k, 1 + (j + 1) * n + k, 1 + (j + 1) * n + (k + 1) % n, 1 + j * n + (k + 1) % n] for j in range(len(rg) - 1) for k in range(n)]
        if (v[fc[0][1]] - v[0]).cross(v[fc[0][2]] - v[0]).dot(d) < 0: fc = [q[::-1] for q in fc]
        raw(m, v, fc, vc, 'head'); q = (d + b_ * 0.2 - a_ * 0.17).normalized(); hl = [c + q * rr * 1.03 + (a_ * math.cos(k * 1.2566) + b_ * math.sin(k * 1.2566)) * rr * 0.1 for k in range(5)]; raw(m, hl, [[0, 1, 2, 3, 4] if (hl[1] - hl[0]).cross(hl[2] - hl[0]).dot(d) > 0 else [4, 3, 2, 1, 0]], [(1.0, 1.0, 0.95)] * 5, 'head')
        for sgn, dd_, cl in ((1, dr, C('#7c2f2a')), (-1, 0.12, C('#8f3a30'))):                             # lids: skin, thick, cut by a tilted plane
            nn_ = Matrix.Rotation(rad(ang * (1 if sgn > 0 else 0.4)), 3, d) @ (b_ * sgn); ed_ = math.degrees(math.acos(1 - 2 * dd_)); R_ = rr * 1.2
            m.lathe([(rr * 0.97 * math.sin(rad(ed_)), R_ * math.cos(rad(ed_)) + rr * 0.05)] + [(R_ * math.sin(rad(ed_ * (1 - i / 4))), R_ * math.cos(rad(ed_ * (1 - i / 4)))) for i in range(5)], cl, 'head', base=c, axis=nn_, n=14, mat=M_, thr=60)
    # ---- hard hat: shell, ribs, peak, lamp; the horns came through it
    HS = 0.81; H0 = Hc + V((0, 0.045, 0.098)); ax = V((0.1, 0.42, 1)).normalized(); HF = frame_zy(ax, (0, -1, 0)); hq = lambda x, y, z: H0 + HF @ V((x, y, z)) * HS; fy = 1 if (HF @ V((0, 1, 0))).y < 0 else -1
    dome = [(0.238, 0.0), (0.243, 0.05), (0.222, 0.115), (0.17, 0.17), (0.09, 0.2), (0, 0.208)]
    scuff = lambda v, c=HAT: mix(c, C('#6a4210'), 0.6 * s01(0.03 - (V(v) - H0).dot(ax), 0.0, 0.03) * (0.6 + 0.4 * noise.noise(V(v) * 19.0)))          # clean on the crown, rubbed at the brim
    dm = [(0.238, 0.0), (0.243, 0.05), (0.234, 0.085), (0.222, 0.115), (0.198, 0.145), (0.17, 0.17), (0.09, 0.2), (0, 0.208)]
    hot(m.lathe([(a * HS, c * HS) for a, c in dm], HAT, 'hat', base=H0, axis=ax, n=22, mat=PW, thr=180, scale=(1, 1.06, 1)), scuff)
    m.lathe([(0.236 * HS, 0.004), (0.2 * HS, 0.05), (0, 0.075)][::-1], C('#120d0e'), 'hat', base=H0, axis=ax, n=14, mat='srfw_cloth', thr=180, scale=(1, 1.06, 1))        # you never see up inside it
    m.sheet(lambda u, v: hq(math.cos(math.tau * u) * (0.225 + 0.055 * v), math.sin(math.tau * u) * (0.24 + (0.05 + 0.1 * max(0, fy * math.sin(math.tau * u)) ** 2) * v), 0.012 - 0.024 * v), 22, 1, 0.018, HAT, 'hat', mat=PW, closed=True, vc=lambda u, v: C('#3c2812') if v else mix(HAT, C('#3c2812'), 0.06 + 0.3 * max(0, math.sin(u * 31)) ** 3))
    for x, w in ((0, 0.062),):
        half = [(1.06 * math.sqrt(max(0, (a + 0.008) ** 2 - x * x)), c + 0.006) for a, c in dome if a > x + 0.02] + [(0, 0.216 - 0.9 * x * x)]; pts = [(fy * a, c) for a, c in half] + [(-fy * a, c) for a, c in half[-2::-1]]; k = len(pts) - 1
        m.sheet(lambda u, v, pts=pts, w=w, x=x, k=k: hq(x + (u - 0.5) * w, *pts[int(round(v * k))]), 1, k, 0.026, light(HAT, 0.22), 'hat', mat=PW, vc=lambda u, v, k=k: mix(light(HAT, 0.22), C('#7a4c12'), 0.7 * (1 - s01(min(v, 1 - v), 0.0, 0.12))))
    m.bx(hq(0, fy * 0.247, 0.085), (0.13, 0.05, 0.1), IRON_, 'hat', rot=HF.to_4x4(), mat='srfw_iron', bevel=0.012); m.lathe([(0.056, 0), (0.062, 0.03), (0.05, 0.034)], ST, 'hat', base=hq(0, fy * 0.268, 0.085), axis=HF @ V((0, fy, 0.1)), n=12, mat='srfw_iron'); m.lathe([(0.05, 0), (0.035, 0.016), (0, 0.022)], HOTTER, 'hat', base=hq(0, fy * 0.29, 0.087), axis=HF @ V((0, fy, 0.1)), n=10, mat='fire', thr=180)
    for sx in (1, -1):
        p0 = Hc + V((sx * 0.122, 0.085, 0.19)); m.tube([p0, p0 + V((sx * 0.085, 0.0, 0.05)), p0 + V((sx * 0.12, -0.03, 0.15)), p0 + V((sx * 0.08, -0.06, 0.23))], [0.046, 0.042, 0.028, 0.004], HORN, 'hat', fuse=None, mat='srfw_bone', n=8, sub=2)
        for k in range(6):                                           # the hole it made
            a = math.tau * k / 6; e = frame_zy((sx * 0.85, 0, 0.5), (0, 1, 0)) @ V((math.cos(a), math.sin(a), 0)); m.cone(p0 + e * 0.045 + V((sx * 0.01, 0, 0.005)), p0 + e * 0.075 + V((sx * 0.045, 0, 0.03)), 0.022, 0.0, dark(HAT, 0.75), 'hat', n=3, mat=PW)
        m.tube([hq(sx * 0.225, 0.0, 0.0), Hc + V((sx * 0.245, -0.03, 0.0)), Hc + V((sx * 0.232, -0.06, -0.09)), Hc + V((sx * 0.13, -0.12, -0.215)), Hc + V((0, -0.14, -0.235))], 0.011, C('#3a2a26'), 'head', fuse=None, mat='srfw_cloth', n=4, sub=2)
    # ---- the box cutter: snap-off blade, still hot
    CB = f.R.to_4x4(); m.bx(f.p(0, 0, 0.02), (0.056, 0.105, 0.38), TEAL, 'foreR', rot=CB, mat=PW, bevel=0.014); m.bx(f.p(0, -0.054, 0.06), (0.036, 0.02, 0.24), IRON_, 'foreR', rot=CB, mat='srfw_iron', bevel=0.004); m.bx(f.p(0, -0.078, 0.13), (0.066, 0.045, 0.086), HAT, 'foreR', rot=CB, mat='srfw_cloth', bevel=0.01)
    for k in (-1, 0, 1): m.bx(f.p(0, -0.103, 0.13 + 0.024 * k), (0.066, 0.014, 0.011), C('#5a3a10'), 'foreR', rot=CB, mat='srfw_cloth', bevel=0.0)
    m.bx(f.p(0, 0, 0.198), (0.064, 0.118, 0.03), IRON_, 'foreR', rot=CB, mat='srfw_iron', bevel=0.006)
    m.bx(f.p(0, 0, -0.17), (0.064, 0.115, 0.05), IRON_, 'foreR', rot=CB, mat='srfw_iron', bevel=0.01)
    y0, y1, sl = 0.07, -0.07, 0.062; BD = 0.104
    m.fin([f.p(0, y0 - 0.008, 0.19), f.p(0, y1 + 0.008, 0.21), f.p(0, y1 + 0.008, 0.215 + 3 * BD), f.p(0, y0 - 0.008, 0.215 + 3 * BD - sl)], 0.008, C('#3a2c30'), 'foreR', mat='srfw_iron')      # what shows in the scores between the segments
    for i in range(3):
        z = 0.215 + BD * i; col = mix(light(ST, 0.15), C('#d07a50'), (i / 3) ** 1.5)
        m.fin([f.p(0, y0, z - sl + 0.007), f.p(0, y1, z + 0.007), f.p(0, y1, z + BD - 0.007), f.p(0, y0, z - sl + BD - 0.007)], 0.018, col, 'foreR', mat='srfw_iron')
    hot(m.fin([f.p(0, y1 + 0.016, 0.222), f.p(0, y1 - 0.004, 0.222), f.p(0, y1 - 0.004, 0.215 + 3 * BD), f.p(0, y1 + 0.016, 0.215 + 3 * BD)], 0.021, HOT, 'foreR', mat='fire'), lambda v: heat(0.16 + 0.5 * s01((v - f.p(0, 0, 0.215)).length, 0.04, 0.3)))          # the cutting edge glows, brighter toward the point
    z = 0.215 + 3 * BD; hot(m.fin([f.p(0, y0, z - sl + 0.007), f.p(0, y1, z + 0.007), f.p(0, y1, z + 0.125)], 0.02, HOT, 'foreR', mat='fire'), lambda v: heat(0.45 + 0.55 * s01((v - f.p(0, 0, z)).length, 0.0, 0.12)))
    # ---- the fuse
    tb = ['tail1', 'tail1', 'tail2', 'tail2', 'tail3', 'tail3', 'tail3']
    v, vc, w, fc = [], [], [], []; NR, TW = 44, 4.6; CORD2 = C('#b98d5a')          # three strands laid round each other: every strand is a rounded ridge, light on top and a shade darker where it dives under the next
    for i in range(NR + 1):
        x = 5.999 * i / NR; k = int(x); t_ = x - k; P_ = [TL[max(0, min(6, k + q))] for q in (-1, 0, 1, 2)]; at_ = lambda t: 0.5 * (2 * P_[1] + (P_[2] - P_[0]) * t + (2 * P_[0] - 5 * P_[1] + 4 * P_[2] - P_[3]) * t * t + (3 * P_[1] - P_[0] - 3 * P_[2] + P_[3]) * t ** 3)
        c_ = at_(t_); d_ = (at_(min(1, t_ + 0.02)) - at_(max(0, t_ - 0.02))).normalized(); a_ = (V((1, 0, 0)) - d_ * d_.x).normalized(); b2 = d_.cross(a_); burn_ = s01(x, 3.75, 4.35); R_ = 0.037 - 0.0022 * x - 0.004 * s01(x, 5.2, 6.0)
        for j in range(6):
            an = math.tau * (j / 6 + TW * i / NR); up__ = j % 2 == 0; v.append(c_ + (a_ * math.cos(an) + b2 * math.sin(an)) * R_ * (1.0 if up__ else 0.8)); vc.append(mix(CORD if up__ else CORD2, mix(C('#2c1a14'), C('#120c0d'), s01(x, 4.2, 5.2)) if up__ else C('#0e0a0b'), burn_)); w.append({tb[k]: 1 - t_, tb[k + 1]: t_} if tb[k] != tb[k + 1] else {tb[k]: 1.0})
    for i in range(NR): fc += [[i * 6 + j, i * 6 + (j + 1) % 6, i * 6 + 6 + (j + 1) % 6, i * 6 + 6 + j] for j in range(6)]
    raw(m, v, fc if (v[1] - v[0]).cross(v[7] - v[1]).dot(v[0] - TL[0]) > 0 else [q[::-1] for q in fc], vc, 'tail1', 'srfw_skin', w=w)
    ed_ = (TL[6] - TL[5]).normalized(); hot(m.lathe([(0.018, -0.007), (0.026, 0.0), (0.018, 0.007)], HOT, 'spark', base=TL[6] - ed_ * 0.055, axis=ed_, n=8, mat='fire'), lambda v: heat(0.52))          # where it has burnt down to
    m.lathe([(0.05, -0.02), (0.056, 0.0), (0.05, 0.05), (0.036, 0.055)], IRON_, 'body', base=TL[0] - V((0, 0.03, 0)), axis=(0, 1, -0.2), n=10, mat='srfw_iron')
    hot(m.ball(TL[6], 0.034, HOTTER, 'spark', mat='fire', sub=1), lambda v: WHITEHOT); puff(m, TL[6], (0, 0, 1), 0.27, 'spark', 0.9, 1.0)          # js/ember-mat.js draws the streaks, new ones every frame
    sp = TL[6]; wisp(m, [sp, sp + V((0.03, 0.03, 0.15)), sp + V((-0.02, 0.09, 0.3)), sp + V((0.05, 0.18, 0.46))], 0.1, ['fume'] * 4, n=8)
    # ---- a ball of fire for the free hand: nothing at rest, there when it casts and throws
    m.bone('mflame', F.p(0, 0.05, 0.13), 'foreL'); blaze(m, F.p(0, 0.05, 0.13), V((0.1, -0.9, -0.42)), 'mflame', 1.15)

    no = 0.02
    fuse_ = lambda t, k=1.0: {'spark': T(0, 0, 0, 0, 0, 0, 1 + 0.16 * sn(t * 7) * k), 'door': R(0, 0, 7 * sn(t * 2, 0.2) * k)}
    tl = lambda t, k=1.0: {'earL': R(0, 9 * sn(t * 2, 0.1) * k, 8 * sn(t) * k), 'earR': R(0, -9 * sn(t * 2, 0.2) * k, -8 * sn(t) * k), 'tail1': R(0, 0, 13 * sn(t) * k), 'tail2': R(7 * sn(t * 2, 0.1) * k, 0, 13 * sn(t, 0.15) * k), 'tail3': R(9 * sn(t * 2, 0.25) * k, 8 * sn(t, 0.3) * k, 0)}
    out = {'mflame': T(s=no), 'trail': T(s=no), 'cutsp': T(s=no)}; rdy = {**out, 'armR': R(-14, 40, 0), 'foreR': R(12, -74, 0)}          # how it carries the cutter: out to the side, blade up
    m.clip('idle', 2.2, lambda t: legs(m, merge({'body': T(0.012 * sn(t), 0, -0.012 + 0.012 * sn(t * 2), 0, 3 * sn(t), 0, (1 + 0.025 * sn(t * 2), 1 + 0.035 * sn(t * 2), 1)), 'chest': R(3 * sn(t * 2), 0, 6 * sn(t, 0.1)), 'head': R(-3 * sn(t * 2, 0.1), 9 * sn(t, 0.1), 12 * (seg(t, 0.1, 0.18) - seg(t, 0.4, 0.48))),
        'hat': R(-9 * bump(t, 0.6, 0.66, 0.74), 0, 0), 'jaw': R(5 + 9 * max(0, sn(t * 7)) * bump(t, 0.5, 0.62, 0.78), 0, 0), 'armR': R(-14 + 5 * sn(t * 2, 0.2), 40 + 3 * sn(t), 0), 'foreR': R(12 - 14 * bump(t, 0.2, 0.3, 0.42), -74 + 6 * sn(t * 2), 0), 'foreL': R(0, 12 * sn(t * 2), 0)}, fuse_(t), tl(t), out)), True)
    gait(m, dur=0.36, step=0.44, lift=0.15, stance=0.3, bob=0.06, crouch=0.035, sway=0.03, lean=22, roll=8, yaw=20, arm=38, fore=20, bend=6, armk=(1.2, 0.5), head=0.9, extra=lambda t: merge({'door': R(0, 0, 22 * sn(t * 2)), 'hat': R(-6 + 6 * sn(t * 2, 0.2), 0, 0), 'jaw': R(5 * sn(t * 2, 0.3) + 5, 0, 0), 'armR': R(-30, 40, 0), 'foreR': R(26, -76, 0)}, {k_: v_ for k_, v_ in fuse_(t).items() if k_ != 'door'}, tl(t, 0.8), out))
    # the cut: the blade goes up behind the head, the whole imp turns with it, and the hot edge comes down across its body and ends low on the other side
    REST = (r.el[-1] - r.sh[-1], r.hc[-1] - r.el[-1], f.d(0, 0, 1)); u0_, f0_, b0_ = REST
    W_ = _wm(m, rdy, 'armR').to_3x3().normalized(); Wf = _wm(m, rdy, 'foreR').to_3x3().normalized(); D0 = (W_ @ u0_, Wf @ f0_, Wf @ b0_)
    CUT = [(0, *D0, 'l'), (0.3, (-0.8, 0.15, 0.55), (-0.1, 0.3, 0.95), (-0.12, 0.5, 0.86), 'o'), (0.4, (-0.62, -0.7, 0.3), (0.0, -0.85, 0.5), (-0.5, -0.3, 0.8), 'i'), (0.47, (-0.1, -0.85, -0.5), (0.5, -0.8, -0.35), (0.1, -0.9, 0.2), 'l'), (0.55, (0.3, -0.55, -0.75), (0.8, -0.3, -0.5), (0.65, -0.55, -0.5), 'o'), (0.68, (0.34, -0.5, -0.78), (0.86, -0.18, -0.5), (0.7, -0.4, -0.6), 's'), (0.86, (-0.55, -0.45, -0.7), (-0.25, -0.9, -0.15), (-0.62, -0.55, 0.5), 's'), (1, *D0, 's')]
    WIND = {'body': T(0, 0.07, -0.03, -12, 0, -26), 'chest': R(-10, 0, -26), 'head': R(6, 0, 40), 'jaw': R(24, 0, 0), 'armL': R(-52, -30, 0), 'foreL': R(-10, 0, 0), 'door': R(0, 0, -20), 'earL': R(0, -20, 14), 'earR': R(0, 20, -14)}
    HIT = {'body': T(0, -0.15, -0.06, 20, 0, 24), 'chest': R(14, 0, 30), 'head': R(-24, 0, -42), 'jaw': R(4, 0, 0), 'armL': R(34, -34, 0), 'foreL': R(20, 0, 0), '@R': T(0, -0.17, 0), '@L': T(0, 0.02, 0, 26), 'door': R(0, 0, 34), 'hat': T(0, -0.01, 0.01, 16, 0, 0), 'earL': R(0, 26, -20), 'earR': R(0, -26, 20)}

    def attack(t):
        p = merge(seq(t, [(0, {}), (0.3, WIND, 'o'), (0.47, HIT, 'I'), (0.56, {**HIT, 'hat': R(-12, 0, 0), 'earL': R(0, -14, 12), 'earR': R(0, 14, -12)}, 'o'), (0.7, {**HIT, 'hat': R(4, 0, 0)}, 's'), (1, {})]), tl(t, 1.2), fuse_(t))
        p['mflame'] = T(s=no); p['trail'] = T(s=1.0 if 0.4 <= t <= 0.525 else no); p['cutsp'] = T(0, 0, -0.1 * seg(t, 0.5, 0.72), 0, 0, 0, max(no, 1.7 * seg(t, 0.47, 0.6) * (1 - seg(t, 0.6, 0.74))))
        return legs(m, aim(m, p, *aims(m, t, CUT), REST))
    m.clip('attack', 0.55, attack, False)
    # what the point leaves in the air: a thin crescent along the way it really came, white where it cuts, orange behind that, nothing at the tail
    t0_, hd_ = 0.47, V(m.bones['foreR'][0]); tp = f.p(0, y1, 0.215 + 3 * BD + 0.118); back_ = _wm(m, attack(t0_), 'foreR').inverted(); v, vc, va, fc = [], [], [], []; NS = 12
    way = [(lambda A: (A @ (tp - hd_), A @ (r.el[-1] - hd_)))(_wm(m, attack(t0_ + 0.012 - 0.115 * i / NS), 'foreR')) for i in range(NS + 1)]
    for i, (a_, e_) in enumerate(way):
        u = i / NS; wd = 0.135 * (0.4 + 0.6 * s01(u, 0.0, 0.32)) * (1 - u) ** 0.6 + 0.002; q = (e_ - a_).normalized(); tg = (way[min(i + 1, NS)][0] - way[max(i - 1, 0)][0]).normalized(); fl_ = tg.cross(V((0, -0.35, 0.94))).normalized(); fl_ = fl_ if fl_.dot(q) > 0 else -fl_; q = q + fl_ * 1.3; q = (q - tg * q.dot(tg)).normalized()          # turned half toward a camera above
        for k, (h_, al) in enumerate(((1.0, 0.0), (0.96, 0.0), (0.52, 0.1), (0.24, 0.6))): v.append((back_ @ (a_ + q * wd * (0.0, 0.26, 0.56, 1.0)[k])) + hd_); vc.append(heat(h_ * (1 - 0.35 * u))); va.append(max(0.02, 1 - max(al, u ** 1.7)))
    for i in range(NS): fc += [[i * 4 + k, i * 4 + k + 1, i * 4 + k + 5, i * 4 + k + 4] for k in range(3)]
    raw(m, v, fc, vc, 'trail', 'jet', va=va); raw(m, v, [q[::-1] for q in fc], vc, 'trail', 'jet', va=va)
    for k, (x, y, z_, r_) in enumerate(((0.03, 0.05, 0.02, 0.07), (-0.07, 0.02, 0.07, 0.05), (0.09, -0.05, 0.06, 0.045), (0.0, -0.1, 0.1, 0.06), (0.06, 0.09, 0.11, 0.04))): puff(m, tp + V((x, y, z_)), (0, 0, 1), r_, 'cutsp', 0.9, 1.0)
    # cast: both feet drumming, the flame held up and fed from the stove
    def cast(t):
        d = sn(t * 2); up = 0.5 + 0.5 * sn(t * 2, 0.1)
        return legs(m, merge({'body': T(0, 0.02, -0.02 + 0.02 * abs(d), -6, 5 * sn(t), 0, (1.05 + 0.05 * d, 1.06 + 0.06 * d, 1)), 'chest': R(-8, 0, 10 * sn(t)), 'head': R(-8, 8 * sn(t), 0), 'jaw': R(16 + 8 * sn(t * 4), 0, 0), 'armL': R(-104 - 6 * d, -22, 0), 'foreL': R(-12, 0, 0), 'armR': R(-20, 44, 0), 'foreR': R(6 + 10 * d, -80, 0),
                              'mflame': T(0, 0, 0, 6 * sn(t * 3), 9 * sn(t * 2), 0, 1.25 + 0.3 * up), 'mflame2': R(12 * sn(t * 5), 14 * sn(t * 4), 0), '@L': T(0, 0, 0.05 * max(0, d)), '@R': T(0, 0, 0.05 * max(0, -d))}, fuse_(t, 1.6), tl(t, 1.2)))
    m.clip('cast', 0.9, cast, True)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, rdy), (0.25, {'spark': T(s=1.4), 'body': T(0, 0.09, 0.0, -18, 0, -14, (1.08, 0.95, 0.95)), 'chest': R(-12, 0, -12), 'head': R(-20, 14, 0), 'hat': T(0, 0.01, 0.045, -9, 6, 0), 'jaw': R(26, 0, 0), 'armR': R(-20, 46, 0), 'foreR': R(20, -96, 0), 'armL': R(-60, -56, 0), 'foreL': R(30, 30, 0), 'door': R(0, 0, 70), 'tail1': R(-24, 0, 0), '@L': T(0, 0.08, 0.04, 20), **out}, 'o'), (1, rdy)])), False)
    # death: hears the fuse. Looks round at it, swells up like a kettle, and is let down on its back with the hat rolling off
    z = Pc.z
    LOOK = {'body': T(0, 0, 0.0, 0, 0, 24), 'chest': R(0, 0, 40), 'head': R(-10, 0, 62), 'jaw': R(20, 0, 0), 'armL': R(-60, -40, 0), 'armR': R(-30, 50, 0), 'foreR': R(24, -96, 0), 'tail1': R(-14, 0, 16), 'tail3': R(-14, 0, 0), 'spark': T(s=1.15), **out}
    SWELL = {'body': T(0, 0, 0.05, -10, 0, 0, (1.42, 1.42, 1.2)), 'chest': R(-10, 0, 0), 'head': T(0, 0, 0.05, -26, 0, 0, 0.86), 'jaw': R(34, 0, 0), 'armL': R(-70, -70, 0), 'armR': R(-40, 66, 0), 'foreR': R(46, -120, 0), 'tail1': R(-22, 0, 0), 'tail3': R(-16, 0, 0), 'spark': T(s=1.35), 'door': R(0, 0, 60), 'hat': T(0, 0, 0.08, -4, 0, 0), **out}
    END = {'body': T(0, 0.1, -(z - 0.2), -84, 0, 10, (1.0, 1.0, 0.9)), 'chest': R(-4, 0, 0), 'head': R(-14, 0, 18), 'jaw': R(24, 0, 0), 'armL': R(-30, -66, 0), 'foreL': R(20, 0, 0), 'armR': R(-10, 70, 0), 'foreR': R(66, -110, 0), 'legL': R(-26, -14, 0), 'legR': R(-14, 16, 0), 'shinL': R(34, 0, 0), 'shinR': R(18, 0, 0), 'tail1': R(48, 0, 30), 'tail2': R(-10, 0, 20), 'tail3': R(-46, 0, 10), 'spark': T(s=0.05), 'fume': T(s=0.02), 'hat': T(0.03, 0.02, 0.07, 12, 10, 16), 'door': R(0, 0, 50), **out}
    RL = (r.el[1] - r.sh[1], r.hc[1] - r.el[1], F.d(0, 0, 1))
    def dirs(p, q, up, lo): A = _wm(m, p, up).to_3x3().normalized(); B_ = _wm(m, p, lo).to_3x3().normalized(); return (A @ q[0], B_ @ q[1], B_ @ q[2])
    # its arms let go last: the cutter tips over, slaps the floor beside it and jumps once
    def low(up, q, x, y, zz): h_ = _wm(m, END, up).translation.z - zz; L_ = q[0].length; dz = -min(0.95, h_ / L_); s_ = math.sqrt(1 - dz * dz) / math.hypot(x, y); return (x * s_, y * s_, dz)
    UR, UL = low('armR', REST, -0.8, -0.35, 0.075), low('armL', RL, 0.8, 0.15, 0.06)
    AR = [(0.36, *dirs(SWELL, REST, 'armR', 'foreR'), 'l'), (0.5, (-0.8, -0.3, 0.3), (-0.5, -0.4, 0.75), (-0.35, -0.3, 0.9), 's'), (0.64, UR, (-0.5, -0.86, -0.04), (-0.86, 0.5, 0.0), 'i'), (0.7, UR, (-0.5, -0.86, 0.05), (-0.82, 0.48, 0.24), 'o'), (0.76, UR, (-0.5, -0.86, -0.04), (-0.86, 0.5, 0.0), 'i')]
    AL = [(0.36, *dirs(SWELL, RL, 'armL', 'foreL'), 'l'), (0.52, (0.8, 0.1, 0.4), (0.6, 0.3, 0.7), (0.5, 0.5, 0.7), 's'), (0.67, UL, (0.8, 0.6, -0.04), (0.8, 0.55, 0.1), 'i'), (0.72, UL, (0.8, 0.6, 0.12), (0.8, 0.5, 0.3), 'o'), (0.78, UL, (0.8, 0.6, -0.04), (0.8, 0.55, 0.1), 'i')]
    def dead(t):
        p = seq(t, [(0, rdy), (0.16, LOOK, 'o'), (0.36, SWELL, 'I'), (0.6, {**END, 'legL': R(-60, -14, 0), 'legR': R(-50, 16, 0)}, 'I'), (0.78, END, 'B'), (1, END)])
        return p if t <= 0.36 else aim(m, aim(m, p, *aims(m, t, AR), REST), *aims(m, t, AL), RL, 'armL', 'foreL')
    m.clip('death', 1.15, dead, False)


# ------------------------------------------------------------------ mon_slag_golem
# What the fire made of the back wall: cinder blocks stacked by nobody, held together by lava that has nearly set. Its
# head is one block and the two holes are its eyes. Somebody has put a traffic cone on it, to be safe.

def shed(pc, d, k=0.95):
    """Leave out the faces that look along any of the directions d: they are walled in and nobody sees them."""
    keep = []
    for i, f in enumerate(pc['f']):
        n = (pc['v'][f[1]] - pc['v'][f[0]]).cross(pc['v'][f[2]] - pc['v'][f[1]]).normalized()
        if all(n.dot(q) < k for q in d): keep.append(i)
    pc['f'] = [pc['f'][i] for i in keep]
    if pc.get('fk'): pc['fk'] = [pc['fk'][i] for i in keep]
    return pc


def cmu(m, c, size, bone, rot=None, col=C('#a8a297'), t=0.055, seed=1, warm=0.26, knock=(), bevel=0.013, core_=0.7, coreh=0.62, ear=0.0, grit=True, worn=True, top=0.08, foot=C('#1f1c22')):
    """A hollow concrete block: two shells, three webs, slag standing in the two cells. Cells run along local z. knock =
    corners struck off, each (sign x, sign y, sign z, how deep in metres); soot runs up from its foot and in from its joints.
    ear = how far the end webs stand back between the shells, as they do on a real one: slag has set in that groove."""
    F = Fr(c, rot if rot is not None else (0, 0, 0)); W, D, H = size; RM = F.R.to_4x4(); rnd = random.Random(seed); zs = [F.p(x * W / 2, y * D / 2, z * H / 2).z for x in (1, -1) for y in (1, -1) for z in (1, -1)]; z0, z1 = min(zs), max(zs)
    planes = []
    for (a, b_, c_, dp) in knock:
        n = V((a * rnd.uniform(0.6, 1), b_ * rnd.uniform(0.5, 0.9), c_ * rnd.uniform(0.6, 1))).normalized(); planes.append((V((a * W / 2, b_ * D / 2, c_ * H / 2)) - n * dp, n))

    def vc(v):
        q = F.R.transposed() @ (v - V(c)); e = max(abs(q.z) / (H * 0.5), 0.9 * abs(q.x) / (W * 0.5)); up = (v.z - z0) / (z1 - z0)
        k = mix(col, C('#1b181d'), (0.4 + warm) * s01(e, 0.55, 1.0)); k = mix(k, foot, 0.62 * (1 - s01(up, 0.0, 0.62)) + 0.18 * max(0, math.sin(v.x * 9 + seed) * math.sin(v.z * 8 + v.y * 6)))
        for p, n in planes:                                         # fresh concrete where it broke
            if (q - p).dot(n) > -0.004: k = mix(k, C('#c4ccd6'), 0.62)
        return k

    def slab(o, s_, bv, cl):
        o = V(o); near = [(p - o, n) for p, n in planes if max((V((x * s_[0] / 2, y * s_[1] / 2, z * s_[2] / 2)) - (p - o)).dot(n) for x in (1, -1) for y in (1, -1) for z in (1, -1)) > 0.004]
        if not near and not (worn and bv):
            return m.bx(F.p(*o), s_, cl, bone, rot=RM, mat='srfw_stone_smooth', bevel=bv, vc=vc, soft=True)
        if not worn: bv = 0.0
        pc = m.chunk(F.p(*o), s_, cl, bone, rot=RM, cuts=near, n=0, seed=seed, bevel=bv, mat='srfw_stone_smooth', edge=2.1); pc['vc'] = [vc(v) for v in pc['v']]          # worn pale along every edge
        return pc
    shells = [slab((0, sy * (D - t) / 2, rnd.uniform(-0.006, 0.006)), (W, t, H), bevel, mix(col, WHITE, rnd.uniform(0, 0.1))) for sy in (1, -1)]
    for x in (-1, 0, 1):
        shed(slab((x * ((W - t) / 2 - ear), 0, -0.008), (t * (1.0 if x else 1.25), D - t * 1.6, H - 0.012), 0.0, dark(col, 0.92)), (F.d(0, 1, 0), F.d(0, -1, 0)))
    if core_:
        hot(shed(m.bx(F.p(0, 0, -0.01), (W - t * 1.6 - 2 * ear, D - t * 1.6, H * coreh), LAVA, bone, rot=RM, mat='lava', bevel=0.0), (F.d(1, 0, 0), F.d(-1, 0, 0), F.d(0, 1, 0), F.d(0, -1, 0))), lambda v: heat(0.2 + core_ * (0.42 - (0.42 - top) * s01((v.z - z0) / (z1 - z0), 0.15, 0.85))))
    if ear:
        for x in (-1, 1):                                            # hottest where it lies deepest, black where it meets the block
            v = [F.p(x * (W / 2 - ear + 0.004 + 0.02 * (abs(i) == 2)), j * (D / 2 - t) * 0.66, i * H * 0.23) for i in range(-2, 3) for j in (-1.6, 0, 1.6)]; f = [[i * 3 + j, i * 3 + j + 1, i * 3 + j + 4, i * 3 + j + 3] for i in range(4) for j in range(2)]
            if (v[1] - v[0]).cross(v[3] - v[0]).dot(F.d(x, 0, 0)) < 0: f = [q[::-1] for q in f]
            raw(m, v, f, [heat((0.12, 0.44, 0.6, 0.44, 0.12)[i] - 0.3 * (j != 1)) for i in range(5) for j in range(3)], bone, 'lava')
    if grit:
        for i, (p, n) in enumerate(planes):                             # the big breaks are rough: gravel stands out of them
            if knock[i][3] < 0.069: continue
            a_ = n.orthogonal().normalized(); b_ = n.cross(a_); R_ = knock[i][3]; put = 0
            for k in range(24):
                q = p + (a_ * rnd.uniform(-1, 1) + b_ * rnd.uniform(-1, 1)) * R_ * 1.5; r_ = rnd.uniform(0.013, 0.024)
                if abs(q.x) > W / 2 - 0.012 or abs(q.z) > H / 2 - 0.012 or not D / 2 - t + 0.008 < abs(q.y) < D / 2 - 0.01: continue
                m.lathe([(r_, 0), (r_ * 0.6, r_ * 0.7), (0, r_ * 0.8)], rnd.choice((C('#6f7784'), C('#d5d9dd'), C('#9a8f86'), C('#4a4f5a'))), bone, base=F.p(*(q - n * 0.004)), axis=F.d(*n), n=4, mat='srfw_stone_smooth', thr=180); put += 1
                if put == 4: break
    return F


def channel(m, pts, ups, w, bone, seed=1, deep=0.03, step=0.07, hi=1.0):
    """An open run of melt that bends round the body (ups = which way it faces at each point): broad enough to read from the ceiling,
    yellow down the middle, a black shore on both sides."""
    rnd = random.Random(seed); pts = [V(p) for p in pts]; ups = [V(q).normalized() for q in ups]; L = [0.0]; v, vc, f = [], [], []
    for a, c in zip(pts, pts[1:]): L.append(L[-1] + (c - a).length)
    n = max(2, round(L[-1] / step)); P_, U_ = [], []
    for i in range(n + 1):
        s_ = L[-1] * i / n; j = max(k for k in range(len(pts) - 1) if L[k] <= s_ + 1e-9); t = (s_ - L[j]) / max(1e-9, L[j + 1] - L[j]); P_.append(pts[j].lerp(pts[j + 1], t)); U_.append(ups[j].lerp(ups[j + 1], t).normalized())
    for i, (p, u) in enumerate(zip(P_, U_)):
        sd = (P_[min(i + 1, n)] - P_[max(i - 1, 0)]).cross(u).normalized(); k = rnd.uniform(0.82, 1.12) * (1 if 0 < i < n else 0.6); j = rnd.uniform(-0.1, 0.1) * w
        for x, z, h in ((-0.5, 0, 0.03), (-0.3, 0.8, 0.5), (0, 1, 0.92), (0.3, 0.8, 0.5), (0.5, 0, 0.03)): v.append(p + sd * (x * w * k + j) - u * (z * deep)); vc.append(heat(h * hi * (1 if 0 < i < n else 0.6)))
    for i in range(n):
        for k in range(4): f.append([i * 5 + k, i * 5 + k + 1, i * 5 + k + 6, i * 5 + k + 5])
    if (v[f[1][1]] - v[f[1][0]]).cross(v[f[1][3]] - v[f[1][0]]).dot(U_[0]) < 0: f = [q[::-1] for q in f]
    return raw(m, v, f, vc, bone, 'lava')


def seam(m, pts, w, up, bone, seed=1, deep=0.05, step=0.06, lip=0.2):
    """A joint you can see into: a trough along pts (at the level of its lips), white-hot along the floor and going out through
    orange to dark red up its walls. Its lips are meant to be buried in the stone on both sides."""
    rnd = random.Random(seed); pts = [V(p) for p in pts]; up = V(up).normalized(); L = [0.0]; v, vc, f = [], [], []
    for a, c in zip(pts, pts[1:]): L.append(L[-1] + (c - a).length)
    n = max(2, round(L[-1] / step)); at = lambda s_: next(pts[j].lerp(pts[j + 1], (s_ - L[j]) / max(1e-9, L[j + 1] - L[j])) for j in range(len(pts) - 1) if s_ <= L[j + 1] + 1e-6)
    P_ = [at(L[-1] * i / n) for i in range(n + 1)]
    for i, p in enumerate(P_):
        sd = (P_[min(i + 1, n)] - P_[max(i - 1, 0)]).cross(up).normalized(); k = 1 if 0 < i < n else 0.7; j = rnd.uniform(-0.12, 0.12) * w
        for x, z, h in ((-0.5, 0, lip * 0.3), (-0.32, 0.8, 0.36), (0, 1, 0.86), (0.32, 0.8, 0.36), (0.5, 0, lip * 0.3)):
            v.append(p + sd * (x * w * k + j) - up * (z * deep * k)); vc.append(heat(h * (1 if k == 1 else 0.7)))
    for i in range(n):
        for k in range(4): f.append([i * 5 + k, i * 5 + k + 1, i * 5 + k + 6, i * 5 + k + 5])
    if (v[f[1][1]] - v[f[1][0]]).cross(v[f[1][3]] - v[f[1][0]]).dot(up) < 0: f = [q[::-1] for q in f]
    return raw(m, v, f, vc, bone, 'lava')


def ring(m, a, c, r, bone, n=8, flat=1.0):
    """The same joint all the way round a limb, from a to c: white in the middle, dark red where it meets the blocks."""
    a, c = V(a), V(c); ax = (c - a).normalized(); x = ax.cross(V((0, 1, 0))).normalized(); y = ax.cross(x); v, vc, f = [], [], []
    for u, k, h in ((0, 1.1, 0.06), (0.28, 0.95, 0.38), (0.5, 0.9, 0.82), (0.72, 0.95, 0.38), (1, 1.1, 0.06)):
        for i in range(n):
            t = math.tau * i / n; v.append(a.lerp(c, u) + (x * math.cos(t) + y * (math.sin(t) * flat)) * (r * k * (1 + 0.05 * math.sin(i * 2.7 + u * 5)))); vc.append(heat(h))
    for j in range(4):
        for i in range(n): f.append([j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i])
    if (v[f[0][1]] - v[f[0][0]]).cross(v[f[0][3]] - v[f[0][0]]).dot(v[0] - a) < 0: f = [q[::-1] for q in f]
    return raw(m, v, f, vc, bone, 'lava')


def slagrun(m, sk, pts, d, w, bone, seed=1, step=0.035):
    """A thick run of slag down the face of a block, seen along d: molten where it leaves its joint, a dark cold bead at the end."""
    rnd = random.Random(seed); d = V(d).normalized(); pts = [V(p) for p in pts]; n = max(4, round((pts[-1] - pts[0]).length / step)); rows = []
    for i in range(n + 1):
        u = i / n; x = u * (len(pts) - 1); j = min(len(pts) - 2, int(x)); h = sk.hit(pts[j].lerp(pts[j + 1], x - j), d)
        if h: rows.append((h[0], u))
    v, vc, f = [], [], []; side = (pts[-1] - pts[0]).normalized().cross(d).normalized()
    for i, (p, u) in enumerate(rows):
        k = (1.05 - 0.5 * s01(u, 0.0, 0.55) + 0.55 * s01(u, 0.62, 0.86)) * rnd.uniform(0.93, 1.07) * (0.35 if i == len(rows) - 1 else 1)
        hh = 0.8 - 0.35 * s01(u, 0.1, 0.65) - 0.3 * s01(u, 0.6, 0.92)
        for x, z in ((-1, -0.25), (-0.62, 0.62), (0, 1), (0.62, 0.62), (1, -0.25)):
            v.append(p + side * (x * w * 0.5 * k) - d * (z * w * 0.42 * k)); vc.append(heat(hh - 0.4 * abs(x)))
    for i in range(len(rows) - 1):
        for k in range(4): f.append([i * 5 + k, i * 5 + k + 1, i * 5 + k + 6, i * 5 + k + 5])
    if (v[f[1][1]] - v[f[1][0]]).cross(v[f[1][3]] - v[f[1][0]]).dot(d) > 0: f = [q[::-1] for q in f]
    return raw(m, v, f, vc, bone, 'lava')


@model('mon_slag_golem', tris=9000, size=2.2)
def mon_slag_golem(m):
    b(m)
    m.slim = True; BLK = C('#8d9aab'); BLK2 = C('#6b7686'); SLAG = C('#5b6472'); SOOT = C('#1a171c'); RUST_ = C('#9a5230'); CONE = C('#ff6a1c'); WHT = C('#f0ece0'); YEL = C('#ffc81e'); PALE = C('#b3bfcd'); DK = C('#4d5562'); DK2 = C('#3a404c')      # soot-black body; pale head, fists and feet
    m.alias = {'srfw_iron': 'srfw_rust', 'srfw_cloth': PW}; SM = 'srfw_stone_smooth'; m.dirt = (C('#24222a'), 0.25, 0.5)
    m.bone('body', (0, 0.02, 0.78)); m.bone('chest', (0, 0.04, 1.0), 'body'); m.bone('core', (0, -0.1, 1.3), 'chest'); HD = V((0, -0.15, 0.03)); HP = V((0, -0.12, 1.72)); TLT = Matrix.Rotation(rad(-17), 3, 'X'); hd = lambda p: HP + HD + TLT @ (V(p) - HP)          # the head leans back on its neck: it looks up at whoever stands above it
    m.bone('head', hd(HP), 'chest'); m.bone('jaw', hd((0, -0.1, 1.76)), 'head'); m.bone('cone', hd((0.17, 0.0, 2.15)), 'head'); m.bone('tape', (0.3, -0.2, 1.02), 'chest'); m.bone('flare', (0, 0.1, 1.45), 'chest')
    stumps(m, (0.26, 0.03, 0.74), (0.31, -0.06, 0.5), (0.33, 0.03, 0.28), 0.22, 0.22)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, (sx * 0.66, 0.02, 1.56), 'chest'); m.bone('fist' + nm, (sx * 0.88, -0.04, 1.16), 'arm' + nm)
    ch = lambda c, s, bone, seed, col=SLAG, n=4, rot=None, bevel=None: m.chunk(c, s, col, bone, rot=rot, n=n, seed=seed, bevel=(0.016 if max(s) > 0.5 else 0.0) if bevel is None else bevel, mat=SM, low=mix(dark(col, 0.6), SOOT, 0.6), edge=1.6)
    # ---- the fire inside, seen through every joint
    molten(m.ell((0, 0.03, 0.9), (0.27, 0.2, 0.16), LAVA, 'body', fuse=None, mat='lava', sub=2), 0.75, 0.45); molten(m.bx((0, 0.09, 1.22), (0.58, 0.42, 0.5), LAVA, 'chest', mat='lava', bevel=0.05), 0.72, 0.5); hot(m.bx((0, 0.08, 1.56), (0.94, 0.5, 0.3), LAVA, 'chest', mat='lava', bevel=0.05), lambda v: heat(0.34 + 0.22 * s01(v.z, 1.5, 1.7)))
    # ---- hips and legs: set slag
    ch((0, 0.03, 0.805), (0.66, 0.46, 0.19), 'body', 3, col=DK)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        molten(m.cone((sx * 0.26, 0.03, 0.76), (sx * 0.31, -0.04, 0.5), 0.1, 0.09, LAVA, 'leg' + nm, n=8, mat='lava'), 0.75, 0.55); molten(m.cone((sx * 0.31, -0.04, 0.52), (sx * 0.33, 0.02, 0.24), 0.09, 0.11, LAVA, 'shin' + nm, n=8, mat='lava'), 0.75, 0.55)
        ring(m, (sx * 0.31, -0.035, 0.565), (sx * 0.325, -0.03, 0.445), 0.175, 'shin' + nm, flat=1.0); ch((sx * 0.3, -0.02, 0.65), (0.45, 0.44, 0.22), 'leg' + nm, 11 + sx, n=4, col=DK); ch((sx * 0.335, -0.01, 0.37), (0.46, 0.44, 0.2), 'shin' + nm, 15 + sx, n=4, col=DK)
        F = cmu(m, (sx * 0.34, -0.05, 0.145), (0.48 if sx > 0 else 0.52, 0.64, 0.25), 'foot' + nm, rot=(0, 0, sx * 9), col=PALE, top=0.5, worn=False, seed=21 + sx, knock=((sx, -1, 1, 0.075), (-sx, -1, 1, 0.04)) if sx > 0 else ((-1, -1, 1, 0.05), (1, 1, 1, 0.08), (1, -1, -1, 0.05)))
    # ---- the stack: three courses, none of them square to the next, and a hole in the middle one
    m.chunk((0.01, 0.07, 1.0), (0.56, 0.44, 0.17), DK, 'chest', rot=(0, 0, 7), n=4, seed=31, bevel=0.016, mat=SM, low=mix(DK, SOOT, 0.7), depth=(0.05, 0.12))
    for sx in (1, -1): cmu(m, (sx * 0.235 + 0.01, 0.07, 1.245), (0.38, 0.54, 0.24) if sx > 0 else (0.32, 0.5, 0.24), 'chest', rot=(0, sx * 2, sx * -7), col=DK, seed=41 + sx, knock=((-1, -1, 1, 0.06), (1, -1, -1, 0.05)) if sx > 0 else ((1, -1, -1, 0.07),), core_=False)
    cmu(m, (-0.315, 0.06, 1.545), (0.56, 0.6, 0.27), 'chest', rot=(-3, 3, 5), col=mix(DK, BLK2, 0.35), seed=51, top=0.5, knock=((1, -1, -1, 0.08), (-1, -1, 1, 0.06))); cmu(m, (0.325, 0.05, 1.555), (0.6, 0.62, 0.3), 'chest', rot=(-3, -5, -7), col=DK, seed=53, top=0.5, knock=((-1, -1, -1, 0.05), (1, -1, 1, 0.09)))
    # the wound: the middle course has burst. You look past the ends of two blocks at its heart, and right along the joint under them
    hot(m.ell((0.01, -0.12, 1.265), (0.115, 0.07, 0.12), LAVA, 'core', fuse=None, mat='lava', sub=2), lambda v: heat(1.0 - 0.7 * min(1, (v - V((0.01, -0.19, 1.265))).length / 0.12)))
    ch((-0.05, -0.2, 1.17), (0.2, 0.1, 0.085), 'chest', 64, n=4, rot=(-6, 14, 0), col=DK)
    seam(m, [(-0.4, -0.225, 1.398), (-0.2, -0.24, 1.392), (0.0, -0.23, 1.398), (0.22, -0.24, 1.39), (0.42, -0.225, 1.398)], 0.09, (0, -1, 0), 'chest', 5, deep=0.05)
    # ---- back: two blocks laid on their sides, so you look down their cells at the fire, set slag round them, bars of rebar out of it
    hot(m.ell((0, 0.33, 1.42), (0.42, 0.19, 0.36), LAVA, 'chest', fuse=None, mat='lava', sub=2), lambda v: heat(0.34 + 0.16 * s01(v.z, 1.3, 1.7)))
    cmu(m, (-0.315, 0.47, 1.56), (0.42, 0.34, 0.2), 'chest', rot=(80, 7, 0), col=mix(DK, BLK2, 0.35), worn=False, seed=72, t=0.052, knock=((1, 1, -1, 0.07),), core_=0.8, warm=0.45, coreh=0.16); cmu(m, (0.31, 0.49, 1.5), (0.4, 0.32, 0.2), 'chest', rot=(86, -6, 0), col=DK, worn=False, seed=75, t=0.054, knock=((1, -1, -1, 0.08),), core_=0.8, warm=0.45, coreh=0.16)
    ch((0.0, 0.41, 1.165), (0.6, 0.26, 0.24), 'chest', 72, n=5, rot=(0, 5, 0), col=DK, bevel=0.016)
    # one river of melt from the nape over the top of the back and down the spine, a pool in each shoulder: this is what you see from above
    channel(m, [(0.0, 0.0, 1.80), (0.02, 0.2, 1.79), (-0.01, 0.4, 1.745), (0.02, 0.545, 1.64), (-0.01, 0.585, 1.48), (0.03, 0.565, 1.33), (0.0, 0.545, 1.2)], [(0, -0.2, 1), (0, 0, 1), (0, 0.45, 1), (0, 1, 0.6), (0, 1, 0), (0, 1, 0), (0, 1, -0.2)], 0.23, 'chest', 7, deep=0.035)
    for sx in (1, -1):
        hot(m.ell((sx * 0.555, 0.05, 1.685), (0.105, 0.3, 0.095), LAVA, 'chest', fuse=None, mat='lava', sub=2), lambda v, sx=sx: heat(0.95 - 0.75 * s01(abs(v.x - sx * 0.555 + 0.02 * math.sin(v.y * 19)), 0.012, 0.075) - 0.3 * s01(abs(v.y - 0.05), 0.12, 0.28)))
        ch((sx * 0.215, 0.2, 1.755), (0.23, 0.44, 0.12), 'chest', 87 + sx, n=4, rot=(-6, sx * 10, sx * 4), col=DK)
    for (p, e, k) in (((-0.4, 0.4, 1.66), (-0.5, 0.6, 2.1), 0.12), ((0.3, 0.44, 1.66), (0.44, 0.66, 2.2), -0.14)):
        p, e = V(p), V(e); m.tube([p, p.lerp(e, 0.6), e, e + V((k, -0.02, 0.06))], 0.02, RUST_, 'chest', fuse=None, mat='srfw_rust', n=6, sub=2)
        for i in range(2):
            q = p.lerp(e, 0.36 + 0.26 * i); m.lathe([(0.02, -0.008), (0.028, 0), (0.02, 0.008)], light(RUST_, 0.15), 'chest', base=q, axis=e - p, n=6, mat='srfw_rust')
    # ---- the head: one block, two holes, a slab of itself for a jaw
    F = cmu(m, (0, -0.2, 1.97), (0.68, 0.36, 0.42), 'head', rot=(90, 0, 0), col=PALE, foot=C('#4c4a52'), t=0.072, seed=81, warm=0.25, knock=((-1, 1, 1, 0.095), (1, 1, -1, 0.08), (1, -1, 1, 0.045)), core_=0.3, coreh=0.72, ear=0.05)
    for sx in (1, -1):
        # an eye: a pool standing in the cell, white in the middle, set hard round the rim and in the shade of its lid
        ey = V((sx * 0.13, -0.407, 1.965)); rr = 0.09 if sx > 0 else 0.08; v, vc, fc = [ey + V((0, 0.012, 0))], [heat(1.0)], []; n = 14; rg = ((0.4, 0.01, 0.97), (0.62, 0.004, 0.72), (0.84, -0.004, 0.5), (1.0, -0.014, 0.26), (1.22, 0.0, 0.03), (1.5, 0.05, 0.0))
        for q, y_, h_ in rg:
            for k in range(n):
                a = math.tau * k / n; v.append(ey + V((rr * q * math.cos(a) * 1.05, y_, rr * q * math.sin(a)))); vc.append(heat(max(0.0, h_ - (0.2 * s01(math.sin(a), 0.5, 0.95) if h_ > 0.1 else 0))))
        fc = [[0, 1 + k, 1 + (k + 1) % n] for k in range(n)] + [[1 + j * n + k, 1 + (j + 1) * n + k, 1 + (j + 1) * n + (k + 1) % n, 1 + j * n + (k + 1) % n] for j in range(len(rg) - 1) for k in range(n)]
        if (v[fc[0][1]] - v[0]).cross(v[fc[0][2]] - v[0]).y > 0: fc = [q[::-1] for q in fc]
        m.bone('eye' + ('L' if sx > 0 else 'R'), hd(ey), 'head'); raw(m, v, fc, vc, 'eye' + ('L' if sx > 0 else 'R'))
        m.chunk((sx * 0.17, -0.385, 2.095), (0.31, 0.14, 0.1), PALE, 'head', rot=(14, -sx * 15, sx * 4), mat=SM, n=3, seed=83 + sx, bevel=0.016, low=mix(PALE, SOOT, 0.55), edge=1.5, depth=(0.05, 0.12))                 # the brows: short, high and set back, so that the eyes show from above
    molten(m.bx((0, -0.17, 1.755), (0.44, 0.3, 0.09), LAVA, 'head', mat='lava', bevel=0.0), 0.8, 0.6)
    m.chunk((0.015, -0.22, 1.685), (0.58, 0.44, 0.13), mix(PALE, BLK2, 0.35), 'jaw', rot=(4, 0, -3), n=3, seed=85, bevel=0.014, mat=SM, low=mix(BLK2, SOOT, 0.4), depth=(0.05, 0.12))
    BRK = C('#a4543c')                                               # its teeth are broken bricks, and there are not many left
    for i, (x, w_, h_, a_) in enumerate(((-0.19, 0.105, 0.115, 6), (-0.065, 0.09, 0.075, -5), (0.06, 0.11, 0.125, 4), (0.195, 0.095, 0.095, -8))):
        m.chunk((x, -0.375, 1.728 + h_ / 2), (w_, 0.075, h_), mix(BRK, SOOT, 0.12 * (i % 3)), 'jaw', rot=(6, a_, 2 - i * 2), cuts=(((w_ * 0.2 * (-1) ** i, 0, h_ * 0.3), (0.55 * (-1) ** i, 0.1 * (i - 1), 1)),), n=1, seed=201 + i, bevel=0.007, mat=SM, low=dark(BRK, 0.35), edge=1.5, depth=(0.08, 0.16))
    for i, (x, w_, h_, a_) in enumerate(((-0.13, 0.095, 0.07, -5), (0.135, 0.1, 0.085, 6))):
        m.chunk((x, -0.368, 1.795 - h_ / 2 + 0.012), (w_, 0.07, h_), mix(BRK, SOOT, 0.2), 'head', rot=(-4, a_, 0), cuts=(((0, 0, -h_ * 0.28), (0.5 * (-1) ** i, 0, -1)),), n=1, seed=211 + i, bevel=0.007, mat=SM, edge=1.5, depth=(0.08, 0.16))
    # ---- the cone
    cf = Fr((0.165, -0.05, 2.165), (24, 12, 24)); m.bx(cf.p(0, 0, 0.012), (0.37, 0.37, 0.035), dark(CONE, 0.72), 'cone', rot=cf.R.to_4x4(), mat=PW, bevel=0.012)
    pc = m.lathe([(0.145, 0.02), (0.112, 0.14), (0.109, 0.142), (0.082, 0.25), (0.079, 0.252), (0.042, 0.4), (0.03, 0.408), (0, 0.4)], CONE, 'cone', base=cf.p(0, 0, 0.01), axis=cf.d(0, 0, 1), n=14, mat=PW, thr=60)
    m.lathe([(0.116, 0.142), (0.1155, 0.146), (0.088, 0.246), (0.083, 0.25)], WHT, 'cone', base=cf.p(0, 0, 0.01), axis=cf.d(0, 0, 1), n=14, mat=PW); m.paintfn(None)
    for pc in m.pieces:                                              # the whole head is carried forward of the stack, on a hump of slag
        if pc['bone'] in ('head', 'jaw', 'cone', 'eyeL', 'eyeR'): pc['v'] = [hd(v) for v in pc['v']]
    molten(m.cone((0, 0.12, 1.6), (0, -0.2, 1.8), 0.2, 0.17, LAVA, 'chest', n=8, mat='lava'), 0.8, 0.55)      # its neck is melt
    # ---- arms: boulder, neck of fire, two blocks for a fist (you look down into them)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        molten(m.ell((sx * 0.7, 0.02, 1.5), (0.16, 0.17, 0.15), LAVA, 'arm' + nm, fuse=None, mat='lava', sub=1), 0.82, 0.55); big = sx > 0
        # a whole block on each shoulder, laid so that you look down its two cells from the side: the arm is a furnace
        SW, SD, SH = (0.46, 0.62, 0.3) if big else (0.4, 0.54, 0.25); G = Fr((sx * 0.78, 0.03, 1.68 if big else 1.63), (0, sx * (20 if big else 12), 0)); GR = G.R @ Matrix(((0, 0, 1), (1, 0, 0), (0, 1, 0)))
        cmu(m, G.p(0, 0, 0), (SD, SH, SW), 'arm' + nm, rot=GR.to_4x4(), col=mix(DK, BLK2, 0.6), t=0.056, seed=91 + sx, warm=0.3, knock=((-1, 1, sx, 0.1), (1, -1, sx, 0.075)) if big else ((1, 1, sx, 0.085), (-1, -1, sx, 0.05)), core_=0.7, coreh=0.45)
        ring(m, (sx * 0.815, 0.005, 1.355), (sx * 0.84, -0.01, 1.245), 0.15, 'arm' + nm); ring(m, (sx * 0.865, -0.035, 1.16), (sx * 0.885, -0.05, 1.04), 0.15, 'arm' + nm); ch((sx * 0.815, 0.01, 1.44), (0.33, 0.42, 0.2), 'arm' + nm, 95 + sx, rot=(0, sx * 8, 0), col=DK)
        molten(m.cone((sx * 0.8, 0.0, 1.4), (sx * 0.88, -0.05, 1.04), 0.105, 0.12, LAVA, 'arm' + nm, n=8, mat='lava'), 0.75, 0.5); ch((sx * 0.85, -0.03, 1.195), (0.33, 0.33, 0.13), 'arm' + nm, 103 + sx, n=4, rot=(0, -sx * 10, 0), col=DK)
        ff = Fr((sx * 0.9, -0.1, 0.83), (0, -sx * 5, sx * 8)); fw = 0.58 if big else 0.5
        for k in (1, -1):
            cmu(m, ff.p(0, k * 0.145, 0.0 + 0.018 * k), (fw, 0.27, 0.48 if big else 0.43), 'fist' + nm, rot=ff.R.to_4x4(), col=mix(PALE, BLK, 0.3 + 0.3 * k), worn=False, top=0.62, coreh=0.74, seed=111 + sx * 3 + k, knock=((sx, -1, -1, 0.09), (-sx, -1, 1, 0.055)) if k < 0 else ((sx, 1, 1, 0.08), (-sx, 1, -1, 0.05)))
        m.bx(ff.p(0, 0, 0.0), (fw + 0.035, 0.6, 0.05), RUST_, 'fist' + nm, rot=ff.R.to_4x4(), mat='srfw_rust', bevel=0.008); ch(ff.p(0, 0, 0.24), (0.24, 0.26, 0.1), 'fist' + nm, 121 + sx, n=4)
        if big:                                                      # still has its stock label: reduced, and reduced again
            q_ = lambda x, y, z: ff.p(x, -0.286 - z, y); RQ = ff.R.to_4x4(); m.bx(q_(0.1, 0.115, 0.0), (0.21, 0.012, 0.125), C('#ffd21e'), 'fist' + nm, rot=RQ, mat=PW, bevel=0.0); m.bx(q_(0.1, 0.16, 0.004), (0.21, 0.012, 0.035), C('#c8281e'), 'fist' + nm, rot=RQ, mat=PW, bevel=0.0)
            for k, (x, w_) in enumerate(((0.035, 0.02), (0.07, 0.034), (0.115, 0.034), (0.16, 0.034))): m.bx(q_(x, 0.1, 0.005), (w_, 0.012, 0.055), C('#241c1c'), 'fist' + nm, rot=RQ, mat=PW, bevel=0.0)
        else:                                                        # and this one its stencil: LOT 1
            for k, (x, z, w_, h_) in enumerate(((-0.17, 0.12, 0.018, 0.09), (-0.145, 0.083, 0.04, 0.018), (-0.095, 0.12, 0.018, 0.09), (-0.045, 0.12, 0.018, 0.09), (-0.07, 0.157, 0.034, 0.018), (-0.07, 0.083, 0.034, 0.018), (0.01, 0.157, 0.066, 0.018), (0.01, 0.112, 0.018, 0.075), (0.105, 0.12, 0.022, 0.09), (-0.03, 0.045, 0.3, 0.012))):
                m.bx(ff.p(x, -0.283, z), (w_, 0.008, h_), C('#c3ccd8'), 'fist' + nm, rot=ff.R.to_4x4(), mat=PW, bevel=0.0)
    # ---- it is splitting along every line it has, and you can see what is holding it together
    sk = Skinned(m)
    # three thick runs, each out of a joint and down the face of the block under it
    slagrun(m, sk, [(0.3, -0.9, 1.385), (0.29, -0.9, 1.28), (0.3, -0.9, 1.17)], (0, 1, 0), 0.085, 'chest', 41)
    # what comes out of the joints when it hits something: nothing at rest, tall for a moment
    for p, d_, L_, r_ in (((0.02, 0.56, 1.66), (0.1, 0.7, 1), 0.62, 0.12), ((-0.05, 0.56, 1.42), (-0.2, 1, 0.8), 0.52, 0.11), ((0.0, 0.55, 1.2), (0.15, 1, 0.5), 0.42, 0.1), ((0.7, 0.1, 1.76), (0.3, 0.35, 1), 0.58, 0.115), ((-0.7, 0.1, 1.72), (-0.3, 0.35, 1), 0.54, 0.11)): tongue(m, p, d_, L_, r_, 'flare')
    # ---- caution tape: round the waist of the stack, and a loose end
    band_ = lambda u: YEL if int(u * 26) % 2 else C('#1c181a')
    for (a, b2) in (((-0.29, -0.175, 1.06), (0.3, -0.185, 0.985)),):
        a, b2 = V(a), V(b2); m.sheet(lambda u, v: a.lerp(b2, u) + V((0, -0.03 - 0.05 * math.sin(math.pi * u), 0.075 * (v - 0.5) - 0.04 * math.sin(math.pi * u))), 14, 1, 0.01, YEL, 'chest', mat=PW, vc=lambda u, v: band_(u + v * 0.04), flip=True)
    m.sheet(lambda u, v: V((0.3, -0.205, 1.0)) + V((0.05 * math.sin(v * 5) + 0.06 * v + (u - 0.5) * 0.075, -0.05 * v - 0.03 * math.sin(v * 7), -0.42 * v)), 1, 9, 0.01, YEL, 'tape', mat=PW, vc=lambda u, v: band_(v * 0.42 + u * 0.04))

    # how it stands: a gorilla's hunch, knuckles hanging out in front and wide
    BASE = {'chest': R(9, 0, 0), 'head': R(-8, 0, 0), 'armL': R(-27, -8, 0), 'armR': R(-24, 8, 0), 'fistL': R(17, 8, 0), 'fistR': R(14, -8, 0), 'flare': P(s=0.02)}
    beat = lambda t, k=0.12, f=2: {'core': P(s=1 + k * sn(t * f))}
    m.clip('idle', 2.4, lambda t: legs(m, merge({'body': T(0, 0, -0.01 + 0.012 * sn(t * 2)), 'chest': R(1.5 * sn(t * 2, 0.1), 1.2 * sn(t), 3 * sn(t)), 'head': R(0, 5 * sn(t, 0.1), 15 * (seg(t, 0.1, 0.2) - seg(t, 0.45, 0.55)) - 12 * (seg(t, 0.6, 0.7) - seg(t, 0.9, 1.0))), 'jaw': R(4 + 4 * sn(t * 2) + 14 * bump(t, 0.24, 0.3, 0.4), 0, 0), 'cone': R(3 * sn(t * 2, 0.3), 4 * sn(t, 0.2), 0),
        'armL': R(2 * sn(t * 2, 0.2), 0, 0), 'armR': R(2 * sn(t * 2, 0.3), 0, 0), 'fistL': R(3 * sn(t, 0.3), 0, 5 * sn(t)), 'fistR': R(3 * sn(t, 0.1), 0, -5 * sn(t, 0.4)), 'tape': R(6 * sn(t * 2), 8 * sn(t, 0.3), 0)}, BASE, beat(t))), True)
    gait(m, dur=0.68, step=0.86, lift=0.17, stance=0.45, bob=0.075, crouch=0.085, sway=0.07, lean=13, roll=8, yaw=17, arm=34, fore=12, bend=2, foreL='fistL', foreR='fistR', heel=8, toe=13, head=0.9,
         extra=lambda t: merge({'armL': R(-14, -5, 0), 'armR': R(-14, 5, 0)}, {'cone': R(7 * sn(t * 2, 0.2), 8 * sn(t, 0.15), 0), 'jaw': R(6 + 6 * sn(t * 2, 0.2), 0, 0), 'tape': R(16 * sn(t * 2), 14 * sn(t), 0)}, {'flare': P(s=0.02)}, beat(t, 0.16, 2)))
    WIND = {'body': T(0, 0.1, 0.0, -12, 0, 0), 'chest': R(-16, 0, 0), 'head': R(6, 0, 0), 'jaw': R(24, 0, 0), 'cone': R(-14, 0, 0), 'armL': R(-132, -10, 0), 'fistL': R(-30, 0, 0), 'armR': R(-132, 10, 0), 'fistR': R(-30, 0, 0), 'core': P(s=1.4), 'tape': R(-30, 0, 0), 'flare': P(s=0.3)}
    # both fists go into the floor in front of its feet with everything behind them: knees bent, hips down a fifth, chest over
    HIT = {'body': T(0, -0.2, -0.26, 26, 0, 0), 'chest': R(27, 0, 0), 'head': R(-46, 0, 0), 'jaw': R(5, 0, 0), 'cone': R(7, 0, 0), 'armL': R(-69, 4, -4), 'fistL': R(16, 0, 0), 'armR': R(-69, -4, 4), 'fistR': R(16, 0, 0), 'core': P(s=1.45), 'tape': R(34, 0, 0), 'flare': P(s=1.15), '@L': T(0.05, 0.05, 0, 0, 0, 6), '@R': T(-0.05, 0.05, 0, 0, 0, -6)}
    up_ = lambda z, a, k: {**HIT, 'cone': T(0, 0, z, a, a * 0.6, 0), 'flare': P(s=k)}
    m.clip('attack', 0.72, lambda t: legs(m, seq(t, [(0, BASE), (0.3, WIND, 'o'), (0.42, HIT, 'I'), (0.5, up_(0.0, 3, 1.0), 's'), (0.58, up_(0.12, -12, 0.75), 'o'), (0.66, up_(0.0, 6, 0.4), 'i'), (1, BASE, 's')])), False)
    m.clip('cast', 1.2, lambda t: legs(m, merge({'body': T(0, 0, -0.05 + 0.015 * sn(t * 4), 5, 0, 0), 'chest': R(4, 0, 3 * sn(t * 4)), 'head': R(-14, 4 * sn(t * 4), 0), 'jaw': R(24 + 5 * sn(t * 4), 0, 0), 'cone': R(5 * sn(t * 4, 0.2), 5 * sn(t * 4), 0), 'armL': R(-30, 16, -30), 'fistL': R(-20, 0, 0), 'armR': R(-30, -16, 30), 'fistR': R(-20, 0, 0), 'flare': P(s=0.45 + 0.2 * sn(t * 4))}, beat(t, 0.3, 2))), True)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, BASE), (0.22, {'body': T(0, 0.07, -0.03, -8, -3, 9), 'chest': R(-7, 0, 9), 'head': T(0, 0, 0.05, -10, 7, 8), 'jaw': R(26, 0, 0), 'cone': T(0, 0, 0.1, -16, 14, 0), 'core': P(s=1.35), 'armL': R(-12, -8, 0), 'armR': R(-18, 10, 0), 'fistL': R(-14, 0, 0), 'tape': R(-40, 0, 0), 'flare': P(s=0.4)}, 'o'), (0.6, {**BASE, 'cone': R(6, -6, 0)}), (1, BASE)])), False)
    # harden: it stops, folds its fists one over the other on its chest and lets itself go dark, then it flares (js/monanim.js 'heat')
    RL = {nm: (m.bones['fist' + nm][0] - m.bones['arm' + nm][0], V((sx * 0.9, -0.1, 0.83)) - m.bones['fist' + nm][0], V((0, -1, 0))) for sx, nm in ((1, 'L'), (-1, 'R'))}

    def guard(k, sq=0.0):
        p = {'body': T(0, 0.03, -0.06, -4, 0, 0), 'chest': R(6 - 4 * sq, 0, 0), 'head': T(0, 0.02, -0.03, 14 - 18 * sq, 0, 0), 'jaw': R(-4 + 26 * sq, 0, 0), 'cone': R(8 - 20 * sq, 0, 0), 'core': P(s=0.6 + 0.9 * sq), 'flare': P(s=0.02 + 0.6 * sq)}
        aim(m, p, (-0.5, -0.88, -0.42 + 0.3 * sq), (-0.95 + 0.25 * sq, -0.3 - 0.3 * sq, 0.02 + 0.1 * sq), (0.3, -0.95, 0), RL['L'], 'armL', 'fistL'); aim(m, p, (0.42, -0.72, -0.95 + 0.15 * sq), (0.96 - 0.25 * sq, -0.3 - 0.3 * sq, -0.2), (-0.25, -0.95, 0), RL['R'], 'armR', 'fistR'); return p
    m.clip('buff', 0.95, lambda t: legs(m, seq(t, [(0, BASE), (0.26, guard(0), 'o'), (0.3, {**guard(0), 'body': T(0, 0.03, -0.075, -4, 0, 0)}, 's'), (0.5, guard(0), 's'), (0.62, guard(0, 1.0), 'b'), (0.8, guard(0, 0.6), 's'), (1, BASE, 's')])), False)
    # death: demolished. The cone lands last, the right way up, marking the spot
    fall_apart(m, {
        'body': ((0.02, 0.1, 0.16), (0, 0, 14), 0.0), 'legL': ((0.45, -0.42, 0.14), (0, -88, 40), 0.03), 'shinL': ((0.78, -0.2, 0.14), (0, -88, -10), 0.05), 'footL': ((0.6, 0.1, 0.28), (0, 0, 24), 0.02),
        'legR': ((-0.38, -0.3, 0.14), (0, 88, -30), 0.05), 'shinR': ((-0.66, 0.14, 0.14), (0, 88, 20), 0.07), 'footR': ((-0.55, -0.34, 0.4), (90, 0, -14), 0.04),
        'chest': ((0.05, 0.2, 0.2), (13, -8, -14), 0.06), 'core': ((0.2, -0.75, 0.14), (0, 0, 60), 0.14), 'head': ((-0.4, -0.86, 0.12), (4, 0, 28), 0.14), 'jaw': ((-0.05, -1.25, 0.1), (10, 0, 70), 0.18), 'cone': ((0.62, -1.0, 0.02), (-6, -11, 10), 0.24),
        'armL': ((1.1, 0.3, 0.3), (0, 82, 30), 0.08), 'armR': ((-1.12, 0.35, 0.34), (0, -83, -20), 0.14), 'fistL': ((1.06, -0.55, 0.6), (0, 4, 40), 0.1), 'fistR': ((-1.05, -0.45, 0.32), (86, 0, -25), 0.18),
    }, dur=1.35, wobble='chest', extra=lambda t: {**{'eye' + s_: P(s=(1 - 0.3 * seg(t, 0.62, 0.95), 1, 1 - 0.86 * seg(t, 0.62 + d_, 0.8 + d_))) for s_, d_ in (('L', 0.1), ('R', 0.0))}, 'flare': P(s=max(0.02, 0.7 * bump(t, 0.02, 0.12, 0.3))), 'core': P(s=(1 + 0.6 * bump(t, 0.02, 0.12, 0.3)) * max(0.35, 1 - 0.65 * seg(t, 0.55, 1.0)))})


def work_boot(m, r, sx, col, sole, cuff):
    """One boot, one form: the shaft stands over the heel and narrows to the ankle, creases roll across the front of it, the
    vamp runs down into a steel cap, and the sole is welted, arched and has a heel block. Shaft on the shin, the rest on the foot."""
    An = r.an[sx]; nm = r.side(sx); ft, sh = 'foot' + nm, 'shin' + nm; a = sx * r.turn; D = Matrix.Rotation(rad(a), 3, 'Z'); q = lambda x, y, z: V((An.x, An.y, 0)) + D @ V((x, y, z)); up = (r.kn[sx] - An).normalized(); g = 'boots'
    ank = q(0, 0.0, 0.135); top = An + up * 0.19; LM = 'hide'
    m.tube([q(0, 0.012, 0.075), ank, ank.lerp(top, 0.5), top], [0.094, 0.094, 0.108, 0.12], col, sh, fuse=g, mat=LM, n=12); m.ell(q(0, 0.03, 0.09), (0.088, 0.098, 0.07), col, ft, rot=(0, 0, a), fuse=g, mat=LM)          # heel counter
    m.tube([q(0, 0.0, 0.12), q(0, -0.075, 0.105), q(0, -0.155, 0.082), q(0, -0.225, 0.07)], [0.084, 0.086, 0.088, 0.078], col, ft, fuse=g, mat=LM, n=12); m.ell(q(0, -0.12, 0.066), (0.104, 0.15, 0.04), col, ft, rot=(0, 0, a), fuse=g, mat=LM)
    for k, (y, z, w_) in enumerate(((-0.092, 0.182, 0.078), (-0.108, 0.152, 0.09), (-0.142, 0.13, 0.096))):          # three rolls where it bends
        ln = [q(w_ * math.sin(rad(b_)), y + 0.085 * (1 - math.cos(rad(b_))), z + 0.012 * (1 - math.cos(rad(b_)))) for b_ in range(-75, 76, 25)]; m.sculpt(g, s_groove(ln, 0.0125, 0.02)); m.sculpt(g, s_groove([p_ + V((0, 0, 0.018)) for p_ in ln], 0.013, -0.009))
    m.paint(q(0, 0, 0.05), (0.2, 0.32, 0.06), dark(col, 0.35), 0.8, group=g); m.paint(q(0, -0.1, 0.16), (0.07, 0.07, 0.05), light(col, 0.3), 0.55, group=g); m.paint(q(0, 0.1, 0.13), (0.06, 0.05, 0.08), light(col, 0.22), 0.5, group=g)
    # the cap: a smooth steel shell, rubbed bright round its edge
    ST_, BR_ = C('#4e535c'), C('#c4c9cc'); cc = q(0, -0.175, 0.036); prof_ = [(0.113, 0.0), (0.114, 0.03), (0.1, 0.07), (0.062, 0.1), (0, 0.11)]
    pc = m.lathe(prof_, ST_, ft, base=cc, axis=(0, 0, 1), n=13, mat=PW, thr=180, rot=(0, 0, a), scale=(1, 1.12, 1)); y_ = lambda v: (D.transposed() @ (v - cc)).y
    for i, v in enumerate(pc['v']):                                  # behind the seam it dives under the leather
        k = s01(y_(v), 0.0, 0.1); pc['v'][i] = v + V((0, 0, -0.05 * k)) - (v - cc) * (0.16 * k)
    pc['vc'] = [mix(mix(ST_, BR_, max(0.85 * s01(y_(v), -0.03, 0.03), 0.6 * s01(noise.noise(v * 21.0 + V((sx, 3, 1))), 0.1, 0.35), 0.4 * s01(v.z, 0.11, 0.14))), sole, 0.75 * (1 - s01(v.z, 0.036, 0.062))) for v in pc['v']]
    def out(k, w0=1.0):                                              # the outline of a sole: broad at the ball, waisted, round heel
        t = math.tau * k / 14; y = -0.105 + 0.215 * math.cos(t); w_ = 0.112 - 0.03 * s01(y, -0.12, 0.02) + 0.012 * s01(y, 0.02, 0.09); return (w0 * w_ * (abs(math.sin(t)) ** 0.72) * (1 if math.sin(t) >= 0 else -1), y)
    ol = [out(k) for k in range(14)]
    m.fin([q(x, y, 0.036) for x, y in ol], 0.02, C('#8a6a44'), ft, mat=LM); m.fin([q(x * 1.03, y * 1.02, 0.022) for x, y in ol], 0.016, sole, ft, mat=LM)          # welt, outsole
    for lo_, hi_ in ((-0.34, -0.115), (0.0, 0.13)):                  # a tread under the ball and a block under the heel; daylight between
        rg = [(x * 1.02, min(max(y, lo_), hi_)) for x, y in ol if lo_ - 0.03 < y < hi_ + 0.03]; m.fin([q(x, y, 0.0085) for x, y in rg], 0.017, dark(sole, 0.8), ft, mat=LM)
    m.lathe([(0.116, -0.03), (0.133, -0.026), (0.137, 0.02), (0.126, 0.032), (0.11, 0.03)], cuff, sh, base=top, axis=up, n=12, mat=LM, thr=60)
    bk = V((0, 1, 0)); bk = (bk - up * bk.dot(up)).normalized(); m.tube([top + bk * 0.122 - up * 0.05 + V((-0.02, 0, 0)), top + bk * 0.15 + up * 0.0, top + bk * 0.122 - up * 0.05 + V((0.02, 0, 0))], 0.009, cuff, sh, fuse=None, mat=LM, n=4, sub=2)                                       # pull loop


def jet(m, p, d, L, r, bone):
    """A cutting torch at full bore: a thin white cone in a blue mantle (js/ember-mat.js) and the sparks at its end. The mantle
    faces inward, so the white always shows. Bones: bone + '2' draws the point out along d, 'msparks' is what flies off the cut."""
    p, d = V(p), V(d).normalized(); a = d.orthogonal().normalized(); b_ = d.cross(a); n = 9; BL, CY = C('#0f56ff'), C('#2f9cff'); m.bone(bone + '2', p + d * L * 0.5, bone); m.bone('msparks', p + d * L * 0.76, bone + '2')
    for prof, cols, a0 in (([(0.0, 0.5), (0.05, 0.85), (0.16, 1.0), (0.34, 0.86), (0.55, 0.62), (0.78, 0.34), (1.0, 0.03)], (CY, BL, BL, C('#0a34c8')), 0.98), ([(0.0, 0.3), (0.06, 0.4), (0.2, 0.3), (0.46, 0.03)], (C('#ffffff'), C('#e8f8ff')), 1.0)):
        v, vc, va, f, w = [], [], [], [], []
        for u, k in prof:
            for i in range(n):
                q = math.tau * i / n; v.append(p + d * (L * u) + (a * math.cos(q) + b_ * math.sin(q)) * r * k); vc.append(ramp(cols, u)); va.append(1.0 - (0.94 * u if a0 < 1 else 0.02)); k_ = s01(u, 0.15, 0.95); w.append({bone: 1 - k_, bone + '2': k_})
        for j in range(len(prof) - 1):
            f += [[j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i] for i in range(n)]
        raw(m, v, f if a0 == 1 else [q[::-1] for q in f], vc, bone, 'jet', va, w)
    for k in range(11):                                              # thin streaks thrown off the point, no two alike: white where they start, orange where they die
        q = k * 2.4; e = (d * (0.95 - 0.13 * (k % 6)) + (a * math.cos(q) + b_ * math.sin(q)) * (0.35 + 0.11 * (k % 5))).normalized(); o = p + d * L * 0.76; ln = 0.05 + 0.105 * ((k * 0.618) % 1.0) ** 1.4; x_ = e.orthogonal().normalized(); y_ = e.cross(x_); rr = 0.0042
        ps = [o + e * 0.008 + (x_ * math.cos(c) + y_ * math.sin(c)) * rr for c in (0, 2.094, 4.189)] + [o + e * ln]; raw(m, ps, [[0, 1, 3], [1, 2, 3], [2, 0, 3]], [heat(1.0)] * 3 + [heat(0.42)], 'msparks')


def fold(m, pts, r, col, lit=0.24, group='suit', step=0.045):
    """One roll of heavy cloth lying ON the skin of a group: a ridge that leans over to one side, fat in the middle and dying into the cloth
    at both ends, rubbed pale along its crest and black in the crease it hangs over. pts = where it runs; it is dropped on the skin."""
    def run(skins):
        sk = skins[group]; H = [sk.near(p) for p in _resample([V(p) for p in pts], step)]; n = len(H); vs, W, cs = [], [], []
        for i, (loc, nn, wt, _) in enumerate(H):
            t = (H[min(i + 1, n - 1)][0] - H[max(i - 1, 0)][0]).normalized(); s_ = t.cross(nn).normalized(); q = max(0.1, math.sin(math.pi * (i + 0.2) / (n - 0.6))) ** 0.6
            for a, h, c in ((-1.15, -0.25, mix(col, C("#0c0e15"), 0.35)), (-0.35, 0.62, light(col, lit * 0.45)), (0.4, 0.9, light(col, lit)), (0.8, -0.3, C('#0c0e15'))): vs.append(loc + s_ * (r * a * (0.55 + 0.45 * q)) + nn * (r * (h * q if h > 0 else h))); W.append(wt); cs.append(c)
        f = [[4 * i + k, 4 * i + k + 1, 4 * i + k + 5, 4 * i + k + 4] for i in range(n - 1) for k in range(3)]
        if (vs[2] - vs[1]).cross(vs[6] - vs[2]).dot(H[0][1]) < 0: f = [x[::-1] for x in f]
        pc = dict(v=vs, f=f, col=col, bone='root', mat='twill', fuse=None, thr=180, tint=m.tint, aok=m.aok, w=W, vc=cs); m.pieces.append(pc); m.late.append(pc)
    m.later(run)


def grip(m, c, ax, wrist, rh, col, bone, side=1, lit=None):
    """A work glove shut round something of radius rh whose axis runs through c: a palm, three finger blocks that go round one
    way and a thumb the other. lit = the colour that catches the top edge of the first finger, from the flame above it."""
    c, ax = V(c), V(ax).normalized(); pd = V(wrist) - c; pd = (pd - ax * pd.dot(ax)).normalized(); sd = ax.cross(pd) * side; at = lambda a, r_, z: c + (pd * math.cos(rad(a)) + sd * math.sin(rad(a))) * r_ + ax * z
    m.ell(at(0, rh + 0.036, -0.002), (0.05, 0.05, 0.076), col, bone, rot=frame_zy(ax, pd).to_4x4(), fuse='glove', mat='hide'); m.ell(at(26, rh + 0.03, -0.004), (0.044, 0.04, 0.07), col, bone, rot=frame_zy(ax, pd).to_4x4(), fuse='glove', mat='hide')
    w0 = V(wrist); m.cap(w0 + (w0 - at(0, rh + 0.036, 0)).normalized() * 0.05, at(0, rh + 0.03, 0), 0.066, 0.052, col, bone, fuse='glove', mat='hide')          # the wrist: from inside the cuff into the palm
    end = 205 if rh < 0.05 else 128
    for k, z in enumerate((0.05, 0.0, -0.05)):
        w = 0.0265 - 0.002 * abs(k - 1); pc = m.tube([at(38, rh + 0.024, z * 0.92), at(38 + (end - 38) * 0.36, rh + 0.031, z), at(38 + (end - 38) * 0.7, rh + 0.025, z), at(end, rh + 0.014, z * 0.96)], [w, w * 1.04, w, w * 0.8], col, bone, fuse=None, mat='hide', n=7, sub=1)
        pc['vc'] = [mix(mix(col, dark(col, 0.45), 0.6 * s01(abs((v - c).dot(ax) - z), 0.013, 0.026)), lit or col, 0.7 * s01((v - c).dot(ax), 0.06, 0.076) if lit else 0) for v in pc['v']]
    m.tube([at(-14, rh + 0.03, 0.03), at(-55, rh + 0.034, 0.052), at(-104 if rh < 0.05 else -84, rh + 0.024, 0.066)], [0.031, 0.029, 0.021], col, bone, fuse=None, mat='hide', n=7, sub=2)


# ------------------------------------------------------------------ mon_night_crew
# Vane Night Crew, foreman grade. Navy coveralls with lime tape, a leather apron, two gas bottles, a cutting torch that
# burns blue and a mug that never gets cold. Nobody has seen the face; somebody chalked one on the mask.

@model('mon_night_crew', tris=8980, size=1.95)
def mon_night_crew(m):
    b(m)
    m.slim = True; NAVY = C('#3a4252'); NAVYD = C('#191d2a'); LIME = C('#d6f04a'); LEA = C('#a87748'); LEAD = C('#6a3d24'); MASK = C('#3c3f4a'); CHALK = C('#f2efe4'); BR = C('#d8a23c'); GAS1 = C('#d8402c'); GAS2 = C('#2f9a86'); HATC = C('#c8342c'); SOLE = C('#17151b')
    BLU = C('#38a8ff'); PALE = C('#c8f0ff')
    m.alias = {'gloss': PW, 'srfw_paper': 'srfw_cloth', 'srfw_iron': PW, 'srfw_skin': 'hide', 'srfw_leather': 'hide', 'srfw_cloth': 'twill'}; M_ = 'twill'; LM = 'hide'          # cloth has its own fine weave, hide is hide
    r = skeleton(m, H=1.86, hip=0.415, hunch=31, y0=0.12, sh_w=0.385, hip_w=0.15, stance=1.62, knee=0.15, neck=0.0, head_r=0.22, head_fwd=0.13, ua=0.31, fa=0.28, hand=0.11,
                 armR=dict(spread=26, swing=16, elbow=72, twist=8), armL=dict(spread=26, swing=14, elbow=94, twist=22), turn=12)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc
    # ---- coveralls
    g = m.group('suit', voxel=0.0165, tris=1590)
    m.ell(Q(0.76, 0.0), (0.375, 0.25, 0.26), NAVY, 'chest', fuse=g, mat=M_); m.ell(Q(0.28, -0.03), (0.285, 0.24, 0.25), NAVY, 'body', fuse=g, mat=M_); m.ell(Pc, (0.222, 0.19, 0.16), NAVY, 'body', fuse=g, mat=M_)
    for sx in (1, -1):
        sleeve(m, g, r, sx, NAVY, rr=(0.122, 0.112, 0.105), cut=0.05, wr=0.008, cap=1.18); nm = r.side(sx); hj, kn, an = r.hj[sx], r.kn[sx], r.an[sx]
        # a straight work leg, cut wide, caught in the top of the boot
        m.tube([hj + V((0, 0.01, 0.06)), hj.lerp(kn, 0.5), kn + V((0, -0.004, 0.0))], [0.136, 0.13, 0.121], NAVY, 'leg' + nm, fuse=g, mat=M_, n=12); m.tube([kn + V((0, -0.004, 0.0)), kn.lerp(an, 0.3), kn.lerp(an, 0.42), kn.lerp(an, 0.56)], [0.121, 0.12, 0.124, 0.09], NAVY, 'shin' + nm, fuse=g, mat=M_, n=12)
        work_boot(m, r, sx, C('#5d3a26'), SOLE, C('#7a5236'))
    m.group('boots', voxel=0.0125, tris=820, smooth=5)
    m.sculpt(g, s_wrinkle(Q(0.2), r.u, 0.1, 0.008, 0.26))
    # folds you can count: three slung round the front of each knee, three behind it, three in the crook of each elbow, three at the waist
    arc = lambda c, d, rr_, tilt, a0, a1: (lambda F_: [V(c) + F_ @ V((rr_ * math.cos(rad(a)), rr_ * math.sin(rad(a)), tilt * math.sin(rad(a)))) for a in range(a0, a1 + 1, 20)])(frame_zy(V(d).normalized(), (0, -1, 0)))
    for sx in (1, -1):
        nm = r.side(sx); el, sh, kn, an, hj, wr_ = r.el[sx], r.sh[sx], r.kn[sx], r.an[sx], r.hj[sx], r.wr[sx]
        # three folds that hang from the knee and gather on the boot, each across the leg at its own slant; one drag line from the hip
        ax_ = (an - kn).normalized(); fx = V((1, 0, 0)); fy_ = ax_.cross(fx).normalized() * -1; fy_ = fy_ if fy_.y < 0 else -fy_
        on_ = lambda t, a, rr_=0.12: kn.lerp(an, t) + (fx * math.sin(rad(a)) + fy_ * math.cos(rad(a))) * rr_
        for t0, t1, a0, a1, dp in ((-0.1, 0.12, -100 * sx, 40 * sx, 0.018), (0.2, 0.36, 110 * sx, -50 * sx, 0.02), (0.3, 0.42, -90 * sx, 60 * sx, 0.018), (0.12, 0.38, 130 * sx, 220 * sx, 0.018)):
            ln = [on_(t0 + (t1 - t0) * i / 5, a0 + (a1 - a0) * i / 5) for i in range(6)]; m.sculpt(g, s_groove(ln, 0.017, dp)); m.sculpt(g, s_groove([q_ + ax_ * 0.034 for q_ in ln], 0.024, -0.014))
        m.sculpt(g, s_groove([hj + V((sx * 0.02, -0.14, -0.02)), hj.lerp(kn, 0.45) + V((sx * 0.06, -0.12, 0)), hj.lerp(kn, 0.8) + V((sx * 0.1, -0.08, 0))], 0.018, 0.016))
        for k, o in enumerate((0.075, 0.0, -0.075)):
            p_ = el + ((sh - el) if o > 0 else (el - wr_)).normalized() * o; m.sculpt(g, s_groove(arc(p_, sh - wr_, 0.116, 0.03 * (-1) ** k, -180, 180), 0.016, 0.02))
        m.sculpt(g, s_groove([hj + V((sx * 0.02, 0.13, 0.03)), hj + V((-sx * 0.05, 0.15, -0.05)), hj + V((-sx * 0.11, 0.12, -0.08))], 0.02, 0.022)); m.sculpt(g, s_groove([hj + V((sx * 0.1, 0.06, 0.02)), hj + V((sx * 0.02, 0.14, -0.09)), hj + V((-sx * 0.06, 0.12, -0.14))], 0.018, 0.02))
        # soot where it kneels and wipes its hands, sun and washing on the shoulders
        m.paint(kn + V((0, -0.07, 0)), (0.12, 0.12, 0.13), C('#15141a'), 0.72, group=g); m.paint(wr_, 0.14, C('#15141a'), 0.7, group=g); m.paint(sh + V((0, 0, 0.09)), (0.17, 0.18, 0.1), C('#7c8492'), 0.7, group=g); m.paint(el, 0.085, C('#4c5a74'), 0.4, group=g)
        m.patch('suit', Pc + V((sx * 0.105, 0.05, 0.035)), (sx * 0.12, 1, 0.05), 0.135, 0.15, C('#464f61'), mat=M_, th=0.016, res=(3, 3), vc=lambda u, v: mix(C('#464f61'), C('#1d2028'), 0.75 * max(s01(abs(u - 0.5), 0.36, 0.5), s01(0.12 - v, 0.0, 0.1), s01(v, 0.8, 0.86))), bone='body')
        m.patch('suit', hj.lerp(kn, 0.5), (sx, 0.15, 0), 0.13, 0.17, C('#464f61'), mat=M_, th=0.018, res=(2, 3), vc=lambda u, v: mix(C('#464f61'), C('#1d2028'), 0.75 * max(s01(abs(u - 0.5), 0.36, 0.5), s01(v, 0.7, 0.74) * (1 - s01(v, 0.76, 0.8)))), bone='leg' + nm)
    m.sculpt(g, s_groove(arc(Q(0.12), r.u, 0.25, 0.03, -180, 180), 0.018, 0.018)); m.sculpt(g, s_groove(arc(Q(0.24), r.u, 0.26, -0.035, -180, 180), 0.018, 0.018)); m.sculpt(g, s_groove(arc(Q(0.0), r.u, 0.225, 0.03, -180, 180), 0.016, 0.016))
    seam_ = [Q(1.0, 0.2), Q(0.8, 0.255), Q(0.5, 0.25), Q(0.25, 0.225), Pc + V((0, 0.195, 0.03)), Pc + V((0, 0.15, -0.09))]; m.sculpt(g, s_groove(seam_, 0.013, 0.018)); m.paint(Pc + V((0, 0.17, -0.04)), (0.15, 0.1, 0.1), C('#15141a'), 0.55, group=g)
    m.paint((0, 0, 0.2), (0.6, 0.5, 0.3), NAVYD, 0.8, group=g)
    # lime tape: chest, upper arms, shins, and two braces you see from above
    m.belt('suit', Q(0.62), r.u, 0.07, LIME, mat=M_, th=0.006, n=18, edge=1.1, R=0.42, bone='chest')
    for sx in (1, -1):
        nm = r.side(sx); el, sh, kn, an = r.el[sx], r.sh[sx], r.kn[sx], r.an[sx]
        m.belt('suit', sh.lerp(el, 0.42) + (el - sh).normalized() * 0.03, el - sh, 0.054, LIME, mat=M_, th=0.009, n=12, R=0.17, bone='arm' + nm); m.belt('suit', kn.lerp(an, 0.04) + (an - kn).normalized() * 0.03, an - kn, 0.052, LIME, mat=M_, th=0.009, n=12, R=0.17, bone='shin' + nm)
        m.strap('suit', [Q(0.62, -0.26, sx * 0.17), Q(0.98, -0.18, sx * 0.17, 0.05), Q(1.05, 0.0, sx * 0.17, 0.1), Q(0.98, 0.18, sx * 0.17, 0.05), Q(0.62, 0.26, sx * 0.15)], 0.06, LIME, mat=M_, th=0.007, step=0.075, edge=1.1)
    # the big folds, the ones you count from across the yard: bunched in the crook of the elbow, pulled into the armpit, sagging over the boot; and the cloth swelling out either side of each band
    for sx in (1, -1):
        nm = r.side(sx); el, sh, kn, an, wr_ = r.el[sx], r.sh[sx], r.kn[sx], r.an[sx], r.wr[sx]; d1, d2 = r.d1[sx], r.d2[sx]; crook = (d2 - d1).normalized(); sd = d1.cross(crook).normalized()
        rd = lambda ax_, o, a, q: (lambda e, f_: o + (e * math.cos(rad(a)) + f_ * math.sin(rad(a))) * q)((crook - ax_ * crook.dot(ax_)).normalized(), sd)
        for o, w_, rr_, tl_ in ((-0.075, 105, 0.115, 0.022), (-0.03, 80, 0.12, -0.014)): fold(m, [rd(d1, el + d1 * (o + tl_ * math.sin(rad(a))), a, rr_) for a in (-w_, -w_ * 0.5, 0, w_ * 0.5, w_)], 0.034, NAVY)
        for o, w_, rr_, tl_ in ((0.035, 90, 0.113, 0.02), (0.085, 115, 0.106, -0.018)): fold(m, [rd(d2, el + d2 * (o + tl_ * math.sin(rad(a))), a, rr_) for a in (-w_, -w_ * 0.5, 0, w_ * 0.5, w_)], 0.032, NAVY)
        fr_ = V((0, -1, 0)); ins = V((-sx, 0, 0))                    # drag lines from the top of the shoulder into the armpit, front and back
        for y_ in (-1, 1): fold(m, [sh + V((sx * 0.035, y_ * 0.118, 0.05)), sh + V((-sx * 0.02, y_ * 0.128, -0.01)), sh + V((-sx * 0.07, y_ * 0.125, -0.075)), sh + V((-sx * 0.1, y_ * 0.1, -0.14))], 0.027, NAVY, 0.13)
        ax_ = (an - kn).normalized()
        for t_, a0, a1, rr_, w_ in ((-0.12, -80, 95, 0.123, 0.03), (0.24, -120, 60, 0.126, 0.032), (0.36, -50, 130, 0.124, 0.034)):
            fold(m, [kn + ax_ * ((an - kn).length * (t_ + 0.05 * (i - 2) * sx)) + V((sx * math.sin(rad(a)), -math.cos(rad(a)), 0)) * rr_ for i, a in enumerate(a0 + (a1 - a0) * k / 4 for k in range(5))], w_ * 1.1, NAVY, 0.2)
        for c_, ax2, q_ in ((sh.lerp(el, 0.42), (el - sh).normalized(), 0.112), (kn.lerp(an, 0.04), ax_, 0.115)):
            for o in (-0.028, 0.088): m.sculpt(g, s_groove(arc(c_ + ax2 * o, ax2, q_, 0.0, -180, 180), 0.026, -0.016))
    # ---- apron and belt
    hem = [(i * 5087 % 17) / 17 for i in range(15)]
    def ap(u, v, o=0.0):
        vv = min(v, 0.6); a = (u - 0.5) * (1.35 + 0.95 * s01(v, 0.12, 0.5)); p = Q(0.94 - 1.08 * vv, 0); low = max(0.0, v - 0.6) / 0.4; rx, ry = 0.30 + 0.06 * s01(v, 0.2, 0.7), 0.275 + 0.02 * s01(v, 0.3, 0.6) + 0.055 * low
        cut_ = low * (0.10 * hem[int(round(u * 14))] + 0.05 * math.sin(u * 13)) if v > 0.95 else 0.0
        return V(((rx + o) * math.sin(a), p.y + 0.0 + low * 0.03 - (ry + o + 0.02 * math.sin(a * 5 + 1) * low) * math.cos(a), p.z - low * 0.40 + cut_))
    aw = coat_w(split=0.42, k=0.98)
    burns = ((0.31, 0.72, 0.075), (0.7, 0.58, 0.05), (0.6, 0.84, 0.06), (0.24, 0.47, 0.035))          # scorched, not through
    def apc(u, v):
        q = mix(LEA, light(LEA, 0.12), 0.5 + 0.5 * math.sin(u * 7 + v * 5)); q = mix(q, light(LEA, 0.42), 0.75 * max(0, 1 - abs(v - 0.4 - 0.03 * math.sin(u * 9)) / 0.04) + 0.5 * max(0, 1 - abs(v - 0.52 + 0.03 * math.sin(u * 8 + 1)) / 0.035))      # worn pale where it bends
        q = mix(q, dark(LEA, 0.45), 0.75 * max(0, 1 - abs(v - 0.46 - 0.03 * math.sin(u * 9)) / 0.035)); q = mix(q, C('#1c1210'), 0.94 * s01(v + 0.05 * math.sin(u * 19) + 0.03 * math.sin(u * 43), 0.80, 0.97)); q = mix(q, C('#5a3018'), 0.6 * s01(v + 0.05 * math.sin(u * 19), 0.68, 0.8) * (1 - s01(v, 0.86, 0.95)))
        return q
    m.bone('apron', ap(0.5, 0.4) + V((0, 0.03, 0)), 'body')          # the skirt of it hangs from here and only half follows the thighs
    def aw(x, v, leg=aw):
        q = leg(x, v); k = s01(v, 0.4, 0.62); return {b_: w * (1 - 0.62 * k) for b_, w in q.items()} | {'apron': 0.62 * k}
    awf = lambda u, v: {'chest': 1 - min(1, max(0, v * 3 - 0.3)), 'body': min(1, max(0, v * 3 - 0.3))} if v < 0.42 else aw((u - 0.5) * 0.6, v)
    m.sheet(ap, 14, 10, 0.02, LEA, mat=LM, flip=True, back=0.5, vc=apc, wfn=awf)
    for i in range(14):                                              # the hem is still going
        if i % 3 != 1: continue
        ps = [ap((i + a) / 14, 1.0, 0.014) + V((0, 0, b_)) for a, b_ in ((0.05, 0.004), (0.95, 0.004), (0.95, 0.02), (0.05, 0.02))]
        raw(m, ps, [[0, 1, 2, 3]], [heat(0.5)] * 2 + [heat(0.12)] * 2, 'body', w=[awf(i / 14, 1.0)] * 4)
    dash = lambda u0, v0, u1, v1, wu, wv: raw(m, (lambda q: q if (q[1] - q[0]).cross(q[2] - q[0]).y < 0 else q[::-1])([ap(u0 - wu, v0 - wv, 0.013), ap(u1 - wu, v1 - wv, 0.013), ap(u1 + wu, v1 + wv, 0.013), ap(u0 + wu, v0 + wv, 0.013)]), [[0, 1, 2, 3]], [C('#ecd9a8')] * 4, 'body', LM, w=[awf(u0, v0)] * 4)
    for i in range(17):                                              # a stitched border
        v0 = 0.045 + 0.049 * i
        for u in (0.045, 0.955): dash(u, v0, u, v0 + 0.027, 0.0055, 0)
    for i in range(13):
        u0 = 0.075 + 0.066 * i; dash(u0, 0.04, u0 + 0.036, 0.04, 0, 0.0065)
    for bi, (hu, hv, hr) in enumerate(burns):
        n = 12; jag_ = lambda k, s_: 1 + 0.2 * math.sin(math.tau * k / n * 2 + bi * 1.9) + 0.13 * math.sin(math.tau * k / n * 3 + bi * 4.1) + 0.05 * math.sin(k * 5.3 + bi + s_); rings = ((0.7, 0.0, C('#0e0909')), (1.0, 0.4, C('#5b2b13')), (1.5, 0.8, None)); ps, cs, uv_ = [ap(hu, hv, 0.0135)], [C('#0b0809')], [(hu, hv)]
        for kr, s_, cl in rings:
            for k in range(n):
                a_ = math.tau * k / n; e_ = hr * kr * jag_(k, s_); u_, v_ = hu + e_ * 1.2 * math.cos(a_), hv + e_ * math.sin(a_) * (1.25 if math.sin(a_) < 0 else 0.8); ps.append(ap(u_, min(v_, 0.94), 0.0135)); cs.append(mix(apc(u_, v_), C('#7a4a28'), 0.25) if cl is None else cl); uv_.append((u_, v_))
        f_ = [[0, 1 + k, 1 + (k + 1) % n] for k in range(n)] + [[1 + q_ * n + k, 1 + (q_ + 1) * n + k, 1 + (q_ + 1) * n + (k + 1) % n, 1 + q_ * n + (k + 1) % n] for q_ in range(2) for k in range(n)]
        flip_ = (ps[1] - ps[0]).cross(ps[2] - ps[0]).y > 0
        if flip_: f_ = [q[::-1] for q in f_]
        if bi in (1, 2):                                             # the edge of it is still eating its way out
            ks = [(k + bi * 4) % n for k in range(7)]; pt = lambda k, q: ap(*(lambda e_, a_: (hu + e_ * 1.2 * math.cos(a_), min(hv + e_ * math.sin(a_) * (1.25 if math.sin(a_) < 0 else 0.8), 0.94)))(hr * q * jag_(k, 0.1), math.tau * k / n), 0.0155)
            wv = [0.0, 0.5, 0.9, 1.0, 0.8, 0.45, 0.0]; gl = [pt(k, 0.7 - 0.07 * w_) for k, w_ in zip(ks, wv)] + [pt(k, 0.7 + 0.12 * w_) for k, w_ in zip(ks, wv)]; fq = [[i, i + 1, i + 8, i + 7] for i in range(6)]
            if (gl[3] - gl[2]).cross(gl[10] - gl[3]).y > 0: fq = [q[::-1] for q in fq]
            raw(m, gl, fq, [heat(0.25 + 0.45 * w_) for w_ in wv] + [heat(0.12 + 0.12 * w_) for w_ in wv], 'body', w=[awf(hu, hv)] * 14)
        raw(m, ps, f_, cs, 'body', LM, w=[awf(u_, min(v_, 0.94)) for u_, v_ in uv_])
    m.belt('suit', Q(0.16), r.u, 0.07, LEAD, mat=LM, th=0.05, n=14, a0=-35, a1=215); m.bx(ap(0.5, 0.33) + V((0, -0.03, -0.0)), (0.3, 0.035, 0.13), dark(LEA, 0.75), 'body', rot=(-6, 0, 0), mat=LM, bevel=0.012)
    for x, h, c in ((-0.09, 0.13, BR), (-0.03, 0.17, CHALK), (0.06, 0.12, GAS1)):
        m.cone(ap(0.5, 0.33) + V((x, -0.03, 0.0)), ap(0.5, 0.33) + V((x * 1.1, -0.045, h)), 0.016, 0.013, c, 'body', n=6, mat=PW)
    # ---- head: beanie, collar, and the mask with somebody's idea of a smile
    m.lathe([(0.13, 0), (0.185, 0.02), (0.19, 0.1), (0.15, 0.12)], NAVYD, 'chest', base=S + V((0, 0.01, -0.03)), axis=(0, -0.2, 1), n=14, mat=M_)
    m.lathe([(0.0, -0.2), (0.1, -0.168), (0.165, -0.08), (0.18, 0.0), (0.16, 0.09)], C('#2a2228'), 'head', base=Hc + V((0, 0.03, -0.01)), axis=(0, 0, 1), n=14, mat=M_, thr=180)
    hb, hx = Hc + V((0, 0.035, 0.04)), V((0, 0.22, 1)).normalized(); hy = hx.cross(V((1, 0, 0))); rim = lambda an, r_, h_: hb + hx * h_ + (V((1, 0, 0)) * math.cos(an) + hy * math.sin(an)) * r_
    m.lathe([(0.2, 0.08), (0.19, 0.12), (0.145, 0.2), (0.07, 0.245), (0, 0.255)], HATC, 'head', base=hb, axis=(0, 0.22, 1), n=14, mat=M_, thr=50)
    NB = 40; v = [rim(math.tau * i / NB, r_ + (0.007 if i % 2 else -0.004), h_) for r_, h_ in ((0.206, -0.002), (0.219, 0.045), (0.204, 0.09)) for i in range(NB)]; fq = [[j * NB + i, j * NB + (i + 1) % NB, j * NB + NB + (i + 1) % NB, j * NB + NB + i] for j in range(2) for i in range(NB)]          # the turned-up brim, knitted in ribs
    raw(m, v, fq if (v[1] - v[0]).cross(v[NB + 1] - v[1]).dot(v[0] - hb) > 0 else [q[::-1] for q in fq], [(C('#ea5a48') if i % 2 else C('#7e1a20')) for _ in range(3) for i in range(NB)], 'head', M_)
    v = [rim(math.radians(-14 + 208 * i / 12), r_, h_ + 0.012 * math.sin(math.pi * i / 12)) for r_, h_ in ((0.229, 0.03), (0.233, 0.066), (0.21, 0.07)) for i in range(13)]; v = v if v[6].y > hb.y else [V((q.x, 2 * hb.y - q.y, q.z)) for q in v]; fq = [[j * 13 + i, j * 13 + i + 1, j * 13 + i + 14, j * 13 + i + 13] for j in range(2) for i in range(12)]          # the band that holds the mask, from one pivot round the back of the hat to the other
    raw(m, v, fq if (v[7] - v[6]).cross(v[20] - v[7]).y > 0 else [q[::-1] for q in fq], [C('#2b2a34') if j < 2 else C('#5b5c6a') for j in range(3) for i in range(13)], 'head', LM)
    m.ball(Hc + V((0, 0.1, 0.31)), 0.055, CHALK, 'head', mat=M_, sub=1)
    for sx in (1, -1):                                               # and somebody is in there. You only see them when the mask is knocked up
        ey = Hc + V((sx * 0.07, -0.142, 0.0)); m.lathe([(0.5, 0.0), (0.46, 0.36), (0.3, 0.76), (0, 0.98)], C('#fff6dc'), 'head', base=ey + V((0, 0.0, 0)), axis=(0, -1, 0), n=14, mat='fire', thr=180, scale=(0.1, 0.116 if sx > 0 else 0.1, 0.025)); m.ell(ey + V((-sx * 0.006, -0.019, 0.002)), (0.013, 0.01, 0.015), C('#08070a'), 'head', fuse=None, mat='fire', sub=1)
    m.bone('mask', Hc + V((0, 0.0, 0.1)), 'head'); FC = Hc + V((0, -0.02, 0))
    def mk(u, v, o=0.0):
        a = (u - 0.5) * 2.5; a += math.copysign(0.27 * s01(abs(u - 0.5), 0.33, 0.5) * (1 - 0.95 * s01(v, 0.45, 1.0)), a); w = 0.232          # it wraps round behind the cheeks - 0.07 * max(0, v - 0.55) ** 1.2 * 2.0 - 0.03 * (1 - v) ** 3
        return FC + V((w * math.sin(a), -0.03 - (0.225 + o) * math.cos(a) * (1 - 0.1 * v) + 0.02 * v, 0.19 - 0.44 * v - 0.035 * math.cos(a) * v ** 3))
    def mcol(u, v):
        return mix(mix(MASK, C('#7c808c'), 0.7 * (0.5 + 0.5 * math.sin(u * 5.5 - 0.6)) ** 6 + (0.35 if v < 0.08 else 0)), C('#4c8cff'), 0.8 * (1 - s01(u, 0.0, 0.06)) * s01(v, 0.1, 0.4))          # and blue down the edge beside the torch
    m.sheet(mk, 12, 7, 0.024, MASK, 'mask', mat=PW, vc=mcol, flip=True, thr=70, back=0.5)
    m.sheet(lambda u, v: mk(u, -0.02 + 0.06 * v, 0.021), 12, 1, 0.024, GAS1, 'mask', mat=PW, flip=True)
    def on(u, v, h=0.0): return mk(u, v, 0.016 + h)
    fr = lambda u0, u1, v0, v1, h, th, col, mt, n=6: m.sheet(lambda u, v: on(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v, h), n, 1, th, col, 'mask', mat=mt, flip=True)
    IRN = C('#23232b')
    for u0, u1, v0, v1, k_ in ((0.265, 0.735, 0.19, 0.245, 6), (0.265, 0.735, 0.415, 0.47, 6), (0.265, 0.315, 0.24, 0.42, 1), (0.685, 0.735, 0.24, 0.42, 1)): fr(u0, u1, v0, v1, 0.018, 0.05, IRN, PW, k_)
    # behind the glass: two slits that are not reflections, and what they light up of the pane
    eyc = lambda s_: 0.5 + s_ * 0.092
    def glass(v_):
        q = v_ - FC; u = 0.5 + math.atan2(q.x, -(q.y + 0.03)) / 2.5; h = (0.19 - q.z) / 0.44; d_ = min(math.hypot((u - eyc(s_)) / 0.075, (h - 0.325) / 0.07) for s_ in (-1, 1)); return mix(C('#1b6ae6'), C('#04102c'), s01(d_, 0.35, 1.25))
    gv = [on(0.3 + 0.05 * i, 0.225 + 0.07 * j, -0.008) for j in range(4) for i in range(9)]; gq = [[j * 9 + i, j * 9 + i + 1, j * 9 + i + 10, j * 9 + i + 9] for j in range(3) for i in range(8)]
    if (gv[1] - gv[0]).cross(gv[10] - gv[1]).y > 0: gq = [q[::-1] for q in gq]
    raw(m, gv, gq, [glass(v_) for v_ in gv], 'mask')
    for s_ in (-1, 1): m.sheet(lambda u, v: on(eyc(s_) + (u - 0.5) * 0.1, 0.325 + (v - 0.5) * 0.075 * (1 - 0.5 * abs(2 * u - 1)) - s_ * (u - 0.5) * 0.09, 0.0), 4, 1, 0.006, PALE, 'mask', mat='fire', flip=True)
    m.sheet(lambda u, v: on(0.33 + 0.05 * u + 0.05 * v, 0.24 + 0.17 * (1 - v), 0.001), 1, 1, 0.003, C('#2c3c5c'), 'mask', mat='fire', flip=True)          # a streak of light down the pane
    # chalk: a grin up to the ears, stitched with teeth, and a cross on the cheek
    line = lambda pts, w=0.011: [m.sheet(lambda u, v, a=a, b2=b2: on(a[0] + (b2[0] - a[0]) * u + (b2[1] - a[1]) * (v - 0.5) * w * 14 * 0.4, a[1] + (b2[1] - a[1]) * u + (v - 0.5) * w * 2.4, 0.008), 1, 1, 0.012, CHALK, 'mask', mat=PW, flip=True) for a, b2 in zip(pts, pts[1:])]
    smile = lambda x, d=0.0: 0.76 - 0.95 * (x - 0.5) ** 2 * 4 * 0.33 + d
    up_ = [(x, smile(x, -0.06 + 0.24 * abs(x - 0.5))) for x in (0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8)]; lo_ = [(x, smile(x, 0.06 - 0.16 * abs(x - 0.5))) for x in (0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8)]
    line(up_); line(lo_)
    for i in range(1, 6):
        (x, a), (_, c_) = up_[i], lo_[i]; m.sheet(lambda u, v, x=x, a=a, c_=c_: on(x + (u - 0.5) * 0.018 + 0.01 * (i % 2), a + (c_ - a) * v, 0.008), 1, 1, 0.012, CHALK, 'mask', mat=PW, flip=True)
    for sx in (1, -1):
        m.lathe([(0.0, 0.0), (0.05, 0.0), (0.05, 0.03), (0.03, 0.04), (0, 0.04)], BR, 'mask', base=FC + V((sx * 0.215, 0.02, 0.1)), axis=(sx, 0, 0), n=10, mat=PW)
    # ---- bottles on the back
    m.bone('tanks', Q(0.85, 0.2), 'chest')
    for sx, col, h in ((1, GAS1, 0.62), (-1, GAS2, 0.56)):
        c = Q(0.62, 0.36, sx * 0.125); a = r.u
        m.lathe([(0, 0), (0.1, 0.0), (0.115, 0.02), (0.115, h * 0.72), (0.1, h * 0.84), (0.055, h * 0.94), (0.045, h), (0, h)], col, 'tanks', base=c - a * h * 0.5, axis=a, n=12, mat=PW, thr=60); m.lathe([(0.117, 0), (0.121, 0.004), (0.121, 0.061), (0.117, 0.065)], CHALK, 'tanks', base=c + a * h * 0.1, axis=a, n=12, mat=PW)
        m.cyl(c + a * h * 0.5, c + a * (h * 0.5 + 0.07), 0.032, BR, 'tanks', n=8, bevel=0.006, mat=PW); m.torus(c + a * (h * 0.5 + 0.09), 0.05, 0.012, BR, 'tanks', rot=(9, 0, 0), mat=PW, n=10, m=4); m.lathe([(0, 0), (0.036, 0), (0.036, 0.02), (0, 0.024)], CHALK, 'tanks', base=c + a * (h * 0.5 + 0.04) + V((sx * 0.03, 0, 0)), axis=(sx, 0.3, 0.2), n=8, mat=PW)
    for k in (-0.17, 0.12):
        m.bx(Q(0.62, 0.36) + r.u * k, (0.5, 0.25, 0.045), C('#26242c'), 'tanks', rot=(9, 0, 0), mat=LM, bevel=0.012)
    # his number, screwed to the straps: a reflective plate you read from behind
    px, pn = V((1, 0, 0)), V((1, 0, 0)).cross(r.u); pn = pn if pn.y > 0 else -pn; po = Q(0.62, 0.36) - r.u * 0.025 + pn * 0.128
    def plate(ps, h_, col, mt=PW):
        q = [po + px * -x * 1.0 + r.u * y + pn * h_ for x, y in ps]; q = q if (q[1] - q[0]).cross(q[2] - q[1]).dot(pn) > 0 else q[::-1]; raw(m, q, [list(range(len(q)))], [col] * len(q), 'tanks', mt)
    m.bx(po, (0.25, 0.022, 0.2), C('#30303a'), 'tanks', rot=(-math.degrees(math.atan2(r.u.y, r.u.z)), 0, 0), mat=PW, bevel=0.0); plate([(-0.115, -0.09), (0.115, -0.09), (0.115, 0.09), (-0.115, 0.09)], 0.0125, C('#e6f56a'))
    for y in (-0.085,):
        for sx in (1, -1): plate([(0, y + 0.035), (sx * 0.112, y - 0.002), (sx * 0.112, y + 0.026), (0, y + 0.063)], 0.0145, C('#c8342c'))
    for sq in (((-0.07, 0.082), (-0.042, 0.082), (-0.042, -0.012), (-0.07, -0.012)), ((-0.018, 0.082), (0.078, 0.082), (0.078, 0.056), (-0.018, 0.056)), ((0.046, 0.057), (0.078, 0.057), (0.036, -0.012), (0.004, -0.012))): plate(sq, 0.0145, C('#17151b'))
    # ---- hands: torch right, mug left
    f = Fr(r.hc[-1], (24, 0, -10)); mc = r.hc[1] + V((0.05, -0.115, 0.02))
    grip(m, r.hc[-1], f.d(0, 0, 1), r.wr[-1], 0.034, LEA, 'foreR', -1, lit=C('#6fa4ff')); grip(m, mc, V((0, 0, 1)), r.wr[1], 0.076, LEA, 'foreL', 1); m.group('glove', voxel=0.0145, tris=270)
    for sx in (1, -1):
        m.lathe([(0.098, 0), (0.118, 0.0), (0.142, 0.13), (0.12, 0.14)], LEAD, 'fore' + r.side(sx), base=r.wr[sx] - r.d2[sx] * 0.01, axis=-r.d2[sx], n=12, mat=LM)
    m.tube([f.p(0, 0.01, -0.2), f.p(0, 0, 0.0), f.p(0, 0, 0.3)], [0.03, 0.032, 0.026], C('#2a2a32'), 'foreR', fuse=None, mat=PW, n=8, sub=1)
    m.tube([f.p(0, 0, 0.14), f.p(0, -0.01, 0.36), f.p(0, -0.03, 0.46), f.p(0, -0.1, 0.53)], [0.021, 0.021, 0.022, 0.026], BR, 'foreR', fuse=None, mat=PW, n=8, sub=2); m.tube([f.p(0.034, 0.02, 0.1), f.p(0.034, 0.02, 0.34), f.p(0.01, -0.01, 0.44)], 0.012, BR, 'foreR', fuse=None, mat=PW, n=5, sub=1)
    m.torus(f.p(0.045, 0.02, 0.14), 0.03, 0.01, GAS1, 'foreR', rot=(0, 90, 0), mat=PW, n=8, m=4); tipd = f.d(0, -0.8, 0.62).normalized(); tp = f.p(0, -0.11, 0.538); m.lathe([(0.026, 0), (0.036, 0.01), (0.03, 0.07), (0.018, 0.075)], C('#e8b860'), 'foreR', base=tp - tipd * 0.02, axis=tipd, n=10, mat=PW)
    m.bone('mflame', tp + tipd * 0.055, 'foreR'); jet(m, tp + tipd * 0.05, tipd, 0.5, 0.056, 'mflame')
    hose = [Q(0.95, 0.36, -0.13, 0.1), Q(1.05, 0.34, -0.36, 0.08), r.sh[-1] + V((-0.2, 0.16, -0.05)), r.el[-1] + V((-0.13, 0.1, -0.08)), f.p(-0.06, 0.1, -0.3), f.p(0, 0.01, -0.2)]
    pc = m.tube(hose, 0.019, C('#c23a26'), 'chest', fuse=None, mat=PW, n=5, sub=2); hw = ({'tanks': 1}, {'tanks': 0.75, 'armR': 0.25}, {'armR': 0.9, 'tanks': 0.1}, {'armR': 0.55, 'foreR': 0.45}, {'foreR': 1}, {'foreR': 1})
    def along(v):                                                    # it is one hose: every ring shares its neighbours' bones
        i, k, _ = min(((i, max(0.0, min(1.0, (v - a).dot(b_ - a) / (b_ - a).length_squared)), 0) for i, (a, b_) in enumerate(zip(hose, hose[1:]))), key=lambda q: (v - hose[q[0]].lerp(hose[q[0] + 1], q[1])).length)
        return {b_: (1 - k) * hw[i].get(b_, 0) + k * hw[i + 1].get(b_, 0) for b_ in {**hw[i], **hw[i + 1]}}
    pc['w'] = [along(v) for v in pc['v']]
    m.bone('mug', mc, 'foreL')
    m.lathe([(0, -0.085), (0.062, -0.085), (0.07, -0.07), (0.072, 0.085), (0.062, 0.088), (0.058, 0.055), (0, 0.055)], CHALK, 'mug', base=mc, axis=(0, 0, 1), n=12, mat=PW, thr=50)
    m.lathe([(0.057, 0.0), (0, 0.004)], C('#3a1f12'), 'mug', base=mc + V((0, 0, 0.058)), axis=(0, 0, 1), n=10, mat=PW); m.lathe([(0.073, 0), (0.0745, 0.004), (0.0745, 0.03), (0.073, 0.034)], C('#b01420'), 'mug', base=mc + V((0, 0, -0.03)), axis=(0, 0, 1), n=12, mat=PW)
    # time card on a clip
    m.bone('card', Q(0.72, -0.34, 0.2), 'chest'); m.bx(Q(0.6, -0.35, 0.21), (0.1, 0.014, 0.15), CHALK, 'card', rot=(4, 0, 4), mat=M_, bevel=0.005)
    for k in range(4):
        m.bx(Q(0.6, -0.36, 0.21, 0.045 - 0.028 * k), (0.07, 0.008, 0.011), C('#b01420') if k == 0 else C('#4a4650'), 'card', rot=(4, 0, 4), mat=M_, bevel=0.0)

    # its length: 0.5 m as built. At rest it is a pilot flame 0.18 m long
    fl = lambda t, k=1.0, s_=0.62, L_=-0.13: {'mflame': T(0, 0, 0, 3 * sn(t * 5) * k, 4 * sn(t * 7) * k, 0, s_ * (1 + 0.05 * sn(t * 9))), 'mflame2': T(*(tipd * (0.022 * sn(t * 7, 0.2) + 0.012 * sn(t * 11) + L_))), 'msparks': T(0, 0, 0, *_eul(Matrix.Rotation(rad(360 * round(2 * k) * t), 3, tipd)), max(0.02, 0.15 * sn(t * 6) + 1.4 * (s_ - 0.62)))}
    draw = lambda s, L_, k: {'mflame': T(s=s), 'mflame2': T(*(tipd * L_)), 'msparks': T(s=k)}          # width, length added in metres, sparks
    # idle: takes a slow sip through the mask. It does not lift the mask
    def idle(t):
        sip = seg(t, 0.42, 0.52) * (1 - seg(t, 0.68, 0.8))
        return legs(m, merge({'body': T(0.008 * sn(t), 0, -0.035 + 0.009 * sn(t * 2)), 'chest': R(1.6 * sn(t * 2, 0.1), 0, 3 * sn(t)), 'head': R(5 * sip, 6 * sn(t, 0.2), 20 * (seg(t, 0.06, 0.14) - seg(t, 0.32, 0.4))), 'armL': R(-34 * sip, 0, 0), 'foreL': R(-34 * sip, 0, -14 * sip), 'mug': R(-22 * sip, 0, 0), 'foreR': R(-5 * sn(t * 2, 0.2), 0, 0), 'card': R(5 * sn(t * 2), 5 * sn(t, 0.3), 0), 'tanks': R(1.2 * sn(t * 2, 0.3), 0, 0)}, fl(t)))
    m.clip('idle', 3.0, idle, True)
    def reach(t, st=0.62, sc=0.249):
        """What to add to a swinging foot so that it leaves the floor and meets it again already going backwards at the speed of the floor."""
        k = ((t % 1.0) - sc) / (1 - sc)
        if k <= 0: return 0.0
        v = st / sc * (1 - sc); return v * (k * (1 - k) ** 2 - k * k * (1 - k))
    gait(m, dur=0.56, step=0.62, lift=0.24, stance=0.249, bob=0.05, crouch=0.075, sway=0.025, lean=13, roll=5, yaw=13, arm=34, fore=16, bend=10, armk=(0.45, 0.8), heel=9, toe=26, extra=lambda t: merge({'@L': T(0, reach(t), 0), '@R': T(0, reach(t + 0.5), 0), 'apron': R(-46 + 12 * sn(t * 2, 0.1), 6 * sn(t), 0), 'card': R(22 * sn(t * 2), 10 * sn(t), 0), 'tanks': R(3 * sn(t * 2, 0.25), 0, 3 * sn(t)), 'armL': R(-8, 0, 0), 'mug': R(-8 * sn(t * 2, 0.2), 0, 0)}, fl(t)))
    # the torch goes back over the shoulder, then the whole man goes in behind it
    WIND = {'body': T(0, 0.13, -0.07, -9, 0, -16), 'chest': R(-9, 0, -14), 'head': R(6, 0, 26), 'armL': R(-34, -18, 0), **draw(0.8, -0.05, 0.05), '@L': T(0, -0.1, 0.03), 'tanks': R(5, 0, 0)}
    HIT = {'body': T(0, -0.42, -0.14, 15, 0, 18), 'chest': R(12, 0, 22), 'head': R(-20, 0, -36), 'armR': R(-74, 0, -36), 'foreR': R(56, 0, 0), 'armL': R(34, -26, 0), **draw(1.1, 0.12, 0.6), 'tanks': R(-8, 0, 0), '@L': T(0, -0.52, 0), '@R': T(0, 0.02, 0, 40), 'card': R(-50, 0, 0), 'apron': R(-26, 0, 0)}
    RST = draw(0.62, -0.13, 0.05); REST = (r.el[-1] - r.sh[-1], r.hc[-1] - r.el[-1], f.d(0, 0, 1))
    dirs = lambda p: (lambda A, B_: (A @ REST[0], B_ @ REST[1], B_ @ REST[2]))(_wm(m, p, 'armR').to_3x3().normalized(), _wm(m, p, 'foreR').to_3x3().normalized())
    # the torch is held out beside his head where everybody can see it, and turned up until it is white; then the whole man goes in behind it
    UP_ = ((-0.86, -0.36, 0.12), (-0.42, -0.4, 0.82), (-0.12, 0.1, 0.99)); ARM = [(0, *dirs(RST), 'l'), (0.14, *UP_, 'o'), (0.31, (-0.88, -0.2, 0.2), (-0.42, -0.3, 0.86), (-0.12, 0.2, 0.97), 's'), (0.42, *dirs(HIT), 'I'), (0.67, *dirs(HIT), 'l'), (1, *dirs(RST), 's')]
    m.clip('attack', 0.62, lambda t: legs(m, aim(m, seq(t, [(0, RST), (0.08, {**draw(0.42, -0.17, 0.02)}, 's'), (0.28, WIND, 'o'), (0.34, {**WIND, **draw(1.15, 0.1, 0.35)}, 'i'), (0.42, HIT, 'I'), (0.47, {**HIT, **draw(1.18, 0.34, 3.0)}, 'o'), (0.61, {**HIT, **draw(1.12, 0.28, 2.4)}, 'l'), (0.67, {**HIT, **draw(0.62, -0.13, 0.1)}, 'o'), (1, RST)]), *aims(m, t, ARM), REST)), False)
    m.clip('cast', 1.0, lambda t: legs(m, merge({'body': T(0, 0.02, -0.02 + 0.012 * sn(t * 2), -4, 0, 0), 'chest': R(-6, 0, 6 * sn(t)), 'head': R(-10, 0, 5 * sn(t)), 'armR': R(-96 + 8 * sn(t), 14 + 10 * sn(t, 0.25), 0), 'foreR': R(-14 + 10 * sn(t, 0.25), 0, 0), 'armL': R(-50 + 5 * sn(t * 2), -26, 0), 'mug': R(0, 8 * sn(t * 2), 0), 'card': R(14 * sn(t * 2), 0, 0)}, fl(t, 2, 0.95, -0.02))), True)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, RST), (0.22, {'body': T(0, 0.1, -0.03, -10, 0, 10), 'chest': R(-10, 0, 8), 'head': R(-6, 6, 0), 'mask': T(0, -0.02, 0.06, -66, 0, 0), 'armL': R(-18, -30, 0), 'armR': R(30, 46, 0), 'foreR': R(34, 0, 0), 'mug': R(-34, 0, 0), 'card': R(40, 0, 0), **draw(0.5, -0.14, 0.2), '@R': T(0, 0.12, 0)}, 'o'), (1, RST)])), False)
    # death: knees first, the torch gutters, the mask swings up on nothing much, and the mug is set down unspilt
    z = Pc.z
    KNEEL = {'apron': R(-24, 0, 0), 'body': T(0, -0.02, -(z - 0.46), 6, 0, 4), 'chest': R(12, 0, 0), 'head': R(22, 0, 0), 'armR': R(24, 12, 0), 'foreR': R(30, 0, 0), 'armL': R(16, -8, 0), 'legL': R(-10, -8, 0), 'shinL': R(98, 0, 0), 'footL': R(30, 0, 0), 'legR': R(-10, 8, 0), 'shinR': R(98, 0, 0), 'footR': R(30, 0, 0), **draw(0.45, -0.14, 0.2)}
    END = {'body': T(0, -0.3, -(z - 0.365), 73, 0, 8), 'chest': R(-5, 0, 0), 'head': R(-14, 0, 34), 'mask': R(-26, 0, 0), 'armR': R(-65, 40, -20), 'foreR': R(38, 0, -20), 'armL': R(-111, -20, 0), 'foreL': R(62, 0, 0), 'legL': R(-10, -8, 0), 'shinL': R(-6, 0, 0), 'footL': R(80, 0, 0), 'legR': R(-12, 9, 0), 'shinR': R(-4, 0, 0), 'footR': R(80, 0, 0), **draw(0.02, 0, 0.1), 'tanks': R(-4, 0, 6)}
    # he goes down on his face with his shins still in the air; they drop a moment later and knock once. The mug gets away from him and rolls
    up_ = lambda a: {**END, 'shinL': R(-6 + a, 0, 0), 'shinR': R(-4 + a * 0.8, 0, 0)}
    MUG = [(0.52, (0.62, -0.98, 0.3), (30, 0, 20)), (0.64, (0.66, -1.34, 0.012), (90, 0, 25)), (0.7, (0.69, -1.44, 0.09), (120, 0, 40)), (0.76, (0.72, -1.52, 0.012), (90, 0, 55)), (0.9, (0.86, -1.62, 0.012), (90, 0, 78))]
    def dead(t):
        p = seq(t, [(0, RST), (0.1, {'body': T(0, 0.06, 0, -8, 0, 0), 'chest': R(-10, 0, 0), 'head': R(-16, 0, 0), **draw(0.9, -0.05, 0.8)}, 'o'), (0.36, KNEEL, 'I'), (0.45, KNEEL), (0.68, up_(60), 'I'), (0.78, up_(0), 'I'), (0.84, up_(9), 'o'), (0.9, END, 'i'), (1, END)])
        if t <= 0.5: return p
        i = max(k for k in range(len(MUG)) if t >= MUG[k][0] or k == 0); a, b2 = MUG[i], MUG[min(i + 1, len(MUG) - 1)]; k = s01(t, a[0], b2[0]) if b2[0] > a[0] else 0.0
        return put(m, p, 'mug', V(a[1]).lerp(V(b2[1]), k), [x + (y - x) * k for x, y in zip(a[2], b2[2])], seg(t, 0.5, 0.6))
    m.clip('death', 1.3, dead, False)
