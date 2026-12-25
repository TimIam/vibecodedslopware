# Level 4 "THE VILLAGES": the rigged critters. Writes assets/critter_villager.glb and assets/critter_cart.glb.
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender/critters_village.py [-- [--only villager,cart] [--preview <dir>]]
#
# Each file is one armature + ONE skinned mesh (rigid skinning: every part follows one bone), facing +X, origin on the
# ground under the middle of the rules' collision circle. Parts the engine shows or hides per seed are their own
# material roles (villager: hat, basket, tool; cart: load_sacks, load_hay, load_barrels). The loose horse of this
# level is the existing assets/horse.glb. See assets/README-village.md.
#
# Poses are rotations about the armature's REST axes (+X forward, +Y left, +Z up), as in riders.py:
# ('y', +30) = pitch forward / swing a hanging limb back, ('x', +30) = roll left / lift a left limb outward.

import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector, Quaternion, Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402
import eyecap  # noqa: E402
import env_village as V  # noqa: E402
from env_village import TR, shade  # noqa: E402

TAU = math.tau
FPS = 30
ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(name, default=None):
    return ARGV[ARGV.index(name) + 1] if name in ARGV and ARGV.index(name) + 1 < len(ARGV) else default


PREVIEW = arg('--preview')
ONLY = set((arg('--only') or 'villager,cart').split(','))

V.ROLES.update({
    'skin': ('#f0c29c', {}), 'hair': ('#6e4a2a', {}), 'cloth_main': ('#b89a68', {}), 'cloth_dark': ('#5a4a3c', {}),
    'cloth_trim': ('#efe6cc', {}), 'leather': ('#7a4e2c', {}), 'eye': ('#1d1712', {}), 'mouth': ('#7a3a2e', {}),
    'eye_hi': ('#ffffff', {'emit': '#ffffff', 'emit_strength': 0.6}), 'hat': ('#d8b866', {}),
    'basket': ('#c8a064', {}), 'tool': ('#8a5a36', {}),
    'fur': ('#7c5236', {}), 'mane': ('#2a1c12', {}), 'sock': ('#efe3c8', {}), 'hoof': ('#3a2a20', {}),
    'muzzle': ('#5a3a26', {}),
    'load_sacks': ('#d6c496', {}), 'load_hay': ('#d8c068', {}), 'load_barrels': ('#835233', {}),
})
V.EXACT.update({'eye', 'eye_hi', 'mouth'})


# ------------------------------------------------------------------------------------------------ skinned builder

class Skin(V.Bld):
    """env_village's builder plus a bone per face; finish(ao) parents the mesh to the armature."""

    def __init__(self, name, bones, seed=0):
        super().__init__(name, seed)
        self.bones = [b[0] for b in bones]
        self.Lb = self.bm.faces.layers.int.new('bone')
        self.bone = self.bones[0]

    def f(self, verts, role, c=None, smooth=False, vary=1.0):
        fc = super().f(verts, role, c, smooth, vary)
        if fc is not None:
            fc[self.Lb] = self.bones.index(self.bone)
        return fc

    def on(self, bone):
        self.bone = bone
        return self

    def ball(self, at, radii, role, c=None, seg=(8, 5), cut=None, M=None, rot=(0, 0, 0), on=None):
        """uv sphere; cut(unit centroid) -> True drops that face (hair caps); on: only a cap of it (eyecap.unit)."""
        u, vv = seg
        rx, ry, rz = (radii, radii, radii) if isinstance(radii, (int, float)) else radii
        T = Matrix.Translation(at) @ TR(0, 0, 0, rot[2], rot[0], rot[1]) @ Matrix.Diagonal((rx, ry, rz, 1.0))
        if M is not None:
            T = M @ T
        if on:
            vs, fs = eyecap.cap(on[0], on[1], 10, 2, 1.05)
            vs = [self.v(p, T) for p in vs]
            for f in fs:
                self.f([vs[i] for i in f], role, c, True)
            return
        rings = []
        for j in range(1, vv):
            a = -math.pi / 2 + j / vv * math.pi
            rings.append([Vector((math.cos(a) * math.cos(k / u * TAU), math.cos(a) * math.sin(k / u * TAU), math.sin(a)))
                          for k in range(u)])
        top, bot = Vector((0, 0, 1)), Vector((0, 0, -1))
        vr = [[self.v(p, T) for p in r] for r in rings]
        vt, vb = self.v(top, T), self.v(bot, T)

        def keep(*ps):
            return cut is None or not cut(sum(ps, Vector()) / len(ps))
        for j in range(len(rings) - 1):
            for k in range(u):
                k2 = (k + 1) % u
                if keep(rings[j][k], rings[j][k2], rings[j + 1][k2], rings[j + 1][k]):
                    self.f([vr[j][k], vr[j][k2], vr[j + 1][k2], vr[j + 1][k]], role, c, True)
        for k in range(u):
            k2 = (k + 1) % u
            if keep(rings[-1][k], rings[-1][k2], top):
                self.f([vr[-1][k], vr[-1][k2], vt], role, c, True)
            if keep(rings[0][k], rings[0][k2], bot):
                self.f([vr[0][k2], vr[0][k], vb], role, c, True)

    def limb(self, p0, p1, r0, r1, role, c=None, seg=6, caps='', squash=(1, 1)):
        """Tapered tube p0 -> p1; caps: letters 0 / 1 for a flat cap at that end."""
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        q = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
        M = Matrix.Translation(p0) @ q
        self.lathe([(r0, 0.0), (r1, d.length)], seg, role, c, M, squash=squash, smooth=True,
                   cap_bot='flat' if '0' in caps else None, cap_top='flat' if '1' in caps else None)

    def finish(self, ao):
        ob = super().finish()
        me = ob.data
        attr = me.attributes['bone']
        idx = [d.value for d in attr.data]
        groups = [ob.vertex_groups.new(name=n) for n in self.bones]
        seen = set()
        for p in me.polygons:
            g = groups[idx[p.index]]
            vs = [v for v in p.vertices if v not in seen]
            seen.update(vs)
            if vs:
                g.add(vs, 1.0, 'REPLACE')
        me.attributes.remove(me.attributes['bone'])
        ca = me.color_attributes
        ca.active_color = ca['Color']
        ca.render_color_index = ca.find('Color')
        ob.parent = ao
        mod = ob.modifiers.new('Armature', 'ARMATURE')
        mod.object = ao
        return ob


