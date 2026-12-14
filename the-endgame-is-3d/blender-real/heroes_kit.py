# The Endgame is 3D, real look: the kit behind blender-real/heroes.py (docs/SPEC-REAL.md, assets/README-heroes.md).
#
# What is here: the shared rig (the toon rig's ten bones moved to adult proportions, plus two shins), the mesh builder
# (lofts, tubes, lathes, ribbons, sheets, with blended skin weights by position), the anatomy every class shares
# (torso, limbs, hands, boots, a head with a jaw, nose, brow, ears and small eyes), the nine clips (the toon clips'
# timing and hit frames, re-fitted to the new proportions) and the finisher (sharp edges, vertex colours, AO, export).
#
# Units: 1 = 1 world px, +X forward, +Z up, origin at the feet. A hero stands about 6.4 to the top of the head.

import bpy, bmesh, math, os, sys, random
from mathutils import Matrix, Vector, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common_real import *   # noqa: E402,F401

V = Vector
FPS = 24
pi = math.pi

# ------------------------------------------------------------------------------------------------ rig

BONES = [  # name, head, tail, parent. The first ten are the toon rig's (same names, same hierarchy).
    ('root',   (0, 0, 0),         (0, 0, 0.8),        None),
    ('hips',   (0, 0, 3.05),      (0, 0, 3.8),        'root'),
    ('chest',  (0, 0, 3.8),       (0, 0, 5.1),        'hips'),
    ('head',   (0, 0, 5.24),      (0, 0, 6.4),        'chest'),
    ('arm_L',  (0, 1.05, 4.9),    (0, 1.3, 3.85),     'chest'),
    ('hand_L', (0, 1.3, 3.85),    (0, 1.38, 2.9),     'arm_L'),
    ('arm_R',  (0, -1.05, 4.9),   (0, -1.3, 3.85),    'chest'),
    ('hand_R', (0, -1.3, 3.85),   (0, -1.38, 2.9),    'arm_R'),
    ('leg_L',  (0, 0.45, 3.0),    (0, 0.47, 1.6),     'hips'),
    ('leg_R',  (0, -0.45, 3.0),   (0, -0.47, 1.6),    'hips'),
    ('shin_L', (0, 0.47, 1.6),    (0, 0.47, 0.3),     'leg_L'),   # new in the real look: a knee
    ('shin_R', (0, -0.47, 1.6),   (0, -0.47, 0.3),    'leg_R'),
]
BONE_NAMES = [b[0] for b in BONES]
BI = {n: i for i, n in enumerate(BONE_NAMES)}
BHEAD = {b[0]: V(b[1]) for b in BONES}

# The builders work in a design space in which the legs are short (the crotch at 2.7 of 6.4). finish() then stretches
# everything that hangs from the hips and legs (LEG_K below LEG_Z), lifts the rest by the same amount, and scales
# the whole figure back to 6.4: longer legs, a smaller head, slimmer limbs, with no weapon bent out of shape (what
# rides on the chest, the head, the arms and the hands only moves up).
LEG_K, LEG_Z = 1.17, 2.9
LEG_UP = LEG_Z * (LEG_K - 1)
FIG = 6.4 / (6.4 + LEG_UP)
LOWER = ('root', 'hips', 'leg_L', 'leg_R', 'shin_L', 'shin_R')


def leg_z(z):
    return z * LEG_K if z < LEG_Z else z + LEG_UP


HC = V((0.03, 0, 5.93))          # the head's centre (ear line, eye height)
GRIP = V((0.03, 1.40, 2.70))     # the left fist's centre at rest (mirror y for the right)


def clamp(x, a=0.0, b=1.0):
    return a if x < a else b if x > b else x


