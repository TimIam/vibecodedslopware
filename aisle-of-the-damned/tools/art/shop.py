"""Shop art for Aisle of the Damned: builds assets/blockout/{fix_*,good_*,shop_*}.glb.

  blender --background --factory-startup --python aisle-of-the-damned/tools/art/shop.py
  ... -- --only fix_shelf,good_ecto_soda     build a few          ... -- --gear     the shop_gear_* pieces too

shopkit.py   the kit: parts, surfaces, labels, paint, the GLB writer
shop_fix.py  fixtures       shop_goods.py  what is for sale       shop_decor.py  the room, the street, the loft
sculta/shop  the Sculta sources they are put together from
js/shop-labels.js   every printed label (painted in the browser on one sheet)
tools/art/shop-sheet.mjs   a contact sheet drawn by the game itself (its own materials and labels)

The gear on display (shop_gear_*) lives below and has its own artist: it is only built when it is asked for.
Materials by name: vc / vc_shiny (painted), tint / tint2 (recoloured by the game), srf_* / srfw_* (js/surfaces.js),
label (js/shop-labels.js), glow_<hex>_<strength>, glass_<hex>_<alpha>. Fixtures keep their slot_NN empties
(docs/MODELS.md): local +Z is up and local -Y is the side the customer looks from, so stock follows a sloped bin.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shopkit import *
import shopkit

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ONLY = ARGS[ARGS.index("--only") + 1].split(",") if "--only" in ARGS else None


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

import shop_fix
import shop_goods
try:
    import shop_decor
except ImportError as e:
    print("SKIP", e)

build(ONLY, skip=() if "--gear" in ARGS else ("shop_gear_",))
print("SHOP ART ->", OUT)
