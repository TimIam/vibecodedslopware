# Preview renders for the castle's assets (not used by the game).
#
#   blender --background --factory-startup --python the-endgame-is-3d/blender/env_castle_stage.py -- <mode> <out.png> ...
#
#   sheet <png> <prefix,prefix,...> [cols] [pitch] [gap]   objects whose names start with a prefix, in a grid, with a
#                                                          6.5-tall hero dummy, at the game's 52 degree camera
#   stage <png> <camY> [damaged] [pitch]                   the whole castle laid out as castle.js builds it, seen
#                                                          through the game camera with the 2D window's top at camY
#
# The stage re-implements castle.js `edges()` so the block parts (merlons, broken sides) are placed the way the level
# module must place them: it is the reference for the edge-mask mapping in assets/README-castle.md.

import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402
import env_castle as K  # noqa: E402
from common import hex_rgb  # noqa: E402

X0, Y0, CC, COLS, ROWS = 40, 64, 10, 24, 28
KEEP = dict(c0=6, c1=17, r0=4, r1=11)
TOWERS = [(-1, -1, 3, 'cone'), (22, -1, 3, 'cone'), (-1, 26, 3, 'cone'), (22, 26, 3, 'cone'), (-1, 12, 3, 'flat'),
          (22, 12, 3, 'flat'), (10, -1, 4, 'flat40'), (8, 26, 3, 'banner'), (13, 26, 3, 'banner'), (10, 6, 4, 'donjon')]


def args():
    return sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def setup_render(res=(1800, 1100), samples=16):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    try:
        sc.eevee.taa_render_samples = samples
        sc.eevee.use_shadows = True
    except Exception:
        pass


def sun(direction=(0.55, -0.45, -0.7), strength=3.6, color='#ffe9bf', angle=4.0):
    ld = bpy.data.lights.new('sun', 'SUN')
    ld.energy = strength
    ld.color = hex_rgb(color)[:3]
    ld.angle = math.radians(angle)
    ob = bpy.data.objects.new('sun', ld)
    bpy.context.scene.collection.objects.link(ob)
    ob.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler()
    return ob


def camera(target, pitch_deg=52, dist=330, lens=40):
    cd = bpy.data.cameras.new('cam')
    cd.lens = lens
    cd.clip_start = 5
    cd.clip_end = 6000
    ob = bpy.data.objects.new('cam', cd)
    bpy.context.scene.collection.objects.link(ob)
    p = math.radians(pitch_deg)
    off = Vector((0, -math.cos(p) * dist, math.sin(p) * dist))
    ob.location = Vector(target) + off
    ob.rotation_euler = (-off).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = ob
    return ob


def quad(name, x0, y0, x1, y1, z, col, coll=None):
    """A flat world-space rectangle (y south)."""
    bm = bmesh.new()
    vs = [bm.verts.new((x0, -y0, z)), bm.verts.new((x0, -y1, z)), bm.verts.new((x1, -y1, z)), bm.verts.new((x1, -y0, z))]
    bm.faces.new(vs)
    ob = C.mesh_obj(name, bm, [C.mat('pv_' + name, col, 1.0)], coll)
    C.paint(ob, lambda co, n, p: (1, 1, 1))
    return ob


