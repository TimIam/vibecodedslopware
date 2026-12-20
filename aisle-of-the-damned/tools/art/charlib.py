"""Mesh-building library for the Aisle of the Damned character pass (used by characters.py).

Everything is generated as raw vertices / faces / vertex colours / bone weights, so one character is a
single skinned mesh with painted vertex colours and three or four materials:

  loft()   stacked superellipse rings along local Z (bodies, limbs, hats, bottles), with per-ring colour + weight
  ell()    ellipsoid
  rbox()   chamfered box (reads as a bevel once the weighted-normal modifier is on)
  pipe()   round tube along a polyline (straps, ropes, handles)
  shell()  a partial ring slab that hugs a loft profile (aprons, vests, tabards, coats, shields)
  prism()  an extruded 2D outline (blades, boards)

Round 2 adds three things every vertex / face can carry besides colour and weights:

  part     with part("helm"): ...   geometry inside goes to its own mesh in the GLB (same rig), so chars.js can
           show and hide it: the class hat, the helmet and shoulder pieces that appear when they are equipped,
           the class's signature weapons. Everything else is the "body".
  region   with reg("legs"): ...    which gear slot the surface belongs to (REGIONS). Stored in the UV channel
           (u = region, v = trim) so the character shader can restyle a slot by what is equipped in it.
  trim     with trim(): ... / R(..., t=True)   the accent of that slot (hems, buckles, crests, rims): it takes the
           rarity colour of the equipped item.

Every primitive makes a closed manifold, so face winding is fixed afterwards by recalc_face_normals.
Colours are given as sRGB hex / palette names and stored linear.
"""
import bpy, bmesh, math
from math import sin, cos, pi, radians, copysign
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

# ------------------------------------------------------------------ colour
PAL = {
    "skin": "#f2c9a4", "skin_hero": "#fff1e6", "skin_tan": "#d9a273", "skin_brown": "#9c6a45", "skin_dark": "#6f4a33",
    "skin_pale": "#f6dccb", "eye": "#1d1512", "white": "#f6f3ea", "black": "#16161b", "blush": "#e89a86",
    "steel": "#aab4c0", "steel_d": "#6c7684", "iron": "#4a4f5a", "gold": "#f2c238", "gold_d": "#b98a1c", "brass": "#c99a3e",
    "wood": "#8f5d33", "wood_d": "#5f3c20", "wood_l": "#b98950", "leather": "#7d4f2c", "leather_d": "#553419",
    "apron": "#f2e7c9", "apron_d": "#d8c69c", "cream": "#f4ead2", "paper": "#d2ad72", "card": "#c69b5c", "card_d": "#a47c44",
    "uniform": "#1fa396", "uniform_d": "#157a72", "visor": "#fbc81e", "yellow": "#fbd42a", "orange": "#f58a1f",
    "red": "#d8362e", "red_d": "#9c2222", "blood": "#a82428", "wine": "#7c1f2e", "pink": "#f08aa0",
    "blue": "#3f72d6", "blue_d": "#2c4f9c", "navy": "#2a3354", "denim": "#4a6fb0", "sky": "#7fb6ea",
    "green": "#3f9a4c", "green_d": "#2a6e38", "khaki": "#b99c62", "khaki_d": "#8d7546", "olive": "#6d7a3a",
    "purple": "#7442b4", "purple_d": "#4a2878", "violet": "#9a6ad8", "charcoal": "#3c4352", "charcoal_d": "#2a2f3b",
    "hood": "#2d2d3b", "hood_l": "#4a4a62", "coat": "#b08a56", "coat_d": "#86663c", "tan": "#c9a56a",
    "brown": "#7a5230", "brown_d": "#543620", "grey": "#8a8f98", "grey_l": "#c4c8cf", "grey_d": "#555a64",
    "hair_brown": "#5a3a22", "hair_black": "#24201f", "hair_blond": "#e6c25a", "hair_red": "#c8622a", "hair_grey": "#c9c9cf",
    "glow": "#7dffd0", "glow_b": "#7fe0ff", "slime": "#69d84a", "slime_d": "#3c9a2c", "mop": "#e8e6dc", "rope": "#d8c08a",
    "sole": "#2b2622", "boot": "#5d3d24", "pants": "#4b4f5e", "teal_d": "#12605a",
}


