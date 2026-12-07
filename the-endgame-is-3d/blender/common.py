# Shared Blender helpers for The Endgame is 3D asset scripts.
#
# Units: 1 Blender metre = 1 world pixel. +X forward, +Z up (the glTF exporter turns that into three's +Y up, and
# Blender -Y becomes three +Z, so a world point (x, y) sits at Blender (x, -y, 0)).
#
# Colour convention: every mesh carries a colour attribute "Color" (exported as COLOR_0) holding near-white shading and
# hue variation, and each material's Principled Base Color is a plain value (exported as baseColorFactor). three.js
# multiplies the two, so the engine can swap in toon materials and still tint by role.

import bpy
import bmesh
import math
import os
import random
from mathutils import Vector, Matrix, noise

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)                      # the-endgame-is-3d/
ASSETS = os.path.join(ROOT, 'assets')

TAU = math.pi * 2


# ------------------------------------------------------------------------------------------------ the 2D game's hash

def _imul(a, b):
    return ((a & 0xFFFFFFFF) * (b & 0xFFFFFFFF)) & 0xFFFFFFFF


def _i32(v):
    v &= 0xFFFFFFFF
    return v - 0x100000000 if v & 0x80000000 else v


def _toint(v):
    # JS `v | 0` for the small numbers the game feeds in
    return _i32(int(math.trunc(v)))


def hash2(x, y):
    """Port of hash() in the-endgame-is-me/js/art.js (same numbers out)."""
    h = _i32(_imul(_toint(x), 374761393) + _imul(_toint(y), 668265263))
    h &= 0xFFFFFFFF
    h = _imul(h ^ (h >> 13), 1274126177)
    return ((h ^ (h >> 16)) & 0xFFFFFFFF) / 4294967296


def leash_ring(A, B, leash, step):
    """Port of leashRing() in levels/clearing.js: points round the stadium outline, `step` apart, with outward normals.
    A, B are (x, y) in world pixels; A.y == B.y."""
    ax, ay = A
    bx, by = B
    ln = bx - ax
    arc = math.pi * leash
    per = 2 * ln + 2 * arc
    out = []
    s = 0.0
    while s < per:
        if s < ln:
            x, y, nx, ny = ax + s, ay - leash, 0.0, -1.0
        elif s < ln + arc:
            k = (s - ln) / leash - math.pi / 2
            x, y, nx, ny = bx + math.cos(k) * leash, by + math.sin(k) * leash, math.cos(k), math.sin(k)
        elif s < 2 * ln + arc:
            x, y, nx, ny = bx - (s - ln - arc), ay + leash, 0.0, 1.0
        else:
            k = (s - 2 * ln - arc) / leash + math.pi / 2
            x, y, nx, ny = ax + math.cos(k) * leash, ay + math.sin(k) * leash, math.cos(k), math.sin(k)
        out.append((x, y, nx, ny))
        s += step
    return out


def js_round(v):
    return math.floor(v + 0.5)


def world_to_blender(x, y, z=0.0):
    return Vector((x, -y, z))


# ------------------------------------------------------------------------------------------------ scene

def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)


def collection(name, parent=None):
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if c.name not in (parent or bpy.context.scene.collection).children:
        (parent or bpy.context.scene.collection).children.link(c)
    return c


def link(obj, coll=None):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    (coll or bpy.context.scene.collection).objects.link(obj)
    return obj


def hex_rgb(h, a=1.0):
    h = h.lstrip('#')
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (lin[0], lin[1], lin[2], a)


_MATS = {}


def mat(name, color, rough=0.9, metal=0.0, emit=None, emit_strength=0.0):
    """A role-named Principled material; Base Color is a plain value so it exports as baseColorFactor."""
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    c = hex_rgb(color) if isinstance(color, str) else color
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emit:
        bsdf.inputs['Emission Color'].default_value = hex_rgb(emit) if isinstance(emit, str) else emit
        bsdf.inputs['Emission Strength'].default_value = emit_strength
    m.diffuse_color = c
    m['base_hex'] = color if isinstance(color, str) else ''
    return m


# ------------------------------------------------------------------------------------------------ mesh building

