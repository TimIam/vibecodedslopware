# The Endgame is 3D: the boss's adds (and the shared kit king.py builds on).
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender/adds.py [-- [--only gnasher,necro] [--preview <dir>] [--preview-only <dir>]]
#
# Writes the-endgame-is-3d/assets/add_<kind>.glb, one per add kind in the rules (world.js ADDS + the farms' bone
# cow and pig), and assets/README-adds.md (generated from the files on disk, hero_king.glb included).
# Units: 1 m = 1 world px, +X forward, +Z up, origin on the ground under the middle.
#
# Everything is built from primitives with bmesh and rigidly skinned (each part follows one bone), so the script is
# fully reproducible. Colour = material base colours, materials named by role, no textures, no UVs.

import bpy, bmesh, math, os, sys, json, struct
from mathutils import Matrix, Vector, Euler
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import eyecap  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.normpath(os.path.join(HERE, '..', 'assets'))
FPS = 24
PI2 = math.pi * 2


def lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c) + (1.0,)


# role -> colour. A model may override any of these. Names starting with glow_ (and those in EMIT) are emissive.
PAL = {
    'bone': '#e8e2cc', 'bone_dark': '#b8b09a', 'socket': '#2a2420', 'glow_socket': '#7cff8a', 'tooth': '#f6f1dc',
    'metal': '#c9d3de', 'gold': '#f2c84a', 'gold_dark': '#c8962a', 'gold_hi': '#fff2b0', 'gem': '#e0403a',
    'cape': '#8a1e18', 'wood': '#8a5a32', 'leather': '#7a5233', 'cloth': '#8b7355', 'cloth_trim': '#c8443a',
    'hat': '#d8c39a', 'hat_band': '#3f7a6e', 'robe': '#4a2a5e', 'robe_dark': '#2e1a3c', 'glow_shadow': '#c27bff',
    'glow_heal': '#7cff8a', 'horn': '#a8977a', 'hoof': '#4a4038', 'brass': '#d9a441', 'apple': '#d8473a',
    'leaf': '#6fa84a', 'fur': '#7d5234', 'fur_belly': '#5c3a24', 'fur_dark': '#4a2c1c', 'eye': '#ffd23f',
    'pupil': '#1c1410', 'mouth': '#4a1414', 'tongue': '#e07a7a', 'nose': '#2a1d14', 'blob': '#b8452a',
    'blob_dark': '#7e2a18', 'blob_light': '#d2643f', 'lip': '#7e2a18', 'eye_white': '#f4ecd2',
    'glow_spit': '#9ae03a', 'root': '#6a4a2c', 'shade': '#150d1c', 'glow_eye': '#7cff8a', 'staff_tip': '#7cff8a',
    'hand_light': '#7cff8a', 'rope': '#c9b27a', 'shoe': '#2a1d24', 'skin': '#f4c7a1', 'blush': '#f19a92',
    'eye_hi': '#ffffff', 'hair': '#f2efe2', 'ermine': '#f4ecd2', 'ermine_spot': '#2a1d14', 'cloth_main': '#ffd75a',
    'cloth_dark': '#4a4038', 'boots': '#5b3b25',
}
EMIT = {'staff_tip': 1.2, 'hand_light': 1.5}
SHINY = {'metal', 'gold', 'gold_dark', 'gold_hi', 'brass', 'cloth_main_plate'}


def make_material(name, col, shiny=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = lin(col)
    sh = shiny or name in SHINY
    bsdf.inputs['Roughness'].default_value = 0.35 if sh else 0.85
    bsdf.inputs['Metallic'].default_value = 0.6 if sh else 0.0
    if name.startswith('glow_') or name in EMIT:
        bsdf.inputs['Emission Color'].default_value = lin(col)
        bsdf.inputs['Emission Strength'].default_value = EMIT.get(name, 1.5)
    m.diffuse_color = lin(col)
    return m


# ------------------------------------------------------------------------------------------- mesh builder

def emat(rot):
    return Euler([math.radians(a) for a in rot], 'XYZ')


class Body:
    """Collects parts into one mesh. Every part gets one material (by role name) and one bone (rigid skinning)."""

    def __init__(self, bone_names):
        self.bones = list(bone_names)
        self.bm = bmesh.new()
        self.dl = self.bm.verts.layers.deform.verify()
        self.mats = []
        self.frames = [Matrix.Identity(4)]

    def push(self, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
        s = Vector((scale,) * 3) if isinstance(scale, (int, float)) else Vector(scale)
        self.frames.append(self.frames[-1] @ Matrix.LocRotScale(Vector(loc), emat(rot), s))

    def pop(self):
        self.frames.pop()

    @property
    def M(self):
        return self.frames[-1]

    def mi(self, name):
        if name not in self.mats:
            self.mats.append(name)
        return self.mats.index(name)

    def tag(self, verts, mat, bone, smooth=True):
        idx, bi = self.mi(mat), self.bones.index(bone)
        for f in {f for v in verts for f in v.link_faces}:
            f.material_index = idx
            f.smooth = smooth
        for v in verts:
            v[self.dl][bi] = 1.0

    def merge(self, bm2, mat, bone, smooth=True):
        me = bpy.data.meshes.new('tmp')
        bm2.to_mesh(me)
        bm2.free()
        n0 = len(self.bm.verts)
        self.bm.from_mesh(me)
        bpy.data.meshes.remove(me)
        self.bm.verts.ensure_lookup_table()
        self.tag(self.bm.verts[n0:], mat, bone, smooth)

    def sphere(self, c, s, mat, bone, seg=(8, 5), rot=(0, 0, 0), cut=None, thick=0.0, smooth=True, on=None):
        s = (s, s, s) if isinstance(s, (int, float)) else s
        m = self.M @ Matrix.LocRotScale(Vector(c), emat(rot), Vector(s))
        bm2 = bmesh.new()
        eyecap.unit(bm2, seg, on)
        if cut:   # cut(v) on the unit sphere -> True to remove that vertex
            bmesh.ops.delete(bm2, geom=[v for v in bm2.verts if cut(v.co)], context='VERTS')
            if thick:
                bmesh.ops.solidify(bm2, geom=bm2.faces[:], thickness=thick)
        for v in bm2.verts:
            v.co = m @ v.co
        self.merge(bm2, mat, bone, smooth)

    def box(self, c, s, mat, bone, rot=(0, 0, 0), smooth=False):
        m = self.M @ Matrix.LocRotScale(Vector(c), emat(rot), Vector(s))
        bm2 = bmesh.new()
        bmesh.ops.create_cube(bm2, size=1.0)
        for v in bm2.verts:
            v.co = m @ v.co
        self.merge(bm2, mat, bone, smooth)

    def cyl(self, p0, p1, r0, r1, mat, bone, seg=6, smooth=True, flat=1.0):
        self.tube([p0, p1], [r0, r1], mat, bone, seg=seg, smooth=smooth, flat=flat)

    def tube(self, pts, radii, mat, bone, seg=5, closed=False, smooth=True, flat=1.0, caps=True):
        """A swept tube through pts. A radius of 0 at an end makes a point. flat squashes the cross-section."""
        pts = [Vector(p) for p in pts]
        if isinstance(radii, (int, float)):
            radii = [radii] * len(pts)
        n = len(pts)
        tans = []
        for i in range(n):
            if closed:
                t = pts[(i + 1) % n] - pts[i - 1]
            else:
                t = pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]
            tans.append(t.normalized())
        ref = Vector((0, 0, 1)) if abs(tans[0].z) < 0.9 else Vector((1, 0, 0))
        u = tans[0].cross(ref).normalized()
        bm2 = bmesh.new()
        rings = []
        for i in range(n):
            if i:
                q = tans[i - 1].rotation_difference(tans[i])
                u = (q @ u).normalized()
            w = tans[i].cross(u).normalized()
            r = radii[i]
            if r <= 1e-4:
                rings.append([bm2.verts.new(pts[i])])
                continue
            ring = []
            for k in range(seg):
                a = PI2 * k / seg
                ring.append(bm2.verts.new(pts[i] + u * (math.cos(a) * r) + w * (math.sin(a) * r * flat)))
            rings.append(ring)
        pairs = [(i, i + 1) for i in range(n - 1)] + ([(n - 1, 0)] if closed else [])
        for i, j in pairs:
            a, b = rings[i], rings[j]
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                for k in range(seg):
                    bm2.faces.new((a[0], b[(k + 1) % seg], b[k]))
            elif len(b) == 1:
                for k in range(seg):
                    bm2.faces.new((a[k], a[(k + 1) % seg], b[0]))
            else:
                for k in range(seg):
                    bm2.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
        if not closed and caps:
            if len(rings[0]) > 1:
                bm2.faces.new(list(reversed(rings[0])))
            if len(rings[-1]) > 1:
                bm2.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces[:])
        for v in bm2.verts:
            v.co = self.M @ v.co
        self.merge(bm2, mat, bone, smooth)

    def ring(self, c, ra, rb, r, mat, bone, plane='xy', n=8, seg=3, flat=1.0):
        """A closed hoop: an ellipse (ra, rb) round c in the given plane, tube radius r."""
        c = Vector(c)
        pts = []
        for k in range(n):
            a = PI2 * k / n
            x, y = math.cos(a) * ra, math.sin(a) * rb
            pts.append(c + {'xy': Vector((x, y, 0)), 'yz': Vector((0, x, y)), 'xz': Vector((x, 0, y))}[plane])
        self.tube(pts, r, mat, bone, seg=seg, closed=True, flat=flat)

    def cone(self, p, tip, r, mat, bone, seg=4, flat=1.0):
        self.tube([p, tip], [r, 0], mat, bone, seg=seg, flat=flat)

    def slab(self, pts2, thick, mat, bone, smooth=False):
        """A flat prism: outline pts2 = [(x, z)] in the local XZ plane, thickness along local Y."""
        bm2 = bmesh.new()
        h = thick / 2
        fr = [bm2.verts.new((x, -h, z)) for x, z in pts2]
        bk = [bm2.verts.new((x, h, z)) for x, z in pts2]
        n = len(pts2)
        bm2.faces.new(fr)
        bm2.faces.new(list(reversed(bk)))
        for k in range(n):
            bm2.faces.new((fr[k], bk[k], bk[(k + 1) % n], fr[(k + 1) % n]))
        bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces[:])
        for v in bm2.verts:
            v.co = self.M @ v.co
        self.merge(bm2, mat, bone, smooth)

    def leaf(self, p, d, length, width, mat, bone, flat=0.25):
        p, d = Vector(p), Vector(d).normalized()
        pts = [p + d * (length * t) for t in (0, 0.3, 0.65, 1.0)]
        self.tube(pts, [0.02, width, width * 0.7, 0], mat, bone, seg=4, flat=flat)


# ------------------------------------------------------------------------------------------- rig + skin

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = FPS
    sc.unit_settings.scale_length = 1.0


def finish(name, B, bones, colours=None, scale=1.0, rig_name=None):
    """bones: [(name, head, parent)] or [(name, head, tail, parent)]. Returns (armature object, mesh object)."""
    sc = bpy.context.scene
    S = Vector((scale,) * 3) if isinstance(scale, (int, float)) else Vector(scale)
    for v in B.bm.verts:
        v.co = Vector((v.co.x * S.x, v.co.y * S.y, v.co.z * S.z))
    me = bpy.data.meshes.new(name)
    B.bm.to_mesh(me)
    B.bm.free()
    cols = dict(PAL)
    cols.update(colours or {})
    for m in B.mats:
        me.materials.append(make_material(m, cols[m]))
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    for b in B.bones:
        ob.vertex_groups.new(name=b)
    ad = bpy.data.armatures.new(rig_name or name + '_rig')
    arm = bpy.data.objects.new(rig_name or name + '_rig', ad)
    sc.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    for spec in bones:
        if len(spec) == 3:
            bn, h, par = spec
            h = Vector((h[0] * S.x, h[1] * S.y, h[2] * S.z))
            t = h + Vector((0, 0, 0.5))
        else:
            bn, h, t, par = spec
            h = Vector((h[0] * S.x, h[1] * S.y, h[2] * S.z))
            t = Vector((t[0] * S.x, t[1] * S.y, t[2] * S.z))
        eb = ad.edit_bones.new(bn)
        eb.head, eb.tail, eb.roll = h, t, 0
        if par:
            eb.parent = ad.edit_bones[par]
            eb.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    ob.parent = arm
    mod = ob.modifiers.new('rig', 'ARMATURE')
    mod.object = arm
    arm.animation_data_create()
    arm['clip_scale'] = tuple(S)
    return arm, ob


def marker(name, arm, bone, at):
    """An empty parented to a bone, axis-aligned at rest: a socket the engine can read or hang things on."""
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.3
    bpy.context.scene.collection.objects.link(e)
    e.parent = arm
    e.parent_type = 'BONE'
    e.parent_bone = bone
    bpy.context.view_layer.update()
    e.matrix_world = Matrix.Translation(Vector(at))
    return e


# ------------------------------------------------------------------------------------------- animation

def rest3(arm, bone):
    return arm.data.bones[bone].matrix_local.to_3x3()


def pose_quat(arm, bone, deg):
    """deg: XYZ rotation in armature axes (X fwd, Y left, Z up) -> the bone's local pose quaternion."""
    R = emat(deg).to_matrix()
    M = rest3(arm, bone)
    return (M.inverted() @ R @ M).to_quaternion()


def bone_scale(arm, bone, s):
    if isinstance(s, (int, float)):
        return Vector((s, s, s))
    M = rest3(arm, bone)   # columns = the bone's axes in armature space (axis-aligned for the rigs made here)
    return Vector([sum(abs(M[j][i]) * s[j] for j in range(3)) for i in range(3)])


def add3(a, b):
    return tuple(x + y for x, y in zip(a, b))