def _lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def col(x):
    """Palette name / '#rrggbb' / linear tuple -> linear rgb tuple."""
    if isinstance(x, str):
        x = PAL.get(x, x)
        if isinstance(x, str):
            return tuple(_lin(int(x[i:i + 2], 16) / 255) for i in (1, 3, 5))
    return tuple(x)


def tone(c, k):
    return tuple(min(1.0, v * k) for v in col(c))


def mixc(a, b, t):
    a, b = col(a), col(b)
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


# ------------------------------------------------------------------ geometry accumulator
REGIONS = ["none", "chest", "legs", "feet", "hands", "waist", "head", "shoulders", "main_hand", "off_hand", "ranged", "instrument"]


class Geo:
    def __init__(self):
        self.v, self.c, self.w, self.f, self.fm = [], [], [], [], []
        self.vr, self.fp = [], []                 # per vertex (region index, trim), per face part name
        self.stack = [(Matrix.Identity(4), "root")]
        self.regs = [(0, False)]
        self.parts = ["body"]

    @property
    def xf(self):
        return self.stack[-1][0]

    @property
    def bone(self):
        return self.stack[-1][1]

    def vert(self, p, c, w=None, t=None):
        p = self.xf @ Vector(p)
        if w is None:
            w = self.bone
        if callable(w):
            w = w(p)
        if isinstance(w, str):
            w = {w: 1.0}
        r = self.regs[-1]
        self.v.append(p); self.c.append(col(c)); self.w.append(w); self.vr.append((r[0], r[1] if t is None else bool(t)))
        return len(self.v) - 1

    def face(self, idx, m="cloth"):
        self.f.append(tuple(idx)); self.fm.append(m); self.fp.append(self.parts[-1])


G = Geo()


def reset():
    global G
    G = Geo()
    return G


def T(loc=(0, 0, 0), rot=(0, 0, 0), scale=None):
    m = Matrix.Translation(Vector(loc)) @ Euler([radians(a) for a in rot], "XYZ").to_matrix().to_4x4()
    if scale is not None:
        s = (scale, scale, scale) if isinstance(scale, (int, float)) else scale
        m = m @ Matrix.Diagonal((*s, 1.0))
    return m


class at:
    """with at(matrix_or_loc, bone=..., rot=...): primitives inside are placed in that frame / weighted to that bone."""

    def __init__(self, m=None, bone=None, rot=None, scale=None):
        if m is None:
            m = Matrix.Identity(4)
        elif not isinstance(m, Matrix):
            m = T(m, rot or (0, 0, 0), scale)
        self.m, self.bone = m, bone

    def __enter__(self):
        G.stack.append((G.xf @ self.m, self.bone or G.bone))

    def __exit__(self, *a):
        G.stack.pop()


class reg:
    """with reg("legs"): surfaces inside belong to that gear slot. reg("legs", True) = the slot's trim."""

    def __init__(self, name, trim=False):
        self.r = (REGIONS.index(name) if isinstance(name, str) else name, trim)

    def __enter__(self):
        G.regs.append(self.r)

    def __exit__(self, *a):
        G.regs.pop()


class trim:
    """with trim(): the accent of the current slot (takes the rarity colour of the equipped item)."""

    def __init__(self, on=True):
        self.on = on

    def __enter__(self):
        G.regs.append((G.regs[-1][0], self.on))

    def __exit__(self, *a):
        G.regs.pop()


