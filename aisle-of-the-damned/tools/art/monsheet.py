"""Contact sheet of finished GLBs, seen from the game camera (ortho, 44 degrees down, quarter view).

  blender -b --factory-startup --python tools/art/monsheet.py -- --out docs/art/monsters-sheet.png [--match mon_,boss_]
      [--names a,b,c] [--cell 400] [--cols 8] [--clip attack --t 0.45] [--front]
      [--t 0.2,0.5,0.9]      one cell per time (a strip through a clip)
      [--az 0,90,180]        one cell per camera azimuth in degrees round the model, from the game view
                             (0 = the game's quarter view, 45 = from its left side, 135 = from behind, -45 = front)
      [--zoom 1.6]           tighter framing (close-ups)
      [--elev 8]             camera elevation in degrees instead of the game's 44: a low side view shows whether
                             feet and corpses touch the floor (the ground gets a lighter colour to read against)
      [--src dir]            read the GLBs from another folder (a before/after pair)
      [--tag text]           prefix every label (before / after)
      [--fixed]              frame every cell on the clip's first frame instead of the pose shown, so a model that
                             leaves the floor (or sinks) is seen to move against the frame and its shadow

Imports each GLB exactly as the game gets it (vertex colours, skin, clips), so it checks the export too.
"""
import bpy, os, sys, math, glob
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SRC = os.path.join(ROOT, "assets", "blockout")
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def opt(k, d=None):
    return argv[argv.index('--' + k) + 1] if '--' + k in argv else d


out = os.path.abspath(opt('out', os.path.join(ROOT, 'docs', 'art', 'monsters-sheet.png')))
cell = int(opt('cell', 400)); cols = int(opt('cols', 8))
clip = opt('clip'); tfracs = [float(x) for x in str(opt('t', 0.5)).split(',')]; tfrac = tfracs[0]
azs = [float(x) for x in str(opt('az', 0)).split(',')]; zoom = float(opt('zoom', 1))
elev = float(opt('elev', 0)); tag = opt('tag', ''); fixed = '--fixed' in argv
src = opt('src', SRC)
if opt('names'):
    files = [os.path.join(src, n + '.glb') for n in opt('names').split(',')]
else:
    pats = opt('match', 'mon_,boss_').split(',')
    files = sorted(f for f in glob.glob(os.path.join(src, '*.glb')) if any(os.path.basename(f).startswith(p) for p in pats))
front = '--front' in argv
import tempfile
tmp = os.path.join(tempfile.gettempdir(), 'aotd_sheet_%d' % os.getpid())
os.makedirs(tmp, exist_ok=True)


