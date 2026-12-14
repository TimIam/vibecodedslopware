# The Endgame is 3D, real look, Level 3 (the Farms): the building kit shared by the env_farms_*.py modules.
#
#   K            a bmesh with a per-corner colour layer and optional shading normals; faces are made by role name
#                (boxes, beams, rods, tubes, lathes, grids) and each takes a tint that is multiplied into COLOR_0
#   Hip          the surface of a sagging hipped roof (the barn's), for shingles, thatch and their caps
#   shingles, thatch_coat, planks, stones ...   the parts every farm building is made of
#   weather      the last colour pass: damp feet, bleached tops, blotches, a green cast on the shaded side
#   finish_solid AO + weather + clamp, in that order
#
# Blender 5.1, +Z up, world south = -Y, 1 m = 1 world px. Nothing here is specific to one model.

import bmesh
import math
import os
import random
import sys
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common_real as CR  # noqa: E402
import env_util as U  # noqa: E402
import env_trees as T  # noqa: E402
from env_util import TAU, lerp, clamp, smoothstep, fbm, n3  # noqa: E402

X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
SOUTH_UP = Vector((0.0, -0.62, 0.78))      # toward the game camera


def t3(t):
    if isinstance(t, (int, float)):
        return (t, t, t)
    return (t[0], t[1], t[2])


def mul3(a, b):
    a, b = t3(a), t3(b)
    return (a[0] * b[0], a[1] * b[1], a[2] * b[2])


def mix3(a, b, k):
    a, b = t3(a), t3(b)
    return (lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k))


def rz(a):
    return Matrix.Rotation(a, 3, 'Z')