def sstep(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


def spow(c, e):
    return math.copysign(abs(c) ** e, c)


def eul(deg):
    return Euler([math.radians(a) for a in deg], 'XYZ').to_matrix().to_4x4()


def about(p, R):
    return Matrix.Translation(p) @ R @ Matrix.Translation(-V(p))


def hand_xf(s, base):
    """Where the base (idle) pose carries a rest point that rides on the hand bone of side s (+1 left, -1 right)."""
    A, H = ('arm_L', 'hand_L') if s > 0 else ('arm_R', 'hand_R')
    return about(BHEAD[A], eul(base.get(A, (0, 0, 0)))) @ about(BHEAD[H], eul(base.get(H, (0, 0, 0))))


def shield_frame(base):
    """Where the warrior's shield sits in the idle pose: (centre, facing, the forearm's direction)."""
    H = hand_xf(1, base)
    e_i, g_i = H @ BHEAD['hand_L'], H @ V((GRIP.x, GRIP.y, GRIP.z))
    fa = (g_i - e_i).normalized()
    n0 = V((0.72, 0.66, 0.2))
    nn = (n0 - fa * n0.dot(fa)).normalized()
    return e_i.lerp(g_i, 0.62) + nn * 0.3, nn, fa


# ------------------------------------------------------------------------------------------------ skin weights
# Functions of a rest position → {bone: weight}. Every joint is a smooth blend, so nothing moves as a rigid block.

def W_body(p):
    if p.z > 5.02:
        t = sstep(5.14, 5.5, p.z)
        return {'chest': 1 - t, 'head': t}
    t = sstep(3.3, 4.2, p.z)
    return {'hips': 1 - t, 'chest': t}


def W_arm(s):
    A, H = ('arm_L', 'hand_L') if s > 0 else ('arm_R', 'hand_R')
    sho, elb, wri = V((0, 1.05 * s, 4.9)), V((0, 1.3 * s, 3.85)), V((0.02, 1.38 * s, 3.0))
    ax, fx = (elb - sho).normalized(), (wri - elb).normalized()

    def f(p):
        tsh = sstep(-0.42, 0.34, (p - sho).dot(ax))
        tel = sstep(-0.24, 0.24, (p - elb).dot(fx))
        return {'chest': 1 - tsh, A: tsh * (1 - tel), H: tsh * tel}
    return f


def W_leg(s):
    L, S = ('leg_L', 'shin_L') if s > 0 else ('leg_R', 'shin_R')

    def f(p):
        th = sstep(3.3, 2.62, p.z)
        tk = sstep(1.88, 1.32, p.z)
        return {'hips': 1 - th, L: th * (1 - tk), S: th * tk}
    return f


def W_skirt(top=3.4, k=0.8, ksh=0.7, split=0.35):
    """Cloth hanging from the waist: hips (and chest above the waist) at the top, more and more of the legs toward
    the hem, each side following its own leg and the middle following both."""
    def f(p):
        side = sstep(-split, split, p.y)
        a = sstep(top, top - 1.5, p.z) * k
        tk = sstep(1.9, 1.1, p.z) * ksh
        t = sstep(3.3, 4.2, p.z)
        return {'hips': (1 - a) * (1 - t), 'chest': (1 - a) * t,
                'leg_L': a * side * (1 - tk), 'shin_L': a * side * tk,
                'leg_R': a * (1 - side) * (1 - tk), 'shin_R': a * (1 - side) * tk}
    return f


def W_cape(top=5.0, legs=0.25):
    """Cloth hanging down the back from the shoulders."""
    def f(p):
        t = sstep(3.3, 4.2, p.z)
        a = sstep(3.0, 1.0, p.z) * legs
        side = sstep(-0.5, 0.5, p.y)
        th = sstep(5.1, 5.5, p.z)
        return {'head': th, 'hips': (1 - a) * (1 - t) * (1 - th), 'chest': (1 - a) * t * (1 - th),
                'leg_L': a * side, 'leg_R': a * (1 - side)}
    return f


def W_pauldron(s, k=0.5):
    A = 'arm_L' if s > 0 else 'arm_R'
    return {'chest': 1 - k, A: k}


# ------------------------------------------------------------------------------------------------ mesh builder

class Body:
    def __init__(self, seed=1):
        self.bm = bmesh.new()
        self.dl = self.bm.verts.layers.deform.verify()
        self.tl = self.bm.verts.layers.float_vector.new('tint')
        self.mats = []
        self.frames = [Matrix.Identity(4)]
        self.rnd = random.Random(seed)
        self.jit = 0.05

    # a transform stack, so a weapon can be modelled in its own grip frame
    def push(self, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
        sc = V((scale,) * 3) if isinstance(scale, (int, float)) else V(scale)
        self.frames.append(self.frames[-1] @ Matrix.LocRotScale(V(loc), Euler([math.radians(a) for a in rot]), sc))

    def push_m(self, m):
        self.frames.append(self.frames[-1] @ m)

    def pop(self):
        self.frames.pop()

    @property
    def M(self):
        return self.frames[-1]

    def mi(self, name):
        if name not in self.mats:
            self.mats.append(name)
        return self.mats.index(name)

    def merge(self, bm2, mat, w, tint=1.0, recalc=True, jit=None):
        M = self.M
        for v in bm2.verts:
            v.co = M @ v.co
        if recalc:
            bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces[:])
        me = bpy.data.meshes.new('tmp')
        bm2.to_mesh(me)
        bm2.free()
        n0, f0 = len(self.bm.verts), len(self.bm.faces)
        self.bm.from_mesh(me)
        bpy.data.meshes.remove(me)
        self.bm.verts.ensure_lookup_table()
        self.bm.faces.ensure_lookup_table()
        verts, faces = self.bm.verts[n0:], self.bm.faces[f0:]
        idx = self.mi(mat)
        for f in faces:
            f.material_index = idx
            f.smooth = True
        j = self.jit if jit is None else jit
        k = 1.0 - self.rnd.random() * j          # each part a slightly different value: parts read apart
        for v in verts:
            d = w(v.co) if callable(w) else ({w: 1.0} if isinstance(w, str) else w)
            items = sorted(((b, x) for b, x in d.items() if x > 0.012), key=lambda t: -t[1])[:4]
            tot = sum(x for _, x in items) or 1.0
            for b, x in items:
                v[self.dl][BI[b]] = x / tot
            t = tint(v.co) if callable(tint) else tint
            t = (t, t, t) if isinstance(t, (int, float)) else t
            v[self.tl] = V((t[0] * k, t[1] * k, t[2] * k))
        return verts

    # ---- primitives (all in the current frame)

    def loft(self, rings, mat, w, caps=(True, True), closed=True, **kw):
        """Skins a list of rings (lists of points; a ring of one point is an apex)."""
        bm2 = bmesh.new()
        rs = [[bm2.verts.new(V(p)) for p in r] for r in rings]
        for a, b in zip(rs, rs[1:]):
            na, nb = len(a), len(b)
            if na == 1 and nb == 1:
                continue
            n = max(na, nb)
            rng = range(n) if closed else range(n - 1)
            for k in rng:
                k2 = (k + 1) % n
                if na == 1:
                    bm2.faces.new((a[0], b[k], b[k2]))
                elif nb == 1:
                    bm2.faces.new((a[k], a[k2], b[0]))
                else:
                    bm2.faces.new((a[k], a[k2], b[k2], b[k]))
        if closed:
            if caps[0] and len(rs[0]) > 2:
                bm2.faces.new(list(reversed(rs[0])))
            if caps[1] and len(rs[-1]) > 2:
                bm2.faces.new(rs[-1])
        return self.merge(bm2, mat, w, **kw)

    def tube(self, pts, radii, mat, w, seg=8, flat=1.0, up=None, caps=(True, True), loop=False, power=2.0, **kw):
        """A swept tube. radii: a number, or per point a number or (ru, rw). 0 at an end makes a point. flat squashes
        the section along w. up: a hint for the section's u axis (parallel-transported from the first point)."""
        pts = [V(p) for p in pts]
        n = len(pts)
        if isinstance(radii, (int, float, tuple)):   # (a tuple is one (ru, rw) for every point; a list is per point)
            radii = [radii] * n
        tans = []
        for i in range(n):
            if loop:
                t = pts[(i + 1) % n] - pts[i - 1]
            else:
                t = pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]
            tans.append(t.normalized())
        ref = V(up) if up is not None else (V((0, 0, 1)) if abs(tans[0].z) < 0.9 else V((1, 0, 0)))
        u = (ref - tans[0] * ref.dot(tans[0]))
        u = u.normalized() if u.length > 1e-6 else tans[0].orthogonal().normalized()
        rings = []
        e = 2.0 / power
        for i in range(n):
            if i:
                q = tans[i - 1].rotation_difference(tans[i])
                u = (q @ u).normalized()
            wv = tans[i].cross(u).normalized()
            r = radii[i]
            ru, rw = (r if isinstance(r, (tuple, list)) else (r, r * flat))
            if ru <= 1e-4 and rw <= 1e-4:
                rings.append([pts[i]])
                continue
            rings.append([pts[i] + u * (spow(math.cos(2 * pi * k / seg), e) * ru) + wv * (spow(math.sin(2 * pi * k / seg), e) * rw)
                          for k in range(seg)])
        if loop:
            rings.append(rings[0])
            caps = (False, False)
        return self.loft(rings, mat, w, caps=caps, **kw)

    def lathe(self, profile, mat, w, seg=12, **kw):
        """profile: [(r, z)] turned round local Z. r = 0 makes an apex."""
        rings = []
        for r, z in profile:
            rings.append([V((0, 0, z))] if r <= 1e-5 else
                         [V((r * math.cos(2 * pi * k / seg), r * math.sin(2 * pi * k / seg), z)) for k in range(seg)])
        return self.loft(rings, mat, w, **kw)

    def sphere(self, c, s, mat, w, seg=(10, 6), rot=(0, 0, 0), cut=None, thick=0.0, **kw):
        s = (s, s, s) if isinstance(s, (int, float)) else s
        m = Matrix.LocRotScale(V(c), Euler([math.radians(a) for a in rot]), V(s))
        bm2 = bmesh.new()
        bmesh.ops.create_uvsphere(bm2, u_segments=seg[0], v_segments=seg[1], radius=1.0)
        if cut:   # cut(v) on the unit sphere → True to remove that vertex (opens hoods, helmets)
            bmesh.ops.delete(bm2, geom=[v for v in bm2.verts if cut(v.co)], context='VERTS')
            if thick:
                bmesh.ops.solidify(bm2, geom=bm2.faces[:], thickness=thick)
        for v in bm2.verts:
            v.co = m @ v.co
        return self.merge(bm2, mat, w, **kw)

    def box(self, c, s, mat, w, rot=(0, 0, 0), bevel=0.0, **kw):
        m = Matrix.LocRotScale(V(c), Euler([math.radians(a) for a in rot]), V((1, 1, 1)))
        bm2 = bmesh.new()
        bmesh.ops.create_cube(bm2, size=1.0)
        for v in bm2.verts:
            v.co = V((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2]))
        if bevel:
            bmesh.ops.bevel(bm2, geom=bm2.edges[:], offset=bevel, segments=1, affect='EDGES', profile=0.5)
        for v in bm2.verts:
            v.co = m @ v.co
        return self.merge(bm2, mat, w, **kw)

    def slab(self, pts2, thick, mat, w, **kw):
        """A flat prism: outline pts2 = [(x, z)] in the local XZ plane, thickness along local Y (a number, or one per
        point: a cutting edge is a point with a thin one)."""
        n = len(pts2)
        th = [thick] * n if isinstance(thick, (int, float)) else thick
        bm2 = bmesh.new()
        fr = [bm2.verts.new((x, -th[i] / 2, z)) for i, (x, z) in enumerate(pts2)]
        bk = [bm2.verts.new((x, th[i] / 2, z)) for i, (x, z) in enumerate(pts2)]
        bm2.faces.new(fr)
        bm2.faces.new(list(reversed(bk)))
        for k in range(n):
            bm2.faces.new((fr[k], bk[k], bk[(k + 1) % n], fr[(k + 1) % n]))
        return self.merge(bm2, mat, w, **kw)

    def blade(self, stations, thick, mat, w, **kw):
        """A double-edged blade along local Z, flat in the XZ plane: stations = [(z, half_width)], a diamond section
        (a ridge down the middle); half_width 0 is the point."""
        rings = []
        for z, hw in stations:
            if hw <= 1e-4:
                rings.append([V((0, 0, z))])
            else:
                t = thick * (0.55 + 0.45 * min(1.0, hw / max(s[1] for s in stations)))
                rings.append([V((hw, 0, z)), V((0, t / 2, z)), V((-hw, 0, z)), V((0, -t / 2, z))])
        return self.loft(rings, mat, w, **kw)

    def ribbon(self, pts, normals, width, thick, mat, w, **kw):
        """A strap: a flat band through pts, lying on the surface whose normals are given (one, or one per point).
        width: a number or one per point."""
        pts = [V(p) for p in pts]
        n = len(pts)
        if isinstance(normals, (Vector, tuple, list)) and not isinstance(normals[0], (Vector, tuple, list)):
            normals = [normals] * n
        ws = [width] * n if isinstance(width, (int, float)) else width
        rings = []
        for i in range(n):
            t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
            nn = V(normals[i]).normalized()
            sd = t.cross(nn)
            sd = sd.normalized() if sd.length > 1e-6 else t.orthogonal().normalized()
            nn = sd.cross(t).normalized()
            a, b = sd * (ws[i] / 2), nn * (thick / 2)
            rings.append([pts[i] + a + b, pts[i] - a + b, pts[i] - a - b, pts[i] + a - b])
        return self.loft(rings, mat, w, **kw)

    def sheet(self, grid, thick, mat, w, **kw):
        """A cloth panel with real thickness (the engine draws heroes single-sided): grid = rows of points."""
        bm2 = bmesh.new()
        vs = [[bm2.verts.new(V(p)) for p in row] for row in grid]
        for a, b in zip(vs, vs[1:]):
            for k in range(len(a) - 1):
                bm2.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
        bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces[:])
        bmesh.ops.solidify(bm2, geom=bm2.faces[:], thickness=thick)
        return self.merge(bm2, mat, w, **kw)

    def leaf(self, p, d, length, width, mat, w, flat=0.22, bend=0.0, seg=5, **kw):
        """A pointed leaf / feather / tuft from p along d, bending toward -Z by `bend`."""
        p, d = V(p), V(d).normalized()
        pts = []
        for t in (0, 0.3, 0.65, 1.0):
            q = p + d * (length * t)
            q.z -= bend * length * t * t
            pts.append(q)
        return self.tube(pts, [width * 0.35, width, width * 0.72, 0], mat, w, seg=seg, flat=flat, **kw)


