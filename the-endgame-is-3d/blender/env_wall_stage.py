# Preview renders for the City Wall's assets (not used by the game).
#
#   blender --background --factory-startup --python the-endgame-is-3d/blender/env_wall_stage.py -- <outdir> [sheets]
#
# sheets (comma list, default all): curtain, tower, gate, buildings, small, city, scene, scene2
# Every sheet is seen from the game's 3/4 angle (52 degrees down, looking north) with a 6.5-tall hero dummy (blue)
# for scale; the scenes also have a boss-sized lump (brown). Toon preview materials + ink lines, flat warm light.

import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402
import env_wall as W  # noqa: E402
from common import hex_rgb  # noqa: E402

ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUTDIR = os.path.abspath(ARGV[0]) if ARGV else os.path.join(C.ROOT, '_preview')
WHICH = ARGV[1].split(',') if len(ARGV) > 1 else ['curtain', 'tower', 'gate', 'buildings', 'small', 'city', 'scene',
                                                  'scene2']

SRC = {}
LIVE = []


def setup():
    C.reset_scene()
    for o in W.build_all():
        SRC[o.name] = o
        for c in list(o.users_collection):
            c.objects.unlink(o)
    dummy()


def dummy():
    k = W.K()
    k.lathe((0, 0), [(1.3, 0), (1.5, 2.5), (1.2, 4.6)], 8, 'cloth_blue', 1.0, cap_top=True)
    k.rock((0, 0, 5.4), (2.3, 2.3, 2.3), 1, 'plaster', 1.0, sub=1, jit=0, tilt=0, smooth=True)
    SRC['hero'] = k.obj('hero', shade=False)
    k = W.K()
    k.rock((0, 0, 7.5), (26, 17, 15), 2, 'wood', 1.0, sub=2, jit=0.02, tilt=0, smooth=True)
    SRC['boss'] = k.obj('boss', shade=False)
    for n in ('hero', 'boss'):
        for c in list(SRC[n].users_collection):
            c.objects.unlink(SRC[n])


def clear():
    for o in LIVE:
        bpy.data.objects.remove(o)
    LIVE.clear()
    for o in list(bpy.context.scene.objects):
        if o.type in ('CAMERA', 'LIGHT'):
            bpy.data.objects.remove(o)


def put(name, x, y, z=0.0, rot=0.0, sx=1.0, s=1.0):
    """Place a copy at WORLD (x, y) (y grows south), height z."""
    o = SRC[name].copy()
    bpy.context.scene.collection.objects.link(o)
    o.location = (x, -y, z)
    o.rotation_euler = (0, 0, rot)
    o.scale = (sx * s, s, s)
    LIVE.append(o)
    return o


def plane(x0, y0, x1, y1, z, color, name='floor'):
    bm = bmesh.new()
    vs = [bm.verts.new((x0, -y0, z)), bm.verts.new((x1, -y0, z)), bm.verts.new((x1, -y1, z)), bm.verts.new((x0, -y1, z))]
    f = bm.faces.new(vs)
    f.normal_update()
    if f.normal.z < 0:
        bmesh.ops.reverse_faces(bm, faces=[f])
    o = C.mesh_obj(name, bm, [C.mat('pv_' + color, color, 1.0)])
    C.paint(o, lambda co, n, p: (1, 1, 1))
    LIVE.append(o)
    return o


def toon():
    for o in bpy.context.scene.objects:
        if o.type != 'MESH':
            continue
        for sl in o.material_slots:
            m = sl.material
            if m and not m.name.startswith('toon_'):
                b = m.node_tree.nodes['Principled BSDF']
                if b.inputs['Emission Strength'].default_value > 0:
                    sl.material = C.toon_material(m, emit=W.PAL[m.name][0] if m.name in W.PAL else '#ffd878')
                elif m.name.startswith('pv_') or m.name in ('reed', 'lily'):
                    sl.material = C.toon_material(m, steps=((0.0, 0.85),))
                else:
                    sl.material = C.toon_material(m)