class K:
    def __init__(self, M, *roles):
        self.M = M
        self.roles = list(roles)
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new('Color')
        self.nl = self.bm.verts.layers.float_vector.new('nrm')
        self.bent = False

    def mi(self, role):
        if role not in self.roles:
            self.roles.append(role)
        return self.roles.index(role)

    def _paint(self, f, tint, vs=None):
        if callable(tint):
            for l in f.loops:
                c = t3(tint(l.vert.co))
                l[self.col] = (c[0], c[1], c[2], 1.0)
        elif isinstance(tint, list):
            by = {v: t for v, t in zip(vs, tint)}
            for l in f.loops:
                c = t3(by[l.vert])
                l[self.col] = (c[0], c[1], c[2], 1.0)
        else:
            c = t3(tint)
            for l in f.loops:
                l[self.col] = (c[0], c[1], c[2], 1.0)

    def _bend(self, vs, nrm):
        self.bent = True
        for v in vs:
            v[self.nl] = Vector(nrm(v.co) if callable(nrm) else nrm).normalized()

    def face(self, pts, role, tint=1.0, smooth=False, want=None, nrm=None):
        """One polygon. tint: a grey, an rgb, a list (one per point) or fn(co). want: the side its normal must look
        to. nrm: a shading normal (vector or fn(co)) written as a custom normal."""
        vs = [p if isinstance(p, bmesh.types.BMVert) else self.bm.verts.new(p) for p in pts]
        try:
            f = self.bm.faces.new(vs)
        except ValueError:
            return None
        f.material_index = self.mi(role)
        f.smooth = smooth or nrm is not None
        if want is not None:
            f.normal_update()
            if f.normal.dot(Vector(want)) < 0:
                f.normal_flip()
        self._paint(f, tint, vs)
        if nrm is not None:
            self._bend(vs, nrm)
        return f

    def grid(self, P, role, tint=1.0, smooth=True, want=None, nrm=None, close=False):
        """Quads between rows of points P[i][j]. tint: value or fn(i, j) per point. close: the rows are rings."""
        vs = [[self.bm.verts.new(p) for p in row] for row in P]
        m = self.mi(role)
        tv = {}
        if callable(tint):
            for i, row in enumerate(vs):
                for j, v in enumerate(row):
                    tv[v] = t3(tint(i, j))
        faces = []
        for i in range(len(vs) - 1):
            a, b = vs[i], vs[i + 1]
            n = len(a)
            for j in range(n if close else n - 1):
                j1 = (j + 1) % n
                try:
                    f = self.bm.faces.new([a[j], a[j1], b[j1], b[j]])
                except ValueError:
                    continue
                f.material_index = m
                f.smooth = smooth
                faces.append(f)
        if want is not None:
            w = Vector(want)
            for f in faces:        # (each face on its own: a strip that arches over still shows every face its front)
                f.normal_update()
                if f.normal.dot(w) < 0:
                    f.normal_flip()
        for f in faces:
            if tv:
                for l in f.loops:
                    c = tv[l.vert]
                    l[self.col] = (c[0], c[1], c[2], 1.0)
            else:
                self._paint(f, tint)
        if nrm is not None:
            self._bend([v for row in vs for v in row], nrm)
        return vs

    def box(self, c, half, role, tint=1.0, M=None, skip='', taper=(1, 1), top_off=(0, 0), top_dz=None, jit=0.0, rnd=None):
        """Oriented box: centre c, half sizes, rotation M, faces in `skip` ('-z+x…') left out, the top scaled by
        taper and shifted by top_off, its corners nudged by top_dz[4]; jit moves every corner (rough stone)."""
        c = Vector(c)
        R = M.to_3x3() if M is not None else Matrix.Identity(3)
        vs = []
        for i in range(8):
            sx = 1 if i & 1 else -1
            sy = 1 if i & 2 else -1
            sz = 1 if i & 4 else -1
            p = Vector((sx * half[0], sy * half[1], sz * half[2]))
            if sz > 0:
                p.x = p.x * taper[0] + top_off[0]
                p.y = p.y * taper[1] + top_off[1]
                if top_dz:
                    p.z += top_dz[i & 3]
            if jit and rnd:
                p += Vector((rnd.uniform(-jit, jit), rnd.uniform(-jit, jit), rnd.uniform(-jit, jit) * (0.3 if sz < 0 else 1.0)))
            vs.append(self.bm.verts.new(c + R @ p))
        faces = {'+x': (1, 3, 7, 5), '-x': (0, 4, 6, 2), '+y': (2, 6, 7, 3), '-y': (0, 1, 5, 4), '+z': (4, 5, 7, 6), '-z': (0, 2, 3, 1)}
        m = self.mi(role)
        for key, idx in faces.items():
            if key in skip:
                continue
            t = tint
            if isinstance(tint, dict):
                t = tint.get(key, tint.get('*', 1.0))
            f = self.bm.faces.new([vs[i] for i in idx])
            f.material_index = m
            self._paint(f, t)
        return vs

    def beam(self, p0, p1, w, h, role, tint=1.0, up=(0, 0, 1), skip='', taper=(1, 1), jit=0.0, rnd=None):
        """A box along p0 -> p1, w wide (sideways) and h thick (along `up`-ish). Its local +x runs along the beam."""
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        L = d.length
        x = d.normalized()
        u = Vector(up)
        y = u.cross(x)
        if y.length < 1e-4:
            y = Vector((0, 1, 0)).cross(x)
        y.normalize()
        z = x.cross(y)
        M = Matrix((x, y, z)).transposed()
        return self.box((p0 + p1) / 2, (L / 2, w / 2, h / 2), role, tint, M=M, skip=skip, taper=taper, jit=jit, rnd=rnd)

    def tube(self, pts, radii, sides, role, tint=1.0, cap0=False, cap1=True, smooth=True, phase=0.0, flat=1.0, up=None):
        """A round (or `flat`-tened) timber along a polyline. tint: value or fn(i) per ring. Caps are flat."""
        pts = [Vector(p) for p in pts]
        fr = U.frames(pts, Vector(up) if up is not None else None)
        rings = []
        for i, (p, (t, u, w)) in enumerate(zip(pts, fr)):
            rings.append([self.bm.verts.new(p + (u * math.cos(phase + k / sides * TAU) + w * math.sin(phase + k / sides * TAU) * flat) * radii[i])
                          for k in range(sides)])
        m = self.mi(role)

        def tn(i):
            return t3(tint(i)) if callable(tint) else t3(tint)
        for i in range(len(rings) - 1):
            a, b = rings[i], rings[i + 1]
            for k in range(sides):
                k1 = (k + 1) % sides
                f = self.bm.faces.new([a[k], a[k1], b[k1], b[k]])
                f.material_index = m
                f.smooth = smooth
                ca, cb = tn(i), tn(i + 1)
                for l in f.loops:
                    c = ca if l.vert in a else cb
                    l[self.col] = (c[0], c[1], c[2], 1.0)
        for ring, on, rev, i in ((rings[0], cap0, True, 0), (rings[-1], cap1, False, len(rings) - 1)):
            if on and sides > 2:
                vs = [self.bm.verts.new(v.co) for v in ring]
                f = self.bm.faces.new(list(reversed(vs)) if rev else vs)
                f.material_index = m
                self._paint(f, mul3(tn(i), 1.12))
        return rings

    def rod(self, p0, p1, r0, r1=None, sides=5, role='wood_dark', tint=1.0, tint1=None, cap0=False, cap1=True, smooth=True, phase=0.0):
        t1 = tint if tint1 is None else tint1
        return self.tube([p0, p1], [r0, r0 if r1 is None else r1], sides, role, lambda i: tint if i == 0 else t1, cap0, cap1, smooth, phase)

    def lathe(self, prof, segs, role, tint=1.0, smooth=True, center=(0, 0, 0), rfn=None, zfn=None, cap_top=False, cap_bot=False,
              phase=0.0, squash=(1, 1), off=None, nrm=None):
        """Rings round Z. prof = [(r, z), …] bottom to top; r == 0 makes a tip. rfn(i, j, a) scales the radius,
        zfn(i, j, a) adds height, off(i) -> (dx, dy) shifts a ring; tint may be fn(i, j) per ring point."""
        cx, cy, cz = center
        rings = []
        for i, (r, z) in enumerate(prof):
            ox, oy = off(i) if off else (0, 0)
            if r <= 1e-6:
                rings.append([self.bm.verts.new((cx + ox, cy + oy, cz + z))])
                continue
            ring = []
            for j in range(segs):
                a = phase + j / segs * TAU
                rr = r * (rfn(i, j, a) if rfn else 1.0)
                zz = z + (zfn(i, j, a) if zfn else 0.0)
                ring.append(self.bm.verts.new((cx + ox + math.cos(a) * rr * squash[0], cy + oy + math.sin(a) * rr * squash[1], cz + zz)))
            rings.append(ring)
        m = self.mi(role)
        tv = {}
        for i, ring in enumerate(rings):
            for j, v in enumerate(ring):
                tv[v] = t3(tint(i, j)) if callable(tint) else t3(tint)
        made = []
        for i in range(len(rings) - 1):
            a, b = rings[i], rings[i + 1]
            for j in range(segs):
                j1 = (j + 1) % segs
                if len(a) == 1 and len(b) == 1:
                    continue
                if len(b) == 1:
                    vs = [a[j], a[j1], b[0]]
                elif len(a) == 1:
                    vs = [a[0], b[j1], b[j]]
                else:
                    vs = [a[j], a[j1], b[j1], b[j]]
                f = self.bm.faces.new(vs)
                f.material_index = m
                f.smooth = smooth
                made.append(f)
        if cap_top and len(rings[-1]) > 1:
            f = self.bm.faces.new(rings[-1])
            f.material_index = m
            made.append(f)
        if cap_bot and len(rings[0]) > 1:
            f = self.bm.faces.new(list(reversed(rings[0])))
            f.material_index = m
            made.append(f)
        for f in made:
            for l in f.loops:
                c = tv[l.vert]
                l[self.col] = (c[0], c[1], c[2], 1.0)
        if nrm is not None:
            self._bend([v for ring in rings for v in ring], nrm)
        return rings

    def spike(self, base, tip, r, role, tint_base, tint_tip, sides=3, phase=0.0, nrm=None):
        """A thin pyramid: a splinter, a wisp of straw."""
        base, tip = Vector(base), Vector(tip)
        d = (tip - base).normalized()
        u = d.orthogonal().normalized()
        w = d.cross(u)
        ring = [self.bm.verts.new(base + (u * math.cos(phase + k / sides * TAU) + w * math.sin(phase + k / sides * TAU)) * r) for k in range(sides)]
        t = self.bm.verts.new(tip)
        for k in range(sides):
            self.face([ring[k], ring[(k + 1) % sides], t], role, [tint_base, tint_base, tint_tip], smooth=False, nrm=nrm)

    def gem(self, c, d, length, r, role, tint_a, tint_b, sides=3, phase=0.0, fat=0.4, nrm=None):
        """An elongated bipyramid (an ear of wheat, a bud): centre c, axis d."""
        c, d = Vector(c), Vector(d).normalized()
        u = d.orthogonal().normalized()
        w = d.cross(u)
        a = self.bm.verts.new(c - d * length * fat)
        b = self.bm.verts.new(c + d * length * (1 - fat))
        ring = [self.bm.verts.new(c + (u * math.cos(phase + k / sides * TAU) + w * math.sin(phase + k / sides * TAU)) * r) for k in range(sides)]
        for k in range(sides):
            k1 = (k + 1) % sides
            self.face([a, ring[k1], ring[k]], role, [tint_a, mix3(tint_a, tint_b, 0.4), mix3(tint_a, tint_b, 0.4)], nrm=nrm)
            self.face([ring[k], ring[k1], b], role, [mix3(tint_a, tint_b, 0.4), mix3(tint_a, tint_b, 0.4), tint_b], nrm=nrm)

    def finish(self, name):
        ob = U.new_obj(name, self.bm, [self.M[r] for r in self.roles])
        me = ob.data
        ca = me.color_attributes
        ca.active_color = ca['Color']
        ca.render_color_index = ca.find('Color')
        if self.bent:
            T.apply_nrm(ob)
        elif me.attributes.get('nrm'):
            me.attributes.remove(me.attributes.get('nrm'))
        used = sorted({p.material_index for p in me.polygons})
        if len(used) < len(me.materials):
            remap = {old: new for new, old in enumerate(used)}
            keep = [me.materials[i] for i in used]
            idx = [remap[p.material_index] for p in me.polygons]
            me.materials.clear()
            for m in keep:
                me.materials.append(m)
            me.polygons.foreach_set('material_index', idx)
        return ob


