"""The room and what stands about in it: wall modules, columns for each people's capital, windows and lamps, the
clutter behind the counter, the street outside the door and the flat upstairs. js/shop-room.js puts them together.

Wall pieces have their back at y = 0 (origin on the wall); floor pieces stand on z = 0 facing -Y.
Pieces the room tints per scheme or people (shop_wainscot, shop_crown, shop_post_*) are painted light on purpose."""
from shopkit import *
import shopkit

T, B, I, CL = srf("timber"), srf("brass"), srf("iron"), srfw("cloth")
L = label
BR, BR2, IR = "#fccf80", "#ffe0a0", "#565a66"
WD, WM, WL, WH = "#6b4629", "#7a5030", "#a87040", "#c08a4c"
WARM = glow("#ffc46a", 2.2)


def bottle(x, y, z, h, r, col, k=None, verts=7):
    """Coloured glass, corked. k: glows."""
    lathe([(0, 0), (r, 0), (r * 1.12, h * 0.12), (r * 1.1, h * 0.52), (r * 0.42, h * 0.74), (r * 0.4, h * 0.9), (0, h * 0.9)], (x, y, z), col, verts=verts, kind=k or "s", grad=0.35)
    cyl(r * 0.46, h * 0.12, (x, y, z + h * 0.95), "#c89858", verts=5)
    box((r * 1.1, 0.004, h * 0.2), (x, y - r * 1.1, z + h * 0.32), "#f4e8cc", bevel=0, grad=0)


def books(x, y, z, cols, w=0.05, h=0.2, d=0.14, bands=True):
    for i, c in enumerate(cols):
        hh = h * (0.85 + 0.15 * ((i * 7) % 3) / 2)
        lean = 9 if i == len(cols) - 1 else 0
        box((w, d, hh), (x + i * (w + 0.004) + (0.012 if lean else 0), y, z + hh / 2), c, bevel=0.005, rot=(0, -lean, 0))
        for q in (0.22, 0.78) if bands else ():
            box((w * 1.03, 0.004, hh * 0.05), (x + i * (w + 0.004) + (0.012 if lean else 0) - lean * 0.0025 * hh * (q - 0.5) * 6, y - d / 2 - 0.001, z + hh * q), "#e8c060", bevel=0, rot=(0, -lean, 0), grad=0)


def skull(x, y, z, r=0.065, turn=0):
    with xf((x, y, z), (0, 0, turn)):
        ball(r, (0, 0, r * 1.25), "#f0e6ca", scale=(1, 1.12, 0.95), seg=9)
        box((r * 1.1, r * 0.9, r * 0.6), (0, -r * 0.5, r * 0.42), "#f0e6ca", bevel=r * 0.15)
        for s in (-1, 1):
            ball(r * 0.29, (s * r * 0.4, -r * 0.93, r * 1.18), "#1c1218", seg=6, grad=0, scale=(1, 0.6, 1.1))
        for k in range(4):
            box((r * 0.2, r * 0.1, r * 0.24), ((k - 1.5) * r * 0.26, -r * 0.97, r * 0.36), "#fff8e4", bevel=0, grad=0)


def candle(x, y, z, h, r=0.03, flame="#ffc060", hot=2.0):
    cyl(r, h, (x, y, z + h / 2), "#f6ecd2", verts=7, r2=r * 0.92)
    tube([(x - r * 0.8, y - r * 0.5, z + h * 0.98), (x - r, y - r * 0.6, z + h * 0.6)], [r * 0.32, r * 0.18], "#fff8e4", verts=4, grad=0)
    lathe([(0, 0), (r * 0.5, r * 0.7), (0, r * 2.6)], (x, y, z + h + r * 0.25), flame, verts=5, kind=glow(flame, hot))


def lantern(x, y, z, s=1.0, k=WARM, col="#3c3e48"):
    """A six-sided lantern hanging from (x, y, z)."""
    with xf((x, y, z), scale=(s, s, s)):
        torus(0.028, 0.008, (0, 0, 0.0), col, rot=(90, 0, 0), seg=8, verts=4)
        lathe([(0, 0), (0.03, -0.01), (0.05, -0.05), (0.13, -0.1), (0.135, -0.115), (0, -0.115)], (0, 0, -0.02), col, verts=6)
        lathe([(0, -0.35), (0.06, -0.35), (0.088, -0.23), (0.08, -0.135), (0, -0.135)], (0, 0, 0), "#fff0c8", verts=6, kind=k)
        for a in range(0, 360, 60):
            q = math.radians(a)
            tube([(0.09 * math.cos(q), 0.09 * math.sin(q), -0.13), (0.099 * math.cos(q), 0.099 * math.sin(q), -0.23), (0.068 * math.cos(q), 0.068 * math.sin(q), -0.36)], 0.008, col, verts=3, grad=0)
        cyl(0.082, 0.028, (0, 0, -0.366), col, verts=6)
        ball(0.022, (0, 0, -0.392), col, seg=6)


# ================================================================ the walls (instanced along their length by js/shop-room.js)
@model("shop_wainscot", wear=0.5)
def _():
    # one metre: skirting, a raised panel, the chair rail (top 1.12)
    box((1.0, 0.05, 1.02), (0, -0.025, 0.55), "#a08a78", kind=T, bevel=0)
    box((1.0, 0.09, 0.2), (0, -0.045, 0.1), "#8a7464", kind=T, bevel=0.018)
    box((0.13, 0.03, 0.78), (0.435, -0.06, 0.6), "#c0a68e", kind=T, bevel=0.006)
    box((0.13, 0.03, 0.78), (-0.435, -0.06, 0.6), "#c0a68e", kind=T, bevel=0.006)
    box((0.76, 0.03, 0.1), (0, -0.06, 0.26), "#c0a68e", kind=T, bevel=0.006)
    box((0.76, 0.03, 0.1), (0, -0.06, 0.94), "#c0a68e", kind=T, bevel=0.006)
    box((0.62, 0.035, 0.46), (0, -0.05, 0.6), "#d8bca0", kind=T, bevel=0.017)
    box((1.0, 0.11, 0.05), (0, -0.055, 1.045), "#b89c84", kind=T, bevel=0.012)
    box((1.0, 0.15, 0.045), (0, -0.075, 1.09), "#dcc0a4", kind=T, bevel=0.014)


@model("shop_crown", wear=0.5)
def _():
    # one metre of cornice, hung from the top of the wall (origin at the top edge)
    box((1.0, 0.07, 0.2), (0, -0.035, -0.3), "#b89c84", kind=T, bevel=0.01)
    box((1.0, 0.13, 0.09), (0, -0.065, -0.16), "#d0b498", kind=T, bevel=0.018)
    for i in range(4):
        box((0.12, 0.09, 0.08), (-0.375 + i * 0.25, -0.1, -0.24), "#d8bca0", kind=T, bevel=0.01)
    box((1.0, 0.2, 0.12), (0, -0.1, -0.06), "#a08a78", kind=T, bevel=0.024)


def post_base(col="#b89c84"):
    box((0.36, 0.2, 0.26), (0, -0.1, 0.13), col, kind=T, bevel=0.024)


@model("shop_post_hearthfolk", wear=0.5)
def _():
    # squared oak with a carved bracket and a wheat knot
    post_base()
    box((0.24, 0.14, 3.2), (0, -0.07, 1.65), "#c8ac90", kind=T, bevel=0.026)
    box((0.3, 0.18, 0.09), (0, -0.09, 1.09), "#dcc0a4", kind=T, bevel=0.016)
    for z, d in ((2.92, 0.62), (2.76, 0.4)):
        box((0.17, d, 0.15), (0, -d / 2, z), "#c0a48a", kind=T, bevel=0.022)
    box((0.3, 0.2, 0.14), (0, -0.1, 3.18), "#b89c84", kind=T, bevel=0.02)
    for i in range(3):
        for s in (-1, 1):
            ball(0.05, (s * 0.04, -0.145, 2.1 + i * 0.1), "#f0d49a", scale=(0.62, 0.4, 1.1), rot=(0, s * 24, 0), seg=6)
    ball(0.045, (0, -0.145, 2.42), "#f0d49a", scale=(0.6, 0.4, 1.3), seg=6)
    lantern(0, -0.54, 2.84, 0.95)


