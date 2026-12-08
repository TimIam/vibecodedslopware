# Level 6 "INSIDE THE WALLS": the city set (env_city.glb) for The Endgame is 3D.
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender/env_city.py
#
# Everything is procedural and seeded: a rebuild gives the same meshes. 1 m = 1 world px. World x -> +X, world y
# (south) -> -Y, up = +Z; a building's street front faces -Y. Every object's origin is the centre of its rules
# footprint on the ground (never re-centred on the bounding box, so awnings and eaves do not shift it).
# Names, sizes and how to pick / scale them: assets/README-city.md. Previews: env_city_stage.py.

import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402
from common import fbm, lerp, clamp, smoothstep, hex_rgb  # noqa: E402

TAU = math.pi * 2

# ------------------------------------------------------------------------------------------------ materials (by role)

MATS = {
    # name: (hex, roughness, emissive hex or None, strength)
    'stone': ('#b1aca1', 0.95, None, 0),
    'plaster': ('#eadcb6', 0.95, None, 0),
    'wood': ('#8a6238', 0.9, None, 0),
    'roof_slate': ('#6f8399', 0.85, None, 0),
    'roof_tile': ('#bf6a45', 0.9, None, 0),
    'roof_shingle': ('#8a7460', 0.95, None, 0),
    'thatch': ('#cfb565', 1.0, None, 0),
    'interior': ('#36444f', 0.8, None, 0),      # unlit glass as it is; holes and shadows are tinted warm-dark in COLOR_0
    'window_lit': ('#f4c860', 0.6, '#e8b850', 1.4),
    'lamp_glow': ('#ffdc8a', 0.6, '#ffc860', 2.2),
    'metal': ('#62626a', 0.5, None, 0),
    'gold': ('#f0c64a', 0.4, None, 0),
    'bronze': ('#a87a24', 0.5, None, 0),
    'cloth_red': ('#b53c30', 0.95, None, 0),
    'cloth_blue': ('#3f68a6', 0.95, None, 0),
    'cloth_green': ('#4f8a48', 0.95, None, 0),
    'cloth_gold': ('#d2a233', 0.95, None, 0),
    'cloth_cream': ('#ece1c2', 0.95, None, 0),
    'cloth_maroon': ('#742e22', 0.95, None, 0),
    'paint_teal': ('#4f8078', 0.9, None, 0),
    'water': ('#3f7890', 0.2, None, 0),
    'fruit_red': ('#c8372d', 0.7, None, 0),
    'fruit_green': ('#86b440', 0.7, None, 0),
    'fruit_yellow': ('#e8c340', 0.7, None, 0),
    'moss': ('#7a9a45', 1.0, None, 0),
    'leaf': ('#7bb35c', 1.0, None, 0),
    'cobble': ('#8b867c', 1.0, None, 0),
}
EMIT = {'window_lit', 'lamp_glow'}
# Sub-roles folded into a parent material by a COLOR_0 tint, so a building is 6-8 draw groups, not 12.
ALIAS = {
    'beam': ('wood', (0.6, 0.58, 0.58)),
    'stone_dark': ('stone', (0.72, 0.72, 0.72)),
    'glass': ('interior', (1.0, 1.0, 1.0)),
    'hole': ('interior', (0.8, 0.45, 0.3)),
}
VC = 0.86      # COLOR_0 is stored 0..1: everything is scaled by VC and the base colours brightened to match

# tent / awning colourways, index = p.v (tents) or seed % 4 (shop awnings): (main, stripe)
TENT = [('cloth_red', 'cloth_cream'), ('cloth_blue', 'cloth_cream'), ('cloth_green', 'cloth_cream'),
        ('cloth_gold', 'cloth_maroon')]


def get_mat(name):
    hx, rough, emit, strength = MATS[name]
    col = hx
    if not emit:
        c = hex_rgb(hx)
        col = (min(1.0, c[0] / VC), min(1.0, c[1] / VC), min(1.0, c[2] / VC), 1.0)
    m = C.mat(name, col, rough, 0.0, emit, strength)
    m['base_hex'] = hx
    if emit:
        m['emit_hex'] = emit
    return m


def ctup(c):
    return (c, c, c) if isinstance(c, (int, float)) else tuple(c)


def cmul(c, k):
    c = ctup(c)
    k = ctup(k)
    return (c[0] * k[0], c[1] * k[1], c[2] * k[2])


# ------------------------------------------------------------------------------------------------ the mesh kit

class Mk:
    """Builds one object face by face. Every face has its own vertices (flat, painterly facets) and a per-face
    colour; `nrm` gives explicit smooth normals where a shape is round. A matrix stack places parts."""

    def __init__(self, name, seed=1):
        self.name = name
        self.bm = bmesh.new()
        self.cl = self.bm.loops.layers.float_color.new('Color')
        self.nl = self.bm.loops.layers.float_vector.new('NrmTmp')
        self.mats = []
        self.stack = [Matrix.Identity(4)]
        self.warp = None
        self.rng = random.Random(seed)
        self.seed = seed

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
        return self.warp(v) if self.warp else v

    # -- faces
    def face(self, pts, m, col=1.0, out=None, nrm=None):
        if len(pts) < 3:
            return None
        if m == 'interior':
            m = 'hole'
        if m in ALIAS:
            m, tint = ALIAS[m]
            col = cmul(col, tint)
        vs = [self.bm.verts.new(self.P(p)) for p in pts]
        try:
            f = self.bm.faces.new(vs)
        except ValueError:
            return None
        f.material_index = self.mi(m)
        f.smooth = True
        if out is not None:
            f.normal_update()
            o = self.stack[-1].to_3x3() @ Vector(out)
            if f.normal.dot(o) < 0:
                f.normal_flip()
        c = ctup(col)
        for l in f.loops:
            l[self.cl] = (c[0], c[1], c[2], 1.0)
            if nrm is not None:
                n = Vector(nrm(l.vert.co))
                if n.length > 1e-6:
                    l[self.nl] = n.normalized()
        return f

    def box(self, lo, hi, m, col=1.0, skip='b', shade=True, cols=None):
        x0, y0, z0 = lo
        x1, y1, z1 = hi
        F = {
            't': ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], 1.0),
            'b': ([(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)], 0.7),
            's': ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], 0.95),
            'n': ([(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], 0.82),
            'e': ([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], 0.88),
            'w': ([(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], 0.97),
        }
        for key, (pts, k) in F.items():
            if key in skip:
                continue
            c = cols[key] if cols and key in cols else col
            self.face(pts, m, cmul(c, k if shade else 1.0))

    def obox(self, c, half, m, col=1.0, yaw=0.0, pitch=0.0, roll=0.0, skip='b', shade=True):
        self.at(c, yaw, pitch, roll)
        self.box((-half[0], -half[1], -half[2]), half, m, col, skip, shade)
        self.pop()

    def cyl(self, c, r, z0, z1, m, col=1.0, seg=8, r1=None, cap='t', capm=None, capcol=None, a0=0.0, colfn=None,
            arc=TAU, rows=1):
        """Vertical drum (in the current frame) with smooth radial normals. colfn(i, j) -> colour multiplier."""
        r1 = r if r1 is None else r1
        Mx = self.stack[-1]
        cf = Mx @ Vector((c[0], c[1], 0))
        ax = (Mx.to_3x3() @ Vector((0, 0, 1))).normalized()

        def nfn(co):
            d = co - cf
            return d - ax * d.dot(ax)
        n = seg
        for j in range(rows):
            ta, tb = j / rows, (j + 1) / rows
            za, zb = lerp(z0, z1, ta), lerp(z0, z1, tb)
            ra, rb = lerp(r, r1, ta), lerp(r, r1, tb)
            for i in range(n):
                aa = a0 + arc * i / n
                ab = a0 + arc * (i + 1) / n
                k = colfn(i, j) if colfn else 1.0
                self.face([(c[0] + math.cos(aa) * ra, c[1] + math.sin(aa) * ra, za),
                           (c[0] + math.cos(ab) * ra, c[1] + math.sin(ab) * ra, za),
                           (c[0] + math.cos(ab) * rb, c[1] + math.sin(ab) * rb, zb),
                           (c[0] + math.cos(aa) * rb, c[1] + math.sin(aa) * rb, zb)], m, cmul(col, k),
                          nrm=nfn)
        ring = lambda rr, z, rev=False: [(c[0] + math.cos(a0 + TAU * i / n) * rr, c[1] + math.sin(a0 + TAU * i / n) * rr, z)
                                         for i in (range(n - 1, -1, -1) if rev else range(n))]
        if 't' in cap and r1 > 1e-4 and arc == TAU:
            self.face(ring(r1, z1), capm or m, capcol if capcol is not None else col)
        if 'b' in cap and arc == TAU:
            self.face(ring(r, z0, True), capm or m, cmul(capcol if capcol is not None else col, 0.7))

    def cone(self, c, r, z0, z1, m, col=1.0, seg=8, a0=0.0, colfn=None):
        Mx = self.stack[-1]
        cf = Mx @ Vector((c[0], c[1], 0))
        slope = r / max(z1 - z0, 1e-4)

        def nfn(co):
            d = co - cf
            d.z = 0
            if d.length < 1e-5:
                return Vector((0, 0, 1))
            d.normalize()
            return Vector((d.x, d.y, slope))
        for i in range(seg):
            aa = a0 + TAU * i / seg
            ab = a0 + TAU * (i + 1) / seg
            k = colfn(i, 0) if colfn else 1.0
            self.face([(c[0] + math.cos(aa) * r, c[1] + math.sin(aa) * r, z0),
                       (c[0] + math.cos(ab) * r, c[1] + math.sin(ab) * r, z0), (c[0], c[1], z1)], m, cmul(col, k),
                      out=(math.cos((aa + ab) / 2), math.sin((aa + ab) / 2), 0.5))

    def gem(self, c, r, m, col=1.0, squash=1.0):
        """An 8-triangle ball (fruit, pebbles, finials)."""
        x, y, z = c
        e = [(x + r, y, z), (x, y + r, z), (x - r, y, z), (x, y - r, z)]
        top, bot = (x, y, z + r * squash), (x, y, z - r * squash)
        for i in range(4):
            a, b = e[i], e[(i + 1) % 4]
            self.face([a, b, top], m, col)
            self.face([b, a, bot], m, cmul(col, 0.8))

    def pyramid(self, lo, hi, zt, m, col=1.0, apex=None):
        x0, y0, z0 = lo
        x1, y1 = hi
        ap = apex or ((x0 + x1) / 2, (y0 + y1) / 2, zt)
        q = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)]
        sh = [0.95, 0.88, 0.82, 0.97]
        for i in range(4):
            self.face([q[i], q[(i + 1) % 4], ap], m, cmul(col, sh[i]))

    def strip(self, pts, width, m, col=1.0, out=(0, -1, 0), wdir=(1, 0, 0), taper=True):
        """A ribbon along a polyline (cracks, straps): width across `wdir`, faces `out`."""
        wv = Vector(wdir)
        n = len(pts)
        for i in range(n - 1):
            wa = width * (1 - 0.7 * i / (n - 1)) if taper else width
            wb = width * (1 - 0.7 * (i + 1) / (n - 1)) if taper else width
            a, b = Vector(pts[i]), Vector(pts[i + 1])
            self.face([a - wv * wa / 2, a + wv * wa / 2, b + wv * wb / 2, b - wv * wb / 2], m, col, out=out)

    # -- finish
    def finish(self, ao=0.78, ao_h=6.0, grain=1.0):
        bm, cl = self.bm, self.cl
        emit = {i for i, m in enumerate(self.mats) if m in EMIT}
        sd = (self.seed % 97) * 0.37
        for f in bm.faces:
            if f.material_index in emit:
                continue
            for l in f.loops:
                co = l.vert.co
                c = l[cl]
                k = lerp(ao, 1.0, smoothstep(0.0, ao_h, co.z)) if ao < 1 else 1.0
                n = fbm((co.x * 0.19, co.y * 0.19, co.z * 0.23), 2, sd) * grain
                k *= VC
                l[cl] = (clamp(c[0] * k * (1 + n * 0.13)), clamp(c[1] * k * (1 + n * 0.08)),
                         clamp(c[2] * k * (1 - n * 0.10)), 1.0)
        ob = C.mesh_obj(self.name, bm, [get_mat(m) for m in self.mats])
        me = ob.data
        at = me.attributes.get('NrmTmp')
        if at is not None:
            vals = [Vector(d.vector) for d in at.data]
            if any(v.length > 0.5 for v in vals):
                pn = {}
                for p in me.polygons:
                    for li in p.loop_indices:
                        pn[li] = p.normal
                me.normals_split_custom_set([vals[i] if vals[i].length > 0.5 else pn[i] for i in range(len(vals))])
            me.attributes.remove(me.attributes.get('NrmTmp'))
        ca = me.color_attributes
        ca.active_color = ca['Color']
        ca.render_color_index = ca.find('Color')
        return ob


def mirror_x(ob, name):
    """A mirrored copy (x -> -x) with the winding fixed."""
    me = ob.data.copy()
    nb = bpy.data.objects.new(name, me)
    me.name = name
    bpy.context.scene.collection.objects.link(nb)
    had = me.has_custom_normals
    old = []
    if had:
        cn = [Vector(c.vector) for c in me.corner_normals]
        for p in me.polygons:
            old.append({me.loops[li].vertex_index: cn[li] for li in p.loop_indices})
    bm = bmesh.new()
    bm.from_mesh(me)
    for v in bm.verts:
        v.co.x = -v.co.x
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    if had:
        out = [None] * len(me.loops)
        for p in me.polygons:
            for li in p.loop_indices:
                v = old[p.index][me.loops[li].vertex_index]
                out[li] = Vector((-v.x, v.y, v.z))
        me.normals_split_custom_set(out)
    return nb


def srand(*keys):
    h = 2166136261
    for k in keys:
        for ch in str(k):
            h = ((h ^ ord(ch)) * 16777619) & 0xFFFFFFFF
    return h


# ------------------------------------------------------------------------------------------------ roofs

def roof_holes(rng, nx, ny_s, ny_n, stage):
    """Missing-tile cells per damage stage: a set of (side, i, j) and a set of ragged (half) cells."""
    holes, ragged = set(), set()
    if stage <= 0:
        return holes, ragged

    def blob(side, ci, cj, n, ny):
        cells = [(ci, cj)]
        while len(cells) < n:
            bi, bj = cells[rng.randrange(len(cells))]
            di, dj = rng.choice([(1, 0), (-1, 0), (0, 1), (0, -1)])
            c = (bi + di, bj + dj)
            if 0 <= c[0] < nx and 0 <= c[1] < ny and c not in cells:
                cells.append(c)
        for c in cells:
            holes.add((side, c[0], c[1]))
    if stage == 1:
        blob('s', rng.randrange(1, max(2, nx - 1)), rng.randrange(1, ny_s), 2, ny_s)
        holes = {(a, min(i, nx - 2), j) for (a, i, j) in holes}
        blob('s', rng.randrange(0, nx - 1), rng.randrange(0, ny_s), 1, ny_s)
        blob('n', rng.randrange(0, nx - 1), rng.randrange(0, ny_n), 1, ny_n)
    else:
        ci = rng.randrange(1, max(2, nx - 1))
        # the cave-in: a big hole on the camera side running up over the ridge
        # (about a sixth of the slope, as the 2D sprite's 9 x 6 hole is: from the game camera a bigger one reads as
        # a black blot, not as a roof with a hole in it)
        blob('s', ci, ny_s - 1, max(3, int(nx * ny_s * 0.17)), ny_s)
        blob('n', ci, ny_n - 1, max(1, int(nx * ny_n * 0.12)), ny_n)
        for _ in range(2):
            blob('s', rng.randrange(0, nx), rng.randrange(0, ny_s), 1, ny_s)
        blob('n', rng.randrange(0, nx), rng.randrange(0, ny_n), 1, ny_n)
    for (side, i, j) in sorted(holes):   # (sorted: a set of tuples with strings iterates in a per-run order)
        for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            c = (side, i + di, j + dj)
            ny = ny_s if side == 's' else ny_n
            if 0 <= c[1] < nx and 0 <= c[2] < ny and c not in holes and rng.random() < (0.06 if stage == 1 else 0.14):
                ragged.add(c)
    return holes, ragged


