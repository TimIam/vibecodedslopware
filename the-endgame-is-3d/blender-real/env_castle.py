# The Endgame is 3D, real look: Level 7, THE CASTLE -> assets-real/env_castle.glb (docs/SPEC-REAL.md, "Round 2").
#
#   B="C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"
#   "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_castle.py                 # build, check, install, README
#   "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_castle.py -- out <file.glb>   # export somewhere else (no README)
#   ... -- sheet <png> castle_tower_,castle_gate [cols] [pitch]    # pictures: every object with one of the prefixes, a 7.5-tall figure by each
#   ... -- stage <png> [cam_y] [damaged] [pitch] [dist]            # the whole castle put together the way js/levels3d/castle.js does it
#
# The real-look twin of blender/env_castle.py: the same 120 objects under the same names, in the same places and
# sizes (origins, heights and footprints are the toon script's numbers: the rules shoot from them), plus the parts
# the level module builds a block from in this look (castle_<wall|keep>_cap_*, castle_<wall|keep>_face_*).
# Procedural and seeded: a rebuild gives the same file. Modules: env_castle_kit.py (the mesh builder, masonry, broken
# stone), env_castle_blocks.py (blocks, battlements, torn sides, the gate), env_castle_towers.py (towers, the keep
# tower's base, fallen towers), env_castle_dress.py (rubble, ruins, drawbridge, kerbs, banner, ballista, door, steps).

import bpy
import json
import math
import os
import random
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common_real as CR  # noqa: E402
import env_util as U  # noqa: E402
import env_castle_kit as KT  # noqa: E402
import env_castle_blocks as BL  # noqa: E402
import env_castle_towers as TW  # noqa: E402
import env_castle_dress as DR  # noqa: E402
from env_castle_kit import K, seed_of  # noqa: E402

OUT = os.path.join(CR.ASSETS_REAL, 'env_castle.glb')
TOON = os.path.join(CR.ASSETS_TOON, 'env_castle.glb')
ST = ('', '__stage1', '__stage2')
STN = ('intact', 'hp < 67%', 'hp < 34%')

ENTRIES = []        # (object, group, footprint text, note)
LIGHTS = {}         # object name -> [(x, y south, z)]: where its torches and lit windows are, in its own frame


def add(k, name, group, foot, note=''):
    ob = k.obj(name)
    ENTRIES.append((ob, group, foot, note))
    return ob


