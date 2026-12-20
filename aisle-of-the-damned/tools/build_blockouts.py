"""Rough blockout models for Aisle of the Damned.

Primitives and flat colors only: right scale, origin and silhouette, so the game can be
built against them while the detailed models are made (see docs/MODELS.md).

Run headless:
  blender --background --factory-startup --python aisle-of-the-damned/tools/build_blockouts.py
  (add `-- --sheet` to also render docs/blockout-sheet.png)

FINISHED MODELS ARE KEPT. The finished sets (tools/art/characters.py, monsters.py, environment.py, shop.py) write
their GLBs to the same folder under the same names, so this script used to flatten every finished model back to
a blockout whenever it ran. It now looks at the GLB already on disk and only writes a name that is missing or is
still a blockout (see is_blockout_glb). Options after `--`:
  --only a,b     build just these names
  --out <dir>    write somewhere else (nothing in assets/blockout is looked at or touched)
  --force        overwrite finished models too (then rebuild the finished sets: tools/art/build_all.mjs does both
                 in the right order)
"""
import bpy, json, math, os, struct, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = os.path.abspath(ARGV[ARGV.index("--out") + 1]) if "--out" in ARGV else os.path.join(ROOT, "assets", "blockout")
ONLY = ARGV[ARGV.index("--only") + 1].split(",") if "--only" in ARGV else None
FORCE = "--force" in ARGV
SHEET = "--sheet" in sys.argv
os.makedirs(OUT, exist_ok=True)


def is_blockout_glb(path):
    """True if the GLB at path was written by this script: flat palette materials (all named m_<key>), no painted
    vertex colours, no skin. Every finished set paints vertex colours or names its materials differently."""
    try:
        with open(path, "rb") as f:
            head = f.read(20)
            if len(head) < 20 or head[:4] != b"glTF":
                return False
            j = json.loads(f.read(struct.unpack("<I", head[12:16])[0]).decode("utf-8"))
    except (OSError, ValueError):
        return False
    mats = [m.get("name", "") for m in j.get("materials", [])]
    painted = any("COLOR_0" in p.get("attributes", {}) for m in j.get("meshes", []) for p in m.get("primitives", []))
    return bool(mats) and all(n.startswith("m_") for n in mats) and not painted and not j.get("skins")

# ---------- palette ----------
P = {
    "skin": (0.93, 0.72, 0.56), "skin2": (0.62, 0.42, 0.3), "steel": (0.55, 0.58, 0.62),
    "iron": (0.25, 0.26, 0.28), "wood": (0.5, 0.32, 0.17), "cloth_r": (0.72, 0.16, 0.14),
    "cloth_b": (0.16, 0.28, 0.62), "cloth_g": (0.2, 0.5, 0.25), "cloth_p": (0.42, 0.2, 0.55),
    "apron": (0.9, 0.85, 0.7), "uniform": (0.12, 0.55, 0.52), "visor": (0.95, 0.75, 0.1),
    "slime": (0.35, 0.85, 0.3), "bone": (0.9, 0.87, 0.75), "fur": (0.42, 0.36, 0.33),
    "turnip": (0.85, 0.75, 0.85), "leaf": (0.25, 0.6, 0.2), "mush": (0.8, 0.25, 0.2),
    "stem": (0.92, 0.88, 0.78), "fire": (1.0, 0.45, 0.1), "ice": (0.65, 0.88, 1.0),
    "ghoul": (0.48, 0.55, 0.42), "glow": (0.5, 1.0, 0.8), "gold": (0.95, 0.75, 0.2),
    "stone": (0.4, 0.38, 0.36), "stone2": (0.3, 0.28, 0.27), "glass": (0.7, 0.85, 0.9),
    "white": (0.95, 0.95, 0.95), "black": (0.06, 0.06, 0.07), "paper": (0.78, 0.66, 0.48),
    "red": (0.85, 0.1, 0.1), "plaster": (0.88, 0.82, 0.7), "roof": (0.55, 0.2, 0.15),
    "yellow": (0.98, 0.85, 0.15), "tile": (0.85, 0.85, 0.82), "coat": (0.55, 0.45, 0.3),
    "moss": (0.33, 0.5, 0.2), "rock": (0.52, 0.5, 0.47), "rock_pol": (0.74, 0.72, 0.68),
    "brass": (0.78, 0.6, 0.25), "sack": (0.7, 0.6, 0.4),
    "hollow": (0.62, 0.62, 0.64), "dust": (0.66, 0.6, 0.55), "mud": (0.35, 0.24, 0.15),
    "sod": (0.4, 0.45, 0.2), "water": (0.25, 0.5, 0.75), "vane": (0.7, 0.08, 0.1),
    "corrugated": (0.6, 0.63, 0.66), "shell": (0.85, 0.35, 0.2), "eel": (0.25, 0.32, 0.38),
    "wasp": (0.95, 0.7, 0.1), "feather": (0.15, 0.14, 0.18),
    "bark": (0.36, 0.26, 0.18), "frost_fur": (0.86, 0.88, 0.92), "scale": (0.55, 0.22, 0.15),
}
_mats = {}


def mat(key):
    if key not in _mats:
        m = bpy.data.materials.new("m_" + key)
        c = P[key]
        m.diffuse_color = (*c, 1)
        m.use_nodes = True
        b = m.node_tree.nodes.get("Principled BSDF")
        b.inputs["Base Color"].default_value = (*c, 1)
        b.inputs["Roughness"].default_value = 0.7
        if key in ("glow", "fire", "slime"):
            b.inputs["Emission Color"].default_value = (*c, 1)
            b.inputs["Emission Strength"].default_value = 0.6
        _mats[key] = m
    return _mats[key]


PARTS = []


def _done(o, color, rot=None):
    if rot:
        o.rotation_euler = [math.radians(a) for a in rot]
    o.data.materials.append(mat(color))
    PARTS.append(o)
    return o


def box(size, loc, color, rot=None, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.scale = size
    if bevel:
        m = o.modifiers.new("b", "BEVEL"); m.width = bevel; m.segments = 2
    return _done(o, color, rot)


def cyl(r, h, loc, color, rot=None, verts=12, r2=None):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=h, location=loc)
    return _done(bpy.context.active_object, color, rot)


def ball(r, loc, color, scale=(1, 1, 1), seg=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2 + 2, radius=r, location=loc)
    o = bpy.context.active_object
    o.scale = scale
    return _done(o, color)


def cone(r, h, loc, color, rot=None, verts=10):
    return cyl(r, h, loc, color, rot, verts, r2=0.0)


def slot(i, loc):
    e = bpy.data.objects.new("slot_%02d" % i, None)
    e.location = loc
    e.empty_display_size = 0.08
    bpy.context.scene.collection.objects.link(e)
    PARTS.append(e)


# ---------- humanoid base (1.8 m) ----------

def humanoid(body, legs="iron", head="skin", w=1.0, h=1.0):
    """Feet at z=0. Returns z of the shoulders."""
    s = h
    box((0.16 * w, 0.18, 0.8 * s), (-0.13 * w, 0, 0.4 * s), legs)
    box((0.16 * w, 0.18, 0.8 * s), (0.13 * w, 0, 0.4 * s), legs)
    box((0.5 * w, 0.3, 0.65 * s), (0, 0, 1.12 * s), body, bevel=0.04)
    box((0.13, 0.14, 0.62 * s), (-0.33 * w, 0, 1.12 * s), body)
    box((0.13, 0.14, 0.62 * s), (0.33 * w, 0, 1.12 * s), body)
    ball(0.17, (0, 0, 1.6 * s), head)
    return 1.42 * s


# ---------- the models ----------
M = {}


def model(name):
    def wrap(f):
        M[name] = f
        return f
    return wrap


# heroes
@model("hero_bouncer")
def _():
    humanoid("steel", w=1.35)
    box((0.42, 0.22, 0.12), (0, -0.05, 1.32), "apron")
    box((0.62, 0.05, 0.5), (0, -0.17, 1.0), "apron")
    box((0.08, 0.6, 0.9), (-0.52, -0.1, 1.0), "wood", bevel=0.02)
    cyl(0.06, 0.8, (0.52, -0.2, 0.9), "wood", rot=(20, 0, 0), r2=0.1)


@model("hero_hexer")
def _():
    humanoid("cloth_p", w=0.85, h=1.08)
    box((0.48, 0.32, 0.95), (0, 0, 0.62), "cloth_p")
    cone(0.22, 0.4, (0, 0, 1.88), "cloth_p")
    cyl(0.03, 1.8, (0.42, -0.1, 0.9), "wood")
    box((0.16, 0.08, 0.12), (0.42, -0.14, 1.82), "iron")
    ball(0.06, (0.42, -0.2, 1.86), "glow")


@model("hero_stocker")
def _():
    humanoid("cloth_g")
    box((0.52, 0.06, 0.5), (0, -0.17, 1.15), "coat")
    box((0.5, 0.4, 0.45), (0, 0.32, 1.25), "paper", bevel=0.02)
    box((0.04, 0.3, 0.06), (0.4, -0.12, 0.85), "steel")


