"""Shared helpers for the Bear Run asset scripts. Run with Blender's Python (bpy 5.x):
    python make_trees.py        (each make_*.py writes into ../assets)
Everything is procedural: no downloaded models or textures."""
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector, Matrix, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', 'assets'))
TMP = os.environ.get('BEAR_TMP', os.path.join(HERE, '_tmp'))
os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)


def reset(samples=32):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = samples
    s.cycles.use_denoising = False
    s.view_settings.view_transform = 'Standard'
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    return s


def link(o, coll=None):
    (coll or bpy.context.scene.collection).objects.link(o)
    return o


def mesh_obj(name, verts, faces, uvs=None, smooth=True):
    """verts: Nx3, faces: list of index tuples, uvs: per-loop list (flattened in face order)."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    if uvs is not None:
        uv = me.uv_layers.new(name='UVMap')
        flat = np.asarray(uvs, dtype=np.float32).reshape(-1)
        uv.data.foreach_set('uv', flat)
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.update()
    return link(bpy.data.objects.new(name, me))


def new_mat(name):
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled')
    return m, nt, bsdf


def node(nt, kind, **props):
    n = nt.nodes.new(kind)
    for k, v in props.items():
        if k in n.inputs:
            n.inputs[k].default_value = v
        else:
            setattr(n, k, v)
    return n


def select(objs, active=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]


def apply_mods(o):
    select([o])
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def shade(o, smooth=True):
    o.data.polygons.foreach_set('use_smooth', [smooth] * len(o.data.polygons))
    o.data.update()


def join(objs, name=None):
    select(objs, objs[0])
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    if name:
        o.name = name; o.data.name = name
    return o


def tris(objs):
    n = 0
    for o in objs:
        if o.type == 'MESH':
            n += sum(len(p.vertices) - 2 for p in o.data.polygons)
    return n


def save_image(img, path, fmt='PNG'):
    img.filepath_raw = path
    img.file_format = fmt
    img.save()


def pixels(img):
    a = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)


def set_pixels(img, a):
    img.pixels.foreach_set(np.ascontiguousarray(a, dtype=np.float32).reshape(-1))
    img.update()


def unwrap(objs, angle=66, margin=0.012):
    """One shared smart-projected, packed UV layout over all objs."""
    for o in objs:
        if not o.data.uv_layers:
            o.data.uv_layers.new(name='UVMap')
    select(objs)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin)
    bpy.ops.uv.pack_islands(margin=margin)
    bpy.ops.object.mode_set(mode='OBJECT')


def bake_set(objs, size, name, want=('color', 'normal'), ao=0.0, samples=24, margin=6, spread=True):
    """Bake every material on objs into shared images. Returns {'color': img, 'normal': img, 'rough': img}.
    ao: how strongly ambient occlusion is multiplied into the colour (0 = none)."""
    s = bpy.context.scene
    s.cycles.samples = samples
    imgs = {}
    # Bake each object on its own patch of space: parts modelled on top of one another (variants, or
    # limbs that tuck into a body) must not shadow each other's ambient occlusion.
    others = [o for o in s.objects if o.type == 'MESH' and o not in objs]
    hidden = [(o, o.hide_render) for o in others]
    for o in others: o.hide_render = True
    home = [o.location.copy() for o in objs]
    if spread:
        for i, o in enumerate(objs): o.location.x += 40.0 * (i + 1)
    bpy.context.view_layer.update()
    select(objs)
    def target(img):
        for o in objs:
            for slot in o.material_slots:
                nt = slot.material.node_tree
                t = nt.nodes.get('_bake') or nt.nodes.new('ShaderNodeTexImage')
                t.name = '_bake'; t.image = img
                nt.nodes.active = t
    def run(kind, key, colorspace='sRGB', **kw):
        img = bpy.data.images.new(f'{name}_{key}', size, size, alpha=False)
        img.colorspace_settings.name = colorspace
        target(img)
        b = s.render.bake
        b.use_pass_direct = False; b.use_pass_indirect = False; b.use_pass_color = True
        b.use_selected_to_active = False; b.use_clear = True
        bpy.ops.object.bake(type=kind, margin=margin, **kw)
        imgs[key] = img
    if 'color' in want:
        run('DIFFUSE', 'color')
        if ao > 0:
            run('AO', '_ao', 'Non-Color')
            c = pixels(imgs['color']); a = pixels(imgs.pop('_ao'))
            k = 1 - ao * (1 - np.clip(a[..., :3], 0, 1))
            c[..., :3] *= k
            set_pixels(imgs['color'], c)
    if 'normal' in want:
        run('NORMAL', 'normal', 'Non-Color')
    if 'rough' in want:
        run('ROUGHNESS', 'rough', 'Non-Color')
    if 'emit' in want:
        run('EMIT', 'emit')
    for o, loc in zip(objs, home): o.location = loc
    for o, h in hidden: o.hide_render = h
    bpy.context.view_layer.update()
    return imgs


def baked_material(name, imgs, roughness=0.8, metallic=0.0, normal_strength=1.0):
    """The glTF-ready material: baked images straight into a Principled BSDF."""
    m, nt, bsdf = new_mat(name)
    if 'color' in imgs:
        t = node(nt, 'ShaderNodeTexImage'); t.image = imgs['color']
        nt.links.new(t.outputs['Color'], bsdf.inputs['Base Color'])
    if 'normal' in imgs:
        t = node(nt, 'ShaderNodeTexImage'); t.image = imgs['normal']
        nm = node(nt, 'ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = normal_strength
        nt.links.new(t.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    if 'rough' in imgs:
        # glTF packs roughness in G and metalness in B of one texture.
        t = node(nt, 'ShaderNodeTexImage'); t.image = imgs['rough']
        sep = node(nt, 'ShaderNodeSeparateColor')
        nt.links.new(t.outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
        nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    else:
        bsdf.inputs['Roughness'].default_value = roughness
        bsdf.inputs['Metallic'].default_value = metallic
    return m


def set_material(objs, m):
    for o in objs:
        o.data.materials.clear()
        o.data.materials.append(m)


def export_glb(name, objs, quality=82):
    select(objs)
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True,
        export_image_format='WEBP', export_image_quality=quality,
        export_apply=True, export_yup=True, export_animations=False,
        export_tangents=False, export_normals=True, export_texcoords=True,
        export_materials='EXPORT', export_cameras=False, export_lights=False,
    )
    print(f'[export] {name}.glb {os.path.getsize(path) / 1024:.0f} KB, {tris(objs)} tris')
    return path


def preview(path, look_at=(0, 0, 1), dist=8, az=35, el=18, res=(720, 720), samples=24, ground=True, lens=50):
    """A quick sunlit render of whatever is in the scene, for checking the look."""
    s = bpy.context.scene
    extra = []
    w = bpy.data.worlds.new('pv'); s.world = w
    nt = w.node_tree
    bg = next(n for n in nt.nodes if n.bl_idname == 'ShaderNodeBackground')
    bg.inputs['Color'].default_value = (0.62, 0.76, 0.95, 1); bg.inputs['Strength'].default_value = 1.0
    sun = bpy.data.objects.new('pv_sun', bpy.data.lights.new('pv_sun', 'SUN')); link(sun); extra.append(sun)
    sun.data.energy = 4.0; sun.data.angle = math.radians(3)
    sun.rotation_euler = Euler((math.radians(50), 0, math.radians(-40)))
    if ground:
        bpy.ops.mesh.primitive_plane_add(size=60)
        g = bpy.context.object; extra.append(g)
        m, nt2, bsdf = new_mat('pv_ground'); bsdf.inputs['Base Color'].default_value = (0.9, 0.93, 0.97, 1); bsdf.inputs['Roughness'].default_value = 0.9
        g.data.materials.append(m)
    cam = bpy.data.objects.new('pv_cam', bpy.data.cameras.new('pv_cam')); link(cam); extra.append(cam)
    cam.data.lens = lens
    t = Vector(look_at); a, e = math.radians(az), math.radians(el)
    cam.location = t + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
    cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler()
    s.camera = cam
    s.render.resolution_x, s.render.resolution_y = res
    s.render.film_transparent = False
    s.cycles.samples = samples
    s.cycles.transparent_max_bounces = 64
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    for o in extra:
        bpy.data.objects.remove(o, do_unlink=True)


# ---------- node-graph shorthand ----------
def _in(nt, sock, v):
    if isinstance(v, bpy.types.NodeSocket):
        nt.links.new(v, sock)
    elif v is not None:
        if isinstance(v, (tuple, list)) and len(v) == 3 and len(sock.default_value) == 4:
            v = (*v, 1)
        sock.default_value = v


def fmath(nt, op, a, b=None, c=None, clamp=False):
    n = nt.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
    _in(nt, n.inputs[0], a)
    if b is not None: _in(nt, n.inputs[1], b)
    if c is not None: _in(nt, n.inputs[2], c)
    return n.outputs[0]


def cmix(nt, fac, a, b, blend='MIX'):
    n = nt.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = blend
    _in(nt, n.inputs[0], fac); _in(nt, n.inputs[6], a); _in(nt, n.inputs[7], b)
    return n.outputs[2]


def ramp(nt, fac, stops, interp='LINEAR'):
    n = nt.nodes.new('ShaderNodeValToRGB'); cr = n.color_ramp; cr.interpolation = interp
    while len(cr.elements) < len(stops):
        cr.elements.new(0.5)
    for e, (pos, col) in zip(cr.elements, stops):
        e.position = pos
        e.color = (col, col, col, 1) if isinstance(col, (int, float)) else (*col[:3], 1)
    _in(nt, n.inputs[0], fac)
    return n.outputs[0]


def coords(nt, kind='Object', scale=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0)):
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = scale; mp.inputs['Location'].default_value = loc; mp.inputs['Rotation'].default_value = rot
    nt.links.new(tc.outputs[kind], mp.inputs['Vector'])
    return mp.outputs[0]


def noise(nt, vec, scale=5.0, detail=4.0, rough=0.55, distortion=0.0):
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail
    n.inputs['Roughness'].default_value = rough; n.inputs['Distortion'].default_value = distortion
    if vec is not None: nt.links.new(vec, n.inputs['Vector'])
    return n.outputs[0], n.outputs[1]


def voronoi(nt, vec, scale=5.0, feature='F1', randomness=1.0):
    n = nt.nodes.new('ShaderNodeTexVoronoi'); n.feature = feature
    n.inputs['Scale'].default_value = scale; n.inputs['Randomness'].default_value = randomness
    if vec is not None: nt.links.new(vec, n.inputs['Vector'])
    return n.outputs['Distance']


def attr(nt, name):
    n = nt.nodes.new('ShaderNodeAttribute'); n.attribute_name = name
    return n.outputs['Fac'], n.outputs['Color']


def bump(nt, bsdf, height, strength=0.5, distance=0.02):
    n = nt.nodes.new('ShaderNodeBump')
    n.inputs['Strength'].default_value = strength; n.inputs['Distance'].default_value = distance
    _in(nt, n.inputs['Height'], height)
    nt.links.new(n.outputs['Normal'], bsdf.inputs['Normal'])
    return n


def set_attr(o, name, values):
    """A per-vertex float stored as a grey colour attribute (so it survives modifiers and decimation)."""
    me = o.data
    a = me.color_attributes.get(name) or me.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
    v = np.asarray(values, np.float32)
    a.data.foreach_set('color', np.stack([v, v, v, np.ones_like(v)], 1).reshape(-1))


def vcoords(o):
    a = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', a)
    return a.reshape(-1, 3)


def vnormals(o):
    a = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('normal', a)
    return a.reshape(-1, 3)


def set_vcoords(o, a):
    o.data.vertices.foreach_set('co', np.asarray(a, np.float32).reshape(-1)); o.data.update()


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def relax(o, weight, iterations=6, factor=0.5):
    """Laplacian smoothing, per-vertex weighted."""
    me = o.data
    e = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', e); e = e.reshape(-1, 2)
    co = vcoords(o).astype(np.float64); w = np.asarray(weight, np.float64)[:, None] * factor
    deg = np.bincount(e.reshape(-1), minlength=len(co))[:, None].astype(np.float64)
    for _ in range(iterations):
        acc = np.zeros_like(co)
        np.add.at(acc, e[:, 0], co[e[:, 1]]); np.add.at(acc, e[:, 1], co[e[:, 0]])
        co = co * (1 - w) + (acc / np.maximum(deg, 1)) * w
    set_vcoords(o, co)


def decimate(o, ratio=None, tris_target=None):
    if tris_target:
        ratio = min(1.0, tris_target / max(1, tris([o])))
    m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = ratio
    apply_mods(o)


def displace(o, kind='CLOUDS', strength=0.2, size=0.6, **kw):
    t = bpy.data.textures.new('d', kind)
    if hasattr(t, 'noise_scale'): t.noise_scale = size
    for k, v in kw.items(): setattr(t, k, v)
    m = o.modifiers.new('disp', 'DISPLACE'); m.texture = t; m.strength = strength; m.texture_coords = 'LOCAL'
    apply_mods(o)


def bounds(objs):
    pts = []
    for o in objs:
        for c in o.bound_box:
            pts.append(o.matrix_world @ Vector(c))
    lo = Vector((min(p[i] for p in pts) for i in range(3))); hi = Vector((max(p[i] for p in pts) for i in range(3)))
    return lo, hi


def sheet(path, groups, az=(35, 215), el=16, res=520, samples=20):
    """A contact sheet: each group of objects rendered alone from each angle, framed to fit."""
    from PIL import Image
    s = bpy.context.scene
    everything = [o for o in s.objects if o.type == 'MESH']
    w = bpy.data.worlds.new('pv'); s.world = w
    bg = next(n for n in w.node_tree.nodes if n.bl_idname == 'ShaderNodeBackground')
    bg.inputs['Color'].default_value = (0.55, 0.7, 0.95, 1); bg.inputs['Strength'].default_value = 0.55
    sun = link(bpy.data.objects.new('pv_sun', bpy.data.lights.new('pv_sun', 'SUN')))
    sun.data.energy = 2.6; sun.data.angle = math.radians(3); sun.rotation_euler = Euler((math.radians(52), 0, math.radians(-35)))
    bpy.ops.mesh.primitive_plane_add(size=80); g = bpy.context.object
    m, nt2, bsdf = new_mat('pv_ground'); bsdf.inputs['Base Color'].default_value = (0.72, 0.76, 0.82, 1); bsdf.inputs['Roughness'].default_value = 0.9
    g.data.materials.append(m)
    cam = link(bpy.data.objects.new('pv_cam', bpy.data.cameras.new('pv_cam'))); cam.data.lens = 70; s.camera = cam
    s.render.resolution_x = s.render.resolution_y = res
    s.render.film_transparent = False; s.cycles.samples = samples; s.cycles.transparent_max_bounces = 64
    tiles = []
    for grp in groups:
        for o in everything: o.hide_render = o not in grp
        lo, hi = bounds(grp); c = (lo + hi) / 2; size = (hi - lo).length
        g.location.z = lo.z if lo.z > -0.3 else 0
        for a_deg in az:
            a, e = math.radians(a_deg), math.radians(el)
            cam.location = c + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * size * 2.3
            cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
            p = os.path.join(TMP, '_tile.png'); s.render.filepath = p
            bpy.ops.render.render(write_still=True)
            tiles.append(Image.open(p).convert('RGB').copy())
    for o in everything: o.hide_render = False
    for o in (sun, g, cam): bpy.data.objects.remove(o, do_unlink=True)
    cols = len(az) * (2 if len(groups) > 3 else 1)
    rows = (len(tiles) + cols - 1) // cols
    out = Image.new('RGB', (cols * res, rows * res))
    for i, t in enumerate(tiles): out.paste(t, ((i % cols) * res, (i // cols) * res))
    out.save(path)


# ---------- modelling shorthand ----------
def loft(name, secs, k=12, axis='z', caps=True):
    """Skin a run of elliptical rings. secs: (x, y, z, ra, rb[, squareness]); rings lie across `axis`.
    squareness 2 is an ellipse, larger values square the section off."""
    V, F = [], []
    for s in secs:
        x, y, z, ra, rb = s[:5]; n = s[5] if len(s) > 5 else 2.0
        for j in range(k):
            a = j / k * math.tau; c, si = math.cos(a), math.sin(a)
            r = 1.0 / (abs(c) ** n + abs(si) ** n) ** (1.0 / n)
            u, w = ra * c * r, rb * si * r
            V.append({'z': (x + u, y + w, z), 'y': (x + u, y, z + w), 'x': (x, y + u, z + w)}[axis])
    for i in range(len(secs) - 1):
        for j in range(k):
            F.append((i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j))
    if caps:
        for i, rev in ((0, True), (len(secs) - 1, False)):
            c = len(V); V.append(tuple(secs[i][:3]))
            for j in range(k):
                a, b = i * k + j, i * k + (j + 1) % k
                F.append((b, a, c) if rev else (a, b, c))
    o = mesh_obj(name, V, F)
    fix_normals(o)
    return o


def fix_normals(o):
    select([o]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')


def box(name, size, loc, bevel=0.0, rot=(0, 0, 0), segs=2):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object; o.name = name; o.scale = size
    select([o]); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        m = o.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = segs; apply_mods(o)
    return o


def ball(name, radius, loc, scale=(1, 1, 1), segs=12, rings=8):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=radius, location=loc)
    o = bpy.context.object; o.name = name; o.scale = scale
    return o


def cyl(name, radius, p0, p1, verts=8, r2=None):
    p0, p1 = Vector(p0), Vector(p1); d = p1 - p0
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=radius, radius2=radius if r2 is None else r2, depth=d.length, location=(p0 + p1) / 2)
    o = bpy.context.object; o.name = name
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    return o


def freeze(o):
    """Bake the object's transform into its mesh (origin back at the world origin)."""
    select([o]); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o


