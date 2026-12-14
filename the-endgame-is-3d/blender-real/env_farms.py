# The Endgame is 3D, real look: Level 3, THE FARMS: scenery and prop-state models -> assets-real/env_farms.glb
# (docs/SPEC-REAL.md, "Round 2"). The stylized-realism twin of assets/env_farms.glb (blender/env_farms.py).
#
#   B="C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"
#   "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_farms.py                 # build, check, install
#   "$B" ... env_farms.py -- out <file.glb>                  # build and check, write there instead (nothing is installed)
#   "$B" ... env_farms.py -- preview <dir> [sets]            # + pictures; sets: barns,huts,downs,small,mill,farm (default all)
#   "$B" ... env_farms.py -- only barn_1,hay_2 preview <dir> each    # just those, no export: for tuning
#
# The same 45 objects as the toon twin, under the same names, fitted to the same boxes, origins on the ground in the
# middle of the rules' footprint, a building's door to the south (-Y). Everything is procedural and seeded. The file
# is written to a temporary place, read back and compared with the toon twin name by name and box by box, and only
# then copied into assets-real/. Run tools/manifest.mjs afterwards. See assets-real/README-farms.md.
#
# Modules: env_farms_kit.py (builder, roofs, walls, colour passes), env_farms_build.py (barn, farmhouse and their
# wrecks), env_farms_crops.py (wheat, cabbages, hay, fence, scarecrow, far-field rows), env_farms_mill.py (windmill and
# sails), env_farms_critters.py (the rigid animal poses, baked from the critter files).

import bpy
import math
import os
import shutil
import sys
import tempfile
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common_real as CR  # noqa: E402
import env_util as U  # noqa: E402
import env_farms_kit as KIT  # noqa: E402
import env_farms_crops as C  # noqa: E402
import env_farms_build as B  # noqa: E402
import env_farms_mill as MILL  # noqa: E402
import env_farms_critters as CRIT  # noqa: E402

OUT = os.path.join(CR.ASSETS_REAL, 'env_farms.glb')
TOON = os.path.join(CR.ASSETS_TOON, 'env_farms.glb')

# role -> colour (the brightest the surface gets: COLOR_0 only ever darkens it). Stone, moss and the like are Level 1's.
ROLES = {
    'wood': '#ac9070',          # weathered boards, rails, door leaves, shutters
    'wood_dark': '#7c624a',     # oak frames, posts, beams, loose timbers
    'wood_wattle': '#8d7354',   # the wattle where daub has fallen
    'roof': '#b4a38e',          # split shingles, silvered
    'thatch': '#cdb678',        # barn 3, the farmhouse, the mill's cap, the scarecrow's hat
    'plaster': '#ddd0b2',       # lime-washed daub, the mill's render
    'stone': '#cbc0a8',
    'stone_dark': '#a79e8e',
    'hole': '#1a130d',          # doorways, windows
    'soil': '#7a5f46',          # the floor under a wreck, the threshing floor
    'hay': '#e4cf88',
    'wheat': '#dcbf68',
    'cabbage': '#aecb7a',
    'moss': '#6b8a3c',
    'metal_dark': '#565860',    # hinges, the weathervane, hooks
    'rope': '#a8936a',
    'water': '#3b4a4a',
    'cloth_main': '#9c5642',    # the scarecrow's coat
    'cloth_trim': '#dacfb2',    # sack cloth, sailcloth
}


def materials():
    # (double-sided throughout, as the toon file is: crops, cloth, boards and thatch fringes are single sheets)
    return {k: CR.mat(k, v, double_sided=True) for k, v in ROLES.items()}