def make_clip(arm, name, keys, base=None, base_scale=None):
    """keys: [(frame, pose)]. pose keys, all optional (a bone not named sits in the base pose):
         'bone':  (rx, ry, rz) degrees in armature axes, added to base[bone]
         'bone@': (x, y, z) offset in armature axes (unscaled model units)
         'bone*': s or (sx, sy, sz) scale in armature axes
         'bone!': ((x, y, z), (rx, ry, rz)) absolute: where the bone's head goes (offset from rest, armature space)
                  and how it is turned, whatever its parents do (for crumbling apart).
       Every bone is keyed (rotation, location, scale) on every key so cross-fades never leave stale channels."""
    base = base or {}
    base_scale = base_scale or {}
    S = Vector(arm['clip_scale'])
    names = [b.name for b in arm.data.bones]
    arm.animation_data.action = None
    vals = []
    prev = {}
    for f, pose in keys:
        absolute = any(k.endswith('!') for k in pose)
        row = {}
        for b in names:
            pb = arm.pose.bones[b]
            pb.rotation_mode = 'QUATERNION'
            pb.scale = bone_scale(arm, b, pose.get(b + '*', base_scale.get(b, 1.0)))
            if b + '!' in pose:
                off, rot = pose[b + '!']
                off = Vector((off[0] * S.x, off[1] * S.y, off[2] * S.z))
                M = (Matrix.Translation(arm.data.bones[b].head_local + off) @ emat(rot).to_matrix().to_4x4()
                     @ rest3(arm, b).to_4x4() @ Matrix.Diagonal(pb.scale).to_4x4())
                pb.matrix = M
            else:
                pb.rotation_quaternion = pose_quat(arm, b, add3(base.get(b, (0, 0, 0)), pose.get(b, (0, 0, 0))))
                o = pose.get(b + '@', (0, 0, 0))
                pb.location = rest3(arm, b).inverted() @ Vector((o[0] * S.x, o[1] * S.y, o[2] * S.z))
            if absolute:
                bpy.context.view_layer.update()
            q = pb.rotation_quaternion.copy()
            if b in prev and prev[b].dot(q) < 0:
                q.negate()
            prev[b] = q
            row[b] = (pb.location.copy(), q, pb.scale.copy())
        vals.append((f, row))
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data.action = act
    for f, row in vals:
        for b in names:
            pb = arm.pose.bones[b]
            pb.location, pb.rotation_quaternion, pb.scale = row[b]
            pb.keyframe_insert('location', frame=f, group=b)
            pb.keyframe_insert('rotation_quaternion', frame=f, group=b)
            pb.keyframe_insert('scale', frame=f, group=b)
    return act


def stash(arm, acts):
    """Every action in its own muted NLA track so the exporter writes them all as separate clips."""
    arm.animation_data.action = None
    for a in acts:
        tr = arm.animation_data.nla_tracks.new()
        tr.name = a.name
        tr.strips.new(a.name, int(a.frame_range[0]), a)
        tr.mute = True
    arm.animation_data.action = acts[0]
    bpy.context.scene.frame_set(0)


def K(frames, fn):
    return [(f, fn(f)) for f in frames]


def mix(a, b, t):
    """Blend two poses (missing keys = zero / identity)."""
    out = {}
    for k in set(a) | set(b):
        if k.endswith('!'):
            za = a.get(k, ((0, 0, 0), (0, 0, 0)))
            zb = b.get(k, ((0, 0, 0), (0, 0, 0)))
            out[k] = (tuple(x + (y - x) * t for x, y in zip(za[0], zb[0])),
                      tuple(x + (y - x) * t for x, y in zip(za[1], zb[1])))
        elif k.endswith('*'):
            va, vb = a.get(k, 1.0), b.get(k, 1.0)
            va = (va,) * 3 if isinstance(va, (int, float)) else va
            vb = (vb,) * 3 if isinstance(vb, (int, float)) else vb
            out[k] = tuple(x + (y - x) * t for x, y in zip(va, vb))
        else:
            va, vb = a.get(k, (0, 0, 0)), b.get(k, (0, 0, 0))
            out[k] = tuple(x + (y - x) * t for x, y in zip(va, vb))
    return out


def export(path, objs):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_animations=True,
                              export_skins=True, export_animation_mode='ACTIONS', export_force_sampling=True,
                              export_yup=True, export_apply=False, export_morph=False, export_texcoords=False,
                              export_extras=False, export_cameras=False, export_lights=False)
    return path


def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


# =========================================================================================== humanoid skeletons
# One rig for every raised hero / civilian: the hero bone names plus a jaw. About 5.4 tall (rules radius 2).

SK_BONES = [
    ('root', (0, 0, 0), None), ('hips', (0, 0, 1.9), 'root'), ('chest', (0, 0, 2.5), 'hips'),
    ('head', (0, 0, 3.7), 'chest'), ('jaw', (0.15, 0, 3.85), 'head'),
    ('arm_L', (0, 0.95, 3.3), 'chest'), ('hand_L', (0, 1.1, 2.5), 'arm_L'),
    ('arm_R', (0, -0.95, 3.3), 'chest'), ('hand_R', (0, -1.1, 2.5), 'arm_R'),
    ('leg_L', (0, 0.42, 1.85), 'hips'), ('leg_R', (0, -0.42, 1.85), 'hips'),
]
SK_NAMES = [b[0] for b in SK_BONES]
SK_C, SK_S = Vector((0.1, 0, 4.5)), Vector((1.02, 0.98, 0.95))
SK_HAND_L, SK_HAND_R = Vector((0, 1.15, 1.62)), Vector((0, -1.15, 1.62))


def skx(y, z, grow=0.0):
    k = 1 - (y / SK_S.y) ** 2 - ((z - SK_C.z) / SK_S.z) ** 2
    return SK_C.x + SK_S.x * math.sqrt(max(k, 0)) + grow


def skeleton_body(B, robe=None, ribs=True):
    bn = 'bone'
    for s, leg in ((1, 'leg_L'), (-1, 'leg_R')):
        y = 0.42 * s
        if not robe:
            B.tube([(0, y, 1.85), (0.06, y, 1.05), (0, y, 0.2)], [0.15, 0.12, 0.13], bn, leg, seg=5)
            B.sphere((0.04, y, 1.03), 0.2, bn, leg, seg=(6, 4))
        B.box((0.22, y, 0.13), (0.8, 0.36, 0.26), bn, leg, smooth=True)
    for s, arm, hand in ((1, 'arm_L', 'hand_L'), (-1, 'arm_R', 'hand_R')):
        B.cyl((0, 0.95 * s, 3.3), (0, 1.1 * s, 2.5), 0.13, 0.11, bn, arm, seg=5)
        B.sphere((0, 0.95 * s, 3.32), 0.22, bn, arm, seg=(6, 4))
        B.cyl((0, 1.1 * s, 2.5), (0, 1.15 * s, 1.78), 0.11, 0.1, bn, hand, seg=5)
        B.sphere((0.02, 1.15 * s, 1.62), (0.24, 0.2, 0.26), bn, hand, seg=(6, 4))
    if not robe:
        B.sphere((0, 0, 1.9), (0.45, 0.78, 0.36), bn, 'hips', seg=(8, 5))
    B.cyl((0, 0, 1.9), (0, 0, 3.72), 0.15, 0.15, bn, 'chest', seg=5)
    if ribs:
        for z, k in ((2.62, 0.82), (2.92, 1.0), (3.22, 0.9)):
            B.ring((0.08, 0, z), 0.62 * k, 0.86 * k, 0.1, bn, 'chest', plane='xy', n=8, seg=3)
        B.box((0.62, 0, 2.95), (0.12, 0.22, 0.8), bn, 'chest', smooth=True)
    B.cyl((0, -0.95, 3.36), (0, 0.95, 3.36), 0.12, 0.12, bn, 'chest', seg=5)
    # the skull: big, round, a little goofy
    B.sphere(SK_C, SK_S, bn, 'head', seg=(10, 7))
    for s in (1, -1):
        y = 0.38 * s
        B.sphere((skx(y, 4.55) - 0.08, y, 4.55), (0.14, 0.27, 0.31), 'socket', 'head', seg=(6, 4))
        B.sphere((skx(y, 4.55) + 0.02, y * 0.96, 4.52), (0.06, 0.09, 0.1), 'glow_socket', 'head', seg=(4, 3))
    B.sphere((skx(0, 4.14) - 0.02, 0, 4.14), (0.06, 0.1, 0.12), 'socket', 'head', seg=(4, 3))
    # upper teeth: one cream bar under the cheeks, the jaw with its own bar
    B.box((0.6, 0, 3.78), (0.44, 0.9, 0.2), 'tooth', 'head', smooth=True)
    B.sphere((0.42, 0, 3.6), (0.62, 0.6, 0.24), bn, 'jaw', seg=(8, 4))
    B.box((0.72, 0, 3.66), (0.4, 0.8, 0.16), 'tooth', 'jaw', smooth=True)


def g_sword(B, bone, blade=2.3, notch=False):
    B.cyl((0, 0, -0.4), (0, 0, 0.3), 0.09, 0.09, 'leather', bone, seg=5)
    B.box((0, 0, 0.36), (0.2, 0.8, 0.15), 'metal', bone)
    w = 0.22
    out = [(-w, 0.42), (w, 0.42), (w, 0.42 + blade * 0.8), (0, 0.42 + blade), (-w, 0.42 + blade * 0.8)]
    if notch:
        out = [(-w, 0.42), (w, 0.42), (w, 0.42 + blade * 0.45), (w * 0.2, 0.42 + blade * 0.52),
               (w, 0.42 + blade * 0.6), (w, 0.42 + blade * 0.8), (0, 0.42 + blade), (-w, 0.42 + blade * 0.8)]
    B.slab(out, 0.08, 'metal', bone)


def g_shield(B, bone):
    B.cyl((0, 0, -0.08), (0, 0, 0.1), 1.2, 1.18, 'metal', bone, seg=12)
    B.cyl((0, 0, 0.08), (0, 0, 0.18), 1.0, 0.96, 'cloth_trim', bone, seg=12)
    B.sphere((0, 0, 0.2), (0.34, 0.34, 0.22), 'metal', bone, seg=(6, 4))


def g_staff(B, bone, tip_mat, up=3.4, down=1.5):
    B.tube([(0, 0, -down), (0.06, 0.04, -0.3), (-0.05, 0, 1.0), (0.06, -0.03, 2.2), (0, 0, up)], 0.1, 'wood', bone,
           seg=5)
    for s in (1, -1):
        B.tube([(0, 0, up), (0, 0.34 * s, up + 0.25), (0, 0.36 * s, up + 0.65)], [0.09, 0.08, 0.0], 'wood', bone,
               seg=4)
    B.sphere((0, 0, up + 0.5), 0.3, tip_mat, bone, seg=(8, 5))
    return Vector((0, 0, up + 0.5))


def g_robe(B, hood=True):
    B.tube([(0, 0, 0.18), (0, 0, 1.9), (0, 0, 3.05)], [1.2, 0.92, 0.72], 'robe', 'hips', seg=10)
    B.ring((0, 0, 0.3), 1.22, 1.22, 0.13, 'robe_dark', 'hips', n=10, seg=3)
    B.tube([(0, 0, 2.3), (0, 0, 3.45)], [0.95, 0.92], 'robe', 'chest', seg=10)
    for s, arm in ((1, 'arm_L'), (-1, 'arm_R')):
        B.cyl((0, 0.93 * s, 3.4), (0, 1.12 * s, 2.45), 0.3, 0.42, 'robe', arm, seg=6)
    if hood:
        B.sphere((-0.3, 0, 4.62), (1.2, 1.16, 1.12), 'robe', 'head', seg=(10, 7))
        B.ring((0.3, 0, 4.58), 1.03, 0.98, 0.13, 'robe_dark', 'head', plane='yz', n=10, seg=3)
        B.tube([(-0.9, 0, 5.2), (-1.5, 0, 5.1), (-1.85, 0, 4.5)], [0.55, 0.36, 0.0], 'robe', 'head', seg=6)


SKEL_KINDS = ['skeleton', 'skel_tank', 'skel_melee', 'skel_caster', 'skel_healer', 'skel_rider', 'skel_king']
SKEL_STYLE = {'skeleton': 'claw', 'skel_tank': 'bash', 'skel_melee': 'slash', 'skel_caster': 'staff',
              'skel_healer': 'bless', 'skel_rider': 'stab', 'skel_king': 'claw'}


