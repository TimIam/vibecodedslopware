"""What is for sale: one model per good (good_<id>), about 0.2 m across and 0.25 to 0.3 m tall, and the generic packs
(good_gen_*) for everything else, whose `tint` part takes the thing's own colour in the game.

A good is a dozen pixels wide on a shelf, so each one is a silhouette and two colours first (a jar of green, a red fan
of peppers, a chest with teeth) and a label second: the labels are cells of js/shop-labels.js and pay off when you
zoom in. At most three materials each: stock is drawn instanced."""
from shopkit import *
import shopkit

L = label


def pack(name, a="#ffffff", b="#ffffff", kind_a=None):
    sculta(name, {"a1a1a1": a, "b2b2b2": b})


def wrap(cell, r, z0, z1, verts=14):
    cyl(r, z1 - z0, (0, 0, (z0 + z1) / 2), None, verts=verts, kind=L(cell, "c"))


def jar(cell, body, lid, r=0.0925, z0=0.045, z1=0.142):
    pack("pk_jar", body, lid)
    wrap(cell, r, z0, z1)


def bottle(cell, body, cap, z0=0.035, z1=0.135):
    pack("pk_bottle", body, cap)
    wrap(cell, 0.0625, z0, z1, 12)


def carton(cell, w, d, h, side, top=None, mode="f"):
    box((w, d, h), (0, 0, h / 2), side, bevel=0.005, grad=0.15)
    box((w * 0.985, 0.004, h * 0.985), (0, -d / 2 - 0.001, h / 2), None, bevel=0, kind=L(cell))
    with xf(rot=(0, 0, 90)):
        box((d * 0.95, 0.004, h * 0.985), (0, -w / 2 - 0.001, h / 2), None, bevel=0, kind=L(cell))
    if top:
        box((w * 0.98, d * 0.3, 0.006), (0, 0, h + 0.002), top, bevel=0, grad=0)


def patch(cell, r, z0, z1, arc=100, r2=None, n=9):
    """A label stuck on the front of something round."""
    r2 = r if r2 is None else r2
    bm = bmesh.new()
    rows = [[bm.verts.new((q * math.sin(math.radians(arc * (i / n - 0.5))), -q * math.cos(math.radians(arc * (i / n - 0.5))), z)) for i in range(n + 1)] for q, z in ((r, z0), (r2, z1), (r2 - 0.004, z1), (r - 0.004, z0))]
    for a, b in zip(rows, rows[1:] + rows[:1]):
        for i in range(n):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    for i in (0, n):
        bm.faces.new([q[i] for q in rows])
    shopkit._emit(bm, (0, 0, 0), None, None, L(cell), 0.05)


def sack(cell, col, top, tie=None):
    """A stuffed sack: flat enough in front to carry its print, soft at the corners, rolled shut."""
    prof = [(0.86, 0.8, 0.0), (1.0, 1.0, 0.03), (1.04, 1.1, 0.1), (1.0, 1.02, 0.17), (0.9, 0.72, 0.215), (0.84, 0.36, 0.236)]
    bm = bmesh.new()
    n = 24
    def pt(kx, ky, z, i):
        a = 2 * math.pi * (i + 0.5) / n
        c, q = math.cos(a), math.sin(a)
        e = 0.42
        return (0.094 * kx * math.copysign(abs(c) ** e, c), 0.062 * ky * math.copysign(abs(q) ** e, q), z)
    rows = [[bm.verts.new(pt(kx, ky, z, i)) for i in range(n)] for kx, ky, z in prof]
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(list(reversed(rows[0]))); bm.faces.new(rows[-1])
    shopkit._emit(bm, (0, 0, 0), None, col, "o", 0.25)
    bm = bmesh.new()                                                                # the print, bulging with it
    rows = [[bm.verts.new((sx * w, -y, z)) for sx in (-1, 1)] for w, y, z in ((0.072, 0.061, 0.018), (0.076, 0.0695, 0.1), (0.074, 0.065, 0.17), (0.07, 0.054, 0.204))]
    bk = [[bm.verts.new((v.co.x, v.co.y + 0.012, v.co.z)) for v in r] for r in rows]
    for a, b in zip(rows, rows[1:]):
        bm.faces.new((a[0], a[1], b[1], b[0]))
    for a, b in zip(bk, bk[1:]):
        bm.faces.new((a[1], a[0], b[0], b[1]))
        i = bk.index(a)
        bm.faces.new((rows[i][1], a[1], b[1], rows[i + 1][1])); bm.faces.new((a[0], rows[i][0], rows[i + 1][0], b[0]))
    bm.faces.new((rows[0][1], rows[0][0], bk[0][0], bk[0][1])); bm.faces.new((rows[-1][0], rows[-1][1], bk[-1][1], bk[-1][0]))
    shopkit._emit(bm, (0, 0, 0), None, None, L(cell), 0.08)
    box((0.168, 0.046, 0.044), (0, 0, 0.256), top, bevel=0.012)
    if tie:
        box((0.172, 0.05, 0.012), (0, 0, 0.238), tie, bevel=0, grad=0)


def basket(col="#c89858", rim="#e4c088"):
    lathe([(0, 0), (0.084, 0), (0.1, 0.03), (0.108, 0.036), (0.103, 0.044), (0.111, 0.068), (0.118, 0.075), (0.112, 0.084), (0.119, 0.1), (0.112, 0.112), (0.096, 0.106), (0.092, 0.08), (0, 0.08)], (0, 0, 0), col, verts=10, grad=0.35)


def shroom(x, y, z, r, cap, stem="#f6e8cc", spots=2, lean=(0, 0), seg=9):
    with xf((x, y, z), (lean[0], lean[1], 0)):
        cyl(r * 0.34, r * 1.0, (0, 0, -r * 0.35), stem, verts=6, r2=r * 0.3)
        lathe([(0, -0.02 * r), (r * 0.9, -0.05 * r), (r, 0.12 * r), (r * 0.82, 0.5 * r), (r * 0.45, 0.76 * r), (0, 0.84 * r)], (0, 0, 0), cap, verts=seg, kind="s", grad=0.3)
        for k in range(spots):
            a = 2.1 * k + x * 40 - 1.2
            ball(r * 0.2, (math.cos(a) * r * 0.45, math.sin(a) * r * 0.45, r * 0.66), "#fff6e2", scale=(1, 1, 0.45), seg=4, grad=0)


