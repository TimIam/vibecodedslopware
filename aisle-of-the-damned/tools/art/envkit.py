"""Modeling toolkit for the Aisle of the Damned environment art (tools/art/environment.py).

Everything is built with bmesh into one mesh per model. Color is painted per vertex (a hand-painted look:
a vertical gradient per part, lighter warm tops, darker cool undersides, a little per-face variation), so a
model needs one material and no textures. Glowing parts (windows, flames, lanterns) use small named emissive
materials. Blender is Z up and models face -Y, which the glTF export turns into Y up, facing +Z.
"""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, Euler, noise


def srgb(h):
    """'#rrggbb' or (r, g, b) in 0..1 -> sRGB tuple."""
    if isinstance(h, str):
        h = h.lstrip('#')
        return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(h)


def lin(c):
    return tuple(((v / 12.92) if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c)


def mix(a, b, t):
    a, b = srgb(a), srgb(b)
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def lighten(c, k):
    c = srgb(c)
    return tuple(max(0.0, min(1.0, v * k)) for v in c)


# emissive materials: name -> (color, strength)
GLOWS = {
    'glow_warm': ('#ffc46a', 2.6),      # windows, lanterns
    'glow_fire': ('#ff8a2a', 4.0),      # flames, forge, embers
    'glow_cyan': ('#6af0ff', 3.0),      # fae lanterns, portals
    'glow_green': ('#8dff7a', 2.6),     # fungus
    'glow_violet': ('#c08aff', 2.6),    # spores, shadow lamps
    'glow_white': ('#f4f8ff', 3.0),     # lot lamps, megastore
    'glow_red': ('#ff4a3a', 3.0),       # Vane signs
    'glow_ice': ('#a8e4ff', 1.6),       # ice
}
_mats = {}


def material(name):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    if name in ('env', 'env_ds'):
        b.inputs['Roughness'].default_value = 0.88
        b.inputs['Metallic'].default_value = 0.0
        vc = m.node_tree.nodes.new('ShaderNodeVertexColor')
        vc.layer_name = 'Col'
        m.node_tree.links.new(vc.outputs['Color'], b.inputs['Base Color'])
        m.use_backface_culling = name == 'env'
    elif name == 'water':
        b.inputs['Base Color'].default_value = (0.10, 0.32, 0.42, 1)
        b.inputs['Roughness'].default_value = 0.15
    else:
        c, s = GLOWS[name]
        c = lin(srgb(c))
        b.inputs['Base Color'].default_value = (*c, 1)
        b.inputs['Emission Color'].default_value = (*c, 1)
        b.inputs['Emission Strength'].default_value = s
        b.inputs['Roughness'].default_value = 0.6
    _mats[name] = m
    return m


class Model:
    """One mesh being built. All coordinates are Blender space (Z up, front is -Y)."""

    def __init__(self, name, seed=1):
        self.name = name
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new('Col')
        self.mats = ['env']
        self.stack = [Matrix.Identity(4)]
        self.rnd = random.Random(hash(name) % 100000 + seed)
        self.empties = []
        self.jit = 0.05

    # ---- transform stack
    def push(self, loc=(0, 0, 0), rz=0.0, scale=1.0, rot=None):
        m = Matrix.Translation(loc)
        if rot:
            m = m @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
        elif rz:
            m = m @ Matrix.Rotation(math.radians(rz), 4, 'Z')
        if scale != 1.0:
            s = scale if isinstance(scale, (tuple, list)) else (scale, scale, scale)
            m = m @ Matrix.Diagonal((*s, 1))
        self.stack.append(self.stack[-1] @ m)
        return self

    def pop(self):
        self.stack.pop()

    def at(self, *a, **k):
        model = self

        class _Ctx:
            def __enter__(s):
                model.push(*a, **k)

            def __exit__(s, *e):
                model.pop()
        return _Ctx()

    # ---- painting
    def _mat_index(self, mat):
        mat = mat or 'env'
        if mat not in self.mats:
            self.mats.append(mat)
        return self.mats.index(mat)

    def _paint(self, verts, color, mat=None, grad=(0.78, 1.08), jit=None, smooth=False, top=None, ao=0.0):
        """Color the faces touching verts. grad: brightness at the part's bottom and top. top: optional second
        color blended in toward the top of the part. ao: extra darkening near world z = 0."""
        faces = set(f for v in verts for f in v.link_faces)
        zs = [v.co.z for v in verts]
        z0, z1 = min(zs), max(zs)
        span = max(1e-6, z1 - z0)
        base = srgb(color)
        topc = srgb(top) if top is not None else None
        jit = self.jit if jit is None else jit
        mi = self._mat_index(mat)
        for f in faces:
            f.normal_update()
            f.material_index = mi
            f.smooth = smooth
            j = 1 + (self.rnd.random() * 2 - 1) * jit
            nz = f.normal.z
            for l in f.loops:
                t = (l.vert.co.z - z0) / span
                k = (grad[0] + (grad[1] - grad[0]) * t) * (1 + 0.10 * nz) * j
                if ao:
                    k *= 1 - ao * max(0.0, 1 - l.vert.co.z / 0.9)
                c = base if topc is None else tuple(base[i] + (topc[i] - base[i]) * t for i in range(3))
                w = 0.05 * nz
                c = (c[0] * k * (1 + w), c[1] * k, c[2] * k * (1 - w))
                l[self.col] = (*lin(tuple(max(0.0, min(1.0, v)) for v in c)), 1.0)
        return faces

    def _xf(self, verts, m):
        M = self.stack[-1] @ m
        for v in verts:
            v.co = M @ v.co

    @staticmethod
    def _rot(rot):
        return Euler([math.radians(a) for a in rot]).to_matrix().to_4x4() if rot else Matrix.Identity(4)

    # ---- primitives
    def box(self, size, loc, color, rot=None, taper=1.0, **kw):
        r = bmesh.ops.create_cube(self.bm, size=1.0)
        vs = r['verts']
        for v in vs:
            v.co.x *= size[0]; v.co.y *= size[1]; v.co.z *= size[2]
            if taper != 1.0 and v.co.z > 0:
                t = taper if isinstance(taper, (tuple, list)) else (taper, taper)
                v.co.x *= t[0]; v.co.y *= t[1]
        self._xf(vs, Matrix.Translation(loc) @ self._rot(rot))
        self._paint(vs, color, **kw)
        return vs

    def cyl(self, r, h, loc, color, r2=None, seg=8, rot=None, caps=True, **kw):
        res = bmesh.ops.create_cone(self.bm, cap_ends=caps, cap_tris=False, segments=seg,
                                    radius1=r, radius2=r if r2 is None else r2, depth=h)
        vs = res['verts']
        self._xf(vs, Matrix.Translation(loc) @ self._rot(rot))
        self._paint(vs, color, **kw)
        return vs

    def cone(self, r, h, loc, color, seg=8, rot=None, **kw):
        res = bmesh.ops.create_cone(self.bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=0.0, depth=h)
        vs = res['verts']
        self._xf(vs, Matrix.Translation(loc) @ self._rot(rot))
        self._paint(vs, color, **kw)
        return vs

    def blob(self, r, loc, color, scale=(1, 1, 1), sub=2, amp=0.16, freq=0.9, seed=None, flat=None, rot=None, **kw):
        """A lumpy icosphere: canopies, rocks, mounds. flat: clamp everything below this local z (a flat base)."""
        res = bmesh.ops.create_icosphere(self.bm, subdivisions=sub, radius=1.0)
        vs = res['verts']
        seed = self.rnd.random() * 100 if seed is None else seed
        off = Vector((seed, seed * 1.7, seed * 0.3))
        for v in vs:
            d = v.co.normalized()
            n = noise.noise(d * freq * 2.0 + off)
            v.co = d * (1 + n * amp * 2.0)
            v.co.x *= r * scale[0]; v.co.y *= r * scale[1]; v.co.z *= r * scale[2]
            if flat is not None and v.co.z < flat:
                v.co.z = flat
        self._xf(vs, Matrix.Translation(loc) @ self._rot(rot))
        self._paint(vs, color, **kw)
        return vs

    def poly(self, pts, color, **kw):
        vs = [self.bm.verts.new(self.stack[-1] @ Vector(p)) for p in pts]
        self.bm.faces.new(vs)
        self._paint(vs, color, **kw)
        return vs

    def mesh(self, pts, faces, color, **kw):
        vs = [self.bm.verts.new(self.stack[-1] @ Vector(p)) for p in pts]
        for f in faces:
            self.bm.faces.new([vs[i] for i in f])
        self._paint(vs, color, **kw)
        return vs

    def disc(self, r, loc, color, seg=12, **kw):
        res = bmesh.ops.create_circle(self.bm, cap_ends=True, segments=seg, radius=r)
        vs = res['verts']
        for f in set(f for v in vs for f in v.link_faces):
            f.normal_update()
            if f.normal.z < 0:
                f.normal_flip()
        self._xf(vs, Matrix.Translation(loc))
        self._paint(vs, color, **kw)
        return vs

    def gable(self, w, d, h, loc, color, over=0.35, rows=3, cols=5, thick=0.14, axis='x', color2=None, **kw):
        """A gable roof whose ridge runs along x (or y): w along the ridge, d across, h ridge height above loc.
        The slopes are split into tiles so the per-face variation reads as shingles."""
        m = Matrix.Translation(loc)
        if axis == 'y':
            m = m @ Matrix.Rotation(math.radians(90), 4, 'Z')
        self.stack.append(self.stack[-1] @ m)
        hw, hd = w / 2 + over, d / 2 + over
        zo = -h * over / (d / 2)            # eaves hang below the wall top
        for side in (-1, 1):
            for i in range(rows):
                for j in range(cols):
                    t0, t1 = i / rows, (i + 1) / rows
                    x0, x1 = -hw + 2 * hw * j / cols, -hw + 2 * hw * (j + 1) / cols
                    lift = 0.035 * (rows - i)
                    def P(x, t, up=0.0):
                        return (x, side * hd * (1 - t), zo + (h - zo) * t + up)
                    c = color if (color2 is None or (i + j) % 2 == 0) else color2
                    self.poly([P(x0, t0, lift), P(x1, t0, lift), P(x1, t1, lift * 0.4), P(x0, t1, lift * 0.4)][::-side],
                              c, grad=(0.9 - 0.06 * (rows - i), 1.06), **kw)
            # underside
            self.poly([(-hw, side * hd, zo - thick), (hw, side * hd, zo - thick), (hw, 0, h - thick), (-hw, 0, h - thick)][::side],
                      lighten(color, 0.55), jit=0.0)
            # fascia
            self.poly([(-hw, side * hd, zo - thick), (-hw, side * hd, zo + 0.035 * rows), (hw, side * hd, zo + 0.035 * rows), (hw, side * hd, zo - thick)][::side],
                      lighten(color, 0.7), jit=0.0)
        for sx in (-1, 1):                  # gable ends of the roof slab
            x = sx * hw
            self.poly([(x, -hd, zo - thick), (x, -hd, zo + 0.03), (x, 0, h + 0.03), (x, 0, h - thick)][::-sx], lighten(color, 0.72), jit=0.0)
            self.poly([(x, hd, zo - thick), (x, 0, h - thick), (x, 0, h + 0.03), (x, hd, zo + 0.03)][::-sx], lighten(color, 0.72), jit=0.0)
        # ridge cap
        self.box((w + over * 2 + 0.06, 0.22, 0.14), (0, 0, h + 0.05), lighten(color, 0.8), jit=0.02)
        self.stack.pop()

    def gable_wall(self, d, h, x, color, base_z, **kw):
        """Triangular wall infill under a gable roof at +-x (ridge along x)."""
        for sx in (-1, 1):
            self.poly([(sx * x, -d / 2, base_z), (sx * x, d / 2, base_z), (sx * x, 0, base_z + h)][::sx], color, grad=(0.95, 1.05), **kw)

    def pyramid(self, w, d, h, loc, color, over=0.3, **kw):
        hw, hd = w / 2 + over, d / 2 + over
        x, y, z = loc
        zo = -0.12
        base = [(x - hw, y - hd, z + zo), (x + hw, y - hd, z + zo), (x + hw, y + hd, z + zo), (x - hw, y + hd, z + zo)]
        apex = (x, y, z + h)
        for i in range(4):
            a, b = base[i], base[(i + 1) % 4]
            # two tiers per side for a shingled read
            ma = tuple(a[k] + (apex[k] - a[k]) * 0.5 for k in range(3))
            mb = tuple(b[k] + (apex[k] - b[k]) * 0.5 for k in range(3))
            self.poly([a, b, mb, ma], color, grad=(0.82, 1.0), **kw)
            self.poly([ma, mb, apex], color, grad=(0.95, 1.1), **kw)
        self.poly(base[::-1], lighten(color, 0.55), jit=0)

    def empty(self, name, loc):
        self.empties.append((name, tuple(self.stack[-1] @ Vector(loc))))

    # ---- finish
    def to_object(self):
        me = bpy.data.meshes.new(self.name)
        self.bm.normal_update()
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(material(m))
        me.color_attributes.active_color = me.color_attributes['Col']
        me.color_attributes.render_color_index = 0
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        for n, loc in self.empties:
            e = bpy.data.objects.new(n, None)
            e.location = loc
            e.parent = ob
            bpy.context.scene.collection.objects.link(e)
        return ob


def clear_scene():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for me in list(bpy.data.meshes):
        if me.users == 0:
            bpy.data.meshes.remove(me)


def export_glb(path, objects=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in (objects or bpy.data.objects):
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_vertex_color='ACTIVE',
                              export_all_vertex_colors=False, export_apply=False, export_yup=True,
                              export_materials='EXPORT', export_animations=False)
