# The other backs in the real look: plates, shell, mushrooms, bat wings. Same names, bones and places as
# blender/boss_parts/neck_back.py. Each starts from a bald back (the flank skirt and shoulder shag are the core's).

import math
import random

from mathutils import Vector

from . import kit as K
from .kit import V, lerp, smooth01, tint, noise3, fbm, MID, ivory
from .necks import _sheet


def tw(B, p):
    return B.norm_w(B.torso_w(p, ('body', 'spine')))


# ------------------------------------------------------------------------------------------------ back 1: plates

def back_plates(B):
    """Five stegosaur plates down the spine, the biggest in the middle: each a thick leaf of horn-covered bone, fat
    at its root and thin at a chipped edge, fluted from the root to the rim, with a paler worn middle; each stands in
    a mound of hide with a ring of hanks round it, a small knob of bone between each pair, and the coat kept either
    side."""
    B.mat('plate', '#8fb3c4', 0.55)
    B.mat('plate_light', '#c7e3ee', 0.5)
    rng = random.Random(3)
    spots = [-10.0, -6.9, -3.7, -0.5, 2.7]
    NP = 18                                       # points round a plate's edge

    def plate(x, size, lean, seed):
        r = random.Random(seed)
        Lh, H, Th = 2.5 * size, 6.4 * size, 0.6 * size
        h0 = B.top(x, 0)
        h1 = B.top(x + 1.0, 0) or h0
        h2 = B.top(x - 1.0, 0) or h0
        fwd = (h1[0] - h2[0]).normalized()
        up = (V(-fwd.z, 0, fwd.x) * 0.7 + V(0, 0, 1) * 0.3).normalized()
        up = (up + V(-0.08, 0, 0)).normalized()
        fwd = V(up.z, 0, -up.x)
        side = (V(0, 1, 0) + up * lean).normalized()
        up = (up - side * lean).normalized()
        o = h0[0] - up * 1.1
        w = tw(B, h0[0])

        def P(u, h, y=0.0):
            return o + fwd * u + up * h + side * y
        # the edge: a leaf, pointed at the top, a little hooked to the rear, chipped
        edge = []
        for k in range(NP):
            a = 2 * math.pi * k / NP
            s, c = math.sin(a), math.cos(a)
            # a = 0 at the tip, pi at the root
            hh = 0.44 + 0.56 * c if c > 0 else 0.44 + 0.44 * c
            ww = abs(s) ** 0.8 * (1 if s >= 0 else -1) * (0.62 + 0.38 * (1 - abs(c)) ** 0.5)
            chip = 1 - (r.uniform(0.0, 0.07) if 0.15 < abs(s) else 0)
            edge.append((ww * Lh * chip - 0.12 * Lh * max(0.0, c) ** 2, H * (hh * chip if c > -0.6 else hh)))
        cu, ch = -0.02 * Lh, H * 0.4
        for sy in (1, -1):
            vs, cols = [], []
            rings = ((1.0, 0.0, 0.62), (0.9, 0.42, 0.9), (0.62, 0.82, 1.0), (0.34, 1.0, 1.0))
            for ri, (kk, tk, sh) in enumerate(rings):
                for k, (u, h) in enumerate(edge):
                    flute = (1.0 if k % 2 else 0.76) if ri in (1, 2) else 1.0
                    root = smooth01(0.0, 0.35, 1 - h / H)                 # fatter towards the root
                    y = Th * tk * flute * (1 + 0.9 * root)
                    vs.append(P(cu + (u - cu) * kk, ch + (h - ch) * kk, y * sy))
                    g = sh * (1.0 if k % 2 or ri == 0 else 0.8) * lerp(0.86, 1.06, noise3(vs[-1], 1.1, seed))
                    g *= lerp(0.62, 1.0, smooth01(0.4, 2.2, vs[-1].z - h0[0].z))       # stained where it leaves the hide
                    cols.append((g, g, g * 0.97))
            vs.append(P(cu, ch, Th * 1.08 * sy * 1.3))
            cols.append((1.0, 1.0, 0.97))
            n = NP
            outer, inner = [], []
            for ri in range(3):
                for k in range(n):
                    a, b = ri * n + k, ri * n + (k + 1) % n
                    (outer if ri < 2 else inner).append((a, b, b + n, a + n) if sy > 0 else (b, a, a + n, b + n))
            c = len(vs) - 1
            for k in range(n):
                a, b = 3 * n + k, 3 * n + (k + 1) % n
                inner.append((a, b, c) if sy > 0 else (b, a, c))
            K.add_groups(vs, {'plate': outer, 'plate_light': inner}, w, cols, centre=P(cu, ch, 0))
        # the mound of hide it stands in, and the hanks round it
        v, f = B.sphere(h0[0] - up * 0.25, (Lh * 1.15, Th * 3.4, 0.85), 10, 5)
        B.add(v, f, 'fur', w, lambda i, co: tint(MID * 0.8), fur=lambda i, co: (0.5, 0.3))
        for sy in (1, -1):
            for dx in (-0.9, 0.7):
                hh = B.top(x + dx * size, 1.2 * sy)
                if hh:
                    B.clump(hh[0] - hh[1] * 0.4, V(-0.8, 0.5 * sy, 0.5), rng.uniform(2.6, 3.4), 1.8,
                            (B.GRAV + B.BACK * 0.4 + V(0, 0.4 * sy, 0)).normalized(), tw(B, hh[0]),
                            shade=rng.uniform(0.9, 1.0), curl=0.4, nrm=hh[1], thick=0.8, coat=0.5)

    for k, x in enumerate(spots):
        plate(x, 1.0 - abs(x + 3.7) * 0.03, 0.07 * (1 if k % 2 else -1), 11 + k)
    for xa, xb in zip(spots, spots[1:]):                 # a knob of bone between each pair
        h = B.top((xa + xb) / 2, 0)
        v, f, rows = K.revolve(h[0] - h[1] * 0.3, h[1] + V(-0.25, 0, 0), [(0.75, 0.0), (0.7, 0.45), (0.4, 0.95), (0, 1.15)], 7,
                               wob=lambda k_, i: 1.0 if k_ % 2 else 0.84)
        B.add(v, f, 'plate', tw(B, h[0]), lambda i, co, z0=h[0].z: (lambda g: (g, g, g * 0.97))(lerp(0.6, 1.0, smooth01(0.0, 1.0, co.z - z0))),
              fix_winding=False)
    B.shag('back', keep=lambda k: abs(k['at'].y) > 1.6)