@model("hero_mender")
def _():
    humanoid("cloth_r", w=1.2)
    box((0.62, 0.36, 0.3), (0, 0, 0.72), "cloth_r", bevel=0.05)
    box((0.3, 0.14, 0.25), (-0.42, 0, 0.95), "paper", bevel=0.03)
    cyl(0.025, 0.6, (0.42, -0.1, 1.0), "steel")
    ball(0.09, (0.42, -0.1, 1.32), "steel", scale=(1, 1, 0.5))


@model("hero_butcher")
def _():
    humanoid("cloth_r", w=1.3)
    box((0.6, 0.05, 0.7), (0, -0.17, 0.95), "apron")
    cyl(0.03, 1.1, (0.45, -0.1, 1.1), "wood", rot=(25, 0, 0))
    box((0.35, 0.05, 0.3), (0.45, -0.35, 1.6), "steel", rot=(25, 0, 0))


@model("hero_shift_lead")
def _():
    humanoid("steel", legs="steel", w=1.2)
    box((0.55, 0.32, 0.25), (0, 0, 1.38), "uniform")
    box((0.12, 0.02, 0.08), (0.14, -0.17, 1.25), "gold")
    cyl(0.03, 1.0, (0.45, -0.1, 1.0), "iron")
    ball(0.1, (0.45, -0.1, 1.55), "gold")
    box((0.06, 0.5, 0.6), (-0.45, -0.05, 1.0), "uniform")


@model("hero_shoplifter")
def _():
    humanoid("black", legs="black", w=0.9)
    cone(0.2, 0.3, (0, 0.03, 1.75), "black")
    box((0.3, 0.06, 0.12), (0, -0.16, 1.58), "black")
    box((0.03, 0.25, 0.04), (-0.35, -0.15, 0.85), "steel")
    box((0.03, 0.25, 0.04), (0.35, -0.15, 0.85), "steel")


@model("hero_auditor")
def _():
    humanoid("iron", legs="iron", w=0.9, h=1.03)
    box((0.3, 0.06, 0.4), (-0.38, -0.15, 1.05), "paper")
    box((0.36, 0.04, 0.06), (0, -0.17, 1.66), "black")
    ball(0.07, (0.38, -0.2, 1.2), "glow")


@model("hero_greeter")
def _():
    humanoid("cloth_b", legs="coat")
    box((0.52, 0.32, 0.18), (0, 0, 1.25), "yellow")
    cone(0.12, 0.3, (0.42, -0.25, 1.3), "gold", rot=(90, 0, 0))
    box((0.1, 0.02, 0.06), (-0.12, -0.17, 1.3), "white")


@model("hero_wrangler")
def _():
    humanoid("coat", legs="cloth_b")
    cyl(0.3, 0.05, (0, 0, 1.78), "wood")
    cyl(0.17, 0.18, (0, 0, 1.86), "wood")
    cyl(0.02, 1.2, (0.42, -0.1, 0.9), "wood", rot=(0, 20, 0))
    ball(0.12, (0.62, -0.1, 1.45), "red")


# staff and customers
@model("staff_cashier")
def _():
    humanoid("uniform")
    box((0.36, 0.3, 0.04), (0, -0.12, 1.72), "visor")
    box((0.1, 0.02, 0.06), (0.12, -0.16, 1.3), "white")


@model("staff_stocker")
def _():
    humanoid("uniform")
    box((0.55, 0.05, 0.2), (0, -0.16, 0.85), "black")
    box((0.45, 0.4, 0.35), (0, -0.4, 1.1), "paper")


@model("staff_janitor")
def _():
    humanoid("cloth_b", legs="cloth_b")
    cyl(0.025, 1.4, (0.42, -0.15, 0.75), "wood")
    box((0.35, 0.12, 0.08), (0.42, -0.15, 0.05), "white")


@model("staff_guard")
def _():
    humanoid("iron", legs="black")
    cyl(0.2, 0.12, (0, 0, 1.8), "black")
    cyl(0.04, 0.25, (0.4, -0.15, 0.95), "black", rot=(90, 0, 0))


@model("staff_barker")
def _():
    humanoid("uniform")
    box((0.6, 0.03, 0.8), (0, -0.25, 1.0), "yellow")
    box((0.6, 0.03, 0.8), (0, 0.25, 1.0), "yellow")


@model("customer_villager")
def _():
    humanoid("cloth_b", legs="coat")
    box((0.3, 0.2, 0.16), (0.4, -0.05, 0.8), "wood")


@model("customer_adventurer")
def _():
    humanoid("coat", legs="iron")
    box((0.4, 0.25, 0.5), (0, 0.27, 1.15), "cloth_g")


@model("customer_disguised")
def _():
    box((0.6, 0.45, 1.3), (0, 0, 0.75), "coat", bevel=0.05)
    cyl(0.32, 0.06, (0, 0, 1.45), "coat")
    cyl(0.18, 0.22, (0, 0, 1.58), "coat")
    ball(0.07, (-0.1, -0.24, 1.32), "slime")
    ball(0.07, (0.1, -0.24, 1.32), "slime")


# monsters
@model("mon_rat")
def _():
    ball(0.35, (0, 0, 0.3), "fur", scale=(0.8, 1.4, 0.75))
    ball(0.18, (0, -0.5, 0.35), "fur", scale=(1, 1.3, 1))
    cyl(0.03, 0.7, (0, 0.75, 0.2), "skin", rot=(75, 0, 0))
    ball(0.08, (-0.1, -0.45, 0.5), "skin"); ball(0.08, (0.1, -0.45, 0.5), "skin")


@model("mon_slime")
def _():
    ball(0.45, (0, 0, 0.3), "slime", scale=(1, 1, 0.7))
    ball(0.06, (-0.14, -0.38, 0.42), "black"); ball(0.06, (0.14, -0.38, 0.42), "black")


@model("mon_turnip")
def _():
    ball(0.38, (0, 0, 0.6), "turnip")
    cone(0.15, 0.4, (0, 0, 0.12), "turnip", rot=(180, 0, 0))
    for a in (-25, 0, 25):
        box((0.08, 0.02, 0.45), (math.sin(math.radians(a)) * 0.2, 0, 1.1), "leaf", rot=(0, a, 0))
    box((0.2, 0.02, 0.04), (0, -0.37, 0.68), "black", rot=(0, 10, 0))


@model("mon_sporeling")
def _():
    cyl(0.18, 0.6, (0, 0, 0.3), "stem")
    ball(0.42, (0, 0, 0.7), "mush", scale=(1, 1, 0.55))
    for x, y in ((0.2, -0.2), (-0.15, 0.1), (0.05, 0.25)):
        ball(0.06, (x, y, 0.9), "white")


@model("mon_bat")
def _():
    ball(0.18, (0, 0, 1.4), "fur")
    box((0.6, 0.25, 0.02), (-0.4, 0, 1.45), "black", rot=(0, -15, 0))
    box((0.6, 0.25, 0.02), (0.4, 0, 1.45), "black", rot=(0, 15, 0))


@model("mon_skeleton")
def _():
    humanoid("bone", legs="bone", head="bone", w=0.7)
    box((0.42, 0.06, 0.3), (-0.4, -0.1, 1.0), "red")


@model("mon_ghoul")
def _():
    humanoid("ghoul", legs="iron", head="ghoul", w=1.1, h=0.85)
    for o in PARTS:
        if o.type == "MESH" and o.location.z > 0.8:
            o.location.y -= 0.12


@model("mon_imp")
def _():
    ball(0.3, (0, 0, 0.55), "fire", scale=(1, 0.9, 1.1))
    ball(0.2, (0, 0, 0.98), "fire")
    cone(0.05, 0.2, (-0.1, 0, 1.18), "black"); cone(0.05, 0.2, (0.1, 0, 1.18), "black")
    box((0.06, 0.06, 0.3), (-0.12, 0, 0.15), "fire"); box((0.06, 0.06, 0.3), (0.12, 0, 0.15), "fire")


@model("mon_golem")
def _():
    box((1.0, 0.7, 0.9), (0, 0, 1.25), "paper", bevel=0.03)
    box((0.5, 0.45, 0.45), (0, 0, 1.95), "paper")
    for x in (-0.7, 0.7):
        box((0.4, 0.4, 0.9), (x, 0, 1.2), "wood")
        box((0.35, 0.4, 0.8), (x * 0.45, 0, 0.4), "wood")
    box((1.2, 0.9, 0.1), (0, 0, 0.72), "wood")


@model("mon_frostling")
def _():
    cone(0.4, 1.2, (0, 0, 0.6), "ice", verts=6)
    for a in (0, 120, 240):
        r = math.radians(a)
        cone(0.1, 0.5, (math.cos(r) * 0.3, math.sin(r) * 0.3, 1.0), "ice", rot=(0, 30, a), verts=5)
    ball(0.05, (-0.1, -0.25, 0.8), "cloth_b"); ball(0.05, (0.1, -0.25, 0.8), "cloth_b")


