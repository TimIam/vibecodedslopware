# The Endgame is 3D: the nine hero classes.
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender/heroes.py [-- warrior mage ...]
#
# Writes the-endgame-is-3d/assets/hero_<class>.glb, one per class. Every file carries the SAME armature
# ("hero_rig", 10 bones, same names, same rest pose) and the same nine clips, so the engine can treat them
# alike (see assets/README-heroes.md). Units: 1 m = 1 world px, +X forward, +Z up, origin at the feet.
#
# All geometry is built from primitives with bmesh, rigidly skinned (each part follows one bone), so the
# script is fully reproducible. Colours live in material base colours; materials are named by role.

import bpy, bmesh, math, os, sys
from mathutils import Matrix, Vector, Euler, Quaternion

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import eyecap  # noqa: E402
ASSETS = os.path.normpath(os.path.join(HERE, '..', 'assets'))
FPS = 24

# ------------------------------------------------------------------------------------------- palette

def lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c) + (1.0,)

# class colours, exactly the 2D game's PAL entries (art.js) named by CLASS[cls].col (world.js)
CLASS_COL = {
    'warrior': '#a9b4c2', 'priest': '#f2efe2', 'druid': '#e8892e', 'rogue': '#e8d23a', 'berserker': '#d8473a',
    'paladin': '#ee8fbf', 'mage': '#5b8cff', 'warlock': '#a463e0', 'hunter': '#58b84a',
}

# shared role colours (warm, soft, a painted storybook look)
BASE_MATS = {
    'skin': '#f4c7a1', 'blush': '#f19a92', 'eye': '#2b1c18', 'eye_hi': '#ffffff', 'mouth': '#9a3f33',
    'hair': '#6b4428', 'leather': '#7a5233', 'boots': '#5b3b25', 'cloth_dark': '#4a4038', 'metal': '#d3dbe3',
    'gold': '#e9c25a', 'wood': '#9a6a3e', 'leaf': '#6fa84a', 'fur': '#8b6544', 'horn': '#efe3c4',
}
GLOW = {'glow_frost': '#9fe2ff', 'glow_shadow': '#c27bff', 'glow_holy': '#fff0a8', 'glow_nature': '#c8f07a'}

# ------------------------------------------------------------------------------------------- rig

BONES = [  # name, head, tail, parent
    ('root',   (0, 0, 0),         (0, 0, 0.8),        None),
    ('hips',   (0, 0, 1.25),      (0, 0, 2.2),        'root'),
    ('chest',  (0, 0, 2.2),       (0, 0, 3.3),        'hips'),
    ('head',   (0, 0, 3.3),       (0, 0, 5.4),        'chest'),
    ('arm_L',  (0, 1.02, 3.05),   (0, 1.2, 2.35),     'chest'),
    ('hand_L', (0, 1.2, 2.35),    (0, 1.26, 1.7),     'arm_L'),
    ('arm_R',  (0, -1.02, 3.05),  (0, -1.2, 2.35),    'chest'),
    ('hand_R', (0, -1.2, 2.35),   (0, -1.26, 1.7),    'arm_R'),
    ('leg_L',  (0, 0.48, 1.3),    (0, 0.48, 0.3),     'hips'),
    ('leg_R',  (0, -0.48, 1.3),   (0, -0.48, 0.3),    'hips'),
]
BONE_NAMES = [b[0] for b in BONES]
HAND_L = Vector((0.02, 1.27, 1.66))
HAND_R = Vector((0.02, -1.27, 1.66))
HEAD_C = Vector((0, 0, 4.7))
HEAD_S = Vector((1.42, 1.5, 1.38))

# ------------------------------------------------------------------------------------------- mesh builder

class Body:
    def __init__(self):
        self.bm = bmesh.new()
        self.dl = self.bm.verts.layers.deform.verify()
        self.mats = []
        self.frames = [Matrix.Identity(4)]

    # a transform stack, so a weapon can be modelled in its own grip frame
    def push(self, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
        m = Matrix.LocRotScale(Vector(loc), Euler([math.radians(a) for a in rot]), Vector((scale,) * 3))
        self.frames.append(self.frames[-1] @ m)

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
        idx, bi = self.mi(mat), BONE_NAMES.index(bone)
        for f in {f for v in verts for f in v.link_faces}:
            f.material_index = idx
            f.smooth = smooth
        for v in verts:
            v[self.dl][bi] = 1.0

    def sphere(self, c, s, mat, bone, seg=(12, 8), rot=(0, 0, 0), cut=None, thick=0.0, smooth=True, on=None):
        s = (s, s, s) if isinstance(s, (int, float)) else s
        m = self.M @ Matrix.LocRotScale(Vector(c), Euler([math.radians(a) for a in rot]), Vector(s))
        bm2 = bmesh.new()
        eyecap.unit(bm2, seg, on)
        if cut:   # cut(v) on the unit sphere -> True to remove that vertex (opens hoods, helmets)
            bmesh.ops.delete(bm2, geom=[v for v in bm2.verts if cut(v.co)], context='VERTS')
            if thick:
                bmesh.ops.solidify(bm2, geom=bm2.faces[:], thickness=thick)
        bm2.transform(m) if False else None
        for v in bm2.verts:
            v.co = m @ v.co
        self.merge(bm2, mat, bone, smooth)

    def merge(self, bm2, mat, bone, smooth=True):
        me = bpy.data.meshes.new('tmp')
        bm2.to_mesh(me)
        bm2.free()
        n0 = len(self.bm.verts)
        self.bm.from_mesh(me)
        bpy.data.meshes.remove(me)
        self.bm.verts.ensure_lookup_table()
        self.tag(self.bm.verts[n0:], mat, bone, smooth)

    def cyl(self, p0, p1, r0, r1, mat, bone, seg=10, smooth=True):
        self.tube([p0, p1], [r0, r1], mat, bone, seg=seg, smooth=smooth)

    def box(self, c, s, mat, bone, rot=(0, 0, 0), smooth=False):
        m = self.M @ Matrix.LocRotScale(Vector(c), Euler([math.radians(a) for a in rot]), Vector(s))
        bm2 = bmesh.new()
        bmesh.ops.create_cube(bm2, size=1.0)
        for v in bm2.verts:
            v.co = m @ v.co
        self.merge(bm2, mat, bone, smooth)

    def tube(self, pts, radii, mat, bone, seg=8, closed=False, smooth=True, flat=1.0):
        """A swept tube through pts (local frame). A radius of 0 at an end makes a point. flat squashes
        the cross-section (blades, leaves, capes)."""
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
                a = 2 * math.pi * k / seg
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
        if not closed:
            if len(rings[0]) > 1:
                bm2.faces.new(list(reversed(rings[0])))
            if len(rings[-1]) > 1:
                bm2.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm2, faces=bm2.faces[:])
        for v in bm2.verts:
            v.co = self.M @ v.co
        self.merge(bm2, mat, bone, smooth)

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

    def leaf(self, p, d, length, width, mat, bone):
        """A pointed leaf / feather / flame from p along direction d."""
        p, d = Vector(p), Vector(d).normalized()
        pts = [p + d * (length * t) for t in (0, 0.3, 0.65, 1.0)]
        self.tube(pts, [0.02, width, width * 0.7, 0], mat, bone, seg=6, flat=0.25)


