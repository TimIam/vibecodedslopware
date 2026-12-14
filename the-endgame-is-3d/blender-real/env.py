# The Endgame is 3D, real look: the Clearing's scenery -> assets-real/env.glb (docs/SPEC-REAL.md).
#
#   B="C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"
#   "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env.py                  # build + export
#   "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env.py -- preview <dir> [sets]
#        sets: trees,small,stones,grove,each (default: all but each). Previews are not used by the game.
#   ... -- only pine_1,oak_2 preview <dir> trees     # build just those (no export): quick looks while tuning
#
# The same twenty objects as the toon blender/env.py, under the same names, in the same boxes, origins on the ground:
# rockA rockB stone_tall stone_short cairn pine_1..3 oak_1..3 bush_1..3 flowers_1..3 grass_tuft_1..3.
# Everything is procedural and seeded: a rebuild gives the same file. See assets-real/README-env.md.
#
# Modules: env_util.py (helpers), env_tex.py (the leaf-card atlas), env_trees.py (pines, oaks, bushes),
# env_rocks.py (boulders, standing stones, the cairn), env_ground.py (flowers, grass).

import bpy
import math
import os
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common_real as CR  # noqa: E402
import env_util as U  # noqa: E402
import env_trees as T  # noqa: E402
import env_rocks as R  # noqa: E402
import env_ground as G  # noqa: E402

OUT = os.path.join(CR.ASSETS_REAL, 'env.glb')


def materials():
    m = CR.mat
    return {
        'stone': m('stone', '#cbc0a8'),
        'stone_dark': m('stone_dark', '#a79e8e'),
        'moss': m('moss', '#6b8a3c'),
        'lichen': m('lichen', '#b9b68c'),
        'bark': m('bark', '#9c8872'),
        'leaf': m('leaf', '#5d8a3e'),
        'leaf_pine': m('leaf_pine', '#3f6a45'),
        'leaf_bush': m('leaf_bush', '#62903f'),
        'leaf_card': U.card_mat('leaf_card', '#ffffff'),
        'leaf_card_pine': U.card_mat('leaf_card_pine', '#ffffff'),
        'leaf_card_bush': U.card_mat('leaf_card_bush', '#ffffff'),
        'grass': m('grass', '#86b052'),
        'petal_white': m('petal_white', '#efeadc', double_sided=True),
        'petal_yellow': m('petal_yellow', '#e9d27a', double_sided=True),
        'petal_pink': m('petal_pink', '#e3a7b6', double_sided=True),
        'flower_center': m('flower_center', '#d9a136', double_sided=True),
    }


# the toon twins' boxes (assets/env.glb): x, y extents and the top (the origin is on the ground)
PINES = {
    'pine_1': dict(H=23.5, R=6.9, rb=0.62, first=0.17, gap=1.4, droop=0.5, seed=101, per=7, stubs=2, box=(13.82, 14.06, 23.52)),
    'pine_2': dict(H=28.4, R=6.8, rb=0.7, first=0.3, gap=1.5, droop=0.58, seed=102, per=7, stubs=5, taper=0.7, lean=(0.5, 0.2),
                   box=(13.75, 14.11, 28.42)),
    'pine_3': dict(H=32.3, R=8.6, rb=0.9, first=0.2, gap=1.8, droop=0.64, seed=103, per=7, stubs=3, taper=0.9, miss=0.14,
                   bend=0.8, lean=(-0.6, 0.3), box=(17.57, 16.73, 32.34)),
}
OAKS = {
    'oak_1': dict(H=16.5, R=(6.9, 6.6), fork=0.27, cz=0.6, rz=4.9, rb=1.05, limbs=3, puffs=14, cards=28, tops=3, lean=(0.5, 0.2), seed=201,
                  gap=(2.2, 0.5), box=(14.91, 14.32, 16.49)),
    'oak_2': dict(H=20.0, R=(8.0, 8.0), fork=0.34, cz=0.62, rz=6.2, rb=1.25, limbs=4, puffs=17, cards=24, tops=4, lean=(-0.6, 0.3), seed=202,
                  box=(17.14, 17.24, 20.01)),
    'oak_3': dict(H=23.0, R=(8.4, 8.0), fork=0.4, cz=0.66, rz=6.6, rb=1.4, limbs=4, puffs=19, cards=24, tops=4, lean=(0.3, -0.5), seed=203,
                  gap=(4.4, 0.6), low=(1.2, 0.36, 7.4), box=(19.29, 18.55, 23.02)),
}
BUSHES = {
    'bush_1': dict(lobes=[(0, 0, 1.5, 1.35, 1.9)], cards=40, seed=301, box=(3.43, 3.08, 1.87)),
    'bush_2': dict(lobes=[(-0.75, 0.1, 1.3, 1.4, 2.3), (0.9, -0.2, 1.15, 1.25, 1.7)], cards=26, seed=302, twigs=5, box=(4.13, 4.11, 2.32)),
    'bush_3': dict(lobes=[(0, 0, 1.3, 1.4, 2.3)], cards=34, seed=303, blossoms='petal_pink', nblossom=12, box=(2.98, 3.25, 2.33)),
}
ORDER = ['rockA', 'rockB', 'stone_tall', 'stone_short', 'cairn', 'pine_1', 'pine_2', 'pine_3', 'oak_1', 'oak_2', 'oak_3',
         'bush_1', 'bush_2', 'bush_3', 'flowers_1', 'flowers_2', 'flowers_3', 'grass_tuft_1', 'grass_tuft_2', 'grass_tuft_3']


