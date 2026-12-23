"""mon_ember_hound: the Ember Warehouse's guard dog (docs/DUNGEONS-2.md). A pallet that caught fire and took it personally:
a deep chest and a tucked waist of charred slats with the fire inside them, crossed planks for shoulders and haunches, nails for
teeth and claws, a heavy head of pale raw pallet wood carried below the shoulders, and a mane of its own smoke: four tongues in a
row from between the ears to the withers."""
import math
from mathutils.geometry import tessellate_polygon
from monlib_a import *
from ember_kit import *
from mon_things import fall_apart

CHAR = C('#17120f'); BLK = C('#2c2422')


def turn(z, x):
    """Rotation with local Z along z and local X near x."""
    z = V(z).normalized(); x = V(x); x = (x - z * x.dot(z)).normalized(); return Matrix((x, z.cross(x), z)).transposed()


@beast('mon_ember_hound', tris=8800, size=1.2)
def mon_ember_hound(m):
    WD = C('#8a5a34'); WD2 = C('#b98250'); NAIL = C('#b4bcc4'); IRONC = C('#5a5f68'); ASH = C('#6a666c'); SMK = C('#1d1a1f'); RAW = C('#dcae74'); LAB = C('#f1ead6'); INK = C('#7a1c14'); LIT = C('#d9481a')
    h = lambda x, y, z: V((x * 1.2, y - 0.23, z - 0.125))                   # the head is carried well out in front of the mane: from above, the face is what you see first
    m.bone('body', (0, 0.26, 0.78)); m.bone('chest', (0, -0.02, 0.84), 'body'); m.bone('neck', (0, -0.34, 0.92), 'chest'); m.bone('head', h(0, -0.46, 0.99), 'neck')
    m.bone('jaw', h(0, -0.58, 0.9), 'head'); m.bone('tong', h(0, -0.77, 0.83), 'jaw'); m.bone('earL', h(0.15, -0.48, 1.12), 'head'); m.bone('earR', h(-0.15, -0.48, 1.12), 'head')
    # the mane: where each plume of it is rooted, how long, how thick, which bone it rides on
    MANE = [((0.02, -0.53, 1.07), 1.0, 0.25, 'neck'), ((-0.05, -0.36, 1.12), 0.74, 0.2, 'chest'), ((0.07, -0.1, 1.12), 0.5, 0.12, 'chest'), ((0.17, -0.56, 0.99), 0.62, 0.155, 'neck'), ((-0.17, -0.56, 0.99), 0.56, 0.155, 'neck')]          # the last two: a ruff, swept back from behind the ears down both sides of the neck
    for i, (p, L_, r_, bn) in enumerate(MANE):
        m.bone('m%d' % i, V(p) - V((0, 0, 0.05)), bn)
    TL = [(0, 0.62, 0.86), (0, 0.8, 0.9), (0, 0.96, 1.0), (0, 1.08, 1.13)]
    m.bone('tail1', TL[0], 'body'); m.bone('tail2', TL[1], 'tail1'); m.bone('tail3', TL[2], 'tail2'); m.bone('lid', (0, -0.14, 1.12), 'chest'); m.bone('last', (0, -0.05, 0.9), 'chest')
    m.bone('fire', (0, 0.1, 0.98), 'chest'); m.bone('fireB', (0, 0.4, 0.92), 'body'); m.bone('coal', (0, -0.14, 0.82), 'chest'); m.bone('coalB', (0, 0.28, 0.83), 'body'); m.bone('ash', (0, -0.12, 0.8), 'chest'); m.bone('ashB', (0, 0.28, 0.81), 'body')
    m.bone('edge', (0, -0.1, 0.84), 'chest'); m.bone('edgeB', (0, 0.36, 0.83), 'body'); m.bone('throat', h(0, -0.55, 0.96), 'head'); m.bone('eyes', h(0, -0.6, 1.0), 'head'); m.bone('ribL', (0.33, -0.13, 0.76), 'chest'); m.bone('ribR', (-0.33, -0.13, 0.76), 'chest')

    def burnt(c, p, t, burn, fire):
        """Wood colour at p, t along the board: black at the ends and in patches, singed where the fire is."""
        e = s01(abs(t - 0.5), 0.2, 0.46); n = 0.5 + 0.5 * noise.noise(V(p) * 7.0 + Vector((3, 1, 7))); k = max(e * burn * 1.5, s01(n, 0.42, 0.67) * burn); q = mix(c, CHAR, min(0.96, k))
        return mix(q, LIT, 0.7 * max(0.0, 1 - (V(p) - V(fire)).length / 0.13)) if fire is not None else q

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
            for a, q in ((0, (3, 2, 1, 0)), (1, tuple(n_ * 4 + q for q in range(4)))):          # an end that glows has its own face over it
                if not lit[a]: f.append(q); uv.append([(0, 0), (0.02, 0), (0.02, w), (0, w)])
            c_ = sum(v, Vector()) / len(v); q = f[0]
            if (v[q[1]] - v[q[0]]).cross(v[q[2]] - v[q[0]]).dot(v[q[0]] - c_) < 0:
                f = [tuple(reversed(q)) for q in f]; uv = [list(reversed(q)) for q in uv]
            pc = m.mesh(v, f, vc, bone, 'timber', 50, uv=uv)
        if w1:
            ax_ = R_ @ V((0, 1, 0)); pc['v'] = [v - ax_ * ((v - p0).dot(ax_) * (1 - w1 / w) * max(0.0, min(1.0, (v - p0).dot(d) / d.length_squared))) for v in pc['v']]
        hb = {'chest': 'edge', 'body': 'edgeB', 'head': 'eyes'}.get(bone, bone)          # at the end these draw back into the wood
        for sb in rim:
            v, vc, f = [], [], []; k_ = 3
            for i in range(k_ + 1):
                t = 0.03 + 0.94 * i / k_; j = max(0.0, 0.45 + 0.55 * math.sin(i * 2.7 + sd * 1.9 + sb + p0[0] * 9)); wd = 0.004 + 0.02 * j; o = p0 + d * t + R_ @ V((warp * (1 - (2 * t - 1) ** 2), 0, 0))
                v += [o + R_ @ V((th * 0.5 + 0.004, sb * (w * 0.5 - wd), 0)), o + R_ @ V((th * 0.5 + 0.006, sb * (w * 0.5 + 0.002), 0)), o + R_ @ V((th * 0.5 - 0.004 - 0.016 * j, sb * (w * 0.5 + 0.003), 0))]; vc += [heat(0.08), heat(0.3 + 0.3 * j), heat(0.1)]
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
        if head:                                                      # a hammered dome, no more than you can see of it
            a_ = d.orthogonal().normalized(); b_ = d.cross(a_); rg = [p + d * 0.003 + (a_ * math.cos(q * 1.0472) + b_ * math.sin(q * 1.0472)) * r * 1.9 for q in range(6)] + [p - d * 0.0115]
            m.mesh(rg, [[(q + 1) % 6, q, 6] for q in range(6)], [dark(NAIL, 0.55)] * 6 + [light(NAIL, 0.25)], bone, 'iron', 180)

    def bolt(p, r, half, bone):
        """The pin a joint turns on: it covers the gap whatever the leg is doing."""
        p = V(p); m.cone(p - V((half, 0, 0)), p + V((half, 0, 0)), r, r, IRONC, bone, n=7, mat='iron', thr=50)
        for s_ in (1, -1):
            m.cone(p + V((s_ * half, 0, 0)), p + V((s_ * (half + 0.016), 0, 0)), r * 0.62, r * 0.5, NAIL, bone, n=5, mat='iron', thr=80)

    def cut(pts, O, X_, Y_, th, col, bone, out, lit=(), jag=(), lw=0.3, back=True):
        """A piece sawn (and broken) out of a board: outline pts (x along the grain X_, y up Y_) at O, its good face toward out.
        lit = the edges still burning, jag = outline points whose wood is charred."""
        X_, Y_ = V(X_).normalized(), V(Y_); Y_ = (Y_ - X_ * X_.dot(Y_)).normalized(); N_ = X_.cross(Y_); N_ = N_ if N_.dot(V(out)) > 0 else -N_; O = V(O); n = len(pts); at = lambda q, z: O + X_ * q[0] + Y_ * q[1] + N_ * z
        v = [at(q, th / 2) for q in pts] + [at(q, -th / 2) for q in pts]; vc = [mix(col(q) if callable(col) else col, CHAR, 0.85 if i in jag else 0.0) for i, q in enumerate(pts)] * 2; vc = vc[:n] + [dark(c, 0.7) for c in vc[n:]]
        tri = [list(t) for t in tessellate_polygon([[V((x, y, 0)) for x, y in pts]])]; f, uv = [], []; u0 = m.rnd.random() * 3; w_ = lambda i: (u0 + pts[i % n][0], pts[i % n][1])
        for t in tri:
            s_ = (v[t[1]] - v[t[0]]).cross(v[t[2]] - v[t[0]]).dot(N_) > 0; t = t if s_ else t[::-1]; f += [t, [i + n for i in t[::-1]]][:1 + back]; uv += [[w_(i) for i in t], [w_(i) for i in t[::-1]]][:1 + back]
        c_ = sum(v[:n], Vector()) / n; area = sum(pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1] for i in range(n)); fv, ff, fc = [], [], []
        for i in range(n):
            j = (i + 1) % n; q = [i, i + n, j + n, j]
            if (v[q[1]] - v[q[0]]).cross(v[q[2]] - v[q[0]]).dot((X_ * (pts[j][1] - pts[i][1]) - Y_ * (pts[j][0] - pts[i][0])) * area) < 0: q.reverse()
            if i in lit:                                              # it shows as a glowing line along the good face as well
                e = (X_ * (pts[j][1] - pts[i][1]) - Y_ * (pts[j][0] - pts[i][0])).normalized() * (1 if area > 0 else -1); k = len(fv); h_ = 0.012 * lw / 0.3
                fv += [v[i] - e * h_ + N_ * 0.002, v[j] - e * h_ + N_ * 0.002, v[i] + e * 0.002 + N_ * 0.002, v[j] + e * 0.002 + N_ * 0.002, v[i + n] + e * 0.002, v[j + n] + e * 0.002]; fc += [heat(0.08)] * 2 + [heat(0.5)] * 2 + [heat(0.16)] * 2
                for a_, b_, c1, d_ in ((0, 1, 3, 2), (2, 3, 5, 4)):
                    g_ = [k + a_, k + b_, k + c1, k + d_]; want = N_ if a_ == 0 else e; ff.append(g_ if (fv[g_[1]] - fv[g_[0]]).cross(fv[g_[2]] - fv[g_[0]]).dot(want) > 0 else g_[::-1])
            else: f.append(q); uv.append([(0, 0), (th, 0), (th, 0.05), (0, 0.05)])
        pc = m.mesh(v, f, vc, bone, 'timber', 40, uv=uv)
        if ff: raw(m, fv, ff, fc, {'head': 'eyes'}.get(bone, bone), 'fire')
        return pc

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
            k3 = i if i < 3 else 5 - i; cl = (mix(WD2, WD, 0.3), mix(WD, BLK, 0.35), mix(BLK, CHAR, 0.6))[k3] if bone == 'chest' else (mix(WD, BLK, 0.5), mix(BLK, CHAR, 0.5), CHAR)[k3]
            board(p(0) + V((0, j, j)), p(1) + V((0, j * 1.6, -j)), w, 0.036, bn, up=n, col=cl, burn=(0.45, 0.6, 0.85)[k3], warp=0.014, sd=i, lit=(0, bone == 'body'), w1=w1, rim=() if k3 == 0 else (1 if n.x > 0 else -1,))
            for t in () if k3 == 2 else (0.12, 0.88) if bone == 'chest' else (0.9,):       # two nails through each end of a board
                ax_ = V((n.z, 0, -n.x)); k_ = lerp(w, w1 or w, t) * 0.24
                for q in (-k_, k_):
                    nail(p(t, 0.018) + ax_ * q, -n, 0.03, bn, r=0.014)
    hoop((-0.47, 0.355, 0.375, 0.835), (0.15, 0.265, 0.245, 0.875), 'chest', (56, 96, 136, 224, 264, 304), 0.196, w1=0.142)          # deep in front, drawn up behind
    hoop((0.1, 0.225, 0.19, 0.88), (0.63, 0.225, 0.165, 0.815), 'body', (54, 98, 142, 218, 262, 306), 0.118, sd=4)
    for sx in (1, -1):                                               # two charred boards along the spine: the fire shows between them, not instead of them
        board((sx * 0.1, 0.1, 1.075), (sx * 0.075, 0.61, 0.965), 0.105, 0.034, 'body', up=(sx * 0.35, 0, 1), col=mix(BLK, CHAR, 0.5), burn=0.75, lit=(0, 0), rim=(-1, 1))
    # stringers: the blocks a pallet stands on, one over the shoulders, one at the hips, nailed
    for (y, w, z, bone) in ((-0.16, 0.6, 1.195, 'lid'), (0.49, 0.44, 0.995, 'body')):
        board((-w / 2, y, z), (w / 2, y + 0.02, z - 0.012), 0.12, 0.07, bone, up=(0, 0, 1), col=mix(WD, BLK, 0.3), burn=0.6, big=True)
        for sx in (1, -1):
            for dy in (-0.028, 0.03):
                nail((sx * w * 0.38, y + dy, z + 0.036), (0, 0, -1), 0.03, bone)
    for z, w_ in ((0.92, 0.36), (0.8, 0.4), (0.69, 0.3)):               # the end of the pallet: three boards across the rump
        board((-w_ / 2, 0.625 + 0.02 * (z > 0.8), z), (w_ / 2, 0.635, z + 0.012), 0.085, 0.03, 'body', up=(0, 1, 0), col=mix(BLK, CHAR, 0.4), burn=0.7, rim=(1,))
    # breast: a keel board down the middle, two nailed across it
    for sx in (1, -1):                                               # a V from the shoulders to the keel, a shorter one inside it: the fire shows between
        board((sx * 0.035, -0.5, 0.5), (sx * 0.375, -0.42, 0.99), 0.12, 0.038, 'chest', up=(sx * 0.25, -1, 0), col=mix(WD2, WD, 0.35), burn=0.4, lit=(0, 1), sd=sx)
        board((sx * 0.02, -0.535, 0.69), (sx * 0.19, -0.5, 0.95), 0.085, 0.032, 'chest', up=(sx * 0.2, -1, 0), col=mix(WD, BLK, 0.4), burn=0.6, lit=(0, 1), sd=sx + 2)
        nail((sx * 0.31, -0.452, 0.9), (0, 1, 0), 0.03, 'chest', r=0.016)
    board((0, -0.40, 0.43), (0, -0.545, 0.74), 0.1, 0.036, 'chest', up=(0, -1, -0.3), col=BLK, burn=0.7, lit=(1, 0)); nail((0, -0.55, 0.62), (0, 1, 0.3), 0.03, 'chest', r=0.016)
    # ---- legs: four-by-fours, a coal in every joint and an iron pin through it
    for sx, f, b in ((1, 'legFL', 'legBL'), (-1, 'legFR', 'legBR')):
        xf, xb = sx * 0.4, sx * 0.29
        A = [(xf * 0.95, -0.24, 0.82), (xf * 1.2, -0.05, 0.485), (xf * 0.86, -0.23, 0.105)]; B = [(xb * 0.93, 0.42, 0.81), (xb * 1.12, 0.2, 0.5), (xb * 1.02, 0.54, 0.29)]
        m.leg(f, *A, 'chest'); m.leg(b, *B, 'body')
        # shoulder and haunch: a broad plank sawn to a taper, and a second one crossed over it. The mass is up here; the shins stay thin
        X = lambda p0, p1, w, w1, nm, th, col, burn, **k: board(p0, p1, w, th, nm, up=(1, 0, 0), col=col, burn=burn, big=True, w1=w1, **k)
        o1 = V((sx * 0.02, 0, 0)); o2 = V((sx * 0.066, 0, 0))
        X(V((xf * 0.78, -0.13, 1.14)) + o1, V(A[1]) + o1 * 0.6, 0.27, 0.125, f, 0.08, mix(WD2, WD, 0.45), 0.4, fire=A[1], lit=(0, 0)); c0, c1 = V((xf * 0.86, -0.375, 1.0)) + o2, V((xf * 1.0, -0.03, 0.66)) + o2; X(c0, c1, 0.155, 0.125, f, 0.042, light(RAW, 0.1), 0.16, lit=(0, 0))
        X(V((xb * 0.76, 0.53, 0.97)) + o1, V(B[1]) + o1 * 0.6, 0.31, 0.13, b, 0.08, mix(BLK, WD, 0.25), 0.7, fire=B[1], lit=(0, 0)); d0, d1 = V((xb * 0.94, 0.235, 0.86)) + o2, V((xb * 0.96, 0.46, 0.62)) + o2; X(d0, d1, 0.15, 0.11, b, 0.042, mix(WD, BLK, 0.2), 0.6, lit=(0, 1), rim=(1,))
        for nm, e0, e1, t in ((f, c0, c1, 0.2), (f, c0, c1, 0.78), (b, d0, d1, 0.22), (b, d0, d1, 0.8)):
            for q in (-0.026, 0.026):
                nail(e0.lerp(e1, t) + V((sx * 0.024, q, q)), (-sx, 0, 0), 0.03, nm, r=0.016)
        lf = turn(c1 - c0, (sx, 0, 0)); lp = lambda x, y, z: c0.lerp(c1, 0.49) + lf @ V((x + 0.0225, y, z))         # stencilled down that pale plank: the barcode it came in with
        flat = lambda x, y, z, w, h_, col: raw(m, [lp(x, y + a_ * w / 2, z + b_ * h_ / 2) for a_, b_ in (((-1, -1), (1, -1), (1, 1), (-1, 1)))], [[0, 1, 2, 3], [3, 2, 1, 0]], [col] * 4, f, 'matte')
        for k, w_ in enumerate((0.016, 0.007, 0.012, 0.006, 0.018, 0.007)): flat(0.001, 0, -0.075 + 0.0235 * k, 0.092 if k else 0.092, w_, CHAR)
        flat(0.001, 0, 0.085, 0.085, 0.02, INK)
        for (nm, P3, w0, w1, t1) in ((f, A, 0.18, 0.145, 0.105), (b, B, 0.195, 0.13, 0.088)):
            a0, a1, a2 = (V(p) for p in P3); o = V((sx * 0.02, 0, 0))
            board(a1 - (a2 - a1).normalized() * 0.03 - o * 0.3, a2 + (a2 - a1).normalized() * 0.03 - o * 0.3, w1, t1, nm + '2', up=(sx, 0, 0), col=mix(BLK, CHAR, 0.55), burn=0.8, fire=a1, big=nm == f, lit=(0, 0), w1=w1 * 0.8, rim=(-1,))
            m.bone(nm + 'k', a1, nm + '2'); core(m.ball(a1 + o * 0.5, 0.084, ORANGE, nm + 'k', mat='lava', sub=1), a1, (0.09,) * 3, 0.8, 0.52); bolt(a1 + o * 0.6, 0.038, 0.08, nm)
        # hock to paw, and paws of offcuts with a nail through each toe
        h0, h1 = V((B[2][0], 0.55, 0.32)), V((B[2][0], 0.45, 0.06)); board(h0, h1, 0.118, 0.09, b + '3', up=(sx, 0, 0), col=mix(BLK, CHAR, 0.6), burn=0.8, lit=(1, 0), rim=(-1,)); bolt(B[2], 0.04, 0.062, b + '3')
        for nm, x, y in ((f + '3', A[2][0], -0.25), (b + '3', B[2][0], 0.43)):
            m.plank((x, y, 0.07), (0.195, 0.195, 0.13), mix(BLK, CHAR, 0.5), nm, bevel=0.024, cuts=1)
            if nm == f + '3':
                bolt((x, y + 0.02, 0.105), 0.042, 0.104, f + '3')
            for k in (-1, 0, 1):
                m.plank((x + k * 0.066, y - 0.12 + 0.012 * abs(k), 0.04), (0.06, 0.115, 0.066), mix(WD, CHAR, 0.6), nm, rot=(0, 0, k * 8), bevel=0.0, cuts=0); m.cone((x + k * 0.07, y - 0.155 + 0.014 * abs(k), 0.05), (x + k * 0.084, y - 0.255 + 0.014 * abs(k), 0.012), 0.019, 0.002, NAIL, nm, n=4, mat='iron', cap=False, thr=180)
    # ---- neck
    for i, a in enumerate((25, 90, 150, 210, 270, 335)):
        a = math.radians(a); n = V((math.sin(a), 0.2 * math.cos(a), math.cos(a) * 0.9)).normalized(); c0, c1 = V((0, -0.35, 0.93)), h(0, -0.5, 0.985); board(c0 + n * 0.215, c1 + V((n.x * 0.165, n.y * 0.13, n.z * 0.13)), 0.15, 0.03, 'neck', w1=0.115, up=n, col=mix(BLK, WD, (0.9, 0.55, 0.1, 0.1, 0.55, 0.9)[i]), burn=0.55, rim=() if i in (0, 5) else (1,))
    # ---- head: crate boards nailed into a muzzle, a grin of nails, the fire behind it all
    core(m.ell(h(0, -0.62, 0.99), (0.15, 0.15, 0.095), ORANGE, 'throat', fuse=None, mat='fire'), h(0, -0.7, 0.95), (0.2, 0.25, 0.16), 1.0, 0.5)
    hot(m.box(h(0, -0.8, 0.945), (0.15, 0.27, 0.05), ORANGE, 'throat', mat='fire'), lambda v: heat(0.14 + 0.8 * s01(v.y, -1.12, -0.82)))
    board(h(0, -0.42, 1.135), h(0, -0.77, 1.085), 0.33, 0.045, 'head', up=(0, -0.15, 1), col=RAW, burn=0.2, big=True, lit=(0, 0))                                   # skull: raw pallet, the lightest wood on it
    pc = board(h(0.0, -0.72, 1.075), h(0, -1.02, 0.995), 0.2, 0.04, 'head', up=(0, -0.26, 1), col=light(RAW, 0.12), burn=0.12, big=True, lit=(0, 0)); pc['vc'] = [mix(c, CHAR, 0.92 * s01(-(v.y + 0.23), 0.93, 1.01)) for v, c in zip(pc['v'], pc['vc'])]      # bridge, charred at the nose
    for x, y in ((0.1, -0.47), (-0.1, -0.47), (0.055, -0.76), (-0.055, -0.76)):
        nail(h(x, y, 1.165 - 0.14 * (-0.42 - y) - (0.03 if y < -0.7 else 0)), (0, 0, -1), 0.03, 'head', r=0.014)
    for sx in (1, -1):
        H = lambda x, y, z: h(sx * x, y, z)
        # the cheek: one pale board that split along its grain. Fire in the split, splinters along its lower edge
        ck = H(0.156, -0.42, 1.03); cx = H(0.126, -0.77, 1.0) - ck; cc = lambda q: mix(mix(RAW, WD2, 0.25), mix(WD, CHAR, 0.6), s01(0.09 - q[0], 0.0, 0.09) * 0.9 + 0.35 * s01(-q[1], 0.05, 0.12))
        cut([(0.0, 0.028), (0.075, 0.022), (0.13, 0.046), (0.2, 0.004), (0.27, 0.018), (0.36, -0.012), (0.36, 0.07), (0.2, 0.092), (0.03, 0.09)], ck, cx, (0, 0, 1), 0.034, cc, 'head', (sx, 0, 0), lit=(0, 1, 2, 3, 4), lw=0.12, back=False)
        cut([(0.0, 0.004), (0.02, -0.055), (0.0, -0.085), (0.07, -0.088), (0.085, -0.125), (0.13, -0.092), (0.19, -0.118), (0.225, -0.085), (0.3, -0.1), (0.36, -0.072), (0.36, -0.038), (0.27, -0.012), (0.2, -0.026), (0.13, 0.014), (0.075, -0.01)], ck + V((sx * 0.004, 0, 0)), cx, (0, 0, 1), 0.034, cc, 'head', (sx, 0, 0), lit=(10, 11, 12, 13), lw=0.12, jag=(2, 4, 6, 8), back=False)
        fb = [ck + V((-sx * 0.012, 0, 0)) + cx.normalized() * a + V((0, 0, b_)) for a, b_ in ((0.01, -0.02), (0.355, -0.045), (0.355, 0.01), (0.13, 0.055), (0.01, 0.04))]; q3 = [0, 1, 2, 3, 4]; raw(m, fb, [q3 if (fb[1] - fb[0]).cross(fb[2] - fb[0]).x * sx > 0 else q3[::-1]], [heat(0.7), heat(0.62), heat(0.66), heat(0.8), heat(0.6)], 'eyes')
        L0 = H(0.12, -0.7, 0.985); lx = H(0.078, -1.03, 0.955) - L0; lc = lambda q: mix(mix(RAW, WD2, 0.15), CHAR, max(s01(q[0] + 0.5 * abs(q[1]), 0.235, 0.335), 0.75 * s01(-q[1], 0.012, 0.05), 0.5 * s01(q[0], 0.05, 0.0)))          # lips: charred along the edge the nails are driven into, the front end burnt to splinters
        cut([(0.0, -0.04), (0.055, -0.05), (0.075, -0.026), (0.1, -0.048), (0.15, -0.052), (0.172, -0.024), (0.195, -0.05), (0.25, -0.046), (0.275, -0.02), (0.352, -0.034), (0.305, -0.008), (0.366, 0.012), (0.318, 0.024), (0.338, 0.046), (0.15, 0.05), (0.0, 0.046)], L0, lx, (0, 0, 1), 0.036, lc, 'head', (sx, -0.14, 0.15), jag=(9, 11, 13), lit=(10, 12), lw=0.12)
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
        # ears: the ends of the two boards it was torn from. Long splinters, the break still burning, a nail that came along
        eo, ex, ey = H(0.125, -0.455, 1.1), V((sx * 0.62, 0.42, 0.95)), V((sx * 1, 0.1, -0.6)); ec_ = lambda q: mix(mix(WD2, WD, 0.3), CHAR, s01(q[0], 0.13, 0.3) * 0.95)
        E_ = [(-0.03, -0.06), (0.1, -0.078), (0.2, -0.062), (0.335, -0.04), (0.25, -0.016), (0.285, 0.004), (0.185, 0.022), (0.225, 0.05), (0.1, 0.072), (-0.03, 0.062)] if sx > 0 else [(-0.03, -0.06), (0.1, -0.078), (0.215, -0.066), (0.245, -0.035), (0.19, -0.02), (0.31, 0.002), (0.2, 0.026), (0.16, 0.06), (0.08, 0.072), (-0.03, 0.062)]      # they are not a pair
        cut(E_, eo, ex, ey, 0.03, ec_, eb, (0, -1, 0.2), lit=(2, 3, 4, 5, 6), lw=0.17); en_ = ex.normalized(); nn_ = V((0, -1, 0.35)).normalized(); nail(eo + en_ * 0.07 + nn_ * 0.018, -nn_, 0.03, eb, r=0.017)
        # teeth: nails driven in from inside the lip, none like the next; the canines are two big ones, bent
        for y, z_, L_, a, b_, r_ in ((-0.925, 0.925, 0.062, 0.05, -0.12, 0.0135), (-0.875, 0.925, 0.092, -0.1, 0.1, 0.0165), (-0.82, 0.93, 0.055, 0.12, 0.16, 0.013), (-0.77, 0.935, 0.075, -0.05, -0.1, 0.015)):
            nail(H(0.064 + 0.115 * (y + 1.0), y, z_), (sx * a, b_ * (1 if sx > 0 else 0.4) + 0.05 * sx, -1), L_ * (1 if sx > 0 else 1.12 - (y * 37 % 0.3)), 'head', r=r_, head=False)
        k0 = H(0.062, -0.985, 0.935); k1 = k0 + V((sx * 0.012, -0.022, -0.085)); k2 = k1 + V((-sx * 0.012, 0.045, -0.07)); m.ctube([k0, k0.lerp(k1, 0.65), k1 + V((0, 0.003, -0.012)), k2], [0.02, 0.0185, 0.0165, 0.002], [NAIL] * 4, 'head', mat='iron', n=6, sub=2, caps=False)
        for y, L_, a, b_, r_ in ((-0.955, 0.1, 0.06, -0.12, 0.017), (-0.9, 0.058, -0.1, 0.1, 0.013), (-0.845, 0.07, 0.08, 0.0, 0.0145), (-0.79, 0.05, 0.0, 0.14, 0.013)):
            nail(H(0.044 + 0.1 * (y + 1.0), y, 0.83 - 0.1 * (y + 0.9)), (sx * a, b_, 1), L_, 'jaw', r=r_, head=False)
    m.plank(h(0, -1.035, 0.985), (0.12, 0.05, 0.075), CHAR, 'head', bevel=0.018, cuts=0)
    pc = board(h(0, -0.58, 0.865), h(0, -0.98, 0.8), 0.17, 0.038, 'jaw', up=(0, 0.16, -1), col=mix(WD, WD2, 0.4), burn=0.4, big=True, lit=(0, 0)); pc['vc'] = [mix(c, CHAR, 0.9 * s01(-(v.y + 0.23), 0.8, 0.97)) for v, c in zip(pc['v'], pc['vc'])]
    v, vc, f = [], [], []                                            # the mouth: the furnace door open. White at the back, dark red at the lips; the tongue is a charred slat with fire down its split
    for y, hh in ((-0.57, 0.95), (-0.69, 0.84), (-0.82, 0.62), (-0.975, 0.3)):
        for x, k in ((-0.062, 0.75), (-0.046, 0.7), (-0.038, 0.03), (-0.008, 0.06), (0.0, 0.95), (0.008, 0.06), (0.038, 0.03), (0.046, 0.7), (0.062, 0.75)): v.append(h(x * (1.1 + 0.8 * (y + 0.57)), y, 0.9 + 0.155 * (y + 0.57) + (0.02 if 0 < abs(x) < 0.04 else 0))); vc.append(heat(hh * k))
    for i in range(3): f += [[i * 9 + k, i * 9 + k + 1, i * 9 + k + 10, i * 9 + k + 9] for k in range(8)]
    raw(m, v, f if (v[1] - v[0]).cross(v[10] - v[1]).z > 0 else [q[::-1] for q in f], vc, 'tong')
    for sx in (1, -1):
        L0 = h(sx * 0.085, -0.6, 0.885); lx = h(sx * 0.062, -0.95, 0.825) - L0; lc = lambda q: mix(mix(RAW, WD2, 0.4), CHAR, max(s01(q[0], 0.24, 0.345), 0.7 * s01(q[1], 0.004, 0.03)))
        cut([(0.0, -0.028), (0.2, -0.03), (0.352, -0.022), (0.315, -0.004), (0.372, 0.014), (0.29, 0.022), (0.265, 0.004), (0.235, 0.03), (0.17, 0.026), (0.15, 0.006), (0.125, 0.03), (0.0, 0.028)], L0, lx, (0, 0, 1), 0.03, lc, 'jaw', (sx, 0, 0), jag=(2, 4))
    # ---- the mane: four tongues of smoke in a row from between the ears to the withers, the tallest over the nape, each rising and
    # swept back to a point, with room to see through between them. Alight only at the root
    for i, (p, L_, r_, bn) in enumerate(MANE):
        p = V(p); k = 1 if p.x >= 0 else -1; q = lambda x, y, z: p + V((k * x, y * L_, z * L_))
        wisp(m, [p - V((k * 0.03, 0, 0.03)), q(0.1, 0.16, 0.06), q(0.17, 0.42, 0.18), q(0.2, 0.7, 0.36), q(0.2, 0.95, 0.56)] if i > 2 else [p - V((0, 0, 0.05)), q(0.0, 0.08, 0.16), q(0.03, 0.24, 0.35), q(0.05, 0.48, 0.54), q(0.0, 0.76, 0.72), q(0.05, 1.05, 0.9)], r_, ['m%d' % i] * (5 if i > 2 else 6), n=max(7, int(5 + 9 * L_)), k=0.9, end=0.82 if i > 2 else 1.0)
        if i < 3: tongue(m, p - V((0, 0.02, 0.05)), (p.x * 1.5, 0.45, 1.0), 0.13 + 0.6 * r_, 0.05, 'm%d' % i, side=(k, 0.2, 0), curl=0.3, n=4, st=4)
    # the tail ends in one more, off the flame at the end of the lath
    wisp(m, [(0, 0.9, 0.96), (0.03, 1.02, 1.07), (-0.04, 1.14, 1.2), (0.05, 1.28, 1.34), (-0.02, 1.4, 1.5), (0.05, 1.48, 1.64)], 0.1, ['tail3'] * 6, n=10, k=0.9)
    # and the last of it, when it is dead: one thread off the coal
    wisp(m, [(0, -0.05, 0.92), (0.04, -0.03, 1.12), (-0.03, 0.0, 1.32), (0.05, 0.04, 1.54), (0.0, 0.08, 1.75)], 0.1, ['last'] * 5, n=9, root=0.24, k=0.9)
    m.bone('emb', (0, -0.12, 0.8), 'chest')                                # what is knocked out of its ribs
    for x, y, z, r_ in ((0.36, -0.2, 0.86, 0.24), (-0.36, -0.2, 0.86, 0.24), (0.3, 0.12, 0.98, 0.17), (-0.3, 0.12, 0.98, 0.17)): puff(m, (x, y, z), (0, 0, 1), r_, 'emb', 0.9, 1.0, k=0.9)
    m.bone('spit', h(0, -0.95, 0.89), 'head')                          # what flies when the nails meet
    for x, r_ in ((0.075, 0.2), (-0.075, 0.24)): puff(m, h(x, -0.96, 0.89), (0, 0, 1), r_, 'spit', 0.9, 1.0, k=0.9)
    board((0, 0.56, 0.84), (0, 0.82, 0.915), 0.09, 0.036, 'tail1', up=(0, -0.3, 1), col=WD, burn=0.4); board((0, 0.79, 0.895), (0, 0.97, 1.01), 0.065, 0.03, 'tail2', up=(0, -0.6, 0.8), col=WD, burn=0.95, lit=(0, 0))
    for sx, L_ in ((1, 0.2), (-1, 0.18)):
        tongue(m, (sx * 0.02, 0.9, 0.95), (sx * 0.4, 0.75, 0.9), L_, 0.055, 'tail3', side=(sx or 1, 0, 0), curl=0.3)
    k_ = 0.9; m.scale_all(k_)

    # ---------------------------------------------------------------- motion (after the wolf's, looser: nothing in it is glued)
    F, H_ = [('legFL', 0.0), ('legFR', 0.13)], [('legBL', 0.52), ('legBR', 0.63)]
    for i in range(3):
        m.spring('tail%d' % (i + 1), V(TL[i + 1]) * k_, f=2.3, damp=0.3, limit=45)
    for i, (p, L_, r_, bn) in enumerate(MANE):
        m.spring('m%d' % i, (V(p) + (V((0, 0.6, 0.3)) if i > 2 else V((0, 0.45, 0.45))) * L_) * k_, f=2.6 - 0.8 * L_, damp=0.32, limit=26, gain=0.8)
    for b, sx in (('earL', 1), ('earR', -1)):
        m.spring(b, h(sx * 0.3, -0.45, 1.36) * k_, f=7, damp=0.25, limit=30, gain=0.6)
    FA, HA = (0.09 * k_, 0.1 * k_), (0.12 * k_, 0.27 * k_)
    MN = ('m0', 'm1', 'm2', 'm3', 'm4'); mn = lambda f: {b: f(i) for i, b in enumerate(MN)}
    puffs = lambda t, k=1.0: {**mn(lambda i: P(rot=(4 * sn(t * 2, -0.12 * i) * k, 5 * sn(t, 0.2 * i) * k, 0), s=(1, 1, 1 + 0.07 * k * sn(t * 3, -0.17 * i)))), 'tail3': P(s=1 + 0.08 * k * sn(t * 3)), 'last': P(s=0.02), 'emb': P(s=0.02), 'spit': P(s=0.02)}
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
                         **mn(lambda i: P(rot=(-15 - 7 * sn(t, 0.12 - 0.08 * i), 4 * sn(t, 0.2 * i), 0), s=(1, 1.08, 1))), 'last': P(s=0.02), 'emb': P(s=0.02), 'spit': P(s=0.02), 'fire': P(rot=(-26, 0, 0), s=(1, 1.1, 1.0 + 0.1 * k)), 'fireB': P(rot=(-26, 0, 0))})
    m.clip('move', 0.46, move, True)

    def attack(t):          # crouch, pounce with both front paws off the floor and the mouth wide open, snap, worry it, step back
        c = pulse(t, 0.0, 0.13, 0.2, 0.32); fly = bump(t, 0.19, 0.33, 0.46); bk = 1 - smooth01(seg(t, 0.68, 1.0)); k = smooth01((t - 0.2) / 0.2) * bk; bite = snap(t, 0.41, 0.455) * bk; sh = pulse(t, 0.45, 0.5, 0.66, 0.78); op = pulse(t, 0.08, 0.28, 0.41, 0.455); hop = bump(t, 0.7, 0.82, 0.96)
        w6 = sn((t - 0.46) * 5.6)                                 # jaws shut on it, and then it tears: left, right, left
        return {'body': P(loc=(0.03 * w6 * sh, 0.1 * c - 0.44 * k, -0.13 * c + 0.07 * fly - 0.03 * bite), rot=(3 * c - 21 * fly + 1 * bite, 0, 0)), 'chest': P(rot=(5 * c - 11 * fly + 3 * bite, 0, 12 * w6 * sh), s=(1 + 0.07 * c, 1, 1 + 0.04 * c)), 'neck': P(rot=(-12 * c + 8 * fly - 7 * bite - 9 * sh, 0, 22 * w6 * sh)),
                'head': P(rot=(-8 * c - 10 * op + 6 * bite, 24 * w6 * sh, 24 * sn((t - 0.43) * 5.6) * sh)), 'jaw': P(rot=(50 * op - 5 * bite, 0, 0)), 'spit': P(rot=(0, 0, 0), s=max(0.02, 1.25 * bump(t, 0.43, 0.49, 0.72))), 'throat': P(s=1 + 0.1 * op),
                'earL': P(rot=(-42 * max(c, k), 0, 0)), 'earR': P(rot=(-42 * max(c, k), 0, 0)), 'tail1': P(rot=(18 * c - 20 * k, 0, 0)), **mn(lambda i: P(rot=(18 * c - 14 * fly, 0, 0), s=1 + 0.16 * c)), 'last': P(s=0.02), 'emb': P(s=0.02), 'fire': P(s=(1 + 0.15 * c, 1, 1 + 0.5 * c + 0.3 * bite)), 'fireB': P(s=(1, 1, 1 + 0.5 * k)), 'coal': P(s=1 + 0.05 * c),
                '#legFL': P(loc=(0.02 * k, 0.03 * c - 0.42 * k, 0.42 * fly + 0.05 * hop), rot=(52 * fly, 0, 0)), '#legFR': P(loc=(-0.02 * k, 0.03 * c - 0.33 * k, 0.32 * bump(t, 0.2, 0.32, 0.44) + 0.05 * bump(t, 0.74, 0.86, 0.99)), rot=(46 * fly, 0, 0)),
                '#legBL': P(rot=(30 * k, 0, 0), loc=(0, -0.09 * k, 0.045 * k)), '#legBR': P(rot=(24 * k, 0, 0), loc=(0, -0.075 * k, 0.035 * k))}
    m.clip('attack', 0.62, attack, False)

    def hit(t):
        k = snap(t, 0.0, 0.16) * (1 - seg(t, 0.3, 1.0))
        jw = snap(t, 0.0, 0.1) * (1 - 0.55 * snap(t, 0.14, 0.26)) * (1 - seg(t, 0.4, 1.0))                                                          # it yelps, and the jaw snaps half shut on it
        return {'body': P(loc=(0.02 * k, 0.09 * k, -0.05 * k), rot=(-5 * k, 2 * k, 5 * k)), 'chest': P(rot=(-3 * k, 0, 6 * k), s=(1 + 0.12 * k, 1, 1 - 0.06 * k)), 'neck': P(rot=(-4 * k, -6 * k, 12 * k)), 'head': P(rot=(3 * k, -17 * k, 14 * k)), 'jaw': P(rot=(30 * jw, 0, 0)),
                'earL': P(rot=(-58 * k, -10 * k, 0)), 'earR': P(rot=(-58 * k, 10 * k, 0)), 'tail1': P(rot=(-26 * k, 0, 0)), **mn(lambda i: P(rot=(20 * k, 0, 10 * k))), 'last': P(s=0.02), 'emb': P(s=max(0.02, 1.25 * bump(t, 0.02, 0.2, 0.8))), 'spit': P(s=0.02), 'fire': P(s=(1.2 * k + 1 - k, 1, 1 - 0.55 * k)), '#legFL': P(loc=(0, 0.02 * k, 0.07 * k), rot=(24 * k, 0, 0))}
    m.clip('hit', 0.36, hit, False)

    def howl(t):            # Pack Howl: only from the shoulders up, js/monanim.js lays it over whatever the legs are doing
        k = pulse(t, 0.0, 0.2, 0.74, 1.0); q = sn(t * 9) * pulse(t, 0.2, 0.3, 0.65, 0.8)
        return {'neck': P(rot=(-34 * k, 0, 2 * q)), 'head': P(rot=(-30 * k + 1.5 * q, 0, 3 * q)), 'jaw': P(rot=(4 + 30 * k + 2 * q, 0, 0)), 'throat': P(s=1 + 0.12 * k), 'earL': P(rot=(-38 * k, 0, 0)), 'earR': P(rot=(-38 * k, 0, 0)), 'spit': P(s=0.02),
                **mn(lambda i: P(rot=(-10 * k, 0, 0), s=(1 + 0.25 * k, 1 + 0.25 * k, 1 + 0.45 * k))), 'fire': P(s=(1 + 0.2 * k, 1, 1 + 0.9 * k)), 'fireB': P(s=(1, 1, 1 + 0.9 * k)), 'last': P(s=0.02), 'emb': P(s=0.02)}
    m.clip('buff', 0.95, howl, False)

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
        **{k_: P(s=1 - 0.45 * s01(t, 0.4, 0.8)) for k_ in ('legFLk', 'legFRk', 'legBLk', 'legBRk')}, 'throat': P(s=max(0.02, q_(t, 0.4, 0.8))), 'eyes': P(s=max(0.02, q_(t, 0.4, 0.55))), 'spit': P(s=0.02), 'emb': P(s=max(0.02, 1.5 * bump(t, 0.02, 0.12, 0.36))), 'edge': P(s=1 - 0.09 * s01(t, 0.55, 0.95)), 'edgeB': P(s=1 - 0.12 * s01(t, 0.55, 0.95)), 'fire': P(s=(1 + 0.5 * bump(t, 0.02, 0.14, 0.4)) * max(0.02, q_(t, 0.4, 0.9))), 'fireB': P(s=max(0.02, q_(t, 0.25, 0.55))), 'tong': P(s=1 - 0.3 * s01(t, 0.5, 0.8)), 'tail3': P(s=max(0.02, q_(t, 0.3, 0.9))),
        # each plume draws down into its own root while the body is still in the air; one thread of smoke comes off the coal and goes
        **mn(lambda i: P(rot=(-14 * s01(t, 0.1, 0.4), 0, 0), s=max(0.02, 1 - s01(t, 0.08 + 0.02 * i, 0.32 + 0.025 * i)))), 'last': P(rot=(-4, -32, 0), s=(max(0.02, bump(t, 0.4, 0.6, 0.82)),) * 2 + (max(0.02, bump(t, 0.38, 0.64, 0.82)),))})
    
    m.slim = True
