"""The packs of the Bone Pantry (see monsters.py; kit monlib_b.py, the ghost on monlib_a.py): Shelf-Stocker Skeleton,
Pantry Ghoul, Ectoplasm Spill, Marrow Hound. One family: old bone, tins and price tags, and the violet soul light."""
import math, random
from monlib_b import *
import monlib_a as A
from mon_things import fall_apart

VIO = C('#9a3cff'); VIOL = C('#cf74ff'); STL = C('#c3cad2'); STLD = C('#7d8791'); TWINE = C('#efe6d2'); TWR = C('#c8372c')
RED2 = C('#d23a24'); TEAL = C('#1f8f8a'); YEL = C('#f2b21c'); CREAM = C('#f3e7c6'); GRN = C('#4f9a3a'); BLU = C('#2f62b8')
B_, FE, PA, TI, CL = 'srfw_bone', 'srfw_iron', 'srfw_paper', 'srfw_timber', 'srfw_cloth'


def tin(m, c, r, h, col, bone, ax=(0, 0, 1), badge=CREAM, n=10, face=(0, -1, 0), top=True):
    """A tin of something: rolled rims, a wrapped label with a pale band and a blob on the front. c = the foot of it."""
    c, ax = V(c), V(ax).normalized(); e = r * 0.09
    prof = [(0, 0), (r * 0.94, 0), (r * 1.03, e), (r * 0.95, e * 2.2), (r * 0.95, h - e * 2.2), (r * 1.03, h - e), (r * 0.94, h), (r * 0.86, h - e * 1.4), (0, h - e * 1.4)]
    m.lathe(prof if top else prof[:-2], STL, bone, base=c, axis=ax, n=n, mat=FE, thr=62)
    m.lathe([(r * 0.94, h * 0.16), (r * 1.01, h * 0.17), (r * 1.01, h * 0.84), (r * 0.94, h * 0.85)], col, bone, base=c, axis=ax, n=n, mat=PA, thr=45)
    if badge is None:                                                # the ones behind the ribs do without
        return
    m.lathe([(r * 0.98, h * 0.36), (r * 1.04, h * 0.37), (r * 1.04, h * 0.64), (r * 0.98, h * 0.65)], badge, bone, base=c, axis=ax, n=n, mat=PA, thr=45)
    f = V(face) - ax * V(face).dot(ax)
    if f.length > 0.1:
        f.normalize(); rivet(m, c + ax * h * 0.5 + f * r * 1.02, f, r * 0.34, dark(col, 0.8), bone, mat=PA, h=0.25, k=7)


def lash(m, p, ax, r, bone, n=2, col=TWINE, th=0.013):
    """Butcher's twine wound round a joint, with a bow's worth of loose ends."""
    ax = V(ax).normalized()
    for i in range(n):
        m.torus(V(p) + ax * (i - (n - 1) / 2) * th * 2.1, r, th, col if i % 2 == 0 else TWR, bone, rot=_align(ax), mat=CL, n=8, m=4)
    s = ax.orthogonal().normalized(); q = V(p) + s * r
    for k in (-1, 1):
        d = (s * 0.7 + ax.cross(s) * k).normalized(); m.cone(q, q + d * r * 1.5 - V((0, 0, r * 0.6)), th * 0.8, th * 0.5, col, bone, n=3, mat=CL)


def skullpaint(m, g, c, r, sx, sy, sz, DK):
    for s_ in (1, -1):
        m.sculpt(g, s_bulge(c + V((s_ * sx, sy, sz)), r, -r[0] * 1.6)); m.paint(c + V((s_ * sx, sy + r[1] * 0.45, sz)), tuple(x * 1.18 for x in r), DK, 1.0, 0.74, 0.0, group=g)


# ------------------------------------------------------------------ mon_pantry_skeleton
# He was told to fill the shelves, so he became one. A plank for shoulders with the price strip still on it, tins
# between the ribs, a jar of soul where the heart was, a lid for a shield and a can opener nobody should own.

