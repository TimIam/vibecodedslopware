"""Contact sheets of the environment models (called by environment.py --sheet <dir>)."""
import bpy, math, os
from mathutils import Vector
from envkit import Model, clear_scene


def _sheet(path, items, cols, cell, res=(2200, 1500)):
    clear_scene()
    sc = bpy.context.scene
    n = len(items)
    rows = math.ceil(n / cols)
    for i, (name, fn) in enumerate(items):
        m = Model(name)
        fn(m)
        ob = m.to_object()
        ob.location = ((i % cols) * cell, -(i // cols) * cell, 0)
    bpy.ops.mesh.primitive_plane_add(size=1, location=((cols - 1) * cell / 2, -(rows - 1) * cell / 2, -0.01))
    g = bpy.context.active_object
    g.scale = (cols * cell * 1.6, rows * cell * 1.6, 1)
    gm = bpy.data.materials.new('ground'); gm.use_nodes = True
    gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.16, 0.2, 0.12, 1)
    gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1
    g.data.materials.append(gm)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.2; sun.data.angle = 0.05
    sun.rotation_euler = (math.radians(52), 0, math.radians(-35))
    sc.collection.objects.link(sun)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.5, 0.62, 0.8, 1)
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.7
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type = 'ORTHO'
    sc.collection.objects.link(cam); sc.camera = cam
    c = Vector(((cols - 1) * cell / 2, -(rows - 1) * cell / 2, 1.5))
    d = Vector((1, -1, 1.25)).normalized()
    cam.location = c + d * 200
    cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    cam.data.clip_end = 1000
    aspect = res[0] / res[1]
    need_w = cols * cell * 1.02
    need_h = rows * cell * 0.86 + 8
    cam.data.ortho_scale = max(need_w, need_h * aspect)
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.filepath = path
    sc.view_settings.view_transform = 'Standard'
    try:
        sc.eevee.use_shadows = True
    except Exception:
        pass
    bpy.ops.render.render(write_still=True)
    print('SHEET', path)


def render(out, MODELS, PROPS, only=None):
    os.makedirs(out, exist_ok=True)
    kit = [(n, f) for n, f in MODELS.items() if not only or n in only]
    big = [x for x in kit if x[0].startswith(('town_', 'bld_'))]
    small = [x for x in kit if not x[0].startswith(('town_', 'bld_'))]
    props = [(n, f) for n, f in PROPS.items() if not only or n in only or 'env_props' in only]
    if big:
        _sheet(os.path.join(out, 'sheet-buildings.png'), big, 4, 17)
    if small:
        _sheet(os.path.join(out, 'sheet-kit.png'), small, 5, 6)
    half = (len(props) + 1) // 2
    if props:
        _sheet(os.path.join(out, 'sheet-props-1.png'), props[:half], 8, 7.5)
        if props[half:]:
            _sheet(os.path.join(out, 'sheet-props-2.png'), props[half:], 8, 7.5)