def build_skel(kind):
    reset()
    B = Body(SK_NAMES)
    cols = {}
    marks = []
    robe = kind in ('skel_caster', 'skel_healer')
    skeleton_body(B, robe=robe, ribs=not robe)
    if kind == 'skeleton':
        # a dead civilian: his flat cap, his neckerchief, one shoe he was buried in
        B.sphere((-0.05, 0, 5.12), (1.08, 1.06, 0.42), 'cloth', 'head', seg=(10, 4))
        B.sphere((0.8, 0, 5.02), (0.62, 0.72, 0.1), 'cloth', 'head', seg=(8, 3))
        B.ring((0, 0, 3.5), 0.42, 0.5, 0.17, 'cloth_trim', 'chest', n=8, seg=4)
        B.cone((0.3, 0.1, 3.45), (0.75, 0.2, 2.75), 0.3, 'cloth_trim', 'chest', seg=4, flat=0.4)
        B.sphere((0.26, 0.42, 0.2), (0.6, 0.34, 0.32), 'leather', 'leg_L', seg=(8, 4))
        B.cyl((0, 0.42, 0.3), (0, 0.42, 0.75), 0.26, 0.24, 'leather', 'leg_L', seg=6)
        # patched trousers: a ragged scrap round the hips
        B.tube([(0, 0, 1.45), (0, 0, 2.12)], [0.86, 0.72], 'cloth', 'hips', seg=8)
    if kind == 'skel_tank':
        cols['cloth_trim'] = '#7a8794'
        # a dented helm with a nose guard and what is left of the crest, the shield still strapped on
        B.sphere((0.0, 0, 4.72), (1.14, 1.1, 0.98), 'metal', 'head', seg=(10, 6), cut=lambda v: v.z < -0.12)
        B.ring((0.0, 0, 4.62), 1.15, 1.11, 0.1, 'metal', 'head', n=10, seg=3)
        B.box((skx(0, 4.5, 0.08), 0, 4.42), (0.12, 0.2, 0.6), 'metal', 'head')
        B.tube([(0.7, 0, 5.62), (0.0, 0, 5.95), (-0.8, 0, 5.8), (-1.15, 0, 5.3)], [0.12, 0.26, 0.26, 0.05],
               'cloth_trim', 'head', seg=5, flat=0.45)
        B.push(SK_HAND_L + Vector((0.3, 0.3, 0.35)))
        B.push((0, 0, 0), (-90, 0, 20))
        g_shield(B, 'hand_L')
        B.pop(); B.pop()
        B.sphere((0, -1.0, 3.42), (0.5, 0.46, 0.34), 'metal', 'arm_R', seg=(8, 4))
        cols['cloth_trim'] = '#c8443a'
    if kind == 'skel_melee':
        # a ragged red headband with tails, a big notched blade
        B.ring((0.08, 0, 4.92), 0.96, 0.92, 0.13, 'cloth_trim', 'head', n=10, seg=3)
        for dy in (0.2, -0.15):
            B.tube([(-0.85, dy, 4.92), (-1.4, dy * 2, 4.7), (-1.85, dy * 3, 4.2)], [0.13, 0.12, 0.0], 'cloth_trim',
                   'head', seg=4, flat=0.4)
        B.push(SK_HAND_R, (0, 55, 0))
        g_sword(B, 'hand_R', blade=2.7, notch=True)
        B.pop()
        B.sphere((0, 1.0, 3.42), (0.46, 0.44, 0.32), 'leather', 'arm_L', seg=(8, 4))
    if kind == 'skel_caster':
        cols.update({'robe': '#3a3f8e', 'robe_dark': '#262a66', 'staff_tip': '#c27bff'})
        g_robe(B)
        B.push(SK_HAND_R, (0, 60, 0))
        tip = g_staff(B, 'hand_R', 'staff_tip')
        tipw = B.M @ tip
        B.pop()
        marks.append(('tip', 'hand_R', tipw))
    if kind == 'skel_healer':
        cols.update({'robe': '#2f7a48', 'robe_dark': '#1f5632', 'hand_light': '#7cff8a'})
        g_robe(B, hood=False)
        # a wreath where the hood would be, the green light floating over the left hand
        B.ring((0.05, 0, 5.02), 0.86, 0.82, 0.14, 'leaf', 'head', n=10, seg=3)
        for a in range(0, 360, 60):
            r = math.radians(a + 20)
            B.leaf((0.05 + math.cos(r) * 0.86, math.sin(r) * 0.82, 5.05), (math.cos(r) * 0.6, math.sin(r) * 0.6, 0.8),
                   0.55, 0.2, 'leaf', 'head')
        B.tube([(0.5, 0.25, 3.4), (0.72, 0.3, 2.3), (0.95, 0.32, 0.6)], 0.12, 'gold', 'hips', seg=4, flat=0.3)
        B.tube([(0.5, -0.25, 3.4), (0.72, -0.3, 2.3), (0.95, -0.32, 0.6)], 0.12, 'gold', 'hips', seg=4, flat=0.3)
        light = SK_HAND_L + Vector((0.1, 0.0, -0.55))
        B.sphere(light, 0.34, 'hand_light', 'hand_L', seg=(8, 5))
        marks.append(('tip', 'hand_L', light))
    if kind == 'skel_rider':
        # the Weird Guy's wide felt hat with its teal band, what is left of his scarf, a knife
        B.sphere((0, 0, 5.12), (1.9, 1.9, 0.16), 'hat', 'head', seg=(12, 3))
        B.sphere((0, 0, 5.2), (0.98, 0.98, 0.78), 'hat', 'head', seg=(10, 5), cut=lambda v: v.z < -0.05)
        B.ring((0, 0, 5.3), 0.99, 0.99, 0.1, 'hat_band', 'head', n=10, seg=3)
        B.ring((0, 0, 3.5), 0.42, 0.5, 0.17, 'hat_band', 'chest', n=8, seg=4)
        B.tube([(-0.35, 0.1, 3.5), (-0.95, 0.2, 3.3), (-1.5, 0.15, 2.7)], [0.2, 0.18, 0.0], 'hat_band', 'chest',
               seg=4, flat=0.4)
        B.push(SK_HAND_R, (0, 75, 0))
        B.cyl((0, 0, -0.3), (0, 0, 0.22), 0.09, 0.09, 'leather', 'hand_R', seg=5)
        B.box((0, 0, 0.26), (0.16, 0.5, 0.12), 'metal', 'hand_R')
        B.slab([(-0.16, 0.3), (0.16, 0.3), (0.2, 0.95), (0.1, 1.6), (-0.1, 1.0)], 0.07, 'metal', 'hand_R')
        B.pop()
        B.tube([(0, 0, 1.5), (0, 0, 2.1)], [0.8, 0.7], 'leather', 'hips', seg=8)
    if kind == 'skel_king':
        # gold crown with the red stone, gold breastplate, the red cape
        crown(B, Vector((0.05, 0, 5.1)), 0.86, 'head')
        B.sphere((0.1, 0, 2.95), (0.84, 1.0, 0.78), 'gold', 'chest', seg=(8, 5))
        for s in (1, -1):
            B.sphere((0, 1.0 * s, 3.45), (0.52, 0.5, 0.36), 'gold_dark', 'chest', seg=(6, 4))
        B.tube([(-0.5, 0, 3.5), (-0.95, 0, 2.5), (-1.2, 0, 1.3), (-1.4, 0, 0.3)], [0.8, 1.0, 1.12, 1.2], 'cape',
               'chest', seg=6, flat=0.22)
        B.ring((0, 0, 3.58), 0.5, 0.66, 0.2, 'ermine', 'chest', n=8, seg=3)
    scale = 1.0
    arm, ob = finish('add_' + kind, B, SK_BONES, cols, scale)
    acts = skel_clips(arm, kind)
    stash(arm, acts)
    extra = [marker(n, arm, b, p) for n, b, p in marks]
    return arm, ob, extra


def crown(B, c, r, bone, points=5):
    B.tube([c, c + Vector((0, 0, 0.42))], [r, r * 1.06], 'gold', bone, seg=10, caps=False)
    B.sphere(c + Vector((0, 0, 0.1)), (r * 0.95, r * 0.95, 0.5), 'cape', bone, seg=(6, 3))
    for k in range(points):
        a = PI2 * k / points
        p = c + Vector((math.cos(a) * r * 1.03, math.sin(a) * r * 1.03, 0.36))
        tip = c + Vector((math.cos(a) * r * 1.18, math.sin(a) * r * 1.18, 1.02))
        B.cone(p, tip, 0.24, 'gold', bone, seg=4)
        B.sphere(tip, 0.11, 'gold_hi', bone, seg=(4, 3))
    B.sphere(c + Vector((r * 1.03, 0, 0.2)), (0.1, 0.17, 0.17), 'gem', bone, seg=(6, 4))


def skel_clips(arm, kind):
    style = SKEL_STYLE[kind]
    base = {'chest': (0, 6, 0), 'head': (0, -5, 0), 'arm_L': (8, -6, 0), 'arm_R': (-8, -6, 0),
            'hand_L': (0, -25, 0), 'hand_R': (0, -25, 0)}
    if style == 'bash':
        base.update({'arm_L': (18, -28, 0), 'hand_L': (0, -50, 0)})
    if style == 'slash':
        base.update({'arm_R': (-12, -10, 0), 'hand_R': (0, -45, 0)})
    if style == 'staff':
        base.update({'arm_R': (-10, -20, 0), 'hand_R': (0, -40, 0)})
    if style == 'bless':
        base.update({'arm_L': (10, -25, 0), 'hand_L': (0, -60, 0)})
    if style == 'stab':
        base.update({'arm_R': (-12, -20, 0), 'hand_R': (0, -50, 0)})
    armed_R = style in ('slash', 'staff', 'stab')
    armed_L = style in ('bash', 'bless')
    acts = []

    def idle(f):
        s, s2 = math.sin(PI2 * f / 48), math.sin(PI2 * f / 24)
        jaw = 18 * max(0.0, math.sin(PI2 * (f - 18) / 8)) if 18 <= f <= 34 else 0.0
        return {'chest': (2 * s, 1.5 * s2, 3 * s), 'head': (7 * s, 2 * s2, 5 * s), 'jaw': (0, jaw, 0),
                'hips@': (0, 0, -0.05 + 0.05 * s2), 'arm_L': (3 * s, 3 * s2, 0), 'arm_R': (3 * s, -3 * s2, 0)}
    acts.append(make_clip(arm, 'idle', K(range(0, 49, 2), idle), base))

    def walk(f):
        s, c = math.sin(PI2 * f / 24), math.cos(PI2 * f / 24)
        p = {'leg_L': (0, -30 * s, 0), 'leg_R': (0, 30 * s, 0), 'hips': (5 * s, 4, -6 * s),
             'chest': (-4 * s, 6, 9 * s), 'head': (9 * s, -6, -5 * s), 'jaw': (0, 10 * abs(c), 0),
             'hips@': (0, 0, 0.14 * abs(c) - 0.1),
             'arm_L': (0, -38 + 14 * s, 0), 'hand_L': (0, -18 - 8 * c, 0),
             'arm_R': (0, -38 - 14 * s, 0), 'hand_R': (0, -18 + 8 * c, 0)}
        if armed_R:
            p['arm_R'], p['hand_R'] = (0, -8 - 8 * s, 0), (0, 4 * c, 0)
        if armed_L:
            p['arm_L'], p['hand_L'] = (0, -6 + 8 * s, 0), (0, 4 * c, 0)
        return p
    acts.append(make_clip(arm, 'walk', K(range(0, 25, 2), walk), base))

    if style == 'claw':
        atk = [(0, {}),
               (1, {'arm_L': (-10, -60, 0), 'arm_R': (10, -60, 0), 'chest': (0, -12, 0), 'jaw': (0, 34, 0),
                    'hips@': (0, 0, 0.12)}),
               (3, {'arm_L': (-18, -100, 0), 'arm_R': (18, -100, 0), 'hand_L': (0, 10, 0), 'hand_R': (0, 10, 0),
                    'chest': (0, 20, 0), 'head': (0, -14, 0), 'jaw': (0, 2, 0), 'hips@': (0.35, 0, -0.1),
                    'hips': (0, 8, 0)}),
               (6, {'arm_L': (-8, -60, 0), 'arm_R': (8, -60, 0), 'chest': (0, 10, 0), 'hips@': (0.15, 0, -0.05)}),
               (10, {})]
    elif style == 'bash':
        atk = [(0, {}),
               (1, {'arm_L': (10, 30, 0), 'chest': (0, -6, 22), 'hips@': (-0.1, 0, 0)}),
               (3, {'arm_L': (-8, -62, 0), 'hand_L': (0, 28, 0), 'chest': (0, 14, -26), 'hips': (0, 8, 0),
                    'hips@': (0.45, 0, -0.1), 'head': (0, -8, 14), 'jaw': (0, 24, 0)}),
               (6, {'arm_L': (-4, -40, 0), 'chest': (0, 8, -12), 'hips@': (0.2, 0, 0)}),
               (10, {})]
    else:   # slash / stab (and the casters' fallback): the right arm comes down
        atk = [(0, {}),
               (1, {'arm_R': (-25, -150, 0), 'hand_R': (0, -10, 0), 'chest': (0, -10, -18), 'head': (0, 4, 8),
                    'jaw': (0, 30, 0), 'hips@': (0, 0, 0.12)}),
               (3, {'arm_R': (8, -50, 0), 'hand_R': (0, 14, 0), 'chest': (0, 18, 24), 'hips': (0, 8, 0),
                    'head': (0, -10, -10), 'jaw': (0, 0, 0), 'hips@': (0.3, 0, -0.15)}),
               (6, {'arm_R': (4, -30, 0), 'chest': (0, 10, 12), 'hips@': (0.12, 0, -0.08)}),
               (10, {})]
    cast = None
    if style == 'staff':
        cast = [(0, {}),
                (1, {'arm_R': (0, 20, 0), 'chest': (0, -8, -12), 'arm_L': (0, -30, 0)}),
                (3, {'arm_R': (-4, -70, 0), 'hand_R': (0, 100, 0), 'arm_L': (-8, -80, 0), 'hand_L': (0, 20, 0),
                     'chest': (0, 12, 14), 'head': (0, -8, 0), 'jaw': (0, 28, 0), 'hips@': (0.15, 0, 0.1)}),
                (7, {'arm_R': (-4, -60, 0), 'hand_R': (0, 84, 0), 'arm_L': (-6, -60, 0), 'chest': (0, 8, 8),
                     'jaw': (0, 12, 0)}),
                (12, {})]
    if style == 'bless':
        cast = [(0, {}),
                (1, {'arm_L': (0, 10, 0), 'chest': (0, 6, 0)}),
                (3, {'arm_L': (22, -135, 0), 'hand_L': (0, 55, 0), 'arm_R': (-30, -40, 0), 'chest': (0, -10, 0),
                     'head': (0, -20, 0), 'jaw': (0, 26, 0), 'hips@': (0, 0, 0.2)}),
                (8, {'arm_L': (20, -125, 0), 'hand_L': (0, 50, 0), 'arm_R': (-24, -30, 0), 'chest': (0, -8, 0),
                     'head': (0, -16, 0), 'jaw': (0, 10, 0), 'hips@': (0, 0, 0.12)}),
                (12, {})]
    acts.append(make_clip(arm, 'attack', [(f, p) for f, p in (cast[:-1] + [(10, {})] if cast else atk)
                                          if f <= 10], base))
    if cast:
        acts.append(make_clip(arm, 'cast', cast, base))

    up = {'arm_L': (14, -165, 0), 'arm_R': (-14, -165, 0), 'hand_L': (0, 20, 0), 'hand_R': (0, 20, 0),
          'head': (0, -22, 0), 'jaw': (0, 30, 0)}
    spawn = [(0, dict(up, **{'root@': (0, 0, -6.4)})),
             (6, dict(up, **{'root@': (0, 0, -3.6), 'arm_L': (24, -150, 0), 'arm_R': (-24, -150, 0)})),
             (11, {'root@': (0, 0, -1.2), 'arm_L': (40, -70, 0), 'arm_R': (-40, -70, 0), 'chest': (0, 24, 0),
                   'head': (0, -10, 0), 'jaw': (0, 12, 0)}),
             (15, {'root@': (0, 0, 0.3), 'arm_L': (45, -10, 0), 'arm_R': (-45, -10, 0), 'chest': (0, -6, 0),
                   'leg_L': (12, 0, 0), 'leg_R': (-12, 0, 0)}),
             (18, {'root@': (0, 0, 0), 'hips@': (0, 0, -0.18), 'chest': (0, 8, 0)}),
             (20, {})]
    acts.append(make_clip(arm, 'spawn', spawn, base))

    # crumble: every bone goes its own way and ends lying on the ground
    pile = {'hips!': ((0, 0, -1.58), (0, 12, 0)),
            'leg_L!': ((0.25, 0.3, -1.62), (0, -84, 22)), 'leg_R!': ((-0.3, -0.35, -1.62), (0, 82, 28)),
            'chest!': ((-0.45, 0, -1.7), (0, -82, 10)),
            'arm_L!': ((-0.9, 0.7, -3.1), (84, 0, 35)), 'hand_L!': ((0.9, 0.9, -2.35), (0, -86, -25)),
            'arm_R!': ((-1.0, -0.7, -3.1), (-84, 0, -30)), 'hand_R!': ((0.6, -1.0, -2.35), (0, -86, 20)),
            'head!': ((1.45, -0.25, -2.75), (0, 78, 25)), 'jaw!': ((2.4, 0.8, -3.6), (0, -8, 60))}
    startle = {'hips@': (0, 0, 0.28), 'jaw': (0, 36, 0), 'arm_L': (30, -30, 0), 'arm_R': (-30, -30, 0),
               'head': (0, -14, 0)}
    mid = mix({}, pile, 0.72)
    mid['head!'] = ((0.5, -0.1, -0.6), (0, 20, 8))
    mid['jaw!'] = ((0.9, 0.3, -1.6), (0, 30, 20))
    late = dict(pile)
    late['head!'] = ((1.1, -0.2, -2.45), (0, 55, 18))
    late['jaw!'] = ((2.1, 0.7, -3.3), (0, 4, 48))
    bounce = dict(pile)
    bounce['head!'] = ((1.3, -0.22, -2.4), (0, 68, 22))
    death = [(0, {}), (3, startle), (9, mid), (13, late), (16, bounce), (20, pile)]
    acts.append(make_clip(arm, 'death', death, base))

    if kind == 'skel_rider':
        def run(f):
            s, c = math.sin(PI2 * f / 12), math.cos(PI2 * f / 12)
            return {'leg_L': (0, -52 * s, 0), 'leg_R': (0, 52 * s, 0), 'hips': (0, 24, -8 * s),
                    'chest': (0, 12, 12 * s), 'head': (0, -30, -4 * s), 'jaw': (0, 16 + 10 * c, 0),
                    'hips@': (0.2, 0, 0.3 * abs(c) - 0.1), 'arm_L': (10, 40 * s - 10, 0), 'hand_L': (0, -30, 0),
                    'arm_R': (-20, -120 - 10 * s, 0), 'hand_R': (0, 30, 0)}
        acts.append(make_clip(arm, 'run', K(range(0, 13), run), base))
        leap = [(0, {'hips@': (0, 0, -0.5), 'leg_L': (0, -40, 0), 'leg_R': (0, -30, 0), 'hips': (0, 30, 0),
                     'arm_R': (-20, -150, 0), 'arm_L': (10, 40, 0), 'head': (0, -30, 0)}),
                (2, {'root': (0, 30, 0), 'hips': (0, 10, 0), 'leg_L': (0, 50, 0), 'leg_R': (0, 25, 0),
                     'arm_R': (-20, -175, 0), 'hand_R': (0, 20, 0), 'arm_L': (20, -120, 0), 'head': (0, -40, 0),
                     'jaw': (0, 40, 0), 'root@': (0, 0, 0.5)}),
                (4, {'root': (0, 42, 0), 'hips': (0, 6, 0), 'leg_L': (0, 30, 0), 'leg_R': (0, 55, 0),
                     'arm_R': (-10, -165, 0), 'hand_R': (0, 30, 0), 'arm_L': (25, -100, 0), 'head': (0, -46, 0),
                     'jaw': (0, 44, 0), 'root@': (0, 0, 0.5)}),
                (6, {'root': (0, 16, 0), 'hips': (0, 22, 0), 'hips@': (0.2, 0, -0.5), 'leg_L': (0, -55, 0),
                     'leg_R': (0, -30, 0), 'arm_R': (0, -62, 0), 'hand_R': (0, 30, 0), 'arm_L': (20, -40, 0),
                     'head': (0, -20, 0), 'jaw': (0, 6, 0)})]
        acts.append(make_clip(arm, 'leap', leap, base))
    return acts