def pepper(col="#e02a18", leaf="#3f8a3a", k=1.0):
    tube([(0, 0, 0), (0.006, 0, 0.03 * k), (0.02, 0, 0.09 * k), (0.022, 0, 0.15 * k), (0.012, 0, 0.19 * k)], [0.004, 0.019, 0.034, 0.041, 0.022], col, verts=6, kind="s", grad=0.4)
    lathe([(0, 0), (0.034, -0.012), (0.024, 0.008), (0, 0.014)], (0.013, 0, 0.188 * k), leaf, verts=5)
    tube([(0.012, 0, 0.19 * k), (0.014, 0, 0.22 * k), (0.03, 0, 0.238 * k)], 0.006, leaf, verts=4)


# ---------------------------------------------------------------- the goods
@model("good_slime_jelly")
def _():
    jar("slime_jelly", "#74d83a", "#c8402f")
    ball(0.062, (0, 0, 0.236), "#a8f060", scale=(1, 1, 0.42), seg=10, kind="s")       # it is trying to leave
    ball(0.02, (0.05, -0.05, 0.226), "#a8f060", scale=(1, 1, 1.5), seg=6, kind="s")
    for x in (-0.02, 0.024):
        ball(0.009, (x, -0.046, 0.252), "#1c2a14", seg=5, grad=0)


@model("good_bat_wings")
def _():
    # a pair of wings standing in a paper tray, like fried chicken but offended
    box((0.21, 0.13, 0.1), (0, 0, 0.05), "#ffb030", bevel=0.004, taper=(1.08, 1.12), grad=0.2)
    box((0.206, 0.006, 0.096), (0, -0.069, 0.05), None, rot=(3.5, 0, 0), bevel=0, kind=L("bat_wings"))
    wing = [(0, 0), (0.02, 0.09), (0.1, 0.165), (0.112, 0.1), (0.128, 0.05), (0.098, 0.052), (0.092, 0.01), (0.066, 0.028), (0.05, -0.02), (0.03, 0.0)]
    for s, c, y in ((1, "#8a62bc", -0.012), (-1, "#7450a4", 0.02)):
        with xf((s * 0.004, y, 0.115), (-14, s * 6, s * 4), (s * 1.12, 1, 1.12)):
            plate(wing, 0.013, (0, 0, 0), c, axis="y", grad=0.45, bevel=0.003)
            for a, b in (((0.004, 0.0), (0.02, 0.09)), ((0.02, 0.09), (0.1, 0.165)), ((0.02, 0.09), (0.098, 0.052)), ((0.02, 0.09), (0.066, 0.028))):
                tube([(a[0], -0.008, a[1]), (b[0], -0.008, b[1])], [0.009, 0.004], "#f0c8a0" if a[1] == 0 else "#4a2f6a", verts=4)
    for x in (-0.05, 0.055):
        ball(0.03, (x, 0.0, 0.106), "#c87a3a", scale=(1, 1, 0.8), seg=6)


@model("good_mushroom_caps")
def _():
    basket()
    for x, y, z, r, c, l in ((-0.05, -0.035, 0.128, 0.05, "#d63a26", (12, -14)), (0.05, -0.04, 0.126, 0.047, "#e04a30", (14, 14)), (0.045, 0.045, 0.13, 0.048, "#c8321f", (-14, 12)), (-0.045, 0.045, 0.13, 0.046, "#d63a26", (-14, -10)), (0, 0, 0.17, 0.062, "#ea5236", (4, 2))):
        shroom(x, y, z, r, c, lean=l, spots=2 if r > 0.06 else 1, seg=10 if r > 0.06 else 8)


@model("good_bone_meal")
def _():
    sack("bone_meal", "#ead9b0", "#a83c30", "#fff0d0")
    for s in (-1, 1):                                                              # a bone through the roll
        tube([(0, -0.034, 0.262), (s * 0.075, -0.036, 0.27)], 0.011, "#fff6e0", verts=5, grad=0)
        for dz in (-0.011, 0.012):
            ball(0.0145, (s * 0.08, -0.036, 0.27 + dz), "#fff6e0", seg=5, grad=0)


@model("good_ecto_soda")
def _():
    bottle("ecto_soda", "#58f0dc", "#f0c040")
    ball(0.016, (0.034, -0.03, 0.19), "#d8fff8", seg=5, kind="s", grad=0)
    # a wisp getting out under the cap
    tube([(0.03, 0, 0.28), (0.055, 0, 0.292), (0.05, 0, 0.318), (0.075, 0, 0.335)], [0.012, 0.015, 0.011, 0.002], "#c8fff4", verts=5, kind="s", grad=0)


@model("good_dragon_pepper")
def _():
    sculta("pk_crate")
    for x, y, lx, ly, t, k in ((-0.064, 0.015, 6, -24, 10, 1.0), (0.052, 0.02, 4, 22, 170, 1.02), (-0.012, -0.03, 16, -5, 60, 0.94), (0.0, 0.045, -8, 5, 250, 1.12)):
        with xf((x, y, 0.03), (lx, ly, t)):
            pepper(("#e02a18", "#ee4a1c", "#d8201a", "#f0641e")[int(k * 50) % 4], k=k)
    box((0.13, 0.006, 0.062), (0, -0.09, 0.041), None, bevel=0, kind=L("dragon_pepper"))


@model("good_mimic_teeth")
def _():
    sculta("pk_chest")
    box((0.17, 0.11, 0.008), (0, 0, 0.086), "#7a1428", bevel=0.0, grad=0)
    for i in range(6):
        cone(0.014, 0.042, (-0.075 + i * 0.03, -0.06, 0.104), "#fff8e6", verts=4, grad=0)
    box((0.07, 0.13, 0.016), (0.012, -0.055, 0.096), "#f05a78", bevel=0.007, rot=(-7, 0, 6), grad=0.1)
    with xf((0, 0.07, 0.087), (-50, 0, 0)):
        sculta("pk_chest_lid")
        box((0.176, 0.12, 0.006), (0, -0.07, -0.002), "#7a1428", bevel=0, grad=0)
        for i in range(6):
            cone(0.014, 0.042, (-0.075 + i * 0.03, -0.128, -0.02), "#fff8e6", verts=4, rot=(180, 0, 0), grad=0)
        for x in (-0.042, 0.042):
            ball(0.024, (x, -0.136, 0.048), "#fff0a0", seg=8, kind="s", grad=0)
            ball(0.01, (x + 0.004, -0.156, 0.05), "#2a1010", seg=5, grad=0)
    box((0.1, 0.005, 0.062), (0, -0.0755, 0.036), None, bevel=0, kind=L("mimic_teeth"))