@model("shop_post_mosskin", wear=0.3)
def _():
    # a tree that was here first
    K = srf("bark")
    tube([(0.02, -0.08, 0), (-0.03, -0.1, 0.5), (0.04, -0.09, 1.2), (-0.03, -0.09, 2.0), (0.03, -0.1, 2.8), (0.0, -0.1, 3.3)], [0.24, 0.17, 0.145, 0.15, 0.17, 0.24], "#b89a78", verts=9, kind=K, grad=0.1)
    for x, y, r in ((-0.2, -0.16, 0.09), (0.18, -0.2, 0.08), (0.0, -0.28, 0.07)):
        tube([(x * 0.4, y * 0.5, 0.42), (x * 0.9, y * 0.9, 0.16), (x * 1.6, y * 1.4, 0.02)], [r, r * 0.8, r * 0.35], "#a88a68", verts=6, kind=K)
    tube([(0.0, -0.12, 2.5), (0.04, -0.36, 2.82), (-0.02, -0.6, 2.9)], [0.09, 0.06, 0.035], "#b89a78", verts=6, kind=K)
    for z, s, r in ((1.42, 1, 0.13), (1.6, 1, 0.1), (2.16, -1, 0.14), (2.32, -1, 0.1), (0.8, -1, 0.11)):
        lathe([(0, 0), (r, 0.0), (r * 0.95, 0.035), (r * 0.5, 0.06), (0, 0.065)], (s * 0.11, -0.2, z), "#f0a04a", verts=8, grad=0.2)
    for x, y, z in ((0.12, -0.2, 2.62), (-0.1, -0.24, 3.0), (0.06, -0.56, 2.96), (-0.13, -0.18, 1.0)):
        ball(0.12, (x, y, z), "#8fb04a", scale=(1.2, 0.9, 0.55), seg=7, kind=srfw("moss"))
    lantern(-0.02, -0.57, 2.86, 0.9, glow("#c8ff8a", 1.8))


@model("shop_post_brassborn", wear=0.5)
def _():
    # a riveted column with a pipe that ticks
    box((0.38, 0.22, 0.22), (0, -0.11, 0.11), "#9aa0ac", kind=I, bevel=0.03)
    box((0.22, 0.13, 3.1), (0, -0.065, 1.7), "#a8aeba", kind=I, bevel=0.018)
    for s in (-1, 1):
        box((0.05, 0.17, 3.1), (s * 0.12, -0.085, 1.7), "#c0c6d2", kind=I, bevel=0.01)
    for i in range(9):
        for s in (-1, 1):
            ball(0.02, (s * 0.12, -0.172, 0.42 + i * 0.32), BR2, seg=5, kind=B, grad=0)
    box((0.34, 0.24, 0.12), (0, -0.12, 3.18), "#9aa0ac", kind=I, bevel=0.02)
    tube([(0.0, -0.17, 0.2), (0.0, -0.17, 2.2), (0.0, -0.3, 2.4), (0.0, -0.3, 3.2)], 0.045, BR, verts=8, kind=B)
    for z in (0.7, 1.5):
        cyl(0.062, 0.06, (0, -0.17, z), BR2, verts=8, kind=B)
    cyl(0.1, 0.05, (0, -0.22, 1.86), BR, rot=(90, 0, 0), verts=12, kind=B)
    cyl(0.082, 0.052, (0, -0.226, 1.86), "#fff6e0", rot=(90, 0, 0), verts=12, grad=0)
    box((0.01, 0.006, 0.07), (0.015, -0.256, 1.88), "#c63f2e", rot=(0, 40, 0), bevel=0, grad=0)
    lathe([(0.0, 0.0), (0.1, 0.02), (0.12, 0.08), (0.1, 0.2), (0.05, 0.25), (0, 0.25)], (0, -0.4, 2.42), "#ffe0a0", verts=9, kind=WARM)
    tube([(0, -0.3, 2.8), (0, -0.4, 2.78), (0, -0.4, 2.66)], 0.026, BR, verts=6, kind=B)


@model("shop_post_tuskling", wear=0.45)
def _():
    # a whole log, lashed with rope, a pair of tusks for a bracket
    tube([(0, -0.09, 0), (0.01, -0.1, 1.0), (-0.01, -0.1, 2.2), (0, -0.09, 3.3)], [0.2, 0.17, 0.165, 0.18], "#c8a480", verts=9, kind=srf("bark"), grad=0.1)
    for z in (0.95, 2.35, 3.0):
        for k in range(4):
            torus(0.18, 0.024, (0, -0.1, z + k * 0.043), "#f0d8a4", rot=(3, 4, 0), seg=10, verts=4)
    for s in (-1, 1):
        tube([(s * 0.08, -0.2, 2.42), (s * 0.24, -0.4, 2.5), (s * 0.27, -0.56, 2.72), (s * 0.2, -0.6, 2.94)], [0.06, 0.052, 0.035, 0.008], "#fff2d4", verts=7, kind=srfw("bone"))
    box((0.3, 0.04, 0.4), (0, -0.27, 1.72), "#c8502a", kind=CL, bevel=0.004)
    plate([(-0.15, 0), (0.15, 0), (0.1, -0.1), (0.05, 0), (0, -0.12), (-0.05, 0), (-0.1, -0.1)], 0.03, (0, -0.27, 1.53), "#e8b850", axis="y", grad=0, kind=CL)
    skull(0, -0.28, 1.68, 0.07)
    lantern(0, -0.42, 2.5, 0.9)
    tube([(0, -0.2, 2.62), (0, -0.42, 2.6), (0, -0.42, 2.52)], 0.02, "#f0d8a4", verts=4)


@model("shop_post_glimmerfae", wear=0.35)
def _():
    # pale and slender, wound with light
    W = "#efe4ff"
    lathe([(0, 0), (0.2, 0), (0.21, 0.06), (0.14, 0.16), (0.09, 0.3), (0.075, 1.0), (0.08, 2.4), (0.12, 2.8), (0.19, 3.05), (0.21, 3.2), (0.2, 3.3), (0, 3.3)], (0, -0.14, 0), W, verts=10, kind=srfw("stone_smooth"), grad=0.08)
    pts = [(0.115 * math.cos(a * 0.62), -0.14 + 0.115 * math.sin(a * 0.62), 0.3 + a * 0.083) for a in range(30)]
    tube(pts, 0.02, "#d8a8ff", verts=4, kind="s", grad=0)
    for a in range(5, 30, 6):
        x, y, z = pts[a]
        plate([(0, 0), (0.06, 0.05), (0.13, 0.03), (0.07, -0.02)], 0.01, (x, y - 0.02, z), "#a8e8c0", rot=(20, -20, a * 35), grad=0.1)
    for s in (-1, 1):
        tube([(s * 0.05, -0.2, 2.6), (s * 0.2, -0.36, 2.86), (s * 0.1, -0.52, 3.02), (s * 0.02, -0.5, 2.9)], [0.035, 0.026, 0.018, 0.01], W, verts=5)
    lathe([(0, -0.34), (0.055, -0.2), (0.07, -0.1), (0, 0.04)], (0, -0.5, 2.88), "#d8b0ff", verts=6, kind=glow("#d0a0ff", 1.8))


@model("shop_pendant")
def _():
    # a wagon wheel with candles on it, hung on three chains: what a grocer calls a chandelier. Origin at the wheel.
    n = 12
    for i in range(n):
        a = 360 / n * i
        with xf((0, 0, 0), (0, 0, a)):
            box((0.085, 0.27, 0.07), (0.48, 0, 0), (WH, WL, "#b47c48")[i % 3], kind=T, bevel=0.012)
    torus(0.525, 0.016, (0, 0, 0), IR, seg=18, verts=4)
    for a in (0, 60, 120):
        box((0.95, 0.055, 0.045), (0, 0, 0), WM, rot=(0, 0, a), kind=T, bevel=0)
    cyl(0.1, 0.12, (0, 0, 0), WM, verts=10, kind=T, bevel=0.014)
    for i in range(6):
        a = math.radians(i * 60 + 30)
        x, y = 0.48 * math.cos(a), 0.48 * math.sin(a)
        cyl(0.062, 0.016, (x, y, 0.044), BR, verts=8, r2=0.07)
        cyl(0.034, 0.09 + 0.03 * (i % 3), (x, y, 0.09 + 0.015 * (i % 3)), "#fff4dc", verts=7)
        lathe([(0, 0), (0.03, 0.03), (0.022, 0.06), (0, 0.11)], (x, y, 0.145 + 0.03 * (i % 3)), "#ffc060", verts=6, kind=glow("#ffb050", 2.2))
    for i in range(3):
        a = math.radians(i * 120)
        tube([(0.46 * math.cos(a), 0.46 * math.sin(a), 0.03), (0.02 * math.cos(a), 0.02 * math.sin(a), 0.62)], 0.011, "#7a6a58", verts=4)
    torus(0.04, 0.011, (0, 0, 0.65), "#7a6a58", rot=(90, 0, 0), seg=8, verts=4)
    for k in range(5):
        torus(0.03, 0.01, (0, 0, 0.72 + k * 0.08), "#7a6a58", rot=(90, 0, 90 * (k % 2)), seg=8, verts=3)


