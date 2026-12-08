# Preview renders for the Low Wood and the fen (not used by the game). Everything is built in-process from
# env.py / env_forest.py / env_fen.py / critters_fen.py and shown at the game's 3/4 camera (52 degrees down) with a
# 6.5-tall hero-sized dummy for scale.
#
#   blender --background --factory-startup --python the-endgame-is-3d/blender/env_forest_stage.py -- <mode> <out.png>
#
#   forest_lineup   every env_forest object in rows
#   forest_states   pine / oak / bush: standing (env.glb + the 4th variant) | down 1 | down 2 | burnt
#   forest_scene    a 320 x 180 piece of the wood at game framing: standing, knocked down, burnt, dressing, border
#   fen_lineup      every env_fen object in rows, with the steer and the Minotaur
#   fen_scene       a piece of marsh at game framing: water, banks, pads, reeds, craters, steers, the Minotaur

import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402
import env as E  # noqa: E402
import env_stage as S  # noqa: E402
from common import fbm, lerp, clamp, hex_rgb  # noqa: E402

TAU = math.pi * 2
PITCH = 52


def dummy(coll):
    """A hero-sized stand-in: 6.5 tall, 3 wide."""
    bm = bmesh.new()
    E.tube(bm, [(0, 0, 0), (0, 0, 2.2), (0, 0, 4.0)], [1.2, 1.4, 1.0], segs=10, mi=0, cap_top=True)
    E.ico(bm, 2, 1.45, (0, 0, 5.05), mi=1)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = C.mesh_obj('dummy', bm, [C.mat('dummy_cloth', '#3f6fb5'), C.mat('dummy_skin', '#f0c8a0')], coll)
    C.smooth(ob)
    C.paint(ob, lambda co, n, p: C.grey(0.8 + 0.2 * clamp(n.z * 0.5 + 0.5)))
    return ob


def floor(color, fn=None, size=1200, seg=2):
    gb = bmesh.new()
    bmesh.ops.create_grid(gb, x_segments=seg, y_segments=seg, size=size)
    g = C.mesh_obj('floor', gb, [C.mat('floor', color, 1.0)])
    C.paint(g, fn or (lambda co, n, p: (1, 1, 1)))
    g.visible_shadow = False
    return g


def rows_layout(rows, gap=3.0, rowgap=6.0):
    """rows: lists of objects; returns (width, depth). Objects keep their own origin (so stump-origin models show
    where the rules' point is); spacing uses their bounds."""
    y = 0.0
    wmax = 0.0
    for r in rows:
        x = 0.0
        ymin = min(min(v.co.y for v in o.data.vertices) for o in r)
        ymax = max(max(v.co.y for v in o.data.vertices) for o in r)
        for o in r:
            xs = [v.co.x for v in o.data.vertices]
            o.location = (x - min(xs), -y - ymax, 0)
            x += max(xs) - min(xs) + gap
        wmax = max(wmax, x)
        y += ymax - ymin + rowgap
    return wmax, y


def shoot(out, center, width, res=(1800, 1000), sky='#9ec9e2', sun_strength=3.4, world=0.45, lens=40):
    C.toonify([o for o in bpy.context.scene.objects if o.type == 'MESH'])
    C.look_dev_world(sky, strength=world)
    S.sun(strength=sun_strength)
    S.setup_render(res, outline=True)
    dist = width / 2 / (18.0 / lens) * 1.04
    S.camera(center, pitch_deg=PITCH, dist=dist, lens=lens)
    bpy.context.scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print('RENDERED', out)


def copy(src, coll, x, y, rot=0.0, s=1.0):
    return S.place(src, coll, x, y, rot, s)


# ------------------------------------------------------------------------------------------------ forest

