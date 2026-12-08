# Re-imports assets/boss.glb into an empty scene, checks the clips and bones, and renders Eevee look-dev sheets with
# the toon preview materials from common.py:
#   turnaround.png  - eight 3/4 top-down views and a side view
#   poses_<n>.png   - key frames of every clip from the game's 3/4 camera
#   game.png        - the boss at game scale in a 320 x 180 field from the demo camera
#
#   blender --background --factory-startup --python the-endgame-is-3d/blender/boss_preview.py -- --out <dir>
#           [--only turn,poses,game] [--clips swipe,stomp]

import bpy
import math
import os
import sys
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common import hex_rgb, toon_material  # noqa: E402

ROOT = os.path.dirname(HERE)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(name, default=None):
    return ARGS[ARGS.index(name) + 1] if name in ARGS else default


OUT = arg('--out', os.path.join(ROOT, 'preview'))
GLB = arg('--glb', os.path.join(ROOT, 'assets', 'boss.glb'))
ONLY = (arg('--only', 'turn,poses,game')).split(',')
os.makedirs(OUT, exist_ok=True)

EXPECT = ['idle', 'walk', 'swipe', 'stomp', 'breath', 'roar', 'shake', 'hit', 'evade_run', 'death']

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=GLB)
arm = next(o for o in sc.objects if o.type == 'ARMATURE')
mesh = next(o for o in sc.objects if o.type == 'MESH')
acts = {a.name: a for a in bpy.data.actions}
print('actions', sorted(acts))


def find_act(n):
    for k, a in acts.items():
        if k == n or k.startswith(n + '_') or k.split('|')[-1] == n:
            return a
    return None


missing = [n for n in EXPECT if not find_act(n)]
print('bones', len(arm.data.bones), [b.name for b in arm.data.bones])
print('mesh tris', sum(len(p.vertices) - 2 for p in mesh.data.polygons), 'materials', [m.name for m in mesh.data.materials])
print('missing clips', missing)
for n in EXPECT:
    a = find_act(n)
    if a:
        print('clip', n, 'frames', tuple(round(x, 2) for x in a.frame_range))
dims = mesh.dimensions
print('mesh dims', tuple(round(x, 2) for x in dims))
assert not missing, missing

# ------------------------------------------------------------------------------------------------ look dev
fps = sc.render.fps
try:
    sc.render.engine = 'BLENDER_EEVEE'
except TypeError:
    sc.render.engine = 'BLENDER_EEVEE_NEXT'
sc.view_settings.view_transform = 'Standard'
sc.render.film_transparent = False
w = bpy.data.worlds.new('W'); sc.world = w
w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Color'].default_value = hex_rgb('#9ec9e2')
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9

for slot in mesh.material_slots:
    m = slot.material
    bc = m.node_tree.nodes['Principled BSDF'].inputs['Base Color']
    if bc.is_linked and bc.links[0].from_node.bl_idname == 'ShaderNodeMix':
        mix = bc.links[0].from_node
        bc.default_value = next(i for i in mix.inputs if i.identifier == 'B_Color').default_value
    slot.material = toon_material(m)
# inverted-hull outline
ol = bpy.data.materials.new('outline'); ol.use_nodes = True
nt = ol.node_tree
for n in list(nt.nodes):
    nt.nodes.remove(n)
em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = hex_rgb('#2a1a14')
o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(em.outputs[0], o.inputs['Surface'])
ol.use_backface_culling = True
mesh.data.materials.append(ol)
sol = mesh.modifiers.new('outline', 'SOLIDIFY')
sol.thickness = 0.22
sol.offset = 1
sol.use_flip_normals = True
sol.use_rim = False
sol.material_offset = len(mesh.data.materials) - 1

# ground
bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, 0))
g = bpy.context.active_object
gm = bpy.data.materials.new('ground'); gm.use_nodes = True
gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = hex_rgb('#7fb069')
gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1
g.data.materials.append(toon_material(gm))
ca = g.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
for d in ca.data:
    d.color = (1, 1, 1, 1)

sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.2; sun.color = hex_rgb('#fff3d6')[:3]
sun.angle = math.radians(8)
so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so)
# key from the upper left of the screen (the camera looks north from the south), i.e. from -X/-Y... in world terms
so.rotation_euler = (math.radians(50), 0, math.radians(-140))

cam_d = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', cam_d); sc.collection.objects.link(cam)
sc.camera = cam
tgt = bpy.data.objects.new('tgt', None); sc.collection.objects.link(tgt)
tc = cam.constraints.new('TRACK_TO'); tc.target = tgt; tc.track_axis = 'TRACK_NEGATIVE_Z'; tc.up_axis = 'UP_Y'


def place_cam(az, el, dist, target=(0, 0, 7), lens=50):
    tgt.location = target
    cam_d.lens = lens
    a, e = math.radians(az), math.radians(el)
    cam.location = Vector(target) + Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e))) * dist


def set_clip(name, frame):
    a = find_act(name)
    ad = arm.animation_data or arm.animation_data_create()
    for tr in ad.nla_tracks:
        tr.mute = True
    ad.action = a
    try:
        if a.slots:
            ad.action_slot = a.slots[0]
    except AttributeError:
        pass
    sc.frame_set(int(frame), subframe=frame - int(frame))


