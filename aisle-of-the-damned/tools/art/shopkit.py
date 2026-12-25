"""The shop kit, second edition: turns bmesh primitives and Sculta parts into one painted GLB per model.

Used by shop.py (which holds the build and the gear pieces), shop_fix.py, shop_goods.py and shop_decor.py.

Every part has a *kind*:
  "o" / "s"             painted, matte / glossy (materials vc, vc_shiny)
  "t" / "u"             white, recoloured by the game (tint, tint2)
  srf("timber")         a surface of js/surfaces.js (material srf_timber, UV0 in metres, U along the grain)
  srfw("bark")          the same, projected (material srfw_bark, no UVs)
  glow("#ffc46a", 2)    emissive (glow_<hex>_<strength>);  glass("#a8dce4", 0.2) see-through (glass_<hex>_<alpha>)
  label("bone_meal")    a cell of the label sheet painted at run time by js/shop-labels.js (material label)

Colour is per vertex: the part's paint, a gradient, slow mottling, worn light edges, dirt toward the floor and baked
ambient occlusion. A surface's tile multiplies that (docs/ART-2.md), so a model has to look right without it too.

Sculta: `sculta("fix_shelf")` evaluates tools/art/sculta/shop/fix_shelf.sculta and emits every loose piece as a part
of its own (so each plank gets its own shade). The material name says what it is: "timber-7d5230", "o-c63f2e",
"glow-ffc46a-2", "glass-a8dce4-0.2", "label-bone_meal-f" (f flat front, b flat back, c round, t top).

Blender is Z up and models face -Y; the GLB is Y up, facing +Z.
"""
import bpy, bmesh, math, os, sys, random, json, struct, subprocess, tempfile, re, shutil
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "assets", "blockout")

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


def srf(name):
    return ("m", name)


def srfw(name):
    return ("w", name)


def glow(col, strength=1.5):
    return ("e", col.lstrip("#"), strength)


def glass(col="#bfe6ee", alpha=0.3):
    return ("g", col.lstrip("#"), alpha)


def label(cell, mode="f"):
    return ("l", cell, mode)


# the label sheet's cells: read from the module that paints it, so the two never disagree
def _cells():
    src = open(os.path.join(ROOT, "js", "shop-labels.js"), encoding="utf8").read()
    m = re.search(r"/\*cells\*/(.*?)/\*end\*/", src, re.S)
    d = json.loads(m.group(1))
    return d["size"], d["cells"]


SHEET_SIZE, CELLS = _cells()


# ---------------------------------------------------------------- the kit
class Model:
    def __init__(self, name):
        self.name, self.verts, self.faces, self.fpart, self.fuv, self.fedge, self.parts, self.slots = name, [], [], [], [], [], [], []
        self.dirt = 0.0          # how much dirt gathers toward the floor (fixtures and decor)
        self.small = False       # goods: finer edges, shorter occlusion
        self.facet = ""          # the kinds of part ("o", "t") in it that are cut stone: every face its own plane
        self.wear = 0.42         # how light the worn edges are


class _Cur:
    m = None


C = _Cur()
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


COURSED = {"stone_block", "brick", "shingle_wood", "shingle_slate", "tile_clay", "thatch", "stone_rubble"}


