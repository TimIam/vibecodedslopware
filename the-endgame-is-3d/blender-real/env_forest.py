# The Endgame is 3D, real look: Level 2 "The Low Wood" -> assets-real/env_forest.glb (docs/SPEC-REAL.md, Round 2).
#
#   B="C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"
#   "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_forest.py                # build + export
#   ... -- out <file.glb>                       # export somewhere else (a scratch folder: check it, then copy it in)
#   ... -- preview <dir> [sets]                 # sets: trees,down,burnt,floor,scene,each (default: all but each)
#   ... -- only pine_4,fern_1 preview <dir> each   # build just those (no export): quick looks while tuning
#
# The same 27 objects as the toon blender/env_forest.py, under the same names, in the same boxes, origins where the
# toon twins have them (standing trees: the trunk on the ground; fallen ones: AT THE STUMP, lying along +X):
#   pine_4 oak_4 bush_4                          the fourth standing looks (env_trees' builders, new numbers)
#   pine_1__down pine_2__down oak_1__down oak_2__down bush_1__down bush_2__down
#   pine__burnt oak__burnt bush__burnt
#   pine_far_1 pine_far_2 oak_far_1 oak_far_2    light trees for the border rows
#   fern_1..3 mushrooms_1..2 log_mossy stump_mossy root_1..2 litter_1..2
# Everything is procedural and seeded. See assets-real/README-forest.md.
#
# Modules: env_forest_parts.py (the builders that are new here), env_forest_tex.py (the forest floor's leaf atlas);
# from Level 1, read-only: common_real, env_util, env_tex, env_trees, env_rocks.

import bpy
import math
import os
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common_real as CR  # noqa: E402
import env_util as U  # noqa: E402
import env_trees as T  # noqa: E402
import env_forest_tex as FT  # noqa: E402
import env_forest_parts as P  # noqa: E402

OUT = os.path.join(CR.ASSETS_REAL, 'env_forest.glb')


def materials():
    m = CR.mat
    FT._img = None
    fa = FT.atlas()
    return {
        # as env.glb's
        'bark': m('bark', '#9c8872'),
        'leaf': m('leaf', '#5d8a3e'),
        'moss': m('moss', '#6b8a3c'),
        'leaf_card': U.card_mat('leaf_card', '#ffffff'),
        'leaf_card_pine': U.card_mat('leaf_card_pine', '#ffffff'),
        'leaf_card_bush': U.card_mat('leaf_card_bush', '#ffffff'),
        'petal_white': m('petal_white', '#efeadc', double_sided=True),
        'flower_center': m('flower_center', '#d9a136', double_sided=True),
        # the forest's own
        'wood_pale': m('wood_pale', '#d6c096'),           # fresh torn wood
        'wood_old': m('wood_old', '#a8906e'),             # weathered end grain
        'char': m('char', '#3d342d'),
        'ash': m('ash', '#5f5a52'),
        'leaf_card_fern': P.card_mat('leaf_card_fern', fa),
        'leaf_card_litter': P.card_mat('leaf_card_litter', fa),
        'mushroom_cap': m('mushroom_cap', '#b9623c'),
        'mushroom_cap2': m('mushroom_cap2', '#d8b262'),
        'mushroom_stem': m('mushroom_stem', '#e6dcc4'),
    }


# every object's parameters and its toon twin's box (assets/env_forest.glb, Blender axes: x, y, z = up)
def B(x0, x1, y0, y1, z0, z1):
    return ((x0, x1), (y0, y1), (z0, z1))