# ------------------------------------------------------------------------------------------------ back 2: shell

def back_shell(B):
    """A tortoise shell over the whole back: five vertebral scutes down the middle, six costals a side, 22 marginals
    flaring round the rim. Every scute is stepped in growth rings up to a worn pale boss, with dark grooved seams
    between them, moss in the seams low on the sides, and the coat pressed out in a fringe from under the rim.
    Rigid."""
    B.mat('shell', '#77843f', 0.6)
    B.mat('shell_seam', '#36401c', 0.7)
    rng = random.Random(17)
    CX, AX, BY = -3.3, 8.0, 7.15
    Z0, SL, SAG, H = 12.5, 0.2, 2.2, 4.9
    W = B.norm_w({'body': 0.62, 'spine': 0.38})
    PROF = [(0.0, 1.0), (0.3, 0.94), (0.55, 0.77), (0.76, 0.47), (0.9, 0.2), (1.0, 0.0)]
    cache = {}

    def dome(r):
        r = B.clamp(r)
        for (r0, d0), (r1, d1) in zip(PROF, PROF[1:]):
            if r <= r1:
                return lerp(d0, d1, smooth01(0, 1, (r - r0) / (r1 - r0)) * 0.5 + (r - r0) / (r1 - r0) * 0.5)
        return 0.0

    def base(X, Y):
        x, y = CX + AX * X, BY * Y
        z = Z0 + SL * (x - CX) - SAG * Y * Y + H * dome(math.hypot(X, Y))
        key = (round(x, 1), round(y, 1))
        if key not in cache:
            t = B.top(key[0], key[1])
            cache[key] = t[0].z if t else -99
        if z < cache[key] + 0.5:
            z = cache[key] + 0.5
        return V(x, y, z)

    def nrm(X, Y):
        e = 0.03
        n = (base(X + e, Y) - base(X - e, Y)).cross(base(X, Y + e) - base(X, Y - e))
        return n.normalized()

    def scute(poly, h, light=1.0, step=0.07):
        """A scute on the plan polygon `poly` (normalised coordinates): terraces of growth rings up to a boss."""
        area = sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1]
                   for i in range(len(poly)))
        if area < 0:
            poly = poly[::-1]
        # more points along the long edges, so the scute follows the dome
        pp = []
        for i in range(len(poly)):
            a, b = poly[i], poly[(i + 1) % len(poly)]
            m = max(1, int(math.hypot((b[0] - a[0]) * AX, (b[1] - a[1]) * BY) / 2.4 + 0.5))
            for j in range(m):
                pp.append((lerp(a[0], b[0], j / m), lerp(a[1], b[1], j / m)))
        poly = pp
        n = len(poly)
        cx = sum(p[0] for p in poly) / n
        cy = sum(p[1] for p in poly) / n
        cn = nrm(cx, cy)
        k0 = rng.uniform(0.9, 1.05) * light

        def ring(k, lift):
            return [base(cx + (x - cx) * k, cy + (y - cy) * k) + cn * lift for x, y in poly]
        r0, r1 = ring(1.0, -0.12), ring(0.93, h * 0.3)
        B.add(r0 + r1, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], 'shell_seam', W,
              lambda i, co: (lambda g: (g, g * lerp(1.0, 1.25, smooth01(12.5, 10.5, co.z)), g))(0.8 if i < n else 0.62),
              fix_winding=False)
        vs, fs, cs = [], [], []
        # terraces: (scale, height, shade): each ring steps up a little and in a little
        terr = [(0.93, 0.3, 0.6), (0.86, 0.5, 0.8), (0.72, 0.56, 0.7), (0.66, 0.76, 0.9), (0.5, 0.8, 0.78),
                (0.44, 0.95, 0.98), (0.22, 1.0, 1.0)]
        for (k, hh, sh) in terr:
            for p in ring(k, h * hh):
                vs.append(p)
                g = sh * k0 * lerp(0.86, 1.06, noise3(p, 0.9, 4))
                cs.append((g, g * 0.98, g * 0.9))
        for ri in range(len(terr) - 1):
            for i in range(n):
                a, b = ri * n + i, ri * n + (i + 1) % n
                fs.append((a, b, b + n, a + n))
        vs.append(base(cx, cy) + cn * h * 1.02)
        cs.append((k0, k0 * 0.98, k0 * 0.9))
        last = (len(terr) - 1) * n
        fs += [(last + i, last + (i + 1) % n, len(vs) - 1) for i in range(n)]
        B.add(vs, fs, 'shell', W, lambda i, co: cs[i], fix_winding=False)

    R = 0.76
    xs = [-R, -0.47, -0.16, 0.16, 0.47, R]
    jw = [0.0, 0.17, 0.17, 0.17, 0.17, 0.0]
    xm = [(xs[i] + xs[i + 1]) / 2 for i in range(5)]
    lw = [0.23, 0.28, 0.29, 0.28, 0.23]
    th = [148, 118, 90, 62, 32]

    def on_r(deg, r=R):
        return (r * math.cos(math.radians(deg)), r * math.sin(math.radians(deg)))

    def arc(a, b, step=15.0):
        k = max(1, int(round(abs(a - b) / step)))
        return [on_r(a + (b - a) * i / k) for i in range(k + 1)]

    for i in range(5):                                   # vertebrals
        p = [(xs[i], -jw[i]), (xm[i], -lw[i]), (xs[i + 1], -jw[i + 1]), (xs[i + 1], jw[i + 1]), (xm[i], lw[i]),
             (xs[i], jw[i])]
        q = []
        for pt in p:
            if not q or math.hypot(pt[0] - q[-1][0], pt[1] - q[-1][1]) > 1e-6:
                q.append(pt)
        if math.hypot(q[0][0] - q[-1][0], q[0][1] - q[-1][1]) < 1e-6:
            q.pop()
        scute(q, 0.62)
    for sy in (1, -1):                                   # costals
        polys = [[(xs[0], 0.0)] + arc(180, th[0])[1:] + [(xm[0], lw[0])]]
        for c in range(1, 5):
            polys.append([(xm[c - 1], lw[c - 1])] + arc(th[c - 1], th[c]) + [(xm[c], lw[c]), (xs[c], jw[c])])
        polys.append([(xm[4], lw[4])] + arc(th[4], 0)[:-1] + [(xs[5], 0.0)])
        for p in polys:
            scute([(x, y * sy) for x, y in p], 0.66, 0.96)
    NM = 22                                              # marginals: the darker, flaring rim
    for k in range(NM):
        a0, a1 = 360.0 * k / NM, 360.0 * (k + 1) / NM
        scute([on_r(a0), on_r(a1), on_r(a1, 1.03), on_r(a0, 1.03)], 0.5, 0.78)
    # the lip under the rim
    vs = []
    for k in range(NM * 2):
        a = 360.0 * k / (NM * 2)
        o = base(*on_r(a, 1.03)) - V(0, 0, 0.12)
        i_ = base(*on_r(a, 0.9))
        vs += [o, V(o.x * 0.98, o.y * 0.98, o.z - 0.45), V(i_.x, i_.y, o.z - 1.0)]
    n2 = NM * 2
    fs = []
    for k in range(n2):
        a, b = 3 * k, 3 * ((k + 1) % n2)
        fs += [(b, a, a + 1, b + 1), (b + 1, a + 1, a + 2, b + 2)]
    B.add(vs, fs, 'shell_seam', W, 0.8, fix_winding=False)
    # the coat pressed out from under it
    for k in range(18):
        a = 360.0 * (k + 0.5) / 18
        X, Y = on_r(a, 0.92)
        p = base(X, Y)
        out = V(math.cos(math.radians(a)) * 0.6, math.sin(math.radians(a)), 0).normalized()
        if p.x > 3.6:
            continue
        B.clump(p - V(0, 0, 0.9) - out * 0.3, (out * 0.7 + B.GRAV * 0.7).normalized(), rng.uniform(2.6, 3.6), 1.7,
                B.GRAV, tw(B, V(p.x, p.y * 0.5, p.z)), shade=rng.uniform(0.86, 0.98), curl=0.3, nrm=out, thick=0.8, coat=0.6)


