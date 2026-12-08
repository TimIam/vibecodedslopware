# Preview renders for the Level 3 (THE FARMS) assets. Not used by the game.
#
#   B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
#   "$B" --background --factory-startup --python the-endgame-is-3d/blender/env_farms_stage.py -- lineup <out.png>
#   "$B" ... env_farms_stage.py -- close <out.png> barn_1,barn_1__down [dist] [pitch] [targetZ]
#   "$B" ... env_farms_stage.py -- farm <out.png> [1920x1080] [wreck]
#   "$B" ... env_farms_stage.py -- glb <out.png>          # re-imports assets/env_farms.glb (import check) and lines it up
#
# lineup: everything at the game's 3/4 angle (52 degrees down), each prop's states one under the other, with a
# hero (hero_warrior.glb, 6.5 tall) for scale. farm: one 320 x 180 screen of a farm laid out like farms.js does,
# with the Level 1 oaks and bushes and the critter GLBs, at the game camera.

import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402
from common import hex_rgb, lerp, clamp, smoothstep, fbm  # noqa: E402
import env_farms as F  # noqa: E402
import env_stage as S  # noqa: E402  (setup_render, sun, camera)

C.FLAT_LIT |= {'wheat', 'cabbage', 'hay'}


def args():
    return sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def inst(src, x, y, rot=0.0, s=1.0, coll=None, z=0.0):
    o = bpy.data.objects.new(src.name + '_i', src.data)
    (coll or bpy.context.scene.collection).objects.link(o)
    o.location = (x, y, z)
    o.rotation_euler = (0, 0, rot)
    o.scale = (s, s, s)
    return o


def import_glb(name, x, y, rot=0.0, coll=None, s=1.0):
    """Import assets/<name>.glb and move its root objects; returns the new objects."""
    before = set(bpy.data.objects)
    path = os.path.join(C.ASSETS, name + '.glb')
    if not os.path.exists(path):
        return []
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.parent is None:
            o.location = Vector((x, y, 0)) + o.location * s
            o.rotation_mode = 'XYZ'
            o.rotation_euler = (o.rotation_euler[0], o.rotation_euler[1], rot)
            o.scale = (s, s, s)
        if o.type == 'MESH':
            o['imported'] = 1
            if coll:
                C.link(o, coll)
    return new


def pose(objs, clip, frame):
    """Put an imported rig on a frame of one of its clips."""
    for o in objs:
        if o.type == 'ARMATURE':
            act = next((a for a in bpy.data.actions if a.name.split('.')[0] == clip and o.name.split('.')[0] in
                        (a.get('rig', ''), o.name.split('.')[0])), None)
            cands = [a for a in bpy.data.actions if a.name.split('.')[0] == clip]
            # the newest action with that name belongs to the rig imported last
            if cands:
                act = cands[-1]
            if act:
                o.animation_data_create()
                o.animation_data.action = act
                try:
                    if act.slots:
                        o.animation_data.action_slot = act.slots[0]
                except Exception:
                    pass
    bpy.context.scene.frame_set(int(frame))


def freeze(objs):
    """Bake the current pose into plain meshes (so many posed copies of one rig can sit in one render)."""
    dg = bpy.context.evaluated_depsgraph_get()
    out = []
    for o in objs:
        if o.type == 'MESH':
            ev = o.evaluated_get(dg)
            me = bpy.data.meshes.new_from_object(ev)
            n = bpy.data.objects.new(o.name + '_f', me)
            n['imported'] = 1
            n.matrix_world = ev.matrix_world.copy()
            for c in o.users_collection:
                c.objects.link(n)
            out.append(n)
    for o in objs:
        bpy.data.objects.remove(o)
    return out


def floor(color='#a7c957'):
    gb = bmesh.new()
    bmesh.ops.create_grid(gb, x_segments=2, y_segments=2, size=1500)
    g = C.mesh_obj('floor', gb, [C.mat('floor', color, 1.0)])
    C.paint(g, lambda co, n, p: (1, 1, 1))
    return g


def finish_render(out_png, res, target, pitch, dist, lens=40, sky='#9ec9e2'):
    C.toonify([o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.get('imported')])
    C.look_dev_world(sky, strength=0.45)
    S.sun()
    S.setup_render(res, outline=True)
    S.camera(target, pitch_deg=pitch, dist=dist, lens=lens)
    bpy.context.scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    print('RENDERED', out_png)


