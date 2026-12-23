# What the real-look parts of the other look options share (heads.py, horns.py, necks.py, backs.py, tails.py,
# limbs.py, legs.py): sculpting with a cache, tubes with their own cross-sections, mesh splitting, eyes, colours.
#
# boss.py sets T (the toon script's namespace, with the real add_part, clump, eye kit ...) and BD (the body: its
# surface and its SDF grid) before any part is built.

import hashlib
import inspect
import math
import os
import random
import tempfile

import numpy as np
from mathutils import Vector, Quaternion

from . import body as BODY
from .coat import lerp, smooth01, tint, fbm, noise3, MID, fur_uv_body
from .sdf import Ell, Cone, Grid, chain, to_mesh, unit, smin

T = None
BD = None
NOCACHE = False


def V(x, y, z):
    return Vector((x, y, z))


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


# ------------------------------------------------------------------------------------------------ more primitives

class Box:
    """A box (centre c, half sizes h) with its edges rounded by r; rot = Euler degrees."""

    def __init__(self, c, h, r=0.0, rot=None):
        from .sdf import rotm
        self.c = np.asarray(c, np.float64)
        self.h = np.asarray(h, np.float64)
        self.r = float(r)
        self.R = np.eye(3) if rot is None else (rotm(*rot) if np.ndim(rot) == 1 else np.asarray(rot, np.float64))

    def bbox(self):
        M = np.abs(self.R) * self.h[None, :]
        e = M.sum(axis=1)
        return self.c - e, self.c + e

    def dist(self, P):
        q = np.abs((P - self.c) @ self.R) - (self.h - self.r)
        return np.linalg.norm(np.maximum(q, 0.0), axis=-1) + np.minimum(q.max(axis=-1), 0.0) - self.r

    def mirrored(self):
        from .sdf import MIR
        return Box(self.c * (1, -1, 1), self.h, self.r, MIR @ self.R)

    def centred(self):
        R = self.R
        return abs(self.c[1]) < 1e-9 and abs(R[1, 0]) < 1e-9 and abs(R[1, 2]) < 1e-9 and abs(R[0, 1]) < 1e-9 and abs(R[2, 1]) < 1e-9


class Torus:
    """A ring: centre c, axis n, ring radius R, tube radius r (scale = world-axis squash about c)."""

    def __init__(self, c, n, R, r):
        self.c = np.asarray(c, np.float64)
        self.n = unit(n)
        self.R, self.r = float(R), float(r)

    def bbox(self):
        e = self.R + self.r
        return self.c - e, self.c + e

    def dist(self, P):
        q = P - self.c
        h = q @ self.n
        rad = np.linalg.norm(q - h[..., None] * self.n, axis=-1)
        return np.sqrt((rad - self.R) ** 2 + h * h) - self.r

    def mirrored(self):
        return Torus(self.c * (1, -1, 1), self.n * (1, -1, 1), self.R, self.r)

    def centred(self):
        return abs(self.c[1]) < 1e-9 and (abs(self.n[1]) < 1e-9 or abs(abs(self.n[1]) - 1) < 1e-9)


# ------------------------------------------------------------------------------------------------ sculpting

def _cache_path(key):
    return os.path.join(tempfile.gettempdir(), 'endgame_boss_real_part_%s.npz' % hashlib.sha1(key.encode()).hexdigest()[:16])


def sculpt(name, lo, hi, vox, fn, tris, smooth=1, mirror=True, base=None, extra=''):
    """A sculpted piece: fn(g) adds and cuts primitives in a grid over the box lo..hi; the surface is meshed, relaxed
    and decimated to about `tris` triangles. base='body': the grid starts as a copy of the body's own field (so the
    piece can be a changed copy of part of the body: the other heads). Returns (P (n, 3), F triangles, N (n, 3)).
    Cached on disk by the source of fn, of this file's callers and the arguments."""
    key = '|'.join([name, repr((tuple(lo), tuple(hi), vox, tris, smooth, mirror, base)), inspect.getsource(fn), extra,
                    BODY_HASH if base else ''])
    path = _cache_path(key)
    if not NOCACHE and os.path.exists(path):
        d = np.load(path)
        return d['P'], [tuple(int(i) for i in f) for f in d['F']], d['N']
    g = body_grid(lo, hi) if base == 'body' else Grid(lo, hi, vox, mirror=mirror)
    fn(g)
    V0, F0 = g.mesh()
    P, F = to_mesh(T.bpy, name + '_sdf', V0, F0, smooth_iter=smooth, tris=tris)
    F = triangles(F)
    N = g.grad(P)
    np.savez(path, P=P, F=np.asarray(F, np.int32), N=N)
    return P, F, N


