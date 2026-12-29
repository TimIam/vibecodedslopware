# Bling of the Damned: builds the shop and wardrobe models procedurally in Blender and writes game/assets/.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File bling-of-the-damned/tools/run.ps1 "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup --python-exit-code 1 --python bling-of-the-damned/tools/build_assets.py
#
# Outputs  game/assets/shop.glb, wardrobe.glb, manifest.json, and golfer.glb + golfer.json copied
#          (never changed) from par-for-the-curse/assets/. Nothing is rendered.
#
# The helpers (lathe, tube, rbox, the B builder, materials, export) and the golfer's head and torso
# measurements come from par-for-the-curse/tools/build_assets.py, so the clothes fit its people.
#
# AXES. Authored in Blender space: Z up, the FRONT of everything is -Y. The glTF +Y-up export maps
# Blender (x, y, z) -> game (x, z, -y), so Blender -Y is the game's +Z. Every exported object is top
# level, untransformed, with vertices relative to its origin. The manifest is written in game axes.

import bpy, bmesh, math, os, sys, json, struct, shutil
from mathutils import Vector, Matrix, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
ASSETS = os.path.join(HERE, "game", "assets")
GOLF = os.path.join(REPO, "par-for-the-curse", "assets")
os.makedirs(ASSETS, exist_ok=True)
PI = math.pi
def rad(d): return d * PI / 180.0

def three(v):
    """Blender-space point -> game-space list."""
    return [round(v[0], 4) + 0.0, round(v[2], 4) + 0.0, round(-v[1], 4) + 0.0]

# =====================================================================================================
# scene and materials
# =====================================================================================================
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights, bpy.data.curves):
    for b in list(coll):
        coll.remove(b)
SCENE = bpy.context.scene

MATS = {}
def _lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def hexc(h):
    h = h.lstrip("#")
    return tuple(_lin(int(h[i:i + 2], 16) / 255.0) for i in (0, 2, 4))

