"""The Gilded Grocer fixtures. Built through shop.py with the game stock and receipt positions."""

from shopkit import *

oak = srf("timber")
gold = srf("brass")
iron = srf("iron")
dark = "#3e1d1b"
nut = "#804324"
maple = "#ca7737"
trim = "#eba84b"
gilt = "#ffd877"
jade = "#146258"
pine = "#113437"
wine = "#b32b31"
ivory = "#fff0c2"


def block(x, y, z, w, d, h, c, k=oak, b=0.01, rot=None):
    box((w, d, h), (x, y, z), c, kind=k, bevel=b, rot=rot)


def disc(x, y, z, r, d, c, k=gold, n=12):
    cyl(r, d, (x, y, z), c, (90, 0, 0), verts=n, kind=k)


def wheat(x, y, z, s=1):
    with xf((x, y, z), scale=(s, s, s)):
        for a in [-37, 0, 37]:
            with xf(loc=(a * 0.0016, 0, 0), rot=(0, a * 0.65, 0)):
                tube([(0, 0, -0.112), (0, 0, 0.086)], 0.008, gilt, verts=4, kind=gold)
                for i in range(3):
                    for sign in (-1, 1):
                        plate(
                            [(-0.013, 0), (0, -0.028), (0.013, 0), (0, 0.028)],
                            0.014,
                            (sign * 0.022, 0, i * 0.04 - 0.013),
                            gilt,
                            rot=(0, 38 * sign, 0),
                            axis="y",
                            kind=gold,
                        )
                ball(0.02, (0, 0, 0.118), gilt, scale=(0.7, 0.7, 1.5), seg=5, kind=gold)


def mount(x, y, z, r):
    disc(x, y, z, r, 0.05, trim, gold, 16)
    disc(x, y - 0.03, z, r * 0.86, 0.025, pine, oak, 16)
    wheat(x, y - 0.056, z - 0.017, r / 0.19)


def arch(x, y, z, r, h, w, c, k):
    pts = [(x + r * math.cos(i * math.pi / 12), y, z + h * math.sin(i * math.pi / 12)) for i in range(13)]
    tube(pts, w, c, kind=k)


