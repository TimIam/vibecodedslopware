# The Endgame is 3D, real look: Level 4 "THE VILLAGES" scenery -> assets-real/env_village.glb (docs/SPEC-REAL.md).
#
#   B="C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"
#   "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_village.py                 # build + export
#   "$B" ... env_village.py -- out <file.glb>              # export somewhere else (check it, then copy it in)
#   "$B" ... env_village.py -- preview <dir> [sets]        # + pictures; sets: houses,ruins,small,street (default all)
#   "$B" ... env_village.py -- only cottage_1,well preview <dir> each      # build just those, no export: for tuning
#
# The same 32 objects as the toon twin (blender/env_village.py), under the same names, on the same footprints, each
# built round the centre of its rules footprint on the ground, a building's front (south) toward -Y:
#   cottage_1..4 (+__down), inn_1..4 (+__down), well, stall_1..3, barrel, crate (+__down), cart_wreck, garden_bed,
#   cobbles_1..2.
# Procedural and seeded: a rebuild gives the same file. See assets-real/README-village.md.
#
# Modules: env_village_kit.py (the builder, walls, windows, doors, chimneys, tiles), env_village_houses.py (cottages,
# inn, their ruins), env_village_props.py (well, stalls, barrel, crate, wreck, garden, setts).

import bpy
import math
import os
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common_real as CR  # noqa: E402
import env_util as U  # noqa: E402
import env_village_houses as H  # noqa: E402
import env_village_props as P  # noqa: E402

OUT = os.path.join(CR.ASSETS_REAL, 'env_village.glb')
TOON = os.path.join(CR.ASSETS_TOON, 'env_village.glb')

ORDER = (['cottage_%d' % i for i in (1, 2, 3, 4)] + ['cottage_%d__down' % i for i in (1, 2, 3, 4)]
         + ['inn_%d' % i for i in (1, 2, 3, 4)] + ['inn_%d__down' % i for i in (1, 2, 3, 4)] + ['well', 'well__down']
         + ['stall_%d' % i for i in (1, 2, 3)] + ['stall_%d__down' % i for i in (1, 2, 3)]
         + ['barrel', 'barrel__down', 'crate', 'crate__down', 'cart_wreck', 'garden_bed', 'cobbles_1', 'cobbles_2'])


def makers():
    m = {}
    for v in range(4):
        m['cottage_%d' % (v + 1)] = lambda v=v: H.cottage(v)
        m['cottage_%d__down' % (v + 1)] = lambda v=v: H.cottage_down(v)
        m['inn_%d__down' % (v + 1)] = lambda v=v: H.inn_down(v)
    for v in range(2):
        m['inn_%d' % (v + 1)] = lambda v=v: H.inn(v)
    for v in range(3):
        m['stall_%d' % (v + 1)] = lambda v=v: P.stall(v)
        m['stall_%d__down' % (v + 1)] = lambda v=v: P.stall_down(v)
    m.update({'well': P.well, 'well__down': P.well_down, 'barrel': P.barrel, 'barrel__down': P.barrel_down, 'crate': P.crate,
              'crate__down': P.crate_down, 'cart_wreck': P.cart_wreck, 'garden_bed': P.garden_bed,
              'cobbles_1': lambda: P.cobbles(1), 'cobbles_2': lambda: P.cobbles(2)})
    return m


def build(only=None):
    mk = makers()
    objs = []
    by = {}
    for name in ORDER:
        if only and name not in only:
            continue
        if name in ('inn_3', 'inn_4'):                     # the 2D look is seed % 2: the same meshes as inn_1, inn_2
            src = by.get('inn_%d' % (int(name[-1]) - 2))
            if not src:
                continue
            ob = bpy.data.objects.new(name, src.data)
            bpy.context.scene.collection.objects.link(ob)
            H.SMOKE[name] = H.SMOKE[src.name]
        else:
            ob = mk[name]()
            ob.name = name
            ob.data.name = name
        by[name] = ob
        objs.append(ob)
    return objs


# ------------------------------------------------------------------------------------------------ checks

