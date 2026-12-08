# Preview renders for the city set (not used by the game).
#
#   blender --background --factory-startup --python the-endgame-is-3d/blender/env_city_stage.py -- <mode> <out.png>
#
# modes: houses_n houses_w shops_n shops_w pubs big ruins market canal walls front_states breach   (line-up sheets at
#        the game's 52 degree camera, a 6.5-tall hero dummy for scale, each prop's states side by side)
#        street  (a stretch of the map laid out as city.js builds it: canal, bridges, two rows of buildings, a market)
#        front   (the castle front assembled as on the map, with the backdrop)   front_breach (same, gate + a wall down)
# Builds the meshes in-process from env_city.py; trees come from env.py (the Level 1 set) for the style check.

import bpy
import math
import os
import random
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402
import env_city as EC  # noqa: E402
from common import hex_rgb  # noqa: E402

PITCH = 52.0


def args():
    return sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


# ------------------------------------------------------------------------------------------------ look

def setup(res):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'Standard'
    try:
        sc.eevee.taa_render_samples = 16
    except Exception:
        pass
    C.look_dev_world('#cfe0ea', strength=1.0)
    ld = bpy.data.lights.new('sun', 'SUN')
    ld.energy = 3.4
    ld.color = hex_rgb('#ffe9bf')[:3]
    ld.angle = math.radians(6)
    ob = bpy.data.objects.new('sun', ld)
    sc.collection.objects.link(ob)
    ob.rotation_euler = Vector((0.55, 0.5, -0.75)).to_track_quat('-Z', 'Y').to_euler()


def toon(objs):
    for o in objs:
        if o.type != 'MESH':
            continue
        for slot in o.material_slots:
            m = slot.material
            if not m or m.name.startswith('toon_'):
                continue
            e = m.get('emit_hex')
            slot.material = C.toon_material(m, emit=e) if e else C.toon_material(m)


def camera_ortho(center, width, height_m):
    cd = bpy.data.cameras.new('cam')
    cd.type = 'ORTHO'
    cd.ortho_scale = max(width, height_m)
    cd.clip_end = 5000
    ob = bpy.data.objects.new('cam', cd)
    bpy.context.scene.collection.objects.link(ob)
    p = math.radians(PITCH)
    off = Vector((0, -math.cos(p), math.sin(p))) * 1500
    ob.location = Vector(center) + off
    ob.rotation_euler = (-off).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = ob


def camera_game(target, dist=356.0, lens=40.0):
    cd = bpy.data.cameras.new('cam')
    cd.lens = lens
    cd.clip_end = 5000
    ob = bpy.data.objects.new('cam', cd)
    bpy.context.scene.collection.objects.link(ob)
    p = math.radians(PITCH)
    off = Vector((0, -math.cos(p), math.sin(p))) * dist
    ob.location = Vector(target) + off
    ob.rotation_euler = (-off).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = ob


def flat_mat(name, hx):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = hex_rgb(hx)
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    return m


def label(text, at, size=2.4):
    cu = bpy.data.curves.new('lbl', 'FONT')
    cu.body = text
    cu.size = size
    cu.align_x = 'CENTER'
    ob = bpy.data.objects.new('lbl', cu)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = at
    ob.rotation_euler = (math.radians(90 - PITCH), 0, 0)
    ob.data.materials.append(flat_mat('ink', '#1d1712'))
    return ob


def dummy(at, h=6.5, col='#c8372d', name='dummy'):
    """A hero-sized stand-in: 6.5 tall."""
    k = EC.Mk(name, 3)
    k.cyl((0, 0), 1.5, 0, h * 0.62, 'cloth_red', 1.0, seg=8, r1=1.0, cap='t')
    k.gem((0, 0, h * 0.8), h * 0.2, 'plaster', 1.0, 1.0)
    ob = k.finish(ao=0.9)
    ob.location = at
    return ob