@model("fix_checkout")
def checkout():
    # Raised panels, mitred skirt and a striped wrap of brass at the counter edge.
    block(0, 0, 0.445, 1.84, 0.74, 0.73, dark)
    for i in range(11):
        block((i - 5) * 0.16, 0, 0.46, 0.156, 0.77, 0.63, jade if i % 2 else "#195952", oak, 0)
    for z, w, d, h, c, k in [
        (0.075, 1.93, 0.83, 0.15, nut, oak),
        (0.156, 1.91, 0.81, 0.038, trim, gold),
        (0.745, 1.91, 0.83, 0.08, nut, oak),
        (0.804, 1.96, 0.86, 0.044, trim, gold),
        (0.87, 1.99, 0.9, 0.10, "#a75829", oak),
    ]:
        block(0, 0, z, w, d, h, c, k, 0.017)
    for x in [-0.875, 0.875]:
        for y in [-0.37, 0.37]:
            block(x, y, 0.45, 0.13, 0.115, 0.62, nut)
            for z in [0.206, 0.66]:
                block(x, y, z, 0.15, 0.135, 0.078, trim, gold)
    for s in (-1, 1):
        for z in [0.295, 0.608]:
            block(0.49 * s, -0.397, z, 0.54, 0.025, 0.022, trim, gold, 0)
        for i in range(3):
            block(s * (0.4 + 0.09 * i), -0.403, 0.451, 0.065, 0.02, 0.065, gilt if i == 1 else trim, gold, 0, (0, 45, 0))
    mount(0, -0.43, 0.45, 0.244)
    # Antique till. Leave the left half clear for purchases.
    # Operator side points toward the clerk (+Y). The bell and lane sign stay on the public side.
    with xf((0.526, 0.061, 0.92), rot=(0, 0, 180)):
        block(0, 0, 0.101, 0.704, 0.565, 0.196, dark, oak, 0.023)
        for z in [0.032, 0.185]:
            block(0, 0, z, 0.72, 0.584, 0.036, trim, gold)
        block(0, -0.288, 0.108, 0.629, 0.038, 0.102, jade)
        for x in [-0.16, 0.16]:
            tube(
                [(x - 0.052, -0.304, 0.104), (x - 0.048, -0.35, 0.105), (x + 0.048, -0.35, 0.105), (x + 0.052, -0.304, 0.104)],
                0.012,
                gilt,
                kind=gold,
            )
        block(0, 0.1, 0.342, 0.624, 0.312, 0.31, "#b96727", gold, 0.042)
        block(0, -0.112, 0.244, 0.577, 0.274, 0.082, pine, iron, 0.012, (17, 0, 0))
        for j in range(3):
            for i in range(7):
                x = (i - 3) * 0.076
                cyl(
                    0.027,
                    0.034,
                    (x, -0.208 + j * 0.072, 0.279 + j * 0.024),
                    ivory if i < 6 else wine,
                    (17, 0, 0),
                    verts=8,
                    kind="s",
                )
        for x in [-0.29, 0.29]:
            block(x, -0.088, 0.292, 0.05, 0.297, 0.083, trim, gold, 0.014, (25, 0, 0))
            disc(x, -0.077, 0.425, 0.042, 0.027, gilt)
        block(0, 0.09, 0.501, 0.63, 0.32, 0.052, trim, gold)
        block(0, 0.09, 0.586, 0.46, 0.18, 0.18, trim, gold, 0.025)
        block(0, -0.009, 0.586, 0.386, 0.02, 0.122, None, label("till_screen"), 0)
        arch(0, 0.09, 0.652, 0.206, 0.082, 0.024, gilt, gold)
        cyl(0.047, 0.173, (0.351, 0.11, 0.309), trim, (0, 90, 0), kind=gold)
        tube([(0.43, 0.11, 0.31), (0.438, 0.12, 0.492), (0.447, 0.083, 0.547), (0.447, -0.048, 0.547)], 0.018, trim, kind=gold)
        ball(0.041, (0.447, -0.063, 0.547), wine, kind="s")
    # Second, outward-facing price display with enamel fascia and brass trim.
    with xf((0.526, 0.061, 0.92)):
        block(0, -0.187, 0.586, 0.39, 0.016, 0.125, None, label("till_screen"), 0)
        block(0, -0.257, 0.34, 0.541, 0.021, 0.215, jade, oak, 0.009)
        for z in [0.25, 0.43]:
            block(0, -0.273, z, 0.501, 0.014, 0.012, gilt, gold, 0)
        for sign in (-1, 1):
            for i in range(3):
                block(sign * (0.105 + i * 0.051), -0.275, 0.34, 0.029, 0.012, 0.029 if i else 0.058, gilt, gold, 0, (0, 45, 0))
        disc(0, -0.275, 0.34, 0.073, 0.025, trim, gold, 12)
        disc(0, -0.291, 0.34, 0.053, 0.015, pine, oak, 12)
        block(0, -0.303, 0.34, 0.05, 0.015, 0.05, gilt, gold, 0, (0, 45, 0))
        block(0, -0.284, 0.105, 0.622, 0.018, 0.08, nut, oak, 0.007)
        for x in [-0.28, 0.28]:
            disc(x, -0.299, 0.105, 0.015, 0.012, gilt, gold, 6)
        # Same printer position as the first-generation till.
        block(0.034, -0.295, 0.092, 0.215, 0.014, 0.054, trim, gold, 0.005)
        block(0.034, -0.301, 0.092, 0.172, 0.008, 0.026, BLACK, iron, 0.002)
    # Brass service bell.
    with xf((-0.758, -0.18, 0.92)):
        cyl(0.133, 0.038, (0, 0, 0.02), dark, verts=16, kind=oak)
        lathe(
            [
                (0, 0.037),
                (0.129, 0.037),
                (0.129, 0.059),
                (0.104, 0.069),
                (0.1, 0.103),
                (0.079, 0.144),
                (0.046, 0.16),
                (0.013, 0.167),
                (0.013, 0.195),
                (0.036, 0.199),
                (0.034, 0.218),
                (0, 0.218),
            ],
            (0, 0, 0),
            gilt,
            verts=14,
            kind=gold,
        )
    for i, (x, y) in enumerate([(-0.268, 0.045), (-0.36, 0.056), (-0.17, -0.035)]):
        for j in range(i + 2):
            cyl(0.045, 0.013, (x, y, 0.927 + j * 0.014), gilt if j % 2 else trim, verts=10, kind=gold)
    # Tall hanging lane sign.
    cyl(0.035, 1.29, (-0.87, 0.309, 1.558), trim, kind=gold)
    for z in [1.003, 1.74, 2.119]:
        cyl(0.055, 0.054, (-0.87, 0.309, z), gilt, kind=gold)
    ball(0.072, (-0.87, 0.309, 2.222), gilt, kind=gold)
    block(-0.592, 0.31, 2.11, 0.613, 0.056, 0.061, nut)
    for x in [-0.691, -0.414]:
        torus(0.055, 0.011, (x, 0.31, 2.043), gilt, (0, 90, 0), kind=gold, seg=10, verts=4)
    block(-0.555, 0.31, 1.86, 0.525, 0.069, 0.301, trim, gold)
    block(-0.555, 0.271, 1.86, 0.477, 0.013, 0.256, None, label("sign_lane"), 0)


