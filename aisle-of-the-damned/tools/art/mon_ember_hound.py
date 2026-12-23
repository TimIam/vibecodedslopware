"""mon_ember_hound: the Ember Warehouse's guard dog (docs/DUNGEONS-2.md). A pallet that caught fire and took it personally:
a deep chest and a tucked waist of charred slats with the fire inside them, crossed planks for shoulders and haunches, nails for
teeth and claws, a heavy head of pale raw pallet wood carried below the shoulders, and a mane of its own smoke: four tongues in a
row from between the ears to the withers."""
import math
from monlib_a import *
from ember_kit import *
from mon_things import fall_apart

CHAR = C('#241c20'); BLK = C('#3a2c2c')


def turn(z, x):
    """Rotation with local Z along z and local X near x."""
    z = V(z).normalized(); x = V(x); x = (x - z * x.dot(z)).normalized(); return Matrix((x, z.cross(x), z)).transposed()


@beast('mon_ember_hound', tris=8800, size=1.2)
def mon_ember_hound(m):
    WD = C('#8a5a34'); WD2 = C('#b98250'); NAIL = C('#b4bcc4'); IRONC = C('#5a5f68'); ASH = C('#6a666c'); SMK = C('#1d1a1f'); RAW = C('#dcae74'); LAB = C('#f1ead6'); INK = C('#7a1c14'); LIT = C('#d9481a')
    h = lambda x, y, z: V((x * 1.2, y - 0.23, z - 0.125))                   # the head is carried well out in front of the mane: from above, the face is what you see first
    m.bone('body', (0, 0.26, 0.78)); m.bone('chest', (0, -0.02, 0.84), 'body'); m.bone('neck', (0, -0.34, 0.92), 'chest'); m.bone('head', h(0, -0.46, 0.99), 'neck')
    m.bone('jaw', h(0, -0.58, 0.9), 'head'); m.bone('earL', h(0.15, -0.48, 1.12), 'head'); m.bone('earR', h(-0.15, -0.48, 1.12), 'head')
    # the mane: where each plume of it is rooted, how long, how thick, which bone it rides on
    MANE = [((0.0, -0.69, 0.99), 0.5, 0.076, 'neck'), ((0.05, -0.49, 1.08), 0.76, 0.098, 'neck'), ((-0.05, -0.27, 1.16), 0.86, 0.108, 'chest'), ((0.03, -0.05, 1.13), 0.6, 0.086, 'chest')]
    for i, (p, L_, r_, bn) in enumerate(MANE):
        m.bone('m%d' % i, V(p) - V((0, 0, 0.05)), bn)
    TL = [(0, 0.62, 0.86), (0, 0.8, 0.9), (0, 0.96, 1.0), (0, 1.08, 1.13)]
    m.bone('tail1', TL[0], 'body'); m.bone('tail2', TL[1], 'tail1'); m.bone('tail3', TL[2], 'tail2'); m.bone('lid', (0, -0.14, 1.12), 'chest'); m.bone('last', (0, -0.05, 0.9), 'chest')
    m.bone('fire', (0, 0.1, 0.98), 'chest'); m.bone('fireB', (0, 0.4, 0.92), 'body'); m.bone('coal', (0, -0.14, 0.82), 'chest'); m.bone('coalB', (0, 0.28, 0.83), 'body'); m.bone('ash', (0, -0.12, 0.8), 'chest'); m.bone('ashB', (0, 0.28, 0.81), 'body')
    m.bone('edge', (0, -0.1, 0.84), 'chest'); m.bone('edgeB', (0, 0.36, 0.83), 'body'); m.bone('throat', h(0, -0.55, 0.96), 'head'); m.bone('eyes', h(0, -0.6, 1.0), 'head'); m.bone('ribL', (0.33, -0.13, 0.76), 'chest'); m.bone('ribR', (-0.33, -0.13, 0.76), 'chest')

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
        raw(m, v, f, [heat(0.5 + j)] + [heat(0.2 - j)] * 2 + [heat(0.28 + j)] * 2, bone)

    def board(p0, p1, w, th, bone, up=(0, 0, 1), col=WD, burn=0.55, big=False, warp=0.0, fire=None, lit=(1, 1), sd=0, rim=(), w1=None):
        """A burnt board from p0 to p1, its broad face toward up. big = bevelled (few); lit = which ends still
        glow; rim = which long edges (-1, 1) are still alight; w1 = how broad it is at p1, sawn to a taper."""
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
        if w1:
            ax_ = R_ @ V((0, 1, 0)); pc['v'] = [v - ax_ * ((v - p0).dot(ax_) * (1 - w1 / w) * max(0.0, min(1.0, (v - p0).dot(d) / d.length_squared))) for v in pc['v']]
        hb = {'chest': 'edge', 'body': 'edgeB', 'head': 'eyes'}.get(bone, bone)          # at the end these draw back into the wood
        for sb in rim:
            v, vc, f = [], [], []; k_ = 5
            for i in range(k_ + 1):
                t = 0.03 + 0.94 * i / k_; j = 0.5 + 0.5 * math.sin(i * 2.7 + sd * 1.9 + sb); wd = 0.012 + 0.022 * j; o = p0 + d * t + R_ @ V((warp * (1 - (2 * t - 1) ** 2), 0, 0))
                v += [o + R_ @ V((th * 0.5 + 0.004, sb * (w * 0.5 - wd), 0)), o + R_ @ V((th * 0.5 + 0.006, sb * (w * 0.5 + 0.002), 0)), o + R_ @ V((-th * 0.5, sb * (w * 0.5 + 0.004), 0))]; vc += [heat(0.08), heat(0.36 + 0.2 * j), heat(0.26)]
            for i in range(k_):
                for q in (0, 1):
                    f.append([i * 3 + q, i * 3 + q + 1, i * 3 + q + 4, i * 3 + q + 3])
            if (v[1] - v[0]).cross(v[3] - v[0]).dot(R_ @ V((1, 0, 0))) < 0: f = [q[::-1] for q in f]
            raw(m, v, f, vc, hb, 'fire')
        if lit[0]: ends(p0, -dn, R_, w * 0.86, th * 0.8, hb, sd)
        if lit[1]: ends(p1, dn, R_, w * 0.86, th * 0.8, hb, sd + 1)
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
    lava_ = lambda pc, z0, z1, lo, hi: hot(pc, lambda v: heat(lo + (hi - lo) * s01(v.z, z0, z1)))
    lava_(m.ell((0, -0.16, 0.83), (0.31, 0.32, 0.315), ORANGE, 'coal', fuse=None, mat='lava', sub=2), 0.52, 1.1, 0.5, 0.78); lava_(m.ell((0, 0.28, 0.835), (0.195, 0.35, 0.155), ORANGE, 'coalB', fuse=None, mat='lava', sub=2), 0.66, 0.96, 0.5, 0.78)
    lava_(m.ell((0, -0.14, 0.8), (0.24, 0.26, 0.23), DEEP, 'ash', fuse=None, mat='lava', sub=1), 0.6, 1.0, 0.22, 0.36); lava_(m.ell((0, 0.28, 0.81), (0.13, 0.28, 0.12), DEEP, 'ashB', fuse=None, mat='lava', sub=1), 0.66, 0.94, 0.2, 0.34)      # what is left of it at the end
    lava_(m.cap((0, -0.36, 0.92), h(0, -0.5, 0.99), 0.15, 0.11, ORANGE, 'throat', fuse=None, mat='lava', n=8), 0.78, 1.0, 0.45, 0.62)
    # it licks up between the slats of the back, behind the mane
    for x, y, z, L_, r_, bn, sd in ((0.05, 0.1, 1.02, 0.24, 0.06, 'fire', 1), (-0.05, 0.25, 0.97, 0.21, 0.056, 'fireB', -1), (0.03, 0.42, 0.93, 0.16, 0.046, 'fireB', 1)):
        tongue(m, (x, y, z), (x * 0.6, 0.7, 1), L_, r_, bn, side=(sd, 0.4, 0), curl=0.3)
    # ---- ribs: three broad slats down each flank, evenly spaced and nailed at both ends, one glow behind the gaps
    def hoop(A_, B_, bone, angs, w, sd=0, w1=None):
        """Slats from ring A_ to ring B_, each (y, half width, half height, centre z)."""
        for i, a in enumerate(angs):
            a = math.radians(a); n = V((math.sin(a), 0, math.cos(a))); j = 0.02 * math.sin(i * 2.3 + sd)
            p = lambda t, o=0.0: V((n.x * (lerp(A_[1], B_[1], t) + o), lerp(A_[0], B_[0], t), lerp(A_[3], B_[3], t) + n.z * (lerp(A_[2], B_[2], t) + o)))
            side_ = bone == 'chest' and i in (1, len(angs) - 2); bn = ('lid' if bone == 'chest' and i in (0, len(angs) - 1) else bone) if not side_ else 'ribL' if n.x > 0 else 'ribR'
            cl = (mix(WD2, WD, 0.4), WD2, mix(WD, BLK, 0.3))[i if i < 3 else 5 - i]
            board(p(0) + V((0, j, j)), p(1) + V((0, j * 1.6, -j)), w, 0.036, bn, up=n, col=cl, burn=0.5, warp=0.014, sd=i, lit=(0, bone == 'body'), w1=w1)
            for t in (0.12, 0.88) if bone == 'chest' else (0.9,):       # two nails through each end of a board
                ax_ = V((n.z, 0, -n.x)); k_ = lerp(w, w1 or w, t) * 0.24
                for q in (-k_, k_):
                    nail(p(t, 0.018) + ax_ * q, -n, 0.03, bn, r=0.014)
    hoop((-0.47, 0.355, 0.375, 0.835), (0.15, 0.265, 0.245, 0.875), 'chest', (56, 96, 136, 224, 264, 304), 0.196, w1=0.142)          # deep in front, drawn up behind
    hoop((0.1, 0.225, 0.19, 0.88), (0.63, 0.225, 0.165, 0.815), 'body', (54, 98, 142, 218, 262, 306), 0.118, sd=4)
    for sx in (1, -1):                                               # two charred boards along the spine: the fire shows between them, not instead of them
        board((sx * 0.1, 0.1, 1.075), (sx * 0.075, 0.61, 0.965), 0.105, 0.034, 'body', up=(sx * 0.35, 0, 1), col=mix(WD2, BLK, 0.55), burn=0.75, lit=(0, 0))
    # stringers: the blocks a pallet stands on, one over the shoulders, one at the hips, nailed
    for (y, w, z, bone) in ((-0.16, 0.6, 1.195, 'lid'), (0.49, 0.44, 0.995, 'body')):
        board((-w / 2, y, z), (w / 2, y + 0.02, z - 0.012), 0.12, 0.07, bone, up=(0, 0, 1), col=mix(WD, BLK, 0.3), burn=0.6, big=True)
        for sx in (1, -1):
            for dy in (-0.028, 0.03):
                nail((sx * w * 0.38, y + dy, z + 0.036), (0, 0, -1), 0.03, bone)
    for z, w_ in ((0.92, 0.36), (0.8, 0.4), (0.69, 0.3)):               # the end of the pallet: three boards across the rump
        board((-w_ / 2, 0.625 + 0.02 * (z > 0.8), z), (w_ / 2, 0.635, z + 0.012), 0.085, 0.03, 'body', up=(0, 1, 0), col=mix(WD, WD2, (z * 7) % 1), burn=0.5)
    # breast: a keel board down the middle, two nailed across it
    board((-0.27, -0.47, 0.62), (0.2, -0.5, 0.96), 0.105, 0.034, 'chest', up=(0, -1, 0), col=WD2, burn=0.55); board((0.28, -0.48, 0.64), (-0.2, -0.465, 0.98), 0.1, 0.034, 'chest', up=(0, -1, 0), col=WD, burn=0.7); board((0, -0.42, 0.47), (0, -0.53, 0.92), 0.13, 0.036, 'chest', up=(0, -1, -0.24), col=mix(WD2, WD, 0.4), burn=0.6, lit=(1, 0))
    # ---- legs: four-by-fours, a coal in every joint and an iron pin through it
    for sx, f, b in ((1, 'legFL', 'legBL'), (-1, 'legFR', 'legBR')):
        xf, xb = sx * 0.4, sx * 0.29
        A = [(xf * 0.97, -0.24, 0.82), (xf * 1.06, -0.05, 0.475), (xf * 1.0, -0.23, 0.105)]; B = [(xb * 0.93, 0.42, 0.81), (xb * 1.12, 0.2, 0.5), (xb * 1.02, 0.54, 0.29)]
        m.leg(f, *A, 'chest'); m.leg(b, *B, 'body')
        # shoulder and haunch: a broad plank sawn to a taper, and a second one crossed over it. The mass is up here; the shins stay thin
        X = lambda p0, p1, w, w1, nm, th, col, burn, **k: board(p0, p1, w, th, nm, up=(1, 0, 0), col=col, burn=burn, big=True, w1=w1, **k)
        o1 = V((sx * 0.02, 0, 0)); o2 = V((sx * 0.066, 0, 0))
        X(V((xf * 0.78, -0.13, 1.14)) + o1, V(A[1]) + o1 * 0.6, 0.27, 0.135, f, 0.08, WD2, 0.4, fire=A[1], lit=(0, 0)); c0, c1 = V((xf * 0.86, -0.375, 1.0)) + o2, V((xf * 1.0, -0.03, 0.66)) + o2; X(c0, c1, 0.15, 0.12, f, 0.042, mix(WD, BLK, 0.45), 0.7, lit=(1, 0))
        X(V((xb * 0.76, 0.53, 0.97)) + o1, V(B[1]) + o1 * 0.6, 0.31, 0.13, b, 0.08, WD2, 0.42, fire=B[1], lit=(0, 0)); d0, d1 = V((xb * 0.94, 0.235, 0.86)) + o2, V((xb * 0.96, 0.46, 0.62)) + o2; X(d0, d1, 0.15, 0.11, b, 0.042, mix(WD, BLK, 0.45), 0.7, lit=(0, 1))
        for nm, e0, e1, t in ((f, c0, c1, 0.2), (f, c0, c1, 0.78), (b, d0, d1, 0.22), (b, d0, d1, 0.8)):
            for q in (-0.026, 0.026):
                nail(e0.lerp(e1, t) + V((sx * 0.024, q, q)), (-sx, 0, 0), 0.03, nm, r=0.016)
        if sx > 0:                                                   # a shipping label, still legible, on the shoulder
            lf = turn((0, 0.42, -1), (1, 0, 0.16)); lp = lambda x, y, z: V((0.392, -0.115, 1.03)) + lf @ V((x, y, z)); m.box(lp(0, 0, 0), (0.01, 0.17, 0.12), LAB, f, rot=lf, mat='matte'); m.box(lp(0.005, 0, -0.035), (0.008, 0.13, 0.03), INK, f, rot=lf, mat='matte')
            for k in range(5):
                m.box(lp(0.005, -0.052 + 0.026 * k, 0.02), (0.008, 0.008 + 0.007 * (k % 2), 0.045), CHAR, f, rot=lf, mat='matte')
        for (nm, P3, w0, w1, t1) in ((f, A, 0.18, 0.14, 0.1), (b, B, 0.195, 0.13, 0.088)):
            a0, a1, a2 = (V(p) for p in P3); o = V((sx * 0.02, 0, 0))
            board(a1 - (a2 - a1).normalized() * 0.03 - o * 0.3, a2 + (a2 - a1).normalized() * 0.03 - o * 0.3, w1, t1, nm + '2', up=(1, 0, 0), col=WD, burn=0.55, fire=a1, big=nm == f, lit=(0, 0), w1=w1 * 0.8)
            m.bone(nm + 'k', a1, nm + '2'); core(m.ball(a1 + o * 0.5, 0.084, ORANGE, nm + 'k', mat='lava', sub=1), a1, (0.09,) * 3, 0.8, 0.52); bolt(a1 + o * 0.6, 0.038, 0.08, nm)
        # hock to paw, and paws of offcuts with a nail through each toe
        h0, h1 = V((B[2][0], 0.55, 0.32)), V((B[2][0], 0.45, 0.06)); board(h0, h1, 0.118, 0.09, b + '3', up=(1, 0, 0), col=WD, burn=0.8, lit=(1, 0)); bolt(B[2], 0.04, 0.062, b + '3')
        for nm, x, y in ((f + '3', A[2][0], -0.25), (b + '3', B[2][0], 0.43)):
            m.plank((x, y, 0.07), (0.195, 0.195, 0.13), mix(WD, CHAR, 0.72), nm, bevel=0.024, cuts=1)
            if nm == f + '3':
                bolt((x, y + 0.02, 0.105), 0.042, 0.104, f + '3')
            for k in (-1, 0, 1):
                m.plank((x + k * 0.066, y - 0.12 + 0.012 * abs(k), 0.04), (0.06, 0.115, 0.066), mix(WD2, CHAR, 0.5), nm, rot=(0, 0, k * 8), bevel=0.0, cuts=0); m.cone((x + k * 0.07, y - 0.155 + 0.014 * abs(k), 0.05), (x + k * 0.084, y - 0.255 + 0.014 * abs(k), 0.012), 0.019, 0.002, NAIL, nm, n=4, mat='iron', cap=False, thr=180)
    # ---- neck
    for i, a in enumerate((25, 90, 150, 210, 270, 335)):
        a = math.radians(a); n = V((math.sin(a), 0.2 * math.cos(a), math.cos(a) * 0.9)).normalized(); c0, c1 = V((0, -0.35, 0.93)), h(0, -0.5, 0.985); board(c0 + n * 0.215, c1 + V((n.x * 0.165, n.y * 0.13, n.z * 0.13)), 0.15, 0.03, 'neck', w1=0.115, up=n, col=mix(WD, WD2, 0.4 + 0.12 * i), burn=0.5)
    # ---- head: crate boards nailed into a muzzle, a grin of nails, the fire behind it all
    core(m.ell(h(0, -0.62, 0.99), (0.15, 0.15, 0.095), ORANGE, 'throat', fuse=None, mat='fire'), h(0, -0.7, 0.95), (0.2, 0.25, 0.16), 1.0, 0.5)
    hot(m.box(h(0, -0.8, 0.945), (0.15, 0.27, 0.05), ORANGE, 'throat', mat='fire'), lambda v: heat(0.62 + 0.36 * s01(v.y, -1.05, -0.78)))
    board(h(0, -0.42, 1.135), h(0, -0.77, 1.085), 0.33, 0.045, 'head', up=(0, -0.15, 1), col=RAW, burn=0.2, big=True, lit=(0, 0))                                   # skull: raw pallet, the lightest wood on it
    pc = board(h(0.0, -0.72, 1.075), h(0, -1.02, 0.995), 0.2, 0.04, 'head', up=(0, -0.26, 1), col=light(RAW, 0.12), burn=0.12, big=True, lit=(0, 0)); pc['vc'] = [mix(c, CHAR, 0.92 * s01(-(v.y + 0.23), 0.93, 1.01)) for v, c in zip(pc['v'], pc['vc'])]      # bridge, charred at the nose
    for x, y in ((0.1, -0.47), (-0.1, -0.47), (0.055, -0.76), (-0.055, -0.76)):
        nail(h(x, y, 1.165 - 0.14 * (-0.42 - y) - (0.03 if y < -0.7 else 0)), (0, 0, -1), 0.03, 'head', r=0.014)
    for sx in (1, -1):
        H = lambda x, y, z: h(sx * x, y, z)
        board(H(0.152, -0.44, 1.03), H(0.128, -0.74, 1.0), 0.17, 0.038, 'head', up=(sx, -0.1, 0.1), col=WD2, burn=0.45)                                       # cheeks
        board(H(0.118, -0.7, 0.98), H(0.075, -1.03, 0.95), 0.095, 0.036, 'head', up=(sx, -0.14, 0.15), col=WD2, burn=0.55, lit=(1, 0))                      # lips
        # the sockets are charred, deepest at the lid and fading out into the raw wood; set back in them, coals with a slit burnt through
        ec = H(0.118, -0.792, 1.072); en = V((sx * 0.46, -0.6, 0.72)).normalized(); ER = turn(en, (sx * 0.86, 0.42, 0.2)); ep = lambda x, y, z=0.0: ec + ER @ V((x, y, z)); up_ = 1 if (ER @ V((0, 1, 0))).z > 0 else -1
        EY = ((-0.062, -0.030), (-0.018, -0.036), (0.040, -0.010), (0.066, 0.034), (0.022, 0.026), (-0.03, 0.004)); slit = lambda k, z=0.0: [ep(x * k * 1.4, up_ * y * k * 1.5, z) for x, y in EY]
        def plate(rings, bn, mat, c=None):                           # rings from the outside in: (size, height, colour), then the middle
            v = [p for k, z, _ in rings for p in slit(k, z)]; vc = [cl for _, _, cl in rings for _ in EY]; v.append(ep(0.004, 0, rings[-1][1] + 0.004)); vc.append(c or rings[-1][2]); R6 = 6 * (len(rings) - 1)
            fc = [[r_ * 6 + i, r_ * 6 + (i + 1) % 6, r_ * 6 + 6 + (i + 1) % 6, r_ * 6 + 6 + i] for r_ in range(len(rings) - 1) for i in range(6)] + [[R6 + i, R6 + (i + 1) % 6, len(v) - 1] for i in range(6)]
            q = fc[-1]; raw(m, v, fc if (v[q[1]] - v[q[0]]).cross(v[q[2]] - v[q[0]]).dot(en) > 0 else [x[::-1] for x in fc], vc, bn, mat)
        plate(((1.95, -0.026, mix(WD2, CHAR, 0.35)), (1.5, 0.004, mix(WD, CHAR, 0.75)), (1.12, 0.006, SMK)), 'head', 'matte')
        plate(((1.0, 0.010, heat(0.34)), (0.8, 0.013, heat(0.6)), (0.5, 0.015, heat(0.92))), 'eyes', 'fire', heat(1.0))
        v = [ep(0.004 + a, up_ * b, 0.0215) for a, b in ((-0.010, -0.034), (0.006, -0.004), (0.014, 0.030), (-0.004, 0.0))]; raw(m, v, [[0, 1, 2, 3]] if (v[1] - v[0]).cross(v[2] - v[0]).dot(en) > 0 else [[3, 2, 1, 0]], [heat(0.04)] * 4, 'eyes')
        # brow: a charred batten nailed down onto the skull, its front edge hanging over the eye
        board(H(0.006, -0.812, 1.086), H(0.19, -0.655, 1.15), 0.085, 0.062, 'head', up=(sx * 0.10, -0.42, 0.9), col=mix(CHAR, WD, 0.12), burn=0.8, big=True, lit=(0, 1), w1=0.066)
        for t in (0.3, 0.74):
            nail(H(0.006 + 0.184 * t, -0.805 + 0.157 * t, 1.086 + 0.064 * t + 0.036), (0, 0.42, -0.9), 0.03, 'head', r=0.0155)
        eb = 'earL' if sx > 0 else 'earR'
        m.shard(H(0.135, -0.47, 1.12), (sx * 0.8, 0.3, 0.85), (sx * 0.2, -1, 0.2), 0.34, 0.09, 0.038, 'tuft', (WD2, WD, CHAR), eb, mat='timber', closed=True); m.shard(H(0.16, -0.46, 1.1), (sx * 1.2, 0.35, 0.55), (sx * 0.2, -1, 0.2), 0.21, 0.055, 0.03, 'tuft', (WD, CHAR, CHAR), eb, mat='timber', closed=True)
        for k, L_ in enumerate((0.15, 0.08, 0.095, 0.07, 0.08)):
            nail(H(0.075 + 0.009 * k, -1.0 + 0.062 * k, 0.935), (sx * 0.08 * math.sin(k * 3), -0.1, -1), L_, 'head', r=0.0155, head=False)
        for k, L_ in enumerate((0.115, 0.065, 0.08, 0.06)):
            nail(H(0.06 + 0.009 * k, -0.95 + 0.064 * k, 0.835 + 0.008 * k), (0, -0.1, 1), L_, 'jaw', r=0.0145, head=False)
    m.plank(h(0, -1.035, 0.985), (0.12, 0.05, 0.075), CHAR, 'head', bevel=0.018, cuts=0)
    board(h(0, -0.58, 0.865), h(0, -0.98, 0.8), 0.17, 0.038, 'jaw', up=(0, 0.16, -1), col=WD2, burn=0.4, big=True, lit=(0, 0)); hot(m.box(h(0, -0.77, 0.853), (0.12, 0.32, 0.02), ORANGE, 'jaw', rot=(9, 0, 0), mat='fire'), lambda v: heat(0.45 + 0.5 * s01(v.y, -1.06, -0.8)))
    for sx in (1, -1):
        board(h(sx * 0.085, -0.6, 0.885), h(sx * 0.062, -0.95, 0.825), 0.055, 0.03, 'jaw', up=(sx, 0, 0), col=WD2, burn=0.7)
    # ---- the mane: four tongues of smoke in a row from between the ears to the withers, the tallest over the nape, each rising and
    # swept back to a point, with room to see through between them. Alight only at the root
    for i, (p, L_, r_, bn) in enumerate(MANE):
        p = V(p); k = 1 if p.x >= 0 else -1; q = lambda x, y, z: p + V((k * x, y * L_, z * L_))
        wisp(m, [p - V((0, 0, 0.06)), q(0.0, 0.05, 0.16), q(0.035, 0.2, 0.38), q(0.05, 0.42, 0.56), q(0.01, 0.62, 0.74), q(0.05, 0.86, 1.0)], r_, ['m%d' % i] * 6, seed=i + 3, up=(1, 0, 0), flat=(1.15, 0.8), n=8, st=11, root=0.07, lump=0.1, soft=0.3)
        tongue(m, p - V((0, 0.02, 0.05)), (p.x * 1.5, 0.45, 1.0), 0.15 + 0.1 * r_ / 0.12, 0.058, 'm%d' % i, side=(k, 0.2, 0), curl=0.3, n=4, st=4)
    # the tail ends in one more, off the flame at the end of the lath
    wisp(m, [(0, 0.9, 0.96), (0.03, 1.02, 1.07), (-0.04, 1.14, 1.2), (0.05, 1.28, 1.34), (-0.02, 1.4, 1.5), (0.05, 1.48, 1.64)], 0.07, ['tail3'] * 6, seed=31, up=(0, -0.6, 0.8), flat=(1.0, 0.85), n=7, st=10, soft=0.3, root=0.05)
    # and the last of it, when it is dead: one thread off the coal
    wisp(m, [(0, -0.05, 0.92), (0.04, -0.03, 1.12), (-0.03, 0.0, 1.32), (0.05, 0.04, 1.54), (0.0, 0.08, 1.75)], 0.045, ['last'] * 5, seed=41, up=(0, -1, 0), n=5, st=8, root=0.36, soft=0.2)
    board((0, 0.56, 0.84), (0, 0.82, 0.915), 0.09, 0.036, 'tail1', up=(0, -0.3, 1), col=WD, burn=0.4); board((0, 0.79, 0.895), (0, 0.97, 1.01), 0.065, 0.03, 'tail2', up=(0, -0.6, 0.8), col=WD, burn=0.95, lit=(0, 0))
    for sx, L_ in ((1, 0.2), (-1, 0.18)):
        tongue(m, (sx * 0.02, 0.9, 0.95), (sx * 0.4, 0.75, 0.9), L_, 0.055, 'tail3', side=(sx or 1, 0, 0), curl=0.3)
    k_ = 0.9; m.scale_all(k_)

    # ---------------------------------------------------------------- motion (after the wolf's, looser: nothing in it is glued)
    F, H_ = [('legFL', 0.0), ('legFR', 0.13)], [('legBL', 0.52), ('legBR', 0.63)]
    for i in range(3):
        m.spring('tail%d' % (i + 1), V(TL[i + 1]) * k_, f=2.3, damp=0.3, limit=45)
    for i, (p, L_, r_, bn) in enumerate(MANE):
        m.spring('m%d' % i, (V(p) + V((0, 0.4, 0.5)) * L_) * k_, f=2.6 - 0.8 * L_, damp=0.32, limit=26, gain=0.8)
    for b, sx in (('earL', 1), ('earR', -1)):
        m.spring(b, h(sx * 0.3, -0.45, 1.36) * k_, f=7, damp=0.25, limit=30, gain=0.6)
    FA, HA = (0.09 * k_, 0.1 * k_), (0.12 * k_, 0.27 * k_)
    MN = ('m0', 'm1', 'm2', 'm3'); mn = lambda f: {b: f(i) for i, b in enumerate(MN)}
    puffs = lambda t, k=1.0: {**mn(lambda i: P(rot=(4 * sn(t * 2, -0.12 * i) * k, 5 * sn(t, 0.2 * i) * k, 0), s=(1, 1, 1 + 0.07 * k * sn(t * 3, -0.17 * i)))), 'tail3': P(s=1 + 0.08 * k * sn(t * 3)), 'last': P(s=0.02)}
    blaze = lambda t, k=1.0, f=3: {'fire': P(s=(1, 1, 1 + 0.16 * k * sn(t * f))), 'fireB': P(s=(1, 1, 1 + 0.18 * k * sn(t * f, 0.35)))}

    def idle(t):            # head low, ribs opening and closing like a bellows, then a look up
        br = sn(t * 2); lo = pulse(t, 0.08, 0.24, 0.46, 0.58); look = pulse(t, 0.6, 0.66, 0.86, 0.95)
        return merge({'body': P(loc=(0, 0, 0.006 * br)), 'chest': P(rot=(4 * lo - 1.2 * br, 0, 0), s=(1 + 0.045 * br, 1, 1 + 0.03 * br)), 'neck': P(rot=(-5 + 9 * lo - 6 * look, 0, 12 * lo - 14 * look)),
                      'head': P(rot=(5 - 3 * lo + 2 * sn(t * 16) * lo, 9 * look, 7 * lo - 12 * look)), 'jaw': P(rot=(4 + 7 * (0.5 + 0.5 * sn(t * 8)) * (1 - lo) - 6 * lo, 0, 0)),
                      'earL': P(rot=(0, 14 * bump(t, 0.56, 0.6, 0.66), 0)), 'earR': P(rot=(0, -14 * bump(t, 0.7, 0.74, 0.8), 0)), 'tail1': P(rot=(-6, 0, 12 * sn(t))), 'tail2': P(rot=(0, 0, 12 * sn(t, -0.15))), 'tail3': P(rot=(0, 0, 10 * sn(t, -0.3))), 'coal': P(s=1 + 0.05 * br)}, puffs(t), blaze(t))
    m.clip('idle', 2.0, idle, True)

    def move(t):            # a gallop: hind feet under it, a leap, front feet, and the spine opening and folding between them
        k = sn(t, 0.12); air = sn(t, 0.45)
        g = merge(gait(t, F, 0.3, 0.6, 0.22, arm=FA), gait(t, H_, 0.3, 0.6, 0.2, arm=HA))
        return merge(g, {'body': P(loc=(0, 0.03 * k, 0.0 + 0.055 * air), rot=(-12 * k, 0, 2 * sn(t))), 'chest': P(rot=(20 * k, 0, 0)), 'neck': P(rot=(-10 - 10 * k, 0, 0)), 'head': P(rot=(13 - 4 * k, 0, 3 * sn(t))),
                         'jaw': P(rot=(14 + 10 * sn(t), 0, 0)), 'earL': P(rot=(-30, -20, 0)), 'earR': P(rot=(-30, 20, 0)), 'tail1': P(rot=(10 + 12 * k, 0, 0)),
                         **mn(lambda i: P(rot=(-15 - 7 * sn(t, 0.12 - 0.08 * i), 4 * sn(t, 0.2 * i), 0), s=(1, 1.08, 1))), 'last': P(s=0.02), 'fire': P(rot=(-26, 0, 0), s=(1, 1.1, 1.0 + 0.1 * k)), 'fireB': P(rot=(-26, 0, 0))})
    m.clip('move', 0.46, move, True)

    def attack(t):          # crouch, pounce with both front paws off the floor and the mouth wide open, snap, worry it, step back
        c = pulse(t, 0.0, 0.13, 0.2, 0.32); fly = bump(t, 0.19, 0.33, 0.46); bk = 1 - smooth01(seg(t, 0.68, 1.0)); k = smooth01((t - 0.2) / 0.2) * bk; bite = snap(t, 0.385, 0.42) * bk; sh = pulse(t, 0.43, 0.48, 0.6, 0.7); op = pulse(t, 0.08, 0.3, 0.37, 0.415); hop = bump(t, 0.7, 0.82, 0.96)
        w6 = sn((t - 0.43) * 7.5)
        return {'body': P(loc=(0.03 * w6 * sh, 0.1 * c - 0.44 * k, -0.13 * c + 0.07 * fly - 0.03 * bite), rot=(3 * c - 21 * fly + 1 * bite, 0, 0)), 'chest': P(rot=(5 * c - 11 * fly + 3 * bite, 0, 7 * w6 * sh), s=(1 + 0.07 * c, 1, 1 + 0.04 * c)), 'neck': P(rot=(-12 * c + 8 * fly - 7 * bite, 0, 9 * w6 * sh)),
                'head': P(rot=(-8 * c - 6 * op + 2 * bite, 14 * w6 * sh, 14 * sn((t - 0.41) * 7.5) * sh)), 'jaw': P(rot=(46 * op - 5 * bite, 0, 0)), 'throat': P(s=1 + 0.1 * op),
                'earL': P(rot=(-42 * max(c, k), 0, 0)), 'earR': P(rot=(-42 * max(c, k), 0, 0)), 'tail1': P(rot=(18 * c - 20 * k, 0, 0)), **mn(lambda i: P(rot=(18 * c - 14 * fly, 0, 0), s=1 + 0.16 * c)), 'last': P(s=0.02), 'fire': P(s=(1 + 0.15 * c, 1, 1 + 0.5 * c + 0.3 * bite)), 'fireB': P(s=(1, 1, 1 + 0.5 * k)), 'coal': P(s=1 + 0.05 * c),
                '#legFL': P(loc=(0.02 * k, 0.03 * c - 0.42 * k, 0.42 * fly + 0.05 * hop), rot=(52 * fly, 0, 0)), '#legFR': P(loc=(-0.02 * k, 0.03 * c - 0.33 * k, 0.32 * bump(t, 0.2, 0.32, 0.44) + 0.05 * bump(t, 0.74, 0.86, 0.99)), rot=(46 * fly, 0, 0)),
                '#legBL': P(rot=(30 * k, 0, 0), loc=(0, -0.09 * k, 0.045 * k)), '#legBR': P(rot=(24 * k, 0, 0), loc=(0, -0.075 * k, 0.035 * k))}
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.3, 1.0))
        return {'body': P(loc=(0.02 * k, 0.09 * k, -0.05 * k), rot=(-6 * k, 5 * k, 6 * k)), 'chest': P(rot=(-5 * k, 0, 7 * k), s=(1 + 0.12 * k, 1, 1 - 0.06 * k)), 'neck': P(rot=(-14 * k, 0, 14 * k)), 'head': P(rot=(-14 * k, 10 * k, 16 * k)), 'jaw': P(rot=(30 * k, 0, 0)),
                'earL': P(rot=(-45 * k, 0, 0)), 'earR': P(rot=(-45 * k, 0, 0)), 'tail1': P(rot=(-26 * k, 0, 0)), **mn(lambda i: P(rot=(20 * k, 0, 10 * k))), 'last': P(s=0.02), 'fire': P(s=(1.2 * k + 1 - k, 1, 1 - 0.55 * k)), '#legFL': P(loc=(0, 0.02 * k, 0.07 * k), rot=(24 * k, 0, 0))}
    m.clip('hit', 0.36, hit, False)

    # death: the nails let go. It bursts, the boards fall flat where they fall, the fire in it sinks to dull embers and the smoke leaves
    q_ = lambda t, a, b: 1 - s01(t, a, b)
    fall_apart(m, {
        'chest': ((0.04, -0.06, 0.28), (4, 32, 10), 0.02), 'body': ((0.0, 0.3, 0.2), (0, -14, -16), 0.0), 'neck': ((0.1, -0.42, 0.24), (12, 20, -14), 0.05), 'head': ((0.05, -0.72, 0.2), (2, 16, -30), 0.08), 'jaw': ((-0.3, -0.92, 0.075), (-6, 0, -58), 0.12),
        'ribL': ((0.78, -0.1, 0.05), (0, -98, 24), 0.03), 'ribR': ((-0.66, 0.05, 0.05), (0, 96, -20), 0.06),
        'legFL': ((0.52, -0.34, 0.06), (83, -90, 62), 0.0), 'legFL2': ((0.72, -0.62, 0.065), (-64, 0, 20), 0.05), 'legFL3': ((0.44, -0.86, 0.095), (0, 0, 30), 0.08),
        'legFR': ((-0.48, -0.3, 0.06), (83, 90, -48), 0.03), 'legFR2': ((-0.72, -0.44, 0.065), (-64, 0, -58), 0.08), 'legFR3': ((-0.6, -0.8, 0.095), (0, 0, -34), 0.1),
        'legBL': ((0.36, 0.52, 0.06), (-55, -90, 40), 0.02), 'legBL2': ((0.62, 0.62, 0.07), (32, 0, 70), 0.06), 'legBL3': ((0.8, 0.3, 0.09), (0, 84, 50), 0.1),
        'legBR': ((-0.34, 0.5, 0.06), (-55, 90, -50), 0.05), 'legBR2': ((-0.64, 0.6, 0.07), (32, 0, -80), 0.09), 'legBR3': ((-0.5, 0.95, 0.09), (0, -82, -24), 0.12),
        'tail1': ((0.02, 0.72, 0.06), (-30, 0, 24), 0.08)}, dur=1.25, wobble='chest', extra=lambda t: {
        **{'#' + nm: P(s=(1 - seg(t, 0.08, 0.16), 1, 1)) for nm in ('legFL', 'legFR', 'legBL', 'legBR')}, 'earL': P(rot=(-50 * seg(t, 0.3, 0.6), 0, 0)), 'earR': P(rot=(-20 * seg(t, 0.3, 0.6), 40 * seg(t, 0.3, 0.6), 0)),
        'lid': P(loc=(0.03 * seg(t, 0.4, 0.7) ** 2, 0, -0.2 * seg(t, 0.4, 0.7) ** 2), rot=(5 * seg(t, 0.4, 0.7), -9 * seg(t, 0.4, 0.7), 8 * seg(t, 0.4, 0.7))), 'coal': P(s=(1 + 0.25 * bump(t, 0.0, 0.1, 0.25)) * max(0.02, q_(t, 0.35, 0.8))), 'coalB': P(s=max(0.02, q_(t, 0.3, 0.75))), 'ash': P(s=max(0.02, s01(t, 0.1, 0.4))), 'ashB': P(s=max(0.02, s01(t, 0.1, 0.4))),
        **{k_: P(s=1 - 0.45 * s01(t, 0.4, 0.8)) for k_ in ('legFLk', 'legFRk', 'legBLk', 'legBRk')}, 'throat': P(s=max(0.02, q_(t, 0.4, 0.8))), 'eyes': P(s=max(0.02, q_(t, 0.4, 0.55))), 'edge': P(s=1 - 0.09 * s01(t, 0.55, 0.95)), 'edgeB': P(s=1 - 0.12 * s01(t, 0.55, 0.95)), 'fire': P(s=(1 + 0.5 * bump(t, 0.02, 0.14, 0.4)) * max(0.02, q_(t, 0.4, 0.9))), 'fireB': P(s=max(0.02, q_(t, 0.3, 0.85))), 'tail3': P(s=max(0.02, q_(t, 0.3, 0.9))),
        # each plume draws down into its own root while the body is still in the air; one thread of smoke comes off the coal and goes
        **mn(lambda i: P(rot=(-14 * s01(t, 0.1, 0.4), 0, 0), s=max(0.02, 1 - s01(t, 0.08 + 0.02 * i, 0.32 + 0.025 * i)))), 'last': P(rot=(-4, -32, 0), s=(max(0.02, bump(t, 0.4, 0.6, 0.82)),) * 2 + (max(0.02, bump(t, 0.38, 0.64, 0.82)),))})
    
    m.slim = True
