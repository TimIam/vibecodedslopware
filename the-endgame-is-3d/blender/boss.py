# The boss of The Endgame is 3D: a big shaggy forest beast, rigged, animated and MODULAR. Every look option of the 2D
# game (LOOKS in the-endgame-is-me/js/world.js) is its own skinned mesh on the one shared armature, named
# <slot>_<index>_<name> (head_0_snout, horns_1_ram, back_2_shell ...), plus `core`. Exported to
# the-endgame-is-3d/assets/boss.glb; assets/README-boss.md (written by this script) lists every mesh, bone and clip.
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender/boss.py [-- --out <path.glb>] [--blend <path.blend>] [--no-readme]
#       [--no-plugins] [--modules heads,legs]
#
# The default look (snout, bull horns, bare neck, shag, tuft, claws, four legs) is built here and in
# boss_parts/default_parts.py; every other option comes from a module in boss_parts/ (see boss_parts/__init__.py and
# docs/boss-rig.md for the builder API, the attachment frames and the size envelopes).
#
# Everything is built from code (no hand edits): a metaball body cut into core / head / legs along shared edges (so
# the default look has no seams), swept horns and tail, stylised fur locks (tapered tubes, not hair particles) in
# layers, an armature (ten legs, wings, a mouth bone per head) and clips whose hit frames sit on the wind times of the
# 2D game's ABIL table.
#
# Axes: 1 Blender metre = 1 world px, +X forward (the face direction), +Y the boss's left, +Z up, origin on the ground
# under the middle of the body.

import sys
sys.dont_write_bytecode = True
import bpy  # noqa: E402
import bmesh  # noqa: E402
import json  # noqa: E402
import math  # noqa: E402
import os  # noqa: E402
import random  # noqa: E402
import re  # noqa: E402
import struct  # noqa: E402
import traceback  # noqa: E402
import types  # noqa: E402
from mathutils import Vector, Matrix, Quaternion, Euler  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common import hex_rgb  # noqa: E402
import boss_parts  # noqa: E402
import eyecap  # noqa: E402

ROOT = os.path.dirname(HERE)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def arg(name, default=None):
    return ARGS[ARGS.index(name) + 1] if name in ARGS else default


OUT = arg('--out', os.path.join(ROOT, 'assets', 'boss.glb'))
BLEND = arg('--blend')
DEFAULT_OUT = os.path.normcase(os.path.abspath(OUT)) == os.path.normcase(os.path.join(ROOT, 'assets', 'boss.glb'))
README = None if '--no-readme' in ARGS else (os.path.join(ROOT, 'assets', 'README-boss.md') if DEFAULT_OUT
                                               else os.path.splitext(OUT)[0] + '.README.md')
MODULES = arg('--modules')      # only these plug-in modules (comma separated); default all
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
    return Vector(a[0]) if len(a) == 1 else Vector(a)


def clamp(v, a=0.0, b=1.0):
    return max(a, min(b, v))


def smooth01(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


# ------------------------------------------------------------------------------------------------ materials
# Principled Base Color is a plain value (exported as baseColorFactor); shading and hue variation ride in the "Color"
# attribute (COLOR_0), which three.js multiplies in. The engine tints `fur` (and `fur_spot`, the cow patches) to the
# picked coat. Material names are roles: plug-ins get or make them with mat(name, hex, rough).

MATS = {}       # name -> index in MAT_LIST
MAT_LIST = []

# The coat: one fur base colour (the light tips) times COLOR_0. Locks run from a dark root through the mid coat to the
# warm light tip, so the toon steps break each lock into painted bands. All three in linear, as ratios of the tip.
FUR_TIP, FUR_MID, FUR_ROOT = '#d29a66', '#a8714a', '#5a3a22'
_tip = hex_rgb(FUR_TIP)
C_MID = tuple(hex_rgb(FUR_MID)[i] / _tip[i] for i in range(3))
C_ROOT = tuple(hex_rgb(FUR_ROOT)[i] / _tip[i] for i in range(3))


def mat(name, hexcol=None, rough=0.85):
    """Get the role material `name`, or make it (hexcol needed then). Returns the material."""
    if name in MATS:
        return MAT_LIST[MATS[name]]
    assert hexcol, 'new material %r needs a colour' % name
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = hex_rgb(hexcol)
    b.inputs['Roughness'].default_value = rough
    m.diffuse_color = hex_rgb(hexcol)
    m['base_hex'] = hexcol
    MATS[name] = len(MAT_LIST)
    MAT_LIST.append(m)
    return m


mat('fur', FUR_TIP)        # the light end of the coat (the warm lock tips); Color darkens roots, back and socks
mat('fur_spot', FUR_TIP)   # the same coat on the faces a cow's patches cover (the engine recolours it for Cow Skin)
mat('skin', '#d8b088')     # the pale muzzle patch (COLOR_0 shades it from ~#c9a27a where it meets the head)
mat('nose', '#3a2620', 0.4)
mat('horn', '#efe0bc', 0.6)
mat('claw', '#e9dcc0', 0.6)
mat('eye', '#ffcf3a', 0.3)      # the amber iris
mat('sclera', '#f6ecd2', 0.3)   # the cream eye white round it
mat('pupil', '#1d1410', 0.3)
mat('glint', '#ffffff', 0.2)
mat('mouth', '#b4443a', 0.6)
mat('moss', '#7fa04a')
mat('leaf', '#a7c957')

# ------------------------------------------------------------------------------------------------ armature
# (name, head, tail, parent) in design units. L = +Y = the boss's left. The armature object itself is made after the
# geometry (the heads report where their mouth bones go).

def mirror(p):
    return (p[0], -p[1], p[2])


# the head (and all on it) is drawn a size up, for charm and to read from above: HS about the top of the neck
HS, HPIV = 1.18, Vector((9.6, 0, 11.4))
# "Long neck" (neck_3): the engine moves the `head` bone to where `head_long` sits: this far ahead and up
LONG = Vector((4.2, 0, 2.6))
MOUTH0 = (17.6, 0, 9.0)      # the default snout's mouth tip (before the head scale, like all head geometry)

BONES = [
    ('root', (0, 0, 0), (0, 0, 3), None),
    ('body', (-6, 0, 10), (1, 0, 10.5), 'root'),
    ('spine', (1, 0, 10.5), (7, 0, 11.5), 'body'),
    ('neck', (7, 0, 11.5), (9.6, 0, 11.4), 'spine'),
    ('head', (9.6, 0, 11.4), (16.5, 0, 10.6), 'neck'),
    ('jaw', (10.8, 0, 9.2), (16.6, 0, 8.4), 'head'),
    ('mouth', MOUTH0, (MOUTH0[0] + 2, 0, MOUTH0[2]), 'head'),
    ('ear_L', (9.6, 3.0, 12.7), (9.4, 5.6, 11.6), 'head'),
    ('tail1', (-10.2, 0, 11), (-13.0, 0, 12.2), 'body'),
    # the coat: the outer ends of the fur locks ride it partly. It rests still in every clip but death (where it lets the
    # locks drape onto the body instead of standing out stiff), shake (a swish) and a few of the new clips
    ('coat', (-1.5, 0, 9.8), (-1.5, 0, 13.0), 'body'),
    ('tail2', (-13.0, 0, 12.2), (-15.6, 0, 12.0), 'tail1'),
    ('tail3', (-15.6, 0, 12.0), (-17.2, 0, 10.8), 'tail2'),
    ('leg_FL_up', (5.0, 4.7, 8.6), (3.4, 4.9, 4.8), 'spine'),
    ('leg_FL_low', (3.4, 4.9, 4.8), (5.2, 5.0, 1.5), 'leg_FL_up'),
    ('paw_FL', (5.2, 5.0, 1.5), (7.4, 5.0, 1.0), 'leg_FL_low'),
    ('leg_BL_up', (-6.4, 4.6, 8.6), (-4.6, 4.8, 4.9), 'body'),
    ('leg_BL_low', (-4.6, 4.8, 4.9), (-6.3, 4.8, 1.5), 'leg_BL_up'),
    ('paw_BL', (-6.3, 4.8, 1.5), (-4.3, 4.8, 1.0), 'leg_BL_low'),
    # wings (back_4_batwings): hinged on top of the shoulders, resting half open: out, a little back and up
    ('wing_L', (1.5, 2.6, 13.2), (-1.5, 9.5, 16.0), 'spine'),
    # the slug's foot (legs_3_none): its front third reaches ahead and draws back in the walk
    ('slug', (-2.0, 0, 3.0), (4.0, 0, 3.0), 'body'),
]
# The extra leg pairs: M is the middle pair of the six-legged look, N and O the inner pairs of the eight-legged one.
# They are splayed like a beetle's: the knee out past the fur skirt, the foot wider than the F and B paws.
MID_HIP_X = {'M': -0.7, 'N': 1.3, 'O': -2.6}
LEG_PARENT = {'F': 'spine', 'N': 'spine', 'M': 'body', 'O': 'body', 'B': 'body'}
for k_, hx_ in MID_HIP_X.items():
    BONES += [
        ('leg_%sL_up' % k_, (hx_, 4.8, 8.4), (hx_, 8.4, 7.2), LEG_PARENT[k_]),
        ('leg_%sL_low' % k_, (hx_, 8.4, 7.2), (hx_ + 0.2, 8.6, 1.5), 'leg_%sL_up' % k_),
        ('paw_%sL' % k_, (hx_ + 0.2, 8.6, 1.5), (hx_ + 2.2, 8.6, 1.0), 'leg_%sL_low' % k_),
    ]
_SIDE = re.compile(r'_([FBMNO])L(_|$)')


def other_side(nm):
    if nm is None:
        return None
    if nm.endswith('_L'):
        return nm[:-2] + '_R'
    return _SIDE.sub(lambda m: '_%sR%s' % (m.group(1), m.group(2)), nm)


for nm, h, t, p in list(BONES):
    if other_side(nm) != nm:
        BONES.append((other_side(nm), mirror(h), mirror(t), other_side(p)))
NON_DEFORM = {'root', 'mouth'}
HEADY = {'head', 'jaw', 'mouth', 'ear_L', 'ear_R'}      # bones scaled by HS about HPIV (mouth_<i> join them later)


def hp(p):
    return HPIV + (Vector(p) - HPIV) * HS


DEFORM = [b[0] for b in BONES if b[0] not in NON_DEFORM]
PARENT = {b[0]: b[3] for b in BONES}
PAIRS = ['F', 'N', 'M', 'O', 'B']                          # front to back
LEGS4 = ['FL', 'FR', 'BL', 'BR']                           # the default look's legs
LEGS = [p + s for p in ('F', 'B', 'M', 'N', 'O') for s in 'LR']   # all ten; every clip solves them all
SIDE = {L: (1 if L[1] == 'L' else -1) for L in LEGS}
FRONTNESS = {'F': 1.0, 'N': 0.66, 'M': 0.5, 'O': 0.33, 'B': 0.0}

# ------------------------------------------------------------------------------------------------ geometry builder
# Every part goes into the bmesh of the slot that is open (begin(name) ... end()); each slot becomes one skinned mesh
# object named after it. Weights are dicts bone -> w.

GROUP = {n: i for i, n in enumerate(DEFORM)}
HEAD_GROUPS = ('head', 'jaw', 'ear_L', 'ear_R')


class Slot:
    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.dl = self.bm.verts.layers.deform.verify()
        self.cl = self.bm.verts.layers.float_color.new('Color')
        self.nrm = {}      # bmesh vert -> the normal it is exported with (custom normals)
        self.props = {}    # custom properties of the object (glTF extras)
        self.source = 'boss.py'


SLOTS = {}
CUR = [None]


def begin(name, source='boss.py', **props):
    s = SLOTS.get(name)
    if s is None:
        s = SLOTS[name] = Slot(name)
    s.source = source
    s.props.update(props)
    CUR[0] = s
    return s


def end():
    CUR[0] = None


def drop(name):
    s = SLOTS.pop(name, None)
    if s:
        s.bm.free()
    if CUR[0] is s:
        CUR[0] = None


def norm_w(w, keep=4):
    items = sorted(((k, v) for k, v in w.items() if v > 1e-4), key=lambda kv: -kv[1])[:keep]
    s = sum(v for _, v in items) or 1.0
    return {k: v / s for k, v in items}


# Cow Skin: patches in boss space, like the 2D game's (a grid of cells, 70% of them hold one blob). A coat face whose
# middle falls in a blob gets `fur_spot` instead of `fur`. Same colour by default, so nothing shows until the engine
# recolours one of the two.
SPOT_CELL = 7.5
_spot_cache = {}


def _spot_cell(ix, iy, iz):
    key = (ix, iy, iz)
    if key not in _spot_cache:
        r = random.Random(ix * 73856093 ^ iy * 19349663 ^ iz * 83492791)
        if r.random() < 0.7:
            c = Vector(((ix + r.uniform(0.2, 0.8)) * SPOT_CELL, (iy + r.uniform(0.2, 0.8)) * SPOT_CELL,
                        (iz + r.uniform(0.2, 0.8)) * SPOT_CELL))
            _spot_cache[key] = (c, r.uniform(2.3, 3.9), r.uniform(0, 6.28))
        else:
            _spot_cache[key] = None
    return _spot_cache[key]


def spot(p):
    """Is design point p inside a cow patch?"""
    ix, iy, iz = math.floor(p.x / SPOT_CELL), math.floor(p.y / SPOT_CELL), math.floor(p.z / SPOT_CELL)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                s = _spot_cell(ix + dx, iy + dy, iz + dz)
                if s:
                    d = p - s[0]
                    wob = 1 + 0.16 * math.sin(math.atan2(d.y, d.x) * 3 + s[2]) + 0.1 * math.sin(d.z * 1.3 + s[2])
                    if Vector((d.x, d.y, d.z * 1.1)).length < s[1] * wob:
                        return True
    return False


def add_part(verts, faces, mat_name, weight, color=1.0, normals=None, fix_winding=True, spots=True, long=False):
    """Adds one piece to the open slot.
    verts: list of Vector (design units); faces: index tuples; mat_name: a role material (see mat());
    weight: a dict bone -> w for the whole piece, a list of dicts (one per vertex), or fn(co) -> dict (at most 4
    influences are kept); color: a float / (r, g, b) or fn(i, co) -> the same: the COLOR_0 shade multiplier (on `fur` a
    plain float is relative to the mid coat); normals: optional list of custom normals (None entries = computed);
    spots=False keeps a fur piece out of the cow patches; long=True: the coordinates are given in the Long-neck pose
    (head moved by LONG) and are moved back by each vertex's head weight. Returns the bmesh verts."""
    S = CUR[0]
    assert S is not None, 'add_part outside begin()/end()'
    bm, dl, cl = S.bm, S.dl, S.cl
    bv = []
    for i, co in enumerate(verts):
        co = Vector(co)
        w = weight[i] if isinstance(weight, list) else weight(co) if callable(weight) else weight
        w = norm_w(w)
        if not w:
            raise ValueError('a vertex at %s has no bone weight (weights under 1e-4 are dropped)' % (tuple(co),))
        if long:
            co = co - LONG * sum(w.get(g, 0.0) for g in HEAD_GROUPS)
        v = bm.verts.new(co)
        for k, x in w.items():
            v[dl][GROUP[k]] = x
        c = color(i, co) if callable(color) else color
        if not isinstance(c, (tuple, list)):
            # a plain shade on the coat is relative to the mid coat colour (the old fur base colour)
            c = tuple(c * k for k in C_MID) if mat_name == 'fur' else (c, c, c)
        v[cl] = (c[0], c[1], c[2], 1.0)
        bv.append(v)
    mi = MATS[mat_name]
    spot_mi = MATS['fur_spot'] if (mat_name == 'fur' and spots) else None
    made = []
    for f in faces:
        try:
            face = bm.faces.new([bv[i] for i in f])
        except ValueError:
            continue
        face.material_index = mi
        if spot_mi is not None and spot(face.calc_center_median()):
            face.material_index = spot_mi
        face.smooth = True
        made.append(face)
    # every part faces outwards (the tube sweeps wound inwards, which hid them from the engine's inverted-hull outline)
    if made and fix_winding:
        bmesh.ops.recalc_face_normals(bm, faces=made)
    if normals:
        for v, n in zip(bv, normals):
            if n is not None:
                S.nrm[v] = n
    return bv


def uv_sphere(center, semi, seg=10, rings=7, rot=None):
    """An ellipsoid; returns (verts, faces). rot: a Matrix (3x3) applied before translating."""
    vs, fs = [], []
    R = rot or Matrix.Identity(3)
    vs.append(R @ V(0, 0, -semi[2]) + Vector(center))
    for r in range(1, rings):
        th = math.pi * r / rings - math.pi / 2
        for s in range(seg):
            ph = 2 * math.pi * s / seg
            p = V(math.cos(th) * math.cos(ph) * semi[0], math.cos(th) * math.sin(ph) * semi[1], math.sin(th) * semi[2])
            vs.append(R @ p + Vector(center))
    vs.append(R @ V(0, 0, semi[2]) + Vector(center))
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
    points = [Vector(p) for p in points]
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
    P = [Vector(p) for p in pts]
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
    a, b = Vector(a), Vector(b)
    ab = b - a
    t = clamp((p - a).dot(ab) / ab.length_squared)
    return (p - (a + ab * t)).length, t


BH = {b[0]: Vector(b[1]) for b in BONES}
BT = {b[0]: Vector(b[2]) for b in BONES}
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
    for L in LEGS4:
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


def to_final(p, w=None):
    """Design point -> where it ends up in the GLB at rest (w: its weights, for the head scale)."""
    p = Vector(p)
    k = sum((w or {}).get(g, 0.0) for g in HEAD_GROUPS)
    return p.lerp(hp(p), k) * GS


# ------------------------------------------------------------------------------------------------ the body (metaballs)
# One fused surface (shoulders, belly, haunches, neck, head, snout, jowls, four legs and paws), decimated; then its
# faces are dealt out to `core`, `head_0_snout` and `legs_0_four`. The pieces share their edge vertices (same place,
# same normal, same weights), so the default look has no seam; the holes the head and legs leave in the core are
# capped, so the core is closed under any other head or legs.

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


def sock_shade(i, co):
    """The coat shade of the legs and belly: the mid coat, darkening to socks near the ground."""
    return body_col(i, co)


# the muzzle in skin, the rest in fur: split faces by where they are. The edge slants back under the eyes, so the bridge
# of the snout stays dark up to the brow and the pale patch wraps the lower snout and mouth. The patch has its own
# copies of the edge verts, so its COLOR_0 can fade from a darker tan (#c9a27a-ish) at the edge to the light front.
def muzzle_edge(co):
    return 12.7 + max(0.0, co.z - 9.8) * 1.6


def centroid(f):
    return sum((body_verts[i] for i in f), Vector()) / len(f)


NECK_CUT = 9.0     # the head is everything of the fused body ahead of this plane
LEG_CUT = 6.9      # the legs are what hangs below this height round the leg bones


def leg_of(c):
    if c.z > LEG_CUT or abs(c.y) < 1.5:
        return None
    for L in LEGS4:
        hip, knee, ankle = leg_axis(L)
        if (c.y > 0) != (hip.y > 0):
            continue
        d = min(seg_dist(c, hip, knee)[0], seg_dist(c, knee, ankle)[0], seg_dist(c, ankle, BT['paw_%s' % L])[0])
        if d < 3.2:
            return L
    return None


REGION = {'core': [], 'head': [], 'legs': []}
for f_ in body_faces:
    c_ = centroid(f_)
    REGION['legs' if leg_of(c_) else 'head' if c_.x > NECK_CUT else 'core'].append(f_)
print('body faces', {k: len(v) for k, v in REGION.items()})
CAPS = []     # what body_patch capped: (slot, centre, radius, n)


def body_patch(faces, cap=None, bulge=0.6, skin=True):
    """Adds faces of the fused body to the open slot (fur, and the pale muzzle where `skin`), then closes the holes
    along their open edge with a fan: cap(centre) -> bool picks which holes (default none), bulge pushes the fan's
    middle outwards."""
    sk = [f for f in faces if skin and centroid(f).x > muzzle_edge(centroid(f))]
    _sk = set(sk)
    fur = [f for f in faces if f not in _sk]
    for fs, m in ((fur, 'fur'), (sk, 'skin')):
        used = sorted({i for f in fs for i in f})
        if not used:
            continue
        idx = {i: k for k, i in enumerate(used)}
        col = body_col if m == 'fur' else (
            lambda i, co: lerp(0.74, 1.0, smooth01(muzzle_edge(co) - 0.2, muzzle_edge(co) + 2.4, co.x)))
        add_part([body_verts[i] for i in used], [tuple(idx[i] for i in f) for f in fs], m, body_w, col,
                 normals=[BODY_N[i] for i in used], fix_winding=False)
    if not cap:
        return
    directed = {}
    for f in faces:
        for k in range(len(f)):
            directed[(f[k], f[(k + 1) % len(f)])] = True
    open_e = [(a, b) for (a, b) in directed if (b, a) not in directed]
    par = {}

    def find(x):
        while par.setdefault(x, x) != x:
            par[x] = par[par[x]]
            x = par[x]
        return x
    for a, b in open_e:
        par[find(a)] = find(b)
    comps = {}
    for a, b in open_e:
        comps.setdefault(find(a), []).append((a, b))
    for edges in comps.values():
        ring = sorted({i for e in edges for i in e})
        c = sum((body_verts[i] for i in ring), Vector()) / len(ring)
        if not cap(c):
            continue
        n = Vector()
        for a, b in edges:
            n += (body_verts[a] - body_verts[b]).cross(c - body_verts[b])
        n.normalize()
        idx = {i: k for k, i in enumerate(ring)}
        vs = [body_verts[i] for i in ring] + [c + n * bulge]
        ns = [(BODY_N[i] * 0.6 + n).normalized() for i in ring] + [n]
        add_part(vs, [(idx[b], idx[a], len(ring)) for a, b in edges], 'fur', body_w, body_col, normals=ns,
                 fix_winding=False)
        r = sum((body_verts[i] - c).length for i in ring) / len(ring)
        CAPS.append((CUR[0].name, c, r, len(ring)))


# ------------------------------------------------------------------------------------------------ fur locks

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
          twist=0.0, root_k=1.0, coat=0.0, mat_name='fur', long=False):
    """A stylised fur lock: a round-ish tapered tube that swells, then narrows to a soft rounded tip, bending towards
    droop as it goes. dirn: its way along; nrm: the surface it lies on (its flatter side faces it); twist: degrees
    the cross-section is turned about dirn. big locks get more rings (a smoother bend and a rounder tip). coat: how
    much the outer end rides the `coat` bone (0..1). Triangles: sides * (2 * rings - 1), rings 4 (5 when big)."""
    root, dirn, droop = Vector(root), Vector(dirn).normalized(), Vector(droop)
    nrm = (Vector(nrm) if nrm is not None else V(0, 0, 1)).normalized()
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
    if mat_name == 'fur':
        col = lambda i, co: lock_col(tt[i], shade, root_k)   # noqa: E731
    else:
        col = lambda i, co: shade * lerp(0.72, 1.0, tt[i])   # noqa: E731
    add_part(vs, fs, mat_name, wts, col, normals=ns, long=long)


