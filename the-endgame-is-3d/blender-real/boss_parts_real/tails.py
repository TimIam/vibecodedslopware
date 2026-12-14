# The other tails in the real look: club, stinger, whip, fox, switch. Same names, bones and paths as
# blender/boss_parts/tail_limbs.py: root (-9.4, 0, 10.6) on the rump, weights along body -> tail1..3 by arc length.

import math
import random

from mathutils import Vector

from . import kit as K
from .kit import V, lerp, smooth01, tint, noise3, fbm, MID, Ell, Cone, ivory

CHAIN = 8.4       # length of the tail bone chain from the rump; past it everything rides tail3
T3 = {'tail3': 1}


def stalk(B, ctrl, n, rad, sides, col, fur, tip=True, mat='fur'):
    """A tail's own length: a tube along the smooth curve through ctrl, weighted along the chain."""
    pts, ss = K.resample(ctrl, n)
    L = ss[-1]
    v, f, ts, ang = K.tube(pts, rad, sides, tip=tip, root=True)
    w = [B.tail_w(min(1.0, t * L / CHAIN)) for t in ts]
    B.add(v, f, mat, w, lambda i, co: col(ts[i], ang[i], co), fur=lambda i, co: fur(ts[i], ang[i]))
    return pts, ss, L


def fringe(B, pts, ss, rng, ts=(0.2, 0.4, 0.6), L=(2.2, 2.8), W=1.15, shade=(0.8, 0.9), mat='fur'):
    """Hanks hanging under a tail."""
    n = len(pts)
    for t in ts:
        i = int(t * (n - 1))
        p = pts[i]
        d = (pts[min(i + 1, n - 1)] - pts[i - 1]).normalized()
        for sy in (1, -1):
            B.clump(p + V(0, 0.3 * sy, -0.3), (d * 0.4 + B.GRAV + V(0, 0.3 * sy, 0)).normalized(), rng.uniform(*L),
                    W, B.GRAV, B.tail_w(min(1.0, ss[i] / CHAIN)), shade=rng.uniform(*shade), curl=0.25,
                    nrm=V(0, sy, 0), thick=0.75, mat_name=mat)


def tail_club(B):
    """A heavy tail ending in a club: a mass of knobbed, cracked bone grown round the last joints, with horn spikes
    standing out of it all round on their own bosses; the tail's fur ends in a ruff where the bone begins."""
    B.mat('club', '#a8977a')
    rng = random.Random(3)
    ctrl = [(-9.4, 0, 10.6), (-13.0, 0, 12.2), (-15.6, 0, 12.1), (-17.6, 0, 11.2), (-19.0, 0, 10.5)]
    pts, ss, L = stalk(B, ctrl, 12, lambda t, a, i: lerp(1.25, 0.85, t) * (1 + 0.12 * smooth01(0.8, 1.0, t)), 9,
                       lambda t, a, co: tint(MID * lerp(0.95, 0.82, t)), lambda t, a: (lerp(0.75, 0.45, t), 0.8), tip=False)
    fringe(B, pts, ss, rng, (0.25, 0.5, 0.72))
    C = V(-21.2, 0, 10.0)
    dirs = []
    for k in range(6):
        a = math.radians(30 + 60 * k)
        dirs.append(V(-math.cos(a), math.sin(a), 0.12 if k % 2 else -0.1).normalized())
    for k in range(3):
        a = math.radians(60 + 120 * k)
        dirs.append(V(-math.cos(a) * 0.62, math.sin(a) * 0.62, 0.78).normalized())
    dirs.append(V(-0.55, 0, -0.83).normalized())

    def edit(g):
        g.add(Ell(tuple(C), (3.15, 3.05, 2.85)), 0.0)
        g.add(Cone((-18.4, 0, 10.8), tuple(C), 0.95, 1.7), 0.7)
        for d in dirs:
            if d.y < -0.01:
                continue
            g.add(Ell(tuple(C + V(d.x * 2.5, d.y * 2.4, d.z * 2.2)), (1.25, 1.25, 1.15)), 0.45)      # the spikes' bosses
        for (x, y, z, r) in ((-1.2, 1.5, 1.9, 0.9), (0.6, 1.9, -1.4, 1.0), (-2.0, 1.2, -1.6, 0.9), (1.9, 0.9, 1.3, 0.9),
                             (2.4, 1.2, -0.5, 0.8), (0.2, 0.0, -2.6, 1.0)):
            g.add(Ell(tuple(C + V(x, y, z)), (r, r, r * 0.8)), 0.4)                                  # knobs
    P, F, N = K.sculpt('tail_club', (-25.6, 0, 6.0), (-17.2, 4.4, 14.0), 0.1, edit, 1500)

    def bone(p, n):
        e, rid = K.cells(p, 0.8, 3)
        k = lerp(0.6, 1.0, smooth01(0.01, 0.07, e)) * lerp(0.86, 1.06, rid)
        k *= lerp(0.66, 1.0, smooth01(C.z - 2.6, C.z + 1.6, p.z)) * lerp(0.85, 1.0, smooth01(-0.3, 0.4, n.z))
        return ivory(k)
    K.add_mesh(P, F, N, 'club', T3, bone)
    for j, d in enumerate(dirs):
        base = C + V(d.x * 2.9, d.y * 2.8, d.z * 2.6)
        bend = V(-0.35, 0, 0.1) * (1 if j % 2 else -1)
        pts2 = [base - d * 0.5, base + d * 0.7, base + d * 1.6 + bend * 0.5, base + d * 2.5 + bend]
        v, f, ts, ang = K.tube(B.catmull(pts2, 2), lambda t, a, i: 0.88 * (1 - t) ** 0.8 + 0.03, 7)
        B.add(v, f, 'horn', T3, lambda i, co, ts=ts: ivory(lerp(0.5, 1.0, smooth01(0.12, 0.5, ts[i])) * lerp(1.0, 0.7, smooth01(0.85, 1.0, ts[i]))))
    for k in range(6):                         # the ruff where the fur ends
        a = 2 * math.pi * k / 6 + 0.3
        side = V(0, math.cos(a), math.sin(a))
        B.clump(V(-18.0, 0, 10.9) + side * 0.5, V(-1, 0, -0.25) + side * 0.9, rng.uniform(1.8, 2.4), 1.25, B.GRAV, T3,
                shade=rng.uniform(0.7, 0.82), curl=0.2, nrm=side, thick=0.8)