@model("good_rat_tails")
def _():
    # a dozen, tied like asparagus
    r = random.Random(4)
    for i in range(12):
        a = i * 2.4
        q = 0.05 * math.sqrt((i + 0.6) / 12)
        x, y = q * math.cos(a), q * math.sin(a)
        c = r.uniform(0.7, 1.5)
        tube([(x, y, 0.0), (x * 1.0, y, 0.13), (x * 1.9, y * 1.9, 0.21 + 0.02 * r.random()), (x * 2.6 + 0.02 * c, y * 2.4, 0.25 + 0.03 * r.random())], [0.015, 0.0125, 0.008, 0.002], ("#e89098", "#d87c88", "#f0a4a4")[i % 3], verts=5, grad=0.2)
    cyl(0.069, 0.075, (0, 0, 0.085), None, verts=12, kind=L("rat_tails", "c"))
    torus(0.066, 0.009, (0, 0, 0.142), "#c8402f", seg=12, verts=4)
    ball(0.018, (0.02, -0.07, 0.142), "#c8402f", seg=5)


@model("good_flour_sacks")
def _():
    sack("flour_sacks", "#fbf5e6", "#3a6ab0", "#fbf5e6")


@model("good_crow_eggs")
def _():
    # a grey carton with the lid up; six eggs with opinions
    box((0.215, 0.145, 0.055), (0, 0, 0.0275), "#9a94a0", bevel=0.01, taper=(1.04, 1.06))
    for i in range(3):
        for j in range(2):
            ball(0.036, (-0.068 + i * 0.068, -0.034 + j * 0.068, 0.072), ("#5a78a8", "#6a8ab8", "#4c6898")[(i + j) % 3], scale=(0.88, 0.88, 1.25), seg=8, kind="s", grad=0.3)
            ball(0.007, (-0.068 + i * 0.068 + 0.012, -0.034 + j * 0.068 - 0.018, 0.1), "#20283c", seg=4, grad=0)
    with xf((0, 0.072, 0.06), (14, 0, 0)):
        box((0.215, 0.018, 0.14), (0, 0, 0.07), "#aaa4b0", bevel=0.007)
        box((0.2, 0.005, 0.125), (0, -0.011, 0.07), None, bevel=0, kind=L("crow_eggs"))


@model("good_honeycomb")
def _():
    # a slab of comb on a board, dripping
    box((0.22, 0.15, 0.02), (0, 0, 0.01), "#8a5a34", bevel=0.005)
    with xf((0, 0.03, 0.02), (-16, 0, 0)):
        box((0.19, 0.045, 0.2), (0, 0, 0.1), "#f0a020", bevel=0.01, kind="s", grad=0.35)
        for r in range(4):
            for k in range(4 - r % 2):
                x = -0.066 + k * 0.044 + (r % 2) * 0.022
                cyl(0.021, 0.008, (x, -0.024, 0.036 + r * 0.043), "#a85a10" if (r + k) % 3 else "#ffcf50", rot=(90, 0, 0), verts=-6, kind="s", grad=0)
    for x, h in ((-0.07, 0.05), (0.02, 0.07), (0.07, 0.035)):
        tube([(x, 0.0, h + 0.02), (x, -0.022, h * 0.6 + 0.02), (x, -0.045, 0.024)], [0.012, 0.014, 0.013], "#ffc030", verts=6, kind="s", grad=0)
    box((0.13, 0.005, 0.045), (0.03, -0.074, 0.028), None, rot=(-14, 0, 0), bevel=0, kind=L("honeycomb"))


@model("good_spore_flour")
def _():
    sack("spore_flour", "#d8c2ea", "#7a4ab0", "#f2e6ff")
    shroom(0.03, -0.01, 0.306, 0.044, "#9a62d0", spots=2, seg=9)
    shroom(-0.045, 0.0, 0.292, 0.029, "#b888e8", spots=1, seg=8)


@model("good_gear_grease")
def _():
    pack("pk_tin", "#3a6488", "#c8d0dc")
    wrap("gear_grease", 0.0805, 0.03, 0.175)
    ball(0.068, (0, 0, 0.2), "#5a5a3a", scale=(1, 1, 0.42), seg=9, kind="s")
    tube([(0.02, 0, 0.2), (0.05, 0.02, 0.3)], [0.008, 0.01], "#e8a63a", verts=5)
    ball(0.02, (0.053, 0.022, 0.305), "#e8a63a", seg=6)
    ball(0.02, (0.06, -0.062, 0.18), "#5a5a3a", scale=(0.8, 0.8, 1.8), seg=6, kind="s")


@model("good_clockwork_springs")
def _():
    # the box did not survive being opened
    box((0.19, 0.13, 0.13), (0, 0, 0.065), "#dcb868", bevel=0.004)
    box((0.184, 0.005, 0.124), (0, -0.067, 0.065), None, bevel=0, kind=L("clockwork_springs"))
    box((0.17, 0.11, 0.006), (0, 0, 0.131), "#4a3420", bevel=0, grad=0)
    for x, y, h, lean, c, n in ((-0.045, 0.0, 0.1, -4, "#e8eef8", 3), (0.045, 0.01, 0.14, 4, "#ffb060", 4)):
        pts = []
        for k in range(n * 9 + 1):
            a = k / 9 * 2 * math.pi
            t = k / (n * 9)
            pts.append((x + 0.034 * math.cos(a) + lean * 0.0035 * t * t * 3, y + 0.034 * math.sin(a), 0.13 + h * t))
        tube(pts, 0.009, c, verts=4, kind="s", grad=0)
        ball(0.021, (x + lean * 0.0105, y, 0.15 + h), "#e04030", seg=5, grad=0)


@model("good_truffles")
def _():
    basket("#9a6c40")
    for x, y, z, r in ((-0.05, -0.035, 0.12, 0.05), (0.052, -0.03, 0.12, 0.048), (0.0, 0.048, 0.125, 0.052), (0.005, -0.01, 0.17, 0.05)):
        ico(r, (x, y, z), "#5a3c2c", scale=(1, 1, 0.86), sub=1, rot=(x * 900, y * 700, 0), grad=0.35)
        ico(r * 0.5, (x + 0.02, y - r * 0.62, z + 0.012), "#7a563c", sub=1, rot=(y * 900, 0, 30), grad=0.2)
    with xf((0.02, -0.03, 0.212), (28, 0, 0)):                                      # one cut, to show the marbling
        cyl(0.036, 0.012, (0, 0, 0), "#e8c8a0", verts=9, grad=0)
        for a in (20, 80, 140):
            box((0.06, 0.005, 0.003), (0, 0, 0.0065), "#8a5a40", rot=(0, 0, a), bevel=0, grad=0)
    patch("truffles", 0.115, 0.014, 0.078, 74, 0.123)