def build(only=None):
    M = materials()
    makers = {}
    for k, s in PINES.items():
        makers[k] = lambda k=k, s=s: T.pine(M, k, s)
    for k, s in OAKS.items():
        makers[k] = lambda k=k, s=s: T.oak(M, k, s)
    for k, s in BUSHES.items():
        makers[k] = lambda k=k, s=s: T.bush(M, k, s)
    makers.update(R.makers(M))
    makers.update(G.makers(M))
    objs = []
    for name in ORDER:
        if name not in makers or (only and name not in only):
            continue
        ob = makers[name]()
        ob.name = name
        ob.data.name = name
        U.clamp_colors(ob)
        objs.append(ob)
    return objs


# ------------------------------------------------------------------------------------------------ previews

def _show(objs, on):
    for o in objs:
        o.hide_render = o not in on


def _row(objs, names, gap=2.0):
    """Stands the named objects in a row along X; returns (those objects, the row's middle, its width, top)."""
    sel = [o for o in objs if o.name in names]
    sel.sort(key=lambda o: names.index(o.name))
    x = 0.0
    top = 0.0
    for o in sel:
        d = U.dims(o)
        o.location = (x + d.x / 2, 0, 0)
        x += d.x + gap
        top = max(top, U.bounds(o)[1].z)
    return sel, (x - gap) / 2, x - gap, top


def preview(objs, out, sets):
    os.makedirs(out, exist_ok=True)
    CR.preview_vertex_colors(objs)
    U.preview_cards()
    grove_only = sets == ['grove']
    # (rows are lit from the camera's left so the forms and colours can be judged; the grove as the game lights it)
    CR.studio(sun_dir=(-0.55, 0.45, 0.72) if grove_only else (-0.6, -0.5, 0.62))
    by = {o.name: o for o in objs}

    def row(tag, names, gap, lens=70):
        sel, mid, width, top = _row(objs, names, gap)
        if not sel:
            return
        _show(objs, sel)
        for o in objs:
            if o not in sel:
                o.location = (0, 500, 0)
        d = max(width * 1.35, top * 2.4) * lens / 36
        CR.shoot(os.path.join(out, tag + '_side.png'), target=(mid, 0, top * 0.46), dist=d, yaw=-90, pitch=7, lens=lens, size=(1600, 900))
        CR.shoot(os.path.join(out, tag + '_game.png'), target=(mid, 0, top * 0.3), dist=d * 1.05, yaw=-90, pitch=52, lens=lens, size=(1600, 900))

    if 'trees' in sets:
        row('trees', ['pine_1', 'pine_2', 'pine_3', 'oak_1', 'oak_2', 'oak_3'], 3.0)
    if 'stones' in sets:
        row('stones', ['rockA', 'rockB', 'stone_tall', 'stone_short', 'cairn'], 2.0)
    if 'small' in sets:
        row('bushes', ['bush_1', 'bush_2', 'bush_3'], 0.8)
        row('flowers', ['flowers_1', 'flowers_2', 'flowers_3'], 0.5)
        row('grass', ['grass_tuft_1', 'grass_tuft_2', 'grass_tuft_3'], 0.5)
    if 'each' in sets:
        for o in objs:
            row(o.name, [o.name], 0.0)
    if 'grove' in sets:
        grove(objs, out)