# ------------------------------------------------------------------------------------------------ anatomy

# the torso's horizontal sections: z, half width, depth to the front, depth to the back, centre x
TORSO = [
    (2.70, 0.34, 0.26, 0.30, 0.00),
    (2.92, 0.72, 0.42, 0.48, 0.00),
    (3.18, 0.80, 0.46, 0.52, -0.01),
    (3.48, 0.71, 0.44, 0.45, 0.00),
    (3.80, 0.64, 0.42, 0.40, 0.02),
    (4.12, 0.76, 0.50, 0.44, 0.03),
    (4.45, 0.92, 0.60, 0.50, 0.02),
    (4.78, 0.98, 0.58, 0.52, 0.00),
    (5.00, 0.84, 0.44, 0.48, -0.02),
    (5.16, 0.46, 0.28, 0.36, -0.03),
    (5.30, 0.27, 0.25, 0.27, -0.02),
    (5.52, 0.25, 0.25, 0.27, -0.03),
]
# the head's: z from the eye line, centre x, half depth, half width
HEAD = [
    (-0.64, 0.24, 0.10, 0.10),
    (-0.585, 0.20, 0.19, 0.20),
    (-0.46, 0.13, 0.31, 0.30),
    (-0.32, 0.07, 0.40, 0.365),
    (-0.16, 0.03, 0.455, 0.405),
    (0.00, 0.01, 0.475, 0.42),
    (0.14, 0.01, 0.50, 0.43),
    (0.30, 0.00, 0.50, 0.43),
    (0.42, -0.01, 0.455, 0.395),
    (0.52, -0.02, 0.35, 0.30),
    (0.585, -0.02, 0.19, 0.16),
]
HEAD_TOP = 0.615


def rows_at(rows, z):
    if z <= rows[0][0]:
        return rows[0][1:]
    for a, b in zip(rows, rows[1:]):
        if z <= b[0]:
            t = (z - a[0]) / (b[0] - a[0])
            return tuple(x + (y - x) * t for x, y in zip(a[1:], b[1:]))
    return rows[-1][1:]


class Build:
    """A class's proportions: bw shoulders and chest (width), bd depth, bulk limb thickness."""
    def __init__(self, bw=1.0, bd=1.0, bulk=1.0):
        self.bw, self.bd, self.bulk = bw, bd, bulk


def torso_pt(o, z, a, grow=0.0):
    wy, xf, xb, cx = rows_at(TORSO, z)
    k = sstep(5.05, 5.25, z)           # the neck does not widen with the build
    wy = wy * mix(o.bw, 1, k) + grow
    xf = xf * mix(o.bd, 1, k) + grow
    xb = xb * mix(o.bd, 1, k) + grow
    ca, sa = math.cos(a), math.sin(a)
    e = 2 / 2.5
    return V((cx + (xf if ca >= 0 else xb) * spow(ca, e), wy * spow(sa, e), z))


def torso_ring(o, z, grow=0.0, n=16):
    return [torso_pt(o, z, 2 * pi * k / n, grow) for k in range(n)]


def torso_n(o, z, a):
    """Outward normal of the torso surface at (z, a), near enough."""
    p0, p1 = torso_pt(o, z, a - 0.08), torso_pt(o, z, a + 0.08)
    t = (p1 - p0).normalized()
    return V((t.y, -t.x, 0)).normalized()


def torso_shell(B, o, z0, z1, grow, mat, n=16, w=W_body, zs=None, lip=0.05, **kw):
    """A layer over the torso from z0 to z1 (a jerkin, a cuirass, a belt): the torso's own sections pushed out."""
    if zs is None:
        zs = [z0] + [r[0] for r in TORSO if z0 + 0.04 < r[0] < z1 - 0.04] + [z1]
    g = grow if callable(grow) else (lambda z: grow)
    rings = [torso_ring(o, zs[0], g(zs[0]) - lip, n)] + [torso_ring(o, z, g(z), n) for z in zs] + \
            [torso_ring(o, zs[-1], g(zs[-1]) - lip, n)]
    return B.loft(rings, mat, w, **kw)


