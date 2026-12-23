# The city's critters: critter_city_folk.glb (a townsperson) and critter_rat.glb.
#
#   blender --background --factory-startup --python the-endgame-is-3d/blender/critters_city.py [-- --preview <dir>]
#
# Each is ONE skinned mesh on a small armature, facing +X, origin at the feet, clips idle / walk / run / death.
# Rigid skinning (one bone per part), 30 fps, every bone keyed on every frame. See assets/README-city.md.

import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector, Matrix, Quaternion

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import common as C  # noqa: E402

ASSETS = C.ASSETS
FPS = 30
ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = ARGV[ARGV.index('--preview') + 1] if '--preview' in ARGV else None
AX = {'x': Vector((1, 0, 0)), 'y': Vector((0, 1, 0)), 'z': Vector((0, 0, 1))}


def euler(rot):
    rx, ry, rz = (math.radians(a) for a in rot)
    return Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X')


class Kit:
    def __init__(self, mats):
        self.mats = mats
        self.parts = []

    def _add(self, bm, m, bone, shade=1.0):
        me = bpy.data.meshes.new('part')
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new('part', me)
        bpy.context.scene.collection.objects.link(ob)
        spec = self.mats[m]
        me.materials.append(C.mat(m, spec[0], spec[1]))
        for p in me.polygons:
            p.use_smooth = True
        ob.vertex_groups.new(name=bone).add(list(range(len(me.vertices))), 1.0, 'REPLACE')
        zs = [v.co.z for v in me.vertices]
        z0, z1 = min(zs), max(zs)
        attr = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        for poly in me.polygons:
            for li in poly.loop_indices:
                v = me.vertices[me.loops[li].vertex_index]
                t = 0.5 + 0.5 * v.normal.z
                k = (0.74 + 0.26 * t ** 0.8) * shade
                attr.data[li].color = (k, k * 0.985, k * 0.96, 1.0)
        self.parts.append(ob)
        return ob

    def ball(self, c, r, m, bone, rot=(0, 0, 0), seg=(8, 6), shade=1.0):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=seg[0], v_segments=seg[1], radius=1.0)
        r = (r, r, r) if isinstance(r, (int, float)) else r
        bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ euler(rot) @ Matrix.Diagonal((r[0], r[1], r[2], 1)), verts=bm.verts)
        return self._add(bm, m, bone, shade)

    def tube(self, p0, p1, r0, r1, m, bone, seg=6, squash=(1, 1), shade=1.0):
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=seg, radius1=r0, radius2=max(r1, 1e-3), depth=d.length)
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        bmesh.ops.transform(bm, matrix=Matrix.Translation((p0 + p1) / 2) @ q.to_matrix().to_4x4() @ Matrix.Diagonal((squash[0], squash[1], 1, 1)),
                            verts=bm.verts)
        return self._add(bm, m, bone, shade)


def make_armature(name, bones):
    ad = bpy.data.armatures.new(name)
    ao = bpy.data.objects.new(name, ad)
    bpy.context.scene.collection.objects.link(ao)
    bpy.context.view_layer.objects.active = ao
    ao.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for n, h, t, p in bones:
        eb = ad.edit_bones.new(n)
        eb.head, eb.tail, eb.roll = h, t, 0
        if p:
            eb.parent = ad.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT')
    return ao


def skin(name, kit, ao):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in kit.parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = kit.parts[0]
    bpy.ops.object.join()
    ob = kit.parts[0]
    ob.name = ob.data.name = name + '_mesh'
    ca = ob.data.color_attributes
    ca.active_color = ca['Color']
    ca.render_color_index = ca.find('Color')
    ob.parent = ao
    ob.modifiers.new('Armature', 'ARMATURE').object = ao
    return ob


