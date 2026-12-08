# Preview renders for the Level 4 "THE VILLAGES" assets (not used by the game).
#
#   B="C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"
#   "$B" --background --factory-startup --python the-endgame-is-3d/blender/env_village_stage.py -- lineup <dir>
#   ... -- sheet <out.png> cottage_1,cottage_1__down;inn_1,inn_1__down [pitch] [WxH]
#   ... -- street <out.png> [WxH]     a mock crossroads at the game's 3/4 camera, with Level 1 trees and the critters
#
# lineup writes village_cottages.png, village_inns.png, village_small.png: every object, each prop's states side by
# side, at the game camera's pitch (52 degrees down) with a 6.5-tall hero-sized dummy for scale.

import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402
import env_village as V  # noqa: E402
import env_stage as S  # noqa: E402
from common import hex_rgb, fbm, lerp, clamp, smoothstep  # noqa: E402

PITCH = 52.0


def args():
    return sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def toonify_all():
    for o in bpy.context.scene.objects:
        if o.type != 'MESH':
            continue
        for slot in o.material_slots:
            m = slot.material
            if not m or m.name.startswith('toon_'):
                continue
            b = m.node_tree.nodes.get('Principled BSDF') if m.node_tree else None
            emit = None
            if b and b.inputs['Emission Strength'].default_value > 0:
                emit = m.get('base_hex') or '#ffd27a'
            if m.name.split('.')[0] in C.FLAT_LIT:
                slot.material = C.toon_material(m, steps=((0.0, 0.8),))
            else:
                slot.material = C.toon_material(m, emit=emit)


def dummy(coll, x, y, col='#b8332a'):
    """A 6.5-tall hero-sized stand-in: body, head, a little shadow-catching base."""
    b = V.Bld('dummy', seed=1)
    b.lathe([(1.25, 0.0), (1.45, 2.2), (1.1, 4.3)], 8, 'painted', col, cap_top='fan')
    b.blob((0, 0, 5.3), (1.25, 1.25, 1.2), 'painted', '#f0c29c', seg=(8, 5))
    o = b.finish(coll)
    o.location = (x, y, 0)
    return o


def floor(col='#8fbf5e', size=600, fn=None, seg=2):
    gb = bmesh.new()
    bmesh.ops.create_grid(gb, x_segments=seg, y_segments=seg, size=size)
    g = C.mesh_obj('floor', gb, [C.mat('floor', '#ffffff', 1.0)])
    base = hex_rgb(col)[:3]
    C.paint(g, (lambda co, n, p: fn(co)) if fn else (lambda co, n, p: base))
    return g


def fit_camera(cx, cy, w, d, h, res, pitch=PITCH, lens=85.0):
    """Perspective camera looking north and down at `pitch`, far enough to frame a w x d ground box h tall."""
    p = math.radians(pitch)
    aspect = res[0] / res[1]
    hf = math.atan(18.0 / lens)
    vf = math.atan(18.0 / lens / aspect)
    span_v = d * math.sin(p) + h * math.cos(p)
    dist = max(w / 2 / math.tan(hf), span_v / 2 / math.tan(vf)) * 1.12
    return S.camera((cx, cy, h * 0.3), pitch_deg=pitch, dist=dist, lens=lens)


def render(out, res):
    if os.environ.get('VILLAGE_CULL'):          # check: wrongly wound faces vanish
        for m in bpy.data.materials:
            m.use_backface_culling = True
    C.look_dev_world('#9ec9e2', strength=0.5)
    S.sun(direction=(0.5, 0.42, -0.75), strength=3.4)
    S.setup_render(res, outline=True)
    bpy.context.scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print('RENDERED', out)


def sheet(out, rows, res=(1800, 1100), pitch=PITCH, gap=4.0):
    C.reset_scene()
    coll = C.collection('outlined')
    lib = {o.name: o for o in V.build(coll)}
    used = set()
    y = 0.0
    maxw = 0.0
    for r in rows:
        x = 5.0
        dmax = max(V.bounds(lib[n])[1][1] - V.bounds(lib[n])[1][0] for n in r)
        y -= dmax / 2
        dummy(coll, 0.0, y - dmax / 2 + 2.0)
        for n in r:
            o = lib[n]
            bx = V.bounds(o)
            x -= bx[0][0]
            o.location = (x, y, 0)
            x += bx[0][1] + gap
            used.add(n)
        maxw = max(maxw, x)
        y -= dmax / 2 + gap * 1.4
    for n, o in lib.items():
        if n not in used:
            bpy.data.objects.remove(o)
    hmax = max(V.bounds(lib[n])[2][1] for n in used)
    floor()
    toonify_all()
    fit_camera(maxw / 2 - 2, y / 2 + gap * 0.7, maxw + 6, -y + 4, hmax, res, pitch)
    render(out, res)