# ================================================================ wall pieces
@model("shop_window")
def _():
    sculta("shop_window")
    # the sill garden: a candle, a glowing cap in a pot, a cat made of soot that never moves
    candle(-0.45, -0.12, 0, 0.12)
    lathe([(0, 0), (0.05, 0), (0.07, 0.08), (0.058, 0.08), (0, 0.06)], (0.42, -0.12, 0), "#c8704a", verts=8)
    cyl(0.014, 0.07, (0.42, -0.12, 0.1), "#fff0d0", verts=5)
    ball(0.055, (0.42, -0.12, 0.14), "#c07ae8", scale=(1, 1, 0.62), seg=8, kind="s")


@model("shop_sconce")
def _():
    lathe([(0, 0), (0.09, 0), (0.1, 0.02), (0.05, 0.035), (0, 0.035)], (0, 0, 0.02), BR, rot=(90, 0, 0), verts=10, kind=B)
    tube([(0, -0.02, 0.02), (0, -0.14, -0.05), (0, -0.25, 0.0), (0, -0.28, 0.09)], [0.02, 0.018, 0.016, 0.02], BR, verts=6, kind=B)
    lathe([(0, 0), (0.05, 0.0), (0.075, 0.03), (0.07, 0.035), (0, 0.02)], (0, -0.28, 0.08), BR2, verts=9, kind=B)
    candle(0, -0.28, 0.1, 0.12, 0.034)
    lathe([(0.055, 0), (0.1, 0.1), (0.085, 0.24), (0.06, 0.28)], (0, -0.28, 0.1), "#ffe0a8", verts=9, kind=glass("#ffdca0", 0.25))


@model("shop_wallshelf")
def _():
    box((1.24, 0.25, 0.045), (0, -0.125, 0), WL, kind=T, bevel=0.012)
    for x in (-0.46, 0.46):
        plate([(0, 0), (0, -0.24), (0.05, -0.2), (0.09, -0.09), (0.2, -0.04), (0.2, 0)], 0.045, (x, 0, -0.02), WD, rot=(0, 0, -90), axis="y", kind=T, bevel=0.006)
    G = glow("#9dff8a", 0.9)
    bottle(-0.5, -0.12, 0.022, 0.25, 0.046, "#8a4ac8")
    bottle(-0.38, -0.15, 0.022, 0.17, 0.05, "#8aff6a", G)
    books(-0.27, -0.12, 0.022, ("#a83a2c", "#2d8580", "#6b3f8f", "#c8923a"))
    skull(0.08, -0.14, 0.02, 0.062, 14)
    lathe([(0, 0), (0.06, 0), (0.075, 0.03), (0.075, 0.13), (0.055, 0.16), (0.06, 0.17), (0, 0.175)], (0.3, -0.12, 0.022), "#e0cfa0", verts=9)
    ball(0.055, (0.3, -0.12, 0.19), "#c8503a", scale=(1, 1, 0.4), seg=8)
    bottle(0.44, -0.14, 0.022, 0.2, 0.036, "#38b8d0")
    bottle(0.54, -0.11, 0.022, 0.27, 0.042, "#e08030")
    # things hang underneath: garlic, a ladle
    tube([(0.12, -0.17, -0.02), (0.12, -0.18, -0.3)], 0.008, "#e8d8b0", verts=3)
    for z, s in ((-0.1, 1), (-0.17, -1), (-0.24, 1), (-0.3, -1)):
        ball(0.036, (0.12 + s * 0.022, -0.185, z), "#f8ecd8", scale=(1, 1, 0.9), seg=7)


@model("shop_clock")
def _():
    # a wall clock with a thirteenth hour, back at y 0, origin at its middle
    cyl(0.3, 0.07, (0, -0.035, 0), WM, rot=(90, 0, 0), verts=18, bevel=0.014, kind=T)
    torus(0.262, 0.026, (0, -0.075, 0), BR, rot=(90, 0, 0), seg=18, verts=5, kind=B)
    cyl(0.25, 0.012, (0, -0.074, 0), None, rot=(90, 0, 0), verts=18, kind=L("clock_face", "t"))
    for a, l, w, c in ((40, 0.17, 0.02, "#2a1a14"), (160, 0.12, 0.028, "#2a1a14"), (275, 0.18, 0.01, "#c02a1c")):
        with xf((0, -0.088, 0), (0, a, 0)):
            plate([(-w / 2, -0.03), (w / 2, -0.03), (w * 0.7, l * 0.7), (0, l), (-w * 0.7, l * 0.7)], 0.008, (0, 0, 0), c, axis="y", grad=0)
    ball(0.024, (0, -0.094, 0), BR2, seg=7, kind=B)
    plate([(-0.13, -0.24), (0.13, -0.24), (0.13, -0.66), (0.08, -0.74), (0, -0.78), (-0.08, -0.74), (-0.13, -0.66)], 0.1, (0, -0.05, 0), WM, axis="y", kind=T, bevel=0.012)
    box((0.17, 0.01, 0.36), (0, -0.103, -0.46), "#241820", bevel=0, grad=0)
    with xf((0, -0.112, -0.31), (0, 12, 0)):
        box((0.014, 0.008, 0.24), (0, 0, -0.12), BR, bevel=0, kind=B)
        cyl(0.048, 0.014, (0, 0, -0.27), BR2, rot=(90, 0, 0), verts=12, kind=B)
    for s in (-1, 1):                                                             # two little bat ears, for the cuckoo it has instead
        plate([(0, 0), (0.12, 0.03), (0.1, 0.16)], 0.03, (s * 0.1, -0.04, 0.26), WL, axis="y", kind=T, rot=(0, 0, 0 if s > 0 else 180), bevel=0.004)


def poster(cell, w=0.6, h=0.78, frame=WM):
    box((w, 0.012, h), (0, -0.02, 0), None, bevel=0, kind=L(cell))
    for s in (-1, 1):
        box((0.055, 0.045, h + 0.1), (s * (w / 2 + 0.022), -0.022, 0), frame, kind=T, bevel=0.01)
        box((w + 0.1, 0.045, 0.055), (0, -0.022, s * (h / 2 + 0.022)), frame, kind=T, bevel=0.01)


for _c in "abcd":
    def _mk(c=_c):
        def f():
            poster("poster_" + c, frame={"a": WM, "b": "#8a6a2c", "c": WD, "d": "#5a7a4a"}[c])
            if c == "a":
                box((0.05, 0.03, 0.05), (0, -0.04, 0.4), "#c63f2e", bevel=0.01)
        return f
    model("shop_poster_" + _c)(_mk())


@model("shop_menu")
def _():
    # today's board, with a shelf for the chalk
    poster("menu_board", 0.72, 0.72, WL)
    box((0.7, 0.09, 0.03), (0, -0.06, -0.41), WL, kind=T, bevel=0.006)
    for x, c in ((-0.2, "#fff"), (-0.1, "#ffd870"), (0.12, "#ff9a8a")):
        cyl(0.011, 0.07, (x, -0.075, -0.385), "#ffffff" if c == "#fff" else c, rot=(0, 90, 12), verts=6, grad=0)


@model("shop_tapestry")
def _():
    # a hanging for a long wall; the cloth takes the house colour (tint)
    tube([(-0.62, -0.06, 0), (0.62, -0.06, 0)], 0.022, BR, verts=7, kind=B)
    for s in (-1, 1):
        ball(0.045, (s * 0.63, -0.06, 0), BR2, seg=8, kind=B)
    bm = bmesh.new()
    n, m = 14, 6
    def pt(i, j, back):
        return (-0.52 + 1.04 * i / n, -0.05 - 0.02 * math.sin(i * 1.5) * (0.3 + j / m) + back, -0.02 - (1.3 + 0.12 * (1 - abs(i / n * 2 - 1))) * j / m)
    fr = [[bm.verts.new(pt(i, j, 0)) for i in range(n + 1)] for j in range(m + 1)]
    bk = [[bm.verts.new(pt(i, j, 0.012)) for i in range(n + 1)] for j in (0, m)]
    for j in range(m):
        for i in range(n):
            bm.faces.new((fr[j][i], fr[j + 1][i], fr[j + 1][i + 1], fr[j][i + 1]))
    for i in range(n):
        bm.faces.new((bk[0][i + 1], bk[1][i + 1], bk[1][i], bk[0][i]))
        bm.faces.new((fr[m][i + 1], fr[m][i], bk[1][i], bk[1][i + 1])); bm.faces.new((fr[0][i], fr[0][i + 1], bk[0][i + 1], bk[0][i]))
    bm.faces.new([fr[j][0] for j in range(m + 1)] + [bk[1][0], bk[0][0]]); bm.faces.new([fr[j][n] for j in range(m, -1, -1)] + [bk[0][n], bk[1][n]])
    shopkit._emit(bm, (0, 0, 0), None, "#c23a48", CL, 0.3)
    G = "#f0c860"
    for s in (-1, 1):
        box((0.035, 0.012, 1.24), (s * 0.45, -0.085, -0.66), G, bevel=0, grad=0.1)
    box((0.94, 0.012, 0.035), (0, -0.085, -0.1), G, bevel=0, grad=0.1)
    cyl(0.26, 0.012, (0, -0.086, -0.62), G, rot=(90, 0, 0), verts=18, grad=0.1)      # a trolley, rampant
    cyl(0.23, 0.012, (0, -0.09, -0.62), "#3a2030", rot=(90, 0, 0), verts=18, grad=0.1)
    with xf((0, -0.098, -0.62), (0, -14, 0)):
        plate([(-0.13, 0.09), (0.12, 0.09), (0.09, -0.04), (-0.09, -0.04)], 0.01, (0, 0, 0), G, axis="y", grad=0)
        for x in (-0.06, 0.0, 0.06):
            box((0.01, 0.012, 0.1), (x, -0.002, 0.03), "#3a2030", bevel=0, grad=0)
        box((0.012, 0.01, 0.12), (0.135, 0, 0.12), G, rot=(0, 20, 0), bevel=0, grad=0)
        for x in (-0.06, 0.06):
            cyl(0.026, 0.01, (x, 0, -0.09), G, rot=(90, 0, 0), verts=9, grad=0)