def hx(y, z, grow=0.0):
    """x of the head's front surface at (y, z), so face features sit on the head."""
    k = 1 - (y / HEAD_S.y) ** 2 - ((z - HEAD_C.z) / HEAD_S.z) ** 2
    return HEAD_S.x * math.sqrt(max(k, 0)) + grow

# ------------------------------------------------------------------------------------------- the shared body

def base_body(B, o):
    """o: per-class options: sleeves, legs, torso, hips, hair, robe, eyes_hidden..."""
    torso = o.get('torso', 'cloth_main')
    # legs + boots
    for s, bone in ((1, 'leg_L'), (-1, 'leg_R')):
        B.cyl((0, 0.48 * s, 1.35), (0, 0.5 * s, 0.42), 0.31, 0.28, o.get('legs', 'cloth_dark'), bone, seg=8)
        B.sphere((0.2, 0.5 * s, 0.28), (0.56, 0.37, 0.3), o.get('boots', 'boots'), bone, seg=(10, 6))
    # hips and chest: a soft egg
    B.sphere((0, 0, 1.6), (0.95, 1.0, 0.72), o.get('hips', torso), 'hips', seg=(12, 6))
    B.sphere((0, 0, 2.55), (0.93, 0.98, 0.98), torso, 'chest', seg=(12, 8))
    B.cyl((0, 0, 1.92), (0, 0, 2.12), 1.0, 0.99, o.get('belt', 'leather'), 'hips', seg=14)
    # arms: shoulder ball, sleeve, forearm, mitten hand
    for s, a, h in ((1, 'arm_L', 'hand_L'), (-1, 'arm_R', 'hand_R')):
        sl = o.get('sleeves', torso)
        B.sphere((0, 1.0 * s, 3.0), 0.36, sl, a, seg=(10, 6))
        B.cyl((0, 1.03 * s, 3.0), (0, 1.2 * s, 2.35), 0.31, 0.28, sl, a, seg=8)
        B.cyl((0, 1.2 * s, 2.4), (0, 1.25 * s, 1.85), 0.27, 0.25, o.get('forearm', sl), h, seg=8)
        if o.get('cuffs'):
            B.cyl((0, 1.24 * s, 1.98), (0, 1.25 * s, 1.85), 0.3, 0.3, o['cuffs'], h, seg=8)
        B.sphere((0.02, 1.27 * s, 1.66), (0.33, 0.31, 0.32), o.get('hands', 'skin'), h, seg=(10, 6))
    # head
    B.sphere(HEAD_C, HEAD_S, 'skin', 'head', seg=(16, 10))
    face(B, o)
    if o.get('hair', True):
        hair(B, o)


def face(B, o):
    ez = 4.55
    EK = 0.72   # eye scale: Tim found the eyes too bugged out (2026-12-07), same as the boss
    for s in (1, -1):
        y = 0.52 * s
        B.sphere((hx(y, ez) - 0.07, y, ez), (0.12, 0.25 * EK, 0.36 * EK), 'eye', 'head', seg=(12, 8))
        # the catch-light lies on the eye, the same side on both (one sun)
        B.sphere((hx(y, ez) - 0.07, y, ez), (0.12, 0.25 * EK, 0.36 * EK), 'eye_hi', 'head', on=((0.85, 0.16, 0.42), 19))
        if not o.get('mask'):
            yb = 0.9 * s
            B.sphere((hx(yb, 4.2) - 0.04, yb, 4.2), (0.07, 0.24, 0.13), 'blush', 'head', seg=(8, 5))
    if not o.get('mask'):
        B.sphere((hx(0, 4.08) - 0.02, 0, 4.08), (0.05, 0.13, 0.05), 'mouth', 'head', seg=(6, 4))
        B.sphere((hx(0, 4.35) - 0.03, 0, 4.35), (0.1, 0.12, 0.09), 'skin', 'head', seg=(6, 4))


def hair(B, o):
    st = o.get('hair_style', 'bob')
    hm = 'hair'
    # the cap of hair: an offset sphere, opened over the face
    B.sphere((-0.1, 0, 4.86), (1.5, 1.6, 1.42), hm, 'head', seg=(14, 9),
             cut=lambda v: (v.x > 0.42 and v.z < 0.42) or (v.z < -0.55 and v.x > -0.3) or v.z < -0.88, thick=0.0)
    # bangs: soft lumps along the hairline
    for y, z, r in ((0.0, 5.62, 0.42), (0.52, 5.55, 0.4), (-0.52, 5.55, 0.4), (0.95, 5.3, 0.36), (-0.95, 5.3, 0.36)):
        B.sphere((hx(y, z, -0.15), y, z), (0.3, r, r * 0.85), hm, 'head', seg=(8, 6))
    if st == 'spiky':
        for a in range(-3, 4):
            ang = math.radians(a * 26)
            base = Vector((-0.25 + 0.2 * math.cos(ang), math.sin(ang) * 1.0, 5.8))
            tip = base + Vector((-0.6 - 0.25 * abs(a) * 0.3, math.sin(ang) * 0.9, 0.9 - 0.12 * abs(a)))
            B.tube([base, base.lerp(tip, 0.5), tip], [0.45, 0.3, 0.0], hm, 'head', seg=7)
    if st == 'tuft':
        B.tube([(-0.2, 0, 5.95), (-0.1, 0.1, 6.45), (0.25, 0.15, 6.7)], [0.25, 0.16, 0.0], hm, 'head', seg=6)
    if st == 'pony':
        B.tube([(-1.35, 0, 5.1), (-1.75, 0, 4.6), (-1.8, 0, 3.9)], [0.42, 0.38, 0.0], hm, 'head', seg=8)

# ------------------------------------------------------------------------------------------- props

def sword(B, bone, blade=2.1):
    B.cyl((0, 0, -0.45), (0, 0, 0.35), 0.09, 0.09, 'leather', bone, seg=6)
    B.sphere((0, 0, -0.5), 0.13, 'gold', bone, seg=(6, 4))
    B.box((0, 0, 0.4), (0.22, 0.85, 0.16), 'gold', bone)
    w = 0.2
    B.slab([(-w, 0.45), (w, 0.45), (w, 0.45 + blade * 0.8), (0, 0.45 + blade), (-w, 0.45 + blade * 0.8)], 0.08,
           'metal', bone)


