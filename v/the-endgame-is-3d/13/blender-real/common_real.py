# The Endgame is 3D, real look: helpers shared by the blender-real/ scripts (docs/SPEC-REAL.md).
#
#   import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from common_real import *
#
# Read-only for asset agents: keep your own helpers in your own file. The old toon scripts are in ../blender/ and may
# be imported too (add that folder to sys.path): their rigs and clips are the contract.
#
# What is here:
#   ASSETS_REAL                         where the GLBs go (the-endgame-is-3d/assets-real)
#   lin(hex), mat(name, hex, ...)       role-named Principled materials whose roughness and metalness follow the
#                                       engine's surface table (js/look3d.js), wired so the vertex colours show in a
#                                       render the way three.js multiplies them in
#   surface_of(name)                    the surface family a material name falls in, as the engine decides it
#   ensure_color(ob), paint(ob, fn)     the COLOR_0 attribute (per corner): fill it from a function of position/normal
#   bake_ao(obs, ...)                   ambient occlusion by ray casting, multiplied into the vertex colours
#   export_glb(path, objects, ...)      one exporter with the settings the engine expects
#   studio(...), shoot(path, ...)       a daylight look-dev set (sun, sky, ground, filmic) and a render call, so a
#                                       preview looks roughly like the game's real look

import bpy, bmesh, math, os, re
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS_REAL = os.path.normpath(os.path.join(HERE, '..', 'assets-real'))
ASSETS_TOON = os.path.normpath(os.path.join(HERE, '..', 'assets'))


def lin(h, a=1.0):
    """'#rrggbb' → linear RGBA."""
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c) + (a,)


# The engine's rules (js/look3d.js RULES), first match wins. (rough, metal) per family as in SURF_PBR.
_RULES = [
    (r'^(glow|flame|ember|spark|torch|lamp|window_lit|void_glow|frost_core|staff_tip|glint|eye_hi|shadow_core)', 'glow'),
    (r'^(eye|pupil|sclera|gem|water|lily_pad|frost|ice|void|nose|tongue|lip|mouth|window|socket|shadow)', 'gloss'),
    (r'^(club|sting)
    (r'^(metal|steel|iron|armou?r|blade|tool|bomb|spike|sting)', 'metal'),
    (r'^(stone|rock|cobble|brick|grit|crack|ash|char|shell|roof_slate)', 'stone'),
    (r'^(roof)', 'roof'),
    (r'^(thatch|hay|wheat|straw|load_hay|reed|bulrush|sedge|basket|rope)', 'thatch'),
    (r'^(bark|wood|root|club|splinter|staff|fuse|load_barrels|stem|mushroom_stem)', 'wood'),
    (r'^(leaf|grass|moss|lichen|fern|cabbage|lily|petal|flower|fruit|apple|goods|bush|litter|mushroom)', 'leaf'),
    (r'^(fur|hair|mane|wool|ermine|feather|tail_tip|belly|cotton|frill)', 'fur'),
    (r'^(bone|plate|horn|claw|tooth|teeth|talon|hoof|beak|wing_bone|comb)', 'bone'),
    (r'^(skin|hand|ear|snout|muzzle|blush|tentacle|wing)', 'skin'),
    (r'^(leather|boots|shoe|strap|belt|saddle|sock)', 'leather'),
    (r'^(plaster|painted|paint|interior)', 'plaster'),
    (r'^(cloth|robe|cape|awning|hat|cap|banner|flag|sail|load_sacks)', 'cloth'),
    (r'^(mud|soil|ground|shade|hole)', 'ground'),
]
SURF_PBR = {
    'generic': (0.8, 0), 'stone': (0.92, 0), 'wood': (0.86, 0), 'leaf': (0.62, 0), 'cloth': (0.96, 0), 'metal': (0.38, 0.9),
    'gold': (0.3, 0.95), 'skin': (0.58, 0), 'fur': (0.9, 0), 'bone': (0.42, 0), 'thatch': (0.95, 0), 'plaster': (0.9, 0),
    'roof': (0.8, 0), 'leather': (0.62, 0), 'gloss': (0.1, 0), 'ground': (0.96, 0), 'glow': (0.8, 0),
}


def surface_of(name):
    n = re.sub(r'\.\d+$', '', name.lower())
    for rx, fam in _RULES:
        if re.match(rx, n):
            return fam
    return 'generic'


def mat(name, color, emit=None, emit_strength=0.0, double_sided=False, **props):
    """A role-named material. The NAME decides the surface in the engine (surface_of); roughness and metalness here
    only make Blender's preview agree with it. props become glTF extras (material.userData in three.js): e.g.
    fur_len=1.8 (see SPEC-REAL.md, fur)."""
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    c = lin(color) if isinstance(color, str) else tuple(color)
    rough, metal = SURF_PBR[surface_of(name)]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emit:
        bsdf.inputs['Emission Color'].default_value = lin(emit) if isinstance(emit, str) else emit
        bsdf.inputs['Emission Strength'].default_value = emit_strength
    m.diffuse_color = c
    m.use_backface_culling = not double_sided
    m['base_hex'] = color if isinstance(color, str) else ''
    for k, v in props.items():
        m[k] = v
    return m


def preview_vertex_colors(objs=None):
    """Rewires every material on the objects so a render multiplies the active colour attribute into the base colour
    (as three.js does). Call it AFTER export: the glTF exporter must see a plain base colour value."""
    seen = set()
    for ob in (objs or bpy.context.scene.objects):
        if ob.type != 'MESH':
            continue
        for slot in ob.material_slots:
            m = slot.material
            if m is None or m.name in seen or not m.use_nodes:
                continue
            seen.add(m.name)
            nt = m.node_tree
            bsdf = nt.nodes.get('Principled BSDF')
            if bsdf is None or bsdf.inputs['Base Color'].is_linked:
                continue
            attr = nt.nodes.new('ShaderNodeVertexColor')
            mix = nt.nodes.new('ShaderNodeMix')
            mix.data_type = 'RGBA'
            mix.blend_type = 'MULTIPLY'
            mix.inputs[0].default_value = 1.0
            mix.inputs[6].default_value = bsdf.inputs['Base Color'].default_value
            nt.links.new(attr.outputs['Color'], mix.inputs[7])
            nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])


