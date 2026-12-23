# The horse rider, his horse, and the pets (hunter's beast, warlock's voidwalker and imp) for The Endgame is 3D.
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender/riders.py [-- [--preview <dir>] [--only rider,horse,pet,voidwalker,imp]]
#
# Writes the-endgame-is-3d/assets/rider.glb, horse.glb, pet.glb, voidwalker.glb, imp.glb (the names assets3d.js loads).
# With --preview <dir> it also renders turnarounds and key poses (Eevee, toon preview materials) to <dir>.
#
# Every model is built from soft primitives (balls, tapered tubes, boxes), each part rigidly weighted to one bone, then
# joined into one skinned mesh. Poses are written as rotations about the armature's REST axes (+X forward, +Y left,
# +Z up), converted to each bone's local frame, so the numbers below read as: ('y', +30) = pitch forward / swing a
# hanging limb back, ('x', +30) = roll to the left / lift a hanging left limb outward, ('z', +30) = turn left.

import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector, Quaternion, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import eyecap  # noqa: E402
ROOT = os.path.dirname(HERE)
ASSETS = os.path.join(ROOT, 'assets')
FPS = 30

ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(name, default=None):
    return ARGV[ARGV.index(name) + 1] if name in ARGV and ARGV.index(name) + 1 < len(ARGV) else default


PREVIEW = arg('--preview')
ONLY = set((arg('--only') or 'rider,horse,pet,voidwalker,imp').split(','))


# ------------------------------------------------------------------------------------------------ scene + materials

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = FPS


def hex_rgb(h, a=1.0):
    h = h.lstrip('#')
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (lin[0], lin[1], lin[2], a)


def mat(name, color, rough=0.85, metal=0.0, emit=None, strength=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = hex_rgb(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = hex_rgb(emit)
        b.inputs['Emission Strength'].default_value = strength
    m.diffuse_color = hex_rgb(color)
    m['base_hex'] = color
    return m


# ------------------------------------------------------------------------------------------------ parts

class Kit:
    """Collects primitive parts, each with one material and one bone (or a weight function)."""

    def __init__(self, mats):
        self.mats = mats          # role name -> hex or (hex, kw)
        self.parts = []

    def _add(self, bm, m, bone, flat=False, shade=None):
        me = bpy.data.meshes.new('part')
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new('part', me)
        bpy.context.scene.collection.objects.link(ob)
        spec = self.mats[m]
        if isinstance(spec, tuple):
            me.materials.append(mat(m, spec[0], **spec[1]))
        else:
            me.materials.append(mat(m, spec))
        for p in me.polygons:
            p.use_smooth = not flat
        if callable(bone):
            groups = {}
            for v in me.vertices:
                for bn, w in bone(v.co):
                    if bn not in groups:
                        groups[bn] = ob.vertex_groups.new(name=bn)
                    groups[bn].add([v.index], w, 'REPLACE')
        else:
            ob.vertex_groups.new(name=bone).add(list(range(len(me.vertices))), 1.0, 'REPLACE')
        ob['shade'] = shade if shade is not None else 1.0
        self.parts.append(ob)
        return ob

    def ball(self, c, r, m, bone, rot=(0, 0, 0), seg=(12, 8), flat=False, on=None):
        bm = bmesh.new()
        eyecap.unit(bm, seg, on)
        r = (r, r, r) if isinstance(r, (int, float)) else r
        M = Matrix.Translation(c) @ euler(rot) @ Matrix.Diagonal((r[0], r[1], r[2], 1))
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
        return self._add(bm, m, bone, flat)

    def box(self, c, h, m, bone, rot=(0, 0, 0), flat=True, bevel=0.0):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=2.0)
        if bevel:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel / max(min(h), 1e-3), segments=1, affect='EDGES')
        M = Matrix.Translation(c) @ euler(rot) @ Matrix.Diagonal((h[0], h[1], h[2], 1))
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
        return self._add(bm, m, bone, flat)

    def tube(self, p0, p1, r0, r1, m, bone, seg=10, squash=(1, 1), twist=0.0, flat=False, caps=True):
        """A tapered tube from p0 (radius r0) to p1 (radius r1). squash scales the cross-section (side, up-ish)."""
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        L = d.length
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=seg, radius1=r0, radius2=max(r1, 1e-4), depth=L)
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        M = Matrix.Translation((p0 + p1) / 2) @ q.to_matrix().to_4x4() @ Matrix.Rotation(math.radians(twist), 4, 'Z') \
            @ Matrix.Diagonal((squash[0], squash[1], 1, 1))
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
        return self._add(bm, m, bone, flat)

    def cone(self, p0, p1, r0, m, bone, seg=8, squash=(1, 1), flat=False):
        return self.tube(p0, p1, r0, 0.0, m, bone, seg=seg, squash=squash, flat=flat)


def euler(rot):
    rx, ry, rz = (math.radians(a) for a in rot)
    return (Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X'))


def mirror(fn):
    """Call fn(side, s) for left (s=+1) and right (s=-1)."""
    fn('L', 1)
    fn('R', -1)


# ------------------------------------------------------------------------------------------------ armature + skin

def make_armature(name, bones):
    ad = bpy.data.armatures.new(name)
    ao = bpy.data.objects.new(name, ad)
    bpy.context.scene.collection.objects.link(ao)
    vl = bpy.context.view_layer
    vl.objects.active = ao
    ao.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for n, h, t, p in bones:
        eb = ad.edit_bones.new(n)
        eb.head = h
        eb.tail = t
        eb.roll = 0
        if p:
            eb.parent = ad.edit_bones[p]
            eb.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    ad.display_type = 'STICK'
    return ao


def paint_parts(kit, under=0.78, top=1.0):
    """Near-white vertex colour: a soft top-lit gradient per part (lighter on top, warmer below), multiplied with the
    material colour by three.js (COLOR_0) — the painterly 'light from above' the SPEC asks for."""
    for ob in kit.parts:
        me = ob.data
        zs = [v.co.z for v in me.vertices]
        z0, z1 = min(zs), max(zs)
        attr = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        for poly in me.polygons:
            for li in poly.loop_indices:
                v = me.vertices[me.loops[li].vertex_index]
                n = v.normal if poly.use_smooth else poly.normal
                t = 0.5 + 0.5 * n.z                      # 0 facing down, 1 facing up
                k = under + (top - under) * (t ** 0.8)
                attr.data[li].color = (k, k * 0.985, k * 0.96, 1.0)


def skin(name, kit, ao):
    (getattr(kit, 'paint', None) or paint_parts)(kit)
    objs = kit.parts
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    me_ob = objs[0]
    me_ob.name = name + '_mesh'
    me_ob.data.name = name + '_mesh'
    ca = me_ob.data.color_attributes
    ca.active_color = ca['Color']
    ca.render_color_index = ca.find('Color')
    me_ob.parent = ao
    mod = me_ob.modifiers.new('Armature', 'ARMATURE')
    mod.object = ao
    return me_ob


def scale_rig(ao, me_ob, s):
    """Uniformly scale the armature + mesh and bake it in (before any animation is written)."""
    if abs(s - 1) < 1e-6:
        return
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    ao.scale = (s, s, s)
    bpy.context.view_layer.update()
    ao.select_set(True)
    me_ob.select_set(True)
    bpy.context.view_layer.objects.active = ao
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)


def marker(name, ao, bone, at):
    """An empty parented to a bone, axis-aligned at rest (so three.js can parent things to it without rotation)."""
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.3
    bpy.context.scene.collection.objects.link(e)
    e.parent = ao
    e.parent_type = 'BONE'
    e.parent_bone = bone
    bpy.context.view_layer.update()
    e.matrix_world = Matrix.Translation(at)
    return e


# ------------------------------------------------------------------------------------------------ poses + clips

AX = {'x': Vector((1, 0, 0)), 'y': Vector((0, 1, 0)), 'z': Vector((0, 0, 1))}


def R(rots):
    if isinstance(rots, Quaternion):
        return rots
    q = Quaternion()
    for ax, deg in rots:
        q = Quaternion(AX[ax], math.radians(deg)) @ q
    return q


def apply_pose(ao, spec, prev=None):
    """spec: bone -> {'r': [(axis, deg), ...] (rest axes, applied in order), 't': (x, y, z) rest-space offset,
    's': scalar}. Bones not in spec go to rest."""
    for pb in ao.pose.bones:
        s = spec.get(pb.name, {})
        rest = pb.bone.matrix_local.to_quaternion()
        ql = rest.inverted() @ R(s.get('r', [])) @ rest
        if prev is not None and pb.name in prev and prev[pb.name].dot(ql) < 0:
            ql.negate()
        if prev is not None:
            prev[pb.name] = ql.copy()
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = ql
        t = s.get('t', (0, 0, 0))
        pb.location = pb.bone.matrix_local.to_3x3().inverted() @ Vector(t)
        sc = s.get('s', 1.0)
        if isinstance(sc, (int, float)):
            pb.scale = (sc, sc, sc)
        else:
            # world-axis scale -> bone axes (bones here are axis-aligned enough)
            m = pb.bone.matrix_local.to_3x3()
            pb.scale = tuple(sum(abs(m[j][i]) * sc[j] for j in range(3)) for i in range(3))


def channelbag_fcurves(act):
    out = []
    for layer in act.layers:
        for strip in layer.strips:
            for cb in strip.channelbags:
                out.extend(cb.fcurves)
    return out


CLIPS = {}


