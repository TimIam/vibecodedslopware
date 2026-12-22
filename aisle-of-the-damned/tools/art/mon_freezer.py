"""The packs of the Freezer Aisle (see monsters.py): freezer frostling, freezer yeti, icebound cultist, glacial skitterer.

Two materials of their own, dressed by js/mon-ice.js: mat='clear' (ice you can see into; it needs something worth seeing
inside) and mat='run' (light that travels outward through a limb). The walls and the floor down there are pale blue, so every
one of them carries a dark heart, a warm colour or a light that the cave does not have."""
import math, random
from monlib_b import *
from monlib import _rotm, _align
from mon_things import crystal, blade, fall_apart

monlib.MATS['clear'] = (0.12, 0.0)
GLOW_PEAK['run'] = 1.5; GLOW_BASE['run'] = 0.3

ICE = C('#5fb2de'); PALE = C('#cdeefb'); MIDB = C('#2a6aa8'); DEEP = C('#0e2a52'); INKB = C('#0b1f3c'); FROST = C('#eef7fd')
COLD = C('#6fe4ff'); IC = 'srfw_ice'; SN = 'srfw_snow'


def rod(m, a, b_, r0, r1, col, bone, n=5, mat='clear', belly=1.25, tw=0.0, low=None):
    """A faceted shard for a limb: fattest a third of the way along, cut off at both ends."""
    a, b_ = V(a), V(b_); L = (b_ - a).length
    pc = m.lathe([(0, 0), (r0 * 0.72, 0), (max(r0, r1) * belly, L * 0.32), (r1, L * 0.86), (r1 * 0.5, L), (0, L)], col, bone, base=a, axis=b_ - a, n=n, mat=mat, thr=20, rot=(0, 0, tw))
    if low is not None:
        ax = (b_ - a) / max(L, 1e-6); pc['vc'] = [mix(col, low, max(0, min(1, (v - a).dot(ax) / L))) for v in pc['v']]
    return pc


def icicle(m, p, L, r, bone, col=None, mat='clear', d=(0, 0, -1), n=5):
    p, d = V(p), V(d).normalized()
    return m.lathe([(0, -r * 0.4), (r, 0), (r * 0.62, L * 0.38), (r * 0.26, L * 0.75), (0, L)], col or PALE, bone, base=p, axis=d, n=n, mat=mat, thr=40)


# ------------------------------------------------------------------ mon_freezer_frostling
# What grows in a chest freezer nobody defrosts: a jagged imp of clear ice with the freezer's own light bulb burning behind
# its ribs, a shock of freezer frost for hair, a nose that has been dripping since March and a best-before tag on one ear.

