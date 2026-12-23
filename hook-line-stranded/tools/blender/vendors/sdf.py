"""Signed-distance modelling + meshing kit for the vendors. Frame everywhere: +X the person's left, +Y up, +Z front, metres."""
import bpy, math
import numpy as np
import openvdb
from mathutils.bvhtree import BVHTree
from mathutils import Vector

F = np.float32
BIG = 0.12

def v(*a): return np.array(a, dtype=np.float64)
def nrm(a): a = np.asarray(a, float); return a / (np.linalg.norm(a) + 1e-12)
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def frame(x, y, z, o):
    M = np.eye(4); M[:3, 0] = x; M[:3, 1] = y; M[:3, 2] = z; M[:3, 3] = o; return M
def T(x, y, z): M = np.eye(4); M[:3, 3] = (x, y, z); return M
def S(x, y=None, z=None):
    M = np.eye(4); M[0, 0] = x; M[1, 1] = x if y is None else y; M[2, 2] = x if z is None else z; return M
def Rx(a): c, s = math.cos(a), math.sin(a); M = np.eye(4); M[1:3, 1:3] = [[c, -s], [s, c]]; return M
def Ry(a): c, s = math.cos(a), math.sin(a); M = np.eye(4); M[0, 0] = c; M[0, 2] = s; M[2, 0] = -s; M[2, 2] = c; return M
def Rz(a): c, s = math.cos(a), math.sin(a); M = np.eye(4); M[:2, :2] = [[c, -s], [s, c]]; return M
def xf(M, p): p = np.asarray(p, float); return p @ M[:3, :3].T + M[:3, 3]
def about(M, p): return T(*p) @ M @ T(*(-np.asarray(p, float)))

# ---- value noise (seeded, smooth)
_perm = np.random.RandomState(7).permutation(256).astype(np.int32); _perm = np.concatenate([_perm, _perm])
_val = np.random.RandomState(9).uniform(-1, 1, 256).astype(F)
def noise(x, y, z):
    xi, yi, zi = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32), np.floor(z).astype(np.int32)
    fx, fy, fz = (x - xi).astype(F), (y - yi).astype(F), (z - zi).astype(F)
    fx, fy, fz = [f * f * f * (f * (f * 6 - 15) + 10) for f in (fx, fy, fz)]
    def h(i, j, k): return _val[_perm[_perm[_perm[(xi + i) & 255] + ((yi + j) & 255)] + ((zi + k) & 255)] & 255]
    a = h(0,0,0) * (1 - fx) + h(1,0,0) * fx; b = h(0,1,0) * (1 - fx) + h(1,1,0) * fx
    c = h(0,0,1) * (1 - fx) + h(1,0,1) * fx; d = h(0,1,1) * (1 - fx) + h(1,1,1) * fx
    return (a * (1 - fy) + b * fy) * (1 - fz) + (c * (1 - fy) + d * fy) * fz
def fbm(p, f, o=4, seed=0):
    p = np.asarray(p); r = 0; a = 0.5
    for i in range(o): r = r + a * noise(p[..., 0] * f + seed * 17.3 + i * 5.1, p[..., 1] * f + seed * 3.7, p[..., 2] * f - seed * 9.1); a *= 0.5; f *= 2.03
    return r