# ------------------------------------------------------------------------------------------------ rig + clips (as riders.py)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    V.SMOKE.clear()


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
    ad.display_type = 'STICK'
    return ao


AX = {'x': Vector((1, 0, 0)), 'y': Vector((0, 1, 0)), 'z': Vector((0, 0, 1))}


def R(rots):
    q = Quaternion()
    for ax, deg in rots:
        q = Quaternion(AX[ax], math.radians(deg)) @ q
    return q


def apply_pose(ao, spec, prev=None):
    """spec: bone -> {'r': [(axis, deg), ...] rest axes in order, 't': (x, y, z) rest-space offset, 's': scale}."""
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
        # a bone's location is in its parent-relative rest frame; express the rest-axes offset there
        pb.location = pb.bone.matrix_local.to_3x3().inverted() @ Vector(s.get('t', (0, 0, 0)))
        sc = s.get('s', 1.0)
        pb.scale = (sc, sc, sc)


def fcurves(act):
    out = []
    for layer in act.layers:
        for strip in layer.strips:
            for cb in strip.channelbags:
                out.extend(cb.fcurves)
    return out


CLIPS = {}


def clip(ao, name, frames, keys, loop=True):
    """keys: f(u) -> spec, sampled every frame (u = 0..1); `frames` = length (loops: frame `frames` equals frame 0)."""
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    ao.animation_data_create()
    ao.animation_data.action = act
    prev = {}
    for f in range(0, frames + 1):
        apply_pose(ao, keys(f / frames), prev)
        for pb in ao.pose.bones:
            pb.keyframe_insert('rotation_quaternion', frame=f)
            pb.keyframe_insert('location', frame=f)
            pb.keyframe_insert('scale', frame=f)
    for fc in fcurves(act):
        for kp in fc.keyframe_points:
            kp.interpolation = 'LINEAR'
        fc.update()
    act.use_frame_range = True
    act.frame_start = 0
    act.frame_end = frames
    act.use_cyclic = loop
    CLIPS.setdefault(ao.name, []).append((name, frames, loop))
    ao.animation_data.action = None
    return act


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


def blend(a, b, k):
    """Pose a -> b by k (0..1): rotations as slerped quaternions (returned as a ready spec)."""
    out = {}
    for bn in set(a) | set(b):
        ea, eb = a.get(bn, {}), b.get(bn, {})
        q = R(ea.get('r', [])).slerp(R(eb.get('r', [])), k)
        ta, tb = ea.get('t', (0, 0, 0)), eb.get('t', (0, 0, 0))
        out[bn] = {'q': q, 't': tuple(ta[i] + (tb[i] - ta[i]) * k for i in range(3))}
    return out


_R0 = R


def R(rots):  # noqa: F811  (accept ready quaternions from blend())
    return rots if isinstance(rots, Quaternion) else _R0(rots)


def qspec(spec):
    return {bn: {'r': e['q'] if 'q' in e else e.get('r', []), 't': e.get('t', (0, 0, 0))} for bn, e in spec.items()}


def S(t, ph=0.0):
    return math.sin((t - ph) * TAU)


def Cc(t, ph=0.0):
    return math.cos((t - ph) * TAU)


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


def keyed(poses):
    """[(u, spec), ...] -> f(u) blending neighbouring poses with ease."""
    def f(u):
        if u <= poses[0][0]:
            return poses[0][1]
        for (u0, a), (u1, b) in zip(poses, poses[1:]):
            if u <= u1:
                return qspec(blend(a, b, ease((u - u0) / (u1 - u0))))
        return poses[-1][1]
    return f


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
    print('[village] wrote', path, os.path.getsize(path), 'bytes')


