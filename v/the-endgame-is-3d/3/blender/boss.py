# The boss of The Endgame is 3D: a big shaggy forest beast (default look: snout, bull horns, bare neck, shaggy back,
# tufted tail, claws, four legs), rigged and animated, exported to the-endgame-is-3d/assets/boss.glb.
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender/boss.py [-- --out <path.glb>] [--blend <path.blend>]
#
# Everything is built from code (no hand edits): a metaball body, swept horns/tail, stylised fur locks (tapered tubes,
# not hair particles) scattered in layers: long hanging flank locks, the back, short shoulder locks and a ruff, an armature of 25 bones (one, `coat`, lets the locks drape in death) and ten clips whose hit frames sit on the
# wind times of the 2D game's ABIL table (world.js). See assets/README-boss.md for clips, timings and bones.
#
# Axes: 1 Blender metre = 1 world px, +X forward (the face direction), +Y the boss's left, +Z up, origin on the ground
# under the middle of the body.

import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector, Matrix, Quaternion, Euler
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common import hex_rgb  # noqa: E402

ROOT = os.path.dirname(HERE)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(name, default=None):
    return ARGS[ARGS.index(name) + 1] if name in ARGS else default


OUT = arg('--out', os.path.join(ROOT, 'assets', 'boss.glb'))
BLEND = arg('--blend')
FPS = 30
# Everything below is laid out in design units and shrunk by GS on the way out (mesh, bones, and every location the
# clips key), so the boss lands at the SPEC size: ~26 nose to rump, ~14 at the shoulder fur.
GS = 0.85
rng = random.Random(7)

# ------------------------------------------------------------------------------------------------ scene

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS


def V(*a):
    return Vector(a)


def clamp(v, a=0.0, b=1.0):
    return max(a, min(b, v))


def smooth01(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


# ------------------------------------------------------------------------------------------------ materials
# Principled Base Color is a plain value (exported as baseColorFactor); shading and hue variation ride in the "Color"
# attribute (COLOR_0), which three.js multiplies in. The engine can tint `fur` to the picked fur colour.

MATS = {}

# The coat: one fur base colour (the light tips) times COLOR_0. Locks run from a dark root through the mid coat to the
# warm light tip, so the toon steps break each lock into painted bands. All three in linear, as ratios of the tip.
FUR_TIP, FUR_MID, FUR_ROOT = '#d29a66', '#a8714a', '#5a3a22'
_tip = hex_rgb(FUR_TIP)
C_MID = tuple(hex_rgb(FUR_MID)[i] / _tip[i] for i in range(3))
C_ROOT = tuple(hex_rgb(FUR_ROOT)[i] / _tip[i] for i in range(3))


def mat(name, hexcol, rough=0.85):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = hex_rgb(hexcol)
    b.inputs['Roughness'].default_value = rough
    m.diffuse_color = hex_rgb(hexcol)
    MATS[name] = len(MATS)
    return m


MAT_LIST = [
    mat('fur', FUR_TIP),       # the light end of the coat (the warm lock tips); Color darkens roots, back and socks
    mat('skin', '#d8b088'),      # the pale muzzle patch (COLOR_0 shades it from ~#c9a27a where it meets the head)
    mat('nose', '#3a2620', 0.4),
    mat('horn', '#efe0bc', 0.6),
    mat('claw', '#e9dcc0', 0.6),
    mat('eye', '#ffcf3a', 0.3),     # the amber iris
    mat('sclera', '#f6ecd2', 0.3),  # the cream eye white round it
    mat('pupil', '#1d1410', 0.3),
    mat('glint', '#ffffff', 0.2),
    mat('mouth', '#b4443a', 0.6),
    mat('moss', '#7fa04a'),
    mat('leaf', '#a7c957'),
]

# ------------------------------------------------------------------------------------------------ armature
# (name, head, tail, parent). L = +Y = the boss's left.

def mirror(p):
    return (p[0], -p[1], p[2])


BONES = [
    ('root', (0, 0, 0), (0, 0, 3), None),
    ('body', (-6, 0, 10), (1, 0, 10.5), 'root'),
    ('spine', (1, 0, 10.5), (7, 0, 11.5), 'body'),
    ('neck', (7, 0, 11.5), (9.6, 0, 11.4), 'spine'),
    ('head', (9.6, 0, 11.4), (16.5, 0, 10.6), 'neck'),
    ('jaw', (10.8, 0, 9.2), (16.6, 0, 8.4), 'head'),
    ('mouth', (17.6, 0, 9.0), (19.6, 0, 9.0), 'head'),
    ('ear_L', (9.6, 3.0, 12.7), (9.4, 5.6, 11.6), 'head'),
    ('tail1', (-10.2, 0, 11), (-13.0, 0, 12.2), 'body'),
    # the coat: the outer ends of the fur locks ride it partly. It rests still in every clip but death (where it lets the
    # locks drape onto the body instead of standing out stiff) and shake (a swish)
    ('coat', (-1.5, 0, 9.8), (-1.5, 0, 13.0), 'body'),
    ('tail2', (-13.0, 0, 12.2), (-15.6, 0, 12.0), 'tail1'),
    ('tail3', (-15.6, 0, 12.0), (-17.2, 0, 10.8), 'tail2'),
    ('leg_FL_up', (5.0, 4.7, 8.6), (3.4, 4.9, 4.8), 'spine'),
    ('leg_FL_low', (3.4, 4.9, 4.8), (5.2, 5.0, 1.5), 'leg_FL_up'),
    ('paw_FL', (5.2, 5.0, 1.5), (7.4, 5.0, 1.0), 'leg_FL_low'),
    ('leg_BL_up', (-6.4, 4.6, 8.6), (-4.6, 4.8, 4.9), 'body'),
    ('leg_BL_low', (-4.6, 4.8, 4.9), (-6.3, 4.8, 1.5), 'leg_BL_up'),
    ('paw_BL', (-6.3, 4.8, 1.5), (-4.3, 4.8, 1.0), 'leg_BL_low'),
]
for nm, h, t, p in list(BONES):
    if nm.endswith('_L') or '_FL' in nm or '_BL' in nm:
        mn = nm.replace('_L', '_R') if nm.endswith('_L') else nm.replace('FL', 'FR').replace('BL', 'BR')
        mp = p.replace('FL', 'FR').replace('BL', 'BR') if p else p
        BONES.append((mn, mirror(h), mirror(t), mp))
assert len(BONES) <= 25, len(BONES)

# the head (and all on it) is drawn a size up, for charm and to read from above: HS about the top of the neck
HS, HPIV = 1.18, Vector((9.6, 0, 11.4))
HEADY = {'head', 'jaw', 'mouth', 'ear_L', 'ear_R'}


def hp(p):
    return HPIV + (Vector(p) - HPIV) * HS


arm_data = bpy.data.armatures.new('BossRig')
arm = bpy.data.objects.new('Boss', arm_data)
scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
arm.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for nm, h, t, p in BONES:
    eb = arm_data.edit_bones.new(nm)
    eb.head, eb.tail = V(*h), V(*t)
    if nm in HEADY:
        eb.head, eb.tail = hp(h), hp(t)
    eb.head, eb.tail = eb.head * GS, eb.tail * GS
    eb.roll = 0
    if p:
        eb.parent = arm_data.edit_bones[p]
        eb.use_connect = False
    eb.use_deform = nm not in ('root', 'mouth')
bpy.ops.object.mode_set(mode='OBJECT')
DEFORM = [b[0] for b in BONES if b[0] not in ('root', 'mouth')]
REST = {b.name: b.matrix_local.copy() for b in arm_data.bones}
REST_Q = {k: m.to_quaternion() for k, m in REST.items()}
PARENT = {b[0]: b[3] for b in BONES}
LEGS = ['FL', 'FR', 'BL', 'BR']

# ------------------------------------------------------------------------------------------------ geometry builder
# Everything goes into one bmesh: one skinned mesh, one material per role. Weights are dicts bone -> w.

bm = bmesh.new()
dl = bm.verts.layers.deform.verify()
cl = bm.verts.layers.float_color.new('Color')
GROUP = {n: i for i, n in enumerate(DEFORM)}


def norm_w(w, keep=4):
    items = sorted(((k, v) for k, v in w.items() if v > 1e-4), key=lambda kv: -kv[1])[:keep]
    s = sum(v for _, v in items) or 1.0
    return {k: v / s for k, v in items}


NRM = {}   # bmesh vert -> the normal it is exported with (custom normals), where the default would shade badly


def add_part(verts, faces, mat_name, weight, color=1.0, normals=None, fix_winding=True):
    """verts: list of Vector; faces: index tuples; weight: dict or fn(co)->dict; color: float/tuple or fn(i, co)."""
    bv = []
    for i, co in enumerate(verts):
        v = bm.verts.new(co)
        w = weight[i] if isinstance(weight, list) else weight(co) if callable(weight) else weight
        for k, x in norm_w(w).items():
            v[dl][GROUP[k]] = x
        c = color(i, co) if callable(color) else color
        if not isinstance(c, (tuple, list)):
            # a plain shade on the coat is relative to the mid coat colour (the old fur base colour)
            c = tuple(c * k for k in C_MID) if mat_name == 'fur' else (c, c, c)
        v[cl] = (c[0], c[1], c[2], 1.0)
        bv.append(v)
    mi = MATS[mat_name]
    made = []
    for f in faces:
        try:
            face = bm.faces.new([bv[i] for i in f])
        except ValueError:
            continue
        face.material_index = mi
        face.smooth = True
        made.append(face)
    # every part faces outwards (the tube sweeps wound inwards, which hid them from the engine's inverted-hull outline)
    if made and fix_winding:
        bmesh.ops.recalc_face_normals(bm, faces=made)
    if normals:
        for v, n in zip(bv, normals):
            if n is not None:
                NRM[v] = n
    return bv


def uv_sphere(center, semi, seg=10, rings=7, rot=None):
    """An ellipsoid; returns (verts, faces). rot: a Matrix (3x3) applied before translating."""
    vs, fs = [], []
    R = rot or Matrix.Identity(3)
    vs.append(R @ V(0, 0, -semi[2]) + V(*center))
    for r in range(1, rings):
        th = math.pi * r / rings - math.pi / 2
        for s in range(seg):
            ph = 2 * math.pi * s / seg
            p = V(math.cos(th) * math.cos(ph) * semi[0], math.cos(th) * math.sin(ph) * semi[1], math.sin(th) * semi[2])
            vs.append(R @ p + V(*center))
    vs.append(R @ V(0, 0, semi[2]) + V(*center))
    top = len(vs) - 1
    for s in range(seg):
        fs.append((0, 1 + (s + 1) % seg, 1 + s))
    for r in range(rings - 2):
        a, b = 1 + r * seg, 1 + (r + 1) * seg
        for s in range(seg):
            fs.append((a + s, a + (s + 1) % seg, b + (s + 1) % seg, b + s))
    a = 1 + (rings - 2) * seg
    for s in range(seg):
        fs.append((a + s, a + (s + 1) % seg, top))
    return vs, fs


def frame_from(d, up=V(0, 0, 1)):
    """An orthonormal frame (side, normal, d) around direction d."""
    d = d.normalized()
    s = d.cross(up)
    if s.length < 1e-4:
        s = d.cross(V(1, 0, 0))
    s.normalize()
    n = s.cross(d).normalized()
    return s, n, d


def sweep(points, radius, sides=7, flat=1.0, up=V(0, 0, 1), cap_tip=True):
    """A tube along a polyline; radius(t) for t in 0..1; ends in a point if cap_tip. Returns (verts, faces, ts)."""
    vs, fs, ts = [], [], []
    n = len(points)
    for i, p in enumerate(points):
        t = i / (n - 1)
        if cap_tip and i == n - 1:
            vs.append(p.copy()); ts.append(t)
            break
        d = (points[min(i + 1, n - 1)] - points[max(i - 1, 0)])
        s, nn, _ = frame_from(d, up)
        r = radius(t)
        for k in range(sides):
            a = 2 * math.pi * k / sides
            vs.append(p + s * math.cos(a) * r + nn * math.sin(a) * r * flat)
            ts.append(t)
    rings = n - 1 if cap_tip else n
    for i in range(rings - 1):
        a, b = i * sides, (i + 1) * sides
        for k in range(sides):
            fs.append((a + k, a + (k + 1) % sides, b + (k + 1) % sides, b + k))
    if cap_tip:
        tip = len(vs) - 1
        a = (rings - 1) * sides
        for k in range(sides):
            fs.append((a + k, a + (k + 1) % sides, tip))
    # close the root
    fs.append(tuple(reversed(range(sides))))
    return vs, fs, ts


def catmull(pts, per=4):
    P = [V(*p) for p in pts]
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(per):
            t = k / per
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t))
    out.append(P[-2])
    return out


