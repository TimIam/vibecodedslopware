# Signed-distance sculpting for the real-look boss: primitives are blended into a voxel grid with smooth unions and
# cuts, and the zero surface is meshed with surface nets. Everything is numpy; Blender only sees the finished mesh.
#
#   g = Grid(lo, hi, voxel, mirror=True)      mirror: the grid holds y >= 0 only and every primitive is also added
#                                             mirrored, so the field is symmetric; mesh() returns the whole thing
#   g.add(Ell(c, r, rot), k)                  smooth union, blend radius k
#   g.cut(Ell(...), k)                        smooth subtraction
#   g.floor(z)                                nothing below z (flat soles)
#   V, F = g.mesh()                           vertices (n, 3) and quads (m, 4), wound outwards
#   g.sample(P), g.grad(P)                    the field and its unit gradient at points (for normals)

import math
import numpy as np


def unit(v):
    v = np.asarray(v, np.float64)
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, 1e-12)


def rotm(rx=0.0, ry=0.0, rz=0.0):
    """Rotation matrix from Euler degrees (XYZ order): columns are the turned axes."""
    a, b, c = (math.radians(x) for x in (rx, ry, rz))
    Rx = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    Ry = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]])
    Rz = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    return Rz @ Ry @ Rx


MIR = np.diag([1.0, -1.0, 1.0])


class Ell:
    """An ellipsoid: centre c, radii r, rot = Euler degrees or a 3x3 matrix."""

    def __init__(self, c, r, rot=None):
        self.c = np.asarray(c, np.float64)
        self.r = np.asarray(r, np.float64)
        if rot is None:
            self.R = np.eye(3)
        elif np.ndim(rot) == 1:
            self.R = rotm(*rot)
        else:
            self.R = np.asarray(rot, np.float64)

    def bbox(self):
        M = self.R * self.r[None, :]
        h = np.sqrt((M ** 2).sum(axis=1))
        return self.c - h, self.c + h

    def dist(self, P):
        q = (P - self.c) @ self.R
        k0 = np.linalg.norm(q / self.r, axis=-1)
        k1 = np.linalg.norm(q / (self.r ** 2), axis=-1)
        return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)

    def mirrored(self):
        return Ell(self.c * (1, -1, 1), self.r, MIR @ self.R)

    def centred(self):
        return abs(self.c[1]) < 1e-9 and abs(self.R[1, 0]) < 1e-9 and abs(self.R[1, 2]) < 1e-9 and abs(self.R[0, 1]) < 1e-9 and abs(self.R[2, 1]) < 1e-9


class Cone:
    """A round cone from a (radius ra) to b (radius rb); `scale` squashes it in world axes about a."""

    def __init__(self, a, b, ra, rb, scale=None):
        self.a = np.asarray(a, np.float64)
        self.b = np.asarray(b, np.float64)
        self.ra, self.rb = float(ra), float(rb)
        self.scale = None if scale is None else np.asarray(scale, np.float64)

    def bbox(self):
        r = max(self.ra, self.rb)
        lo = np.minimum(self.a, self.b) - r
        hi = np.maximum(self.a, self.b) + r
        if self.scale is not None:
            lo = self.a + (lo - self.a) * self.scale
            hi = self.a + (hi - self.a) * self.scale
            lo, hi = np.minimum(lo, hi), np.maximum(lo, hi)
        return lo, hi

    def dist(self, P):
        s = 1.0
        if self.scale is not None:
            P = self.a + (P - self.a) / self.scale
            s = float(self.scale.min())
        a, b, r1, r2 = self.a, self.b, self.ra, self.rb
        ba = b - a
        l2 = float(np.dot(ba, ba))
        rr = r1 - r2
        a2 = l2 - rr * rr
        il2 = 1.0 / l2
        pa = P - a
        y = pa @ ba
        z = y - l2
        xv = pa * l2 - y[..., None] * ba
        x2 = (xv * xv).sum(-1)
        y2 = y * y * l2
        z2 = z * z * l2
        k = np.sign(rr) * rr * rr * x2
        d3 = (np.sqrt(np.maximum(x2 * a2 * il2, 0)) + y * rr) * il2 - r1
        d1 = np.sqrt(x2 + z2) * il2 - r2
        d2 = np.sqrt(x2 + y2) * il2 - r1
        d = np.where(np.sign(z) * a2 * z2 > k, d1, np.where(np.sign(y) * a2 * y2 < k, d2, d3))
        return d * s

    def mirrored(self):
        return Cone(self.a * (1, -1, 1), self.b * (1, -1, 1), self.ra, self.rb, self.scale)

    def centred(self):
        return abs(self.a[1]) < 1e-9 and abs(self.b[1]) < 1e-9