def clip(ao, name, frames, keys, loop=True):
    """keys: list of (frame, spec) or a function f -> spec sampled every frame. frames = clip length in frames
    (loops: the frame `frames` equals frame 0)."""
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    ao.animation_data_create()
    ao.animation_data.action = act
    if callable(keys):
        keys = [(f, keys(f / frames)) for f in range(0, frames + 1)]
    prev = {}
    for f, spec in keys:
        apply_pose(ao, spec, prev)
        for pb in ao.pose.bones:
            pb.keyframe_insert('rotation_quaternion', frame=f)
            pb.keyframe_insert('location', frame=f)
            pb.keyframe_insert('scale', frame=f)
    for fc in channelbag_fcurves(act):
        if loop:
            fc.modifiers.new('CYCLES')
        for kp in fc.keyframe_points:
            kp.handle_left_type = kp.handle_right_type = 'AUTO_CLAMPED'
        fc.update()
    act.use_frame_range = True
    act.frame_start = 0
    act.frame_end = frames
    act.use_cyclic = loop
    CLIPS.setdefault(ao.name, []).append((name, frames, loop))
    ao.animation_data.action = None
    return act


def rest_pose(ao):
    for pb in ao.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = Quaternion()
        pb.location = (0, 0, 0)
        pb.scale = (1, 1, 1)


def merge(*specs):
    out = {}
    for s in specs:
        for bn, e in s.items():
            cur = out.setdefault(bn, {})
            if 'r' in e:
                cur['r'] = list(cur.get('r', [])) + list(e['r']) if not isinstance(e['r'], Quaternion) else e['r']
            if 't' in e:
                ct = cur.get('t', (0, 0, 0))
                cur['t'] = tuple(ct[i] + e['t'][i] for i in range(3))
            if 's' in e:
                cur['s'] = e['s']
    return out


def S(t, ph=0.0):
    return math.sin((t - ph) * math.tau)


def C(t, ph=0.0):
    return math.cos((t - ph) * math.tau)


def ease(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def seq(t, pts):
    """Piecewise eased interpolation of a number over normalised time: pts = [(t, v), ...]."""
    if t <= pts[0][0]:
        return pts[0][1]
    for (t0, v0), (t1, v1) in zip(pts, pts[1:]):
        if t <= t1:
            return v0 + (v1 - v0) * ease((t - t0) / (t1 - t0) if t1 > t0 else 1)
    return pts[-1][1]


# ------------------------------------------------------------------------------------------------ export

def export(path, objs):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True,
        export_yup=True, export_apply=False, export_materials='EXPORT',
        export_vertex_color='ACTIVE', export_all_vertex_colors=False,
        export_normals=True, export_texcoords=False, export_extras=False,
        export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True,
        export_skins=True, export_def_bones=False, export_leaf_bone=False,
        export_anim_single_armature=True, export_reset_pose_bones=True,
        export_optimize_animation_size=True, export_anim_slide_to_zero=True,
        export_bake_animation=False, export_morph=False)
    print('[riders] wrote', path, os.path.getsize(path), 'bytes')


def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def report(name, ao, me_ob):
    xs = [v.co.x for v in me_ob.data.vertices]
    ys = [v.co.y for v in me_ob.data.vertices]
    zs = [v.co.z for v in me_ob.data.vertices]
    print('[riders] %s: %d tris, %d bones, size x %.2f..%.2f y %.2f..%.2f z %.2f..%.2f, clips %s' % (
        name, tri_count(me_ob), len(ao.data.bones), min(xs), max(xs), min(ys), max(ys), min(zs), max(zs),
        [c[0] for c in CLIPS.get(ao.name, [])]))


# ================================================================================================ THE RIDER
#
# A quiet, lanky wanderer: wide-brimmed felt hat with a teal band, long tan riding coat (the class colour, material
# cloth_main), teal scarf whose tail streams behind him, dark trousers, worn leather boots and gloves, a plain straight
# sword. Big calm dot eyes and level brows. Origin at his feet; in `ride`, `climb` and `attack` the origin is the
# seat / the point where he holds on (see README-riders.md).

RIDER_MATS = {
    'skin': '#f0c29c', 'hair': '#3a2a1e', 'cloth_main': '#d8c39a', 'cloth_trim': '#3f7a6e',
    'cloth_dark': '#5a4a3c', 'leather': '#7a4e2c', 'hat': '#a88458', 'metal': ('#e4ecf2', {'rough': 0.35, 'metal': 0.6}),
    'brass': ('#c8a050', {'rough': 0.4, 'metal': 0.5}), 'eye': '#1d1712',
}

SEAT_DROP = 2.42      # ride pose: how far the root drops so the crotch sits on the origin (= the horse's seat)


def build_rider():
    reset()
    ao = make_armature('rider', [
        ('root', (0, 0, 0), (0, 0, 0.6), None),
        ('hips', (0, 0, 2.45), (0, 0, 3.3), 'root'),
        ('chest', (0, 0, 3.3), (0, 0, 4.5), 'hips'),
        ('head', (0, 0, 4.5), (0, 0, 5.6), 'chest'),
        ('arm_L', (0, 0.8, 4.3), (0, 0.86, 3.2), 'chest'),
        ('forearm_L', (0, 0.86, 3.2), (0, 0.9, 2.2), 'arm_L'),
        ('arm_R', (0, -0.8, 4.3), (0, -0.86, 3.2), 'chest'),
        ('forearm_R', (0, -0.86, 3.2), (0, -0.9, 2.2), 'arm_R'),
        ('leg_L', (0, 0.36, 2.45), (0, 0.38, 1.3), 'hips'),
        ('shin_L', (0, 0.38, 1.3), (0, 0.38, 0.2), 'leg_L'),
        ('leg_R', (0, -0.36, 2.45), (0, -0.38, 1.3), 'hips'),
        ('shin_R', (0, -0.38, 1.3), (0, -0.38, 0.2), 'leg_R'),
        ('scarf', (-0.42, 0, 4.42), (-0.62, 0, 3.4), 'chest'),
    ])
    k = Kit(RIDER_MATS)

    def legs(sd, s):
        k.ball((0.14, 0.38 * s, 0.26), (0.44, 0.27, 0.27), 'leather', 'shin_' + sd, seg=(10, 6))
        k.tube((0, 0.38 * s, 0.35), (0, 0.38 * s, 0.75), 0.26, 0.25, 'leather', 'shin_' + sd, seg=8)   # boot cuff
        k.tube((0, 0.38 * s, 0.7), (0, 0.38 * s, 1.38), 0.21, 0.24, 'cloth_dark', 'shin_' + sd, seg=8)
        k.tube((0, 0.38 * s, 1.25), (0, 0.36 * s, 2.55), 0.26, 0.31, 'cloth_dark', 'leg_' + sd, seg=8)
    mirror(legs)

    # long coat: a flared skirt on the hips, a rounded chest, a belt with a brass buckle
    k.tube((-0.05, 0, 1.5), (0, 0, 3.35), 0.92, 0.64, 'cloth_main', 'hips', seg=12, squash=(1.0, 0.9))
    k.tube((-0.05, 0, 1.44), (-0.05, 0, 1.62), 0.95, 0.93, 'cloth_trim', 'hips', seg=12, squash=(1.0, 0.9))  # hem band
    k.tube((0, 0, 2.92), (0, 0, 3.18), 0.69, 0.68, 'leather', 'hips', seg=12, squash=(1.0, 0.92))
    k.box((0.66, 0, 3.05), (0.06, 0.14, 0.12), 'brass', 'hips')
    k.ball((0, 0, 3.85), (0.66, 0.7, 0.78), 'cloth_main', 'chest', seg=(10, 6))
    for z in (3.45, 3.8, 4.12):
        k.ball((0.62 + (z - 3.45) * -0.12, 0.12, z), 0.07, 'brass', 'chest', seg=(6, 4))    # coat buttons
    # scarf round the neck + its long tail
    k.tube((0, 0, 4.3), (0, 0, 4.72), 0.58, 0.46, 'cloth_trim', 'chest', seg=12)
    k.tube((-0.42, 0, 4.42), (-0.66, 0, 3.15), 0.24, 0.17, 'cloth_trim', 'scarf', seg=6, squash=(0.35, 1.0))
    k.box((-0.67, 0, 3.08), (0.05, 0.19, 0.12), 'cloth_trim', 'scarf')

    # head: a round face, hair swept back, calm dot eyes, level brows, a small nose, a little stubble on the chin
    k.ball((0.05, 0, 5.22), (0.9, 0.88, 0.86), 'skin', 'head', seg=(10, 6))
    k.ball((-0.2, 0, 5.4), (0.86, 0.92, 0.8), 'hair', 'head', seg=(10, 6))
    k.ball((-0.05, 0, 5.62), (0.78, 0.86, 0.5), 'hair', 'head', seg=(10, 5))
    for s in (1, -1):
        k.ball((0.84, 0.31 * s, 5.26), (0.09, 0.1, 0.15), 'eye', 'head', seg=(6, 4))
        k.box((0.84, 0.31 * s, 5.47), (0.05, 0.15, 0.035), 'hair', 'head', rot=(4 * s, 0, 0))
        k.ball((0.3, 0.86 * s, 5.12), (0.1, 0.08, 0.15), 'skin', 'head', seg=(6, 4))       # ears
    k.ball((0.96, 0, 5.1), (0.12, 0.1, 0.11), 'skin', 'head', seg=(6, 4))
    k.ball((0.84, 0, 4.86), (0.12, 0.3, 0.07), 'hair', 'head', rot=(0, 25, 0), seg=(8, 4))   # a small moustache
    # the hat: a wide soft brim, a round crown, a teal band
    k.tube((0.06, 0, 5.76), (0.04, 0, 6.02), 1.4, 0.8, 'hat', 'head', seg=16, squash=(1.0, 0.94))
    k.tube((0.0, 0, 5.9), (-0.04, 0, 6.6), 0.74, 0.56, 'hat', 'head', seg=14)
    k.ball((-0.04, 0, 6.58), (0.56, 0.56, 0.16), 'hat', 'head', seg=(14, 6))
    k.tube((0.0, 0, 5.94), (-0.01, 0, 6.12), 0.76, 0.73, 'cloth_trim', 'head', seg=14)

    def arms(sd, s):
        k.ball((0, 0.74 * s, 4.24), 0.33, 'cloth_main', 'arm_' + sd, seg=(8, 5))
        k.tube((0, 0.8 * s, 4.3), (0, 0.86 * s, 3.15), 0.28, 0.24, 'cloth_main', 'arm_' + sd, seg=8)
        k.tube((0, 0.86 * s, 3.25), (0, 0.89 * s, 2.45), 0.23, 0.2, 'cloth_main', 'forearm_' + sd, seg=8)
        k.tube((0, 0.89 * s, 2.55), (0, 0.9 * s, 2.3), 0.24, 0.24, 'leather', 'forearm_' + sd, seg=8)
        k.ball((0.04, 0.9 * s, 2.1), 0.25, 'leather', 'forearm_' + sd, seg=(8, 5))
    mirror(arms)

    # the sword, gripped in the right fist, blade pointing forward and down at rest
    hand = Vector((0.04, -0.9, 2.1))
    d = Vector((1, 0, -0.8)).normalized()
    k.tube(hand - d * 0.42, hand + d * 0.3, 0.08, 0.08, 'leather', 'forearm_R', seg=6)
    k.ball(hand - d * 0.46, 0.11, 'brass', 'forearm_R', seg=(6, 4))
    gq = Vector((1, 0, 0)).rotation_difference(d)
    k.box(hand + d * 0.34, (0.06, 0.36, 0.08), 'brass', 'forearm_R', rot=tuple(math.degrees(a) for a in gq.to_euler()))
    k.tube(hand + d * 0.38, hand + d * 2.75, 0.13, 0.11, 'metal', 'forearm_R', seg=4, squash=(0.3, 1.0), flat=True)
    k.tube(hand + d * 2.75, hand + d * 3.05, 0.11, 0.0, 'metal', 'forearm_R', seg=4, squash=(0.3, 1.0), flat=True)

    me_ob = skin('rider', k, ao)
    rider_clips(ao)
    report('rider', ao, me_ob)
    return ao, me_ob