def boss_dummy(at):
    k = EC.Mk('bossdummy', 4)
    k.at((0, 0, 8), 0, 0, 0, scale=(13, 9, 7.5))
    for i in range(8):
        for j in range(4):
            a0, a1 = EC.TAU * i / 8, EC.TAU * (i + 1) / 8
            b0, b1 = -math.pi / 2 + math.pi * j / 4, -math.pi / 2 + math.pi * (j + 1) / 4
            p = lambda a, b: (math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b))
            k.face([p(a0, b0), p(a1, b0), p(a1, b1), p(a0, b1)] if j not in (0, 3) else
                   ([p(a0, b1), p(a1, b1), p(a0, b0)] if j == 0 else [p(a0, b0), p(a1, b0), p(a0, b1)]), 'beam', 1.2,
                   out=p((a0 + a1) / 2, (b0 + b1) / 2))
    k.pop()
    ob = k.finish(ao=0.9)
    ob.location = at
    return ob


def ground_plane(x0, x1, y0, y1, hx='#8f8676', z=-0.02):
    import bmesh
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in ((x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z))]
    bm.faces.new(vs)
    ob = C.mesh_obj('ground', bm, [C.mat('ground_' + hx, hx, 1.0)])
    C.paint(ob, lambda co, n, p: (1, 1, 1))
    return ob


# ------------------------------------------------------------------------------------------------ sheets

def sheet(out, rows, only, gap=6.0, res_w=2000, labels=True, ground='#7d7a76'):
    """rows: lists of object names (None = a gap). Each row is laid west to east; rows go from north to south."""
    C.reset_scene()
    objs = {o.name: o for o in EC.build_all(only)}
    EC.report(list(objs.values()))
    allobs = []
    used = {n for row in rows for n in row if n}
    for n, o in objs.items():
        if n not in used:
            o.hide_render = True
    y = 0.0
    xmax = 0.0
    ymin = 0.0
    zmax = 0.0
    for row in rows:
        x = 0.0
        depth = 0.0
        height = 0.0
        placed = []
        for name in row:
            if name is None:
                x += gap * 2
                continue
            o = objs.get(name)
            if o is None:
                print('MISSING', name)
                continue
            b = EC.bounds(o)
            o.location = (x - b[0], 0, 0)
            placed.append((o, b, x - b[0]))
            x += (b[1] - b[0]) + gap
            depth = max(depth, b[3] - b[2])
            height = max(height, b[5])
        # this row's centre line sits depth/2 + what the previous row needs south of it
        y -= depth / 2
        for o, b, ox in placed:
            o.location = (ox, y - (b[2] + b[3]) / 2, 0)
            allobs.append(o)
            if labels:
                allobs.append(label(o.name.replace('city_', ''), (ox + (b[0] + b[1]) / 2, y - depth / 2 - 4.0, 0.05),
                                    size=min(2.6, max(1.3, (b[1] - b[0]) / max(6, len(o.name)) * 1.5))))
        d = dummy((x + 1.0, y - depth / 2 + 2, 0))
        allobs.append(d)
        xmax = max(xmax, x + 6)
        zmax = max(zmax, height)
        y -= depth / 2 + 9.0 + height * 0.82
        ymin = y
    ymin += 9.0
    toon([o for o in allobs if o.type == 'MESH'])
    g = ground_plane(-20, xmax + 20, ymin - 30, 60, ground)
    toon([g])
    s, c = math.sin(math.radians(PITCH)), math.cos(math.radians(PITCH))
    # screen-vertical extent of the layout: ground depth foreshortened by sin, heights by cos
    top = 0.0 * s + (zmax + 4) * c + 2
    bot = ymin * s - 3
    width = xmax + 8
    height = top - bot
    setup((res_w, max(200, int(res_w * height / width))))
    cy_screen = (top + bot) / 2
    camera_ortho((xmax / 2, cy_screen / s, 0), width, height)
    bpy.context.scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print('RENDERED', out)


def st(base, n):
    return [base] + ['%s__stage%d' % (base, i) for i in range(1, n + 1)]


