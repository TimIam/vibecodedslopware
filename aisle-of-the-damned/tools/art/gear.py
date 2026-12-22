"""Weapons and worn gear for Aisle of the Damned: char_gear.glb and every shop_gear_*.glb.

  node <slot queue> "C:/Program Files/Blender Foundation/Blender 5.1/blender.exe" --background --factory-startup \
       --python tools/art/gear.py  [-- --only sword,mace,shop]  [--out <dir>]

The shapes are Sculta sources, tools/art/sculta/gear/<type>.sculta (with _lib.sculta in front): part names are
l<look>_<part>, material names are <surface>_<paint> (see _lib). This script runs Sculta, then does the painting:
every part is cleaned, its colour is moved about by noise, hollows are darkened (baked occlusion, leaning cool),
chamfers and worn corners are lightened, and the lot is written as small GLBs by the writer at the bottom.

  char_gear.glb    gear_<type> (look 1); char_gear_2.glb .. _5.glb: gear_<type>_2 .. _5, one look for each item tier (items.js tierOf). In the
                   hold frame: the fist is the origin, +Z up the blade, -Y forward. UV0 carries the gear slot and "is trim"
                   the way charlib.py does it, so chars.js colours the trim by rarity.
  shop_gear_*.glb  the same weapons on a stand, plus armour and jewels: material "tint" takes the rarity colour.
"""
import bpy, bmesh, json, math, os, re, shutil, struct, subprocess, sys, tempfile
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

# How big each type is made, from the fist out: chunkier than life, so it reads at 110 pixels of hero.
SCALE = {"sword": 1.2, "dagger": 1.45, "mace": 1.1, "wand": 1.25, "relic": 1.5, "tome": 1.3, "thrown": 1.25, "lute": 1.12, "drum": 1.1, "horn": 1.15, "shield": 1.04, "bow": 1.1}
# ... and in the hand its business end is bolder still: from this height up, so much wider, so much longer (the grip stays a grip)
GROW = {"sword": (0.075, 1.32, 1.08), "mace": (0.36, 1.32, 1.22), "dagger": (0.07, 1.62, 1.42), "wand": (0.22, 1.42, 1.32), "great_weapon": (0.36, 1.26, 1.12), "staff": (0.42, 1.36, 1.18)}
FAT = {"bow": 0.011, "lute": 0.003}           # thin things, thickened all round

# surface -> the material it ends up in. Metals share one material (the hue is in the paint): fewer draw calls.
MERGE = {"brass": "iron", "copper": "iron", "gold": "iron", "rust": "iron"}
PBR = {  # roughness, metalness, emission
    "iron": (0.36, 0.5, None), "leather": (0.7, 0, None), "timber": (0.68, 0, None), "bark": (0.9, 0, None), "moss": (0.95, 0, None),
    "bone": (0.6, 0, None), "cloth": (0.85, 0, None), "paper": (0.85, 0, None), "mushroom": (0.5, 0, None), "ice": (0.2, 0, None),
    "crystal": (0.15, 0, None), "paint": (0.45, 0.05, None), "rubber": (0.8, 0, None), "fur": (0.95, 0, None), "wax": (0.5, 0, None), "stone": (0.85, 0, None), "scales": (0.45, 0.4, None), "tint": (0.34, 0.45, None),
    "glow_r": (0.6, 0, (1.0, 0.26, 0.03)), "glow_b": (0.4, 0, (0.12, 0.50, 0.95)), "glow": (0.5, 0, (0.22, 0.85, 0.22)), "glow_w": (0.5, 0, (1.0, 0.80, 0.40)),
}
# how much finer than life the pattern is on a shelf piece
FINE = {"iron": 3.0, "scales": 3.4}
PLAIN = {"leather", "cloth"}           # the shared tiles of these are far too coarse on a boot: their grain and folds are shape and paint here
NAME = {"paint": "srfw_paint_worn", "mushroom": "srfw_mushroom_cap", "stone": "srfw_stone_smooth"}
# what a worn edge of a surface looks like: how far it goes to this colour (linear) and how bright
WORN = {"paint": ((0.90, 0.88, 0.84), 0.4), "rubber": ((0.4, 0.4, 0.42), 0.4), "iron": ((0.80, 0.84, 0.90), 0.55), "leather": ((0.62, 0.42, 0.25), 0.42), "timber": ((0.80, 0.56, 0.32), 0.45), "bark": ((0.45, 0.36, 0.22), 0.3),
        "bone": ((1.0, 0.95, 0.80), 0.5), "ice": ((1.0, 1.0, 1.0), 0.6), "paper": ((1, 0.97, 0.88), 0.35), "cloth": ((0.9, 0.7, 0.6), 0.22), "mushroom": ((1, 0.8, 0.6), 0.2)}