# ------------------------------------------------------------------------------------------------ colour passes

NORTH = Vector((0, 1, 0))


def weather(ob, H, seed, damp=2.4, green=0.5, blotch=0.12, bleach=0.08):
    """Multiplied into COLOR_0: a damp dark foot, blotches, sun-bleached tops, and a green cast low down and on the
    faces that look north (algae on wood, plaster, stone and old thatch)."""
    def fn(co, n, mn, poly):
        fam = CR.surface_of(mn)
        if fam in ('ground', 'gloss', 'glow', 'metal'):
            return (1.0, 1.0, 1.0)
        k = 1.0 if damp is None else smoothstep(0.0, damp, co.z)       # (None: a thing that turns, no foot)
        l = lerp(0.84, 1.0, k)
        l *= 1.0 + bleach * (clamp(n.z) * 2 - 1) * 0.5
        l *= 1.0 + blotch * fbm(Vector((co.x * 0.33, co.y * 0.33, co.z * 0.2)), 3, seed)
        g = 0.0
        if fam in ('wood', 'plaster', 'stone', 'roof', 'thatch'):
            sh = clamp(n.dot(NORTH) * 0.8 + 0.2)
            g = green * (sh * 0.55 + (1 - k) * 0.5) * smoothstep(-0.1, 0.5, fbm(co * 0.22, 2, seed + 3) + (1 - k) * 0.4)
            g = clamp(g, 0.0, 0.6)
        return (l * (1 - 0.3 * g), l * (1 - 0.06 * g), l * (1 - 0.42 * g))
    U.paint(ob, fn, mul=True)


def finish_solid(ob, H, seed, ao=0.6, ao_dist=None, samples=18, floor=0.0, **wk):
    """AO (with the ground as a floor), then the weather pass, then the 0.35-1.0 clamp. The AO is baked at 0.72 of
    what is asked: the game's camera looks at the shaded side of everything (the sun is behind the scenery), where
    the engine's own ambient occlusion and a deep baked one together go to black."""
    U.ensure_color(ob)
    U.ao([ob], strength=ao * 0.72, dist=ao_dist or max(1.5, H * 0.28), samples=samples, floor=floor, seed=seed)
    weather(ob, H, seed, **wk)
    U.clamp_colors(ob)
    return ob


def fit_box(ob, lo, hi, tol=0.2, uniform_xy=False):
    """Maps the mesh's bounding box onto the toon twin's (lo, hi), Blender coordinates. Complains if that takes more
    than tol of stretch on an axis (the model was built to the wrong size)."""
    a, b = U.bounds(ob)
    lo, hi = Vector(lo), Vector(hi)
    s = [(hi[i] - lo[i]) / max(1e-6, b[i] - a[i]) for i in range(3)]
    if max(abs(x - 1) for x in s) > tol:
        print('FIT? %-18s scale %.2f %.2f %.2f' % (ob.name, s[0], s[1], s[2]))
    ob.data.transform(Matrix.Translation(lo) @ Matrix.Diagonal((s[0], s[1], s[2], 1.0)) @ Matrix.Translation(-a))
    return s


# ------------------------------------------------------------------------------------------------ roofs

