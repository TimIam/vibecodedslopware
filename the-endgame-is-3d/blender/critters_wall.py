# The City Wall's own critter: the Evil Cow -> assets/critter_evil_cow.glb
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender/critters_wall.py [-- --preview <dir>]
#
# One skinned mesh on 9 bones, faces +X, origin on the ground under her middle. A plain black-and-white cow with a
# bell (the joke is that she looks harmless). For the cutscene she is built in two halves that meet on the plane
# x = 0: everything in front is weighted to bones under `front`, everything behind to bones under `rear`, and each
# half is closed by a glowing blue cap (material `cow_core`) that cannot be seen until the halves part. Clip `split`
# pulls them apart; the engine fades and lifts her (see assets/README-wall.md).
#
# Poses are rotations about the armature's REST axes (+X forward, +Y left, +Z up): ('y', +30) pitches a part
# forward/down (swings a hanging leg back), ('x', +30) rolls to the left, ('z', +30) turns left.
# (The rig helpers follow riders.py, which cannot be imported because it runs on import.)

import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector, Quaternion, Matrix, noise

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import eyecap  # noqa: E402
ROOT = os.path.dirname(HERE)
ASSETS = os.path.join(ROOT, 'assets')
README = os.path.join(ASSETS, 'README-wall.md')
FPS = 30
ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = os.path.abspath(ARGV[ARGV.index('--preview') + 1]) if '--preview' in ARGV else None

MATS = {
    'fur_light': '#f1ebdc', 'fur_dark': '#2f2824', 'nose': '#e6aaa2', 'horn': '#e9dcb9', 'hoof': '#3a2a20',
    'eye': '#1d1712', 'eye_hi': ('#ffffff', '#ffffff', 0.6), 'cloth_red': '#b23a2c', 'gold': '#e8c050',
    'cow_core': ('#3a5aff', '#3a5aff', 2.0),
}


def hex_rgb(h, a=1.0):
    h = h.lstrip('#')
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (lin[0], lin[1], lin[2], a)


def mat(name):
    spec = MATS[name]
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    col = spec if isinstance(spec, str) else spec[0]
    b.inputs['Base Color'].default_value = hex_rgb(col)
    b.inputs['Roughness'].default_value = 0.9
    if not isinstance(spec, str):
        b.inputs['Emission Color'].default_value = hex_rgb(spec[1])
        b.inputs['Emission Strength'].default_value = spec[2]
    m.diffuse_color = hex_rgb(col)
    return m


def euler(rot):
    rx, ry, rz = (math.radians(a) for a in rot)
    return Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X')


def spot(co):
    """Where the hide is black: big soft-edged Holstein patches."""
    p = Vector((co.x * 0.21 + 3.1, co.y * 0.26, co.z * 0.3 + 1.7))
    return noise.noise(p, noise_basis='PERLIN_NEW') > 0.06