# ------------------------------------------------------------------------------------------------ vertex colours

def ensure_color(ob, name='Color', fill=(1, 1, 1, 1)):
    me = ob.data
    ca = me.color_attributes.get(name)
    if ca is None:
        ca = me.color_attributes.new(name, 'BYTE_COLOR', 'CORNER')
        for d in ca.data:
            d.color = fill
    me.color_attributes.active_color = ca
    me.color_attributes.render_color_index = list(me.color_attributes).index(ca)
    return ca


def paint(ob, fn, name='Color', mul=False):
    """fn(co_world, normal_world, vertex_index, material_name) → (r, g, b) linear, per corner."""
    me = ob.data
    ca = ensure_color(ob, name)
    mw = ob.matrix_world
    nm = mw.to_3x3().inverted_safe().transposed()
    mats = [s.material.name if s.material else '' for s in ob.material_slots] or ['']
    for poly in me.polygons:
        mn = mats[min(poly.material_index, len(mats) - 1)]
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            v = me.vertices[vi]
            c = fn(mw @ v.co, (nm @ v.normal).normalized(), vi, mn)
            if mul:
                o = ca.data[li].color
                ca.data[li].color = (o[0] * c[0], o[1] * c[1], o[2] * c[2], 1.0)
            else:
                ca.data[li].color = (c[0], c[1], c[2], 1.0)


def bake_ao(objs, samples=24, dist=6.0, strength=0.75, floor_z=None, bias=0.02, name='Color', seed=7):
    """Ambient occlusion per vertex by ray casting against all of objs (world space), multiplied into COLOR_0.
    dist: how far a ray looks (world units); strength: 1 = fully black where closed in. floor_z: also treat that
    height as a floor (contact darkening at the feet). Call it in the rest pose, before export."""
    import random
    rnd = random.Random(seed)
    dg = bpy.context.evaluated_depsgraph_get()
    verts, tris = [], []
    for ob in objs:
        me = ob.data
        me.calc_loop_triangles()
        base = len(verts)
        mw = ob.matrix_world
        verts.extend(mw @ v.co for v in me.vertices)
        tris.extend((base + t.vertices[0], base + t.vertices[1], base + t.vertices[2]) for t in me.loop_triangles)
    bvh = BVHTree.FromPolygons(verts, tris)
    dirs = []
    while len(dirs) < samples:   # cosine-ish hemisphere about +Z, turned per vertex
        v = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(0.05, 1)))
        if 0.05 < v.length <= 1:
            dirs.append(v.normalized())
    for ob in objs:
        me = ob.data
        mw = ob.matrix_world
        nm = mw.to_3x3().inverted_safe().transposed()
        occ = []
        for v in me.vertices:
            p = mw @ v.co
            n = (nm @ v.normal).normalized()
            q = n.rotation_difference(Vector((0, 0, 1))).inverted() if n.length else None
            hit = 0.0
            for d in dirs:
                r = (q @ d) if q else d
                h = bvh.ray_cast(p + n * bias, r, dist)
                if h[0] is not None:
                    hit += 1.0 - (h[3] / dist) * 0.6
                elif floor_z is not None and r.z < -1e-3:
                    t = (floor_z - p.z) / r.z
                    if 0 < t < dist:
                        hit += 1.0 - (t / dist) * 0.6
            occ.append(1.0 - strength * hit / len(dirs))
        ca = ensure_color(ob, name)
        for li, loop in enumerate(me.loops):
            k = occ[loop.vertex_index]
            o = ca.data[li].color
            ca.data[li].color = (o[0] * k, o[1] * k, o[2] * k, 1.0)


# ------------------------------------------------------------------------------------------------ export