@model("shop_staffdoor")
def _():
    # a narrow door in the back wall; something is keeping it shut from the other side
    for s in (-1, 1):
        box((0.13, 0.14, 2.2), (s * 0.55, -0.07, 1.1), WM, kind=T, bevel=0.018)
    box((1.34, 0.18, 0.16), (0, -0.09, 2.24), WL, kind=T, bevel=0.02)
    for i in range(4):
        box((0.236, 0.05, 2.12), (-0.357 + i * 0.238, -0.03, 1.08), ("#3d9f98", "#36908a", "#44a8a0", "#388f88")[i], kind=T, bevel=0.01)
    for z in (0.4, 1.75):
        box((0.86, 0.02, 0.09), (0.0, -0.066, z), IR, kind=I, bevel=0.005)
    cyl(0.16, 0.02, (0, -0.066, 1.42), BR, rot=(90, 0, 0), verts=14, kind=B)
    cyl(0.13, 0.024, (0, -0.068, 1.42), "#ffd070", rot=(90, 0, 0), verts=14, kind=glow("#ffb858", 0.9))
    skull(0, -0.07, 1.33, 0.05)
    ball(0.035, (0.36, -0.1, 1.0), BR2, seg=8, kind=B)
    for x, a in ((-0.2, 34), (0.16, -20)):                                       # claw marks
        for k in range(3):
            box((0.014, 0.006, 0.22), (x + k * 0.04, -0.057, 0.75), "#1f4a48", rot=(0, a, 0), bevel=0, grad=0)


@model("shop_potrack")
def _():
    # hanging things for a wall: pans, herbs, a leg of something
    tube([(-0.7, -0.14, 0), (0.7, -0.14, 0)], 0.018, IR, verts=6, kind=I)
    for x in (-0.6, 0.6):
        tube([(x, 0, 0.1), (x, -0.1, 0.08), (x, -0.14, 0)], 0.016, IR, verts=5, kind=I)
    for x, r, c in ((-0.52, 0.15, "#ffb070"), (-0.2, 0.12, "#ffb070")):
        tube([(x, -0.14, 0), (x, -0.13, -0.18)], 0.012, IR, verts=4, kind=I)
        cyl(r, 0.05, (x, -0.1, -0.2 - r), "#e8935a", rot=(90, 0, 0), verts=14, bevel=0.01, kind="s")
        cyl(r * 0.8, 0.052, (x, -0.104, -0.2 - r), "#a85a34", rot=(90, 0, 0), verts=14, kind="s", grad=0)
    with xf((0.1, -0.14, -0.02)):                                                # herbs, upside down
        for i in range(7):
            a = i * 52
            with xf((0, 0, 0), (0, (i - 3) * 6, 0)):
                plate([(0, 0), (0.02, -0.16), (0.055, -0.24), (0.0, -0.36), (-0.055, -0.24), (-0.02, -0.16)], 0.012, (0, (i % 3 - 1) * 0.02, 0), ("#7aa84a", "#8fbc58", "#668f3c")[i % 3], axis="y")
        cyl(0.03, 0.03, (0, 0, -0.09), "#c63f2e", verts=8)
    lathe([(0, -0.5), (0.06, -0.49), (0.12, -0.4), (0.13, -0.28), (0.08, -0.14), (0.03, -0.06), (0.028, 0.0), (0, 0.0)], (0.44, -0.15, 0), "#c8603c", verts=10, kind="s", grad=0.2)
    ball(0.036, (0.44, -0.15, -0.0), "#fff2d8", seg=6)


# ================================================================ floor pieces along the back walls
@model("shop_candles")
def _():
    lathe([(0, 0), (0.17, 0), (0.18, 0.02), (0.16, 0.035), (0, 0.025)], (0, 0, 0), BR, verts=12, kind=B)
    G = "#d8ffb0"
    for x, y, h in ((-0.07, 0.03, 0.22), (0.04, 0.07, 0.13), (0.07, -0.02, 0.29), (-0.02, -0.02, 0.09)):
        candle(x, y, 0.025, h, 0.032, G)
    skull(-0.05, -0.1, 0.02, 0.055, -20)


@model("shop_barrel")
def _():
    # pickled somethings; one is looking out
    for i in range(14):
        a0, a1 = math.radians(i * 360 / 14), math.radians((i + 1) * 360 / 14)
        bm = bmesh.new()
        prof = ((0.25, 0), (0.3, 0.18), (0.322, 0.42), (0.3, 0.66), (0.25, 0.86), (0.215, 0.86), (0.23, 0.7))
        rows = [[bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for a in (a0 + 0.018, a1 - 0.018)] for r, z in prof]
        for p, q in zip(rows, rows[1:]):
            bm.faces.new((p[0], p[1], q[1], q[0]))
        for k in (0, 1):
            bm.faces.new([rows[j][k] for j in range(5)] + [rows[5][k], rows[6][k]])
        bm.faces.new((rows[0][0], rows[-1][0], rows[-1][1], rows[0][1]))
        shopkit._emit(bm, (0, 0, 0), None, ("#a87040", "#96623a", "#b47c48")[i % 3], T, 0.25)
    cyl(0.24, 0.6, (0, 0, 0.32), "#3a2418", verts=12, grad=0)
    for z, r in ((0.13, 0.305), (0.72, 0.305)):
        lathe([(r - 0.05, -0.03), (r, -0.03), (r, 0.03), (r - 0.05, 0.03)], (0, 0, z), IR, verts=16, kind=I, grad=0)
    cyl(0.232, 0.012, (0, 0, 0.79), "#7fd05a", verts=14, kind=glow("#7fe060", 0.6))
    for x, y, r in ((0.08, 0.05, 0.05), (-0.1, 0.03, 0.045), (0.0, -0.12, 0.05)):
        ball(r, (x, y, 0.8), "#5f9a3a", seg=8, scale=(1.5, 0.8, 0.6), rot=(0, 0, x * 700), kind="s")
    ball(0.055, (0.13, -0.08, 0.82), "#fff6e0", seg=9, kind="s")
    ball(0.028, (0.15, -0.118, 0.838), "#5a2a7a", seg=6, grad=0)


def crate(s, loc, turn, c):
    with xf(loc, (0, 0, turn)):
        h = s * 0.78
        box((s * 0.94, s * 0.94, h * 0.96), (0, 0, h / 2), "#5a3a24", bevel=0)
        for k in range(3):
            z = h * (0.19 + k * 0.31)
            for y in (-1, 1):
                box((s * 0.98, 0.024, h * 0.27), (0, y * s * 0.48, z), c, kind=T, bevel=0.006)
                with xf((0, 0, 0), (0, 0, 90)):
                    box((s * 0.98, 0.024, h * 0.27), (0, y * s * 0.48, z), c, kind=T, bevel=0.006)
        for x in (-1, 1):
            for y in (-1, 1):
                box((0.055, 0.055, h), (x * s * 0.485, y * s * 0.485, h / 2), WD, kind=T, bevel=0.006)


@model("shop_crates")
def _():
    crate(0.6, (-0.1, 0, 0), 6, WL)
    crate(0.46, (-0.06, 0.02, 0.47), -18, WH)
    for x, y, c in ((-0.16, -0.06, "#d8402c"), (0.0, 0.08, "#f0a83a"), (-0.02, -0.1, "#6fae48"), (0.08, -0.02, "#d8402c"), (-0.12, 0.08, "#f0a83a"), (-0.03, 0.0, "#e8582c")):
        ball(0.085, (x - 0.04, y + 0.02, 0.86 + (0.07 if c == "#e8582c" else 0)), c, scale=(1, 1, 0.92), seg=8, kind="s", grad=0.35)
        cyl(0.008, 0.035, (x - 0.04, y + 0.02, 0.945 + (0.07 if c == "#e8582c" else 0)), "#5a7a34", verts=4)
    with xf((0.42, -0.02, 0), (0, 0, -14)):
        box((0.36, 0.3, 0.24), (0, 0, 0.12), "#c89a64", bevel=0.008)
        box((0.365, 0.05, 0.245), (0, 0, 0.12), "#e8d8b0", bevel=0, grad=0)
        box((0.24, 0.004, 0.13), (0, -0.152, 0.12), None, bevel=0, kind=L("sign_cart"))


