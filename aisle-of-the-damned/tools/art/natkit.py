"""Modelling kit for the outdoors (tools/art/nature.py): leaf cards, branching trunks, sculpted rock, and a compact
GLB writer. Models are lists of primitives by material name, painted per vertex (sRGB in here, linear in the file).

  fol, fol_petal   leaf cards: UV0 picks a cell of the sheet js/scenery-foliage.js paints (same CELL numbers)
  srfw_<surface>   projected surface from js/surfaces.js, no UVs
  glow_<name>      emissive, same colours as envkit.py
"""
import bpy, bmesh, json, math, random, struct, zlib
from mathutils import Vector, Matrix, Quaternion, noise
from mathutils.bvhtree import BVHTree

CELL = dict(oak=0, round=1, pine=2, willow=3, apple=4, thorn=5, fern=6, grass=7, seed=8, reed=9, wheat=10, sprig=11, petal=12, clover=13, mass=14, twig=15)
FLAT = (0.5 + 1.5 / 1024, 0.75 + 1.5 / 1024)            # the sheet's spot of plain mid grey
GLOWS = {'glow_warm': ('#ffc46a', 2.6), 'glow_fire': ('#ff8a2a', 4.0), 'glow_cyan': ('#6af0ff', 3.0), 'glow_green': ('#8dff7a', 2.6), 'glow_violet': ('#c08aff', 2.6), 'glow_ice': ('#a8e4ff', 1.6)}
TAU = math.tau
UP = Vector((0, 0, 1))


def rgb(c):
    if isinstance(c, str):
        c = c.lstrip('#')
        return tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(c)


def mix(a, b, t):
    a, b = rgb(a), rgb(b)
    t = max(0.0, min(1.0, t))
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def mul(c, k):
    c = rgb(c)
    k = k if isinstance(k, (tuple, list)) else (k, k, k)
    return tuple(max(0.0, min(1.0, c[i] * k[i])) for i in range(3))


def lin(v):
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def n3(p, f=1.0, s=0.0):
    return noise.noise(Vector((p[0] * f + s, p[1] * f + s * 1.7, p[2] * f - s * 0.6)))