DIRS = []
for i in range(22):       # cosine-weighted directions over a hemisphere
    r = math.sqrt((i + 0.5) / 22); a = i * 2.399963
    DIRS.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - r * r))))


FACETED = re.compile(r"^l\d+_\w+ = (?:\w+\()*?(?:ice|frost|cold)\(")


TURNED = re.compile(r"^(l\d+_\w+) = .*\b(?:collar|ring|cord|disc|pip|post|round|rib|revolve)\(", re.M)
REGULAR = set()                                # parts of the file at hand that are turned or swept: they keep their own even sides


def rounder(src):
    """More points on every turned shape, except ice and crystal, which keep their facets."""
    out = []
    for line in src.split("\n"):
        if not FACETED.match(line):
            line = re.sub(r"segs=(\d+)", lambda m: "segs=%d" % (int(m[1]) if int(m[1]) < 5 else 12 if int(m[1]) < 12 else 16), line)
            line = re.sub(r"(cone\([^()]*,)([5-9])\)", r"\g<1>10)", line)
        out.append(line)
    return "\n".join(out)


def sculta(name):
    """Run one source through Sculta and import it: {look: [(part, material name, colour, verts, faces)]}."""
    src = "".join(open(os.path.join(SRC, f), encoding="utf8").read() + "\n" for f in ("_lib.sculta", name + ".sculta"))
    a, b = os.path.join(TMP, name + ".sculta"), os.path.join(TMP, name + ".glb")
    REGULAR.clear(); REGULAR.update(TURNED.findall(src) if name not in ("neck", "ring", "trinket") else ())      # one jewel has triangles enough to be made finer instead
    open(a, "w", encoding="utf8").write(rounder(src))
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
        k = SCALE.get(name, 1.0)
        bm.transform(Matrix.Scale(k, 4))
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
        bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
        if o.name.split(".")[0] not in REGULAR:          # (the flat side of a ring would close into a lid)
            bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1.2), verts=bm.verts, edges=bm.edges)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mname = mat.name.split(".")[0]
        if mname.endswith("_W"):          # a wrap: lay its turns on the slant
            for v in bm.verts:
                v.co.z += v.co.y * 0.32
        bm = refine(o.name.split(".")[0], mname, bm, len(looks) * 7 + len(looks.get(head, [])))
        looks.setdefault(head, []).append((part, mname, col, bm))
    return looks


SOFT = {"bone", "mushroom", "cloth", "bark", "moss", "wax", "fur", "leather", "rubber", "stone"}      # soft and grown things: no hard edge anywhere
SHARP = {"ice", "glow_b"}                     # crystal and ice: facets, as they are
# folds and grain in the shape: how deep (m), and how often per metre along x, y, z
FOLDS = {"cloth": (0.0042, 26, 26, 5), "leather": (0.0020, 16, 16, 30), "bone": (0.0024, 13, 13, 8), "bark": (0.0045, 60, 60, 9), "moss": (0.0060, 45, 45, 45), "mushroom": (0.0022, 15, 15, 15), "stone": (0.0030, 18, 18, 18)}


def tri_count(bm):
    return sum(len(f.verts) - 2 for f in bm.faces)


def modified(bm, *mods):
    """bm through some modifiers: [(type, {setting: value})]."""
    me = bpy.data.meshes.new("t"); bm.to_mesh(me)
    o = bpy.data.objects.new("t", me); bpy.context.scene.collection.objects.link(o)
    for t, kw in mods:
        m = o.modifiers.new(t, t)
        for k, v in kw.items():
            setattr(m, k, v)
    got = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    nb = bmesh.new(); nb.from_mesh(got)
    bpy.data.objects.remove(o, do_unlink=True); bpy.data.meshes.remove(me)
    return nb


