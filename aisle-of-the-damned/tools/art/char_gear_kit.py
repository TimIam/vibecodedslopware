"""The plain weapon kit (assets/blockout/char_gear.glb), moved out of characters.py unchanged: one plain weapon of
every type, for when what is equipped is not the class's signature piece. The gear pass owns the finished file.

  blender --background --factory-startup --python aisle-of-the-damned/tools/art/char_gear_kit.py
"""
import os, sys
from math import cos, sin, pi

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import charlib as L
from charlib import R, T, at, loft, ell, rbox, pipe, torus, prism, reg, trim

OUT = os.environ.get("AOTD_CHAR_OUT") or os.path.join(os.path.dirname(os.path.dirname(HERE)), "assets", "blockout")


def stick(z0, z1, r, c, m="cloth", seg=8, r1=None, caps="rr"):
    loft([R(z0, r, c=c), R(z1, r if r1 is None else r1)], seg=seg, m=m, caps=caps)


# ------------------------------------------------------------------ the gear kit (char_gear.glb)
# Plain weapons of every type, for when what is equipped is not the class's signature piece. Rigid meshes in the
# hold frame (origin in the fist, +Z up, -Y forward); chars.js hangs them on the hand, the hip or the back.
# Everything is region "main_hand" (chars.js sets that slot's style on the mesh); the trim takes the rarity colour.
KIT = {}


def kit(name):
    def wrap(f):
        KIT[name] = f
        return f
    return wrap


@kit("gear_sword")
def _():
    with at(T(rot=(0, 0, -90))):
        prism([(-0.036, 0.1), (0.036, 0.1), (0.042, 0.6), (0.0, 0.74), (-0.042, 0.6)], 0.022, "steel", bevel=0.009, m="metal", edge="white")
        prism([(-0.008, 0.12), (0.008, 0.12), (0.008, 0.56), (-0.008, 0.56)], 0.028, "steel_d", m="metal")
    with trim():
        rbox((0.05, 0.22, 0.04), (0, 0, 0.085), "gold", r=0.014, m="metal")
        ell((0, 0, -0.115), 0.034, "gold", m="metal", seg=8, rings=5)
    stick(-0.09, 0.07, 0.021, "leather_d", seg=8)


@kit("gear_mace")
def _():
    stick(-0.12, 0.46, 0.021, "iron", m="metal")
    loft([R(-0.04, 0.027, c="leather_d"), R(0.07, 0.027)], seg=8, caps="ff")
    ell((0, 0, 0.54), (0.07, 0.07, 0.09), "steel_d", m="metal", seg=10, rings=6)
    for k in range(4):
        with at(T((0, 0, 0.54), (0, 0, k * 45))):
            prism([(-0.12, 0.0), (-0.08, 0.085), (0.08, 0.085), (0.12, 0.0), (0.08, -0.085), (-0.08, -0.085)], 0.028, "steel", bevel=0.008, m="metal")
    with trim():
        ell((0, 0, -0.12), 0.03, "gold", m="metal", seg=6, rings=4)
        loft([R(0.4, 0.03, c="gold"), R(0.44, 0.03)], seg=8, m="metal", caps="ff")
        ell((0, 0, 0.655), (0.024, 0.024, 0.045), "gold", m="metal", seg=6, rings=4)


@kit("gear_dagger")
def _():
    with at(T(rot=(0, 0, -90))):
        prism([(-0.028, 0.07), (0.028, 0.07), (0.03, 0.26), (0.0, 0.37), (-0.03, 0.26)], 0.018, "steel", bevel=0.007, m="metal", edge="white")
    with trim():
        rbox((0.04, 0.13, 0.03), (0, 0, 0.06), "gold", r=0.01, m="metal")
        ell((0, 0, -0.09), 0.025, "gold", m="metal", seg=6, rings=4)
    stick(-0.07, 0.05, 0.018, "leather_d", seg=6)


@kit("gear_wand")
def _():
    stick(-0.08, 0.34, 0.015, "wood_d", seg=6, r1=0.011)
    with trim():
        loft([R(0.3, 0.02, c="gold"), R(0.34, 0.024), R(0.36, 0.016)], seg=8, m="metal", caps="ff")
        ell((0, 0, -0.085), 0.02, "gold", m="metal", seg=6, rings=4)
    ell((0, 0, 0.405), (0.04, 0.04, 0.052), "glow_b", m="glow_b", seg=8, rings=5)


@kit("gear_tome")
def _():
    with at(T((0, -0.06, 0.1), (-38, 0, 0))):
        rbox((0.25, 0.32, 0.07), (0, 0, 0), "purple_d", r=0.012)
        rbox((0.23, 0.3, 0.05), (0.012, 0, 0), "cream", r=0.006)
        rbox((0.03, 0.325, 0.074), (-0.115, 0, 0), "purple", r=0.01)
        with trim():
            for x in (-0.09, 0.09):
                for y in (-0.125, 0.125):
                    rbox((0.05, 0.05, 0.078), (x, y, 0), "gold", r=0.008, m="metal")
            ell((0, 0, 0.036), (0.04, 0.05, 0.012), "gold", m="metal", seg=8, rings=4)