def gable_roof(k, x0, x1, ys, yn, yr, ze_s, ze_n, zr, m, nx, ny_s, ny_n, rng, holes=(), ragged=(), lift=0.32,
               base=1.0, ridge=True, fascia=0.0, vary=0.34, mossy=(0.82, 0.98, 0.8)):
    """A pitched roof whose ridge runs along local X at y = yr. Tile rows are separate lifted strips over a dark
    underlay, so a missing cell shows a dark hole with a rafter in it."""
    ucol = (0.9, 0.8, 0.7)
    for i in range(nx):        # the dark underlay, in strips so it bends with the roof
        xa, xb = lerp(x0, x1, i / nx), lerp(x0, x1, (i + 1) / nx)
        k.face([(xa, ys, ze_s - 0.1), (xb, ys, ze_s - 0.1), (xb, yr, zr - 0.3), (xa, yr, zr - 0.3)], 'interior', ucol)
        k.face([(xb, yn, ze_n - 0.1), (xa, yn, ze_n - 0.1), (xa, yr, zr - 0.3), (xb, yr, zr - 0.3)], 'interior', cmul(ucol, 0.8))
    for side, ye, ze, ny, sh in (('s', ys, ze_s, ny_s, 1.0), ('n', yn, ze_n, ny_n, 0.86)):
        for j in range(ny):
            t0, t1 = j / ny, (j + 1) / ny
            ya, yb = lerp(ye, yr, t0), lerp(ye, yr, t1)
            za, zb = lerp(ze, zr, t0) + lift, lerp(ze, zr, t1) + 0.04
            rowk = 0.88 + 0.12 * t1
            odd = j % 2 == 1
            for ii in range(nx + (1 if odd else 0)):
                if odd:
                    xa, xb = lerp(x0, x1, max(0.0, (ii - 0.5) / nx)), lerp(x0, x1, min(1.0, (ii + 0.5) / nx))
                else:
                    xa, xb = lerp(x0, x1, ii / nx), lerp(x0, x1, (ii + 1) / nx)
                i = min(ii, nx - 1)
                key = (side, i, j)
                if key in holes:
                    if rng.random() < 0.95:
                        xm = (xa + xb) / 2 + rng.uniform(-0.6, 0.6)
                        k.face([(xm - 0.42, ya, za - lift - 0.05), (xm + 0.42, ya, za - lift - 0.05),
                                (xm + 0.42, yb, zb - 0.1), (xm - 0.42, yb, zb - 0.1)], 'beam', 1.45,
                               out=(0, -1 if side == 's' else 1, 1))
                    continue
                col = cmul(base, (1 - vary / 2 + vary * rng.random()) * rowk * sh)
                r = rng.random()
                if r < 0.07:
                    col = cmul(col, mossy)          # a weathered, mossy tile
                elif r < 0.14:
                    col = cmul(col, 1.13)
                q = [(xa, ya, za), (xb, ya, za), (xb, yb, zb), (xa, yb, zb)]
                if key in ragged:
                    q.pop(rng.randrange(4))
                k.face(q, m, col, out=(0, -1 if side == 's' else 1, 1))
        if fascia:
            k.face([(x0, ye, ze + lift - fascia), (x1, ye, ze + lift - fascia), (x1, ye, ze + lift), (x0, ye, ze + lift)], m,
                   cmul(base, 0.72 * sh), out=(0, -1 if side == 's' else 1, 0))
    if ridge:
        for i in range(nx):
            if ('s', i, ny_s - 1) in holes and ('n', i, ny_n - 1) in holes:
                continue
            xa, xb = lerp(x0, x1, i / nx), lerp(x0, x1, (i + 1) / nx)
            c = cmul(base, 1.12)
            k.face([(xa, yr - 0.7, zr + 0.05), (xb, yr - 0.7, zr + 0.05), (xb, yr, zr + 0.5), (xa, yr, zr + 0.5)], m, c,
                   out=(0, -1, 1))
            k.face([(xb, yr + 0.7, zr + 0.05), (xa, yr + 0.7, zr + 0.05), (xa, yr, zr + 0.5), (xb, yr, zr + 0.5)], m,
                   cmul(c, 0.86), out=(0, 1, 1))


def crack(k, x, z, length, y, rng, width=0.55, m='interior', out=(0, -1, 0), mapfn=None, col=0.9, outfn=None, segl=1.8):
    """A zigzag crack running down a wall face from (x, z)."""
    pts = []
    uz = []
    n = max(2, int(length / segl))
    for i in range(n + 1):
        px, pz = x + (rng.uniform(-0.5, 0.5) * segl if i else 0), max(0.3, z - length * i / n)
        uz.append((px, pz))
        pts.append(mapfn(px, pz) if mapfn else (px, y, pz))
    if mapfn:
        for i in range(n):
            wa = width * (1 - 0.7 * i / n)
            wb = width * (1 - 0.7 * (i + 1) / n)
            (ua, za), (ub, zb) = uz[i], uz[i + 1]
            k.face([mapfn(ua - wa / 2, za), mapfn(ua + wa / 2, za), mapfn(ub + wb / 2, zb), mapfn(ub - wb / 2, zb)], m, col,
                   out=outfn(ua, za) if outfn else None)
    else:
        k.strip(pts, width, m, col, out=out)


# ------------------------------------------------------------------------------------------------ buildings

KINDS = {
    # wall material, wall height, roof material, inset of the street wall, timber?
    'city_house': dict(wall='stone', wh=12.0, timber=False, ins=1.0),
    'city_shop': dict(wall='plaster', wh=12.0, roof='roof_shingle', timber=True, ins=2.2),
    'city_pub': dict(wall='plaster', wh=10.5, roof='thatch', timber=True, ins=2.2),
    'city_inn': dict(wall='plaster', wh=15.0, roof='roof_tile', timber=True, ins=2.0),
    'city_chapel': dict(wall='stone', wh=12.5, roof='roof_slate', timber=False, ins=1.0),
}
NOMINAL = {'n': (24.0, 24.0), 'w': (42.0, 24.0), 'big': (40.0, 48.0)}


def window(k, x, z, y, w=2.2, h=2.6, lit=False, shutters=None, frame='beam', sill=True):
    k.face([(x - w / 2 - 0.35, y - 0.12, z - 0.35), (x + w / 2 + 0.35, y - 0.12, z - 0.35),
            (x + w / 2 + 0.35, y - 0.12, z + h + 0.35), (x - w / 2 - 0.35, y - 0.12, z + h + 0.35)], frame, 1.0)
    k.face([(x - w / 2, y - 0.22, z), (x + w / 2, y - 0.22, z), (x + w / 2, y - 0.22, z + h), (x - w / 2, y - 0.22, z + h)],
           'window_lit' if lit else 'glass', 1.0)
    if sill:
        sm = 'stone' if frame == 'stone_dark' else frame
        k.face([(x - w / 2 - 0.6, y - 0.7, z - 0.35), (x + w / 2 + 0.6, y - 0.7, z - 0.35), (x + w / 2 + 0.6, y, z - 0.35),
                (x - w / 2 - 0.6, y, z - 0.35)], sm, 1.12)
        k.face([(x - w / 2 - 0.6, y - 0.7, z - 0.8), (x + w / 2 + 0.6, y - 0.7, z - 0.8), (x + w / 2 + 0.6, y - 0.7, z - 0.35),
                (x - w / 2 - 0.6, y - 0.7, z - 0.35)], sm, 0.95)
    if shutters:
        for s in (-1, 1):
            xa = x + s * (w / 2 + 0.4)
            xb = x + s * (w / 2 + 1.5)
            k.face([(min(xa, xb), y - 0.25, z - 0.1), (max(xa, xb), y - 0.25, z - 0.1),
                    (max(xa, xb), y - 0.25, z + h + 0.1), (min(xa, xb), y - 0.25, z + h + 0.1)], shutters, 1.0)


def door(k, x, y, w=3.4, h=7.0, m='wood', frame='beam', col=0.85, arch=False, step='stone'):
    pts = [(x - w / 2 - 0.5, y - 0.12, 0), (x + w / 2 + 0.5, y - 0.12, 0), (x + w / 2 + 0.5, y - 0.12, h + 0.5),
           (x - w / 2 - 0.5, y - 0.12, h + 0.5)]
    if arch:
        pts = pts[:2] + [(x + w / 2 + 0.5, y - 0.12, h - 0.6), (x, y - 0.12, h + 1.8), (x - w / 2 - 0.5, y - 0.12, h - 0.6)]
    k.face(pts, frame, 1.0)
    pts = [(x - w / 2, y - 0.24, 0), (x + w / 2, y - 0.24, 0), (x + w / 2, y - 0.24, h), (x - w / 2, y - 0.24, h)]
    if arch:
        pts = pts[:2] + [(x + w / 2, y - 0.24, h - 1.0), (x, y - 0.24, h + 1.1), (x - w / 2, y - 0.24, h - 1.0)]
    k.face(pts, m, col)
    k.box((x - w / 2 - 0.9, y - 1.0, 0), (x + w / 2 + 0.9, y, 0.5), step, 1.05, skip='nb')


def barrel(k, c, r=1.3, h=2.9, lying=False, yaw=0.0, col=1.0, hoop=True):
    if lying:
        k.at((c[0], c[1], c[2] + r), yaw, math.pi / 2)
        z0 = -h / 2
    else:
        k.at(c)
        z0 = 0
    k.cyl((0, 0), r * 0.84, z0, z0 + h, 'wood', col, seg=6, rows=1, cap='tb' if lying else 't', capcol=cmul(col, 0.75),
          colfn=lambda i, j: 0.92 + 0.16 * (i % 2))
    if hoop:
        k.cyl((0, 0), r, z0 + h * 0.42, z0 + h * 0.58, 'beam', 1.0, seg=6, cap='')
    k.pop()


def chimney(k, cx, cy, z0, z1, broken=False, rng=None):
    hx, hy = 1.6, 1.3
    if broken:
        z1 = z0 + (z1 - z0) * 0.45
        k.box((cx - hx, cy - hy, z0), (cx + hx, cy + hy, z1), 'stone', 0.95, skip='b')
        k.face([(cx - hx + 0.3, cy - hy + 0.3, z1 + 0.04), (cx + hx - 0.3, cy - hy + 0.3, z1 + 0.04),
                (cx + hx - 0.3, cy + hy - 0.3, z1 + 0.04), (cx - hx + 0.3, cy + hy - 0.3, z1 + 0.04)], 'interior', 0.8)
        k.box((cx - hx, cy - hy, z1), (cx - hx + 1.2, cy + hy, z1 + 1.1), 'stone', 0.9, skip='b')
    else:
        k.box((cx - hx, cy - hy, z0), (cx + hx, cy + hy, z1), 'stone', 0.95, skip='b')
        k.box((cx - hx - 0.35, cy - hy - 0.35, z1), (cx + hx + 0.35, cy + hy + 0.35, z1 + 0.6), 'stone', 1.08, skip='b')
        k.face([(cx - hx + 0.4, cy - hy + 0.4, z1 + 0.64), (cx + hx - 0.4, cy - hy + 0.4, z1 + 0.64),
                (cx + hx - 0.4, cy + hy - 0.4, z1 + 0.64), (cx - hx + 0.4, cy + hy - 0.4, z1 + 0.64)], 'interior', 0.8)


def stone_patches(k, x0, x1, z0, z1, y, rng, n, m='stone'):
    for _ in range(n):
        bw, bh = rng.uniform(2.0, 3.6), rng.uniform(1.0, 1.5)
        x = rng.uniform(x0, x1 - bw)
        z = rng.uniform(z0, z1 - bh)
        k.face([(x, y - 0.06, z), (x + bw, y - 0.06, z), (x + bw, y - 0.06, z + bh), (x, y - 0.06, z + bh)], m,
               rng.choice([0.84, 0.88, 1.1, 1.14]))


def foot_rubble(k, x0, x1, y, rng, n, m='stone'):
    for _ in range(n):
        s = rng.uniform(0.6, 1.2)
        k.obox((rng.uniform(x0, x1), y - rng.uniform(0.2, 1.4), s * 0.6), (s, s * 0.8, s * 0.6), m,
               rng.uniform(0.8, 1.05), yaw=rng.uniform(0, 3), roll=rng.uniform(-0.3, 0.3))


def dormer(k, x, yf, z0, roof_z_fn, yr, wallm, roofm, lit, wcol=1.0):
    """A small gabled dormer on the street slope: front at y = yf, running back into the roof."""
    hw_, h, pk = 1.7, 3.0, 1.4
    z1 = z0 + h

    def back(z):          # where the main roof reaches height z (searching north from yf)
        y = yf
        for _ in range(60):
            if roof_z_fn(x, y) >= z or y >= yr:
                break
            y += 0.15
        return y
    y1, yp = back(z1), back(z1 + pk)
    k.face([(x - hw_, yf, z0 - 0.4), (x + hw_, yf, z0 - 0.4), (x + hw_, yf, z1), (x, yf, z1 + pk), (x - hw_, yf, z1)], wallm,
           cmul(wcol, 0.97), out=(0, -1, 0))
    k.face([(x - 0.95, yf - 0.1, z0 + 0.5), (x + 0.95, yf - 0.1, z0 + 0.5), (x + 0.95, yf - 0.1, z1 - 0.3), (x - 0.95, yf - 0.1, z1 - 0.3)],
           'window_lit' if lit else 'glass', 1.0, out=(0, -1, 0))
    for s in (-1, 1):
        k.face([(x + s * hw_, yf, z0 - 0.4), (x + s * hw_, yf, z1), (x + s * hw_, y1, z1)], wallm, cmul(wcol, 0.85 if s > 0 else 0.95),
               out=(s, 0, 0))
        k.face([(x + s * (hw_ + 0.45), yf - 0.4, z1 - 0.3), (x, yf - 0.4, z1 + pk + 0.1), (x, yp, z1 + pk + 0.1),
                (x + s * (hw_ + 0.45), y1, z1 - 0.3)], roofm, 0.92 if s > 0 else 1.05, out=(s, 0, 1))