def rider_clips(ao):
    # ---- idle: standing easy, breathing, sword lowered, scarf stirring (2 s loop)
    def idle(t):
        b = S(t)
        return {
            'hips': {'t': (0, 0, 0.03 * b)},
            'chest': {'r': [('y', 2 + 1.5 * b)]},
            'head': {'r': [('y', -3 - 1.0 * b), ('z', 4 * S(t, 0.2))]},
            'arm_L': {'r': [('x', 6), ('y', -6 + 2 * b)]},
            'forearm_L': {'r': [('y', -10)]},
            'arm_R': {'r': [('x', -8), ('y', -18 + 2 * b)]},
            'forearm_R': {'r': [('y', -12)]},
            'leg_L': {'r': [('x', 3)]}, 'leg_R': {'r': [('x', -3)]},
            'scarf': {'r': [('y', 10 + 6 * S(t, 0.1)), ('x', 6 * S(t * 2, 0.3))]},
        }
    clip(ao, 'idle', 60, idle)

    # ---- walk: back to his horse (0.8 s loop, ~10 px per cycle)
    def walk(t):
        s = S(t)
        return {
            'root': {'t': (0, 0, 0.1 * abs(C(t)))},
            'hips': {'r': [('z', 6 * s)]},
            'chest': {'r': [('y', 6), ('z', -8 * s)]},
            'head': {'r': [('y', -6), ('z', 4 * s)]},
            'leg_L': {'r': [('y', -28 * s)]}, 'shin_L': {'r': [('y', 30 * max(0, -C(t, 0.1)) + 6)]},
            'leg_R': {'r': [('y', 28 * s)]}, 'shin_R': {'r': [('y', 30 * max(0, C(t, 0.1)) + 6)]},
            'arm_L': {'r': [('x', 6), ('y', 24 * s)]}, 'forearm_L': {'r': [('y', -18)]},
            'arm_R': {'r': [('x', -8), ('y', -16 - 8 * s)]}, 'forearm_R': {'r': [('y', -14)]},
            'scarf': {'r': [('y', 30 + 8 * S(t * 2))]},
        }
    clip(ao, 'walk', 24, walk)

    # ---- ride: seated on the saddle (origin = seat), leaning in, sword raised, reins in the left hand.
    # 0.4 s loop = the horse's gallop cycle, so they bob together.
    def ride(t):
        b = S(t)
        return {
            'root': {'t': (0, 0, -SEAT_DROP + 0.12 * b)},
            'hips': {'r': [('y', 4 * C(t))]},
            'chest': {'r': [('y', 16 + 4 * b)]},
            'head': {'r': [('y', -14 - 4 * b)]},
            'leg_L': {'r': [('x', 38), ('y', -42)]}, 'shin_L': {'r': [('y', 58)]},
            'leg_R': {'r': [('x', -38), ('y', -42)]}, 'shin_R': {'r': [('y', 58)]},
            'arm_L': {'r': [('x', 10), ('y', -48 + 4 * b)]}, 'forearm_L': {'r': [('y', -42)]},
            'arm_R': {'r': [('x', -22), ('y', -120 + 6 * b)]}, 'forearm_R': {'r': [('y', -26)]},
            'scarf': {'r': [('y', 72 + 8 * S(t * 2)), ('x', 10 * S(t, 0.25))]},
        }
    clip(ao, 'ride', 12, ride)

    # ---- climb: lying along the boss's back, hauling himself through the fur toward the weak spot (0.8 s loop).
    # Origin = where his belly meets the fur; he faces +X (the way he climbs).
    def climb_pose(t):
        s = S(t)
        return {
            'root': {'r': [('y', 72)], 't': (-1.95, 0, 0.55 + 0.06 * abs(s))},
            'chest': {'r': [('y', 6)]},
            'head': {'r': [('y', -48)]},
            'arm_L': {'r': [('x', 14), ('y', -150 + 34 * s)]}, 'forearm_L': {'r': [('y', -20 + 20 * max(0, s))]},
            'arm_R': {'r': [('x', -14), ('y', -150 - 34 * s)]}, 'forearm_R': {'r': [('y', -20 + 20 * max(0, -s))]},
            'leg_L': {'r': [('x', 12), ('y', -40 - 26 * s)]}, 'shin_L': {'r': [('y', 85 + 10 * s)]},
            'leg_R': {'r': [('x', -12), ('y', -40 + 26 * s)]}, 'shin_R': {'r': [('y', 85 - 10 * s)]},
            'scarf': {'r': [('y', -20 + 10 * S(t * 2))]},
        }
    clip(ao, 'climb', 24, climb_pose)

    # ---- attack: the stab into the weak spot, from the climbing grip (0.6 s, plays once, ends back in the grip)
    c0 = climb_pose(0)
    rear = {
        'root': {'r': [('y', 28)], 't': (-0.75, 0, 0.0)},
        'chest': {'r': [('y', -10)]}, 'head': {'r': [('y', -6)]},
        'arm_L': {'r': [('x', -10), ('y', -175)]}, 'forearm_L': {'r': [('y', -40)]},
        'arm_R': {'r': [('x', 10), ('y', -175)]}, 'forearm_R': {'r': [('y', -40)]},
        'leg_L': {'r': [('x', 12), ('y', -95)]}, 'shin_L': {'r': [('y', 120)]},
        'leg_R': {'r': [('x', -12), ('y', -95)]}, 'shin_R': {'r': [('y', 120)]},
        'scarf': {'r': [('y', -30)]},
    }
    stab = {
        'root': {'r': [('y', 58)], 't': (-1.55, 0, 0.25)},
        'chest': {'r': [('y', 20)]}, 'head': {'r': [('y', -30)]},
        'arm_L': {'r': [('x', -14), ('y', -40)]}, 'forearm_L': {'r': [('y', 25)]},
        'arm_R': {'r': [('x', 14), ('y', -40)]}, 'forearm_R': {'r': [('y', 25)]},
        'leg_L': {'r': [('x', 12), ('y', -80)]}, 'shin_L': {'r': [('y', 110)]},
        'leg_R': {'r': [('x', -12), ('y', -80)]}, 'shin_R': {'r': [('y', 110)]},
        'scarf': {'r': [('y', 20)]},
    }
    clip(ao, 'attack', 18, [(0, c0), (6, rear), (9, stab), (12, stab), (18, c0)], loop=False)

    # ---- fall: shaken off and flung — tumbles backward, lands flat on his back centred on the origin (head toward -X),
    # lies dazed (1 s, holds the last pose)
    up = idle(0)
    fly = {
        'root': {'r': [('y', -60)], 't': (1.2, 0, 2.4)},
        'chest': {'r': [('y', -10)]}, 'head': {'r': [('y', 20)]},
        'arm_L': {'r': [('x', 70), ('y', -60)]}, 'forearm_L': {'r': [('y', -30)]},
        'arm_R': {'r': [('x', -70), ('y', -80)]}, 'forearm_R': {'r': [('y', -20)]},
        'leg_L': {'r': [('x', 10), ('y', -50)]}, 'shin_L': {'r': [('y', 60)]},
        'leg_R': {'r': [('x', -10), ('y', -20)]}, 'shin_R': {'r': [('y', 30)]},
        'scarf': {'r': [('y', -60)]},
    }
    flat = {
        'root': {'r': [('y', -90)], 't': (2.3, 0, 0.62)},
        'head': {'r': [('y', 6), ('x', 10)]},
        'arm_L': {'r': [('x', 70)]}, 'forearm_L': {'r': [('y', -20)]},
        'arm_R': {'r': [('x', -70), ('y', -10)]}, 'forearm_R': {'r': [('y', -10)]},
        'leg_L': {'r': [('x', 12), ('y', -18)]}, 'shin_L': {'r': [('y', 26)]},
        'leg_R': {'r': [('x', -8)]},
        'scarf': {'r': [('y', -80)]},
    }
    bounce = merge(flat, {'root': {'t': (0, 0, 0.5)}, 'leg_L': {'r': [('y', -30)]}, 'arm_L': {'r': [('y', -30)]}})
    clip(ao, 'fall', 30, [(0, up), (7, fly), (14, flat), (18, bounce), (22, flat), (30, flat)], loop=False)

    # ---- death: staggers, knees buckle, falls on his face, the sword arm flung out (1.2 s, holds)
    stag = {
        'root': {'r': [('y', -10)]}, 'chest': {'r': [('y', -14)]}, 'head': {'r': [('y', -20)]},
        'arm_L': {'r': [('x', 30), ('y', -30)]}, 'forearm_L': {'r': [('y', -40)]},
        'arm_R': {'r': [('x', -30), ('y', -10)]}, 'forearm_R': {'r': [('y', -20)]},
        'leg_L': {'r': [('y', -14)]}, 'leg_R': {'r': [('y', 10)]}, 'scarf': {'r': [('y', 20)]},
    }
    kneel = {
        'root': {'r': [('y', 20)], 't': (0, 0, -1.0)}, 'chest': {'r': [('y', 16)]}, 'head': {'r': [('y', 16)]},
        'arm_L': {'r': [('x', 10), ('y', 10)]}, 'arm_R': {'r': [('x', -10), ('y', 0)]}, 'forearm_R': {'r': [('y', -10)]},
        'leg_L': {'r': [('y', -70)]}, 'shin_L': {'r': [('y', 110)]},
        'leg_R': {'r': [('y', -50)]}, 'shin_R': {'r': [('y', 100)]}, 'scarf': {'r': [('y', 10)]},
    }
    down = {
        'root': {'r': [('y', 90)], 't': (-2.6, 0, 0.66)}, 'head': {'r': [('z', 50), ('y', -10)]},
        'arm_L': {'r': [('x', 20), ('y', -40)]}, 'forearm_L': {'r': [('y', -30)]},
        'arm_R': {'r': [('x', -60), ('y', -100)]}, 'forearm_R': {'r': [('y', 10)]},
        'leg_L': {'r': [('x', 6), ('y', -8)]}, 'shin_L': {'r': [('y', 20)]},
        'leg_R': {'r': [('x', -6)]}, 'shin_R': {'r': [('y', 10)]},
        'scarf': {'r': [('y', 80), ('x', 20)]},
    }
    clip(ao, 'death', 36, [(0, up), (8, stag), (16, kneel), (26, down), (30, merge(down, {'root': {'t': (0, 0, 0.15)}})),
                           (36, down)], loop=False)


