# The Endgame is 3D, real look, Level 5 "THE CITY WALL": the kit every piece of env_wall.glb is assembled from
# (docs/SPEC-REAL.md, "Round 2"). Blender 5.1, +Z up, 1 m = 1 world px, a model's south face looks toward -Y.
#
#   surfaces   Plane, Drum, Batter: a wall face addressed as P(u, z, d) (along it, up it, proud of it), as the toon
#              script blender/env_wall.py does, so every measure of the toon twin carries over unchanged
#   K          one model being built: a bmesh with per-corner colours and role materials picked by name
#   masonry    ashlar(): a face laid stone by stone in courses (V joints, each stone its own tone and depth, chipped
#              arrises, stones missing), with openings and an arch cut out of it
#   timber     boards(), K.beam(), strap(): plank walls, doors, iron bands
#   roofs      slope(): a roof slope laid slate by slate / shingle by shingle; cone(): the same round a cone;
#              thatch(): thick layered straw with a ragged eave
#   finish     K.obj(): the weathering painted into COLOR_0 by material family (rain streaks, lichen, a damp green foot,
#              dirt, bleaching), baked ambient occlusion, clamped to 0.35..1
#
# Shared modules (common_real, env_util, env_trees, env_tex) are only imported.

import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector, Matrix, Euler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common_real as CR  # noqa: E402
import env_util as U  # noqa: E402
from env_util import TAU, lerp, clamp, smoothstep, fbm, n3  # noqa: E402

UP = Vector((0, 0, 1))

# ------------------------------------------------------------------------------------------------ materials (roles)
#
# The toon twin's role names with natural albedos (weathered limestone, oak, iron, lime plaster, dyed cloth), plus a
# few of this file's own. The NAME decides the surface in the engine (js/look3d.js).

# (the engine's light is strong and its grade lifts saturation: these are greyer than they would be painted)
PAL = {
    'stone': '#bcae93', 'stone_light': '#cfc3a8', 'stone_dark': '#948a78',
    'crack': '#2c2722', 'moss': '#667a3c', 'lichen': '#b5b185', 'brick': '#99705c',
    'wood': '#86694e', 'wood_dark': '#5e4838', 'wood_light': '#a69274', 'splinter': '#c9b792',
    'thatch': '#a59775', 'thatch_dark': '#82755c', 'plaster': '#d4c9b0',
    'roof_slate': '#64615e', 'roof_shingle': '#7f6c5a', 'roof_tile': '#8f5c48',
    'metal_dark': '#4d4d52', 'gold': '#c3a24f',
    'cloth_red': '#8e3a30', 'cloth_cream': '#d3c9b1', 'cloth_blue': '#4a5e72', 'cloth_green': '#5a6c4a',
    'window_lit': '#f0c56f', 'window_dark': '#2b333f',
    'char': '#27211b', 'ash': '#7b7369',
    'reed': '#73884a', 'reed_head': '#5b4327', 'lily': '#527c44', 'petal_white': '#e6e1d4',
    'goods_orange': '#b98242', 'goods_green': '#899b4e', 'goods_red': '#9f4c3c',
    'rope': '#9c8a64',
}
EMIT = {'window_lit': ('#ffc860', 1.2)}
TWO_SIDED = ('reed', 'reed_head', 'lily', 'petal_white', 'cloth_red', 'cloth_cream', 'cloth_blue', 'cloth_green', 'splinter')
IVY = 'leaf_card_ivy'


def M(name):
    m = bpy.data.materials.get(name)
    if m is not None:
        return m
    if name.startswith('leaf_card'):
        return U.card_mat(name, '#ffffff')
    e = EMIT.get(name)
    return CR.mat(name, PAL[name], emit=e[0] if e else None, emit_strength=e[1] if e else 0.0, double_sided=name in TWO_SIDED)


# ------------------------------------------------------------------------------------------------ surfaces

class Plane:
    """A wall face: P(u, z, d) = o + udir*u + up*z + n*d (d = how far it stands proud of the face)."""

    def __init__(self, o, udir, n):
        self.o, self.u, self.n = Vector(o), Vector(udir).normalized(), Vector(n).normalized()

    def P(self, u, z, d=0.0):
        return self.o + self.u * u + self.n * d + Vector((0, 0, z))

    def N(self, u, z=0.0):
        return self.n

    def T(self, u):
        return self.u

    def div(self, w):
        return 1


class Drum:
    """A round tower face. u = arc length from the front (-Y) centre line, radius lerps from r0 (z=0) to r1 (z=h)."""

    def __init__(self, cx, cy, r0, r1=None, h=1.0):
        self.cx, self.cy, self.r0, self.r1, self.h = cx, cy, r0, r0 if r1 is None else r1, h

    def R(self, z):
        return lerp(self.r0, self.r1, clamp(z / self.h))

    def P(self, u, z, d=0.0):
        a = u / self.r0
        r = self.R(z) + d
        return Vector((self.cx + r * math.sin(a), self.cy - r * math.cos(a), z))

    def N(self, u, z=0.0):
        a = u / self.r0
        return Vector((math.sin(a), -math.cos(a), 0))

    def T(self, u):
        a = u / self.r0
        return Vector((math.cos(a), math.sin(a), 0))

    def div(self, w):
        return max(1, int(math.ceil(w / 2.4)))


class Batter:
    """A face whose foot leans out: d grows from 0 at z1 to d0 on the ground."""

    def __init__(self, surf, z1, d0):
        self.s, self.z1, self.d0 = surf, z1, d0

    def P(self, u, z, d=0.0):
        return self.s.P(u, z, d + self.d0 * clamp((self.z1 - z) / self.z1))

    def N(self, u, z=0.0):
        return (self.s.N(u, z) + UP * (self.d0 / self.z1 if z < self.z1 else 0.0)).normalized()

    def T(self, u):
        return self.s.T(u)

    def div(self, w):
        return self.s.div(w)


class Flat:
    """A floor: P(u, v, d) = (u, v, z + d). ashlar() lays flagstones on it (its 'courses' run along Y)."""

    def __init__(self, z, x=0.0, y=0.0):
        self.z, self.x, self.y = z, x, y

    def P(self, u, v, d=0.0):
        return Vector((self.x + u, self.y + v, self.z + d))

    def N(self, u, z=0.0):
        return Vector((0, 0, 1))

    def T(self, u):
        return Vector((1, 0, 0))

    def div(self, w):
        return 1


def south(y):
    return Plane((0, y, 0), (1, 0, 0), (0, -1, 0))


def north(y):
    return Plane((0, y, 0), (-1, 0, 0), (0, 1, 0))


def east(x):
    return Plane((x, 0, 0), (0, 1, 0), (1, 0, 0))


def west(x):
    return Plane((x, 0, 0), (0, -1, 0), (-1, 0, 0))


def rgb(sh):
    return sh if isinstance(sh, tuple) else (sh, sh, sh)


def hsh(*a):
    """0..1 from a few numbers (deterministic)."""
    v = 0.0
    for i, x in enumerate(a):
        v += math.sin(x * (12.9898 + i * 37.719) + i * 4.1) * 43758.5453
    return v - math.floor(v)


def warm(t, w):
    """A tone t pulled warm (w > 0) or cool (w < 0)."""
    return (t * (1 + 0.05 * w), t, t * (1 - 0.07 * w))


# ------------------------------------------------------------------------------------------------ the builder