def dagger(B, bone):
    B.cyl((0, 0, -0.3), (0, 0, 0.2), 0.08, 0.08, 'leather', bone, seg=6)
    B.box((0, 0, 0.24), (0.16, 0.5, 0.12), 'gold', bone)
    B.slab([(-0.15, 0.28), (0.15, 0.28), (0.18, 0.8), (0.1, 1.3), (-0.08, 0.85)], 0.07, 'metal', bone)


def axe(B, bone):
    B.cyl((0, 0, -0.55), (0, 0, 1.6), 0.09, 0.08, 'wood', bone, seg=6)
    B.sphere((0, 0, 1.62), 0.12, 'metal', bone, seg=(6, 4))
    # a broad bearded blade forward of the haft (+X), a little spike behind
    out = [(0.0, 0.95), (0.35, 0.9), (0.62, 0.62), (0.85, 0.72), (1.0, 1.05), (1.02, 1.35), (0.92, 1.68),
           (0.7, 1.82), (0.45, 1.6), (0.0, 1.55)]
    B.slab(out, 0.12, 'metal', bone)
    B.slab([(-0.05, 1.1), (-0.05, 1.45), (-0.42, 1.28)], 0.1, 'metal', bone)


def staff(B, bone, top, length_up=2.9, length_down=1.6, gnarl=False):
    pts = [(0, 0, -length_down), (0, 0, 0), (0, 0, length_up)]
    if gnarl:
        pts = [(0, 0, -length_down), (0.06, 0.04, -0.5), (-0.04, 0, 0.6), (0.08, -0.03, 1.6), (0, 0, length_up)]
    B.tube(pts, 0.1, 'wood', bone, seg=6)
    top(B, bone, Vector((0, 0, length_up)))


def round_shield(B, bone):
    # model facing +Z (the shield's front); the caller rotates it onto the arm
    B.cyl((0, 0, -0.1), (0, 0, 0.12), 1.32, 1.3, 'metal', bone, seg=18)
    B.cyl((0, 0, 0.1), (0, 0, 0.2), 1.12, 1.08, 'cloth_main', bone, seg=18)
    B.sphere((0, 0, 0.22), (0.38, 0.38, 0.24), 'gold', bone, seg=(10, 6))
    # a painted emblem: a cross band in the trim colour
    B.box((0, 0, 0.2), (2.0, 0.34, 0.06), 'cloth_trim', bone)
    B.box((0, 0, 0.2), (0.34, 2.0, 0.06), 'cloth_trim', bone)

# ------------------------------------------------------------------------------------------- the classes

def build_warrior(B):
    base_body(B, {'torso': 'cloth_main', 'sleeves': 'metal', 'forearm': 'cloth_main', 'legs': 'cloth_dark',
                  'hands': 'leather', 'belt': 'leather', 'hair': False})
    # breastplate over the tabard and big round pauldrons
    B.sphere((0.08, 0, 2.62), (0.92, 0.95, 0.9), 'metal', 'chest', seg=(12, 8),
             cut=lambda v: v.x < -0.15 or v.z < -0.55)
    for s in (1, -1):
        B.sphere((0, 1.08 * s, 3.18), (0.6, 0.55, 0.42), 'metal', 'chest', seg=(10, 6))
        B.sphere((0, 1.12 * s, 3.12), (0.62, 0.58, 0.3), 'cloth_trim', 'chest', seg=(12, 5))
    # helmet: a dome over the brow with cheek guards, a nose guard and a crest
    B.sphere((-0.05, 0, 4.85), (1.58, 1.64, 1.5), 'metal', 'head', seg=(14, 9),
             cut=lambda v: (v.x > 0.3 and v.z < 0.24) or v.z < -0.5, thick=0.06)
    B.cyl((-0.05, 0, 5.15), (-0.05, 0, 5.32), 1.6, 1.58, 'gold', 'head', seg=18)
    B.box((hx(0, 5.0, 0.12), 0, 4.75), (0.14, 0.2, 0.75), 'metal', 'head')
    crest = [(1.15, 0, 6.0), (0.4, 0, 6.55), (-0.5, 0, 6.6), (-1.3, 0, 6.15), (-1.7, 0, 5.4)]
    B.tube(crest, [0.18, 0.36, 0.38, 0.3, 0.05], 'cloth_trim', 'head', seg=8, flat=0.5)
    # shield on the left arm, sword in the right
    B.push(HAND_L + Vector((0.45, 0.42, 0.35)), (0, 0, 0))
    B.push((0, 0, 0), (-90, 0, 28))   # face out to +Y, turned a little forward
    round_shield(B, 'hand_L')
    B.pop(); B.pop()
    B.push(HAND_R, (0, 62, 0))
    sword(B, 'hand_R')
    B.pop()


def build_priest(B):
    base_body(B, {'torso': 'cloth_main', 'cuffs': 'cloth_trim', 'hair_style': 'bob'})
    # long bell robe from chest to ankles, gold hem, a gold stole down the front
    B.cyl((0, 0, 0.22), (0, 0, 2.6), 1.42, 0.92, 'cloth_main', 'hips', seg=16)
    B.cyl((0, 0, 0.18), (0, 0, 0.42), 1.46, 1.4, 'cloth_trim', 'hips', seg=16)
    for s in (1, -1):
        B.tube([(0.86, 0.32 * s, 3.05), (0.98, 0.36 * s, 2.3), (1.3, 0.4 * s, 0.5)], [0.13, 0.13, 0.13],
               'cloth_trim', 'hips', seg=4, flat=0.3)
    # soft round collar
    B.tube([(0, 0, 3.15), (0, 0, 3.32)], [1.05, 0.9], 'cloth_trim', 'chest', seg=16)
    # a halo floating above
    B.push((-0.15, 0, 6.75), (0, -14, 0))
    B.tube([(0.95 * math.cos(a), 0.95 * math.sin(a), 0) for a in [i * math.pi / 8 for i in range(16)]], 0.1,
           'glow_holy', 'head', seg=6, closed=True)
    B.pop()
    # a short wand with a sun disc
    B.push(HAND_R, (0, 25, 0))
    def sun(B, bone, p):
        B.sphere(p + Vector((0, 0, 0.3)), (0.18, 0.42, 0.42), 'gold', bone, seg=(12, 8))
        B.sphere(p + Vector((0.12, 0, 0.3)), 0.2, 'glow_holy', bone, seg=(8, 6))
        for k in range(8):
            a = k * math.pi / 4
            d = Vector((0, math.cos(a), math.sin(a)))
            B.leaf(p + Vector((0, 0, 0.3)) + d * 0.35, d, 0.35, 0.09, 'gold', bone)
    staff(B, 'hand_R', sun, length_up=1.7, length_down=0.4)
    B.pop()