def export_glb(path, objects, animations=False, uvs=False, images=False):
    """objects: everything to write (meshes, the armature). uvs: keep TEXCOORD_0 (fur parameters, leaf cards);
    images: embed image textures (leaf cards only)."""
    ctx = bpy.context
    for o in ctx.view_layer.objects:
        o.select_set(False)
    for o in objects:
        o.select_set(True)
    ctx.view_layer.objects.active = objects[0]
    os.makedirs(os.path.dirname(path), exist_ok=True)
    kw = dict(
        filepath=path, export_format='GLB', use_selection=True, export_apply=not animations,
        export_yup=True, export_materials='EXPORT', export_vertex_color='ACTIVE',
        export_all_vertex_colors=False, export_normals=True, export_texcoords=uvs,
        export_animations=animations, export_extras=True, export_image_format='AUTO' if images else 'NONE')
    if animations:
        kw.update(export_skins=True, export_animation_mode='ACTIONS', export_force_sampling=True,
                  export_frame_range=False, export_anim_slide_to_zero=True, export_optimize_animation_size=False)
    bpy.ops.export_scene.gltf(**kw)
    return path


# ------------------------------------------------------------------------------------------------ previews

def studio(sun_dir=(-0.55, 0.45, 0.72), sun=3.2, sky='#8fb8dc', horizon='#dfe8e2', ground='#5d7a3a', floor=True,
           floor_size=400, engine=None, samples=48):
    """Daylight like the game's Level 1: a warm sun from the upper left, a blue sky dome for fill, a ground plane
    that takes shadows, AgX/Filmic view. Returns the scene."""
    sc = bpy.context.scene
    eng = engine or 'BLENDER_EEVEE'
    try:
        sc.render.engine = eng
    except TypeError:
        sc.render.engine = 'BLENDER_EEVEE_NEXT'
    if sc.render.engine == 'CYCLES':
        sc.cycles.samples = samples
        sc.cycles.use_denoising = True
    else:
        try:
            sc.eevee.taa_render_samples = samples
            sc.eevee.use_shadows = True
            sc.eevee.use_raytracing = True
            sc.eevee.use_gtao = True
        except Exception:
            pass
    try:
        sc.view_settings.view_transform = 'AgX'
        sc.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        sc.view_settings.view_transform = 'Filmic'
    w = bpy.data.worlds.new('studio')
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes['Background']
    grad = nt.nodes.new('ShaderNodeTexGradient')
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(geo.outputs['Incoming'], sep.inputs[0])
    ramp.color_ramp.elements[0].position = 0.42
    ramp.color_ramp.elements[0].color = lin(ground)
    ramp.color_ramp.elements[1].position = 0.52
    ramp.color_ramp.elements[1].color = lin(horizon)
    e = ramp.color_ramp.elements.new(0.85)
    e.color = lin(sky)
    mp = nt.nodes.new('ShaderNodeMapRange')
    mp.inputs[1].default_value = -1
    mp.inputs[2].default_value = 1
    nt.links.new(sep.outputs['Z'], mp.inputs[0])
    nt.links.new(mp.outputs[0], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 0.9
    nt.nodes.remove(grad)
    sc.world = w
    ld = bpy.data.lights.new('sun', 'SUN')
    ld.energy = sun
    ld.color = (1.0, 0.94, 0.82)
    ld.angle = math.radians(3)
    lo = bpy.data.objects.new('sun', ld)
    sc.collection.objects.link(lo)
    d = Vector(sun_dir).normalized()
    lo.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    if floor:
        bm = bmesh.new()
        bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=floor_size / 2)
        me = bpy.data.meshes.new('studio_floor')
        bm.to_mesh(me)
        bm.free()
        fo = bpy.data.objects.new('studio_floor', me)
        sc.collection.objects.link(fo)
        fm = bpy.data.materials.new('studio_floor')
        fm.use_nodes = True
        fb = fm.node_tree.nodes['Principled BSDF']
        fb.inputs['Base Color'].default_value = lin('#6f8a48')
        fb.inputs['Roughness'].default_value = 0.95
        me.materials.append(fm)
    return sc


def shoot(path, target=(0, 0, 3), dist=30, yaw=35, pitch=18, lens=60, size=(1280, 900), ortho=None):
    """Renders the scene to path (PNG). yaw: degrees round Z from the model's front (+X) towards its left; pitch:
    degrees above the horizon. ortho: an orthographic scale instead of a lens."""
    sc = bpy.context.scene
    cd = bpy.data.cameras.new('shot')
    co = bpy.data.objects.new('shot', cd)
    sc.collection.objects.link(co)
    t = Vector(target)
    y, p = math.radians(yaw), math.radians(pitch)
    co.location = t + Vector((math.cos(y) * math.cos(p), math.sin(y) * math.cos(p), math.sin(p))) * dist
    co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    if ortho:
        cd.type = 'ORTHO'
        cd.ortho_scale = ortho
    else:
        cd.lens = lens
    cd.clip_end = 5000
    sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.resolution_percentage = 100
    sc.render.filepath = path
    sc.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(co)
    return path
