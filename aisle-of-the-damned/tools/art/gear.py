"""Weapons and worn gear for Aisle of the Damned: char_gear.glb and every shop_gear_*.glb.

  node <slot queue> "C:/Program Files/Blender Foundation/Blender 5.1/blender.exe" --background --factory-startup \
       --python tools/art/gear.py  [-- --only sword,mace,shop]  [--out <dir>]

The shapes are Sculta sources, tools/art/sculta/gear/<type>.sculta (with _lib.sculta in front): part names are
l<look>_<part>, material names are <surface>_<paint> (see _lib). This script runs Sculta, then does the painting:
every part is cleaned, its colour is moved about by noise, hollows are darkened (baked occlusion, leaning cool),
chamfers and worn corners are lightened, and the lot is written as small GLBs by the writer at the bottom.

  char_gear.glb    gear_<type> (look 1) and gear_<type>_2 .. _5, one look for each item tier (items.js tierOf). In the
                   hold frame: the fist is the origin, +Z up the blade, -Y forward. UV0 carries the gear slot and "is trim"
                   the way charlib.py does it, so chars.js colours the trim by rarity.
  shop_gear_*.glb  the same weapons on a stand, plus armour and jewels: material "tint" takes the rarity colour.
"""
import bpy, bmesh, json, math, os, random, struct, subprocess, sys, tempfile
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "sculta", "gear")
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
opt = lambda k, d=None: argv[argv.index("--" + k) + 1] if "--" + k in argv else d
OUT = os.path.abspath(opt("out", os.path.join(HERE, "..", "..", "assets", "blockout")))
ONLY = (opt("only") or "").split(",") if opt("only") else None
TMP = tempfile.mkdtemp(prefix="gear_")
os.makedirs(OUT, exist_ok=True)

WEAPONS = ["sword", "mace", "dagger", "great_weapon", "wand", "staff", "shield", "tome", "relic", "bow", "thrown", "lute", "horn", "drum"]

# surface -> the material it ends up in. Metals share one material (the hue is in the paint): fewer draw calls.
MERGE = {"brass": "iron", "copper": "iron", "gold": "iron", "rust": "iron"}
PBR = {  # roughness, metalness, emission
    "iron": (0.36, 0.5, None), "leather": (0.7, 0, None), "timber": (0.68, 0, None), "bark": (0.9, 0, None), "moss": (0.95, 0, None),
    "bone": (0.6, 0, None), "cloth": (0.85, 0, None), "paper": (0.85, 0, None), "mushroom": (0.5, 0, None), "ice": (0.2, 0, None),
    "crystal": (0.15, 0, None), "fur": (0.95, 0, None), "wax": (0.5, 0, None), "stone": (0.85, 0, None), "tint": (0.34, 0.45, None),
    "glow_r": (0.6, 0, (1.0, 0.26, 0.03)), "glow_b": (0.4, 0, (0.12, 0.50, 0.95)), "glow": (0.5, 0, (0.22, 0.85, 0.22)), "glow_w": (0.5, 0, (1.0, 0.80, 0.40)),
}
NAME = {"mushroom": "srfw_mushroom_cap", "stone": "srfw_stone_smooth"}
# what a worn edge of a surface looks like: how far it goes to this colour (linear) and how bright
WORN = {"iron": ((0.80, 0.84, 0.90), 0.55), "leather": ((0.62, 0.42, 0.25), 0.42), "timber": ((0.80, 0.56, 0.32), 0.45), "bark": ((0.45, 0.36, 0.22), 0.3),
        "bone": ((1.0, 0.95, 0.80), 0.5), "ice": ((1.0, 1.0, 1.0), 0.6), "paper": ((1, 0.97, 0.88), 0.35), "cloth": ((0.9, 0.7, 0.6), 0.22), "mushroom": ((1, 0.8, 0.6), 0.2)}
DIRS = []
for i in range(28):       # cosine-weighted directions over a hemisphere
    r = math.sqrt((i + 0.5) / 28); a = i * 2.399963
    DIRS.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - r * r))))