# ------------------------------------------------------------------------------------------------ back 3: mushrooms

def back_mushrooms(B):
    """Five fly agarics at the 2D places and three young ones: a stem swelling to a bulb in the moss, a torn skirt
    under the cap, gills, a cap that is deep red at its crown and paler at a wavy rim, flaking white warts; cushions
    of moss round their feet, and the coat between them."""
    B.mat('cap', '#d0432f', 0.5)
    B.mat('cap_dot', '#f2efe2', 0.6)
    B.mat('stem', '#efe6cf', 0.8)
    rng = random.Random(23)
    spots = [(-6.6, 2.9, 2.2, 3.4, 'open'), (-2.0, -3.4, 1.9, 2.9, 'flat'), (-9.0, -2.9, 1.6, 2.2, 'open'),
             (1.2, 3.8, 1.5, 2.4, 'young'), (-3.6, 0.0, 1.7, 4.4, 'open')]
    places = []

    def shroom(x, y, r, stalk, kind='open', segs=12, warts=7):
        h = B.top(x, y)
        if not h:
            return
        p, n = h
        lean = V(rng.uniform(-0.18, 0.18), rng.uniform(-0.18, 0.18), 0)
        axis = (n * 0.45 + V(0, 0, 1) + lean).normalized()
        w = tw(B, p)
        w = B.norm_w({**{k: v * 0.8 for k, v in w.items()}, 'coat': 0.2})
        o = p - axis * 0.7
        places.append((p, r))
        hc = stalk + 0.7
        ph = rng.uniform(0, 6.28)
        wav = lambda k, i: 1 + 0.05 * math.sin(k * 2.3 + ph + i)        # noqa: E731
        # the stem: a bulb at the foot, a waist, a flare under the cap
        prof = [(0.34 * r, -0.2), (0.62 * r, 0.25), (0.56 * r, 0.7), (0.36 * r, hc * 0.42), (0.3 * r, hc * 0.74),
                (0.33 * r, hc + 0.1)]
        v, f, rows = K.revolve(o, axis, prof, 8, wob=wav)
        B.add(v, f, 'stem', w, lambda i, co: (lambda k: (k, k * 0.98, k * 0.93))(
            lerp(0.6, 1.0, B.clamp((co - o).dot(axis) / hc)) * lerp(0.88, 1.0, noise3(co, 2.0, 3))), fix_winding=False)
        # the skirt: a torn ring hanging from the stem
        if kind != 'young':
            sk = o + axis * hc * 0.72
            v, f, rows = K.revolve(sk, axis, [(0.3 * r, 0.12), (0.5 * r, -0.06), (0.62 * r, -0.4)], 8,
                                   wob=lambda k, i: 1 + (0.18 * math.sin(k * 3.1 + ph) if i == 2 else 0))
            vv = v + v
            B.add(vv, f + [tuple(len(v) + i for i in reversed(fc)) for fc in f], 'stem', w, 0.82, fix_winding=False)
        top = o + axis * hc
        R = r * {'open': 1.0, 'flat': 1.12, 'young': 0.7}[kind]
        dome = {'open': 0.62, 'flat': 0.36, 'young': 1.05}[kind]
        rim_z = {'open': 0.0, 'flat': 0.16, 'young': -0.25}[kind] * r
        # gills: a fluted disc under the cap
        v, f, rows = K.revolve(top, axis, [(0.3 * r, 0.0), (0.62 * R, rim_z - 0.14), (0.95 * R, rim_z - 0.02)], segs * 2,
                               wob=lambda k, i: 1.0)
        vv = [q - axis * (0.07 if (i % 2) else 0.0) for i, q in enumerate(v)]
        B.add(vv, f, 'stem', w,
              lambda i, co: (lambda k: (k, k * 0.97, k * 0.9))(0.86 if i % 2 else 0.56), fix_winding=False)
        # the cap
        prof = [(0.95 * R, rim_z - 0.02), (1.0 * R, rim_z + 0.07), (0.97 * R, rim_z + 0.2), (0.84 * R, rim_z + dome * R * 0.52),
                (0.58 * R, rim_z + dome * R * 0.84), (0.28 * R, rim_z + dome * R * 0.97), (0, rim_z + dome * R)]
        v, f, rows = K.revolve(top, axis, prof, segs,
                               wob=lambda k, i: 1 + (0.06 * math.sin(k * 1.7 + ph) + 0.03 * math.sin(k * 4.1)) * (1 if i < 3 else 0.3))
        hgt = dome * R

        def capcol(i, co):
            t = B.clamp(((co - top).dot(axis) - rim_z) / max(0.1, hgt))
            k = lerp(1.0, 0.74, t ** 1.5) * lerp(0.9, 1.06, noise3(co, 1.6, 5))
            return (k, k * lerp(1.3, 0.92, t), k * lerp(1.1, 0.9, t))             # the rim paler and more orange
        B.add(v, f, 'cap', w, capcol, fix_winding=False)
        # warts: flaking patches, thicker towards the crown
        side, nn, d = B.frame_from(axis)
        for j in range(warts):
            q = 0.0 if j == 0 else rng.uniform(0.3, 0.86)
            ang = rng.uniform(0, 6.28)
            rr = q * R * (0.98 if q < 0.6 else 0.9)
            # the cap's height at this radius, from the profile
            hh = rim_z + hgt * math.cos(min(1.0, q) * math.pi / 2) ** 0.75
            rv = side * math.cos(ang) + nn * math.sin(ang)
            c = top + rv * rr + d * hh
            dn = (rv * q * 1.1 + d * (1.05 - q * 0.6)).normalized()
            dr = r * rng.uniform(0.13, 0.22) * (1.15 if j == 0 else 1.0)
            v, f, rows = K.revolve(c - dn * 0.1, dn, [(dr, 0.0), (dr * 0.8, 0.13), (dr * 0.35, 0.2), (0, 0.21)], 6,
                                   wob=lambda k, i, s=rng.random(): 1 + 0.25 * math.sin(k * 2.1 + s * 6))
            B.add(v, f, 'cap_dot', w, lambda i, co: (lambda k: (k, k * 0.98, k * 0.93))(0.82 + 0.18 * noise3(co, 4.0, 2)),
                  fix_winding=False)

    for x, y, r, stalk, kind in spots:
        shroom(x, y, r * 1.12, stalk, kind)
    for x, y, r, stalk in [(-5.0, 4.6, 0.95, 1.2), (-0.4, -1.9, 0.9, 1.3), (-7.6, -0.4, 0.8, 1.0)]:
        shroom(x, y, r, stalk, 'young', segs=8, warts=4)
    # cushions of moss round the feet of the big ones
    for (p, r) in places[:5]:
        for k in range(3):
            a = rng.uniform(0, 6.28)
            h = B.top(p.x + math.cos(a) * r * 0.8, p.y + math.sin(a) * r * 0.8)
            if not h:
                continue
            rot = h[1].to_track_quat('Z', 'Y').to_matrix()
            rr = rng.uniform(0.9, 1.5)
            vs, fs = B.sphere((0, 0, 0), (rr, rr * 0.85, rr * 0.42), 10, 5)
            vs = [q * (1 + 0.16 * (noise3(q + h[0], 1.7, 3) - 0.5)) for q in vs]
            vs = [rot @ q + h[0] - h[1] * 0.08 for q in vs]
            k0 = rng.uniform(0.72, 1.0)
            B.add(vs, fs, 'moss', tw(B, h[0]),
                  lambda i, co, k0=k0, c=h[0]: tuple(k0 * lerp(0.62, 1.0, smooth01(-0.2, 0.7, (co - c).z)) * q
                                                    for q in (1.0, 1.0, 0.92)))
    B.shag('back', keep=lambda k: all(math.hypot(k['at'].x - p.x, k['at'].y - p.y) > 0.5 * r + 0.3 for p, r in places[:5]),
           cheap=True)