, 'bone'),
    (r'^(cap|cap_dot|stem)
    (r'^(metal|steel|iron|armou?r|blade|tool|bomb|spike|sting)', 'metal'),
    (r'^(stone|rock|cobble|brick|grit|crack|ash|char|shell|roof_slate)', 'stone'),
    (r'^(roof)', 'roof'),
    (r'^(thatch|hay|wheat|straw|load_hay|reed|bulrush|sedge|basket|rope)', 'thatch'),
    (r'^(bark|wood|root|club|splinter|staff|fuse|load_barrels|stem|mushroom_stem)', 'wood'),
    (r'^(leaf|grass|moss|lichen|fern|cabbage|lily|petal|flower|fruit|apple|goods|bush|litter|mushroom)', 'leaf'),
    (r'^(fur|hair|mane|wool|ermine|feather|tail_tip|belly|cotton|frill)', 'fur'),
    (r'^(bone|plate|horn|claw|tooth|teeth|talon|hoof|beak|wing_bone|comb)', 'bone'),
    (r'^(skin|hand|ear|snout|muzzle|blush|tentacle|wing)', 'skin'),
    (r'^(leather|boots|shoe|strap|belt|saddle|sock)', 'leather'),
    (r'^(plaster|painted|paint|interior)', 'plaster'),
    (r'^(cloth|robe|cape|awning|hat|cap|banner|flag|sail|load_sacks)', 'cloth'),
    (r'^(mud|soil|ground|shade|hole)', 'ground'),
]
SURF_PBR = {
    'generic': (0.8, 0), 'stone': (0.92, 0), 'wood': (0.86, 0), 'leaf': (0.62, 0), 'cloth': (0.96, 0), 'metal': (0.38, 0.9),
    'gold': (0.3, 0.95), 'skin': (0.58, 0), 'fur': (0.9, 0), 'bone': (0.42, 0), 'thatch': (0.95, 0), 'plaster': (0.9, 0),
    'roof': (0.8, 0), 'leather': (0.62, 0), 'gloss': (0.1, 0), 'ground': (0.96, 0), 'glow': (0.8, 0),
}


def surface_of(name):
    n = re.sub(r'\.\d+$', '', name.lower())
    for rx, fam in _RULES:
        if re.match(rx, n):
            return fam
    return 'generic'


def mat(name, color, emit=None, emit_strength=0.0, double_sided=False, **props):
    """A role-named material. The NAME decides the surface in the engine (surface_of); roughness and metalness here
    only make Blender's preview agree with it. props become glTF extras (material.userData in three.js): e.g.
    fur_len=1.8 (see SPEC-REAL.md, fur)."""
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    c = lin(color) if isinstance(color, str) else tuple(color)
    rough, metal = SURF_PBR[surface_of(name)]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emit:
        bsdf.inputs['Emission Color'].default_value = lin(emit) if isinstance(emit, str) else emit
        bsdf.inputs['Emission Strength'].default_value = emit_strength
    m.diffuse_color = c
    m.use_backface_culling = not double_sided
    m['base_hex'] = color if isinstance(color, str) else ''
    for k, v in props.items():
        m[k] = v
    return m


def preview_vertex_colors(objs=None):
    """Rewires every material on the objects so a render multiplies the active colour attribute into the base colour
    (as three.js does). Call it AFTER export: the glTF exporter must see a plain base colour value."""
    seen = set()
    for ob in (objs or bpy.context.scene.objects):
        if ob.type != 'MESH':
            continue
        for slot in ob.material_slots:
            m = slot.material
            if m is None or m.name in seen or not m.use_nodes:
                continue
            seen.add(m.name)
            nt = m.node_tree
            bsdf = nt.nodes.get('Principled BSDF')
            if bsdf is None or bsdf.inputs['Base Color'].is_linked:
                continue
            attr = nt.nodes.new('ShaderNodeVertexColor')
            mix = nt.nodes.new('ShaderNodeMix')
            mix.data_type = 'RGBA'
            mix.blend_type = 'MULTIPLY'
            mix.inputs[0].default_value = 1.0
            mix.inputs[6].default_value = bsdf.inputs['Base Color'].default_value
            nt.links.new(attr.outputs['Color'], mix.inputs[7])
            nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])


# ------------------------------------------------------------------------------------------------ vertex colours

def ensure_color(ob, name='Color', fill=(1, 1, 1, 1)):
    me = ob.data
    ca = me.color_attributes.get(name)
    if ca is None:
        ca = me.color_attributes.new(name, 'BYTE_COLOR', 'CORNER')
        for d in ca.data:
            d.color = fill
    me.color_attributes.active_color = ca
    me.color_attributes.render_color_index = list(me.color_attributes).index(ca)
    return ca


def paint(ob, fn, name='Color', mul=False):
    """fn(co_world, normal_world, vertex_index, material_name) → (r, g, b) linear, per corner."""
    me = ob.data
    ca = ensure_color(ob, name)
    mw = ob.matrix_world
    nm = mw.to_3x3().inverted_safe().transposed()
    mats = [s.material.name if s.material else '' for s in ob.material_slots] or ['']
    for poly in me.polygons:
        mn = mats[min(poly.material_index, len(mats) - 1)]
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            v = me.vertices[vi]
            c = fn(mw @ v.co, (nm @ v.normal).normalized(), vi, mn)
            if mul:
                o = ca.data[li].color
                ca.data[li].color = (o[0] * c[0], o[1] * c[1], o[2] * c[2], 1.0)
            else:
                ca.data[li].color = (c[0], c[1], c[2], 1.0)