BODY_HASH = ''


def body_grid(lo, hi):
    """A grid over lo..hi (snapped to the body grid's own lattice) that starts as the body's field."""
    g0 = BD['grid']
    vox = g0.vox
    lo = np.asarray(lo, np.float64).copy()
    lo[1] = 0.0
    i0 = np.floor((lo - g0.lo) / vox + 1e-6).astype(int)
    i0 = np.maximum(i0, 0)
    g = Grid.__new__(Grid)
    g.mirror = True
    g.vox = vox
    g.lo = g0.lo + i0 * vox
    g.n = (np.ceil((np.asarray(hi, np.float64) - g.lo) / vox)).astype(int) + 1
    g.D = np.full(tuple(g.n), 0.5, np.float32)
    g._full = None
    m = np.minimum(g0.n - i0, g.n)
    g.D[:m[0], :m[1], :m[2]] = g0.D[i0[0]:i0[0] + m[0], i0[1]:i0[1] + m[1], i0[2]:i0[2] + m[2]]
    return g


def triangles(F):
    out = []
    for f in F:
        for k in range(1, len(f) - 1):
            out.append((int(f[0]), int(f[k]), int(f[k + 1])))
    return out


def split(P, F, N, side, extra=None):
    """Cuts a triangle mesh along the zero of side(p) (a function of a point: > 0 is side A). Returns
    (P, N, FA, FB, extra): the vertex arrays with the new vertices on the cut appended, and the faces of each side,
    which share the vertices along the cut. extra: optional list of per-vertex values, interpolated."""
    P = [np.asarray(p, np.float64) for p in P]
    N = [np.asarray(n, np.float64) for n in N]
    extra = list(extra) if extra is not None else None
    s = [float(side(p)) for p in P]
    cache = {}

    def mid(a, b):
        key = (a, b) if a < b else (b, a)
        if key not in cache:
            t = s[a] / (s[a] - s[b])
            P.append(P[a] + (P[b] - P[a]) * t)
            n = N[a] + (N[b] - N[a]) * t
            N.append(n / max(1e-9, np.linalg.norm(n)))
            s.append(0.0)
            if extra is not None:
                extra.append(extra[a] + (extra[b] - extra[a]) * t)
            cache[key] = len(P) - 1
        return cache[key]
    FA, FB = [], []
    for f in F:
        pos = [s[i] > 0 for i in f]
        if all(pos):
            FA.append(tuple(f))
        elif not any(pos):
            FB.append(tuple(f))
        else:
            # rotate so that the odd vertex out comes first
            k = [i for i in range(3) if pos[i] != pos[(i + 1) % 3] and pos[i] != pos[(i + 2) % 3]][0]
            a, b, c = f[k], f[(k + 1) % 3], f[(k + 2) % 3]
            ab, ac = mid(a, b), mid(a, c)
            (FA if s[a] > 0 else FB).append((a, ab, ac))
            other = FB if s[a] > 0 else FA
            other.append((ab, b, c))
            other.append((ab, c, ac))
    return np.asarray(P), np.asarray(N), FA, FB, extra


def add_mesh(P, F, N, mat, weight, color, fur=None, spots=True, long=False, keep=None):
    """Adds triangles F of the sculpted vertices P (with normals N) to the open part: only the vertices in use.
    keep(face centroid) filters the faces. weight / color / fur as B.add (functions get the point)."""
    if keep is not None:
        F = [f for f in F if keep((P[f[0]] + P[f[1]] + P[f[2]]) / 3)]
    if not F:
        return
    used = sorted({i for f in F for i in f})
    idx = {i: k for k, i in enumerate(used)}
    vs = [Vector(P[i]) for i in used]
    ns = [Vector(N[i]) for i in used]
    if callable(color):
        cl = [color(vs[k], ns[k]) for k in range(len(vs))]
        colf = lambda i, co: cl[i]       # noqa: E731
    else:
        colf = color
    if callable(fur):
        fl = [fur(vs[k], ns[k]) for k in range(len(vs))]
        furf = lambda i, co: fl[i]       # noqa: E731
    else:
        furf = fur
    if isinstance(weight, list):
        weight = [weight[i] for i in used]
    T.add_part(vs, [tuple(idx[i] for i in f) for f in F], mat, weight, colf, normals=ns, fix_winding=False, spots=spots,
               long=long, fur=furf)


