# The Endgame is 3D, real look: Level 6 "INSIDE THE WALLS", the city set -> assets-real/env_city.glb
# (docs/SPEC-REAL.md, Round 2). The castle level reuses the set for its yard.
#
#   B="C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"
#   "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_city.py                    # build + export
#   "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_city.py -- out <file.glb>  # export elsewhere
#   ... -- only city_house_n,city_pub preview <dir>     # build just the names that start so, no export, pictures
#   ... -- preview <dir> [sheets]                        # sheets: houses_n houses_w shops pubs big ruins market walls front
#
# The same 130 objects as the toon twin (blender/env_city.py), under the same names, on the same footprints, origins
# at the middle of the rules footprint on the ground. Procedural and seeded: a rebuild gives the same file.
# See assets-real/README-city.md.
#
# Modules: env_city_kit.py (materials, the mesh builder, baked light, roofs, masonry, windows, doors ...),
# env_city_houses.py (buildings, wrecks, ruins, interiors), env_city_street.py (market, street furniture, canals,
# bridges, the town walls), env_city_castle.py (the castle front and the keep behind it).

import bpy
import json
import math
import os
import struct
import sys
import time
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common_real as CR  # noqa: E402
import env_util as U  # noqa: E402
import env_city_kit as KIT  # noqa: E402
import env_city_houses as H  # noqa: E402
import env_city_street as S  # noqa: E402
import env_city_castle as C  # noqa: E402

OUT = os.path.join(CR.ASSETS_REAL, 'env_city.glb')
TOON = os.path.join(CR.ASSETS_TOON, 'env_city.glb')


def build_all(only=None):
    out = []

    def want(name):
        return not only or any(name.startswith(o) for o in only)

    def add(name, fn, *a, **kw):
        if want(name):
            t = time.time()
            ob = fn(name, *a, **kw)
            ob.name = name
            ob.data.name = name
            out.append(ob)
            print('BUILT %-28s %5d tris  %.1fs' % (name, KIT.tri_count(ob), time.time() - t))
            sys.stdout.flush()

    st_name = lambda base, st: base if st == 0 else '%s__stage%d' % (base, st)
    # buildings: <kind>_<size>_<look>[__stageN]; size n = narrow (nominal 24 wide), w = wide (42)
    for size in ('n', 'w'):
        for look in (1, 2, 3):
            for st in (0, 1, 2):
                add(st_name('city_house_%s_%d' % (size, look), st), H.building, 'city_house', size, look, st)
        for look in (1, 2, 3, 4):
            for st in (0, 1):
                add(st_name('city_shop_%s_%d' % (size, look), st), H.building, 'city_shop', size, look, st)
        add('city_shop_%s__stage2' % size, H.building, 'city_shop', size, 1, 2)      # the awning is gone: one for all four
        for st in (0, 1, 2):
            add(st_name('city_pub_%s' % size, st), H.building, 'city_pub', size, 1, st)
        add('city_shop_%s__down' % size, H.wreck, 'city_shop', size)
        add('city_pub_%s__down' % size, H.wreck, 'city_pub', size)
        add('city_house_%s__ruin' % size, H.ruin, size)
    for st in (0, 1, 2):
        add(st_name('city_inn', st), H.building, 'city_inn', 'big', 1, st)
        add(st_name('city_chapel', st), H.building, 'city_chapel', 'big', 1, st)
    add('city_inn__down', H.wreck, 'city_inn', 'big')
    for alt in (0, 1):
        add('city_inn__ruin_%d' % (alt * 2 + 1), H.interior_inn, alt)
        add('city_inn__ruin_%d' % (alt * 2 + 2), H.interior_inn, alt, True)
    for alt in (0, 1):
        add('city_chapel__ruin_%d' % (alt * 2 + 1), H.interior_chapel, alt)
        add('city_chapel__ruin_%d' % (alt * 2 + 2), H.interior_chapel, alt, True)
    # market and street
    for st in (0, 1, 2):
        add(st_name('city_fountain', st), S.fountain, st)
    add('city_fountain__ruin', S.fountain_ruin)
    for v in range(4):
        add('city_tent_%d' % (v + 1), S.tent, v)
        add('city_tent_%d__down' % (v + 1), S.tent_down, v)
    add('city_stall', S.stall)
    for v in range(3):
        add('city_stall__down_%d' % (v + 1), S.stall_down, v)
    add('city_lamp', S.lamp)
    for v in range(4):
        add('city_rubble_%d' % (v + 1), S.rubble, v)
    for v in range(4):
        add('city_rubble_big_%d' % (v + 1), S.rubble, v, True)
    add('city_drain', S.decal_drain)
    add('city_straw', S.decal_straw)
    add('city_puddle', S.decal_puddle)
    # canals
    add('city_canal', S.canal)
    add('city_canal_water', S.canal_water)
    for v in range(3):
        add('city_canal_fill_%d' % (v + 1), S.canal_fill, v)
    add('city_bridge', S.bridge)
    # walls
    for arch in (False, True):
        nm = 'city_wall_side_w' + ('_arch' if arch else '')
        add(nm, S.side_wall, arch)
        add(nm.replace('side_w', 'side_e'), S.side_wall, arch, True)
    add('city_south_ruin', S.south_wall, True)
    add('city_south_gate', S.south_wall, False)
    # the castle front
    for st in range(5):
        add(st_name('cf_wall', st), C.cf_wall, st)
        add(st_name('cf_tower_1', st), C.cf_tower, -1, st)
        add(st_name('cf_tower_2', st), C.cf_tower, 1, st)
        add(st_name('cf_gate', st), C.cf_gate, st)
    add('cf_wall__rubble', C.cf_breach, 'wall', 45.0, 37.0)
    add('cf_tower_1__rubble', C.cf_breach, 'tower', 50.0, 40.0, -1)
    add('cf_tower_2__rubble', C.cf_breach, 'tower', 50.0, 40.0, 1)
    add('cf_gate__rubble', C.cf_breach, 'gate', 26.0, 37.0)
    add('cf_tear_l', C.cf_tear, 'l')
    add('cf_tear_r', C.cf_tear, 'r')
    add('city_castle_backdrop', C.castle_backdrop)
    return out