GRAV, BACK = V(0, 0, -1), V(-1, 0, 0)
MOSS_C = V(-1.5, 0.0, 0)        # the bald mossy saddle (x, y); z found by raycast
MOSS_R = 2.4


def tangent(n, want):
    t = want - n * want.dot(n)
    return t.normalized() if t.length > 1e-4 else want.normalized()


def cast(o, d):
    """Ray from o along d onto the fused default body (bare skin, no fur): (point, normal, face index, distance) or
    None."""
    hit = BVH.ray_cast(Vector(o), Vector(d).normalized(), 60)
    return hit if hit[0] is not None else None


# The shag, in layers that overlap like a painted coat rather than rows of shingles. Each layer scatters its locks with
# a minimum spacing (in x and in arc round the body), so there are no rows; every lock gets its own length, width,
# twist and yaw. Order: long hanging flank locks first, then the back, then short locks over the shoulders, and a
# heavy ruff round the front of the shoulders that frames the bare neck.
ZC = 9.0
ARC_R = 6.0     # metres of arc per radian of angle round the body, for spacing


def surface(x, a_deg):
    """The point of the bare torso at station x, a_deg round it from the top of the back (0 = the spine line, +90 =
    the left flank, -90 the right): (point, outward normal) or None."""
    ar = math.radians(a_deg)
    o = V(x, math.sin(ar) * 25, ZC + math.cos(ar) * 25)
    h = cast(o, V(o.x, 0, ZC) - o)
    return (h[0], h[1]) if h else None


def scatter(n_try, x0, x1, a0, a1, gap, rnd):
    pts = []
    for _ in range(n_try):
        x = rnd.uniform(x0, x1)
        a = rnd.uniform(a0, a1) * (1 if rnd.random() < 0.5 else -1)
        if all(math.hypot(x - px, (math.radians(a) - math.radians(pa)) * ARC_R) > gap for px, pa in pts):
            pts.append((x, a))
    return pts


LOCKS = {'flank': [], 'back': [], 'shoulder': [], 'ruff': []}     # the default coat, lock by lock (clump kwargs + 'at')


def lay(x, a_deg, kind, rnd):
    h = surface(x, a_deg)
    if not h:
        return
    p, n = h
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
    drop_ = -(d.z + cdir.z * curl)
    if drop_ > 0.05:
        L = min(L, max(2.6, (p.z - 2.4) / drop_))   # the tips curl in and down, hugging the coat
    LOCKS[kind].append(dict(
        at=p.copy(), angle=a_deg, root=p - n * 0.55 - d * 0.35, dirn=d, length=L, width=W, droop=cdir,
        wts=norm_w(torso_w(p), 3), shade=shade, curl=curl, nrm=n, thick=th, sides=5 if kind == 'flank' else 6,
        big=True, twist=rnd.uniform(-16, 16), root_k=root_k,
        coat={'flank': 0.85, 'back': 0.7, 'shoulder': 0.5, 'ruff': 0.3}[kind]))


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
print('locks', {k: len(v) for k, v in LOCKS.items()})


def shag(kind, keep=None, cheap=False):
    """Lays the default coat's locks of one layer ('flank', 'back', 'shoulder', 'ruff') into the open slot.
    keep(lock) -> bool filters them (lock['at'] is where it roots on the body, lock['angle'] its angle round it);
    cheap=True uses lighter locks (35 triangles instead of 54). Returns how many were laid."""
    n = 0
    for k in LOCKS[kind]:
        if keep and not keep(k):
            continue
        kw = {a: b for a, b in k.items() if a not in ('at', 'angle')}
        if cheap:
            kw.update(sides=5, big=False)
        clump(**kw)
        n += 1
    return n


MOSS_TOP = cast((MOSS_C.x, MOSS_C.y, 40), (0, 0, -1))[0]


