# The other necks in the real look: the lion's mane, the spiked collar, the Long neck, the lizard's frill. Same
# names, bones and places as blender/boss_parts/neck_back.py.

import math
import random

from mathutils import Vector

from . import kit as K
from .kit import V, lerp, smooth01, tint, noise3, fbm, MID, Ell, Cone, chain, ivory


def ring_point(B, x, a_deg, fallback_r=4.6):
    """(point, outward radial unit) on the bare body at station x, a_deg round it from the top."""
    h = B.surface(x, a_deg)
    ar = math.radians(a_deg)
    rad = V(0, math.sin(ar), math.cos(ar))
    if not h or (h[0] - V(x, 0, 10.6)).length > 6.3 or h[0].z < 5.6:        # (a leg, or nothing)
        return V(x, 0, 10.6) + rad * fallback_r, rad
    return h[0], rad


def tw(B, p, allow=('spine', 'neck'), keep=3):
    """Torso weights of a point, however far out it is."""
    q = V(p[0], 0, 10.8)
    d = Vector(p) - q
    if d.length > 4.5:
        d = d.normalized() * 4.5
    return B.norm_w(B.torso_w(q + d, allow), keep)


# ------------------------------------------------------------------------------------------------ neck 1: lion mane

def neck_mane(B):
    """A lion's mane, darker than the coat. Under it a thick ruff of the longest fur (a sleeve round the neck and
    over the shoulders that the shells grow from), and over that heavy hanks in rows: one standing out round the
    face, a longer one behind it, a cape lying back over the shoulders and a bib hanging from the throat."""
    rng = random.Random(41)
    # the ruff under the hanks
    xs = [4.5, 5.4, 6.4, 7.4, 8.3, 9.0]
    push = [-0.4, 0.75, 1.3, 1.45, 1.05, -0.3]
    NA = 18
    vs, fs, cs, fu = [], [], [], []
    for i, x in enumerate(xs):
        for k in range(NA):
            a = -180 + 360 * k / NA
            p, rad = ring_point(B, x, a)
            low = smooth01(125, 170, abs(a))
            q = p + rad * push[i] * lerp(1.0, 0.45, low)
            q = q * (1 + 0.0) + V(0, 0, 0.12 * math.sin(k * 2.4 + i))
            vs.append(q)
            cs.append(tint(MID * lerp(0.72, 0.6, low) * lerp(0.9, 1.1, noise3(q, 0.6, 3))))
            fu.append((1.0 if 0 < i < len(xs) - 1 else 0.4, lerp(0.3, 1.0, smooth01(40, 120, abs(a)))))
    for i in range(len(xs) - 1):
        for k in range(NA):
            a, b = i * NA + k, i * NA + (k + 1) % NA
            fs.append((a, b, b + NA, a + NA))
    B.add(vs, fs, 'fur', lambda co: tw(B, co), lambda i, co: cs[i],
          fur=lambda i, co: fu[i])

    def lock(x, ang, L, W, back, shade, thick=0.78, coat=0.25, lift=1.0):
        p, rad0 = ring_point(B, x, ang)
        h = B.surface(x, ang)
        n = h[1] if h else rad0
        rad = (rad0 * 0.8 + n * 0.2).normalized()
        hang = B.clamp((abs(ang) - 55) / 90)
        d = (rad + B.BACK * back + B.GRAV * 0.45 * hang).normalized()
        droop = (B.BACK * 0.7 + B.GRAV * (0.35 + 0.9 * hang)).normalized()
        w = tw(B, p)
        B.clump(p + rad * (0.5 * lift), d, L, W, droop, w, shade=shade, curl=0.36, nrm=(V(1, 0, 0) * 0.7 + rad * 0.6),
                thick=thick, twist=rng.uniform(-14, 14), coat=coat, root_k=1.0)

    n_a = 11                                        # the front row: frames the face
    for k in range(n_a):
        a = -140 + 280 * k / (n_a - 1) + rng.uniform(-5, 5)
        lock(7.9 + rng.uniform(-0.2, 0.2), a, rng.uniform(4.6, 5.5), rng.uniform(2.6, 3.2), 0.2, rng.uniform(0.6, 0.72))
    n_b = 12                                        # behind it: longer, leaning back
    for k in range(n_b):
        a = -152 + 304 * (k + 0.5) / n_b + rng.uniform(-5, 5)
        lock(6.6 + rng.uniform(-0.3, 0.3), a, rng.uniform(5.6, 6.8), rng.uniform(2.8, 3.4), 0.62, rng.uniform(0.52, 0.62))
    n_c = 8                                         # the cape over the shoulders
    for k in range(n_c):
        a = -84 + 168 * k / (n_c - 1) + rng.uniform(-6, 6)
        lock(5.1 + rng.uniform(-0.3, 0.3), a, rng.uniform(6.0, 7.2), rng.uniform(2.6, 3.2), 1.25, rng.uniform(0.48, 0.58),
             thick=0.75, coat=0.45)
    for (x, y, z, L) in ((8.6, 1.3, 7.7, 4.6), (8.6, -1.3, 7.7, 4.6), (7.6, 0.0, 6.6, 5.0), (6.8, 1.6, 6.0, 4.2),
                         (6.8, -1.6, 6.0, 4.2)):                                # the bib
        B.clump(V(x, y, z + 0.6), V(0.25, 0.25 * y, -1), L, 2.6, (B.GRAV + B.BACK * 0.5).normalized(),
                tw(B, V(x, y, z)), shade=rng.uniform(0.5, 0.6), curl=0.3,
                nrm=V(1, 0, 0), thick=0.8, coat=0.3)