@model("fix_shelf")
def shelf():
    # Stepped unit with the same two rows and all eight stock anchors.
    block(0, 0, 0.065, 1.96, 0.815, 0.13, dark)
    block(0, 0, 0.245, 1.899, 0.807, 0.241, nut)
    for i in range(4):
        x = (i - 1.5) * 0.47
        block(x, -0.412, 0.244, 0.444, 0.083, 0.192, maple)
        block(x, -0.455, 0.244, 0.376, 0.017, 0.131, nut, oak, 0.004)
        disc(x, -0.48, 0.246, 0.04, 0.05, trim, gold, 8)
        slot(i + 1, (x, -0.2, 0.45))
    for i in range(4):
        slot(i + 5, ((i - 1.5) * 0.47, 0.2, 0.97))
    for j in range(9):
        block((j - 4) * 0.209, 0.435, 1.1, 0.208, 0.064, 1.353, "#763624" if j % 2 else nut, oak, 0)
    block(0, 0.038, 0.687, 1.854, 0.088, 0.475, dark)
    for y, z in [(-0.2, 0.45), (0.2, 0.97)]:
        block(0, y, z - 0.056, 1.965, 0.5, 0.112, maple)
        for h in [0.01, 0.096]:
            block(0, y - 0.254, z - h, 1.927, 0.014, 0.015, trim, gold, 0)
    for s in [-1, 1]:
        x = s * 0.937
        block(x, 0.31, 1.012, 0.11, 0.2, 1.904, nut)
        for z in [0.17, 0.79, 1.212, 1.606, 1.781]:
            block(x, 0.31, z, 0.127, 0.23, 0.067, IRON, iron)
            disc(x, 0.184, z, 0.021, 0.019, gilt, gold, 6)
        plate([(-0.06, 0.43), (0.06, 0.43), (0.06, 1.775), (-0.06, 1.775)], 0.082, (x, 0.28, 0), nut, axis="y", kind=oak)
        tube([(x, 0.3, 1.31), (x, 0.2, 1.448), (x, -0.074, 1.526), (x, -0.36, 1.55)], 0.034, IRON, kind=iron)
        for y, z in [(-0.204, 0.373), (0.17, 0.89)]:
            tube(
                [(x, y + 0.25, z - 0.211), (x, y + 0.19, z - 0.137), (x, y - 0.03, z - 0.064), (x, y - 0.189, z - 0.04)],
                0.026,
                IRON,
                kind=iron,
            )
        ball(0.061, (x, 0.312, 2.038), trim, kind=gold)
    block(0, 0.299, 1.864, 1.99, 0.124, 0.289, dark)
    block(0, 0.213, 1.864, 1.79, 0.08, 0.234, None, label("sign_shelf"), 0)
    block(0, 0.299, 2.022, 2, 0.18, 0.045, trim, gold)
    # Scalloped awning.
    for j in range(11):
        c = wine if not j % 2 else ivory
        x = (j - 5) * 0.181
        block(x, -0.051, 1.648, 0.181, 0.749, 0.05, c, "o", 0.002, (12, 0, 0))
        plate(
            [(-0.09, 0), (-0.09, -0.08), (-0.067, -0.131), (0, -0.153), (0.067, -0.131), (0.09, -0.08), (0.09, 0)],
            0.038,
            (x, -0.407, 1.585),
            c,
            axis="y",
        )
        if not j % 2:
            block(x, -0.431, 1.511, 0.044, 0.01, 0.044, gilt, gold, 0, (0, 45, 0))
    block(0, -0.424, 1.583, 2, 0.035, 0.031, gilt, gold)
    for s in [-1, 1]:
        arch(0.377 * s, 0.307, 2.04, 0.318, 0.105, 0.022, trim, gold)
    mount(0, 0.254, 2.097, 0.174)