# ---- shapes
class Shape:
    def __init__(s): s.ops = []; s.M = np.eye(4); s.tag = ''
    def at(s, M, tag=None):
        s.M = M
        if tag is not None: s.tag = tag
        return s
    def _add(s, fn, c, r, k, mode='add'):
        sc = abs(np.linalg.det(s.M[:3, :3])) ** (1 / 3); mx = max(np.linalg.norm(s.M[:3, i]) for i in range(3))
        s.ops.append((fn, np.linalg.inv(s.M), sc, xf(s.M, c), r * mx, k * sc, mode, s.tag)); return s
    def ell(s, c, r, k=0.01, rot=None, mode='add'):
        c = np.asarray(c, float); r = np.asarray(r, float); R = None
        if rot is not None: R = (Rx(rot[0]) @ Ry(rot[1]) @ Rz(rot[2]))[:3, :3]
        def fn(x, y, z):
            x, y, z = x - F(c[0]), y - F(c[1]), z - F(c[2])
            if R is not None: x, y, z = [F(R[0, i]) * x + F(R[1, i]) * y + F(R[2, i]) * z for i in range(3)]
            k0 = np.sqrt((x / F(r[0])) ** 2 + (y / F(r[1])) ** 2 + (z / F(r[2])) ** 2)
            k1 = np.sqrt((x / F(r[0] ** 2)) ** 2 + (y / F(r[1] ** 2)) ** 2 + (z / F(r[2] ** 2)) ** 2)
            return np.where(k0 < 1, (k0 - 1) * F(r.min()), k0 * (k0 - 1) / np.maximum(k1, F(1e-6)))
        return s._add(fn, c, r.max(), k, mode)
    def sph(s, c, r, k=0.01, mode='add'):
        c = np.asarray(c, float)
        return s._add(lambda x, y, z: np.sqrt((x - F(c[0])) ** 2 + (y - F(c[1])) ** 2 + (z - F(c[2])) ** 2) - F(r), c, r, k, mode)
    def cone(s, a, b, ra, rb=None, k=0.01, mode='add'):
        rb = ra if rb is None else rb; a = np.asarray(a, float); b = np.asarray(b, float); ab = b - a; L2 = max(1e-12, ab @ ab)
        def fn(x, y, z):
            x, y, z = x - F(a[0]), y - F(a[1]), z - F(a[2])
            t = np.clip((x * F(ab[0]) + y * F(ab[1]) + z * F(ab[2])) / F(L2), 0, 1)
            return np.sqrt((x - t * F(ab[0])) ** 2 + (y - t * F(ab[1])) ** 2 + (z - t * F(ab[2])) ** 2) - (F(ra) + t * F(rb - ra))
        return s._add(fn, (a + b) / 2, math.sqrt(L2) / 2 + max(ra, rb), k, mode)
    def tube(s, pts, r, k=0.01, k2=0.002, mode='add'):
        """polyline as ONE primitive (inner joins hard/round), so it blends once with k."""
        pts = np.asarray(pts, float); r = np.broadcast_to(np.asarray(r, float), (len(pts),)); c = pts.mean(0)
        def fn(x, y, z):
            d = None
            for i in range(len(pts) - 1):
                a, ab = pts[i], pts[i + 1] - pts[i]; L2 = max(1e-12, ab @ ab)
                X, Y, Z = x - F(a[0]), y - F(a[1]), z - F(a[2]); t = np.clip((X * F(ab[0]) + Y * F(ab[1]) + Z * F(ab[2])) / F(L2), 0, 1)
                e = np.sqrt((X - t * F(ab[0])) ** 2 + (Y - t * F(ab[1])) ** 2 + (Z - t * F(ab[2])) ** 2) - (F(r[i]) + t * F(r[i + 1] - r[i]))
                d = e if d is None else np.minimum(d, e)
            return d
        return s._add(fn, c, np.linalg.norm(pts - c, axis=1).max() + r.max(), k, mode)
    def bez(s, a, b, c, ra, rb, n=8, k=0.01, mode='add'):
        a, b, c = [np.asarray(q, float) for q in (a, b, c)]; t = np.linspace(0, 1, n + 1)[:, None]
        return s.tube((1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c, ra + (rb - ra) * t[:, 0], k, mode=mode)
    def box(s, c, h, rd, k=0.01, rot=None, mode='add'):
        c = np.asarray(c, float); R = np.eye(3) if rot is None else (Rx(rot[0]) @ Ry(rot[1]) @ Rz(rot[2]))[:3, :3]
        def fn(x, y, z):
            x, y, z = x - F(c[0]), y - F(c[1]), z - F(c[2]); q = [np.abs(F(R[0, i]) * x + F(R[1, i]) * y + F(R[2, i]) * z) - F(h[i] - rd) for i in range(3)]
            return np.sqrt(np.maximum(q[0], 0) ** 2 + np.maximum(q[1], 0) ** 2 + np.maximum(q[2], 0) ** 2) + np.minimum(np.maximum(q[0], np.maximum(q[1], q[2])), 0) - F(rd)
        return s._add(fn, c, np.linalg.norm(h), k, mode)
    def post(s, fn, c, r): return s._add(fn, c, r, 0, 'post')      # fn(x,y,z,d) local coords -> d (d in local units)

    def eval(s, lo, hi, h, tags=None, margin=0.03):
        lo = np.asarray(lo, float); n = np.ceil((np.asarray(hi, float) - lo) / h).astype(int) + 1
        ax = [(lo[i] + np.arange(n[i]) * h).astype(F) for i in range(3)]
        D = np.full(n, F(BIG))
        for fn, Mi, sc, c, r, k, mode, tag in s.ops:
            if tags is not None and not any(tag.startswith(t) for t in tags): continue
            m = r + (margin if mode == 'add' else 0.004) + k
            a = np.maximum(0, np.floor((c - m - lo) / h)).astype(int); b = np.minimum(n, np.ceil((c + m - lo) / h).astype(int) + 1)
            if np.any(b <= a): continue
            x, y, z = ax[0][a[0]:b[0], None, None], ax[1][None, a[1]:b[1], None], ax[2][None, None, a[2]:b[2]]
            q = [F(Mi[i, 0]) * x + F(Mi[i, 1]) * y + F(Mi[i, 2]) * z + F(Mi[i, 3]) for i in range(3)]
            sl = (slice(a[0], b[0]), slice(a[1], b[1]), slice(a[2], b[2])); d0 = D[sl]
            if mode == 'post': D[sl] = fn(*q, d0 / F(sc)) * F(sc); continue
            d = fn(*q) * F(sc)
            if mode == 'add':
                D[sl] = np.minimum(d0, d) - (np.maximum(F(k) - np.abs(d0 - d), 0) ** 2 / F(4 * k) if k > 0 else 0)
            else:
                d = -d; D[sl] = np.maximum(d0, d) + (np.maximum(F(k) - np.abs(d0 - d), 0) ** 2 / F(4 * k) if k > 0 else 0)
        return Grid(D, lo, h)

class Grid:
    def __init__(g, D, lo, h): g.D, g.lo, g.h = D, np.asarray(lo, float), h
    def coords(g):
        n = g.D.shape; return [(g.lo[i] + np.arange(n[i]) * g.h).astype(F).reshape([-1 if j == i else 1 for j in range(3)]) for i in range(3)]
    def sample(g, P):
        q = (np.asarray(P) - g.lo) / g.h; q = np.clip(q, 0, np.array(g.D.shape) - 1.001); i = q.astype(int); f = (q - i)
        r = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1):
                    r = r + g.D[i[:, 0] + a, i[:, 1] + b, i[:, 2] + c] * (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
        return r
    def grad(g, P, e=None):
        e = e or g.h; o = np.eye(3) * e; G = np.stack([g.sample(P + o[i]) - g.sample(P - o[i]) for i in range(3)], 1)
        return G / (np.linalg.norm(G, axis=1, keepdims=True) + 1e-9)
    def mesh(g, iso=0.0):
        B = 3 * g.h; A = np.clip(g.D - F(iso), -B, B).astype(F)
        G = openvdb.FloatGrid(background=B); G.copyFromArray(A, tolerance=0.0)
        P, Q = G.convertToQuads(isovalue=0.0)
        P = P.astype(float) * g.h + g.lo; Q = Q.astype(np.int64)
        a, b, c = P[Q[:200, 0]], P[Q[:200, 1]], P[Q[:200, 2]]; n = np.cross(b - a, c - a)
        if np.sum(n * g.grad(a)) < 0: Q = Q[:, ::-1]
        return P, Q

# ---- blender mesh helpers
def to_obj(P, faces, name='m'):
    me = bpy.data.meshes.new(name); faces = np.asarray(faces, dtype=np.int32); n, k = faces.shape
    me.vertices.add(len(P)); me.vertices.foreach_set('co', np.asarray(P, dtype=F).ravel())
    me.loops.add(n * k); me.loops.foreach_set('vertex_index', faces.ravel())
    me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, n * k, k, dtype=np.int32))
    me.update(calc_edges=True); me.validate()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def from_obj(o, tris=True):
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh()
    P = np.empty(len(me.vertices) * 3, F); me.vertices.foreach_get('co', P)
    if tris:
        me.calc_loop_triangles(); Fc = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', Fc); Fc = Fc.reshape(-1, 3)
    else:
        Fc = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', Fc); Fc = Fc.reshape(-1, 4)
    e.to_mesh_clear(); return P.reshape(-1, 3).astype(float), Fc.astype(np.int64)
