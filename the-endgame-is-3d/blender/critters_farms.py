# Level 3, THE FARMS: the livestock (cow, pig, chicken). The necromancer's bone cow / bone pig are adds and are built
# by adds.py (add_skel_cow.glb, add_skel_pig.glb), not here.
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender/critters_farms.py [-- [--preview <dir>] [--only cow,pig,chicken]]
#
# Writes assets/critter_cow.glb, critter_pig.glb, critter_chicken.glb: one
# skinned mesh + one armature each, clips as separate actions. With --preview <dir> it also renders a turnaround and
# the clips' key poses. env_farms.py imports static_poses() from here for the rigid corpse / chicken meshes.
#
# Built like riders.py: soft primitives, each rigidly weighted to one bone, joined into one mesh. Poses are rotations
# about the armature's REST axes (+X forward, +Y left, +Z up): ('y', +30) = pitch nose-down / swing a hanging limb
# back, ('x', +30) = roll to the right side... applied in order; 't' is an offset in rest space.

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
TAU = math.tau

ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(name, default=None):
    return ARGV[ARGV.index(name) + 1] if name in ARGV and ARGV.index(name) + 1 < len(ARGV) else default


ALL = ['cow', 'pig', 'chicken']


# ------------------------------------------------------------------------------------------------ scene + materials

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS


def hex_rgb(h, a=1.0):
    h = h.lstrip('#')
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (lin[0], lin[1], lin[2], a)


def mat(name, color, rough=0.9, emit=None, strength=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = hex_rgb(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = 0.0
    if emit:
        b.inputs['Emission Color'].default_value = hex_rgb(emit)
        b.inputs['Emission Strength'].default_value = strength
    m.diffuse_color = hex_rgb(color)
    m['base_hex'] = color
    return m


def euler(rot):
    rx, ry, rz = (math.radians(a) for a in rot)
    return Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X')


class Kit:
    """Collects primitive parts, each with one material and one bone. `tf` maps every point (and radius) so one
    builder can make two sizes of the same animal."""

    def __init__(self, mats, tf=None, rs=1.0):
        self.mats = mats
        self.parts = []
        self.tf = tf or (lambda p: Vector(p))
        self.rs = rs

    def _mat(self, m):
        spec = self.mats[m]
        return mat(m, spec[0], **spec[1]) if isinstance(spec, tuple) else mat(m, spec)

    def _add(self, bm, m, bone, flat=False, tint=1.0):
        me = bpy.data.meshes.new('part')
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new('part', me)
        bpy.context.scene.collection.objects.link(ob)
        me.materials.append(self._mat(m))
        for p in me.polygons:
            p.use_smooth = not flat
        ob.vertex_groups.new(name=bone).add(list(range(len(me.vertices))), 1.0, 'REPLACE')
        ob['tint'] = tint if isinstance(tint, (int, float)) else list(tint)
        self.parts.append(ob)
        return ob

    def ball(self, c, r, m, bone, rot=(0, 0, 0), seg=(10, 6), flat=False, tint=1.0, on=None):
        bm = bmesh.new()
        eyecap.unit(bm, seg, on)
        r = (r, r, r) if isinstance(r, (int, float)) else r
        c0, c1 = self.tf(c), self.tf(Vector(c) + Vector(r))
        rr = [abs(c1[i] - c0[i]) for i in range(3)]
        M = Matrix.Translation(c0) @ euler(rot) @ Matrix.Diagonal((rr[0], rr[1], rr[2], 1))
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
        return self._add(bm, m, bone, flat, tint)

    def box(self, c, h, m, bone, rot=(0, 0, 0), flat=True, tint=1.0):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=2.0)
        c0, c1 = self.tf(c), self.tf(Vector(c) + Vector(h))
        hh = [abs(c1[i] - c0[i]) for i in range(3)]
        M = Matrix.Translation(c0) @ euler(rot) @ Matrix.Diagonal((hh[0], hh[1], hh[2], 1))
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
        return self._add(bm, m, bone, flat, tint)

    def tube(self, p0, p1, r0, r1, m, bone, seg=6, squash=(1, 1), flat=False, caps=True, tint=1.0):
        p0, p1 = self.tf(p0), self.tf(p1)
        d = p1 - p0
        L = d.length
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=seg, radius1=r0 * self.rs, radius2=max(r1 * self.rs, 1e-4), depth=L)
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        M = Matrix.Translation((p0 + p1) / 2) @ q.to_matrix().to_4x4() @ Matrix.Diagonal((squash[0], squash[1], 1, 1))
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
        if r1 <= 1e-4:
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-3)
        return self._add(bm, m, bone, flat, tint)

    def cone(self, p0, p1, r0, m, bone, seg=5, squash=(1, 1), flat=False, tint=1.0):
        return self.tube(p0, p1, r0, 0.0, m, bone, seg=seg, squash=squash, flat=flat, tint=tint)

    def spots(self, ob, m, blobs):
        """Give the faces of a part that fall inside any blob (centre, radius) a second material (coat patches)."""
        me = ob.data
        me.materials.append(self._mat(m))
        for p in me.polygons:
            c = p.center
            for bc, br in blobs:
                if (c - Vector(bc)).length < br:
                    p.material_index = 1
                    break