ROWS = [
    ['barn_1', 'barn_2', 'barn_3', 'hut_1', 'hut_2'],
    ['barn_1__down', 'barn_2__down', 'barn_3__down', 'hut_1__down', 'hut_2__down'],
    ['hay_1', 'hay_2', 'hay_3', 'fence_1', 'fence_2', 'wheat_1', 'wheat_2', 'wheat_3', 'wheat_4', 'cabbage_1', 'cabbage_2',
     'cabbage_3', 'cabbage_4', 'scarecrow', 'field_wheat_row', 'field_cabbage_row'],
    ['hay_1__down', 'hay_2__down', 'hay_3__down', 'fence_1__down', 'fence_2__down', 'wheat_1__down', 'wheat_2__down',
     'wheat_3__down', 'wheat_4__down', 'cabbage_1__down', 'cabbage_2__down', 'cabbage_3__down', 'cabbage_4__down',
     'corpse_cow', 'corpse_pig', 'corpse_chicken', 'chicken_rigid'],
]
PITCH = {'barn': 40, 'hut': 40}


def lay_rows(lib, outlined, rows, gap=3.0):
    y = 0.0
    width = 0.0
    for r in rows:
        os_ = [lib[n] for n in r if n in lib]
        if not os_:
            continue
        depth = max(C.dims(o)[1] for o in os_)
        x = 0.0
        y -= depth / 2
        for o in os_:
            w = max(C.dims(o)[0], 3.0)
            o.location = (x + w / 2, y, o.location.z)
            x += w + gap
        width = max(width, x)
        y -= depth / 2 + gap * 1.5
    return width, -y


def lineup(out_png, from_glb=False):
    C.reset_scene()
    outlined = C.collection('outlined')
    if from_glb:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(C.ASSETS, 'env_farms.glb'))
        objs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
        for o in objs:
            C.link(o, outlined)
            o.rotation_mode = 'XYZ'
            o['imported'] = 1
        print('IMPORTED', len(objs), 'objects:', ' '.join(sorted(o.name for o in objs)))
    else:
        objs = F.build_all(outlined)
        try:
            import critters_farms as CF
            objs += CF.static_poses(outlined)
        except Exception as ex:
            print('no static critters:', ex)
    lib = {o.name: o for o in objs}
    if 'windmill_sails' in lib and from_glb:
        pass
    w, d = lay_rows(lib, outlined, ROWS)
    if 'windmill' in lib:
        lib['windmill'].location = (w + 12, -16, 0)
        if 'windmill_sails' in lib:
            lib['windmill_sails'].location = (w + 12, -16 - 7.6, 25.0)
        w += 34
    for (hx_, hy_) in ((-7, -8), (-7, -34), (-7, -52), (-7, -66)):
        import_glb('hero_warrior', hx_, hy_, 0.0, outlined)
    floor()
    finish_render(out_png, (2400, 1350), (w / 2 - 6, -d / 2 + 2, 3), 52, 330, lens=50)


def closeup(out_png, names, dist=70, pitch=52, target_z=4):
    C.reset_scene()
    outlined = C.collection('outlined')
    objs = F.build_all(outlined)
    try:
        import critters_farms as CF
        objs += CF.static_poses(outlined)
    except Exception as ex:
        print('no static critters:', ex)
    lib = {o.name: o for o in objs}
    x = 0.0
    keep = []
    for nm in names:
        o = lib[nm]
        w = C.dims(o)[0]
        o.location = (x + w / 2, 0, o.location.z)
        if nm == 'windmill' and 'windmill_sails' in lib:
            lib['windmill_sails'].location = (x + w / 2, -7.6, 25.0)
            keep.append(lib['windmill_sails'])
        x += w + 3
        keep.append(o)
    for o in objs:
        if o not in keep:
            bpy.data.objects.remove(o)
    import_glb('hero_warrior', -5, 0, 0.0, outlined)
    floor()
    finish_render(out_png, (1800, 1000), (x / 2 - 3, 0, target_z), pitch, dist, lens=50)


# ------------------------------------------------------------------------------------------------ one screen of a farm

def track_y(x):
    return 98 + math.sin(x / 95) * 20 + math.sin(x / 37 + 1) * 4