def report(name, ao, ob):
    bx = V.bounds(ob)
    by_role = {}
    for p in ob.data.polygons:
        r = ob.data.materials[p.material_index].name
        by_role[r] = by_role.get(r, 0) + len(p.vertices) - 2
    t = C.tri_count(ob)
    print('[village] %s: %d tris%s, %d bones, x %.2f..%.2f y %.2f..%.2f z %.2f..%.2f' % (
        name, t, '' if t <= 900 else ' OVER BUDGET', len(ao.data.bones), bx[0][0], bx[0][1], bx[1][0], bx[1][1],
        bx[2][0], bx[2][1]))
    print('[village]   tris by role:', ', '.join('%s %d' % kv for kv in sorted(by_role.items())))
    print('[village]   clips:', ', '.join('%s %.2fs%s' % (n, f / FPS, ' loop' if lp else '') for n, f, lp in
                                          CLIPS.get(ao.name, [])))


# ================================================================================================ THE VILLAGER
#
# A round-headed, big-eyed little countryman at hero scale (6.2 tall, 7 with the hat): long tunic (cloth_main, tinted
# per seed), cream apron, dark trousers, leather shoes and belt, a cap of hair with a little knot at the back.
# Optional by seed: a straw hat (role hat), a basket of apples (role basket) or a hoe (role tool) in the right hand.

V_BONES = [
    ('root', (0, 0, 0), (0, 0, 0.8), None),
    ('body', (0, 0, 1.3), (0, 0, 3.3), 'root'),
    ('head', (0, 0, 3.3), (0, 0, 5.4), 'body'),
    ('arm_L', (0, 1.02, 3.05), (0, 1.25, 1.75), 'body'),
    ('arm_R', (0, -1.02, 3.05), (0, -1.25, 1.75), 'body'),
    ('leg_L', (0, 0.48, 1.3), (0, 0.48, 0.3), 'body'),
    ('leg_R', (0, -0.48, 1.3), (0, -0.48, 0.3), 'body'),
]


def build_villager():
    reset()
    ao = make_armature('villager', V_BONES)
    b = Skin('villager_mesh', V_BONES, seed=200)
    tunic = None
    for s, bone in ((1, 'leg_L'), (-1, 'leg_R')):
        b.on(bone)
        b.limb((0, 0.48 * s, 1.4), (0, 0.5 * s, 0.4), 0.33, 0.29, 'cloth_dark', seg=6)
        b.ball((0.2, 0.5 * s, 0.3), (0.58, 0.38, 0.31), 'leather', seg=(6, 3))
    b.on('body')
    b.ball((0, 0, 2.3), (0.95, 1.02, 1.2), 'cloth_main', tunic, seg=(10, 6))
    b.lathe([(1.2, 1.15), (0.98, 1.9)], 10, 'cloth_main', shade('#b89a68', 0.9), smooth=True, cap_bot='flat')
    b.lathe([(1.01, 1.95), (1.0, 2.2)], 10, 'leather', None, smooth=True)
    # apron: a cream bib and skirt on the front
    b.ball((0.62, 0, 1.9), (0.64, 0.8, 0.92), 'cloth_trim', seg=(6, 4), cut=lambda p: p.x < -0.2)
    for s, bone in ((1, 'arm_L'), (-1, 'arm_R')):
        b.on(bone)
        b.ball((0, 1.0 * s, 3.0), 0.37, 'cloth_main', tunic, seg=(5, 3))
        b.limb((0, 1.02 * s, 3.0), (0, 1.24 * s, 1.95), 0.32, 0.27, 'cloth_main', tunic, seg=6)
        b.ball((0.02, 1.27 * s, 1.72), (0.33, 0.31, 0.33), 'skin', seg=(5, 3))
    b.on('head')
    hc = Vector((0, 0, 4.62))
    hr = Vector((1.36, 1.44, 1.32))
    b.ball(hc, hr, 'skin', seg=(10, 7))

    def hx(y, z):   # the head's surface x at (y, z)
        k = 1 - ((y - hc.y) / hr.y) ** 2 - ((z - hc.z) / hr.z) ** 2
        return hc.x + hr.x * math.sqrt(max(0.0, k))
    for s in (1, -1):
        y = 0.52 * s
        b.ball((hx(y, 4.5) - 0.07, y, 4.5), (0.12, 0.2, 0.3), 'eye', seg=(10, 7))
        b.ball((hx(y, 4.5) - 0.07, y, 4.5), (0.12, 0.2, 0.3), 'eye_hi', on=((0.85, 0.16, 0.42), 19))
    b.ball((hx(0, 4.3) - 0.03, 0, 4.3), (0.11, 0.12, 0.09), 'skin', '#e8b090', seg=(4, 3))
    b.ball((hx(0, 4.02) - 0.02, 0, 4.02), (0.05, 0.14, 0.05), 'mouth', seg=(6, 4))
    # hair: a cap opened over the face, a little knot behind
    b.ball((-0.1, 0, 4.78), (1.46, 1.54, 1.4), 'hair', seg=(10, 7),
           cut=lambda p: (p.x > 0.38 and p.z < 0.36) or p.z < -0.62 or (p.z < -0.3 and p.x > -0.2))
    b.ball((-1.35, 0, 5.05), (0.5, 0.52, 0.48), 'hair', seg=(6, 4))
    # the straw hat (seed % 4 === 0)
    hz = 5.72
    HM = Matrix.Translation((-0.1, 0, 4.6)) @ Matrix.Rotation(math.radians(-6), 4, 'Y') @ Matrix.Translation((0, 0, -4.6))
    b.lathe([(2.05, hz - 0.12), (1.0, hz + 0.1)], 9, 'hat', None, HM, smooth=True)
    b.lathe([(1.9, hz - 0.2), (2.05, hz - 0.12)], 9, 'hat', shade('#d8b866', 0.75), HM, smooth=True)
    b.lathe([(1.0, hz + 0.1), (0.96, hz + 0.38), (0.86, hz + 0.8)], 9, 'hat', None, HM, smooth=True,
            band_c=['#b5523c', None], cap_top=(0, 0, hz + 1.0), cap_c=1.0)
    # in the right hand: a basket of apples (role basket) or a hoe (role tool); the engine shows one or neither
    b.on('arm_R')
    hand = Vector((0.1, -1.3, 1.45))
    b.lathe([(0.5, 0.0), (0.74, 0.62)], 7, 'basket', None, TR(hand.x + 0.25, hand.y - 0.1, hand.z - 0.72), smooth=True,
            cap_top=(0, 0, 0.85), cap_c='#c8473a', cap_bot='flat')
    b.limb((hand.x + 0.25, hand.y - 0.1 - 0.7, hand.z - 0.1), (hand.x + 0.25, hand.y - 0.1, hand.z + 0.32), 0.07, 0.07,
           'basket', shade('#c8a064', 0.75), seg=3)
    b.limb((hand.x + 0.25, hand.y - 0.1 + 0.7, hand.z - 0.1), (hand.x + 0.25, hand.y - 0.1, hand.z + 0.32), 0.07, 0.07,
           'basket', shade('#c8a064', 0.75), seg=3)
    b.limb((-0.75, -1.34, 0.15), (1.2, -1.3, 5.6), 0.1, 0.1, 'tool', None, seg=4, caps='1')
    b.box((-0.09, -0.55, -0.75), (0.09, 0.55, 0.1), 'tool', '#8d9098', TR(1.3, -1.3, 5.55, 0, 0, 62), skip='')
    ob = b.finish(ao)
    villager_clips(ao)
    report('villager', ao, ob)
    return ao, ob