class Isect:
    """The intersection of primitives (two offset ellipsoids make a lens)."""

    def __init__(self, prims):
        self.prims = prims

    def bbox(self):
        b = [p.bbox() for p in self.prims]
        return np.max([x[0] for x in b], 0), np.min([x[1] for x in b], 0)

    def dist(self, P):
        return np.max(np.stack([p.dist(P) for p in self.prims]), 0)

    def mirrored(self):
        return Isect([p.mirrored() for p in self.prims])

    def centred(self):
        return all(p.centred() for p in self.prims)


def chain(pts, radii, scale=None):
    """Round cones through pts with the given radii."""
    return [Cone(pts[i], pts[i + 1], radii[i], radii[i + 1], scale) for i in range(len(pts) - 1)]


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b * (1 - h) + a * h - k * h * (1 - h)


def ssub(a, b, k):
    """Remove b from a."""
    if k <= 0:
        return np.maximum(a, -b)
    h = np.clip(0.5 - 0.5 * (a + b) / k, 0.0, 1.0)
    return a * (1 - h) + (-b) * h + k * h * (1 - h)


class Grid:
    def __init__(self, lo, hi, voxel, mirror=True):
        lo = np.asarray(lo, np.float64).copy()
        hi = np.asarray(hi, np.float64)
        self.mirror = mirror
        if mirror:
            lo[1] = 0.0
        self.lo = lo
        self.vox = float(voxel)
        self.n = (np.ceil((hi - self.lo) / voxel)).astype(int) + 1
        self.D = np.full(tuple(self.n), 0.5, np.float32)
        self._full = None

    def _region(self, prims, margin):
        b0 = np.min([p.bbox()[0] for p in prims], 0)
        b1 = np.max([p.bbox()[1] for p in prims], 0)
        i0 = np.maximum(np.floor((b0 - margin - self.lo) / self.vox).astype(int), 0)
        i1 = np.minimum(np.ceil((b1 + margin - self.lo) / self.vox).astype(int) + 1, self.n)
        if np.any(i1 <= i0):
            return None, None
        ax = [self.lo[a] + np.arange(i0[a], i1[a]) * self.vox for a in range(3)]
        X, Y, Z = np.meshgrid(*ax, indexing='ij')
        return tuple(slice(i0[a], i1[a]) for a in range(3)), np.stack([X, Y, Z], -1)

    def _both(self, prims):
        if not isinstance(prims, (list, tuple)):
            prims = [prims]
        out = []
        for p in prims:
            out.append(p)
            if self.mirror and not p.centred():
                out.append(p.mirrored())
        return out

    def add(self, prims, k=0.0, inner=None):
        """Smooth union. A list is first joined among itself with blend `inner` (default k), then into the field."""
        self._full = None
        groups = [self._both(prims)] if inner is not None or not isinstance(prims, (list, tuple)) else [[p] for p in self._both(prims)]
        if inner is not None and self.mirror:
            # the two sides are separate groups
            ps = prims if isinstance(prims, (list, tuple)) else [prims]
            groups = [list(ps)]
            if not all(p.centred() for p in ps):
                groups.append([p.mirrored() for p in ps])
        for grp in groups:
            sl, G = self._region(grp, k + (inner or 0) + 3 * self.vox)
            if sl is None:
                continue
            d = None
            for p in grp:
                dp = p.dist(G).astype(np.float32)
                d = dp if d is None else smin(d, dp, inner or 0.0)
            self.D[sl] = smin(self.D[sl], d, k)
        return self

    def cut(self, prims, k=0.0):
        self._full = None
        for p in self._both(prims):
            sl, G = self._region([p], k + 3 * self.vox)
            if sl is None:
                continue
            self.D[sl] = ssub(self.D[sl], p.dist(G).astype(np.float32), k)
        return self

    def floor(self, z):
        self._full = None
        zs = self.lo[2] + np.arange(self.n[2]) * self.vox
        self.D = np.maximum(self.D, (z - zs)[None, None, :].astype(np.float32))
        return self

    def ceil(self, z, k=0.0):
        """Nothing above z."""
        self._full = None
        zs = self.lo[2] + np.arange(self.n[2]) * self.vox
        self.D = np.maximum(self.D, (zs - z)[None, None, :].astype(np.float32))
        return self

    def full(self):
        """(D, lo) of the whole field (both sides when mirrored)."""
        if self._full is None:
            if self.mirror:
                D = np.concatenate([self.D[:, :0:-1, :], self.D], axis=1)
                lo = self.lo.copy()
                lo[1] = -(self.n[1] - 1) * self.vox
                self._full = (D, lo)
            else:
                self._full = (self.D, self.lo)
        return self._full

    def sample(self, P):
        D, lo = self.full()
        n = np.array(D.shape)
        g = (np.asarray(P, np.float64) - lo) / self.vox
        g = np.clip(g, 0, n - 1.001)
        i = np.floor(g).astype(int)
        f = g - i
        out = 0.0
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    w = ((f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1])
                         * (f[..., 2] if dz else 1 - f[..., 2]))
                    out = out + w * D[i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz]
        return out

    def grad(self, P, h=None):
        h = h or self.vox * 1.5
        P = np.asarray(P, np.float64)
        g = np.stack([self.sample(P + np.array(e) * h) - self.sample(P - np.array(e) * h)
                      for e in ((1, 0, 0), (0, 1, 0), (0, 0, 1))], -1)
        return unit(g)

    def mesh(self):
        D, lo = self.full()
        return surface_nets(D, lo, self.vox)


