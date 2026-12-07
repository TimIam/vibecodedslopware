# Preview renders of the hero GLBs (re-imported from assets/, so this also checks they load cleanly).
#
#   blender --background --factory-startup --python the-endgame-is-3d/blender/heroes_preview.py -- <outdir> [mode]
#
# mode: lineup (all nine, idle, from the game's 3/4 camera and a closer front view) | poses (every clip's key
# pose for every class, one sheet per clip) | all (default). Toon-ish Eevee: 3-step ramp + inverted-hull outline.

import bpy, math, os, sys, json
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.normpath(os.path.join(HERE, '..', 'assets'))
CLASSES = ['warrior', 'priest', 'druid', 'rogue', 'berserker', 'paladin', 'mage', 'warlock', 'hunter']
CLIPS = ['idle', 'walk', 'run', 'attack_melee', 'attack_ranged', 'cast', 'heal', 'stunned', 'death']

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else os.path.join(HERE, '..', '_preview')
MODE = argv[1] if len(argv) > 1 else 'all'
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
report = {}


def toonify(mat, outline):
    if mat.get('toon'):
        return
    mat['toon'] = 1
    nt = mat.node_tree
    old = nt.nodes.get('Principled BSDF')
    col = tuple(old.inputs['Base Color'].default_value)
    emis = old.inputs['Emission Strength'].default_value if 'Emission Strength' in old.inputs else 0
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    if emis > 0:
        e = nt.nodes.new('ShaderNodeEmission')
        e.inputs['Color'].default_value = col
        e.inputs['Strength'].default_value = 1.6
        nt.links.new(e.outputs[0], out.inputs[0])
    else:
        d = nt.nodes.new('ShaderNodeBsdfDiffuse')
        d.inputs['Color'].default_value = (1, 1, 1, 1)
        s2r = nt.nodes.new('ShaderNodeShaderToRGB')
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.interpolation = 'EASE'
        el = ramp.color_ramp.elements
        el[0].position, el[0].color = 0.0, (0.52, 0.5, 0.62, 1)
        el[1].position, el[1].color = 0.95, (1.08, 1.04, 0.95, 1)
        mid = el.new(0.12); mid.color = (0.72, 0.7, 0.78, 1)
        m2 = el.new(0.3); m2.color = (0.98, 0.96, 0.92, 1)
        mix = nt.nodes.new('ShaderNodeMixRGB')
        mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 1
        mix.inputs[1].default_value = col
        e = nt.nodes.new('ShaderNodeEmission')
        nt.links.new(d.outputs[0], s2r.inputs[0])
        nt.links.new(s2r.outputs[0], ramp.inputs[0])
        nt.links.new(ramp.outputs[0], mix.inputs[2])
        nt.links.new(mix.outputs[0], e.inputs[0])
        nt.links.new(e.outputs[0], out.inputs[0])


def outline_mat():
    m = bpy.data.materials.get('outline')
    if m:
        return m
    m = bpy.data.materials.new('outline')
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    e = nt.nodes.new('ShaderNodeEmission')
    e.inputs['Color'].default_value = (0.06, 0.035, 0.025, 1)
    nt.links.new(e.outputs[0], out.inputs[0])
    m.use_backface_culling = True
    return m


def load(cls):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ASSETS, 'hero_%s.glb' % cls))
    new = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in new if o.type == 'ARMATURE')
    mesh = next(o for o in new if o.type == 'MESH')
    acts = sorted(a.name for a in bpy.data.actions if a.name.startswith(tuple(CLIPS)))
    for m in mesh.data.materials:
        m.use_backface_culling = False
        toonify(m, True)
    om = outline_mat()
    mesh.data.materials.append(om)
    sol = mesh.modifiers.new('outline', 'SOLIDIFY')
    sol.thickness = 0.07
    sol.offset = 1.0
    sol.use_flip_normals = True
    sol.material_offset = len(mesh.data.materials) - 1
    sol.use_rim = False
    root = arm
    while root.parent:
        root = root.parent
    # collect clips found on this rig (the importer names actions <clip> or <clip>_<object>)
    clips = {}
    for a in bpy.data.actions:
        for c in CLIPS:
            if a.name == c or a.name.startswith(c + '_') or a.name.startswith(c + '.'):
                if a.get('_owner') in (None, cls):
                    pass
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    return root, arm, mesh, tris, [m.name for m in mesh.data.materials]


