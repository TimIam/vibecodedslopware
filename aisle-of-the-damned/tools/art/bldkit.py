"""Building kit for the second art pass (tools/art/bld_a.py): shapes with worn edges, real UVs in metres, painted
vertex colours and baked ambient occlusion, plus parts modelled in Sculta (tools/art/sculta/houses-a/*.sculta).

A model is one mesh. Every face carries its own UV (1 unit = 1 m, U along the course or grain, V up), a paint colour
and a material name (`srf_*` for js/surfaces.js, `glow_*` emissive). Blender space: Z up, the front is -Y.
Colours are written as sRGB hex and turned to linear at the end, after the dirt, the moss and the occlusion pass.
"""
import bpy, math, os, random, sys
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree

TAU = math.tau


def srgb(h):
    if isinstance(h, str):
        h = h.lstrip('#')
        return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(h)


def lin(v):
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def mix(a, b, t):
    a, b = srgb(a), srgb(b)
    t = max(0.0, min(1.0, t))
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def mul(c, k):
    c = srgb(c)
    return tuple(v * k for v in c)


def sm(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def ns(x, y=0.0, z=0.0, f=1.0):
    return noise.noise(Vector((x * f, y * f, z * f)))


# emissive materials (the names js/scenery.js knows): colour, strength
GLOWS = {
    'glow_warm': ('#ffa646', 1.5), 'glow_fire': ('#ff7a22', 3.6), 'glow_green': ('#8dff7a', 2.4), 'glow_red': ('#ff4a3a', 2.6),
    'glow_white': ('#f4f8ff', 2.6), 'glow_cyan': ('#6af0ff', 2.6),
}
METAL = {'srf_copper': (0.35, 0.5), 'srf_brass': (0.4, 0.42), 'srf_iron': (0.35, 0.55), 'srf_gold': (0.5, 0.35)}
_mats = {}


def material(name):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    if name.startswith('glow_'):
        c, s = GLOWS[name]
        c = tuple(lin(v) for v in srgb(c))
        b.inputs['Base Color'].default_value = (*(v * 0.35 for v in c), 1)      # by day it is a warm pane, not a lamp
        b.inputs['Emission Color'].default_value = (*c, 1)
        b.inputs['Emission Strength'].default_value = s
        b.inputs['Roughness'].default_value = 0.6
    else:
        mt, r = METAL.get(name, (0.0, 0.86))
        b.inputs['Metallic'].default_value = mt
        b.inputs['Roughness'].default_value = r
        vc = m.node_tree.nodes.new('ShaderNodeVertexColor')
        vc.layer_name = 'Col'
        m.node_tree.links.new(vc.outputs['Color'], b.inputs['Base Color'])
        m.use_backface_culling = not name.endswith(('cloth', 'canvas', 'paper', 'leaf'))
    _mats[name] = m
    return m


# ---------------------------------------------------------------- parts made in Sculta
PARTS = {}


GLYPHS = {
    '0': '01110 10001 10001 10001 10001 10001 01110', '1': '00100 01100 00100 00100 00100 00100 01110', '2': '01110 10001 00001 00110 01000 10000 11111',
    '3': '11110 00001 00001 01110 00001 00001 11110', '4': '00010 00110 01010 10010 11111 00010 00010', '5': '11111 10000 11110 00001 00001 10001 01110',
    '7': '11111 00001 00010 00100 01000 01000 01000', '9': '01110 10001 10001 01111 00001 00010 01100', '-': '00000 00000 00000 11111 00000 00000 00000',
    '.': '00 00 00 00 00 11 11', 'O': '01110 10001 10001 10001 10001 10001 01110', 'P': '11110 10001 10001 11110 10000 10000 10000',
    'E': '11111 10000 10000 11110 10000 10000 11111', 'N': '10001 11001 10101 10101 10011 10001 10001', 'S': '01111 10000 10000 01110 00001 00001 11110',
    'A': '01110 10001 10001 11111 10001 10001 10001', 'L': '10000 10000 10000 10000 10000 10000 11111',
}
SIGNS = {'t_open': ('OPEN', 0.34), 't_1': ('1', 0.85), 't_2': ('2', 0.85), 't_50': ('-50', 0.42), 't_499': ('4.99', 0.42), 't_sale': ('SALE', 0.42), 't_00': ('0.00', 0.42),
         't_d0': ('0', 0.9), 't_d3': ('3', 0.9), 't_d4': ('4', 0.9), 't_d7': ('7', 0.9), 't_d9': ('9', 0.9)}


def sign(text, height):
    """Till-receipt lettering, painted on: a flat, upright, centred run of rectangles facing +Z, as few as will do."""
    cells, x = set(), 0
    for ch in text:
        rows = GLYPHS[ch].split()
        for r, row in enumerate(rows):
            for c, b in enumerate(row):
                if b == '1':
                    cells.add((x + c, 6 - r))
        x += len(rows[0]) + 1
    w, k = x - 1, height / 7
    vs, fs = [], []
    while cells:
        best = None
        for (a, b) in sorted(cells):
            h = 1
            while (a, b + h) in cells:
                h += 1
            q = 1
            while (a + q, b) in cells:
                q += 1
            for p in ((q, 1), (1, h)):
                if best is None or p[0] * p[1] > best[2] * best[3]:
                    best = (a, b, *p)
        a, b, q, h = best
        cells -= {(a + i, b + j) for i in range(q) for j in range(h)}
        o = len(vs)
        vs += [Vector(((a + i - w / 2) * k, (b + j - 3.5) * k, 0.0)) for i, j in ((0, 0), (q, 0), (q, h), (0, h))]
        fs.append([o, o + 1, o + 2, o + 3])
    return vs, fs


def load_parts(folder):
    """Every named part of every .glb in folder -> PARTS[name] = (verts, faces). Sculta writes Z up; the glTF
    importer brings it back, so the parts are in the coordinates of the .sculta source."""
    PARTS.update({k: sign(*v) for k, v in SIGNS.items()})
    for f in sorted(os.listdir(folder)):
        if not f.endswith('.glb'):
            continue
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(folder, f))
        for o in [o for o in bpy.data.objects if o not in before]:
            if o.type == 'MESH':
                me, mw = o.data, o.matrix_world.copy()
                # weld: the glTF has split normals
                key, idx, vs = {}, [], []
                for v in me.vertices:
                    p = mw @ v.co
                    k = (round(p.x, 4), round(p.y, 4), round(p.z, 4))
                    if k not in key:
                        key[k] = len(vs); vs.append(p)
                    idx.append(key[k])
                fs = []
                for p in me.polygons:
                    q = [idx[i] for i in p.vertices]
                    if len(set(q)) == len(q):
                        fs.append(q)
                nm = o.name.split('.')[0]
                PARTS[nm] = (vs, fs)
        for o in [o for o in bpy.data.objects if o not in before]:
            bpy.data.objects.remove(o, do_unlink=True)


