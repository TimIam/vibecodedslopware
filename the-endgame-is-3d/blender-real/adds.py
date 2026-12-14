# The Endgame is 3D, real look: the twelve adds (docs/SPEC-REAL.md, Round 2). Twins of assets/add_<kind>.glb:
# the same armature and bone names, the same clips (names, lengths, hit frames), the same sockets.
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender-real/adds.py [-- [--only gnasher,necro] [--out <dir>] [--shots <dir>]
#                                                           [--install] [--readme]]
#
#   --out <dir>    where the GLBs are written (default: a folder "adds_out" beside this script's scratch; never
#                  straight into assets-real/)
#   --shots <dir>  also render preview sheets (posed copies in a row, from the side and from the game's camera)
#   --install      after every file has been checked against its toon twin (bones, clips, sockets), copy the ones
#                  that match into assets-real/ (then run node the-endgame-is-3d/tools/manifest.mjs)
#   --readme       write assets-real/README-adds.md from the files in assets-real/
#
# Modules: adds_kit.py (builder, finisher, previews), adds_bones.py (the human skeleton, its rig and clips, the
# animal skeleton), adds_gear.py (what each skeleton wears and carries), adds_beasts.py (necromancer, gnasher,
# spitter). The toon script blender/adds.py is imported for its rigs, clips and markers.

import bpy, os, sys, json, shutil, math

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from adds_kit import *        # noqa: E402,F401,F403
import adds_bones as AB       # noqa: E402
import adds_gear as AG        # noqa: E402
import adds_beasts as AX      # noqa: E402
import adds_necro as AN       # noqa: E402

ORDER = TOON.ORDER
HUMAN = TOON.SKEL_KINDS
BUDGET = (2000, 3000)


def sockets(arm, marks):
    """Empties on bones at bind-pose places. (The armature is posed by its idle clip once the clips are stashed, and
    the toon marker() places an empty in the pose it finds: so place them with the armature at rest.)"""
    arm.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    out = [TOON.marker(n, arm, b, p) for n, b, p in marks]
    bpy.context.view_layer.update()
    arm.data.pose_position = 'POSE'
    bpy.context.view_layer.update()
    return out


def build(kind):
    """→ (armature, mesh object, [markers])."""
    name = 'add_' + kind
    if kind in HUMAN:
        reset()
        arm = make_rig(name, AB.SK_BONES)
        B = Body(AB.SK_NAMES, seed=ORDER.index(kind) + 3)
        spec = AG.dress(B, kind, AB.human_base(kind))
        ob = finish_mesh(B, name, spec['colors'], spec.get('glow'), height=AB.H_SKEL, rust=spec.get('rust'))
        attach(ob, arm)
        acts, _ = AB.human_clips(arm, kind)
        TOON.stash(arm, acts)
        extra = sockets(arm, spec.get('marks', []))
        return arm, ob, extra
    if kind == 'necro':
        reset()
        arm = make_rig(name, AN.NE_BONES)
        B = Body(AN.NE_NAMES, seed=ORDER.index(kind) + 3)
        spec = AN.build(B)
        ob = finish_mesh(B, name, spec['colors'], spec.get('glow'), height=spec['height'], ao_dist=spec.get('ao_dist'))
        attach(ob, arm)
        TOON.stash(arm, AN.clips(arm))
        extra = sockets(arm, spec['marks'])
        return arm, ob, extra
    arm, extra = toon_rig(kind)
    fn = {'skel_cow': AX.cow, 'skel_pig': AX.pig, 'gnasher': AX.gnasher, 'spitter': AX.spitter}[kind]
    B = Body([b.name for b in arm.data.bones], seed=ORDER.index(kind) + 3)
    spec = fn(B, arm)
    ob = finish_mesh(B, name, spec['colors'], spec.get('glow'), height=spec.get('height', 6.0), rust=spec.get('rust'),
                     ao_dist=spec.get('ao_dist'))
    attach(ob, arm)
    return arm, ob, extra


def node_parents(path):
    """{socket node: the bone it hangs on} read from a GLB."""
    import struct
    with open(path, 'rb') as f:
        data = f.read()
    n = struct.unpack_from('<I', data, 12)[0]
    js = json.loads(data[20:20 + n].decode('utf8'))
    par = {}
    for i, nd in enumerate(js['nodes']):
        for c in nd.get('children', []):
            par[c] = i
    joints = set(js['skins'][0]['joints']) if js.get('skins') else set()
    out = {}
    for i, nd in enumerate(js['nodes']):
        if i not in joints and 'mesh' not in nd and not nd.get('children') and i in par:
            out[nd['name']] = js['nodes'][par[i]]['name']
    hier = {js['nodes'][c]['name']: js['nodes'][p]['name'] for c, p in par.items() if c in joints}
    top = [nd['name'] for i, nd in enumerate(js['nodes']) if i not in par]
    meshes = [nd['name'] for nd in js['nodes'] if 'mesh' in nd]
    return out, hier, top, meshes


def check(kind, path):
    """Compares a new GLB with its toon twin. → list of differences (empty = a match)."""
    toon = os.path.join(ASSETS_TOON, 'add_%s.glb' % kind)
    a, b = TOON.glb_info(toon), TOON.glb_info(path)
    bad = []
    if a['joints'] != b['joints']:
        bad.append('bones %s != %s' % (b['joints'], a['joints']))
    ca, cb = dict(a['clips']), dict(b['clips'])
    if set(ca) != set(cb):
        bad.append('clips %s != %s' % (sorted(cb), sorted(ca)))
    for c in ca:
        if c in cb and abs(ca[c] - cb[c]) > 0.002:
            bad.append('clip %s lasts %.3f, toon %.3f' % (c, cb[c], ca[c]))
    if sorted(a['markers']) != sorted(b['markers']):
        bad.append('sockets %s != %s' % (sorted(b['markers']), sorted(a['markers'])))
    pa, pb = node_parents(toon), node_parents(path)
    if pa[0] != pb[0]:
        bad.append('socket parents %s != %s' % (pb[0], pa[0]))
    if pa[1] != pb[1]:
        bad.append('bone hierarchy differs')
    if pa[2] != pb[2] or pa[3] != pb[3]:
        bad.append('object names %s %s != %s %s' % (pb[2], pb[3], pa[2], pa[3]))
    if b['meshes'] != 1:
        bad.append('%d meshes' % b['meshes'])
    return bad, a, b


SHEETS = {
    'human': [('idle', 0, -90), ('idle', 0, -40), ('idle', 0, 0), ('idle', 0, 120), ('walk', 6, -30), ('attack', 1, -30),
              ('attack', 3, -30), ('cast', 3, -30), ('spawn', 11, -50), ('death', 9, -40), ('death', 20, -40)],
    'beast': [('idle', 0, -90), ('idle', 0, -40), ('idle', 0, 0), ('idle', 0, 130), ('walk', 3, -30), ('attack', 1, -30),
              ('attack', 3, -30), ('spawn', 10, -50), ('death', 9, -40), ('death', 20, -40)],
}


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

    def opt(name):
        return argv[argv.index(name) + 1] if name in argv else None
    kinds = opt('--only').split(',') if opt('--only') else list(ORDER)
    out = opt('--out') or os.path.join(os.environ.get('TEMP', HERE), 'adds_out')
    shots = opt('--shots')
    os.makedirs(out, exist_ok=True)
    ok = []
    if '--readme-only' not in argv:
        for k in kinds:
            arm, ob, extra = build(k)
            tris = tri_count(ob)
            path = export_glb(os.path.join(out, 'add_%s.glb' % k), [arm, ob] + extra, animations=True)
            bad, a, b = check(k, path)
            flag = '' if BUDGET[0] <= tris <= BUDGET[1] else '   <-- BUDGET %d-%d' % BUDGET
            print('ADD %-12s tris=%5d verts=%5d mats=%2d bones=%2d size=%.1fx%.1fx%.1f (toon %.1fx%.1fx%.1f) %d bytes%s' % (
                k, tris, len(ob.data.vertices), len(ob.data.materials), len(arm.data.bones), *b['size'], *a['size'],
                os.path.getsize(path), flag))
            print('    materials:', ', '.join(b['materials']))
            for line in bad:
                print('    MISMATCH', line)
            if extra and set_clip(arm, 'idle', 0):
                bpy.context.view_layer.update()
                print('    SOCKETS at idle:', ', '.join('%s (%.2f, %.2f, %.2f)' % (e.name, *e.matrix_world.translation) for e in extra))
            if not bad:
                ok.append(k)
                if '--install' in argv:
                    shutil.copyfile(path, os.path.join(ASSETS_REAL, 'add_%s.glb' % k))
                    print('    installed', os.path.join(ASSETS_REAL, 'add_%s.glb' % k))
            if shots:
                poses = SHEETS['human' if k in HUMAN else 'beast']
                if k == 'skel_rider':
                    poses = poses + [('run', 3, -30), ('leap', 2, -30), ('leap', 6, -30)]
                big = {'skel_cow': (12.0, 7.5), 'skel_pig': (8.5, 5.0), 'necro': (9.0, 9.5), 'gnasher': (7.5, 5.5), 'spitter': (9.0, 7.0)}
                gap, hh = big.get(k, (4.8, 7.6 if k in ('skel_caster', 'skel_tank', 'skel_king', 'skel_melee') else 6.9))
                sheet_shots(ob, arm, shots, k, poses, gap=gap, height=hh, game='--game' in argv)
        print('CHECKED OK: %d of %d %s' % (len(ok), len(kinds), ok))
    if '--readme' in argv or '--readme-only' in argv:
        import adds_readme
        print('README', adds_readme.write(check))


if __name__ == '__main__':
    main()