def forest_lineup(out):
    import env_forest as F
    C.reset_scene()
    col = C.collection('outlined')
    lib = {o.name: o for o in F.build(col)}
    d = dummy(col)
    d2 = bpy.data.objects.new('dummy2', d.data)
    col.objects.link(d2)
    n = lambda *names: [lib[k] for k in names]
    rows = [
        [d] + n('pine_4', 'oak_4', 'bush_4', 'pine_far_1', 'pine_far_2', 'oak_far_1', 'oak_far_2'),
        [d2] + n('pine_1__down', 'pine_2__down', 'oak_1__down', 'oak_2__down', 'bush_1__down', 'bush_2__down',
                 'pine__burnt', 'oak__burnt', 'bush__burnt'),
        n('fern_1', 'fern_2', 'fern_3', 'mushrooms_1', 'mushrooms_2', 'log_mossy', 'stump_mossy', 'root_1', 'root_2',
          'litter_1', 'litter_2'),
    ]
    w, dep = rows_layout(rows, gap=3.5, rowgap=7)
    floor('#4a6234')
    shoot(out, (w / 2, -dep / 2 + 6, 3), w * 1.04, sky='#8fb7a0')


def forest_states(out):
    import env_forest as F
    C.reset_scene()
    col = C.collection('outlined')
    lib = {o.name: o for o in E.build_env(col)}
    lib.update({o.name: o for o in F.build(col)})
    keep = []
    rows = []
    for kind in ('pine', 'oak', 'bush'):
        d = bpy.data.objects.new('dm' + kind, None)
        dm = dummy(col)
        r = [dm, lib[kind + '_1'], lib[kind + '_4'], lib[kind + '_1__down'], lib[kind + '_2__down'], lib[kind + '__burnt']]
        rows.append(r)
        keep += r
    for o in list(lib.values()):
        if o not in keep:
            bpy.data.objects.remove(o)
    w, dep = rows_layout(rows, gap=5, rowgap=8)
    floor('#4a6234')
    shoot(out, (w / 2, -dep / 2 + 8, 3), w * 1.08, sky='#8fb7a0')


FLOOR = ['#22301b', '#2a3a20', '#334526', '#3e5230']


def forest_floor_paint(co, n, p):
    """The 2D floor's four greens in broad soft washes, lifted a little (the 3D light adds its own shadow), and the
    two deer trails from forest.js."""
    x, y = co.x, -co.y
    v = clamp(0.5 + fbm(Vector((x / 26, y / 26, 0)), 2, 1.0) * 0.9 + fbm(Vector((x / 8, y / 8, 3)), 2, 2.0) * 0.4)
    a = hex_rgb(FLOOR[0])
    b = hex_rgb(FLOOR[3])
    c = [lerp(a[i], b[i], v) * 2.3 for i in range(3)]
    for k in (0, 1):
        cy = 60 + k * 60 + math.sin(x / 70 + k * 2.1) * 18 + math.sin(x / 23) * 4
        t = clamp(1 - abs(y - cy) / 3.5) * (0.6 + 0.4 * fbm(Vector((x / 5, y / 5, 9)), 2, 4.0))
        tr = hex_rgb('#5a4a32')
        c = [lerp(c[i], tr[i] * 2.0, clamp(t)) for i in range(3)]
    return tuple(c)