def build(only=None):
    del ENTRIES[:]
    LIGHTS.clear()

    def want(name):
        return only is None or any(name.startswith(p) for p in only)

    def R(name):
        return random.Random(seed_of(name))

    # --- wall and keep blocks: the parts the level module uses in this look, then the whole blocks
    for kind in ('wall', 'keep'):
        H = BL.HT[kind]
        for v in range(2):
            for s in range(3):
                name = 'castle_%s_cap_%d%s' % (kind, v + 1, ST[s])
                if want(name):
                    k = K()
                    BL.emit_cap(k, kind, v, s, R('castle_%s_cap_%d' % (kind, v + 1)), R('castle_%s_cap_%d:damage' % (kind, v + 1)))
                    add(k, name, 'block part', '10 x 10', 'real look: the top and the body of a block, seed %% 2 = %d, %s' % (v, STN[s]))
        for v in range(4):
            for s in range(3):
                name = 'castle_%s_face_%d%s' % (kind, v + 1, ST[s])
                if want(name):
                    k = K()
                    li = []
                    BL.emit_face(k, kind, v, s, R('castle_%s_face_%d' % (kind, v + 1)), R('castle_%s_face_%d:damage' % (kind, v + 1)), lights=li)
                    LIGHTS[name] = li
                    add(k, name, 'block part', '10 wide, on the south face', 'real look: one side of a block, variant %d, %s' % (v, STN[s]))
        for v in range(4):
            for s in range(3):
                name = 'castle_%s_%d%s' % (kind, v + 1, ST[s])
                if want(name) and not name.startswith('castle_%s_cap' % kind) and not name.startswith('castle_%s_face' % kind):
                    k = K()
                    BL.emit_block(k, kind, v, s, name)
                    add(k, name, 'block', '10 x 10', 'seed %% 4 = %d%s' % (v, ('', ', hp < 67%', ', hp < 34%')[s]))
        for nm, dmg in (('', False), ('__stage2', True)):
            name = 'castle_%s_merlons%s' % (kind, nm)
            if want(name):
                k = K()
                BL.emit_merlons(k, H, R('castle_%s_merlons' % kind), damaged=dmg)
                add(k, name, 'block part', '10 x 1.3 strip on the south edge', 'edge mask 1' + (', block at stage 2' if dmg else ''))
        for f in range(BL.ROOMS):
            name = 'castle_%s_broken_%d' % (kind, f + 1)
            if want(name):
                k = K()
                LIGHTS[name] = BL.emit_broken(k, kind, f, R(name))
                add(k, name, 'block part', '10 wide, on the south face, 2.4 proud', 'edge mask 2, room %d' % (f + 1))
    # --- gate
    for s in range(3):
        name = 'castle_gate' + ST[s]
        if want(name):
            k = K()
            li = []
            BL.emit_gate(k, s, R('castle_gate'), random.Random(40), li)
            LIGHTS[name] = li
            add(k, name, 'gate', '20 x 20', STN[s])
    # --- towers
    specs = [('flat', TW.TOWER_R, TW.TOWER_H, 'flat', 20, {}, '30 x 30 (dia 29)'),
             ('flat40', TW.TOWER40_R, TW.TOWER40_H, 'flat', 26, {}, '40 x 40 (dia 39)'),
             ('cone', TW.TOWER_R, TW.TOWER_H, 'cone', 20, {}, '30 x 30 (dia 29, eave 32)'),
             ('banner', TW.TOWER_R, TW.TOWER_H, 'flat', 20, {'lit': True}, '30 x 30 (dia 29)'),
             ('donjon', TW.DONJON_R, TW.DONJON_H, 'cone', 20, {'tile': True, 'cone_h': 22.0}, 'dia 28 on the 40 x 40 cell')]
    for vn, Rr, H, roof, N, kw, foot in specs:
        for s in range(3):
            name = 'castle_tower_%s%s' % (vn, ST[s])
            if want(name):
                k = K()
                li = []
                TW.emit_tower(k, Rr, H, roof, s, R('castle_tower_' + vn), R('castle_tower_%s:damage' % vn), N=N, lights=li, **kw)
                LIGHTS[name] = li
                add(k, name, 'tower', foot, STN[s])
    for nm, ln, roof in (('flat', 46, 'flat'), ('cone', 46, 'cone'), ('donjon', 58, 'donjon')):
        name = 'castle_fallen_' + nm
        if want(name):
            k = K()
            TW.emit_fallen(k, R(name), ln, roof)
            add(k, name, 'heap', 'strip along +X from 6 to %d, 16 wide' % (ln + (11 if roof != 'flat' else 5)), 'after a topple lands')
    if want('castle_banner'):
        k = K()
        DR.emit_banner(k, R('castle_banner'))
        add(k, 'castle_banner', 'dressing', '8.5 wide, on a 30 px tower', 'towers with p.banner')
    # --- the keep tower's base
    if want('castle_base'):
        k = K()
        li = []
        TW.emit_plinth(k, 0, R('castle_base_plinth'), lights=li)
        LIGHTS['castle_base_plinth'] = li
        add(k, 'castle_base_plinth', 'base part', '40 x 40', 'the plinth under the drum')
        k = K()
        TW.emit_core(k)
        add(k, 'castle_base_core', 'base part', 'radius 7.4, on the plinth', 'real look: the heart of the drum, shown with the plinth once a wedge is cut')
        for i in range(16):
            k = K()
            li = []
            TW.emit_wedge(k, i, R('castle_base_wedge_%d' % i), lights=li)
            LIGHTS['castle_base_wedge_%d' % i] = li
            add(k, 'castle_base_wedge_%d' % i, 'base part', 'radius 19 slice', 'shown while cuts[%d] > 0' % i)
        for i in range(16):
            k = K()
            TW.emit_debris(k, i, R('castle_base_debris_%d' % i))
            add(k, 'castle_base_debris_%d' % i, 'base part', 'on the plinth roof', 'shown once cuts[%d] <= 0' % i)
        k = K()
        li = []
        TW.emit_plinth(k, 0, R('castle_base_plinth'), lights=li)
        LIGHTS['castle_base'] = li
        for i in range(16):
            TW.emit_wedge(k, i, R('castle_base_wedge_%d' % i), cut_faces=False)
        add(k, 'castle_base', 'base', '40 x 40', 'whole (no wedge cut yet)')
    for s in range(3):
        name = 'castle_plinth' + ST[s]
        if want(name):
            k = K()
            li = []
            TW.emit_plinth(k, s, R('castle_base_plinth'), lights=li)
            LIGHTS[name] = li
            TW.emit_mound(k, random.Random(77), 16.5, 7.5, TW.PLINTH_H, 22)
            add(k, name, 'plinth', '40 x 40', STN[s])
    if want('castle_stump'):
        k = K()
        TW.emit_stump_ring(k, R('castle_stump_ring'))
        add(k, 'castle_stump_ring', 'base part', 'ring radius 13', 'old saves: on top of the base parts')
        k = K()
        TW.emit_plinth(k, 1, R('castle_base_plinth'))
        for i in range(16):
            TW.emit_wedge(k, i, R('castle_base_wedge_%d' % i), cut_faces=False)
        TW.emit_stump_ring(k, R('castle_stump_ring'))
        add(k, 'castle_stump', 'base', 'r 19 (on its 40 x 40 plinth)', 'old saves only')
    # --- rubble, ruins
    for v in range(4):
        for big in (False, True):
            name = 'castle_rubble_%s%d' % ('big_' if big else '', v + 1)
            if want(name):
                k = K()
                DR.emit_rubble(k, R(name), big)
                add(k, name, 'rubble', 'r 3' + (' (9 x 7 pile)' if big else ' (7 x 5 pile)'), 'seed %% 4 = %d, %s' % (v, 'seed % 5 = 0' if big else 'else'))
    for v in range(4):
        name = 'castle_ruin_%d' % (v + 1)
        if want(name) and not name.startswith('castle_ruin_big'):
            k = K()
            DR.emit_ruin(k, R(name), 10, 8)
            add(k, name, 'ruin', '14 x 14 (a 10 x 10 block)', 'seed %% 4 = %d' % v)
    for v in range(2):
        name = 'castle_ruin_big_%d' % (v + 1)
        if want(name):
            k = K()
            DR.emit_ruin(k, R(name), 30, 20, stubs=4, timbers=2)
            add(k, name, 'ruin', '34 x 34 (a 30 x 30 tower; scale 1.29 for 40 x 40)', 'seed %% 2 = %d' % v)
    # --- dressing and ground pieces
    for name, fn, group, foot, note in (
            ('castle_drawbridge', DR.emit_drawbridge, 'ground', '36 x 22', 'centre (162, 387); deck top 0.7'),
            ('castle_kerb', DR.emit_kerb, 'ground', '16 x 3', 'tiled along y 375..378 and 396..399'),
            ('castle_sidewall', DR.emit_sidewall, 'ground', '5 x 53', 'x 0..5, y 399..452; half a turn for x 315..320'),
            ('castle_ballista', DR.emit_ballista, 'dressing', '9 x 9', 'on flat tower tops; faces +X'),
            ('castle_keep_door', DR.emit_keep_door, 'dressing', '23 wide relief', 'at (160, 184) on the keep face'),
            ('castle_keep_steps', DR.emit_keep_steps, 'dressing', '22 x 7.5', 'at (160, 184); the king stands here')):
        if want(name):
            k = K()
            if name == 'castle_keep_door':
                li = []
                fn(k, R(name), li)
                LIGHTS[name] = li
            else:
                fn(k, R(name))
            add(k, name, group, foot, note)
    for v in range(3):
        name = 'castle_moatfill_%d' % (v + 1)
        if want(name):
            k = K()
            DR.emit_moatfill(k, R(name))
            add(k, name, 'ground', '6 x 6 water cell', 'g.water value 2 outside the drawbridge')
    return [e[0] for e in ENTRIES]