# ------------------------------------------------------------------------------------------------ checks

def glb_boxes(path):
    """name -> (min xyz, max xyz, triangles, materials) read from a GLB's JSON (three.js axes: y up)."""
    with open(path, 'rb') as f:
        buf = f.read()
    jlen = struct.unpack_from('<I', buf, 12)[0]
    j = json.loads(buf[20:20 + jlen].decode('utf8'))
    out = {}
    for n in j['nodes']:
        if 'mesh' not in n:
            continue
        lo, hi, tris, mats = [1e9] * 3, [-1e9] * 3, 0, []
        for p in j['meshes'][n['mesh']]['primitives']:
            a = j['accessors'][p['attributes']['POSITION']]
            lo = [min(lo[i], a['min'][i]) for i in range(3)]
            hi = [max(hi[i], a['max'][i]) for i in range(3)]
            tris += j['accessors'][p['indices']]['count'] // 3
            mats.append(j['materials'][p['material']]['name'])
        out[n['name']] = (lo, hi, tris, mats, n.get('translation'), n.get('scale'), n.get('rotation'))
    return out


def check(path, tol=1.6, ztol=3.5):
    """Every object of the toon twin is in the file, at the origin, with the same footprint (to within tol) and
    about the same height. Prints what differs; returns the number of problems."""
    a, b = glb_boxes(TOON), glb_boxes(path)
    bad = 0
    for name, (lo, hi, tris, mats, tr, sc, ro) in a.items():
        if name not in b:
            print('CHECK missing', name)
            bad += 1
            continue
        lo2, hi2, tris2, mats2, tr2, sc2, ro2 = b[name]
        if tr2 or sc2 or ro2:
            print('CHECK transform on', name, tr2, sc2, ro2)
            bad += 1
        d = [abs(lo[i] - lo2[i]) for i in (0, 2)] + [abs(hi[i] - hi2[i]) for i in (0, 2)]
        dz = abs(hi[1] - hi2[1])
        dlo = abs(lo[1] - lo2[1])
        loose = '__down' in name or '__rubble' in name or '__ruin' in name      # scattered wreckage: within the plot is what matters
        if name.endswith('_arch'):
            dlo = 0.0                                                            # (the culvert's jambs go down to the water)
        if max(d) > (tol if not loose else 5.0) or dz > ztol or dlo > 1.0:
            print('CHECK box %-26s toon x %.1f..%.1f z %.1f..%.1f y %.1f..%.1f | real x %.1f..%.1f z %.1f..%.1f y %.1f..%.1f' % (
                name, lo[0], hi[0], lo[2], hi[2], lo[1], hi[1], lo2[0], hi2[0], lo2[2], hi2[2], lo2[1], hi2[1]))
            bad += 1
    for name in b:
        if name not in a:
            print('CHECK extra', name)
            bad += 1
    print('CHECK %d objects in the toon file, %d in the real one, %d problems' % (len(a), len(b), bad))
    return bad


def report(objs):
    total = 0
    for o in objs:
        lo, hi = U.bounds(o)
        t = KIT.tri_count(o)
        total += t
        print('ASSET %-28s tris=%5d  x %.1f..%.1f  y %.1f..%.1f  z %.1f..%.1f  mats=%s' % (
            o.name, t, lo.x, hi.x, lo.y, hi.y, lo.z, hi.z, ','.join(m.name for m in o.data.materials)))
    print('TOTAL objects=%d tris=%d' % (len(objs), total))


# ------------------------------------------------------------------------------------------------ previews