@model('mon_freezer_frostling', tris=8800, size=1.3)
def mon_freezer_frostling(m):
    b(m); m.cavity = 0.45; m.dirt = (DEEP, 0.0, 0.0); m.cool = 0.05; m.alias = {'srfw_paper': SN, 'srfw_iron': IC, 'srfw_crystal': IC}
    BR = C('#d8a040'); TAGC = C('#f6e8a8')
    r = skeleton(m, H=1.2, hip=0.36, hunch=24, y0=0.08, sh_w=0.2, sh_drop=0.0, hip_w=0.1, stance=1.75, knee=0.11, neck=0.01, head_r=0.22, head_fwd=0.13, ua=0.26, fa=0.27, hand=0.1,
                 armL=dict(spread=50, swing=16, elbow=52, twist=14), armR=dict(spread=54, swing=6, elbow=64, twist=18), ankle=0.07, ball=0.1, heel=0.05, turn=18)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc
    m.bone('jaw', Hc + V((0, -0.02, -0.08)), 'head'); m.bone('hair', Hc + V((0, 0.05, 0.12)), 'head'); m.bone('core', Q(0.72, -0.05), 'chest')
    m.bone('tail1', Pc + V((0, 0.09, 0)), 'body'); m.bone('tail2', Pc + V((0, 0.27, 0.03)), 'tail1')
    for sx, nm in ((1, 'L'), (-1, 'R')):
        m.bone('ear' + nm, Hc + V((sx * 0.19, 0.03, 0.03)), 'head')
    # ---- the bulb: brass cap, glass, and it hums
    bc = Q(0.74, -0.045)
    m.lathe([(0, -0.125), (0.075, -0.075), (0.095, 0.0), (0.07, 0.06), (0.036, 0.085), (0, 0.09)], COLD, 'core', base=bc, axis=(0, -0.25, -1), n=8, mat='glow', thr=60)
    m.lathe([(0, 0.0), (0.036, 0.0), (0.03, 0.02), (0.036, 0.03), (0.03, 0.05), (0.036, 0.06), (0.02, 0.09), (0, 0.09)], BR, 'core', base=bc + V((0, 0.0, 0.06)), axis=(0, 0.25, 1), n=8, mat=IC, thr=50)
    # ---- trunk: a dark spine and ribs, a clear chest hung on them
    for i, k in enumerate((0.02, 0.2, 0.38, 0.56, 0.74, 0.92)):
        m.chunk(Q(k, 0.1 - 0.02 * abs(i - 3)), (0.13 - 0.008 * i, 0.12, 0.085), MIDB, 'body' if k < 0.42 else 'chest', rot=(24, 0, 8 * (-1) ** i), n=4, seed=60 + i, low=DEEP, bevel=0.0)
        crystal(m, Q(k, 0.13), Q(k, 0.13) + V((0, 0.13 + 0.03 * (i % 2), 0.11 + 0.02 * i)), 0.036 + 0.003 * i, ICE, 'body' if k < 0.42 else 'chest', n=4, mat='clear')
        crystal(m, Q(k, 0.12), Q(k, 0.13) + V((0, 0.11 + 0.03 * (i % 2), 0.09 + 0.02 * i)), 0.024 + 0.003 * i, COLD, 'body' if k < 0.42 else 'chest', n=4, mat='glow')      # lit from inside: seen from above, too
    m.chunk(Pc + V((0, 0.0, 0.0)), (0.27, 0.2, 0.16), MIDB, 'body', n=6, seed=4, low=DEEP, bevel=0.01)
    m.chunk(Q(0.72, -0.045), (0.46, 0.33, 0.35), ICE, 'chest', rot=(20, 0, 0), cuts=[((0, -0.14, 0.05), (0, -0.9, 0.42)), ((0.18, 0, -0.08), (0.8, 0, -0.6)), ((-0.18, 0, -0.08), (-0.8, 0, -0.6))], n=6, seed=11, bevel=0.012, mat='clear')
    for sx in (1, -1):
        for i, (k, w, dz) in enumerate(((0.93, 0.225, -0.02), (0.72, 0.235, -0.05), (0.52, 0.19, -0.06))):
            m.tube([Q(k, 0.1), Q(k, 0.04, sx * w * 0.92, dz * 0.3), Q(k, -0.13, sx * w * 0.86, dz), Q(k, -0.215 + 0.02 * i, sx * w * 0.34, dz * 1.6)], [0.03, 0.032, 0.026, 0.008], MIDB, 'chest', fuse=None, mat=IC, n=4, sub=2, thr=20)
    m.chunk(Q(0.3, 0.0), (0.2, 0.17, 0.2), ICE, 'body', n=5, seed=9, mat='clear', bevel=0.0)
    # ---- the head: a wedge, far too big, all grin
    m.chunk(Hc + V((0, 0.02, 0.03)), (0.46, 0.4, 0.33), ICE, 'head', cuts=[((0, -0.145, 0.02), (0, -0.9, 0.44)), ((0.17, 0, -0.04), (0.82, -0.1, -0.56)), ((-0.17, 0, -0.04), (-0.82, -0.1, -0.56)), ((0, 0.1, 0.12), (0, 0.6, 0.8))], n=5, seed=8, low=MIDB, bevel=0.013, depth=(0.05, 0.12))
    fo = Hc + V((0, -0.128, 0.045)); fu = V((0, 0.44, 0.9)).normalized(); fn = V((0, -0.9, 0.44)).normalized()
    on = lambda x, z, h=0.0: fo + V((x, 0, 0)) + fu * z + fn * h
    m.chunk(Hc + V((0, -0.115, -0.135)), (0.33, 0.24, 0.085), ICE, 'jaw', rot=(6, 0, 0), cuts=[((0.1, -0.08, 0), (0.66, -0.75, 0)), ((-0.1, -0.08, 0), (-0.66, -0.75, 0))], n=3, seed=5, low=DEEP, bevel=0.012)
    m.fin([on(x, z, -0.004) for x, z in ((-0.17, -0.025), (-0.12, -0.085), (0, -0.115), (0.12, -0.085), (0.17, -0.025), (0.1, -0.05), (0, -0.062), (-0.1, -0.05))], 0.03, INKB, 'head', mat=IC, thr=40)      # the grin
    m.bx(Hc + V((0, -0.1, -0.095)), (0.27, 0.2, 0.02), INKB, 'jaw', mat=IC, bevel=0.0)
    for x, L_ in ((-0.135, 0.035), (-0.085, 0.055), (-0.03, 0.04), (0.028, 0.06), (0.085, 0.04), (0.132, 0.05)):
        icicle(m, on(x, -0.045 - 0.02 * (1 - (x / 0.15) ** 2), 0.012), L_, 0.0185, 'head', FROST, mat=IC, d=-fu - fn * -0.1, n=4)
    for x, L_ in ((-0.105, 0.05), (-0.05, 0.036), (0.0, 0.052), (0.055, 0.034), (0.108, 0.055)):
        icicle(m, Hc + V((x, -0.222 + 0.35 * abs(x), -0.1)), L_, 0.017, 'jaw', FROST, mat=IC, d=(0, -0.12, 1), n=4)
    for sx, nm in ((1, 'L'), (-1, 'R')):
        s = 1.0 if sx > 0 else 0.82                                                                         # one eye always a little narrower
        eye = ((0.03, 0.022), (0.075, 0.006), (0.15, 0.03), (0.172, 0.085 * s + 0.01), (0.11, 0.09 * s), (0.045, 0.05))
        m.fin([on(sx * x, z, 0.004) for x, z in eye][::sx], 0.016, INKB, 'head', mat=IC, thr=50)
        m.fin([on(sx * (0.1 + (x - 0.1) * 0.7), 0.048 + (z - 0.048) * 0.68, 0.016) for x, z in eye][::sx], 0.018, COLD, 'head', mat='glow', thr=50)
        m.chunk(on(sx * 0.1, 0.108 if sx > 0 else 0.092, 0.03), (0.2, 0.07, 0.055), PALE, 'head', rot=(-26, sx * -22, sx * -8), n=3, seed=20 + sx, bevel=0.009)
        # ears like a bat's, if a bat were a bag of cubes
        e0 = Hc + V((sx * 0.17, 0.02, 0.03)); e1 = Hc + V((sx * 0.5, 0.12, 0.2 if sx > 0 else 0.15))
        blade(m, [e0, e0.lerp(e1, 0.35) + V((0, 0, 0.035)), e0.lerp(e1, 0.7) + V((0, 0, 0.02)), e1], [0.045, 0.085, 0.05, 0.0], 0.055, ICE, 'ear' + nm, side=(0.0, -0.35, 1), mat='clear', thr=20)
        blade(m, [e0, e0.lerp(e1, 0.4) + V((0, -0.01, 0.03)), e0.lerp(e1, 0.8) + V((0, 0, 0.01))], [0.03, 0.036, 0.0], 0.03, MIDB, 'ear' + nm, side=(0, -0.35, 1), mat=IC, thr=20)
    icicle(m, on(0, 0.03, 0.0), 0.19, 0.034, 'head', PALE, mat='clear', d=(0.06, -0.75, -0.55), n=5)
    icicle(m, on(0, 0.03, 0.0), 0.12, 0.017, 'head', MIDB, mat=IC, d=(0.06, -0.75, -0.55), n=4)
    # ---- arms and legs: a dark rod with the light running down it, inside clear shards
    for sx, nm in ((1, 'L'), (-1, 'R')):
        sh, el, wr, d2 = r.sh[sx], r.el[sx], r.wr[sx], r.d2[sx]
        m.chunk(sh + V((sx * 0.0, 0, 0.0)), (0.17, 0.17, 0.15), ICE, 'arm' + nm, rot=(10, sx * 30, 0), n=5, seed=30 + sx, low=MIDB, bevel=0.009)
        crystal(m, sh + V((sx * 0.02, 0.02, 0.03)), sh + V((sx * 0.14, 0.09, 0.22)), 0.045, PALE, 'arm' + nm, mat='clear'); crystal(m, sh + V((sx * 0.05, -0.01, 0.0)), sh + V((sx * 0.21, 0.02, 0.1)), 0.034, PALE, 'arm' + nm, mat='clear')
        rod(m, sh, el, 0.02, 0.018, COLD, 'arm' + nm, n=4, mat='run'); rod(m, sh.lerp(el, 0.12), el, 0.052, 0.042, ICE, 'arm' + nm, tw=20 * sx)
        rod(m, el, wr, 0.02, 0.022, COLD, 'fore' + nm, n=4, mat='run'); rod(m, el, wr + d2 * 0.02, 0.055, 0.075, ICE, 'fore' + nm, belly=1.05, tw=40)
        m.chunk(el, (0.09, 0.09, 0.09), MIDB, 'fore' + nm, rot=(20, 30, 10), n=4, seed=36 + sx, low=DEEP, bevel=0.0); crystal(m, el - d2 * 0.0, el - d2 * 0.17 + V((sx * 0.05, 0.05, 0)), 0.034, PALE, 'fore' + nm, mat='clear')
        F = Fr(wr + d2 * 0.05, frame_zy(d2, (0, -1, 0.2)).to_4x4()); m.chunk(F.o, (0.13, 0.1, 0.11), ICE, 'fore' + nm, rot=F.R, n=5, seed=50 + sx, low=MIDB, bevel=0.009)
        for i, (x, y) in enumerate(((-0.05, 0.03), (0.0, 0.045), (0.05, 0.03), (sx * -0.07, -0.02))):
            k = 0.12 if i == 3 else 0.17; blade(m, [F.p(x, y, 0.03), F.p(x * 1.5, y + 0.05, k * 0.55), F.p(x * 1.45, y + 0.03, k)], [0.018, 0.021, 0.0], 0.024, FROST, 'fore' + nm, side=F.d(1, 0, 0), mat=IC, thr=30)
        hj, kn, an = r.hj[sx], r.kn[sx], r.an[sx]; D = Matrix.Rotation(rad(sx * r.turn), 3, 'Z'); q = lambda x, y, z, An=an, D=D: V((An.x, An.y, 0)) + D @ V((x, y, z))
        rod(m, hj, kn, 0.02, 0.018, COLD, 'leg' + nm, n=4, mat='run'); rod(m, hj, kn, 0.066, 0.05, ICE, 'leg' + nm, tw=15)
        m.chunk(kn + V((0, -0.01, 0)), (0.095, 0.1, 0.1), MIDB, 'shin' + nm, n=4, seed=70 + sx, low=DEEP, bevel=0.0); crystal(m, kn + V((0, -0.02, 0)), kn + V((sx * 0.03, -0.13, 0.08)), 0.034, PALE, 'shin' + nm, mat='clear')
        rod(m, kn, an, 0.018, 0.016, COLD, 'shin' + nm, n=4, mat='run'); rod(m, kn, an, 0.048, 0.04, ICE, 'shin' + nm, tw=35)
        m.chunk(q(0, -0.03, 0.05), (0.12, 0.17, 0.09), ICE, 'foot' + nm, rot=(0, 0, sx * r.turn), n=4, seed=80 + sx, low=DEEP, bevel=0.008)
        for x in (-0.04, 0.04):
            blade(m, [q(x, -0.08, 0.045), q(x * 1.5, -0.15, 0.04), q(x * 1.7, -0.23, 0.006)], [0.024, 0.024, 0.0], 0.026, FROST, 'foot' + nm, side=D @ V((1, 0, 0)), mat=IC, thr=30)
    # ---- tail
    t0, t1, t2, t3 = Pc + V((0, 0.08, 0)), Pc + V((0, 0.27, 0.03)), Pc + V((0.02, 0.42, 0.14)), Pc + V((0.05, 0.5, 0.34))
    rod(m, t0, t1, 0.055, 0.035, ICE, 'tail1'); rod(m, t0, t1, 0.02, 0.016, MIDB, 'tail1', n=4, mat=IC); rod(m, t1, t2, 0.036, 0.026, ICE, 'tail2'); blade(m, [t2, t2.lerp(t3, 0.4), t3], [0.02, 0.065, 0.0], 0.035, PALE, 'tail2', side=(1, 0, 0), mat='clear', thr=20)
    # ---- frost: hair straight up like it has seen the electricity bill, epaulettes, cuffs
    g = m.group('frost', voxel=0.018, tris=620, smooth=4)
    m.ell(Hc + V((0, 0.06, 0.165)), (0.19, 0.17, 0.075), FROST, 'hair', fuse=g, mat=SN); m.ell(Hc + V((0, 0.17, 0.05)), (0.15, 0.08, 0.13), FROST, 'hair', fuse=g, mat=SN)
    m.sculpt(g, s_lumps(9, 0.022))
    m.scatter('frost', 74, 0.25, 0.036, lambda p, n: V((p.x * 1.1 + 0.05, 0.42 + 1.2 * (p.y - Hc.y - 0.06), 1)), region=lambda p, n: 0.0 if n.z < -0.4 else 1.0, lift=0.55, bend=0.06, seed=3, spacing=0.05, tip=1.12, root=0.62, mat=SN, vary=0.45, soft=0.45, col=C('#dcebf6'), droop=(0, 0.6, 0.6))
    for sx, nm in ((1, 'L'), (-1, 'R')):
        g2 = m.group('fr' + nm, voxel=0.017, tris=130, smooth=4); m.ell(r.wr[sx] - r.d2[sx] * 0.06, (0.082, 0.082, 0.045), FROST, 'fore' + nm, rot=_align(r.d2[sx]), fuse=g2, mat=SN); m.sculpt(g2, s_lumps(14, 0.02, seed=sx + 5))
    tagcard(m, Hc + V((0.4, 0.06, 0.12)), 'earL', d=(0.1, -0.1, -1), side=(1, -0.3, 0), s=1.05, col=TAGC, string=0.05)

    glow = lambda t, f=1.0: {'core': P(s=1 + 0.10 * sn(t * 3) + 0.06 * sn(t * 7, 0.3))}
    hang = lambda t, k=1.0: {'tail1': R(6 * sn(t, 0.2) * k, 0, 14 * sn(t, 0.1) * k), 'tail2': R(8 * sn(t, 0.35) * k, 0, 18 * sn(t, -0.05) * k)}
    def idle(t):              # shivers, sniffs, and every so often a whole-body rattle
        ra = bump(t, 0.62, 0.68, 0.8); q = sn(t * 16) * ra
        return legs(m, merge({'body': T(0.02 * sn(t), 0, -0.02 + 0.012 * sn(t * 2), 2, 2 * sn(t), 5 * q), 'chest': R(3 * sn(t * 2, 0.1), 0, 4 * sn(t, 0.2) - 6 * q), 'head': R(-4 - 6 * bump(t, 0.2, 0.3, 0.45), 9 * sn(t, 0.3), 13 * sn(t, 0.1) + 8 * q), 'jaw': R(5 * sn(t * 2) + 9 * abs(sn(t * 8)) * ra, 0, 0),
            'hair': R(5 * q, 4 * sn(t * 2, 0.2), 0), 'earL': R(0, -9 * sn(t, 0.4) + 14 * bump(t, 0.32, 0.36, 0.44), 0), 'earR': R(0, 9 * sn(t, 0.3) - 14 * bump(t, 0.5, 0.54, 0.6), 0),
            'armL': R(5 * sn(t * 2, 0.2), 5 * sn(t), 0), 'armR': R(5 * sn(t * 2, 0.35), -5 * sn(t), 0), 'foreL': R(-8 + 8 * sn(t * 2, 0.4), 0, 0), 'foreR': R(-8 + 8 * sn(t * 2, 0.55), 0, 0)}, glow(t), hang(t)))
    m.clip('idle', 2.8, idle, True)
    gait(m, dur=0.5, step=0.62, lift=0.15, stance=0.5, bob=0.05, crouch=0.06, sway=0.03, lean=14, roll=5, yaw=12, arm=34, fore=24, bend=22, head=1.0, extra=lambda t: merge(glow(t), hang(t, 1.3), {'jaw': R(10 + 6 * sn(t * 2), 0, 0), 'earL': R(0, 14 + 8 * sn(t * 2), 0), 'earR': R(0, -14 - 8 * sn(t * 2), 0), 'hair': R(-10 + 6 * sn(t * 2, 0.3), 0, 0)}))
    WIND = {'body': T(0, 0.1, -0.05, -14, 0, 14), 'chest': R(-20, 0, 16), 'head': R(12, 0, -20), 'jaw': R(24, 0, 0), 'armR': R(-150, 20, 0), 'foreR': R(-40, 0, 0), 'armL': R(-60, -10, 0), 'foreL': R(-30, 0, 0), 'core': P(s=1.7), 'earL': R(0, 22, 0), 'earR': R(0, -22, 0), 'hair': R(-14, 0, 0), '@L': T(0, 0, 0), '@R': T(0, 0.06, 0), 'tail1': R(-20, 0, 0)}
    HIT = {'body': T(0, -0.26, -0.1, 24, 0, -14), 'chest': R(26, 0, -18), 'head': R(-34, 0, 18), 'jaw': R(30, 0, 0), 'armR': R(-34, -20, 0), 'foreR': R(10, 0, 0), 'armL': R(34, -20, 0), 'foreL': R(-20, 0, 0), 'core': P(s=0.8), 'earL': R(0, -18, 0), 'earR': R(0, 18, 0), 'hair': R(24, 0, 0), '@L': T(0, 0, 0), '@R': T(0, -0.3, 0), 'tail1': R(26, 0, 0), 'tail2': R(20, 0, 0)}
    m.clip('attack', 0.6, lambda t: legs(m, seq(t, [(0, {}), (0.3, WIND, 'o'), (0.44, HIT, 'I'), (0.58, HIT, 'o'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, merge(seq(t, [(0, {}), (0.22, {'body': T(0, 0.13, -0.04, -16, 0, 14), 'chest': R(-14, 0, 12), 'head': R(-22, 14, 10), 'jaw': R(30, 0, 0), 'armL': R(-30, -34, 0), 'armR': R(-30, 34, 0), 'earL': R(0, 30, 0), 'earR': R(0, -30, 0), 'hair': R(20, 0, 0), 'tail1': R(24, 0, 0)}, 'o'), (1, {})]), {'core': P(s=1 + 0.8 * abs(sn(t * 3)) * (1 - t))})), False)
    # death: the bulb pops, and it all comes apart like an ice tray hit on a counter
    fall_apart(m, {'body': ((0, 0.05, 0.09), (14, 8, 30), 0.0), 'chest': ((0.08, 0.16, 0.16), (72, 12, 40), 0.03), 'core': ((0.06, -0.55, 0.07), (80, 0, 0), 0.02), 'head': ((-0.26, -0.36, 0.17), (22, -38, 24), 0.08), 'jaw': ((-0.02, -0.72, 0.05), (0, 0, 70), 0.1),
        'armL': ((0.6, -0.2, 0.08), (0, 40, 10), 0.06), 'foreL': ((0.72, -0.46, 0.08), (40, 0, 40), 0.1), 'armR': ((-0.62, 0.1, 0.08), (0, -40, 0), 0.05), 'foreR': ((-0.8, -0.3, 0.08), (40, 0, -40), 0.09), 'legL': ((0.25, 0.3, 0.07), (70, 0, 30), 0.03), 'legR': ((-0.3, 0.42, 0.07), (70, 0, -20), 0.05),
        'tail1': ((0.1, 0.7, 0.06), (-10, 0, 40), 0.06), 'tail2': ((0.34, 0.85, 0.06), (-40, 0, -30), 0.1)}, dur=1.15, wobble='chest', extra=lambda t: {'core': P(s=max(0.05, 1 + 1.6 * bump(t, 0, 0.06, 0.16) - 0.95 * seg(t, 0.4, 0.8)))})


# ------------------------------------------------------------------ mon_freezer_yeti
# He went in for a ham and never came out. Fur frozen into icicles, a face with freezer burn, and the ham, which is now a club.

@model('mon_freezer_yeti', tris=9000, size=2.5)
def mon_freezer_yeti(m):
    b(m)
    FUR = C('#dfe8ee'); FURD = C('#5f7a94'); FACE = C('#3f6f9c'); FACED = C('#1f3f66'); BURN = C('#d9e6ee'); TUSK = C('#f3e8c4'); NAIL = C('#2c3644'); NOSE = C('#24405e')
    HAM = C('#e0586a'); RIND = C('#d0604e'); FAT = C('#f6dcc6'); BN = C('#f4ead0'); FU = 'srfw_fur'; HI = 'srfw_hide'
    m.alias = {'srfw_bone': HI, 'srfw_paper': HI, 'srfw_wax': HI, IC: SN}; m.cavity = 0.4
    r = skeleton(m, H=2.45, hip=0.34, hunch=32, y0=0.24, sh_w=0.52, sh_drop=0.02, hip_w=0.22, stance=1.35, knee=0.1, neck=-0.14, head_r=0.3, head_fwd=0.3, ua=0.46, fa=0.46, hand=0.2,
                 armR=dict(spread=34, swing=24, elbow=66, twist=-8), armL=dict(spread=26, swing=14, elbow=36, twist=8), turn=16, ball=0.2, heel=0.1)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc
    m.bone('jaw', Hc + V((0, -0.06, -0.1)), 'head'); m.bone('mane', Q(0.95, 0.1), 'chest'); m.bone('brow', Hc + V((0, -0.28, 0.14)), 'head')
    g = m.group('fur', voxel=0.03, tris=2100, smooth=3)
    m.ell(Q(0.78, 0.04), (0.56, 0.4, 0.42), FUR, 'chest', rot=(30, 0, 0), fuse=g, mat=FU); m.ell(Q(0.28, -0.06), (0.47, 0.42, 0.38), FUR, 'body', fuse=g, mat=FU); m.ell(Pc, (0.4, 0.34, 0.28), FUR, 'body', fuse=g, mat=FU)
    m.ell(Q(1.0, 0.12), (0.4, 0.32, 0.27), FUR, 'chest', fuse=g, mat=FU)
    m.ell(Hc + V((0, 0.07, 0.07)), (0.3, 0.28, 0.29), FUR, 'head', fuse=g, mat=FU); m.ell(Hc + V((0, -0.05, -0.15)), (0.29, 0.21, 0.18), FUR, 'jaw', fuse=g, mat=FU)
    for sx in (1, -1):
        nm = r.side(sx); sh, el, wr = r.sh[sx], r.el[sx], r.wr[sx]
        m.ell(sh, (0.27, 0.26, 0.26), FUR, 'arm' + nm, fuse=g, mat=FU); m.tube([sh, sh.lerp(el, 0.5), el], [0.22, 0.2, 0.18], FUR, 'arm' + nm, fuse=g, mat=FU, n=10); m.tube([el, el.lerp(wr, 0.55), wr], [0.185, 0.225, 0.17], FUR, 'fore' + nm, fuse=g, mat=FU, n=10)
        hj, kn, an = r.hj[sx], r.kn[sx], r.an[sx]
        m.tube([hj + V((0, 0, 0.05)), hj.lerp(kn, 0.6), kn], [0.23, 0.21, 0.18], FUR, 'leg' + nm, fuse=g, mat=FU, n=10); m.tube([kn, kn.lerp(an, 0.5), an + V((0, 0, 0.02))], [0.185, 0.2, 0.2], FUR, 'shin' + nm, fuse=g, mat=FU, n=10)
        m.ell(Hc + V((sx * 0.25, 0.02, -0.06)), (0.1, 0.15, 0.18), FUR, 'head', fuse=g, mat=FU)
    m.sculpt(g, s_bark(0.035, across=6, along=2.0, axis=(0, 0, 1), seed=5, plates=0.2)); m.sculpt(g, s_lumps(3, 0.025))
    m.paint(V((0, 0, 0)), (1.1, 1.1, 0.75), FURD, 0.75, group=g); m.paint(Q(0.3, -0.42), (0.3, 0.22, 0.4), C('#8fa8bc'), 0.7, group=g)
    m.paint(r.wr[1], 0.34, FURD, 0.7, group=g); m.paint(r.wr[-1], 0.34, FURD, 0.7, group=g); m.paint(Hc + V((0, -0.2, 0.0)), (0.33, 0.2, 0.33), FURD, 0.6, group=g)
    def flow(p, n):
        if p.z > Hc.z - 0.22 and (p - Hc).length < 0.46:
            return V((p.x * 1.8, 0.75, -0.45)) if p.y > Hc.y - 0.1 else V((p.x * 2.5, 0.1, -1))
        return V((p.x * 0.3, 0.12, -1))
    fr = lambda p, n: 0.0 if (n.y < -0.35 and (p - (Hc + V((0, -0.22, 0)))).length < 0.25) or n.z < -0.6 else 1.0
    m.scatter('fur', 300, 0.3, 0.062, flow, region=fr, lift=0.28, bend=0.55, seed=3, spacing=0.108, tip=1.25, root=0.58, soft=0.5, mat=FU, vary=0.35)
    # ---- the fur's ends have frozen: icicles under the arms, the belly, the chin
    rnd = random.Random(12)
    def fringe(c, d, n, L, bone, spread, rr=0.032):
        for i in range(n):
            u = (i + 0.5) / n * 2 - 1; p = V(c) + V(d) * u; icicle(m, p + V((0, 0, 0.03)), L * rnd.uniform(0.6, 1.15) * (1 - 0.35 * u * u), rr * rnd.uniform(0.8, 1.2), bone, PALE if i % 3 else ICE, d=(u * spread, rnd.uniform(-0.1, 0.1), -1))
    for sx in (1, -1):
        nm = r.side(sx); el, wr = r.el[sx], r.wr[sx]; ax = (wr - el) * 0.42
        fringe(el.lerp(wr, 0.45) + V((sx * 0.03, 0.05, -0.18)), ax, 6, 0.34, 'fore' + nm, 0.15, 0.034)
        fringe(r.sh[sx].lerp(el, 0.6) + V((sx * 0.06, 0.02, -0.17)), (r.sh[sx] - el) * 0.25, 3, 0.24, 'arm' + nm, 0.1)
    fringe(Q(0.02, -0.36), (0.3, 0, 0), 7, 0.26, 'body', 0.12)
    fringe(Hc + V((0, -0.22, -0.27)), (0.2, 0, 0), 7, 0.27, 'jaw', 0.25, 0.03)
    # the mane: a collar of ice standing off the shoulders
    for i in range(11):
        a = rad(-38 + 256 * i / 10); o = V((math.cos(a) * 0.52, 0.02 + math.sin(a) * 0.36, 0.0)); p = Q(1.0, 0.12) + o * 0.72 + V((0, 0, 0.08 + 0.05 * math.sin(a)))
        L_ = (0.46 + 0.16 * ((i * 7) % 3) / 2) * (0.72 + 0.4 * max(0, math.sin(a))); crystal(m, p, p + (o.normalized() * 0.75 + V((0, 0.12, 0.72))).normalized() * L_, 0.074, PALE if i % 2 else ICE, 'mane', mat='clear', n=5, tw=i * 31)
        if i % 2 == 0:
            crystal(m, p, p + (o.normalized() * 0.75 + V((0, 0.12, 0.72))).normalized() * L_ * 0.6, 0.032, MIDB, 'mane', mat=SN, n=4)
    # ---- face
    g = m.group('face', voxel=0.017, tris=1150, smooth=4)
    m.ell(Hc + V((0, -0.15, 0.03)), (0.225, 0.15, 0.2), FACE, 'head', fuse=g, mat=HI); m.cap(Hc + V((-0.16, -0.255, 0.12)), Hc + V((0.16, -0.255, 0.12)), 0.062, 0.062, FACE, 'brow', fuse=g, mat=HI)
    m.ell(Hc + V((0, -0.29, -0.03)), (0.15, 0.09, 0.085), FACE, 'head', fuse=g, mat=HI); m.ell(Hc + V((0, -0.375, 0.025)), (0.092, 0.05, 0.052), NOSE, 'head', fuse=g, mat=HI, sub=2)
    m.ell(Hc + V((0, -0.22, -0.165)), (0.215, 0.15, 0.085), FACE, 'jaw', fuse=g, mat=HI)
    for sx in (1, -1):
        nm = r.side(sx); an = r.an[sx]; D = Matrix.Rotation(rad(sx * r.turn), 3, 'Z'); q = lambda x, y, z, An=an, D=D: V((An.x, An.y, 0)) + D @ V((x, y, z))
        m.ell(Hc + V((sx * 0.12, -0.25, -0.01)), (0.085, 0.07, 0.07), FACE, 'head', fuse=g, mat=HI)
        m.ell(q(0, -0.1, 0.085), (0.17, 0.23, 0.09), FACED, 'foot' + nm, rot=(0, 0, sx * r.turn), fuse=g, mat=HI)
        for i in range(3):
            x = -0.105 + 0.105 * i; m.ell(q(x, -0.28, 0.06), (0.06, 0.08, 0.056), FACED, 'foot' + nm, fuse=g, mat=HI, sub=1); m.cone(q(x, -0.32, 0.065), q(x * 1.1, -0.42, 0.02), 0.035, 0.004, NAIL, 'foot' + nm, n=5, mat=HI)
    m.sculpt(g, s_wrinkle(Hc + V((0, -0.28, 0.14)), (0, 0.3, 1), 0.05, 0.010, 0.16)); m.sculpt(g, s_ridge(11, 0.008, seed=6))
    m.paint(Hc + V((0, -0.33, -0.095)), (0.21, 0.1, 0.035), INKB, 0.95, group=g)
    for c, rr in (((0.15, -0.27, 0.0), (0.075, 0.09, 0.06)), ((-0.1, -0.28, 0.15), (0.1, 0.09, 0.045)), ((-0.17, -0.2, -0.08), (0.06, 0.1, 0.06)), ((0.05, -0.31, -0.19), (0.08, 0.08, 0.04))):      # freezer burn: dry white maps
        m.paint(Hc + V(c), rr, BURN, 0.92, hard=0.62, group=g)
    for sx in (1, -1):
        eyeball(m, Hc + V((sx * 0.092, -0.275, 0.055)), 0.05, (sx * 0.12, -1, 0.28), 'head', glow='#ffb42a', lid=FACE, lid_ang=sx * 20, lid_drop=0.34, lidmat=HI); rivet(m, Hc + V((sx * 0.092, -0.322, 0.068)), (sx * 0.1, -1, 0.3), 0.016, BLACK, 'head', mat=HI)
        m.cone(Hc + V((sx * 0.135, -0.335, -0.14)), Hc + V((sx * 0.165, -0.385, 0.055)), 0.04, 0.006, TUSK, 'jaw', n=7, mat=HI)
        for x, L_ in ((0.085, 0.05), (0.04, 0.045)):
            m.cone(Hc + V((sx * x, -0.355, -0.135)), Hc + V((sx * x, -0.362, -0.135 + L_)), 0.02, 0.004, TUSK, 'jaw', n=4, mat=HI)
        icicle(m, Hc + V((sx * 0.038, -0.4, 0.0)), 0.1 if sx > 0 else 0.15, 0.02, 'head', C('#a8e4d0'))                  # nose: not talking about it
    # ---- hands
    g = m.group('hands', voxel=0.02, tris=620, smooth=3)
    cL = r.wr[1] + r.d2[1] * 0.12; F = Fr(cL, frame_zy(r.d2[1], (0, -1, 0.3)).to_4x4()); m.ell(cL, (0.13, 0.1, 0.13), FACED, 'foreL', rot=F.R, fuse=g, mat=HI)
    for i, x in enumerate((-0.11, 0.0, 0.11)):
        m.tube([F.p(x * 0.8, 0.02, 0.06), F.p(x * 1.35, 0.06, 0.18), F.p(x * 1.3, 0.14, 0.24)], [0.054, 0.05, 0.038], FACED, 'foreL', fuse=g, mat=HI, n=7, sub=2); m.cone(F.p(x * 1.3, 0.14, 0.245), F.p(x * 1.2, 0.23, 0.28), 0.032, 0.004, NAIL, 'foreL', n=5, mat=HI)
    grip = V((-0.36, 0.12, 0.93)).normalized(); hc = r.wr[-1] + r.d2[-1] * 0.11
    fist(m, hc, grip, r.d2[-1], 0.145, FACED, 'foreR', group='hands', mat=HI, thumb=-1)
    # ---- the ham
    H_ = Fr(hc, frame_zy(grip, (0, -1, 0.2)).to_4x4()); hg = m.group('ham', voxel=0.022, tris=900, smooth=3, cavity=0.3)
    m.lathe([(0, -0.2), (0.05, -0.19), (0.062, -0.13), (0.04, -0.06), (0.036, 0.14), (0, 0.15)], BN, 'foreR', base=hc, axis=grip, n=8, mat=HI, thr=60)
    for s_ in (1, -1):
        m.ball(H_.p(s_ * 0.045, 0, -0.2), 0.056, BN, 'foreR', mat=HI, sub=1)
    m.lathe([(0, 0.1), (0.075, 0.12), (0.115, 0.24), (0.215, 0.42), (0.29, 0.62), (0.29, 0.8), (0.235, 0.9), (0, 0.9)], RIND, 'foreR', base=hc, axis=grip, n=14, fuse=hg, mat='srfw_skin', scale=(1.12, 0.92, 1))
    def ham(P_, C_):                       # scored in diamonds, fat in the cuts
        q = (P_ - np.array(hc)) @ np.array(H_.R); a = np.arctan2(q[:, 1], q[:, 0]); z = q[:, 2]
        s1 = np.abs(np.sin(a * 3 + z * 11)); s2 = np.abs(np.sin(a * 3 - z * 11)); k = np.clip(1 - np.minimum(s1, s2) * 5.5, 0, 1) * (z > 0.3) * (z < 0.85)
        C_ = C_ + (np.array(FAT) - C_) * (k * 0.85)[:, None]; w = np.clip((z - 0.12) / 0.2, 0, 1)[:, None]; return np.array(C('#8a3a2a')) * (1 - w) + C_ * w
    m.pattern(hg, ham)
    top = H_.p(0, 0, 0.9); q = lambda a, k, h: H_.p(math.cos(a) * 0.262 * k * (1 + 0.05 * math.sin(3 * a + 1)), math.sin(a) * 0.215 * k * (1 + 0.05 * math.sin(3 * a + 1)), 0.9 + h)
    m.sheet(lambda u, v: q(math.tau * u, v, 0.016 - 0.012 * v ** 4), 18, 4, 0.02, HAM, 'foreR', mat=HI, closed=True, flip=True, thr=60, vc=lambda u, v: FAT if v > 0.85 else mix(HAM, light(HAM, 0.35), 0.5 + 0.5 * math.sin(v * 13 + 2 * math.sin(math.tau * u * 2))))
    m.lathe([(0.062, 0), (0.055, 0.03), (0.03, 0.03), (0.022, 0.012), (0, 0.01)], BN, 'foreR', base=H_.p(0.05, 0.02, 0.91), axis=grip, n=9, mat=HI, thr=40)
    g3 = m.group('rime', voxel=0.022, tris=330, smooth=4)
    m.ell(H_.p(0.03, 0.17, 0.72), (0.16, 0.08, 0.2), FROST, 'foreR', rot=H_.R, fuse=g3, mat=SN); m.ell(H_.p(-0.2, 0.0, 0.6), (0.08, 0.13, 0.15), FROST, 'foreR', rot=H_.R, fuse=g3, mat=SN); m.sculpt(g3, s_lumps(9, 0.03))
    for x, y, z, L_ in ((-0.3, 0.02, 0.62, 0.2), (-0.29, -0.08, 0.72, 0.26), (0.3, 0.04, 0.66, 0.18), (0.29, -0.06, 0.55, 0.24), (0.05, -0.27, 0.6, 0.2), (-0.12, -0.25, 0.72, 0.24)):
        icicle(m, H_.p(x, y, z), L_, 0.032, 'foreR')
    tagcard(m, H_.p(0.06, 0.05, 0.17), 'foreR', d=(0.1, -0.35, -1), side=(1, 0, 0), s=1.7, string=0.05, mat=HI)

    br = lambda t: {'mane': R(2.5 * sn(t * 2, 0.15), 0, 0)}
    m.clip('idle', 2.8, lambda t: legs(m, merge({'body': T(0.03 * sn(t), 0, -0.02 + 0.018 * sn(t * 2), 0, 1.8 * sn(t), 0), 'chest': R(3.5 * sn(t * 2, 0.08), 0, 3 * sn(t, 0.2)), 'head': R(-4 * sn(t * 2, 0.1) + 8 * bump(t, 0.5, 0.58, 0.72), 6 * sn(t, 0.2), 14 * sn(t, 0.1) - 14 * bump(t, 0.5, 0.58, 0.74)), 'jaw': R(5 + 5 * sn(t * 2, 0.15) + 14 * bump(t, 0.55, 0.62, 0.7), 0, 0), 'brow': T(0, 0, 0.012 * bump(t, 0.5, 0.56, 0.74)),
        'armL': R(4 * sn(t * 2, 0.25), 0, 4 * sn(t)), 'armR': R(3 * sn(t * 2, 0.3), 3 * sn(t), 0), 'foreR': R(-3 * sn(t * 2, 0.4), 0, 0)}, br(t))), True)
    gait(m, dur=0.8, step=1.25, lift=0.19, stance=0.55, bob=0.07, crouch=0.08, sway=0.07, lean=7, roll=7, yaw=11, arm=30, fore=14, bend=8, armk=(1, 0.35), head=0.9, extra=lambda t: merge(br(t), {'jaw': R(8 + 5 * sn(t * 2, 0.3), 0, 0), 'head': R(4 * sn(t * 2, 0.4), 0, 0)}))
    WIND = {'body': T(0, 0.14, 0.02, -20, 0, 12), 'chest': R(-22, 0, 18), 'head': R(8, 0, -22), 'jaw': R(28, 0, 0), 'armR': R(-128, 14, 0), 'foreR': R(-14, 0, 0), 'armL': R(-50, -26, 0), 'foreL': R(-24, 0, 0), '@L': T(0, 0, 0), '@R': T(0, 0.1, 0)}
    HIT = {'body': T(0, -0.24, -0.2, 26, 0, -12), 'chest': R(24, 0, -14), 'head': R(-38, 0, 16), 'jaw': R(22, 0, 0), 'armR': R(-6, -8, 0), 'foreR': R(58, 0, 0), 'armL': R(30, -24, 0), 'foreL': R(-12, 0, 0), '@L': T(0.03, 0, 0), '@R': T(-0.03, -0.3, 0), 'mane': R(8, 0, 0)}
    m.clip('attack', 0.66, lambda t: legs(m, seq(t, [(0, {}), (0.32, WIND, 'o'), (0.46, HIT, 'I'), (0.52, {**HIT, 'body': T(0, -0.24, -0.15, 22, 0, -12)}, 'o'), (0.62, HIT, 's'), (1, {})])), False)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.25, {'body': T(0, 0.12, -0.03, -10, -4, 12), 'chest': R(-10, 0, 10), 'head': R(-14, 12, 14), 'jaw': R(26, 0, 0), 'armL': R(-18, -16, 0), 'armR': R(-14, 12, 0), 'mane': R(-10, 0, 0)}, 'o'), (1, {})])), False)
    z = Pc.z; SIT = {'body': T(0, 0.12, -(z - 0.33), -10, 0, 0), 'chest': R(-4, 0, 0), 'head': R(6, 0, 0), 'legL': R(-74, -20, 0), 'shinL': R(12, 0, 0), 'legR': R(-74, 20, 0), 'shinR': R(12, 0, 0), 'armL': R(-6, -10, 0), 'armR': R(20, 10, 0), 'foreR': R(20, 0, 0), 'jaw': R(4, 0, 0)}
    END = {**SIT, 'body': T(0.3, 0.16, -(z - 0.42), -8, 82, 0), 'chest': R(6, 8, 0), 'head': R(10, 10, 0), 'jaw': R(18, 0, 0), 'armL': R(-50, 10, 0), 'armR': R(-50, 0, 60), 'foreR': R(84, 0, 0), 'legL': R(-50, -8, 0), 'legR': R(-60, -10, 0), 'shinR': R(40, 0, 0), 'shinL': R(20, 0, 0)}
    # death: sits down, looks at the ham, and goes over
    m.clip('death', 1.4, lambda t: seq(t, [(0, {}), (0.1, {'body': T(0, -0.02, 0.03, -10, 0, 0), 'armL': R(-60, -40, 0), 'jaw': R(30, 0, 0), 'head': R(-16, 0, 0)}, 'o'), (0.34, SIT, 'I'), (0.4, {**SIT, 'body': T(0, 0.12, -(z - 0.39), -12, 0, 0), 'head': R(-8, 0, 0)}, 'o'), (0.46, SIT, 'I'), (0.62, {**SIT, 'body': T(-0.02, 0.12, -(z - 0.33), -10, -6, 0), 'head': R(4, 0, -34), 'brow': T(0, 0, 0.02)}), (0.86, END, 'I'), (0.91, {**END, 'body': T(0.3, 0.16, -(z - 0.45), -8, 76, 0)}, 'o'), (1, END, 'I')]), False)