SHEETS = {
    'houses_n': (['city_house_n'], [st('city_house_n_1', 2) + [None] + st('city_house_n_2', 2),
                                    st('city_house_n_3', 2) + [None, 'city_house_n__ruin']]),
    'houses_w': (['city_house_w'], [st('city_house_w_1', 2), st('city_house_w_2', 2), st('city_house_w_3', 2) + ['city_house_w__ruin']]),
    'shops_n': (['city_shop_n', 'city_house_n__ruin'], [['city_shop_n_1', 'city_shop_n_2', 'city_shop_n_3', 'city_shop_n_4'],
                                  ['city_shop_n_1__stage1', 'city_shop_n__stage2', None, 'city_shop_n__down', 'city_house_n__ruin']]),
    'shops_w': (['city_shop_w'], [['city_shop_w_1', 'city_shop_w_2', 'city_shop_w_3'], ['city_shop_w_4', 'city_shop_w_1__stage1', 'city_shop_w__stage2'],
                                  ['city_shop_w__down']]),
    'pubs': (['city_pub'], [st('city_pub_n', 2) + [None, 'city_pub_n__down'], st('city_pub_w', 2), ['city_pub_w__down']]),
    'big': (['city_inn', 'city_chapel'], [['city_inn', 'city_inn__stage1', 'city_inn__stage2', 'city_inn__down'],
                                          ['city_chapel', 'city_chapel__stage1', 'city_chapel__stage2']]),
    'ruins': (['city_inn__ruin', 'city_chapel__ruin', 'city_house_', 'city_fountain__ruin'],
              [['city_inn__ruin_1', 'city_inn__ruin_2', 'city_inn__ruin_3', 'city_inn__ruin_4'],
               ['city_chapel__ruin_1', 'city_chapel__ruin_2', 'city_chapel__ruin_3', 'city_chapel__ruin_4'],
               ['city_house_n__ruin', 'city_house_w__ruin', 'city_fountain__ruin']]),
    'market': (['city_tent', 'city_stall', 'city_lamp', 'city_rubble', 'city_fountain', 'city_drain', 'city_straw', 'city_puddle',
                'city_canal_fill'],
               [['city_tent_1', 'city_tent_2', 'city_tent_3', 'city_tent_4', None, 'city_stall', 'city_lamp', None, 'city_drain',
                 'city_straw', 'city_puddle'],
                ['city_tent_1__down', 'city_tent_2__down', 'city_tent_3__down', 'city_tent_4__down', None, 'city_stall__down_1',
                 'city_stall__down_2', 'city_stall__down_3'],
                ['city_fountain', 'city_fountain__stage1', 'city_fountain__stage2', 'city_fountain__ruin'],
                ['city_rubble_1', 'city_rubble_2', 'city_rubble_3', 'city_rubble_4', None, 'city_rubble_big_1', 'city_rubble_big_2',
                 'city_rubble_big_3', 'city_rubble_big_4', None, 'city_canal_fill_1', 'city_canal_fill_2', 'city_canal_fill_3']]),
    'walls': (['city_wall_side', 'city_south', 'city_bridge'],
              [['city_wall_side_w', 'city_wall_side_w_arch', 'city_wall_side_e', 'city_wall_side_e_arch', None, 'city_bridge'],
               ['city_south_ruin'], ['city_south_gate']]),
    'front_states': (['cf_'], [st('cf_wall', 4), st('cf_gate', 4), st('cf_tower_1', 4), ['cf_tower_2', 'cf_tower_2__stage4']]),
    'breach': (['cf_'], [['cf_wall__rubble', 'cf_gate__rubble', 'cf_tear_l', 'cf_tear_r'], ['cf_tower_1__rubble', 'cf_tower_2__rubble']]),
}


# ------------------------------------------------------------------------------------------------ scenes