def grove(objs, out):
    """A corner of the Clearing: a few trees, the stones in an arc, a rock, bushes, flowers and grass."""
    import random
    rng = random.Random(3)
    by = {o.name: o for o in objs}
    made = []

    def put(name, x, y, rot=0.0, s=1.0):
        src = by.get(name)
        if not src:
            return
        o = bpy.data.objects.new(name + '_i', src.data)
        o.location = (x, y, 0)
        o.rotation_euler = (0, 0, rot)
        o.scale = (s, s, s)
        bpy.context.scene.collection.objects.link(o)
        made.append(o)
    trees = [('pine_3', -34, 30), ('oak_2', -14, 34), ('pine_1', 4, 38), ('oak_3', 24, 32), ('pine_2', 40, 24), ('oak_1', -44, 8),
             ('pine_2', -26, 50), ('pine_1', -4, 56), ('oak_1', 12, 54), ('pine_3', 34, 52), ('pine_1', 52, 40), ('oak_2', -52, 34)]
    for n, x, y in trees:
        put(n, x, y, rng.uniform(0, 6.28), rng.uniform(0.9, 1.15))
    for i in range(11):
        a = math.radians(200 + i * 14)
        x, y = math.cos(a) * 30, 22 + math.sin(a) * 26
        put(['stone_tall', 'stone_short', 'cairn', 'stone_short'][i % 4], x, y, a + math.pi / 2, 1.15)
    put('rockA', -8, -2, 0.4)
    put('rockB', 16, 4, 2.1)
    for i in range(7):
        put('bush_%d' % (1 + i % 3), rng.uniform(-40, 44), rng.uniform(8, 22), rng.uniform(0, 6.28), rng.uniform(0.9, 1.6))
    for i in range(16):
        put('flowers_%d' % (1 + i % 3), rng.uniform(-30, 30), rng.uniform(-16, 8), rng.uniform(0, 6.28), rng.uniform(0.9, 1.4))
    for i in range(700):
        put('grass_tuft_%d' % (1 + i % 3), rng.uniform(-50, 50), rng.uniform(-22, 30), rng.uniform(0, 6.28), rng.uniform(0.8, 1.5))
    _show(objs, [])
    CR.shoot(os.path.join(out, 'grove_game.png'), target=(0, 12, 2), dist=120, yaw=-90, pitch=52, lens=50, size=(1600, 900))
    CR.shoot(os.path.join(out, 'grove_low.png'), target=(0, 16, 7), dist=90, yaw=-90, pitch=9, lens=40, size=(1600, 900))
    CR.shoot(os.path.join(out, 'grove_close.png'), target=(4, 2, 3), dist=34, yaw=-70, pitch=22, lens=40, size=(1600, 900))
    for o in made:
        bpy.data.objects.remove(o)


def main():
    a = U.args()
    only = None
    if 'only' in a:
        only = a[a.index('only') + 1].split(',')
    U.reset_scene()
    objs = build(only)
    rows = U.report(objs)
    if not only:
        CR.export_glb(OUT, objs, uvs=True, images=True)
        U.patch_glb(OUT)
        print('WROTE', OUT, os.path.getsize(OUT), 'bytes')
    if 'preview' in a:
        i = a.index('preview')
        out = a[i + 1]
        sets = a[i + 2].split(',') if len(a) > i + 2 else ['trees', 'stones', 'small', 'grove']
        preview(objs, out, sets)
    return rows


if __name__ == '__main__':
    main()