class part:
    """with part("helm"): faces inside go to a separate mesh of that name (same rig)."""

    def __init__(self, name):
        self.name = name

    def __enter__(self):
        G.parts.append(self.name)

    def __exit__(self, *a):
        G.parts.pop()


# ------------------------------------------------------------------ primitives
def R(z, rx, ry=None, c=None, x=0.0, y=0.0, w=None, n=None, t=None):
    return dict(z=z, rx=rx, ry=rx if ry is None else ry, c=c, x=x, y=y, w=w, n=n, t=t)


def _inherit(rings):
    out, c, w = [], None, None
    for r in rings:
        r = dict(r)
        c = r["c"] if r["c"] is not None else c
        w = r["w"] if r["w"] is not None else w
        r["c"], r["w"] = c if c is not None else "white", w
        out.append(r)
    return out


def _pt(r, a, n_def, extra=0.0):
    n = r["n"] or n_def
    e = 2.0 / n
    ca, sa = cos(a), sin(a)
    return (r["x"] + (r["rx"] + extra) * copysign(abs(ca) ** e, ca), r["y"] + (r["ry"] + extra) * copysign(abs(sa) ** e, sa), r["z"])


def loft(rings, seg=12, m="cloth", n=2.0, caps="rr", dome=0.6, a0=0.0):
    """Rings stacked along local Z. caps: two letters for first/last ring: r round, f flat, p point."""
    rings = _inherit(rings)
    rows = [[G.vert(_pt(r, a0 + 2 * pi * j / seg, n), r["c"], r["w"], r["t"]) for j in range(seg)] for r in rings]
    for i in range(len(rows) - 1):
        for j in range(seg):
            G.face((rows[i][j], rows[i][(j + 1) % seg], rows[i + 1][(j + 1) % seg], rows[i + 1][j]), m)
    for end, kind in ((0, caps[0]), (-1, caps[1])):
        r, row = rings[end], rows[end]
        nb = rings[1] if end == 0 else rings[-2]
        d = 1.0 if r["z"] >= nb["z"] else -1.0
        if kind == "f":
            G.face(row, m)
            continue
        h = dome * min(r["rx"], r["ry"])
        if kind == "r":
            for s_, c_ in ((0.45, 0.9), (0.8, 0.6), (0.96, 0.28)):
                rr = dict(r, rx=r["rx"] * c_, ry=r["ry"] * c_, z=r["z"] + d * h * s_)
                new = [G.vert(_pt(rr, a0 + 2 * pi * j / seg, n), r["c"], r["w"], r["t"]) for j in range(seg)]
                for j in range(seg):
                    G.face((row[j], row[(j + 1) % seg], new[(j + 1) % seg], new[j]), m)
                row = new
        pole = G.vert((r["x"], r["y"], r["z"] + d * h), r["c"], r["w"], r["t"])
        for j in range(seg):
            G.face((row[j], row[(j + 1) % seg], pole), m)


def ell(c, r, color, w=None, seg=12, rings=6, c2=None, m="cloth", rot=None, n=2.0):
    """Ellipsoid at c with radii r. c2 = colour at the bottom (gradient to color at the top)."""
    if isinstance(r, (int, float)):
        r = (r, r, r)
    with at(T(c, rot or (0, 0, 0))):
        rs = []
        for i in range(1, rings):
            lat = -pi / 2 + pi * i / rings
            cc = mixc(c2, color, i / rings) if c2 is not None else color
            rs.append(R(r[2] * sin(lat), r[0] * cos(lat), r[1] * cos(lat), cc, w=w))
        k = (1 - sin(pi / 2 - pi / rings)) * r[2] / max(1e-6, min(rs[0]["rx"], rs[0]["ry"]))
        loft(rs, seg, m, n=n, caps="pp", dome=k)