def lineup(outdir):
    os.makedirs(outdir, exist_ok=True)
    sheet(os.path.join(outdir, 'village_cottages.png'),
          [['cottage_1', 'cottage_2', 'cottage_3', 'cottage_4'],
           ['cottage_1__down', 'cottage_2__down', 'cottage_3__down', 'cottage_4__down']])
    sheet(os.path.join(outdir, 'village_inns.png'),
          [['inn_1', 'inn_2'], ['inn_1__down', 'inn_2__down'], ['inn_3__down', 'inn_4__down']], res=(1500, 1500))
    sheet(os.path.join(outdir, 'village_small.png'),
          [['well', 'well__down', 'stall_1', 'stall_1__down', 'stall_2', 'stall_2__down'],
           ['stall_3', 'stall_3__down', 'barrel', 'barrel__down', 'crate', 'crate__down', 'cart_wreck', 'cobbles_1',
            'cobbles_2', 'garden_bed']], gap=3.0)


# ------------------------------------------------------------------------------------------------ a mock crossroads

def road_y(x):
    return 96 + math.sin(x / 140) * 9 + math.sin(x / 47) * 2


def lane_x(cx, y):
    return cx + math.sin(y / 23 + cx) * 3


def street(out, res=(1920, 1080)):
    """Village 0 of the 2D map (cx 230) laid out by hand the way village.js does, x 70..390 = one 320 px screen."""
    C.reset_scene()
    coll = C.collection('outlined')
    lib = {o.name: o for o in V.build(coll)}
    import env as E
    M = E.materials()
    trees = {
        'oak_1': E.oak(M, 'oak_1', 18.5, 9.0, 201, (0.5, 0.2)),
        'pine_1': E.pine(M, 'pine_1', 24, 6.2, 101, tiers=6),
        'bush_1': E.bush(M, 'bush_1', 301, 1.0),
    }
    for o in trees.values():
        C.link(o, coll)
    lib.update(trees)
    cx = 230.0
    cy = road_y(cx)

    def put(name, x, y, rot=0.0, s=1.0):
        src = lib[name]
        o = bpy.data.objects.new(name + '_i', src.data)
        coll.objects.link(o)
        o.location = (x, -y, 0)
        o.rotation_euler = (0, 0, rot)
        o.scale = (s, s, s)
        return o

    put('well', cx + 12, cy - 9)
    put('inn_1', cx - 36, cy - 30)
    put('barrel', cx - 58, cy - 30)
    put('crate', cx - 59, cy - 24)
    put('barrel', cx - 55, cy - 22)
    for i, (x, y) in enumerate(((cx - 80, cy - 58), (cx + 40, cy - 56), (cx + 78, cy - 34), (cx - 78, cy + 36),
                                (cx - 40, cy + 44), (cx + 44, cy + 34), (cx + 84, cy + 52))):
        put('cottage_%d' % (i % 4 + 1), x, y)
    put('cottage_2__down', cx + 44, cy + 62)
    put('inn_2__down', cx + 118, cy - 30)
    put('stall_1', cx - 27, cy - 16)
    put('stall_2', cx + 28, cy - 17)
    put('stall_3', cx + 26, cy + 16)
    put('stall_2__down', cx - 24, cy + 19)
    put('well__down', cx - 110, cy + 2)
    put('cart_wreck', cx + 70, road_y(cx + 70))
    put('barrel__down', cx + 6, cy + 6)
    put('crate__down', cx - 6, cy - 8)
    put('garden_bed', cx + 40 + 0, cy - 56 - 28)
    put('garden_bed', cx - 78, cy + 36 + 23)
    for i, (x, y) in enumerate(((cx - 120, 40), (cx + 120, 60), (cx - 130, 140), (cx + 135, 150), (cx + 5, 30),
                                (cx - 30, 160), (cx + 130, 24))):
        put(('oak_1', 'pine_1')[i % 2], x, y, i * 1.3, 0.9 + 0.1 * (i % 3))
    for i in range(14):
        put('bush_1', cx - 100 + i * 15 + (i * 37 % 11), 30 + (i * 53 % 110), i * 0.9, 1.2 + (i % 3) * 0.3)
    # cobbles over the square (52 x 32 ellipse)
    k = 0
    for j in range(-3, 4):
        for i in range(-3, 4):
            x, y = i * 8.4 + (4.2 if j % 2 else 0), j * 5.6
            if (x / 26) ** 2 + (y / 16) ** 2 < 0.95:
                put('cobbles_%d' % (1 + k % 2), cx + x, cy + y, math.pi * (k % 2))
                k += 1
    for x, y in ((cx - 8, cy + 2), (cx + 4, cy - 5), (cx - 15, cy - 4), (cx + 10, cy + 9), (cx - 40, cy + 2)):
        dummy(coll, x, -y, '#7a6a4a')
    dummy(coll, cx - 20, -(cy + 6))
    # critters, if they have been built
    for f, x, y, rz in (('critter_cart.glb', cx - 70, road_y(cx - 70) + 1, 0.0),
                        ('critter_villager.glb', cx + 2, cy + 3, 0.6)):
        p = os.path.join(C.ASSETS, f)
        if os.path.exists(p):
            before = set(bpy.context.scene.objects)
            bpy.ops.import_scene.gltf(filepath=p)
            new = [o for o in bpy.context.scene.objects if o not in before]
            for o in new:
                if o.parent is None:
                    o.location = (x, -y, 0)
                    o.rotation_euler = (0, 0, rz)
                if o.type == 'MESH' and not o.data.materials:
                    o.hide_render = True
                elif o.type == 'MESH':
                    drop = [p.index for p in o.data.polygons if o.data.materials[p.material_index].name.split('.')[0]
                            in ('load_hay', 'load_barrels', 'basket', 'tool')]
                    if drop:
                        bmx = bmesh.new()
                        bmx.from_mesh(o.data)
                        bmx.faces.ensure_lookup_table()
                        bmesh.ops.delete(bmx, geom=[bmx.faces[i] for i in drop], context='FACES')
                        bmx.to_mesh(o.data)
                        bmx.free()
                    for c in list(o.users_collection):
                        c.objects.unlink(o)
                    coll.objects.link(o)
                    for slot in o.material_slots:        # imported materials: put the factor back as a plain value
                        m = slot.material
                        b = m.node_tree.nodes.get('Principled BSDF')
                        for l in list(b.inputs['Base Color'].links):
                            node = l.from_node
                            fac = None
                            for inp in node.inputs:
                                if inp.type == 'RGBA' and not inp.is_linked:
                                    fac = tuple(inp.default_value)
                            m.node_tree.links.remove(l)
                            if fac:
                                b.inputs['Base Color'].default_value = fac
    for n, o in lib.items():
        o.hide_render = True

    def ground(co):
        x, y = co.x, -co.y
        g = 0.5 + 0.5 * fbm((x * 0.02, y * 0.02, 0), 3, 2.0)
        c = [lerp(a, b, g) for a, b in zip(hex_rgb('#76a84a')[:3], hex_rgb('#9cc75c')[:3])]
        e = ((x - cx) / 105) ** 2 + ((y - cy) / 62) ** 2
        worn = clamp(1 - e) * 0.45
        c = [lerp(v, w, worn) for v, w in zip(c, hex_rgb('#b9b070')[:3])]
        dr = min(abs(y - road_y(x)) / 6.5, abs(x - lane_x(cx, y)) / 5.5)
        k = 1 - smoothstep(0.75, 1.15, dr)
        dirt = [lerp(a, b, g) for a, b in zip(hex_rgb('#b39466')[:3], hex_rgb('#d6bd8c')[:3])]
        c = [lerp(v, w, k) for v, w in zip(c, dirt)]
        s = ((x - cx) / 26) ** 2 + ((y - cy) / 16) ** 2
        c = [lerp(v, w, 1 - smoothstep(0.85, 1.05, s)) for v, w in zip(c, hex_rgb('#8a8272')[:3])]
        return c
    gb = bmesh.new()
    bmesh.ops.create_grid(gb, x_segments=260, y_segments=160, size=1)
    for v in gb.verts:
        v.co = Vector((cx + v.co.x * 260, -90 + v.co.y * 160, 0))
    g = C.mesh_obj('ground', gb, [C.mat('floor', '#ffffff', 1.0)])
    C.smooth(g)
    C.paint(g, lambda co, n, p: ground(co))
    toonify_all()
    # the game camera: the 320 x 180 window centred, 52 degrees down
    S.camera((cx, -90, 0), pitch_deg=PITCH, dist=430, lens=50)
    render(out, res)


if __name__ == '__main__':
    a = args()
    mode = a[0] if a else 'lineup'
    if mode == 'lineup':
        lineup(os.path.abspath(a[1]))
    elif mode == 'sheet':
        rows = [r.split(',') for r in a[2].split(';')]
        pitch = float(a[3]) if len(a) > 3 else PITCH
        res = tuple(int(v) for v in a[4].split('x')) if len(a) > 4 else (1800, 1100)
        sheet(os.path.abspath(a[1]), rows, res, pitch)
    elif mode == 'street':
        res = tuple(int(v) for v in a[2].split('x')) if len(a) > 2 else (1920, 1080)
        street(os.path.abspath(a[1]), res)