def subsurf(o, levels=1):
    m = o.modifiers.new('s', 'SUBSURF'); m.levels = levels; apply_mods(o); return o


def set_origin(o, p):
    """Move the pivot to world point p without moving the mesh."""
    freeze(o)
    p = Vector(p)
    co = vcoords(o) - np.array(p, np.float32); set_vcoords(o, co)
    o.location = p
    bpy.context.view_layer.update()
    return o


def parent(child, par):
    """Parent with plain local translations (no hidden inverse matrix), so the glTF nodes come out clean."""
    bpy.context.view_layer.update()
    w = child.matrix_world.translation.copy(); pw = par.matrix_world.translation.copy()
    child.parent = par; child.matrix_parent_inverse = Matrix.Identity(4)
    child.location = w - pw
    bpy.context.view_layer.update()
    return child


def empty(name, loc=(0, 0, 0)):
    o = link(bpy.data.objects.new(name, None)); o.location = loc
    bpy.context.view_layer.update()
    return o


def _cattr(o, name, default):
    me = o.data
    a = me.color_attributes.get(name)
    if a is None:
        a = me.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.tile(np.array(default, np.float32), len(me.vertices)))
    return a


def paint(o, color=None, rough=None, metal=None, fab=None, mask=None):
    """Per-vertex colour ('col') and surface values ('pbr': R roughness, G metalness, B cloth-bump amount).
    mask: boolean per vertex, or a function of the Nx3 world-space coordinates."""
    n = len(o.data.vertices)
    if callable(mask):
        co = vcoords(o); mw = np.array(o.matrix_world)
        mask = mask(co @ mw[:3, :3].T + mw[:3, 3])
    sel = np.ones(n, bool) if mask is None else np.asarray(mask, bool)
    ca = _cattr(o, 'col', (0.5, 0.5, 0.5, 1)); pa = _cattr(o, 'pbr', (0.8, 0, 0, 1))
    c = np.empty(n * 4, np.float32); ca.data.foreach_get('color', c); c = c.reshape(-1, 4)
    p = np.empty(n * 4, np.float32); pa.data.foreach_get('color', p); p = p.reshape(-1, 4)
    if color is not None: c[sel, :3] = color
    if rough is not None: p[sel, 0] = rough
    if metal is not None: p[sel, 1] = metal
    if fab is not None: p[sel, 2] = fab
    ca.data.foreach_set('color', c.reshape(-1)); pa.data.foreach_set('color', p.reshape(-1))
    return o