# =========================================================================================== bone cow / bone pig
# One four-legged rig, authored at cow size (11 x 4 x 7); the pig is the same build squashed (7 x 3.5 x 4).

Q_BONES = [
    ('root', (0, 0, 0), None), ('body', (0, 0, 4.2), 'root'), ('neck', (2.3, 0, 4.6), 'body'),
    ('head', (3.6, 0, 5.3), 'neck'), ('jaw', (3.75, 0, 4.9), 'head'),
    ('leg_FL', (2.0, 0.9, 3.7), 'body'), ('leg_FR', (2.0, -0.9, 3.7), 'body'),
    ('leg_BL', (-3.0, 0.9, 3.8), 'body'), ('leg_BR', (-3.0, -0.9, 3.8), 'body'),
    ('tail', (-3.7, 0, 4.6), 'body'),
]
Q_NAMES = [b[0] for b in Q_BONES]
Q_SCALE = {'skel_cow': (1.0, 1.0, 1.0), 'skel_pig': (0.64, 0.95, 0.6)}


def build_quad(kind):
    reset()
    pig = kind == 'skel_pig'
    B = Body(Q_NAMES)
    bn = 'bone'
    B.tube([(-3.75, 0, 4.5), (-1.5, 0, 4.78), (1.0, 0, 4.82), (2.4, 0, 4.6)], 0.24, bn, 'body', seg=5)
    for x, k in ((-1.7, 0.84), (-0.8, 1.0), (0.1, 1.06), (1.0, 1.0), (1.85, 0.82)):
        B.ring((x, 0, 4.82 - 1.3 * k), 1.3 * k, 1.3 * k, 0.13, bn, 'body', plane='yz', n=8, seg=3)
    B.cyl((-1.7, 0, 2.5), (1.85, 0, 2.62), 0.13, 0.13, bn, 'body', seg=4)
    B.sphere((-3.1, 0, 4.25), (0.8, 1.25, 0.62), bn, 'body', seg=(8, 5))
    for s in (1, -1):
        B.sphere((2.0, 1.02 * s, 4.15), (0.6, 0.2, 0.82), bn, 'body', seg=(6, 4))
    for s, fl, bl in ((1, 'leg_FL', 'leg_BL'), (-1, 'leg_FR', 'leg_BR')):
        y = 0.9 * s
        B.tube([(2.0, y, 3.8), (2.16, y, 2.0), (2.0, y, 0.4)], [0.22, 0.17, 0.16], bn, fl, seg=5)
        B.sphere((2.16, y, 2.0), 0.28, bn, fl, seg=(6, 4))
        B.cyl((2.0, y, 0.42), (2.06, y, 0), 0.27, 0.33, 'hoof', fl, seg=6)
        B.tube([(-3.0, y, 3.9), (-3.45, y, 2.1), (-3.0, y, 0.4)], [0.24, 0.17, 0.16], bn, bl, seg=5)
        B.sphere((-3.45, y, 2.1), 0.28, bn, bl, seg=(6, 4))
        B.cyl((-3.0, y, 0.42), (-2.94, y, 0), 0.27, 0.33, 'hoof', bl, seg=6)
    B.tube([(2.3, 0, 4.6), (3.0, 0, 5.0), (3.7, 0, 5.3)], [0.3, 0.27, 0.27], bn, 'neck', seg=5)
    # skull
    B.sphere((4.0, 0, 5.5), (0.92, 0.86, 0.8), bn, 'head', seg=(8, 6))
    if pig:
        B.tube([(4.4, 0, 5.4), (5.2, 0, 5.15), (5.7, 0, 5.05)], [0.66, 0.6, 0.72], bn, 'head', seg=7, flat=0.95)
        for s in (1, -1):
            B.sphere((5.74, 0.26 * s, 5.08), (0.08, 0.14, 0.2), 'socket', 'head', seg=(4, 3))
            B.cone((5.0, 0.5 * s, 4.75), (5.25, 0.72 * s, 5.5), 0.14, 'tooth', 'jaw', seg=4)
    else:
        B.tube([(4.4, 0, 5.4), (5.25, 0, 5.05), (5.85, 0, 4.92)], [0.64, 0.5, 0.54], bn, 'head', seg=6, flat=0.85)
        for s in (1, -1):
            B.sphere((5.9, 0.22 * s, 5.02), (0.08, 0.1, 0.12), 'socket', 'head', seg=(4, 3))
            B.tube([(3.75, 0.6 * s, 6.0), (3.6, 1.3 * s, 6.25), (3.85, 1.55 * s, 6.95)], [0.22, 0.18, 0.0], 'horn',
                   'head', seg=5)
    for s in (1, -1):
        B.sphere((4.42, 0.66 * s, 5.58), (0.3, 0.14, 0.3), 'socket', 'head', seg=(6, 4))
        B.sphere((4.46, 0.74 * s, 5.58), (0.13, 0.08, 0.13), 'glow_socket', 'head', seg=(4, 3))
    B.box((5.1, 0, 4.88), (1.1, 0.7, 0.16), 'tooth', 'head', smooth=True)
    B.tube([(3.9, 0, 4.82), (5.0, 0, 4.58), (5.65, 0, 4.55)], [0.3, 0.28, 0.24], bn, 'jaw', seg=5, flat=0.6)
    B.box((5.2, 0, 4.7), (0.9, 0.56, 0.14), 'tooth', 'jaw', smooth=True)
    if pig:
        # the apple it was served with, and a tail that kept its curl
        B.sphere((5.95, 0, 4.82), (0.42, 0.56, 0.5), 'apple', 'jaw', seg=(8, 5))
        B.leaf((5.95, 0, 5.3), (0.3, 0.3, 0.6), 0.6, 0.2, 'leaf', 'jaw')
        pts = [(-3.7, 0, 4.6)] + [(-4.2 - 0.12 * k + 0.5 * math.cos(k * 1.5), 0.2 * k - 0.3, 4.6 + 0.5 * math.sin(k * 1.5))
                                  for k in range(1, 6)]
        B.tube(pts, [0.16, 0.14, 0.13, 0.12, 0.1, 0.0], bn, 'tail', seg=4)
    else:
        # she kept her bell
        B.ring((2.75, 0, 4.86), 0.42, 0.42, 0.1, 'leather', 'neck', plane='yz', n=8, seg=3)
        B.cyl((2.72, 0, 4.42), (2.66, 0, 3.75), 0.26, 0.46, 'brass', 'neck', seg=6)
        B.sphere((2.65, 0, 3.7), 0.14, 'hoof', 'neck', seg=(4, 3))
        B.tube([(-3.7, 0, 4.6), (-4.3, 0, 3.9), (-4.42, 0, 2.9), (-4.3, 0, 2.1)], [0.15, 0.11, 0.09, 0.09], bn,
               'tail', seg=4)
        B.sphere((-4.3, 0, 2.0), (0.18, 0.18, 0.26), bn, 'tail', seg=(4, 3))
    arm, ob = finish('add_' + kind, B, Q_BONES, {}, Q_SCALE[kind])
    stash(arm, quad_clips(arm, pig))
    return arm, ob, []


def quad_clips(arm, pig):
    base = {'neck': (0, 6, 0), 'head': (0, 4, 0)}
    acts = []
    n = 12 if pig else 24   # the pig trots

    def idle(f):
        s, s2 = math.sin(PI2 * f / 48), math.sin(PI2 * f / 24)
        jaw = 16 * max(0.0, math.sin(PI2 * (f - 20) / 8)) if 20 <= f <= 36 else 0.0
        return {'neck': (5 * s, 4 * s2, 6 * s), 'head': (8 * s, 2 * s2, 0), 'jaw': (0, jaw, 0),
                'tail': (22 * s2, 6, 0), 'body@': (0, 0, -0.06 + 0.06 * s2), 'body': (1.5 * s, 0, 0)}
    acts.append(make_clip(arm, 'idle', K(range(0, 49, 2), idle), base))

    def walk(f):
        s, c = math.sin(PI2 * f / n), math.cos(PI2 * f / n)
        a = 30 if pig else 24
        return {'leg_FL': (0, -a * s, 0), 'leg_BR': (0, -a * s, 0), 'leg_FR': (0, a * s, 0), 'leg_BL': (0, a * s, 0),
                'body': (3 * s, 1.5 * c, 0), 'body@': (0, 0, 0.12 * abs(c) - 0.1), 'neck': (0, 5 * c, 4 * s),
                'head': (6 * s, -3 * c, 0), 'jaw': (0, 7 * abs(s), 0), 'tail': (20 * s, 10, 0)}
    acts.append(make_clip(arm, 'walk', K(range(0, n + 1, 1 if pig else 2), walk), base))

    atk = [(0, {}),
           (1, {'neck': (0, -22, 0), 'head': (0, -14, 0), 'jaw': (0, 30, 0), 'body@': (-0.3, 0, 0.1)}),
           (3, {'neck': (0, 12, 0), 'head': (0, 4, 0), 'head@': (0.35, 0, 0), 'jaw': (0, 44, 0),
                'jaw@': (0.3, 0, -0.1), 'body@': (0.9, 0, -0.15), 'body': (0, 5, 0), 'tail': (0, -40, 0),
                'leg_FL': (0, 14, 0), 'leg_FR': (0, 14, 0), 'leg_BL': (0, 14, 0), 'leg_BR': (0, 14, 0)}),
           (5, {'neck': (0, 14, 0), 'head': (0, 6, 0), 'head@': (0.3, 0, 0), 'jaw': (0, -2, 0),
                'body@': (0.8, 0, -0.1), 'body': (0, 4, 0), 'leg_FL': (0, 12, 0), 'leg_FR': (0, 12, 0),
                'leg_BL': (0, 12, 0), 'leg_BR': (0, 12, 0)}),
           (10, {})]
    acts.append(make_clip(arm, 'attack', atk, base))

    spawn = [(0, {'root@': (0, 0, -7.6), 'neck': (0, -40, 0), 'head': (0, -20, 0), 'jaw': (0, 30, 0)}),
             (7, {'root@': (0, 0, -3.8), 'neck': (0, -44, 0), 'head': (0, -22, 0), 'jaw': (0, 30, 0),
                  'root': (0, -10, 0)}),
             (13, {'root@': (0, 0, 0.3), 'neck': (0, -10, 0), 'leg_FL': (0, -14, 0), 'leg_FR': (0, -14, 0),
                   'leg_BL': (0, 14, 0), 'leg_BR': (0, 14, 0), 'tail': (0, -50, 0)}),
             (16, {'body@': (0, 0, -0.25), 'neck': (0, 14, 0), 'tail': (0, 20, 0)}),
             (18, {'neck': (0, 0, 14), 'head': (16, 0, 0), 'tail': (30, 0, 0)}),
             (20, {})]
    acts.append(make_clip(arm, 'spawn', spawn, base))

    pile = {'body!': ((0, 0, -2.25), (6, 0, 0)),
            'leg_FL!': ((0.5, 0.9, -3.45), (0, -86, 24)), 'leg_FR!': ((0.2, -0.9, -3.45), (0, -84, -30)),
            'leg_BL!': ((-0.2, 1.0, -3.55), (0, 84, -20)), 'leg_BR!': ((0.3, -1.1, -3.55), (0, -80, -18)),
            'neck!': ((0.5, 0.2, -4.25), (0, 22, 12)),
            'head!': ((1.5, 0.5, -4.55), (72, 0, 22)), 'jaw!': ((2.3, -1.3, -4.7), (0, 6, -42)),
            'tail!': ((-0.3, 0, -4.4), (0, 82, 14))}
    startle = {'body@': (0, 0, 0.3), 'neck': (0, -20, 0), 'jaw': (0, 34, 0), 'tail': (0, -50, 0)}
    mid = mix({}, pile, 0.7)
    mid['head!'] = ((0.5, 0.15, -1.2), (20, 10, 8))
    mid['jaw!'] = ((0.8, -0.4, -2.2), (0, 20, -14))
    late = dict(pile)
    late['head!'] = ((1.2, 0.4, -4.1), (55, 0, 16))
    acts.append(make_clip(arm, 'death', [(0, {}), (3, startle), (9, mid), (14, late), (17, pile), (20, pile)], base))
    return acts