# ------------------------------------------------------------------------------------------------ tubes

def arc_ts(pts):
    acc = [0.0]
    for a, b in zip(pts, pts[1:]):
        acc.append(acc[-1] + (b - a).length)
    return [a / (acc[-1] or 1.0) for a in acc], acc[-1]


def frames(pts, up=None):
    """Parallel-transported frames along a polyline: [(tangent, side, normal)] (no flips where it passes the
    vertical)."""
    n = len(pts)
    tg = [(pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized() for i in range(n)]
    up = Vector(up) if up is not None else V(0, 0, 1)
    s = tg[0].cross(up)
    if s.length < 1e-4:
        s = tg[0].cross(V(1, 0, 0))
    s.normalize()
    nn = s.cross(tg[0]).normalized()
    out = [(tg[0], s, nn)]
    for i in range(1, n):
        q = tg[i - 1].rotation_difference(tg[i])
        s = (q @ s)
        s = (s - tg[i] * s.dot(tg[i])).normalized()
        nn = s.cross(tg[i]).normalized()
        out.append((tg[i], s, nn))
    return out


def tube(pts, rad, sides=8, up=None, tip=True, root=True, roll=0.0, flat=1.0, fr=None):
    """A tube along pts. rad(t, a, i) -> radius at t (0..1 by arc length; i = the ring) and angle a round it (radians; 0 = the
    frame's side, pi/2 = its normal). tip: ends in the last point; root: closed by a fan at the start. roll(t) or a
    number: the cross-section turns by this many radians. Returns (verts, faces, ts, ang): ts and ang per vertex."""
    pts = [Vector(p) for p in pts]
    ts_, _ = arc_ts(pts)
    fr = fr or frames(pts, up)
    n = len(pts)
    vs, fs, ts, ang = [], [], [], []
    rings = n - 1 if tip else n
    for i in range(rings):
        t = ts_[i]
        d, s, nn = fr[i]
        ro = roll(t) if callable(roll) else roll * t
        for k in range(sides):
            a = 2 * math.pi * k / sides
            r = rad(t, a, i)
            vs.append(pts[i] + (s * math.cos(a + ro) + nn * math.sin(a + ro) * flat) * r)
            ts.append(t)
            ang.append(a)
    for i in range(rings - 1):
        a, b = i * sides, (i + 1) * sides
        for k in range(sides):
            fs.append((a + k, b + k, b + (k + 1) % sides, a + (k + 1) % sides))
    if tip:
        vs.append(pts[-1].copy())
        ts.append(1.0)
        ang.append(0.0)
        a = (rings - 1) * sides
        for k in range(sides):
            fs.append((a + (k + 1) % sides, a + k, len(vs) - 1))
    if root:
        vs.append(pts[0] - fr[0][0] * 0.02)
        ts.append(0.0)
        ang.append(0.0)
        for k in range(sides):
            fs.append((k, (k + 1) % sides, len(vs) - 1))
    return vs, fs, ts, ang


def resample(ctrl, n, per=6):
    """n + 1 points evenly spaced by arc length along the smooth curve through ctrl; returns (points, arc lengths)."""
    pts = T.catmull(ctrl, per)
    acc = [0.0]
    for a, b in zip(pts, pts[1:]):
        acc.append(acc[-1] + (b - a).length)
    total = acc[-1]
    out, ss, j = [], [], 0
    for i in range(n + 1):
        s = total * i / n
        while j < len(pts) - 2 and acc[j + 1] < s:
            j += 1
        k = (s - acc[j]) / max(1e-6, acc[j + 1] - acc[j])
        out.append(pts[j].lerp(pts[j + 1], min(1.0, max(0.0, k))))
        ss.append(s)
    return out, ss


def facet(verts, faces, mat, w, color=1.0, centre=None, fur=None):
    """Hard-edged piece: every face gets its own vertices and its flat normal. color: float, tuple, or a list per
    input vertex."""
    verts = [Vector(v) for v in verts]
    if centre is None:
        centre = sum(verts, V(0, 0, 0)) / len(verts)
    ov, of, on, oc, ow = [], [], [], [], []
    for f in faces:
        p = [verts[i] for i in f]
        n = V(0, 0, 0)
        for k in range(1, len(p) - 1):
            n += (p[k] - p[0]).cross(p[k + 1] - p[0])
        if n.length < 1e-9:
            continue
        n.normalize()
        mid = sum(p, V(0, 0, 0)) / len(p)
        idx = list(f)
        if centre is not False and n.dot(mid - centre) < 0:
            n = -n
            idx.reverse()
        base = len(ov)
        for i in idx:
            ov.append(verts[i])
            on.append(n)
            oc.append(color[i] if isinstance(color, list) else color)
            ow.append(w[i] if isinstance(w, list) else w)
        of.append(tuple(range(base, base + len(idx))))
    col = (lambda i, co: oc[i]) if isinstance(color, list) else color
    T.add_part(ov, of, mat, ow if isinstance(w, list) else w, col, normals=on, fix_winding=False, fur=fur)


def revolve(origin, axis, profile, segs, wob=None):
    """Turns a profile [(radius, height)...] round `axis` at `origin`. A radius of 0 makes a pole. wob(k, i) scales
    the radius of segment k at profile point i. Returns (verts, faces, rows)."""
    side, nrm, d = T.frame_from(Vector(axis))
    vs, fs, rows = [], [], []
    for i, (r, h) in enumerate(profile):
        if r <= 1e-6:
            rows.append([len(vs)])
            vs.append(origin + d * h)
        else:
            row = []
            for k in range(segs):
                a = 2 * math.pi * k / segs
                rr = r * (wob(k, i) if wob else 1.0)
                row.append(len(vs))
                vs.append(origin + d * h + (side * math.cos(a) + nrm * math.sin(a)) * rr)
            rows.append(row)
    for i in range(len(rows) - 1):
        a, b = rows[i], rows[i + 1]
        for k in range(segs):
            k2 = (k + 1) % segs
            if len(a) == 1 and len(b) == 1:
                continue
            # (frame_from's frame is left-handed: these windings face outwards for a profile that runs bottom to top)
            if len(a) == 1:
                fs.append((a[0], b[k2], b[k]))
            elif len(b) == 1:
                fs.append((a[k2], a[k], b[0]))
            else:
                fs.append((a[k2], a[k], b[k], b[k2]))
    return vs, fs, rows


# ------------------------------------------------------------------------------------------------ colours

def ivory(k):
    """Horn / bone / tooth shade k as a warm (r, g, b): darker is browner."""
    k = max(0.0, k)
    return (min(1.0, k), min(1.0, k * lerp(0.9, 0.98, min(1.0, k))), min(1.0, k * lerp(0.74, 0.92, min(1.0, k))))


def grey(k):
    return (k, k, k)


def cells(p, scale, seed=0):
    """A cell pattern (scales, cracks): returns (distance to the cell's edge 0..~0.5, the cell's own random 0..1)."""
    x, y, z = p[0] * scale, p[1] * scale, p[2] * scale
    ix, iy, iz = math.floor(x), math.floor(y), math.floor(z)
    d1, d2, rid = 9.0, 9.0, 0.0
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                r = random.Random((ix + dx) * 73856093 ^ (iy + dy) * 19349663 ^ (iz + dz) * 83492791 ^ seed * 7919)
                cx, cy, cz = ix + dx + r.random(), iy + dy + r.random(), iz + dz + r.random()
                d = math.sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2)
                if d < d1:
                    d1, d2, rid = d, d1, r.random()
                elif d < d2:
                    d2 = d
    return (d2 - d1) * 0.5, rid