def toon_boxes():
    """{name: (lo, hi)} in Blender coordinates and the node order, read from the toon twin."""
    j, _ = U.read_glb(TOON)
    out, order, at = {}, [], {}
    for n in j['nodes']:
        if 'mesh' not in n:
            continue
        lo, hi = [1e9] * 3, [-1e9] * 3
        for p in j['meshes'][n['mesh']]['primitives']:
            a = j['accessors'][p['attributes']['POSITION']]
            for i in range(3):
                lo[i] = min(lo[i], a['min'][i])
                hi[i] = max(hi[i], a['max'][i])
        out[n['name']] = (Vector((lo[0], -hi[2], lo[1])), Vector((hi[0], -lo[2], hi[1])))   # glTF (x, up, south) -> Blender
        t = n.get('translation', [0, 0, 0])
        at[n['name']] = Vector((t[0], -t[2], t[1]))
        order.append(n['name'])
    return out, order, at


def makers(M):
    mk = {}
    for v in (1, 2, 3):
        mk['barn_%d' % v] = lambda v=v: B.barn(M, 'barn_%d' % v, v)
        mk['barn_%d__down' % v] = lambda v=v: B.barn_down(M, 'barn_%d__down' % v, v)
        mk['hay_%d' % v] = lambda v=v: C.hay(M, 'hay_%d' % v, v - 1)
        mk['hay_%d__down' % v] = lambda v=v: C.hay_down(M, 'hay_%d__down' % v, v - 1)
    for v in (1, 2):
        mk['hut_%d' % v] = lambda v=v: B.hut(M, 'hut_%d' % v, v)
        mk['hut_%d__down' % v] = lambda v=v: B.hut_down(M, 'hut_%d__down' % v, v)
        mk['fence_%d' % v] = lambda v=v: C.fence(M, 'fence_%d' % v, v)
        mk['fence_%d__down' % v] = lambda v=v: C.fence_down(M, 'fence_%d__down' % v, v)
    for v in (1, 2, 3, 4):
        mk['wheat_%d' % v] = lambda v=v: C.wheat(M, 'wheat_%d' % v, v * 11)
        mk['wheat_%d__down' % v] = lambda v=v: C.wheat_down(M, 'wheat_%d__down' % v, v * 11)
        mk['cabbage_%d' % v] = lambda v=v: C.cabbage(M, 'cabbage_%d' % v, v * 7)
        mk['cabbage_%d__down' % v] = lambda v=v: C.cabbage_down(M, 'cabbage_%d__down' % v, v * 7)
    mk['scarecrow'] = lambda: C.scarecrow(M, 'scarecrow')
    mk['field_wheat_row'] = lambda: C.field_wheat_row(M, 'field_wheat_row')
    mk['field_cabbage_row'] = lambda: C.field_cabbage_row(M, 'field_cabbage_row')
    mk['windmill'] = lambda: MILL.windmill(M, 'windmill')
    mk['windmill_sails'] = lambda: MILL.sails(M, 'windmill_sails')
    return mk


RIGID = ('corpse_cow', 'corpse_pig', 'corpse_chicken', 'chicken_rigid')


def build(only=None):
    M = materials()
    boxes, order, at = toon_boxes()
    mk = makers(M)
    objs, fits = [], {}
    crit, src = (None, {})
    if not only or any(n in only for n in RIGID):
        crit, src = CRIT.static_poses()
    for name in order:
        if only and name not in only:
            continue
        if name in RIGID:
            ob = crit[name]          # (the animals' own size and place: not fitted)
        elif name in mk:
            ob = mk[name]()
            loc = ob.location.copy()
            fits[name] = KIT.fit_box(ob, boxes[name][0], boxes[name][1])
            ob.location = loc if loc.length > 0 else at[name]
            U.clamp_colors(ob)
        else:
            raise RuntimeError('the toon twin has %s and this script does not make it' % name)
        ob.name = name
        ob.data.name = name
        objs.append(ob)
    return objs, boxes, order, src, fits