class Hip:
    """A hipped roof over a rectangle: the eave (hx, hy) at z0 shrinks to the ridge line (rx, 0) at z1; the ridge
    sags in the middle. side 0 = south, 1 = east, 2 = north, 3 = west; u runs along the eave counter-clockwise seen
    from above; t from the eave (0) to the ridge (1)."""

    def __init__(self, hx, hy, rx, z0, z1, bell=1.15, sag=1.0):
        self.hx, self.hy, self.rx, self.z0, self.z1, self.bell, self.sag = hx, hy, rx, z0, z1, bell, sag

    def xy(self, side, u, t):
        ex, ey = lerp(self.hx, self.rx, t), lerp(self.hy, 0.0, t)
        if side == 0:
            return lerp(-ex, ex, u), -ey
        if side == 1:
            return ex, lerp(-ey, ey, u)
        if side == 2:
            return lerp(ex, -ex, u), ey
        return -ex, lerp(ey, -ey, u)

    def base(self, side, u, t):
        x, y = self.xy(side, u, t)
        z = lerp(self.z0, self.z1, clamp(t) ** self.bell) - self.sag * t * math.exp(-(x / (self.hx * 0.55)) ** 2)
        return Vector((x, y, z))

    def normal(self, side, u, t):
        e = 0.02
        t = clamp(t, 0.0, 0.97)
        u0 = clamp(u, 0.02, 0.98)
        du = self.base(side, u0 + e, t) - self.base(side, u0 - e, t)
        dt = self.base(side, u0, t + e) - self.base(side, u0, t)
        n = du.cross(dt)
        if n.length < 1e-9:
            return Z.copy()
        n.normalize()
        return n if n.z > 0 else -n

    def pt(self, side, u, t, lift=0.0):
        p = self.base(side, u, t)
        if lift:
            p += self.normal(side, u, t) * lift
        return p

    def edge(self, side, t):
        return (self.base(side, 1.0, t) - self.base(side, 0.0, t)).length

    def slope(self, side):
        return (self.base(side, 0.5, 1.0) - self.base(side, 0.5, 0.0)).length

    def south_at(self, x, z):
        """Where the south slope is z high above world x: (t, y)."""
        lo, hi = 0.0, 1.0
        for _ in range(26):
            m = (lo + hi) / 2
            zz = lerp(self.z0, self.z1, m ** self.bell) - self.sag * m * math.exp(-(x / (self.hx * 0.55)) ** 2)
            if zz < z:
                lo = m
            else:
                hi = m
        t = (lo + hi) / 2
        return t, -lerp(self.hy, 0.0, t)


def roof_underlay(k, hip, role='wood_dark', tint=0.5, nu=(6, 1, 6, 1), sink=0.12):
    """A plain dark shell just under the shingles or thatch: closes the slits between them and takes the shadow."""
    for side in range(4):
        n = nu[side]
        rows = [[hip.pt(side, j / n, t, -sink) for j in range(n + 1)] for t in (0.0, 0.5, 1.0)]
        k.grid(rows, role, tint, smooth=False, want=Z)


def shingles(k, hip, rnd, side, courses, tab_w, role='roof', lift=0.3, ragged=0.16, tints=((1, 1, 1),), t_end=0.95, moss=0.0,
             moss_tint=(0.78, 0.96, 0.62), missing=0.0, skip=None):
    """Split wooden shingles in stepped courses on one side of a Hip: every shingle is its own quad, a little longer
    or shorter than its neighbours and lifted by its own thickness, with its butt end closed by a dark face."""
    sl = hip.slope(side)
    for c in range(courses):
        t0 = c / courses * t_end
        t1 = (c + 1.25) / courses * t_end           # tucked under the next course
        L = hip.edge(side, t0)
        n = max(1, int(round(L / tab_w)))
        cuts = [0.0]
        stag = 0.5 if c % 2 else 0.0
        for i in range(1, n):
            cuts.append(clamp((i - stag + rnd.uniform(-0.18, 0.18)) / (n - stag * 0.0), 0.02, 0.98))
        cuts.append(1.0)
        cuts = sorted(set(cuts))
        base = tints[c % len(tints)]
        for ua, ub in zip(cuts, cuts[1:]):
            if ub - ua < 1e-3:
                continue
            if missing and rnd.random() < missing and 0 < c < courses - 1:
                continue
            if skip and skip(hip.base(side, (ua + ub) / 2, (t0 + t1) / 2)):
                continue
            lf = lift * rnd.uniform(0.7, 1.2)
            dt = rnd.uniform(-ragged, ragged) / sl
            g = 0.012 / max(L, 1.0)                  # a hair of a gap between neighbours
            ta = max(0.0, t0 + dt) if c else t0 + dt * 0.3 - 0.01
            a = hip.pt(side, ua + g, ta, lf)
            b = hip.pt(side, ub - g, ta, lf)
            cc = hip.pt(side, ub - g, min(t1, 1.0), 0.03)
            d = hip.pt(side, ua + g, min(t1, 1.0), 0.03)
            sh = rnd.uniform(0.8, 1.0)
            tn = mul3(base, sh)
            if moss and rnd.random() < moss * (1.15 - c / courses):
                tn = mul3(tn, moss_tint)
            k.face([a, b, cc, d], role, [tn, tn, mul3(tn, 0.86), mul3(tn, 0.86)], want=Z)
            a0 = hip.pt(side, ua + g, ta, -0.04)
            b0 = hip.pt(side, ub - g, ta, -0.04)
            k.face([a0, b0, b, a], role, mul3(tn, 0.5), want=(a - d))


def ridge_cap(k, hip, rnd, role='wood_dark', tint=0.9, pieces=9, w=1.0, lift=0.32, over=0.7):
    """Boards laid in an inverted V along the ridge, each overlapping the next."""
    x0, x1 = -hip.rx - over, hip.rx + over
    for i in range(pieces):
        xa = lerp(x0, x1, i / pieces) - 0.12
        xb = lerp(x0, x1, (i + 1) / pieces) + 0.12
        tn = tint * rnd.uniform(0.82, 1.0)
        for (xs, up) in (((xa, xb), 0.0),):
            pa = [hip.base(0, clamp((x + hip.rx) / (2 * hip.rx)), 1.0) for x in xs]
            za = [p.z + lift + (0.1 if j == 0 else 0.0) for j, p in enumerate(pa)]
            top = [Vector((xs[0], 0, za[0])), Vector((xs[1], 0, za[1]))]
            for sgn in (-1, 1):
                lo = [Vector((xs[0], sgn * w, za[0] - w * 0.95)), Vector((xs[1], sgn * w, za[1] - w * 0.95))]
                k.face([top[0], top[1], lo[1], lo[0]], role, [tn, tn, tn * 0.85, tn * 0.85], want=(0, sgn * 0.7, 0.7))
            # the end grain
            k.face([Vector((xs[0], -w, za[0] - w * 0.95)), top[0], Vector((xs[0], w, za[0] - w * 0.95))], role, tn * 0.6, want=(-1, 0, 0))
            k.face([Vector((xs[1], -w, za[1] - w * 0.95)), top[1], Vector((xs[1], w, za[1] - w * 0.95))], role, tn * 0.6, want=(1, 0, 0))


