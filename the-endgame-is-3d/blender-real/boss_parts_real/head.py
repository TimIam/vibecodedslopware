# The real-look default head: what sits on the skull that body.py sculpts. Small deep-set amber eyes under real
# lids, cupped ears with fringes, a wet nose leather with nostrils, a separate lower jaw (it swings on the `jaw` bone)
# with tusks, teeth and a tongue, a forelock between the horns, cheek ruffs and a beard.
#
# install(T, BD) replaces the toon script's head kit (skull, eye, ears, brow, crown_tuft, cheek_ruffs, snout_jaw) so
# the other heads, which are built from that kit, sit on the new skull. T = the toon script's namespace.

import math
import numpy as np
from mathutils import Vector

import eyecap
from . import body as BODY
from .coat import lerp, smooth01, tint, noise3, MID
from .sdf import Ell, Grid, chain, to_mesh


def install(T, BD):
    G = T.__dict__
    V = T.V
    HEAD = T.HEAD
    GRAV, BACK = T.GRAV, T.BACK

    def eye_centre(sy, depth=2.45):
        """Where an eye of the default (toon) size sits on side sy: the other heads' eyes use it."""
        return T.HC + V(0.66, 0.58 * sy, 0.47).normalized() * depth

    def real_eye(E, sy, R=None):
        """A small, deep-set eye at E: a dark-rimmed almond opening in a lid, an amber iris with a dark ring, a round
        pupil and one catch-light."""
        E = Vector(E)
        R = R or BODY.EYE_R
        look = V(0.76, 0.62 * sy, 0.04).normalized()
        hx = V(0, 0, 1).cross(look).normalized()
        vy = look.cross(hx).normalized()
        q = T.Quaternion(look, math.radians(-17 * sy))          # the outer corner sits higher: a hard stare
        hx, vy = q @ hx, q @ vy
        v, f = T.uv_sphere(E, (R, R, R), 12, 8)
        T.add_part(v, f, 'sclera', HEAD, (0.5, 0.36, 0.3))

        # iris, pupil and catch-light lie on the ball as clean circles (blender/eyecap.py)
        def on(d, deg, lift, role, col=1.0, rings=2, seg=16):
            v, f = eyecap.cap(d, deg, seg, rings, lift)
            T.add_part([E + p * R for p in v], f, role, HEAD, col, fix_winding=False)

        def iris(i, co):
            a = math.degrees(math.acos(max(-1, min(1, (co - E).normalized().dot(look)))))
            k = lerp(1.0, 0.36, smooth01(32, 44, a)) * lerp(0.72, 1.0, smooth01(10, 28, a))
            return (k, k * 0.96, k * 0.9)
        on(look, 45, 1.02, 'eye', iris, 5)
        on(look, 20, 1.04, 'pupil')
        on(look + vy * 0.17 + hx * 0.15 * sy, 5.5, 1.055, 'glint', rings=1, seg=10)
        # the lids: a shell round the ball with an almond opening
        NA = 20
        A_, BU, BL = math.radians(50), math.radians(12), math.radians(23)
        OUT = math.radians(112)
        rings = []          # (theta fn, radius scale, shade, fur u)
        vs, cols, nrm, fu = [], [], [], []
        for j in range(NA):
            ph = 2 * math.pi * j / NA
            cph, sph = math.cos(ph), math.sin(ph)
            b = BU if sph > 0 else BL
            th0 = 1.0 / math.sqrt((cph / A_) ** 2 + (sph / b) ** 2)
            upk = smooth01(-0.3, 0.6, sph)
            rl = lerp(1.1, 1.22, upk)
            for i, (th, rad, sh, u) in enumerate(((th0 + 0.03, 1.0, 0.34, 0.0), (th0, rl, 0.38, 0.0),
                                                  (lerp(th0, OUT, 0.34), rl * 1.02, 0.46, 0.04),
                                                  (lerp(th0, OUT, 0.7), rl, 0.54, 0.1), (OUT, rl * 0.9, 0.58, 0.16))):
                d = look * math.cos(th) + (hx * cph + vy * sph) * math.sin(th)
                vs.append(E + d * R * rad)
                cols.append(tint(sh))
                nrm.append(d.normalized())
                fu.append((u, 0.3))
        fs = []
        NR = 5
        for j in range(NA):
            j2 = (j + 1) % NA
            for i in range(NR - 1):
                fs.append((j * NR + i, j2 * NR + i, j2 * NR + i + 1, j * NR + i + 1))
        # wound outwards?
        a, b, c = (vs[k] for k in fs[1][:3])
        if (b - a).cross(c - a).dot((a + b + c) / 3 - E) < 0:
            fs = [tuple(reversed(f_)) for f_ in fs]
        T.add_part(vs, fs, 'fur', HEAD, lambda i, co: cols[i], normals=nrm, fix_winding=False, spots=False,
                   fur=lambda i, co: fu[i])

    def eye(E, sy, k=T.EK, look=None, lid=True):
        """The toon kit's eye call, drawn as a real eye of the same share of size (k = 0.72 is the default)."""
        real_eye(E, sy, BODY.EYE_R * k / 0.72)

    def brow(E, sy, k=T.EK):
        """A brow tuft over the eye at E."""
        root = Vector(E) + V(-0.5, -0.05 * sy, 1.5 * k * 0.86)
        T.clump(root, V(0.5, 0.85 * sy, 0.22), 2.6, 1.3, (GRAV * 0.6 + V(0, sy * 0.3, 0)).normalized(), HEAD,
                shade=0.74, curl=0.45, nrm=V(0, 0, 1))

    def real_brow(E, sy):
        """Two short tufts along the brow ridge, swept out and back."""
        E = Vector(E)
        for dx, dy, L in ((0.0, -0.5, 1.5), (-0.25, 0.25, 1.7)):
            T.clump(E + V(-0.15 + dx, dy * sy, 0.62), V(-0.25, 0.9 * sy, 0.35), L, 0.8, (GRAV * 0.5 + BACK * 0.6).normalized(),
                    HEAD, shade=0.8, curl=0.5, nrm=V(0.3, 0, 1), thick=0.7)

    def skull(cut_x=None, bulge=0.9):
        """The skull from the neck seam forwards. With cut_x (try 12.4) the snout ahead of that plane is left off and
        the hole closed with a blunt fan, to put another muzzle or beak on."""
        fs = T.REGION['head'] if cut_x is None else [f for f in T.REGION['head'] if T.centroid(f).x < cut_x]
        T.body_patch(fs, cap=(lambda c: c.x > T.NECK_CUT + 1.5) if cut_x is not None else None, bulge=bulge)

    def ears():
        """Cupped leaf ears on the ear bones, out and down, with a fringe hanging from each."""
        for nm, sy in (('ear_L', 1), ('ear_R', -1)):
            h, t = T.BH[nm], T.BT[nm]
            d = (t - h).normalized()
            Lr = 3.7
            base = h - d * 0.45
            fwd = V(1, 0, -0.25)
            n_in = (fwd - d * fwd.dot(d)).normalized()          # the hollow side looks ahead and a little down
            ac = d.cross(n_in).normalized()
            NS, NK = 8, 10
            vs, ws, cols, fu, nrm = [], [], [], [], []
            for i in range(NS):
                tt = i / NS
                w = 1.12 * (0.5 + 0.5 * math.sin(min(1.0, tt / 0.4) * math.pi / 2)) * (1 - tt ** 2.4) ** 0.6
                c = base + d * Lr * tt + n_in * (0.5 * tt * tt)           # the tip curls forward a little
                for k in range(NK):
                    a = 2 * math.pi * k / NK
                    x, s = math.cos(a), math.sin(a)
                    cup = math.sqrt(max(0.0, 1 - x * x))
                    y = (-0.36 if s < 0 else -0.13) * cup * w * (0.7 + 0.5 * (1 - tt))
                    vs.append(c + ac * x * w + n_in * y)
                    ws.append({'head': 1} if i == 0 else {'head': 0.5, nm: 0.5} if i == 1 else {nm: 1})
                    inner = s > 0.1
                    cols.append((0.5, 0.38, 0.34) if inner else tint(MID * 0.92))
                    fu.append((0.02, 0.5) if inner else (0.3, 0.6))
                    nrm.append(((n_in if inner else -n_in) * 0.8 + ac * x * 0.6).normalized())
            vs.append(base + d * Lr + n_in * 0.5)
            ws.append({nm: 1}); cols.append(tint(MID * 0.9)); fu.append((0.2, 0.6)); nrm.append(d)
            fs = []
            for i in range(NS - 1):
                a, b = i * NK, (i + 1) * NK
                for k in range(NK):
                    fs.append((a + k, a + (k + 1) % NK, b + (k + 1) % NK, b + k))
            a = (NS - 1) * NK
            for k in range(NK):
                fs.append((a + k, a + (k + 1) % NK, len(vs) - 1))
            T.add_part(vs, fs, 'fur', ws, lambda i, co: cols[i], normals=nrm, fur=lambda i, co: fu[i])
            # the fringe
            for tt, L in ((0.45, 2.2), (0.75, 1.9)):
                p = base + d * Lr * tt - ac * 0.5 * sy * (1 if ac.z * sy > 0 else -1)
                T.clump(p, (d * 0.5 + GRAV).normalized(), L, 0.9, GRAV, {nm: 1}, shade=0.9, curl=0.25, nrm=-n_in,
                        thick=0.7)

    def crown_tuft():
        """The forelock: hanks from the crown falling forward over the forehead, parted over the brow."""
        for dy, L, dx in ((0.0, 2.7, 0.2), (0.95, 3.1, 0.0), (-0.95, 3.1, 0.0), (1.8, 2.6, -0.3), (-1.8, 2.6, -0.3)):
            p = V(9.7 + dx, dy, 14.7 - abs(dy) * 0.14)
            T.clump(p - V(0.3, 0, 0.4), V(0.9, dy * 0.22, 0.3), L, 1.45, (GRAV + V(0.6, dy * 0.2, 0)).normalized(), HEAD,
                    shade=0.96, curl=0.5, nrm=V(0.3, 0, 1), thick=0.8)

    def cheek_ruffs():
        """Hanks behind each jowl; they frame the face and hide where the head meets the neck."""
        for sy in (1, -1):
            for (x, y, z, L, W) in ((9.7, 3.0, 11.2, 3.0, 1.7), (9.8, 3.1, 9.9, 3.6, 1.9), (10.2, 2.5, 8.7, 3.6, 1.8)):
                T.clump(V(x, y * sy, z), V(-0.5, 0.75 * sy, -0.55), L, W, (GRAV + BACK * 0.35).normalized(),
                        T.norm_w({'head': 0.6, 'neck': 0.4}), shade=0.9, nrm=V(0, sy, 0), thick=0.72, curl=0.4)

    # ------------------------------------------------------------------------------------------ nose leather
    def nose():
        g = Grid((16.0, 0, 8.9), (19.2, 2.2, 12.0), 0.045, mirror=True)
        g.add(Ell((17.42, 0, 10.42), (0.95, 1.4, 0.92), (0, 14, 0)), 0.0)
        g.add(Ell((17.35, 0.92, 10.3), (0.72, 0.66, 0.66)), 0.22)                     # the wings of the nostrils
        g.add(Ell((17.5, 0, 9.75), (0.6, 0.5, 0.5)), 0.2)                             # down to the lip
        g.cut(Ell((17.98, 0.68, 10.4), (0.5, 0.34, 0.24), (20, 0, 25)), 0.06)         # nostrils
        g.cut(Ell((17.55, 1.36, 10.16), (0.5, 0.24, 0.14), (0, 0, 62)), 0.05)         # and their slits
        g.cut(Ell((18.25, 0, 9.85), (0.34, 0.07, 0.6)), 0.05)                         # the groove down the middle
        V0, F0 = g.mesh()
        P, F = to_mesh(T.bpy, 'nose_sdf', V0, F0, smooth_iter=1, tris=700)
        N = g.grad(P)
        hole = g.sample(P + N * 0.12)                    # dark inside the nostrils
        vs = [Vector(p) for p in P]
        T.add_part(vs, F, 'nose', HEAD,
                   lambda i, co: (lambda k: (k, k, k))(lerp(0.5, 1.0, smooth01(0.0, 0.1, float(hole[i])))
                                                        * lerp(0.82, 1.0, noise3(co, 6.0))),
                   normals=[Vector(n) for n in N], fix_winding=False)

    # ------------------------------------------------------------------------------------------ lower jaw
    def jaw_w(co):
        k = smooth01(10.7, 12.4, co.x)
        return {'jaw': k, 'head': 1 - k}

    def lower_jaw():
        g = Grid((10.2, 0, 7.0), (18.0, 2.4, 10.2), 0.06, mirror=True)
        g.add(chain([(11.2, 0, 8.72), (14.2, 0, 8.55), (16.3, 0, 8.55)], [1.55, 1.18, 0.95], scale=(1, 1.1, 0.78)), 0.0)
        g.add(Ell((16.6, 0, 8.48), (0.8, 1.0, 0.68)), 0.3)                            # chin
        g.add(Ell((15.0, 1.02, 9.0), (2.3, 0.3, 0.3)), 0.2)                           # lower lip
        g.add(Ell((16.95, 0, 9.0), (0.36, 0.85, 0.3)), 0.2)
        g.ceil(9.3)
        g.cut(Ell((14.5, 0, 9.42), (2.8, 0.78, 0.34)), 0.12)                          # the tongue's bed
        V0, F0 = g.mesh()
        P, F = to_mesh(T.bpy, 'jaw_sdf', V0, F0, smooth_iter=1, tris=900)
        N = g.grad(P)
        vs = [Vector(p) for p in P]
        ns = [Vector(n) for n in N]
        inside = lambda f: all(N[i][2] > 0.35 and P[i][2] > 8.95 and abs(P[i][1]) < 1.12 for i in f)   # noqa: E731
        top = [f for f in F if inside(f)]
        rest = [f for f in F if not inside(f)]
        for fs, m in ((rest, 'fur'), (top, 'mouth')):
            used = sorted({i for f in fs for i in f})
            idx = {i: k for k, i in enumerate(used)}
            if m == 'fur':
                col = lambda i, co: tint(MID * lerp(0.8, 1.25, smooth01(12.5, 16.5, co.x))            # noqa: E731
                                         * lerp(0.7, 1.0, smooth01(7.7, 8.6, co.z)) * lerp(0.92, 1.06, noise3(co, 1.5)))
                T.add_part([vs[i] for i in used], [tuple(idx[i] for i in f) for f in fs], m, jaw_w, col,
                           normals=[ns[i] for i in used], fix_winding=False, spots=False,
                           fur=lambda i, co: (lerp(0.3, 0.06, smooth01(8.3, 9.1, co.z)) * lerp(1.0, 0.5, smooth01(15, 17, co.x)), 0.9))
            else:
                T.add_part([vs[i] for i in used], [tuple(idx[i] for i in f) for f in fs], m, jaw_w,
                           lambda i, co: (0.62, 0.55, 0.55), normals=[ns[i] for i in used], fix_winding=False)
        # tongue
        v, f = T.uv_sphere((14.4, 0, 9.24), (2.4, 0.72, 0.26), 10, 5, T.Euler((0, math.radians(2), 0)).to_matrix())
        T.add_part(v, f, 'tongue', {'jaw': 1}, lambda i, co: (lambda k: (k, k * 0.95, k * 0.95))(lerp(0.75, 1.0, smooth01(12.5, 16.5, co.x))))

    def tooth(a, b, r, w, sides=5, blunt=0.25):
        pts = [Vector(a), Vector(a).lerp(Vector(b), 0.55), Vector(b)]
        v, f, ts = T.sweep(pts, lambda t: r * ((1 - t) ** 0.8 * (1 - blunt) + blunt * (1 - t * t)) + 0.02, sides)
        T.add_part(v, f, 'tooth', w, lambda i, co, ts=ts: (lambda k: (k, k * 0.97, k * 0.9))(lerp(0.66, 1.0, smooth01(0.0, 0.6, ts[i]))))

    def teeth():
        J = {'jaw': 1}
        for sy in (1, -1):
            # the tusks: lower canines curving up outside the upper lip
            pts = T.catmull([(15.3, 0.95 * sy, 8.8), (15.7, 1.55 * sy, 9.3), (16.05, 1.95 * sy, 10.15),
                             (16.25, 2.02 * sy, 11.1)], 3)
            v, f, ts = T.sweep(pts, lambda t: 0.4 * (1 - t) ** 0.7 + 0.05, 7)
            T.add_part(v, f, 'tooth', J,
                       lambda i, co, ts=ts: (lambda k: (k, k * 0.96, k * 0.86))(lerp(0.55, 1.0, smooth01(0.15, 0.5, ts[i]))
                                                                               * lerp(1.0, 0.86, smooth01(0.8, 1.0, ts[i]))))
            tooth((14.9, 1.0 * sy, 9.5), (15.0, 1.02 * sy, 8.7), 0.25, HEAD, 5, 0.1)             # upper canine
            for k in range(4):                                                                 # cheek teeth
                x = 12.5 + k * 0.72
                tooth((x, 1.05 * sy, 9.55), (x + 0.05, 1.05 * sy, 9.12), 0.24, HEAD, 4, 0.7)
                tooth((x + 0.36, 0.92 * sy, 9.12), (x + 0.4, 0.92 * sy, 9.52), 0.22, J, 4, 0.7)
        for k in range(6):                                                                     # incisors
            y = (k - 2.5) * 0.26
            xo = -0.12 * abs(k - 2.5)
            tooth((16.85 + xo, y, 9.55), (16.9 + xo, y, 9.15), 0.14, HEAD, 4, 0.6)
            tooth((16.62 + xo, y, 9.1), (16.66 + xo, y, 9.46), 0.13, J, 4, 0.6)

    def beard():
        """A beard under the chin, on the jaw."""
        for (x, y, L, W) in ((15.6, 0.0, 3.0, 1.35), (14.6, 0.5, 3.6, 1.4), (14.6, -0.5, 3.6, 1.4),
                             (13.3, 0.8, 3.9, 1.5), (13.3, -0.8, 3.9, 1.5), (12.2, 0.0, 4.2, 1.7)):
            T.clump(V(x, y, 8.35), V(-0.3, y * 0.25, -1), L, W, (BACK * 0.8 + GRAV * 0.4).normalized(),
                    jaw_w(V(x, y, 8.3)), shade=0.84, curl=0.3, nrm=V(1, 0, 0), thick=0.75)

    def snout_jaw():
        """Everything of the default muzzle that is not skull: the lower jaw with tusks, teeth and tongue, the nose
        leather, the beard."""
        lower_jaw()
        teeth()
        nose()
        beard()

    def default_head():
        skull()
        snout_jaw()
        eyes = []
        for sy in (1, -1):
            E = V(BODY.EYE[0], BODY.EYE[1] * sy, BODY.EYE[2])
            eyes.append(E)
            real_eye(E, sy)
            real_brow(E, sy)
        ears()
        crown_tuft()
        cheek_ruffs()
        return eyes

    G.update(eye_centre=eye_centre, eye=eye, brow=brow, skull=skull, ears=ears, crown_tuft=crown_tuft,
             cheek_ruffs=cheek_ruffs, snout_jaw=snout_jaw, real_eye=real_eye, default_head=default_head)