def moss_saddle():
    """The bald mossy patch on the back with its two-leaf sprout (the rider's weak spot sits here)."""
    r_ = random.Random(7)
    for _ in range(18):
        r_.random()     # (the tail tuft used to draw these first; keeps the moss shades as they were)
    for (dx, dy, r, fl) in [(0, 0, 2.3, 0.5), (1.6, -1.2, 1.4, 0.55), (-1.5, 1.1, 1.3, 0.55), (-1.2, -1.5, 1.0, 0.6)]:
        hh = cast((MOSS_C.x + dx, MOSS_C.y + dy, 40), (0, 0, -1))
        p, n = hh[0], hh[1]
        rot = n.to_track_quat('Z', 'Y').to_matrix()
        vs, fs = uv_sphere((0, 0, 0), (r, r * 0.9, r * fl), 8, 4)
        vs = [rot @ q + p for q in vs]
        add_part(vs, fs, 'moss', norm_w(torso_w(p)), lambda i, co: r_.uniform(0.8, 1.0))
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


# ------------------------------------------------------------------------------------------------ the head kit
# The default head in pieces, so other heads can reuse what they share with it (the 2D heads all keep the same skull
# and differ in the snout and the eyes).

HEAD = {'head': 1}
HC = V(10.6, 0, 11.4)       # the middle of the skull ball
EK = 0.72   # eye scale: Tim found the 1.5 eyes too bugged out (2026-12-07)
ER = 1.5 * EK    # the eye white's radius


def eye_centre(sy, depth=2.45):
    """Where the default eye sits on side sy (+1 left, -1 right)."""
    return HC + V(0.66, 0.58 * sy, 0.47).normalized() * depth   # a little deep in the head, so less eyeball bulges out


def eye(E, sy, k=EK, look=None, lid=57, style='amber', pupil=1.0, seg=14, ball=(10, 7),
        lid_rings=3):
    """One eye at E: a cream white with an amber iris in a thin dark rim, a dark pupil and one catch-light, all lying on
    the ball as clean circles (eyecap.py), looking along `look`; and a heavy fur lid over the top, leaning forward and
    in, for the frown. k scales it (the default eye is k = 0.72). lid: how far down the lid comes, in degrees (None =
    no lid; less = more open). style 'round': a big pupil in a narrow amber ring (the 2D turtle, bird and cyclops
    eyes); pupil scales it."""
    E = Vector(E)
    R = 1.5 * k
    look = (Vector(look) if look is not None else V(0.86, 0.44 * sy, 0.1)).normalized()
    v, f = uv_sphere(E, (R, R, R), *ball)
    add_part(v, f, 'sclera', HEAD)

    def on(d, deg, lift, role, shade=1.0, rings=2, rim=False, **kw):
        v, f = eyecap.cap(d, deg, seg, rings, lift)
        if rim:         # (only its outer band: the rest is under the iris)
            v, f = v[1:], [[i - 1 for i in x] for x in f if 0 not in x]
        add_part([E + p * R for p in v], f, role, HEAD, shade, fix_winding=False, **kw)
    ri, rp = (39, 21) if style == 'amber' else (31 * pupil, 25 * pupil)
    on(look, ri + 4, 1.015, 'pupil', rim=True)
    on(look, ri, 1.03, 'eye')
    on(look, rp, 1.045, 'pupil')
    side = V(0, 0, 1).cross(look).normalized()
    on(look + look.cross(side) * 0.13 + side * 0.17 * (sy or 1), 7.5, 1.06, 'glint', rings=1)
    if lid is not None:
        # the lid cuts the top of the eye in a frown: grumpy-menacing, while the round eye under it keeps the charm
        on(V(0, 0, 1) + look * 0.42 + V(0, -0.38 * sy, 0), lid, 1.12, 'fur', 0.8, rings=lid_rings, spots=False)


def brow(E, sy, k=EK):
    """A bushy eyebrow lock over the eye at E."""
    root = Vector(E) + V(-0.6, -0.05 * sy, 1.5 * k * 0.9)
    clump(root, V(0.6, 0.8 * sy, 0.28), 2.9, 1.7, (GRAV * 0.6 + V(0, sy * 0.3, 0)).normalized(), HEAD,
          shade=0.66, curl=0.45, nrm=V(0, 0, 1))


def skull(cut_x=None, bulge=0.9):
    """The furry skull of the default head from the neck seam forwards. With cut_x (try 12.4) the snout and jowls
    ahead of that plane are left off and the hole is closed with a blunt fan, to put another muzzle or beak on."""
    fs = REGION['head'] if cut_x is None else [f for f in REGION['head'] if centroid(f).x < cut_x]
    body_patch(fs, cap=(lambda c: c.x > NECK_CUT + 1.5) if cut_x is not None else None, bulge=bulge,
               skin=cut_x is None or cut_x > 12.7)


def ears():
    """Two droopy leaf ears on the ear_L / ear_R bones."""
    for nm in ('ear_L', 'ear_R'):
        h, t = BH[nm], BT[nm]
        d = (t - h)
        c = h + d * 0.55
        s, n, dd = frame_from(d, V(0, 0, 1))
        R = Matrix((dd, s, n)).transposed()   # local x along the ear, y across, z flat
        vs, fs = uv_sphere((0, 0, 0), (d.length * 0.62, 1.05, 0.32), 8, 6)
        vs = [R @ p + c for p in vs]
        add_part(vs, fs, 'fur', {nm: 1}, lambda i, co: 0.8)


def crown_tuft():
    """Three short locks on the crown (between the horns)."""
    for k, (dx, dy) in enumerate([(0, 0), (-0.6, 0.9), (-0.6, -0.9)]):
        p = V(8.6 + dx, dy, 14.4)
        clump(p - V(0, 0, 0.6), V(-0.2, dy * 0.4, 1), 2.4 - 0.4 * k, 1.6, (BACK + GRAV).normalized(), HEAD,
              shade=0.9, curl=0.5)


def cheek_ruffs():
    """Two locks behind each jowl; they hide where the head meets the neck."""
    for sy in (1, -1):
        for dz in (0.0, 1.4):
            clump(V(9.6, 3.1 * sy, 10.4 + dz), V(-0.6, 0.8 * sy, -0.3 + dz * 0.2), 2.4, 1.6,
                  (GRAV + BACK * 0.3).normalized(), norm_w({'head': 0.6, 'neck': 0.4}), shade=0.9, nrm=V(0, sy, 0))


def snout_jaw():
    """The default lower jaw on the `jaw` bone (chin, tongue, underbite tusks, beard), the roof of the mouth and the
    big round nose."""
    jaw_rot = Euler((0, math.radians(8), 0)).to_matrix()
    v, f = uv_sphere((13.9, 0, 8.75), (3.2, 1.8, 0.85), 10, 6, jaw_rot)
    add_part(v, f, 'skin', {'jaw': 1}, lambda i, co: 0.9)
    v, f = uv_sphere((13.6, 0, 9.35), (2.6, 1.25, 0.42), 8, 5, jaw_rot)
    add_part(v, f, 'mouth', {'jaw': 1})
    v, f = uv_sphere((13.8, 0, 9.25), (3.0, 1.55, 0.5), 8, 5, jaw_rot)
    add_part(v, f, 'mouth', HEAD, 0.55)
    for sy in (1, -1):
        pts = catmull([(15.4, 1.75 * sy, 8.9), (15.8, 2.05 * sy, 9.9), (16.3, 2.15 * sy, 10.7)], 3)
        v, f, ts = sweep(pts, lambda t: 0.36 * (1 - t) + 0.05, 6)
        add_part(v, f, 'horn', {'jaw': 1}, lambda i, co: 1.0)
    v, f = uv_sphere((17.35, 0, 10.15), (0.95, 1.4, 0.95), 9, 6)
    add_part(v, f, 'nose', HEAD)
    # a scruffy little beard under the chin (it rides the jaw)
    for dy in (-0.55, 0.55, 0):
        clump(V(13.0 + abs(dy), dy, 8.4), V(-0.35, dy * 0.6, -1), 1.8 if dy else 2.2, 1.2, BACK, {'jaw': 1},
              shade=0.82, curl=0.4, nrm=V(1, 0, 0))


# ------------------------------------------------------------------------------------------------ legs and paws

def joints(L):
    """The rest joints of leg L ('FL', 'MR' ...): (hip, knee, ankle, toe) in design units."""
    return BH['leg_%s_up' % L].copy(), BH['leg_%s_low' % L].copy(), BH['paw_%s' % L].copy(), BT['paw_%s' % L].copy()


def leg_bones(L):
    return 'leg_%s_up' % L, 'leg_%s_low' % L, 'paw_%s' % L


def leg_parent(L):
    return LEG_PARENT[L[0]]


class Paw:
    """What a limb style (claws, hooves, talons, tentacles) gets for each foot it dresses."""

    def __init__(self, L, legs):
        self.L, self.legs = L, legs                       # 'FL' ...; the legs option (0 four, 1 six, 2 eight)
        self.pair, self.side = L[0], SIDE[L]              # 'F' 'N' 'M' 'O' 'B'; +1 left, -1 right
        self.s = boss_parts.LEG_SCALE[legs]               # how big this look's paws are
        self.hip, self.knee, self.ankle, self.toe = joints(L)
        self.up, self.low, self.bone = leg_bones(L)       # bone names; the paw bone is .bone
        self.parent = leg_parent(L)
        s = self.s
        self.c = V(self.ankle.x + (0.7 if L[0] == 'B' else 0.8), self.ankle.y, 1.05 * s)   # the paw's middle
        self.semi = (2.3 * s, 2.0 * s, 1.1 * s) if L[0] != 'B' else (2.2 * s, 1.9 * s, 1.1 * s)
        self.tip_x = self.c.x + {'F': 2.15, 'B': 2.05}.get(L[0], 2.1) * s                # its front edge
        self.n = 2 * len(boss_parts.LEG_SETS[legs])
        self.index = boss_parts.LEG_SETS[legs].index(L[0])   # 0 = the front pair


def paws(legs):
    return [Paw(p + s, legs) for p in boss_parts.LEG_SETS[legs] for s in 'LR']


def tail_w(t):
    """Weights along the tail, t 0 at the rump .. 1 at the tip: body at the root, then tail1..3."""
    if t < 0.1:
        return {'body': 1 - t / 0.1, 'tail1': t / 0.1}
    x = (t - 0.1) / 0.9 * 3
    i = min(2, int(x))
    fr = x - i
    w = {'tail%d' % (i + 1): 1 - fr * 0.5}
    if i < 2:
        w['tail%d' % (i + 2)] = fr * 0.5
    return w


# ------------------------------------------------------------------------------------------------ the default look

MOUTHS = {0: MOUTH0}      # head index -> mouth tip (design units, before the head scale)

begin('core')
body_patch(REGION['core'], cap=lambda c: True, bulge=0.7)
shag('flank')
shag('shoulder')
end()

begin('head_0_snout', slot='head', index=0)
skull()
snout_jaw()
EYES = []
for sy in (1, -1):
    E = eye_centre(sy)
    EYES.append(E)
    eye(E, sy)
    brow(E, sy)
ears()
crown_tuft()
cheek_ruffs()
end()

begin('neck_0_bare', slot='neck', index=0)       # "bare" = the default ruff that frames the bare neck
shag('ruff')
end()

begin('back_0_shag', slot='back', index=0)
shag('back')
moss_saddle()
end()

begin('legs_0_four', slot='legs', index=0)
body_patch(REGION['legs'])
end()

for c_ in CAPS:
    print('cap', c_[0], tuple(round(x, 2) for x in c_[1]), 'r', round(c_[2], 2), 'n', c_[3])
_neck = [c for c in CAPS if c[0] == 'core' and c[1].x > 7]
NECK_RING = max(_neck, key=lambda c: c[3]) if _neck else ('core', V(NECK_CUT, 0, 11.3), 3.5, 0)

# ------------------------------------------------------------------------------------------------ the builder API
# What a plug-in's build_fn(B) gets. See docs/boss-rig.md.

A = {   # attachment frames, design units (GLB units = these * 0.85; head things are scaled 1.18 about head_pivot first)
    'GS': GS, 'HS': HS,
    'head_pivot': tuple(HPIV),                    # the top of the neck: the `head` bone
    'neck_ring': (tuple(NECK_RING[1]), NECK_RING[2]),   # (centre, radius) of the seam where a head joins the core
    'skull': ((10.6, 0, 11.4), 3.3),              # the default skull ball (centre, radius)
    'mouth': MOUTH0,                              # the default mouth tip
    'jaw_pivot': tuple(BH['jaw']),
    'eyes': [tuple(e) for e in EYES],             # default eye centres, left then right
    'horn_roots': [(8.7, 2.0, 14.2), (8.7, -2.0, 14.2)],
    'crown': (8.6, 0, 14.4),
    'ruff_rings': [(6.3, 118), (7.3, 100)],       # (x, +- degrees round the body) of the default neck ruff
    'tail_root': (-9.4, 0, 10.6),
    'tail_path': [(-9.4, 0, 10.6), (-13.0, 0, 12.2), (-15.6, 0, 12.0), (-17.0, 0, 11.0)],
    'saddle': tuple(MOSS_TOP),                    # the top of the back where the mossy weak spot sits
    'wing_roots': [tuple(BH['wing_L']), tuple(BH['wing_R'])],
    'wing_tips': [tuple(BT['wing_L']), tuple(BT['wing_R'])],
    'long_neck': tuple(LONG),                     # how far the Long neck moves the head (and all on it)
    'back_x': (-11.2, 4.0),                       # the stretch of the spine the back slot owns
}
B = types.SimpleNamespace(
    V=V, Vector=Vector, Matrix=Matrix, Euler=Euler, Quaternion=Quaternion, lerp=lerp, clamp=clamp, smooth01=smooth01,
    A=A, GRAV=GRAV, BACK=BACK, HEAD=HEAD, GS=GS, HS=HS, LONG=LONG,
    add=add_part, mat=mat, sphere=uv_sphere, sweep=sweep, catmull=catmull, frame_from=frame_from, clump=clump,
    lock_col=lock_col, norm_w=norm_w, torso_w=torso_w, tail_w=tail_w, body_w=body_w, seg_dist=seg_dist,
    cast=cast, surface=surface, top=lambda x, y: (lambda h: (h[0], h[1]) if h else None)(cast((x, y, 40), (0, 0, -1))),
    shag=shag, LOCKS=LOCKS, moss_saddle=moss_saddle, sock_shade=sock_shade, spot=spot,
    skull=skull, snout_jaw=snout_jaw, eye=eye, eye_centre=eye_centre, brow=brow, ears=ears, crown_tuft=crown_tuft,
    cheek_ruffs=cheek_ruffs, EK=EK,
    joints=joints, leg_bones=leg_bones, leg_parent=leg_parent, paws=paws, to_final=to_final, hp=hp,
    bone_head=lambda n: BH[n].copy(), bone_tail=lambda n: BT[n].copy(), slot=lambda: CUR[0].name,
)