@model("shop_sacks")
def _():
    belly = [(0.265, 0.08), (0.285, 0.22), (0.25, 0.4)]
    profile = [(0, 0), (0.2, 0), *belly, (0.14, 0.5), (0.1, 0.53), (0.15, 0.6), (0.17, 0.62), (0.13, 0.61), (0, 0.56)]
    sides = 24  # align a vertex column with the front and each 15-degree fold
    for x, y, s, lean, cell, tie in ((-0.269, 0.115, 1.0, 3, "gen_sack", "#c8402f"), (0.253, 0.129, 0.92, -4, "flour_sacks", "#3a6ab0"), (0.012, -0.29, 0.78, 0, "bone_meal", "#8a3a2c")):
        with xf((x, y, 0), (lean, lean * 0.5, x * 90), (s, s, s)):
            lathe(profile, (0, 0, 0), "#d8bc8a", verts=-sides, grad=0.35, kind=srfw("canvas"))
            torus(0.115, 0.022, (0, 0, 0.53), tie, seg=10, verts=4)
            # Follow the same facets as the sack, including its widest ring. Trim the two
            # outer panels to constant width so the printed design stays rectangular.
            bm = bmesh.new()
            rows = []
            for radius, z in belly:
                row = []
                for i in range(-2, 3):
                    a = math.tau * i / sides
                    x0, y0 = radius * math.sin(a), -radius * math.cos(a)
                    if abs(i) == 2:
                        x1 = math.copysign(0.12, x0)
                        y0 += (x1 - x0) * math.tan(a * 0.75)
                        x0 = x1
                    row.append(bm.verts.new((x0, y0 - 0.0025, z)))
                rows.append(row)
            for lower, upper in zip(rows, rows[1:]):
                for i in range(len(lower) - 1):
                    bm.faces.new((lower[i], lower[i + 1], upper[i + 1], upper[i]))
            shopkit._emit(bm, (0, 0, 0), None, None, L(cell), 0.05)


@model("shop_plant")
def _():
    # a pot plant that has had someone
    lathe([(0, 0), (0.18, 0), (0.25, 0.28), (0.28, 0.3), (0.28, 0.37), (0.23, 0.37), (0.2, 0.31), (0, 0.31)], (0, 0, 0), "#c8704a", verts=12, grad=0.3)
    for i in range(12):
        box((0.06, 0.012, 0.045), (0.243 * math.cos(i * 0.5236), 0.243 * math.sin(i * 0.5236), 0.2), "#f0c890", rot=(0, 0, i * 30 + 90), bevel=0, grad=0)
    cyl(0.2, 0.02, (0, 0, 0.32), "#4a3420", verts=12, grad=0)
    for a, l, h, w in ((10, 0.52, 0.74, 0.12), (75, 0.42, 0.62, 0.11), (150, 0.5, 0.82, 0.12), (222, 0.44, 0.56, 0.11), (292, 0.48, 0.7, 0.12), (330, 0.34, 0.95, 0.1)):
        with xf((0, 0, 0.3), (0, 0, a)):
            bm = bmesh.new()
            rows = []
            for k in range(7):
                t = k / 6
                p = Vector((l * t, 0, h * math.sin(t * 2.2) * 0.98))
                ww = w * math.sin(min(1, t * 1.15 + 0.06) * math.pi) ** 0.7 + 0.004
                rows.append([bm.verts.new(p + Vector((0, -ww, 0.02))), bm.verts.new(p + Vector((0, 0, -0.018))), bm.verts.new(p + Vector((0, ww, 0.02)))])
            for r1, r2 in zip(rows, rows[1:]):
                for j in (0, 1):
                    bm.faces.new((r1[j], r2[j], r2[j + 1], r1[j + 1]))
            bk = [[bm.verts.new(v.co + Vector((0, 0, -0.012))) for v in r] for r in rows]
            for r1, r2 in zip(bk, bk[1:]):
                for j in (0, 1):
                    bm.faces.new((r1[j + 1], r2[j + 1], r2[j], r1[j]))
            for i in range(6):
                bm.faces.new((rows[i][0], bk[i][0], bk[i + 1][0], rows[i + 1][0])); bm.faces.new((bk[i][2], rows[i][2], rows[i + 1][2], bk[i + 1][2]))
            shopkit._emit(bm, (0, 0, 0), None, "#6fc04a" if a % 4 else "#54a23c", "s", 0.35)
    tube([(0, 0, 0.3), (0.03, -0.03, 0.7), (0.0, -0.1, 1.0)], [0.03, 0.026, 0.024], "#6a8a3a", verts=6)
    ball(0.13, (0, -0.13, 1.08), "#a04ac0", scale=(1, 1.15, 0.8), seg=10, rot=(-18, 0, 0), kind="s")
    ball(0.12, (0, -0.13, 1.0), "#c060d0", scale=(1, 1.15, 0.5), seg=10, rot=(22, 0, 0), kind="s")
    box((0.15, 0.1, 0.012), (0, -0.25, 1.03), "#f05a78", bevel=0.0, rot=(24, 0, 0), grad=0)
    for i in range(5):
        cone(0.015, 0.05, (-0.064 + i * 0.032, -0.255 + abs(i - 2) * 0.012, 1.065), "#fff8e4", verts=4, rot=(200, 0, 0), grad=0)
        cone(0.015, 0.05, (-0.064 + i * 0.032, -0.245 + abs(i - 2) * 0.012, 1.0), "#fff8e4", verts=4, grad=0)
    box((0.12, 0.05, 0.05), (0.12, -0.2, 0.355), "#5a3a24", rot=(0, 20, 30), bevel=0.012)       # a boot, unclaimed
    box((0.05, 0.05, 0.1), (0.165, -0.175, 0.4), "#5a3a24", rot=(0, 20, 30), bevel=0.012)


@model("shop_baskets")
def _():
    # a stack of hand baskets
    for i in range(4):
        z = 0.03 + i * 0.075
        lathe4 = [(-0.23, -0.16), (0.23, -0.16), (0.23, 0.16), (-0.23, 0.16)]
        box((0.46, 0.32, 0.2), (0, 0, z + 0.1), "#d8402c", bevel=0.022, taper=(1.14, 1.16), kind="s", grad=0.35)
        box((0.545, 0.39, 0.022), (0, 0, z + 0.198), "#ff6a4a", bevel=0.007, kind="s", grad=0)
    box((0.47, 0.32, 0.03), (0, 0, 0.445), "#6a1a14", bevel=0.0, grad=0)
    for y in (-0.07, 0.07):
        tube([(-0.26, y, 0.45), (-0.21, y * 0.6, 0.58), (0.21, y * 0.6, 0.58), (0.26, y, 0.45)], 0.015, "#3a3c46", verts=5)
    box((0.52, 0.38, 0.03), (0, 0, 0.015), "#3a3c46", bevel=0.008)
    for s in (-1, 1):
        for y in (-0.15, 0.15):
            cyl(0.03, 0.03, (s * 0.2, y, 0.0), "#2a2a30", rot=(0, 90, 0), verts=7)


@model("shop_broom")
def _():
    # mop bucket, broom, mop: aisle three
    lathe([(0, 0), (0.16, 0), (0.2, 0.28), (0.22, 0.3), (0.22, 0.33), (0.18, 0.33), (0.17, 0.28), (0, 0.28)], (0, 0, 0), "#f0c040", verts=12, kind="s", grad=0.3)
    cyl(0.17, 0.012, (0, 0, 0.285), "#6ad0c0", verts=12, kind=glow("#6ff0d8", 0.5))
    for x, y, r in ((0.05, -0.08, 0.04), (-0.05, -0.1, 0.03), (0.1, 0.02, 0.028)):
        ball(r, (x, y, 0.3), "#e0fff8", seg=7, kind="s", grad=0)
    tube([(-0.21, 0, 0.31), (-0.15, 0, 0.44), (0.15, 0, 0.44), (0.21, 0, 0.31)], 0.01, "#6a7482", verts=4)
    with xf((0.34, 0.12, 0), (-13, 6, 0)):
        cyl(0.02, 1.5, (0, 0, 0.87), WL, verts=7, kind=T)
        lathe([(0, 0), (0.17, 0), (0.12, 0.13), (0.05, 0.24), (0.03, 0.27), (0, 0.27)], (0, 0, 0), "#e0b860", verts=11, grad=0.4)
        for z in (0.17, 0.21):
            torus(0.088 - (z - 0.17) * 0.9, 0.01, (0, 0, z), "#c63f2e", seg=10, verts=4)
    with xf((-0.02, 0.02, 0.2), (8, -10, 0)):
        cyl(0.018, 1.2, (0, 0, 0.6), WM, verts=7, kind=T)


