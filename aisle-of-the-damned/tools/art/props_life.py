"""The animals of the countryside: they stand about in herds and mind their own business (see props.py). Built facing +x, turned to -Y."""
import math
from propkit import mix, shade, tau
from mathutils import Vector


def register(prop, kit):
    F = 'srfw_fur'; EYE = '#17131a'; HOOF = '#2c2622'

    def loft(p, path, rad, mat, col, seg=10, sub=2, o='', paint=None, cols=None, wob=0.0):
        seg = p.round(seg, max(max(q) for q in rad)); o = (o + '.' if o else '') + 'round'
        """A body: elliptical rings (half width, half height) along a smooth path in the xz plane. paint(centre) -> True picks cols."""
        def cat(a, b, c, d, t): return tuple(0.5 * (2 * q1 + (q2 - q0) * t + (2 * q0 - 5 * q1 + 4 * q2 - q3) * t * t + (3 * q1 - q0 - 3 * q2 + q3) * t ** 3) for q0, q1, q2, q3 in zip(a, b, c, d))
        P = [Vector(q) for q in path]; pts, rr = [], []
        for i in range(len(P) - 1):
            g = lambda L, k: L[max(0, min(len(L) - 1, k))]
            for j in range(sub):
                t = j / sub; pts.append(Vector(cat(g(P, i - 1), g(P, i), g(P, i + 1), g(P, i + 2), t))); rr.append(tuple(max(0.001, x) for x in cat(g(rad, i - 1), g(rad, i), g(rad, i + 1), g(rad, i + 2), t)))
        pts.append(P[-1]); rr.append(rad[-1]); n = len(pts); v, f = [], []
        for i in range(n):
            d = (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]).normalized(); side = Vector((-d.y, d.x, 0)); side = side.normalized() if side.length > 0.2 else Vector((0, 1, 0)); up = d.cross(side).normalized()
            if up.z < 0 and abs(d.z) < 0.9: up = -up
            for k in range(seg): a = tau * k / seg; v.append(tuple(pts[i] + side * (math.cos(a) * rr[i][0]) + up * (math.sin(a) * rr[i][1])))
        for i in range(n - 1):
            for k in range(seg): f.append((i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k))
        for i, s in ((0, 0), (n - 1, 1)): v.append(tuple(pts[i])); c = len(v) - 1; f += [(c, i * seg + (k + 1) % seg, i * seg + k)[::1 if not s else -1] for k in range(seg)]
        # outward: the ring order depends on the path's direction, so test one face
        a, b, c = (Vector(v[i]) for i in f[seg * (n // 2 - 1) if n > 2 else 0][:3]); mid = pts[max(0, n // 2 - 1)]
        if (b - a).cross(c - a).dot((a + b + c) / 3 - mid) < 0: f = [q[::-1] for q in f]
        if paint:                                                                # split the quads on a patch's edge along the diagonal: round spots, no stairs
            hit = [bool(paint(Vector(q))) for q in v]; g2 = []
            for q in f:
                k = [hit[i] for i in q]
                if len(q) == 4 and sum(k) in (1, 3): odd = k.index(sum(k) == 1); a = [q[(odd + j) % 4] for j in range(4)]; g2 += [(a[0], a[1], a[3]), (a[1], a[2], a[3])]
                else: g2.append(q)
            f = g2
            for want, cc in ((True, cols[1]), (False, cols[0])):
                g = [q for q in f if (sum(hit[i] for i in q) * 2 >= len(q) + (len(q) == 3) * 0) == want]
                if g: used = sorted({i for q in g for i in q}); m = {i: j for j, i in enumerate(used)}; p.add([v[i] for i in used], [tuple(m[i] for i in q) for q in g], mat, cc, o)
        else: p.add(v, f, mat, col, o)
        if wob: p._rough(p.p[-1], wob)

    def leg(p, x, y, h, r, R, col, dx=0.0, mat=F, hoof=HOOF, seg=6):
        p.tube([(x, y, h), (x + dx, y, h * 0.5), (x, y, h * 0.16)], [R, r * 1.15, r], mat, col, seg=seg, caps=False); p.lathe([(r * 1.5, 0), (r * 1.25, h * 0.17), (0, h * 0.18)], seg, 'env', hoof, loc=(x + r * 0.3, y, 0))

    def beast(p, s=1.0): return p.at(rz=-90, scale=s)

    @prop('sheep', dirt=0.25, dirt_h=0.25)
    def _(p):
        # a till-roll fleece, curled in the wash
        w, w2, face = '#efe7d2', '#fff8e8', '#4a3f3c'; R = p.rnd
        with beast(p, 0.9):
            p.blob(0.32, (-0.04, 0, 0.47), F, w, (1.25, 0.9, 0.86), sub=2, amp=0.1)
            for k in range(13):
                a = k * 2.4; t = (k + 0.5) / 13; z = 0.42 + 0.3 * (1 - t); q = math.sqrt(t); p.dome(0.125, (-0.05 + math.cos(a) * 0.33 * q, math.sin(a) * 0.23 * q, z), F, R.choice((w, w2, w2)), h=0.1, seg=6, rows=1, skirt=0.4)
            loft(p, [(0.25, 0, 0.58), (0.38, 0, 0.62), (0.47, 0, 0.58), (0.54, 0, 0.52)], [(0.09, 0.09), (0.098, 0.1), (0.075, 0.08), (0.05, 0.055)], F, face, seg=8)
            p.blob(0.11, (0.32, 0, 0.71), F, w2, (1, 1.1, 0.8), sub=1, amp=0.15)
            for s in (-1, 1):
                p.tube([(0.36, s * 0.08, 0.65), (0.35, s * 0.17, 0.64), (0.35, s * 0.24, 0.58)], [0.03, 0.045, 0], F, face, seg=5, flat=0.5, caps=False); p.dome(0.02, (0.455, s * 0.068, 0.62), 'env', '#f4e8c0', h=0.012, seg=5, rows=1, rot=(-s * 80, 0, 0)); p.box((0.012, 0.014, 0.01), (0.46, s * 0.077, 0.62), 'env', EYE)
                for x in (-0.24, 0.2): leg(p, x, s * 0.12, 0.36, 0.026, 0.045, face)
            p.blob(0.07, (-0.44, 0, 0.5), F, w, sub=1, amp=0.15); p.box((0.03, 0.012, 0.05), (0.35, 0.235, 0.56), 'env', 'yellow')          # a yellow ear tag

    @prop('cow', dirt=0.3, dirt_h=0.35)
    def _(p):
        hide, spot, pink = '#f0e8d6', '#5a4036', '#e2a090'
        S = (((-0.52, 0.34, 1.2), 0.32), ((0.28, -0.36, 1.15), 0.34), ((0.05, 0.45, 0.8), 0.24), ((-0.8, -0.25, 1.0), 0.28), ((0.62, 0.26, 1.25), 0.24), ((-0.25, -0.45, 0.74), 0.22), ((-0.1, 0.1, 1.38), 0.22))
        with beast(p, 0.9):
            loft(p, [(-0.95, 0, 1.02), (-0.74, 0, 1.0), (-0.3, 0, 0.93), (0.2, 0, 0.94), (0.58, 0, 1.02), (0.82, 0, 1.0)], [(0.13, 0.15), (0.36, 0.38), (0.43, 0.45), (0.41, 0.44), (0.34, 0.38), (0.2, 0.22)], F, hide, seg=18, sub=4, paint=lambda c: any((c - Vector(q)).length < r for q, r in S), cols=(hide, spot))
            loft(p, [(0.62, 0, 1.12), (0.86, 0, 0.96), (1.04, 0, 0.68)], [(0.2, 0.26), (0.15, 0.2), (0.125, 0.15)], F, hide, seg=8)
            loft(p, [(0.98, 0, 0.8), (1.1, 0, 0.55), (1.19, 0, 0.3), (1.23, 0, 0.18)], [(0.12, 0.12), (0.135, 0.14), (0.1, 0.1), (0.09, 0.085)], F, spot, seg=8); p.blob(0.105, (1.225, 0, 0.17), 'env', pink, (0.9, 1.05, 0.85), sub=1, amp=0.03)
            for s in (-1, 1):
                p.tube([(1.0, s * 0.1, 0.8), (0.99, s * 0.22, 0.79), (1.0, s * 0.33, 0.71)], [0.04, 0.07, 0], F, spot, seg=5, flat=0.5, caps=False); p.tube([(0.96, s * 0.07, 0.86), (0.96, s * 0.15, 0.94), (1.02, s * 0.17, 1.02)], [0.036, 0.028, 0], 'env', 'bone', seg=5, caps=False)
                p.dome(0.028, (1.12, s * 0.125, 0.56), 'env', EYE, h=0.018, seg=5, rows=1, rot=(-s * 85, 0, 0)); p.dome(0.018, (1.295, s * 0.05, 0.2), 'env', '#7a4040', h=0.01, seg=4, rows=1, rot=(0, 80, 0))
                for x, dx in ((-0.62, 0.05), (0.5, -0.02)): leg(p, x, s * 0.22, 0.74, 0.06, 0.13, hide, dx)
            p.blob(0.15, (-0.36, 0, 0.5), 'env', pink, (1.2, 1, 0.75), sub=1, amp=0.05); p.tube([(-0.93, 0, 1.12), (-1.03, 0, 0.95), (-1.04, 0, 0.55)], [0.03, 0.022, 0.018], F, hide, seg=5); p.blob(0.06, (-1.04, 0, 0.45), F, spot, (1, 1, 1.8), sub=1, amp=0.1)
            p.tube([(0.86, -0.22, 0.92), (0.92, 0, 0.72), (0.86, 0.22, 0.92)], 0.022, 'env', 'red', seg=4); p.lathe([(0.055, -0.08), (0.05, 0.0), (0.02, 0.04), (0, 0.05)], 7, 'env', 'brass', loc=(0.95, 0, 0.64))

    @prop('chicken', dirt=0.0)
    def _(p):
        B, B2, W, T = '#cf7c42', '#efb469', '#a65c32', '#35504a'
        with beast(p, 0.9):
            loft(p, [(-0.15, 0, 0.23), (-0.07, 0, 0.17), (0.03, 0, 0.165), (0.09, 0, 0.22), (0.115, 0, 0.3)], [(0.03, 0.03), (0.075, 0.08), (0.09, 0.09), (0.06, 0.066), (0.042, 0.042)], 'env', B, seg=8, sub=1)
            p.blob(0.048, (0.12, 0, 0.33), 'env', B2, sub=1, amp=0.03); p.lathe([(0.075, 0), (0.045, 0.06)], 8, 'env', B2, loc=(0.095, 0, 0.235), rot=(0, 14, 0))
            p.add([(0.08, 0, 0.36), (0.09, 0, 0.415), (0.11, 0, 0.385), (0.125, 0, 0.43), (0.14, 0, 0.385), (0.16, 0, 0.41), (0.162, 0, 0.35)], [(0, 1, 2), (0, 2, 4, 6), (2, 3, 4), (4, 5, 6), (2, 1, 0), (6, 4, 2, 0), (4, 3, 2), (6, 5, 4)], 'env', 'red', 'flat')
            p.tube([(0.155, 0, 0.33), (0.215, 0, 0.312)], [0.019, 0], 'env', 'yellow', seg=4); p.dome(0.02, (0.155, 0, 0.29), 'env', 'red', seg=4, rows=1, skirt=1)
            for s in (-1, 1): p.dome(0.01, (0.14, s * 0.043, 0.343), 'env', EYE, seg=4, rows=1); p.dome(0.075, (-0.015, s * 0.072, 0.2), 'env', W, h=0.03, seg=7, rows=1, sx=1.35, sy=0.85, rot=(-s * 82, 0, 0)); p.tube([(0.02, s * 0.035, 0.11), (0.025, s * 0.035, 0.0)], 0.009, 'env', 'yellow', seg=3); p.box((0.075, 0.04, 0.012), (0.045, s * 0.035, 0.006), 'env', 'yellow')
            for ry, L, w, c in ((-38, 0.17, 0.05, T), (-62, 0.15, 0.045, shade(T, 1.3)), (-14, 0.14, 0.04, shade(T, 0.8))): q = math.radians(ry); p.tube([(-0.12, 0, 0.23), (-0.12 - 0.6 * L * math.cos(q), 0, 0.23 - 0.6 * L * math.sin(q)), (-0.12 - L * math.cos(q * 0.75), 0, 0.23 - L * math.sin(q * 0.75))], [0.03, w, 0], 'env', c, seg=4, caps=False)

    @prop('ox', dirt=0.35, dirt_h=0.4)
    def _(p):
        fur, fur2, dark = '#7e5a3e', '#a8825a', '#4c382c'; R = p.rnd
        with beast(p, 0.9):
            loft(p, [(-1.08, 0, 1.02), (-0.86, 0, 1.0), (-0.35, 0, 1.02), (0.2, 0, 1.12), (0.62, 0, 1.12), (0.92, 0, 1.0)], [(0.16, 0.18), (0.38, 0.4), (0.44, 0.46), (0.52, 0.54), (0.45, 0.5), (0.26, 0.3)], F, fur, seg=10, sub=2)
            p.blob(0.44, (0.26, 0, 1.4), F, fur2, (1.35, 1.0, 0.66), sub=2, amp=0.18)
            for s in (-1, 1):                                                   # the skirt of long wool: tapering locks, two rows
                for k in range(8): x = -0.84 + k * 0.205; z = 0.94 + 0.012 * k; L = R.uniform(0.42, 0.56); p.tube([(x, s * 0.36, z), (x + 0.03, s * 0.45, z - L * 0.5), (x + 0.05, s * 0.42, z - L)], [0.13, 0.1, 0], F, R.choice((dark, fur, fur)), seg=5, caps=False)
            p.tube([(0.86, 0, 0.8), (0.9, 0, 0.55), (0.84, 0, 0.3)], [0.2, 0.13, 0], F, dark, seg=6, caps=False)
            loft(p, [(0.82, 0, 1.0), (1.08, 0, 0.86), (1.3, 0, 0.66), (1.43, 0, 0.52)], [(0.25, 0.28), (0.22, 0.25), (0.16, 0.17), (0.125, 0.12)], F, dark, seg=8); p.blob(0.22, (1.0, 0, 1.08), F, fur2, (1, 1.1, 0.8), sub=1, amp=0.2); p.blob(0.12, (1.44, 0, 0.5), 'env', '#9a7466', (0.7, 1, 0.8), sub=1, amp=0.03)
            for s in (-1, 1):
                p.tube([(1.02, s * 0.18, 1.0), (1.05, s * 0.5, 0.93), (1.2, s * 0.74, 1.02), (1.4, s * 0.72, 1.28), (1.5, s * 0.56, 1.54)], [0.1, 0.09, 0.072, 0.05, 0], 'env', 'bone_d', seg=6, caps=False); p.tube([(1.2, s * 0.735, 1.02), (1.24, s * 0.75, 1.07)], 0.08, 'env', 'brass', seg=6)
                p.dome(0.03, (1.2, s * 0.195, 0.84), 'env', '#e8b040', h=0.02, seg=5, rows=1, rot=(-s * 80, 0, 0)); p.box((0.018, 0.02, 0.022), (1.21, s * 0.216, 0.84), 'env', EYE); p.tube([(0.98, s * 0.2, 0.96), (0.95, s * 0.34, 0.9), (0.95, s * 0.44, 0.78)], [0.05, 0.08, 0], F, fur, seg=5, flat=0.5, caps=False)
                for x in (-0.66, 0.5): leg(p, x, s * 0.24, 0.72, 0.085, 0.17, dark)
            p.tube([(-1.08, 0, 1.12), (-1.19, 0, 0.95), (-1.2, 0, 0.6)], [0.05, 0.035, 0.03], F, fur, seg=5); p.blob(0.085, (-1.2, 0, 0.52), F, dark, (1, 1, 1.7), sub=1, amp=0.15)

    @prop('crab', dirt=0.0)
    def _(p):
        A, B, D = '#dc5a30', '#f28a4e', '#9c3318'
        with p.at(scale=0.75):
            i = len(p.p); p.lathe([(0, 0.06), (0.15, 0.065), (0.21, 0.1), (0.205, 0.13), (0.14, 0.185), (0.06, 0.205), (0, 0.21)], 10, 'env', A, sx=1.25, sy=0.84); p._rough(p.p[i], 0.012, 6)
            for x, y, r in ((0, -0.02, 0.05), (0.12, 0.04, 0.035), (-0.12, 0.04, 0.035), (0, 0.09, 0.03)): p.dome(r, (x, y, 0.195 - abs(x) * 0.16 - abs(y) * 0.1), 'env', B, h=0.018, seg=5, rows=1, skirt=0)
            for s in (-1, 1):
                for k in range(4): a = math.radians((k - 1.5) * 26 + 10); dx, dy = s * math.cos(a), math.sin(a); b = Vector((dx * 0.22, dy * 0.14, 0.11)); p.tube([b, b + Vector((dx * 0.11, dy * 0.11, 0.1)), b + Vector((dx * 0.23, dy * 0.23, -0.11))], [0.028, 0.026, 0], 'env', D if k % 2 else A, seg=4, caps=False)
                el, cl = Vector((s * 0.3, -0.2, 0.15)), Vector((s * 0.25, -0.29, 0.25)); p.tube([(s * 0.17, -0.1, 0.12), el, cl], [0.035, 0.038, 0.045], 'env', A, seg=5)
                big = 1.25 if s > 0 else 0.95; p.blob(0.085 * big, cl + Vector((0, -0.04, 0.03)), 'env', B, (0.8, 1.15, 0.95), sub=1, amp=0.04); tip = cl + Vector((-s * 0.05, -0.17 * big, 0.11)); p.tube([cl + Vector((0, -0.07, 0.07)), cl + Vector((s * 0.02, -0.14, 0.13)), tip], [0.042 * big, 0.034 * big, 0], 'env', B, seg=5, caps=False); p.tube([cl + Vector((-s * 0.02, -0.08, 0.0)), tip + Vector((0, 0.01, -0.05))], [0.034 * big, 0], 'env', D, seg=4, caps=False)
                p.tube([(s * 0.07, -0.12, 0.17), (s * 0.08, -0.14, 0.24)], 0.013, 'env', A, seg=4); p.dome(0.032, (s * 0.08, -0.14, 0.24), 'env', 'white', seg=6, rows=1, skirt=0.8); p.dome(0.018, (s * 0.08, -0.165, 0.25), 'env', EYE, seg=4, rows=1, rot=(80, 0, 0))

    @prop('gull', dirt=0.0)
    def _(p):
        # with somebody's chip
        W, G, K = '#f7f4ec', '#96a4b2', '#2b2b32'
        with beast(p):
            loft(p, [(-0.18, 0, 0.205), (-0.09, 0, 0.19), (0.0, 0, 0.185), (0.08, 0, 0.205), (0.115, 0, 0.275), (0.13, 0, 0.33)], [(0.025, 0.012), (0.055, 0.055), (0.072, 0.074), (0.064, 0.066), (0.043, 0.045), (0.04, 0.04)], 'env', W, seg=8, sub=1); p.blob(0.047, (0.142, 0, 0.355), 'env', W, (1.15, 0.95, 0.95), sub=1, amp=0.02)
            p.tube([(0.18, 0, 0.355), (0.235, 0, 0.35), (0.262, 0, 0.328)], [0.018, 0.015, 0], 'env', 'yellow', seg=5, caps=False); p.tube([(0.225, -0.06, 0.332), (0.23, 0.055, 0.332)], 0.012, 'env', '#f0c860', seg=4)
            for s in (-1, 1):
                p.dome(0.009, (0.163, s * 0.04, 0.368), 'env', EYE, seg=4, rows=1); p.tube([(0.075, s * 0.062, 0.245), (-0.04, s * 0.074, 0.232), (-0.15, s * 0.05, 0.215)], [0.02, 0.05, 0.03], 'env', G, seg=6, flat=0.45); p.tube([(-0.14, s * 0.052, 0.217), (-0.25, s * 0.018, 0.21)], [0.028, 0], 'env', K, seg=5, caps=False)
                p.tube([(0.01, s * 0.03, 0.13), (0.015, s * 0.03, 0.0)], 0.008, 'env', 'orange', seg=3); p.box((0.075, 0.05, 0.01), (0.04, s * 0.03, 0.005), 'env', 'orange', taper=0.7)

    @prop('snail', dirt=0.0)
    def _(p):
        # carries a shell that charges by the turn
        S, S2 = '#cbb986', '#e8dcb0'
        with beast(p, 0.85):
            loft(p, [(-0.4, 0, 0.02), (-0.25, 0, 0.05), (-0.05, 0, 0.065), (0.15, 0, 0.075), (0.27, 0, 0.13), (0.33, 0, 0.23), (0.355, 0, 0.31)], [(0.015, 0.012), (0.085, 0.045), (0.115, 0.065), (0.105, 0.065), (0.078, 0.062), (0.062, 0.056), (0.056, 0.05)], 'env', S, seg=8, sub=1); p.blob(0.066, (0.362, 0, 0.315), 'env', S2, sub=1, amp=0.03)
            for s in (-1, 1): p.tube([(0.37, s * 0.03, 0.34), (0.43, s * 0.075, 0.5)], [0.015, 0.01], 'env', S2, seg=4); p.dome(0.027, (0.43, s * 0.075, 0.5), 'env', EYE, seg=5, rows=1, skirt=0.9); p.tube([(0.4, s * 0.025, 0.29), (0.47, s * 0.045, 0.27)], [0.013, 0], 'env', S2, seg=3)
            n, turns = 21, 2.3; path, rad = [], []
            for i in range(n): th = tau * turns * i / (n - 1); R = 0.215 * math.exp(-0.1 * th); path.append(Vector((-0.05 + math.cos(-th - 0.7) * R, 0.05 * i / n * 0, 0.31 + math.sin(-th - 0.7) * R))); rad.append(0.12 * math.exp(-0.088 * th))
            k = 7
            for a in range(3): q0, q1 = a * k, min(n - 1, (a + 1) * k); p.tube(path[q0:q1 + 1], rad[q0:q1 + 1], 'env', ('teal', '#4f7fae', 'violet')[a], seg=8, caps=a in (0, 2))
            for i in range(0, 10, 2): d = (path[i] - Vector((-0.05, 0, 0.31))).normalized(); p.dome(0.03, tuple(path[i] + d * rad[i] * 0.9), 'env', 'teal_l', h=0.02, seg=5, rows=1, rot=(0, math.degrees(math.atan2(d.x, d.z)), 0))