def tail_stinger(B):
    """A scorpion's tail in the beast's hide: eight armoured joints arching up and forward over the rump, each a
    keeled barrel whose rear rim laps over the next, bristles at the joints; then the sting, a glossy red bulb drawn
    out into a hooked point aimed ahead and down."""
    B.mat('sting', '#d8473a')
    rng = random.Random(13)
    ctrl = [(-9.4, 0, 10.6), (-12.8, 0, 12.0), (-16.0, 0, 12.5), (-18.9, 0, 13.6), (-20.6, 0, 15.6),
            (-20.3, 0, 17.8), (-18.7, 0, 19.1)]
    NSEG, PER = 8, 4
    pts, ss = K.resample(ctrl, NSEG * PER)
    fr = K.frames(pts)
    SIDES = 8
    for seg in range(NSEG):
        R = lerp(1.7, 1.15, seg / (NSEG - 1))
        i0 = seg * PER
        sub = pts[i0:i0 + PER + 1]
        tip = sub[-1] + fr[i0 + PER][0] * 0.35
        prof = [0.74, 1.0, 1.07, 1.02, 0.86]

        def rad(t, a, i, R=R, prof=prof):
            return R * prof[min(i, PER)] * (1 + 0.09 * math.cos(4 * a) + 0.07 * max(0.0, math.sin(a)) ** 6)
        v, f, ts, ang = K.tube(sub + [tip], rad, SIDES, tip=True, root=True, fr=fr[i0:i0 + PER + 1] + [fr[i0 + PER]])
        seg_len = ss[i0 + PER] - ss[i0]
        w = [B.tail_w(min(1.0, (ss[i0] + min(1.0, t * 1.1) * seg_len) / CHAIN)) for t in ts]
        sh = 0.9 if seg % 2 == 0 else 0.74

        def col(i, co, ts=ts, ang=ang, sh=sh):
            k = sh * lerp(0.6, 1.0, smooth01(0.0, 0.25, ts[i])) * lerp(1.0, 0.7, smooth01(0.72, 0.95, ts[i]))
            k *= 1 + 0.1 * math.cos(4 * ang[i])
            return tint(MID * k)
        B.add(v, f, 'fur', w, col, fur=lambda i, co, ts=ts: (0.16 + 0.14 * smooth01(0.5, 0.9, ts[i]), 0.4))
        if seg:                                         # bristles at the joint
            for sy in (1, -1):
                B.clump(sub[0] + fr[i0][1] * (0.7 * R * sy), (fr[i0][1] * sy * 0.8 - fr[i0][0] * 0.3 + B.GRAV * 0.4).normalized(),
                        rng.uniform(1.3, 1.8), 0.9, B.GRAV, B.tail_w(min(1.0, ss[i0] / CHAIN)), shade=rng.uniform(0.7, 0.85),
                        curl=0.3, nrm=fr[i0][1] * sy, thick=0.75)
    end = pts[-1]
    tdir = fr[-1][0]
    bulb = end + tdir * 1.5 + V(0, 0, -0.1)
    hook = B.catmull([end - tdir * 0.5, end + tdir * 0.6, bulb, bulb + tdir * 1.2 + V(0.1, 0, -0.15),
                      bulb + tdir * 2.2 + V(0.3, 0, -0.6), bulb + tdir * 2.9 + V(0.6, 0, -1.5), bulb + tdir * 3.0 + V(1.0, 0, -2.7)], 3)

    def srad(t, a, i):
        r = 0.34 + 1.3 * math.exp(-((t - 0.3) / 0.17) ** 2) + 0.5 * math.exp(-((t - 0.52) / 0.12) ** 2)
        r *= (1 - smooth01(0.6, 1.0, t)) ** 0.7 if t > 0.6 else 1.0
        return max(0.03, r) * (1 + 0.06 * math.cos(2 * a))
    v, f, ts, ang = K.tube(hook, srad, 9, tip=True, root=True)
    B.add(v, f, 'sting', T3, lambda i, co: (lambda k: (k, k * lerp(1.0, 0.8, smooth01(0.6, 1.0, ts[i])), k * lerp(1.0, 0.8, smooth01(0.6, 1.0, ts[i]))))(
        lerp(0.72, 1.0, smooth01(-0.4, 0.5, math.sin(ang[i]))) * lerp(1.0, 0.36, smooth01(0.66, 0.98, ts[i]))))