def mesh_obj(name, bm, mats=(), coll=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    for m in mats:
        me.materials.append(m)
    link(ob, coll)
    return ob


def smooth(ob, on=True):
    for p in ob.data.polygons:
        p.use_smooth = on


def apply_modifiers(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev)
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    bpy.data.meshes.remove(old)


def join(objs, name):
    """Join objects into the first one (keeps materials), returns it renamed."""
    objs = [o for o in objs if o]
    base = objs[0]
    if len(objs) > 1:
        ctx = bpy.context
        for o in ctx.view_layer.objects:
            o.select_set(False)
        for o in objs:
            if o.name not in ctx.view_layer.objects:
                ctx.scene.collection.objects.link(o)
            o.select_set(True)
        ctx.view_layer.objects.active = base
        bpy.ops.object.join()
    base.name = name
    base.data.name = name
    return base


def apply_transform(ob):
    me = ob.data
    me.transform(ob.matrix_basis)
    ob.matrix_basis = Matrix.Identity(4)


def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def set_origin_base(ob, drop_to_ground=True):
    """Origin at the ground contact: centre in X/Y, min Z moved to 0."""
    me = ob.data
    xs = [v.co.x for v in me.vertices]
    ys = [v.co.y for v in me.vertices]
    zs = [v.co.z for v in me.vertices]
    cx = (min(xs) + max(xs)) / 2
    cy = (min(ys) + max(ys)) / 2
    cz = min(zs) if drop_to_ground else 0
    me.transform(Matrix.Translation((-cx, -cy, -cz)))


def dims(ob):
    me = ob.data
    xs = [v.co.x for v in me.vertices]
    ys = [v.co.y for v in me.vertices]
    zs = [v.co.z for v in me.vertices]
    return (max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs))


def fbm(p, octaves=3, seed=0.0):
    return noise.fractal(Vector(p) + Vector((seed * 13.7, seed * 7.1, seed * 3.3)), 0.5, 2.0, octaves, noise_basis='PERLIN_NEW')


def n3(p, seed=0.0):
    return noise.noise(Vector(p) + Vector((seed * 13.7, seed * 7.1, seed * 3.3)), noise_basis='PERLIN_NEW')


# ------------------------------------------------------------------------------------------------ vertex colours

def paint(ob, fn, name='Color'):
    """fn(co, normal, poly) -> (r, g, b) in 0..1 (linear). Written per corner as a float colour attribute."""
    me = ob.data
    attr = me.color_attributes.get(name) or me.color_attributes.new(name, 'FLOAT_COLOR', 'CORNER')
    me.color_attributes.active_color = attr
    me.color_attributes.render_color_index = me.color_attributes.find(name)
    for poly in me.polygons:
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            v = me.vertices[vi]
            n = v.normal if poly.use_smooth else poly.normal
            r, g, b = fn(v.co, n, poly)
            attr.data[li].color = (max(0, r), max(0, g), max(0, b), 1.0)


def grey(v):
    return (v, v, v)


def lerp(a, b, t):
    return a + (b - a) * t


def clamp(v, a=0.0, b=1.0):
    return max(a, min(b, v))


def smoothstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0))
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------------------------------------ export

def export_glb(path, objects):
    ctx = bpy.context
    for o in ctx.view_layer.objects:
        o.select_set(False)
    for o in objects:
        o.select_set(True)
    ctx.view_layer.objects.active = objects[0]
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_apply=True,
        export_yup=True, export_materials='EXPORT', export_vertex_color='ACTIVE',
        export_all_vertex_colors=False, export_normals=True, export_texcoords=False,
        export_animations=False, export_extras=True)


# ------------------------------------------------------------------------------------------------ toon look for previews

def _in(node, ident):
    return next(i for i in node.inputs if i.identifier == ident)


def _out(node, ident):
    return next(o for o in node.outputs if o.identifier == ident)