SPECS = [
    ('pine_4', 'pine', dict(H=21.3, R=7.0, rb=0.62, first=0.13, gap=1.35, droop=0.46, seed=104, per=7, stubs=1, lean=(0.2, -0.3),
                            box=(14.0, 13.8, 21.07), box3=B(-7.0, 7.0, -6.9, 6.9, -0.3, 21.07))),
    ('oak_4', 'oak', dict(H=15.0, R=(5.9, 6.1), fork=0.3, cz=0.6, rz=4.5, rb=0.95, limbs=3, puffs=11, cards=24, tops=3, lean=(-0.7, 0.5),
                          seed=204, gap=(1.2, 0.5), box=(12.44, 12.84, 14.94), box3=B(-6.5, 5.94, -5.73, 7.11, -0.3, 14.94))),
    ('bush_4', 'bush', dict(lobes=[(-0.3, 0.1, 1.5, 1.45, 2.2), (0.75, -0.2, 1.0, 1.1, 1.5)], cards=24, seed=304, twigs=5,
                            blossoms='petal_white', nblossom=7, box=(3.74, 3.54, 2.23))),
    ('pine_1__down', 'pine_down', dict(seed=111, R=4.4, box=B(-1.37, 18.0, -4.76, 4.30, -0.25, 3.97))),
    ('pine_2__down', 'pine_down', dict(seed=112, R=4.1, L=7.2, box=B(-1.37, 17.5, -4.59, 4.03, -0.25, 3.16))),
    ('oak_1__down', 'oak_down', dict(seed=211, diam=10.2, box=B(-2.01, 18.48, -5.02, 4.32, -0.25, 2.34))),
    ('oak_2__down', 'oak_down', dict(seed=212, diam=9.6, box=B(-2.01, 18.06, -4.99, 4.25, -0.25, 2.34))),
    ('bush_1__down', 'bush_down', dict(seed=311, box=B(-0.25, 5.24, -2.36, 2.64, -0.07, 0.98))),
    ('bush_2__down', 'bush_down', dict(seed=312, cx=3.3, cards=18, box=B(-0.25, 5.93, -2.15, 2.45, -0.07, 0.89))),
    ('pine__burnt', 'burnt', dict(seed=121, kind='pine', box=B(-3.40, 3.70, -3.55, 3.60, -0.25, 3.40))),
    ('oak__burnt', 'burnt', dict(seed=221, kind='oak', box=B(-4.40, 3.70, -3.56, 4.19, -0.25, 2.90))),
    ('bush__burnt', 'burnt', dict(seed=321, kind='bush', box=B(-2.09, 2.48, -2.66, 2.55, -0.07, 1.48))),
    ('pine_far_1', 'pine_lite', dict(H=27.0, R=6.3, rb=0.7, first=0.18, gap=2.2, per=6, droop=0.5, seed=131, lean=(0.3, 0.2),
                                     box=B(-6.29, 6.05, -5.68, 6.12, -0.30, 27.0))),
    ('pine_far_2', 'pine_lite', dict(H=33.0, R=8.0, rb=0.85, first=0.22, gap=2.6, per=6, long=4.2, droop=0.58, seed=132, lean=(-0.4, 0.3), taper=0.9,
                                     box=B(-8.25, 7.82, -9.20, 7.34, -0.30, 33.0))),
    ('oak_far_1', 'oak_lite', dict(H=22.0, R=(9.4, 8.4), fork=0.33, cz=0.62, rz=6.8, rb=1.25, limbs=3, puffs=10, cards=10, seed=231,
                                   lean=(0.4, 0.2), box=B(-9.39, 9.61, -8.00, 8.74, -0.35, 22.11))),
    ('oak_far_2', 'oak_lite', dict(H=26.4, R=(11.5, 10.5), fork=0.34, cz=0.63, rz=8.0, rb=1.5, limbs=4, puffs=11, cards=10, seed=232,
                                   lean=(-0.5, 0.4), box=B(-11.51, 11.49, -11.18, 9.91, -0.35, 26.40))),
    ('fern_1', 'fern', dict(seed=401, fronds=8, length=2.6, height=1.5, dry=1, box=B(-2.04, 2.41, -2.97, 2.29, -0.06, 1.43))),
    ('fern_2', 'fern', dict(seed=402, fronds=6, length=2.0, height=1.2, box=B(-2.12, 1.60, -1.81, 1.87, -0.03, 1.11))),
    ('fern_3', 'fern', dict(seed=403, fronds=9, length=3.2, height=2.0, dry=2, box=B(-3.18, 2.80, -2.82, 3.59, -0.09, 1.91))),
    ('mushrooms_1', 'mushrooms', dict(seed=411, cap='mushroom_cap', count=4, box=B(-0.97, 0.59, -1.53, 0.85, -0.08, 1.57))),
    ('mushrooms_2', 'mushrooms', dict(seed=412, cap='mushroom_cap2', count=5, big=0.8, flat=0.36, box=B(-1.41, 1.18, -0.70, 0.90, -0.08, 1.40))),
    ('log_mossy', 'log_mossy', dict(seed=421, L=14.0, r=1.5, box=B(-7.13, 7.06, -1.49, 2.58, -0.42, 3.07))),
    ('stump_mossy', 'stump_mossy', dict(seed=422, r=1.9, h=2.1, box=B(-2.94, 3.41, -3.20, 3.32, -0.39, 2.24))),
    ('root_1', 'root', dict(seed=431, L=6.0, box=B(-3.07, 3.11, -1.07, 0.86, -0.34, 1.20))),
    ('root_2', 'root', dict(seed=432, L=4.5, box=B(-2.35, 2.36, -0.89, 1.03, -0.32, 1.22))),
    ('litter_1', 'litter', dict(seed=441, count=4, spread=2.3, box=B(-2.36, 2.17, -2.54, 2.49, 0.0, 0.18))),
    ('litter_2', 'litter', dict(seed=442, count=2, spread=1.9, box=B(-1.83, 1.90, -1.31, 1.11, 0.0, 0.15))),
]
ORDER = [s[0] for s in SPECS]
MAKERS = {
    'pine': T.pine, 'oak': T.oak, 'bush': T.bush,
    'pine_down': P.pine_down, 'oak_down': P.oak_down, 'bush_down': P.bush_down, 'burnt': P.burnt,
    'pine_lite': P.pine_lite, 'oak_lite': P.oak_lite, 'fern': P.fern, 'mushrooms': P.mushrooms, 'log_mossy': P.log_mossy,
    'stump_mossy': P.stump_mossy, 'root': P.root, 'litter': P.litter,
}