def glb_boxes(path):
    """name -> (lo, hi, triangles) per node of a GLB, in glTF axes (x east, y up, z south)."""
    j, _ = U.read_glb(path)
    out = {}
    for n in j['nodes']:
        if 'mesh' not in n:
            continue
        lo, hi, t = [1e9] * 3, [-1e9] * 3, 0
        for p in j['meshes'][n['mesh']]['primitives']:
            a = j['accessors'][p['attributes']['POSITION']]
            for i in range(3):
                lo[i], hi[i] = min(lo[i], a['min'][i]), max(hi[i], a['max'][i])
            t += j['accessors'][p['indices']]['count'] // 3
        out[n['name']] = (lo, hi, t)
    return out, j


def check(path):
    """Compares the exported file with the toon twin: every name there, boxes side by side."""
    toon, _ = glb_boxes(TOON)
    real, j = glb_boxes(path)
    missing = [n for n in toon if n not in real]
    extra = [n for n in real if n not in toon]
    print('CHECK names: toon %d, real %d, missing %s, extra %s' % (len(toon), len(real), missing, extra))
    total = 0
    for n in toon:
        if n not in real:
            continue
        (a0, a1, at), (b0, b1, bt) = toon[n], real[n]
        ds = [(b1[i] - b0[i]) - (a1[i] - a0[i]) for i in range(3)]
        total += bt
        print('CHECK %-17s tris %5d (toon %4d)  x %6.2f..%5.2f  up %5.2f..%5.2f  z %6.2f..%5.2f   size - toon: %5.2f %5.2f %5.2f' % (
            n, bt, at, b0[0], b1[0], b0[1], b1[1], b0[2], b1[2], ds[0], ds[1], ds[2]))
    print('CHECK triangles in all', total, ' materials', len(j.get('materials', [])), ' meshes', len(j['meshes']))
    for k in sorted(H.SMOKE):
        print('SMOKE %-12s %s' % (k, H.SMOKE[k]))
    return not missing


# ------------------------------------------------------------------------------------------------ previews

def _dummy():
    """A hero-sized figure (6.5 tall) to judge scale by."""
    import bmesh
    bm = bmesh.new()
    U.lathe(bm, [(0.0, 0.0), (0.8, 0.0), (0.9, 2.6), (1.1, 4.6), (0.5, 5.2), (0.62, 5.9), (0.3, 6.5), (0.0, 6.5)], segs=8)
    ob = U.new_obj('dummy', bm, [CR.mat('cloth_dummy', '#7a5a8a')])
    return ob


