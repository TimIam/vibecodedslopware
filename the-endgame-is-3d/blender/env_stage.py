# Preview renders for the Clearing's assets (not used by the game).
#
#   blender --background --factory-startup --python the-endgame-is-3d/blender/env_stage.py -- stage  <out.png> [WxH]
#   blender --background --factory-startup --python the-endgame-is-3d/blender/env_stage.py -- lineup <out.png>
#   blender --background --factory-startup --python the-endgame-is-3d/blender/env_stage.py -- props  <out.png>
#
# stage: lays out Level 1 exactly as levels/clearing.js places it (rocks A/B, the henge on leashRing(60, 9), trees on
# leashRing(74, 15) pushed out 4-12 px) on a painted meadow, then renders a 3/4 view with toon shading + outlines.
# Add `save <file.blend>` after the args to keep the staged .blend.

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
from common import fbm, n3, lerp, clamp, smoothstep, hex_rgb  # noqa: E402

A = (92.0, 98.0)
B = (228.0, 98.0)
W, H = 320, 180


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    return a


# ------------------------------------------------------------------------------------------------ look

def setup_render(res=(1600, 900), outline=True, samples=24):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    try:
        sc.eevee.taa_render_samples = samples
    except Exception:
        pass
    try:
        sc.eevee.use_shadows = True
    except Exception:
        pass
    sc.render.film_transparent = False
    if outline:
        try:
            sc.render.use_freestyle = True
            sc.render.line_thickness_mode = 'ABSOLUTE'
            sc.render.line_thickness = 1.3
            vl = sc.view_layers[0]
            vl.use_freestyle = True
            fs = vl.freestyle_settings
            ls = fs.linesets[0] if fs.linesets else fs.linesets.new('lines')
            ls.select_by_visibility = True
            ls.select_by_collection = True
            ls.collection = bpy.data.collections.get('outlined')
            ls.select_silhouette = True
            ls.select_border = True
            ls.select_crease = False
            ls.select_external_contour = True
            st = ls.linestyle or bpy.data.linestyles.new('ink')
            ls.linestyle = st
            st.color = hex_rgb('#24301f')[:3]
            st.alpha = 0.75
            st.thickness = 1.3
        except Exception as e:
            print('freestyle unavailable:', e)


def sun(direction=(0.55, -0.45, -0.7), strength=3.6, color='#ffe9bf', angle=4.0):
    ld = bpy.data.lights.new('sun', 'SUN')
    ld.energy = strength
    ld.color = hex_rgb(color)[:3]
    ld.angle = math.radians(angle)
    ob = bpy.data.objects.new('sun', ld)
    bpy.context.scene.collection.objects.link(ob)
    ob.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler()
    return ob


def camera(target, pitch_deg=55, dist=330, lens=40, yaw_deg=0):
    cd = bpy.data.cameras.new('cam')
    cd.lens = lens
    cd.clip_end = 3000
    ob = bpy.data.objects.new('cam', cd)
    bpy.context.scene.collection.objects.link(ob)
    p = math.radians(pitch_deg)
    yaw = math.radians(yaw_deg)
    off = Vector((math.sin(yaw) * math.cos(p) * dist, -math.cos(yaw) * math.cos(p) * dist, math.sin(p) * dist))
    ob.location = Vector(target) + off
    ob.rotation_euler = (-off).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = ob
    return ob


# ------------------------------------------------------------------------------------------------ the meadow

def seg_dist(px, py):
    """Distance in world px from (px, py) to the A-B path."""
    x = min(max(px, A[0]), B[0])
    return math.hypot(px - x, py - A[1])