# ------------------------------------------------------------------------------------------------ neck 2: spiked collar

def neck_collar(B):
    """A heavy leather collar: a thick strap with raised, scuffed edges and a stitched line inside each, iron spikes
    on riveted plates all round (the longest at the sides), a brass tag on a ring under the chin, and the neck's fur
    squeezed out in tufts over both edges."""
    B.mat('leather', '#3a2618', 0.7)
    B.mat('spike', '#e6d9b8', 0.5)
    B.mat('metal', '#d9b24a', 0.35)
    rng = random.Random(12)
    X, WID, TH = 7.2, 2.7, 0.62
    W = B.norm_w(B.torso_w(V(X, 0, 11.2), ('spine', 'neck')))
    top = B.surface(X, 0)[0]
    side = B.surface(X, 82)[0]
    under = B.cast((X, 0, -20), (0, 0, 1))
    bot_z = under[0].z if under else 6.4
    cz = (top.z + bot_z) / 2
    rz = (top.z - bot_z) / 2 + 0.3
    ry = abs(side.y) + 0.5

    def at(a, r_add=0.0, dx=0.0):
        return V(X + dx, math.sin(a) * (ry + r_add), cz + math.cos(a) * (rz + r_add))
    n = 40
    h = WID / 2
    prof = [(-h, -0.45, 0.62), (-h, TH * 0.7, 0.8), (-h + 0.14, TH + 0.06, 1.0), (-h + 0.36, TH + 0.06, 0.9),
            (-h + 0.46, TH - 0.07, 0.56), (-h + 0.6, TH, 0.8), (0.0, TH + 0.05, 0.86), (h - 0.6, TH, 0.8),
            (h - 0.46, TH - 0.07, 0.56), (h - 0.36, TH + 0.06, 0.9), (h - 0.14, TH + 0.06, 1.0), (h, TH * 0.7, 0.8),
            (h, -0.45, 0.62)]
    vs, fs, cols = [], [], []
    for k in range(n):
        a = 2 * math.pi * k / n
        for j, (dx, dr, c) in enumerate(prof):
            p = at(a, dr, dx)
            vs.append(p)
            c *= lerp(0.82, 1.0, noise3(p, 1.3, 5)) * lerp(1.0, 0.82, smooth01(0.2, -0.8, math.cos(a)))    # scuffs; darker below
            if j in (4, 8) and k % 2:
                c *= 1.5                                                         # the stitches in the groove
            cols.append((min(1.0, c), min(1.0, c * 0.97), min(1.0, c * 0.92)))
    m = len(prof)
    for k in range(n):
        a0, a1 = k * m, ((k + 1) % n) * m
        for j in range(m - 1):
            fs.append((a0 + j, a1 + j, a1 + j + 1, a0 + j + 1))
    B.add(vs, fs, 'leather', W, lambda i, co: cols[i], fix_winding=False)
    # the spikes, each on a riveted plate
    for deg in (0, 36, -36, 72, -72, 108, -108, 144, -144):
        a = math.radians(deg)
        rad = V(0, math.sin(a) * rz, math.cos(a) * ry).normalized()             # the ellipse's own normal
        base = at(a, TH - 0.02)
        v, f, rows = K.revolve(base, rad, [(1.16, -0.05), (1.2, 0.1), (1.02, 0.2), (0.86, 0.22)], 10)
        B.add(v, f, 'metal', W, lambda i, co: (lambda k: (k, k * 0.96, k * 0.86))(0.62 + 0.3 * noise3(co, 2.5, 1)),
              fix_winding=False)
        s, nn, _ = B.frame_from(rad)
        for q in range(4):                                                       # rivets
            aa = math.pi / 4 + q * math.pi / 2
            c = base + (s * math.cos(aa) + nn * math.sin(aa)) * 1.0 + rad * 0.17
            v, f, rows = K.revolve(c, rad, [(0.17, 0.0), (0.12, 0.09), (0, 0.12)], 5)
            B.add(v, f, 'metal', W, 0.95, fix_winding=False)
        L = 3.5 if abs(deg) in (72, 108) else 3.0
        v, f, rows = K.revolve(base, rad, [(0.86, 0.2), (0.74, 0.5), (0.5, L * 0.42), (0.26, L * 0.76), (0, L)], 9)
        B.add(v, f, 'spike', W,
              lambda i, co, b=base, r=rad, L=L: (lambda k: (k, k, k * 0.97))(
                  lerp(0.6, 1.0, B.clamp((co - b).dot(r) / L * 1.3)) * lerp(0.88, 1.0, noise3(co, 3.0, 2))),
              fix_winding=False)
    # the tag: a brass disc with a rolled rim, on a ring under the chin
    a = math.pi
    hook = at(a, TH) + V(0.5, 0, 0)
    tc = hook + V(0.4, 0, -1.25)
    v, f, rows = K.revolve(tc, V(1, 0, -0.25), [(0, -0.12), (0.86, -0.1), (1.0, -0.16), (1.06, 0.0), (1.0, 0.16),
                                               (0.86, 0.1), (0, 0.12)], 12)
    B.add(v, f, 'metal', W, lambda i, co: (lambda k: (k, k * 0.97, k * 0.9))(0.75 + 0.25 * noise3(co, 2.0, 4)),
          fix_winding=False)
    ring = [hook + V(0.1, 0, 0.25) + (V(1, 0, 0) * math.cos(q) + V(0, 0, 1) * math.sin(q)) * 0.42
            for q in [2 * math.pi * k / 8 for k in range(9)]]
    v, f, ts, ang = K.tube(ring, lambda t, a_, i: 0.1, 4, tip=False, root=False, up=V(0, 1, 0))
    B.add(v, f, 'metal', W, 0.8)
    # the fur the strap squeezes out, over both its edges
    for k in range(13):
        deg = -150 + 300 * k / 12 + rng.uniform(-6, 6)
        for fx in (1, -1):
            p, rad = ring_point(B, X + fx * (h + 0.35), deg)
            d = (V(fx * -0.55, 0, 0) + rad * 0.9 + B.GRAV * 0.25 * B.clamp(abs(deg) / 120)).normalized()
            B.clump(p - rad * 0.3, d, rng.uniform(1.9, 2.6), rng.uniform(1.05, 1.5),
                    (V(-fx * 0.8, 0, 0) + B.GRAV * 0.5).normalized(), tw(B, p),
                    shade=rng.uniform(0.9, 1.02), curl=0.55, nrm=rad, thick=0.8)