def place(objs, name, x, y, sx=1.0, sy=1.0, yaw=0.0, z=0.0):
    src = objs[name]
    o = src.copy()
    bpy.context.scene.collection.objects.link(o)
    o.location = (x, -y, z)
    o.scale = (sx, sy, 1.0)
    o.rotation_euler = (0, 0, yaw)
    return o


def pick_building(kind, w, h, seed, stage=0):
    """The README's rule: size by width, look by seed, scale to the footprint."""
    sfx = '' if stage == 0 else '__stage%d' % stage
    if kind in ('city_inn', 'city_chapel'):
        return kind + sfx, w / 40.0, h / 48.0
    size = 'n' if w < 33 else 'w'
    nom = 24.0 if size == 'n' else 42.0
    if kind == 'city_house':
        name = 'city_house_%s_%d' % (size, seed % 3 + 1)
    elif kind == 'city_shop':
        name = 'city_shop_%s' % size + ('_%d' % (seed % 4 + 1) if stage < 2 else '')
    else:
        name = 'city_pub_%s' % size
    return name + sfx, w / nom, h / 24.0


def fill_row(rng, out, y0, y1, streets, x0=10, x1=310):
    """A loose copy of city.js fillRow / placeRun: blocks between the streets, two back-to-back strips each."""
    edges = [x0]
    for (a, b) in streets:
        edges += [a, b]
    edges.append(x1)
    for bi in range(0, len(edges), 2):
        bx0, bx1 = edges[bi], edges[bi + 1]
        if bx1 - bx0 < 16:
            continue
        if bx1 - bx0 >= 40 and rng.random() < 0.25:
            w = rng.randint(36, 43)
            out.append((rng.choice(['city_inn', 'city_chapel']), bx0 + w / 2, (y0 + y1) / 2, w, y1 - y0, rng.randrange(999)))
            bx0 += w + 3
        for (sy0, sy1) in ((y0, y0 + 24), (y1 - 24, y1)):
            x = bx0
            while x < bx1 - 15:
                w = rng.randint(22, 39)
                if bx1 - (x + w) < 18:
                    w = bx1 - x
                if w > 54:
                    w = w // 2 - 1
                kind = rng.choices(['city_house', 'city_shop', 'city_pub'], [42, 30, 28])[0]
                out.append((kind, x + w / 2, (sy0 + sy1) / 2, w, sy1 - sy0, rng.randrange(999)))
                x += w + rng.randint(2, 4)