@model("mon_mimic")
def _():
    box((0.8, 0.6, 0.45), (0, 0, 0.25), "paper")
    box((0.8, 0.6, 0.2), (0, 0.12, 0.62), "paper", rot=(-30, 0, 0))
    for i in range(5):
        cone(0.04, 0.1, (-0.3 + i * 0.15, -0.28, 0.5), "white", rot=(180, 0, 0), verts=4)
    box((0.7, 0.1, 0.02), (0, -0.25, 0.48), "red")


# bosses
@model("boss_root_king")
def _():
    ball(1.2, (0, 0, 1.8), "skin2", scale=(1, 1, 1.25))
    for a in range(0, 360, 60):
        r = math.radians(a)
        cone(0.18, 1.2, (math.cos(r) * 0.8, math.sin(r) * 0.8, 0.4), "skin2", rot=(math.cos(r) * -30, math.sin(r) * 30, 0))
    cyl(0.5, 0.35, (0, 0, 3.25), "gold", verts=8)
    for a in range(0, 360, 45):
        r = math.radians(a)
        cone(0.08, 0.5, (math.cos(r) * 0.45, math.sin(r) * 0.45, 3.65), "leaf")
    ball(0.15, (-0.35, -1.1, 2.1), "glow"); ball(0.15, (0.35, -1.1, 2.1), "glow")


@model("boss_mother_mycel")
def _():
    cyl(0.6, 2.6, (0, 0, 1.3), "stem", r2=0.45)
    ball(2.0, (0, 0, 2.8), "cloth_p", scale=(1, 1, 0.45))
    cyl(1.9, 0.08, (0, 0, 2.5), "glow", verts=24)
    for x, y in ((0.8, -0.9), (-1.0, 0.3), (0.2, 1.1), (-0.3, -0.6)):
        ball(0.18, (x, y, 3.5), "white")
    for a in (-60, 60):
        r = math.radians(a)
        cyl(0.12, 1.6, (math.sin(r) * 0.9, -0.2, 1.6), "stem", rot=(0, a, 0))


@model("boss_lich")
def _():
    cone(0.9, 2.6, (0, 0, 1.3), "black", verts=8)
    ball(0.35, (0, 0, 2.8), "bone")
    ball(0.08, (-0.12, -0.3, 2.85), "glow"); ball(0.08, (0.12, -0.3, 2.85), "glow")
    cone(0.45, 0.7, (0, 0.05, 3.1), "black", verts=8)
    box((0.12, 0.02, 0.18), (0, -0.5, 1.9), "white")
    cyl(0.01, 0.7, (0, -0.42, 2.2), "cloth_r", rot=(15, 0, 0))
    cyl(0.04, 0.3, (0.6, -0.4, 2.3), "iron", rot=(60, 0, 0))
    ball(0.07, (0.6, -0.55, 2.45), "iron")


@model("boss_forklift_wyrm")
def _():
    box((1.6, 2.4, 1.2), (0, 0.6, 0.9), "yellow", bevel=0.08)
    box((1.4, 0.15, 2.6), (0, -0.7, 1.6), "iron")
    for x in (-0.45, 0.45):
        box((0.2, 1.8, 0.1), (x, -1.6, 0.35), "steel")
    for i in range(6):
        ball(0.6 - i * 0.07, (math.sin(i) * 0.5, 2.0 + i * 0.7, 1.0 + i * 0.15), "cloth_g")
    ball(0.5, (0, -0.9, 3.1), "cloth_g", scale=(1, 1.4, 0.8))
    ball(0.1, (-0.25, -1.45, 3.25), "fire"); ball(0.1, (0.25, -1.45, 3.25), "fire")
    for x, y in ((-0.6, -0.2), (0.6, -0.2), (-0.6, 1.4), (0.6, 1.4)):
        cyl(0.3, 0.2, (x * 1.15, y, 0.3), "black", rot=(0, 90, 0))


@model("boss_freezerburn")
def _():
    box((2.4, 1.4, 1.1), (0, 0, 0.55), "white", bevel=0.06)
    box((2.4, 1.4, 0.12), (0, 0.65, 1.3), "white", rot=(-60, 0, 0))
    box((1.4, 0.9, 1.6), (0, 0, 1.9), "ice", bevel=0.1)
    ball(0.5, (0, -0.1, 3.0), "ice")
    for x in (-1.0, 1.0):
        box((0.45, 0.45, 1.6), (x, -0.1, 2.0), "ice", rot=(0, x * -20, 0))
    for a in range(0, 360, 72):
        r = math.radians(a)
        cone(0.1, 0.5, (math.cos(r) * 0.4, math.sin(r) * 0.4, 3.4), "white", verts=5)
    ball(0.08, (-0.18, -0.55, 3.05), "cloth_b"); ball(0.08, (0.18, -0.55, 3.05), "cloth_b")


# goods
@model("good_slime_jelly")
def _():
    cyl(0.08, 0.16, (0, 0, 0.08), "slime"); cyl(0.085, 0.03, (0, 0, 0.175), "red")


@model("good_bat_wings")
def _():
    box((0.3, 0.2, 0.03), (0, 0, 0.015), "white")
    box((0.12, 0.08, 0.02), (-0.06, 0, 0.04), "black", rot=(0, 0, 20))
    box((0.12, 0.08, 0.02), (0.06, 0, 0.04), "black", rot=(0, 0, -20))
    box((0.3, 0.2, 0.006), (0, 0, 0.055), "glass")


@model("good_mushroom_caps")
def _():
    ball(0.15, (0, 0, 0.15), "paper", scale=(1, 1, 1.1))
    for x, y in ((-0.05, 0), (0.05, 0.03), (0, -0.05)):
        ball(0.05, (x, y, 0.31), "mush", scale=(1, 1, 0.6))


@model("good_bone_meal")
def _():
    box((0.2, 0.12, 0.3), (0, 0, 0.15), "paper")
    box((0.12, 0.005, 0.08), (0, -0.063, 0.17), "bone")


@model("good_ecto_soda")
def _():
    cyl(0.04, 0.2, (0, 0, 0.1), "glow"); cyl(0.018, 0.06, (0, 0, 0.23), "glow"); cyl(0.02, 0.015, (0, 0, 0.265), "red")


@model("good_dragon_pepper")
def _():
    cone(0.05, 0.22, (0, 0, 0.05), "red", rot=(90, 0, 0)); cyl(0.012, 0.05, (0, 0.13, 0.05), "leaf", rot=(90, 0, 0))


@model("good_mimic_teeth")
def _():
    box((0.14, 0.1, 0.06), (0, 0, 0.03), "red")
    for i in range(3):
        cone(0.02, 0.05, (-0.04 + i * 0.04, 0, 0.085), "white", verts=4)


@model("loot_crate")
def _():
    box((0.6, 0.6, 0.6), (0, 0, 0.3), "wood", bevel=0.02)
    box((0.62, 0.62, 0.06), (0, 0, 0.3), "iron")


@model("loot_chest")
def _():
    box((0.8, 0.5, 0.4), (0, 0, 0.2), "wood")
    cyl(0.25, 0.8, (0, 0, 0.4), "wood", rot=(0, 90, 0), verts=12)
    box((0.1, 0.04, 0.14), (0, -0.26, 0.38), "gold")


# store fixtures
def _shelf_slots(n, w, z, y=0.0, start=1):
    for i in range(n):
        slot(start + i, (-w / 2 + w / n * (i + 0.5), y, z))


@model("fix_shelf")
def _():
    box((2.0, 0.08, 1.6), (0, 0, 0.8), "white")
    for z in (0.1, 0.6, 1.1):
        box((2.0, 0.9, 0.04), (0, 0, z), "white")
    box((2.0, 0.92, 0.1), (0, 0, 0.05), "cloth_b")
    _shelf_slots(4, 2.0, 0.62, -0.22); _shelf_slots(4, 2.0, 0.62, 0.22, start=5)


@model("fix_fridge")
def _():
    box((1.4, 0.8, 2.0), (0, 0, 1.0), "white", bevel=0.02)
    box((1.3, 0.02, 1.7), (0, -0.41, 1.05), "glass")
    box((1.4, 0.82, 0.15), (0, 0, 1.92), "cloth_b")
    for i, z in enumerate((0.55, 1.1, 1.5)):
        _shelf_slots(2, 1.2, z, -0.1, start=1 + i * 2)


@model("fix_bin")
def _():
    box((1.2, 0.9, 0.6), (0, 0, 0.3), "wood", rot=None)
    box((1.1, 0.8, 0.05), (0, 0, 0.58), "paper")
    _shelf_slots(2, 1.0, 0.62, -0.2); _shelf_slots(2, 1.0, 0.62, 0.2, start=3)


@model("fix_endcap")
def _():
    for i, z in enumerate((0.3, 0.75, 1.2)):
        box((1.0 - i * 0.2, 0.6 - i * 0.12, 0.08), (0, 0, z), "red")
        slot(i + 1, (0, 0, z + 0.05))
    cyl(0.04, 1.3, (0, 0, 0.65), "steel")
    box((1.0, 0.02, 0.4), (0, 0, 1.6), "yellow")