# ------------------------------------------------------------------------------------------------ neck 3: long neck

def _long_w(p):
    x = p[0]
    pts = [(6.2, (1, 0, 0)), (8.3, (0.6, 0.4, 0)), (10.0, (0.15, 0.85, 0)), (11.5, (0, 0.6, 0.4)), (12.8, (0, 0.2, 0.8)),
           (14.0, (0, 0, 1))]
    if x <= pts[0][0]:
        w = pts[0][1]
    elif x >= pts[-1][0]:
        w = pts[-1][1]
    else:
        for (x0, w0), (x1, w1) in zip(pts, pts[1:]):
            if x <= x1:
                t = (x - x0) / (x1 - x0)
                w = tuple(lerp(a, b, t) for a, b in zip(w0, w1))
                break
    return {k: v for k, v in zip(('spine', 'neck', 'head'), w) if v > 1e-4}


def neck_long(B):
    """The Long neck, sculpted in the long pose (the head bone moved by B.LONG; added with long=True so it lands
    right when the engine moves the bone): a thick, arched neck from deep in the shoulders up to the back of the
    skull, a crest along the top, the windpipe's line under the throat, a muscle down each side; a mane of hanks
    down the nape, a fringe under the throat, and the default ruff kept round the shoulders."""
    rng = random.Random(5)
    LONG = Vector(B.LONG)
    seam_c, seam_r = B.A['neck_ring']
    seam = Vector(seam_c) + LONG

    def edit(g):
        g.add(chain([(5.6, 0, 10.3), (8.8, 0, 11.5), (11.6, 0, 12.9), (13.8, 0, 13.4)], [4.9, 3.9, 3.25, 3.4]), 0.0)
        g.add(chain([(5.5, 0, 13.4), (9.2, 0, 14.6), (12.6, 0, 15.9)], [1.9, 1.35, 1.2]), 0.9)          # the crest
        g.add(Ell((10.2, 0, 9.9), (3.0, 1.3, 1.2), (0, -24, 0)), 0.8)                                      # the windpipe
        g.add(Ell((9.6, 2.5, 12.0), (3.4, 1.0, 1.7), (0, -24, 0)), 0.7)                                    # the neck muscle
        g.add(Ell(tuple(seam + V(0.45, 0, 0.1)), (2.6, seam_r + 0.3, seam_r + 0.3)), 0.9)                # the back of the skull
    P, F, N = K.sculpt('long_neck', (0.2, 0, 4.6), (17.0, 5.6, 18.6), 0.1, edit, 1500, extra=repr((tuple(seam), seam_r)))

    def color(p, n):
        c = K.coat(p, n) * lerp(0.86, 1.0, smooth01(-0.6, 0.3, n.z))
        c *= lerp(0.9, 1.0, smooth01(0.0, 1.4, abs(p.y))) if n.z < -0.3 else 1.0       # a darker line down the throat
        return tint(c)
    K.add_mesh(P, F, N, 'fur', _long_w, color, fur=lambda p, n: (lerp(0.95, 0.6, smooth01(10.5, 13.5, p.x)),
                                                                 lerp(0.25, 1.0, smooth01(0.75, -0.35, n.z))),
               long=True, keep=lambda c: c[0] > 4.4)
    # the mane down the nape
    crest = [(13.3, 16.9, 0.85, 3.0), (12.3, 16.5, 0.7, 3.2), (11.3, 16.0, 0.5, 3.5), (10.2, 15.6, 0.3, 3.8),
             (9.0, 15.2, 0.1, 4.2), (7.8, 14.9, 0.0, 4.4)]
    for j, (x, z, hw, L) in enumerate(crest):
        for sy in (1, -1):
            wn = B.norm_w({'neck': 1 - hw, 'head': hw, 'spine': 0.3 * (1 - hw) if x < 10 else 0})
            B.clump(V(x, 0.55 * sy, z - 0.9), V(-0.8, 0.5 * sy, 0.5), L, 1.8, (B.BACK * 0.6 + B.GRAV + V(0, 0.4 * sy, 0)).normalized(),
                    wn, shade=rng.uniform(0.9, 1.0), curl=0.5, nrm=V(0, sy * 0.4, 1), thick=0.8,
                    twist=rng.uniform(-10, 10), long=True)
    for (x, z, hw, L) in ((12.2, 10.3, 0.6, 3.4), (10.9, 9.6, 0.3, 3.8), (9.6, 8.9, 0.1, 4.0)):       # under the throat
        for sy in (1, -1):
            wn = B.norm_w({'neck': 1 - hw, 'head': hw, 'spine': 0.3 * (1 - hw) if x < 10 else 0})
            B.clump(V(x, 0.7 * sy, z + 0.7), V(-0.3, 0.3 * sy, -1), L, 1.7, (B.BACK * 0.5 + B.GRAV).normalized(), wn,
                    shade=rng.uniform(0.82, 0.9), curl=0.3, nrm=V(1, 0, -0.3), thick=0.8, long=True)
    B.shag('ruff', keep=lambda k: k['at'].x < 6.8)