def villager_clips(ao):
    # idle (2 s loop): breathes, looks about, shifts his weight
    def idle(t):
        return {
            'body': {'t': (0, 0, 0.035 * S(t)), 'r': [('x', 1.5 * S(t * 0.5))]},
            'head': {'r': [('z', 14 * S(t, 0.15)), ('y', 3 * S(t * 2))]},
            'arm_L': {'r': [('x', 4 + 2 * S(t)), ('y', 3 * S(t, 0.2))]},
            'arm_R': {'r': [('x', -4 - 2 * S(t)), ('y', -3 * S(t, 0.2))]},
        }
    clip(ao, 'idle', 60, idle)

    # walk (0.8 s loop, about 5 px a cycle): an unhurried countryman's amble
    def walk(t):
        a = S(t)
        return {
            'root': {'t': (0, 0, 0.1 * abs(Cc(t)) - 0.04)},
            'body': {'r': [('y', 4), ('z', 5 * a), ('x', 2 * S(t, 0.1))]},
            'head': {'r': [('z', -4 * a), ('y', -2)]},
            'leg_L': {'r': [('y', -30 * a)]},
            'leg_R': {'r': [('y', 30 * a)]},
            'arm_L': {'r': [('y', 24 * a), ('x', 5)]},
            'arm_R': {'r': [('y', -18 * a), ('x', -5)]},
        }
    clip(ao, 'walk', 24, walk)

    # run (0.5 s loop, about 10 px a cycle): the panic run, both arms thrown up and waving (two waves a cycle)
    def run(t):
        a = S(t)
        w = S(t * 2)
        return {
            'root': {'t': (0, 0, 0.26 * abs(Cc(t)) - 0.05)},
            'body': {'r': [('y', 13), ('z', 9 * a), ('x', 4 * S(t, 0.12))]},
            'head': {'r': [('y', -24), ('z', -10 * a), ('x', 6 * w)]},
            'leg_L': {'r': [('y', -48 * a - 6)]},
            'leg_R': {'r': [('y', 48 * a - 6)]},
            'arm_L': {'r': [('x', 128 + 24 * w), ('z', -40 + 10 * S(t * 2, 0.25))], 's': 1.4},
            'arm_R': {'r': [('x', -128 + 24 * w), ('z', 40 + 10 * S(t * 2, 0.25))], 's': 1.4},
        }
    clip(ao, 'run', 15, run)

    # death (1 s, holds): arms fly up, he topples backward and lies flat on his back, a small bounce
    stand = {'body': {}, 'head': {}}
    reel = {'root': {'t': (0.3, 0, 0.25)}, 'body': {'r': [('y', -22)]}, 'head': {'r': [('y', -26)]},
            'arm_L': {'r': [('x', 120), ('y', -30)]}, 'arm_R': {'r': [('x', -120), ('y', -30)]},
            'leg_L': {'r': [('y', -30)]}, 'leg_R': {'r': [('y', 16)]}}
    flat = {'root': {'t': (1.4, 0, 0.62), 'r': [('y', -90)]}, 'body': {}, 'head': {'r': [('y', -6), ('x', 10)]},
            'arm_L': {'r': [('x', 72), ('y', -14)]}, 'arm_R': {'r': [('x', -58), ('y', 8)]},
            'leg_L': {'r': [('y', -8), ('x', 9)]}, 'leg_R': {'r': [('y', 6), ('x', -12)]}}
    bounce = merge(flat, {'root': {'t': (0, 0, 0.28)}})
    clip(ao, 'death', 30, keyed([(0, stand), (0.22, reel), (0.6, flat), (0.74, bounce), (0.9, flat), (1.0, flat)]),
         loop=False)