def build_druid(B):
    base_body(B, {'torso': 'cloth_main', 'legs': 'leather', 'hair_style': 'bob', 'hands': 'skin'})
    # a short skirted tunic
    B.cyl((0, 0, 0.85), (0, 0, 2.0), 1.22, 0.98, 'cloth_main', 'hips', seg=14)
    # a mantle of big leaves round the shoulders
    for k in range(10):
        a = math.radians(-150 + k * 300 / 9)
        p = Vector((0.82 * math.cos(a), 0.92 * math.sin(a), 3.28))
        d = Vector((math.cos(a) * 0.65, math.sin(a) * 0.65, -0.75))
        B.leaf(p, d, 0.95, 0.3, 'leaf', 'chest')
    # antlers of pale wood, branching up and out of the hair
    for s in (1, -1):
        b0 = Vector((-0.1, 0.7 * s, 5.75))
        main = [b0, b0 + Vector((-0.1, 0.35 * s, 0.6)), b0 + Vector((-0.25, 0.85 * s, 1.1)),
                b0 + Vector((-0.2, 1.35 * s, 1.75))]
        B.tube(main, [0.16, 0.13, 0.1, 0.0], 'horn', 'head', seg=6)
        B.tube([main[1], main[1] + Vector((0.3, 0.05 * s, 0.6)), main[1] + Vector((0.35, 0.1 * s, 1.0))],
               [0.11, 0.08, 0.0], 'horn', 'head', seg=5)
        B.tube([main[2], main[2] + Vector((0.1, 0.55 * s, 0.25)), main[2] + Vector((0.15, 0.85 * s, 0.35))],
               [0.09, 0.07, 0.0], 'horn', 'head', seg=5)
    # a crown of little leaves
    for k in range(7):
        a = math.radians(-120 + k * 40)
        p = Vector((-0.05 + 1.35 * math.cos(a), 1.45 * math.sin(a), 5.55))
        B.leaf(p, Vector((math.cos(a) * 0.4, math.sin(a) * 0.4, 0.7)), 0.55, 0.2, 'leaf', 'head')
    # a crooked staff with a leafy, flowering top
    B.push(HAND_R, (0, 12, 0))
    def bloom(B, bone, p):
        for k in range(6):
            a = k * math.pi / 3
            d = Vector((math.cos(a) * 0.9, math.sin(a) * 0.9, 0.5))
            B.leaf(p, d, 0.7, 0.22, 'leaf', bone)
        B.sphere(p + Vector((0, 0, 0.15)), 0.24, 'glow_nature', bone, seg=(8, 6))
    staff(B, 'hand_R', bloom, length_up=3.0, length_down=1.55, gnarl=True)
    B.pop()


def build_rogue(B):
    base_body(B, {'torso': 'cloth_main', 'legs': 'cloth_dark', 'hands': 'leather', 'mask': True, 'hair': False,
                  'belt': 'cloth_dark'})
    # a strap across the chest with a little pouch
    B.tube([(0.84, 0.75, 3.05), (0.95, 0.0, 2.55), (0.82, -0.8, 2.05)], 0.11, 'leather', 'chest', seg=4, flat=0.4)
    B.sphere((0.55, -0.75, 1.75), (0.3, 0.25, 0.28), 'leather', 'hips', seg=(8, 5))
    # a deep hood with a long pointed tail
    B.sphere((-0.12, 0, 4.86), (1.62, 1.68, 1.55), 'cloth_main', 'head', seg=(14, 9),
             cut=lambda v: (v.x > 0.4 and v.z < 0.35 and abs(v.y) < 0.85) or v.z < -0.72, thick=0.08)
    B.tube([(-1.2, 0, 5.4), (-1.95, 0, 5.2), (-2.5, 0, 4.6), (-2.75, 0, 3.8)], [0.75, 0.5, 0.25, 0.0],
           'cloth_main', 'head', seg=8)
    # a dark scarf over nose and mouth
    B.sphere((0.12, 0, 3.9), (1.36, 1.5, 0.5), 'cloth_dark', 'head', seg=(14, 7))
    B.tube([(-1.1, 0.6, 3.8), (-1.6, 0.9, 3.4), (-1.85, 1.0, 2.9)], [0.25, 0.2, 0.0], 'cloth_dark', 'head', seg=5, flat=0.35)
    # a little cape on the shoulders
    B.sphere((-0.15, 0, 3.1), (1.0, 1.12, 0.45), 'cloth_main', 'chest', seg=(14, 6))
    # two daggers, point forward
    for hand, bone, s in ((HAND_R, 'hand_R', -1), (HAND_L, 'hand_L', 1)):
        B.push(hand, (0, 80, 0))
        dagger(B, bone)
        B.pop()


def build_berserker(B):
    base_body(B, {'torso': 'cloth_main', 'sleeves': 'skin', 'hands': 'leather', 'legs': 'cloth_main',
                  'hair_style': 'spiky', 'belt': 'leather'})
    # big fur pauldron on the left shoulder, a strap across the chest
    B.sphere((-0.05, 1.05, 3.2), (0.75, 0.7, 0.55), 'fur', 'chest', seg=(8, 6))
    for k in range(5):
        a = math.radians(-60 + k * 30)
        B.leaf((-0.05 + 0.6 * math.cos(a), 1.2 + 0.2 * math.sin(a), 3.0), (math.cos(a), 0.4, -0.5), 0.55, 0.2, 'fur',
               'chest')
    B.tube([(0.84, 0.75, 3.05), (0.95, 0.0, 2.55), (0.82, -0.8, 2.05)], 0.12, 'leather', 'chest', seg=4, flat=0.4)
    # a headband with trailing tails, and warpaint
    B.cyl((-0.05, 0, 5.12), (-0.05, 0, 5.38), 1.56, 1.55, 'cloth_trim', 'head', seg=18)
    B.tube([(-1.5, 0.1, 5.25), (-2.0, 0.35, 4.95), (-2.3, 0.45, 4.5)], [0.14, 0.12, 0.0], 'cloth_trim', 'head',
           seg=4, flat=0.3)
    for s in (1, -1):
        B.box((hx(0.95 * s, 4.25) - 0.03, 0.95 * s, 4.25), (0.05, 0.36, 0.09), 'cloth_main', 'head',
              rot=(28 * s, 0, 0))
    # two axes
    for hand, bone in ((HAND_R, 'hand_R'), (HAND_L, 'hand_L')):
        B.push(hand, (0, 50, 0))
        axe(B, bone)
        B.pop()


