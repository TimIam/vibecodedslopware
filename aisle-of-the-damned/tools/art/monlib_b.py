"""Second-edition creature kit (docs/ART-2.md) for mon_folk.py and mon_things.py, on top of monlib.py.

monlib.py is shared and stays as it is: a model that wants this kit calls `m = b(m)` first, which turns it into a
BModel. monlib.run() then builds it through build_b() below; every other model still goes through monlib.build().

What it adds:
  materials   any piece may say mat='srfw_cloth', 'srfw_bone' ... (js/surfaces.js dresses them, projected from the
              rest pose). The old names (gloss, metal, glow, ember, lamp) still work.
  sculpting   m.sculpt(group, fn, ...) moves the dense voxel skin before it is decimated: folds, wrinkles, bark,
              creases. The builder paints what the sculpting made: hollows darker and cooler, ridges lighter.
  on the skin things that need the finished skin are deferred until it exists, and take its skin weights, so they
              bend with it: m.patch (sewn patches, labels), m.belt, m.strap, m.stitches, m.scatter (fur, straw,
              lint, leaves), m.stud (nails, buttons).
  crisp       m.bx (bevelled box: worn light edges, warp, end shading), m.sheet (cloth / leaf / paper from a
              surface function), vertex gradients on anything (vc=).
  animation   seq() keyframes, IK legs (leg / shin / foot): '@L' and '@R' in a pose are where the feet stand, so a
              body lunges, leans and breathes over feet that stay put. gait() is a walk with contact, roll-off,
              hip sway, counter-turning shoulders and trailing forearms.
Everything else (axes, tint mask, floor pass, clips, export) follows monlib.py; read its header first.
"""
import math, os, random, zlib, json, struct
import numpy as np
import bpy, bmesh
import monlib
from monlib import *
from monlib import _rotm, _align, _outward, _ground, _patch_anims, _reset, _material
from mathutils import Vector, Matrix, Euler, Quaternion
from mathutils.bvhtree import BVHTree

rad = math.radians

SRF = {  # surface: (roughness, metallic) until js/surfaces.js dresses it
    'stone_rubble': (0.9, 0), 'stone_smooth': (0.8, 0), 'timber': (0.78, 0), 'planks': (0.8, 0), 'bark': (0.95, 0), 'leaf': (0.62, 0), 'moss': (0.95, 0),
    'thatch': (0.92, 0), 'copper': (0.4, 0.75), 'iron': (0.46, 0.7), 'rust': (0.85, 0.25), 'brass': (0.36, 0.75), 'gold': (0.32, 0.8), 'cloth': (0.9, 0),
    'canvas': (0.92, 0), 'leather': (0.6, 0), 'hide': (0.72, 0), 'fur': (0.95, 0), 'scales': (0.5, 0), 'feather': (0.75, 0), 'bone': (0.58, 0),
    'chitin': (0.4, 0), 'skin': (0.62, 0), 'mushroom_cap': (0.5, 0), 'mushroom_gill': (0.9, 0), 'crystal': (0.22, 0), 'ice': (0.18, 0), 'snow': (0.9, 0),
    'paper': (0.85, 0), 'glass': (0.12, 0), 'wax': (0.4, 0)}
METALS = {'metal', 'srfw_copper', 'srfw_iron', 'srfw_rust', 'srfw_brass', 'srfw_gold'}


# ------------------------------------------------------------------ vector noise
def _hash(ix, iy, iz, seed):
    h = (ix.astype(np.int64) * 374761393 + iy.astype(np.int64) * 668265263 + iz.astype(np.int64) * 2147483647 + seed * 1274126177) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffffff) / 0xffffff * 2 - 1


def vnoise(P_, freq=1.0, seed=0):
    """Smooth value noise in -1..1 at points P_ (n, 3)."""
    q = np.asarray(P_) * freq + 1000.0
    i = np.floor(q); f = q - i; f = f * f * (3 - 2 * f)
    ix, iy, iz = i[:, 0], i[:, 1], i[:, 2]
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out = out + w * _hash(ix + dx, iy + dy, iz + dz, seed)
    return out


def fbm(P_, freq=1.0, octv=3, seed=0):
    a, s = 1.0, 0.0
    for k in range(octv):
        s = s + a * vnoise(P_, freq * 2 ** k, seed + k * 17); a *= 0.5
    return s / 1.75