def torso(B, o, mat='skin', n=16, z0=2.7, z1=5.16, grow=0.0, **kw):
    """The torso itself (bare, or as the body of a tunic)."""
    zs = [r[0] for r in TORSO if z0 - 0.01 <= r[0] <= z1 + 0.01]
    return B.loft([torso_ring(o, z, grow, n) for z in zs], mat, W_body, **kw)


ARM_R = [(0.0, 0.26), (0.12, 0.37), (0.45, 0.33), (0.85, 0.265), (1.0, 0.25), (1.2, 0.285), (1.6, 0.235), (2.0, 0.175),
         (2.3, 0.16)]
LEG_R = [(0.0, 0.40), (0.25, 0.415), (0.6, 0.35), (0.9, 0.28), (1.0, 0.265), (1.12, 0.26), (1.35, 0.29), (1.7, 0.215),
         (2.0, 0.175)]


def tab(tbl, t):
    if t <= tbl[0][0]:
        return tbl[0][1]
    for a, b in zip(tbl, tbl[1:]):
        if t <= b[0]:
            return mix(a[1], b[1], (t - a[0]) / (b[0] - a[0]))
    return tbl[-1][1]


def arm_P(s, t):
    """The arm's centre line: t 0 shoulder, 1 elbow, 2 wrist."""
    sho, elb, wri = V((0, 1.02 * s, 4.93)), V((0, 1.3 * s, 3.85)), V((0.02, 1.38 * s, 3.0))
    if t <= 1:
        p = sho.lerp(elb, t)
        if t < 0.12:
            k = 1 - t / 0.12
            p += V((0, -0.16 * s * k, 0.05 * k))
        p.x += 0.04 * math.sin(pi * t)
        return p
    return elb.lerp(wri, t - 1)


def leg_P(s, t):
    """The leg's centre line: t 0 hip, 1 knee, 2 ankle."""
    hip, knee, ank = V((0, 0.45 * s, 3.12)), V((0.04, 0.47 * s, 1.6)), V((0, 0.47 * s, 0.45))
    if t <= 1:
        p = hip.lerp(knee, t)
        p.x += 0.05 * math.sin(pi * t)
        return p
    p = knee.lerp(ank, t - 1)
    p.x -= 0.07 * math.sin(pi * (t - 1))
    return p


ARM_TS = [0, 0.12, 0.3, 0.55, 0.78, 0.92, 1.0, 1.08, 1.25, 1.6, 2.0, 2.25]
LEG_TS = [0, 0.25, 0.5, 0.75, 0.9, 1.0, 1.1, 1.3, 1.65, 2.0]


def arm_tube(B, o, s, t0, t1, grow, mat, seg=10, w=None, flare=None, **kw):
    """A layer of the arm between t0 and t1 (skin with grow 0; a sleeve, a bracer with more). flare(t) adds radius."""
    ts = [t0] + [t for t in ARM_TS if t0 + 0.03 < t < t1 - 0.03] + [t1]
    pts = [arm_P(s, t) for t in ts]
    rad = [tab(ARM_R, t) * o.bulk + grow + (flare(t) if flare else 0) for t in ts]
    return B.tube(pts, rad, mat, w or W_arm(s), seg=seg, up=(1, 0, 0), **kw)


def leg_tube(B, o, s, t0, t1, grow, mat, seg=10, w=None, flare=None, **kw):
    ts = [t0] + [t for t in LEG_TS if t0 + 0.03 < t < t1 - 0.03] + [t1]
    pts = [leg_P(s, t) for t in ts]
    rad = [tab(LEG_R, t) * o.bulk + grow + (flare(t) if flare else 0) for t in ts]
    return B.tube(pts, rad, mat, w or W_leg(s), seg=seg, up=(1, 0, 0), **kw)


def boot(B, o, s, mat='boots', sole='leather_dark', top=1.25, cuff=None, grow=0.07, toe=0.0, **kw):
    """A big boot: the shaft over the calf, a foot with a heel, a sole."""
    S = 'shin_L' if s > 0 else 'shin_R'
    y = 0.47 * s
    leg_tube(B, o, s, top, 2.03, grow, mat, seg=10, **kw)
    # the foot: sections across, heel to toe
    rings = []
    for x, hw, h, zc in ((-0.36, 0.10, 0.20, 0.24), (-0.30, 0.22, 0.42, 0.27), (-0.05, 0.27, 0.62, 0.36),
                         (0.22, 0.29, 0.50, 0.30), (0.52, 0.30, 0.36, 0.22), (0.78 + toe, 0.26, 0.28, 0.18),
                         (0.93 + toe, 0.13, 0.16, 0.14)):
        ring = []
        for k in range(10):
            a = 2 * pi * k / 10
            zz = zc + spow(math.sin(a), 0.75) * h / 2
            ring.append(V((x, y + spow(math.cos(a), 0.8) * hw, max(zz, 0.05))))
        rings.append(ring)
    B.loft(rings, mat, S, **kw)
    B.box((0.24 + toe / 2, y, 0.04), (1.12 + toe, 0.47, 0.08), sole, S, bevel=0.03)
    if cuff:
        p0, p1 = leg_P(s, top - 0.04), leg_P(s, top + 0.14)
        r = tab(LEG_R, top) * o.bulk + grow
        B.tube([p0, p0.lerp(p1, 0.5), p1], [r + 0.07, r + 0.09, r + 0.04], cuff, W_leg(s), seg=10, up=(1, 0, 0))


def grip_frame(s, base, rot=(0, 0, 0), off=(0, 0, 0)):
    """The frame of something held in the fist of side s, given as it should sit in the IDLE pose (rot: XYZ degrees in
    world axes, local Z is the haft), carried back to the rest pose the mesh is bound in."""
    H = hand_xf(s, base)
    g = V((GRIP.x, GRIP.y * s, GRIP.z))
    return H.inverted() @ Matrix.Translation(H @ g) @ eul(rot) @ Matrix.Translation(V(off))


def fist(B, s, frame, mat='skin', k=1.0):
    """A closed hand round a haft that runs along the frame's Z, with a thumb."""
    Hn = 'hand_L' if s > 0 else 'hand_R'
    B.push_m(frame)
    if mat.startswith('metal'):   # a gauntlet: rounded, so the sun does not flash off one flat plate
        B.sphere((0, 0, 0), (0.2 * k, 0.21 * k, 0.235 * k), mat, Hn, seg=(8, 5))
    else:
        B.box((0.0, 0.0, 0), (0.34 * k, 0.36 * k, 0.40 * k), mat, Hn, bevel=0.085 * k)
    B.tube([(0.1 * k, -0.12 * s * k, 0.14 * k), (0.2 * k, -0.04 * s * k, 0.2 * k), (0.17 * k, 0.1 * s * k, 0.21 * k)],
           [0.085 * k, 0.08 * k, 0.06 * k], mat, Hn, seg=6)
    B.pop()