# =========================================================================================== gnasher

GN_BONES = [
    ('root', (0, 0, 0), None), ('body', (0, 0, 2.0), 'root'), ('head', (0.5, 0, 2.5), 'body'),
    ('jaw', (0.55, 0, 2.05), 'head'),
    ('leg_FL', (1.1, 0.95, 1.2), 'body'), ('leg_FR', (1.1, -0.95, 1.2), 'body'),
    ('leg_BL', (-1.25, 0.95, 1.2), 'body'), ('leg_BR', (-1.25, -0.95, 1.2), 'body'),
    ('tail', (-2.0, 0, 2.3), 'body'), ('ear_L', (0.6, 1.2, 3.55), 'head'), ('ear_R', (0.6, -1.2, 3.55), 'head'),
]
GN_NAMES = [b[0] for b in GN_BONES]


def build_gnasher():
    reset()
    B = Body(GN_NAMES)
    HC, HS = Vector((1.2, 0, 3.0)), Vector((1.55, 1.6, 1.1))

    def hx(y, z, grow=0.0):
        k = 1 - (y / HS.y) ** 2 - ((z - HC.z) / HS.z) ** 2
        return HC.x + HS.x * math.sqrt(max(k, 0)) + grow
    B.sphere((-0.55, 0, 2.05), (1.8, 1.6, 1.42), 'fur', 'body', seg=(10, 7))
    B.sphere((-0.4, 0, 1.5), (1.4, 1.3, 0.95), 'fur_belly', 'body', seg=(8, 5))
    B.sphere(HC, HS, 'fur', 'head', seg=(10, 7))
    B.sphere((1.45, 0, 2.3), (1.2, 1.36, 0.5), 'mouth', 'head', seg=(8, 5))
    # the underbite: a scoop of a jaw that sticks out past the face, a fence of teeth round its rim
    B.sphere((1.5, 0, 1.85), (1.5, 1.52, 0.7), 'fur', 'jaw', seg=(10, 6))
    B.sphere((2.0, 0, 2.47), (0.75, 0.5, 0.14), 'tongue', 'jaw', seg=(6, 4))
    for a in (-66, -40, -14, 14, 40, 66):
        r = math.radians(a)
        big = abs(a) == 40
        p = Vector((1.5 + math.cos(r) * 1.3, math.sin(r) * 1.32, 2.28))
        B.cone(p, p + Vector((0.05 * math.cos(r), 0.05 * math.sin(r), 0.95 if big else 0.62)), 0.24 if big else 0.2,
               'tooth', 'jaw', seg=4)
    for s in (1, -1):
        B.cone((2.2, 0.72 * s, 2.52), (2.3, 0.74 * s, 1.98), 0.17, 'tooth', 'head', seg=4)
        y = 0.64 * s
        B.sphere((hx(y, 3.36) - 0.1, y, 3.36), (0.3, 0.36, 0.38), 'eye', 'head', seg=(10, 7))
        B.sphere((hx(y, 3.36) - 0.1, y, 3.36), (0.3, 0.36, 0.38), 'pupil', 'head', on=((1, -0.12 * s, -0.04), 22, 1.05, 1.4))
        B.box((hx(y, 3.72) - 0.02, y, 3.74), (0.4, 0.8, 0.2), 'fur_dark', 'head', rot=(24 * s, 12, 0), smooth=True)
        B.cone((0.95, 0.8 * s, 3.85), (0.8, 1.1 * s, 4.65), 0.3, 'horn', 'head', seg=6)
        B.tube([(0.6, 1.25 * s, 3.5), (0.3, 1.8 * s, 3.85), (0.0, 2.2 * s, 3.7)], [0.3, 0.34, 0.0], 'fur', 'ear_L' if s > 0 else 'ear_R',
               seg=5, flat=0.4)
    B.sphere((hx(0, 3.0) + 0.02, 0, 3.02), (0.2, 0.32, 0.2), 'nose', 'head', seg=(6, 4))
    for s, fl, bl in ((1, 'leg_FL', 'leg_BL'), (-1, 'leg_FR', 'leg_BR')):
        y = 0.95 * s
        for x, bone in ((1.1, fl), (-1.25, bl)):
            B.cyl((x, y, 1.35), (x + 0.05, y, 0.3), 0.44, 0.38, 'fur', bone, seg=6)
            B.sphere((x + 0.25, y, 0.28), (0.62, 0.46, 0.3), 'fur_dark', bone, seg=(6, 4))
    B.tube([(-2.0, 0, 2.3), (-2.7, 0, 2.95), (-2.9, 0, 3.7)], [0.36, 0.32, 0.0], 'fur_dark', 'tail', seg=5)
    for x, h in ((0.1, 0.6), (-0.6, 0.75), (-1.3, 0.65), (-1.9, 0.45)):
        z = 2.05 + 1.42 * math.sqrt(max(0, 1 - ((x + 0.55) / 1.8) ** 2)) - 0.15
        B.cone((x, 0, z), (x - 0.35, 0, z + h), 0.36, 'fur_dark', 'body', seg=4)
    arm, ob = finish('add_gnasher', B, GN_BONES, {})
    base = {'jaw': (0, 4, 0)}
    acts = []

    def idle(f):
        s, s2, s4 = math.sin(PI2 * f / 48), math.sin(PI2 * f / 24), math.sin(PI2 * f / 12)
        return {'body@': (0, 0, 0.06 * s4), 'head': (4 * s, 2 * s2, 5 * s), 'jaw': (0, 7 + 7 * s4, 0),
                'tail': (0, 0, 28 * s2), 'ear_L': (10 * max(0, s4), 0, 0), 'ear_R': (-10 * max(0, -s4), 0, 0)}
    acts.append(make_clip(arm, 'idle', K(range(0, 49, 2), idle), base))

    def walk(f):
        s, c = math.sin(PI2 * f / 12), math.cos(PI2 * f / 12)
        return {'leg_FL': (0, -34 * s, 0), 'leg_FR': (0, -34 * s, 0), 'leg_BL': (0, 34 * s, 0),
                'leg_BR': (0, 34 * s, 0), 'body': (0, 7 * c, 0), 'body@': (0, 0, 0.25 + 0.25 * s),
                'head': (0, -5 * c, 0), 'jaw': (0, 8 + 8 * c, 0), 'tail': (0, -14 * c, 16 * s),
                'ear_L': (0, 14 * c, 0), 'ear_R': (0, 14 * c, 0)}
    acts.append(make_clip(arm, 'walk', K(range(0, 13), walk), base))

    atk = [(0, {}),
           (1, {'jaw': (0, 52, 0), 'head': (0, -26, 0), 'body': (0, -8, 0), 'body@': (0.2, 0, 0.9),
                'ear_L': (0, -20, 0), 'ear_R': (0, -20, 0), 'leg_FL': (0, -30, 0), 'leg_FR': (0, -30, 0)}),
           (3, {'jaw': (0, -5, 0), 'head': (0, 14, 0), 'body': (0, 10, 0), 'body@': (1.1, 0, 0.5),
                'tail': (0, -40, 0), 'leg_BL': (0, 30, 0), 'leg_BR': (0, 30, 0), 'ear_L': (0, 20, 0),
                'ear_R': (0, 20, 0)}),
           (6, {'jaw': (0, 2, 0), 'head': (0, 4, 0), 'body@': (0.5, 0, 0)}),
           (10, {})]
    acts.append(make_clip(arm, 'attack', atk, base))

    spawn = [(0, {'root@': (0, 0, -5.2), 'jaw': (0, 30, 0), 'root*': (0.8, 0.8, 1.15)}),
             (6, {'root@': (0, 0, -1.5), 'jaw': (0, 40, 0), 'root*': (0.85, 0.85, 1.2), 'ear_L': (0, 30, 0),
                  'ear_R': (0, 30, 0)}),
             (10, {'root@': (0, 0, 1.3), 'jaw': (0, 20, 0), 'leg_FL': (0, -30, 0), 'leg_FR': (0, -30, 0),
                   'leg_BL': (0, 30, 0), 'leg_BR': (0, 30, 0), 'tail': (0, -40, 0)}),
             (14, {'root*': (1.18, 1.18, 0.74), 'jaw': (0, 0, 0)}),
             (17, {'root*': (0.96, 0.96, 1.06), 'head': (0, 0, 20), 'tail': (0, 0, 30)}),
             (20, {})]
    acts.append(make_clip(arm, 'spawn', spawn, base))

    stiff = {'leg_FL': (18, -24, 0), 'leg_FR': (-18, -24, 0), 'leg_BL': (18, 24, 0), 'leg_BR': (-18, 24, 0),
             'jaw': (0, 34, 0), 'ear_L': (30, 0, 0), 'ear_R': (-30, 0, 0), 'tail': (0, 40, 0)}
    death = [(0, {}),
             (4, dict(stiff, **{'root': (0, -55, 0), 'root@': (-0.5, 0, 2.2), 'jaw': (0, 50, 0)})),
             (9, dict(stiff, **{'root': (0, -150, 0), 'root@': (-1.3, 0, 3.7)})),
             (12, dict(stiff, **{'root': (0, -180, 0), 'root@': (-1.6, 0, 3.55), 'root*': (1.12, 1.12, 0.8)})),
             (15, dict(stiff, **{'root': (0, -180, 0), 'root@': (-1.6, 0, 4.1)})),
             (18, dict(stiff, **{'root': (0, -180, 0), 'root@': (-1.6, 0, 3.6), 'root*': (1.05, 1.05, 0.92)})),
             (20, dict(stiff, **{'root': (0, -180, 0), 'root@': (-1.6, 0, 3.65)}))]
    acts.append(make_clip(arm, 'death', death, base))
    stash(arm, acts)
    return arm, ob, [marker('mouth', arm, 'head', (2.9, 0, 2.4))]


# =========================================================================================== spitter

SP_BONES = [
    ('root', (0, 0, 0), None), ('body', (0, 0, 0.3), 'root'), ('head', (0, 0, 3.0), 'body'),
    ('jaw', (2.35, 0, 3.3), 'head'), ('spit', (2.45, 0, 3.3), 'head'),
    ('cheek_L', (1.0, 1.5, 2.95), 'head'), ('cheek_R', (1.0, -1.5, 2.95), 'head'),
    ('eye_L', (0.25, 0.9, 4.65), 'head'), ('eye_R', (0.25, -0.9, 4.65), 'head'),
    ('tendril_1', (0.9, 1.56, 0.4), 'root'), ('tendril_2', (-1.8, 0, 0.4), 'root'),
    ('tendril_3', (0.9, -1.56, 0.4), 'root'),
]
SP_NAMES = [b[0] for b in SP_BONES]