@model("good_thorn_jerky")
def _():
    # a peg bag with strips sticking out of the top
    box((0.18, 0.06, 0.21), (0, 0, 0.105), "#d8643a", bevel=0.012, taper=(0.98, 0.5), grad=0.15)
    box((0.166, 0.006, 0.2), (0, -0.027, 0.105), None, rot=(-3.5, 0, 0), bevel=0, kind=L("thorn_jerky"))
    for x, h, a, c in ((-0.05, 0.075, -10, "#8a3420"), (-0.012, 0.1, 5, "#a8442a"), (0.028, 0.08, -4, "#7a2c1a"), (0.06, 0.062, 14, "#98402a")):
        box((0.032, 0.012, h), (x, 0, 0.205 + h / 2), c, rot=(0, a, 0), bevel=0.004, grad=0.2)
    for x in (-0.07, 0.07):
        cone(0.007, 0.03, (x, 0, 0.22), "#f0e0b8", verts=4, grad=0)


@model("good_glow_nectar")
def _():
    # a jar with a light on inside
    lathe([(0, 0), (0.066, 0), (0.08, 0.02), (0.082, 0.13), (0.066, 0.17), (0.056, 0.18), (0.056, 0.2), (0, 0.2)], (0, 0, 0), "#ffe95a", verts=12, kind=glow("#ffd83a", 1.0))
    wrap("glow_nectar", 0.0845, 0.035, 0.115, 12)
    cyl(0.066, 0.028, (0, 0, 0.212), "#c88a3a", verts=12, bevel=0.005)
    ball(0.022, (0, 0, 0.234), "#e8b060", seg=6)
    for s in (-1, 1):
        plate([(0, 0), (0.05, 0.03), (0.062, 0.008), (0.03, -0.012)], 0.004, (s * 0.006, 0.01, 0.245), "#d8fff0", rot=(20, 0, 0 if s > 0 else 180), grad=0)


@model("good_lantern_oil")
def _():
    # a tin can with a spout and a wire handle
    box((0.16, 0.1, 0.19), (0, 0, 0.095), "#e05032", bevel=0.008, grad=0.2)
    box((0.148, 0.005, 0.178), (0, -0.0515, 0.095), None, bevel=0, kind=L("lantern_oil"))
    box((0.15, 0.09, 0.012), (0, 0, 0.194), "#3a2a30", bevel=0.004)
    tube([(0.045, 0, 0.19), (0.05, 0, 0.225), (0.088, 0, 0.265)], [0.022, 0.015, 0.009], "#e8c060", verts=7, kind="s")
    tube([(-0.065, 0, 0.198), (-0.062, 0, 0.245), (-0.015, 0, 0.25), (-0.008, 0, 0.198)], 0.008, "#d8dce4", verts=5, kind="s", grad=0)
    with xf(rot=(0, 0, 90)):
        box((0.06, 0.004, 0.09), (0, -0.081, 0.1), "#ffd060", bevel=0, grad=0)


@model("good_kelp_crisps")
def _():
    # a pillow bag, full of air as is traditional
    body = [(0.0, 0.0), (0.02, 0.03), (0.048, 0.09), (0.05, 0.15), (0.026, 0.215), (0.0, 0.245)]
    bm = bmesh.new()
    rows = []
    for yy, z in body:
        w = 0.098 - 0.006 * math.sin(z / 0.245 * math.pi)
        d = max(yy, 0.003)
        rows.append([bm.verts.new((x * w, math.sin((x + 1) / 2 * math.pi) * -d if s < 0 else math.sin((x + 1) / 2 * math.pi) * d, z)) for s, xs in ((-1, (-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75)), (1, (1, 0.75, 0.5, 0.25, 0, -0.25, -0.5, -0.75))) for x in xs])
    for a, b in zip(rows, rows[1:]):
        for i in range(16):
            j = (i + 1) % 16
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(list(reversed(rows[0]))); bm.faces.new(rows[-1])
    shopkit._emit(bm, (0, 0, 0.014), None, None, L("kelp_crisps"), 0.08)
    for z in (0.007, 0.267):
        box((0.198, 0.01, 0.018), (0, 0, z), "#ffe070", bevel=0.003, grad=0)
    for x, a in ((-0.03, -14), (0.04, 10)):
        plate([(0, 0), (0.02, 0.03), (0.008, 0.06), (0.018, 0.085), (-0.012, 0.06), (-0.004, 0.03)], 0.006, (x, 0.0, 0.262), "#4fb868", axis="y", rot=(0, a, 0), grad=0.1)


@model("good_sea_salt")
def _():
    # a blue drum with a pouring spout and a heap that got out
    cyl(0.08, 0.2, (0, 0, 0.1), "#2f6ab8", verts=14, bevel=0.005)
    wrap("sea_salt", 0.0815, 0.02, 0.18)
    cyl(0.074, 0.01, (0, 0, 0.203), "#f4f8ff", verts=14)
    box((0.045, 0.03, 0.04), (0.02, -0.03, 0.222), "#e8eef8", rot=(38, 0, 0), bevel=0.004)
    cone(0.05, 0.05, (-0.012, 0.018, 0.23), "#ffffff", verts=9, grad=0.05)
    for x, y in ((-0.03, -0.03), (0.01, 0.05), (0.05, 0.02)):
        box((0.013, 0.013, 0.013), (x, y, 0.214), "#e8f4ff", rot=(20, 30, x * 900), bevel=0, grad=0)