class Kit:
    def __init__(self):
        self.parts = []

    def _add(self, bm, m, bone, flat=False, m2=None, pred=None, shade=1.0):
        me = bpy.data.meshes.new('part')
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new('part', me)
        bpy.context.scene.collection.objects.link(ob)
        me.materials.append(mat(m))
        if m2:
            me.materials.append(mat(m2))
            for p in me.polygons:
                p.material_index = 1 if pred(p.center) else 0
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
        ob['shade'] = shade
        self.parts.append(ob)
        return ob

    def ball(self, c, r, m, bone, rot=(0, 0, 0), seg=(10, 6), on=None, **kw):
        bm = bmesh.new()
        eyecap.unit(bm, seg, on)
        r = (r, r, r) if isinstance(r, (int, float)) else r
        bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ euler(rot) @ Matrix.Diagonal((r[0], r[1], r[2], 1)),
                            verts=bm.verts)
        return self._add(bm, m, bone, **kw)

    def half_ball(self, c, r, sign, m, bone, seg=(10, 6), **kw):
        """The part of an ellipsoid on one side of the plane x = 0, closed by a flat cap in `cow_core`."""
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=seg[0], v_segments=seg[1], radius=1.0)
        # poles along X so the cut ring is a clean loop of the barrel
        bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ Matrix.Diagonal((r[0], r[1], r[2], 1))
                            @ Matrix.Rotation(math.pi / 2, 4, 'Y'), verts=bm.verts)
        res = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5, plane_co=(0, 0, 0),
                                     plane_no=(1, 0, 0), clear_outer=sign < 0, clear_inner=sign > 0)
        edges = [e for e in res['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
        bmesh.ops.edgeloop_fill(bm, edges=edges)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        ob = self._add(bm, m, bone, **kw)
        me = ob.data
        me.materials.append(mat('cow_core'))
        ci = len(me.materials) - 1
        for p in me.polygons:
            if abs(p.normal.x) > 0.99 and abs(p.center.x) < 1e-3:
                p.material_index = ci
                p.use_smooth = False
        return ob

    def tube(self, p0, p1, r0, r1, m, bone, seg=8, squash=(1, 1), caps=True, **kw):
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=seg, radius1=r0, radius2=max(r1, 1e-4),
                              depth=d.length)
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        bmesh.ops.transform(bm, matrix=Matrix.Translation((p0 + p1) / 2) @ q.to_matrix().to_4x4()
                            @ Matrix.Diagonal((squash[0], squash[1], 1, 1)), verts=bm.verts)
        return self._add(bm, m, bone, **kw)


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
            eb.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    return ao


def skin(name, kit, ao):
    for ob in kit.parts:        # near-white shading: lighter on top, a touch warmer below
        me = ob.data
        attr = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        sh = ob['shade']
        for poly in me.polygons:
            core = me.materials[poly.material_index].name == 'cow_core'
            for li in poly.loop_indices:
                v = me.vertices[me.loops[li].vertex_index]
                n = v.normal if poly.use_smooth else poly.normal
                k = 1.0 if core else sh * (0.78 + 0.22 * (0.5 + 0.5 * n.z) ** 0.8)
                attr.data[li].color = (k, k * 0.985, k * 0.96, 1.0)
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in kit.parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = kit.parts[0]
    bpy.ops.object.join()
    me_ob = kit.parts[0]
    me_ob.name = me_ob.data.name = name + '_mesh'
    ca = me_ob.data.color_attributes
    ca.active_color = ca['Color']
    ca.render_color_index = ca.find('Color')
    me_ob.parent = ao
    me_ob.modifiers.new('Armature', 'ARMATURE').object = ao
    return me_ob


AX = {'x': Vector((1, 0, 0)), 'y': Vector((0, 1, 0)), 'z': Vector((0, 0, 1))}


def Rq(rots):
    q = Quaternion()
    for ax, deg in rots:
        q = Quaternion(AX[ax], math.radians(deg)) @ q
    return q


def apply_pose(ao, spec, prev=None):
    for pb in ao.pose.bones:
        s = spec.get(pb.name, {})
        rest = pb.bone.matrix_local.to_quaternion()
        ql = rest.inverted() @ Rq(s.get('r', [])) @ rest
        if prev is not None and pb.name in prev and prev[pb.name].dot(ql) < 0:
            ql.negate()
        if prev is not None:
            prev[pb.name] = ql.copy()
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = ql
        pb.location = pb.bone.matrix_local.to_3x3().inverted() @ Vector(s.get('t', (0, 0, 0)))
        sc = s.get('s', 1.0)
        pb.scale = (sc, sc, sc)


CLIPS = []


def clip(ao, name, frames, fn, loop=True):
    """fn(u) -> pose, sampled on every frame (u = 0..1). Every bone is keyed (rot, loc, scale) on every frame."""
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
    for layer in act.layers:
        for strip in layer.strips:
            for cb in strip.channelbags:
                for fc in cb.fcurves:
                    for kp in fc.keyframe_points:
                        kp.interpolation = 'LINEAR'
                    fc.update()
    act.use_frame_range = True
    act.frame_start, act.frame_end = 0, frames
    act.use_cyclic = loop
    CLIPS.append((name, frames, loop))
    ao.animation_data.action = None


def S(t, ph=0.0):
    return math.sin((t - ph) * math.tau)


def Cs(t, ph=0.0):
    return math.cos((t - ph) * math.tau)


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


# ================================================================================================ THE EVIL COW

LEGS = {'FL': (3.1, 1.45), 'FR': (3.1, -1.45), 'HL': (-3.7, 1.5), 'HR': (-3.7, -1.5)}
BH = 5.3      # barrel centre height


def build_cow():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    bones = [
        ('root', (0, 0, 0), (0, 0, 1), None),
        ('front', (0, 0, BH), (2, 0, BH), 'root'),
        ('rear', (0, 0, BH), (-2, 0, BH), 'root'),
        ('head', (3.9, 0, 6.1), (6.4, 0, 6.9), 'front'),
        ('tail', (-5.7, 0, 6.5), (-6.3, 0, 3.6), 'rear'),
    ]
    for n, (x, y) in LEGS.items():
        bones.append(('leg_' + n, (x, y, 4.3), (x, y, 0.2), 'front' if n[0] == 'F' else 'rear'))
    ao = make_armature('evil_cow', bones)
    k = Kit()
    hide = dict(m2='fur_dark', pred=spot)

    # the barrel, in two halves that meet at x = 0
    k.half_ball((-0.3, 0, BH), (5.3, 2.55, 2.55), 1, 'fur_light', 'front', seg=(10, 6), **hide)
    k.half_ball((-0.3, 0, BH), (5.3, 2.55, 2.55), -1, 'fur_light', 'rear', seg=(10, 6), **hide)
    k.ball((2.9, 0, 5.6), (2.0, 2.25, 2.35), 'fur_light', 'front', seg=(6, 4), **hide)       # shoulders
    k.ball((-3.7, 0, 5.6), (2.1, 2.4, 2.35), 'fur_light', 'rear', seg=(6, 4), **hide)        # hips
    # udder
    k.ball((-2.7, 0, 3.0), (1.35, 1.25, 0.95), 'nose', 'rear', seg=(6, 4))
    for sy in (-1, 1):
        k.tube((-2.4, sy * 0.55, 2.5), (-2.4, sy * 0.6, 1.9), 0.25, 0.18, 'nose', 'rear', seg=4)

    # neck and head: a black head with a white blaze, pink muzzle
    def neckw(co):
        t = max(0.0, min(1.0, (co.x - 3.6) / 1.4))
        return [('head', t), ('front', 1 - t)] if 0 < t < 1 else [('head' if t >= 1 else 'front', 1.0)]
    k.tube((3.3, 0, 6.0), (5.6, 0, 6.9), 1.75, 1.25, 'fur_dark', neckw, seg=7, squash=(1.0, 0.95), caps=False)
    k.ball((6.3, 0, 7.0), (1.75, 1.35, 1.35), 'fur_dark', 'head', seg=(8, 5))
    k.ball((7.6, 0, 6.45), (1.15, 1.1, 0.95), 'nose', 'head', seg=(6, 5))
    k.ball((6.5, 0, 7.75), (1.5, 0.6, 0.62), 'fur_light', 'head', rot=(0, 18, 0), seg=(6, 4))    # blaze and forelock
    for sy in (-1, 1):
        k.ball((6.9, sy * 1.02, 7.25), (0.3, 0.2, 0.34), 'eye', 'head', seg=(10, 7))
        k.ball((6.9, sy * 1.02, 7.25), (0.3, 0.2, 0.34), 'eye_hi', 'head', on=((0.6, 0.65 * sy, 0.46), 19))
        k.ball((5.5, sy * 1.75, 7.45), (0.5, 0.95, 0.32), 'fur_dark', 'head', rot=(sy * -18, 0, 0), seg=(6, 4))
        # horns: out, then up and a little forward
        k.tube((5.5, sy * 0.85, 8.1), (5.6, sy * 1.75, 8.6), 0.36, 0.28, 'horn', 'head', seg=5, caps=False)
        k.tube((5.6, sy * 1.75, 8.6), (6.0, sy * 1.95, 9.6), 0.3, 0.04, 'horn', 'head', seg=5, caps=False)
    # the bell
    k.tube((4.4, 0, 4.6), (4.75, 0, 7.5), 1.72, 1.45, 'cloth_red', neckw, seg=8, squash=(0.22, 1.0), caps=False)
    k.tube((4.5, 0, 3.75), (4.5, 0, 4.7), 0.62, 0.34, 'gold', 'front', seg=5)
    # tail with a black tuft
    k.tube((-5.6, 0, 6.6), (-6.25, 0, 4.0), 0.3, 0.2, 'fur_light', 'tail', seg=5, caps=False)
    k.ball((-6.3, 0, 3.55), (0.45, 0.42, 0.75), 'fur_dark', 'tail', seg=(5, 4))
    # legs: dark stockings, hooves
    for n, (x, y) in LEGS.items():
        hind = n[0] == 'H'
        k.tube((x, y, 4.9), (x, y, 2.5), 1.0 if hind else 0.92, 0.62, 'fur_light', 'leg_' + n, seg=6, caps=False, **hide)
        k.tube((x, y, 2.6), (x, y, 0.75), 0.6, 0.5, 'fur_dark', 'leg_' + n, seg=6, caps=False)
        k.tube((x + 0.08, y, 0.8), (x + 0.08, y, 0.0), 0.62, 0.68, 'hoof', 'leg_' + n, seg=6)

    me_ob = skin('evil_cow', k, ao)
    cow_clips(ao)
    return ao, me_ob


def legs(fn):
    return {'leg_' + n: fn(n) for n in LEGS}


def cow_clips(ao):
    # ---- idle (3 s loop): breathes, lowers her head to graze and chews, swishes her tail
    def idle(u):
        g = seq(u, [(0, 0), (0.12, 0), (0.3, 1), (0.72, 1), (0.9, 0), (1, 0)])
        chew = S(u * 9) * g
        return {
            'front': {'s': 1 + 0.012 * S(u * 2), 't': (0, 0, 0.03 * S(u * 2))},
            'rear': {'s': 1 + 0.012 * S(u * 2, 0.1), 't': (0, 0, 0.03 * S(u * 2))},
            'head': {'r': [('y', 52 * g + 2.5 * chew + 2 * S(u * 2)), ('z', 5 * S(u, 0.2) * (1 - g))]},
            'tail': {'r': [('x', 26 * S(u * 3, 0.1)), ('y', -4 + 4 * S(u * 3))]},
            'leg_FL': {'r': [('y', -5 * g)]},
        }
    clip(ao, 'idle', 90, idle)

    # ---- walk (1.2 s loop): a slow four-beat amble, about 4 px a cycle at the game's 3 px/s
    ph = {'HL': 0.0, 'FL': 0.25, 'HR': 0.5, 'FR': 0.75}

    def walk(u):
        out = {
            'root': {'t': (0, 0, 0.1 * abs(S(u)))},
            'front': {'r': [('x', 2.0 * S(u))]},        # only rolls about X: the two halves stay closed at x = 0
            'rear': {'r': [('x', -2.0 * S(u))]},
            'head': {'r': [('y', 8 + 5 * S(u * 2, 0.1))]},
            'tail': {'r': [('x', 16 * S(u, 0.3)), ('y', -3)]},
        }
        for n, p in ph.items():
            out['leg_' + n] = {'r': [('y', -15 * S(u, p))], 't': (0, 0, 0.3 * max(0, Cs(u, p)))}
        return out
    clip(ao, 'walk', 36, walk)

    # ---- run (0.5 s loop): a heavy bounding canter (the rules never make her run; here for completeness)
    rp = {'HL': 0.0, 'HR': 0.08, 'FL': 0.45, 'FR': 0.53}

    def run(u):
        out = {
            'root': {'t': (0, 0, 0.5 * max(0, S(u, 0.6))), 'r': [('y', 6 * S(u, 0.35))]},
            'head': {'r': [('y', -8 - 8 * S(u, 0.35))]},
            'tail': {'r': [('y', -55 + 12 * S(u, 0.5))]},
        }
        for n, p in rp.items():
            out['leg_' + n] = {'r': [('y', -32 * S(u, p))], 't': (0, 0, 0.5 * max(0, Cs(u, p)))}
        return out
    clip(ao, 'run', 15, run)

    # ---- death (1.2 s, holds): a startled hop, then over on her side, legs out stiff
    def death(u):
        hop = seq(u, [(0, 0), (0.15, 1), (0.3, 0)])
        over = seq(u, [(0.2, 0), (0.62, 1)])
        settle = seq(u, [(0.62, 0), (0.75, 1), (1.0, 0)])
        out = {
            'root': {'r': [('x', 88 * over + 3 * settle)], 't': (0, 0, 0.9 * hop + 2.3 * over - 0.15 * settle)},
            'head': {'r': [('y', -22 * hop + 14 * over), ('x', 8 * over)]},
            'tail': {'r': [('y', -40 * hop + 20 * over)]},
        }
        for n in LEGS:
            f = 1 if n[0] == 'F' else -1
            out['leg_' + n] = {'r': [('y', -f * (14 * hop + 16 * over)), ('x', (10 if n[1] == 'L' else -4) * over)]}
        return out
    clip(ao, 'death', 36, death, loop=False)

    # ---- float (1 s loop): hanging in the air, legs dangling, head up. In place: the engine lifts her.
    def hang(u, k=1.0):
        out = {
            'root': {'r': [('y', -4 * k + 1.5 * S(u)), ('x', 2 * S(u, 0.3))]},
            'head': {'r': [('y', -18 * k + 3 * S(u, 0.2))]},
            'tail': {'r': [('y', 12 * k), ('x', 8 * S(u, 0.4))]},
        }
        for i, n in enumerate(LEGS):
            f = 1 if n[0] == 'F' else -1
            out['leg_' + n] = {'r': [('y', f * 12 * k + 6 * S(u, i * 0.23)), ('x', (5 if n[1] == 'L' else -5) * k)]}
        return out
    clip(ao, 'float', 30, lambda u: hang(u))

    # ---- split (1.6 s, holds): from the float pose the two halves drift 14 px apart each way and 4.2 up, legs
    # paddling, the blue core showing. Matches the 2D cutscene's t = 2.1 .. 3.7 s.
    def split(u):
        g = ease(u)
        out = hang((u * 1.6) % 1.0)
        out = merge(out, {
            'front': {'t': (14.0 * g, 0, 4.2 * g), 'r': [('y', -10 * g), ('x', 6 * g)]},
            'rear': {'t': (-14.0 * g, 0, 4.2 * g), 'r': [('y', 10 * g), ('x', -6 * g)]},
            'head': {'r': [('y', -10 * g)]},
        })
        for i, n in enumerate(LEGS):
            out['leg_' + n] = merge({'leg_' + n: out['leg_' + n]},
                                    {'leg_' + n: {'r': [('y', 14 * g * S(u * 4, i * 0.25))]}})['leg_' + n]
        return out
    clip(ao, 'split', 48, split, loop=False)


def export(path, objs):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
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


# ================================================================================================ preview

def preview(ao, me_ob):
    import numpy as np
    sys.path.insert(0, HERE)
    import common
    os.makedirs(PREVIEW, exist_ok=True)
    for sl in me_ob.material_slots:
        m = sl.material
        spec = MATS.get(m.name)
        sl.material = common.toon_material(m, emit=spec[1] if spec and not isinstance(spec, str) else None)
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 520, 300
    sc.view_settings.view_transform = 'Standard'
    sc.render.use_freestyle = True
    sc.render.line_thickness_mode = 'ABSOLUTE'
    sc.render.line_thickness = 1.2
    fs = sc.view_layers[0].freestyle_settings
    ls = fs.linesets[0] if len(fs.linesets) else fs.linesets.new('lines')
    if ls.linestyle is None:
        ls.linestyle = bpy.data.linestyles.new('ink')
    ls.linestyle.color = hex_rgb('#3a2c22')[:3]
    common.look_dev_world('#cfe3c4', strength=0.55)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.2
    sun.data.color = hex_rgb('#ffeccb')[:3]
    sun.rotation_euler = Vector((0.55, 0.5, -0.75)).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type = 'ORTHO'
    sc.collection.objects.link(cam)
    sc.camera = cam
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=300)
    g = bpy.data.objects.new('ground', bpy.data.meshes.new('ground'))
    bm.to_mesh(g.data)
    g.data.materials.append(common.toon_material(common.mat('pv_ground', '#9fbf68'), steps=((0.0, 0.85),)))
    common.paint(g, lambda co, n, p: (1, 1, 1))
    sc.collection.objects.link(g)
    # a hero-sized dummy for scale
    d = bmesh.new()
    bmesh.ops.create_cone(d, cap_ends=True, segments=8, radius1=1.4, radius2=1.1, depth=6.5)
    dm = bpy.data.objects.new('hero', bpy.data.meshes.new('hero'))
    d.to_mesh(dm.data)
    dm.data.materials.append(common.toon_material(common.mat('pv_hero', '#3f73a6')))
    common.paint(dm, lambda co, n, p: (1, 1, 1))
    dm.location = (-11, 4, 3.25)
    sc.collection.objects.link(dm)

    def view(scale, pitch, yaw=0.0, target=(0, 0, 4)):
        cam.data.ortho_scale = scale
        p, y = math.radians(pitch), math.radians(yaw)
        off = Vector((math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p))) * 120
        cam.location = Vector(target) + off
        cam.rotation_euler = (-off).to_track_quat('-Z', 'Y').to_euler()

    def sheet(name, shots, cols):
        tiles = []
        tmp = os.path.join(PREVIEW, '_tile.png')
        for act, frame, v in shots:
            ao.animation_data_create()
            ao.animation_data.action = bpy.data.actions[act]
            sc.frame_set(frame)
            view(*v)
            sc.render.filepath = tmp
            bpy.ops.render.render(write_still=True)
            img = bpy.data.images.load(tmp)
            tiles.append(np.array(img.pixels[:], dtype=np.float32).reshape(img.size[1], img.size[0], 4))
            bpy.data.images.remove(img)
        h, w = tiles[0].shape[:2]
        rows = (len(tiles) + cols - 1) // cols
        out = np.ones((rows * h, cols * w, 4), dtype=np.float32)
        for i, t in enumerate(tiles):
            r, c = i // cols, i % cols
            out[(rows - 1 - r) * h:(rows - r) * h, c * w:(c + 1) * w] = t
        im = bpy.data.images.new('sheet', cols * w, rows * h, alpha=True)
        im.pixels = out.ravel()
        im.filepath_raw = os.path.join(PREVIEW, name)
        im.file_format = 'PNG'
        im.save()
        os.remove(tmp)
        print('PREVIEW', os.path.join(PREVIEW, name))

    game = (30, 52, 0.0)
    wide = (52, 52, 0.0, (0, 0, 6))
    sheet('cow_clips.png', [
        ('idle', 0, game), ('idle', 40, game), ('walk', 0, game), ('walk', 9, game),
        ('walk', 18, game), ('walk', 27, game), ('run', 0, game), ('run', 6, game),
        ('death', 6, game), ('death', 16, game), ('death', 36, game), ('float', 8, game),
        ('split', 12, wide), ('split', 24, wide), ('split', 36, wide), ('split', 48, wide)], 4)
    sheet('cow_turn.png', [('idle', 0, (26, 20, a)) for a in (0, 60, 120, 180, 240, 300)]
          + [('idle', 0, (26, 52, 0)), ('split', 30, (52, 25, 35, (0, 0, 7)))], 4)