def sculta(name):
    """Run one source through Sculta and import it: {look: [(part, material name, colour, verts, faces)]}."""
    src = "".join(open(os.path.join(SRC, f), encoding="utf8").read() + "\n" for f in ("_lib.sculta", name + ".sculta"))
    a, b = os.path.join(TMP, name + ".sculta"), os.path.join(TMP, name + ".glb")
    open(a, "w", encoding="utf8").write(src)
    r = subprocess.run("sculta eval --scene --out \"%s\" \"%s\"" % (b, a), shell=True, capture_output=True, text=True, encoding="utf8", errors="replace")
    if r.returncode or not os.path.exists(b):
        lib = open(os.path.join(SRC, "_lib.sculta"), encoding="utf8").read().count("\n") + 1
        raise SystemExit("SCULTA %s (subtract %d lines of _lib): %s%s" % (name, lib, r.stdout[-600:], r.stderr[-600:]))
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.import_scene.gltf(filepath=b)
    bpy.context.view_layer.update()
    looks = {}
    for o in bpy.context.scene.objects:
        if o.type != "MESH":
            continue
        head, part = o.name.split("_", 1)
        me, mat = o.data, o.data.materials[0]
        col = mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value[:3]
        bm = bmesh.new(); bm.from_mesh(me); bm.transform(o.matrix_world)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
        bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
        bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1.2), verts=bm.verts, edges=bm.edges)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mname = mat.name.split(".")[0]
        if mname.endswith("_W"):          # a wrap: lay its turns on the slant
            for v in bm.verts:
                v.co.z += v.co.y * 0.32
        slice_up(bm)
        looks.setdefault(head, []).append((part, mname, col, bm))
    return looks


SOFT = {"bone", "mushroom", "cloth", "bark", "moss", "ice", "wax", "fur"}      # round things: no facets


def slice_up(bm):
    """Cut large flat faces across every 6 cm or so, so there are points for the paint to vary on."""
    if not bm.faces or max(f.calc_area() for f in bm.faces) < 0.0034:
        return
    for ax in (2, 1, 0):
        lo, hi = min(v.co[ax] for v in bm.verts), max(v.co[ax] for v in bm.verts)
        n = int((hi - lo) / 0.095)
        no = Vector((0, 0, 0)); no[ax] = 1
        for i in range(1, n + 1):
            co = Vector((0, 0, 0)); co[ax] = lo + (hi - lo) * i / (n + 1)
            big = [f for f in bm.faces if f.calc_area() > 0.0034 and min(v.co[ax] for v in f.verts) < co[ax] - 0.012 and max(v.co[ax] for v in f.verts) > co[ax] + 0.012]
            if big:
                geom = big + list({e for f in big for e in f.edges}) + list({v for f in big for v in f.verts})
                bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no, dist=1e-5)
    bm.verts.index_update()


def tone(c, k):
    return (c[0] * k, c[1] * k, c[2] * k)