# ------------------------------------------------------------------------------------------------ weights

def seg_dist(p, a, b):
    a, b = V(*a), V(*b)
    ab = b - a
    t = clamp((p - a).dot(ab) / ab.length_squared)
    return (p - (a + ab * t)).length, t


BH = {b[0]: V(*b[1]) for b in BONES}
BT = {b[0]: V(*b[2]) for b in BONES}
TORSO_SEGS = {
    'body': ((-11, 0, 9.6), (-0.5, 0, 10.0), 3.6),
    'spine': ((1.5, 0, 10.4), (6.5, 0, 11.0), 3.4),
    'neck': ((7.6, 0, 11.2), (9.2, 0, 11.3), 1.7),
    'head': ((10.6, 0, 11.3), (17.5, 0, 10.0), 1.6),
}


def torso_w(p, allow=('body', 'spine', 'neck', 'head')):
    w = {}
    for k in allow:
        a, b, s = TORSO_SEGS[k]
        d, _ = seg_dist(p, a, b)
        w[k] = math.exp(-(d / s) ** 2) + 1e-6
    return w


def leg_axis(L):
    return BH['leg_%s_up' % L], BH['leg_%s_low' % L], BH['paw_%s' % L]


def body_w(p):
    """Metaball body: torso bones, legs below the belly, paws at the bottom."""
    best, legness = None, 0.0
    for L in LEGS:
        hip, knee, ankle = leg_axis(L)
        d = min(seg_dist(p, hip, knee)[0], seg_dist(p, knee, ankle)[0], seg_dist(p, ankle, BT['paw_%s' % L])[0])
        if abs(p.y) < 1.5:
            continue
        if (p.y > 0) != (hip.y > 0) or abs(p.x - hip.x) > 6:
            continue
        ln = (1 - smooth01(6.6, 8.6, p.z)) * (1 - smooth01(3.0, 4.2, d))
        if ln > legness:
            best, legness = L, ln
    w = {k: v * (1 - legness) for k, v in norm_w(torso_w(p)).items()}
    if best:
        L = best
        knee_z = BH['leg_%s_low' % L].z
        paw = 1 - smooth01(1.3, 2.4, p.z)
        up = smooth01(knee_z - 0.9, knee_z + 0.9, p.z)
        w['paw_' + L] = legness * paw
        w['leg_%s_low' % L] = legness * (1 - paw) * (1 - up)
        w['leg_%s_up' % L] = legness * (1 - paw) * up
    return w


# ------------------------------------------------------------------------------------------------ the body (metaballs)

mb = bpy.data.metaballs.new('BodyMB')
mb.resolution = 0.42
mb.render_resolution = 0.42
mb_ob = bpy.data.objects.new('BodyMB', mb)
scene.collection.objects.link(mb_ob)
K = 0.573   # visible radius per unit metaball radius (measured)


def ell(c, semi, rot_deg=(0, 0, 0)):
    e = mb.elements.new(type='ELLIPSOID')
    m = max(semi)
    e.co = c
    e.radius = m / K
    e.size_x, e.size_y, e.size_z = semi[0] / m, semi[1] / m, semi[2] / m
    e.rotation = Euler([math.radians(a) for a in rot_deg]).to_quaternion()
    return e


def both(c, semi, rot=(0, 0, 0)):
    ell(c, semi, rot)
    ell(mirror(c), semi, (-rot[0], rot[1], -rot[2]))


ell((3.2, 0, 10.4), (6.4, 5.9, 4.8))           # the big shoulders
ell((-2.0, 0, 9.5), (6.6, 5.5, 4.1))           # belly
ell((-7.0, 0, 9.3), (4.3, 4.9, 3.8))           # haunches
ell((7.6, 0, 11.0), (3.0, 3.5, 3.3))           # neck
ell((10.6, 0, 11.4), (3.3, 3.3, 3.2))          # head
ell((14.3, 0, 10.3), (3.5, 2.2, 1.75), (0, 9, 0))   # the long snout, a little down
both((11.7, 2.3, 10.0), (1.7, 1.5, 1.6))       # jowls
both((5.0, 4.8, 6.6), (2.3, 2.1, 2.9))         # front upper legs
both((5.0, 5.0, 3.2), (1.8, 1.8, 2.3))         # front lower legs
both((6.0, 5.0, 1.05), (2.3, 2.0, 1.1))        # front paws
both((-6.3, 4.6, 7.0), (2.9, 2.3, 3.1))        # thighs
both((-6.2, 4.8, 3.3), (1.8, 1.8, 2.3))        # hind lower legs
both((-5.6, 4.8, 1.05), (2.2, 1.9, 1.1))       # hind paws