def bake_ao(objs, samples=24, dist=6.0, strength=0.75, floor_z=None, bias=0.02, name='Color', seed=7):
    """Ambient occlusion per vertex by ray casting against all of objs (world space), multiplied into COLOR_0.
    dist: how far a ray looks (world units); strength: 1 = fully black where closed in. floor_z: also treat that
    height as a floor (contact darkening at the feet). Call it in the rest pose, before export."""
    import random
    rnd = random.Random(seed)
    dg = bpy.context.evaluated_depsgraph_get()
    verts, tris = [], []
    for ob in objs:
        me = ob.data
        me.calc_loop_triangles()
        base = len(verts)
        mw = ob.matrix_world
        verts.extend(mw @ v.co for v in me.vertices)
        tris.extend((base + t.vertices[0], base + t.vertices[1], base + t.vertices[2]) for t in me.loop_triangles)
    bvh = BVHTree.FromPolygons(verts, tris)
    dirs = []
    while len(dirs) < samples:   # cosine-ish hemisphere about +Z, turned per vertex
        v = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(0.05, 1)))
        if 0.05 < v.length <= 1:
            dirs.append(v.normalized())
    for ob in objs:
        me = ob.data
        mw = ob.matrix_world
        nm = mw.to_3x3().inverted_safe().transposed()
        occ = []
        for v in me.vertices:
            p = mw @ v.co
            n = (nm @ v.normal).normalized()
            q = n.rotation_difference(Vector((0, 0, 1))).inverted() if n.length else None
            hit = 0.0
            for d in dirs:
                r = (q @ d) if q else d
                h = bvh.ray_cast(p + n * bias, r, dist)
                if h[0] is not None:
                    hit += 1.0 - (h[3] / dist) * 0.6
                elif floor_z is not None and r.z < -1e-3:
                    t = (floor_z - p.z) / r.z
                    if 0 < t < dist:
                        hit += 1.0 - (t / dist) * 0.6
            occ.append(1.0 - strength * hit / len(dirs))
        ca = ensure_color(ob, name)
        for li, loop in enumerate(me.loops):
            k = occ[loop.vertex_index]
            o = ca.data[li].color
            ca.data[li].color = (o[0] * k, o[1] * k, o[2] * k, 1.0)


# ------------------------------------------------------------------------------------------------ export

def export_glb(path, objects, animations=False, uvs=False, images=False):
    """objects: everything to write (meshes, the armature). uvs: keep TEXCOORD_0 (fur parameters, leaf cards);
    images: embed image textures (leaf cards only)."""
    ctx = bpy.context
    for o in ctx.view_layer.objects:
        o.select_set(False)
    for o in objects:
        o.select_set(True)
    ctx.view_layer.objects.active = objects[0]
    os.makedirs(os.path.dirname(path), exist_ok=True)
    kw = dict(
        filepath=path, export_format='GLB', use_selection=True, export_apply=not animations,
        export_yup=True, export_materials='EXPORT', export_vertex_color='ACTIVE',
        export_all_vertex_colors=False, export_normals=True, export_texcoords=uvs,
        export_animations=animations, export_extras=True, export_image_format='AUTO' if images else 'NONE')
    if animations:
        kw.update(export_skins=True, export_animation_mode='ACTIONS', export_force_sampling=True,
                  export_frame_range=False, export_anim_slide_to_zero=True, export_optimize_animation_size=False)
    bpy.ops.export_scene.gltf(**kw)
    return path


# ------------------------------------------------------------------------------------------------ previews

def studio(sun_dir=(-0.55, 0.45, 0.72), sun=3.2, sky='#8fb8dc', horizon='#dfe8e2', ground='#5d7a3a', floor=True,
           floor_size=400, engine=None, samples=48):
    """Daylight like the game's Level 1: a warm sun from the upper left, a blue sky dome for fill, a ground plane
    that takes shadows, AgX/Filmic view. Returns the scene."""
    sc = bpy.context.scene
    eng = engine or 'BLENDER_EEVEE'
    try:
        sc.render.engine = eng
    except TypeError:
        sc.render.engine = 'BLENDER_EEVEE_NEXT'
    if sc.render.engine == 'CYCLES':
        sc.cycles.samples = samples
        sc.cycles.use_denoising = True
    else:
        try:
            sc.eevee.taa_render_samples = samples
            sc.eevee.use_shadows = True
            sc.eevee.use_raytracing = True
            sc.eevee.use_gtao = True
        except Exception:
            pass
    try:
        sc.view_settings.view_transform = 'AgX'
        sc.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        sc.view_settings.view_transform = 'Filmic'
    w = bpy.data.worlds.new('studio')
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes['Background']
    grad = nt.nodes.new('ShaderNodeTexGradient')
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(geo.outputs['Incoming'], sep.inputs[0])
    ramp.color_ramp.elements[0].position = 0.42
    ramp.color_ramp.elements[0].color = lin(ground)
    ramp.color_ramp.elements[1].position = 0.52
    ramp.color_ramp.elements[1].color = lin(horizon)
    e = ramp.color_ramp.elements.new(0.85)
    e.color = lin(sky)
    mp = nt.nodes.new('ShaderNodeMapRange')
    mp.inputs[1].default_value = -1
    mp.inputs[2].default_value = 1
    nt.links.new(sep.outputs['Z'], mp.inputs[0])
    nt.links.new(mp.outputs[0], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 0.9
    nt.nodes.remove(grad)
    sc.world = w
    ld = bpy.data.lights.new('sun', 'SUN')
    ld.energy = sun
    ld.color = (1.0, 0.94, 0.82)
    ld.angle = math.radians(3)
    lo = bpy.data.objects.new('sun', ld)
    sc.collection.objects.link(lo)
    d = Vector(sun_dir).normalized()
    lo.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    if floor:
        bm = bmesh.new()
        bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=floor_size / 2)
        me = bpy.data.meshes.new('studio_floor')
        bm.to_mesh(me)
        bm.free()
        fo = bpy.data.objects.new('studio_floor', me)
        sc.collection.objects.link(fo)
        fm = bpy.data.materials.new('studio_floor')
        fm.use_nodes = True
        fb = fm.node_tree.nodes['Principled BSDF']
        fb.inputs['Base Color'].default_value = lin('#6f8a48')
        fb.inputs['Roughness'].default_value = 0.95
        me.materials.append(fm)
    return sc


