# The Endgame is 3D, real look (docs/SPEC-REAL.md): the horse rider, his horse, and the pets (hunter's beast,
# warlock's voidwalker and imp). The stylized-realism twins of blender/riders.py: same files, rigs, clips and sockets.
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender-real/riders.py [-- [--only rider,horse,pet,voidwalker,imp] [--preview <dir>]]
#
# Writes the-endgame-is-3d/assets-real/rider.glb, horse.glb, pet.glb, voidwalker.glb, imp.glb. With --preview <dir>
# it also renders contact sheets there (turnarounds, the key poses of every clip, and the rider re-imported from the
# GLBs and seated on the horse: also an export check). Then run `node the-endgame-is-3d/tools/manifest.mjs`.
#
# The models are in riders_horse.py, riders_rider.py and riders_pets.py; the kit they share is riders_kit.py.

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import bpy  # noqa: E402
import riders_kit as K  # noqa: E402
import common_real as cr  # noqa: E402

ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(name, default=None):
    return ARGV[ARGV.index(name) + 1] if name in ARGV and ARGV.index(name) + 1 < len(ARGV) else default


PREVIEW = arg('--preview')
ONLY = set((arg('--only') or 'rider,horse,pet,voidwalker,imp').split(','))
if PREVIEW:
    PREVIEW = os.path.abspath(PREVIEW)
    os.makedirs(PREVIEW, exist_ok=True)


def preview(name, ao, me_ob, target, dist, clips, lift=0.0, close=None):
    """Contact sheets: <name>_turn.png (rest pose from eight sides), <name>_poses.png (clips = [(clip, [frames])]),
    <name>_close.png (close = [(target, dist, yaw, pitch)])."""
    cr.preview_vertex_colors([me_ob])
    cr.studio(samples=24)
    shots = []
    for yaw, pitch in ((90, 8), (40, 14), (0, 8), (-50, 14), (-90, 8), (-140, 14), (180, 8), (35, 48)):
        shots.append(((lambda: K.set_action(ao, 'idle', 0)), dict(target=target, dist=dist, yaw=yaw, pitch=pitch)))
    K.sheet(os.path.join(PREVIEW, name + '_turn.png'), shots, cols=4)
    shots = []
    for cn, frames in clips:
        for f in frames:
            def go(cn=cn, f=f):
                K.set_action(ao, cn, f)
                ao.location.z = lift if cn in ('ride',) else 0.0
            shots.append((go, dict(target=target, dist=dist * 1.12, yaw=62, pitch=16)))
    K.sheet(os.path.join(PREVIEW, name + '_poses.png'), shots, cols=4)
    if close:
        shots = [((lambda: K.set_action(ao, 'idle', 0)), dict(target=t, dist=d, yaw=y, pitch=p)) for t, d, y, p in close]
        K.sheet(os.path.join(PREVIEW, name + '_close.png'), shots, cols=len(close), size=(640, 560))
    ao.location.z = 0.0


def find_action(o, name):
    bones = set(b.name for b in o.pose.bones)
    for a in bpy.data.actions:
        if not a.name.startswith(name):
            continue
        paths = [fc.data_path for fc in K.channelbag_fcurves(a)]
        if paths and all(p.split('"')[1] in bones for p in paths if p.startswith('pose.bones')):
            return a
    raise KeyError(name)