def check(path, boxes, order, tol=0.02):
    """Reads the written file back: every toon object is there, and nothing else, each in its box."""
    j, _ = U.read_glb(path)
    names = [n['name'] for n in j['nodes'] if 'mesh' in n]
    bad = []
    if sorted(names) != sorted(order):        # (the engine finds them by name: the order in the file is the exporter's)
        bad.append('names differ: missing %s, extra %s' % (sorted(set(order) - set(names)), sorted(set(names) - set(order))))
    for n in j['nodes']:
        if 'mesh' not in n or n['name'] in RIGID or n['name'] not in boxes:
            continue
        lo, hi = [1e9] * 3, [-1e9] * 3
        for p in j['meshes'][n['mesh']]['primitives']:
            a = j['accessors'][p['attributes']['POSITION']]
            for i in range(3):
                lo[i] = min(lo[i], a['min'][i])
                hi[i] = max(hi[i], a['max'][i])
        tl, th = boxes[n['name']]
        want = ((tl.x, tl.z, -th.y), (th.x, th.z, -tl.y))
        size = max(th.x - tl.x, th.y - tl.y, th.z - tl.z)
        for i in range(3):
            if abs(lo[i] - want[0][i]) > tol * size + 0.02 or abs(hi[i] - want[1][i]) > tol * size + 0.02:
                bad.append('%s box axis %d: %.2f..%.2f, toon %.2f..%.2f' % (n['name'], i, lo[i], hi[i], want[0][i], want[1][i]))
    if j.get('skins') or j.get('animations'):
        bad.append('skins or animations in a static file')
    # the rigid animals wear the colours of the files they were baked from, and have as many triangles
    for kind in CRIT.KINDS:
        sj, _ = U.read_glb(CRIT.source(kind)[0])
        want = {m.get('name'): m.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1, 1, 1, 1]) for m in sj.get('materials', [])}
        stris = sum(sj['accessors'][p['indices']]['count'] // 3 for m in sj['meshes'] for p in m['primitives'])
        for n in j['nodes']:
            if 'mesh' not in n or n['name'] not in ('corpse_' + kind, kind + '_rigid'):
                continue
            prims = j['meshes'][n['mesh']]['primitives']
            tris = sum(j['accessors'][p['indices']]['count'] // 3 for p in prims)
            if tris != stris:
                bad.append('%s: %d triangles, the animal has %d' % (n['name'], tris, stris))
            for p in prims:
                m = j['materials'][p['material']]
                got = m.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1, 1, 1, 1])
                w = want.get(m.get('name'))
                if w is None or max(abs(a - b) for a, b in zip(got, w)) > 2e-3:
                    bad.append('%s: material %s is %s, the animal\'s is %s' % (n['name'], m.get('name'), got[:3], w and w[:3]))
    return bad


def plain_material_names(path):
    """Blender numbers materials that share a name (the cow's `eye`, then the pig's `eye.001`): the file gets the role
    names back, as the toon twin has them (a glTF may repeat a material name)."""
    import json
    import re
    import struct
    with open(path, 'rb') as f:
        buf = f.read()
    jlen = struct.unpack_from('<I', buf, 12)[0]
    j = json.loads(buf[20:20 + jlen].decode('utf8'))
    rest = buf[20 + jlen:]
    n = 0
    for m in j.get('materials', []):
        name = re.sub(r'\.\d{3}$', '', m.get('name', ''))
        if name != m.get('name'):
            m['name'] = name
            n += 1
    js = json.dumps(j, separators=(',', ':')).encode('utf8')
    js += b' ' * ((4 - len(js) % 4) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + len(rest)) + struct.pack('<II', len(js), 0x4E4F534A) + js + rest
    with open(path, 'wb') as f:
        f.write(out)
    return n


# ------------------------------------------------------------------------------------------------ previews