def hip_caps(k, hip, rnd, role='wood_dark', tint=0.88, pieces=6, w=0.8, lift=0.42, t_end=0.97):
    """Boards down the four hips, laid like the ridge's."""
    for side in range(4):
        nxt = (side + 1) % 4
        for i in range(pieces):
            ta, tb = i / pieces * t_end - 0.01, (i + 1) / pieces * t_end + 0.012
            tn = tint * rnd.uniform(0.8, 1.0)
            ring = []
            for t in (max(ta, 0.0), min(tb, 1.0)):
                la, lb = max(hip.edge(side, t), 1e-3), max(hip.edge(nxt, t), 1e-3)
                c = hip.pt(side, 1.0, t)
                c = c + Z * lift
                l = hip.pt(side, 1.0 - min(0.5, w / la), t, 0.14)
                r = hip.pt(nxt, min(0.5, w / lb), t, 0.14)
                ring.append((l, c, r))
            (l0, c0, r0), (l1, c1, r1) = ring
            k.face([l0, c0, c1, l1], role, [tn * 0.85, tn, tn, tn * 0.85], want=Z)
            k.face([c0, r0, r1, c1], role, [tn, tn * 0.85, tn * 0.85, tn], want=Z)
            k.face([l0, r0, c0], role, tn * 0.55, want=(c0 - c1))


def rect_ring(ex, ey, rc, nx, ny, nc=2):
    """Points round a rectangle with rounded corners, counter-clockwise from the middle of the south edge's west
    end: [(x, y, outward normal 2D)]."""
    rc = max(0.0, min(rc, ex - 1e-3, ey - 1e-3)) if min(ex, ey) > 2e-3 else 0.0
    pts = []
    corners = [(ex - rc, -(ey - rc), -math.pi / 2), (ex - rc, ey - rc, 0.0), (-(ex - rc), ey - rc, math.pi / 2), (-(ex - rc), -(ey - rc), math.pi)]
    edges = [((-(ex - rc), -ey), (ex - rc, -ey), nx, (0, -1)), ((ex, -(ey - rc)), (ex, ey - rc), ny, (1, 0)),
             ((ex - rc, ey), (-(ex - rc), ey), nx, (0, 1)), ((-ex, ey - rc), (-ex, -(ey - rc)), ny, (-1, 0))]
    for (a, b, n, nr), (cx, cy, a0) in zip(edges, corners):
        for i in range(n):
            u = i / n
            pts.append((lerp(a[0], b[0], u), lerp(a[1], b[1], u), nr))
        for i in range(nc):
            ang = a0 + (i / nc) * math.pi / 2
            pts.append((cx + math.cos(ang) * rc, cy + math.sin(ang) * rc, (math.cos(ang), math.sin(ang))))
    return pts


def thatch_coat(k, rnd, hx, hy, rx, z0, z1, layers=3, thick=0.95, role='thatch', nx=9, ny=3, nc=2, sag=1.0, bell=1.0, ragged=0.35,
                tints=((0.72, 0.68, 0.56), (0.86, 0.83, 0.7), (0.97, 0.95, 0.84)), t_end=0.93, round_k=0.45, fringe=True, seed=0):
    """A thick thatch over a hipped roof in overlapping coats, soft at the hips: every coat starts as a deep ragged
    butt edge (the cut ends of the straw, dark underneath) and thins out under the coat above. Returns z(x) of the
    top for a ridge roll."""
    def ring(t, lift, jz, jt):
        out = []
        ex, ey = lerp(hx, rx, t), lerp(hy, 0.02, t)
        pr = rect_ring(ex, ey, min(ex, ey) * round_k, nx, ny, nc)
        for j, (x, y, nr) in enumerate(pr):
            z = lerp(z0, z1, clamp(t) ** bell) - sag * t * math.exp(-(x / (hx * 0.55)) ** 2)
            lump = 0.16 * fbm(Vector((x * 0.3, y * 0.3, t * 3.0)), 2, seed + 5)
            out.append(Vector((x + nr[0] * (lift * 0.75 + lump), y + nr[1] * (lift * 0.75 + lump), z + lift * 0.65 + (jz[j % len(jz)] if jz else 0.0))))
        return out
    P = 2 * (nx + ny) + 4 * nc
    for c in range(layers):
        t0 = c / layers * t_end
        t1 = min(1.0, (c + 1.3) / layers * t_end)
        tm = lerp(t0, t1, 0.4)
        jz = [rnd.uniform(-ragged, ragged) * 0.7 for _ in range(P)]
        th = thick * (1.0 - 0.18 * c)
        streak = [rnd.uniform(0.9, 1.0) for _ in range(P)]
        rows = [ring(t0 + 0.012, 0.02, jz, None), ring(t0, th, jz, None), ring(tm, th * 0.6, None, None), ring(t1, 0.1, None, None)]
        tA, tB, tC = tints[0], tints[1], tints[2]

        def tf(i, j, streak=streak, c=c):
            s = streak[j % len(streak)] * (0.94 if (j + c) % 2 else 1.0)
            if i == 0:
                return mul3(tA, 0.55)
            if i == 1:
                return mul3(tA, 0.92 * s)
            return mul3(tB if i == 2 else tC, s)
        k.grid(rows, role, tf, smooth=True, close=True, want=None)
        if fringe:
            low = ring(t0, th * 0.55, jz, None)
            for j in range(P):
                if rnd.random() < 0.6:
                    a, b = low[j], low[(j + 1) % P]
                    m = a.lerp(b, rnd.uniform(0.3, 0.7))
                    d = (m - Vector((0, 0, m.z)))
                    d = d.normalized() if d.length > 1e-6 else Y
                    tip = m + d * rnd.uniform(0.15, 0.4) - Z * rnd.uniform(0.35, 0.8)
                    k.face([a.lerp(m, 0.4), b.lerp(m, 0.4), tip], role, [mul3(tA, 0.8), mul3(tA, 0.8), mul3(tA, 0.6)], smooth=False)

    def ridge_z(x):
        return z1 - sag * math.exp(-(x / (hx * 0.55)) ** 2) + 0.1 * 0.65
    return ridge_z


