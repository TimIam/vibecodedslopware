# Re-imports assets/boss.glb into an empty scene, checks the meshes, bones and clips, shows a look the way the engine
# must (docs/boss-rig.md: one mesh per slot, limbs by leg count, the Long-neck head offset) and renders Eevee look-dev
# sheets with the toon preview materials from common.py:
#
#   turnaround.png      the look (default unless --look) from eight 3/4 views, the side, the top, a face close-up
#   compare.png         --before <old.glb>: the old boss and this one, tile by tile, and the mean pixel difference
#   slot_<slot>.png     one row per option of the slot on the default body: game 3/4 view, side, front 3/4
#   poses_<n>.png       four key times of every clip from the game's 3/4 camera (rows listed in the log)
#   legs.png            six frames of `walk` for four, six, eight legs and none, from low at the side
#   cow.png             Cow Skin: `fur` white, `fur_spot` dark
#   game.png            the boss at game scale in a 320 x 180 field from the demo camera
#   report              prints where paws and mouths are at the hit frames
#
#   blender --background --factory-startup --python the-endgame-is-3d/blender/boss_preview.py -- --out <dir>
#       [--glb <file>] [--only turn,slots,poses,legs,cow,game,report,compare] [--look head=2,legs=1,neck=3,cow=1]
#       [--slots head,horns] [--clips tail,summon] [--before <old.glb>] [--az -60 --el 50 --dist 56]
#
# It fails if a clip, a bone or a default mesh is missing.

import bpy
import math
import os
import re
import sys
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
sys.path.insert(0, HERE)
from common import hex_rgb, toon_material  # noqa: E402
import boss_parts  # noqa: E402

ROOT = os.path.dirname(HERE)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(name, default=None):
    return ARGS[ARGS.index(name) + 1] if name in ARGS else default


OUT = arg('--out', os.path.join(ROOT, 'preview'))
GLB = arg('--glb', os.path.join(ROOT, 'assets', 'boss.glb'))
BEFORE = arg('--before')
ONLY = (arg('--only', 'turn,slots,poses,legs,cow,game,report')).split(',')
os.makedirs(OUT, exist_ok=True)

EXPECT = ['idle', 'walk', 'swipe', 'stomp', 'breath', 'roar', 'shake', 'hit', 'evade_run', 'death',
          'tail', 'tail_b', 'summon', 'beam_wind', 'beam_hold', 'ice', 'charge_wind', 'charge_run', 'charge_leap',
          'haste', 'pinned', 'stunned', 'fall', 'land', 'carry', 'carry_idle']
EXPECT_BONES = (['root', 'body', 'spine', 'neck', 'head', 'jaw', 'mouth', 'ear_L', 'ear_R', 'tail1', 'tail2', 'tail3',
                 'coat', 'wing_L', 'wing_R', 'slug', 'head_long'] + ['mouth_%d' % i for i in range(6)]
                + ['%s_%s%s%s' % (a, p, s, b) for p in 'FBMNO' for s in 'LR'
                   for a, b in (('leg', '_up'), ('leg', '_low'), ('paw', ''))])
DEFAULT = ['core', 'head_0_snout', 'horns_0_bull', 'neck_0_bare', 'back_0_shag', 'tail_0_tuft',
           'limbs_0_claws__legs0', 'legs_0_four']
SLOT_RX = re.compile(r'^(head|horns|neck|back|tail|limbs|legs)_(\d+)_[a-z0-9]+(?:__legs(\d+))?$')

LOOK = {s: 0 for s in boss_parts.ORDER}
LOOK['cow'] = 0
for kv in (arg('--look') or '').split(','):
    if '=' in kv:
        k, v = kv.split('=')
        LOOK[k] = int(v)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


def import_glb(path):
    before = set(sc.objects)
    acts_before = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in sc.objects if o not in before]
    arm_ = next(o for o in new if o.type == 'ARMATURE')
    meshes_ = {o.name.split('.')[0]: o for o in new if o.type == 'MESH' and o.find_armature() is arm_}
    for o in new:
        if o.type == 'MESH' and o.find_armature() is not arm_:
            o.hide_render = True      # the importer's bone-shape icosphere
    acts_ = {a.name.split('.')[0]: a for a in bpy.data.actions if a not in acts_before}
    return arm_, meshes_, acts_