# ------------------------------------------------------------------------------------------------ plug-ins

PLUGINS, HIDES_LEGS = ({}, set()) if '--no-plugins' in ARGS else boss_parts.load(print)
if MODULES:
    PLUGINS = {k: v for k, v in PLUGINS.items() if v[1] in MODULES.split(',') or v[1] == 'default_parts'}
FAILED = []


def build_plugin(name, fn, source):
    slot, index, option = boss_parts.parse(name)
    variants = [(name, None)]
    if slot == 'limbs':
        variants = [('%s__legs%d' % (name, j), j) for j in range(3)]
    for oname, j in variants:
        drop(oname)
        props = dict(slot=slot, index=index)
        if j is not None:
            props['legs'] = j
        if name in HIDES_LEGS:
            props['hide_legs'] = 1
        begin(oname, source=source, **props)
        try:
            if j is None:
                r = fn(B)
                if slot == 'head':
                    if isinstance(r, dict) and 'mouth' in r:
                        MOUTHS[index] = tuple(r['mouth'])
                    else:
                        print('PLUGIN %s: %s did not return {"mouth": (x, y, z)}; using the default mouth tip'
                              % (source, name))
            else:
                for pw in paws(j):
                    fn(B, pw)
        except Exception:
            print('PLUGIN %s: %s FAILED and is left out:\n%s' % (source, oname, traceback.format_exc()))
            FAILED.append(oname)
            drop(oname)
        end()


for name_ in boss_parts.ALL_NAMES:
    if name_ in PLUGINS:
        build_plugin(name_, PLUGINS[name_][0], 'boss_parts/%s.py' % PLUGINS[name_][1])


# Placeholders for the two options the rig has special bones for, so the mechanisms can be seen and tested before the
# real parts exist. A plug-in with the same name replaces them.

def placeholder_wings(B):
    mat('wing', '#5a3d68')
    mat('wing_bone', '#2a1a33')
    shag('back', cheap=True)
    for sy, bone in ((1, 'wing_L'), (-1, 'wing_R')):
        root, tip = BH[bone], BT[bone]
        d = (tip - root).normalized()
        back = (BACK - d * BACK.dot(d)).normalized()
        fan = [(0, 14.0), (32, 13.0), (62, 11.5), (90, 8.5)]
        tips = [root + (d * math.cos(math.radians(a)) + back * math.sin(math.radians(a))) * r for a, r in fan]
        vs = [root] + tips
        fs = []
        for k in range(len(tips) - 1):
            fs += [(0, k + 1, k + 2), (0, k + 2, k + 1)]
        add_part(vs, fs, 'wing', [{'spine': 0.5, bone: 0.5}] + [{bone: 1}] * len(tips), 0.9, fix_winding=False)
        for tp in tips:
            v, f, ts = sweep([root, root.lerp(tp, 0.5), tp], lambda t: 0.45 * (1 - t) + 0.12, 4)
            add_part(v, f, 'wing_bone', {bone: 1}, 1.0)


def placeholder_long_neck(B):
    shag('ruff')
    end_ = HPIV + LONG
    pts = catmull([(5.6, 0, 10.9), (8.6, 0, 12.2), (11.6, 0, 13.6), tuple(end_ + V(1.0, 0, 0.2))], 3)
    v, f, ts = sweep(pts, lambda t: lerp(3.5, 3.0, t), 9, cap_tip=False)

    def w(t):
        if t < 0.35:
            return {'spine': 1 - t / 0.35, 'neck': t / 0.35}
        k = (t - 0.35) / 0.65
        return {'neck': 1 - k, 'head': k}
    add_part(v, f, 'fur', [w(t) for t in ts], 0.84, long=True)


for name_, fn_ in (('back_4_batwings', placeholder_wings), ('neck_3_long', placeholder_long_neck)):
    if name_ not in SLOTS:
        build_plugin(name_, fn_, 'boss.py (PLACEHOLDER)')
        if name_ in SLOTS:
            SLOTS[name_].props['placeholder'] = 1

# ------------------------------------------------------------------------------------------------ mesh objects
# One mesh object per slot, all with the same vertex groups, all children of the armature.

OBJECTS = {}      # name -> object
INFO = {}         # name -> dict(tris, mats, bones, source, props, size)
HG = [GROUP[n] for n in HEAD_GROUPS]
for name_, S in list(SLOTS.items()):
    bm = S.bm
    if not bm.faces:
        print('slot', name_, 'is empty: no object')
        bm.free()
        continue
    dl = S.dl
    used_groups = set()
    # scale the head up by how much each vertex belongs to it (blends smoothly down the neck)
    for v in bm.verts:
        w = sum(v[dl].get(g, 0.0) for g in HG)
        if w > 0:
            v.co = v.co.lerp(hp(v.co), w)
        used_groups.update(v[dl].keys())
    bare = [v for v in bm.verts if not v[dl].keys()]
    if bare:
        print('UNWEIGHTED', name_, len(bare), 'verts, e.g.', tuple(round(x, 2) for x in bare[0].co), 'linked faces', len(bare[0].link_faces))
    for v in bm.verts:
        v.co *= GS
    bm.normal_update()
    bm.verts.index_update()
    CUSTOM = [(S.nrm.get(v) or v.normal).normalized() for v in bm.verts]
    me = bpy.data.meshes.new(name_)
    bm.to_mesh(me)
    bm.free()
    # custom normals: the body keeps its smooth metaball normals across the seams, the locks their soft leant ones
    me.normals_split_custom_set_from_vertices([tuple(n) for n in CUSTOM])
    used = sorted({p.material_index for p in me.polygons})
    remap = {m: i for i, m in enumerate(used)}
    for p in me.polygons:
        p.material_index = remap[p.material_index]
    for m in used:
        me.materials.append(MAT_LIST[m])
    ob = bpy.data.objects.new(name_, me)
    scene.collection.objects.link(ob)
    for n in DEFORM:
        ob.vertex_groups.new(name=n)
    me.color_attributes.active_color = me.color_attributes['Color']
    me.color_attributes.render_color_index = 0
    for k, x in S.props.items():
        ob[k] = x
    OBJECTS[name_] = ob
    lo = [min(v.co[i] for v in me.vertices) for i in range(3)]
    hi = [max(v.co[i] for v in me.vertices) for i in range(3)]
    INFO[name_] = dict(tris=sum(len(p.vertices) - 2 for p in me.polygons), mats=[MAT_LIST[m].name for m in used],
                       bones=sorted((DEFORM[g] for g in used_groups), key=DEFORM.index), source=S.source,
                       props=dict(S.props), lo=lo, hi=hi)

DEFAULT_LOOK = ['core', 'head_0_snout', 'horns_0_bull', 'neck_0_bare', 'back_0_shag', 'tail_0_tuft',
                'limbs_0_claws__legs0', 'legs_0_four']
tris = sum(INFO[n]['tris'] for n in DEFAULT_LOOK if n in INFO)
print('default look tris', tris, '(budget 9000)', '' if tris <= 9000 else 'OVER BUDGET')
for n, i in INFO.items():
    over = n not in DEFAULT_LOOK and i['tris'] > 1200
    print('PART %-26s %5d tris  %s%s' % (n, i['tris'], ' '.join(i['mats']), '   OVER BUDGET (1200)' if over else ''))

# ------------------------------------------------------------------------------------------------ the armature object

for i_ in range(len(boss_parts.SLOTS['head'])):
    m_ = MOUTHS.get(i_, MOUTH0)
    BONES.append(('mouth_%d' % i_, tuple(m_), (m_[0] + 2, m_[1], m_[2]), 'head'))
    HEADY.add('mouth_%d' % i_)
    NON_DEFORM.add('mouth_%d' % i_)
BONES.append(('head_long', tuple(HPIV + LONG), tuple(hp(BT['head']) + LONG), 'neck'))
NON_DEFORM.add('head_long')
PARENT = {b[0]: b[3] for b in BONES}

arm_data = bpy.data.armatures.new('BossRig')
arm = bpy.data.objects.new('Boss', arm_data)
scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
arm.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for nm, h, t, p in BONES:
    eb = arm_data.edit_bones.new(nm)
    eb.head, eb.tail = Vector(h), Vector(t)
    if nm in HEADY:
        eb.head, eb.tail = hp(h), hp(t)
    eb.head, eb.tail = eb.head * GS, eb.tail * GS
    eb.roll = 0
    if p:
        eb.parent = arm_data.edit_bones[p]
        eb.use_connect = False
    eb.use_deform = nm not in NON_DEFORM
bpy.ops.object.mode_set(mode='OBJECT')
REST = {b.name: b.matrix_local.copy() for b in arm_data.bones}
REST_Q = {k: m.to_quaternion() for k, m in REST.items()}
for ob in OBJECTS.values():
    ob.parent = arm
    mod = ob.modifiers.new('Armature', 'ARMATURE')
    mod.object = arm
print('bones', len(BONES), 'deform', len(DEFORM))

# ------------------------------------------------------------------------------------------------ posing
# A pose is a dict. Rotations are Euler degrees about the armature's own axes (x roll, y pitch: + tips the nose down,
# z yaw: + turns to the left; so for the jaw + pitch opens the mouth, and for the tail + pitch lifts it), as a delta
# relative to the parent's delta, so the rig reads like an FK puppet whatever the bones' rest rolls. Legs are solved
# with a two-bone IK to foot targets so paws stay planted: 'foot_<L>': ('world', (x, y, z)) plants the ankle at a
# point of the boss's own space, ('local', (dx, dy, dz)) carries it with the body at an offset from rest (the default,
# at no offset, for any leg a pose does not mention).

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
    PB[name].location = REST_Q[name].inverted() @ (Vector(v) * GS)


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
        T = H + Dp @ ((rest_off + Vector(target)) * GS)
        paw_q = Dp @ paw_q
    else:
        T = Vector(target) * GS
    L1, L2 = LEN[L][0] * GS, LEN[L][1] * GS
    dv = T - H
    if os.environ.get("BOSS_DEBUG") and dv.length > L1 + L2 - 0.02:   # a foot target out of reach
        print("reach", CUR_CLIP[0], L, round(dv.length - L1 - L2, 2))
    d = clamp(dv.length, abs(L1 - L2) + 0.05, L1 + L2 - 0.02)
    dn = dv.normalized()
    if L[0] in 'FB':
        pole = Dp @ V(-1 if L[0] == 'F' else 1, 0, 0)     # elbows back, hocks forward
    else:
        pole = Dp @ V(0, SIDE[L], 0.35)                   # the inner pairs: knees out to the side and up
    pn = pole - dn * pole.dot(dn)
    if pn.length < 1e-4:
        pn = Dp @ V(0, 0, 1)
    pn.normalize()
    a = math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1))
    K_ = H + (dn * math.cos(a) + pn * math.sin(a)) * L1
    F = H + dn * d
    rest_u = (BH[low] - BH[up]).normalized()
    rest_l = (BH[paw] - BH[low]).normalized()
    Du = rest_u.rotation_difference((K_ - H).normalized())
    Dl = (Du @ rest_l).rotation_difference((F - K_).normalized()) @ Du
    set_rot(up, Dp.inverted() @ Du)
    set_rot(low, Du.inverted() @ Dl)
    set_rot(paw, Dl.inverted() @ paw_q)


ORDER = ['root', 'body', 'spine', 'neck', 'head', 'jaw', 'ear_L', 'ear_R', 'tail1', 'tail2', 'tail3', 'coat',
         'wing_L', 'wing_R', 'slug']
LOC_BONES = ['root', 'body', 'coat', 'slug']


def apply_pose(P):
    for nm in ORDER:
        e = P.get(nm, (0, 0, 0))
        set_rot(nm, q_of(e))
    for nm in LOC_BONES:
        set_loc(nm, P.get(nm + '_loc', (0, 0, 0)))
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


KEYED = [n for n in [b[0] for b in BONES] if n not in ('mouth', 'head_long') and not n.startswith('mouth_')]


def key_all(f):
    for nm in KEYED:
        PB[nm].keyframe_insert('rotation_quaternion', frame=f)
    for nm in LOC_BONES:
        PB[nm].keyframe_insert('location', frame=f)
    PB['coat'].keyframe_insert('scale', frame=f)