# ================================================================================================ THE HORSE
#
# A sturdy, round little chestnut with a dark mane and tail, cream socks and blaze, big gentle eyes, a teal saddle
# blanket under a leather saddle. Origin at the ground under the barrel, facing +X. An empty `seat` rides on the
# `saddle` bone: put the rider (in his `ride` clip) there.

HORSE_MATS = {
    'fur': '#7c5236', 'mane': '#2a1c12', 'sock': '#efe3c8', 'hoof': '#3a2a20', 'muzzle': '#5a3a26',
    'eye': '#1d1712', 'eye_hi': ('#ffffff', {'emit': '#ffffff', 'strength': 0.6}), 'leather': '#6a3e22',
    'cloth_trim': '#3f7a6e', 'brass': ('#c8a050', {'rough': 0.4, 'metal': 0.5}), 'ear_in': '#3a2618',
}
HORSE_SCALE = 0.93


def build_horse():
    reset()
    legs = {'FL': (1.9, 0.64), 'FR': (1.9, -0.64), 'HL': (-2.0, 0.64), 'HR': (-2.0, -0.64)}
    bones = [
        ('root', (0, 0, 0), (0, 0, 1), None),
        ('body', (-0.6, 0, 3.6), (0.8, 0, 3.6), 'root'),
        ('neck', (2.3, 0, 4.3), (3.45, 0, 5.85), 'body'),
        ('head', (3.45, 0, 5.85), (4.8, 0, 5.2), 'neck'),
        ('tail', (-2.95, 0, 4.35), (-3.9, 0, 3.0), 'body'),
        ('saddle', (-0.15, 0, 4.95), (-0.15, 0, 5.6), 'body'),
    ]
    for n, (x, y) in legs.items():
        bones.append(('leg_' + n, (x, y, 3.1), (x, y, 1.6), 'body'))
        bones.append(('shin_' + n, (x, y, 1.6), (x, y, 0.1), 'leg_' + n))
    ao = make_armature('horse', bones)
    k = Kit(HORSE_MATS)

    # barrel, chest and rump
    k.ball((0, 0, 3.6), (2.6, 1.12, 1.3), 'fur', 'body', seg=(14, 8))
    k.ball((1.75, 0, 3.75), (1.15, 1.05, 1.2), 'fur', 'body', seg=(12, 8))
    k.ball((-1.85, 0, 3.8), (1.25, 1.12, 1.22), 'fur', 'body', seg=(12, 8))

    # neck: blends from body to neck bone
    def neckw(co):
        t = max(0.0, min(1.0, (co.z - 4.2) / 0.8))
        return [('neck', t), ('body', 1 - t)] if t < 1 else [('neck', 1.0)]
    k.tube((2.05, 0, 3.9), (3.45, 0, 5.95), 0.98, 0.6, 'fur', neckw, seg=12, squash=(1.0, 0.8))
    # head: a soft wedge pointing forward and down, cream blaze, dark soft muzzle, nostrils
    k.ball((3.75, 0, 5.95), (0.72, 0.6, 0.62), 'fur', 'head', seg=(12, 8))
    k.tube((3.9, 0, 5.8), (4.95, 0, 5.15), 0.55, 0.42, 'fur', 'head', seg=10, squash=(0.95, 1.0))
    k.ball((5.0, 0, 5.08), (0.48, 0.44, 0.4), 'muzzle', 'head', seg=(10, 8))
    k.tube((3.95, 0, 6.33), (4.85, 0, 5.62), 0.16, 0.13, 'sock', 'head', seg=6, squash=(1.0, 0.35))
    for s in (1, -1):
        k.ball((4.1, 0.5 * s, 6.05), (0.17, 0.12, 0.22), 'eye', 'head', seg=(10, 7))
        k.ball((4.1, 0.5 * s, 6.05), (0.17, 0.12, 0.22), 'eye_hi', 'head', on=((0.4, 0.8 * s, 0.5), 19))
        k.ball((5.32, 0.2 * s, 5.2), (0.07, 0.07, 0.06), 'hoof', 'head', seg=(6, 4))
        k.ball((3.55, 0.36 * s, 6.72), (0.16, 0.13, 0.36), 'fur', 'head', rot=(-14 * s, -8, 0), seg=(8, 6))
        k.ball((3.6, 0.36 * s, 6.74), (0.08, 0.08, 0.24), 'ear_in', 'head', rot=(-14 * s, -8, 0), seg=(6, 4))
        # bridle
        k.tube((4.75, 0.42 * s, 5.35), (4.25, 0.5 * s, 6.25), 0.05, 0.05, 'leather', 'head', seg=4)
    k.tube((4.6, 0, 5.62), (4.6, 0, 5.4), 0.46, 0.44, 'leather', 'head', seg=10, squash=(0.6, 1.0), caps=False)
    # mane: tufts along the top of the neck, a forelock
    for i in range(6):
        t = i / 5
        p = Vector((2.0, 0, 4.75)).lerp(Vector((3.35, 0, 6.5)), t)
        k.ball(p + Vector((-0.12, 0, 0)), (0.36, 0.22, 0.44 - 0.08 * t), 'mane', neckw if i < 2 else 'neck',
               rot=(0, -40, 0), seg=(8, 6))
    k.ball((3.85, 0, 6.5), (0.32, 0.2, 0.2), 'mane', 'head', rot=(0, 30, 0), seg=(8, 6))
    # tail: a full, wavy dark brush
    k.ball((-3.05, 0, 4.25), (0.35, 0.3, 0.35), 'mane', 'tail', seg=(8, 6))
    k.ball((-3.4, 0, 3.75), (0.42, 0.36, 0.62), 'mane', 'tail', rot=(0, -30, 0), seg=(10, 6))
    k.ball((-3.7, 0, 3.05), (0.36, 0.3, 0.6), 'mane', 'tail', rot=(0, -10, 0), seg=(10, 6))
    k.ball((-3.82, 0, 2.55), (0.22, 0.2, 0.36), 'mane', 'tail', rot=(0, 10, 0), seg=(8, 6))

    # legs: chunky, socks, hooves
    for n, (x, y) in legs.items():
        hind = n[0] == 'H'
        k.tube((x, y, 3.4), (x, y, 1.55), 0.62 if hind else 0.55, 0.36, 'fur', 'leg_' + n, seg=8)
        k.ball((x, y, 1.6), 0.36, 'fur', 'shin_' + n, seg=(8, 6))
        k.tube((x, y, 1.6), (x, y, 0.75), 0.33, 0.29, 'fur', 'shin_' + n, seg=8)
        k.tube((x, y, 0.85), (x, y, 0.34), 0.32, 0.37, 'sock', 'shin_' + n, seg=8)
        k.tube((x + 0.04, y, 0.36), (x + 0.04, y, 0.0), 0.4, 0.43, 'hoof', 'shin_' + n, seg=8)

    # tack: teal blanket, leather saddle with a brass horn, girth strap, stirrups
    k.tube((-0.15, 0, 4.55), (-0.15, 0, 4.98), 1.18, 1.0, 'cloth_trim', 'body', seg=14, squash=(1.0, 1.05))
    k.ball((-0.15, 0, 5.0), (0.95, 0.78, 0.25), 'leather', 'saddle', seg=(12, 6))
    k.ball((-0.8, 0, 5.18), (0.25, 0.62, 0.22), 'leather', 'saddle', seg=(8, 6))   # cantle
    k.ball((0.55, 0, 5.2), (0.2, 0.35, 0.22), 'leather', 'saddle', seg=(8, 6))     # pommel
    k.ball((0.72, 0, 5.38), 0.1, 'brass', 'saddle', seg=(6, 4))
    k.tube((-0.15, 0, 2.3), (-0.15, 0, 4.7), 1.18, 1.18, 'leather', 'body', seg=14, squash=(0.16, 1.0), caps=False)
    for s in (1, -1):
        k.tube((-0.15, 0.95 * s, 4.7), (-0.15, 1.28 * s, 3.0), 0.05, 0.05, 'leather', 'saddle', seg=4)
        k.tube((-0.15, 1.28 * s, 3.0), (-0.15, 1.28 * s, 2.86), 0.2, 0.2, 'brass', 'saddle', seg=6, caps=False)

    me_ob = skin('horse', k, ao)
    scale_rig(ao, me_ob, HORSE_SCALE)
    seat = marker('seat', ao, 'saddle', Vector((-0.15, 0, 5.17)) * HORSE_SCALE)
    horse_clips(ao)
    report('horse', ao, me_ob)
    return ao, me_ob, seat