dg = bpy.context.evaluated_depsgraph_get()
raw = bpy.data.meshes.new_from_object(mb_ob.evaluated_get(dg))
tmp = bpy.data.objects.new('tmp', raw)
scene.collection.objects.link(tmp)
dec = tmp.modifiers.new('dec', 'DECIMATE')
dec.ratio = 0.1
dg = bpy.context.evaluated_depsgraph_get()
body_me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
bpy.data.objects.remove(tmp)
bpy.data.objects.remove(mb_ob)
zmin = min(v.co.z for v in body_me.vertices)
print('body tris', sum(len(p.vertices) - 2 for p in body_me.polygons), 'zmin', round(zmin, 2))

body_verts = [v.co.copy() for v in body_me.vertices]
BODY_N = [v.normal.copy() for v in body_me.vertices]
body_faces = [tuple(p.vertices) for p in body_me.polygons]
BVH = BVHTree.FromPolygons(body_verts, body_faces)


def body_col(i, co):
    c = 0.84
    c *= lerp(0.66, 1.0, smooth01(0.4, 5.0, co.z))           # dark socks
    return c


# the muzzle in skin, the rest in fur: split faces by where they are. The edge slants back under the eyes, so the bridge
# of the snout stays dark up to the brow and the pale patch wraps the lower snout and mouth. The patch has its own
# copies of the edge verts, so its COLOR_0 can fade from a darker tan (#c9a27a-ish) at the edge to the light front.
def muzzle_edge(co):
    return 12.7 + max(0.0, co.z - 9.8) * 1.6


def centroid(f):
    return sum((body_verts[i] for i in f), Vector()) / len(f)


skin_faces = [f for f in body_faces if centroid(f).x > muzzle_edge(centroid(f))]
_sk = set(skin_faces)
fur_faces = [f for f in body_faces if f not in _sk]
body_bv = add_part(body_verts, fur_faces, 'fur', body_w, body_col, normals=BODY_N, fix_winding=False)
_used = sorted({i for f in skin_faces for i in f})
_re = {i: k for k, i in enumerate(_used)}
add_part([body_verts[i] for i in _used], [tuple(_re[i] for i in f) for f in skin_faces], 'skin', body_w,
         lambda i, co: lerp(0.74, 1.0, smooth01(muzzle_edge(co) - 0.2, muzzle_edge(co) + 2.4, co.x)),
         normals=[BODY_N[i] for i in _used], fix_winding=False)

# ------------------------------------------------------------------------------------------------ face parts

HEAD = {'head': 1}
# jaw: a chin under the snout, a tongue on it, and the roof of the mouth on the head
jaw_rot = Euler((0, math.radians(8), 0)).to_matrix()
v, f = uv_sphere((13.9, 0, 8.75), (3.2, 1.8, 0.85), 10, 6, jaw_rot)
add_part(v, f, 'skin', {'jaw': 1}, lambda i, co: 0.9)
v, f = uv_sphere((13.6, 0, 9.35), (2.6, 1.25, 0.42), 8, 5, jaw_rot)
add_part(v, f, 'mouth', {'jaw': 1})
v, f = uv_sphere((13.8, 0, 9.25), (3.0, 1.55, 0.5), 8, 5, jaw_rot)
add_part(v, f, 'mouth', HEAD, 0.55)
# underbite tusks
for sy in (1, -1):
    pts = catmull([(15.4, 1.75 * sy, 8.9), (15.8, 2.05 * sy, 9.9), (16.3, 2.15 * sy, 10.7)], 3)
    v, f, ts = sweep(pts, lambda t: 0.36 * (1 - t) + 0.05, 6)
    add_part(v, f, 'horn', {'jaw': 1}, lambda i, co: 1.0)
# the big round nose
v, f = uv_sphere((17.35, 0, 10.15), (0.95, 1.4, 0.95), 9, 6)
add_part(v, f, 'nose', HEAD)

# eyes: big and round so they read from the game camera: a cream white, an amber iris looking ahead, a dark pupil,
# a white catch-light, and a heavy lid (only over the top) under a bushy brow for the menace
HC = V(10.6, 0, 11.4)
EK = 0.72   # eye scale: Tim found the 1.5 eyes too bugged out (2026-12-07)
ER = 1.5 * EK    # the eye white's radius
EYES = []
for sy in (1, -1):
    d = V(0.66, 0.58 * sy, 0.47).normalized()
    E = HC + d * 2.45   # a little deeper in the head, so less of the eyeball bulges out
    EYES.append(E)
    v, f = uv_sphere(E, (ER, ER, ER), 10, 7)
    add_part(v, f, 'sclera', HEAD)
    look = V(0.86, 0.44 * sy, 0.1).normalized()
    v, f = uv_sphere(E + look * 0.5 * EK, (1.14 * EK,) * 3, 10, 7)
    add_part(v, f, 'eye', HEAD)
    v, f = uv_sphere(E + look * 1.08 * EK, (0.6 * EK,) * 3, 8, 5)
    add_part(v, f, 'pupil', HEAD)
    G = E + (look * 1.36 + V(0, 0, 0.5) + V(0, 0.12 * sy, 0)) * EK
    v, f = uv_sphere(G, (0.3 * EK,) * 3, 6, 4)
    add_part(v, f, 'glint', HEAD)
    v, f = uv_sphere(E + (look * 1.46 + V(0, 0, -0.42) + V(0, -0.2 * sy, 0)) * EK, (0.13 * EK,) * 3, 5, 3)
    add_part(v, f, 'glint', HEAD)
    # lid: a cap of a slightly bigger sphere over the top of the eye, leaning forward and in (towards the nose), so it
    # cuts the top of the eye in a frown: grumpy-menacing, while the big round eye under it keeps the charm
    lax = (V(0, 0, 1) + look * 0.42 + V(0, -0.38 * sy, 0)).normalized()
    vs, fs = uv_sphere((0, 0, 0), (ER * 1.1, ER * 1.1, ER * 1.1), 10, 8)
    keep = [i for i, p in enumerate(vs) if p.dot(lax) > ER * 0.3]
    remap = {i: k for k, i in enumerate(keep)}
    lv = [vs[i] + E for i in keep]
    lf = [tuple(remap[i] for i in fc) for fc in fs if all(i in remap for i in fc)]
    add_part(lv, lf, 'fur', HEAD, 0.8)

# ears: droopy leaves
for nm in ('ear_L', 'ear_R'):
    h, t = BH[nm], BT[nm]
    d = (t - h)
    c = h + d * 0.55
    s, n, dd = frame_from(d, V(0, 0, 1))
    R = Matrix((dd, s, n)).transposed()   # local x along the ear, y across, z flat
    vs, fs = uv_sphere((0, 0, 0), (d.length * 0.62, 1.05, 0.32), 8, 6)
    vs = [R @ p + c for p in vs]
    add_part(vs, fs, 'fur', {nm: 1}, lambda i, co: 0.8)

# bull horns: out from the top of the head behind the eyes, sweeping out, forward and curling in at the tips (the 2D
# HORN path, in 3D). The roots sit back and up so the horns clear the eyes from the front-3/4 game camera.
for sy in (1, -1):
    pts = catmull([(8.7, 2.0 * sy, 14.2), (8.9, 4.5 * sy, 14.9), (9.9, 6.6 * sy, 15.9),
                   (11.6, 7.4 * sy, 17.2), (13.1, 6.5 * sy, 18.3)], 3)
    v, f, ts = sweep(pts, lambda t: 1.35 * (1 - t) ** 0.8 + 0.12, 7)
    add_part(v, f, 'horn', HEAD, lambda i, co, ts=ts: lerp(1.0, 0.68, smooth01(0.55, 1.0, ts[i])))
    # a band of fur round the horn root
    v, f = uv_sphere((8.8, 2.4 * sy, 14.1), (1.25, 1.1, 0.9), 8, 5)
    add_part(v, f, 'fur', HEAD, 0.85)