def sstep(x, a, b):
    k = np.clip((x - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


# ------------------------------------------------------------------ sculpt functions: fn(P, N) -> push along the normal (n,) or offset (n, 3)
def s_folds(c, k, amp, z0, z1, ph=0.0, wob=0.8, seed=1, sharp=1.6, axis=None):
    """Hanging cloth: k vertical folds round the axis through c, growing from nothing at z0 to amp at z1."""
    c = np.array(c)

    def fn(P_, N_):
        a = np.arctan2(P_[:, 1] - c[1], P_[:, 0] - c[0])
        g = sstep(P_[:, 2], z0, z1) if z1 > z0 else 1 - sstep(P_[:, 2], z1, z0)
        th = k * a + ph + wob * 2.2 * vnoise(P_, 2.6, seed)
        w = np.abs(np.sin(th / 2)) ** sharp * 2 - 1
        side = 1 - np.abs(N_[:, 2]) ** 2
        return amp * g * w * side
    return fn


def s_wrinkle(c, d, spacing, amp, r, seed=3, bend=0.6):
    """Bunched creases across direction d around a joint c (elbows, knees, cuffs, waists)."""
    c, d = np.array(V(c)), np.array(V(d).normalized())

    def fn(P_, N_):
        q = P_ - c
        fall = np.exp(-(q ** 2).sum(1) / (r * r))
        u = q @ d + bend * spacing * 1.5 * vnoise(P_, 0.32 / max(spacing, 1e-3), seed)
        return amp * fall * np.sin(u / spacing * math.tau) * (0.85 + 0.75 * vnoise(P_, 0.45 / max(spacing, 1e-3), seed + 5))
    return fn


def s_bark(amp, across=9.0, along=1.6, axis=(0, 0, 1), seed=5, plates=0.6):
    """Ropes and plates of bark: ridged noise stretched along the grain."""
    ax = np.array(V(axis).normalized())

    def fn(P_, N_):
        al = P_ @ ax
        q = (P_ - np.outer(al, ax)) * across + np.outer(al, ax) * along
        q = q + 0.35 * np.stack([vnoise(P_, 3.1, seed + 1), vnoise(P_, 3.1, seed + 2), vnoise(P_, 3.1, seed + 3)], 1) * across * 0.12
        r1 = 1 - np.abs(vnoise(q, 1.0, seed)) * 2
        q2 = (P_ - np.outer(al, ax)) * across * 0.8 + np.outer(al, ax) * along * 4
        r2 = np.minimum(1, np.abs(vnoise(q2, 1.0, seed + 9)) * 4)
        return amp * (r1 * (1 - plates * 0.5) - (1 - r2) * plates)
    return fn


def s_lumps(freq, amp, seed=7, octv=2):
    return lambda P_, N_: amp * fbm(P_, freq, octv, seed)


def s_ridge(freq, amp, seed=11):
    """Sharp-edged creases all over (paper, old skin, rock)."""
    return lambda P_, N_: amp * (1 - 2 * np.abs(vnoise(P_ + 0.08 * np.stack([vnoise(P_, 5, seed)] * 3, 1), freq, seed + 1)))


def s_groove(pts, width, depth, soft=1.0):
    """A groove (depth > 0) or a raised cord (depth < 0) along a polyline."""
    pts = [np.array(V(p)) for p in pts]

    def fn(P_, N_):
        d = np.full(len(P_), 1e9)
        for a, b_ in zip(pts, pts[1:]):
            ab = b_ - a
            t = np.clip(((P_ - a) @ ab) / max(1e-9, ab @ ab), 0, 1)
            d = np.minimum(d, np.linalg.norm(P_ - (a + np.outer(t, ab)), axis=1))
        return -depth * np.exp(-(d / width) ** 2 * soft)
    return fn


def s_bulge(c, r, amt):
    c = np.array(V(c)); r = np.array(r if isinstance(r, (tuple, list)) else (r, r, r))
    return lambda P_, N_: amt * np.exp(-(((P_ - c) / r) ** 2).sum(1) * 1.5)


def s_planes(freq, amp, seed=21):
    """Knapped facets: each cell of a jittered grid pushes flat (ice, stone)."""
    def fn(P_, N_):
        q = P_ * freq
        i = np.floor(q)
        best = np.full(len(q), 1e9); val = np.zeros(len(q))
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    j = i + (dx, dy, dz)
                    c = j + 0.5 + 0.4 * np.stack([_hash(j[:, 0], j[:, 1], j[:, 2], seed + k) for k in range(3)], 1)
                    d = ((q - c) ** 2).sum(1)
                    m_ = d < best
                    best[m_] = d[m_]; val[m_] = _hash(j[:, 0], j[:, 1], j[:, 2], seed + 7)[m_]
        return amp * val
    return fn


# ------------------------------------------------------------------ the dense skin of one fuse group
class Skin:
    def __init__(self, V_, F_, names):
        self.V, self.F, self.names = V_, F_, names
        e = np.concatenate([F_[:, [0, 1]], F_[:, [1, 2]], F_[:, [2, 3]], F_[:, [3, 0]]])
        e = np.sort(e, axis=1); self.E = np.unique(e, axis=0)
        self.deg = np.bincount(self.E.ravel(), minlength=len(V_)).astype(float)

    def avg(self, X):
        """Neighbour average of a per-vertex array."""
        X = np.asarray(X, float); one = X.ndim == 1
        if one:
            X = X[:, None]
        out = np.zeros_like(X); a, b_ = self.E[:, 0], self.E[:, 1]
        for k in range(X.shape[1]):
            out[:, k] = np.bincount(a, X[b_, k], len(X)) + np.bincount(b_, X[a, k], len(X))
        out /= np.maximum(self.deg, 1)[:, None]
        return out[:, 0] if one else out

    def smooth(self, X, n, f=0.6):
        for _ in range(n):
            X = X + (self.avg(X) - X) * f
        return X

    def normals(self):
        v = self.V; f = self.F
        n = np.cross(v[f[:, 2]] - v[f[:, 0]], v[f[:, 3]] - v[f[:, 1]])
        out = np.zeros_like(v)
        for k in range(4):
            for c in range(3):
                out[:, c] += np.bincount(f[:, k], n[:, c], len(v))
        out /= np.maximum(np.linalg.norm(out, axis=1), 1e-9)[:, None]
        self.N = out
        return out

    def seal(self):
        self.bvh = BVHTree.FromPolygons([tuple(x) for x in self.V], [tuple(int(i) for i in q) for q in self.F])

    def _at(self, loc, idx):
        q = self.F[idx]; w = 1 / (np.linalg.norm(self.V[q] - np.array(loc), axis=1) + 1e-5); w /= w.sum()
        n = (self.N[q] * w[:, None]).sum(0); n /= max(1e-9, np.linalg.norm(n))
        ww = (self.W[q] * w[:, None]).sum(0)
        c = (self.C[q] * w[:, None]).sum(0)
        return Vector(loc), Vector(n), self.wd(ww), tuple(c)

    def wd(self, ww):
        top = np.argsort(-ww)[:4]
        s = ww[top].sum() or 1
        return {self.names[i]: float(ww[i] / s) for i in top if ww[i] / s > 0.02}

    def near(self, p):
        loc, n, idx, d = self.bvh.find_nearest(V(p))
        return self._at(loc, idx)

    def cast(self, o, d, far=5.0):
        """Ray onto the skin; falls back to the nearest point."""
        loc, n, idx, dist = self.bvh.ray_cast(V(o), V(d).normalized(), far)
        if loc is None:
            return self.near(V(o) + V(d).normalized() * far * 0.1)
        return self._at(loc, idx)


# ------------------------------------------------------------------ the model
class _Ctx:
    def __init__(self, m, **kv):
        self.m, self.kv = m, kv

    def __enter__(self):
        self.old = {k: getattr(self.m, k) for k in self.kv}
        for k, v in self.kv.items():
            setattr(self.m, k, v)

    def __exit__(self, *a):
        for k, v in self.old.items():
            setattr(self.m, k, v)


class BModel(Model):
    def _setup(self):
        self.sculpts, self.deferred, self.gvox, self.gtri, self.gsmooth, self.gcav = {}, [], {}, {}, {}, {}
        self.wfn = None            # weights for new pieces: fn(Vector) -> {bone: w}
        self.vfn = None            # colour for new pieces: fn(Vector, base colour) -> colour
        self.cavity = 0.34         # how much hollows darken and ridges lighten
        self.hue = 0.05            # warm / cool drift across a surface
        self.dirt = None           # (colour, height, strength): grime climbing from the floor
        self.cool = 0.10           # occluded paint leans blue
        self.wear = 1.28           # light on bevelled edges
        self.aok = 1.0             # AO strength of new pieces
        self.nmix = None           # new pieces: blend shading normals toward fn(p) -> normal
        self.noise = 0.09
        self.patterns = {}         # {group: [fn(P, C) -> C]}: checks, stripes, spots over the finished paint
        self.alias = {}            # {material: material}: fold a small use into another one (six materials a model)

    def _tint_of(self, col, tint, mat, fused):
        """As monlib's, but a shade (dark / light) of a kept colour is kept too."""
        t = super()._tint_of(col, tint, mat, fused)
        if t and tint is None:
            for k in self.keep_cols:
                i = max(range(3), key=lambda j: k[j]); q = col[i] / max(k[i], 1e-6)
                if q <= 1 and all(abs(col[j] - k[j] * q) < 2e-3 for j in range(3)):
                    return 0.0
                i = min(range(3), key=lambda j: k[j]); q = (col[i] - k[i]) / max(1 - k[i], 1e-6)
                if q >= 0 and all(abs(col[j] - (k[j] + (1 - k[j]) * q)) < 2e-3 for j in range(3)):
                    return 0.0
        return t

    def weights(self, fn):
        """with m.weights(lambda p: {bone: w}): pieces inside bend by position instead of belonging to one bone."""
        return _Ctx(self, wfn=fn)

    def paintfn(self, fn):
        return _Ctx(self, vfn=fn)

    def st(self, **kv):
        """with m.st(aok=0.5, tint=0.0): any piece settings for a block."""
        return _Ctx(self, **kv)

    def _add(self, bm, col, bone, mat, fuse, thr, M=None):
        pc = super()._add(bm, col, bone, mat, fuse, thr, M)
        pc['aok'] = self.aok
        if self.wfn:
            pc['wfn'] = self.wfn
            if not fuse:
                pc['w'] = [self.wfn(v) for v in pc['v']]
        if self.vfn:
            pc['vc'] = [self.vfn(v, col) for v in pc['v']]
        return pc

    def paint(self, c, r, col, strength=1.0, hard=0.5, tint='same', group=None):
        """monlib's paint, optionally on one fuse group only."""
        if not isinstance(r, (tuple, list, Vector)):
            r = (r, r, r)
        self.paints.append((V(c), V(r), col, strength, hard, self.tint if tint == 'same' else tint, group))

    def sculpt(self, group, fn, mask=None):
        """Displace the dense skin of a fuse group. mask: fn(P) -> 0..1 array."""
        self.sculpts.setdefault(group, []).append((fn, mask))

    def pattern(self, group, fn):
        self.patterns.setdefault(group, []).append(fn)

    def group(self, name, voxel=None, tris=None, smooth=None, cavity=None):
        """Settings of a fuse group: voxel size (m), its triangles, smoothing passes, cavity paint."""
        if voxel: self.gvox[name] = voxel
        if tris: self.gtri[name] = tris
        if smooth is not None: self.gsmooth[name] = smooth
        if cavity is not None: self.gcav[name] = cavity
        return name

    # ---- crisp primitives
    def bx(self, c, size, col, bone=None, rot=None, bevel=0.012, mat='srfw_timber', edge=None, taper=None, seg=1, warp=0.0, thr=35, ends=None, seed=None, vc=None, soft=False):
        """Bevelled box with worn, lighter edges. seg cuts it along its longest side; warp wobbles it (m);
        ends = factor for the two end faces of the longest side (end grain). soft = the bevels take the normal
        and colour of the face beside them: a quarter of the vertices, for boxes that come by the dozen."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        ax = max(range(3), key=lambda i: size[i])
        if seg > 1:
            d = Vector((0, 0, 0)); d[ax] = 1
            for k in range(1, seg):
                p = Vector((0, 0, 0)); p[ax] = -0.5 + k / seg
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=p, plane_no=d)
        if taper:
            for v in bm.verts:
                if v.co.z > 0:
                    v.co.x *= taper[0]; v.co.y *= taper[1]
        bmesh.ops.scale(bm, vec=V(size), verts=bm.verts)
        flag = set()
        if bevel > 0:
            bevel = min(bevel, min(size) * 0.42)
            sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.7]
            res = bmesh.ops.bevel(bm, geom=sharp, offset=bevel, segments=1, affect='EDGES', profile=0.5)
            flag = set(res['faces'])
        if warp:
            rnd = random.Random(seed if seed is not None else zlib.crc32(repr((self.name, [round(x, 3) for x in V(c)], [round(x, 3) for x in size])).encode()))
            cuts = {}
            for v in bm.verts:
                key = round(v.co[ax] / max(size[ax], 1e-6) * seg * 2)
                if key not in cuts:
                    cuts[key] = Vector([rnd.uniform(-warp, warp) for _ in range(3)])
                o = cuts[key].copy(); o[ax] = 0
                v.co += o
        bm.faces.ensure_lookup_table(); bm.normal_update()
        e = self.wear if edge is None else edge
        fk = []
        for f in bm.faces:
            k = e if f in flag else 1.0
            if ends and f not in flag and abs(f.normal[ax]) > 0.9:
                k = ends
            fk.append(k)
        soft_ = [f in flag for f in bm.faces]
        pc = self._add(bm, col, bone, mat, None, thr, self._M(c, rot))
        pc['fk'] = fk
        if soft and flag:
            pc['soft'] = soft_
        if vc:
            pc['vc'] = [vc(v) for v in pc['v']]
        return pc

    def chunk(self, c, size, col, bone=None, rot=None, cuts=(), n=7, seed=1, bevel=0.012, mat='srfw_crystal', low=None, edge=1.32, depth=(0.12, 0.26)):
        """A knapped block (ice, stone): a box cut flat by the given planes (point, normal; both local) and by n
        random ones, every facet its own shade, its edges chipped bright. low = colour at the foot of the block."""
        rnd = random.Random(seed); bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0); bmesh.ops.scale(bm, vec=V(size), verts=bm.verts)
        S_ = V(size)

        def cut(p, d):
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=p, plane_no=d, clear_outer=True)
            pts = [v.co.copy() for v in bm.verts]; bm.clear()
            for q in pts:
                bm.verts.new(q)
            res = bmesh.ops.convex_hull(bm, input=bm.verts[:])
            junk = [g for g in set(res['geom_interior']) | set(res['geom_unused']) if isinstance(g, bmesh.types.BMVert) and g.is_valid]
            if junk:
                bmesh.ops.delete(bm, geom=junk, context='VERTS')
        for p, d in cuts:
            cut(V(p), V(d).normalized())
        for k in range(n):
            d = Vector([rnd.choice((-1, 1)) * rnd.uniform(0.35, 1) / S_[i] for i in range(3)])
            if k % 3 == 0:
                d[k // 3 % 3] *= 0.15
            d.normalize(); h = max(v.co.dot(d) for v in bm.verts); cut(d * h * (1 - rnd.uniform(*depth)), d)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=min(size) * 0.07)
        bmesh.ops.dissolve_limit(bm, angle_limit=0.05, verts=bm.verts[:], edges=bm.edges[:])
        flag = set()
        if bevel > 0:
            res = bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.3], offset=bevel, segments=1, affect='EDGES', profile=0.5, clamp_overlap=True)
            flag = set(res['faces'])
        fk = [edge if f in flag else rnd.uniform(0.8, 1.14) for f in bm.faces]
        pc = self._add(bm, col, bone, mat, None, 12, self._M(c, rot)); pc['fk'] = fk
        if low is not None:
            z0 = min(v[2] for v in pc['v']); z1 = max(v[2] for v in pc['v'])
            pc['vc'] = [mix(low, col, min(1, 0.1 + 1.3 * (v[2] - z0) / max(1e-6, z1 - z0))) for v in pc['v']]
        return pc

    def sheet(self, fn, nu, nv, thick, col, bone=None, mat='srfw_cloth', vc=None, wfn=None, closed=False, thr=70, back=None, fuse=None, flip=False):
        """Solid sheet from fn(u, v) -> point, u and v in 0..1 (cloth, leaves, paper, hat brims). vc(u, v) -> colour,
        wfn(u, v) -> {bone: w}; closed joins u = 1 to u = 0; back = colour factor of the far side."""
        bm = bmesh.new()
        nuu = nu if closed else nu + 1
        G = [[V(fn(i / nu, j / nv)) for j in range(nv + 1)] for i in range(nuu)]

        def nrm(i, j):
            a = G[(i + 1) % nuu if closed else min(i + 1, nuu - 1)][j] - G[(i - 1) % nuu if closed else max(i - 1, 0)][j]
            b_ = G[i][min(j + 1, nv)] - G[i][max(j - 1, 0)]
            n = a.cross(b_)
            if n.length < 1e-9:
                n = Vector((0, 0, 1))
            return n.normalized() * (-1 if flip else 1)
        NN = [[nrm(i, j) for j in range(nv + 1)] for i in range(nuu)]
        th = thick if callable(thick) else (lambda u, v: thick)
        A = [[bm.verts.new(G[i][j] + NN[i][j] * th(i / nu, j / nv) * 0.5) for j in range(nv + 1)] for i in range(nuu)]
        B = [[bm.verts.new(G[i][j] - NN[i][j] * th(i / nu, j / nv) * 0.5) for j in range(nv + 1)] for i in range(nuu)]
        uv = [(i / nu, j / nv) for i in range(nuu) for j in range(nv + 1)] * 2
        rng = range(nu) if closed else range(nuu - 1)
        fk = []
        for i in rng:
            i2 = (i + 1) % nuu
            for j in range(nv):
                bm.faces.new((A[i][j], A[i2][j], A[i2][j + 1], A[i][j + 1])); fk.append(1.0)
                bm.faces.new((B[i][j], B[i][j + 1], B[i2][j + 1], B[i2][j])); fk.append(back or 0.8)
            for j, (X, Y) in ((0, (B, A)), (nv, (A, B))):
                try:
                    bm.faces.new((X[i][j], X[i2][j], Y[i2][j], Y[i][j])); fk.append(self.wear)
                except ValueError:
                    pass
        if not closed:
            for i, (X, Y) in ((0, (A, B)), (nuu - 1, (B, A))):
                for j in range(nv):
                    bm.faces.new((X[i][j], X[i][j + 1], Y[i][j + 1], Y[i][j])); fk.append(self.wear)
        with self.st(wfn=None, vfn=None):
            pc = self._add(bm, col, bone, mat, fuse, thr)
        pc['fk'] = fk
        if vc:
            pc['vc'] = [vc(*x) for x in uv]
        if wfn and not fuse:
            pc['w'] = [wfn(*x) for x in uv]
        return pc

    def rope(self, pts, r, col, bone=None, mat='srfw_canvas', twist=14, n=4, bones=None, sub=2):
        """Twisted cord: a tube with alternate light and dark lay."""
        pcs = self.tube(pts, r, col, bone, fuse=None, mat=mat, n=n, sub=sub, bones=bones)
        for pc in (pcs if isinstance(pcs, list) else [pcs]):
            pc['fk'] = [1.18 if (i // n + i) % 2 else 0.82 for i in range(len(pc['f']))]
        return pcs

    # ---- things laid on a finished skin (deferred)
    def later(self, fn):
        t, w, a = self.tint, self.wfn, self.aok

        def run(skins):
            with self.st(tint=t, wfn=None, aok=a, vfn=None):
                fn(skins)
        self.deferred.append(run)

    def patch(self, group, c, d, w, h, col, mat='srfw_cloth', up=(0, 0, 1), th=0.012, res=(3, 3), stitch=None, jag=0.0, seed=1, vc=None, roll=0.0, bone=None):
        """A sewn patch (or label): a w x h rectangle dropped on the skin of `group` from c + d along -d."""
        def run(skins):
            sk = skins[group]; dd = V(d).normalized(); u_ = V(up) - dd * V(up).dot(dd); u_.normalize()
            u_ = Matrix.Rotation(rad(roll), 3, dd) @ u_
            r_ = u_.cross(dd)
            rnd = random.Random(seed)
            nu, nv = res
            pts, ws = {}, {}
            for i in range(nu + 1):
                for j in range(nv + 1):
                    a, b_ = i / nu - 0.5, j / nv - 0.5
                    jj = V((rnd.uniform(-jag, jag), rnd.uniform(-jag, jag))) if jag and (i in (0, nu) or j in (0, nv)) else V((0, 0))
                    o = V(c) + r_ * (a * w + jj.x) + u_ * (b_ * h + jj.y) + dd * 0.35
                    pts[i, j] = sk.cast(o, -dd, 0.8)
            bm = bmesh.new(); W_ = []
            top, bot = {}, {}
            for (i, j), (loc, n, wt, _) in pts.items():
                top[i, j] = bm.verts.new(loc + (n * 0.6 + dd * 0.4) * th); W_.append(wt)
            for (i, j), (loc, n, wt, _) in pts.items():
                if i in (0, nu) or j in (0, nv):
                    bot[i, j] = bm.verts.new(loc - n * 0.006); W_.append(wt)
            fk = []
            for i in range(nu):
                for j in range(nv):
                    bm.faces.new((top[i, j], top[i + 1, j], top[i + 1, j + 1], top[i, j + 1])); fk.append(1.0)
            ring = [(i, 0) for i in range(nu)] + [(nu, j) for j in range(nv)] + [(i, nv) for i in range(nu, 0, -1)] + [(0, j) for j in range(nv, 0, -1)]
            for a, b_ in zip(ring, ring[1:] + ring[:1]):
                bm.faces.new((top[a], bot[a], bot[b_], top[b_])); fk.append(1.2)
            pc = self._add_open(bm, col, mat, dd, 60)
            pc['w'] = [{bone: 1.0}] * len(W_) if bone else W_; pc['fk'] = fk
            if vc:
                pc['vc'] = [vc(i / nu, j / nv) for (i, j) in pts] + [vc(i / nu, j / nv) for (i, j) in pts if (i in (0, nu) or j in (0, nv))]
            if stitch:
                T = {k: V(pts[k][0]) + pts[k][1] * th for k in pts}
                for a, b_ in zip(ring, ring[1:] + ring[:1]):
                    p = (T[a] + T[b_]) * 0.5; n = (pts[a][1] + pts[b_][1]).normalized()
                    out = (p - V(sum((T[k] for k in T), Vector((0, 0, 0))) / len(T))); out = (out - n * out.dot(n)).normalized()
                    q = self.box(p + n * 0.002, (0.012, 0.045, 0.012), stitch, None or 'root', rot=_frame(n, out), mat=mat)
                    q['w'] = [pts[a][2]] * len(q['v'])
        self.later(run)

    def _add_open(self, bm, col, mat, d, thr):
        """An open shell: keep its winding facing d."""
        bm.normal_update()
        s = sum((f.normal.dot(V(d)) * f.calc_area() for f in bm.faces))
        if s < 0:
            for f in bm.faces:
                f.normal_flip()
        bm.verts.index_update()
        pc = dict(v=[x.co.copy() for x in bm.verts], f=[[x.index for x in fc.verts] for fc in bm.faces], col=col, bone='root', mat=mat, fuse=None, thr=thr, tint=self.tint, aok=self.aok)
        self.pieces.append(pc)
        self.late.append(pc)
        return pc

    def belt(self, group, c, axis, h, col, mat='srfw_leather', th=0.018, n=20, R=0.9, lo=None, a0=0.0, a1=360.0, edge=1.2, x=(1, 0, 0), wob=0.0, bone=None):
        """Strap round a body: rays are cast inward at the skin, so it hugs whatever shape is there."""
        def run(skins):
            sk = skins[group]; ax = V(axis).normalized(); Q = _frame(ax, V(x))
            full = abs(a1 - a0 - 360) < 1e-3
            bm = bmesh.new(); W_, rows, fk = [], [], []
            cnt = n if full else n + 1
            for i in range(cnt):
                a = rad(a0 + (a1 - a0) * i / n)
                d = Q @ V((math.cos(a), math.sin(a), 0))
                row = []
                for s_ in (-0.5, 0.5):
                    cc = V(c) + ax * (h * s_ + wob * math.sin(a * 2 + 1))
                    loc, nn, wt, _ = sk.cast(cc + d * R, -d, R * 1.5)
                    row.append((loc, nn, wt))
                vs = []
                for (loc, nn, wt), out in ((row[0], -0.006), (row[0], th), (row[1], th), (row[1], -0.006)):
                    vs.append(bm.verts.new(loc + d * out)); W_.append({bone: 1.0} if bone else wt)
                rows.append(vs)
            for i in range(n if full else cnt - 1):
                a_, b_ = rows[i], rows[(i + 1) % cnt]
                for k, e in ((0, edge), (1, 1.0), (2, edge)):
                    bm.faces.new((a_[k], b_[k], b_[k + 1], a_[k + 1])); fk.append(e)
            bm.normal_update(); bm.faces.ensure_lookup_table()
            fc = bm.faces[1]; want = V(fc.calc_center_median()) - V(c)
            if fc.normal.dot(want) < 0:
                for g in bm.faces:
                    g.normal_flip()
            bm.verts.index_update()
            pc = dict(v=[q.co.copy() for q in bm.verts], f=[[q.index for q in g.verts] for g in bm.faces], col=col, bone='root', mat=mat, fuse=None, thr=50, tint=self.tint, aok=self.aok, w=W_, fk=fk)
            self.pieces.append(pc); self.late.append(pc)
        self.later(run)

    def strap(self, group, pts, w, col, mat='srfw_leather', th=0.016, step=0.05, bone=None, vc=None, edge=1.2):
        """A band laid along a path on the skin (sashes, bandoliers, tape, receipts stuck down)."""
        def run(skins):
            sk = skins[group]
            P_ = _resample([V(p) for p in pts], step)
            H = [sk.near(p) for p in P_]
            bm = bmesh.new(); rows, W_, fk, vcs = [], [], [], []
            for i, (loc, n, wt, _) in enumerate(H):
                t = (H[min(i + 1, len(H) - 1)][0] - H[max(i - 1, 0)][0]).normalized()
                s_ = t.cross(n).normalized() * w * 0.5
                rows.append([bm.verts.new(loc + s_ * 1.0 - n * 0.006), bm.verts.new(loc + s_ + n * th), bm.verts.new(loc - s_ + n * th), bm.verts.new(loc - s_ - n * 0.006)])
                W_ += [{bone: 1.0} if bone else wt] * 4
                vcs += [vc(i / max(1, len(H) - 1)) if vc else col] * 4
            for a_, b_ in zip(rows, rows[1:]):
                for k, e in ((0, edge), (1, 1.0), (2, edge)):
                    bm.faces.new((a_[k], b_[k], b_[k + 1], a_[k + 1])); fk.append(e)
            bm.normal_update(); bm.faces.ensure_lookup_table()
            if bm.faces[1].normal.dot(H[0][1]) < 0:
                for g in bm.faces:
                    g.normal_flip()
            bm.verts.index_update()
            pc = dict(v=[q.co.copy() for q in bm.verts], f=[[q.index for q in g.verts] for g in bm.faces], col=col, bone='root', mat=mat, fuse=None, thr=50, tint=self.tint, aok=self.aok, w=W_, fk=fk)
            if vc:
                pc['vc'] = vcs
            self.pieces.append(pc); self.late.append(pc)
        self.later(run)

    def stitches(self, group, pts, col, L=0.05, r=0.008, step=0.07, across=True, mat='srfw_canvas', off=0.004):
        """Thread stitches along a path on the skin; across=True crosses the path, False runs along it."""
        def run(skins):
            sk = skins[group]; P_ = _resample([V(p) for p in pts], step)
            H = [sk.near(p) for p in P_]
            for i, (loc, n, wt, _) in enumerate(H):
                t = (H[min(i + 1, len(H) - 1)][0] - H[max(i - 1, 0)][0]).normalized()
                d = t.cross(n) if across else t
                q = self.box(loc + n * off, (r * 2, L, r * 2), col, 'root', rot=_frame(n, d), mat=mat)
                q['w'] = [wt] * len(q['v'])
        self.later(run)

    def stud(self, group, c, d, fn):
        """Put a crisp thing on the skin: fn(point, normal) adds pieces, which take the skin's weights there."""
        def run(skins):
            loc, n, wt, col = skins[group].cast(V(c) + V(d).normalized() * 0.35, -V(d), 0.9)
            k = len(self.pieces)
            fn(loc, n)
            for pc in self.pieces[k:]:
                pc['w'] = [wt] * len(pc['v'])
        self.later(run)

    def outer(self, skins, groups, o, d, far=2.0):
        """First of several skins a ray meets: (point, normal, weights, colour)."""
        best = None
        for g in groups:
            loc, n, idx, dist = skins[g].bvh.ray_cast(V(o), V(d).normalized(), far)
            if loc is not None and (best is None or dist < best[0]):
                best = (dist, skins[g]._at(loc, idx))
        return best[1] if best else skins[groups[0]].near(V(o) + V(d) * far * 0.2)

    def scatter(self, group, n, L, r, flow, region=None, lift=0.35, bend=0.5, col=None, tip=1.45, root=0.72, jit=0.25, seed=1, spacing=None, mat=None, flat=0.55, sink=0.25, soft=0.6, bone=None, droop=(0, 0, -1), vary=0.25):
        """Fur, straw, lint, feathers, leaves: n curved locks rooted on the skin, dark at the root and light at
        the tip, shaded with the skin's own normals so the coat reads as one soft mass.
        flow(p, n) -> direction the hair lies; region(p, n) -> chance 0..1; tip: factor or colour."""
        def run(skins):
            sk = skins[group]; rnd = random.Random(seed)
            order = list(range(len(sk.V))); rnd.shuffle(order)
            sp = spacing if spacing is not None else r * 1.1
            grid, got = {}, 0
            mt = mat or 'srfw_fur'
            bm_v, bm_f, W_, vc, nr = [], [], [], [], []
            for vi in order:
                if got >= n:
                    break
                p = Vector(sk.V[vi]); nn = Vector(sk.N[vi])
                if region:
                    if rnd.random() > region(p, nn):
                        continue
                key = tuple(int(math.floor(x / sp)) for x in p)
                if any((q - p).length < sp for dx in (-1, 0, 1) for dy in (-1, 0, 1) for dz in (-1, 0, 1) for q in grid.get((key[0] + dx, key[1] + dy, key[2] + dz), ())):
                    continue
                grid.setdefault(key, []).append(p); got += 1
                f = V(flow(p, nn)); f = f - nn * f.dot(nn)
                if f.length < 1e-4:
                    f = nn.orthogonal()
                f = (f.normalized() + Vector([rnd.uniform(-jit, jit) for _ in range(3)])).normalized()
                d0 = (f * (1 - lift) + nn * lift).normalized()
                k = 1 + rnd.uniform(-vary, vary); LL, rr = L * k, r * (0.8 + 0.4 * rnd.random())
                side = d0.cross(nn).normalized() if d0.cross(nn).length > 1e-4 else d0.orthogonal()
                up_ = side.cross(d0).normalized()
                base = p - nn * r * sink
                d1 = (d0 + V(droop) * bend).normalized()
                mid = base + d0 * LL * 0.5; end = mid + d1 * LL * 0.5
                if end.z < 0.012 < base.z:                         # trimmed at the floor, not planted in it
                    LL *= max(0.3, (base.z - 0.012) / (base.z - end.z)); mid = base + d0 * LL * 0.5; end = mid + d1 * LL * 0.5
                o = len(bm_v)
                for cc, q in ((base, 1.0), (mid, 0.72)):
                    bm_v.extend([cc + side * rr * q, cc + up_ * rr * q * flat, cc - side * rr * q])
                bm_v.append(end)
                wt = {bone: 1.0} if bone else sk.wd(sk.W[vi])
                W_.extend([wt] * 7)
                c0 = col if col is not None else tuple(sk.C[vi])
                sh = 1 + rnd.uniform(-0.12, 0.12)
                ct = tuple(min(1.0, x * tip * sh) for x in c0) if not isinstance(tip, tuple) else tuple(x * sh for x in tip)
                cr = tuple(x * root * sh for x in c0)
                cm = mix(cr, ct, 0.5)
                vc.extend([cr] * 3 + [cm] * 3 + [ct])
                for i, e in enumerate((side, up_, -side) * 2 + (up_,)):
                    nr.append((nn * soft + (e * 0.7 + up_ * 0.5) * (1 - soft)).normalized())
                for a in range(2):
                    bm_f.append([o + a, o + a + 1, o + a + 4, o + a + 3]); bm_f.append([o + a + 3, o + a + 4, o + 6])
                # the underside is left open: it faces the skin
            if not bm_v:
                return
            pc = dict(v=bm_v, f=bm_f, col=col or (0.5, 0.5, 0.5), bone='root', mat=mt, fuse=None, thr=180, tint=self.tint, aok=self.aok * 0.6, w=W_, vc=vc, vn=nr)
            # wind each lock outward
            for i, fc in enumerate(bm_f):
                a, b_, c_ = bm_v[fc[0]], bm_v[fc[1]], bm_v[fc[2]]
                if (b_ - a).cross(c_ - a).dot(nr[fc[0]] + nr[fc[1]]) < 0:
                    fc.reverse()
            self.pieces.append(pc); self.late.append(pc)
        self.later(run)


def _frame(z, y):
    """Rotation whose local Z is z and local Y is as near y as it can be."""
    z = V(z).normalized(); y = V(y) - z * V(y).dot(z)
    if y.length < 1e-6:
        y = z.orthogonal()
    y.normalize(); x = y.cross(z)
    return Matrix((x, y, z)).transposed()


frame_zy = _frame


def _resample(pts, step):
    out = [pts[0]]
    # Catmull-Rom through the points, then even steps
    fine = []
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for k in range(12):
            t = k / 12
            fine.append(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    fine.append(pts[-1])
    tot = sum((b_ - a).length for a, b_ in zip(fine, fine[1:])); n = max(1, int(round(tot / step)))
    want, acc, k = tot / n, 0.0, 1
    for a, b_ in zip(fine, fine[1:]):
        L = (b_ - a).length
        while acc + L >= want * k - 1e-9 and k < n:
            out.append(a.lerp(b_, (want * k - acc) / max(L, 1e-9))); k += 1
        acc += L
    out.append(pts[-1])
    return out


def b(m):
    """Turn a monlib Model into a second-edition one."""
    m.__class__ = BModel
    m._setup()
    return m


# ------------------------------------------------------------------ building
def _skin(m, g, pieces):
    verts, polys, owner = [], [], []
    for pi, pc in enumerate(pieces):
        o = len(verts); verts += pc['v']
        for f in pc['f']:
            polys.append([i + o for i in f]); owner.append(pi)
    me = bpy.data.meshes.new("src"); me.from_pydata([tuple(v) for v in verts], [], polys); me.update()
    ob = bpy.data.objects.new("src", me); bpy.context.scene.collection.objects.link(ob)
    A = np.array([tuple(v) for v in verts]); diag = float(np.linalg.norm(A.max(0) - A.min(0)))
    vox = m.gvox.get(g) or m.voxel or max(0.008, diag / 130)
    md = ob.modifiers.new("r", "REMESH"); md.mode = 'VOXEL'; md.voxel_size = vox; md.adaptivity = 0
    hi = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    n = len(hi.vertices); V_ = np.empty(n * 3, np.float32); hi.vertices.foreach_get('co', V_); V_ = V_.reshape(-1, 3).astype(float)
    F_ = np.empty(len(hi.loops), np.int32); hi.loops.foreach_get('vertex_index', F_); F_ = F_.reshape(-1, 4)
    names = list(m.bones); bi = {x: i for i, x in enumerate(names)}
    sk = Skin(V_, F_, names)
    sk.V = sk.smooth(sk.V, m.gsmooth.get(g, m.smooth * 3), 0.7)
    bvh = BVHTree.FromPolygons([tuple(v) for v in verts], polys)
    offs = [0]
    for pc in pieces:
        offs.append(offs[-1] + len(pc['v']))
    C_ = np.zeros((n, 3)); T_ = np.zeros(n); W_ = np.zeros((n, len(names)))
    for i in range(n):
        loc, nrm, idx, d = bvh.find_nearest(sk.V[i])
        pc = pieces[owner[idx]] if idx is not None else pieces[0]
        if 'vc' in pc:
            f = polys[idx]; best = min(f, key=lambda q: (verts[q] - loc).length); o = best - offs[owner[idx]]; C_[i] = pc['vc'][o]
        else:
            C_[i] = pc['col']
        T_[i] = m._tint_of(pc['col'], pc.get('tint'), pc['mat'], True)
        if pc.get('wfn'):
            for b_, x in pc['wfn'](Vector(sk.V[i])).items():
                W_[i, bi[b_]] += x
        else:
            W_[i, bi[pc['bone']]] = 1
    sk.normals()
    # weights soften over a few centimetres whatever the voxel size
    W_ = sk.smooth(W_, max(2, int(round(m.wsmooth * (0.02 / vox) ** 1.5 * 2))), 0.8)
    sk.W = W_ / np.maximum(W_.sum(1), 1e-9)[:, None]
    for fn, mask in m.sculpts.get(g, []):
        d = fn(sk.V, sk.N)
        if mask is not None:
            k = mask(sk.V); d = d * (k if d.ndim == 1 else k[:, None])
        sk.V = sk.V + (sk.N * d[:, None] if d.ndim == 1 else d)
        sk.normals()
    # ---- paint: regions, hue drift, hollows and ridges
    for (c, r, col, strength, hard, ptint, pg) in m.paints_b:
        if pg and pg != g:
            continue
        pt = m._tint_of(col, ptint, 'matte', True)
        q = (sk.V - np.array(c)) / np.array(r); d = np.sqrt((q ** 2).sum(1))
        k = strength * np.where(d < hard, 1.0, 1 - sstep(d, hard, 1.0)) * (d < 1)
        C_ += (np.array(col) - C_) * k[:, None]; T_ += (pt - T_) * k
    for fn in m.patterns.get(g, []):
        C_ = fn(sk.V, C_)
    C_ = sk.smooth(C_, 2 if g not in m.patterns else 1, 0.6); T_ = sk.smooth(T_, 2, 0.6)
    P_ = sk.V; s0 = 1.6 / max(0.35, m.size) ** 0.5
    n1 = fbm(P_, 2.2 * s0, 3, 31); n2 = fbm(P_, 1.3 * s0, 2, 77)
    C_ = C_ * (1 + m.noise * 1.6 * n1)[:, None] * np.stack([1 + m.hue * 1.6 * n2, 1 + m.hue * 0.3 * n2, 1 - m.hue * 1.8 * n2], 1)
    cav = 0
    for it, w in ((4, 0.5), (14, 0.5)):
        cav = cav + w * np.clip(((sk.V - sk.smooth(sk.V, it, 0.7)) * sk.N).sum(1) / (vox * (0.22 if it == 4 else 0.55)), -1.3, 1.0)
    cav = sk.smooth(cav, 1, 0.5); kc = m.gcav.get(g, m.cavity)
    dk = np.clip(-cav, 0, 1.3) * kc * 1.25; lt = np.clip(cav, 0, 1) * kc * 0.85
    C_ = C_ * (1 - dk[:, None] * np.array([1.0, 0.96, 0.82])) * (1 + lt[:, None] * np.array([1.05, 1.0, 0.9]))
    sk.C = np.clip(C_, 0.002, 1); sk.T = np.clip(T_, 0, 1); sk.N = sk.smooth(sk.N, 1, 0.5); sk.N /= np.maximum(np.linalg.norm(sk.N, axis=1), 1e-9)[:, None]
    sk.seal(); sk.vox = vox; sk.diag = diag
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); bpy.data.meshes.remove(hi)
    return sk


def _decimate(sk, tris):
    me = bpy.data.meshes.new("hi"); me.from_pydata([tuple(x) for x in sk.V], [], [tuple(int(i) for i in q) for q in sk.F]); me.update()
    ob = bpy.data.objects.new("hi", me); bpy.context.scene.collection.objects.link(ob)
    n0 = len(sk.F) * 2
    if tris < n0:
        dc = ob.modifiers.new("d", "DECIMATE"); dc.ratio = tris / n0
    ob.modifiers.new("t", "TRIANGULATE")
    res = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    V_ = [v.co.copy() for v in res.vertices]; F_ = [list(p.vertices) for p in res.polygons]
    cols, wts, nrms, tnt = [], [], [], []
    for v in V_:
        loc, n, idx, d = sk.bvh.find_nearest(v)
        _, nn, w, c = sk._at(loc, idx)
        cols.append(list(c)); wts.append(w); nrms.append(nn); tnt.append(float(sk.T[sk.F[idx]].mean()))
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); bpy.data.meshes.remove(res)
    return V_, F_, cols, wts, nrms, tnt


def build_b(m, out_dir=OUT, keep_scene=False):
    """monlib.build for a BModel: same output contract (one skinned mesh, COLOR_0, _TINT, five clips)."""
    _reset(); scene = bpy.context.scene
    m.paints_b = [p if len(p) == 7 else tuple(p) + (None,) for p in m.paints]
    m.late = []
    groups = {}
    for p in m.pieces:
        if p['fuse']:
            groups.setdefault(p['fuse'], []).append(p)
    skins = {g: _skin(m, g, ps) for g, ps in groups.items()}
    base = len(m.pieces)
    for fn in m.deferred:
        fn(skins)
    detail = [p for p in m.pieces if not p['fuse']]
    dtris = sum(sum(len(f) - 2 for f in p['f']) for p in detail)
    fixed = sum(m.gtri.values()); room = m.tris * 0.985 - dtris - (400 if set(groups) - set(m.gtri) else 0)
    if fixed > room:            # over budget: every skin gives up the same share
        m.gtri = {g: int(t * max(0.45, room / fixed)) for g, t in m.gtri.items()}; print("MONB %s skins cut to %.0f%%" % (m.name, 100 * room / fixed)); fixed = sum(m.gtri.values())
    share = max(400, int(m.tris * 0.98) - dtris - fixed)
    area = {g: sk.diag ** 2 for g, sk in skins.items() if g not in m.gtri}; tot = sum(area.values()) or 1
    verts, faces, cols, wts, fmat, fthr, vglow, vfix, vtint, vaok, ffk, fsoft = [], [], [], [], [], [], [], [], [], [], [], []
    matnames, valpha = [], {}                   # valpha: paint alpha below 1, only in flames
    fcrisp = {}                                 # face -> a colour for each of its corners (pc['lc']): a stripe with a hard edge

    def mat_index(mat, col):
        mat = m.alias.get(mat, mat)
        if mat in monlib.PAINTED:
            nm = mat; _material(nm, 'glow', emis=glow_rgb(C('#ff6a14'), mat), strength=1.0)
        elif mat in GLOW_PEAK:
            nm = mat + "_%02x%02x%02x" % tuple(int(min(1, x) ** (1 / 2.2) * 255) for x in col)
            _material(nm, 'glow', emis=glow_rgb(col, mat), strength=1.0)
        elif mat.startswith('srfw_') or mat.startswith('srf_'):
            monlib.MATS[mat] = SRF.get(mat.split('_', 1)[1], (0.85, 0.0)); nm = mat; _material(nm, mat)
        else:
            nm = "aotd_" + mat; _material(nm, mat)
        if nm not in matnames:
            matnames.append(nm)
        return matnames.index(nm)
    for g, ps in groups.items():
        t = m.gtri.get(g) or max(200, int(share * area[g] / tot))
        V_, F_, C_, W_, N_, T_ = _decimate(skins[g], t)
        if g in getattr(m, 'under', {}):                      # fn(face centre, normal) -> True: a face that lies on the floor and is never seen
            F_ = [f for f in F_ if not m.under[g](sum((V(V_[i]) for i in f), Vector((0, 0, 0))) / len(f), (V(V_[f[1]]) - V(V_[f[0]])).cross(V(V_[f[2]]) - V(V_[f[0]])).normalized())]
        o = len(verts); gk = GLOW_BASE.get(ps[0]['mat'])
        if gk is not None:
            C_ = [[x * gk for x in c] for c in C_]
        verts += V_; cols += C_; wts += W_; vglow += [gk is not None] * len(V_); vfix += N_; vtint += T_; vaok += [1.0] * len(V_)
        mi = mat_index(ps[0]['mat'], ps[0]['col'])
        gm = getattr(m, 'gmat', {}).get(g)                    # fn(face centre) -> material: one skin, two stuffs
        for f in F_:
            faces.append([i + o for i in f]); fmat.append(mat_index(gm(sum((V(V_[i]) for i in f), Vector((0, 0, 0))) / len(f)), ps[0]['col']) if gm else mi); fthr.append(180); ffk.append(1.0); fsoft.append(False)
    for pc in detail:
        o = len(verts); verts += pc['v']; n = len(pc['v'])
        if pc.get('va'):
            valpha.update({o + i: a for i, a in enumerate(pc['va'])})
        glow = pc['mat'] in GLOW_PEAK; gk = GLOW_BASE.get(pc['mat'], 1.0)
        vc = pc.get('vc') or [pc['col']] * n
        cols += [[x * gk for x in c] for c in vc]
        vtint += [m._tint_of(pc['col'], pc.get('tint'), 'metal' if pc['mat'] in METALS else pc['mat'], False)] * n
        wts += pc.get('w') or [{pc['bone']: 1.0} for _ in range(n)]
        vglow += [glow] * n; vfix += pc.get('vn') or [None] * n; vaok += [pc.get('aok', 1.0)] * n
        mi = mat_index(pc['mat'], pc['col']); fk = pc.get('fk') or [1.0] * len(pc['f'])
        for f, k, so in zip(pc['f'], fk, pc.get('soft') or [False] * len(fk)):
            faces.append([i + o for i in f]); fmat.append(mi); fthr.append(pc['thr']); ffk.append(k); fsoft.append(so)
        if pc.get('lc'):
            fcrisp.update({len(faces) - len(pc['f']) + i: c for i, c in enumerate(pc['lc'])})

    me = bpy.data.meshes.new(m.name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    if len(me.polygons) != len(faces):
        raise RuntimeError("%s: %d faces lost" % (m.name, len(faces) - len(me.polygons)))
    for nm in matnames:
        me.materials.append(bpy.data.materials[nm])
    me.polygons.foreach_set('material_index', fmat); me.polygons.foreach_set('use_smooth', [True] * len(faces))
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bm.verts.ensure_lookup_table()
    fn = [f.normal.copy() for f in bm.faces]; fa = [f.calc_area() for f in bm.faces]
    loopn = [None] * len(me.loops); loopf = [0] * len(me.loops)
    for f in bm.faces:
        cthr = math.cos(rad(fthr[f.index])) if fthr[f.index] < 179 else -2
        for lp in f.loops:
            loopf[lp.index] = f.index
            if vfix[lp.vert.index] is not None:
                loopn[lp.index] = vfix[lp.vert.index]; continue
            if fsoft[f.index]:
                big = max((f2 for f2 in lp.vert.link_faces if not fsoft[f2.index]), key=lambda f2: fa[f2.index], default=f)
                loopn[lp.index] = fn[big.index]; loopf[lp.index] = big.index; continue
            acc = Vector((0, 0, 0))
            for f2 in lp.vert.link_faces:
                if fn[f.index].dot(fn[f2.index]) >= cthr:
                    acc += fn[f2.index] * fa[f2.index]
            loopn[lp.index] = acc.normalized() if acc.length > 1e-9 else fn[f.index]
    vnorm = [vfix[v.index] if vfix[v.index] is not None else v.normal.copy() for v in bm.verts]
    bvh = BVHTree.FromBMesh(bm); bm.free()
    mnz = min(v.z for v in verts); mxz = max(v.z for v in verts); H = max(0.2, mxz - mnz)
    dirs = []
    for i in range(16):
        z = (i + 0.5) / 16; a = i * 2.39996; r = math.sqrt(1 - z * z); dirs.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    occs, tops = [], []
    for i, v in enumerate(verts):
        if vglow[i]:
            occs.append(0.0); tops.append(1.0); continue
        n = vnorm[i]; q = Vector((0, 0, 1)).rotation_difference(n); o = v + n * (0.01 * H); hit = 0.0
        for d in dirs:
            loc, nn, idx, dist = bvh.ray_cast(o, q @ d, 0.3 * H)
            if loc is not None:
                hit += 1 - dist / (0.3 * H)
        occs.append(min(1.0, hit / len(dirs) * 1.5) * vaok[i])
        tops.append((0.80 + 0.2 * (n.z * 0.5 + 0.5)) * (0.84 + 0.16 * min(1.0, (v.z - mnz) / (0.45 * H))))
    ca = me.color_attributes.new(name="Col", type='FLOAT_COLOR', domain='CORNER')
    buf = np.ones((len(me.loops), 4), np.float32)
    lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv)
    Cn = np.array(cols, float); oc = np.array(occs); tp = np.array(tops); Z = np.array([v.z for v in verts]); gl = np.array(vglow)
    if m.dirt:
        dc, dh, ds = m.dirt
        k = ds * (1 - sstep(Z, 0.0, dh)) * (0.75 + 0.35 * vnoise(np.array([tuple(v) for v in verts]), 9, 3)); k = np.where(gl, 0, np.clip(k, 0, 1))
        Cn = Cn + (np.array(dc) - Cn) * k[:, None]
    shade = (1 - (1 - m.ao) * oc) * tp
    cool = np.stack([1 - m.cool * oc, 1 - m.cool * 0.35 * oc, 1 + m.cool * 0.9 * oc], 1)
    Cn = np.where(gl[:, None], Cn, Cn * shade[:, None] * cool)
    buf[:, :3] = np.clip(Cn[lv] * np.where(gl[lv], 1.0, np.array(ffk)[loopf])[:, None], 0, 1)
    for fi, cs in fcrisp.items():
        for lp, c in zip(me.polygons[fi].loop_indices, cs):
            i = lv[lp]; c = np.array(c, float); c = c + (np.array(m.dirt[0]) - c) * k[i] if m.dirt else c; buf[lp, :3] = np.clip(c * shade[i] * cool[i] * ffk[fi], 0, 1)
    if valpha:
        al = np.ones(len(verts), np.float32); al[list(valpha)] = list(valpha.values()); buf[:, 3] = al[lv]
    ca.data.foreach_set('color', buf.ravel())
    me.color_attributes.active_color = ca; me.color_attributes.render_color_index = 0
    if valpha:                                                        # Blender's exporter drops paint alpha: it rides along as _FA and _pack puts it back
        fa = me.attributes.new(name="_FA", type='FLOAT', domain='POINT'); fa.data.foreach_set('value', al)
    ta = me.attributes.new(name="_TINT", type='FLOAT', domain='POINT'); ta.data.foreach_set('value', [max(0.0, min(1.0, x)) for x in vtint])
    me.normals_split_custom_set([tuple(n) for n in loopn])
    ob = bpy.data.objects.new(m.name, me); scene.collection.objects.link(ob)
    arm = bpy.data.armatures.new(m.name + "_rig"); ao = bpy.data.objects.new(m.name + "_rig", arm); scene.collection.objects.link(ao)
    bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
    bl = 0.08 * max(0.5, m.size)
    for name, (head, parent) in m.bones.items():
        eb = arm.edit_bones.new(name); eb.head = head; eb.tail = head + Vector((0, bl, 0)); eb.roll = 0
    for name, (head, parent) in m.bones.items():
        if parent:
            arm.edit_bones[name].parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for name in m.bones:
        ob.vertex_groups.new(name=name)
    for i, w in enumerate(wts):
        for b_, x in w.items():
            ob.vertex_groups[b_].add([i], x, 'REPLACE')
    ob.parent = ao; ob.modifiers.new("Armature", "ARMATURE").object = ao
    me.calc_loop_triangles(); tris = len(me.loop_triangles)
    X = np.array([tuple(v) for v in verts]); sz = X.max(0) - X.min(0)
    stats = dict(name=m.name, tris=tris, bones=len(m.bones), mats=len(matnames), h=round(mxz, 2), w=round(float(sz[0]), 2), d=round(float(sz[1]), 2))
    print("MONB %s skins %s detail %d mats %s" % (m.name, {g: len(sk.F) * 2 for g, sk in skins.items()}, dtris, matnames))
    if out_dir:
        m._lift = _ground(m, verts, wts)
        os.makedirs(out_dir, exist_ok=True); path = os.path.join(out_dir, m.name + ".glb")
        for o in scene.objects:
            o.select_set(True)
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_skins=True, export_animations=False, export_yup=True, export_apply=False,
                                  export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT', export_normals=True, export_texcoords=False,
                                  export_attributes=True, export_cameras=False, export_lights=False, export_extras=False)
        _patch_anims(path, m); _pack(path)
        if getattr(m, 'post', None):            # a model's own last word on the file (mon_bosses_lost.ghostly)
            m.post(path)
        stats['kb'] = os.path.getsize(path) // 1024
    return stats