def coat(p, n, k=1.0):
    """The coat's shade on a sculpted body surface, as boss.py shades the fused body (without the default face's own
    marks): darker underneath and down the legs, sun-bleached on top, mottled."""
    c = MID * k
    c *= lerp(0.8, 1.0, smooth01(-0.35, 0.6, n[2]))
    c *= lerp(1.0, 1.18, smooth01(11.0, 15.5, p[2]) * smooth01(0.1, 0.8, n[2]))
    c *= lerp(0.72, 1.0, smooth01(0.6, 5.6, p[2]))
    c *= lerp(0.9, 1.1, fbm(p, 0.42, 1))
    return c


def mud(rgb, z, k=0.5, top=2.4):
    """Mud towards the ground."""
    m = (1 - smooth01(0.3, top, z)) * k
    return tuple(lerp(a, b, m) for a, b in zip(rgb, (0.5, 0.46, 0.42)))


# ------------------------------------------------------------------------------------------------ eyes

def eye(E, sy, R=None, look=None, iris=1.0, pupil=0.42, open_up=12, open_low=23, wide=50, slant=-17, rim=0.34,
        mat_iris='eye', w=None, slit=False):
    """head.py's real eye with its parameters open: E centre, R radius, look the way it looks, iris a shade of the
    amber (or an (r, g, b)), pupil its radius as a share of R, the lid opening in degrees (wide: half the width,
    open_up / open_low: how far the lids stand open above and below), slant: the outer corner's lift. slit: an
    upright slit pupil."""
    E = Vector(E)
    R = R or BODY.EYE_R
    w = w or T.HEAD
    look = (Vector(look) if look is not None else V(0.76, 0.62 * sy, 0.04)).normalized()
    hx = V(0, 0, 1).cross(look)
    if hx.length < 1e-4:
        hx = V(0, 1, 0)
    hx.normalize()
    vy = look.cross(hx).normalized()
    if slant:
        q = Quaternion(look, math.radians(slant * (sy or 1)))
        hx, vy = q @ hx, q @ vy
    v, f = T.uv_sphere(E, (R, R, R), 10, 7)
    T.add_part(v, f, 'sclera', w, (0.5, 0.36, 0.3) if iris == 1.0 else (0.72, 0.66, 0.6))
    C = E + look * 0.16 * R
    v, f = T.uv_sphere(C, (0.9 * R,) * 3, 12, 8)
    ic = iris if isinstance(iris, tuple) else (iris, iris * 0.96, iris * 0.9)

    def iris_col(i, co):
        a = math.degrees(math.acos(max(-1, min(1, (co - C).normalized().dot(look)))))
        k = lerp(1.0, 0.36, smooth01(34, 52, a)) * lerp(0.72, 1.0, smooth01(8, 30, a))
        return (k * ic[0], k * ic[1], k * ic[2])
    T.add_part(v, f, mat_iris, w, iris_col)
    pr = pupil * R
    v, f = T.uv_sphere((0, 0, 0), (pr * (0.42 if slit else 1.0), pr, pr * (1.5 if slit else 1.0)), 8, 5)
    c = E + look * (0.67 * R if not slit else 0.6 * R)
    if slit:
        v = [c + hx * p.x * 1.0 + look * p.y + vy * p.z for p in v]
    else:
        v = [c + p for p in v]
    T.add_part(v, f, 'pupil', w)
    v, f = T.uv_sphere(E + (look * 1.0 + vy * 0.34 + hx * 0.2 * (sy or 1)) * R, (0.1 * R,) * 3, 6, 4)
    T.add_part(v, f, 'glint', w)
    NA = 18
    A_, BU, BL = math.radians(wide), math.radians(open_up), math.radians(open_low)
    OUT = math.radians(112)
    vs, cols, nrm, fu = [], [], [], []
    for j in range(NA):
        ph = 2 * math.pi * j / NA
        cph, sph = math.cos(ph), math.sin(ph)
        b = BU if sph > 0 else BL
        th0 = 1.0 / math.sqrt((cph / A_) ** 2 + (sph / b) ** 2)
        upk = smooth01(-0.3, 0.6, sph)
        rl = lerp(1.1, 1.22, upk)
        for i, (th, rad, sh, u) in enumerate(((th0 + 0.03, 1.0, rim, 0.0), (th0, rl, rim + 0.04, 0.0),
                                              (lerp(th0, OUT, 0.34), rl * 1.02, rim + 0.12, 0.04),
                                              (lerp(th0, OUT, 0.7), rl, rim + 0.2, 0.1), (OUT, rl * 0.9, rim + 0.24, 0.16))):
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
    a, b, c = (vs[k] for k in fs[1][:3])
    if (b - a).cross(c - a).dot((a + b + c) / 3 - E) < 0:
        fs = [tuple(reversed(f_)) for f_ in fs]
    T.add_part(vs, fs, 'fur', w, lambda i, co: cols[i], normals=nrm, fix_winding=False, spots=False,
               fur=lambda i, co: fu[i])