def rbox(size, c=(0, 0, 0), color="steel", r=0.015, rot=None, w=None, m="cloth"):
    """Chamfered box, size = full extents."""
    h = [s / 2 for s in size]
    r = min(r, min(h) * 0.9)
    with at(T(c, rot or (0, 0, 0))):
        if r <= 1e-5:
            vs = [G.vert((sx * h[0], sy * h[1], sz * h[2]), color, w) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
            for q in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
                G.face([vs[i] for i in q], m)
            return
        g = [[-hh, -hh + r, hh - r, hh] for hh in h]
        idx = {}

        def V(i, j, k):
            key = (i, j, k)
            if key not in idx:
                p = Vector((g[0][i], g[1][j], g[2][k]))
                inner = Vector((max(-h[0] + r, min(h[0] - r, p.x)), max(-h[1] + r, min(h[1] - r, p.y)), max(-h[2] + r, min(h[2] - r, p.z))))
                d = p - inner
                if d.length > 1e-9:
                    p = inner + d.normalized() * r
                idx[key] = G.vert(p, color, w)
            return idx[key]

        for a in range(3):
            for b in range(3):
                for fix in (0, 3):
                    G.face((V(fix, a, b), V(fix, a + 1, b), V(fix, a + 1, b + 1), V(fix, a, b + 1)), m)
                    G.face((V(a, fix, b), V(a + 1, fix, b), V(a + 1, fix, b + 1), V(a, fix, b + 1)), m)
                    G.face((V(a, b, fix), V(a + 1, b, fix), V(a + 1, b + 1, fix), V(a, b + 1, fix)), m)


def pipe(pts, r, color, seg=6, w=None, m="cloth", closed=False):
    """Round tube along a polyline. r is a radius or one radius per point. w may be one weight or one per point."""
    pts = [Vector(p) for p in pts]
    n = len(pts)
    rs = r if isinstance(r, (list, tuple)) else [r] * n
    ws = w if isinstance(w, list) else [w] * n
    cs = color if isinstance(color, list) else [color] * n
    tang = []
    for i in range(n):
        a = pts[i - 1] if (i > 0 or closed) else pts[i]
        b = pts[(i + 1) % n] if (i < n - 1 or closed) else pts[i]
        t = (b - a)
        tang.append(t.normalized() if t.length > 1e-9 else Vector((0, 0, 1)))
    up = Vector((0, 0, 1)) if abs(tang[0].z) < 0.9 else Vector((1, 0, 0))
    u = tang[0].cross(up).normalized()
    rows = []
    for i in range(n):
        u = (u - tang[i] * u.dot(tang[i]))
        u = u.normalized() if u.length > 1e-6 else tang[i].orthogonal().normalized()
        v = tang[i].cross(u)
        rows.append([G.vert(pts[i] + (u * cos(2 * pi * j / seg) + v * sin(2 * pi * j / seg)) * rs[i], cs[i], ws[i]) for j in range(seg)])
    for i in range(n - 1 + (1 if closed else 0)):
        a, b = rows[i], rows[(i + 1) % n]
        for j in range(seg):
            G.face((a[j], a[(j + 1) % seg], b[(j + 1) % seg], b[j]), m)
    if not closed:
        G.face(rows[0], m); G.face(rows[-1], m)


def torus(R_, r, color, c=(0, 0, 0), rot=None, seg=14, tseg=6, w=None, m="cloth", squash=1.0):
    with at(T(c, rot or (0, 0, 0))):
        pipe([(R_ * cos(2 * pi * i / seg), R_ * sin(2 * pi * i / seg) * squash, 0) for i in range(seg)], r, color, tseg, w, m, closed=True)


def shell(rings, a0, a1, seg=8, thick=0.012, m="cloth", n=2.0):
    """A slab that follows the ring profile between angles a0..a1 (degrees, CCW from +X; the front is 270)."""
    rings = _inherit(rings)
    A0, A1 = radians(a0), radians(a1)
    out, inn = [], []
    for r in rings:
        out.append([G.vert(_pt(r, A0 + (A1 - A0) * j / seg, n, thick), r["c"], r["w"], r["t"]) for j in range(seg + 1)])
        inn.append([G.vert(_pt(r, A0 + (A1 - A0) * j / seg, n, 0.0), tone(r["c"], 0.7), r["w"], False) for j in range(seg + 1)])
    nr = len(rings)
    for i in range(nr - 1):
        for j in range(seg):
            G.face((out[i][j], out[i][j + 1], out[i + 1][j + 1], out[i + 1][j]), m)
            G.face((inn[i][j], inn[i + 1][j], inn[i + 1][j + 1], inn[i][j + 1]), m)
    for j in range(seg):
        G.face((out[0][j], inn[0][j], inn[0][j + 1], out[0][j + 1]), m)
        G.face((out[-1][j], out[-1][j + 1], inn[-1][j + 1], inn[-1][j]), m)
    for i in range(nr - 1):
        G.face((out[i][0], out[i + 1][0], inn[i + 1][0], inn[i][0]), m)
        G.face((out[i][seg], inn[i][seg], inn[i + 1][seg], out[i + 1][seg]), m)


def _offset_poly(pts, d):
    n = len(pts)
    area = sum(pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1] for i in range(n))
    sgn = 1.0 if area > 0 else -1.0
    out = []
    for i in range(n):
        p0, p1, p2 = Vector(pts[i - 1]), Vector(pts[i]), Vector(pts[(i + 1) % n])
        e1, e2 = (p1 - p0).normalized(), (p2 - p1).normalized()
        n1, n2 = Vector((-e1.y, e1.x)) * sgn, Vector((-e2.y, e2.x)) * sgn
        mdir = (n1 + n2)
        mdir = mdir.normalized() if mdir.length > 1e-6 else n1
        k = d / max(0.35, mdir.dot(n1))
        out.append((p1.x + mdir.x * k, p1.y + mdir.y * k))
    return out