def refine(name, mname, bm, seed):
    """Low-poly in, smooth out: shallow angles become curves, real edges stay (and get a bevel), soft things lose their corners and gain folds."""
    glow = mname.startswith("glow"); surf = mname if glow else mname.split("_")[0]
    if surf in SHARP or not bm.faces:
        return bm
    if name in REGULAR and 40 <= tri_count(bm) / len(islands(bm)) <= 300:
        for one in islands(bm) if tri_count(bm) < 200 else ():         # a long haft needs points along it, or its buried ends darken all of it
            d = [max(v.co[i] for v in one) - min(v.co[i] for v in one) for i in range(3)]; ax = d.index(max(d))
            if d[ax] > 0.12 and d[ax] > 3 * sorted(d)[1]:
                lo = min(v.co[ax] for v in one); no = Vector((0, 0, 0)); no[ax] = 1
                for t in (0.025 / d[ax], 0.5, 1 - 0.025 / d[ax]):
                    co = Vector((0, 0, 0)); co[ax] = lo + d[ax] * t
                    fs = [f for f in bm.faces if any(v.co[ax] < co[ax] - 0.012 for v in f.verts) and any(v.co[ax] > co[ax] + 0.012 for v in f.verts)]
                    if fs:
                        bmesh.ops.bisect_plane(bm, geom=fs + list({e for f in fs for e in f.edges}) + list({v for f in fs for v in f.verts}), plane_co=co, plane_no=no, dist=1e-5)
                break
        bm.verts.layers.int.new("own")                                # thin rings, collars and cords: thinning one makes it crooked, so it stays as it was turned
        return bm
    dim = sorted(max(v.co[i] for v in bm.verts) - min(v.co[i] for v in bm.verts) for i in range(3))
    soft = surf in SOFT or glow
    bits = islands(bm); one = sorted(max(v.co[i] for v in bits[0]) - min(v.co[i] for v in bits[0]) for i in range(3))
    if len(bm.faces) <= 8 * len(bits) and one[1] < (0.012 if soft else 0.05):             # small slabs, rows of print, pins: nothing to gain
        return bm
    bad = [f for f in bm.faces if len(f.verts) > 4]                    # big flat outlines: triangles, so a hollow outline cannot fold over itself
    if bad:
        bmesh.ops.triangulate(bm, faces=bad)
    cr = bm.edges.layers.float.get("crease_edge") or bm.edges.layers.float.new("crease_edge")
    for e in bm.edges:
        a = e.calc_face_angle(3.0) if len(e.link_faces) == 2 else 3.0
        e[cr] = 0.0 if a < math.radians(52) else (0.42 if a < math.radians(100) else 0.6) if soft else 1.0
    n = tri_count(bm); level = 2 if n < 500 else 1
    out = modified(bm, ("SUBSURF", dict(levels=level, render_levels=level, quality=3)))
    if not soft and dim[0] > 0.016:                                    # the sharp edges that are left: a narrow round bevel
        out2 = modified(out, ("BEVEL", dict(width=min(0.0045, dim[0] * 0.09), segments=2, limit_method="ANGLE", angle_limit=math.radians(48), use_clamp_overlap=True)))
        box = lambda b: [max(v.co[i] for v in b.verts) - min(v.co[i] for v in b.verts) for i in range(3)]
        if all(abs(x - y) < 0.004 for x, y in zip(box(out), box(out2))):
            out.free(); out = out2
    fold = FOLDS.get(surf)
    if fold and dim[1] > 0.045 and "W" not in mname.split("_")[1:]:
        out.normal_update()
        deep = min(fold[0], dim[0] * 0.10); off = Vector((seed * 1.3, seed * 0.7, seed * 2.1))
        shift = [v.normal * (deep * 1.7 * noise.noise(Vector((v.co.x * fold[1], v.co.y * fold[2], v.co.z * fold[3])) + off)) for v in out.verts]
        for v, d in zip(out.verts, shift):
            v.co += d
    bmesh.ops.dissolve_degenerate(out, dist=2e-5, edges=out.edges)
    bmesh.ops.dissolve_limit(out, angle_limit=math.radians(0.6), verts=out.verts, edges=out.edges)
    bm.free()
    return out