class K:
    """One model: a bmesh with per-corner tones (multiplied later by the weathering) and role materials by name."""

    def __init__(self):
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new('Color')
        self.uv = None
        self.names = []
        self.cards = None           # an env_trees.Foliage, when the model carries leaf cards

    def mi(self, name):
        if name not in self.names:
            self.names.append(name)
        return self.names.index(name)

    def face(self, pts, m, sh=1.0, hint=None, smooth=False):
        """A new face on new verts. sh: number, (r, g, b), fn(centre, normal) or a list with one tone per corner.
        hint: flip to face this way."""
        pts = [Vector(p) for p in pts]
        per = list(sh) if isinstance(sh, list) else None
        if hint is not None and len(pts) >= 3:
            n = Vector((0, 0, 0))
            for i in range(len(pts)):       # Newell
                a, b = pts[i], pts[(i + 1) % len(pts)]
                n += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
            if n.dot(Vector(hint)) < 0:
                pts.reverse()
                if per:
                    per.reverse()
        return self._f([self.bm.verts.new(p) for p in pts], m, per if per else sh, smooth)

    def _f(self, verts, m, sh, smooth=False):
        try:
            f = self.bm.faces.new(verts)
        except ValueError:
            return None
        f.material_index = self.mi(m)
        f.smooth = smooth
        if isinstance(sh, list):
            for lp, c in zip(f.loops, sh):
                c = rgb(c)
                lp[self.col] = (c[0], c[1], c[2], 1.0)
            return f
        if callable(sh):
            f.normal_update()
            c = rgb(sh(f.calc_center_median(), f.normal.copy()))
        else:
            c = rgb(sh)
        for lp in f.loops:
            lp[self.col] = (c[0], c[1], c[2], 1.0)
        return f

    def take(self, tmp, m, sh=1.0, smooth=False, recalc=True):
        """Copy a temp bmesh in (a closed part: normals are recalculated to point outward)."""
        if recalc:
            bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        vm = {v: self.bm.verts.new(v.co) for v in tmp.verts}
        for f in tmp.faces:
            self._f([vm[v] for v in f.verts], m, sh, smooth)
        tmp.free()

    def mark(self):
        self.bm.verts.ensure_lookup_table()
        return len(self.bm.verts)

    def since(self, mark):
        self.bm.verts.ensure_lookup_table()
        return [self.bm.verts[i] for i in range(mark, len(self.bm.verts))]

    # ---- solids
    def box(self, lo, hi, m, sh=1.0, rot=None, taper=None, jit=0.0, seed=0.0, smooth=False, bevel=0.0, nobottom=False):
        """bevel > 0: the top's four arrises are worn off (a chamfered cap ring)."""
        tmp = bmesh.new()
        lo, hi = Vector(lo), Vector(hi)
        c, d = (lo + hi) / 2, hi - lo
        if bevel > 0:
            b = min(bevel, d.x * 0.3, d.y * 0.3, d.z * 0.4)
            rings = []
            for z, ins in ((-0.5 * d.z, 0.0), (0.5 * d.z - b, 0.0), (0.5 * d.z, b)):
                t = (taper or (1, 1)) if z > 0 else (1, 1)
                hx, hy = (d.x / 2 - ins) * t[0], (d.y / 2 - ins) * t[1]
                rings.append([tmp.verts.new((x, y, z)) for x, y in ((-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy))])
            for a, bb in zip(rings, rings[1:]):
                for i in range(4):
                    tmp.faces.new([a[i], a[(i + 1) % 4], bb[(i + 1) % 4], bb[i]])
            tmp.faces.new(rings[-1])
            if not nobottom:
                tmp.faces.new(list(reversed(rings[0])))
            for i, v in enumerate(tmp.verts):
                p = v.co.copy()
                if jit:
                    p += Vector((hsh(seed, i, 1) - 0.5, hsh(seed, i, 2) - 0.5, hsh(seed, i, 3) - 0.5)) * 2 * jit
                if rot is not None:
                    p = rot @ p
                v.co = c + p
            self.take(tmp, m, sh, smooth, recalc=False)
            return
        bmesh.ops.create_cube(tmp, size=1.0)
        if nobottom:
            bmesh.ops.delete(tmp, geom=[f for f in tmp.faces if f.normal.z < -0.5], context='FACES')
        for i, v in enumerate(tmp.verts):
            top = v.co.z > 0
            p = Vector((v.co.x * d.x, v.co.y * d.y, v.co.z * d.z))
            if taper and top:
                p.x *= taper[0]
                p.y *= taper[1]
            if jit:
                p += Vector((hsh(seed, i, 1) - 0.5, hsh(seed, i, 2) - 0.5, hsh(seed, i, 3) - 0.5)) * 2 * jit
            if rot is not None:
                p = rot @ p
            v.co = c + p
        self.take(tmp, m, sh, smooth, recalc=not nobottom)

    def beam(self, a, b, w, h, m, sh=1.0, roll=0.0, ends=True):
        """A box from point a to point b (centre line), w wide, h high."""
        a, b = Vector(a), Vector(b)
        d = b - a
        if d.length < 1e-6:
            return
        q = Vector((1, 0, 0)).rotation_difference(d.normalized()).to_matrix() @ Matrix.Rotation(roll, 3, 'X')
        L = d.length
        c = (a + b) / 2
        self.box(c - Vector((L / 2, w / 2, h / 2)), c + Vector((L / 2, w / 2, h / 2)), m, sh, rot=q)

    def rod(self, pts, r, m, sh=1.0, segs=5, cap=True, radii=None):
        """A round bar along a polyline (smooth)."""
        tmp = bmesh.new()
        U.tube(tmp, pts, radii or [r] * len(pts), segs=segs, cap_top=cap, cap_bottom=cap)
        self.take(tmp, m, sh, True, recalc=True)

    def rock(self, c, size, seed, m, sh=1.0, sub=0, tilt=0.3, jit=0.14, smooth=False):
        tmp = bmesh.new()
        if sub:
            bmesh.ops.create_icosphere(tmp, subdivisions=sub, radius=0.56)
        else:
            bmesh.ops.create_cube(tmp, size=1.0)
        R = random.Random(int(seed * 7919) + 11)
        rot = Euler((R.uniform(-tilt, tilt), R.uniform(-tilt, tilt), R.uniform(0, TAU))).to_matrix()
        for v in tmp.verts:
            p = v.co + Vector((R.uniform(-jit, jit), R.uniform(-jit, jit), R.uniform(-jit, jit)))
            p = rot @ Vector((p.x * size[0], p.y * size[1], p.z * size[2]))
            v.co = Vector(c) + p
        self.take(tmp, m, sh, smooth)

    def stone(self, c, size, seed, m, sh=1.0, tilt=0.3, yaw=None, chip=0.22):
        """A broken ashlar block: a box with its arrises chamfered unevenly and a corner or two knocked off."""
        tmp = bmesh.new()
        R = random.Random(int(seed * 7919) + 23)
        hx, hy, hz = size[0] / 2, size[1] / 2, size[2] / 2
        b = min(hx, hy, hz) * 0.32
        rings = []
        for z, ins in ((-hz, b), (-hz + b, 0.0), (hz - b, 0.0), (hz, b)):
            rings.append([tmp.verts.new((x, y, z)) for x, y in (
                (-hx + ins, -hy + b), (-hx + b, -hy + ins), (hx - b, -hy + ins), (hx - ins, -hy + b),
                (hx - ins, hy - b), (hx - b, hy - ins), (-hx + b, hy - ins), (-hx + ins, hy - b))])
        for a, bb in zip(rings, rings[1:]):
            for i in range(8):
                tmp.faces.new([a[i], a[(i + 1) % 8], bb[(i + 1) % 8], bb[i]])
        tmp.faces.new(rings[-1])
        tmp.faces.new(list(reversed(rings[0])))
        rot = Euler((R.uniform(-tilt, tilt), R.uniform(-tilt, tilt), R.uniform(0, TAU) if yaw is None else yaw)).to_matrix()
        # knock a corner off: everything beyond a random plane is pressed back onto it
        cuts = []
        for _ in range(2):
            if R.random() < 0.75:
                n = Vector((R.choice((-1, 1)) * R.uniform(0.5, 1), R.choice((-1, 1)) * R.uniform(0.5, 1), R.uniform(0.2, 1))).normalized()
                cuts.append((n, n.dot(Vector((math.copysign(hx, n.x), math.copysign(hy, n.y), hz))) * (1 - chip * R.uniform(0.6, 1.4))))
        for v in tmp.verts:
            p = v.co + Vector((R.uniform(-1, 1), R.uniform(-1, 1), R.uniform(-1, 1))) * b * 0.25
            for n, dd in cuts:
                over = p.dot(n) - dd
                if over > 0:
                    p -= n * over
            v.co = Vector(c) + rot @ p
        self.take(tmp, m, sh, False)

    def lathe(self, c, prof, segs, m, sh=1.0, a0=0.0, a1=TAU, smooth=True, cap_top=False, cap_bot=False, sq=(1.0, 1.0)):
        """Rings round the vertical axis through (cx, cy). prof = [(r, z), ...] bottom to top for an outward face."""
        closed = abs((a1 - a0) - TAU) < 1e-6
        n = segs if closed else segs + 1

        def ring(r, z):
            if r < 1e-6:
                return [self.bm.verts.new((c[0], c[1], z))]
            return [self.bm.verts.new((c[0] + math.cos(a0 + (a1 - a0) * i / segs) * r * sq[0],
                                       c[1] + math.sin(a0 + (a1 - a0) * i / segs) * r * sq[1], z)) for i in range(n)]
        rings = [ring(r, z) for r, z in prof]
        for A, B in zip(rings, rings[1:]):
            for i in range(segs):
                j = (i + 1) % n
                if len(A) == 1 and len(B) == 1:
                    continue
                if len(B) == 1:
                    self._f([A[i], A[j], B[0]], m, sh, smooth)
                elif len(A) == 1:
                    self._f([A[0], B[j], B[i]], m, sh, smooth)
                else:
                    self._f([A[i], A[j], B[j], B[i]], m, sh, smooth)
        if cap_top:
            r, z = prof[-1]
            self._f(ring(r, z), m, sh, False)
        if cap_bot:
            r, z = prof[0]
            self._f(list(reversed(ring(r, z))), m, sh, False)

    def extrude(self, pts, vec, m, sh=1.0, smooth=False):
        """A closed prism: polygon pts swept by vec."""
        tmp = bmesh.new()
        a = [tmp.verts.new(Vector(p)) for p in pts]
        b = [tmp.verts.new(Vector(p) + Vector(vec)) for p in pts]
        tmp.faces.new(a)
        tmp.faces.new(list(reversed(b)))
        n = len(a)
        for i in range(n):
            tmp.faces.new([a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]])
        self.take(tmp, m, sh, smooth)

    def grid(self, fn, nu, nv, m, sh=1.0, hint=(0, 0, 1), smooth=False):
        """A patch: fn(s, t) -> point for s, t in 0..1. Verts are shared inside the patch."""
        vs = [[self.bm.verts.new(fn(i / nu, j / nv)) for j in range(nv + 1)] for i in range(nu + 1)]
        a, b, c2 = vs[0][0].co, vs[nu][0].co, vs[0][nv].co
        flip = (b - a).cross(c2 - a).dot(Vector(hint)) < 0
        for i in range(nu):
            for j in range(nv):
                q = [vs[i][j], vs[i + 1][j], vs[i + 1][j + 1], vs[i][j + 1]]
                if flip:
                    q.reverse()
                self._f(q, m, sh, smooth)

    # ---- things on a wall face
    def slab(self, surf, u0, u1, z0, z1, d, m, sh=1.0, back=0.2, bevel=0.0):
        """A block standing d proud of the face. bevel: its front arrises are chamfered by that much."""
        nu = surf.div(abs(u1 - u0))
        us = [lerp(u0, u1, i / nu) for i in range(nu + 1)]
        tmp = bmesh.new()
        b = min(bevel, (z1 - z0) * 0.3, abs(u1 - u0) * 0.3, d + back - 0.01) if bevel > 0 else 0.0
        if b > 0:
            uf = [lerp(u0 + b, u1 - b, i / nu) for i in range(nu + 1)]
            fr = [[tmp.verts.new(surf.P(uf[i], z, d)) for z in (z0 + b, z1 - b)] for i in range(nu + 1)]
            md = [[tmp.verts.new(surf.P(us[i], z, d - b)) for z in (z0, z1)] for i in range(nu + 1)]
        else:
            fr = [[tmp.verts.new(surf.P(us[i], z, d)) for z in (z0, z1)] for i in range(nu + 1)]
            md = fr
        bk = [[tmp.verts.new(surf.P(us[i], z, -back)) for z in (z0, z1)] for i in range(nu + 1)]
        for i in range(nu):
            tmp.faces.new([fr[i][0], fr[i + 1][0], fr[i + 1][1], fr[i][1]])
            if b > 0:
                tmp.faces.new([md[i][1], fr[i][1], fr[i + 1][1], md[i + 1][1]])
                tmp.faces.new([md[i][0], md[i + 1][0], fr[i + 1][0], fr[i][0]])
            tmp.faces.new([md[i][1], md[i + 1][1], bk[i + 1][1], bk[i][1]])
            tmp.faces.new([md[i][0], bk[i][0], bk[i + 1][0], md[i + 1][0]])
        if b > 0:
            tmp.faces.new([md[0][0], fr[0][0], fr[0][1], md[0][1]])
            tmp.faces.new([md[nu][0], md[nu][1], fr[nu][1], fr[nu][0]])
        tmp.faces.new([md[0][0], md[0][1], bk[0][1], bk[0][0]])
        tmp.faces.new([md[nu][0], bk[nu][0], bk[nu][1], md[nu][1]])
        self._out(tmp, surf.N((us[0] + us[1]) / 2))
        self.take(tmp, m, sh, recalc=False)

    @staticmethod
    def _out(tmp, n):
        """An open shell whose first face must look along n: every face is turned to agree with it."""
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        tmp.faces.ensure_lookup_table()
        f = tmp.faces[0]
        f.normal_update()
        if f.normal.dot(n) < 0:
            bmesh.ops.reverse_faces(tmp, faces=tmp.faces)

    def slab_poly(self, surf, pts, d, m, sh=1.0, back=0.2):
        """A proud block with an (u, z) polygon outline (narrow ones only on a drum)."""
        tmp = bmesh.new()
        a = [tmp.verts.new(surf.P(u, z, d)) for u, z in pts]
        b = [tmp.verts.new(surf.P(u, z, -back)) for u, z in pts]
        tmp.faces.new(a)
        n = len(a)
        for i in range(n):
            tmp.faces.new([a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]])
        self._out(tmp, surf.N(sum(p[0] for p in pts) / len(pts)))
        self.take(tmp, m, sh, recalc=False)

    def patch(self, surf, pts, d, m, sh=1.0):
        """A flat polygon (u, z) list, d proud."""
        u = sum(p[0] for p in pts) / len(pts)
        self.face([surf.P(pu, pz, d) for pu, pz in pts], m, sh, hint=surf.N(u))

    def fan(self, surf, cu, cz, ring, d, m, sh=1.0, dc=None):
        n = len(ring)
        for i in range(n):
            a, b = ring[i], ring[(i + 1) % n]
            self.face([surf.P(cu, cz, d if dc is None else dc), surf.P(a[0], a[1], d), surf.P(b[0], b[1], d)], m, sh,
                      hint=surf.N((cu + a[0] + b[0]) / 3))

    # ---- finish
    def obj(self, name, wet=0.0, streaks=(), lichen=0.5, ao=0.55, ao_dist=5.0, seed=1.0, splash=1.0, floor=0.0, weather=1.0,
            samples=14, age=1.0, drips=()):
        """-> mesh object, weathered and occluded. wet: height of the damp green band at the foot (walls in the moat);
        streaks: [(z, length, strength)] heights rain runs down from; lichen 0..1; splash: height of the ground dirt;
        floor: the ground for the occlusion (None: none); age: how grey and worn wood, plaster and roofs are."""
        ob = U.new_obj(name, self.bm, [M(n) for n in self.names])
        if weather:
            U.paint(ob, weathering(seed, wet=wet, streaks=streaks, lichen=lichen, splash=splash, age=age, drips=drips), mul=True)
        if ao:
            U.ao([ob], strength=ao, dist=ao_dist, samples=samples, floor=floor, seed=int(seed) + 3)
        if self.cards is not None:
            import env_trees as T
            lob = self.cards.obj(name + '_cards', [M(IVY)])
            ob = U.join([ob, lob], name)
            T.apply_nrm(ob)
        U.clamp_colors(ob)
        return ob