def build_paladin(B):
    base_body(B, {'torso': 'cloth_main', 'sleeves': 'metal', 'forearm': 'metal', 'hands': 'gold',
                  'legs': 'cloth_dark', 'hair_style': 'pony', 'belt': 'gold'})
    # gold pauldrons, a cape down the back
    for s in (1, -1):
        B.sphere((0, 1.08 * s, 3.16), (0.6, 0.56, 0.42), 'gold', 'chest', seg=(10, 6))
    B.tube([(-0.6, 0, 3.25), (-0.95, 0, 2.2), (-1.25, 0, 0.75)], [1.1, 1.25, 1.4], 'cloth_main', 'chest', seg=10,
           flat=0.22)
    B.tube([(-0.62, 0, 3.27), (-0.66, 0, 3.15)], 1.12, 'gold', 'chest', seg=10, flat=0.3)
    # a breastplate with a gold sun
    B.sphere((0.1, 0, 2.6), (0.9, 0.92, 0.85), 'metal', 'chest', seg=(12, 8), cut=lambda v: v.x < 0.15 or v.z < -0.5)
    B.sphere((0.98, 0, 2.62), (0.08, 0.28, 0.28), 'gold', 'chest', seg=(8, 6))
    # a gold circlet with a gem
    B.cyl((-0.05, 0, 5.25), (-0.05, 0, 5.4), 1.5, 1.47, 'gold', 'head', seg=18)
    B.sphere((hx(0, 5.32, 0.05), 0, 5.32), (0.1, 0.18, 0.18), 'glow_holy', 'head', seg=(8, 6))
    # a big two-handed hammer
    B.push(HAND_R, (14, 8, 0))
    B.cyl((0, 0, -1.2), (0, 0, 2.6), 0.11, 0.11, 'wood', 'hand_R', seg=6)
    B.box((0, 0, 2.85), (1.7, 0.95, 0.95), 'metal', 'hand_R', smooth=False)
    for x in (-0.62, 0.62):
        B.box((x, 0, 2.85), (0.16, 1.02, 1.02), 'gold', 'hand_R')
    for x in (-0.9, 0.9):
        B.sphere((x, 0, 2.85), (0.08, 0.3, 0.3), 'gold', 'hand_R', seg=(8, 5))
    B.sphere((0, 0, -1.25), 0.16, 'gold', 'hand_R', seg=(6, 4))
    B.pop()


def build_mage(B):
    base_body(B, {'torso': 'cloth_main', 'cuffs': 'cloth_trim', 'hair_style': 'bob'})
    B.cyl((0, 0, 0.22), (0, 0, 2.6), 1.4, 0.92, 'cloth_main', 'hips', seg=16)
    B.cyl((0, 0, 0.18), (0, 0, 0.4), 1.44, 1.38, 'cloth_trim', 'hips', seg=16)
    B.tube([(0.95, 0, 3.0), (1.0, 0, 2.2), (1.33, 0, 0.4)], 0.12, 'cloth_trim', 'hips', seg=4, flat=0.3)
    # the hat: a wide floppy brim and a tall cone that bends back
    B.cyl((-0.1, 0, 5.45), (-0.1, 0, 5.6), 2.15, 2.05, 'cloth_main', 'head', seg=20)
    B.cyl((-0.1, 0, 5.58), (-0.1, 0, 5.85), 1.42, 1.38, 'cloth_trim', 'head', seg=16)
    cone = [(-0.1, 0, 5.55), (-0.15, 0, 6.5), (-0.35, 0, 7.4), (-0.85, 0, 8.1), (-1.5, 0, 8.35)]
    B.tube(cone, [1.4, 1.0, 0.62, 0.3, 0.0], 'cloth_main', 'head', seg=14)
    B.sphere((-0.1, 0, 7.0), (0.12, 0.12, 0.12), 'glow_frost', 'head', seg=(6, 4))
    # a tall staff topped with a frost crystal
    B.push(HAND_R, (0, 10, 0))
    def crystal(B, bone, p):
        for k in range(3):
            a = k * 2 * math.pi / 3
            B.tube([p + Vector((0, 0, -0.1)), p + Vector((0.3 * math.cos(a), 0.3 * math.sin(a), 0.35))],
                   [0.08, 0.05], 'wood', bone, seg=4)
        B.tube([p + Vector((0, 0, 0.05)), p + Vector((0, 0, 0.5)), p + Vector((0, 0, 1.2))], [0.12, 0.36, 0.0],
               'glow_frost', bone, seg=6, smooth=False)
        B.tube([p + Vector((0, 0, 0.4)), p + Vector((0, 0, 0.0))], [0.3, 0.0], 'glow_frost', bone, seg=6, smooth=False)
    staff(B, 'hand_R', crystal, length_up=3.1, length_down=1.55)
    B.pop()


def build_warlock(B):
    base_body(B, {'torso': 'cloth_main', 'cuffs': 'cloth_dark', 'hair': False})
    B.cyl((0, 0, 0.22), (0, 0, 2.6), 1.4, 0.92, 'cloth_main', 'hips', seg=16)
    B.cyl((0, 0, 0.18), (0, 0, 0.4), 1.44, 1.38, 'cloth_dark', 'hips', seg=16)
    B.tube([(0.95, 0, 3.0), (1.0, 0, 2.2), (1.33, 0, 0.4)], 0.12, 'cloth_dark', 'hips', seg=4, flat=0.3)
    # a horned hood, shadowed inside
    B.sphere((-0.12, 0, 4.88), (1.62, 1.68, 1.55), 'cloth_main', 'head', seg=(14, 9),
             cut=lambda v: (v.x > 0.42 and v.z < 0.3 and abs(v.y) < 0.82) or v.z < -0.72, thick=0.08)
    B.tube([(-1.25, 0, 5.3), (-1.85, 0, 4.8), (-2.1, 0, 4.1)], [0.6, 0.35, 0.0], 'cloth_main', 'head', seg=8)
    for s in (1, -1):
        b = Vector((-0.15, 0.9 * s, 5.85))
        B.tube([b, b + Vector((0.0, 0.5 * s, 0.55)), b + Vector((-0.3, 1.05 * s, 0.7)),
                b + Vector((-0.55, 1.5 * s, 0.3)), b + Vector((-0.3, 1.65 * s, -0.3)),
                b + Vector((0.15, 1.5 * s, -0.45)), b + Vector((0.4, 1.35 * s, -0.2))],
               [0.36, 0.32, 0.27, 0.22, 0.16, 0.1, 0.0], 'horn', 'head', seg=7)
    # a crooked staff with prongs cradling a shadow orb
    B.push(HAND_R, (0, 10, 0))
    def orb(B, bone, p):
        for s in (1, -1):
            B.tube([p, p + Vector((0, 0.35 * s, 0.3)), p + Vector((0, 0.38 * s, 0.75)), p + Vector((0, 0.15 * s, 1.0))],
                   [0.1, 0.09, 0.07, 0.0], 'cloth_dark', bone, seg=5)
        B.sphere(p + Vector((0, 0, 0.55)), 0.34, 'glow_shadow', bone, seg=(8, 6))
    staff(B, 'hand_R', orb, length_up=2.9, length_down=1.55, gnarl=True)
    B.pop()