# ------------------------------------------------------------------ mon_icebound_cultist
# "Held for later." A shopper in the Cold Chain's robe, top half in a block of clear ice: the face is in there, awake, one palm
# flat on the inside. The free hand swings a shopping basket for a censer. The slippers are the ones they left the house in.

@model('mon_icebound_cultist', tris=9000, size=1.95)
def mon_icebound_cultist(m):
    b(m)
    ROBE = C('#7a2348'); ROBED = C('#3c1230'); TRIM = C('#e8b84a'); SKINC = C('#c9bfc4'); LIP = C('#5a6fa0'); HAIR = C('#5a3a26'); BASK = C('#d8301f'); SLIP = C('#f08ab0'); PAPERC = C('#f6efdc'); PEAC = C('#7ac043'); BOXC = C('#f0a020')
    CL = 'srfw_cloth'; SK = 'srfw_skin'; m.alias = {'srfw_paper': SK, 'srfw_iron': SK, IC: SN, 'srfw_wax': SK, 'gloss': SK, 'srfw_canvas': CL, 'srfw_fur': SN}
    r = skeleton(m, H=1.86, hip=0.44, hunch=9, y0=0.03, sh_w=0.2, sh_drop=0.03, hip_w=0.11, stance=1.3, knee=0.06, neck=0.06, head_r=0.2, head_fwd=0.05, ua=0.29, fa=0.27, hand=0.1,
                 armR=dict(spread=30, swing=38, elbow=52, twist=10), armL=dict(spread=24, swing=28, elbow=108, twist=18), turn=10)
    Q, Hc, S, Pc = r.Q, r.Hc, r.S, r.Pc
    m.bone('block', Q(0.8), 'chest'); m.bone('eyes', Hc + V((0, -0.17, 0.03)), 'head')
    # ---- robe
    g = m.group('robe', voxel=0.02, tris=1500, smooth=3)
    m.ell(Q(0.8), (0.215, 0.155, 0.2), ROBE, 'chest', fuse=g, mat=CL); m.ell(Q(0.4), (0.19, 0.15, 0.2), ROBE, 'body', fuse=g, mat=CL); m.ell(Pc, (0.2, 0.165, 0.15), ROBE, 'body', fuse=g, mat=CL)
    for sx in (1, -1):
        sleeve(m, g, r, sx, ROBE, rr=(0.1, 0.095, 0.095), fore=0.75 if sx > 0 else 0.95, mat=CL)
    wr, d2 = r.wr[-1], r.d2[-1]; m.tube([r.el[-1].lerp(wr, 0.3), r.el[-1].lerp(wr, 0.7) + V((0, 0, -0.03)), wr + V((0, 0, -0.06))], [0.09, 0.12, 0.145], ROBE, 'foreR', fuse=g, mat=CL, n=12)      # a wizard's sleeve
    m.sculpt(g, s_folds(Pc, 9, 0.012, 1.3, 0.7, seed=4)); m.paint(wr + d2 * 0.0 + V((0, 0, -0.06)), (0.17, 0.17, 0.06), TRIM, 0.8, group=g)
    wL = lambda u, v: {k: x for k, x in (('body', 1 - 0.72 * v), ('legL', 0.72 * v * (0.5 + 0.5 * math.cos(math.tau * u))), ('legR', 0.72 * v * (0.5 - 0.5 * math.cos(math.tau * u)))) if x > 0.01}
    skirt(m, Pc + V((0, 0.0, 0.1)), (0.2, 0.17), (0.4, 0.38), 0.86, ROBE, 'body', n=28, rows=8, k=9, amp=0.045, rag=0.16, mat=CL, th=0.02, wfn=wL, seed=3, tip=ROBED,
          vc=lambda u, v: TRIM if 0.7 < v < 0.8 else FROST if v > 0.95 else mix(ROBE, ROBED, min(1, v * 1.1) * (0.6 + 0.4 * math.sin(math.tau * u * 9))))
    m.belt('robe', Q(0.05, 0, 0, 0.09), (0, 0, 1), 0.05, TRIM, mat=CL, th=0.02)
    for x, L_ in ((-0.05, 0.3), (0.02, 0.24)):          # receipt sash: how long they have been waiting
        m.sheet(lambda u, v, x=x, L_=L_: V((x + 0.05 * u - 0.03 * v, -0.2 - 0.1 * v - 0.012 * math.sin(v * 9 + x * 40), Pc.z + 0.09 - L_ * v)), 1, 7, 0.006, PAPERC, 'body', mat='srfw_paper', thr=180, vc=lambda u, v: PAPERC)
    # ---- slippers
    g = m.group('slip', voxel=0.016, tris=560, smooth=4)
    for sx in (1, -1):
        nm = r.side(sx); an = r.an[sx]; D = Matrix.Rotation(rad(sx * r.turn), 3, 'Z'); q = lambda x, y, z, An=an, D=D: V((An.x, An.y, 0)) + D @ V((x, y, z))
        m.ell(q(0, -0.09, 0.065), (0.085, 0.16, 0.065), SLIP, 'foot' + nm, rot=(0, 0, sx * r.turn), fuse=g, mat=SN); m.cap(an, an + V((0, 0, 0.16)), 0.052, 0.055, SKINC, 'shin' + nm, fuse=g, mat=SN)
        for x in (-0.04, 0.04):
            m.tube([q(x, -0.17, 0.1), q(x * 1.3, -0.14, 0.18), q(x * 2.0, -0.09, 0.23 if x * sx > 0 else 0.17)], [0.022, 0.027, 0.012], SLIP, 'foot' + nm, fuse=g, mat=SN, n=6)
            m.ball(q(x * 0.9, -0.225, 0.085), 0.013, BLACK, 'foot' + nm, mat=SK, sub=1)
    # ---- the head, in there: hood thrown back, eyes as wide as they go
    f = m.group('face', voxel=0.0125, tris=1250, smooth=3)
    m.ell(Hc + V((0, 0.0, 0.03)), (0.155, 0.165, 0.195), SKINC, 'head', fuse=f, mat=SK); m.ell(Hc + V((0, -0.055, -0.115)), (0.115, 0.115, 0.095), SKINC, 'head', fuse=f, mat=SK); m.cap(S, Hc, 0.075, 0.08, SKINC, 'head', fuse=f, mat=SK)
    m.ell(Hc + V((0, -0.175, -0.01)), (0.03, 0.04, 0.05), SKINC, 'head', fuse=f, mat=SK); m.ell(Hc + V((0, -0.195, -0.03)), (0.036, 0.03, 0.026), SKINC, 'head', fuse=f, mat=SK)
    for sx in (1, -1):
        m.ell(Hc + V((sx * 0.16, 0.01, 0.0)), (0.022, 0.04, 0.055), SKINC, 'head', fuse=f, mat=SK); m.sculpt(f, s_groove([Hc + V((sx * 0.065, -0.17, 0.04))], 0.05, 0.03))
        m.ell(Hc + V((sx * 0.085, -0.13, -0.05)), (0.05, 0.04, 0.04), SKINC, 'head', fuse=f, mat=SK); m.paint(Hc + V((sx * 0.09, -0.16, -0.055)), 0.055, C('#c07a98'), 0.5, group=f)
        eyeball(m, Hc + V((sx * 0.065, -0.142, 0.045)), 0.05, (sx * 0.05, -1, 0.05), 'head', white=C('#f6f4ea'), iris=C('#f6f4ea'), pupil=0.3, glint=False, lid=SKINC, lid_drop=0.1, bag=0.16)
        m.ball(Hc + V((sx * 0.062, -0.19, 0.046)), 0.016, INKB, 'eyes', mat=SK, sub=1)
        m.tube([Hc + V((sx * 0.026, -0.172, 0.158)), Hc + V((sx * 0.07, -0.172, 0.146)), Hc + V((sx * 0.118, -0.142, 0.108))], [0.011, 0.015, 0.008], HAIR, 'head', fuse=None, mat=SK, n=5)
    m.sculpt(f, s_groove([Hc + V((0, -0.175, -0.115))], 0.042, 0.055)); m.paint(Hc + V((0, -0.16, -0.115)), (0.05, 0.06, 0.05), INKB, 1.0, hard=0.72, group=f)
    m.torus(Hc + V((0, -0.155, -0.113)), 0.044, 0.012, LIP, 'head', rot=(84, 0, 0), mat=SK, n=12, m=5); m.bx(Hc + V((0, -0.155, -0.083)), (0.05, 0.02, 0.018), FROST, 'head', mat=SK, bevel=0.004)
    m.scatter('face', 46, 0.14, 0.032, lambda p, n: V((p.x * 3, 0.5, -0.7)), region=lambda p, n: 1.0 if p.z > Hc.z + 0.125 or (p.y > Hc.y + 0.03 and p.z > Hc.z - 0.06) else 0.0, lift=0.25, bend=0.4, seed=5, spacing=0.036, col=HAIR, tip=1.5, mat=CL)
    m.sheet(lambda u, v: Hc + V((0.235 * math.cos(math.pi * (1.12 * u - 0.06)) * (0.75 + 0.35 * v), 0.0 + 0.2 * math.sin(math.pi * u) * (0.35 + 0.75 * v) + 0.02, -0.19 + 0.2 * v + 0.12 * math.sin(math.pi * u) * v)), 14, 3, 0.022, ROBE, 'chest', mat=CL, thr=180, vc=lambda u, v: TRIM if v > 0.9 else mix(ROBED, ROBE, v))        # hood, down
    # the left hand, flat on the inside of the ice
    pal = V((0.215, -0.235, Hc.z - 0.2)); g = m.group('hand', voxel=0.011, tris=520, smooth=3); w0 = r.wr[1]
    m.tube([w0 - r.d2[1] * 0.05, w0.lerp(pal, 0.6), pal + V((0, 0.02, -0.03))], [0.045, 0.036, 0.04], SKINC, 'block', fuse=g, mat=SK, n=8); m.ell(pal, (0.052, 0.022, 0.056), SKINC, 'block', fuse=g, mat=SK)
    for a, L_ in ((-26, 0.085), (-9, 0.105), (8, 0.108), (24, 0.09)):
        d = V((math.sin(rad(a)), 0, math.cos(rad(a)))); m.cap(pal + d * 0.045, pal + d * (0.045 + L_), 0.0155, 0.0135, SKINC, 'block', fuse=g, mat=SK, n=7)
    m.cap(pal + V((-0.035, 0, -0.01)), pal + V((-0.1, 0, 0.045)), 0.017, 0.014, SKINC, 'block', fuse=g, mat=SK, n=7); m.paint(pal + V((0, -0.03, 0)), (0.05, 0.03, 0.045), C('#d08aa0'), 0.6, group=g)
    # ---- the block
    bz = Hc.z - 0.12
    m.chunk((0.07, 0.17, bz + 0.04), (0.6, 0.2, 0.8), MIDB, 'block', rot=(0, -8, 4), cuts=[((0.2, 0, 0.24), (0.8, 0, 0.6)), ((-0.18, 0, 0.26), (-0.75, 0, 0.66)), ((0.2, 0, -0.24), (0.8, 0, -0.6)), ((-0.18, 0, -0.22), (-0.7, 0, -0.7))], n=6, seed=31, bevel=0.02, low=DEEP, depth=(0.03, 0.1))          # the back of it has gone deep blue: the face shows against it
    m.chunk((0.07, 0.02, bz), (0.84, 0.62, 1.0), ICE, 'block', rot=(0, -5, 4), cuts=[((0, -0.27, 0.0), (0, -0.99, 0.13)), ((-0.3, 0, -0.18), (-0.86, -0.1, -0.5)), ((0.33, 0, 0.36), (0.75, 0, 0.66)), ((0, 0.24, 0.3), (0, 0.8, 0.6)), ((-0.3, -0.1, 0.4), (-0.75, -0.2, 0.62))], n=5, seed=17, bevel=0.022, mat='clear', depth=(0.04, 0.1), edge=1.2)
    g = m.group('cap', voxel=0.024, tris=420, smooth=4); m.ell((0.0, 0.1, bz + 0.49), (0.2, 0.13, 0.04), FROST, 'block', fuse=g, mat=SN); m.ell((0.33, 0.12, bz + 0.36), (0.08, 0.11, 0.06), FROST, 'block', fuse=g, mat=SN); m.sculpt(g, s_lumps(6, 0.03))
    for x, y, L_, rr in ((0.4, -0.12, 0.3, 0.04), (0.33, -0.2, 0.2, 0.032), (0.24, -0.23, 0.34, 0.042), (0.13, -0.24, 0.18, 0.03), (0.02, -0.24, 0.26, 0.036), (-0.09, -0.22, 0.15, 0.028), (0.43, 0.08, 0.24, 0.036), (0.3, 0.24, 0.28, 0.04), (0.05, 0.26, 0.22, 0.036), (-0.14, 0.22, 0.16, 0.03)):
        icicle(m, (x, y, bz - 0.44 + 0.12 * max(0, -x)), L_, rr, 'block')
    for p0, p1, rr in (((0.38, 0.05, bz + 0.1), (0.62, 0.1, bz + 0.42), 0.07), ((0.36, 0.1, bz - 0.12), (0.6, 0.2, bz + 0.06), 0.055), ((0.2, 0.2, bz + 0.2), (0.32, 0.45, bz + 0.5), 0.065), ((-0.2, 0.16, bz + 0.25), (-0.36, 0.34, bz + 0.52), 0.055), ((0.02, 0.24, bz), (0.02, 0.5, bz + 0.2), 0.06)):
        crystal(m, p0, p1, rr * 1.25, ICE, 'block', mat='clear'); crystal(m, p0, V(p0).lerp(V(p1), 0.72), rr * 0.7, MIDB, 'block', mat=SN, n=4)
    # shelf label, frozen on
    F = Fr((-0.06, -0.3, bz - 0.27), (-10, 0, 4)); m.bx(F.o, (0.3, 0.014, 0.12), PAPERC, 'block', rot=F.R, mat=SK, bevel=0.003); m.bx(F.p(0, -0.009, 0.035), (0.29, 0.006, 0.042), BASK, 'block', rot=F.R, mat=SK, bevel=0.0)
    x = -0.13
    for w_ in (0.012, 0.024, 0.008, 0.016, 0.03, 0.008, 0.02, 0.012, 0.026):
        m.bx(F.p(x + w_ / 2, -0.009, -0.02), (w_, 0.006, 0.055), INKB, 'block', rot=F.R, mat=SK, bevel=0.0); x += w_ + 0.013
    tagcard(m, (0.42, -0.16, bz + 0.02), 'block', d=(0.05, -0.15, -1), side=(1, 0.3, 0), s=1.6, string=0.06)
    # ---- the free hand and its censer
    h = wr + d2 * 0.075; fist(m, h, (1, 0.1, 0), d2, 0.062, SKINC, 'foreR', group='hand', mat=SK)
    top = h + V((0, 0, -0.03)); m.bone('bask', top, 'foreR'); bcz = top.z - 0.46
    bx0 = V((top.x, top.y, bcz))
    for sx, sy in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
        a = top; b_ = bx0 + V((sx * 0.15, sy * 0.1, 0.13)); m.tube([a, b_], [0.008, 0.008], TRIM, 'bask', fuse=None, mat=SK, n=4, sub=3)
        m.bx(bx0 + V((sx * 0.128, sy * 0.086, 0.02)), (0.025, 0.025, 0.22), BASK, 'bask', rot=(sy * 8, sx * 8, 0), mat=SK, bevel=0.004)
    for z_, k in ((-0.085, 0.8), (0.0, 0.92), (0.12, 1.08)):
        for s_ in (1, -1):
            m.bx(bx0 + V((0, s_ * 0.092 * k, z_)), (0.29 * k, 0.014, 0.03), BASK, 'bask', mat=SK, bevel=0.003); m.bx(bx0 + V((s_ * 0.137 * k, 0, z_)), (0.014, 0.185 * k, 0.03), BASK, 'bask', mat=SK, bevel=0.003)
    for x_ in (-0.08, -0.027, 0.027, 0.08):
        for s_ in (1, -1):
            m.bx(bx0 + V((x_, s_ * 0.086, 0.01)), (0.014, 0.01, 0.2), dark(BASK, 0.8), 'bask', rot=(s_ * 7, 0, 0), mat=SK, bevel=0.0)
    m.bx(bx0 + V((0, 0, -0.095)), (0.23, 0.15, 0.015), dark(BASK, 0.6), 'bask', mat=SK, bevel=0.0)
    m.chunk(bx0 + V((0, 0, 0.03)), (0.2, 0.13, 0.17), COLD, 'bask', n=7, seed=8, mat='run', bevel=0.0)
    crystal(m, bx0 + V((0.03, 0, 0.08)), bx0 + V((0.07, -0.03, 0.27)), 0.045, COLD, 'bask', mat='run'); crystal(m, bx0 + V((-0.04, 0.02, 0.08)), bx0 + V((-0.1, 0.04, 0.23)), 0.036, COLD, 'bask', mat='run')
    m.bx(bx0 + V((0.09, -0.04, 0.13)), (0.03, 0.09, 0.15), BOXC, 'bask', rot=(0, 16, 0), mat=SK, bevel=0.004)

    look = lambda t: {'eyes': T(0.014 * (bump(t, 0.08, 0.12, 0.3) - bump(t, 0.36, 0.4, 0.62)), 0, 0.01 * bump(t, 0.68, 0.72, 0.9))}
    sw = lambda t, k=1.0, f=1: {'bask': R(12 * k * sn(t * f), 7 * k * sn(t * f, 0.25), 0)}
    m.clip('idle', 3.0, lambda t: legs(m, merge({'body': T(0.012 * sn(t), 0, 0.008 * sn(t * 2), 0, 1.6 * sn(t), 2 * sn(t, 0.2)), 'chest': R(1.5 * sn(t * 2, 0.1), 2 * sn(t, 0.1), 2 * sn(t, 0.3)), 'armR': R(-7 * sn(t, 0.7), 0, 0), 'foreR': R(-5 * sn(t, 0.6), 0, 0)}, look(t), sw(t))), True)
    gait(m, dur=0.86, step=0.62, lift=0.08, stance=0.6, bob=0.025, crouch=0.02, sway=0.045, lean=6, roll=6, yaw=6, arm=10, fore=4, bend=2, armk=(0, 1), head=0.0, extra=lambda t: merge(sw(t, 1.8), look(t)))
    WIND = {'body': T(0, 0.08, 0, -8, 0, -16), 'chest': R(-8, 0, -18), 'armR': R(-20, 34, 0), 'foreR': R(-16, 0, 0), 'bask': R(40, -40, 0), 'eyes': T(0.012, 0, 0.01), '@L': T(0, 0, 0), '@R': T(0, 0, 0)}
    HIT = {'body': T(0, -0.16, -0.05, 14, 0, 18), 'chest': R(8, 0, 20), 'armR': R(-78, -6, 0), 'foreR': R(16, 0, 0), 'bask': R(-46, 10, 0), 'eyes': T(-0.012, 0, -0.008), '@L': T(0, 0, 0), '@R': T(0, -0.24, 0)}
    m.clip('attack', 0.66, lambda t: legs(m, seq(t, [(0, {}), (0.32, WIND, 'o'), (0.48, HIT, 'I'), (0.62, {**HIT, 'bask': R(-86, 0, 0)}, 'o'), (1, {})])), False)
    # the blessing: basket up, round and round
    m.clip('cast', 1.2, lambda t: legs(m, {'body': T(0, 0, 0.012 * sn(t * 2), -7, 3 * sn(t), 0), 'chest': R(-6, 0, 3 * sn(t)), 'armR': R(-84 + 6 * sn(t), 0, -52), 'foreR': R(-4, 0, 0), 'bask': R(90 + 26 * sn(t), 28 * sn(t, 0.25), 0), 'eyes': T(0.012 * sn(t), 0, 0.012)}), True)
    m.clip('hit', 0.36, lambda t: legs(m, seq(t, [(0, {}), (0.24, {'body': T(0, 0.12, 0, -12, 5, 8), 'chest': R(-8, 6, 8), 'armR': R(-30, 30, 0), 'bask': R(34, 20, 0), 'eyes': T(0, 0, 0.014)}, 'o'), (1, {})])), False)
    # death: top-heavy, so it is timber; the block lands, skids, and the eyes look round once more
    z = Pc.z; END = {'body': T(0.05, 0.42, -(z - 0.24), -88, 0, 8), 'chest': R(2, 0, 0), 'legL': R(4, -6, 0), 'legR': R(10, 8, 0), 'shinL': R(6, 0, 0), 'shinR': R(4, 0, 0), 'armR': R(46, 34, 0), 'foreR': R(52, 0, 0), 'bask': R(20, 0, 40)}
    m.clip('death', 1.4, lambda t: merge(seq(t, [(0, {}), (0.14, {'body': T(0, -0.03, 0, 8, 4, 0), 'armR': R(-40, 30, 0), 'bask': R(30, 0, 0)}, 'o'), (0.26, {'body': T(0, 0.02, 0, -10, 0, 0), 'armR': R(-90, 40, 0)}), (0.5, END, 'I'), (0.56, {**END, 'body': T(0.05, 0.44, -(z - 0.29), -84, 0, 8)}, 'o'), (0.62, END, 'I'), (0.8, {**END, 'body': T(0.06, 0.52, -(z - 0.24), -88, 0, 12)}, 'o'), (1, {**END, 'body': T(0.06, 0.52, -(z - 0.24), -88, 0, 12)})]), {'eyes': T(0.014 * bump(t, 0.7, 0.75, 0.83) - 0.014 * bump(t, 0.83, 0.88, 0.96), 0, 0)}), False)


