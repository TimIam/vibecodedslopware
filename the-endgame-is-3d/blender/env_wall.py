# Level 5 "THE CITY WALL": every static model and prop-state model -> assets/env_wall.glb (+ assets/README-wall.md).
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender/env_wall.py
#
# Procedural and seeded: a rebuild gives the same meshes. 1 m = 1 world px. World x -> +X, world y (south) -> -Y,
# up = +Z. A model's 2D front (south face) looks toward -Y. Origin = centre of the rules' footprint, on the ground.
# Object names are `<kind>[_<variant>][__<state>]` (SPEC-FULL "Asset contract"); see assets/README-wall.md.
# env_wall_stage.py imports build_all() from here for the preview renders.

import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector, Matrix, Euler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402
from common import fbm, lerp, clamp, smoothstep  # noqa: E402

TAU = math.tau
OUT = os.path.join(C.ASSETS, 'env_wall.glb')
README = os.path.join(C.ASSETS, 'README-wall.md')

# ------------------------------------------------------------------------------------------------ materials (roles)

PAL = {
    'stone': ('#bdb196', 0.95), 'stone_light': ('#ddd2b4', 0.95), 'stone_dark': ('#8d8672', 0.95),
    'crack': ('#3a322a', 1.0), 'moss': ('#7a9a45', 1.0), 'brick': ('#a9765c', 1.0),
    'wood': ('#8f6238', 0.9), 'wood_dark': ('#5c3c24', 0.9), 'wood_light': ('#b98d55', 0.9),
    'splinter': ('#e6d3a6', 0.9),
    'thatch': ('#d6b560', 1.0), 'thatch_dark': ('#a88844', 1.0), 'plaster': ('#eadcb9', 1.0),
    'roof_slate': ('#66728a', 0.9), 'roof_shingle': ('#a8603e', 0.9), 'roof_tile': ('#bd5c3c', 0.9),
    'metal_dark': ('#55565f', 0.5, 0.6), 'gold': ('#e8c050', 0.35, 0.8),
    'cloth_red': ('#b23a2c', 1.0), 'cloth_cream': ('#f4ecd2', 1.0), 'cloth_blue': ('#3f73a6', 1.0),
    'cloth_green': ('#5f9440', 1.0),
    'window_lit': ('#ffd878', 0.6, 0.0, '#ffc860', 1.2), 'window_dark': ('#3d4a5c', 0.6),
    'char': ('#2e2822', 1.0), 'ash': ('#7d756a', 1.0),
    'reed': ('#86a04a', 1.0), 'reed_head': ('#6a4e2c', 1.0), 'lily': ('#5f9a4c', 1.0),
    'petal_white': ('#fbf6ea', 1.0), 'goods_orange': ('#e0a040', 1.0), 'goods_green': ('#a8c050', 1.0),
    'goods_red': ('#c85a3a', 1.0),
}


def M(name):
    return C.mat(name, *PAL[name])


# ------------------------------------------------------------------------------------------------ surfaces

class Plane:
    """A wall face: P(u, z, d) = o + udir*u + up*z + n*d (d = how far it stands proud of the face)."""

    def __init__(self, o, udir, n):
        self.o, self.u, self.n = Vector(o), Vector(udir).normalized(), Vector(n).normalized()

    def P(self, u, z, d=0.0):
        return self.o + self.u * u + self.n * d + Vector((0, 0, z))

    def N(self, u, z=0.0):
        return self.n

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

    def div(self, w):
        return max(1, int(math.ceil(w / 2.2)))


def south(y):
    return Plane((0, y, 0), (1, 0, 0), (0, -1, 0))


def north(y):
    return Plane((0, y, 0), (-1, 0, 0), (0, 1, 0))


def east(x):
    return Plane((x, 0, 0), (0, 1, 0), (1, 0, 0))


def west(x):
    return Plane((x, 0, 0), (0, -1, 0), (-1, 0, 0))


# ------------------------------------------------------------------------------------------------ the kit

def rgb(sh):
    return sh if isinstance(sh, tuple) else (sh, sh, sh)


def hsh(*a):
    """0..1 from a few numbers (deterministic)."""
    v = 0.0
    for i, x in enumerate(a):
        v += math.sin(x * (12.9898 + i * 37.719) + i * 4.1) * 43758.5453
    return v - math.floor(v)


class K:
    """One model: a bmesh with per-corner shade colours and role materials picked by name."""

    def __init__(self):
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new('Color')
        self.names = []

    def mi(self, name):
        if name not in self.names:
            self.names.append(name)
        return self.names.index(name)

    def face(self, pts, m, sh=1.0, hint=None, smooth=False):
        """A new face on new verts. sh: number, (r, g, b) or fn(centre, normal). hint: flip to face this way."""
        pts = [Vector(p) for p in pts]
        if hint is not None and len(pts) >= 3:
            n = Vector((0, 0, 0))
            for i in range(len(pts)):       # Newell
                a, b = pts[i], pts[(i + 1) % len(pts)]
                n += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
            if n.dot(Vector(hint)) < 0:
                pts.reverse()
        return self._f([self.bm.verts.new(p) for p in pts], m, sh, smooth)

    def _f(self, verts, m, sh, smooth=False):
        try:
            f = self.bm.faces.new(verts)
        except ValueError:
            return None
        f.material_index = self.mi(m)
        f.smooth = smooth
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

    # ---- solids
    def box(self, lo, hi, m, sh=1.0, rot=None, taper=None, jit=0.0, seed=0.0, smooth=False):
        tmp = bmesh.new()
        bmesh.ops.create_cube(tmp, size=1.0)
        lo, hi = Vector(lo), Vector(hi)
        c, d = (lo + hi) / 2, hi - lo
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
        self.take(tmp, m, sh, smooth)

    def beam(self, a, b, w, h, m, sh=1.0, roll=0.0):
        """A box from point a to point b (centre line), w wide, h high."""
        a, b = Vector(a), Vector(b)
        d = b - a
        q = Vector((1, 0, 0)).rotation_difference(d.normalized()).to_matrix() @ Matrix.Rotation(roll, 3, 'X')
        L = d.length
        c = (a + b) / 2
        self.box(c - Vector((L / 2, w / 2, h / 2)), c + Vector((L / 2, w / 2, h / 2)), m, sh, rot=q)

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

    def lathe(self, c, prof, segs, m, sh=1.0, a0=0.0, a1=TAU, smooth=True, cap_top=False, cap_bot=False,
              sq=(1.0, 1.0)):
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
    def slab(self, surf, u0, u1, z0, z1, d, m, sh=1.0, back=0.2):
        """A block standing d proud of the face."""
        nu = surf.div(abs(u1 - u0))
        tmp = bmesh.new()
        fr = [[tmp.verts.new(surf.P(lerp(u0, u1, i / nu), z, d)) for z in (z0, z1)] for i in range(nu + 1)]
        bk = [[tmp.verts.new(surf.P(lerp(u0, u1, i / nu), z, -back)) for z in (z0, z1)] for i in range(nu + 1)]
        for i in range(nu):
            tmp.faces.new([fr[i][0], fr[i + 1][0], fr[i + 1][1], fr[i][1]])
            tmp.faces.new([bk[i][0], bk[i][1], bk[i + 1][1], bk[i + 1][0]])
            tmp.faces.new([fr[i][1], fr[i + 1][1], bk[i + 1][1], bk[i][1]])
            tmp.faces.new([fr[i][0], bk[i][0], bk[i + 1][0], fr[i + 1][0]])
        tmp.faces.new([fr[0][0], fr[0][1], bk[0][1], bk[0][0]])
        tmp.faces.new([fr[nu][0], bk[nu][0], bk[nu][1], fr[nu][1]])
        self.take(tmp, m, sh)

    def slab_poly(self, surf, pts, d, m, sh=1.0, back=0.2):
        """A proud block with an (u, z) polygon outline (narrow ones only on a drum)."""
        tmp = bmesh.new()
        a = [tmp.verts.new(surf.P(u, z, d)) for u, z in pts]
        b = [tmp.verts.new(surf.P(u, z, -back)) for u, z in pts]
        tmp.faces.new(a)
        tmp.faces.new(list(reversed(b)))
        n = len(a)
        for i in range(n):
            tmp.faces.new([a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]])
        self.take(tmp, m, sh)

    def patch(self, surf, pts, d, m, sh=1.0):
        """A flat decal polygon (u, z) list, d proud."""
        u = sum(p[0] for p in pts) / len(pts)
        self.face([surf.P(pu, pz, d) for pu, pz in pts], m, sh, hint=surf.N(u))

    def fan(self, surf, cu, cz, ring, d, m, sh=1.0):
        n = len(ring)
        for i in range(n):
            a, b = ring[i], ring[(i + 1) % n]
            self.face([surf.P(cu, cz, d), surf.P(a[0], a[1], d), surf.P(b[0], b[1], d)], m, sh,
                      hint=surf.N((cu + a[0] + b[0]) / 3))

    def crack(self, surf, u, zt, ln, seed, w=0.9, d=0.1, zmin=1.0):
        R = random.Random(int(seed * 977) + 5)
        n = 5
        pts = []
        for i in range(n + 1):
            z = max(zmin, zt - ln * i / n)
            pts.append((u, z))
            u += R.uniform(-1.5, 1.5)
        ws = [0.0, w, w * 0.75, w * 0.95, w * 0.5, 0.0]
        for i in range(n):
            (ua, za), (ub, zb) = pts[i], pts[i + 1]
            if abs(za - zb) < 1e-3:
                break
            q = [(ua - ws[i] / 2, za), (ua + ws[i] / 2, za), (ub + ws[i + 1] / 2, zb), (ub - ws[i + 1] / 2, zb)]
            if ws[i] == 0:
                q = q[1:]
            elif ws[i + 1] == 0:
                q = q[:3]
            self.patch(surf, q, d, 'crack', 1.0)
        if R.random() < 0.6:        # a short branch
            ub, zb = pts[2]
            self.patch(surf, [(ub, zb + 0.2), (ub + R.choice((-1, 1)) * R.uniform(1.8, 3.2), zb - R.uniform(1, 2.5)),
                              (ub, zb - 0.35)], d, 'crack', 1.0)

    def hole(self, surf, u, z, w, h, seed):
        """A gap knocked in the face: the dark rubble core, a pale broken rim, loose stones on the ledge."""
        R = random.Random(int(seed * 313) + 3)
        n = 9
        ring = []
        for i in range(n):
            a = -i / n * TAU
            k = R.uniform(0.74, 1.08)
            ring.append((u + math.cos(a) * w / 2 * k, z + math.sin(a) * h / 2 * k))
        self.fan(surf, u, z, ring, 0.14, 'crack', 1.0)
        inner = [(u + (p[0] - u) * 0.55, z + (p[1] - z) * 0.5 - 0.6) for p in ring]
        self.fan(surf, u, z - 0.6, inner, 0.2, 'crack', 0.55)
        for i in range(n):
            if R.random() < 0.75:
                pu, pz = ring[i]
                s = R.uniform(1.3, 2.4)
                self.slab(surf, pu - s / 2, pu + s / 2, pz - s * 0.4, pz + s * 0.4, R.uniform(0.35, 0.7), 'stone_light',
                          R.uniform(0.95, 1.1))
        for i in range(3):
            pu = u + R.uniform(-w * 0.3, w * 0.3)
            self.slab(surf, pu - 1.0, pu + 1.0, z - h * 0.42, z - h * 0.42 + R.uniform(1.0, 1.8), R.uniform(0.5, 0.9),
                      'stone_dark', R.uniform(0.85, 1.0))

    # ---- finish
    def obj(self, name, wet=0.0, ao=5.0, mottle=0.07, shade=True):
        """-> mesh object. wet: height of the green/damp band at the foot (walls in the moat)."""
        ob = C.mesh_obj(name, self.bm, [M(n) for n in self.names])
        me = ob.data
        attr = me.color_attributes['Color']
        me.color_attributes.active_color = attr
        me.color_attributes.render_color_index = me.color_attributes.find('Color')
        names = self.names
        flat = ('window_lit', 'crack')
        for poly in me.polygons:
            mn = names[poly.material_index]
            for li in poly.loop_indices:
                v = me.vertices[me.loops[li].vertex_index]
                n = v.normal if poly.use_smooth else poly.normal
                r, g, b, _ = attr.data[li].color
                if shade and mn not in flat:
                    k = lerp(0.84, 1.0, n.z * 0.5 + 0.5)
                    k *= lerp(0.8, 1.0, smoothstep(0.0, ao, v.co.z))
                    k *= 1 + mottle * fbm(v.co * 0.21, 2, 3.0)
                    w = 0.035 * fbm(v.co * 0.13, 2, 9.0)
                    r, g, b = r * k * (1 + w), g * k, b * k * (1 - w)
                    if wet and mn.startswith('stone'):
                        t = smoothstep(wet, wet * 0.2, v.co.z) * (0.75 + 0.5 * fbm(v.co * 0.3, 2, 5.0))
                        t = clamp(t)
                        r, g, b = r * lerp(1, 0.56, t), g * lerp(1, 0.8, t), b * lerp(1, 0.46, t)
                attr.data[li].color = (r, g, b, 1.0)
        return ob


OBJS = []
INFO = {}


def reg(ob, foot, note, kind=None, state=None, variant=None):
    OBJS.append(ob)
    INFO[ob.name] = dict(foot=foot, note=note, kind=kind, state=state, variant=variant)
    return ob


def stone_sh(seed, lo=0.9, hi=1.1):
    def fn(p, n):
        k = lerp(lo, hi, hsh(seed, round(p.x * 3), round(p.y * 3) + round(p.z * 3) * 7))
        return (k * 1.01, k, k * 0.98)
    return fn


# ================================================================================================ THE WALL
#
# The rules' prop is a 42-deep rect centred on world y 21 (y 0..42); the moat starts at y 42. The model's origin is
# that rect's centre, so the wall's south face (the one the boss bashes) is at local y = -21.

YF = -21.0        # curtain face
YB = -7.0         # curtain back (14 thick)
WALK = 30.0       # wall walk; arrows leave from z 32 (rules)
CUR_L = 40.0      # nominal curtain length; scale x to p.w (37..43)
TOW_PROUD = 3.0   # how far the drums stand out of the curtain line (into the moat)
TOW_FLOOR = 36.5  # tower platform; bolts leave from z 38 (rules)


def blocks(k, surf, u0, u1, z0, z1, seed, n, course=3.4, d=0.22, avoid=()):
    """Scattered proud ashlar blocks: masonry suggested, not drawn stone by stone."""
    R = random.Random(seed)
    rows = int((z1 - z0) / course)
    done = 0
    tries = 0
    while done < n and tries < n * 8:
        tries += 1
        row = R.randrange(rows)
        w = R.uniform(4.0, 7.5)
        u = R.uniform(u0, u1 - w)
        za = z0 + row * course
        if any(a0 < u + w and u < a1 and b0 < za + course and za < b1 for a0, a1, b0, b1 in avoid):
            continue
        avoid = tuple(avoid) + ((u - 0.6, u + w + 0.6, za - 0.1, za + course + 0.1),)
        light = R.random() < 0.3
        self_sh = R.uniform(1.0, 1.1) if light else R.uniform(0.86, 1.0)
        k.slab(surf, u, u + w, za + 0.25, za + course - 0.25, d * R.uniform(0.7, 1.3),
               'stone_light' if light else 'stone', self_sh)
        done += 1


def slit(k, surf, u, z0, z1, w=1.1):
    k.patch(surf, [(u - w / 2, z0), (u + w / 2, z0), (u + w / 2, z1), (u - w / 2, z1)], 0.1, 'crack', 1.0)
    k.slab(surf, u - w / 2 - 0.9, u + w / 2 + 0.9, z1, z1 + 1.1, 0.35, 'stone_light', 1.05)
    k.slab(surf, u - w / 2 - 0.7, u + w / 2 + 0.7, z0 - 0.9, z0, 0.3, 'stone_light', 1.0)