def building(name, kind, size, look=1, stage=0):
    """One building at its nominal footprint (NOMINAL[size]); the engine scales X to p.w and depth to p.h."""
    K = KINDS[kind]
    w, d = NOMINAL[size]
    lay = random.Random(srand(kind, size, look if kind != 'city_shop' else 1))   # layout: the same at every stage
    rl = random.Random(srand(kind, size, look if kind != 'city_shop' else 1, 'roof'))   # tile colours
    dmg = random.Random(srand(kind, size, look if kind != 'city_shop' else 1, 'dmg'))
    k = Mk(name, srand(kind, size, look) % 1000)
    wh, ins, timber = K['wh'], K['ins'], K['timber']
    hw, hd = w / 2, d / 2
    xw0, xw1 = -hw + 1.0, hw - 1.0
    yw0, yw1 = -hd + ins, hd - 1.0          # street wall, back wall
    big = size == 'big'
    roofm = K.get('roof')
    if kind == 'city_house':
        roofm = 'roof_tile' if look == 3 else 'roof_slate'
    ns = (kind == 'city_house' and look == 2 and size == 'n') or kind == 'city_chapel'
    wallm = K['wall']
    wcol = 1.0
    if kind == 'city_house' and look == 3:
        wcol = (1.0, 0.95, 0.86)          # warmer stone under the tile roof
    rise = {'city_house': 9.5, 'city_shop': 9.5, 'city_pub': 9.5, 'city_inn': 12.0, 'city_chapel': 12.5}[kind]
    if ns and kind == 'city_house':
        rise = 9.0
    zr = wh + rise
    lean = dmg.choice([-1, 1]) * 0.035 if stage == 2 else 0.0
    span = hd if ns else hw

    def warp(v):
        # a storybook swayback: the ridge dips in the middle and lifts at the ends; stage 2 leans and slumps
        z = v.z
        if z > wh:
            t = smoothstep(wh, zr, z)
            u = (v.y if ns else v.x) / span
            z += t * (0.3 - 0.75 * (1 - u * u))
        if stage == 2 and z > wh + 3:
            z -= 0.5
        return Vector((v.x + lean * v.z, v.y, z))
    k.warp = warp

    # ---- walls
    if kind == 'city_inn':
        k.box((xw0, yw0, 0), (xw1, yw1, 7.2), 'stone', 1.0, skip='bt')
        k.box((xw0 - 0.3, yw0 - 0.8, 7.2), (xw1 + 0.3, yw1, wh), wallm, wcol, skip='t')
    elif timber:
        k.box((xw0, yw0, 0), (xw1, yw1, 7.0), wallm, wcol, skip='bt')
        k.box((xw0, yw0 - 0.6, 7.0), (xw1, yw1, wh), wallm, wcol, skip='t')
    else:
        k.box((xw0, yw0, 0), (xw1, yw1, wh), wallm, wcol, skip='bt')
    jet = 0.8 if kind == 'city_inn' else (0.6 if timber else 0.0)   # upper storey overhang
    yu = yw0 - jet

    # ---- roof
    over = 1.0
    yr = 0.0
    if ns:
        # ridge runs north-south: build in a frame turned 90 degrees (local x = world y)
        nx = max(4, round(d / 4.0))
        ny = max(3, round(hw / 3.6))
        holes, ragged = roof_holes(dmg, nx, ny, ny, stage)
        run = hw - 1.0
        ze = wh - rise / run * over
        k.at((0, 0, 0), math.pi / 2)
        gable_roof(k, -hd + ins - 0.6, hd - 0.4, -hw, hw, 0.0, ze, ze, zr, roofm, nx, ny, ny, rl, holes, ragged)
        k.pop()
        for y, o in ((yw0, -1), (yw1, 1)):
            k.face([(xw0, y, wh), (xw1, y, wh), (0, y, zr - 0.35)], wallm, cmul(wcol, 0.95 if o < 0 else 0.82), out=(0, o, 0))
    else:
        yr = hd - 0.45 * d if not big else 0.0
        thatch = kind == 'city_pub'
        if thatch:
            over = 1.3
        nx = max(4, round(w / (4.4 if thatch else 3.8)))
        ny_s = max(3, round((yr + hd) / (4.6 if thatch else 3.7)))
        ny_n = max(2, round((hd - yr) / (5.0 if thatch else 4.4)))
        holes, ragged = roof_holes(dmg, nx, ny_s, ny_n, stage)
        ze_s = wh - rise / (yr - yu) * over
        ze_n = wh - rise / (yw1 - yr) * over
        ys_e = yu - over
        yn_e = yw1 + over
        gable_roof(k, -hw + 0.3, hw - 0.3, ys_e, yn_e, yr, ze_s, ze_n, zr, roofm, nx, ny_s, ny_n, rl, holes, ragged,
                   lift=0.6 if thatch else 0.32, fascia=1.2 if thatch else 0.0, vary=0.2 if thatch else 0.34,
                   mossy=(0.9, 1.0, 0.72) if thatch else (0.82, 0.98, 0.8))
        for x, o in ((xw0, -1), (xw1, 1)):
            k.face([(x, yu, wh), (x, yw1, wh), (x, yr, zr - 0.35)], wallm, cmul(wcol, 0.97 if o < 0 else 0.88), out=(o, 0, 0))

    def roof_z(x, y):
        if ns:
            return lerp(wh, zr, 1 - abs(x) / (hw - 1.0))
        if y < yr:
            return lerp(wh, zr, (y - yu) / (yr - yu))
        return lerp(wh, zr, (yw1 - y) / (yw1 - yr))

    # ---- chimneys and dormers
    chim = []
    if kind == 'city_house':
        chim = [(lay.choice([-1, 1]) * (hw - 4.5), 3.0)]
        if ns:
            chim = [(lay.choice([-1, 1]) * 4.0, lay.uniform(0, 5))]
    elif kind == 'city_inn':
        chim = [(-hw + 5.5, 6.0), (hw - 6.5, 10.0)]
    for i, (cx_, cy_) in enumerate(chim):
        zb = roof_z(cx_, cy_) - 1.5
        zt = zr + (2.6 if not big else 3.2)
        chimney(k, cx_, cy_, zb, zt, broken=(stage == 2 and i == 0) or (stage >= 1 and i == 1), rng=dmg)
    dorm = []
    if not ns:
        if kind == 'city_house' and size == 'w' and look == 2:
            dorm = [-hw * 0.42, hw * 0.42]
        elif kind == 'city_shop' and size == 'w':
            dorm = [lay.choice([-1, 1]) * hw * 0.5]
        elif kind == 'city_inn':
            dorm = [-hw * 0.38, hw * 0.38]
    for i, dx in enumerate(dorm):
        yf = yu + (yr - yu) * 0.2
        ci = min(nx - 1, max(0, int((dx + hw - 0.3) / (2 * hw - 0.6) * nx)))
        if any(('s', ci + a, j) in holes for a in (-1, 0, 1) for j in range(0, ny_s)):
            continue
        dormer(k, dx, yf, roof_z(dx, yf), roof_z, yr, wallm, roofm, lit=(i + look) % 2 == 0, wcol=wcol)

    # ---- the street front
    W = xw1 - xw0
    nb = max(2, round(W / 6.6))
    if kind == 'city_chapel':
        nb = 5
    bw = W / nb
    cx = [xw0 + bw * (i + 0.5) for i in range(nb)]
    di = lay.randrange(0, nb) if nb <= 3 else lay.randrange(1, nb - 1)
    if kind == 'city_chapel':
        di = nb // 2
    upper = wh >= 11.5 and kind != 'city_chapel'
    step = 'stone' if kind in ('city_house', 'city_inn', 'city_chapel') else 'wood'
    if timber:
        # frame: posts, the jetty beam, the wall plate, a couple of braces
        zb0 = 7.2 if kind == 'city_inn' else 0.0
        for i in range(nb + 1):
            x = clamp(xw0 + bw * i, xw0 + 0.35, xw1 - 0.35)
            sk = 'nbt' if i in (0, nb) else 'nbtew'
            if zb0 == 0.0:
                k.box((x - 0.4, yw0 - 0.3, 0), (x + 0.4, yw0, 7.0), 'beam', 1.0, skip=sk)
            k.box((x - 0.4, yu - 0.3, 7.0), (x + 0.4, yu, wh), 'beam', 1.0, skip=sk)
        k.box((xw0 - 0.2, yu - 0.45, 6.6), (xw1 + 0.2, yu, 7.5), 'beam', 0.95, skip='n')
        k.box((xw0 - 0.2, yu - 0.3, wh - 0.7), (xw1 + 0.2, yu, wh), 'beam', 0.95, skip='ntb')
        for i in (0, nb - 1):
            if nb < 3 and i:
                continue
            xa, xb = xw0 + bw * i + 0.4, xw0 + bw * (i + 1) - 0.4
            if i:
                xa, xb = xb, xa
            sgn = 0.7 if xb > xa else -0.7
            k.face([(xa, yu - 0.28, 7.5), (xa + sgn, yu - 0.28, 7.5), (xb, yu - 0.28, wh - 0.7), (xb - sgn, yu - 0.28, wh - 0.7)],
                   'beam', 1.0, out=(0, -1, 0))
        for x, o in ((xw0, -1), (xw1, 1)):      # a rail along the side walls, seen down the alleys
            k.face([(x + o * 0.1, yw1, 6.6), (x + o * 0.1, yu, 6.6), (x + o * 0.1, yu, 7.5), (x + o * 0.1, yw1, 7.5)], 'beam',
                   0.9, out=(o, 0, 0))
    else:
        stone_patches(k, xw0, xw1, 0.3, wh - 0.5, yw0, lay, 5 if size == 'n' else 8)
        if kind == 'city_house':
            for x in (xw0, xw1 - 1.4):      # quoins
                for j in range(3):
                    k.face([(x, yw0 - 0.1, 1 + j * 3.8), (x + 1.4, yw0 - 0.1, 1 + j * 3.8), (x + 1.4, yw0 - 0.1, 3 + j * 3.8),
                            (x, yw0 - 0.1, 3 + j * 3.8)], 'stone', 1.13)
    shut = 'paint_teal' if kind == 'city_house' and look != 2 else None
    frame = 'beam' if timber else 'stone_dark'
    lits = [lay.random() < 0.45 for _ in range(nb * 2)]
    if not any(lits):
        lits[lay.randrange(len(lits))] = True
    for i in range(nb):
        x = cx[i]
        if i == di:
            if kind == 'city_chapel':
                door(k, x, yw0, w=4.6, h=8.0, m='beam', frame='stone_dark', col=1.2, arch=True)
            else:
                door(k, x, yw0, w=3.4 if not big else 3.8, h=6.6, m='paint_teal' if (kind == 'city_house' and look == 2) else 'wood',
                     frame=frame, step=step)
        elif kind == 'city_shop' and i == (di + 1 if di + 1 < nb else di - 1):
            # the shop window under a striped awning
            ww = min(bw - 1.2, 5.4)
            k.face([(x - ww / 2 - 0.3, yw0 - 0.12, 1.6), (x + ww / 2 + 0.3, yw0 - 0.12, 1.6),
                    (x + ww / 2 + 0.3, yw0 - 0.12, 5.9), (x - ww / 2 - 0.3, yw0 - 0.12, 5.9)], 'beam', 1.0)
            k.face([(x - ww / 2, yw0 - 0.22, 1.9), (x + ww / 2, yw0 - 0.22, 1.9), (x + ww / 2, yw0 - 0.22, 5.6),
                    (x - ww / 2, yw0 - 0.22, 5.6)], 'window_lit' if lits[i] else 'glass', 1.0)
            k.box((x - ww / 2 - 0.6, yw0 - 1.3, 1.1), (x + ww / 2 + 0.6, yw0, 1.6), 'wood', 1.0, skip='nb')
            aw = min(bw + 0.6, 7.4)
            if stage < 2:
                main, stripe = TENT[(look - 1) % 4]
                n = 5
                ya, yb, za, zb = yu - 0.05, -hd + 0.15, 7.0, 5.3
                for s in range(n):
                    xa, xb = x - aw / 2 + aw * s / n, x - aw / 2 + aw * (s + 1) / n
                    c = main if s % 2 == 0 else stripe
                    k.face([(xa, yb, zb), (xb, yb, zb), (xb, ya, za), (xa, ya, za)], c, 1.0, out=(0, -1, 1))
                    k.face([(xa, yb, zb - 0.8), (xb, yb, zb - 0.8), (xb, yb, zb), (xa, yb, zb)], c, 0.82, out=(0, -1, 0))
            else:
                # stage 2: the awning is torn away; its poles hang from the wall
                k.obox((x - aw / 2 + 0.4, yu - 1.2, 6.3), (0.2, 1.4, 0.2), 'beam', 1.0, roll=0.5, skip='')
                k.obox((x + aw / 2 - 0.4, yu - 0.9, 5.6), (0.2, 1.4, 0.2), 'beam', 1.0, roll=1.0, skip='')
        else:
            if kind == 'city_chapel':
                # tall lancet windows
                k.face([(x - 1.0, yw0 - 0.14, 3.0), (x + 1.0, yw0 - 0.14, 3.0), (x + 1.0, yw0 - 0.14, 8.0), (x, yw0 - 0.14, 9.6),
                        (x - 1.0, yw0 - 0.14, 8.0)], 'stone_dark', 1.0)
                k.face([(x - 0.6, yw0 - 0.24, 3.4), (x + 0.6, yw0 - 0.24, 3.4), (x + 0.6, yw0 - 0.24, 7.8), (x, yw0 - 0.24, 8.9),
                        (x - 0.6, yw0 - 0.24, 7.8)], ['cloth_blue', 'cloth_red', 'cloth_gold'][i % 3], 1.1)
            else:
                window(k, x, 3.0, yw0, w=min(2.4, bw - 2.6), h=2.8, lit=lits[i], shutters=shut if bw > 6 else None,
                       frame=frame)
        if upper and (lay.random() < 0.85 or i == di):
            window(k, x, 8.3 if wh < 14 else 9.6, yu, w=min(2.2, bw - 2.8), h=2.3, lit=lits[nb + i],
                   shutters=shut if bw > 6.2 else None, frame=frame, sill=not timber)
    if ns and kind == 'city_house':
        window(k, 0, wh + 2.2, yw0, w=1.8, h=2.0, lit=lay.random() < 0.5, frame=frame)
    if kind == 'city_house' and size == 'w' and look == 1:
        # a flower box under one window: a small storybook touch
        i = (di + 2) % nb
        x = cx[i]
        k.box((x - 1.7, yw0 - 1.1, 1.9), (x + 1.7, yw0 - 0.2, 2.7), 'wood', 0.9, skip='nb')
        k.box((x - 1.5, yw0 - 1.0, 2.7), (x + 1.5, yw0 - 0.3, 3.2), 'leaf', 0.9, skip='nb')
        for s in (-1, 0, 1):
            k.gem((x + s * 0.95, yw0 - 0.7, 3.4), 0.42, 'cloth_red', 1.0)
    if kind in ('city_pub', 'city_inn'):
        # hanging sign over the door, hung from a bracket so it faces the street
        sx = cx[di] + (bw * 0.5 if di < nb - 1 else -bw * 0.5)
        zs = 9.6 if kind == 'city_inn' else 8.6
        yo = -hd + 0.5
        k.box((sx - 0.3, yo, zs), (sx + 0.3, yu, zs + 0.5), 'beam', 1.0, skip='n')
        board = 'cloth_gold' if kind == 'city_pub' else 'cloth_red'
        sag = 0.5 if stage == 2 else 0.0
        k.box((sx - 1.7, yo, zs - 3.0 - sag), (sx + 1.7 - sag * 2, yo + 0.4, zs - 0.5), board, 1.0, skip='')
        k.face([(sx - 0.55, yo - 0.05, zs - 2.3 - sag), (sx + 0.55, yo - 0.05, zs - 2.3 - sag),
                (sx + 0.55, yo - 0.05, zs - 1.2 - sag), (sx - 0.55, yo - 0.05, zs - 1.2 - sag)], 'plaster', 1.0)
    if kind == 'city_pub':
        left = di > 0
        bx = cx[di] - bw * 0.62 if left else cx[di] + bw * 0.62
        barrel(k, (bx, -hd + 1.3, 0))
        if stage < 2:
            barrel(k, (bx + (-2.5 if left else 2.5), -hd + 1.25, 0), r=1.15, h=2.5)
        else:
            barrel(k, (bx + (-2.9 if left else 2.9), -hd + 1.3, 0), lying=True, yaw=0.4)
    if kind == 'city_inn':
        # a lantern by the door and a mounting bench
        lx = cx[di] - 2.9
        k.box((lx - 0.45, yw0 - 0.9, 5.4), (lx + 0.45, yw0 - 0.1, 6.5), 'window_lit', 1.0, skip='')
        k.box((cx[di] + bw - 2.2, yw0 - 1.6, 0), (cx[di] + bw + 2.2, yw0 - 0.3, 1.3), 'wood', 0.95, skip='nb')
    if kind == 'city_chapel':
        # the round stained window in the gable, and the bell tower at the north-west corner
        zc = wh + 3.6
        ring = [(math.cos(TAU * i / 10) * 2.6, yw0 - 0.14, zc + math.sin(TAU * i / 10) * 2.6) for i in range(10)]
        k.face(ring, 'stone_dark', 1.0, out=(0, -1, 0))
        cols = ['cloth_gold', 'cloth_blue', 'cloth_red']
        for i in range(6):
            a0, a1 = TAU * i / 6, TAU * (i + 1) / 6
            k.face([(0, yw0 - 0.24, zc), (math.cos(a0) * 2.0, yw0 - 0.24, zc + math.sin(a0) * 2.0),
                    (math.cos(a1) * 2.0, yw0 - 0.24, zc + math.sin(a1) * 2.0)], cols[i % 3], 1.1, out=(0, -1, 0))
        k.warp = (lambda v: Vector((v.x + lean * v.z * 0.5, v.y, v.z))) if stage == 2 else None
        tx0, ty1 = -hw + 3.0, hd - 2.0
        tx1, ty0 = tx0 + 14.0, ty1 - 14.0
        th = 33.0 if stage < 2 else 26.0
        k.box((tx0, ty0, 0), (tx1, ty1, th), 'stone', 1.0, skip='bt')
        stone_patches(k, tx0, tx1, wh + 4, th - 1, ty0, lay, 6)
        for xx in (tx0 + 4.4, tx0 + 9.6):       # belfry openings
            k.face([(xx - 1.3, ty0 - 0.1, th - 8.5), (xx + 1.3, ty0 - 0.1, th - 8.5), (xx + 1.3, ty0 - 0.1, th - 4.2),
                    (xx, ty0 - 0.1, th - 2.9), (xx - 1.3, ty0 - 0.1, th - 4.2)], 'interior', 1.0, out=(0, -1, 0))
        k.face([(tx1 + 0.1, ty0 + 5.6, th - 8.5), (tx1 + 0.1, ty0 + 8.4, th - 8.5), (tx1 + 0.1, ty0 + 8.4, th - 4.2),
                (tx1 + 0.1, ty0 + 7.0, th - 2.9), (tx1 + 0.1, ty0 + 5.6, th - 4.2)], 'interior', 1.0, out=(1, 0, 0))
        if stage < 2:
            k.box((tx0 - 0.5, ty0 - 0.5, th), (tx1 + 0.5, ty1 + 0.5, th + 0.9), 'stone', 1.1, skip='b')
            k.pyramid((tx0 - 0.2, ty0 - 0.2, th + 0.9), (tx1 + 0.2, ty1 + 0.2), th + 11.5, 'roof_slate', 1.0,
                      apex=((tx0 + tx1) / 2 + (1.2 if stage == 1 else 0), (ty0 + ty1) / 2, th + 11.5))
            k.gem(((tx0 + tx1) / 2 + (1.2 if stage == 1 else 0), (ty0 + ty1) / 2, th + 12.2), 0.9, 'cloth_gold', 1.0, 1.4)
        else:
            # the spire is gone: a jagged open top
            k.face([(tx0 + 0.5, ty0 + 0.5, th - 0.3), (tx1 - 0.5, ty0 + 0.5, th - 0.3), (tx1 - 0.5, ty1 - 0.5, th - 0.3),
                    (tx0 + 0.5, ty1 - 0.5, th - 0.3)], 'interior', 0.8)
            k.box((tx0, ty0, th), (tx0 + 4.5, ty0 + 1.2, th + 3.0), 'stone', 0.95, skip='b')
            k.box((tx1 - 1.2, ty0, th), (tx1, ty0 + 6.0, th + 1.8), 'stone', 0.9, skip='b')
            k.box((tx0, ty1 - 1.2, th), (tx0 + 8.0, ty1, th + 2.2), 'stone', 0.9, skip='b')
        if stage >= 1:
            crack(k, tx0 + 7, th - 1, 12, ty0 - 0.1, dmg, 0.7)
        k.warp = warp

    # ---- damage on the walls
    if stage >= 1:
        n = 2 if stage == 1 else 4
        for i in range(n):
            x = xw0 + W * (i + 0.5) / n + dmg.uniform(-1.5, 1.5)
            top = wh - dmg.uniform(0.2, 1.5)
            crack(k, x, top, dmg.uniform(5, 8) if stage == 1 else dmg.uniform(7, 11), (yu if timber else yw0) - 0.34,
                  dmg, 0.6 if stage == 1 else 0.85)
        foot_rubble(k, xw0, xw1, yw0, dmg, 2 if stage == 1 else 5, 'plaster' if timber and kind != 'city_inn' else 'stone')
    if stage == 2:
        # a bite out of one top corner of the street wall, and fallen tiles
        s = dmg.choice([-1, 1])
        xc = xw1 if s > 0 else xw0
        yy = yu - 0.36
        k.face([(xc, yy, wh + 0.2), (xc - s * 5.5, yy, wh + 0.2), (xc - s * 3.6, yy, wh - 2.2), (xc - s * 2.2, yy, wh - 2.0),
                (xc, yy, wh - 4.6)], 'interior', 0.85, out=(0, -1, 0))
        for _ in range(4):
            k.obox((dmg.uniform(xw0, xw1), -hd + dmg.uniform(0.2, 1.2), 0.25), (0.9, 0.7, 0.2), roofm, dmg.uniform(0.8, 1.0),
                   yaw=dmg.uniform(0, 3), roll=dmg.uniform(-0.2, 0.2), skip='b')
    k.warp = None
    return k.finish()


