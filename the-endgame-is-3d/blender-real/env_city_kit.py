# The Endgame is 3D, real look: the city set's kit (docs/SPEC-REAL.md, Round 2). Used by env_city.py and its
# env_city_*.py modules: materials, the face-by-face mesh builder, baked light, and the parts every building is put
# together from (masonry, timber framing, tiled and thatched roofs, windows, doors, chimneys, barrels, blocks).
#
# Conventions (the toon twin's, blender/env_city.py): 1 m = 1 world px; world x -> +X, world y (south) -> -Y, up +Z; a
# building's street front faces -Y; an object's origin is the middle of its rules footprint on the ground.

import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import common_real as CR  # noqa: E402
import env_util as U  # noqa: E402
from env_util import fbm, lerp, clamp, smoothstep  # noqa: E402

TAU = math.tau

# ------------------------------------------------------------------------------------------------ materials (by role)

# name: (colour, emissive, strength, double sided). The NAME picks the engine's surface (common_real.surface_of).
MATS = {
    'stone': ('#a39b8c', None, 0, False),            # walls, quays, the castle
    'stone_pale': ('#aaa08c', None, 0, False),       # dressed stone: quoins, sills, kerbs, copings
    'stone_dark': ('#7f796e', None, 0, False),       # plinths, flagstones, old footings
    'grit': ('#8e8778', None, 0, False),             # the dust and small stuff a rubble heap lies in
    'crack': ('#3b352f', None, 0, False),            # cracks and chips in stone
    'cobble': ('#8b857a', None, 0, False),
    'plaster': ('#d8cca9', None, 0, False),
    'plaster_bare': ('#9a8263', None, 0, False),     # daub and lath where the plaster fell off
    'wood': ('#80603f', None, 0, False),             # planks, doors, furniture, barrels
    'wood_dark': ('#54412f', None, 0, False),        # the oak frame
    'roof_slate': ('#5f6a76', None, 0, False),
    'roof_tile': ('#9f6048', None, 0, False),
    'roof_shingle': ('#806c58', None, 0, False),
    'thatch': ('#9c8a60', None, 0, False),
    'thatch_old': ('#75684b', None, 0, False),
    'interior': ('#39312b', None, 0, False),         # what shows through a hole, a doorway, the dark under a roof
    'interior_roof': ('#5a4b3c', None, 0, False),    # the loft seen through a hole in the roof (kept light: a black hole reads as a blot)
    'wood_rafter': ('#9c7b54', None, 0, False),      # rafters and battens laid bare
    'window_glass': ('#33424e', None, 0, False),     # an unlit pane (gloss: it mirrors the sky)
    'window_blue': ('#35599a', None, 0, False),      # stained glass
    'window_red': ('#9c2f2a', None, 0, False),
    'window_gold': ('#c99a32', None, 0, False),
    'window_green': ('#3f7a4a', None, 0, False),
    'window_lit': ('#f4c860', '#e8b850', 1.4, False),
    'lamp_glow': ('#ffdc8a', '#ffc860', 2.2, False),
    'iron': ('#3f4046', None, 0, False),             # wrought iron: straps, grilles, the portcullis, lamp posts
    'metal': ('#63646b', None, 0, False),
    'gold': ('#d9b24a', None, 0, False),
    'bronze': ('#96702c', None, 0, False),
    'cloth_red': ('#99392f', None, 0, True),
    'cloth_blue': ('#3f5c8a', None, 0, True),
    'cloth_green': ('#4a7347', None, 0, True),
    'cloth_gold': ('#b98f3c', None, 0, True),
    'cloth_cream': ('#cfc5a8', None, 0, True),
    'cloth_maroon': ('#662c23', None, 0, True),
    'paint_teal': ('#4a756e', None, 0, False),
    'paint_red': ('#8c3b30', None, 0, False),
    'water': ('#3a6670', None, 0, False),
    'fruit_red': ('#b5382e', None, 0, False),
    'fruit_green': ('#7fa63f', None, 0, False),
    'fruit_yellow': ('#d6b440', None, 0, False),
    'moss': ('#6b8a3c', None, 0, False),
    'leaf': ('#6f9a4e', None, 0, False),
    'rope': ('#a08a5c', None, 0, False),
    'basket': ('#a98a55', None, 0, False),
}
EMIT = {'window_lit', 'lamp_glow'}
NOAO = {'interior_roof', 'wood_rafter'}          # lit as if the sky came in through the hole: hardly any baked shade
VC = 0.8      # COLOR_0 is kept in 0..1: everything is scaled by VC and the base colours are 1 / VC brighter

# tent / awning colourways, index = p.v (tents) or seed % 4 (shop awnings): (main, stripe)
TENT = [('cloth_red', 'cloth_cream'), ('cloth_blue', 'cloth_cream'), ('cloth_green', 'cloth_cream'),
        ('cloth_gold', 'cloth_maroon')]


def get_mat(name):
    hx, emit, strength, ds = MATS[name]
    if emit:
        m = CR.mat(name, hx, emit=emit, emit_strength=strength, double_sided=ds)
    else:
        c = CR.lin(hx)
        m = CR.mat(name, (min(1.0, c[0] / VC), min(1.0, c[1] / VC), min(1.0, c[2] / VC), 1.0), double_sided=ds)
    m['base_hex'] = hx
    return m


def ctup(c):
    return (c, c, c) if isinstance(c, (int, float)) else tuple(c)


def cmul(c, k):
    c = ctup(c)
    k = ctup(k)
    return (c[0] * k[0], c[1] * k[1], c[2] * k[2])


def srand(*keys):
    h = 2166136261
    for k in keys:
        for ch in str(k):
            h = ((h ^ ord(ch)) * 16777619) & 0xFFFFFFFF
    return h


def h01(*ints):
    """A number in 0..1 from a few integers (the same every run, in any order of asking)."""
    h = 2166136261
    for v in ints:
        h = ((h ^ (int(v) & 0xFFFFFFFF)) * 16777619) & 0xFFFFFFFF
    h ^= h >> 15
    h = (h * 2246822519) & 0xFFFFFFFF
    h ^= h >> 13
    h = (h * 3266489917) & 0xFFFFFFFF
    h ^= h >> 16
    return h / 4294967296


def stone_tone(rng, vary=0.18, base=1.0):
    """One block's colour: lighter or darker, and a little warmer or cooler."""
    k = 1 - vary / 2 + vary * rng.random()
    h = rng.random() - 0.5
    return cmul(base, (k * (1 + h * 0.07), k, k * (1 - h * 0.09)))


# ------------------------------------------------------------------------------------------------ the mesh kit

_HEMI = []


def _hemi(n=12):
    """Directions over a hemisphere about +Z, cosine weighted, the same every run."""
    if not _HEMI:
        rnd = random.Random(11)
        for i in range(n):
            u, v = (i + rnd.random()) / n, rnd.random()
            r, a = math.sqrt(u), TAU * ((i * 0.618034 + v * 0.3) % 1.0)
            _HEMI.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(max(0.0, 1 - u)))))
    return _HEMI