def build_hunter(B):
    base_body(B, {'torso': 'cloth_main', 'legs': 'leather', 'hands': 'leather', 'hair_style': 'bob',
                  'cuffs': 'leather'})
    # a short tunic skirt, a scarf
    B.cyl((0, 0, 0.95), (0, 0, 2.0), 1.18, 0.98, 'cloth_main', 'hips', seg=14)
    B.tube([(0, 0, 3.12), (0, 0, 3.4)], [1.02, 0.95], 'cloth_trim', 'chest', seg=14)
    B.tube([(-0.8, -0.3, 3.2), (-1.3, -0.45, 2.7), (-1.55, -0.55, 2.1)], [0.22, 0.2, 0.05], 'cloth_trim', 'chest',
           seg=5, flat=0.35)
    # a soft pointed cap tipped back with a big feather
    B.sphere((-0.12, 0, 5.0), (1.68, 1.76, 1.48), 'cloth_main', 'head', seg=(16, 8),
             cut=lambda v: v.z < -0.05, thick=0.05)
    B.tube([(-0.3, 0, 5.6), (-0.9, 0, 6.3), (-1.85, 0, 6.55)], [0.95, 0.5, 0.0], 'cloth_main', 'head', seg=12)
    B.cyl((-0.15, 0, 5.08), (-0.15, 0, 5.28), 1.58, 1.58, 'leather', 'head', seg=16)
    B.leaf((-0.5, 1.4, 5.5), (-0.5, 0.25, 0.85), 1.9, 0.3, 'cloth_trim', 'head')
    # a quiver on the back with fletchings
    B.cyl((-1.0, 0.25, 1.75), (-1.15, -0.35, 3.55), 0.36, 0.38, 'leather', 'chest', seg=10)
    for k in range(4):
        o = Vector((0.12 * (k % 2) - 0.06, 0.18 * (k - 1.5), 0))
        B.leaf(Vector((-1.15, -0.35, 3.55)) + o, (-0.1, -0.3, 1.0), 0.6, 0.12, 'eye_hi', 'chest')
    # a longbow in the left hand, upright, string toward the body
    B.push(HAND_L + Vector((0.1, 0.0, 0.05)), (0, 0, 0))
    arc = [(0.0 + 0.55 * math.cos(t) - 0.55, 0, 2.25 * math.sin(t)) for t in
           [math.radians(a) for a in (-90, -65, -40, -18, 0, 18, 40, 65, 90)]]
    arc = [(-x * 1.0, 0, z) for x, _, z in arc]   # bow belly forward
    B.tube(arc, [0.05, 0.08, 0.1, 0.12, 0.13, 0.12, 0.1, 0.08, 0.05], 'wood', 'hand_L', seg=6)
    B.cyl((0, 0, -0.2), (0, 0, 0.25), 0.15, 0.15, 'leather', 'hand_L', seg=6)
    B.cyl(arc[0], arc[-1], 0.025, 0.025, 'eye_hi', 'hand_L', seg=4)
    B.pop()


TRIM = {   # cloth_trim per class: one friendly accent
    'warrior': '#c8443a', 'priest': '#e9c25a', 'druid': '#6fa84a', 'rogue': '#3a3330', 'berserker': '#3d2a22',
    'paladin': '#e9c25a', 'mage': '#e8f0ff', 'warlock': '#3b2a52', 'hunter': '#c4693a',
}
DARK = {   # cloth_dark per class
    'warrior': '#4c5566', 'rogue': '#5a4642', 'warlock': '#2b2036', 'paladin': '#6d5a66', 'berserker': '#4a3a30',
}
HAIR = {
    'warrior': '#6b4428', 'priest': '#e2c07a', 'druid': '#a8552c', 'rogue': '#3a2a20', 'berserker': '#b8452a',
    'paladin': '#f0cf73', 'mage': '#4a3426', 'warlock': '#2b2036', 'hunter': '#7a4a2a',
}
SCALE = {'warrior': 1.08}   # the tank is a touch bigger, as in 2D (3 px body)
BUILD = {
    'warrior': build_warrior, 'priest': build_priest, 'druid': build_druid, 'rogue': build_rogue,
    'berserker': build_berserker, 'paladin': build_paladin, 'mage': build_mage, 'warlock': build_warlock,
    'hunter': build_hunter,
}

# ------------------------------------------------------------------------------------------- materials

def make_material(name, cls):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    if name == 'cloth_main':
        col = CLASS_COL[cls]
    elif name == 'cloth_trim':
        col = TRIM[cls]
    elif name == 'cloth_dark':
        col = DARK.get(cls, BASE_MATS['cloth_dark'])
    elif name == 'hair':
        col = HAIR[cls]
    elif name in GLOW:
        col = GLOW[name]
    else:
        col = BASE_MATS[name]
    bsdf.inputs['Base Color'].default_value = lin(col)
    bsdf.inputs['Roughness'].default_value = 0.35 if name in ('metal', 'gold') else 0.85
    bsdf.inputs['Metallic'].default_value = 0.6 if name in ('metal', 'gold') else 0.0
    if name in GLOW:
        bsdf.inputs['Emission Color'].default_value = lin(col)
        bsdf.inputs['Emission Strength'].default_value = 1.5
    m.diffuse_color = lin(col)
    return m

# ------------------------------------------------------------------------------------------- animation

def rest3(arm, bone):
    return arm.data.bones[bone].matrix_local.to_3x3()


def pose_quat(arm, bone, deg):
    """deg: XYZ rotation in armature axes (X fwd, Y left, Z up) -> the bone's local pose quaternion."""
    R = Euler([math.radians(a) for a in deg], 'XYZ').to_matrix()
    M = rest3(arm, bone)
    return (M.inverted() @ R @ M).to_quaternion()


def pose_loc(arm, bone, v):
    return rest3(arm, bone).inverted() @ Vector(v)


def add(a, b):
    return tuple(x + y for x, y in zip(a, b))


def make_clip(arm, name, keys, base):
    """keys: [(frame, {bone: (rx,ry,rz), 'root@': (x,y,z), 'hips@': ...})]; every bone keyed every key."""
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data.action = act
    prev = {}
    for f, pose in keys:
        for b in BONE_NAMES:
            pb = arm.pose.bones[b]
            pb.rotation_mode = 'QUATERNION'
            q = pose_quat(arm, b, add(base.get(b, (0, 0, 0)), pose.get(b, (0, 0, 0))))
            if b in prev and prev[b].dot(q) < 0:
                q.negate()
            prev[b] = q
            pb.rotation_quaternion = q
            pb.keyframe_insert('rotation_quaternion', frame=f, group=b)
            pb.location = pose_loc(arm, b, pose.get(b + '@', (0, 0, 0)))
            pb.keyframe_insert('location', frame=f, group=b)
            pb.scale = (1, 1, 1)
            pb.keyframe_insert('scale', frame=f, group=b)
    return act