class Prop:
    def __init__(self, name):
        self.name = name
        self.rnd = random.Random(zlib.crc32(name.encode()))
        self.seed = self.rnd.random() * 60
        self.prims = {}
        self.solids = []                                   # (verts, tris) that throw ambient shade
        self._bvh = None
        self.stack = [Matrix.Identity(4)]

    # ---- raw geometry
    def prim(self, mat):
        return self.prims.setdefault(mat, dict(p=[], n=[], u=[], c=[], i=[]))

    def vert(self, mat, p, n, c, u=None):
        q, M = self.prim(mat), self.stack[-1]
        q['p'].append(M @ Vector(p)); q['n'].append((M.to_3x3() @ Vector(n)).normalized()); q['c'].append(rgb(c)); q['u'].append(u or (0.0, 0.0))
        return len(q['p']) - 1

    def tri(self, mat, a, b, c):
        self.prim(mat)['i'] += [a, b, c]

    def quad(self, mat, a, b, c, d):
        self.prim(mat)['i'] += [a, b, c, a, c, d]

    def tris(self):
        return sum(len(q['i']) // 3 for q in self.prims.values())

    def at(self, loc=(0, 0, 0), rot=(0, 0, 0), s=1.0):
        prop, m = self, Matrix.Translation(loc)
        for ax, a in zip('ZYX', (rot[2], rot[1], rot[0])):
            m = m @ Matrix.Rotation(math.radians(a), 4, ax)
        m = m @ Matrix.Diagonal((s, s, s, 1))

        class _C:
            def __enter__(self): prop.stack.append(prop.stack[-1] @ m)
            def __exit__(self, *e): prop.stack.pop()
        return _C()

    # ---- ambient shade: how open the sky is at a point, against the solid parts and the ground
    def solid(self, verts, tris):
        M = self.stack[-1]
        self.solids.append(([M @ Vector(v) for v in verts], tris)); self._bvh = None

    def open(self, p, n, reach=3.0, rays=20, ground=True):
        if self._bvh is None:
            vs, ts = [], []
            for v, t in self.solids:
                k = len(vs); vs += v; ts += [tuple(i + k for i in f) for f in t]
            self._bvh = BVHTree.FromPolygons(vs, ts) if ts else False
        M = self.stack[-1]
        p, n = M @ Vector(p), (M.to_3x3() @ Vector(n)).normalized()
        hit = 0.0
        for k in range(rays):
            z = 1 - (k + 0.5) / rays * 0.94; r = math.sqrt(1 - z * z); a = k * 2.39996
            d = Vector((math.cos(a) * r, math.sin(a) * r, z))
            d = n.to_track_quat('Z', 'Y') @ d
            if ground and d.z < -1e-3 and p.z / -d.z < reach:
                hit += 0.55 * (1 - p.z / -d.z / reach); continue
            if self._bvh:
                h = self._bvh.ray_cast(p + n * 0.04, d, reach)
                if h[0] is not None:
                    hit += 1 - 0.7 * h[3] / reach
        return 1 - hit / rays

    # ---- tubes: trunks, limbs, stems
    def tube(self, pts, rad, color, seg=6, mat='srf_bark', cap=True, lobes=0, lobe=0.0, paint=None, shade=True, solid=False):
        """A tapering tube through pts. lobes: root flutes at the foot. paint(p, n, t, col) may change the colour."""
        pts = [Vector(p) for p in pts]
        rings, m = [], len(pts)
        ref = Vector((1, 0, 0)) if abs((pts[1] - pts[0]).normalized().x) < 0.9 else Vector((0, 1, 0))
        SV, ST = [], []
        wrap = mat.startswith('srf_'); mid = rad(0.4) if callable(rad) else (rad[0] + rad[1]) / 2        # metres of picture round the tube, one number so the grain runs true
        girth, u0, v0 = max(0.12, TAU * mid), self.rnd.random(), self.rnd.random()
        L = [0.0]
        for i in range(1, m):
            L.append(L[-1] + (pts[i] - pts[i - 1]).length)
        for i, p in enumerate(pts):
            t = L[i] / L[-1]
            d = (pts[min(m - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
            x = (ref - d * ref.dot(d)).normalized(); y = d.cross(x); ref = x
            r = rad(t) if callable(rad) else rad[0] + (rad[1] - rad[0]) * t
            ring = []
            for k in range(seg + 1 if wrap else seg):                             # a wrapped picture needs its seam
                a = TAU * (k % seg) / seg
                rr = r * (1 + lobe * max(0.0, 1 - t * 4.2) ** 1.6 * math.cos(a * lobes + self.seed)) if lobes else r
                rr *= 1 + 0.13 * n3(p + x * math.cos(a) + y * math.sin(a), 2.3, self.seed)
                n = x * math.cos(a) + y * math.sin(a)
                q = p + n * rr
                c = rgb(color)
                if paint:
                    c = paint(q, n, t, c)
                ring.append(self.vert(mat, q, n, c, (u0 + k / seg * girth, v0 + L[i]) if wrap else None))
                if k < seg:
                    SV.append(q)
            rings.append(ring)
        for i in range(m - 1):
            for k in range(seg):
                k2 = (k + 1) % seg; kr = k + 1 if wrap else k2
                self.quad(mat, rings[i][k], rings[i][kr], rings[i + 1][kr], rings[i + 1][k])
                ST += [(i * seg + k, i * seg + k2, (i + 1) * seg + k2), (i * seg + k, (i + 1) * seg + k2, (i + 1) * seg + k)]
        if cap:
            d = (pts[-1] - pts[-2]).normalized(); r = rad(1.0) if callable(rad) else rad[1]
            c = rgb(color); c = paint(pts[-1], d, 1.0, c) if paint else c
            tip = self.vert(mat, pts[-1] + d * r * 0.7, d, c, (u0 + girth / 2, v0 + L[-1] + r))
            for k in range(seg):
                self.tri(mat, rings[-1][k], rings[-1][k + 1 if wrap else (k + 1) % seg], tip)
        if solid:
            self.solid(SV, ST)
        return pts

    def path(self, start, d, length, n=5, wander=0.18, up=0.0, droop=0.0):
        """Points of a limb that wanders and turns up (or droops)."""
        p, d = Vector(start), Vector(d).normalized()
        out = [p.copy()]
        for i in range(n):
            t = (i + 1) / n
            d = (d + Vector((self.rnd.uniform(-1, 1), self.rnd.uniform(-1, 1), self.rnd.uniform(-0.6, 0.6))) * wander + UP * up / n - UP * droop * t / n).normalized()
            p = p + d * (length / n)
            out.append(p.copy())
        return out

    # ---- leaf cards
    def card(self, c, n, up, w, h, cell, col, mat='fol', bend=0.0, norm=None, base=False, seg=1, droop=0.0, flip=False, sub=None):
        """A card facing n, its top toward up. base: c is the middle of its bottom edge. col: a colour, or f(u, v) with
        v 0 at the bottom. bend: how far the corners fall back (metres). droop: the tip sinks (metres), with seg 2+."""
        c, n = Vector(c), Vector(n).normalized()
        up = Vector(up); y = (up - n * up.dot(n))
        y = y.normalized() if y.length > 1e-4 else n.orthogonal().normalized()
        x = y.cross(n)
        k = CELL[cell]; cx, cy, cw = (k % 4) / 4, (k // 4) / 4, 0.25
        if sub is not None:
            cw = 0.125; cx += (sub % 2) * cw; cy += (sub // 2) * cw
        e = 0.0035
        rows = []
        for j in range(seg + 1):
            v = j / seg; row = []
            for u in (0.0, 1.0):
                off = (v if base else v - 0.5) * h
                p = c + x * ((u - 0.5) * w) + y * off - n * (bend * (1 if (seg == 1 or j in (0, seg)) else 0.15)) - UP * (droop * v * v)
                cc = col(u, v) if callable(col) else col
                uu = (1 - u) if flip else u
                nn = Vector(norm(p) if callable(norm) else norm) if norm is not None else n
                row.append(self.vert(mat, p, nn, cc, (cx + e + uu * (cw - 2 * e), cy + e + (1 - v) * (cw - 2 * e))))
            rows.append(row)
        for j in range(seg):
            self.quad(mat, rows[j][0], rows[j][1], rows[j + 1][1], rows[j + 1][0])

    # ---- a leaf mass: a dark core and cards laid over it like tiles
    def core(self, c, r, col0, col1, sub=2, amp=0.16, mat='fol', norm=None):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
        s = self.rnd.random() * 50; c, r = Vector(c), Vector(r); vs, ts = [], []
        for v in bm.verts:
            d = v.co.normalized(); k = 1 + noise.noise(d * 1.7 + Vector((s, s, s))) * amp * 2
            vs.append(c + Vector((d.x * r.x, d.y * r.y, d.z * r.z)) * k)
        for f in bm.faces:
            ids = [v.index for v in f.verts]; ts.append(tuple(ids))
        bm.free()
        self.solid(vs, ts)
        return vs, ts, c, r, col0, col1, mat

    def paint_core(self, made):
        vs, ts, c, r, col0, col1, mat = made
        bk = CELL['mass']; bx, by = (bk % 4) / 4, (bk // 4) / 4
        shade = {}
        for i, p in enumerate(vs):
            d = p - c; n = Vector((d.x / r.x ** 2, d.y / r.y ** 2, d.z / r.z ** 2)).normalized()
            shade[i] = (n, 0.42 + 0.58 * self.open(p + n * 0.06, n, 2.2, 12))
        for t in ts:
            P = [vs[i] for i in t]; fn = (P[1] - P[0]).cross(P[2] - P[0]).normalized()
            ax = max(range(3), key=lambda k: abs(fn[k])); ua, va = [(1, 2), (0, 2), (0, 1)][ax]
            us, ws = [p[ua] / 1.9 for p in P], [p[va] / 1.9 for p in P]
            du, dv = max(us) - min(us), max(ws) - min(ws); k = min(1.0, 0.9 / max(du, dv, 1e-6))
            ou, ov = self.rnd.random() * (0.94 - du * k) + 0.03, self.rnd.random() * (0.94 - dv * k) + 0.03
            ids = []
            for j, i in enumerate(t):
                n, o = shade[i]
                ids.append(self.vert(mat, vs[i], n, mul(mix(col0, col1, n.z * 0.5 + 0.5), o), (bx + 0.25 * (ou + (us[j] - min(us)) * k), by + 0.25 * (ov + (ws[j] - min(ws)) * k))))
            self.tri(mat, *ids)

    def crown(self, masses, cell, dark, mid, light, size=1.15, density=1.0, core=0.8, below=-0.5, stray=0.1, tilt=0.5, sub=2, accent=None, centre=None, flat=0.0, heart=0.5):
        """masses: [(centre, (rx, ry, rz))]. Cards tile each mass where it is not inside another one. core 0: no dark inside
        (a crown light falls through); heart: how light the inside is."""
        rnd = self.rnd; size *= 0.9; light = mul(mix(light, '#8a9a78', 0.22), (0.74, 0.78, 0.7)); mid = mix(mul(mid, 0.92), '#5a6a50', 0.12)
        ms = [(Vector(c), Vector(r)) for c, r in masses]
        mid_c = Vector(centre) if centre else sum((c for c, r in ms), Vector()) / len(ms)
        made = [self.core(c, r * core, mul(dark, heart), mul(mix(dark, mid, 0.55), min(1.0, heart * 1.6)), sub=sub if r.x > 1.0 else 1) for c, r in ms] if core else []
        for m in made:
            self.paint_core(m)
        zs = [c.z - r.z for c, r in ms] + [c.z + r.z for c, r in ms]; z0, z1 = min(zs), max(zs)
        cards = []
        for mi, (c, r) in enumerate(ms):
            area = 4 * math.pi * ((r.x * r.y) ** 1.6 / 3 + (r.x * r.z) ** 1.6 / 3 + (r.y * r.z) ** 1.6 / 3) ** (1 / 1.6)
            n = max(6, int(area / (size * size) * 2.5 * density)); ph = rnd.random() * TAU; tone = rnd.uniform(-0.12, 0.12)
            for k in range(n):
                z = 1 - 2 * (k + 0.5) / n
                if z < below - rnd.random() * 0.15:
                    continue
                a = k * 2.39996 + ph + rnd.uniform(-0.2, 0.2); q = math.sqrt(1 - z * z)
                d = Vector((math.cos(a) * q, math.sin(a) * q, z))
                out = rnd.random() < stray
                p = c + Vector((d.x * r.x, d.y * r.y, d.z * r.z)) * (rnd.uniform(1.1, 1.24) if out else rnd.uniform(0.86, 1.04))
                if any(j != mi and ((p.x - oc.x) / o.x) ** 2 + ((p.y - oc.y) / o.y) ** 2 + ((p.z - oc.z) / o.z) ** 2 < 0.72 for j, (oc, o) in enumerate(ms)):
                    continue
                nn = Vector((d.x / r.x, d.y / r.y, d.z / r.z)).normalized()
                cards.append((p, nn, out, tone))
        rnd.shuffle(cards)
        for p, nn, out, tone in cards:
            face = (nn + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.7, 0.9))) * tilt + UP * flat).normalized()
            s = size * rnd.uniform(0.72, 1.18) * (0.72 if out else 1)
            ln = (nn * 0.62 + (p - mid_c).normalized() * 0.3 + UP * 0.28).normalized()
            o = self.open(p, nn, 2.6, 14)
            t = 0.5 + 0.5 * nn.z; hgt = (p.z - z0) / (z1 - z0)
            v = 0.34 * t + 0.3 * hgt + 0.36 * o + tone + rnd.uniform(-0.1, 0.1)
            col = mix(dark, mid, v / 0.5) if v < 0.5 else mix(mid, light, (v - 0.5) / 0.42)
            if accent and rnd.random() < accent[1]:
                col = mix(col, accent[0], rnd.uniform(0.4, 0.85))
            col = mul(col, (0.56 + 0.5 * o) * rnd.uniform(0.94, 1.06))
            spin = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
            up = spin
            lo = mul(col, (0.8, 0.84, 0.92))
            self.card(p, face, up, s, s, cell, (lambda u, w, a=lo, b=mul(col, 1.08): mix(a, b, w)) if up.z > 0 else (lambda u, w, a=lo, b=mul(col, 1.08): mix(b, a, w)), bend=s * s * 0.09, norm=ln, flip=rnd.random() < 0.5)
        return ms

    # ---- a surface of revolution (mushroom caps, bulbs)
    def lathe(self, prof, seg, paint, mat, wob=0.03, close=True, wave=0.0, waves=5):
        """prof: [(r, z)] from the axis outward or the other way; normals from the profile."""
        rows, SV, ST = [], [], []
        for j, (r, z) in enumerate(prof):
            a0, b0 = prof[max(0, j - 1)], prof[min(len(prof) - 1, j + 1)]
            tr, tz = b0[0] - a0[0], b0[1] - a0[1]; l = math.hypot(tr, tz) or 1
            row = []
            for k in range(seg):
                a = TAU * k / seg; k1 = 1 + wob * n3((math.cos(a) * 1.4, math.sin(a) * 1.4, z), 1.3, self.seed)
                p = Vector((math.cos(a) * r * k1, math.sin(a) * r * k1, z + wave * math.sin(a * waves + self.seed) * (r / max(q[0] for q in prof)) ** 3))
                n = Vector((math.cos(a) * tz / l, math.sin(a) * tz / l, -tr / l))
                row.append(self.vert(mat, p, n, paint(p, n, a, j / (len(prof) - 1)))); SV.append(p)
            rows.append(row)
        for j in range(len(prof) - 1):
            for k in range(seg):
                k2 = (k + 1) % seg
                self.quad(mat, rows[j][k], rows[j][k2], rows[j + 1][k2], rows[j + 1][k])
                ST += [(j * seg + k, j * seg + k2, (j + 1) * seg + k2), (j * seg + k, (j + 1) * seg + k2, (j + 1) * seg + k)]
        self.solid(SV, ST)

    def lump(self, c, r, color, mat='srfw_moss', sub=1, amp=0.12, top=None, rot=None, floor=None, ao=False):
        """A small smooth lump: apples, cushions, snow, buds."""
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
        r = Vector(r) if isinstance(r, (tuple, list, Vector)) else Vector((r, r, r)); c = Vector(c); s = self.rnd.random() * 40; ids = {}
        q = rot or Quaternion()
        for v in bm.verts:
            d = v.co.normalized(); k = 1 + noise.noise(d * 1.6 + Vector((s, s, s))) * amp * 2
            p = c + q @ Vector((d.x * r.x * k, d.y * r.y * k, d.z * r.z * k))
            if floor is not None:
                p.z = max(floor, p.z)
            n = (q @ Vector((d.x / r.x, d.y / r.y, d.z / r.z))).normalized()
            col = mix(color, top or color, n.z * 0.5 + 0.5); col = mul(col, 0.78 + 0.27 * (n.z * 0.5 + 0.5))
            if ao:
                col = mul(col, 0.5 + 0.5 * self.open(p + n * 0.03, n, 1.5, 10))
            ids[v.index] = self.vert(mat, p, n, col)
        for f in bm.faces:
            self.tri(mat, *[ids[v.index] for v in f.verts])
        bm.free()

    # ---- a sculpted mesh (rock): faces from Blender, split normals at hard edges, painted by a function
    def mesh(self, me, paint, mat, crease=38.0, rays=22, reach=2.0, solid=True, mat_of=None):
        me.calc_loop_triangles(); cosr = math.cos(math.radians(crease))
        V = [v.co.copy() for v in me.vertices]; T = [tuple(t.vertices) for t in me.loop_triangles]
        FN = [(V[b] - V[a]).cross(V[c] - V[a]) for a, b, c in T]; U = [f.normalized() if f.length > 1e-12 else UP for f in FN]
        around = [[] for _ in V]
        for fi, t in enumerate(T):
            for i in t:
                around[i].append(fi)
        nbr = [set() for _ in V]
        for a, b, c in T:
            nbr[a] |= {b, c}; nbr[b] |= {a, c}; nbr[c] |= {a, b}
        if solid:
            self.solid(V, T)
        VN, col = [], []
        for i, p in enumerate(V):
            n = sum((FN[f] for f in around[i]), Vector()); n = n.normalized() if n.length > 1e-12 else UP; VN.append(n)
        for i, p in enumerate(V):
            e = [V[j] - p for j in nbr[i]]; cur = -sum(d.normalized().dot(VN[i]) for d in e) / max(1, len(e)) if e else 0       # > 0 on edges, < 0 in hollows
            col.append((self.open(p + VN[i] * 0.02, VN[i], reach, rays), cur))
        cache = {}
        for fi, t in enumerate(T):
            m = mat_of(sum((V[i] for i in t), Vector()) / 3, U[fi]) if mat_of else mat
            ids = []
            for i in t:
                n = sum((FN[f] for f in around[i] if U[f].dot(U[fi]) > cosr), Vector()).normalized()
                key = (m, i, tuple(round(x, 2) for x in n))
                if key not in cache:
                    cache[key] = self.vert(m, V[i], n, paint(V[i], n, *col[i]))
                ids.append(cache[key])
            self.tri(m, *ids)


# ---------------------------------------------------------------- rock: chunks cut by planes, fused, bedded, cracked, thinned
def sculpt(chunks, seed, tris, voxel, bed=0.0, tilt=(0.18, 0.08), step=0.28, cracks=2, rough=0.03, floor=0.0, sag=None):
    """chunks: [(centre, (rx, ry, rz), cuts)]. bed: how far the harder beds stand out (metres), step: their thickness."""
    rnd = random.Random(seed); bm = bmesh.new()
    for c, r, cuts in chunks:
        res = bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0); planes = []
        for _ in range(cuts):
            d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0.15, 0.8))).normalized(); planes.append((d, rnd.uniform(0.62, 0.86)))
        for v in res['verts']:
            p = v.co.copy()
            for d, k in planes:
                over = p.dot(d) - k
                if over > 0:
                    p -= d * over
            v.co = Vector(c) + Vector((p.x * r[0], p.y * r[1], p.z * r[2]))
    me = bpy.data.meshes.new('rock'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('rock', me); bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; bpy.ops.object.modifier_apply(modifier='r')
    me = ob.data; ax = Vector((tilt[0], tilt[1], 1)).normalized()
    fault = [(Vector((math.cos(a), math.sin(a), rnd.uniform(-0.25, 0.25))).normalized(), rnd.uniform(-0.45, 0.45) * chunks[0][1][0]) for a in [rnd.uniform(0, math.pi) for _ in range(cracks)]]
    bw = {}
    me.update()
    nn = [v.normal.copy() for v in me.vertices]
    for v, n in zip(me.vertices, nn):
        p = v.co.copy(); h = p.dot(ax) + 0.12 * n3(p, 0.9, seed); side = 1 - abs(n.z) * 0.85; off = 0.0
        if bed:
            f = h / step; i = math.floor(f); q = f - i
            hard = random.Random(i * 7 + seed).uniform(-0.5, 1.0)
            off += bed * side * (hard * smooth(0.0, 0.16, q) * (1 - smooth(0.86, 1.0, q)) - 0.55 * (1 - smooth(0.0, 0.1, min(q, 1 - q))))
        for d, k in fault:
            t = abs(p.dot(d) - k + 0.14 * n3(p, 1.6, seed + 9))
            off -= (1 - smooth(0.0, voxel * 1.5, t)) * voxel * 1.7
        off += rough * (n3(p, 3.1, seed + 3) + 0.5 * n3(p, 7.0, seed + 5))
        q2 = p + n * off
        v.co = q2
    bm = bmesh.new(); bm.from_mesh(me)
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, floor), plane_no=(0, 0, 1), clear_inner=True)
    bm.to_mesh(me); bm.free()
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1.0, tris / max(1, sum(len(p.vertices) - 2 for p in me.polygons))); bpy.ops.object.modifier_apply(modifier='d')
    me = ob.data.copy(); bpy.data.objects.remove(ob, do_unlink=True)
    return me, ax