CLIPS = []        # dict(name, seconds, frames, loop, hit, note)
CUR_CLIP = [""]


def make_clip(name, seconds, fn, loop=False, hit=None, note=''):
    """fn(t, u) -> pose; t seconds, u = t / seconds. Keys every frame from 0 to the last. hit: when the ability lands
    (seconds from the start), for the README and the rig's extras."""
    act = bpy.data.actions.new(name)
    CUR_CLIP[0] = name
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
    CLIPS.append(dict(name=name, seconds=n / FPS, frames=n, loop=loop, hit=hit, note=note))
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


def kf(x, keys):
    """Eased interpolation through (x, value) keys."""
    if x <= keys[0][0]:
        return keys[0][1]
    for (x0, v0), (x1, v1) in zip(keys, keys[1:]):
        if x <= x1:
            return lerp(v0, v1, ease((x - x0) / (x1 - x0)))
    return keys[-1][1]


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


def plant(P, spread=0.0, fore=0.0):
    """Plants every foot the pose has not placed: `spread` wider apart, the front ones `fore` further ahead and the
    back ones as far behind."""
    for L in LEGS:
        P.setdefault('foot_' + L, foot_world(L, fore * (FRONTNESS[L[0]] * 2 - 1), spread * SIDE[L], 0))
    return P


def mix(P1, P2, k):
    """Blends two poses (feet must be 'world' in both, or left out = planted at rest)."""
    out = {}
    for key in set(P1) | set(P2):
        a, b = P1.get(key), P2.get(key)
        if key.startswith('foot_'):
            a = a or foot_world(key[5:])
            b = b or foot_world(key[5:])
            assert a[0] == b[0] == 'world', key
            out[key] = ('world', wv(a[1], b[1], k))
        elif key == 'coat_tuck':
            out[key] = lerp(1.0 if a is None else a, 1.0 if b is None else b, k)
        else:
            out[key] = wv(a or (0, 0, 0), b or (0, 0, 0), k)
    return out


def wings(flap=0.0, fold=0.0, twist=0.0):
    """Wing bone poses: flap > 0 raises both wings (degrees), fold > 0 sweeps them back along the body, twist > 0
    tips their leading edge down."""
    return {'wing_L': (flap, twist, fold), 'wing_R': (-flap, twist, -fold)}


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
    P = {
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
    # wings: breathing with the chest, a lazy half fold and a shiver of a stretch where the ear flicks
    P.update(wings(flap=-6 + 4 * b + 10 * flick, fold=14 + 6 * S(u + 0.2)))
    return P


WALK_T = 18 / FPS
WALK_DUTY = 0.5
# ground covered during stance at BOSS_SPEED 23 px/s, so the planted feet do not slide (design units, hence / GS)
WALK_STRIDE = 23 * WALK_T * WALK_DUTY / GS
# four-beat walk for the F and B pairs (as the demo); the inner pairs step with the diagonal: on each side the back
# foot lands, then the front, then the inner ones (which move together, so they never cross each other)
PHASE = {'BL': 0.0, 'FL': 0.25, 'BR': 0.5, 'FR': 0.75,
         'ML': 0.625, 'NL': 0.625, 'OL': 0.625, 'MR': 0.125, 'NR': 0.125, 'OR': 0.125}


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
        'slug_loc': (1.5 * S(u), 0, 0),                # the slug's foot reaches ahead and draws up (legs_3_none)
    })
    P.update(wings(flap=-4 + 5 * C(u * 2 - 0.15), fold=18 + 3 * S(u)))    # wings bob a beat behind the step
    return P


RUN_T = 18 / FPS
RUN_STRIDE = 23 * 1.1 * RUN_T * 0.45 / GS   # the evade runs home at 1.1 x BOSS_SPEED
RPHASE = {'BL': 0.0, 'BR': 0.1, 'FL': 0.5, 'FR': 0.6,
          'ML': 0.25, 'NL': 0.25, 'OL': 0.25, 'MR': 0.35, 'NR': 0.35, 'OR': 0.35}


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
        'slug_loc': (2.2 * S(u), 0, 0),
    })
    P.update(wings(flap=8 + 34 * S(u + 0.1), fold=10 - 8 * S(u + 0.1), twist=10 * C(u + 0.1)))   # one beat a stride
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
    P.update(wings(flap=14 * wind * back, fold=8 * lean))
    return P


# Stomp: ABIL.stomp wind 0.85, dur 0.2. Rears up on the hind legs, hangs, and slams the forepaws down at 0.85 s.
ST_WIND, ST_DUR = 0.85, 0.2


def stomp(t, u):
    rise = ease(t / 0.55)
    hang = 0.06 * S(t * 6) if 0.55 < t < 0.72 else 0
    fall_ = ease(clamp((t - 0.72) / (ST_WIND - 0.72)))
    imp = env(t, ST_WIND - 0.02, ST_WIND + 0.03, ST_WIND + 0.08, ST_WIND + ST_DUR + 0.2)
    rear = rise * (1 - fall_)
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
        # forepaws tucked up in the air, held relative to the chest; the inner pairs hang from the rearing body
        tuck = rise
        for L in ('FL', 'FR'):
            P['foot_' + L] = ('local', (1.5 * tuck * (1 - fall_), 0, 3.2 * tuck * (1 - fall_)))
            P['pawrot_' + L] = (0, 60 * tuck * (1 - fall_), 0)
        for L in ('NL', 'NR'):
            P['foot_' + L] = ('local', (1.0 * tuck * (1 - fall_), 0, 1.8 * tuck * (1 - fall_)))
            P['pawrot_' + L] = (0, 40 * tuck * (1 - fall_), 0)
        for L in ('ML', 'MR', 'OL', 'OR'):
            P['foot_' + L] = ('local', (0, 0, 0.6 * tuck * (1 - fall_)))
    else:
        for L in ('FL', 'FR'):
            P['foot_' + L] = foot_world(L, 0.8, 0.4 * (1 if L == 'FL' else -1), 0)
            P['pawrot_' + L] = (0, 0, 0)
        for L in ('NL', 'NR', 'ML', 'MR', 'OL', 'OR'):
            P['foot_' + L] = foot_world(L)
    P.update(wings(flap=40 * rear - 26 * imp, fold=-6 * rear + 10 * imp))    # up with the rear, clapped down on the slam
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
    P.update(wings(flap=16 * inhale + 6 * fire + 2 * flutter, fold=10 * fire))
    return P


# Roar: ABIL.roar wind 0.35, dur 0.45 (roar 0.35 -> 0.8). Gathers low, then throws the head up with the jaw wide and
# shakes it; settles by 1.0.
RO_WIND, RO_DUR = 0.35, 0.45


def roar(t, u):
    gather = ease(t / RO_WIND) if t < RO_WIND else 0.0
    out = env(t, RO_WIND - 0.05, RO_WIND + 0.04, RO_WIND + RO_DUR - 0.05, 1.0)
    shake_ = math.sin((t - RO_WIND) * 38) * env(t, RO_WIND, RO_WIND + 0.08, RO_WIND + RO_DUR - 0.1, RO_WIND + RO_DUR)
    P = {
        'body_loc': (-0.6 * gather + 0.6 * out, 0, -0.8 * gather - 0.5 * out),
        'body': (0, 3 * gather - 3 * out, 0),
        'spine': (0, 5 * gather - 4 * out, 0),
        'neck': (0, 12 * gather - 18 * out, 0),
        'head': (5 * shake_, 14 * gather - 32 * out, 6 * shake_),
        'jaw': (0, 6 * gather + 48 * out, 0),
        'ear_L': (25 * gather - 40 * out, 0, 0), 'ear_R': (-25 * gather + 40 * out, 0, 0),
        'tail1': (0, -30 * out, 0), 'tail2': (0, -12 * out, 6 * shake_), 'tail3': (0, -6 * out, 12 * shake_),
    }
    for L in LEGS:
        P['foot_' + L] = foot_world(L)
    # wings: tucked in as it gathers, then thrown wide and high, shivering with the roar
    P.update(wings(flap=-10 * gather + 44 * out + 5 * shake_, fold=24 * gather - 14 * out, twist=-8 * out))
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
    P['wing_L'], P['wing_R'] = (-16 * b, 0, 8 * a), (-16 * b, 0, 8 * a)     # both flop the same way, a beat late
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
    P.update(wings(flap=12 * k, fold=-6 * k))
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
        # the wings go limp: the upper one folds down over the body, the one underneath lies flat along it
        'wing_L': (-50 * flop + 14 * stag, 0, 30 * flop), 'wing_R': (30 * flop - 14 * stag, 0, -46 * flop),
    }
    if t < 0.75:
        for L in LEGS:
            P['foot_' + L] = foot_world(L, -0.8 * stag if L[0] in 'FN' else 1.2 * sag, 0, 0)
    else:
        # legs stick out stiffly from the body as it goes over
        for L in LEGS:
            side = SIDE[L]
            out = flop * (2.3 if side > 0 else 0.6)
            fx = 2.8 * FRONTNESS[L[0]] - 1.4
            tw = twitch * 2.2 if L == 'BL' else 0
            P['foot_' + L] = ('local', (fx * flop + tw * 0.4, side * out, (2.0 if side > 0 else 1.4) * flop + tw))
            P['pawrot_' + L] = (0, -25 * flop, 0)
    return P


# ---------------------------------------------------------------------------------------------- the new clips
# Timings are ABIL's (world.js): tail wind 0.3 dur 0.16 rewind 0.5; summon 0.5 / 0.3; beam 0.9 / 1.4; ice 0.3 / 0.2;
# charge 0.35 then a run at 150 px/s.

# Tail Sweep. The tail cocks to the boss's left (0 - 0.15), whips across behind to the right (0.19 - 0.41, dead astern
# at the 0.30 hit) and stays there to 0.50, then recovers (to 0.75). A repeat strike rewinds the act to 0.15 with the
# sweep coming back the other way: `tail_b` is the mirror image, and tail(0.46) == tail_b(0.15) (and the reverse), so
# the engine alternates the two by strike number without a pop.
TL_WIND = 0.30


def _tail_s(t):
    cock = ease(t / 0.15)
    sw = ease(clamp((t - 0.19) / 0.22))
    rec = 1 - ease(clamp((t - 0.50) / 0.25))
    return (-cock + 2 * sw) * rec, cock * rec


def _tail(t, sgn):
    s, low = _tail_s(t)
    s1, _ = _tail_s(t - 0.02)      # the whip: each tail bone a beat behind the one before
    s2, _ = _tail_s(t - 0.04)
    s, s1, s2 = s * sgn, s1 * sgn, s2 * sgn
    snap = env(t, 0.24, 0.30, 0.32, 0.42)          # the crack through the middle
    P = {
        'body_loc': (0.5 * low, -0.5 * s, -0.7 * low - 0.3 * snap),
        'body': (5 * s, 2 * low, 15 * s),          # the rump swings with the tail
        'spine': (-4 * s, 0, -13 * s),             # the chest stays put
        'neck': (0, 2 * low, -9 * s),
        'head': (-4 * s, 4 * low, -15 * s),        # looking back over the shoulder the tail is on
        'jaw': (0, 8 * low + 10 * snap, 0),
        'ear_L': (-14 * low, 0, 0), 'ear_R': (14 * low, 0, 0),
        'tail1': (0, 10 * low + 8 * snap, 46 * s), 'tail2': (0, 4 * low, 40 * s1), 'tail3': (0, 0, 36 * s2),
        'coat': (4 * s1, 0, 0),
    }
    P.update(wings(flap=10 * low, fold=10 * low))
    return plant(P)


def tail(t, u):
    return _tail(t, 1)


def tail_b(t, u):
    return _tail(t, -1)


# Call Adds: rears a little with the forepaws up (0 - 0.36), stamps them down at 0.5 and bellows at the ground ahead
# (where the adds come up) with the tail straight up, through the 0.3 dur to 0.8; settles by 1.0.
SU_WIND = 0.5


def summon(t, u):
    rise = env(t, 0.0, 0.28, 0.36, 0.5)
    slam = env(t, 0.46, 0.5, 0.8, 1.0)
    trem = math.sin(t * 50) * env(t, 0.5, 0.56, 0.74, 0.82)
    P = {
        'body_loc': (-0.5 * rise + 0.6 * slam, 0, 0.5 * rise - 1.1 * slam),
        'body': (0, -15 * rise + 3 * slam, 0),
        'spine': (0, -6 * rise + 4 * slam, 0),
        'neck': (0, -12 * rise + 14 * slam, 0),
        'head': (4 * trem, -16 * rise + 10 * slam, 3 * trem),
        'jaw': (0, 6 * rise + 44 * slam + 3 * trem, 0),
        'ear_L': (-30 * rise + 34 * slam, 0, 0), 'ear_R': (30 * rise - 34 * slam, 0, 0),
        'tail1': (0, 8 * rise + 40 * slam, 0), 'tail2': (0, 22 * slam, 5 * trem), 'tail3': (0, 14 * slam, 9 * trem),
        'coat_loc': (0, 0, 0.5 * rise - 0.4 * slam),
    }
    for L in ('FL', 'FR', 'NL', 'NR'):
        k = 1.0 if L[0] == 'F' else 0.6
        if t < SU_WIND:
            P['foot_' + L] = ('local', (0.8 * rise * k, 0, 2.8 * rise * k))
            P['pawrot_' + L] = (0, 45 * rise * k, 0)
        else:
            P['foot_' + L] = foot_world(L, 0.6 * k, 0.5 * SIDE[L] * k, 0)
    P.update(wings(flap=26 * rise + 38 * slam + 4 * trem, fold=-8 * slam))
    return plant(P)