def write_readme(ao, me_ob, size):
    tris = sum(len(p.vertices) - 2 for p in me_ob.data.polygons)
    xs = [v.co.x for v in me_ob.data.vertices]
    ys = [v.co.y for v in me_ob.data.vertices]
    zs = [v.co.z for v in me_ob.data.vertices]
    rows = '\n'.join('| `%s` | %d | %.2f s | %s |' % (n, f, f / FPS, 'loop' if lp else 'one-shot, holds the last pose')
                     for n, f, lp in CLIPS)
    block = '''<!-- critter:begin (written by blender/critters_wall.py) -->
## critter_evil_cow.glb

`blender/critters_wall.py` (add `-- --preview <dir>` for pose sheets). **%d triangles, %d bones, one skinned mesh**
(`evil_cow_mesh` on armature `evil_cow`), %d bytes. Faces +X, origin on the ground under her middle.
Size: x %.1f..%.1f (%.1f long), y %.1f..%.1f, %.1f tall at the horn tips, about 7.9 at the back. The rules' critter is
`evil_cow` (`r 3.5`): draw her at scale 1.

Bones: `root > front > head, leg_FL, leg_FR` and `root > rear > tail, leg_HL, leg_HR`.
Materials: `fur_light` #f1ebdc (hide), `fur_dark` #2f2824 (patches, head, stockings, tail tuft), `nose` #e6aaa2
(muzzle, udder, inner ears), `horn`, `hoof`, `eye`, `eye_hi` (emissive glint), `cloth_red` (collar), `gold` (bell),
`cow_core` #3a5aff **emissive** (the cut faces; hidden inside her until the halves part).

| clip | frames (30 fps) | length | |
|---|---|---|---|
%s

- `idle`: breathes, lowers her head to graze and chews, tail swishes.
- `walk`: slow four-beat amble authored for the rules' 3 px/s (one cycle is about 4 px); scale `timeScale` by speed.
- `run`: a heavy canter. The rules never make her run (`flee 0`, `fear 0`); it is there because the contract asks.
- `death`: a startled hop, then over on her side. The rules give her **no corpse** (`noCorpse`): killing her starts
  the cutscene instead, so `death` is only a fallback.
- `float`: hanging in the air, legs dangling. In place: the engine does the lifting.
- `split`: starts from the float pose; `front` moves +14 px along her +X and `rear` -14 px, both 4.2 up, legs
  paddling. The two halves are closed by the blue `cow_core` caps, so the glow shows as soon as they part.

**The cow cutscene** (`g.scene.kind === 'cow'`, timings from the survey, section 6), with this model:

| t (s) | 2D | 3D with this GLB |
|---|---|---|
| 0 .. 1.4 | the sprite rises 22 px | play `float` (loop), lift the whole model `22 * min(1, t / 1.4)` |
| 1.4 .. 2.1 | hangs, shivering | keep `float`, add a 1 px sideways jitter at 30 Hz |
| 2.1 .. 3.7 | splits, halves fade to 10%% | play `split` once (1.6 s: it is exactly this window), fade opacity `1 - 0.9 * k` |
| 3.6 + | the vortex takes the boss | hide her |

In 2D the sprite always faces the camera side-on and the halves part left and right on screen. Give the model
`rotation.y = 0` (or pi if `fx < 0`) for the scene, whatever she was doing, so the halves part across the screen.
The energy streams, the crater, the glowing ball and the motes are engine effects (not in this file).
<!-- critter:end -->''' % (tris, len(ao.data.bones), size, min(xs), max(xs), max(xs) - min(xs), min(ys), max(ys),
                           max(zs), rows)
    if os.path.exists(README):
        s = open(README, encoding='utf-8').read()
        a, b = s.find('<!-- critter:begin'), s.find('<!-- critter:end -->')
        if a >= 0 and b > a:
            s = s[:a] + block + s[b + len('<!-- critter:end -->'):]
        else:
            s = s.rstrip('\n') + '\n\n' + block + '\n'
    else:
        s = block + '\n'
    open(README, 'w', encoding='utf-8', newline='\n').write(s)


def main():
    ao, me_ob = build_cow()
    path = os.path.join(ASSETS, 'critter_evil_cow.glb')
    export(path, [ao, me_ob])
    size = os.path.getsize(path)
    tris = sum(len(p.vertices) - 2 for p in me_ob.data.polygons)
    zs = [v.co.z for v in me_ob.data.vertices]
    xs = [v.co.x for v in me_ob.data.vertices]
    print('ASSET critter_evil_cow tris=%d bones=%d x %.1f..%.1f z %.1f..%.1f clips=%s bytes=%d' % (
        tris, len(ao.data.bones), min(xs), max(xs), min(zs), max(zs), [(n, f) for n, f, _ in CLIPS], size))
    write_readme(ao, me_ob, size)
    if PREVIEW:
        preview(ao, me_ob)


main()