def set_clip(arm, clip, frame):
    ad = arm.animation_data
    # the importer leaves every clip as an NLA track; pick the action by name
    cands = [a for a in bpy.data.actions if a.name == clip or a.name.startswith(clip + '_') or a.name.startswith(clip + '.')]
    want = None
    for a in cands:
        for tr in ad.nla_tracks:
            for st in tr.strips:
                if st.action == a:
                    want = a
    if want is None:
        return False
    for tr in ad.nla_tracks:
        tr.mute = True
    ad.action = want
    if hasattr(ad, 'action_slot') and want.slots:
        ad.action_slot = want.slots[0]
    sc.frame_set(int(frame))
    return True


def stage():
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.62, 0.78, 0.88, 1)
    bg.inputs[1].default_value = 0.9
    bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, 0))
    g = bpy.context.object
    gm = bpy.data.materials.new('ground')
    gm.use_nodes = True
    gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.2, 0.42, 0.12, 1)
    gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1
    g.data.materials.append(gm)
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = 3.2
    sun.color = (1.0, 0.95, 0.84)
    sun.angle = math.radians(8)
    so = bpy.data.objects.new('sun', sun)
    so.rotation_euler = (math.radians(50), math.radians(-12), math.radians(-35))
    sc.collection.objects.link(so)
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.film_transparent = False
    sc.view_settings.view_transform = 'Standard'


def cam(loc, target, lens=50, ortho=None):
    c = bpy.data.cameras.new('cam')
    if ortho:
        c.type = 'ORTHO'
        c.ortho_scale = ortho
    c.lens = lens
    o = bpy.data.objects.new('cam', c)
    sc.collection.objects.link(o)
    o.location = loc
    d = Vector(target) - Vector(loc)
    o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.camera = o
    return o


def render(path, w, h):
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


stage()
rigs = {}
roots = {}


def face_all(deg):
    for r in roots.values():
        r.rotation_mode = 'XYZ'
        r.rotation_euler = (r.rotation_euler.x, r.rotation_euler.y, math.radians(deg))

for i, cls in enumerate(CLASSES):
    root, arm, mesh, tris, mats = load(cls)
    root.location = ((i - 4) * 9.0, 0, 0)
    rigs[cls] = arm
    roots[cls] = root
    report[cls] = {'tris': tris, 'bones': len(arm.data.bones), 'materials': mats}
report['actions'] = sorted(a.name for a in bpy.data.actions)
with open(os.path.join(OUT, 'import_report.json'), 'w') as f:
    json.dump(report, f, indent=1)

if MODE in ('lineup', 'all'):
    for cls, arm in rigs.items():
        set_clip(arm, 'idle', 0)
    face_all(-70)
    cam((0, -115, 16), (0, 0, 3.6), lens=50)
    render(os.path.join(OUT, 'lineup_front.png'), 2600, 560)
    face_all(110)
    cam((0, -115, 16), (0, 0, 3.6), lens=50)
    render(os.path.join(OUT, 'lineup_back.png'), 2600, 560)
    face_all(-30)
    # the game's camera: about 55 degrees down, from the south (Blender -Y = world south = three +Z)
    cam((0, -88, 120), (0, 0, 2), lens=50)
    render(os.path.join(OUT, 'lineup_game.png'), 1600, 500)
    face_all(0)
    cam((60, -70, 45), (0, 0, 3.0), lens=45)
    render(os.path.join(OUT, 'lineup_side.png'), 1600, 700)

if MODE in ('poses', 'all'):
    KEY = {'idle': 24, 'walk': 6, 'run': 4, 'attack_melee': 9, 'attack_ranged': 10, 'cast': 8, 'heal': 8,
           'stunned': 6, 'death': 24}
    for clip in (argv[2].split(',') if len(argv) > 2 else CLIPS):
        for cls, arm in rigs.items():
            set_clip(arm, clip, KEY[clip])
        face_all(-50)
        cam((0, -115, 18), (0, 0, 3.4), lens=50)
        render(os.path.join(OUT, 'pose_%s.png' % clip), 2600, 600)

print('PREVIEW DONE', json.dumps({k: v['tris'] for k, v in report.items() if k != 'actions'}))