def surface_nets(D, lo, vox):
    s = D < 0
    nx, ny, nz = D.shape
    offs = [(0, 0, 0), (1, 0, 0), (0, 1, 0), (1, 1, 0), (0, 0, 1), (1, 0, 1), (0, 1, 1), (1, 1, 1)]
    anyin = None
    allin = None
    for o in offs:
        c = s[o[0]:nx - 1 + o[0], o[1]:ny - 1 + o[1], o[2]:nz - 1 + o[2]]
        anyin = c.copy() if anyin is None else (anyin | c)
        allin = c.copy() if allin is None else (allin & c)
    act = anyin & ~allin
    del anyin, allin
    ci = np.argwhere(act)
    del act
    vals = np.stack([D[ci[:, 0] + o[0], ci[:, 1] + o[1], ci[:, 2] + o[2]] for o in offs], 1).astype(np.float64)
    offa = np.array(offs, np.float64)
    edges = [(0, 1), (2, 3), (4, 5), (6, 7), (0, 2), (1, 3), (4, 6), (5, 7), (0, 4), (1, 5), (2, 6), (3, 7)]
    acc = np.zeros((len(ci), 3))
    cnt = np.zeros(len(ci))
    for a, b in edges:
        va, vb = vals[:, a], vals[:, b]
        m = (va < 0) != (vb < 0)
        t = np.where(m, va / np.where(m, va - vb, 1.0), 0.0)
        p = offa[a][None, :] + t[:, None] * (offa[b] - offa[a])[None, :]
        acc[m] += p[m]
        cnt[m] += 1
    V = lo + (ci + acc / np.maximum(cnt, 1)[:, None]) * vox
    shp = (nx - 1, ny - 1, nz - 1)
    lin = np.ravel_multi_index(ci.T, shp)

    def vid(i, j, k):
        return np.searchsorted(lin, np.ravel_multi_index((i, j, k), shp))

    faces = []
    ex = s[:-1, 1:-1, 1:-1] != s[1:, 1:-1, 1:-1]
    i, j, k = np.nonzero(ex); j = j + 1; k = k + 1
    q = np.stack([vid(i, j - 1, k - 1), vid(i, j, k - 1), vid(i, j, k), vid(i, j - 1, k)], 1)
    flip = ~s[i, j, k]
    q[flip] = q[flip][:, ::-1]
    faces.append(q)
    ey = s[1:-1, :-1, 1:-1] != s[1:-1, 1:, 1:-1]
    i, j, k = np.nonzero(ey); i = i + 1; k = k + 1
    q = np.stack([vid(i - 1, j, k - 1), vid(i - 1, j, k), vid(i, j, k), vid(i, j, k - 1)], 1)
    flip = ~s[i, j, k]
    q[flip] = q[flip][:, ::-1]
    faces.append(q)
    ez = s[1:-1, 1:-1, :-1] != s[1:-1, 1:-1, 1:]
    i, j, k = np.nonzero(ez); i = i + 1; j = j + 1
    q = np.stack([vid(i - 1, j - 1, k), vid(i, j - 1, k), vid(i, j, k), vid(i - 1, j, k)], 1)
    flip = ~s[i, j, k]
    q[flip] = q[flip][:, ::-1]
    faces.append(q)
    return V, np.concatenate(faces, 0)