def _uvs(bm, kind, rnd):
    """UVs in the part's own frame. Surfaces: metres, U along the part's longest side. Labels: the cell."""
    xs, ys, zs = [[v.co[i] for v in bm.verts] for i in range(3)]
    lo, hi = Vector((min(xs), min(ys), min(zs))), Vector((max(xs), max(ys), max(zs)))
    size, mid = hi - lo, (hi + lo) / 2
    out = []
    if kind[0] == "l":
        x, y, w, h = CELLS[kind[1]]
        mode, S, T = kind[2], SHEET_SIZE[0], SHEET_SIZE[1]
        pad = 1.0
        for f in bm.faces:
            fc = f.calc_center_median() - mid
            row = []
            for l in f.loops:
                p = l.vert.co
                if mode == "c":
                    ang = math.atan2(p.y - mid.y, p.x - mid.x)              # -pi/2 is the front
                    if fc.y > 0:
                        u = (ang if ang > -1e-4 else math.pi) / math.pi          # the back repeats the front
                    else:
                        u = ((ang if ang < 1e-4 else -math.pi) + math.pi) / math.pi
                    v = (p.z - lo.z) / max(size.z, 1e-6)
                elif mode == "t":
                    u, v = (p.x - lo.x) / max(size.x, 1e-6), (p.y - lo.y) / max(size.y, 1e-6)
                elif mode == "b":
                    u, v = 1 - (p.x - lo.x) / max(size.x, 1e-6), (p.z - lo.z) / max(size.z, 1e-6)
                else:
                    u, v = (p.x - lo.x) / max(size.x, 1e-6), (p.z - lo.z) / max(size.z, 1e-6)
                row.append(((x + pad + u * (w - 2 * pad)) / S, 1 - (y + pad + (1 - v) * (h - 2 * pad)) / T))
            out.append(row)
        return out
    if kind[0] != "m":
        return [[(0.0, 0.0)] * len(f.loops) for f in bm.faces]
    order = sorted(range(3), key=lambda i: -size[i])
    ou, ov = rnd.random() * 4, rnd.random() * 4
    coursed = kind[1] in COURSED
    for f in bm.faces:
        n = f.normal
        a = max(range(3), key=lambda i: abs(n[i]))
        if coursed and a != 2:
            uax, vax = (1, 2) if a == 0 else (0, 2)
        else:
            rest = [i for i in order if i != a]
            uax, vax = rest[0], rest[1]
        out.append([(l.vert.co[uax] + ou, l.vert.co[vax] + ov) for l in f.loops])
    return out


def _emit(bm, loc, rot, col, kind, grad):
    if isinstance(kind, tuple) and kind[0] == "l" and col is None:
        col = "#ffffff"
    md = C.m
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    dims = [max(v.co[i] for v in bm.verts) - min(v.co[i] for v in bm.verts) for i in range(3)]
    # long boards get a few cuts along their length, so shade, dirt and occlusion can change along them
    if not md.small and not (isinstance(kind, tuple) and kind[0] in "egl"):
        a = max(range(3), key=lambda i: dims[i])
        step = 0.75
        n = min(5, int(dims[a] / step))
        lo = min(v.co[a] for v in bm.verts)
        for k in range(1, n + 1):
            co = Vector((0, 0, 0)); co[a] = lo + dims[a] * k / (n + 1)
            no = Vector((0, 0, 0)); no[a] = 1
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5, plane_co=co, plane_no=no)
    bm.normal_update()
    k3 = kind if isinstance(kind, tuple) else (kind,)
    uvs = _uvs(bm, k3, RNG)
    # worn edges: narrow faces beside much bigger ones (the chamfers)
    thin = min(0.024, 0.3 * sorted(dims)[1]) if not md.small else min(0.011, 0.25 * sorted(dims)[1])
    edge = []
    for f in bm.faces:
        ar, le = f.calc_area(), max(e.calc_length() for e in f.edges)
        edge.append(le > 1e-6 and ar / le < thin and any(g.calc_area() > 3 * ar for e in f.edges for g in e.link_faces if g is not f))
    m = XF[-1] @ Matrix.Translation(loc)
    if rot:
        m = m @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts[:])
    if m.determinant() < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        uvs = [list(reversed(r)) for r in uvs]
    bm.verts.index_update()
    base, pid = len(md.verts), len(md.parts)
    zs = [v.co.z for v in bm.verts]
    for v in bm.verts:
        md.verts.append(v.co.copy())
    for f, uv, ed in zip(bm.faces, uvs, edge):
        md.faces.append([base + v.index for v in f.verts])
        md.fuv.append(uv)
        md.fedge.append(ed)
        md.fpart.append(pid)
    md.parts.append(dict(col=lin(col), kind=k3, grad=0.2 if grad is None else grad, z0=min(zs), z1=max(zs), jit=RNG.uniform(-0.09, 0.09), hue=RNG.uniform(-1, 1),
                         flat=grad == 0))
    bm.free()