def horse_clips(ao):
    # ---- idle: breathing, a slow graze-and-look, ear-flick-ish head shake, tail swish (2.4 s loop)
    def idle(t):
        g = seq(t, [(0, 0), (0.15, 0), (0.4, 1), (0.6, 1), (0.85, 0), (1, 0)])
        return {
            'body': {'t': (0, 0, 0.04 * S(t * 2))},
            'neck': {'r': [('y', 34 * g + 2 * S(t * 2))]},
            'head': {'r': [('y', 14 * g), ('z', 6 * S(t, 0.1) * (1 - g))]},
            'tail': {'r': [('z', 22 * S(t * 2, 0.2)), ('y', -4)]},
            'leg_FL': {'r': [('y', -4 * g)]},
        }
    clip(ao, 'idle', 72, idle)

    # ---- gallop: a rotary gallop, 0.4 s per stride (~26 px at the game's horse speed of 64 px/s)
    ph = {'HL': 0.0, 'HR': 0.1, 'FL': 0.45, 'FR': 0.55}

    def gallop(t):
        out = {
            'root': {'t': (0, 0, 0.32 * max(0, S(t, 0.62)) - 0.04)},
            'body': {'r': [('y', 7 * S(t, 0.35))]},
            'neck': {'r': [('y', -9 * S(t, 0.35) - 6)]},
            'head': {'r': [('y', 8 * S(t, 0.4))]},
            'tail': {'r': [('y', -40 + 10 * S(t, 0.5))]},
            'saddle': {},
        }
        for n, p in ph.items():
            a = S(t, p)                        # +1: leg reaching forward
            lift = max(0, C(t, p))             # swinging forward through the air
            if n[0] == 'F':
                out['leg_' + n] = {'r': [('y', -36 * a)]}
                out['shin_' + n] = {'r': [('y', 70 * lift)]}
            else:
                out['leg_' + n] = {'r': [('y', -30 * a + 6)]}
                out['shin_' + n] = {'r': [('y', -50 * lift)]}
        return out
    clip(ao, 'gallop', 12, gallop)

    # ---- death: rears its head, the legs give, it goes down on its side and lies still (1.5 s, holds)
    stand = idle(0)
    rear = {'neck': {'r': [('y', -30)]}, 'head': {'r': [('y', -20)]}, 'tail': {'r': [('y', -30)]},
            'leg_FL': {'r': [('y', -20)]}, 'shin_FL': {'r': [('y', 50)]}}
    buckle = {'root': {'t': (0, 0, -1.2)}, 'body': {'r': [('x', 12), ('y', 8)]}, 'neck': {'r': [('y', 20)]},
              'head': {'r': [('y', 20)]},
              'leg_FL': {'r': [('y', -60)]}, 'shin_FL': {'r': [('y', 120)]},
              'leg_FR': {'r': [('y', -50)]}, 'shin_FR': {'r': [('y', 110)]},
              'leg_HL': {'r': [('y', 40)]}, 'shin_HL': {'r': [('y', -60)]},
              'leg_HR': {'r': [('y', 30)]}, 'shin_HR': {'r': [('y', -50)]}}
    side = {'root': {'r': [('x', 84)], 't': (0, 0, 0.95)}, 'neck': {'r': [('y', 30), ('x', 10)]},
            'head': {'r': [('y', 10), ('x', 10)]}, 'tail': {'r': [('x', 30)]},
            'leg_FL': {'r': [('y', -20)]}, 'shin_FL': {'r': [('y', 20)]},
            'leg_FR': {'r': [('y', -30)]}, 'shin_FR': {'r': [('y', 30)]},
            'leg_HL': {'r': [('y', 20)]}, 'shin_HL': {'r': [('y', -20)]},
            'leg_HR': {'r': [('y', 26)]}, 'shin_HR': {'r': [('y', -10)]}}
    clip(ao, 'death', 45, [(0, stand), (9, rear), (22, buckle), (34, side),
                           (38, merge(side, {'root': {'t': (0, 0, 0.12)}})), (45, side)], loop=False)


# ================================================================================================ THE PETS

# The hunter's beast: a round, sturdy little fox-badger — brown back (the 'brown' class colour, material fur), cream
# belly and muzzle, dark socks, big ears, a bushy cream-tipped tail. ~4.2 long.
PET_MATS = {'fur': '#8a5a32', 'fur_light': '#f0e0c0', 'fur_dark': '#4a3020', 'nose': '#1d1712', 'eye': '#1d1712',
            'eye_hi': ('#ffffff', {'emit': '#ffffff', 'strength': 0.6}), 'ear_in': '#d89a80'}


