"""Fixtures: what the player buys and stands on the floor. The bodies are Sculta (sculta/shop/*.sculta); this file
hangs them together, adds what is easier by hand (frost, straw, cloth, paper) and sets the slot_NN empties."""
from shopkit import *

TIMBER, BRASSY, CLOTH, IRONY = srf("timber"), srf("brass"), srfw("cloth"), srf("iron")


def bay_slots(n, w, y, z, start=1):
    for i in range(n):
        slot(start + i, (-w / 2 + w / n * (i + 0.5), y, z))


def skirt(r, z, n, drop, c1, c2):
    """A scalloped cloth valance round a shelf."""
    for i in range(n):
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        am = (a0 + a1) / 2
        bm = bmesh.new()
        pts = []
        for t, d in ((0, 0), (1, 0), (1, 0.55), (0.75, 0.88), (0.5, 1), (0.25, 0.88), (0, 0.55)):
            a = a0 + (a1 - a0) * t
            rr = r * math.cos((a1 - a0) / 2) / math.cos(a - am) + 0.02 * d
            pts.append((rr * math.cos(a), rr * math.sin(a), -drop * d))
        inner = [bm.verts.new((x * 0.97, y * 0.97, zz)) for x, y, zz in pts]
        outer = [bm.verts.new(p) for p in pts]
        bm.faces.new(outer); bm.faces.new(list(reversed(inner)))
        for k in range(len(pts)):
            j = (k + 1) % len(pts)
            bm.faces.new((inner[k], inner[j], outer[j], outer[k]))
        _e(bm, (0, 0, z), c1 if i % 2 else c2, "o", 0.25)


def _e(bm, loc, col, kind="o", grad=None, rot=None):
    import shopkit
    shopkit._emit(bm, loc, rot, col, kind, grad)


# The Gilded Grocer fixtures have their own builders and stock anchors.
import shop_market


@model("fix_bin")
def _():
    sculta("fix_bin")
    TILT = 20
    r = random.Random(3)
    with xf((0, 0, 0.62), (TILT, 0, 0)):
        sculta("fix_bin_crate")
        for qx in (-1, 1):                    # straw, a heap in each compartment, a few stalks over the edge
            for qy in (-1, 1):
                drift(0.41, 0.39, 0.055, (qx * 0.22, qy * 0.21, 0.02), "#e8c468", n=8, seed=qx * 2 + qy, rough=1.1, fq=22)
                for k in range(9):
                    a = r.uniform(0, 360)
                    x, y = qx * 0.22 + r.uniform(-0.15, 0.15), qy * 0.21 + r.uniform(-0.14, 0.14)
                    box((r.uniform(0.09, 0.16), 0.007, 0.007), (x, y, 0.045 + r.uniform(0, 0.012)), ("#e6c66e", "#d8b050", "#f0d890")[k % 3], rot=(r.uniform(-8, 8), r.uniform(-12, 12), a), bevel=0, grad=0)
        for k in range(6):
            box((0.13, 0.007, 0.007), (r.uniform(-0.4, 0.4), -0.45, 0.17), "#e6c66e", rot=(0, r.uniform(20, 70), r.uniform(60, 120)), bevel=0, grad=0)
        slot(1, (-0.22, -0.21, 0.045)); slot(2, (0.22, -0.21, 0.045))
        slot(3, (-0.22, 0.21, 0.045)); slot(4, (0.22, 0.21, 0.045))
    # on the post: the chalk board, and a brass scale with a thumb on it
    box((0.44, 0.03, 0.23), (-0.16, 0.4, 1.5), "#6b4629", kind=TIMBER, bevel=0.01)
    box((0.42, 0.01, 0.21), (-0.16, 0.382, 1.5), None, bevel=0, kind=label("sign_bin"))
    tube([(0, 0.43, 1.72), (0.3, 0.42, 1.74)], 0.014, "#fccf80", verts=6, kind=BRASSY)
    ball(0.035, (0, 0.43, 1.76), "#ffe0a0", seg=8, kind=BRASSY)
    cyl(0.085, 0.035, (0.28, 0.4, 1.58), "#fccf80", rot=(90, 0, 0), verts=14, kind=BRASSY)
    cyl(0.07, 0.01, (0.28, 0.379, 1.58), "#fff6e0", rot=(90, 0, 0), verts=14, grad=0)
    box((0.008, 0.006, 0.06), (0.295, 0.372, 1.595), "#c63f2e", rot=(0, 40, 0), bevel=0, grad=0)
    for dx in (-0.08, 0.08):
        tube([(0.28, 0.4, 1.5), (0.28 + dx, 0.4, 1.36)], 0.004, "#8a6a30", verts=3)
    lathe([(0.0, 0.0), (0.05, 0.004), (0.09, 0.022), (0.1, 0.035), (0.085, 0.03), (0, 0.012)], (0.28, 0.4, 1.33), "#ffe0a0", verts=12, kind=BRASSY)
    ball(0.024, (0.31, 0.38, 1.372), "#e8dfc6", scale=(1, 1.5, 0.8), seg=6)       # the thumb