def round_n(n, r):
    """How many sides a round thing really gets: the counts in the models are the coarse ones they were sketched with.
    A negative count is meant (a comb's cell, a cut stone); 3 and 4 are thread and thorns."""
    if n < 0:
        return -n
    if n < 5:
        return n
    if C.m.small:
        return max(10, min(24, round(n * 1.7))) if r > 0.016 else max(7, round(n * 1.2))
    return max(10, min(28, round(n * 1.45))) if r > 0.045 else max(7, n)


def box(size, loc, col, rot=None, bevel=0.012, kind="o", grad=None, taper=None):
    """taper: (kx, ky) scale of the top face."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        k = taper if taper and v.co.z > 0 else (1, 1)
        v.co = Vector((v.co.x * size[0] * k[0], v.co.y * size[1] * k[1], v.co.z * size[2]))
    b = min(bevel, 0.45 * min(size))
    if b > 0.001:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=2 if C.m.small and b >= 0.01 else 1, affect="EDGES", profile=0.5)
    _emit(bm, loc, rot, col, kind, grad)


def cyl(r, h, loc, col, rot=None, verts=12, r2=None, bevel=0.0, kind="o", grad=None):
    verts = round_n(verts, max(r, r2 or 0))
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts, radius1=r, radius2=r if r2 is None else r2, depth=h)
    if bevel > 0.001:
        rim = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6]
        bmesh.ops.bevel(bm, geom=rim, offset=bevel, segments=1, affect="EDGES", profile=0.5)
    _emit(bm, loc, rot, col, kind, grad)


def cone(r, h, loc, col, rot=None, verts=8, kind="o", grad=None):
    cyl(r, h, loc, col, rot, verts, r2=0.0, kind=kind, grad=grad)


def ball(r, loc, col, scale=(1, 1, 1), seg=10, rot=None, kind="o", grad=None):
    seg = round_n(seg, r)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(4, seg // 2 + 1), radius=r)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts[:])
    _emit(bm, loc, rot, col, kind, grad)


def ico(r, loc, col, scale=(1, 1, 1), sub=1, rot=None, kind="o", grad=None):
    if not C.m.facet:
        sub += 1
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts[:])
    _emit(bm, loc, rot, col, kind, grad)


def lathe(profile, loc, col, verts=12, rot=None, kind="o", grad=None):
    """Revolve [(radius, z), ...] around Z, bottom to top. A radius of 0 closes to a point."""
    verts = round_n(verts, max(p[0] for p in profile))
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
    if len(pts) > 2 and verts > 4:                       # a bend, not a mitre: one more point between each two, on the curve
        Q, q2, r2 = [Vector(p) for p in pts], [], []
        for i in range(len(Q) - 1):
            a, b, c, d = Q[max(i - 1, 0)], Q[i], Q[i + 1], Q[min(i + 2, len(Q) - 1)]
            q2 += [b, (b + c) * 0.5625 - (a + d) * 0.0625]
            r2 += [radii[i], (radii[i] + radii[i + 1]) / 2]
        pts, radii = q2 + [Q[-1]], r2 + [radii[-1]]
    verts = round_n(verts, max(radii))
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
    seg, verts = round_n(seg, R), round_n(verts, r)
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


def drift(w, d, h, loc, col, kind="o", n=9, seed=1, rough=0.35, fq=6.0, rot=None, grad=0.1, over=0.0):
    """A heap (snow, straw, sand): a noisy cushion over a w x d patch; `over` lets its rim hang down by that much."""
    bm = bmesh.new()
    m = max(3, round(n * d / w))
    vs = []
    for j in range(m + 1):
        for i in range(n + 1):
            u, v = 2 * i / n - 1, 2 * j / m - 1
            e = max(0.0, 1 - max(abs(u), abs(v)) ** 3.0 * 0.6 - (abs(u) ** 5 + abs(v) ** 5) * 0.4)
            q = noise.noise(Vector((u * w * fq / 2 + seed * 3.7, v * d * fq / 2, seed * 1.3)))
            wob = 1 + 0.12 * noise.noise(Vector((math.atan2(v, u) * 1.6, seed * 2.2, 0.4)))
            k = (u * u * v * v) * 0.12                                   # round the corners off
            z = h * (e ** 0.6) * (1 + rough * q) if e > 0 else -over * (1 + 1.6 * q)
            vs.append(bm.verts.new((u * w / 2 * (1 - k) * wob, v * d / 2 * (1 - k) * wob, z)))
    for j in range(m):
        for i in range(n):
            a = j * (n + 1) + i
            bm.faces.new((vs[a], vs[a + 1], vs[a + n + 2], vs[a + n + 1]))
    rim = [vs[i] for i in range(n)] + [vs[j * (n + 1) + n] for j in range(m)] + [vs[m * (n + 1) + i] for i in range(n, 0, -1)] + [vs[j * (n + 1)] for j in range(m, 0, -1)]
    bm.faces.new(list(reversed(rim)))
    _emit(bm, loc, rot, col, kind, grad)


def slot(i, loc, rot=(0, 0, 0)):
    m = XF[-1] @ Matrix.Translation(loc) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
    C.m.slots.append((i, m))


def arc_pts(cx, cz, r, a0, a1, n):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cz + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]




# ---------------------------------------------------------------- Sculta
SCULTA_DIR = os.path.join(HERE, "sculta", "shop")


def _read_glb(path):
    b = open(path, "rb").read()
    n = struct.unpack_from("<I", b, 12)[0]
    j = json.loads(b[20:20 + n])
    buf = b[20 + n + 8:]
    def acc(i):
        a = j["accessors"][i]
        bv = j["bufferViews"][a["bufferView"]]
        off = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
        fmt, sz = {5126: ("f", 4), 5125: ("I", 4), 5123: ("H", 2), 5121: ("B", 1)}[a["componentType"]]
        k = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
        st = bv.get("byteStride") or sz * k
        return [struct.unpack_from("<%d%s" % (k, fmt), buf, off + r * st) for r in range(a["count"])]
    out = []
    def walk(ni, m):
        nd = j["nodes"][ni]
        if "matrix" in nd:
            q = nd["matrix"]
            m = m @ Matrix([[q[c * 4 + r] for c in range(4)] for r in range(4)])
        else:
            from mathutils import Quaternion
            t, r, s = nd.get("translation", (0, 0, 0)), nd.get("rotation", (0, 0, 0, 1)), nd.get("scale", (1, 1, 1))
            m = m @ Matrix.Translation(t) @ Quaternion((r[3], r[0], r[1], r[2])).to_matrix().to_4x4() @ Matrix.Diagonal((*s, 1))
        if "mesh" in nd:
            for p in j["meshes"][nd["mesh"]]["primitives"]:
                P = acc(p["attributes"]["POSITION"])
                I = [x[0] for x in acc(p["indices"])] if "indices" in p else range(len(P))
                out.append((nd.get("name", ""), j["materials"][p["material"]]["name"] if "material" in p else "o-888888", m.copy(), P, list(I)))
        for c in nd.get("children", ()):
            walk(c, m)
    roots = j["scenes"][j.get("scene", 0)]["nodes"]
    for r in roots:
        walk(r, Matrix.Identity(4))
    return out


def _kind(mat):
    """material name -> (colour, kind, grad)"""
    p = mat.split("-")
    k = p[0]
    if k in ("o", "s", "t", "u"):
        return "#" + (p[1] if len(p) > 1 else "ffffff"), k, None
    if k == "glow":
        return "#" + p[1], ("e", p[1], float(p[2])), 0
    if k == "glass":
        return "#" + p[1], ("g", p[1], float(p[2])), 0
    if k == "label":
        return "#ffffff", ("l", p[1], p[2] if len(p) > 2 else "f"), 0
    if k.startswith("w_"):
        return "#" + p[1], ("w", k[2:]), None
    return "#" + p[1], ("m", k), None


_CMD = shutil.which("sculta.cmd") or shutil.which("sculta") or "sculta"


def sculta(name, recolor=None):
    """Emit every loose piece of tools/art/sculta/shop/<name>.sculta. recolor: {"7d5230": "#..."}"""
    src = os.path.join(SCULTA_DIR, name + ".sculta")
    tmp = os.path.join(tempfile.gettempdir(), "aotd_sculta_%d_%s.glb" % (os.getpid(), name))
    r = subprocess.run([_CMD, "eval", "--scene", "--no-strict", "--out", tmp, src], capture_output=True, text=True, encoding="utf8", errors="replace")
    if not os.path.exists(tmp):
        raise RuntimeError("sculta %s: %s %s" % (name, r.stdout[-1500:], r.stderr[-500:]))
    for nm, mat, m, P, I in _read_glb(tmp):
        col, kind, grad = _kind(mat)
        if recolor and col.lstrip("#") in recolor:
            col = recolor[col.lstrip("#")]
        bm = bmesh.new()
        vs = []
        for p in P:
            q = m @ Vector(p)
            vs.append(bm.verts.new((q.x, -q.z, q.y)))
        for i in range(0, len(I), 3):
            t = [vs[I[i]], vs[I[i + 1]], vs[I[i + 2]]]
            if len(set(t)) == 3:
                try:
                    bm.faces.new(t)
                except ValueError:
                    pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=2e-5)
        bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(0.6), verts=bm.verts[:], edges=bm.edges[:], delimit=set())
        # loose pieces
        bm.verts.index_update()
        seen, groups = set(), []
        for v in bm.verts:
            if v in seen or not v.link_faces:
                continue
            st, comp = [v], []
            seen.add(v)
            while st:
                x = st.pop()
                comp.append(x)
                for e in x.link_edges:
                    o = e.other_vert(x)
                    if o not in seen:
                        seen.add(o)
                        st.append(o)
            groups.append(comp)
        for comp in groups:
            mid = Vector([(min(v.co[i] for v in comp) + max(v.co[i] for v in comp)) / 2 for i in range(3)])
            b2 = bmesh.new()
            mp = {v: b2.verts.new(v.co - mid) for v in comp}
            for f in {f for v in comp for f in v.link_faces}:
                b2.faces.new([mp[v] for v in f.verts])
            # a full turn of a round thing is a curved part: leave its UVs to the longest side like a board
            _emit(b2, mid, None, col, kind, grad)
        bm.free()
    os.remove(tmp)


# ---------------------------------------------------------------- paint, occlusion, and the GLB
_DIRS = []
for _i in range(14):
    _z = (_i + 0.5) / 14
    _r = math.sqrt(1 - _z * _z)
    _a = _i * 2.399963
    _DIRS.append(Vector((_r * math.cos(_a), _r * math.sin(_a), _z)))
METALS = {"copper", "iron", "brass", "gold"}
ROUGH = {"iron": (0.55, 0.25), "brass": (0.4, 0.35), "gold": (0.35, 0.4), "copper": (0.42, 0.35), "glass": (0.2, 0), "crystal": (0.25, 0), "wax": (0.55, 0), "leather": (0.65, 0), "cloth": (0.95, 0), "timber": (0.78, 0), "planks": (0.78, 0), "paper": (0.92, 0)}


def mat_name(p):
    k = p["kind"]
    return {"o": lambda: "vc", "s": lambda: "vc_shiny", "t": lambda: "tint", "u": lambda: "tint2", "m": lambda: "srf_" + k[1], "w": lambda: "srfw_" + k[1],
            "l": lambda: "label", "g": lambda: "glass_%s_%s" % (k[1], k[2]), "e": lambda: "glow_%s_%s" % (k[1], k[2])}[k[0]]()


def mat_json(n):
    m = {"name": n, "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": 0.82}}
    p = m["pbrMetallicRoughness"]
    if n == "vc_shiny":
        p["roughnessFactor"] = 0.32
    elif n.startswith("tint"):
        p["roughnessFactor"] = 0.6
    elif n == "label":
        p["roughnessFactor"] = 0.7
    elif n.startswith("srf"):
        r, me = ROUGH.get(n.split("_", 1)[1], (0.85, 0))
        p["roughnessFactor"], p["metallicFactor"] = r, me
    elif n.startswith("glow_"):
        _, hx, s = n.split("_")
        s = float(s)
        c = lin(hx)
        m["emissiveFactor"] = [round(x * min(1, s), 4) for x in c]
        p["roughnessFactor"] = 0.5
        if s > 1:
            m["extensions"] = {"KHR_materials_emissive_strength": {"emissiveStrength": s}}
    elif n.startswith("glass_"):
        m["alphaMode"], m["doubleSided"] = "BLEND", True
        p["baseColorFactor"] = [1, 1, 1, float(n.split("_")[2])]
        p["roughnessFactor"] = 0.3
    return m


def paint(mdl):
    """-> mesh, per loop colours. Also returns the tri count."""
    mesh = bpy.data.meshes.new(mdl.name)
    mesh.from_pydata([tuple(v) for v in mdl.verts], [], mdl.faces)
    mesh.update()
    solid = [f for f, pi in zip(mdl.faces, mdl.fpart) if mdl.parts[pi]["kind"][0] not in "eg"]
    tree = BVHTree.FromPolygons([tuple(v) for v in mdl.verts], solid, all_triangles=False, epsilon=0.0) if solid else None
    AO_R = 0.14 if mdl.small else 0.45
    lift = 0.004 if mdl.small else 0.012
    info, near = [], {}
    dsum = sum(d.z for d in _DIRS)
    for poly in mesh.polygons:
        p = mdl.parts[mdl.fpart[poly.index]]
        n = poly.normal
        t = n.cross(Vector((0, 0, 1)))
        if t.length < 1e-3:
            t = n.cross(Vector((1, 0, 0)))
        t.normalize()
        b = n.cross(t)
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            co = mesh.vertices[vi].co
            occ = 0.0
            if tree and p["kind"][0] not in "eg":
                o = co + n * lift + (poly.center - co) * 0.06
                for d in _DIRS:
                    w = t * d.x + b * d.y + n * d.z
                    hit = tree.ray_cast(o, w, AO_R)
                    dist = hit[3] if hit[0] is not None else None
                    if w.z < -1e-3 and not mdl.small:             # the floor occludes too
                        g = -o.z / w.z
                        if g < AO_R and (dist is None or g < dist):
                            dist = max(g, 0.0)
                    if dist is not None:
                        occ += (1 - dist / AO_R) * d.z
                occ /= dsum
            info.append((li, vi, n.copy(), occ, p, co, mdl.fedge[poly.index]))
            near.setdefault(vi, []).append((n.copy(), occ))
    cols = [None] * len(mesh.loops)
    fq = 9.0 if mdl.small else 2.3
    for li, vi, n, occ, p, co, edge in info:
        same = [o for nn, o in near[vi] if nn.dot(n) > 0.75]
        occ = sum(same) / len(same)
        k = p["kind"][0]
        c = p["col"]
        if k in "eg":
            cols[li] = c
            continue
        if k in "tu":
            c = (1, 1, 1)
        span = p["z1"] - p["z0"]
        tt = (co.z - p["z0"]) / span if span > 1e-4 else 1.0
        sh = (1 - p["grad"] * (1 - tt)) * (1 + 0.07 * n.z)
        lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
        if k == "l":
            r, g, b = sh, sh, sh
        else:
            jit = p["jit"] * (0.35 if p["flat"] else 1)
            m1 = noise.noise(co * fq + Vector((p["hue"] * 7, 3.1, 0.7)))                 # slow mottling
            m2 = noise.noise(co * fq * 2.7 + Vector((1.3, p["hue"] * 5, 9.2)))
            sh *= (1 + jit) * (1 + 0.13 * m1 + 0.07 * m2)
            r, g, b = [x * sh for x in c]
            warm = 0.07 * p["hue"] + 0.10 * m2 + 0.05 * (tt - 0.5)                        # hue drifts warm and cool
            r, b = r * (1 + warm), b * (1 - warm)
            if edge:                                                                      # worn edges: lighter, a little bare
                q = mdl.wear * (0.75 + 0.5 * max(-0.2, m1)) * (1 if n.z > -0.3 else 0.25)
                tgt = lum + 0.10 + 0.25 * lum
                r, g, b = [x * (1 + 0.55 * q) + (tgt * w - x) * q * 0.45 for x, w in zip((r, g, b), (1.08, 0.98, 0.84))]
            if mdl.dirt and co.z > -0.02:                                                 # (what hangs from a wall has no floor to get dirty on)
                q = mdl.dirt * max(0.0, 1 - co.z / 0.32) ** 1.5 * (0.8 + 0.4 * m1)
                r, g, b = r * (1 - 0.62 * q), g * (1 - 0.66 * q), b * (1 - 0.66 * q)
        a = min(1.0, occ * 1.3) ** 0.85
        kk = 1 - (0.42 if k == "l" else 0.66) * a
        cols[li] = (r * kk * (1 - 0.04 * a), g * kk * (1 - 0.1 * a), b * kk * (1 + 0.12 * a))      # shadows lean violet
    return mesh, cols


def soft_normals(mdl, mesh):
    """Weighted normals: a corner takes the big faces round it that turn less than 50 degrees away. So a sphere is round,
    a chamfer rolls from one face into the next, and the faces of a box stay flat."""
    soft, hard = math.cos(math.radians(50)), math.cos(math.radians(8))
    at = {}
    for p in mesh.polygons:
        vs = p.vertices
        for i, v in enumerate(vs):
            a, b, c = mesh.vertices[vs[i - 1]].co, mesh.vertices[v].co, mesh.vertices[vs[(i + 1) % len(vs)]].co
            at.setdefault(v, []).append((p.normal.copy(), p.area * max(0.05, (a - b).angle(c - b, 0.0))))
    out = [None] * len(mesh.loops)
    for p in mesh.polygons:
        lim = hard if mdl.facet and mdl.parts[mdl.fpart[p.index]]["kind"][0] in mdl.facet else soft
        for li in p.loop_indices:
            n = Vector((0, 0, 0))
            for q, w in at[mesh.loops[li].vertex_index]:
                if q.dot(p.normal) >= lim:
                    n += q * w
            out[li] = tuple(n.normalized()) if n.length > 1e-12 else tuple(p.normal)
    return out


def write_glb(mdl, path):
    mesh, cols = paint(mdl)
    mesh.calc_loop_triangles()
    nrm = soft_normals(mdl, mesh)
    uv = [None] * len(mesh.loops)
    for poly, row in zip(mesh.polygons, mdl.fuv):
        for li, q in zip(poly.loop_indices, row):
            uv[li] = q
    names, prims = [], {}
    for t in mesh.loop_triangles:
        p = mdl.parts[mdl.fpart[t.polygon_index]]
        n = mat_name(p)
        if n not in prims:
            names.append(n)
            prims[n] = ({}, [], [], [], [], [])
        ix, P, N, U, K, I = prims[n]
        for li in t.loops:
            co = mesh.vertices[mesh.loops[li].vertex_index].co
            c = cols[li]
            q = nrm[li]
            nn = tuple(max(-127, min(127, round(v * 127))) for v in (q[0], q[2], -q[1]))
            cc = tuple(max(0, min(65535, round(v * 65535))) for v in c)
            uu = (round(uv[li][0], 4), round(1 - uv[li][1], 4))
            key = (round(co.x, 5), round(co.y, 5), round(co.z, 5), nn, tuple(v >> 7 for v in cc), uu)
            i = ix.get(key)
            if i is None:
                i = ix[key] = len(P)
                P.append((co.x, co.z, -co.y)); N.append(nn); K.append(cc); U.append(uu)
            I.append(i)
    buf, views, accs, pj, mats = bytearray(), [], [], [], []
    def view(data, target, stride=None):
        while len(buf) % 4:
            buf.append(0)
        v = {"buffer": 0, "byteOffset": len(buf), "byteLength": len(data), "target": target}
        if stride:
            v["byteStride"] = stride
        buf.extend(data)
        views.append(v)
        return len(views) - 1
    def acc(**k):
        accs.append(k)
        return len(accs) - 1
    for n in names:
        ix, P, N, U, K, I = prims[n]
        at = {"POSITION": acc(bufferView=view(b"".join(struct.pack("<3f", *p) for p in P), 34962), componentType=5126, count=len(P), type="VEC3",
                              min=[min(p[i] for p in P) for i in range(3)], max=[max(p[i] for p in P) for i in range(3)]),
              "NORMAL": acc(bufferView=view(b"".join(struct.pack("<4b", *q, 0) for q in N), 34962, 4), componentType=5120, normalized=True, count=len(P), type="VEC3"),
              "COLOR_0": acc(bufferView=view(b"".join(struct.pack("<4H", *q, 65535) for q in K), 34962), componentType=5123, normalized=True, count=len(P), type="VEC4")}
        if n.startswith("srf_") or n == "label":
            at["TEXCOORD_0"] = acc(bufferView=view(b"".join(struct.pack("<2f", *q) for q in U), 34962), componentType=5126, count=len(P), type="VEC2")
        big = len(P) > 65535
        idx = acc(bufferView=view(b"".join(struct.pack("<I" if big else "<H", i) for i in I), 34963), componentType=5125 if big else 5123, count=len(I), type="SCALAR")
        pj.append({"attributes": at, "indices": idx, "material": len(mats)})
        mats.append(mat_json(n))
    nodes = [{"mesh": 0, "name": mdl.name}]
    conv = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
    for i, m in mdl.slots:
        t, r, s = (conv @ m @ conv.inverted()).decompose()
        nodes.append({"name": "slot_%02d" % i, "translation": list(t), "rotation": [r.x, r.y, r.z, r.w]})
    if len(nodes) > 1:
        nodes[0]["children"] = list(range(1, len(nodes)))
    j = {"asset": {"version": "2.0", "generator": "aotd shopkit"}, "scene": 0, "scenes": [{"nodes": [0]}], "nodes": nodes, "meshes": [{"name": mdl.name, "primitives": pj}],
         "materials": mats, "accessors": accs, "bufferViews": views, "buffers": [{"byteLength": len(buf)}], "extensionsRequired": ["KHR_mesh_quantization"]}
    used = ["KHR_mesh_quantization"]
    if any("extensions" in m for m in mats):
        used.append("KHR_materials_emissive_strength")
    j["extensionsUsed"] = used
    js = json.dumps(j, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    while len(buf) % 4:
        buf.append(0)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(js) + 8 + len(buf)))
        f.write(struct.pack("<I4s", len(js), b"JSON") + js)
        f.write(struct.pack("<I4s", len(buf), b"BIN\0") + bytes(buf))
    tris = len(mesh.loop_triangles)
    bpy.data.meshes.remove(mesh)
    return tris, len(names), os.path.getsize(path)


M = {}


def model(name, dirt=None, wear=0.42, facet=""):
    def wrap(f):
        M[name] = (f, dirt, wear, facet)
        return f
    return wrap


def build(only=None, out=OUT, skip=()):
    os.makedirs(out, exist_ok=True)
    for n, (f, dirt, wear, facet) in M.items():
        if (only and n not in only) or (not only and n.startswith(tuple(skip) or ("\0",))):
            continue
        md = C.m = Model(n)
        md.small = n.startswith(("good_", "shop_gear_"))
        md.dirt = (0.0 if md.small else 0.8) if dirt is None else dirt
        md.wear, md.facet = wear, facet
        XF[:] = [Matrix.Identity(4)]
        RNG.seed(sum(ord(c) * (i + 1) for i, c in enumerate(n)))
        f()
        tris, mats, size = write_glb(md, os.path.join(out, n + ".glb"))
        over = " OVER" if tris > (1500 if md.small else 7000) or size > (71700 if md.small else 358000) or mats > 6 else ""
        print("MODEL %-24s tris %5d  mats %d  %4d KB  slots %d%s" % (n, tris, mats, size // 1024, len(md.slots), over), flush=True)