def make_armature(name, bones):
    ad = bpy.data.armatures.new(name)
    ao = bpy.data.objects.new(name, ad)
    bpy.context.scene.collection.objects.link(ao)
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = ao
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


def paint_parts(kit, under=0.74, top=1.04):
    """COLOR_0: near-white, lighter where a part looks up, a touch darker and cooler underneath (a painted belly
    shadow), times the part's tint."""
    for ob in kit.parts:
        me = ob.data
        tint = ob['tint']
        tint = (tint, tint, tint) if isinstance(tint, (int, float)) else tuple(tint)
        attr = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        for poly in me.polygons:
            for li in poly.loop_indices:
                v = me.vertices[me.loops[li].vertex_index]
                n = v.normal if poly.use_smooth else poly.normal
                t = 0.5 + 0.5 * n.z
                k = under + (top - under) * (t ** 0.8)
                attr.data[li].color = (k * tint[0], k * 0.985 * tint[1], k * 0.95 * tint[2], 1.0)


def skin(name, kit, ao):
    paint_parts(kit)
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


# ------------------------------------------------------------------------------------------------ poses + clips

AX = {'x': Vector((1, 0, 0)), 'y': Vector((0, 1, 0)), 'z': Vector((0, 0, 1))}


def R(rots):
    q = Quaternion()
    for ax, deg in rots:
        q = Quaternion(AX[ax], math.radians(deg)) @ q
    return q


def apply_pose(ao, spec, prev=None):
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
        pb.scale = (sc, sc, sc)


def channelbag_fcurves(act):
    out = []
    for layer in act.layers:
        for strip in layer.strips:
            for cb in strip.channelbags:
                out.extend(cb.fcurves)
    return out


CLIPS = {}
ACTIONS = {}


def clip(ao, name, frames, keys, loop=True):
    """keys: list of (frame, spec) or f(u) -> spec sampled every frame (u = 0..1). Loops: frame `frames` == frame 0."""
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
    ACTIONS[(ao.name, name)] = (act, keys)
    ao.animation_data.action = None
    return act


def settle(ao, me_ob, spec):
    """Shift a lying pose up or down so its lowest point just rests on the ground (z = 0)."""
    apply_pose(ao, spec)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    ev = me_ob.evaluated_get(dg)
    me = ev.to_mesh()
    zmin = min((ev.matrix_world @ v.co).z for v in me.vertices)
    ev.to_mesh_clear()
    out = dict(spec)
    r = dict(out.get('root', {}))
    t = r.get('t', (0, 0, 0))
    r['t'] = (t[0], t[1], t[2] - zmin)
    out['root'] = r
    apply_pose(ao, {})
    return out


def merge(*specs):
    out = {}
    for s in specs:
        for bn, e in s.items():
            cur = out.setdefault(bn, {})
            if 'r' in e:
                cur['r'] = list(cur.get('r', [])) + list(e['r'])
            if 't' in e:
                ct = cur.get('t', (0, 0, 0))
                cur['t'] = tuple(ct[i] + e['t'][i] for i in range(3))
            if 's' in e:
                cur['s'] = e['s']
    return out


def S(t, ph=0.0):
    return math.sin((t - ph) * TAU)