# ================================================================================================ THE CART
#
# One critter = a two-wheeled farm cart and the stocky brown horse pulling it. Faces +X; the origin is under the
# shafts, midway (the rules' collision circle r 4 sits there). About 18 long, 6 wide over the wheels.
# All three loads are in the mesh, each its own role: show one by c.seed % 3 (0 sacks, 1 hay, 2 barrels).

HX = 4.4        # horse centre
AXLE = (-5.6, 0, 2.0)
C_BONES = [
    ('root', (0, 0, 0), (0, 0, 1), None),
    ('body', (HX - 0.6, 0, 3.7), (HX + 0.8, 0, 3.7), 'root'),
    ('neck', (HX + 1.7, 0, 4.2), (HX + 3.2, 0, 5.9), 'body'),
    ('tail', (HX - 2.8, 0, 4.3), (HX - 3.6, 0, 3.0), 'body'),
    ('leg_FL', (HX + 1.7, 0.7, 3.2), (HX + 1.7, 0.7, 0.1), 'body'),
    ('leg_FR', (HX + 1.7, -0.7, 3.2), (HX + 1.7, -0.7, 0.1), 'body'),
    ('leg_HL', (HX - 1.9, 0.7, 3.3), (HX - 1.9, 0.7, 0.1), 'body'),
    ('leg_HR', (HX - 1.9, -0.7, 3.3), (HX - 1.9, -0.7, 0.1), 'body'),
    ('cart', (-5.6, 0, 2.4), (-4.0, 0, 2.4), 'root'),
    ('wheels', AXLE, (AXLE[0], 1.0, AXLE[2]), 'cart'),
]