def open_hand(B, s, mat='skin', k=1.0):
    """A relaxed open hand: a mitten of fingers, slightly curled, and a thumb."""
    Hn = 'hand_L' if s > 0 else 'hand_R'
    w = V((0.02, 1.385 * s, 2.98))
    pts = [w, w + V((0.02, 0.012 * s, -0.2 * k)), w + V((0.05, 0.0, -0.44 * k)), w + V((0.1, -0.05 * s, -0.63 * k))]
    B.tube(pts, [(0.15 * k, 0.085 * k), (0.2 * k, 0.085 * k), (0.185 * k, 0.07 * k), (0.11 * k, 0.045 * k)], mat, Hn, seg=8,
           up=(1, 0, 0))
    B.tube([w + V((0.12, -0.02 * s, -0.12 * k)), w + V((0.27, -0.06 * s, -0.27 * k)), w + V((0.3, -0.09 * s, -0.43 * k))],
           [0.075 * k, 0.07 * k, 0.045 * k], mat, Hn, seg=6)


def head_ring(z, grow=0.0, n=14, p=2.3):
    cx, rx, wy = rows_at(HEAD, z)
    e = 2 / p
    return [V((HC.x + cx + (rx + grow) * spow(math.cos(2 * pi * k / n), e), (wy + grow) * spow(math.sin(2 * pi * k / n), e),
               HC.z + z)) for k in range(n)]


def face_x(y, z, grow=0.0):
    """x of the front of the face at (y, z from the eye line): features sit on it."""
    cx, rx, wy = rows_at(HEAD, z)
    k = 1 - (abs(y) / (wy + grow)) ** 2.3
    return HC.x + cx + (rx + grow) * (max(k, 0) ** (1 / 2.3))


def head(B, o=None, skin='skin', brows='hair', eyes=True, mouth=True, nose=1.0, ears=True, stern=1.0):
    """A head with a jaw, a brow, a nose, ears and small eyes (about life size)."""
    rings = [head_ring(r[0]) for r in HEAD] + [[V((HC.x - 0.02, 0, HC.z + HEAD_TOP))]]
    B.loft(rings, skin, 'head', jit=0)
    z = HC.z
    # nose: bridge, tip, the base
    B.tube([(face_x(0, 0.05) - 0.03, 0, z + 0.05), (face_x(0, -0.08) + 0.045 * nose, 0, z - 0.08),
            (face_x(0, -0.2) + 0.115 * nose, 0, z - 0.2), (face_x(0, -0.27) - 0.01, 0, z - 0.275)],
           [(0.045, 0.05), (0.05, 0.06), (0.062, 0.088), (0.03, 0.06)], skin, 'head', seg=6, up=(1, 0, 0), jit=0)
    for s in (1, -1):
        y = 0.185 * s
        ex = face_x(y, 0.0)
        # the brow's shelf over the eye and the cheekbone under it
        B.sphere((face_x(y, 0.085) - 0.035, y, z + 0.1 - 0.01 * stern), (0.075, 0.15, 0.05), skin, 'head', seg=(8, 4),
                 rot=((14 * stern - 6) * s, 0, 0), jit=0)
        if eyes:
            B.sphere((ex - 0.035, y, z + 0.0), (0.045, 0.088, 0.046), 'sclera', 'head', seg=(6, 4), jit=0)
            B.sphere((ex - 0.012, y - 0.008 * s, z + 0.0), (0.028, 0.042, 0.043), 'eye', 'head', seg=(6, 4), jit=0)
            # the upper lid
            B.sphere((ex - 0.03, y, z + 0.04 - 0.012 * stern), (0.055, 0.1, 0.035), skin, 'head', seg=(8, 4), jit=0,
                     cut=lambda v: v.z < -0.1, thick=0.0)
        if brows:
            B.tube([(face_x(0.07 * s, 0.1) + 0.012, 0.07 * s, z + 0.145 - 0.05 * stern), (face_x(0.2 * s, 0.135) + 0.014, 0.2 * s, z + 0.155 - 0.02 * stern),
                    (face_x(0.32 * s, 0.1) + 0.006, 0.32 * s, z + 0.1)], [0.026, 0.03, 0.016], brows, 'head', seg=5, jit=0)
        if ears:
            ey = rows_at(HEAD, -0.06)[2] * s
            B.sphere((HC.x - 0.03, ey + 0.012 * s, z - 0.06), (0.075, 0.035, 0.115), skin, 'head', seg=(8, 5),
                     rot=(0, -12, 12 * s), jit=0)
    if mouth:
        B.sphere((face_x(0, -0.4) - 0.012, 0, z - 0.4), (0.035, 0.125, 0.026), 'skin_lip', 'head', seg=(8, 4), jit=0)
        B.sphere((face_x(0, -0.445) - 0.018, 0, z - 0.445), (0.035, 0.1, 0.03), skin, 'head', seg=(8, 4), jit=0)   # lower lip
    # the chin's pad
    B.sphere((face_x(0, -0.56) - 0.07, 0, z - 0.555), (0.085, 0.12, 0.075), skin, 'head', seg=(8, 4), jit=0)


def neck(B, o, skin='skin'):
    rings = [torso_ring(o, 5.08, -0.03, 12)] + [torso_ring(o, zz, 0.0, 12) for zz in (5.18, 5.3, 5.42, 5.56)]
    B.loft(rings, skin, W_body, jit=0)


def head_pt(z, a, grow=0.0, p=2.3):
    """A point of the skull's surface: z from the eye line, a round from the front."""
    cx, rx, wy = rows_at(HEAD, z)
    e = 2 / p
    return V((HC.x + cx + (rx + grow) * spow(math.cos(a), e), (wy + grow) * spow(math.sin(a), e), HC.z + z))


HAIRLINE = [(-0.44, 2.3), (-0.34, 2.05), (-0.2, 1.66), (-0.04, 1.47), (0.12, 1.34), (0.26, 1.12), (0.37, 0.76), (0.45, 0.0)]


def hair_cap(B, mat='hair', grow=0.045, line=0.0, nape=-0.42, cols=11, thick=0.04, **kw):
    """Hair as a layer over the skull: all of it above the hairline, then round the back between the temples, behind
    the ears and down to the nape. line: raises (+) or lowers the hairline over the brow."""
    grid = []
    for z in (0.585, 0.52, 0.42, 0.30, 0.14, 0.0, -0.16, -0.32, nape):   # (the skull's own sections)
        af = tab(HAIRLINE, z - line if z > 0.2 else z)
        row = [head_pt(z, mix(af, 2 * pi - af, c / (cols - 1)), grow) for c in range(cols)]
        grid.append(row)
    top = V((HC.x - 0.02, 0, HC.z + HEAD_TOP + grow))
    grid.insert(0, [top + V((0.01 * math.cos(2 * pi * c / (cols - 1)), 0.01 * math.sin(2 * pi * c / (cols - 1)), 0)) for c in range(cols)])
    return B.sheet(grid, thick, mat, 'head', jit=0, **kw)


# ------------------------------------------------------------------------------------------------ clips

def rest3(arm, bone):
    return arm.data.bones[bone].matrix_local.to_3x3()


def pose_quat(arm, bone, deg):
    """deg: XYZ rotation in armature axes (X fwd, Y left, Z up) → the bone's local pose quaternion."""
    R = Euler([math.radians(a) for a in deg], 'XYZ').to_matrix()
    M = rest3(arm, bone)
    return (M.inverted() @ R @ M).to_quaternion()


def pose_loc(arm, bone, v):
    return rest3(arm, bone).inverted() @ V(v)


def add(a, b):
    return tuple(x + y for x, y in zip(a, b))