def build_spitter():
    reset()
    B = Body(SP_NAMES)
    B.sphere((0, 0, 2.0), (2.6, 2.6, 2.1), 'blob', 'body', seg=(12, 8))
    for z in (1.15, 2.25):
        r = 2.6 * math.sqrt(1 - ((z - 2.0) / 2.1) ** 2) + 0.02
        B.ring((0, 0, z), r, r, 0.17, 'blob_dark', 'body', n=12, seg=3)
    B.sphere((0.3, 0, 3.55), (2.1, 2.1, 1.5), 'blob', 'head', seg=(10, 7))
    for x, y, z, r in ((-0.9, 1.1, 4.55, 0.4), (-1.3, -0.5, 4.6, 0.34), (-0.2, -1.5, 4.2, 0.3)):
        B.sphere((x, y, z), (r, r, r * 0.6), 'blob_dark', 'head', seg=(6, 3))
    # the spout: fat lips round a dark mouth, the glob that forms in it
    B.ring((2.3, 0, 3.3), 0.74, 0.74, 0.32, 'lip', 'jaw', plane='yz', n=8, seg=4)
    B.sphere((2.2, 0, 3.3), (0.25, 0.72, 0.72), 'mouth', 'jaw', seg=(6, 4))
    B.sphere((2.55, 0, 3.3), 0.52, 'glow_spit', 'spit', seg=(6, 4))
    for s, ch, ey in ((1, 'cheek_L', 'eye_L'), (-1, 'cheek_R', 'eye_R')):
        B.sphere((1.2, 1.65 * s, 2.95), (0.95, 0.85, 0.95), 'blob_light', ch, seg=(8, 5))
        B.sphere((0.25, 0.9 * s, 4.8), 0.6, 'blob', ey, seg=(6, 4))
        B.sphere((0.5, 0.9 * s, 4.95), 0.5, 'eye_white', ey, seg=(10, 7))
        B.sphere((0.5, 0.9 * s, 4.95), 0.5, 'pupil', ey, on=((1, 0, 0.06), 22, 1.05, 1.35))
    for d in ((0.2, 0.7, 0.8), (0.1, -0.8, 0.6)):
        B.leaf((-0.4, 0, 4.95), d, 1.3, 0.34, 'leaf', 'head')
    for a, bone, ln in ((60, 'tendril_1', 1.0), (180, 'tendril_2', 1.0), (300, 'tendril_3', 1.0),
                        (118, 'root', 0.7), (242, 'root', 0.7)):
        r = math.radians(a)
        c, s = math.cos(r), math.sin(r)
        B.tube([(c * 1.8, s * 1.8, 0.5), (c * (1.8 + 1.3 * ln), s * (1.8 + 1.3 * ln), 0.3),
                (c * (1.8 + 2.3 * ln) - s * 0.4, s * (1.8 + 2.3 * ln) + c * 0.4, 0.08)], [0.5, 0.32, 0.0], 'root',
               bone, seg=5)
    arm, ob = finish('add_spitter', B, SP_BONES, {})
    bs = {'spit': 0.02, 'jaw': 0.85}
    base = {}
    acts = []

    def idle(f):
        s, s2 = math.sin(PI2 * f / 48), math.sin(PI2 * f / 24)
        blink = 0.25 if f in (30, 32) else 1.0
        return {'body*': (1 + 0.03 * s2, 1 + 0.03 * s2, 1 - 0.04 * s2), 'head': (3 * s, 2 * s2, 0),
                'cheek_L*': 1 + 0.1 * s2, 'cheek_R*': 1 + 0.1 * s2, 'jaw*': 0.85 + 0.08 * s2,
                'eye_L': (0, 0, 16 * s), 'eye_R': (0, 0, 16 * s), 'eye_L*': (1, 1, blink), 'eye_R*': (1, 1, blink),
                'tendril_1': (0, 0, 8 * s2), 'tendril_2': (0, 0, -8 * s), 'tendril_3': (0, 0, 8 * s)}
    acts.append(make_clip(arm, 'idle', K(range(0, 49, 2), idle), base, bs))

    def walk(f):   # it never walks (spd 0); a rooted wobble so every add has the same clip list
        s, c = math.sin(PI2 * f / 24), math.cos(PI2 * f / 24)
        return {'body': (7 * s, 3 * c, 0), 'head': (4 * s, 0, 0), 'eye_L': (0, 0, 10 * c), 'eye_R': (0, 0, 10 * c),
                'tendril_1': (0, 0, 14 * s), 'tendril_2': (0, 0, 14 * c), 'tendril_3': (0, 0, -14 * s)}
    acts.append(make_clip(arm, 'walk', K(range(0, 25, 2), walk), base, bs))

    atk = [(0, {}),
           (1, {'head': (0, -16, 0), 'cheek_L*': 1.7, 'cheek_R*': 1.7, 'body*': (1.1, 1.1, 0.9), 'jaw*': 0.55,
                'eye_L*': (1, 1, 0.5), 'eye_R*': (1, 1, 0.5)}),
           (3, {'head': (0, 15, 0), 'cheek_L*': 0.7, 'cheek_R*': 0.7, 'body*': (0.93, 0.93, 1.12), 'jaw*': 1.5,
                'spit*': 1.0, 'spit@': (0.5, 0, 0), 'eye_L*': 1.25, 'eye_R*': 1.25,
                'tendril_1': (0, -12, 0), 'tendril_2': (0, 12, 0), 'tendril_3': (0, -12, 0)}),
           (5, {'head': (0, 10, 0), 'cheek_L*': 0.8, 'cheek_R*': 0.8, 'jaw*': 1.3, 'spit*': 0.02,
                'spit@': (1.8, 0, 0)}),
           (8, {'head': (0, 2, 0), 'cheek_L*': 0.95, 'cheek_R*': 0.95, 'jaw*': 0.95, 'body*': (1.03, 1.03, 0.97)}),
           (10, {})]
    acts.append(make_clip(arm, 'attack', atk, base, bs))
    acts.append(make_clip(arm, 'cast', atk, base, bs))

    spawn = [(0, {'root*': 0.04}),
             (6, {'root*': (0.9, 0.9, 0.5), 'eye_L*': 0.4, 'eye_R*': 0.4}),
             (11, {'root*': (0.92, 0.92, 1.25), 'cheek_L*': 1.3, 'cheek_R*': 1.3}),
             (15, {'root*': (1.08, 1.08, 0.9), 'eye_L*': 1.25, 'eye_R*': 1.25}),
             (18, {'root*': (0.98, 0.98, 1.04)}),
             (20, {})]
    acts.append(make_clip(arm, 'spawn', spawn, base, bs))

    death = [(0, {}),
             (4, {'body*': (1.08, 1.08, 1.06), 'cheek_L*': 1.4, 'cheek_R*': 1.4, 'jaw*': 1.4, 'eye_L*': 1.3,
                  'eye_R*': 1.3}),
             (12, {'body*': (1.22, 1.22, 0.42), 'head': (0, 14, 8), 'cheek_L*': 0.5, 'cheek_R*': 0.5, 'jaw*': 0.6,
                   'eye_L': (0, 40, 30), 'eye_R': (0, 40, -30), 'eye_L*': 0.8, 'eye_R*': 0.8,
                   'tendril_1': (0, 0, 30), 'tendril_2': (0, 0, 30), 'tendril_3': (0, 0, 30)}),
             (20, {'body*': (1.34, 1.34, 0.2), 'head': (0, 20, 10), 'cheek_L*': 0.4, 'cheek_R*': 0.4, 'jaw*': 0.45,
                   'eye_L': (0, 60, 40), 'eye_R': (0, 60, -40), 'eye_L*': 0.7, 'eye_R*': 0.7,
                   'tendril_1': (0, 0, 40), 'tendril_2': (0, 0, 40), 'tendril_3': (0, 0, 40)})]
    acts.append(make_clip(arm, 'death', death, base, bs))
    stash(arm, acts)
    return arm, ob, [marker('mouth', arm, 'head', (2.9, 0, 3.3))]


# =========================================================================================== necromancer

NE_BONES = [
    ('root', (0, 0, 0), None), ('hips', (0, 0, 1.6), 'root'), ('chest', (0, 0, 3.2), 'hips'),
    ('head', (0, 0, 4.6), 'chest'),
    ('arm_L', (0, 1.25, 4.2), 'chest'), ('hand_L', (0, 1.5, 3.2), 'arm_L'),
    ('arm_R', (0, -1.25, 4.2), 'chest'), ('hand_R', (0, -1.5, 3.2), 'arm_R'),
    ('leg_L', (0, 0.6, 1.3), 'hips'), ('leg_R', (0, -0.6, 1.3), 'hips'), ('robe', (0, 0, 0.02), 'hips'),
]
NE_NAMES = [b[0] for b in NE_BONES]


def build_necro():
    reset()
    B = Body(NE_NAMES)
    for s, leg in ((1, 'leg_L'), (-1, 'leg_R')):
        B.sphere((0.9, 0.62 * s, 0.26), (0.85, 0.5, 0.3), 'shoe', leg, seg=(6, 4))
    B.tube([(0, 0, 0.2), (0, 0, 1.6), (0, 0, 3.3)], [2.1, 1.72, 1.2], 'robe', 'robe', seg=10)
    B.ring((0, 0, 0.32), 2.12, 2.12, 0.2, 'robe_dark', 'robe', n=10, seg=3)
    B.sphere((0, 0, 3.7), (1.3, 1.45, 1.2), 'robe', 'chest', seg=(8, 6))
    B.tube([(0, 0, 3.95), (0, 0, 4.8)], [1.75, 1.0], 'robe_dark', 'chest', seg=10)
    B.ring((0, 0, 2.7), 1.44, 1.44, 0.12, 'rope', 'robe', n=10, seg=3)
    B.cyl((1.3, 0.5, 2.7), (1.45, 0.55, 2.0), 0.06, 0.06, 'rope', 'robe', seg=3)
    B.sphere((1.48, 0.55, 1.78), (0.3, 0.28, 0.3), 'bone', 'robe', seg=(6, 4))
    B.sphere((1.72, 0.55, 1.82), (0.08, 0.2, 0.1), 'socket', 'robe', seg=(4, 3))
    for s, arm_b, hand in ((1, 'arm_L', 'hand_L'), (-1, 'arm_R', 'hand_R')):
        B.cyl((0, 1.25 * s, 4.25), (0, 1.5 * s, 3.2), 0.5, 0.6, 'robe', arm_b, seg=6)
        B.cyl((0, 1.5 * s, 3.3), (0, 1.6 * s, 2.3), 0.56, 0.86, 'robe', hand, seg=6)
        B.sphere((0, 1.6 * s, 2.3), (0.72, 0.72, 0.1), 'shade', hand, seg=(6, 3))
        B.sphere((0.02, 1.62 * s, 2.02), (0.3, 0.26, 0.32), 'bone', hand, seg=(6, 4))
        for dx in (-0.16, 0.16):
            B.cone((0.02 + dx, 1.62 * s, 1.85), (0.1 + dx * 1.5, 1.62 * s, 1.45), 0.09, 'bone', hand, seg=3)
    # the hood: all you see inside is the dark and two green lights
    B.sphere((-0.1, 0, 5.75), (1.6, 1.6, 1.65), 'robe', 'head', seg=(10, 8))
    B.sphere((0.98, 0, 5.52), (0.62, 1.0, 1.08), 'shade', 'head', seg=(8, 6))
    B.ring((1.08, 0, 5.52), 1.08, 1.16, 0.2, 'robe_dark', 'head', plane='yz', n=10, seg=3)
    for s in (1, -1):
        B.sphere((1.56, 0.42 * s, 5.68), (0.1, 0.2, 0.3), 'glow_eye', 'head', seg=(6, 4), rot=(-14 * s, 0, 0))
    B.tube([(-0.7, 0, 6.85), (-1.6, 0, 7.45), (-2.45, 0, 7.15), (-2.75, 0, 6.5)], [0.9, 0.55, 0.3, 0.0], 'robe',
           'head', seg=6)
    # his staff: a crooked stick that holds a light in a claw of twigs
    hand_r = Vector((0.02, -1.62, 2.02))
    B.push(hand_r, (0, 42, 0))
    B.tube([(0, 0, -2.0), (0.08, 0.05, -0.4), (-0.07, 0, 1.4), (0.1, -0.04, 3.2), (-0.05, 0, 4.6), (0, 0, 5.5)], 0.13,
           'wood', 'hand_R', seg=5)
    for k in range(3):
        a = PI2 * k / 3 + 0.4
        c, s = math.cos(a), math.sin(a)
        B.tube([(0, 0, 5.4), (c * 0.5, s * 0.5, 5.75), (c * 0.55, s * 0.55, 6.3), (c * 0.25, s * 0.25, 6.65)],
               [0.11, 0.1, 0.08, 0.0], 'wood', 'hand_R', seg=4)
    tip = Vector((0, 0, 6.15))
    B.sphere(tip, 0.42, 'staff_tip', 'hand_R', seg=(8, 5))
    tipw = B.M @ tip
    B.pop()
    arm, ob = finish('add_necro', B, NE_BONES, {})
    base = {'chest': (0, 10, 0), 'head': (0, -6, 0), 'arm_L': (10, -10, 0), 'hand_L': (0, -45, 0),
            'arm_R': (-6, -12, 0), 'hand_R': (0, -30, 0)}
    acts = []

    def idle(f):
        s, s2 = math.sin(PI2 * f / 48), math.sin(PI2 * f / 24)
        return {'chest': (2 * s, 2 * s2, 0), 'head': (0, 3 * s2, 10 * s), 'hips@': (0, 0, 0.08 * s2),
                'arm_R': (0, 3 * s2, 0), 'hand_R': (0, -3 * s2, 0), 'arm_L': (3 * s2, 4 * s, 0),
                'hand_L': (0, 6 * s2, 0)}
    acts.append(make_clip(arm, 'idle', K(range(0, 49, 2), idle), base))

    def walk(f):
        s, c = math.sin(PI2 * f / 24), math.cos(PI2 * f / 24)
        return {'hips': (5 * s, 3, 0), 'hips@': (0, 0, 0.12 * abs(c) - 0.06), 'chest': (-3 * s, 4, 5 * s),
                'head': (0, 2 * c, -4 * s), 'leg_L': (0, -16 * s, 0), 'leg_R': (0, 16 * s, 0),
                'arm_L': (0, 12 * s, 0), 'arm_R': (0, -5 * s, 0), 'hand_R': (0, 5 * s, 0)}
    acts.append(make_clip(arm, 'walk', K(range(0, 25, 2), walk), base))

    # RISE: the staff goes up, the free hand claws at the sky
    atk = [(0, {}),
           (1, {'chest': (0, 8, 0), 'hips@': (0, 0, -0.2), 'arm_R': (0, 10, 0)}),
           (3, {'arm_R': (-14, -74, 0), 'hand_R': (0, 74, 0), 'arm_L': (34, -150, 0), 'hand_L': (0, 40, 0),
                'chest': (0, -18, 0), 'head': (0, -16, 0), 'hips@': (0, 0, 0.35)}),
           (6, {'arm_R': (-14, -70, 0), 'hand_R': (0, 70, 0), 'arm_L': (30, -140, 0), 'hand_L': (0, 30, 0),
                'chest': (0, -14, 0), 'head': (0, -12, 6), 'hips@': (0, 0, 0.25)}),
           (10, {})]
    acts.append(make_clip(arm, 'attack', atk, base))
    # soul steal: the free hand thrown forward
    cast = [(0, {}),
            (1, {'arm_L': (20, 30, 0), 'chest': (0, 0, 16)}),
            (3, {'arm_L': (-6, -84, 0), 'hand_L': (0, 40, 0), 'chest': (0, 12, -16), 'head': (0, -4, 8),
                 'hips@': (0.25, 0, 0)}),
            (7, {'arm_L': (-4, -70, 0), 'hand_L': (0, 30, 0), 'chest': (0, 8, -8)}),
            (12, {})]
    acts.append(make_clip(arm, 'cast', cast, base))

    spawn = [(0, {'root@': (0, 0, -9.2), 'arm_R': (-10, -40, 0), 'hand_R': (0, 40, 0)}),
             (8, {'root@': (0, 0, -4.4), 'arm_R': (-10, -50, 0), 'hand_R': (0, 50, 0), 'head': (0, -10, 0)}),
             (14, {'root@': (0, 0, 0.25), 'arm_L': (30, -40, 0), 'chest': (0, -10, 0)}),
             (17, {'hips@': (0, 0, -0.2), 'chest': (0, 6, 0)}),
             (20, {})]
    acts.append(make_clip(arm, 'spawn', spawn, base))

    # the robe was the only thing holding him up
    flat = {'robe*': (1.3, 1.3, 0.1), 'chest*': 0.3, 'chest!': ((-0.2, 0, -2.85), (0, -30, 0)),
            'arm_L!': ((0.3, 0.7, -3.85), (84, 0, 24)), 'hand_L!': ((0.9, 1.9, -2.9), (82, 0, 40)),
            'arm_R!': ((-0.5, -0.6, -3.85), (-84, 0, -20)), 'hand_R!': ((0.6, -0.9, -2.3), (0, 48, 0)),
            'head!': ((0.5, 0.2, -4.0), (0, 30, 14))}
    mid = mix({}, flat, 0.55)
    mid['head!'] = ((0.2, 0.05, -1.6), (0, 12, 6))
    death = [(0, {}),
             (3, {'hips@': (0, 0, 0.25), 'arm_L': (40, -60, 0), 'head': (0, -20, 0)}),
             (9, mid), (15, flat),
             (17, dict(flat, **{'head!': ((0.5, 0.2, -3.8), (0, 26, 14))})),
             (20, flat)]
    acts.append(make_clip(arm, 'death', death, base))
    stash(arm, acts)
    marks = [marker('tip', arm, 'hand_R', tipw), marker('pip_1', arm, 'root', (0, 0.8, 8.6)),
             marker('pip_2', arm, 'root', (0, -0.8, 8.6))]
    return arm, ob, marks