def prism(pts, t, color, bevel=0.0, m="cloth", w=None, edge=None):
    """Extrude a 2D outline (x, z) to thickness t along local Y. edge = colour of the bevelled rim."""
    if bevel > 0:
        ins = _offset_poly(pts, bevel)
        loops = [(ins, -t / 2, color), (pts, -t / 2 + bevel, edge or color), (pts, t / 2 - bevel, edge or color), (ins, t / 2, color)]
    else:
        loops = [(pts, -t / 2, color), (pts, t / 2, color)]
    rows = [[G.vert((x, y, z), cc, w) for x, z in lp] for lp, y, cc in loops]
    n = len(pts)
    for i in range(len(rows) - 1):
        for j in range(n):
            G.face((rows[i][j], rows[i][(j + 1) % n], rows[i + 1][(j + 1) % n], rows[i + 1][j]), m)
    G.face(rows[0], m); G.face(rows[-1], m)


# ------------------------------------------------------------------ bake + export
MATS = {
    "cloth": dict(rough=0.82, metal=0.0),
    "skin": dict(rough=0.62, metal=0.0),
    "gloss": dict(rough=0.38, metal=0.0),
    "metal": dict(rough=0.36, metal=0.55),
    "glow": dict(rough=0.4, metal=0.0, emit=(0.35, 1.0, 0.75), estr=1.0),
    "glow_b": dict(rough=0.4, metal=0.0, emit=(0.35, 0.8, 1.0), estr=1.0),
    "glow_w": dict(rough=0.4, metal=0.0, emit=(1.0, 0.9, 0.55), estr=1.0),
    "glow_r": dict(rough=0.4, metal=0.0, emit=(1.0, 0.25, 0.15), estr=1.0),
    "wing": dict(rough=0.25, metal=0.0, emit=(0.55, 0.8, 1.0), estr=0.45, alpha=0.62),
}
_matcache = {}