def make_clip(arm, name, keys, base):
    """keys: [(frame, {bone: (rx,ry,rz), 'root@': (x,y,z), 'hips@': ..., 'bone!': absolute (not added to the base)})];
    every bone is keyed on every key (rotation, location, scale), as the toon clips are."""
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data.action = act
    prev = {}
    for f, pose in keys:
        for b in BONE_NAMES:
            pb = arm.pose.bones[b]
            pb.rotation_mode = 'QUATERNION'
            deg = pose[b + '!'] if (b + '!') in pose else add(base.get(b, (0, 0, 0)), pose.get(b, (0, 0, 0)))
            q = pose_quat(arm, b, deg)
            if b in prev and prev[b].dot(q) < 0:
                q.negate()
            prev[b] = q
            pb.rotation_quaternion = q
            pb.keyframe_insert('rotation_quaternion', frame=f, group=b)
            pb.location = pose_loc(arm, b, pose.get(b + '@', (0, 0, 0)))
            pb.keyframe_insert('location', frame=f, group=b)
            pb.scale = (1, 1, 1)
            pb.keyframe_insert('scale', frame=f, group=b)
    return act


CLIP_ORDER = ['idle', 'walk', 'run', 'attack_melee', 'attack_ranged', 'cast', 'heal', 'stunned', 'death']
STAFF = ('priest', 'druid', 'mage', 'warlock')
DUAL = ('rogue', 'berserker')

# The idle stance per class (degrees in armature axes, added under every key of every clip, as in the toon rig):
# about Y negative swings a hanging limb forward, about X positive swings the left arm out. The builders read these
# too: a weapon is modelled as it should sit in this stance (grip_frame).
def base_pose(cls):
    base = {'arm_L': (9, -4, 0), 'arm_R': (-9, -4, 0), 'hand_L': (0, -22, 0), 'hand_R': (0, -22, 0),
            'leg_L': (2.5, 0, 0), 'leg_R': (-2.5, 0, 0)}
    if cls == 'warrior':
        base.update({'arm_R': (-13, -6, 0), 'hand_R': (0, -62, 0), 'arm_L': (16, -20, -28), 'hand_L': (0, -62, 0)})
    elif cls == 'paladin':
        base.update({'arm_R': (-12, -8, 0), 'hand_R': (0, -66, 0)})
    elif cls in DUAL:
        base.update({'arm_R': (-13, -6, 0), 'hand_R': (0, -50, 0), 'arm_L': (13, -6, 0), 'hand_L': (0, -50, 0)})
    elif cls in STAFF:
        base.update({'arm_R': (-15, -10, 0), 'hand_R': (0, -60, 0)})
    elif cls == 'hunter':
        base.update({'arm_L': (12, -12, 0), 'hand_L': (0, -42, 0)})
    return base