# =========================================================================================== registry

BUILD = {'gnasher': build_gnasher, 'spitter': build_spitter, 'necro': build_necro}
for _k in SKEL_KINDS:
    BUILD[_k] = (lambda k: (lambda: build_skel(k)))(_k)
for _k in ('skel_cow', 'skel_pig'):
    BUILD[_k] = (lambda k: (lambda: build_quad(k)))(_k)
ORDER = ['gnasher', 'spitter', 'necro', 'skeleton', 'skel_tank', 'skel_melee', 'skel_caster', 'skel_healer',
         'skel_rider', 'skel_king', 'skel_cow', 'skel_pig']
LIMIT_TRIS, LIMIT_BONES = 1400, 12


# ------------------------------------------------------------------------------------------- reading a GLB back

def glb_info(path):
    with open(path, 'rb') as f:
        data = f.read()
    n = struct.unpack_from('<I', data, 12)[0]
    js = json.loads(data[20:20 + n].decode('utf8'))
    acc = js.get('accessors', [])
    tris, lo, hi, mats = 0, [1e9] * 3, [-1e9] * 3, []
    for m in js.get('meshes', []):
        for p in m['primitives']:
            tris += acc[p['indices']]['count'] // 3
            a = acc[p['attributes']['POSITION']]
            lo = [min(x, y) for x, y in zip(lo, a['min'])]
            hi = [max(x, y) for x, y in zip(hi, a['max'])]
            mats.append(js['materials'][p['material']]['name'])
    skins = js.get('skins', [])
    joints = [js['nodes'][j]['name'] for j in skins[0]['joints']] if skins else []
    clips = []
    for a in js.get('animations', []):
        t = max(acc[s['input']]['max'][0] for s in a['samplers'])
        clips.append((a['name'], round(t, 3)))
    jset = set(skins[0]['joints']) if skins else set()
    marks = [nd['name'] for i, nd in enumerate(js['nodes'])
             if i not in jset and 'mesh' not in nd and 'skin' not in nd and not nd.get('children')]
    # glTF is Y up: size as (length X, width Z, height Y)
    size = (hi[0] - lo[0], hi[2] - lo[2], hi[1] - lo[1])
    return {'tris': tris, 'bones': len(joints), 'joints': joints, 'clips': clips, 'materials': mats, 'size': size,
            'markers': marks, 'bytes': len(data), 'meshes': len(js.get('meshes', []))}


# ------------------------------------------------------------------------------------------- README

NOTES = {
    'gnasher': ('a small toothy beast: all underbite, horn nubs, yellow eyes', 'r 2.5',
                '`fur` is the coat (tint it to the boss: 2D uses `coatRamp(look)[3]`); `fur_belly` is the 2D belly '
                '(`coatRamp(look)[2]`), `fur_dark` the paws, brows, tail and back tufts'),
    'spitter': ('a rooted pod that spits: fat lips, cheek sacs, two eyes on stalks, a sprout', 'r 3',
                '`glow_spit` is the glob (bone `spit`, scaled to nothing except in `attack`/`cast`)'),
    'necro': ('the necromancer: hooded robe, two green lights for a face, bone hands, a staff', 'r 3',
              '`staff_tip` is the staff light (2D: lit `heal` only while `a.swing > 0`: dim it otherwise)'),
    'skeleton': ('a dead civilian: flat cap, neckerchief, patched trousers, one shoe', 'r 2', ''),
    'skel_tank': ('from a warrior: dented helm with a crest, the round shield', 'r 2', ''),
    'skel_melee': ('from a rogue / berserker / paladin: red headband, a notched blade', 'r 2', ''),
    'skel_caster': ('from a mage / warlock / hunter: blue robe and hood, staff', 'r 2',
                    '`staff_tip` is the staff light (shadow purple; 2D flashes it white on the cast frame)'),
    'skel_healer': ('from a priest / druid: green robe, leaf wreath, a green light in the left hand', 'r 2',
                    '`hand_light` is the light'),
    'skel_rider': ("the Weird Guy's skeleton: his wide tan hat, teal scarf, a knife", 'r 2', ''),
    'skel_king': ('the Bone King: crown with the red stone, gold breastplate, red cape', 'r 2',
                  '`gold_hi` on the crown tips is where the 2D white glint goes'),
    'skel_cow': ('a cow in bones: horns, see-through ribs, her bell', 'r 3 (11 x 4 x 7)', ''),
    'skel_pig': ('a pig in bones: flat snout, tusks, a curly tail, the apple', 'r 2.5 (7 x 3.5 x 4)', ''),
}
LOOPS = {'idle', 'walk', 'run', 'cast_hero', 'heal', 'stunned', 'cower'}
HIT = {
    'gnasher': 'jaws snap shut at frame 3 (0.125 s), wide open at frame 1',
    'spitter': 'the glob leaves the lips at frame 3 (0.125 s), cheeks full at frame 1',
    'necro': '`attack` = RISE, staff and hand at the top at frame 3 (0.125 s); `cast` = soul steal, hand thrown at frame 3',
    'skeleton': 'both hands claw and the jaw snaps at frame 3 (0.125 s)',
    'skel_tank': 'shield bash lands at frame 3 (0.125 s)',
    'skel_melee': 'the blade comes down at frame 3 (0.125 s)',
    'skel_caster': '`attack` and `cast` are the same move: staff thrust, bolt leaves at frame 3 (0.125 s)',
    'skel_healer': '`attack` and `cast` are the same move: the light is held high at frame 3 (0.125 s)',
    'skel_rider': 'knife comes down at frame 3 (0.125 s); `leap` lasts 0.25 s (rules: 0.22 s), knife down on landing',
    'skel_king': 'he only heels; `attack` is a feeble two-handed grab, frame 3',
    'skel_cow': 'bite: the jaw drops and the head pushes forward at frame 3, shut at frame 5',
    'skel_pig': 'bite: the jaw drops and the head pushes forward at frame 3, shut at frame 5',
}


def write_readme():
    L = []
    A = L.append
    A('# Adds and the king: add_<kind>.glb, hero_king.glb')
    A('')
    A('Built by `blender/adds.py` and `blender/king.py` (no hand edits). This file is generated by')
    A('`adds.write_readme()` from the GLBs on disk, so the numbers are the real ones. Rebuild from the worktree root:')
    A('')
    A('    B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"')
    A('    "$B" --background --factory-startup --python the-endgame-is-3d/blender/adds.py')
    A('    "$B" --background --factory-startup --python the-endgame-is-3d/blender/adds.py -- --only gnasher,necro')
    A('    "$B" --background --factory-startup --python the-endgame-is-3d/blender/king.py')
    A('    # previews (re-import the GLBs, so they double as an import check): add --preview <dir>, or')
    A('    # --preview-only <dir> to render without rebuilding')
    A('')
    A('Contract (SPEC-FULL): 1 unit = 1 world px, the model faces **+X**, +Z up in Blender (+Y in three), origin on')
    A('the ground under the middle. three.js: `rotation.y = -atan2(dy, dx)`; adds only carry `a.fx` (+1 / -1), so')
    A('`rotation.y = a.fx < 0 ? Math.PI : 0` (or turn them toward what they chase). Each file holds **one skinned')
    A('mesh** `add_<kind>` on one armature `add_<kind>_rig` (GLTFLoader gives a group of one SkinnedMesh per material, as')
    A('for the heroes); clone with `SkeletonUtils.clone`. Checked in three.js with front-side materials. Skinning is rigid (one')
    A('bone per part). No textures, no UVs, no vertex colours: colour = material base colour, materials named by role.')
    A('Every clip keys every bone (rotation, location, scale) on every frame, so cross-fades never leave stale')
    A('transforms. All clips are 24 fps and in place (no root travel).')
    A('')
    A('## Files')
    A('')
    A('| file | rules kind | what | rules size | model size L x W x H | tris | bones | bytes |')
    A('|---|---|---|---|---|---|---|---|')
    infos = {}
    for k in ORDER:
        p = os.path.join(ASSETS, 'add_%s.glb' % k)
        if not os.path.exists(p):
            continue
        i = infos[k] = glb_info(p)
        A('| `add_%s.glb` | `%s` | %s | %s | %.1f x %.1f x %.1f | %d | %d | %d |' % (
            k, k, NOTES[k][0], NOTES[k][1], i['size'][0], i['size'][1], i['size'][2], i['tris'], i['bones'],
            i['bytes']))
    kp = os.path.join(ASSETS, 'hero_king.glb')
    king = glb_info(kp) if os.path.exists(kp) else None
    if king:
        A('| `hero_king.glb` | unit `cls: \'king\'` | the king: gold plate, crown with the red stone, red cape with '
          'an ermine collar, a big white moustache | hero, 3 px tall | %.1f x %.1f x %.1f | %d | %d | %d |' % (
              king['size'][0], king['size'][1], king['size'][2], king['tris'], king['bones'], king['bytes']))
    A('')
    A('Budget: adds <= 1400 triangles and <= 12 bones each; the king is built as a hero (heroes are 2.5k-3.5k, 10 '
      'bones).')
    A('')
    A('## Clips')
    A('')
    A('Every add has `idle` (loop), `walk` (loop), `attack`, `spawn`, `death`; casters also `cast`; the bone rider '
      'also `run` (loop) and `leap`. One-shots end on a pose that can be held (`clampWhenFinished`).')
    A('')
    A('- `spawn`: rises out of the ground (the root starts a whole body height below 0, so the ground must hide '
      'what is under it; the spitter instead grows from a seed by scale). On the ground and upright from frame 15, '
      'settled at 20.')
    A('- `death`: skeletons **crumble** (every bone falls its own way and the skull rolls off; all down by frame '
      '16, still by 20); the gnasher flips onto its back; the spitter deflates (the 2D `SPENT`); the necromancer\'s '
      'robe goes flat with the hood on top. Nothing gory. The rules remove a dead add at once and throw 8-10 '
      'particles, so play `death` on a short-lived ghost copy if you want to see it (0.83 s).')
    A('- The rules deal the damage at the moment they set `a.swing` (0.2-0.4 s), i.e. at the **start** of the '
      'attack pose. The clips reach the hit pose at frame 3 (0.125 s) and are back in idle by frame 10 (0.42 s); '
      'start them at `a.swing` going positive, and if the lag bothers you start them at time 0.08.')
    A('')
    A('| file | clip | frames | seconds | loop |')
    A('|---|---|---|---|---|')
    for k, i in list(infos.items()) + ([('king', king)] if king else []):
        for c, t in i['clips']:
            loop = c in LOOPS or (k == 'king' and c == 'cast')
            A('| `%s` | %s | 0-%d | %.3f | %s |' % ('hero_king' if k == 'king' else 'add_' + k, c, round(t * FPS), t,
                                                  'yes' if loop else 'no'))
    A('')
    A('Hit times:')
    A('')
    for k in infos:
        A('- `%s`: %s.' % (k, HIT[k]))
    A('')
    A('Paces the loops were drawn for (scale `timeScale` by speed): skeleton `walk` 1 s a cycle for about 26-31 '
      'px/s; rider `run` 0.5 s a cycle (18-120 px/s: scale freely); gnasher `walk` is a 0.5 s bound for 36 px/s; '
      'cow `walk` 1 s (24 px/s), pig `walk` 0.5 s trot (36 px/s); necro `walk` 1 s shuffle (26 px/s). The spitter '
      'never moves (`spd 0`); its `walk` is a rooted wobble that exists only so every add has the same clip list.')
    A('')
    A('## Bones')
    A('')
    for k, i in infos.items():
        A('- `%s` (%d): %s' % (k, i['bones'], ', '.join('`%s`' % j for j in i['joints'])))
    A('')
    A('The seven humanoid skeletons share **one rig** (the hero bone names plus `jaw`), the same rest pose and the '
      'same clips; only the gear differs. The cow and the pig share one four-legged rig (the pig is the cow build '
      'squashed). Bones all point up (+Z in Blender) with zero roll.')
    A('')
    A('## Sockets (empties parented to a bone, axis-aligned at rest)')
    A('')
    A('| file | node | parent bone | what for |')
    A('|---|---|---|---|')
    A('| `add_necro` | `pip_1`, `pip_2` | `root` | **the two charge pips**: draw a small light at each, `heal` '
      'green when `a.charges` >= 1 / 2, else `#2e1a3c`. 8.6 above the ground, 0.8 left / right of the middle, clear '
      'of the hood tip (the 2D pips sit over the head) |')
    A('| `add_necro` | `tip` | `hand_R` | the staff light (bolt / RISE sparkle origin) |')
    A('| `add_skel_caster` | `tip` | `hand_R` | the staff light: the shadow bolt leaves from here |')
    A('| `add_skel_healer` | `tip` | `hand_L` | the hand light: the heal / ward sparkle starts here |')
    A('| `add_gnasher` | `mouth` | `head` | bite point |')
    A('| `add_spitter` | `mouth` | `head` | where the spit bolt starts (2.9 forward, 3.3 up; rules use `a.y - 3`) |')
    A('')
    A('## Materials (roles)')
    A('')
    for k, i in infos.items():
        extra = NOTES[k][2]
        A('- `%s`: %s%s' % (k, ', '.join('`%s`' % m for m in i['materials']), ('. ' + extra) if extra else ''))
    if king:
        A('- `hero_king`: %s' % ', '.join('`%s`' % m for m in king['materials']))
    A('')
    A('Emissive (leave unlit, bloom if you like): `glow_socket` (the green pin of light in every skeleton\'s eye '
      'socket; the 2D bone cow and pig flash green one frame in five, phase by `a.id`), `glow_eye` (necro), '
      '`glow_spit`, `staff_tip`, `hand_light`. Hit flash: tint everything white for `a.hit` (0.1 s) as for heroes. '
      'Colours follow the 2D sprites: bone `#e8e2cc`, spitter `#b8452a / #7e2a18`, necro robe `#4a2a5e / #2e1a3c`, '
      'caster robe `#3a3f8e`, healer robe `#2f7a48`, cape `#8a1e18`, gem `#e0403a`, gold shade `#c8962a`.')
    A('')
    A('## rules kind -> file')
    A('')
    A('| rules (`a.kind` / `u.cls`) | file | clips to play |')
    A('|---|---|---|')
    A('| `gnasher` | `add_gnasher.glb` | `walk` while `a.moving`, `attack` when `a.swing` goes positive (0.2 s), else `idle` |')
    A('| `spitter` | `add_spitter.glb` | `idle`; `attack` on `a.swing` (0.25 s); `death` when spent |')
    A('| `necro` | `add_necro.glb` | `walk` / `idle`; `attack` on `a.swing` (0.4 s, RISE); `cast` for a soul-steal bolt if you can tell them apart (a `ghost` bolt with `soul: a.id` appears), else `attack` for both |')
    A('| `skeleton`, `skel_tank`, `skel_melee`, `skel_king` | `add_<kind>.glb` | `walk` / `idle` / `attack` |')
    A('| `skel_caster`, `skel_healer` | `add_<kind>.glb` | `walk` / `idle`; `cast` (= `attack`) on `a.swing` (0.25 / 0.3 s) |')
    A('| `skel_rider` | `add_skel_rider.glb` | `a.mode`: `seek` -> `walk` / `idle`, `run` -> `run` (speed up with `a.v`), `leap` -> `leap` and lift the model by `a.z`, `rest` -> `idle` |')
    A('| `skel_cow`, `skel_pig` | `add_<kind>.glb` | `walk` / `idle` / `attack` (bite, 0.2 s) |')
    A('| unit `cls: \'king\'` | `hero_king.glb` | the hero code path; see below |')
    A('')
    if king:
        A('## The king: hero_king.glb')
        A('')
        A('Follows `README-heroes.md`: one skinned mesh `hero_king` on armature `hero_rig`, the same %d bones '
          '(%s), the same nine clip names, plus **`cower`**. The rig is scaled 1.08 like the warrior (the 2D king is '
          '3 px tall like the tank); with the crown he is %.1f tall.' % (
              king['bones'], ', '.join('`%s`' % j for j in king['joints']), king['size'][2]))
        A('')
        A('- `cloth_main` is the gold plate (base colour `#ffd75a` = `PAL.gold`, `CLASS.king.col`): the hero path may '
          'tint, flash or char it as for any class. `gold_dark` (`#c8962a`) pauldrons, gauntlets, greaves and belt; '
          '`gold_hi` (`#fff2b0`) rivets, crown tips and the chest boss: put the 2D white glint there '
          '(`floor(g.t * 2.3 + u.id) % 5 === 0`). `gold` the crown, `gem` the red stone (`#e0403a`), `cape` '
          '(`#8a1e18`) the cape and the crown\'s velvet, `ermine` / `ermine_spot` the collar, `hair` his white '
          'moustache, brows and fringe, then the hero face roles `skin eye eye_hi blush mouth`.')
        A('- He never fights and walks at 14 px/s (heroes about 40): slow and crunchy. `idle` = fretting, wringing his '
          'hands and looking about; `walk` = a heavy belly-first shuffle (1 s a cycle, drawn for 14 px/s); `run` = '
          'a panicked waddle with his arms up (the flee after the win); **`cower`** (loop, 1 s) = crouched with '
          'curled up with his fists at his face, shaking: play it when the boss is within 44 px (where he barks) or whenever '
          'he is pinned at the edge of his post; `stunned`, `death` (flat on his back; the engine squashes '
          'the corpse) as for heroes.')
        A('- The clips he has no use for exist so the hero code path can never miss one: `attack_melee` = shaking '
          'his fist, `attack_ranged` = pointing (GUARDS!), `cast` (loop) = both hands held out to ward the boss off, '
          '`heal` (loop) = arms up, pleading.')
        A('')
    A('## Known gaps / needs from others')
    A('')
    A('- Not in `assets/manifest.json` yet (the integrator runs `tools/manifest.mjs`), and nothing in `js/` loads '
      '`add_*.glb` / `hero_king.glb` yet: `world3d.js` (adds) and the hero path (king) must map kinds to files as in '
      'the table above. A missing file must fall back to the placeholder.')
    A('- No vertex colours (like the heroes). No separate corpse models: adds leave none in the rules.')
    A('- The gnasher\'s belly (`fur_belly`) and dark fur (`fur_dark`) have fixed browns; tint them from the coat ramp '
      'too if the boss wears an odd coat (cow skin: white).')
    A('- `death` clips sink a few parts a hair into the ground plane; fine from the game camera.')
    path = os.path.join(ASSETS, 'README-adds.md')
    with open(path, 'w', encoding='utf8', newline='\n') as f:
        f.write('\n'.join(L) + '\n')
    return path