@model("fix_armor_rack")
def _():
    for x in (-0.9, 0.9):
        cyl(0.04, 1.8, (x, 0, 0.9), "wood")
    cyl(0.03, 1.8, (0, 0, 1.7), "wood", rot=(0, 90, 0))
    box((2.0, 0.6, 0.06), (0, 0, 0.03), "wood")
    _shelf_slots(4, 1.7, 1.2)


@model("fix_checkout")
def _():
    box((2.2, 0.8, 0.9), (0, 0, 0.45), "cloth_b", bevel=0.02)
    box((1.4, 0.6, 0.03), (-0.35, 0, 0.92), "black")
    box((0.4, 0.35, 0.25), (0.8, 0, 1.05), "iron")
    box((0.3, 0.04, 0.2), (0.8, 0.15, 1.3), "black", rot=(-20, 0, 0))


@model("fix_door")
def _():
    box((0.15, 0.2, 2.5), (-1.0, 0, 1.25), "iron"); box((0.15, 0.2, 2.5), (1.0, 0, 1.25), "iron")
    box((2.15, 0.2, 0.2), (0, 0, 2.5), "iron")
    box((0.9, 0.05, 2.3), (-0.47, 0, 1.15), "glass"); box((0.9, 0.05, 2.3), (0.47, 0, 1.15), "glass")
    box((1.6, 0.05, 0.3), (0, -0.12, 2.75), "red")


@model("fix_cart")
def _():
    box((0.55, 0.85, 0.45), (0, 0, 0.7), "steel")
    box((0.5, 0.8, 0.02), (0, 0, 0.48), "iron")
    cyl(0.025, 0.55, (0, 0.5, 1.0), "red", rot=(0, 90, 0))
    for x, y in ((-0.22, -0.35), (0.22, -0.35), (-0.22, 0.35), (0.22, 0.35)):
        cyl(0.06, 0.04, (x, y, 0.06), "black", rot=(0, 90, 0))
        cyl(0.015, 0.4, (x, y, 0.28), "steel")


@model("fix_sign_price")
def _():
    cyl(0.02, 1.1, (0, 0, 0.55), "steel")
    box((0.5, 0.03, 0.35), (0, 0, 1.2), "yellow")
    box((0.3, 0.035, 0.12), (0, 0, 1.2), "red")


# dungeon kit (4 m grid)
@model("dun_floor")
def _():
    for i in range(4):
        for j in range(4):
            box((0.96, 0.96, 0.15), (-1.5 + i, -1.5 + j, -0.075), "stone" if (i + j) % 2 else "stone2")


@model("dun_wall")
def _():
    box((4.0, 0.6, 3.0), (0, 0, 1.5), "stone2")
    for i in range(4):
        box((0.9, 0.05, 0.4), (-1.5 + i, -0.31, 0.5 + (i % 2) * 1.4), "stone")


@model("dun_pillar")
def _():
    box((0.8, 0.8, 0.3), (0, 0, 0.15), "stone"); cyl(0.3, 2.6, (0, 0, 1.5), "stone2", verts=8)
    box((0.8, 0.8, 0.3), (0, 0, 2.85), "stone")


@model("dun_door")
def _():
    box((1.0, 0.8, 3.4), (-1.5, 0, 1.7), "stone2"); box((1.0, 0.8, 3.4), (1.5, 0, 1.7), "stone2")
    box((4.0, 0.8, 0.8), (0, 0, 3.4), "stone2")
    box((2.0, 0.15, 2.9), (0, 0.2, 1.45), "wood")


@model("dun_stairs")
def _():
    for i in range(6):
        box((2.4, 0.5, 0.2), (0, -1.2 + i * 0.5, -0.1 - i * 0.25), "stone")
    box((3.0, 3.2, 0.2), (0, 0.1, 0.1), "stone2")
    box((2.0, 2.8, 0.3), (0, 0.1, 0.12), "black")


@model("dun_torch")
def _():
    box((0.12, 0.3, 0.06), (0, 0.1, 2.0), "iron", rot=(-30, 0, 0))
    cyl(0.05, 0.4, (0, -0.05, 2.15), "wood")
    cone(0.09, 0.25, (0, -0.05, 2.45), "fire")


# town
def _house(w, d, h, wall, roof):
    box((w, d, h), (0, 0, h / 2), wall)
    box((w + 0.4, d * 0.62, 0.15), (0, -d * 0.26, h + d * 0.28), roof, rot=(35, 0, 0))
    box((w + 0.4, d * 0.62, 0.15), (0, d * 0.26, h + d * 0.28), roof, rot=(-35, 0, 0))


@model("town_store")
def _():
    _house(8, 6, 4, "plaster", "roof")
    box((3.0, 0.1, 2.6), (-1.5, -3.02, 1.3), "glass"); box((1.6, 0.1, 2.5), (2.2, -3.02, 1.25), "wood")
    box((5.0, 0.15, 0.9), (0, -3.15, 3.5), "yellow")
    box((8.2, 1.4, 0.08), (0, -3.6, 2.9), "cloth_r", rot=(-15, 0, 0))


@model("town_smithy")
def _():
    _house(6, 5, 3.5, "stone", "iron")
    cyl(0.5, 3.0, (2.2, 1.5, 5.0), "stone2", verts=8)
    box((1.0, 0.6, 0.6), (-1.5, -3.2, 0.3), "iron"); box((1.2, 0.35, 0.25), (-1.5, -3.2, 0.72), "iron")


@model("town_guildhall")
def _():
    _house(10, 8, 6, "plaster", "cloth_b")
    for x in (-3, -1, 1, 3):
        cyl(0.3, 5.5, (x, -4.3, 2.75), "white", verts=10)
    box((10.4, 1.4, 0.4), (0, -4.3, 5.7), "white")
    box((1.2, 0.1, 2.0), (0, -4.05, 4.4), "cloth_r")


@model("town_gate")
def _():
    for x in (-3.0, 3.0):
        box((1.6, 1.6, 6.0), (x, 0, 3.0), "stone2")
        cone(1.1, 1.6, (x, 0, 6.8), "roof", verts=4, rot=(0, 0, 45))
    box((4.4, 1.2, 1.2), (0, 0, 5.4), "stone2")
    for x in (-1.6, -0.8, 0, 0.8, 1.6):
        box((0.12, 0.12, 4.6), (x, 0, 2.5), "iron")
    ball(0.25, (0, -0.65, 5.4), "glow")


# ---------- models the world needs (docs/MODELS.md) ----------

def _legs4(xs, ys, h, color, r=0.06):
    for x in xs:
        for y in ys:
            cyl(r, h, (x, y, h / 2), color)


def _vane_logo(x, y, z, k, color="vane"):
    """The Vane Consolidated logo, a roof over a V, k = size, on a face looking -Y."""
    box((0.3 * k, 0.02 * k, 0.05 * k), (x - 0.08 * k, y, z + 0.23 * k), color, rot=(0, 30, 0))
    box((0.3 * k, 0.02 * k, 0.05 * k), (x + 0.08 * k, y, z + 0.23 * k), color, rot=(0, -30, 0))
    box((0.05 * k, 0.02 * k, 0.25 * k), (x - 0.05 * k, y, z), color, rot=(0, 20, 0))
    box((0.05 * k, 0.02 * k, 0.25 * k), (x + 0.05 * k, y, z), color, rot=(0, -20, 0))


@model("mon_wolf")
def _():
    ball(0.3, (0, 0.05, 0.7), "fur", scale=(0.8, 1.8, 0.85))
    _legs4((-0.15, 0.15), (-0.35, 0.45), 0.55, "fur", r=0.05)
    ball(0.2, (0, -0.55, 0.92), "fur", scale=(1, 1.1, 1))
    box((0.14, 0.26, 0.12), (0, -0.78, 0.86), "fur")
    ball(0.035, (0, -0.92, 0.88), "black")
    cone(0.06, 0.18, (-0.1, -0.5, 1.15), "fur"); cone(0.06, 0.18, (0.1, -0.5, 1.15), "fur")
    cyl(0.05, 0.5, (0, 0.72, 0.75), "fur", rot=(-60, 0, 0), r2=0.02)


@model("mon_boar")
def _():
    ball(0.42, (0, 0.05, 0.6), "mud", scale=(0.85, 1.5, 0.9))
    _legs4((-0.2, 0.2), (-0.35, 0.4), 0.35, "mud", r=0.07)
    box((0.42, 0.42, 0.4), (0, -0.62, 0.62), "mud", bevel=0.06)
    cyl(0.12, 0.12, (0, -0.86, 0.56), "skin2", rot=(90, 0, 0))
    for x in (-0.16, 0.16):
        cone(0.04, 0.25, (x, -0.82, 0.72), "bone", rot=(-30, 0, 0))
    for i in range(6):
        box((0.06, 0.12, 0.16), (0, -0.4 + i * 0.16, 1.05 - abs(i - 2) * 0.03), "black")