@model('mon_pantry_skeleton', tris=8900, size=1.9)
def mon_pantry_skeleton(m):
    b(m)
    BN = C('#c69d5a'); BND = C('#5e3f24'); DK = C('#1a1018')
    m.alias = {CL: PA, 'srfw_canvas': PA}; m.dirt = (C('#5c4c36'), 0.4, 0.55); m.cavity = 0.5
    r = skeleton(m, H=1.84, hip=0.47, hunch=16, y0=0.07, sh_w=0.31, hip_w=0.12, stance=1.7, knee=0.09, neck=0.06, head_r=0.21, head_fwd=0.17, ua=0.32, fa=0.31, hand=0.11,
                 armR=dict(spread=30, swing=8, elbow=88, twist=22), armL=dict(spread=30, swing=26, elbow=74, twist=-30), turn=14)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc
    # ---- skull: long, lantern-jawed, one socket bigger than the other
    m.bone('jaw', Hc + V((0, 0.02, -0.09)), 'head')
    g = m.group('skull', voxel=0.011, tris=1150, smooth=4, cavity=0.55)
    m.ell(Hc + V((0, 0.03, 0.05)), (0.17, 0.195, 0.165), BN, 'head', fuse=g, mat=B_)
    m.ell(Hc + V((0, -0.115, -0.06)), (0.105, 0.085, 0.095), BN, 'head', fuse=g, mat=B_)
    for sx in (1, -1):
        m.cap(Hc + V((sx * 0.025, -0.155, 0.075 + 0.012 * sx)), Hc + V((sx * 0.135, -0.11, 0.115 - 0.02 * sx)), 0.034, 0.028, BN, 'head', fuse=g, mat=B_)
        m.cap(Hc + V((sx * 0.06, -0.15, -0.05)), Hc + V((sx * 0.165, -0.03, -0.03)), 0.034, 0.026, BN, 'head', fuse=g, mat=B_)
    skullpaint(m, g, Hc, (0.056, 0.075, 0.056), 0.076, -0.165, 0.022, DK)
    m.sculpt(g, s_bulge(Hc + V((0, -0.2, -0.045)), (0.022, 0.05, 0.032), -0.05)); m.paint(Hc + V((0, -0.19, -0.045)), (0.03, 0.05, 0.042), DK, 1.0, 0.6, 0.0, group=g)
    m.sculpt(g, s_groove([Hc + V((-0.1, -0.1, 0.13)), Hc + V((-0.14, -0.03, 0.12)), Hc + V((-0.12, 0.04, 0.17))], 0.009, 0.016)); m.sculpt(g, s_lumps(9, 0.006))
    m.paint(Hc + V((0, 0.1, -0.1)), (0.24, 0.2, 0.1), BND, 0.8, group=g)
    g = m.group('jawb', voxel=0.011, tris=300)
    m.tube([Hc + V((-0.13, 0.0, -0.085)), Hc + V((-0.11, -0.1, -0.185)), Hc + V((0, -0.185, -0.215)), Hc + V((0.11, -0.1, -0.185)), Hc + V((0.13, 0.0, -0.085))], [0.028, 0.034, 0.048, 0.034, 0.028], BN, 'jaw', fuse=g, mat=B_, n=8)
    for i in range(6):
        x = -0.07 + 0.028 * i; y = -0.185 + 3.5 * x * x
        if i != 4:
            m.bx(Hc + V((x, y, -0.128)), (0.025, 0.022, 0.045), light(BN, 0.4), 'head', mat=B_, bevel=0.006)
        if i != 1:
            m.bx(Hc + V((x, y + 0.008, -0.178 + 0.01 * (i % 2))), (0.024, 0.022, 0.04), light(BN, 0.32), 'jaw', mat=B_, bevel=0.006)
    m.bone('eyes', Hc + V((0, -0.08, 0.022)), 'head')
    for sx, rr in ((1, 0.042), (-1, 0.03)):
        m.ball(Hc + V((sx * 0.076, -0.115, 0.022)), rr, VIOL, 'eyes', mat='glow', sub=1)
    # ---- the hat: a tin of beans, opened badly, its lid still on by a thread
    Rh = Euler((rad(-16), rad(11), 0)).to_matrix(); ax = Rh @ V((0, 0, 1)); h0 = Hc + V((-0.02, 0.05, 0.165)); hr, hh = 0.142, 0.2
    m.lathe([(0, 0), (hr * 0.95, 0), (hr * 1.04, 0.014), (hr * 0.97, 0.03), (hr * 0.97, hh - 0.03), (hr * 1.04, hh - 0.012), (hr * 0.98, hh), (hr * 0.88, hh - 0.012), (hr * 0.86, hh * 0.72), (0, hh * 0.72)], STL, 'head', base=h0, axis=ax, n=14, mat=FE, thr=45)
    m.lathe([(hr * 0.96, 0.034), (hr * 1.02, 0.036), (hr * 1.02, hh - 0.036), (hr * 0.96, hh - 0.034)], RED2, 'head', base=h0, axis=ax, n=14, mat=PA, thr=45)
    m.lathe([(hr * 0.99, 0.075), (hr * 1.05, 0.077), (hr * 1.05, 0.128), (hr * 0.99, 0.13)], CREAM, 'head', base=h0, axis=ax, n=14, mat=PA, thr=45)
    f = Rh @ V((0, -1, 0)); rivet(m, h0 + ax * 0.102 + f * hr * 1.02, f, 0.05, GRN, 'head', mat=PA, h=0.25, k=8)
    rnd = random.Random(3)
    for i in range(9):
        a, q = rnd.uniform(0, math.tau), rnd.uniform(0.02, 0.095); rivet(m, h0 + Rh @ V((q * math.cos(a), q * math.sin(a), hh * 0.73)), ax + V((rnd.uniform(-0.3, 0.3), rnd.uniform(-0.3, 0.3), 0)), 0.034, C('#d8601c'), 'head', mat=B_, h=0.9, k=6)
    hinge = h0 + Rh @ V((0.02, hr * 0.98, hh)); m.bone('lid', hinge, 'head')
    La = (Rh @ Euler((rad(-68), 0, 0)).to_matrix()); q = lambda x, y, z: hinge + La @ V((x, y, z))
    m.fin([q(hr * 0.98 * (1 + (0.09 if i % 2 else -0.05)) * math.cos(math.tau * i / 26), -hr * 0.95 + hr * 0.98 * (1 + (0.09 if i % 2 else -0.05)) * math.sin(math.tau * i / 26), 0) for i in range(26)], 0.01, STL, 'lid', mat=FE)
    m.torus(q(0, -hr * 0.95, 0), hr * 0.62, 0.008, STLD, 'lid', rot=La.to_4x4(), mat=FE, n=14, m=4)
    # ---- spine
    def vert(p, d, s, bone):
        m.lathe([(0.0, -0.028), (0.045, -0.024), (0.034, 0.0), (0.045, 0.024), (0, 0.028)], BN, bone, base=p, axis=d, n=6, mat=B_, scale=(s, s, s), thr=75)
        m.bx(p + V((0, 0.055 * s, -0.005)), (0.028 * s, 0.075 * s, 0.03 * s), BN, bone, rot=(-20, 0, 0), mat=B_, bevel=0.0)
    for i in range(7):
        k = 0.03 + i * 0.13; vert(Q(k, 0.075 + 0.02 * math.sin(k * 5)), r.u, 1.25 - 0.05 * i, 'body' if k < 0.42 else 'chest')
    vert(S.lerp(Hc, 0.4) + V((0, 0.03, -0.01)), (0, -0.6, 1), 0.95, 'chest'); vert(S.lerp(Hc, 0.75) + V((0, 0.03, -0.02)), (0, -0.6, 1), 0.85, 'head')
    # ---- the ribs are shelving: each pair bows out and stops at the front like a shelf guard, tins in between
    for k, w, dp in ((0.95, 0.2, 0.17), (0.74, 0.25, 0.215), (0.53, 0.25, 0.215), (0.34, 0.215, 0.18)):
        o = Q(k, 0.07)
        for sx in (1, -1):
            m.tube([o + V((sx * 0.03, 0.03, 0.01)), o + V((sx * w * 0.85, 0.05, 0.02)), o + V((sx * w, -dp * 0.45, -0.005)), o + V((sx * w * 0.86, -dp * 1.0, -0.02)), o + V((sx * w * 0.42, -dp * 1.3, -0.018))], [0.022, 0.027, 0.029, 0.027, 0.022], BN, 'chest', fuse=None, mat=B_, n=5, sub=1, thr=180)
            rivet(m, o + V((sx * w * 0.44, -dp * 1.28, -0.018)), (-sx, -0.4, 0), 0.03, light(BN, 0.15), 'chest', mat=B_, h=1.0, k=6)
    tins = ((0.36, ((-0.12, 0.066, 0.13, TEAL), (0.02, 0.066, 0.13, YEL), (0.145, 0.052, 0.11, RED2))), (0.565, ((-0.135, 0.062, 0.12, RED2), (0.14, 0.066, 0.13, GRN))), (0.785, ((-0.09, 0.052, 0.1, YEL), (0.08, 0.055, 0.1, BLU))))
    for k, row in tins:
        c = Q(k, -0.055); m.bx(c + V((0, 0.02, -0.006)), (0.4, 0.24, 0.012), BND, 'chest', rot=(6, 0, 0), mat=TI, bevel=0.0)
        for x, tr, th_, col in row:
            tin(m, c + V((x, -0.03 + 0.02 * math.sin(x * 40), 0.0)), tr, th_, col, 'chest', ax=(0.05 * math.sin(x * 60), -0.1, 1), n=7, badge=None)
    # the heart: a jar of soul with a pinch of light left in it
    m.bone('heart', Q(0.62, -0.09), 'chest'); c = Q(0.565, -0.085)
    m.lathe([(0, 0), (0.058, 0.0), (0.066, 0.02), (0.066, 0.1), (0.05, 0.125), (0, 0.125)], VIO, 'heart', base=c, axis=(0, -0.1, 1), n=9, mat='glow', thr=60)
    m.lathe([(0, 0.12), (0.056, 0.12), (0.056, 0.155), (0, 0.155)], C('#c89a3c'), 'heart', base=c, axis=(0, -0.1, 1), n=9, mat=FE, thr=40)
    # ---- pelvis, limbs, collarbones
    g = m.group('bones', voxel=0.013, tris=1150)
    for sx in (1, -1):
        nm = r.side(sx)
        m.tube([Pc + V((sx * 0.03, 0.06, 0.02)), Pc + V((sx * 0.13, 0.06, 0.08)), Pc + V((sx * 0.18, -0.02, 0.04)), Pc + V((sx * 0.1, -0.09, -0.05)), Pc + V((0, -0.1, -0.06))], [0.04, 0.045, 0.047, 0.04, 0.035], BN, 'body', fuse=g, mat=B_, n=8)
        m.tube([S + V((0, -0.05, 0.0)), S + V((sx * 0.16, -0.07, 0.0)), r.sh[sx]], [0.025, 0.027, 0.036], BN, 'chest', fuse=g, mat=B_, n=7)
        for a, b_, bn, ra, rk in ((r.sh[sx], r.el[sx], 'arm' + nm, 0.034, 0.056), (r.el[sx], r.wr[sx], 'fore' + nm, 0.03, 0.047), (r.hj[sx], r.kn[sx], 'leg' + nm, 0.042, 0.068), (r.kn[sx], r.an[sx], 'shin' + nm, 0.036, 0.057)):
            m.tube([a, a.lerp(b_, 0.18), a.lerp(b_, 0.5), a.lerp(b_, 0.82), b_], [rk, ra * 1.15, ra * 0.92, ra * 1.1, rk], BN, bn, fuse=g, mat=B_, n=8)
        m.ell(r.kn[sx] + V((0, -0.045, 0.0)), (0.045, 0.03, 0.05), BN, 'shin' + nm, fuse=g, mat=B_, sub=1)
        an = r.an[sx]; D = Matrix.Rotation(rad(sx * r.turn), 3, 'Z'); q = lambda x, y, z, An=an, D=D: V((An.x, An.y, 0)) + D @ V((x, y, z))
        m.ell(q(0, 0.03, 0.05), (0.05, 0.065, 0.05), BN, 'foot' + nm, fuse=g, mat=B_, sub=1)
        for i in range(4):
            x = -0.06 + 0.04 * i; m.tube([q(x * 0.5, 0.0, 0.07), q(x, -0.1, 0.055), q(x * 1.3, -0.2 + 0.4 * abs(x), 0.024)], [0.028, 0.022, 0.026], BN, 'foot' + nm, fuse=g, mat=B_, n=6, sub=2)
        fist(m, r.hc[sx], (0.1 * sx, -0.25, 1) if sx < 0 else (1, 0.2, 0.1), (0, -1, 0.1), 0.082, BN, 'fore' + nm, group=g, mat=B_, thumb=-sx)
    lash(m, r.kn[1] - V((0, 0, 0.09)), r.kn[1] - r.an[1], 0.05, 'shinL', n=3); lash(m, r.el[-1] + r.d2[-1] * 0.12, r.d2[-1], 0.042, 'foreR', n=2)
    # ---- the plank he carries for shoulders
    so = S + V((0, 0.1, 0.075)); m.bone('shelf', so, 'chest'); F = Fr(so, (4, -3, 0)); W = 1.12
    m.bx(F.p(0, 0, 0), (W, 0.27, 0.042), C('#a87444'), 'shelf', rot=F.R.to_4x4(), mat=TI, bevel=0.01, seg=4, warp=0.004, ends=1.35)
    m.bx(F.p(0, -0.142, 0.004), (W - 0.03, 0.016, 0.066), CREAM, 'shelf', rot=F.R.to_4x4(), mat=PA, bevel=0.004)
    for i, x in enumerate((-0.44, -0.29, 0.27, 0.42)):
        m.bx(F.p(x, -0.153, 0.004), (0.1, 0.01, 0.05), YEL if i % 2 else RED2, 'shelf', rot=F.R.to_4x4(), mat=PA, bevel=0.0); m.bx(F.p(x - 0.01, -0.16, 0.004), (0.05, 0.006, 0.018), DK if i % 2 else CREAM, 'shelf', rot=F.R.to_4x4(), mat=PA, bevel=0.0)
    for sx in (1, -1):
        a, e = F.p(sx * 0.3, 0.0, -0.02), Q(0.62, 0.1, sx * 0.08); m.cone(a, e, 0.014, 0.014, STLD, 'chest', n=5, mat=FE)
    for i, (x, y, tr, th_, col, bn) in enumerate(((0.33, 0.0, 0.085, 0.19, TEAL, 'can1'), (0.49, -0.02, 0.06, 0.13, YEL, 'can2'), (-0.3, 0.02, 0.07, 0.15, BLU, 'can3'), (-0.46, 0.0, 0.075, 0.17, RED2, 'can4'))):
        p = F.p(x, y, 0.021); m.bone(bn, p, 'shelf'); tin(m, p, tr, th_, col, bn, ax=F.d(0.03 * (-1) ** i, 0.02, 1), n=9)
    p = F.p(0.33, 0.0, 0.215); tin(m, p, 0.06, 0.12, RED2, 'can1', ax=F.d(-0.08, 0.05, 1), badge=YEL, n=9)
    # ---- clip-on bow tie: company policy
    p = Q(0.99, -0.16)
    for sx in (1, -1):
        m.fin([p + V((0, 0, 0.012)), p + V((sx * 0.085, -0.005, 0.045)), p + V((sx * 0.095, -0.005, -0.04)), p + V((0, 0, -0.014))][::sx], 0.022, TEAL, 'chest', mat=CL)
    m.ball(p + V((0, -0.012, 0)), 0.022, dark(TEAL, 0.6), 'chest', mat=CL, sub=1)
    # ---- tags on his bones: thigh, elbow, and one on the toe
    for nm, p, par, s in (('tag1', r.el[1] + r.d2[1] * 0.02 + V((0.03, -0.03, -0.03)), 'foreL', 1.25), ('tag2', r.hj[-1].lerp(r.kn[-1], 0.35) + V((-0.05, -0.02, 0)), 'legR', 1.4), ('tag3', V((r.an[1].x + 0.03, r.an[1].y - 0.21, 0.09)), 'footL', 0.9)):
        m.bone(nm, p, par); tagcard(m, p, nm, (0, -0.35, -1) if nm != 'tag3' else (0.25, -1, -0.12), side=(1, 0.2, 0), s=s)
    # ---- the can opener
    f = Fr(r.hc[-1], (20, 0, -30)); fr = f.R.to_4x4(); ST2 = light(STL, 0.2)
    for x, l0 in ((-0.026, -0.24), (0.026, -0.2)):
        m.bx(f.p(x, 0, 0.17), (0.028, 0.026, 0.74), STL, 'foreR', rot=fr, mat=FE, bevel=0.007)
        m.tube([f.p(x * 1.9, 0, l0), f.p(x * 1.3, 0, -0.08), f.p(x, 0, 0.12)], [0.03, 0.032, 0.028], TEAL, 'foreR', fuse=None, mat=PA, n=7, sub=2)
    m.fin([f.p(x, -0.02, z) for x, z in ((-0.075, 0.44), (0.07, 0.44), (0.1, 0.56), (0.075, 0.7), (-0.06, 0.72), (-0.1, 0.6))], 0.036, STLD, 'foreR', mat=FE)
    # the hook: one curved beak of steel, bright along its edge
    m.fin([f.p(x, -0.005, z) for x, z in ((0.05, 0.68), (0.2, 0.74), (0.33, 0.68), (0.4, 0.53), (0.385, 0.42), (0.3, 0.54), (0.2, 0.6), (0.08, 0.58))], 0.034, ST2, 'foreR', mat=FE)
    wc = f.p(-0.12, -0.045, 0.6); m.bone('wheel', wc, 'foreR')
    m.lathe([(0, -0.012), (0.12, -0.012), (0.165, 0.0), (0.12, 0.012), (0.055, 0.012), (0.045, 0.03), (0, 0.03)], ST2, 'wheel', base=wc, axis=f.d(0, -1, 0), n=16, mat=FE, thr=25)
    cog(m, wc + f.d(0, 0.03, 0), f.d(0, 1, 0), 0.115, 10, 0.03, C('#b08a3a'), 'wheel', mat=FE, hub=False)
    m.bx(wc + f.d(0, -0.05, 0), (0.2, 0.02, 0.05), C('#b08a3a'), 'wheel', rot=(f.R @ Euler((0, rad(30), 0)).to_matrix()).to_4x4(), mat=FE, bevel=0.008)
    # ---- the shield: the lid of a catering tin, prised off, pull-ring for a boss
    c = r.hc[1] + V((0.06, -0.1, 0.03)); out = V((0.5, -0.9, 0.12)).normalized(); m.bone('shield', c, 'foreL'); Fz = frame_zy(out, (0, 0, 1)); Rr = 0.3
    m.fin([c + Fz @ V((Rr * (1.05 if i % 2 else 0.95) * math.cos(math.tau * i / 32), Rr * (1.05 if i % 2 else 0.95) * math.sin(math.tau * i / 32), 0)) for i in range(32)], 0.014, STLD, 'shield', mat=FE)
    m.lathe([(Rr * 0.94, 0.0), (Rr * 0.88, 0.03), (Rr * 0.8, 0.012), (Rr * 0.6, 0.012), (Rr * 0.55, 0.026), (Rr * 0.5, 0.012), (0, 0.016)], STL, 'shield', base=c, axis=out, n=20, mat=FE, thr=40)
    m.torus(c + out * 0.035 + Fz @ V((0, -0.05, 0)), 0.06, 0.014, light(STL, 0.3), 'shield', rot=Fz.to_4x4(), mat=FE, n=12, m=5); m.bx(c + out * 0.03 + Fz @ V((0, 0.05, 0)), (0.05, 0.11, 0.022), light(STL, 0.3), 'shield', rot=Fz.to_4x4(), mat=FE, bevel=0.008)

    # ---- moves
    CANS = ('can1', 'can2', 'can3', 'can4')

    def rattle(t, k, n=2):
        return {c_: T(0, 0, k * 0.022 * abs(math.sin(math.pi * (t * n + i * 0.23))), 5 * k * math.sin(math.tau * (t * n + i * 0.3)), 4 * k * math.sin(math.tau * (t * n + i * 0.17)), 0) for i, c_ in enumerate(CANS)}
    m.clip('idle', 2.6, lambda t: legs(m, {
        'body': T(0.02 * sn(t), 0, -0.012 + 0.008 * sn(t * 2), 0, 2 * sn(t), 0), 'chest': R(2 * sn(t * 2, 0.1), 0, 5 * sn(t, 0.1)), 'shelf': R(0, 2.5 * sn(t, 0.3), 0), **rattle(t, 0.35 * bump(t, 0.52, 0.6, 0.75), 6),
        'head': R(2 * sn(t * 2, 0.2), 12 * sn(t, 0.2), 14 * sn(t, 0.05) - 30 * bump(t, 0.55, 0.65, 0.85)), 'jaw': R(4 + 14 * max(0, math.sin(math.tau * t * 7)) * bump(t, 0.5, 0.62, 0.74), 0, 0), 'lid': R(4 * sn(t * 2, 0.4) - 14 * bump(t, 0.54, 0.62, 0.8), 0, 0),
        'armR': R(3 * sn(t * 2, 0.2), 0, 0), 'foreR': R(-5 * sn(t * 2, 0.3), 0, 0), 'armL': R(3 * sn(t * 2, 0.35), 0, 0), 'wheel': spin(m, 'wheel', f.d(0, -1, 0), 360 * seg(t, 0.55, 0.8)), 'heart': P(s=1 + 0.07 * sn(t * 2)),
        'tag1': R(9 * sn(t * 2), 7 * sn(t, 0.3), 0), 'tag2': R(7 * sn(t * 2, 0.2), 5 * sn(t, 0.1), 0)}), True)
    gait(m, dur=0.62, step=0.92, lift=0.2, stance=0.5, bob=0.05, crouch=0.05, sway=0.025, lean=8, roll=6, yaw=9, arm=22, fore=12, bend=2, armk=(0.4, 0.9), extra=lambda t: {
        'jaw': R(8 + 8 * sn(t * 2, 0.4), 0, 0), 'head': R(5 * sn(t * 2, 0.4), 6 * sn(t, 0.3), 0), 'lid': R(-16 + 16 * sn(t * 2, 0.3), 0, 0), 'shelf': R(3 * sn(t * 2, 0.2), 5 * sn(t, 0.35), 0), **rattle(t, 1.0),
        'tag1': R(26 * sn(t * 2), 0, 0), 'tag2': R(30 * sn(t * 2, 0.3), 0, 0), 'heart': P(s=1 + 0.1 * sn(t * 2))})
    WIND = {'body': T(0, 0.1, -0.04, -8, 0, 30), 'chest': R(-10, -8, 32), 'head': R(2, 0, -54), 'jaw': R(26, 0, 0), 'armR': R(-132, 34, 0), 'foreR': R(-34, 0, 0), 'armL': R(-34, 0, -20), 'lid': R(24, 0, 0), 'shelf': R(-6, 8, 0), '@L': T(0, -0.08, 0), 'tag1': R(30, 0, 0)}
    HIT = {'body': T(0, -0.28, -0.15, 18, 0, -26), 'chest': R(6, 4, -40), 'head': R(-14, 0, 42), 'jaw': R(0, 0, 0), 'armR': R(-26, -8, 22), 'foreR': R(26, 0, 0), 'armL': R(30, 24, 10), 'lid': R(-30, 0, 0), 'shelf': R(8, -8, 0), '@L': T(0, -0.4, 0), '@R': T(0, 0.02, 0, 32),
           'can1': T(0, -0.02, 0.03, 12), 'can2': T(0, 0, 0.05, 20), 'can3': T(0, 0, 0.04, 14), 'can4': T(0, 0, 0.05, 18), 'tag1': R(-50, 0, 0)}

    def attack(t):
        p = seq(t, [(0, {}), (0.27, WIND, 'o'), (0.42, HIT, 'I'), (0.56, {**HIT, 'jaw': R(22, 0, 0), 'lid': R(8, 0, 0), 'can1': T(), 'can2': T(), 'can3': T(), 'can4': T()}, 'o'), (1, {})])
        p['wheel'] = spin(m, 'wheel', f.d(0, -1, 0), 1080 * seg(t, 0.12, 0.7)); return legs(m, p)
    m.clip('attack', 0.64, attack, False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.22, {'body': T(0, 0.13, -0.04, -14, 0, 12), 'chest': R(-14, 0, 12), 'head': T(0, 0.05, 0.05, -34, 12, 20), 'jaw': R(40, 0, 0), 'lid': R(-40, 0, 0), 'armR': R(-30, 24, 0), 'armL': R(-24, -20, 0), 'shelf': T(0, 0, 0.03, -8, 7, 0),
        'can1': T(0, 0, 0.09, 10, 8, 0), 'can2': T(0, 0, 0.12, -10, 12, 0), 'can3': T(0, 0, 0.1, 8, -10, 0), 'can4': T(0, 0, 0.11, -12, -8, 0), '@R': T(0, 0.12, 0)}, 'o'), (0.6, {'head': T(0, 0, 0, 10, 0, -6), 'jaw': R(4, 0, 0)}), (1, {})])), False)
    # death: stock-take. He lets go of everything; the plank drops, the tins roll, the skull lands last in its hat
    g90 = {'can1': ((0.62, -0.3, 0.09), (90, 0, 50), 0.12), 'can2': ((0.8, 0.12, 0.065), (90, 0, 120), 0.1), 'can3': ((-0.62, -0.42, 0.075), (90, 0, -40), 0.14), 'can4': ((-0.78, 0.16, 0.0), (0, 0, 30), 0.12)}
    fall_apart(m, {'body': ((0.0, 0.1, 0.1), (74, 0, 24), 0.12), 'chest': ((0.03, -0.02, 0.24), (78, 8, -16), 0.1), 'legL': ((0.3, 0.05, 0.07), (82, 0, 60), 0.0), 'shinL': ((0.26, -0.2, 0.07), (86, 0, -50), 0.02),
                   'legR': ((-0.28, 0.12, 0.07), (88, 0, -70), 0.0), 'shinR': ((-0.2, -0.26, 0.07), (84, 0, 24), 0.03), 'armR': ((-0.4, -0.12, 0.09), (30, 80, 0), 0.05), 'armL': ((0.42, -0.1, 0.14), (40, -70, 0), 0.08),
                   'shelf': ((0.0, 0.42, 0.05), (-4, 2, 8), 0.02), **g90, 'head': ((0.04, -0.34, 0.24), (8, 14, -20), 0.3)}, dur=1.3,
               extra=lambda t: {'eyes': P(s=1 - 0.97 * seg(t, 0.72, 0.95)), 'heart': P(s=1 - 0.75 * seg(t, 0.55, 1.0)), 'jaw': R(26 * bump(t, 0.05, 0.2, 0.7) + 8 * seg(t, 0.8, 0.9), 0, 0), 'lid': R(-70 * bump(t, 0.7, 0.85, 1.0), 0, 0)})