class B:
    """A building being put together."""
    FACE = {'-y': 0, '+x': 90, '+y': 180, '-x': -90}

    def __init__(self, name, seed=1):
        self.name = name
        self.V, self.F, self.U, self.C, self.M, self.S = [], [], [], [], [], []
        self.stack = [Matrix.Identity(4)]
        self.low = []
        self.r = random.Random(sum(ord(c) * (i + 3) for i, c in enumerate(name)) + seed)
        self.prof = {} if os.environ.get('BLDPROF') else None

    # ---- transforms
    def at(self, loc=(0, 0, 0), rz=0.0, rot=None, s=1.0):
        me = self
        m = Matrix.Translation(loc)
        if rot:
            m = m @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
        if rz:
            m = m @ Matrix.Rotation(math.radians(rz), 4, 'Z')
        if s != 1.0:
            m = m @ Matrix.Diagonal((*(s if isinstance(s, (tuple, list)) else (s, s, s)), 1))

        class _C:
            def __enter__(c):
                me.stack.append(me.stack[-1] @ m)

            def __exit__(c, *e):
                me.stack.pop()
        return _C()

    def wall(self, face, off):
        """Work on a wall: x runs along it (left to right seen from outside), -y points out, y = 0 is its surface."""
        a = math.radians(self.FACE[face])
        d = Vector((math.sin(a), -math.cos(a), 0)) * off
        return self.at(d, rz=self.FACE[face])

    # ---- the one way geometry gets in
    def emit(self, pts, faces, uvs, cols, mat='srf_plaster', smooth=False):
        """uvs, cols: per face, per corner."""
        M = self.stack[-1]
        if self.prof is not None:
            f, p = sys._getframe(1), []
            while f and len(p) < 5:
                p.append(f.f_code.co_name); f = f.f_back
            p = [q for q in p if q not in ('sheet', 'sweep', 'boss', 'bar', '<lambda>', '_', 'main', '<module>', 'poly')] or [sys._getframe(1).f_code.co_name]
            self.prof[p[-1]] = self.prof.get(p[-1], 0) + sum(len(q) - 2 for q in faces)
        flip = M.determinant() < 0
        o = len(self.V)
        self.V.extend(M @ Vector(p) for p in pts)
        for f, u, c in zip(faces, uvs, cols):
            if flip:
                f, u, c = f[::-1], u[::-1], c[::-1]
            self.F.append([i + o for i in f]); self.U.append(u); self.C.append(c); self.M.append(mat); self.S.append(smooth)

    def under(self, x0, x1, y0, y1, z):
        """An underside where lids() finds none: a rectangle facing down, never seen, only drawn into the shadow map."""
        M = self.stack[-1]
        q = [M @ Vector(p) for p in ((x0, y0, z), (x0, y1, z), (x1, y1, z), (x1, y0, z))]
        self.low.append(q if (q[1] - q[0]).cross(q[2] - q[0]).z < 0 else q[::-1])

    def veil(self, x0, x1, z0, z1, y):
        """The back of something that hangs free, facing local +y: the same for a wall of light behind it."""
        M = self.stack[-1]
        self.low.append([M @ Vector(p) for p in ((x1, y, z0), (x0, y, z0), (x0, y, z1), (x1, y, z1))])

    def tone(self, col, jit=0.05):
        """The part's own shade: a little lighter or darker, a little warmer or cooler."""
        c, r = srgb(col), self.r
        k, w = 1 + (r.random() * 2 - 1) * jit, (r.random() * 2 - 1) * jit * 0.5
        return (c[0] * k * (1 + w), c[1] * k, c[2] * k * (1 - w))

    # ---- surfaces from a function
    def sheet(self, P, nu, nv, su, sv, col, mat, smooth=True, flip=False, uv0=(0, 0), jit=0.0, wrap=False):
        """P(i/nu, j/nv) -> point; su, sv: metres covered; col: hex or fn(u, v) -> colour."""
        pts = [P(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
        W = nu + 1
        fs, us, cs = [], [], []
        base = None if callable(col) else self.tone(col, jit)
        cc = [col(i / nu, j / nv) if base is None else base for j in range(nv + 1) for i in range(nu + 1)]
        for j in range(nv):
            for i in range(nu):
                q = [j * W + i, j * W + i + 1, (j + 1) * W + i + 1, (j + 1) * W + i]
                u = [(uv0[0] + su * a / nu, uv0[1] + sv * b / nv) for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]
                if (Vector(pts[q[0]]) - Vector(pts[q[1]])).length < 1e-6:
                    q, u = q[1:], u[1:]
                elif (Vector(pts[q[2]]) - Vector(pts[q[3]])).length < 1e-6:
                    q, u = q[:3], u[:3]
                c = [srgb(cc[k]) for k in q]
                if flip:
                    q, u, c = q[::-1], u[::-1], c[::-1]
                fs.append(q); us.append(u); cs.append(c)
        self.emit(pts, fs, us, cs, mat, smooth)

    def poly(self, pts, col, mat, uv=None, smooth=False, jit=0.0, two=False):
        c = self.tone(col, jit)
        if uv is None:
            n = (Vector(pts[1]) - Vector(pts[0])).cross(Vector(pts[2]) - Vector(pts[0]))
            uv = [self._proj(Vector(p), n) for p in pts]
        self.emit(pts, [list(range(len(pts)))], [uv], [[c] * len(pts)], mat, smooth)
        if two:
            self.emit(pts, [list(range(len(pts)))[::-1]], [uv[::-1]], [[mul(c, 0.8)] * len(pts)], mat, smooth)

    @staticmethod
    def _proj(p, n):
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        if az >= ax and az >= ay:
            return (p.x, p.y)
        return (p.x, p.z) if ay >= ax else (p.y, p.z)

    # ---- worn solids
    def sweep(self, path, sec, col, mat, up=(0, 0, 1), scale=None, caps=True, edge=1.16, jit=0.07, smooth=True, grad=None, uoff=None):
        """An outline sec (list of (x, y, is_edge)) carried along path. is_edge corners are painted lighter: worn."""
        path = [Vector(p) for p in path]
        n, k = len(path), len(sec)
        up = Vector(up)
        pts, dist = [], [0.0]
        for i, p in enumerate(path):
            t = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized()
            if i:
                dist.append(dist[-1] + (p - path[i - 1]).length)
            s = t.cross(up)
            s = s.normalized() if s.length > 1e-4 else Vector((1, 0, 0))
            u = s.cross(t).normalized()
            f = 1.0 if scale is None else (scale[i] if isinstance(scale, (list, tuple)) else scale)
            for q in sec:
                pts.append(p + s * q[0] * f + u * q[1] * f)
        per = [0.0]
        for a in range(k):
            b = (a + 1) % k
            per.append(per[-1] + math.hypot(sec[b][0] - sec[a][0], sec[b][1] - sec[a][1]))
        base = self.tone(col, jit)
        uo, vo = (self.r.random() * 7, self.r.random() * 7) if uoff is None else uoff
        fs, us, cs = [], [], []

        def cc(i, a):
            g = 1.0 if grad is None else grad[0] + (grad[1] - grad[0]) * (i / (n - 1))
            return mul(base, g * (edge if len(sec[a]) > 2 and sec[a][2] else 1.0))
        for i in range(n - 1):
            for a in range(k):
                b = (a + 1) % k
                fs.append([i * k + a, (i + 1) * k + a, (i + 1) * k + b, i * k + b])
                us.append([(uo + dist[i], vo + per[a]), (uo + dist[i + 1], vo + per[a]), (uo + dist[i + 1], vo + per[a + 1]), (uo + dist[i], vo + per[a + 1])])
                cs.append([cc(i, a), cc(i + 1, a), cc(i + 1, b), cc(i, b)])
        if caps:
            for i, rev in ((0, False), (n - 1, True)):
                q = [i * k + a for a in range(k)]
                u = [(uo + s[0], vo + s[1]) for s in sec]
                c = [mul(base, 0.95 * (edge if len(s) > 2 and s[2] else 1.0)) for s in sec]
                if rev:
                    q, u, c = q[::-1], u[::-1], c[::-1]
                fs.append(q); us.append(u); cs.append(c)
        self.emit(pts, fs, us, cs, mat, smooth)

    @staticmethod
    def oct(w, h, ch):
        a, b = w / 2, h / 2
        c = min(ch, a * 0.8, b * 0.8)
        return [(a, -b + c, 1), (a, b - c, 1), (a - c, b, 1), (-a + c, b, 1), (-a, b - c, 1), (-a, -b + c, 1), (-a + c, -b, 1), (a - c, -b, 1)]

    @staticmethod
    def rect(w, h):
        a, b = w / 2, h / 2
        return [(a, -b), (a, b), (-a, b), (-a, -b)]

    def beam(self, p0, p1, w, h, col, mat='srf_timber', up=(0, 0, 1), ch=0.03, bow=None, n=1, scale=None, jit=0.08, caps=True, edge=1.18):
        """A squared timber from p0 to p1; bow: a vector the middle is pushed by."""
        p0, p1 = Vector(p0), Vector(p1)
        if abs((p1 - p0).normalized().dot(Vector(up))) > 0.95:
            up = (0, 1, 0)
        if bow is not None and n == 1:
            n = 3
        path = [p0.lerp(p1, i / n) + (Vector(bow) * math.sin(math.pi * i / n) if bow is not None else Vector()) for i in range(n + 1)]
        self.sweep(path, self.oct(w, h, ch) if ch else self.rect(w, h), col, mat, up=up, scale=scale, jit=jit, caps=caps, edge=edge)

    def box(self, size, loc, col, mat='srf_timber', rot=None, ch=0.03, taper=1.0, jit=0.06, **kw):
        """A chamfered block. The long side is the grain. taper: the top's size over the bottom's."""
        sx, sy, sz = size
        with self.at(loc, rot=rot):
            if taper != 1.0 or (sz >= sx and sz >= sy):
                sec = self.oct(sx, sy, ch) if ch else self.rect(sx, sy)
                self.sweep([(0, 0, -sz / 2), (0, 0, sz / 2)], sec, col, mat, up=(0, 1, 0), scale=[1.0, taper], jit=jit, **kw)
            elif sx >= sy:
                self.beam((-sx / 2, 0, 0), (sx / 2, 0, 0), sy, sz, col, mat, ch=ch, jit=jit, **kw)
            else:
                self.beam((0, -sy / 2, 0), (0, sy / 2, 0), sx, sz, col, mat, ch=ch, jit=jit, **kw)

    def boss(self, x0, x1, z0, z1, d, col, mat, y=0.0, ch=0.03, jit=0.08, wob=0.0, edge=1.12, back=False, grain='x', smooth=True):
        """A block standing d out of a wall (local -y), front edges worn: stones, frames, planks, plates. 18 triangles."""
        r = self.r
        w = lambda: (r.random() * 2 - 1) * wob
        c = min(ch, (x1 - x0) * 0.4, (z1 - z0) * 0.4, d * 0.9)
        q = [(x0 + w(), z0 + w()), (x1 + w(), z0 + w()), (x1 + w(), z1 + w()), (x0 + w(), z1 + w())]
        mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
        ins = [(a + math.copysign(c, mx - a), b + math.copysign(c, mz - b)) for a, b in q]
        dd = d * (1 + w() * 2)
        pts = [(a, y, b) for a, b in q] + [(a, y - dd + c, b) for a, b in q] + [(a, y - dd, b) for a, b in ins]
        fs = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 9, 8], [5, 6, 10, 9], [6, 7, 11, 10], [7, 4, 8, 11], [8, 9, 10, 11]]
        if back:
            fs.append([3, 2, 1, 0])
        base = self.tone(col, jit)
        uo, vo = r.random() * 5, r.random() * 5
        if grain == 'x':
            uv = lambda p: (uo + p[0] + p[1], vo + p[2] + p[1] * 0.5)
        else:
            uv = lambda p: (uo + p[2] + p[1], vo + p[0] + p[1] * 0.5)
        cc = [mul(base, 0.92)] * 4 + [mul(base, edge)] * 4 + [mul(base, 1.0 + 0.03 * i) for i in range(4)]
        self.emit(pts, fs, [[uv(pts[i]) for i in f] for f in fs], [[cc[i] for i in f] for f in fs], mat, smooth)

    def bar(self, x0, x1, z0, z1, d, col, mat, y=0.0, jit=0.06):
        """A thin glazing bar or batten: the front and the two long sides, 6 triangles."""
        c = self.tone(col, jit)
        if x1 - x0 > z1 - z0:
            pts = [(x0, y, z0), (x1, y, z0), (x1, y - d, z0), (x0, y - d, z0), (x0, y - d, z1), (x1, y - d, z1), (x1, y, z1), (x0, y, z1)]
            uv = lambda p: (p[0], p[2] - p[1])
        else:
            pts = [(x0, y, z1), (x0, y, z0), (x0, y - d, z0), (x0, y - d, z1), (x1, y - d, z1), (x1, y - d, z0), (x1, y, z0), (x1, y, z1)]
            uv = lambda p: (p[2], p[0] - p[1])
        fs = [[0, 1, 2, 3], [3, 2, 5, 4], [4, 5, 6, 7]]
        self.emit(pts, fs, [[uv(pts[i]) for i in f] for f in fs], [[mul(c, k)] * 4 for k in (0.8, 1.05, 0.95)], mat, False)

    def lathe(self, prof, loc, col, mat, seg=10, rot=None, uvr=None, jit=0.05, smooth=True, squash=(1, 1), turn=0.0):
        """prof: [(radius, height, colour or None), ...] bottom to top."""
        base = self.tone(col, jit)
        rm = uvr or max(p[0] for p in prof)
        ln = [0.0]
        for a, b in zip(prof, prof[1:]):
            ln.append(ln[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
        cols = [self.tone(p[2], 0) if len(p) > 2 and p[2] is not None else base for p in prof]
        n = len(prof) - 1

        def P(u, v):
            i = round(v * n); a = turn + u * TAU
            return (math.cos(a) * prof[i][0] * squash[0], math.sin(a) * prof[i][0] * squash[1], prof[i][1])
        o = self.r.random() * 5
        with self.at(loc, rot=rot):
            pts = [P(i / seg, j / n) for j in range(n + 1) for i in range(seg)]
            fs, us, cs = [], [], []
            for j in range(n):
                for i in range(seg):
                    k = (i + 1) % seg
                    q = [j * seg + i, j * seg + k, (j + 1) * seg + k, (j + 1) * seg + i]
                    u = [(o + a * TAU * rm / seg, ln[b]) for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]
                    c = [cols[j], cols[j], cols[j + 1], cols[j + 1]]
                    if prof[j][0] < 1e-4:
                        q, u, c = q[1:], u[1:], c[1:]
                    elif prof[j + 1][0] < 1e-4:
                        q, u, c = q[:3], u[:3], c[:3]
                    fs.append(q); us.append(u); cs.append(c)
            self.emit(pts, fs, us, cs, mat, smooth)

    def tube(self, path, r, col, mat, seg=6, jit=0.05, scale=None, caps=True, edge=1.0):
        sec = [(math.cos(TAU * a / seg) * r, math.sin(TAU * a / seg) * r, 1) for a in range(seg)]
        self.sweep(path, sec, col, mat, scale=scale, jit=jit, caps=caps, edge=edge)

    def blob(self, r, loc, col, mat='srf_plaster', sub=1, amp=0.1, s=(1, 1, 1), rot=None, jit=0.08, top=None, flat=None):
        import bmesh
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
        o = self.r.random() * 50
        pts = []
        for v in bm.verts:
            d = v.co.normalized()
            p = d * r * (1 + amp * 2 * noise.noise(d * 1.7 + Vector((o, o, o))))
            p = Vector((p.x * s[0], p.y * s[1], p.z * s[2]))
            if flat is not None:
                p.z = max(p.z, flat)
            pts.append(p)
        fs = [[v.index for v in f.verts] for f in bm.faces]
        zs = [p.z for p in pts]
        z0, z1 = min(zs), max(zs)
        base, tp = self.tone(col, jit), self.tone(top, jit) if top else None
        cc = []
        for p in pts:
            t = (p.z - z0) / max(1e-6, z1 - z0)
            cc.append(mul(base if tp is None else mix(base, tp, t), 0.86 + 0.24 * t))
        with self.at(loc, rot=rot):
            self.emit(pts, fs, [[(pts[i].x + o, pts[i].y + pts[i].z) for i in f] for f in fs], [[cc[i] for i in f] for f in fs], mat, True)
        bm.free()

    def part(self, name, loc, col, mat, rot=None, s=1.0, rz=0.0, jit=0.05, smooth=True, grad=(0.92, 1.06), paint=None, edge=0.0):
        """A Sculta part. UVs are projected per face in the part's own axes, in metres. paint(p, n) -> colour overrides."""
        vs, fs = PARTS[name]
        base = self.tone(col, jit)
        zs = [v.z for v in vs]
        z0, z1 = min(zs), max(zs)
        k = s if isinstance(s, (tuple, list)) else (s, s, s)
        o = self.r.random() * 5
        us, cs = [], []
        for f in fs:
            p = [vs[i] for i in f]
            n = (p[1] - p[0]).cross(p[2] - p[0])
            n = n.normalized() if n.length > 1e-12 else Vector((0, 0, 1))
            us.append([(u + o, v + o) for u, v in (self._proj(Vector((a.x * k[0], a.y * k[1], a.z * k[2])), n) for a in p)])
            if paint:
                cs.append([srgb(paint(a, n)) for a in p])
            else:
                # a bevel face (small, slanted) is worn lighter
                w = 1.0 + (edge if max(abs(n.x), abs(n.y), abs(n.z)) < 0.9 else 0.0)
                cs.append([mul(base, w * (grad[0] + (grad[1] - grad[0]) * (a.z - z0) / max(1e-6, z1 - z0))) for a in p])
        with self.at(loc, rot=rot, rz=rz, s=s):
            self.emit(vs, fs, us, cs, mat, smooth)

    # ---- walls
    def panel(self, x0, x1, z0, z1, col, mat, y=0.0, top=None, step=0.75, bulge=0.025, stain=0.12, uvo=(0, 0), hue=None):
        """A wall skin on a wall frame, uneven like real plaster or masonry. top(x): the upper edge (a gable)."""
        nx, nz = max(1, round((x1 - x0) / step)), max(1, round((z1 - z0) / step))
        M = self.stack[-1]
        c = self.tone(col, 0.02)
        h = srgb(hue) if hue else None

        def P(u, v):
            x = x0 + (x1 - x0) * u
            zt = top(x) if top else z1
            z = z0 + (zt - z0) * v
            w = M @ Vector((x, 0, z))
            e = 0.0 if u in (0.0, 1.0) or v in (0.0, 1.0) else 1.0
            return (x, y - min(0.055, bulge * e * (0.6 + 1.2 * ns(w.x, w.y, w.z, 0.9))), z)

        def K(u, v):
            p = P(u, v)
            w = M @ Vector(p)
            n = ns(w.x + 7, w.y, w.z, 0.7) + 0.5 * ns(w.x, w.y + 3, w.z, 1.9)
            k = mul(c, 1 + stain * n)
            return mix(k, h, max(0.0, n) * 0.8) if h else k
        nz2 = max(nz, 2)
        pts = {}
        # not sheet(): V must be true height, also under a slope
        W, fs, us, cs, ps, cc = nx + 1, [], [], [], [], []
        for j in range(nz2 + 1):
            for i in range(nx + 1):
                ps.append(P(i / nx, j / nz2)); cc.append(srgb(K(i / nx, j / nz2)))
        for j in range(nz2):
            for i in range(nx):
                q = [j * W + i, j * W + i + 1, (j + 1) * W + i + 1, (j + 1) * W + i]
                q = [a for n_, a in enumerate(q) if not any((Vector(ps[a]) - Vector(ps[b])).length < 1e-5 for b in q[:n_])]
                if len(q) < 3:
                    continue
                fs.append(q); us.append([(ps[a][0] + uvo[0], ps[a][2] + uvo[1]) for a in q]); cs.append([cc[a] for a in q])
        self.emit(ps, fs, us, cs, mat, True)

    def stones(self, n, x0, x1, z0, z1, cols, mat='srf_stone_smooth', y=0.0, smin=0.22, smax=0.5, d=0.07, wob=0.03, avoid=()):
        """Odd stones standing proud of a wall, not over each other, kept off the avoid boxes (x0, x1, z0, z1)."""
        r, put = self.r, list(avoid)
        for _ in range(n * 6):
            if n <= 0:
                break
            w, h = r.uniform(smin, smax), r.uniform(smin, smax) * 0.62
            if x1 - x0 <= w or z1 - z0 <= h:
                continue
            a, b = r.uniform(x0, x1 - w), r.uniform(z0, z1 - h)
            if any(a < q[1] + 0.03 and a + w > q[0] - 0.03 and b < q[3] + 0.03 and b + h > q[2] - 0.03 for q in put):
                continue
            put.append((a, a + w, b, b + h)); n -= 1
            self.boss(a, a + w, b, b + h, d * r.uniform(0.6, 1.3), r.choice(cols), mat, y=y, ch=0.035, wob=wob, jit=0.1)

    def quoins(self, hgt, x, z0, cols, mat='srf_stone_smooth', d=0.06, h=0.44, a=0.46, b=0.28, side=1):
        """Corner stones up a wall edge at x, long and short in turn; side: which way they reach."""
        z, k = z0, 0
        while z < z0 + hgt - 0.1:
            hh = min(h * self.r.uniform(0.85, 1.15), z0 + hgt - z)
            w = a if k % 2 else b
            xx = sorted((x, x + side * w))
            self.boss(xx[0], xx[1], z + 0.012, z + hh - 0.012, d, self.r.choice(cols), mat, ch=0.03, jit=0.08)
            z += hh; k += 1

    # ---- roofs. A slope is a function of x (along the ridge) and t (0 eave .. 1 ridge), side -1 (front) or +1
    class Slope:
        def __init__(s, L, D, H, sag=0.15, puff=0.06, hip=0.0, hip_t=0.55, wave=0.03, seed=0.0, skew=0.0):
            s.L, s.D, s.H, s.sag, s.puff, s.hip, s.ht, s.wave, s.seed, s.skew = L, D, H, sag, puff, hip, hip_t, wave, seed, skew
            s.len = math.hypot(D / 2, H)

        def xe(s, t):
            return s.L / 2 - s.hip * max(0.0, (t - s.ht) / (1 - s.ht))

        def __call__(s, u, t, side, off=0.0):
            """u in -1..1 along the ridge."""
            x = u * s.xe(t)
            q = (x / (s.L / 2)) ** 2
            z = s.H * (t + s.puff * math.sin(math.pi * t)) - s.sag * (1 - q) * (0.25 + 0.75 * t)
            z += s.wave * (ns(x, side * 3 + t * 2, s.seed, 0.8))
            y = side * s.D / 2 * (1 - t) + s.skew * t
            nz, ny = (s.D / 2) / s.len, side * s.H / s.len
            return Vector((x, y + ny * off, z + nz * off))

    def thatch(self, S, loc, thick=0.4, courses=None, nx=10, sub=1, col='#c79a4e', old='#8d7446', moss='#7f8a3e', mossy=0.35, rods=True, ridge='#b5893f', rz=0.0,
               ridge_w=0.62, lip=0.085, mat='srf_thatch', scal=6, ends=True, inner=4):
        """Combed straw laid in thick courses, plump at the eaves and the verges, with a scalloped, pegged ridge."""
        R = self.r
        sd = R.random() * 60
        courses = courses or max(2, round(S.len / 0.6))
        with self.at(loc, rz=rz):
            for side in (-1, 1):
                rows = []      # (t, offset, row kind)
                for c in range(courses):
                    for j in range(sub + 1):
                        t = (c + j / sub) / courses
                        rows.append((t, lip * (1 - j / sub) if c else 0.05 * (1 - j / sub), j, c))
                pts, cc, uv = [], [], []
                for (t, off, j, c) in rows:
                    for i in range(nx + 1):
                        u = -1 + 2 * i / nx
                        w = 0.035 * ns(u * 9, c * 5 + sd, side * 2) if 0 < c and (j == 0) else 0.0
                        o = off
                        e = abs(u)
                        if e > 0.93:
                            o -= 0.04
                        p = S(u, max(0, min(1, t + w)) if 0 < t < 1 else t, side, o)
                        pts.append(p)
                        n = ns(p.x + sd, p.y, p.z, 0.55) + 0.6 * ns(p.x * 2.3, p.y + sd, p.z * 2.3)
                        k = mix(col, old, 0.30 + 0.65 * n + 0.22 * (1 - t))
                        m = sm(0.12, 0.55, ns(p.x, p.y + sd, p.z + 9, 0.75) + 0.25 * (1 - t) + 0.1 * side) * mossy
                        k = mix(k, moss, m)
                        cc.append(mul(k, (1.13 if j == 0 and c else 1.0) - (0.16 if j == sub else 0.0) + R.uniform(-0.035, 0.035)))
                        uv.append((p.x, (c + j / sub) * 0.6 + 0.002 * (1 if j == 0 else -1)))
                W, fs = nx + 1, []
                for a in range(len(rows) - 1):
                    for i in range(nx):
                        q = [a * W + i, a * W + i + 1, (a + 1) * W + i + 1, (a + 1) * W + i]
                        fs.append(q if side < 0 else q[::-1])
                self.emit(pts, fs, [[uv[i] for i in f] for f in fs], [[cc[i] for i in f] for f in fs], mat, True)
                # the eave: a rolled lip, then the underside back to the wall
                def eave(u, v, side=side):
                    uu = -1 + 2 * u
                    p = S(uu, 0, side, 0.05)
                    a = v * math.pi * 0.62
                    return (p.x, p.y + side * thick * 0.34 * math.sin(a) - side * thick * 0.55 * (1 - math.cos(a)) * 0.35, p.z - thick * 0.5 * (1 - math.cos(a)))
                self.sheet(eave, nx, 3, S.L, thick, lambda u, v: mul(mix(col, '#6b5230', 0.25 + 0.75 * v), 1.05 - 0.3 * v + 0.10 * ns(u * 40, sd)), mat, flip=side < 0)
                if inner:
                    def under(u, v, side=side):
                        uu = -1 + 2 * u
                        p = S(uu, v, side, 0)
                        return (p.x + uu * 0.1, p.y + (side * 0.06 if v == 0 else 0), p.z - thick * (0.7 if v == 0 else 1.0))
                    self.sheet(under, 3, inner, S.L, S.len, '#4a3a24', mat, flip=side < 0)
            if ends:
                for e in (-1, 1):
                    tt = [i / 6 for i in range(7)] if not S.hip else [S.ht * i / 4 for i in range(5)]
                    for side in (-1, 1):
                        def verge(u, v, side=side, e=e):
                            p = S(e, tt[round(u * (len(tt) - 1))], side, 0.0)
                            a = v * math.pi * 0.5
                            return (p.x + e * 0.12 * math.sin(a * 1.6), p.y, p.z - thick * (1 - math.cos(a)))
                        self.sheet(verge, len(tt) - 1, 3, S.len * tt[-1], thick, lambda u, v: mul(mix(col, '#7a5f38', 0.2 + 0.8 * v), 1.06 - 0.25 * v), mat, flip=(e * side) < 0)
                    if S.hip:
                        def hp(u, v, e=e):
                            t = S.ht + (1 - S.ht) * v
                            a, b = S(e, t, -1, 0.0), S(e, t, 1, 0.0)
                            p = a.lerp(b, u)
                            b2 = math.sin(math.pi * u) * 0.14 * (1 - v)
                            return (p.x + e * b2, p.y, p.z + b2 * 0.4)
                        self.sheet(hp, 5, 4, S.D * (1 - S.ht), 1.6, lambda u, v: mul(mix(col, old, 0.35 + 0.6 * ns(u * 4 + sd, v * 3, e)), 1.0), mat, flip=e < 0)
                        def hu(u, v, e=e):
                            p = S(e, S.ht, -1, 0.0).lerp(S(e, S.ht, 1, 0.0), u)
                            b2 = math.sin(math.pi * u) * 0.14
                            a = v * math.pi * 0.5
                            return (p.x + e * (b2 + 0.12 * math.sin(a * 1.6)) - e * 0.6 * (v == 1), p.y, p.z + b2 * 0.4 - thick * (1 - math.cos(a)))
                        self.sheet(hu, 5, 3, S.D * (1 - S.ht), thick, lambda u, v: mul(mix(col, '#7a5f38', 0.2 + 0.8 * v), 1.06 - 0.3 * v), mat, flip=e > 0)
            # ridge: a saddle with a pointed lower edge
            n = scal * 2
            xr = S.xe(1) / (S.L / 2)
            for side in (-1, 1):
                def rd(u, v, side=side):
                    uu = -1.03 + 2.06 * u
                    i = round(u * n)
                    w = ridge_w * (1.0 if i % 2 else 0.74)
                    t = 1 - (w / S.len) * v
                    p = S(max(-1.0, min(1.0, uu)), t, side, 0.13 * (1 - 0.15 * v) + 0.05 * (1 - v))
                    return (p.x + (uu - max(-1.0, min(1.0, uu))) * S.L / 2, p.y if v else S.skew, p.z)
                self.sheet(rd, n, 2, S.L * xr, ridge_w, lambda u, v: mul(ridge, 1.12 - 0.16 * v + 0.12 * ns(u * 30, side + sd)), mat, flip=side < 0, uv0=(3, 0))
                def rl(u, v, side=side):
                    p = Vector(rd(u, 1.0))
                    q = S(max(-1.0, min(1.0, -1.03 + 2.06 * u)), 1 - ridge_w / S.len, side, -0.02)
                    return p if v == 0 else (p.x, p.y, p.z - 0.17)
                self.sheet(rl, n, 1, S.L * xr, 0.15, mul(ridge, 0.6), mat, flip=side < 0)
                if rods:
                    for i in range(scal):
                        a, b = (i + 0.05) / scal, (i + 0.95) / scal
                        for u0, u1 in ((a, b), (b, a)):
                            f = lambda u, v: Vector(rd(u, v)) * 1.0
                            uu0, uu1 = -1.0 + 2.0 * u0, -1.0 + 2.0 * u1
                            p = S(uu0, 1 - 0.10 / S.len, side, 0.19)
                            q = S(uu1, 1 - ridge_w * 0.62 / S.len, side, 0.165)
                            self.beam(p, q, 0.035, 0.035, '#6e4c2a', 'srf_timber', ch=0, caps=False)
                    self.beam(S(-1, 1 - ridge_w * 0.66 / S.len, side, 0.165), S(1, 1 - ridge_w * 0.66 / S.len, side, 0.165), 0.04, 0.04, '#6e4c2a', 'srf_timber', ch=0, caps=False,
                              bow=(0, 0, -S.sag * 0.95), n=4)
            if ends:
                for e in (-1, 1):       # close the saddle's end
                    a = S(e, 1 - ridge_w * 0.74 / S.len, -1, 0.1); b = S(e, 1 - ridge_w * 0.74 / S.len, 1, 0.1); t = S(e, 1, -1, 0.18)
                    x = e * 0.03 * S.L / 2
                    q = [(a.x + x, a.y, a.z), (b.x + x, b.y, b.z), (t.x + x, S.skew, t.z)]
                    self.poly(q if e > 0 else q[::-1], mul(ridge, 0.75), mat)

    def slabs(self, S, loc, cols, mat, courses=None, cv=0.6, wid=0.5, lip=0.05, rz=0.0, gone=0.02, under='#4a3626', verge='#5c4028', ridge=None, ridge_mat=None, moss='#6f7d3c', mossy=0.2,
              barge=(0.09, 0.24), sides=(-1, 1), rdg=0.42, thick=0.1, slip=0.05, grade=0.14, ridge_r=0.15):
        """Tiles, slates or shingles in overlapping courses: every slab lies a little differently, some have slipped or gone."""
        R = self.r
        courses = courses or max(2, round(S.len / cv))
        with self.at(loc, rz=rz):
            for side in sides:
                pts, fs, us, cs = [], [], [], []
                for c in range(courses):
                    t0, t1 = c / courses, (c + 1) / courses
                    n = max(1, round(2 * S.xe(t0) / wid))
                    sh = (c % 2) * 0.5
                    ed = [-1.0] + [-1 + 2 * (i + sh) / n for i in range(1 - (c % 2), n + 1 - (c % 2)) if -0.98 < -1 + 2 * (i + sh) / n < 0.98] + [1.0]
                    for a, b in zip(ed, ed[1:]):
                        g = 0.005 / S.L
                        if R.random() < gone:
                            continue
                        d = R.uniform(-0.012, 0.018)
                        dt = -R.uniform(0.1, 0.3) / courses if R.random() < slip else R.uniform(-0.03, 0.03) / courses
                        l0, l1 = lip + d + R.uniform(-0.008, 0.008), lip + d + R.uniform(-0.008, 0.008)
                        if c == 0:
                            dt = min(dt, 0) * 0.4
                        A, Bq = S(a + g, max(0, t0 + dt) if c else t0 + dt * 0.5, side, l0), S(b - g, max(0, t0 + dt) if c else t0 + dt * 0.5, side, l1)
                        Cq, Dq = S(b - g, t1, side, 0.012 + d * 0.3), S(a + g, t1, side, 0.012 + d * 0.3)
                        An, Bn = S(a + g, t0 + dt, side, -0.01), S(b - g, t0 + dt, side, -0.01)
                        base = self.tone(R.choice(cols), 0.09)
                        mm = (Vector(A) + Vector(Cq)) / 2
                        ms = sm(0.1, 0.5, ns(mm.x + S.seed, mm.y, mm.z, 0.6) + 0.3 * (0.5 - t0) + 0.08 * side) * mossy
                        base = mix(base, moss, ms)
                        base = mul(base, 1 + grade * (t0 - 0.5))
                        o = len(pts)
                        pts += [A, Bq, Cq, Dq, An, Bn]
                        q, l = [o, o + 1, o + 2, o + 3], [o + 4, o + 5, o + 1, o]
                        u = [(p.x, v) for p, v in ((A, c * cv), (Bq, c * cv), (Cq, (c + 1) * cv), (Dq, (c + 1) * cv))]
                        ul = [(A.x, c * cv + 0.02), (Bq.x, c * cv + 0.02), (Bq.x, c * cv + 0.08), (A.x, c * cv + 0.08)]
                        cq = [mul(base, 1.12), mul(base, 1.10), mul(base, 0.84), mul(base, 0.86)]
                        cl = [mul(base, 0.6)] * 2 + [mul(base, 0.95)] * 2
                        if side > 0:
                            q, l, u, ul, cq, cl = q[::-1], l[::-1], u[::-1], ul[::-1], cq[::-1], cl[::-1]
                        fs += [q, l]; us += [u, ul]; cs += [cq, cl]
                self.emit(pts, fs, us, cs, mat, False)
                # boards under them (seen where one is gone) and the soffit
                nx = 6
                self.sheet(lambda u, v: S(-1 + 2 * u, v, side, -0.012), nx, 2, S.L, S.len, under, 'srf_planks', flip=side > 0)
                self.sheet(lambda u, v: S(-1 + 2 * u, v, side, -thick), nx, 1, S.L, S.len, mul(under, 0.8), 'srf_planks', flip=side < 0)
                self.sheet(lambda u, v: S(-1 + 2 * u, 0, side, -thick * (1 - v)), nx, 1, S.L, thick, mul(under, 1.1), 'srf_planks', flip=side > 0)
                if verge and barge:
                    for e in (-1, 1):
                        if side == sides[0] or len(sides) > 1 or True:
                            path = [S(e, t, side, -0.02) for t in (-0.02, 0.33, 0.66, 1.0)]
                            path = [Vector((p.x + e * barge[0] * 0.5, p.y, p.z - barge[1] * 0.18)) for p in path]
                            self.sweep(path, self.oct(barge[0], barge[1], 0.025), verge, 'srf_timber', up=(0, 0, 1))
            if ridge:
                n = max(3, round(2 * S.xe(1) / rdg))
                for i in range(n):
                    a, b = -1 + 2 * i / n, -1 + 2 * (i + 1) / n
                    p, q = S(a, 1, -1, 0.02), S(b, 1, -1, 0.02)
                    p = Vector((p.x - 0.02, S.skew, p.z - 0.02)); q = Vector((q.x + 0.04, S.skew, q.z + 0.012))
                    sec = [(ridge_r * 1.15, -ridge_r * 0.75), (ridge_r * 0.8, ridge_r * 0.35, 1), (0, ridge_r * 0.75, 1), (-ridge_r * 0.8, ridge_r * 0.35, 1), (-ridge_r * 1.15, -ridge_r * 0.75)]
                    self.sweep([p, q], sec, ridge, ridge_mat or mat, jit=0.1, scale=[1.0, 1.1], smooth=True)

    def shuffle(self, start, key=0, w=0.6, size=1.8):
        """Give every copper sheet between two seams its own piece of the tile, so its verdigris does not repeat."""
        for f in range(start, len(self.U)):
            k = math.floor(sum(u[0] for u in self.U[f]) / len(self.U[f]) / w)
            r = random.Random(k * 7919 + key)
            du, dv = r.randrange(3) * w, r.random() * size
            self.U[f] = [(u + du, v + dv) for u, v in self.U[f]]

    def seamed(self, quad, col='#b4683a', dark='#7c4630', green='#5fae93', pale='#9ad6bd', mat='srf_copper', rib=0.6, rows=4, wet=0.5, bulge=0.0, ribs=True, seam=0.055, ribcol=None):
        """A copper slope of sheets with standing seams; verdigris gathers along the seams, runs down and pools at the
        eave. quad: bottom left, bottom right, top right, top left, seen from outside."""
        a, b, c, d = [Vector(p) for p in quad]
        w = max((b - a).length, (c - d).length)
        n = max(1, round(w / rib))
        nrm = (b - a).cross(d - a).normalized()
        h = ((d + c) / 2 - (a + b) / 2).length
        sd = self.r.random() * 50
        nu = n * 2

        def P(u, v):
            p = a.lerp(b, u).lerp(d.lerp(c, u), v)
            return p + nrm * (bulge * math.sin(math.pi * v) + (0.0 if round(u * nu) % 2 == 0 else 0.02))

        def K(u, v):
            i = round(u * nu)
            drip = ns(i * 1.7 + sd, v * 1.2, 0.3)
            # the library's copper already greens along its seams: here only whole sheets that have gone further than others
            g = sm(0.62 - wet * 0.45, 1.0, 0.5 * ns((i // 2) * 3.1 + sd, v * 1.1, 0.7) + 0.5 * drip + 0.3 * (1 - v) ** 3 + wet * 0.3) * 0.75
            base = mix(col, dark, 0.5 * ns(u * w * 0.8 + sd, v * h * 0.5))
            return mul(mix(base, green, g), 0.95 + 0.12 * v)
        at = len(self.U)
        self.sheet(P, nu, rows, n * 0.6, h, K, mat, smooth=True, uv0=(int(sd) * 0.6, 0))
        self.shuffle(at, int(sd * 7))
        if ribs:
            for i in range(n + 1):
                u = i / n
                p, q = a.lerp(b, u) + nrm * 0.0, d.lerp(c, u)
                if (q - p).length < 0.25:
                    continue
                k = ribcol or mix(green, col, 0.25 + 0.4 * self.r.random())
                self.sweep([p, p.lerp(q, 0.5) + nrm * bulge, q] if bulge else [p, q], [(seam / 2, 0), (seam / 2, seam * 1.2, 1), (-seam / 2, seam * 1.2, 1), (-seam / 2, 0)], k, mat, up=nrm, caps=True, jit=0.08, smooth=False, edge=1.2)

    # ---- fittings. All on a wall frame (see wall()): x along, -y out
    def window(self, x, z, w, h, frame='#5b3d25', mull=(2, 2), glow='glow_warm', d=0.14, fw=0.11, shut=None, box=None, sill='#8d8272', lintel=None, mat='srf_timber', arch=0.0, curtain='#e9d9b8',
               sill_mat='srf_stone_smooth', open_=22, bar=None):
        """Framed panes that light up at night; shut: shutter colour; box: flower colours; arch: rise of a round head."""
        x0, x1, z0, z1 = x - w / 2, x + w / 2, z - h / 2, z + h / 2
        A = (4 if w < 0.7 else 6) if arch else 1
        top = lambda u: z1 + arch * math.sin(math.pi * u)
        for i in range(A):
            a, b = i / A, (i + 1) / A
            self.poly([(x0 + w * a, -0.07, z0), (x0 + w * b, -0.07, z0), (x0 + w * b, -0.07, top(b)), (x0 + w * a, -0.07, top(a))], '#ffc66e', glow)
        bc = bar or mul(frame, 0.9)
        for i in range(1, mull[0]):
            xx = x0 + w * i / mull[0]
            self.bar(xx - 0.024, xx + 0.024, z0, top(i / mull[0]), 0.035, bc, mat, y=-0.07)
        for i in range(1, mull[1]):
            zz = z0 + h * i / mull[1]
            self.bar(x0, x1, zz - 0.022, zz + 0.022, 0.03, bc, mat, y=-0.07)
        if curtain:
            for s in (-1, 1):
                e = x + s * w / 2
                q = [(e, -0.08, z1), (e - s * w * 0.34, -0.08, z1), (e - s * w * 0.2, -0.08, z0 + h * 0.5), (e, -0.08, z0 + h * 0.28)]
                self.poly(q if s > 0 else q[::-1], curtain, 'srf_plaster', jit=0.05)
        for s in (-1, 1):
            e = x + s * (w / 2 + fw / 2)
            self.bar(e - fw / 2, e + fw / 2, z0 - 0.02, z1 + 0.02, d, frame, mat)
        if arch:
            pr = None
            path = [(x0 - fw / 2 + (w + fw) * i / 6, -d / 2, z1 + 0.02 + (arch + fw / 2) * math.sin(math.pi * i / 6)) for i in range(7)]
            self.sweep(path, self.oct(d, fw, 0.02), lintel or frame, mat, up=(0, -1, 0))
        else:
            self.boss(x0 - fw * 1.5, x1 + fw * 1.5, z1, z1 + fw * 1.35, d + 0.03, lintel or frame, mat, ch=0.03)
        if sill:
            self.boss(x0 - fw * 1.6, x1 + fw * 1.6, z0 - 0.13, z0, d + 0.09, sill, sill_mat, ch=0.03)
        if shut:
            sw = w * 0.52
            for s in (-1, 1):
                with self.at((x + s * (w / 2 + fw), -d * 0.7, 0), rz=s * -open_):
                    a, b = (0.0, sw) if s > 0 else (-sw, 0.0)
                    self.boss(a + 0.006, b - 0.006, z0, z1 + 0.04, 0.05, shut, 'srf_planks', ch=0.02, grain='z', back=True)
                    for zz in (z0 + h * 0.16, z1 - h * 0.18):
                        self.bar(a + 0.02, b - 0.02, zz - 0.04, zz + 0.04, 0.03, mul(shut, 0.82), 'srf_planks', y=-0.05)
        if box:
            self.flowerbox(x, z0 - 0.15, w + 0.3, box, y=-d - 0.02)

    def flowerbox(self, x, z, w, cols, y=-0.12, wood='#6f4a2b', leaf='#5d8238', n=None):
        with self.at((x, y - 0.13, z)):
            self.box((w, 0.26, 0.2), (0, 0, -0.1), wood, 'srf_planks', ch=0.02)
            n = n or max(3, round(w / 0.26))
            for i in range(n):
                xx = -w / 2 + w * (i + 0.5) / n
                self.blob(0.13, (xx, self.r.uniform(-0.05, 0.02), 0.05), leaf, 'srf_plaster', sub=1, amp=0.2, s=(1.15, 1.1, 0.8), jit=0.18)
                c = cols[i % len(cols)]
                for k in range(2):
                    self.lathe([(0.0, -0.02), (0.075, 0.01), (0.05, 0.05), (0.0, 0.055, mul(c, 1.15))], (xx + self.r.uniform(-0.09, 0.09), self.r.uniform(-0.14, 0.02), 0.11 + self.r.uniform(0, 0.07)), c, 'srf_plaster', seg=5, jit=0.1)

    def door(self, x, z, w, h, col='#7a4a2c', frame='#54371f', d=0.16, planks=4, arch=0.0, strap='#3d3a3c', knob='#d0a040', pane=True, step='#948a78', mat='srf_planks', frame_mat='srf_timber', step_mat='srf_stone_smooth',
             steps=1, fw=0.17, metal='srf_timber', lintel=True):
        x0, x1 = x - w / 2, x + w / 2
        for i in range(planks):
            a, b = x0 + w * i / planks, x0 + w * (i + 1) / planks
            m = lambda q: z + h + arch * math.sin(math.pi * q)
            zt = min(m((a - x0) / w), m((b - x0) / w)) if not arch else m(((a + b) / 2 - x0) / w)
            self.boss(a + 0.006, b - 0.006, z, zt, 0.07, col, mat, ch=0.018, grain='z', jit=0.1)
        for zz in (z + h * 0.2, z + h * 0.78):
            self.boss(x0 + 0.02, x1 - w * 0.16, zz - 0.045, zz + 0.045, 0.03, strap, metal, y=-0.07, ch=0.012)
        if pane:
            self.boss(x - w * 0.2, x + w * 0.2, z + h * 0.5, z + h * 0.72, 0.03, mul(frame, 1.0), frame_mat, y=-0.07, ch=0.02)
            self.poly([(x - w * 0.14, -0.105, z + h * 0.53), (x + w * 0.14, -0.105, z + h * 0.53), (x + w * 0.14, -0.105, z + h * 0.69), (x - w * 0.14, -0.105, z + h * 0.69)], '#ffc66e', 'glow_warm')
        self.lathe([(0.0, 0.0), (0.045, 0.01), (0.05, 0.05), (0.0, 0.085)], (x1 - w * 0.12, -0.07, z + h * 0.45), knob, metal, seg=6, rot=(90, 0, 0))
        for s in (-1, 1):
            e = x + s * (w / 2 + fw / 2)
            self.boss(e - fw / 2, e + fw / 2, z, z + h + (0.02 if not arch else 0.05), d, frame, frame_mat, ch=0.03, grain='z')
        if arch:
            path = [(x0 - fw / 2 + (w + fw) * i / 6, -d / 2, z + h + 0.03 + (arch + fw * 0.6) * math.sin(math.pi * i / 6)) for i in range(7)]
            self.sweep(path, self.oct(d, fw, 0.03), frame, frame_mat, up=(0, -1, 0))
        elif lintel:
            self.boss(x0 - fw * 1.35, x1 + fw * 1.35, z + h, z + h + fw * 1.2, d + 0.05, frame, frame_mat, ch=0.035)
        for k in range(steps):
            sz = z / steps if z > 0.02 else 0.13
            top = z - k * sz if z > 0.02 else sz
            dd = 0.42 + 0.3 * k
            self.boss(x0 - 0.18 - 0.1 * k, x1 + 0.18 + 0.1 * k, top - sz, top, dd, step, step_mat, ch=0.05, wob=0.02)

    def awning(self, x, z, w, out, drop, cols, mat='srf_cloth', n=None, scal=0.2, posts=None, y=0.0, bar='#5b3d25', sag=0.06):
        """Striped cloth: each stripe hangs a little, ends in a round flap. posts: colour of two poles, to the ground."""
        n = n or max(3, round(w / 0.42))
        if n % 2 == 0:
            n += 1
        for i in range(n):
            a, b = x - w / 2 + w * i / n, x - w / 2 + w * (i + 1) / n
            c = self.tone(cols[i % len(cols)], 0.05)
            def P(u, v, a=a, b=b):
                return (a + (b - a) * u, y - out * v, z - drop * v - sag * math.sin(math.pi * v) - 0.012 * math.sin(math.pi * u))
            self.sheet(P, 1, 3, b - a, out, lambda u, v, c=c: mul(c, 1.06 - 0.14 * v), mat, smooth=True, flip=True)
            self.sheet(lambda u, v, P=P: Vector(P(u, v)) - Vector((0, 0, 0.012)), 1, 1, b - a, out, mul(c, 0.62), mat)
            m = (a + b) / 2
            ye, ze = y - out, z - drop
            f = [(a, ye, ze), (b, ye, ze), (b, ye - 0.01, ze - scal * 0.55), (m + (b - m) * 0.55, ye - 0.015, ze - scal * 0.92), (m, ye - 0.015, ze - scal), (m - (m - a) * 0.55, ye - 0.015, ze - scal * 0.92), (a, ye - 0.01, ze - scal * 0.55)]
            self.poly(f[::-1], mul(c, 0.96), mat, uv=[(p[0], p[2]) for p in f[::-1]])
            self.poly(f, mul(c, 0.6), mat, uv=[(p[0], p[2]) for p in f])
        self.beam((x - w / 2 - 0.06, y - out + 0.03, z - drop - 0.03), (x + w / 2 + 0.06, y - out + 0.03, z - drop - 0.03), 0.06, 0.06, bar, ch=0.012)
        if posts:
            for s in (-1, 1):
                self.beam((x + s * (w / 2 - 0.06), y - out + 0.05, 0), (x + s * (w / 2 - 0.06), y - out + 0.05, z - drop - 0.02), 0.09, 0.09, posts, ch=0.02)

    def lantern(self, x, y, z, s=1.0, col='#4a4038', glow='glow_warm', arm=0.0, mat='srf_timber'):
        """A hanging lantern; arm: length of the bracket back to the wall (+y)."""
        with self.at((x, y, z), s=s):
            self.lathe([(0.0, -0.02), (0.1, 0.0), (0.085, 0.03)], (0, 0, 0), col, mat, seg=6)
            self.lathe([(0.075, 0.03), (0.095, 0.25)], (0, 0, 0), '#ffd58a', glow, seg=6)
            self.lathe([(0.14, 0.24), (0.06, 0.36), (0.02, 0.4), (0.0, 0.44)], (0, 0, 0), col, mat, seg=6)
        if arm:
            self.beam((x, y - 0.05, z + 0.5 * s), (x, y + arm, z + 0.5 * s), 0.05, 0.05, col, mat, ch=0.01)
            self.beam((x, y + arm, z + 0.18 * s), (x, y + arm * 0.3, z + 0.48 * s), 0.035, 0.035, col, mat, ch=0)

    def chimney(self, x, y, z0, z1, w, d, cols, mat='srf_stone_rubble', body='#8d8372', taper=0.86, pots=1, cap='#7a7060', pot='#b4623c', stones=8, smoke=False, stone_mat='srf_stone_smooth', pot_mat=None):
        h = z1 - z0
        with self.at((x, y, z0)):
            def side(face, span, off):
                with self.wall(face, off):
                    self.sheet(lambda u, v: ((-span / 2 + span * u) * (1 + (taper - 1) * v), (off * (1 - taper)) * v, h * v), 2, max(2, round(h / 0.8)), span, h, lambda u, v: mul(body, 0.92 + 0.16 * v + 0.1 * ns(u * 3, v * 5, off)), mat)
                    self.stones(stones, -span / 2 * taper + 0.02, span / 2 * taper - 0.02, 0.05, h - 0.1, cols, stone_mat, y=off * (1 - taper) * 0.6, smin=0.2, smax=0.38, d=0.06 + off * (1 - taper) * 0.4)
            side('-y', w, d / 2); side('+y', w, d / 2); side('+x', d, w / 2); side('-x', d, w / 2)
            tw, td = w * taper, d * taper
            self.box((tw + 0.2, td + 0.2, 0.16), (0, 0, h + 0.05), cap, stone_mat, ch=0.05)
            self.box((tw + 0.06, td + 0.06, 0.12), (0, 0, h + 0.18), mul(cap, 0.92), stone_mat, ch=0.04)
            for i in range(pots):
                px = 0 if pots == 1 else (i - (pots - 1) / 2) * tw / pots
                self.lathe([(0.17, 0.0), (0.125, 0.14), (0.165, 0.4), (0.10, 0.46), (0.09, 0.32, '#2a201c'), (0.0, 0.32, '#2a201c')], (px, 0, h + 0.22), pot, pot_mat or stone_mat, seg=7, jit=0.1)
                if smoke:
                    self.lathe([(0.1, 0.0), (0.0, 0.02)], (px, 0, h + 0.6), '#ff9a3a', 'glow_warm', seg=7)

    def barrel(self, x, y, z=0.0, s=1.0, col='#8a5c34', lid='#a67a48', hoop='#4a4648', lie=None, seg=9):
        with self.at((x, y, z), s=s, rot=lie, rz=self.r.uniform(0, 360) if not lie else 0):
            self.lathe([(0.27, 0.0), (0.325, 0.28), (0.325, 0.58), (0.27, 0.86), (0.235, 0.86), (0.23, 0.80, lid), (0.0, 0.80, lid)], (0, 0, 0), col, 'srf_planks', seg=seg)
            for zz, rr in ((0.17, 0.315), (0.66, 0.315)):
                self.lathe([(rr, zz - 0.035), (rr + 0.012, zz + 0.035)], (0, 0, 0), hoop, 'srf_timber', seg=seg)

    def sack(self, x, y, z=0.0, s=1.0, rz=0.0, col='#cdb48a', lean=0):
        with self.at((x, y, z), rot=(lean, 0, rz), s=s):
            self.lathe([(0.0, 0.0), (0.2, 0.0), (0.27, 0.12), (0.26, 0.32), (0.17, 0.48), (0.07, 0.53), (0.12, 0.62), (0.0, 0.6)], (0, 0, 0), col, 'srf_plaster', seg=8, squash=(1, 0.78), jit=0.1)
            self.lathe([(0.08, 0.51), (0.08, 0.55)], (0, 0, 0), '#7a5230', 'srf_plaster', seg=6, squash=(1, 0.78))

    def crate(self, x, y, z, w, d, h, rz=0.0, tilt=0.0, col='#9b7040', fill=None, n=(3, 2), r=None, squash=0.85):
        """An open crate of slats, heaped with goods. fill: the goods' colours."""
        with self.at((x, y, z), rot=(tilt, 0, rz)):
            with self.at((0, 0, 0)):
                for face, span, off in (('-y', w, d / 2), ('+y', w, d / 2), ('+x', d, w / 2), ('-x', d, w / 2)):
                    with self.wall(face, off - 0.03):
                        for k in range(2):
                            self.bar(-span / 2, span / 2, h * (0.04 + 0.5 * k), h * (0.46 + 0.5 * k), 0.03, col, 'srf_planks', jit=0.14)
                self.poly([(-w / 2 + 0.02, -d / 2 + 0.02, h * 0.55), (w / 2 - 0.02, -d / 2 + 0.02, h * 0.55), (w / 2 - 0.02, d / 2 - 0.02, h * 0.55), (-w / 2 + 0.02, d / 2 - 0.02, h * 0.55)], mul(col, 0.5), 'srf_planks')
                self.under(-w / 2, w / 2, -d / 2, d / 2, 0.02)
            if fill:
                rr = r or min(w / n[0], d / n[1]) * 0.56
                for i in range(n[0]):
                    for j in range(n[1]):
                        px, py = -w / 2 + w * (i + 0.5) / n[0], -d / 2 + d * (j + 0.5) / n[1]
                        c = fill[(i + j * n[0]) % len(fill)]
                        self.lathe([(rr, -rr * 0.2, mul(c, 0.8)), (rr * 0.8, rr * 0.62 * squash / 0.85), (0.0, rr * 0.92 * squash / 0.85, mul(c, 1.16))], (px + self.r.uniform(-0.02, 0.02), py + self.r.uniform(-0.02, 0.02), h * 0.86 + self.r.uniform(-0.02, 0.03)), c, 'srf_plaster', seg=5, jit=0.12)

    def basket(self, loc, col, rot=None, s=1.0, bail=True):
        """A shopping basket: flared box, a lip, a bail handle."""
        lo, hi, li = [(-.34, -.22), (.34, -.22), (.34, .22), (-.34, .22)], [(-.46, -.32), (.46, -.32), (.46, .32), (-.46, .32)], [(-.4, -.26), (.4, -.26), (.4, .26), (-.4, .26)]
        pts = [(a, b, 0) for a, b in lo] + [(a, b, .4) for a, b in hi] + [(a, b, .43) for a, b in li] + [(a * .9, b * .9, .06) for a, b in lo]
        fs = [[3, 2, 1, 0], [12, 13, 14, 15]]
        for i in range(4):
            j = (i + 1) % 4
            fs += [[i, j, j + 4, i + 4], [i + 4, j + 4, j + 8, i + 8], [i + 8, j + 8, j + 12, i + 12]]
        c = self.tone(col, 0.05)
        k = [0.7] * 4 + [1.0] * 4 + [1.2] * 4 + [0.55] * 4
        with self.at(loc, rot=rot, s=s):
            self.emit(pts, fs, [[(pts[i][0] + pts[i][1], pts[i][2]) for i in f] for f in fs], [[mul(c, k[i]) for i in f] for f in fs], 'srf_plaster', False)
            if bail:
                self.sweep([(0, -.36 * math.cos(q), .4 + .36 * math.sin(q)) for q in [math.pi * i / 5 for i in range(6)]], self.rect(.06, .06), mul(col, 0.75), 'srf_plaster', up=(1, 0, 0), caps=False)

    def chips(self, x, z, cols, y=0.0, n=3, w=0.3, h=0.13, mat='srf_stone_smooth'):
        """Plaster fallen off: a few bricks or stones show, laid in their courses."""
        for j in range(n):
            k = 2 if j % 2 else 1 + (self.r.random() < 0.5)
            for i in range(k):
                a = x + (i - k / 2 + 0.5 * (j % 2) * 0.5) * w + self.r.uniform(-0.02, 0.02)
                self.boss(a + 0.01, a + w - 0.01, z + j * h + 0.008, z + (j + 1) * h - 0.008, 0.075, self.r.choice(cols), mat, y=y, ch=0.02, wob=0.008)

    def text(self, name, x, z, col, mat, y=0.0, s=1.0, rx=90, rz=0.0):
        """Lettering (see SIGNS) stood on a wall."""
        self.part(name, (x, y, z), col, mat, rot=(rx, 0, rz), s=s, smooth=False, grad=(1, 1))

    # ---- finish
    def ao(self, rays=20, dist=2.2, strength=0.78, seed=5):
        """Occlusion per corner from rays against the building itself and the ground."""
        V, F = self.V, self.F
        ext = 40.0
        gv = [Vector((-ext, -ext, 0)), Vector((ext, -ext, 0)), Vector((ext, ext, 0)), Vector((-ext, ext, 0))]
        tree = BVHTree.FromPolygons(list(V) + gv, list(F) + [[len(V) + i for i in range(4)]], all_triangles=False)
        rnd = random.Random(seed)
        dirs = []
        for i in range(rays):          # a spread over the hemisphere, cosine weighted
            u, a = (i + 0.5) / rays, i * 2.399963
            rr = math.sqrt(u)
            dirs.append((math.cos(a) * rr, math.sin(a) * rr, math.sqrt(1 - u)))
        cache, out = {}, []
        for f, sm_ in zip(F, self.S):
            p = [V[i] for i in f]
            n = Vector()
            for i in range(len(p)):
                n += (p[i] - p[0]).cross(p[(i + 1) % len(p)] - p[0])
            n = n.normalized() if n.length > 1e-12 else Vector((0, 0, 1))
            cen = sum(p, Vector()) / len(p)
            row = []
            for i, q in zip(f, p):
                o = q + (cen - q) * min(0.18, 0.05 / max(1e-4, (cen - q).length)) + n * 0.018
                t = n.orthogonal().normalized(); b = n.cross(t)
                hit = 0.0
                for d in dirs:
                    v = t * d[0] + b * d[1] + n * d[2]
                    h = tree.ray_cast(o, v, dist)
                    if h[0] is not None:
                        hit += 1 - (h[3] / dist) ** 0.8 * 0.85
                row.append(hit / len(dirs))
            out.append(row)
        # neighbours in a smooth surface share their shade, so the paint has no seams
        acc = {}
        for f, s_, row in zip(F, self.S, out):
            if s_:
                for i, a in zip(f, row):
                    acc.setdefault(i, []).append(a)
        res = []
        for f, s_, row in zip(F, self.S, out):
            res.append([sum(acc[i]) / len(acc[i]) for i in f] if s_ else row)
        self.occ = res
        self.occ_k = strength

    def lids(self, cell=0.15, lift=0.07, least=0.12):
        """Close every volume that is open below with a floor facing down. Nobody can see one, but three.js casts shadows
        with back faces, so walls and roofs without it let the sun through (tools/art/bld-shadow-check.mjs)."""
        tree = BVHTree.FromPolygons(self.V, self.F, epsilon=0.0)
        dirs = [Vector((math.cos(a), math.sin(a), 0.0)) for a in (0.03 + i * TAU / 8 for i in range(8))]

        def hits(p, d):
            o, out, p = 0.0, [], Vector(p)
            for _ in range(60):
                h, n, i, t = tree.ray_cast(p + d * o, d)
                if h is None:
                    break
                o += t + 1e-4
                out.append((o, n.dot(d) > 0))                 # True: a back face, the ray is on its way out
            return out

        def inside(p):
            k = 0
            for d in dirs:
                k += sum(1 if b else -1 for _, b in hits(p, d)) > 0
            return k >= 6
        xs, ys, top = [v.x for v in self.V], [v.y for v in self.V], max(v.z for v in self.V)
        x0, y0, step = min(xs), min(ys), 0.25
        nx, ny = int((max(xs) - x0) / cell) + 1, int((max(ys) - y0) / cell) + 1
        lid, was, z = {}, set(), 0.32
        flat = [(min(p.x for p in q), max(p.x for p in q), min(p.y for p in q), max(p.y for p in q), q[0].z) for q in self.low if abs(q[0].z - q[2].z) < 0.01]
        done = lambda x, y, z: any(a < x < b and c < y < d and -0.05 < z - h < 0.9 for a, b, c, d, h in flat)
        while z < top:
            now = {(i, j) for i in range(nx) for j in range(ny) if inside((x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell, z))}
            for _ in range(2):                                # a beam end or a jamb leaves pinholes
                near = lambda i, j: sum((i + a, j + b) in now for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b)
                now |= {(i, j) for i in range(nx) for j in range(ny) if (i, j) not in now and near(i, j) >= 5}
            for i, j in now - was:
                if done(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell, z):
                    continue
                h = tree.ray_cast(Vector((x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell, z)), Vector((0, 0, -1)), 0.9)
                if h[0] is None or h[0].z < lift or (h[1].z > 0 and h[3] > step + 0.05):
                    lid.setdefault(lift if z < 0.33 else z - 0.05, set()).add((i, j))
            was, z = now, z + step
        mat = max((m for m in set(self.M) if m.startswith('srf')), key=self.M.count)
        for z, cells in sorted(lid.items()):
            while cells:
                best = None
                for (i, j) in cells:                          # the biggest rectangle that starts here
                    if (i - 1, j) in cells and (i, j - 1) in cells and (i - 1, j - 1) in cells:
                        continue
                    w, h = 10 ** 6, 0
                    while (i, j + h) in cells and w:
                        k = 0
                        while k < w and (i + k, j + h) in cells:
                            k += 1
                        w, h = k, h + 1
                        if best is None or w * h > best[0]:
                            best = (w * h, i, j, w, h)
                if best is None or best[0] * cell * cell < least:
                    break
                _, i, j, w, h = best
                cells -= {(a, b) for a in range(i, i + w) for b in range(j, j + h)}
                if min(w, h) < (2 if z < 0.1 else 3):         # a sliver costs triangles and stops nothing
                    continue
                a, b, c, d = x0 + i * cell, x0 + (i + w) * cell, y0 + j * cell, y0 + (j + h) * cell

                def out(p, q, dr):                            # up to the wall itself
                    t = [min((t for t, bk in hits(p.lerp(q, k) + Vector((0, 0, 0.12)) - dr * 0.05, dr) if bk), default=9) for k in (0.2, 0.5, 0.8)]
                    t = min(t) - 0.05
                    return min(t, 0.4) if t < 0.4 else 0.0
                P = lambda x, y: Vector((x, y, z))
                a, b, c, d = (a - out(P(a, c), P(a, d), Vector((-1, 0, 0))), b + out(P(b, c), P(b, d), Vector((1, 0, 0))),
                              c - out(P(a, c), P(b, c), Vector((0, -1, 0))), d + out(P(a, d), P(b, d), Vector((0, 1, 0))))
                self.low.append((P(a, c), P(a, d), P(b, d), P(b, c)))
                if self.prof is not None or os.environ.get('LIDS'):
                    print(f'BLD    lid z {z:.2f}  x {a:.2f}..{b:.2f}  y {c:.2f}..{d:.2f}')
        for q in self.low:
            o = len(self.V)
            self.V.extend(q)
            self.F.append([o, o + 1, o + 2, o + 3]); self.U.append([(0, 0)] * 4); self.C.append([srgb('#3a322a')] * 4)
            self.M.append(mat); self.S.append(False); self.occ.append([0.0] * 4)

    def object(self, rays=20, dirt=0.5, moss='#6a7a3c', shade='#6b5a72'):
        self.ao(rays)
        self.lids()
        me = bpy.data.meshes.new(self.name)
        me.from_pydata(self.V, [], self.F)
        mats = []
        for m in self.M:
            if m not in mats:
                mats.append(m)
        for m in mats:
            me.materials.append(material(m))
        uv = me.uv_layers.new(name='UVMap')
        col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        sh = srgb(shade)
        k = 0
        for fi, (f, us, cs, m, s_) in enumerate(zip(self.F, self.U, self.C, self.M, self.S)):
            p = me.polygons[fi]
            p.material_index = mats.index(m); p.use_smooth = s_
            g = m.startswith('glow_')
            for i, u, c, o in zip(f, us, cs, self.occ[fi]):
                uv.data[k].uv = u
                if g:
                    col.data[k].color = (1, 1, 1, 1)
                else:
                    v = self.V[i]
                    a = min(1.0, max(0.0, o * 1.12 - 0.06)) * self.occ_k
                    # shadow goes cool and keeps its hue; the foot of the wall is splashed
                    dk = dirt * sm(0.9, 0.0, v.z + 0.35 * ns(v.x, v.y, v.z, 1.3))
                    c = mix(c, mul(mix(c, '#6a5238', 0.6), 0.72), dk)
                    c = tuple(c[j] * ((1 - a) + a * sh[j] * 0.42) for j in range(3))
                    col.data[k].color = (*(max(0.0, min(1.0, lin(max(0.0, min(1.0, x))))) for x in c), 1.0)
                k += 1
        me.color_attributes.active_color = col
        me.color_attributes.render_color_index = 0
        me.validate(clean_customdata=False)
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.objects.active = ob
        # soft edges: faces under 55 degrees share weighted normals, so a worn corner catches one clean highlight
        me.set_sharp_from_angle(angle=math.radians(55))
        fl = [p.use_smooth for p in me.polygons]
        md = ob.modifiers.new('wn', 'WEIGHTED_NORMAL'); md.keep_sharp = True; md.weight = 80
        return ob

    def stats(self):
        t = sum(len(f) - 2 for f in self.F)
        xs, ys, zs = [v.x for v in self.V], [v.y for v in self.V], [v.z for v in self.V]
        by = {}
        for f, m in zip(self.F, self.M):
            by[m] = by.get(m, 0) + len(f) - 2
        return t, (min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)), by


def export(path, ob):
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                              export_apply=True, export_yup=True, export_materials='EXPORT', export_animations=False, export_texcoords=True, export_normals=True)
    return os.path.getsize(path)


def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for me in list(bpy.data.meshes):
        if me.users == 0:
            bpy.data.meshes.remove(me)