# ------------------------------------------------------------------------------------------------ wrecks and ruins

def wreck(name, kind, size):
    """A knocked-down timber building: fallen roof, beams and plaster over the plot, under 3 tall."""
    w, d = NOMINAL[size]
    roofm = KINDS[kind]['roof']
    rng = random.Random(srand('wreck', kind, size))
    k = Mk(name, srand(name) % 1000)
    hw, hd = w / 2 - 2.2, d / 2 - 2.2
    area = w * d
    # slabs of fallen roof, each a few tile cells, lying nearly flat
    for _ in range(max(5, int(area / (95 if area < 1200 else 135)))):
        sx, sy = rng.uniform(3.5, 6.5), rng.uniform(2.5, 4.5)
        cx, cy = rng.uniform(-hw + sx * 0.6, hw - sx * 0.6), rng.uniform(-hd + sy * 0.6, hd - sy * 0.6)
        k.at((cx, cy, rng.uniform(0.5, 1.2)), rng.uniform(0, TAU), rng.uniform(-0.14, 0.14), rng.uniform(-0.14, 0.14))
        nx, ny = max(2, int(sx / 1.6)), 2
        for i in range(nx):
            for j in range(ny):
                if rng.random() < 0.18:
                    continue
                xa, xb = -sx + 2 * sx * i / nx, -sx + 2 * sx * (i + 1) / nx
                ya, yb = -sy + 2 * sy * j / ny, -sy + 2 * sy * (j + 1) / ny
                k.face([(xa, ya, 0.25), (xb, ya, 0.25), (xb, yb, 0.0), (xa, yb, 0.0)], roofm, rng.uniform(0.78, 1.08))
        k.face([(-sx, -sy, -0.05), (sx, -sy, -0.05), (sx, sy, -0.1), (-sx, sy, -0.1)], 'interior', 0.9)
        k.pop()
    # plaster panels in their broken frames
    for _ in range(max(3, int(area / (220 if area < 1200 else 300)))):
        sx, sy = rng.uniform(2.0, 3.4), rng.uniform(1.6, 2.6)
        cx, cy = rng.uniform(-hw + 3, hw - 3), rng.uniform(-hd + 2.5, hd - 2.5)
        k.at((cx, cy, rng.uniform(0.3, 0.8)), rng.uniform(0, TAU), rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1))
        k.box((-sx, -sy, 0), (sx, sy, 0.35), 'plaster', rng.uniform(0.9, 1.0), skip='b')
        k.box((-sx - 0.3, -sy - 0.4, 0.05), (sx + 0.3, -sy + 0.3, 0.6), 'beam', 1.0, skip='b')
        k.pop()
    # beams at every angle
    for _ in range(max(5, int(area / (110 if area < 1200 else 130)))):
        L = rng.uniform(3.0, 8.0)
        cx, cy = rng.uniform(-hw + 2, hw - 2), rng.uniform(-hd + 2, hd - 2)
        yaw = rng.uniform(0, TAU)
        L = min(L, 0.9 * min(hw - abs(cx), hd - abs(cy)) + 3.0)
        k.obox((cx, cy, rng.uniform(0.9, 1.7)), (L, 0.45, 0.4), 'beam' if rng.random() < 0.5 else 'wood', rng.uniform(0.9, 1.15),
               yaw=yaw, pitch=rng.uniform(-0.12, 0.12), skip='b')
    for _ in range(max(4, int(area / (150 if area < 1200 else 320)))):
        s = rng.uniform(0.5, 1.0)
        k.obox((rng.uniform(-hw, hw), rng.uniform(-hd, hd), s * 0.5), (s, s * 0.8, s * 0.5), 'stone', rng.uniform(0.8, 1.05),
               yaw=rng.uniform(0, 3))
    if kind == 'city_pub':
        barrel(k, (hw - 3, -hd + 2, 0), lying=True, yaw=0.8)
    return k.finish(ao=0.86, ao_h=2.0)


def stub_ring(k, w, d, rng, gap=0.3, hmin=1.0, hmax=3.0, door_gap=None, thick=2.0, seg=(3.0, 6.0)):
    """Broken wall stubs round a rectangle w x d (centred): what is left of a building."""
    hw, hd = w / 2 - 0.6, d / 2 - 0.6
    per = [((-hw, -hd), (hw, -hd)), ((hw, -hd), (hw, hd)), ((hw, hd), (-hw, hd)), ((-hw, hd), (-hw, -hd))]
    for si, (a, b) in enumerate(per):
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
        nxn, nyn = uy, -ux         # outward
        s = 0.0
        first = True
        while s < L - 0.5:
            ln = min(rng.uniform(*seg), L - s)
            mid = s + ln / 2
            skip = rng.random() < gap and not first
            if door_gap and si == 0 and abs(mid - (L / 2 + door_gap[0])) < door_gap[1]:
                skip = True
            if (s < 0.1 or s + ln > L - 0.6):
                skip = False       # corners stand longest
            if not skip:
                h = rng.uniform(hmin, hmax) * (1.25 if (s < 0.1 or s + ln > L - 0.6) else 1.0)
                cx, cy = a[0] + ux * mid - nxn * thick / 2, a[1] + uy * mid - nyn * thick / 2
                k.obox((cx, cy, h / 2), (ln / 2 + 0.02, thick / 2, h / 2), 'stone', rng.uniform(0.82, 1.08),
                       yaw=math.atan2(uy, ux), skip='b')
                if rng.random() < 0.35 and h > 1.6:
                    k.obox((cx - ux * ln * 0.2, cy - uy * ln * 0.2, h + 0.4), (ln * 0.25, thick / 2, 0.45), 'stone',
                           rng.uniform(0.9, 1.1), yaw=math.atan2(uy, ux), skip='b')
            s += ln
            first = False


def grit(k, w, d, rng, n, m='stone'):
    for _ in range(n):
        s = rng.uniform(0.35, 0.9)
        k.obox((rng.uniform(-w / 2 + 3, w / 2 - 3), rng.uniform(-d / 2 + 3, d / 2 - 3), s * 0.45), (s, s * 0.8, s * 0.45), m,
               rng.uniform(0.75, 1.05), yaw=rng.uniform(0, 3))


def ruin(name, size):
    w, d = NOMINAL[size]
    rng = random.Random(srand('ruin', size))
    k = Mk(name, srand(name) % 1000)
    stub_ring(k, w, d, rng, seg=(3.5, 7.0))
    grit(k, w, d, rng, 6 if size == 'n' else 9)
    # moss creeping over the oldest stubs
    for _ in range(3):
        s = rng.choice([-1, 1])
        k.obox((s * (w / 2 - 1.6), rng.uniform(-d / 2 + 3, d / 2 - 3), 0.35), (0.9, 1.6, 0.35), 'moss', 1.0, skip='b')
    return k.finish(ao=0.85, ao_h=2.0)


def fountain_ruin(name):
    rng = random.Random(srand(name))
    k = Mk(name, 7)
    n = 12
    for i in range(n):
        if rng.random() < 0.3:
            continue
        a = TAU * (i + 0.5) / n
        h = rng.uniform(0.9, 2.4)
        k.obox((math.cos(a) * 7.6, math.sin(a) * 7.6, h / 2), (0.95, 2.0, h / 2), 'stone', rng.uniform(0.85, 1.08), yaw=a,
               skip='b')
    k.cyl((0.3, -0.2), 1.6, 0, 1.4, 'stone', 0.95, seg=6, capcol=0.8)
    k.face([(math.cos(TAU * i / 8) * 5.5, math.sin(TAU * i / 8) * 5.5 - 0.6, 0.12) for i in range(8)], 'water', 0.85)
    for _ in range(6):
        a, r = rng.uniform(0, TAU), rng.uniform(2.5, 6.5)
        s = rng.uniform(0.4, 0.9)
        k.obox((math.cos(a) * r, math.sin(a) * r, s * 0.45), (s, s * 0.8, s * 0.45), 'stone', rng.uniform(0.8, 1.05),
               yaw=rng.uniform(0, 3))
    return k.finish(ao=0.85, ao_h=2.0)


def interior_inn(name, alt):
    """What is left inside a flattened inn: floorboards, beds, the bar, barrels, tables, the hearth. All under 3."""
    w, d = NOMINAL['big']
    rng = random.Random(srand('inn_in', alt))
    k = Mk(name, 31 + alt)
    hw, hd = w / 2, d / 2
    n = 8
    for i in range(n):         # floorboards
        ya, yb = -hd + 2 + (d - 4) * i / n, -hd + 2 + (d - 4) * (i + 1) / n
        k.face([(-hw + 2, ya, 0.15), (hw - 2, ya, 0.15), (hw - 2, yb, 0.15), (-hw + 2, yb, 0.15)], 'wood',
               [0.62, 0.7, 0.58, 0.74][i % 4])
    stub_ring(k, w, d, rng, gap=0.25, hmax=2.8, door_gap=(-4 if alt else 5, 3.2), seg=(7.0, 12.0))
    py = hd - 0.4 * d          # the timber partition, 40 % in from the north wall
    gapx = -6 if alt else 7
    for xa, xb in ((-hw + 2, gapx - 2.5), (gapx + 2.5, hw - 2)):
        k.box((xa, py - 0.5, 0.15), (xb, py + 0.5, rng.uniform(1.2, 2.0)), 'beam', 1.05, skip='b')
    # two beds in the back rooms
    for i, (bx, by) in enumerate(((-hw + 7, hd - 8), (hw - 8, hd - 7) if not alt else (-hw + 17, hd - 8))):
        yaw = (0.0, 0.25)[i]
        k.at((bx, by, 0.15), yaw)
        k.box((-2.2, -3.6, 0), (2.2, 3.6, 1.2), 'wood', 0.95, skip='b')
        k.box((-2.0, -3.4, 1.2), (2.0, 1.6, 1.7), ['cloth_red', 'cloth_blue', 'cloth_green'][(i + alt) % 3], 1.0, skip='b')
        k.box((-1.5, 2.0, 1.2), (1.5, 3.3, 1.75), 'cloth_cream', 1.0, skip='b')
        k.pop()
    # hearth on the west wall with embers
    hy = -4 if not alt else -10
    k.box((-hw + 1.5, hy - 3.2, 0.15), (-hw + 4.6, hy - 2.0, 2.6), 'stone', 0.95, skip='b')
    k.box((-hw + 1.5, hy + 2.0, 0.15), (-hw + 4.6, hy + 3.2, 2.2), 'stone', 0.9, skip='b')
    k.box((-hw + 1.5, hy - 2.0, 0.15), (-hw + 2.6, hy + 2.0, 2.9), 'stone', 0.85, skip='b')
    k.face([(-hw + 2.7, hy - 1.8, 0.3), (-hw + 4.6, hy - 1.8, 0.3), (-hw + 4.6, hy + 1.8, 0.3), (-hw + 2.7, hy + 1.8, 0.3)],
           'interior', 0.8)
    k.box((-hw + 3.0, hy - 0.9, 0.3), (-hw + 4.2, hy + 0.9, 0.8), 'lamp_glow', 1.0, skip='b')
    # the L-shaped bar with mugs, barrels behind it
    bx, by = (hw - 13, -hd + 9) if not alt else (hw - 12, -hd + 13)
    k.box((bx, by, 0.15), (bx + 9.5, by + 2.2, 2.7), 'wood', 1.0, skip='b')
    k.box((bx, by + 2.2, 0.15), (bx + 2.2, by + 8.0, 2.7), 'wood', 0.95, skip='b')
    for mx in (bx + 3.2, bx + 6.4):
        k.box((mx - 0.4, by + 0.7, 2.7), (mx + 0.4, by + 1.5, 3.5), 'cloth_cream', 1.0, skip='bn')
    barrel(k, (bx + 6.5, by + 5.5, 0.15), r=1.5, h=2.8, hoop=False)
    barrel(k, (bx + 9.8, by + 6.0, 0.15), r=1.4, h=2.6, hoop=False)
    barrel(k, (bx + 4.5, by + 10.5, 0.15), r=1.4, h=2.9, lying=True, yaw=0.9, hoop=False)
    # two tables (one tipped) and a chair
    tx, ty = (-6, -hd + 11) if not alt else (-9, -hd + 7)
    k.box((tx - 2.6, ty - 1.7, 1.9), (tx + 2.6, ty + 1.7, 2.4), 'wood', 1.1, skip='')
    k.box((tx - 0.5, ty - 0.5, 0.15), (tx + 0.5, ty + 0.5, 1.9), 'beam', 1.0, skip='bt')
    k.obox((tx + 7.5, ty + 3.5, 1.5), (2.4, 0.3, 1.5), 'wood', 1.05, yaw=0.5, roll=0.35)
    k.obox((tx - 4.6, ty + 0.4, 0.75), (0.75, 0.75, 0.6), 'wood', 0.9, yaw=0.3)
    k.obox((tx - 5.3, ty + 0.4, 1.6), (0.15, 0.75, 1.0), 'wood', 0.9, yaw=0.3)
    for _ in range(2):         # fallen stones
        s = rng.uniform(0.8, 1.3)
        k.obox((rng.uniform(-hw + 5, hw - 5), rng.uniform(-hd + 4, hd - 4), 0.15 + s * 0.5), (s, s * 0.8, s * 0.5), 'stone',
               rng.uniform(0.85, 1.05), yaw=rng.uniform(0, 3))
    return k.finish(ao=0.88, ao_h=2.0)