def shoot(path, target=(0, 0, 3), dist=30, yaw=35, pitch=18, lens=60, size=(1280, 900), ortho=None):
    """Renders the scene to path (PNG). yaw: degrees round Z from the model's front (+X) towards its left; pitch:
    degrees above the horizon. ortho: an orthographic scale instead of a lens."""
    sc = bpy.context.scene
    cd = bpy.data.cameras.new('shot')
    co = bpy.data.objects.new('shot', cd)
    sc.collection.objects.link(co)
    t = Vector(target)
    y, p = math.radians(yaw), math.radians(pitch)
    co.location = t + Vector((math.cos(y) * math.cos(p), math.sin(y) * math.cos(p), math.sin(p))) * dist
    co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    if ortho:
        cd.type = 'ORTHO'
        cd.ortho_scale = ortho
    else:
        cd.lens = lens
    cd.clip_end = 5000
    sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.resolution_percentage = 100
    sc.render.filepath = path
    sc.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(co)
    return path
, 'leaf'),
    (r'^(gold|brass|bronze|crown)', 'gold'),
    (r'^(metal|steel|iron|armou?r|blade|tool|bomb|spike|sting)', 'metal'),
    (r'^(stone|rock|cobble|brick|grit|crack|ash|char|shell|roof_slate)', 'stone'),
    (r'^(roof)', 'roof'),
    (r'^(thatch|hay|wheat|straw|load_hay|reed|bulrush|sedge|basket|rope)', 'thatch'),
    (r'^(bark|wood|root|club|splinter|staff|fuse|load_barrels|stem|mushroom_stem)', 'wood'),
    (r'^(leaf|grass|moss|lichen|fern|cabbage|lily|petal|flower|fruit|apple|goods|bush|litter|mushroom)', 'leaf'),
    (r'^(fur|hair|mane|wool|ermine|feather|tail_tip|belly|cotton|frill)', 'fur'),
    (r'^(bone|plate|horn|claw|tooth|teeth|talon|hoof|beak|wing_bone|comb)', 'bone'),
    (r'^(skin|hand|ear|snout|muzzle|blush|tentacle|wing)', 'skin'),
    (r'^(leather|boots|shoe|strap|belt|saddle|sock)', 'leather'),
    (r'^(plaster|painted|paint|interior)', 'plaster'),
    (r'^(cloth|robe|cape|awning|hat|cap|banner|flag|sail|load_sacks)', 'cloth'),
    (r'^(mud|soil|ground|shade|hole)', 'ground'),
]
SURF_PBR = {
    'generic': (0.8, 0), 'stone': (0.92, 0), 'wood': (0.86, 0), 'leaf': (0.62, 0), 'cloth': (0.96, 0), 'metal': (0.38, 0.9),
    'gold': (0.3, 0.95), 'skin': (0.58, 0), 'fur': (0.9, 0), 'bone': (0.42, 0), 'thatch': (0.95, 0), 'plaster': (0.9, 0),
    'roof': (0.8, 0), 'leather': (0.62, 0), 'gloss': (0.1, 0), 'ground': (0.96, 0), 'glow': (0.8, 0),
}


def surface_of(name):
    n = re.sub(r'\.\d+$', '', name.lower())
    for rx, fam in _RULES:
        if re.match(rx, n):
            return fam
    return 'generic'


def mat(name, color, emit=None, emit_strength=0.0, double_sided=False, **props):
    """A role-named material. The NAME decides the surface in the engine (surface_of); roughness and metalness here
    only make Blender's preview agree with it. props become glTF extras (material.userData in three.js): e.g.
    fur_len=1.8 (see SPEC-REAL.md, fur)."""
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    c = lin(color) if isinstance(color, str) else tuple(color)
    rough, metal = SURF_PBR[surface_of(name)]
    bsdf.inputs['Base Color'].default_value = c
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emit:
        bsdf.inputs['Emission Color'].default_value = lin(emit) if isinstance(emit, str) else emit
        bsdf.inputs['Emission Strength'].default_value = emit_strength
    m.diffuse_color = c
    m.use_backface_culling = not double_sided
    m['base_hex'] = color if isinstance(color, str) else ''
    for k, v in props.items():
        m[k] = v
    return m