def mat(name, col, rough=0.65, metal=0.0, emit=0.0, double=False, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    c = hexc(col)
    bsdf.inputs["Base Color"].default_value = (*c, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit > 0:
        bsdf.inputs["Emission Color"].default_value = (*c, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        m.surface_render_method = "BLENDED"
    m.diffuse_color = (*c, alpha)
    m.use_backface_culling = not double
    m.use_fake_user = True
    MATS[name] = m

# shop
mat("wood", "#b9713f", 0.55)
mat("wood_trim", "#713f2a", 0.5)
mat("glass", "#cdeffa", 0.08, alpha=0.07)
mat("velvet", "#5b2a68", 0.95)
mat("velvet_teal", "#178f84", 0.95)
mat("gold", "#ffc531", 0.3, 0.45)
mat("silver", "#e3e8f0", 0.25, 0.45)
mat("stone", "#8fd4ff", 0.05, 0.3)
mat("cream", "#fff0da", 0.7)
mat("plum", "#7b4fa3", 0.45)
mat("teal", "#1fae9b", 0.45)
mat("pink", "#ff6f9c", 0.55)
mat("ink", "#3b2346", 0.5)
mat("screen", "#0f3b44", 0.2, emit=0.55)
mat("note", "#7cc47a", 0.8)
mat("note_dark", "#3d8a55", 0.8)
mat("sky", "#aee3ff", 0.9, emit=0.45)
mat("cloud", "#ffffff", 0.9, emit=0.4)
mat("leaf", "#4cb857", 0.7)
mat("leaf2", "#2f9156", 0.7)
mat("soil", "#5a3a28", 0.95)
mat("lamp_shade", "#ffe7bd", 0.8, emit=0.35, double=True)
mat("lamp_glow", "#ffe9a0", 0.2, emit=2.2)
mat("crystal", "#eaf8ff", 0.05, 0.2, emit=0.35)
mat("awning_a", "#1fae9b", 0.8, double=True)
mat("awning_b", "#fff0da", 0.8, double=True)
# wardrobe
mat("hair", "#6a3b1e", 0.75)
mat("glasses", "#3b2346", 0.35)
mat("lens", "#d6f2ff", 0.05, alpha=0.13)
mat("apron", "#1fae9b", 0.8, double=True)
mat("apron_trim", "#fff0da", 0.75)
mat("bow", "#e4484f", 0.55)
mat("pearl", "#fbf3ea", 0.2, 0.1, emit=0.08)
mat("scarf", "#ff6f9c", 0.85)
mat("skirt", "#7b4fa3", 0.75)
mat("bag", "#c8553d", 0.55)
mat("bag_trim", "#ffe4bd", 0.6)

# =====================================================================================================
# geometry generators. Each returns G = (verts, faces, fmats); fmats[i] None = use add()'s material.
# =====================================================================================================
def Mx(loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    if isinstance(scale, (int, float)):
        scale = (scale, scale, scale)
    if isinstance(rot, Matrix):
        R = rot.to_4x4() if len(rot) == 3 else rot
    else:
        R = Euler(rot, "XYZ").to_matrix().to_4x4()
    return Matrix.Translation(Vector(loc)) @ R @ Matrix.Diagonal((*scale, 1.0))

def aim(src, dst):
    return Vector(src).normalized().rotation_difference(Vector(dst).normalized()).to_matrix()

def lathe(prof, seg=24, rfn=None, sx=1.0, sy=1.0):
    """Surface of revolution around Z. prof = [(r, z), ...] bottom -> top gives outward normals."""
    verts, faces, rings = [], [], []
    for (r, z) in prof:
        if abs(r) < 1e-9:
            verts.append((0.0, 0.0, z))
            rings.append([len(verts) - 1] * seg)
            continue
        ring = []
        for i in range(seg):
            a = 2 * PI * i / seg
            rr = r * (rfn(a, z) if rfn else 1.0)
            verts.append((math.cos(a) * rr * sx, math.sin(a) * rr * sy, z))
            ring.append(len(verts) - 1)
        rings.append(ring)
    for j in range(len(prof) - 1):
        A, B_ = rings[j], rings[j + 1]
        for i in range(seg):
            i2 = (i + 1) % seg
            q = []
            for x in (A[i], A[i2], B_[i2], B_[i]):
                if x not in q:
                    q.append(x)
            if len(q) >= 3:
                faces.append(q)
    return verts, faces, [None] * len(faces)

def sphere(seg=16, rings=10):
    return lathe([(math.sin(PI * k / rings), -math.cos(PI * k / rings)) for k in range(rings + 1)], seg)

def torus(R, r, seg=28, segr=10):
    if R < 0.03:
        seg = min(seg, 14)
    if r < 0.01:
        segr = min(segr, 6)
    prof = [(R + r * math.cos(t), r * math.sin(t)) for t in (-PI / 2 + 2 * PI * k / segr for k in range(segr + 1))]
    return lathe(prof, seg)

def tube(pts, radii, seg=8, cap0="round", cap1="round", cap_rings=2):
    """Sweep a circle along a polyline. radii: number or per-point list. caps: 'round' | 'flat' | None."""
    pts = [Vector(p) for p in pts]
    n = len(pts)
    if isinstance(radii, (int, float)):
        radii = [radii] * n
    T = []
    for i in range(n):
        if i == 0:
            t = pts[1] - pts[0]
        elif i == n - 1:
            t = pts[-1] - pts[-2]
        else:
            t = (pts[i + 1] - pts[i]).normalized() + (pts[i] - pts[i - 1]).normalized()
        T.append(t.normalized())
    u = Vector((0, 0, 1)) if abs(T[0].z) < 0.9 else Vector((1, 0, 0))
    N = [(u - T[0] * u.dot(T[0])).normalized()]
    for i in range(1, n):
        N.append((T[i - 1].rotation_difference(T[i]) @ N[i - 1]).normalized())
    rings = []
    if cap0 == "round":
        for k in range(cap_rings, 0, -1):
            ph = (PI / 2) * k / cap_rings
            rings.append((pts[0] - T[0] * radii[0] * math.sin(ph), radii[0] * math.cos(ph), T[0], N[0]))
    elif cap0 == "flat":
        rings.append((pts[0], 0.0, T[0], N[0]))
    for i in range(n):
        rings.append((pts[i], radii[i], T[i], N[i]))
    if cap1 == "round":
        for k in range(1, cap_rings + 1):
            ph = (PI / 2) * k / cap_rings
            rings.append((pts[-1] + T[-1] * radii[-1] * math.sin(ph), radii[-1] * math.cos(ph), T[-1], N[-1]))
    elif cap1 == "flat":
        rings.append((pts[-1], 0.0, T[-1], N[-1]))
    verts, faces, idx = [], [], []
    for (c, r, t, nn) in rings:
        if r < 1e-7:
            verts.append(tuple(c))
            idx.append([len(verts) - 1] * seg)
            continue
        bb = t.cross(nn)
        ring = []
        for i in range(seg):
            a = 2 * PI * i / seg
            verts.append(tuple(c + (nn * math.cos(a) + bb * math.sin(a)) * r))
            ring.append(len(verts) - 1)
        idx.append(ring)
    for j in range(len(idx) - 1):
        A, B_ = idx[j], idx[j + 1]
        for i in range(seg):
            i2 = (i + 1) % seg
            q = []
            for x in (A[i], A[i2], B_[i2], B_[i]):
                if x not in q:
                    q.append(x)
            if len(q) >= 3:
                faces.append(q)
    return verts, faces, [None] * len(faces)

def geo_bm(bm):
    bm.verts.index_update()
    verts = [tuple(v.co) for v in bm.verts]
    faces = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    return verts, faces, [None] * len(faces)

def rbox(sx, sy, sz, r=0.0, seg=2):
    """Box centred on the origin, edges rounded by r."""
    if r <= 0.008:
        seg = 1
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
    if r > 0:
        bmesh.ops.bevel(bm, geom=list(bm.verts) + list(bm.edges), offset=r, offset_type="OFFSET",
                        segments=seg, profile=0.5, affect="EDGES", clamp_overlap=True)
    return geo_bm(bm)

def prism_x(outline, t, r=0.0, seg=2):
    """Convex outline [(y, z), ...] extruded along X, thickness t, centred on x = 0."""
    bm = bmesh.new()
    a = [bm.verts.new((-t / 2, y, z)) for (y, z) in outline]
    b = [bm.verts.new((t / 2, y, z)) for (y, z) in outline]
    n = len(outline)
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new([a[i], b[i], b[j], a[j]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if r > 0:
        bmesh.ops.bevel(bm, geom=list(bm.verts) + list(bm.edges), offset=r, offset_type="OFFSET",
                        segments=seg, profile=0.5, affect="EDGES", clamp_overlap=True)
    return geo_bm(bm)

def outward(verts, faces):
    """Make the normals of a closed shape point out."""
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in verts]
    for f in faces:
        q = []
        for i in f:
            if i not in q:
                q.append(i)
        if len(q) >= 3:
            try:
                bm.faces.new([vs[i] for i in q])
            except ValueError:
                pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return geo_bm(bm)

def warp(g, fn):
    verts, faces, fm = g
    return [tuple(fn(Vector(v))) for v in verts], faces, fm

# =====================================================================================================
# builder: accumulates geometry for one exported object
# =====================================================================================================
OBJ = {}

class B:
    def __init__(self, name, flat_faces=True):
        self.flat_faces = flat_faces
        self.name = name
        self.bm = bmesh.new()
        self.mats = []

    def mi(self, m):
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def add(self, g, mat, M=None, smooth=True):
        verts, faces, fm = g
        if M is None:
            M = Matrix.Identity(4)
        flip = M.to_3x3().determinant() < 0
        bv = [self.bm.verts.new(M @ Vector(v)) for v in verts]
        for f, m in zip(faces, fm):
            idx = list(f)[::-1] if flip else list(f)
            try:
                face = self.bm.faces.new([bv[j] for j in idx])
            except ValueError:
                continue
            face.material_index = self.mi(m if m is not None else mat)
            face.smooth = smooth

    # shortcuts --------------------------------------------------------------------------------------
    def box(self, mat, x0, x1, y0, y1, z0, z1, r=0.0, seg=2):
        self.add(rbox(x1 - x0, y1 - y0, z1 - z0, r, seg), mat, Mx(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)))

    def ball(self, mat, c, scale, seg=12, rings=8, rot=(0, 0, 0)):
        if max(scale) < 0.02:
            seg, rings = min(seg, 8), min(rings, 5)
        self.add(sphere(seg, rings), mat, Mx(c, rot, scale))

    def rod(self, mat, pts, radius, seg=6, **kw):
        kw.setdefault("cap_rings", 1)
        self.add(tube(pts, radius, seg, **kw), mat)

    def quad(self, mat, pts):
        """Flat face, points counter-clockwise seen from the side it faces."""
        self.add((list(pts), [list(range(len(pts)))], [None]), mat, smooth=False)

    def make(self):
        bm = self.bm
        for e in bm.edges:
            if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > rad(55):
                e.smooth = False
        me = bpy.data.meshes.new(self.name)
        bm.to_mesh(me)
        bm.free()
        for m in self.mats:
            me.materials.append(MATS[m])
        o = bpy.data.objects.new(self.name, me)
        SCENE.collection.objects.link(o)
        # Big flat faces stay flat beside their rounded edges.
        if self.flat_faces:
            wn = o.modifiers.new("wn", "WEIGHTED_NORMAL")
            wn.keep_sharp = True
            wn.mode = "FACE_AREA"
        OBJ[self.name] = o
        return o

def bbox_three(o):
    vs = [v.co for v in o.data.vertices]
    lo = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    hi = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    return {"min": [round(lo.x, 3), round(lo.z, 3), round(-hi.y, 3)], "max": [round(hi.x, 3), round(hi.z, 3), round(-lo.y, 3)]}

ANCHORS = {}

# =====================================================================================================
# gems (flat shaded facets)
# =====================================================================================================
def zip_rings(A, B_):
    """Triangles between two rings of (angle, index), lower ring A, upper ring B_, both sorted by angle."""
    faces = []
    na, nb = len(A), len(B_)
    i = j = 0
    while i < na or j < nb:
        next_a = A[(i + 1) % na][0] + (2 * PI if i + 1 >= na else 0.0)
        next_b = B_[(j + 1) % nb][0] + (2 * PI if j + 1 >= nb else 0.0)
        if j >= nb or (i < na and next_a <= next_b):
            faces.append([A[i % na][1], A[(i + 1) % na][1], B_[j % nb][1]])
            i += 1
        else:
            faces.append([A[i % na][1], B_[(j + 1) % nb][1], B_[j % nb][1]])
            j += 1
    return faces

def superellipse(a, p):
    c, s = math.cos(a), math.sin(a)
    return (math.copysign(abs(c) ** (2 / p), c), math.copysign(abs(s) ** (2 / p), s))

def brilliant(rx=0.035, ry=0.035, p=2.0, n=8):
    """Round (or oval, or cushion) faceted stone: point at z = 0, table up."""
    pav, crown = rx * 0.74, rx * 0.48
    verts, faces = [], []

    def ring(count, scale, z, off):
        out = []
        for k in range(count):
            a = 2 * PI * (k + off) / count
            x, y = superellipse(a, p)
            verts.append((x * rx * scale, y * ry * scale, z))
            out.append((a, len(verts) - 1))
        return out

    if rx < 0.025:
        if rx < 0.017:
            n = 6
        g = ring(n, 1.0, pav, 0.0)
        table = ring(n, 0.55, pav + crown, 0.5 if rx >= 0.017 else 0.0)
        verts.append((0.0, 0.0, 0.0))
        culet = len(verts) - 1
        for k in range(n):
            faces.append([culet, g[(k + 1) % n][1], g[k][1]])
        if rx >= 0.017:
            faces += zip_rings(g, table)
        else:
            for k in range(n):
                faces.append([g[k][1], g[(k + 1) % n][1], table[(k + 1) % n][1], table[k][1]])
        faces.append([i for _, i in table])
        return outward(verts, faces)

    low = ring(n, 0.52, pav * 0.46, 0.5)
    g0 = ring(n * 2, 1.0, pav - rx * 0.04, 0.0)
    g1 = ring(n * 2, 1.0, pav + rx * 0.04, 0.0)
    star = ring(n, 0.82, pav + crown * 0.62, 0.5)
    table = ring(n, 0.52, pav + crown, 0.0)
    verts.append((0.0, 0.0, 0.0))
    culet = len(verts) - 1
    for k in range(n):
        faces.append([culet, low[(k + 1) % n][1], low[k][1]])
    for A, B_ in ((low, g0), (g0, g1), (g1, star), (star, table)):
        faces += zip_rings(A, B_)
    faces.append([i for _, i in table])
    return outward(verts, faces)

def step_cut(rx=0.035, ry=0.027):
    """Emerald cut: a clipped rectangle in stepped rings."""
    c = 0.32
    outline = [(1, -1 + c * 1.3), (1, 1 - c * 1.3), (1 - c, 1), (-1 + c, 1), (-1, 1 - c * 1.3), (-1, -1 + c * 1.3), (-1 + c, -1), (1 - c, -1)]
    pav, crown = rx * 0.72, rx * 0.46
    levels = [(0.36, 0.0), (0.68, pav * 0.4), (0.88, pav * 0.75), (1.0, pav - rx * 0.03), (1.0, pav + rx * 0.04),
              (0.84, pav + crown * 0.6), (0.62, pav + crown)]
    verts, faces = [], []
    for s, z in levels:
        for x, y in outline:
            verts.append((x * rx * s, y * ry * s, z))
    n = len(outline)
    faces.append([i for i in range(n)][::-1])
    for j in range(len(levels) - 1):
        for i in range(n):
            i2 = (i + 1) % n
            faces.append([j * n + i, j * n + i2, (j + 1) * n + i2, (j + 1) * n + i])
    faces.append([(len(levels) - 1) * n + i for i in range(n)])
    return outward(verts, faces)

def facing_front(center, scale=(1, 1, 1)):
    """A stone turned so its table looks to the front (-Y)."""
    return Mx(center, (rad(90), 0, 0), scale)

def set_stone(b, center, r, bezel="gold", oval=1.0):
    """A small brilliant facing front in a metal bezel."""
    c = Vector(center)
    b.add(torus(r * 0.98, r * 0.2, 16, 6), bezel, Mx(c, (rad(90), 0, 0), (1, oval, 1)))
    b.add(brilliant(r, r, 2.0, 8), "stone", facing_front(c + Vector((0, r * 0.62, 0)), (1, oval, 1)), smooth=False)

def build_loose_stones():
    for name, g in (("stone_brilliant", brilliant(0.035, 0.035)), ("stone_oval", brilliant(0.036, 0.028)),
                    ("stone_step", step_cut(0.036, 0.027)), ("stone_cushion", brilliant(0.033, 0.033, 3.6))):
        b = B(name)
        b.add(g, "stone", smooth=False)
        b.make()

# =====================================================================================================
# counters and cases
# =====================================================================================================
def panel_frame(b, cx, y, z0, z1, w, out):
    """A velvet panel with a gold frame on a face at depth y; out = -1 front, +1 back."""
    x0, x1 = cx - w / 2, cx + w / 2
    b.box("velvet", x0, x1, y - 0.005, y + 0.005, z0, z1)
    yy = y + out * 0.006
    for zz in (z0, z1):
        b.rod("gold", [(x0, yy, zz), (x1, yy, zz)], 0.0055, 6)
    for xx in (x0, x1):
        b.rod("gold", [(xx, yy, z0), (xx, yy, z1)], 0.0055, 6)

def gem_mark(b, mat, c, s):
    """A little diamond-shaped medallion on a front or back face."""
    b.add(rbox(s, s * 0.5, s, s * 0.12, 1), mat, Mx(c, (0, rad(45), 0)))

def build_counter_main():
    b = B("counter_main")
    b.box("wood_trim", -0.59, 0.59, -0.188, 0.188, 0.0, 0.045, 0.008)
    b.box("wood", -0.6, 0.6, -0.195, 0.195, 0.04, 0.245, 0.012)
    for out in (-1, 1):
        for cx in (-0.295, 0.295):
            panel_frame(b, cx, out * 0.195, 0.075, 0.202, 0.47, out)
            gem_mark(b, "gold", (cx, out * 0.201, 0.1385), 0.036)
        b.rod("gold", [(0, out * 0.198, 0.075), (0, out * 0.198, 0.202)], 0.008, 8)
    b.box("gold", -0.598, 0.598, -0.21, 0.21, 0.232, 0.247, 0.005, 1)
    b.box("wood_trim", -0.6, 0.6, -0.21, 0.21, 0.245, 0.27, 0.007)
    # velvet bed
    b.box("velvet", -0.572, 0.572, -0.184, 0.184, 0.268, 0.282, 0.006, 1)
    # glass box: one face per side, so nothing is drawn twice
    x, y, z0, z1 = 0.587, 0.196, 0.27, 0.472
    b.quad("glass", [(-x, -y, z0), (x, -y, z0), (x, -y, z1), (-x, -y, z1)])
    b.quad("glass", [(x, y, z0), (-x, y, z0), (-x, y, z1), (x, y, z1)])
    b.quad("glass", [(x, -y, z0), (x, y, z0), (x, y, z1), (x, -y, z1)])
    b.quad("glass", [(-x, y, z0), (-x, -y, z0), (-x, -y, z1), (-x, y, z1)])
    b.quad("glass", [(-x, -y, z1), (x, -y, z1), (x, y, z1), (-x, y, z1)])
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.rod("gold", [(sx * x, sy * y, z0), (sx * x, sy * y, z1)], 0.008, 8)
    for sy in (-1, 1):
        b.rod("gold", [(-x, sy * y, 0.473), (x, sy * y, 0.473)], 0.007, 8, cap_rings=1)
    for sx in (-1, 1):
        b.rod("gold", [(sx * x, -y, 0.473), (sx * x, y, 0.473)], 0.007, 8)
    b.make()
    ANCHORS["counter_main"] = {
        "slots": [three((x_, -0.088, 0.282)) for x_ in (-0.42, -0.04, 0.34)] + [three((x_, 0.086, 0.282)) for x_ in (-0.23, 0.15, 0.46)],
        "top": three((0, 0, 0.48)),
    }

def build_counter_end():
    b = B("counter_end")
    b.box("wood_trim", -0.068, 0.068, -0.196, 0.196, 0.0, 0.045, 0.02)
    b.box("wood", -0.07, 0.07, -0.2, 0.2, 0.035, 0.45, 0.055, 3)
    b.box("gold", -0.073, 0.073, -0.205, 0.205, 0.232, 0.247, 0.006, 1)
    b.box("wood_trim", -0.075, 0.075, -0.21, 0.21, 0.447, 0.48, 0.012)
    for out in (-1, 1):
        panel_frame(b, 0.0, out * 0.198, 0.075, 0.202, 0.05, out)
        gem_mark(b, "gold", (0, out * 0.2, 0.345), 0.038)
    b.make()

def build_case_wall():
    b = B("case_wall")
    b.box("wood_trim", -0.59, 0.59, -0.14, 0.14, 0.0, 0.05, 0.008)
    b.box("wood", -0.6, 0.6, -0.135, 0.145, 0.045, 0.34, 0.012)
    for cx in (-0.39, 0.0, 0.39):
        b.box("cream", cx - 0.165, cx + 0.165, -0.143, -0.133, 0.09, 0.295, 0.004, 1)
        for zz in (0.09, 0.295):
            b.rod("gold", [(cx - 0.165, -0.143, zz), (cx + 0.165, -0.143, zz)], 0.005, 6)
        for xx in (cx - 0.165, cx + 0.165):
            b.rod("gold", [(xx, -0.143, 0.09), (xx, -0.143, 0.295)], 0.005, 6)
        b.ball("gold", (cx, -0.147, 0.21), (0.015, 0.01, 0.015), 10, 6)
    b.box("wood_trim", -0.6, 0.6, -0.15, 0.15, 0.34, 0.372, 0.008)
    # vitrine
    b.box("velvet", -0.562, 0.562, 0.11, 0.14, 0.37, 1.062)
    b.box("velvet", -0.562, 0.562, -0.128, 0.112, 0.37, 0.38)
    for s in (-1, 1):
        x0, x1 = sorted((s * 0.555, s * 0.6))
        b.box("wood", x0, x1, -0.145, 0.145, 0.37, 1.065, 0.01)
    b.box("wood_trim", -0.56, 0.56, -0.115, 0.115, 0.7, 0.722, 0.004, 1)
    b.box("velvet", -0.555, 0.555, -0.108, 0.11, 0.72, 0.73)
    b.rod("gold", [(-0.553, -0.116, 0.711), (0.553, -0.116, 0.711)], 0.006, 6)
    b.quad("glass", [(-0.557, -0.134, 0.372), (0.557, -0.134, 0.372), (0.557, -0.134, 1.062), (-0.557, -0.134, 1.062)])
    for xx in (-0.555, -0.187, 0.187, 0.555):
        b.rod("gold", [(xx, -0.14, 0.372), (xx, -0.14, 1.062)], 0.0065, 6)
    b.box("wood_trim", -0.6, 0.6, -0.148, 0.148, 1.06, 1.112, 0.012)
    b.box("gold", -0.598, 0.598, -0.15, 0.15, 1.064, 1.076, 0.004, 1)
    b.box("wood", -0.6, 0.6, -0.15, 0.15, 1.11, 1.15, 0.015)
    gem_mark(b, "gold", (0, -0.142, 1.1), 0.05)
    b.make()
    ANCHORS["case_wall"] = {"slots": [three((x, -0.01, z)) for z in (0.73, 0.38) for x in (-0.37, 0.0, 0.37)]}

def build_case_round():
    b = B("case_round")
    b.add(lathe([(0, 0), (0.16, 0.0), (0.17, 0.012), (0.165, 0.035), (0.11, 0.055), (0, 0.055)], 28), "wood_trim")
    b.add(lathe([(0.09, 0.045), (0.075, 0.09), (0.065, 0.2), (0.075, 0.31), (0.11, 0.375)], 24), "wood")
    for z, r in ((0.092, 0.077), (0.31, 0.077)):
        b.add(torus(r, 0.008, 28, 8), "gold", Mx((0, 0, z)))
    b.add(lathe([(0, 0.37), (0.12, 0.37), (0.185, 0.39), (0.19, 0.42), (0, 0.42)], 28), "wood")
    b.add(torus(0.176, 0.008, 36, 8), "gold", Mx((0, 0, 0.422)))
    b.add(lathe([(0.165, 0.418), (0.158, 0.436), (0.14, 0.44), (0, 0.44)], 28), "velvet")
    b.add(lathe([(0.168, 0.424), (0.168, 0.57), (0.155, 0.62), (0.11, 0.655), (0.05, 0.672), (0, 0.675)], 28), "glass")
    b.ball("gold", (0, 0, 0.69), (0.022, 0.022, 0.022), 12, 8)
    # thin gold ribs, so the dome can be seen
    rib = [(0.17, 0.43), (0.17, 0.57), (0.157, 0.621), (0.112, 0.657), (0.05, 0.675), (0.004, 0.678)]
    for k in range(3):
        a = 2 * PI * k / 3 + PI / 2      # one at the back, two at the front corners
        b.rod("gold", [(math.cos(a) * r, math.sin(a) * r, z) for r, z in rib], 0.0035, 5)
    b.make()
    ANCHORS["case_round"] = {"slots": [three((0, 0, 0.44))]}

# =====================================================================================================
# register, money
# =====================================================================================================
def build_register():
    b = B("register")
    # drawer housing: open at the front, so the drawer can slide out of it
    for s in (-1, 1):
        x0, x1 = sorted((s * 0.134, s * 0.152))
        b.box("plum", x0, x1, -0.137, 0.137, 0.0, 0.072, 0.007)
    b.box("plum", -0.135, 0.135, 0.112, 0.135, 0.002, 0.07)
    b.box("plum", -0.135, 0.135, -0.135, 0.113, 0.0, 0.007)
    b.box("plum", -0.152, 0.152, -0.138, 0.138, 0.066, 0.084, 0.006)
    b.box("gold", -0.154, 0.154, -0.14, 0.14, 0.076, 0.086, 0.003, 1)
    # sloping key deck
    b.add(prism_x([(-0.135, 0.084), (0.134, 0.084), (0.134, 0.168), (0.045, 0.168), (-0.135, 0.108)], 0.296, 0.012, 2), "plum")
    slope = math.atan2(0.06, 0.18)
    up = Vector((0, math.cos(slope), math.sin(slope)))
    nrm = Vector((0, -math.sin(slope), math.cos(slope)))
    base = Vector((0, -0.135, 0.108))

    def key(x, d, w, h, mat):
        c = base + up * d + nrm * 0.008 + Vector((x, 0, 0))
        b.add(rbox(w, h, 0.016, 0.006, 2), mat, Mx(c, (slope, 0, 0)))

    for d in (0.04, 0.085, 0.13):
        for x in (-0.105, -0.064, -0.023, 0.018):
            key(x, d, 0.032, 0.034, "cream")
    key(0.085, 0.052, 0.07, 0.05, "teal")
    key(0.068, 0.115, 0.032, 0.036, "gold")
    key(0.108, 0.115, 0.032, 0.036, "pink")
    # screen (faces the cashier, leaning back)
    R = Euler((rad(-12), 0, 0)).to_matrix()
    n = R @ Vector((0, -1, 0))
    c = Vector((0, 0.074, 0.262))
    b.box("plum", -0.035, 0.035, 0.058, 0.098, 0.162, 0.215, 0.008)
    b.add(rbox(0.27, 0.032, 0.138, 0.013, 2), "plum", Mx(c, R))
    sc = c + n * 0.018
    b.add(rbox(0.238, 0.005, 0.108, 0.002, 1), "gold", Mx(c + n * 0.0145, R))
    hw, hh = 0.112, 0.048
    zz = R @ Vector((0, 0, 1))
    xx = Vector((1, 0, 0))
    b.quad("screen", [sc - xx * hw - zz * hh, sc + xx * hw - zz * hh, sc + xx * hw + zz * hh, sc - xx * hw + zz * hh])
    ANCHORS["register"] = {"screen": {"centre": three(sc + n * 0.001), "normal": three(n), "width": 0.224, "height": 0.096}}
    # customer display on a short post, facing the customer (+Y)
    b.rod("gold", [(0, 0.122, 0.16), (0, 0.122, 0.34)], 0.0095, 10)
    b.box("plum", -0.085, 0.085, 0.106, 0.138, 0.33, 0.406, 0.011)
    dy, dz = 0.141, 0.368
    b.box("gold", -0.072, 0.072, 0.136, 0.14, dz - 0.029, dz + 0.029)
    b.quad("screen", [(0.067, dy, dz - 0.025), (-0.067, dy, dz - 0.025), (-0.067, dy, dz + 0.025), (0.067, dy, dz + 0.025)])
    ANCHORS["register"]["display"] = {"centre": three((0, dy + 0.001, dz)), "normal": three((0, 1, 0)), "width": 0.134, "height": 0.05}
    gem_mark(b, "gold", (0, 0.104, 0.368), 0.026)
    b.make()

def build_register_drawer():
    # Authored in the register's own frame: same position = closed. It slides toward the game's +Z.
    b = B("register_drawer")
    b.box("plum", -0.13, 0.13, -0.146, -0.132, 0.01, 0.063, 0.005)
    b.rod("gold", [(-0.04, -0.152, 0.037), (0.04, -0.152, 0.037)], 0.0065, 8)
    b.box("wood_trim", -0.127, 0.127, -0.134, 0.1, 0.01, 0.016)
    for x0, x1 in ((-0.127, -0.119), (0.119, 0.127)):
        b.box("wood_trim", x0, x1, -0.134, 0.1, 0.012, 0.05)
    b.box("wood_trim", -0.127, 0.127, 0.092, 0.1, 0.012, 0.05)
    for x in (-0.04, 0.04):
        b.box("wood_trim", x - 0.003, x + 0.003, -0.134, 0.1, 0.012, 0.042)
    b.box("wood_trim", -0.12, 0.12, -0.026, -0.02, 0.012, 0.04)
    for i, x in enumerate((-0.08, 0.0, 0.08)):
        for k in range(3):
            z = 0.02 + k * 0.006
            b.box("note", x - 0.03, x + 0.03, -0.015 + k * 0.002, 0.082, z - 0.0025, z + 0.0025)
        b.box("cream", x - 0.031, x + 0.031, 0.022, 0.042, 0.032, 0.0355)
        for dx, dy, h in ((-0.016, -0.1, 3), (0.015, -0.085, 2), (-0.01, -0.052, 2)):
            for j in range(h):
                b.add(lathe([(0, 0), (0.0155, 0.0), (0.0165, 0.003), (0.0155, 0.006), (0, 0.006)], 12),
                      "silver" if i == 0 else "gold", Mx((x + dx + j * 0.0015, dy, 0.016 + j * 0.0062)))
    b.make()
    ANCHORS["register_drawer"] = {"closed": [0.0, 0.0, 0.0], "slide": 0.14}

def build_card_reader():
    b = B("card_reader")
    b.add(prism_x([(-0.066, 0.0), (0.066, 0.0), (0.066, 0.056), (-0.066, 0.022)], 0.09, 0.008, 2), "teal")
    slope = math.atan2(0.034, 0.132)
    up = Vector((0, math.cos(slope), math.sin(slope)))
    nrm = Vector((0, -math.sin(slope), math.cos(slope)))
    base = Vector((0, -0.066, 0.022))
    def place(x, d, lift):
        return base + up * d + nrm * lift + Vector((x, 0, 0))
    for d in (0.022, 0.043, 0.064):
        for x in (-0.024, 0.0, 0.024):
            b.add(rbox(0.018, 0.015, 0.008, 0.003, 1), "cream" if d > 0.03 else "gold", Mx(place(x, d, 0.003), (slope, 0, 0)))
    b.add(rbox(0.074, 0.05, 0.006, 0.002, 1), "ink", Mx(place(0, 0.108, 0.001), (slope, 0, 0)))
    b.add(rbox(0.062, 0.038, 0.003, 0.001, 1), "screen", Mx(place(0, 0.108, 0.005), (slope, 0, 0)))
    b.make()

def build_money():
    b = B("coin")
    b.add(lathe([(0, 0), (0.024, 0.0), (0.027, 0.002), (0.027, 0.007), (0.024, 0.009), (0.02, 0.0065), (0, 0.0065)], 20), "gold")
    b.add(rbox(0.017, 0.017, 0.003, 0.001, 1), "gold", Mx((0, 0, 0.0072), (0, 0, rad(45))))
    b.make()
    b = B("banknote")
    b.box("note", -0.058, 0.058, -0.031, 0.031, 0.0, 0.004, 0.0012, 1)
    for x0, x1, y0, y1 in ((-0.051, 0.051, 0.021, 0.025), (-0.051, 0.051, -0.025, -0.021), (-0.051, -0.047, -0.025, 0.025), (0.047, 0.051, -0.025, 0.025)):
        b.quad("note_dark", [(x0, y0, 0.0044), (x1, y0, 0.0044), (x1, y1, 0.0044), (x0, y1, 0.0044)])
    b.add(lathe([(0.017, 0.0044), (0.0, 0.0048)], 20), "cream")
    b.quad("note_dark", [(0, -0.01, 0.005), (0.008, 0, 0.005), (0, 0.01, 0.005), (-0.008, 0, 0.005)])
    for x in (-0.035, 0.035):
        b.add(lathe([(0.007, 0.0044), (0.0, 0.0047)], 12), "note_dark", Mx((x, 0, 0)))
    b.make()

# =====================================================================================================
# jewelry (chunky, so it reads at a small size)
# =====================================================================================================
def cushion(b, mat, w, d, h, r=0.015):
    b.box(mat, -w / 2, w / 2, -d / 2, d / 2, 0.0, h, r, 3)

def ring_on(b, metal, z0, R=0.032, r=0.0075, stone_r=0.022, side=False):
    """An upright ring with its stone on top."""
    cz = z0 + R
    b.add(torus(R, r, 28, 8), metal, Mx((0, 0, cz), (rad(90), 0, 0)))
    top = cz + R
    b.add(lathe([(0.0, -0.002), (0.008, -0.002), (stone_r * 0.62, 0.012), (0.0, 0.012)], 12), metal, Mx((0, 0, top)))
    for k in range(4):
        a = PI / 4 + k * PI / 2
        b.rod(metal, [(math.cos(a) * stone_r * 0.5, math.sin(a) * stone_r * 0.5, top + 0.006),
                      (math.cos(a) * stone_r * 0.93, math.sin(a) * stone_r * 0.93, top + 0.024)], 0.0028, 6)
    b.add(brilliant(stone_r, stone_r), "stone", Mx((0, 0, top + 0.007)), smooth=False)
    if side:
        for s in (-1, 1):
            a = rad(33) * s
            c = Vector((math.sin(a) * (R + 0.004), 0, cz + math.cos(a) * (R + 0.004)))
            b.add(brilliant(0.0085, 0.0085), "stone", Mx(c, (0, a, 0)), smooth=False)

def build_rings():
    for name, metal, side in (("ring_gold", "gold", False), ("ring_silver", "silver", True)):
        b = B(name)
        cushion(b, "velvet_teal", 0.075, 0.056, 0.024, 0.011)
        ring_on(b, metal, 0.018, side=side)
        b.make()
    b = B("ring_box")
    b.box("plum", -0.05, 0.05, -0.048, 0.048, 0.0, 0.038, 0.009)
    b.box("cream", -0.042, 0.042, -0.04, 0.04, 0.03, 0.044, 0.006)
    b.box("gold", -0.052, 0.052, -0.05, 0.05, 0.028, 0.036, 0.002, 1)
    ring_on(b, "gold", 0.034, 0.024, 0.0065, 0.019)
    hinge = Mx((0, 0.048, 0.038), (rad(-103), 0, 0))
    b.add(rbox(0.1, 0.096, 0.022, 0.008, 2), "plum", hinge @ Mx((0, -0.048, 0.011)))
    b.add(rbox(0.082, 0.078, 0.008, 0.003, 1), "cream", hinge @ Mx((0, -0.048, -0.002)))
    b.make()

def build_necklace_stand():
    b = B("necklace_stand")
    b.add(lathe([(0, 0), (0.05, 0.0), (0.052, 0.008), (0.042, 0.016), (0, 0.016)], 24), "wood_trim")
    prof = [(0, 0.012), (0.05, 0.016), (0.072, 0.032), (0.07, 0.062), (0.05, 0.088), (0.03, 0.108), (0.026, 0.135), (0.03, 0.155), (0.022, 0.163), (0, 0.165)]
    sy = 0.56
    b.add(lathe(prof, 24, sy=sy), "velvet_teal")
    b.ball("gold", (0, 0, 0.17), (0.012, 0.012, 0.01), 10, 6)

    def radius(z):
        for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
            if z0 <= z <= z1:
                return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
        return 0.0

    def front(x, z, push):
        r = radius(z)
        return Vector((x, -sy * math.sqrt(max(r * r - x * x, 0.0)) - push, z))

    pts = []
    for k in range(17):
        t = -1 + k / 8
        x = 0.028 * math.copysign(abs(t) ** 0.8, t)
        z = 0.07 + 0.072 * abs(t) ** 1.25
        pts.append(front(x, z, 0.004))
    b.add(tube(pts, 0.0042, 6), "gold")
    for k in (3, 5, 11, 13):
        b.ball("gold", pts[k], (0.0068, 0.0068, 0.0068), 8, 6)
    set_stone(b, front(0, 0.052, 0.016), 0.019, "gold", 1.15)
    b.make()

def build_bracelet_cushion():
    b = B("bracelet_cushion")
    b.box("wood_trim", -0.08, 0.08, -0.04, 0.04, 0.0, 0.016, 0.007)
    for s in (-1, 1):
        x0, x1 = sorted((s * 0.066, s * 0.08))
        b.box("wood_trim", x0, x1, -0.03, 0.03, 0.01, 0.062, 0.006)
        b.ball("gold", (s * 0.084, 0, 0.048), (0.008, 0.013, 0.013), 10, 6)
    roll = Mx((0, 0, 0.048), (0, rad(90), 0))
    b.add(lathe([(0, -0.068), (0.026, -0.068), (0.031, -0.06), (0.031, 0.06), (0.026, 0.068), (0, 0.068)], 20), "velvet_teal", roll)
    # a band of stones and a plain gold bangle, both hanging round the roll
    for x, lean, stones in ((-0.024, rad(24), True), (0.036, rad(17), False)):
        M = Mx((x, 0, 0.048), (0, 0, lean)) @ Mx(rot=(0, rad(90), 0))
        b.add(torus(0.037, 0.0065 if stones else 0.008, 28, 8), "gold", M)
        if stones:
            for k in range(6):
                t = rad(-25 + k * 30)     # from just under the front, over the top
                d = Vector((0, -math.cos(t), math.sin(t)))
                R = Mx(rot=(0, 0, lean))
                c = Vector((x, 0, 0.048)) + R @ (d * 0.042)
                N = Matrix.Translation(c) @ aim((0, 0, 1), R @ d).to_4x4()
                b.add(brilliant(0.0115, 0.0115), "stone", N @ Mx((0, 0, -0.004)), smooth=False)
    b.make()

def build_earring_stand():
    b = B("earring_stand")
    b.add(lathe([(0, 0), (0.052, 0.0), (0.054, 0.008), (0.044, 0.016), (0, 0.016)], 24), "wood_trim")
    b.box("velvet_teal", -0.064, 0.064, 0.004, 0.018, 0.022, 0.135, 0.006)
    b.rod("gold", [(0, 0.011, 0.012), (0, 0.011, 0.03)], 0.007, 8)
    b.rod("gold", [(-0.064, -0.004, 0.128), (0.064, -0.004, 0.128)], 0.0045, 8)
    for s in (-1, 1):
        x = 0.034 * s
        b.add(torus(0.009, 0.0024, 16, 6), "gold", Mx((x, -0.006, 0.121), (rad(90), 0, 0)))
        b.ball("gold", (x, -0.008, 0.105), (0.0095, 0.008, 0.0095), 10, 6)
        b.rod("gold", [(x, -0.008, 0.1), (x, -0.008, 0.085)], 0.0025, 6)
        set_stone(b, (x, -0.012, 0.064), 0.018, "gold", 1.3)
    b.make()

def build_tiara_stand():
    b = B("tiara_stand")
    b.add(lathe([(0, 0), (0.07, 0.0), (0.078, 0.012), (0.074, 0.028), (0.052, 0.044), (0.02, 0.052), (0, 0.053)], 28, sy=0.85), "velvet_teal")
    R = 0.066

    def at(a, z):
        return Vector((math.sin(a) * R, -math.cos(a) * R * 0.85 + 0.004, z))

    band = [at(rad(-125 + 250 * k / 24), 0.04 + 0.012 * math.cos(rad(-90 + 180 * k / 24))) for k in range(25)]
    b.add(tube(band, 0.006, 8), "gold")
    for i, h in enumerate((0.022, 0.035, 0.052, 0.078, 0.052, 0.035, 0.022)):
        a = rad((i - 3) * 27)
        base_z = 0.04 + 0.012 * math.cos(a * 0.72)
        d = rad(15)
        pts = [at(a - d, base_z), at(a - d * 0.45, base_z + h * 0.55), at(a, base_z + h), at(a + d * 0.45, base_z + h * 0.55), at(a + d, base_z)]
        b.add(tube(pts, [0.0045, 0.0038, 0.0035, 0.0038, 0.0045], 6), "gold")
        b.ball("gold", at(a, base_z + h + 0.006), (0.006, 0.006, 0.006), 8, 5)
        rr = 0.017 if i == 3 else (0.01 if i in (2, 4) else 0.0075)
        c = at(a, base_z + h * 0.42 + 0.004)
        out = Vector((math.sin(a), -math.cos(a), 0))
        M = Matrix.Translation(c + out * 0.001) @ aim((0, 0, 1), out).to_4x4()
        b.add(brilliant(rr, rr), "stone", M, smooth=False)
    b.make()

def build_watch_cushion():
    b = B("watch_cushion")
    cushion(b, "velvet_teal", 0.11, 0.095, 0.034, 0.015)
    M = Mx((0, -0.004, 0.048), (rad(28), 0, 0))
    # strap: leather from the top and bottom of the dial, down over the cushion
    flat = lambda v: Vector((v.x * 2.3, v.y, v.z))
    for pts in ([M @ Vector((0, 0.036, -0.002)), (0, 0.05, 0.045), (0, 0.056, 0.022), (0, 0.05, 0.004)],
                [M @ Vector((0, -0.036, -0.002)), (0, -0.05, 0.03), (0, -0.054, 0.016), (0, -0.049, 0.004)]):
        b.add(warp(tube(pts, 0.0065, 8), flat), "plum")
    b.add(lathe([(0, -0.006), (0.036, -0.006), (0.04, 0.0), (0.037, 0.007), (0.033, 0.006), (0, 0.006)], 24), "gold", M)
    b.add(lathe([(0.031, 0.0065), (0.0, 0.008)], 24), "cream", M)
    for k in range(12):
        a = 2 * PI * k / 12
        b.add(rbox(0.003, 0.007, 0.002, 0.0006, 1), "ink", M @ Mx((math.sin(a) * 0.025, math.cos(a) * 0.025, 0.009), (0, 0, -a)))
    b.add(rbox(0.0035, 0.019, 0.002, 0.001, 1), "ink", M @ Mx((0.0065, 0.0046, 0.0105), (0, 0, rad(-55))))
    b.add(rbox(0.0028, 0.025, 0.002, 0.001, 1), "ink", M @ Mx((-0.006, 0.0085, 0.0115), (0, 0, rad(36))))
    b.ball("gold", M @ Vector((0.043, 0, 0)), (0.007, 0.007, 0.006), 8, 6)
    b.add(brilliant(0.006, 0.006), "stone", M @ Mx((0, 0.04, 0.003)), smooth=False)
    b.make()

def build_stone_tray():
    b = B("stone_tray")
    b.box("velvet", -0.14, 0.14, -0.095, 0.095, 0.0, 0.012, 0.004, 1)
    for s in (-1, 1):
        y0, y1 = sorted((s * 0.075, s * 0.1))
        b.box("velvet", -0.145, 0.145, y0, y1, 0.0, 0.028, 0.011, 3)
        x0, x1 = sorted((s * 0.12, s * 0.145))
        b.box("velvet", x0, x1, -0.1, 0.1, 0.0, 0.028, 0.011, 3)
    z = 0.003
    for s in (-1, 1):
        b.rod("gold", [(-0.14, s * 0.101, z), (0.14, s * 0.101, z)], 0.0035, 6)
        b.rod("gold", [(s * 0.146, -0.095, z), (s * 0.146, 0.095, z)], 0.0035, 6)
    b.make()
    ANCHORS["stone_tray"] = {"top": three((0, 0, 0.012))}

# =====================================================================================================
# room
# =====================================================================================================
DOOR_W, DOOR_H = 0.66, 1.3

def build_door():
    b = B("door_frame")
    for s in (-1, 1):
        x0, x1 = sorted((s * 0.333, s * 0.42))
        b.box("wood_trim", x0, x1, -0.06, 0.06, 0.0, DOOR_H + 0.01, 0.012)
        x0, x1 = sorted((s * 0.325, s * 0.43))
        b.box("gold", x0, x1, -0.07, 0.07, 0.0, 0.05, 0.008, 1)
    b.box("wood_trim", -0.44, 0.44, -0.065, 0.065, DOOR_H, DOOR_H + 0.1, 0.014)
    b.box("gold", -0.45, 0.45, -0.075, 0.075, DOOR_H + 0.098, DOOR_H + 0.122, 0.008, 1)
    gem_mark(b, "gold", (0, -0.068, DOOR_H + 0.05), 0.05)
    b.make()
    ANCHORS["door_frame"] = {"hinge": three((-DOOR_W / 2, 0, 0))}

    # the door's origin is its hinge; it reaches toward +X
    b = B("door")
    w, z0, z1 = DOOR_W, 0.008, DOOR_H - 0.004
    wx0, wx1, wz0, wz1 = 0.1, 0.56, 0.66, 1.17
    b.box("teal", 0.004, w - 0.004, -0.024, 0.024, z0, wz0, 0.008)
    b.box("teal", 0.004, w - 0.004, -0.024, 0.024, wz1, z1, 0.008)
    b.box("teal", 0.004, wx0, -0.024, 0.024, wz0 - 0.01, wz1 + 0.01, 0.006, 1)
    b.box("teal", wx1, w - 0.004, -0.024, 0.024, wz0 - 0.01, wz1 + 0.01, 0.006, 1)
    for s in (-1, 1):
        y = s * 0.025
        for xx in (wx0, (wx0 + wx1) / 2, wx1):
            b.rod("gold", [(xx, y, wz0), (xx, y, wz1)], 0.008, 6)
        for zz in (wz0, wz1):
            b.rod("gold", [(wx0, y, zz), (wx1, y, zz)], 0.008, 6)
        b.box("cream", 0.09, w - 0.09, y - 0.006, y + 0.006, 0.1, 0.5, 0.005, 1)
        b.box("teal", 0.14, w - 0.14, y + s * 0.004 - 0.005, y + s * 0.004 + 0.005, 0.15, 0.45, 0.004, 1)
        b.ball("gold", (w - 0.06, s * 0.05, 0.6), (0.026, 0.026, 0.026), 12, 8)
        b.rod("gold", [(w - 0.06, s * 0.02, 0.6), (w - 0.06, s * 0.045, 0.6)], 0.01, 8)
    y = 0.008
    b.quad("glass", [(wx0, -y, wz0), (wx1, -y, wz0), (wx1, -y, wz1), (wx0, -y, wz1)])
    b.quad("glass", [(wx1, y, wz0), (wx0, y, wz0), (wx0, y, wz1), (wx1, y, wz1)])
    b.make()

def disc_xz(b, mat, cx, cz, rx, rz, y, a0=0.0, a1=2 * PI, n=20):
    """A flat round shape facing front (-Y); a0..a1 gives a half disc for hills."""
    full = a1 - a0 >= 2 * PI - 1e-6
    pts = [(cx + math.cos(a) * rx, y, cz + math.sin(a) * rz) for a in (a0 + (a1 - a0) * k / n for k in range(n if full else n + 1))]
    b.quad(mat, pts)

def flat_xz(b, mat, x0, x1, z0, z1, y):
    b.quad(mat, [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)])

def build_window():
    b = B("window_big")
    hw, z0, z1 = 0.55, 0.05, 0.82
    flat_xz(b, "sky", -hw + 0.02, hw - 0.02, z0 + 0.02, z1 - 0.02, 0.018)
    disc_xz(b, "leaf", -0.22, z0 + 0.04, 0.3, 0.22, 0.014, 0.0, PI)
    disc_xz(b, "leaf2", 0.24, z0 + 0.04, 0.29, 0.17, 0.012, 0.0, PI)
    disc_xz(b, "lamp_glow", 0.3, 0.64, 0.06, 0.06, 0.012)
    for cx, cz in ((-0.24, 0.62), (0.1, 0.5)):
        for i, (dx, dz, r) in enumerate(((-0.06, 0.0, 0.045), (0.0, 0.022, 0.062), (0.065, 0.0, 0.042))):
            disc_xz(b, "cloud", cx + dx, cz + dz, r, r * 0.8, 0.010 - 0.001 * i, n=14)
    flat_xz(b, "glass", -hw + 0.02, hw - 0.02, z0 + 0.02, z1 - 0.02, -0.008)
    for s in (-1, 1):
        x0, x1 = sorted((s * (hw - 0.05), s * hw))
        b.box("wood_trim", x0, x1, -0.035, 0.035, z0, z1, 0.01)
        b.box("cream", s * 0.19 - 0.012, s * 0.19 + 0.012, -0.022, 0.0, z0, z1, 0.004, 1)
    b.box("wood_trim", -hw, hw, -0.035, 0.035, z0, z0 + 0.05, 0.01)
    b.box("wood_trim", -hw, hw, -0.035, 0.035, z1 - 0.05, z1, 0.01)
    b.box("cream", -hw, hw, -0.022, 0.0, 0.56, 0.584, 0.004, 1)
    b.box("cream", -hw - 0.04, hw + 0.04, -0.09, 0.035, 0.0, z0 + 0.012, 0.012)
    # curtains tied back, and a pelmet
    for s in (-1, 1):
        pts = [(s * 0.55, -0.06, z1 + 0.02), (s * 0.53, -0.062, 0.62), (s * 0.57, -0.065, 0.36), (s * 0.545, -0.062, 0.2), (s * 0.56, -0.06, 0.07)]
        g = tube(pts, [0.085, 0.07, 0.03, 0.055, 0.065], 12)
        g = warp(g, lambda v: Vector((v.x, -0.062 + (v.y + 0.062) * 0.38, v.z)))
        b.add(g, "velvet")
        b.add(torus(0.036, 0.009, 16, 6), "gold", Mx((s * 0.57, -0.065, 0.36), scale=(1, 0.55, 1)))
    b.box("velvet", -0.66, 0.66, -0.095, -0.02, z1 + 0.005, z1 + 0.075, 0.02)
    b.rod("gold", [(-0.66, -0.097, z1 + 0.015), (0.66, -0.097, z1 + 0.015)], 0.008, 6)
    b.make()

def build_rug():
    b = B("rug")
    b.box("velvet", -0.8, 0.8, -0.5, 0.5, 0.0, 0.008, 0.003, 1)
    def slab(mat, w, d, z):
        b.quad(mat, [(-w / 2, -d / 2, z), (w / 2, -d / 2, z), (w / 2, d / 2, z), (-w / 2, d / 2, z)])
    slab("gold", 1.48, 0.88, 0.0090)
    slab("teal", 1.43, 0.83, 0.0100)
    slab("cream", 1.25, 0.65, 0.0110)
    slab("velvet", 1.19, 0.59, 0.0120)
    def diamond(mat, cx, cy, rx, ry, z):
        b.quad(mat, [(cx, cy - ry, z), (cx + rx, cy, z), (cx, cy + ry, z), (cx - rx, cy, z)])
    diamond("gold", 0, 0, 0.36, 0.25, 0.013)
    diamond("teal", 0, 0, 0.29, 0.2, 0.014)
    diamond("pink", 0, 0, 0.12, 0.085, 0.015)
    for sx in (-1, 1):
        diamond("cream", sx * 0.46, 0, 0.07, 0.07, 0.013)
    for sx in (-1, 1):   # fringe
        for k in range(17):
            y = -0.46 + k * 0.0575
            b.box("cream", sx * 0.825 - 0.028, sx * 0.825 + 0.028, y - 0.01, y + 0.01, 0.0, 0.006)
    b.make()

def leaf(b, mat, base, tip, width):
    base, tip = Vector(base), Vector(tip)
    d = tip - base
    M = Matrix.Translation((base + tip) / 2) @ aim((0, 0, 1), d).to_4x4()
    b.add(sphere(8, 6), mat, M @ Matrix.Diagonal((width, width * 0.18, d.length / 2, 1.0)))

def pot(b, mat, r, h):
    b.add(lathe([(0, 0), (r * 0.66, 0.0), (r * 0.74, h * 0.06), (r, h * 0.86), (r * 1.1, h * 0.88), (r * 1.1, h), (r * 0.92, h), (r * 0.9, h * 0.9), (0, h * 0.9)], 24), mat)
    b.add(torus(r * 0.9, r * 0.07, 24, 6), "gold", Mx((0, 0, h * 0.55)))
    b.add(lathe([(r * 0.9, h * 0.9), (0.0, h * 0.95)], 16), "soil")

def build_plants():
    b = B("plant_big")
    pot(b, "teal", 0.15, 0.24)
    for k in range(13):
        a = k * 2.39996
        t = k / 12
        reach = 0.23 - 0.17 * t
        top = 0.34 + 0.34 * t
        base = Vector((math.cos(a) * reach * 0.45, math.sin(a) * reach * 0.45, top))
        tip = Vector((math.cos(a) * (reach + 0.06), math.sin(a) * (reach + 0.06), top + 0.07 + 0.12 * t))
        b.rod("leaf2", [(0, 0, 0.2), (base.x * 0.45, base.y * 0.45, top * 0.82), base], 0.008, 6)
        leaf(b, "leaf" if k % 3 else "leaf2", base - (tip - base) * 0.15, tip + (tip - base) * 0.35, 0.065)
    leaf(b, "leaf", (0, 0, 0.6), (0.01, 0, 0.82), 0.055)
    b.make()
    b = B("plant_small")
    pot(b, "plum", 0.065, 0.1)
    for k, (x, y, z, r) in enumerate(((0, 0, 0.165, 0.075), (-0.055, 0.01, 0.135, 0.05), (0.058, -0.008, 0.14, 0.052), (0.012, -0.045, 0.135, 0.045), (-0.012, 0.035, 0.205, 0.048))):
        b.ball("leaf" if k % 2 == 0 else "leaf2", (x, y, z), (r, r, r * 0.95), 12, 8)
    for x, y, z in ((-0.03, -0.062, 0.2), (0.048, -0.05, 0.172), (0.01, -0.07, 0.15), (-0.07, -0.028, 0.155), (0.03, -0.03, 0.245)):
        b.ball("pink", (x, y, z), (0.014, 0.012, 0.014), 8, 5)
        b.ball("gold", (x, y - 0.011, z), (0.006, 0.005, 0.006), 6, 4)
    b.make()

def build_lamp():
    b = B("lamp_floor")
    b.add(lathe([(0, 0), (0.13, 0.0), (0.135, 0.015), (0.1, 0.035), (0.03, 0.045), (0, 0.045)], 28), "gold")
    b.rod("gold", [(0, 0, 0.03), (0, 0, 0.98)], 0.014, 10)
    for z in (0.3, 0.72):
        b.ball("gold", (0, 0, z), (0.03, 0.03, 0.024), 12, 8)
    b.add(lathe([(0.175, 0.93), (0.15, 1.0), (0.115, 1.08), (0.09, 1.14)], 28), "lamp_shade")
    b.add(torus(0.175, 0.009, 32, 6), "velvet", Mx((0, 0, 0.93)))
    b.add(torus(0.09, 0.008, 24, 6), "velvet", Mx((0, 0, 1.14)))
    b.ball("lamp_glow", (0, 0, 0.99), (0.05, 0.05, 0.06), 12, 8)
    b.ball("gold", (0, 0, 1.165), (0.022, 0.022, 0.022), 10, 6)
    b.rod("gold", [(0, 0, 1.1), (0, 0, 1.15)], 0.007, 6)
    b.make()

def build_chandelier():
    b = B("chandelier")   # origin at the top; hangs down
    b.add(lathe([(0, -0.035), (0.04, -0.03), (0.07, -0.008), (0.072, 0.0), (0, 0.0)], 24), "gold")
    b.rod("gold", [(0, 0, -0.02), (0, 0, -0.2)], 0.008, 8)
    for k in range(4):
        b.add(torus(0.017, 0.004, 12, 6), "gold", Mx((0, 0, -0.05 - k * 0.04), (rad(90), 0, k * rad(90))))
    b.add(lathe([(0, -0.4), (0.02, -0.39), (0.055, -0.355), (0.022, -0.31), (0.035, -0.27), (0.05, -0.23), (0.018, -0.19), (0, -0.185)], 20), "gold")
    for k in range(6):
        a = 2 * PI * k / 6
        d = Vector((math.cos(a), math.sin(a), 0))
        def p(r, z):
            return d * r + Vector((0, 0, z))
        b.rod("gold", [p(0.03, -0.34), p(0.09, -0.39), p(0.17, -0.385), p(0.23, -0.34), p(0.24, -0.3)], 0.008, 8)
        b.add(lathe([(0, -0.3), (0.03, -0.298), (0.038, -0.278), (0, -0.278)], 14), "gold", Mx(d * 0.24))
        b.rod("cream", [p(0.24, -0.28), p(0.24, -0.215)], 0.012, 8, cap0="flat", cap1="flat")
        b.ball("lamp_glow", p(0.24, -0.192), (0.015, 0.015, 0.026), 10, 7)
        for r, z, s in ((0.24, -0.355, 0.022), (0.13, -0.44, 0.02)):
            b.rod("gold", [p(r, z + 0.055), p(r, z + 0.02)], 0.0018, 4)
            b.add(brilliant(s * 0.8, s * 0.8, 2.0, 6), "crystal", Mx(p(r, z - 0.016), scale=(1, 1, 1.5)), smooth=False)
    b.add(torus(0.13, 0.006, 36, 6), "gold", Mx((0, 0, -0.385)))
    b.add(brilliant(0.035, 0.035), "crystal", Mx((0, 0, -0.5), scale=(1, 1, 1.8)), smooth=False)
    b.rod("gold", [(0, 0, -0.39), (0, 0, -0.45)], 0.004, 6)
    b.make()

def build_sign():
    b = B("sign_board")
    b.box("wood_trim", -0.55, 0.55, -0.012, 0.025, 0.0, 0.3, 0.012)
    b.box("cream", -0.505, 0.505, -0.022, -0.008, 0.04, 0.26, 0.004, 1)
    for z in (0.033, 0.267):
        b.rod("gold", [(-0.515, -0.022, z), (0.515, -0.022, z)], 0.012, 8)
    for x in (-0.515, 0.515):
        b.rod("gold", [(x, -0.022, 0.033), (x, -0.022, 0.267)], 0.012, 8)
        for z in (0.033, 0.267):
            b.ball("gold", (x, -0.026, z), (0.022, 0.016, 0.022), 10, 6)
    for x in (-0.562, 0.562):
        b.add(brilliant(0.045, 0.045), "stone", facing_front((x, 0.004, 0.15)), smooth=False)
        b.add(torus(0.045, 0.008, 20, 6), "gold", Mx((x, -0.022, 0.15), (rad(90), 0, 0)))
    b.make()
    ANCHORS["sign_board"] = {"face": {"centre": three((0, -0.023, 0.15)), "normal": three((0, -1, 0)), "width": 0.98, "height": 0.2}}

def build_shelf():
    b = B("shelf")
    b.box("wood", -0.36, 0.36, -0.09, 0.09, 0.09, 0.118, 0.008)
    b.rod("gold", [(-0.355, -0.092, 0.104), (0.355, -0.092, 0.104)], 0.006, 6)
    for x in (-0.26, 0.26):
        b.rod("gold", [(x, 0.082, 0.008), (x, 0.082, 0.09)], 0.008, 8)
        b.rod("gold", [(x, 0.08, 0.012), (x, 0.01, 0.03), (x, -0.04, 0.086)], 0.007, 8)
    b.make()

def build_stool():
    b = B("stool")
    b.add(lathe([(0, 0.25), (0.11, 0.25), (0.125, 0.265), (0.12, 0.285), (0, 0.285)], 24), "wood")
    b.add(lathe([(0.11, 0.282), (0.122, 0.3), (0.105, 0.322), (0.06, 0.332), (0, 0.334)], 24), "velvet")
    b.add(torus(0.118, 0.006, 28, 6), "gold", Mx((0, 0, 0.284)))
    for k in range(3):
        a = 2 * PI * k / 3 + PI / 2
        b.rod("wood_trim", [(math.cos(a) * 0.13, math.sin(a) * 0.13, 0.012), (math.cos(a) * 0.07, math.sin(a) * 0.07, 0.255)], 0.017, 8)
    b.add(torus(0.103, 0.007, 24, 6), "gold", Mx((0, 0, 0.11)))
    b.make()

def build_bell():
    b = B("bell")
    b.add(lathe([(0, 0), (0.05, 0.0), (0.052, 0.008), (0.042, 0.014), (0, 0.014)], 24), "wood_trim")
    b.add(lathe([(0.042, 0.014), (0.043, 0.02), (0.036, 0.042), (0.022, 0.056), (0.006, 0.061), (0, 0.061)], 24), "gold")
    b.rod("gold", [(0, 0, 0.058), (0, 0, 0.072)], 0.005, 8)
    b.ball("gold", (0, 0, 0.074), (0.01, 0.01, 0.007), 10, 6)
    b.make()

def build_awning():
    b = B("awning")
    n, w = 9, 1.44
    sw = w / n
    path = [(0.17, 0.27), (0.07, 0.25), (-0.05, 0.2), (-0.13, 0.14), (-0.17, 0.085)]
    for i in range(n):
        x0, x1 = -w / 2 + i * sw, -w / 2 + (i + 1) * sw
        m = "awning_a" if i % 2 == 0 else "awning_b"
        for (ya, za), (yb, zb) in zip(path, path[1:]):
            b.quad(m, [(x0, yb, zb), (x1, yb, zb), (x1, ya, za), (x0, ya, za)])
        cx, y, z = (x0 + x1) / 2, path[-1][0], path[-1][1]
        pts = [(x0, y, z)]
        for k in range(9):
            a = PI + PI * k / 8
            pts.append((cx + math.cos(a) * sw / 2, y, z - 0.035 + math.sin(a) * 0.05))
        pts.append((x1, y, z))
        b.quad(m, pts)
    b.rod("gold", [(-w / 2 - 0.015, 0.17, 0.272), (w / 2 + 0.015, 0.17, 0.272)], 0.012, 8)
    b.rod("gold", [(-w / 2, -0.172, 0.087), (w / 2, -0.172, 0.087)], 0.007, 6)
    b.make()

def build_painting():
    b = B("painting")
    b.box("cream", -0.19, 0.19, -0.004, 0.014, 0.03, 0.31)
    flat_xz(b, "sky", -0.175, 0.175, 0.045, 0.295, -0.006)
    disc_xz(b, "lamp_glow", 0.09, 0.235, 0.032, 0.032, -0.007)
    disc_xz(b, "leaf", -0.065, 0.047, 0.11, 0.115, -0.008, 0.0, PI)
    disc_xz(b, "leaf2", 0.07, 0.047, 0.105, 0.085, -0.009, 0.0, PI)
    # a big gem sitting on the hills
    b.quad("plum", [(0.0, -0.011, 0.07), (0.07, -0.011, 0.155), (0.04, -0.011, 0.195), (-0.04, -0.011, 0.195), (-0.07, -0.011, 0.155)])
    b.quad("pink", [(0.0, -0.012, 0.085), (0.032, -0.012, 0.155), (0.0, -0.012, 0.19), (-0.032, -0.012, 0.155)])
    for z in (0.028, 0.312):
        b.rod("gold", [(-0.19, -0.008, z), (0.19, -0.008, z)], 0.022, 10)
    for x in (-0.19, 0.19):
        b.rod("gold", [(x, -0.008, 0.028), (x, -0.008, 0.312)], 0.022, 10)
        for z in (0.028, 0.312):
            b.ball("gold", (x, -0.012, z), (0.03, 0.022, 0.03), 10, 6)
    b.make()

def build_clock():
    b = B("clock")
    c = Vector((0, 0, 0.14))
    front = Mx(c, (rad(90), 0, 0))   # lathe's +Z now points to the front
    b.add(lathe([(0, -0.02), (0.125, -0.02), (0.135, 0.0), (0.12, 0.02), (0.112, 0.014), (0, 0.014)], 32), "plum", front)
    b.add(torus(0.122, 0.014, 36, 8), "gold", Mx(c + Vector((0, -0.012, 0)), (rad(90), 0, 0)))
    b.add(lathe([(0.108, 0.0145), (0.0, 0.016)], 32), "cream", front)
    for k in range(12):
        a = 2 * PI * k / 12
        h = 0.022 if k % 3 == 0 else 0.012
        b.add(rbox(0.007, 0.004, h, 0.0015, 1), "ink", Mx(c + Vector((math.sin(a) * 0.088, -0.017, math.cos(a) * 0.088)), (0, a, 0)))
    for a, length, w in ((rad(-60), 0.055, 0.01), (rad(60), 0.08, 0.007)):
        b.add(rbox(w, 0.004, length, 0.002, 1), "ink", Mx(c + Vector((math.sin(a) * length / 2, -0.021, math.cos(a) * length / 2)), (0, a, 0)))
    b.ball("gold", c + Vector((0, -0.024, 0)), (0.012, 0.008, 0.012), 10, 6)
    b.make()

def build_trim_and_pillar():
    b = B("floor_trim")
    b.box("wood_trim", -0.5, 0.5, -0.015, 0.015, 0.0, 0.085, 0.004, 1)
    b.rod("gold", [(-0.5, -0.011, 0.086), (0.5, -0.011, 0.086)], 0.007, 8, cap0="flat", cap1="flat")
    b.make()
    b = B("pillar")
    b.box("wood_trim", -0.095, 0.095, -0.095, 0.095, 0.0, 0.1, 0.01)
    b.add(lathe([(0.082, 0.1), (0.074, 0.13), (0.064, 0.15), (0.06, 1.46), (0.072, 1.48), (0.082, 1.51)], 24), "cream")
    for z, r in ((0.13, 0.076), (0.17, 0.064), (1.45, 0.064), (1.49, 0.076)):
        b.add(torus(r, 0.01, 24, 6), "gold", Mx((0, 0, z)))
    b.box("wood_trim", -0.095, 0.095, -0.095, 0.095, 1.51, 1.6, 0.01)
    b.box("gold", -0.102, 0.102, -0.102, 0.102, 1.51, 1.53, 0.006, 1)
    b.make()

# =====================================================================================================
# wardrobe: the golfer's head and torso, from par-for-the-curse/tools/build_assets.py
# =====================================================================================================
HC = Vector((0, 0, 0.175))          # head centre (head origin = neck base)
HR = (0.20, 0.185, 0.18)            # head radii x (width), y (depth), z (height)
TORSO_PROF = [(0, -0.02), (0.15, -0.015), (0.162, 0.03), (0.168, 0.09), (0.163, 0.15), (0.150, 0.20), (0.128, 0.245), (0.098, 0.278), (0.055, 0.297), (0, 0.302)]
TORSO_SY = 0.85

def head_pt(x, z, push=0.0):
    t = 1 - (x / HR[0]) ** 2 - ((z - HC.z) / HR[2]) ** 2
    y = -HR[1] * math.sqrt(max(t, 0.0))
    n = Vector((x / HR[0] ** 2, y / HR[1] ** 2, (z - HC.z) / HR[2] ** 2)).normalized()
    return Vector((x, y, z)) + n * push

def torso_r(z):
    for (r0, z0), (r1, z1) in zip(TORSO_PROF, TORSO_PROF[1:]):
        if z0 <= z <= z1 and z1 > z0:
            return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
    return TORSO_PROF[-1][0] if z > TORSO_PROF[-1][1] else TORSO_PROF[0][0]

def lerp_table(x, table):
    if x <= table[0][0]:
        return table[0][1]
    for (a, va), (b_, vb) in zip(table, table[1:]):
        if x <= b_:
            return va + (vb - va) * (x - a) / (b_ - a)
    return table[-1][1]

def ease_table(x, table):
    """Like lerp_table, but with soft corners."""
    if x <= table[0][0]:
        return table[0][1]
    for (a, va), (b_, vb) in zip(table, table[1:]):
        if x <= b_:
            t = (x - a) / (b_ - a)
            t = t * t * (3 - 2 * t)
            return va + (vb - va) * t
    return table[-1][1]

def hair_shell(b, hem_table, side=1.15, crown=1.065, inner=1.02, flare=0.0, na=40, ns=13, wave=0.0):
    """A closed shell of hair, fuller at the sides than on top. hem_table: (degrees from the face, lowest z)."""
    verts, faces = [], []
    grids = []
    for thick in (True, False):
        top = len(verts)
        verts.append((0.0, 0.0, HC.z + HR[2] * (crown if thick else inner)))
        rows = []
        for j in range(1, ns + 1):
            s = j / ns
            row = []
            for i in range(na):
                a = 2 * PI * i / na
                d = abs(math.degrees(math.atan2(math.sin(a), math.cos(a))))
                hem = ease_table(d, hem_table)
                # walk down the dome, then straight down, at an even pace
                dome = math.acos(max(-1.0, min(1.0, (hem - HC.z) / (HR[2] * crown)))) if hem > HC.z else PI / 2
                drop = max(0.0, HC.z - hem) / HR[2]
                along = s * (dome + drop)
                phi = min(along, dome)
                low = max(0.0, along - dome)
                if thick:
                    f = max(0.0, min(1.0, (phi - rad(35)) / rad(45)))
                    sc = crown + (side - crown) * f * f * (3 - 2 * f)
                else:
                    sc = inner
                r = math.sin(phi)
                z = HC.z + HR[2] * (crown if thick else inner) * math.cos(phi) - HR[2] * low
                if low > 0 and drop > 0:
                    u = low / drop
                    r = 1.0 + flare * u
                    if thick and j == ns:
                        r -= 0.08          # the ends turn under
                if thick and wave:
                    r *= 1.0 + wave * math.sin(a * 10) * s
                verts.append((HR[0] * sc * r * math.sin(a), -HR[1] * sc * r * math.cos(a), z))
                row.append(len(verts) - 1)
            rows.append(row)
        for i in range(na):
            faces.append([top, rows[0][i], rows[0][(i + 1) % na]])
        for j in range(ns - 1):
            for i in range(na):
                i2 = (i + 1) % na
                faces.append([rows[j][i], rows[j + 1][i], rows[j + 1][i2], rows[j][i2]])
        grids.append(rows)
    o, inn = grids[0][-1], grids[1][-1]
    for i in range(na):
        i2 = (i + 1) % na
        faces.append([o[i], inn[i], inn[i2], o[i2]])
    b.add(outward(verts, faces), "hair")

def build_hair():
    b = B("hair_bob", False)
    hair_shell(b, [(0, 0.318), (40, 0.305), (80, 0.085), (120, 0.06), (180, 0.072)], 1.17, flare=0.1)
    b.make()
    b = B("hair_long", False)
    hair_shell(b, [(0, 0.318), (36, 0.302), (78, 0.03), (120, -0.05), (180, -0.095)], 1.16, flare=0.14, wave=0.022)
    b.make()
    b = B("hair_bun", False)
    b.ball("hair", (0, 0.07, 0.395), (0.088, 0.084, 0.076), 18, 12)
    for x, y, z in ((-0.045, 0.05, 0.415), (0.045, 0.085, 0.42), (0.0, 0.11, 0.39)):
        b.ball("hair", (x, y, z), (0.052, 0.052, 0.048), 12, 9)
    b.add(torus(0.064, 0.015, 24, 8), "bow", Mx((0, 0.06, 0.34), (rad(-22), 0, 0)))
    b.make()
    b = B("hair_curly", False)
    n = 120
    for k in range(n):
        z = 1 - 2 * (k + 0.5) / n
        a = k * 2.39996
        r = math.sqrt(1 - z * z)
        p = Vector((HR[0] * 1.09 * r * math.sin(a), -HR[1] * 1.09 * r * math.cos(a), HC.z + HR[2] * 1.09 * z))
        d = abs(math.degrees(math.atan2(math.sin(a), math.cos(a))))
        if p.z < lerp_table(d, [(0, 0.335), (48, 0.325), (72, 0.17), (105, 0.1), (180, 0.08)]):
            continue
        rr = 0.047 + 0.009 * ((k * 7) % 5) / 4
        b.add(sphere(8, 5), "hair", Mx(p, (k * 0.7, k * 1.3, 0), (rr, rr, rr * 0.92)))
    b.make()
    b = B("hair_pony", False)
    b.add(tube([(0, 0.155, 0.3), (0, 0.25, 0.305), (0, 0.305, 0.23), (0, 0.31, 0.12), (0, 0.27, 0.025)],
               [0.045, 0.062, 0.064, 0.047, 0.01], 14, cap_rings=3), "hair")
    for s in (-1, 1):
        b.add(tube([(s * 0.012, 0.25, 0.31), (s * 0.05, 0.31, 0.22), (s * 0.04, 0.315, 0.11), (s * 0.015, 0.29, 0.06)], [0.02, 0.026, 0.02, 0.006], 8), "hair")
    b.add(torus(0.046, 0.016, 20, 8), "bow", Mx((0, 0.205, 0.31), (rad(-93), 0, 0)))
    hair_shell(b, [(0, 0.322), (45, 0.305), (75, 0.22), (115, 0.13), (180, 0.09)], 1.075, 1.055, na=32, ns=8)
    b.make()

def build_face_wear():
    for name, square in (("glasses_round", False), ("glasses_square", True)):
        b = B(name, False)
        y, z = -0.214, 0.19
        for s in (-1, 1):
            cx = 0.068 * s
            pts = []
            for k in range(25):
                a = 2 * PI * k / 24
                if square:
                    ux, uz = superellipse(a, 4.5)
                    pts.append(Vector((cx + ux * 0.052, y, z + uz * 0.042)))
                else:
                    pts.append(Vector((cx + math.cos(a) * 0.049, y, z + math.sin(a) * 0.049)))
            b.add(tube(pts, 0.0065, 7, None, None), "glasses")
            b.quad("lens", [(p.x, y, p.z) for p in pts[:-1]])
            ex = 0.12 if square else 0.117
            b.add(tube([(s * ex, y, z + 0.008), (s * 0.172, -0.165, z + 0.008), (s * 0.214, -0.055, z), (s * 0.226, 0.02, z - 0.012), (s * 0.214, 0.045, z - 0.045)], 0.0052, 6), "glasses")
        inner = 0.016 if square else 0.019
        b.add(tube([(-inner, y, z + 0.012), (0, y - 0.022, z + 0.024), (inner, y, z + 0.012)], 0.0052, 6), "glasses")
        b.make()
    b = B("earrings_hoop", False)
    for s in (-1, 1):
        b.add(torus(0.028, 0.0062, 24, 8), "gold", Mx((0.218 * s, -0.004, 0.09), (rad(90), 0, rad(48 * s))))
    b.make()
    b = B("beard", False)
    na, nz = 28, 6
    top = [(0, 0.026), (20, 0.028), (34, 0.062), (55, 0.09), (82, 0.165)]
    bot = [(0, -0.036), (30, -0.026), (55, 0.03), (82, 0.125)]
    verts, faces = [], []
    for outer in (True, False):
        for j in range(nz + 1):
            t = j / nz
            for i in range(na + 1):
                d = -82 + 164 * i / na
                a = rad(d)
                z = ease_table(abs(d), bot) * (1 - t) + ease_table(abs(d), top) * t
                edge = min(1.0, 4 * t * (1 - t) + 0.25) * (1.0 - (abs(d) / 82.0) ** 4 * 0.85)
                sc = 1.02 + 0.2 * edge if outer else 0.97
                r = math.sqrt(max(0.06, 1 - ((z - HC.z) / (HR[2] * 1.16)) ** 2))
                if outer and j > 0:
                    r *= 1.0 + 0.025 * math.sin(d * 0.28) * edge
                verts.append((HR[0] * sc * r * math.sin(a), -HR[1] * sc * r * math.cos(a), z))
    row, half = na + 1, (na + 1) * (nz + 1)
    for side in (0, half):
        for j in range(nz):
            for i in range(na):
                q = side + j * row + i
                faces.append([q, q + 1, q + row + 1, q + row])
    for i in range(na):                  # close the top and bottom edges
        for q in (i, nz * row + i):
            faces.append([q, q + 1, half + q + 1, half + q])
    for j in range(nz):                  # and the two ends by the ears
        for q in (j * row, j * row + na):
            faces.append([q, q + row, half + q + row, half + q])
    b.add(outward(verts, faces), "hair")
    b.make()

def torso_front_y(x, z, push):
    """Front of the torso (above the waist) or hips (below it), moved out by push."""
    if z >= 0.0:
        belly = 1.0 + 0.06 * math.exp(-((z - 0.08) / 0.09) ** 2)
        r = torso_r(z) * belly
        y = -TORSO_SY * math.sqrt(max(r * r - x * x, 0.0))
        if z < 0.03:
            y = min(y, -0.86 * math.sqrt(max(0.174 ** 2 - x * x, 0.0)))
        return y - push
    r = 0.168 + 0.12 * -z
    return -0.86 * math.sqrt(max(r * r - x * x, 0.0)) - push - 0.004

def apron_sheet(b, mat, z0, z1, width, push, nx=10, nz=16):
    verts, faces = [], []
    for j in range(nz + 1):
        z = z0 + (z1 - z0) * j / nz
        w = width(z)
        for i in range(nx + 1):
            x = -w + 2 * w * i / nx
            verts.append((x, torso_front_y(x, z, push), z))
    for j in range(nz):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append([a, a + 1, a + nx + 2, a + nx + 1])
    b.add((verts, faces, [None] * len(faces)), mat)

def build_torso_wear():
    b = B("apron", False)
    width = lambda z: lerp_table(z, [(-0.125, 0.102), (-0.09, 0.128), (0.02, 0.124), (0.07, 0.096), (0.12, 0.074), (0.205, 0.07)])
    apron_sheet(b, "apron", -0.125, 0.205, width, 0.019)
    # trim round the edge
    zs = [-0.125 + 0.33 * k / 18 for k in range(19)]
    for s in (-1, 1):
        b.add(tube([(s * width(z), torso_front_y(s * width(z), z, 0.021), z) for z in zs], 0.0065, 6), "apron_trim")
    for z in (-0.125, 0.205):
        w = width(z)
        b.add(tube([(-w + 2 * w * i / 8, torso_front_y(-w + 2 * w * i / 8, z, 0.021), z) for i in range(9)], 0.0065, 6), "apron_trim")
    # waist tie, pocket, a gem badge and the neck strap
    b.add(lathe([(0.168, -0.004), (0.176, 0.0), (0.178, 0.02), (0.173, 0.028), (0.165, 0.028)], 36, sy=0.87), "apron_trim")
    apron_sheet(b, "apron_trim", -0.085, -0.025, lambda z: 0.062, 0.026, 8, 5)
    y = torso_front_y(0.036, 0.155, 0.024)
    b.add(rbox(0.026, 0.01, 0.026, 0.004, 1), "gold", Mx((0.036, y, 0.155), (0, rad(45), 0)))
    for s in (-1, 1):
        b.add(tube([(s * 0.066, torso_front_y(s * 0.066, 0.2, 0.018), 0.2), (s * 0.1, -0.092, 0.262), (s * 0.122, -0.02, 0.288), (s * 0.08, 0.082, 0.29), (0, 0.108, 0.285)], 0.0085, 6), "apron_trim")
    b.make()
    b = B("bowtie", False)
    c = Vector((0, -0.128, 0.252))
    for s in (-1, 1):
        wing = lathe([(0.0, 0.0), (0.011, 0.002), (0.031, 0.047), (0.029, 0.057), (0.018, 0.062), (0.0, 0.058)], 16)
        b.add(wing, "bow", Mx(c, (0, rad(90 * s), 0), (1.0, 0.45, 1.0)))
    b.ball("bow", c + Vector((0, -0.006, 0)), (0.016, 0.015, 0.017), 12, 8)
    b.make()
    b = B("pearls", False)
    n = 33
    for k in range(n):
        a = 2 * PI * k / n
        f = max(0.0, math.cos(a)) ** 1.6
        z = 0.284 - 0.078 * f
        r = max(torso_r(z) + 0.012, 0.13) if z > 0.255 else torso_r(z) + 0.013
        rr = 0.0125 + 0.003 * f
        b.ball("pearl", (math.sin(a) * r, -math.cos(a) * (r * TORSO_SY + 0.004), z), (rr, rr, rr), 10, 7)
    y = -(torso_r(0.183) * TORSO_SY + 0.018)
    b.ball("gold", (0, y, 0.186), (0.009, 0.008, 0.009), 8, 6)
    b.ball("pearl", (0, y - 0.003, 0.166), (0.016, 0.015, 0.02), 12, 8)
    b.make()
    b = B("scarf", False)
    loop = [Vector((math.sin(a) * 0.116, -math.cos(a) * 0.108, 0.281 - 0.012 * math.cos(a) + 0.004 * math.sin(a * 3))) for a in (2 * PI * k / 28 for k in range(29))]
    b.add(tube(loop, 0.033, 10, None, None), "scarf")
    for x0, x1, z1, push in ((0.03, 0.058, 0.07, 0.02), (0.005, -0.012, 0.15, 0.004)):
        pts = []
        for k in range(7):
            t = k / 6
            z = 0.262 - (0.262 - z1) * t
            x = x0 + (x1 - x0) * t
            pts.append(Vector((x, torso_front_y(x, z, 0.022 + push), z)))
        g = tube(pts, [0.026, 0.03, 0.032, 0.033, 0.034, 0.034, 0.03], 10)
        line = [(p.z, p.y) for p in pts][::-1]
        g = warp(g, lambda v, l=line: Vector((v.x, lerp_table(v.z, l) + (v.y - lerp_table(v.z, l)) * 0.4, v.z)))
        b.add(g, "scarf")
        end = pts[-1]
        for dx in (-0.02, 0.0, 0.02):
            b.rod("scarf", [(end.x + dx, end.y, end.z - 0.008), (end.x + dx * 1.2, end.y - 0.002, end.z - 0.04)], 0.0058, 6)
    b.make()
    b = B("skirt", False)   # on the hips
    pleat = lambda a, z: 1.0 + 0.04 * math.sin(a * 12) * min(1.0, max(0.0, (0.0 - z) / 0.12))
    b.add(lathe([(0.228, -0.188), (0.242, -0.192), (0.245, -0.18), (0.221, -0.12), (0.2, -0.06), (0.19, -0.006), (0.188, 0.02), (0.158, 0.022),
                 (0.17, -0.02), (0.185, -0.065), (0.205, -0.125), (0.228, -0.188)], 60, rfn=pleat, sy=0.88), "skirt")
    b.add(torus(0.189, 0.009, 36, 6), "skirt", Mx((0, 0, 0.014), scale=(1, 0.88, 1)))
    b.make()

def build_carried():
    # origin at the handle; everything hangs below it
    b = B("handbag", False)
    b.add(tube([(0, -0.046, -0.075), (0, -0.038, -0.024), (0, 0, -0.004), (0, 0.038, -0.024), (0, 0.046, -0.075)], 0.0085, 8), "bag_trim")
    b.add(prism_x([(-0.078, -0.182), (0.078, -0.182), (0.062, -0.07), (-0.062, -0.07)], 0.082, 0.022, 3), "bag")
    b.add(rbox(0.09, 0.13, 0.022, 0.009, 2), "bag_trim", Mx((0, 0, -0.078)))
    for s in (-1, 1):
        b.add(rbox(0.008, 0.066, 0.038, 0.003, 1), "bag_trim", Mx((s * 0.041, 0, -0.103)))
        b.ball("gold", (s * 0.047, 0, -0.114), (0.008, 0.013, 0.013), 10, 6)
    b.make()
    b = B("shopping_bag", False)
    for s in (-1, 1):
        x = 0.028 * s
        b.add(tube([(x, -0.035, -0.075), (x * 0.7, -0.028, -0.026), (x * 0.25, 0, -0.004), (x * 0.7, 0.028, -0.026), (x, 0.035, -0.075)], 0.0055, 6), "bag_trim")
    b.add(prism_x([(-0.062, -0.21), (0.062, -0.21), (0.072, -0.07), (-0.072, -0.07)], 0.078, 0.007, 1), "bag")
    b.add(rbox(0.082, 0.148, 0.014, 0.004, 1), "bag_trim", Mx((0, 0, -0.074)))
    for s in (-1, 1):
        b.add(rbox(0.006, 0.044, 0.044, 0.002, 1), "gold", Mx((s * 0.04, 0, -0.14), (rad(45), 0, 0)))
    b.add(rbox(0.03, 0.006, 0.03, 0.002, 1), "gold", Mx((0, -0.068, -0.14), (0, rad(45), 0)))
    for x, y, lean in ((-0.012, -0.028, -0.5), (0.014, 0.018, 0.35)):
        b.add(lathe([(0.032, 0.0), (0.02, 0.018), (0.0, 0.038)], 8), "bag_trim", Mx((x, y, -0.072), (lean, 0, 0)))
    b.make()
    b = B("briefcase", False)
    b.add(tube([(0, -0.038, -0.036), (0, -0.03, -0.006), (0, 0.03, -0.006), (0, 0.038, -0.036)], 0.0085, 8), "bag_trim")
    b.add(rbox(0.064, 0.22, 0.14, 0.018, 3), "bag", Mx((0, 0, -0.102)))
    b.add(rbox(0.07, 0.226, 0.012, 0.004, 1), "bag_trim", Mx((0, 0, -0.07)))
    for y in (-0.058, 0.058):
        for s in (-1, 1):
            b.add(rbox(0.008, 0.022, 0.028, 0.003, 1), "gold", Mx((s * 0.036, y, -0.074)))
    for y in (-0.1, 0.1):
        for z in (-0.042, -0.162):
            b.ball("gold", (0, y, z), (0.034, 0.012, 0.012), 8, 5)
    b.make()

# =====================================================================================================
# export and checks
# =====================================================================================================
WARDROBE = ["hair_bob", "hair_bun", "hair_long", "hair_curly", "hair_pony", "glasses_round", "glasses_square", "earrings_hoop", "beard",
            "apron", "bowtie", "pearls", "scarf", "skirt", "handbag", "shopping_bag", "briefcase"]
SHOP = ["counter_main", "counter_end", "case_wall", "case_round", "register", "register_drawer", "card_reader",
        "ring_gold", "ring_silver", "ring_box", "necklace_stand", "bracelet_cushion", "earring_stand", "tiara_stand", "watch_cushion",
        "stone_brilliant", "stone_oval", "stone_step", "stone_cushion", "stone_tray", "coin", "banknote",
        "door_frame", "door", "window_big", "rug", "plant_big", "plant_small", "lamp_floor", "chandelier",
        "sign_board", "shelf", "stool", "bell", "awning", "painting", "clock", "floor_trim", "pillar"]
problems = []
TRIS = {}

def export_glb(fname, names):
    path = os.path.join(ASSETS, fname)
    for o in bpy.data.objects:
        o.select_set(False)
    for n in names:
        OBJ[n].select_set(True)
    bpy.context.view_layer.objects.active = OBJ[names[0]]
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                              export_materials="EXPORT", export_cameras=False, export_lights=False, export_texcoords=False,
                              export_animations=False, export_skins=False, export_morph=False, export_image_format="NONE",
                              export_extras=False)
    with open(path, "rb") as f:
        data = f.read()
    ln = struct.unpack("<I", data[12:16])[0]
    g = json.loads(data[20:20 + ln].decode("utf-8"))
    got = [n.get("name") for n in g["nodes"]]
    for n in names:
        if n not in got:
            problems.append(f"{fname}: missing node {n}")
    for n in g["nodes"]:
        if any(k in n for k in ("translation", "rotation", "scale", "children")):
            problems.append(f"{fname}: node {n.get('name')} has a transform or children")
        TRIS[n["name"]] = sum(g["accessors"][p["indices"]]["count"] // 3 for p in g["meshes"][n["mesh"]]["primitives"])
    size = os.path.getsize(path)
    total = sum(TRIS[n] for n in names)
    print(f"EXPORTED {fname}: {size / 1024:.0f} KB, {len(got)} nodes, {total} triangles, "
          f"materials: {sorted(m['name'] for m in g['materials'])}, blended: {sorted(m['name'] for m in g['materials'] if m.get('alphaMode') == 'BLEND')}")
    return size

def main():
    build_counter_main(); build_counter_end(); build_case_wall(); build_case_round()
    build_register(); build_register_drawer(); build_card_reader(); build_money()
    build_rings(); build_necklace_stand(); build_bracelet_cushion(); build_earring_stand(); build_tiara_stand(); build_watch_cushion()
    build_loose_stones(); build_stone_tray()
    build_door(); build_window(); build_rug(); build_plants(); build_lamp(); build_chandelier(); build_sign()
    build_shelf(); build_stool(); build_bell(); build_awning(); build_painting(); build_clock(); build_trim_and_pillar()
    build_hair(); build_face_wear(); build_torso_wear(); build_carried()

    size = export_glb("shop.glb", SHOP) + export_glb("wardrobe.glb", WARDROBE)
    for f in ("golfer.glb", "golfer.json"):
        shutil.copyfile(os.path.join(GOLF, f), os.path.join(ASSETS, f))
    size += os.path.getsize(os.path.join(ASSETS, "golfer.glb"))

    man = {
        "units": "metres; positions are [x, y, z] in game axes (+Y up, fronts face +Z)",
        "objects": {n: {"file": f, "bounds": bbox_three(OBJ[n]), "materials": sorted(m.name for m in OBJ[n].data.materials), "triangles": TRIS[n]}
                    for f, names in (("shop.glb", SHOP), ("wardrobe.glb", WARDROBE)) for n in names},
        "anchors": ANCHORS,
    }
    with open(os.path.join(ASSETS, "manifest.json"), "w") as f:
        json.dump(man, f, indent=1)

    print(f"GLB TOTAL {size / 1024:.0f} KB; shop {sum(TRIS[n] for n in SHOP)} triangles")
    if size > 2 * 1024 * 1024:
        problems.append(f"GLB files are {size / 1048576:.2f} MB, over 2 MB")
    if sum(TRIS[n] for n in SHOP) > 120000:
        problems.append("shop.glb is over 120k triangles")
    print("BIGGEST", sorted(TRIS.items(), key=lambda kv: -kv[1])[:8])
    if problems:
        for p in problems:
            print("PROBLEM:", p)
        sys.exit(1)
    print("BUILD OK")

main()