def toon_material(src, name=None, steps=((0.0, 0.0), (0.32, 0.55), (0.6, 1.0)), shadow_tint='#8590b0',
                  light_tint='#fff0cc', grain=0.06, emit=None):
    """Eevee preview material: Diffuse -> Shader to RGB -> soft stepped ramp, shadow colour cool, light warm.
    The base colour (from src) is multiplied by the mesh's Color attribute, as three.js will do."""
    name = name or ('toon_' + src.name)
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    N = nt.nodes.new
    out = N('ShaderNodeOutputMaterial')
    base = src.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value
    rgb = N('ShaderNodeRGB'); rgb.outputs[0].default_value = base
    vc = N('ShaderNodeVertexColor'); vc.layer_name = 'Color'
    mul = N('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs['Factor'].default_value = 1.0
    nt.links.new(rgb.outputs[0], _in(mul, 'A_Color')); nt.links.new(vc.outputs['Color'], _in(mul, 'B_Color'))
    diff = N('ShaderNodeBsdfDiffuse'); diff.inputs['Color'].default_value = (1, 1, 1, 1)
    s2r = N('ShaderNodeShaderToRGB'); nt.links.new(diff.outputs[0], s2r.inputs[0])
    bw = N('ShaderNodeRGBToBW'); nt.links.new(s2r.outputs['Color'], bw.inputs[0])
    # brushy grain on the light value
    tex = N('ShaderNodeTexNoise'); tex.inputs['Scale'].default_value = 1.6; tex.inputs['Detail'].default_value = 3
    gm = N('ShaderNodeMath'); gm.operation = 'MULTIPLY_ADD'
    nt.links.new(tex.outputs['Fac'], gm.inputs[0]); gm.inputs[1].default_value = grain; gm.inputs[2].default_value = -grain / 2
    add = N('ShaderNodeMath'); add.operation = 'ADD'
    nt.links.new(bw.outputs[0], add.inputs[0]); nt.links.new(gm.outputs[0], add.inputs[1])
    ramp = N('ShaderNodeValToRGB'); ramp.color_ramp.interpolation = 'EASE'
    els = ramp.color_ramp.elements
    while len(els) < len(steps) * 2:
        els.new(0.5)
    # each step is a short eased ramp: (pos, value) pairs widened by 0.04 so edges are soft, not hard
    pts = []
    for i, (p, v) in enumerate(steps):
        if i == 0:
            pts += [(0.0, v), (0.0, v)]
        else:
            pts += [(max(0, p - 0.03), steps[i - 1][1]), (min(1, p + 0.03), v)]
    for e, (p, v) in zip(els, pts):
        e.position = p
        e.color = (v, v, v, 1)
    nt.links.new(add.outputs[0], ramp.inputs['Fac'])
    sh = N('ShaderNodeRGB'); sh.outputs[0].default_value = hex_rgb(shadow_tint)
    li = N('ShaderNodeRGB'); li.outputs[0].default_value = hex_rgb(light_tint)
    tint = N('ShaderNodeMix'); tint.data_type = 'RGBA'
    nt.links.new(ramp.outputs['Color'], tint.inputs['Factor'])
    nt.links.new(sh.outputs[0], _in(tint, 'A_Color')); nt.links.new(li.outputs[0], _in(tint, 'B_Color'))
    col = N('ShaderNodeMix'); col.data_type = 'RGBA'; col.blend_type = 'MULTIPLY'; col.inputs['Factor'].default_value = 1.0
    nt.links.new(_out(mul, 'Result_Color'), _in(col, 'A_Color')); nt.links.new(_out(tint, 'Result_Color'), _in(col, 'B_Color'))
    em = N('ShaderNodeEmission'); nt.links.new(_out(col, 'Result_Color'), em.inputs['Color'])
    em.inputs['Strength'].default_value = 1.0
    if emit:
        e2 = N('ShaderNodeEmission'); e2.inputs['Color'].default_value = hex_rgb(emit); e2.inputs['Strength'].default_value = 1.0
        nt.links.new(e2.outputs[0], out.inputs['Surface'])
    else:
        nt.links.new(em.outputs[0], out.inputs['Surface'])
    return m


FLAT_LIT = {'grass', 'petal_white', 'petal_yellow', 'petal_pink', 'petal_blue', 'flower_center'}


def toonify(objs, **kw):
    """Swap every material slot on objs for its toon preview twin."""
    for o in objs:
        if o.type != 'MESH':
            continue
        for slot in o.material_slots:
            m = slot.material
            if m and not m.name.startswith('toon_'):
                if m.name.split('.')[0] in FLAT_LIT:
                    # thin foliage: lit as one soft sheet (no per-blade terminator), like the engine should
                    slot.material = toon_material(m, steps=((0.0, 0.8),), **kw)
                else:
                    slot.material = toon_material(m, **kw)


def look_dev_world(sky='#9ec9e2', ground='#7fb069', strength=1.0):
    w = bpy.data.worlds.get('World') or bpy.data.worlds.new('World')
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get('Background')
    bg.inputs['Color'].default_value = hex_rgb(sky)
    bg.inputs['Strength'].default_value = strength
    return w


def soft_normals(ob, direction, mix=0.6, mats=None):
    """Bend shading normals toward direction(co) -> Vector (e.g. away from a crown's centre, or straight up for
    grass) so foliage shades as one soft volume instead of every blade/lump on its own. Faces whose material index
    is not in `mats` keep their own normals. Exported by glTF as the mesh normals."""
    me = ob.data
    cn = [Vector(c.vector) for c in me.corner_normals]
    out = list(cn)
    for p in me.polygons:
        if mats is not None and p.material_index not in mats:
            continue
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            d = Vector(direction(co)).normalized()
            out[li] = cn[li].lerp(d, mix).normalized()
    me.normals_split_custom_set(out)