@model("good_fae_gossamer")
def _():
    # a spool of thread that floats a little off its card
    cyl(0.075, 0.02, (0, 0, 0.01), "#fff0d8", verts=12, bevel=0.005)
    lathe([(0, 0.02), (0.045, 0.02), (0.066, 0.05), (0.072, 0.1), (0.066, 0.15), (0.045, 0.18), (0, 0.18)], (0, 0, 0), "#d8a8ff", verts=12, kind="s", grad=0.2)
    for k in range(1, 4):
        torus(0.071 - abs(k - 2) * 0.004, 0.005, (0, 0, 0.055 + k * 0.022), "#f4dcff", rot=(6 if k % 2 else -6, 0, 0), seg=9, verts=3, kind="s", grad=0)
    cyl(0.075, 0.02, (0, 0, 0.19), "#fff0d8", verts=12, bevel=0.005)
    cyl(0.012, 0.03, (0, 0, 0.212), "#c89858", verts=6)
    for s in (-1, 1):                                                              # the moth is part of the deal
        plate([(0, 0), (0.05, 0.045), (0.078, 0.02), (0.05, -0.006), (0.055, -0.035), (0.02, -0.028)], 0.005, (s * 0.004, -0.02, 0.246), "#fff4b8" if s > 0 else "#ffe890", rot=(30, 0, 0) if s > 0 else (-30, 0, 180), grad=0)
    patch("fae_gossamer", 0.08, 0.075, 0.135, 96)


@model("good_woodland_honey")
def _():
    # a bee skep with a label
    lathe([(0, 0), (0.09, 0), (0.1, 0.02), (0.096, 0.045), (0.1, 0.06), (0.09, 0.09), (0.093, 0.105), (0.078, 0.135), (0.078, 0.15), (0.056, 0.175), (0.054, 0.188), (0.026, 0.206), (0, 0.21)], (0, 0, 0), "#f0b03a", verts=12, kind="s", grad=0.3)
    patch("woodland_honey", 0.106, 0.026, 0.1, 84, 0.1)
    tube([(0, 0, 0.2), (0.012, 0, 0.27)], [0.007, 0.008], "#a86a38", verts=5)
    for k in range(4):
        cyl(0.022 - abs(k - 1.5) * 0.004, 0.009, (0.002, 0, 0.222 + k * 0.013), "#c88848", verts=8)
    ball(0.016, (0.06, -0.04, 0.2), "#ffd23a", scale=(1.3, 1, 1), seg=6)
    ball(0.01, (0.078, -0.04, 0.2), "#2a1a10", seg=5, grad=0)


@model("good_contraband_candy")
def _():
    # brown paper, string, one sweet escaping
    box((0.2, 0.14, 0.13), (0, 0, 0.065), "#c89a64", bevel=0.007)
    box((0.194, 0.004, 0.12), (0, -0.071, 0.065), None, bevel=0, kind=L("contraband_candy"))
    box((0.012, 0.148, 0.138), (0.06, 0, 0.066), "#f4ecd8", bevel=0, grad=0)
    box((0.208, 0.012, 0.138), (0, 0.02, 0.066), "#f4ecd8", bevel=0, grad=0)
    with xf((-0.03, -0.01, 0.17), (0, -18, 24)):
        ball(0.04, (0, 0, 0), "#f83a8a", scale=(1.1, 1, 1), seg=9, kind="s")
        for s in (-1, 1):
            cone(0.034, 0.05, (s * 0.062, 0, 0), "#ff9cc8", rot=(0, -90 * s, 0), verts=6, kind="s")
        for a in (-14, 14):
            box((0.007, 0.082, 0.082), (a * 0.001, 0, 0), "#ffe0ee", rot=(0, a, 0), bevel=0.0, grad=0)
    ball(0.028, (0.058, 0.02, 0.158), "#38c8b0", seg=8, kind="s")


@model("good_grey_lint")
def _():
    # sold in the trouser pocket it was found in
    plate([(-0.09, 0.2), (-0.085, 0.05), (-0.06, 0.012), (0, 0), (0.06, 0.012), (0.085, 0.05), (0.09, 0.2)], 0.075, (0, 0, 0), "#5a6a9a", axis="y", grad=0.25, bevel=0.012)
    box((0.186, 0.082, 0.022), (0, 0, 0.195), "#7a8ab8", bevel=0.005)
    for x, z, r in ((-0.045, 0.225, 0.045), (0.04, 0.23, 0.048), (0, 0.255, 0.042)):
        ico(r, (x, 0, z), "#d0ccdc", sub=1, scale=(1, 0.8, 0.8), rot=(x * 800, 20, 0), grad=0.3)
    box((0.125, 0.004, 0.08), (0, -0.0395, 0.1), None, bevel=0, kind=L("grey_lint"))


@model("good_orchard_cider")
def _():
    # a stone jug with a cork and a tired apple
    lathe([(0, 0), (0.07, 0), (0.086, 0.02), (0.088, 0.1), (0.07, 0.155), (0.03, 0.195), (0.026, 0.22), (0.034, 0.228), (0, 0.228)], (0, 0, 0), "#c87a40", verts=12, kind="s", grad=0.35)
    wrap("orchard_cider", 0.0895, 0.03, 0.105, 12)
    cyl(0.02, 0.036, (0, 0, 0.238), "#e8cf98", verts=7)
    tube([(0.028, 0, 0.21), (0.075, 0, 0.21), (0.085, 0, 0.17), (0.07, 0, 0.14)], 0.01, "#a85f2e", verts=5, kind="s")
    ball(0.03, (-0.08, -0.06, 0.028), "#d8502c", scale=(1, 1, 0.86), seg=7, kind="s")
    box((0.018, 0.012, 0.004), (-0.072, -0.06, 0.058), "#8a9a3a", rot=(0, 20, 30), bevel=0, grad=0)


@model("good_dust_fluff")
def _():
    # adopted: a carrier box with a window and two ears
    box((0.19, 0.14, 0.13), (0, 0, 0.065), "#8a6ab0", bevel=0.008)
    box((0.13, 0.004, 0.122), (0, -0.071, 0.066), None, bevel=0, kind=L("dust_fluff"))
    for x, y, z, r in ((0, 0, 0.155, 0.062), (-0.045, 0.01, 0.142, 0.045), (0.05, 0.01, 0.145, 0.046)):
        ico(r, (x, y, z), "#d0c4dc", sub=1, rot=(x * 900, 30, 10), grad=0.25)
    for s in (-1, 1):
        ball(0.02, (s * 0.026, 0.0, 0.235), "#d8cce4", scale=(0.8, 0.55, 2.2), seg=6, rot=(0, s * 12, 0))
        ball(0.0085, (s * 0.02, -0.057, 0.172), "#1c1420", seg=5, grad=0)
    ball(0.007, (0, -0.063, 0.158), "#f08898", seg=4, grad=0)