# claws: three per paw, curved and pale
for L in LEGS:
    front = L[0] == 'F'
    px, py = (6.0, 5.0) if front else (-5.6, 4.8)
    py *= 1 if L[1] == 'L' else -1
    tipx = px + (2.15 if front else 2.05)
    for k in (-1, 0, 1):
        base = V(tipx - 0.35, py + k * 0.85, 0.85)
        pts = [base, base + V(0.55, k * 0.1, -0.05), base + V(1.0, k * 0.15, -0.35), base + V(1.2, k * 0.17, -0.8)]
        v, f, ts = sweep(pts, lambda t: 0.36 * (1 - t) + 0.04, 4)
        add_part(v, f, 'claw', {'paw_' + L: 1}, lambda i, co, ts=ts: lerp(1.0, 0.8, ts[i]))

# ------------------------------------------------------------------------------------------------ the tail

tail_pts = catmull([(-9.4, 0, 10.6), (-13.0, 0, 12.2), (-15.6, 0, 12.0), (-17.0, 0, 11.0)], 4)
TAIL_LEN = sum((tail_pts[i + 1] - tail_pts[i]).length for i in range(len(tail_pts) - 1))
v, f, ts = sweep(tail_pts, lambda t: lerp(1.25, 0.75, t), 7, cap_tip=False)


def tail_w(t):
    # t 0..1 along the tail: body at the root, then tail1..3
    if t < 0.1:
        return {'body': 1 - t / 0.1, 'tail1': t / 0.1}
    x = (t - 0.1) / 0.9 * 3
    i = min(2, int(x))
    fr = x - i
    w = {'tail%d' % (i + 1): 1 - fr * 0.5}
    if i < 2:
        w['tail%d' % (i + 2)] = fr * 0.5
    return w


add_part(v, f, 'fur', [tail_w(t) for t in ts], 0.78)

# ------------------------------------------------------------------------------------------------ fur clumps

def lock_col(t, shade, root_k=1.0):
    """Colour along a lock (t 0 root .. 1 tip): dark root, mid coat, warm light tip; times a per-lock shade."""
    r = smooth01(0.0, 0.34, t)
    tip = smooth01(0.3, 0.78, t)
    c = []
    for i in range(3):
        root = lerp(C_MID[i], C_ROOT[i], root_k)
        v = lerp(root, C_MID[i], r)
        v = lerp(v, 1.0, tip)
        c.append(min(1.0, v * shade))
    return tuple(c)


SOFT = 0.65   # how far a lock's normals lean towards the coat surface under it (soft painted shading, not facets)


def clump(root, dirn, length, width, droop, wts, shade=1.0, curl=0.35, nrm=None, thick=0.5, sides=5, big=False,
          twist=0.0, root_k=1.0, coat=0.0):
    """A stylised fur lock: a round-ish tapered tube that swells, then narrows to a soft rounded tip, bending towards
    droop as it goes. dirn: its way along; nrm: the surface it lies on (its flatter side faces it); twist: degrees
    the cross-section is turned about dirn. big locks get more rings (a smoother bend and a rounder tip)."""
    dirn = dirn.normalized()
    nrm = (nrm or V(0, 0, 1)).normalized()
    side = dirn.cross(nrm)
    if side.length < 1e-3:
        side = dirn.cross(V(1, 0, 0))
    side.normalize()
    up = side.cross(dirn).normalized()
    if twist:
        q = Quaternion(dirn, math.radians(twist))
        side, up = q @ side, q @ up
    if big:
        TS = (0.0, 0.22, 0.5, 0.76, 0.92)
        prof = (0.58, 1.0, 0.92, 0.72, 0.46)
    else:
        TS = (0.0, 0.3, 0.62, 0.86)
        prof = (0.8, 1.0, 0.86, 0.5)
    pts = [root + dirn * length * t + droop * (t * t) * length * curl for t in TS + (1.0,)]
    vs, fs, tt, ns = [], [], [], []
    for i, p in enumerate(pts[:-1]):
        r = width * 0.5 * prof[i]
        # the frame follows the bend so the tube does not pinch where it curls
        d = (pts[i + 1] - pts[i]).normalized()
        sd = (side - d * side.dot(d)).normalized()
        ud = d.cross(sd).normalized() * (1 if up.dot(d.cross(sd)) >= 0 else -1)
        for k in range(sides):
            a = 2 * math.pi * k / sides
            vs.append(p + sd * math.cos(a) * r + ud * math.sin(a) * r * thick)
            tt.append(TS[i])
            # the ellipse's own normal, leant towards the surface the lock lies on: the coat shades as one soft mass
            en = (sd * math.cos(a) * thick + ud * math.sin(a)).normalized()
            ns.append((en + nrm * SOFT).normalized())
    vs.append(pts[-1])
    tt.append(1.0)
    ns.append(((pts[-1] - pts[-2]).normalized() * 0.6 + nrm).normalized())
    nr = len(TS)
    for i in range(nr - 1):
        a, b = i * sides, (i + 1) * sides
        for k in range(sides):
            fs.append((a + k, a + (k + 1) % sides, b + (k + 1) % sides, b + k))
    tip = len(vs) - 1
    a = (nr - 1) * sides
    for k in range(sides):
        fs.append((a + k, a + (k + 1) % sides, tip))
    if coat:
        # the outer part of the lock rides the coat bone too, so death can drape it
        wl = []
        for t in tt:
            c = coat * smooth01(0.15, 0.95, t)
            w = {k: x * (1 - c) for k, x in wts.items()}
            w['coat'] = w.get('coat', 0) + c
            wl.append(w)
        wts = wl
    add_part(vs, fs, 'fur', wts, lambda i, co: lock_col(tt[i], shade, root_k), normals=ns)


GRAV, BACK = V(0, 0, -1), V(-1, 0, 0)
MOSS_C = V(-1.5, 0.0, 0)        # the bald mossy saddle (x, y); z found by raycast
MOSS_R = 2.4
clumps = 0


def tangent(n, want):
    t = want - n * want.dot(n)
    return t.normalized() if t.length > 1e-4 else want.normalized()


def cast(o, d):
    hit = BVH.ray_cast(V(*o), V(*d).normalized(), 60)
    return hit if hit[0] is not None else None


# The shag, in layers that overlap like a painted coat rather than rows of shingles. Each layer scatters its locks with
# a minimum spacing (in x and in arc round the body), so there are no rows; every lock gets its own length, width,
# twist and yaw. Order: long hanging flank locks first, then the back, then short locks over the shoulders, and a
# heavy ruff round the front of the shoulders that frames the bare neck.
ZC = 9.0
ARC_R = 6.0     # metres of arc per radian of angle round the body, for spacing


def scatter(n_try, x0, x1, a0, a1, gap, rnd):
    pts = []
    for _ in range(n_try):
        x = rnd.uniform(x0, x1)
        a = rnd.uniform(a0, a1) * (1 if rnd.random() < 0.5 else -1)
        if all(math.hypot(x - px, (math.radians(a) - math.radians(pa)) * ARC_R) > gap for px, pa in pts):
            pts.append((x, a))
    return pts