def cone_tooth(a, b, r, w, sides=4, blunt=0.2, mat='tooth', stain=0.62):
    """A tooth from its root a to its point b."""
    a, b = Vector(a), Vector(b)
    pts = [a, a.lerp(b, 0.5), b]
    v, f, ts = T.sweep(pts, lambda t: r * ((1 - t) ** 0.8 * (1 - blunt) + blunt * (1 - t * t)) + 0.015, sides)
    T.add_part(v, f[:-1], mat, w, lambda i, co, ts=ts: ivory(lerp(stain, 1.0, smooth01(0.0, 0.6, ts[i]))))


def scute(p, n, along, L, Wd, h, mat, w, shade, fur=(0.0, 0.3), sink=0.06):
    """A keeled plate lying on a surface at p (normal n), its long axis `along`: a low hexagon with a ridge."""
    p, n = Vector(p), Vector(n).normalized()
    a = Vector(along)
    a = (a - n * a.dot(n)).normalized()
    s = n.cross(a)
    o = p - n * sink
    vs = [o + a * (L * x) + s * (Wd * y) for x, y in ((-0.5, 0), (-0.26, 0.5), (0.26, 0.5), (0.5, 0), (0.26, -0.5), (-0.26, -0.5))]
    vs += [o + a * (-0.2 * L) + n * (h + sink), o + a * (0.22 * L) + n * (h * 0.8 + sink)]
    fs = [(0, 1, 6), (1, 2, 7, 6), (2, 3, 7), (3, 4, 7), (4, 5, 6, 7), (5, 0, 6)]
    sh = shade if isinstance(shade, tuple) else tint(shade)
    cols = [tuple(c * 0.74 for c in sh)] * 6 + [sh, sh]
    ns = [(n + (v - o).normalized() * 0.9).normalized() for v in vs[:6]] + [n, n]
    T.add_part(vs, fs, mat, w, lambda i, co: cols[i], normals=ns, fix_winding=True, spots=False, fur=fur)