def interior_chapel(name, alt):
    """Inside the flattened chapel: flagstones, pews, the altar, the fallen bell, the font, shards of glass."""
    w, d = NOMINAL['big']
    rng = random.Random(srand('chapel_in', alt))
    k = Mk(name, 41 + alt)
    hw, hd = w / 2, d / 2
    nxs, nys = 3, 4
    for i in range(nxs):       # flagstones
        for j in range(nys):
            xa, xb = -hw + 2 + (w - 4) * i / nxs, -hw + 2 + (w - 4) * (i + 1) / nxs
            ya, yb = -hd + 2 + (d - 4) * j / nys, -hd + 2 + (d - 4) * (j + 1) / nys
            k.face([(xa, ya, 0.15), (xb, ya, 0.15), (xb, yb, 0.15), (xa, yb, 0.15)], 'stone_dark', rng.uniform(0.82, 1.08))
    stub_ring(k, w, d, rng, gap=0.22, hmax=2.9, door_gap=(0, 3.4), seg=(7.0, 12.0))
    # tower base at the north-west, filled with fallen stone, and the cracked bell beside it
    tx0, ty1 = -hw + 3.0, hd - 2.0
    for (a, b) in (((tx0, ty1 - 14), (tx0 + 14, ty1 - 12.4)), ((tx0 + 12.4, ty1 - 14), (tx0 + 14, ty1))):
        k.box((a[0], a[1], 0.15), (b[0], b[1], rng.uniform(2.0, 3.0)), 'stone', 0.95, skip='b')
    for _ in range(3):
        s = rng.uniform(1.0, 1.7)
        k.obox((tx0 + rng.uniform(2.5, 10), ty1 - rng.uniform(2.5, 10), 0.15 + s * 0.5), (s, s * 0.85, s * 0.5), 'stone',
               rng.uniform(0.85, 1.08), yaw=rng.uniform(0, 3))
    bx, by = tx0 + 18.5, ty1 - 8.5 - (3 if alt else 0)
    k.at((bx, by, 1.5), 0.6 if not alt else 2.2, math.pi / 2 - 0.25)
    k.cyl((0, 0), 2.3, -2.0, 0.6, 'bronze', 1.0, seg=7, r1=1.2, cap='t', capcol=0.9)
    k.cyl((0, 0), 2.2, -2.02, -2.0, 'interior', 1.0, seg=7, cap='b')
    k.pop()
    # chancel wall with an arch gap, the altar behind it
    cy = hd - 0.3 * d
    for xa, xb in ((-hw + 17.5, -3.2), (3.2, hw - 2)):
        if xb - xa > 1:
            k.box((xa, cy - 0.8, 0.15), (xb, cy + 0.8, rng.uniform(1.6, 2.6)), 'stone', 0.95, skip='b')
    ax, ay = (6.5 if not alt else 4.0), hd - 6.5
    k.box((ax - 4, ay - 1.5, 0.15), (ax + 4, ay + 1.5, 2.4), 'stone', 1.05, skip='b')
    k.box((ax - 4.2, ay - 1.7, 2.4), (ax + 4.2, ay + 1.7, 2.75), 'cloth_cream', 1.0, skip='b')
    k.box((ax - 1.0, ay - 1.75, 1.3), (ax + 1.0, ay + 1.75, 2.8), 'cloth_red', 1.0, skip='b')
    k.gem((ax, ay, 3.3), 0.6, 'gold', 1.0, 1.3)
    k.box((ax - 6.6, ay - 0.3, 0.15), (ax - 6.0, ay + 0.3, 3.0), 'gold', 0.9, skip='b')            # candle stand
    k.obox((ax + 7.0, ay - 2.5, 0.45), (1.6, 0.3, 0.3), 'gold', 0.9, yaw=0.7)                       # the other one, down
    # pews either side of the aisle
    for r in range(4):
        for s in (-1, 1):
            if rng.random() < 0.2:
                continue
            px = s * (2.4 + 3.6) + (8.5 if False else 0)
            py = -hd + 7.5 + r * 4.4
            sh = rng.uniform(-0.8, 0.8) if rng.random() < 0.4 else 0.0
            k.obox((px + sh, py, 0.95), (3.4, 0.8, 0.8), 'wood', rng.uniform(0.9, 1.1), yaw=sh * 0.3)
            k.obox((px + sh, py + 0.75, 1.5), (3.4, 0.18, 1.2), 'wood', 0.85, yaw=sh * 0.3, skip='bew')
    # the font, by the door
    fx, fy = (hw - 7, -hd + 7) if not alt else (-hw + 7, -hd + 7)
    k.cyl((fx, fy), 1.9, 0.15, 2.4, 'stone', 1.0, seg=6, cap='')
    k.cyl((fx, fy), 1.9, 2.4, 2.4, 'stone', 1.1, seg=6, cap='t')
    k.face([(fx + math.cos(TAU * i / 6) * 1.35, fy + math.sin(TAU * i / 6) * 1.35, 2.45) for i in range(6)], 'water', 1.0)
    # stained-glass shards along the walls
    for i in range(9):
        s = rng.choice([-1, 1])
        x = s * (hw - rng.uniform(3, 5.5))
        y = rng.uniform(-hd + 4, hd - 16)
        a = rng.uniform(0, TAU)
        r = rng.uniform(0.7, 1.3)
        k.face([(x + math.cos(a) * r, y + math.sin(a) * r, 0.22), (x + math.cos(a + 2.2) * r, y + math.sin(a + 2.2) * r, 0.22),
                (x + math.cos(a + 4.1) * r * 0.8, y + math.sin(a + 4.1) * r * 0.8, 0.22)],
               ['cloth_blue', 'cloth_red', 'cloth_gold', 'cloth_green'][i % 4], 1.25, out=(0, 0, 1))
    for _ in range(2):
        s = rng.uniform(0.8, 1.3)
        k.obox((rng.uniform(-hw + 5, hw - 5), rng.uniform(-hd + 4, hd - 14), 0.15 + s * 0.5), (s, s * 0.8, s * 0.5), 'stone',
               rng.uniform(0.85, 1.05), yaw=rng.uniform(0, 3))
    return k.finish(ao=0.88, ao_h=2.0)


# ------------------------------------------------------------------------------------------------ market and street pieces

def tent(name, v):
    """Market tent 14 x 10, open to the street: striped canopy, scalloped valance, a counter with wares."""
    main, stripe = TENT[v]
    k = Mk(name, 50 + v)
    hw, hd = 7.0, 5.0
    ze, zr = 5.4, 8.2
    n = 7
    for i in range(n):
        xa, xb = -hw + 2 * hw * i / n, -hw + 2 * hw * (i + 1) / n
        c = main if i % 2 == 0 else stripe
        k.face([(xa, -hd, ze), (xb, -hd, ze), (xb, 0.4, zr), (xa, 0.4, zr)], c, 0.95, out=(0, -1, 1))
        k.face([(xb, hd, ze - 0.6), (xa, hd, ze - 0.6), (xa, 0.4, zr), (xb, 0.4, zr)], c, 1.05, out=(0, 1, 1))
        # valance, scalloped
        xm = (xa + xb) / 2
        k.face([(xa, -hd, ze), (xm, -hd - 0.05, ze - 1.3), (xb, -hd, ze)], c, 0.8, out=(0, -1, 0))
        # back wall
        k.face([(xa, hd - 0.05, 0), (xb, hd - 0.05, 0), (xb, hd - 0.05, ze - 0.6), (xa, hd - 0.05, ze - 0.6)], c, 0.62, out=(0, -1, 0))
        k.face([(xb, hd, 0), (xa, hd, 0), (xa, hd, ze - 0.6), (xb, hd, ze - 0.6)], c, 0.8, out=(0, 1, 0))
    for s in (-1, 1):
        x = s * hw
        k.face([(x, -hd, ze), (x, hd, ze - 0.6), (x, 0.4, zr)], main, 0.85 if s > 0 else 0.95, out=(s, 0, 0))
        k.face([(x, -hd, ze), (x, hd, ze - 0.6), (x, 0.4, zr)], main, 0.6, out=(-s, 0, 0))
        k.face([(x, 0.5, 0), (x, hd, 0), (x, hd, ze - 0.6), (x, 0.5, ze - 0.3)], main, 0.8 if s > 0 else 0.92, out=(s, 0, 0))
        k.face([(x, 0.5, 0), (x, hd, 0), (x, hd, ze - 0.6), (x, 0.5, ze - 0.3)], main, 0.6, out=(-s, 0, 0))
        k.box((x - 0.3 if s > 0 else x, -hd, 0), (x if s > 0 else x + 0.3, -hd + 0.35, ze), 'wood', 1.0, skip='bt')
    # counter with wares
    k.box((-4.6, -hd + 0.8, 0), (4.6, -hd + 3.0, 2.5), 'wood', 1.0, skip='b')
    wares = [('fruit_red', 'fruit_yellow', 'fruit_green'), ('cloth_cream', 'cloth_blue', 'cloth_red'),
             ('fruit_green', 'fruit_yellow', 'fruit_red'), ('gold', 'bronze', 'cloth_cream')][v]
    for i, m in enumerate(wares):
        x = -3.0 + i * 3.0
        if v in (1, 3):
            k.box((x - 1.0, -hd + 1.1, 2.5), (x + 1.0, -hd + 2.7, 3.1 + 0.2 * i), m, 1.0, skip='b')
        else:
            for dx, dy in ((-0.6, 0), (0.6, 0.1), (0, 0.7)):
                k.gem((x + dx, -hd + 1.8 + dy, 2.95), 0.55, m, 1.0)
    return k.finish(ao=0.85, ao_h=4.0)


def tent_down(name, v):
    """A trampled tent: the striped cloth lying in a rumpled oval with its two poles across it."""
    main, stripe = TENT[v]
    rng = random.Random(srand('tentdown', v))
    k = Mk(name, 60 + v)
    nx, ny = 8, 4
    rx, ry = 8.0, 4.5

    def pt(i, j):
        u, t = i / nx * 2 - 1, j / ny * 2 - 1
        # square -> disc, so the grid has an oval outline
        x = u * math.sqrt(max(0.0, 1 - t * t / 2)) * rx
        y = t * math.sqrt(max(0.0, 1 - u * u / 2)) * ry
        edge = max(abs(u), abs(t))
        z = 0.12 + (1 - edge ** 2) * (0.5 + 0.45 * math.sin(i * 1.9 + v) * math.cos(j * 2.3 + v * 0.7))
        return (x, y, max(0.1, z))
    for i in range(nx):
        for j in range(ny):
            k.face([pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)], main if i % 2 == 0 else stripe,
                   0.82 + 0.14 * ((i + j) % 2), out=(0, 0, 1))
    k.obox((-1.5, 0.6, 1.0), (6.5, 0.28, 0.25), 'wood', 1.0, yaw=0.35 + 0.2 * v, skip='b')
    k.obox((2.0, -0.8, 0.95), (5.0, 0.28, 0.25), 'wood', 0.9, yaw=-0.5 + 0.15 * v, skip='b')
    return k.finish(ao=0.9, ao_h=1.2)


def stall(name):
    """Fruit stall 10 x 6: a crate of red apples, a barrel with green ones, a small box of yellow fruit."""
    k = Mk(name, 71)
    k.box((-4.8, -2.4, 0), (0.2, 2.2, 2.9), 'wood', 1.12, skip='b')
    k.face([(-4.4, -2.0, 2.95), (-0.2, -2.0, 2.95), (-0.2, 1.8, 2.95), (-4.4, 1.8, 2.95)], 'interior', 1.0)
    for (x, y) in ((-3.5, -1.0), (-2.2, -1.1), (-1.0, -0.9), (-3.4, 0.6), (-2.1, 0.5), (-0.9, 0.8)):
        k.gem((x, y, 3.25), 0.72, 'fruit_red', 1.0)
    barrel(k, (2.9, 0.6, 0), r=1.9, h=3.6)
    for (x, y) in ((2.5, 0.4), (3.5, 0.9)):
        k.gem((x, y, 3.95), 0.7, 'fruit_green', 1.0)
    k.box((0.7, -2.7, 0), (4.4, -1.3, 1.5), 'wood', 0.95, skip='b')
    for x in (1.5, 2.6, 3.6):
        k.gem((x, -2.0, 1.8), 0.55, 'fruit_yellow', 1.0)
    return k.finish(ao=0.85, ao_h=3.0)


def stall_down(name, v):
    rng = random.Random(srand('stalldown', v))
    k = Mk(name, 80 + v)
    for i in range(6):
        k.obox((rng.uniform(-3.8, 3.8), rng.uniform(-2.2, 2.2), 0.2 + 0.12 * i), (rng.uniform(1.4, 2.4), 0.5, 0.14), 'wood',
               rng.choice([0.9, 1.12]), yaw=rng.uniform(0, TAU), roll=rng.uniform(-0.15, 0.15), skip='b')
    for m in ('fruit_red', 'fruit_red', 'fruit_yellow', 'fruit_green', 'fruit_red'):
        k.gem((rng.uniform(-4.2, 4.2), rng.uniform(-2.5, 2.5), 0.5), 0.6, m, 1.0)
    k.cyl((rng.uniform(-2, 2), rng.uniform(-1, 1)), 1.7, 0.05, 0.4, 'beam', 1.0, seg=6, cap='t', capm='wood', capcol=0.9)
    return k.finish(ao=0.9, ao_h=1.0)


def lamp(name):
    """Street lamp: a dark iron post 9 tall with a glowing lantern."""
    k = Mk(name, 90)
    k.box((-0.8, -0.8, 0), (0.8, 0.8, 0.7), 'stone_dark', 1.0, skip='b')
    k.cyl((0, 0), 0.36, 0.7, 6.6, 'metal', 0.8, seg=5, r1=0.26, cap='')
    k.box((-0.75, -0.75, 6.5), (0.75, 0.75, 6.8), 'metal', 0.8, skip='')
    k.box((-0.7, -0.7, 6.8), (0.7, 0.7, 8.3), 'lamp_glow', 1.0, skip='bt', shade=False)
    k.pyramid((-1.05, -1.05, 8.3), (1.05, 1.05), 9.3, 'metal', 0.8)
    return k.finish(ao=0.9, ao_h=2.0)


def rubble(name, v, big=False):
    rng = random.Random(srand('rubble', v, big))
    k = Mk(name, 100 + v + (10 if big else 0))
    n = 7 if big else 5
    R = 4.4 if big else 3.0
    for i in range(n):
        a = TAU * i / (n - 1) + rng.uniform(-0.3, 0.3)
        r = (0.0 if i == 0 else rng.uniform(0.62, 0.8) * R)
        s = rng.uniform(0.75, 1.15) * (1.25 if big else 1.0) * (1.2 if i == 0 else 1.0)
        z = s * 0.62 + (1.1 if i == 0 else 0.0)
        k.obox((math.cos(a) * r, math.sin(a) * r, z), (s, s * rng.uniform(0.7, 0.95), s * 0.62), 'stone',
               rng.uniform(0.78, 1.1), yaw=rng.uniform(0, TAU), pitch=rng.uniform(-0.3, 0.3), roll=rng.uniform(-0.3, 0.3),
               skip='b' if i else '')
    return k.finish(ao=0.82, ao_h=2.0)


def fountain(name, stage=0):
    """Round basin (rules radius 8), a pedestal with an upper bowl. The spout is drawn by the engine from z = 7."""
    rng = random.Random(srand('fountain'))
    k = Mk(name, 110)
    n = 12
    R0, R1 = 8.6, 6.9
    broken = set()
    if stage >= 1:
        broken = {3}
    if stage >= 2:
        broken = {3, 4, 9}
    for i in range(n):
        a0, a1 = TAU * i / n, TAU * (i + 1) / n
        h = 3.0 if i not in broken else rng.uniform(0.9, 1.6)
        col = rng.uniform(0.9, 1.08)
        p = lambda r, a, z: (math.cos(a) * r, math.sin(a) * r, z)
        k.face([p(R0, a0, 0), p(R0, a1, 0), p(R0, a1, h), p(R0, a0, h)], 'stone', cmul(col, 0.92))
        k.face([p(R0, a0, h), p(R0, a1, h), p(R1, a1, h), p(R1, a0, h)], 'stone', cmul(col, 1.08))
        k.face([p(R1, a1, 0.5), p(R1, a0, 0.5), p(R1, a0, h), p(R1, a1, h)], 'stone', cmul(col, 0.78))
        if i in broken:
            for (aa, s) in ((a0, 1), (a1, -1)):
                k.face([p(R0, aa, h), p(R1, aa, h), p(R1, aa, 3.0), p(R0, aa, 3.0)], 'stone_dark', 0.9,
                       out=(-math.sin(aa) * s, math.cos(aa) * s, 0))
    wl = 2.1 if stage < 2 else 1.0
    k.face([(math.cos(TAU * i / n) * R1, math.sin(TAU * i / n) * R1, wl) for i in range(n)], 'water', 1.0)
    k.cyl((0, 0), 1.5, 0.5, 5.2, 'stone', 1.0, seg=8, r1=1.0, cap='')
    k.cyl((0, 0), 1.1, 5.2, 6.3, 'stone', 1.06, seg=8, r1=3.3, cap='')
    k.cyl((0, 0), 3.3, 6.3, 6.6, 'stone', 1.1, seg=8, cap='')
    k.face([(math.cos(TAU * i / 8) * 3.3, math.sin(TAU * i / 8) * 3.3, 6.6) for i in range(8)], 'stone', 1.12)
    k.face([(math.cos(TAU * i / 8) * 2.6, math.sin(TAU * i / 8) * 2.6, 6.66) for i in range(8)], 'water', 1.15)
    k.gem((0, 0, 7.3), 0.75, 'stone', 1.1, 1.3)
    if stage >= 1:
        for a in (0.4, 2.6, 4.4, 5.6)[:2 + stage]:
            pts = [(math.cos(a + 0.05 * math.sin(j * 2.1)) * R0 * 1.012, math.sin(a + 0.05 * math.sin(j * 2.1)) * R0 * 1.012,
                    3.0 - j * 0.6) for j in range(5)]
            t = Vector((-math.sin(a), math.cos(a), 0))
            k.strip(pts, 0.5, 'interior', 0.9, out=(math.cos(a), math.sin(a), 0), wdir=t)
            k.face([(math.cos(a - 0.04) * R0, math.sin(a - 0.04) * R0, 3.04), (math.cos(a + 0.04) * R0, math.sin(a + 0.04) * R0, 3.04),
                    (math.cos(a + 0.03) * R1, math.sin(a + 0.03) * R1, 3.04), (math.cos(a - 0.03) * R1, math.sin(a - 0.03) * R1, 3.04)],
                   'interior', 0.9, out=(0, 0, 1))
        for _ in range(3 + 2 * stage):
            a = TAU * (3.5 + rng.uniform(-1.2, 1.2)) / n
            r = rng.uniform(9.2, 11.0)
            s = rng.uniform(0.5, 0.9)
            k.obox((math.cos(a) * r, math.sin(a) * r, s * 0.5), (s, s * 0.8, s * 0.5), 'stone', rng.uniform(0.85, 1.05),
                   yaw=rng.uniform(0, 3))
    return k.finish(ao=0.82, ao_h=3.0)


def decal_drain(name):
    k = Mk(name, 120)
    k.face([(-1.6, -1.6, 0.05), (1.6, -1.6, 0.05), (1.6, 1.6, 0.05), (-1.6, 1.6, 0.05)], 'stone_dark', 0.9)
    for x in (-0.8, 0.0, 0.8):
        k.face([(x - 0.22, -1.2, 0.07), (x + 0.22, -1.2, 0.07), (x + 0.22, 1.2, 0.07), (x - 0.22, 1.2, 0.07)], 'interior', 0.8)
    return k.finish(ao=1.0, grain=0.5)