def clips_for(cls):
    """The nine clips. Angles in degrees in armature axes: about Y negative swings a hanging limb forward,
    about X positive swings the left arm out; leaning the body forward is +Y on hips/chest."""
    staff_hand = cls in ('priest', 'druid', 'mage', 'warlock')
    dual = cls in ('rogue', 'berserker')
    base = {
        'arm_L': (14, -8, 0), 'arm_R': (-14, -8, 0),
        'hand_L': (0, -38, 0), 'hand_R': (0, -38, 0),
    }
    if cls == 'warrior':
        base.update({'arm_L': (20, -25, 0), 'hand_L': (0, -45, 0)})
    if cls == 'hunter':
        base.update({'arm_L': (14, -20, 0), 'hand_L': (0, -30, 0)})
    if staff_hand:
        base.update({'arm_R': (-12, -14, 0), 'hand_R': (0, -55, 0)})
    C = {}
    # idle: breathe, a slow sway
    C['idle'] = [(0, {}),
                 (12, {'chest': (0, -2, 2), 'head': (2, 2, -2), 'hips@': (0, 0, -0.06), 'arm_L': (3, 0, 0),
                       'arm_R': (-3, 0, 0)}),
                 (24, {'chest': (0, -3, 0), 'head': (0, 4, 0), 'hips@': (0, 0, -0.1), 'arm_L': (5, 0, 0),
                       'arm_R': (-5, 0, 0)}),
                 (36, {'chest': (0, -2, -2), 'head': (-2, 2, 2), 'hips@': (0, 0, -0.06), 'arm_L': (3, 0, 0),
                       'arm_R': (-3, 0, 0)}),
                 (48, {})]
    # walk: 24 frames a cycle
    def walk(f, ph, amp=28, arm=22, bob=0.16, lean=5):
        s = math.sin(ph)
        return (f, {'leg_L': (0, -amp * s, 0), 'leg_R': (0, amp * s, 0),
                    'arm_L': (0, arm * s, 0), 'arm_R': (0, -arm * s, 0),
                    'hips': (0, lean, -6 * s), 'chest': (0, 0, 10 * s), 'head': (0, -lean, -5 * s),
                    'hips@': (0, 0, bob * abs(math.cos(ph)) - bob * 0.5)})
    C['walk'] = [walk(f, 2 * math.pi * f / 24) for f in (0, 3, 6, 9, 12, 15, 18, 21, 24)]
    # run (flee): fast, leaning, arms flung up in a panic
    def run(f, ph):
        s = math.sin(ph)
        return (f, {'leg_L': (0, -48 * s, 0), 'leg_R': (0, 48 * s, 0),
                    'arm_L': (35 + 18 * s, -150, 0), 'arm_R': (-35 + 18 * s, -150, 0),
                    'hand_L': (25 * s, 30, 0), 'hand_R': (25 * s, 30, 0),
                    'hips': (0, 16, -8 * s), 'chest': (0, 6, 12 * s), 'head': (8 * s, -14, 0),
                    'hips@': (0, 0, 0.35 * abs(math.cos(ph)))})
    C['run'] = [run(f, 2 * math.pi * f / 16) for f in (0, 2, 4, 6, 8, 10, 12, 14, 16)]
    # melee: wind up, strike, recover (18 frames)
    if dual:
        C['attack_melee'] = [
            (0, {}),
            (4, {'arm_R': (0, 50, 0), 'hand_R': (0, 30, 0), 'arm_L': (0, -30, 0), 'chest': (0, 0, -18)}),
            (7, {'arm_R': (0, -85, 0), 'hand_R': (0, -10, 0), 'arm_L': (0, 40, 0), 'chest': (0, 8, 22),
                 'hips': (0, 6, 0)}),
            (10, {'arm_L': (0, -85, 0), 'hand_L': (0, -10, 0), 'arm_R': (0, 30, 0), 'chest': (0, 8, -22),
                  'hips': (0, 6, 0)}),
            (14, {'arm_L': (0, -30, 0), 'arm_R': (0, -20, 0), 'chest': (0, 3, 0)}),
            (18, {})]
    else:
        C['attack_melee'] = [
            (0, {}),
            (5, {'arm_R': (-30, -150, 0), 'hand_R': (0, -20, 0), 'chest': (0, -10, -20), 'head': (0, 5, 10),
                 'hips@': (0, 0, 0.1)}),
            (9, {'arm_R': (10, -55, 0), 'hand_R': (0, -5, 0), 'chest': (0, 18, 25), 'hips': (0, 8, 0),
                 'head': (0, -10, -10), 'hips@': (0, 0, -0.2)}),
            (13, {'arm_R': (0, -40, 0), 'chest': (0, 10, 12), 'hips@': (0, 0, -0.1)}),
            (18, {})]
    # ranged
    if cls == 'hunter':
        C['attack_ranged'] = [
            (0, {}),
            (4, {'arm_L': (-10, -70, 0), 'hand_L': (0, 35, 0), 'arm_R': (10, -70, 0), 'hand_R': (0, 30, 0),
                 'chest': (0, 0, 10)}),
            (10, {'arm_L': (-12, -82, 0), 'hand_L': (0, 50, 0), 'arm_R': (40, -70, 30), 'hand_R': (0, -100, 0),
                  'chest': (0, -4, 22), 'head': (0, 0, -15)}),
            (12, {'arm_L': (-12, -82, 0), 'hand_L': (0, 50, 0), 'arm_R': (60, -40, 45), 'hand_R': (0, -60, 0),
                  'chest': (0, -6, 26), 'head': (0, 0, -18)}),
            (20, {})]
    else:
        C['attack_ranged'] = [
            (0, {}),
            (5, {'arm_R': (0, 40, 0), 'hand_R': (0, -20, 0), 'arm_L': (0, -60, 0), 'hand_L': (0, 20, 0),
                 'chest': (0, -8, -15), 'hips@': (0, 0, 0.05)}),
            (9, {'arm_R': (-5, -80, 0), 'hand_R': (0, 10, 0), 'arm_L': (-10, -75, 0), 'hand_L': (0, 30, 0),
                 'chest': (0, 12, 15), 'hips': (0, 5, 0), 'hips@': (0, 0, -0.1)}),
            (13, {'arm_R': (-5, -70, 0), 'arm_L': (-5, -50, 0), 'chest': (0, 6, 8)}),
            (20, {})]
    # cast: a channel, loops: both hands forward and up, a little shiver and float
    def cast(f, k):
        w = math.sin(k) * 4
        return (f, {'arm_L': (-5, -75 + w, 0), 'arm_R': (5, -75 - w, 0), 'hand_L': (0, 30, 0), 'hand_R': (0, 30, 0),
                    'chest': (0, -6, 0), 'head': (0, -8 + w * 0.5, 0), 'hips@': (0, 0, 0.12 + 0.06 * math.sin(k))})
    C['cast'] = [(0, {})] + [cast(f, 2 * math.pi * f / 24) for f in (4, 8, 12, 16, 20)] + [(24, {})]
    # heal: arms raised high and wide, face up, a little lift (loops)
    def heal(f, k):
        w = math.sin(k)
        return (f, {'arm_L': (35 + 5 * w, -130, 0), 'arm_R': (-35 - 5 * w, -130, 0), 'hand_L': (0, 10, 0),
                    'hand_R': (0, 10, 0), 'chest': (0, -10, 0), 'head': (0, -18, 0),
                    'hips@': (0, 0, 0.15 + 0.08 * w)})
    C['heal'] = [(0, {})] + [heal(f, 2 * math.pi * f / 24) for f in (4, 8, 12, 16, 20)] + [(24, {})]
    # stunned: dizzy wobble, arms dangling (loops)
    def stun(f, k):
        c, s = math.cos(k), math.sin(k)
        return (f, {'head': (14 * c, 10 * s, 0), 'chest': (6 * s, 6 * c, 0), 'hips': (0, -4, 0),
                    'arm_L': (25 + 8 * s, 15, 0), 'arm_R': (-25 + 8 * s, 15, 0), 'hand_L': (0, 30, 0),
                    'hand_R': (0, 30, 0), 'leg_L': (6, 0, 0), 'leg_R': (-6, 0, 0),
                    'hips@': (0, 0, -0.15)})
    C['stunned'] = [stun(f, 2 * math.pi * f / 24) for f in (0, 3, 6, 9, 12, 15, 18, 21, 24)]
    # death: knocked back, flat on the back, a small bounce, still (hold the last frame)
    C['death'] = [
        (0, {}),
        (5, {'root': (0, -25, 0), 'chest': (0, -15, 0), 'head': (0, -20, 0), 'arm_L': (50, 0, 0),
             'arm_R': (-50, 0, 0), 'root@': (0, 0, 0.3)}),
        (14, {'root': (0, -90, 0), 'root@': (0, 0, 1.15), 'head': (0, 10, 0), 'arm_L': (70, -20, 0),
              'arm_R': (-70, -20, 0), 'leg_L': (10, -30, 0), 'leg_R': (-10, -30, 0)}),
        (18, {'root': (0, -84, 0), 'root@': (0, 0, 1.45), 'head': (0, 4, 0), 'arm_L': (80, -40, 0),
              'arm_R': (-80, -40, 0), 'leg_L': (12, -45, 0), 'leg_R': (-12, -45, 0)}),
        (24, {'root': (0, -90, 0), 'root@': (0, 0, 1.15), 'head': (0, 12, 0), 'arm_L': (75, -25, 0),
              'arm_R': (-75, -25, 0), 'leg_L': (12, -20, 0), 'leg_R': (-12, -20, 0)})]
    if staff_hand:   # keep the staff head up while the staff arm reaches forward
        for clip in ('cast', 'attack_ranged'):
            for _, pose in C[clip]:
                if 'arm_R' in pose and pose['arm_R'][1] < -40:
                    r = pose.get('hand_R', (0, 0, 0))
                    pose['hand_R'] = (r[0], r[1] + 70, r[2])
    return C, base