def kill(o): me = o.data; bpy.data.objects.remove(o, do_unlink=True); bpy.data.meshes.remove(me)
def tri(Q): Q = np.asarray(Q); return Q if Q.shape[1] == 3 else np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])
def compact(P, Fc, *attrs):
    u, inv = np.unique(Fc, return_inverse=True); r = [P[u], inv.reshape(Fc.shape)] + [a[u] for a in attrs]; return r
def vnormals(P, Fc):
    Fc = tri(Fc); a, b, c = P[Fc[:, 0]], P[Fc[:, 1]], P[Fc[:, 2]]; n = np.cross(b - a, c - a); N = np.zeros_like(P)
    for i in range(3): np.add.at(N, Fc[:, i], n)
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)
def decimate(P, Fc, target, weight=None, wf=1.0):
    n = len(tri(Fc))
    if n <= target: return P, tri(Fc)
    o = to_obj(P, Fc); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = target / n
    if weight is not None:
        g = o.vertex_groups.new(name='w'); lv = np.round(np.clip(weight, 0, 1) * 10).astype(int)
        for l in range(11):
            ix = np.nonzero(lv == l)[0]
            if len(ix): g.add(ix.tolist(), 1.0 - l / 10, 'REPLACE')     # low group weight = protected
        m.vertex_group = 'w'; m.vertex_group_factor = wf
    r = from_obj(o); kill(o); return r