def _mat(key):
    if key not in _matcache:
        d = MATS[key]
        m = bpy.data.materials.new(key)
        m.use_nodes = True
        m.use_backface_culling = True
        b = m.node_tree.nodes.get("Principled BSDF")
        b.inputs["Base Color"].default_value = (1, 1, 1, 1)
        b.inputs["Roughness"].default_value = d["rough"]
        b.inputs["Metallic"].default_value = d["metal"]
        if "emit" in d:
            b.inputs["Emission Color"].default_value = (*d["emit"], 1)
            b.inputs["Emission Strength"].default_value = d["estr"]
        if "alpha" in d:
            b.inputs["Alpha"].default_value = d["alpha"]
            m.use_backface_culling = False
            try:
                m.surface_render_method = "BLENDED"
            except Exception:
                m.blend_method = "BLEND"
        _matcache[key] = m
    return _matcache[key]


_AO_DIRS = None


def _ao_dirs():
    global _AO_DIRS
    if _AO_DIRS is None:
        ds = []
        for i in range(18):  # spiral over the hemisphere, z up
            t = (i + 0.5) / 18
            el = math.acos(1 - t * 0.92)
            az = i * 2.399963
            ds.append(Vector((sin(el) * cos(az), sin(el) * sin(az), cos(el))))
        _AO_DIRS = ds
    return _AO_DIRS


def _split(g, drop=()):
    """Faces by part -> {part: dict(verts=[global index], faces=[local tuples], mats=[key])}; "body" first."""
    parts = {}
    for f, m, p in zip(g.f, g.fm, g.fp):
        if p in drop:
            continue
        d = parts.setdefault(p, dict(verts=[], faces=[], mats=[], vmap={}))
        nf = []
        for vi in f:
            j = d["vmap"].get(vi)
            if j is None:
                j = d["vmap"][vi] = len(d["verts"])
                d["verts"].append(vi)
            nf.append(j)
        d["faces"].append(tuple(nf)); d["mats"].append(m)
    return dict(sorted(parts.items(), key=lambda kv: (kv[0] != "body", kv[0])))