def clips_for(cls, lie=0.55):
    """The nine clips: the toon clips' lengths, loops and hit frames, re-fitted to adult proportions and a knee.
    lie: how high the root sits when the body lies on its back (the depth of its back)."""
    staff, dual = cls in STAFF, cls in DUAL
    base = base_pose(cls)
    bR, bL = base['hand_R'][1], base['hand_L'][1]
    C = {}
    # idle: breathe, a slow sway of the weight
    C['idle'] = [(0, {}),
                 (12, {'chest': (0, -1.5, 1.5), 'head': (1, 1.5, -1.5), 'hips@': (0, 0, -0.03), 'arm_L': (2, 0, 0),
                       'arm_R': (-2, 0, 0), 'hand_L': (0, -2, 0), 'hand_R': (0, -2, 0), 'hips': (0, 0, 1)}),
                 (24, {'chest': (0, -2.5, 0), 'head': (0, 3, 0), 'hips@': (0, 0, -0.05), 'arm_L': (3, 0, 0),
                       'arm_R': (-3, 0, 0), 'hand_L': (0, -3, 0), 'hand_R': (0, -3, 0)}),
                 (36, {'chest': (0, -1.5, -1.5), 'head': (-1, 1.5, 1.5), 'hips@': (0, 0, -0.03), 'arm_L': (2, 0, 0),
                       'arm_R': (-2, 0, 0), 'hand_L': (0, -2, 0), 'hand_R': (0, -2, 0), 'hips': (0, 0, -1)}),
                 (48, {})]
    # walk: 24 frames a cycle. The knee bends as its leg swings through.
    armsw = 6 if (staff or cls in ('warrior', 'paladin')) else 16
    def walk(f, ph, amp=24, bob=0.07, lean=4):
        s, c = math.sin(ph), math.cos(ph)
        return (f, {'leg_L': (0, -amp * s - 6 * max(0, c), 0), 'leg_R': (0, amp * s - 6 * max(0, -c), 0),
                    'shin_L': (0, 6 + 46 * max(0, c) ** 1.3, 0), 'shin_R': (0, 6 + 46 * max(0, -c) ** 1.3, 0),
                    'arm_L': (0, 20 * s, 0), 'arm_R': (0, -armsw * s, 0),
                    'hand_L': (0, -8 + 8 * s, 0), 'hand_R': (0, -4 - 4 * s if not staff else 0, 0),
                    'hips': (0, lean, -5 * s), 'chest': (0, 1, 9 * s), 'head': (0, -lean, -4 * s),
                    'hips@': (0, 0, bob * math.cos(2 * ph) - bob - 0.03)})
    C['walk'] = [walk(f, 2 * pi * f / 24) for f in (0, 3, 6, 9, 12, 15, 18, 21, 24)]
    # run (flee): fast, leaning, arms flung up in a panic
    def run(f, ph):
        s, c = math.sin(ph), math.cos(ph)
        return (f, {'leg_L': (0, -40 * s - 14 * max(0, c), 0), 'leg_R': (0, 40 * s - 14 * max(0, -c), 0),
                    'shin_L': (0, 12 + 80 * max(0, c) ** 1.2, 0), 'shin_R': (0, 12 + 80 * max(0, -c) ** 1.2, 0),
                    'arm_L!': (38 + 14 * s, -138 + 16 * s, 0), 'arm_R!': (-38 + 14 * s, -138 - 16 * s, 0),
                    'hand_L!': (18 * s, -38, 0), 'hand_R!': (18 * s, -38, 0),
                    'hips': (0, 15, -7 * s), 'chest': (0, 7, 11 * s), 'head': (7 * s, -12, 0),
                    'hips@': (0, 0, 0.12 * abs(c) - 0.1)})
    C['run'] = [run(f, 2 * pi * f / 16) for f in (0, 2, 4, 6, 8, 10, 12, 14, 16)]
    if staff:   # the staff is carried upright, the other arm flails
        for f, pose in C['run']:
            s, c = math.sin(2 * pi * f / 16), math.cos(2 * pi * f / 16)
            pose['arm_R!'] = (-22, -46 - 14 * s, 0)
            pose['hand_R!'] = (0, -52 + 8 * s, 0)
            if cls != 'druid':   # a long robe: shorter strides, the heels stay under the hem
                pose.update({'leg_L': (0, -30 * s - 8 * max(0, c), 0), 'leg_R': (0, 30 * s - 8 * max(0, -c), 0),
                             'shin_L': (0, 10 + 34 * max(0, c) ** 1.2, 0), 'shin_R': (0, 10 + 34 * max(0, -c) ** 1.2, 0)})
    # melee: wind up, strike on frame 9 (dual: 7 and 10), recover (18 frames)
    if dual:
        C['attack_melee'] = [
            (0, {}),
            (4, {'arm_R': (-10, 55, 0), 'hand_R': (0, -40, 0), 'arm_L': (0, -25, 0), 'chest': (0, -3, -20),
                 'hips': (0, 0, -6), 'leg_R': (0, 8, 0), 'shin_R': (0, 8, 0)}),
            (7, {'arm_R': (14, -62, 14), 'hand_R': (0, 38, 0), 'arm_L': (8, 42, 0), 'hand_L': (0, -38, 0),
                 'chest': (0, 10, 24), 'hips': (0, 6, 7), 'leg_L': (0, -14, 0), 'shin_L': (0, 20, 0), 'leg_R': (0, 12, 0),
                 'hips@': (0, 0, -0.12)}),
            (10, {'arm_L': (-14, -62, -14), 'hand_L': (0, 38, 0), 'arm_R': (0, 30, 0), 'hand_R': (0, -30, 0),
                  'chest': (0, 10, -24), 'hips': (0, 6, -7), 'leg_L': (0, -14, 0), 'shin_L': (0, 20, 0),
                  'leg_R': (0, 12, 0), 'hips@': (0, 0, -0.12)}),
            (14, {'arm_L': (0, -25, 0), 'arm_R': (0, -15, 0), 'chest': (0, 3, -4), 'leg_L': (0, -6, 0),
                  'shin_L': (0, 8, 0), 'hips@': (0, 0, -0.04)}),
            (18, {})]
    else:
        C['attack_melee'] = [
            (0, {}),
            (5, {'arm_R!': (-28, -150, 0), 'hand_R!': (0, -78, 0), 'chest': (0, -12, -18), 'head': (0, 6, 10),
                 'hips': (0, -2, -5), 'hips@': (0, 0, 0.04), 'arm_L': (0, 12, 0)}),
            (9, {'arm_R!': (4, -38, 6), 'hand_R!': (0, -8, 0), 'chest': (0, 20, 24), 'hips': (0, 9, 6),
                 'head': (0, -14, -10), 'hips@': (0, 0, -0.16), 'leg_L': (0, -16, 0), 'shin_L': (0, 22, 0),
                 'leg_R': (0, 10, 0), 'arm_L': (0, 22, 0)}),
            (13, {'arm_R!': (0, -30, 4), 'hand_R!': (0, -18, 0), 'chest': (0, 12, 12), 'hips': (0, 5, 3),
                  'hips@': (0, 0, -0.1), 'leg_L': (0, -10, 0), 'shin_L': (0, 14, 0), 'leg_R': (0, 6, 0)}),
            (18, {})]
    # ranged
    if cls == 'hunter':   # raise the bow, draw to the cheek (10), loose (12), lower
        C['attack_ranged'] = [
            (0, {}),
            (4, {'arm_L!': (10, -72, 0), 'hand_L!': (0, -14, 0), 'arm_R!': (-10, -62, 30), 'hand_R!': (0, -60, 40),
                 'chest': (0, 0, 12)}),
            (10, {'arm_L!': (4, -88, 22), 'hand_L!': (0, -2, 0), 'arm_R!': (-48, -78, 26), 'hand_R!': (0, -118, 30),
                  'chest': (0, -3, 30), 'head': (0, 0, -24), 'hips': (0, 0, 8)}),
            (12, {'arm_L!': (4, -88, 22), 'hand_L!': (0, -2, 0), 'arm_R!': (-62, -70, 20), 'hand_R!': (0, -70, 20),
                  'chest': (0, -5, 32), 'head': (0, 0, -26), 'hips': (0, 0, 8)}),
            (20, {})]
    else:   # a thrust of the staff (or the weapon hand) and an open palm
        C['attack_ranged'] = [
            (0, {}),
            (5, {'arm_R': (-6, 24, 0), 'hand_R': (0, -14, 0), 'arm_L': (0, -50, 0), 'hand_L': (0, -30, 0),
                 'chest': (0, -8, -16), 'hips@': (0, 0, 0.03)}),
            (9, {'arm_R': (4, -46, 0), 'hand_R': (0, 30, 0), 'arm_L': (-8, -66, 0), 'hand_L': (0, -4, 0),
                 'chest': (0, 12, 16), 'hips': (0, 5, 0), 'hips@': (0, 0, -0.1), 'leg_L': (0, -10, 0),
                 'shin_L': (0, 14, 0), 'leg_R': (0, 6, 0)}),
            (13, {'arm_R': (2, -38, 0), 'hand_R': (0, 22, 0), 'arm_L': (-5, -44, 0), 'hand_L': (0, -10, 0),
                  'chest': (0, 6, 8), 'hips@': (0, 0, -0.05)}),
            (20, {})]
    # cast: a channel, loops: both hands forward, a little shiver and float
    def cast(f, k):
        w = math.sin(k) * 4
        return (f, {'arm_L': (-6, -62 + w, 0), 'arm_R': (2, -44 - w, 0), 'hand_L': (0, -20, 0), 'hand_R': (0, 30, 0),
                    'chest': (0, -5, 0), 'head': (0, -7 + w * 0.5, 0), 'hips@': (0, 0, 0.1 + 0.05 * math.sin(k)),
                    'leg_L': (0, 4, 0), 'leg_R': (0, 6, 0), 'shin_L': (0, 10, 0), 'shin_R': (0, 14, 0)})
    C['cast'] = [(0, {})] + [cast(f, 2 * pi * f / 24) for f in (4, 8, 12, 16, 20)] + [(24, {})]
    # heal: arms raised high and wide, face up, a little lift (loops)
    def heal(f, k):
        w = math.sin(k)
        return (f, {'arm_L!': (40 + 5 * w, -128, 0), 'arm_R!': (-40 - 5 * w, -128, 0), 'hand_L!': (0, -24, 0),
                    'hand_R!': (0, -24 + (38 if staff else 0), 0), 'chest': (0, -10, 0), 'head': (0, -18, 0),
                    'hips@': (0, 0, 0.12 + 0.07 * w), 'leg_L': (0, 4, 0), 'leg_R': (0, 6, 0), 'shin_L': (0, 10, 0),
                    'shin_R': (0, 14, 0)})
    C['heal'] = [(0, {})] + [heal(f, 2 * pi * f / 24) for f in (4, 8, 12, 16, 20)] + [(24, {})]
    # stunned: dizzy wobble, arms dangling, knees soft (loops)
    def stun(f, k):
        c, s = math.cos(k), math.sin(k)
        return (f, {'head': (13 * c, 10 * s + 6, 0), 'chest': (6 * s, 8 + 5 * c, 0), 'hips': (3 * c, -3, 0),
                    'arm_L!': (16 + 6 * s, 10, 0), 'arm_R!': (-16 + 6 * s, 10, 0), 'hand_L!': (0, -18, 0),
                    'hand_R!': (0, -18, 0), 'leg_L': (4, -10, 0), 'leg_R': (-4, -10, 0), 'shin_L': (0, 22, 0),
                    'shin_R': (0, 22, 0), 'hips@': (0, 0, -0.14)})
    C['stunned'] = [stun(f, 2 * pi * f / 24) for f in (0, 3, 6, 9, 12, 15, 18, 21, 24)]
    if staff:   # leaning on the staff
        for f, pose in C['stunned']:
            k = 2 * pi * f / 24
            pose['arm_R!'] = (-20 + 4 * math.sin(k), -12 + 4 * math.cos(k), 0)
            pose['hand_R!'] = (0, -62 - 5 * math.cos(k), 0)
    # death: knocked back, flat on the back, a small bounce, still (hold the last frame). The forearms roll so the
    # weapons lie flat.
    tw = twl = 80
    if cls == 'warrior':   # roll the shield arm until the shield lies face up
        _, nn, _ = shield_frame(base)
        n_r = hand_xf(1, base).inverted().to_3x3() @ nn
        twl = max(range(-180, 180, 5), key=lambda t: ((eul((62, 6, 0)) @ eul((14, 0, t))).to_3x3() @ n_r).x)
    flat = {'arm_L!': (62, 6, 0), 'arm_R!': (-52, 6, 0), 'hand_L!': (14, 0, twl), 'hand_R!': (-24, 0, -tw),
            'leg_L!': (9, -4, 0), 'leg_R!': (-13, -9, 0), 'shin_L': (0, 5, 0), 'shin_R': (0, 16, 0)}
    C['death'] = [
        (0, {}),
        (5, {'root': (0, -24, 0), 'chest': (0, -14, 0), 'head': (0, -18, 0), 'arm_L': (40, -30, 0),
             'arm_R': (-40, -30, 0), 'root@': (0, 0, 0.1), 'leg_L': (0, -20, 0), 'shin_L': (0, 30, 0),
             'leg_R': (0, -8, 0), 'shin_R': (0, 20, 0)}),
        (14, dict(flat, **{'root': (0, -90, 0), 'root@': (0, 0, lie), 'head': (0, 8, 0), 'chest': (0, 3, 0)})),
        (18, dict(flat, **{'root': (0, -86, 0), 'root@': (0, 0, lie + 0.22), 'head': (0, 2, 0), 'arm_L!': (60, -12, 0),
                           'arm_R!': (-50, -12, 0), 'leg_L!': (9, -14, 0), 'leg_R!': (-13, -20, 0),
                           'shin_L': (0, 16, 0), 'shin_R': (0, 28, 0)})),
        (24, dict(flat, **{'root': (0, -90, 0), 'root@': (0, 0, lie), 'head': (6, 9, 0), 'chest': (0, 2, 0)}))]
    return C, base


