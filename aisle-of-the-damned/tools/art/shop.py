"""Shop art for Aisle of the Damned: builds assets/blockout/{fix_*,good_*,shop_*}.glb.

  blender --background --factory-startup --python aisle-of-the-damned/tools/art/shop.py
  ... -- --only fix_shelf,good_ecto_soda     build a few

shopkit.py   the kit: parts, surfaces, labels, paint, the GLB writer
shop_fix.py  fixtures       shop_goods.py  what is for sale       shop_decor.py  the room, the street, the loft
sculta/shop  the Sculta sources they are put together from
js/shop-labels.js   every printed label (painted in the browser on one sheet)
tools/art/shop-sheet.mjs   a contact sheet drawn by the game itself (its own materials and labels)

The gear on display (shop_gear_*) is not built here: it has its own artist and its own script.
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


import shop_fix
import shop_goods
import shop_decor

build(ONLY)
print("SHOP ART ->", OUT)