def _stage(objs, names, gap=3.0, cols=None):
    sel = [o for o in objs if o.name in names]
    sel.sort(key=lambda o: names.index(o.name))
    for o in objs:
        o.hide_render = o not in sel
    x, top, keep = 0.0, 0.0, {}
    for o in sel:
        lo, hi = U.bounds(o)
        keep[o.name] = o.location.copy()
        o.location = Vector((x - lo.x, 0, 0)) + (o.location if o.name == 'windmill_sails' else Vector())
        x += (hi.x - lo.x) + gap
        top = max(top, hi.z + o.location.z)
    return sel, (x - gap) / 2, x - gap, top, keep


def preview(objs, out, sets):
    os.makedirs(out, exist_ok=True)
    CR.preview_vertex_colors(objs)
    CR.studio(sun_dir=(-0.5, -0.35, 0.7), ground='#6d8a44')
    by = {o.name: o for o in objs}

    def row(tag, names, gap=3.0, lens=70, low=9, close=None):
        names = [n for n in names if n in by]
        if not names:
            return
        sel, mid, width, top, keep = _stage(objs, names, gap)
        d = max(width * 1.3, top * 2.6) * lens / 36
        CR.shoot(os.path.join(out, tag + '_side.png'), target=(mid, 0, top * 0.42), dist=d, yaw=-90, pitch=low, lens=lens, size=(1600, 900))
        CR.shoot(os.path.join(out, tag + '_game.png'), target=(mid, 0, top * 0.25), dist=d * 1.05, yaw=-90, pitch=52, lens=lens, size=(1600, 900))
        if close:
            CR.shoot(os.path.join(out, tag + '_34.png'), target=(mid, 0, top * 0.4), dist=d * 0.95, yaw=-58, pitch=24, lens=lens, size=(1600, 900))
        for o in sel:
            o.location = keep[o.name]
    if 'barns' in sets:
        row('barns', ['barn_1', 'barn_2', 'barn_3'], 5.0, close=True)
    if 'huts' in sets:
        row('huts', ['hut_1', 'hut_2'], 4.0, close=True)
    if 'downs' in sets:
        row('downs_barn', ['barn_1__down', 'barn_2__down', 'barn_3__down'], 4.0)
        row('downs_small', ['hut_1__down', 'hut_2__down', 'hay_1__down', 'fence_1__down', 'fence_2__down', 'wheat_1__down', 'cabbage_1__down'], 2.0)
    if 'small' in sets:
        row('hay', ['hay_1', 'hay_2', 'hay_3', 'scarecrow', 'fence_1', 'fence_2'], 2.0)
        row('crops', ['wheat_1', 'wheat_2', 'wheat_3', 'wheat_4', 'cabbage_1', 'cabbage_2', 'cabbage_3', 'cabbage_4'], 1.0)
        row('rows', ['field_wheat_row', 'field_cabbage_row'], 2.0)
        row('rigid', list(RIGID), 2.0)
    if 'mill' in sets and 'windmill' in by:
        sel, mid, width, top, keep = _stage(objs, ['windmill', 'windmill_sails'], 0.0)
        by['windmill'].location = (0, 0, 0)
        if 'windmill_sails' in by:
            by['windmill_sails'].location = MILL.HUB
        CR.shoot(os.path.join(out, 'mill_side.png'), target=(0, 0, 19), dist=150, yaw=-78, pitch=10, lens=70, size=(1200, 1200))
        CR.shoot(os.path.join(out, 'mill_game.png'), target=(0, 0, 14), dist=160, yaw=-90, pitch=52, lens=70, size=(1200, 1200))
    if 'each' in sets:
        for o in objs:
            row(o.name, [o.name], 0.0, close=True)
    if 'farm' in sets:
        farm(objs, out)
    for o in objs:
        o.hide_render = False