def street(out, res=(1920, 1080), damaged=False):
    C.reset_scene()
    objs = {o.name: o for o in EC.build_all()}
    for o in objs.values():
        o.hide_render = True
    import env as E
    trees = {o.name: o for o in E.build_env()}
    for o in trees.values():
        o.hide_render = True
    rng = random.Random(11)
    placed = []
    yB = 1194
    camy = 1090.0
    # ground: cobbles, with the canal cut out of it
    placed.append(ground_plane(-80, 400, -(yB), -(camy - 220), '#8d8473'))
    placed.append(ground_plane(-80, 400, -(camy + 300), -(yB + 18), '#8d8473'))
    placed.append(place(objs, 'city_canal', 160, yB + 9))
    placed.append(place(objs, 'city_canal_water', 160, yB + 9))
    for bx in (60, 240):
        placed.append(place(objs, 'city_bridge', bx + 18, yB + 9))
    for (fx, fy, v) in ((150, yB + 3, 1), (156, yB + 3, 2), (150, yB + 9, 3), (156, yB + 9, 1), (153, yB + 15, 2), (159, yB + 15, 3)):
        placed.append(place(objs, 'city_canal_fill_%d' % v, fx, fy, yaw=rng.choice([0, 1.57, 3.14])))
    blds = []
    fill_row(rng, blds, 1118, 1170, [(30, 60), (170, 200)])
    fill_row(rng, blds, 1038, 1090, [(90, 120), (240, 270)])
    fill_row(rng, blds, 1236, 1288, [(120, 150)])
    i = 0
    for (kind, x, y, w, h, seed) in blds:
        i += 1
        stage = 0
        if damaged and 100 < x < 230 and 1100 < y < 1180:
            mode = i % 4
            if mode == 0:
                if kind in ('city_shop', 'city_pub', 'city_inn'):
                    nm = kind + ('' if kind == 'city_inn' else ('_n' if w < 33 else '_w')) + '__down'
                    nom = 40.0 if kind == 'city_inn' else (24.0 if w < 33 else 42.0)
                    placed.append(place(objs, nm, x, y, w / nom, h / (48.0 if kind == 'city_inn' else 24.0)))
                if kind in ('city_inn', 'city_chapel'):
                    placed.append(place(objs, kind + '__ruin_%d' % (seed % 4 + 1), x, y, w / 40.0, h / 48.0))
                else:
                    placed.append(place(objs, 'city_house_%s__ruin' % ('n' if w < 33 else 'w'), x, y, w / (24.0 if w < 33 else 42.0), h / 24.0))
                for _ in range(2):
                    placed.append(place(objs, 'city_rubble_%d' % rng.randint(1, 4), x + rng.uniform(-6, 6), y + rng.uniform(-6, 6),
                                        yaw=rng.uniform(0, 6)))
                continue
            stage = mode if mode < 3 else 2
        name, sx, sy = pick_building(kind, w, h, seed, stage)
        placed.append(place(objs, name, x, y, sx, sy))
    # lamps along the quay and the street between the rows
    x = 22
    while x < 300:
        if not (52 < x < 104 or 232 < x < 284):
            placed.append(place(objs, 'city_lamp', x, yB - 3))
        x += rng.randint(46, 65)
    x = 30
    while x < 300:
        placed.append(place(objs, 'city_lamp', x, yB - 102))
        x += rng.randint(60, 89)
    # a market on the quay street
    for gx in range(4):
        for gy in range(1):
            px, py = 196 + gx * 19, 1178 + gy * 15
            if (gx + gy) % 3 == 2:
                placed.append(place(objs, 'city_stall', px + 6, py + 4))
            elif damaged and gx == 1:
                placed.append(place(objs, 'city_tent_%d__down' % (gx % 4 + 1), px + 7, py + 5, yaw=0.3))
            else:
                placed.append(place(objs, 'city_tent_%d' % ((gx * 3 + gy) % 4 + 1), px + 7, py + 5))
    placed.append(place(objs, 'city_fountain', 45, 1104))
    placed.append(place(objs, 'city_drain', 130, 1182))
    placed.append(place(objs, 'city_straw', 110, 1186))
    placed.append(place(objs, 'city_puddle', 250, 1100))
    # side walls: 4 tiles between canals, the arch tile on the canal
    for k in range(-5, 3):
        yy = yB + 9 + k * 49.5
        nm = '_arch' if k == 0 else ''
        placed.append(place(objs, 'city_wall_side_w' + nm, 3, yy))
        placed.append(place(objs, 'city_wall_side_e' + nm, 317, yy))
    # scale: the boss, a few heroes, townsfolk-sized dots
    b = boss_dummy((160, -1182, 0))
    placed.append(b)
    for (hx, hy) in ((120, 1186), (135, 1180), (200, 1104), (78, 1200), (258, 1206), (185, 1176)):
        placed.append(dummy((hx, -hy, 0)))
    for o in placed:
        o.hide_render = False
    toon(placed)
    setup(res)
    bpy.context.scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = hex_rgb('#b9cbd6')
    camera_game((160, -(camy + 90), 0))
    bpy.context.scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print('RENDERED', out)