# ---------------------------------------------------------------- the file
def write_glb(path, props):
    """One node per prop, interleaved vertices: float positions, byte normals, short UVs and linear colour."""
    blob = bytearray(); views, accs, meshes, nodes, mats, mat_ix = [], [], [], [], [], {}

    def material(name):
        if name not in mat_ix:
            m = {'name': name, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 0.85}}
            if name in GLOWS:
                c = [lin(v) for v in rgb(GLOWS[name][0])]
                m['pbrMetallicRoughness'].update(baseColorFactor=[*c, 1], roughnessFactor=0.6); m['emissiveFactor'] = c
                m['extensions'] = {'KHR_materials_emissive_strength': {'emissiveStrength': GLOWS[name][1]}}
            if name.startswith('fol') or name in ('env_ds', 'srfw_leaf'):
                m['doubleSided'] = True
            mat_ix[name] = len(mats); mats.append(m)
        return mat_ix[name]
    for P in props:
        prims = []
        if 'fol' in P.prims and P.name.startswith(('tree_', 'fern', 'reeds')):        # small painted parts ride along with the leaves
            b = P.prims['fol']
            for q in ('env', 'env_ds', 'srfw_snow'):
                a = P.prims.pop(q, None)
                if a:
                    k = len(b['p']); b['i'] += [i + k for i in a['i']]; b['p'] += a['p']; b['n'] += a['n']; b['c'] += a['c']; b['u'] += [FLAT] * len(a['p'])
        if 'fol' in P.prims and P.name.startswith('tree_'):                           # cores first, cards in no order: the shadow draws only the first third
            b = P.prims['fol']; I = b['i']; core, rest = [], []
            for q in range(0, len(I) - 2, 3):
                u = b['u'][I[q]]; (core if 0.5 < u[0] < 0.75 and u[1] > 0.75 and u != FLAT else rest).append(I[q:q + 3])
            pairs = [rest[q:q + 2] for q in range(0, len(rest), 2)]; random.Random(5).shuffle(pairs)
            b['i'] = [i for t in core for i in t] + [i for p in pairs for t in p for i in t]
        if 'env' in P.prims and 'env_ds' in P.prims:                              # one draw fewer
            a, b = P.prims.pop('env'), P.prims['env_ds']; k = len(b['p'])
            b['i'] += [i + k for i in a['i']]
            for f in 'pnuc':
                b[f] += a[f]
        for name, q in P.prims.items():
            if not q['i']:
                continue
            n, uv, glow = len(q['p']), name.startswith('fol') or name.startswith('srf_'), name.startswith('glow_')
            metres = name.startswith('srf_'); usz = (8 if metres else 4) if uv else 0; stride = 12 + 4 + usz + (0 if glow else 8)
            while len(blob) % 4: blob.append(0)
            start = len(blob); lo, hi = [1e9] * 3, [-1e9] * 3
            for i in range(n):
                p, nr = q['p'][i], q['n'][i]; pos = (p.x, p.z, -p.y)
                pos = struct.unpack('<3f', struct.pack('<3f', *pos))
                lo = [min(a, b) for a, b in zip(lo, pos)]; hi = [max(a, b) for a, b in zip(hi, pos)]
                blob += struct.pack('<3f4b', *pos, *[max(-127, min(127, round(v * 127))) for v in (nr.x, nr.z, -nr.y)], 0)
                if metres:
                    blob += struct.pack('<2f', *q['u'][i])
                elif uv:
                    blob += struct.pack('<2H', *[max(0, min(65535, round(v * 65535))) for v in q['u'][i]])
                if not glow:
                    blob += struct.pack('<4H', *[max(0, min(65535, round(lin(v) * 65535))) for v in q['c'][i]], 0)
            views.append({'buffer': 0, 'byteOffset': start, 'byteLength': len(blob) - start, 'byteStride': stride, 'target': 34962}); vb = len(views) - 1

            def acc(off, ct, ty, norm=False, **k):
                accs.append({'bufferView': vb, 'byteOffset': off, 'componentType': ct, 'count': n, 'type': ty, **({'normalized': True} if norm else {}), **k}); return len(accs) - 1
            at = {'POSITION': acc(0, 5126, 'VEC3', min=list(lo), max=list(hi)), 'NORMAL': acc(12, 5120, 'VEC3', True)}
            if uv:
                at['TEXCOORD_0'] = acc(16, 5126, 'VEC2') if metres else acc(16, 5123, 'VEC2', True)
            if not glow:
                at['COLOR_0'] = acc(16 + usz, 5123, 'VEC3', True)
            while len(blob) % 4: blob.append(0)
            s2 = len(blob); big = n > 65535
            blob += struct.pack(f"<{len(q['i'])}{'I' if big else 'H'}", *q['i'])
            views.append({'buffer': 0, 'byteOffset': s2, 'byteLength': len(blob) - s2, 'target': 34963})
            accs.append({'bufferView': len(views) - 1, 'componentType': 5125 if big else 5123, 'count': len(q['i']), 'type': 'SCALAR'})
            prims.append({'attributes': at, 'indices': len(accs) - 1, 'material': material(name)})
        meshes.append({'name': P.name, 'primitives': prims}); nodes.append({'name': P.name, 'mesh': len(meshes) - 1})
    while len(blob) % 4: blob.append(0)
    doc = {'asset': {'version': '2.0', 'generator': 'aotd natkit'}, 'extensionsUsed': ['KHR_mesh_quantization', 'KHR_materials_emissive_strength'], 'extensionsRequired': ['KHR_mesh_quantization'],
           'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'materials': mats, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    js = json.dumps(doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
    return len(js) + len(blob) + 28