def forest_scene(out):
    import env_forest as F
    C.reset_scene()
    col = C.collection('outlined')
    plain = C.collection('plain')
    lib = {o.name: o for o in E.build_env(plain)}
    lib.update({o.name: o for o in F.build(plain)})
    for o in lib.values():
        o.location = (0, 0, -500)
    rng = random.Random(7)
    X0 = 400                                    # a window in the middle of the strip
    pts = []
    for _ in range(4000):
        x, y = X0 - 70 + rng.random() * 460, 22 + rng.random() * 136
        if all((x - a) ** 2 + (y - b) ** 2 > 13 * 13 for a, b, _ in pts) and (x - X0 - 160) ** 2 + (y - 98) ** 2 > 26 * 26:
            pts.append((x, y, 'pine' if rng.random() < 0.6 else 'oak'))
        if len(pts) >= 60:
            break
    bushes = []
    for _ in range(2000):
        x, y = X0 - 70 + rng.random() * 460, 22 + rng.random() * 136
        if all((x - a) ** 2 + (y - b) ** 2 > 7 * 7 for a, b, _ in pts + bushes):
            bushes.append((x, y, 'bush'))
        if len(bushes) >= 34:
            break
    seed = 0
    for x, y, kind in pts + bushes:
        seed += 1
        # the boss has been through the middle: a swathe of knocked-down trees, a burnt patch to the right
        mid = abs(y - 98 - math.sin(x / 40) * 14) < 26 and x < X0 + 210
        burn = (x - X0 - 250) ** 2 + (y - 80) ** 2 < 34 * 34
        if burn:
            copy(lib[kind + '__burnt'], col, x, y, rng.random() * TAU)
        elif mid:
            fall = rng.uniform(-0.7, 0.7)
            copy(lib['%s_%d__down' % (kind, seed % 2 + 1)], col, x, y, -fall)
        else:
            v = seed % 4 + 1
            s = (0.72 if kind != 'bush' else 1.3) + rng.random() * 0.14
            copy(lib['%s_%d' % (kind, v)], col, x, y, rng.random() * TAU, s)
    # border wood beyond the arena (y < 16, y > 160): cheap trees, taller at the back, only bushes and ferns in front
    for row in range(4):
        y = 8 - row * 13
        x = X0 - 90 + rng.random() * 8
        while x < X0 + 410:
            nm = rng.choice(('pine_far_1', 'pine_far_2', 'pine_far_1', 'oak_far_1', 'oak_far_2'))
            copy(lib[nm], col, x, y + rng.uniform(-4, 4), rng.random() * TAU, 0.9 + rng.random() * 0.25)
            x += 11 + rng.random() * 7
    for i in range(60):
        x, y = X0 - 60 + rng.random() * 440, 164 + rng.random() * 26
        copy(lib[rng.choice(('fern_1', 'fern_2', 'fern_3', 'bush_1', 'fern_3', 'mushrooms_1', 'root_1'))], col, x, y, rng.random() * TAU, 1 + rng.random() * 0.6)
    for i in range(110):
        x, y = X0 - 60 + rng.random() * 440, 20 + rng.random() * 140
        nm = rng.choice(('fern_1', 'fern_2', 'litter_1', 'litter_2', 'litter_1', 'mushrooms_2', 'root_2', 'fern_3'))
        copy(lib[nm], col, x, y, rng.random() * TAU, 1 + rng.random() * 0.4)
    copy(lib['log_mossy'], col, X0 + 60, 150, 0.4)
    copy(lib['stump_mossy'], col, X0 + 250, 140, 1.0)
    # the boss-sized blob and a party for scale
    bm = bmesh.new()
    E.ico(bm, 3, 1.0, (0, 0, 7), (13, 8, 7.5), 0)
    bb = C.mesh_obj('bossblob', bm, [C.mat('fur', '#8a6a4a')], col)
    C.smooth(bb)
    C.paint(bb, lambda co, n, p: C.grey(0.75 + 0.25 * clamp(n.z * 0.5 + 0.5)))
    bb.location = C.world_to_blender(X0 + 160, 98)
    d = dummy(col)
    d.location = C.world_to_blender(X0 + 120, 112)
    for i, (dx, dy) in enumerate(((-8, 6), (-14, -4), (30, 30), (-70, 20), (90, -30))):
        o = bpy.data.objects.new('d%d' % i, d.data)
        col.objects.link(o)
        o.location = C.world_to_blender(X0 + 120 + dx, 112 + dy)
    floor('#ffffff', forest_floor_paint, size=420, seg=180).location = (X0 + 160, -90, 0)
    shoot(out, (X0 + 160, -96, 0), 330, res=(1920, 1080), sky='#3d5e4a', sun_strength=2.6, world=0.5)


# ------------------------------------------------------------------------------------------------ fen

def fen_build(col, critters=True):
    import env_fen as N
    lib = {o.name: o for o in N.build(col)}
    crit = {}
    if critters:
        import critters_fen as K
        crit = K.build_static(col)          # name -> posed, baked mesh objects for stills
    return lib, crit


def fen_lineup(out):
    C.reset_scene()
    col = C.collection('outlined')
    lib, crit = fen_build(col)
    d = dummy(col)
    names = sorted(lib)
    rows = [[d] + [lib[k] for k in names if not k.startswith(('fen_', 'crater'))],
            [lib[k] for k in names if k.startswith(('fen_', 'crater'))],
            [crit[k] for k in ('steer_walk', 'steer_dance', 'mino_idle', 'mino_swing') if k in crit]]
    rows = [r for r in rows if r]
    for k, o in crit.items():
        if o not in rows[-1]:
            bpy.data.objects.remove(o)
    w, dep = rows_layout(rows, gap=4.0, rowgap=7)
    floor('#3f4f2a')
    shoot(out, (w / 2, -dep / 2 - 2, 3), max(w * 1.1, dep * 2.2), sky='#6f8f8a')