# ------------------------------------------------------------------------------------------------ neck 4: frill

def neck_frill(B):
    """A frilled lizard's fan standing up and out behind the head, tipped back over the shoulders: a scaled
    membrane in deep pleats between rods of cartilage that end in points past its scalloped rim; dark at the root,
    rust in the middle with paler blotches, a dark edge; thick where it leaves the neck. Open under the chin."""
    B.mat('frill', '#d8673f', 0.75)
    B.mat('frill_stripe', '#7e2a18', 0.75)
    rng = random.Random(31)
    X, SPAN, RIBS = 8.1, 128.0, 13
    TILT = math.radians(34)

    def length(a_deg):
        return 6.5 * lerp(1.0, 0.56, smooth01(62, SPAN, abs(a_deg))) * (1 - 0.08 * math.cos(math.radians(a_deg * 2.2)))

    def at(a_deg, t, lift=0.0, k=1.0):
        p, rad = ring_point(B, X, a_deg)
        d = rad * math.cos(TILT) + B.BACK * math.sin(TILT)
        nrm = (rad * -math.sin(TILT) + B.BACK * math.cos(TILT)) * -1
        L = length(a_deg) * k
        cup = -0.9 * t * t
        return p - rad * 0.8 + d * (L * t) + nrm * (lift - cup)

    def wt(t):
        return {'neck': lerp(0.75, 0.5, t), 'head': lerp(0.25, 0.5, t)}
    ribs = [-SPAN + 2 * SPAN * i / (RIBS - 1) for i in range(RIBS)]
    NT, NC = 6, 4                                   # rows from root to rim, columns between two ribs
    for i, a in enumerate(ribs):
        # the rod: thick at the root, a point past the rim
        pts = [at(a, t, 0.3) for t in (0.0, 0.2, 0.42, 0.64, 0.84, 1.0)] + [at(a, 1.0, 0.3, 1.2)]
        v, f, ts, ang = K.tube(pts, lambda t, a_, i_: lerp(0.3, 0.1, t) * (1 + 0.5 * max(0.0, 1 - t * 6)), 5, tip=True, root=True)
        B.add(v, f, 'frill_stripe', [wt(min(1.0, t * 1.15)) for t in ts],
              lambda i_, co, ts=ts: (lambda k: (k, k * 0.94, k * 0.9))(lerp(0.62, 1.0, smooth01(0.0, 0.5, ts[i_])) * lerp(1.0, 0.7, smooth01(0.86, 1.0, ts[i_]))))
        if i == RIBS - 1:
            break
        b = ribs[i + 1]
        vs, wl, cl = [], [], []
        for j in range(NC + 1):
            u = j / NC
            aa = lerp(a, b, u)
            fold = math.sin(math.pi * u)                                    # 0 at the rods, 1 between them
            for r in range(NT + 1):
                t = r / NT
                rim = 1.0 - 0.12 * fold * (t ** 3)                         # the rim is scalloped between the rods
                p = at(aa, t * rim, 0.3 - (0.62 * t + 0.12) * fold - 0.1 * t * math.sin(u * math.pi * 3) * fold)
                vs.append(p)
                wl.append(wt(t))
                k = lerp(0.64, 1.0, smooth01(0.0, 0.45, t)) * lerp(1.0, 0.66, smooth01(0.84, 1.0, t))
                k *= lerp(0.84, 1.0, fold)                                   # darker along the rods
                k *= lerp(0.9, 1.15, smooth01(0.4, 0.62, noise3(p, 0.9, 7)))       # blotches
                e, rid = K.cells(p, 2.4, 5)
                k *= lerp(0.84, 1.0, smooth01(0.01, 0.07, e))                # scales
                cl.append((min(1.0, k), min(1.0, k * lerp(0.9, 1.0, t)), min(1.0, k * 0.95)))
        tris = []
        for j in range(NC):
            for r in range(NT):
                p0, p1 = j * (NT + 1) + r, j * (NT + 1) + r + 1
                q0, q1 = (j + 1) * (NT + 1) + r, (j + 1) * (NT + 1) + r + 1
                tris += [(p0, p1, q1), (p0, q1, q0)]
        _sheet(B, vs, tris, 'frill', wl, cl, 0.07)
    # the fleshy root of the fan, and the fur round it
    vs, fs = [], []
    NA = 22
    for k in range(NA + 1):
        a = -SPAN - 6 + (2 * SPAN + 12) * k / NA
        for t, lift in ((-0.05, -0.2), (0.0, 0.55), (0.1, 0.62), (0.2, 0.36), (0.1, -0.1), (0.0, -0.3)):
            vs.append(at(a, t, lift))
    for k in range(NA):
        for j in range(5):
            a0, a1 = k * 6 + j, (k + 1) * 6 + j
            fs.append((a0, a1, a1 + 1, a0 + 1))
    B.add(vs, fs, 'frill_stripe', wt(0.0), lambda i, co: (lambda k: (k, k * 0.94, k * 0.9))(0.6 + 0.25 * noise3(co, 1.4, 2)))
    B.shag('ruff', keep=lambda k: k['at'].x < 6.9)
    for k in range(9):
        deg = -112 + 224 * k / 8 + rng.uniform(-5, 5)
        p, rad = ring_point(B, 8.6, deg)
        B.clump(p - rad * 0.4, (rad * 0.5 + V(1, 0, 0) * 0.5 + B.GRAV * 0.2).normalized(), rng.uniform(1.8, 2.4), 1.2,
                (B.GRAV * 0.6 + V(0.5, 0, 0)).normalized(), {'neck': 0.7, 'head': 0.3}, shade=rng.uniform(0.86, 0.96),
                curl=0.4, nrm=rad, thick=0.8)


def _normals(verts, tris):
    ns = [v * 0 for v in verts]
    for a, b, c in tris:
        n = (verts[b] - verts[a]).cross(verts[c] - verts[a])
        ns[a] += n
        ns[b] += n
        ns[c] += n
    return [n.normalized() if n.length > 1e-9 else n for n in ns]


def _sheet(B, verts, tris, mat, w, color, thick=0.07):
    """A thin membrane: both sides get their own vertices (pushed `thick` apart) and their own normals."""
    verts = [Vector(v) for v in verts]
    ns = _normals(verts, tris)
    col = (lambda i, co: color[i]) if isinstance(color, list) else color
    B.add([v + n * thick for v, n in zip(verts, ns)], tris, mat, w, col, normals=ns, fix_winding=False)
    B.add([v - n * thick for v, n in zip(verts, ns)], [(a, c, b) for a, b, c in tris], mat, w, col,
          normals=[-n for n in ns], fix_winding=False)


PARTS = {
    'neck_1_mane': neck_mane,
    'neck_2_collar': neck_collar,
    'neck_3_long': neck_long,
    'neck_4_frill': neck_frill,
}