def decal_straw(name):
    rng = random.Random(5)
    k = Mk(name, 121)
    for _ in range(7):
        k.obox((rng.uniform(-1.5, 1.5), rng.uniform(-1.0, 1.0), 0.06), (rng.uniform(0.9, 1.7), 0.12, 0.04), 'thatch',
               rng.uniform(0.85, 1.1), yaw=rng.uniform(0, TAU), skip='bnsew')
    return k.finish(ao=1.0, grain=0.5)


def decal_puddle(name):
    k = Mk(name, 122)
    rs = [1.9, 1.5, 1.8, 1.3, 1.7, 1.4, 1.9, 1.5]
    k.face([(math.cos(TAU * i / 8) * rs[i] * 1.2, math.sin(TAU * i / 8) * rs[i] * 0.8, 0.04) for i in range(8)], 'water', 0.8)
    k.face([(-0.9, 0.1, 0.06), (0.1, 0.0, 0.06), (0.2, 0.35, 0.06), (-0.7, 0.4, 0.06)], 'water', 1.5)
    return k.finish(ao=1.0, grain=0.3)


# ------------------------------------------------------------------------------------------------ canals and bridges

def canal(name):
    """One whole canal, 320 x 18 (origin at its centre): quay walls down to the bed, kerb stones on both banks.
    The water surface is the engine's (see README); it sits at z = -2.2."""
    rng = random.Random(srand('canal'))
    k = Mk(name, 130)
    L, hd, zb = 320.0, 9.0, -6.5
    n = 20
    sw = L / n
    for i in range(n):
        xa, xb = -L / 2 + sw * i, -L / 2 + sw * (i + 1)
        # north quay wall (faces the camera): two courses, the lower one green at the waterline
        for (za, zb2, tint) in ((-2.6, 0.0, (1, 1, 1)), (zb, -2.6, (0.72, 0.86, 0.66))):
            xm = (xa + xb) / 2 + rng.uniform(-2, 2)
            for (x0, x1) in ((xa, xm), (xm, xb)):
                k.face([(x0, hd, za), (x1, hd, za), (x1, hd, zb2), (x0, hd, zb2)], 'stone', cmul(tint, rng.uniform(0.74, 0.95)))
        k.face([(xb, -hd, zb), (xa, -hd, zb), (xa, -hd, 0), (xb, -hd, 0)], 'stone', rng.uniform(0.6, 0.72))
        # kerbs: a raised lip of pale stone along both banks
        for s in (1, -1):
            y0, y1 = (hd, hd + 2.4) if s > 0 else (-hd - 2.4, -hd)
            xm = (xa + xb) / 2 + rng.uniform(-2.5, 2.5)
            for (x0, x1) in ((xa, xm), (xm, xb)):
                c = rng.uniform(0.95, 1.14)
                k.face([(x0, y0, 0.7), (x1, y0, 0.7), (x1, y1, 0.7), (x0, y1, 0.7)], 'stone', c)
                k.face([(x0, y0, 0.0), (x1, y0, 0.0), (x1, y0, 0.7), (x0, y0, 0.7)], 'stone', cmul(c, 0.82))
                k.face([(x1, y1, 0.0), (x0, y1, 0.0), (x0, y1, 0.7), (x1, y1, 0.7)], 'stone', cmul(c, 0.7))
        # moss where the wall meets the water
        if rng.random() < 0.6:
            x0 = rng.uniform(xa, xb - 5)
            k.face([(x0, hd - 0.12, -2.9), (x0 + rng.uniform(3, 6), hd - 0.12, -2.9), (x0 + 3.5, hd - 0.12, -1.6),
                    (x0 + 1.0, hd - 0.12, -1.3)], 'moss', 0.9, out=(0, -1, 0))
    k.face([(-L / 2, -hd, zb), (L / 2, -hd, zb), (L / 2, hd, zb), (-L / 2, hd, zb)], 'interior', 1.0)
    # iron mooring rings and two sets of steps down to the water
    for x in (-118.0, 44.0):
        for j in range(4):
            k.box((x - 3, hd - 1.2 - j * 1.1, -0.65 * (j + 1)), (x + 3, hd, -0.65 * j), 'stone', 1.05 - 0.05 * j, skip='bn')
    return k.finish(ao=1.0, grain=1.0)


def canal_water(name):
    k = Mk(name, 131)
    k.face([(-160, -9, -2.2), (160, -9, -2.2), (160, 9, -2.2), (-160, 9, -2.2)], 'water', 1.0)
    return k.finish(ao=1.0, grain=0.0)


