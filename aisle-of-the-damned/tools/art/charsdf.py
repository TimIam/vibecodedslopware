"""Sculpting kernel for the characters (used by charlib.py): soft organic forms as signed distance functions.

A shape is a plain function f(P) -> distance, P an (n, 3) numpy array. Primitives (ell, cone, box ...) are joined with
soft(k, a, b, ...) so a nose grows out of a face and a thumb out of a palm; cut() carves, bump() adds folds.
sculpt() samples a shape on a grid, extracts a smooth mesh (surface nets), pulls every vertex onto the true surface,
collapses it to a triangle budget (Blender's decimator, denser where `dens` says) and returns points, normals taken
from the shape itself (so a light mesh still shades like the dense one) and faces.
"""
import bpy
import numpy as np
from math import radians
from mathutils import Euler


def A(*v):
    return np.array(v, dtype=np.float64)


def _rot(rot):
    return np.array(Euler([radians(a) for a in rot], "XYZ").to_matrix()) if rot is not None else None


# ------------------------------------------------------------------ primitives
def ell(c, r, rot=None):
    c = A(*c); r = A(*(r if hasattr(r, "__len__") else (r, r, r))); M = _rot(rot)

    def f(P):
        q = P - c
        if M is not None:
            q = q @ M
        k0 = np.sqrt(((q / r) ** 2).sum(1)); k1 = np.sqrt(((q / (r * r)) ** 2).sum(1))
        return np.where(k0 < 1e-6, -r.min(), k0 * (k0 - 1.0) / np.maximum(k1, 1e-9))
    return f


def cone(a, b, ra, rb=None, sq=None):
    """A round cone: a sphere of radius ra at a, rb at b, the hull between. sq = (sx, sy, sz): squash space about a."""
    a = A(*a); b = A(*b); rb = ra if rb is None else rb; ab = b - a; L2 = float(ab @ ab) or 1e-9
    s = A(*sq) if sq is not None else None

    def f(P):
        q = P - a
        if s is not None:
            q = q / s
        t = np.clip(q @ ab / L2, 0, 1)
        d = np.sqrt(((q - t[:, None] * ab) ** 2).sum(1)) - (ra + (rb - ra) * t)
        return d * (s.min() if s is not None else 1.0)
    return f


def chain(pts, rs, k=0.0, sq=None):
    fs = [cone(pts[i], pts[i + 1], rs[i], rs[i + 1], sq) for i in range(len(pts) - 1)]
    return soft(k, *fs) if len(fs) > 1 else fs[0]


def box(c, h, r=0.01, rot=None):
    c = A(*c); h = A(*h) - r; M = _rot(rot)

    def f(P):
        q = P - c
        if M is not None:
            q = q @ M
        q = np.abs(q) - h
        return np.sqrt((np.maximum(q, 0) ** 2).sum(1)) + np.minimum(q.max(1), 0) - r
    return f