def build_pet():
    reset()
    legs = {'FL': (0.62, 0.42), 'FR': (0.62, -0.42), 'HL': (-0.62, 0.42), 'HR': (-0.62, -0.42)}
    bones = [
        ('root', (0, 0, 0), (0, 0, 0.5), None),
        ('body', (-0.6, 0, 1.3), (0.6, 0, 1.3), 'root'),
        ('head', (0.95, 0, 1.6), (1.7, 0, 1.85), 'body'),
        ('tail', (-1.0, 0, 1.45), (-1.9, 0, 2.1), 'body'),
    ]
    for n, (x, y) in legs.items():
        bones.append(('leg_' + n, (x, y, 1.0), (x, y, 0.05), 'body'))
    ao = make_armature('pet', bones)
    k = Kit(PET_MATS)
    k.ball((-0.05, 0, 1.22), (1.0, 0.74, 0.66), 'fur', 'body', seg=(14, 8))
    k.ball((0.3, 0, 1.0), (0.66, 0.54, 0.42), 'fur_light', 'body', seg=(12, 6))
    k.ball((0.5, 0, 1.36), (0.58, 0.64, 0.6), 'fur', 'body', seg=(12, 8))
    # head: big and round, cream cheeks and snout, big dark eyes with a glint, large round ears
    k.ball((1.2, 0, 1.86), (0.68, 0.66, 0.6), 'fur', 'head', seg=(12, 8))
    k.ball((1.42, 0, 1.68), (0.44, 0.54, 0.36), 'fur_light', 'head', seg=(10, 6))   # cheeks
    k.ball((1.76, 0, 1.7), (0.32, 0.25, 0.22), 'fur_light', 'head', seg=(10, 6))   # snout
    k.ball((2.05, 0, 1.76), (0.11, 0.13, 0.1), 'nose', 'head', seg=(8, 6))
    for s in (1, -1):
        k.ball((1.66, 0.27 * s, 2.0), (0.1, 0.13, 0.18), 'eye', 'head', seg=(10, 7))
        k.ball((1.66, 0.27 * s, 2.0), (0.1, 0.13, 0.18), 'eye_hi', 'head', on=((0.85, 0.2 * s, 0.45), 20))
        k.ball((1.0, 0.42 * s, 2.6), (0.15, 0.32, 0.4), 'fur', 'head', rot=(-22 * s, -10, 0), seg=(10, 6))
        k.ball((1.07, 0.42 * s, 2.62), (0.06, 0.22, 0.3), 'ear_in', 'head', rot=(-22 * s, -10, 0), seg=(8, 4))
    # short sturdy legs, dark socks and round paws
    for n, (x, y) in legs.items():
        k.tube((x, y, 1.05), (x, y, 0.22), 0.24, 0.2, 'fur_dark', 'leg_' + n, seg=8)
        k.ball((x + 0.08, y, 0.13), (0.24, 0.2, 0.14), 'fur_dark', 'leg_' + n, seg=(8, 6))
    # one big bushy tail with a cream tip
    k.ball((-1.42, 0, 1.8), (0.72, 0.36, 0.4), 'fur', 'tail', rot=(0, 42, 0), seg=(12, 6))
    k.ball((-1.9, 0, 2.26), (0.3, 0.28, 0.3), 'fur_light', 'tail', rot=(0, 42, 0), seg=(8, 6))
    me_ob = skin('pet', k, ao)

    def idle(t):
        return {'body': {'t': (0, 0, 0.03 * S(t * 2)), 'r': [('y', 2 * S(t * 2))]},
                'head': {'r': [('z', 10 * S(t, 0.1)), ('x', 8 * seq(t, [(0, 0), (0.45, 0), (0.5, 1), (0.6, 0), (1, 0)]))]},
                'tail': {'r': [('z', 25 * S(t * 3))]}}
    clip(ao, 'idle', 60, idle)

    def walk(t):  # a bouncy trot, 0.4 s per cycle (~16 px at the pet's 40 px/s)
        out = {'root': {'t': (0, 0, 0.1 * abs(S(t)))}, 'body': {'r': [('y', 3 * S(t * 2))]},
               'head': {'r': [('y', -4 * S(t * 2, 0.1))]}, 'tail': {'r': [('y', -14), ('z', 12 * S(t))]}}
        for n, p in {'FL': 0, 'HR': 0, 'FR': 0.5, 'HL': 0.5}.items():
            out['leg_' + n] = {'r': [('y', -34 * S(t, p))]}
        return out
    clip(ao, 'walk', 12, walk)

    base = idle(0)
    crouch = {'root': {'t': (-0.2, 0, -0.18)}, 'body': {'r': [('y', -8)]}, 'head': {'r': [('y', 10)]},
              'leg_FL': {'r': [('y', -20)]}, 'leg_FR': {'r': [('y', -20)]}, 'leg_HL': {'r': [('y', 25)]},
              'leg_HR': {'r': [('y', 25)]}, 'tail': {'r': [('y', -30)]}}
    lunge = {'root': {'t': (0.6, 0, 0.35)}, 'body': {'r': [('y', 12)]}, 'head': {'r': [('y', 18)]},
             'leg_FL': {'r': [('y', -60)]}, 'leg_FR': {'r': [('y', -50)]}, 'leg_HL': {'r': [('y', 45)]},
             'leg_HR': {'r': [('y', 40)]}, 'tail': {'r': [('y', -20)]}}
    clip(ao, 'attack', 18, [(0, base), (5, crouch), (9, lunge), (12, lunge), (18, base)], loop=False)

    side = {'root': {'r': [('x', 85)], 't': (0, 0, 0.62)}, 'head': {'r': [('x', 20)]}, 'tail': {'r': [('x', 30)]},
            'leg_FL': {'r': [('y', -30)]}, 'leg_FR': {'r': [('y', -20)]}, 'leg_HL': {'r': [('y', 30)]}, 'leg_HR': {'r': [('y', 20)]}}
    clip(ao, 'death', 24, [(0, base), (6, {'root': {'t': (0, 0, 0.4)}, 'body': {'r': [('x', 30)]}}), (14, side),
                           (17, merge(side, {'root': {'t': (0, 0, 0.12)}})), (24, side)], loop=False)
    report('pet', ao, me_ob)
    return ao, me_ob


# The warlock's voidwalker: a legless, hunched blob of night-blue with a lighter hump, two pale glowing eyes, heavy
# fists and a ragged hem that never quite touches the ground. ~4.8 tall. The material colours are the light violet-blue
# of its lit top; COLOR_0 (paint_void) darkens it to deep navy at the smoky hem, so it has the heroes' warm shading
# steps instead of reading as a flat dark blob. A soft violet ember glows in its belly.
VOID_MATS = {'void': '#5260d4', 'void_hi': '#7d8cf2', 'void_dark': '#1c1d52',
             'glow': ('#d8f0ff', {'emit': '#bfe6ff', 'strength': 3.0}),
             'glint': ('#ffffff', {'emit': '#ffffff', 'strength': 4.0}),
             'void_glow': ('#a99cff', {'emit': '#8c7cff', 'strength': 1.1})}


def paint_void(kit):
    """One gradient over the whole body (not per part): navy at the hem, violet-blue on the shoulders, lighter still
    where a surface faces up (the top-light 'rim' on the hump, head and fists)."""
    for ob in kit.parts:
        me = ob.data
        attr = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        for poly in me.polygons:
            for li in poly.loop_indices:
                v = me.vertices[me.loops[li].vertex_index]
                h = max(0.0, min(1.0, (v.co.z - 0.15) / 3.3)) ** 0.85
                up = max(0.0, v.normal.z)
                k = 0.36 + 0.5 * h + 0.16 * up * h
                attr.data[li].color = (k * (0.78 + 0.22 * h), k * (0.8 + 0.18 * h), min(1.0, k * 1.05), 1.0)


def build_voidwalker():
    reset()
    ao = make_armature('voidwalker', [
        ('root', (0, 0, 0), (0, 0, 0.5), None),
        ('body', (0, 0, 0.5), (0, 0, 2.2), 'root'),
        ('chest', (0, 0, 2.2), (0, 0, 3.6), 'body'),
        ('arm_L', (0.2, 1.1, 2.9), (0.45, 1.45, 1.5), 'chest'),
        ('fist_L', (0.45, 1.45, 1.5), (0.5, 1.5, 0.8), 'arm_L'),
        ('arm_R', (0.2, -1.1, 2.9), (0.45, -1.45, 1.5), 'chest'),
        ('fist_R', (0.45, -1.45, 1.5), (0.5, -1.5, 0.8), 'arm_R'),
    ])
    k = Kit(VOID_MATS)
    k.paint = paint_void

    def bodyw(co):
        t = max(0.0, min(1.0, (co.z - 1.9) / 0.7))
        return [('chest', t), ('body', 1 - t)]
    # a soft teardrop: a flared skirt that melts into scalloped smoke at the hem, a hunched rounded top
    k.tube((0, 0, 0.3), (0.05, 0, 1.9), 1.32, 1.12, 'void', bodyw, seg=16)
    k.ball((0.1, 0, 2.35), (1.24, 1.2, 1.2), 'void', bodyw, seg=(14, 8))
    k.ball((0.38, 0, 3.28), (0.86, 0.86, 0.68), 'void_hi', 'chest', rot=(0, 12, 0), seg=(12, 8))
    for i in range(11):
        a = i / 11 * math.tau + 0.15
        r = 1.22 + 0.06 * (i % 2)
        k.ball((math.cos(a) * r, math.sin(a) * r, 0.3 - 0.08 * (i % 2)), (0.4, 0.4, 0.28), 'void', 'body',
               rot=(0, 0, math.degrees(a)), seg=(8, 5))
    # a shadowed face hollow with two big pale glowing eyes, drooping at the outer corners
    k.ball((0.96, 0, 2.95), (0.38, 0.82, 0.46), 'void_dark', 'chest', seg=(12, 6))
    for s in (1, -1):
        k.ball((1.25, 0.34 * s, 3.0), (0.13, 0.25, 0.34), 'glow', 'chest', rot=(-18 * s, 0, 0), seg=(8, 6))
        k.ball((1.25, 0.34 * s, 3.0), (0.13, 0.25, 0.34), 'glint', 'chest', rot=(-18 * s, 0, 0),
               on=((0.88, -0.1 * s, 0.4), 18))
    # the soft ember in its belly
    k.ball((1.02, 0, 1.75), (0.32, 0.55, 0.62), 'void_glow', bodyw, seg=(10, 6))
    # long drooping arms with heavy fists that nearly drag
    for sd, s in (('L', 1), ('R', -1)):
        k.ball((0.2, 1.06 * s, 2.86), 0.46, 'void', 'arm_' + sd, seg=(10, 6))
        k.tube((0.2, 1.1 * s, 2.9), (0.45, 1.45 * s, 1.45), 0.38, 0.3, 'void', 'arm_' + sd, seg=8)
        k.ball((0.52, 1.5 * s, 1.08), (0.56, 0.48, 0.52), 'void_hi', 'fist_' + sd, seg=(10, 8))
    me_ob = skin('voidwalker', k, ao)

    def idle(t):  # hovers and wobbles (2 s)
        return {'root': {'t': (0, 0, 0.12 * S(t))}, 'body': {'r': [('x', 3 * S(t, 0.2))]},
                'chest': {'r': [('y', 3 * S(t, 0.3)), ('x', -3 * S(t, 0.2))]},
                'arm_L': {'r': [('x', 6 + 4 * S(t, 0.4))]}, 'arm_R': {'r': [('x', -6 - 4 * S(t, 0.45))]}}
    clip(ao, 'idle', 60, idle)

    def walk(t):  # glides with a lumbering sway (0.9 s)
        return {'root': {'t': (0, 0, 0.1 * abs(S(t)))}, 'body': {'r': [('y', 8), ('x', 6 * S(t))]},
                'chest': {'r': [('x', -4 * S(t)), ('z', 6 * S(t))]},
                'arm_L': {'r': [('x', 6), ('y', 22 * S(t))]}, 'arm_R': {'r': [('x', -6), ('y', -22 * S(t))]}}
    clip(ao, 'walk', 27, walk)

    base = idle(0)
    wind = {'chest': {'r': [('z', 30), ('y', -10)]}, 'arm_R': {'r': [('x', -30), ('y', 40)]}, 'fist_R': {'r': [('y', 20)]}}
    punch = {'root': {'t': (0.4, 0, 0)}, 'chest': {'r': [('z', -25), ('y', 16)]}, 'arm_R': {'r': [('x', -10), ('y', -85)]},
             'fist_R': {'r': [('y', -10)]}, 'arm_L': {'r': [('x', 10), ('y', 20)]}}
    clip(ao, 'attack', 21, [(0, base), (7, wind), (10, punch), (13, punch), (21, base)], loop=False)

    # death: sags, then melts down into a dark puddle
    sag = {'body': {'r': [('y', 10)]}, 'chest': {'r': [('y', 25)]}, 'arm_L': {'r': [('x', 20)]}, 'arm_R': {'r': [('x', -20)]}}
    melt = {'root': {'s': (1.35, 1.35, 0.1), 't': (0, 0, -0.02)}, 'chest': {'r': [('y', 30)]},
            'arm_L': {'r': [('x', 25)]}, 'arm_R': {'r': [('x', -25)]}}
    clip(ao, 'death', 36, [(0, base), (10, sag), (30, melt), (36, melt)], loop=False)
    report('voidwalker', ao, me_ob)
    return ao, me_ob