def uncover(parts, floor=None):
    """The parts without what is hidden inside other parts, so the triangle budget goes to what shows. One row of hidden faces stays, so no gap opens."""
    vv, ff = [], []
    for p in parts:
        if p[0] == "stand_form":                     # the icons are taken without the block a belt sits on: what it covers must stay whole
            continue
        base = len(vv); p[3].verts.index_update()
        vv += [v.co.copy() for v in p[3].verts]; ff += [[base + v.index for v in f.verts] for f in p[3].faces]
    tree = BVHTree.FromPolygons(vv, ff); out = []
    for part, mname, col, bm in parts:
        bm = bm.copy(); bm.normal_update(); bm.faces.index_update()
        under = lambda f: floor is not None and f.normal.z < -0.6 and f.calc_center_median().z < floor + 0.02      # what lies on the shelf
        hid = {f.index for f in bm.faces if under(f) or buried(tree, f)}
        gone = [f for f in bm.faces if f.index in hid and all(g.index in hid for v in f.verts for g in v.link_faces)]
        if len(gone) == len(bm.faces):
            continue
        if gone:
            bmesh.ops.delete(bm, geom=gone, context="FACES")
        out.append((part, mname, col, bm))
    return out


def islands(bm):
    """The separate pieces of a part (four rivets are one part, four pieces): lists of vertices."""
    left = set(bm.verts); out = []
    while left:
        go = [left.pop()]; one = []
        while go:
            v = go.pop(); one.append(v)
            for e in v.link_edges:
                w = e.other_vert(v)
                if w in left:
                    left.discard(w); go.append(w)
        out.append(one)
    return out


def thin(bm, tris):
    n = tri_count(bm)
    if n <= tris * 1.03:
        return bm.copy()
    tmp = bm.copy(); bmesh.ops.triangulate(tmp, faces=tmp.faces)
    nb = modified(tmp, ("DECIMATE", dict(ratio=tris / n))); tmp.free()
    return nb


def lighten(parts, budget):
    """Bring a look down to its triangle budget. Rivets and other small pieces keep a few each; all the rest is thinned as one mesh, so
    the triangles go where the shape would suffer most: to round edges, not to flat sides."""
    span = lambda vs: sorted(max(v.co[i] for v in vs) - min(v.co[i] for v in vs) for i in range(3))
    kept, rest, used, own, finer = {}, [], 0, [], {}
    for k, (part, mname, col, bm) in enumerate(parts):
        bits = islands(bm); d = span(bits[0]); t = tri_count(bm)
        if bm.verts.layers.int.get("own") and d[2] >= 0.024:
            kept[k] = bm.copy(); used += t; own.append(k); continue
        each = (12 if d[2] < 0.012 else 26 if d[2] < 0.024 else 44) * (2 if len(bits) <= 2 else 1)
        if d[2] < 0.042 or t <= 14 * len(bits):
            kept[k] = thin(bm, each * len(bits)) if d[2] < 0.042 else bm.copy(); used += tri_count(kept[k])
        else:
            rest.append(k)
    own.sort(key=lambda k: tri_count(kept[k]) / len(islands(kept[k])))
    while own and used > budget * 0.56:                      # no room for them all as they are: the densest join the rest
        k = own.pop(); used -= tri_count(kept.pop(k)); rest.append(k); finer[k] = modified(parts[k][3], ("SUBSURF", dict(levels=1, render_levels=1, quality=3)))
    rest.sort()
    if used > budget * 0.56:                                # too many rivets: they make do with less
        f = budget * 0.5 / used
        for k in kept:
            t = tri_count(kept[k])
            if k not in own and t > 14 * len(islands(kept[k])):
                kept[k] = thin(kept[k], t * f)
        used = sum(tri_count(b) for b in kept.values())
    if rest:
        whole = bmesh.new(); me = bpy.data.meshes.new("w"); me.materials.clear()
        for k in rest:
            tmp = finer.get(k, parts[k][3]).copy(); bmesh.ops.triangulate(tmp, faces=tmp.faces)
            for f in tmp.faces:
                f.material_index = k
            tmp.to_mesh(me); whole.from_mesh(me); tmp.free()
        for _ in range(len(parts)):
            me.materials.append(None)
        have = len(whole.faces); want = max(200, budget - used)
        if want < have:
            whole.to_mesh(me)                                # the material number is the part's: it needs that many slots
            o = bpy.data.objects.new("w", me); bpy.context.scene.collection.objects.link(o)
            m = o.modifiers.new("d", "DECIMATE"); m.ratio = want / have
            whole.free(); whole = bmesh.new(); whole.from_mesh(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh())
            bpy.data.objects.remove(o, do_unlink=True)
        for k in rest:
            nb = whole.copy()
            bmesh.ops.delete(nb, geom=[f for f in nb.faces if f.material_index != k], context="FACES")
            kept[k] = nb
        whole.free(); bpy.data.meshes.remove(me)
    out = []
    for k, (part, mname, col, bm) in enumerate(parts):
        nb = kept[k]
        if nb.faces:
            if not parts[k][3].verts.layers.int.get("own"):
                bmesh.ops.dissolve_limit(nb, angle_limit=math.radians(0.8), verts=nb.verts, edges=nb.edges)
            out.append((part, mname, col, nb))
    return out


