"""Finished shop art for Aisle of the Damned: store fixtures (fix_*), goods (good_*), gear display pieces
(shop_gear_*) and shop decor (shop_*). Replaces the blockouts of the same name in assets/blockout/.

Everything is bmesh into one mesh per model. Color is painted per vertex (a gradient per part, warm tops,
cool undersides, baked ambient occlusion), so a model draws in one or two calls and needs no textures.
Materials by name: vc (matte), vc_shiny (glossy), tint / tint2 (white, the game recolors them: goods labels,
gear rarity and armor type), glow_<hex>_<strength> (emissive), glass_<hex>_<alpha> (see-through).
Fixtures keep their slot_NN empties (docs/MODELS.md): where a slot points, its local +Z is up and local -Y is
the side the customer looks from, so stock can follow a sloped bin.

Blender is Z up and models face -Y; the glTF export turns that into Y up, facing +Z.

  blender --background --factory-startup --python aisle-of-the-damned/tools/art/shop.py
  ... -- --only fix_shelf,good_ecto_soda     build a few
  ... -- --sheet                             also render docs/art/shop-models.png
"""
import bpy, bmesh, math, os, sys, random
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "assets", "blockout")
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ONLY = ARGS[ARGS.index("--only") + 1].split(",") if "--only" in ARGS else None
SHEET = "--sheet" in ARGS
os.makedirs(OUT, exist_ok=True)

# ---------------------------------------------------------------- palette (sRGB hex)
WOOD_DK, WOOD, WOOD_LT, HONEY = "#4a2f1d", "#7d5230", "#a87647", "#c79657"
IRON, STEEL, BRASS, GOLD = "#33353d", "#9099a6", "#c79a45", "#edc55c"
CREAM, PAPER, BURLAP, CHALK = "#f0e4c8", "#d6bf94", "#b3956a", "#26252b"
RED, RED_DK, TEAL, TEAL_DK, TEAL_LT = "#c63f2e", "#8e2a22", "#2d8580", "#1d5557", "#4fb0a6"
PURPLE, VIOLET, GREEN, LEAF, MOSS = "#6b3f8f", "#3d2a5a", "#5fae48", "#3f8a3a", "#4f6b2c"
WHITE, BLACK, BONE, STONE = "#f4f1ea", "#17161b", "#e8dfc6", "#6f6a72"
G_GREEN, G_CYAN, G_WARM, G_MOON, G_PURPLE, G_EMBER, G_YELLOW = "#7dff6a", "#6ff0d8", "#ffc46a", "#9db8ff", "#c08aff", "#ff8a2a", "#ffe45a"