def thatch_ridge(k, rnd, rx, ridge_z, role='thatch', wood='wood_dark', down=2.6, thick=0.55, tint=(1.0, 0.98, 0.88), scallops=9,
                 sticks=True, slope=1.25):
    """The block ridge: a thicker saddle of new straw along the top with a scalloped lower edge, pinned down by hazel
    liggers and cross spars; crossed crow sticks at the ends."""
    n = scallops * 2
    for sgn in (-1, 1):
        rows = [[], [], []]
        for i in range(n + 1):
            x = lerp(-rx - 0.9, rx + 0.9, i / n)
            z = ridge_z(x) + thick
            dip = down * (1.0 if i % 2 == 0 else 0.72) * rnd.uniform(0.94, 1.06)
            rows[0].append(Vector((x, 0, z + 0.25)))
            rows[1].append(Vector((x, sgn * dip * 0.5, z - dip * 0.5 * slope * 0.8)))
            rows[2].append(Vector((x, sgn * dip, z - dip * slope)))
        k.grid(rows, role, lambda i, j: mul3(tint, (1.0, 0.95, 0.82)[i] * (0.95 if j % 2 else 1.0)), smooth=True, want=(0, sgn * 0.5, 0.8))
        # its cut edge
        for i in range(n):
            a, b = rows[2][i], rows[2][i + 1]
            k.face([a, b, b - Z * thick * 0.8 - Y * sgn * 0.1, a - Z * thick * 0.8 - Y * sgn * 0.1], role, mul3(tint, 0.5), want=(0, sgn, -0.2))
        # liggers and spars
        for frac in (0.3, 0.72):
            pts = [Vector((lerp(-rx - 0.6, rx + 0.6, i / 6), sgn * down * frac, ridge_z(lerp(-rx - 0.6, rx + 0.6, i / 6)) + thick + 0.12 - down * frac * slope)) for i in range(7)]
            k.tube(pts, [0.09] * 7, 3, wood, 0.8, cap0=False, cap1=False, smooth=False)
        m = scallops
        for i in range(m):
            xa, xb = lerp(-rx - 0.5, rx + 0.5, i / m), lerp(-rx - 0.5, rx + 0.5, (i + 1) / m)
            ya, yb = (0.3, 0.72) if i % 2 else (0.72, 0.3)
            pa = Vector((xa, sgn * down * ya, ridge_z(xa) + thick + 0.16 - down * ya * slope))
            pb = Vector((xb, sgn * down * yb, ridge_z(xb) + thick + 0.16 - down * yb * slope))
            k.rod(pa, pb, 0.07, sides=3, role=wood, tint=0.85, cap1=False, smooth=False)
    if sticks:
        for x in (-rx - 0.2, rx + 0.2):
            for s in (-1, 1):
                z = ridge_z(x) + thick
                k.rod((x, -1.5 * s, z - 0.9), (x + 0.25 * s, 1.2 * s, z + 1.5), 0.14, 0.09, sides=4, role=wood, tint=0.8)


def cone_thatch(k, rnd, r_eave, z_eave, r_top, z_top, segs, thick, tints, phase=0.0, ragged=0.3, off=(0, 0), off_top=None, plump=0.5,
                lip=1.1, role='thatch', fringe=0.6, seed=0):
    """One coat of thatch on a round roof: a deep ragged eave, plump in the middle, thin at the top."""
    off_top = off if off_top is None else off_top
    jr = [rnd.uniform(-ragged, ragged) for _ in range(segs)]
    jz = [rnd.uniform(-ragged, ragged) * 0.8 for _ in range(segs)]
    rm, zm = (r_eave + r_top) / 2 + plump, (z_eave + thick + z_top) / 2 + plump * 0.3
    prof = [(r_eave - lip, z_eave + 0.2), (r_eave - 0.1, z_eave), (r_eave + 0.12, z_eave + thick * 0.55), (r_eave - 0.15, z_eave + thick),
            ((r_eave + rm) / 2 + plump * 0.25, (z_eave + thick + zm) / 2 + 0.05), (rm, zm), (r_top, z_top)]
    streak = [rnd.uniform(0.9, 1.0) for _ in range(segs)]
    np_ = len(prof)

    def tf(i, j):
        s = streak[j] * (0.95 if j % 2 else 1.0)
        if i == 0:
            return mul3(tints[0], 0.5)
        if i <= 2:
            return mul3(tints[0], (0.7, 0.86)[i - 1] * s)
        if i == 3:
            return mul3(tints[1], 0.95 * s)
        return mul3(mix3(tints[1], tints[2], (i - 3) / (np_ - 4)), s)

    def offs(i):
        f = clamp((prof[i][1] - z_eave) / max(1e-6, z_top - z_eave))
        return (lerp(off[0], off_top[0], f), lerp(off[1], off_top[1], f))
    rings = k.lathe(prof, segs, role, tf, smooth=True, phase=phase, off=offs,
                    rfn=lambda i, j, a: 1 + ((jr[j] / r_eave if 1 <= i <= 3 else 0) + 0.02 * fbm(Vector((math.cos(a) * 2, math.sin(a) * 2, i * 0.7)), 2, seed)),
                    zfn=lambda i, j, a: jz[j] if 1 <= i <= 3 else 0)
    if fringe:
        low = rings[1]
        for j in range(segs):
            if rnd.random() < fringe:
                a, b = low[j].co, low[(j + 1) % segs].co
                m = a.lerp(b, rnd.uniform(0.3, 0.7))
                d = Vector((m.x - off[0], m.y - off[1], 0)).normalized()
                tip = m + d * rnd.uniform(0.1, 0.35) - Z * rnd.uniform(0.3, 0.75)
                k.face([a.lerp(m, 0.45), b.lerp(m, 0.45), tip], role, [mul3(tints[0], 0.78), mul3(tints[0], 0.78), mul3(tints[0], 0.55)])
    outer = prof[3:]

    def at(z):
        """(radius of the coat's surface, the ring's (x, y) middle) at height z: for what is bound round it."""
        f = clamp((z - z_eave) / max(1e-6, z_top - z_eave))
        o = (lerp(off[0], off_top[0], f), lerp(off[1], off_top[1], f))
        for (r0, z0), (r1, z1) in zip(outer, outer[1:]):
            if z0 <= z <= z1:
                return lerp(r0, r1, (z - z0) / max(1e-6, z1 - z0)), o
        return outer[-1][0], o
    return at