@model("mon_crow")
def _():
    ball(0.22, (0, 0.05, 0.55), "feather", scale=(0.9, 1.4, 1))
    ball(0.13, (0, -0.25, 0.78), "feather")
    cone(0.06, 0.24, (0, -0.45, 0.77), "yellow", rot=(90, 0, 0), verts=6)
    box((0.04, 0.42, 0.3), (-0.22, 0.08, 0.6), "feather", rot=(0, -20, 0))
    box((0.04, 0.42, 0.3), (0.22, 0.08, 0.6), "feather", rot=(0, 20, 0))
    box((0.2, 0.3, 0.03), (0, 0.38, 0.5), "feather", rot=(-20, 0, 0))
    for x in (-0.07, 0.07):
        cyl(0.015, 0.34, (x, 0, 0.17), "yellow")
    ball(0.03, (-0.08, -0.33, 0.82), "gold"); ball(0.03, (0.08, -0.33, 0.82), "gold")


@model("mon_spider")
def _():
    ball(0.3, (0, 0.25, 0.4), "black", scale=(1, 1.2, 0.8))
    ball(0.18, (0, -0.15, 0.35), "black")
    for side in (-1, 1):
        for i, a in enumerate((-50, -15, 15, 50)):
            y = -0.15 + i * 0.13
            box((0.5, 0.04, 0.04), (side * 0.32, y, 0.45), "black", rot=(0, side * -25, side * a * 0.5))
            box((0.04, 0.04, 0.5), (side * 0.56, y + math.sin(math.radians(a)) * 0.15, 0.25), "black")
    for x in (-0.06, 0.06):
        ball(0.04, (x, -0.31, 0.4), "red")


@model("mon_wasp")
def _():
    z = 1.3
    ball(0.12, (0, -0.25, z), "black")
    ball(0.14, (0, 0, z), "wasp", scale=(1, 1.2, 1))
    for i in range(3):
        ball(0.17 - i * 0.01, (0, 0.28 + i * 0.12, z - i * 0.04), "wasp" if i % 2 == 0 else "black", scale=(1, 0.7, 1))
    cone(0.04, 0.2, (0, 0.68, z - 0.12), "black", rot=(-110, 0, 0))
    box((0.5, 0.2, 0.01), (-0.3, 0, z + 0.14), "glass", rot=(0, -20, 0))
    box((0.5, 0.2, 0.01), (0.3, 0, z + 0.14), "glass", rot=(0, 20, 0))
    for x in (-0.06, 0.06):
        ball(0.05, (x, -0.33, z + 0.03), "red")


@model("mon_crab")
def _():
    ball(0.5, (0, 0, 0.42), "shell", scale=(1.2, 0.8, 0.5))
    for side in (-1, 1):
        for i in range(3):
            box((0.45, 0.05, 0.05), (side * 0.75, -0.1 + i * 0.18, 0.25), "shell", rot=(0, side * -40, 0))
    box((0.3, 0.12, 0.12), (-0.62, -0.4, 0.45), "shell", rot=(0, 0, 30))
    ball(0.15, (-0.78, -0.55, 0.5), "shell", scale=(1, 1.4, 0.8))
    box((0.6, 0.15, 0.15), (0.75, -0.45, 0.55), "shell", rot=(0, 0, -30))
    ball(0.35, (0.95, -0.85, 0.6), "shell", scale=(1, 1.5, 0.8))
    for x in (-0.15, 0.15):
        cyl(0.03, 0.25, (x, -0.3, 0.7), "shell")
        ball(0.06, (x, -0.3, 0.84), "black")


@model("mon_eel")
def _():
    for i in range(8):
        r = max(0.18 - abs(i - 2) * 0.012, 0.08)
        ball(r, (math.sin(i * 0.9) * 0.3, -0.6 + i * 0.32, 0.4), "eel")
    ball(0.2, (0, -0.85, 0.65), "eel", scale=(0.9, 1.4, 0.8))
    cyl(0.015, 0.5, (0, -0.95, 1.0), "eel", rot=(-30, 0, 0))
    ball(0.08, (0, -1.1, 1.22), "glow")
    for x in (-0.1, 0.1):
        ball(0.04, (x, -1.05, 0.72), "white")


@model("mon_wisp")
def _():
    ball(0.3, (0, 0, 1.3), "glow")
    for x in (-0.1, 0.1):
        ball(0.04, (x, -0.28, 1.36), "black")
    box((0.1, 0.02, 0.025), (0, -0.29, 1.22), "black")
    for i, (x, y) in enumerate(((0, 0.25), (-0.18, 0.15), (0.18, 0.15))):
        cone(0.1, 0.7, (x, y, 0.85 - i * 0.05), "glow", rot=(160, 0, 0), verts=6)


@model("mon_scarecrow")
def _():
    cyl(0.05, 1.9, (0, 0, 0.95), "wood")
    cyl(0.04, 1.8, (0, 0, 1.45), "wood", rot=(0, 90, 0))
    box((0.5, 0.25, 0.65), (0, 0, 1.2), "sack", bevel=0.04)
    for x in (-0.55, 0.55):
        box((0.6, 0.18, 0.16), (x, 0, 1.45), "sack")
    ball(0.22, (0, 0, 1.8), "sack")
    box((0.22, 0.02, 0.03), (0, -0.21, 1.74), "black")
    for x in (-0.08, 0.08):
        box((0.06, 0.02, 0.06), (x, -0.21, 1.86), "black")
    cyl(0.32, 0.04, (0, 0, 1.97), "paper"); cone(0.16, 0.25, (0, 0, 2.1), "paper")
    for x in (-0.8, 0.75):
        ball(0.1, (x, 0, 1.62), "feather", scale=(0.8, 1.3, 1))
        cone(0.03, 0.1, (x, -0.15, 1.64), "yellow", rot=(90, 0, 0), verts=5)


@model("mon_bandit")
def _():
    humanoid("coat", legs="mud")
    box((0.36, 0.06, 0.14), (0, -0.16, 1.55), "cloth_r")
    cyl(0.24, 0.05, (0, 0, 1.75), "black"); cyl(0.15, 0.15, (0, 0, 1.84), "black")
    box((0.05, 0.05, 0.55), (0.42, -0.25, 0.95), "steel", rot=(30, 0, 0))
    box((0.52, 0.05, 0.08), (0, -0.16, 0.85), "black")


@model("mon_clockwork")
def _():
    cyl(0.25, 0.5, (0, 0, 0.6), "brass", verts=10)
    ball(0.2, (0, 0, 1.0), "brass")
    for x in (-0.08, 0.08):
        cyl(0.05, 0.03, (x, -0.19, 1.03), "glow", rot=(90, 0, 0))
    for x in (-0.12, 0.12):
        cyl(0.04, 0.35, (x, 0, 0.18), "iron")
        box((0.12, 0.18, 0.05), (x, -0.04, 0.025), "iron")
    for x in (-0.3, 0.3):
        cyl(0.035, 0.4, (x, 0, 0.6), "iron", rot=(0, x * 60, 0))
    # wind-up key in its back
    cyl(0.025, 0.25, (0, 0.35, 0.7), "brass", rot=(90, 0, 0))
    box((0.04, 0.04, 0.28), (0, 0.48, 0.7), "brass")
    box((0.2, 0.04, 0.1), (0, 0.48, 0.86), "brass"); box((0.2, 0.04, 0.1), (0, 0.48, 0.54), "brass")


@model("mon_gremlin")
def _():
    ball(0.25, (0, 0, 0.32), "moss", scale=(1, 0.9, 0.9))
    box((0.3, 0.06, 0.2), (0, -0.22, 0.3), "wood")
    for i in range(3):
        cyl(0.006, 0.3, (0, -0.25, 0.24 + i * 0.06), "steel", rot=(0, 90, 0))
        for j in range(3):
            ball(0.022, (-0.08 + j * 0.08, -0.26, 0.24 + i * 0.06), "red" if (i + j) % 2 else "gold", seg=6)
    ball(0.18, (0, -0.04, 0.62), "moss")
    for x in (-0.07, 0.07):
        ball(0.04, (x, -0.2, 0.66), "yellow")
    for side in (-1, 1):
        cone(0.06, 0.28, (side * 0.22, 0, 0.7), "moss", rot=(0, side * 70, 0))
    cyl(0.12, 0.03, (0, 0.05, 0.82), "brass", verts=8)


@model("mon_dustling")
def _():
    ball(0.38, (0, 0, 0.42), "dust", seg=8)
    for a in range(0, 360, 45):
        r = math.radians(a)
        ball(0.12, (math.cos(r) * 0.34, math.sin(r) * 0.34, 0.42 + math.sin(r * 3) * 0.15), "dust", seg=6)
    for x in (-0.12, 0.12):
        cyl(0.08, 0.04, (x, -0.36, 0.5), "black", rot=(90, 0, 0), verts=10)
        cyl(0.03, 0.05, (x, -0.37, 0.5), "white", rot=(90, 0, 0), verts=6)