def build_cart():
    reset()
    ao = make_armature('cart', C_BONES)
    b = Skin('cart_mesh', C_BONES, seed=210)
    fur = None
    # ---- the horse: a round little draught pony
    b.on('body')
    b.ball((HX, 0, 3.75), (2.75, 1.3, 1.42), 'fur', fur, seg=(10, 6))
    b.ball((HX + 1.75, 0, 3.9), (1.2, 1.18, 1.25), 'fur', fur, seg=(7, 4))
    # the collar and a strap over the back
    b.lathe([(1.28, -0.28), (1.28, 0.28)], 8, 'leather', None, TR(HX + 1.9, 0, 4.15, 0, 0, 62), smooth=True,
            squash=(1.0, 0.98))
    b.on('neck')
    b.limb((HX + 1.9, 0, 4.2), (HX + 3.1, 0, 5.9), 1.0, 0.64, 'fur', fur, seg=6, squash=(1.0, 0.82))
    b.ball((HX + 3.35, 0, 5.95), (0.86, 0.66, 0.68), 'fur', fur, seg=(6, 4))
    b.limb((HX + 3.5, 0, 5.85), (HX + 4.5, 0, 5.2), 0.56, 0.44, 'fur', fur, seg=6)
    b.ball((HX + 4.6, 0, 5.14), (0.5, 0.46, 0.42), 'muzzle', seg=(5, 3))
    b.box((-0.5, -0.16, -0.06), (0.5, 0.16, 0.06), 'sock', None, TR(HX + 4.0, 0, 5.98, 0, 0, 33), skip='b')
    for s in (1, -1):
        b.ball((HX + 3.72, 0.55 * s, 6.05), (0.16, 0.12, 0.2), 'eye', seg=(4, 2))
        b.pyramid((HX + 3.1, 0.4 * s, 6.45), 0.24, 0.62, 'fur', fur, 4)
    # mane and forelock, tail
    b.limb((HX + 1.6, 0, 5.1), (HX + 3.1, 0, 6.85), 0.55, 0.42, 'mane', None, seg=5, squash=(1.0, 0.5), caps='01')
    b.ball((HX + 3.55, 0, 6.58), (0.42, 0.3, 0.24), 'mane', seg=(5, 3))
    b.on('tail')
    b.ball((HX - 3.05, 0, 3.55), (0.5, 0.42, 1.15), 'mane', seg=(5, 3), rot=(0, -22, 0))
    # legs: one bone each, a cream sock on the two near the camera's favourite side, dark hooves
    for n, x, y, sock in (('FL', HX + 1.7, 0.7, True), ('FR', HX + 1.7, -0.7, False), ('HL', HX - 1.9, 0.7, False),
                          ('HR', HX - 1.9, -0.7, True)):
        b.on('leg_' + n)
        hind = n[0] == 'H'
        b.limb((x, y, 3.5), (x, y, 1.55), 0.66 if hind else 0.58, 0.37, 'fur', fur, seg=5)
        b.limb((x, y, 1.6), (x, y, 0.42), 0.35, 0.33, 'sock' if sock else 'fur', None, seg=5)
        b.limb((x + 0.04, y, 0.44), (x + 0.04, y, 0.0), 0.4, 0.45, 'hoof', None, seg=5)
    # ---- the cart
    b.on('cart')
    x0, x1, hw = -8.6, -2.6, 2.3
    b.box((x0, -hw, 2.0), (x1, hw, 2.4), 'wood', V.PLANK[1], skip='', top_c=V.PLANK[2])
    for s in (-1, 1):
        b.box((x0, s * hw - 0.2, 2.4), (x1, s * hw + 0.2, 3.75), 'wood', V.PLANK[2], skip='b', taper=(1.03, 1.0),
              vary=1.4)
        # shafts to the collar
        b.limb((x1, s * 1.5, 2.3), (HX + 1.5, s * 1.38, 3.6), 0.17, 0.14, 'wood', V.PLANK[0], seg=4, caps='1')
    b.box((x1 - 0.4, -hw, 2.4), (x1, hw, 3.6), 'wood', V.PLANK[1], skip='b')
    b.box((x0, -hw, 2.4), (x0 + 0.4, hw, 3.5), 'wood', V.PLANK[1], skip='b')
    # ---- wheels: one bone, spun in the clips (eight spokes: any multiple of 45 degrees loops cleanly)
    b.on('wheels')
    for s in (-1, 1):
        M = TR(AXLE[0], s * (hw + 0.38), AXLE[2], 0, -90 * s)
        rim = [[(2.0 * math.cos(k / 8 * TAU), 2.0 * math.sin(k / 8 * TAU), z) for k in range(8)] for z in (-0.22, 0.22)]
        b.loft(rim, 'wood', V.PLANK[0], M, smooth=False)
        inner = [(1.5 * math.cos(k / 8 * TAU), 1.5 * math.sin(k / 8 * TAU), 0.22) for k in range(8)]
        b.loft([rim[1], inner], 'wood', '#4a2e1c', M, smooth=False)
        I1 = [b.v(p, M) for p in inner]
        hv = b.v((0, 0, 0.4), M)
        for k in range(8):
            b.f([I1[k], I1[(k + 1) % 8], hv], 'wood', (V.PLANK[3], '#9a6a3e')[k % 2], False)
    # ---- the three loads (show one)
    b.on('cart')
    for i, (x, y, z, rz) in enumerate(((-7.0, 0.5, 3.35, 20), (-4.6, -0.6, 3.35, -30), (-5.7, 0.2, 4.55, 70))):
        b.ball((x, y, z), (1.5, 1.25, 0.95), 'load_sacks', shade('#d6c496', 1.0 - 0.07 * i), seg=(5, 4), rot=(0, 0, rz))
        b.pyramid((x + 1.2 * math.cos(math.radians(rz)), y + 1.2 * math.sin(math.radians(rz)), z + 0.3), 0.3, 0.5,
                  'load_sacks', '#a08a64', 4)
    b.ball((-5.6, 0, 3.6), (3.2, 2.5, 2.2), 'load_hay', None, seg=(8, 5), cut=lambda p: p.z < -0.45)
    b.ball((-4.6, 0.6, 5.2), (1.5, 1.3, 0.8), 'load_hay', '#e6d07c', seg=(6, 3))
    for x, y in ((-7.1, 0.9), (-6.3, -1.0), (-4.4, 0.5)):
        k = 0.58
        prof = [(1.6 * k, 0), (2.0 * k, 1.0), (2.0 * k, 1.4), (1.65 * k, 3.1)]
        b.lathe(prof, 6, 'load_barrels', None, TR(x, y, 2.4), band_c=[None, V.IRON, shade('#835233', 1.1)],
                cap_top='fan', cap_c='#a8744a', smooth=True)
    ob = b.finish(ao)
    cart_clips(ao)
    report('cart', ao, ob)
    return ao, ob