@model("good_frost_cream")
def _():
    # a tub, a scoop far too big for it
    lathe([(0, 0), (0.066, 0), (0.088, 0.12), (0.094, 0.122), (0.094, 0.135), (0, 0.135)], (0, 0, 0), "#e4f6ff", verts=14)
    lathe([(0.0705, 0.01), (0.0885, 0.112)], (0, 0, 0), None, verts=14, kind=L("frost_cream", "c"))
    ball(0.078, (0, 0, 0.17), "#f4fbff", scale=(1, 1, 0.86), seg=11, kind="s", grad=0.25)
    ball(0.05, (0.028, -0.02, 0.228), "#c8ecff", scale=(1, 1, 0.85), seg=9, kind="s", grad=0.2)
    for x, y, r in ((0.07, 0.03, 0.02), (-0.06, -0.045, 0.024), (0.03, -0.078, 0.018)):
        ball(r, (x, y, 0.136), "#e8f8ff", scale=(1, 1, 1.2), seg=6, kind="s", grad=0)
    box((0.02, 0.006, 0.11), (-0.045, 0.01, 0.255), "#d8a868", rot=(0, -24, 0), bevel=0.002)


@model("good_ice_cubes")
def _():
    # a clear sack of cubes with a drawstring
    r = random.Random(9)
    for x, y, z in ((-0.05, 0, 0.036), (0.05, 0.01, 0.036), (0, -0.035, 0.034), (0, 0.045, 0.036), (-0.036, -0.012, 0.1), (0.04, -0.016, 0.1), (0.0, 0.035, 0.104), (-0.004, -0.01, 0.165), (0.05, 0.035, 0.16), (-0.052, 0.03, 0.158)):
        box((0.066, 0.066, 0.066), (x, y, z), ("#a8e4ff", "#d0f2ff", "#8ad4f8")[int(r.random() * 3)], rot=(r.uniform(-25, 25), r.uniform(-25, 25), r.uniform(0, 90)), bevel=0.009, kind="s", grad=0.1)
    lathe([(0.105, 0), (0.114, 0.13), (0.106, 0.132), (0, 0.03)], (0, 0, 0), "#3a86c8", verts=14, kind="s", grad=0.2)
    patch("ice_cubes", 0.11, 0.012, 0.124, 82, 0.1165)
    lathe([(0.05, 0.19), (0.028, 0.212), (0.05, 0.25), (0.056, 0.262)], (0, 0, 0), "#e0f6ff", verts=9, kind="s", grad=0)
    torus(0.031, 0.009, (0, 0, 0.212), "#2a6ab0", seg=9, verts=4)


@model("good_mire_eels")
def _():
    # a tall jar; the lid is losing
    lathe([(0, 0), (0.066, 0), (0.078, 0.015), (0.078, 0.16), (0.064, 0.182), (0.064, 0.195), (0, 0.195)], (0, 0, 0), "#7aa05a", verts=12, kind="s", grad=0.35)
    wrap("mire_eels", 0.08, 0.03, 0.12, 12)
    with xf((0.012, 0, 0.222), (0, 16, 0)):
        cyl(0.074, 0.024, (0, 0, 0), "#c8b070", verts=12, bevel=0.005, kind="s")
    tube([(-0.02, -0.02, 0.18), (-0.06, -0.034, 0.215), (-0.075, -0.05, 0.265), (-0.045, -0.07, 0.292), (-0.02, -0.09, 0.275)], [0.02, 0.021, 0.02, 0.021, 0.012], "#2f5a4a", verts=7, kind="s", grad=0)
    for s in (-1, 1):
        ball(0.008, (-0.036 + s * 0.011, -0.082, 0.3), "#fff080", seg=5, grad=0)


@model("good_ember_coals")
def _():
    # a paper sack of briquettes, still lit
    box((0.19, 0.125, 0.17), (0, 0, 0.085), "#4a3c44", bevel=0.01, taper=(1.03, 1.06))
    box((0.168, 0.005, 0.16), (0, -0.0655, 0.086), None, rot=(1.5, 0, 0), bevel=0, kind=L("ember_coals"))
    r = random.Random(3)
    for i, (x, y, z) in enumerate(((-0.055, -0.025, 0.18), (0.055, -0.03, 0.182), (0.0, 0.03, 0.184), (-0.05, 0.04, 0.18), (0.06, 0.035, 0.18), (0.0, -0.02, 0.215))):
        k = glow("#ff6a1c", 1.6) if i in (0, 4, 5) else "o"
        ico(0.036, (x, y, z), "#ff6a1c" if i in (0, 4, 5) else "#332a30", sub=1, scale=(1.1, 0.95, 0.75), rot=(r.uniform(0, 90), 0, r.uniform(0, 90)), kind=k, grad=0.2)


@model("good_vanishing_crumbs")
def _():
    # a window box; most of the biscuit has gone
    carton("vanishing_crumbs", 0.17, 0.09, 0.225, "#f4f2ec", "#5a7a98")
    cyl(0.046, 0.016, (0.03, -0.012, 0.262), "#d89a50", rot=(74, 0, 20), verts=11)
    for x, z in ((0.018, 0.276), (0.046, 0.262), (0.03, 0.244)):
        ball(0.0075, (x, -0.026, z), "#5a3018", seg=4, grad=0)
    for x, y in ((-0.05, 0.0), (-0.03, -0.02), (-0.062, -0.022), (-0.04, 0.02)):
        box((0.012, 0.01, 0.009), (x, y, 0.233), "#c88a44", rot=(0, 0, x * 900), bevel=0, grad=0)


@model("good_crater_glass", facet="s")
def _():
    # shards in a padded box
    box((0.2, 0.14, 0.09), (0, 0, 0.045), "#2c4c64", bevel=0.007)
    box((0.194, 0.004, 0.084), (0, -0.071, 0.045), None, bevel=0, kind=L("crater_glass"))
    box((0.176, 0.116, 0.02), (0, 0, 0.092), "#f0e0c0", bevel=0.008)
    for x, y, h, w, lx, ly, c in ((-0.052, 0.01, 0.13, 0.026, 8, -16, "#38c8c0"), (0.0, 0.0, 0.19, 0.034, 3, 4, "#58f0e0"), (0.05, 0.012, 0.12, 0.028, 5, 20, "#2aa8b0"), (0.022, -0.034, 0.09, 0.022, 22, 10, "#88fff0")):
        with xf((x, y, 0.095), (lx, ly, x * 900)):
            lathe([(w * 0.7, 0), (w, h * 0.35), (w * 0.62, h * 0.75), (0, h)], (0, 0, 0), c, verts=-5, kind="s", grad=0.5)