# ------------------------------------------------------------------------------------------------ report, check

def bounds(ob):
    vs = ob.data.vertices
    xs, ys, zs = [v.co.x for v in vs], [v.co.y for v in vs], [v.co.z for v in vs]
    return min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)


def report():
    rows = []
    for ob, group, foot, note in ENTRIES:
        b = bounds(ob)
        t = U.tri_count(ob)
        print('ASSET %-30s tris=%5d  x %.1f..%.1f  y %.1f..%.1f  z %.1f..%.1f  mats=%s' % (
            ob.name, t, b[0], b[1], b[2], b[3], b[4], b[5], ','.join(m.name for m in ob.data.materials)))
        rows.append((ob.name, group, foot, b, t, [m.name for m in ob.data.materials], note))
    return rows


def glb_boxes(path):
    """name -> (min xyz, max xyz) in glTF axes, materials, triangles, from a GLB's JSON."""
    j, _ = U.read_glb(path)
    out = {}
    for n in j['nodes']:
        if 'mesh' not in n:
            continue
        lo, hi = [1e9] * 3, [-1e9] * 3
        mats, tris = [], 0
        for p in j['meshes'][n['mesh']]['primitives']:
            a = j['accessors'][p['attributes']['POSITION']]
            lo = [min(lo[i], a['min'][i]) for i in range(3)]
            hi = [max(hi[i], a['max'][i]) for i in range(3)]
            mats.append(j['materials'][p['material']]['name'])
            tris += j['accessors'][p['indices']]['count'] // 3
        out[n['name']] = (lo, hi, mats, tris)
    return out