def dummy(coll=None):
    """A hero-sized stand-in, 6.5 tall."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=1.5, radius2=1.1, depth=4.2,
                          matrix=Matrix.Translation((0, 0, 2.1)))
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.5, matrix=Matrix.Translation((0, 0, 5.0)))
    ob = C.mesh_obj('dummy', bm, [C.mat('pv_dummy', '#e2486a', 1.0)], coll)
    C.smooth(ob)
    C.paint(ob, lambda co, n, p: (1, 1, 1))
    return ob


def inst(src, x, y, rot=0.0, z=0.0, s=1.0, coll=None):
    ob = src.copy()
    (coll or bpy.context.scene.collection).objects.link(ob)
    ob.location = (x, -y, z)
    ob.rotation_euler = (0, 0, rot)
    ob.scale = (s, s, s)
    return ob


def finish(out_png, res=(1800, 1100)):
    C.toonify([o for o in bpy.context.scene.objects if o.type == 'MESH'])
    for m in bpy.data.materials:        # cull back faces, as the engine does: a wrongly wound face shows as a hole
        m.use_backface_culling = True
    C.look_dev_world('#9ec9e2', strength=0.5)
    sun()
    setup_render(res)
    bpy.context.scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    print('RENDERED', out_png)


# ------------------------------------------------------------------------------------------------ sheets

def sheet(out_png, prefixes, cols=6, pitch=52, gap=4.0):
    C.reset_scene()
    objs = K.build(only=prefixes)
    K.report()
    # exact order: by prefix, then build order
    objs = [o for p in prefixes for o in objs if o.name.startswith(p) and not any(o.name.startswith(q) for q in prefixes[:prefixes.index(p)])]
    rows = [objs[i:i + cols] for i in range(0, len(objs), cols)]
    y = 0.0
    maxx = 0.0
    hero = dummy()
    hero.hide_render = True
    for r in rows:
        depth = max(K.bounds(o)[3] - K.bounds(o)[2] for o in r)
        y += depth / 2
        x = 0.0
        for o in r:
            b = K.bounds(o)
            w = b[1] - b[0]
            o.location = (x - b[0], -y - (b[2] + b[3]) / 2, 0 if b[4] > -0.5 else -b[4])
            x += w + gap
            h = hero.copy()
            bpy.context.scene.collection.objects.link(h)
            h.hide_render = False
            h.location = (x - gap / 2, -y - depth / 2 - 1, 0)
        maxx = max(maxx, x)
        y += depth / 2 + gap * 1.6 + max(K.bounds(o)[5] for o in r) * 0.8
    g = quad('floor', -400, -400, 800, 800, -0.02, '#93b55c')
    span = max(maxx, y * 1.45)
    camera((maxx / 2 - gap / 2, -y / 2 + gap * 0.8, 3), pitch_deg=pitch, dist=max(1.18 * maxx, 1.5 * y + 40), lens=40)
    finish(out_png)


# ------------------------------------------------------------------------------------------------ the castle, staged

def layout(damaged=False):
    """cells: (c, r) -> dict(kind, id); returns (cells, orig, props)."""
    cells, props = {}, []

    def put(kind, c, r, n, **kw):
        p = dict(kind=kind, gc=c, gr=r, gn=n, x=X0 + c * CC + n * 5, y=Y0 + r * CC + n * 5, w=n * 10, up=True, stage=0, **kw)
        p['seed'] = int(C.hash2(c * 7 + 3, r * 13 + 5) * 1000)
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
            h = C.hash2(p['gc'] * 31 + 7, p['gr'] * 17 + 1)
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


SIDE_ROT = (math.pi, math.pi / 2, 0.0, -math.pi / 2)        # N, E, S, W for a part authored on the south side


def stage(out_png, cam_y=272, damaged=False, pitch=52):
    C.reset_scene()
    src = C.collection('src')
    objs = {o.name: o for o in K.build(src)}
    for o in objs.values():
        o.hide_render = True
    made = []

    def P(name, x, y, rot=0.0, z=0.0, s=1.0):
        o = inst(objs[name], x, y, rot, z, s)
        o.hide_render = False
        made.append(o)
        return o

    st = ('', '__stage1', '__stage2')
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
            P('%s_%d%s' % (k, p['seed'] % 4 + 1, st[p['stage']]), x, y)
            for side, m in enumerate(edges(cells, p)):
                if m == 1:
                    P('%s_merlons%s' % (k, '__stage2' if p['stage'] == 2 else ''), x, y, SIDE_ROT[side])
                elif m == 2 and side != 0:
                    P('%s_broken_%d' % (k, ((p['gc'] * 3 + p['gr'] * 5) % 8) % K.ROOMS + 1), x, y, SIDE_ROT[side])
        elif k == 'castle_gate':
            P('castle_gate' + st[p['stage']], x, y)
        elif k == 'castle_tower':
            if p['look'] == 'donjon':
                P('castle_tower_donjon', x, y, 0, K.BASE_TOP)
            else:
                P('castle_tower_%s%s' % (p['look'], st[p['stage']]), x, y)
                if p['look'] == 'banner':
                    P('castle_banner', x, y)
                if p['look'] != 'cone':
                    P('castle_ballista', x, y - 2, math.pi / 2 * -1, K.TOWER40_H if p['look'] == 'flat40' else K.TOWER_H)
        elif k == 'castle_base':
            P('castle_base_plinth', x, y)
            for i in range(16):
                P('castle_base_%s_%d' % ('debris' if i in cuts else 'wedge', i), x, y)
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
    # heroes for scale: the king's post and a garrison block at the gate
    hero = dummy()
    hero.hide_render = True
    for x, y in [(160, 190)] + [(152 + i * 6, 356 + j * 5) for i in range(3) for j in range(2)] + [(100, 300), (220, 240), (162, 410)]:
        h = inst(hero, x, y)
        h.hide_render = False
    # the ground
    quad('grass', -200, -260, 520, 660, -0.05, '#7fae5a')
    quad('yard', 40, 64, 280, 344, 0.0, '#8a8472')
    quad('road', 140, 399, 183, 560, 0.0, '#7a735f')
    quad('moat', -200, 378, 520, 396, -1.2, '#3f7890')
    camera((160, -(cam_y + 90), 0), pitch_deg=pitch, dist=400, lens=40)
    finish(out_png, (1600, 900))


def main():
    a = args()
    mode = a[0] if a else 'sheet'
    if mode == 'sheet':
        sheet(a[1], a[2].split(','), int(a[3]) if len(a) > 3 else 6, float(a[4]) if len(a) > 4 else 52,
              float(a[5]) if len(a) > 5 else 4.0)
    elif mode == 'stage':
        stage(a[1], float(a[2]) if len(a) > 2 else 272, len(a) > 3 and a[3] == 'damaged', float(a[4]) if len(a) > 4 else 52)


if __name__ == '__main__':
    main()