def render_one(path, idx, tfrac=tfrac, az=0.0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=path)
    name = os.path.basename(path)[:-4]
    goto = None
    if clip:
        for o in sc.objects:
            if o.type != 'ARMATURE':
                continue
            act = next((a for a in bpy.data.actions if a.name.lower().startswith(clip)), None)
            if act:
                o.animation_data_create()
                for tr in list(o.animation_data.nla_tracks):
                    tr.mute = True
                o.animation_data.action = act
                try:
                    o.animation_data.action_slot = act.slots[0]
                except Exception:
                    pass
                a, b = act.frame_range
                sc.frame_set(int(round(a)) if fixed else int(round(a + (b - a) * tfrac)))
                goto = int(round(a + (b - a) * tfrac))
    dg = bpy.context.evaluated_depsgraph_get()
    mn = Vector((1e9,) * 3); mx = Vector((-1e9,) * 3); tris = 0
    for o in list(sc.objects):
        if o.type == 'MESH' and not o.find_armature() and not o.parent:
            bpy.data.objects.remove(o)          # the importer's bone-shape icosphere
    dg = bpy.context.evaluated_depsgraph_get()
    for o in sc.objects:
        if o.type != 'MESH':
            continue
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        me.calc_loop_triangles(); tris += len(me.loop_triangles)
        for v in me.vertices:
            w = ev.matrix_world @ v.co
            for i in range(3):
                mn[i] = min(mn[i], w[i]); mx[i] = max(mx[i], w[i])
        ev.to_mesh_clear()
    ctr = (mn + mx) / 2
    size = max((mx - mn).length * 0.78, 0.5)
    if clip and fixed and goto is not None:
        sc.frame_set(goto)
    # ground
    bpy.ops.mesh.primitive_circle_add(vertices=48, radius=size * 3, fill_type='NGON', location=(0, 0, -0.002))
    g = bpy.context.active_object
    gm = bpy.data.materials.new("ground"); gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.2, 0.26, 0.2, 1) if elev else (0.085, 0.13, 0.075, 1)
    gm.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1
    g.data.materials.append(gm)
    # camera like the game: direction (1, 1.35, 1) in three = (1, -1, 1.35) here
    d = Vector((0.0, -1.0, 0.75)).normalized() if front else Vector((1.0, -1.0, 1.35)).normalized()
    if elev:
        d = Vector((math.cos(math.radians(elev)) * 0.7071, -math.cos(math.radians(elev)) * 0.7071, math.sin(math.radians(elev))))
    if az:
        from mathutils import Matrix
        d = Matrix.Rotation(math.radians(az), 3, 'Z') @ d
    cam = bpy.data.cameras.new("cam"); cam.type = 'ORTHO'; cam.ortho_scale = size * 1.12 / zoom
    co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co)
    tgt = ctr + Vector((0, 0, size * 0.04))
    co.location = tgt + d * 60
    co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    cam.clip_end = 300
    sc.camera = co
    sun = bpy.data.lights.new("sun", 'SUN'); sun.energy = 2.6; sun.angle = math.radians(6)
    so = bpy.data.objects.new("sun", sun); sc.collection.objects.link(so)
    so.rotation_euler = (Vector((20, -10, 40)).normalized()).to_track_quat('Z', 'Y').to_euler()
    w = bpy.data.worlds.new("w"); w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.75, 0.72, 0.68, 1)
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.75
    sc.world = w
    # label
    fc = bpy.data.curves.new("t", 'FONT'); fc.body = (tag + " " if tag else "") + ("%s  %dt  %.1fm" % (name, tris, mx.z) if len(tfracs) * len(azs) == 1 else "%s %s%s" % (name, ("%s@%.2f " % (clip, tfrac)) if clip else "", ("az%d" % az) if len(azs) > 1 else "")); fc.size = cam.ortho_scale * 0.05; fc.align_x = 'CENTER'
    fo = bpy.data.objects.new("t", fc); sc.collection.objects.link(fo)
    fo.parent = co; fo.location = (0, -cam.ortho_scale * 0.47, -2)
    tm = bpy.data.materials.new("txt"); tm.use_nodes = True
    b = tm.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (0, 0, 0, 1); b.inputs["Emission Color"].default_value = (1, 1, 1, 1); b.inputs["Emission Strength"].default_value = 1.5
    fc.materials.append(tm)
    for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
        try:
            sc.render.engine = eng; break
        except Exception:
            pass
    try:
        sc.eevee.taa_render_samples = 24
        sc.eevee.use_shadows = True
    except Exception:
        pass
    sc.view_settings.view_transform = 'Standard'
    sc.render.resolution_x = cell; sc.render.resolution_y = cell
    sc.render.film_transparent = False
    fp = os.path.join(tmp, "c%03d.png" % idx)
    sc.render.filepath = fp
    bpy.ops.render.render(write_still=True)
    return fp


cells = []
for f in files:
    if os.path.exists(f):
        for tf in tfracs:
            for a in azs:
                cells.append(render_one(f, len(cells), tf, a))
rows = (len(cells) + cols - 1) // cols
cols = min(cols, len(cells))
sheet = np.zeros((rows * cell, cols * cell, 4), dtype=np.float32); sheet[..., 3] = 1
for i, fp in enumerate(cells):
    im = bpy.data.images.load(fp)
    px = np.array(im.pixels[:], dtype=np.float32).reshape(cell, cell, 4)
    r = rows - 1 - i // cols; c = i % cols
    sheet[r * cell:(r + 1) * cell, c * cell:(c + 1) * cell] = px
    bpy.data.images.remove(im)
img = bpy.data.images.new("sheet", cols * cell, rows * cell, alpha=False)
img.pixels.foreach_set(sheet.ravel())
os.makedirs(os.path.dirname(out), exist_ok=True)
img.filepath_raw = out; img.file_format = 'PNG'; img.save()
print("SHEET", out, cols * cell, rows * cell, len(cells))