# ------------------------------------------------------------------------------------------------ back 4: bat wings

def back_batwings(B):
    """A bat's wing on each wing bone (rest = half open): upper arm, forearm, a wrist with a hooked thumb claw, three
    long fingers with swollen knuckles; the membrane in panels between them, sagging, scalloped along its trailing
    edge, darker and thicker along the bones, veined; fur over the shoulder. Rigid on the wing bone but for the edge
    at the body."""
    B.mat('wing', '#5a3d68', 0.8)
    B.mat('wing_bone', '#2a1a33', 0.7)
    rng = random.Random(29)
    for sy, bone in ((1, 'wing_L'), (-1, 'wing_R')):
        root, tip = B.bone_head(bone), B.bone_tail(bone)
        d = (tip - root).normalized()
        back = (B.BACK - d * B.BACK.dot(d)).normalized()
        up = d.cross(back) * sy
        if up.z < 0:
            up = -up

        def P(a, b, h=0.0):
            return root + d * a + back * b + up * h
        S = P(-0.6, 0.3, -0.5)
        E = P(4.6, -1.3, 0.5)
        Wr = P(9.3, -0.4, 0.9)
        F1a, T1 = P(14.2, 1.0, 0.7), P(18.6, 3.4, -0.2)
        F2a, T2 = P(13.4, 5.2, 0.4), P(15.6, 10.4, -0.7)
        F3a, T3 = P(10.2, 6.6, 0.2), P(10.0, 13.6, -1.0)
        Kn = P(4.6, 5.4, -0.5)
        I = P(0.8, 9.2, -1.6)

        def wt(co):
            a = (co - root).dot(d)
            body = 1 - smooth01(0.0, 4.6, a)
            par = 'spine' if (co - root).dot(back) < 3.0 else 'body'
            return B.norm_w({bone: 1 - 0.7 * body, par: 0.7 * body + 1e-4})

        def curve(pts, n=7):
            return K.resample(pts, n, 4)[0]
        f1, f2, f3 = curve([Wr, F1a, T1]), curve([Wr, F2a, T2]), curve([Wr, F3a, T3])
        arm = curve([E, Kn, I])
        lead = curve([S, E, Wr])
        chord = [S.lerp(Wr, i / 7) - back * 1.0 * math.sin(math.pi * i / 7) for i in range(8)]
        inner = [S.lerp(I, i / 7) for i in range(8)]

        def panel(A, Bc, sag, scallop, NU=5, flip=False):
            NV = len(A) - 1
            vs, cl = [], []
            for j in range(NU + 1):
                u = j / NU
                fold = math.sin(math.pi * u)
                for r in range(NV + 1):
                    t0 = r / NV
                    t = t0 * (1 - scallop * fold)
                    x = t * NV
                    i0 = min(NV - 1, int(x))
                    fr = x - i0
                    pa = A[i0].lerp(A[i0 + 1], fr)
                    pb = Bc[i0].lerp(Bc[i0 + 1], fr)
                    p = pa.lerp(pb, u) - up * sag * fold * (0.3 + 0.7 * t0) + up * 0.07 * math.sin(u * math.pi * 5) * t0 * fold
                    vs.append(p)
                    k = lerp(0.62, 1.0, smooth01(0.0, 0.45, fold))                  # darker, thicker along the bones
                    k *= lerp(1.0, 0.72, smooth01(0.8, 1.0, t0) * fold)             # and along the trailing edge
                    k *= lerp(0.84, 1.06, smooth01(0.35, 0.65, noise3(p, 0.8, 3)))
                    vein = abs(math.sin(u * 9.4 + noise3(p, 0.5, 8) * 4.0))
                    k *= lerp(0.8, 1.0, smooth01(0.0, 0.25, vein))                  # veins fanning from the wrist
                    cl.append((min(1.0, k * 1.04), min(1.0, k * 0.98), min(1.0, k)))
            tris = []
            for j in range(NU):
                for r in range(NV):
                    p0, p1 = j * (NV + 1) + r, j * (NV + 1) + r + 1
                    q0, q1 = (j + 1) * (NV + 1) + r, (j + 1) * (NV + 1) + r + 1
                    tris += [(p0, p1, q1), (p0, q1, q0)]
            if (sy < 0) != flip:
                tris = [(a, c, b) for a, b, c in tris]
            _sheet(B, vs, tris, 'wing', [wt(p) for p in vs], cl, 0.05)
        panel(f1, f2, 0.75, 0.24)
        panel(f2, f3, 0.75, 0.24)
        panel(f3, arm, 0.9, 0.3, NU=6)
        panel(arm, inner, 0.4, 0.0, NU=3)
        panel(chord, lead, 0.15, 0.0, NU=2)

        # the bones
        def bonecol(i, co):
            k = lerp(0.8, 1.0, noise3(co, 1.5, 4))
            return (k, k, k)

        def limb(pts, r0, r1, sides=6, knuckles=(0.0, 0.5), tip=True):
            pp, _ = K.resample(pts, 10, 4)
            v, f, ts, ang = K.tube(pp, lambda t, a, i: lerp(r0, r1, t) * (1 + sum(0.5 * math.exp(-((t - kn) / 0.06) ** 2) for kn in knuckles)),
                                   sides, tip=tip, root=True)
            B.add(v, f, 'wing_bone', [wt(q) for q in v], bonecol)
        limb([S, S.lerp(E, 0.5) + up * 0.2, E], 0.8, 0.6, 7, (1.0,), tip=False)
        limb([E, E.lerp(Wr, 0.5) + up * 0.1, Wr], 0.58, 0.46, 7, (0.0, 1.0), tip=False)
        for mid, end, r0 in ((F1a, T1, 0.36), (F2a, T2, 0.33), (F3a, T3, 0.31)):
            limb([Wr, mid, end + (end - mid).normalized() * 0.6], r0, 0.06, 5, (0.0, 0.52, 0.8))
        v, f = B.sphere(Wr, (0.66, 0.66, 0.6), 8, 5)
        B.add(v, f, 'wing_bone', {bone: 1}, bonecol)
        # the thumb: a short digit and a hooked claw
        c0 = Wr + d * 0.2 - back * 0.3
        pts = B.catmull([c0, c0 - back * 0.9 + d * 0.5 + up * 0.35, c0 - back * 1.7 + d * 0.7 + up * 0.2,
                         c0 - back * 2.2 + d * 0.5 - up * 0.5], 3)
        v, f, ts, ang = K.tube(pts, lambda t, a, i: 0.34 * (1 - t) ** 0.8 + 0.03, 6, tip=True, root=True)
        B.add(v, f, 'claw', {bone: 1}, lambda i, co, ts=ts: ivory(lerp(0.5, 1.0, smooth01(0.1, 0.75, ts[i]))))
        # fur over the shoulder and along the upper arm
        for j, (t, L) in enumerate(((0.05, 3.2), (0.3, 2.8), (0.55, 2.4), (0.8, 2.0))):
            p = S.lerp(E, t)
            for q in (1, -1):
                B.clump(p + up * 0.3 + back * 0.4 * q, (d * 0.5 + back * 0.6 * q + B.GRAV * 0.5).normalized(), L, 1.5,
                        (B.GRAV + back * 0.3).normalized(), wt(p), shade=rng.uniform(0.9, 1.0), curl=0.35, nrm=up, thick=0.8)
    B.shag('back', keep=lambda k: not (k['at'].x > -0.5 and 1.2 < abs(k['at'].y) < 4.6))
    for dx, dy in ((0.6, 0.5), (-1.6, -0.7), (-0.5, 0.0)):
        h = B.top(-1.5 + dx, dy)
        B.clump(h[0] - h[1] * 0.5, V(-1, dy * 0.3, 0.3), 5.0, 2.2, (B.GRAV + B.BACK * 0.3).normalized(),
                tw(B, h[0]), shade=0.98, curl=0.3, nrm=h[1], thick=0.8, coat=0.7)


PARTS = {
    'back_1_plates': back_plates,
    'back_2_shell': back_shell,
    'back_3_mushrooms': back_mushrooms,
    'back_4_batwings': back_batwings,
}