def lay(x, a_deg, kind, rnd):
    global clumps
    ar = math.radians(a_deg)
    o = V(x, math.sin(ar) * 25, ZC + math.cos(ar) * 25)
    h = cast(o, V(o.x, 0, ZC) - o)
    if not h:
        return
    p, n = h[0], h[1]
    if math.hypot(p.x - MOSS_C.x, p.y - MOSS_C.y) < MOSS_R + 0.4 and p.z > 11:
        return
    if p.z < 5.4:
        return
    hang = clamp(abs(a_deg) / 100)
    sy = 1 if p.y >= 0 else -1
    side_out = V(0, sy, 0)
    if kind == 'ruff':
        # thick collar locks at the front of the shoulders: back, out and (on the sides) down, standing proud
        want = BACK * 0.75 + GRAV * (0.1 + 0.9 * hang) + side_out * 0.25 * hang
        lift = 0.5
        L, W, th = rnd.uniform(5.0, 6.2), rnd.uniform(3.0, 3.6), 0.72
        shade, root_k = rnd.uniform(0.98, 1.06), 0.95
        curl = 0.32
    elif kind == 'shoulder':
        want = BACK * (1.0 - 0.5 * hang) + GRAV * (0.2 + 1.0 * hang)
        lift = 0.34
        L, W, th = rnd.uniform(3.4, 4.6), rnd.uniform(2.3, 2.8), 0.68
        shade, root_k = rnd.uniform(0.97, 1.05), 0.85
        curl = 0.3
    elif kind == 'back':
        want = BACK * (1.0 - 0.6 * hang) + GRAV * (0.15 + 1.1 * hang)
        lift = 0.24
        L, W, th = rnd.uniform(5.4, 7.2), rnd.uniform(2.5, 3.1), 0.56
        shade, root_k = rnd.uniform(0.94, 1.04), 1.0
        curl = 0.3
    else:   # flank: long hanging skirt locks, a bit darker (less sun)
        want = BACK * 0.35 + GRAV * 1.2
        lift = 0.12
        L, W, th = rnd.uniform(6.4, 8.6), rnd.uniform(2.4, 3.0), 0.54
        shade, root_k = rnd.uniform(0.88, 0.97), 1.0
        curl = 0.25
    d = (tangent(n, want) + n * lift).normalized()
    # yaw jitter about the surface normal breaks up any leftover pattern
    d = (Quaternion(n, math.radians(rnd.uniform(-22, 22))) @ d).normalized()
    cdir = (n * -0.15 + GRAV * (0.3 + 0.5 * hang)).normalized()
    # hanging locks stop short of the ground (tip z ~ p.z + L * (d.z + cdir.z * curl)), so the skirt clears the paws
    drop = -(d.z + cdir.z * curl)
    if drop > 0.05:
        L = min(L, max(2.6, (p.z - 2.4) / drop))   # the tips curl in and down, hugging the coat
    clump(p - n * 0.55 - d * 0.35, d, L, W, cdir, norm_w(torso_w(p), 3), shade=shade, curl=curl, nrm=n, thick=th,
          sides=5 if kind == 'flank' else 6, big=True, twist=rnd.uniform(-16, 16), root_k=root_k,
          coat={'flank': 0.85, 'back': 0.7, 'shoulder': 0.5, 'ruff': 0.3}[kind])
    clumps += 1


frng = random.Random(11)
LAYERS = [
    # kind, tries, x range, |angle| range (0 = top of the back, 90 = the side), spacing
    ('flank', 500, -10.6, 5.2, 62, 112, 3.0),
    ('back', 500, -11.2, 4.0, 0, 66, 3.4),
    ('shoulder', 300, 0.4, 5.8, 0, 96, 3.0),
]
for kind, tries, x0, x1, a0, a1, gap in LAYERS:
    for (x, a) in scatter(tries, x0, x1, a0, a1, gap, frng):
        lay(x, a, kind, frng)
# the ruff: two staggered rings round the front of the shoulders, jittered
for ring, (x, n_, span) in enumerate([(6.3, 9, 118), (7.3, 7, 100)]):
    for k in range(n_):
        a = -span + 2 * span * (k + 0.5 * (ring % 2)) / (n_ - 1 + 0.5 * (ring % 2))
        lay(x + frng.uniform(-0.35, 0.35), a + frng.uniform(-7, 7), 'ruff', frng)

# a tuft between the horns, and bushy dignified eyebrows
for k, (dx, dy) in enumerate([(0, 0), (-0.6, 0.9), (-0.6, -0.9)]):
    p = V(8.6 + dx, dy, 14.4)
    clump(p - V(0, 0, 0.6), V(-0.2, dy * 0.4, 1), 2.4 - 0.4 * k, 1.6, (BACK + GRAV).normalized(), HEAD,
          shade=0.9, curl=0.5)
for sy, E in zip((1, -1), EYES):
    root = E + V(-0.6, -0.05 * sy, ER * 0.9)
    clump(root, V(0.6, 0.8 * sy, 0.28), 2.9, 1.7, (GRAV * 0.6 + V(0, sy * 0.3, 0)).normalized(), HEAD,
          shade=0.66, curl=0.45, nrm=V(0, 0, 1))
# a scruffy little beard under the chin (it rides the jaw)
for dy in (-0.55, 0.55, 0):
    clump(V(13.0 + abs(dy), dy, 8.4), V(-0.35, dy * 0.6, -1), 1.8 if dy else 2.2, 1.2, BACK, {'jaw': 1},
          shade=0.82, curl=0.4, nrm=V(1, 0, 0))
# cheek ruffs behind the jowls
for sy in (1, -1):
    for dz in (0.0, 1.4):
        clump(V(9.6, 3.1 * sy, 10.4 + dz), V(-0.6, 0.8 * sy, -0.3 + dz * 0.2), 2.4, 1.6,
              (GRAV + BACK * 0.3).normalized(), norm_w({'head': 0.6, 'neck': 0.4}), shade=0.9, nrm=V(0, sy, 0))

# the tuft at the end of the tail
tip = tail_pts[-1]
tdir = (tail_pts[-1] - tail_pts[-3]).normalized()
s, n_, _ = frame_from(tdir)
for k in range(9):
    a = 2 * math.pi * k / 9
    spread = s * math.cos(a) + n_ * math.sin(a)
    d = tdir + spread * (0.55 if k % 2 else 0.85)
    clump(tip - tdir * 0.9 + spread * 0.2, d, rng.uniform(2.3, 3.0), 1.35, (GRAV + tdir * 0.3).normalized(),
          {'tail3': 1}, shade=rng.uniform(0.6, 0.72), curl=0.45, nrm=spread)
clump(tip - tdir * 0.6, tdir, 3.0, 1.5, GRAV, {'tail3': 1}, shade=0.75, curl=0.3)

# ------------------------------------------------------------------------------------------------ the mossy saddle

h = cast((MOSS_C.x, MOSS_C.y, 40), (0, 0, -1))
MOSS_TOP = h[0]
for (dx, dy, r, fl) in [(0, 0, 2.3, 0.5), (1.6, -1.2, 1.4, 0.55), (-1.5, 1.1, 1.3, 0.55), (-1.2, -1.5, 1.0, 0.6)]:
    hh = cast((MOSS_C.x + dx, MOSS_C.y + dy, 40), (0, 0, -1))
    p, n = hh[0], hh[1]
    rot = n.to_track_quat('Z', 'Y').to_matrix()
    vs, fs = uv_sphere((0, 0, 0), (r, r * 0.9, r * fl), 8, 4)
    vs = [rot @ q + p for q in vs]
    add_part(vs, fs, 'moss', norm_w(torso_w(p)), lambda i, co: rng.uniform(0.8, 1.0))
# a sprout: a stem and two round leaves
base = MOSS_TOP + V(0, 0, 0.9)
stem = [base, base + V(0.1, 0, 1.2), base + V(-0.1, 0.1, 2.2)]
v, f, ts = sweep(stem, lambda t: 0.14, 5, cap_tip=False)
SW = norm_w(torso_w(MOSS_TOP))
add_part(v, f, 'leaf', SW, 0.8)
top = stem[-1]
for sy in (1, -1):
    rot = Euler((math.radians(-25 * sy), math.radians(-10), math.radians(30 * sy))).to_matrix()
    vs, fs = uv_sphere((0, 0, 0), (0.8, 1.15, 0.3), 8, 5)
    vs = [rot @ (q + V(0, 1.0 * sy, 0)) + top for q in vs]
    add_part(vs, fs, 'leaf', SW, lambda i, co: 1.0)

print('clumps', clumps)

# ------------------------------------------------------------------------------------------------ mesh object

me = bpy.data.meshes.new('BossMesh')
# scale the head up by how much each vertex belongs to it (blends smoothly down the neck)
HG = [GROUP[n] for n in ('head', 'jaw', 'ear_L', 'ear_R')]
for v in bm.verts:
    w = sum(v[dl].get(g, 0.0) for g in HG)
    if w > 0:
        v.co = v.co.lerp(hp(v.co), w)
for v in bm.verts:
    v.co *= GS
bm.normal_update()
bm.verts.index_update()
CUSTOM = [(NRM.get(v) or v.normal).normalized() for v in bm.verts]
bm.to_mesh(me)
bm.free()
# custom normals: the body keeps its smooth metaball normals across the muzzle seam, the locks their soft leant ones
me.normals_split_custom_set_from_vertices([tuple(n) for n in CUSTOM])
for m in MAT_LIST:
    me.materials.append(m)
mesh = bpy.data.objects.new('BossMesh', me)
scene.collection.objects.link(mesh)
for n in DEFORM:
    mesh.vertex_groups.new(name=n)