def fen_scene(out):
    C.reset_scene()
    col = C.collection('outlined')
    plain = C.collection('plain')
    lib, crit = fen_build(plain)
    for o in list(lib.values()) + list(crit.values()):
        o.location = (0, 0, -500)
    rng = random.Random(3)

    def wet(x, y):
        return fbm(Vector((x / 46, y / 38, 0.3)), 2, 5.0) + 0.3 * fbm(Vector((x / 14, y / 12, 2)), 2, 6.0) > 0.06 and \
            (x - 160) ** 2 + (y - 98) ** 2 > 26 * 26

    LAND = ['#171d11', '#2f3b1e']
    WATER = ['#12303a', '#224c58']

    def fl(co, n, p):
        x, y = co.x, -co.y
        v = clamp(0.5 + fbm(Vector((x / 20, y / 20, 1)), 2, 1.0))
        a, b = (WATER if wet(x, y) else LAND)
        ca, cb = hex_rgb(a), hex_rgb(b)
        k = 2.6 if not wet(x, y) else 2.0
        return tuple(lerp(ca[i], cb[i], v) * k for i in range(3))
    floor('#ffffff', fl, size=300, seg=200).location = (160, -90, 0)
    for i in range(520):
        x, y = -60 + rng.random() * 440, -40 + rng.random() * 260
        if wet(x, y):
            if rng.random() < 0.5:
                nm = 'lily_pad_flower' if rng.random() < 0.15 else rng.choice(('lily_pad_1', 'lily_pad_2'))
                copy(lib[nm], col, x, y, rng.random() * TAU, 0.9 + rng.random() * 0.3)
        else:
            r = rng.random()
            nm = ('bulrush_%d' % rng.randint(1, 2)) if r < 0.2 else ('reed_%d' % rng.randint(1, 3)) if r < 0.75 else \
                'bog_cotton' if r < 0.88 else 'sedge_tussock' if r < 0.97 else rng.choice(('fen_stump', 'fen_log'))
            copy(lib[nm], col, x, y, rng.random() * TAU, 0.9 + rng.random() * 0.4)
    for i, (x, y, fill) in enumerate(((120, 120, 1.0), (205, 80, 0.4), (190, 130, 0.0))):
        copy(lib['crater_%d' % (i % 2 + 1)], col, x, y, rng.random() * TAU, 1.0)
        if fill:
            copy(lib['crater_pool'], col, x, y, 0, fill)
    bm = bmesh.new()
    E.ico(bm, 3, 1.0, (0, 0, 7), (13, 8, 7.5), 0)
    bb = C.mesh_obj('bossblob', bm, [C.mat('fur', '#8a6a4a')], col)
    C.smooth(bb)
    C.paint(bb, lambda co, n, p: C.grey(0.75 + 0.25 * clamp(n.z * 0.5 + 0.5)))
    bb.location = C.world_to_blender(160, 98)
    d = dummy(col)
    d.location = C.world_to_blender(140, 120)
    if crit:
        ks = list(crit)
        for i, (x, y, rot) in enumerate(((60, 60, -0.4), (80, 130, 0.3), (250, 110, 2.8), (240, 50, 3.6), (150, 30, -1.4),
                                         (100, 90, 0.0), (215, 100, math.pi))):
            nm = 'mino_idle' if i == 6 else 'steer_walk' if i < 5 else 'steer_dance'
            if nm in crit:
                copy(crit[nm], col, x, y, rot)
    shoot(out, (160, -96, 0), 330, res=(1920, 1080), sky='#101820', sun_strength=2.2, world=0.6)


if __name__ == '__main__':
    a = S.args()
    mode = a[0]
    out = os.path.abspath(a[1])
    {'forest_lineup': forest_lineup, 'forest_states': forest_states, 'forest_scene': forest_scene,
     'fen_lineup': fen_lineup, 'fen_scene': fen_scene}[mode](out)