# ------------------------------------------------------------------------------------------------ weathering

def weathering(seed, wet=0.0, streaks=(), lichen=0.5, splash=1.0, age=1.0, drips=()):
    """The paint every model gets on top of its own tones, by material family. Object space: z up, the ground at 0."""
    def col_noise(x, y, f, s):
        return fbm((x * f, y * f, s), 2, seed + s)

    def fn(co, n, mn, poly):
        x, y, z = co.x, co.y, co.z
        vert = 1.0 - abs(n.z)
        if mn.startswith(('window', 'gold', 'metal', 'leaf_card', 'lily', 'petal', 'reed', 'goods')):
            if mn.startswith('metal'):
                l = 0.9 + 0.16 * fbm(co * 0.9, 2, seed + 4)          # rust blooms
                r = smoothstep(0.1, 0.6, fbm(co * 0.7, 2, seed + 6))
                return (l * (1 + 0.16 * r), l * (1 - 0.02 * r), l * (1 - 0.16 * r))
            return (1.0, 1.0, 1.0)
        if mn.startswith(('stone', 'brick', 'crack')):
            if mn == 'crack':
                return (1.0, 1.0, 1.0)
            w = fbm((x * 0.07, y * 0.07, z * 0.09), 2, seed + 2)
            l = 1.0 + 0.05 * fbm(co * 0.33, 2, seed + 1)
            c = [l * (1 + 0.05 * w), l, l * (1 - 0.07 * w)]
            # rain: everything upright is a little streaked; under a ledge the water runs in dark tongues
            l2 = 1.0 + 0.07 * vert * fbm((x * 0.8, y * 0.8, z * 0.1), 2, seed + 8)
            run = 0.0
            cn = col_noise(x, y, 0.5, 7.3)
            for zt, ln, kk in streaks:
                if z < zt + 0.2:
                    run = max(run, kk * smoothstep(-0.25, 0.3, cn + 0.12 * kk) * clamp(1 - (zt - z) / ln) ** 0.8)
            for dx, dy, dz, ln, wd, kk in drips:      # a spout or a sill: one dark tongue under it
                if z < dz + 0.3:
                    run = max(run, kk * math.exp(-((x - dx) ** 2 + (y - dy) ** 2) / (wd * wd)) * clamp(1 - (dz - z) / ln) ** 0.7)
            run *= vert
            l2 *= 1 - 0.3 * run
            c = [c[0] * l2, c[1] * l2 * (1 + 0.02 * run), c[2] * l2 * (1 + 0.03 * run)]
            # lichen: pale grey-yellow blooms above the damp, ochre on what faces the sky
            if lichen:
                li = smoothstep(0.12, 0.5, fbm(co * 0.17, 3, seed + 12)) * smoothstep(wet * 0.8, wet + 5.0, z) * lichen
                li *= lerp(0.55, 1.0, clamp(n.z + 0.4))
                if li > 0:
                    k = li * 0.42
                    c = [lerp(c[0], 1.04, k), lerp(c[1], 1.02, k), lerp(c[2], 0.8, k)]
                if n.z > 0.5:
                    o = smoothstep(0.35, 0.6, fbm(co * 0.6, 2, seed + 13)) * lichen * 0.5
                    c = [c[0] * (1 + 0.05 * o), c[1] * (1 - 0.02 * o), c[2] * (1 - 0.3 * o)]
            if wet:      # the foot in the moat: dark, green with algae, a ragged tide line
                edge = wet * (0.72 + 0.5 * col_noise(x, y, 0.22, 3.0))
                t = smoothstep(edge, edge * 0.25, z)
                tide = smoothstep(edge + 1.2, edge, z) * 0.25
                t = clamp(t + tide)
                c = [c[0] * lerp(1, 0.5, t), c[1] * lerp(1, 0.68, t), c[2] * lerp(1, 0.42, t)]
            elif splash:
                t = smoothstep(splash * (1.0 + 0.6 * col_noise(x, y, 0.4, 5.0)), 0.0, z)
                c = [c[0] * lerp(1, 0.7, t), c[1] * lerp(1, 0.72, t), c[2] * lerp(1, 0.6, t)]
            if n.z > 0.6:
                c = [v * 1.05 for v in c]
            return c
        if mn.startswith(('wood', 'splinter')):
            l = 1.0 + 0.09 * fbm((x * 0.9, y * 0.9, z * 0.16), 2, seed + 3)
            g = age * (0.25 + 0.3 * clamp(n.z) + 0.2 * smoothstep(-0.2, 0.5, fbm(co * 0.3, 2, seed + 9)))     # silvered by the weather
            c = [l * lerp(1, 0.93, g), l * lerp(1, 0.97, g), l * lerp(1, 1.06, g)]
            if splash:
                t = smoothstep(splash * 1.4, 0.0, z) * (0.6 if not wet else 1.0)
                c = [c[0] * lerp(1, 0.66, t), c[1] * lerp(1, 0.72, t), c[2] * lerp(1, 0.62, t)]
            if wet:
                t = smoothstep(wet, 0.0, z)
                c = [c[0] * lerp(1, 0.55, t), c[1] * lerp(1, 0.72, t), c[2] * lerp(1, 0.5, t)]
            return c
        if mn.startswith('plaster'):
            l = 1.0 + 0.06 * fbm(co * 0.3, 2, seed + 3)
            st = smoothstep(0.0, 0.5, fbm((x * 0.7, y * 0.7, z * 0.08), 2, seed + 8)) * vert       # drips from the eaves
            l *= 1 - 0.16 * st * age
            c = [l, l * 0.99, l * 0.95]
            d = smoothstep(0.25, 0.6, fbm(co * 0.22, 2, seed + 15)) * 0.2 * age                      # old damp, ochre
            c = [c[0] * (1 - d * 0.4), c[1] * (1 - d * 0.55), c[2] * (1 - d)]
            if splash:
                t = smoothstep(splash * (1.6 + col_noise(x, y, 0.5, 5.0)), 0.2, z)
                c = [c[0] * lerp(1, 0.66, t), c[1] * lerp(1, 0.7, t), c[2] * lerp(1, 0.56, t)]
            return c
        if mn.startswith('roof'):
            l = 1.0 + 0.06 * fbm(co * 0.4, 2, seed + 3)
            c = [l, l, l]
            g = smoothstep(0.18, 0.55, fbm(co * 0.24, 3, seed + 12)) * lichen * age
            if g > 0:        # lichen and moss on old roofs
                if mn == 'roof_slate':
                    c = [lerp(c[0], 1.35, g * 0.35), lerp(c[1], 1.38, g * 0.35), lerp(c[2], 1.05, g * 0.35)]
                else:
                    c = [c[0] * (1 - 0.12 * g), c[1] * (1 + 0.04 * g), c[2] * (1 - 0.3 * g)]
            return c
        if mn.startswith('thatch'):
            l = 1.0 + 0.1 * fbm((x * 0.5, y * 0.9, z * 0.9), 2, seed + 3)
            g = age * smoothstep(-0.3, 0.5, fbm(co * 0.2, 2, seed + 9)) * 0.5                        # weathered grey, moss low down
            c = [l * lerp(1, 0.84, g), l * lerp(1, 0.86, g), l * lerp(1, 0.9, g)]
            return c
        if mn.startswith('moss'):
            l = 0.8 + 0.26 * fbm(co * 0.9, 2, seed + 5) + 0.22 * clamp(n.z)
            return (l * 1.04, l, l * 0.8)
        if mn.startswith('cloth'):
            l = 1.0 + 0.07 * fbm(co * 0.6, 2, seed + 5)
            f = 0.12 * age * clamp(n.z)       # sun-faded on top
            return (lerp(l, 1.12, f), lerp(l, 1.1, f), lerp(l, 1.05, f))
        if mn.startswith(('char', 'ash')):
            l = 1.0 + 0.2 * fbm(co * 0.8, 2, seed + 5)
            return (l, l, l)
        return (1.0, 1.0, 1.0)
    return fn