def bvh(P, Fc): return BVHTree.FromPolygons([tuple(p) for p in P], [tuple(int(i) for i in f) for f in tri(Fc)])
def project(tree, P, off=0.0):
    out = np.empty_like(np.asarray(P, float)); N = np.empty_like(out)
    for i, p in enumerate(P):
        h = tree.find_nearest(Vector(p)); out[i] = h[0] + h[1] * off; N[i] = h[1]
    return out, N
def raydrop(tree, P, d, off=0.0):
    """shoot from P along d onto the tree; misses fall back to nearest"""
    out = np.empty_like(np.asarray(P, float)); d = Vector(d)
    for i, p in enumerate(P):
        h = tree.ray_cast(Vector(p), d)
        if h[0] is None: h = tree.find_nearest(Vector(p))
        out[i] = np.array(h[0]) - np.array(d) * off
    return out
def gridfaces(nu, nv, closeu=False):
    a = np.arange(nu if closeu else nu - 1)[:, None]; b = np.arange(nv - 1)[None, :]; i1 = (a + 1) % nu
    return np.stack(np.broadcast_arrays(a * nv + b, i1 * nv + b, i1 * nv + b + 1, a * nv + b + 1), -1).reshape(-1, 4)
def catmull(pts, n):
    pts = np.asarray(pts, float); p = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]]); m = len(pts) - 1
    t = np.linspace(0, m, n); i = np.minimum(t.astype(int), m - 1); f = (t - i)[:, None]; a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)

def shape_pts(s, P, tags=None):
    """evaluate a Shape at scattered points"""
    P = np.asarray(P); D = np.full(len(P), F(10.0))
    for fn, Mi, sc, c, r, k, mode, tag in s.ops:
        if tags is not None and not any(tag.startswith(t) for t in tags): continue
        q = [(P @ Mi[i, :3] + Mi[i, 3]).astype(F) for i in range(3)]
        if mode == 'post': D = fn(*q, D / F(sc)) * F(sc); continue
        d = fn(*q) * F(sc)
        if mode != 'add': d = -d
        hh = np.maximum(F(k) - np.abs(D - d), 0) ** 2 / F(4 * k) if k > 0 else 0
        D = np.minimum(D, d) - hh if mode == 'add' else np.maximum(D, d) + hh
    return D