# ------------------------------------------------------------------ mon_glacial_skitterer
# Looks like a stalactite. Is not. A spider crab grown out of clear ice, light running down its legs, with the things it has
# caught frozen in its tail: a red mitten, fish fingers. The 'wait' clip hangs it from the roof with its legs folded round the thread.

@model('mon_glacial_skitterer', tris=8800, size=1.2)
def mon_glacial_skitterer(m):
    b(m); m.cavity = 0.4; m.dirt = (DEEP, 0, 0); m.cool = 0.05; m.sole = (0.0, 0.0); m.alias = {'srfw_crystal': IC}
    MIT = C('#e0342a'); FISH = C('#f0a03a')
    BZ = 0.62; m.bone('body', (0, 0, BZ)); m.bone('abd', (0, 0.2, BZ + 0.03), 'body'); m.bone('mouth', (0, -0.3, BZ - 0.04), 'body'); m.bone('thread', (0, -0.3, BZ), 'body')
    # ---- the shell: a dark arrowhead under a clear one
    m.chunk((0, 0.0, BZ + 0.01), (0.46, 0.6, 0.17), DEEP, 'body', cuts=[((0.13, -0.16, 0), (0.75, -0.66, 0)), ((-0.13, -0.16, 0), (-0.75, -0.66, 0))], n=5, seed=3, low=INKB, bevel=0.01)
    m.chunk((0, 0.0, BZ + 0.06), (0.56, 0.68, 0.28), ICE, 'body', cuts=[((0.17, -0.22, 0), (0.75, -0.62, 0.1)), ((-0.17, -0.22, 0), (-0.75, -0.62, 0.1)), ((0, -0.2, 0.06), (0, -0.6, 0.8)), ((0.16, 0, 0.06), (0.66, 0, 0.75)), ((-0.16, 0, 0.06), (-0.66, 0, 0.75))], n=5, seed=12, bevel=0.012, mat='clear')
    m.lathe([(0, -0.17), (0.045, -0.08), (0.06, 0.02), (0.035, 0.12), (0, 0.2)], COLD, 'body', base=(0, 0.02, BZ + 0.09), axis=(0, 1, 0.12), n=6, mat='glow', thr=30)
    for i, (x, y, L_, rr) in enumerate(((0, -0.06, 0.2, 0.05), (0.13, 0.02, 0.17, 0.045), (-0.13, 0.02, 0.19, 0.045), (0.0, 0.14, 0.27, 0.058), (0.18, 0.16, 0.2, 0.045), (-0.18, 0.16, 0.18, 0.045))):
        p = V((x, y, BZ + 0.15 - 0.25 * abs(x))); crystal(m, p, p + V((x * 0.9, 0.12, L_)), rr, PALE, 'body', mat='clear', n=5, tw=i * 40)
    # ---- the tail: the stalactite itself, and what is in it
    ax = V((0, 0.8, 0.6)).normalized(); a0 = V((0, 0.2, BZ + 0.04)); A = Fr(a0, frame_zy(ax, (0, -0.6, 0.8)).to_4x4()); LA = 0.98
    m.lathe([(0, -0.03), (0.13, 0.0), (0.215, 0.14), (0.205, 0.3), (0.15, 0.48), (0.105, 0.62), (0.06, 0.8), (0, LA)], ICE, 'abd', base=a0, axis=ax, n=7, mat='clear', thr=20)
    for i in range(7):
        a = math.tau * i / 7 + 0.3; k = 0.16 + 0.05 * (i % 3); p = A.p(math.cos(a) * 0.17, math.sin(a) * 0.17, k); crystal(m, p, p + A.d(math.cos(a) * 0.1, math.sin(a) * 0.1, 0.3 + 0.12 * (i % 2)), 0.055, PALE, 'abd', mat='clear', n=5, tw=i * 25)
    rod(m, A.p(0, 0, 0.02), A.p(0.0, 0, 0.12), 0.07, 0.05, MIDB, 'abd', mat=IC, n=5); rod(m, A.p(0, 0, 0.5), A.p(0, 0, 0.9), 0.034, 0.012, COLD, 'abd', mat='run', n=4)
    with m.st(aok=0.3):
        g = m.group('mit', voxel=0.013, tris=330, smooth=3); m.ell(A.p(0.01, 0.03, 0.24), (0.085, 0.05, 0.1), MIT, 'abd', rot=A.R, fuse=g, mat=SN); m.cap(A.p(0.07, 0.03, 0.2), A.p(0.135, 0.04, 0.27), 0.034, 0.03, MIT, 'abd', fuse=g, mat=SN); m.cyl(A.p(0.0, 0.03, 0.11), A.p(0.0, 0.03, 0.17), 0.075, FROST, 'abd', n=10, mat=SN)
        m.bx(A.p(-0.06, -0.06, 0.36), (0.045, 0.035, 0.16), FISH, 'abd', rot=A.r((20, 14, 10)), mat=SN, bevel=0.01); m.bx(A.p(0.04, -0.05, 0.44), (0.042, 0.034, 0.14), FISH, 'abd', rot=A.r((-10, -20, 30)), mat=SN, bevel=0.01)
    # ---- the face: two eyes on stalks that do not agree, a mouth of tongs
    for sx, nm, L_, rr in ((1, 'L', 0.24, 0.062), (-1, 'R', 0.18, 0.05)):
        e0 = V((sx * 0.085, -0.27, BZ + 0.08)); e1 = e0 + V((sx * 0.07, -0.07, L_)); m.bone('eye' + nm, e0, 'body')
        rod(m, e0, e1, 0.024, 0.02, MIDB, 'eye' + nm, mat=IC, n=5); ed = V((sx * 0.12, -1, 0.42)); eyeball(m, e1 + V((0, 0, rr * 0.6)), rr, ed, 'eye' + nm, glow=COLD, lid=ICE, lid_ang=sx * 14, lid_drop=0.24 if sx > 0 else 0.4, lidmat=IC)
        dn = ed.normalized(); rivet(m, e1 + V((0, 0, rr * 0.6)) + dn * rr * 0.96, dn, rr * 0.36, INKB, 'eye' + nm, mat=IC, k=7)
        for i, (x, z_) in enumerate(((0.045, 0.045), (0.1, 0.02), (0.13, 0.065))):
            m.ball((sx * x, -0.318 + 0.22 * x, BZ + z_), 0.017 - 0.002 * i, COLD, 'body', mat='glow', sub=1)
        m.bone('jaw' + nm, (sx * 0.07, -0.3, BZ - 0.02), 'mouth')
        blade(m, [(sx * 0.07, -0.29, BZ - 0.02), (sx * 0.135, -0.4, BZ - 0.05), (sx * 0.1, -0.5, BZ - 0.1), (sx * 0.015, -0.53, BZ - 0.15)], [0.036, 0.042, 0.03, 0.0], 0.034, FROST, 'jaw' + nm, side=(0, 0.2, 1), mat=IC, thr=30)
        for k in (0.4, 0.62):
            p = V((sx * (0.12 - 0.05 * k), -0.32 - 0.24 * k, BZ - 0.02 - 0.13 * k)); m.cone(p, p + V((-sx * 0.05, 0.0, -0.01)), 0.014, 0.002, FROST, 'jaw' + nm, n=4, mat=IC)
        # tongs
        s0, s1, s2 = V((sx * 0.2, -0.24, BZ)), V((sx * 0.42, -0.52, BZ + 0.24)), V((sx * 0.3, -0.84, BZ + 0.04)); m.bone('arm' + nm, s0, 'body'); m.bone('fore' + nm, s1, 'arm' + nm); m.bone('pin' + nm, s2, 'fore' + nm)
        rod(m, s0, s1, 0.02, 0.018, COLD, 'arm' + nm, n=4, mat='run'); rod(m, s0, s1, 0.045, 0.04, ICE, 'arm' + nm); m.chunk(s1, (0.1, 0.1, 0.1), MIDB, 'fore' + nm, rot=(20, 20, 40), n=4, seed=14 + sx, low=DEEP, bevel=0.0)
        rod(m, s1, s2, 0.02, 0.022, COLD, 'fore' + nm, n=4, mat='run'); rod(m, s1, s2, 0.05, 0.06, ICE, 'fore' + nm)
        dd = (s2 - s1).normalized(); up = V((0, 0, 1)); up = (up - dd * up.dot(dd)).normalized(); side = dd.cross(up)
        for u, bn, L2 in ((1, 'fore' + nm, 0.34), (-1, 'pin' + nm, 0.3)):
            blade(m, [s2, s2 + dd * 0.12 + up * u * 0.09, s2 + dd * 0.25 + up * u * 0.07, s2 + dd * L2 + up * u * 0.005], [0.042, 0.075, 0.045, 0.0], 0.05, MIDB if u > 0 else DEEP, bn, side=up, mat=IC, thr=20)
        m.chunk(s2, (0.12, 0.12, 0.12), DEEP, 'fore' + nm, rot=(40, 10, 0), n=4, seed=24 + sx, low=DEEP, bevel=0.0)
    # ---- six legs like curtain rails
    LEGS = []
    for i, (ang, kr, kz, ar) in enumerate(((-34, 0.62, 1.05, 1.08), (6, 0.62, 1.1, 1.04), (46, 0.62, 1.04, 1.12))):
        for sx in (1, -1):
            nm = '%s%d' % ('L' if sx > 0 else 'R', i); d = V((sx * math.cos(rad(ang)), math.sin(rad(ang)), 0)); o = V((0, 0.02, 0))
            hip, knee, ank, tip = o + d * 0.2 + V((0, 0, BZ)), o + d * kr + V((0, 0, kz)), o + d * ar + V((0, 0, 0.17)), o + d * (ar + 0.045) + V((0, 0, 0.004))
            m.bone('leg' + nm, hip, 'body'); m.bone('shin' + nm, knee, 'leg' + nm); m.bone('foot' + nm, ank, 'shin' + nm); LEGS.append((nm, sx, i, d))
            m.chunk(hip, (0.12, 0.12, 0.1), MIDB, 'leg' + nm, rot=(0, 0, ang * sx), n=4, seed=100 + i * 2 + sx, low=DEEP, bevel=0.0)
            rod(m, hip, knee, 0.021, 0.019, COLD, 'leg' + nm, n=4, mat='run'); rod(m, hip, knee - (knee - hip).normalized() * 0.03, 0.05, 0.042, ICE, 'leg' + nm, tw=20 * i)
            u = (knee - hip).normalized(); m.chunk(knee, (0.12, 0.12, 0.13), DEEP, 'shin' + nm, rot=(15, 25, ang * sx), n=4, seed=120 + i * 2 + sx, low=DEEP, bevel=0.0); crystal(m, knee - u * 0.02, knee + u * 0.14 + V((0, 0, 0.09)), 0.042, PALE, 'shin' + nm, mat='clear')
            w = (ank - knee); rod(m, knee, ank, 0.02, 0.013, COLD, 'shin' + nm, n=4, mat='run'); rod(m, knee + w * 0.03, knee.lerp(ank, 0.62), 0.05, 0.036, ICE, 'shin' + nm, tw=15); rod(m, knee.lerp(ank, 0.56), ank, 0.034, 0.02, PALE, 'shin' + nm)
            m.cone(ank + V((0, 0, 0.03)), tip, 0.03, 0.002, FROST, 'foot' + nm, n=5, mat=IC)
            p = knee.lerp(ank, 0.3); q = V((0, 0, 1)).cross(w).normalized(); crystal(m, p, p + d * 0.12 + V((0, 0, 0.06)) + q * 0.02 * sx, 0.026, PALE, 'shin' + nm, mat='clear', n=4)
    m.lathe([(0, 0), (0.012, 0), (0.03, 0.05), (0, 0.05)], PALE, 'thread', base=(0, -0.3, BZ), axis=(0, -1, 0), n=5, mat='clear')
    NM = [l[0] for l in LEGS]
    hide = {'thread': P(s=0.01)}
    ik = lambda pose: legs(m, merge(pose, hide), sides=NM)

    def idle(t):              # the eyes look at different things; now and then a leg tests the ice
        p = {'body': T(0.01 * sn(t), 0, 0.02 * sn(t * 2), 2 * sn(t, 0.2), 0, 4 * sn(t)), 'abd': R(4 * sn(t * 2, 0.2), 0, 7 * sn(t, 0.1)), 'eyeL': R(12 * sn(t, 0.3), 14 * sn(t), 0), 'eyeR': R(-12 * sn(t * 2, 0.1), 14 * sn(t, 0.45), 0),
             'jawL': R(0, 0, -14 * abs(sn(t * 3))), 'jawR': R(0, 0, 14 * abs(sn(t * 3, 0.1))), 'armL': R(6 * sn(t, 0.1), 0, 6 * sn(t)), 'armR': R(6 * sn(t, 0.4), 0, 6 * sn(t)), 'pinL': R(18 * bump(t, 0.2, 0.25, 0.3) + 18 * bump(t, 0.3, 0.35, 0.4), 0, 0), 'pinR': R(18 * bump(t, 0.66, 0.71, 0.76), 0, 0)}
        for nm, a, h in (('L0', 0.12, 0.16), ('R1', 0.45, 0.12), ('L2', 0.7, 0.12)):
            k = bump(t, a, a + 0.035, a + 0.07) + bump(t, a + 0.07, a + 0.105, a + 0.14); p['@' + nm] = T(0, 0, h * k)
        return ik(p)
    m.clip('idle', 2.6, idle, True)

    def move(t):              # three down, three up, and all of it too fast
        p = {'body': T(0.012 * sn(t), 0, -0.05 + 0.02 * sn(t * 2), 5, 3 * sn(t), 5 * sn(t)), 'abd': R(5 * sn(t * 2, 0.2), 0, -9 * sn(t)), 'eyeL': R(-14, 5 * sn(t * 2), 0), 'eyeR': R(-14, 5 * sn(t * 2, 0.3), 0), 'armL': R(-10 + 8 * sn(t), 0, 0), 'armR': R(-10 - 8 * sn(t), 0, 0), 'jawL': R(0, 0, -10 - 8 * sn(t * 2)), 'jawR': R(0, 0, 10 + 8 * sn(t * 2))}
        for nm, sx, i, d in LEGS:
            ph = ((i + (0 if sx > 0 else 1)) % 2) * 0.5 + 0.04 * i; f = feet_at(t + ph, 0.52, 0.24, 0.52, 0, 0); p['@' + nm] = f
        return ik(p)
    m.clip('move', 0.42, move, True)

    def attack(t):            # rears, shows you the tongs, and shuts them on you
        w = bump(t, 0.0, 0.26, 0.4); k = seg(t, 0.3, 0.43) * (1 - seg(t, 0.6, 1.0)); sh = seg(t, 0.4, 0.46) * (1 - seg(t, 0.62, 0.9))
        p = {'body': T(0, 0.12 * w - 0.34 * k, 0.16 * w - 0.12 * k, -26 * w + 15 * k, 0, 0), 'abd': R(26 * w - 22 * k, 0, 0), 'eyeL': R(-20 * w + 14 * k, 0, 0), 'eyeR': R(-20 * w + 14 * k, 0, 0), 'jawL': R(0, 0, 32 * w - 10 * k), 'jawR': R(0, 0, -32 * w + 10 * k)}
        for nm, sx in (('L', 1), ('R', -1)):
            p['arm' + nm] = R(-46 * w + 10 * k, 0, sx * 28 * w - sx * 16 * k); p['fore' + nm] = R(-22 * w + 6 * k, 0, sx * 20 * w - sx * 26 * k); p['pin' + nm] = R(48 * (w + k) * (1 - sh), 0, 0)
        for nm, sx, i, d in LEGS:
            if i == 0:
                p['@' + nm] = T(0.05 * sx * w, 0.02 * w - 0.3 * k, 0.42 * w)
        return ik(p)
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = bump(t, 0.0, 0.2, 1.0)
        p = {'body': T(0, 0.12 * k, -0.18 * k, -10 * k, 8 * k, 9 * k), 'abd': R(24 * k, 0, 12 * k), 'eyeL': R(40 * k, 30 * k, 0), 'eyeR': R(46 * k, -30 * k, 0), 'armL': R(-30 * k, 0, 24 * k), 'armR': R(-30 * k, 0, -24 * k)}
        return ik(p)
    m.clip('hit', 0.36, hit, False)

    # waiting: a stalactite with a very slow turn. The legs are folded up round the thread, the eyes are shut but one
    def wait(t):
        up = 1.72; p = {'body': T(0, 0.28, up - BZ, -90, 0, 5 * sn(t)), 'abd': R(-36.9, 2 * sn(t, 0.2), 0), 'eyeL': R(-64 + 26 * bump(t, 0.55, 0.62, 0.8), 0, 0), 'eyeR': R(-70, 0, 0), 'armL': R(-24, 0, -34), 'armR': R(-24, 0, 34), 'foreL': R(-14, 0, -14), 'foreR': R(-14, 0, 14), 'thread': P(s=(1, 110, 1))}
        for nm, sx, i, d in LEGS:
            f = m.bones['foot' + nm][0]; a = rad((-60, 0, 60)[i]); tw = 0.03 * bump(t, 0.3 + 0.1 * i, 0.34 + 0.1 * i, 0.4 + 0.1 * i) * (sx > 0)
            g_ = V((sx * (0.09 + tw) * math.cos(a), 0.0 + 0.1 * math.sin(a), up + 1.2 + 0.1 * i)); p['@' + nm] = T(*(g_ - f), 180, 0, 0)
        return legs(m, p, sides=NM)
    m.clip('wait', 3.6, wait, True)

    def death(t):             # rolls over and folds like a clothes airer; the tail rings on the floor
        up = bump(t, 0.0, 0.14, 0.34); a = seg(t, 0.1, 0.42); c = seg(t, 0.3, 0.6); bo = bump(t, 0.42, 0.5, 0.6)
        p = {'body': T(0, 0, 0.3 * up - 0.3 * a + 0.05 * bo, 0, 172 * a, 16 * a), 'abd': R(34 * a - 6 * bo, 0, 10 * a), 'eyeL': R(50 * a, 0, 0), 'eyeR': R(20 * a, 40 * a, 0), 'armL': R(-30 * c, 0, 40 * c), 'armR': R(-20 * c, 0, -50 * c), 'pinL': R(30 * c, 0, 0)}
        p = legs(m, merge(p, hide), sides=NM) if a < 1e-6 else merge(p, hide)
        for nm, sx, i, d in LEGS:
            q = d.cross(V((0, 0, 1))); tw = bump(t, 0.72, 0.78, 0.88) * (nm == 'R1') + 0.05 * sn(t * 9, i * 0.3) * (1 - c) * a
            for bn, ang in (('leg' + nm, -58 * c * (1 - 0.6 * tw)), ('shin' + nm, 20 * a * (1 - c) - 74 * c * (1 - tw)), ('foot' + nm, -20 * c)):
                M_ = Matrix.Rotation(rad(ang), 3, q); e = M_.to_euler('XYZ'); p[bn] = R(*[math.degrees(x) for x in e])
        return p
    m.clip('death', 1.2, death, False)