@model("fix_fridge")
def fridge():
    metal = "#11314d"
    bronze = "#da7132"
    ice = glow("#5bedff", 1.12)
    block(0, 0.367, 1.073, 0.969, 0.182, 1.829, metal, iron, 0.038)
    block(0, 0.268, 1.077, 0.822, 0.027, 1.385, "#3589a5", "s")
    for z, h, w, d, c, k in [
        (0.084, 0.168, 0.997, 0.895, metal, iron),
        (0.178, 0.038, 1, 0.906, bronze, gold),
        (0.32, 0.254, 0.951, 0.866, "#185164", iron),
        (0.462, 0.097, 0.99, 0.895, metal, iron),
        (1.853, 0.206, 0.966, 0.859, metal, iron),
        (1.976, 0.065, 1, 0.9, bronze, gold),
        (2.025, 0.06, 0.885, 0.799, metal, iron),
    ]:
        block(0, 0, z, w, d, h, c, k, 0.015)
    for i in range(11):
        block((i - 5) * 0.064, -0.443, 0.311, 0.033, 0.033, 0.137, metal, iron, 0, (0, 16, 0))
    for x in [-0.432, 0.432]:
        block(x, 0, 1.104, 0.086, 0.802, 1.548, "#1a556c", iron)
        for y in [-0.387, 0.344]:
            cyl(0.061, 1.743, (x, y, 1.059), bronze, verts=10, kind=gold)
            for z in [0.262, 0.441, 1.761, 1.923]:
                cyl(0.072, 0.072, (x, y, z), trim, verts=10, kind=gold)
        for y in [-0.233, 0.105]:
            tube([(x, y, 1.736), (x * 1.11, y, 1.645), (x * 1.11, y, 0.692), (x, y, 0.568)], 0.022, bronze, kind=gold)
        block(x * 0.882, 0.23, 1.1, 0.026, 0.041, 1.288, "#55eaff", ice, 0)
        # Copper handles
        tube(
            [(x * 0.935, -0.373, 0.838), (x * 0.912, -0.469, 0.903), (x * 0.912, -0.469, 1.338), (x * 0.935, -0.373, 1.399)],
            0.021,
            trim,
            kind=gold,
        )
    for i in range(3):
        z = 1.4125 - 0.45 * i
        block(0, -0.01, z - 0.027, 0.808, 0.656, 0.054, "#20687a", iron, 0.006)
        block(0, -0.343, z - 0.043, 0.799, 0.024, 0.019, "#55eaff", ice, 0)
        for j in range(2):
            slot(1 + i * 2 + j, (-0.2 + j * 0.4, -0.14, z))
    block(0, -0.366, 1.127, 0.784, 0.012, 1.248, "#77ecff", glass("#77ecff", 0.115), 0)
    block(0, -0.438, 1.857, 0.704, 0.03, 0.157, None, label("sign_fridge"), 0)
    # Crystal condenser, inset with a radiating snowflake.
    arch(0, 0.21, 2.035, 0.386, 0.326, 0.034, bronze, gold)
    for i in range(-2, 3):
        with xf((0.113 * i, 0.036, 2.047), rot=(0, i * 19, 0)):
            h = 0.436 - abs(i) * 0.104
            cyl(0.085, h * 0.72, (0, 0, h * 0.36), "#31c4f4", verts=5, r2=0.068, kind="s")
            cone(0.068, h * 0.28, (0, 0, h * 0.86), "#aaf9ff", verts=5, kind=ice)
    disc(0, -0.259, 2.052, 0.173, 0.085, trim, gold, 16)
    disc(0, -0.306, 2.052, 0.147, 0.038, metal, iron, 16)
    for i in range(6):
        with xf((0, -0.338, 2.052), rot=(0, 60 * i, 0)):
            block(0, 0, 0.063, 0.014, 0.012, 0.122, "#55eaff", ice, 0)
            for s in [-1, 1]:
                block(0.018 * s, 0, 0.084, 0.011, 0.012, 0.048, "#55eaff", ice, 0, (0, 42 * s, 0))
    for j in range(9):
        x = (j - 4) * 0.09
        h = 0.065 + (0.042 if j % 3 == 0 else 0)
        cone(0.047, h, (x, -0.39, 1.771 - h / 2), "#acf7ff", (180, 0, 0), verts=5, kind="s")