arm, meshes, acts = import_glb(GLB)
print('actions', sorted(acts))


def find_act(n, table=None):
    table = acts if table is None else table
    for k, a in table.items():
        if k == n or k.split('|')[-1] == n:
            return a
    return None


missing = [n for n in EXPECT if not find_act(n)]
bones = [b.name for b in arm.data.bones]
missing_bones = [n for n in EXPECT_BONES if n not in bones]
print('bones', len(bones), bones)
total = 0
for n in sorted(meshes):
    t = sum(len(p.vertices) - 2 for p in meshes[n].data.polygons)
    total += t
    print('mesh %-26s %5d tris  %s' % (n, t, ' '.join(m.name for m in meshes[n].data.materials)))
print('default look tris', sum(sum(len(p.vertices) - 2 for p in meshes[n].data.polygons) for n in DEFAULT if n in meshes),
      'all meshes', total)
print('missing clips', missing, 'missing bones', missing_bones, 'missing default meshes',
      [n for n in DEFAULT if n not in meshes])
for n in EXPECT:
    a = find_act(n)
    if a:
        print('clip', n, 'frames', tuple(round(x, 2) for x in a.frame_range))
assert not missing, missing
assert not missing_bones, missing_bones
assert all(n in meshes for n in DEFAULT)
if 'rig' in arm.keys():
    print('rig extras:', {k: (v.to_dict() if hasattr(v, 'to_dict') else v) for k, v in arm['rig'].items()
                          if k != 'clips'})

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

ol = bpy.data.materials.new('outline'); ol.use_nodes = True
nt = ol.node_tree
for n in list(nt.nodes):
    nt.nodes.remove(n)
em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = hex_rgb('#2a1a14')
o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(em.outputs[0], o.inputs['Surface'])
ol.use_backface_culling = True
TOON = {}


def base_color(m, hexcol=None):
    bc = m.node_tree.nodes['Principled BSDF'].inputs['Base Color']
    if bc.is_linked and bc.links[0].from_node.bl_idname == 'ShaderNodeMix':
        mix = bc.links[0].from_node
        bc.default_value = next(i for i in mix.inputs if i.identifier == 'B_Color').default_value
    if hexcol:
        bc.default_value = hex_rgb(hexcol)


def dress(mesh_objs, cow=False):
    """Toon preview materials and an inverted-hull outline on every mesh."""
    for ob in mesh_objs:
        for slot in ob.material_slots:
            m = slot.material
            key = (m.name, cow)
            if key not in TOON:
                role = m.name.split('.')[0]
                base_color(m, {'fur': '#f2eee4', 'fur_spot': '#36281f'}.get(role) if cow else None)
                TOON[key] = toon_material(m, name=m.name + ('_cow' if cow else '') + '_toon')
            slot.material = TOON[key]
        ob.data.materials.append(ol)
        sol = ob.modifiers.new('outline', 'SOLIDIFY')
        sol.thickness = 0.22
        sol.offset = 1
        sol.use_flip_normals = True
        sol.use_rim = False
        sol.material_offset = len(ob.data.materials) - 1


dress(meshes.values(), cow=bool(LOOK.get('cow')) and 'cow' not in ONLY)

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


def set_clip(name, frame, arm_=None, table=None):
    arm_ = arm_ or arm
    a = find_act(name, table)
    ad = arm_.animation_data or arm_.animation_data_create()
    for tr in ad.nla_tracks:
        tr.mute = True
    ad.action = a
    try:
        if a.slots:
            ad.action_slot = a.slots[0]
    except AttributeError:
        pass
    sc.frame_set(int(frame), subframe=frame - int(frame))