@model("shop_cauldron")
def _():
    # free samples, probably
    for a in (30, 150, 270):
        x, y = 0.3 * math.cos(math.radians(a)), 0.3 * math.sin(math.radians(a))
        tube([(x * 1.1, y * 1.1, 0), (x * 0.8, y * 0.8, 0.24)], 0.04, "#4a4c58", verts=6)
    for a in (0, 60, 120):
        cyl(0.05, 0.62, (0, 0, 0.06), WM, rot=(90, 0, a), verts=7, kind=T)
    for x, y, h in ((0.1, 0.05, 0.2), (-0.12, 0.02, 0.17), (0.0, -0.12, 0.15)):
        lathe([(0, 0), (0.055, 0.05), (0.03, h * 0.6), (0, h)], (x, y, 0.08), "#ffb050", verts=6, kind=glow("#ff9a3a", 2.4))
    lathe([(0, 0.16), (0.2, 0.17), (0.37, 0.28), (0.45, 0.46), (0.45, 0.6), (0.39, 0.74), (0.385, 0.77), (0.44, 0.81), (0.43, 0.85), (0.36, 0.85), (0.33, 0.78), (0, 0.78)], (0, 0, 0), "#5a5c6c", verts=18, kind="s", grad=0.35)
    torus(0.452, 0.02, (0, 0, 0.53), "#74768a", seg=18, verts=4, kind="s")
    for s in (-1, 1):
        torus(0.07, 0.016, (s * 0.47, 0, 0.64), "#8a8ca0", rot=(90, 0, 90), seg=9, verts=4, kind="s")
    GR = glow("#7fe060", 1.0)
    cyl(0.34, 0.012, (0, 0, 0.785), "#7fe060", verts=16, kind=GR)
    for x, y, r in ((0.12, 0.08, 0.075), (-0.14, 0.02, 0.055), (0.0, -0.18, 0.045), (-0.03, 0.17, 0.035), (0.2, -0.06, 0.03)):
        ball(r, (x, y, 0.79), "#c8ffb0", seg=8, scale=(1, 1, 0.75), kind=GR)
    tube([(0.1, -0.1, 0.78), (0.3, -0.34, 1.1), (0.36, -0.42, 1.16)], 0.018, WL, verts=5, kind=T)


@model("shop_cabinet")
def _():
    sculta("shop_cabinet")
    # the counter: scales, mortar, candle
    G = glow("#9dff8a", 1.0)
    lathe([(0, 0), (0.08, 0), (0.08, 0.015), (0.02, 0.03), (0.013, 0.26), (0.025, 0.28), (0, 0.3)], (-0.7, -0.05, 0.96), "#f0c050", verts=8, kind="s")
    box((0.36, 0.014, 0.014), (-0.7, -0.05, 1.22), "#f0c050", bevel=0.0, kind="s", rot=(0, 5, 0))
    for x, z in ((-0.87, 1.12), (-0.53, 1.09)):
        cyl(0.06, 0.014, (x, -0.05, z), "#f0c050", verts=9, kind="s", r2=0.07)
        tube([(x, -0.05, z + 0.11), (x, -0.05, z)], 0.004, "#8a6a30", verts=3)
    lathe([(0, 0), (0.05, 0), (0.085, 0.08), (0.075, 0.08), (0.05, 0.03), (0, 0.03)], (-0.3, -0.06, 0.96), "#a8a2b0", verts=9)
    tube([(-0.3, -0.06, 1.0), (-0.23, -0.1, 1.12)], [0.016, 0.022], "#c8c2d0", verts=5)
    candle(0.84, -0.1, 0.96, 0.15, 0.032)
    books(0.3, -0.04, 0.96, ("#2d8580", "#a83a2c", "#c8923a"), w=0.055, h=0.22, d=0.16, bands=False)
    skull(0.62, -0.08, 0.96, 0.05, 20)
    # the shelves: a row of bottles in colours that climb, books between
    cols = ("#8a4ac8", "#38b8d0", "#e85a3a", "#e8b030", "#d04a90", "#3a8ad0")
    for i in range(6):
        bottle(-0.84 + i * 0.145, 0.02, 1.3775, 0.2 + 0.06 * (i % 3), 0.042 + 0.006 * (i % 2), cols[i], verts=6)
    books(0.12, 0.05, 1.3775, ("#6b3f8f", "#a83a2c", "#2a7276", "#c8923a", "#2d8580"), w=0.05, h=0.24, bands=False)
    for i in range(3):
        lathe([(0, 0), (0.06, 0), (0.074, 0.03), (0.074, 0.14), (0.056, 0.165), (0, 0.165)], (0.52 + i * 0.165, 0.03, 1.3775), ("#e8d8a8", "#c0d4b0", "#e8bca8")[i], verts=9)
        cyl(0.062, 0.035, (0.52 + i * 0.165, 0.03, 1.555), ("#a83a2c", "#2a7276", "#6b3f8f")[i], verts=9)
    books(-0.86, 0.05, 1.7775, ("#a83a2c", "#c8923a", "#2d8580", "#6b3f8f"), w=0.05, h=0.22, bands=False)
    skull(-0.44, 0.02, 1.7775, 0.07, 16)
    lathe([(0, 0), (0.08, 0), (0.1, 0.05), (0.1, 0.2), (0.07, 0.25), (0.075, 0.27), (0, 0.27)], (-0.2, 0.03, 1.7775), "#8affa0", verts=10, kind=G)
    for i in range(5):
        bottle(0.14 + i * 0.165, 0.03, 1.7775, 0.18 + 0.06 * ((i + 1) % 3), 0.044, cols[(i + 2) % 6], verts=6)


@model("shop_gumball")
def _():
    # a gumball machine, except they blink
    lathe([(0, 0), (0.19, 0), (0.19, 0.04), (0.07, 0.1), (0.05, 0.2), (0.045, 0.55), (0.08, 0.62), (0.15, 0.67), (0.17, 0.88), (0.14, 0.92), (0, 0.92)], (0, 0, 0), "#d8402c", verts=12, kind="s", grad=0.3)
    torus(0.155, 0.016, (0, 0, 0.9), "#f0c050", seg=12, verts=4, kind="s")
    box((0.12, 0.03, 0.09), (0, -0.155, 0.77), "#c8d0dc", bevel=0.008, kind="s")
    cyl(0.028, 0.035, (0, -0.18, 0.79), "#f0c050", rot=(90, 0, 0), verts=8, kind="s")
    for x, y, z, c in ((0, -0.02, 1.0, "#2a7276"), (0.09, 0.03, 1.0, "#a03020"), (-0.09, 0.02, 1.01, "#4a7a2a"), (0.04, -0.09, 1.02, "#6b3f8f"), (-0.05, -0.08, 1.03, "#a03020"), (0.02, 0.09, 1.02, "#2a7276"), (0.06, -0.03, 1.1, "#4a7a2a"), (-0.06, 0.0, 1.11, "#6b3f8f"), (0.0, 0.06, 1.12, "#a03020"), (0.0, -0.05, 1.16, "#2a7276")):
        ball(0.052, (x, y, z), "#fff8ea", seg=7, grad=0.15, kind="s")
        d = Vector((x + 0.05, y - 0.13, 0.05)).normalized() * 0.043
        ball(0.023, (x + d.x, y + d.y, z + d.z), c, seg=5, grad=0)
    ball(0.2, (0, 0, 1.08), "#d8f4ff", seg=14, kind=glass("#d8f4ff", 0.22))
    lathe([(0.11, 0), (0.12, 0.02), (0.08, 0.06), (0.03, 0.08), (0.04, 0.11), (0, 0.13)], (0, 0, 1.25), "#d8402c", verts=12, kind="s")


@model("shop_hearth")
def _():
    sculta("shop_hearth")
    F = glow("#ff9a3a", 1.5)
    for x, y, a in ((0, 0.02, 90), (0.03, -0.1, 84), (-0.02, 0.0, 70)):
        cyl(0.065, 0.66, (x, y, 0.25 + (0.1 if a == 70 else 0)), "#6a4a34", rot=(0, a, 12), verts=8)
    for x, y, h, r in ((-0.14, 0.0, 0.4, 0.09), (0.05, 0.03, 0.56, 0.11), (0.2, -0.02, 0.34, 0.08), (-0.02, -0.08, 0.3, 0.07)):
        lathe([(0, 0), (r, h * 0.2), (r * 0.7, h * 0.5), (r * 0.25, h * 0.8), (0, h)], (x, y, 0.28), "#ffb050", verts=7, kind=F)
    # the mantel: skulls and candles, the founder's portrait over it
    candle(-0.8, -0.1, 1.675, 0.2, 0.04, "#ff9a3a", 1.5)
    candle(0.82, -0.08, 1.675, 0.13, 0.04, "#ff9a3a", 1.5)
    candle(0.72, -0.12, 1.675, 0.22, 0.036, "#ff9a3a", 1.5)
    skull(-0.55, -0.14, 1.675, 0.085, 18)