@model("good_golden_coupon")
def _():
    # framed, under a bow: the only one of its kind this week
    with xf((0, 0.012, 0.0), (-12, 0, 0)):
        box((0.235, 0.022, 0.185), (0, 0, 0.115), "#f0b830", bevel=0.007, kind="s", grad=0.2)
        box((0.2, 0.006, 0.145), (0, -0.013, 0.115), None, bevel=0, kind=L("golden_coupon"))
        for x in (-0.11, 0.11):
            for z in (0.03, 0.2):
                ball(0.02, (x, -0.004, z), "#ffe080", seg=6, kind="s", grad=0)
        ball(0.018, (0, -0.014, 0.214), "#d8302a", seg=6)
        for s in (-1, 1):
            ball(0.03, (s * 0.034, -0.01, 0.218), "#e83c30", scale=(1.1, 0.4, 0.62), seg=7, rot=(0, s * -14, 0))
    box((0.12, 0.08, 0.018), (0, 0.02, 0.009), "#8a5a34", bevel=0.005)


# ---------------------------------------------------------------- the rest of the world: `tint` takes the thing's own colour
@model("good_gen_jar")
def _():
    lathe([(0, 0), (0.07, 0), (0.086, 0.014), (0.088, 0.14), (0.068, 0.178), (0.066, 0.195), (0, 0.195)], (0, 0, 0), WHITE, verts=12, kind="t", grad=0.35)
    wrap("gen_jar", 0.0895, 0.04, 0.125, 12)
    ball(0.075, (0, 0, 0.196), "#f0dcb0", scale=(1, 1, 0.42), seg=10)                # cloth over the lid, tied
    lathe([(0.07, 0.18), (0.098, 0.158), (0.1, 0.152), (0.068, 0.176)], (0, 0, 0), "#e8d0a0", verts=12, grad=0)
    torus(0.07, 0.007, (0, 0, 0.18), "#c8402f", seg=12, verts=4)


@model("good_gen_box")
def _():
    box((0.18, 0.1, 0.25), (0, 0, 0.125), WHITE, bevel=0.007, kind="t", grad=0.25)
    box((0.15, 0.005, 0.19), (0, -0.0515, 0.125), None, bevel=0, kind=L("gen_box"))
    box((0.176, 0.03, 0.008), (0, 0, 0.252), "#f0e0b8", bevel=0, grad=0)
    with xf(rot=(0, 0, 90)):
        box((0.07, 0.004, 0.13), (0, -0.0915, 0.13), "#f0e4c8", bevel=0, grad=0.05)


@model("good_gen_bottle")
def _():
    lathe([(0, 0), (0.05, 0), (0.06, 0.012), (0.06, 0.14), (0.05, 0.176), (0.024, 0.22), (0.023, 0.26), (0, 0.26)], (0, 0, 0), WHITE, verts=12, kind="t", grad=0.35)
    wrap("gen_bottle", 0.0625, 0.035, 0.12, 12)
    cyl(0.026, 0.04, (0, 0, 0.276), "#c89858", verts=8, r2=0.03)
    cyl(0.029, 0.014, (0, 0, 0.24), "#c8402f", verts=8)


@model("good_gen_sack")
def _():
    lathe([(0, 0), (0.078, 0), (0.106, 0.03), (0.112, 0.1), (0.09, 0.16), (0.04, 0.196), (0.036, 0.204), (0.066, 0.246), (0.06, 0.256), (0, 0.23)], (0, 0, 0), WHITE, verts=11, kind="t", grad=0.4)
    torus(0.042, 0.01, (0, 0, 0.2), "#f0e0b8", seg=9, verts=4)
    patch("gen_sack", 0.112, 0.024, 0.132, 58, 0.111)


@model("good_gen_can")
def _():
    cyl(0.076, 0.206, (0, 0, 0.103), WHITE, verts=12, kind="t", grad=0.2)
    for z in (0.008, 0.2):
        cyl(0.081, 0.014, (0, 0, z), "#d0d8e4", verts=12)
    wrap("gen_can", 0.0775, 0.05, 0.158, 12)
    cyl(0.062, 0.006, (0, 0, 0.208), "#a8b2c0", verts=12, grad=0)
    torus(0.016, 0.005, (0.02, -0.01, 0.214), "#e8eef4", seg=8, verts=3, grad=0)


@model("good_gen_crate")
def _():
    sculta("pk_crate")
    for x, y, z, r in ((-0.052, -0.036, 0.09, 0.048), (0.05, -0.032, 0.09, 0.046), (-0.046, 0.038, 0.09, 0.046), (0.052, 0.038, 0.092, 0.048), (0, 0, 0.142, 0.05)):
        ball(r, (x, y, z), WHITE, scale=(1, 1, 0.92), seg=8, kind="t", grad=0.4)
        cyl(0.006, 0.022, (x, y, z + r * 0.92), "#5a7a34", verts=4)
        box((0.024, 0.014, 0.004), (x + 0.012, y, z + r * 0.98), "#6fae48", rot=(0, 20, x * 700), bevel=0, grad=0)


@model("good_gen_carton")
def _():
    box((0.13, 0.12, 0.185), (0, 0, 0.0925), WHITE, bevel=0.006, kind="t", grad=0.25)
    plate([(-0.064, 0.0), (0.064, 0.0), (0.012, 0.062), (-0.012, 0.062)], 0.122, (0, 0, 0.184), "#f4ecd8", axis="y", rot=(0, 0, 90))
    box((0.124, 0.024, 0.026), (0, 0, 0.256), "#e8dcc0", bevel=0.004)
    box((0.114, 0.005, 0.15), (0, -0.0615, 0.092), None, bevel=0, kind=L("gen_carton"))


# raw materials: what you dug up, picked or skinned, on a card
def _tray(rope=False):
    box((0.21, 0.15, 0.022), (0, 0, 0.011), "#9a6a3c", bevel=0.005)


@model("good_gen_herb")
def _():
    # a tied bunch, leaves up
    r = random.Random(2)
    for i in range(9):
        a = i * 2.4
        q = 0.02 + 0.05 * (i / 9)
        x, y = q * math.cos(a), q * math.sin(a)
        with xf((x * 0.5, y * 0.5, 0), (-y * 420, x * 420, a * 57)):
            cyl(0.005, 0.12, (0, 0, 0.06), "#7a9a4a", verts=4, grad=0)
            plate([(0, 0.09), (0.03, 0.14), (0.027, 0.2), (0, 0.255 + 0.02 * r.random()), (-0.027, 0.2), (-0.03, 0.14)], 0.006, (0, 0, 0), WHITE, axis="y", kind="t", grad=0.5)
    cyl(0.036, 0.024, (0, 0, 0.07), "#e8cf98", verts=9)
    ball(0.016, (0, -0.036, 0.07), "#c8402f", seg=5)