def _pack(path):
    """Shrink the vertex data: normals and weights to bytes. Paint and tint stay floats: js/models.js writes tinted
    colours over 1 back into the paint, which would wrap in an integer array. All core glTF except byte normals (KHR_mesh_quantization, which GLTFLoader and Blender both read)."""
    data = open(path, 'rb').read()
    jl = struct.unpack_from('<I', data, 12)[0]; js = json.loads(data[20:20 + jl]); bl_ = struct.unpack_from('<I', data, 20 + jl)[0]; binb = data[28 + jl:28 + jl + bl_]
    NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}; CT = {5120: 'i1', 5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}

    def read(i):
        a = js['accessors'][i]; bv = js['bufferViews'][a['bufferView']]; n = NC[a['type']]
        return np.frombuffer(binb, CT[a['componentType']], a['count'] * n, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n).copy()
    arr = {i: read(i) for i in range(len(js['accessors']))}
    for me in js['meshes']:
        for p in me['primitives']:
            at = p['attributes']
            if '_FA' in at:
                i, c = at.pop('_FA'), at['COLOR_0']; fa = arr[i].reshape(-1, 1)
                if fa.min() < 0.999:                                  # only what burns has any
                    arr[c] = np.concatenate([arr[c][:, :3], fa], 1).astype(np.float32); js['accessors'][c]['type'] = 'VEC4'
                arr[i] = fa[:1]; js['accessors'][i]['count'] = 1; js['accessors'][i].pop('min', None); js['accessors'][i].pop('max', None)
            if 'NORMAL' in at:
                i = at['NORMAL']; n = arr[i]; q = np.zeros((len(n), 4), np.int8); q[:, :3] = np.clip(np.round(n * 127), -127, 127); arr[i] = q
                js['accessors'][i].update(componentType=5120, normalized=True, _stride=4)
            if 'WEIGHTS_0' in at:
                i = at['WEIGHTS_0']; w = arr[i] / np.maximum(arr[i].sum(1, keepdims=True), 1e-9); q = np.floor(w * 255).astype(int)
                q[np.arange(len(q)), w.argmax(1)] += 255 - q.sum(1); arr[i] = q.astype(np.uint8); js['accessors'][i].update(componentType=5121, normalized=True)
    out, views = bytearray(), []
    for i, a in enumerate(js['accessors']):
        while len(out) % 4:
            out.append(0)
        raw = arr[i].tobytes(); st = a.pop('_stride', None)
        v = dict(buffer=0, byteOffset=len(out), byteLength=len(raw))
        if st:
            v['byteStride'] = st
        views.append(v); out += raw; a['bufferView'] = i; a.pop('byteOffset', None)
    js['bufferViews'] = views
    for k in ('extensionsUsed', 'extensionsRequired'):
        js[k] = sorted(set(js.get(k, []) + ['KHR_mesh_quantization']))
    while len(out) % 4:
        out.append(0)
    js['buffers'][0]['byteLength'] = len(out)
    jb = json.dumps(js, separators=(',', ':')).encode()
    jb += b' ' * (-len(jb) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(jb) + len(out)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(out), 0x004E4942) + bytes(out))