@model("shop_desk")
def _():
    # upstairs: a desk with the accounts nobody is going to like
    for x in (-0.42, 0.42):
        box((0.07, 0.5, 0.72), (x, 0, 0.36), WM, kind=T, bevel=0.01)
    box((0.98, 0.58, 0.05), (0, 0, 0.745), WH, kind=T, bevel=0.014)
    box((0.8, 0.04, 0.2), (0, -0.2, 0.62), WL, kind=T, bevel=0.008)
    for x in (-0.2, 0.2):
        ball(0.022, (x, -0.23, 0.62), BR2, seg=6, kind=B)
    box((0.9, 0.16, 0.24), (0, 0.2, 0.89), WM, kind=T, bevel=0.012)
    for i in range(4):
        box((0.19, 0.01, 0.17), (-0.32 + i * 0.213, 0.118, 0.89), "#3a2418", bevel=0, grad=0)
        box((0.12, 0.05, 0.1 + 0.03 * (i % 2)), (-0.32 + i * 0.213, 0.12, 0.87), ("#f4ecd8", "#e8c8a0", "#f8f4e8", "#d8c090")[i], rot=(0, 6, 0), bevel=0, grad=0)
    with xf((-0.08, -0.08, 0.775), (0, 0, 8)):                                     # the ledger, in red
        for s in (-1, 1):
            box((0.2, 0.27, 0.022), (s * 0.1, 0, 0.012), "#fbf4e0", rot=(0, -s * 4, 0), bevel=0.003, grad=0)
            for k in range(5):
                box((0.14, 0.006, 0.002), (s * 0.1, 0.09 - k * 0.04, 0.026), "#c02a1c" if s > 0 else "#4a4454", rot=(0, -s * 4, 0), bevel=0, grad=0)
    candle(0.36, -0.1, 0.77, 0.14, 0.03)
    lathe([(0, 0), (0.035, 0), (0.04, 0.04), (0.02, 0.05), (0, 0.05)], (0.2, 0.02, 0.77), "#2a2a40", verts=8, kind="s")
    plate([(0, 0), (0.02, 0.1), (0.012, 0.24), (-0.01, 0.2), (-0.014, 0.08)], 0.004, (0.2, 0.02, 0.8), "#f8f4ea", axis="y", rot=(8, 16, 30), grad=0.1)
    for k in range(5):
        cyl(0.03, 0.009, (-0.36, -0.12, 0.776 + k * 0.01), "#f0c050", verts=9, kind="s")
    # the stool
    cyl(0.17, 0.05, (0.02, -0.5, 0.46), WL, verts=12, kind=T, bevel=0.012)
    for a in (45, 165, 285):
        q = math.radians(a)
        tube([(0.02 + 0.1 * math.cos(q), -0.5 + 0.1 * math.sin(q), 0.45), (0.02 + 0.17 * math.cos(q), -0.5 + 0.17 * math.sin(q), 0)], 0.024, WM, verts=6, kind=T)


@model("shop_bed")
def _():
    sculta("shop_bed")
    # pillows, a patchwork quilt that hangs over the sides, and whoever that is
    for x, a in ((-0.4, 6), (0.4, -5)):
        with xf((x, 0.58, 0.6), (14, 0, a)):
            drift(0.72, 0.42, 0.12, (0, 0, -0.03), "#fff8ea", kind=CL, n=8, seed=3 + x, rough=0.3, over=0.05)
    pal = ("#b8503a", "#e8b050", "#4a8a90", "#8a5a9a", "#e8d8b0", "#6a8a4a", "#c8704a")
    nx, ny = 8, 6
    def q(u, v):
        x, y = -0.92 + 1.84 * u, -0.86 + 1.18 * v
        side = max(0, abs(x) - 0.82) / 0.1
        z = 0.575 + 0.022 * math.sin(u * 19 + v * 5) * math.sin(v * 13) - side * 0.26 + (0.05 if v > 0.92 else 0)
        z += 0.15 * math.exp(-(((x - 0.36) / 0.24) ** 2 + ((y + 0.02) / 0.42) ** 2))            # somebody is in there
        return Vector((x if side == 0 else math.copysign(0.86 + 0.02 * side, x), y, z))
    for i in range(nx):
        for j in range(ny):
            bm = bmesh.new()
            g = [[bm.verts.new(q((i + a / 2) / nx, (j + b / 2) / ny)) for a in range(3)] for b in range(3)]
            for b in range(2):
                for a in range(2):
                    bm.faces.new((g[b][a], g[b][a + 1], g[b + 1][a + 1], g[b + 1][a]))
            c = [bm.verts.new(g[b][a].co + Vector((0, 0, -0.03))) for b, a in ((0, 0), (0, 2), (2, 2), (2, 0))]
            bm.faces.new((c[3], c[2], c[1], c[0]))
            shopkit._emit(bm, (0, 0, 0), None, pal[(i * 3 + j * 5 + (i * j) % 3) % 7], CL, 0.05)
    for s in (-1, 1):                                                              # a moon and star on the headboard
        ball(0.05, (s * 0.3, 0.83, 1.08), BR2, seg=6, scale=(1, 0.4, 1), kind=B)
    ball(0.1, (0, 0.83, 1.14), BR, seg=10, scale=(1, 0.3, 1), kind=B)
    # one slipper; the other one is a mimic's
    ball(0.085, (0.55, -1.0, 0.05), "#c8704a", scale=(0.7, 1.4, 0.6), seg=8)


@model("shop_bank_chest")
def _():
    # the bank: iron bands, three locks, one eye open
    box((0.92, 0.58, 0.44), (0, 0, 0.26), WM, kind=T, bevel=0.016)
    for x in (-0.36, 0.0, 0.36):
        box((0.1, 0.61, 0.46), (x, 0, 0.26), BR, kind=B, bevel=0.01)
    box((0.96, 0.62, 0.06), (0, 0, 0.05), IR, kind=I, bevel=0.012)
    prof = [(-0.3, 0), (0.3, 0), (0.3, 0.06), (0.24, 0.17), (0.1, 0.235), (-0.1, 0.235), (-0.24, 0.17), (-0.3, 0.06)]
    with xf((0, 0, 0.49), (0, 0, 90)):
        plate(prof, 0.94, (0, 0, 0), WL, axis="y", kind=T, bevel=0.012)
        for x in (-0.36, 0.0, 0.36):
            plate([(a * 1.03, b * 1.04 + (0 if b == 0 else 0.006)) for a, b in prof], 0.1, (0, x, 0), BR, axis="y", kind=B, bevel=0.006)
    box((0.96, 0.62, 0.035), (0, 0, 0.485), IR, kind=I, bevel=0.008)
    for x in (-0.36, 0.36):
        box((0.12, 0.04, 0.14), (x, -0.31, 0.46), BR2, kind=B, bevel=0.012)
        box((0.024, 0.01, 0.05), (x, -0.332, 0.45), "#1a1014", bevel=0, grad=0)
    ball(0.075, (0, -0.29, 0.5), "#fff6d8", seg=10, scale=(1, 0.6, 1))
    ball(0.034, (0.008, -0.33, 0.5), "#3a8a4a", seg=8, scale=(1, 0.5, 1.2), grad=0)
    ball(0.016, (0.01, -0.346, 0.5), "#120a0c", seg=6, scale=(1, 0.5, 1.6), grad=0)
    box((0.44, 0.012, 0.18), (0, -0.312, 0.26), None, bevel=0, kind=L("sign_bank"))
    for x, y, z in ((0.5, -0.22, 0.012), (0.54, -0.12, 0.01), (0.46, -0.32, 0.01), (0.52, -0.2, 0.026)):
        cyl(0.034, 0.012, (x, y, z), BR2, verts=9, kind=B)