def farm(out_png, res=(1920, 1080), wreck=False):
    """Farm 0 of the level (yard north of the track), laid out with the numbers in farms.js `build`."""
    C.reset_scene()
    outlined = C.collection('outlined')
    plain = C.collection('plain')
    rnd = random.Random(4)
    lib = {o.name: o for o in F.build_all(outlined)}
    for o in lib.values():
        o.location = (0, 5000, 0)      # the library sits out of shot; instances are placed below
    import env as E
    envlib = {o.name: o for o in E.build_env(outlined)}
    for o in envlib.values():
        o.location = (0, 5000, 0)
    cx = 160.0
    ty = track_y(cx)
    yy = clamp(ty - 50, 40, 60)
    flip = 1
    barn = (cx + flip * 20, yy - 4)
    hutp = (cx - flip * 24, yy + 8)
    fields = [dict(x0=cx - 42, x1=cx + 40, y0=clamp(ty + 12, 100, 180), y1=min(clamp(ty + 12, 100, 180) + 40, 160), crop='wheat'),
              dict(x0=cx - 86, x1=cx - 44, y0=20, y1=48, crop='cabbage')]

    def W(x, y, z=0.0):
        return Vector((x, -y, z))

    # ground: painted meadow, yard, furrowed fields, the rutted track
    gb = bmesh.new()
    x0, x1, y0, y1, st = -80, 400, -260, 300, 2.0
    nx, ny = int((x1 - x0) / st), int((y1 - y0) / st)
    col = gb.loops.layers.float_color.new('Color')
    g0, g1, g2 = hex_rgb('#5f913f'), hex_rgb('#7fb04e'), hex_rgb('#a4cb62')
    earth = [hex_rgb('#6b4a30'), hex_rgb('#8a6440'), hex_rgb('#7a583a')]
    dirt, dirt2 = hex_rgb('#b39466'), hex_rgb('#d2b888')

    def ground_col(x, y):
        n = fbm((x * 0.012, y * 0.012, 0), 3, 2.0) * 0.5 + 0.5
        n2 = fbm((x * 0.05, y * 0.05, 5), 2, 7.0) * 0.5 + 0.5
        t = clamp(n * 0.8 + n2 * 0.3)
        c = [lerp(g0[i], g1[i], smoothstep(0.2, 0.55, t)) for i in range(3)]
        c = [lerp(c[i], g2[i], smoothstep(0.55, 0.9, t)) for i in range(3)]
        for f in fields:
            if f['x0'] <= x <= f['x1'] and f['y0'] <= y <= f['y1'] and abs(y - track_y(x)) > 5:
                r = int((y - f['y0']) / 2.34) % 3
                e = earth[r]
                k = smoothstep(0, 3, min(x - f['x0'], f['x1'] - x, y - f['y0'], f['y1'] - y))
                c = [lerp(c[i], e[i], 0.35 + 0.65 * k) for i in range(3)]
        d = ((x - cx) / 46) ** 2 + ((y - yy) / 22) ** 2
        if d < 1.25:
            k = smoothstep(1.25, 0.7, d + (n2 - 0.5) * 0.4)
            c = [lerp(c[i], lerp(dirt[i], dirt2[i], n2), k) for i in range(3)]
        dt = abs(y - track_y(x))
        if dt < 6.5:
            k = smoothstep(6.5, 3.5, dt) * (0.55 + 0.45 * smoothstep(0.5, 2.0, dt))
            c = [lerp(c[i], lerp(dirt[i], dirt2[i], n2), k) for i in range(3)]
        return c
    verts = [[gb.verts.new((x0 + i * st, -(y0 + j * st), 0)) for i in range(nx + 1)] for j in range(ny + 1)]
    cols = [[ground_col(x0 + i * st, y0 + j * st) for i in range(nx + 1)] for j in range(ny + 1)]
    for j in range(ny):
        for i in range(nx):
            f = gb.faces.new([verts[j + 1][i], verts[j + 1][i + 1], verts[j][i + 1], verts[j][i]])
            f.smooth = True
            for l, (jj, ii) in zip(f.loops, ((j + 1, i), (j + 1, i + 1), (j, i + 1), (j, i))):
                c = cols[jj][ii]
                l[col] = (c[0], c[1], c[2], 1)
    gm = C.mat('petal_white', '#ffffff', 1.0)       # a FLAT_LIT role, so the painted ground is shown as painted
    g = C.mesh_obj('ground', gb, [gm], plain)

    def put(name, x, y, rot=0.0, s=1.0, src=None):
        return inst((src or lib)[name], x, -y, rot, s, outlined)
    down = '__down' if wreck else ''
    put('barn_1' + down, barn[0], barn[1])
    put('hut_1' + down, hutp[0], hutp[1])
    for k in range(3):
        put('hay_%d' % (k + 1) + (down if k < 2 else ''), barn[0] - flip * (2 + k * 9), barn[1] + 15 + rnd.uniform(-1.5, 1.5), rnd.uniform(0, 6))
    # the pen: fenceRing(px0, py0, 34, 24, gate 'b')
    px0, py0 = barn[0] + flip * 23, clamp(barn[1] - 8, 24, 40)
    k = 0
    for i in range(4):
        put('fence_%d' % (k % 2 + 1), px0 + 5 + i * 8, py0, 0); k += 1
    for i in (0, 3):
        put('fence_%d' % (k % 2 + 1) + (down if i == 3 else ''), px0 + 5 + i * 8, py0 + 24, 0); k += 1
    for i in range(3):
        put('fence_%d' % (k % 2 + 1), px0, py0 + 4 + i * 8, math.pi / 2); k += 1
        put('fence_%d' % (k % 2 + 1), px0 + 34, py0 + 4 + i * 8, math.pi / 2); k += 1
    # crops: sow()
    for f in fields:
        row = 0
        y = f['y0'] + 3
        while y < f['y1'] - 1:
            x = f['x0'] + 3 + (row % 2) * 2
            while x < f['x1'] - 1:
                px, py = x + rnd.uniform(-1, 1), y + rnd.uniform(-0.75, 0.75)
                if abs(py - track_y(px)) >= 8:
                    seed = rnd.randrange(1000000)
                    trampled = wreck and (abs(px - (cx - 5)) < 14 or (py - f['y0']) < 9)
                    nm = '%s_%d' % (f['crop'], seed % 4 + 1)
                    if trampled:
                        put(nm + '__down', px, py, rnd.uniform(-0.6, 0.6))
                    else:
                        put(nm, px, py, rnd.uniform(-0.15, 0.15))
                x += 8
            y += 7
            row += 1
    # hedgerow from the Level 1 set
    for (nm, x, y, s) in [('oak_2', 60, 30, 1.0), ('bush_1', 250, 72, 1.4), ('bush_3', 96, 78, 1.3), ('oak_1', 268, 140, 1.0),
                          ('bush_2', 40, 146, 1.5), ('oak_3', 300, 30, 1.0), ('bush_1', 22, 70, 1.2), ('pine_2', 330, 80, 1.0),
                          ('oak_2', -30, 110, 1.1), ('oak_1', 120, -30, 1.1), ('oak_3', 220, -50, 1.2), ('pine_1', 30, -40, 1.0)]:
        put(nm, x, y, rnd.uniform(0, 6), s, envlib)
    # dressing beyond the north edge
    put('scarecrow', 95, -18, 0.3)
    for r in range(6):
        for c in range(4):
            put('field_wheat_row', 150 + c * 24 + (r % 2) * 3, -70 + r * 7, 0)
    wm = put('windmill', 300, -110, 0)
    inst(lib['windmill_sails'], 300, 110 - 7.6, 0, 1, outlined, z=25.0)
    # animals and heroes from the GLBs
    crit = [('critter_cow', cx - 35, ty - 24, 0.2, 'idle', 0), ('critter_cow', cx + 35, ty - 22, 2.6, 'walk', 6),
            ('critter_pig', px0 + 8, py0 + 9, 0.4, 'idle', 0), ('critter_pig', px0 + 22, py0 + 15, 3.4, 'walk', 4),
            ('critter_chicken', cx - 20, yy + 12, 0.5, 'idle', 0), ('critter_chicken', cx - 12, yy + 15, 2.0, 'peck', 8),
            ('critter_chicken', cx + 6, yy + 10, 4.0, 'walk', 3), ('critter_chicken', cx + 14, yy + 14, 5.5, 'idle', 0),
            ('hero_warrior', 120, 104, 0.0, 'idle', 0), ('hero_mage', 112, 110, 0.0, 'idle', 0), ('hero_hunter', 106, 100, 0.0, 'idle', 0),
            ('boss', 60, 108, 0.0, 'idle', 0)]
    for (nm, x, y, rot, clip, fr) in crit:
        new = import_glb(nm, x, -y, rot, outlined, s=0.84 if nm == 'boss' else 1.0)
        if new and nm.startswith('critter'):
            pose(new, clip, fr)
            bpy.context.view_layer.update()
            freeze(new)
    # the game camera: the 320 x 180 window whose top-left is cam = (0, 0), seen 52 degrees down
    C.toonify([o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.get('imported')])
    C.look_dev_world('#9ec9e2', strength=0.45)
    S.sun()
    S.setup_render(res, outline=True)
    ls = bpy.context.scene.view_layers[0].freestyle_settings.linesets[0]
    ls.collection = outlined
    S.camera((160, -92, 0), pitch_deg=52, dist=335, lens=40)
    bpy.context.scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    print('RENDERED', out_png)


if __name__ == '__main__':
    a = args()
    mode = a[0] if a else 'lineup'
    out = os.path.abspath(a[1]) if len(a) > 1 else os.path.abspath('farms_%s.png' % mode)
    if mode == 'lineup':
        lineup(out)
    elif mode == 'glb':
        lineup(out, from_glb=True)
    elif mode == 'close':
        names = a[2].split(',')
        closeup(out, names, float(a[3]) if len(a) > 3 else 70, float(a[4]) if len(a) > 4 else 52, float(a[5]) if len(a) > 5 else 4)
    elif mode == 'farm':
        res = (1920, 1080)
        for t in a[2:]:
            if 'x' in t and t.replace('x', '').isdigit():
                res = tuple(int(v) for v in t.split('x'))
        farm(out, res, wreck='wreck' in a[2:])