def grow(w, parts):
    """The hand's version: the business end larger than life."""
    g, fat = GROW.get(w), FAT.get(w)
    if not g and not fat:
        return parts
    out = []; k0 = SCALE.get(w, 1.0)
    for part, mname, col, bm in parts:
        bm = bm.copy(); bm.normal_update()
        if fat:
            for v, d in [(v, v.normal * fat) for v in bm.verts]:
                v.co += d
        if g:
            z0, wide, long = g[0] * k0, g[1], g[2]
            for v in bm.verts:
                if v.co.z > z0:
                    t = min(1.0, (v.co.z - z0) / 0.05); k = 1 + (wide - 1) * t * t * (3 - 2 * t)
                    v.co.x *= k; v.co.y *= k; v.co.z = z0 + (v.co.z - z0) * long
        out.append((part, mname, col, bm))
    return out


def limit(groups, most=5):
    """At most five materials a look: a look over it gives its smallest groups to the nearest surface."""
    for a, b in (("glow_w", "glow_r"), ("moss", "bark"), ("moss", "mushroom"), ("bark", "timber"), ("rubber", "iron"), ("paint", "leather"), ("paper", "cloth"), ("paper", "bone"), ("cloth", "leather"), ("paper", "mushroom"), ("timber", "leather"), ("stone", "bone"), ("wax", "bone"), ("bark", "leather"), ("bone", "paper"), ("cloth", "timber"), ("paint", "iron"), ("ice", "iron")):
        if len(groups) <= most:
            break
        if a in groups and b in groups:
            groups[b] += groups.pop(a)
    return groups


def slice_up(bm):
    """Cut large flat faces across every 6 cm or so, so there are points for the paint to vary on."""
    if not bm.faces:
        return
    side = sorted(max(v.co[i] for v in bm.verts) - min(v.co[i] for v in bm.verts) for i in range(3))[1]      # a big shield needs no finer cuts than a small knife has
    step = max(0.13, side / 3.5); least = max(0.0068, (step * 0.62) ** 2)
    if max(f.calc_area() for f in bm.faces) < least:
        return
    for ax in (2, 1, 0):
        lo, hi = min(v.co[ax] for v in bm.verts), max(v.co[ax] for v in bm.verts)
        n = int((hi - lo) / step)
        no = Vector((0, 0, 0)); no[ax] = 1
        for i in range(1, n + 1):
            co = Vector((0, 0, 0)); co[ax] = lo + (hi - lo) * i / (n + 1)
            big = [f for f in bm.faces if f.calc_area() > least and min(v.co[ax] for v in f.verts) < co[ax] - 0.012 and max(v.co[ax] for v in f.verts) > co[ax] + 0.012]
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
    out = {}; formed = any(p[0] == "stand_form" for p in parts)
    for pi, (part, mname, col, bm) in enumerate(parts):
        glow = mname.startswith("glow")
        surf = mname if glow else mname.split("_")[0]
        flags = mname.split("_")[1:]
        is_trim = "T" in flags
        fin = surf if glow else MERGE.get(surf, surf)
        if is_trim and tintable:
            fin = "tint"
        rows = out.setdefault("stand:" + fin if part.startswith("stand_") else fin, [])
        bm.normal_update()
        off = Vector((pi * 3.1 + seed, pi * 1.7, seed * 0.7))
        cosmax = 0.17 if surf in SOFT or glow else 0.94 if surf in SHARP else 0.5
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
        ridge = {}
        for v in bm.verts:                      # how much the shape bends outward here: 0 flat or hollow, 1 a real edge
            s = m = 0.0
            for e in v.link_edges:
                if len(e.link_faces) == 2:
                    a = e.calc_face_angle_signed(0.0); s += max(0.0, a); m = max(m, a)
            ridge[v.index] = min(1.0, max(0.0, (m - 0.35) / 0.75)) if surf not in SOFT else min(1.0, max(0.0, (s / max(len(v.link_edges), 1) - 0.12) / 0.5)) * 0.6
        for f in bm.faces:
            if all(v in inside for v in f.verts) and not (formed and part != "stand_form") and buried(tree, f):
                continue                                              # nobody will ever see it
            honed = "blade" in flags and abs(f.normal.x if not tintable else f.normal.y) < 0.985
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
                    if surf in ("cloth", "leather"):                  # their grain, in the paint: a fine mottle, and dust on the high places
                        c = tone(c, 1.0 + 0.16 * noise.noise(v.co * 75 + off) + 0.10 * noise.noise(v.co * 34 + off))
                    e = ridge[v.index] * (0.8 + 0.5 * n2)
                    if honed:
                        e = max(e, 0.8 + 0.3 * n2)
                    c = lerp(tone(c, 0.94), w, min(1.0, max(0.0, s * e)))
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
    return limit({k: r for k, r in out.items() if r})