def preview_vertex_colors(objs=None):
    """Rewires every material on the objects so a render multiplies the active colour attribute into the base colour
    (as three.js does). Call it AFTER export: the glTF exporter must see a plain base colour value."""
    seen = set()
    for ob in (objs or bpy.context.scene.objects):
        if ob.type != 'MESH':
            continue
        for slot in ob.material_slots:
            m = slot.material
            if m is None or m.name in seen or not m.use_nodes:
                continue
            seen.add(m.name)
            nt = m.node_tree
            bsdf = nt.nodes.get('Principled BSDF')
            if bsdf is None or bsdf.inputs['Base Color'].is_linked:
                continue
            attr = nt.nodes.new('ShaderNodeVertexColor')
            mix = nt.nodes.new('ShaderNodeMix')
            mix.data_type = 'RGBA'
            mix.blend_type = 'MULTIPLY'
            mix.inputs[0].default_value = 1.0
            mix.inputs[6].default_value = bsdf.inputs['Base Color'].default_value
            nt.links.new(attr.outputs['Color'], mix.inputs[7])
            nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])


# ------------------------------------------------------------------------------------------------ vertex colours

def ensure_color(ob, name='Color', fill=(1, 1, 1, 1)):
    me = ob.data
    ca = me.color_attributes.get(name)
    if ca is None:
        ca = me.color_attributes.new(name, 'BYTE_COLOR', 'CORNER')
        for d in ca.data:
            d.color = fill
    me.color_attributes.active_color = ca
    me.color_attributes.render_color_index = list(me.color_attributes).index(ca)
    return ca


def paint(ob, fn, name='Color', mul=False):
    """fn(co_world, normal_world, vertex_index, material_name) → (r, g, b) linear, per corner."""
    me = ob.data
    ca = ensure_color(ob, name)
    mw = ob.matrix_world
    nm = mw.to_3x3().inverted_safe().transposed()
    mats = [s.material.name if s.material else '' for s in ob.material_slots] or ['']
    for poly in me.polygons:
        mn = mats[min(poly.material_index, len(mats) - 1)]
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            v = me.vertices[vi]
            c = fn(mw @ v.co, (nm @ v.normal).normalized(), vi, mn)
            if mul:
                o = ca.data[li].color
                ca.data[li].color = (o[0] * c[0], o[1] * c[1], o[2] * c[2], 1.0)
            else:
                ca.data[li].color = (c[0], c[1], c[2], 1.0)


def bake_ao(objs, samples=24, dist=6.0, strength=0.75, floor_z=None, bias=0.02, name='Color', seed=7):
    """Ambient occlusion per vertex by ray casting against all of objs (world space), multiplied into COLOR_0.
    dist: how far a ray looks (world units); strength: 1 = fully black where closed in. floor_z: also treat that
    height as a floor (contact darkening at the feet). Call it in the rest pose, before export."""
    import random
    rnd = random.Random(seed)
    dg = bpy.context.evaluated_depsgraph_get()
    verts, tris = [], []
    for ob in objs:
        me = ob.data
        me.calc_loop_triangles()
        base = len(verts)
        mw = ob.matrix_world
        verts.extend(mw @ v.co for v in me.vertices)
        tris.extend((base + t.vertices[0], base + t.vertices[1], base + t.vertices[2]) for t in me.loop_triangles)
    bvh = BVHTree.FromPolygons(verts, tris)
    dirs = []
    while len(dirs) < samples:   # cosine-ish hemisphere about +Z, turned per vertex
        v = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(0.05, 1)))
        if 0.05 < v.length <= 1:
            dirs.append(v.normalized())
    for ob in objs:
        me = ob.data
        mw = ob.matrix_world
        nm = mw.to_3x3().inverted_safe().transposed()
        occ = []
        for v in me.vertices:
            p = mw @ v.co
            n = (nm @ v.normal).normalized()
            q = n.rotation_difference(Vector((0, 0, 1))).inverted() if n.length else None
            hit = 0.0
            for d in dirs:
                r = (q @ d) if q else d
                h = bvh.ray_cast(p + n * bias, r, dist)
                if h[0] is not None:
                    hit += 1.0 - (h[3] / dist) * 0.6
                elif floor_z is not None and r.z < -1e-3:
                    t = (floor_z - p.z) / r.z
                    if 0 < t < dist:
                        hit += 1.0 - (t / dist) * 0.6
            occ.append(1.0 - strength * hit / len(dirs))
        ca = ensure_color(ob, name)
        for li, loop in enumerate(me.loops):
            k = occ[loop.vertex_index]
            o = ca.data[li].color
            ca.data[li].color = (o[0] * k, o[1] * k, o[2] * k, 1.0)