@kit("gear_relic")
def _():
    # a hand lantern on a ring: the holy light the Mender carries
    torus(0.04, 0.01, "gold_d", (0, 0, 0.0), rot=(90, 0, 0), seg=10, tseg=4, m="metal")
    pipe([(0, 0, -0.04), (0, 0, -0.09)], 0.008, "gold_d", seg=4, m="metal")
    with trim():
        loft([R(-0.09, 0.02, c="gold"), R(-0.11, 0.07), R(-0.125, 0.075)], seg=8, m="metal", caps="ff")
        loft([R(-0.275, 0.075, c="gold"), R(-0.29, 0.07), R(-0.31, 0.03)], seg=8, m="metal", caps="fr")
    for k in range(4):
        a = k * pi / 2 + pi / 4
        pipe([(cos(a) * 0.066, sin(a) * 0.066, -0.125), (cos(a) * 0.066, sin(a) * 0.066, -0.275)], 0.008, "gold_d", seg=4, m="metal")
    ell((0, 0, -0.2), (0.052, 0.052, 0.07), "#fff2b0", m="glow_w", seg=8, rings=5)


@kit("gear_bow")
def _():
    pts, rs, cs = [], [], []
    for i in range(13):
        t = i / 12 * 2 - 1
        pts.append((0, 0.16 * t * t, t * 0.62))
        rs.append(0.03 - 0.016 * abs(t))
        cs.append("wood" if abs(t) > 0.2 else "leather_d")
    pipe(pts, rs, cs, seg=6)
    pipe([(0, 0.16, -0.62), (0, 0.16, 0.62)], 0.007, "cream", seg=4)
    with trim():
        for z in (-0.62, 0.62):
            ell((0, 0.16, z), (0.028, 0.032, 0.045), "gold", m="metal", seg=6, rings=4)
        for z in (-0.12, 0.12):
            loft([R(z - 0.022, 0.036, c="gold", y=0.16 * (z / 0.62) ** 2), R(z + 0.022, 0.036, y=0.16 * (z / 0.62) ** 2)], seg=6, m="metal", caps="ff")


@kit("gear_thrown")
def _():
    # a quiver of throwing darts (worn on the back)
    with at(T(rot=(0, 0, 0))):
        loft([R(-0.3, 0.05, 0.04, "leather_d"), R(-0.28, 0.062, 0.05, "leather"), R(0.12, 0.07, 0.056, "leather"), R(0.14, 0.074, 0.06, "leather_d")], seg=10, caps="rf")
        with trim():
            loft([R(0.1, 0.074, 0.06, "gold"), R(0.135, 0.076, 0.062, "gold")], seg=10, caps="ff", m="metal")
            loft([R(-0.2, 0.066, 0.053, "gold"), R(-0.17, 0.067, 0.054, "gold")], seg=10, caps="ff", m="metal")
        for x, y, h, a in ((-0.03, 0.0, 0.3, 30), (0.03, 0.015, 0.27, -40), (0.0, -0.02, 0.33, 80)):
            with at(T((x, y, 0))):
                stick(0.1, h, 0.008, "wood_l", seg=4)
                with at(T((0, 0, h), (0, 0, a))):
                    prism([(-0.032, -0.08), (0.032, -0.08), (0.0, 0.03)], 0.006, "red", bevel=0.0)


@kit("gear_lute")
def _():
    # carried by the neck, the bowl hanging below the hand
    stick(-0.12, 0.2, 0.02, "wood_d", seg=6)
    ell((0, 0.0, -0.3), (0.15, 0.085, 0.2), "wood_l", c2="wood", seg=12, rings=7)
    ell((0, -0.078, -0.3), (0.05, 0.012, 0.05), "#2a1a10", seg=10, rings=4)
    with trim():
        torus(0.056, 0.008, "gold", (0, -0.082, -0.3), rot=(90, 0, 0), seg=12, tseg=4, m="metal")
        rbox((0.07, 0.03, 0.022), (0, -0.07, -0.42), "gold", r=0.006, m="metal")
    rbox((0.055, 0.03, 0.13), (0, 0.012, 0.26), "wood_d", r=0.01, rot=(18, 0, 0))
    for s in (1, -1):
        for z in (0.23, 0.29):
            ell((s * 0.04, 0.02, z), 0.014, "cream", seg=6, rings=4)
    for x in (-0.012, 0.0, 0.012):
        pipe([(x, -0.088, -0.42), (x, -0.024, 0.2)], 0.0025, "cream", seg=3)


@kit("gear_drum")
def _():
    stick(-0.06, 0.06, 0.02, "wood_d", seg=6)
    with at(T((0, -0.04, 0.2), (90, 0, 0))):
        loft([R(-0.05, 0.17, c="wood"), R(0.05, 0.17)], seg=14, caps="ff")
        ell((0, 0, 0.05), (0.16, 0.16, 0.012), "cream", seg=14, rings=4)
        with trim():
            loft([R(0.036, 0.176, c="gold"), R(0.056, 0.176)], seg=14, caps="ff", m="metal")
            loft([R(-0.056, 0.176, c="gold"), R(-0.036, 0.176)], seg=14, caps="ff", m="metal")
        for k in range(6):
            a = k * pi / 3
            ell((cos(a) * 0.178, sin(a) * 0.178, 0.0), (0.018, 0.018, 0.03), "red", seg=6, rings=4)


L.clear_scene()
objs = []
for kn, fn in KIT.items():
    L.reset()
    with reg("main_hand"):
        fn()
    ob, tris = L.build_rigid(kn)
    objs.append(ob)
    print("GEAR %-16s %5d tris" % (kn, tris))
L.export_glb(os.path.join(OUT, "char_gear.glb"), objs)