def front(out, res=(1920, 1080), breach=False, stage=0):
    C.reset_scene()
    objs = {o.name: o for o in EC.build_all(['cf_', 'city_castle_backdrop', 'city_wall_side', 'city_house', 'city_shop', 'city_pub',
                                             'city_inn', 'city_tent', 'city_stall', 'city_fountain', 'city_lamp', 'city_rubble'])}
    for o in objs.values():
        o.hide_render = True
    placed = [ground_plane(-120, 440, -260, 140, '#8d8473')]
    secs = [(0, 52, 'cf_wall'), (52, 97, 'cf_wall'), (97, 147, 'cf_tower_1'), (147, 173, 'cf_gate'), (173, 223, 'cf_tower_2'),
            (223, 268, 'cf_wall'), (268, 320, 'cf_wall')]
    down = {3, 5} if breach else set()
    sfx = '' if not stage else '__stage%d' % stage
    for i, (x0, x1, kind) in enumerate(secs):
        cy = 40 if 'tower' in kind else 37
        sx = (x1 - x0) / 45.0 if kind == 'cf_wall' else 1.0
        if i in down:
            placed.append(place(objs, kind + '__rubble', (x0 + x1) / 2, cy, sx))
            if i - 1 not in down:
                placed.append(place(objs, 'cf_tear_l', x0, 59))
            if i + 1 not in down:
                placed.append(place(objs, 'cf_tear_r', x1, 59))
        else:
            placed.append(place(objs, kind + (sfx if i % 2 == 0 or stage < 2 else '__stage%d' % (stage - 1)), (x0 + x1) / 2, cy, sx))
    placed.append(place(objs, 'city_castle_backdrop', 160, 0))
    for k in range(0, 5):
        placed.append(place(objs, 'city_wall_side_w', 3, 74 + 24.75 + k * 49.5))
        placed.append(place(objs, 'city_wall_side_e', 317, 74 + 24.75 + k * 49.5))
    # the castle square
    placed.append(place(objs, 'city_fountain', 160, 108))
    for (x, y, v) in ((92, 88, 1), (92, 120, 2), (228, 88, 3), (228, 120, 4)):
        placed.append(place(objs, 'city_tent_%d' % v, x, y))
    for (x, y) in ((112, 104), (208, 104), (136, 126), (184, 126)):
        placed.append(place(objs, 'city_stall', x, y))
    placed.append(place(objs, 'city_inn', 34, 105, 44 / 40.0, 50 / 48.0))
    placed.append(place(objs, 'city_pub_w', 286, 92, 44 / 42.0, 1.0))
    placed.append(place(objs, 'city_shop_w_2', 286, 118, 44 / 42.0, 1.0))
    rng = random.Random(5)
    x = 10
    while x < 300:
        if 20 <= x < 50 or 150 <= x < 180:
            x += 30
            continue
        w = rng.randint(24, 38)
        name, sx, sy = pick_building(rng.choice(['city_house', 'city_shop', 'city_pub']), w, 18, rng.randrange(99))
        placed.append(place(objs, name, x + w / 2, 145, sx, sy))
        name, sx, sy = pick_building(rng.choice(['city_house', 'city_shop', 'city_pub']), w, 18, rng.randrange(99))
        placed.append(place(objs, name, x + w / 2, 167, sx, sy))
        x += w + 3
    for (x, y) in ((66, 133), (254, 133)):
        placed.append(place(objs, 'city_lamp', x, y))
    placed.append(boss_dummy((160, -96, 0)))
    for (hx, hy) in ((130, 110), (190, 118), (100, 104), (220, 100)):
        placed.append(dummy((hx, -hy, 0)))
    for o in placed:
        o.hide_render = False
    toon(placed)
    setup(res)
    bpy.context.scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = hex_rgb('#b9cbd6')
    camera_game((160, -90, 0))
    bpy.context.scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print('RENDERED', out)


def main():
    a = args()
    mode, out = a[0], a[1]
    if mode in SHEETS:
        only, rows = SHEETS[mode]
        sheet(out, rows, only)
    elif mode == 'street':
        street(out)
    elif mode == 'street_damaged':
        street(out, damaged=True)
    elif mode == 'front':
        front(out, stage=int(a[2]) if len(a) > 2 else 0)
    elif mode == 'front_breach':
        front(out, breach=True, stage=3)
    else:
        print('unknown mode', mode)


if __name__ == '__main__':
    main()