def srgb(h):
    """0xRRGGBB (as on screen) to the linear colour Blender works in."""
    c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], np.float64) / 255
    return tuple(np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4))


def painted_material(name='painted', wrinkle=30.0, weave=900.0, tint_noise=0.18):
    """Reads the paint() attributes: colour with a little mottling, roughness, metalness, and a cloth
    bump (creases plus weave) wherever the cloth amount is set."""
    m, nt, bsdf = new_mat(name)
    _, col = attr(nt, 'col'); _, pbr = attr(nt, 'pbr')
    sep = node(nt, 'ShaderNodeSeparateColor'); nt.links.new(pbr, sep.inputs[0])
    v = coords(nt, 'Object')
    mott = noise(nt, v, 40, 4)[0]
    k = fmath(nt, 'ADD', 1 - tint_noise / 2, fmath(nt, 'MULTIPLY', fmath(nt, 'SUBTRACT', mott, 0.5), tint_noise))
    sc = node(nt, 'ShaderNodeVectorMath', operation='SCALE'); nt.links.new(col, sc.inputs[0]); nt.links.new(k, sc.inputs['Scale'])
    nt.links.new(sc.outputs[0], bsdf.inputs['Base Color'])
    nt.links.new(sep.outputs[0], bsdf.inputs['Roughness']); nt.links.new(sep.outputs[1], bsdf.inputs['Metallic'])
    crease = noise(nt, v, wrinkle, 3, 0.5, 0.6)[0]
    wv = noise(nt, v, weave, 1)[0]
    h = fmath(nt, 'MULTIPLY', fmath(nt, 'ADD', crease, fmath(nt, 'MULTIPLY', wv, 0.25)), sep.outputs[2])
    bump(nt, bsdf, h, 0.6, 0.012)
    return m