def lathe(prof, n=2.0, x=0.0):
    """A body from a table of rings [(z, rx, ry, y)] (superellipse exponent n), smoothly interpolated."""
    T = np.array(prof, dtype=np.float64); zs = T[:, 0]

    def cub(z, col):
        # Catmull-Rom through the table
        z = np.clip(z, zs[0], zs[-1]); i = np.clip(np.searchsorted(zs, z) - 1, 0, len(zs) - 2)
        h = zs[i + 1] - zs[i]; t = (z - zs[i]) / h; v = T[:, col]
        m = np.empty_like(v); m[1:-1] = (v[2:] - v[:-2]) / (zs[2:] - zs[:-2]); m[0] = (v[1] - v[0]) / (zs[1] - zs[0]); m[-1] = (v[-1] - v[-2]) / (zs[-1] - zs[-2])
        t2, t3 = t * t, t * t * t
        return (2 * t3 - 3 * t2 + 1) * v[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * v[i + 1] + (t3 - t2) * h * m[i + 1]

    def f(P):
        z = P[:, 2]; rx, ry, yc = cub(z, 1), cub(z, 2), cub(z, 3)
        q = (np.abs((P[:, 0] - x) / rx) ** n + np.abs((P[:, 1] - yc) / ry) ** n) ** (1.0 / n)
        d = (q - 1.0) * np.minimum(rx, ry)
        over = np.maximum(z - zs[-1], zs[0] - z)
        return np.maximum(d, over)
    f.cub = cub
    return f


# ------------------------------------------------------------------ combining
def _smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def soft(k, *fs):
    def f(P):
        d = fs[0](P)
        for g in fs[1:]:
            d = _smin(d, g(P), k)
        return d
    return f


def cut(k, a, *bs):
    """a minus each b, with a soft edge of k."""
    def f(P):
        d = a(P)
        for b in bs:
            d = -_smin(-d, b(P), k)
        return d
    return f


def both(k, a, b):
    return lambda P: -_smin(-a(P), -b(P), k)


def sym(f):
    """The same on both sides (x and -x)."""
    def g(P):
        Q = P.copy(); Q[:, 0] = np.abs(Q[:, 0])
        return f(Q)
    return g


def bump(f, h):
    """Push the surface out by h(P) metres."""
    return lambda P: f(P) - h(P)


def grow(f, d):
    return lambda P: f(P) - d


def bell(x, c, w):
    return np.exp(-((x - c) / w) ** 2)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ noise
def _hash(i, j, k, s):
    n = (i * 73856093) ^ (j * 19349663) ^ (k * 83492791) ^ (s * 2654435)
    n = (n ^ (n >> 13)) * 1274126177
    n = n ^ (n >> 16)
    return (n & 0xFFFF) / 65535.0


def noise(P, freq=1.0, seed=0):
    """Value noise 0..1."""
    q = np.asarray(P) * freq + 64.0; i = np.floor(q).astype(np.int64); f = q - i; f = f * f * (3 - 2 * f); out = 0.0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out = out + w * _hash(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
    return out


def fbm(P, freq=1.0, seed=0, oct=3):
    a, s, t = 1.0, 0.0, 0.0
    for o in range(oct):
        s = s + a * noise(P, freq * 2 ** o, seed + o * 7); t += a; a *= 0.5
    return s / t


# ------------------------------------------------------------------ surface nets
def grad(f, P, e=0.0012):
    g = np.empty_like(P)
    for a in range(3):
        d = np.zeros(3); d[a] = e
        g[:, a] = (f(P + d) - f(P - d)) / (2 * e)
    return g


def onto(f, P, steps=3, lim=0.02):
    for _ in range(steps):
        g = grad(f, P); l2 = np.maximum((g * g).sum(1), 1e-6)
        st = (f(P) / l2)[:, None] * g
        ln = np.sqrt((st * st).sum(1)); st *= np.minimum(1.0, lim / np.maximum(ln, 1e-9))[:, None]
        P = P - st
    return P


def nets(f, lo, hi, h):
    lo = A(*lo); n = np.maximum(3, np.ceil((A(*hi) - lo) / h).astype(int) + 1)
    # coarse pass first: only the blocks near the surface are sampled finely
    ax = [lo[a] + np.arange(n[a]) * h for a in range(3)]
    val = np.full(n, 1.0)
    st = 4
    c = [np.arange(0, n[a] + st, st) for a in range(3)]
    I, J, K = np.meshgrid(*c, indexing="ij")
    Pc = np.stack([lo[0] + I.ravel() * h, lo[1] + J.ravel() * h, lo[2] + K.ravel() * h], 1)
    vc = f(Pc).reshape(I.shape)
    near = np.abs(vc) < st * h * 3.2
    sign = np.where(vc < 0, -1.0, 1.0)
    up = lambda M: np.repeat(np.repeat(np.repeat(M, st, 0), st, 1), st, 2)[:n[0] + st, :n[1] + st, :n[2] + st]
    # a coarse sample speaks for the block centred on it
    nr = np.pad(up(near), 0); sg = up(sign); o = st // 2
    N = nr[o:o + n[0], o:o + n[1], o:o + n[2]]; Sg = sg[o:o + n[0], o:o + n[1], o:o + n[2]]
    val[:N.shape[0], :N.shape[1], :N.shape[2]] = Sg
    ii = np.argwhere(N)
    val[ii[:, 0], ii[:, 1], ii[:, 2]] = f(lo + ii * h)
    s = val < 0
    cor = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    cnt = sum(s[i:n[0] - 1 + i, j:n[1] - 1 + j, k:n[2] - 1 + k].astype(np.int8) for i, j, k in cor)
    act = (cnt > 0) & (cnt < 8)
    cells = np.argwhere(act); idx = np.full(act.shape, -1, dtype=np.int64); idx[act] = np.arange(len(cells))
    acc = np.zeros((len(cells), 3)); num = np.zeros(len(cells))
    for a in range(3):
        for u in (0, 1):
            for v in (0, 1):
                o0 = [0, 0, 0]; o0[(a + 1) % 3] = u; o0[(a + 2) % 3] = v; o1 = list(o0); o1[a] = 1
                c0 = cells + o0; c1 = cells + o1
                v0 = val[c0[:, 0], c0[:, 1], c0[:, 2]]; v1 = val[c1[:, 0], c1[:, 1], c1[:, 2]]
                x = (v0 < 0) != (v1 < 0); t = np.where(x, v0 / np.where(x, v0 - v1, 1.0), 0.0)
                p = c0 + t[:, None] * (A(*o1) - A(*o0))
                acc[x] += p[x]; num[x] += 1
    V = lo + acc / np.maximum(num, 1)[:, None] * h
    F = []
    for a in range(3):
        b, c_ = (a + 1) % 3, (a + 2) % 3
        sl0 = [slice(None)] * 3; sl1 = [slice(None)] * 3; sl0[a] = slice(0, n[a] - 1); sl1[a] = slice(1, n[a])
        x = np.argwhere(s[tuple(sl0)] != s[tuple(sl1)])
        x = x[(x[:, b] > 0) & (x[:, c_] > 0) & (x[:, b] < n[b] - 1) & (x[:, c_] < n[c_] - 1)]
        q = []
        for u, v in ((0, 0), (1, 0), (1, 1), (0, 1)):
            y = x.copy(); y[:, b] -= u; y[:, c_] -= v
            q.append(idx[y[:, 0], y[:, 1], y[:, 2]])
        q = np.stack(q, 1); ins = s[x[:, 0], x[:, 1], x[:, 2]]
        q[~ins] = q[~ins][:, ::-1]
        F.append(q)
    F = np.concatenate(F); F = F[(F >= 0).all(1)]
    return V, F


def _decimate(V, F, target, dens):
    me = bpy.data.meshes.new("_sdf")
    me.vertices.add(len(V)); me.vertices.foreach_set("co", V.astype(np.float32).ravel())
    tri = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
    me.loops.add(len(tri) * 3); me.loops.foreach_set("vertex_index", tri.astype(np.int32).ravel())
    me.polygons.add(len(tri)); me.polygons.foreach_set("loop_start", np.arange(0, len(tri) * 3, 3, dtype=np.int32))
    me.update(calc_edges=True)
    ob = bpy.data.objects.new("_sdf", me); bpy.context.scene.collection.objects.link(ob)
    if len(tri) > target:
        md = ob.modifiers.new("d", "DECIMATE"); md.ratio = target / len(tri); md.use_collapse_triangulate = True
        if dens is not None:
            vg = ob.vertex_groups.new(name="d")
            w = np.clip(1.0 - dens(V), 0.1, 1.0)            # (a weight of 0 would never give up a triangle)
            for lv in np.unique(np.round(w, 1)):
                vg.add(np.nonzero(np.abs(np.round(w, 1) - lv) < 0.01)[0].tolist(), float(lv), "REPLACE")
            md.vertex_group = "d"; md.vertex_group_factor = 1.0
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); m2 = ev.to_mesh()
    v = np.empty(len(m2.vertices) * 3, dtype=np.float32); m2.vertices.foreach_get("co", v)
    faces = [tuple(p.vertices) for p in m2.polygons]
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    return v.reshape(-1, 3).astype(np.float64), faces


def sculpt(f, lo, hi, h=0.008, tris=800, dens=None):
    """-> (points, normals, faces). dens(P) 0..1: 1 keeps its detail, 0 gives up triangles first."""
    V, F = nets(f, lo, hi, h)
    V = onto(f, V, 2, h)
    v, faces = _decimate(V, F, tris, dens)
    v = onto(f, v, 2, h * 0.6)
    g = grad(f, v, 0.002); g /= np.maximum(np.sqrt((g * g).sum(1)), 1e-9)[:, None]
    return v, g, faces


def cast(f, O, D, far=0.8, steps=48):
    """Distance along rays O + t D from outside (t = far) in to the surface."""
    t = np.full(len(O), far); done = np.zeros(len(O), dtype=bool)
    for _ in range(steps):
        d = f(O + D * t[:, None])
        done |= d < 0.0004
        t = np.where(done, t, t - np.maximum(d * 0.8, 0.0004))
    return np.maximum(t, 0.0)