# Lightning Beam. beam_wind (0.9 s): sinks and braces with the feet spread, the head drawn back and tucked, a tremble
# that grows; from 0.72 it snaps into the firing pose, which it reaches at 0.9. beam_hold (0.4 s loop): the firing pose,
# shuddering: head level and thrust forward, jaw wide, ears pinned, tail stiff. beam_wind(0.9) == beam_hold(0).
BM_WIND = 0.9


def _beam_feet(P, k):
    for L in LEGS:
        fr = FRONTNESS[L[0]] * 2 - 1
        P['foot_' + L] = foot_world(L, k * (1.3 * fr + 0.1), k * 0.9 * SIDE[L], 0)
    return P


def _beam_fire(t):
    sh = math.cos(2 * math.pi * 15 * t)            # 15 Hz: one way, then the other, each frame
    slow = math.sin(2 * math.pi * 2.5 * t)
    P = {
        'body_loc': (-0.9 + 0.14 * sh, 0, -1.3),
        'body': (0, 2, 0),
        'spine': (0, 3 + 0.6 * sh, 0),
        'neck': (0, 4, 1.2 * slow),
        'head': (0.8 * sh, -3 + 1.0 * sh, 1.5 * slow),
        'jaw': (0, 46 + 2.5 * sh, 0),
        'ear_L': (-38 + 5 * sh, 0, 0), 'ear_R': (38 - 5 * sh, 0, 0),
        'tail1': (0, 22, 0), 'tail2': (0, 8, 3 * sh), 'tail3': (0, 4, 5 * sh),
        'coat_loc': (-0.5, 0, 0.12 * sh),
    }
    P.update(wings(flap=34 + 3 * sh, fold=-10, twist=-6))
    return _beam_feet(P, 1.0)


def beam_wind(t, u):
    k = ease(t / 0.45)
    go = ease((t - 0.72) / 0.18)
    jit = math.cos(2 * math.pi * 15 * t) * (t / BM_WIND) ** 1.5 * (1 - go)
    brace = {
        'body_loc': (-1.7 * k, 0, -1.7 * k),
        'body': (0, -3 * k, 0),
        'spine': (0, -7 * k, 0),
        'neck': (0, -16 * k, 0),
        'head': (0, 24 * k, 0),                    # chin tucked to the chest while it charges
        'jaw': (0, 2 * k, 0),
        'ear_L': (-20 * k, 0, 0), 'ear_R': (20 * k, 0, 0),
        'tail1': (0, -18 * k, 0), 'tail2': (0, -10 * k, 0), 'tail3': (0, -8 * k, 0),
        'coat_loc': (0, 0, 0.5 * k * t / BM_WIND),  # the fur lifts with the charge
    }
    brace.update(wings(flap=-8 * k, fold=28 * k))
    _beam_feet(brace, k)
    P = mix(brace, _beam_fire(0.0), go)
    P['head'] = add(P['head'], (1.6 * jit, 1.2 * jit, 0))
    P['body_loc'] = add(P['body_loc'], (0.12 * jit, 0, 0))
    P['tail3'] = add(P['tail3'], (0, 0, 6 * jit))
    return P


def beam_hold(t, u):
    return _beam_fire(t)


# Ice Floor: the left forepaw lifts (0 - 0.2) and stamps at 0.3, the head dipping to look at it; leans on it through
# the 0.2 dur, back by 0.65.
IC_WIND = 0.3


def ice(t, u):
    lift = env(t, 0.0, 0.14, 0.2, 0.3)
    press = env(t, 0.27, 0.3, 0.5, 0.65)
    P = {
        'body_loc': (0.4 * press, 0.3 * lift - 0.3 * press, 0.3 * lift - 0.9 * press),
        'body': (-3 * lift + 2 * press, -3 * lift + 3 * press, 0),
        'spine': (-5 * lift + 4 * press, -6 * lift + 5 * press, 3 * press),
        'neck': (0, -6 * lift + 12 * press, 5 * press),
        'head': (0, -8 * lift + 14 * press, 8 * press),
        'jaw': (0, 8 * lift + 16 * press, 0),
        'ear_L': (-20 * lift + 16 * press, 0, 0), 'ear_R': (20 * lift - 16 * press, 0, 0),
        'tail1': (0, 10 * lift - 14 * press, 0), 'tail2': (0, 6 * lift - 8 * press, 0),
    }
    if t < IC_WIND:
        P['foot_FL'] = ('local', (0.7 * lift, 0.7 * lift, 3.8 * lift))
        P['pawrot_FL'] = (0, 45 * lift, 0)
    else:
        P['foot_FL'] = foot_world('FL', 1.2, 0.6, 0)
    P.update(wings(flap=14 * lift - 8 * press, fold=6 * press))
    return plant(P)


# Stun Charge. charge_wind (0.35 s, held on its last frame): sinks back on its haunches, head down, horns forward, the
# right forepaw raking the ground once. charge_run (0.3 s loop): the flat-out run at 150 px/s. charge_leap (0.5 s,
# normalised: play it at clip time 0.5 * k, k the leap's progress 0..1): push off, tuck, reach for the ground; the
# engine lifts the model by b.act.z. It ends in the pose `land` starts from.
CH_WIND = 0.35


def _crouch(k):
    return {
        'body_loc': (-1.9 * k, 0, -1.5 * k),
        'body': (0, 6 * k, 0),                     # rump up
        'spine': (0, 4 * k, 0),
        'neck': (0, 10 * k, 0),
        'head': (0, 14 * k, 0),                    # horns first
        'jaw': (0, 4 * k, 0),
        'ear_L': (-28 * k, 0, 0), 'ear_R': (28 * k, 0, 0),
        'tail1': (0, 30 * k, 0), 'tail2': (0, 14 * k, 0), 'tail3': (0, 8 * k, 0),
        'wing_L': (-6 * k, 0, 30 * k), 'wing_R': (6 * k, 0, -30 * k),
    }


def charge_wind(t, u):
    k = ease(t / 0.26)
    rake = math.sin(math.pi * clamp((t - 0.04) / 0.3))         # one scrape of the right forepaw: out, then dragged back
    P = _crouch(k)
    P['foot_FR'] = foot_world('FR', kf(t, [(0, 0.0), (0.08, 1.6), (0.32, -1.5)]), 0, 1.4 * math.sin(math.pi * clamp(t / 0.1)))
    P['pawrot_FR'] = (0, 30 * rake, 0)
    P['head'] = add(P['head'], (0, 0, -4 * rake))
    return plant(P)


CH_T = 9 / FPS
CH_STRIDE = 9.0


def charge_run(t, u):
    P = {}
    for L in LEGS:
        dx, dz, pp = gait(u, -RPHASE[L], 0.35, CH_STRIDE, 2.6)
        P['foot_' + L] = foot_world(L, dx, 0, dz)
        P['pawrot_' + L] = (0, pp * 1.3, 0)
    rock = S(u + 0.15)
    P.update({
        'body_loc': (0.6, 0, -1.3 + 0.5 * C(u + 0.3)),
        'body': (0, 4 + 5 * rock, 0),
        'spine': (0, 3 - 4 * S(u + 0.3), 0),
        'neck': (0, 10 - 3 * S(u + 0.4), 0),
        'head': (3 * S(u), 14 + 4 * S(u + 0.5), 0),
        'jaw': (0, 8 + 5 * S(u), 0),
        'ear_L': (-38 + 12 * S(u + 0.3), 0, 0), 'ear_R': (38 - 12 * S(u + 0.3), 0, 0),
        'tail1': (0, 26, 5 * S(u)), 'tail2': (0, 10, 8 * S(u - 0.1)), 'tail3': (0, 6, 12 * S(u - 0.2)),
        'coat_loc': (-0.7, 0, 0.2 * C(u)),
        'slug_loc': (2.6 * S(u), 0, 0),
        'wing_L': (4 + 8 * S(u), 0, 40), 'wing_R': (-4 - 8 * S(u), 0, -40),     # swept right back
    })
    return P


def _touchdown():
    """Feet reaching the ground, legs long: where a fall or a leap ends and `land` begins."""
    P = {
        'body_loc': (0, 0, 0.7),
        'body': (0, 4, 0),
        'neck': (0, -6, 0),
        'head': (0, -8, 0),
        'jaw': (0, 22, 0),
        'ear_L': (40, 0, 0), 'ear_R': (-40, 0, 0),
        'tail1': (0, 34, 0), 'tail2': (0, 18, 0), 'tail3': (0, 10, 0),
        'coat_loc': (0, 0, 1.0),
    }
    P.update(wings(flap=40, fold=-6))
    return plant(P)


def charge_leap(t, u):
    tuck = math.sin(math.pi * clamp(u / 0.85)) ** 1.2
    P = {
        'body_loc': (0.5 * tuck, 0, kf(u, [(0, -1.0), (0.18, 1.0), (0.5, 0.3), (0.85, 0.7)])),
        'body': (0, kf(u, [(0, -8), (0.2, -22), (0.5, -4), (0.75, 12), (1.0, 4)]), 0),
        'spine': (0, kf(u, [(0, -4), (0.5, 4), (1.0, 0)]), 0),
        'neck': (0, kf(u, [(0, 4), (0.5, 8), (1.0, -6)]), 0),
        'head': (0, kf(u, [(0, 6), (0.5, 10), (1.0, -8)]), 0),
        'jaw': (0, 10 + 12 * tuck, 0),
        'ear_L': (kf(u, [(0, -30), (0.5, 10), (1.0, 40)]), 0, 0), 'ear_R': (kf(u, [(0, 30), (0.5, -10), (1.0, -40)]), 0, 0),
        'tail1': (0, kf(u, [(0, -10), (0.5, 20), (1.0, 34)]), 0), 'tail2': (0, 18 * u, 0), 'tail3': (0, 10 * u, 0),
        'coat_loc': (-0.6 * tuck, 0, kf(u, [(0, -0.4), (0.5, 0.2), (1.0, 1.0)])),
    }
    P.update(wings(flap=kf(u, [(0, -10), (0.25, 46), (0.6, 10), (1.0, 40)]), fold=kf(u, [(0, 20), (0.3, -8), (1.0, -6)])))
    for L in LEGS:
        fr = FRONTNESS[L[0]]
        if fr > 0.6:      # front legs: off the ground first, reaching ahead, then down for the landing
            dx = kf(u, [(0, 0.5), (0.3, 2.2), (0.6, 1.4), (0.9, 0.0)])
            dz = kf(u, [(0, 0.0), (0.12, 2.6), (0.5, 3.2), (0.9, 0.0)])
        else:             # hind (and inner) legs: push, trail, tuck, then down
            dx = kf(u, [(0, 0.0), (0.2, -2.4), (0.55, 1.2), (0.9, 0.0)])
            dz = kf(u, [(0, 0.0), (0.2, 0.4), (0.5, 2.8), (0.9, 0.0)])
        P['foot_' + L] = foot_world(L, dx, 0, dz)
        P['pawrot_' + L] = (0, 30 * tuck * (1 if fr > 0.6 else -0.6), 0)
    return mix(P, _touchdown(), ease((u - 0.85) / 0.15)) if u > 0.85 else P


# Zoomies (haste, wind 0): a quick buck and shake-off: the front hops, then the rump kicks up, head tossing; back at
# rest by 0.45.
def haste(t, u):
    front = math.sin(math.pi * clamp(t / 0.22))
    rear = math.sin(math.pi * clamp((t - 0.14) / 0.26))
    wag = math.sin(t * 2 * math.pi * 9) * math.sin(math.pi * clamp(t / 0.45))
    P = {
        'body_loc': (0.4 * front, 0, 0.5 * front + 0.7 * rear),
        'body': (6 * wag, -9 * front + 10 * rear, 0),
        'spine': (-5 * wag, -4 * front + 3 * rear, 0),
        'neck': (0, -10 * front + 6 * rear, 6 * wag),
        'head': (8 * wag, -14 * front + 8 * rear, 8 * wag),
        'jaw': (0, 14 * front, 0),
        'ear_L': (-24 * wag + 20 * front, 0, 0), 'ear_R': (-24 * wag - 20 * front, 0, 0),
        'tail1': (0, 30 * rear + 10 * front, 14 * wag), 'tail2': (0, 16 * rear, 18 * wag), 'tail3': (0, 8 * rear, 24 * wag),
        'coat': (-6 * wag, 0, 0),
        'coat_loc': (0, 0, 0.4 * rear),
        'wing_L': (30 * front - 8 * wag, 0, -6 * front), 'wing_R': (-30 * front - 8 * wag, 0, 6 * front),
    }
    for L in LEGS:
        fr = FRONTNESS[L[0]]
        up = front * fr + rear * (1 - fr)
        P['foot_' + L] = foot_world(L, 0.4 * up * (fr * 2 - 1), 0, 1.5 * up)
        P['pawrot_' + L] = (0, 22 * up * (fr * 2 - 1), 0)
    return P


# Pinned by a ballista bolt (b.pinned): a 0.8 s loop of heaving against it, twice a loop, the forepaws scrabbling for
# grip, the head thrashing from side to side, the tail lashing.
PIN_T = 24 / FPS