def check(path):
    """Every object of the toon twin must be in the file, about where and as big as it is there."""
    toon, real = glb_boxes(TOON), glb_boxes(path)
    bad = 0
    for name, (lo, hi, mats, tris) in toon.items():
        if name not in real:
            print('CHECK missing', name)
            bad += 1
            continue
        rlo, rhi = real[name][0], real[name][1]
        d = max(max(abs(rlo[i] - lo[i]), abs(rhi[i] - hi[i])) for i in range(3))
        if d > 2.6:
            print('CHECK %-28s box differs by %.1f: toon %s..%s real %s..%s' % (name, d, [round(v, 1) for v in lo], [round(v, 1) for v in hi],
                                                                                [round(v, 1) for v in rlo], [round(v, 1) for v in rhi]))
    extra = sorted(set(real) - set(toon))
    print('CHECK %d toon objects, %d missing; %d more in the real file' % (len(toon), bad, len(extra)))
    return bad == 0


# ------------------------------------------------------------------------------------------------ previews

X0, Y0, CC, COLS, ROWS = 40, 64, 10, 24, 28
KEEP = dict(c0=6, c1=17, r0=4, r1=11)
TOWERS = [(-1, -1, 3, 'cone'), (22, -1, 3, 'cone'), (-1, 26, 3, 'cone'), (22, 26, 3, 'cone'), (-1, 12, 3, 'flat'),
          (22, 12, 3, 'flat'), (10, -1, 4, 'flat40'), (8, 26, 3, 'banner'), (13, 26, 3, 'banner'), (10, 6, 4, 'donjon')]
SIDE_ROT = (math.pi, math.pi / 2, 0.0, -math.pi / 2)        # N, E, S, W for a part authored on the south side


def hash2(a, b):
    v = math.sin(a * 127.1 + b * 311.7) * 43758.5453
    return v - math.floor(v)


def dummy():
    """A hero-sized stand-in, 7.5 tall (a hero is 6.5 x 1.15)."""
    import bmesh
    from mathutils import Matrix
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=1.5, radius2=1.1, depth=5.0, matrix=Matrix.Translation((0, 0, 2.5)))
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.3, matrix=Matrix.Translation((0, 0, 6.2)))
    m = bpy.data.materials.new('pv_dummy')
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.5, 0.06, 0.1, 1)
    ob = U.new_obj('dummy', bm, [m])
    U.smooth(ob)
    return ob


def inst(src, x, y, rot=0.0, z=0.0, s=1.0):
    ob = bpy.data.objects.new(src.name + '_i', src.data)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = (x, -y, z)
    ob.rotation_euler = (0, 0, rot)
    ob.scale = (s, s, s)
    return ob