def moss_lumps(k, surf, u0, u1, seed, n=4):
    R = random.Random(seed)
    for i in range(n):
        u = R.uniform(u0, u1)
        p = surf.P(u, R.uniform(0.6, 3.5), 0.5)
        k.rock(p, (R.uniform(3.0, 5.5), 1.5, R.uniform(1.4, 2.6)), seed + i, 'moss', R.uniform(0.8, 1.05), sub=1,
               tilt=0.1, smooth=True)


def ivy(v):
    """Optional dressing for a standing wall face: ivy creeping up from the water. Origin on the face's foot line
    (place at world y 42, any x along a curtain); it stands 1 proud of the face, toward the south."""
    k = K()
    S = south(0.0)
    R = random.Random(70 + v)
    n = (8, 6)[v]
    for i in range(n):
        t = i / (n - 1)
        if v == 0:
            u, z = -3.0 + 6.0 * t + R.uniform(-0.8, 0.8), 1.5 + 13.0 * t ** 0.8
        else:
            u, z = R.uniform(-5.5, 5.5), 1.2 + 6.0 * abs(math.sin(i * 2.1))
        sc = 1 - 0.4 * t if v == 0 else 1.0
        k.rock(S.P(u, z, 0.45), (R.uniform(2.6, 4.2) * sc, 1.0, R.uniform(2.2, 3.4) * sc), 70 + v * 10 + i, 'moss',
               R.uniform(0.8, 1.1), sub=1, tilt=0.15, smooth=True)
    return reg(k.obj('wall_ivy_%d' % (v + 1), ao=1.0), ('7 wide, 15 tall', '12 wide, 9 tall')[v],
               'ivy for a standing curtain face (optional; hide it when the section is breached)')


def knocked(n, stage, seed):
    """Which of n merlons are gone at this stage (stage - 1 of them from stage 2; the same ones as it gets worse)."""
    order = list(range(n))
    random.Random(seed).shuffle(order)
    return set(order[:max(0, stage - 1)])


def damage(k, surf, stage, seed, u0, u1, z0, z1, hole_at=None, hole_size=(12.5, 10.5)):
    R = random.Random(seed)
    cr = [(R.uniform(u0, u1), R.uniform(z0 + (z1 - z0) * 0.45, z1), R.uniform(8, 18), R.random()) for _ in range(6)]
    for u, zt, ln, sd in cr[:stage * 2]:
        k.crack(surf, u, zt, ln + stage * 3, sd * 100 + seed, w=0.45 + 0.1 * stage, zmin=z0)
    if stage >= 3 and hole_at:
        k.hole(surf, hole_at[0], hole_at[1], hole_size[0], hole_size[1], seed)


def merlon_scar(k, lo, hi, seed):
    """Where a merlon was: a low pale broken stump."""
    lo, hi = Vector(lo), Vector(hi)
    k.box(lo, (hi.x, hi.y, lo.z + 0.7 + 0.5 * hsh(seed)), 'stone_light', 1.08, jit=0.25, seed=seed)


def curtain(stage, postern=False):
    k = K()
    L = CUR_L
    h = L / 2
    S = south(YF)
    seed = 900 if postern else 100
    sh = stone_sh(seed)
    # face, with a battered foot in the water
    k.grid(lambda s, t: S.P(lerp(-h, h, s), [0, 4.5, 12, 20, 28.4][int(round(t * 4))]), 8, 4, 'stone', sh,
           hint=(0, -1, 0))
    k.grid(lambda s, t: S.P(lerp(-h, h, s), lerp(0, 4.5, t), lerp(1.7, 0.0, t)), 8, 1, 'stone', 0.92, hint=(0, -1, 0.3))
    for sx in (-1, 1):
        k.face([S.P(sx * h, 0, 0), S.P(sx * h, 0, 1.7), S.P(sx * h, 4.5, 0)], 'stone', 0.9, hint=(sx, 0, 0))
    k.box((-h, YF + 0.02, 0), (h, YB, WALK - 0.1), 'stone', 0.9)
    # wall walk: flagstones
    k.grid(lambda s, t: Vector((lerp(-h, h, s), lerp(YF + 2.2, YB - 1.6, t), WALK)), 6, 2, 'stone',
           lambda p, n: lerp(0.84, 1.0, hsh(seed, round(p.x), round(p.y))))
    # string course, parapet, merlons
    k.slab(S, -h, h, 27.0, 28.4, 0.6, 'stone_light', 1.02)
    k.box((-h, YF - 0.6, 28.4), (h, YF + 2.2, 31.6), 'stone', 0.98)
    k.box((-h, YB - 1.6, WALK - 0.1), (h, YB, 32.0), 'stone', 0.9)
    gone = knocked(5, stage, seed + 1)
    for i in range(5):
        cx = -16 + i * 8
        lo, hi = (cx - 2.4, YF - 0.6, 31.6), (cx + 2.4, YF + 2.2, 36.0)
        if i in gone:
            merlon_scar(k, lo, hi, seed + i)
        else:
            k.box(lo, hi, 'stone', lambda p, n: 1.12 if n.z > 0.7 else 0.98, taper=(0.92, 0.9), jit=0.12, seed=seed + i)
    avoid = [(-2.5, 2.5, 12, 23)]
    if postern:
        # a bricked-up postern arch, 11 wide, left of centre (the old bridge used to land here)
        pu, pr, ps = -13.5, 5.5, 9.0
        arc = [(pu + math.cos(a) * pr, ps + math.sin(a) * pr) for a in [math.pi * i / 8 for i in range(9)]]
        k.patch(S, [(pu + pr, 0.5)] + arc + [(pu - pr, 0.5)], 0.12, 'brick', lambda p, n: 0.95)
        R = random.Random(7)
        for i in range(9):
            w = R.uniform(2.2, 3.4)
            u = pu + R.uniform(-pr + 0.6, pr - 0.6 - w)
            z = 1.0 + i * 1.25
            if z < ps:
                k.slab(S, u, u + w, z, z + 0.95, 0.3, 'brick', R.uniform(0.82, 1.12))
        for i in range(8):
            a0, a1 = math.pi * i / 8, math.pi * (i + 1) / 8
            k.slab_poly(S, [(pu + math.cos(a0) * pr, ps + math.sin(a0) * pr),
                            (pu + math.cos(a0) * (pr + 1.7), ps + math.sin(a0) * (pr + 1.7)),
                            (pu + math.cos(a1) * (pr + 1.7), ps + math.sin(a1) * (pr + 1.7)),
                            (pu + math.cos(a1) * pr, ps + math.sin(a1) * pr)], 0.5, 'stone_light',
                        1.08 if i % 2 else 0.98)
        for sx in (-1, 1):
            k.slab(S, pu + sx * pr - (0 if sx > 0 else 1.7), pu + sx * pr + (1.7 if sx > 0 else 0), 0.5, ps, 0.45,
                   'stone_light', 1.0)
        avoid.append((pu - pr - 2, pu + pr + 2, 0, ps + pr + 2))
    slit(k, S, 0.0, 14.0, 21.0)
    for u, ln in ((-9.0, 9.0), (14.5, 7.0)) if not postern else ((6.5, 8.0), (15.0, 6.5)):      # drain stains
        k.patch(S, [(u - 0.9, 27.0), (u + 0.9, 27.0), (u + 0.25, 27.0 - ln), (u - 0.3, 27.0 - ln * 0.8)], 0.06, 'stone_dark',
                0.78)
        k.slab(S, u - 0.6, u + 0.6, 26.6, 27.6, 1.1, 'stone_dark', 0.9)
    hole_at = (9.5, 13.0)
    if stage >= 3:
        avoid.append((hole_at[0] - 7.5, hole_at[0] + 7.5, hole_at[1] - 6.5, hole_at[1] + 6.5))
    blocks(k, S, -h + 0.5, h - 0.5, 5.0, 26.6, seed + 2, 13, avoid=avoid)
    moss_lumps(k, S, -h + 3, h - 3, seed + 3, 4)
    damage(k, S, stage, seed + 4, -h + 3, h - 3, 3.0, 26.0, hole_at)
    nm = 'wl_curtain' + ('_postern' if postern else '') + ('__stage%d' % stage if stage else '')
    return reg(k.obj(nm, wet=9.0, ao=4.0), '40 x 42 (scale x to p.w)',
               'curtain' + (', bricked-up postern arch' if postern else ''), 'wl_curtain', stage,
               'postern' if postern else None)


def tower(stage, banner=False):
    k = K()
    R0 = 11.0 if banner else 12.0
    cy = YF + R0 - TOW_PROUD
    c = (0.0, cy)
    seed = 300 if banner else 200
    D = Drum(0, cy, R0)
    sh = stone_sh(seed)
    ro = R0 + 2.0          # parapet outer radius
    k.lathe(c, [(R0 + 1.8, 0), (R0, 5)], 16, 'stone', 0.92)
    k.lathe(c, [(R0, 5), (R0, 14), (R0, 24), (R0, 34.2)], 16, 'stone', sh)
    k.lathe(c, [(R0, 34.2), (ro, 34.2)], 16, 'crack', 0.9, smooth=False)            # dark under the overhang
    k.lathe(c, [(ro, 34.2), (ro, 37.6)], 16, 'stone', 1.0)
    k.lathe(c, [(ro, 37.6), (R0 + 0.3, 37.6)], 16, 'stone_light', 1.05, smooth=False)
    k.lathe(c, [(R0 + 0.3, 37.6), (R0 + 0.3, TOW_FLOOR)], 16, 'stone', 0.85)
    k.lathe(c, [(R0 + 0.3, TOW_FLOOR)], 16, 'stone_light', lambda p, n: 0.9, cap_top=True)
    # machicolation corbels
    for i in range(16):
        a = (i + 0.5) / 16 * TAU
        q = Matrix.Rotation(a, 3, 'Z')
        cc = Vector((c[0], c[1], 0)) + q @ Vector((R0 + 0.9, 0, 0))
        k.box(cc + Vector((-1.1, -1.1, 31.6)), cc + Vector((1.1, 1.1, 34.2)), 'stone_light', 1.0, rot=q,
              taper=(1.0, 1.0))
    # merlons on every other segment
    gone = knocked(8, stage, seed + 1)
    front = [5, 6, 4, 7, 3, 0, 2, 1]        # so the knocked ones are on the side the camera sees
    gone = set(front[i] for i in gone)
    for i in range(8):
        a = (i * 2 + 0.5) / 16 * TAU
        q = Matrix.Rotation(a, 3, 'Z')
        cc = Vector((c[0], c[1], 0)) + q @ Vector((R0 + 1.15, 0, 0))
        lo, hi = cc + Vector((-0.85, -2.5, 37.6)), cc + Vector((0.85, 2.5, 43.5))
        if i in gone:
            k.box(lo, Vector((hi.x, hi.y, 38.5)), 'stone_light', 1.08, rot=q, jit=0.25, seed=seed + i)
        else:
            k.box(lo, hi, 'stone', lambda p, n: 1.12 if n.z > 0.7 else 0.98, rot=q, taper=(0.9, 0.92))
    slit(k, D, 0.0, 22.5, 28.5)
    slit(k, D, -6.5, 11.0, 16.0)
    slit(k, D, 6.5, 11.0, 16.0)
    avoid = [(-2.5, 2.5, 20, 31), (-9, -4, 9, 18.5), (4, 9, 9, 18.5)]
    hole_at = (-9.0, 23.0)
    if banner:
        # red swallowtail banner with a gold device, hung from an iron rod
        y = cy - R0 - 0.75
        pts = [(-3.6, 31.5), (3.6, 31.5), (3.6, 15.5), (0, 19.0), (-3.6, 15.5)]
        k.extrude([(x, y, z) for x, z in pts], (0, 0.35, 0), 'cloth_red',
                  lambda p, n: lerp(0.85, 1.05, smoothstep(15, 31, p.z)))
        B = south(y)
        k.patch(B, [(0, 27.6), (1.9, 25.2), (0, 22.8), (-1.9, 25.2)], 0.06, 'gold', 1.0)
        k.patch(B, [(-3.6, 31.5), (3.6, 31.5), (3.6, 30.5), (-3.6, 30.5)], 0.06, 'gold', 0.9)
        k.box((-4.6, y - 0.2, 31.4), (4.6, y + 0.5, 32.1), 'metal_dark', 1.0)
        for sx in (-1, 1):
            k.box((sx * 4.3 - 0.3, y, 31.5), (sx * 4.3 + 0.3, y + 1.6, 32.0), 'metal_dark', 0.9)
        avoid.append((-5, 5, 14, 33))
        hole_at = (-10.0, 21.0)
    if stage >= 3:
        avoid.append((hole_at[0] - 7, hole_at[0] + 7, hole_at[1] - 6, hole_at[1] + 6))
    blocks(k, D, -R0 * 1.9, R0 * 1.9, 5.5, 31.0, seed + 2, 16, avoid=avoid)
    moss_lumps(k, Drum(0, cy, R0 + 0.8), -R0 * 1.4, R0 * 1.4, seed + 3, 4)
    damage(k, D, stage, seed + 4, -R0 * 1.25, R0 * 1.25, 3.0, 31.0, hole_at, (11.5, 10.0))
    nm = 'wl_tower' + ('_banner' if banner else '') + ('__stage%d' % stage if stage else '')
    return reg(k.obj(nm, wet=9.0, ao=4.0), '%d x 42' % (R0 * 2),
               'drum tower' + (', red banner (the two at the gate)' if banner else ''), 'wl_tower', stage,
               'banner' if banner else None)


GATE_L = 26.0
GYF = YF - 2.0       # the gatehouse stands 2 proud of the curtains
GYB = -4.0
GWALK = 30.5
ARCH_R, ARCH_Z = 9.0, 12.0


def arch_z(u):
    return ARCH_Z + math.sqrt(max(0.0, ARCH_R * ARCH_R - u * u))