@model("shop_wardrobe")
def _():
    # upstairs: a wardrobe with an apron on the door and a sleeve that got out
    box((1.0, 0.54, 0.1), (0, 0, 0.05), WD, kind=T, bevel=0.016)
    box((0.96, 0.5, 1.75), (0, 0, 0.97), "#2a7276", kind=T, bevel=0.012)
    for s in (-1, 1):
        box((0.44, 0.03, 1.58), (s * 0.23, -0.26, 0.96), "#3d9f98", kind=T, bevel=0.012)
        box((0.3, 0.02, 0.62), (s * 0.23, -0.28, 1.34), "#78ccba", kind=T, bevel=0.009)
        box((0.3, 0.02, 0.62), (s * 0.23, -0.28, 0.6), "#78ccba", kind=T, bevel=0.009)
        ball(0.026, (s * 0.045, -0.3, 0.98), BR2, seg=7, kind=B)
    box((1.08, 0.6, 0.1), (0, -0.01, 1.89), WL, kind=T, bevel=0.024)
    plate([(-0.3, 0), (0.3, 0), (0.2, 0.09), (0, 0.15), (-0.2, 0.09)], 0.05, (0, -0.2, 1.93), WL, axis="y", kind=T, bevel=0.01)
    tube([(0.0, -0.27, 0.42), (0.02, -0.33, 0.3), (-0.03, -0.35, 0.14), (0.0, -0.36, 0.05)], [0.05, 0.055, 0.05, 0.042], "#c8503a", verts=7, kind=CL)
    box((0.42, 0.34, 0.16), (-0.2, 0, 2.02), "#c89a64", bevel=0.012)
    lathe([(0, 0), (0.12, 0), (0.12, 0.1), (0.19, 0.1), (0.19, 0.115), (0, 0.115)], (0.26, 0, 1.94), "#8a3a4a", verts=12, rot=(180, 0, 0)) if False else cyl(0.13, 0.16, (0.26, 0, 2.02), "#8a3a4a", verts=12)


@model("shop_stairs")
def _():
    sculta("shop_stairs")
    lantern(0.45, -0.36, 1.42, 0.0001) if False else None


@model("shop_stairwell")
def _():
    # upstairs: the hole in the floor the stair comes up through, with a rail round it (1.2 x 1.0, open at -Y)
    box((1.24, 1.0, 0.05), (0, 0, 0.0), "#120a10", bevel=0, grad=0)
    for i in range(5):
        k = 1 - i * 0.2
        c = "#%02x%02x%02x" % (int(0xc0 * k), int(0x8a * k), int(0x4c * k))
        box((0.98, 0.15, 0.02), (0, -0.36 + i * 0.17, 0.028), c, bevel=0.003, grad=0.3)
    for s in (-1, 1):
        box((0.12, 1.08, 0.1), (s * 0.58, 0.0, 0.05), WM, kind=T, bevel=0.014)
        for y in (-0.48, 0.0, 0.48):
            lathe([(0, 0), (0.045, 0), (0.045, 0.72), (0.06, 0.75), (0.045, 0.8), (0.055, 0.86), (0, 0.92)], (s * 0.58, y, 0.08), WM, verts=8, kind=T)
        box((0.06, 1.02, 0.05), (s * 0.58, 0, 0.8), WL, kind=T, bevel=0.012)
        box((0.03, 1.0, 0.03), (s * 0.58, 0, 0.45), WL, kind=T, bevel=0)
    box((1.24, 0.12, 0.1), (0, 0.5, 0.05), WM, kind=T, bevel=0.014)
    box((1.16, 0.06, 0.05), (0, 0.48, 0.8), WL, kind=T, bevel=0.012)
    box((1.16, 0.03, 0.03), (0, 0.48, 0.45), WL, kind=T, bevel=0)


# ================================================================ over the aisles, and the street
@model("shop_deptsign")
def _():
    # a hanging board for a department; the game writes on both faces (1.5 x 0.42 at y -0.045 / +0.045). Origin at its middle.
    box((1.62, 0.07, 0.54), (0, 0, 0), WM, kind=T, bevel=0.018)
    for s in (-1, 1):
        box((1.52, 0.012, 0.44), (0, s * 0.036, 0), "#f0e0b8", bevel=0.004, grad=0)
        for k in range(5):
            torus(0.03, 0.009, (s * 0.6, 0, 0.3 + k * 0.085), "#8a7450", rot=(90, 0, 90 * (k % 2)), seg=8, verts=3)
        ball(0.05, (s * 0.83, 0, 0), BR2, seg=8, kind=B)
    plate([(-0.5, 0.26), (0.5, 0.26), (0.36, 0.34), (0.1, 0.36), (0, 0.44), (-0.1, 0.36), (-0.36, 0.34)], 0.05, (0, 0, 0), WL, axis="y", kind=T, bevel=0.01)


@model("shop_sandwich")
def _():
    # the A-board on the pavement (the game writes the special on it)
    for lean, y in ((-14, -0.26), (14, 0.26)):
        with xf((0, y, 0), (lean, 0, 0)):
            for s in (-1, 1):
                box((0.075, 0.05, 1.08), (s * 0.325, 0, 0.54), WL, kind=T, bevel=0.012)
            box((0.6, 0.05, 0.08), (0, 0, 0.12), WL, kind=T, bevel=0.012)
            box((0.6, 0.02, 0.88), (0, -0.016 if y < 0 else 0.016, 0.56), "#2a2c30", bevel=0.0, grad=0.06)
    plate([(-0.36, 1.0), (0.36, 1.0), (0.3, 1.1), (0.12, 1.12), (0, 1.2), (-0.12, 1.12), (-0.3, 1.1)], 0.07, (0, 0, 0), WM, axis="y", kind=T, bevel=0.012)
    tube([(-0.3, -0.17, 0.4), (-0.3, 0.17, 0.4)], 0.008, "#d8c8a0", verts=4)


@model("shop_streetlamp")
def _():
    lathe([(0, 0), (0.18, 0), (0.18, 0.08), (0.11, 0.14), (0.12, 0.3), (0.07, 0.42), (0.05, 0.6), (0.046, 1.5), (0.07, 1.54), (0.045, 1.6), (0.04, 2.7), (0.08, 2.76), (0.04, 2.84), (0, 2.9)], (0, 0, 0), "#5a5e6e", verts=9, kind=I)
    tube([(0, 0, 2.5), (0, -0.16, 2.86), (0, -0.4, 3.0), (0, -0.56, 2.92), (0, -0.55, 2.82)], [0.03, 0.028, 0.026, 0.022, 0.016], "#5a5e6e", verts=6, kind=I)
    tube([(0, -0.02, 2.2), (0, -0.2, 2.4), (0, -0.16, 2.58), (0, -0.06, 2.54)], [0.02, 0.018, 0.014, 0.008], "#5a5e6e", verts=5, kind=I)
    lantern(0, -0.55, 2.82, 1.35, glow("#ffc46a", 3.0), "#4a4e5c")


@model("shop_corral")
def _():
    # where the carts are kept, in theory: a rail and its sign (2.0 x 0.9, carts go in along X)
    R = "#d8402c"
    for y in (-0.42, 0.42):
        tube([(-1.0, y, 0), (-1.0, y, 0.62), (-0.9, y, 0.74), (0.9, y, 0.74), (1.0, y, 0.62), (1.0, y, 0)], 0.032, R, verts=7, kind="s", grad=0.05)
        tube([(-1.0, y, 0.38), (1.0, y, 0.38)], 0.022, R, verts=6, kind="s")
    tube([(-1.0, -0.42, 0.62), (-1.0, 0.42, 0.62)], 0.028, R, verts=6, kind="s")
    tube([(-1.0, 0.42, 0.7), (-1.0, 0.42, 1.72)], 0.032, "#5a5e6e", verts=7)
    with xf((-1.0, 0.42, 1.5)):
        box((0.66, 0.05, 0.36), (0, 0, 0), WM, kind=T, bevel=0.014)
        box((0.6, 0.06, 0.3), (0, 0, 0), None, bevel=0, kind=L("sign_cart"))


@model("shop_planter")
def _():
    # a window box for the pavement: clipped hedges with teeth
    box((1.1, 0.42, 0.42), (0, 0, 0.21), WM, kind=T, bevel=0.02)
    for x in (-0.5, 0.5):
        box((0.1, 0.45, 0.46), (x, 0, 0.23), WL, kind=T, bevel=0.014)
    box((1.0, 0.34, 0.04), (0, 0, 0.42), "#4a3420", bevel=0, grad=0)
    r = random.Random(5)
    for i in range(7):
        x = -0.42 + i * 0.14
        ico(0.15, (x, r.uniform(-0.05, 0.05), 0.55 + r.uniform(0, 0.08)), ("#5a9a44", "#6fae50", "#4a8638")[i % 3], sub=1, rot=(i * 40, i * 70, 0), kind=srfw("leaf"), grad=0.4)
    for x, y, z, c in ((-0.32, -0.12, 0.7, "#f05a78"), (-0.05, -0.14, 0.68, "#ffd23a"), (0.24, -0.13, 0.72, "#f05a78"), (0.42, -0.08, 0.68, "#c070f0"), (-0.2, 0.06, 0.76, "#ffd23a"), (0.1, 0.05, 0.76, "#c070f0")):
        for k in range(5):
            a = k * 72
            ball(0.026, (x + 0.034 * math.cos(math.radians(a)), y - 0.01, z + 0.034 * math.sin(math.radians(a))), c, seg=5, scale=(1, 0.6, 1), grad=0)
        ball(0.02, (x, y - 0.025, z), "#fff0a0", seg=5, grad=0)