class K:
    """Builds one object face by face. Flat faces have their own vertices and one colour each (hard, cut material);
    lofts share theirs and shade smooth (round things). A matrix stack places parts; `warp` bends everything (a
    sagging ridge, a lean); `mirror` builds the x-mirrored twin."""

    def __init__(self, name, seed=1, mirror=False):
        self.name = name
        self.bm = bmesh.new()
        self.cl = self.bm.loops.layers.float_color.new('Color')
        self.nl = self.bm.loops.layers.float_vector.new('NrmTmp')
        self.mats = []
        self.stack = [Matrix.Identity(4)]
        self.warp = None
        self.rng = random.Random(seed)
        self.seed = seed
        self.mirror = mirror

    # -- materials / transforms
    def mi(self, m):
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def push(self, M):
        self.stack.append(self.stack[-1] @ M)

    def pop(self):
        self.stack.pop()

    def at(self, loc=(0, 0, 0), yaw=0.0, pitch=0.0, roll=0.0, scale=None):
        M = Matrix.Translation(loc) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(pitch, 4, 'Y') \
            @ Matrix.Rotation(roll, 4, 'X')
        if scale is not None:
            s = ctup(scale)
            M = M @ Matrix.Diagonal((s[0], s[1], s[2], 1))
        self.push(M)

    def P(self, p):
        v = self.stack[-1] @ Vector(p)
        if self.warp:
            v = self.warp(v)
        if self.mirror:
            v.x = -v.x
        return v

    def D(self, d):
        """A direction in the current frame -> object space."""
        v = self.stack[-1].to_3x3() @ Vector(d)
        if self.mirror:
            v.x = -v.x
        return v

    def _flipped(self):
        return (self.stack[-1].to_3x3().determinant() < 0) != self.mirror

    # -- faces
    def face(self, pts, m, col=1.0, out=None, nrm=None, smooth=False):
        """One flat polygon with its own vertices. out: a direction (current frame) its front must look along.
        nrm(co) -> a shading normal per corner (object space), for facets of a round thing."""
        if len(pts) < 3:
            return None
        vs = [self.bm.verts.new(self.P(p)) for p in pts]
        if out is None and self._flipped():
            vs.reverse()
        try:
            f = self.bm.faces.new(vs)
        except ValueError:
            return None
        f.material_index = self.mi(m)
        f.smooth = smooth or nrm is not None
        if out is not None:
            f.normal_update()
            if f.normal.dot(self.D(out)) < 0:
                f.normal_flip()
        c = ctup(col)
        for l in f.loops:
            l[self.cl] = (c[0], c[1], c[2], 1.0)
            if nrm is not None:
                n = Vector(nrm(l.vert.co))
                if n.length > 1e-6:
                    l[self.nl] = n.normalized()
        return f

    def box(self, lo, hi, m, col=1.0, skip='b', cols=None):
        x0, y0, z0 = lo
        x1, y1, z1 = hi
        F = {
            't': ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1)),
            'b': ([(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)], (0, 0, -1)),
            's': ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0)),
            'n': ([(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], (0, 1, 0)),
            'e': ([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], (1, 0, 0)),
            'w': ([(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], (-1, 0, 0)),
        }
        for key, (pts, o) in F.items():
            if key in skip:
                continue
            self.face(pts, m, cols[key] if cols and key in cols else col, out=o)

    def obox(self, c, half, m, col=1.0, yaw=0.0, pitch=0.0, roll=0.0, skip='b', cols=None):
        self.at(c, yaw, pitch, roll)
        self.box((-half[0], -half[1], -half[2]), half, m, col, skip, cols)
        self.pop()

    def block(self, c, half, m, col=1.0, yaw=0.0, pitch=0.0, roll=0.0, rng=None, jit=0.18, skip='b'):
        """A hewn block: a box whose corners are knocked about a little, each face its own tone."""
        rng = rng or self.rng
        self.at(c, yaw, pitch, roll)
        hx, hy, hz = half
        cn = {}
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    j = jit * min(hx, hy, hz)
                    cn[(sx, sy, sz)] = (sx * hx + rng.uniform(-j, j), sy * hy + rng.uniform(-j, j),
                                        sz * hz + (rng.uniform(-j, j) if sz > 0 else 0.0))
        F = {'t': [(-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)], 'b': [(-1, 1, -1), (1, 1, -1), (1, -1, -1), (-1, -1, -1)],
             's': [(-1, -1, -1), (1, -1, -1), (1, -1, 1), (-1, -1, 1)], 'n': [(1, 1, -1), (-1, 1, -1), (-1, 1, 1), (1, 1, 1)],
             'e': [(1, -1, -1), (1, 1, -1), (1, 1, 1), (1, -1, 1)], 'w': [(-1, 1, -1), (-1, -1, -1), (-1, -1, 1), (-1, 1, 1)]}
        O = {'t': (0, 0, 1), 'b': (0, 0, -1), 's': (0, -1, 0), 'n': (0, 1, 0), 'e': (1, 0, 0), 'w': (-1, 0, 0)}
        for key, q in F.items():
            if key in skip:
                continue
            self.face([cn[p] for p in q], m, cmul(col, 0.93 + 0.14 * rng.random()), out=O[key])
        self.pop()

    def loft(self, rings, m, col=1.0, colfn=None, closed=True, smooth=True, cap0=False, cap1=False, capcol=None):
        """Skins a run of rings (lists of points in the current frame, all the same length; one point = a tip).
        Rings wind counter-clockwise seen from where the run is heading. colfn(i, k) -> a colour for ring i, point k."""
        mi = self.mi(m)
        flip = self._flipped()
        vs = [[self.bm.verts.new(self.P(p)) for p in r] for r in rings]
        cols = [[cmul(col, colfn(i, k)) if colfn else ctup(col) for k in range(len(r))] for i, r in enumerate(rings)]
        vc = {}
        for i, r in enumerate(vs):
            for kk, v in enumerate(r):
                vc[v] = cols[i][kk]

        def mk(q, c=None, sm=smooth):
            if flip:
                q = list(reversed(q))
            try:
                f = self.bm.faces.new(q)
            except ValueError:
                return
            f.material_index = mi
            f.smooth = sm
            for l in f.loops:
                cc = c if c is not None else vc[l.vert]
                l[self.cl] = (cc[0], cc[1], cc[2], 1.0)
        for a, b in zip(vs, vs[1:]):
            if len(a) == 1 and len(b) == 1:
                continue
            n = max(len(a), len(b))
            for kk in range(n if closed else n - 1):
                k2 = (kk + 1) % n
                if len(a) == 1:
                    mk([a[0], b[k2], b[kk]])
                elif len(b) == 1:
                    mk([a[kk], a[k2], b[0]])
                else:
                    mk([a[kk], a[k2], b[k2], b[kk]])
        cc_ = ctup(capcol if capcol is not None else col)
        if cap0 and len(vs[0]) > 2:
            mk([self.bm.verts.new(v.co) for v in reversed(vs[0])], cc_, False)
        if cap1 and len(vs[-1]) > 2:
            mk([self.bm.verts.new(v.co) for v in vs[-1]], cc_, False)
        return vs

    def ring(self, c, r, z, seg, a0=0.0, ry=None):
        ry = r if ry is None else ry
        return [(c[0] + math.cos(a0 + TAU * i / seg) * r, c[1] + math.sin(a0 + TAU * i / seg) * ry, z) for i in range(seg)]

    def lathe(self, c, profile, m, col=1.0, seg=12, colfn=None, a0=0.0, cap1=False, cap0=False, capcol=None, smooth=True):
        """Spins [(radius, z), ...] round the vertical through c. A radius of 0 makes a tip."""
        rings = [[(c[0], c[1], z)] if r <= 1e-6 else self.ring(c, r, z, seg, a0) for r, z in profile]
        return self.loft(rings, m, col, colfn, cap0=cap0, cap1=cap1, capcol=capcol, smooth=smooth)

    def cyl(self, c, r, z0, z1, m, col=1.0, seg=8, r1=None, cap='t', capcol=None, colfn=None, a0=0.0):
        r1 = r if r1 is None else r1
        self.lathe(c, [(r, z0), (r1, z1)], m, col, seg, colfn, a0, cap1='t' in cap and r1 > 1e-4, cap0='b' in cap, capcol=capcol)

    def drum(self, c, r, z0, z1, m, rng, seg=16, rows=8, r1=None, vary=0.18, base=1.0, grad=0.0, a0=0.0, arc=TAU, skipfn=None):
        """A round tower wall laid in courses of blocks: flat quads, each its own tone, shaded round."""
        r1 = r if r1 is None else r1
        Mx = self.stack[-1]
        cf = Mx @ Vector((c[0], c[1], 0))
        if self.mirror:
            cf.x = -cf.x

        def nfn(co):
            d = co - cf
            d.z = 0
            return d
        for j in range(rows):
            ta, tb = j / rows, (j + 1) / rows
            za, zb = lerp(z0, z1, ta), lerp(z0, z1, tb)
            ra, rb = lerp(r, r1, ta), lerp(r, r1, tb)
            off = 0.5 if j % 2 else 0.0
            for i in range(seg):
                if skipfn and skipfn(i, j):
                    continue
                aa = a0 + arc * (i + off) / seg
                ab = a0 + arc * (i + 1 + off) / seg
                colr = cmul(stone_tone(rng, vary, base), 1 - grad + grad * (j + 0.5) / rows)
                self.face([(c[0] + math.cos(aa) * ra, c[1] + math.sin(aa) * ra, za),
                           (c[0] + math.cos(ab) * ra, c[1] + math.sin(ab) * ra, za),
                           (c[0] + math.cos(ab) * rb, c[1] + math.sin(ab) * rb, zb),
                           (c[0] + math.cos(aa) * rb, c[1] + math.sin(aa) * rb, zb)], m, colr,
                          out=(math.cos((aa + ab) / 2), math.sin((aa + ab) / 2), 0), nrm=nfn)

    def cone(self, c, r, z0, z1, m, col=1.0, seg=8, a0=0.0, colfn=None):
        self.lathe(c, [(r, z0), (0, z1)], m, col, seg, colfn, a0)

    def ball(self, c, r, m, col=1.0, squash=1.0):
        """A small round thing (fruit, a finial, a pebble): twenty smooth triangles."""
        x, y, z = c
        a0 = (x * 1.7 + y * 2.3) % 1.0
        self.loft([[(x, y, z - r * squash)], self.ring((x, y), r * 0.86, z - r * squash * 0.5, 5, a0), self.ring((x, y), r * 0.86, z + r * squash * 0.5, 5, a0),
                   [(x, y, z + r * squash)]], m, col, colfn=lambda i, k: (0.72, 0.86, 1.04, 1.1)[i])

    def pyramid(self, lo, hi, zt, m, col=1.0, apex=None):
        x0, y0, z0 = lo
        x1, y1 = hi
        ap = apex or ((x0 + x1) / 2, (y0 + y1) / 2, zt)
        q = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)]
        o = [(0, -1, 0.5), (1, 0, 0.5), (0, 1, 0.5), (-1, 0, 0.5)]
        for i in range(4):
            self.face([q[i], q[(i + 1) % 4], ap], m, col, out=o[i])

    def strip(self, pts, width, m, col=1.0, out=(0, -1, 0), wdir=(1, 0, 0), taper=True):
        """A ribbon along a polyline (cracks, straps): width across `wdir`, faces `out`."""
        wv = Vector(wdir)
        n = len(pts)
        for i in range(n - 1):
            wa = width * (1 - 0.75 * i / (n - 1)) if taper else width
            wb = width * (1 - 0.75 * (i + 1) / (n - 1)) if taper else width
            a, b = Vector(pts[i]), Vector(pts[i + 1])
            self.face([a - wv * wa / 2, a + wv * wa / 2, b + wv * wb / 2, b - wv * wb / 2], m, col, out=out)

    def beam(self, a, b, w, t, m, col=1.0, out=(0, -1, 0), faces='fsb'):
        """A timber between two points lying on a wall plane, standing t proud of it along `out`, w wide.
        faces: f = its front, s = its two long sides, e = its two ends."""
        a, b, o = Vector(a), Vector(b), Vector(out).normalized()
        d = (b - a)
        if d.length < 1e-6:
            return
        d.normalize()
        s = d.cross(o).normalized() * (w / 2)
        p = [a - s, a + s, b + s, b - s]
        q = [v + o * t for v in p]
        if 'f' in faces:
            self.face(q, m, col, out=o)
        if 's' in faces:
            self.face([p[1], p[2], q[2], q[1]], m, cmul(col, 0.92), out=s)
            self.face([p[0], p[3], q[3], q[0]], m, cmul(col, 0.92), out=-s)
        if 'e' in faces:
            self.face([p[0], p[1], q[1], q[0]], m, col, out=-d)
            self.face([p[2], p[3], q[3], q[2]], m, col, out=d)

    # -- finish
    def finish(self, ao=0.56, ao_dist=5.0, floor=0.0, dirt=1.6, grain=1.0, bleach=0.06):
        """To an object, with its light baked into COLOR_0: ambient occlusion by ray casting (the ground as a floor at
        z = floor, None for none), dirt and damp near the ground (dirt = how high), a little hue drift, clamped to
        0.35..1."""
        bm, cl = self.bm, self.cl
        ob = U.new_obj(self.name, bm, [get_mat(m) for m in self.mats])
        me = ob.data
        at = me.attributes.get('NrmTmp')
        if at is not None:
            vals = [Vector(d.vector) for d in at.data]
            if any(v.length > 0.5 for v in vals):
                cn = [Vector(c.vector) for c in me.corner_normals]
                me.normals_split_custom_set([vals[i] if vals[i].length > 0.5 else cn[i] for i in range(len(vals))])
            me.attributes.remove(me.attributes.get('NrmTmp'))
        ca = me.color_attributes
        ca.active_color = ca['Color']
        ca.render_color_index = ca.find('Color')
        emit = {i for i, m in enumerate(self.mats) if m in EMIT}
        soft = {i for i, m in enumerate(self.mats) if m.startswith('cloth') or m.startswith('window') or m == 'water'}
        noao = {i for i, m in enumerate(self.mats) if m in NOAO}
        b2 = bmesh.new()
        b2.from_mesh(me)
        bvh = BVHTree.FromBMesh(b2)
        b2.free()
        hemi = _hemi()
        cn = me.corner_normals
        data = ca['Color'].data
        sd = (self.seed % 97) * 0.37
        cache = {}
        for poly in me.polygons:
            if poly.material_index in emit:
                continue
            ctr = poly.center
            for li in poly.loop_indices:
                co = me.vertices[me.loops[li].vertex_index].co
                n = Vector(cn[li].vector)
                k = 1.0
                if ao > 0:
                    key = (round(co.x, 2), round(co.y, 2), round(co.z, 2), round(n.x, 1), round(n.y, 1), round(n.z, 1),
                           round(ctr.x * 0.5), round(ctr.y * 0.5), round(ctr.z * 0.5))
                    occ = cache.get(key)
                    if occ is None:
                        o = co + n * 0.06 + (ctr - co) * 0.1
                        t = n.orthogonal().normalized()
                        b = n.cross(t)
                        hit = 0.0
                        for d in hemi:
                            r = t * d.x + b * d.y + n * d.z
                            h = bvh.ray_cast(o, r, ao_dist)
                            if h[0] is not None:
                                hit += 1.0 - 0.7 * h[3] / ao_dist
                            elif floor is not None and r.z < -1e-3:
                                tt = (floor - o.z) / r.z
                                if 0 < tt < ao_dist:
                                    hit += 1.0 - 0.7 * tt / ao_dist
                        occ = hit / len(hemi)
                        cache[key] = occ
                    k *= 1.0 - ao * occ * (0.6 if poly.material_index in soft else 0.2 if poly.material_index in noao else 1.0)
                c = data[li].color
                g = fbm((co.x * 0.16, co.y * 0.16, co.z * 0.2), 2, sd) * grain
                r_, g_, b_ = c[0] * k * (1 + g * 0.09), c[1] * k * (1 + g * 0.05), c[2] * k * (1 - g * 0.08)
                if dirt and floor is not None and poly.material_index not in soft:
                    # damp and splashed dirt at the foot: darker and a little greener-brown
                    w = (1 - smoothstep(0.0, dirt, co.z - floor)) * (0.6 + 0.4 * fbm((co.x * 0.3, co.y * 0.3, 0.0), 2, sd + 3))
                    r_, g_, b_ = r_ * (1 - 0.2 * w), g_ * (1 - 0.17 * w), b_ * (1 - 0.24 * w)
                if bleach and n.z > 0.5:
                    r_, g_, b_ = r_ * (1 + bleach), g_ * (1 + bleach), b_ * (1 + bleach * 0.7)
                r_, g_, b_ = r_ * VC, g_ * VC, b_ * VC
                mx = max(r_, g_, b_, 1e-6)
                s = 1.0
                if mx < 0.35 * VC:
                    s = 0.35 * VC / mx
                elif mx > 1.0:
                    s = 1.0 / mx
                data[li].color = (min(1.0, r_ * s), min(1.0, g_ * s), min(1.0, b_ * s), 1.0)
        for poly in me.polygons:
            if poly.material_index in emit:
                for li in poly.loop_indices:
                    data[li].color = (1.0, 1.0, 1.0, 1.0)
        return ob


