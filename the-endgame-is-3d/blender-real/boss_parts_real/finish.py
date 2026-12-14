# Finishing the real-look boss: real materials by role name, the fur shell parameters as a UV map, vertex colours
# (corner bytes, clamped), ambient occlusion, look-dev previews.

import colorsys
import math
import os
import random

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import common_real as CR
from .coat import FUR_LEN

# role -> colour in the real look. Roles not listed keep the toon colour, toned down to something found outdoors.
PALETTE = {
    'fur': '#c48f55', 'fur_spot': '#c48f55',        # the light end of the coat; COLOR_0 shades it down
    'skin': '#8a6a56', 'nose': '#4a3b38', 'horn': '#dccba0', 'claw': '#c9bc9e', 'tooth': '#d9cfb2',
    'eye': '#d49a32', 'sclera': '#d8cfbb', 'pupil': '#1c1613', 'glint': '#fff6e0', 'mouth': '#8f3f3a',
    'tongue': '#b56a66', 'moss': '#5d7a38', 'leaf': '#86a548',
    'beak': '#96907e', 'beak_yellow': '#c7a03a', 'muzzle': '#c59a98', 'leather': '#4a3526', 'spike': '#cdc2a4',
    'metal': '#b09a6c', 'frill': '#b3603f', 'frill_stripe': '#6c2f20', 'plate': '#7f8a8c', 'plate_light': '#aab2ac',
    'shell': '#66703a', 'shell_seam': '#3b4224', 'cap': '#a53d2e', 'cap_dot': '#d8d2c2', 'stem': '#cdc4ac',
    'wing': '#5c4962', 'wing_bone': '#34283a', 'club': '#8b7c66', 'sting': '#a5443b', 'tail_tip': '#d8d2c4',
    'hoof': '#3b342f', 'talon': '#b7a268', 'tentacle': '#7b5c86',
}
FURRED = {'fur', 'fur_spot', 'tail_tip'}            # these grow shell fur in the engine (material property fur_len)
EMIT = {'glint': ('#fff6e0', 0.3)}


def naturalise(hexcol):
    h = hexcol.lstrip('#')
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    hh, s, v = colorsys.rgb_to_hsv(r, g, b)
    s *= 0.72
    v = min(0.84, max(0.16, v * 0.92))
    r, g, b = colorsys.hsv_to_rgb(hh, s, v)
    return '#%02x%02x%02x' % (round(r * 255), round(g * 255), round(b * 255))


def real_material(name, toon_hex=None):
    hx = PALETTE.get(name) or naturalise(toon_hex or '#808080')
    props = {'fur_len': FUR_LEN} if name in FURRED else {}
    em = EMIT.get(name)
    return CR.mat(name, hx, emit=em[0] if em else None, emit_strength=em[1] if em else 0.0, **props)


# ------------------------------------------------------------------------------------------------ colours, fur UVs

def finish_object(ob, lo=0.33):
    """POINT float colours -> the corner byte attribute the exporter and common_real expect; the `furp` vertex
    attribute -> a UV map (u = fur length share, v = hang) on meshes that wear fur."""
    me = ob.data
    src = me.attributes['Color']
    cols = [tuple(d.color) for d in src.data]
    furp = me.attributes.get('furp')
    fp = [tuple(d.vector) for d in furp.data] if furp else None
    me.color_attributes.remove(me.color_attributes['Color'])
    if me.attributes.get('furp'):
        me.attributes.remove(me.attributes['furp'])
    ca = CR.ensure_color(ob, 'Color')
    for li, loop in enumerate(me.loops):
        c = cols[loop.vertex_index]
        ca.data[li].color = (min(1.0, c[0]), min(1.0, c[1]), min(1.0, c[2]), 1.0)
    furry = any(s.material and s.material.name in FURRED for s in ob.material_slots)
    if furry and fp:
        uv = me.uv_layers.new(name='UVMap')
        for li, loop in enumerate(me.loops):
            f = fp[loop.vertex_index]
            # (the exporter writes glTF v = 1 - Blender v: the engine reads the hang from glTF v)
            uv.data[li].uv = (max(0.0, min(1.0, f[0])), 1.0 - max(0.0, min(1.0, f[1])))
    return furry


def clamp_colors(ob, lo=0.34):
    """Nothing darker than lo (in its brightest channel): the spec keeps vertex colours in 0.35..1."""
    ca = ob.data.color_attributes['Color']
    for d in ca.data:
        c = d.color
        m = max(c[0], c[1], c[2])
        if m < lo:
            k = lo / max(m, 1e-4)
            d.color = (min(1, c[0] * k), min(1, c[1] * k), min(1, c[2] * k), 1.0)


def ao_part(ob, occluders, samples=20, dist=4.0, strength=0.42, floor_z=0.0, bias=0.03, seed=7):
    """common_real.bake_ao for one part against other meshes that are not darkened themselves."""
    rnd = random.Random(seed)
    verts, tris = [], []
    for o in [ob] + list(occluders):
        me = o.data
        me.calc_loop_triangles()
        base = len(verts)
        mw = o.matrix_world
        verts.extend(mw @ v.co for v in me.vertices)
        tris.extend((base + t.vertices[0], base + t.vertices[1], base + t.vertices[2]) for t in me.loop_triangles)
    bvh = BVHTree.FromPolygons(verts, tris)
    dirs = []
    while len(dirs) < samples:
        v = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(0.05, 1)))
        if 0.05 < v.length <= 1:
            dirs.append(v.normalized())
    me = ob.data
    mw = ob.matrix_world
    occ = []
    Z = Vector((0, 0, 1))
    for v in me.vertices:
        p = mw @ v.co
        n = v.normal
        q = n.rotation_difference(Z).inverted() if n.length else None
        hit = 0.0
        for d in dirs:
            r = (q @ d) if q else d
            h = bvh.ray_cast(p + n * bias, r, dist)
            if h[0] is not None:
                hit += 1.0 - (h[3] / dist) * 0.6
            elif floor_z is not None and r.z < -1e-3:
                t = (floor_z - p.z) / r.z
                if 0 < t < dist:
                    hit += 1.0 - (t / dist) * 0.6
        occ.append(1.0 - strength * hit / len(dirs))
    ca = CR.ensure_color(ob, 'Color')
    for li, loop in enumerate(me.loops):
        k = occ[loop.vertex_index]
        o = ca.data[li].color
        ca.data[li].color = (o[0] * k, o[1] * k, o[2] * k, 1.0)