def tail_whip(B):
    """A long whip of a tail in an S: furred at the rump, the fur thinning to bare ringed hide, a dark lash of hair
    at the very end; a short fringe under its root."""
    rng = random.Random(19)
    ctrl = [(-9.4, 0, 10.6), (-12.8, 0, 12.1), (-16.2, -1.0, 12.5), (-19.4, 0.6, 11.4), (-22.2, 2.2, 9.8),
            (-24.6, 1.6, 8.6), (-26.4, -0.4, 8.8), (-26.9, -1.6, 10.2)]

    def col(t, a, co):
        k = lerp(0.92, 0.4, smooth01(0.55, 0.9, t))
        k *= lerp(1.0, 0.84 + 0.16 * math.cos(t * 150), smooth01(0.3, 0.5, t))           # rings of scale
        k *= lerp(0.82, 1.0, smooth01(-0.5, 0.4, math.sin(a)))
        return tint(MID * k)
    pts, ss, L = stalk(B, ctrl, 30, lambda t, a, i: lerp(1.15, 0.3, t ** 0.75) * (1 + (0.05 if i % 2 else 0.0) * smooth01(0.3, 0.5, t)),
                       8, col, lambda t, a: (lerp(0.7, 0.0, smooth01(0.12, 0.5, t)), 0.8))
    fringe(B, pts, ss, rng, (0.08, 0.16, 0.25), L=(1.8, 2.4), W=1.0)
    tip = pts[-1]
    d = (pts[-1] - pts[-2]).normalized()
    for k in range(5):                         # the lash
        a = 2 * math.pi * k / 5
        sp = V(0, math.cos(a), math.sin(a))
        B.clump(tip - d * 0.6, d + sp * 0.3, rng.uniform(1.8, 2.6), 0.8, (B.GRAV + d * 0.4).normalized(), T3,
                shade=rng.uniform(0.34, 0.44), curl=0.3, nrm=sp, root_k=1.0, thick=0.8)