def render(path, res=(480, 360)):
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def sheet(paths, cols, out, labels=None):
    imgs = []
    for p in paths:
        im = bpy.data.images.load(p)
        a = np.array(im.pixels[:], dtype=np.float32).reshape(im.size[1], im.size[0], 4)
        imgs.append(a)
        bpy.data.images.remove(im)
    h, w_ = imgs[0].shape[:2]
    rows = (len(imgs) + cols - 1) // cols
    big = np.ones((rows * h, cols * w_, 4), dtype=np.float32)
    for i, a in enumerate(imgs):
        r, c = i // cols, i % cols
        big[(rows - 1 - r) * h:(rows - r) * h, c * w_:(c + 1) * w_] = a
    out_im = bpy.data.images.new('sheet', cols * w_, rows * h, alpha=True)
    out_im.pixels = big.ravel()
    out_im.filepath_raw = out
    out_im.file_format = 'PNG'
    out_im.save()
    for p in paths:
        os.remove(p)
    print('sheet', out)


tmp = os.path.join(OUT, '_tmp')
os.makedirs(tmp, exist_ok=True)

if 'turn' in ONLY:
    set_clip('idle', 0)
    paths = []
    for i, az in enumerate([-90, -45, 0, 45, 90, 135, 180, 225]):
        place_cam(az, 50, 75)
        p = os.path.join(tmp, f't{i}.png'); render(p); paths.append(p)
    place_cam(-90, 5, 70, (0, 0, 8)); p = os.path.join(tmp, 't8.png'); render(p); paths.append(p)
    place_cam(0, 89, 80, (0, 0, 0)); p = os.path.join(tmp, 't9.png'); render(p); paths.append(p)
    place_cam(-30, 25, 34, (13, 0, 12)); p = os.path.join(tmp, 't10.png'); render(p); paths.append(p)
    place_cam(-120, 40, 60, (0, 0, 8)); p = os.path.join(tmp, 't11.png'); render(p); paths.append(p)
    sheet(paths, 4, os.path.join(OUT, 'turnaround.png'))

if 'poses' in ONLY:
    # times (s) per clip: start, the wind-up, the hit frame, after
    KEYS = {
        'idle': [0, 0.6, 1.2, 1.8], 'walk': [0, 0.167, 0.333, 0.5], 'swipe': [0, 0.12, 0.22, 0.33],
        'stomp': [0.3, 0.6, 0.85, 1.0], 'breath': [0.3, 0.45, 1.2, 2.3], 'roar': [0.3, 0.45, 0.65, 0.9],
        'shake': [0.05, 0.1, 0.15, 0.2], 'hit': [0, 0.05, 0.15, 0.3], 'evade_run': [0, 0.15, 0.3, 0.45],
        'death': [0.4, 0.9, 1.2, 1.8],
    }
    clips = (arg('--clips') or ','.join(KEYS)).split(',')
    paths = []
    az = float(arg('--az', -60))
    for n in clips:
        for t in KEYS[n]:
            set_clip(n, t * fps)
            place_cam(az, float(arg('--el', 50)), float(arg('--dist', 56)), (2, 0, 7))
            p = os.path.join(tmp, f'{n}_{t}.png'); render(p, (360, 270)); paths.append(p)
    half = (len(paths) + 1) // 2 if len(paths) > 20 else len(paths)
    sheet(paths[:half], 4, os.path.join(OUT, 'poses_1.png'))
    if paths[half:]:
        sheet(paths[half:], 4, os.path.join(OUT, 'poses_2.png'))

if 'game' in ONLY:
    # the boss at (160, 98) in a 320x180 field; the demo camera ~55 deg down from the south
    set_clip('walk', 5)
    arm.location = (160, -98, 0)
    arm.rotation_euler = (0, 0, math.radians(20))
    g.location = (160, -90, 0)
    place_cam(-90, 55, 400, (160, -95, 0), 50)
    render(os.path.join(OUT, 'game.png'), (1280, 720))

if 'report' in ONLY:
    # where things are at the hit frames (Blender axes: +X ahead, +Y the boss's left, +Z up)
    arm.location = (0, 0, 0); arm.rotation_euler = (0, 0, 0)

    def at(clip, t, bone, end='head'):
        set_clip(clip, t * fps)
        bpy.context.view_layer.update()
        pb = arm.pose.bones[bone]
        p = arm.matrix_world @ (pb.head if end == 'head' else pb.tail)
        return tuple(round(c, 2) for c in p)
    for t in (0.0, 0.12, 0.22, 0.32, 0.5):
        print('swipe', t, 'paw_FR', at('swipe', t, 'paw_FR', 'tail'))
    for t in (0.5, 0.8, 0.85, 1.05):
        print('stomp', t, 'paw_FL', at('stomp', t, 'paw_FL', 'tail'), 'body', at('stomp', t, 'spine'))
    for t in (0.0, 0.45, 1.2, 2.15):
        print('breath', t, 'mouth', at('breath', t, 'mouth'), 'jaw tip', at('breath', t, 'jaw', 'tail'))
    print('idle mouth', at('idle', 0, 'mouth'))
    for t in (0.0, 0.333):
        print('walk', t, 'feet', [at('walk', t, 'paw_' + L) for L in ('FL', 'FR', 'BL', 'BR')])