def apply_pose(ao, spec, prev):
    """spec: bone -> {'r': [(axis, deg), ...] in world axes, applied in order; 't': world offset; 's': scale}."""
    for pb in ao.pose.bones:
        s = spec.get(pb.name, {})
        rest = pb.bone.matrix_local.to_quaternion()
        q = Quaternion()
        for ax, deg in s.get('r', []):
            q = Quaternion(AX[ax], math.radians(deg)) @ q
        ql = rest.inverted() @ q @ rest
        if pb.name in prev and prev[pb.name].dot(ql) < 0:
            ql.negate()
        prev[pb.name] = ql.copy()
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = ql
        pb.location = pb.bone.matrix_local.to_3x3().inverted() @ Vector(s.get('t', (0, 0, 0)))
        sc = s.get('s', 1.0)
        if isinstance(sc, (int, float)):
            pb.scale = (sc, sc, sc)
        else:
            m = pb.bone.matrix_local.to_3x3()
            pb.scale = tuple(sum(abs(m[j][i]) * sc[j] for j in range(3)) for i in range(3))


CLIPS = {}


def clip(ao, name, frames, fn, loop=True):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    ao.animation_data_create()
    ao.animation_data.action = act
    prev = {}
    for f in range(frames + 1):
        apply_pose(ao, fn(f / frames), prev)
        for pb in ao.pose.bones:
            pb.keyframe_insert('rotation_quaternion', frame=f)
            pb.keyframe_insert('location', frame=f)
            pb.keyframe_insert('scale', frame=f)
    act.use_frame_range = True
    act.frame_start, act.frame_end = 0, frames
    act.use_cyclic = loop
    CLIPS.setdefault(ao.name, []).append((name, frames, loop))
    ao.animation_data.action = None
    return act


def rest(ao):
    apply_pose(ao, {}, {})


def export(path, objs):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
        export_materials='EXPORT', export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_normals=True,
        export_texcoords=False, export_extras=False, export_animations=True, export_animation_mode='ACTIONS',
        export_force_sampling=True, export_skins=True, export_def_bones=False, export_leaf_bone=False,
        export_anim_single_armature=True, export_reset_pose_bones=True, export_optimize_animation_size=True,
        export_anim_slide_to_zero=True, export_bake_animation=False, export_morph=False)


def S(t, ph=0.0):
    return math.sin((t - ph) * math.tau)