def farm(objs, out):
    """One farm as the game camera sees it: barn, farmhouse, hay, a pen, a wheat field and a cabbage patch."""
    import random
    rng = random.Random(4)
    by = {o.name: o for o in objs}
    made = []

    def put(name, x, y, rot=0.0, s=1.0):
        src = by.get(name)
        if not src:
            return
        o = bpy.data.objects.new(name + '_i', src.data)
        o.location = Vector((x, y, 0)) + (src.location if name == 'windmill_sails' else Vector())
        o.rotation_euler = (0, 0, rot)
        o.scale = (s, s, s)
        bpy.context.scene.collection.objects.link(o)
        made.append(o)
    for o in objs:
        o.hide_render = True
    put('barn_%d' % rng.choice((1, 2, 3)), -18, 8)
    put('hut_1', 28, 14, 0.3)
    for i in range(3):
        put('hay_%d' % (1 + i), 4 + i * 9.5, 22 + (i % 2) * 3, rng.uniform(0, 6))
    for i in range(6):
        put('fence_%d' % (1 + i % 2), -44 + i * 8, -14)
        put('fence_%d' % (1 + i % 2), -44 + i * 8, -38)
    for j in range(3):
        put('fence_%d' % (1 + j % 2), -48, -18 - j * 8, math.pi / 2)
        put('fence_%d' % (1 + j % 2), 0, -18 - j * 8, math.pi / 2)
    for j in range(6):
        for i in range(9):
            put('wheat_%d' % rng.randint(1, 4), 12 + i * 7.5 + rng.uniform(-0.5, 0.5), -12 - j * 7, rng.uniform(-0.15, 0.15))
    for j in range(4):
        for i in range(5):
            put('cabbage_%d' % rng.randint(1, 4), -62 + i * 7, 26 - j * 7, rng.uniform(-0.15, 0.15))
    put('scarecrow', 44, -30, 0.2)
    put('windmill', -70, 70)
    put('windmill_sails', -70, 70)
    CR.shoot(os.path.join(out, 'farm_game.png'), target=(0, -4, 2), dist=230, yaw=-90, pitch=52, lens=50, size=(1920, 1080))
    CR.shoot(os.path.join(out, 'farm_low.png'), target=(0, 0, 8), dist=150, yaw=-80, pitch=14, lens=40, size=(1920, 1080))
    for o in made:
        bpy.data.objects.remove(o)


def main():
    a = U.args()
    only = a[a.index('only') + 1].split(',') if 'only' in a else None
    U.reset_scene()
    objs, boxes, order, src, fits = build(only)
    rows = []
    for o in objs:
        lo, hi = U.bounds(o)
        d = hi - lo
        s = fits.get(o.name)
        rows.append((o.name, U.tri_count(o)))
        print('ASSET %-18s tris=%5d  size x=%5.2f y=%5.2f z=%5.2f  fit %s  mats=%s' % (
            o.name, U.tri_count(o), d.x, d.y, d.z, '%.2f %.2f %.2f' % tuple(s) if s else '-', ','.join(m.name for m in o.data.materials if m)))
    print('CRITTER POSES FROM', src)
    print('TOTAL tris', sum(r[1] for r in rows), 'objects', len(objs))
    if not only:
        dest = a[a.index('out') + 1] if 'out' in a else None
        tmp = os.path.join(tempfile.mkdtemp(prefix='env_farms_'), 'env_farms.glb')
        CR.export_glb(tmp, objs, uvs=False, images=False)
        U.patch_glb(tmp, cards={})
        plain_material_names(tmp)
        bad = check(tmp, boxes, order)
        for b in bad:
            print('CHECK FAILED', b)
        if bad:
            print('NOT INSTALLED: the file stays at', tmp)
        else:
            dest = dest or OUT
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            shutil.copyfile(tmp, dest + '.part')
            os.replace(dest + '.part', dest)
            print('WROTE', dest, os.path.getsize(dest), 'bytes')
    if 'preview' in a:
        i = a.index('preview')
        sets = a[i + 2].split(',') if len(a) > i + 2 and a[i + 2] not in ('only', 'out') else ['barns', 'huts', 'downs', 'small', 'mill', 'farm']
        preview(objs, a[i + 1], sets)
    return rows


if __name__ == '__main__':
    main()