_prev_build = monlib.build


def _dispatch(m, *a, **k):
    return build_b(m, *a, **k) if isinstance(m, BModel) else _prev_build(m, *a, **k)


monlib.build = _dispatch


# ------------------------------------------------------------------ keyframes
def R(x=0, y=0, z=0):
    return P(rot=(x, y, z))


def T(x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
    return P((x, y, z), (rx, ry, rz), s)


_ID = [0, 0, 0, 0, 0, 0, 1, 1, 1]


def _ez(k, e):
    if e == 'i':
        return k * k * k
    if e == 'I':
        return k * k
    if e == 'o':
        return 1 - (1 - k) ** 3
    if e == 'b':                    # overshoot and come back
        s = 1.9; k -= 1; return k * k * ((s + 1) * k + s) + 1
    if e == 'l':
        return k
    if e == 'B':                    # bounce on landing
        return k * k * 1.9 if k < 0.72 else 1 - 0.14 * math.sin((k - 0.72) / 0.28 * math.pi)
    return k * k * (3 - 2 * k)


def seq(t, keys):
    """Keyframes: [(time, pose, ease), ...]; a bone missing from a key is at rest there. The ease belongs to the
    move INTO that key: 's' smooth, 'i' accelerate (a strike), 'o' settle, 'b' overshoot, 'B' bounce, 'l' linear."""
    a = keys[0]
    if t <= a[0]:
        return {k: list(v) for k, v in a[1].items()}
    for b_ in keys[1:]:
        if t <= b_[0]:
            k = _ez((t - a[0]) / max(1e-9, b_[0] - a[0]), b_[2] if len(b_) > 2 else 's')
            return {n: [x + (y - x) * k for x, y in zip(a[1].get(n, _ID), b_[1].get(n, _ID))] for n in set(a[1]) | set(b_[1])}
        a = b_
    return {k: list(v) for k, v in a[1].items()}


def spring(t, t0, freq=3.0, damp=5.0):
    """A ringing overshoot that starts at t0: 0 before, a decaying cosine after."""
    return 0.0 if t < t0 else math.exp(-damp * (t - t0)) * math.cos((t - t0) * math.tau * freq)


# ------------------------------------------------------------------ IK legs
def _wm(m, pose, bone):
    chain = []
    x = bone
    while x:
        chain.append(x); x = m.bones[x][1]
    M = Matrix.Identity(4)
    for x in reversed(chain):
        hd, par = m.bones[x]; v = pose.get(x) or _ID
        M = M @ Matrix.Translation((hd if par is None else hd - m.bones[par][0]) + Vector(v[0:3])) @ \
            (Euler([rad(a) for a in v[3:6]], 'XYZ').to_matrix() @ Matrix.Diagonal(Vector(v[6:9]))).to_4x4()
    return M


def _eul(R_):
    e = R_.to_euler('XYZ'); return (math.degrees(e.x), math.degrees(e.y), math.degrees(e.z))


def legs(m, pose, sides=('L', 'R'), up='leg', lo='shin', ft='foot'):
    """Solve the legs so the feet stand where pose['@L'] / pose['@R'] say: loc = offset of the sole from its rest
    place, rx = toe down (+) or up (-) about the ball or the heel, rz = turn out. Missing = at rest."""
    out = {k: v for k, v in pose.items() if not k.startswith('@')}
    for s_ in sides:
        g = pose.get('@' + s_) or _ID
        U, S_, F_ = up + s_, lo + s_, ft + s_
        A, B_, Cc = m.bones[U][0], m.bones[S_][0], m.bones[F_][0]
        par = m.bones[U][1]
        Rf = Euler((rad(g[3]), rad(g[4]), rad(g[5])), 'XYZ').to_matrix()
        ball, heel = m.sole
        piv = Vector((0, -ball if g[3] > 0 else heel, -Cc.z))                    # rolls over the ball of the foot, or the heel
        tgt = Cc + Vector(g[0:3]) + piv - Rf @ piv
        Mp = _wm(m, out, par); Rp = Mp.to_3x3().normalized()
        T_ = Mp.inverted() @ tgt + m.bones[par][0]
        a, b_ = B_ - A, Cc - B_; la, lb = a.length, b_.length
        d = T_ - A; dist = max(abs(la - lb) + 1e-3, min((la + lb) * 0.9995, d.length)); dn = d.normalized()
        ax0 = (Cc - A).normalized(); k0 = (a - ax0 * a.dot(ax0))
        k0 = k0.normalized() if k0.length > 1e-4 else Vector((0, -1, 0))
        if '@pole' in pose:
            k0 = Vector(pose['@pole'][0:3]).normalized()
        f = k0 - dn * k0.dot(dn)
        f = f.normalized() if f.length > 1e-4 else dn.orthogonal()
        ca = max(-1.0, min(1.0, (la * la + dist * dist - lb * lb) / (2 * la * dist)))
        K = A + dn * la * ca + f * la * math.sqrt(1 - ca * ca); E = A + dn * dist

        def Fm(x, n):
            x = x.normalized(); n = (n - x * n.dot(x)).normalized(); return Matrix((x, n, x.cross(n))).transposed()
        n0 = ax0.cross(k0) if k0.length else Vector((1, 0, 0)); n1 = dn.cross(f)
        R1 = Fm(K - A, n1) @ Fm(a, n0).transposed(); R2 = Fm(E - K, n1) @ Fm(b_, n0).transposed()
        for bn, M_ in ((U, R1), (S_, R1.transposed() @ R2), (F_, R2.transposed() @ Rp.transposed() @ Rf)):
            o = out.get(bn); e = _eul(M_)
            out[bn] = P(rot=e) if o is None else [o[0], o[1], o[2], e[0] + o[3], e[1] + o[4], e[2] + o[5], o[6], o[7], o[8]]
    return out


def clip_ik(m, name, dur, fn, loop=True, **kw):
    m.clip(name, dur, lambda t: legs(m, fn(t), **kw), loop)


def feet_at(phase, step, lift, stance=0.56, heel=18, toe=38, turn=0):
    """Where one foot is in a stride: planted and carried back, rolled off the toe, swung through, set on the heel."""
    ph = phase % 1.0
    if ph < stance:
        k = ph / stance; y = step * (k - 0.5)
        rx = -heel * (1 - k / 0.16) if k < 0.16 else toe * ease((k - 0.62) / 0.38) if k > 0.62 else 0.0
        return [0, y, 0, rx, 0, turn, 1, 1, 1]
    k = (ph - stance) / (1 - stance); e = k * k * (3 - 2 * k)
    y = step * (0.5 - e); z = lift * math.sin(math.pi * min(1.0, k ** 0.8)) ** 1.1
    rx = toe * (1 - k / 0.45) if k < 0.45 else -heel * ease((k - 0.45) / 0.55)
    return [0, y, z, rx, 0, turn, 1, 1, 1]


def gait(m, dur=0.62, step=0.8, lift=0.16, stance=0.56, bob=0.035, crouch=0.03, sway=0.03, lean=8, roll=3, yaw=7, arm=26, fore=14, bend=8, head=0.7,
         heel=18, toe=38, turn=6, narrow=0.0, body='body', chest='chest', hd='head', armL='armL', armR='armR', foreL='foreL', foreR='foreR', armk=(1, 1), extra=None, limp=0.0):
    """The move clip of a two-legged walker. step = stride length per foot (m); armk scales each arm's swing."""
    has = lambda x: x in m.bones

    def fn(t):
        c = math.cos(math.tau * t); mid = math.cos(math.tau * (t - stance / 2)); two = math.cos(2 * math.tau * (t - stance / 2 + 0.02))
        lt = math.cos(math.tau * (t - 0.09))
        p = {body: T(sway * mid, 0, -crouch + bob * two - limp * max(0, -mid), lean + 1.5 * two, roll * mid, -yaw * c)}
        tot = 1.0
        if has(chest):
            p[chest] = R(2.0 * math.cos(2 * math.tau * (t - 0.12)), -roll * 1.3 * mid, yaw * 1.9 * c); tot = 0.9
        if has(hd):
            p[hd] = R(-lean * head + 2.5 * math.cos(2 * math.tau * (t - 0.2)), -roll * 0.3 * mid, -yaw * tot * lt)
        for nm, fr, sg, k in ((armL, foreL, 1, armk[0]), (armR, foreR, -1, armk[1])):
            if has(nm):
                p[nm] = R(sg * arm * c * k, 0, 0)
            if has(fr):
                p[fr] = R(-bend * k - fore * k * (0.5 - 0.5 * sg * lt), 0, 0)
        for s_, ph, sg in (('L', t, 1), ('R', t + 0.5, -1)):
            f = feet_at(ph, step, lift, stance, heel, toe, 0); f[0] = -sg * narrow; f[5] = 0
            p['@' + s_] = f
        if extra:
            p = merge(p, extra(t))
        return p
    clip_ik(m, 'move', dur, fn, True)


class Fr:
    """A local frame for props: p(x, y, z) -> world point, d() -> world direction, r(rot) -> rotation for box(rot=...)."""

    def __init__(self, o, rot=(0, 0, 0)):
        self.o = V(o).copy()
        self.R = rot.to_3x3() if isinstance(rot, Matrix) else Euler([rad(a) for a in rot], 'XYZ').to_matrix()

    def p(self, x, y=0.0, z=0.0):
        return self.o + self.R @ Vector((x, y, z))

    def d(self, x, y=0.0, z=0.0):
        return self.R @ Vector((x, y, z))

    def r(self, rot=(0, 0, 0)):
        return self.R @ Euler([rad(a) for a in rot], 'XYZ').to_matrix()


# ------------------------------------------------------------------ a two-legged skeleton with elbows, knees and feet
class Rig:
    pass


def skeleton(m, H=1.85, hip=0.42, hunch=12, y0=0.02, sh_w=0.33, sh_drop=0.03, hip_w=0.13, stance=1.35, knee=0.07, neck=0.06, head_r=0.21, head_fwd=0.06,
             ua=0.3, fa=0.28, hand=0.1, spread=22, swing=6, elbow=30, twist=0, armL=None, armR=None, ankle=0.1, ball=0.14, heel=0.07, chest_at=0.42, turn=8):
    """Bones and landmarks only; the caller hangs the body on them. body > chest > head, armL/R > foreL/R; body > legL/R > shinL/R > footL/R.
    Per-arm: dict(spread=, swing=, elbow=, twist=, ua=, fa=). Returns Pc pelvis, S shoulder line, Hc head centre, u spine direction,
    Q(k) = point k of the way up the spine, sh/el/wr/hc[+1|-1], d1/d2 arm directions, hj/kn/an hip, knee, ankle."""
    r = Rig()
    hz = H * hip; a = rad(hunch)
    Pc = V((0, y0, hz)); u = V((0, -math.sin(a), math.cos(a)))
    sz = H - head_r * 1.85 - neck
    L = (sz - Pc.z) / u.z; S = Pc + u * L
    Hc = S + V((0, -head_fwd, neck + head_r * 0.9))
    m.bone('body', Pc); m.bone('chest', Pc + u * L * chest_at, 'body'); m.bone('head', S + V((0, -head_fwd * 0.5, neck * 0.4)), 'chest')
    r.sh, r.el, r.wr, r.hc, r.d1, r.d2, r.hj, r.kn, r.an = {}, {}, {}, {}, {}, {}, {}, {}, {}
    for sx, nm, ov in ((1, 'L', armL), (-1, 'R', armR)):
        p = dict(spread=spread, swing=swing, elbow=elbow, twist=twist, ua=ua, fa=fa); p.update(ov or {})
        Sh = S + V((sx * sh_w, 0, -sh_drop)); sp, sw = rad(p['spread']), rad(p['swing'])
        d1 = V((sx * math.sin(sp) * math.cos(sw), -math.sin(sw), -math.cos(sp) * math.cos(sw))).normalized()
        El = Sh + d1 * p['ua']
        d2 = Matrix.Rotation(rad(-sx * p['twist']), 3, 'Z') @ (Matrix.Rotation(-rad(p['elbow']), 3, 'X') @ d1)
        Wr = El + d2 * p['fa']
        m.bone('arm' + nm, Sh, 'chest'); m.bone('fore' + nm, El, 'arm' + nm)
        r.sh[sx], r.el[sx], r.wr[sx], r.hc[sx], r.d1[sx], r.d2[sx] = Sh, El, Wr, Wr + d2 * hand * 0.6, d1, d2
        Hj = V((sx * hip_w, y0, hz - 0.02)); An = V((sx * hip_w * stance, y0 + 0.03, ankle))
        Kn = Hj.lerp(An, 0.5) + V((sx * 0.012, -knee, 0))
        m.bone('leg' + nm, Hj, 'body'); m.bone('shin' + nm, Kn, 'leg' + nm); m.bone('foot' + nm, An, 'shin' + nm)
        r.hj[sx], r.kn[sx], r.an[sx] = Hj, Kn, An
    m.sole = (ball, heel)
    r.Pc, r.S, r.Hc, r.u, r.L, r.hz, r.H, r.turn = Pc, S, Hc, u, L, hz, H, turn
    r.Q = lambda k, y=0.0, x=0.0, z=0.0: Pc + u * (L * k) + V((x, y, z))
    r.side = lambda sx: 'L' if sx > 0 else 'R'
    return r


def fist(m, c, grip, out, s, col, bone, group='skin', mat='srfw_skin', thumb=1):
    """A closed hand of size s at c, fingers wrapped round the axis grip; out = the way the knuckles face."""
    c, g = V(c), V(grip).normalized(); o = V(out) - g * V(out).dot(g); o.normalize(); w = g.cross(o)
    m.ell(c - o * s * 0.15, (s * 0.62, s * 0.62, s * 0.8), col, bone, rot=_frame(g, o), fuse=group, mat=mat)
    for i in range(4):
        z = (i - 1.5) * s * 0.42
        pts = [c + g * z + (o * math.cos(rad(a)) + w * math.sin(rad(a))) * s * 0.78 for a in (-60, 0, 65, 125)]
        m.tube(pts, [s * 0.24, s * 0.27, s * 0.25, s * 0.2], col, bone, fuse=group, mat=mat, n=6, sub=2)
    m.tube([c - o * s * 0.3 - w * s * 0.5 * thumb + g * s * 0.4, c + o * s * 0.35 - w * s * 0.75 * thumb + g * s * 0.75, c + o * s * 0.8 - w * s * 0.1 * thumb + g * s * 0.8], [s * 0.26, s * 0.24, s * 0.2], col, bone, fuse=group, mat=mat, n=6, sub=2)


def boot(m, r, sx, col, sole, L=0.27, W=0.115, shaft=0.24, sr=0.1, group='boots', mat='srfw_leather', cuff=None, toe=1.0):
    """Boot on the foot bone: shaft folds on the shin, rounded toe, stacked sole."""
    An = r.an[sx]; nm = r.side(sx); f = 'foot' + nm; s_ = 'shin' + nm; a = sx * r.turn
    D = Matrix.Rotation(rad(a), 3, 'Z')
    q = lambda x, y, z: V((An.x, An.y, 0)) + D @ V((x, y, z))
    up = (r.kn[sx] - An).normalized()
    m.cap(An - V((0, 0, 0.0)), An + up * shaft, sr, sr * 1.18, col, s_, fuse=group, mat=mat)
    m.ell(q(0, 0.0, 0.085), (W * 0.86, W * 0.95, 0.085), col, f, fuse=group, mat=mat)
    m.ell(q(0, -L * 0.45, 0.075), (W, L * 0.42, 0.072 * toe), col, f, rot=(0, 0, a), fuse=group, mat=mat)
    n = 12
    prof = []
    for k in range(n):
        t = math.tau * k / n; x, y = math.sin(t), math.cos(t)
        prof.append(q(x * W * (1.12 if y < 0 else 0.95), -L * 0.24 - y * -L * 0.0 + (y * (L * 0.38) if y > 0 else y * L * 0.62), 0.0))
    m.fin([p + V((0, 0, 0.018)) for p in prof], 0.034, sole, f, mat=mat)
    if cuff:
        m.lathe([(sr * 1.12, -0.035), (sr * 1.36, -0.03), (sr * 1.42, 0.03), (sr * 1.15, 0.035)], cuff, s_, base=An + up * shaft, axis=up, n=12, mat=mat, thr=60)


def eyeball(m, c, r, d, bone, iris=BLACK, white=WHITE, pupil=0.55, lid=None, lid_ang=0, lid_drop=0.35, glint=True, glow=None, mat='gloss', lidmat='srfw_skin', bag=None):
    """Eye with a proper lid: a shell cut by a tilted plane, so the expression is in the lid line."""
    c, d = V(c), V(d).normalized(); up = V((0, 0, 1)); up = (up - d * up.dot(d)).normalized()
    def dome(o, rr, ax, col, mt, a0, a1, n, k, sq=1.0):
        prof = [(rr * math.sin(rad(a1 - (a1 - a0) * i / k)), rr * sq * math.cos(rad(a1 - (a1 - a0) * i / k))) for i in range(k + 1)]
        m.lathe([(max(0.0, x), y) for x, y in prof], col, bone, base=o, axis=ax, n=n, mat=mt, thr=180)
    with m.keep():
        if glow is not None:
            g = C(glow) if isinstance(glow, str) else glow
            dome(c, r, d, g, 'glow', 0, 115, 10, 4)
        else:
            dome(c, r, d, white, mat, 0, 115, 10, 4)
            dome(c + d * r * (0.93 - pupil * 0.42), r * pupil, d, iris, mat, 0, 85, 8, 2)
            if glint:
                m.ball(c + d * r * 0.95 + up * r * 0.34 + d.cross(up) * r * 0.28, r * 0.17, (1, 1, 1), bone, mat=mat, sub=1)
    if lid is not None:
        for sgn, dr in ((1, lid_drop), (-1, bag)):
            if dr is None:
                continue
            n = Matrix.Rotation(rad(lid_ang), 3, d) @ (up * sgn)
            ed = math.degrees(math.acos(max(-1.0, min(1.0, 1 - 2 * dr))))
            R_ = r * 1.17
            prof = [(0.0, R_ * math.cos(rad(ed)) + r * 0.05)] + [(R_ * math.sin(rad(ed * (1 - i / 3))), R_ * math.cos(rad(ed * (1 - i / 3)))) for i in range(4)]
            m.lathe(prof, lid, bone, base=c - d * r * 0.03, axis=n, n=12, mat=lidmat, thr=50)


def tagcard(m, p, bone, d=(0, 0, -1), side=(1, 0, 0), s=1.0, col=C('#f4e9b0'), ink=RED, string=0.09, mat='srfw_paper', bars=True):
    """A price tag on a string: clipped corners, a hole, a red price bar and two ink lines."""
    p, d, side = V(p), V(d).normalized(), V(side).normalized(); side = (side - d * side.dot(d)).normalized(); n = d.cross(side)
    q = p + d * string * s
    with m.keep():
        m.cone(p, q + d * 0.02 * s, 0.006 * s, 0.006 * s, C('#4a3a30'), bone, n=3, mat=mat)
        o = lambda a, b_, h=0.0: q + side * a * s + d * b_ * s + n * h * s
        m.fin([o(-0.028, 0), o(0.028, 0), o(0.055, 0.035), o(0.055, 0.16), o(-0.055, 0.16), o(-0.055, 0.035)], 0.014 * s, col, bone, mat=mat)
        if bars:
            for h in (0.009, -0.009):
                m.fin([o(-0.04, 0.055, h), o(0.04, 0.055, h), o(0.04, 0.1, h), o(-0.04, 0.1, h)][::(1 if h > 0 else -1)], 0.006 * s, ink, bone, mat=mat)
                m.fin([o(-0.04, 0.12, h), o(0.02, 0.12, h), o(0.02, 0.135, h), o(-0.04, 0.135, h)][::(1 if h > 0 else -1)], 0.006 * s, C('#3a3436'), bone, mat=mat)


def seams(m, pts, col, bone, r=0.008, L=0.05, up=(0, -1, 0), mat='srfw_canvas'):
    """Loose cross stitches through given points (crisp surfaces with no fused skin)."""
    pts = [V(p) for p in pts]
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); d = t.cross(V(up)).normalized()
        m.box(p, (r * 2, L, r * 2), col, bone, rot=_frame(up, d), mat=mat)