def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


# ------------------------------------------------------------------------------------------------ masonry

def masonry(k, a, b, z0, z1, rng, out, m='stone', course=1.7, block=2.8, vary=0.18, base=1.0, grad=0.0, proud=0.0,
            mapfn=None, nrm=None):
    """A wall face from a to b (x, y) between z0 and z1, laid in courses of blocks, each its own tone (the engine's
    stone surface does the grain). mapfn(u, z) -> point overrides the straight run (u = distance from a)."""
    ax, ay = a
    bx, by = b
    L = math.hypot(bx - ax, by - ay)
    if L < 1e-6:
        return
    ux, uy = (bx - ax) / L, (by - ay) / L
    o = Vector(out)
    pf = mapfn or (lambda u, z: (ax + ux * u + o.x * proud, ay + uy * u + o.y * proud, z))
    rows = max(1, round((z1 - z0) / course))
    for j in range(rows):
        za, zb = lerp(z0, z1, j / rows), lerp(z0, z1, (j + 1) / rows)
        u = -(block * (0.5 if j % 2 else 0.0)) - rng.uniform(0, block * 0.25)
        while u < L - 1e-3:
            bw = block * rng.uniform(0.7, 1.3)
            ua, ub = max(u, 0.0), min(u + bw, L)
            if L - ub < block * 0.3:
                ub = L
            if ub - ua > 1e-3:
                c = cmul(stone_tone(rng, vary, base), 1 - grad + grad * (j + 0.5) / rows)
                k.face([pf(ua, za), pf(ub, za), pf(ub, zb), pf(ua, zb)], m, c, out=out, nrm=nrm)
            u = ub if ub >= L else u + bw