def buried(tree, f):
    """Is all of this face inside other parts? The middle and points between it and every corner must be."""
    c = f.calc_center_median()
    return all(within(tree, f, c.lerp(v.co, t) + f.normal * 0.0005) for v in f.verts for t in (0.0, 0.35, 0.7))


def within(tree, f, o):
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

    def mat(self, k, metres=False):
        if k not in self.mats:
            r, m, e = PBR[k]
            d = dict(name=k if k.startswith("glow") or k == "tint" or k in PLAIN else NAME.get(k, "srfw_" + k).replace("srfw_", "srf_" if metres else "srfw_"), pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], metallicFactor=m, roughnessFactor=r))
            if e:
                d["emissiveFactor"] = list(e)
            self.mats[k] = len(self.j["materials"]); self.j["materials"].append(d)
        return self.mats[k]

    def add(self, name, groups, slot=8, metres=False):
        """metres: UV0 is a box projection for srf_* (finer than life, a shelf piece is small); else it is the gear slot and the surfaces are srfw_*."""
        prims, total = [], 0
        for k, rows in sorted(groups.items()):
            seen, vert, idx = {}, bytearray(), []
            lo, hi = [9e9] * 3, [-9e9] * 3
            fine = FINE.get(k, 1.6)
            for j, (co, n, c, t) in enumerate(rows):
                if metres:
                    if j % 3 == 0:
                        g = (rows[j + 1][0] - co).cross(rows[j + 2][0] - co); ax = max(range(3), key=lambda i: abs(g[i]))
                    u, w = (co.y, co.z) if ax == 0 else (co.x, co.z) if ax == 1 else (co.x, co.y)
                    uv = struct.pack("<2h", *(int(round(max(-1, min(1, x * fine)) * 32767)) for x in (u, 0.4 / fine - w)))
                else:
                    uv = struct.pack("<4B", int(round((slot + 0.5) / 16 * 255)), 64 if t else 191, 0, 0)      # v: glTF is flipped, trim = 0.25
                p = (co.x, co.z, -co.y)
                q = struct.pack("<3f4b4H", *p, *(int(round(127 * x)) for x in (n.x, n.z, -n.y)), 0,
                                *(int(round(65535 * x)) for x in c), 65535) + uv
                if q not in seen:
                    seen[q] = len(seen); vert += q
                    for i in range(3):
                        lo[i] = min(lo[i], p[i]); hi[i] = max(hi[i], p[i])
                idx.append(seen[q])
            idx = [i for a, b, c in zip(idx[::3], idx[1::3], idx[2::3]) if a != b and b != c and a != c for i in (a, b, c)]
            total += len(idx) // 3
            v = self.view(bytes(vert), 34962, 28); n = len(seen)
            f3 = [struct.unpack("<f", struct.pack("<f", x))[0] for x in lo], [struct.unpack("<f", struct.pack("<f", x))[0] for x in hi]
            at = dict(POSITION=self.acc(v, 0, 5126, n, "VEC3", lo=f3[0], hi=f3[1]), NORMAL=self.acc(v, 12, 5120, n, "VEC3", True), COLOR_0=self.acc(v, 16, 5123, n, "VEC4", True), TEXCOORD_0=self.acc(v, 24, 5122 if metres else 5121, n, "VEC2", True))
            iv = self.view(struct.pack("<%dH" % len(idx), *idx), 34963)
            prims.append(dict(attributes=at, indices=self.acc(iv, 0, 5123, len(idx), "SCALAR"), material=self.mat(k, metres), mode=4))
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