def ease(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def seq(t, pts):
    if t <= pts[0][0]:
        return pts[0][1]
    for (t0, v0), (t1, v1) in zip(pts, pts[1:]):
        if t <= t1:
            return v0 + (v1 - v0) * ease((t - t0) / (t1 - t0) if t1 > t0 else 1)
    return pts[-1][1]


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
    print('[critters] wrote', path, os.path.getsize(path), 'bytes')


def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def report(name, ao, me_ob):
    xs = [v.co.x for v in me_ob.data.vertices]
    ys = [v.co.y for v in me_ob.data.vertices]
    zs = [v.co.z for v in me_ob.data.vertices]
    print('[critters] %s: %d tris, %d bones, x %.2f..%.2f y %.2f..%.2f z %.2f..%.2f, mats %s, clips %s' % (
        name, tri_count(me_ob), len(ao.data.bones), min(xs), max(xs), min(ys), max(ys), min(zs), max(zs),
        [m.name for m in me_ob.data.materials], ['%s %d%s' % (c[0], c[1], '' if c[2] else ' once') for c in CLIPS.get(ao.name, [])]))


# ================================================================================================ COW
#
# A round, sleepy storybook cow: barrel body, big head with a wide pink muzzle, stubby horns, floppy ears, dark eyes
# with a glint, a pale forelock, pink udder, tufted tail. 11 long, 4 wide, 7.4 to the horn tips.
# Coat: `fur` (base), `fur_spot` (patches, forelock), `fur_head` (the head), `fur_dark` (tail tuft). The engine picks
# the coat by seed by recolouring those four (README-farms.md has the table: brown, and black-and-white).

COW_MATS = {'fur': '#a06a43', 'fur_spot': '#f0e8d4', 'fur_head': '#a06a43', 'fur_dark': '#4a2c1c', 'muzzle': '#e2a493',
            'horn': '#ece0c0', 'hoof': '#4a3028', 'nostril': '#1d1712', 'eye': '#1d1712',
            'eye_hi': ('#ffffff', {'emit': '#ffffff', 'strength': 0.6})}
COW_LEGS = {'FL': (2.1, 1.05), 'FR': (2.1, -1.05), 'HL': (-3.0, 1.05), 'HR': (-3.0, -1.05)}
COW_PATCH = [((-1.6, 1.5, 5.0), 1.35), ((0.9, -1.6, 4.4), 1.25), ((-3.7, -1.0, 4.7), 1.15), ((2.7, 1.3, 4.9), 0.95),
             ((-0.3, -0.3, 5.9), 0.75), ((-3.2, 1.7, 3.3), 0.9), ((-1.6, -1.9, 3.2), 0.8)]


def quad_bones(legs, body, neck, head, tail, leg_z, jaw=None):
    bones = [('root', (0, 0, 0), (0, 0, 0.6), None),
             ('body', body[0], body[1], 'root'),
             ('neck', neck[0], neck[1], 'body'),
             ('head', head[0], head[1], 'neck'),
             ('tail', tail[0], tail[1], 'body')]
    if jaw:
        bones.append(('jaw', jaw[0], jaw[1], 'head'))
    for n, (x, y) in legs.items():
        bones.append(('leg_' + n, (x, y, leg_z), (x, y, 0.05), 'body'))
    return bones


def quad_clips(ao, me_ob, P):
    """idle / graze / walk / run / death for a four-legged grazer. P holds the sizes that differ between cow and pig."""
    sw, rn = P['walk_swing'], P['run_swing']
    legs = ['FL', 'FR', 'HL', 'HR']

    def idle(t):
        return {'body': {'t': (0, 0, 0.05 * P['k'] * S(t)), 'r': [('y', 0.6 * S(t))]},
                'neck': {'r': [('y', 3 * S(t, 0.1)), ('z', 7 * S(t, 0.3))]},
                'head': {'r': [('z', 6 * S(t, 0.35)), ('x', 5 * seq(t, [(0, 0), (0.55, 0), (0.62, 1), (0.72, 0), (1, 0)]))]},
                'tail': {'r': [('x', 16 * S(t * 2)), ('y', 4)]}}
    clip(ao, 'idle', 90, idle)

    if P.get('graze'):
        def graze(t):
            chew = S(t * 6)
            return {'body': {'r': [('y', 5)], 't': (0, 0, -0.08)},
                    'neck': {'r': [('y', P['graze'][0] + 3 * S(t)), ('z', 6 * S(t, 0.2))]},
                    'head': {'r': [('y', P['graze'][1] + 4 * chew), ('z', 5 * S(t, 0.3))]},
                    'leg_FL': {'r': [('y', -6)]}, 'leg_FR': {'r': [('y', 4)]},
                    'tail': {'r': [('x', 22 * S(t * 2, 0.2)), ('y', 5)]}}
        clip(ao, 'graze', 90, graze)

    def walk(t):
        out = {'root': {'t': (0, 0, 0.07 * P['k'] * abs(S(t)))},
               'body': {'r': [('x', 2.0 * S(t)), ('y', 1.2 * S(t * 2))]},
               'neck': {'r': [('y', 5 + 4 * S(t * 2, 0.1))]}, 'head': {'r': [('y', -2 * S(t * 2, 0.2))]},
               'tail': {'r': [('x', 12 * S(t)), ('y', 4)]}}
        for n, p in {'FL': 0.0, 'HR': 0.08, 'FR': 0.5, 'HL': 0.58}.items():
            out['leg_' + n] = {'r': [('y', -sw * S(t, p))], 't': (0, 0, 0.12 * P['k'] * max(0.0, S(t, p + 0.25)))}
        return out
    clip(ao, 'walk', P['walk_frames'], walk)

    def run(t):
        out = {'root': {'t': (0, 0, 0.3 * P['k'] * max(0.0, S(t, 0.1)))},
               'body': {'r': [('y', 6 * S(t, 0.15))]},
               'neck': {'r': [('y', -10 - 5 * S(t, 0.2))]}, 'head': {'r': [('y', 6 * S(t, 0.3))]},
               'tail': {'r': [('y', -55 + 12 * S(t * 2))]}}
        for n, p in {'FL': 0.0, 'FR': 0.1, 'HL': 0.5, 'HR': 0.6}.items():
            out['leg_' + n] = {'r': [('y', -rn * S(t, p))], 't': (0, 0, 0.2 * P['k'] * max(0.0, S(t, p + 0.25)))}
        return out
    clip(ao, 'run', P['run_frames'], run)

    base = idle(0)
    roll = P['roll']
    cz = P['cz']
    rad = math.radians(roll)
    # rolling about the root's X by `roll` swings the belly line (0, 0, cz) round; shift so the carcass stays on the origin
    ty, tz = cz * math.sin(rad), -cz * math.cos(rad) + P['half_w'] * 0.95
    side = {'root': {'r': [('x', roll)], 't': (0, ty, tz)},
            'neck': {'r': [('x', -42), ('y', -12)]}, 'head': {'r': [('x', -24), ('y', -10)]},
            'tail': {'r': [('y', 40)]},
            'leg_FL': {'r': [('y', -24), ('x', -10)]}, 'leg_FR': {'r': [('y', -8), ('x', 16)]},
            'leg_HL': {'r': [('y', 26), ('x', -10)]}, 'leg_HR': {'r': [('y', 10), ('x', 16)]}}
    side = settle(ao, me_ob, side)
    ty, tz = side['root']['t'][1], side['root']['t'][2]
    stagger = {'root': {'r': [('x', roll * 0.22)], 't': (0, ty * 0.15, 0.25 * P['k'])},
               'neck': {'r': [('y', -25)]}, 'head': {'r': [('y', -15)]},
               'leg_FL': {'r': [('y', -30)]}, 'leg_FR': {'r': [('y', 20)]}, 'leg_HL': {'r': [('y', 20)]}, 'leg_HR': {'r': [('y', -20)]},
               'tail': {'r': [('y', -60)]}}
    bounce = merge(side, {'root': {'t': (0, 0, 0.3 * P['k'])}, 'leg_FL': {'r': [('y', -12)]}, 'leg_HL': {'r': [('y', 12)]}})
    clip(ao, 'death', 26, [(0, base), (5, stagger), (13, side), (17, bounce), (21, side), (26, side)], loop=False)
    return side


def build_cow():
    bones = quad_bones(COW_LEGS, ((-1.6, 0, 4.0), (1.4, 0, 4.0)), ((2.5, 0, 4.5), (3.8, 0, 5.3)), ((3.8, 0, 5.3), (5.3, 0, 5.2)),
                       ((-4.3, 0, 4.95), (-4.8, 0, 3.0)), 3.0)
    ao = make_armature('cow', bones)
    k = Kit(COW_MATS)
    for ob in (k.ball((-0.7, 0, 3.95), (3.5, 1.95, 1.85), 'fur', 'body', seg=(12, 7)),
               k.ball((1.75, 0, 3.95), (1.9, 1.85, 1.9), 'fur', 'body', seg=(8, 5)),
               k.ball((-3.0, 0, 4.1), (1.7, 1.88, 1.75), 'fur', 'body', seg=(8, 5)),
               k.tube((2.5, 0, 4.4), (4.1, 0, 5.4), 1.3, 1.0, 'fur', 'neck', seg=8)):
        k.spots(ob, 'fur_spot', COW_PATCH)
    # head
    k.ball((4.5, 0, 5.6), (1.3, 1.18, 1.12), 'fur_head', 'head', seg=(8, 6))
    k.ball((5.5, 0, 5.08), (0.78, 0.95, 0.7), 'muzzle', 'head', seg=(8, 5))
    k.ball((4.55, 0, 6.6), (0.6, 0.55, 0.36), 'fur_spot', 'head', seg=(6, 4))          # forelock
    for s in (1, -1):
        k.ball((6.05, 0.36 * s, 5.25), (0.1, 0.13, 0.13), 'nostril', 'head', seg=(6, 4))     # nostril
        k.ball((5.08, 0.9 * s, 5.95), (0.17, 0.14, 0.24), 'eye', 'head', seg=(10, 7))
        k.ball((5.08, 0.9 * s, 5.95), (0.17, 0.14, 0.24), 'eye_hi', 'head', on=((0.72, 0.5 * s, 0.48), 19))
        k.ball((4.0, 1.55 * s, 5.85), (0.36, 0.78, 0.2), 'fur_head', 'head', rot=(-18 * s, 0, -12 * s), seg=(5, 4))
        k.cone((4.3, 0.62 * s, 6.45), (4.65, 1.15 * s, 7.4), 0.27, 'horn', 'head', seg=5)
    # legs and hooves
    for n, (x, y) in COW_LEGS.items():
        k.tube((x, y, 3.1), (x, y, 0.6), 0.64, 0.5, 'fur', 'leg_' + n, seg=5, tint=0.93)
        k.tube((x, y, 0.62), (x + 0.05, y, 0.0), 0.56, 0.62, 'hoof', 'leg_' + n, seg=5)
    k.ball((-2.0, 0, 2.3), (0.95, 0.85, 0.6), 'muzzle', 'body', seg=(6, 4))            # udder
    k.tube((-4.3, 0, 5.0), (-4.9, 0, 2.7), 0.2, 0.13, 'fur', 'tail', seg=5)
    k.ball((-4.95, 0, 2.35), (0.32, 0.32, 0.52), 'fur_dark', 'tail', seg=(5, 3))
    me_ob = skin('cow', k, ao)
    P = dict(k=1.0, walk_swing=24, run_swing=40, walk_frames=24, run_frames=12, graze=(62, 22), roll=118, cz=3.95, half_w=1.95)
    final = quad_clips(ao, me_ob, P)
    report('cow', ao, me_ob)
    return ao, me_ob, final


# ================================================================================================ PIG
#
# A plump pink pig: one round body, a big head with a flat snout, floppy forward ears, a curl of a tail, short legs
# on dark trotters. 7.4 long, 3.3 wide, 3.7 tall.

PIG_MATS = {'skin': '#f4b0a8', 'snout': '#de8c88', 'hoof': '#4a3028', 'nostril': '#1d1712', 'eye': '#1d1712',
            'eye_hi': ('#ffffff', {'emit': '#ffffff', 'strength': 0.6})}
PIG_LEGS = {'FL': (1.35, 0.8), 'FR': (1.35, -0.8), 'HL': (-1.7, 0.8), 'HR': (-1.7, -0.8)}


def build_pig():
    bones = quad_bones(PIG_LEGS, ((-1.2, 0, 2.2), (0.9, 0, 2.2)), ((1.3, 0, 2.3), (1.9, 0, 2.35)), ((1.9, 0, 2.35), (3.2, 0, 2.3)),
                       ((-2.9, 0, 2.7), (-3.5, 0, 3.3)), 1.4)
    ao = make_armature('pig', bones)
    k = Kit(PIG_MATS)
    k.ball((-0.35, 0, 2.2), (2.7, 1.65, 1.6), 'skin', 'body', seg=(12, 8))
    k.ball((-1.6, 0, 2.3), (1.5, 1.6, 1.55), 'skin', 'body', seg=(8, 5))
    k.ball((1.35, 0, 2.25), (1.3, 1.45, 1.4), 'skin', 'neck', seg=(8, 5))
    k.ball((2.35, 0, 2.4), (1.25, 1.25, 1.2), 'skin', 'head', seg=(10, 6))
    k.tube((3.15, 0, 2.25), (3.9, 0, 2.18), 0.66, 0.6, 'snout', 'head', seg=8)
    for s in (1, -1):
        k.ball((3.92, 0.22 * s, 2.2), (0.06, 0.1, 0.14), 'nostril', 'head', seg=(6, 4))
        k.ball((3.2, 0.78 * s, 2.85), (0.13, 0.12, 0.18), 'eye', 'head', seg=(10, 7))
        k.ball((3.2, 0.78 * s, 2.85), (0.13, 0.12, 0.18), 'eye_hi', 'head', on=((0.72, 0.5 * s, 0.48), 19))
        k.ball((2.7, 0.95 * s, 3.25), (0.62, 0.42, 0.16), 'snout', 'head', rot=(-25 * s, 22, 18 * s), seg=(5, 4))
    for n, (x, y) in PIG_LEGS.items():
        k.tube((x, y, 1.5), (x, y, 0.3), 0.5, 0.38, 'skin', 'leg_' + n, seg=6, tint=0.94)
        k.tube((x, y, 0.32), (x + 0.04, y, 0.0), 0.4, 0.42, 'hoof', 'leg_' + n, seg=6)
    # curly tail
    pts = [(-2.95, 0, 2.6), (-3.45, 0.22, 2.95), (-3.55, -0.2, 3.3), (-3.2, 0.05, 3.55)]
    for a, c in zip(pts, pts[1:]):
        k.tube(a, c, 0.15, 0.12, 'skin', 'tail', seg=4)
    me_ob = skin('pig', k, ao)
    P = dict(k=0.6, walk_swing=28, run_swing=44, walk_frames=16, run_frames=10, graze=(30, 22), roll=112, cz=2.2, half_w=1.65)
    final = quad_clips(ao, me_ob, P)
    report('pig', ao, me_ob)
    return ao, me_ob, final


# ================================================================================================ CHICKEN
#
# A white hen: teardrop body, perky tail fan, red comb and wattle, yellow beak and legs, folded grey-cream wings
# that open when she runs. 4.3 long, 2.3 wide, 4 tall.

HEN_MATS = {'feather': '#f6f1e2', 'feather_dark': '#d2c9b2', 'comb': '#d8473a', 'beak': '#e8b83a', 'eye': '#1d1712'}


def build_chicken():
    bones = [('root', (0, 0, 0), (0, 0, 0.4), None),
             ('body', (-0.5, 0, 1.4), (0.5, 0, 1.4), 'root'),
             ('head', (0.65, 0, 1.85), (1.1, 0, 2.7), 'body'),
             ('tail', (-0.8, 0, 1.6), (-1.6, 0, 2.6), 'body'),
             ('wing_L', (0.2, 0.7, 1.85), (-0.6, 0.85, 1.5), 'body'),
             ('wing_R', (0.2, -0.7, 1.85), (-0.6, -0.85, 1.5), 'body'),
             ('leg_L', (0.0, 0.36, 0.8), (0.0, 0.36, 0.05), 'body'),
             ('leg_R', (0.0, -0.36, 0.8), (0.0, -0.36, 0.05), 'body')]
    HS = 1.15          # drawn a little over life size so a hen still reads from the game camera
    bones = [(n, tuple(Vector(h) * HS), tuple(Vector(t) * HS), p) for n, h, t, p in bones]
    ao = make_armature('chicken', bones)
    k = Kit(HEN_MATS, tf=lambda p: Vector(p) * HS, rs=HS)
    k.ball((-0.15, 0, 1.38), (1.08, 0.82, 0.86), 'feather', 'body', seg=(8, 6))
    k.ball((0.45, 0, 1.55), (0.72, 0.7, 0.76), 'feather', 'body', seg=(8, 5))
    k.cone((-0.75, 0, 1.55), (-1.75, 0, 2.8), 0.62, 'feather_dark', 'tail', seg=6, squash=(0.5, 1))
    k.cone((-0.7, 0, 1.4), (-1.55, 0, 2.2), 0.5, 'feather', 'tail', seg=5, squash=(0.6, 1))
    k.tube((0.7, 0, 1.85), (1.05, 0, 2.6), 0.4, 0.32, 'feather', 'head', seg=6)
    k.ball((1.15, 0, 2.78), (0.46, 0.42, 0.44), 'feather', 'head', seg=(8, 5))
    for i, (x, z, r) in enumerate([(0.92, 3.18, 0.15), (1.14, 3.27, 0.19), (1.36, 3.17, 0.15)]):
        k.ball((x, 0, z), (r, r * 0.6, r * 1.1), 'comb', 'head', seg=(4, 3))
    k.ball((1.5, 0, 2.45), (0.12, 0.1, 0.2), 'comb', 'head', seg=(4, 3))
    k.cone((1.5, 0, 2.78), (2.0, 0, 2.66), 0.17, 'beak', 'head', seg=4)
    for s in (1, -1):
        k.ball((1.4, 0.34 * s, 2.88), 0.075, 'eye', 'head', seg=(8, 6))
        k.ball((-0.15, 0.8 * s, 1.5), (0.78, 0.2, 0.5), 'feather_dark', 'wing_' + ('L' if s > 0 else 'R'), rot=(0, 12, 0), seg=(6, 4))
        n = 'leg_' + ('L' if s > 0 else 'R')
        k.tube((0.0, 0.36 * s, 0.8), (0.05, 0.36 * s, 0.06), 0.1, 0.09, 'beak', n, seg=4)
        k.box((0.22, 0.36 * s, 0.05), (0.32, 0.2, 0.05), 'beak', n)
    me_ob = skin('chicken', k, ao)

    def idle(t):
        jerk = seq(t, [(0, 0), (0.3, 0), (0.34, 1), (0.6, 1), (0.64, -0.6), (0.85, -0.6), (0.9, 0), (1, 0)])
        return {'body': {'t': (0, 0, 0.02 * S(t * 2))},
                'head': {'r': [('z', 22 * jerk), ('x', 8 * jerk)]},
                'tail': {'r': [('y', 4 * S(t * 2))]}}
    clip(ao, 'idle', 60, idle)

    def peck(t):
        d = seq(t, [(0, 0), (0.15, 1), (0.25, 0.75), (0.35, 1), (0.5, 0), (0.65, 1), (0.75, 0.8), (0.85, 1), (1, 0)])
        return {'body': {'r': [('y', 38 * d)], 't': (0.15 * d, 0, -0.12 * d)},
                'head': {'r': [('y', 48 * d)]},
                'tail': {'r': [('y', -14 * d)]},
                'leg_L': {'r': [('y', -38 * d)]}, 'leg_R': {'r': [('y', -38 * d)]}}
    clip(ao, 'peck', 40, peck)

    def walk(t):
        return {'root': {'t': (0, 0, 0.06 * abs(S(t)))},
                'body': {'r': [('x', 4 * S(t))]},
                'head': {'t': (0.18 * S(t * 2), 0, 0), 'r': [('y', 5 * S(t * 2, 0.1))]},
                'tail': {'r': [('y', 6 * S(t * 2))]},
                'leg_L': {'r': [('y', -36 * S(t))]}, 'leg_R': {'r': [('y', 36 * S(t))]}}
    clip(ao, 'walk', 10, walk)

    def run(t):
        flap = 50 + 35 * S(t * 2)
        return {'root': {'t': (0, 0, 0.16 * abs(S(t)))},
                'body': {'r': [('y', 14), ('x', 6 * S(t))]},
                'head': {'r': [('y', 16)], 't': (0.15, 0, 0)},
                'tail': {'r': [('y', -18)]},
                'wing_L': {'r': [('x', flap)]}, 'wing_R': {'r': [('x', -flap)]},
                'leg_L': {'r': [('y', -52 * S(t))]}, 'leg_R': {'r': [('y', 52 * S(t))]}}
    clip(ao, 'run', 8, run)

    base = idle(0)
    side = {'root': {'r': [('x', 105)], 't': (0, 1.3, 0.82)},
            'head': {'r': [('y', -28), ('x', 10)]}, 'tail': {'r': [('y', 20)]},
            'wing_L': {'r': [('x', 70)]}, 'wing_R': {'r': [('x', -25)]},
            'leg_L': {'r': [('y', -30), ('x', -12)]}, 'leg_R': {'r': [('y', 22), ('x', 10)]}}
    side = settle(ao, me_ob, side)
    hop = {'root': {'t': (0, 0.3, 1.1), 'r': [('x', 30)]}, 'wing_L': {'r': [('x', 85)]}, 'wing_R': {'r': [('x', -85)]},
           'head': {'r': [('y', -30)]}, 'leg_L': {'r': [('y', 30)]}, 'leg_R': {'r': [('y', -30)]}}
    clip(ao, 'death', 20, [(0, base), (5, hop), (11, side), (14, merge(side, {'root': {'t': (0, 0, 0.25)}})), (17, side), (20, side)], loop=False)
    report('chicken', ao, me_ob)
    return ao, me_ob, side


BUILDERS = {'cow': build_cow, 'pig': build_pig, 'chicken': build_chicken}
FILES = {'cow': 'critter_cow.glb', 'pig': 'critter_pig.glb', 'chicken': 'critter_chicken.glb'}


# ------------------------------------------------------------------------------------------------ rigid poses

def bake(ao, me_ob, spec, name, coll=None):
    """The skinned mesh frozen in a pose as a plain mesh object (for instanced corpses and rigid chickens)."""
    apply_pose(ao, spec)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(me_ob.evaluated_get(dg))
    me.name = name
    ob = bpy.data.objects.new(name, me)
    (coll or bpy.context.scene.collection).objects.link(ob)
    for vg in list(ob.vertex_groups):
        ob.vertex_groups.remove(vg)
    ca = me.color_attributes
    if 'Color' in ca:
        ca.active_color = ca['Color']
        ca.render_color_index = ca.find('Color')
    return ob


def static_poses(coll=None):
    """corpse_cow, corpse_pig, corpse_chicken (the death clips' last pose) and chicken_rigid (standing), as plain
    meshes in the current scene. Leaves no rigs or actions behind."""
    out = []
    for kind in ('cow', 'pig', 'chicken'):
        acts0 = set(bpy.data.actions)
        ao, me_ob, final = BUILDERS[kind]()
        out.append(bake(ao, me_ob, final, 'corpse_' + kind, coll))
        if kind == 'chicken':
            out.append(bake(ao, me_ob, {}, 'chicken_rigid', coll))
        arm = ao.data
        bpy.data.objects.remove(me_ob)
        bpy.data.objects.remove(ao)
        bpy.data.armatures.remove(arm)
        for a in set(bpy.data.actions) - acts0:
            bpy.data.actions.remove(a)
    return out


# ------------------------------------------------------------------------------------------------ previews

def preview(kind, ao, me_ob, outdir, size, center, shots):
    import numpy as np
    sys.path.insert(0, HERE)
    import common
    sc = bpy.context.scene
    for sl in me_ob.material_slots:
        m = sl.material
        b = m.node_tree.nodes['Principled BSDF']
        ehex = '#7cff8a' if m.name == 'glow_necro' else ('#ffffff' if m.name == 'eye_hi' else None)
        sl.material = common.toon_material(m, emit=ehex)
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x = sc.render.resolution_y = 340
    sc.render.use_freestyle = True
    sc.render.line_thickness_mode = 'ABSOLUTE'
    sc.render.line_thickness = 1.2
    fs = sc.view_layers[0].freestyle_settings
    lset = fs.linesets[0] if len(fs.linesets) else fs.linesets.new('lines')
    if lset.linestyle is None:
        lset.linestyle = bpy.data.linestyles.new('line')
    lset.linestyle.color = hex_rgb('#3a2a20')[:3]
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('W')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = hex_rgb('#cfe3c4')
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.6
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.2
    sun.data.color = hex_rgb('#fff3d6')[:3]
    sun.rotation_euler = (math.radians(50), math.radians(-25), math.radians(-150))
    sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = size
    sc.collection.objects.link(cam)
    sc.camera = cam
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, segments=32, radius=size)
    me = bpy.data.meshes.new('ground')
    bm.to_mesh(me)
    g = bpy.data.objects.new('ground', me)
    me.materials.append(mat('preview_ground', '#8fbf6a'))
    sc.collection.objects.link(g)
    c = Vector(center)

    def aim(yaw, elev):
        y, e = math.radians(yaw), math.radians(elev)
        d = Vector((math.cos(e) * math.cos(y), math.cos(e) * math.sin(y), math.sin(e)))
        cam.location = c + d * 60
        cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    tiles = []
    tmp = os.path.join(outdir, '_tile.png')
    ao.animation_data_create()
    for (cname, frame, yaw, elev) in shots:
        act, keys = ACTIONS[(ao.name, cname)]
        # pose straight from the clip's keys (nearest key at or before the frame, or exact for sampled clips)
        spec = None
        for f, s in keys:
            if f <= frame:
                spec = s
        apply_pose(ao, spec or {})
        bpy.context.view_layer.update()
        aim(yaw, elev)
        sc.render.filepath = tmp
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(tmp)
        tiles.append(np.array(img.pixels[:], dtype=np.float32).reshape(img.size[1], img.size[0], 4))
        bpy.data.images.remove(img)
    cols = 6
    h, wd = tiles[0].shape[:2]
    rows = (len(tiles) + cols - 1) // cols
    sheet = np.ones((rows * h, cols * wd, 4), dtype=np.float32)
    for i, t in enumerate(tiles):
        r, cc = i // cols, i % cols
        sheet[(rows - 1 - r) * h:(rows - r) * h, cc * wd:(cc + 1) * wd] = t
    out = bpy.data.images.new('sheet', cols * wd, rows * h, alpha=True)
    out.pixels = sheet.ravel()
    out.filepath_raw = os.path.join(outdir, 'critter_%s.png' % kind)
    out.file_format = 'PNG'
    out.save()
    os.remove(tmp)
    print('[critters] preview', out.filepath_raw)