def cart_clips(ao):
    # idle (2.4 s loop): the horse breathes, nods, flicks its tail; the cart sits still
    def idle(t):
        g = seq(t, [(0, 0), (0.2, 0), (0.42, 1), (0.6, 1), (0.82, 0), (1, 0)])
        return {
            'body': {'t': (0, 0, 0.04 * S(t * 2))},
            'neck': {'r': [('y', 26 * g + 2 * S(t * 2)), ('z', 5 * S(t, 0.1) * (1 - g))]},
            'tail': {'r': [('x', 20 * S(t * 2, 0.2)), ('y', -4)]},
            'leg_FL': {'r': [('y', -5 * g)]},
        }
    clip(ao, 'idle', 72, idle)

    # walk (0.8 s loop): a four-beat plod, the wheels turn 90 degrees a cycle = 3.1 px (natural pace ~4 px/s)
    ph = {'HL': 0.0, 'FL': 0.25, 'HR': 0.5, 'FR': 0.75}

    def walk(t):
        out = {
            'root': {},
            'body': {'t': (0, 0, 0.07 * S(t * 2)), 'r': [('x', 1.5 * S(t))]},
            'neck': {'r': [('y', 6 * S(t * 2, 0.1) + 4)]},
            'tail': {'r': [('x', 10 * S(t))]},
            'cart': {'t': (0, 0, 0.03 * S(t * 2, 0.3)), 'r': [('y', 0.8 * S(t * 2))]},
            'wheels': {'r': [('y', 90 * t)]},
        }
        for n, p in ph.items():
            out['leg_' + n] = {'r': [('y', -17 * S(t, p))], 't': (0, 0, 0.16 * max(0, Cc(t, p)))}
        return out
    clip(ao, 'walk', 24, walk)

    # run (0.4 s loop): bolting. A bounding canter, the cart rattles and bounces, the wheels turn 270 degrees a cycle
    # = 9.4 px (natural pace 23.6 px/s; the rules' flee speed is 24)
    pr = {'HL': 0.0, 'HR': 0.1, 'FL': 0.45, 'FR': 0.55}

    def run(t):
        out = {
            'root': {},
            'body': {'t': (0, 0, 0.34 * max(0, S(t, 0.62)) - 0.04), 'r': [('y', 7 * S(t, 0.35))]},
            'neck': {'r': [('y', -10 * S(t, 0.35) - 8)]},
            'tail': {'r': [('y', -48 + 12 * S(t, 0.5))]},
            'cart': {'t': (0, 0, 0.12 + 0.14 * S(t * 2, 0.2)), 'r': [('y', -3 + 3 * S(t, 0.1)), ('x', 3.5 * S(t * 2))]},
            'wheels': {'r': [('y', 270 * t)]},
        }
        for n, p in pr.items():
            a = S(t, p)
            lift = max(0, Cc(t, p))
            out['leg_' + n] = {'r': [('y', (-38 if n[0] == 'F' else -32) * a + (0 if n[0] == 'F' else 6))],
                               't': (0, 0, 0.5 * lift)}
        return out
    clip(ao, 'run', 12, run)

    # death (0.9 s, holds): the horse goes down on its side, the cart tips over after it. The engine swaps to the
    # static cart_wreck (env_village.glb) for the corpse, as the 2D game does.
    stand = idle(0)
    rear = {'neck': {'r': [('y', -30)]}, 'tail': {'r': [('y', -30)]}, 'leg_FL': {'r': [('y', -24)]},
            'body': {'r': [('y', -8)]}, 'cart': {'r': [('y', -4)]}}
    down = {'body': {'r': [('x', 84)], 't': (0, -0.8, -2.5)}, 'neck': {'r': [('y', 28), ('x', 10)]},
            'tail': {'r': [('x', 30)]},
            'leg_FL': {'r': [('y', -24)]}, 'leg_FR': {'r': [('y', -34)]},
            'leg_HL': {'r': [('y', 20)]}, 'leg_HR': {'r': [('y', 28)]},
            'cart': {'r': [('x', 58), ('y', 6)], 't': (0, -1.6, -0.4)}, 'wheels': {'r': [('y', 45)]}}
    clip(ao, 'death', 27, keyed([(0, stand), (0.25, rear), (0.75, down),
                                 (0.86, merge(down, {'body': {'t': (0, 0, 0.2)}})), (1.0, down)]), loop=False)


# ================================================================================================ previews