def sausage(m, a, b_, r, col, bone, mat='srfw_leather', bow=0.02, n=8):
    a, b_ = V(a), V(b_); mid = (a + b_) * 0.5 + V((0, 0, -bow))
    return m.tube([a, a.lerp(mid, 0.4), mid, b_.lerp(mid, 0.4), b_], [r * 0.35, r * 0.95, r, r * 0.95, r * 0.35], col, bone, fuse=None, mat=mat, n=n, sub=1)


def rivet(m, p, n, r, col, bone, mat='srfw_iron', h=0.7, k=6):
    """A small domed nail head, button or berry: 18 triangles instead of a ball's 80."""
    return m.lathe([(r, -r * 0.2), (r * 0.8, r * h * 0.7), (0, r * h)], col, bone, base=V(p), axis=V(n), n=k, mat=mat, thr=80)


def sleeve(m, g, r, sx, col, rr=(0.125, 0.12, 0.1), cut=0.03, mat='srfw_cloth', wr=0.011, cap=1.15, fore=1.0, seed=5):
    """Arm of cloth in fuse group g: shoulder cap, upper arm, forearm (fore = how far down it reaches), bunched at the elbow."""
    nm = r.side(sx); sh, el, wr_ = r.sh[sx], r.el[sx], r.wr[sx]
    m.ell(sh, (rr[0] * cap, rr[0] * cap * 0.95, rr[0] * cap * 0.95), col, 'arm' + nm, fuse=g, mat=mat)
    m.tube([sh, sh.lerp(el, 0.5) + V((sx * 0.012, 0, 0)), el], [rr[0], rr[0] * 0.96, rr[1]], col, 'arm' + nm, fuse=g, mat=mat, n=10)
    if fore > 0:
        e = el.lerp(wr_ - r.d2[sx] * cut, fore)
        m.tube([el, el.lerp(e, 0.5), e], [rr[1], (rr[1] + rr[2]) * 0.52, rr[2]], col, 'fore' + nm, fuse=g, mat=mat, n=10)
    m.sculpt(g, s_wrinkle(el, r.d1[sx], rr[0] * 0.5, wr, rr[0] * 1.1, seed=seed + sx)); m.sculpt(g, s_wrinkle(sh + r.d1[sx] * 0.1, r.d1[sx], rr[0] * 0.6, wr * 0.75, rr[0] * 1.1, seed=seed + 4 + sx))