def ground(coll, far=False):
    """A painted meadow: field at Z=0, the worn path between the rocks, soft hills rising outside the field."""
    x0, x1, y0, y1 = -120, 440, (-380 if far else -200), 260     # world px
    step = 1.6 if not far else 2.0
    nx, ny = int((x1 - x0) / step), int((y1 - y0) / step)
    bm = bmesh.new()
    verts = []
    for j in range(ny + 1):
        row = []
        for i in range(nx + 1):
            wx, wy = x0 + i * step, y0 + j * step
            out = max(0 - wx, wx - W, 0 - wy, wy - H, 0)
            z = smoothstep(4, 90, out) * (16 + fbm((wx * 0.012, wy * 0.012, 0), 3, 2) * 22)
            if wy > H:   # keep the near side low so it doesn't block the camera
                z *= 0.25
            row.append(bm.verts.new((wx, -wy, z)))
        verts.append(row)
    for j in range(ny):
        for i in range(nx):
            f = bm.faces.new([verts[j][i], verts[j + 1][i], verts[j + 1][i + 1], verts[j][i + 1]])
            f.smooth = True
    ob = C.mesh_obj('ground', bm, [C.mat('ground', '#ffffff', 1.0)], coll)
    greens = [hex_rgb(h)[:3] for h in ('#55863a', '#76a84a', '#9cc75c', '#c6dc7a')]
    dirt = [hex_rgb(h)[:3] for h in ('#b39466', '#c9ad7c', '#dcc69a')]
    trample = hex_rgb('#b9cf7a')[:3]
    forest = hex_rgb('#3d5e3a')[:3]

    def ramp(v):
        k = clamp(v) * 3
        i = min(2, int(k))
        t = smoothstep(0, 1, k - i)
        return [lerp(greens[i][c], greens[i + 1][c], t) for c in range(3)]

    def fn(co, n, poly):
        wx, wy = co.x, -co.y
        # broad soft washes + brushy strokes stretched sideways (painted, not noisy)
        v = 0.55 + fbm((wx / 70, wy / 55, 0), 3, 5) * 0.55 + fbm((wx / 22, wy / 9, 1), 2, 6) * 0.22             + fbm((wx / 6, wy / 2.5, 2), 1, 14) * 0.08
        v += smoothstep(0, 40, co.z) * 0.08
        col = ramp(v)
        # darker, cooler under the forest edge
        out = max(0 - wx, wx - W, 0 - wy, wy - H, 0)
        edge = max(smoothstep(30, 0, min(wx, W - wx, wy)), smoothstep(-5, 30, out))
        if wy > H:
            edge *= 0.3
        col = [lerp(col[c], forest[c], 0.45 * edge) for c in range(3)]
        d = seg_dist(wx, wy)
        w = 5.2 + (fbm((wx / 6, wy / 6, 2), 2, 7) * 0.5 + 0.5) * 2.6
        if d < w + 6:
            # a pale trampled verge, then the dirt
            tv = 1 - smoothstep(w, w + 6, d)
            col = [lerp(col[c], trample[c], 0.45 * tv) for c in range(3)]
            ew = w + fbm((wx / 4, wy / 4, 4), 2, 9) * 3.0
            m = 1 - smoothstep(ew - 1.0, ew + 0.8, d)
            nn = fbm((wx / 5, wy / 2.5, 3), 2, 8) * 0.5 + 0.5
            dc = [lerp(dirt[0][c], dirt[2][c], smoothstep(0.25, 0.8, nn)) for c in range(3)]
            col = [lerp(col[c], dc[c], m) for c in range(3)]
        # cloud shadows sliding over the meadow (baked for the still)
        cs = smoothstep(0.2, 0.3, fbm((wx / 95 + 3, wy / 70, 9), 3, 10))
        col = [c * (1 - 0.3 * cs) * (0.92, 0.98, 1.15)[k2] ** cs for k2, c in enumerate(col)]
        return tuple(col)
    C.paint(ob, fn)
    return ob


def clouds():
    """Big soft cumulus far off in the sky (only seen by the low hero camera)."""
    rng = random.Random(77)
    m = C.mat('cloud', '#ffffff', 1.0)
    for k in range(6):
        cx, cy, cz = rng.uniform(-300, 600), rng.uniform(-1300, -900), rng.uniform(140, 260)
        balls = []
        for i in range(14):
            a = rng.random() * math.tau
            d = rng.uniform(0, 60)
            balls.append(((cx + math.cos(a) * d * 1.6, -(cy) + math.sin(a) * d * 0.4, cz + rng.uniform(0, 30) * (1 - d / 70)),
                          rng.uniform(22, 38)))
        ob = E.blob_mesh('cloud%d' % k, balls, res=6, thresh=0.6, stiff=2.0, target_tris=3000)
        for v in ob.data.vertices:
            v.co.z = max(v.co.z, cz - 12)
        ob.data.materials.append(m)
        C.paint(ob, lambda co, n, p: (1, 1, 1))
        ob.visible_shadow = False


def place(src, coll, x, y, rot=0.0, s=1.0, z=None):
    ob = bpy.data.objects.new(src.name + '_i', src.data)
    coll.objects.link(ob)
    ob.location = C.world_to_blender(x, y, 0 if z is None else z)
    ob.rotation_euler = (0, 0, rot)
    ob.scale = (s, s, s)
    return ob


def ground_z(x, y):
    out = max(0 - x, x - W, 0 - y, y - H, 0)
    z = smoothstep(4, 90, out) * (16 + fbm((x * 0.012, y * 0.012, 0), 3, 2) * 22)
    if y > H:
        z *= 0.25
    return z