# ---------------------------------------------------------------- the shop: a piece on its stand, facing the customer (-Y), no taller than half a metre
# weapon type -> size on the shelf, where the haft is cut off (it stands in the block), turn (degrees, after the blade is laid across the view), place, stand
SHELF = {
    "sword": (0.50, None, (0, 0, 0), 1), "mace": (0.50, None, (0, 0, 0), 1), "dagger": (0.72, None, (0, 0, 0), 1), "wand": (0.72, None, (0, 0, 0), 1),
    "great_weapon": (0.46, -0.16, (0, 0, 0), 1), "staff": (0.44, -0.10, (0, 0, 0), 1), "bow": (0.36, None, (0, 0, 0), 1), "thrown": (0.66, None, (0, 0, 0), 0),
    "lute": (0.48, None, (-8, 0, 0), 2), "shield": (0.46, None, (-10, 0, 0), 2), "drum": (0.86, None, (0, 0, 0), 1), "horn": (0.72, None, (0, 0, 0), 4),
    "tome": (0.80, None, (0, 0, 180), 5), "relic": (0.86, None, (0, 0, 0), 3),
}
ACROSS = {"sword", "mace", "dagger", "wand", "great_weapon", "staff", "bow", "horn"}      # seen from the side of the blade
ARMOUR = ["plate", "mail", "leather", "cloth"]        # looks 1-4 of helm, shoulders, chest, hands, waist, legs, boots
WORN_ON = {"helm": 6, "shoulders": 8, "chest": 7, "hands": 10, "waist": 0, "legs": 0, "boots": 0, "neck": 11, "ring": 9, "trinket": 9}


LARGER = {"neck": 1.2, "ring": 1.35, "trinket": 1.3}      # small things, shown larger (cushion and bust with them)


def on_shelf(w, parts):
    """Turn a weapon from the hold frame to the shelf."""
    size, cut, turn, stand = SHELF[w]
    m = Matrix.Scale(size / SCALE.get(w, 1.0), 4)
    if w in ACROSS:
        m = Matrix.Rotation(math.radians(90 if w != "horn" else 62), 4, "Z") @ m
    m = Matrix.Rotation(math.radians(turn[0]), 4, "X") @ Matrix.Rotation(math.radians(turn[2]), 4, "Z") @ m
    out = []
    for part, mname, col, bm in parts:
        bm = bm.copy()
        if cut is not None:
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, cut * SCALE.get(w, 1.0)), plane_no=(0, 0, -1), clear_outer=True, dist=1e-5)
        bm.transform(m)
        if bm.faces:
            out.append((part, mname, col, bm))
    lo = [min(v.co[i] for p in out for v in p[3].verts) for i in range(3)]; hi = [max(v.co[i] for p in out for v in p[3].verts) for i in range(3)]
    base = {0: 0.0, 1: 0.055, 2: 0.03, 3: 0.0, 4: 0.075, 5: 0.0}[stand]
    move = Vector((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, base - lo[2]))
    if w in ACROSS and w not in ("horn", "bow"):      # the haft goes in the middle of the block
        move.x = 0
    if stand == 1:
        move.z -= 0.012
    if stand == 2:
        move.y = -0.012 - lo[1] - (hi[1] - lo[1])
    if stand == 3:
        move = Vector((0, -0.018, 0.418))
    if stand == 5:
        move = Vector((-(lo[0] + hi[0]) / 2, -0.01 - (lo[1] + hi[1]) / 2, 0.172 - lo[2] - (hi[2] - lo[2]) * 0.30))
    if w == "drum":
        move.z = 0.10 - lo[2] - 0.05
    for p in out:
        p[3].transform(Matrix.Translation(move))
    return out, stand