SHEETS = {
    'houses_n': ['city_house_n_1', 'city_house_n_2', 'city_house_n_3', 'city_house_n_1__stage1', 'city_house_n_1__stage2'],
    'houses_w': ['city_house_w_1', 'city_house_w_2', 'city_house_w_3', 'city_house_w_3__stage2'],
    'shops': ['city_shop_n_1', 'city_shop_n_2', 'city_shop_w_3', 'city_shop_w_4', 'city_shop_n__stage2'],
    'pubs': ['city_pub_n', 'city_pub_w', 'city_pub_n__stage1', 'city_pub_w__stage2'],
    'big': ['city_inn', 'city_chapel', 'city_inn__stage2', 'city_chapel__stage2'],
    'wrecks': ['city_shop_n__down', 'city_pub_w__down', 'city_inn__down', 'city_house_n__ruin', 'city_house_w__ruin'],
    'interiors': ['city_inn__ruin_1', 'city_inn__ruin_4', 'city_chapel__ruin_1', 'city_chapel__ruin_2'],
    'tents': ['city_tent_1', 'city_tent_2', 'city_tent_3', 'city_tent_4', 'city_tent_3__down'],
    'stalls': ['city_stall', 'city_stall__down_1', 'city_stall__down_2', 'city_lamp', 'city_rubble_1', 'city_rubble_2', 'city_rubble_big_1',
               'city_canal_fill_1', 'city_drain', 'city_straw', 'city_puddle'],
    'fountain': ['city_fountain', 'city_fountain__stage1', 'city_fountain__stage2', 'city_fountain__ruin'],
    'walls': ['city_wall_side_w', 'city_wall_side_w_arch', 'city_bridge'],
    'south': ['city_south_ruin'],
    'southgate': ['city_south_gate'],
    'canal': ['city_canal'],
    'front': ['cf_wall', 'cf_tower_1', 'cf_gate', 'cf_tower_2', 'cf_wall__stage4'],
    'front_dmg': ['cf_tower_1__stage4', 'cf_gate__stage4', 'cf_wall__rubble', 'cf_gate__rubble', 'cf_tower_1__rubble', 'cf_tear_l'],
    'backdrop': ['city_castle_backdrop'],
}


def preview(objs, out, sheets):
    os.makedirs(out, exist_ok=True)
    CR.preview_vertex_colors(objs)
    # late afternoon, as the level is lit: a low warm sun from the south-west
    CR.studio(sun_dir=(-0.62, -0.5, 0.6), sun=3.0, ground='#8b857a', floor_size=1600)
    fl = bpy.data.materials.get('studio_floor')
    if fl:
        fl.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = CR.lin('#8d8576')
    by = {o.name: o for o in objs}
    for tag in sheets:
        names = [n for n in SHEETS.get(tag, [tag]) if n in by]
        if not names:
            continue
        x = 0.0
        top = 0.0
        depth = 0.0
        for o in objs:
            o.hide_render = o.name not in names
            o.location = (0, 0, 0)
        for n in names:
            o = by[n]
            lo, hi = U.bounds(o)
            o.location = (x - lo.x, 0, 0)
            x += (hi.x - lo.x) + 3.0
            top = max(top, hi.z)
            depth = max(depth, hi.y - lo.y)
        width = x - 3.0
        mid = width / 2
        lens = 70
        d = max(width * 1.25, top * 2.6, depth * 1.6) * lens / 36
        CR.shoot(os.path.join(out, tag + '_game.png'), target=(mid, 0, top * 0.3), dist=d * 1.05, yaw=-90, pitch=52, lens=lens, size=(1800, 1000))
        CR.shoot(os.path.join(out, tag + '_low.png'), target=(mid, 0, top * 0.42), dist=d, yaw=-72, pitch=16, lens=lens, size=(1800, 1000))
        print('SHOT', tag)


def main():
    a = U.args()
    only = a[a.index('only') + 1].split(',') if 'only' in a else None
    out = a[a.index('out') + 1] if 'out' in a else OUT
    U.reset_scene()
    t0 = time.time()
    objs = build_all(only)
    report(objs)
    print('BUILD %.0f s' % (time.time() - t0))
    if not only:
        # (written beside the target and only moved over it once it has passed the check: the game may be reading it)
        tmp = out[:-4] + '.tmp.glb'
        CR.export_glb(tmp, objs)
        U.patch_glb(tmp, cards={})
        bad = check(tmp)
        if bad and 'force' not in a:
            print('NOT WRITTEN: %d problems (the file is at %s)' % (bad, tmp))
        else:
            os.replace(tmp, out)
            print('WROTE', out, os.path.getsize(out), 'bytes')
    if 'preview' in a:
        i = a.index('preview')
        sheets = a[i + 2].split(',') if len(a) > i + 2 else list(SHEETS)
        preview(objs, a[i + 1], sheets)


if __name__ == '__main__':
    main()