@model("good_gen_wood")
def _():
    for x, z, s in ((-0.055, 0.038, 1), (0.055, 0.04, 1), (0, 0.108, 1), (0.0, 0.03, 0.8)):
        with xf((x, 0.0, z), (90, 0, x * 60)):
            cyl(0.04 * s, 0.2, (0, 0, 0), WHITE, verts=8, kind="t", grad=0.2)
            cyl(0.033 * s, 0.206, (0, 0, 0), "#f0d8a8", verts=8, grad=0)
            cyl(0.014 * s, 0.209, (0, 0, 0), "#c89a5a", verts=6, grad=0)
    for y in (-0.05, 0.055):
        tube([(-0.1, y, 0.03), (-0.07, y, 0.11), (0, y, 0.155), (0.07, y, 0.11), (0.1, y, 0.03)], 0.007, "#e8cf98", verts=4, grad=0)


@model("good_gen_ore", facet="ot")
def _():
    sculta("pk_crate")
    for i, (x, y, z, s) in enumerate(((-0.052, -0.03, 0.075, 0.05), (0.05, -0.032, 0.075, 0.048), (0.0, 0.04, 0.08, 0.054), (0.058, 0.04, 0.075, 0.042), (0.0, -0.01, 0.13, 0.05))):
        ico(s, (x, y, z), "#6a6470", sub=1, rot=(i * 50, i * 77, 0), grad=0.3)
        for k in range(2):
            box((s * 0.62, s * 0.4, s * 0.4), (x + (k - 0.5) * s * 0.8, y - s * 0.55, z + s * (0.35 - k * 0.3)), WHITE, rot=(i * 40, k * 50, i * 30), bevel=0, kind="t", grad=0.1)


@model("good_gen_bar")
def _():
    for x, y, z in ((-0.055, 0, 0.026), (0.055, 0, 0.026), (0, 0, 0.078)):
        with xf((x, y, z), (0, 0, x * 60)):
            box((0.095, 0.2, 0.05), (0, 0, 0), WHITE, bevel=0.007, kind="t", grad=0.3, taper=(0.72, 0.88))
            box((0.036, 0.07, 0.006), (0, 0, 0.024), "#fff4d8", bevel=0, grad=0)


@model("good_gen_gem", facet="t")
def _():
    lathe([(0, 0), (0.09, 0), (0.095, 0.012), (0.075, 0.03), (0.07, 0.06), (0.09, 0.075), (0.082, 0.085), (0, 0.08)], (0, 0, 0), "#7a3058", verts=12, grad=0.2)
    for x, y, r, k in ((0, 0, 1.0, 0), (-0.05, -0.045, 0.5, 20), (0.055, -0.035, 0.42, 40)):
        lathe([(0, 0), (0.05, 0.055), (0.062, 0.08), (0.04, 0.105), (0, 0.105)], (x, y, 0.08), WHITE, rot=(0, 0, k), verts=-6, kind="t", grad=0.6) if r == 1 else ico(0.05 * r, (x, y, 0.1), WHITE, kind="t", rot=(k, k, 0), grad=0.4)
    torus(0.084, 0.007, (0, 0, 0.08), "#f0c050", seg=12, verts=4)


@model("good_gen_hide")
def _():
    # rolled, tied, a tail out of the end
    for x, z, rr in ((-0.055, 0.052, 0.052), (0.055, 0.052, 0.052), (0, 0.142, 0.052)):
        cyl(rr, 0.2, (x, 0, z), WHITE, rot=(90, 0, 0), verts=10, kind="t", grad=0.25)
        torus(rr * 0.62, 0.007, (x, -0.1, z), "#f4e4c4", rot=(90, 0, 0), seg=9, verts=3, grad=0)
        torus(rr * 0.25, 0.006, (x, -0.1, z), "#f4e4c4", rot=(90, 0, 0), seg=7, verts=3, grad=0)
        torus(rr + 0.003, 0.007, (x, 0.02, z), "#8a5a34", rot=(90, 0, 0), seg=10, verts=4, grad=0)


@model("good_gen_cloth")
def _():
    # a folded stack with a ribbon and a loose corner
    for i in range(4):
        box((0.2 - i * 0.004, 0.145, 0.04), (RNG.uniform(-0.004, 0.004), 0, 0.022 + i * 0.043), WHITE, rot=(0, 0, RNG.uniform(-3, 3)), bevel=0.013, kind="t", grad=0.3)
    box((0.022, 0.155, 0.182), (0.03, 0, 0.09), "#f0c050", bevel=0.003, grad=0)
    box((0.21, 0.02, 0.182), (0, 0.01, 0.09), "#f0c050", bevel=0.003, grad=0)
    for s in (-1, 1):
        ball(0.024, (0.03 + s * 0.024, 0.01, 0.192), "#ffd870", scale=(1.1, 0.5, 0.5), seg=6)


@model("good_gen_dust")
def _():
    # a paper cone of something that sparkles
    _tray()
    drift(0.17, 0.12, 0.1, (0, 0, 0.02), WHITE, kind="t", n=14, seed=3, rough=0.3, fq=14, grad=0.35)
    lathe([(0, 0), (0.018, 0.02), (0.03, 0.05), (0.02, 0.055), (0, 0.03)], (0.04, -0.03, 0.09), "#d8b060", verts=7, rot=(0, 50, 0))
    tube([(0.06, -0.03, 0.12), (0.1, -0.03, 0.17)], 0.007, "#d8b060", verts=4)


@model("good_gen_shroom")
def _():
    basket()
    for x, y, z, r, l in ((-0.05, -0.03, 0.13, 0.05, (12, -14)), (0.05, -0.035, 0.128, 0.047, (14, 14)), (0.0, 0.045, 0.135, 0.05, (-14, 4)), (0.004, -0.004, 0.176, 0.058, (4, 2))):
        with xf((x, y, z), (l[0], l[1], 0)):
            cyl(r * 0.32, r, (0, 0, -r * 0.35), "#f6e8cc", verts=6)
            lathe([(0, 0), (r * 0.92, -0.05 * r), (r, 0.12 * r), (r * 0.8, 0.5 * r), (r * 0.42, 0.78 * r), (0, 0.86 * r)], (0, 0, 0), WHITE, verts=9, kind="t", grad=0.35)