def show(look, objs=None, arm_=None):
    """What the engine does for a look: `core` + the mesh of each slot whose index is look[slot]; a limbs mesh also
    needs its __legs<j> to be look.legs; a limb style flagged hide_legs hides the legs; and for Long neck (neck 3) the
    `head` bone moves to where `head_long` sits. Returns the names shown."""
    objs = meshes if objs is None else objs
    arm_ = arm_ or arm
    shown = []
    hide_legs = False
    for n, ob in objs.items():
        m = SLOT_RX.match(n)
        vis = True
        if m:
            vis = int(m.group(2)) == look.get(m.group(1), 0)
            if vis and m.group(3) is not None:
                vis = int(m.group(3)) == look.get('legs', 0)
            if vis and ob.get('hide_legs'):
                hide_legs = True
        ob.hide_render = not vis
        ob.hide_viewport = not vis
        if vis:
            shown.append(n)
    if hide_legs:
        for n, ob in objs.items():
            if n.startswith('legs_'):
                ob.hide_render = ob.hide_viewport = True
                shown.remove(n) if n in shown else None
    pb = arm_.pose.bones.get('head')
    hl = arm_.data.bones.get('head_long')
    if pb and hl:
        off = (hl.head_local - arm_.data.bones['head'].head_local) if look.get('neck') == 3 else Vector()
        pb.location = arm_.data.bones['head'].matrix_local.to_3x3().inverted() @ off
    return sorted(shown)


def render(path, res=(480, 360)):
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def load_px(p):
    im = bpy.data.images.load(p)
    a = np.array(im.pixels[:], dtype=np.float32).reshape(im.size[1], im.size[0], 4)
    bpy.data.images.remove(im)
    return a


def sheet(paths, cols, out):
    imgs = [load_px(p) for p in paths]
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
    bpy.data.images.remove(out_im)
    for p in paths:
        os.remove(p)
    print('sheet', out)


tmp = os.path.join(OUT, '_tmp')
os.makedirs(tmp, exist_ok=True)
TURN = [(-90, 50, 75, (0, 0, 7)), (-45, 50, 75, (0, 0, 7)), (0, 50, 75, (0, 0, 7)), (45, 50, 75, (0, 0, 7)),
        (90, 50, 75, (0, 0, 7)), (135, 50, 75, (0, 0, 7)), (180, 50, 75, (0, 0, 7)), (225, 50, 75, (0, 0, 7)),
        (-90, 5, 70, (0, 0, 8)), (0, 89, 80, (0, 0, 0)), (-30, 25, 34, (13, 0, 12)), (-120, 40, 60, (0, 0, 8))]
print('look', LOOK, 'shows', show(LOOK))

if 'turn' in ONLY:
    set_clip('idle', 0)
    paths = []
    for i, (az, el, dist, t) in enumerate(TURN):
        place_cam(az, el, dist, t)
        p = os.path.join(tmp, f't{i}.png'); render(p); paths.append(p)
    sheet(paths, 4, os.path.join(OUT, 'turnaround.png'))

if 'compare' in ONLY and BEFORE:
    # the old boss and the new one from the same cameras, in the same pose; tiles alternate old, new
    arm0, meshes0, acts0 = import_glb(BEFORE)
    dress(meshes0.values())
    views = [TURN[i] for i in (1, 3, 5, 8, 9, 10)]
    paths, worst = [], 0.0
    for clip, t in (('idle', 0.0), ('walk', 0.2), ('roar', 0.5), ('death', 1.8)):
        for i, (az, el, dist, tg) in enumerate(views if clip == 'idle' else views[:2]):
            place_cam(az, el, dist, tg)
            pair = []
            for which, (a_, m_, t_) in enumerate(((arm0, meshes0, acts0), (arm, meshes, acts))):
                for ob in meshes0.values():
                    ob.hide_render = which == 1
                if which == 1:
                    show({s: 0 for s in boss_parts.ORDER})
                else:
                    for ob in meshes.values():
                        ob.hide_render = True
                set_clip(clip, t * fps, a_, t_)
                p = os.path.join(tmp, f'c_{clip}_{i}_{which}.png'); render(p, (480, 360)); pair.append(p)
            a, b = load_px(pair[0]), load_px(pair[1])
            diff = np.abs(a[..., :3] - b[..., :3])
            d = float(diff.mean())
            changed = float((diff.max(axis=2) > 0.04).mean())
            worst = max(worst, changed)
            print('compare %-5s view %d: mean abs diff %.5f, pixels changed %.3f%%' % (clip, i, d, changed * 100))
            paths += pair
    sheet(paths, 4, os.path.join(OUT, 'compare.png'))
    print('compare: worst view has %.3f%% of its pixels changed' % (worst * 100))
    for ob in meshes0.values():
        ob.hide_render = True