def render(path, target, dist, lens=50, pitch=52, res=(1800, 1000), sky='#bcd9e6'):
    toon()
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'Standard'
    try:
        sc.eevee.taa_render_samples = 16
    except Exception:
        pass
    sc.render.use_freestyle = True
    sc.render.line_thickness_mode = 'ABSOLUTE'
    sc.render.line_thickness = 1.1
    fs = sc.view_layers[0].freestyle_settings
    ls = fs.linesets[0] if fs.linesets else fs.linesets.new('lines')
    ls.select_silhouette = True
    ls.select_border = True
    ls.select_crease = True
    ls.select_external_contour = True
    if ls.linestyle is None:
        ls.linestyle = bpy.data.linestyles.new('ink')
    ls.linestyle.color = hex_rgb('#3a2c22')[:3]
    ls.linestyle.alpha = 0.7
    ls.linestyle.thickness = 1.1
    C.look_dev_world(sky, strength=0.5)
    ld = bpy.data.lights.new('sun', 'SUN')
    ld.energy = 3.4
    ld.color = hex_rgb('#ffe9bf')[:3]
    ld.angle = math.radians(6)
    sun = bpy.data.objects.new('sun', ld)
    sc.collection.objects.link(sun)
    sun.rotation_euler = Vector((0.55, 0.5, -0.75)).to_track_quat('-Z', 'Y').to_euler()      # from the upper left, front
    cd = bpy.data.cameras.new('cam')
    cd.lens = lens
    cd.clip_end = 5000
    cam = bpy.data.objects.new('cam', cd)
    sc.collection.objects.link(cam)
    p = math.radians(pitch)
    off = Vector((0, -math.cos(p) * dist, math.sin(p) * dist))
    cam.location = Vector(target) + off
    cam.rotation_euler = (-off).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('RENDERED', path)


def sheet(name, rows, gap=6.0, rowgap=16.0, floor='#9fbf68', res=(1800, 1000), hero=True):
    """rows: lists of object names (or (name, extra names...) tuples drawn at the same spot)."""
    clear()
    y = 0.0
    wmax = 0.0
    for row in rows:
        depth = 0.0
        hmax = 0.0
        x = 12.0 if hero else 0.0
        for item in row:
            names = item if isinstance(item, tuple) else (item,)
            st = W.stats(SRC[names[0]])
            w = st['x'][1] - st['x'][0]
            depth = max(depth, st['y'][1] - st['y'][0])
            hmax = max(hmax, st['z'][1])
            L = 22.0 if 'banner' in names[0] else 24.0 if 'tower' in names[0] else 26.0 if 'gate' in names[0] else 40.0
            for n in names:
                if n.startswith('wall_stub'):
                    put(n, x - st['x'][0] + (-L / 2 if n.endswith('_l') else L / 2), y + (st['y'][1] + st['y'][0]) / 2)
                else:
                    put(n, x - st['x'][0], y + (st['y'][1] + st['y'][0]) / 2)
            x += w + gap
        if hero:
            put('hero', 4.0, y + depth / 2 - 1)
        wmax = max(wmax, x)
        y -= depth + rowgap + hmax * 0.75
        row_depth = depth
    plane(-400, -900, 900, 900, -0.02, floor)
    cx = wmax / 2
    cy = (y + row_depth) / 2 + 6
    span = max(wmax * 1.08, abs(y) * 1.7 * res[0] / res[1] * 0.62)
    dist = span / 2 / math.tan(math.atan(18 / 50))
    render(os.path.join(OUTDIR, name + '.png'), (cx, -cy, 6), dist, res=res)


def st(base, withstub=True):
    out = [base] + [base + '__stage%d' % i for i in (1, 2, 3)]
    out.append((base + '__stage4', 'wall_stub_l', 'wall_stub_r') if withstub else base + '__stage4')
    return out


# ------------------------------------------------------------------------------------------------ the level, staged

SECTIONS = [  # (kind, x0, x1) from layoutWall() in the-endgame-is-me/js/levels/wall.js
    ('c', 0, 39), ('c', 39, 79), ('c', 79, 118), ('c', 118, 158), ('T', 158, 182), ('c', 182, 220), ('c', 220, 257),
    ('c', 257, 295), ('p', 295, 333), ('c', 333, 370), ('c', 370, 408), ('T', 408, 432), ('c', 432, 469),
    ('c', 469, 506), ('c', 506, 544), ('c', 544, 581), ('c', 581, 618), ('T', 618, 642), ('c', 642, 679),
    ('c', 679, 716), ('c', 716, 752), ('c', 752, 789), ('c', 789, 826), ('B', 826, 848), ('G', 848, 874),
    ('B', 874, 896), ('c', 896, 939), ('c', 939, 982), ('c', 982, 1025), ('c', 1025, 1068), ('T', 1068, 1092),
    ('c', 1092, 1134), ('c', 1134, 1176), ('c', 1176, 1218), ('c', 1218, 1260), ('T', 1260, 1284)]