def gate(stage):
    k = K()
    h = GATE_L / 2
    S = south(GYF)
    seed = 400
    sh = stone_sh(seed)
    zt = 28.9
    # front: two piers, the spandrel over the arch
    for sx in (-1, 1):
        k.grid(lambda s, t: S.P(sx * lerp(ARCH_R, h, s), lerp(0, zt, t)), 1, 4, 'stone', sh, hint=(0, -1, 0))
    n = 10
    for i in range(n):
        a0, a1 = math.pi * i / n, math.pi * (i + 1) / n
        u0, u1 = math.cos(a0) * ARCH_R, math.cos(a1) * ARCH_R
        k.patch(S, [(u0, arch_z(u0)), (u0, zt), (u1, zt), (u1, arch_z(u1))], 0.0, 'stone', sh)
    k.grid(lambda s, t: S.P(lerp(-h, h, s), lerp(0, 4.5, t), lerp(1.5, 0.0, t)), 2, 1, 'stone', 0.92, hint=(0, -1, 0.3))
    k.box((-h, GYF + 1.75, 0), (h, GYB, GWALK - 0.1), 'stone', 0.9)
    for sx in (-1, 1):
        k.face([(sx * h, GYF, 0), (sx * h, GYF + 1.75, 0), (sx * h, GYF + 1.75, GWALK), (sx * h, GYF, GWALK)], 'stone', 0.9,
               hint=(sx, 0, 0))
    k.grid(lambda s, t: Vector((lerp(-h, h, s), lerp(GYF + 2.4, GYB - 1.6, t), GWALK)), 4, 3, 'stone_light',
           lambda p, n: lerp(0.86, 1.02, hsh(seed, round(p.x), round(p.y))))
    # the reveal of the arch and the dark behind the drawbridge
    dep = 1.7
    pts = [(ARCH_R, 0.0)] + [(math.cos(math.pi * i / n) * ARCH_R, arch_z(math.cos(math.pi * i / n) * ARCH_R))
                             for i in range(n + 1)] + [(-ARCH_R, 0.0)]
    for (ua, za), (ub, zb) in zip(pts, pts[1:]):
        mid = Vector(((ua + ub) / 2, 0, (za + zb) / 2))
        k.face([S.P(ua, za, 0), S.P(ub, zb, 0), S.P(ub, zb, -dep), S.P(ua, za, -dep)], 'stone_dark', 0.8,
               hint=(-mid.x, -0.2, ARCH_Z - mid.z))
    k.patch(S, pts, -dep, 'crack', 0.7)
    # portcullis behind the boards (seen through the holes from stage 2)
    if stage >= 2:
        for u in (-6, -3, 0, 3, 6):
            k.patch(S, [(u - 0.35, 0), (u + 0.35, 0), (u + 0.35, arch_z(u) - 0.2), (u - 0.35, arch_z(u) - 0.2)],
                    -dep + 0.2, 'metal_dark', 1.0)
        for z in (4.5, 9.0, 13.5):
            w = ARCH_R - 0.3 if z <= ARCH_Z else math.sqrt(ARCH_R ** 2 - (z - ARCH_Z) ** 2) - 0.3
            k.patch(S, [(-w, z - 0.3), (w, z - 0.3), (w, z + 0.3), (-w, z + 0.3)], -dep + 0.22, 'metal_dark', 0.9)
    # the raised drawbridge: six boards, two iron bands
    Bd = south(GYF + 0.9)
    broken = {0: {}, 1: {}, 2: {2: (7.0, 12.5), 4: (10.0, 15.0)},
              3: {1: (4.0, 11.0), 2: (5.5, 16.0), 3: (8.0, 13.0), 4: (9.0, 18.5)}}[stage]
    for i in range(6):
        u0, u1 = -ARCH_R + i * 3 + 0.12, -ARCH_R + (i + 1) * 3 - 0.12
        shd = (0.92, 1.06, 0.98, 1.1, 0.9, 1.02)[i]
        m = 'wood' if i % 2 else 'wood_light'
        za, zb = arch_z(u0) - 0.25, arch_z(u1) - 0.25
        um = (u0 + u1) / 2
        d = 0.0 if i % 2 else 0.12
        if i in broken:
            g0, g1 = broken[i]
            k.slab_poly(Bd, [(u0, 0.3), (u1, 0.3), (u1, g0 - 0.8), (um, g0 + 0.6), (u0, g0 - 1.4)], d, m, shd, back=0.5)
            if g1 < min(za, zb) - 1.0:
                k.slab_poly(Bd, [(u0, g1 + 1.2), (um, g1 - 0.7), (u1, g1 + 0.6), (u1, zb), (u0, za)], d, m, shd,
                            back=0.5)
            k.patch(Bd, [(um - 0.4, g0 - 0.2), (um + 0.5, g0 + 1.6), (um + 0.9, g0 - 0.6)], d + 0.3, 'splinter', 1.0)
        else:
            k.slab_poly(Bd, [(u0, 0.3), (u1, 0.3), (u1, zb), (u0, za)], d, m, shd, back=0.5)
    for z in (7.0, 17.2):
        w = ARCH_R - 0.2 if z + 1.2 <= ARCH_Z else math.sqrt(ARCH_R ** 2 - (z + 1.2 - ARCH_Z) ** 2) - 0.3
        segs = [(-w, w)]
        if stage >= 2:
            segs = [(-w, -3.2), (6.2, w)] if z < 12 else [(-w, -6.2), (3.4, w)]
            if stage == 2 and z > 12:
                segs = [(-w, 2.8), (6.4, w)]
        for a, b in segs:
            if b - a > 0.5:
                k.slab(Bd, a, b, z, z + 1.2, 0.42, 'metal_dark', 1.0)
                for r in range(int((b - a) / 3) + 1):
                    ru = a + 0.8 + r * 3.0
                    if ru < b - 0.4:
                        k.slab(Bd, ru - 0.3, ru + 0.3, z + 0.3, z + 0.9, 0.62, 'metal_dark', 1.25)
    if stage >= 1:
        R = random.Random(41)
        for i in range(3 + stage * 2):
            u = R.uniform(-7.5, 7.5)
            z = R.uniform(2.0, min(arch_z(u) - 5, 15.0))
            k.patch(Bd, [(u, z), (u + 0.45, z + R.uniform(2.5, 4.5)), (u + 0.8, z + 0.4)], 0.2, 'crack', 1.0)
    # voussoirs and jambs
    nv = 9
    for i in range(nv):
        a0, a1 = math.pi * i / nv, math.pi * (i + 1) / nv
        ro = ARCH_R + (2.9 if i == nv // 2 else 2.2)
        k.slab_poly(S, [(math.cos(a0) * ARCH_R, ARCH_Z + math.sin(a0) * ARCH_R),
                        (math.cos(a0) * ro, ARCH_Z + math.sin(a0) * ro),
                        (math.cos(a1) * ro, ARCH_Z + math.sin(a1) * ro),
                        (math.cos(a1) * ARCH_R, ARCH_Z + math.sin(a1) * ARCH_R)], 0.55, 'stone_light',
                    1.08 if i % 2 == 0 else 0.97)
    for sx in (-1, 1):
        for j in range(3):
            w = 2.6 if j % 2 else 1.9
            u0, u1 = (ARCH_R, ARCH_R + w) if sx > 0 else (-ARCH_R - w, -ARCH_R)
            k.slab(S, u0, u1, j * 4.0 + 0.2, j * 4.0 + 3.9, 0.5, 'stone_light', 1.04 if j % 2 else 0.96)
    # chains from the bridge's top corners up into the gatehouse
    for sx in (-1, 1):
        k.patch(S, [(sx * 7 - 0.8, 24.4), (sx * 7 + 0.8, 24.4), (sx * 7 + 0.8, 26.2), (sx * 7 - 0.8, 26.2)], 0.1,
                'crack', 1.0)
        if not (stage >= 3 and sx > 0):
            k.beam(Bd.P(sx * 6.6, 16.2, 0.3), S.P(sx * 7, 25.2, 0.25), 0.5, 0.5, 'metal_dark', 1.1)
        else:
            k.beam(S.P(sx * 7, 25.2, 0.3), S.P(sx * 7.4, 20.0, 0.4), 0.5, 0.5, 'metal_dark', 1.1)
    # a little shield over the keystone
    k.slab_poly(S, [(-1.5, 27.6), (1.5, 27.6), (1.5, 25.6), (0, 24.2), (-1.5, 25.6)], 0.55, 'cloth_red', 1.0)
    k.patch(S, [(0, 27.1), (0.8, 26.0), (0, 24.9), (-0.8, 26.0)], 0.6, 'gold', 1.0)
    # string course, parapet, merlons
    k.slab(S, -h, h, 28.0, 29.3, 0.6, 'stone_light', 1.02)
    k.box((-h, GYF - 0.6, 29.3), (h, GYF + 2.4, 32.2), 'stone', 0.98)
    k.box((-h, GYB - 1.6, GWALK - 0.1), (h, GYB, 32.4), 'stone', 0.9)
    for sx in (-1, 1):       # side parapets (the gatehouse is taller and deeper than the curtain)
        k.box((sx * h - (1.6 if sx > 0 else 0), GYF + 2.4, GWALK - 0.1), (sx * h + (0 if sx > 0 else 1.6), GYB - 1.6, 32.2),
              'stone', 0.95)
    gone = knocked(4, stage, seed + 1)
    for i in range(4):
        cx = -9.75 + i * 6.5
        lo, hi = (cx - 2.1, GYF - 0.6, 32.2), (cx + 2.1, GYF + 2.4, 37.0)
        if i in gone:
            merlon_scar(k, lo, hi, seed + i)
        else:
            k.box(lo, hi, 'stone', lambda p, n: 1.12 if n.z > 0.7 else 0.98, taper=(0.92, 0.9), jit=0.1, seed=seed + i)
    slit(k, S, -11.2, 16.5, 21.5, 0.9)
    slit(k, S, 11.2, 16.5, 21.5, 0.9)
    R = random.Random(seed + 2)
    for sx in (-1, 1):
        for z in (1.0, 6.2, 12.0, 23.0):
            if R.random() < 0.8:
                u = sx * R.uniform(11.4, 12.2)
                k.slab(S, u - 0.9, u + 0.9, z, z + 2.8, 0.22, 'stone' if R.random() < 0.6 else 'stone_light',
                       R.uniform(0.9, 1.08))
    moss_lumps(k, S, -h + 1, -ARCH_R - 1, seed + 3, 2)
    moss_lumps(k, S, ARCH_R + 1, h - 1, seed + 5, 2)
    R = random.Random(seed + 4)
    for i in range(stage * 2):
        sx = -1 if i % 2 else 1
        u = sx * R.uniform(10.2, 12.4) if i < 4 else R.uniform(-8, 8)
        k.crack(S, u, R.uniform(18, 27.5) if i < 4 else 27.5, R.uniform(7, 12) if i < 4 else 4.5, seed + i,
                w=0.45 + 0.1 * stage, zmin=2.0 if i < 4 else arch_z(u) + 2.4)
    nm = 'wl_gate' + ('__stage%d' % stage if stage else '')
    return reg(k.obj(nm, wet=9.0, ao=4.0), '26 x 42',
               'gatehouse, raised drawbridge in the arch' + ('; portcullis shows through the broken boards'
                                                               if stage >= 2 else ''), 'wl_gate', stage)


def breach(name, L, seed, kind, note):
    """Stage 4: the section is down. A low carpet of rubble the boss walks over (higher at the two ends), fallen
    blocks. The broken wall ends are separate (wall_stub_l / wall_stub_r) because a side whose neighbour is also
    down has none."""
    k = K()
    h = L / 2
    R = random.Random(seed)
    y0, y1 = -24.5, -3.0

    def hgt(x, y):
        e = abs(x) / h
        fy = smoothstep(y0, y0 + 5.5, y) * smoothstep(y1, y1 - 5, y)
        fx = smoothstep(1.0, 0.86, e)
        return (1.1 + 5.2 * smoothstep(0.5, 0.95, e) + 1.0 * fbm((x * 0.3, y * 0.3, seed), 2)) * fy * fx

    # the mound: a ragged-edged blob (rings round the middle of the gap), not a square
    na, nr = 14, 3
    cy0 = (y0 + y1) / 2
    cen = k.bm.verts.new((0, cy0, hgt(0, cy0)))
    rings = []
    for j in range(1, nr + 1):
        ring = []
        for i in range(na):
            a = i / na * TAU
            sq = max(abs(math.cos(a)), abs(math.sin(a))) ** 0.6
            rr = j / nr * (R.uniform(0.9, 1.06) if j == nr else 1.0) / sq
            x, y = math.cos(a) * (h + 0.8) * rr * 0.93, cy0 + math.sin(a) * (y1 - y0) / 2 * rr * 0.93
            x = clamp(x, -h - 1.2, h + 1.2)
            ring.append(k.bm.verts.new((x, y, 0.04 if j == nr else max(0.3, hgt(x, y)))))
        rings.append(ring)
    dust = lambda p, n: lerp(0.66, 0.9, hsh(seed, round(p.x * 0.6), round(p.y * 0.6)))      # noqa: E731
    for i in range(na):
        k._f([cen, rings[0][i], rings[0][(i + 1) % na]], 'stone', dust, True)
        for j in range(nr - 1):
            k._f([rings[j][i], rings[j + 1][i], rings[j + 1][(i + 1) % na], rings[j][(i + 1) % na]], 'stone', dust, True)
    for i in range(5):       # grit
        x, y = R.uniform(-h + 1, h - 1), R.uniform(y0 + 2, y1 - 2)
        k.rock((x, y, hgt(x, y) + 0.35), (1.0, 0.9, 0.7), seed + 80 + i, 'stone_light' if i % 2 else 'stone_dark',
               R.uniform(0.9, 1.1), tilt=0.5)
    nb = 13
    for i in range(nb):
        x = R.uniform(-h + 1.5, h - 1.5)
        y = R.uniform(y0 + 2.5, y1 - 2.5)
        e = abs(x) / h
        big = 1.0 + 2.2 * smoothstep(0.45, 0.9, e)
        s = (R.uniform(1.8, 3.0) * big * 0.75, R.uniform(1.5, 2.4) * big * 0.7, R.uniform(0.9, 1.5) * (0.6 + big * 0.5))
        z = hgt(x, y) + s[2] * 0.25
        light = R.random() < 0.4
        k.rock((x, y, z), s, seed + i, 'stone_light' if light else 'stone', R.uniform(0.9, 1.1), tilt=0.35)
    if kind == 'gate':
        for i in range(4):       # drawbridge planks and a bent bit of portcullis
            x, y = R.uniform(-7, 7), R.uniform(-22, -12)
            a = R.uniform(0, TAU)
            ln = R.uniform(5, 8)
            d = Vector((math.cos(a), math.sin(a), R.uniform(-0.06, 0.1))) * ln / 2
            c = Vector((x, y, hgt(x, y) + 0.7))
            k.beam(c - d, c + d, 2.2, 0.6, 'wood' if i % 2 else 'wood_light', R.uniform(0.85, 1.05))
        for i in range(3):
            c = Vector((-8.5 + i * 1.6, -9.0, 1.4))
            k.beam(c + Vector((0, -3.2, -0.3)), c + Vector((0.6, 3.0, 0.9)), 0.45, 0.45, 'metal_dark', 1.0)
        k.beam((-9.2, -8.0, 1.6), (-4.6, -8.4, 1.9), 0.45, 0.45, 'metal_dark', 1.0)
    if kind == 'tower':
        for i in range(2):       # curved lumps of the drum
            x = (-1 if i else 1) * h * 0.62
            k.rock((x, -17 + i * 6, hgt(x, -17 + i * 6) + 1.6), (5.5, 3.4, 3.0), seed + 50 + i, 'stone', 1.0, sub=1,
                   tilt=0.4, jit=0.08)
    return reg(k.obj(name, ao=3.0), '%d x 42' % L, note, 'wl_' + kind if kind != 'curtain' else 'wl_curtain', 4,
               'banner' if 'banner' in name else ('postern' if 'postern' in name else None))


def stub(name, sx, seed):
    """The ragged end of the standing wall at one side of a breach. Origin: on the breached section's end line
    (x = section end), same y as the wall props. It steps down into the gap (toward +x for _l, -x for _r)."""
    k = K()
    R = random.Random(seed)
    S = south(YF)
    steps = [(0.0, 1.9, 27.0), (1.9, 3.5, 18.5), (3.5, 5.2, 9.5)]
    for i, (a, b, top) in enumerate(steps):
        x0, x1 = (a, b) if sx > 0 else (-b, -a)
        top += R.uniform(-1.5, 1.5)
        k.box((x0, YF, 0), (x1, YB, top), 'stone', stone_sh(seed + i, 0.86, 1.0), jit=0.18, seed=seed + i)
        # pale fresh break on top, loose blocks
        k.box((x0 + 0.1, YF + 0.4, top - 0.2), (x1 - 0.1, YB - 0.4, top + 0.6), 'stone_light', 1.08, jit=0.3,
              seed=seed + 9 + i)
        for j in range(2):
            y = R.uniform(YF + 1.5, YB - 1.5)
            k.rock(((x0 + x1) / 2, y, top + 1.0), (1.6, 2.2, 1.3), seed + i * 5 + j, 'stone_light' if j else 'stone',
                   R.uniform(0.95, 1.1), tilt=0.4)
    # the skirt and a bit of parapet still hanging on at the wall side
    x0, x1 = (0.0, 1.9) if sx > 0 else (-1.9, 0.0)
    k.box((x0, YF - 0.6, 26.0), (x1, YF + 2.0, 28.6), 'stone_light', 1.0, jit=0.2, seed=seed + 30)
    k.grid(lambda s, t: S.P(lerp(0, sx * 5.2, s), lerp(0, 4.5, t), lerp(1.7, 0.0, t)), 2, 1, 'stone', 0.92,
           hint=(0, -1, 0.3))
    k.crack(S, sx * 1.2, 22.0, 12.0, seed + 40, w=0.8)
    return reg(k.obj(name, wet=9.0, ao=4.0), '5 x 14, up to 28 tall',
               'broken wall end at the %s side of a breach (omit when s.open%s)' % (
                   'west' if sx > 0 else 'east', 'L' if sx > 0 else 'R'))


# ================================================================================================ BUILDINGS

def gable_roof(k, W, D, eave, ridge, ov, gx, m, sh, nx=3, sag=0.0, bulge=0.0, cx=0.0, cy=0.0, wob=0.0, seed=0.0):
    """A ridge along X over a W x D box: eaves overhang by ov (front/back) and gx (gable ends). bulge rounds the
    slopes (thatch), sag dips the ridge in the middle."""
    hw = D / 2 + ov
    ys = [-hw, -hw * 0.5, 0.0, hw * 0.5, hw]

    def prof(t):
        dip = sag * (1 - (2 * t - 1) ** 2)
        mid = lerp(eave, ridge, 0.5) + bulge - dip * 0.5
        zs = [eave, mid, ridge - dip, mid, eave]
        x = cx + lerp(-W / 2 - gx, W / 2 + gx, t)
        return [Vector((x, cy + y, z + (wob * (hsh(seed, i, round(t * 9)) - 0.5) if 0 < i < 4 else 0)))
                for i, (y, z) in enumerate(zip(ys, zs))]
    rings = [prof(i / nx) for i in range(nx + 1)]
    for i in range(nx):
        for j in range(4):
            k.face([rings[i][j], rings[i + 1][j], rings[i + 1][j + 1], rings[i][j + 1]], m, sh, hint=(0, 0, 1))
        k.face([rings[i][0], rings[i][4], rings[i + 1][4], rings[i + 1][0]], m, 0.6, hint=(0, 0, -1))
    k.face(rings[0], m, lambda p, n: 0.8, hint=(-1, 0, 0))
    k.face(rings[-1], m, lambda p, n: 0.8, hint=(1, 0, 0))


def tier_roof(k, W, D, eave, ridge, ov, gx, m, seed, tiers=3, step=0.4, nx=4, sag=0.0, bulge=0.0, rag=0.0,
              thick=0.6, cx=0.0, cy=0.0, lo=0.86, hi=1.08, ridge_m=None, ridge_r=0.9, barge=None):
    """A ridge along X over a W x D box, laid in overlapping courses (each one's lower edge stands `step` proud of
    the course below, like big thatch layers / rows of slates), so it reads from above. Eaves overhang by ov, the
    gable ends by gx. sag dips the ridge in the middle, bulge rounds the slopes, rag makes the lower edges uneven."""
    hw = D / 2 + ov
    xs = [cx + lerp(-W / 2 - gx, W / 2 + gx, i / nx) for i in range(nx + 1)]

    def dip(x):
        t = (x - xs[0]) / (xs[-1] - xs[0])
        return sag * (1 - (2 * t - 1) ** 2)

    def P(side, s, x, off):
        z = lerp(eave, ridge, s) + bulge * math.sin(clamp(s) * math.pi) - dip(x) * clamp(s)
        nrm = Vector((0, side * (ridge - eave), hw)).normalized()
        return Vector((x, cy + side * hw * (1 - s), z)) + nrm * off

    def setcol(f, shades):
        for lp, c in zip(f.loops, shades):
            lp[k.col] = (c * 1.02, c, c * 0.97, 1.0)
    slope = math.hypot(hw, ridge - eave)
    for side in (-1, 1):
        for t in range(tiers):
            s0, s1 = t / tiers, (t + 1) / tiers
            for i in range(nx):
                xa, xb = xs[i], xs[i + 1]
                sa = s0 - rag * (hsh(seed, t, i, side) - 0.3) / slope
                sb = s0 - rag * (hsh(seed, t, i + 1, side) - 0.3) / slope
                top = step * 0.45 if t == tiers - 1 else 0.03
                a0, b0, b1, a1 = P(side, sa, xa, step), P(side, sb, xb, step), P(side, s1, xb, top), P(side, s1, xa, top)
                base = lerp(lo, hi, hsh(seed, t * 3 + side, i))
                f = k.face([a0, b0, b1, a1], m, 1.0, hint=(0, side * 0.3, 1))
                if f:
                    setcol(f, [base * (0.86 if lp.vert.co.z < (a0.z + a1.z) / 2 else 1.05) for lp in f.loops])
                und = -thick if t == 0 else -0.05
                k.face([a0, b0, P(side, sb, xb, und), P(side, sa, xa, und)], m, 0.6, hint=(0, side, -0.4))
            for xe, hx in ((xs[0], -1), (xs[-1], 1)):       # close the little wedge at each gable end
                se = s0 - rag * (hsh(seed, t, 0 if hx < 0 else nx, side) - 0.3) / slope
                k.face([P(side, se, xe, step), P(side, s1, xe, 0.03), P(side, se, xe, -thick if t == 0 else -0.05)], m,
                       0.7, hint=(hx, 0, 0))
    for xe, hx in ((xs[0], -1), (xs[-1], 1)):
        k.face([P(-1, 0, xe, -thick), P(1, 0, xe, -thick), P(1, 1, xe, 0.0)], m, 0.62, hint=(hx, 0, 0))
        if barge:
            for side in (-1, 1):
                k.beam(P(side, -0.02, xe + hx * 0.15, 0.1), P(side, 1.0, xe + hx * 0.15, 0.25), 0.5, 0.7, barge, 1.0)
    if ridge_m:
        for i in range(nx):
            xa, xb = xs[i] - (0.5 if i == 0 else 0), xs[i + 1] + (0.5 if i == nx - 1 else 0)
            za, zb = ridge - dip(xs[i]) + step * 0.4, ridge - dip(xs[i + 1]) + step * 0.4
            r = ridge_r
            tmp = bmesh.new()
            ra = [tmp.verts.new((xa, cy + y, za + z)) for y, z in ((-r, -r * 0.7), (-r * 0.5, r * 0.35), (r * 0.5, r * 0.35),
                                                                   (r, -r * 0.7))]
            rb = [tmp.verts.new((xb, cy + y, zb + z)) for y, z in ((-r, -r * 0.7), (-r * 0.5, r * 0.35), (r * 0.5, r * 0.35),
                                                                   (r, -r * 0.7))]
            tmp.faces.new(ra)
            tmp.faces.new(list(reversed(rb)))
            for j in range(4):
                tmp.faces.new([ra[j], rb[j], rb[(j + 1) % 4], ra[(j + 1) % 4]])
            k.take(tmp, ridge_m, lambda p, n: 1.05 if n.z > 0.5 else 0.8)


def roof_sh(seed, band=0.0, eave=None, lo=0.9, hi=1.08):
    """Per-face roof tone: seeded mottling, optional darker courses every `band` px of height."""
    def fn(p, n):
        k = lerp(lo, hi, hsh(seed, round(p.x * 0.7), round(p.y * 0.9)))
        return (k * 1.02, k, k * 0.97)
    return fn


def door(k, S, u, w, h, m='wood_dark', frame='wood', sh=1.0):
    k.slab(S, u - w / 2, u + w / 2, 0.0, h, 0.2, m, sh)
    k.slab(S, u - w / 2 - 0.6, u + w / 2 + 0.6, h, h + 0.9, 0.4, frame, 1.0)
    k.slab(S, u + w / 2 - 0.9, u + w / 2 - 0.4, h * 0.45, h * 0.45 + 0.5, 0.4, 'gold', 1.0)


def window(k, S, u, z, w, h, lit, frame='wood', shutters=False):
    k.slab(S, u - w / 2, u + w / 2, z, z + h, 0.15, 'window_lit' if lit else 'window_dark', 1.0)
    k.slab(S, u - w / 2 - 0.4, u + w / 2 + 0.4, z - 0.5, z, 0.4, frame, 1.0)
    k.slab(S, u - w / 2 - 0.3, u + w / 2 + 0.3, z + h, z + h + 0.4, 0.3, frame, 0.95)
    if shutters:
        for sx in (-1, 1):
            a = u + sx * (w / 2 + 0.55)
            k.slab(S, a - 0.5, a + 0.5, z, z + h, 0.3, 'cloth_green' if shutters == 2 else 'cloth_blue', 0.9)


def gables(k, W, D, wh, top, m, sh, inset=0.0):
    for sx in (-1, 1):
        k.face([(sx * (W / 2 - inset), -D / 2, wh), (sx * (W / 2 - inset), D / 2, wh), (sx * (W / 2 - inset), 0, top)],
               m, sh, hint=(sx, 0, 0))


def door_u(W, v):
    return -W / 2 + W * (0.3 + (v % 3) * 0.15)


def cottage(v):
    """wl_cottage: thatch, half-timbered daub. 18 x 12."""
    k = K()
    W, D, wh, rh = 18.0, 12.0, 8.6, 16.0
    seed = 500 + v
    k.box((-W / 2, -D / 2, 0), (W / 2, D / 2, wh), 'plaster', lambda p, n: 1.0 if n.y < -0.5 else 0.9)
    gables(k, W, D, wh, rh - 1.2, 'plaster', 0.92)
    F, B_, E, Wt = south(-D / 2), north(D / 2), east(W / 2), west(-W / 2)
    for S, wd in ((F, W), (B_, W), (E, D), (Wt, D)):
        k.slab(S, -wd / 2, wd / 2, 0.0, 1.1, 0.3, 'stone', stone_sh(seed, 0.85, 1.0))       # footing
        k.slab(S, -wd / 2, wd / 2, wh - 1.3, wh - 0.3, 0.25, 'wood_dark', 1.0)              # wall plate
        for sx in (-1, 1):
            a = sx * (wd / 2 - 0.5)
            k.slab(S, a - 0.5, a + 0.5, 1.1, wh - 1.3, 0.25, 'wood_dark', 1.05)              # corner posts
    du = door_u(W, v)
    door(k, F, du, 3.4, 5.6)
    spots = sorted([-5.6, 0.0, 5.6], key=lambda u: -abs(u - du))[:2]
    for i, u in enumerate(spots):
        lit = hsh(seed, i, 3) < 0.7
        window(k, F, u, 3.5, 2.5, 2.6, lit, shutters=1 + (v % 2))
    mid = (du + min(spots, key=lambda u: abs(u - du))) / 2
    k.slab(F, mid - 0.4, mid + 0.4, 1.1, wh - 1.3, 0.25, 'wood_dark', 1.0)
    far = max(spots, key=lambda u: abs(u - du))
    sgn = 1 if far > du else -1
    k.slab_poly(F, [(far + sgn * 1.9, 1.1), (far + sgn * 2.7, 1.1), (far + sgn * 2.9 - sgn * 0.0, wh - 1.3),
                    (far + sgn * 2.1, wh - 1.3)][::sgn], 0.22, 'wood_dark', 0.95)
    window(k, E, 0.0, 3.4, 2.2, 2.2, hsh(seed, 7) < 0.6)
    window(k, Wt, 0.0, 3.4, 2.2, 2.2, hsh(seed, 8) < 0.4)
    tier_roof(k, W, D, wh - 0.2, rh, 0.9, 1.3, 'thatch', seed, tiers=3, step=0.7, nx=5, sag=0.7 + 0.3 * (v % 2),
              bulge=1.2, rag=0.9, thick=0.8, lo=0.84, hi=1.06, ridge_m='thatch_dark', ridge_r=1.35)
    if v in (1, 3):      # a stubby chimney through the back slope
        cx = 4.5 if v == 1 else -5.0
        k.box((cx - 1.4, 1.2, wh), (cx + 1.4, 4.0, rh + 1.6), 'stone', stone_sh(seed + 5, 0.9, 1.05), taper=(0.9, 0.9))
        k.box((cx - 1.7, 0.9, rh + 1.6), (cx + 1.7, 4.3, rh + 2.4), 'stone_light', 1.0)
    return reg(k.obj('wl_cottage_%d' % (v + 1)), '18 x 12', 'thatched half-timbered cottage', 'wl_cottage', 'up', v + 1)


def house(v):
    """wl_house: stone, slate roof, chimney. 20 x 14."""
    k = K()
    W, D, wh, rh = 20.0, 14.0, 9.6, 18.5
    seed = 600 + v
    sh = stone_sh(seed, 0.92, 1.06)
    k.box((-W / 2, -D / 2, 0), (W / 2, D / 2, wh), 'stone', sh)
    gables(k, W, D, wh, rh - 1.0, 'stone', 0.95)
    F, E, Wt = south(-D / 2), east(W / 2), west(-W / 2)
    du = door_u(W, v)
    door(k, F, du, 3.6, 6.0, frame='stone_light')
    spots = sorted([-6.2, 0.0, 6.2], key=lambda u: -abs(u - du))[:2]
    avoid = [(du - 3, du + 3, 0, 8)]
    for i, u in enumerate(spots):
        window(k, F, u, 3.6, 2.6, 2.8, hsh(seed, i, 3) < 0.7, frame='stone_light', shutters=1 + ((v + 1) % 2))
        avoid.append((u - 3.2, u + 3.2, 2.4, 7.6))
    blocks(k, F, -W / 2 + 0.3, W / 2 - 0.3, 0.2, wh - 0.4, seed + 1, 8, course=2.9, avoid=avoid)
    for S, wd in ((F, W), (E, D), (Wt, D)):       # quoins
        for sx in (-1, 1):
            for j in range(3):
                w = 2.2 if (j + (sx > 0)) % 2 else 1.4
                a = sx * wd / 2
                k.slab(S, min(a, a - sx * w), max(a, a - sx * w), j * 2.9 + 0.2, j * 2.9 + 2.7, 0.3, 'stone_light',
                       1.04 if j % 2 else 0.96)
    window(k, E, 0.0, 3.8, 2.4, 2.6, hsh(seed, 7) < 0.6, frame='stone_light')
    window(k, Wt, 0.0, 3.8, 2.4, 2.6, hsh(seed, 8) < 0.4, frame='stone_light')
    tier_roof(k, W, D, wh - 0.5, rh, 1.1, 1.0, 'roof_slate', seed, tiers=4, step=0.38, nx=5, sag=0.25, rag=0.35,
              thick=0.5, lo=0.84, hi=1.1, ridge_m='stone_dark', ridge_r=0.8, barge='stone_light')
    cx = (6.4, -6.4, 6.0, -5.6)[v]
    k.box((cx - 1.7, 1.0, wh), (cx + 1.7, 4.4, rh + 2.8), 'stone', stone_sh(seed + 5, 0.9, 1.05), taper=(0.92, 0.92))
    k.box((cx - 2.0, 0.7, rh + 2.8), (cx + 2.0, 4.7, rh + 3.6), 'stone_light', 1.02)
    k.box((cx - 0.9, 1.8, rh + 3.6), (cx + 0.9, 3.6, rh + 4.5), 'roof_tile', 0.95, taper=(0.8, 0.8))
    return reg(k.obj('wl_house_%d' % (v + 1)), '20 x 14', 'stone house, slate roof, chimney', 'wl_house', 'up', v + 1)


def barn(v):
    """wl_barn: plank walls, shingle roof, double door with X bracing, loft dormer. 28 x 16."""
    k = K()
    W, D, wh, rh = 28.0, 16.0, 10.0, 21.0
    seed = 700 + v
    F, B_, E, Wt = south(-D / 2), north(D / 2), east(W / 2), west(-W / 2)
    pl = lambda p, n: lerp(0.86, 1.08, hsh(seed, round(p.x / 2.3), round(p.y / 2.3)))      # noqa: E731
    k.grid(lambda s, t: F.P(lerp(-W / 2, W / 2, s), lerp(0, wh, t)), 12, 1, 'wood', pl, hint=(0, -1, 0))
    k.grid(lambda s, t: B_.P(lerp(-W / 2, W / 2, s), lerp(0, wh, t)), 4, 1, 'wood', pl, hint=(0, 1, 0))
    for S, sx in ((E, 1), (Wt, -1)):
        k.grid(lambda s, t: S.P(lerp(-D / 2, D / 2, s), lerp(0, wh, t)), 7, 1, 'wood', pl, hint=(sx, 0, 0))
    gables(k, W, D, wh, rh - 1.0, 'wood', 0.9)
    for S, wd in ((F, W), (B_, W), (E, D), (Wt, D)):
        k.slab(S, -wd / 2, wd / 2, 0.0, 1.5, 0.35, 'stone', stone_sh(seed, 0.85, 1.0))
        for sx in (-1, 1):
            a = sx * (wd / 2 - 0.55)
            k.slab(S, a - 0.55, a + 0.55, 1.5, wh, 0.3, 'wood_dark', 1.0)
    du = (-2.5, 2.5, 0.0, -4.0)[v]
    dw, dh = 8.6, 7.4
    k.slab(F, du - dw / 2, du + dw / 2, 0.0, dh, 0.2, 'wood_dark', 1.0)
    k.slab(F, du - dw / 2 - 0.7, du + dw / 2 + 0.7, dh, dh + 1.0, 0.5, 'wood_light', 1.0)
    for sx in (-1, 1):
        a = du + sx * (dw / 2 + 0.35)
        k.slab(F, a - 0.35, a + 0.35, 0.0, dh, 0.5, 'wood_light', 0.95)
        c = du + sx * dw / 4
        hw = dw / 4 - 0.25
        for dx in (-1, 1):       # X bracing on each leaf
            k.slab_poly(F, [(c - dx * hw, 0.4), (c - dx * hw + dx * 0.9, 0.4), (c + dx * hw, dh - 0.4),
                            (c + dx * hw - dx * 0.9, dh - 0.4)][::dx], 0.42, 'wood_light', 1.0 if dx > 0 else 0.92)
    k.slab(F, du - 0.15, du + 0.15, 0.0, dh, 0.45, 'crack', 1.0)
    tier_roof(k, W, D, wh - 0.6, rh, 1.3, 1.4, 'roof_shingle', seed, tiers=4, step=0.45, nx=6, sag=0.8, bulge=0.4,
              rag=0.6, thick=0.6, lo=0.84, hi=1.1, ridge_m='wood_dark', ridge_r=0.9, barge='wood_dark')
    # hay-loft dormer over the door
    lx = du
    k.box((lx - 2.6, -D / 2 - 0.4, wh - 0.5), (lx + 2.6, -D / 2 + 4.5, wh + 4.2), 'wood', 0.98)
    Dm = south(-D / 2 - 0.4)
    k.slab(Dm, lx - 1.5, lx + 1.5, wh + 0.3, wh + 3.6, 0.15, 'wood_dark', 0.9)
    k.slab(Dm, lx - 1.9, lx + 1.9, wh - 0.2, wh + 0.3, 0.5, 'wood_light', 1.0)
    k.extrude([(lx - 3.3, -D / 2 - 1.2, wh + 4.0), (lx, -D / 2 - 1.2, wh + 6.6), (lx + 3.3, -D / 2 - 1.2, wh + 4.0)],
              (0, 6.5, 0), 'roof_shingle', lambda p, n: 0.95 if n.z > 0.2 else 0.75)
    k.beam((lx, -D / 2 - 2.6, wh + 5.7), (lx, -D / 2 - 0.4, wh + 5.7), 0.5, 0.5, 'wood_dark', 1.0)   # hoist beam
    window(k, E, 0.0, 4.5, 2.6, 2.6, False)
    return reg(k.obj('wl_barn_%d' % (v + 1)), '28 x 16', 'plank barn, shingle roof, hay-loft dormer', 'wl_barn', 'up',
               v + 1)


def watch(v):
    """wl_watch: a round stone watchtower under a pointed hat. Circle r 7."""
    k = K()
    seed = 800 + v
    r0, r1, H = 6.7, 5.7, 17.0
    D = Drum(0, 0, r0, r1, H)
    sh = stone_sh(seed, 0.92, 1.06)
    k.lathe((0, 0), [(r0 + 0.7, 0), (r0, 2.0)], 12, 'stone_dark', 1.0)
    k.lathe((0, 0), [(r0, 2.0), (lerp(r0, r1, 0.5), H / 2), (r1, H)], 12, 'stone', sh)
    k.lathe((0, 0), [(r1 + 0.5, H - 1.4), (r1 + 1.1, H - 0.2), (r1 + 1.1, H + 0.3)], 12, 'stone_light', 1.02)
    roof = 'roof_slate' if v % 2 else 'roof_shingle'
    rsh = roof_sh(seed, lo=0.86, hi=1.1)
    apex = H + 12.5
    k.lathe((0, 0), [(8.6, H - 0.9), (8.6, H - 0.3)], 12, roof, 0.62, smooth=False)
    k.lathe((0, 0), [(8.6, H - 0.3), (5.0, H + 4.6)], 12, roof, rsh, smooth=True)
    k.lathe((0, 0), [(5.9, H + 3.8), (5.9, H + 4.3)], 12, roof, 0.62, smooth=False)
    k.lathe((0, 0), [(5.9, H + 4.3), (2.6, H + 8.8), (0.0, apex)], 12, roof, lambda p, n: tuple(c * 1.05 for c in rsh(p, n)),
            smooth=True)
    k.lathe((0, 0), [(r1, H - 0.9), (8.6, H - 0.9)], 12, roof, 0.6, smooth=False)
    k.rock((0, 0, apex + 0.5), (1.5, 1.5, 1.5), seed, 'gold', 1.0, sub=1, jit=0.0, tilt=0.0, smooth=True)
    k.beam((0, 0, apex - 0.8), (0, 0, apex + 0.3), 0.4, 0.4, 'gold', 0.9)
    da = (0.0, -2.2, 2.2, 0.0)[v]
    door(k, D, da, 3.0, 5.6, frame='stone_light')
    wu = (3.8, 3.0, -3.4, -4.2)[v]
    k.slab(D, wu - 0.6, wu + 0.6, 9.5, 12.6, 0.15, 'window_lit', 1.0)
    k.slab(D, wu - 1.1, wu + 1.1, 12.6, 13.3, 0.4, 'stone_light', 1.0)
    k.slab(D, wu - 1.0, wu + 1.0, 8.8, 9.5, 0.4, 'stone_light', 1.0)
    k.slab(D, -wu * 2.2 - 0.5, -wu * 2.2 + 0.5, 11.0, 13.4, 0.15, 'window_dark', 1.0)
    blocks(k, D, -r0 * 2.2, r0 * 2.2, 2.2, H - 2.0, seed + 1, 9, course=3.0, d=0.2,
           avoid=[(da - 2.6, da + 2.6, 0, 7.5), (wu - 1.8, wu + 1.8, 8, 14), (-wu * 2.2 - 1.5, -wu * 2.2 + 1.5, 10, 14)])
    return reg(k.obj('wl_watch_%d' % (v + 1)), 'circle r 7', 'round watchtower, %s cone roof' % (
        'slate' if v % 2 else 'shingle'), 'wl_watch', 'up', v + 1)


def wheel(k, c, r, th, axis='y', m='wood_dark', sh=1.0, flat=False):
    """An 8-sided cart wheel. axis 'y': standing, axle along Y. flat: lying on the ground."""
    tmp = bmesh.new()
    bmesh.ops.create_cone(tmp, cap_ends=True, cap_tris=False, segments=8, radius1=r, radius2=r, depth=th)
    rot = Matrix.Identity(3) if flat else Matrix.Rotation(math.pi / 2, 3, 'X')
    for v in tmp.verts:
        v.co = Vector(c) + rot @ v.co
    k.take(tmp, m, sh)
    hub = bmesh.new()
    bmesh.ops.create_cone(hub, cap_ends=True, cap_tris=False, segments=6, radius1=r * 0.3, radius2=r * 0.3,
                          depth=th + 0.5)
    for v in hub.verts:
        v.co = Vector(c) + rot @ v.co
    k.take(hub, 'wood_light', 1.0)


def cart(v):
    """wl_cart: a two-wheeled hand cart, shaft toward +X. Load: hay (variant 2) or cut stone (variant 1). r 4."""
    k = K()
    seed = 1000 + v
    k.box((-3.6, -2.1, 1.9), (3.2, 2.1, 2.5), 'wood', 0.95)
    for sy in (-1, 1):
        k.box((-3.6, sy * 2.1 - 0.25, 2.5), (3.2, sy * 2.1 + 0.25, 4.0), 'wood', 1.0)
        k.beam((3.2, sy * 1.5, 2.3), (6.6, sy * 1.5, 1.3), 0.45, 0.45, 'wood_light', 1.0)
        wheel(k, (-0.4, sy * 2.75, 1.9), 1.9, 0.5)
    k.box((-3.85, -2.1, 2.5), (-3.35, 2.1, 4.0), 'wood', 0.92)
    k.box((2.95, -2.1, 2.5), (3.45, 2.1, 3.6), 'wood', 0.92)
    k.beam((6.4, -1.8, 1.35), (6.4, 1.8, 1.35), 0.45, 0.45, 'wood_light', 0.95)
    k.beam((3.0, 0, 1.6), (3.3, 0, 0.0), 0.4, 0.4, 'wood_dark', 1.0)       # prop leg
    if v == 1:
        k.rock((-0.2, 0, 4.0), (6.2, 3.9, 2.6), seed, 'thatch', 1.0, sub=1, tilt=0.1, jit=0.1, smooth=True)
        k.rock((1.2, 0.4, 4.9), (3.2, 2.6, 1.4), seed + 1, 'thatch', 1.08, sub=1, tilt=0.2, jit=0.1, smooth=True)
    else:
        for i, (x, y, z, s) in enumerate([(-1.9, -0.6, 3.3, (2.4, 2.0, 1.7)), (0.6, 0.5, 3.4, (2.6, 2.2, 1.9)),
                                          (-0.8, 0.2, 4.7, (2.2, 1.8, 1.3)), (2.2, -0.7, 3.2, (1.6, 1.8, 1.5))]):
            k.rock((x, y, z), s, seed + i, 'stone_light' if i % 2 else 'stone', 1.0 + 0.05 * i, tilt=0.12, jit=0.06)
    return reg(k.obj('wl_cart_%d' % (v + 1), ao=3.0), 'circle r 4', 'hand cart, load of %s' % ('hay' if v else 'cut stone'),
               'wl_cart', 'up', v + 1)


AWN = ('cloth_red', 'cloth_blue', 'cloth_green')


def stall(v):
    """wl_stall: a market stall, counter to the south, striped awning. 12 x 8."""
    k = K()
    seed = 1100 + v
    for sx in (-1, 1):
        k.box((sx * 5.4 - 0.35, -3.6, 0), (sx * 5.4 + 0.35, -2.9, 7.0), 'wood_dark', 1.0)
        k.box((sx * 5.4 - 0.35, 2.9, 0), (sx * 5.4 + 0.35, 3.6, 8.8), 'wood_dark', 1.0)
    k.box((-5.6, -3.7, 0), (5.6, -0.9, 3.4), 'wood', lambda p, n: 1.05 if n.z > 0.5 else 0.92)
    k.box((-5.9, -4.0, 3.4), (5.9, -0.7, 3.9), 'wood_light', 1.0)
    k.box((-5.4, 2.2, 0), (5.4, 3.4, 5.0), 'wood', 0.85)                   # back shelf / crates
    goods = ('goods_orange', 'goods_green', 'goods_red')
    for i in range(5):
        x = -4.4 + i * 2.2
        k.rock((x, -2.4 + 0.5 * (i % 2), 4.5), (1.7, 1.6, 1.3), seed + i, goods[(i + v) % 3], 1.0, jit=0.12, tilt=0.3)
    k.box((-4.9, 2.3, 5.0), (-2.2, 3.3, 6.3), 'wood_light', 0.9)
    k.rock((1.6, 2.8, 5.6), (2.6, 1.2, 1.3), seed + 9, 'cloth_cream', 0.95, sub=1, jit=0.05, tilt=0.1, smooth=True)
    # awning: six stripes, sloping down to the front, a scalloped valance
    n = 6
    x0, x1, yb, yf, zb, zf = -6.6, 6.6, 3.9, -4.6, 9.3, 7.3
    for i in range(n):
        a, b = lerp(x0, x1, i / n), lerp(x0, x1, (i + 1) / n)
        m = AWN[v] if i % 2 == 0 else 'cloth_cream'
        sag = lambda x: 0.35 * (1 - ((x - x0) / (x1 - x0) * 2 - 1) ** 2)      # noqa: E731
        k.extrude([(a, yf, zf - sag(a)), (b, yf, zf - sag(b)), (b, yb, zb), (a, yb, zb)], (0, 0, -0.3), m,
                  lambda p, n: 1.0 if n.z > 0.3 else 0.72)
        k.face([(a, yf - 0.05, zf - sag(a) - 0.1), (b, yf - 0.05, zf - sag(b) - 0.1), ((a + b) / 2, yf - 0.05,
                zf - sag((a + b) / 2) - 1.7)], m, 0.85, hint=(0, -1, 0))
        k.face([(a, yf, zf - sag(a) - 0.1), (b, yf, zf - sag(b) - 0.1), ((a + b) / 2, yf, zf - sag((a + b) / 2) - 1.7)],
               m, 0.6, hint=(0, 1, 0))
    return reg(k.obj('wl_stall_%d' % (v + 1), ao=3.0), '12 x 8', 'market stall, %s-and-cream awning' % AWN[v][6:],
               'wl_stall', 'up', v + 1)


# ---- ruins (state 'down'): flat, readable from above, the boss walks over them

def ruin_patch(k, W, D, seed, grow=1.0):
    R = random.Random(seed)
    n = 12
    ring, inner = [], []
    for i in range(n):
        a = i / n * TAU
        sq = max(abs(math.cos(a)), abs(math.sin(a)))
        r = R.uniform(0.9, 1.08) / (sq ** 0.7)
        ring.append(Vector((math.cos(a) * (W / 2 + grow) * r * 0.82, math.sin(a) * (D / 2 + grow) * r * 0.82, 0.12)))
        inner.append(Vector((math.cos(a + 0.2) * W * 0.3 * r, math.sin(a + 0.2) * D * 0.3 * r, 0.2)))
    for i in range(n):
        k.face([Vector((0, 0, 0.12)), ring[i], ring[(i + 1) % n]], 'char', R.uniform(0.85, 1.15), hint=(0, 0, 1))
        if i % 3 != 1:
            k.face([Vector((0, 0, 0.2)), inner[i], inner[(i + 1) % n]], 'ash', R.uniform(0.8, 1.05), hint=(0, 0, 1))


def fallen_beams(k, W, D, seed, n, mats=('char', 'wood_dark'), maxlen=None, zmax=1.3):
    R = random.Random(seed)
    for i in range(n):
        ln = R.uniform(4.0, maxlen or max(5.0, W / 2))
        a = R.uniform(0, math.pi)
        x, y = R.uniform(-W / 2 + 2, W / 2 - 2), R.uniform(-D / 2 + 1.5, D / 2 - 1.5)
        d = Vector((math.cos(a), math.sin(a), 0)) * ln / 2
        lift = R.uniform(0.0, zmax - 0.6) if i % 3 == 0 else 0.0
        k.beam(Vector((x, y, 0.55)) - d, Vector((x, y, 0.55 + lift)) + d, 0.95, 0.85, mats[i % len(mats)],
               R.uniform(0.85, 1.15))


def ruin_frame(k, W, D, seed, post_m='char', gap=None):
    """Burnt sill beams round the footprint and a few stumps of posts: the plan of the house is still there."""
    R = random.Random(seed)
    for (ax, ay, bx, by) in ((-W / 2, -D / 2, W / 2, -D / 2), (-W / 2, D / 2, W / 2, D / 2),
                             (-W / 2, -D / 2, -W / 2, D / 2), (W / 2, -D / 2, W / 2, D / 2)):
        a, b = Vector((ax, ay, 0.45)), Vector((bx, by, 0.45))
        t0 = 0.0
        while t0 < 1.0:
            t1 = min(1.0, t0 + R.uniform(0.3, 0.55))
            if R.random() < 0.8:
                k.beam(a.lerp(b, t0 + 0.02), a.lerp(b, t1 - 0.03), 0.9, 0.9, 'wood_dark' if R.random() < 0.4 else 'char',
                       R.uniform(0.85, 1.1))
            t0 = t1
    for sx in (-1, 1):
        for sy in (-1, 1):
            if R.random() < 0.8:
                hgt = R.uniform(1.2, 2.6)
                k.box((sx * W / 2 - 0.55, sy * D / 2 - 0.55, 0), (sx * W / 2 + 0.55, sy * D / 2 + 0.55, hgt), post_m,
                      R.uniform(0.9, 1.1), taper=(0.6, 0.7), jit=0.12, seed=seed + sx + sy * 3)


def cottage_down(v):
    k = K()
    W, D = 18.0, 12.0
    seed = 1500 + v
    ruin_patch(k, W, D, seed)
    ruin_frame(k, W, D, seed + 1)
    fallen_beams(k, W, D, seed + 2, 5)
    R = random.Random(seed + 3)
    for i in range(3):       # scorched thatch
        k.rock((R.uniform(-5, 5), R.uniform(-3, 3), 0.5), (R.uniform(3.5, 5.5), R.uniform(2.5, 3.5), 0.9), seed + i,
               'thatch_dark', R.uniform(0.6, 0.85), sub=1, tilt=0.08, smooth=True)
    k.rock((R.uniform(-6, 6), R.uniform(2, 4), 0.8), (2.6, 2.4, 1.6), seed + 7, 'stone', 0.85, tilt=0.2)   # hearth
    return reg(k.obj('wl_cottage_%d__down' % (v + 1), ao=2.0), '18 x 12', 'burnt-out cottage: sill beams, fallen '
               'timbers, scorched thatch (max 2.6 tall)', 'wl_cottage', 'down', v + 1)


def barn_down(v):
    k = K()
    W, D = 28.0, 16.0
    seed = 1600 + v
    ruin_patch(k, W, D, seed)
    ruin_frame(k, W, D, seed + 1)
    fallen_beams(k, W, D, seed + 2, 7, maxlen=12.0)
    R = random.Random(seed + 3)
    for i in range(4):       # fallen shingle panels
        x, y = R.uniform(-9, 9), R.uniform(-4.5, 4.5)
        q = Euler((R.uniform(-0.08, 0.08), R.uniform(-0.08, 0.08), R.uniform(0, TAU))).to_matrix()
        k.box((x - 2.6, y - 1.8, 0.5), (x + 2.6, y + 1.8, 0.9), 'roof_shingle', R.uniform(0.55, 0.8), rot=q)
    k.rock((R.uniform(-8, 8), R.uniform(-4, 4), 0.7), (4.2, 3.4, 1.4), seed + 9, 'thatch', 0.8, sub=1, tilt=0.1,
           smooth=True)                                                    # the hay that did not burn
    return reg(k.obj('wl_barn_%d__down' % (v + 1), ao=2.0), '28 x 16', 'burnt-out barn (max 2.6 tall)', 'wl_barn',
               'down', v + 1)


def cart_down(v):
    k = K()
    seed = 1700 + v
    ruin_patch(k, 8.0, 7.0, seed, grow=0.6)
    R = random.Random(seed)
    wheel(k, (R.uniform(-2.5, -1.5), R.uniform(1.0, 2.0), 0.55), 1.9, 0.5, flat=True)
    q = Euler((0.5, 0.0, R.uniform(0, TAU))).to_matrix()
    tmp_c = (R.uniform(1.0, 2.2), R.uniform(-2.2, -1.2), 1.0)
    k.box((tmp_c[0] - 1.6, tmp_c[1] - 0.25, tmp_c[2] - 0.9), (tmp_c[0] + 1.6, tmp_c[1] + 0.25, tmp_c[2] + 0.9),
          'wood_dark', 1.0, rot=q)                                         # the other wheel, half on edge (a plank)
    fallen_beams(k, 8.0, 6.0, seed + 2, 4, mats=('wood', 'wood_dark', 'wood_light'), maxlen=6.0, zmax=1.0)
    if v == 1:
        k.rock((0.5, 0.3, 0.7), (4.2, 3.4, 1.3), seed + 3, 'thatch', 0.95, sub=1, tilt=0.1, smooth=True)
    else:
        for i in range(3):
            k.rock((R.uniform(-2, 2.5), R.uniform(-2, 2), 0.8), (2.0, 1.7, 1.4), seed + 4 + i,
                   'stone_light' if i % 2 else 'stone', 1.0, tilt=0.3)
    return reg(k.obj('wl_cart_%d__down' % (v + 1), ao=2.0), 'circle r 4', 'smashed cart: a wheel, planks, the spilled '
               'load', 'wl_cart', 'down', v + 1)


def stall_down(v):
    k = K()
    seed = 1800 + v
    W, D = 12.0, 8.0
    ruin_patch(k, W, D, seed, grow=0.6)
    fallen_beams(k, W, D, seed + 2, 5, mats=('wood', 'wood_dark', 'wood_light'), maxlen=7.0, zmax=1.2)
    R = random.Random(seed)
    # the awning lying crumpled: a rag in its colour and a cream scrap
    for i, m in enumerate((AWN[v], 'cloth_cream')):
        cx, cy = (-2.2, 0.6) if i == 0 else (2.6, -1.2)
        a = R.uniform(0, TAU)

        def pt(s, t, cx=cx, cy=cy, a=a, i=i):
            x, y = (s - 0.5) * (5.6 - i * 1.6), (t - 0.5) * (3.8 - i)
            z = 0.75 + 0.5 * math.sin(s * 7 + i) * math.cos(t * 5)
            return Vector((cx + x * math.cos(a) - y * math.sin(a), cy + x * math.sin(a) + y * math.cos(a), z))
        k.grid(pt, 3, 2, m, lambda p, n: lerp(0.75, 1.05, hsh(seed, round(p.x), round(p.y))))
    goods = ('goods_orange', 'goods_green', 'goods_red')
    for i in range(4):
        k.rock((R.uniform(-4.5, 4.5), R.uniform(-3.4, -1.5), 0.6), (1.2, 1.2, 1.0), seed + i, goods[(i + v) % 3], 1.0,
               sub=1, jit=0.03, smooth=True)
    return reg(k.obj('wl_stall_%d__down' % (v + 1), ao=2.0), '12 x 8', 'flattened stall: the awning in a heap, '
               'spilled goods', 'wl_stall', 'down', v + 1)


# ================================================================================================ RUBBLE (pushable)

def stones(v):
    k = K()
    seed = 2000 + v
    lay = [((-1.2, -0.5, 1.2), (3.3, 2.9, 2.4)), ((1.4, 0.6, 1.0), (2.8, 2.5, 2.0)), ((0.3, -1.6, 0.8), (2.2, 2.0, 1.6)),
           ((0.0, 0.4, 2.4), (2.3, 2.0, 1.5))]
    for i, (c, s) in enumerate(lay):
        q = Matrix.Rotation(v * 2.1, 3, 'Z')
        c2 = q @ Vector(c)
        k.rock(c2, s, seed + i, 'stone_light' if i in (3, 1) else 'stone', 0.92 + 0.06 * i, sub=1, tilt=0.5, jit=0.1)
    if v == 2:
        k.beam((-3.0, 1.8, 0.5), (2.6, 2.6, 1.6), 0.7, 0.7, 'wood', 1.0)
    return reg(k.obj('wl_stones_%d' % (v + 1), ao=2.0), 'circle r 3', 'heap of four broken stones'
               + (' and a stick' if v == 2 else ''), 'wl_stones', 'down', v + 1)


def timber(v):
    k = K()
    seed = 2100 + v
    a = (0.5, 2.2, 1.3)[v]
    d1 = Vector((math.cos(a), math.sin(a), 0)) * 3.6
    d2 = Vector((math.cos(a + 1.25), math.sin(a + 1.25), 0)) * 3.2
    k.beam(Vector((0, 0, 0.65)) - d1, Vector((0, 0, 0.65)) + d1, 1.25, 1.2, 'wood', 1.0)
    k.beam(Vector((0.3, 0.2, 1.3)) - d2, Vector((0.3, 0.2, 2.2)) + d2, 1.2, 1.15, 'wood_light', 0.95)
    for sgn in (-1, 1):
        e = Vector((0, 0, 0.65)) + d1 * sgn
        k.rock(e, (0.5, 1.2, 1.15), seed + sgn, 'splinter', 1.0, tilt=0.0, jit=0.2)
    s = Vector((math.cos(a + 2.4), math.sin(a + 2.4), 0)) * 2.2
    k.face([s + Vector((0, 0, 0.2)), s * 1.9 + Vector((0.5, 0.3, 0.9)), s * 1.1 + Vector((0.9, -0.5, 0.25))], 'splinter',
           1.0, hint=(0, 0, 1))
    k.face([s + Vector((0, 0, 0.2)), s * 1.9 + Vector((0.5, 0.3, 0.9)), s * 1.1 + Vector((0.9, -0.5, 0.25))], 'splinter',
           0.8, hint=(0, 0, -1))
    return reg(k.obj('wl_timber_%d' % (v + 1), ao=2.0), 'circle r 3', 'two crossed beams and a splinter', 'wl_timber',
               'down', v + 1)


def block(v):
    k = K()
    seed = 2200 + v
    q = Matrix.Rotation((0.15, -0.35, 0.6)[v], 3, 'Z')
    k.box((-3.2, -2.7, 0), (3.2, 2.7, 4.3), 'stone', lambda p, n: 1.14 if n.z > 0.7 else (1.0 if n.y < 0 else 0.86),
          rot=q, jit=0.2, seed=seed, taper=(0.95, 0.95))
    S = Plane(q @ Vector((0, -2.72, 0)), q @ Vector((1, 0, 0)), q @ Vector((0, -1, 0)))
    k.patch(S, [(-2.6, 0.9), (2.6, 0.9), (2.6, 1.15), (-2.6, 1.15)], 0.12, 'stone_dark', 0.9)      # a tooled margin
    k.rock(q @ Vector(((2.6, -2.2, 4.0), (-2.7, -2.3, 3.9), (2.4, 2.3, 4.0))[v]), (1.5, 1.4, 1.3), seed + 1, 'stone_light',
           1.1, tilt=0.6)                                                                            # a chipped corner
    if v == 1:
        k.rock((3.6, -1.2, 0.5), (1.4, 1.2, 1.0), seed + 2, 'stone_light', 1.0, tilt=0.5)
    return reg(k.obj('wl_block_%d' % (v + 1), ao=2.0), 'circle r 3.5', 'one cut ashlar block', 'wl_block', 'down', v + 1)


# ================================================================================================ MOAT AND BANK

def moat_fill(v):
    """A filled water cell (6 x 6): a pad of rubble just above the water. Square on purpose: grid-true."""
    k = K()
    seed = 2300 + v
    R = random.Random(seed)
    k.box((-2.85, -2.85, -2.0), (2.85, 2.85, 0.9), 'stone_dark', lambda p, n: 0.95 if n.z > 0.5 else 0.75,
          taper=(0.9, 0.9), jit=0.15, seed=seed)
    mats = ('stone', 'stone_dark', 'wood', 'stone_light', 'wood_dark', 'stone')
    for i in range(6):
        x, y = -1.7 + (i % 3) * 1.7 + R.uniform(-0.3, 0.3), -0.95 + (i // 3) * 1.9 + R.uniform(-0.3, 0.3)
        if mats[(i + v) % 6].startswith('wood'):
            a = R.uniform(0, math.pi)
            d = Vector((math.cos(a), math.sin(a), 0)) * 1.5
            k.beam(Vector((x, y, 1.15)) - d, Vector((x, y, 1.25)) + d, 0.7, 0.6, mats[(i + v) % 6], R.uniform(0.9, 1.1))
        else:
            k.rock((x, y, 1.1), (R.uniform(1.6, 2.2), R.uniform(1.5, 2.0), R.uniform(0.9, 1.5)), seed + i,
                   mats[(i + v) % 6], R.uniform(0.9, 1.1), tilt=0.35)
    return reg(k.obj('moat_fill_%d' % (v + 1), shade=True, ao=1.0), '6 x 6 (one water cell)',
               'rubble pad for a filled cell (g.water.a == 2); top at +1.7, skirt down to -2 under the water')


def bridge_pile(v):
    k = K()
    seed = 2400 + v
    H = (5.2, 3.6)[v]
    lean = Vector(((0.5, -0.9)[v], (0.2, 0.4)[v], 0))
    for i in range(3):
        z0, z1 = H * i / 3, H * (i + 1) / 3
        c0, c1 = lean * (z0 / H), lean * (z1 / H)
        tmp = bmesh.new()
        bmesh.ops.create_cone(tmp, cap_ends=True, cap_tris=False, segments=6, radius1=1.1 - 0.05 * i,
                              radius2=1.05 - 0.05 * i, depth=z1 - z0 + 3.0 * (i == 0))
        for vv in tmp.verts:
            t = (vv.co.z > 0)
            vv.co = Vector((vv.co.x, vv.co.y, 0)) + (c1 if t else c0) + Vector((0, 0, z1 if t else (z0 - 3.0 * (i == 0))))
        k.take(tmp, 'wood_dark' if i < 2 else 'wood', lambda p, n: 1.2 if n.z > 0.7 else lerp(0.8, 1.0, hsh(seed, i)))
    k.lathe((0, 0), [(1.75, 0.05), (1.3, 0.9)], 6, 'moss', 0.9, smooth=True)
    if v == 1:
        k.rock(lean + Vector((0.2, 0, H + 0.25)), (1.2, 1.5, 0.9), seed, 'splinter', 0.95, tilt=0.5, jit=0.25)
    return reg(k.obj('bridge_pile_%d' % (v + 1), ao=1.5), '2 across', 'old bridge pile, %.1f tall (3 more under the '
               'water line)' % H)


def reeds(v):
    k = K()
    seed = 2500 + v
    R = random.Random(seed)
    n = (6, 8)[v]
    for i in range(n):
        a = R.uniform(0, TAU)
        r = R.uniform(0.0, 1.2)
        base = Vector((math.cos(a) * r, math.sin(a) * r, 0))
        hgt = R.uniform(4.0, 6.2)
        ld = Vector((math.cos(a + 0.5), math.sin(a + 0.5), 0))
        lean = R.uniform(0.1, 0.35)
        side = Vector((-ld.y, ld.x, 0))
        rows = []
        for j in range(3):
            t = j / 3
            p = base + Vector((0, 0, hgt * t)) + ld * lean * hgt * t * t
            w = 0.55 * (1 - t * 0.6)
            rows.append((p - side * w / 2, p + side * w / 2))
        tip = base + Vector((0, 0, hgt)) + ld * lean * hgt
        sh = R.uniform(0.82, 1.1)
        for j in range(2):
            for hint in (1, -1):
                k.face([rows[j][0], rows[j][1], rows[j + 1][1], rows[j + 1][0]], 'reed', sh * (1.0 if hint > 0 else 0.8),
                       hint=side.cross(Vector((0, 0, 1))) * hint, smooth=True)
        for hint in (1, -1):
            k.face([rows[2][0], rows[2][1], tip], 'reed', sh * (1.05 if hint > 0 else 0.85),
                   hint=side.cross(Vector((0, 0, 1))) * hint, smooth=True)
        if v == 1 and i % 2 == 0:
            k.beam(tip - Vector((0, 0, 1.6)), tip + Vector((0, 0, 0.2)), 0.5, 0.5, 'reed_head', 1.0)
    return reg(k.obj('reeds_%d' % (v + 1), shade=False), '~2.5 across', 'reeds %s, 4-6 tall (double-sided blades)' % (
        'with brown heads' if v else 'plain'))


def lily_pad():
    k = K()
    n = 9
    ring = [Vector((math.cos(i / n * TAU * 0.9 + 0.3) * 1.6, math.sin(i / n * TAU * 0.9 + 0.3) * 1.25, 0.12))
            for i in range(n + 1)]
    for i in range(n):
        k.face([Vector((0, 0, 0.16)), ring[i], ring[i + 1]], 'lily', 0.9 + 0.2 * (i % 2), hint=(0, 0, 1))
    k.rock((0.5, 0.35, 0.45), (0.8, 0.8, 0.6), 1, 'petal_white', 1.0, sub=1, jit=0.02, smooth=True)
    return reg(k.obj('lily_pad', shade=False), '3.2 x 2.5', 'lily pad with a white bud, lies on the water')


def landing():
    """The drawbridge's outer landing: cut stone slabs, 31 x 13, centred world (861, 77)."""
    k = K()
    R = random.Random(26)
    nx, ny = 5, 2
    for i in range(nx):
        for j in range(ny):
            x0, x1 = -15.5 + i * 6.2, -15.5 + (i + 1) * 6.2
            y0, y1 = -6.5 + j * 6.5, -6.5 + (j + 1) * 6.5
            off = 1.5 if j else 0.0
            x0, x1 = max(-15.5, x0 + off), min(15.5, x1 + off) if i < nx - 1 else 15.5
            if i == 0:
                x0 = -15.5
            k.box((x0 + 0.15, y0 + 0.15, -0.5), (x1 - 0.15, y1 - 0.15, R.uniform(0.55, 0.85)), 'stone',
                  (lambda s: (lambda p, n: s if n.z > 0.5 else s * 0.78))(R.uniform(0.92, 1.1)), jit=0.06,
                  seed=i * 3 + j)
    k.box((-15.5, -6.5, -0.5), (15.5, 6.5, 0.35), 'stone_dark', 0.8)
    return reg(k.obj('drawbridge_landing', ao=0.5), '31 x 13', 'cut-stone slab where the drawbridge lands, 0.85 tall; '
               'place at world (861, 77)')


def chain_post():
    k = K()
    k.box((-1.1, -1.1, 0), (1.1, 1.1, 4.4), 'stone', stone_sh(3, 0.92, 1.02), taper=(0.85, 0.85))
    k.box((-1.3, -1.3, 4.4), (1.3, 1.3, 5.2), 'stone_light', 1.05, taper=(0.7, 0.7))
    k.beam((0, -1.2, 3.4), (0, -1.9, 2.4), 0.35, 0.35, 'metal_dark', 1.0)
    k.beam((0, -1.9, 2.4), (0, -1.3, 1.6), 0.35, 0.35, 'metal_dark', 0.9)
    return reg(k.obj('chain_post', ao=2.0), '2 x 2', 'drawbridge chain post, 5.2 tall; two of them at world (847, 72) '
               'and (874, 72)')


# ================================================================================================ BALLISTA

def ballista():
    """Sits on a tower's platform (tower local (0, cy, 36.5); see README). Points along +X; origin at its pivot."""
    k = K()
    k.lathe((0, 0), [(2.5, 0.0), (2.5, 0.5)], 8, 'wood_dark', 0.9, smooth=False, cap_top=True)
    k.box((-0.7, -0.7, 0.5), (0.7, 0.7, 1.6), 'wood_dark', 1.0)
    for sy in (-1, 1):
        k.beam((-2.4, sy * 1.6, 0.4), (0.4, sy * 0.6, 1.9), 0.5, 0.5, 'wood', 0.95)
    k.box((-4.6, -0.55, 1.5), (4.4, 0.55, 2.15), 'wood', lambda p, n: 1.08 if n.z > 0.5 else 0.92)
    k.box((-4.6, -0.75, 2.15), (-3.3, 0.75, 2.6), 'wood_dark', 1.0)
    for sy in (-1, 1):
        k.beam((3.3, sy * 0.4, 2.0), (2.5, sy * 2.6, 2.05), 0.6, 0.7, 'wood_light', 1.0)
        k.beam((2.5, sy * 2.6, 2.05), (1.2, sy * 4.5, 2.05), 0.5, 0.6, 'wood_light', 0.95)
        k.beam((1.2, sy * 4.5, 2.05), (-3.2, sy * 0.25, 2.4), 0.2, 0.2, 'splinter', 1.0)
        k.beam((-4.0, sy * 0.9, 1.9), (-4.0, sy * 2.2, 1.9), 0.4, 0.4, 'metal_dark', 1.0)      # winch handles
        k.box((3.0, sy * 0.75 - 0.2, 1.5), (3.6, sy * 0.75 + 0.2, 2.5), 'metal_dark', 1.0)
    k.beam((-3.2, 0, 2.4), (4.6, 0, 2.4), 0.42, 0.42, 'wood_dark', 1.0)                         # the bolt on the rail
    tmp = bmesh.new()
    bmesh.ops.create_cone(tmp, cap_ends=True, cap_tris=True, segments=4, radius1=0.62, radius2=0.0, depth=1.7)
    q = Matrix.Rotation(math.pi / 2, 3, 'Y')
    for v in tmp.verts:
        v.co = Vector((5.4, 0, 2.4)) + q @ v.co
    k.take(tmp, 'metal_dark', 1.1)
    for v in k.bm.verts:
        v.co *= 1.25
    return reg(k.obj('ballista', ao=1.0), '13.5 long x 11.5 wide', 'tower ballista, 3.7 tall, loaded; faces +X, origin at '
               'the pivot: aim it with rotation.y')


def ballista_bolt():
    """Projectile: centred on its middle, points along +X (like props.glb's arrow)."""
    k = K()
    tmp = bmesh.new()
    bmesh.ops.create_cone(tmp, cap_ends=True, cap_tris=False, segments=6, radius1=0.45, radius2=0.45, depth=9.0)
    q = Matrix.Rotation(math.pi / 2, 3, 'Y')
    for v in tmp.verts:
        v.co = Vector((-1.0, 0, 0)) + q @ v.co
    k.take(tmp, 'wood', 1.0)
    tmp = bmesh.new()
    bmesh.ops.create_cone(tmp, cap_ends=True, cap_tris=True, segments=4, radius1=0.95, radius2=0.0, depth=2.2)
    for v in tmp.verts:
        v.co = Vector((4.5, 0, 0)) + q @ v.co
    k.take(tmp, 'metal_dark', 1.15)
    for i in range(3):
        a = i / 3 * TAU + 0.5
        d = Vector((0, math.cos(a), math.sin(a)))
        pts = [Vector((-5.5, 0, 0)) + d * 0.3, Vector((-5.7, 0, 0)) + d * 1.5, Vector((-3.6, 0, 0)) + d * 1.3,
               Vector((-2.8, 0, 0)) + d * 0.3]
        nrm = Vector((1, 0, 0)).cross(d)
        k.face(pts, 'splinter', 1.0, hint=nrm)
        k.face(pts, 'splinter', 0.85, hint=-nrm)
    ob = k.obj('ballista_bolt', shade=False)
    return reg(ob, '11 long', 'ballista bolt, iron head, three vanes; centred on its middle, +X = flight direction')


# ================================================================================================ THE CITY BEHIND

def city_house(v):
    """Backdrop houses for inside the wall: plain boxes with steep roofs and lamp-lit windows on the south side."""
    k = K()
    seed = 3000 + v
    W, D, wh, rh = ((13.0, 11.0, 17.0, 27.0), (15.0, 12.0, 21.0, 32.0), (12.0, 12.0, 14.0, 24.0))[v]
    wall = ('plaster', 'stone', 'plaster')[v]
    roof = ('roof_tile', 'roof_slate', 'thatch_dark')[v]
    k.box((-W / 2, -D / 2, 0), (W / 2, D / 2, wh), wall, lambda p, n: 0.98 if n.y < -0.5 else 0.84)
    F = south(-D / 2)
    if v == 1:      # gable to the street
        for sy in (-1, 1):
            k.face([(-W / 2, sy * D / 2, wh), (W / 2, sy * D / 2, wh), (0, sy * D / 2, rh - 1.0)], wall, 0.95,
                   hint=(0, sy, 0))
        k.extrude([(-W / 2 - 1.2, -D / 2 - 1.0, wh - 1.0), (0, -D / 2 - 1.0, rh), (W / 2 + 1.2, -D / 2 - 1.0, wh - 1.0)],
                  (0, D + 2.0, 0), roof, lambda p, n: (1.0 if n.x < 0 else 0.85) if n.z > 0.1 else 0.7)
        window(k, F, 0.0, wh + 2.0, 2.2, 2.6, True, frame='stone_light')
    else:
        gables(k, W, D, wh, rh - 1.0, wall, 0.9)
        tier_roof(k, W, D, wh - 0.6, rh, 1.2, 1.0, roof, seed, tiers=3, step=0.5, nx=3, sag=0.3,
                  bulge=0.6 if v == 2 else 0.0, rag=0.6 if v == 2 else 0.2, thick=0.6)
    if v != 1:
        for sx in (-1, 1):
            k.slab(F, sx * (W / 2 - 0.5) - 0.5, sx * (W / 2 - 0.5) + 0.5, 0, wh, 0.2, 'wood_dark', 1.0)
        k.slab(F, -W / 2, W / 2, wh * 0.5 - 0.4, wh * 0.5 + 0.4, 0.2, 'wood_dark', 1.0)
    for i, (u, z) in enumerate([(-3.4, 3.0), (3.4, 3.0), (-3.4, wh * 0.5 + 2.4), (3.4, wh * 0.5 + 2.4)]):
        lit = hsh(seed, i) < 0.6
        k.slab(F, u - 1.2, u + 1.2, z, z + 2.8, 0.15, 'window_lit' if lit else 'window_dark', 1.0)
    cx = (3.5, -4.5, -3.0)[v]
    k.box((cx - 1.3, 1.0, wh), (cx + 1.3, 3.6, rh + 1.5), 'stone', 0.92, taper=(0.9, 0.9))
    k.box((cx - 1.6, 0.7, rh + 1.5), (cx + 1.6, 3.9, rh + 2.2), 'stone_light', 1.0)
    return reg(k.obj('city_house_%d' % (v + 1)), '%d x %d' % (W, D), 'backdrop house, %d tall, %s roof' % (
        rh, roof.replace('roof_', '').replace('_dark', '')))


def city_spire():
    k = K()
    w, hb = 4.6, 34.0
    k.box((-w, -w, 0), (w, w, hb), 'stone', stone_sh(31, 0.9, 1.04), taper=(0.9, 0.9))
    F = south(-w * 0.93)
    k.slab_poly(F, [(-1.1, 22.0), (1.1, 22.0), (1.1, 26.5), (0, 28.0), (-1.1, 26.5)], 0.35, 'window_lit', 1.0)
    k.slab(F, -1.6, 1.6, 21.2, 22.0, 0.6, 'stone_light', 1.0)
    k.box((-w * 0.95 - 0.5, -w * 0.95 - 0.5, hb), (w * 0.95 + 0.5, w * 0.95 + 0.5, hb + 1.4), 'stone_light', 1.0)
    k.lathe((0, 0), [(5.6, hb + 1.4), (3.0, hb + 10.0), (0.0, hb + 24.0)], 8, 'roof_slate', roof_sh(32, lo=0.88, hi=1.08),
            a0=TAU / 16, a1=TAU + TAU / 16)
    k.rock((0, 0, hb + 24.4), (1.5, 1.5, 1.5), 3, 'gold', 1.0, sub=1, jit=0.0, tilt=0.0, smooth=True)
    return reg(k.obj('city_spire'), '10 x 10', 'backdrop church spire, 59 tall, slate, gold tip, one lit window')


def city_keep():
    k = K()
    W, D, H = 32.0, 22.0, 50.0
    k.box((-W / 2, -D / 2, 0), (W / 2, D / 2, H), 'stone', stone_sh(41, 0.9, 1.02))
    F = south(-D / 2)
    k.slab(F, -W / 2, W / 2, H - 4.5, H - 3.0, 0.8, 'stone_light', 1.0)
    for i in range(6):
        cx = -W / 2 + 2.9 + i * 5.25
        k.box((cx - 1.7, -D / 2 - 0.5, H), (cx + 1.7, -D / 2 + 2.0, H + 4.0), 'stone', lambda p, n: 1.1 if n.z > 0.5 else
              0.98, taper=(0.9, 0.9))
    k.box((-W / 2, -D / 2 + 2.0, H - 0.1), (W / 2, D / 2, H + 1.6), 'stone', 0.9)
    for sx in (-1, 1):
        cc = (sx * W / 2, -D / 2)
        k.lathe(cc, [(4.6, 0), (4.4, H + 5.0)], 8, 'stone', stone_sh(42, 0.9, 1.04))
        k.lathe(cc, [(5.4, H + 5.0), (5.4, H + 7.5)], 8, 'stone_light', 1.0)
        k.lathe(cc, [(4.4, H + 5.0), (5.4, H + 5.0)], 8, 'crack', 1.0, smooth=False)
        k.lathe(cc, [(5.6, H + 7.5), (0.0, H + 17.0)], 8, 'roof_slate', roof_sh(43 + sx))
    for i, (u, z) in enumerate([(-8, 30), (0, 30), (8, 30), (-8, 18), (8, 18), (0, 40)]):
        lit = i not in (1, 4)
        k.slab_poly(F, [(u - 1.2, z), (u + 1.2, z), (u + 1.2, z + 3.6), (u, z + 5.0), (u - 1.2, z + 3.6)], 0.3,
                    'window_lit' if lit else 'window_dark', 1.0)
    k.beam((0, 0, H + 1.6), (0, 0, H + 13.0), 0.5, 0.5, 'wood_dark', 1.0)
    k.extrude([(0.3, 0, H + 12.6), (7.0, 0, H + 11.8), (5.0, 0, H + 10.6), (7.0, 0, H + 9.2), (0.3, 0, H + 8.6)],
              (0, 0.3, 0), 'cloth_red', 1.0)
    return reg(k.obj('city_keep'), '32 x 22', 'backdrop castle keep, 54 to the merlons, turrets to 67, flag to 63; '
               'stands behind the gate (world x 860)')


# ================================================================================================ build all

def build_all():
    for st in range(4):
        curtain(st)
    breach('wl_curtain__stage4', CUR_L, 51, 'curtain', 'breached curtain: low rubble the boss walks over')
    for st in range(4):
        curtain(st, postern=True)
    breach('wl_curtain_postern__stage4', CUR_L, 52, 'curtain', 'breached postern section')
    for st in range(4):
        tower(st)
    breach('wl_tower__stage4', 24.0, 53, 'tower', 'breached tower: rubble and two lumps of the drum')
    for st in range(4):
        tower(st, banner=True)
    breach('wl_tower_banner__stage4', 22.0, 54, 'tower', 'breached gate tower')
    for st in range(4):
        gate(st)
    breach('wl_gate__stage4', GATE_L, 55, 'gate', 'breached gate: rubble, drawbridge planks, bent portcullis')
    ivy(0)
    ivy(1)
    stub('wall_stub_l', 1, 61)
    stub('wall_stub_r', -1, 62)
    for v in range(4):
        cottage(v)
    for v in range(4):
        cottage_down(v)
    for v in range(4):
        house(v)
    for v in range(4):
        barn(v)
    for v in range(4):
        barn_down(v)
    for v in range(4):
        watch(v)
    for v in range(2):
        cart(v)
    for v in range(2):
        cart_down(v)
    for v in range(3):
        stall(v)
    for v in range(3):
        stall_down(v)
    for fn in (stones, timber, block):
        for v in range(3):
            fn(v)
    for v in range(4):
        moat_fill(v)
    for v in range(2):
        bridge_pile(v)
    for v in range(2):
        reeds(v)
    lily_pad()
    landing()
    chain_post()
    ballista()
    ballista_bolt()
    for v in range(3):
        city_house(v)
    city_spire()
    city_keep()
    return OBJS


def stats(ob):
    me = ob.data
    xs = [v.co.x for v in me.vertices]
    ys = [v.co.y for v in me.vertices]
    zs = [v.co.z for v in me.vertices]
    return dict(tris=C.tri_count(ob), x=(min(xs), max(xs)), y=(min(ys), max(ys)), z=(min(zs), max(zs)),
                mats=[m.name for m in me.materials])


def write_readme(objs, total):
    size = os.path.getsize(OUT)
    rows = []
    for o in objs:
        s = stats(o)
        i = INFO[o.name]
        rows.append('| `%s` | %s | %.0f x %.0f x %.1f | %d | %s | %s |' % (
            o.name, i['foot'], s['x'][1] - s['x'][0], s['y'][1] - s['y'][0], s['z'][1], s['tris'],
            ' '.join(s['mats']), i['note']))
    mats = '\n'.join('| `%s` | %s | %s |' % (n, v[0], ('emissive %s x %.1f' % (v[3], v[4])) if len(v) > 3 else '')
                     for n, v in PAL.items())
    crit = ''
    if os.path.exists(README):
        old = open(README, encoding='utf-8').read()
        a, b = old.find('<!-- critter:begin'), old.find('<!-- critter:end -->')
        if a >= 0 and b > a:
            crit = old[a:b + len('<!-- critter:end -->')]
    if not crit:
        crit = '<!-- critter:begin -->\n## critter_evil_cow.glb\n\n(run `blender/critters_wall.py` to fill this in)\n<!-- critter:end -->'
    text = README_TEXT.replace('@@ROWS@@', '\n'.join(rows)).replace('@@MATS@@', mats).replace('@@CRITTER@@', crit)
    text = text.replace('@@N@@', str(len(objs))).replace('@@TRIS@@', str(total)).replace('@@BYTES@@', '%d' % size)
    text = text.replace('@@MB@@', '%.2f' % (size / 1048576))
    open(README, 'w', encoding='utf-8', newline='\n').write(text)


README_TEXT = r'''# Level 5, THE CITY WALL: `env_wall.glb`, `critter_evil_cow.glb`

Written by `blender/env_wall.py` (this file is regenerated on every build; the critter section is written by
`blender/critters_wall.py`). Everything is procedural and seeded: a rebuild gives the same meshes. Never hand-edit
the GLBs.

```sh
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_wall.py        # env_wall.glb + this README
"$B" --background --factory-startup --python the-endgame-is-3d/blender/critters_wall.py   # critter_evil_cow.glb
# previews (not used by the game): sheets = curtain,tower,gate,buildings,small,city,scene,scene2 (default all)
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_wall_stage.py -- <outdir> [sheets]
"$B" --background --factory-startup --python the-endgame-is-3d/blender/critters_wall.py -- --preview <outdir>
```

`env_wall.glb`: **@@N@@ objects, @@TRIS@@ triangles, @@BYTES@@ bytes (@@MB@@ MB)**. Each object is a separate node at
the origin; pick them by name and instance them. `env_wall_stage.py` `scene()` is a working Python copy of how the
level goes together (wall ring, stubs, ballistae, town, moat dressing, the city behind).

## Conventions

- 1 unit = 1 world px. World x -> three X, world y (south) -> three Z, up = three Y. A model's 2D front (its south
  face) looks toward +Z in three (Blender -Y): place everything with `rotation.y = 0` unless a note says otherwise.
- Origin = centre of the rules' footprint, on the ground (`p.x, p.y` goes straight in). Exceptions:
  `ballista_bolt` is centred on its middle and points along +X; `ballista` has its origin at its pivot and points
  along +X; `wall_stub_l/r`, `wall_ivy_*` (see the wall notes).
- Each object has one primitive per material it uses (2..10, see the table). If that is too many instanced batches,
  bake `material.color` into the vertex colours on load and draw each model with one toon material (keep
  `window_lit` apart: it is emissive).
- Colour: role-named materials with a plain base colour x `COLOR_0` (near-white shading: top light, ground AO, soft
  mottling, a green damp band at the wall's foot). No textures, no UVs. Masonry, wood and roofs are flat shaded on
  purpose; drums, cone roofs, thatch lumps and moss are smooth.
- Scale. Footprints are the rules' footprints exactly (they are the colliders); heights follow SPEC-FULL, a little
  squat because these footprints are small: cottage walls 8.6 / ridge 16.8 (chimney 18.4), house 9.6 / 19 (chimney
  23), barn 10 / 21.5, watchtower 17 + hat = 30.8, stall 9.3, cart 5.5..5.8. Roofs overhang the footprint by 1..2.
- Everything a unit walks over is low: ruins (`__down`) at most 2.6, breaches at most ~3 in the middle of the gap
  (up to 8.7 at the two ends), the landing 0.85, moat fill 2.1.

## The table: rules kind -> state / variant -> object

`v(n) = p.seed % n + 1`.

| rules kind | which | state | object |
|---|---|---|---|
| `wl_curtain` | a plain section | `up`, stage 0 / 1 / 2 / 3 | `wl_curtain`, `wl_curtain__stage1`, `__stage2`, `__stage3` |
| | | breached (not `up`) | `wl_curtain__stage4` (+ `wall_stub_l`, `wall_stub_r`, see below) |
| `wl_curtain` | `s.postern` (section 9) | stage 0..3 / breached | `wl_curtain_postern`, `wl_curtain_postern__stage1..3`, `wl_curtain_postern__stage4` |
| `wl_tower` | plain (`p.w` 24) | stage 0..3 / breached | `wl_tower`, `wl_tower__stage1..3`, `wl_tower__stage4` |
| `wl_tower` | `s.banner` (`p.w` 22, the two at the gate) | stage 0..3 / breached | `wl_tower_banner`, `wl_tower_banner__stage1..3`, `wl_tower_banner__stage4` |
| `wl_gate` | | stage 0..3 / breached | `wl_gate`, `wl_gate__stage1..3`, `wl_gate__stage4` |
| `wl_cottage` | | `up` | `wl_cottage_<v(4)>` |
| | | `down` (burnable ruin) | `wl_cottage_<v(4)>__down` |
| `wl_house` | | `up` | `wl_house_<v(4)>` (no ruin: `up` -> `gone`, leaves 3 `wl_stones`) |
| `wl_barn` | | `up` / `down` | `wl_barn_<v(4)>` / `wl_barn_<v(4)>__down` |
| `wl_watch` | | `up` | `wl_watch_<v(4)>` (2 and 4 slate, 1 and 3 shingle, as in 2D; no ruin, leaves 3 `wl_block`) |
| `wl_cart` | | `up` / `down` | `wl_cart_<v(2)>` (1 cut stone, 2 hay, as in 2D) / `wl_cart_<v(2)>__down` |
| `wl_stall` | | `up` / `down` | `wl_stall_<v(3)>` (1 red, 2 blue, 3 green, as in 2D) / `wl_stall_<v(3)>__down` |
| `wl_stones` | | `down` (their only state), `carried` | `wl_stones_<v(3)>` (3 has the stick) |
| `wl_timber` | | `down`, `carried` | `wl_timber_<v(3)>` |
| `wl_block` | | `down`, `carried` | `wl_block_<v(3)>` |
| critter `evil_cow` | | | `critter_evil_cow.glb` |
| critter `chicken` | | | not here: the farms set |

The 2D picks a ruin's look with `seed % 3`; here a ruin uses the same variant number as its intact model, so one
rule (`v(n)`) serves both states. `gone` shows nothing (the engine's scorch decal from `g.ashes`). There is no
`burnt` model: darken the instance by `burnT / burnTime` as the 2D does, for intact and `__down` alike.

Wall stage (the 2D's `stageOf`, not exported by the rules; read it through `g.map.wall[i].prop`, never by scanning
`g.props`): `p.state !== 'up'` -> 4; else with `f = p.hp / p.maxhp`: `> 0.8` -> 0, `> 0.55` -> 1, `> 0.3` -> 2,
else 3.

## The wall

The rules' prop is `P.addProp(g, kind, (x0 + x1) / 2, 21, { w: x1 - x0, h: 42 })`: a rect over world y 0..42. The
models share that origin, so **put a section at `(p.x, 21)`**; its south face (the one the boss bashes) is then on
world y 42 and the wall body runs north to y 28. Nothing is modelled north of the back parapet: the city behind is
yours to dress (see "The city behind").

| piece | nominal width | scale x | face (world y) | walk / platform | parapet sill | merlon tops | rules' shot height |
|---|---|---|---|---|---|---|---|
| `wl_curtain*` | 40 | `p.w / 40` (0.925 .. 1.075) | 42, foot batters out to 43.7 (moss to 44) | 30 | 31.6 | 36 | 32 |
| `wl_gate*` | 26 | 1 | 44 (2 proud), foot to 45.5 (moss to 47) | 30.5 | 32.2 | 37 | 32 |
| `wl_tower*` | 24 | 1 | drum r 12 centred on world y 33: front at 45, foot ring to 46.8 (moss to 48) | 36.5 | 37.6 | 43.5 | 38 |
| `wl_tower_banner*` | 22 | 1 | drum r 11 centred on world y 34: front at 45 | 36.5 | 37.6 | 43.5 | 38 |

- Shots leave from `(shooter.x, 40, 32 | 38)`: that is the parapet line at chest height on the curtain and gate,
  and just above the crenel sill on the towers. Nobody is modelled on the wall (nobody is drawn in 2D).
- The towers stand 3 px proud of the curtain face, into the moat (the boss's snout can touch them; its collider
  stops at y 42 + its radius).
- Damage stages are whole models (same origin, swap the instance): stage 1 two cracks; stage 2 four cracks and a
  merlon knocked off (pale stump); stage 3 six cracks, two merlons off and a hole in the face showing the dark
  core. The gate instead splinters its drawbridge: stage 1 dark splits; stage 2 two boards broken, the portcullis
  shows; stage 3 four boards broken, one chain hanging, a band gone. `hitT` flash and the far-bank "does not count"
  spark are the engine's.
- **Breach (stage 4)** = a low carpet of rubble across the section (it spills 3.5 px into the moat and 4 px behind
  the wall line; at most ~3 tall in the middle so the boss walks through, higher at the two ends), blocks, and for
  the gate planks and a bent bit of portcullis, for towers two lumps of drum. Scale x like the standing piece.
  The broken wall ends are separate so that a side whose neighbour is also down has none:
  `wall_stub_l` goes at `(p.x - p.w / 2, 21)` unless `s.openL` (or `s.prev` is breached), `wall_stub_r` at
  `(p.x + p.w / 2, 21)` unless `s.openR`. Do not scale them. They step down into the gap (27 -> 18 -> 9 tall,
  5.2 wide), so a 22-wide tower breach keeps an 11.6 px clear gap.
- `ballista` (an invention: 2D only has the sound and the bolt): one per standing tower, at the tower's drum centre
  on the platform: three position `(p.x, 36.5, 33)` for `wl_tower`, `(p.x, 36.5, 34)` for `wl_tower_banner`. It
  points along +X; `rotation.y = -atan2(dy, dx)` toward its target (resting: south, `rotation.y = -PI / 2`). Hide
  it at stage 4. No clip: a recoil is a few px of translation along its own -X if you want one.
- `ballista_bolt`: the `bolt` shot, stuck shaft and pin (11 long; the arrow is `arrow` in `props.glb`).
- The banner on the gate towers is part of the mesh (no sway). The gate has a small red shield over its keystone.
- `wall_ivy_1/2` are optional dressing so the 28 identical curtains do not look stamped: origin on the face's foot
  line, place at `(x, 42)` on a standing curtain (hash on the section index; hide on stage 4).
- The 2D bends the wall as a drum; these are straight pieces. If you bend, do it in the vertex shader about the
  boss's x and keep it 1:1 near the boss (survey, risk 1).

## Things the level module composes at runtime (not in the GLB)

- **Ground**: scarp under the wall (y < 42), the moat bed, the muddy bank (y 72..76), the yard / grass split at
  y ~140..147, three ploughed plots, the cobbled high street along `roadY(x)` +/- 6 with kerbs, the gate lane
  (`gateLaneX`, half-width 7) and the old-bridge lane (`oldLaneX`, half-width 5), house paths from `m.paths`,
  puddles / straw / fringe flowers, scorch from `g.ashes`. The Level 1 trees, bushes, flowers and grass tufts in
  `env.glb` fit the fringe (y > 144).
- **Water**: from `g.water.a`, y 42..72, grid-true 6 px cells. A filled cell (value 2) gets one `moat_fill_1..4`
  (hash the cell) at the cell centre: the model is a square pad on purpose so a causeway reads cell by cell. Its
  origin is the water surface: top at +2.1, skirt down to -2 (put the water plane anywhere in between; the previews
  use -1.2). Rebuild on `g.waterDirty`.
- **Old bridge**: `bridge_pile_1` (5.2 tall) / `bridge_pile_2` (broken, 4.6) at world `(300 + dx, y)` for
  `(-8, 49), (7, 50), (-9, 61), (8, 62), (2, 56)`; origin at the water line, 3 px more below it.
- **Bank**: `reeds_1/2` along y ~70.5 where the cell at y 70 is still water (16 % of columns in 2D; remove one when
  its cell is filled); `lily_pad` at y 54..68, up to 6. Both are thin double-sided geometry: no outline, no shadow,
  sway in the shader.
- **Drawbridge landing**: `drawbridge_landing` at `(861, 77)`, `chain_post` at `(847, 72)` and `(874, 72)`.
- **The city behind** (backdrop, never colliding): `city_house_1..3` (tile / slate / thatch-brown roofs, 26..34
  tall, lamp-lit windows on the south side), `city_spire` (59 tall; one every 150..240 px from x 90 in 2D),
  `city_keep` (32 wide, 54 to its merlons, turrets to 67; once, behind the gate at x 860). The camera looks over
  the wall and sees the ground from about y 5 northward, so fill y 24 .. -110 with rows of houses about 18 px apart,
  seeded from `m.key`, scaled 0.95..1.2, tiled every 1284 px like the wall, on a dark street ground; fog them.
  Through a breach the first row and its lit windows are what shows (the 2D's "dark street inside").
- **Ring**: every static thing above is placed at `x + 1284 * round((ref - x) / 1284)`.
- **Effects** (engine): hit flash, breach dust and `rock2` chunks, arrows, the cow cutscene's streams / crater /
  ball / motes, flames and smoke on burning props, the ice folded up the wall face.

## Objects

Footprint is the rules' collider; size is the mesh's own bounding box (x along the wall, y depth, z height).

| object | footprint | size x * y * z | tris | materials | notes |
|---|---|---|---|---|---|
@@ROWS@@

Budgets: towers and gates <= 1500 (max here 1.3k), buildings <= 900, ruins <= 400, stalls / carts / rubble <= 300,
breaches <= 400. The curtain is not named in the contract; it is kept under the building budget.

## Materials

| material | colour | |
|---|---|---|
@@MATS@@

`window_lit` is the only emissive one (keep it out of tint flashes, as the engine does for emissives). `crack` is
the near-black used for arrow slits, cracks, the hole's core and the dark under overhangs. `stone` here is a warm
limestone a little greyer than the Clearing's henge stone; if the engine special-cases `stone` by name for the
henge glow, key that on the level, not the name.

@@CRITTER@@

## Not built / needs from others

- `chicken` (critter and corpses): the farms set. `arrow`: `props.glb`.
- Archers on the wall (optional in the survey, not in 2D): not modelled.
- No collapse animation: wall, house and watchtower go `up` -> gone in one step in the rules; a fall has to be an
  engine tween on a kept-alive instance plus dust.
'''


def main():
    C.reset_scene()
    objs = build_all()
    C.export_glb(OUT, objs)
    total = 0
    for o in objs:
        s = stats(o)
        total += s['tris']
        print('ASSET %-28s tris=%5d  x %6.1f..%5.1f  y %6.1f..%5.1f  z %5.1f..%5.1f  %s' % (
            o.name, s['tris'], s['x'][0], s['x'][1], s['y'][0], s['y'][1], s['z'][0], s['z'][1], ','.join(s['mats'])))
    print('WROTE %s  %d objects  %d tris  %d bytes' % (OUT, len(objs), total, os.path.getsize(OUT)))
    write_readme(objs, total)
    print('WROTE', README)


if __name__ == '__main__':
    main()