def pinned(t, u):
    heave = S(u * 2)
    P = {
        'body_loc': (0.9 * heave, 0.4 * S(u), -1.1 + 0.3 * C(u * 2)),
        'body': (4 * S(u), -2 + 3 * heave, 5 * S(u + 0.1)),
        'spine': (-6 * S(u + 0.2), -3 * heave, -7 * S(u + 0.15)),
        'neck': (0, -8 + 4 * heave, 14 * S(u + 0.3)),
        'head': (8 * S(u + 0.4), -12 + 6 * heave, 16 * S(u + 0.45)),
        'jaw': (0, 24 + 10 * C(u * 2), 0),
        'ear_L': (-20 + 20 * S(u * 2 + 0.2), 0, 0), 'ear_R': (20 - 20 * S(u * 2 + 0.7), 0, 0),
        'tail1': (0, 12, 30 * S(u * 2)), 'tail2': (0, 6, 30 * S(u * 2 - 0.12)), 'tail3': (0, 4, 34 * S(u * 2 - 0.24)),
        'coat': (3 * S(u + 0.3), 0, 0),
        'slug_loc': (1.5 * heave, 0, 0),
        'wing_L': (20 + 24 * S(u * 2), 0, 6), 'wing_R': (-20 - 24 * S(u * 2 + 0.5), 0, -6),
    }
    for L in LEGS:
        if L[0] in 'FN':     # scrabbling: short quick slipping steps, left and right in turn
            dx, dz, pp = gait(u * 2, 0.0 if SIDE[L] > 0 else 0.5, 0.5, 3.4, 1.7)
            P['foot_' + L] = foot_world(L, dx + 0.6, 0.5 * SIDE[L], dz)
            P['pawrot_' + L] = (0, pp, 0)
        else:
            P['foot_' + L] = foot_world(L, -0.9, 0.9 * SIDE[L], 0)
    return P


# Stunned (b.stunT): a 1.6 s loop: legs splayed, sagging, the head lolling round in a slow circle, jaw slack, ears and
# tail limp.
STUN_T = 48 / FPS


def stunned(t, u):
    P = {
        'body_loc': (0.3 * C(u), 0.7 * S(u), -1.0 + 0.15 * S(u * 2)),
        'body': (4 * S(u), 2, 2 * C(u)),
        'spine': (3 * S(u + 0.1), 3, 3 * C(u + 0.1)),
        'neck': (6 * S(u + 0.15), 10 + 4 * C(u), 9 * C(u + 0.15)),
        'head': (12 * S(u + 0.25), 16 + 6 * C(u + 0.1), 12 * C(u + 0.25)),
        'jaw': (0, 16 + 4 * S(u * 2), 0),
        'ear_L': (-24 + 6 * S(u + 0.3), 0, 0), 'ear_R': (24 + 6 * S(u + 0.3), 0, 0),
        'tail1': (0, -18, 8 * S(u + 0.4)), 'tail2': (0, -12, 10 * S(u + 0.5)), 'tail3': (0, -8, 12 * S(u + 0.6)),
        'coat_loc': (0, 0, -0.5),
        'wing_L': (-26 + 4 * S(u), 0, 16), 'wing_R': (26 + 4 * S(u), 0, -16),
    }
    return plant(P, spread=1.0, fore=0.6)


# Drop-in (g.entering: b.z 90 -> 0 in 0.85 s). `fall` is a 0.4 s loop for the air: belly down, legs spread and
# paddling, ears, tail and fur streaming up, mouth wide. `land` (0.6 s) starts as the feet touch (b.z = 0): squashes
# flat by 0.07, legs splayed, bounces once and is back at rest at 0.55. It also follows charge_leap.
FALL_T = 12 / FPS


def fall(t, u):
    P = {
        'body_loc': (0, 0, 0.6 + 0.2 * S(u)),
        'body': (4 * S(u), 7 + 3 * S(u + 0.25), 0),
        'spine': (-3 * S(u), -4, 0),
        'neck': (0, -10, 4 * S(u)),
        'head': (4 * S(u + 0.2), -16 + 3 * S(u * 2), 5 * S(u + 0.1)),
        'jaw': (0, 34 + 6 * S(u * 2), 0),
        'ear_L': (46 + 10 * S(u * 2), 0, 0), 'ear_R': (-46 - 10 * S(u * 2 + 0.3), 0, 0),
        'tail1': (0, 36, 8 * S(u * 2)), 'tail2': (0, 22, 12 * S(u * 2 - 0.1)), 'tail3': (0, 14, 16 * S(u * 2 - 0.2)),
        'coat_loc': (0, 0, 1.5 + 0.2 * S(u * 2)),
        'wing_L': (44 + 16 * S(u * 2), -8, -6), 'wing_R': (-44 - 16 * S(u * 2 + 0.5), -8, 6),
    }
    for L in LEGS:
        fr = FRONTNESS[L[0]] * 2 - 1
        ph = (0.0 if SIDE[L] > 0 else 0.5) + (0.0 if fr > 0 else 0.25)
        P['foot_' + L] = foot_world(L, 1.6 * fr + 1.0 * S(u + ph), 1.8 * SIDE[L], 1.8 + 0.9 * C(u + ph))
        P['pawrot_' + L] = (0, 25 * S(u + ph), 0)
    return P


def land(t, u):
    z = kf(t, [(0, 0.7), (0.07, -2.7), (0.24, 0.4), (0.4, -0.25), (0.55, 0.0)])
    sq = kf(t, [(0, 0.0), (0.07, 1.0), (0.24, 0.25), (0.4, 0.2), (0.55, 0.0)])
    P = {
        'body_loc': (0, 0, z),
        'body': (0, 3 * sq, 0),
        'spine': (0, 6 * sq, 0),
        'neck': (0, 12 * sq, 0),
        'head': (0, 16 * sq, 0),
        'jaw': (0, 18 * sq, 0),
        'ear_L': (kf(t, [(0, 40), (0.1, -30), (0.3, 10), (0.55, 0)]), 0, 0),
        'ear_R': (kf(t, [(0, -40), (0.1, 30), (0.3, -10), (0.55, 0)]), 0, 0),
        'tail1': (0, kf(t, [(0, 34), (0.1, -24), (0.3, 8), (0.55, 0)]), 0),
        'tail2': (0, kf(t, [(0, 18), (0.12, -14), (0.32, 5), (0.55, 0)]), 0),
        'tail3': (0, kf(t, [(0, 10), (0.14, -10), (0.34, 4), (0.55, 0)]), 0),
        'coat_loc': (0, 0, kf(t, [(0, 1.0), (0.12, -0.9), (0.3, 0.25), (0.55, 0)])),   # the fur lands after the body
        'coat_tuck': kf(t, [(0, 1.0), (0.12, 1.12), (0.4, 1.0)]),
    }
    fl = kf(t, [(0, 40), (0.1, -22), (0.3, 6), (0.55, 0)])
    P.update(wings(flap=fl, fold=kf(t, [(0, -6), (0.3, 6), (0.55, 0)])))
    return plant(P, spread=1.4 * sq, fore=1.1 * sq)


# Carrying something in the jaws (b.carry): `carry` is the walk and `carry_idle` the idle with the head held high and
# steady and the jaw clamped at a fixed gape (CARRY_JAW degrees), so the thing can ride the mouth bone. Same lengths and
# phases as walk and idle, so the engine can swap them at the same clip time.
CARRY_JAW = 15


def carry(t, u):
    P = walk(t, u)
    P['neck'] = (0, -9 + 1.2 * S(u * 2 + 0.25), 2 * S(u + 0.2))
    P['head'] = (1 * S(u + 0.3), -9 - 1.2 * S(u * 2 + 0.1), 1.5 * S(u + 0.4))
    P['jaw'] = (0, CARRY_JAW, 0)
    return P


def carry_idle(t, u):
    P = idle(t, u)
    b = S(u)
    P['neck'] = (0, -7 + 1.0 * b, 2 * S(u + 0.15))
    P['head'] = (1 * S(u + 0.15), -7 + 1.0 * S(u * 2 + 0.3), 2.5 * S(u + 0.15))
    P['jaw'] = (0, CARRY_JAW, 0)
    return P


make_clip('idle', 2.4, idle, loop=True, note='One slow breath, a look around, a left-ear flick at about 1.5-1.8 s, a lazy tail sway.')
make_clip('walk', WALK_T, walk, loop=True, note='Four-beat walk with no foot sliding at 23 px/s (BOSS_SPEED): one cycle covers 13.8 px. Play at timeScale = speed / 23.')
make_clip('swipe', 0.5, swipe, hit=SW_WIND, note='The right forepaw rears up and out (0-0.12), then rakes across the front right to left; dead ahead at the hit; swept through by 0.36; at rest by 0.5.')
make_clip('stomp', 1.3, stomp, hit=ST_WIND, note='Rears up on the hind legs (0-0.55), hangs and trembles, drops; both forepaws land at the hit, squash through the 0.2 dur; settles by 1.3.')
make_clip('breath', 2.4, breath, hit=BR_WIND, note='Inhale (0-0.45); fire from 0.45 to 2.15 with the head thrust forward and the jaw wide; closes by 2.4.')
make_clip('roar', 1.0, roar, hit=RO_WIND, note='Gathers low (0-0.35), throws the head up with the jaw wide and shakes it to 0.8; settles by 1.0.')
make_clip('shake', SH_DUR, shake, loop=True, hit=0.0, note='Wet-dog shimmy that throws the rider: starts and ends at rest, so it can repeat every Space press.')
make_clip('hit', 0.35, hit, note='A flinch: peak at 0.05, at rest by 0.33.')
make_clip('evade_run', RUN_T, evade_run, loop=True, note='The sulky bounding gallop home on EVADE, authored at 25.3 px/s (15.2 px a cycle).')
make_clip('death', 1.8, death, note='Staggers, sags, flops onto its right side; the last frame is the corpse pose (clamp).')
make_clip('tail', 0.75, tail, hit=TL_WIND, note='Tail Sweep, even strikes: cocks the tail to the left (0-0.15), whips it across behind to the right, dead astern at the hit; holds to 0.5, at rest by 0.75. Re-enter at 0.15 with tail_b.')
make_clip('tail_b', 0.75, tail_b, hit=TL_WIND, note='Tail Sweep, odd strikes: the mirror image of tail. tail(0.46) = tail_b(0.15) and the reverse.')
make_clip('summon', 1.0, summon, hit=SU_WIND, note='Call Adds: forepaws up (0-0.36), stamped down at the hit, bellows at the ground ahead with the tail up to 0.8; at rest by 1.0.')
make_clip('beam_wind', BM_WIND, beam_wind, hit=BM_WIND, note='Lightning Beam charge: braces low, chin tucked, trembling harder; snaps into the firing pose over 0.72-0.9. Its last frame is beam_hold frame 0.')
make_clip('beam_hold', 0.4, beam_hold, loop=True, note='Lightning Beam firing (loop while b.act.fired, 1.4 s): head thrust forward and level, jaw wide, shuddering. The beam starts at the mouth bone.')
make_clip('ice', 0.65, ice, hit=IC_WIND, note='Ice Floor: the left forepaw lifts and stamps at the hit, head dipping to it; leans on it through the 0.2 dur; at rest by 0.65.')
make_clip('charge_wind', CH_WIND, charge_wind, hit=CH_WIND, note='Stun Charge wind-up: sinks back on the haunches, horns down, one rake of the right forepaw. Hold the last frame if the run starts late.')
make_clip('charge_run', CH_T, charge_run, loop=True, note='Stun Charge run (out and back), a flat-out gallop for 150 px/s; the feet do not lock to the ground at that speed.')
make_clip('charge_leap', 0.5, charge_leap, note='The leap home (last level). Normalised: clip time = 0.5 * leap progress (b.act.jt / T); the engine lifts the model by b.act.z. Ends in the first pose of land.')
make_clip('haste', 0.45, haste, hit=0.0, note='Zoomies: a quick buck and shake-off, at rest by 0.45. Can be layered or played once on cast.')
make_clip('pinned', PIN_T, pinned, loop=True, note='Pinned by a ballista bolt: heaving and scrabbling against it, head thrashing.')
make_clip('stunned', STUN_T, stunned, loop=True, note='Stunned (b.stunT): splayed and sagging, the head lolling in a slow circle.')
make_clip('fall', FALL_T, fall, loop=True, note='Dropping in from the sky (while b.z > 0): belly down, legs paddling, fur and ears streaming up.')
make_clip('land', 0.6, land, hit=0.0, note='Touchdown (start it when b.z reaches 0, and after charge_leap): flat by 0.07, one bounce, at rest by 0.55.')
make_clip('carry', WALK_T, carry, loop=True, note='Walk while carrying something in the jaws: same cycle as walk, head high and steady, jaw clamped at 15 degrees.')
make_clip('carry_idle', 2.4, carry_idle, loop=True, note='Idle while carrying: same cycle as idle, jaw clamped at 15 degrees.')
for c in CLIPS:
    print('clip', c['name'], c['seconds'], c['frames'], 'loop' if c['loop'] else '', c['hit'])

# ------------------------------------------------------------------------------------------------ export

LEG_BONES = {p: ['leg_%s%s_up' % (p, s) for s in 'LR'] for p in PAIRS}
arm['rig'] = {
    'version': 2,
    'default': ','.join(DEFAULT_LOOK),
    'mouth': {str(i): 'mouth_%d' % i for i in range(len(boss_parts.SLOTS['head']))},
    'long_neck': {'neck': 3, 'bone': 'head', 'copy_position_of': 'head_long'},
    'legs': {str(j): ','.join(boss_parts.LEG_SETS[j]) for j in range(3)},
    'clips': {c['name']: {'len': round(c['seconds'], 4), 'loop': 1 if c['loop'] else 0,
                          'hit': -1.0 if c['hit'] is None else float(c['hit'])} for c in CLIPS},
    'carry_jaw_deg': CARRY_JAW,
}
for tr in arm.animation_data.nla_tracks:
    tr.mute = False