def quad(name, x0, y0, x1, y1, z, hexcol):
    import bmesh
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x0, -y0, z)), bm.verts.new((x0, -y1, z)), bm.verts.new((x1, -y1, z)), bm.verts.new((x1, -y0, z))])
    m = bpy.data.materials.new('pv_' + name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = CR.lin(hexcol)
    b.inputs['Roughness'].default_value = 0.95
    return U.new_obj(name, bm, [m])


def finish(out_png, target, dist, pitch, res=(1600, 900), lens=40, yaw=-90, sun=(-0.55, 0.45, 0.72)):
    CR.preview_vertex_colors([o for o in bpy.context.scene.objects if o.type == 'MESH' and o.data.color_attributes.get('Color')])
    # the game's sun stands behind the scenery (north-west, high): the faces the camera sees are lit by the sky
    CR.studio(sun_dir=sun, floor=False, sun=3.4)
    CR.shoot(out_png, target=target, dist=dist, yaw=yaw, pitch=pitch, lens=lens, size=res)
    print('RENDERED', out_png)


def sheet(out_png, prefixes, cols=6, pitch=52, gap=4.0, yaw=-90):
    U.reset_scene()
    objs = build(only=prefixes)
    report()
    objs = [o for p in prefixes for o in objs if o.name.startswith(p) and not any(o.name.startswith(q) for q in prefixes[:prefixes.index(p)])]
    rows = [objs[i:i + cols] for i in range(0, len(objs), cols)]
    y = 0.0
    maxx = 0.0
    hero = dummy()
    hero.hide_render = True
    for r in rows:
        depth = max(bounds(o)[3] - bounds(o)[2] for o in r)
        y += depth / 2
        x = 0.0
        for o in r:
            b = bounds(o)
            w = b[1] - b[0]
            o.location = (x - b[0], -y - (b[2] + b[3]) / 2, 0 if b[4] > -0.5 else -b[4])
            x += w + gap
            h = inst(hero, x - gap / 2, y + depth / 2 + 1)
        maxx = max(maxx, x)
        y += depth / 2 + gap * 1.6 + max(bounds(o)[5] for o in r) * 0.8
    quad('floor', -400, -400, 800, 800, -0.02, '#6f8a48')
    finish(out_png, (maxx / 2 - gap / 2, -y / 2 + gap * 0.8, 3), max(1.18 * maxx, 1.5 * y + 40), pitch, (1800, 1100), yaw=yaw)


def layout(damaged=False):
    cells, props = {}, []

    def put(kind, c, r, n, **kw):
        p = dict(kind=kind, gc=c, gr=r, gn=n, x=X0 + c * CC + n * 5, y=Y0 + r * CC + n * 5, w=n * 10, up=True, stage=0, **kw)
        p['seed'] = int(hash2(c * 7 + 3, r * 13 + 5) * 1000)
        props.append(p)
        for i in range(n):
            for j in range(n):
                cells[(c + i, r + j)] = p
        return p

    for c, r, n, look in TOWERS:
        if look == 'donjon':
            put('castle_base', c, r, n)
        put('castle_tower', c, r, n, look=look)
    put('castle_gate', 11, 26, 2)
    for r in range(ROWS):
        for c in range(COLS):
            if (c, r) in cells:
                continue
            if KEEP['c0'] <= c <= KEEP['c1'] and KEEP['r0'] <= r <= KEEP['r1']:
                put('castle_keep', c, r, 1)
            elif r < 2 or r >= 26 or c < 2 or c >= 22:
                put('castle_wall', c, r, 1)
    if damaged:
        for p in props:
            h = hash2(p['gc'] * 31 + 7, p['gr'] * 17 + 1)
            if p['kind'] in ('castle_wall', 'castle_keep'):
                p['stage'] = 2 if h < 0.2 else 1 if h < 0.5 else 0
                c, r = p['gc'], p['gr']
                if (r >= 26 and 3 <= c <= 6) or (r >= 26 and 17 <= c <= 18) or (c >= 22 and 18 <= r <= 21) or (c == 23 and 5 <= r <= 8):
                    p['up'] = False
                if p['kind'] == 'castle_keep' and ((r >= 10 and 6 <= c <= 9) or (c >= 16 and r >= 8) or (r == 11 and c in (13, 14))):
                    p['up'] = False
            if p['kind'] == 'castle_tower':
                p['stage'] = (1, 2, 0)[p['gc'] % 3]
                if (p['gc'], p['gr']) in ((-1, 26), (22, 12)):
                    p['up'] = False
                    p['fallA'] = 0.5 if p['gc'] < 0 else 2.2
            if p['kind'] == 'castle_gate':
                p['stage'] = 2
    return cells, props


def edges(cells, p):
    """castle.js edges(): per side N, E, S, W: 0 joined, 1 battlements, 2 broken."""
    out = []
    c, r = p['gc'], p['gr']
    for dx, dy in ((0, -1), (1, 0), (0, 1), (-1, 0)):
        q = cells.get((c + dx, r + dy))
        if q is None:
            out.append(1)
        elif not q['up']:
            out.append(2)
        elif q['kind'] == 'castle_tower' and q.get('look') != 'donjon':
            out.append(1)
        else:
            out.append(0)
    return out


def stage(out_png, cam_y=272, damaged=False, pitch=52, dist=400, toon_way=False, cam_x=160, yaw=-90):
    U.reset_scene()
    objs = {o.name: o for o in build()}
    for o in objs.values():
        o.hide_render = True

    def P(name, x, y, rot=0.0, z=0.0, s=1.0):
        return inst(objs[name], x, y, rot, z, s)

    cells, props = layout(damaged)
    cuts = [2, 3, 4, 5, 6, 7] if damaged else []
    for p in props:
        k, x, y = p['kind'], p['x'], p['y']
        if not p['up']:
            if k == 'castle_tower':
                P('castle_ruin_big_%d' % (p['seed'] % 2 + 1), x, y)
                P('castle_fallen_' + ('cone' if p['look'] == 'cone' else 'flat'), x, y, -p['fallA'])
                for i in range(5):
                    d = 46 * (0.35 + i * 0.16)
                    P('castle_rubble_%d' % (i % 4 + 1), x + math.cos(p['fallA']) * d + 6, y + math.sin(p['fallA']) * d - 5, i * 1.3)
            else:
                P('castle_ruin_%d' % (p['seed'] % 4 + 1), x, y, (p['seed'] % 4) * math.pi / 2)
                P('castle_rubble_%s%d' % ('big_' if p['seed'] % 5 == 0 else '', p['seed'] % 4 + 1), x + (p['seed'] % 7) - 3, y + 4 + (p['seed'] % 5), p['seed'])
            continue
        if k in ('castle_wall', 'castle_keep'):
            v, st = p['seed'] % 4, ST[p['stage']]
            if toon_way:
                P('%s_%d%s' % (k, v + 1, st), x, y)
            else:
                P('%s_cap_%d%s' % (k, v % 2 + 1, st), x, y)
            for sd, m in enumerate(edges(cells, p)):
                if m == 1:
                    P('%s_merlons%s' % (k, '__stage2' if p['stage'] == 2 else ''), x, y, SIDE_ROT[sd])
                    if not toon_way:
                        P('%s_face_%d%s' % (k, (v if sd == 2 else (p['seed'] // 4 + sd) % 4) + 1, st), x, y, SIDE_ROT[sd])
                elif m == 2 and (sd != 0 or not toon_way):
                    P('%s_broken_%d' % (k, ((p['gc'] * 3 + p['gr'] * 5) % 8) % BL.ROOMS + 1), x, y, SIDE_ROT[sd])
        elif k == 'castle_gate':
            P('castle_gate' + ST[p['stage']], x, y)
        elif k == 'castle_tower':
            if p['look'] == 'donjon':
                P('castle_tower_donjon', x, y, 0, TW.BASE_TOP)
            else:
                P('castle_tower_%s%s' % (p['look'], ST[p['stage']]), x, y)
                if p['look'] == 'banner':
                    P('castle_banner', x, y)
                if p['look'] != 'cone':
                    P('castle_ballista', x, y - 2, math.pi / 2 * -1, TW.TOWER40_H if p['look'] == 'flat40' else TW.TOWER_H)
        elif k == 'castle_base':
            if cuts:
                P('castle_base_plinth', x, y)
                for i in range(16):
                    P('castle_base_%s_%d' % ('debris' if i in cuts else 'wedge', i), x, y)
            else:
                P('castle_base', x, y)
    P('castle_keep_door', 160, 184)
    P('castle_keep_steps', 160, 184)
    P('castle_drawbridge', 162, 387)
    for i in range(20):
        if not 144 <= i * 16 + 8 <= 180:
            P('castle_kerb', i * 16 + 8, 376.5)
            P('castle_kerb', i * 16 + 8, 397.5)
    P('castle_sidewall', 2.5, 425.5)
    P('castle_sidewall', 317.5, 425.5, math.pi)
    if damaged:
        for i in range(8):
            P('castle_moatfill_%d' % (i % 3 + 1), 63 + (i % 4) * 6, 381 + (i // 4) * 6 + 3)
        P('castle_plinth__stage1', 300, 250)
        P('castle_stump', 20, 250)
    hero = dummy()
    hero.hide_render = True
    for x, y in [(160, 190)] + [(152 + i * 6, 356 + j * 5) for i in range(3) for j in range(2)] + [(100, 300), (220, 240), (162, 410)]:
        inst(hero, x, y)
    quad('grass', -200, -260, 520, 660, -0.05, '#5f8a3c')
    quad('yard', 40, 64, 280, 344, 0.0, '#9a9484')
    quad('road', 140, 399, 183, 560, 0.0, '#857d6c')
    quad('moat', -200, 378, 520, 396, -1.2, '#2d6079')
    finish(out_png, (cam_x, -(cam_y + 90), 0), dist, pitch, yaw=yaw)


# ------------------------------------------------------------------------------------------------ main

def bytes_colors(path):
    """Rewrites the GLB with its vertex colours as normalised bytes instead of shorts (a tenth off the file; these
    colours are dirt and tint, eight bits are plenty). Every accessor has its own buffer view after patch_glb."""
    import numpy as np
    import struct
    j, rest = U.read_glb(path)
    blen = struct.unpack_from('<I', rest, 0)[0]
    bin_ = rest[8:8 + blen]
    cols = set(p['attributes']['COLOR_0'] for m in j['meshes'] for p in m['primitives'] if 'COLOR_0' in p['attributes'])
    chunks, size = [], 0
    for ai, a in enumerate(j['accessors']):
        bv = j['bufferViews'][a['bufferView']]
        data = bin_[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]
        if ai in cols and a['componentType'] == 5123:
            arr = np.frombuffer(data, '<u2', a['count'] * 4)
            data = ((arr.astype(np.uint32) + 128) // 257).astype(np.uint8).tobytes()
            a['componentType'] = 5121
        pad = (4 - size % 4) % 4
        if pad:
            chunks.append(b'\0' * pad)
            size += pad
        bv['byteOffset'], bv['byteLength'] = size, len(data)
        bv.pop('byteStride', None)
        chunks.append(data)
        size += len(data)
    pad = (4 - size % 4) % 4
    chunks.append(b'\0' * pad)
    size += pad
    j['buffers'] = [{'byteLength': size}]
    js = json.dumps(j, separators=(',', ':')).encode('utf8')
    js += b' ' * ((4 - len(js) % 4) % 4)
    body = b''.join(chunks)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(body)) + struct.pack('<II', len(js), 0x4E4F534A) + js
                + struct.pack('<II', len(body), 0x004E4942) + body)


def export(path):
    U.reset_scene()
    objs = build()
    CR.export_glb(path, objs)
    U.patch_glb(path, cards={})
    bytes_colors(path)
    rows = report()
    size = os.path.getsize(path)
    ok = check(path)
    print('LIGHTS ' + json.dumps({k: [[round(c, 1) for c in p[:3]] + [p[3]] for p in v] for k, v in LIGHTS.items() if v}, separators=(',', ':')))
    print('WROTE %s  %d objects  %d tris  %.0f kB  %s' % (path, len(objs), sum(r[4] for r in rows), size / 1024, 'names ok' if ok else 'NAMES MISSING'))
    return rows, size, ok


def main():
    a = U.args()
    mode = a[0] if a else 'build'
    if mode == 'sheet':
        sheet(a[1], a[2].split(','), int(a[3]) if len(a) > 3 else 6, float(a[4]) if len(a) > 4 else 52, yaw=float(a[5]) if len(a) > 5 else -90)
    elif mode == 'stage':
        stage(a[1], float(a[2]) if len(a) > 2 else 272, len(a) > 3 and a[3] == 'damaged', float(a[4]) if len(a) > 4 else 52,
              float(a[5]) if len(a) > 5 else 400, cam_x=float(a[6]) if len(a) > 6 else 160, yaw=float(a[7]) if len(a) > 7 else -90)
    elif mode == 'out':
        export(a[1])
    else:
        # (other agents and the game read assets-real/ while this runs: the file is built somewhere else, checked, and
        # only then moved into place in one step; a build with a name missing is not installed)
        import shutil
        import tempfile
        tmp = os.path.join(tempfile.mkdtemp(prefix='env_castle_'), 'env_castle.glb')
        rows, size, ok = export(tmp)
        if not ok:
            print('NOT INSTALLED: names of the toon twin are missing')
            return
        shutil.copyfile(tmp, OUT + '.part')
        os.replace(OUT + '.part', OUT)
        print('INSTALLED', OUT)
        import env_castle_readme
        env_castle_readme.write(rows, size, LIGHTS)


if __name__ == '__main__':
    main()
