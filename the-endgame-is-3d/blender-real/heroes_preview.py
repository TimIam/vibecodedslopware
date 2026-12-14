# Preview renders of the real-look hero GLBs, re-imported from assets-real/ (so this also checks they load cleanly).
#
#   blender --background --factory-startup --python the-endgame-is-3d/blender-real/heroes_preview.py -- <outdir> [mode] [clips]
#
# mode: lineup (all nine in idle: front, back, and small from the game's camera, 52 degrees up) | poses (the key
# pose of every clip for all nine, one sheet per clip; clips = a,b,c limits which) | all (default).
# Writes import_report.json (triangles, bones, materials, actions) next to the pictures.

import bpy, math, os, sys, json
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common_real import ASSETS_REAL, studio, shoot   # noqa: E402

CLASSES = ['warrior', 'priest', 'druid', 'rogue', 'berserker', 'paladin', 'mage', 'warlock', 'hunter']
CLIPS = ['idle', 'walk', 'run', 'attack_melee', 'attack_ranged', 'cast', 'heal', 'stunned', 'death']
KEY = {'idle': 24, 'walk': 6, 'run': 4, 'attack_melee': 9, 'attack_ranged': 10, 'cast': 8, 'heal': 8, 'stunned': 6,
       'death': 24}

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else os.path.join(HERE, '..', '_preview')
MODE = argv[1] if len(argv) > 1 else 'all'
ONLY = argv[2].split(',') if len(argv) > 2 else CLIPS
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.fps = 24
report = {}
rigs, roots, clips = {}, {}, {}

for i, cls in enumerate(CLASSES):
    before, acts0 = set(bpy.data.objects), set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ASSETS_REAL, 'hero_%s.glb' % cls))
    new = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in new if o.type == 'ARMATURE')
    mesh = next(o for o in new if o.type == 'MESH')
    root = arm
    while root.parent:
        root = root.parent
    root.location = ((i - 4) * 5.2, 0, 0)
    rigs[cls], roots[cls] = arm, root
    mine = [a for a in bpy.data.actions if a not in acts0]
    clips[cls] = {}
    for a in mine:
        for c in CLIPS:
            if a.name == c or a.name.startswith(c + '_') or a.name.startswith(c + '.'):
                clips[cls][c] = a
    report[cls] = {'tris': sum(len(p.vertices) - 2 for p in mesh.data.polygons), 'bones': [b.name for b in arm.data.bones],
                   'materials': [m.name for m in mesh.data.materials],
                   'clips': {c: [round(a.frame_range[0]), round(a.frame_range[1])] for c, a in clips[cls].items()}}
with open(os.path.join(OUT, 'import_report.json'), 'w') as f:
    json.dump(report, f, indent=1)


def set_clip(cls, clip, frame):
    ad = rigs[cls].animation_data
    a = clips[cls].get(clip)
    if a is None:
        return
    for tr in ad.nla_tracks:
        tr.mute = True
    ad.action = a
    if hasattr(ad, 'action_slot') and a.slots:
        ad.action_slot = a.slots[0]


def pose_all(clip, frame):
    for cls in CLASSES:
        set_clip(cls, clip, frame)
    sc.frame_set(int(frame))


def face_all(deg):
    for r in roots.values():
        r.rotation_mode = 'XYZ'
        r.rotation_euler = (r.rotation_euler.x, r.rotation_euler.y, math.radians(deg))


studio()
if MODE in ('lineup', 'all'):
    pose_all('idle', 0)
    # (yaw 0 looks at the models' fronts: they face +X)
    face_all(0)
    for r in roots.values():
        r.location = (0, r.location.x, 0) if abs(r.location.y) < 1e-6 else r.location
    shoot(os.path.join(OUT, 'lineup_front.png'), target=(0, 0, 3.6), dist=112, yaw=18, pitch=8, lens=85, size=(2400, 560))
    shoot(os.path.join(OUT, 'lineup_back.png'), target=(0, 0, 3.6), dist=112, yaw=198, pitch=12, lens=85, size=(2400, 560))
    shoot(os.path.join(OUT, 'lineup_left.png'), target=(0, -10.4, 3.6), dist=46, yaw=35, pitch=10, lens=85, size=(1500, 640))
    shoot(os.path.join(OUT, 'lineup_right.png'), target=(0, 10.4, 3.6), dist=46, yaw=35, pitch=10, lens=85, size=(1500, 640))
    # the game's camera: 52 degrees above the horizon, a hero about 40 px tall (and the same picture four times larger)
    shoot(os.path.join(OUT, 'lineup_game.png'), target=(0, 0, 2.5), dist=240, yaw=25, pitch=52, lens=100, size=(640, 190))
    im = bpy.data.images.load(os.path.join(OUT, 'lineup_game.png'))
    import numpy as np
    w, h = im.size
    a = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)
    big = np.repeat(np.repeat(a, 4, axis=0), 4, axis=1)
    im2 = bpy.data.images.new('big', w * 4, h * 4)
    im2.pixels = big.ravel()
    im2.filepath_raw = os.path.join(OUT, 'lineup_game_x4.png')
    im2.file_format = 'PNG'
    im2.save()

if MODE in ('poses', 'all'):
    for r in roots.values():
        r.location = (0, r.location.x, 0) if abs(r.location.y) < 1e-6 else r.location
    face_all(0)
    for clip in ONLY:
        pose_all(clip, KEY[clip])
        dead = clip == 'death'
        shoot(os.path.join(OUT, 'pose_%s.png' % clip), target=(-2.0 if dead else 0, 0, 1.0 if dead else 3.6), dist=112,
              yaw=30, pitch=30 if dead else 12, lens=85, size=(2400, 600))

print('PREVIEW DONE', json.dumps({k: v['tris'] for k, v in report.items()}))
