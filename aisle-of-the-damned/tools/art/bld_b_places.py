"""Vane's warehouse (hard surfaces from Sculta), the Root Cellar's hatch, and the lantern ferry's landing."""
import math
from mathutils import Vector
from bld_b_kit import P, tau, mix, srgb, nz, sstep, clamp
from bld_b_parts import *
from bld_b_glimmerfae import DRIFT, DRIFT_L, DRIFT_D, SAIL, CORAL, AQUA, CORD, BRASS, INKC, CYAN, jar, sail, rail, hull_fn, piles, scallop

V_CLAD, V_CONC, V_THATCH = 'srf_paint_worn', 'srf_stone_smooth', 'srf_thatch'
CLAD = P(V_CLAD, '#8b959e', alt='#76818c', n=0.7, f=0.3, grad=(0.74, 1.06), dirt=0.35)
SAW = P(V_CLAD, '#6d7883', alt='#5a6570', n=0.7, f=0.4, grad=(0.88, 1.08), dirt=0)
TRIM = P(V_CLAD, '#343b45', alt='#2a3038', grad=(0.9, 1.1), dirt=0.1)
CONC = P(V_CONC, '#a3a5a3', alt='#8b8e8e', n=0.7, f=0.5, grad=(0.78, 1.05), dirt=0.45)
STEEL = P(V_CLAD, '#b4bcc2', alt='#98a2aa', dirt=0.1, grad=(0.88, 1.12))
VRED = P(V_CLAD, '#b8261e', alt='#961c1a', dirt=0.05, grad=(0.94, 1.08))
VDARK = P(V_CLAD, '#171a20', dirt=0, jit=0, grad=(1, 1))
HAZ = P(V_CLAD, '#e0a92a', alt='#c48e1c', dirt=0.1, grad=(0.95, 1.05))
WHITE, REDG, WARM = P('glow_white', '#fff'), P('glow_red', '#fff'), P('glow_warm', '#fff')
LETTER = P(V_CLAD, '#eef1f2', dirt=0, jit=0, grad=(1, 1))
CARD = P(V_CONC, '#b98a58', alt='#9c7042', dirt=0.1, grad=(0.88, 1.06))
OAK = P(V_THATCH, '#6e4a2e', alt='#54361f', dirt=0.2, grad=(0.88, 1.08))
DAUB = P(V_CONC, '#ecd9b0', alt='#d8bd8a', n=0.7, f=0.9, dirt=0.1, grad=(0.98, 1.05))
STRAW = P(V_THATCH, '#c99c4c', alt='#a87c36', hi='#dfb868', n=0.8, f=0.9, grad=(0.8, 1.08), dirt=0)


def camera(b, loc, rz, pitch=0):
    with b.at(loc, rz=rz, rot=(pitch, 0, 0)):
        b.sculta('camera', {'arm': TRIM, 'body': STEEL, 'lens': VDARK})
        with b.at((0, -1.055, -0.355)):
            b.box((0.07, 0.05, 0.07), (0, 0, 0), REDG, bev=0)