# The warlock's imp: a little red ember-goblin with a round orange belly, ink-black horns, pointed ears, glowing
# yellow eyes, a whip of a tail, and a flame cupped in its right hand (material 'flame': hide it except when casting).
# An empty `hand` marks where the fireball leaves. ~3 tall.
IMP_MATS = {'skin': '#d8473a', 'belly': '#e8892e', 'horn': '#14100c', 'glow': ('#ffe07a', {'emit': '#ffd24a', 'strength': 3.0}),
            'mouth': '#3a120a', 'flame': ('#ffb030', {'emit': '#ff9a20', 'strength': 4.0})}


def build_imp():
    reset()
    ao = make_armature('imp', [
        ('root', (0, 0, 0), (0, 0, 0.4), None),
        ('body', (0, 0, 0.6), (0, 0, 1.4), 'root'),
        ('head', (0, 0, 1.4), (0, 0, 2.4), 'body'),
        ('arm_L', (0, 0.45, 1.3), (0.1, 0.75, 0.75), 'body'),
        ('arm_R', (0, -0.45, 1.3), (0.1, -0.75, 0.75), 'body'),
        ('leg_L', (0, 0.25, 0.62), (0, 0.27, 0.0), 'body'),
        ('leg_R', (0, -0.25, 0.62), (0, -0.27, 0.0), 'body'),
        ('tail', (-0.38, 0, 0.75), (-1.0, 0, 0.95), 'body'),
    ])
    k = Kit(IMP_MATS)
    k.ball((0, 0, 1.0), (0.46, 0.44, 0.48), 'skin', 'body', seg=(12, 8))
    k.ball((0.2, 0, 0.94), (0.33, 0.36, 0.38), 'belly', 'body', seg=(10, 6))
    k.ball((0.04, 0, 1.85), (0.6, 0.6, 0.54), 'skin', 'head', seg=(12, 8))
    for s in (1, -1):
        k.ball((0.56, 0.22 * s, 1.92), (0.07, 0.12, 0.15), 'glow', 'head', seg=(8, 6))
        k.cone((-0.02, 0.28 * s, 2.25), (-0.22, 0.46 * s, 2.85), 0.13, 'horn', 'head', seg=6)
        k.ball((-0.05, 0.7 * s, 2.0), (0.11, 0.34, 0.15), 'skin', 'head', rot=(-20 * s, 0, -15 * s), seg=(8, 5))
        k.tube((0, 0.47 * s, 1.3), (0.1, 0.75 * s, 0.8), 0.1, 0.09, 'skin', 'arm_' + ('L' if s > 0 else 'R'), seg=6)
        k.ball((0.12, 0.78 * s, 0.72), 0.13, 'skin', 'arm_' + ('L' if s > 0 else 'R'), seg=(8, 6))
        k.tube((0, 0.25 * s, 0.7), (0, 0.27 * s, 0.12), 0.12, 0.1, 'skin', 'leg_' + ('L' if s > 0 else 'R'), seg=6)
        k.ball((0.1, 0.27 * s, 0.08), (0.18, 0.11, 0.08), 'horn', 'leg_' + ('L' if s > 0 else 'R'), seg=(8, 4))
    k.box((0.58, 0, 1.68), (0.03, 0.16, 0.035), 'mouth', 'head', rot=(0, 0, 0))     # a grin
    k.tube((-0.35, 0, 0.75), (-1.0, 0, 0.98), 0.07, 0.04, 'skin', 'tail', seg=6)
    k.cone((-0.95, 0, 0.98), (-1.25, 0, 1.12), 0.12, 'horn', 'tail', seg=4, squash=(1.0, 0.4))
    # the flame in the right hand
    k.ball((0.16, -0.8, 0.98), (0.17, 0.17, 0.2), 'flame', 'arm_R', seg=(8, 6))
    k.cone((0.16, -0.8, 1.05), (0.14, -0.8, 1.42), 0.13, 'flame', 'arm_R', seg=6)
    me_ob = skin('imp', k, ao)
    hand = marker('hand', ao, 'arm_R', Vector((0.16, -0.8, 1.05)))

    def idle(t):  # bouncy little hop in place (1 s)
        h = abs(S(t))
        return {'root': {'t': (0, 0, 0.18 * h)}, 'head': {'r': [('z', 8 * S(t, 0.1)), ('x', 5 * S(t * 2))]},
                'tail': {'r': [('z', 25 * S(t)), ('y', -10)]},
                'arm_L': {'r': [('x', 10 + 10 * h)]}, 'arm_R': {'r': [('x', -10 - 10 * h), ('y', -20)]},
                'leg_L': {'r': [('y', -10 * h)]}, 'leg_R': {'r': [('y', -10 * h)]}}
    clip(ao, 'idle', 30, idle)

    def walk(t):  # scampers (0.4 s)
        return {'root': {'t': (0, 0, 0.12 * abs(S(t * 2)))}, 'body': {'r': [('y', 10), ('x', 8 * S(t))]},
                'head': {'r': [('y', -8)]}, 'tail': {'r': [('z', 30 * S(t)), ('y', -20)]},
                'leg_L': {'r': [('y', -40 * S(t))]}, 'leg_R': {'r': [('y', 40 * S(t))]},
                'arm_L': {'r': [('x', 20), ('y', 30 * S(t))]}, 'arm_R': {'r': [('x', -20), ('y', -30)]}}
    clip(ao, 'walk', 12, walk)

    base = idle(0)
    wind = {'body': {'r': [('y', -14), ('z', 25)]}, 'head': {'r': [('y', -10)]}, 'arm_R': {'r': [('x', -30), ('y', 120)]},
            'arm_L': {'r': [('x', 40)]}, 'tail': {'r': [('y', -30)]}, 'leg_L': {'r': [('y', -20)]}}
    throw = {'root': {'t': (0.15, 0, 0.15)}, 'body': {'r': [('y', 18), ('z', -20)]}, 'arm_R': {'r': [('x', -10), ('y', -110)]},
             'arm_L': {'r': [('x', 30), ('y', 30)]}, 'tail': {'r': [('y', 10)]}, 'leg_R': {'r': [('y', 20)]}}
    clip(ao, 'attack', 21, [(0, base), (9, wind), (13, throw), (16, throw), (21, base)], loop=False)

    pop = {'root': {'t': (0, 0, 0.7)}, 'body': {'r': [('y', -20)]}, 'arm_L': {'r': [('x', 80)]}, 'arm_R': {'r': [('x', -80)]},
           'leg_L': {'r': [('x', 30)]}, 'leg_R': {'r': [('x', -30)]}}
    down = {'root': {'r': [('y', -88)], 't': (0, 0, 0.48)}, 'head': {'r': [('z', 30)]}, 'arm_L': {'r': [('x', 60)]},
            'arm_R': {'r': [('x', -60)]}, 'leg_L': {'r': [('y', -30)]}, 'tail': {'r': [('z', 40)]}}
    clip(ao, 'death', 27, [(0, base), (6, pop), (15, down), (18, merge(down, {'root': {'t': (0, 0, 0.12)}})), (27, down)],
         loop=False)
    report('imp', ao, me_ob)
    return ao, me_ob, hand


# ================================================================================================ previews