def stage(out_png, res, save=None, full_ring=True, hero=False):
    C.reset_scene()
    lib = C.collection('assets')
    env = {o.name: o for o in E.build_env(lib)}
    lib.hide_render = True
    lib.hide_viewport = True
    outlined = C.collection('outlined')
    cover = C.collection('cover')
    ground(cover, far=hero)
    hsh = C.hash2
    rng = random.Random(1234)

    # the rocks
    place(env['rockA'], outlined, *A, rot=0.3)
    place(env['rockB'], outlined, *B, rot=-0.2)

    # the henge: leashRing(m, 60, 9); every 4th from index 2 a cairn, index%4==0 tall, else short
    ring = C.leash_ring(A, B, 60, 9)
    for i, (px, py, nx, ny) in enumerate(ring):
        x, y = C.js_round(px), C.js_round(py)
        if x < 3 or x > 316 or (not full_ring and (y < 40 or y > 160)) or y < 3 or y > 177:
            continue
        face = math.atan2(ny, nx)
        jit = (hsh(i, 5) - 0.5) * 0.5
        if i % 4 == 2:
            place(env['cairn'], outlined, x, y, rot=hsh(i, 7) * 6.28, s=0.95 + hsh(i, 8) * 0.15)
        else:
            src = env['stone_tall'] if i % 4 == 0 else env['stone_short']
            # broad face toward the path (stones stand along the outline), small random twist + size
            place(src, outlined, x, y, rot=-face + math.pi / 2 + jit, s=0.9 + hsh(i, 9) * 0.2)

    # trees just outside: leashRing(m, 74, 15) pushed out 4 + hash(k, 9) * 8; k%3 ? pine : oak
    k = 0
    trees = []
    for (px, py, nx, ny) in C.leash_ring(A, B, 74, 15):
        out = 4 + hsh(k, 9) * 8
        x, y = px + nx * out, py + ny * out
        k += 1
        if x < 6 or x > 314 or y < 46 or y > 156:
            continue
        kind = 'pine' if k % 3 else 'oak'
        v = (k * 7) % 3 + 1
        trees.append((x, y))
        place(env['%s_%d' % (kind, v)], outlined, x, y, rot=hsh(k, 3) * 6.28, s=0.85 + hsh(k, 4) * 0.3)

    # a forest round the field (the 2D game frames the clearing with a ring of canopies at the screen edge)
    def free(x, y, gap):
        return all(math.hypot(x - a, y - b) > gap for a, b in trees)
    for t in range(1500 if hero else 900):
        x = rng.uniform(-110, 430)
        y = rng.uniform(-370 if hero else -190, 250)
        inside = -10 < x < W + 10 and -10 < y < H + 6
        edge = (x < 26 or x > W - 26 or y < 22 or y > H - 22)
        if inside and not edge:
            continue
        if seg_dist(x, y) < 92 or not free(x, y, 11):
            continue
        if y > H + 4 and y < 250:
            # near side: keep it low so the camera sees in: bushes and the odd small oak
            if rng.random() < 0.7:
                place(env['bush_%d' % rng.randint(1, 3)], outlined, x, y, rng.random() * 6.28, 1.2 + rng.random(),
                      z=ground_z(x, y))
            continue
        trees.append((x, y))
        kind = 'pine' if rng.random() < 0.62 else 'oak'
        place(env['%s_%d' % (kind, rng.randint(1, 3))], outlined, x, y, rng.random() * 6.28, 0.85 + rng.random() * 0.35,
              z=ground_z(x, y) - 0.3)

    # bushes hugging the tree line, a few inside the leash
    for t in range(140):
        a = rng.random() * math.tau
        x, y = rng.uniform(0, W), rng.uniform(0, H)
        d = seg_dist(x, y)
        if d < 64 or d > 100 or not free(x, y, 5):
            continue
        place(env['bush_%d' % rng.randint(1, 3)], outlined, x, y, rng.random() * 6.28, 0.9 + rng.random() * 0.6,
              z=ground_z(x, y))

    # grass tufts everywhere but the path and the rocks
    for t in range(4200):
        x, y = rng.uniform(-40, W + 40), rng.uniform(-30, H + 50)
        d = seg_dist(x, y)
        if d < 3.0 + rng.random() * 5:
            continue
        if math.hypot(x - A[0], y - A[1]) < 6 or math.hypot(x - B[0], y - B[1]) < 6:
            continue
        place(env['grass_tuft_%d' % rng.randint(1, 3)], cover, x, y, rng.random() * 6.28, 1.0 + rng.random() * 0.9,
              z=ground_z(x, y))

    # wildflowers in drifts (clumped by noise), white / pale yellow / soft pink
    n = 0
    for t in range(6000):
        if n > 420:
            break
        x, y = rng.uniform(0, W), rng.uniform(0, H + 20)
        if seg_dist(x, y) < 9:
            continue
        drift = fbm((x / 40, y / 40, 4), 2, 12)
        if drift < 0.12 + rng.random() * 0.25:
            continue
        kind = 1 + int(clamp(fbm((x / 60, y / 60, 5), 2, 13) * 1.5 + 1.5, 0, 2.99))
        place(env['flowers_%d' % kind], cover, x, y, rng.random() * 6.28, 0.9 + rng.random() * 0.5, z=ground_z(x, y))
        n += 1

    for o in cover.objects:
        if o.name.startswith(('grass_tuft', 'flowers')):
            o.visible_shadow = False
    # toon look on everything placed
    C.toonify([o for o in bpy.context.scene.objects if o.type == 'MESH'])
    C.look_dev_world('#9ec9e2', strength=0.45)
    sun()
    setup_render(res)
    if hero:
        clouds()
        camera((150, -88, 4), pitch_deg=30, dist=190, lens=30, yaw_deg=-18)
    else:
        camera((160, -96, 0), pitch_deg=55, dist=365, lens=40)
    bpy.context.scene.render.filepath = out_png
    if save:
        bpy.ops.wm.save_as_mainfile(filepath=save)
    bpy.ops.render.render(write_still=True)
    print('RENDERED', out_png)