if 'slots' in ONLY:
    set_clip('idle', 0)
    want = (arg('--slots') or ','.join(boss_parts.ORDER)).split(',')
    for slot in want:
        paths = []
        rows = []
        for i, nm in enumerate(boss_parts.SLOTS[slot]):
            look = dict(LOOK); look[slot] = i
            shown = show(look)
            have = [n for n in shown if n.startswith('%s_%d_' % (slot, i))]
            rows.append('%s_%d_%s%s' % (slot, i, nm, '' if have else '   (no mesh)'))
            for k, (az, el, dist, t) in enumerate([(-60, 50, 62, (2, 0, 7)), (-90, 8, 62, (1, 0, 8)),
                                                    (-25, 28, 50, (6, 0, 9))]):
                place_cam(az, el, dist, t)
                p = os.path.join(tmp, f's_{slot}_{i}_{k}.png'); render(p, (400, 300)); paths.append(p)
        sheet(paths, 3, os.path.join(OUT, 'slot_%s.png' % slot))
        print('slot_%s.png rows:' % slot, rows)
    show(LOOK)

if 'poses' in ONLY:
    # times (s) per clip: start, the wind-up, the hit frame, after
    KEYS = {
        'idle': [0, 0.6, 1.2, 1.8], 'walk': [0, 0.167, 0.333, 0.5], 'swipe': [0, 0.12, 0.22, 0.33],
        'stomp': [0.3, 0.6, 0.85, 1.0], 'breath': [0.3, 0.45, 1.2, 2.3], 'roar': [0.3, 0.45, 0.65, 0.9],
        'shake': [0.05, 0.1, 0.15, 0.2], 'hit': [0, 0.05, 0.15, 0.3], 'evade_run': [0, 0.15, 0.3, 0.45],
        'death': [0.4, 0.9, 1.2, 1.8],
        'tail': [0.15, 0.24, 0.30, 0.46], 'tail_b': [0.15, 0.24, 0.30, 0.46], 'summon': [0.2, 0.36, 0.5, 0.7],
        'beam_wind': [0.3, 0.6, 0.8, 0.9], 'beam_hold': [0, 0.1, 0.2, 0.3], 'ice': [0.1, 0.2, 0.3, 0.5],
        'charge_wind': [0.05, 0.15, 0.25, 0.333], 'charge_run': [0, 0.075, 0.15, 0.225],
        'charge_leap': [0.0, 0.1, 0.25, 0.42], 'haste': [0.08, 0.16, 0.26, 0.36], 'pinned': [0, 0.2, 0.4, 0.6],
        'stunned': [0, 0.4, 0.8, 1.2], 'fall': [0, 0.1, 0.2, 0.3], 'land': [0, 0.07, 0.24, 0.5],
        'carry': [0, 0.167, 0.333, 0.5], 'carry_idle': [0, 0.6, 1.2, 1.8],
    }
    clips = (arg('--clips') or ','.join(KEYS)).split(',')
    az = float(arg('--az', -60))
    per = 7
    for s in range(0, len(clips), per):
        paths = []
        for n in clips[s:s + per]:
            for t in KEYS[n]:
                set_clip(n, t * fps)
                place_cam(az, float(arg('--el', 50)), float(arg('--dist', 60)), (2, 0, 7))
                p = os.path.join(tmp, f'{n}_{t}.png'); render(p, (360, 270)); paths.append(p)
        name = 'poses_%d.png' % (s // per + 1)
        sheet(paths, 4, os.path.join(OUT, name))
        print(name, 'rows:', [(n, KEYS[n]) for n in clips[s:s + per]])

if 'legs' in ONLY:
    # walk frames for every leg count, from low at the side and from the game camera
    paths = []
    for legs in range(4):
        look = dict(LOOK); look['legs'] = legs
        show(look)
        for k in range(6):
            set_clip('walk', k * 3)
            place_cam(-90 if k % 2 == 0 else -60, 10 if k % 2 == 0 else 50, 58, (0, 0, 6))
            p = os.path.join(tmp, f'l_{legs}_{k}.png'); render(p, (400, 300)); paths.append(p)
    sheet(paths, 6, os.path.join(OUT, 'legs.png'))
    print('legs.png rows: four, six, eight, none; walk frames 0, 3, 6, 9, 12, 15 (side, game, side ...)')
    paths = []
    for legs in (1, 2):
        look = dict(LOOK); look['legs'] = legs
        show(look)
        for clip, t in (('idle', 0), ('evade_run', 0.2), ('stomp', 0.6), ('stomp', 0.9), ('swipe', 0.22),
                        ('death', 1.8), ('charge_run', 0.1), ('stunned', 0.4)):
            set_clip(clip, t * fps)
            place_cam(-70, 28, 60, (0, 0, 6))
            p = os.path.join(tmp, f'm_{legs}_{clip}_{t}.png'); render(p, (400, 300)); paths.append(p)
    sheet(paths, 8, os.path.join(OUT, 'legs_clips.png'))
    print('legs_clips.png rows: six, eight; idle, evade_run .2, stomp .6, stomp .9, swipe .22, death 1.8, '
          'charge_run .1, stunned .4')
    show(LOOK)

if 'game' in ONLY:
    # the boss at (160, 98) in a 320x180 field; the demo camera ~55 deg down from the south
    set_clip('walk', 5)
    arm.location = (160, -98, 0)
    arm.rotation_euler = (0, 0, math.radians(20))
    g.location = (160, -90, 0)
    place_cam(-90, 55, 400, (160, -95, 0), 50)
    render(os.path.join(OUT, 'game.png'), (1280, 720))
    arm.location = (0, 0, 0); arm.rotation_euler = (0, 0, 0)
    g.location = (0, 0, 0)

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
    for t in (0.15, 0.30, 0.46):
        print('tail', t, 'tail tip', at('tail', t, 'tail3', 'tail'), ' tail_b', at('tail_b', t, 'tail3', 'tail'))
    for t in (0.2, 0.3, 0.5):
        print('ice', t, 'paw_FL', at('ice', t, 'paw_FL', 'tail'))
    for t in (0.36, 0.5):
        print('summon', t, 'paw_FL', at('summon', t, 'paw_FL', 'tail'))
    print('beam_wind 0.9 mouth', at('beam_wind', 0.9, 'mouth'), ' beam_hold 0 mouth', at('beam_hold', 0, 'mouth'))
    print('charge_leap 0.5 body', at('charge_leap', 0.5, 'body'), ' land 0 body', at('land', 0, 'body'))
    print('rest mouths', {b.name: tuple(round(c, 2) for c in b.head_local) for b in arm.data.bones
                          if b.name.startswith('mouth')})
    print('rest head', tuple(round(c, 2) for c in arm.data.bones['head'].head_local),
          'head_long', tuple(round(c, 2) for c in arm.data.bones['head_long'].head_local))
    for L in ('FL', 'ML', 'NL', 'OL', 'BL'):
        zs = []
        for k in range(18):
            set_clip('walk', k)
            bpy.context.view_layer.update()
            zs.append((arm.matrix_world @ arm.pose.bones['paw_' + L].head).z)
        print('walk ankle z of', L, 'min %.2f max %.2f (rest %.2f)' % (min(zs), max(zs),
                                                                       arm.data.bones['paw_' + L].head_local.z))

if 'cow' in ONLY:
    # Cow Skin: the engine tints `fur` to the white coat and `fur_spot` to the patch colour
    for ob in meshes.values():
        while ob.modifiers:
            ob.modifiers.remove(ob.modifiers[0])
        ob.data.materials.pop(index=len(ob.data.materials) - 1)
        for slot in ob.material_slots:
            for (nm, cow), tm in list(TOON.items()):
                if tm == slot.material:
                    slot.material = bpy.data.materials[nm]
    TOON.clear()
    dress(meshes.values(), cow=True)
    set_clip('idle', 0)
    paths = []
    for i in (1, 3, 5, 8, 9, 10):
        az, el, dist, t = TURN[i]
        place_cam(az, el, dist, t)
        p = os.path.join(tmp, f'cow{i}.png'); render(p); paths.append(p)
    sheet(paths, 3, os.path.join(OUT, 'cow.png'))