def preview_setup(size, center, res=360, elev=22.0):
    sc = bpy.context.scene
    try:
        sc.render.engine = 'BLENDER_EEVEE'
    except TypeError:
        sc.render.engine = 'BLENDER_EEVEE_NEXT'
    sc.render.resolution_x = sc.render.resolution_y = res
    sc.render.film_transparent = False
    sc.render.use_freestyle = True
    sc.render.line_thickness_mode = 'ABSOLUTE'
    sc.render.line_thickness = 1.3
    fs = sc.view_layers[0].freestyle_settings
    lset = fs.linesets[0] if len(fs.linesets) else fs.linesets.new('lines')
    if lset.linestyle is None:
        lset.linestyle = bpy.data.linestyles.new('line')
    lset.linestyle.color = hex_rgb('#3a2a20')[:3]
    lset.linestyle.thickness = 1.3
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('W')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = hex_rgb('#cfe3c4')
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.6
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.2
    sun.data.color = hex_rgb('#fff3d6')[:3]
    sun.data.angle = math.radians(8)
    sun.rotation_euler = (math.radians(50), math.radians(-25), math.radians(-150))
    sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = size
    sc.collection.objects.link(cam)
    sc.camera = cam
    # ground disc
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, segments=32, radius=size)
    me = bpy.data.meshes.new('ground')
    bm.to_mesh(me)
    g = bpy.data.objects.new('ground', me)
    me.materials.append(mat('preview_ground', '#7fb069'))
    sc.collection.objects.link(g)
    return cam, Vector(center), elev


def aim(cam, center, yaw, elev, dist=40.0):
    y, e = math.radians(yaw), math.radians(elev)
    d = Vector((math.cos(e) * math.cos(y), math.cos(e) * math.sin(y), math.sin(e)))
    cam.location = center + d * dist
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()


def toon_preview(objs):
    sys.path.insert(0, HERE)
    try:
        import common
        for o in objs:
            if o.type == 'MESH':
                for sl in o.material_slots:
                    m = sl.material
                    if m and not m.name.startswith('toon_') and m.name != 'preview_ground':
                        b = m.node_tree.nodes['Principled BSDF']
                        em = b.inputs['Emission Strength'].default_value
                        ehex = None
                        if em > 0:
                            c = b.inputs['Emission Color'].default_value
                            ehex = '#%02x%02x%02x' % tuple(int(min(1, (x ** (1 / 2.2))) * 255) for x in c[:3])
                        sl.material = common.toon_material(m, emit=ehex)
    except Exception as ex:
        print('[riders] toon preview materials unavailable:', ex)


def render_sheet(path, shots, cols):
    """shots: list of callables that set the scene up; renders each and tiles them into one PNG."""
    import numpy as np
    sc = bpy.context.scene
    tiles = []
    tmp = os.path.join(os.path.dirname(path), '_tile.png')
    for fn in shots:
        fn()
        sc.render.filepath = tmp
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(tmp)
        a = np.array(img.pixels[:], dtype=np.float32).reshape(img.size[1], img.size[0], 4)
        tiles.append(a)
        bpy.data.images.remove(img)
    h, w = tiles[0].shape[:2]
    rows = (len(tiles) + cols - 1) // cols
    sheet = np.ones((rows * h, cols * w, 4), dtype=np.float32)
    for i, t in enumerate(tiles):
        r, c = i // cols, i % cols
        y0 = (rows - 1 - r) * h
        sheet[y0:y0 + h, c * w:(c + 1) * w] = t
    out = bpy.data.images.new('sheet', cols * w, rows * h, alpha=True)
    out.pixels = sheet.ravel()
    out.filepath_raw = path
    out.file_format = 'PNG'
    out.save()
    os.remove(tmp)
    print('[riders] preview', path)


def pose_at(ao, act_name, frame):
    def go():
        ao.animation_data.action = bpy.data.actions[act_name]
        bpy.context.scene.frame_set(int(frame))
    return go


def preview_asset(name, ao, objs, size, center, clips, extra=None, closeup=None):
    os.makedirs(PREVIEW, exist_ok=True)
    toon_preview(objs)
    cam, c, elev = preview_setup(size, center)
    ao.animation_data_create()
    shots = []
    for yaw in (0, 90, 180, 270, 35):
        def s(yaw=yaw):
            ao.animation_data.action = bpy.data.actions['idle']
            bpy.context.scene.frame_set(0)
            aim(cam, c, yaw, elev)
        shots.append(s)
    render_sheet(os.path.join(PREVIEW, name + '_turn.png'), shots, 5)
    shots = []
    for clip_name, frames in clips:
        for f in frames:
            def s(clip_name=clip_name, f=f):
                pose_at(ao, clip_name, f)()
                aim(cam, c, 55, elev)
            shots.append(s)
    render_sheet(os.path.join(PREVIEW, name + '_poses.png'), shots, 6)
    if closeup:
        cam.data.ortho_scale = closeup[0]
        shots = []
        for yaw, el in ((0, 10), (30, 25), (60, 55), (200, 55)):
            def s(yaw=yaw, el=el):
                pose_at(ao, 'idle', 0)()
                aim(cam, Vector(closeup[1]), yaw, el)
            shots.append(s)
        render_sheet(os.path.join(PREVIEW, name + '_close.png'), shots, 4)
        cam.data.ortho_scale = size
    if extra:
        extra(cam, c)


def preview_mounted():
    """Imports the exported rider.glb + horse.glb (so this also checks the export), sits the rider on the seat
    empty, and renders the pair galloping, plus the horse grazing riderless."""
    reset()
    bpy.ops.import_scene.gltf(filepath=os.path.join(ASSETS, 'horse.glb'))
    horse = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
    seat = bpy.data.objects['seat']
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ASSETS, 'rider.glb'))
    new = [o for o in bpy.context.scene.objects if o not in before]
    rider = next(o for o in new if o.type == 'ARMATURE')
    top = [o for o in new if o.parent is None]
    holder = bpy.data.objects.new('holder', None)
    bpy.context.scene.collection.objects.link(holder)
    holder.parent = seat
    for o in top:
        o.parent = holder
    print('[riders] imported actions:', sorted(a.name for a in bpy.data.actions))
    def find(o, name):
        bones = set(b.name for b in o.pose.bones)
        for a in bpy.data.actions:
            if not a.name.startswith(name):
                continue
            paths = [fc.data_path for fc in channelbag_fcurves(a)]
            if paths and all(p.split('"')[1] in bones for p in paths if p.startswith('pose.bones')):
                return a
        raise KeyError(name)
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    pal = dict(HORSE_MATS)
    pal.update(RIDER_MATS)
    for m in bpy.data.materials:
        spec = pal.get(m.name.split('.')[0])
        if spec and m.node_tree:
            b = m.node_tree.nodes.get('Principled BSDF')
            for l in list(b.inputs['Base Color'].links):
                m.node_tree.links.remove(l)
            b.inputs['Base Color'].default_value = hex_rgb(spec[0] if isinstance(spec, tuple) else spec)
    toon_preview(objs)
    cam, c, elev = preview_setup(14, (0.5, 0, 4.0))
    shots = []
    for f, yaw, el in ((0, 90, 20), (3, 90, 20), (6, 90, 20), (9, 90, 20), (2, 40, 55), (5, 230, 55)):
        def sh(f=f, yaw=yaw, el=el):
            horse.animation_data.action = find(horse, 'gallop')
            rider.animation_data.action = find(rider, 'ride')
            for o in (horse, rider):
                if hasattr(o.animation_data, 'action_slot') and o.animation_data.action.slots:
                    o.animation_data.action_slot = o.animation_data.action.slots[0]
            bpy.context.scene.frame_set(f)
            aim(cam, c, yaw, el)
        shots.append(sh)
    render_sheet(os.path.join(PREVIEW, 'mounted.png'), shots, 3)


def run():
    done = []
    if 'rider' in ONLY:
        ao, me = build_rider()
        export(os.path.join(ASSETS, 'rider.glb'), [ao, me])
        if PREVIEW:
            preview_asset('rider', ao, [me], 9, (0, 0, 3.2), [
                ('idle', [0]), ('walk', [0, 6, 12]), ('ride', [0, 3]),
                ('climb', [0, 6, 12]), ('attack', [6, 9, 15]),
                ('fall', [7, 14, 30]), ('death', [8, 16, 36])], closeup=(4.5, (0.3, 0, 5.0)))
        done.append('rider')
    if 'horse' in ONLY:
        ao, me, seat = build_horse()
        export(os.path.join(ASSETS, 'horse.glb'), [ao, me, seat])
        if PREVIEW:
            preview_asset('horse', ao, [me], 12, (0.3, 0, 3.4), [
                ('idle', [0, 30]), ('gallop', [0, 3, 6, 9]), ('death', [9, 22, 45])])
        done.append('horse')
    if PREVIEW and 'mounted' in ONLY | {'mounted'} and os.path.exists(os.path.join(ASSETS, 'rider.glb'))             and os.path.exists(os.path.join(ASSETS, 'horse.glb')) and ('horse' in ONLY or 'rider' in ONLY):
        preview_mounted()
    for kind, fn in (('pet', build_pet), ('voidwalker', build_voidwalker), ('imp', build_imp)):
        if kind in ONLY:
            r = fn()
            ao, me = r[0], r[1]
            export(os.path.join(ASSETS, '%s.glb' % kind), [ao, me] + list(r[2:]))
            if PREVIEW:
                preview_asset('pet_' + kind, ao, [me], 6, (0, 0, 1.6), [
                    ('idle', [0]), ('walk', [0, 3, 6]), ('attack', [5, 9]), ('death', [6, 15, 36 if kind == 'voidwalker' else 24])])
            done.append(kind)
    print('[riders] done', done)


if PREVIEW:
    PREVIEW = os.path.abspath(PREVIEW)
run()