def lerp(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def paint(parts, seed=0, floor=None, tintable=False):
    """Triangles by final material: {material: [positions, normals, colours (linear), trim flags]}, painted."""
    big = bmesh.new(); tris = []
    vv, ff = [], []
    for part, mname, col, bm in parts:
        base = len(vv)
        bm.verts.index_update()
        vv += [v.co.copy() for v in bm.verts]
        ff += [[base + v.index for v in f.verts] for f in bm.faces]
    size = max((max(v[i] for v in vv) - min(v[i] for v in vv)) for i in range(3))
    tree = BVHTree.FromPolygons(vv, ff)
    reach = min(0.16, size * 0.22)
    out = {}
    for pi, (part, mname, col, bm) in enumerate(parts):
        glow = mname.startswith("glow")
        surf = mname if glow else mname.split("_")[0]
        flags = mname.split("_")[1:]
        is_trim = "T" in flags
        fin = surf if glow else MERGE.get(surf, surf)
        if is_trim and tintable:
            fin = "tint"
        rows = out.setdefault(fin, [])
        bm.normal_update()
        off = Vector((pi * 3.1 + seed, pi * 1.7, seed * 0.7))
        cosmax = 0.17 if surf in SOFT else 0.75
        rad = max((Vector((v.co.x, v.co.y)).length for v in bm.verts), default=1)
        phase = pi * 1.9 + seed
        # occlusion per vertex and normal cluster: once per vertex is enough at this size
        occ = {}; inside = set()
        for v in bm.verts:
            n = v.normal
            up = Vector((0, 0, 1)) if abs(n.z) < 0.95 else Vector((1, 0, 0))
            tx = n.cross(up).normalized(); ty = n.cross(tx)
            o = v.co + n * 0.0035; hit = 0.0; shut = 0
            for d in DIRS:
                h = tree.ray_cast(o, tx * d.x + ty * d.y + n * d.z, reach)
                if h[0] is not None:
                    hit += 1 - 0.7 * h[3] / reach
                    shut += h[1].dot(tx * d.x + ty * d.y + n * d.z) > 0 or h[3] < 0.004        # it came out through a back face: this point is inside something
            occ[v.index] = min(1.0, hit / len(DIRS) * 1.25)
            if shut >= len(DIRS) - 2:
                inside.add(v)
        wide = {f: f.calc_area() / max(max(e.calc_length() for e in f.edges), 1e-6) for f in bm.faces}
        for f in bm.faces:
            if all(v in inside for v in f.verts) and buried(tree, f):
                continue                                              # nobody will ever see it
            a = f.calc_area(); longest = max(e.calc_length() for e in f.edges); width = a / max(longest, 1e-6)
            convex = [e.calc_face_angle_signed(0.0) for e in f.edges if len(e.link_faces) == 2]
            chamfer = width < 0.0145 and sum(1 for x in convex if x > 0.25) >= 1 and any(wide.get(g, 0) > width * 2 for e in f.edges for g in e.link_faces if g is not f and e.calc_length() > longest * 0.4)
            honed = "blade" in flags and abs(f.normal.x) < 0.985 and width >= 0.008
            corner = []
            for lp in f.loops:
                v = lp.vert
                # normal: faces round the vertex that lie within 40 degrees, weighted by area
                nn = Vector()
                for g in v.link_faces:
                    if g.normal.dot(f.normal) > cosmax:
                        nn += g.normal * g.calc_area()
                nn = nn.normalized() if nn.length > 0 else f.normal
                if glow:
                    c = tone(col, 0.62 - 0.3 * occ[v.index])
                else:
                    p = v.co * 5.5 + off
                    n1 = noise.noise(p); n2 = noise.noise(p * 2.3 + Vector((5, 1, 3)))
                    c = tone(col, 1.0 + 0.40 * n1 + 0.12 * n2)
                    h = noise.noise(p * 0.8 + Vector((9, 9, 2)))      # the hue wanders: warm one way, cool the other
                    c = (c[0] * (1 + 0.10 * h), c[1] * (1 + 0.02 * h), c[2] * (1 - 0.12 * h))
                    if surf == "iron":                                # forged metal: the light runs over it in bands
                        c = tone(c, 0.84 + 0.20 * math.sin(v.co.z * 21 + v.co.y * 15 + phase) + 0.08 * math.sin(v.co.z * 47 - v.co.y * 30))
                    if "W" in flags:                                  # the edge of each turn catches the light, the seam is dirty
                        c = tone(c, 0.42 + 0.78 * min(1.0, max(0.0, (Vector((v.co.x, v.co.y)).length / rad - 0.86) / 0.13)))
                    w, s = WORN.get(MERGE.get(surf, surf), ((1, 1, 1), 0.25))
                    if max(col) < 0.2:                                # a dark thing wears to its own lighter shade, not to white
                        w = tuple(min(1.0, x * 3.2 + 0.035) for x in col)
                    elif surf in ("brass", "gold", "copper"):
                        w = tuple(min(1.0, x * 1.7 + 0.12) for x in col)
                    if chamfer:
                        c = lerp(c, w, s * (0.75 + 0.5 * n2))
                    elif honed:
                        c = lerp(c, w, 0.42 + 0.3 * n2)
                    else:
                        c = tone(c, 0.93)
                    k = occ[v.index]
                    c = (c[0] * (1 - 0.72 * k), c[1] * (1 - 0.68 * k), c[2] * (1 - 0.56 * k))
                    sky = 0.90 + 0.14 * (nn.z * 0.5 + 0.5)
                    c = tone(c, sky)
                    if floor is not None:
                        c = tone(c, 0.72 + 0.28 * min(1.0, max(0.0, (v.co.z - floor) / 0.14)))
                    if fin == "tint":         # white paint, the shop gives the hue: keep only the light and shade
                        l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; l = min(1.0, l / 0.46); c = (l, l, l)
                corner.append((v.co, nn, tuple(min(1.0, max(0.0, x)) for x in c), is_trim))
            for i in range(1, len(corner) - 1) if len(corner) <= 4 else ():
                rows += [corner[0], corner[i], corner[i + 1]]
            if len(corner) > 4:
                for t in tri_fan(f):
                    rows += [corner[i] for i in t]
    return {k: r for k, r in out.items() if r}


def buried(tree, f):
    """Is the middle of this face inside another part?"""
    o = f.calc_center_median() + f.normal * 0.0005
    for d in (f.normal, (f.normal + f.verts[0].normal * 0.7).normalized(), (f.normal * 0.6 + Vector((0.5, 0.3, 0.6))).normalized()):
        h = tree.ray_cast(o, d)
        if h[0] is None or h[1].dot(d) <= 0:
            return False
    return True


def tri_fan(f):
    from mathutils.geometry import tessellate_polygon
    co = [lp.vert.co for lp in f.loops]
    out = []
    for t in tessellate_polygon([co]):
        n = (co[t[1]] - co[t[0]]).cross(co[t[2]] - co[t[0]])
        if n.length < 1e-12:
            continue
        out.append(t if n.dot(f.normal) > 0 else (t[0], t[2], t[1]))
    return out


# ---------------------------------------------------------------- a small GLB writer: float positions (surfaces project from them), byte normals and UVs, 16-bit colours
class Glb:
    def __init__(self):
        self.bin = bytearray(); self.j = dict(asset=dict(version="2.0", generator="aotd gear.py"), extensionsUsed=["KHR_mesh_quantization"], extensionsRequired=["KHR_mesh_quantization"],
                                              scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[])
        self.mats = {}; self.tris = {}

    def view(self, data, target, stride=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        v = dict(buffer=0, byteOffset=len(self.bin), byteLength=len(data), target=target)
        if stride:
            v["byteStride"] = stride
        self.bin += data; self.j["bufferViews"].append(v)
        return len(self.j["bufferViews"]) - 1

    def acc(self, view, off, ctype, n, typ, norm=False, lo=None, hi=None):
        a = dict(bufferView=view, byteOffset=off, componentType=ctype, count=n, type=typ)
        if norm:
            a["normalized"] = True
        if lo is not None:
            a["min"], a["max"] = lo, hi
        self.j["accessors"].append(a)
        return len(self.j["accessors"]) - 1

    def mat(self, k):
        if k not in self.mats:
            r, m, e = PBR[k]
            d = dict(name=k if k.startswith("glow") or k == "tint" else NAME.get(k, "srfw_" + k), pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], metallicFactor=m, roughnessFactor=r))
            if e:
                d["emissiveFactor"] = list(e)
            self.mats[k] = len(self.j["materials"]); self.j["materials"].append(d)
        return self.mats[k]

    def add(self, name, groups, slot=8):
        prims, total = [], 0
        for k, rows in sorted(groups.items()):
            seen, vert, idx = {}, bytearray(), []
            lo, hi = [9e9] * 3, [-9e9] * 3
            for co, n, c, t in rows:
                p = (co.x, co.z, -co.y)
                q = struct.pack("<3f4b4H4B", *p, *(int(round(127 * x)) for x in (n.x, n.z, -n.y)), 0,
                                *(int(round(65535 * x)) for x in c), 65535, int(round((slot + 0.5) / 16 * 255)), 64 if t else 191, 0, 0)      # v: glTF is flipped, trim = 0.25
                if q not in seen:
                    seen[q] = len(seen); vert += q
                    for i in range(3):
                        lo[i] = min(lo[i], p[i]); hi[i] = max(hi[i], p[i])
                idx.append(seen[q])
            idx = [i for a, b, c in zip(idx[::3], idx[1::3], idx[2::3]) if a != b and b != c and a != c for i in (a, b, c)]
            total += len(idx) // 3
            v = self.view(bytes(vert), 34962, 28); n = len(seen)
            f3 = [struct.unpack("<f", struct.pack("<f", x))[0] for x in lo], [struct.unpack("<f", struct.pack("<f", x))[0] for x in hi]
            at = dict(POSITION=self.acc(v, 0, 5126, n, "VEC3", lo=f3[0], hi=f3[1]), NORMAL=self.acc(v, 12, 5120, n, "VEC3", True), COLOR_0=self.acc(v, 16, 5123, n, "VEC4", True), TEXCOORD_0=self.acc(v, 24, 5121, n, "VEC2", True))
            iv = self.view(struct.pack("<%dH" % len(idx), *idx), 34963)
            prims.append(dict(attributes=at, indices=self.acc(iv, 0, 5123, len(idx), "SCALAR"), material=self.mat(k), mode=4))
        self.j["meshes"].append(dict(name=name, primitives=prims))
        self.j["nodes"].append(dict(name=name, mesh=len(self.j["meshes"]) - 1)); self.j["scenes"][0]["nodes"].append(len(self.j["nodes"]) - 1)
        self.tris[name] = (total, len(prims))

    def save(self, path):
        while len(self.bin) % 4:
            self.bin.append(0)
        self.j["buffers"] = [dict(byteLength=len(self.bin))]
        js = json.dumps(self.j, separators=(",", ":")).encode(); js += b" " * (-len(js) % 4)
        with open(path, "wb") as f:
            f.write(struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(js) + 8 + len(self.bin)))
            f.write(struct.pack("<I4s", len(js), b"JSON") + js + struct.pack("<I4s", len(self.bin), b"BIN\0") + self.bin)
        return os.path.getsize(path)


def main():
    kit = Glb()
    for w in WEAPONS:
        if not os.path.exists(os.path.join(SRC, w + ".sculta")) or (ONLY and w not in ONLY):
            continue
        looks = sculta(w)
        for i in sorted(looks):
            k = int(i[1:]); name = "gear_" + w + ("" if k == 1 else "_%d" % k)
            groups = paint(looks[i], seed=k * 7 + len(w))
            kit.add(name, groups)
            t, m = kit.tris[name]
            print("GEAR %-22s %5d tris %d materials%s" % (name, t, m, "  ONE MATERIAL: chars.js needs two" if m < 2 else ""))
    print("KIT %d looks, %d tris, %.0f KB" % (len(kit.tris), sum(t for t, _ in kit.tris.values()), kit.save(os.path.join(OUT, "char_gear.glb")) / 1024))


main()