@model("fix_endcap")
def _():
    sculta("fix_endcap")
    for r, z, n, d in ((0.452, 0.312, 14, 0.11), (0.332, 0.712, 12, 0.1), (0.212, 1.092, 10, 0.085)):
        skirt(r, z, n, d, "#c8301f", "#fff0d0")
    for i, (r, z) in enumerate(((0.46, 0.34), (0.34, 0.74), (0.22, 1.12))):
        slot(i + 1, (0, -r * 0.45, z + 0.025))


@model("fix_armor_rack")
def _():
    sculta("fix_armor_rack")
    for x in (-0.2, 0.21):                    # plump cushions with a button: the stock sits in front of the seam
        for y, z, w in ((0.12, 1.083, 0.36), (-0.04, 0.523, 0.36)):
            for sx in (-1, 1):
                ball(0.018, (x + sx * w * 0.46, y - 0.08, z + 0.004), "#e8b850", seg=6)
    bay_slots(2, 0.84, 0.08, 1.0825)
    bay_slots(2, 0.84, -0.1, 0.5225, 3)


@model("fix_door")
def _():
    sculta("fix_door")
    for hand, x, a in ((1, -0.93, 0), (-1, 0.93, 38)):
        with xf((x, 0, 0), (0, 0, a), (hand, 1, 1)):
            sculta("fix_door_leaf")
            # the handle is a brass hand
            box((0.07, 0.03, 0.1), (0.8, -0.06, 1.16), "#ffd488", kind=BRASSY, bevel=0.012)
            for k in range(4):
                tube([(0.775 - 0.004 * k, -0.07, 1.2 - k * 0.026), (0.725, -0.095, 1.2 - k * 0.026), (0.715, -0.07, 1.2 - k * 0.026)], 0.012, "#ffe29a", verts=5, kind=BRASSY)
            tube([(0.8, -0.08, 1.21), (0.76, -0.1, 1.25), (0.74, -0.1, 1.27)], 0.013, "#ffe29a", verts=5, kind=BRASSY)
            cyl(0.04, 0.05, (0.8, -0.055, 1.08), "#c63f2e", verts=8)
    # a little shingled roof behind the sign, leaning back into the shop
    SH = "#8a4636"
    with xf((0, 0.13, 3.34), (-24, 0, 0)):
        for row in range(2):
            for i in range(13 - row):
                x = -1.14 + (i + row * 0.5) * 0.19
                box((0.185, 0.2, 0.026), (x, -0.12 + row * 0.15, 0.012 + row * 0.018), SH, rot=(3, RNG.uniform(-2, 2), 0), bevel=0)
        box((2.4, 0.09, 0.06), (0, 0.16, 0.05), "#6b4629", kind=TIMBER)
    # bell on a spring
    tube([(0.25, -0.02, 2.5), (0.25, -0.17, 2.47), (0.25, -0.17, 2.4)], 0.012, "#3a3c46", verts=4)
    lathe([(0.0, 0.0), (0.065, 0.0), (0.05, 0.05), (0.02, 0.09), (0, 0.1)], (0.25, -0.17, 2.3), "#ffd886", verts=10, kind=BRASSY)


@model("fix_cart")
def _():
    sculta("fix_cart")


@model("fix_sign_price")
def _():
    # a price-tag shaped board on a post (also the road signs out in the world)
    lathe([(0.0, 0.0), (0.2, 0.0), (0.21, 0.05), (0.16, 0.12), (0.08, 0.15), (0, 0.15)], (0, 0, 0), "#8a8490", verts=8, kind=srfw("stone_smooth"))
    box((0.1, 0.1, 1.5), (0, 0, 0.8), "#7a5030", kind=TIMBER, bevel=0.016)
    lathe([(0, 0), (0.07, 0), (0.07, 0.03), (0.045, 0.05), (0.06, 0.09), (0.03, 0.14), (0, 0.16)], (0, 0, 1.54), "#fccf80", verts=8, kind=BRASSY)
    tag = [(-0.44, 0.98), (0.27, 0.98), (0.45, 1.2), (0.27, 1.42), (-0.44, 1.42)]
    plate(tag, 0.06, (0, -0.07, 0), "#7d5230", axis="y", bevel=0.014, kind=TIMBER)
    plate([(-0.385, 1.035), (0.245, 1.035), (0.375, 1.2), (0.245, 1.365), (-0.385, 1.365)], 0.02, (0, -0.105, 0), "#ffd84a", axis="y", grad=0.12)
    box((0.44, 0.012, 0.1), (-0.12, -0.118, 1.27), "#c63f2e", bevel=0.003, grad=0.05)
    for x, z in ((-0.26, 1.27), (-0.12, 1.27), (0.02, 1.27)):
        box((0.09, 0.008, 0.05), (x, -0.126, z), "#fff4dc", bevel=0, grad=0)
    box((0.34, 0.012, 0.04), (-0.17, -0.118, 1.16), "#3a2416", bevel=0, grad=0)
    box((0.22, 0.012, 0.04), (-0.23, -0.118, 1.09), "#3a2416", bevel=0, grad=0)
    torus(0.034, 0.012, (0.3, -0.12, 1.2), "#fccf80", rot=(90, 0, 0), seg=10, verts=4, kind=BRASSY)
    tube([(0.3, -0.13, 1.2), (0.4, -0.16, 1.02), (0.36, -0.15, 0.86)], 0.007, "#c63f2e", verts=4)