def _mesh(name, g, d, scale, ao, occluders):
    """One part -> a painted Blender mesh. occluders: BVH trees that also shade it (the body under a helmet).
    Returns (mesh, bvh of this part)."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(g.v[i] * scale) for i in d["verts"]], [], d["faces"])
    keys = []
    for k in d["mats"]:
        if k not in keys:
            keys.append(k)
    for k in keys:
        me.materials.append(_mat(k))
    for p, k in zip(me.polygons, d["mats"]):
        p.material_index = keys.index(k)
        p.use_smooth = True
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.verts.ensure_lookup_table()
    bm.normal_update()
    bvh = BVHTree.FromBMesh(bm)
    trees = [bvh] + list(occluders)
    cols = []
    dirs = _ao_dirs()
    reach = 0.42 * scale
    for v in bm.verts:
        nrm = v.normal
        up = Vector((0, 0, 1)) if abs(nrm.z) < 0.95 else Vector((1, 0, 0))
        tx = nrm.cross(up).normalized(); ty = nrm.cross(tx)
        o = v.co + nrm * 0.012
        hit = 0.0
        for dd in dirs:
            wd = tx * dd.x + ty * dd.y + nrm * dd.z
            best = None
            for t in trees:
                h = t.ray_cast(o, wd, reach)
                if h[0] is not None and (best is None or h[3] < best):
                    best = h[3]
            if best is not None:
                hit += 1.0 - 0.6 * (best / reach)
        occ = min(1.0, hit / len(dirs) * 1.5)
        k = 1.0 - ao * occ
        k *= 0.88 + 0.15 * (nrm.z * 0.5 + 0.5)                       # sky light
        k *= 0.84 + 0.16 * min(1.0, max(0.0, v.co.z) / (0.9 * scale))   # grounded: darker toward the feet
        c = g.c[d["verts"][v.index]]
        sh = 1.0 - k
        # painted shadows lean cool and a little saturated instead of plain grey
        cols.append((c[0] * (k - sh * 0.10), c[1] * (k - sh * 0.04), c[2] * (k + sh * 0.12)))
    bm.to_mesh(me); bm.free()
    ca = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    for i, c in enumerate(cols):
        ca.data[i].color = (max(0.0, c[0]), max(0.0, c[1]), max(0.0, c[2]), 1.0)
    me.color_attributes.active_color = ca
    me.color_attributes.render_color_index = 0
    # gear slot + trim in the UV channel: u = (region + 0.5) / 16, v = 0.75 for trim, 0.25 otherwise
    uv = me.uv_layers.new(name="UVMap")
    for lp in me.loops:
        r, t = g.vr[d["verts"][lp.vertex_index]]
        uv.data[lp.index].uv = ((r + 0.5) / 16.0, 0.75 if t else 0.25)
    return me, bvh


def build_character(name, joints, scale=1.0, ao=0.62, drop=()):
    """Turn the accumulated geometry into skinned Blender objects (one per part) on one armature.
    The body mesh is called <name>, the others p_<part>. Returns (objects, armature, {part: tris})."""
    g = G
    # armature: every bone points +Y with no roll, so its rest orientation is the identity
    ad = bpy.data.armatures.new(name + "_rig")
    arm = bpy.data.objects.new(name + "_rig", ad)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for b, (p, par) in joints.items():
        eb = ad.edit_bones.new(b)
        eb.head = Vector(p) * scale
        eb.tail = Vector(p) * scale + Vector((0, 0.06, 0))
        eb.roll = 0.0
        if par:
            eb.parent = ad.edit_bones[par]
    bpy.ops.object.mode_set(mode="OBJECT")
    objs, tris, body_bvh = [], {}, None
    for pname, d in _split(g, drop).items():
        me, bvh = _mesh(name if pname == "body" else "p_" + pname, g, d, scale, ao, [body_bvh] if body_bvh else [])
        if pname == "body":
            body_bvh = bvh
        ob = bpy.data.objects.new(me.name, me)
        bpy.context.scene.collection.objects.link(ob)
        groups = {}
        for i, vi in enumerate(d["verts"]):
            w = g.w[vi]
            tot = sum(w.values()) or 1.0
            for b, x in w.items():
                if x <= 0.001:
                    continue
                if b not in joints:
                    raise KeyError("%s: weight to unknown bone %s" % (name, b))
                if b not in groups:
                    groups[b] = ob.vertex_groups.new(name=b)
                groups[b].add([i], x / tot, "REPLACE")
        ob.parent = arm
        wn = ob.modifiers.new("wn", "WEIGHTED_NORMAL"); wn.keep_sharp = False; wn.weight = 50
        am = ob.modifiers.new("arm", "ARMATURE"); am.object = arm
        objs.append(ob)
        tris[pname] = sum(len(p.vertices) - 2 for p in me.polygons)
    return objs, arm, tris


def build_object(name, joints, scale=1.0, ao=0.62):
    """Round 1 entry point: everything in one mesh. Returns (obj, arm, tris)."""
    for i in range(len(G.fp)):
        G.fp[i] = "body"
    objs, arm, tris = build_character(name, joints, scale, ao)
    return objs[0], arm, tris["body"]


def build_rigid(name, scale=1.0, ao=0.55):
    """The accumulated geometry as one plain (unskinned) object: the hand-held gear kit. Returns (obj, tris)."""
    d = dict(verts=list(range(len(G.v))), faces=list(G.f), mats=list(G.fm))
    me, _ = _mesh(name, G, d, scale, ao, [])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    wn = ob.modifiers.new("wn", "WEIGHTED_NORMAL"); wn.keep_sharp = False; wn.weight = 50
    return ob, sum(len(p.vertices) - 2 for p in me.polygons)


def export_glb(path, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_animations=False,
                              export_skins=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_yup=True)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    for coll in (bpy.data.meshes, bpy.data.armatures):
        for d in list(coll):
            if d.users == 0:
                coll.remove(d)