def preview_setup(size, res=360):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x = sc.render.resolution_y = res
    sc.render.film_transparent = False
    sc.render.use_freestyle = True
    sc.render.line_thickness_mode = 'ABSOLUTE'
    sc.render.line_thickness = 1.3
    fs = sc.view_layers[0].freestyle_settings
    lset = fs.linesets[0] if len(fs.linesets) else fs.linesets.new('lines')
    if lset.linestyle is None:
        lset.linestyle = bpy.data.linestyles.new('line')
    lset.linestyle.color = C.hex_rgb('#3a2a20')[:3]
    lset.linestyle.thickness = 1.3
    sc.view_settings.view_transform = 'Standard'
    C.look_dev_world('#cfe3c4', strength=0.6)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.2
    sun.data.color = C.hex_rgb('#fff3d6')[:3]
    sun.data.angle = math.radians(8)
    sun.rotation_euler = (math.radians(50), math.radians(-25), math.radians(-150))
    sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = size
    sc.collection.objects.link(cam)
    sc.camera = cam
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, segments=32, radius=size)
    g = C.mesh_obj('ground', bm, [C.mat('preview_ground', '#8fbf5e')])
    C.paint(g, lambda co, n, p: (1, 1, 1))
    return cam


def aim(cam, center, yaw, elev, dist=60.0):
    y, e = math.radians(yaw), math.radians(elev)
    d = Vector((math.cos(e) * math.cos(y), math.cos(e) * math.sin(y), math.sin(e)))
    cam.location = Vector(center) + d * dist
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()


def toon_preview(ob, hide=()):
    for sl in ob.material_slots:
        m = sl.material
        b = m.node_tree.nodes['Principled BSDF']
        emit = m.get('base_hex') if b.inputs['Emission Strength'].default_value > 0 else None
        sl.material = C.toon_material(m, emit=emit)
        sl.material.use_backface_culling = bool(os.environ.get('VILLAGE_CULL'))


def render_sheet(path, shots, cols):
    import numpy as np
    sc = bpy.context.scene
    tiles = []
    tmp = os.path.join(os.path.dirname(path), '_tile_v.png')
    for fn in shots:
        fn()
        sc.render.filepath = tmp
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(tmp)
        tiles.append(np.array(img.pixels[:], dtype=np.float32).reshape(img.size[1], img.size[0], 4))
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
    print('[village] preview', path)


def show_roles(ob, hidden):
    """Preview only: push the faces of hidden roles far below the ground (the engine hides them by role instead)."""
    me = ob.data
    names = [m.name.replace('toon_', '') for m in me.materials]
    if not hasattr(show_roles, 'rest'):
        show_roles.rest = {}
    rest = show_roles.rest.setdefault(ob.name, [v.co.copy() for v in me.vertices])
    for v in me.vertices:
        v.co = rest[v.index]
    for p in me.polygons:
        if names[p.material_index] in hidden:
            for vi in p.vertices:
                me.vertices[vi].co = rest[vi] + Vector((0, 0, -500))
    me.update()


def preview(name, ao, ob, size, center, clips, variants):
    os.makedirs(PREVIEW, exist_ok=True)
    toon_preview(ob)
    cam = preview_setup(size)
    ao.animation_data_create()

    def pose(clip_name, f):
        ao.animation_data.action = bpy.data.actions[clip_name]
        bpy.context.scene.frame_set(int(f))
    shots = []
    for i, yaw in enumerate((0, -90, 180, 90, -55)):
        def s(yaw=yaw, i=i):
            show_roles(ob, variants[i % len(variants)])
            pose('idle', 0)
            aim(cam, center, yaw, 52 if yaw == -55 else 20)
        shots.append(s)
    for hidden in variants:
        def s(hidden=hidden):
            show_roles(ob, hidden)
            pose('idle', 0)
            aim(cam, center, -90, 52)
        shots.append(s)
    render_sheet(os.path.join(PREVIEW, name + '_turn.png'), shots, 5)
    shots = []
    for clip_name, frames in clips:
        for f in frames:
            def s(clip_name=clip_name, f=f):
                show_roles(ob, variants[0])
                pose(clip_name, f)
                aim(cam, center, -65, 40)
            shots.append(s)
    render_sheet(os.path.join(PREVIEW, name + '_poses.png'), shots, 6)


def run():
    if 'villager' in ONLY:
        ao, ob = build_villager()
        export(os.path.join(C.ASSETS, 'critter_villager.glb'), [ao, ob])
        if PREVIEW:
            preview('villager', ao, ob, 10, (0, 0, 3.2),
                    [('idle', [0, 30]), ('walk', [0, 6, 12, 18]), ('run', [0, 4, 8, 11]), ('death', [7, 14, 20, 30])],
                    [{'hat', 'basket', 'tool'}, {'basket', 'tool'}, {'hat', 'tool'}, {'hat', 'basket'}, {'basket'}])
    if 'cart' in ONLY:
        ao, ob = build_cart()
        export(os.path.join(C.ASSETS, 'critter_cart.glb'), [ao, ob])
        if PREVIEW:
            preview('cart', ao, ob, 24, (0, 0, 3.0),
                    [('idle', [0, 36]), ('walk', [0, 6, 12, 18]), ('run', [0, 3, 6, 9]), ('death', [7, 14, 20, 27])],
                    [{'load_hay', 'load_barrels'}, {'load_sacks', 'load_barrels'}, {'load_sacks', 'load_hay'}])
    print('[village] done')


if PREVIEW:
    PREVIEW = os.path.abspath(PREVIEW)
if __name__ == '__main__':
    run()