CLIP_ORDER = ['idle', 'walk', 'run', 'attack_melee', 'attack_ranged', 'cast', 'heal', 'stunned', 'death']

# ------------------------------------------------------------------------------------------- build + export

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = FPS
    sc.unit_settings.scale_length = 1.0


def build(cls):
    reset()
    sc = bpy.context.scene
    B = Body()
    BUILD[cls](B)
    if cls in SCALE:
        s = SCALE[cls]
        for v in B.bm.verts:
            v.co *= s
    bmesh.ops.remove_doubles(B.bm, verts=B.bm.verts[:], dist=0.0001)
    me = bpy.data.meshes.new('hero_' + cls)
    B.bm.to_mesh(me)
    B.bm.free()
    for name in B.mats:
        me.materials.append(make_material(name, cls))
    ob = bpy.data.objects.new('hero_' + cls, me)
    sc.collection.objects.link(ob)
    for b in BONE_NAMES:
        ob.vertex_groups.new(name=b)
    # the rig
    ad = bpy.data.armatures.new('hero_rig')
    arm = bpy.data.objects.new('hero_rig', ad)
    sc.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    s = SCALE.get(cls, 1.0)
    for name, h, t, par in BONES:
        eb = ad.edit_bones.new(name)
        eb.head = Vector(h) * s
        eb.tail = Vector(t) * s
        eb.roll = 0
        if par:
            eb.parent = ad.edit_bones[par]
            eb.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    ob.parent = arm
    mod = ob.modifiers.new('rig', 'ARMATURE')
    mod.object = arm
    # clips
    arm.animation_data_create()
    clips, base = clips_for(cls)
    if s != 1.0:   # root motion heights scale with the body
        for keys in clips.values():
            for _, pose in keys:
                for k in list(pose):
                    if k.endswith('@'):
                        pose[k] = tuple(x * s for x in pose[k])
    acts = [make_clip(arm, n, clips[n], base) for n in CLIP_ORDER]
    # leave idle on the rig, every action stashed in its own NLA track so the exporter sees them all
    arm.animation_data.action = None
    for a in acts:
        tr = arm.animation_data.nla_tracks.new()
        tr.name = a.name
        st = tr.strips.new(a.name, int(a.frame_range[0]), a)
        tr.mute = True
    arm.animation_data.action = acts[0]
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    return arm, ob, tris


def export(cls, arm, ob):
    os.makedirs(ASSETS, exist_ok=True)
    path = os.path.join(ASSETS, 'hero_%s.glb' % cls)
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_animations=True,
                              export_skins=True, export_animation_mode='ACTIONS', export_force_sampling=True,
                              export_yup=True, export_apply=False, export_morph=False, export_texcoords=False,
                              export_extras=False, export_cameras=False, export_lights=False)
    return path


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    classes = argv or list(BUILD)
    for cls in classes:
        arm, ob, tris = build(cls)
        path = export(cls, arm, ob)
        print('HERO %-10s tris=%5d bones=%d -> %s (%d bytes)' % (cls, tris, len(arm.data.bones), path,
                                                                 os.path.getsize(path)))


main()
