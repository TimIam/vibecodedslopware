"""Round 3 scatter props for Aisle of the Damned: animals, farm and road dressing, the Rootlands bone landmarks,
ruins, the isles, the cold road, the parking-lot industrial set and the Sporewood pods. Called from
environment.py (register), which supplies the palette and shared parts. Everything goes into the env_props
atlas, one object per prop: Z up, front is -Y, origin on the ground at the centre of the footprint, metres.

Static set dressing: no rigs. Animals are modelled nose toward +X and turned to face -Y (beast()).
"""
import math, random
import bmesh
from mathutils import Vector
from envkit import srgb, lin


def register(prop, E):
    globals().update({k: v for k, v in vars(E).items() if not k.startswith('__')})
    tau = math.tau
    BONE, BONE2, BONE_L = '#ece2c8', '#cdbb92', '#f8f2e0'
    HIDE, HIDE2, ROPE, CUT = '#b8946a', '#a07c54', '#a8875a', '#d8b888'
    HOOF, EYE = '#1e1a18', '#141210'

    # ------------------------------------------------------------ toolkit
    def paintf(m, faces, color, z0, z1, grad=(0.78, 1.08), jit=None, top=None, mat=None):
        """Model._paint for a chosen set of faces, shaded against a z range that belongs to the whole part."""
        span = max(1e-6, z1 - z0)
        base = srgb(color)
        topc = srgb(top) if top is not None else None
        jit = m.jit if jit is None else jit
        mi = m._mat_index(mat)
        for f in faces:
            f.normal_update()
            f.material_index = mi
            j = 1 + (m.rnd.random() * 2 - 1) * jit
            nz = f.normal.z
            for l in f.loops:
                t = min(1.0, max(0.0, (l.vert.co.z - z0) / span))
                k = (grad[0] + (grad[1] - grad[0]) * t) * (1 + 0.10 * nz) * j
                c = base if topc is None else tuple(base[i] + (topc[i] - base[i]) * t for i in range(3))
                w = 0.05 * nz
                c = (c[0] * k * (1 + w), c[1] * k, c[2] * k * (1 - w))
                l[m.col] = (*lin(tuple(max(0.0, min(1.0, v)) for v in c)), 1.0)

    def _pk(kw):
        return {k: kw[k] for k in ('grad', 'jit', 'top', 'mat') if k in kw}

    def solid(m, pts, faces, color, **kw):
        """A mesh from points and faces whose winding is fixed up afterwards (outward normals)."""
        vs = [m.bm.verts.new(m.stack[-1] @ Vector(p)) for p in pts]
        fs = [m.bm.faces.new([vs[i] for i in f]) for f in faces]
        bmesh.ops.recalc_face_normals(m.bm, faces=fs)
        m._paint(vs, color, **kw)
        return vs, fs

    def recolor(m, vs, pred, color, **kw):
        """Repaint the faces of a part whose centre (in the current local frame) passes pred."""
        faces = set(f for v in vs for f in v.link_faces)
        zs = [v.co.z for v in vs]
        inv = m.stack[-1].inverted()
        paintf(m, [f for f in faces if pred(inv @ f.calc_center_median())], color, min(zs), max(zs), **kw)

    def _pair(r):
        return (r[0], r[1]) if isinstance(r, (tuple, list)) else (r, r)

    def spline(ctrl, n):
        P = [Vector(p) for p in ctrl]
        Q = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
        segs = len(P) - 1
        out = []
        for i in range(n):
            u = i / (n - 1) * segs
            k = min(int(u), segs - 1)
            t = u - k
            p0, p1, p2, p3 = Q[k], Q[k + 1], Q[k + 2], Q[k + 3]
            out.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
        return out

    def resample(vals, n):
        vals = [_pair(v) for v in vals]
        segs = len(vals) - 1
        out = []
        for i in range(n):
            u = i / (n - 1) * segs
            k = min(int(u), segs - 1)
            t = u - k
            out.append(tuple(vals[k][c] + (vals[k + 1][c] - vals[k][c]) * t for c in (0, 1)))
        return out

    def tube(m, pts, radii, color, seg=6, n=None, ref=None, caps=True, color2=None, segcolor=None, cap0=None, cap1=None, **kw):
        """A tube swept along a path. radii: one per point, a number or (ra, rb) for an oval; a radius of 0 closes
        to a point. ref fixes the ring frame: ra runs along ref x tangent, rb along the third axis (for a path in
        the XZ plane with ref = Y that is: ra in the plane, rb sideways). n resamples the path as a smooth curve."""
        if not isinstance(radii, list):
            radii = [radii] * len(pts)
        if n:
            P, R = spline(pts, n), resample(radii, n)
        else:
            P, R = [Vector(p) for p in pts], [_pair(r) for r in radii]
        cnt = len(P)
        if ref is None:
            d = P[-1] - P[0]
            ref = (0, 1, 0) if d.length < 1e-6 or abs(d.normalized().z) > 0.9 else (0, 0, 1)
        ref = Vector(ref)
        verts, rings, prev = [], [], None
        for i, p in enumerate(P):
            t = (P[min(i + 1, cnt - 1)] - P[max(i - 1, 0)]).normalized()
            nn = ref.cross(t)
            if nn.length < 1e-3:
                nn = prev if prev is not None else Vector((1, 0, 0)).cross(t)
            nn = nn.normalized()
            prev = nn
            bb = t.cross(nn)
            ra, rb = R[i]
            if ra < 1e-6 and rb < 1e-6:
                rings.append([len(verts)])
                verts.append(p)
            else:
                rings.append(list(range(len(verts), len(verts) + seg)))
                for j in range(seg):
                    a = tau * j / seg
                    verts.append(p + nn * (ra * math.cos(a)) + bb * (rb * math.sin(a)))
        faces, rows = [], []
        for i in range(cnt - 1):
            A, B, row = rings[i], rings[i + 1], []
            for j in range(seg):
                j2 = (j + 1) % seg
                if len(A) > 1 and len(B) > 1:
                    f = (A[j], A[j2], B[j2], B[j])
                elif len(A) > 1:
                    f = (A[j], A[j2], B[0])
                elif len(B) > 1:
                    f = (A[0], B[j2], B[j])
                else:
                    continue
                row.append(len(faces))
                faces.append(f)
            rows.append(row)
        c0 = c1 = None
        if caps:
            if len(rings[0]) > 1:
                c0 = len(faces)
                faces.append(tuple(rings[0][::-1]))
            if len(rings[-1]) > 1:
                c1 = len(faces)
                faces.append(tuple(rings[-1]))
        vs, fs = solid(m, verts, faces, color, **kw)
        if color2 is not None or segcolor or cap0 or cap1:
            zs = [v.co.z for v in vs]
            z0, z1 = min(zs), max(zs)
            pk = _pk(kw)
            for i, row in enumerate(rows):
                t = i / max(1, cnt - 2)
                c = segcolor(i, t) if segcolor else (mix(color, color2, t) if color2 is not None else None)
                if c is not None:
                    paintf(m, [fs[k] for k in row], c, z0, z1, **pk)
            if cap0 and c0 is not None:
                paintf(m, [fs[c0]], cap0, z0, z1, **pk)
            if cap1 and c1 is not None:
                paintf(m, [fs[c1]], cap1, z0, z1, **pk)
        return vs

    def lathe(m, prof, loc, color, seg=8, rot=None, sx=1.0, sy=1.0, caps=True, closed=False, rowcolor=None, phase=0.0, scale=1.0, **kw):
        """A surface of revolution about local Z from a profile of (radius, z); radius 0 closes to a point.
        closed joins the last ring back to the first (a ring / tyre). rowcolor(i) -> colour or (colour, mat)."""
        with m.at(loc, rot=rot, scale=scale):
            pts, rings = [], []
            for r, z in prof:
                if r < 1e-6:
                    rings.append([len(pts)])
                    pts.append((0, 0, z))
                else:
                    rings.append(list(range(len(pts), len(pts) + seg)))
                    for j in range(seg):
                        a = tau * j / seg + phase
                        pts.append((math.cos(a) * r * sx, math.sin(a) * r * sy, z))
            faces, rows = [], []
            pairs = [(rings[i], rings[i + 1]) for i in range(len(rings) - 1)] + ([(rings[-1], rings[0])] if closed else [])
            for A, B in pairs:
                row = []
                for j in range(seg):
                    j2 = (j + 1) % seg
                    if len(A) > 1 and len(B) > 1:
                        f = (A[j], A[j2], B[j2], B[j])
                    elif len(A) > 1:
                        f = (A[j], A[j2], B[0])
                    elif len(B) > 1:
                        f = (A[0], B[j2], B[j])
                    else:
                        continue
                    row.append(len(faces))
                    faces.append(f)
                rows.append(row)
            if caps and not closed:
                if len(rings[0]) > 1:
                    faces.append(tuple(rings[0][::-1]))
                if len(rings[-1]) > 1:
                    faces.append(tuple(rings[-1]))
            vs, fs = solid(m, pts, faces, color, **kw)
            if rowcolor:
                zs = [v.co.z for v in vs]
                pk = _pk(kw)
                for i, row in enumerate(rows):
                    c = rowcolor(i)
                    if c is None:
                        continue
                    if isinstance(c, tuple) and isinstance(c[0], str) and len(c) == 2:
                        pk2 = dict(pk)
                        pk2['mat'] = c[1]
                        paintf(m, [fs[k] for k in row], c[0], min(zs), max(zs), **pk2)
                    else:
                        paintf(m, [fs[k] for k in row], c, min(zs), max(zs), **pk)
        return vs

    def ribbon(m, pts, w, color, side=None, **kw):
        """A flat double-sided strip along a polyline; side is the direction of its width."""
        P = [Vector(p) for p in pts]
        out, faces = [], []
        for i, p in enumerate(P):
            if side is None:
                t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
                s = t.cross(Vector((0, 0, 1)))
                s = s.normalized() if s.length > 1e-3 else Vector((1, 0, 0))
            else:
                s = Vector(side).normalized()
            out += [p - s * (w / 2), p + s * (w / 2)]
        for i in range(len(P) - 1):
            faces.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))
        kw.setdefault('mat', 'env_ds')
        return m.mesh(out, faces, color, **kw)

    def chunk(m, R, s, loc, color, **kw):
        kw.setdefault('jit', 0.08)
        m.box((s * R.uniform(0.85, 1.3), s * R.uniform(0.7, 1.1), s * R.uniform(0.55, 0.9)), loc, color,
              rot=(R.uniform(-25, 25), R.uniform(-25, 25), R.uniform(0, 90)), taper=R.uniform(0.55, 0.85), **kw)

    def lcrate(m, x, y, z, s, rz=0.0, color=WOOD):
        with m.at((x, y, z), rz=rz):
            t = s * 0.11
            m.box((s, s, s), (0, 0, s / 2), color, jit=0.06, grad=(0.78, 1.05))
            m.box((s + 0.025, s + 0.025, t), (0, 0, s - t / 2), lighten(color, 0.8), jit=0.03)
            m.box((s + 0.025, s + 0.025, t), (0, 0, t / 2), lighten(color, 0.68), jit=0.03)

    def wheel(m, R, color=WOOD_D, hub=IRON2, w=0.09):
        """A cart wheel on local Z, centred on the origin: rim, three cross spokes, hub."""
        m.cyl(R, w, (0, 0, 0), color, seg=10, caps=False, mat='env_ds', jit=0.06, grad=(0.9, 1.05))
        lathe(m, [(R - 0.09, 0), (R, 0)], (0, 0, 0), lighten(color, 1.15), seg=10, caps=False, mat='env_ds', jit=0.06, grad=(0.9, 1.05))
        for k in range(3):
            a = math.radians(k * 60 + 15)
            dx, dy = math.cos(a) * (R - 0.04), math.sin(a) * (R - 0.04)
            ribbon(m, [(-dx, -dy, 0), (dx, dy, 0)], 0.06, lighten(color, 1.1), side=(-dy, dx, 0), jit=0.05, grad=(0.9, 1.05))
        m.cyl(0.085, w + 0.07, (0, 0, 0), hub, seg=6, jit=0.02)

    def beast(m, s=1.0):
        return m.at((0, 0, 0), rz=-90, scale=s)

    def leg(m, x, y, h, rb, rt, color, hoof, hh=0.06, seg=5):
        m.cyl(rb, h - hh, (x, y, hh + (h - hh) / 2), color, r2=rt, seg=seg, grad=(0.72, 1.0), jit=0.04)
        m.cyl(rb * 1.25, hh, (x, y, hh / 2), hoof, r2=rb * 1.1, seg=seg, jit=0.02)

    # ------------------------------------------------------------ animals
    @prop('sheep')
    def _(m):
        wool, wool2, face = '#e6dfcc', '#fffaf0', '#3a3230'
        with beast(m, 0.9):
            m.blob(0.33, (-0.04, 0, 0.48), wool, scale=(1.2, 0.86, 0.8), sub=2, amp=0.1, freq=1.5, top=wool2, grad=(0.66, 1.06), jit=0.04)
            for x, y, z, r in ((-0.27, 0, 0.56, 0.19), (0.2, 0, 0.59, 0.19), (-0.02, 0.17, 0.53, 0.17), (-0.02, -0.17, 0.53, 0.17)):
                m.blob(r, (x, y, z), wool, sub=1, amp=0.12, top=wool2, grad=(0.75, 1.06), jit=0.04)
            tube(m, [(0.27, 0, 0.61), (0.4, 0, 0.62), (0.48, 0, 0.585), (0.535, 0, 0.54)], [(0.09, 0.085), (0.098, 0.088), (0.082, 0.072), (0.055, 0.056)],
                 face, seg=6, ref=(0, 1, 0), grad=(0.8, 1.2), jit=0.04)
            m.blob(0.115, (0.33, 0, 0.71), wool2, sub=1, amp=0.1, jit=0.03, grad=(0.85, 1.05))
            for s in (-1, 1):
                m.cone(0.035, 0.15, (0.37, s * 0.135, 0.63), face, seg=4, rot=(-s * 105, 0, 0))
                for x in (-0.22, 0.2):
                    leg(m, x, s * 0.11, 0.36, 0.026, 0.042, face, HOOF)
            m.blob(0.07, (-0.44, 0, 0.5), wool, sub=1, amp=0.1)

    @prop('cow')
    def _(m):
        hide, hide2, spot, pink = '#ece5d6', '#fffdf4', '#3a2c26', '#e8a898'
        with beast(m, 0.9):
            body = tube(m, [(-0.92, 0, 1.0), (-0.72, 0, 0.98), (-0.3, 0, 0.92), (0.2, 0, 0.93), (0.55, 0, 1.0), (0.78, 0, 1.0)],
                        [(0.17, 0.17), (0.38, 0.4), (0.44, 0.46), (0.43, 0.45), (0.39, 0.39), (0.25, 0.22)], hide, seg=10, n=8, ref=(0, 1, 0),
                        top=hide2, grad=(0.68, 1.05), jit=0.03)
            spots = (((-0.5, 0.36, 1.2), 0.3), ((0.28, -0.36, 1.15), 0.32), ((0.05, 0.45, 0.8), 0.22), ((-0.8, -0.25, 1.0), 0.26),
                     ((0.62, 0.26, 1.25), 0.2), ((-0.25, -0.45, 0.74), 0.2))
            recolor(m, body, lambda c: any((c - Vector(p)).length < r for p, r in spots), spot, grad=(0.8, 1.25), jit=0.05)
            tube(m, [(0.6, 0, 1.1), (0.9, 0, 0.9), (1.08, 0, 0.62)], [(0.25, 0.17), (0.19, 0.14), (0.15, 0.125)], hide, seg=8, ref=(0, 1, 0),
                 grad=(0.75, 1.05), jit=0.03)
            tube(m, [(1.03, 0, 0.7), (1.14, 0, 0.44), (1.21, 0, 0.24), (1.24, 0, 0.13)], [(0.13, 0.135), (0.125, 0.125), (0.1, 0.1), (0.085, 0.09)],
                 hide, seg=6, ref=(0, 1, 0), segcolor=lambda i, t: pink if i == 2 else (spot if i == 0 else None), grad=(0.85, 1.1), jit=0.03)
            for s in (-1, 1):
                m.cone(0.055, 0.2, (0.99, s * 0.2, 0.7), spot, seg=4, rot=(-s * 112, 0, 0))
                m.cone(0.034, 0.16, (0.97, s * 0.1, 0.85), BONE, seg=4, rot=(-s * 28, 0, 0))
                m.box((0.035, 0.02, 0.035), (1.12, s * 0.125, 0.5), EYE, jit=0)
                for x in (-0.6, 0.5):
                    leg(m, x, s * 0.23, 0.7, 0.062, 0.105, hide, '#2a2420', hh=0.08, seg=6)
            m.blob(0.14, (-0.36, 0, 0.5), pink, scale=(1.2, 1, 0.8), sub=1, amp=0.05)
            m.cyl(0.02, 0.62, (-0.99, 0, 0.78), hide, seg=4, rot=(0, 8, 0))
            m.blob(0.055, (-1.03, 0, 0.45), spot, scale=(1, 1, 1.8), sub=1, amp=0.1)

    @prop('chicken')
    def _(m):
        body, body2, wing, tail, red, yel = '#c0703a', '#eaa860', '#9a5630', '#34403a', '#d8382c', '#f0b83a'
        with beast(m, 0.9):
            tube(m, [(-0.13, 0, 0.2), (-0.07, 0, 0.165), (0.02, 0, 0.16), (0.08, 0, 0.2), (0.105, 0, 0.27)],
                 [(0.03, 0.035), (0.075, 0.07), (0.088, 0.082), (0.068, 0.062), (0.04, 0.04)], body, seg=6, n=7, ref=(0, 1, 0),
                 top=body2, grad=(0.72, 1.08), jit=0.04)
            m.blob(0.046, (0.118, 0, 0.315), body2, scale=(1.1, 0.95, 1.0), sub=1, amp=0.03, jit=0.03)
            for x, h in ((0.1, 0.03), (0.122, 0.042), (0.144, 0.03)):
                m.box((0.022, 0.014, h), (x, 0, 0.35 + h / 2), red, jit=0.03)
            tube(m, [(0.155, 0, 0.318), (0.205, 0, 0.3)], [0.017, 0.0], yel, seg=4)
            m.box((0.014, 0.02, 0.035), (0.152, 0, 0.275), red, jit=0)
            for s in (-1, 1):
                m.box((0.012, 0.01, 0.012), (0.138, s * 0.04, 0.325), EYE, jit=0)
                m.blob(0.07, (-0.01, s * 0.075, 0.19), wing, scale=(1.25, 0.3, 0.8), sub=1, amp=0.05, jit=0.05)
                m.cyl(0.008, 0.1, (0.02, s * 0.035, 0.05), yel, seg=4)
                m.box((0.07, 0.04, 0.012), (0.04, s * 0.035, 0.006), yel, jit=0)
            for ry, L, w in ((138, 0.14, 0.75), (116, 0.13, 0.6)):
                with m.at((-0.1, 0, 0.215), rot=(0, ry, 0), scale=(1, w, 1)):
                    m.cone(0.07, L, (0, 0, -L / 2), tail, seg=5, top='#6a7a62', jit=0.06)

    @prop('ox')
    def _(m):
        fur, fur2, dark = '#6a4a34', '#9a7650', '#3a2a22'
        with beast(m, 0.9):
            tube(m, [(-1.05, 0, 0.98), (-0.85, 0, 1.0), (-0.35, 0, 1.02), (0.2, 0, 1.14), (0.62, 0, 1.12), (0.88, 0, 0.98)],
                 [(0.2, 0.18), (0.42, 0.4), (0.47, 0.45), (0.6, 0.5), (0.52, 0.44), (0.3, 0.3)], fur, seg=8, n=8, ref=(0, 1, 0),
                 top=fur2, grad=(0.6, 1.05), jit=0.06)
            m.blob(0.44, (0.26, 0, 1.4), mix(fur, fur2, 0.55), scale=(1.3, 1.12, 0.72), sub=2, amp=0.16, freq=1.4, top=fur2, grad=(0.8, 1.08), jit=0.07)
            for s in (-1, 1):
                for k in range(8):
                    x0 = -0.86 + k * 0.2
                    zt, zb = 0.9 + 0.1 * k / 7, 0.4 - 0.09 * (k % 2) + 0.06 * k / 7
                    m.mesh([(x0, s * 0.37, zt), (x0 + 0.25, s * 0.37, zt), (x0 + 0.15, s * 0.45, zb)], [(0, 1, 2)], dark, top=fur, mat='env_ds',
                           grad=(0.8, 1.05), jit=0.08)
            m.cone(0.17, 0.5, (0.82, 0, 0.55), dark, seg=5, rot=(180, 0, 0), jit=0.06)                     # the beard
            tube(m, [(0.82, 0, 0.96), (1.08, 0, 0.82), (1.3, 0, 0.64), (1.42, 0, 0.5)], [(0.27, 0.25), (0.25, 0.25), (0.18, 0.18), (0.12, 0.14)],
                 dark, seg=6, ref=(0, 1, 0), grad=(0.75, 1.2), jit=0.05)
            m.blob(0.21, (1.0, 0, 1.04), fur2, sub=1, amp=0.15, scale=(1, 1.1, 0.9), jit=0.06)
            m.box((0.08, 0.17, 0.09), (1.45, 0, 0.48), '#8a6a5a', jit=0.03)
            for s in (-1, 1):
                tube(m, [(1.02, s * 0.2, 0.98), (1.05, s * 0.52, 0.92), (1.2, s * 0.74, 1.0), (1.4, s * 0.72, 1.26), (1.5, s * 0.56, 1.52)],
                     [0.09, 0.085, 0.07, 0.05, 0.0], BONE, seg=5, n=6, ref=(1, 0, 0), color2='#7a6a4e', grad=(0.9, 1.08), jit=0.03)
                tube(m, [(1.3, s * 0.12, 0.6), (1.38, s * 0.17, 0.82)], [0.04, 0.0], BONE_L, seg=4)
                m.box((0.04, 0.02, 0.04), (1.16, s * 0.215, 0.86), '#e8b040', jit=0)
                m.cone(0.06, 0.2, (0.96, s * 0.3, 0.86), fur, seg=4, rot=(-s * 100, 0, 0))
                for x in (-0.66, 0.5):
                    leg(m, x, s * 0.26, 0.7, 0.085, 0.135, dark, HOOF, hh=0.1, seg=6)
            m.cyl(0.03, 0.5, (-1.13, 0, 0.82), fur, seg=4, rot=(0, 10, 0))
            m.blob(0.08, (-1.17, 0, 0.55), dark, scale=(1, 1, 1.6), sub=1, amp=0.1)

    @prop('crab')
    def _(m):
        with m.at((0, 0, 0), scale=0.75):
            sh, sh2, lg, dk = '#d8502a', '#f58a4a', '#c8451f', '#8a2a14'
            lathe(m, [(0, 0.07), (0.13, 0.065), (0.2, 0.09), (0.2, 0.125), (0.14, 0.17), (0, 0.19)], (0, 0, 0), sh, seg=8, sx=1.25, sy=0.82,
                  top=sh2, grad=(0.7, 1.1), jit=0.05, rowcolor=lambda i: '#f2d8b0' if i == 0 else None)
            for s in (-1, 1):
                for k in range(4):
                    a = math.radians((k - 1.5) * 26 + 10)
                    dx, dy = s * math.cos(a), math.sin(a)
                    b = Vector((dx * 0.22, dy * 0.14, 0.11))
                    tube(m, [b, b + Vector((dx * 0.11, dy * 0.11, 0.1)), b + Vector((dx * 0.23, dy * 0.23, -0.11))], [0.024, 0.022, 0.0], lg, seg=4,
                         ref=(-dy, dx, 0), grad=(0.75, 1.1), jit=0.05)
                el, cl = Vector((s * 0.29, -0.2, 0.15)), Vector((s * 0.24, -0.29, 0.25))
                tube(m, [(s * 0.17, -0.1, 0.12), el, cl], [0.032, 0.035, 0.04], lg, seg=5, grad=(0.8, 1.1))
                m.blob(0.075, cl + Vector((-s * 0.01, -0.03, 0.03)), sh2, scale=(0.8, 1.15, 0.95), sub=1, amp=0.05, jit=0.04)
                tip = cl + Vector((-s * 0.06, -0.15, 0.1))
                tube(m, [cl + Vector((0, -0.06, 0.07)), tip], [0.036, 0.0], sh, seg=4)
                tube(m, [cl + Vector((-s * 0.02, -0.07, 0.0)), tip + Vector((0, 0, -0.04))], [0.028, 0.0], dk, seg=4)
                m.cyl(0.012, 0.07, (s * 0.07, -0.13, 0.2), sh, seg=4)
                m.blob(0.026, (s * 0.07, -0.13, 0.245), EYE, sub=1, amp=0)

    @prop('gull')
    def _(m):
        white, grey, black, yel = '#f6f4ee', '#8a96a2', '#26262a', '#f2b830'
        with beast(m):
            body = tube(m, [(-0.17, 0, 0.2), (-0.09, 0, 0.185), (0.0, 0, 0.18), (0.075, 0, 0.2), (0.115, 0, 0.27), (0.128, 0, 0.32)],
                        [(0.012, 0.03), (0.055, 0.06), (0.075, 0.075), (0.07, 0.068), (0.045, 0.045), (0.04, 0.04)], white, seg=6, n=7,
                        ref=(0, 1, 0), grad=(0.8, 1.05), jit=0.02)
            recolor(m, body, lambda c: c.z > 0.225 and c.x < 0.06, grey, grad=(0.9, 1.1), jit=0.03)
            m.blob(0.045, (0.14, 0, 0.355), white, scale=(1.15, 0.95, 0.95), sub=1, amp=0.02, jit=0.02, grad=(0.88, 1.05))
            tube(m, [(0.175, 0, 0.352), (0.25, 0, 0.332)], [0.017, 0.0], yel, seg=4)
            for s in (-1, 1):
                m.box((0.011, 0.01, 0.011), (0.157, s * 0.037, 0.365), EYE, jit=0)
                tube(m, [(0.07, s * 0.07, 0.245), (-0.05, s * 0.078, 0.225), (-0.17, s * 0.05, 0.208), (-0.25, s * 0.018, 0.205)],
                     [(0.035, 0.012), (0.05, 0.014), (0.03, 0.01), (0.0, 0.0)], grey, seg=4, ref=(0, 1, 0),
                     segcolor=lambda i, t: black if i == 2 else None, grad=(0.9, 1.08), jit=0.03)
                m.cyl(0.007, 0.1, (0.01, s * 0.03, 0.06), '#e8a03a', seg=4)
                m.mesh([(0.0, s * 0.03, 0.006), (0.075, s * 0.03 - 0.032, 0.006), (0.075, s * 0.03 + 0.032, 0.006)], [(0, 1, 2)], '#e8a03a', mat='env_ds', jit=0)

    @prop('snail')
    def _(m):
        skin, skin2, teal, violet = '#bfae7c', '#e8dcb0', '#2f9a98', '#8a5ad0'
        with beast(m, 0.85):
            tube(m, [(-0.38, 0, 0.03), (-0.25, 0, 0.055), (-0.05, 0, 0.07), (0.15, 0, 0.075), (0.27, 0, 0.13), (0.33, 0, 0.23), (0.35, 0, 0.3)],
                 [(0.012, 0.02), (0.045, 0.085), (0.065, 0.11), (0.065, 0.1), (0.06, 0.075), (0.055, 0.06), (0.05, 0.055)], skin, seg=6,
                 ref=(0, 1, 0), top=skin2, grad=(0.7, 1.08), jit=0.04)
            m.blob(0.06, (0.355, 0, 0.31), skin2, sub=1, amp=0.03, jit=0.03, grad=(0.85, 1.05))
            for s in (-1, 1):
                tip = Vector((0.43, s * 0.075, 0.5))
                tube(m, [(0.365, s * 0.03, 0.34), tip], [0.013, 0.009], skin2, seg=4)
                m.blob(0.024, tip, EYE, sub=1, amp=0)
                tube(m, [(0.39, s * 0.025, 0.29), (0.46, s * 0.045, 0.27)], [0.011, 0.0], skin2, seg=3)
            # the shell: a spiral tube in the XZ plane, teal at the lip going violet toward the middle
            n, turns = 25, 2.7
            path, rad = [], []
            for i in range(n):
                th = tau * turns * i / (n - 1)
                R = 0.215 * math.exp(-0.085 * th)
                phi = math.radians(-50) + th
                path.append(Vector((math.cos(phi) * R, 0, math.sin(phi) * R)))
                rad.append((R * 0.23 + 0.006, 0.16 - R * 0.25))
            with m.at((-0.07, 0.01, 0.365), rot=(12, 0, 18)):                         # it sits a little askew, so the coil shows from in front too
                tube(m, path, rad, teal, seg=6, ref=(0, 1, 0), grad=(0.72, 1.12), jit=0.04,
                     segcolor=lambda i, t: lighten(mix(teal, violet, min(1.0, t * 1.5)), 0.8 if i % 3 == 2 else 1.06))

    # ------------------------------------------------------------ farm and road
    @prop('trough')
    def _(m):
        L, W = 1.8, 0.62
        for sx in (-1, 1):
            m.box((0.1, W + 0.18, 0.64), (sx * (L / 2 - 0.13), 0, 0.32), WOOD_D, jit=0.05, grad=(0.68, 1.02))
            for sy in (-1, 1):
                m.box((0.05, 0.02, 0.42), (sx * 0.42, sy * (W / 2 + 0.005), 0.4), IRON, rot=(-sy * 14, 0, 0), jit=0)
        m.box((L, W - 0.2, 0.07), (0, 0, 0.2), WOOD, jit=0.05)
        for sy in (-1, 1):
            m.box((L, 0.06, 0.2), (0, sy * (W / 2 - 0.09), 0.3), WOOD, rot=(-sy * 14, 0, 0), jit=0.07)
            m.box((L, 0.06, 0.2), (0, sy * (W / 2 - 0.04), 0.49), WOOD2, rot=(-sy * 14, 0, 0), jit=0.07)
        x, y = L / 2 - 0.18, W / 2 - 0.07
        m.poly([(-x, -y, 0.5), (x, -y, 0.5), (x, y, 0.5), (-x, y, 0.5)], '#3f7fa0', mat='water', jit=0)
        lathe(m, [(0, 0), (0.12, 0), (0.155, 0.27), (0.135, 0.27), (0.125, 0.2), (0, 0.2)], (0.5, -0.62, 0), WOOD2, seg=8, jit=0.07,
              rowcolor=lambda i: '#2a3a44' if i == 4 else (IRON2 if i == 2 else None))
        tube(m, [(0.35, -0.62, 0.26), (0.4, -0.62, 0.4), (0.5, -0.62, 0.45), (0.6, -0.62, 0.4), (0.65, -0.62, 0.26)], 0.012, IRON, seg=3, ref=(0, 1, 0), caps=False)

    @prop('woodpile')
    def _(m):
        R = random.Random(11)

        def logp(x, z, r, L, y, seg, roll):
            pts = [(x + math.cos(tau * j / seg + roll) * r, y + e * L / 2, z + math.sin(tau * j / seg + roll) * r) for e in (-1, 1) for j in range(seg)]
            faces = [(j, (j + 1) % seg, seg + (j + 1) % seg, seg + j) for j in range(seg)] + [tuple(range(seg))[::-1], tuple(range(seg, 2 * seg))]
            vs, fs = solid(m, pts, faces, BARK, jit=0.09, grad=(0.8, 1.05))
            cutf = fs[seg:] + (fs[1:seg] if seg == 3 else [])                         # split wedges show pale wood on two sides
            paintf(m, cutf, CUT, z - r, z + r, grad=(0.82, 1.1), jit=0.09)

        with m.at((-0.3, 0.1, 0)):
            for sx in (-1, 1):
                m.box((0.1, 0.1, 1.78), (sx * 0.86, 0.3, 0.89), WOOD_D, jit=0.05)
                m.box((0.1, 0.1, 1.42), (sx * 0.86, -0.3, 0.71), WOOD_D, jit=0.05)
            for i in range(4):
                m.box((0.5, 1.28, 0.045), (-0.78 + i * 0.52, -0.06, 1.57 + (i % 2) * 0.012), WOOD2 if i % 2 else WOOD, rot=(30.3, 0, 0), jit=0.07)
            r = 0.115
            for row, cnt in enumerate((6, 5, 6, 5, 4)):
                for i in range(cnt):
                    x = (i - (cnt - 1) / 2) * (r * 2 + 0.012) + R.uniform(-0.01, 0.01)
                    seg = R.choice((3, 4, 6, 6, 5))
                    logp(x, r + row * r * 1.76, r * R.uniform(0.9, 1.04) * (1.12 if seg == 3 else 1.0), R.uniform(0.56, 0.68), R.uniform(-0.04, 0.04), seg, R.uniform(0, tau))
            m.cyl(0.24, 0.42, (1.36, -0.1, 0.21), BARK, r2=0.22, seg=8, jit=0.06, grad=(0.65, 0.95))            # the chopping block
            m.cyl(0.2, 0.02, (1.36, -0.1, 0.425), CUT, seg=8, jit=0.05)
            m.box((0.04, 0.04, 0.6), (1.45, -0.14, 0.78), WOOD2, rot=(0, 28, 0), jit=0.03)
            m.box((0.2, 0.035, 0.13), (1.34, -0.14, 0.51), IRON2, rot=(0, 28, 0), jit=0.02)
            for x, y, rz in ((1.2, -0.62, 20), (1.5, -0.55, -35), (0.95, -0.5, 80)):
                with m.at((x, y, 0), rz=rz):
                    logp(0, 0.09, 0.12, 0.55, 0, 3, R.uniform(0, tau))

    @prop('beehive')
    def _(m):
        m.box((1.75, 0.6, 0.06), (0, 0, 0.5), WOOD2, jit=0.06)
        for sx in (-1, 1):
            for sy in (-1, 1):
                m.box((0.08, 0.08, 0.47), (sx * 0.78, sy * 0.22, 0.235), WOOD_D, jit=0.05)
        m.box((1.56, 0.05, 0.08), (0, 0.22, 0.2), WOOD_D, jit=0.05)
        for x, s in ((-0.56, 0.95), (0.0, 1.15), (0.56, 1.0)):
            lathe(m, [(0.21, 0), (0.225, 0.09), (0.205, 0.18), (0.165, 0.26), (0.095, 0.33), (0, 0.365)], (x, 0.02, 0.53), THATCH, seg=8, scale=s,
                  top='#e2c878', grad=(0.72, 1.08), jit=0.06, rowcolor=lambda i: '#a08238' if i % 2 else None)
            m.box((0.085, 0.04, 0.06), (x, 0.02 - 0.215 * s, 0.53 + 0.045 * s), '#2a2018', jit=0)
        for x, y, z in ((-0.3, -0.3, 0.9), (0.25, -0.34, 1.02), (0.36, -0.2, 0.74)):
            m.box((0.035, 0.025, 0.025), (x, y, z), '#f2c040', jit=0)

    @prop('wheat_sheaf')
    def _(m):
        for k in range(4):
            a = tau * k / 4 + 0.5
            with m.at((0, 0, 0), rz=math.degrees(a)):
                with m.at((0.33, 0, 0), rot=(0, -16, k * 37)):
                    lathe(m, [(0.16, 0), (0.125, 0.35), (0.085, 0.62), (0.13, 0.85), (0.215, 1.08), (0.0, 0.98)], (0, 0, 0), '#c2a048', seg=6,
                          top='#f0d67e', grad=(0.7, 1.08), jit=0.08)
                    m.cyl(0.095, 0.05, (0, 0, 0.62), '#8a6a3a', seg=6, caps=False, jit=0.03)
                    for j in range(5):
                        b = tau * j / 5
                        tube(m, [(math.cos(b) * 0.16, math.sin(b) * 0.16, 1.02), (math.cos(b) * 0.28, math.sin(b) * 0.28, 1.24)], [0.035, 0.0], '#f2d878', seg=3, jit=0.08)

    @prop('milestone')
    def _(m):
        R = random.Random(5)
        m.box((0.64, 0.44, 0.12), (0, 0, 0.06), STONE_D, jit=0.05)
        with m.at((0, 0, 0.1), rot=(-3, 2, 4)):
            m.box((0.44, 0.24, 0.72), (0, 0, 0.36), STONE_L, taper=0.92, jit=0.05, grad=(0.66, 1.04))
            m.cyl(0.2, 0.22, (0, 0, 0.72), STONE_L, seg=10, rot=(90, 0, 0), jit=0.05, grad=(0.98, 1.06))
            m.box((0.34, 0.02, 0.1), (0, -0.117, 0.57), '#b8402f', jit=0.03)
            m.box((0.12, 0.02, 0.12), (0, -0.112, 0.76), '#f2ead8', rot=(0, 45, 0), jit=0)
            for x in (-0.09, 0, 0.09):
                m.box((0.035, 0.02, 0.11), (x, -0.118, 0.38), '#4a4640', jit=0)
        m.blob(0.17, (-0.22, -0.13, 0.1), MOSS, scale=(1.2, 1, 0.5), sub=1, top=MOSS2)
        m.blob(0.1, (0.05, 0.02, 0.92), MOSS, scale=(1.3, 0.9, 0.4), sub=1, top=MOSS2)
        chunk(m, R, 0.16, (0.34, -0.2, 0.05), STONE2)
        grass_tuft(m, 0.3, 0.1, n=3, h=0.3)

    @prop('wagon_wreck')
    def _(m):
        with m.at((-0.3, 0.45, 0)):
            R = random.Random(3)
            with m.at((0, 0.8, 0.42), rot=(12, 0, 2.5)):                                  # pitched nose-down about the rear axle
                planks(m, 1.3, 2.3, 0.28, loc=(0, -0.8, 0), color=WOOD, pw=0.26)
                m.box((0.05, 2.3, 0.36), (-0.65, -0.8, 0.46), WOOD2, jit=0.06)
                m.box((0.05, 1.2, 0.36), (0.65, -0.25, 0.46), WOOD2, jit=0.06)
                m.box((0.05, 0.8, 0.3), (0.72, -1.45, 0.36), WOOD2, rot=(0, 28, -6), jit=0.06)
                m.box((1.3, 0.05, 0.36), (0, 0.35, 0.46), WOOD2, jit=0.06)
                m.box((1.3, 0.05, 0.36), (0, -1.95, 0.46), WOOD2, jit=0.06)
                m.box((1.62, 0.09, 0.09), (0, 0, 0), WOOD_D, jit=0.04)
                m.box((1.5, 0.09, 0.09), (0.05, -1.6, 0.0), WOOD_D, rot=(0, 0, 8), jit=0.04)
                for sx in (-1, 1):
                    with m.at((sx * 0.8, 0, 0), rot=(0, 90, 0)):
                        wheel(m, 0.42)
                for i, (y, full) in enumerate(((-1.7, True), (-0.85, True), (0.05, False))):
                    pts = [(math.cos(math.pi * k / 6) * 0.63, y, 0.64 + math.sin(math.pi * k / 6) * 0.78) for k in range(7)]
                    tube(m, pts if full else pts[3:], 0.028, WOOD_D, seg=4, ref=(0, 1, 0), jit=0.05, grad=(0.8, 1.05))
                a = [(math.cos(math.pi * k / 6) * 0.64, 0.66 + math.sin(math.pi * k / 6) * 0.79) for k in range(1, 5)]
                cv = [(x, -1.72, z) for x, z in a] + [(x, -0.8 + (0.12 if k % 2 else -0.1), z) for k, (x, z) in enumerate(a)]
                m.mesh(cv, [(0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3)], '#e0d4b8', mat='env_ds', jit=0.06, grad=(0.82, 1.05))
            m.box((0.07, 0.75, 0.07), (0.12, -1.5, 0.06), WOOD_D, rot=(0, 0, -12), jit=0.04)                 # the snapped tongue
            with m.at((-0.98, -0.72, 0.4), rot=(0, 68, 14)):
                wheel(m, 0.42)
            with m.at((1.42, -0.75, 0.07), rot=(5, -4, 0)):
                wheel(m, 0.42)
            lcrate(m, 1.0, -1.75, 0, 0.42, rz=24)
            sack(m, 0.5, -2.0, 0, s=0.85, rz=50)
            m.box((0.09, 0.7, 0.04), (-0.5, -2.05, 0.03), WOOD2, rot=(0, 0, 62), jit=0.06)

    @prop('fallen_tree')
    def _(m):
        R = random.Random(9)
        rootc = '#4a3628'
        trunk = tube(m, [(-2.45, 0, 0.78), (-2.2, 0, 0.66), (-1.0, 0.06, 0.5), (0.4, -0.05, 0.42), (1.6, 0.05, 0.36), (2.45, 0, 0.3)],
                     [0.86, 0.5, 0.42, 0.36, 0.3, 0.24], BARK2, seg=8, top=BARK, grad=(0.62, 1.08), jit=0.07, cap0='#5a4634', cap1=CUT)
        recolor(m, trunk, lambda c: c.z > 0.72 and -1.9 < c.x < 1.2 and (c.x < -0.9 or c.x > 0.1), MOSS, top=MOSS2, grad=(0.62, 0.92), jit=0.1)
        for k in range(8):
            a = tau * k / 8 + 0.3
            if math.sin(a) < -0.45:
                continue
            y, z = math.cos(a), 0.78 + math.sin(a)
            L = R.uniform(1.15, 1.5)
            tube(m, [(-2.45, y * 0.55, 0.78 + (z - 0.78) * 0.55), (-2.62, y * 0.95, 0.78 + (z - 0.78) * 0.95),
                     (-2.6 - R.uniform(0, 0.25), y * L, 0.78 + (z - 0.78) * L)], [0.12, 0.085, 0.0], rootc, seg=4, ref=(1, 0, 0), jit=0.08, grad=(0.7, 1.05))
        m.blob(0.5, (-2.52, 0.05, 0.62), '#5a4634', scale=(0.35, 1.3, 1.25), sub=1, amp=0.25, jit=0.08)
        m.blob(0.28, (-2.58, -0.4, 0.3), DIRT, scale=(0.5, 1, 1), sub=1, amp=0.25, jit=0.08)
        for dy, dz in ((0.1, 0.1), (-0.12, 0.02), (0.02, -0.12)):
            tube(m, [(2.42, dy, 0.3 + dz), (2.8 + dy, dy * 1.5, 0.3 + dz * 1.6)], [0.07, 0.0], CUT, seg=3, jit=0.08)
        tube(m, [(0.6, 0, 0.6), (0.75, -0.3, 1.2), (0.82, -0.5, 1.62)], [0.11, 0.075, 0.045], BARK2, seg=5, cap1=CUT, jit=0.07)
        tube(m, [(0.74, -0.28, 1.1), (1.05, -0.32, 1.42)], [0.045, 0.0], BARK2, seg=4)
        tube(m, [(1.5, 0.05, 0.5), (1.72, 0.5, 1.02)], [0.09, 0.05], BARK2, seg=5, cap1=CUT, jit=0.07)
        tube(m, [(-0.6, 0, 0.78), (-0.66, 0.1, 1.2)], [0.1, 0.075], BARK2, seg=5, cap1=CUT, jit=0.07)
        tube(m, [(1.9, -0.12, 0.3), (2.15, -0.85, 0.2), (2.3, -1.3, 0.34)], [0.085, 0.055, 0.0], BARK2, seg=5, jit=0.07)
        for x, z, s in ((-0.2, 0.55, 1.0), (0.05, 0.42, 0.75), (-1.45, 0.6, 0.85)):
            m.cyl(0.15 * s, 0.045, (x, -0.42 + 0.02 * x, z), '#c89858', r2=0.11 * s, seg=5, top='#f0dca8', jit=0.05)
        m.blob(0.36, (-1.3, 0.05, 0.96), MOSS, scale=(1.5, 0.9, 0.3), sub=1, top=MOSS2)
        m.blob(0.3, (0.75, 0.05, 0.8), MOSS, scale=(1.4, 0.9, 0.3), sub=1, top=MOSS2)

    @prop('bedroll')
    def _(m):
        with m.at((-0.2, 0, 0), rz=8):
            m.box((0.78, 1.9, 0.05), (0, 0, 0.03), '#7a5a40', jit=0.05)
            m.box((0.68, 1.25, 0.07), (0, -0.28, 0.085), '#4f6f94', jit=0.04, grad=(0.9, 1.05))
            for y in (-0.72, -0.4, -0.08):
                m.box((0.69, 0.09, 0.075), (0, y, 0.087), '#d8c8a0', jit=0.03)
            m.box((0.68, 0.32, 0.05), (0, 0.42, 0.135), '#3a5474', rot=(4, 0, 0), jit=0.04)
            m.cyl(0.115, 0.6, (0, 0.76, 0.14), '#c9b27c', seg=8, rot=(0, 90, 0), jit=0.05)
        with m.at((0.6, 0.5, 0), rz=-22):
            m.box((0.44, 0.3, 0.5), (0, 0, 0.25), '#8a6a44', taper=0.85, jit=0.05, grad=(0.7, 1.05))
            m.box((0.44, 0.2, 0.12), (0, -0.07, 0.5), '#6a4e32', jit=0.04)
            m.cyl(0.09, 0.52, (0, 0, 0.64), '#b8503a', seg=6, rot=(0, 90, 0), jit=0.05)
            for sx in (-1, 1):
                m.box((0.04, 0.02, 0.42), (sx * 0.12, -0.155, 0.3), '#3a2a20', jit=0)
            m.box((0.2, 0.06, 0.16), (0, -0.17, 0.16), '#7a5c3a', jit=0.04)
            m.box((0.05, 0.02, 0.05), (0, -0.18, 0.47), BRASS, jit=0)
        for i, (x, y, rz) in enumerate(((0.42, -0.72, 15), (0.58, -0.66, -10))):
            with m.at((x, y, 0), rz=rz):
                m.box((0.1, 0.25, 0.08), (0, 0, 0.04), '#4a3626', jit=0.04)
                m.box((0.1, 0.11, 0.22), (0, 0.07, 0.17), '#5a4230', rot=(8 if i else -4, 0, 0), jit=0.04)
        m.blob(0.13, (0.75, -0.05, 0.08), '#9a7650', scale=(1.5, 0.9, 0.65), sub=1, amp=0.08)

    @prop('cook_pot')
    def _(m):
        R = random.Random(2)
        for k in range(3):
            a = tau * k / 3 + math.pi / 2
            tube(m, [(math.cos(a) * 0.66, math.sin(a) * 0.66, 0), (-math.cos(a) * 0.06, -math.sin(a) * 0.06, 1.72)], [0.036, 0.028], WOOD_D, seg=4, jit=0.05, grad=(0.7, 1.05))
        m.cyl(0.07, 0.1, (0, 0, 1.56), ROPE, seg=6, jit=0.04)
        m.box((0.016, 0.016, 0.62), (0, 0, 1.24), IRON, jit=0)
        z0 = 0.46
        lathe(m, [(0, 0), (0.15, 0.03), (0.215, 0.14), (0.185, 0.25), (0.2, 0.275), (0.165, 0.265), (0, 0.225)], (0, 0, z0), '#34363c', seg=8,
              top='#5a5d66', grad=(0.7, 1.1), jit=0.04, rowcolor=lambda i: '#a8783a' if i == 5 else None)
        tube(m, [(math.cos(math.pi * k / 4) * 0.2, 0, z0 + 0.27 + math.sin(math.pi * k / 4) * 0.2) for k in range(5)], 0.011, IRON, seg=3, ref=(0, 1, 0), caps=False)
        m.box((0.022, 0.022, 0.42), (0.12, -0.06, z0 + 0.4), WOOD2, rot=(8, 24, 0), jit=0.03)
        for k in range(7):
            a = tau * k / 7 + 0.2
            chunk(m, R, 0.19, (math.cos(a) * 0.4, math.sin(a) * 0.4, 0.06), R.choice((ROCK, ROCK_D, ROCK2)))
        for k in range(3):
            m.cyl(0.05, 0.56, (0, 0, 0.07 + k * 0.012), '#2e2622', seg=5, rot=(90, 0, k * 60 + 20), jit=0.08)
        m.disc(0.3, (0, 0, 0.015), '#6a645e', seg=8, jit=0.08)

    # ------------------------------------------------------------ Rootlands
    @prop('tusk_arch')
    def _(m):
        R = random.Random(4)
        rad = [0.3, 0.28, 0.23, 0.17, 0.1, 0.0]
        for sx, y in ((-1, -0.15), (1, 0.15)):
            ctrl = [(sx * 1.75, y, 0), (sx * 1.98, y, 1.1), (sx * 1.58, y, 2.3), (sx * 0.72, y, 3.25), (-sx * 0.15, y, 3.88), (-sx * 0.8, y, 4.22)]
            tube(m, ctrl, rad, BONE2, seg=7, n=9, ref=(0, 1, 0), color2=BONE_L, grad=(0.82, 1.06), jit=0.04)
            P, Rr = spline(ctrl, 33), resample(rad, 33)
            for i, c in ((5, '#a8482f'), (8, '#4f8a84'), (10, '#a8482f')):                # painted rings
                tube(m, [P[i], P[i + 1]], Rr[i][0] + 0.018, c, seg=7, caps=False, jit=0.05, grad=(0.9, 1.05))
            for k in range(3):
                a = tau * k / 3 + sx
                chunk(m, R, 0.34, (sx * 1.75 + math.cos(a) * 0.36, y + math.sin(a) * 0.36, 0.1), R.choice((ROCK, ROCK_D, ROCK2)))
            # a charm string off each tusk
            hx = sx * 1.52
            ribbon(m, [(hx, -0.26, 2.3), (hx, -0.27, 1.7)], 0.025, ROPE, side=(1, 0, 0), jit=0)
            tube(m, [(hx, -0.27, 1.72), (hx, -0.27, 1.42)], [0.05, 0.0], BONE_L, seg=4)
            m.mesh([(hx, -0.27, 1.95), (hx + sx * 0.2, -0.27, 1.82), (hx + sx * 0.03, -0.27, 1.6)], [(0, 1, 2)], '#b8402f', mat='env_ds', jit=0)
        m.blob(0.26, (0, 0, 3.73), ROPE, scale=(1.1, 1.5, 0.85), sub=1, amp=0.12, jit=0.07)                 # the lashing
        for ry in (-32, 32):
            m.cyl(0.29, 0.08, (0, 0, 3.73), '#7a5a3a', seg=8, caps=False, mat='env_ds', rot=(90, ry, 0), jit=0.05)
        m.box((1.3, 0.025, 0.025), (0, -0.2, 3.28), ROPE, jit=0)
        m.poly([(-0.34, -0.2, 3.28), (-0.34, -0.2, 2.25), (0, -0.2, 1.92), (0.34, -0.2, 2.25), (0.34, -0.2, 3.28)], '#a8382c', mat='env_ds', grad=(0.82, 1.06), jit=0.03)
        m.box((0.22, 0.02, 0.22), (0, -0.215, 2.75), '#e2b53a', rot=(0, 45, 0), jit=0)
        m.box((0.68, 0.02, 0.07), (0, -0.215, 3.12), '#e8dcc0', jit=0)

    @prop('ribcage')
    def _(m):
        R = random.Random(6)
        tube(m, [(-2.0, 0, 0.02), (-1.0, 0, 0.17), (0, 0.03, 0.22), (1.0, 0, 0.17), (2.0, 0, 0.0)], [0.1, 0.15, 0.16, 0.15, 0.09], BONE2, seg=6,
             ref=(0, 0, 1), top=BONE, grad=(0.6, 1.02), jit=0.05)
        sk = (0.62, 0.86, 1.0, 1.0, 0.92, 0.78, 0.6)
        for k, s_ in enumerate(sk):
            x = -1.62 + k * 0.54
            tube(m, [(x, 0, 0.28), (x - 0.06, 0, 0.3 + 0.24 * s_)], [0.07, 0.0], BONE, seg=3, jit=0.05)
            for s in (-1, 1):
                W, H = 1.05 * s_, s_
                ctrl = [(x, s * 0.14, 0.12), (x, s * 0.8 * W, 0.45 * H), (x + 0.05, s * W, 1.2 * H), (x + 0.1, s * 0.7 * W, 1.85 * H), (x + 0.12, s * 0.4 * W, 2.1 * H)]
                broken = (k, s) in ((1, 1), (5, -1))
                if broken:
                    tube(m, ctrl[:3], [0.11 * (0.75 + 0.25 * s_), 0.1 * (0.75 + 0.25 * s_), 0.075], BONE, seg=4, n=3, ref=(1, 0, 0), top=BONE_L,
                         grad=(0.58, 1.05), jit=0.05, cap1=BONE2)
                else:
                    tube(m, ctrl, [0.11 * (0.75 + 0.25 * s_), 0.1, 0.085, 0.06, 0.0], BONE, seg=4, n=5, ref=(1, 0, 0), top=BONE_L,
                         grad=(0.58, 1.05), jit=0.05)
        tube(m, [(-1.1, 1.3, 0.06), (-0.75, 1.55, 0.09), (-0.5, 1.5, 0.05)], [0.08, 0.07, 0.0], BONE, seg=4, jit=0.05)          # a rib that fell off
        chunk(m, R, 0.3, (1.3, -1.35, 0.08), BONE2)

    @prop('drying_rack')
    def _(m):
        for sx in (-1, 1):
            for s in (-1, 1):
                tube(m, [(sx * 1.1, s * 0.45, 0), (sx * 1.1, -s * 0.09, 1.98)], [0.042, 0.03], WOOD_D, seg=4, jit=0.06, grad=(0.68, 1.05))
            m.cyl(0.075, 0.1, (sx * 1.1, 0, 1.72), ROPE, seg=6, rot=(0, 90, 0), jit=0.04)
        m.cyl(0.035, 2.6, (0, 0, 1.72), WOOD, seg=5, rot=(0, 90, 0), jit=0.05)
        m.cyl(0.03, 2.5, (0, -0.19, 1.0), WOOD, seg=5, rot=(0, 90, 0), jit=0.05)
        for cx, c, c2 in ((-0.62, HIDE, '#7a5a40'), (0.02, '#a8a094', '#77706a')):                                   # stretched hides
            y = 0.0
            P = lambda x, z, d=0.0: (cx + x, y - d, z)
            m.mesh([P(-0.26, 1.66), P(0.26, 1.66), P(0.22, 0.86), P(-0.22, 0.86), P(-0.42, 1.71), P(-0.26, 1.48), P(0.42, 1.71), P(0.26, 1.48),
                    P(-0.36, 0.72), P(-0.2, 1.06), P(0.36, 0.72), P(0.2, 1.06), P(0, 0.68), P(-0.06, 0.86), P(0.06, 0.86)],
                   [(0, 1, 2, 3), (0, 4, 5), (1, 7, 6), (3, 9, 8), (2, 10, 11), (13, 14, 12)], c, mat='env_ds', grad=(0.8, 1.06), jit=0.06)
            m.mesh([P(-0.15, 1.56, 0.012), P(0.15, 1.56, 0.012), P(0.12, 0.98, 0.012), P(-0.12, 0.98, 0.012)], [(0, 1, 2, 3)], c2, mat='env_ds', grad=(0.85, 1.05), jit=0.06)
        for i in range(4):                                                              # fish, tail up, on the low rail
            x = -0.85 + i * 0.3
            m.mesh([(x - 0.045, -0.19, 1.0), (x + 0.045, -0.19, 1.0), (x, -0.19, 0.92), (x + 0.065, -0.19, 0.78), (x, -0.19, 0.56), (x - 0.065, -0.19, 0.78)],
                   [(0, 1, 2), (2, 3, 4, 5)], '#8fa4ac', top='#d0dade', mat='env_ds', grad=(0.85, 1.1), jit=0.06)
        for x, c in ((0.6, '#5f8a44'), (0.84, '#7a8a4a'), (1.0, '#5f8a44')):               # herb bundles
            m.cone(0.085, 0.34, (x, 0, 1.52), c, seg=5, top='#3f6a34', jit=0.06)
            m.blob(0.08, (x, 0, 1.33), '#8a5ab0' if x != 0.84 else '#d8c060', scale=(1, 1, 0.6), sub=1, amp=0.2)
        lathe(m, [(0, 0), (0.2, 0), (0.27, 0.3), (0.24, 0.3), (0.2, 0.1), (0, 0.1)], (0.55, -0.72, 0), THATCH2, seg=8, top=THATCH, jit=0.07,
              rowcolor=lambda i: '#5a4a34' if i == 4 else None)
        m.blob(0.12, (0.5, -0.74, 0.16), '#8fa4ac', scale=(1.5, 0.7, 0.5), sub=1, amp=0.05, top='#d0dade')
        m.blob(0.11, (0.62, -0.68, 0.19), '#8fa4ac', scale=(0.7, 1.5, 0.5), sub=1, amp=0.05, top='#d0dade')

    # ------------------------------------------------------------ ruins
    @prop('statue_broken')
    def _(m):
        R = random.Random(8)
        st, st2, dk = '#b4b0a2', '#dad6c8', STONE_D
        m.box((1.5, 1.5, 0.22), (0, 0, 0.11), STONE2, jit=0.05)
        m.box((1.1, 1.1, 0.85), (0, 0, 0.645), STONE, jit=0.04, grad=(0.7, 1.03))
        m.box((1.3, 1.3, 0.16), (0, 0, 1.15), STONE_L, jit=0.04)
        m.box((0.62, 0.03, 0.34), (0, -0.56, 0.66), STONE_D, jit=0.02)
        m.box((0.5, 0.02, 0.03), (0.1, -0.565, 0.98), '#3a3834', rot=(0, 24, 0), jit=0)
        z0 = 1.23
        robe = tube(m, [(0, 0, z0), (0, 0, z0 + 0.35), (0, 0, z0 + 0.95), (0, 0, z0 + 1.28), (0, 0, z0 + 1.47), (0, 0, z0 + 1.58), (0, 0, z0 + 1.69)],
                    [(0.47, 0.42), (0.43, 0.37), (0.31, 0.23), (0.37, 0.24), (0.5, 0.22), (0.16, 0.14), (0.13, 0.12)], st, seg=8, ref=(0, 1, 0),
                    top=st2, grad=(0.64, 1.05), jit=0.04, cap1=dk)
        recolor(m, robe, lambda c: c.z < z0 + 0.95 and int(math.floor(math.degrees(math.atan2(c.y, c.x)) / 45)) % 2 == 1, lighten(st, 0.8), top=st2,
                grad=(0.64, 1.0), jit=0.04)
        lathe(m, [(0.325, 0), (0.335, 0.1)], (0, 0, z0 + 0.92), '#8a8678', seg=8, sy=0.76, caps=False, jit=0.03)
        tube(m, [(-0.43, 0, z0 + 1.42), (-0.5, -0.17, z0 + 1.02), (-0.1, -0.29, z0 + 1.1)], [0.115, 0.1, 0.075], st, seg=5, top=st2, jit=0.04)
        m.box((0.28, 0.08, 0.36), (0.02, -0.29, z0 + 1.12), st2, rot=(-14, 0, 10), jit=0.04)
        tube(m, [(0.43, 0, z0 + 1.42), (0.6, -0.04, z0 + 1.24)], [0.115, 0.1], st, seg=5, cap1=dk, jit=0.04)
        with m.at((0.98, -0.8, 0.22), rot=(-75, 0, 140)):                                # the head, face up in the grass
            m.blob(0.24, (0, 0, 0), st, scale=(0.88, 0.95, 1.1), sub=2, amp=0.04, top=st2, jit=0.04, grad=(0.7, 1.05))
            m.box((0.07, 0.09, 0.12), (0, -0.22, -0.02), st2, jit=0.02)
            m.box((0.28, 0.06, 0.045), (0, -0.2, 0.08), lighten(st, 0.85), jit=0.02)
            m.cyl(0.1, 0.14, (0, 0.02, -0.28), st, seg=6, jit=0.04)
            m.cyl(0.235, 0.06, (0, 0.01, 0.13), '#8a8678', seg=8, caps=False, jit=0.03)
        tube(m, [(-1.25, -0.5, 0.1), (-0.95, -0.78, 0.14), (-0.62, -0.72, 0.1)], [0.105, 0.1, 0.075], st, seg=5, top=st2, cap0=dk, jit=0.04)
        m.box((0.13, 0.1, 0.08), (-0.52, -0.71, 0.09), st2, rot=(0, 0, 10), jit=0.03)
        for x, y, s in ((0.55, -1.0, 0.2), (-0.3, -0.95, 0.16), (0.9, 0.2, 0.24), (-0.95, 0.35, 0.18)):
            chunk(m, R, s, (x, y, s * 0.3), R.choice((STONE, STONE2, st)))
        m.blob(0.26, (-0.42, 0.5, 1.22), MOSS, scale=(1.4, 1.2, 0.3), sub=1, top=MOSS2)
        m.blob(0.17, (0.34, 0.04, z0 + 1.5), MOSS, scale=(1.2, 1, 0.4), sub=1, top=MOSS2, grad=(0.7, 0.95))

    @prop('obelisk')
    def _(m):
        R = random.Random(12)
        m.box((1.5, 1.5, 0.28), (0, 0, 0.14), STONE_D, jit=0.05)
        m.box((1.15, 1.15, 0.26), (0, 0, 0.41), STONE2, jit=0.05)
        w0, w1, w2, w3 = 0.78, 0.68, 0.58, 0.5
        with m.at((0, 0, 0.5), rot=(2.5, 5, 0)):
            m.box((w0, w0, 1.2), (0, 0, 0.6), STONE, taper=w1 / w0, jit=0.05, grad=(0.66, 1.0))
            m.box((w1 + 0.09, w1 + 0.09, 0.14), (0, 0, 1.27), STONE_D, jit=0.04)
            m.box((w1, w1, 1.0), (0, 0, 1.84), STONE_L, taper=w2 / w1, jit=0.05, grad=(0.82, 1.03))
            m.box((w2 - 0.08, w2 - 0.08, 0.1), (0, 0, 2.38), '#2a2826', jit=0)
            for x in (-0.2, 0, 0.2):
                m.box((0.085, 0.02, 0.085), (x, -(w1 + 0.09) / 2 - 0.005, 1.27), '#4f9a94', rot=(0, 45, 0), jit=0)
            for x, z, h in ((-0.12, 0.72, 0.42), (0.02, 0.62, 0.3), (0.14, 0.78, 0.36)):
                m.box((0.04, 0.02, h), (x, -w0 / 2 + 0.018 * z, z), '#5a5650', jit=0)
            m.box((0.035, 0.02, 0.5), (0.1, -w1 / 2 + 0.03, 1.72), '#35322e', rot=(0, 22, 0), jit=0)
            m.box((0.035, 0.02, 0.36), (-0.02, -w1 / 2 + 0.045, 2.08), '#35322e', rot=(0, -28, 0), jit=0)
            with m.at((0.06, -0.03, 2.4), rot=(-3, 4, 11)):                            # the top has cracked through and slipped
                m.box((w2 + 0.08, w2 + 0.08, 0.12), (0, 0, 0.07), STONE_D, jit=0.04)
                for x in (-0.14, 0.14):
                    m.box((0.075, 0.02, 0.075), (x, -(w2 + 0.08) / 2 - 0.005, 0.07), '#e2b53a', rot=(0, 45, 0), jit=0)
                m.box((w2, w2, 0.62), (0, 0, 0.44), STONE, taper=w3 / w2, jit=0.05, grad=(0.9, 1.05))
                m.cone(w3 / math.sqrt(2), 0.46, (0, 0, 0.98), STONE_L, seg=4, rot=(0, 0, 45), jit=0.05, grad=(0.9, 1.1))
        chunk(m, R, 0.34, (0.95, -0.5, 0.1), STONE)
        chunk(m, R, 0.22, (0.75, -0.85, 0.06), STONE_L)
        m.blob(0.3, (-0.5, -0.45, 0.52), MOSS, scale=(1.3, 1.2, 0.3), sub=1, top=MOSS2)
        grass_tuft(m, -0.85, -0.6, n=3, h=0.34)
        grass_tuft(m, 0.8, 0.7, n=3, h=0.3)

    # ------------------------------------------------------------ isles
    @prop('rowboat')
    def _(m):
        st = ((-1.5, 0.025, 0.64, 0.24), (-1.05, 0.36, 0.53, 0.05), (-0.3, 0.6, 0.46, 0.0), (0.5, 0.62, 0.45, 0.0), (1.15, 0.52, 0.47, 0.03), (1.45, 0.42, 0.5, 0.1))

        def sect(y, b, h, k):
            return [(0, y, k), (0.6 * b, y, k + 0.12 * (h - k)), (0.93 * b, y, k + 0.5 * (h - k)), (b, y, h)]

        with m.at((0, 0, 0.0), rot=(0, 11, 0)):
            S = [sect(*s) for s in st]
            for j, c in enumerate(('#3f6f7a', '#e8e0cc', '#b8483a')):
                for sx in (-1, 1):
                    pts = [(sx * S[i][j + d][0], S[i][j + d][1], S[i][j + d][2]) for i in range(len(S)) for d in (0, 1)]
                    solid(m, pts, [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(len(S) - 1)], c, mat='env_ds', jit=0.07, grad=(0.82, 1.06))
            T = S[-1]
            m.mesh([(-T[3][0], T[3][1], T[3][2]), (-T[2][0], T[2][1], T[2][2]), (-T[1][0], T[1][1], T[1][2]), T[0], T[1], T[2], T[3]],
                   [(0, 1, 5, 6), (1, 2, 4, 5), (2, 3, 4)], WOOD, mat='env_ds', jit=0.06, grad=(0.8, 1.05))
            for y, w in ((-0.75, 0.84), (0.1, 1.1), (0.95, 1.0)):
                m.box((w, 0.2, 0.04), (0, y, 0.3), WOOD2, jit=0.06)
            m.box((0.5, 2.1, 0.03), (0, 0.05, 0.075), WOOD, jit=0.06)
            m.box((0.05, 0.09, 0.5), (0, -1.47, 0.5), WOOD_D, rot=(-16, 0, 0), jit=0.04)
            for sx in (-1, 1):
                m.box((0.04, 0.06, 0.1), (sx * 0.61, 0.15, 0.5), IRON, jit=0)
            m.cyl(0.022, 2.3, (0.2, 0.1, 0.345), WOOD2, seg=4, rot=(90, 0, 4), jit=0.04)
            m.box((0.15, 0.5, 0.025), (0.275, 1.0, 0.345), '#b8483a', rot=(0, 0, 4), jit=0.04)
            m.blob(0.22, (-0.15, 1.15, 0.2), '#5a7a74', scale=(1.3, 0.9, 0.5), sub=1, amp=0.2, jit=0.08)
        m.cyl(0.022, 2.3, (1.02, -0.1, 0.03), WOOD2, seg=4, rot=(90, 0, -8), jit=0.04)
        m.box((0.15, 0.5, 0.025), (0.88, -1.1, 0.03), '#b8483a', rot=(0, 0, -8), jit=0.04)

    @prop('net_rack')
    def _(m):
        post, netc = '#7a6a58', '#3f4f4a'
        xs = (-1.6, 0.0, 1.6)
        for i, x in enumerate(xs):
            m.cyl(0.06, 2.1, (x, 0, 1.05), post, r2=0.045, seg=5, rot=(0, (i - 1) * 3, 0), jit=0.06, grad=(0.65, 1.05))
        nu, nv, w = 5, 4, 0.022
        for sp in range(2):
            def P(i, j, x0=xs[sp]):
                u, v = i / nu, j / nv
                sag = 4 * u * (1 - u)
                top = 1.92 - 0.22 * sag
                return Vector((x0 + u * 1.6, -0.03 - 0.6 * v ** 1.5, top + (0.1 + 0.1 * sag - top) * v))
            pts, faces = [], []
            for i in range(nu):
                for j in range(nv):
                    A, B, C, D = P(i, j), P(i + 1, j + 1), P(i + 1, j), P(i, j + 1)
                    for a, b, s in ((A, B, (C - D).normalized() * w), (D, C, (B - A).normalized() * w)):
                        k = len(pts)
                        pts += [a - s, a + s, b + s, b - s]
                        faces.append((k, k + 1, k + 2, k + 3))
            m.mesh(pts, faces, netc, top='#6a7a6e', mat='env_ds', grad=(0.8, 1.1), jit=0.08)
            ribbon(m, [P(i, 0) for i in range(nu + 1)], 0.05, ROPE, side=(0, 0, 1), jit=0.04)
            for i in range(1, nu):
                m.cyl(0.055, 0.11, P(i, 0), '#c8483a' if (i + sp) % 2 else '#efe6cc', seg=5, rot=(0, 90, 0), jit=0.04)
            ribbon(m, [P(i, nv) for i in range(nu + 1)], 0.05, '#2c3834', side=(0, 1, 0), jit=0.04)
        for x, y, z, r in ((0.13, -0.13, 1.42, 0.14), (-0.11, -0.15, 1.2, 0.11)):          # glass floats on the middle post
            lathe(m, [(0, -r), (0.75 * r, -0.66 * r), (r, 0), (0.75 * r, 0.66 * r), (0, r)], (x, y, z), '#3f9a8a', seg=6, top='#c8f4e6', grad=(0.7, 1.15), jit=0.05)
            m.box((0.015, 0.015, 1.9 - z - r), (x * 0.5, y * 0.5, (1.9 + z + r) / 2), ROPE, jit=0)

    # ------------------------------------------------------------ the cold road
    @prop('sled')
    def _(m):
        for sx in (-1, 1):
            m.box((0.07, 2.0, 0.09), (sx * 0.4, 0.2, 0.045), WOOD_D, jit=0.05)
            tube(m, [(sx * 0.4, -0.8, 0.045), (sx * 0.4, -1.06, 0.1), (sx * 0.4, -1.23, 0.3), (sx * 0.4, -1.26, 0.52)], 0.042, WOOD_D, seg=4, ref=(1, 0, 0), jit=0.05)
            for y in (-0.45, 0.85):
                m.box((0.06, 0.06, 0.26), (sx * 0.4, y, 0.21), WOOD_D, jit=0.04)
        for y in (-0.45, 0.85):
            m.box((0.92, 0.07, 0.06), (0, y, 0.33), WOOD_D, jit=0.04)
        planks(m, 0.88, 2.0, 0.4, loc=(0, 0.2, 0), color=WOOD, pw=0.22)
        m.box((0.88, 0.05, 0.05), (0, -1.26, 0.5), WOOD, jit=0.04)
        lcrate(m, -0.06, 0.62, 0.4, 0.6)
        lcrate(m, 0.05, -0.02, 0.4, 0.52, rz=7, color=WOOD2)
        lcrate(m, 0.1, 0.56, 1.0, 0.36, rz=-16, color='#9a7a50')
        m.cyl(0.17, 0.56, (0, 1.08, 0.57), WOOD2, seg=8, rot=(0, 90, 0), jit=0.07)
        for x in (-0.16, 0.16):
            m.cyl(0.176, 0.04, (x, 1.08, 0.57), IRON, seg=8, rot=(0, 90, 0), caps=False, jit=0)
        # a fur thrown over the big crate
        fx, fy = (-0.47, -0.39, -0.05, 0.25, 0.33), (0.28, 0.62, 0.96)
        fz = (0.58, 1.025, 1.035, 1.025, 0.8)
        m.mesh([(x, y + (0.03 if i % 2 else 0), z) for i, (x, z) in enumerate(zip(fx, fz)) for y in fy],
               [(i * 3 + j, i * 3 + j + 1, i * 3 + j + 4, i * 3 + j + 3) for i in range(4) for j in range(2)], '#8f8478', top='#e4dccc', mat='env_ds',
               grad=(0.7, 1.08), jit=0.1)
        for y in (0.3, 0.5, 0.72, 0.92):
            m.mesh([(-0.47, y - 0.09, 0.58), (-0.47, y + 0.09, 0.58), (-0.5, y, 0.44)], [(0, 1, 2)], '#6a6058', mat='env_ds', jit=0.06)
        for y, top, hw in ((-0.02, 0.93, 0.275), (0.45, 1.01, 0.315)):
            ribbon(m, [(-0.44, y, 0.4), (-hw, y, top), (hw, y, top), (0.44, y, 0.4)], 0.04, ROPE, side=(0, 1, 0), jit=0.04)
        ribbon(m, [(0, -1.26, 0.5), (0.04, -1.5, 0.05), (0.2, -1.8, 0.015), (0.08, -2.0, 0.015)], 0.04, ROPE, jit=0.04)
        m.blob(0.2, (0.1, 0.56, 1.37), SNOW, scale=(1, 1, 0.3), sub=1, amp=0.1, grad=(0.9, 1.02), jit=0.02)
        m.blob(0.2, (0.0, 1.08, 0.73), SNOW, scale=(1.3, 0.8, 0.25), sub=1, amp=0.1, grad=(0.9, 1.02), jit=0.02)

    # ------------------------------------------------------------ industrial, the lots
    @prop('ore_pile')
    def _(m):
        R = random.Random(21)
        darks = ('#5a524c', '#6e645a', '#4a4440', '#7a5a48', '#66605c', '#585058')
        hot = ('#e8843a', '#f2c84a', '#3fc8c0', '#9a6ae0')
        m.blob(0.8, (0, 0, 0.2), '#3e3a38', scale=(1.25, 1.1, 0.7), sub=1, amp=0.1, flat=-0.2, jit=0.08, grad=(0.6, 0.95))
        k = 0
        for ring, (cnt, rad, z, s) in enumerate(((9, 1.05, 0.14, 0.5), (7, 0.62, 0.42, 0.46), (3, 0.24, 0.7, 0.44))):
            for i in range(cnt):
                a = tau * i / cnt + ring * 0.5 + R.uniform(-0.15, 0.15)
                rr = rad * R.uniform(0.88, 1.1)
                x, y = math.cos(a) * rr * 1.12, math.sin(a) * rr * 0.95
                ss = s * R.uniform(0.82, 1.15)
                zz = z + R.uniform(-0.03, 0.05)
                chunk(m, R, ss, (x, y, zz), R.choice(darks), grad=(0.66, 1.1))
                if k % 3 == 0:                                                          # a facet of something worth digging for
                    g = ss * 0.4
                    m.box((g, g, g), (x * 1.04 + R.uniform(-0.05, 0.05), y * 1.04 - 0.06, zz + ss * 0.3), hot[(k // 3) % len(hot)],
                          rot=(35, 35, R.uniform(0, 90)), grad=(0.8, 1.3), jit=0.12)
                k += 1
        for a, rr, s in ((0.6, 1.6, 0.2), (2.9, 1.55, 0.24), (4.4, 1.45, 0.18)):
            chunk(m, R, s, (math.cos(a) * rr, math.sin(a) * rr, s * 0.3), R.choice(darks), grad=(0.7, 1.08))

    @prop('scaffold')
    def _(m):
        pipe = '#8a9098'
        hx, hy, H, deck = 0.85, 0.6, 3.1, 2.05

        def hp(a, b, r=0.032, c=pipe, seg=4):
            tube(m, [a, b], [r, r], c, seg=seg, jit=0.04, grad=(0.9, 1.06))

        for sx in (-1, 1):
            for sy in (-1, 1):
                m.cyl(0.04, H, (sx * hx, sy * hy, H / 2), pipe, seg=5, jit=0.04, grad=(0.68, 1.08))
                m.box((0.2, 0.2, 0.04), (sx * hx, sy * hy, 0.02), IRON2, jit=0.02)
            for z in (0.3, deck - 0.11):
                hp((sx * hx, -hy - 0.1, z), (sx * hx, hy + 0.1, z))
        for sy in (-1, 1):
            hp((-hx - 0.1, sy * hy, deck - 0.17), (hx + 0.1, sy * hy, deck - 0.17))
            hp((-hx - 0.1, sy * hy, 3.0), (hx + 0.1, sy * hy, 3.0))
        hp((-hx, -hy - 0.1, 3.0), (-hx, hy + 0.1, 3.0))
        hp((-hx, hy + 0.04, 0.32), (hx, hy + 0.04, 1.88), r=0.045, c=TIMBER2)
        hp((-hx - 0.04, -hy, 0.32), (-hx - 0.04, hy, 1.88), r=0.045, c=TIMBER2)
        planks(m, 2 * hx + 0.34, 2 * hy + 0.12, deck, color=WOOD2, along='x', pw=0.33)
        m.box((2 * hx + 0.34, 0.04, 0.17), (0, -hy - 0.05, deck + 0.085), WOOD, jit=0.05)
        a0, a1 = Vector((hx + 0.62, 0, 0)), Vector((hx + 0.1, 0, 3.25))                    # the ladder
        for sy in (-1, 1):
            hp(a0 + Vector((0, sy * 0.2, 0)), a1 + Vector((0, sy * 0.2, 0)), r=0.03, c=WOOD_D)
        for k in range(7):
            p = a0.lerp(a1, 0.1 + k * 0.125)
            hp(p + Vector((0, -0.2, 0)), p + Vector((0, 0.2, 0)), r=0.022, c=WOOD, seg=3)
        m.cyl(0.1, 0.17, (-0.35, 0.12, deck + 0.085), '#c8483a', seg=6, jit=0.04)
        m.cyl(0.085, 0.02, (-0.35, 0.12, deck + 0.175), '#e8e2d4', seg=6, jit=0)
        m.poly([(-0.65, hy + 0.045, 3.0), (0.35, hy + 0.045, 3.0), (0.3, hy + 0.06, 2.15), (-0.55, hy + 0.06, 2.32)], '#3f6fa8', mat='env_ds', grad=(0.8, 1.06), jit=0.04)

    @prop('drum_fire')
    def _(m):
        lathe(m, [(0, 0), (0.29, 0), (0.29, 0.88), (0.262, 0.88), (0.262, 0.7), (0, 0.7)], (0, 0, 0), '#8a4a30', seg=10, top='#2c2624', grad=(0.75, 1.0), jit=0.07,
              rowcolor=lambda i: '#1c1816' if i == 3 else (('#ff8a2a', 'glow_fire') if i == 4 else None))
        for z in (0.3, 0.6):
            m.cyl(0.303, 0.035, (0, 0, z), '#5a3626', seg=10, caps=False, jit=0.05)
        for a, z in ((-1.9, 0.2), (-1.2, 0.36), (-0.6, 0.18), (0.9, 0.24)):
            m.box((0.07, 0.03, 0.09), (math.cos(a) * 0.288, math.sin(a) * 0.288, z), '#ff8a2a', mat='glow_fire', rot=(0, 0, math.degrees(a) + 90), jit=0)
        m.box((0.06, 0.1, 0.6), (0.1, 0.05, 0.92), '#241e1a', rot=(14, 18, 20), jit=0.06)
        m.box((0.08, 0.05, 0.5), (-0.12, -0.04, 0.9), '#2e2622', rot=(-12, -20, 0), jit=0.06)
        m.cone(0.2, 0.62, (0, 0, 1.0), '#ff8a2a', mat='glow_fire', seg=6)
        m.cone(0.1, 0.4, (0.1, 0.09, 0.98), '#ff8a2a', mat='glow_fire', seg=5, rot=(-10, 12, 0))
        m.cone(0.09, 0.36, (-0.12, -0.05, 0.95), '#ff8a2a', mat='glow_fire', seg=5, rot=(8, -14, 0))
        m.cone(0.07, 0.26, (0.03, -0.13, 0.9), '#ff8a2a', mat='glow_fire', seg=4, rot=(18, 4, 0))
        m.box((0.24, 0.12, 0.08), (0.52, -0.2, 0.04), '#9a5a48', rot=(0, 0, 25), jit=0.06)
        m.box((0.24, 0.12, 0.08), (0.5, 0.12, 0.04), '#8a5244', rot=(0, 0, -50), jit=0.06)

    @prop('dumpster')
    def _(m):
        g, g2, lid = '#3f6a4a', '#5e8e62', '#27382e'
        bw, bd, tw, td, z0, z1 = 0.85, 0.48, 0.95, 0.55, 0.14, 1.2
        solid(m, [(-bw, -bd, z0), (bw, -bd, z0), (bw, bd, z0), (-bw, bd, z0), (-tw, -td, z1), (tw, -td, z1), (tw, td, z1), (-tw, td, z1), (0.28, -0.435, 0.6)],
              [(0, 3, 2, 1), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (0, 1, 8), (1, 5, 8), (5, 4, 8), (4, 0, 8)], g, top=g2, grad=(0.66, 1.05), jit=0.06)
        m.box((1.98, 1.16, 0.07), (0, 0, z1 - 0.01), lighten(g, 0.8), jit=0.04)                 # the rim
        m.box((0.9, 1.02, 0.03), (0.475, 0, z1 + 0.025), '#121412', jit=0)
        m.box((0.97, 1.16, 0.05), (-0.485, 0, z1 + 0.06), lid, rot=(4, 0, 0), jit=0.05)
        with m.at((0.485, 0.57, z1 + 0.05), rot=(-104, 0, 0)):
            m.box((0.97, 1.16, 0.05), (0, -0.58, 0), lid, jit=0.05)
        m.box((2.0, 0.06, 0.06), (0, 0.57, z1 + 0.05), IRON, jit=0)
        for sx in (-1, 1):
            m.box((0.09, 0.5, 0.2), (sx * 0.95, 0, 0.78), lighten(g, 0.75), jit=0.04)
            m.box((0.07, 0.035, 0.86), (sx * 0.6, -0.525, 0.68), lighten(g, 0.82), rot=(-3.8, 0, 0), jit=0.04)
            for sy in (-1, 1):
                m.box((0.07, 0.12, 0.14), (sx * 0.72, sy * 0.36, 0.07), '#1c1c20', jit=0)
        m.box((0.3, 0.02, 0.2), (-0.5, -0.542, 0.9), '#d8d4c0', rot=(-3.8, 0, 0), jit=0.03)
        m.box((0.42, 0.02, 0.16), (0.55, -0.5, 0.32), '#7a4a30', rot=(-3.8, 0, 6), jit=0.06)
        for x, y, z, r, sub, c, c2 in ((0.45, 0.05, 1.32, 0.3, 1, '#26262a', '#4a4a52'), (1.22, -0.5, 0.26, 0.33, 2, '#26262a', '#4a4a52'),
                                        (0.78, -0.86, 0.21, 0.27, 2, '#cfcfc6', '#f2f2ea')):
            m.blob(r, (x, y, z), c, scale=(1.05, 0.95, 0.85), sub=sub, amp=0.14, top=c2, grad=(0.65, 1.1), jit=0.06)
            m.cone(0.09, 0.16, (x, y, z + r * 0.85), c2, seg=5, rot=(180, 0, 0), jit=0.04)

    @prop('tire_stack')
    def _(m):
        with m.at((-0.38, 0.1, 0)):
            rub, rub2 = '#2a2a2e', '#55555c'
            prof = [(0.2, -0.085), (0.33, -0.11), (0.375, 0.0), (0.33, 0.11), (0.2, 0.085)]

            def tyre(x, y, z, rot=None):
                lathe(m, prof, (x, y, z), rub, seg=9, rot=rot, closed=True, top=rub2, grad=(0.7, 1.15), jit=0.06,
                      rowcolor=lambda i: lighten(rub, 0.8) if i in (1, 2) else None)

            tyre(0, 0, 0.11)
            tyre(0.03, -0.02, 0.33, rot=(0, 0, 20))
            tyre(-0.03, 0.03, 0.55, rot=(0, 0, 50))
            tyre(0.05, 0.0, 0.775, rot=(4, -3, 80))
            tyre(0.86, -0.28, 0.11, rot=(0, 0, 35))
            lathe(m, [(0, 0.07), (0.1, 0.085), (0.2, 0.04)], (0.86, -0.28, 0), '#8a8e96', seg=9, top='#b8bcc4', jit=0.05)
            grass_tuft(m, 0.0, 0.0, n=4, h=0.42, z=0.78, color='#5f8a3a', tip='#b8d060')
            grass_tuft(m, 0.5, 0.3, n=3, h=0.3)

    @prop('billboard')
    def _(m):
        steel, cream = '#5a5e66', '#efe6cc'
        for sx in (-1, 1):
            m.box((0.5, 0.5, 0.24), (sx * 1.3, 0.1, 0.12), '#b8b4a8', jit=0.03)
            m.box((0.16, 0.16, 3.9), (sx * 1.3, 0.1, 1.95), steel, jit=0.04, grad=(0.6, 1.05))
            tube(m, [(sx * 1.3, 0.16, 2.9), (sx * 1.3, 1.25, 0.05)], [0.05, 0.05], steel, seg=4, jit=0.04, grad=(0.7, 1.05))
            m.box((0.12, 0.16, 0.14), (sx * 1.8, -0.03, 4.02), IRON, jit=0)
        for z in (2.45, 3.5):
            m.box((3.0, 0.08, 0.1), (0, 0.06, z), steel, jit=0.04)
        m.box((3.76, 0.1, 1.96), (0, -0.03, 2.98), IRON2, jit=0.03)
        m.box((3.6, 0.04, 1.8), (0, -0.09, 2.98), cream, jit=0.025, grad=(0.9, 1.04))
        m.box((3.6, 0.045, 0.34), (0, -0.095, 2.42), '#c8402f', jit=0.03)
        m.box((3.6, 0.045, 0.06), (0, -0.095, 2.72), '#c8402f', jit=0.02)
        m.box((3.48, 0.1, 0.1), (0, -0.05, 4.01), '#ff4a3a', mat='glow_red', jit=0)
        m.box((3.7, 0.42, 0.05), (0, -0.28, 2.0), steel, jit=0.04)
        m.mesh([(1.8, -0.115, 3.88), (1.38, -0.115, 3.88), (1.8, -0.115, 3.46), (1.5, -0.2, 3.6)], [(0, 1, 3), (0, 3, 2)], '#d8ccae', mat='env_ds', jit=0.05)
        grass_tuft(m, -1.3, -0.25, n=3, h=0.36)
        grass_tuft(m, 1.45, -0.1, n=3, h=0.3)

    # ------------------------------------------------------------ Sporewood
    @prop('spore_pod')
    def _(m):
        skin, skin2, stalk = '#4a3a6e', '#8f6ec0', '#d8d0b8'
        m.blob(0.46, (0.02, -0.1, 0.04), '#4a3e4e', scale=(1.35, 1.05, 0.26), sub=2, amp=0.1, flat=-0.03, top='#6a5a70', jit=0.07)
        for x, y, s, lean, rz, glow in ((0, 0.12, 1.0, 8, 20, 'glow_green'), (0.55, -0.22, 0.72, 18, -30, 'glow_cyan'), (-0.5, -0.26, 0.6, 20, 200, 'glow_green')):
            with m.at((x, y, 0), rz=rz, scale=s):
                tube(m, [(0, 0, 0), (0.03, 0, 0.26), (0.12, 0, 0.5)], [0.1, 0.075, 0.07], stalk, seg=5, ref=(0, 1, 0), grad=(0.6, 1.0), jit=0.05)
                with m.at((0.12, 0, 0.46), rot=(0, lean, 0)):
                    lathe(m, [(0.07, 0), (0.26, 0.17), (0.31, 0.42), (0.19, 0.66), (0.0, 0.78)], (0, 0, 0), skin, seg=7, top=skin2, grad=(0.6, 1.12), jit=0.06,
                          rowcolor=lambda i, g=glow: ('#8dff7a', g) if i == 3 else None)
                    for a, zz, rr, r in ((0.5, 0.5, 0.275, 0.07), (2.6, 0.4, 0.3, 0.06), (4.4, 0.54, 0.26, 0.065)):
                        m.blob(r, (math.cos(a) * rr, math.sin(a) * rr, zz), '#8dff7a', mat=glow, sub=1, amp=0)