def shelf_glb(name, parts, stand, stands, seed, larger=1.0):
    parts = uncover(parts, 0.0 if not stand else None)
    base = uncover(stands["l%d" % stand], 0.0) if stand else []; share = {9: 760, 11: 820}.get(stand, 440)      # a cushion and a bust show more than what lies on them
    for budget in ([k * (1960 - share) // 100 for k in (100, 92, 84, 75, 65)] if stand else (1950, 1800, 1600, 1400)):          # a shelf piece may weigh 90 KB and have 2,000 triangles, stand and all
        g = Glb()
        every = lighten(parts, budget)
        if stand:
            every += [("stand_" + p, m, c, bm) for p, m, c, bm in lighten(base, share)]
            for p in every:
                if p[0].startswith("stand_") and p[0] != "stand_form":
                    p[3].transform(Matrix.Scale(larger, 4))
        groups = paint(every, seed=seed, tintable=True, floor=0.0)
        g.add(name, limit({k: r for k, r in groups.items() if not k.startswith("stand:")}, 4), metres=True)
        st = {k[6:]: r for k, r in groups.items() if k.startswith("stand:")}
        if st:
            st = limit(st, 2)
            g.add("stand", st, metres=True)
        size = g.save(os.path.join(OUT, name + ".glb")) / 1024
        if size <= 90 and sum(a for a, _ in g.tris.values()) <= 2000:
            break
    t = sum(a for a, _ in g.tris.values()); m = sum(b for _, b in g.tris.values())
    z = max(v.co.z for p in every for v in p[3].verts); x = max(abs(v.co.x) for p in every for v in p[3].verts)
    print("SHOP %-28s %5d tris %d materials %5.1f KB  %.2f tall %.2f wide%s" % (name, t, m, size, z, 2 * x, "  OVER" if size > 90 or t > 2000 or m > 6 else ""))
    return t, size


def main():
    kits = {k: Glb() for k in range(1, 6)}; shop = []
    want = lambda k: not ONLY or k in ONLY
    stands = sculta("stands") if not ONLY or "shop" in ONLY or any(k in WORN_ON for k in ONLY) else None
    shelf = stands is not None
    for w in WEAPONS:
        if not want(w) and not (ONLY and "shop" in ONLY and len(ONLY) == 1):
            continue
        looks = sculta(w)
        for i in sorted(looks):
            k = int(i[1:]); tail = "" if k == 1 else "_%d" % k
            if shelf:
                parts, stand = on_shelf(w, looks[i])
                shop.append(shelf_glb("shop_gear_" + w + tail, parts, stand, stands, k * 7 + len(w)))
            kit = kits[k]; name = "gear_" + w + tail; big = uncover(grow(w, looks[i]))
            for budget in (1350, 1240, 1130, 1010, 890, 770, 660, 560):          # slicing up the length adds some: stay inside 1,500
                parts = lighten(big, budget)
                for p in parts:
                    slice_up(p[3])
                if sum(tri_count(p[3]) for p in parts) <= 1490:
                    break
            kit.add(name, paint(parts, seed=k * 7 + len(w)))
            t, m = kit.tris[name]
            print("GEAR %-22s %5d tris %d materials%s%s" % (name, t, m, "  ONE MATERIAL: chars.js needs two" if m < 2 else "", "  OVER" if t > 1500 else ""))
    for w in WORN_ON if shelf else ():
        if ONLY and w not in ONLY and "shop" not in ONLY:
            continue
        looks = sculta(w); jewel = w in ("neck", "ring", "trinket")
        for i in sorted(looks):
            k = int(i[1:]); tail = "" if k == 1 else "_%d" % k if jewel else "_" + (ARMOUR + ["bundle"])[k - 1]
            if w in LARGER:
                for p in looks[i]:
                    p[3].transform(Matrix.Scale(LARGER[w], 4))
            looks[i] = [("stand_form" if p[0] == "form" else p[0],) + p[1:] for p in looks[i]]      # the form a belt stands on
            name = "shop_gear_bundle" if tail == "_bundle" else "shop_gear_" + w + tail
            shop.append(shelf_glb(name, looks[i], 0 if tail == "_bundle" else WORN_ON[w], stands, k * 5 + len(w), LARGER.get(w, 1.0)))
    if shelf and not ONLY:             # the names the shop used before there was one for every type
        for old, new in (("blade", "sword"), ("jewel", "ring")):
            shutil.copyfile(os.path.join(OUT, "shop_gear_%s.glb" % new), os.path.join(OUT, "shop_gear_%s.glb" % old))
    for k, kit in kits.items():         # one file for each item tier, so only what is worn is loaded
        if kit.tris:
            f = "char_gear%s.glb" % ("" if k == 1 else "_%d" % k)
            print("KIT %s: %d looks, %d tris, %.0f KB" % (f, len(kit.tris), sum(t for t, _ in kit.tris.values()), kit.save(os.path.join(OUT, f)) / 1024))
    if shop:
        print("SHOP TOTAL %d pieces, %.0f tris each, %.0f KB" % (len(shop), sum(t for t, _ in shop) / len(shop), sum(k for _, k in shop)))


main()