def ease(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def seq(t, pts):
    if t <= pts[0][0]:
        return pts[0][1]
    for (t0, v0), (t1, v1) in zip(pts, pts[1:]):
        if t <= t1:
            return v0 + (v1 - v0) * ease((t - t0) / (t1 - t0))
    return pts[-1][1]


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS


def report(name, ao, ob, path):
    zs = [v.co.z for v in ob.data.vertices]
    xs = [v.co.x for v in ob.data.vertices]
    print('CRITTER %s: %d tris, %d bones, x %.2f..%.2f, height %.2f, %d bytes, clips %s' % (
        name, sum(len(p.vertices) - 2 for p in ob.data.polygons), len(ao.data.bones), min(xs), max(xs), max(zs),
        os.path.getsize(path), ['%s %.2fs%s' % (c[0], c[1] / FPS, ' loop' if c[2] else '') for c in CLIPS[ao.name]]))


# ================================================================================================ the townsperson
#
# A small round-headed burgher, 5.2 tall: a belted tunic (cloth_main: the engine tints it to FOLK[col]), a soft cap,
# dark hose and boots, mitten hands. When scared it runs with both arms thrown up, as the 2D sprite does.

FOLK_MATS = {
    'cloth_main': ('#7a8a5a', 0.95), 'skin': ('#f0c29c', 0.9), 'hair': ('#4a3424', 0.95), 'cloth_dark': ('#4a4038', 0.95),
    'leather': ('#6b4528', 0.9), 'eye': ('#1d1712', 0.6), 'cloth_trim': ('#e8dcc0', 0.95),
}


def build_folk():
    reset()
    k = Kit(FOLK_MATS)
    # legs and boots
    for sd, s in (('L', 1), ('R', -1)):
        k.tube((0, s * 0.5, 1.7), (0, s * 0.5, 0.5), 0.42, 0.36, 'cloth_dark', 'leg_' + sd)
        k.ball((0.2, s * 0.5, 0.3), (0.62, 0.42, 0.32), 'leather', 'leg_' + sd, seg=(6, 4))
        # arms: sleeve and mitten
        k.tube((0, s * 1.15, 3.2), (0, s * 1.45, 2.0), 0.36, 0.3, 'cloth_main', 'arm_' + sd, shade=0.92)
        k.ball((0, s * 1.5, 1.8), 0.34, 'skin', 'arm_' + sd, seg=(6, 4))
    # tunic: a little bell, belted
    k.tube((0, 0, 1.45), (0, 0, 3.45), 1.22, 0.78, 'cloth_main', 'body', seg=8, squash=(0.9, 1.0))
    k.tube((0, 0, 2.2), (0, 0, 2.5), 1.1, 1.04, 'leather', 'body', seg=8, squash=(0.92, 1.02))
    k.tube((0, 0, 3.3), (0, 0, 3.6), 0.6, 0.5, 'cloth_trim', 'body', seg=6)
    # head, cap, eyes, nose
    k.ball((0.05, 0, 4.25), (0.92, 0.95, 0.9), 'skin', 'head', seg=(10, 7))
    k.ball((-0.12, 0, 4.62), (0.98, 1.0, 0.66), 'hair', 'head', seg=(8, 5))
    k.ball((-0.6, 0, 5.0), (0.5, 0.5, 0.4), 'cloth_main', 'head', seg=(6, 4), shade=0.85)
    for s in (1, -1):
        k.ball((0.86, s * 0.36, 4.3), (0.1, 0.14, 0.2), 'eye', 'head', seg=(10, 7))
    k.ball((0.98, 0, 4.08), 0.14, 'skin', 'head', seg=(5, 4), shade=0.9)
    bones = [
        ('root', (0, 0, 0), (0, 0, 0.6), None),
        ('body', (0, 0, 1.7), (0, 0, 3.4), 'root'),
        ('head', (0, 0, 3.5), (0, 0, 5.0), 'body'),
        ('arm_L', (0, 1.15, 3.2), (0, 1.15, 1.8), 'body'),
        ('arm_R', (0, -1.15, 3.2), (0, -1.15, 1.8), 'body'),
        ('leg_L', (0, 0.5, 1.7), (0, 0.5, 0.2), 'root'),
        ('leg_R', (0, -0.5, 1.7), (0, -0.5, 0.2), 'root'),
    ]
    ao = make_armature('city_folk', bones)
    ob = skin('city_folk', k, ao)

    # rotations are world-axis: +y pitch swings a hanging limb backward at its end (toward -x) for positive angles
    def idle(t):
        b = S(t) * 0.04
        return {'body': {'t': (0, 0, b), 'r': [('y', 2 * S(t))]}, 'head': {'r': [('z', 14 * S(t, 0.1)), ('y', -3 * S(t * 2))]},
                'arm_L': {'r': [('x', -4 + 3 * S(t))]}, 'arm_R': {'r': [('x', 4 - 3 * S(t))]}}

    def walk(t):
        a = 30 * S(t)
        return {'root': {'t': (0, 0, 0.12 * abs(S(t)))}, 'body': {'r': [('y', 4), ('z', 5 * S(t))]},
                'head': {'r': [('z', -4 * S(t))]},
                'leg_L': {'r': [('y', a)]}, 'leg_R': {'r': [('y', -a)]},
                'arm_L': {'r': [('y', -a * 0.8)]}, 'arm_R': {'r': [('y', a * 0.8)]}}

    def run(t):
        # panic: leaning forward, legs wheeling, both arms thrown straight up and waving
        a = 48 * S(t)
        return {'root': {'t': (0, 0, 0.3 * abs(S(t)))}, 'body': {'r': [('y', 14), ('z', 7 * S(t))]},
                'head': {'r': [('y', -16), ('z', -6 * S(t))]},
                'leg_L': {'r': [('y', a)]}, 'leg_R': {'r': [('y', -a)]},
                'arm_L': {'r': [('x', -138 + 18 * S(t * 2)), ('y', 10 * S(t))]},
                'arm_R': {'r': [('x', 138 + 18 * S(t * 2, 0.25)), ('y', -10 * S(t))]}}

    def death(t):
        # spins half round, falls on its back, arms flung out; the last frame is the corpse
        f = seq(t, [(0, 0), (0.25, -12), (0.7, 90), (0.8, 84), (1, 90)])
        return {'root': {'r': [('y', -f)], 't': (-seq(t, [(0, 0), (0.7, 1.6), (1, 1.6)]), 0, seq(t, [(0, 0), (0.3, 0.5), (0.7, 0.75), (1, 0.75)]))},
                'head': {'r': [('z', seq(t, [(0, 0), (1, 25)]))]},
                'arm_L': {'r': [('x', -seq(t, [(0, 0), (0.4, 150), (0.7, 80), (1, 95)]))]},
                'arm_R': {'r': [('x', seq(t, [(0, 0), (0.4, 140), (0.7, 60), (1, 70)]))]},
                'leg_L': {'r': [('x', -seq(t, [(0, 0), (1, 14)])), ('y', seq(t, [(0, 0), (0.4, 40), (1, 6)]))]},
                'leg_R': {'r': [('x', seq(t, [(0, 0), (1, 10)])), ('y', seq(t, [(0, 0), (0.4, -30), (1, -4)]))]}}
    clip(ao, 'idle', 60, idle)
    clip(ao, 'walk', 18, walk)
    clip(ao, 'run', 12, run)
    clip(ao, 'death', 20, death, loop=False)
    rest(ao)
    path = os.path.join(ASSETS, 'critter_city_folk.glb')
    export(path, [ao, ob])
    report('city_folk', ao, ob, path)
    return ao, ob


# ================================================================================================ the rat
#
# A plump street rat about 3.4 long plus a long pink tail; fur is material `fur` (the engine tints it black or brown).

RAT_MATS = {'fur': ('#6a5038', 0.95), 'skin': ('#d9a0a0', 0.9), 'eye': ('#120e0c', 0.5), 'tooth': ('#f4efe2', 0.8)}


def build_rat():
    reset()
    k = Kit(RAT_MATS)
    k.ball((-0.2, 0, 0.72), (1.25, 0.78, 0.68), 'fur', 'body', seg=(8, 6))
    k.ball((-0.95, 0, 0.7), (0.72, 0.72, 0.62), 'fur', 'body', seg=(8, 5), shade=0.94)
    k.ball((0.95, 0, 0.72), (0.62, 0.5, 0.46), 'fur', 'head', seg=(8, 5))
    k.tube((1.2, 0, 0.68), (1.85, 0, 0.56), 0.36, 0.1, 'fur', 'head', seg=6, shade=1.05)
    k.ball((1.9, 0, 0.56), 0.13, 'skin', 'head', seg=(5, 4))
    for s in (1, -1):
        k.ball((0.78, s * 0.42, 1.14), (0.1, 0.3, 0.32), 'skin', 'head', rot=(s * 25, 0, 0), seg=(6, 4))
        k.ball((1.34, s * 0.27, 0.86), 0.09, 'eye', 'head', seg=(8, 6))
        k.ball((0.55, s * 0.5, 0.14), (0.3, 0.16, 0.14), 'skin', 'legs_F', seg=(5, 3))
        k.ball((-0.9, s * 0.58, 0.14), (0.36, 0.18, 0.14), 'skin', 'legs_B', seg=(5, 3))
    k.tube((-1.5, 0, 0.5), (-2.7, 0, 0.3), 0.17, 0.12, 'skin', 'tail1', seg=5)
    k.tube((-2.7, 0, 0.3), (-4.0, 0, 0.42), 0.12, 0.04, 'skin', 'tail2', seg=5)
    bones = [
        ('root', (0, 0, 0), (0, 0, 0.4), None),
        ('body', (-0.2, 0, 0.4), (-0.2, 0, 1.2), 'root'),
        ('head', (0.6, 0, 0.7), (0.6, 0, 1.3), 'body'),
        ('tail1', (-1.5, 0, 0.5), (-1.5, 0, 1.0), 'body'),
        ('tail2', (-2.7, 0, 0.3), (-2.7, 0, 0.8), 'tail1'),
        ('legs_F', (0.55, 0, 0.3), (0.55, 0, 0.7), 'root'),
        ('legs_B', (-0.9, 0, 0.3), (-0.9, 0, 0.7), 'root'),
    ]
    ao = make_armature('rat', bones)
    ob = skin('rat', k, ao)

    def idle(t):       # sits, sniffs, the tail curls
        sn = max(0.0, S(t * 3)) * (1 if t < 0.5 else 0.2)
        return {'body': {'r': [('y', -6 - 4 * sn)], 's': 1 + 0.02 * S(t * 2)}, 'head': {'r': [('y', -14 * sn), ('z', 16 * S(t))]},
                'tail1': {'r': [('z', 16 * S(t))]}, 'tail2': {'r': [('z', 24 * S(t, 0.15))]}}

    def walk(t):
        return {'root': {'t': (0, 0, 0.05 * abs(S(t)))}, 'body': {'r': [('z', 4 * S(t))]}, 'head': {'r': [('z', -5 * S(t))]},
                'legs_F': {'t': (0.25 * S(t), 0, 0.06 * max(0, S(t, 0.25)))}, 'legs_B': {'t': (-0.25 * S(t), 0, 0.06 * max(0, -S(t, 0.25)))},
                'tail1': {'r': [('z', 12 * S(t, 0.2))]}, 'tail2': {'r': [('z', 18 * S(t, 0.35))]}}

    def run(t):        # scurry: the body stretches and bunches, the tail streams out
        st = 1 + 0.16 * S(t)
        return {'root': {'t': (0, 0, 0.14 * max(0, S(t)))}, 'body': {'s': (st, 1 / st ** 0.5, 1 / st ** 0.5), 'r': [('y', 6 * S(t, 0.2))]},
                'head': {'r': [('y', 6 - 6 * S(t))], 't': (0.12 * S(t), 0, 0)},
                'legs_F': {'t': (0.5 * S(t), 0, 0.1)}, 'legs_B': {'t': (-0.5 * S(t), 0, 0.1)},
                'tail1': {'r': [('y', -12 + 6 * S(t)), ('z', 6 * S(t * 2))]}, 'tail2': {'r': [('y', -8 * S(t, 0.2)), ('z', 10 * S(t * 2, 0.2))]}}

    def death(t):      # flips onto its back, feet up
        f = seq(t, [(0, 0), (0.6, 190), (0.8, 172), (1, 180)])
        return {'root': {'r': [('x', f)], 't': (0, 0, seq(t, [(0, 0), (0.35, 1.3), (0.7, 1.35), (1, 1.35)]))},
                'head': {'r': [('z', seq(t, [(0, 0), (1, -20)]))]},
                'legs_F': {'t': (0, 0, -seq(t, [(0, 0), (1, 0.25)]))}, 'legs_B': {'t': (0, 0, -seq(t, [(0, 0), (1, 0.25)]))},
                'tail1': {'r': [('z', seq(t, [(0, 0), (1, 30)]))]}, 'tail2': {'r': [('z', seq(t, [(0, 0), (1, 40)]))]}}
    clip(ao, 'idle', 60, idle)
    clip(ao, 'walk', 12, walk)
    clip(ao, 'run', 8, run)
    clip(ao, 'death', 14, death, loop=False)
    rest(ao)
    path = os.path.join(ASSETS, 'critter_rat.glb')
    export(path, [ao, ob])
    report('rat', ao, ob, path)
    return ao, ob


# ================================================================================================ previews

def preview(name, ao, ob, shots, size, tint=None):
    """Key poses side by side at the game's 52 degree camera (copies of the posed mesh, baked)."""
    sc = bpy.context.scene
    made = []
    dg = None
    for i, (cl, fr) in enumerate(shots):
        ao.animation_data.action = bpy.data.actions[cl]
        try:
            ao.animation_data.action_slot = ao.animation_data.action.slots[0]
        except Exception:
            pass
        sc.frame_set(fr)
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        cp = bpy.data.objects.new('pose%d' % i, me)
        sc.collection.objects.link(cp)
        cp.location = (i * size * 1.5, 0, 0)
        made.append(cp)
    ao.animation_data.action = None
    ob.hide_render = True
    for o in made:
        for slot in o.material_slots:
            m = slot.material
            if tint and m.name in tint:
                m2 = m.copy()
                m2.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = C.hex_rgb(tint[m.name])
                slot.material = C.toon_material(m2, name='toon_tint_' + m.name)
            else:
                slot.material = C.toon_material(m)
    n = len(shots)
    import bmesh as _b
    bm = _b.new()
    vs = [bm.verts.new(p) for p in ((-size * 3, -size * 4, 0), (n * size * 1.5 + size * 2, -size * 4, 0), (n * size * 1.5 + size * 2, size * 4, 0), (-size * 3, size * 4, 0))]
    bm.faces.new(vs)
    g = C.mesh_obj('ground', bm, [C.mat('ground_c', '#7d7a76', 1.0)])
    C.paint(g, lambda co, nn, p: (1, 1, 1))
    g.material_slots[0].material = C.toon_material(g.material_slots[0].material)
    sc.render.engine = 'BLENDER_EEVEE'
    width = n * size * 1.5 + size * 0.5
    sc.render.resolution_x, sc.render.resolution_y = 1800, int(1800 * (size * 2.4) / width)
    sc.view_settings.view_transform = 'Standard'
    C.look_dev_world('#cfe0ea')
    ld = bpy.data.lights.new('sun', 'SUN')
    ld.energy = 3.4
    so = bpy.data.objects.new('sun', ld)
    sc.collection.objects.link(so)
    so.rotation_euler = Vector((0.55, 0.5, -0.75)).to_track_quat('-Z', 'Y').to_euler()
    cd = bpy.data.cameras.new('cam')
    cd.type = 'ORTHO'
    cd.ortho_scale = width
    co = bpy.data.objects.new('cam', cd)
    sc.collection.objects.link(co)
    p = math.radians(52)
    off = Vector((0, -math.cos(p), math.sin(p))) * 200
    co.location = Vector(((n - 1) * size * 0.75, 0, size * 0.45)) + off
    co.rotation_euler = (-off).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = co
    sc.render.filepath = os.path.join(PREVIEW, name + '.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', sc.render.filepath)


def main():
    ao, ob = build_folk()
    if PREVIEW:
        preview('critter_city_folk', ao, ob, [('idle', 0), ('walk', 4), ('walk', 13), ('run', 3), ('run', 9), ('death', 8), ('death', 20)],
                6.0, tint={'cloth_main': '#3a5a7a'})
    ao, ob = build_rat()
    if PREVIEW:
        preview('critter_rat', ao, ob, [('idle', 0), ('idle', 8), ('walk', 3), ('run', 2), ('run', 6), ('death', 6), ('death', 14)], 5.0)


if __name__ == '__main__':
    main()