# ------------------------------------------------------------------------------------------------ build + export

HARD = ('metal', 'gold', 'blade', 'plate', 'steel', 'gem', 'glow', 'horn', 'bone', 'wood', 'staff', 'frost', 'painted')
MID = ('leather', 'boots', 'strap', 'belt')


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = FPS
    sc.unit_settings.scale_length = 1.0


def finish(B, cls, colors, scale=1.0, lie=0.55, glow=None, ao=True):
    """The builder's mesh → a skinned object on hero_rig with the nine clips. colors: {material: hex}; glow:
    {material: (hex, strength)}. Returns (armature, object, triangles)."""
    sc = bpy.context.scene
    bm = B.bm
    scale *= FIG
    low = [BI[b] for b in LOWER]
    for v in bm.verts:
        d = v[B.dl]
        wl = sum(d[i] for i in low if i in d)
        v.co.z = wl * leg_z(v.co.z) + (1 - wl) * (v.co.z + LEG_UP)
        v.co *= scale
    # hard materials get split normals at their edges; cloth and skin stay soft
    for e in bm.edges:
        if len(e.link_faces) != 2:
            continue
        mn = B.mats[e.link_faces[0].material_index]
        lim = 34 if mn.startswith(HARD) else 52 if mn.startswith(MID) else 78
        if e.link_faces[0].material_index != e.link_faces[1].material_index:
            lim = min(lim, 50)
        if e.calc_face_angle(0) > math.radians(lim):
            e.smooth = False
    me = bpy.data.meshes.new('hero_' + cls)
    bm.to_mesh(me)
    bm.free()
    glow = glow or {}
    for name in B.mats:
        if name in glow:
            me.materials.append(mat(name, glow[name][0], emit=glow[name][0], emit_strength=glow[name][1]))
        else:
            me.materials.append(mat(name, colors[name]))
    ob = bpy.data.objects.new('hero_' + cls, me)
    sc.collection.objects.link(ob)
    for b in BONE_NAMES:
        ob.vertex_groups.new(name=b)
    # vertex colours: each part's tint, a ground-to-top gradient, dirt at the hems, then baked ambient occlusion
    tint = [tuple(d.vector) for d in me.attributes['tint'].data]
    H = 6.4 * scale / FIG * 1.0

    def fn(co, n, vi, mn):
        t = tint[vi]
        g = 0.84 + 0.16 * sstep(0.0, 2.6 * scale, co.z) + 0.05 * max(0.0, n.z) * sstep(3.0 * scale, H, co.z)
        r, gg, b = t[0] * g, t[1] * g, t[2] * g
        if not mn.startswith(('metal', 'gold', 'blade', 'skin', 'glow', 'eye', 'sclera')):   # worn, uneven dye
            nz = math.sin(co.x * 5.1 + co.z * 3.3) * math.sin(co.y * 4.7 - co.z * 2.9) + 0.5 * math.sin(co.x * 11 + co.y * 13 + co.z * 9)
            k = 1 - 0.05 * (nz + 1)
            r, gg, b = r * k, gg * k, b * k
        if mn.startswith(('cloth', 'boots', 'leather', 'fur', 'robe', 'cape')):
            d = 1 - sstep(0.15 * scale, 1.1 * scale, co.z)      # road dust low down
            r, gg, b = r * (1 - 0.10 * d), gg * (1 - 0.16 * d), b * (1 - 0.26 * d)
        if mn.startswith(('glow', 'eye', 'sclera')):
            return (1, 1, 1)
        return (min(r, 1), min(gg, 1), min(b, 1))
    paint(ob, fn)
    me.attributes.remove(me.attributes['tint'])
    if ao:
        bake_ao([ob], samples=20, dist=1.3 * scale, strength=0.62, floor_z=0.0, bias=0.015)
    ca = me.color_attributes['Color']
    mats = [s.material.name for s in ob.material_slots]
    for poly in me.polygons:
        keep = mats[poly.material_index].startswith(('glow', 'eye'))
        for li in poly.loop_indices:
            c = ca.data[li].color
            ca.data[li].color = (1, 1, 1, 1) if keep else (max(c[0], 0.36), max(c[1], 0.36), max(c[2], 0.36), 1)
    # the rig
    ad = bpy.data.armatures.new('hero_rig')
    arm = bpy.data.objects.new('hero_rig', ad)
    sc.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    for name, h, t, par in BONES:
        eb = ad.edit_bones.new(name)
        up = (lambda p: V((p[0], p[1], leg_z(p[2])))) if name in LOWER else (lambda p: V((p[0], p[1], p[2] + LEG_UP)))
        eb.head = up(h) * scale
        eb.tail = up(t) * scale
        eb.roll = 0
        if par:
            eb.parent = ad.edit_bones[par]
            eb.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    ob.parent = arm
    mod = ob.modifiers.new('rig', 'ARMATURE')
    mod.object = arm
    # clips
    arm.animation_data_create()
    clips, base = clips_for(cls, lie)
    if True:   # root motion heights scale with the body
        for keys in clips.values():
            for _, pose in keys:
                for k in list(pose):
                    if k.endswith('@'):
                        pose[k] = tuple(x * scale for x in pose[k])
    acts = [make_clip(arm, n, clips[n], base) for n in CLIP_ORDER]
    # leave idle on the rig, every action stashed in its own NLA track so the exporter sees them all
    arm.animation_data.action = None
    for a in acts:
        tr = arm.animation_data.nla_tracks.new()
        tr.name = a.name
        tr.strips.new(a.name, int(a.frame_range[0]), a)
        tr.mute = True
    arm.animation_data.action = acts[0]
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    return arm, ob, tris, acts


def set_clip(arm, act, frame):
    ad = arm.animation_data
    ad.action = act
    if hasattr(ad, 'action_slot') and act.slots:
        ad.action_slot = act.slots[0]
    bpy.context.scene.frame_set(int(frame))