def trouser(m, g, r, sx, col, rr=(0.155, 0.125, 0.11), end=0.6, mat='srfw_cloth', wr=0.011, seed=15):
    nm = r.side(sx); hj, kn, an = r.hj[sx], r.kn[sx], r.an[sx]
    m.tube([hj + V((0, 0, 0.06)), hj.lerp(kn, 0.6), kn + V((0, -0.01, 0.02))], [rr[0], rr[0] * 0.97, rr[1]], col, 'leg' + nm, fuse=g, mat=mat, n=10)
    m.tube([kn, kn.lerp(an, end * 0.55), kn.lerp(an, end)], [rr[1] * 1.02, (rr[1] + rr[2]) * 0.55, rr[2]], col, 'shin' + nm, fuse=g, mat=mat, n=10)
    m.sculpt(g, s_wrinkle(kn, (0, 0, 1), rr[1] * 0.52, wr, rr[1] * 1.2, seed=seed + sx))


def skirt(m, top, r0, r1, L, col, bone, n=26, rows=3, k=10, amp=0.03, rag=0.0, a0=0.0, a1=360.0, mat='srfw_cloth', th=0.018, wfn=None, vc=None, seed=1, bell=1.0, ph=0.0, tip=None, off=(0, 0), hemk=0.6, thr=60, back=0.7):
    """Hanging cloth round the axis under top (coat tails, aprons, capes, torn hems): from radii r0 = (x, y) to r1 over
    L metres, k folds deepening to amp at the hem, rag = how ragged the hem is. a0..a1 in degrees, -90 = the front."""
    rnd = random.Random(seed); full = abs(a1 - a0 - 360) < 1e-3
    teeth = [rnd.uniform(0, 1) for _ in range(n + 1)]
    if full:
        teeth[n] = teeth[0]
    top = V(top)

    def fold(u, v):
        return math.sin(k * rad(a0 + (a1 - a0) * u) + ph + 1.1 * math.sin(3 * math.tau * u + seed))

    def fn(u, v):
        a = rad(a0 + (a1 - a0) * u); e = v ** bell; q = amp * v * fold(u, v)
        t = teeth[int(round(u * n)) % (n + 1)]; ll = L * v * (1 - rag * t * v * v)
        return top + V(((r0[0] + (r1[0] - r0[0]) * e + q) * math.cos(a) + off[0] * v, (r0[1] + (r1[1] - r0[1]) * e + q) * math.sin(a) + off[1] * v, -ll))
    c2 = tip or dark(col, 1 - hemk)
    return m.sheet(fn, n, rows, th, col, bone, mat=mat, closed=full, wfn=wfn, thr=thr, back=back, flip=True,
                   vc=vc or (lambda u, v: tuple(x * (1 + 0.24 * fold(u, v) * min(1, v * 1.5)) for x in mix(col, c2, v ** 1.6))))