@model("mon_treant")
def _():
    cyl(0.32, 1.9, (0, 0, 1.3), "bark", r2=0.22, verts=8)
    for x in (-0.22, 0.22):
        cyl(0.12, 0.6, (x, 0, 0.3), "bark", rot=(0, x * 60, 0), r2=0.08, verts=6)
    for a, l in ((-55, 1.1), (35, 1.2), (-20, 0.9), (70, 0.8)):
        r = math.radians(a)
        cyl(0.06, l, (math.sin(r) * 0.45, 0.05, 2.2 + math.cos(r) * 0.4), "bark", rot=(0, a, 0), r2=0.02, verts=6)
    for x in (-0.12, 0.12):
        ball(0.06, (x, -0.3, 1.8), "black")
    box((0.25, 0.04, 0.06), (0, -0.3, 1.55), "black")
    for x, z in ((-0.65, 2.3), (0.55, 2.45), (0.15, 2.75)):
        ball(0.1, (x, -0.1, z), "mud")


@model("mon_yeti")
def _():
    box((1.1, 0.75, 1.1), (0, 0, 1.45), "frost_fur", bevel=0.2)
    ball(0.32, (0, -0.25, 2.05), "frost_fur")
    box((0.35, 0.06, 0.22), (0, -0.55, 2.0), "ice")
    for x in (-0.12, 0.12):
        ball(0.04, (x, -0.58, 2.12), "black")
    for x in (-0.3, 0.3):
        box((0.32, 0.35, 0.9), (x, 0, 0.45), "frost_fur", bevel=0.08)
    for x in (-0.72, 0.72):
        box((0.3, 0.3, 1.4), (x, -0.1, 1.1), "frost_fur", bevel=0.08)
        ball(0.2, (x, -0.1, 0.38), "frost_fur")
    for x, z in ((-0.4, 1.9), (0.5, 1.4), (-0.2, 1.1)):
        cone(0.08, 0.3, (x, -0.38, z), "ice", rot=(90, 0, 0), verts=5)


@model("mon_drake")
def _():
    ball(0.45, (0, 0.2, 0.75), "scale", scale=(0.9, 1.7, 0.8))
    _legs4((-0.35, 0.35), (-0.3, 0.7), 0.45, "scale", r=0.1)
    cyl(0.16, 0.6, (0, -0.65, 1.0), "scale", rot=(-60, 0, 0))
    box((0.36, 0.6, 0.28), (0, -1.05, 1.2), "scale", bevel=0.05)
    for x in (-0.12, 0.12):
        cone(0.05, 0.3, (x, -0.95, 1.45), "bone", rot=(-50, 0, 0))
        ball(0.04, (x, -1.32, 1.3), "fire")
    cyl(0.15, 1.4, (0, 1.4, 0.6), "scale", rot=(-80, 0, 0), r2=0.02)
    for i in range(5):
        cone(0.06, 0.18, (0, -0.4 + i * 0.3, 1.15 - i * 0.03), "fire", verts=4)


@model("mon_shrunken")
def _():
    for x in (-0.1, 0.1):
        box((0.1, 0.12, 0.95), (x, 0, 0.47), "hollow")
    box((0.34, 0.2, 0.6), (0, 0, 1.25), "hollow", bevel=0.03)
    for x in (-0.24, 0.24):
        box((0.08, 0.08, 1.15), (x, -0.05, 0.98), "hollow", rot=(8, 0, 0))
    ball(0.15, (0, -0.04, 1.74), "hollow", scale=(0.9, 1, 1.2))
    for x in (-0.06, 0.06):
        ball(0.035, (x, -0.17, 1.76), "black")
    ball(0.25, (0.2, 0.25, 1.4), "hollow", scale=(1, 0.8, 1.2))
    cyl(0.025, 0.5, (0.12, 0.05, 1.55), "hollow", rot=(40, 0, 0))


@model("mon_repossessor")
def _():
    for x in (-0.1, 0.1):
        box((0.1, 0.12, 0.9), (x, 0, 0.45), "hollow")
    cyl(0.34, 1.2, (0, 0, 0.95), "black", r2=0.22, verts=8)
    for x in (-0.26, 0.26):
        box((0.09, 0.09, 1.0), (x, -0.05, 1.05), "black")
    ball(0.15, (0, -0.02, 1.72), "hollow", scale=(0.9, 1, 1.2))
    cyl(0.28, 0.03, (0, 0, 1.86), "black"); cyl(0.15, 0.25, (0, 0, 1.99), "black")
    for i in range(7):
        ball(0.045, (0.3, -0.1 - i * 0.02, 0.95 - i * 0.12), "iron", scale=(1, 0.5, 1.3), seg=6)
    box((0.16, 0.08, 0.14), (0.3, -0.25, 0.1), "gold")
    cyl(0.05, 0.03, (0.3, -0.25, 0.2), "iron", rot=(90, 0, 0))


@model("mon_vane_enforcer")
def _():
    humanoid("vane", legs="black", w=1.15)
    box((0.58, 0.32, 0.12), (0, 0, 1.42), "gold")
    cyl(0.2, 0.15, (0, 0, 1.78), "vane"); box((0.38, 0.05, 0.1), (0, -0.16, 1.62), "black")
    box((0.7, 0.08, 1.1), (-0.5, -0.3, 1.0), "steel", bevel=0.03)
    _vane_logo(-0.5, -0.35, 1.0, 1.4)
    cyl(0.035, 0.6, (0.42, -0.2, 0.95), "black", rot=(20, 0, 0))


@model("mon_lost_umbrella")
def _():
    for i, (x, y, z, rx) in enumerate(((0, 0, 1.6, 0), (-0.7, 0.3, 1.3, 25), (0.65, 0.25, 1.95, -20))):
        cone(0.45, 0.25, (x, y, z), ("cloth_b", "black", "cloth_r")[i], rot=(rx, 0, 0), verts=8)
        cyl(0.015, 0.7, (x, y, z - 0.4), "black", rot=(rx, 0, 0))
        box((0.25, 0.1, 0.02), (x - 0.4, y, z - 0.05), "iron", rot=(0, 30, 0))


# bosses
@model("boss_lost_and_found")
def _():
    cyl(0.8, 2.8, (0, 0.5, 1.9), "glass", r2=0.35, verts=10)
    ball(0.35, (0, 0.5, 3.55), "glass")
    for x in (-0.12, 0.12):
        ball(0.06, (x, 0.18, 3.6), "black")
    for i, c in enumerate(("cloth_r", "yellow", "cloth_b", "cloth_g", "cloth_p")):
        a = math.radians(-60 + i * 30)
        box((0.22, 0.05, 2.2), (math.sin(a) * 0.75, 0.5 + math.cos(a) * 0.3, 1.9), c, rot=(0, 0, -i * 30 + 60))
    box((2.2, 0.8, 0.9), (0, -0.4, 1.35), "wood", bevel=0.04)
    box((2.4, 0.9, 0.08), (0, -0.4, 1.84), "paper")
    for x in (-0.9, -0.3, 0.4, 1.0):
        cyl(0.01, 0.5, (x, -0.85, 1.1), "white")
        box((0.12, 0.02, 0.18), (x, -0.86, 0.8), "paper")
    ball(0.12, (0, -0.85, 1.6), "gold")


@model("boss_doorbuster")
def _():
    box((1.6, 0.4, 2.2), (0, 0, 2.4), "iron", bevel=0.04)
    box((0.7, 0.05, 1.9), (-0.38, -0.22, 2.4), "glass"); box((0.7, 0.05, 1.9), (0.38, -0.22, 2.4), "glass")
    box((1.0, 0.06, 0.25), (0, -0.25, 3.35), "red")
    box((0.8, 0.6, 0.5), (0, 0, 3.85), "steel")
    for x in (-0.18, 0.18):
        ball(0.08, (x, -0.31, 3.85), "fire")
    for x in (-0.55, 0.55):
        box((0.55, 0.7, 1.2), (x, 0, 0.75), "steel")
        cyl(0.12, 0.08, (x, -0.2, 0.1), "black", rot=(0, 90, 0))
        cyl(0.12, 0.08, (x, 0.2, 0.1), "black", rot=(0, 90, 0))
    for x in (-1.2, 1.2):
        box((0.45, 0.45, 1.6), (x, -0.2, 2.2), "iron", rot=(25, 0, 0))
        box((0.7, 1.2, 0.3), (x, -0.7, 1.35), "wood", bevel=0.03)


@model("boss_loss_leader")
def _():
    cone(0.8, 2.6, (0, 0, 1.5), "paper", rot=(180, 0, 0), verts=6)
    ball(0.45, (0, 0, 3.0), "paper", scale=(1, 0.8, 1.1))
    for x in (-0.15, 0.15):
        ball(0.07, (x, -0.35, 3.05), "glow")
    for i in range(14):
        a = math.radians(i * 47)
        z = 0.8 + (i % 7) * 0.4
        rr = 0.9 + (i % 3) * 0.25
        box((0.35, 0.03, 0.22), (math.cos(a) * rr, math.sin(a) * rr, z), "yellow" if i % 2 else "white",
            rot=(0, (i * 23) % 60 - 30, i * 47))
        box((0.06, 0.035, 0.06), (math.cos(a) * rr, math.sin(a) * rr, z + 0.05), "red", rot=(0, 0, i * 47))
    box((0.8, 0.04, 0.5), (0, -0.55, 2.2), "red")
    box((0.5, 0.05, 0.1), (0, -0.58, 2.2), "white")