def to_mesh(bpy, name, V, F, smooth_iter=2, smooth_fac=0.5, tris=None, warp=None, unwarp=None):
    """Makes a Blender mesh object from surface-net quads, relaxes it, decimates it to about `tris` triangles and
    returns (verts (n, 3) float array, faces list of index tuples). warp / unwarp: the decimation is done in a
    stretched copy of space (warp(P) -> P', unwarp its inverse), so what is blown up there keeps more triangles."""
    protect, protect_k = None, 0.0
    if smooth_iter and warp is not None:
        # relax before stretching, so the smoothing is even
        V, F = to_mesh(bpy, name + '_pre', V, F, smooth_iter, smooth_fac)
        smooth_iter = 0
    if warp is not None:
        V = warp(np.asarray(V, np.float64))
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(V))
    me.vertices.foreach_set('co', np.asarray(V, np.float32).ravel())
    me.loops.add(len(F) * 4)
    me.loops.foreach_set('vertex_index', np.asarray(F, np.int32).ravel())
    me.polygons.add(len(F))
    me.polygons.foreach_set('loop_start', np.arange(0, len(F) * 4, 4, dtype=np.int32))
    me.polygons.foreach_set('loop_total', np.full(len(F), 4, np.int32))
    me.update(calc_edges=True)
    me.validate()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if smooth_iter:
        m = ob.modifiers.new('smooth', 'SMOOTH')
        m.factor = smooth_fac
        m.iterations = smooth_iter
    if tris:
        n0 = len(F) * 2
        m = ob.modifiers.new('dec', 'DECIMATE')
        m.ratio = min(1.0, tris / n0)
        if protect is not None and protect_k > 0:
            w = protect(np.asarray(V, np.float64))
            vg = ob.vertex_groups.new(name='protect')
            # the decimate modifier collapses weighted vertices LATER (they keep their detail)
            for i in np.nonzero(w > 0.01)[0]:
                vg.add([int(i)], float(w[i]), 'REPLACE')
            m.vertex_group = 'protect'
            m.invert_vertex_group = True
            m.vertex_group_factor = protect_k
    dg = bpy.context.evaluated_depsgraph_get()
    out = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    n = len(out.vertices)
    co = np.empty(n * 3, np.float32)
    out.vertices.foreach_get('co', co)
    faces = [tuple(p.vertices) for p in out.polygons]
    bpy.data.meshes.remove(out)
    P = co.reshape(n, 3).astype(np.float64)
    if unwarp is not None:
        P = unwarp(P)
    return P, faces