def preview(objs, out, sets):
    os.makedirs(out, exist_ok=True)
    CR.preview_vertex_colors(objs)
    by = {o.name: o for o in objs}
    made = []

    def put(name, x, y, rot=0.0):
        src = by.get(name)
        if not src:
            return None
        o = bpy.data.objects.new(name + '_i', src.data)
        o.location = (x, y, 0)
        o.rotation_euler = (0, 0, rot)
        bpy.context.scene.collection.objects.link(o)
        made.append(o)
        return o

    def clear():
        for o in made:
            bpy.data.objects.remove(o)
        made.clear()

    for o in objs:
        o.hide_render = True
    dummy = _dummy()
    dummy.hide_render = True
    by['dummy'] = dummy

    def row(tag, names, gap=4.0, pitch=(52, 14), lens=70, sun=None):
        sel = [n for n in names if n in by]
        if not sel:
            return
        x, top, depth = 0.0, 0.0, 0.0
        for n in sel:
            lo, hi = U.bounds(by[n])
            put(n, x - lo.x, 0)
            x += (hi.x - lo.x) + gap
            top = max(top, hi.z)
            depth = max(depth, hi.y - lo.y)
        put('dummy', x + 1.0 - gap, -depth / 2 - 1)
        width = x + 2 - gap
        d = max(width * 1.25, top * 2.6, 40) * lens / 36
        for pv in pitch:
            CR.shoot(os.path.join(out, '%s_%d.png' % (tag, pv)), target=(width / 2, 0, top * 0.38), dist=d, yaw=-90, pitch=pv, lens=lens, size=(1600, 900))
        clear()

    # (lit from the camera's left so forms and colours can be judged; 'street' as the game lights it)
    CR.studio(sun_dir=(-0.6, -0.5, 0.62))
    if 'houses' in sets:
        row('cottages', ['cottage_1', 'cottage_2', 'cottage_3', 'cottage_4'])
        row('inns', ['inn_1', 'inn_2'], gap=6)
        row('close_cottage', ['cottage_2'], pitch=(30,), lens=50)
        row('close_inn', ['inn_1'], pitch=(30,), lens=50)
    if 'ruins' in sets:
        row('cottage_ruins', ['cottage_%d__down' % i for i in (1, 2, 3, 4)], pitch=(52,))
        row('inn_ruins', ['inn_1__down', 'inn_2__down'], pitch=(52,))
        row('inn_ruins_b', ['inn_3__down', 'inn_4__down'], pitch=(52,))
    if 'small' in sets:
        row('well_stalls', ['well', 'stall_1', 'stall_2', 'stall_3'], pitch=(52, 16))
        row('small', ['barrel', 'crate', 'barrel__down', 'crate__down', 'cart_wreck', 'well__down'], gap=2.5, pitch=(52, 20))
        row('stalls_down', ['stall_1__down', 'stall_2__down', 'stall_3__down'], gap=2.5, pitch=(52,))
        row('ground', ['garden_bed', 'cobbles_1', 'cobbles_2'], gap=2.5, pitch=(52,))
    if 'each' in sets:
        for o in objs:
            row(o.name, [o.name], pitch=(52, 18))
    if 'street' in sets:
        # a corner of a village as the game sees it: the sun behind the houses, the camera 52 degrees down from the south
        for o in list(bpy.data.objects):
            if o.type == 'LIGHT' or o.name.startswith('studio_floor'):
                bpy.data.objects.remove(o)
        CR.studio(sun_dir=(-0.55, 0.45, 0.72))
        lay = [('inn_1', 0, 20), ('cottage_1', -34, 22), ('cottage_2', 36, 24), ('cottage_3', -30, -22), ('cottage_4', 30, -24),
               ('well', 2, -6), ('stall_1', -12, -2), ('stall_2', 16, -4), ('stall_3', 16, -16), ('barrel', 19, 12), ('barrel', 22, 13),
               ('crate', 20, 9), ('garden_bed', -52, -18), ('cart_wreck', -8, -20), ('cottage_1__down', 60, -18), ('well__down', -20, -12),
               ('stall_1__down', 0, -30), ('barrel__down', 6, -22), ('crate__down', 10, -22), ('dummy', 4, -12)]
        for k in range(18):
            lay.append(('cobbles_%d' % (1 + k % 2), -4 + (k % 6) * 8.4 - 16 + (k // 6 % 2) * 4.2, -2 - (k // 6) * 5.6))
        for n, x, y in lay:
            put(n, x, y)
        CR.shoot(os.path.join(out, 'street_game.png'), target=(4, 0, 4), dist=190, yaw=-90, pitch=52, lens=50, size=(1600, 900))
        CR.shoot(os.path.join(out, 'street_low.png'), target=(2, 4, 7), dist=95, yaw=-78, pitch=14, lens=40, size=(1600, 900))
        clear()


def main():
    a = U.args()
    only = a[a.index('only') + 1].split(',') if 'only' in a else None
    out = a[a.index('out') + 1] if 'out' in a else OUT
    U.reset_scene()
    objs = build(only)
    U.report(objs)
    if not only:
        CR.export_glb(out, objs)
        U.patch_glb(out)
        print('WROTE', out, os.path.getsize(out), 'bytes')
        check(out)
    if 'preview' in a:
        i = a.index('preview')
        sets = a[i + 2].split(',') if len(a) > i + 2 and a[i + 2] not in ('only', 'out') else ['houses', 'ruins', 'small', 'street']
        preview(objs, a[i + 1], sets)


if __name__ == '__main__':
    main()