def lineup(out_png, which='env'):
    C.reset_scene()
    outlined = C.collection('outlined')
    objs = E.build_env(outlined) if which == 'env' else E.build_props(outlined)
    # a row, spaced by width
    x = 0
    gap = 3 if which == 'env' else 1.4
    rows = [[]]
    maxw = 150 if which == 'env' else 24
    for o in objs:
        w = C.dims(o)[0]
        if x + w > maxw:
            rows.append([])
            x = 0
        rows[-1].append((o, x + w / 2))
        x += w + gap
    y = 0
    for r in rows:
        depth = max(C.dims(o)[1] for o, _ in r)
        for o, cx in r:
            o.location = (cx, -y, 0)
        y += depth + gap * 3
    gb = bmesh.new()
    bmesh.ops.create_grid(gb, x_segments=2, y_segments=2, size=1000)
    g = C.mesh_obj('floor', gb, [C.mat('floor', '#a7c957', 1.0)])
    C.paint(g, lambda co, n, p: (1, 1, 1))
    C.toonify([o for o in bpy.context.scene.objects if o.type == 'MESH'])
    C.look_dev_world('#9ec9e2', strength=0.45)
    sun()
    setup_render((1800, 1100), outline=True)
    cx = maxw / 2
    cy = -y / 2 + gap
    if which == 'env':
        camera((cx, cy, 4), pitch_deg=38, dist=230, lens=40)
    else:
        camera((cx, cy, 0.5), pitch_deg=45, dist=38, lens=40)
    bpy.context.scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    print('RENDERED', out_png)


def closeup(out_png, names, dist=60, pitch=25, target_z=8):
    """A few env assets side by side at eye-ish level, for checking shapes."""
    C.reset_scene()
    outlined = C.collection('outlined')
    lib = {o.name: o for o in E.build_env(outlined)}
    x = 0
    keep = []
    for nm in names:
        o = lib[nm]
        w = C.dims(o)[0]
        o.location = (x + w / 2, 0, 0)
        x += w + 2
        keep.append(o)
    for o in list(lib.values()):
        if o not in keep:
            bpy.data.objects.remove(o)
    gb = bmesh.new()
    bmesh.ops.create_grid(gb, x_segments=2, y_segments=2, size=1000)
    g = C.mesh_obj('floor', gb, [C.mat('floor', '#a7c957', 1.0)])
    C.paint(g, lambda co, n, p: (1, 1, 1))
    C.toonify([o for o in bpy.context.scene.objects if o.type == 'MESH'])
    C.look_dev_world('#9ec9e2', strength=0.45)
    sun()
    setup_render((1600, 900))
    camera((x / 2, 0, target_z), pitch_deg=pitch, dist=dist, lens=40)
    bpy.context.scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    print('RENDERED', out_png)


if __name__ == '__main__':
    a = args()
    mode = a[0] if a else 'stage'
    out = os.path.abspath(a[1] if len(a) > 1 else os.path.join(C.ROOT, 'stage.png'))
    save = a[a.index('save') + 1] if 'save' in a else None
    if mode == 'stage':
        res = tuple(int(v) for v in a[2].split('x')) if len(a) > 2 and 'x' in a[2] else (1600, 900)
        stage(out, res, save)
    elif mode == 'hero':
        res = tuple(int(v) for v in a[2].split('x')) if len(a) > 2 and 'x' in a[2] else (1600, 900)
        stage(out, res, save, hero=True)
    elif mode == 'lineup':
        lineup(out, 'env')
    elif mode == 'props':
        lineup(out, 'props')
    elif mode == 'closeup':
        closeup(out, a[2].split(','), dist=float(a[3]) if len(a) > 3 else 60, target_z=float(a[4]) if len(a) > 4 else 8)