# ------------------------------------------------------------------------------------------- previews

def _toonify(mat):
    if mat.get('toon'):
        return
    mat['toon'] = 1
    nt = mat.node_tree
    old = nt.nodes.get('Principled BSDF')
    col = tuple(old.inputs['Base Color'].default_value)
    emis = old.inputs['Emission Strength'].default_value if 'Emission Strength' in old.inputs else 0
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    e = nt.nodes.new('ShaderNodeEmission')
    if emis > 0:
        e.inputs['Color'].default_value = col
        e.inputs['Strength'].default_value = 1.6
    else:
        d = nt.nodes.new('ShaderNodeBsdfDiffuse')
        d.inputs['Color'].default_value = (1, 1, 1, 1)
        s2r = nt.nodes.new('ShaderNodeShaderToRGB')
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.interpolation = 'EASE'
        el = ramp.color_ramp.elements
        el[0].position, el[0].color = 0.0, (0.52, 0.5, 0.62, 1)
        el[1].position, el[1].color = 0.95, (1.08, 1.04, 0.95, 1)
        mid = el.new(0.12); mid.color = (0.72, 0.7, 0.78, 1)
        m2 = el.new(0.3); m2.color = (0.98, 0.96, 0.92, 1)
        mx = nt.nodes.new('ShaderNodeMixRGB')
        mx.blend_type = 'MULTIPLY'
        mx.inputs[0].default_value = 1
        mx.inputs[1].default_value = col
        nt.links.new(d.outputs[0], s2r.inputs[0])
        nt.links.new(s2r.outputs[0], ramp.inputs[0])
        nt.links.new(ramp.outputs[0], mx.inputs[2])
        nt.links.new(mx.outputs[0], e.inputs[0])
    nt.links.new(e.outputs[0], out.inputs[0])


def _outline_mat():
    m = bpy.data.materials.get('outline')
    if m:
        return m
    m = bpy.data.materials.new('outline')
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    e = nt.nodes.new('ShaderNodeEmission')
    e.inputs['Color'].default_value = (0.06, 0.035, 0.025, 1)
    nt.links.new(e.outputs[0], out.inputs[0])
    m.use_backface_culling = True
    return m


def _load(path):
    before = set(bpy.data.objects)
    acts0 = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in new if o.type == 'ARMATURE')
    mesh = next(o for o in new if o.type == 'MESH')
    for m in mesh.data.materials:
        m.use_backface_culling = False
        _toonify(m)
    mesh.data.materials.append(_outline_mat())
    sol = mesh.modifiers.new('outline', 'SOLIDIFY')
    sol.thickness = 0.06
    sol.offset = 1.0
    sol.use_flip_normals = True
    sol.material_offset = len(mesh.data.materials) - 1
    sol.use_rim = False
    root = arm
    while root.parent:
        root = root.parent
    acts = {}
    for a in bpy.data.actions:
        if a not in acts0:
            acts[a.name.split('.')[0].replace('_' + arm.name, '')] = a
    return root, arm, acts


def _set_clip(arm, acts, clip, frame):
    a = acts.get(clip)
    if a is None:
        cands = [k for k in acts if k.startswith(clip)]
        a = acts[cands[0]] if cands else None
    ad = arm.animation_data
    if a is None or ad is None:
        return False
    for tr in ad.nla_tracks:
        tr.mute = True
    ad.action = a
    if hasattr(ad, 'action_slot') and a.slots:
        ad.action_slot = a.slots[0]
    return True


def _stage():
    sc = bpy.context.scene
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.62, 0.78, 0.88, 1)
    bg.inputs[1].default_value = 0.9
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, 0))
    g = bpy.context.object
    gm = bpy.data.materials.new('ground')
    gm.use_nodes = True
    gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.2, 0.42, 0.12, 1)
    gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1
    g.data.materials.append(gm)
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = 3.2
    sun.color = (1.0, 0.95, 0.84)
    sun.angle = math.radians(8)
    so = bpy.data.objects.new('sun', sun)
    so.rotation_euler = (math.radians(50), math.radians(-12), math.radians(-35))
    sc.collection.objects.link(so)
    sc.render.engine = 'BLENDER_EEVEE'
    sc.view_settings.view_transform = 'Standard'


def _cam(loc, target, lens=50):
    sc = bpy.context.scene
    c = bpy.data.cameras.new('cam')
    c.lens = lens
    o = bpy.data.objects.new('cam', c)
    sc.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = o


def _render(path, w, h):
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def preview(out, files, sheets, tag='adds', gap=10.0, per_row=6):
    """files: [(label, glb path)]; sheets: [(name, clip, frame, yaw degrees, 'side' | 'game')].
    Re-imports every GLB (so this is also an import check) and renders one PNG per sheet and row of models."""
    os.makedirs(out, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _stage()
    sc = bpy.context.scene
    sc.render.fps = FPS
    rows = [files[i:i + per_row] for i in range(0, len(files), per_row)]
    for ri, row in enumerate(rows):
        rigs = []
        for i, (label, path) in enumerate(row):
            root, arm, acts = _load(path)
            root.location = ((i - (len(row) - 1) / 2) * gap, 0, 0)
            rigs.append((root, arm, acts))
        W = int(420 * len(row))
        span = gap * len(row)
        for name, clip, frame, yaw, view in sheets:
            for root, arm, acts in rigs:
                _set_clip(arm, acts, clip, frame)
                root.rotation_mode = 'XYZ'
                root.rotation_euler = (root.rotation_euler.x, root.rotation_euler.y, math.radians(yaw))
            sc.frame_set(int(frame))
            if view == 'game':   # about 52 degrees down from the south, like the game camera
                _cam((0, -span * 1.05, span * 1.35), (0, 0, 2.5), lens=64)
            else:
                _cam((0, -span * 1.9, span * 0.3), (0, 0, 3.0), lens=66)
            _render(os.path.join(out, '%s_%d_%s.png' % (tag, ri + 1, name)), W, 440)
        for root, arm, acts in rigs:
            root.location.y = 500   # park this row out of sight
    print('PREVIEW DONE', out)


ADD_SHEETS = [
    ('turn_front', 'idle', 0, -60, 'side'), ('turn_side', 'idle', 0, 0, 'side'),
    ('turn_back', 'idle', 0, 130, 'side'), ('game', 'idle', 0, -30, 'game'),
    ('walk', 'walk', 6, -20, 'side'), ('attack1', 'attack', 1, -20, 'side'), ('attack3', 'attack', 3, -20, 'side'),
    ('cast3', 'cast', 3, -30, 'side'),
    ('spawn6', 'spawn', 6, -30, 'side'), ('spawn11', 'spawn', 11, -30, 'side'),
    ('death9', 'death', 9, -30, 'side'), ('death20', 'death', 20, -30, 'side'), ('death20_game', 'death', 20, -30, 'game'),
]


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

    def opt(name):
        return argv[argv.index(name) + 1] if name in argv else None
    kinds = opt('--only').split(',') if opt('--only') else list(ORDER)
    if not opt('--preview-only'):
        for k in kinds:
            arm, ob, extra = BUILD[k]()
            tris, nb = tri_count(ob), len(arm.data.bones)
            path = export(os.path.join(ASSETS, 'add_%s.glb' % k), [arm, ob] + extra)
            flag = '' if tris <= LIMIT_TRIS and nb <= LIMIT_BONES else '   <-- OVER BUDGET'
            print('ADD %-12s tris=%5d bones=%2d -> %s (%d bytes)%s' % (k, tris, nb, path, os.path.getsize(path), flag))
        print('README', write_readme())
    out = opt('--preview') or opt('--preview-only')
    if out:
        sheets = ADD_SHEETS
        if opt('--sheets'):
            want = opt('--sheets').split(',')
            sheets = [s for s in ADD_SHEETS if s[0] in want]
        preview(out, [(k, os.path.join(ASSETS, 'add_%s.glb' % k)) for k in kinds], sheets)
        if 'skel_rider' in kinds:
            preview(out, [('skel_rider', os.path.join(ASSETS, 'add_skel_rider.glb'))] * 1,
                    [('run3', 'run', 3, -20, 'side'), ('leap0', 'leap', 0, -20, 'side'),
                     ('leap3', 'leap', 3, -20, 'side'), ('leap6', 'leap', 6, -20, 'side')], tag='rider', gap=14)


if __name__ == '__main__':
    main()