bpy.ops.object.select_all(action='DESELECT')
arm.select_set(True)
for ob in OBJECTS.values():
    ob.select_set(True)
bpy.context.view_layer.objects.active = arm
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT, export_format='GLB', use_selection=True,
    export_yup=True, export_apply=False, export_materials='EXPORT',
    export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_normals=True, export_texcoords=False,
    export_animations=True, export_skins=True, export_animation_mode='ACTIONS', export_force_sampling=True,
    export_frame_step=1, export_optimize_animation_size=True, export_anim_single_armature=True,
    export_reset_pose_bones=True, export_morph=False, export_extras=True)
RAW_SIZE = os.path.getsize(OUT)


def strip_glb(path, rot, loc, scl):
    """Drops the animation channels nothing keys (the exporter writes a constant translation and scale track for every
    bone in every clip) and the buffer data only they used. What stays: rotation for the bones in `rot`, translation
    for `loc`, scale for `scl`. So the engine may move any other bone itself (the Long neck moves `head`) and the mixer
    leaves it alone."""
    data = open(path, 'rb').read()
    jlen = struct.unpack_from('<I', data, 12)[0]
    js = json.loads(data[20:20 + jlen].decode('utf8'))
    off = 20 + jlen
    blen = struct.unpack_from('<I', data, off)[0]
    blob = data[off + 8:off + 8 + blen]
    names = [n.get('name') for n in js['nodes']]
    keep = {'rotation': set(rot), 'translation': set(loc), 'scale': set(scl)}
    dropped = 0
    for a in js.get('animations', []):
        ch = [c for c in a['channels'] if names[c['target']['node']] in keep.get(c['target']['path'], ())]
        dropped += len(a['channels']) - len(ch)
        used = sorted({c['sampler'] for c in ch})
        idx = {s: i for i, s in enumerate(used)}
        a['samplers'] = [a['samplers'][s] for s in used]
        for c in ch:
            c['sampler'] = idx[c['sampler']]
        a['channels'] = ch
    used = set()
    for m in js['meshes']:
        for p in m['primitives']:
            used.add(p['indices'])
            used.update(p['attributes'].values())
    for s in js.get('skins', []):
        used.add(s['inverseBindMatrices'])
    for a in js.get('animations', []):
        for s in a['samplers']:
            used.update((s['input'], s['output']))
    amap = {old: new for new, old in enumerate(sorted(used))}
    for m in js['meshes']:
        for p in m['primitives']:
            p['indices'] = amap[p['indices']]
            p['attributes'] = {k: amap[v] for k, v in p['attributes'].items()}
    for s in js.get('skins', []):
        s['inverseBindMatrices'] = amap[s['inverseBindMatrices']]
    for a in js.get('animations', []):
        for s in a['samplers']:
            s['input'], s['output'] = amap[s['input']], amap[s['output']]
    js['accessors'] = [js['accessors'][i] for i in sorted(used)]
    bvs = sorted({a['bufferView'] for a in js['accessors']})
    bmap = {old: new for new, old in enumerate(bvs)}
    out = bytearray()
    views = []
    for old in bvs:
        v = dict(js['bufferViews'][old])
        while len(out) % 4:
            out.append(0)
        o = v.get('byteOffset', 0)
        v['byteOffset'] = len(out)
        out += blob[o:o + v['byteLength']]
        views.append(v)
    for a in js['accessors']:
        a['bufferView'] = bmap[a['bufferView']]
    js['bufferViews'] = views
    while len(out) % 4:
        out.append(0)
    js['buffers'][0]['byteLength'] = len(out)
    jb = json.dumps(js, separators=(',', ':')).encode('utf8')
    jb += b' ' * (-len(jb) % 4)
    total = 12 + 8 + len(jb) + 8 + len(out)
    with open(path, 'wb') as fh:
        fh.write(struct.pack('<4sII', b'glTF', 2, total))
        fh.write(struct.pack('<I4s', len(jb), b'JSON'))
        fh.write(jb)
        fh.write(struct.pack('<I4s', len(out), b'BIN\0'))
        fh.write(bytes(out))
    return dropped


dropped = strip_glb(OUT, KEYED, LOC_BONES, ['coat'])
SIZE = os.path.getsize(OUT)
print('wrote', OUT, SIZE, '(exporter wrote %d; dropped %d constant channels)' % (RAW_SIZE, dropped))
if BLEND:
    bpy.ops.wm.save_as_mainfile(filepath=BLEND)
if FAILED:
    print('FAILED PARTS', FAILED)

# ------------------------------------------------------------------------------------------------ README

BONE_NOTES = {
    'root': 'at the origin. Only `death` rotates and moves it.',
    'body': 'hips. Pivots at the haunches, so `stomp` rears up about the back legs.',
    'spine': 'chest and shoulders',
    'neck': '',
    'head': 'For Long neck (neck 3) the engine copies the position of `head_long` onto it (see docs/boss-rig.md).',
    'jaw': 'lower jaw. Opening tips it down.',
    'mouth': 'not a deform bone: the default snout\'s mouth tip (same place as `mouth_0`; kept for the demo engine).',
    'ear_L': 'droopy ears (`ear_R` mirrors)',
    'tail1': '`tail1` > `tail2` > `tail3`',
    'coat': 'the outer half of each fur lock rides it partly; moves in `death`, `walk`, `shake`, `fall`, `land` and a few more. The engine never touches it.',
    'wing_L': 'wings (back 4), hinged on top of the shoulders; rest = half open. Keyed in most clips (`wing_R` mirrors).',
    'slug': 'the slug foot of legs 3 (None): slides fore and aft in `walk`, `evade_run`, `charge_run`, `pinned`.',
    'head_long': 'not a deform bone, never animated: where `head` goes for Long neck.',
}


def fmt(v, n=2):
    return '(' + ', '.join(('%.' + str(n) + 'f') % x for x in v) + ')'


def write_readme(path):
    L = []
    w = L.append
    w('# boss.glb: the modular forest beast')
    w('')
    w('Written by `the-endgame-is-3d/blender/boss.py` on every build; do not edit by hand. Nothing in the GLB was made by')
    w('hand. The rig, the plug-in interface for look options, the attachment frames and what the engine must do are in')
    w('`the-endgame-is-3d/docs/boss-rig.md`.')
    w('')
    w('File: %d bytes (%.0f KB). %d meshes, %d bones (%d deform), %d clips.'
      % (SIZE, SIZE / 1024, len(INFO), len(BONES), len(DEFORM), len(CLIPS)))
    w('')
    w('## Rebuild and preview')
    w('')
    w('```')
    w('"C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" --background --factory-startup --python the-endgame-is-3d/blender/boss.py [-- --out <glb>]')
    w('"C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" --background --factory-startup --python the-endgame-is-3d/blender/boss_preview.py -- --out <dir> [--only turn,slots,poses,legs,game,report] [--look head=2,legs=1,cow=1]')
    w('```')
    w('')
    w('## Meshes')
    w('')
    w('Every mesh is skinned to the one armature `Boss`. Show `core` plus, for each slot, the mesh whose index is')
    w('`look[slot]`; a `limbs_*` mesh also carries `__legs<j>` and shows only when `j == look.legs`. Units: 1 = 1 world px;')
    w('the boss faces +X, Blender +Z up, its left is Blender +Y (three -Z).')
    w('')
    dt = sum(INFO[n]['tris'] for n in DEFAULT_LOOK if n in INFO)
    w('Default look (%s): **%d triangles** (budget 9000).' % (', '.join('`%s`' % n for n in DEFAULT_LOOK), dt))
    w('')
    w('| mesh | triangles | materials | bones it rides | size x, y, z | built by |')
    w('|---|---|---|---|---|---|')
    order = ['core'] + [n for n in INFO if n != 'core']
    order.sort(key=lambda n: (0, 0, 0) if n == 'core' else (
        1 + boss_parts.ORDER.index(INFO[n]['props']['slot']), INFO[n]['props']['index'], INFO[n]['props'].get('legs', 0)))
    for n in order:
        i = INFO[n]
        bones = i['bones'] if len(i['bones']) <= 8 else i['bones'][:7] + ['... (%d)' % len(i['bones'])]
        size = ' x '.join('%.1f' % (i['hi'][k] - i['lo'][k]) for k in range(3))
        flag = ''
        if n not in DEFAULT_LOOK and i['tris'] > 1200:
            flag = ' **over the 1200 budget**'
        if i['props'].get('placeholder'):
            flag += ' (placeholder)'
        w('| `%s` | %d%s | %s | %s | %s | %s |' % (n, i['tris'], flag, ' '.join(i['mats']), ' '.join(bones), size,
                                                i['source']))
    missing = [n for n in boss_parts.ALL_NAMES if n not in INFO and not any(k.startswith(n + '__') for k in INFO)]
    w('')
    w('Not in this build (the engine must cope with a missing mesh): %s.'
      % (', '.join('`%s`' % n for n in missing) or 'none'))
    w('`horns_3_none` never exists (it is nothing).')
    w('')
    w('### Materials')
    w('')
    w('Base colour is `baseColorFactor`; `COLOR_0` is a shade multiplier three multiplies in. `fur` and `fur_spot` are the')
    w('same colour: for Cow Skin tint `fur` to the white coat and `fur_spot` to the patch colour; otherwise tint both to')
    w('the coat.')
    w('')
    w('| material | colour | used by |')
    w('|---|---|---|')
    for m in MAT_LIST:
        users = [n for n in order if m.name in INFO[n]['mats']]
        if users:
            u = users if len(users) <= 6 else users[:5] + ['... (%d meshes)' % len(users)]
            w('| `%s` | %s | %s |' % (m.name, m['base_hex'], ' '.join(u)))
    w('')
    w('## Bones (%d)' % len(BONES))
    w('')
    w('Rest positions in GLB units, Blender axes (three: x, z, -y).')
    w('')
    w('| bone | parent | head (x, y, z) | notes |')
    w('|---|---|---|---|')
    for nm, h, t, p in BONES:
        if nm.endswith('_R') or re.search(r'_[FBMNO]R(_|$)', nm):
            continue
        pos = arm_data.bones[nm].head_local
        note = BONE_NOTES.get(nm, '')
        if nm.startswith('mouth_'):
            i = int(nm[6:])
            note = 'not a deform bone: the mouth tip of head %d (%s)%s' % (
                i, boss_parts.SLOTS['head'][i], '' if i in MOUTHS else '; that head is not built yet, so the default tip')
        m = re.match(r'(leg|paw)_([FBMNO])L', nm)
        if m:
            pair = m.group(2)
            note = {'F': 'front pair (all leg counts); the right one swipes', 'B': 'back pair (all leg counts)',
                    'M': 'middle pair of six legs', 'N': 'second pair of eight legs',
                    'O': 'third pair of eight legs'}[pair] + '; `%s` mirrors' % other_side(nm)
        w('| `%s` | %s | %s | %s |' % (nm, p or 'none', fmt(pos), note))
    w('')
    w('L means the boss\'s left, Blender +Y; every `_L` / `*L_*` bone has an `_R` twin at -Y.')
    w('')
    w('## Clips (%d)' % len(CLIPS))
    w('')
    w('Keyed every frame at 30 fps, exported sampled, linear. In place: the root does not travel. Every clip has a')
    w('rotation track for every animated bone (all ten legs, wings, slug), translation only for `root`, `body`, `coat`,')
    w('`slug` and scale only for `coat`; no other translation or scale tracks exist. Hit = seconds from the start of the')
    w('clip to the moment the ability lands (`wind` in world.js ABIL).')
    w('')
    w('| clip | length | loop | hit | what |')
    w('|---|---|---|---|---|')
    for c in CLIPS:
        w('| `%s` | %.3f s (%d f) | %s | %s | %s |' % (c['name'], c['seconds'], c['frames'], 'yes' if c['loop'] else 'no',
                                                    '-' if c['hit'] is None else '%.2f' % c['hit'], c['note']))
    w('')
    w('## Attachment frames')
    w('')
    w('Design units (what plug-ins author in) and GLB units at rest.')
    w('')
    w('| what | design | GLB |')
    w('|---|---|---|')
    hw = {'head': 1}
    rows = [
        ('neck seam centre (radius %.2f / %.2f)' % (NECK_RING[2], NECK_RING[2] * GS), NECK_RING[1], body_w(NECK_RING[1])),
        ('head pivot (`head` bone)', HPIV, hw),
        ('long-neck head pivot (`head_long`)', HPIV + LONG, None),
        ('skull centre (radius 3.3 / %.2f)' % (3.3 * HS * GS), HC, hw),
        ('default mouth tip', MOUTH0, hw),
        ('eye centre, left', EYES[0], hw),
        ('horn root, left', (8.7, 2.0, 14.2), hw),
        ('tail root', (-9.4, 0, 10.6), None),
        ('saddle (weak spot) top', MOSS_TOP, None),
        ('wing hinge, left', BH['wing_L'], None),
        ('wing bone tip, left', BT['wing_L'], None),
    ]
    for label, p, ww in rows:
        fin = to_final(p, ww) if label.find('long-neck') < 0 else Vector(p) * GS
        w('| %s | %s | %s |' % (label, fmt(p), fmt(fin)))
    for j in range(3):
        for pw in paws(j):
            if pw.side > 0:
                w('| paw %s, legs %d (size %.2f) | %s | %s |' % (pw.L, j, pw.s, fmt(pw.c), fmt(pw.c * GS)))
    w('')
    with open(path, 'w', encoding='utf8', newline='\n') as fh:
        fh.write('\n'.join(L))
    print('wrote', path)


if README:
    write_readme(README)