@model("boss_liquidator")
def _():
    box((4.0, 3.0, 2.6), (0, 0, 2.3), "iron", bevel=0.1)
    box((3.4, 1.0, 1.4), (0, -1.6, 2.6), "steel", rot=(-30, 0, 0), bevel=0.05)
    for i in range(3):
        for j in range(4):
            box((0.55, 0.12, 0.3), (-1.1 + j * 0.73, -1.9 + i * 0.15, 2.3 + i * 0.45), "white", rot=(-30, 0, 0))
    box((3.0, 0.4, 0.2), (0, -1.6, 4.3), "black")
    box((2.4, 0.15, 0.5), (0, -1.55, 4.3), "glow")
    box((3.6, 1.0, 0.8), (0, -1.0, 0.95), "iron")
    _vane_logo(0, -1.53, 0.85, 2.5)
    for x in (-1.3, 1.3):
        box((0.8, 1.2, 0.6), (x, 0, 0.3), "black", bevel=0.05)
    # receipt-tape whips
    for side in (-1, 1):
        cyl(0.3, 0.6, (side * 2.0, 0, 3.0), "steel", rot=(0, 90, 0))
        for i in range(5):
            box((0.35, 0.03, 0.6), (side * (2.4 + i * 0.35), -0.2 - i * 0.2, 2.7 - i * 0.45), "white",
                rot=(20, side * (20 + i * 12), 0))


# the Two Rocks
@model("rock_a")
def _():
    ball(0.8, (0, 0, 0.62), "rock", scale=(1.1, 0.9, 0.9), seg=8)
    ball(0.55, (0.35, 0.25, 1.05), "rock", scale=(1, 1, 0.85), seg=7)
    ball(0.42, (-0.5, 0.2, 0.35), "rock", seg=6)
    # the worn, polished side where Grubb sniffs every lap
    ball(0.5, (0.05, -0.38, 0.75), "rock_pol", scale=(1.0, 0.6, 0.9), seg=10)


@model("rock_b")
def _():
    cyl(0.95, 0.06, (0, 0, 0.0), "mud", verts=12)  # the dent it sits in
    box((1.2, 0.95, 0.85), (0, 0, 0.5), "rock", bevel=0.25)
    box((0.7, 0.7, 0.4), (-0.12, 0.05, 1.05), "rock", rot=(0, 0, 20), bevel=0.15)
    for x, y, z in ((-0.3, 0.2, 1.28), (0.25, 0.3, 0.95), (0.45, -0.1, 0.88)):
        ball(0.22, (x, y, z), "moss", scale=(1.2, 1.2, 0.35), seg=8)
    # chain loop point
    cyl(0.09, 0.2, (0.63, 0, 0.55), "iron", rot=(0, 90, 0))
    cyl(0.16, 0.05, (0.78, 0, 0.55), "iron", rot=(0, 90, 0), verts=12)


# places
@model("bld_cellar_hatch")
def _():
    box((1.8, 1.8, 0.1), (0, 0, 0.05), "stone2")
    box((1.4, 1.4, 0.06), (0, 0, 0.13), "wood")
    for x in (-0.45, 0, 0.45):
        box((0.06, 1.4, 0.07), (x, 0, 0.17), "bark")
    box((1.4, 0.1, 0.08), (0, -0.5, 0.18), "iron"); box((1.4, 0.1, 0.08), (0, 0.5, 0.18), "iron")
    cyl(0.12, 0.03, (0, -0.25, 0.23), "iron", rot=(90, 0, 0), verts=12)


@model("bld_ferry_dock")
def _():
    box((3.0, 6.0, 0.2), (0, 0, 0.6), "wood")
    for x in (-1.4, 1.4):
        for y in (-2.8, 0, 2.8):
            cyl(0.12, 1.4, (x, y, 0.1), "bark")
    cyl(0.05, 2.2, (1.3, -2.8, 1.8), "wood")
    box((0.5, 0.05, 0.05), (1.05, -2.8, 2.85), "iron")
    ball(0.15, (0.8, -2.8, 2.7), "fire")
    box((1.8, 3.6, 0.6), (-2.6, -0.5, 0.25), "wood", bevel=0.2)
    box((1.4, 3.2, 0.1), (-2.6, -0.5, 0.52), "bark")
    cyl(0.04, 1.6, (-2.6, -1.8, 1.3), "wood")
    ball(0.12, (-2.6, -1.8, 2.15), "fire")
    box((6.5, 7.5, 0.05), (-0.8, 0, -0.2), "water")


@model("bld_capital_hearthfolk")
def _():
    _house(6, 5, 4, "plaster", "roof")
    cyl(2.2, 0.5, (3.4, 0, 2.2), "wood", rot=(0, 90, 0), verts=16)
    for a in range(0, 180, 30):
        box((0.1, 0.4, 4.6), (3.7, 0, 2.2), "bark", rot=(a, 0, 0))
    cyl(0.3, 0.6, (3.2, 0, 2.2), "iron", rot=(0, 90, 0))
    box((2.0, 6.0, 0.05), (4.5, 0, 0.03), "water")
    box((3.5, 3.0, 2.5), (-4.6, -0.5, 1.25), "paper")
    cone(2.4, 1.4, (-4.6, -0.5, 3.2), "roof", verts=4, rot=(0, 0, 45))
    cyl(0.25, 1.5, (-5.5, 0.3, 3.5), "stone2")
    box((1.2, 0.1, 0.5), (-4.6, -2.05, 2.0), "yellow")


@model("bld_capital_mosskin")
def _():
    cyl(1.4, 4.0, (0, 0, 2.0), "stem", r2=1.0, verts=12)
    ball(5.0, (0, 0, 5.0), "mush", scale=(1, 0.75, 0.32))
    ball(3.2, (2.2, 0.5, 2.8), "cloth_p", scale=(0.8, 0.65, 0.22))
    for a in range(0, 360, 40):
        r = math.radians(a)
        box((0.6, 0.15, 0.4), (math.cos(r) * 4.6, math.sin(r) * 3.4, 4.9), "glow", rot=(0, 0, a + 90))
    box((1.2, 0.2, 2.0), (0, -1.45, 1.0), "bark")
    for x, y in ((-2, 2.5), (-3.5, 0), (2.5, -2.4)):
        cyl(0.15, 0.8, (x, y, 6.4), "stem"); ball(0.4, (x, y, 6.9), "white", scale=(1, 1, 0.5))


@model("bld_capital_brassborn")
def _():
    for i in range(3):
        box((10 - i * 2.0, 6 - i * 1.2, 1.0), (0, i * 0.4, 0.5 + i), "stone")
    for x in (-2.6, 2.6):
        box((1.2, 1.2, 6), (x, -2.2, 3), "brass")
    box((6.4, 1.2, 1.0), (0, -2.2, 6.3), "brass")
    box((4.0, 0.2, 4.2), (0, -2.2, 2.1), "iron")
    # the counting engine behind the gate
    for i, r in enumerate((2.2, 1.6, 1.0)):
        cx, cz = -1.5 + i * 2.2, 6.0 + i * 0.6
        cyl(r, 0.4, (cx, 1.5, cz), "brass", rot=(90, 0, 0), verts=12)
        for k in range(8):
            a = math.radians(k * 45)
            box((0.3, 0.42, 0.3), (cx + math.cos(a) * r, 1.5, cz + math.sin(a) * r), "brass")
    box((5.0, 0.4, 0.5), (0, 0.6, 8.7), "glow")


@model("bld_capital_tuskling")
def _():
    box((10, 5, 2.2), (0, 0, 1.1), "mud")
    box((10.6, 3.6, 0.3), (0, -1.3, 3.0), "sod", rot=(40, 0, 0))
    box((10.6, 3.6, 0.3), (0, 1.3, 3.0), "sod", rot=(-40, 0, 0))
    for x in (-5.1, 5.1):
        cone(0.3, 1.2, (x, -2.6, 2.8), "bone", rot=(-30, 0, 0))
    box((1.4, 0.2, 1.8), (0, -2.55, 0.9), "bark")
    cyl(2.2, 0.1, (4.5, -5.0, 0.05), "mud", verts=16)  # mud spring
    cyl(1.6, 0.12, (4.5, -5.0, 0.07), "water", verts=16)
    ball(0.25, (4.5, -5.0, 0.2), "mud")