def preview_mounted():
    """Imports the exported rider.glb + horse.glb (so this also checks the export), sits the rider on the seat
    empty, and renders the pair galloping and standing."""
    K.reset()
    bpy.ops.import_scene.gltf(filepath=os.path.join(cr.ASSETS_REAL, 'horse.glb'))
    horse = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
    seat = bpy.data.objects['seat']
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(cr.ASSETS_REAL, 'rider.glb'))
    new = [o for o in bpy.context.scene.objects if o not in before]
    rider = next(o for o in new if o.type == 'ARMATURE')
    holder = bpy.data.objects.new('holder', None)
    bpy.context.scene.collection.objects.link(holder)
    holder.parent = seat
    for o in [o for o in new if o.parent is None]:
        o.parent = holder
    cr.studio(samples=24)

    def at(hc, rc, f):
        def go():
            for o, c in ((horse, hc), (rider, rc)):
                o.animation_data_create()
                a = find_action(o, c)
                o.animation_data.action = a
                if a.slots:
                    o.animation_data.action_slot = a.slots[0]
            bpy.context.scene.frame_set(f)
        return go
    shots = []
    for f in (0, 2, 4, 6, 8, 10):
        shots.append((at('gallop', 'ride', f), dict(target=(0.6, 0, 4.4), dist=22, yaw=90, pitch=6)))
    shots.append((at('gallop', 'ride', 3), dict(target=(0.6, 0, 4.4), dist=22, yaw=35, pitch=16)))
    shots.append((at('gallop', 'ride', 7), dict(target=(0.6, 0, 4.4), dist=22, yaw=-140, pitch=20)))
    shots.append((at('gallop', 'ride', 5), dict(target=(0.6, 0, 4.4), dist=22, yaw=30, pitch=50)))
    shots.append((at('gallop', 'ride', 9), dict(target=(0.6, 0, 4.4), dist=22, yaw=0, pitch=10)))
    shots.append((at('idle', 'ride', 0), dict(target=(0.6, 0, 4.4), dist=22, yaw=60, pitch=12)))
    shots.append((at('idle', 'ride', 30), dict(target=(0.6, 0, 4.4), dist=22, yaw=90, pitch=8)))
    K.sheet(os.path.join(PREVIEW, 'mounted.png'), shots, cols=4)


def run():
    done = []
    if 'horse' in ONLY:
        import riders_horse
        ao, me, seat = riders_horse.build_horse()
        cr.export_glb(os.path.join(cr.ASSETS_REAL, 'horse.glb'), [ao, me, seat], animations=True)
        if PREVIEW:
            preview('horse', ao, me, (0.4, 0, 3.4), 21, [
                ('idle', [0, 36]), ('gallop', [0, 2, 4, 6, 8, 10]), ('death', [9, 22, 34, 45])],
                close=[((4.0, 0, 5.7), 12, 55, 10), ((4.0, 0, 5.7), 12, 5, 8), ((-0.1, 0, 4.4), 16, 70, 30)])
        done.append('horse')
    if 'rider' in ONLY:
        import riders_rider
        ao, me = riders_rider.build_rider()
        cr.export_glb(os.path.join(cr.ASSETS_REAL, 'rider.glb'), [ao, me], animations=True)
        if PREVIEW:
            preview('rider', ao, me, (0, 0, 3.2), 16, [
                ('idle', [0]), ('walk', [0, 6, 12]), ('ride', [0, 3]), ('climb', [0, 6, 12]), ('attack', [6, 9, 15]),
                ('fall', [7, 14, 30]), ('death', [8, 16, 36])], lift=3.2,
                close=[((0.1, 0, 5.75), 8, 25, 6), ((0.1, 0, 5.75), 8, 80, 6), ((0, 0, 4.6), 15, 35, 40)])
        done.append('rider')
    if PREVIEW and ONLY & {'horse', 'rider', 'mounted'} and all(
            os.path.exists(os.path.join(cr.ASSETS_REAL, f)) for f in ('rider.glb', 'horse.glb')):
        preview_mounted()
    if ONLY & {'pet', 'voidwalker', 'imp'}:
        import riders_pets
        for kind, fn, tgt, dist in (('pet', riders_pets.build_pet, (0.2, 0, 1.3), 10),
                                    ('voidwalker', riders_pets.build_voidwalker, (0, 0, 2.1), 12),
                                    ('imp', riders_pets.build_imp, (0, 0, 1.4), 8)):
            if kind not in ONLY:
                continue
            r = fn()
            ao, me = r[0], r[1]
            cr.export_glb(os.path.join(cr.ASSETS_REAL, kind + '.glb'), [ao, me] + list(r[2:]), animations=True)
            if PREVIEW:
                last = {'pet': 24, 'voidwalker': 36, 'imp': 27}[kind]
                hit = {'pet': 9, 'voidwalker': 10, 'imp': 13}[kind]
                preview(kind, ao, me, tgt, dist, [
                    ('idle', [0, 15]), ('walk', [0, 3, 6]), ('attack', [hit - 4, hit, hit + 3]), ('death', [6, 15, last])],
                    close=[((tgt[0] + 0.5, 0, tgt[2] + 0.5), dist * 0.5, 30, 10), ((tgt[0] + 0.5, 0, tgt[2] + 0.5), dist * 0.5, 80, 8)])
            done.append(kind)
    print('[riders] done', done)


run()