# ------------------------------------------------------------------------------------------------ masonry

STONE_MIX = (('stone', 0.7), ('stone_light', 0.17), ('stone_dark', 0.13))
RUBBLE_MIX = (('stone', 0.6), ('stone_light', 0.15), ('stone_dark', 0.25))
BRICK_MIX = (('brick', 1.0),)


def _pick(R, mix):
    x = R.random()
    for m, w in mix:
        x -= w
        if x <= 0:
            return m
    return mix[0][0]


def _sub(spans, a, b):
    out = []
    for s0, s1 in spans:
        if b <= s0 or a >= s1:
            out.append((s0, s1))
            continue
        if a > s0:
            out.append((s0, a))
        if b < s1:
            out.append((b, s1))
    return out


def ashlar(k, surf, u0, u1, z0, z1, seed, course=(1.9, 2.4), bw=(3.0, 5.2), relief=(0.04, 0.22), joint=0.1, groove=0.2,
           holes=(), cut=None, skip=None, mix=STONE_MIX, tone=(0.86, 1.06), missing=0, chip=0.14, col=2.3, bottoms=False,
           back=None, pushed=None, ends=(True, True), rows=None):
    """A wall face laid stone by stone between u0..u1 and z0..z1. Each stone is a low block with bevelled joints, its
    own tone, material and depth; some have a broken arris, `missing` of them are gone (a dark pocket).
    holes: [(ua, ub, za, zb)] openings (whole courses that overlap them are cut back to the opening's sides);
    cut(za, zb) -> (ua, ub) or None: an interval to leave out of that course (an arch);
    skip(u, z) -> True: leave that stone out (a hole knocked in the face);
    pushed(u, z) -> extra depth for that stone (stones started out of the face round a crack).
    Returns the stones laid: [(ua, ub, za, zb, d)]."""
    R = random.Random(int(seed * 131) + 7)
    zs = [z0]
    if rows:
        zs = list(rows)
    else:
        while zs[-1] < z1 - 1e-6:
            h = R.uniform(*course)
            if z1 - (zs[-1] + h) < course[0] * 0.62:
                h = z1 - zs[-1]
            zs.append(min(z1, zs[-1] + h))
    cells = []
    for r in range(len(zs) - 1):
        za, zb = zs[r], zs[r + 1]
        spans = [(u0, u1)]
        for ha, hb, hza, hzb in holes:
            if hza < zb - 0.05 and hzb > za + 0.05:
                spans = _sub(spans, ha, hb)
        if cut:
            c = cut(za, zb)
            if c:
                for ca, cb in (c if isinstance(c, list) else [c]):
                    spans = _sub(spans, ca, cb)
        for sa, sb in spans:
            if sb - sa < 0.25:
                continue
            u = sa
            first = True
            while u < sb - 1e-6:
                w = R.uniform(*bw) * (R.uniform(0.4, 0.85) if first else 1.0)
                first = False
                if sb - (u + w) < bw[0] * 0.5:
                    w = sb - u
                cells.append((u, u + w, za, zb))
                u += w
    gone = set()
    if missing:
        inner = [i for i, (ua, ub, za, zb) in enumerate(cells) if ua > u0 + 1 and ub < u1 - 1 and za > z0 + 0.5 and zb < z1 - 0.5 and ub - ua < 3.9]
        R2 = random.Random(int(seed * 17) + 3)
        R2.shuffle(inner)
        gone = set(inner[:missing])
    laid = []
    dmax = relief[1]
    for i, (ua, ub, za, zb) in enumerate(cells):
        um, zm = (ua + ub) / 2, (za + zb) / 2
        if skip and skip(um, zm):
            continue
        t = R.uniform(*tone)
        wm = R.uniform(-1, 1)
        m = _pick(R, mix)
        d = R.uniform(*relief) if R.random() > 0.08 else relief[1] * R.uniform(1.2, 1.8)
        chipc = R.random() < chip
        cside = R.choice((0, 1))
        if i in gone:      # a stone has fallen out: a dark pocket
            j = joint
            dd = -0.7
            q = [(ua + j, za + j), (ub - j, za + j), (ub - j, zb - j), (ua + j, zb - j)]
            k.face([surf.P(a, b, dd) for a, b in q], 'stone_dark', 0.5, hint=surf.N(um))
            for a, b in zip(q, q[1:] + q[:1]):
                k.face([surf.P(a[0], a[1], -groove), surf.P(b[0], b[1], -groove), surf.P(b[0], b[1], dd), surf.P(a[0], a[1], dd)],
                       'stone_dark', 0.62, hint=surf.P(um, zm, 0) - surf.P((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0) + surf.N(um) * 0.3)
            continue
        if pushed:
            d += pushed(um, zm)
        d = min(d, 0.4)
        dmax = max(dmax, d)
        laid.append((ua, ub, za, zb, d))
        j = min(joint, (zb - za) * 0.2, (ub - ua) * 0.2)
        nc = max(1, int(round((ub - ua) / col)), surf.div(ub - ua))
        c3 = warm(t, wm)
        cs = tuple(v * 0.86 for v in c3)

        def fp(iu, top, ua=ua, ub=ub, za=za, zb=zb, j=j, d=d, nc=nc, chipc=chipc, cside=cside):
            u = lerp(ua + j, ub - j, iu / nc)
            z = zb - j if top else za + j
            dd = d
            if chipc and top and ((cside == 0 and iu == 0) or (cside == 1 and iu == nc)):
                u += (0.55 if cside == 0 else -0.55) * min(1.0, (ub - ua) / 3)
                z -= 0.42
                dd = d - groove * 0.9
            return surf.P(u, z, dd)

        def bp(iu, top, ua=ua, ub=ub, za=za, zb=zb, nc=nc):
            return surf.P(lerp(ua, ub, iu / nc), zb if top else za, -groove)
        for c in range(nc):
            uu = lerp(ua, ub, (c + 0.5) / nc)
            k.face([fp(c, 0), fp(c + 1, 0), fp(c + 1, 1), fp(c, 1)], m, c3, hint=surf.N(uu))
            k.face([fp(c, 1), fp(c + 1, 1), bp(c + 1, 1), bp(c, 1)], m, cs, hint=UP + surf.N(uu) * 0.3)
            if bottoms:
                k.face([fp(c, 0), fp(c + 1, 0), bp(c + 1, 0), bp(c, 0)], m, cs, hint=-UP + surf.N(uu) * 0.3)
        tl, tr = surf.T(ua), surf.T(ub)
        k.face([fp(0, 0), fp(0, 1), bp(0, 1), bp(0, 0)], m, cs, hint=-tl + surf.N(ua) * 0.3)
        k.face([fp(nc, 0), fp(nc, 1), bp(nc, 1), bp(nc, 0)], m, cs, hint=tr + surf.N(ub) * 0.3)
    if back:      # a wall behind the stones (a hollow building must not show daylight through an opening's edge)
        backing(k, surf, u0, u1, z0, z1, holes, back, -groove - 0.02)
    return laid


def backing(k, surf, u0, u1, z0, z1, holes, m, d, tone=0.7):
    """A plain wall between u0..u1 and z0..z1 with the openings left out of it."""
    xs = sorted(set([u0, u1] + [v for hh in holes for v in hh[:2] if u0 < v < u1]))
    zz = sorted(set([z0, z1] + [v for hh in holes for v in hh[2:] if z0 < v < z1]))
    for xa, xb in zip(xs, xs[1:]):
        for za, zb in zip(zz, zz[1:]):
            um, zm = (xa + xb) / 2, (za + zb) / 2
            if any(ha < um < hb and hza < zm < hzb for ha, hb, hza, hzb in holes):
                continue
            nb = surf.div(xb - xa)
            for i in range(nb):
                a, b = lerp(xa, xb, i / nb), lerp(xa, xb, (i + 1) / nb)
                k.face([surf.P(a, za, d), surf.P(b, za, d), surf.P(b, zb, d), surf.P(a, zb, d)], m, tone, hint=surf.N((a + b) / 2))


def arch_cut(cu, r, zs, pad=0.0):
    """cut() for ashlar: a round-headed opening centred on cu, radius r, springing at zs."""
    def cut(za, zb):
        if za >= zs + r + pad:
            return None
        w = r + pad if za <= zs else math.sqrt(max(0.0, (r + pad) ** 2 - (za - zs) ** 2))
        return (cu - w, cu + w) if w > 0.05 else None
    return cut


def voussoirs(k, surf, cu, r, zs, n, depth, d=0.5, key=0.7, m='stone_light', seed=1, a0=0.0, a1=math.pi, tone=(0.92, 1.08)):
    """The ring of wedge stones round an arch."""
    R = random.Random(seed)
    for i in range(n):
        b0, b1 = lerp(a0, a1, i / n), lerp(a0, a1, (i + 1) / n)
        ro = r + depth + (key if i == n // 2 and n % 2 else 0.0)
        g = 0.035
        k.slab_poly(surf, [(cu + math.cos(b0 + g) * r, zs + math.sin(b0 + g) * r), (cu + math.cos(b0 + g) * ro, zs + math.sin(b0 + g) * ro),
                           (cu + math.cos(b1 - g) * ro, zs + math.sin(b1 - g) * ro), (cu + math.cos(b1 - g) * r, zs + math.sin(b1 - g) * r)],
                    d * R.uniform(0.85, 1.15), m, warm(R.uniform(*tone), R.uniform(-1, 1)))


def crack(k, surf, u, zt, ln, seed, w=0.5, d=0.3, zmin=1.0, step=2.1):
    """A crack running down the joints: a dark stepped line, wider where it starts."""
    R = random.Random(int(seed * 977) + 5)
    pts = [(u, zt)]
    z = zt
    while z > max(zmin, zt - ln) + 0.3:
        dz = min(step * R.uniform(0.8, 1.2), z - max(zmin, zt - ln))
        z -= dz
        pts.append((u, z))                       # down a joint
        if R.random() < 0.6:
            u += R.choice((-1, 1)) * R.uniform(0.5, 1.7)
            pts.append((u, z))                   # along a bed
    n = len(pts) - 1
    for i in range(n):
        (ua, za), (ub, zb) = pts[i], pts[i + 1]
        wa = w * (1 - i / n) + 0.07
        wb = w * (1 - (i + 1) / n) + 0.07
        if abs(za - zb) > 1e-3:
            q = [(ua - wa / 2, za + 0.05), (ua + wa / 2, za + 0.05), (ub + wb / 2, zb - 0.05), (ub - wb / 2, zb - 0.05)]
        else:
            lo, hi = min(ua, ub), max(ua, ub)
            q = [(lo - wa / 2, za - wa * 0.45), (hi + wa / 2, za - wa * 0.45), (hi + wa / 2, za + wa * 0.45), (lo - wa / 2, za + wa * 0.45)]
        nu = surf.div(abs(q[1][0] - q[0][0]))
        for c in range(nu):
            a, b = c / nu, (c + 1) / nu
            qq = [(lerp(q[0][0], q[1][0], a), lerp(q[0][1], q[1][1], a)), (lerp(q[0][0], q[1][0], b), lerp(q[0][1], q[1][1], b)),
                  (lerp(q[3][0], q[2][0], b), lerp(q[3][1], q[2][1], b)), (lerp(q[3][0], q[2][0], a), lerp(q[3][1], q[2][1], a))]
            k.patch(surf, qq, d, 'crack', 1.0)
    return pts


def near_line(pts, reach=3.0, push=0.3, seed=0):
    """pushed() for ashlar: stones along a crack's line stand out of (or sink into) the face."""
    def fn(u, z):
        best = 1e9
        for (ua, za), (ub, zb) in zip(pts, pts[1:]):
            best = min(best, math.hypot(u - (ua + ub) / 2, z - (za + zb) / 2))
        if best > reach:
            return 0.0
        return push * (1 - best / reach) * (0.4 + hsh(seed, round(u * 3), round(z * 3)))
    return fn


# ------------------------------------------------------------------------------------------------ timber

def boards(k, surf, u0, u1, z0, z1, seed, bw=(0.9, 1.5), mix=(('wood', 0.7), ('wood_dark', 0.15), ('wood_light', 0.15)),
           tone=(0.84, 1.08), gap=0.07, relief=0.06, d=0.0, back='crack', vertical=True, rag=0.0, holes=()):
    """Planks side by side, each its own tone and a hair proud or shy of its neighbours, dark gaps between.
    vertical: boards stand (run up z); else they lie along u. rag: the top ends are uneven by that much."""
    R = random.Random(int(seed * 53) + 1)
    if back:
        nb = surf.div(u1 - u0)
        for i in range(nb):
            a, b = lerp(u0, u1, i / nb), lerp(u0, u1, (i + 1) / nb)
            k.patch(surf, [(a, z0), (b, z0), (b, z1), (a, z1)], d - 0.08, back, 0.8)
    lo, hi = (u0, u1) if vertical else (z0, z1)
    x = lo
    while x < hi - 1e-6:
        w = R.uniform(*bw)
        if hi - (x + w) < bw[0] * 0.6:
            w = hi - x
        a, b = x + gap / 2, x + w - gap / 2
        x += w
        t = warm(R.uniform(*tone), R.uniform(-1, 1))
        m = _pick(R, mix)
        dd = d + R.uniform(0, relief)
        if vertical:
            spans = [(z0, z1 - R.uniform(0, rag))]
            for ha, hb, hza, hzb in holes:
                if ha < b and hb > a:
                    spans = _sub(spans, hza, hzb)
            for s0, s1 in spans:
                if s1 - s0 > 0.1:
                    k.patch(surf, [(a, s0), (b, s0), (b, s1), (a, s1)], dd, m, t)
        else:
            spans = [(u0, u1)]
            for ha, hb, hza, hzb in holes:
                if hza < b and hzb > a:
                    spans = _sub(spans, ha, hb)
            for s0, s1 in spans:
                nu = surf.div(s1 - s0)
                for c in range(nu):
                    ca, cb = lerp(s0, s1, c / nu), lerp(s0, s1, (c + 1) / nu)
                    k.patch(surf, [(ca, a), (cb, a), (cb, b), (ca, b)], dd, m, t)


def strap(k, surf, u0, u1, z, h, d, studs=True, m='metal_dark', sh=0.95):
    """An iron band with nail heads."""
    k.slab(surf, u0, u1, z, z + h, d, m, sh, back=0.0)
    if studs:
        n = max(2, int((u1 - u0) / 1.6) + 1)
        for i in range(n):
            u = lerp(u0 + 0.35, u1 - 0.35, i / (n - 1))
            k.slab(surf, u - 0.16, u + 0.16, z + h / 2 - 0.16, z + h / 2 + 0.16, d + 0.14, m, sh * 1.25, back=0.0)


def plank_door(k, surf, u, w, h, seed, arch=0.0, d=0.12, frame=None, m_mix=(('wood_dark', 0.7), ('wood', 0.3)), hinges=2, ring=True):
    """An oak door of upright planks with iron strap hinges and a ring. arch: the head is a segment that much high."""
    R = random.Random(seed)
    n = max(3, int(round(w / 0.85)))
    for i in range(n):
        a, b = u - w / 2 + w * i / n + 0.03, u - w / 2 + w * (i + 1) / n - 0.03

        def top(x):
            return h + arch * (1 - ((x - u) / (w / 2)) ** 2) if arch else h
        k.patch(surf, [(a, 0.05), (b, 0.05), (b, top(b)), (a, top(a))], d + R.uniform(0, 0.05), _pick(R, m_mix),
                warm(R.uniform(0.82, 1.05), R.uniform(-1, 1)))
    k.patch(surf, [(u - w / 2, 0.0), (u + w / 2, 0.0), (u + w / 2, h + arch), (u - w / 2, h + arch)], d - 0.1, 'crack', 0.8)
    for i in range(hinges):
        z = h * (0.2 + 0.58 * i / max(1, hinges - 1))
        strap(k, surf, u - w / 2 + 0.1, u + w * 0.28, z, 0.34, d + 0.1)
    if ring:
        k.slab(surf, u + w * 0.3, u + w * 0.3 + 0.36, h * 0.46, h * 0.46 + 0.5, d + 0.22, 'metal_dark', 1.2, back=0.0)


# ------------------------------------------------------------------------------------------------ roofs

def slope(k, O, ux, us, W, L, m, seed, cw=1.3, ex=1.25, lift=0.14, tone=(0.82, 1.08), tint=0.5, rag=0.1, miss=0.0,
          slip=0.03, under=True, hang=0.25, coarse=False, warp=None, alt=None):
    """A roof slope laid in courses: O = its lower left corner (on the eave), ux along the eave, us up the slope,
    W x L its size. Each slate / shingle is one quad lying on the one below, its lower edge lifted. coarse: one piece
    per course (a slope the camera never sees). alt = (material, share): some pieces in a second material."""
    R = random.Random(int(seed * 71) + 9)
    O, ux, us = Vector(O), Vector(ux).normalized(), Vector(us).normalized()
    nn = ux.cross(us).normalized()
    if nn.z < 0:
        nn = -nn
    n = max(1, int(round(L / ex)))
    ex = L / n
    mark = k.mark()
    for r in range(n):
        s0, s1 = r * ex, (r + 1) * ex + (ex * 0.12 if r < n - 1 else 0.0)
        x = -R.uniform(0.15, 0.85) * cw if not coarse else 0.0
        while x < W - 1e-6:
            w = W if coarse else cw * R.uniform(0.82, 1.2)
            xa, xb = max(0.0, x), min(W, x + w)
            x += w
            if xb - xa < 0.12:
                continue
            if miss and R.random() < miss and 0 < r < n - 1:
                continue
            t = R.uniform(*tone)
            wm = R.uniform(-1, 1) * tint
            lo = s0 - (hang if r == 0 else 0.0) - R.uniform(0, rag) + (R.uniform(0.15, 0.5) if R.random() < slip else 0.0)
            lf = lift * R.uniform(0.8, 1.25)
            mm = alt[0] if alt and R.random() < alt[1] else m
            c = warm(t, wm)
            k.face([O + ux * xa + us * lo + nn * lf, O + ux * xb + us * lo + nn * lf, O + ux * xb + us * s1 + nn * 0.02, O + ux * xa + us * s1 + nn * 0.02],
                   mm, [tuple(v * 0.9 for v in c), tuple(v * 0.9 for v in c), c, c], hint=nn)
    if under:
        k.face([O - us * hang * 0.6 - nn * 0.05, O + ux * W - us * hang * 0.6 - nn * 0.05, O + ux * W + us * L - nn * 0.05, O + us * L - nn * 0.05], m, 0.5, hint=nn)
    if warp:
        for v in k.since(mark):
            v.co = warp(v.co)
    return nn


def cone(k, c, r0, z0, r1, z1, m, seed, around=14, ex=1.3, lift=0.14, tone=(0.82, 1.08), tint=0.5, tip=None, a0=0.0, hang=0.2):
    """Slates round a cone (or a frustum): r0 at z0 (the eave) to r1 at z1. tip: close it to a point at that height."""
    R = random.Random(int(seed * 71) + 9)
    L = math.hypot(r0 - r1, z1 - z0)
    n = max(2, int(round(L / ex)))
    cx, cy = c[0], c[1]
    sn, cs = (z1 - z0) / L, (r0 - r1) / L          # the outward normal's (radial, z) = (sn, cs)

    def P(a, s, off):
        r = lerp(r0, r1, s) + sn * off
        return Vector((cx + math.cos(a) * r, cy + math.sin(a) * r, lerp(z0, z1, s) + cs * off))
    for r in range(n):
        s0, s1 = r / n, (r + 1) / n + (0.12 / n if r < n - 1 else 0.0)
        rr = lerp(r0, r1, (s0 + s1) / 2)
        cnt = max(5, int(round(around * (0.35 + 0.65 * rr / r0))))
        ph = R.uniform(0, TAU) if a0 is None else a0 + (r % 2) * math.pi / cnt
        for i in range(cnt):
            aa, ab = ph + i / cnt * TAU, ph + (i + 1) / cnt * TAU
            t = R.uniform(*tone)
            cc = warm(t, R.uniform(-1, 1) * tint)
            lo = s0 - (hang / L if r == 0 else 0.0) - R.uniform(0, 0.08) / L
            lf = lift * R.uniform(0.8, 1.25)
            am = (aa + ab) / 2
            k.face([P(aa, lo, lf), P(ab, lo, lf), P(ab, s1, 0.02), P(aa, s1, 0.02)], m,
                   [tuple(v * 0.9 for v in cc), tuple(v * 0.9 for v in cc), cc, cc], hint=(math.cos(am) * sn, math.sin(am) * sn, cs))
    k.lathe(c, [(r0 - 0.05, z0 - 0.05), (r1 - 0.05, z1 - 0.05)], max(8, around // 2 * 2), m, 0.5, smooth=True)
    if tip is not None:
        k.lathe(c, [(r1 + 0.1, z1 - 0.1), (r1 * 0.45, lerp(z1, tip, 0.55)), (0.0, tip)], 8, m, lambda p, nn: warm(0.95, 0.2), smooth=True)


def thatch(k, W, D, eave, ridge, ov, gx, seed, tiers=3, sag=0.6, bulge=1.0, thick=0.9, step=0.4, rag=0.5, nx=None, m='thatch',
           cx=0.0, cy=0.0, ridge_m='thatch_dark', ligger='wood_dark'):
    """A thatched roof, ridge along X over a W x D box: thick straw in overlapping coats with ragged lower edges, the
    eave cut square (its straw ends show), a rolled ridge held down by hazel rods."""
    R = random.Random(int(seed * 37) + 5)
    hw = D / 2 + ov
    x0, x1 = cx - W / 2 - gx, cx + W / 2 + gx
    nx = nx or max(6, int(round((x1 - x0) / 1.7)))
    xs = [lerp(x0, x1, i / nx) for i in range(nx + 1)]

    def dip(x):
        t = (x - x0) / (x1 - x0)
        return sag * (1 - (2 * t - 1) ** 2)

    def P(side, s, x, off):
        z = lerp(eave, ridge, s) + bulge * math.sin(clamp(s) * math.pi) - dip(x) * clamp(s)
        nrm = Vector((0, side * (ridge - eave), hw)).normalized()
        return Vector((x, cy + side * hw * (1 - s), z)) + nrm * off
    slope_len = math.hypot(hw, ridge - eave)
    for side in (-1, 1):
        sub = 3 if side < 0 else 1
        for t in range(tiers):
            s0, s1 = t / tiers, (t + 1) / tiers + (0.04 if t < tiers - 1 else 0.0)
            lows = [s0 - (rag * (hsh(seed, t, i, side) - 0.3)) / slope_len for i in range(nx + 1)]
            tones = [0.86 + 0.2 * hsh(seed + 3, t, i, side) for i in range(nx + 1)]
            rowsv = []
            for j in range(sub + 1):
                f = j / sub
                off = lerp(step if t else step * 0.6, 0.03 if t < tiers - 1 else step * 0.3, f)
                rowsv.append([k.bm.verts.new(P(side, lerp(lows[i], s1, f), xs[i], off)) for i in range(nx + 1)])
            for j in range(sub):
                for i in range(nx):
                    q = [rowsv[j][i], rowsv[j][i + 1], rowsv[j + 1][i + 1], rowsv[j + 1][i]]
                    if side > 0:
                        q.reverse()
                    f = k._f(q, m, 1.0, True)
                    if f:
                        for lp in f.loops:
                            vi = min(range(nx + 1), key=lambda ii: abs(xs[ii] - lp.vert.co.x))
                            low = lp.vert in rowsv[0]
                            tt = tones[vi] * (0.8 if low and j == 0 else 1.0) * (1.0 + 0.05 * j)
                            lp[k.col] = (tt * 1.02, tt, tt * 0.95, 1.0)
            # the cut edge of this coat (the eave's is thick, and darker: straw ends in shadow)
            th = thick if t == 0 else step * 0.9
            for i in range(nx):
                a, b = P(side, lows[i], xs[i], step if t else step * 0.6), P(side, lows[i + 1], xs[i + 1], step if t else step * 0.6)
                a2, b2 = a - UP * th + Vector((0, -side * 0.12 * th, 0)), b - UP * th + Vector((0, -side * 0.12 * th, 0))
                k.face([a, b, b2, a2], ridge_m if t == 0 else m, 0.74 + 0.16 * hsh(seed, i, t), hint=(0, side, -0.25))
            if t == 0:
                for i in range(nx):
                    a = P(side, lows[i], xs[i], step * 0.6) - UP * thick
                    b = P(side, lows[i + 1], xs[i + 1], step * 0.6) - UP * thick
                    k.face([a, b, Vector((b.x, cy + side * (D / 2 - 0.2), b.z + 0.25)), Vector((a.x, cy + side * (D / 2 - 0.2), a.z + 0.25))],
                           ridge_m, 0.5, hint=(0, 0, -1))
    # the gable ends: the thickness of the thatch, cut on the rake
    for xe, hx in ((x0, -1), (x1, 1)):
        prof_o = [P(-1, s, xe, step * 0.6 if s < 0.34 else step) for s in (0, 0.33, 0.67, 1)] + [P(1, s, xe, step) for s in (0.67, 0.33, 0)]
        prof_i = [p - UP * thick * 0.9 for p in prof_o]
        for i in range(len(prof_o) - 1):
            k.face([prof_o[i], prof_o[i + 1], prof_i[i + 1], prof_i[i]], ridge_m, 0.78, hint=(hx, 0, 0))
    # the ridge: a roll of straw, block-cut along its lower edges, pinned with two liggers a side
    rr = 1.25
    for i in range(nx):
        xa, xb = xs[i] - (0.3 if i == 0 else 0), xs[i + 1] + (0.3 if i == nx - 1 else 0)
        za, zb = ridge - dip(xs[i]) + step * 0.5, ridge - dip(xs[i + 1]) + step * 0.5
        prof = ((-rr * 1.5, -rr * 0.95), (-rr * 0.8, -0.05), (0.0, rr * 0.32), (rr * 0.8, -0.05), (rr * 1.5, -rr * 0.95))
        ra = [Vector((xa, cy + y, za + z + (0.22 if j in (0, 4) and i % 2 else 0.0))) for j, (y, z) in enumerate(prof)]
        rb = [Vector((xb, cy + y, zb + z + (0.22 if j in (0, 4) and i % 2 else 0.0))) for j, (y, z) in enumerate(prof)]
        for j in range(4):
            tt = 0.9 + 0.14 * hsh(seed, i, j)
            k.face([ra[j], rb[j], rb[j + 1], ra[j + 1]], ridge_m, (tt * 1.03, tt, tt * 0.94), hint=(0, prof[j][0] + prof[j + 1][0], 1.2), smooth=False)
        if i == 0:
            k.face(ra, ridge_m, 0.7, hint=(-1, 0, 0))
        if i == nx - 1:
            k.face(rb, ridge_m, 0.7, hint=(1, 0, 0))
    if ligger:
        for side in (-1, 1):
            for yy, zz in ((rr * 0.55, 0.08), (rr * 1.25, -rr * 0.62)):
                pts = [Vector((x, cy + side * yy, ridge - dip(x) + step * 0.5 + zz + 0.12)) for x in xs]
                pts[0].x -= 0.2
                pts[-1].x += 0.2
                k.rod(pts, 0.09, ligger, 0.9, segs=3, cap=False)
    return P


def gable_slopes(k, W, D, eave, ridge, ov, gx, m, seed, cw=1.3, ex=1.25, lift=0.14, sag=0.0, cx=0.0, cy=0.0, both=False, tone=(0.82, 1.08),
                 tint=0.5, rag=0.1, miss=0.0, slip=0.03, alt=None):
    """The two slopes of a gable roof (ridge along X over a W x D box, eaves overhanging by ov, gable ends by gx).
    The south slope is laid piece by piece; the north one, which the game's camera never sees, in plain courses
    (both: the north too)."""
    hw = D / 2 + ov
    L = math.hypot(hw, ridge - eave)
    x0, x1 = cx - W / 2 - gx, cx + W / 2 + gx

    def warp(p):
        if not sag:
            return p
        t = (p.x - x0) / (x1 - x0)
        s = clamp((p.z - eave) / (ridge - eave))
        return Vector((p.x, p.y, p.z - sag * (1 - (2 * t - 1) ** 2) * s))
    kw = dict(cw=cw, ex=ex, lift=lift, tone=tone, tint=tint, rag=rag, miss=miss, slip=slip, warp=warp, alt=alt)
    slope(k, (x0, cy - hw, eave), (1, 0, 0), (0, hw, ridge - eave), x1 - x0, L, m, seed, **kw)
    slope(k, (x1, cy + hw, eave), (-1, 0, 0), (0, -hw, ridge - eave), x1 - x0, L, m, seed + 1, coarse=not both, **kw)
    return warp


def ridge_caps(k, x0, x1, y, z, m, seed, n=None, r=0.55, sag=0.0, tone=(0.86, 1.06)):
    """A row of ridge tiles (short saddles) along X."""
    R = random.Random(seed)
    n = n or max(3, int(round((x1 - x0) / 1.9)))
    for i in range(n):
        xa, xb = lerp(x0, x1, i / n) + 0.04, lerp(x0, x1, (i + 1) / n) - 0.04
        za = z - sag * (1 - (2 * (i + 0.5) / n - 1) ** 2)
        t = warm(R.uniform(*tone), R.uniform(-1, 1) * 0.5)
        prof = ((-r * 1.25, -r * 0.9), (-r * 0.55, r * 0.15), (r * 0.55, r * 0.15), (r * 1.25, -r * 0.9))
        a = [Vector((xa, y + py, za + pz)) for py, pz in prof]
        b = [Vector((xb, y + py, za + pz + 0.06)) for py, pz in prof]
        for j in range(3):
            k.face([a[j], b[j], b[j + 1], a[j + 1]], m, t, hint=(0, prof[j][0] + prof[j + 1][0], 1.5))
        k.face(a, m, tuple(v * 0.7 for v in t), hint=(-1, 0, 0))
        k.face(b, m, tuple(v * 0.7 for v in t), hint=(1, 0, 0))


def chimney(k, cx, y0, y1, z0, z1, seed, w=3.2, pots=1, mix=RUBBLE_MIX, pot_m='roof_tile'):
    """A stone stack laid in small courses, a weathered cap, clay pots."""
    hw = w / 2
    for surf, a, b in ((south(y0), cx - hw, cx + hw), (east(cx + hw), y0, y1), (Plane((cx - hw, 0, 0), (0, -1, 0), (-1, 0, 0)), -y1, -y0),
                       (Plane((0, y1, 0), (-1, 0, 0), (0, 1, 0)), -cx - hw, -cx + hw)):
        ashlar(k, surf, a, b, z0, z1, seed + a, course=(1.0, 1.4), bw=(1.2, 2.2), relief=(0.02, 0.1), joint=0.06, groove=0.12, mix=mix,
               chip=0.0, col=9, tone=(0.8, 1.04))
    k.box((cx - hw - 0.35, y0 - 0.35, z1), (cx + hw + 0.35, y1 + 0.35, z1 + 0.7), 'stone_light', 0.98, bevel=0.2)
    k.box((cx - hw + 0.2, y0 + 0.2, z1 + 0.7), (cx + hw - 0.2, y1 - 0.2, z1 + 0.72), 'crack', 0.7)
    for i in range(pots):
        px = cx + (i - (pots - 1) / 2) * 1.5
        py = (y0 + y1) / 2
        k.lathe((px, py), [(0.62, z1 + 0.7), (0.5, z1 + 1.7), (0.6, z1 + 1.85)], 6, pot_m, warm(0.95, 0.3), smooth=True)
        k.lathe((px, py), [(0.6, z1 + 1.85), (0.36, z1 + 1.85)], 6, 'crack', 0.6, smooth=False)


# ------------------------------------------------------------------------------------------------ openings

def slit(k, surf, u, z0, z1, w=0.9, depth=0.9, splay=0.55):
    """An arrow loop: a splayed recess into the wall, dark at the back, a dressed lintel and sill.
    Leave (u - w/2 - splay, u + w/2 + splay, z0, z1) out of the masonry."""
    a, b = u - w / 2, u + w / 2
    ao, bo = a - splay, b + splay
    k.patch(surf, [(a, z0), (b, z0), (b, z1), (a, z1)], -depth, 'crack', 0.9)
    k.face([surf.P(ao, z0, 0.02), surf.P(a, z0, -depth), surf.P(a, z1, -depth), surf.P(ao, z1, 0.02)], 'stone_dark', [0.92, 0.5, 0.5, 0.92], hint=surf.T(u) + surf.N(u) * 0.3)
    k.face([surf.P(bo, z0, 0.02), surf.P(b, z0, -depth), surf.P(b, z1, -depth), surf.P(bo, z1, 0.02)], 'stone_dark', [0.92, 0.5, 0.5, 0.92], hint=-surf.T(u) + surf.N(u) * 0.3)
    k.face([surf.P(ao, z0, 0.02), surf.P(bo, z0, 0.02), surf.P(b, z0, -depth), surf.P(a, z0, -depth)], 'stone', [1.0, 1.0, 0.6, 0.6], hint=UP)
    k.face([surf.P(ao, z1, 0.02), surf.P(bo, z1, 0.02), surf.P(b, z1, -depth), surf.P(a, z1, -depth)], 'stone_dark', 0.5, hint=-UP)
    k.slab(surf, ao - 0.5, bo + 0.5, z1, z1 + 1.0, 0.3, 'stone_light', 1.0, bevel=0.12)
    k.slab(surf, ao - 0.3, bo + 0.3, z0 - 0.75, z0, 0.36, 'stone_light', 0.97, bevel=0.12)
    return (ao, bo, z0 - 0.75, z1 + 1.0)


def window(k, surf, u, z, w, h, lit, frame='wood', depth=0.45, shutters=None, mullion=True, sill=True, lintel=True):
    """A small window set back in its reveal: leaded glass (lit or dark), a mullion and a transom, a sill, a lintel,
    board shutters folded back. Leave (u - w/2, u + w/2, z, z + h) out of what the wall is laid in."""
    a, b = u - w / 2, u + w / 2
    if depth <= 0:       # on a wall with no opening cut in it: the glass lies on the wall, a frame round it
        depth = -0.06
        for ja, jb in ((a - 0.3, a), (b, b + 0.3)):
            k.slab(surf, ja, jb, z, z + h, 0.22, frame, 0.92, back=0.0)
    k.patch(surf, [(a, z), (b, z), (b, z + h), (a, z + h)], -depth, 'window_lit' if lit else 'window_dark', 1.0)
    rv = 'crack'
    if depth > 0:
        k.face([surf.P(a, z, 0.02), surf.P(a, z, -depth), surf.P(a, z + h, -depth), surf.P(a, z + h, 0.02)], rv, 1.4, hint=surf.T(u))
        k.face([surf.P(b, z, 0.02), surf.P(b, z, -depth), surf.P(b, z + h, -depth), surf.P(b, z + h, 0.02)], rv, 1.4, hint=-surf.T(u))
        k.face([surf.P(a, z + h, 0.02), surf.P(b, z + h, 0.02), surf.P(b, z + h, -depth), surf.P(a, z + h, -depth)], rv, 1.0, hint=-UP)
    if mullion:
        k.slab(surf, u - 0.11, u + 0.11, z, z + h, -depth + 0.14, 'wood_dark', 0.8, back=0.0)
        k.slab(surf, a, b, z + h * 0.56, z + h * 0.56 + 0.2, -depth + 0.14, 'wood_dark', 0.8, back=0.0)
    if sill:
        k.slab(surf, a - 0.4, b + 0.4, z - 0.45, z, 0.4, frame, 1.0, back=max(0.0, depth), bevel=0.1)
    if lintel:
        k.slab(surf, a - 0.5, b + 0.5, z + h, z + h + 0.55, 0.26, frame, 0.95, bevel=0.08)
    if shutters:
        for sx in (-1, 1):
            c = u + sx * (w / 2 + 0.62)
            R = random.Random(int(u * 31 + z * 7 + sx))
            for i in range(2):
                sa = c - 0.56 + i * 0.56 + 0.02
                k.slab(surf, sa, sa + 0.52, z + 0.05, z + h - 0.05, 0.2 + 0.03 * i, shutters, R.uniform(0.82, 1.0), back=0.0)
            k.slab(surf, c - 0.56, c + 0.56, z + h * 0.72, z + h * 0.72 + 0.2, 0.28, 'metal_dark', 0.95, back=0.0)
            k.slab(surf, c - 0.56, c + 0.56, z + h * 0.2, z + h * 0.2 + 0.2, 0.28, 'metal_dark', 0.95, back=0.0)
    return (a, b, z, z + h)


# ------------------------------------------------------------------------------------------------ greenery

def moss_tufts(k, surf, u0, u1, seed, n=5, z=(0.3, 3.2), size=(1.6, 3.4), d=0.25):
    """Cushions of moss on a wall's foot."""
    R = random.Random(seed)
    for i in range(n):
        u = R.uniform(u0, u1)
        zz = R.uniform(*z)
        p = surf.P(u, zz, d)
        s = R.uniform(*size)
        tmp = bmesh.new()
        bmesh.ops.create_icosphere(tmp, subdivisions=2, radius=0.5)
        q = Vector((0, -1, 0)).rotation_difference(surf.N(u, zz)).to_matrix()
        for v in tmp.verts:
            dd = v.co.normalized()
            kk = 1 + 0.3 * n3(dd * 1.7 + Vector((i * 3.1, seed, 0)))
            v.co = p + q @ Vector((v.co.x * s * kk, v.co.y * 0.7 * kk, v.co.z * s * 0.6 * kk))
        k.take(tmp, 'moss', R.uniform(0.8, 1.1), smooth=True)


def ivy_leaves(k, pts, seed, size=(1.5, 2.3), out=(0, -1, 0), density=1.0, tone=(0.62, 1.0)):
    """Leaf cards along creeper stems (pts: [(point, how far out of the wall)]), tilted off the wall, shading as one mass."""
    import env_trees as T
    if k.cards is None:
        k.cards = T.Foliage()
    R = random.Random(seed)
    out = Vector(out).normalized()
    for p in pts:
        if R.random() > density:
            continue
        p = Vector(p)
        nrm = (out + Vector((R.uniform(-0.5, 0.5), 0, R.uniform(-0.1, 0.7)))).normalized()
        t = R.uniform(*tone)
        w = R.uniform(-0.2, 1.0)
        c = (t * (1.06 + 0.1 * w), t, t * (0.62 - 0.12 * w))       # (warm: these hang in the wall's blue shade)
        bent = (out * 0.75 + UP * 0.66).normalized()
        k.cards.card(p + out * R.uniform(0.15, 0.45), nrm, R.uniform(-0.8, 0.8) + math.pi, R.uniform(*size), 'BUSH',
                     lambda q, bent=bent: bent, lambda q, c=c: c, cup=0.12)


# ------------------------------------------------------------------------------------------------ the register

INFO = {}


def reg(ob, foot, note):
    """Notes an object's footprint (the rules' collider) and what it is, for the README."""
    INFO[ob.name] = (foot, note)
    return ob


def rbox(k, c0, th, r0, r1, ht, z0, z1, m, sh=1.0, **kw):
    """A box set radially about the vertical axis through c0: from radius r0 to r1 at angle th, ht to each side."""
    q = Matrix.Rotation(th, 3, 'Z')
    c = Vector((c0[0], c0[1], 0)) + q @ Vector(((r0 + r1) / 2, 0, 0))
    hr = (r1 - r0) / 2
    k.box(c + Vector((-hr, -ht, z0)), c + Vector((hr, ht, z1)), m, sh, rot=q, **kw)


def radial(c0, th, r):
    """The plane that faces outward at angle th, r from the axis through c0 (u runs counter-clockwise)."""
    o = Vector((c0[0] + math.cos(th) * r, c0[1] + math.sin(th) * r, 0))
    return Plane(o, (-math.sin(th), math.cos(th), 0), (math.cos(th), math.sin(th), 0))