def ligger_ring(k, rnd, r, z, off, segs=14, role='wood_dark', spars=0, slope=(0.0, 0.0), tint=0.8, rad=0.09):
    """A hazel rod bound round a thatched cone at radius r, height z; spars: short crossed pegs over it."""
    pts = []
    for j in range(segs + 1):
        a = j / segs * TAU
        pts.append(Vector((off[0] + math.cos(a) * r, off[1] + math.sin(a) * r, z + rnd.uniform(-0.05, 0.05))))
    pts[-1] = pts[0].copy()
    k.tube(pts, [rad] * len(pts), 3, role, tint, cap0=False, cap1=False, smooth=False)
    for i in range(spars):
        a = (i + 0.5) / spars * TAU
        c = Vector((off[0] + math.cos(a) * (r + 0.06), off[1] + math.sin(a) * (r + 0.06), z + 0.02))
        tang = Vector((-math.sin(a), math.cos(a), 0))
        rad_d = Vector((math.cos(a), math.sin(a), 0))
        up = (Z * 1.0 - rad_d * slope[0]).normalized()
        for s in (-1, 1):
            k.rod(c - tang * 0.45 * s - up * 0.4, c + tang * 0.45 * s + up * 0.4, 0.06, sides=3, role=role, tint=tint * 1.05, cap1=False, smooth=False)


# ------------------------------------------------------------------------------------------------ walls, stones, doors

def planks(k, rnd, p0, p1, z0, z1, out, width=1.0, role='wood', tint=(1, 1, 1), gaps=(), proud=0.1, ragged=0.12, backing='wood_dark',
           top_fn=None):
    """A wall of upright boards from p0 to p1 (2D), each its own quad a little proud of or behind its neighbours,
    uneven at the foot. gaps: [(u0, u1, z_low, z_high)] openings as distances along the wall. top_fn(u) -> the top
    of the wall there (a gable)."""
    p0, p1 = Vector((p0[0], p0[1], 0)), Vector((p1[0], p1[1], 0))
    L = (p1 - p0).length
    d = (p1 - p0) / L
    out = Vector((out[0], out[1], 0)).normalized()
    n = max(1, int(round(L / width)))
    cuts = [0.0] + [clamp((i + rnd.uniform(-0.2, 0.2)) / n, 0, 1) * L for i in range(1, n)] + [L]
    if backing:
        # a dark sheet just behind the boards (it closes the slits between them), left open where the openings are
        us = sorted({0.0, L} | {clamp(g[0], 0, L) for g in gaps} | {clamp(g[1], 0, L) for g in gaps} | ({L / 2} if top_fn else set()))
        for ua, ub in zip(us, us[1:]):
            if ub - ua < 0.05:
                continue
            um = (ua + ub) / 2
            ta, tb = (top_fn(ua) - 0.04, top_fn(ub) - 0.04) if top_fn else (z1, z1)
            spans = [(z0, None)]
            for (g0, g1, gl, gh) in gaps:
                if g0 - 0.01 < um < g1 + 0.01:
                    nxt = []
                    for (s0, s1) in spans:
                        if gl > s0 + 0.05:
                            nxt.append((s0, gl))
                        if s1 is None or gh < s1 - 0.05:
                            nxt.append((max(gh, s0), s1))
                    spans = nxt
            A, B_ = p0 + d * ua - out * 0.06, p0 + d * ub - out * 0.06
            for (s0, s1) in spans:
                ha, hb = (ta, tb) if s1 is None else (s1, s1)
                if max(ha, hb) - s0 < 0.05:
                    continue
                k.face([A + Z * s0, B_ + Z * s0, B_ + Z * max(hb, s0), A + Z * max(ha, s0)], backing, 0.45, want=out)
    for a, b in zip(cuts, cuts[1:]):
        mid = (a + b) / 2
        segs = [(z0, top_fn(mid) if top_fn else z1)]
        for (g0, g1, gl, gh) in gaps:
            if g0 - 0.05 < mid < g1 + 0.05:
                nxt = []
                for (s0, s1) in segs:
                    if gl > s0 + 0.05:
                        nxt.append((s0, min(gl, s1)))
                    if gh < s1 - 0.05:
                        nxt.append((max(gh, s0), s1))
                segs = nxt
        pr = rnd.uniform(0.0, proud)
        tw = rnd.uniform(-0.03, 0.03)
        tn = mul3(tint, rnd.uniform(0.8, 1.0) * (0.88 if rnd.random() < 0.18 else 1.0))
        for (s0, s1) in segs:
            if s1 - s0 < 0.15:
                continue
            lo = s0 - (rnd.uniform(0, ragged) if abs(s0 - z0) < 1e-6 else 0.0)
            hi_a = (top_fn(a) if top_fn else s1) if abs(s1 - (top_fn(mid) if top_fn else z1)) < 1e-6 else s1
            hi_b = (top_fn(b) if top_fn else s1) if abs(s1 - (top_fn(mid) if top_fn else z1)) < 1e-6 else s1
            g = 0.02
            A = p0 + d * (a + g) + out * (pr + tw)
            B_ = p0 + d * (b - g) + out * (pr - tw)
            k.face([A + Z * lo, B_ + Z * lo, B_ + Z * hi_b, A + Z * hi_a], role, [mul3(tn, 0.8), mul3(tn, 0.8), tn, tn], want=out)


def stone_course(k, rnd, p0, p1, out, h, depth=0.9, size=(1.6, 3.0), role='stone', alt='stone_dark', z=0.0, gaps=(), jit=0.12, inner=False):
    """A footing of fieldstones from p0 to p1: rough blocks of uneven length and height, the odd dark one."""
    p0, p1 = Vector((p0[0], p0[1], 0)), Vector((p1[0], p1[1], 0))
    L = (p1 - p0).length
    d = (p1 - p0) / L
    out = Vector((out[0], out[1], 0)).normalized()
    M = Matrix((d, -out, Z)).transposed()
    x = 0.0
    while x < L - 0.2:
        w = min(rnd.uniform(*size), L - x)
        if L - (x + w) < size[0] * 0.5:
            w = L - x
        mid = x + w / 2
        if not any(g0 < mid < g1 for g0, g1 in gaps):
            hh = h * rnd.uniform(0.82, 1.06)
            c = p0 + d * mid + out * (-depth / 2 + rnd.uniform(-0.05, 0.12)) + Z * (z + hh / 2)
            tn = rnd.uniform(0.78, 1.0)
            k.box(c, (w / 2 - 0.04, depth / 2, hh / 2), alt if rnd.random() < 0.22 else role,
                  {'+z': tn, '*': tn * 0.9}, M=M, skip='-z' + ('' if inner else '+y'), taper=(rnd.uniform(0.9, 1.0), rnd.uniform(0.9, 1.0)),
                  jit=jit, rnd=rnd)
        x += w