def quoins(k, x, y, z0, z1, rng, sx, m='stone_pale', h=1.7, long=1.9, short=1.1, proud=0.16, depth=None, sy=-1):
    """Dressed corner stones up a corner at (x, y): sx = which way the wall runs from it along X (+1 / -1), sy = which
    way the street face looks along Y. Alternating long and short, standing a little proud on both faces."""
    n = max(1, round((z1 - z0) / h))
    for j in range(n):
        za, zb = lerp(z0, z1, j / n) + 0.05, lerp(z0, z1, (j + 1) / n) - 0.05
        lx = long if j % 2 == 0 else short
        ly = short if j % 2 == 0 else long
        if depth is not None:
            ly = min(ly, depth)
        c = stone_tone(rng, 0.12)
        yf = y + sy * proud
        xo = x - sx * proud
        k.face([(xo, yf, za), (x + sx * lx, yf, za), (x + sx * lx, yf, zb), (xo, yf, zb)], m, c, out=(0, sy, 0))
        k.face([(xo, yf, za), (xo, y - sy * ly, za), (xo, y - sy * ly, zb), (xo, yf, zb)], m, cmul(c, 0.95), out=(-sx, 0, 0))
        k.face([(xo, yf, zb), (x + sx * lx, yf, zb), (x + sx * lx, y, zb), (xo, y, zb)], m, c, out=(0, 0, 1))


def foot_rubble(k, x0, x1, y, rng, n, m='stone', smin=0.5, smax=1.1):
    for _ in range(n):
        s = rng.uniform(smin, smax)
        k.block((rng.uniform(x0, x1), y - rng.uniform(0.3, 1.6), s * 0.5), (s, s * 0.8, s * 0.55), m,
                stone_tone(rng, 0.25, 0.95), yaw=rng.uniform(0, 3), roll=rng.uniform(-0.3, 0.3), rng=rng)