def canal_fill(name, v):
    """A 6 x 6 water cell filled with rubble up to street level (a causeway the boss made)."""
    rng = random.Random(srand('fill', v))
    k = Mk(name, 140 + v)
    k.face([(-3, -3, -1.5), (3, -3, -1.5), (3, 3, -1.5), (-3, 3, -1.5)], 'stone_dark', 0.7)
    for i in range(6):
        s = rng.uniform(1.2, 1.8)
        x, y = (-1.6, 0.0, 1.6)[i % 3] + rng.uniform(-0.5, 0.5), (-1.5, 1.5)[i // 3] + rng.uniform(-0.5, 0.5)
        top = rng.uniform(-0.4, 0.35)
        k.obox((x, y, top - s * 0.7), (s, s * rng.uniform(0.75, 1.0), s * 0.7), 'stone', rng.uniform(0.74, 1.02),
               yaw=rng.uniform(0, TAU), pitch=rng.uniform(-0.15, 0.15), skip='b')
    k.obox((rng.uniform(-1, 1), rng.uniform(-1, 1), 0.1), (2.2, 0.35, 0.3), 'beam', 1.1, yaw=rng.uniform(0, 3), skip='b')
    return k.finish(ao=1.0, grain=1.0)


def bridge(name):
    """Stone bridge 36 x 24 over an 18-wide canal: a flat cobbled deck at street level, parapets on the west and
    east edges, an arch below."""
    rng = random.Random(srand('bridge'))
    k = Mk(name, 150)
    hw, hd = 18.0, 12.0
    nx, ny = 6, 5
    for i in range(nx):
        for j in range(ny):
            xa, xb = -hw + 3 + (2 * hw - 6) * i / nx, -hw + 3 + (2 * hw - 6) * (i + 1) / nx
            ya, yb = -hd + 2 * hd * j / ny, -hd + 2 * hd * (j + 1) / ny
            k.face([(xa, ya, 0.12), (xb, ya, 0.12), (xb, yb, 0.12), (xa, yb, 0.12)], 'cobble', rng.uniform(0.86, 1.1))
    for s in (-1, 1):
        x0, x1 = (hw - 3, hw) if s > 0 else (-hw, -hw + 3)
        for j in range(4):
            ya, yb = -hd + 2 * hd * j / 4, -hd + 2 * hd * (j + 1) / 4
            k.box((x0, ya, 0), (x1, yb, 3.2), 'stone', rng.uniform(0.9, 1.06), skip='b' + ('n' if j < 3 else '') + ('s' if j else ''))
        k.box((x0 - 0.3, -hd, 3.2), (x1 + 0.3, hd, 3.8), 'stone', 1.12, skip='b')
        for y in (-hd + 1.2, hd - 1.2):
            k.box((x0 - 0.4, y - 1.4, 0), (x1 + 0.4, y + 1.4, 4.6), 'stone', 1.0, skip='b')
            k.pyramid((x0 - 0.4, y - 1.4, 4.6), (x1 + 0.4, y + 1.4), 5.5, 'stone', 1.1)
        # the outer face down to the water with the arch cut in it
        x = s * hw
        za = -6.5
        arch = [(-7.5 + 15 * i / 6, -1.2 + 0.0 - 4.6 * (1 - math.sin(math.pi * i / 6))) for i in range(7)]
        k.face([(x, -9, za), (x, -7.5, za), (x, -7.5, arch[0][1]), (x, -9, 0)], 'stone', 0.8, out=(s, 0, 0))
        k.face([(x, 7.5, za), (x, 9, za), (x, 9, 0), (x, 7.5, arch[6][1])], 'stone', 0.8, out=(s, 0, 0))
        for i in range(6):
            k.face([(x, arch[i][0], arch[i][1]), (x, arch[i + 1][0], arch[i + 1][1]), (x, arch[i + 1][0], 0), (x, arch[i][0], 0)],
                   'stone', 0.86 + 0.08 * (i % 2), out=(s, 0, 0))
    return k.finish(ao=0.9, ao_h=3.0)


# ------------------------------------------------------------------------------------------------ walls

def block_face(k, u0, u1, z0, z1, m, rng, bw, bh, mapfn, out=None, nrm=None, base=1.0, vary=0.2, grad=0.0):
    """A wall face laid in courses of blocks with a little colour change per block. mapfn(u, z) -> point."""
    rows = max(1, round((z1 - z0) / bh))
    for j in range(rows):
        za, zb = lerp(z0, z1, j / rows), lerp(z0, z1, (j + 1) / rows)
        u = u0 - (bw / 2 if j % 2 else 0.0)
        while u < u1 - 1e-3:
            ua, ub = max(u, u0), min(u + bw, u1)
            if ub - ua > 1e-3:
                c = cmul(base, (1 - vary / 2 + vary * rng.random()) * (1 - grad + grad * (j + 0.5) / rows))
                k.face([mapfn(ua, za), mapfn(ub, za), mapfn(ub, zb), mapfn(ua, zb)], m, c, out=out, nrm=nrm)
            u += bw


def side_wall(name, arch=False):
    """City side wall, one 49.5-long tile (4 tiles = the 198 px between canals). West side: city face = +X.
    Origin: centre of the 6-wide footprint. 20 tall + merlons along the outer edge."""
    rng = random.Random(srand('sidewall', arch))
    k = Mk(name, 160 + (1 if arch else 0))
    hl, H = 24.75, 20.0
    block_face(k, -hl, hl, 0, H, 'stone', rng, 8.25, 4.0, lambda u, z: (3.0, u, z), out=(1, 0, 0), grad=0.12)
    k.face([(-3, hl, 0), (-3, -hl, 0), (-3, -hl, H), (-3, hl, H)], 'stone', 0.8)
    k.face([(-3, -hl, H), (3, -hl, H), (3, hl, H), (-3, hl, H)], 'stone', 1.08)
    k.face([(-3, -hl, 0), (3, -hl, 0), (3, -hl, H), (-3, -hl, H)], 'stone', 0.9)
    k.face([(3, hl, 0), (-3, hl, 0), (-3, hl, H), (3, hl, H)], 'stone', 0.8)
    for i in range(8):
        y = -hl + 49.5 * (i + 0.5) / 8
        k.box((-3, y - 1.7, H), (-0.6, y + 1.7, H + 3.2), 'stone', rng.uniform(0.95, 1.1), skip='b')
    k.box((2.2, -hl, H), (3.0, hl, H + 1.0), 'stone', 1.0, skip='b')
    if arch:
        # the culvert the canal runs out through
        pts = [(3.06, -9, 0)] + [(3.06, -9 + 18 * i / 8, 2.2 + 3.4 * math.sin(math.pi * i / 8)) for i in range(9)] + [(3.06, 9, 0)]
        k.face(pts, 'interior', 0.8, out=(1, 0, 0))
        for i in range(9):
            a = math.pi * i / 8
            y, z = -9 * math.cos(a) * 1.08, 2.4 + 3.4 * math.sin(a) * 1.25
            k.obox((3.1, y, z), (0.25, 1.3, 0.9), 'stone', 1.12 if i % 2 else 0.98, roll=-(a - math.pi / 2), skip='w')
        for j in range(3):
            k.box((3.05, -7.5 + j * 6.5, 0), (3.35, -6.9 + j * 6.5, 4.6 if j == 1 else 3.6), 'metal', 0.8, skip='bw')
    return k.finish(ao=0.82, ao_h=7.0)


def south_wall(name, ruin):
    """The south edge of the map, 320 x 14 (origin at its centre, world (160, 1343))."""
    rng = random.Random(srand('southwall', ruin))
    k = Mk(name, 170 + (1 if ruin else 0))
    if ruin:
        # a ragged bank of broken stone
        x = -160.0
        while x < 160:
            wseg = rng.uniform(7, 13)
            h = rng.uniform(1.0, 2.6)
            k.box((x, -6 + rng.uniform(0, 2), 0), (min(160, x + wseg), 6 - rng.uniform(0, 2), h), 'stone', rng.uniform(0.74, 0.95),
                  skip='b')
            x += wseg
        for (sx, sw, sh) in ((14, 9, 11), (70, 7, 7), (118, 12, 13), (196, 8, 8), (251, 11, 12), (300, 7, 9)):
            x0 = sx - 160 - sw / 2
            block_face(k, x0, x0 + sw, 0, sh, 'stone', rng, 4.5, 3.2, lambda u, z: (u, -5.0, z), out=(0, -1, 0))
            block_face(k, x0, x0 + sw, 0, sh, 'stone', rng, 4.5, 3.2, lambda u, z: (u, 5.0, z), out=(0, 1, 0), base=0.86)
            k.face([(x0, 5, 0), (x0, -5, 0), (x0, -5, sh), (x0, 5, sh)], 'stone', 0.95)
            k.face([(x0 + sw, -5, 0), (x0 + sw, 5, 0), (x0 + sw, 5, sh), (x0 + sw, -5, sh)], 'stone', 0.85)
            k.face([(x0, -5, sh), (x0 + sw, -5, sh), (x0 + sw, 5, sh), (x0, 5, sh)], 'stone_dark', 1.0)
            k.box((x0, -5, sh), (x0 + sw * 0.45, 5, sh + rng.uniform(2, 3.5)), 'stone', rng.uniform(0.9, 1.05), skip='b')
            k.box((x0 + sw * 0.45, -5, sh), (x0 + sw * 0.75, 2, sh + 1.3), 'stone', rng.uniform(0.85, 1.0), skip='b')
            k.box((x0 - 0.5, -5.3, 0), (x0 + sw + 0.5, -4.5, 1.2), 'moss', 0.9, skip='bn')
        for _ in range(34):
            s = rng.uniform(0.9, 1.9)
            k.obox((rng.uniform(-158, 158), rng.uniform(-7, 9), s * 0.55), (s, s * 0.8, s * 0.6), 'stone', rng.uniform(0.75, 1.08),
                   yaw=rng.uniform(0, TAU), roll=rng.uniform(-0.3, 0.3), skip='b')
    else:
        H = 16.0
        for (x0, x1) in ((-160.0, -22.0), (22.0, 160.0)):
            block_face(k, x0, x1, 0, H, 'stone', rng, 9.0, 4.0, lambda u, z: (u, -7.0, z), out=(0, -1, 0), grad=0.1)
            block_face(k, x0, x1, 0, H, 'stone', rng, 23.0, 8.0, lambda u, z: (u, 7.0, z), out=(0, 1, 0), base=0.84)
            k.face([(x0, -7, H), (x1, -7, H), (x1, 7, H), (x0, 7, H)], 'stone', 1.08)
            xi = x1 if x1 < 0 else x0
            k.face([(xi, -7, 0), (xi, 7, 0), (xi, 7, H), (xi, -7, H)], 'stone', 0.85, out=(1 if x1 < 0 else -1, 0, 0))
            n = int((x1 - x0) / 7)
            for i in range(n):
                x = x0 + (x1 - x0) * (i + 0.5) / n
                k.box((x - 2, -7, H), (x + 2, -4.6, H + 3.2), 'stone', rng.uniform(0.95, 1.1), skip='b')
                if i % 2 == 0:
                    k.box((x - 2, 4.6, H), (x + 2, 7, H + 3.2), 'stone', rng.uniform(0.9, 1.05), skip='b')
        for s in (-1, 1):      # gateposts either side of the 44-wide opening
            x0, x1 = (s * 22 - 6, s * 22) if s < 0 else (s * 22, s * 22 + 6)
            k.box((x0, -8, 0), (x1, 8, 21), 'stone', 1.0, skip='b')
            k.box((x0 - 0.6, -8.6, 21), (x1 + 0.6, 8.6, 22.2), 'stone', 1.1, skip='b')
            k.pyramid((x0 - 0.3, -8.3, 22.2), (x1 + 0.3, 8.3), 26.5, 'roof_slate', 1.0)
            k.box((s * 22 - 0.5 - (0.3 if s > 0 else 0), -8.9, 9.0), (s * 22 + 0.5 + (0.3 if s < 0 else 0), -8.0, 10.6), 'lamp_glow', 1.0, skip='')
    return k.finish(ao=0.82, ao_h=6.0)


# ------------------------------------------------------------------------------------------------ the castle front

WALL_Y0, WALL_Y1 = 44.0, 74.0     # the curtain wall stands on world y 44..74 (30 thick); the face is at y = 74
WALL_H, TOWER_H = 46.0, 57.0


def cf_damage(k, st, rng, x0, x1, yf, H, mapfn=None, foot_y=None, outfn=None):
    """Crack stage st (1..4) on a south face at Blender y = yf spanning x0..x1 and z 0..H."""
    w = x1 - x0
    n = st * 2 + (1 if w > 30 else 0)
    for i in range(n):
        x = x0 + w * (i + 0.5) / n + rng.uniform(-2.5, 2.5)
        x = clamp(x, x0 + 1.5, x1 - 1.5)
        top = H - rng.uniform(4, 16)
        ln = rng.uniform(10, 14 + 6 * st)
        crack(k, x, top, ln, yf - 0.15, rng, width=0.9 + 0.25 * st, mapfn=mapfn, outfn=outfn, segl=3.4)
    for i in range(st * 2):        # chips knocked out of the face
        x = rng.uniform(x0 + 2, x1 - 2)
        z = rng.uniform(5, H - 4)
        s = rng.uniform(1.2, 2.2 + 0.3 * st)
        q = [(x - s, z - s * 0.4), (x + s * 0.6, z - s * 0.7), (x + s, z + s * 0.3), (x - s * 0.2, z + s * 0.8)]
        if mapfn:
            k.face([mapfn(a, b) for (a, b) in q], 'interior', 1.0, out=outfn(x, z) if outfn else None)
        else:
            k.face([(a, yf - 0.12, b) for (a, b) in q], 'interior', 1.0, out=(0, -1, 0))
    fy = foot_y if foot_y is not None else yf
    for i in range(st * 2):        # stones at the foot
        s = rng.uniform(0.8, 1.6)
        k.obox((rng.uniform(x0 + 1, x1 - 1), fy - rng.uniform(0.5, 4.0), s * 0.55), (s, s * 0.8, s * 0.55), 'stone',
               rng.uniform(0.8, 1.05), yaw=rng.uniform(0, 3), roll=rng.uniform(-0.3, 0.3), skip='b')


def merlons(k, x0, x1, y0, y1, z, rng, gone=(), step=7.0, wm=4.0, h=4.2, col=1.0):
    n = max(1, round((x1 - x0) / step))
    for i in range(n):
        if i in gone:
            # a broken stump
            x = x0 + (x1 - x0) * (i + 0.5) / n
            k.box((x - wm / 2, y0, z), (x + wm / 2 - 1.5, y1, z + 1.2), 'stone', 0.9, skip='b')
            continue
        x = x0 + (x1 - x0) * (i + 0.5) / n
        k.box((x - wm / 2, y0, z), (x + wm / 2, y1, z + h), 'stone', cmul(col, rng.uniform(0.95, 1.1)), skip='b')


def curtain(k, x0, x1, cy, rng, st=0, slits=True, H=WALL_H, ends='we', proud_merlons=False):
    """A length of the curtain wall between x0 and x1 (object space); cy = the prop's centre in world y."""
    ys, yn = -(WALL_Y1 - cy), -(WALL_Y0 - cy)       # Blender y of the south face and of the back
    block_face(k, x0, x1, 0, H, 'stone', rng, 9.0, 4.6, lambda u, z: (u, ys, z), out=(0, -1, 0), grad=0.16)
    block_face(k, x0, x1, 0, H, 'stone', rng, 22.0, 11.5, lambda u, z: (u, yn, z), out=(0, 1, 0), base=0.8)
    k.face([(x0, ys, H), (x1, ys, H), (x1, yn, H), (x0, yn, H)], 'stone', 1.1)
    if 'w' in ends:
        k.face([(x0, yn, 0), (x0, ys, 0), (x0, ys, H), (x0, yn, H)], 'stone', 0.95)
    if 'e' in ends:
        k.face([(x1, ys, 0), (x1, yn, 0), (x1, yn, H), (x1, ys, H)], 'stone', 0.85)
    # parapet towards the city with merlons, a low one behind
    k.box((x0, ys, H), (x1, ys + 2.4, H + 1.8), 'stone', 1.0, skip='b')
    gone = set()
    n = max(1, round((x1 - x0) / 7.0))
    if st:
        while len(gone) < min(n - 1, st + (1 if st >= 3 else 0)):
            gone.add(rng.randrange(n))
    merlons(k, x0, x1, ys, ys + 2.4, H + 1.8, rng, gone, h=5.2 if proud_merlons else 4.2)
    k.box((x0, yn - 1.6, H), (x1, yn, H + 2.4), 'stone', 0.92, skip='b')
    # a string course and a battered plinth
    k.box((x0, ys - 0.5, H - 5.2), (x1, ys, H - 4.0), 'stone', 1.12, skip='bn')
    k.face([(x0, ys - 1.6, 0), (x1, ys - 1.6, 0), (x1, ys, 4.0), (x0, ys, 4.0)], 'stone', 0.92, out=(0, -1, 1))
    if slits:
        ns = max(1, round((x1 - x0) / 24))
        for i in range(ns):
            x = x0 + (x1 - x0) * (i + 0.5) / ns
            k.face([(x - 1.5, ys - 0.1, 19), (x + 1.5, ys - 0.1, 19), (x + 1.5, ys - 0.1, 28), (x - 1.5, ys - 0.1, 28)], 'stone', 1.14)
            k.face([(x - 0.6, ys - 0.2, 20), (x + 0.6, ys - 0.2, 20), (x + 0.6, ys - 0.2, 27), (x - 0.6, ys - 0.2, 27)], 'interior', 0.8)
    if st:
        cf_damage(k, st, rng, x0, x1, ys, H, foot_y=ys - 1.6)
    return ys, yn


def cf_wall(name, st=0, w=45.0):
    rng = random.Random(srand('cf_wall', w))
    k = Mk(name, 180)
    k.rng_d = random.Random(srand('cf_wall_d', st))
    curtain(k, -w / 2, w / 2, 37.0, rng if st == 0 else _seq_rng(rng, st, 'cf_wall'), st)
    return k.finish(ao=0.8, ao_h=9.0)


class _seq_rng:
    """Layout numbers come from the shared rng (same blocks at every stage); damage numbers from its own."""

    def __init__(self, rng, st, key):
        self.lay = rng
        self.d = random.Random(srand(key, 'stage', st))
        self.mode = 0

    def random(self):
        return self.lay.random()

    def uniform(self, a, b):
        return self.d.uniform(a, b)

    def randrange(self, *a):
        return self.d.randrange(*a)

    def choice(self, s):
        return self.d.choice(s)


def cf_tower(name, side, st=0):
    """A gate tower prop, 50 x 80 (centre world y 40): the round tower (r 17, centred 8 px off the prop centre, away
    from the gate, world y 63) and the stub of curtain between it and the gate. side = -1 west, +1 east."""
    lay = random.Random(srand('cf_tower'))
    rng = _seq_rng(lay, st, 'cf_tower') if st else lay
    k = Mk(name, 190)
    cx, cy = -8.0, -(63.0 - 40.0)     # built as the west tower; the east one is its mirror image
    R, H = 17.0, TOWER_H
    seg = 12
    rows = 7

    def colfn(i, j):
        return (0.84 + 0.2 * lay.random()) * (0.86 + 0.14 * (j + 0.5) / rows) * (1.0 if (i + 3) % seg < seg * 0.62 else 0.92)
    k.cyl((cx, cy), R, 0, H - 6, 'stone', 1.0, seg=seg, rows=rows, cap='', colfn=colfn)
    k.cyl((cx, cy), R + 0.9, 0, 3.5, 'stone', 0.92, seg=seg, r1=R, cap='')                      # plinth
    k.cyl((cx, cy), R, H - 6, H - 3.5, 'stone', 1.1, seg=seg, r1=R + 1.6, cap='')                # corbelled out
    k.cyl((cx, cy), R + 1.6, H - 3.5, H, 'stone', 1.02, seg=seg, cap='t', capcol=1.1,
          colfn=lambda i, j: 0.92 + 0.14 * lay.random())
    gone = set()
    if st:
        while len(gone) < st + 1:
            gone.add(rng.randrange(seg))
    for i in range(seg):
        a = TAU * (i + 0.5) / seg
        if i in gone:
            continue
        if i % 2 == 0:
            k.obox((cx + math.cos(a) * (R + 0.4), cy + math.sin(a) * (R + 0.4), H + 2.3), (1.2, 2.6, 2.3), 'stone',
                   0.96 + 0.12 * lay.random(), yaw=a, skip='b')
        else:
            k.obox((cx + math.cos(a) * (R + 0.4), cy + math.sin(a) * (R + 0.4), H + 0.8), (1.2, 3.9, 0.8), 'stone', 1.0, yaw=a,
                   skip='b')
    # the banner: long, red, swallow-tailed, with a gold crown; and a lit window under it
    def on(u, z, proud=0.18):        # u = px along the wall from the tower's south point (+ = east)
        a = -math.pi / 2 + u / R
        return (cx + math.cos(a) * (R + proud), cy + math.sin(a) * (R + proud), z)

    def outv(u, z):
        a = -math.pi / 2 + u / R
        return (math.cos(a), math.sin(a), 0)

    def onf(uz, m, col, proud=0.18):
        um = sum(p[0] for p in uz) / len(uz)
        k.face([on(u, z, proud) for (u, z) in uz], m, col, out=outv(um, 0))
    zb1, zb0 = 42.0, 20.0
    onf([(-5.4, zb1 + 0.9), (5.4, zb1 + 0.9), (5.4, zb1 + 1.7), (-5.4, zb1 + 1.7)], 'beam', 1.0, 0.6)
    for (ua, ub) in ((-4.5, -1.5), (-1.5, 1.5), (1.5, 4.5)):
        onf([(ua, zb0 + 4.5), (ub, zb0 + 4.5), (ub, zb1 + 1), (ua, zb1 + 1)], 'cloth_red', 1.0, 0.3)
    onf([(-4.5, zb0 + 4.5), (-1.5, zb0 + 4.5), (-3.6, zb0)], 'cloth_red', 0.92, 0.3)
    onf([(1.5, zb0 + 4.5), (4.5, zb0 + 4.5), (3.6, zb0)], 'cloth_red', 0.92, 0.3)
    onf([(-1.5, zb0 + 4.5), (1.5, zb0 + 4.5), (0, zb0 + 2.6)], 'cloth_red', 0.85, 0.3)
    for (ua, ub, zt2) in ((-2.6, -1.2, 37.4), (-0.9, 0.9, 38.2), (1.2, 2.6, 37.4)):      # the crown: a band and three points
        onf([(ua, 34.4), (ub, 34.4), ((ua + ub) / 2, zt2)], 'gold', 1.0, 0.42)
    onf([(-2.6, 32.6), (2.6, 32.6), (2.6, 34.6), (-2.6, 34.6)], 'gold', 1.0, 0.42)
    onf([(-2.0, 8.2), (2.0, 8.2), (2.0, 14.5), (0, 16.3), (-2.0, 14.5)], 'stone', 1.15, 0.12)
    onf([(-1.2, 9.0), (1.2, 9.0), (1.2, 14.0), (0, 15.2), (-1.2, 14.0)], 'window_lit', 1.0, 0.24)
    # the stub of curtain from the tower to the gate
    ys, yn = curtain(k, cx + R - 4.0, 25.0, 40.0, lay, 0, slits=False, ends='e')
    if st:
        cf_damage(k, st, rng, -20.0, 4.0, 0, H - 6, mapfn=lambda x, z: on(x - cx, z, 0.15), foot_y=cy - R,
                  outfn=lambda x, z: outv(x - cx, z))
        cf_damage(k, max(1, st - 1), rng, cx + R + 1, 25.0, ys, WALL_H, foot_y=ys - 1.6)
    ob = k.finish(ao=0.8, ao_h=9.0)
    if side > 0:
        nb = mirror_x(ob, name)
        bpy.data.objects.remove(ob)
        nb.name = name
        return nb
    return ob


def arch_pts(hw, zs, zt, n=5):
    """Half-outline of a pointed arch: from the spring (hw, zs) to the point (0, zt)."""
    out = []
    am = math.pi / 2 * 0.72
    for i in range(n + 1):
        a = am * i / n
        out.append((hw * (math.cos(a) - math.cos(am)) / (1 - math.cos(am)), zs + (zt - zs) * math.sin(a) / math.sin(am)))
    return out


def cf_gate(name, st=0):
    """The gatehouse, 26 x 74: pointed arch, oak doors, the portcullis down in front, a stone hood, prouder
    merlons, a torch either side."""
    lay = random.Random(srand('cf_gate'))
    rng = _seq_rng(lay, st, 'cf_gate') if st else lay
    k = Mk(name, 200)
    w = 26.0
    H = WALL_H + 5.0
    ys, yn = curtain(k, -w / 2, w / 2, 37.0, rng, st, slits=False, H=H, proud_merlons=True)
    hw, zs, zt = 8.5, 17.0, 29.0
    half = arch_pts(hw, zs, zt)
    outline = [(-hw, 0)] + [(-x, z) for (x, z) in half] + [(x, z) for (x, z) in reversed(half[:-1])] + [(hw, 0)]
    y = ys - 0.25
    k.face([(x, y, z) for (x, z) in outline], 'interior', 0.9, out=(0, -1, 0))
    # oak double doors, set back in the dark
    dh = arch_pts(hw - 1.0, zs - 0.5, zt - 1.6)
    for s in (-1, 1):
        pts = [(s * 0.15, 0), (s * (hw - 1.0), 0)] + [(s * x, z) for (x, z) in dh]
        nplank = 3
        k.face([(px, y - 0.1, pz) for (px, pz) in pts], 'wood', 0.8 if s < 0 else 0.9, out=(0, -1, 0))
        for zz in (6.0, 14.0):
            k.face([(s * 0.2, y - 0.2, zz), (s * (hw - 1.1), y - 0.2, zz), (s * (hw - 1.1), y - 0.2, zz + 1.2), (s * 0.2, y - 0.2, zz + 1.2)],
                   'metal', 0.6, out=(0, -1, 0))
    # the portcullis
    drop = 0.0
    yp = ys - 0.75
    for i in range(6):
        x = -hw + 1.2 + (2 * hw - 2.4) * i / 5
        top = zs + (zt - zs) * (1 - abs(x) / hw) ** 0.8 - 0.8
        lean = (rng.uniform(-0.8, 0.8) if st >= 3 else 0.0)
        k.face([(x - 0.45, yp, 1.2), (x + 0.45, yp, 1.2), (x + 0.45 + lean, yp, top), (x - 0.45 + lean, yp, top)], 'metal', 1.0,
               out=(0, -1, 0))
        k.face([(x - 0.45, yp, 1.2), (x + 0.45, yp, 1.2), (x, yp, 0.0)], 'metal', 1.45, out=(0, -1, 0))
    for zz in (5.0, 10.0, 15.0, 20.0):
        xw = hw * 0.98 if zz < zs else hw * (1 - (zz - zs) / (zt - zs)) ** 0.9
        k.face([(-xw, yp - 0.06, zz), (xw, yp - 0.06, zz), (xw, yp - 0.06, zz + 0.9), (-xw, yp - 0.06, zz + 0.9)], 'metal', 1.25,
               out=(0, -1, 0))
    # the stone hood: jambs and voussoirs standing proud
    for s in (-1, 1):
        k.box((s * hw - (0 if s > 0 else 2.0), ys - 1.6, 0), (s * hw + (2.0 if s > 0 else 0), ys, zs), 'stone', 1.08, skip='bn')
        hi = arch_pts(hw, zs, zt)
        ho = arch_pts(hw + 2.0, zs, zt + 2.6)
        for i in range(len(hi) - 1):
            c = 1.14 if i % 2 else 1.0
            k.face([(s * hi[i][0], ys - 1.6, hi[i][1]), (s * hi[i + 1][0], ys - 1.6, hi[i + 1][1]),
                    (s * ho[i + 1][0], ys - 1.6, ho[i + 1][1]), (s * ho[i][0], ys - 1.6, ho[i][1])], 'stone', c, out=(0, -1, 0))
            k.face([(s * ho[i][0], ys - 1.6, ho[i][1]), (s * ho[i + 1][0], ys - 1.6, ho[i + 1][1]),
                    (s * ho[i + 1][0], ys, ho[i + 1][1]), (s * ho[i][0], ys, ho[i][1])], 'stone', c * 1.05, out=(s * 0.5, 0, 1))
    k.box((-hw - 2.6, ys - 2.2, zt + 3.4), (hw + 2.6, ys, zt + 5.0), 'stone', 1.12, skip='n')
    k.face([(-3, ys - 0.15, zt + 6.5), (3, ys - 0.15, zt + 6.5), (3, ys - 0.15, zt + 10), (0, ys - 0.15, zt + 12.5), (-3, ys - 0.15, zt + 10)],
           'cloth_red', 1.0, out=(0, -1, 0))
    k.face([(-1.5, ys - 0.25, zt + 8.0), (1.5, ys - 0.25, zt + 8.0), (1.5, ys - 0.25, zt + 9.0), (1.9, ys - 0.25, zt + 10.6),
            (0.8, ys - 0.25, zt + 9.7), (0, ys - 0.25, zt + 11.0), (-0.8, ys - 0.25, zt + 9.7), (-1.9, ys - 0.25, zt + 10.6),
            (-1.5, ys - 0.25, zt + 9.0)], 'gold', 1.0, out=(0, -1, 0))
    # torches
    for s in (-1, 1):
        x = s * 11.6
        k.box((x - 0.35, ys - 1.9, 18.0), (x + 0.35, ys, 18.7), 'metal', 0.8, skip='n')
        k.box((x - 0.45, ys - 2.4, 18.0), (x + 0.45, ys - 1.5, 21.2), 'wood', 0.8, skip='b')
        k.gem((x, ys - 1.95, 22.4), 1.05, 'lamp_glow', 1.0, 1.5)
    return k.finish(ao=0.8, ao_h=9.0)


def cf_tear(name, side):
    """The torn end of the standing wall beside a breach. `l` stands on the west edge of the gap (the wall carries
    on to the west of it), `r` on the east edge. Origin: the gap's edge on the wall's centre line (world y 59)."""
    rng = random.Random(srand('cf_tear'))
    k = Mk(name, 210)
    ys, yn = -15.0, 15.0
    steps = [(0.0, 46.0), (1.8, 39.0), (3.4, 31.0), (4.2, 24.0), (6.0, 15.0), (7.4, 7.5), (9.5, 2.5)]
    x_prev = -0.6
    for i, (x, h) in enumerate(steps):
        x1 = x + (steps[i + 1][0] - x if i + 1 < len(steps) else 2.2)
        c = rng.uniform(0.82, 1.02)
        k.box((x_prev if i == 0 else x, ys + rng.uniform(0, 0.8), 0), (x1, yn - rng.uniform(0, 0.8), h), 'stone', c,
              skip='b' + ('w' if i == 0 else ''), cols={'e': cmul(c, 0.78), 't': cmul(c, 0.9)})
    for _ in range(5):
        s = rng.uniform(1.0, 1.8)
        k.obox((rng.uniform(4, 12), rng.uniform(ys, yn), s * 0.55), (s, s * 0.8, s * 0.55), 'stone', rng.uniform(0.8, 1.05),
               yaw=rng.uniform(0, 3), skip='b')
    ob = k.finish(ao=0.8, ao_h=9.0)
    if side == 'r':
        nb = mirror_x(ob, name)
        bpy.data.objects.remove(ob)
        nb.name = name
        return nb
    return ob


def cf_breach(name, kind, w, cy, side=-1):
    """What lies in a breached section: a low fan of broken stone spilling 30 px south of the foot and banked along
    the sides of the passage, beams, and for the gate the split doors and the twisted portcullis. The middle stays
    low (the boss walks in over it)."""
    rng = random.Random(srand('breach', kind, w))
    k = Mk(name, 220)
    ys, yn = -(WALL_Y1 - cy), -(WALL_Y0 - cy)
    hw = w / 2
    n = int(w * 1.7)
    for i in range(n):
        x = rng.uniform(-hw - 1, hw + 1)
        edge = abs(x) / hw                         # 0 in the middle of the passage, 1 at its sides
        t = rng.random()
        if t < 0.55:                               # the fan in front
            y = ys - rng.uniform(0, 30) * (1 - 0.35 * rng.random())
            hmax = 1.2 + 2.2 * edge ** 2 + 1.5 * max(0, 1 - abs(y - ys) / 10)
        else:                                      # along the passage, banked at the sides
            y = rng.uniform(ys, yn + 8)
            x = (hw - rng.uniform(0, 7) ** 1.0 * (0.5 + 0.5 * rng.random())) * rng.choice([-1, 1]) if rng.random() < 0.75 else x
            edge = abs(x) / hw
            hmax = 1.0 + 5.0 * edge ** 3
        s = rng.uniform(0.8, 2.0)
        hh = min(hmax, s * 1.3) * rng.uniform(0.5, 1.0)
        k.obox((x, y, hh * 0.5), (s, s * rng.uniform(0.7, 0.95), hh * 0.5 + 0.05), 'stone', rng.uniform(0.72, 1.08),
               yaw=rng.uniform(0, TAU), roll=rng.uniform(-0.25, 0.25), skip='b')
    for i in range(max(2, int(w / 14))):
        k.obox((rng.uniform(-hw + 4, hw - 4), ys - rng.uniform(-6, 16), 1.3), (rng.uniform(3.5, 6.0), 0.5, 0.45),
               'beam' if i % 2 else 'wood', 1.05, yaw=rng.uniform(0, TAU), pitch=rng.uniform(-0.12, 0.12), skip='b')
    # dusty footings where the wall stood
    x = -hw
    while x < hw:
        ln = rng.uniform(4, 8)
        if abs(x + ln / 2) > hw * 0.45 or rng.random() < 0.4:
            k.box((x, ys + 0.5, 0), (min(hw, x + ln), ys + 3.0, rng.uniform(0.4, 1.0) + 2.0 * (abs(x + ln / 2) / hw) ** 3), 'stone_dark',
                  rng.uniform(0.9, 1.1), skip='b')
        x += ln
    if kind == 'tower':
        # the stump of the round tower: a broken ring
        cx, cyy = -8.0 * (1 if side < 0 else -1), -(63.0 - cy)
        for i in range(12):
            if rng.random() < 0.3:
                continue
            a = TAU * (i + 0.5) / 12
            h = rng.uniform(1.0, 3.2) * (0.6 + 0.4 * abs(math.cos(a)))
            k.obox((cx + math.cos(a) * 15.6, cyy + math.sin(a) * 15.6, h / 2), (1.4, 4.2, h / 2), 'stone', rng.uniform(0.82, 1.05),
                   yaw=a, skip='b')
        k.obox((cx + 3, cyy - 22, 0.25), (2.6, 5.0, 0.2), 'cloth_red', 0.9, yaw=0.5, skip='b')        # the banner, in the dust
    if kind == 'gate':
        for i in range(6):                         # split door planks lying flat
            k.obox((rng.uniform(-8, 8), ys - rng.uniform(2, 20), 0.5 + 0.1 * i), (rng.uniform(4.5, 7.5), 1.1, 0.25), 'wood',
                   rng.choice([0.8, 0.95]), yaw=math.pi / 2 + rng.uniform(-0.6, 0.6), skip='b')
        k.at((1.5, ys - 12, 1.35), 0.35, 0.05, 0.08)   # the portcullis, twisted across them
        for i in range(6):
            x = -7 + 14 * i / 5
            k.box((x - 0.4, -9 + 0.5 * math.sin(i * 1.3), -0.2), (x + 0.4, 9 + 0.8 * math.cos(i), 0.25), 'metal', 1.0, skip='b')
        for j in range(4):
            y = -7 + 14 * j / 3
            k.box((-7.6, y - 0.4, 0.0), (7.6, y + 0.4, 0.4), 'metal', 1.25, skip='b')
        k.pop()
    return k.finish(ao=0.84, ao_h=3.0)


def castle_backdrop(name):
    """The castle beyond the wall, for the view north of y = 0 (the boss walks off that way). Origin: world (160, 0);
    everything lies north of it (Blender +Y 26..110)."""
    rng = random.Random(srand('backdrop'))
    k = Mk(name, 230)
    # the inner curtain
    y0, y1, H = 58.0, 70.0, 62.0
    block_face(k, -175, 175, 0, H, 'stone', rng, 22.0, 7.0, lambda u, z: (u, y0, z), out=(0, -1, 0), grad=0.2, base=0.92)
    k.face([(-175, y0, H), (175, y0, H), (175, y1, H), (-175, y1, H)], 'stone', 1.05)
    merlons(k, -175, 175, y0, y0 + 3.0, H, rng, step=11.0, wm=6.5, h=5.5, col=0.95)
    # the keep
    kx0, kx1, ky0, ky1, KH = -42.0, 42.0, 78.0, 128.0, 112.0
    block_face(k, kx0, kx1, 0, KH, 'stone', rng, 21.0, 8.0, lambda u, z: (u, ky0, z), out=(0, -1, 0), grad=0.2)
    k.face([(kx0, ky1, 0), (kx0, ky0, 0), (kx0, ky0, KH), (kx0, ky1, KH)], 'stone', 0.95)
    k.face([(kx1, ky0, 0), (kx1, ky1, 0), (kx1, ky1, KH), (kx1, ky0, KH)], 'stone', 0.8)
    k.face([(kx0, ky0, KH), (kx1, ky0, KH), (kx1, ky1, KH), (kx0, ky1, KH)], 'stone', 1.05)
    merlons(k, kx0, kx1, ky0, ky0 + 3.5, KH, rng, step=10.5, wm=6.0, h=6.0)
    k.pyramid((kx0 + 8, ky0 + 8, KH), (kx1 - 8, ky1 - 8), KH + 34, 'roof_slate', 1.0)
    k.gem((0, (ky0 + ky1) / 2, KH + 36), 2.2, 'gold', 1.0, 1.5)
    for (x, z, lit) in ((-22, 78, True), (0, 82, False), (22, 78, True), (-12, 96, False), (12, 96, True)):
        k.face([(x - 3, ky0 - 0.2, z), (x + 3, ky0 - 0.2, z), (x + 3, ky0 - 0.2, z + 9), (x, ky0 - 0.2, z + 12.5), (x - 3, ky0 - 0.2, z + 9)],
               'window_lit' if lit else 'glass', 1.0, out=(0, -1, 0))
    # two great round towers with slate caps, and banners
    for s in (-1, 1):
        cx, cyy, R, TH = s * 96.0, 80.0, 19.0, 92.0
        k.cyl((cx, cyy), R, 0, TH, 'stone', 1.0, seg=12, rows=8, cap='',
              colfn=lambda i, j: (0.86 + 0.18 * rng.random()) * (0.84 + 0.16 * j / 8))
        k.cyl((cx, cyy), R, TH, TH + 4, 'stone', 1.08, seg=12, r1=R + 2.5, cap='')
        k.cone((cx, cyy), R + 3.2, TH + 4, TH + 44, 'roof_slate', 1.0, seg=12, colfn=lambda i, j: 0.88 + 0.2 * rng.random())
        k.box((cx - 0.4, cyy - 0.4, TH + 44), (cx + 0.4, cyy + 0.4, TH + 56), 'beam', 1.0, skip='b')
        k.face([(cx + 0.4, cyy, TH + 55.5), (cx + 13, cyy + 1.5, TH + 53), (cx + 0.4, cyy, TH + 48.5)], 'cloth_red', 1.0, out=(0, -1, 0))
        k.face([(cx - 2.5, cyy - R - 0.2, 66), (cx + 2.5, cyy - R - 0.2, 66), (cx + 2.5, cyy - R - 0.2, 75), (cx, cyy - R - 0.2, 78),
                (cx - 2.5, cyy - R - 0.2, 75)], 'window_lit', 1.0, out=(0, -1, 0))
    # two slimmer turrets behind
    for s in (-1, 1):
        cx, cyy = s * 150.0, 96.0
        k.cyl((cx, cyy), 12, 0, 80, 'stone', 0.94, seg=10, rows=5, cap='', colfn=lambda i, j: 0.88 + 0.16 * rng.random())
        k.cone((cx, cyy), 14.5, 80, 110, 'roof_slate', 0.95, seg=10, colfn=lambda i, j: 0.88 + 0.2 * rng.random())
    return k.finish(ao=0.78, ao_h=30.0)


# ------------------------------------------------------------------------------------------------ the set

BUDGET = [
    ('city_house', 900), ('city_shop', 900), ('city_pub', 900), ('city_inn', 900), ('city_chapel', 900),
    ('cf_tower', 1500), ('cf_gate', 1500), ('cf_wall', 1500), ('cf_tear', 400),
    ('city_tent', 300), ('city_stall', 300), ('city_lamp', 80), ('city_rubble', 100), ('city_fountain', 300),
    ('city_canal_fill', 90), ('city_canal', 900), ('city_bridge', 400), ('city_wall_side', 400),
    ('city_south', 1200), ('city_castle_backdrop', 1600), ('city_drain', 80), ('city_straw', 80), ('city_puddle', 80),
]


def budget_for(name):
    if '__ruin' in name or '__down' in name:
        return 450 if not name.startswith('city_tent') and not name.startswith('city_stall') else 300
    if '__rubble' in name:
        return 1500
    for key, b in BUDGET:
        if name.startswith(key):
            return b
    return 900


def build_all(only=None):
    out = []

    def add(name, fn, *a, **kw):
        if only and not any(name.startswith(o) for o in only):
            return
        out.append(fn(name, *a, **kw))

    st_name = lambda base, st: base if st == 0 else '%s__stage%d' % (base, st)
    # buildings: <kind>_<size>_<look>[__stageN]; size n = narrow (nominal 24 wide), w = wide (42)
    for size in ('n', 'w'):
        for look in (1, 2, 3):
            for st in (0, 1, 2):
                add(st_name('city_house_%s_%d' % (size, look), st), building, 'city_house', size, look, st)
        for look in (1, 2, 3, 4):
            for st in (0, 1):
                add(st_name('city_shop_%s_%d' % (size, look), st), building, 'city_shop', size, look, st)
        add('city_shop_%s__stage2' % size, building, 'city_shop', size, 1, 2)      # the awning is gone: one for all four
        for st in (0, 1, 2):
            add(st_name('city_pub_%s' % size, st), building, 'city_pub', size, 1, st)
        add('city_shop_%s__down' % size, wreck, 'city_shop', size)
        add('city_pub_%s__down' % size, wreck, 'city_pub', size)
        add('city_house_%s__ruin' % size, ruin, size)
    for st in (0, 1, 2):
        add(st_name('city_inn', st), building, 'city_inn', 'big', 1, st)
        add(st_name('city_chapel', st), building, 'city_chapel', 'big', 1, st)
    add('city_inn__down', wreck, 'city_inn', 'big')
    if not only or any('city_inn__ruin'.startswith(o) or o.startswith('city_inn__ruin') for o in only):
        for alt in (0, 1):
            a = interior_inn('city_inn__ruin_%d' % (alt * 2 + 1), alt)
            out.append(a)
            out.append(mirror_x(a, 'city_inn__ruin_%d' % (alt * 2 + 2)))
    if not only or any('city_chapel__ruin'.startswith(o) or o.startswith('city_chapel__ruin') for o in only):
        for alt in (0, 1):
            a = interior_chapel('city_chapel__ruin_%d' % (alt * 2 + 1), alt)
            out.append(a)
            out.append(mirror_x(a, 'city_chapel__ruin_%d' % (alt * 2 + 2)))
    # market and street
    for st in (0, 1, 2):
        add(st_name('city_fountain', st), fountain, st)
    add('city_fountain__ruin', fountain_ruin)
    for v in range(4):
        add('city_tent_%d' % (v + 1), tent, v)
        add('city_tent_%d__down' % (v + 1), tent_down, v)
    add('city_stall', stall)
    for v in range(3):
        add('city_stall__down_%d' % (v + 1), stall_down, v)
    add('city_lamp', lamp)
    for v in range(4):
        add('city_rubble_%d' % (v + 1), rubble, v)
    for v in range(4):
        add('city_rubble_big_%d' % (v + 1), rubble, v, True)
    add('city_drain', decal_drain)
    add('city_straw', decal_straw)
    add('city_puddle', decal_puddle)
    # canals
    add('city_canal', canal)
    add('city_canal_water', canal_water)
    for v in range(3):
        add('city_canal_fill_%d' % (v + 1), canal_fill, v)
    add('city_bridge', bridge)
    # walls
    if not only or any(o.startswith('city_wall_side') or 'city_wall_side'.startswith(o) for o in only):
        for arch in (False, True):
            nm = 'city_wall_side_w' + ('_arch' if arch else '')
            a = side_wall(nm, arch)
            out.append(a)
            out.append(mirror_x(a, nm.replace('side_w', 'side_e')))
    add('city_south_ruin', south_wall, True)
    add('city_south_gate', south_wall, False)
    # the castle front
    for st in range(5):
        add(st_name('cf_wall', st), cf_wall, st)
        add(st_name('cf_tower_1', st), cf_tower, -1, st)
        add(st_name('cf_tower_2', st), cf_tower, 1, st)
        add(st_name('cf_gate', st), cf_gate, st)
    add('cf_wall__rubble', cf_breach, 'wall', 45.0, 37.0)
    add('cf_tower_1__rubble', cf_breach, 'tower', 50.0, 40.0, -1)
    add('cf_tower_2__rubble', cf_breach, 'tower', 50.0, 40.0, 1)
    add('cf_gate__rubble', cf_breach, 'gate', 26.0, 37.0)
    add('cf_tear_l', cf_tear, 'l')
    add('cf_tear_r', cf_tear, 'r')
    add('city_castle_backdrop', castle_backdrop)
    return out


def bounds(o):
    xs = [v.co.x for v in o.data.vertices]
    ys = [v.co.y for v in o.data.vertices]
    zs = [v.co.z for v in o.data.vertices]
    return min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)


def report(objs):
    total = 0
    over = []
    for o in objs:
        b = bounds(o)
        t = C.tri_count(o)
        total += t
        lim = budget_for(o.name)
        if t > lim:
            over.append((o.name, t, lim))
        print('ASSET %-28s tris=%5d  x %.1f..%.1f  y %.1f..%.1f  z %.1f..%.1f  mats=%s' % (
            o.name, t, b[0], b[1], b[2], b[3], b[4], b[5], ','.join(m.name for m in o.data.materials)))
    print('TOTAL objects=%d tris=%d' % (len(objs), total))
    for name, t, lim in over:
        print('OVER BUDGET %s %d > %d' % (name, t, lim))


def main():
    C.reset_scene()
    objs = build_all()
    path = os.path.join(C.ASSETS, 'env_city.glb')
    C.export_glb(path, objs)
    report(objs)
    print('WROTE', path, os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    main()