def build(only=None):
    M = materials()
    objs = []
    for name, kind, S in SPECS:
        if only and name not in only:
            continue
        ob = MAKERS[kind](M, name, S)
        if 'box3' in S:                       # (env_trees fits a size; this puts the box where the toon twin's is)
            P.fit_box(ob, S['box3'])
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
    sel = [o for o in objs if o.name in names]
    sel.sort(key=lambda o: names.index(o.name))
    x = 0.0
    top = 0.0
    for o in sel:
        lo, hi = U.bounds(o)
        o.location = (x - lo.x, 0, 0)
        x += (hi.x - lo.x) + gap
        top = max(top, hi.z)
    return sel, (x - gap) / 2, x - gap, top


def preview(objs, out, sets, row_fn=None):
    os.makedirs(out, exist_ok=True)
    CR.preview_vertex_colors(objs)
    U.preview_cards()
    CR.studio(sun_dir=(-0.6, -0.5, 0.62))

    def row(tag, names, gap, lens=70):
        sel, mid, width, top = _row(objs, names, gap)
        if not sel:
            return
        _show(objs, sel)
        for o in objs:
            if o not in sel:
                o.location = (0, 900, 0)
        d = max(width * 1.35, top * 2.4, 6.0) * lens / 36
        CR.shoot(os.path.join(out, tag + '_side.png'), target=(mid, 0, top * 0.46), dist=d, yaw=-90, pitch=7, lens=lens, size=(1600, 900))
        CR.shoot(os.path.join(out, tag + '_game.png'), target=(mid, 0, top * 0.3), dist=d * 1.05, yaw=-90, pitch=52, lens=lens, size=(1600, 900))
    if row_fn:
        return row_fn(row)
    if 'trees' in sets:
        row('trees', ['pine_4', 'oak_4', 'pine_far_1', 'pine_far_2', 'oak_far_1', 'oak_far_2'], 3.0)
        row('bush', ['bush_4', 'bush_1__down', 'bush_2__down', 'bush__burnt'], 1.0)
    if 'down' in sets:
        row('down_pine', ['pine_1__down', 'pine_2__down'], 2.0)
        row('down_oak', ['oak_1__down', 'oak_2__down'], 2.0)
    if 'burnt' in sets:
        row('burnt', ['pine__burnt', 'oak__burnt', 'bush__burnt'], 1.5)
    if 'floor' in sets:
        row('ferns', ['fern_1', 'fern_2', 'fern_3', 'litter_1', 'litter_2'], 0.8)
        row('shrooms', ['mushrooms_1', 'mushrooms_2', 'root_1', 'root_2'], 0.6)
        row('deadwood', ['log_mossy', 'stump_mossy'], 1.5)
    if 'each' in sets:
        for o in objs:
            row(o.name, [o.name], 0.0)
    if 'scene' in sets:
        scene(objs, out)