me.color_attributes.active_color = me.color_attributes['Color']
me.color_attributes.render_color_index = 0
mesh.parent = arm
mod = mesh.modifiers.new('Armature', 'ARMATURE')
mod.object = arm
tris = sum(len(p.vertices) - 2 for p in me.polygons)
print('total tris', tris)

# ------------------------------------------------------------------------------------------------ posing
# A pose is a dict. Rotations are Euler degrees about the armature's own axes (x roll, y pitch: + tips the nose down,
# z yaw: + turns to the left; so for the jaw + pitch opens the mouth), as a delta relative to the parent's delta, so the rig reads like an FK puppet whatever
# the bones' rest rolls. Legs are solved with a two-bone IK to foot targets so paws stay planted.

PB = arm.pose.bones
REST_FOOT = {L: BH['paw_%s' % L].copy() for L in LEGS}
LEN = {L: ((BH['leg_%s_low' % L] - BH['leg_%s_up' % L]).length, (BH['paw_%s' % L] - BH['leg_%s_low' % L]).length)
       for L in LEGS}


def q_of(e):
    return Euler([math.radians(a) for a in e], 'XYZ').to_quaternion()


def set_rot(name, q_delta):
    pb = PB[name]
    r = REST_Q[name]
    pb.rotation_mode = 'QUATERNION'
    pb.rotation_quaternion = r.inverted() @ q_delta @ r


def set_loc(name, v):
    PB[name].location = REST_Q[name].inverted() @ (V(*v) * GS)


def D_of(name):
    """The bone's total delta rotation in armature space (posed = D @ rest), from the evaluated pose."""
    return PB[name].matrix.to_quaternion() @ REST_Q[name].inverted()


def solve_leg(L, target, paw_q, mode):
    up, low, paw = 'leg_%s_up' % L, 'leg_%s_low' % L, 'paw_%s' % L
    par = PARENT[up]
    Dp = D_of(par)
    H = PB[up].head.copy()
    if mode == 'local':
        # target is an offset from the rest foot, carried with the parent (legs stiff relative to the body)
        rest_off = REST_FOOT[L] - BH[up]
        T = H + Dp @ ((rest_off + V(*target)) * GS)
        paw_q = Dp @ paw_q
    else:
        T = V(*target) * GS
    L1, L2 = LEN[L][0] * GS, LEN[L][1] * GS
    dv = T - H
    if os.environ.get("BOSS_DEBUG") and dv.length > L1 + L2 - 0.02:   # a foot target out of reach
        print("reach", CUR[0], L, round(dv.length - L1 - L2, 2))
    d = clamp(dv.length, abs(L1 - L2) + 0.05, L1 + L2 - 0.02)
    dn = dv.normalized()
    pole = Dp @ V(-1 if L[0] == 'F' else 1, 0, 0)
    pn = pole - dn * pole.dot(dn)
    if pn.length < 1e-4:
        pn = Dp @ V(0, 0, 1)
    pn.normalize()
    a = math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1))
    K = H + (dn * math.cos(a) + pn * math.sin(a)) * L1
    F = H + dn * d
    rest_u = (BH[low] - BH[up]).normalized()
    rest_l = (BH[paw] - BH[low]).normalized()
    Du = rest_u.rotation_difference((K - H).normalized())
    Dl = (Du @ rest_l).rotation_difference((F - K).normalized()) @ Du
    set_rot(up, Dp.inverted() @ Du)
    set_rot(low, Du.inverted() @ Dl)
    set_rot(paw, Dl.inverted() @ paw_q)


ORDER = ['root', 'body', 'spine', 'neck', 'head', 'jaw', 'ear_L', 'ear_R', 'tail1', 'tail2', 'tail3', 'coat']


def apply_pose(P):
    D = {}
    for nm in ORDER:
        e = P.get(nm, (0, 0, 0))
        set_rot(nm, q_of(e))
    set_loc('root', P.get('root_loc', (0, 0, 0)))
    set_loc('body', P.get('body_loc', (0, 0, 0)))
    set_loc('coat', P.get('coat_loc', (0, 0, 0)))
    # coat_tuck < 1 pulls the lock ends in towards the body's long axis (bone y runs up the armature z, bone z across it)
    k = P.get('coat_tuck', 1.0)
    PB['coat'].scale = (1.0, k, k)
    bpy.context.view_layer.update()
    for L in LEGS:
        spec = P.get('foot_' + L)
        pq = q_of(P.get('pawrot_' + L, (0, 0, 0)))
        if spec is None:
            solve_leg(L, (0, 0, 0), pq, 'local')
        else:
            mode, tgt = spec
            solve_leg(L, tgt, pq, mode)
    bpy.context.view_layer.update()


KEYED = [n for n in [b[0] for b in BONES] if n != 'mouth']


def key_all(f):
    for nm in KEYED:
        PB[nm].keyframe_insert('rotation_quaternion', frame=f)
    PB['root'].keyframe_insert('location', frame=f)
    PB['body'].keyframe_insert('location', frame=f)
    PB['coat'].keyframe_insert('location', frame=f)
    PB['coat'].keyframe_insert('scale', frame=f)


CLIPS = []
CUR = [""]


def make_clip(name, seconds, fn, loop=False):
    """fn(t, u) -> pose; t seconds, u = t / seconds. Keys every frame from 0 to the last."""
    act = bpy.data.actions.new(name)
    CUR[0] = name
    act.use_fake_user = True
    arm.animation_data_create()
    arm.animation_data.action = act
    n = round(seconds * FPS)
    for fr in range(n + 1):
        t = fr / FPS
        apply_pose(fn(t if not (loop and fr == n) else 0.0, t / seconds))
        key_all(fr)
    # linear between the per-frame keys
    try:
        curves = act.fcurves
    except AttributeError:
        curves = [fc for l in act.layers for s in l.strips for cb in s.channelbags for fc in cb.fcurves]
    for fc in curves:
        for kp in fc.keyframe_points:
            kp.interpolation = 'LINEAR'
    tr = arm.animation_data.nla_tracks.new()
    tr.name = name
    st = tr.strips.new(name, 0, act)
    st.name = name
    tr.mute = True
    arm.animation_data.action = None
    CLIPS.append((name, seconds, n))
    for pb in PB:
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)
        pb.scale = (1, 1, 1)


def ease(x):
    x = clamp(x)
    return x * x * (3 - 2 * x)


def env(t, a, b, c, d):
    """0 before a, eases to 1 by b, holds, eases back to 0 from c to d."""
    if t <= a or t >= d:
        return 0.0
    if t < b:
        return ease((t - a) / (b - a))
    if t <= c:
        return 1.0
    return 1 - ease((t - c) / (d - c))


def S(x):
    return math.sin(2 * math.pi * x)


def C(x):
    return math.cos(2 * math.pi * x)


def wv(a, b, k):
    return tuple(lerp(x, y, k) for x, y in zip(a, b))


def add(*vs):
    return tuple(sum(c) for c in zip(*vs))


def sc(v, k):
    return tuple(c * k for c in v)


def foot_world(L, dx=0, dy=0, dz=0):
    r = REST_FOOT[L]
    return ('world', (r.x + dx, r.y + dy, r.z + dz))


# --------------------------------------------------------------------------------------------- gait helper

def gait(u, phase, duty, stride, lift):
    """Foot offset (dx, dz) for a cycle position u in 0..1: stance slides back from +stride/2 to -stride/2, swing
    arcs forward. Also returns paw pitch (deg)."""
    x = (u + phase) % 1.0
    if x < duty:
        k = x / duty
        return stride * (0.5 - k), 0.0, 0.0
    k = (x - duty) / (1 - duty)
    e = ease(k)
    return stride * (-0.5 + e), lift * math.sin(math.pi * k), 35 * math.sin(math.pi * k) * (1 - k * 0.6)


# ------------------------------------------------------------------------------------------------ the clips

def idle(t, u):
    b = S(u)                        # one breath per loop
    look = S(u * 1 + 0.15)
    flick = env(u, 0.62, 0.66, 0.68, 0.74)
    return {
        'body_loc': (0, 0, 0.18 * b),
        'body': (0, -0.6 * b, 0),
        'spine': (0, -1.2 * b, 0),
        'neck': (0, 1.5 * b, 4 * look),
        'head': (2 * look, 2 * S(u * 2 + 0.3), 5 * look),
        'jaw': (0, 2 + 2 * max(0, b), 0),
        'ear_L': (-10 * flick, 0, 6 * flick),
        'ear_R': (3 * b, 0, 0),
        'tail1': (0, 3 * b, 9 * S(u + 0.25)),
        'tail2': (0, 3 * b, 10 * S(u + 0.1)),
        'tail3': (0, 4, 14 * S(u)),
    }