SHOTS = {
    'cow': (14, (0.3, 0, 3.4), [('idle', 0, -60, 38), ('idle', 0, -120, 38), ('idle', 0, 0, 10), ('idle', 0, -90, 8), ('idle', 0, 60, 38), ('idle', 0, -90, 52),
                                ('graze', 0, -70, 38), ('graze', 20, -70, 38), ('walk', 0, -70, 38), ('walk', 6, -70, 38), ('walk', 12, -70, 38), ('walk', 18, -70, 38),
                                ('run', 0, -70, 38), ('run', 3, -70, 38), ('run', 6, -70, 38), ('run', 9, -70, 38), ('death', 5, -70, 38), ('death', 26, -70, 52)]),
    'pig': (10, (0.2, 0, 1.9), [('idle', 0, -60, 38), ('idle', 0, -120, 38), ('idle', 0, 0, 10), ('idle', 0, -90, 8), ('idle', 0, 60, 38), ('idle', 0, -90, 52),
                                ('graze', 0, -70, 38), ('walk', 0, -70, 38), ('walk', 4, -70, 38), ('walk', 8, -70, 38), ('walk', 12, -70, 38), ('run', 0, -70, 38),
                                ('run', 3, -70, 38), ('run', 5, -70, 38), ('run', 8, -70, 38), ('death', 5, -70, 38), ('death', 13, -70, 38), ('death', 26, -70, 52)]),
    'chicken': (6, (0.1, 0, 1.6), [('idle', 0, -60, 38), ('idle', 0, -120, 38), ('idle', 0, 0, 10), ('idle', 0, -90, 8), ('idle', 22, 60, 38), ('idle', 0, -90, 52),
                                   ('peck', 6, -70, 38), ('peck', 14, -70, 38), ('walk', 0, -70, 38), ('walk', 3, -70, 38), ('walk', 5, -70, 38), ('walk', 8, -70, 38),
                                   ('run', 0, -70, 38), ('run', 2, -70, 38), ('run', 4, -70, 38), ('run', 6, -70, 38), ('death', 5, -70, 38), ('death', 20, -70, 52)]),
}


def run():
    prev = arg('--preview')
    only = (arg('--only') or ','.join(ALL)).split(',')
    if prev:
        prev = os.path.abspath(prev)
        os.makedirs(prev, exist_ok=True)
    done = []
    for kind in ALL:
        if kind not in only:
            continue
        reset()
        CLIPS.clear()
        ACTIONS.clear()
        ao, me_ob, final = BUILDERS[kind]()
        export(os.path.join(ASSETS, FILES[kind]), [ao, me_ob])
        if prev:
            size, center, shots = SHOTS[kind]
            preview(kind, ao, me_ob, prev, size, center, shots)
        done.append(kind)
    print('[critters] done', done)


if __name__ == '__main__':
    run()