def scene(objs, out):
    """A corner of the wood: border trees behind, fallen and burnt trees, the floor's dressing."""
    import random
    rng = random.Random(4)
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
    for o in objs:
        o.location = (0, 900, 0)
    for row, y in enumerate((34, 48, 64)):
        for i in range(9):
            x = -56 + i * 14 + rng.uniform(-4, 4)
            put(rng.choice(['pine_far_1', 'pine_far_2', 'pine_far_1', 'oak_far_1', 'oak_far_2']), x, y + rng.uniform(-4, 4), rng.uniform(0, 6.28),
                rng.uniform(0.9, 1.2))
    put('pine_4', -30, 14, 0.4, 0.8)
    put('oak_4', 26, 16, 1.0, 0.82)
    put('pine_1__down', -20, 2, 0.3)
    put('oak_1__down', 4, -6, -0.4)
    put('pine_2__down', 22, 4, 2.6)
    put('oak_2__down', -34, -12, 0.9)
    put('bush_4', -8, 12, 0, 1.35)
    put('bush_1__down', 12, 12, 0.5)
    put('bush_2__down', -2, -16, 2.0)
    put('pine__burnt', 34, -8, 0.5)
    put('oak__burnt', -14, -10, 1.5)
    put('bush__burnt', 16, -14, 0.5)
    put('log_mossy', -4, 20, 0.3, 1.2)
    put('stump_mossy', 38, 10, 0.3, 1.2)
    put('root_1', 14, 22, 0.6, 1.3)
    put('root_2', -40, 6, 2.6, 1.3)
    for i in range(34):
        put('fern_%d' % (1 + i % 3), rng.uniform(-46, 46), rng.uniform(-22, 26), rng.uniform(0, 6.28), rng.uniform(0.8, 1.3))
    for i in range(12):
        put('mushrooms_%d' % (1 + i % 2), rng.uniform(-40, 40), rng.uniform(-20, 20), rng.uniform(0, 6.28), rng.uniform(1.0, 1.5))
    for i in range(26):
        put('litter_%d' % (1 + i % 2), rng.uniform(-44, 44), rng.uniform(-22, 24), rng.uniform(0, 6.28), rng.uniform(1.0, 1.6))
    _show(objs, [])
    CR.shoot(os.path.join(out, 'scene_game.png'), target=(0, 8, 2), dist=120, yaw=-90, pitch=52, lens=50, size=(1600, 900))
    CR.shoot(os.path.join(out, 'scene_low.png'), target=(0, 10, 5), dist=84, yaw=-90, pitch=11, lens=40, size=(1600, 900))
    CR.shoot(os.path.join(out, 'scene_close.png'), target=(2, -2, 1.5), dist=36, yaw=-72, pitch=24, lens=40, size=(1600, 900))
    for o in made:
        bpy.data.objects.remove(o)


def main():
    a = U.args()
    only = a[a.index('only') + 1].split(',') if 'only' in a else None
    out_glb = a[a.index('out') + 1] if 'out' in a else OUT
    U.reset_scene()
    U._card_mats.clear()
    objs = build(only)
    rows = U.report(objs)
    print('TOTAL tris', sum(r[1] for r in rows))
    if not only:
        CR.export_glb(out_glb, objs, uvs=True, images=True)
        U.patch_glb(out_glb)
        print('WROTE', out_glb, os.path.getsize(out_glb), 'bytes')
    if 'preview' in a:
        i = a.index('preview')
        sets = a[i + 2].split(',') if len(a) > i + 2 and a[i + 2] not in ('out', 'only') else ['trees', 'down', 'burnt', 'floor', 'scene']
        preview(objs, a[i + 1], sets)
    return rows


if __name__ == '__main__':
    main()