def add_groups(vs, groups, w, cols, centre=None, fur=None):
    """One smooth piece in several materials: groups = {material: faces} over the shared vertices vs. The normals
    are worked out over the whole piece, so there is no crease where the material changes. centre: every face is
    turned to look away from this point. cols: a list per vertex."""
    vs = [Vector(v) for v in vs]
    if centre is not None:
        c = Vector(centre)
        fixed = {}
        for m, fs in groups.items():
            out = []
            for f in fs:
                p = [vs[i] for i in f]
                n = V(0, 0, 0)
                for k in range(1, len(p) - 1):
                    n += (p[k] - p[0]).cross(p[k + 1] - p[0])
                mid = sum(p, V(0, 0, 0)) / len(p)
                out.append(tuple(reversed(f)) if n.dot(mid - c) < 0 else tuple(f))
            fixed[m] = out
        groups = fixed
    ns = [V(0, 0, 0) for _ in vs]
    for fs in groups.values():
        for f in fs:
            p = [vs[i] for i in f]
            n = V(0, 0, 0)
            for k in range(1, len(p) - 1):
                n += (p[k] - p[0]).cross(p[k + 1] - p[0])
            for i in f:
                ns[i] += n
    ns = [n.normalized() if n.length > 1e-9 else V(0, 0, 1) for n in ns]
    for m, fs in groups.items():
        if not fs:
            continue
        used = sorted({i for f in fs for i in f})
        idx = {i: k for k, i in enumerate(used)}
        cl = [cols[i] for i in used] if isinstance(cols, list) else None
        wl = [w[i] for i in used] if isinstance(w, list) else w
        T.add_part([vs[i] for i in used], [tuple(idx[i] for i in f) for f in fs], m, wl,
                   (lambda i, co, cl=cl: cl[i]) if cl is not None else cols, normals=[ns[i] for i in used],
                   fix_winding=False, fur=fur)