def burst(m, p, n, r, col, col2, bone, k=9, th=0.012, up=(0, 0, 1), mat='srfw_paper', mark=True):
    """A shop's starburst sticker."""
    F = frame_zy(n, up); q = lambda a, rr, h: V(p) + F @ V((rr * math.cos(a), rr * math.sin(a), h))
    m.fin([q(math.tau * i / (2 * k), r * (1.0 if i % 2 else 0.78), th * 0.5) for i in range(2 * k)], th, col, bone, mat=mat)
    if mark:            # a fat % : two dots and a slash
        for s_ in (-1, 1):
            m.fin([q(rad(118) + (0 if s_ > 0 else math.pi), r * 0.42, 0) + F @ V((r * 0.17 * math.cos(a), r * 0.17 * math.sin(a), th * 1.3)) for a in [math.tau * i / 6 for i in range(6)]], th * 0.7, col2, bone, mat=mat)
        m.fin([p + F @ V((x * r, y * r, th * 1.3)) for x, y in ((-0.42, -0.5), (-0.26, -0.5), (0.42, 0.5), (0.26, 0.5))], th * 0.7, col2, bone, mat=mat)


def bone_stick(m, a, b_, r, col, bone, mat='srfw_bone', n=7, knob=1.9, fuse=None):
    """A cartoon bone: shaft with a double knuckle at each end."""
    a, b_ = V(a), V(b_); d = (b_ - a).normalized(); L = (b_ - a).length; s_ = d.orthogonal().normalized()
    m.lathe([(0, 0), (r * 1.25, r * 0.3), (r, L * 0.2), (r * 0.86, L * 0.5), (r, L * 0.8), (r * 1.25, L - r * 0.3), (0, L)], col, bone, base=a, axis=d, n=n, fuse=fuse, mat=mat, thr=70)
    for o in (a, b_):
        for sg in (1, -1):
            m.ball(o + s_ * sg * r * 0.85, r * knob * 0.62, light(col, 0.1), bone, mat=mat, sub=1, fuse=fuse)


def tote(m, c, bone, w=0.3, d=0.15, h=0.34, col=C('#e2d6b8'), col2=C('#4f9a4a'), mat='srfw_canvas', sag=0.03, seed=2, n=20):
    """An open shopping bag hanging from c (its mouth): squared, saggy, darker inside."""
    c = V(c); rnd = random.Random(seed); j = [rnd.uniform(-1, 1) for _ in range(n)]

    def fn(u, v):
        a = math.tau * u; sx, sy = math.cos(a), math.sin(a); p_ = 0.55
        x = math.copysign(abs(sx) ** p_, sx) * w * 0.5; y = math.copysign(abs(sy) ** p_, sy) * d * 0.5
        k = 1 + 0.16 * math.sin(math.pi * v) + 0.03 * j[int(u * n) % n]
        if v > 0.96:
            k = 0.05
        return c + V((x * k, y * k, -h * min(1, v * 1.04) + sag * abs(sx) * (1 - v)))
    m.sheet(fn, n, 5, 0.014, col, bone, mat=mat, closed=True, back=0.45, flip=True, thr=50, vc=lambda u, v: mix(light(col, 0.08) if v < 0.1 else col, dark(col, 0.45), v ** 2))


def pivot(m, rot, tip=(0, 0, 0), to=(0, 0, 0), bone='body', s=1.0):
    """Pose of a root bone that turns by rot about the point tip of the rest pose and carries that point by `to`:
    leaning on a pole, toppling over a heel, rocking on a base."""
    h = m.bones[bone][0]; R_ = Euler([rad(a) for a in rot], 'XYZ').to_matrix(); q = V(tip)
    l = q + V(to) - h - R_ @ ((q - h) * s)
    return P((l.x, l.y, l.z), rot, s)


def coat_w(split=0.22, k=0.75, x0=0.02, body='body', L='legL', R_='legR'):
    """Skin weights for a long skirt that has to follow two legs: above split it stays with the body."""
    def at(x, v):
        q = max(0.0, (v - split) / (1 - split)) * k; l = max(0.0, min(1.0, 0.5 + x * 6))
        return {body: 1 - q, L: q * l, R_: q * (1 - l)}
    return at


def p_plaid(cols, size=0.09, w=0.32, axes=((1, 0, 0), (0, 0, 1))):
    """Woven check for a fused cloth: pass to m.pattern."""
    def fn(P_, C_):
        for ax, col in zip(axes, cols):
            u = (P_ @ np.array(ax)) / size; k = (np.abs((u % 1.0) - 0.5) < w * 0.5) * 0.62
            C_ = C_ + (np.array(col) - C_) * k[:, None]
        return C_
    return fn


def straw(m, p, d, n, L, bone, spread=0.5, r=0.011, col=C('#dfb650'), seed=1, mat='srfw_thatch', bend=0.3):
    """A bunch of loose straw sticking out of a cuff, a collar or a split seam."""
    rnd = random.Random(seed); d = V(d).normalized(); a = d.orthogonal().normalized(); b_ = d.cross(a); p = V(p)
    for i in range(n):
        t = rnd.uniform(0, math.tau); k = rnd.random() ** 0.6 * spread; e = (d + (a * math.cos(t) + b_ * math.sin(t)) * k).normalized(); l = L * rnd.uniform(0.6, 1.15)
        o = p + (a * math.cos(t) + b_ * math.sin(t)) * k * L * 0.35; c = mix(col, C('#9c6f2a') if i % 3 else C('#f6e09a'), rnd.uniform(0.1, 0.7))
        mid = o + e * l * 0.55; end = o + e * l + V((0, 0, -bend * l))
        bm = bmesh.new(); s_ = e.orthogonal().normalized(); u_ = e.cross(s_); vs = []
        for q, rr in ((o, r), (mid, r * 0.9)):
            vs.append([bm.verts.new(q + (s_ * math.cos(j * 2.094) + u_ * math.sin(j * 2.094)) * rr) for j in range(3)])
        tp = bm.verts.new(end)
        for j in range(3):
            bm.faces.new((vs[0][j], vs[0][(j + 1) % 3], vs[1][(j + 1) % 3], vs[1][j])); bm.faces.new((vs[1][j], vs[1][(j + 1) % 3], tp))
        pc = m._add(bm, c, bone, mat, None, 180); pc['vc'] = [dark(c, 0.4)] * 3 + [c] * 3 + [light(c, 0.2)]