@model("bld_capital_glimmerfae")
def _():
    cyl(3.0, 4.0, (0, 0, 2.0), "stone2", r2=2.2, verts=9)  # sea stack
    for i, (y, z) in enumerate(((-3.6, 0.6), (-3.2, 2.2), (3.4, 1.4))):
        box((4.0 - i * 0.6, 1.8, 0.2), (1.0 - i, y, z), "wood")
        for x in (-0.6, 1.6):
            cyl(0.1, z + 0.3, (x + 0.6 - i, y, z / 2 - 0.1), "bark")
    cyl(1.0, 7.0, (0, 0, 7.5), "white", r2=0.7, verts=12)
    for z in (5.5, 8.0):
        cyl(1.02 - (z - 4) * 0.04, 0.5, (0, 0, z), "red", verts=12)
    cyl(0.85, 1.0, (0, 0, 11.5), "glow", verts=10)
    cone(1.1, 1.2, (0, 0, 12.6), "red", verts=10)
    box((10, 10, 0.05), (0, 0, -0.05), "water")


@model("bld_vane_warehouse")
def _():
    box((12, 8, 6), (0, 0, 3), "corrugated")
    for x in range(-5, 6):
        box((0.08, 0.1, 5.8), (x, -4.02, 3), "steel")
    cyl(4.1, 12.2, (0, 0, 5.0), "corrugated", rot=(0, 90, 0), verts=16)
    box((5, 0.15, 4.2), (-2.5, -4.08, 2.1), "iron")
    box((1.2, 0.15, 2.2), (3.5, -4.08, 1.1), "vane")
    box((4, 0.2, 2.6), (0, -4.2, 7.2), "white")
    _vane_logo(0, -4.32, 6.8, 6.0)


@model("node_herb")
def _():
    ball(0.3, (0, 0, 0.0), "mud", scale=(1.2, 1.2, 0.35))
    for i in range(7):
        a = math.radians(i * 51)
        box((0.1, 0.02, 0.5), (math.cos(a) * 0.15, math.sin(a) * 0.15, 0.3), "leaf",
            rot=(math.sin(a) * 30, -math.cos(a) * 30, i * 51))
    for x, y in ((0.1, -0.1), (-0.12, 0.05), (0.02, 0.15)):
        ball(0.06, (x, y, 0.58), "white")


@model("node_ore")
def _():
    box((1.3, 0.9, 0.8), (0, 0, 0.35), "rock", bevel=0.2, rot=(0, 0, 10))
    box((0.8, 0.7, 0.5), (0.25, 0.15, 0.8), "rock", bevel=0.15, rot=(0, 15, -10))
    for x, z, a in ((-0.35, 0.45, 20), (0.05, 0.6, -15), (0.4, 0.95, 30)):
        box((0.35, 0.08, 0.12), (x, -0.46, z), "gold", rot=(0, a, 0))


# ---------- build ----------

def clear():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    PARTS.clear()


def build(name):
    clear()
    M[name]()
    meshes = [o for o in PARTS if o.type == "MESH"]
    empties = [o for o in PARTS if o.type == "EMPTY"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        for mod in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    body = bpy.context.active_object
    body.name = name
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    for e in empties:
        e.parent = body
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + ".glb"), export_format="GLB", use_selection=True)
    return body


unknown = [n for n in (ONLY or []) if n not in M]
if unknown:
    print("BLOCKOUTS unknown names:", ", ".join(unknown))
names, kept = [], []
for n in (ONLY or list(M)):
    if n not in M:
        continue
    path = os.path.join(OUT, n + ".glb")
    if not FORCE and os.path.exists(path) and not is_blockout_glb(path):
        kept.append(n)      # a finished model owns this name now
        continue
    build(n)
    names.append(n)
print("BLOCKOUTS", len(names), "built ->", OUT)
if kept:
    print("BLOCKOUTS kept", len(kept), "finished models untouched (--force overwrites them):", " ".join(kept))

# ---------- contact sheet (of what was built this run) ----------
if SHEET and not names:
    print("BLOCKOUTS no sheet: nothing was built (use --out <dir> to build blockouts beside the finished models)")
if SHEET and names:
    clear()
    groups = [
        ("hero_", "staff_", "customer_"),
        ("mon_",),
        ("boss_",),
        ("rock_", "node_"),
        ("good_", "loot_"),
        ("fix_",),
        ("dun_",),
        ("town_", "bld_"),
    ]
    rows_named = [[n for n in names if n.startswith(g)] for g in groups]
    missing = [n for n in names if not any(n in r for r in rows_named)]
    if missing:
        rows_named.append(missing)
    # goods are tiny and buildings huge: rescale them on the sheet so everything reads
    scale_for = {"good": 4.0, "town": 0.5, "bld": 0.5}
    TILT = math.radians(35)  # camera pitch from straight down
    C, S = math.cos(TILT), math.sin(TILT)
    WRAP = 46.0              # max row width in metres before wrapping
    GAP_X, GAP_V, LABEL = 0.8, 0.9, 0.38

    def screen_v(o):
        """Screen-up extent of a mesh at its current place (camera up = (0, cos, sin))."""
        vs = [(o.matrix_world @ v.co) for v in o.data.vertices]
        return min(p.y * C + p.z * S for p in vs), max(p.y * C + p.z * S for p in vs), vs

    items = []  # (row_index, obj, label, w, label_w)
    for ri, row in enumerate(rows_named):
        for n in row:
            bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, n + ".glb"))
            o = [ob for ob in bpy.context.selected_objects if ob.type == "MESH"][0]
            s = scale_for.get(n.split("_")[0], 1.0)
            o.scale = (s, s, s)
            bpy.context.view_layer.update()
            bpy.ops.object.text_add(location=(0, 0, 0.01))
            t = bpy.context.active_object
            t.data.body = n if s == 1.0 else "%s  (x%g)" % (n, s)
            t.data.size = LABEL
            t.data.materials.append(mat("black"))
            bpy.context.view_layer.update()
            items.append((ri, o, t))

    # wrap groups into rows no wider than WRAP
    rows, cur, cur_w, last_ri = [], [], 0.0, None
    for ri, o, t in items:
        vs = [(o.matrix_world @ v.co) for v in o.data.vertices]
        w = max(max(p.x for p in vs) - min(p.x for p in vs), t.dimensions.x)
        if cur and (ri != last_ri or cur_w + w > WRAP):
            rows.append(cur); cur, cur_w = [], 0.0
        cur.append((o, t, w)); cur_w += w + GAP_X; last_ri = ri
    if cur:
        rows.append(cur)

    v_top = 0.0
    all_x, all_v = [], []
    for row in rows:
        # first lay the row out at y=0 to measure it, then slide it so its top meets v_top
        x = 0.0
        tops = []
        for o, t, w in row:
            vs = [(o.matrix_world @ v.co) for v in o.data.vertices]
            minx, maxx = min(p.x for p in vs), max(p.x for p in vs)
            o.location.x += x + (w - (maxx - minx)) / 2 - minx
            bpy.context.view_layer.update()
            vmin, vmax, _ = screen_v(o)
            tops.append(vmax)
            x += w + GAP_X
        dy = (v_top - max(tops)) / C
        row_bottom = v_top
        for o, t, w in row:
            o.location.y += dy
            bpy.context.view_layer.update()
            vmin, vmax, vs = screen_v(o)
            minx = min(p.x for p in vs)
            # label flat on the floor under the model (no shadow); text grows +Y from its baseline
            base_v = vmin - 0.12 - LABEL * C
            t.location = (minx + (max(p.x for p in vs) - minx) / 2 - t.dimensions.x / 2, base_v / C, 0.01)
            row_bottom = min(row_bottom, base_v - 0.1)
            all_x += [minx, max(p.x for p in vs), t.location.x, t.location.x + t.dimensions.x]
            all_v += [vmin, vmax, base_v]
        v_top = row_bottom - GAP_V

    x0, x1 = min(all_x) - 0.8, max(all_x) + 0.8
    v0, v1 = min(all_v) - 0.8, max(all_v) + 0.8
    cx, cv = (x0 + x1) / 2, (v0 + v1) / 2
    bpy.ops.mesh.primitive_plane_add(size=1, location=(cx, cv / C, -0.02))
    pl = bpy.context.active_object
    pl.scale = (x1 - x0 + 20, (v1 - v0) / C + 40, 1)
    pl.data.materials.append(mat("white"))

    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "MATERIAL"
    sc.display.shading.show_shadows = True
    sc.display.shading.show_cavity = True
    hw, vh = x1 - x0, v1 - v0
    sc.render.resolution_x = 3200
    sc.render.resolution_y = int(3200 * vh / hw)
    bpy.ops.object.camera_add()
    cam = bpy.context.active_object
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = max(hw, vh)
    cam.data.clip_end = 500
    cam.rotation_euler = (TILT, 0, 0)
    dist = 80
    cam.location = (cx, cv / C - dist * S, dist * C)
    sc.camera = cam
    sc.render.filepath = os.path.join(ROOT, "docs", "blockout-sheet.png")
    bpy.ops.render.render(write_still=True)
    print("SHEET", sc.render.filepath, sc.render.resolution_x, sc.render.resolution_y)