def crack(k, x, z, length, y, rng, width=0.36, m='crack', out=(0, -1, 0), mapfn=None, col=1.0, outfn=None, segl=1.5):
    """A zigzag crack running down a wall face from (x, z), with a branch."""
    uz = []
    n = max(2, int(length / segl))
    for i in range(n + 1):
        uz.append((x + (rng.uniform(-0.5, 0.5) * segl if i else 0), max(0.3, z - length * i / n)))
    pf = mapfn or (lambda u, zz: (u, y, zz))
    for i in range(n):
        wa = width * (1 - 0.75 * i / n)
        wb = width * (1 - 0.75 * (i + 1) / n)
        (ua, za), (ub, zb) = uz[i], uz[i + 1]
        k.face([pf(ua - wa / 2, za), pf(ua + wa / 2, za), pf(ub + wb / 2, zb), pf(ub - wb / 2, zb)], m, col,
               out=outfn(ua, za) if outfn else out)
    if n >= 3:
        (ua, za) = uz[n // 2]
        ub, zb = ua + rng.choice([-1, 1]) * rng.uniform(1.0, 2.0), za - rng.uniform(0.8, 1.8)
        w = width * 0.5
        k.face([pf(ua - w / 2, za), pf(ua + w / 2, za), pf(ub, zb)], m, col, out=outfn(ua, za) if outfn else out)


# ------------------------------------------------------------------------------------------------ roofs

ROOFS = {
    # tile width, course (along the slope), lift of a tile's lower edge, how ragged the lower edges are, tone
    # variation, the tint of a mossy tile, the share of mossy tiles
    'roof_slate': dict(tw=1.9, course=1.75, th=0.2, rag=0.12, vary=0.26, moss=(0.78, 0.98, 0.72), mossy=0.07, ridge='stone_dark'),
    'roof_tile': dict(tw=1.7, course=1.6, th=0.26, rag=0.1, vary=0.3, moss=(0.72, 0.9, 0.7), mossy=0.05, ridge='roof_tile'),
    'roof_shingle': dict(tw=1.45, course=1.9, th=0.2, rag=0.3, vary=0.3, moss=(0.8, 1.0, 0.72), mossy=0.1, ridge='wood_dark'),
}


def roof_holes(rng, stage):
    """Where tiles are missing: ellipses (side, u 0..1 along the ridge, t 0..1 up the slope, ru, rt)."""
    if stage <= 0:
        return []
    if stage == 1:
        return [('s', rng.uniform(0.2, 0.8), rng.uniform(0.3, 0.75), 0.07, 0.12),
                ('s', rng.uniform(0.1, 0.9), rng.uniform(0.15, 0.85), 0.045, 0.08),
                ('n', rng.uniform(0.15, 0.85), rng.uniform(0.3, 0.8), 0.06, 0.12)]
    u = rng.uniform(0.25, 0.75)
    # the cave-in: about a sixth of the street slope, running up over the ridge (a bigger hole reads as a black blot
    # from the game camera, not as a roof with a hole in it)
    return [('s', u, 0.84, 0.15, 0.25), ('n', u, 0.92, 0.12, 0.18),
            ('s', rng.uniform(0.08, 0.92), rng.uniform(0.15, 0.6), 0.05, 0.09),
            ('s', rng.uniform(0.08, 0.92), rng.uniform(0.15, 0.6), 0.045, 0.08),
            ('n', rng.uniform(0.1, 0.9), rng.uniform(0.2, 0.7), 0.06, 0.12)]


def _holed(holes, side, u, t, rv=None):
    """Is the point (u along the ridge, t up the slope) in a hole? The outline wanders (the same way every time), so
    a hole is ragged but in one piece."""
    for hi, (s, hu, ht, ru, rt) in enumerate(holes):
        if s != side:
            continue
        a = math.atan2((t - ht) / rt, (u - hu) / ru)
        wob = 1.0 + 0.28 * math.sin(a * 3 + hi * 1.7 + hu * 9) + 0.16 * math.sin(a * 7 + hi + ht * 5)
        d = ((u - hu) / ru) ** 2 + ((t - ht) / rt) ** 2
        if d < wob * wob * 0.8:
            return True
    return False


def gable_roof(k, x0, x1, ys, yn, yr, ze_s, ze_n, zr, m, seed, holes=(), fine=(1.0, 1.45), base=1.0, barge='wood_dark',
               fascia=True, style=None):
    """A pitched roof whose ridge runs along local X at y = yr, from the south eave (ys, ze_s) and the north eave
    (yn, ze_n) up to zr. Tiles are laid in lapped courses: each tile a quad with its lower edge lifted off the course
    below and its own tone, a dark step under every course. fine: tile size factor per side (south, north): the side
    the camera sees gets the small tiles. seed: a tile keeps its tone whatever else is missing (damage stages)."""
    S = dict(ROOFS[m])
    if style:
        S.update(style)
    W = x1 - x0
    for side, ye, ze, sgn, fk in (('s', ys, ze_s, -1, fine[0]), ('n', yn, ze_n, 1, fine[1])):
        sc = 1 if side == 's' else 2
        run, rise = abs(yr - ye), zr - ze
        L = math.hypot(run, rise)
        ny_, nz_ = sgn * rise / L, run / L                 # the slope's normal (y, z)
        n = max(3, round(L / (S['course'] * fk)))
        nx = max(3, round(W / (S['tw'] * fk)))
        th = S['th'] * (0.8 + 0.2 * fk)
        out = (0, ny_, nz_)

        def pt(x, t, lift):
            return (x, lerp(ye, yr, t) + ny_ * lift, lerp(ze, zr, t) + nz_ * lift)
        if holes:
            # what shows through: the dark under the roof, and the rafters
            k.face([pt(x0 + 0.2, 0.02, -0.34), pt(x1 - 0.2, 0.02, -0.34), pt(x1 - 0.2, 1.0, -0.34), pt(x0 + 0.2, 1.0, -0.34)], 'interior_roof',
                   1.0, out=out)
            nr = max(3, round(W / 2.2))
            for i in range(nr + 1):
                xr = x0 + 0.5 + (W - 1.0) * i / nr
                if any(s == side and abs((xr - x0) / W - hu) < ru * 1.3 for (s, hu, ht, ru, rt) in holes):
                    k.face([pt(xr - 0.28, 0.03, -0.14), pt(xr + 0.28, 0.03, -0.14), pt(xr + 0.28, 1.0, -0.14), pt(xr - 0.28, 1.0, -0.14)],
                           'wood_rafter', 1.0, out=out)
            for (s, hu, ht, ru, rt) in holes:          # the battens the tiles hung on, across the gap
                if s != side:
                    continue
                nb_ = max(2, round(rt * 2 * L / 1.7))
                for i in range(nb_):
                    tb_ = ht - rt + 2 * rt * (i + 0.5) / nb_
                    if 0.04 < tb_ < 0.97:
                        xa_, xb_ = max(x0 + 0.3, x0 + W * (hu - ru * 1.2)), min(x1 - 0.3, x0 + W * (hu + ru * 1.2))
                        k.face([pt(xa_, tb_ - 0.09 / L, -0.06), pt(xb_, tb_ - 0.09 / L, -0.06), pt(xb_, tb_ + 0.09 / L, -0.06),
                                pt(xa_, tb_ + 0.09 / L, -0.06)], 'wood_rafter', 0.85, out=out)
        for j in range(n):
            t0, t1 = j / n, min(1.0, (j + 1.3) / n)
            odd = j % 2 == 1
            rowk = 0.9 + 0.1 * (j + 1) / n
            any_tile = False
            for ii in range(nx + (1 if odd else 0)):
                if odd:
                    ua, ub = max(0.0, (ii - 0.5) / nx), min(1.0, (ii + 0.5) / nx)
                else:
                    ua, ub = ii / nx, (ii + 1) / nx
                if _holed(holes, side, (ua + ub) / 2, (j + 0.5) / n, h01(seed, sc, j, ii, 9)):
                    continue
                any_tile = True
                col = cmul(base, (1 - S['vary'] / 2 + S['vary'] * h01(seed, sc, j, ii, 1)) * rowk)
                r = h01(seed, sc, j, ii, 2)
                if r < S['mossy']:
                    col = cmul(col, S['moss'])
                elif r < S['mossy'] + 0.08:
                    col = cmul(col, 1.12)
                drop = h01(seed, sc, j, ii, 3) * S['rag'] / L
                slip = (h01(seed, sc, j, ii, 4) - 0.5) * 0.06 if S['rag'] > 0.2 else 0.0
                xa, xb = lerp(x0, x1, ua) + (0.04 if ua > 0 else 0), lerp(x0, x1, ub) - (0.04 if ub < 1 else 0)
                k.face([pt(xa, t0 - drop, th), pt(xb, t0 - drop + slip, th), pt(xb, t1, 0.03), pt(xa, t1, 0.03)], m, col, out=out)
                if holes:      # (a damaged roof: each tile brings its own step, so none hangs over a gap)
                    k.face([pt(xa, t0, 0.0), pt(xb, t0, 0.0), pt(xb, t0, th), pt(xa, t0, th)], m, cmul(base, 0.55), out=(0, sgn, 0.2))
            if any_tile and not holes:
                # the shadowed step under this course's lower edge
                k.face([pt(x0, t0, 0.0), pt(x1, t0, 0.0), pt(x1, t0, th), pt(x0, t0, th)], m, cmul(base, 0.55), out=(0, sgn, 0.2))
        if fascia:
            # the eave: a board under the lowest course
            k.face([pt(x0, 0.0, -0.55), pt(x1, 0.0, -0.55), pt(x1, 0.0, th * 0.6), pt(x0, 0.0, th * 0.6)], barge or 'wood_dark', 0.9,
                   out=(0, sgn, 0))
        if barge:
            # bargeboards down both verges
            for xv, o in ((x0, -1), (x1, 1)):
                k.face([pt(xv, 0.0, -0.5), pt(xv, 1.0, -0.5), pt(xv, 1.0, th + 0.12), pt(xv, 0.0, th + 0.12)], barge, 0.9, out=(o, 0, 0))
                k.face([pt(xv, 0.0, th + 0.12), pt(xv, 1.0, th + 0.12), pt(xv - o * 0.42, 1.0, th + 0.12), pt(xv - o * 0.42, 0.0, th + 0.12)],
                       barge, 1.0, out=out)
    # ridge tiles: lapped saddle pieces
    nrg = max(3, round(W / 2.0))
    rm = S['ridge']
    for i in range(nrg):
        u = (i + 0.5) / nrg
        if _holed(holes, 's', u, 0.97) and _holed(holes, 'n', u, 0.97):
            continue
        xa, xb = lerp(x0, x1, i / nrg) - 0.02, lerp(x0, x1, (i + 1) / nrg) + 0.1
        c = cmul(base, 0.92 + 0.2 * h01(seed, 7, i))
        za, zb = zr + 0.52, zr + 0.4
        k.face([(xa, yr - 0.75, zr + 0.02), (xb, yr - 0.75, zr - 0.06), (xb, yr, zb), (xa, yr, za)], rm, c, out=(0, -1, 1))
        k.face([(xb, yr + 0.75, zr - 0.06), (xa, yr + 0.75, zr + 0.02), (xa, yr, za), (xb, yr, zb)], rm, cmul(c, 0.94), out=(0, 1, 1))
    for xv, o in ((x0 - 0.02, -1), (x1 + 0.1, 1)):
        k.face([(xv, yr - 0.75, zr), (xv, yr + 0.75, zr), (xv, yr, zr + 0.5)], rm, 0.8, out=(o, 0, 0))


def thatch_roof(k, x0, x1, ys, yn, yr, ze_s, ze_n, zr, rng, holes=(), thick=1.0, m='thatch'):
    """A thatched roof: a thick soft coat in two laps with rounded, shaggy eaves (smooth, shared vertices), its straw
    streaked and weathered in the vertex colours, a block-cut ridge with a scalloped edge, the cut ends showing at
    the verges. Round a hole the coat sags in, so its thickness shows."""
    W = x1 - x0
    nx = max(8, round(W / 1.5))
    sd = rng.random() * 50
    # (t up the slope, how thick the coat is there): under the eave, round its lip, the lower coat, the lap of the
    # upper coat over it, up to the ridge
    PS = [(0.04, -0.1), (-0.03, 0.75), (0.03, 1.3), (0.16, 1.42), (0.32, 1.32), (0.46, 1.14), (0.49, 1.62), (0.58, 1.5), (0.67, 1.38), (0.76, 1.28),
          (0.85, 1.16), (0.93, 1.07), (1.0, thick)]
    PN = [(0.04, -0.1), (-0.02, 1.2), (0.2, 1.4), (0.4, 1.4), (0.6, 1.3), (0.8, 1.15), (1.0, thick)]
    for side, ye, ze, sgn, prof in (('s', ys, ze_s, -1, PS), ('n', yn, ze_n, 1, PN)):
        run, rise = abs(yr - ye), zr - ze
        L = math.hypot(run, rise)
        ny_, nz_ = sgn * rise / L, run / L
        cols_ = len(prof)
        gone = set()
        if holes:
            for i in range(nx):
                for j in range(1, cols_ - 1):
                    u = (i + 0.5) / nx
                    tm = (prof[j][0] + prof[j + 1][0]) / 2
                    if _holed(holes, side, u + 0.03 * fbm((u * 9, tm * 7, sd), 2), tm + 0.05 * fbm((u * 7, tm * 9, sd + 5), 2)):
                        gone.add((i, j))
            k.face([(x0 + 0.2, lerp(ye, yr, 0.03) - ny_ * 0.3, lerp(ze, zr, 0.03) - nz_ * 0.3),
                    (x1 - 0.2, lerp(ye, yr, 0.03) - ny_ * 0.3, lerp(ze, zr, 0.03) - nz_ * 0.3),
                    (x1 - 0.2, yr - ny_ * 0.3, zr - nz_ * 0.3), (x0 + 0.2, yr - ny_ * 0.3, zr - nz_ * 0.3)], 'interior_roof', 1.0,
                   out=(0, ny_, nz_))
            nr = max(3, round(W / 2.2))
            for i in range(nr + 1):
                xr = x0 + 0.5 + (W - 1.0) * i / nr
                if any(s == side and abs((xr - x0) / W - hu) < ru * 1.3 for (s, hu, ht, ru, rt) in holes):
                    k.face([(xr - 0.24, lerp(ye, yr, 0.03) - ny_ * 0.12, lerp(ze, zr, 0.03) - nz_ * 0.12),
                            (xr + 0.24, lerp(ye, yr, 0.03) - ny_ * 0.12, lerp(ze, zr, 0.03) - nz_ * 0.12),
                            (xr + 0.24, yr - ny_ * 0.12, zr - nz_ * 0.12), (xr - 0.24, yr - ny_ * 0.12, zr - nz_ * 0.12)], 'wood_rafter', 1.0,
                           out=(0, ny_, nz_))
        sunk = set()
        for (i, j) in gone:
            sunk.update([(i, j), (i + 1, j), (i, j + 1), (i + 1, j + 1)])
        grid, gcol = [], []
        for i in range(nx + 1):
            x = lerp(x0, x1, i / nx)
            row, crow = [], []
            for j, (t, lift) in enumerate(prof):
                if j > 0:
                    lift += fbm((x * 0.55, t * 6.0, sd), 2) * 0.2
                if j in (1, 2):
                    t += fbm((x * 0.8, j * 3.1, sd + 11), 2) * 0.03          # a ragged eave line
                streak = (0.72 + 0.4 * (fbm((x * 1.6, t * 1.3, sd + 7), 2) * 0.5 + 0.5)) * (1.0 + 0.16 * fbm((x * 0.22, t * 2.2, sd + 23), 2))
                weather = lerp(0.7, 1.04, smoothstep(0.0, 1.0, t)) if j > 0 else 0.5     # damp and grey low down, dark under the eave
                if side == 's' and j == 5:
                    weather *= 0.74                                            # the shadow under the lap
                c = streak * weather * (1.0 if side == 's' else 0.8)             # the north slope stays damp: darker, greener
                c *= 0.9 + 0.2 * h01(int(sd * 97), i)                            # bundle by bundle
                col = (c, c * (1.0 + 0.02 * (1 - t)) * (1.0 if side == 's' else 1.06), c * lerp(1.06, 0.9, t))
                if (i, j) in sunk:
                    lift = min(lift, 0.12)
                    col = cmul(col, 0.6)
                row.append((x, lerp(ye, yr, t) + ny_ * lift, lerp(ze, zr, t) + nz_ * lift))
                crow.append(col)
            grid.append(row)
            gcol.append(crow)
        # shared vertices, so the coat shades as one soft surface; cells over a hole are left out
        mi = k.mi(m)
        vs = [[k.bm.verts.new(k.P(p)) for p in row] for row in grid]
        flip = k._flipped() != (side == 'n')
        for i in range(nx):
            for j in range(cols_ - 1):
                if (i, j) in gone:
                    continue
                q = [vs[i][j], vs[i + 1][j], vs[i + 1][j + 1], vs[i][j + 1]]
                idx = {q[0]: (i, j), q[1]: (i + 1, j), q[2]: (i + 1, j + 1), q[3]: (i, j + 1)}
                if flip:
                    q.reverse()
                try:
                    f = k.bm.faces.new(q)
                except ValueError:
                    continue
                f.material_index = mi
                f.smooth = True
                for l in f.loops:
                    a, b = idx[l.vert]
                    c = gcol[a][b]
                    l[k.cl] = (c[0], c[1], c[2], 1.0)
        # the cut ends at the verges
        for xv, o in ((x0, -1), (x1, 1)):
            k.face([(xv, lerp(ye, yr, 0.0) - ny_ * 0.1, lerp(ze, zr, 0.0) - nz_ * 0.1), (xv, yr - ny_ * 0.1, zr - nz_ * 0.1),
                    (xv, yr + ny_ * thick, zr + nz_ * thick),
                    (xv, lerp(ye, yr, 0.3) + ny_ * 1.35, lerp(ze, zr, 0.3) + nz_ * 1.35),
                    (xv, lerp(ye, yr, 0.03) + ny_ * 1.3, lerp(ze, zr, 0.03) + nz_ * 1.3)], 'thatch_old', 0.8, out=(o, 0, 0))
    # the ridge: a thicker block-cut cap, scalloped along its lower edges, pinned with hazel rods
    nrg = max(4, round(W / 2.2))
    for side, ye, ze, sgn in (('s', ys, ze_s, -1), ('n', yn, ze_n, 1)):
        run, rise = abs(yr - ye), zr - ze
        L = math.hypot(run, rise)
        ny_, nz_ = sgn * rise / L, run / L
        tl = 2.9 / L

        def pt(x, t, lift):
            return (x, lerp(ye, yr, 1 - t) + ny_ * lift, lerp(ze, zr, 1 - t) + nz_ * lift)
        for i in range(nrg):
            u = (i + 0.5) / nrg
            if holes and _holed(holes, side, u, 0.95):
                continue
            xa, xb = lerp(x0, x1, i / nrg), lerp(x0, x1, (i + 1) / nrg)
            xm = (xa + xb) / 2
            c = cmul((1.14, 1.06, 0.9), 0.92 + 0.16 * rng.random())       # the ridge is the newest straw on the roof
            top = thick + 0.42
            k.face([pt(xa, tl, top), pt(xm, tl * 1.22, top), pt(xb, tl, top), pt(xb, 0, top + 0.1), pt(xa, 0, top + 0.1)], m, c,
                   out=(0, ny_, nz_))
            k.face([pt(xa, tl, top - 0.4), pt(xm, tl * 1.22, top - 0.4), pt(xm, tl * 1.22, top), pt(xa, tl, top)], 'thatch_old', 0.78,
                   out=(0, sgn, 0.3))
            k.face([pt(xm, tl * 1.22, top - 0.4), pt(xb, tl, top - 0.4), pt(xb, tl, top), pt(xm, tl * 1.22, top)], 'thatch_old', 0.78,
                   out=(0, sgn, 0.3))
        if not holes:
            # liggers: hazel rods pinning the ridge, and one along the eave
            k.face([pt(x0, tl * 0.6, thick + 0.47), pt(x1, tl * 0.6, thick + 0.47), pt(x1, tl * 0.42, thick + 0.5),
                    pt(x0, tl * 0.42, thick + 0.5)], 'wood_dark', 0.9, out=(0, ny_, nz_))
            k.face([pt(x0, 0.86, 1.5), pt(x1, 0.86, 1.5), pt(x1, 0.86 - 0.5 / L, 1.5), pt(x0, 0.86 - 0.5 / L, 1.5)], 'wood_dark', 0.9, out=(0, ny_, nz_))
            k.face([pt(x0, tl * 1.0, thick + 0.47), pt(x1, tl * 1.0, thick + 0.47), pt(x1, tl * 0.86, thick + 0.5),
                    pt(x0, tl * 0.86, thick + 0.5)], 'wood_dark', 0.9, out=(0, ny_, nz_))
            if side == 's':        # cross rods between the two liggers
                for i in range(nrg):
                    xa, xb = lerp(x0, x1, i / nrg), lerp(x0, x1, (i + 1) / nrg)
                    for (xs_, xe_) in ((xa, xb), (xb, xa)):
                        dx = 0.22 if xe_ > xs_ else -0.22
                        k.face([pt(xs_, tl * 0.56, thick + 0.49), pt(xs_ + dx, tl * 0.56, thick + 0.49), pt(xe_, tl * 0.9, thick + 0.49),
                                pt(xe_ - dx, tl * 0.9, thick + 0.49)], 'wood_dark', 0.95, out=(0, ny_, nz_))


def cone_roof(k, c, r, z0, z1, m, rng, seg=14, courses=6, base=1.0, th=0.3):
    """A conical tiled cap (turrets): rings of lapped tiles, each facet shaded round."""
    S = ROOFS.get(m, ROOFS['roof_slate'])
    Mx = k.stack[-1]
    cf = Mx @ Vector((c[0], c[1], 0))
    if k.mirror:
        cf.x = -cf.x
    slope = r / max(z1 - z0, 1e-4)

    def nfn(co):
        d = co - cf
        d.z = 0
        if d.length < 1e-5:
            return Vector((0, 0, 1))
        d.normalize()
        return Vector((d.x, d.y, slope))
    for j in range(courses):
        t0, t1 = j / courses, min(1.0, (j + 1.25) / courses)
        ra, rb = lerp(r, 0, t0) + th, lerp(r, 0, t1) + 0.02
        za, zb = lerp(z0, z1, t0), lerp(z0, z1, t1)
        n = max(5, round(seg * (1 - t0 * 0.6)))
        off = 0.5 * (j % 2)
        for i in range(n):
            aa, ab = TAU * (i + off) / n, TAU * (i + 1 + off) / n
            col = cmul(base, (1 - S['vary'] / 2 + S['vary'] * rng.random()) * (0.9 + 0.1 * t1))
            pts = [(c[0] + math.cos(aa) * ra, c[1] + math.sin(aa) * ra, za), (c[0] + math.cos(ab) * ra, c[1] + math.sin(ab) * ra, za),
                   (c[0] + math.cos(ab) * rb, c[1] + math.sin(ab) * rb, zb), (c[0] + math.cos(aa) * rb, c[1] + math.sin(aa) * rb, zb)]
            if rb < 0.05:
                pts = pts[:2] + [(c[0], c[1], zb)]
            k.face(pts, m, col, out=(math.cos((aa + ab) / 2), math.sin((aa + ab) / 2), 0.5), nrm=nfn)


# ------------------------------------------------------------------------------------------------ openings

def window(k, x, z, y, w=2.2, h=2.6, lit=False, shutters=None, frame='wood_dark', sill=None, lintel=None, proud=0.26,
           bars=(1, 1), sy=-1, glass=None):
    """A window on a wall at y (facing sy along Y), its lower left at (x - w / 2, z): a surround standing proud of
    the wall with the pane set back inside it, glazing bars, a sill, shutters folded back."""
    o = (0, sy, 0)
    yf = y + sy * proud                 # the surround's face
    yg = y + sy * 0.05                  # the pane
    ft = 0.3                            # the surround's width
    x0, x1, z0, z1 = x - w / 2, x + w / 2, z, z + h
    gm = glass or ('window_lit' if lit else 'window_glass')
    k.face([(x0, yg, z0), (x1, yg, z0), (x1, yg, z1), (x0, yg, z1)], gm, 1.0, out=o)
    # the surround: its face, the outer returns that show from above, the inner reveals
    for (a, b, c, d) in (((x0 - ft, z0 - ft), (x1 + ft, z0 - ft), (x1, z0), (x0, z0)), ((x1 + ft, z0 - ft), (x1 + ft, z1 + ft), (x1, z1), (x1, z0)),
                         ((x1 + ft, z1 + ft), (x0 - ft, z1 + ft), (x0, z1), (x1, z1)), ((x0 - ft, z1 + ft), (x0 - ft, z0 - ft), (x0, z0), (x0, z1))):
        k.face([(p[0], yf, p[1]) for p in (a, b, c, d)], frame, 1.0, out=o)
    k.face([(x0 - ft, y, z1 + ft), (x1 + ft, y, z1 + ft), (x1 + ft, yf, z1 + ft), (x0 - ft, yf, z1 + ft)], frame, 1.05, out=(0, 0, 1))
    for s, xe, xi in ((-1, x0 - ft, x0), (1, x1 + ft, x1)):
        k.face([(xe, y, z0 - ft), (xe, yf, z0 - ft), (xe, yf, z1 + ft), (xe, y, z1 + ft)], frame, 0.92, out=(s, 0, 0))
        k.face([(xi, yg, z0), (xi, yf, z0), (xi, yf, z1), (xi, yg, z1)], frame, 0.8, out=(-s, 0, 0))
    k.face([(x0, yg, z0), (x1, yg, z0), (x1, yf, z0), (x0, yf, z0)], frame, 0.95, out=(0, 0, 1))
    # glazing bars
    yb = y + sy * 0.12
    for i in range(bars[0]):
        xb = lerp(x0, x1, (i + 1) / (bars[0] + 1))
        k.face([(xb - 0.09, yb, z0), (xb + 0.09, yb, z0), (xb + 0.09, yb, z1), (xb - 0.09, yb, z1)], frame, 0.95, out=o)
    for i in range(bars[1]):
        zb = lerp(z0, z1, (i + 1) / (bars[1] + 1))
        k.face([(x0, yb, zb - 0.09), (x1, yb, zb - 0.09), (x1, yb, zb + 0.09), (x0, yb, zb + 0.09)], frame, 0.95, out=o)
    if sill:
        ys_ = y + sy * 0.6
        k.face([(x0 - 0.6, ys_, z0 - ft - 0.4), (x1 + 0.6, ys_, z0 - ft - 0.4), (x1 + 0.6, ys_, z0 - ft), (x0 - 0.6, ys_, z0 - ft)], sill, 0.95, out=o)
        k.face([(x0 - 0.6, ys_, z0 - ft), (x1 + 0.6, ys_, z0 - ft), (x1 + 0.6, y, z0 - ft), (x0 - 0.6, y, z0 - ft)], sill, 1.06, out=(0, 0, 1))
        for s, xe in ((-1, x0 - 0.6), (1, x1 + 0.6)):
            k.face([(xe, y, z0 - ft - 0.4), (xe, ys_, z0 - ft - 0.4), (xe, ys_, z0 - ft), (xe, y, z0 - ft)], sill, 0.9, out=(s, 0, 0))
    if lintel:
        yl = y + sy * (proud + 0.08)
        k.face([(x0 - 0.75, yl, z1 + ft), (x1 + 0.75, yl, z1 + ft), (x1 + 0.75, yl, z1 + ft + 0.75), (x0 - 0.75, yl, z1 + ft + 0.75)], lintel, 1.0, out=o)
        k.face([(x0 - 0.75, yl, z1 + ft + 0.75), (x1 + 0.75, yl, z1 + ft + 0.75), (x1 + 0.75, y, z1 + ft + 0.75), (x0 - 0.75, y, z1 + ft + 0.75)],
               lintel, 1.05, out=(0, 0, 1))
    if shutters:
        for s in (-1, 1):
            xa = x + s * (w / 2 + ft + 0.08)
            xb = xa + s * (w * 0.46 + 0.2)
            ya, yb2 = y + sy * 0.2, y + sy * 0.34          # folded back against the wall, standing a little off it
            c = 0.92 + 0.14 * k.rng.random()
            k.face([(xa, ya, z0 - 0.1), (xb, yb2, z0 - 0.1), (xb, yb2, z1 + 0.1), (xa, ya, z1 + 0.1)], shutters, c, out=o)
            k.face([(xa, y, z1 + 0.1), (xb, y, z1 + 0.1), (xb, yb2, z1 + 0.1), (xa, ya, z1 + 0.1)], shutters, c, out=(0, 0, 1))
            k.face([(xb, y, z0 - 0.1), (xb, yb2, z0 - 0.1), (xb, yb2, z1 + 0.1), (xb, y, z1 + 0.1)], shutters, cmul(c, 0.85), out=(s, 0, 0))
            for zz in (z0 + h * 0.22, z0 + h * 0.78):       # the ledges across the boards
                k.face([(xa + s * 0.1, yb2 + sy * 0.03, zz - 0.13), (xb - s * 0.1, yb2 + sy * 0.03, zz - 0.13),
                        (xb - s * 0.1, yb2 + sy * 0.03, zz + 0.13), (xa + s * 0.1, yb2 + sy * 0.03, zz + 0.13)], shutters, cmul(c, 0.72), out=o)


def door(k, x, y, w=3.4, h=6.6, m='wood', frame='wood_dark', col=1.0, arch=False, step='stone_pale', proud=0.3, straps=True):
    """A plank door set back in its frame, iron strap hinges, a worn step."""
    o = (0, -1, 0)
    yf, yd = y - proud, y - 0.06
    ft = 0.42
    x0, x1 = x - w / 2, x + w / 2
    top = h if not arch else h - 1.0
    # the leaf: boards of slightly different tones
    nb = max(3, round(w / 0.9))
    for i in range(nb):
        xa, xb = lerp(x0, x1, i / nb), lerp(x0, x1, (i + 1) / nb)
        c = cmul(col, 0.86 + 0.22 * k.rng.random())
        if arch:
            za = top + 2.0 * math.sqrt(max(0.0, 1 - ((xa - x) / (w / 2)) ** 2))
            zb = top + 2.0 * math.sqrt(max(0.0, 1 - ((xb - x) / (w / 2)) ** 2))
            k.face([(xa + 0.03, yd, 0.1), (xb - 0.03, yd, 0.1), (xb - 0.03, yd, zb), (xa + 0.03, yd, za)], m, c, out=o)
        else:
            k.face([(xa + 0.03, yd, 0.1), (xb - 0.03, yd, 0.1), (xb - 0.03, yd, top), (xa + 0.03, yd, top)], m, c, out=o)
    if straps:
        for zz in (1.4, top - 1.3):
            k.face([(x0 + 0.1, yd - 0.05, zz - 0.16), (x0 + w * 0.7, yd - 0.05, zz - 0.1), (x0 + w * 0.7, yd - 0.05, zz + 0.1),
                    (x0 + 0.1, yd - 0.05, zz + 0.16)], 'iron', 1.0, out=o)
        k.ball((x1 - 0.55, yd - 0.12, top * 0.48), 0.2, 'iron', 1.0)
    # the frame
    if arch:
        n = 6
        ring_i = [(x + math.cos(math.pi * i / n) * w / 2, top + 2.0 * math.sin(math.pi * i / n)) for i in range(n + 1)]
        ring_o = [(x + math.cos(math.pi * i / n) * (w / 2 + ft + 0.2), top + (2.0 + ft + 0.2) * math.sin(math.pi * i / n)) for i in range(n + 1)]
        for i in range(n):
            c = 1.0 if i % 2 else 0.9
            k.face([(ring_i[i][0], yf, ring_i[i][1]), (ring_o[i][0], yf, ring_o[i][1]), (ring_o[i + 1][0], yf, ring_o[i + 1][1]),
                    (ring_i[i + 1][0], yf, ring_i[i + 1][1])], frame, c, out=o)
            k.face([(ring_o[i][0], yf, ring_o[i][1]), (ring_o[i + 1][0], yf, ring_o[i + 1][1]), (ring_o[i + 1][0], y, ring_o[i + 1][1]),
                    (ring_o[i][0], y, ring_o[i][1])], frame, c * 1.04, out=(math.cos(math.pi * (i + 0.5) / n), 0, math.sin(math.pi * (i + 0.5) / n)))
            k.face([(ring_i[i][0], yd, ring_i[i][1]), (ring_i[i + 1][0], yd, ring_i[i + 1][1]), (ring_i[i + 1][0], yf, ring_i[i + 1][1]),
                    (ring_i[i][0], yf, ring_i[i][1])], frame, 0.7, out=(-math.cos(math.pi * (i + 0.5) / n), 0, -math.sin(math.pi * (i + 0.5) / n)))
    else:
        k.face([(x0 - ft, yf, top), (x1 + ft, yf, top), (x1 + ft, yf, top + ft + 0.1), (x0 - ft, yf, top + ft + 0.1)], frame, 1.0, out=o)
        k.face([(x0 - ft, yf, top + ft + 0.1), (x1 + ft, yf, top + ft + 0.1), (x1 + ft, y, top + ft + 0.1), (x0 - ft, y, top + ft + 0.1)], frame, 1.05,
               out=(0, 0, 1))
        k.face([(x0, yd, top), (x1, yd, top), (x1, yf, top), (x0, yf, top)], frame, 0.7, out=(0, 0, -1))
    for s, xi in ((-1, x0), (1, x1)):
        xe = xi + s * (ft + (0.2 if arch else 0))
        k.face([(min(xi, xe), yf, 0), (max(xi, xe), yf, 0), (max(xi, xe), yf, top), (min(xi, xe), yf, top)], frame, 1.0, out=o)
        k.face([(xe, y, 0), (xe, yf, 0), (xe, yf, top), (xe, y, top)], frame, 0.92, out=(s, 0, 0))
        k.face([(xi, yd, 0), (xi, yf, 0), (xi, yf, top), (xi, yd, top)], frame, 0.75, out=(-s, 0, 0))
    if step:
        k.box((x0 - 0.9, y - 1.15, 0), (x1 + 0.9, y, 0.45), step, 1.0, skip='nb')


def chimney(k, cx, cy, z0, z1, rng, broken=False, m='stone', pots=1):
    """A stone stack in courses with an oversailing cap and clay pots; broken: snapped off half way."""
    hx, hy = 1.55, 1.25
    if broken:
        z1 = z0 + (z1 - z0) * 0.5
    n = max(2, round((z1 - z0) / 1.5))
    for j in range(n):
        za, zb = lerp(z0, z1, j / n), lerp(z0, z1, (j + 1) / n)
        k.box((cx - hx, cy - hy, za), (cx + hx, cy + hy, zb), m, stone_tone(rng, 0.2, 0.95), skip='bt')
    if broken:
        k.face([(cx - hx, cy - hy, z1), (cx + hx, cy - hy, z1), (cx + hx, cy + hy, z1), (cx - hx, cy + hy, z1)], 'interior', 0.9, out=(0, 0, 1))
        k.block((cx - hx + 0.6, cy, z1 + 0.5), (0.6, hy, 0.5), m, 0.9, rng=rng)
        k.block((cx + hx - 0.5, cy + 0.4, z1 + 0.3), (0.5, hy * 0.6, 0.3), m, 0.85, rng=rng)
        return
    k.box((cx - hx - 0.32, cy - hy - 0.32, z1), (cx + hx + 0.32, cy + hy + 0.32, z1 + 0.55), 'stone_pale', 0.95, skip='')
    k.face([(cx - hx + 0.3, cy - hy + 0.3, z1 + 0.57), (cx + hx - 0.3, cy - hy + 0.3, z1 + 0.57), (cx + hx - 0.3, cy + hy - 0.3, z1 + 0.57),
            (cx - hx + 0.3, cy + hy - 0.3, z1 + 0.57)], 'interior', 0.75, out=(0, 0, 1))
    xs = [0.0] if pots == 1 else [-0.72, 0.72]
    for px in xs:
        k.lathe((cx + px, cy), [(0.5, z1 + 0.55), (0.42, z1 + 1.5), (0.52, z1 + 1.62), (0.52, z1 + 1.8), (0.36, z1 + 1.8)], 'roof_tile',
                0.9 + 0.15 * rng.random(), seg=6)
        k.face(k.ring((cx + px, cy), 0.36, z1 + 1.72, 6), 'interior', 0.6, out=(0, 0, 1))


def barrel(k, c, r=1.3, h=2.9, lying=False, yaw=0.0, col=1.0, seg=8):
    """A coopered barrel: bulged staves of two tones, iron hoops, a sunk head."""
    if lying:
        k.at((c[0], c[1], c[2] + r), yaw, math.pi / 2)
        z0 = -h / 2
    else:
        k.at(c)
        z0 = 0
    prof = [(0.8, 0.0), (0.9, 0.16), (0.93, 0.22), (1.0, 0.5), (0.93, 0.78), (0.9, 0.84), (0.8, 1.0)]
    hoop = {1, 2, 4, 5}

    def colfn(i, kk):
        if i in hoop:
            return (0.42, 0.43, 0.47)
        return 0.9 + 0.16 * (kk % 2)
    rings = [k.ring((0, 0), r * a, z0 + h * t, seg) for a, t in prof]
    # (hoops are a change of tone between two close rings: doubled rings keep their edges crisp)
    k.loft(rings[0:2], 'wood', col, colfn=lambda i, kk: 0.9 + 0.16 * (kk % 2))
    k.loft(rings[1:3], 'wood', col, colfn=lambda i, kk: (0.42, 0.43, 0.47))
    k.loft(rings[2:5], 'wood', col, colfn=lambda i, kk: 0.9 + 0.16 * (kk % 2))
    k.loft(rings[4:6], 'wood', col, colfn=lambda i, kk: (0.42, 0.43, 0.47))
    k.loft(rings[5:7], 'wood', col, colfn=lambda i, kk: 0.9 + 0.16 * (kk % 2))
    k.face(k.ring((0, 0), r * 0.74, z0 + h - 0.14, seg), 'wood', cmul(col, 0.8), out=(0, 0, 1))
    k.loft([k.ring((0, 0), r * 0.8, z0 + h, seg), k.ring((0, 0), r * 0.74, z0 + h - 0.14, seg)], 'wood', cmul(col, 0.7))
    if lying:
        k.face(list(reversed(k.ring((0, 0), r * 0.8, z0, seg))), 'wood', cmul(col, 0.8), out=(0, 0, -1))
    k.pop()


def crate(k, c, half, col=1.0, yaw=0.0, m='wood', open_top=None):
    """A slatted crate: a box with battens at its edges; open_top = a material to show inside it."""
    hx, hy, hz = half
    k.at((c[0], c[1], c[2]), yaw)
    k.box((-hx, -hy, 0), (hx, hy, hz * 2), m, cmul(col, 0.95), skip='bt' if open_top else 'b')
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.box((sx * hx - 0.14, sy * hy - 0.14, 0), (sx * hx + 0.14, sy * hy + 0.14, hz * 2 + 0.06), m, cmul(col, 0.78), skip='b')
    if open_top:
        k.face([(-hx + 0.1, -hy + 0.1, hz * 2 - 0.25), (hx - 0.1, -hy + 0.1, hz * 2 - 0.25), (hx - 0.1, hy - 0.1, hz * 2 - 0.25),
                (-hx + 0.1, hy - 0.1, hz * 2 - 0.25)], open_top, 0.85, out=(0, 0, 1))
    k.pop()


def sack(k, c, r=1.0, h=1.5, m='cloth_cream', col=0.9):
    k.lathe((c[0], c[1]), [(r * 0.85, c[2]), (r, c[2] + h * 0.35), (r * 0.8, c[2] + h * 0.8), (r * 0.25, c[2] + h * 0.92), (r * 0.4, c[2] + h),
                           (0, c[2] + h * 0.98)], m, col, seg=7)


def heap(k, cx, cy, rx, ry, h, rng, m='grit', seg=10, rings=3, col=1.0, hfn=None):
    """A low lumpy mound (the dust a rubble fan lies in): smooth, shared vertices. hfn(x, y) scales its height."""
    sd = rng.random() * 40
    rs = []
    for j in range(rings + 1):
        t = j / rings
        if j == rings:
            x, y = cx, cy
            z = h * (hfn(x, y) if hfn else 1.0)
            rs.append([(x, y, z)])
            continue
        ring = []
        for i in range(seg):
            a = TAU * i / seg
            rr = (1 - t) * (0.85 + 0.3 * (fbm((math.cos(a) * 1.3, math.sin(a) * 1.3, sd + j), 2) * 0.5 + 0.5))
            x, y = cx + math.cos(a) * rx * rr, cy + math.sin(a) * ry * rr
            z = h * (1 - (1 - t) ** 2) * (hfn(x, y) if hfn else 1.0) * (0.8 + 0.4 * (fbm((x * 0.3, y * 0.3, sd), 2) * 0.5 + 0.5)) if j else 0.02
            ring.append((x, y, z))
        rs.append(ring)
    k.loft(rs, m, col, colfn=lambda i, kk: 0.86 + 0.2 * ((i * 7 + kk * 3) % 5) / 5)