# the Long neck is stored folded (every vertex pulled back by its head weight: docs/boss-rig.md 1.2), so rays cast in
# the rest pose would shade it with its own folds: its shading is painted by the part itself
NO_AO = {'neck_3_long'}


def bake(objects, default_names, relief=(), log=print):
    """relief: (mesh name, point, radius) where the occlusion is mostly taken back (the tusks' rest places on the
    upper lip, which they leave when the jaw opens)."""
    default = [objects[n] for n in default_names if n in objects]
    before = {}
    for name, p, r in relief:
        if name in objects and name not in before:
            before[name] = [tuple(d.color) for d in objects[name].data.color_attributes['Color'].data]
    CR.bake_ao(default, samples=24, dist=4.0, strength=0.42, floor_z=0.0, bias=0.03)
    for name, p, r in relief:
        if name not in before:
            continue
        me = objects[name].data
        ca = me.color_attributes['Color']
        p = Vector(p)
        for li, loop in enumerate(me.loops):
            d = (me.vertices[loop.vertex_index].co - p).length
            if d < r:
                k = 0.8 * (1 - (d / r) ** 2)
                a, b = ca.data[li].color, before[name][li]
                ca.data[li].color = (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, 1.0)
    core = objects['core']
    legs = objects.get('legs_0_four')
    for name, ob in objects.items():
        if name in default_names or name in NO_AO:
            continue
        occ = [core]
        if legs is not None and not name.startswith(('legs_', 'limbs_3')):
            occ.append(legs)
        ao_part(ob, occ)
    for ob in objects.values():
        clamp_colors(ob)


# ------------------------------------------------------------------------------------------------ previews

SLOT_NAMES = ('head', 'horns', 'neck', 'back', 'tail', 'limbs', 'legs')


def show_look(objects, look):
    """Hides and shows the part meshes as the engine does for a look (dict slot -> index)."""
    import re
    rx = re.compile(r'^(head|horns|neck|back|tail|limbs|legs)_(\d+)_[a-z0-9]+(?:__legs(\d+))?$')
    hide_legs = False
    for name, ob in objects.items():
        m = rx.match(name)
        vis = True
        if m:
            vis = int(m.group(2)) == look.get(m.group(1), 0)
            if vis and m.group(3) is not None:
                vis = int(m.group(3)) == look.get('legs', 0)
            if vis and ob.get('hide_legs'):
                hide_legs = True
        ob.hide_render = not vis
        ob.hide_viewport = not vis
    if hide_legs:
        for name, ob in objects.items():
            if name.startswith('legs_'):
                ob.hide_render = ob.hide_viewport = True


def set_pose(arm, clip=None, t=0.0, fps=30):
    ad = arm.animation_data
    for tr in ad.nla_tracks:
        tr.mute = True
    if clip is None:
        ad.action = None
        for pb in arm.pose.bones:
            pb.rotation_quaternion = (1, 0, 0, 0)
            pb.location = (0, 0, 0)
            pb.scale = (1, 1, 1)
    else:
        act = bpy.data.actions[clip]
        ad.action = act
        try:
            if getattr(ad, 'action_slot', None) is None and act.slots:
                ad.action_slot = act.slots[0]
        except Exception:
            pass
        bpy.context.scene.frame_set(round(t * fps))
    bpy.context.view_layer.update()


def long_neck(arm, on, offset):
    """The engine's Long-neck move (docs/boss-rig.md 1.2), for previews: only call with no action bound."""
    pb = arm.pose.bones['head']
    rest = arm.data.bones['head'].matrix_local.to_quaternion()
    pb.location = rest.inverted() @ Vector(offset) if on else (0, 0, 0)


def sheet(path, tiles, cols):
    """Pastes equally sized PNG files into one contact sheet."""
    ims = []
    for p in tiles:
        im = bpy.data.images.load(p)
        w, h = im.size
        a = np.empty(w * h * 4, np.float32)
        im.pixels.foreach_get(a)
        ims.append(a.reshape(h, w, 4))
        bpy.data.images.remove(im)
    h, w = ims[0].shape[:2]
    rows = math.ceil(len(ims) / cols)
    out = np.zeros((rows * h, cols * w, 4), np.float32)
    out[..., 3] = 1
    for i, a in enumerate(ims):
        r, c = divmod(i, cols)
        y0 = (rows - 1 - r) * h
        out[y0:y0 + h, c * w:(c + 1) * w] = a
    im = bpy.data.images.new('sheet', cols * w, rows * h, alpha=False)
    im.pixels.foreach_set(out.ravel())
    im.filepath_raw = path
    im.file_format = 'PNG'
    sc = bpy.context.scene
    vt = sc.view_settings.view_transform
    sc.view_settings.view_transform = 'Standard'
    im.save()
    sc.view_settings.view_transform = vt
    bpy.data.images.remove(im)
    for p in tiles:
        try:
            os.remove(p)
        except OSError:
            pass