# ------------------------------------------------------------------------------------------------ export

def export_glb(path, objects, animations=False, uvs=False, images=False):
    """objects: everything to write (meshes, the armature). uvs: keep TEXCOORD_0 (fur parameters, leaf cards);
    images: embed image textures (leaf cards only)."""
    ctx = bpy.context
    for o in ctx.view_layer.objects:
        o.select_set(False)
    for o in objects:
        o.select_set(True)
    ctx.view_layer.objects.active = objects[0]
    os.makedirs(os.path.dirname(path), exist_ok=True)
    kw = dict(
        filepath=path, export_format='GLB', use_selection=True, export_apply=not animations,
        export_yup=True, export_materials='EXPORT', export_vertex_color='ACTIVE',
        export_all_vertex_colors=False, export_normals=True, export_texcoords=uvs,
        export_animations=animations, export_extras=True, export_image_format='AUTO' if images else 'NONE')
    if animations:
        kw.update(export_skins=True, export_animation_mode='ACTIONS', export_force_sampling=True,
                  export_frame_range=False, export_anim_slide_to_zero=True, export_optimize_animation_size=False)
    bpy.ops.export_scene.gltf(**kw)
    return path


# ------------------------------------------------------------------------------------------------ previews

def studio(sun_dir=(-0.55, 0.45, 0.72), sun=3.2, sky='#8fb8dc', horizon='#dfe8e2', ground='#5d7a3a', floor=True,
           floor_size=400, engine=None, samples=48):
    """Daylight like the game's Level 1: a warm sun from the upper left, a blue sky dome for fill, a ground plane
    that takes shadows, AgX/Filmic view. Returns the scene."""
    sc = bpy.context.scene
    eng = engine or 'BLENDER_EEVEE'
    try:
        sc.render.engine = eng
    except TypeError:
        sc.render.engine = 'BLENDER_EEVEE_NEXT'
    if sc.render.engine == 'CYCLES':
        sc.cycles.samples = samples
        sc.cycles.use_denoising = True
    else:
        try:
            sc.eevee.taa_render_samples = samples
            sc.eevee.use_shadows = True
            sc.eevee.use_raytracing = True
            sc.eevee.use_gtao = True
        except Exception:
            pass
    try:
        sc.view_settings.view_transform = 'AgX'
        sc.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        sc.view_settings.view_transform = 'Filmic'
    w = bpy.data.worlds.new('studio')
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes['Background']
    grad = nt.nodes.new('ShaderNodeTexGradient')
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(geo.outputs['Incoming'], sep.inputs[0])
    ramp.color_ramp.elements[0].position = 0.42
    ramp.color_ramp.elements[0].color = lin(ground)
    ramp.color_ramp.elements[1].position = 0.52
    ramp.color_ramp.elements[1].color = lin(horizon)
    e = ramp.color_ramp.elements.new(0.85)
    e.color = lin(sky)
    mp = nt.nodes.new('ShaderNodeMapRange')
    mp.inputs[1].default_value = -1
    mp.inputs[2].default_value = 1
    nt.links.new(sep.outputs['Z'], mp.inputs[0])
    nt.links.new(mp.outputs[0], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 0.9
    nt.nodes.remove(grad)
    sc.world = w
    ld = bpy.data.lights.new('sun', 'SUN')
    ld.energy = sun
    ld.color = (1.0, 0.94, 0.82)
    ld.angle = math.radians(3)
    lo = bpy.data.objects.new('sun', ld)
    sc.collection.objects.link(lo)
    d = Vector(sun_dir).normalized()
    lo.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    if floor:
        bm = bmesh.new()
        bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=floor_size / 2)
        me = bpy.data.meshes.new('studio_floor')
        bm.to_mesh(me)
        bm.free()
        fo = bpy.data.objects.new('studio_floor', me)
        sc.collection.objects.link(fo)
        fm = bpy.data.materials.new('studio_floor')
        fm.use_nodes = True
        fb = fm.node_tree.nodes['Principled BSDF']
        fb.inputs['Base Color'].default_value = lin('#6f8a48')
        fb.inputs['Roughness'].default_value = 0.95
        me.materials.append(fm)
    return sc


def shoot(path, target=(0, 0, 3), dist=30, yaw=35, pitch=18, lens=60, size=(1280, 900), ortho=None):
    """Renders the scene to path (PNG). yaw: degrees round Z from the model's front (+X) towards its left; pitch:
    degrees above the horizon. ortho: an orthographic scale instead of a lens."""
    sc = bpy.context.scene
    cd = bpy.data.cameras.new('shot')
    co = bpy.data.objects.new('shot', cd)
    sc.collection.objects.link(co)
    t = Vector(target)
    y, p = math.radians(yaw), math.radians(pitch)
    co.location = t + Vector((math.cos(y) * math.cos(p), math.sin(y) * math.cos(p), math.sin(p))) * dist
    co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    if ortho:
        cd.type = 'ORTHO'
        cd.ortho_scale = ortho
    else:
        cd.lens = lens
    cd.clip_end = 5000
    sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.resolution_percentage = 100
    sc.render.filepath = path
    sc.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(co)
    return path