def register(model):
    @model('bld_vane_warehouse', dirt='#3a3a3a')
    def _(b):
        # Vane Consolidated, Lot 1. The mark is a roof over a V, and one little thatched shop is under it for good:
        # they did not knock the cottage down, they built round it. Its chimney comes out through their roof
        b.alias, b.glow = {'srf_timber': V_CLAD}, {'glow_white': 0.75, 'glow_red': 1.1}
        b.sculta('warehouse', {'clad': CLAD, 'conc': CONC, 'trim': TRIM})
        for k, x in enumerate((-2.94, -0.09, 2.76, 5.61)):                         # north lights: cold strip light in the saw teeth
            for i in range(4):
                y0 = -3.3 + 1.72 * i
                b.surf(1, 1, lambda u, v: (x + 0.012, y0 + 1.5 * u, 5.86 + 0.62 * v), WHITE, out=(x - 5, 0, 6))
            b.box((0.1, 7.3, 0.12), (x + 0.02, 0.1, 6.92), TRIM, bev=0, axis='y')
        for x in (-4.3, -1.45, 1.4, 4.25):                                         # standing seams down the slopes
            for i in range(5):
                y = -3.1 + 1.6 * i
                b.beam((x - 1.36, y, 5.68), (x + 1.28, y, 6.98), 0.07, 0.07, SAW, bev=0, caps=(False, False))
        for sx in (-1, 1):                                                         # pilasters and downpipes, sides and back
            for y in (-3.4, -1.4, 0.6, 2.6):
                b.box((0.14, 0.3, 4.8), (sx * 6.04, y, 2.75), TRIM.but(c='#5a646e', alt='#4c5560'), bev=0, axis='z', caps=(False, False))
            b.tube([(sx * 6.12, 3.6, 5.0), (sx * 6.12, 3.6, 0.35)], 0.1, STEEL, seg=6)
            b.surf(4, 1, lambda u, v: (sx * 6.09, -4.2 + 8.1 * u, 1.15 + 0.32 * v), VRED, out=(0, 0, 1.3))
            for y in (-2.4, -0.4, 1.6):                                            # slit windows
                b.surf(1, 1, lambda u, v: (sx * 6.015, y - 0.75 + 1.5 * u, 3.1 + 0.42 * v), WHITE, out=(0, 0, 3))
                b.box((0.1, 1.66, 0.08), (sx * 6.03, y, 3.06), TRIM, bev=0, axis='y')
        for x in (-4.6, -2.3, 0, 2.3, 4.6):
            b.box((0.3, 0.14, 4.8), (x, 4.04, 2.75), TRIM.but(c='#5a646e', alt='#4c5560'), bev=0, axis='z', caps=(False, False))
        with b.at((-0.2, 4.06, 0.35), rz=180):                                     # back: a fire door and the bins
            b.box((1.2, 0.1, 2.2), (0, 0, 1.1), VRED, bev=0.03, axis='z'); b.box((0.7, 0.1, 0.08), (0, -0.1, 1.05), STEEL, bev=0)
            b.box((0.6, 0.12, 0.2), (0, -0.02, 2.45), WHITE, bev=0)
        with b.at((6.12, 0.45, 2.2), rz=90):                                       # LOT 1 on the long wall
            b.text('LOT 1', 1.05, 0.02, LETTER, bold=0.02)
        # entrance tower: the mark, the canopy, the doors that open by themselves and are never glad to
        with b.at((1.2, -5.6, 6.35), scale=0.94):
            b.sculta('logo', {'sign': REDG})
            b.box((3.5, 0.06, 3.5), (0, 0.0, -0.1), TRIM, bev=0, axis='x')
        with b.at((1.2, -4.95, 0.35)):
            b.box((2.4, 0.1, 3.3), (0, 0.12, 1.65), VDARK, bev=0, axis='z')
            for sx in (-1, 1):
                b.ngon([(sx * 0.56 - 0.48, 0.04, 0.1), (sx * 0.56 + 0.48, 0.04, 0.1), (sx * 0.56 + 0.48, 0.04, 2.4), (sx * 0.56 - 0.48, 0.04, 2.4)], WHITE, out=(0, -1, 0))
                for x in (sx * 0.06, sx * 1.08):
                    b.box((0.1, 0.14, 2.5), (x, 0, 1.25), STEEL, bev=0, axis='z')
                b.box((0.98, 0.05, 0.16), (sx * 0.56, -0.02, 1.15), VRED, bev=0)
            b.box((2.3, 0.16, 0.12), (0, 0, 2.5), STEEL, bev=0)
            b.box((2.2, 0.05, 0.55), (0, 0.02, 2.88), VDARK, bev=0)
            with b.at((0, -0.02, 2.88)):
                b.text('YOU ARE BEING SERVED', 0.17, 0.012, LETTER)
        for i in range(3):                                                       # strip light under the canopy
            b.box((0.95, 0.14, 0.05), (0.1 + 1.1 * i, -5.95, 3.94), WHITE, bev=0)
        with b.at((1.2, -6.24, 4.1)):
            b.text('VANE CONSOLIDATED', 0.25, 0.02, LETTER, bold=0.006)
        b.box((2.6, 1.0, 0.18), (1.2, -5.75, 0.09), CONC, bev=0.03, axis='x')
        for x in (0.02, 2.38):
            b.tube([(x, -6.05, 0), (x, -6.05, 0.95)], 0.1, STEEL, seg=8); b.lathe([(0.11, 0.62), (0.11, 0.82)], VRED, seg=8, loc=(x, -6.05, 0), out=(x, -6.05, 0.7))
        # billboard along the parapet
        with b.at((-3.95, -4.3, 5.55), rot=(-9, 0, 0)):
            b.box((4.3, 0.12, 1.75), (0, 0, 0.95), TRIM, bev=0.04, axis='x')
            b.box((4.1, 0.03, 1.56), (0, -0.07, 0.95), VRED, bev=0, axis='x')
            for t, z, s in (('EVERYTHING', 1.32, 0.62), ('UNDER ONE ROOF', 0.58, 0.45)):
                with b.at((0, -0.1, z)):
                    b.text(t, s, 0.02, WHITE, bold=0.012)
            for x in (-1.9, 0, 1.9):
                b.beam((x, 0.1, 1.6), (x, 1.2, 0.1), 0.09, 0.09, TRIM, bev=0)
        for x in (-5.0, -3.4, -1.8):
            with b.at((x, -4.6, 5.45), scale=0.9, rot=(0, 0, 0)):
                b.sculta('flood', {'arm': TRIM, 'body': TRIM, 'lens': WHITE})
        # dock doors
        for i, x in enumerate((-4.55, -1.95)):
            zb = (0.95, 1.95)[i]
            n = int((3.65 - zb) / 0.24)
            for k in range(n):
                b.beam((x - 1.08, -4.1, zb + 0.24 * k + 0.12), (x + 1.08, -4.1, zb + 0.24 * k + 0.12), 0.07, 0.22, STEEL.but(jit=0.05), bev=0.0, up=(0, 0, 1), caps=(False, False))
            if i:
                b.ngon([(x - 1.08, -3.95, 0.95), (x + 1.08, -3.95, 0.95), (x + 1.08, -3.95, 2.0), (x - 1.08, -3.95, 2.0)], VDARK, out=(0, -1, 0))
            for sx in (-1, 1):
                b.box((0.2, 0.3, 2.9), (x + sx * 1.18, -4.42, 2.35), HAZ, bev=0.03, axis='z'); b.box((0.3, 0.2, 0.5), (x + sx * 0.75, -5.92, 0.55), VDARK, bev=0.03, axis='z')
            b.box((2.56, 0.34, 0.26), (x, -4.44, 3.76), TRIM, bev=0.04, axis='x')
            with b.at((x, -4.63, 3.76)):
                b.text('DOCK ' + '12'[i], 0.2, 0.012, LETTER)
            b.box((0.5, 0.12, 0.1), (x, -4.66, 4.05), REDG if i else WHITE, bev=0)
        with b.at((-3.25, -5.86, 0.0)):
            for k in range(14):
                x0 = -2.8 + 0.4 * k
                b.surf(1, 1, lambda u, v: (x0 + 0.4 * u, 0, 0.72 + 0.2 * v), HAZ if k % 2 else VDARK, out=(0, 9, 0.8))
        for x, y, z, w, h, rz in ((-2.35, -5.05, 0.95, 0.62, 0.5, 8), (-1.6, -4.95, 0.95, 0.56, 0.56, -12), (-2.1, -5.0, 1.46, 0.5, 0.42, 25), (-5.55, -4.95, 0.95, 0.6, 0.6, 4), (-3.3, -5.15, 0.95, 0.5, 0.4, -20)):
            with b.at((x, y, z), rz=rz):
                b.box((w, w * 0.86, h), (0, 0, h / 2), CARD, bev=0.02); b.box((w * 1.01, 0.09, h * 1.01), (0, 0, h / 2), VRED, bev=0)
        # cameras, plant, a chimney that is not theirs
        camera(b, (-0.45, -5.5, 5.4), -35); camera(b, (2.85, -5.5, 5.4), 35); 
        for sx, y, rz in ((1, -3.75, 50), (-1, -3.75, -50), (1, 3.45, 130), (-1, 3.45, -130)):
            b.beam((sx * 5.35, y, 5.3), (sx * 5.35, y, 6.2), 0.12, 0.12, TRIM, bev=0); camera(b, (sx * 5.35, y, 6.2), rz)
        for x, y, rz in ((1.35, -3.95, 0), (4.6, -4.0 + 0.1, 90)):
            with b.at((x, y, 8.0 if x < 3 else 5.42), rz=rz, scale=0.8 if x < 3 else 0.62):
                b.sculta('acunit', {'body': STEEL, 'dark': VDARK, 'arm': TRIM})
        # the cottage that would not sell
        CX, CY, CW, WH = 4.62, -5.0, 2.35, 1.85
        with b.at((CX, CY, 0)):
            b.box((CW + 0.16, 1.9, 0.3), (0, 0.1, 0.12), P(V_CONC, '#8f8a7c', alt='#6f6c60', dirt=0.6), bev=0.05, axis='x')
            b.box((CW, 1.7, WH), (0, 0.1, WH / 2 + 0.2), DAUB, bev=0, axis='x')
            b.ngon([(-CW / 2, -0.76, WH + 0.2), (CW / 2, -0.76, WH + 0.2), (0, -0.76, WH + 1.5)], DAUB, out=(0, -1, 0))
            for x in (-CW / 2, CW / 2):
                b.box((0.17, 0.17, WH), (x, -0.74, WH / 2 + 0.2), OAK, bev=0.02, axis='z')
            b.box((CW + 0.2, 0.17, 0.17), (0, -0.78, WH + 0.2), OAK, bev=0.02, axis='x')
            b.beam((0, -0.79, WH + 0.25), (0, -0.79, WH + 1.35), 0.13, 0.08, OAK, bev=0)
            for sx in (-1, 1):
                b.beam((sx * 0.62, -0.79, WH + 0.25), (sx * 0.1, -0.79, WH + 0.95), 0.11, 0.08, OAK, bev=0)
                f = lambda u, v, d: (sx * (1.62 * (1 - v) ** 0.95) * (1 + 0.0 * d), -1.12 + 2.0 * u + 0.05 * math.sin(v * 7), WH - 0.12 + 1.72 * v + 0.13 * math.sin(math.pi * v) + d * (1 - 0.3 * v))
                b.surf(6, 6, lambda u, v: f(u, v, 0.2 + (0.05 * math.sin(u * 23) if v < 0.01 else 0)), STRAW, out=(0, 0, WH), crease=80)
                b.surf(6, 1, lambda u, v: (lambda p, q: tuple(Vector(p).lerp(Vector(q), v)))(f(u, 0, 0.2), (sx * 1.42, f(u, 0, 0)[1], WH - 0.16)), STRAW.but(grad=(0.7, 0.8)), out=(0, 0, 9), crease=80)
                b.surf(1, 6, lambda u, v: (lambda p, q: tuple(Vector(p).lerp(Vector(q), u)))(f(0, v, 0.2), (sx * 1.4 * (1 - v), -1.06, WH - 0.22 + 1.64 * v)), STRAW.but(grad=(0.8, 0.95)), out=(0, 9, WH + 0.4), crease=80)
            b.tube([(0, -1.2, WH + 1.86), (0, -0.2, WH + 1.9), (0, 0.8, WH + 1.86)], 0.15, STRAW.but(c='#b08440'), seg=7)
            with b.at((-0.42, -0.78, 0.22)):
                door(b, OAK.but(c='#4f7f6a', alt='#3c6654'), OAK, OAK.but(c='#4a4642'), w=0.75, h=1.45, n=3, fr=0.14, window='glow_warm', straps=False)
            with b.at((0.58, -0.78, 0.85)):
                arch_window(b, 0.7, 0.72, OAK, 'glow_warm', bars=(1, 1), flat=0.3)
                b.box((0.85, 0.24, 0.2), (0, -0.16, -0.16), OAK, bev=0)
                for k in range(5):
                    b.blob(0.09, (-0.32 + 0.16 * k, -0.18, 0.0), (VRED, STRAW)[k % 2], sub=0, amp=0)
            with b.at((0, -0.86, WH + 0.52), rot=(6, 0, 0)):
                b.box((1.75, 0.06, 0.56), (0, -0.06, 0), LETTER, bev=0.01, axis='x')
                for q, z, s in (('NOW PART OF', 0.12, 0.2), ('THE FAMILY', -0.12, 0.23)):
                    with b.at((0, -0.1, z)):
                        b.text(q, s, 0.012, VRED.but(jit=0), bold=0.006)
        with b.at((CX, -3.15, 5.3)):                                               # its chimney, let through with tape
            b.box((1.15, 1.15, 0.1), (0, 0, 0.32), HAZ, bev=0.0)
            BR = P(V_CONC, '#a8563c', alt='#83402e', dirt=0, jit=0.12)
            for i in range(5):
                b.box((0.62 + 0.04 * (i % 2), 0.62 + 0.04 * (i % 2), 0.36), (0, 0, 0.4 + 0.36 * i), BR, bev=0.03)
            b.box((0.8, 0.8, 0.14), (0, 0, 2.05), BR, bev=0.03); b.lathe([(0.2, 2.1), (0.24, 2.45), (0.17, 2.45)], BR.but(c='#c87a50'), seg=9)
            b.disc(0.18, (0, 0, 2.42), WARM, seg=8)
        for x in (3.25, 6.0):                                                      # a rope between it and freedom
            b.tube([(x, -6.05, 0), (x, -6.05, 0.75)], 0.06, STEEL, seg=6); b.lathe([(0.2, 0), (0.18, 0.07), (0, 0.09)], TRIM, seg=9, loc=(x, -6.05, 0))
        b.tube([(3.25 + 2.75 * i / 5, -6.05, 0.68 - 0.24 * math.sin(math.pi * i / 5)) for i in range(6)], 0.04, VRED, seg=5)

    @model('bld_vane_warehouse_b', dirt='#3a3428')
    def _(b):
        # the honest bonded store next door, same plot and doors as Vane's but no mark, no cameras: brick, oak trim,
        # copper-green roof, warm windows, and a whole cheese on the hoist that nobody has signed for
        BRICK, OAKB = 'srf_brick', 'srf_timber'
        BR = P(BRICK, '#a4583e', alt='#874534', n=0.7, f=0.3, grad=(0.74, 1.06), dirt=0.35)
        ROOFG = P('srf_copper', '#b98a6a', alt='#8fa08a', n=0.7, f=0.4, grad=(0.88, 1.08), dirt=0)
        BEAMO = P(OAKB, '#8a6238', alt='#6e4a2a', grad=(0.9, 1.1), dirt=0.1)
        DOORB = P(OAKB, '#3f6f74', alt='#335c62', grad=(0.88, 1.08), dirt=0.2)
        SIGN = P(OAKB, '#f1e2bd', alt='#dfca9c', dirt=0.05, grad=(0.95, 1.03)); INKB = P(OAKB, '#4a2416', dirt=0, jit=0)
        CHEESE, RIND = P(V_CONC, '#f0c65a', alt='#e0ac3e', dirt=0), P(V_CONC, '#c9542f', alt='#a8421f', dirt=0)
        b.sculta('warehouse', {'clad_body': BR, 'clad_saw': ROOFG, 'conc_tower': BR.but(c='#b46a4a', alt='#964f38'), 'conc': CONC.but(c='#b3aa94', alt='#978e7a'), 'trim': BEAMO})
        for k, x in enumerate((-2.94, -0.09, 2.76, 5.61)):
            for i in range(4):
                y0 = -3.3 + 1.72 * i
                b.surf(1, 1, lambda u, v: (x + 0.012, y0 + 1.5 * u, 5.86 + 0.62 * v), WARM, out=(x - 5, 0, 6))
            b.box((0.14, 7.3, 0.14), (x + 0.02, 0.1, 6.92), BEAMO, bev=0, axis='y')
        for x in (-4.3, -1.45, 1.4, 4.25):
            for i in range(5):
                y = -3.1 + 1.6 * i
                b.beam((x - 1.36, y, 5.68), (x + 1.28, y, 6.98), 0.08, 0.08, ROOFG, bev=0, caps=(False, False))
        for sx in (-1, 1):
            for y in (-3.4, -1.4, 0.6, 2.6):
                b.box((0.2, 0.42, 4.8), (sx * 6.02, y, 2.75), BR.but(c='#8f4a35', alt='#743a2b'), bev=0, axis='z', caps=(False, False))
            for y in (-2.4, -0.4, 1.6):
                with b.at((sx * 6.02, y, 2.35), rz=90 * sx):
                    b.box((1.05, 0.12, 1.3), (0, 0, 0.6), BEAMO, bev=0, axis='z'); b.box((0.8, 0.05, 1.05), (0, -0.07, 0.6), WARM, bev=0)
                    b.box((0.09, 0.05, 1.05), (0, -0.1, 0.6), BEAMO, bev=0, axis='z'); b.box((0.8, 0.05, 0.09), (0, -0.1, 0.6), BEAMO, bev=0, axis='x')
                    b.box((1.2, 0.26, 0.12), (0, -0.05, -0.08), CONC, bev=0.02)
        for x in (-4.6, -2.3, 2.3, 4.6):
            b.box((0.42, 0.2, 4.8), (x, 4.02, 2.75), BR.but(c='#8f4a35', alt='#743a2b'), bev=0, axis='z', caps=(False, False))
        with b.at((0, 4.06, 3.0), rz=180):
            b.box((3.7, 0.1, 1.0), (0, -0.03, 0), SIGN, bev=0.03, axis='x')
            with b.at((0, -0.1, 0)):
                b.text('THIS WAY UP', 0.55, 0.02, INKB, bold=0.01)
        with b.at((0, 4.06, 0.35), rz=180):
            door(b, DOORB, BEAMO, BEAMO.but(c='#4a4642'), w=1.0, h=1.7, n=4, fr=0.16, straps=False)
        # the tower: loading door over the entrance, hoist beam, the cheese
        with b.at((1.2, -5.62, 4.85)):
            b.box((1.7, 0.12, 1.75), (0, 0, 0.87), BEAMO, bev=0.02, axis='z')
            for sx in (-1, 1):
                b.box((0.7, 0.08, 1.45), (sx * 0.37, -0.07, 0.87), DOORB, bev=0.02, axis='z')
                b.beam((sx * 0.08, -0.13, 0.3), (sx * 0.66, -0.13, 1.45), 0.1, 0.05, BEAMO, bev=0)
        b.box((0.24, 2.1, 0.28), (1.2, -5.65, 7.25), BEAMO, bev=0.03, axis='y'); b.beam((1.2, -5.55, 6.8), (1.2, -6.3, 7.2), 0.14, 0.14, BEAMO, bev=0)
        A, T = [(-0.98, -5.98), (3.38, -5.98), (3.38, -3.02), (-0.98, -3.02)], [(0.55, -4.62), (1.85, -4.62), (1.85, -4.38), (0.55, -4.38)]
        for i in range(4):                                                         # hipped copper cap on the tower, a course at a time
            (ax, ay), (bx, by), (cx, cy), (dx, dy) = A[i], A[(i + 1) % 4], T[(i + 1) % 4], T[i]
            mx, my = (ax + bx) / 2 - 1.2, (ay + by) / 2 + 4.5
            for r in range(3):
                q = lambda u, v: (lambda w, l: tuple(Vector((ax, ay, 7.95)).lerp(Vector((dx, dy, 9.05)), w).lerp(Vector((bx, by, 7.95)).lerp(Vector((cx, cy, 9.05)), w), u) + Vector((mx, my, 0)).normalized() * l * 0.09 + Vector((0, 0, 0.09 * l))))((r + v) / 3, 1 - v)
                b.surf(1, 1, q, ROOFG, out=(1.2, -4.5, 6))
                b.surf(1, 1, lambda u, v: tuple(Vector(q(u, 0)) - Vector((0, 0, 0.12 * v))), ROOFG.but(grad=(0.6, 0.6)), out=(1.2, -4.5, 8.2))
            b.beam((ax, ay, 8.05), (dx, dy, 9.1), 0.12, 0.1, BEAMO, bev=0)
        with b.quiet():
            b.ngon([(x, y, 7.93) for x, y in A], BEAMO, out=(0, 0, -1))
        b.beam((0.45, -4.5, 9.1), (1.95, -4.5, 9.1), 0.16, 0.14, BEAMO, bev=0.02)
        b.tube([(1.2, -6.5, 7.15), (1.2, -6.5, 6.55)], 0.04, CORD.but(mat=OAKB), seg=4)
        for sx in (-1, 1):
            b.tube([(1.2, -6.5, 6.6), (1.2 + sx * 0.6, -6.5, 6.05), (1.2 + sx * 0.6, -6.5, 5.6)], 0.035, CORD.but(mat=OAKB), seg=4)
        with b.at((1.2, -6.5, 5.55)):
            b.lathe([(0, 0), (0.52, 0.0), (0.58, 0.08), (0.58, 0.36), (0.52, 0.44), (0, 0.44)], RIND, seg=14, crease=40)
            b.lathe([(0.44, 0.445), (0.42, 0.455), (0, 0.455)], CHEESE, seg=14)
        # entrance
        with b.at((1.2, -4.95, 0.35)):
            door(b, DOORB, BEAMO, BEAMO.but(c='#4a4642'), w=1.6, h=2.4, n=6, fr=0.2, window='glow_warm', straps=False)
        with b.at((1.2, -6.24, 4.1)):
            b.box((3.9, 0.06, 0.44), (0, 0.02, 0), SIGN, bev=0.02, axis='x')
            with b.at((0, -0.02, 0)):
                b.text('BONDED STORE', 0.36, 0.02, INKB, bold=0.01)
        b.box((2.6, 1.0, 0.18), (1.2, -5.75, 0.09), CONC, bev=0.03, axis='x')
        for i, x in enumerate((-4.55, -1.95)):                                     # sliding plank doors
            for k in range(6):
                b.box((0.35, 0.1, 2.7), (x - 0.9 + 0.36 * k, -4.12, 2.3), DOORB.but(jit=0.12), bev=0, axis='z')
            b.beam((x - 0.95, -4.2, 1.1), (x + 0.95, -4.2, 3.45), 0.16, 0.07, BEAMO, bev=0)
            for z in (1.05, 3.5):
                b.box((2.1, 0.08, 0.18), (x, -4.2, z), BEAMO, bev=0, axis='x')
            for sx in (-1, 1):
                b.box((0.2, 0.3, 2.9), (x + sx * 1.18, -4.42, 2.35), BEAMO, bev=0.03, axis='z')
            b.box((2.56, 0.34, 0.26), (x, -4.44, 3.76), BEAMO, bev=0.04, axis='x')
            b.lathe([(0, 0.28), (0.16, 0.2), (0.2, 0.02), (0, 0.0)], WARM, seg=8, loc=(x, -4.72, 3.72))
        PROD = [P(V_CONC, c, alt=a, dirt=0) for c, a in (('#c8503a', '#a83e2c'), ('#e0a040', '#c48428'), ('#7f9a45', '#648038'))]
        for x, y, rz, i in ((-5.4, -5.1, 6, 0), (-3.4, -5.15, -8, 1), (-2.5, -5.05, 10, 2)):
            with b.at((x, y, 0.95), rz=rz):
                crate(b, BEAMO.but(jit=0.1), 0.75, 0.6, 0.45, slats=2)
                for k in range(5):
                    b.blob(0.16, (-0.22 + 0.11 * k, 0.12 * (-1) ** k, 0.45), PROD[i], sub=1, amp=0)
        for x, y in ((3.7, -4.95), (4.35, -4.85), (5.0, -4.95)):
            with b.at((x, y, 0)):
                barrel(b, BEAMO, BEAMO.but(c='#4a4642'), r=0.33, h=0.85, seg=10)
        with b.at((4.6, -4.44, 2.6)):
            b.box((2.3, 0.08, 1.1), (0, -0.02, 0), SIGN, bev=0.03, axis='x')
            for q, z, s in (('KEEP COOL', 0.2, 0.36), ('KEEP DRY', -0.22, 0.36)):
                with b.at((0, -0.07, z)):
                    b.text(q, s, 0.02, INKB, bold=0.008)

    @model('bld_cellar_hatch', dirt='#3c3a28')
    def _(b):
        # the Root Cellar: the stock has been growing down there for some time and has started on the doors
        ST, WD, MS = 'srfw_stone_rubble', 'srf_timber', 'srfw_moss'
        STONE = P(ST, '#8d8878', alt='#6d6a5e', up='#9a9a78', n=0.8, f=1.4, grad=(0.78, 1.08), dirt=0.5)
        OAKD = P(WD, '#7c5434', alt='#5c3c24', hi='#966a44', n=0.7, f=1.6, jit=0.14, grad=(0.86, 1.08))
        IRN = P(WD, '#4c4a50', alt='#6c5040', dirt=0.1, grad=(0.9, 1.15))
        ROOT = P(WD, '#b08a5c', alt='#8a6440', hi='#c8a478', n=0.8, f=2.2, grad=(0.82, 1.08), dirt=0.2)
        MOSS = P(MS, '#6d8a34', alt='#4c6e30', up='#9aac48', n=0.8, f=1.6, grad=(0.75, 1.12), dirt=0.1)
        TUR = P(WD, '#efe2d2', alt='#e2c6c8', hi='#b0486e', dirt=0, grad=(0.92, 1.0)); LEAF = P(MS, '#7ea83a', alt='#5c8a32', dirt=0, grad=(0.85, 1.15), jit=0.15)
        # a sloped stone curb: low at the front, breast-high at the back
        def zt(y):
            return 0.52 + 0.3 * (y + 1.0) / 2
        for i in range(5):
            y = -0.98 + 0.49 * i
            for sx in (-1, 1):
                h = zt(y) + b.rnd.uniform(-.02, .03)
                b.box((0.36, 0.46, h), (sx * (0.98 + b.rnd.uniform(-.02, .02)), y, h / 2 - 0.02), STONE.but(jit=0.12), bev=0.05, axis='z')
        for i in range(4):
            x = -0.6 + 0.4 * i
            b.box((0.38, 0.32, zt(-1.1) - 0.02), (x, -1.12, zt(-1.1) / 2 - 0.03), STONE.but(jit=0.12), bev=0.05, axis='z')
            b.box((0.38, 0.34, zt(1.1) + 0.12), (x, 1.12, zt(1.1) / 2 + 0.03), STONE.but(jit=0.12), bev=0.05, axis='z')
        b.surf(1, 1, lambda u, v: (-0.82 + 1.64 * u, -0.98 + 1.96 * v, 0.22), P('glow_green', '#fff'), out='up')
        slope = math.degrees(math.atan2(0.3, 2.0))
        def leaf_door(w, h):
            n = 4
            for i in range(n):
                b.box((w / n * 0.94, h + b.rnd.uniform(-.03, .03), 0.09), (-w / 2 + w * (i + 0.5) / n, 0, 0), OAKD, bev=0.018, axis='y')
            for y in (-h * 0.32, h * 0.32):
                b.box((w * 0.98, 0.13, 0.04), (0, y, 0.06), IRN, bev=0.0, axis='x')
                for k in range(3):
                    b.lathe([(0.04, 0.07), (0.03, 0.11), (0, 0.12)], IRN, seg=5, loc=(-w * 0.32 + w * 0.32 * k, y, 0))
            b.sweep(b.rect(0.035, 0.035, 0), [(math.cos(tau * i / 8) * 0.12 + w * 0.3, math.sin(tau * i / 8) * 0.12, 0.09) for i in range(9)], IRN, up=(0, 0, 1), caps=(False, False))
        with b.at((-0.43, 0, zt(0) + 0.07), rot=(slope, 0, 0)):
            with b.at(rot=(0, -5, 0)):
                leaf_door(0.86, 2.1)
        with b.at((0.93, 0, zt(0) + 0.1), rot=(slope, 0, 0)):                       # thrown right back
            with b.at(rot=(0, 112, 0)):
                with b.at((-0.43, 0, 0)):
                    leaf_door(0.86, 2.1)
        # roots: out of the opening, over the shut door, down across the curb
        for pts, r in (([(0.2, -0.3, 0.2), (0.15, -0.2, 0.85), (-0.35, -0.35, 0.82), (-0.95, -0.55, 0.72), (-1.4, -0.8, 0.02)], 0.12),
                       ([(0.3, 0.5, 0.2), (0.2, 0.55, 1.05), (-0.4, 0.42, 0.93), (-0.9, 0.62, 0.86), (-1.38, 0.5, 0.05)], 0.1),
                       ([(0.55, -0.6, 0.25), (0.6, -0.95, 0.75), (0.5, -1.3, 0.5), (0.72, -1.52, -0.05)], 0.11),
                       ([(0.6, 0.6, 0.3), (0.7, 0.95, 1.0), (0.5, 1.3, 0.72), (0.2, 1.42, -0.05)], 0.1),
                       ([(-0.6, -0.9, 0.3), (-0.55, -1.2, 0.62), (-0.7, -1.42, 0.1)], 0.07)):
            b.tube(b.curve(pts, 3), lambda t: r * (1 - 0.72 * t), ROOT, seg=6, caps=(False, False), crease=85, wob=0.05)
        def turnip(x, y, z, r, rot):
            with b.at((x, y, z), rot=rot):
                b.lathe([(0, -r * 1.3), (r * 0.8, -r * 0.45), (r, r * 0.1), (r * 0.62, r * 0.72), (0, r * 0.82)], TUR, seg=11, crease=85)
                for k in range(4):
                    a = k * 1.6 + x; c, s = math.cos(a), math.sin(a)
                    L = [(-0.03 * s, 0.03 * c, r * 0.65), (0.03 * s, -0.03 * c, r * 0.65), (c * r * 0.6 + r * 0.25 * s, s * r * 0.6 - r * 0.25 * c, r * 1.6), (c * r, s * r, r * 2.0), (c * r * 0.6 - r * 0.25 * s, s * r * 0.6 + r * 0.25 * c, r * 1.6)]
                    b.ngon(L, LEAF, out=(-c, -s, 0.6)); b.ngon(L, LEAF, out=(c, s, -0.6))
        turnip(0.38, -0.05, 0.72, 0.36, (-24, 10, 0))                              # the big one, halfway out
        with b.at((0.38, -0.05, 0.72), rot=(-24, 10, 0)):
            for sx in (-1, 1):
                with b.at((sx * 0.13, -0.345, 0.02), rot=(90, 0, 0)):
                    b.lathe([(0.05, 0), (0.04, 0.02), (0, 0.025)], P('glow_green', '#fff'), seg=6)
            b.beam((-0.1, -0.35, -0.12), (0.12, -0.335, -0.1), 0.02, 0.035, P(WD, '#5a2430', dirt=0), bev=0)
        turnip(-1.22, -1.12, 0.17, 0.17, (14, -20, 0)); turnip(1.3, -0.95, 0.15, 0.15, (-10, 24, 0)); turnip(-0.55, 1.12, 1.03, 0.15, (0, -14, 30))
        # notice and lantern
        b.beam((-1.18, 1.18, -0.05), (-1.24, 1.16, 1.55), 0.1, 0.1, OAKD, bev=0.02)
        with b.at((-0.92, 1.08, 1.32), rz=-6, rot=(0, 4, 0)):
            b.box((1.15, 0.06, 0.5), (0.1, 0, 0), OAKD.but(c='#c09a64', alt='#a07c4a'), bev=0.02, axis='x')
            for t, z in (('MIND THE', 0.1), ('TURNIPS', -0.12)):
                with b.at((0.1, -0.05, z)):
                    b.text(t, 0.2, 0.012, P(WD, '#4a1c14', dirt=0, jit=0), bold=0.006)
        b.beam((-1.22, 1.16, 1.5), (-1.42, 0.86, 1.56), 0.05, 0.05, IRN, bev=0)
        with b.at((-1.4, 0.88, 1.54)):
            lantern(b, IRN, 'glow_green', s=0.95, seg=6, drop=0.05)
        for x, y, r in ((1.18, 1.2, 0.26), (-1.2, 0.15, 0.2), (0.1, -1.3, 0.22), (1.2, 0.2, 0.18)):
            mound(b, r, (x, y, 0.0), MOSS, h=0.2, seg=8)
        for x, y in ((1.32, -0.3), (-1.32, -0.3), (-0.2, -1.38), (0.9, 1.36)):
            b.tuft(x, y, 0, LEAF, n=5, h=0.3, w=0.06, spread=0.12, lean=0.6)

    @model('bld_ferry_dock', dirt='#6a7468')
    def _(b):
        # the lantern ferry's landing: a pier, a bell, a boat under striped sail, and the express lane
        PL = 'srf_planks'
        n = 15
        for i in range(n):
            y = -3 + 6 * (i + 0.5) / n
            b.box((2.95 + b.rnd.uniform(-.1, .1), 6 / n * 0.92, 0.11), (b.rnd.uniform(-.03, .03), y, 0.645 + b.rnd.uniform(-.012, .012)), DRIFT_L.but(jit=0.16), bev=0.0, axis='x')
        for sx in (-1, 1):
            b.box((0.16, 5.9, 0.22), (sx * 1.32, 0, 0.47), DRIFT_D, bev=0.0, axis='y')
            for y in (-2.85, -0.95, 0.95, 2.85):
                b.tube([(sx * 1.4, y, -0.8), (sx * 1.38, y, 1.28 + 0.1 * math.sin(y * 3 + sx))], 0.16, DRIFT_D, seg=8, cappaint=DRIFT_L, caps=(False, True))
                b.lathe([(0.17, -0.08), (0.215, -0.04), (0.215, 0.06), (0.17, 0.1)], CORD, seg=8, loc=(sx * 1.39, y, 0.98))
            b.beam((sx * 1.36, -2.85, -0.3), (sx * 1.36, -0.95, 0.5), 0.1, 0.12, DRIFT_D, bev=0); b.beam((sx * 1.36, 2.85, -0.3), (sx * 1.36, 0.95, 0.5), 0.1, 0.12, DRIFT_D, bev=0)
        for y in (-0.95, 0.95):                                                      # rope rail on the open side
            for z in (0.92, 1.18):
                b.tube([(1.39, y, z), (1.39, y + 0.95, z - 0.12), (1.39, y + 1.9, z)], 0.032, CORD, seg=5, caps=(False, False))
        # the lamp mast at the far end, a shell for a reflector
        b.tube([(1.1, -2.62, 0.68), (1.08, -2.6, 2.6), (0.98, -2.6, 3.5), (0.55, -2.6, 3.8)], [0.13, 0.11, 0.09, 0.06], DRIFT, seg=7)
        with b.at((0.55, -2.6, 3.8)):
            lantern(b, BRASS, 'glow_cyan', s=2.0, seg=8, drop=0.12)
        with b.at((1.1, -2.72, 2.35)):                                              # and the bell for the ferryman
            b.beam((0, 0, 0.1), (-0.5, 0, 0.16), 0.07, 0.07, DRIFT_D, bev=0)
            b.lathe([(0.03, 0.08), (0.13, 0.0), (0.16, -0.18), (0.24, -0.3), (0.2, -0.29), (0, -0.2)], BRASS, seg=11, loc=(-0.42, 0, 0), crease=50)
            b.tube([(-0.42, 0, -0.2), (-0.42, 0, -0.62)], 0.022, CORD, seg=4); b.blob(0.05, (-0.42, 0, -0.62), CORAL, sub=0, amp=0)
        # the gate at the shore end
        for sx in (-1, 1):
            b.box((0.2, 0.2, 2.75), (sx * 1.1, 2.72, 2.0), DRIFT, bev=0.04, axis='z')
            with b.at((sx * 1.1, 2.72, 3.38)):
                jar(b, 0.17, 0.44, 'glow_warm', ('#d9654e', '#3f9c9c')[sx > 0], n=8)
        b.box((2.7, 0.24, 0.2), (0, 2.72, 3.12), DRIFT, bev=0.05, axis='x')
        for rz in (0, 180):
            with b.at((0, 2.72, 2.72), rz=rz):
                b.box((1.9, 0.07, 0.62), (0, -0.1 + 0.06, 0), P(PL, '#2f7f86', alt='#256a72', dirt=0.05), bev=0.02, axis='x')
                for t, z, s in (('EXPRESS FERRY', 0.13, 0.22), ('10 SOULS OR FEWER', -0.14, 0.165)):
                    with b.at((0, -0.09, z)):
                        b.text(t, s, 0.014, P('srf_timber', '#f4ead2', dirt=0, jit=0), bold=0.006)
        for sx in (-1, 1):
            b.tube([(sx * 0.75, 2.72, 3.05), (sx * 0.75, 2.72, 2.98)], 0.03, BRASS, seg=4)
        # ticket stool, baskets, coil
        with b.at((0.88, 1.75, 0.7), rz=14):
            crate(b, DRIFT, 0.62, 0.5, 0.4, slats=2)
            with b.at((-0.1, 0, 0.1)):
                jar(b, 0.15, 0.44, 'glow_cyan', '#3f9c9c', n=7)
            with b.at((0.16, 0.05, 0.1)):
                jar(b, 0.12, 0.38, 'glow_warm', n=7)
        with b.at((0.95, 1.0, 0.7)):
            barrel(b, DRIFT, BRASS, r=0.27, h=0.62, seg=10)
        for z, r in ((0.75, 0.3), (0.84, 0.26), (0.93, 0.2)):
            b.sweep([(math.cos(tau * i / 5) * 0.055, math.sin(tau * i / 5) * 0.055) for i in range(5)], [(0.92 + math.cos(tau * i / 11) * r, -1.45 + math.sin(tau * i / 11) * r, z) for i in range(12)], CORD, up=(0, 0, 1), caps=(False, False), crease=80)
        # the boat
        f0 = hull_fn(4.7, 1.75, 0.95, 0.62, prow=0.35, sheer=0.0, up=-1)
        def f(s, t, k):
            p = f0(s, t, k)
            return Vector((p.x - 2.62, p.y - 0.55, p.z + (0.75 * max(0, 0.4 - k) ** 2 / 0.16 + 0.35 * max(0, k - 0.65) ** 2 / 0.12) * (1 - t) ** 0.7))
        HULL = P(PL, '#3f8c90', alt='#2e6c78', hi='#62aeaa', n=0.8, f=0.9, grad=(0.8, 1.08), dirt=0.2)
        BAND = P(PL, '#efe4ca', alt='#d8c8a4', grad=(0.92, 1.05), dirt=0.05)
        INN = P(PL, '#b08a5e', alt='#8f6c46', grad=(0.8, 1.02), dirt=0.1)
        for s in (-1, 1):
            b.surf(13, 1, lambda u, v: f(s, 0.12 * v, u), BAND, out=(-2.62, -0.5, 0.4), crease=80)
            b.surf(13, 4, lambda u, v: f(s, 0.12 + 0.88 * v, u), HULL, out=(-2.62, -0.5, 0.4), crease=80)
            g = lambda u, v: (lambda p: Vector((-2.62 + (p.x + 2.62) * 0.92, p.y, p.z + 0.02)))(f(s, 0.42 * v, u))
            b.surf(13, 1, g, INN, out=(-2.62 + s * 9, -0.5, 0.4), crease=80)
            b.surf(13, 1, lambda u, v: (lambda p: Vector((-2.62 + (p.x + 2.62) * (1 - v), p.y, p.z)))(g(u, 1)), INN, out=(-2.62, -0.5, -9), crease=80)
            b.sweep(b.rect(0.11, 0.12, 0.02), [f(s, 0, i / 13) + Vector((0, 0, 0.03)) for i in range(14)], DRIFT, up=(0, 0, 1), crease=50)
        T = [f(-1, i / 4, 1) for i in range(5)] + [f(1, 1 - i / 4, 1) for i in range(1, 5)]
        b.ngon([tuple(p) for p in T], HULL, out=(0, 1, 0)); b.ngon([(p.x, p.y - 0.05, p.z) for p in T], INN, out=(0, -1, 0))
        for y in (-1.6, -0.6, 0.45):
            b.box((1.5 if y > -1.2 else 1.2, 0.3, 0.07), (-2.62, y, 0.5), DRIFT_L, bev=0.0, axis='x')
        p = f(1, 0, 0)
        b.tube([(-2.62, p.y + 0.12, p.z - 0.1), (-2.62, p.y - 0.12, p.z + 0.45), (-2.62, p.y - 0.42, p.z + 0.62)], 0.07, DRIFT, seg=6)
        with b.at((-2.62, p.y - 0.4, p.z + 0.62)):
            lantern(b, BRASS, 'glow_cyan', s=1.5, seg=7, drop=0.05)
        for sx in (-1, 1):                                                           # a striped awning over the thwarts
            for y in (-1.25, 0.95):
                b.tube([(-2.62 + sx * 0.72, y, 0.6), (-2.62 + sx * 0.7, y, 2.05)], 0.045, DRIFT, seg=5)
            sail(b, [(-2.62 + sx * 0.98, -1.5 if sx > 0 else 1.2, 1.98), (-2.62 + sx * 0.98, 1.2 if sx > 0 else -1.5, 1.98), (-2.62, 1.15 if sx > 0 else -1.45, 2.42), (-2.62, -1.45 if sx > 0 else 1.15, 2.42)], (0, 0, -0.06), (CORAL, SAIL), n=9, nv=2, scallop=0.15, out='up')
        b.tube([(-2.62, -1.55, 2.44), (-2.62, 1.28, 2.44)], 0.045, DRIFT_L, seg=5)
        with b.at((-1.95, 1.3, 0.75), rot=(0, 0, 0)):                                   # steering oar
            b.tube([(-0.35, 0.05, 0.75), (-0.2, 0.85, -0.35)], 0.04, DRIFT_L, seg=5); b.box((0.06, 0.5, 0.24), (-0.17, 1.0, -0.5), CORAL.but(mat='srf_timber'), bev=0, rot=(-52, 0, 0))
        b.tube([(-1.9, -1.9, 0.95), (-1.6, -2.3, 0.7), (-1.38, -2.8, 1.0)], 0.03, CORD, seg=4, caps=(False, False))
        for y in (-1.6, 0.2, 1.4):                                                      # floats for fenders
            drop(b, 0.17, (-1.62, y, 0.42), CYAN, seg=7)