WALK_T = 18 / FPS
WALK_DUTY = 0.5
# ground covered during stance at BOSS_SPEED 23 px/s, so the planted feet do not slide (design units, hence / GS)
WALK_STRIDE = 23 * WALK_T * WALK_DUTY / GS
PHASE = {'BL': 0.0, 'FL': 0.25, 'BR': 0.5, 'FR': 0.75}


def walk(t, u):
    P = {}
    for L in LEGS:
        dx, dz, pp = gait(u, -PHASE[L], WALK_DUTY, WALK_STRIDE, 1.9)
        P['foot_' + L] = foot_world(L, dx, 0, dz)
        P['pawrot_' + L] = (0, pp, 0)
    bob = C(u * 2)
    P.update({
        'body_loc': (0, 0, 0.15 * bob - 0.8),
        'body': (2.2 * S(u + 0.1), 0.8 * bob, 2.5 * S(u)),
        'spine': (-2.6 * S(u + 0.35), -0.8 * bob, -2.5 * S(u + 0.1)),
        'neck': (0, 2.5 * S(u * 2 + 0.25), 3.5 * S(u + 0.2)),
        'head': (2 * S(u + 0.3), -3 * S(u * 2 + 0.1), 3 * S(u + 0.4)),
        'jaw': (0, 3, 0),
        'coat_loc': (0, 0, -0.25 * C(u * 2 - 0.12)),   # the shag bounces a little behind the step
        'ear_L': (8 * S(u * 2 + 0.2), 0, 0), 'ear_R': (-8 * S(u * 2 + 0.2), 0, 0),
        'tail1': (0, -4, 12 * S(u + 0.05)), 'tail2': (0, 2, 14 * S(u - 0.08)), 'tail3': (0, 4, 18 * S(u - 0.2)),
    })
    return P


RUN_T = 18 / FPS
RUN_STRIDE = 23 * 1.1 * RUN_T * 0.45 / GS   # the evade runs home at 1.1 x BOSS_SPEED
RPHASE = {'BL': 0.0, 'BR': 0.1, 'FL': 0.5, 'FR': 0.6}


def evade_run(t, u):
    """The sulky gallop home when it EVADEs: rocking, ears flapping, tail streaming."""
    P = {}
    for L in LEGS:
        dx, dz, pp = gait(u, -RPHASE[L], 0.45, RUN_STRIDE * 1.0, 3.0)
        P['foot_' + L] = foot_world(L, dx, 0, dz)
        P['pawrot_' + L] = (0, pp * 1.2, 0)
    rock = S(u + 0.15)
    P.update({
        'body_loc': (0, 0, -0.5 + 0.6 * C(u + 0.3)),
        'body': (0, 7 * rock, 0),
        'spine': (0, -5 * S(u + 0.3), 0),
        'neck': (0, -4 * S(u + 0.4), 0),
        'head': (4 * S(u * 2), 6 * S(u + 0.5) - 4, 0),
        'jaw': (0, 14 + 6 * S(u * 2), 0),
        'ear_L': (-30 + 25 * S(u * 2 + 0.3), 0, 0), 'ear_R': (30 - 25 * S(u * 2 + 0.3), 0, 0),
        'tail1': (0, -14, 6 * S(u * 2)), 'tail2': (0, -8, 10 * S(u * 2 - 0.1)), 'tail3': (0, -6, 16 * S(u * 2 - 0.2)),
    })
    return P


# Swipe: ABIL.swipe wind 0.22, dur 0.14. The right paw rears back and out, then rakes across the front; at 0.22 s it
# is crossing straight ahead (the middle of the 2.0 rad arc), and has swept through by 0.36 s.
SW_WIND, SW_DUR = 0.22, 0.14


def swipe(t, u):
    wind = ease(t / SW_WIND) if t < SW_WIND else 1.0
    k = clamp((t - (SW_WIND - 0.1)) / 0.2)   # the rake: 0.12 -> 0.32, crossing dead ahead at 0.22
    strike = ease(k)
    back = 1 - ease(clamp((t - 0.36) / 0.14))                    # recover by 0.5
    # paw path, relative to the rest right-front foot: up & out to the right, then across the front to the left
    p_wind = V(-1.0, -5.5, 9.0)
    p_mid = V(6.5, 3.0, 3.0)     # straight ahead of the face at the hit time
    p_end = V(4.0, 10.0, 2.5)
    if k <= 0:
        off = p_wind * wind
    elif strike < 0.5:
        off = p_wind.lerp(p_mid, strike / 0.5)
    else:
        off = p_mid.lerp(p_end, (strike - 0.5) / 0.5)
    off = off * back
    lean = (wind - strike * 1.6) * back
    P = {
        'body_loc': (0.6 * strike * back, 0.5 * lean, -0.3 * wind * back),
        'body': (-5 * lean, -2 * wind * back, 0),
        'spine': (-6 * lean, -4 * wind * back + 3 * strike * back, 16 * lean),
        'neck': (0, 4 * strike * back, 10 * lean),
        'head': (6 * lean, -6 * wind * back + 8 * strike * back, 12 * lean),
        'jaw': (0, 18 * wind * back, 0),
        'ear_L': (-20 * wind * back, 0, 0), 'ear_R': (20 * wind * back, 0, 0),
        'tail1': (0, -8 * wind * back, -14 * lean), 'tail2': (0, 0, -10 * lean), 'tail3': (0, 0, -14 * lean),
        'foot_FR': ('local', tuple(off)),
        'pawrot_FR': (0, 50 * wind * back - 30 * strike * back, 0),
        'foot_FL': foot_world('FL', 0.6 * strike * back, -0.6 * lean, 0),
    }
    return P


# Stomp: ABIL.stomp wind 0.85, dur 0.2. Rears up on the hind legs, hangs, and slams the forepaws down at 0.85 s.
ST_WIND, ST_DUR = 0.85, 0.2


def stomp(t, u):
    rise = ease(t / 0.55)
    hang = 0.06 * S(t * 6) if 0.55 < t < 0.72 else 0
    fall = ease(clamp((t - 0.72) / (ST_WIND - 0.72)))
    imp = env(t, ST_WIND - 0.02, ST_WIND + 0.03, ST_WIND + 0.08, ST_WIND + ST_DUR + 0.2)
    rear = rise * (1 - fall)
    P = {
        'body_loc': (-1.2 * rear, 0, 1.0 * rear - 1.3 * imp),
        'body': (0, -38 * rear - 30 * hang * rear + 5 * imp, 0),
        'spine': (0, -6 * rear + 3 * imp, 0),
        'neck': (0, 10 * rear - 6 * imp, 0),
        'head': (0, 16 * rear * (1 - 0.3 * hang) + 14 * imp, 0),
        'jaw': (0, 30 * rear + 10 * imp, 0),
        'ear_L': (-35 * rear + 30 * imp, 0, 0), 'ear_R': (35 * rear - 30 * imp, 0, 0),
        'tail1': (0, 18 * rear - 20 * imp, 0), 'tail2': (0, 10 * rear - 10 * imp, 0), 'tail3': (0, -10 * imp, 0),
        'foot_BL': foot_world('BL', 0, 0, 0), 'foot_BR': foot_world('BR', 0, 0, 0),
        'pawrot_BL': (0, 0, 0), 'pawrot_BR': (0, 0, 0),
    }
    if t < ST_WIND:
        # forepaws tucked up in the air, held relative to the chest
        tuck = rise
        for L in ('FL', 'FR'):
            P['foot_' + L] = ('local', (1.5 * tuck * (1 - fall), 0, 3.2 * tuck * (1 - fall)))
            P['pawrot_' + L] = (0, 60 * tuck * (1 - fall), 0)
    else:
        for L in ('FL', 'FR'):
            P['foot_' + L] = foot_world(L, 0.8, 0.4 * (1 if L == 'FL' else -1), 0)
            P['pawrot_' + L] = (0, 0, 0)
    return P


# Fire breath: ABIL.breath wind 0.45, dur 1.7 (fire 0.45 -> 2.15). A deep breath in (chest up, head back), then the
# head thrusts forward with the jaw wide and holds, swaying a touch, until 2.15; closes by 2.4.
BR_WIND, BR_DUR = 0.45, 1.7