def tail_fox(B):
    """A fox's brush: a fat, soft plume under the longest fur, shaggy with hanks lying back along it, ending in a
    white tip whose edge is ragged where white hanks overlap the coat."""
    B.mat('tail_tip', '#f2efe2')
    rng = random.Random(11)
    ctrl = [(-9.4, 0, 10.6), (-12.4, 0, 12.0), (-15.8, 0, 12.9), (-19.6, 0, 13.3), (-23.0, 0, 13.0), (-25.8, 0, 12.2)]
    N, CUT, SIDES = 18, 11, 10
    pts, ss = K.resample(ctrl, N)

    def rad(u):
        if u < 0.5:
            return lerp(1.35, 3.7, smooth01(0.0, 0.5, u))
        return 3.7 * (1 - smooth01(0.5, 1.0, u) ** 1.8) ** 0.7
    v, f, ts, ang = K.tube(pts, lambda t, a, i: max(0.05, rad(t)) * (1 + 0.07 * math.sin(a * 3 + t * 11) + 0.04 * math.sin(a * 5 - t * 7)),
                           SIDES, tip=True, root=True, flat=0.92)
    L = ss[-1]
    w = [B.tail_w(min(1.0, t * L / CHAIN)) for t in ts]
    bands = [f[i * SIDES:(i + 1) * SIDES] for i in range(N - 1)]
    rest = f[(N - 1) * SIDES:]
    g_fur = [fc for b in bands[:CUT] for fc in b] + rest[SIDES:]
    g_tip = [fc for b in bands[CUT:] for fc in b] + rest[:SIDES]
    cols = []
    for i, p in enumerate(v):
        sh = lerp(0.8, 1.0, smooth01(10.5, 14.5, p.z)) * lerp(0.92, 1.06, noise3(p, 0.7, 2))
        ring = i // SIDES
        cols.append(tuple(sh * c for c in (1, 1, 0.98)) if ring > CUT else tint(MID * sh * lerp(0.86, 1.0, ts[i])))
    cols[-1] = tint(MID * 0.8)
    K.add_groups(v, {'fur': g_fur, 'tail_tip': g_tip}, w, cols, fur=(1.0, 0.6))
    for ring_i, count, length, width in ((3, 6, 4.2, 2.3), (5, 7, 4.6, 2.5), (8, 7, 4.2, 2.5), (10, 6, 3.4, 2.3)):
        p = pts[ring_i]
        d = (pts[ring_i + 1] - pts[ring_i - 1]).normalized()
        s, nn, _ = B.frame_from(d)
        r = rad(ring_i / N)
        wt = B.tail_w(min(1.0, ss[ring_i] / CHAIN))
        for k in range(count):
            a = 2 * math.pi * (k + 0.5 * (ring_i % 2)) / count + rng.uniform(-0.15, 0.15)
            out = s * math.cos(a) + nn * math.sin(a) * 0.92
            B.clump(p + out * (r * 0.72), d + out * 0.42, length * rng.uniform(0.85, 1.1), width, B.GRAV, wt,
                    shade=rng.uniform(0.78, 0.94), curl=0.12, nrm=out, thick=0.78)
    p = pts[CUT + 1]
    d = (pts[CUT + 2] - pts[CUT]).normalized()
    s, nn, _ = B.frame_from(d)
    r = rad((CUT + 1) / N)
    for k in range(7):
        a = 2 * math.pi * k / 7 + 0.2
        out = s * math.cos(a) + nn * math.sin(a) * 0.92
        B.clump(p - d * 0.9 + out * (r * 0.8), d + out * 0.18, rng.uniform(3.8, 4.8), 2.4, B.GRAV, T3, shade=1.0, curl=0.1,
                nrm=out, thick=0.78, mat_name='tail_tip')
    B.clump(pts[-3], d, 3.4, 2.2, B.GRAV, T3, shade=1.0, curl=0.15, mat_name='tail_tip', thick=0.8)


def tail_switch(B):
    """A cow's switch: a thin tail, knuckled along its bones, drooping to a long dark tuft of coarse hair in the
    patch colour."""
    rng = random.Random(5)
    ctrl = [(-9.4, 0, 10.6), (-12.6, 0, 12.0), (-15.6, 0, 12.0), (-18.2, 0, 10.6), (-20.2, 0, 8.6), (-21.2, 0, 6.9)]
    pts, ss, L = stalk(B, ctrl, 18, lambda t, a, i: lerp(1.0, 0.5, t ** 0.8) * (1.07 if i % 3 == 0 else 1.0), 8,
                       lambda t, a, co: tint(MID * lerp(0.95, 0.78, t) * lerp(0.84, 1.0, smooth01(-0.5, 0.4, math.sin(a)))),
                       lambda t, a: (lerp(0.6, 0.25, t), 0.8), tip=False)
    fringe(B, pts, ss, rng, (0.15, 0.3), L=(1.6, 2.2), W=1.0)
    end = pts[-1]
    d = (pts[-1] - pts[-2]).normalized()
    s, nn, _ = B.frame_from(d)
    for k in range(11):
        a = 2 * math.pi * k / 11
        out = s * math.cos(a) + nn * math.sin(a)
        B.clump(end - d * 0.7 + out * 0.3, d + out * (0.45 if k % 2 else 0.8), rng.uniform(3.6, 5.4), 1.7, B.GRAV, T3,
                shade=rng.uniform(0.2, 0.32), curl=0.3, nrm=out, mat_name='fur_spot', thick=0.8)
    for k in range(3):
        a = 2 * math.pi * k / 3 + 0.5
        out = s * math.cos(a) + nn * math.sin(a)
        B.clump(end - d * 0.4, d + out * 0.15, rng.uniform(5.0, 5.8), 1.6, B.GRAV, T3, shade=0.3, curl=0.1,
                nrm=out, mat_name='fur_spot', thick=0.8)


PARTS = {
    'tail_1_club': tail_club,
    'tail_2_stinger': tail_stinger,
    'tail_3_whip': tail_whip,
    'tail_4_fox': tail_fox,
    'tail_5_switch': tail_switch,
}