def chain(m, pts, r, col, bone, w=0.3, mat='srfw_iron', step=None, wts=None):
    """Links along a path: alternate flat and edge-on square rings."""
    P_ = _resample([V(p) for p in pts], step or r * 1.55)
    for i, (a, b_) in enumerate(zip(P_, P_[1:])):
        d = (b_ - a).normalized(); c = (a + b_) * 0.5; y = d.orthogonal() if abs(d.z) > 0.95 else d.cross(V((0, 0, 1))); F = frame_zy(d, y) @ Matrix.Rotation(rad(90 * (i % 2)), 3, 'Z')
        pr = [c + F @ V((x * r * 0.72, 0, z * r * 1.25)) for x, z in ((-1, -0.5), (0, -1), (1, -0.5), (1, 0.5), (0, 1), (-1, 0.5))]
        for q in range(6):
            m.cone(pr[q], pr[(q + 1) % 6], r * w, r * w, light(col, 0.14) if q % 2 else col, bone, n=3, mat=mat, cap=False)


def cog(m, c, axis, R_, n, h, col, bone, mat='srfw_brass', hole=0.3, tooth=0.2, hub=True, up=(0, 0, 1), spokes=0, face=None):
    """A gear: toothed rim, raised hub, optional darker web between rim and hub (reads as spokes)."""
    c = V(c); F = frame_zy(axis, up); pts = []
    for i in range(n):
        for a, r in ((-0.30, 1 - tooth), (-0.17, 1.0), (0.17, 1.0), (0.30, 1 - tooth)):
            t = math.tau * (i + a) / n; pts.append(c + F @ V((R_ * r * math.cos(t), R_ * r * math.sin(t), 0)))
    m.fin(pts, h, col, bone, mat=mat, thr=30)
    if face:
        m.lathe([(R_ * 0.62, 0), (R_ * 0.62, h * 0.56), (0, h * 0.56)], face, bone, base=c, axis=axis, n=12, mat=mat, thr=30)
    for i in range(spokes):
        F2 = F @ Matrix.Rotation(math.pi * i / spokes, 3, 'Z'); m.bx(c + F @ V((0, 0, h * 0.3)), (R_ * 1.3, R_ * 0.16, h * 0.9), light(col, 0.1), bone, rot=F2, mat=mat, bevel=R_ * 0.03)
    if hub:
        m.lathe([(R_ * hole, 0), (R_ * hole, h * 0.8), (R_ * hole * 0.7, h * 1.0), (0, h * 1.0)], light(col, 0.16), bone, base=c, axis=axis, n=8, mat=mat, thr=40)


def flame3(m, p, d, bone, s=1.0, outer=C('#ff7a18'), inner=C('#ffd84a'), mat='glow'):
    """A fat cartoon flame on two bones (bone, bone + '2'): body, licking tip, side tongue, bright heart."""
    p, d = V(p), V(d).normalized(); a = d.orthogonal().normalized(); b_ = d.cross(a)
    m.bone(bone + '2', p + d * 0.14 * s, bone)
    m.lathe([(0, -0.05), (0.075, -0.02), (0.1, 0.05), (0.075, 0.13), (0.035, 0.18), (0, 0.19)], outer, bone, base=p, axis=d, n=8, mat=mat, scale=(s, s, s), thr=180)
    m.tube([p + d * 0.1 * s, p + d * 0.21 * s + a * 0.02 * s, p + d * 0.31 * s - a * 0.015 * s, p + d * 0.4 * s + a * 0.02 * s], [0.075 * s, 0.055 * s, 0.028 * s, 0.003], outer, bone + '2', fuse=None, mat=mat, n=7, sub=1)
    m.tube([p + d * 0.05 * s + a * 0.06 * s, p + d * 0.15 * s + a * 0.105 * s, p + d * 0.26 * s + a * 0.09 * s], [0.045 * s, 0.032 * s, 0.003], outer, bone, fuse=None, mat=mat, n=6, sub=1)
    m.tube([p + d * 0.03 * s - b_ * 0.07 * s, p + d * 0.12 * s - b_ * 0.075 * s - a * 0.05 * s, p + d * 0.2 * s - a * 0.06 * s - b_ * 0.05 * s], [0.045 * s, 0.045 * s, 0.003], inner, bone, fuse=None, mat=mat, n=6, sub=1)
    m.ball(p + d * 0.03 * s + b_ * 0.045 * s, 0.07 * s, inner, bone, mat=mat, sub=1)


def spin(m, bone, axis, deg):
    """Pose of a bone that turns about an axis through its own head (gears, keys, wheels)."""
    return P(rot=_eul(Matrix.Rotation(rad(deg), 3, V(axis).normalized())))


def stumps(m, hip, knee, ankle, ball, heel, par='body'):
    """Leg bones for a body that is not a person: leg, shin and foot on both sides (points for the left one)."""
    for sx, nm in ((1, 'L'), (-1, 'R')):
        s_ = lambda p: V((sx * p[0], p[1], p[2]))
        m.bone('leg' + nm, s_(hip), par); m.bone('shin' + nm, s_(knee), 'leg' + nm); m.bone('foot' + nm, s_(ankle), 'shin' + nm)
    m.sole = (ball, heel)


def crate3(m, c, s, bone, rot=None, wood=C('#b98a52'), frame=C('#7a5230'), courses=3, lid=True, gap=0.02, nails=True, seed=1, post=0.075, inner=C('#3a2618'), depth=0.05, skip=(), crisp=False):
    """A packing crate: warped courses of board round a dark inside, corner battens, a boarded lid, nail heads."""
    F = Fr(c, rot if rot is not None else (0, 0, 0)); W, D, H = s; h = (H - gap * (courses - 1)) / courses; rnd = random.Random(seed); RM = F.R.to_4x4()
    m.bx(F.p(0, 0, 0), (W - depth, D - depth, H - 0.03), inner, bone, rot=RM, bevel=0.0)
    for i in range(courses):
        if i in skip:
            continue
        col = mix(wood, C('#e0b878') if rnd.random() > 0.5 else C('#8d6238'), rnd.uniform(0.05, 0.42))
        m.bx(F.p(rnd.uniform(-1, 1) * 0.006, rnd.uniform(-1, 1) * 0.006, -H / 2 + h / 2 + i * (h + gap)), (W - 0.022, D - 0.022, h), col, bone, rot=(F.R @ Euler((0, rad(rnd.uniform(-1.4, 1.4)), 0)).to_matrix()).to_4x4(), bevel=0.013, warp=0.005, seed=seed * 7 + i, soft=True)
    for x in (-1, 1):
        for y in (-1, 1):
            with m.st(tint=0.3 if m.tint is None else m.tint):          # the frame takes only a wash of a tint: two tones, not a flood
                m.bx(F.p(x * (W - post) / 2, y * (D - post) / 2, 0), (post + 0.012, post + 0.012, H + rnd.uniform(0.0, 0.03)), mix(frame, wood, rnd.uniform(0, 0.25)), bone, rot=RM, bevel=0.012, soft=not crisp)
            if nails and y < 0:
                for z in (-1, 1):
                    rivet(m, F.p(x * (W - post) / 2, y * D / 2 - 0.006, z * (H / 2 - 0.05)), F.d(0, -1, 0), 0.011, C('#c9ccd2'), bone, k=4)
    if lid:
        n = 3
        for i in range(n):
            m.bx(F.p(rnd.uniform(-1, 1) * 0.012, (i - (n - 1) / 2) * D / n, H / 2 + 0.012), (W + 0.03, D / n - 0.012, 0.034), mix(wood, C('#e6c388'), rnd.uniform(0.1, 0.6)), bone, rot=(F.R @ Euler((0, 0, rad(rnd.uniform(-1.5, 1.5)))).to_matrix()).to_4x4(), bevel=0.01, soft=True)
    return F


def leaf3(m, base, d, side, L, w, col, bones, curl=0.5, wave=0.02, nu=4, nv=6, mat='srfw_leaf', rib=None, stalk=0.18, seed=1, notch=0.0, fold=0.25, th=0.014):
    """A leaf with a rib, a fold along it, a wavy edge and a curl. bones = [near, far]; stalk = share that is stem."""
    base, d, side = V(base), V(d).normalized(), V(side); side = (side - d * side.dot(d)).normalized(); up = side.cross(d).normalized(); rnd = random.Random(seed); ph = rnd.uniform(0, 6)
    def spine(v):
        a = curl * v * v * 1.6; return base + (d * (v - 0.28 * curl * v ** 3) - V((0, 0, 1)) * (0.42 * curl * v ** 2.2)) * L
    def wd(v):
        if v < stalk:
            return 0.12
        k = (v - stalk) / (1 - stalk); return max(0.02, math.sin(math.pi * min(1, k * 0.93 + 0.07)) ** 0.62 * (1 - 0.35 * k)) * (1 - notch * (0.5 + 0.5 * math.cos(k * 26)))
    def fn(u, v):
        x = (u - 0.5) * 2; return spine(v) + side * x * w * wd(v) + up * (abs(x) * fold * w * wd(v) + wave * math.sin(v * 13 + ph + x * 2) * abs(x) * (v > stalk))
    rc = rib or light(col, 0.42)
    def vc(u, v):
        x = abs(u - 0.5) * 2; c = mix(dark(col, 0.62), light(col, 0.12), min(1, v * 0.9 + x * 0.25))
        return rc if x < 0.1 or v < stalk * 0.8 else dark(c, 0.82) if int(v * nv * 2 + x * 1.2) % 2 else c
    return m.sheet(fn, nu, nv, th, col, mat=mat, vc=vc, wfn=lambda u, v: {bones[0]: 1 - min(1, max(0, v * 2 - 0.4)), bones[-1]: min(1, max(0, v * 2 - 0.4))} if len(bones) > 1 else {bones[0]: 1.0}, thr=180)


def put(m, p, bone, pos, rot=(0, 0, 0), k=1.0, s=1.0):
    """Send a bone to a WORLD place and turn, whatever its parent does in pose p; k blends from where p leaves it."""
    par = m.bones[bone][1]; Mw = _wm(m, p, par); rest = m.bones[bone][0] - m.bones[par][0]
    here = Mw @ (rest + (V(p[bone][0:3]) if bone in p else V((0, 0, 0)))); want = here.lerp(V(pos), k)
    q0 = Mw.to_3x3().normalized().to_quaternion(); q1 = Euler([rad(a) for a in rot], 'XYZ').to_quaternion(); q = q0.slerp(q1, k)
    e = _eul((q0.inverted() @ q).to_matrix()); l = Mw.inverted() @ want - rest
    p[bone] = P((l.x, l.y, l.z), e, s)
    return p


def apple3(m, c, r, col, bone, blush=None, sticker=None, tilt=(0, 0, 0), mat='srfw_wax', n=9):
    """A chunky apple with a dimple, a stalk and maybe a sticker."""
    F = Fr(c, tilt); bl = blush or light(col, 0.3)
    pc = m.lathe([(0, -r * 0.86), (r * 0.45, -r * 0.92), (r * 0.88, -r * 0.42), (r, r * 0.2), (r * 0.72, r * 0.78), (r * 0.3, r * 0.84), (0, r * 0.6)], col, bone, base=c, axis=F.d(0, 0, 1), n=n, mat=mat, thr=180)
    pc['vc'] = [mix(col, bl, max(0, min(1, (F.R.transposed() @ (v - V(c))).x / r * 0.7 + 0.2))) for v in pc['v']]
    m.cone(F.p(0, 0, r * 0.6), F.p(r * 0.12, 0, r * 1.25), r * 0.09, r * 0.07, C('#5a3c22'), bone, n=4, mat=mat)
    if sticker:
        m.lathe([(r * 0.34, -0.002), (r * 0.34, 0.006), (0, 0.007)], sticker, bone, base=F.p(r * 0.62, -r * 0.7, r * 0.3), axis=F.d(0.65, -0.72, 0.3), n=8, mat=mat)


def coil(m, a, b_, R_, r, turns, col, bones, mat='srfw_iron', n=4, seg_=9):
    """A spring from a to b; bones = one name, or [near, far] to stretch between two."""
    a, b_ = V(a), V(b_); d = (b_ - a); F = frame_zy(d, (0, 1, 0.01)); N_ = int(turns * seg_)
    pts = [a + d * (i / N_) + F @ V((R_ * math.cos(math.tau * i / seg_), R_ * math.sin(math.tau * i / seg_), 0)) for i in range(N_ + 1)]
    if isinstance(bones, str):
        return m.tube(pts, [r] * len(pts), col, bones, fuse=None, mat=mat, n=n, sub=1)
    return m.tube(pts, [r] * len(pts), col, fuse=None, mat=mat, n=n, sub=1, bones=[bones[0] if i < N_ / 2 else bones[1] for i in range(N_ + 1)])


__all__ = [n for n in globals() if not n.startswith('__')]       # the model files use the underscored helpers too