def door_leaf(k, rnd, hinge, width, height, ang, side, z0, role='wood', dark='wood_dark', iron='metal_dark', boards=5, th=0.3, both=False):
    """A ledged and braced door leaf hinged at `hinge` (x, y), swung by `ang` from closed (closed = along X, facing
    -Y). side = +1: the leaf runs toward +X from its hinge when closed. Boards, three ledges, two braces and two
    strap hinges on its outer face; both: boards and ledges on the inner face too (a leaf that stands open)."""
    ca, sa = math.cos(ang), math.sin(ang)
    u = Vector((ca, -sa, 0)) if side > 0 else Vector((-ca, -sa, 0))      # along the leaf, from the hinge
    n = Vector((u.y, -u.x, 0)) * side                                     # its outer face (toward -Y when closed)
    o = Vector((hinge[0], hinge[1], z0))

    def P(a, h, dd=0.0):
        return o + u * a + Z * h + n * dd
    # the slab's edges (and its back, unless that is boarded too)
    k.face([P(width, 0, -th), P(width, 0, 0), P(width, height, 0), P(width, height, -th)], dark, 0.7, want=u)
    k.face([P(0, 0, -th), P(0, 0, 0), P(0, height, 0), P(0, height, -th)], dark, 0.6, want=-u)
    k.face([P(0, height, -th), P(width, height, -th), P(width, height, 0), P(0, height, 0)], dark, 0.8, want=Z)
    if not both:
        k.face([P(0, 0, -th), P(width, 0, -th), P(width, height, -th), P(0, height, -th)], dark, 0.6, want=-n)
    bw = width / boards
    lw, lt = 0.62, 0.2
    zs = (0.75, height / 2, height - 0.75)
    for s in ((1, -1) if both else (1,)):
        def D(dd, s=s):
            return dd if s > 0 else -th - dd
        for i in range(boards):
            pr = rnd.uniform(0.0, 0.07)
            tn = rnd.uniform(0.78, 1.0)
            tn = (tn, tn * 0.985, tn * 0.96)
            top = height - rnd.uniform(0, 0.08)
            k.face([P(i * bw + 0.03, rnd.uniform(0, 0.1), D(pr)), P((i + 1) * bw - 0.03, rnd.uniform(0, 0.1), D(pr)),
                    P((i + 1) * bw - 0.03, top, D(pr)), P(i * bw + 0.03, top, D(pr))], role, [mul3(tn, 0.82), mul3(tn, 0.82), tn, tn], want=n * s)

        # ledges and braces, proud of the boards
        def strip(a0, h0, a1, h1, w=lw, role_=dark, tint=0.9, dd=0.08, s=s, D=D):
            dv = Vector((a1 - a0, h1 - h0))
            pv = Vector((-dv.y, dv.x)).normalized() * w / 2
            q = [(a0 - pv.x, h0 - pv.y), (a1 - pv.x, h1 - pv.y), (a1 + pv.x, h1 + pv.y), (a0 + pv.x, h0 + pv.y)]
            k.face([P(a, h, D(dd + lt)) for a, h in q], role_, tint, want=n * s)
            mid = P((a0 + a1) / 2, (h0 + h1) / 2, D(dd))
            for i in range(4):
                (a_, h_), (b_, hb) = q[i], q[(i + 1) % 4]
                e = [P(a_, h_, D(dd)), P(b_, hb, D(dd)), P(b_, hb, D(dd + lt)), P(a_, h_, D(dd + lt))]
                k.face(e, role_, tint * 0.7, want=(e[0] + e[1]) / 2 - mid)
        for z in zs:
            strip(0.12, z, width - 0.12, z)
        strip(0.35, zs[0] + 0.3, width - 0.35, zs[1] - 0.3, w=0.5, tint=0.84)
        strip(0.35, zs[1] + 0.3, width - 0.35, zs[2] - 0.3, w=0.5, tint=0.84)
        if s > 0:
            for z in (zs[0] + 0.02, zs[2] - 0.02):
                strip(-0.25, z, width * 0.55, z, w=0.24, role_=iron, tint=0.95, dd=0.3)
    return u, n


def opening(k, c, right, up, w, h, depth, hole='hole', frame='wood_dark', ft=0.32, sill=True, tint=0.9, inner=0.9):
    """A window or hatch: a dark recess `depth` behind the wall face at c (its middle), framed in timber."""
    c, right, up = Vector(c), Vector(right).normalized(), Vector(up).normalized()
    out = right.cross(up)                      # (the caller's `right` runs so that right x up looks out of the wall)

    def P(a, b, dd=0.0):
        return c + right * a + up * b + out * dd
    hw, hh = w / 2, h / 2
    k.face([P(-hw, -hh, -depth), P(hw, -hh, -depth), P(hw, hh, -depth), P(-hw, hh, -depth)], hole, [inner, inner, 0.45, 0.45], want=out)
    for (a0, b0, a1, b1) in ((-hw, -hh, hw, -hh), (hw, -hh, hw, hh), (hw, hh, -hw, hh), (-hw, hh, -hw, -hh)):
        k.face([P(a0, b0, 0.02), P(a1, b1, 0.02), P(a1, b1, -depth), P(a0, b0, -depth)], hole, 0.8)
    for (ca, cb, ha, hb) in ((0, hh + ft / 2, hw + ft, ft / 2), (-hw - ft / 2, 0, ft / 2, hh), (hw + ft / 2, 0, ft / 2, hh)):
        k.box(P(ca, cb, 0.1), (ha, 0.16, hb), frame, tint, M=Matrix((right, -out, up)).transposed(), skip='+y')
    if sill:
        k.box(P(0, -hh - ft / 2, 0.2), (hw + ft * 1.5, 0.3, ft / 2), frame, tint * 1.05, M=Matrix((right, -out, up)).transposed(), skip='+y')
    return out