# ------------------------------------------------------------------ mon_pantry_ghoul
# Kept in the back, wrapped and trussed like a rolled roast. Unwrapped itself most of the way. Arms down to the
# floor, an apron of butcher's paper, and a jaw on two bits of string that opens until you can see the light inside.

@model('mon_pantry_ghoul', tris=8900, size=1.7)
def mon_pantry_ghoul(m):
    b(m)
    SK = C('#8a6880'); SKD = C('#38223c'); PALE = C('#c7a6a4'); PAP = C('#dcae7c'); PAPD = C('#a97a4e'); TOOTH = C('#ecdfae'); NAIL = C('#2a2028'); MAW = C('#3c0f24')
    M_ = 'srfw_skin'; m.alias = {'srfw_canvas': PA, CL: PA, 'srfw_fur': PA}
    m.dirt = (C('#4a3a3c'), 0.35, 0.5); m.cavity = 0.46
    r = skeleton(m, H=1.62, hip=0.4, hunch=43, y0=0.24, sh_w=0.33, hip_w=0.14, stance=1.75, knee=0.17, neck=-0.1, head_r=0.22, head_fwd=0.26, ua=0.53, fa=0.54, hand=0.14,
                 armR=dict(spread=34, swing=20, elbow=22, twist=10), armL=dict(spread=26, swing=34, elbow=10, twist=0), turn=20)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc
    jh = Hc + V((0, -0.03, -0.05)); m.bone('jaw', jh, 'head'); m.bone('ton1', jh + V((0, -0.12, -0.08)), 'jaw'); m.bone('ton2', jh + V((0, -0.34, -0.09)), 'ton1')
    g = m.group('skin', voxel=0.0145, tris=3100, smooth=4)
    # the hump: one big rolled joint from hip to neck
    m.tube([Q(-0.02, 0.05), Q(0.3, 0.09, 0, 0.03), Q(0.65, 0.08, 0, 0.07), Q(0.98, 0.02, 0, 0.03)], [0.19, 0.24, 0.3, 0.2], SK, fuse=g, mat=M_, n=12, bones=['body', 'body', 'chest', 'chest'])
    m.ell(Q(0.5, -0.12, 0, -0.1), (0.2, 0.2, 0.16), PALE, 'chest', fuse=g, mat=M_)
    m.tube([Q(0.9, 0.0), S.lerp(Hc, 0.5) + V((0, 0.02, 0.02)), Hc + V((0, 0.08, 0.0))], [0.16, 0.12, 0.13], SK, 'chest', fuse=g, mat=M_, n=10)
    # head: a long bald egg with no chin of its own, because the jaw left
    m.ell(Hc + V((0, 0.03, 0.09)), (0.165, 0.215, 0.165), SK, 'head', rot=(-18, 0, 0), fuse=g, mat=M_, sub=3)
    m.ell(Hc + V((0, -0.17, 0.035)), (0.125, 0.12, 0.075), SK, 'head', fuse=g, mat=M_)
    m.cap(Hc + V((-0.115, -0.14, 0.125)), Hc + V((0.115, -0.14, 0.125)), 0.04, 0.04, SK, 'head', fuse=g, mat=M_)
    for sx in (1, -1):
        m.tube([Hc + V((sx * 0.14, 0.04, 0.08)), Hc + V((sx * 0.25, 0.1, 0.16)), Hc + V((sx * 0.3, 0.2, 0.2 + 0.05 * sx))], [0.05, 0.045, 0.012], SK, 'head', fuse=g, mat=M_, n=7)
        nm = r.side(sx); sh, el, wr, d1, d2 = r.sh[sx], r.el[sx], r.wr[sx], r.d1[sx], r.d2[sx]
        m.ell(sh, (0.135, 0.13, 0.13), SK, 'arm' + nm, fuse=g, mat=M_)
        m.tube([sh, sh.lerp(el, 0.45), el], [0.105, 0.082, 0.066], SK, 'arm' + nm, fuse=g, mat=M_, n=9)
        m.ell(el + V((sx * 0.02, 0.045, 0)), (0.055, 0.06, 0.06), PALE, 'fore' + nm, fuse=g, mat=M_, sub=1)
        m.tube([el, el.lerp(wr, 0.35), wr], [0.066, 0.082, 0.052], SK, 'fore' + nm, fuse=g, mat=M_, n=9)
        hc = r.hc[sx]; F = Fr(hc, frame_zy(d2 + V((0, -0.25, 0)), (0, -1, 0)).to_4x4())
        m.ell(hc, (0.095, 0.055, 0.1), SKD, 'fore' + nm, rot=F.R.to_4x4(), fuse=g, mat=M_)
        for i, x in enumerate((-0.07, 0.0, 0.07)):
            p0, p1, p2 = F.p(x, 0, 0.05), F.p(x * 1.7, 0.05, 0.15), F.p(x * 1.8, 0.045, 0.25)
            m.tube([p0, p1, p2], [0.034, 0.032, 0.022], SKD, 'fore' + nm, fuse=g, mat=M_, n=6, sub=2); m.cone(p2 - (p2 - p1) * 0.15, p2 + F.d(x * 0.2, -0.035, 0.1), 0.022, 0.002, NAIL, 'fore' + nm, n=5, mat=B_)
        p0, p1 = F.p(-sx * 0.08, -0.01, -0.03), F.p(-sx * 0.15, -0.08, 0.08); m.tube([p0, p0.lerp(p1, 0.6), p1], [0.036, 0.032, 0.022], SKD, 'fore' + nm, fuse=g, mat=M_, n=6, sub=2); m.cone(p1, p1 + F.d(0, -0.02, 0.08), 0.02, 0.002, NAIL, 'fore' + nm, n=5, mat=B_)
        hj, kn, an = r.hj[sx], r.kn[sx], r.an[sx]
        m.tube([hj, hj.lerp(kn, 0.5), kn], [0.125, 0.105, 0.075], SK, 'leg' + nm, fuse=g, mat=M_, n=9); m.tube([kn, kn.lerp(an, 0.4), an], [0.075, 0.078, 0.05], SK, 'shin' + nm, fuse=g, mat=M_, n=9)
        D = Matrix.Rotation(rad(sx * r.turn), 3, 'Z'); q = lambda x, y, z, An=an, D=D: V((An.x, An.y, 0)) + D @ V((x, y, z))
        m.ell(q(0, -0.03, 0.055), (0.075, 0.12, 0.056), SKD, 'foot' + nm, rot=(0, 0, sx * r.turn), fuse=g, mat=M_)
        for i in range(3):
            x = -0.065 + 0.065 * i; m.tube([q(x * 0.8, -0.1, 0.055), q(x * 1.2, -0.18, 0.05), q(x * 1.3, -0.24, 0.028)], [0.036, 0.034, 0.028], SKD, 'foot' + nm, fuse=g, mat=M_, n=6, sub=1)
            m.cone(q(x * 1.3, -0.25, 0.03), q(x * 1.35, -0.31, 0.014), 0.018, 0.003, NAIL, 'foot' + nm, n=4, mat=B_)
    # truss lines bite into the meat
    hoops = [(Q(k, 0.07, 0, 0.04), rr) for k, rr in ((0.14, 0.4), (0.37, 0.42), (0.6, 0.42), (0.82, 0.4))]
    for c, rr in hoops:
        m.sculpt(g, lambda P_, N_, c=np.array(c), u=np.array(r.u): -0.026 * np.exp(-(((P_ - c) @ u) / 0.024) ** 2) * (np.linalg.norm(P_ - c, axis=1) < 0.36))
    m.sculpt(g, s_ridge(6, 0.007, seed=3)); m.sculpt(g, s_wrinkle(Hc + V((0, -0.08, 0.2)), (0, 0.4, 1), 0.04, 0.009, 0.13, seed=4))
    m.paint(Q(0.6, 0.2, 0, 0.3), (0.34, 0.5, 0.26), C('#b06a72'), 0.55, 0.3, group=g)                                             # raw along the top
    m.paint(Hc + V((0, -0.16, 0.085)), (0.18, 0.09, 0.055), SKD, 0.9, group=g); m.paint(Hc + V((0, -0.2, -0.03)), (0.16, 0.14, 0.05), C('#6b2438'), 0.85, 0.4, 0.0, group=g)
    for sx in (1, -1):
        m.paint(r.wr[sx], 0.17, SKD, 0.8, 0.3, group=g); m.paint(r.an[sx], 0.16, SKD, 0.7, 0.3, group=g)
    # the butcher's chart, tattooed on: where to cut
    def dash(c, ax, r_, bone, n=9):
        ax = V(ax).normalized(); u_ = ax.orthogonal().normalized(); v_ = ax.cross(u_)

        def run(skins):
            for i in range(n):
                a = math.tau * i / n; d = u_ * math.cos(a) + v_ * math.sin(a); p, nn = skins['skin'].cast(V(c) + d * r_, -d, r_)[:2]
                m.bx(p + nn * 0.004, (0.05, 0.016, 0.014), C('#9c2036'), bone, rot=frame_zy(nn, ax).to_4x4(), mat=PA, bevel=0.0)
        m.later(run)
    for sx in (1, -1):
        nm = r.side(sx); dash(r.sh[sx].lerp(r.el[sx], 0.45), r.d1[sx], 0.2, 'arm' + nm); dash(r.el[sx].lerp(r.wr[sx], 0.3), r.d2[sx], 0.2, 'fore' + nm, 8)
        lash(m, r.wr[sx] - r.d2[sx] * 0.03, r.d2[sx], 0.066, 'fore' + nm, n=3 if sx > 0 else 1, th=0.016)
    # ---- the jaw: a scoop as long as the head, hung off it by strings of cheek
    J = lambda x, y, z: jh + Euler((rad(24), 0, 0)).to_matrix() @ V((x, y, z))
    g = m.group('jawm', voxel=0.0125, tris=620)
    m.tube([J(-0.135, 0.02, 0.0), J(-0.155, -0.14, -0.05), J(-0.1, -0.33, -0.065), J(0, -0.4, -0.07), J(0.1, -0.33, -0.065), J(0.155, -0.14, -0.05), J(0.135, 0.02, 0.0)], [0.045, 0.052, 0.055, 0.06, 0.055, 0.052, 0.045], SK, 'jaw', fuse=g, mat=M_, n=8)
    m.ell(J(0, -0.19, -0.095), (0.14, 0.21, 0.04), dark(SK, 0.8), 'jaw', rot=(24, 0, 0), fuse=g, mat=M_)
    m.paint(J(0, -0.18, -0.03), (0.125, 0.2, 0.055), MAW, 1.0, 0.7, 0.0, group=g); m.paint(J(0, -0.44, -0.1), (0.12, 0.1, 0.07), PALE, 0.6, group=g)
    # inside: a dark gullet that stretches with the jaw, and far down it, the light
    with m.weights(lambda p: {'head': 0.5, 'jaw': 0.5}):
        m.ell(Hc + V((0, -0.03, -0.075)), (0.125, 0.1, 0.085), MAW, 'jaw', fuse=None, mat=M_, sub=2)
    m.bone('gull', Hc + V((0, -0.06, -0.06)), 'head'); m.ell(Hc + V((0, -0.115, -0.065)), (0.055, 0.03, 0.042), VIO, 'gull', fuse=None, mat='glow', sub=2)
    for sx in (1, -1):
        for a, e, rr in ((Hc + V((sx * 0.125, -0.06, 0.02)), J(sx * 0.14, -0.06, -0.01), 0.026), (Hc + V((sx * 0.12, -0.14, 0.03)), J(sx * 0.15, -0.16, -0.03), 0.018), (Hc + V((sx * 0.13, 0.01, 0.0)), J(sx * 0.135, 0.02, 0.0), 0.034)):
            def wf(p, a=a, e=e):                                    # one string of cheek: skull at the top, jaw at the bottom, stretch between
                k = min(1, max(0, (V(p) - a).dot(e - a) / max(1e-6, (e - a).length_squared))); return {'head': 1 - k, 'jaw': k}
            with m.weights(wf):
                m.tube([a, a.lerp(e, 0.33), a.lerp(e, 0.67), e], [rr * 1.3, rr * 0.8, rr * 0.8, rr * 1.3], C('#a4566a'), 'jaw', fuse=None, mat=M_, n=6, sub=1)
    for x, h, rr in ((-0.12, 0.05, 0.02), (-0.075, 0.09, 0.024), (-0.025, 0.04, 0.02), (0.03, 0.075, 0.022), (0.08, 0.045, 0.02), (0.12, 0.1, 0.024)):
        p = Hc + V((x, -0.27 + 3.6 * x * x, -0.01)); m.cone(p, p + V((0, -0.012, -h)), rr, rr * 0.3, TOOTH, 'head', n=5, mat=B_)
    for x, h, rr in ((-0.13, 0.08, 0.024), (-0.07, 0.06, 0.023), (-0.015, 0.1, 0.025), (0.05, 0.05, 0.022), (0.1, 0.11, 0.026)):
        p = J(x, -0.39 + 4.6 * x * x, -0.03); m.cone(p, p + J(x * 0.3, -0.02, h) - jh, rr, rr * 0.3, TOOTH, 'jaw', n=5, mat=B_)
    m.tube([J(0, -0.08, -0.045), J(0.01, -0.22, -0.02), J(0.03, -0.37, 0.0), J(0.05, -0.48, -0.06), J(0.055, -0.53, -0.17)], [0.05, 0.056, 0.05, 0.042, 0.016], C('#c0506e'), fuse=None, mat=M_, n=7, sub=2, bones=['ton1', 'ton1', 'ton2', 'ton2', 'ton2'])
    # ---- eyes: two pinpricks a long way back
    for sx, rr, la, ld in ((1, 0.05, 16, 0.3), (-1, 0.038, -24, 0.36)):
        e = Hc + V((sx * 0.076, -0.2, 0.082)); dd = V((sx * 0.18, -1, 0.42)).normalized()
        eyeball(m, e, rr, dd, 'head', glow='#ffe23a', lid=SKD, lid_ang=la, lid_drop=ld, bag=0.2); rivet(m, e + dd * rr * 0.93, dd, rr * 0.3, C('#1c0c18'), 'head', mat=M_, h=0.4)
    # ---- butcher's twine round the hump, a knot at each crossing, a price label on the best cut
    for i, (c, rr) in enumerate(hoops):
        m.belt('skin', c, r.u, 0.034, TWINE if i % 2 == 0 else TWR, mat=PA, th=0.02, n=20, R=rr, a0=-28, a1=208, x=(1, 0, 0))
    nb = V((0, r.u.z, -r.u.y))                                       # straight out of the back

    def long_(skins):                                                # two runs down the back, laid where a ray meets the skin
        for sx in (-0.13, 0.13):
            m.strap('skin', [skins['skin'].cast(Q(k, 0, sx * (1.25 - 0.5 * k)) + nb * 0.7, -nb, 0.9)[0] for k in (0.0, 0.12, 0.25, 0.37, 0.48, 0.6, 0.71, 0.82, 0.92)], 0.03, TWINE, mat=PA, th=0.02, step=0.06)
    m.later(long_)
    m.patch('skin', Q(0.485, 0, 0.0) + nb * 0.25, nb, 0.2, 0.15, CREAM, mat=PA, up=r.u, th=0.05, res=(6, 4), roll=9, vc=lambda u, v: RED2 if v > 0.7 else C('#3a3040') if 0.2 < v < 0.4 and 0.15 < u < 0.7 else CREAM)
    m.bone('etag', Hc + V((0.285, 0.17, 0.2)), 'head'); tagcard(m, Hc + V((0.285, 0.17, 0.2)), 'etag', (0.3, -0.1, -1), side=(1, -0.6, 0), s=1.15, col=YEL, string=0.03)
    # ---- the paper apron: creased, stamped, taped, bloody at the hem
    m.bone('apron', Pc + V((0, -0.2, -0.02)), 'body'); rnd = random.Random(8); cre = {}

    def ap(u, v):
        x = (u - 0.5) * 2; j = cre.setdefault((round(u, 3), round(v, 3)), (rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
        if v < 0.4:
            k = v / 0.4; p = Q(0.76 - 0.68 * k) - V((0, r.u.z, -r.u.y)) * (0.33 + 0.07 * math.sin(k * 3.1) - 0.05 * k); w = 0.13 + 0.13 * k; return p + V((x * w, 0.07 * x * x, 0.012 * j[0]))
        k = (v - 0.4) / 0.6; p = Q(0.08) - V((0, r.u.z, -r.u.y)) * 0.28; w = 0.26 + 0.12 * k; rag = 0.05 * j[1] if v > 0.97 else 0
        return p + V((x * w, -0.02 - 0.06 * math.sin(k * 2.4) + 0.09 * x * x + 0.022 * j[0] + 0.03 * math.sin(x * 7) * k, -0.36 * k + 0.09 * x * x * (1 - k) + rag))

    def apc(u, v):
        x = (u - 0.5) * 2; c = mix(PAP, PAPD, 0.55 * abs(math.sin(u * 13 + v * 5)) + 0.2 * v)
        if v > 0.86: c = mix(c, C('#7c1c24'), 0.8)
        if (u - 0.68) ** 2 * 6 + (v - 0.68) ** 2 * 5 < 0.05: c = C('#b0202c')
        if (u - 0.68) ** 2 * 6 + (v - 0.68) ** 2 * 5 < 0.018: c = PAP
        return c
    m.sheet(ap, 10, 9, 0.014, PAP, mat=PA, back=0.6, thr=25, vc=apc, wfn=lambda u, v: {'chest': 1.0} if v < 0.12 else {'chest': 0.5, 'body': 0.5} if v < 0.3 else {'body': 1.0} if v < 0.5 else {'apron': 1.0})
    # the rest of the wrapping, torn open round the hips
    skirt(m, Q(0.1, 0.05, 0, 0.02), (0.29, 0.26), (0.42, 0.42), 0.36, PAP, 'body', n=22, rows=3, k=8, amp=0.035, rag=0.5, a0=-35, a1=215, mat=PA, seed=4, th=0.014, thr=25, off=(0, 0.05),
          vc=lambda u, v: mix(mix(PAP, PAPD, 0.5 * abs(math.sin(u * 31 + v * 4)) + 0.15 * v), C('#8c2430'), 0.75 if v > 0.9 else 0))
    for sx in (1, -1):
        m.tube([ap(0.5 + 0.49 * sx, 0.42), Q(0.1, 0.04, sx * 0.25), Q(0.14, 0.27, sx * 0.1, 0.08)], 0.014, TWINE, 'body', fuse=None, mat=PA, n=4, sub=3)
        m.tube([ap(0.5 + 0.45 * sx, 0.0), Q(0.98, -0.1, sx * 0.17, 0.02), Q(0.94, 0.03, sx * 0.15, 0.06), Q(0.8, 0.1, sx * 0.1, 0.0)], 0.014, TWINE, 'chest', fuse=None, mat=PA, n=4, sub=3)

    # ---- moves
    m.clip('idle', 2.8, lambda t: legs(m, {
        'body': T(0.025 * sn(t), 0, -0.02 + 0.014 * sn(t * 2), 2 * sn(t * 2, 0.1), 3 * sn(t), 0), 'chest': R(3 * sn(t * 2), 0, 5 * sn(t, 0.2)), 'head': R(-3 * sn(t * 2, 0.1), 22 * (seg(t, 0.3, 0.36) - seg(t, 0.62, 0.7)), 12 * sn(t, 0.1)),
        'jaw': R(6 + 5 * sn(t * 2, 0.2) + 30 * bump(t, 0.36, 0.5, 0.6), 0, 0), 'ton1': R(-4 * sn(t * 2), 0, 8 * sn(t)), 'ton2': R(10 * sn(t * 2, 0.2), 0, 16 * sn(t, 0.15)), 'gull': P(s=1 + 0.3 * bump(t, 0.36, 0.5, 0.6)),
        'armR': R(-3 * sn(t * 2, 0.1), 0, 5 * sn(t)), 'foreR': R(3 * sn(t * 2, 0.2), 0, 0), 'armL': R(-3 * sn(t * 2, 0.1), 0, 0), 'apron': R(4 * sn(t * 2, 0.3), 0, 0), 'etag': R(10 * sn(t * 2, 0.3), 12 * sn(t), 0)}), True)
    gait(m, dur=0.72, step=0.95, lift=0.16, stance=0.54, bob=0.05, crouch=0.05, sway=0.055, lean=4, roll=8, yaw=12, arm=34, fore=20, bend=10, armk=(1.0, 1.0), limp=0.04, head=0.9, extra=lambda t: {
        'jaw': R(18 + 12 * sn(t * 2, 0.3), 0, 5 * sn(t)), 'head': R(-4, 8 * sn(t, 0.2), 0), 'ton1': R(0, 0, 12 * sn(t, 0.2)), 'ton2': R(18 * sn(t * 2, 0.4), 0, 24 * sn(t, 0.3)), 'apron': R(-10 + 12 * sn(t * 2, 0.2), 0, 6 * sn(t)), 'etag': R(30 * sn(t * 2), 20 * sn(t), 0)})
    WIND = {'body': T(0, 0.14, -0.02, -26, 0, 0), 'chest': R(-26, 0, 0), 'head': R(-20, 0, 0), 'jaw': R(78, 0, 0), 'gull': P(s=1.45), 'ton1': R(-24, 0, 0), 'ton2': R(-50, 0, 0), 'armR': R(-92, 46, 0), 'foreR': R(-46, 0, 0), 'armL': R(-84, -46, 0), 'foreL': R(-46, 0, 0), 'apron': R(26, 0, 0), '@R': T(0, -0.06, 0), 'etag': R(60, 0, 0)}
    HIT = {'body': T(0, -0.3, -0.12, 14, 0, 0), 'chest': R(12, 0, 0), 'head': R(-24, 0, 0), 'jaw': R(-10, 0, 0), 'ton1': R(0, 0, 0), 'ton2': R(30, 0, 0), 'armR': R(-34, -10, 30), 'foreR': R(-10, 0, 0), 'armL': R(-44, 10, -30), 'foreL': R(-8, 0, 0), 'apron': R(-26, 0, 0), '@R': T(0, -0.4, 0), '@L': T(0, 0.03, 0, 28), 'etag': R(-50, 0, 0)}
    m.clip('attack', 0.66, lambda t: legs(m, seq(t, [(0, {}), (0.3, WIND, 'o'), (0.44, HIT, 'I'), (0.53, {**HIT, 'jaw': R(24, 0, 0)}, 's'), (0.62, {**HIT, 'jaw': R(-8, 0, 0)}, 's'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.25, {'body': T(-0.02, 0.13, -0.05, -14, -6, -14), 'chest': R(-14, 0, -12), 'head': R(-20, -26, 0), 'jaw': R(50, 0, 14), 'gull': P(s=1.6), 'ton2': R(-40, 0, 30), 'armR': R(-34, 30, 0), 'armL': R(-28, -30, 0), 'apron': R(20, 0, 0), '@L': T(0, 0.14, 0)}, 'o'), (1, {})])), False)
    z = Pc.z
    REAR = {'body': T(0, 0.1, 0.0, -34, 6, 10), 'chest': R(-26, 0, 0), 'head': R(-34, 14, 0), 'jaw': R(96, 0, 0), 'gull': P(s=1.45), 'ton1': R(-20, 0, 0), 'ton2': R(-60, 0, 0), 'armR': R(-70, 60, 0), 'armL': R(-70, -60, 0), 'foreR': R(-50, 0, 0), 'foreL': R(-50, 0, 0)}
    LIE = {'body': T(0, -0.1, -(z - 0.24), 34, 0, 0), 'chest': R(-6, 0, 10), 'head': R(-34, 26, 16), 'jaw': R(44, 0, 0), 'gull': P(s=0.05), 'ton1': R(-10, 0, 0), 'ton2': R(-44, 0, 30), 'armR': R(-52, 40, 0), 'armL': R(-60, -44, 0), 'foreR': R(-14, 0, 0), 'foreL': R(-10, 0, 0), 'apron': R(-50, 0, 0),
           'legL': R(30, -14, 0), 'legR': R(24, 18, 0), 'shinL': R(20, 0, 0), 'shinR': R(28, 0, 0), 'footL': R(20, 0, 0), 'footR': R(20, 0, 0)}
    m.clip('death', 1.3, lambda t: seq(t, [(0, {}), (0.18, REAR, 'o'), (0.34, {**REAR, 'gull': P(s=1.45), 'jaw': R(104, 0, 0)}), (0.56, LIE, 'I'), (0.63, {**LIE, 'body': T(0, -0.1, -(z - 0.3), 30, 0, 0), 'jaw': R(20, 0, 0)}, 'o'), (0.72, LIE, 'I'), (0.84, {**LIE, 'jaw': R(24, 0, 0)}, 'o'), (0.9, LIE, 'I'), (1, LIE)]), False)


# ------------------------------------------------------------------ mon_marrow_hound
# Somebody at the bone counter wanted a dog. A beef shank, a drumstick, two legs that nearly match, a jaw off
# something larger, a wishbone for ears, all lashed up with butcher's twine round a violet pilot light. It wags.

HL = ('FL', 'FR', 'BL', 'BR')


@model('mon_marrow_hound', tris=8900, size=1.15)
def mon_marrow_hound(m):
    b(m)
    I1 = C('#dcc48c'); I2 = C('#a8682c'); I3 = C('#8f7a6a'); I4 = C('#c08a4a'); DK = C('#1c1018'); BRN = C('#7a4a30'); RIBC = C('#cfae72')
    m.alias = {CL: PA, 'srfw_canvas': PA, 'srfw_leather': PA}; m.dirt = (C('#5a4836'), 0.25, 0.5); m.cavity = 0.52
    m.bone('body', (0, 0.3, 0.8)); m.bone('chest', (0, 0.02, 0.86), 'body'); m.bone('neck', (0, -0.36, 0.9), 'chest'); m.bone('head', (0, -0.52, 1.06), 'neck')
    Hc = V((0, -0.62, 1.08)); m.bone('jaw', Hc + V((0, 0.02, -0.09)), 'head')
    TL = [V((0, 0.46, 0.86)), V((0, 0.62, 0.98)), V((0, 0.72, 1.14)), V((0, 0.74, 1.32))]
    for i in range(3):
        m.bone('tail%d' % (i + 1), TL[i], 'tail%d' % i if i else 'body')
    m.sole = (0.05, 0.03)
    LG = {'FL': ((0.24, -0.24, 0.78), (0.31, -0.13, 0.45), (0.29, -0.25, 0.14)), 'FR': ((-0.23, -0.24, 0.78), (-0.29, -0.13, 0.46), (-0.27, -0.24, 0.14)),
          'BL': ((0.17, 0.4, 0.78), (0.26, 0.24, 0.5), (0.25, 0.5, 0.27)), 'BR': ((-0.17, 0.4, 0.78), (-0.27, 0.24, 0.52), (-0.25, 0.5, 0.27))}
    for s_, (h, k, a) in LG.items():
        m.bone('leg' + s_, h, 'chest' if s_[0] == 'F' else 'body'); m.bone('shin' + s_, k, 'leg' + s_); m.bone('foot' + s_, a, 'shin' + s_)
    # ---- legs, no two from the same animal
    P3 = {s_: [V(x) for x in v] for s_, v in LG.items()}
    h, k, a = P3['FL']; bone_stick(m, h, k, 0.052, I2, 'legFL', n=8); bone_stick(m, k, a, 0.044, I2, 'shinFL', n=8)                      # beef shank
    m.lathe([(0, 0), (0.05, 0.0), (0.05, 0.012), (0.026, 0.014), (0.024, 0.004), (0, 0.004)], C('#b4483c'), 'legFL', base=h + (h - k).normalized() * 0.035, axis=h - k, n=9, mat=B_, thr=40)
    h, k, a = P3['FR']; bone_stick(m, h, k, 0.03, I1, 'legFR', n=6); bone_stick(m, k, a, 0.024, I1, 'shinFR', n=6)
    h, k, a = P3['BL']; bone_stick(m, h, k, 0.036, I3, 'legBL', n=6); bone_stick(m, k, a, 0.028, I3, 'shinBL', n=6); bone_stick(m, a, V((a.x, 0.42, 0.07)), 0.026, I3, 'footBL', n=6)
    h, k, a = P3['BR']                                                                                                             # drumstick: some left on it
    m.lathe([(0, -0.05), (0.075, -0.03), (0.105, 0.05), (0.095, 0.13), (0.055, 0.21), (0.036, 0.25), (0, 0.255)], BRN, 'legBR', base=h, axis=k - h, n=10, mat='srfw_skin', thr=180)['vc'] = None
    m.pieces[-1].pop('vc'); bone_stick(m, h.lerp(k, 0.6), k, 0.03, I1, 'legBR', n=6); bone_stick(m, k, a, 0.032, I4, 'shinBR', n=6); bone_stick(m, a, V((a.x, 0.42, 0.07)), 0.03, I4, 'footBR', n=6)
    for s_, (h, k, a) in P3.items():
        col = {'FL': I2, 'FR': I1, 'BL': I3, 'BR': I4}[s_]; py = -0.29 if s_[0] == 'F' else 0.41; ps = 1.25 if s_ == 'FL' else 1.0
        m.ell((a.x, py, 0.055), (0.062 * ps, 0.07 * ps, 0.05), col, 'foot' + s_, fuse=None, mat=B_, sub=1)
        for i in (-1, 0, 1):
            x = a.x + i * 0.042 * ps; m.tube([(x, py - 0.03, 0.06), (x + i * 0.008, py - 0.09 * ps, 0.05), (x + i * 0.012, py - 0.13 * ps, 0.026)], [0.026 * ps, 0.026 * ps, 0.022], col, 'foot' + s_, fuse=None, mat=B_, n=5, sub=1)
            m.cone((x + i * 0.012, py - 0.13 * ps, 0.03), (x + i * 0.02, py - 0.195 * ps, 0.012), 0.017, 0.002, DK, 'foot' + s_, n=4, mat=B_)
        lash(m, k + V((0, 0, 0.0)), k - a, 0.052 if s_ != 'FL' else 0.07, 'shin' + s_, n=2)
    # ---- shoulder blades and hip bones
    for sx in (1, -1):
        c = V((sx * 0.245, -0.17, 0.86)); m.fin([c + V((sx * dx, y, z)) for dx, y, z in ((0, -0.09, -0.1), (0.012, 0.05, -0.05), (-0.03, 0.17, 0.12), (-0.055, 0.07, 0.17), (-0.045, -0.05, 0.12))][::sx], 0.026, I4 if sx > 0 else I3, 'chest', mat=B_)
        m.tube([(sx * 0.03, 0.34, 0.85), (sx * 0.11, 0.3, 0.92), (sx * 0.15, 0.4, 0.84), (sx * 0.09, 0.5, 0.76), (0, 0.5, 0.74)], [0.03, 0.045, 0.045, 0.034, 0.028], I1, 'body', fuse=None, mat=B_, n=6, sub=2)
    p = V((-0.273, -0.12, 0.94)); burst(m, p, (-1, 0.0, 0.35), 0.085, YEL, RED2, 'chest', up=(0, 0, 1), th=0.014)
    # ---- backbone: chopped knuckles with fins, big at the shoulders
    SP = [V((0, -0.44, 0.97)), V((0, -0.3, 0.955)), V((0, -0.17, 0.95)), V((0, -0.04, 0.945)), V((0, 0.09, 0.925)), V((0, 0.21, 0.905)), V((0, 0.33, 0.895)), V((0, 0.44, 0.875))]
    for i, p in enumerate(SP):
        d = (SP[min(i + 1, 7)] - SP[max(i - 1, 0)]); bn = 'neck' if i == 0 else 'chest' if i < 5 else 'body'; col = (I1, I4, I3)[i % 3]
        m.lathe([(0, -0.052), (0.05, -0.046), (0.034, 0.0), (0.05, 0.046), (0, 0.052)], col, bn, base=p, axis=d, n=7, mat=B_, thr=45)
        L = 0.15 - 0.012 * abs(i - 2); m.cone(p + V((0, 0, 0.02)), p + V((0, 0.05, L)), 0.03, 0.009, col, bn, n=5, mat=B_)
    # ---- the cage
    for i in range(6):
        y = -0.31 + 0.085 * i; w = (0.19, 0.24, 0.26, 0.26, 0.23, 0.19)[i]; z0 = 0.94; zb = (0.6, 0.555, 0.54, 0.555, 0.585, 0.64)[i]; zm = (z0 + zb) / 2; col = (RIBC, I4, RIBC, I3, RIBC, I2)[i]
        for sx in (1, -1):
            if i == 4 and sx < 0:                                                                                  # one is missing. one is a spoon
                continue
            m.tube([(sx * 0.025, y, z0), (sx * w * 0.75, y + 0.02, z0 - 0.02), (sx * w, y + 0.035, zm), (sx * w * 0.72, y + 0.01, zb + 0.05), (sx * 0.035, y - 0.02, zb)], [0.02, 0.023, 0.024, 0.021, 0.018], col, 'chest', fuse=None, mat=B_, n=5, sub=1)
    m.tube([(0, -0.38, 0.62), (0, -0.2, 0.545), (0, 0.02, 0.55), (0, 0.12, 0.6)], [0.03, 0.034, 0.03, 0.02], I1, 'chest', fuse=None, mat=B_, n=6, sub=1)
    # ---- the pilot light
    m.bone('flame', (0, -0.09, 0.62), 'chest'); m.bone('flame2', (0, -0.05, 0.8), 'flame')
    fl = V((0, -0.09, 0.6))
    m.lathe([(0, -0.03), (0.09, -0.01), (0.135, 0.07), (0.125, 0.16), (0.07, 0.25), (0, 0.27)], VIO, 'flame', base=fl, axis=(0, 0.12, 1), n=9, mat='glow', thr=180, scale=(1.35, 1.4, 1))
    for x, y, z, L, rr in ((0.0, 0.04, 0.8, 0.46, 0.085), (0.13, -0.08, 0.76, 0.4, 0.075), (-0.14, 0.0, 0.76, 0.44, 0.08), (0.03, -0.19, 0.72, 0.38, 0.06), (-0.03, 0.15, 0.72, 0.36, 0.06)):
        m.tube([(x, y, z - 0.08), (x * 1.5, y + 0.05, z + L * 0.35), (x * 1.1, y + 0.13, z + L * 0.7), (x * 1.6, y + 0.24, z + L)], [rr, rr * 0.85, rr * 0.45, 0.004], VIO, "flame2", fuse=None, mat="glow", n=6, sub=2)
    m.lathe([(0, -0.02), (0.07, 0.0), (0.095, 0.06), (0.06, 0.14), (0, 0.2)], VIOL, 'flame', base=fl + V((0, -0.05, 0.0)), axis=(0, 0.1, 1), n=8, mat='glow', thr=180, scale=(2.0, 1.75, 1))
    # ---- neck
    for i in range(3):
        p = V((0, -0.40, 0.92)).lerp(V((0, -0.55, 1.06)), i / 2.2); m.lathe([(0, -0.04), (0.056, -0.034), (0.038, 0.0), (0.056, 0.034), (0, 0.04)], (I3, I1, I4)[i], 'neck', base=p, axis=(0, -0.7, 0.7), n=7, mat=B_, thr=45)
    m.lathe([(0.075, -0.034), (0.1, -0.03), (0.1, 0.03), (0.075, 0.034)], TWR, 'neck', base=V((0, -0.46, 0.97)), axis=(0, -0.7, 0.7), n=12, mat=PA, thr=40)
    m.bone('disc', V((0, -0.53, 0.9)), 'neck'); d = V((0, -0.545, 0.835)); m.lathe([(0.066, -0.006), (0.066, 0.006), (0.045, 0.01), (0, 0.006)], C('#e8b83c'), 'disc', base=d, axis=(0, -1, 0.15), n=12, mat=FE, thr=40)
    m.bone('eyes', Hc + V((0, -0.06, 0.026)), 'head')
    # ---- head: a proper dog's skull, long in the nose
    g = m.group('skull', voxel=0.0105, tris=1400, smooth=4, cavity=0.6)
    m.ell(Hc + V((0, 0.03, 0.03)), (0.14, 0.165, 0.12), I1, 'head', fuse=g, mat=B_)
    m.tube([Hc + V((0, -0.06, 0.0)), Hc + V((0, -0.2, -0.02)), Hc + V((0, -0.36, -0.035))], [0.1, 0.075, 0.06], I1, 'head', fuse=g, mat=B_, n=10)
    m.ell(Hc + V((0, -0.37, -0.035)), (0.066, 0.05, 0.05), I1, 'head', fuse=g, mat=B_)
    m.cap(Hc + V((0, 0.05, 0.13)), Hc + V((0, 0.17, 0.1)), 0.026, 0.03, I1, 'head', fuse=g, mat=B_)
    for sx in (1, -1):
        m.tube([Hc + V((sx * 0.07, -0.16, -0.04)), Hc + V((sx * 0.165, -0.06, -0.03)), Hc + V((sx * 0.14, 0.07, -0.01))], [0.03, 0.026, 0.03], I1, 'head', fuse=g, mat=B_, n=7)
        m.cap(Hc + V((sx * 0.04, -0.12, 0.075)), Hc + V((sx * 0.125, -0.05, 0.09)), 0.032, 0.025, I1, 'head', fuse=g, mat=B_)
        m.sculpt(g, s_bulge(Hc + V((sx * 0.098, -0.105, 0.025)), (0.05, 0.06, 0.05), -0.08)); m.paint(Hc + V((sx * 0.09, -0.09, 0.025)), (0.062, 0.075, 0.056), DK, 1.0, 0.75, 0.0, group=g)
        m.sculpt(g, s_bulge(Hc + V((sx * 0.025, -0.42, -0.015)), (0.02, 0.035, 0.022), -0.04)); m.paint(Hc + V((sx * 0.025, -0.41, -0.012)), (0.024, 0.035, 0.026), DK, 1.0, 0.7, 0.0, group=g)
        m.ball(Hc + V((sx * 0.082, -0.085, 0.026)), 0.044 if sx > 0 else 0.034, VIOL, 'eyes', mat='glow', sub=1)
        p = Hc + V((sx * 0.052, -0.35, -0.06)); m.cone(p, p + V((sx * 0.01, -0.012, -0.12)), 0.021, 0.003, light(I1, 0.4), 'head', n=6, mat=B_)
        for i in range(4):
            p = Hc + V((sx * (0.055 + 0.006 * i), -0.29 + 0.05 * i, -0.07)); m.cone(p, p + V((0, 0, -0.045 - 0.008 * (i % 2))), 0.018, 0.006, light(I1, 0.35), 'head', n=4, mat=B_)
    m.sculpt(g, s_groove([Hc + V((0, -0.3, 0.04)), Hc + V((0.01, -0.15, 0.08)), Hc + V((-0.015, 0.0, 0.15)), Hc + V((0.03, 0.1, 0.14))], 0.008, 0.013))
    m.paint(Hc + V((0, 0.12, -0.03)), (0.18, 0.12, 0.1), BRN, 0.6, group=g); m.paint(Hc + V((0, -0.2, 0.06)), (0.06, 0.2, 0.04), light(I1, 0.4), 0.6, group=g)
    # the jaw is from the next size up, and a different colour
    g = m.group('jawb', voxel=0.0115, tris=420); jh = Hc + V((0, 0.02, -0.09))
    m.tube([jh + V((-0.135, 0.02, 0.02)), jh + V((-0.12, -0.17, -0.06)), jh + V((-0.07, -0.42, -0.075)), jh + V((0, -0.47, -0.075)), jh + V((0.07, -0.42, -0.075)), jh + V((0.12, -0.17, -0.06)), jh + V((0.135, 0.02, 0.02))], [0.034, 0.036, 0.036, 0.04, 0.036, 0.036, 0.034], I2, 'jaw', fuse=g, mat=B_, n=8)
    for sx in (1, -1):
        p = jh + V((sx * 0.082, -0.415, -0.05)); m.cone(p, p + V((sx * 0.02, -0.02, 0.135)), 0.025, 0.004, light(I2, 0.5), 'jaw', n=6, mat=B_)
        for i in range(3):
            p = jh + V((sx * (0.1 + 0.012 * i), -0.3 + 0.07 * i, -0.04)); m.cone(p, p + V((0, 0, 0.06)), 0.022, 0.008, light(I2, 0.45), 'jaw', n=4, mat=B_)
        lash(m, jh + V((sx * 0.14, 0.0, 0.03)), (0, 0.2, 1), 0.034, 'jaw', n=2)
    m.tube([jh + V((0, -0.1, -0.04)), jh + V((0, -0.3, -0.035)), jh + V((0.05, -0.48, -0.03)), jh + V((0.085, -0.53, -0.13))], [0.04, 0.045, 0.036, 0.008], C('#a45cd6'), 'jaw', fuse=None, mat='srfw_skin', n=6, sub=2)
    # ---- ears: a wishbone, badly fitted
    m.bone('ears', Hc + V((0, 0.1, 0.11)), 'head'); e0 = Hc + V((0, 0.09, 0.12))
    for sx in (1, -1):
        m.tube([e0, e0 + V((sx * 0.07, 0.02, 0.07)), e0 + V((sx * 0.15, 0.06, 0.17)), e0 + V((sx * 0.13, 0.1, 0.31 + 0.04 * sx))], [0.036, 0.028, 0.028, 0.02], I4, 'ears', fuse=None, mat=B_, n=6, sub=2); m.ball(e0 + V((sx * 0.13, 0.1, 0.31 + 0.04 * sx)), 0.034, light(I4, 0.2), 'ears', mat=B_, sub=1)
    lash(m, e0, (0, 0.3, 1), 0.045, 'ears', n=2)
    # ---- tail: little knuckles on a string, and a whole bone on the end
    for i in range(7):
        t_ = i / 7 * 3; j = min(2, int(t_)); p = TL[j].lerp(TL[j + 1], t_ - j); d = TL[j + 1] - TL[j]
        m.lathe([(0, -0.036), (0.04 - 0.002 * i, -0.03), (0.026, 0.0), (0.04 - 0.002 * i, 0.03), (0, 0.036)], (I1, I3, I4)[i % 3], 'tail%d' % (j + 1), base=p, axis=d, n=6, mat=B_, thr=45)
    bone_stick(m, TL[3] + V((-0.12, 0, -0.02)), TL[3] + V((0.12, 0, 0.02)), 0.03, light(I1, 0.1), 'tail3', n=7)

    # ---- moves
    LGS = lambda p: legs(m, p, sides=HL)
    fl_ = lambda t, k=1.0: {'flame': P(s=(1 + 0.06 * sn(t * 3), 1 + 0.06 * sn(t * 3, 0.3), k * (1 + 0.1 * sn(t * 2)))), 'flame2': T(0, 0, 0, 6 * sn(t * 2), 8 * sn(t * 3, 0.2), 0, (1, 1, k * (1 + 0.16 * sn(t * 3, 0.4))))}
    wag = lambda t, n, a: {'tail1': R(0, a * 0.35 * sn(t * n), a * sn(t * n)), 'tail2': R(0, a * 0.5 * sn(t * n, -0.1), a * 0.8 * sn(t * n, -0.1)), 'tail3': R(0, a * 0.8 * sn(t * n, -0.2), a * 0.8 * sn(t * n, -0.2))}
    m.clip('idle', 2.4, lambda t: LGS(merge({'body': T(0.012 * sn(t), 0, -0.012 + 0.01 * sn(t * 2), 1.5 * sn(t * 2), 1.5 * sn(t), 0), 'chest': R(-1.5 * sn(t * 2, 0.1), 0, 3 * sn(t)), 'neck': R(4 * sn(t * 2, 0.2), 0, 6 * sn(t, 0.1)),
        'head': R(4 * sn(t * 2, 0.3), 26 * (seg(t, 0.42, 0.48) - seg(t, 0.74, 0.8)), 8 * sn(t, 0.1)), 'jaw': R(9 + 6 * sn(t * 4), 0, 0), 'ears': R(5 * sn(t * 2), 0, 12 * bump(t, 0.4, 0.46, 0.56)), 'disc': R(10 * sn(t * 2, 0.3), 6 * sn(t), 0)}, fl_(t), wag(t, 5, 20))), True)

    def run(t):
        p = {'body': T(0, 0, 0.035 * math.cos(math.tau * (t - 0.18)), 8 * math.sin(math.tau * (t + 0.02)), 0, 0), 'chest': R(-13 * math.sin(math.tau * (t + 0.1)), 0, 0), 'neck': R(8 * math.sin(math.tau * (t + 0.2)) + 6, 0, 0), 'head': R(6 * math.sin(math.tau * (t + 0.35)) - 8, 3 * sn(t), 0),
             'jaw': R(16 + 12 * sn(t, 0.3), 0, 6 * sn(t)), 'ears': R(-26 + 12 * sn(t, 0.4), 0, 0), 'disc': R(34 * sn(t), 0, 0), 'tail1': R(26 + 10 * sn(t), 0, 8 * sn(t)), 'tail2': R(-14 + 14 * sn(t, -0.15), 0, 10 * sn(t, -0.1)), 'tail3': R(-10 + 16 * sn(t, -0.3), 0, 12 * sn(t, -0.2))}
        for s_, ph in (('FL', 0.0), ('FR', 0.12), ('BL', 0.5), ('BR', 0.62)):
            p['@' + s_] = feet_at(t + ph, 0.72, 0.2, 0.36, 10, 40)
        p = merge(p, fl_(t, 0.9)); p['flame2'] = T(0, 0.02, 0, -34 + 8 * sn(t * 2), 6 * sn(t * 2, 0.2), 0, (1, 1, 1.15 + 0.15 * sn(t * 2)))
        return LGS(p)
    m.clip('move', 0.48, run, True)
    WIND = {'body': T(0, 0.14, -0.1, -10, 0, 0), 'chest': R(-4, 0, 0), 'neck': R(-16, 0, 14), 'head': R(-14, 16, 0), 'jaw': R(44, 0, 0), 'ears': R(-30, 0, 0), 'tail1': R(-20, 0, 0), 'flame2': T(s=(1.1, 1.1, 1.5)), 'disc': R(40, 0, 0)}
    HIT = {'body': T(0, -0.36, -0.03, 6, 0, 0), 'chest': R(8, 0, 0), 'neck': R(30, 0, -10), 'head': R(-16, -10, 0), 'jaw': R(-4, 0, 0), 'ears': R(20, 0, 0), 'tail1': R(30, 0, 0), 'flame2': T(0, 0, 0, -40, 0, 0, (1, 1, 1.3)), 'disc': R(-50, 0, 0), '@FL': T(0, -0.42, 0), '@FR': T(0, -0.34, 0), '@BL': T(0, 0.0, 0, 34), '@BR': T(0, 0.0, 0, 34)}
    SHK = lambda s_: {**HIT, 'neck': R(24, 0, 22 * s_), 'head': R(-10, 26 * s_, 14 * s_), 'body': T(0, -0.3, -0.04, 5, 0, 0)}
    m.clip('attack', 0.62, lambda t: LGS(seq(t, [(0, {}), (0.26, WIND, 'o'), (0.42, HIT, 'I'), (0.52, SHK(1)), (0.62, SHK(-1)), (0.7, SHK(0.6)), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: LGS(seq(t, [(0, {}), (0.24, {'body': T(0, 0.12, -0.07, -8, 8, -10), 'chest': R(-6, 0, -12), 'neck': R(-20, 0, -20), 'head': R(-10, -30, 0), 'jaw': R(36, 0, 14), 'ears': R(30, 0, 30), 'tail1': R(50, 0, 0), 'tail2': R(30, 0, 0), 'flame': P(s=(0.7, 0.7, 0.6)), 'flame2': P(s=(0.6, 0.6, 0.4)), '@FR': T(0, 0.1, 0.05)}, 'o'), (1, {})])), False)
    # death: sits, then every loan is called in. The tail keeps wagging a moment longer than the rest
    fall_apart(m, {'body': ((0.02, 0.32, 0.16), (10, 74, 14), 0.08), 'chest': ((0.0, 0.0, 0.2), (0, 62, -8), 0.1), 'neck': ((0.05, -0.32, 0.16), (30, 40, -20), 0.12), 'head': ((0.04, -0.5, 0.2), (4, 24, -26), 0.2), 'jaw': ((-0.16, -0.62, 0.12), (6, 0, 38), 0.14),
                   'legFL': ((0.5, -0.32, 0.07), (90, 0, 40), 0.0), 'shinFL': ((0.6, -0.02, 0.06), (88, 0, -30), 0.02), 'legFR': ((-0.44, -0.2, 0.06), (88, 0, -60), 0.02), 'shinFR': ((-0.5, 0.12, 0.05), (92, 0, 20), 0.0),
                   'legBL': ((0.42, 0.44, 0.07), (86, 0, 70), 0.04), 'shinBL': ((0.3, 0.66, 0.05), (88, 0, -20), 0.02), 'legBR': ((-0.4, 0.5, 0.1), (84, 0, -40), 0.03), 'shinBR': ((-0.24, 0.76, 0.05), (90, 0, 60), 0.05), 'tail1': ((0.04, 0.56, 0.08), (70, 0, 10), 0.12)}, dur=1.3,
               extra=lambda t: {'eyes': P(s=1 - 0.97 * seg(t, 0.7, 0.95)), 'flame': P(s=1 - 0.96 * seg(t, 0.3, 0.62)), 'tail3': R(0, 0, 30 * math.sin(t * 50) * bump(t, 0.6, 0.75, 0.95)), 'ears': R(0, 0, 50 * seg(t, 0.4, 0.7))})


# ------------------------------------------------------------------ mon_ecto_spill
# Slip, trip and haunt hazard. A yellow mop bucket on its side, a violet somebody pouring out of it in the mop's own
# head for a wig, and the WET FLOOR sign, which it carries because rules are rules and also to hit you with.

_mat0 = A._matdef


def _matdef(m, mat, col):
    d = _mat0(m, mat, col)
    if mat == 'jelly' and m.name == 'mon_ecto_spill':
        d['name'] = 'aotd_ecto'; d['emissiveFactor'] = [0.36, 0.07, 0.8]; d['pbrMetallicRoughness']['roughnessFactor'] = 0.18
    return d


A._matdef = _matdef


@A.beast('mon_ecto_spill', tris=8800, size=1.3)
def mon_ecto_spill(m):
    s01 = A.smooth01; G = C('#a050f0'); DP = C('#3c1480'); PL = C('#dcb0ff'); HOLE = C('#160626'); MOP = C('#d9d2c0'); MOPD = C('#8f8676'); BKT = C('#f0a818'); BKD = C('#a86a0c'); SGN = C('#ffcf1a')
    m.bone('body', (0, 0, 0)); m.bone('mid', (0, 0.0, 0.34), 'body'); m.bone('chest', (0, -0.02, 0.66), 'mid'); m.bone('head', (0, -0.1, 0.98), 'chest'); m.bone('jaw', (0, -0.3, 1.02), 'head'); m.bone('lids', (0, -0.3, 1.24), 'head')
    m.bone('bucket', (0.16, 0.62, 0.02))
    AR = {1: [V((0.24, -0.04, 0.84)), V((0.5, -0.1, 0.8)), V((0.62, -0.34, 1.0))], -1: [V((-0.24, -0.04, 0.84)), V((-0.5, -0.14, 0.64)), V((-0.55, -0.42, 0.68))]}
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('arm' + nm, AR[sx][0], 'chest'); m.bone('fore' + nm, AR[sx][1], 'arm' + nm); m.bone('hand' + nm, AR[sx][2], 'fore' + nm)
    m.voxels = {'j': 0.0215}; m.wsmooth = 9; m.noise = 0.06; m.ao = 0.2; m.inner_floor = (0.08, 0.4, 'body')
    J = dict(mat='jelly', fuse='j')
    # ---- the pour: out of the bucket's mouth, along the floor, and up into a person
    m.tube([(0.14, 0.62, 0.27), (0.1, 0.42, 0.26), (0.05, 0.22, 0.16), (0.0, 0.04, 0.2)], [0.17, 0.2, 0.2, 0.25], G, 'body', **J)
    m.ell((0, -0.02, 0.08), (0.52, 0.46, 0.09), G, 'body', sub=3, **J)
    rnd = random.Random(11)
    for k in range(10):
        a = math.tau * k / 10 + 0.25 * rnd.random(); q = 0.48 + 0.1 * rnd.random(); s_ = 0.09 + 0.05 * rnd.random(); m.ell((math.cos(a) * q, math.sin(a) * q * 0.9 - 0.02, s_ * 0.45), (s_ * 1.3, s_ * 1.2, s_ * 0.55), G, 'body', **J)
    m.tube([(0, 0.02, 0.1), (0.03, 0.03, 0.34), (-0.01, 0.0, 0.6), (0, -0.04, 0.86), (0, -0.08, 1.0)], [0.36, 0.235, 0.2, 0.255, 0.2], G, None, bones=['body', 'mid', 'mid', 'chest', 'head'], **J)
    m.ell((0, -0.1, 1.17), (0.255, 0.245, 0.27), G, 'head', sub=3, **J); m.ell((0, -0.17, 1.0), (0.18, 0.17, 0.15), G, 'jaw', **J)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        s0, e0, h0 = AR[sx]
        m.tube([s0 - V((sx * 0.08, 0, 0.02)), s0.lerp(e0, 0.6) + V((0, 0, 0.02)), e0, e0.lerp(h0, 0.5), h0], [0.12, 0.095, 0.085, 0.07, 0.072], G, None, bones=['arm' + nm, 'arm' + nm, 'fore' + nm, 'fore' + nm, 'hand' + nm], **J)
        m.ell(h0, (0.085, 0.07, 0.085), G, 'hand' + nm, **J)
        m.cap(e0, e0 + V((0, 0.03, -0.2)), 0.06, 0.018, G, 'fore' + nm, **J); m.cap(e0.lerp(s0, 0.45), e0.lerp(s0, 0.45) + V((0, 0.02, -0.22)), 0.07, 0.02, G, 'arm' + nm, **J)     # sleeves of drip
        if sx > 0:
            for i in (-1, 0, 1):
                m.tube([h0, h0 + V((0.03 + i * 0.05, -0.07, 0.06)), h0 + V((0.05 + i * 0.085, -0.15, 0.03)), h0 + V((0.05 + i * 0.09, -0.18, -0.07))], [0.05, 0.036, 0.03, 0.012], G, 'hand' + nm, **J)
        else:
            for i in (-1, 0, 1):
                m.tube([h0 + V((i * 0.055, 0.02, 0.04)), h0 + V((i * 0.06, -0.07, 0.03)), h0 + V((i * 0.06, -0.075, -0.05))], [0.038, 0.036, 0.028], G, 'hand' + nm, **J)
    m.fuse_tris = {'j': 2900}

    def tone(p, n, c):
        c = mix(DP, c, s01((p.z + 0.02) / 0.5)); c = mix(c, PL, 0.75 * s01((n.z - 0.3) / 0.6) * s01((p.z - 0.5) / 0.5)); return mix(c, PL, 0.6 * s01((0.05 - p.z) / 0.03))
    m.tones.append(tone); m.alpha = {'j': lambda p, n: 0.9 - 0.34 * s01((p.z - 0.05) / 0.35) + 0.2 * s01((p.z - 0.8) / 0.3)}
    m.inner = {'j': (0.03, 'satin', lambda p, n, c: mix(DP, C('#7a30d0'), s01((p.z - 0.05) / 0.9)))}
    # ---- the face: two holes and a long one
    for sx, r_, dz in ((1, 0.074, 0.0), (-1, 0.058, 0.02)):
        c = V((sx * 0.098, -0.315, 1.2 + dz)); m.ell(c, (r_, 0.035, r_ * 1.35), HOLE, 'head', fuse=None, mat='gloss', rot=(-10, 0, sx * 18), sub=2)
        m.ell(c + V((sx * -0.012, -0.034, -0.015)), (r_ * 0.34, 0.014, r_ * 0.42), PL, 'head', fuse=None, mat='glow', sub=1)
        m.ctube([c + V((sx * -0.065, -0.03, 0.115)), c + V((0, -0.05, 0.13 - 0.0 * sx)), c + V((sx * 0.075, -0.02, 0.09))], [0.012, 0.022, 0.01], MOPD, 'lids', n=5, sub=2, mat='cloth')      # brows, worried
    m.ell((0, -0.335, 1.0), (0.062, 0.03, 0.115), HOLE, 'jaw', fuse=None, mat='gloss', rot=(12, 0, 0), sub=2)
    m.ell((0.0, -0.355, 0.94), (0.036, 0.018, 0.03), C('#d060c0'), 'jaw', fuse=None, mat='gloss', sub=1)
    # ---- the mop, worn as hair: strands from a clamp on the crown
    m.bone('wig', (0, -0.06, 1.42), 'head'); cr = V((0, -0.05, 1.45))
    m.plank(cr + V((0, 0, 0.03)), (0.24, 0.07, 0.055), C('#b8322a'), 'wig', rot=(0, 5, 0), bevel=0.012, mat='paint_worn')
    m.cone(cr + V((0, 0, 0.04)), cr + V((0.03, 0.05, 0.2)), 0.026, 0.024, C('#a87848'), 'wig', n=7, mat='paint_worn'); m.cone(cr + V((0.03, 0.05, 0.19)), cr + V((0.05, 0.05, 0.235)), 0.022, 0.004, C('#d8b080'), 'wig', n=5, mat='paint_worn')
    for k in range(26):
        a = math.tau * (k + 0.3 * rnd.random()) / 26; ca, sa = math.cos(a), math.sin(a); fr = max(0, -sa); L = 0.3 + 0.1 * rnd.random() - 0.2 * fr ** 2 + 0.16 * max(0, sa)
        o = cr + V((ca * 0.09, sa * 0.025, 0.02)); w1 = cr + V((ca * 0.21, sa * 0.2, -0.03 + 0.03 * rnd.random())); w2 = cr + V((ca * 0.3 + 0.03 * rnd.uniform(-1, 1), sa * 0.285, -0.12 - L * 0.4)); w3 = cr + V((ca * 0.315 + 0.06 * rnd.uniform(-1, 1), sa * 0.31 + 0.03, -0.12 - L))
        q = rnd.uniform(0.8, 1.1); c1 = tuple(x * q for x in MOP); m.ctube([o, w1, w2, w3], [0.026, 0.034, 0.033, 0.02], [dark(c1, 0.75), c1, c1, mix(MOPD, G, 0.35)], 'wig', n=4, sub=2, mat='cloth', caps=False)
    # ---- the bucket: on its side, mouth to the front, wringer, two castors in the air
    bc = V((0.17, 0.92, 0.265)); ax = V((-0.1, -1, 0.05)).normalized(); prof = [(0, 0), (0.2, 0), (0.212, 0.016), (0.262, 0.4), (0.285, 0.402), (0.29, 0.44), (0.262, 0.442), (0.245, 0.4), (0.19, 0.05), (0, 0.05)]
    pc = m.lathe(prof, BKT, 'bucket', base=bc, axis=ax, n=16, mat='paint_worn', thr=40)
    m.lathe([(0.222, 0.1), (0.24, 0.105), (0.252, 0.19), (0.236, 0.195)], C('#2a2430'), 'bucket', base=bc, axis=ax, n=16, mat='paint_worn', thr=40)
    sd = ax.cross(V((0, 0, 1))).normalized(); up_ = sd.cross(ax).normalized()
    m.ctube([bc + ax * 0.4 + sd * 0.29, bc + ax * 0.5 + sd * 0.27 + up_ * 0.2, bc + ax * 0.52 + up_ * 0.33, bc + ax * 0.5 - sd * 0.27 + up_ * 0.2, bc + ax * 0.4 - sd * 0.29], 0.014, STLD, 'bucket', n=5, sub=3, mat='paint_worn')
    m.cone(bc + ax * 0.52 + up_ * 0.325 - sd * 0.08, bc + ax * 0.52 + up_ * 0.325 + sd * 0.08, 0.026, 0.026, RED2, 'bucket', n=7, mat='paint_worn')
    for sg in (-1, 1):
        p = bc - ax * 0.02 + sd * 0.13 * sg + up_ * 0.1; m.cone(p, p - ax * 0.06, 0.02, 0.02, STLD, 'bucket', n=5, mat='paint_worn'); nm = 'cast' + ('L' if sg > 0 else 'R'); m.bone(nm, p - ax * 0.1, 'bucket')
        m.lathe([(0, -0.02), (0.05, -0.02), (0.056, 0.0), (0.05, 0.02), (0, 0.02)], C('#2c2a30'), nm, base=p - ax * 0.1, axis=sd, n=10, mat='paint_worn', thr=40); m.lathe([(0.02, -0.026), (0.02, 0.026), (0, 0.027)], STL, nm, base=p - ax * 0.1, axis=sd, n=6, mat='paint_worn', thr=40)
    # ---- WET FLOOR
    h0 = AR[-1][2]; m.bone('sign', h0 + V((0, -0.045, 0.0)), 'handR'); so = h0 + V((0, -0.045, 0.0))
    for sg in (-1, 1):
        R_ = Euler((rad(sg * 9), 0, 0)).to_matrix(); F = Fr(so, R_.to_4x4())
        m.fin([F.p(x, 0, z) for x, z in ((-0.13, 0.05), (0.13, 0.05), (0.15, 0.02), (0.2, -0.62), (0.13, -0.66), (0.1, -0.6), (-0.1, -0.6), (-0.13, -0.66), (-0.2, -0.62), (-0.15, 0.02))][::-1], 0.022, SGN, 'sign', mat='paint_worn')
        ys = 0.016 * sg
        if sg < 0 or True:
            tri = [(0, -0.07), (-0.13, -0.31), (0.13, -0.31)]; m.fin([F.p(x, ys, z) for x, z in tri], 0.012, C('#c4201c'), 'sign', mat='paint_worn'); m.fin([F.p(x * 0.7, ys * 1.35, -0.225 + (z + 0.23) * 0.7) for x, z in tri], 0.012, CREAM, 'sign', mat='paint_worn')
            K = C('#1a1820'); m.fin([F.p(x, ys * 1.75, z) for x, z in ((-0.014, -0.17), (0.014, -0.17), (0.009, -0.245), (-0.009, -0.245))], 0.01, K, 'sign', mat='paint_worn'); m.ball(F.p(0, ys * 1.8, -0.267), 0.013, K, 'sign', mat='paint_worn', sub=1)
            # the little man, falling, with bones
            for a, b_, w in (((-0.05, -0.4), (0.03, -0.46), 0.022), ((0.03, -0.46), (0.11, -0.42), 0.018), ((0.03, -0.46), (0.1, -0.52), 0.018), ((-0.03, -0.41), (0.03, -0.37), 0.014), ((-0.03, -0.42), (-0.1, -0.5), 0.014)):
                m.cone(F.p(a[0], ys, a[1]), F.p(b_[0], ys, b_[1]), w * 0.8, w * 0.6, K, 'sign', n=4, mat='paint_worn')
            m.ball(F.p(-0.09, ys, -0.375), 0.03, K, 'sign', mat='paint_worn', sub=1)
    # ---- in the body: a sponge, a bone, bubbles
    m.bone('float', (0, 0, 0.5), 'mid'); m.plank((0.06, -0.08, 0.5), (0.13, 0.05, 0.085), C('#f2d048'), 'float', rot=(20, 30, 20), bevel=0.012, mat='cloth'); m.ctube([(-0.1, -0.1, 0.62), (-0.03, -0.12, 0.72)], [0.016, 0.016], BONE, 'float', n=5, mat='cloth')
    for p in ((-0.115, -0.1, 0.62), (-0.09, -0.1, 0.605), (-0.04, -0.12, 0.735), (-0.015, -0.12, 0.72)):
        m.ball(p, 0.021, BONE, 'float', mat='cloth', sub=1)
    for x, y, z, r_ in ((0.12, -0.14, 0.72, 0.024), (-0.1, -0.12, 0.4, 0.03), (0.04, -0.2, 0.33, 0.022), (0.3, -0.2, 0.13, 0.026), (-0.26, -0.24, 0.12, 0.03), (0.07, 0.3, 0.33, 0.028)):
        m.ball((x, y, z), r_, PL, 'float' if z > 0.3 else 'body', mat='glow', sub=1)

    # ---- moves
    m.spring('wig', (0, 0.05, 1.05), f=2.2, damp=0.3, limit=30, gain=0.8)
    sway = lambda t, k=1.0: {'mid': P(rot=(3 * sn(t * 2, 0.1) * k, 5 * sn(t) * k, 0)), 'chest': P(rot=(-3 * sn(t * 2) * k, -4 * sn(t, 0.12) * k, 4 * sn(t) * k)), 'float': P(loc=(0.02 * sn(t), 0, 0.03 * sn(t, 0.3)), rot=(10 * sn(t), 14 * sn(t, 0.2), 20 * sn(t, 0.4)))}
    m.clip('idle', 2.8, lambda t: merge(sway(t), {'body': P(s=(1 + 0.025 * sn(t * 2), 1 + 0.025 * sn(t * 2), 1 - 0.03 * sn(t * 2))), 'head': P(rot=(3 * sn(t * 2, 0.2), 8 * sn(t, 0.2), 10 * sn(t, 0.1))), 'jaw': P(s=(1, 1, 1 + 0.12 * sn(t * 2, 0.2) + 0.3 * bump(t, 0.5, 0.62, 0.8))),
        'armL': P(rot=(4 * sn(t * 2), 6 * sn(t, 0.1), 0)), 'foreL': P(rot=(-8 * sn(t * 2, 0.2), 0, 0)), 'handL': P(rot=(16 * sn(t * 2, 0.35), 0, 10 * sn(t))), 'armR': P(rot=(3 * sn(t * 2, 0.4), 0, 0)), 'sign': P(rot=(-4 * sn(t * 2, 0.5), 4 * sn(t, 0.2), 0)), 'lids': P(loc=(0, 0, 0.02 * bump(t, 0.5, 0.62, 0.8)))}), True)

    def move(t):            # surges: the puddle runs ahead, the rest catches up, the bucket clatters behind
        a = sn(t); g_ = math.cos(math.tau * t)
        return merge(sway(t, 0.6), {'body': P(loc=(0, -0.05 * a, 0), s=(1 - 0.05 * a, 1 + 0.12 * a, 1 - 0.05 * a)), 'mid': P(rot=(14 + 8 * g_, 0, 0)), 'chest': P(rot=(4 + 6 * sn(t, 0.1), 0, 0)), 'head': P(rot=(-10 - 6 * sn(t, 0.2), 0, 6 * sn(t))), 'jaw': P(s=(1, 1, 1.15 + 0.2 * a)),
            'armL': P(rot=(-26 + 14 * a, 0, 0)), 'foreL': P(rot=(-12 * a, 0, 0)), 'handL': P(rot=(20 * sn(t, 0.3), 0, 0)), 'armR': P(rot=(-20 - 6 * a, 0, 0)), 'sign': P(rot=(6 + 9 * sn(t, 0.2), 0, 0)),
            'bucket': P(loc=(0.012 * sn(t * 2), -0.08 * sn(t, -0.12), 0.012 * abs(sn(t * 2))), rot=(0, 5 * sn(t * 2), 4 * a)), 'castL': P(rot=(-360 * t, 0, 0)), 'castR': P(rot=(-360 * t, 0, 0))})
    m.clip('move', 0.7, move, True)

    def attack(t):          # up goes the sign, both eyes on you, and down flat
        p = seq(t, [(0, {}), (0.3, {'body': T(0, 0.08, 0, 0, 0, 0, (0.92, 0.92, 1.08)), 'mid': R(-12, 0, 10), 'chest': R(-14, 0, 22), 'head': R(-8, 0, -26), 'jaw': P(s=(1.15, 1, 1.9)), 'lids': T(0, 0, 0.04), 'armR': R(-128, 20, 0), 'foreR': R(-24, 0, 0), 'sign': R(-40, 0, 0), 'armL': R(-30, -10, 0)}, 'o'),
                    (0.44, {'body': T(0, -0.16, 0, 0, 0, 0, (1.12, 1.12, 0.86)), 'mid': R(20, 0, -8), 'chest': R(24, 0, -20), 'head': R(-26, 0, 22), 'jaw': P(s=(1.1, 1, 0.7)), 'armR': R(-20, 0, 8), 'foreR': R(6, 0, 0), 'sign': R(-62, 0, 0), 'armL': R(20, 0, 0), 'bucket': T(0, -0.05, 0.03, -6, 0, 0)}, 'I'),
                    (0.6, {'body': T(0, -0.12, 0, 0, 0, 0, (1.04, 1.04, 0.96)), 'mid': R(14, 0, -6), 'chest': R(16, 0, -14), 'head': R(-16, 0, 14), 'jaw': P(s=(1, 1, 1.5)), 'armR': R(-24, 0, 6), 'sign': R(-46, 0, 0)}, 'o'), (1, {})])
        return p
    m.clip('attack', 0.66, attack, False)
    m.clip('hit', 0.36, lambda t: seq(t, [(0, {}), (0.22, {'body': T(0, 0.06, 0, 0, 0, 0, (1.08, 1.08, 0.9)), 'mid': R(-16, 8, 0), 'chest': R(-16, 0, -14), 'head': R(-18, -20, 0), 'jaw': P(s=(0.8, 1, 1.7)), 'lids': T(0, 0, 0.05), 'armL': R(-40, -20, 0), 'handL': R(-50, 0, 0), 'armR': R(-26, 16, 0), 'sign': R(40, 0, 0), 'bucket': T(0, 0.05, 0.02, 8, 0, 0)}, 'o'), (1, {})]), False)

    def death(t):           # stretches, says something about liability, and goes down its own drain, sign and all
        up = bump(t, 0.0, 0.18, 0.36); a_ = seg(t, 0.24, 0.56); w = math.sin((t - 0.56) * 28) * max(0, 1 - t) * (0.4 if t > 0.56 else 0); q = 1 + 0.3 * a_ + 0.05 * w
        p = {'body': P(s=(q * (1 - 0.15 * up), q * (1 - 0.15 * up), max(0.09, 1 + 0.22 * up - 0.91 * a_ + 0.03 * w))), 'jaw': P(s=(1, 1, 1 + 1.4 * up)), 'chest': R(-14 * up), 'head': R(-20 * up, 10 * a_, 0), 'armL': R(-60 * up, -20 * up - 20 * a_, 0), 'armR': R(-40 * up, 20 * up, 0),
             'bucket': T(0, 0, 0.03 * bump(t, 0.5, 0.58, 0.68), 0, 14 * math.sin(t * 24) * bump(t, 0.4, 0.55, 0.95), 0), 'castL': R(-900 * a_), 'castR': R(-700 * a_)}
        return p
    m.clip('death', 1.25, death, False)