def breath(t, u):
    inhale = ease(t / BR_WIND) if t < BR_WIND else 0.0
    fire = env(t, BR_WIND - 0.06, BR_WIND + 0.05, BR_WIND + BR_DUR - 0.05, BR_WIND + BR_DUR + 0.25)
    sway = math.sin((t - BR_WIND) * 5.0) * fire
    flutter = math.sin(t * 40) * fire
    P = {
        'body_loc': (-0.8 * inhale + 0.8 * fire, 0, -0.7 * inhale - 0.3 * fire),
        'body': (0, -2 * inhale + 2 * fire, 0),
        'spine': (0, -8 * inhale + 3 * fire, 3 * sway),
        'neck': (0, -12 * inhale - 2 * fire, 5 * sway),
        'head': (0, -14 * inhale - 12 * fire, 4 * sway),
        'jaw': (0, -4 * inhale + 42 * fire + 3 * flutter, 0),
        'ear_L': (-30 * fire - 10 * inhale, 0, 0), 'ear_R': (30 * fire + 10 * inhale, 0, 0),
        'tail1': (0, -16 * fire, 4 * sway), 'tail2': (0, -6 * fire, 8 * sway), 'tail3': (0, 0, 10 * sway),
    }
    for L in LEGS:
        P['foot_' + L] = foot_world(L)
    return P


# Roar: ABIL.roar wind 0.35, dur 0.45 (roar 0.35 -> 0.8). Gathers low, then throws the head up with the jaw wide and
# shakes it; settles by 1.0.
RO_WIND, RO_DUR = 0.35, 0.45


def roar(t, u):
    gather = ease(t / RO_WIND) if t < RO_WIND else 0.0
    out = env(t, RO_WIND - 0.05, RO_WIND + 0.04, RO_WIND + RO_DUR - 0.05, 1.0)
    shake = math.sin((t - RO_WIND) * 38) * env(t, RO_WIND, RO_WIND + 0.08, RO_WIND + RO_DUR - 0.1, RO_WIND + RO_DUR)
    P = {
        'body_loc': (-0.6 * gather + 0.6 * out, 0, -0.8 * gather - 0.5 * out),
        'body': (0, 3 * gather - 3 * out, 0),
        'spine': (0, 5 * gather - 4 * out, 0),
        'neck': (0, 12 * gather - 18 * out, 0),
        'head': (5 * shake, 14 * gather - 32 * out, 6 * shake),
        'jaw': (0, 6 * gather + 48 * out, 0),
        'ear_L': (25 * gather - 40 * out, 0, 0), 'ear_R': (-25 * gather + 40 * out, 0, 0),
        'tail1': (0, -30 * out, 0), 'tail2': (0, -12 * out, 6 * shake), 'tail3': (0, -6 * out, 12 * shake),
    }
    for L in LEGS:
        P['foot_' + L] = foot_world(L)
    return P


# Shake: ABIL.shake wind 0, dur 0.3. A wet-dog shimmy to throw the rider off the fur; starts and ends at rest.
SH_DUR = 0.3


def shake(t, u):
    a = math.sin(u * 2 * math.pi * 3) * math.sin(math.pi * u)
    b = math.sin(u * 2 * math.pi * 3 - 1.0) * math.sin(math.pi * u)
    P = {
        'body_loc': (0, 0, 0.5 * math.sin(math.pi * u)),
        'body': (12 * a, 0, 3 * b),
        'spine': (-8 * b, 0, -4 * a),
        'neck': (-6 * a, 0, 10 * b),
        'head': (-10 * b, 0, 12 * a),
        'jaw': (0, 10 * math.sin(math.pi * u), 0),
        'ear_L': (-35 * a, 0, 0), 'ear_R': (-35 * a, 0, 0),
        'tail1': (0, 0, 25 * b), 'tail2': (0, 0, 25 * a), 'tail3': (0, 0, 30 * b),
        'coat': (-9 * b, 0, 0),   # the shag swishes a beat behind the body
    }
    for L in LEGS:
        P['foot_' + L] = foot_world(L)
    return P


def hit(t, u):
    k = env(t, 0.0, 0.05, 0.08, 0.35)
    P = {
        'body_loc': (-0.7 * k, 0, 0.15 * k),
        'body': (0, -3 * k, 0),
        'spine': (0, -4 * k, 0),
        'neck': (0, -8 * k, 0),
        'head': (4 * k, -10 * k, 0),
        'jaw': (0, 10 * k, 0),
        'ear_L': (25 * k, 0, 0), 'ear_R': (-25 * k, 0, 0),
        'tail1': (0, -15 * k, 0), 'tail2': (0, -8 * k, 0),
    }
    for L in LEGS:
        P['foot_' + L] = foot_world(L)
    return P


# Death: staggers back, sags onto its haunches, then flops over on its right side, legs out stiff, one hind leg
# giving a last twitch. Ends held on the ground.
def death(t, u):
    stag = env(t, 0.0, 0.25, 0.4, 0.6)
    sag = ease(clamp((t - 0.3) / 0.5))
    flop = ease(clamp((t - 0.75) / 0.45)) ** 1.3
    bounce = env(t, 1.15, 1.22, 1.24, 1.4) * 0.6
    twitch = env(t, 1.5, 1.56, 1.6, 1.75)
    P = {
        'root': (82 * flop, 0, 0),
        'root_loc': (0, -1.0 * flop, 4.6 * flop + bounce),
        'body_loc': (-0.8 * stag, 0, -1.6 * sag * (1 - flop)),
        'body': (0, -8 * sag * (1 - flop) - 5 * stag, 0),
        'spine': (0, 4 * sag, 0),
        'neck': (0, 12 * sag + 6 * flop - 10 * stag, -8 * flop),
        'head': (-10 * flop, 10 * sag - 12 * stag, -14 * flop),
        'jaw': (0, 10 * stag + 22 * flop, 0),
        'ear_L': (-30 * flop, 0, 0), 'ear_R': (40 * flop, 0, 0),
        'tail1': (0, 25 * sag, -30 * flop), 'tail2': (0, 15 * sag, -20 * flop), 'tail3': (0, 10 * sag, 0),
        # the coat goes limp: the lock ends fall towards the ground (the boss's right, -Y, once it lies on that side)
        # and in against the body, so the corpse is a soft furry heap with its legs sticking out, not a shingled dome
        'coat_loc': (0, -3.6 * flop - 0.4 * bounce, -1.8 * flop),
        'coat_tuck': 1 - 0.36 * flop,
    }
    if t < 0.75:
        for L in LEGS:
            P['foot_' + L] = foot_world(L, -0.8 * stag if L[0] == 'F' else 1.2 * sag, 0, 0)
    else:
        # legs stick out stiffly from the body as it goes over
        for L in LEGS:
            side = 1 if L[1] == 'L' else -1
            out = flop * (2.3 if side > 0 else 0.6)
            fx = 1.4 if L[0] == 'F' else -1.4
            tw = twitch * 2.2 if L == 'BL' else 0
            P['foot_' + L] = ('local', (fx * flop + tw * 0.4, side * out, (2.0 if side > 0 else 1.4) * flop + tw))
            P['pawrot_' + L] = (0, -25 * flop, 0)
    return P


make_clip('idle', 2.4, idle, loop=True)
make_clip('walk', WALK_T, walk, loop=True)
make_clip('swipe', 0.5, swipe)
make_clip('stomp', 1.3, stomp)
make_clip('breath', 2.4, breath)
make_clip('roar', 1.0, roar)
make_clip('shake', SH_DUR, shake, loop=True)
make_clip('hit', 0.35, hit)
make_clip('evade_run', RUN_T, evade_run, loop=True)
make_clip('death', 1.8, death)
for c in CLIPS:
    print('clip', c)

# ------------------------------------------------------------------------------------------------ export

for tr in arm.animation_data.nla_tracks:
    tr.mute = False
bpy.ops.object.select_all(action='DESELECT')
arm.select_set(True)
mesh.select_set(True)
bpy.context.view_layer.objects.active = arm
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT, export_format='GLB', use_selection=True,
    export_yup=True, export_apply=False, export_materials='EXPORT',
    export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_normals=True, export_texcoords=False,
    export_animations=True, export_skins=True, export_animation_mode='ACTIONS', export_force_sampling=True,
    export_frame_step=1, export_optimize_animation_size=True, export_anim_single_armature=True,
    export_reset_pose_bones=True, export_morph=False, export_extras=False)
print('wrote', OUT, os.path.getsize(OUT))
if BLEND:
    bpy.ops.wm.save_as_mainfile(filepath=BLEND)