BASE = {'c': 'wl_curtain', 'p': 'wl_curtain_postern', 'T': 'wl_tower', 'B': 'wl_tower_banner', 'G': 'wl_gate'}
NOM = {'c': 40.0, 'p': 40.0, 'T': 24.0, 'B': 22.0, 'G': 26.0}


def road_y(x):
    return 128 + math.sin(x * math.tau / 1284 * 2) * 7 + math.sin(x * math.tau / 1284 * 6 + 1) * 2


def scene(name, camx, stages, boss_at=None, res=(1920, 1080)):
    clear()
    R = random.Random(5)
    x0, x1 = camx - 150, camx + 470
    plane(x0, -260, x1, 42, 0.0, '#a39679', 'city')
    plane(x0, 42, x1, 72, -1.2, '#4f8fa8', 'water')
    plane(x0, 72, x1, 300, 0.0, '#8fb35c', 'bank')
    for xx in range(int(x0), int(x1), 8):
        plane(xx, road_y(xx) - 6, xx + 8, road_y(xx + 8) + 6, 0.05, '#b9a888', 'road')
    for i, (kd, a, b) in enumerate(SECTIONS):
        if b < x0 or a > x1:
            continue
        s = stages.get(i + 1, 0)
        nm = BASE[kd] + ('__stage%d' % s if s else '')
        put(nm, (a + b) / 2, 21, sx=(b - a) / NOM[kd])
        if s == 4:
            if stages.get(i, 0) != 4:
                put('wall_stub_l', a, 21)
            if stages.get(i + 2, 0) != 4:
                put('wall_stub_r', b, 21)
        elif kd in 'TB':
            cy = W.YF + NOM[kd] / 2 - W.TOW_PROUD
            put('ballista', (a + b) / 2, 21 - cy, z=W.TOW_FLOOR, rot=-math.pi / 2 + R.uniform(-0.5, 0.5))
    # the town outside
    kinds = ['wl_cottage', 'wl_house', 'wl_barn', 'wl_watch']
    spots = []
    for i in range(60):
        x, y = R.uniform(x0 + 10, x1 - 10), R.uniform(86, 118)
        if abs(y - road_y(x)) < 15 or abs(x - 861) < 18 or abs(x - 300) < 14:
            continue
        if any((x - px) ** 2 + (y - py) ** 2 < 25 ** 2 for px, py in spots):
            continue
        spots.append((x, y))
        kr = R.random()
        kd = kinds[0] if kr < 0.34 else kinds[1] if kr < 0.72 else kinds[2] if kr < 0.86 else kinds[3]
        v = R.randrange(4) + 1
        down = kd in ('wl_cottage', 'wl_barn') and R.random() < 0.2
        put('%s_%d%s' % (kd, v, '__down' if down else ''), round(x), round(y))
    for i in range(8):
        x = R.uniform(x0 + 20, x1 - 20)
        y = R.uniform(140, 143)
        if any((x - px) ** 2 < 34 ** 2 for px, py in spots if py > 130):
            continue
        spots.append((x, y))
        put('%s_%d' % (R.choice(kinds[:2]), R.randrange(4) + 1), round(x), round(y))
    for i in range(7):
        x = R.uniform(x0 + 20, x1 - 20)
        y = road_y(x) + R.choice((-10, 10))
        if R.random() < 0.5:
            put('wl_cart_%d%s' % (R.randrange(2) + 1, '__down' if R.random() < 0.3 else ''), x, y, rot=R.uniform(-0.4, 0.4))
        else:
            put('wl_stall_%d%s' % (R.randrange(3) + 1, '__down' if R.random() < 0.3 else ''), x, y)
    put('wl_stall_1', 861 - 17, 96)
    put('wl_stall_2', 861 + 18, 112)
    put('drawbridge_landing', 861, 77)
    put('chain_post', 847, 72)
    put('chain_post', 874, 72)
    for dx, dy in ((-8, 49), (7, 50), (-9, 61), (8, 62), (2, 56)):
        put('bridge_pile_%d' % (1 + (dx > 6)), 300 + dx, dy, z=-1.0)
    for x, y in ((278, 96), (314, 104), (330, 90)):
        put('wl_timber_%d' % R.randrange(1, 4), x, y)
    for x, y in ((588, 88), (600, 86), (612, 90), (594, 98), (608, 100)):
        put('wl_block_%d' % R.randrange(1, 4), x, y)
    for i in range(10):
        put('wl_stones_%d' % R.randrange(1, 4), R.uniform(x0, x1), R.uniform(80, 120))
    for xx in range(int(x0), int(x1), 6):
        if R.random() < 0.16:
            put('reeds_%d' % R.randrange(1, 3), xx + 3, 70.5, z=-1.0, rot=R.uniform(0, 6))
        if R.random() < 0.03:
            put('lily_pad', xx, R.uniform(54, 68), z=-1.1, rot=R.uniform(0, 6))
        if R.random() < 0.06:
            put('moat_fill_%d' % R.randrange(1, 5), (xx // 6) * 6 + 3, 69, z=-1.2)
    # a causeway of filled cells
    for cx in (camx - 9, camx - 3, camx + 3):
        for cy in (45, 51, 57, 63, 69):
            if not boss_at or cy > 50:
                put('moat_fill_%d' % R.randrange(1, 5), cx, cy, z=-1.2)
    # the city inside
    xx = x0
    while xx < x1:
        for row, yy in enumerate((16, -4, -26, -50)):
            if abs(xx - 860) < 26 and row in (1, 2):
                continue
            put('city_house_%d' % R.randrange(1, 4), xx + R.uniform(-2, 2) + row * 7, yy + R.uniform(-3, 3),
                s=R.uniform(0.95, 1.2))
        xx += R.uniform(16, 21)
    put('city_keep', 860, -18)
    for sx in range(90, 1300, 190):
        put('city_spire', sx, -12)
    # heroes, the boss
    for i in range(6):
        put('hero', camx + R.uniform(-90, 90), R.uniform(84, 150))
    if boss_at:
        put('boss', boss_at[0], boss_at[1], rot=boss_at[2])
    # the game camera: target = centre of the 320 x 180 window, fitted to its width
    dist = 172 / math.tan(math.atan(18 / 40))
    render(os.path.join(OUTDIR, name + '.png'), (camx + 160, -90, 0), dist, lens=40, res=res)


def main():
    os.makedirs(OUTDIR, exist_ok=True)
    setup()
    if 'curtain' in WHICH:
        sheet('wall_curtain', [st('wl_curtain'), st('wl_curtain_postern')])
    if 'tower' in WHICH:
        sheet('wall_tower', [st('wl_tower') + ['ballista', 'ballista_bolt'], st('wl_tower_banner')])
    if 'gate' in WHICH:
        sheet('wall_gate', [st('wl_gate')])
    if 'buildings' in WHICH:
        sheet('buildings', [
            ['wl_cottage_%d' % i for i in (1, 2, 3, 4)] + ['wl_cottage_%d__down' % i for i in (1, 2, 3, 4)],
            ['wl_house_%d' % i for i in (1, 2, 3, 4)] + ['wl_watch_%d' % i for i in (1, 2, 3, 4)],
            ['wl_barn_%d' % i for i in (1, 2, 3, 4)] + ['wl_barn_%d__down' % i for i in (1, 2)],
        ], gap=5.0, rowgap=8.0)
    if 'small' in WHICH:
        sheet('small', [
            ['wl_cart_1', 'wl_cart_2', 'wl_cart_1__down', 'wl_cart_2__down', 'wl_stall_1', 'wl_stall_2', 'wl_stall_3',
             'wl_stall_1__down', 'wl_stall_2__down', 'wl_stall_3__down'],
            ['wl_stones_1', 'wl_stones_2', 'wl_stones_3', 'wl_timber_1', 'wl_timber_2', 'wl_timber_3', 'wl_block_1',
             'wl_block_2', 'wl_block_3', 'moat_fill_1', 'moat_fill_2', 'moat_fill_3', 'moat_fill_4'],
            ['bridge_pile_1', 'bridge_pile_2', 'reeds_1', 'reeds_2', 'lily_pad', 'wall_ivy_1', 'wall_ivy_2', 'chain_post', 'drawbridge_landing',
             'ballista', 'ballista_bolt'],
        ], gap=3.0, rowgap=5.0)
    if 'city' in WHICH:
        sheet('city', [['city_house_1', 'city_house_2', 'city_house_3', 'city_spire', 'city_keep', 'wl_tower',
                        'wl_house_1']])
    if 'scene' in WHICH:
        scene('scene_gate', 700, {21: 1, 22: 4, 23: 3, 27: 2, 28: 4, 26: 3}, boss_at=(770, 52, math.pi / 2))
    if 'scene2' in WHICH:
        scene('scene_bridge', 150, {5: 4, 6: 2, 8: 1, 9: 2, 10: 4, 11: 4, 12: 3}, boss_at=(300, 100, 0))


if __name__ == '__main__':
    main()