def lin(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((v / 12.92) if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


# ---------------------------------------------------------------- the kit
class Model:
    def __init__(self, name):
        self.name, self.verts, self.faces, self.fpart, self.parts, self.slots = name, [], [], [], [], []


CUR = None
XF = [Matrix.Identity(4)]
RNG = random.Random(1)


class xf:
    """Everything emitted inside is moved by this transform (nestable)."""
    def __init__(self, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
        self.m = Matrix.Translation(loc) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4() @ Matrix.Diagonal((*scale, 1))

    def __enter__(self):
        XF.append(XF[-1] @ self.m)

    def __exit__(self, *a):
        XF.pop()


def _emit(bm, loc, rot, col, kind, grad):
    m = XF[-1] @ Matrix.Translation(loc)
    if rot:
        m = m @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts[:])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.verts.index_update()
    base, pid = len(CUR.verts), len(CUR.parts)
    zs = [v.co.z for v in bm.verts]
    for v in bm.verts:
        CUR.verts.append(v.co.copy())
    for f in bm.faces:
        CUR.faces.append([base + v.index for v in f.verts])
        CUR.fpart.append(pid)
    CUR.parts.append(dict(col=lin(col), kind=kind, grad=0.24 if grad is None else grad, z0=min(zs), z1=max(zs), jit=RNG.uniform(-0.05, 0.05)))
    bm.free()


def box(size, loc, col, rot=None, bevel=0.012, kind="o", grad=None, taper=None):
    """taper: (kx, ky) scale of the top face."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        k = taper if taper and v.co.z > 0 else (1, 1)
        v.co = Vector((v.co.x * size[0] * k[0], v.co.y * size[1] * k[1], v.co.z * size[2]))
    b = min(bevel, 0.45 * min(size))
    if b > 0.001:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=1, affect="EDGES", profile=0.5)
    _emit(bm, loc, rot, col, kind, grad)


def cyl(r, h, loc, col, rot=None, verts=12, r2=None, bevel=0.0, kind="o", grad=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts, radius1=r, radius2=r if r2 is None else r2, depth=h)
    if bevel > 0.001:
        rim = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6]
        bmesh.ops.bevel(bm, geom=rim, offset=bevel, segments=1, affect="EDGES", profile=0.5)
    _emit(bm, loc, rot, col, kind, grad)


def cone(r, h, loc, col, rot=None, verts=8, kind="o", grad=None):
    cyl(r, h, loc, col, rot, verts, r2=0.0, kind=kind, grad=grad)


def ball(r, loc, col, scale=(1, 1, 1), seg=10, rot=None, kind="o", grad=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(4, seg // 2 + 1), radius=r)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts[:])
    _emit(bm, loc, rot, col, kind, grad)


def ico(r, loc, col, scale=(1, 1, 1), sub=1, rot=None, kind="o", grad=None):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts[:])
    _emit(bm, loc, rot, col, kind, grad)


def lathe(profile, loc, col, verts=12, rot=None, kind="o", grad=None):
    """Revolve [(radius, z), ...] around Z, bottom to top. A radius of 0 closes to a point."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r <= 1e-6:
            rings.append([bm.verts.new((0, 0, z))])
        else:
            rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / verts), r * math.sin(2 * math.pi * i / verts), z)) for i in range(verts)])
    for a, b in zip(rings, rings[1:]):
        for i in range(verts):
            j = (i + 1) % verts
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                bm.faces.new((a[0], b[j], b[i]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    if len(rings[0]) > 1:
        bm.faces.new(list(reversed(rings[0])))
    if len(rings[-1]) > 1:
        bm.faces.new(rings[-1])
    _emit(bm, loc, rot, col, kind, grad)


def plate(pts, th, loc, col, rot=None, axis="z", kind="o", grad=None, bevel=0.0):
    """A flat polygon [(a, b), ...] with thickness. axis 'z': lies in XY. axis 'y': stands in XZ (faces -Y)."""
    bm = bmesh.new()
    lo = [bm.verts.new((a, b, -th / 2) if axis == "z" else (a, -th / 2, b)) for a, b in pts]
    hi = [bm.verts.new((a, b, th / 2) if axis == "z" else (a, th / 2, b)) for a, b in pts]
    n = len(pts)
    bm.faces.new(lo)
    bm.faces.new(list(reversed(hi)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((lo[i], hi[i], hi[j], lo[j]))
    if bevel > 0.001:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect="EDGES", profile=0.5)
    _emit(bm, loc, rot, col, kind, grad)


def tube(pts, radii, col, verts=6, loc=(0, 0, 0), rot=None, kind="o", grad=None):
    """A round tube through 3D points; radii is one number or one per point."""
    if not isinstance(radii, (list, tuple)):
        radii = [radii] * len(pts)
    P = [Vector(p) for p in pts]
    bm = bmesh.new()
    rings = []
    up = Vector((0, 0, 1))
    side = None
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        if side is None:
            side = t.cross(up)
            if side.length < 1e-4:
                side = t.cross(Vector((0, 1, 0)))
        side = (side - t * side.dot(t)).normalized()
        nrm = t.cross(side).normalized()
        rings.append([bm.verts.new(p + (side * math.cos(2 * math.pi * k / verts) + nrm * math.sin(2 * math.pi * k / verts)) * radii[i]) for k in range(verts)])
    for a, b in zip(rings, rings[1:]):
        for i in range(verts):
            j = (i + 1) % verts
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    _emit(bm, loc, rot, col, kind, grad)


def torus(R, r, loc, col, rot=None, seg=14, verts=6, kind="o", grad=None, arc=360):
    n = seg if arc >= 360 else seg + 1
    pts = [(R * math.cos(math.radians(arc) * i / seg), R * math.sin(math.radians(arc) * i / seg), 0) for i in range(n)]
    if arc >= 360:
        bm = bmesh.new()
        rings = []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            c = Vector((R * math.cos(a), R * math.sin(a), 0))
            out = Vector((math.cos(a), math.sin(a), 0))
            rings.append([bm.verts.new(c + (out * math.cos(2 * math.pi * k / verts) + Vector((0, 0, 1)) * math.sin(2 * math.pi * k / verts)) * r) for k in range(verts)])
        for s in range(seg):
            a, b = rings[s], rings[(s + 1) % seg]
            for i in range(verts):
                j = (i + 1) % verts
                bm.faces.new((a[i], a[j], b[j], b[i]))
        _emit(bm, loc, rot, col, kind, grad)
    else:
        with xf(loc, rot or (0, 0, 0)):
            tube(pts, r, col, verts=verts, kind=kind, grad=grad)


def slot(i, loc, rot=(0, 0, 0)):
    m = XF[-1] @ Matrix.Translation(loc) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
    CUR.slots.append((i, m))


def arc_pts(cx, cz, r, a0, a1, n):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cz + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


# ---------------------------------------------------------------- materials
_mats = {}


def material(name):
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    vc = m.node_tree.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Col"
    m.node_tree.links.new(vc.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.82
    b.inputs["Metallic"].default_value = 0.0
    if name == "vc_shiny":
        b.inputs["Roughness"].default_value = 0.32
    elif name.startswith("tint"):
        b.inputs["Roughness"].default_value = 0.6
    elif name.startswith("glow_"):
        _, hx, s = name.split("_")
        c = lin("#" + hx)
        b.inputs["Emission Color"].default_value = (*c, 1)
        b.inputs["Emission Strength"].default_value = float(s)
        b.inputs["Roughness"].default_value = 0.5
    elif name.startswith("glass_"):
        b.inputs["Alpha"].default_value = float(name.split("_")[2])
        b.inputs["Roughness"].default_value = 0.55
        m.surface_render_method = "BLENDED"
        m.use_backface_culling = False
    _mats[name] = m
    return m


def mat_name(p):
    k = p["kind"]
    if k == "o":
        return "vc"
    if k == "s":
        return "vc_shiny"
    if k == "t":
        return "tint"
    if k == "u":
        return "tint2"
    if k == "g":
        return "glass_%s_%s" % (p["hex"], p["strength"])
    return "glow_%s_%s" % (p["hex"], p["strength"])     # 'e'


def glow(col, strength=1.5):
    """kind for an emissive part."""
    return ("e", col.lstrip("#"), strength)


def glass(col="#bfe6ee", alpha=0.3):
    return ("g", col.lstrip("#"), alpha)


# ---------------------------------------------------------------- bake colors and ambient occlusion, make the object
_DIRS = []
for _i in range(14):
    _z = (_i + 0.5) / 14
    _r = math.sqrt(1 - _z * _z)
    _a = _i * 2.399963
    _DIRS.append(Vector((_r * math.cos(_a), _r * math.sin(_a), _z)))
AO_R = 0.42


def finish(mdl):
    for p in mdl.parts:
        if isinstance(p["kind"], tuple):
            k, hx, s = p["kind"]
            p["kind"], p["hex"], p["strength"] = k, hx, s
    mesh = bpy.data.meshes.new(mdl.name)
    mesh.from_pydata([tuple(v) for v in mdl.verts], [], mdl.faces)
    mesh.update()
    names = []
    for p in mdl.parts:
        n = mat_name(p)
        if n not in names:
            names.append(n)
            mesh.materials.append(material(n))
        p["mi"] = names.index(n)
    mesh.polygons.foreach_set("material_index", [mdl.parts[pi]["mi"] for pi in mdl.fpart])
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.set_sharp_from_angle(angle=math.radians(40))

    # occluders: everything solid (not glass, not glow)
    occ_faces = [f for f, pi in zip(mdl.faces, mdl.fpart) if mdl.parts[pi]["kind"] in ("o", "s", "t", "u")]
    tree = BVHTree.FromPolygons([tuple(v) for v in mdl.verts], occ_faces, all_triangles=False, epsilon=0.0) if occ_faces else None
    cols = [0.0] * (len(mesh.loops) * 4)
    vert_occ = {}
    loop_info = []
    for poly in mesh.polygons:
        p = mdl.parts[mdl.fpart[poly.index]]
        n = poly.normal
        # a frame around the face normal
        t = n.cross(Vector((0, 0, 1)))
        if t.length < 1e-3:
            t = n.cross(Vector((1, 0, 0)))
        t.normalize()
        b = n.cross(t)
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            co = mesh.vertices[vi].co
            occ = 0.0
            if tree and p["kind"] in ("o", "s", "t", "u"):
                o = co + n * 0.012 + (poly.center - co) * 0.06
                for d in _DIRS:
                    w = t * d.x + b * d.y + n * d.z
                    hit = tree.ray_cast(o, w, AO_R)
                    dist = hit[3] if hit[0] is not None else None
                    if w.z < -1e-3:                       # the floor occludes too
                        g = -o.z / w.z
                        if g < AO_R and (dist is None or g < dist):
                            dist = max(g, 0.0)
                    if dist is not None:
                        occ += (1 - dist / AO_R) * d.z
                occ /= sum(d.z for d in _DIRS)
            loop_info.append((li, vi, n.copy(), occ, p, co.z))
            vert_occ.setdefault(vi, []).append((n.copy(), occ))
    for li, vi, n, occ, p, z in loop_info:
        near = [o for nn, o in vert_occ[vi] if nn.dot(n) > 0.75]
        occ = sum(near) / len(near)
        c = p["col"]
        if p["kind"] in ("e", "g"):
            r, g, b = c
        else:
            span = p["z1"] - p["z0"]
            tt = (z - p["z0"]) / span if span > 1e-4 else 1.0
            if p["kind"] in ("t", "u"):
                c = (1, 1, 1)
            sh = (1 - p["grad"] * (1 - tt)) * (1 + p["jit"]) * (1.0 + 0.06 * n.z)
            warm = 0.5 + 0.5 * tt
            r, g, b = c[0] * sh * (0.95 + 0.07 * warm), c[1] * sh, c[2] * sh * (1.05 - 0.08 * warm)
            a = min(1.0, occ * 1.25) ** 0.85
            k = 1 - 0.62 * a
            r, g, b = r * k * (1 - 0.05 * a), g * k * (1 - 0.1 * a), b * k * (1 + 0.1 * a)      # shadows lean violet
        cols[li * 4:li * 4 + 4] = (min(1, max(0, r)), min(1, max(0, g)), min(1, max(0, b)), 1.0)
    attr = mesh.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
    attr.data.foreach_set("color", cols)
    mesh.color_attributes.active_color = attr
    mesh.color_attributes.render_color_index = 0
    ob = bpy.data.objects.new(mdl.name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    kids = []
    for i, m in mdl.slots:
        e = bpy.data.objects.new("slot_%02d" % i, None)
        e.empty_display_size = 0.06
        bpy.context.scene.collection.objects.link(e)
        e.parent = ob
        e.matrix_local = m
        kids.append(e)
    tris = sum(len(p.vertices) - 2 for p in mesh.polygons)
    return ob, kids, tris


def export(ob, kids):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    for k in kids:
        k.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, ob.name + ".glb"), export_format="GLB", use_selection=True,
                              export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
                              export_animations=False, export_yup=True, export_apply=False, export_normals=True, export_materials="EXPORT")


M = {}


def model(name):
    def wrap(f):
        M[name] = f
        return f
    return wrap


# ================================================================ store fixtures
def _bay_slots(n, w, y, z, start=1, rot=(0, 0, 0)):
    for i in range(n):
        slot(start + i, (-w / 2 + w / n * (i + 0.5), y, z), rot)


@model("fix_shelf")
def _():
    # A stepped market stand: four bays in front and low, four behind and high, so every slot shows from above.
    W = 1.88
    box((1.94, 0.9, 0.09), (0, 0, 0.045), WOOD_DK, bevel=0.02)
    box((W, 0.44, 0.32), (0, -0.2, 0.25), TEAL, bevel=0.01)                    # front cabinet
    for i in range(4):
        box((0.36, 0.012, 0.2), (-0.705 + i * 0.47, -0.425, 0.25), TEAL_LT, bevel=0.004, grad=0.1)
    box((W + 0.04, 0.48, 0.05), (0, -0.21, 0.425), HONEY, bevel=0.012)          # lower deck, top at 0.45
    box((W, 0.44, 0.84), (0, 0.22, 0.51), TEAL_DK, bevel=0.01)                 # block under the upper deck
    box((W + 0.04, 0.46, 0.05), (0, 0.22, 0.945), HONEY, bevel=0.012)           # upper deck, top at 0.97
    box((W, 0.05, 0.66), (0, 0.43, 1.28), WOOD, bevel=0.01)                     # back board
    for i in range(6):
        box((0.27, 0.014, 0.6), (-0.775 + i * 0.31, 0.4, 1.28), WOOD_LT if i % 2 else HONEY, bevel=0.006, grad=0.3)
    for x in (-0.94, 0.94):
        box((0.09, 0.09, 1.72), (x, 0.42, 0.86), WOOD_DK, bevel=0.015)
        ball(0.07, (x, 0.42, 1.76), BRASS, seg=8, kind="s")
        box((0.05, 0.46, 0.52), (x, -0.21, 0.26), WOOD_DK, bevel=0.01)          # low end panels
        box((0.05, 0.42, 0.14), (x, 0.2, 1.02), WOOD_DK, bevel=0.01)
        box((0.05, 0.47, 0.1), (x, -0.21, 0.5), WOOD_DK, bevel=0.01)
    box((1.3, 0.07, 0.24), (0, 0.43, 1.74), WOOD_DK, bevel=0.02)                # header board
    box((1.18, 0.02, 0.15), (0, 0.39, 1.74), PAPER, bevel=0.006, grad=0.08)
    for x, c in ((-0.45, RED), (0, G_YELLOW), (0.45, RED)):
        box((0.2, 0.012, 0.06), (x, 0.377, 1.74), c, bevel=0.0, grad=0.0)
    box((W, 0.03, 0.075), (0, -0.452, 0.4), CREAM, bevel=0.006, grad=0.05)      # price rails
    box((W, 0.03, 0.075), (0, -0.012, 0.92), CREAM, bevel=0.006, grad=0.05)
    for x in (-0.47, 0, 0.47):
        box((0.028, 0.42, 0.1), (x, -0.2, 0.5), WOOD, bevel=0.006)
        box((0.028, 0.4, 0.1), (x, 0.21, 1.02), WOOD, bevel=0.006)
    _bay_slots(4, W, -0.2, 0.45)
    _bay_slots(4, W, 0.2, 0.97, start=5)


@model("fix_fridge")
def _():
    # Upright glass-door cooler, cold cursed light inside. Slots 1-2 top shelf, 3-4 middle, 5-6 bottom.
    box((0.94, 0.84, 0.2), (0, 0, 0.1), IRON, bevel=0.02)
    for i in range(5):
        box((0.1, 0.02, 0.1), (-0.3 + i * 0.15, -0.425, 0.1), BLACK, bevel=0.0, grad=0)
    box((0.94, 0.06, 1.6), (0, 0.39, 1.0), STEEL, bevel=0.012)
    for x in (-0.44, 0.44):
        box((0.06, 0.84, 1.6), (x, 0, 1.0), WHITE, bevel=0.015, grad=0.3)
    box((0.96, 0.86, 0.24), (0, 0, 1.92), TEAL_DK, bevel=0.03)                  # header
    box((0.7, 0.02, 0.13), (0, -0.432, 1.92), None or "#0f2a2e", bevel=0.004, grad=0)
    box((0.6, 0.012, 0.07), (0, -0.445, 1.92), "#bff8ff", bevel=0.0, kind=glow(G_CYAN, 2.2))
    box((0.82, 0.012, 1.56), (0, 0.352, 1.0), "#2f6f78", bevel=0.0, kind=glow("#3fa8b8", 0.45))     # lit back wall
    for x in (-0.4, 0.4):
        box((0.014, 0.05, 1.5), (x, -0.32, 1.0), "#8fe8f0", bevel=0.0, kind=glow(G_CYAN, 0.9))    # light strips
    for z in (0.5, 0.95, 1.4):
        box((0.82, 0.62, 0.025), (0, 0.03, z), "#9fb4b8", bevel=0.0, grad=0.05)
        box((0.82, 0.02, 0.05), (0, -0.3, z + 0.005), CREAM, bevel=0.0, grad=0.05)                 # price rail
    # door: frame and glass, handle on the right
    for x in (-0.43, 0.43):
        box((0.06, 0.035, 1.6), (x, -0.41, 1.0), STEEL, bevel=0.01, kind="s")
    for z in (0.225, 1.775):
        box((0.9, 0.035, 0.05), (0, -0.41, z), STEEL, bevel=0.01, kind="s")
    box((0.82, 0.012, 1.52), (0, -0.41, 1.0), "#cfeef2", bevel=0.0, kind=glass("#a8dce4", 0.13))
    box((0.035, 0.05, 0.5), (0.36, -0.45, 1.05), IRON, bevel=0.012)
    for x in (-0.3, -0.12, 0.1, 0.27):                                           # icicles under the header
        cone(0.03, 0.1 + 0.05 * ((x * 37) % 1), (x, -0.4, 1.76), "#dff6ff", rot=(180, 0, 0), verts=5, kind=glow("#bfeaff", 0.5))
    for i, z in enumerate((1.4125, 0.9625, 0.5125)):
        _bay_slots(2, 0.8, -0.14, z, start=1 + i * 2)


@model("fix_bin")
def _():
    # Slanted produce crate on legs, four compartments, a chalk sign on a stick.
    for x in (-0.4, 0.4):
        for y, h in ((-0.36, 0.5), (0.36, 0.78)):
            box((0.08, 0.08, h), (x, y, h / 2), WOOD_DK, bevel=0.012)
    box((0.86, 0.04, 0.06), (0, -0.36, 0.18), WOOD_DK, bevel=0.008)
    box((0.04, 0.76, 0.06), (-0.4, 0, 0.18), WOOD_DK, bevel=0.008)
    box((0.04, 0.76, 0.06), (0.4, 0, 0.18), WOOD_DK, bevel=0.008)
    TILT = 20
    with xf((0, 0, 0.62), (TILT, 0, 0)):
        box((0.92, 0.86, 0.05), (0, 0, 0), WOOD, bevel=0.01)
        box((0.86, 0.8, 0.02), (0, 0, 0.034), BURLAP, bevel=0.0, grad=0.1)
        for y, c in ((-0.43, WOOD_LT), (0.43, WOOD)):
            box((0.96, 0.045, 0.2), (0, y, 0.08), c, bevel=0.01)
            box((0.96, 0.05, 0.03), (0, y, 0.03), WOOD_DK, bevel=0.0)
        for x in (-0.46, 0.46):
            box((0.045, 0.9, 0.2), (x, 0, 0.08), WOOD_LT, bevel=0.01)
        box((0.03, 0.82, 0.14), (0, 0, 0.08), WOOD_DK, bevel=0.006)
        box((0.88, 0.03, 0.14), (0, 0, 0.08), WOOD_DK, bevel=0.006)
        box((0.5, 0.02, 0.1), (0, -0.46, 0.08), CREAM, bevel=0.004, grad=0.05)          # price strip on the front board
        slot(1, (-0.22, -0.21, 0.045)); slot(2, (0.22, -0.21, 0.045))
        slot(3, (-0.22, 0.21, 0.045)); slot(4, (0.22, 0.21, 0.045))
    box((0.03, 0.03, 0.75), (0.4, 0.4, 1.1), WOOD_DK, bevel=0.0)
    box((0.42, 0.03, 0.26), (0.2, 0.4, 1.42), WOOD_DK, bevel=0.01)
    box((0.36, 0.012, 0.2), (0.2, 0.382, 1.42), CHALK, bevel=0.0, grad=0.05)
    for z, w in ((1.47, 0.24), (1.42, 0.18), (1.37, 0.22)):
        box((w, 0.006, 0.022), (0.2, 0.374, z), CREAM, bevel=0.0, grad=0)


@model("fix_endcap")
def _():
    # Three round tiers and a sale starburst.
    cyl(0.48, 0.1, (0, 0, 0.05), WOOD_DK, verts=16, bevel=0.015)
    for i, (r, z) in enumerate(((0.46, 0.34), (0.34, 0.74), (0.22, 1.12))):
        cyl(r, 0.05, (0, 0, z), HONEY, verts=16, bevel=0.012)
        cyl(r + 0.012, 0.05, (0, 0, z - 0.03), RED, verts=16)
        slot(i + 1, (0, -r * 0.45, z + 0.025))
    cyl(0.05, 1.5, (0, 0, 0.75), WOOD, verts=8)
    star = []
    for i in range(16):
        r = 0.3 if i % 2 == 0 else 0.21
        star.append((r * math.cos(math.radians(i * 22.5)), 1.72 + r * math.sin(math.radians(i * 22.5))))
    plate(star, 0.04, (0, 0, 0), G_YELLOW, axis="y", grad=0.1)
    plate([(x * 0.62, 1.72 + (z - 1.72) * 0.62) for x, z in star], 0.05, (0, 0, 0), RED, axis="y", grad=0.1)


@model("fix_armor_rack")
def _():
    # Gear stand: two ledges in front of a slatted back, slots 1-2 up, 3-4 down.
    box((0.94, 0.62, 0.08), (0, 0, 0.04), WOOD_DK, bevel=0.02)
    for x in (-0.42, 0.42):
        box((0.08, 0.08, 1.7), (x, 0.22, 0.89), WOOD_DK, bevel=0.015)
        ball(0.06, (x, 0.22, 1.78), BRASS, seg=8, kind="s")
        box((0.06, 0.5, 0.06), (x, 0.0, 0.52), WOOD_DK, bevel=0.01, rot=(0, 0, 0))
    for i in range(5):
        box((0.15, 0.03, 1.36), (-0.3 + i * 0.15, 0.24, 0.9), WOOD if i % 2 else WOOD_LT, bevel=0.008, grad=0.3)
    box((0.92, 0.07, 0.1), (0, 0.22, 1.62), WOOD_DK, bevel=0.015)
    box((0.86, 0.46, 0.045), (0, -0.04, 0.5), HONEY, bevel=0.012)                 # lower ledge, top at 0.5225
    box((0.86, 0.26, 0.045), (0, 0.1, 1.06), HONEY, bevel=0.012)                  # upper ledge, top at 1.0825
    box((0.86, 0.025, 0.07), (0, -0.275, 0.485), CREAM, bevel=0.004, grad=0.05)
    box((0.86, 0.025, 0.07), (0, -0.035, 1.045), CREAM, bevel=0.004, grad=0.05)
    box((0.04, 0.3, 0.3), (-0.42, 0.06, 0.9), WOOD_DK, bevel=0.008)
    box((0.04, 0.3, 0.3), (0.42, 0.06, 0.9), WOOD_DK, bevel=0.008)
    plate([(-0.14, 1.7), (0.14, 1.7), (0.14, 1.9), (0, 1.99), (-0.14, 1.9)], 0.04, (0, 0.22, 0), PURPLE, axis="y", bevel=0.008)   # crest
    ico(0.045, (0, 0.19, 1.84), GOLD, kind="s")
    _bay_slots(2, 0.84, 0.08, 1.0825, start=1)
    _bay_slots(2, 0.84, -0.1, 0.5225, start=3)


@model("fix_checkout")
def _():
    # The till: customers on the -Y side, the cashier behind. Belt on the left, brass register on the right.
    box((1.9, 0.82, 0.09), (0, 0, 0.045), WOOD_DK, bevel=0.02)
    box((1.84, 0.74, 0.76), (0, 0, 0.47), TEAL, bevel=0.015)
    for i in range(5):
        box((0.31, 0.014, 0.52), (-0.72 + i * 0.36, -0.372, 0.47), TEAL_LT if i % 2 == 0 else TEAL_DK, bevel=0.006, grad=0.12)
    box((1.84, 0.02, 0.06), (0, -0.375, 0.79), WOOD_DK, bevel=0.0)
    box((1.92, 0.84, 0.07), (0, 0, 0.885), HONEY, bevel=0.018)                   # counter top at 0.92
    box((1.0, 0.5, 0.02), (-0.4, -0.02, 0.925), BLACK, bevel=0.0, grad=0)         # belt
    for i in range(6):
        box((0.02, 0.5, 0.004), (-0.82 + i * 0.17, -0.02, 0.937), "#3a3a44", bevel=0.0, grad=0)
    for y in (-0.29, 0.25):
        box((1.04, 0.035, 0.035), (-0.4, y, 0.935), STEEL, bevel=0.008, kind="s")
    box((0.03, 0.56, 0.05), (0.13, -0.02, 0.945), RED, bevel=0.01, kind="s")      # divider bar
    # register
    with xf((0.56, 0.02, 0.92)):
        box((0.4, 0.36, 0.14), (0, 0, 0.07), BRASS, bevel=0.02, kind="s")
        box((0.36, 0.2, 0.2), (0, 0.07, 0.22), BRASS, bevel=0.03, kind="s", taper=(0.9, 0.7))
        box((0.3, 0.02, 0.1), (0, -0.01, 0.25), "#0c1f10", rot=(-25, 0, 0), bevel=0.004, grad=0)
        box((0.24, 0.012, 0.06), (0, -0.022, 0.252), "#d8ffd0", rot=(-25, 0, 0), bevel=0.0, kind=glow(G_GREEN, 2.4))
        for i in range(4):
            for j in range(2):
                cyl(0.022, 0.03, (-0.12 + i * 0.08, -0.12 + j * 0.06, 0.15 + j * 0.012), CREAM, verts=6)
        box((0.36, 0.03, 0.07), (0, -0.19, 0.06), WOOD_DK, bevel=0.008)
        ball(0.018, (0, -0.21, 0.06), GOLD, seg=6, kind="s")
        tube([(0.21, 0, 0.1), (0.25, 0, 0.2), (0.25, 0, 0.3)], 0.014, IRON, verts=5)
        ball(0.03, (0.25, 0, 0.31), RED, seg=6, kind="s")
    # lane light on a pole
    box((0.05, 0.05, 1.2), (0.9, 0.34, 1.52), IRON, bevel=0.01)
    box((0.3, 0.1, 0.3), (0.9, 0.34, 2.2), WOOD_DK, bevel=0.02)
    box((0.22, 0.11, 0.22), (0.9, 0.34, 2.2), "#fff0c0", bevel=0.0, kind=glow(G_WARM, 2.0))
    cone(0.2, 0.1, (0.9, 0.34, 2.4), WOOD_DK, verts=4, rot=(0, 0, 45))
    # impulse rack on the front, bell, a few coins
    box((0.5, 0.1, 0.03), (-0.55, -0.44, 0.6), WOOD, bevel=0.006)
    for i, c in enumerate((RED, G_YELLOW, PURPLE, GREEN)):
        box((0.09, 0.07, 0.11), (-0.73 + i * 0.12, -0.44, 0.67), c, bevel=0.012)
    box((0.5, 0.1, 0.03), (-0.55, -0.44, 0.34), WOOD, bevel=0.006)
    for i, c in enumerate((TEAL_LT, RED, CREAM, G_YELLOW)):
        box((0.09, 0.07, 0.11), (-0.73 + i * 0.12, -0.44, 0.41), c, bevel=0.012)
    cyl(0.05, 0.02, (0.2, 0.28, 0.93), IRON, verts=8)
    ball(0.045, (0.2, 0.28, 0.955), BRASS, scale=(1, 1, 0.75), seg=8, kind="s")
    for x, y in ((0.3, -0.25), (0.34, -0.2), (0.27, -0.19)):
        cyl(0.022, 0.012, (x, y, 0.926), GOLD, verts=6, kind="s")
    # cashier side: open shelf with bags
    box((1.5, 0.02, 0.4), (0, 0.372, 0.5), WOOD_DK, bevel=0.0)
    for i in range(3):
        box((0.3, 0.05, 0.22), (-0.5 + i * 0.4, 0.39, 0.46), PAPER, bevel=0.01)


@model("fix_door")
def _():
    # Timber frame and double doors seen from the street side (-Y). The right leaf stands ajar, into the shop.
    for x in (-1.02, 1.02):
        box((0.18, 0.26, 2.6), (x, 0, 1.3), WOOD_DK, bevel=0.02)
        box((0.24, 0.32, 0.22), (x, 0, 0.11), STONE, bevel=0.03)
    box((2.3, 0.3, 0.2), (0, 0, 2.6), WOOD_DK, bevel=0.02)
    box((2.5, 0.5, 0.06), (0, -0.2, 0.03), STONE, bevel=0.02)                     # threshold
    box((2.0, 0.1, 0.5), (0, -0.06, 2.98), WOOD, bevel=0.02)                      # sign board (the game writes on it)
    box((2.12, 0.12, 0.07), (0, -0.06, 3.26), WOOD_DK, bevel=0.015)
    box((2.12, 0.12, 0.07), (0, -0.06, 2.71), WOOD_DK, bevel=0.015)
    for x in (-1.03, 1.03):
        box((0.07, 0.12, 0.62), (x, -0.06, 2.98), WOOD_DK, bevel=0.015)

    def leaf(hand):
        w = 0.9
        cx = hand * w / 2
        for x in (cx - w / 2 + 0.05, cx + w / 2 - 0.05):
            box((0.1, 0.07, 2.4), (x, 0, 1.25), WOOD, bevel=0.012)
        for z in (0.1, 1.0, 2.4):
            box((w, 0.07, 0.12), (cx, 0, z), WOOD, bevel=0.012)
        box((w - 0.18, 0.04, 0.82), (cx, 0, 0.55), WOOD_LT, bevel=0.01)
        box((w - 0.2, 0.02, 1.3), (cx, 0, 1.7), "#ffe2a8", bevel=0.0, kind=glass("#ffd890"))
        box((0.02, 0.05, 1.3), (cx, 0, 1.7), WOOD, bevel=0.0)
        box((w - 0.2, 0.05, 0.02), (cx, 0, 1.7), WOOD, bevel=0.0)
        box((0.03, 0.1, 0.3), (cx + hand * (w / 2 - 0.12), -0.05, 1.15), BRASS, bevel=0.01, kind="s")
    with xf((-0.93, 0, 0)):
        leaf(1)
    with xf((0.93, 0, 0), (0, 0, 38)):
        leaf(-1)
    for x in (-1.02, 1.02):                                                       # lanterns on the posts
        tube([(x, -0.13, 2.25), (x, -0.3, 2.3), (x, -0.3, 2.2)], 0.018, IRON, verts=5)
        box((0.16, 0.16, 0.04), (x, -0.3, 2.19), IRON, bevel=0.008)
        box((0.11, 0.11, 0.2), (x, -0.3, 2.07), "#ffe9b0", bevel=0.0, kind=glow(G_WARM, 2.6))
        for dx, dy in ((-0.06, -0.06), (0.06, -0.06), (-0.06, 0.06), (0.06, 0.06)):
            box((0.016, 0.016, 0.2), (x + dx, -0.3 + dy, 2.07), IRON, bevel=0.0)
        box((0.16, 0.16, 0.03), (x, -0.3, 1.96), IRON, bevel=0.008)
    tube([(0.25, -0.02, 2.5), (0.25, -0.16, 2.46), (0.25, -0.16, 2.4)], 0.012, IRON, verts=5)     # shop bell
    lathe([(0.0, 0.0), (0.06, 0.0), (0.05, 0.05), (0.02, 0.09), (0, 0.1)], (0.25, -0.16, 2.3), BRASS, verts=8, kind="s")


@model("fix_cart")
def _():
    # Shopping cart, handle at +Y.
    def bar(a, b, r=0.012, c=STEEL):
        tube([a, b], r, c, verts=4, kind="s")
    x0, x1, y0, y1, zb, zt = 0.2, 0.27, -0.42, 0.38, 0.5, 0.92
    for sx in (-1, 1):
        bar((sx * x0, y0, zb), (sx * x1, y0 - 0.06, zt)); bar((sx * x0, y1, zb), (sx * x1, y1 + 0.04, zt))
        bar((sx * x0, y0, zb), (sx * x0, y1, zb)); bar((sx * x1, y0 - 0.06, zt), (sx * x1, y1 + 0.04, zt), 0.016)
        for k in range(1, 6):
            t = k / 6
            y = y0 + (y1 - y0) * t
            bar((sx * x0, y, zb), (sx * x1, y - 0.06 + 0.1 * t, zt), 0.007)
        bar((sx * (x0 + 0.035), y0 - 0.03, 0.71), (sx * (x0 + 0.035), y1 + 0.02, 0.71), 0.007)
        # frame and wheels
        bar((sx * 0.2, y1 + 0.02, zt), (sx * 0.2, y1 + 0.1, 0.16), 0.016, IRON)
        bar((sx * 0.2, y1 + 0.1, 0.16), (sx * 0.2, y0 + 0.02, 0.16), 0.016, IRON)
        bar((sx * 0.2, y0 + 0.2, 0.16), (sx * 0.2, y0 + 0.1, zb), 0.014, IRON)
        for y in (y0 + 0.06, y1 + 0.06):
            cyl(0.065, 0.035, (sx * 0.2, y, 0.065), BLACK, rot=(0, 90, 0), verts=10)
            cyl(0.03, 0.04, (sx * 0.2, y, 0.065), STEEL, rot=(0, 90, 0), verts=6)
    for k in range(6):
        t = k / 5
        bar((-x0 - (x1 - x0) * t, y0 - 0.06 * t, zb + (zt - zb) * t), (x0 + (x1 - x0) * t, y0 - 0.06 * t, zb + (zt - zb) * t), 0.007 if 0 < k < 5 else 0.014)
        bar((-x0 - (x1 - x0) * t, y1 + 0.04 * t, zb + (zt - zb) * t), (x0 + (x1 - x0) * t, y1 + 0.04 * t, zb + (zt - zb) * t), 0.007 if 0 < k < 5 else 0.014)
    for k in range(1, 5):
        y = y0 + (y1 - y0) * k / 5
        bar((-x0, y, zb), (x0, y, zb), 0.007)
    box((0.4, 0.8, 0.012), (0, -0.02, zb), "#5a5f6a", bevel=0.0, grad=0.0)
    tube([(-0.27, y1 + 0.04, zt), (-0.27, y1 + 0.16, zt + 0.1), (0.27, y1 + 0.16, zt + 0.1), (0.27, y1 + 0.04, zt)], 0.022, RED, verts=6, kind="s")
    box((0.3, 0.02, 0.2), (0, y1 + 0.0, 0.78), RED, bevel=0.006, rot=(-12, 0, 0))


@model("fix_sign_price")
def _():
    # A signpost: a price-tag shaped board on a wooden post (also the road signs out in the world).
    box((0.34, 0.34, 0.08), (0, 0, 0.04), STONE, bevel=0.02)
    box((0.09, 0.09, 1.5), (0, 0, 0.8), WOOD_DK, bevel=0.015)
    ball(0.065, (0, 0, 1.58), BRASS, seg=8, kind="s")
    tag = [(-0.42, 1.0), (0.26, 1.0), (0.42, 1.2), (0.26, 1.4), (-0.42, 1.4)]
    plate(tag, 0.06, (0, -0.07, 0), WOOD, axis="y", bevel=0.012)
    plate([(-0.37, 1.045), (0.24, 1.045), (0.36, 1.2), (0.24, 1.355), (-0.37, 1.355)], 0.02, (0, -0.105, 0), G_YELLOW, axis="y", grad=0.12)
    box((0.42, 0.012, 0.09), (-0.12, -0.118, 1.26), RED, bevel=0.0, grad=0.05)
    box((0.3, 0.012, 0.045), (-0.18, -0.118, 1.15), CHALK, bevel=0.0, grad=0)
    box((0.2, 0.012, 0.045), (-0.23, -0.118, 1.085), CHALK, bevel=0.0, grad=0)
    cyl(0.03, 0.03, (0.29, -0.105, 1.2), CHALK, rot=(90, 0, 0), verts=8)


# ================================================================ goods (about 0.2 m across, 0.25-0.32 m tall)
@model("good_slime_jelly")
def _():
    lathe([(0, 0), (0.078, 0), (0.09, 0.02), (0.09, 0.15), (0.075, 0.185), (0.075, 0.2)], (0, 0, 0), "#7be04a", verts=10, kind=glow(G_GREEN, 0.75))
    cyl(0.093, 0.075, (0, 0, 0.095), CREAM, verts=10, grad=0.08)
    box((0.07, 0.012, 0.035), (0, -0.09, 0.095), GREEN, bevel=0.0, grad=0)
    cyl(0.092, 0.03, (0, 0, 0.2), RED_DK, verts=10, r2=0.08)
    cyl(0.082, 0.035, (0, 0, 0.23), RED, verts=10, bevel=0.008)
    ball(0.02, (0, 0, 0.255), BRASS, seg=6, kind="s")


@model("good_bat_wings")
def _():
    # A tray of wings propped up so it shows from above.
    box((0.2, 0.05, 0.12), (0, 0.045, 0.06), WOOD_LT, bevel=0.01)
    with xf((0, -0.01, 0.09), (52, 0, 0)):
        box((0.25, 0.19, 0.03), (0, 0, 0), WHITE, bevel=0.012)
        box((0.22, 0.16, 0.012), (0, 0, 0.018), "#e9e2d2", bevel=0.0, grad=0)
        wing = [(0, 0), (0.1, 0.02), (0.075, -0.015), (0.085, -0.055), (0.05, -0.035), (0.035, -0.07), (0.01, -0.04)]
        plate(wing, 0.022, (-0.015, 0.03, 0.036), "#4a3566", grad=0.1)
        plate([(-x, y) for x, y in reversed(wing)], 0.022, (0.015, 0.03, 0.036), "#5b4379", grad=0.1)
        ball(0.022, (0, 0.03, 0.04), "#3a2952", seg=6, scale=(1, 1.4, 0.8))
        cyl(0.032, 0.012, (0.08, -0.06, 0.03), RED, verts=8, grad=0)


@model("good_mushroom_caps")
def _():
    lathe([(0, 0), (0.085, 0), (0.115, 0.045), (0.12, 0.11), (0.1, 0.165), (0.108, 0.19), (0.09, 0.19)], (0, 0, 0), BURLAP, verts=10)
    torus(0.103, 0.016, (0, 0, 0.19), PAPER, seg=10, verts=5)
    cyl(0.09, 0.02, (0, 0, 0.17), "#5a452c", verts=10, grad=0)
    for x, y, z, r in ((-0.045, -0.02, 0.2, 0.052), (0.045, -0.03, 0.205, 0.048), (0.0, 0.045, 0.21, 0.055), (0.0, -0.01, 0.235, 0.045)):
        cyl(0.018, 0.05, (x, y, z - 0.02), CREAM, verts=6)
        ball(r, (x, y, z), RED, scale=(1, 1, 0.62), seg=8)
        ball(0.012, (x + 0.015, y - 0.02, z + r * 0.48), WHITE, seg=5, grad=0)
        ball(0.01, (x - 0.02, y + 0.01, z + r * 0.52), WHITE, seg=5, grad=0)


@model("good_bone_meal")
def _():
    box((0.18, 0.115, 0.24), (0, 0, 0.12), PAPER, bevel=0.028, taper=(0.86, 0.7))
    box((0.15, 0.04, 0.05), (0, 0, 0.255), "#bfa67a", bevel=0.012)
    box((0.17, 0.045, 0.014), (0, 0, 0.235), RED_DK, bevel=0.0, grad=0)
    box((0.12, 0.01, 0.12), (0, -0.057, 0.115), CREAM, bevel=0.0, rot=(-4, 0, 0), grad=0.05)
    ball(0.032, (0, -0.064, 0.13), BONE, scale=(1, 0.45, 1), seg=8, grad=0.1)
    box((0.03, 0.012, 0.025), (0, -0.068, 0.097), BONE, bevel=0.0, grad=0)
    for x in (-0.012, 0.012):
        box((0.012, 0.012, 0.014), (x, -0.078, 0.133), BLACK, bevel=0.0, grad=0)
    box((0.1, 0.01, 0.016), (0, -0.063, 0.07), RED, bevel=0.0, grad=0)


@model("good_ecto_soda")
def _():
    lathe([(0, 0), (0.05, 0), (0.058, 0.015), (0.058, 0.15), (0.045, 0.19), (0.024, 0.235), (0.022, 0.275), (0.0, 0.275)], (0, 0, 0), "#7ff5e0", verts=10, kind=glow(G_CYAN, 0.9))
    cyl(0.06, 0.07, (0, 0, 0.09), PURPLE, verts=10, grad=0.1)
    box((0.05, 0.012, 0.03), (0, -0.058, 0.09), G_YELLOW, bevel=0.0, grad=0)
    cyl(0.03, 0.022, (0, 0, 0.285), GOLD, verts=8, kind="s")


@model("good_dragon_pepper")
def _():
    box((0.2, 0.15, 0.05), (0, 0, 0.025), WOOD_LT, bevel=0.012)
    box((0.17, 0.12, 0.012), (0, 0, 0.052), "#5a452c", bevel=0.0, grad=0)
    for x, y, lean, turn in ((-0.055, 0.01, -14, 20), (0.05, 0.02, 12, 160), (0.0, -0.03, 6, 260)):
        with xf((x, y, 0.045), (lean, lean * 0.6, turn)):
            tube([(0, 0, 0), (0.008, 0, 0.06), (0.02, 0, 0.13), (0.02, 0, 0.19), (0.016, 0, 0.215)], [0.01, 0.03, 0.043, 0.04, 0.022], "#e2301f", verts=7, kind="s", grad=0.35)
            ball(0.027, (0.017, 0, 0.215), LEAF, scale=(1, 1, 0.5), seg=6)
            tube([(0.017, 0, 0.22), (0.02, 0, 0.25), (0.035, 0, 0.268)], 0.008, LEAF, verts=4)
    ball(0.012, (-0.03, -0.045, 0.085), "#ffb040", seg=5, kind=glow(G_EMBER, 2.0))


@model("good_mimic_teeth")
def _():
    # A very small chest that would like a word.
    box((0.2, 0.14, 0.085), (0, 0, 0.0425), WOOD, bevel=0.012)
    for x in (-0.07, 0.07):
        box((0.025, 0.146, 0.09), (x, 0, 0.0435), IRON, bevel=0.004)
    box((0.17, 0.11, 0.01), (0, 0, 0.087), "#7a1420", bevel=0.0, grad=0)
    for i in range(5):
        cone(0.014, 0.04, (-0.07 + i * 0.035, -0.058, 0.105), WHITE, verts=4, grad=0)
    box((0.07, 0.13, 0.014), (0, -0.05, 0.094), "#e0506a", bevel=0.006, rot=(-8, 0, 0), grad=0.1)
    with xf((0, 0.07, 0.085), (48, 0, 0)):
        box((0.2, 0.14, 0.055), (0, -0.07, 0.0275), WOOD_LT, bevel=0.012)
        for x in (-0.07, 0.07):
            box((0.025, 0.146, 0.06), (x, -0.07, 0.028), IRON, bevel=0.004)
        for i in range(5):
            cone(0.014, 0.04, (-0.07 + i * 0.035, -0.13, -0.018), WHITE, verts=4, rot=(180, 0, 0), grad=0)
        for x in (-0.04, 0.04):
            ball(0.016, (x, -0.142, 0.03), "#fff2a0", seg=6, kind=glow(G_YELLOW, 2.2))


# generic goods for the world's other stock: the 'tint' part takes the good's own color in the game
@model("good_gen_jar")
def _():
    lathe([(0, 0), (0.075, 0), (0.088, 0.02), (0.088, 0.14), (0.07, 0.18), (0.07, 0.2)], (0, 0, 0), WHITE, verts=10, kind="t", grad=0.3)
    cyl(0.091, 0.07, (0, 0, 0.085), CREAM, verts=10, grad=0.08)
    box((0.07, 0.012, 0.03), (0, -0.088, 0.085), CHALK, bevel=0.0, grad=0)
    cyl(0.06, 0.05, (0, 0, 0.22), "#a07a4a", verts=8, bevel=0.01)


@model("good_gen_box")
def _():
    box((0.19, 0.11, 0.26), (0, 0, 0.13), WHITE, bevel=0.012, kind="t", grad=0.25)
    box((0.195, 0.115, 0.06), (0, 0, 0.05), CREAM, bevel=0.006, grad=0.1)
    box((0.11, 0.012, 0.08), (0, -0.056, 0.16), CREAM, bevel=0.0, grad=0)
    box((0.07, 0.014, 0.02), (0, -0.057, 0.165), CHALK, bevel=0.0, grad=0)
    box((0.19, 0.03, 0.012), (0, 0, 0.262), "#b89a6a", bevel=0.0, grad=0)


@model("good_gen_bottle")
def _():
    lathe([(0, 0), (0.05, 0), (0.058, 0.015), (0.058, 0.14), (0.04, 0.19), (0.022, 0.23), (0.022, 0.27), (0, 0.27)], (0, 0, 0), "#2f5a44", verts=10, kind="s", grad=0.3)
    cyl(0.06, 0.075, (0, 0, 0.085), WHITE, verts=10, kind="t", grad=0.12)
    box((0.045, 0.012, 0.03), (0, -0.058, 0.085), CREAM, bevel=0.0, grad=0)
    cyl(0.02, 0.04, (0, 0, 0.285), "#a07a4a", verts=6)


@model("good_gen_sack")
def _():
    lathe([(0, 0), (0.08, 0), (0.11, 0.04), (0.115, 0.12), (0.07, 0.19), (0.04, 0.2), (0.07, 0.25), (0.05, 0.255), (0, 0.24)], (0, 0, 0), WHITE, verts=9, kind="t", grad=0.35)
    torus(0.045, 0.012, (0, 0, 0.2), CREAM, seg=8, verts=4)
    box((0.1, 0.012, 0.085), (0, -0.108, 0.1), CREAM, bevel=0.0, rot=(-6, 0, 0), grad=0.1)
    box((0.06, 0.014, 0.02), (0, -0.11, 0.105), CHALK, bevel=0.0, rot=(-6, 0, 0), grad=0)


@model("good_gen_can")
def _():
    cyl(0.075, 0.21, (0, 0, 0.105), STEEL, verts=12, bevel=0.008, kind="s")
    cyl(0.078, 0.17, (0, 0, 0.105), WHITE, verts=12, kind="t", grad=0.2)
    box((0.07, 0.012, 0.06), (0, -0.076, 0.105), CREAM, bevel=0.0, grad=0)
    cyl(0.06, 0.012, (0, 0, 0.212), "#b9c0cc", verts=10, kind="s")


@model("good_gen_crate")
def _():
    box((0.21, 0.17, 0.07), (0, 0, 0.035), WOOD_LT, bevel=0.012)
    for y in (-0.086, 0.086):
        box((0.215, 0.012, 0.03), (0, y, 0.085), WOOD, bevel=0.0)
    for x, y, z, r in ((-0.05, -0.035, 0.1, 0.05), (0.05, -0.03, 0.1, 0.048), (-0.045, 0.04, 0.1, 0.047), (0.05, 0.04, 0.1, 0.05), (0, 0, 0.15, 0.05)):
        ico(r, (x, y, z), WHITE, scale=(1, 1, 0.9), kind="t", grad=0.3, rot=(x * 400, y * 300, 0))
        cyl(0.008, 0.02, (x, y, z + r * 0.9), LEAF, verts=4)


@model("good_gen_carton")
def _():
    box((0.12, 0.12, 0.2), (0, 0, 0.1), WHITE, bevel=0.008, kind="t", grad=0.25)
    plate([(-0.06, 0.2), (0.06, 0.2), (0.0, 0.26)], 0.12, (0, 0, 0), CREAM, axis="y")
    box((0.03, 0.12, 0.03), (0, 0, 0.265), CREAM, bevel=0.004)
    box((0.125, 0.125, 0.05), (0, 0, 0.15), CREAM, bevel=0.004, grad=0.1)
    box((0.07, 0.012, 0.04), (0, -0.062, 0.1), CREAM, bevel=0.0, grad=0)


# ================================================================ gear on display (tint = rarity, tint2 = armor material)
def _stand(h=0.16, r=0.09):
    cyl(r, 0.03, (0, 0, 0.015), WOOD_DK, verts=10, bevel=0.008)
    cyl(0.022, h, (0, 0, 0.03 + h / 2), WOOD, verts=6)


def _block(w=0.22, d=0.12):
    box((w, d, 0.06), (0, 0, 0.03), WOOD_DK, bevel=0.012)


@model("shop_gear_helm")
def _():
    _stand(0.12)
    ball(0.115, (0, 0, 0.25), WHITE, scale=(1, 1.05, 1.0), seg=10, kind="u", grad=0.3)
    cyl(0.12, 0.035, (0, 0, 0.2), WHITE, verts=10, kind="u", grad=0.1)
    box((0.13, 0.03, 0.03), (0, -0.105, 0.25), BLACK, bevel=0.0, grad=0)
    box((0.025, 0.03, 0.1), (0, -0.11, 0.21), WHITE, bevel=0.006, kind="u", grad=0.1)
    plate([(-0.11, 0.33), (-0.05, 0.4), (0.04, 0.41), (0.11, 0.35), (0.12, 0.28), (0.02, 0.35), (-0.09, 0.3)], 0.025, (0, 0, 0), WHITE, rot=(0, 0, 90), axis="y", kind="t", grad=0.2)


@model("shop_gear_chest")
def _():
    _stand(0.1)
    box((0.26, 0.15, 0.24), (0, 0, 0.27), WHITE, bevel=0.035, kind="u", grad=0.3, taper=(1.12, 1.0))
    for x in (-0.15, 0.15):
        ball(0.062, (x, 0, 0.37), WHITE, seg=8, scale=(1.1, 1, 0.8), kind="u", grad=0.2)
    cyl(0.05, 0.03, (0, 0, 0.4), WHITE, verts=8, kind="t", grad=0.1)
    box((0.24, 0.16, 0.035), (0, 0, 0.175), WHITE, bevel=0.006, kind="t", grad=0.1)
    box((0.05, 0.012, 0.16), (0, -0.078, 0.29), WHITE, bevel=0.004, kind="t", grad=0.1)


@model("shop_gear_bundle")
def _():
    # folded legs / gloves / belt
    box((0.24, 0.18, 0.06), (0, 0, 0.03), WHITE, bevel=0.02, kind="u", grad=0.2)
    box((0.22, 0.17, 0.055), (0.005, 0.005, 0.088), WHITE, bevel=0.02, kind="u", grad=0.15)
    box((0.2, 0.16, 0.05), (-0.005, 0, 0.14), WHITE, bevel=0.02, kind="u", grad=0.15)
    box((0.04, 0.19, 0.175), (0, 0, 0.0875), WHITE, bevel=0.004, kind="t", grad=0.1)
    box((0.25, 0.035, 0.175), (0, 0, 0.0875), WHITE, bevel=0.004, kind="t", grad=0.1)
    ico(0.03, (0, 0, 0.18), GOLD, kind="s")


@model("shop_gear_boots")
def _():
    for x, turn in ((-0.07, 8), (0.07, -10)):
        with xf((x, 0, 0), (0, 0, turn)):
            box((0.085, 0.18, 0.07), (0, -0.02, 0.035), WHITE, bevel=0.02, kind="u", grad=0.2)
            box((0.085, 0.1, 0.2), (0, 0.025, 0.14), WHITE, bevel=0.02, kind="u", grad=0.2, taper=(1.12, 1.15))
            box((0.1, 0.115, 0.045), (0, 0.025, 0.235), WHITE, bevel=0.012, kind="t", grad=0.1)
            box((0.09, 0.19, 0.016), (0, -0.02, 0.008), BLACK, bevel=0.0, grad=0)


@model("shop_gear_blade")
def _():
    _block()
    plate([(-0.028, 0.05), (0.028, 0.05), (0.028, 0.34), (-0.028, 0.34)], 0.014, (0, 0, 0), "#d5dde8", axis="y", kind="s", grad=0.35)
    box((0.012, 0.016, 0.28), (0, 0, 0.2), "#f4f8ff", bevel=0.0, kind="s", grad=0.1)
    box((0.17, 0.035, 0.03), (0, 0, 0.355), BRASS, bevel=0.01, kind="s")
    cyl(0.016, 0.1, (0, 0, 0.42), WOOD_DK, verts=6)
    ico(0.03, (0, 0, 0.485), WHITE, kind="t", grad=0.1)


@model("shop_gear_staff")
def _():
    _block(0.16, 0.12)
    tube([(0, 0, 0.04), (0.006, 0, 0.2), (-0.004, 0, 0.36), (0, 0, 0.44)], [0.018, 0.016, 0.015, 0.017], WOOD, verts=6)
    for a in (0, 120, 240):
        with xf((0, 0, 0.43), (0, 0, a)):
            tube([(0.012, 0, 0), (0.05, 0, 0.03), (0.05, 0, 0.075), (0.03, 0, 0.1)], 0.009, BRASS, verts=4, kind="s")
    ico(0.042, (0, 0, 0.49), WHITE, sub=2, kind="t", grad=0.1)


@model("shop_gear_shield")
def _():
    box((0.2, 0.05, 0.03), (0, 0.06, 0.015), WOOD_DK, bevel=0.008)
    tube([(0, 0.08, 0.02), (0, 0.03, 0.26)], 0.012, WOOD_DK, verts=4)
    with xf((0, -0.005, 0.02), (-14, 0, 0)):
        kite = [(-0.13, 0.36), (0.13, 0.36), (0.14, 0.2), (0.08, 0.07), (0, 0), (-0.08, 0.07), (-0.14, 0.2)]
        plate(kite, 0.03, (0, 0, 0), BRASS, axis="y", kind="s")
        plate([(x * 0.84, 0.03 + z * 0.86) for x, z in kite], 0.02, (0, -0.012, 0), WHITE, axis="y", kind="u", grad=0.3)
        box((0.03, 0.012, 0.3), (0, -0.024, 0.2), WHITE, bevel=0.0, kind="t", grad=0.1)
        box((0.2, 0.012, 0.03), (0, -0.024, 0.25), WHITE, bevel=0.0, kind="t", grad=0.1)
        ball(0.035, (0, -0.03, 0.25), BRASS, seg=8, scale=(1, 0.6, 1), kind="s")


@model("shop_gear_bow")
def _():
    _block(0.2, 0.1)
    pts = [(0.02 + 0.1 * math.sin(math.radians(a)) - 0.09, 0, 0.26 - 0.21 * math.cos(math.radians(a))) for a in range(0, 181, 20)]
    tube(pts, [0.008, 0.012, 0.015, 0.017, 0.019, 0.019, 0.017, 0.015, 0.012, 0.008], WOOD_LT, verts=5)
    tube([pts[0], pts[-1]], 0.004, CREAM, verts=3)
    cyl(0.024, 0.07, (0.03, 0, 0.26), WHITE, verts=6, kind="t", grad=0.1)


@model("shop_gear_jewel")
def _():
    box((0.2, 0.17, 0.06), (0, 0, 0.03), "#5a2a6a", bevel=0.025, grad=0.3)
    for x, y in ((-0.085, -0.07), (0.085, -0.07), (-0.085, 0.07), (0.085, 0.07)):
        ball(0.014, (x, y, 0.035), GOLD, seg=5, kind="s")
    torus(0.05, 0.012, (0, 0, 0.115), GOLD, rot=(72, 0, 0), seg=12, verts=5, kind="s")
    ico(0.036, (0, -0.015, 0.175), WHITE, kind="t", grad=0.1)


@model("shop_gear_lute")
def _():
    _block(0.2, 0.12)
    with xf((0, 0.02, 0.05), (-12, 0, 8)):
        ball(0.1, (0, 0, 0.11), WOOD_LT, scale=(1, 0.5, 1.2), seg=10, grad=0.3)
        cyl(0.1, 0.012, (0, -0.045, 0.11), HONEY, rot=(90, 0, 0), verts=10, grad=0.1)
        cyl(0.032, 0.014, (0, -0.05, 0.12), WHITE, rot=(90, 0, 0), verts=8, kind="t", grad=0)
        box((0.035, 0.025, 0.2), (0, -0.03, 0.31), WOOD_DK, bevel=0.006)
        box((0.05, 0.03, 0.06), (0, -0.01, 0.42), WOOD_DK, bevel=0.008, rot=(-25, 0, 0))
        for x in (-0.03, 0.03):
            cyl(0.008, 0.03, (x, -0.01, 0.42), CREAM, rot=(0, 90, 0), verts=4)


# ================================================================ shop decor
@model("shop_window")
def _():
    # Arched leaded window for a wall: back at y = 0, origin at the bottom middle of the opening. Moonlight in the panes.
    W, H = 0.5, 1.15
    box((1.3, 0.2, 0.09), (0, -0.07, -0.045), WOOD_DK, bevel=0.02)
    for x in (-W - 0.045, W + 0.045):
        box((0.1, 0.14, H), (x, -0.05, H / 2), WOOD_DK, bevel=0.015)
    arch = [(x, 0, z) for x, z in arc_pts(0, H, W + 0.045, 0, 180, 10)]
    tube(arch, 0.055, WOOD_DK, verts=4, loc=(0, -0.05, 0))
    pane = [(-W, 0), (W, 0)] + arc_pts(0, H, W, 0, 180, 12)
    plate(pane, 0.02, (0, -0.02, 0), "#5f7fe0", axis="y", kind=glow("#7f9cff", 0.9))
    for x in (-W / 3, W / 3):
        box((0.028, 0.035, H + W * 0.92), (x, -0.035, (H + W * 0.92) / 2), IRON, bevel=0.0)
    for z in (0.38, 0.76, 1.15):
        box((W * 2, 0.035, 0.028), (0, -0.035, z), IRON, bevel=0.0)
    cyl(0.05, 0.04, (0, -0.045, H + W + 0.03), BRASS, rot=(90, 0, 0), verts=8, kind="s")
    # sill clutter: a candle and a small potted mushroom
    cyl(0.03, 0.09, (-0.4, -0.1, 0.045), CREAM, verts=6)
    cone(0.02, 0.05, (-0.4, -0.1, 0.115), "#d8ffd0", verts=5, kind=glow(G_GREEN, 3.0))
    lathe([(0, 0), (0.05, 0), (0.065, 0.07), (0.055, 0.07)], (0.38, -0.1, 0), "#a8583a", verts=8)
    cyl(0.015, 0.06, (0.38, -0.1, 0.09), CREAM, verts=5)
    ball(0.05, (0.38, -0.1, 0.13), PURPLE, scale=(1, 1, 0.6), seg=7)


@model("shop_sconce")
def _():
    # Wall lantern: back at y = 0, origin where the bracket meets the wall.
    box((0.12, 0.03, 0.3), (0, -0.015, 0), IRON, bevel=0.01)
    tube([(0, -0.02, 0.08), (0, -0.2, 0.14), (0, -0.28, 0.08), (0, -0.28, 0.02)], 0.014, IRON, verts=5)
    cone(0.1, 0.07, (0, -0.28, 0.0), IRON, verts=6)
    lathe([(0.0, -0.24), (0.055, -0.24), (0.075, -0.14), (0.065, -0.04), (0, -0.04)], (0, -0.28, 0), "#fff0c8", verts=6, kind=glow(G_WARM, 3.0))
    for a in range(0, 360, 60):
        x, y = 0.08 * math.cos(math.radians(a)), 0.08 * math.sin(math.radians(a))
        tube([(x * 0.85, y * 0.85 - 0.28, -0.04), (x, y - 0.28, -0.14), (x * 0.75, y * 0.75 - 0.28, -0.24)], 0.007, IRON, verts=3)
    cyl(0.065, 0.025, (0, -0.28, -0.25), IRON, verts=6)


@model("shop_candles")
def _():
    cyl(0.16, 0.02, (0, 0, 0.01), BRASS, verts=10, kind="s")
    for x, y, h in ((-0.06, 0.03, 0.2), (0.04, 0.06, 0.13), (0.07, -0.03, 0.26)):
        cyl(0.03, h, (x, y, 0.02 + h / 2), CREAM, verts=7)
        cyl(0.036, 0.025, (x, y, 0.02 + h - 0.02), "#fff6dc", verts=7, r2=0.03)
        cone(0.022, 0.07, (x, y, 0.05 + h), "#e0ffd8", verts=5, kind=glow(G_GREEN, 3.5))
    ball(0.06, (-0.02, -0.08, 0.075), BONE, seg=8, scale=(1, 1.1, 1))
    box((0.07, 0.05, 0.04), (-0.02, -0.11, 0.035), BONE, bevel=0.012)
    for x in (-0.042, 0.002):
        ball(0.016, (x, -0.135, 0.085), BLACK, seg=5, grad=0)


@model("shop_barrel")
def _():
    lathe([(0, 0), (0.25, 0), (0.3, 0.2), (0.32, 0.42), (0.3, 0.64), (0.25, 0.84), (0.22, 0.84), (0.22, 0.8), (0, 0.8)], (0, 0, 0), WOOD, verts=14, grad=0.3)
    for z, r in ((0.12, 0.287), (0.42, 0.327), (0.72, 0.287)):
        cyl(r, 0.05, (0, 0, z), IRON, verts=14)
    cyl(0.215, 0.012, (0, 0, 0.812), "#7fe060", verts=14, kind=glow(G_GREEN, 0.9))
    for x, y, r in ((0.06, 0.03, 0.035), (-0.08, -0.05, 0.025), (0.0, -0.1, 0.02)):
        ball(r, (x, y, 0.82), "#b8f0a0", seg=6, scale=(1, 1, 0.6), kind=glow(G_GREEN, 1.4))
    tube([(0.1, 0.12, 0.8), (0.16, 0.2, 1.05), (0.2, 0.26, 1.12)], 0.014, WOOD_DK, verts=4)


@model("shop_crates")
def _():
    def crate(s, loc, turn, c=WOOD_LT):
        with xf(loc, (0, 0, turn)):
            box((s, s, s * 0.8), (0, 0, s * 0.4), c, bevel=0.012)
            for z in (0.12, 0.68):
                box((s + 0.02, s + 0.02, s * 0.1), (0, 0, s * z), WOOD_DK, bevel=0.006)
            for x in (-1, 1):
                for y in (-1, 1):
                    box((0.05, 0.05, s * 0.8), (x * s * 0.49, y * s * 0.49, s * 0.4), WOOD_DK, bevel=0.006)
    crate(0.6, (-0.1, 0, 0), 6, WOOD)
    crate(0.5, (0.5, 0.06, 0), -12)
    crate(0.46, (-0.06, 0.02, 0.48), -18)
    for x, y, c in ((-0.16, -0.06, RED), (0.0, 0.08, "#e8a23a"), (-0.02, -0.1, GREEN), (0.08, -0.02, RED)):
        ico(0.085, (x - 0.06, y + 0.02, 0.87), c, rot=(x * 300, y * 200, 0), grad=0.3)
    box((0.3, 0.012, 0.16), (0.5, -0.2, 0.22), CREAM, bevel=0.0, rot=(0, 0, -12), grad=0.05)


@model("shop_sacks")
def _():
    for x, y, s, lean in ((-0.22, 0.05, 1.0, 6), (0.22, 0.1, 0.9, -8), (0.02, -0.18, 0.75, 0)):
        with xf((x, y, 0), (lean, lean * 0.5, x * 200), (s, s, s)):
            lathe([(0, 0), (0.2, 0), (0.27, 0.1), (0.28, 0.3), (0.2, 0.48), (0.1, 0.52), (0.16, 0.6), (0.1, 0.6), (0, 0.56)], (0, 0, 0), BURLAP, verts=9, grad=0.35)
            torus(0.11, 0.02, (0, 0, 0.52), WOOD_DK, seg=8, verts=4)
            box((0.2, 0.012, 0.16), (0, -0.265, 0.25), CREAM, bevel=0.0, rot=(-5, 0, 0), grad=0.05)


@model("shop_plant")
def _():
    lathe([(0, 0), (0.17, 0), (0.24, 0.3), (0.26, 0.34), (0.21, 0.34), (0.2, 0.3), (0, 0.3)], (0, 0, 0), "#a8583a", verts=10, grad=0.3)
    cyl(0.2, 0.02, (0, 0, 0.31), "#3a2a1c", verts=10, grad=0)
    for a, l, h in ((0, 0.5, 0.75), (70, 0.42, 0.62), (150, 0.5, 0.82), (215, 0.4, 0.6), (290, 0.46, 0.7)):
        with xf((0, 0, 0.3), (0, 0, a)):
            tube([(0, 0, 0), (l * 0.3, 0, h * 0.6), (l * 0.75, 0, h * 0.9), (l, 0, h * 0.75)], [0.02, 0.016, 0.012, 0.006], LEAF, verts=4)
            ball(0.13, (l * 0.62, 0, h * 0.86), GREEN, scale=(1.5, 0.75, 0.22), seg=7, rot=(0, 18, 0))
            ball(0.1, (l * 0.3, 0, h * 0.55), LEAF, scale=(1.3, 0.75, 0.22), seg=7, rot=(0, -40, 0))
    tube([(0, 0, 0.3), (0.02, -0.03, 0.7), (0.0, -0.1, 1.0)], [0.028, 0.024, 0.02], MOSS, verts=5)
    ball(0.12, (0, -0.14, 1.06), PURPLE, scale=(1, 1.15, 0.9), seg=8)
    box((0.16, 0.1, 0.012), (0, -0.25, 1.05), "#e0506a", bevel=0.0, rot=(18, 0, 0), grad=0)
    for i in range(5):
        cone(0.014, 0.045, (-0.06 + i * 0.03, -0.25, 1.08 + abs(i - 2) * -0.006), WHITE, verts=4, rot=(200, 0, 0), grad=0)
    for x in (-0.05, 0.05):
        ball(0.02, (x, -0.2, 1.14), "#fff2a0", seg=5, kind=glow(G_YELLOW, 2.0))


def _bottle(x, y, z, h, r, col, strength=1.4, verts=7):
    lathe([(0, 0), (r, 0), (r * 1.1, h * 0.15), (r * 1.1, h * 0.55), (r * 0.4, h * 0.75), (r * 0.4, h * 0.92), (0, h * 0.92)], (x, y, z), col, verts=verts, kind=glow(col, strength))
    cyl(r * 0.45, h * 0.12, (x, y, z + h * 0.97), "#a07a4a", verts=5)


def _books(x, y, z, cols, w=0.05, h=0.2, d=0.14):
    for i, c in enumerate(cols):
        hh = h * (0.85 + 0.15 * ((i * 7) % 3) / 2)
        box((w, d, hh), (x + i * (w + 0.004), y, z + hh / 2), c, bevel=0.006, rot=(0, 4 if i == len(cols) - 1 else 0, 0))


@model("shop_wallshelf")
def _():
    # A plank on brackets for a wall (back at y = 0, origin at the plank). Potions, books, a skull.
    box((1.2, 0.24, 0.04), (0, -0.12, 0), WOOD, bevel=0.012)
    for x in (-0.45, 0.45):
        plate([(0, 0), (0, -0.2), (0.18, 0)], 0.04, (x, 0, -0.02), WOOD_DK, rot=(0, 0, -90), axis="y")
    _bottle(-0.48, -0.12, 0.02, 0.22, 0.045, G_PURPLE)
    _bottle(-0.36, -0.14, 0.02, 0.16, 0.05, G_GREEN)
    _books(-0.2, -0.11, 0.02, (RED_DK, TEAL, PURPLE, "#b88a3a"))
    ball(0.065, (0.18, -0.12, 0.085), BONE, seg=8)
    box((0.075, 0.06, 0.04), (0.18, -0.155, 0.04), BONE, bevel=0.012)
    for x in (0.158, 0.202):
        ball(0.017, (x, -0.176, 0.095), BLACK, seg=5, grad=0)
    lathe([(0, 0), (0.06, 0), (0.07, 0.03), (0.07, 0.13), (0.05, 0.16), (0.05, 0.17), (0, 0.17)], (0.38, -0.12, 0.02), "#d8c9a0", verts=8)
    cyl(0.055, 0.03, (0.38, -0.12, 0.2), RED_DK, verts=8)
    _bottle(0.52, -0.12, 0.02, 0.18, 0.035, G_CYAN)


@model("shop_baskets")
def _():
    # A stack of hand baskets by the door.
    for i in range(4):
        z = 0.02 + i * 0.07
        box((0.46, 0.32, 0.2), (0, 0, z + 0.1), RED, bevel=0.02, taper=(1.14, 1.16), kind="s", grad=0.3)
    box((0.46, 0.3, 0.012), (0, 0, 0.41), "#5a1612", bevel=0.0, grad=0)
    box((0.56, 0.4, 0.03), (0, 0, 0.42), RED_DK, bevel=0.008)
    box((0.46, 0.3, 0.035), (0, 0, 0.425), "#3a0f0c", bevel=0.0, grad=0)
    for y in (-0.06, 0.06):
        tube([(-0.25, y, 0.43), (-0.2, y * 0.5, 0.56), (0.2, y * 0.5, 0.56), (0.25, y, 0.43)], 0.014, BLACK, verts=4)
    box((0.5, 0.36, 0.03), (0, 0, 0.015), IRON, bevel=0.008)


@model("shop_broom")
def _():
    # Mop bucket and a broom leaning on the wall behind it (+Y).
    lathe([(0, 0), (0.16, 0), (0.2, 0.3), (0.21, 0.32), (0.18, 0.32), (0.17, 0.28), (0, 0.28)], (0, 0, 0), STEEL, verts=10, kind="s", grad=0.3)
    cyl(0.17, 0.012, (0, 0, 0.27), "#6ad0c0", verts=10, kind=glow(G_CYAN, 0.8))
    tube([(-0.2, 0, 0.3), (-0.14, 0, 0.42), (0.14, 0, 0.42), (0.2, 0, 0.3)], 0.01, IRON, verts=4)
    with xf((0.32, 0.12, 0), (-13, 6, 0)):
        cyl(0.02, 1.5, (0, 0, 0.85), WOOD_LT, verts=6)
        box((0.3, 0.07, 0.07), (0, 0, 0.14), RED_DK, bevel=0.012)
        box((0.28, 0.06, 0.16), (0, 0, 0.06), "#d0b070", bevel=0.01, taper=(1.0, 1.0), grad=0.4)
    with xf((-0.02, 0.02, 0.2), (8, -10, 0)):
        cyl(0.018, 1.2, (0, 0, 0.6), WOOD, verts=6)


@model("shop_clock")
def _():
    # Wall clock with one hand too many: back at y = 0, origin at its middle.
    cyl(0.27, 0.07, (0, -0.035, 0), WOOD_DK, rot=(90, 0, 0), verts=16, bevel=0.012)
    cyl(0.22, 0.02, (0, -0.075, 0), CREAM, rot=(90, 0, 0), verts=16, grad=0.08)
    for a in range(0, 360, 30):
        box((0.02, 0.012, 0.045), (0.185 * math.sin(math.radians(a)), -0.088, 0.185 * math.cos(math.radians(a))), CHALK, rot=(0, a, 0), bevel=0.0, grad=0)
    for a, l, w in ((40, 0.15, 0.022), (160, 0.11, 0.028), (275, 0.17, 0.014)):
        with xf((0, -0.095, 0), (0, a, 0)):
            box((w, 0.012, l), (0, 0, l / 2), BLACK if a != 275 else RED, bevel=0.0, grad=0)
    cyl(0.025, 0.03, (0, -0.1, 0), BRASS, rot=(90, 0, 0), verts=8, kind="s")
    box((0.2, 0.08, 0.44), (0, -0.04, -0.46), WOOD_DK, bevel=0.02)
    box((0.13, 0.012, 0.34), (0, -0.082, -0.46), "#201a20", bevel=0.0, grad=0)
    with xf((0, -0.09, -0.3), (0, 12, 0)):
        box((0.016, 0.012, 0.24), (0, 0, -0.12), BRASS, bevel=0.0, kind="s")
        cyl(0.045, 0.016, (0, 0, -0.26), BRASS, rot=(90, 0, 0), verts=10, kind="s")


@model("shop_sandwich")
def _():
    # A-frame chalkboard for the pavement (the game writes the special on it).
    for lean, y in ((14, -0.17), (-14, 0.17)):
        with xf((0, y, 0), (lean, 0, 0)):
            box((0.7, 0.05, 1.05), (0, 0, 0.525), WOOD, bevel=0.015)
            box((0.58, 0.02, 0.86), (0, -0.03 if lean > 0 else 0.03, 0.55), CHALK, bevel=0.0, grad=0.06)
    box((0.66, 0.12, 0.04), (0, 0, 1.03), WOOD_DK, bevel=0.012)


@model("shop_streetlamp")
def _():
    lathe([(0, 0), (0.16, 0), (0.16, 0.08), (0.09, 0.2), (0.06, 0.3), (0.05, 2.7), (0.08, 2.76), (0, 2.76)], (0, 0, 0), IRON, verts=8)
    tube([(0, 0, 2.6), (0, -0.3, 2.95), (0, -0.55, 2.9), (0, -0.55, 2.78)], 0.025, IRON, verts=5)
    cone(0.2, 0.14, (0, -0.55, 2.75), IRON, verts=6)
    lathe([(0, -0.42), (0.08, -0.42), (0.13, -0.24), (0.11, -0.06), (0, -0.06)], (0, -0.55, 2.74), "#fff0c8", verts=6, kind=glow(G_WARM, 3.4))
    for a in range(0, 360, 60):
        x, y = 0.135 * math.cos(math.radians(a)), 0.135 * math.sin(math.radians(a))
        tube([(x * 0.85, y * 0.85 - 0.55, 2.68), (x, y - 0.55, 2.5), (x * 0.65, y * 0.65 - 0.55, 2.32)], 0.01, IRON, verts=3)
    cyl(0.09, 0.04, (0, -0.55, 2.31), IRON, verts=6)


@model("shop_cauldron")
def _():
    # Free samples. Probably.
    for a in (30, 150, 270):
        x, y = 0.3 * math.cos(math.radians(a)), 0.3 * math.sin(math.radians(a))
        tube([(x, y, 0), (x * 0.8, y * 0.8, 0.2)], 0.035, IRON, verts=5)
    for a in (0, 60, 120):
        cyl(0.045, 0.6, (0, 0, 0.06), WOOD_DK, rot=(90, 0, a), verts=6)
    for x, y in ((0.1, 0.05), (-0.12, 0.02), (0.0, -0.12)):
        cone(0.05, 0.14, (x, y, 0.14), "#ffd080", verts=5, kind=glow(G_EMBER, 3.0))
    lathe([(0, 0.16), (0.24, 0.17), (0.4, 0.34), (0.44, 0.56), (0.38, 0.74), (0.42, 0.8), (0.36, 0.8), (0.33, 0.74), (0, 0.74)], (0, 0, 0), IRON, verts=14, grad=0.3)
    cyl(0.335, 0.012, (0, 0, 0.74), "#7fe060", verts=14, kind=glow(G_GREEN, 1.1))
    for x, y, r in ((0.12, 0.08, 0.06), (-0.14, 0.02, 0.045), (0.0, -0.16, 0.035), (-0.03, 0.17, 0.03)):
        ball(r, (x, y, 0.745), "#b8f0a0", seg=6, scale=(1, 1, 0.7), kind=glow(G_GREEN, 1.6))
    tube([(0.1, -0.1, 0.72), (0.3, -0.34, 1.05), (0.36, -0.42, 1.1)], 0.016, WOOD_LT, verts=4)
    box((0.03, 0.03, 0.9), (-0.52, 0.1, 0.45), WOOD_DK, bevel=0.0)
    box((0.46, 0.03, 0.26), (-0.52, 0.09, 0.98), WOOD, bevel=0.012)
    box((0.4, 0.012, 0.2), (-0.52, 0.072, 0.98), CREAM, bevel=0.0, grad=0.05)
    for z, w in ((1.03, 0.3), (0.98, 0.22), (0.93, 0.28)):
        box((w, 0.006, 0.024), (-0.52, 0.064, z), CHALK, bevel=0.0, grad=0)


@model("shop_cabinet")
def _():
    # Apothecary cabinet for the back wall: drawers below, bottles and books above. 2 m wide, back at y = +0.22.
    box((2.0, 0.46, 0.1), (0, 0, 0.05), WOOD_DK, bevel=0.02)
    box((1.96, 0.44, 0.8), (0, 0, 0.5), WOOD, bevel=0.015)
    for i in range(5):
        for j in range(3):
            box((0.34, 0.02, 0.21), (-0.76 + i * 0.38, -0.225, 0.24 + j * 0.25), WOOD_LT if (i + j) % 2 else HONEY, bevel=0.008, grad=0.15)
            ball(0.022, (-0.76 + i * 0.38, -0.245, 0.24 + j * 0.25), BRASS, seg=5, kind="s")
    box((2.04, 0.5, 0.06), (0, -0.01, 0.93), WOOD_DK, bevel=0.018)               # counter, top at 0.96
    box((1.96, 0.04, 1.22), (0, 0.2, 1.57), WOOD_DK, bevel=0.01)                  # back
    for x in (-0.96, 0.96):
        box((0.06, 0.32, 1.22), (x, 0.05, 1.57), WOOD, bevel=0.012)
    box((0.04, 0.3, 1.22), (0, 0.06, 1.57), WOOD, bevel=0.008)
    for z in (1.36, 1.76):
        box((1.9, 0.3, 0.035), (0, 0.05, z), WOOD_LT, bevel=0.008)
    box((2.1, 0.4, 0.1), (0, 0.03, 2.22), WOOD_DK, bevel=0.03)                    # crown
    box((2.0, 0.34, 0.05), (0, 0.04, 2.3), WOOD, bevel=0.015)
    # counter: scales, mortar, candle
    cyl(0.08, 0.02, (-0.7, -0.05, 0.97), BRASS, verts=8, kind="s")
    cyl(0.012, 0.26, (-0.7, -0.05, 1.1), BRASS, verts=5, kind="s")
    box((0.36, 0.014, 0.014), (-0.7, -0.05, 1.23), BRASS, bevel=0.0, kind="s")
    for x in (-0.87, -0.53):
        cyl(0.06, 0.012, (x, -0.05, 1.12), BRASS, verts=8, kind="s")
        tube([(x, -0.05, 1.23), (x, -0.05, 1.125)], 0.004, IRON, verts=3)
    lathe([(0, 0), (0.05, 0), (0.08, 0.07), (0.07, 0.07), (0.05, 0.02), (0, 0.02)], (-0.3, -0.06, 0.96), STONE, verts=8)
    tube([(-0.3, -0.06, 1.0), (-0.24, -0.1, 1.1)], 0.014, STONE, verts=4)
    cyl(0.028, 0.14, (0.84, -0.08, 1.03), CREAM, verts=6)
    cone(0.02, 0.06, (0.84, -0.08, 1.13), "#e0ffd8", verts=5, kind=glow(G_GREEN, 3.5))
    _books(0.3, -0.04, 0.96, (TEAL, RED_DK, "#b88a3a"), w=0.055, h=0.22, d=0.16)
    # shelves
    cols = (G_PURPLE, G_GREEN, G_CYAN, G_EMBER, G_PURPLE, G_GREEN)
    for i in range(6):
        _bottle(-0.84 + i * 0.14, 0.02, 1.3775, 0.2 + 0.05 * (i % 3), 0.04 + 0.006 * (i % 2), cols[i], 1.2)
    _books(0.12, 0.04, 1.3775, (PURPLE, RED_DK, TEAL_DK, "#b88a3a", TEAL, VIOLET), w=0.05, h=0.24)
    for i in range(3):
        lathe([(0, 0), (0.06, 0), (0.07, 0.03), (0.07, 0.13), (0.05, 0.16), (0, 0.16)], (0.58 + i * 0.16, 0.03, 1.3775), ("#d8c9a0", "#b7c9a8", "#d8b0a0")[i], verts=7)
        cyl(0.05, 0.03, (0.58 + i * 0.16, 0.03, 1.55), (RED_DK, TEAL_DK, VIOLET)[i], verts=7)
    _books(-0.86, 0.04, 1.7775, (RED_DK, "#b88a3a", TEAL, PURPLE, RED_DK), w=0.05, h=0.22)
    ball(0.075, (-0.4, 0.02, 1.86), BONE, seg=8)
    box((0.085, 0.07, 0.045), (-0.4, -0.02, 1.8), BONE, bevel=0.012)
    for x in (-0.425, -0.375):
        ball(0.019, (x, -0.045, 1.87), BLACK, seg=5, grad=0)
    for i in range(5):
        _bottle(0.14 + i * 0.16, 0.03, 1.7775, 0.18 + 0.06 * ((i + 1) % 3), 0.042, cols[(i + 2) % 6], 1.2)
    # on top: a crate and a jar with something looking back
    box((0.4, 0.26, 0.2), (-0.6, 0.04, 2.425), WOOD_LT, bevel=0.012)
    lathe([(0, 0), (0.1, 0), (0.12, 0.05), (0.12, 0.22), (0.08, 0.27), (0, 0.27)], (0.5, 0.04, 2.325), "#b0ffd0", verts=8, kind=glass("#a8f0d0"))
    ball(0.055, (0.5, 0.03, 2.44), WHITE, seg=7, grad=0.1)
    ball(0.025, (0.5, -0.018, 2.445), "#2a6a3a", seg=5, grad=0)
    cyl(0.085, 0.03, (0.5, 0.04, 2.61), WOOD_DK, verts=8)


@model("shop_gumball")
def _():
    # Gumball machine, except they blink.
    lathe([(0, 0), (0.17, 0), (0.17, 0.04), (0.05, 0.1), (0.04, 0.6), (0.14, 0.66), (0.16, 0.86), (0.13, 0.9), (0, 0.9)], (0, 0, 0), RED, verts=10, kind="s", grad=0.3)
    box((0.1, 0.03, 0.08), (0, -0.15, 0.76), STEEL, bevel=0.008, kind="s")
    cyl(0.025, 0.03, (0, -0.17, 0.78), BRASS, rot=(90, 0, 0), verts=6, kind="s")
    for x, y, z in ((0, 0, 1.0), (0.07, 0.03, 1.0), (-0.07, 0.02, 1.01), (0.02, -0.07, 1.0), (-0.03, 0.08, 1.02), (0.03, 0.02, 1.09), (-0.05, -0.03, 1.09), (0.0, 0.05, 1.15)):
        ball(0.045, (x, y, z), WHITE, seg=6, grad=0.15)
        ball(0.02, (x * 1.25, y * 1.25 - 0.035, z + 0.012), (TEAL_DK, "#7a1420", "#3a5a1a")[int(abs(x * 100 + z * 10)) % 3], seg=4, grad=0)
    ball(0.19, (0, 0, 1.07), "#d8f4ff", seg=10, kind=glass("#d8f4ff"))
    cyl(0.1, 0.05, (0, 0, 1.27), RED, verts=10, r2=0.06, kind="s")
    ball(0.03, (0, 0, 1.31), BRASS, seg=6, kind="s")


# ---------------------------------------------------------------- build
def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)


def main():
    global CUR
    clear()
    names = [n for n in M if not ONLY or n in ONLY]
    built = []
    for n in names:
        CUR = Model(n)
        XF[:] = [Matrix.Identity(4)]
        RNG.seed(hash(n) & 0xffff if False else sum(ord(c) * (i + 1) for i, c in enumerate(n)))
        M[n]()
        ob, kids, tris = finish(CUR)
        export(ob, kids)
        built.append((ob, kids, tris))
        M_ALL.append((ob, kids, tris))
        print("MODEL %-22s tris %5d  slots %d" % (n, tris, len(kids)))
    print("SHOP ART", len(built), "->", OUT)
    if SHEET:
        small = [b for b in built if b[0].name.startswith(("good_", "shop_gear_"))]
        big = [b for b in built if b not in small]
        sheet(sorted(big, key=lambda b: -max(c[2] for c in b[0].bound_box)), "shop-models.png", 7, 1.6)
        sheet(small, "shop-models-goods.png", 9, 0.55)


def sheet(built, fname, cols, cell_min):
    """Contact sheet from the game's camera angle (workbench, vertex colors), laid out along the screen."""
    for ob, _, _ in M_ALL:
        ob.hide_render = True
    R = Vector((1, 1, 0)).normalized()       # screen right, on the ground
    U = Vector((-1, 1, 0)).normalized()      # screen up, on the ground
    u = v = 0.0
    row_h = 0.0
    pts = []
    for k, (ob, kids, _) in enumerate(built):
        ob.hide_render = False
        bb = [Vector(c) for c in ob.bound_box]
        w = max(max(p.x for p in bb) - min(p.x for p in bb), max(p.y for p in bb) - min(p.y for p in bb))
        h = max(p.z for p in bb)
        cell = max(cell_min, w * 1.25 + 0.25)
        if k and k % cols == 0:
            u = 0.0
            v -= row_h
            row_h = 0.0
        ob.location = R * (u + cell / 2) + U * v
        u += cell
        row_h = max(row_h, (w * 0.72 + h * 0.68) / 0.735 + cell_min * 0.3)
        pts += [ob.location + Vector(c) for c in ob.bound_box]
    bpy.context.view_layer.update()
    dirv = Vector((1, -1, 1.35)).normalized()
    sc = bpy.context.scene
    if "sheet_floor" not in bpy.data.objects:
        bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, -0.001))
        fl = bpy.context.active_object
        fl.name = "sheet_floor"
        fm = bpy.data.materials.new("floor")
        fm.diffuse_color = (0.2, 0.17, 0.16, 1)
        fl.data.materials.append(fm)
        fl.data.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
        for d in fl.data.color_attributes["Col"].data:
            d.color = (0.05, 0.04, 0.045, 1)
    sc.render.engine = "BLENDER_WORKBENCH"
    sh = sc.display.shading
    sh.light = "STUDIO"
    sh.color_type = "VERTEX"
    sh.show_shadows = True
    sh.shadow_intensity = 0.3
    sh.show_cavity = False
    sc.display.render_aa = "8"
    sc.view_settings.view_transform = "Standard"
    cam = bpy.data.objects.get("sheet_cam")
    if not cam:
        cam = bpy.data.objects.new("sheet_cam", bpy.data.cameras.new("sheet_cam"))
        sc.collection.objects.link(cam)
    cam.data.type = "ORTHO"
    cam.data.clip_end = 400
    cam.rotation_euler = dirv.to_track_quat("Z", "Y").to_euler()
    bpy.context.view_layer.update()
    right = cam.matrix_world.to_3x3() @ Vector((1, 0, 0))
    up = cam.matrix_world.to_3x3() @ Vector((0, 1, 0))
    xs = [p.dot(right) for p in pts]
    ys = [p.dot(up) for p in pts]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    sw, shh = max(xs) - min(xs) + 0.6, max(ys) - min(ys) + 0.6
    cam.location = right * cx + up * cy + dirv * 80
    sc.render.resolution_x = 2400
    sc.render.resolution_y = max(400, int(2400 * shh / sw))
    cam.data.ortho_scale = max(sw, shh)
    sc.camera = cam
    sc.render.filepath = os.path.join(ROOT, "docs", "art", fname)
    bpy.ops.render.render(write_still=True)
    print("SHEET", sc.render.filepath)


M_ALL = []

main()
