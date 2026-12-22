"""mon_ember_hound: the Ember Warehouse's guard dog (docs/DUNGEONS-2.md). A pallet that caught fire and took it personally:
charred slats for ribs with the fire inside them, four-by-four legs bolted at the joints, nails for teeth and claws, a low heavy
head, and a mane of its own smoke that streams off the shoulders when it runs."""
import math
from monlib_a import *
from ember_kit import *

CHAR = C('#241c20')


def turn(z, x):
    """Rotation with local Z along z and local X near x."""
    z = V(z).normalized(); x = V(x); x = (x - z * x.dot(z)).normalized(); return Matrix((x, z.cross(x), z)).transposed()


@beast('mon_ember_hound', tris=8800, size=1.2)
def mon_ember_hound(m):
    WD = C('#8a5a34'); WD2 = C('#b98250'); NAIL = C('#b4bcc4'); IRONC = C('#5a5f68'); ASH = C('#6a666c'); SMK = C('#1d1a1f'); LAB = C('#f1ead6'); INK = C('#7a1c14'); LIT = C('#d9481a')
    h = lambda x, y, z: V((x * 1.2, y - 0.12, z - 0.15))                     # the head hangs low, in front of the mane and not under it
    m.bone('body', (0, 0.26, 0.72)); m.bone('chest', (0, -0.02, 0.78), 'body'); m.bone('neck', (0, -0.3, 0.86), 'chest'); m.bone('head', h(0, -0.46, 0.99), 'neck')
    m.bone('jaw', h(0, -0.58, 0.9), 'head'); m.bone('earL', h(0.15, -0.48, 1.12), 'head'); m.bone('earR', h(-0.15, -0.48, 1.12), 'head')
    MB = [(0, -0.26, 1.0), (0, -0.02, 1.18), (0, 0.24, 1.32), (0, 0.42, 1.42)]
    for i, p in enumerate(MB):
        m.bone('mane%d' % (i + 1), p, 'mane%d' % i if i else 'chest')
    TL = [(0, 0.6, 0.8), (0, 0.78, 0.86), (0, 0.94, 0.98), (0, 1.06, 1.12)]
    m.bone('tail1', TL[0], 'body'); m.bone('tail2', TL[1], 'tail1'); m.bone('tail3', TL[2], 'tail2')
    m.bone('fire', (0, 0.1, 0.92), 'chest'); m.bone('fireB', (0, 0.4, 0.88), 'body'); m.bone('coal', (0, -0.14, 0.76), 'chest')

    def burnt(c, p, t, burn, fire):
        """Wood colour at p, t along the board: black at the ends and in patches, singed where the fire is."""
        e = s01(abs(t - 0.5), 0.2, 0.46); n = 0.5 + 0.5 * noise.noise(V(p) * 7.0 + Vector((3, 1, 7))); k = max(e * burn * 1.5, s01(n, 0.42, 0.67) * burn); q = mix(c, CHAR, min(0.96, k))
        return mix(q, LIT, 0.8 * max(0.0, 1 - (V(p) - V(fire)).length / 0.2)) if fire is not None else q

    def ends(p, d, R_, w, th, bone, sd=0):
        """End grain still alight: a coal in the middle, black at the corners."""
        v = [V(p) + d * 0.007] + [V(p) + d * 0.003 + R_ @ V((a * th * 0.5, b * w * 0.5, 0)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; j = 0.12 * math.sin(p[0] * 40 + p[1] * 23 + sd)
        f = [[0, 1 + i, 1 + (i + 1) % 4] for i in range(4)]
        if (v[1] - v[0]).cross(v[2] - v[0]).dot(d) < 0:
            f = [q[::-1] for q in f]
        raw(m, v, f, [heat(0.7 + j)] + [heat(0.32 - j)] * 2 + [heat(0.42 + j)] * 2, bone)

    def board(p0, p1, w, th, bone, up=(0, 0, 1), col=WD, burn=0.55, big=False, warp=0.0, fire=None, lit=(1, 1), sd=0):
        """A burnt board from p0 to p1, its broad face toward up. big = bevelled (few); lit = which ends still glow."""
        p0, p1 = V(p0), V(p1); d = p1 - p0; R_ = turn(d, up); dn = d.normalized()
        if big:
            pc = m.plank((p0 + p1) * 0.5, (th, w, d.length), col, bone, rot=R_, cuts=1, rough=0.006, bevel=min(0.013, th * 0.4), warp=warp)
            pc['vc'] = [burnt(c, v, (V(v) - p0).dot(d) / d.length_squared, burn, fire) for v, c in zip(pc['v'], pc['vc'])]
        else:
            ts = (0, 0.2, 0.8, 1) if d.length > 0.3 else (0, 0.5, 1); n_ = len(ts) - 1; v, vc, f, uv = [], [], [], []; u0 = m.rnd.random() * 4; rr = lambda: (m.rnd.random() - 0.5) * 0.012; per = (0, th, th + w, 2 * th + w, 2 * th + 2 * w)
            for t in ts:
                jx, jy = rr() * 0.6, rr(); bw = warp * (1 - (2 * t - 1) ** 2)
                for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    p = p0 + d * t + R_ @ V((a * th / 2 + jx * 0.4 + bw, b * w / 2 * (0.93 if t in (0, 1) else 1) + jy + rr() * 0.5, rr() * 1.6 if t in (0, 1) else 0)); v.append(p); vc.append(burnt(dark(col, 0.75) if t in (0, 1) else col, p, t, burn, fire))
            for i in range(n_):
                for k in range(4):
                    k1 = (k + 1) % 4; f.append((i * 4 + k, i * 4 + k1, i * 4 + 4 + k1, i * 4 + 4 + k)); L = d.length; uv.append([(u0 + ts[i] * L, per[k]), (u0 + ts[i] * L, per[k + 1]), (u0 + ts[i + 1] * L, per[k + 1]), (u0 + ts[i + 1] * L, per[k])])
            f += [(3, 2, 1, 0), tuple(n_ * 4 + q for q in range(4))]; uv += [[(0, 0), (0.02, 0), (0.02, w), (0, w)]] * 2
            c_ = sum(v, Vector()) / len(v); q = f[0]
            if (v[q[1]] - v[q[0]]).cross(v[q[2]] - v[q[0]]).dot(v[q[0]] - c_) < 0:
                f = [tuple(reversed(q)) for q in f]; uv = [list(reversed(q)) for q in uv]
            pc = m.mesh(v, f, vc, bone, 'timber', 50, uv=uv)
        if lit[0]: ends(p0, -dn, R_, w * 0.86, th * 0.8, bone, sd)
        if lit[1]: ends(p1, dn, R_, w * 0.86, th * 0.8, bone, sd + 1)
        return pc

    def nail(p, d, L, bone, r=0.013, head=True):
        p, d = V(p), V(d).normalized()
        if L > 0.052: m.cone(p, p + d * L, r, r * 0.12, NAIL, bone, n=4, mat='iron', cap=False, thr=180)
        if head: m.cone(p - d * 0.014, p + d * 0.004, r * 1.9, r * 1.9, NAIL, bone, n=5, mat='iron', thr=100)

    def bolt(p, r, half, bone):
        """The pin a joint turns on: it covers the gap whatever the leg is doing."""
        p = V(p); m.cone(p - V((half, 0, 0)), p + V((half, 0, 0)), r, r, IRONC, bone, n=7, mat='iron', thr=50)
        for s_ in (1, -1):
            m.cone(p + V((s_ * half, 0, 0)), p + V((s_ * (half + 0.016), 0, 0)), r * 0.62, r * 0.5, NAIL, bone, n=5, mat='iron', thr=80)

    # ---- the fire it is built round: white in the chest, red where it thins out toward the hips
    core(m.ell((0, -0.14, 0.76), (0.28, 0.27, 0.215), ORANGE, 'coal', fuse=None, mat='fire', sub=2), (0, -0.16, 0.74), (0.25, 0.32, 0.23), 1.0, 0.45)
    core(m.ell((0, 0.28, 0.76), (0.155, 0.28, 0.14), ORANGE, 'body', fuse=None, mat='fire', sub=2), (0, 0.05, 0.74), (0.3, 0.6, 0.25), 0.8, 0.3)
    core(m.cap((0, -0.32, 0.86), h(0, -0.5, 0.99), 0.13, 0.1, ORANGE, 'neck', fuse=None, mat='fire', n=8), (0, -0.3, 0.84), (0.3, 0.45, 0.3), 0.85, 0.35)
    # it licks up between the slats of the back, and out at the shoulders
    for x, y, L_, r_, bn, sd in ((0.075, -0.12, 0.3, 0.075, 'fire', 1), (-0.085, 0.0, 0.34, 0.08, 'fire', -1), (0.06, 0.14, 0.27, 0.065, 'fire', -1), (-0.05, 0.3, 0.25, 0.06, 'fireB', 1), (0.07, 0.4, 0.2, 0.05, 'fireB', 1), (-0.03, 0.55, 0.17, 0.045, 'fireB', -1),
                                 (0.235, -0.1, 0.24, 0.05, 'fire', 1), (-0.235, 0.02, 0.22, 0.05, 'fire', -1)):
        tongue(m, (x, y, 0.93 if abs(x) < 0.2 else 0.86), (x * 0.6, 0.5, 1), L_, r_, bn, side=(sd, 0.4, 0), curl=0.3)
    # ---- ribs: slats round a barrel chest, narrow at the waist, never quite parallel
    def hoop(y0, y1, rx, rz, cz, bone, angs, w, taper=1.0, sd=0):
        for i, a in enumerate(angs):
            a = math.radians(a); n = V((math.sin(a), 0, math.cos(a))); j = 0.02 * math.sin(i * 2.3 + sd)
            p = lambda y, k: V((n.x * rx * k, y, cz + n.z * rz * k))
            board(p(y0 + j, 1.0) + V((0, 0, j)), p(y1 + j * 1.6, taper) - V((0, 0, j)), w, 0.034, bone, up=n, col=mix(WD, WD2, (i * 0.37) % 1), burn=0.42 + 0.3 * ((i * 5 + sd) % 3) / 2, warp=0.014, sd=i, lit=(bone == 'chest', bone == 'body'))
    hoop(-0.44, 0.17, 0.35, 0.28, 0.755, 'chest', (24, 62, 98, 136, 224, 262, 298, 336), 0.118, 0.76)
    hoop(0.13, 0.62, 0.215, 0.18, 0.765, 'body', (32, 86, 142, 218, 274, 328), 0.1, 0.9, sd=4)
    # stringers: the blocks a pallet stands on, one over the shoulders, one at the hips, nailed
    for (y, w, z, bone) in ((-0.24, 0.64, 1.05, 'chest'), (0.46, 0.4, 0.965, 'body')):
        board((-w / 2, y, z), (w / 2, y + 0.02, z - 0.012), 0.12, 0.07, bone, up=(0, 0, 1), col=WD2, burn=0.6, big=True)
        for sx in (1, -1):
            for dy in (-0.028, 0.03):
                nail((sx * w * 0.34, y + dy, z + 0.036), (0, 0, -1), 0.03, bone)
    # two slats burst out of the shoulders and stand there, burning at the points
    for sx, a, L_ in ((1, 0.6, 0.46), (-1, 0.48, 0.4)):
        p0 = V((sx * 0.25, -0.2, 0.95)); d = V((sx * 1.0, 0.28 if sx > 0 else 0.5, a)).normalized(); board(p0, p0 + d * L_, 0.095, 0.034, 'chest', up=(-sx * 0.5, 0, 1), col=WD2, burn=0.7, lit=(0, 1)); tongue(m, p0 + d * (L_ - 0.03), d * 0.5 + V((0, 0.35, 0.8)), 0.17, 0.045, 'chest', side=(sx, 0, 0), curl=0.3)
        p1 = V((sx * 0.25, 0.06, 0.88)); d = V((sx * 0.95, 0.75, 0.42)).normalized(); board(p1, p1 + d * L_ * 0.72, 0.07, 0.03, 'chest', up=(-sx * 0.4, 0, 1), col=WD, burn=0.85, lit=(0, 1))
    for y, L_, a in ((0.24, 0.13, 0.7), (0.6, 0.12, 0.9)):
        m.shard((0.05 * math.sin(y * 40), y, 0.94), (0.3 * math.sin(y * 31), a, 1), (0, -1, 0.3), L_, 0.05, 0.022, 'tuft', (WD2, WD, CHAR), 'body', mat='timber', closed=True)
    # a shipping label, still legible
    lf = turn((0, 0.03, -1), (1, 0, 0.08)); lp = lambda x, y, z: V((0.37, -0.14, 0.77)) + lf @ V((x, y, z))
    m.box(lp(0, 0, 0), (0.01, 0.18, 0.12), LAB, 'chest', rot=lf, mat='matte'); m.box(lp(0.005, 0, -0.035), (0.008, 0.14, 0.03), INK, 'chest', rot=lf, mat='matte')
    for k in range(5):
        m.box(lp(0.005, -0.055 + 0.026 * k, 0.02), (0.008, 0.008 + 0.007 * (k % 2), 0.045), CHAR, 'chest', rot=lf, mat='matte')
    board((-0.24, -0.435, 0.58), (0.21, -0.46, 0.88), 0.095, 0.034, 'chest', up=(0, -1, 0), col=WD2, burn=0.5); board((0.25, -0.44, 0.6), (-0.2, -0.425, 0.91), 0.09, 0.034, 'chest', up=(0, -1, 0), col=WD, burn=0.65)
    # ---- legs: four-by-fours, a coal in every joint and an iron pin through it
    for sx, f, b in ((1, 'legFL', 'legBL'), (-1, 'legFR', 'legBR')):
        xf, xb = sx * 0.312, sx * 0.215
        A = [(xf, -0.2, 0.7), (xf * 1.08, -0.06, 0.42), (xf * 1.06, -0.23, 0.105)]; B = [(xb * 0.9, 0.44, 0.74), (xb * 1.12, 0.26, 0.49), (xb * 1.1, 0.54, 0.29)]
        m.leg(f, *A, 'chest'); m.leg(b, *B, 'body')
        for (nm, P3, w0, w1, t1) in ((f, A, 0.165, 0.12, 0.085), (b, B, 0.185, 0.105, 0.07)):
            a0, a1, a2 = (V(p) for p in P3); o = V((sx * 0.02, 0, 0))
            board(a0 + V((0, 0, 0.08)) + o, a1 + o * 0.6, w0, 0.085, nm, up=(1, 0, 0), col=WD2, burn=0.42, fire=a1, big=True, lit=(1, 0))
            board(a0 + V((sx * 0.072, 0.025, 0.02)), a0.lerp(a1, 0.8) + V((sx * 0.072, 0.025, 0)), w0 * 0.5, 0.032, nm, up=(1, 0, 0), col=WD, burn=0.7)
            board(a1 - (a2 - a1).normalized() * 0.03 - o * 0.3, a2 + (a2 - a1).normalized() * 0.03 - o * 0.3, w1, t1, nm + '2', up=(1, 0, 0), col=WD, burn=0.55, fire=a1, big=nm == f, lit=(0, 0))
            core(m.ball(a1 + o * 0.5, 0.07, ORANGE, nm + '2', mat='fire', sub=1), a1, (0.08,) * 3, 0.95, 0.6); bolt(a1 + o * 0.6, 0.034, 0.066, nm); nail(a0 + V((sx * 0.098, 0.02, 0.03)), (-sx, 0, 0), 0.05, nm, r=0.017)
        # hock to paw, and paws of offcuts with a nail through each toe
        h0, h1 = V((B[2][0], 0.55, 0.32)), V((B[2][0], 0.45, 0.06)); board(h0, h1, 0.095, 0.07, b + '3', up=(1, 0, 0), col=WD, burn=0.8, lit=(1, 0)); bolt(B[2], 0.036, 0.05, b + '2')
        for nm, x, y in ((f + '3', A[2][0], -0.25), (b + '3', B[2][0], 0.43)):
            m.plank((x, y, 0.07), (0.17, 0.18, 0.125), mix(WD, CHAR, 0.72), nm, bevel=0.024, cuts=1)
            if nm == f + '3':
                bolt((x, y + 0.02, 0.105), 0.04, 0.09, f + '2')
            for k in (-1, 0, 1):
                m.plank((x + k * 0.057, y - 0.12 + 0.012 * abs(k), 0.04), (0.052, 0.11, 0.064), mix(WD2, CHAR, 0.5), nm, rot=(0, 0, k * 8), bevel=0.0, cuts=0); m.cone((x + k * 0.063, y - 0.155 + 0.014 * abs(k), 0.05), (x + k * 0.075, y - 0.255 + 0.014 * abs(k), 0.012), 0.019, 0.002, NAIL, nm, n=4, mat='iron', cap=False, thr=180)
    # ---- neck
    for i, a in enumerate((25, 90, 150, 210, 270, 335)):
        a = math.radians(a); n = V((math.sin(a), 0.2 * math.cos(a), math.cos(a) * 0.9)).normalized(); c0, c1 = V((0, -0.3, 0.84)), h(0, -0.5, 0.985); board(c0 + n * 0.2, c1 + V((n.x * 0.17, n.y * 0.13, n.z * 0.13)), 0.105, 0.03, 'neck', up=n, col=mix(WD, WD2, i / 5), burn=0.62)
    # ---- head: crate boards nailed into a muzzle, a grin of nails, the fire behind it all
    core(m.ell(h(0, -0.62, 0.99), (0.15, 0.15, 0.095), ORANGE, 'head', fuse=None, mat='fire'), h(0, -0.7, 0.95), (0.2, 0.25, 0.16), 1.0, 0.5)
    hot(m.box(h(0, -0.8, 0.945), (0.15, 0.27, 0.05), ORANGE, 'head', mat='fire'), lambda v: heat(0.62 + 0.36 * s01(v.y, -1.05, -0.78)))
    board(h(0, -0.42, 1.135), h(0, -0.77, 1.085), 0.33, 0.045, 'head', up=(0, -0.15, 1), col=WD2, burn=0.42, big=True, lit=(1, 0))                      # skull
    board(h(0.012, -0.72, 1.075), h(0, -1.02, 0.995), 0.2, 0.04, 'head', up=(0, -0.26, 1), col=WD, burn=0.42, big=True, lit=(0, 0))                        # bridge
    for sx in (1, -1):
        H = lambda x, y, z: h(sx * x, y, z)
        board(H(0.152, -0.44, 1.03), H(0.128, -0.74, 1.0), 0.17, 0.038, 'head', up=(sx, -0.1, 0.1), col=WD, burn=0.7)                                       # cheeks
        board(H(0.118, -0.7, 0.98), H(0.075, -1.03, 0.95), 0.095, 0.036, 'head', up=(sx, -0.14, 0.15), col=WD2, burn=0.55, lit=(1, 0))                      # lips
        # sockets of soot, and the fire looking out through two slits
        ec = H(0.112, -0.785, 1.062); en = V((sx * 0.42, -0.84, 0.36)).normalized(); ER = turn(en, (sx * 0.86, 0.35, 0.26)); ep = lambda x, y, z=0.0: ec + ER @ V((x, y, z)); up_ = 1 if (ER @ V((0, 1, 0))).z > 0 else -1
        slit = lambda k, q: [ep(x * k, up_ * (y * k + q)) for x, y in ((-0.062, -0.030), (-0.018, -0.034), (0.040, -0.006), (0.066, 0.034), (0.022, 0.026), (-0.03, 0.004))]
        m.fin([p - en * 0.01 for p in slit(1.62, 0.0)], 0.03, SMK, 'head', mat='matte')
        for k, z, hh in ((1.12, 0.010, 0.55), (0.8, 0.016, 0.98)):
            pts = [p + en * z for p in slit(k, 0.0)]; c_ = sum(pts, Vector()) / 6; f_ = [[0, 1 + i, 1 + (i + 1) % 6] for i in range(6)]
            if (pts[0] - c_).cross(pts[1] - c_).dot(en) < 0: f_ = [q[::-1] for q in f_]
            raw(m, [c_ + en * 0.012] + pts, f_, [heat(min(1, hh + 0.25))] + [heat(hh)] * 6, 'head')
        board(H(0.018, -0.835, 1.088), H(0.2, -0.7, 1.178), 0.105, 0.042, 'head', up=(sx * 0.1, -0.72, 0.7), col=CHAR, burn=0.9, lit=(0, 1))                   # brow, nailed on angry
        nail(H(0.13, -0.78, 1.158), (0, 0.7, -0.7), 0.03, 'head', r=0.015)
        eb = 'earL' if sx > 0 else 'earR'
        m.shard(H(0.135, -0.47, 1.12), (sx * 0.8, 0.3, 0.85), (sx * 0.2, -1, 0.2), 0.34, 0.09, 0.038, 'tuft', (WD2, WD, CHAR), eb, mat='timber', closed=True); m.shard(H(0.16, -0.46, 1.1), (sx * 1.2, 0.35, 0.55), (sx * 0.2, -1, 0.2), 0.21, 0.055, 0.03, 'tuft', (WD, CHAR, CHAR), eb, mat='timber', closed=True)
        for k, L_ in enumerate((0.15, 0.08, 0.095, 0.07, 0.08)):
            nail(H(0.075 + 0.009 * k, -1.0 + 0.062 * k, 0.935), (sx * 0.08 * math.sin(k * 3), -0.1, -1), L_, 'head', r=0.0155, head=False)
        for k, L_ in enumerate((0.115, 0.065, 0.08, 0.06)):
            nail(H(0.06 + 0.009 * k, -0.95 + 0.064 * k, 0.835 + 0.008 * k), (0, -0.1, 1), L_, 'jaw', r=0.0145, head=False)
    m.plank(h(0, -1.035, 0.985), (0.12, 0.05, 0.075), CHAR, 'head', bevel=0.018, cuts=0)
    board(h(0, -0.58, 0.865), h(0, -0.98, 0.8), 0.17, 0.038, 'jaw', up=(0, 0.16, -1), col=WD, burn=0.55, big=True, lit=(0, 0)); hot(m.box(h(0, -0.77, 0.853), (0.12, 0.32, 0.02), ORANGE, 'jaw', rot=(9, 0, 0), mat='fire'), lambda v: heat(0.45 + 0.5 * s01(v.y, -1.06, -0.8)))
    for sx in (1, -1):
        board(h(sx * 0.085, -0.6, 0.885), h(sx * 0.062, -0.95, 0.825), 0.055, 0.03, 'jaw', up=(sx, 0, 0), col=WD2, burn=0.7)
    # ---- the smoke: a ruff round the shoulders and a crest swept back off it, each puff its own, the last ones letting go
    RIM = C('#f25a18')
    for i, (c, r_, bn, sq, k, sb) in enumerate((
            ((0.0, -0.33, 1.13), 0.15, 'mane1', (1.1, 1.05, 0.95), 0.85, 2), ((0.2, -0.3, 1.06), 0.135, 'mane1', (0.95, 1.2, 1), 0.95, 2), ((-0.2, -0.28, 1.07), 0.14, 'mane1', (0.95, 1.2, 1), 0.95, 2),
            ((0.29, -0.2, 0.93), 0.095, 'mane1', (0.9, 1.3, 1), 1.0, 2), ((-0.3, -0.19, 0.95), 0.1, 'mane1', (0.9, 1.3, 1), 1.0, 2),
            ((0.09, -0.13, 1.21), 0.145, 'mane2', (0.95, 1.3, 0.9), 0.6, 2), ((-0.1, -0.06, 1.25), 0.14, 'mane2', (0.95, 1.35, 0.88), 0.6, 2), ((0.03, 0.1, 1.28), 0.125, 'mane2', (0.95, 1.4, 0.85), 0.35, 2),
            ((0.05, 0.27, 1.28), 0.1, 'mane3', (0.95, 1.45, 0.85), 0.2, 2), ((-0.05, 0.39, 1.31), 0.082, 'mane3', (0.95, 1.4, 0.85), 0.0, 2),
            ((0.03, 0.56, 1.37), 0.058, 'mane4', (1, 1.35, 0.9), 0.0, 1), ((-0.04, 0.74, 1.44), 0.036, 'mane4', (1, 1.2, 0.95), 0.0, 1))):
        t_ = s01(c[1], -0.3, 0.6); puff(m, c, r_, bn, mix(C('#5a5152'), C('#8d8584'), t_), mix(SMK, C('#2e2829'), t_), RIM, k, seed=i + 3, sub=sb, squash=sq, lean=(0, 0.25, 0), lick=0.75 if c[2] > 1.2 else 0.45 if c[2] > 1.0 else 0.3, under=(0, 0.25, -1) if k < 1 else (-c[0] * 2, 0, -1))
    for c, r_, bn, k in (((0, 0.9, 1.05), 0.062, 'tail3', 0.9), ((0.03, 1.01, 1.17), 0.078, 'tail3', 0.3), ((-0.02, 1.2, 1.32), 0.045, 'tail3', 0)):
        puff(m, c, r_, bn, ASH, SMK, RIM, k, seed=int(c[1] * 100), sub=2 if r_ > 0.07 else 1, squash=(1, 1.15, 1), lean=(0, 0.2, 0), lick=0.8)
    # tongues in the roots of the mane, and the tail: a splintered lath, burning
    for x, y, z, L_, r_ in ((0.17, -0.38, 0.98, 0.25, 0.05), (-0.16, -0.39, 1.0, 0.22, 0.05), (0.33, -0.12, 0.94, 0.24, 0.05), (-0.34, -0.08, 0.95, 0.26, 0.05), (0.0, -0.43, 1.05, 0.2, 0.05)):
        tongue(m, (x, y, z), (x * 0.9, 0.7, 1.0), L_, r_, 'mane1', side=(x + 0.05, 0.2, 0.3), curl=0.35)
    board((0, 0.56, 0.79), (0, 0.8, 0.88), 0.09, 0.036, 'tail1', up=(0, -0.3, 1), col=WD, burn=0.4); board((0, 0.77, 0.86), (0, 0.95, 0.99), 0.065, 0.03, 'tail2', up=(0, -0.6, 0.8), col=WD, burn=0.95, lit=(0, 0))
    for sx, L_ in ((1, 0.2), (-1, 0.18), (0, 0.28)):
        tongue(m, (sx * 0.02, 0.88, 0.93), (sx * 0.4, 0.75, 0.9), L_, 0.055, 'tail3', side=(sx or 1, 0, 0), curl=0.3)
    k_ = 0.9; m.scale_all(k_)

    # ---------------------------------------------------------------- motion (after the wolf's, looser: nothing in it is glued)
    F, H_ = [('legFL', 0.0), ('legFR', 0.13)], [('legBL', 0.52), ('legBR', 0.63)]
    for i in range(3):
        m.spring('tail%d' % (i + 1), V(TL[i + 1]) * k_, f=2.3, damp=0.3, limit=45)
    for i, q in enumerate((MB[1], MB[2], MB[3], (0, 0.68, 1.55))):
        m.spring('mane%d' % (i + 1), V(q) * k_, f=(2.6, 2.4, 1.6, 1.1)[i], damp=0.36, limit=(10, 14, 30, 45)[i])
    for b, sx in (('earL', 1), ('earR', -1)):
        m.spring(b, h(sx * 0.3, -0.45, 1.36) * k_, f=7, damp=0.25, limit=30, gain=0.6)
    FA, HA = (0.09 * k_, 0.1 * k_), (0.12 * k_, 0.27 * k_)
    puffs = lambda t, k=1.0: {'mane1': P(s=1 + 0.04 * k * sn(t * 2)), 'mane2': P(loc=(0.015 * sn(t), 0, 0.02 * sn(t * 2, -0.2) * k), s=1 + 0.08 * k * sn(t * 2, -0.2)), 'mane3': P(loc=(0.03 * sn(t, -0.2), 0.02, 0.03 * sn(t * 2, -0.4) * k), s=1 + 0.13 * k * sn(t * 2, -0.4)), 'mane4': P(loc=(-0.03 * sn(t, -0.4), 0.02, 0.03 * sn(t * 2, -0.6) * k), s=1 + 0.2 * k * sn(t * 2, -0.6)), 'tail3': P(s=1 + 0.08 * k * sn(t * 3))}
    blaze = lambda t, k=1.0, f=3: {'fire': P(s=(1, 1, 1 + 0.16 * k * sn(t * f))), 'fireB': P(s=(1, 1, 1 + 0.18 * k * sn(t * f, 0.35)))}

    def idle(t):            # head low, ribs opening and closing like a bellows, then a look up
        br = sn(t * 2); lo = pulse(t, 0.08, 0.24, 0.46, 0.58); look = pulse(t, 0.6, 0.66, 0.86, 0.95)
        return merge({'body': P(loc=(0, 0, 0.006 * br)), 'chest': P(rot=(4 * lo - 1.2 * br, 0, 0), s=(1 + 0.045 * br, 1, 1 + 0.03 * br)), 'neck': P(rot=(16 * lo - 10 * look, 0, 12 * lo - 14 * look)),
                      'head': P(rot=(-4 * lo + 2 * sn(t * 16) * lo, 9 * look, 7 * lo - 12 * look)), 'jaw': P(rot=(4 + 7 * (0.5 + 0.5 * sn(t * 8)) * (1 - lo) - 6 * lo, 0, 0)),
                      'earL': P(rot=(0, 14 * bump(t, 0.56, 0.6, 0.66), 0)), 'earR': P(rot=(0, -14 * bump(t, 0.7, 0.74, 0.8), 0)), 'tail1': P(rot=(-6, 0, 12 * sn(t))), 'tail2': P(rot=(0, 0, 12 * sn(t, -0.15))), 'tail3': P(rot=(0, 0, 10 * sn(t, -0.3))), 'coal': P(s=1 + 0.05 * br)}, puffs(t), blaze(t))
    m.clip('idle', 2.0, idle, True)

    def move(t):            # a gallop: hind feet under it, a leap, front feet, and the spine opening and folding between them
        k = sn(t, 0.12); air = sn(t, 0.45)
        g = merge(gait(t, F, 0.3, 0.6, 0.22, arm=FA), gait(t, H_, 0.3, 0.6, 0.2, arm=HA))
        return merge(g, {'body': P(loc=(0, 0.03 * k, 0.0 + 0.055 * air), rot=(-12 * k, 0, 2 * sn(t))), 'chest': P(rot=(20 * k, 0, 0)), 'neck': P(rot=(-6 - 10 * k, 0, 0)), 'head': P(rot=(10 - 3 * k, 0, 3 * sn(t))),
                         'jaw': P(rot=(14 + 10 * sn(t), 0, 0)), 'earL': P(rot=(-30, -20, 0)), 'earR': P(rot=(-30, 20, 0)), 'tail1': P(rot=(10 + 12 * k, 0, 0)),
                         'mane1': P(rot=(-6, 0, 0), s=(0.97, 1.1, 0.95)), 'mane2': P(loc=(0, 0.06, -0.03), rot=(-9 - 4 * k, 0, 4 * sn(t))), 'mane3': P(loc=(0, 0.09, -0.02), rot=(-9 - 5 * k, 0, 6 * sn(t, -0.2))), 'mane4': P(loc=(0, 0.13, -0.02), rot=(-8, 0, 8 * sn(t, -0.4))), 'fire': P(rot=(-26, 0, 0), s=(1, 1.1, 1.0 + 0.1 * k)), 'fireB': P(rot=(-26, 0, 0))})
    m.clip('move', 0.46, move, True)

    def attack(t):
        w = pulse(t, 0.0, 0.16, 0.2, 0.32); k = snap(t, 0.24, 0.38) * (1 - seg(t, 0.55, 1.0)); sh = pulse(t, 0.4, 0.45, 0.58, 0.72)
        return {'body': P(loc=(0, 0.1 * w - 0.22 * k, -0.07 * w - 0.03 * k), rot=(-9 * w + 5 * k, 0, 0)), 'chest': P(rot=(-9 * w + 8 * k, 0, 6 * sn(t * 6) * sh), s=(1 + 0.08 * w, 1, 1 + 0.05 * w)), 'neck': P(rot=(-26 * w + 16 * k, 0, 0)),
                'head': P(rot=(-6 * w - 14 * bump(t, 0.2, 0.3, 0.4) + 10 * k, 0, 16 * sn(t * 6, 0.08) * sh)), 'jaw': P(rot=(16 * w + 38 * bump(t, 0.14, 0.28, 0.37) - 5 * k, 0, 0)),
                'earL': P(rot=(-42 * max(w, k), 0, 0)), 'earR': P(rot=(-42 * max(w, k), 0, 0)), 'tail1': P(rot=(20 * w - 14 * k, 0, 0)), 'mane1': P(s=1 + 0.22 * w), 'mane2': P(s=1 + 0.35 * w - 0.1 * k), 'mane3': P(s=1 + 0.4 * w - 0.2 * k), 'mane4': P(s=1 + 0.4 * w), 'fire': P(s=(1 + 0.15 * w, 1, 1 + 0.6 * w + 0.35 * k)), 'fireB': P(s=(1, 1, 1 + 0.5 * k)), 'coal': P(s=1 + 0.1 * w),
                '#legFL': P(loc=(0.02 * k, 0.02 * w - 0.17 * k, 0.12 * bump(t, 0.12, 0.26, 0.38))), '#legFR': P(loc=(-0.02 * k, 0.02 * w - 0.08 * k, 0.07 * bump(t, 0.14, 0.27, 0.36))),
                '#legBL': P(rot=(12 * k, 0, 0), loc=(0, -0.045 * k, 0.018 * k)), '#legBR': P(rot=(12 * k, 0, 0), loc=(0, -0.045 * k, 0.018 * k))}
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.3, 1.0))
        return {'body': P(loc=(0.02 * k, 0.09 * k, -0.05 * k), rot=(-6 * k, 5 * k, 6 * k)), 'chest': P(rot=(-5 * k, 0, 7 * k), s=(1 + 0.12 * k, 1, 1 - 0.06 * k)), 'neck': P(rot=(-14 * k, 0, 14 * k)), 'head': P(rot=(-14 * k, 10 * k, 16 * k)), 'jaw': P(rot=(30 * k, 0, 0)),
                'earL': P(rot=(-45 * k, 0, 0)), 'earR': P(rot=(-45 * k, 0, 0)), 'tail1': P(rot=(-26 * k, 0, 0)), 'mane1': P(s=1 - 0.2 * k), 'mane2': P(s=1 + 0.3 * k), 'mane3': P(s=1 + 0.5 * k), 'fire': P(s=(1.2 * k + 1 - k, 1, 1 - 0.55 * k)), '#legFL': P(loc=(0, 0.02 * k, 0.07 * k), rot=(24 * k, 0, 0))}
    m.clip('hit', 0.36, hit, False)

    def death(t):           # the legs go like a cheap table, it drops onto its boards, and the smoke goes up without it
        st = pulse(t, 0.0, 0.1, 0.2, 0.36); a = seg(t, 0.2, 0.5) ** 1.6; b = bump(t, 0.5, 0.58, 0.68); u = seg(t, 0.4, 1.0)
        p = {'body': P(loc=(0.04 * a, 0.03 * st, 0.02 * st - 0.41 * a + 0.03 * b), rot=(-10 * st, 14 * a, 6 * a)), 'chest': P(rot=(-10 * st + 4 * a, 8 * a, 0), s=(1 + 0.12 * a, 1, 1 - 0.12 * a)), 'neck': P(rot=(-24 * st + 34 * a, 8 * a, -16 * a)),
             'head': P(rot=(-18 * st - 10 * a, 16 * a, -14 * a)), 'jaw': P(rot=(26 * st + 6 * a, 0, 0)), 'earL': P(rot=(-60 * a, 0, 0)), 'earR': P(rot=(-20 * a, 40 * a, 0)), 'tail1': P(rot=(-40 * a, 0, 14 * a)), 'tail2': P(rot=(-20 * a, 0, 0)), 'tail3': P(s=max(0.05, 1 - u * 1.1)),
             'mane1': P(loc=(0, 0.05 * u, 0.1 * u), s=max(0.03, 1 - 1.1 * u)), 'mane2': P(loc=(0.05 * u, 0.1 * u, 0.55 * u), s=1 + 0.3 * u), 'mane3': P(loc=(-0.05 * u, 0.1 * u, 0.5 * u), s=1 + 0.2 * u), 'mane4': P(loc=(0.04 * u, 0.06 * u, 0.3 * u), s=max(0.03, 1 - u)), 'fire': P(s=max(0.03, 1 + 0.4 * st - 1.1 * u)), 'fireB': P(s=max(0.03, 1 - 1.1 * u)), 'coal': P(s=1 - 0.25 * u)}
        for nm, sx, fr, d in (('legFL', 1, 1, 0.0), ('legFR', -1, 1, 0.04), ('legBL', 1, 0, 0.02), ('legBR', -1, 0, 0.06)):
            k = seg(t, 0.12 + d, 0.42 + d); p['#' + nm] = P(s=(1 - k, 1, 1)); p[nm] = P(rot=((-62 if fr else 58) * k, -sx * 26 * k, 0)); p[nm + '2'] = P(rot=((24 if fr else -44) * k, 0, 0)); p[nm + '3'] = P(rot=((30 if fr else 40) * k, 0, 0))
        return p
    m.clip('death', 1.2, death, False); m.slim = True