def bake_orm(objs, size, name, samples=8, margin=6):
    """Roughness in G and metalness in B (the glTF layout), R left white."""
    s = bpy.context.scene
    rough = bake_set(objs, size, name + '_r', want=('rough',), samples=samples, margin=margin)['rough']
    # Metalness has no bake pass: route whatever feeds each Metallic input through an emission shader.
    undo = []
    for o in objs:
        for slot in o.material_slots:
            nt = slot.material.node_tree
            if nt.nodes.get('_metal_emit'): continue
            bsdf = next(n for n in nt.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled')
            out = next(n for n in nt.nodes if n.bl_idname == 'ShaderNodeOutputMaterial')
            em = nt.nodes.new('ShaderNodeEmission'); em.name = '_metal_emit'
            mi = bsdf.inputs['Metallic']
            if mi.is_linked: nt.links.new(mi.links[0].from_socket, em.inputs['Color'])
            else: em.inputs['Color'].default_value = (mi.default_value,) * 3 + (1,)
            nt.links.new(em.outputs[0], out.inputs['Surface'])
            undo.append((nt, bsdf, out, em))
    metal = bake_set(objs, size, name + '_m', want=('emit',), samples=samples, margin=margin)['emit']
    for nt, bsdf, out, em in undo:
        nt.links.new(bsdf.outputs[0], out.inputs['Surface']); nt.nodes.remove(em)
    r = pixels(rough); mt = pixels(metal)
    img = bpy.data.images.new(name + '_orm', size, size, alpha=False); img.colorspace_settings.name = 'Non-Color'
    out = np.ones_like(r); out[..., 1] = r[..., 0]; out[..., 2] = np.clip(mt[..., 0], 0, 1)
    set_pixels(img, out)
    return img


def finish(objs, name, size, ao=0.5, orm=True, normal_strength=1.0, roughness=0.8, angle=66, samples=24):
    """Unwrap a set of parts into one layout, bake their materials, and give them the single baked material."""
    unwrap(objs, angle=angle)
    imgs = bake_set(objs, size, name, ao=ao, samples=samples)
    if orm:
        imgs['rough'] = bake_orm(objs, size, name)
    set_material(objs, baked_material(name, imgs, roughness=roughness, normal_strength=normal_strength))
    return imgs


def cut(o, point, normal, cap=False):
    """Slice the mesh with a plane and throw away the side the normal points to."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=Vector(point), plane_no=Vector(normal).normalized(), clear_outer=True)
    if cap:
        edges = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
        if edges: bmesh.ops.holes_fill(bm, edges=edges)
    bm.to_mesh(o.data); bm.free(); o.data.update()
    return o


def wcoords(o):
    co = vcoords(o); mw = np.array(o.matrix_world)
    return co @ mw[:3, :3].T + mw[:3, 3]


def blend(o, color, weight):
    """Mix the painted colour toward `color` by a per-vertex weight (array, or function of world coords)."""
    n = len(o.data.vertices)
    w = weight(wcoords(o)) if callable(weight) else np.asarray(weight)
    w = np.clip(w, 0, 1)[:, None]
    ca = _cattr(o, 'col', (0.5, 0.5, 0.5, 1))
    c = np.empty(n * 4, np.float32); ca.data.foreach_get('color', c); c = c.reshape(-1, 4)
    c[:, :3] = c[:, :3] * (1 - w) + np.array(color, np.float32) * w
    ca.data.foreach_set('color', c.reshape(-1))
    return o


def fur_material(name, along='y', strand=70.0, clump=7.0, depth=0.03, contrast=0.5):
    """Fur for baking: colour from paint() broken into clumps and streaks, and a bump of strands lying
    along one axis. The 'pbr' B channel says how furry a vertex is (0 on noses, claws and skin)."""
    m, nt, bsdf = new_mat(name)
    _, col = attr(nt, 'col'); _, pbr = attr(nt, 'pbr')
    sep = node(nt, 'ShaderNodeSeparateColor'); nt.links.new(pbr, sep.inputs[0])
    s = [strand, strand, strand]; s['xyz'.index(along)] = strand * 0.09
    v = coords(nt, 'Object', scale=tuple(s)); vc = coords(nt, 'Object')
    st = noise(nt, v, 1.0, 3, 0.6)[0]
    cl = noise(nt, vc, clump, 3, 0.55)[0]
    k = fmath(nt, 'ADD', fmath(nt, 'MULTIPLY', fmath(nt, 'SUBTRACT', cl, 0.5), contrast), fmath(nt, 'MULTIPLY', fmath(nt, 'SUBTRACT', st, 0.5), contrast * 0.8))
    k = fmath(nt, 'ADD', 1.0, fmath(nt, 'MULTIPLY', k, sep.outputs[2]))
    sc = node(nt, 'ShaderNodeVectorMath', operation='SCALE'); nt.links.new(col, sc.inputs[0]); nt.links.new(k, sc.inputs['Scale'])
    nt.links.new(sc.outputs[0], bsdf.inputs['Base Color'])
    nt.links.new(sep.outputs[0], bsdf.inputs['Roughness'])
    h = fmath(nt, 'MULTIPLY', fmath(nt, 'ADD', fmath(nt, 'MULTIPLY', st, 0.7), fmath(nt, 'MULTIPLY', cl, 0.5)), sep.outputs[2])
    bump(nt, bsdf, h, 1.0, depth)
    return m


def shag(o, strength=0.05, size=0.12, levels=1):
    """Roughen the silhouette the way a coat of fur does."""
    if levels: subsurf(o, levels)
    displace(o, 'CLOUDS', strength, size, noise_depth=2)
    return o


# ---------- creatures: flesh on a skeleton ----------
def tube(name, pts, ra, rb, k=14, ref=(1, 0, 0)):
    """A closed tube through pts. At each point the section is an ellipse: half-width ra along `ref`
    (squared up to the path) and rb across it. Used for limbs, necks and muzzles laid along bones."""
    pts = [np.array(p, float) for p in pts]; n = len(pts)
    ra = [ra] * n if np.isscalar(ra) else ra; rb = [rb] * n if np.isscalar(rb) else rb
    V, F = [], []
    for i, p in enumerate(pts):
        t = pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]; t /= np.linalg.norm(t)
        u = np.array(ref, float) - t * np.dot(ref, t); u /= np.linalg.norm(u)
        w = np.cross(t, u)
        for j in range(k):
            a = j / k * math.tau
            V.append(p + u * (ra[i] * math.cos(a)) + w * (rb[i] * math.sin(a)))
    for i in range(n - 1):
        for j in range(k):
            F.append((i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j))
    for i, end in ((0, pts[0]), (n - 1, pts[-1])):
        c = len(V); V.append(end)
        F += [(i * k + j, i * k + (j + 1) % k, c) for j in range(k)]
    o = mesh_obj(name, V, F); fix_normals(o)
    return o


def ellipsoid(name, center, radii, rot=(0, 0, 0), segs=18, rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=1, location=center, rotation=rot)
    o = bpy.context.object; o.name = name; o.scale = radii
    return freeze(o)


def fuse(objs, name, voxel, smooth=6, factor=0.6):
    """Melt overlapping closed shapes into one watertight skin, the way muscle masses share one hide."""
    o = join(objs, name)
    m = o.modifiers.new('fuse', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; m.adaptivity = 0
    apply_mods(o)
    if smooth:
        m = o.modifiers.new('sm', 'SMOOTH'); m.factor = factor; m.iterations = smooth
        apply_mods(o)
    for a in list(o.data.color_attributes): o.data.color_attributes.remove(a)
    shade(o)
    return o


def make_rig(name, bones):
    """bones: [(name, head, tail, parent or None)] in world space. Returns the armature object."""
    arm = bpy.data.armatures.new(name); ao = link(bpy.data.objects.new(name, arm))
    select([ao]); bpy.ops.object.mode_set(mode='EDIT')
    for bname, head, tail, par in bones:
        eb = arm.edit_bones.new(bname); eb.head = head; eb.tail = tail; eb.roll = 0
        if par: eb.parent = arm.edit_bones[par]; eb.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    return ao


def skin(mesh, rig, rigid=None):
    """Bind a mesh to the rig: one bone (rigid) or heat-map weights, checked and patched so every
    vertex follows something."""
    names = [b.name for b in rig.data.bones]
    if rigid:
        g = mesh.vertex_groups.new(name=rigid); g.add(range(len(mesh.data.vertices)), 1.0, 'REPLACE')
        mesh.parent = rig; mesh.matrix_parent_inverse = rig.matrix_world.inverted()
        mod = mesh.modifiers.new('rig', 'ARMATURE'); mod.object = rig
        return
    select([mesh, rig], rig)
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    loose = [v.index for v in mesh.data.vertices if not any(mesh.vertex_groups[g.group].name in names and g.weight > 1e-4 for g in v.groups)]
    if loose:
        # Heat weighting gave up on these: hand them to the nearest bone.
        co = wcoords(mesh); mw = rig.matrix_world
        segs = [(b.name, np.array(mw @ b.head_local), np.array(mw @ b.tail_local)) for b in rig.data.bones]
        for i in loose:
            best, bd = None, 1e9
            for bn, h, t in segs:
                d = t - h; u = np.clip(np.dot(co[i] - h, d) / np.dot(d, d), 0, 1); dist = np.linalg.norm(co[i] - (h + d * u))
                if dist < bd: best, bd = bn, dist
            (mesh.vertex_groups.get(best) or mesh.vertex_groups.new(name=best)).add([i], 1.0, 'REPLACE')
    print(f'[skin] {mesh.name}: {len(mesh.data.vertices)} verts, {len(loose)} patched')


def export_rigged(name, rig, meshes, quality=86):
    select(meshes + [rig])
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True,
        export_image_format='WEBP', export_image_quality=quality,
        export_apply=False, export_yup=True, export_animations=False, export_skins=True,
        export_tangents=False, export_normals=True, export_texcoords=True,
        export_materials='EXPORT', export_cameras=False, export_lights=False,
    )
    print(f'[export] {name}.glb {os.path.getsize(path) / 1024:.0f} KB, {tris(meshes)} tris, {len(rig.data.bones)} bones')


def pose(rig, angles):
    """angles: {bone: (x, y, z) radians about the WORLD axes}, applied on top of the rest pose. For previews."""
    from mathutils import Quaternion
    bpy.context.view_layer.update()
    for bname, e in angles.items():
        pb = rig.pose.bones[bname]
        rw = (rig.matrix_world @ pb.bone.matrix_local).to_quaternion()
        d = Euler(e).to_quaternion()
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = rw.inverted() @ d @ rw
    bpy.context.view_layer.update()


def coat(o, thickness, smooth=3, shag=0.0, shag_size=0.05):
    """Fat and fur: push the hide out from the muscle by a per-vertex thickness (a function of the Nx3
    coordinates), settle it, then roughen it into clumps."""
    o.data.update()
    co = vcoords(o); n = vnormals(o)
    t = np.asarray(thickness(co), np.float32)
    set_vcoords(o, co + n * t[:, None])
    if smooth:
        m = o.modifiers.new('sm', 'SMOOTH'); m.factor = 0.5; m.iterations = smooth; apply_mods(o)
    if shag:
        displace(o, 'CLOUDS', shag, shag_size, noise_depth=2)
    return o


def bump3(co, centre, sigma):
    """A soft 0..1 blob of influence around a point (per-axis widths)."""
    d = (co - np.array(centre, np.float32)) / np.array(sigma, np.float32)
    return np.exp(-np.sum(d * d, axis=1))


def near_seg(co, a, b, r):
    """Which points lie within r of the segment a-b."""
    a = np.array(a, np.float32); d = np.array(b, np.float32) - a
    u = np.clip(((co - a) @ d) / float(d @ d), 0, 1)
    return np.linalg.norm(co - (a + u[:, None] * d), axis=1) < r


def firm(mesh, bone, mask):
    """Bind the masked vertices wholly to one bone (paws and feet should not smear along the shin)."""
    idx = [int(i) for i in np.nonzero(mask(wcoords(mesh)))[0]]
    if not idx: return
    for g in mesh.vertex_groups:
        if g.name != bone: g.remove(idx)
    (mesh.vertex_groups.get(bone) or mesh.vertex_groups.new(name=bone)).add(idx, 1.0, 'REPLACE')
