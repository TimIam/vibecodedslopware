"""The things of the dungeon jobs (js/dungeon-quests.js): cages, bells, tills, the thermostat... assets/blockout/dun_quest_props.glb.

  "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" --background --factory-startup --python aisle-of-the-damned/tools/art/quest_props.py

Built with propkit.py like the rest of the set dressing (no Sculta needed). The front is -Y. Parts named glow_* are lit;
js/dungeon-quests-view.js hides them on a lamp nobody has lit yet. q_*_tint nodes are pale and take a colour in the game.
"""
import os, sys, math
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.dont_write_bytecode = True
import propkit as K
from propkit import tau
OUT = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'assets', 'blockout')
PROPS = {}


def prop(name, **kw): return lambda fn: PROPS.__setitem__(name, (fn, kw)) or fn


IRON, WOOD, BRASS = 'srfw_iron', 'srf_timber', 'srfw_brass'
def bar(p, a, b, r=0.028, col='iron', seg=5, mat=IRON): p.tube([a, b], r, mat, col, seg=seg)
def disc(p, r, d, loc, mat, col, seg=12, rot=(90, 0, 0), o=''): p.lathe([(0, 0), (r, 0), (r, d), (0, d)], seg, mat, col, loc=loc, rot=rot, o=o)     # a coin facing -Y


@prop('q_cage', dirt=0.4)
def _(p):
    p.box((1.62, 1.62, 0.14), (0, 0, 0.07), WOOD, 'wood_d', bev=0.03)
    for x in (-0.76, 0.76):
        for y in (-0.76, 0.76): p.beam((x, y, 0.1), (x, y, 2.16), 0.11, 0.11, WOOD, 'wood', bev=0.025)
    for z, h in ((0.2, 0.1), (2.13, 0.13)):
        for s in (-1, 1): p.box((1.6, 0.1, h), (0, 0.76 * s, z), IRON, 'iron', bev=0.02) if not (s < 0 and z < 1) else None; p.box((0.1, 1.6, h), (0.76 * s, 0, z), IRON, 'iron', bev=0.02)
    for k in range(5):
        q = -0.5 + k * 0.25
        for s in (-1, 1): bar(p, (0.76 * s, q, 0.2), (0.76 * s, q, 2.1))
        bar(p, (q, 0.76, 0.2), (q, 0.76, 2.1))
    for k in range(6): p.beam((-0.82, -0.68 + k * 0.272, 2.24), (0.82, -0.68 + k * 0.272 + p.rnd.uniform(-0.02, 0.02), 2.24), 0.24, 0.05, WOOD, p.rnd.choice(('wood_d', 'wood', 'wood_g')), bev=0.012)
    p.tag((0.0, -0.87, 2.13), k=1.7, col='cream', bar='red')


@prop('q_cage_door', dirt=0.2)                      # hinged at its left edge
def _(p):
    for z in (0.22, 1.18, 2.02): p.box((1.4, 0.07, 0.08), (0.7, 0, z), IRON, 'iron_l', bev=0.016)
    for k in range(7): bar(p, (0.06 + k * 0.213, 0, 0.2), (0.06 + k * 0.213, 0, 2.04), 0.026, 'iron_l')
    p.box((0.2, 0.13, 0.26), (1.28, -0.05, 1.18), BRASS, 'brass', bev=0.03); disc(p, 0.035, 0.02, (1.28, -0.11, 1.2), 'env', 'ink', 8)
    p.tube([(1.21, -0.05, 1.3), (1.21, -0.05, 1.4), (1.28, -0.05, 1.46), (1.35, -0.05, 1.4), (1.35, -0.05, 1.3)], 0.02, IRON, 'steel', seg=5)


@prop('q_jar', dirt=0.0)
def _(p):
    p.lathe([(0, 0), (0.2, 0), (0.235, 0.05), (0.235, 0.36), (0.17, 0.45), (0.17, 0.5)], 12, 'env', '#d8c8a4')
    p.lathe([(0.215, 0.47), (0.225, 0.5), (0.17, 0.58), (0, 0.6)], 12, 'srfw_cloth', 'red')                            # a cloth over the top, risen
    p.lathe([(0.19, 0.45), (0.2, 0.47), (0.19, 0.49)], 12, 'env', 'rope')
    for a, h in ((0.4, 0.16), (2.4, 0.22), (4.4, 0.12)): p.lathe([(0.05, 0.42), (0.055, 0.42 - h), (0, 0.4 - h)], 6, 'env', '#efe2c2', loc=(math.cos(a) * 0.205, math.sin(a) * 0.205, 0))      # it got out a little
    p.tag((0.02, -0.245, 0.22), k=1.05, col='cream', bar='blue')


@prop('q_bell', dirt=0.0)
def _(p):
    p.lathe([(0, 0), (0.3, 0), (0.3, 0.06), (0.24, 0.1), (0, 0.1)], 14, WOOD, 'wood_dd')
    p.lathe([(0.23, 0.12), (0.235, 0.17), (0.2, 0.27), (0.12, 0.35), (0, 0.38)], 14, BRASS, 'gold')
    p.lathe([(0.03, 0.36), (0.03, 0.42), (0.055, 0.44), (0.05, 0.47), (0, 0.48)], 8, BRASS, 'brass_d')


@prop('q_badge', dirt=0.0)
def _(p):
    with p.at((0, 0, 0.3), rot=(-14, 0, 0)):
        p.box((0.62, 0.05, 0.3), (0, 0, 0), BRASS, 'brass', bev=0.024); p.box((0.54, 0.02, 0.21), (0, -0.026, 0), 'env', 'cream', bev=0.005)
        for x, w in ((-0.18, 0.05), (-0.1, 0.05), (-0.02, 0.05), (0.06, 0.03), (0.14, 0.05)): p.box((w, 0.012, 0.09), (x, -0.038, 0.03), 'env', 'ink')
        p.box((0.4, 0.012, 0.022), (0, -0.038, -0.06), 'env', 'red')
    p.box((0.4, 0.2, 0.1), (0, 0.06, 0.05), 'srf_stone_smooth', 'stone_d', bev=0.03); bar(p, (0, 0.06, 0.06), (0, 0.05, 0.3), 0.02, 'iron')


@prop('q_tag', dirt=0.0)
def _(p):
    w, h = 0.24, 0.36
    with p.at((0, 0, 0.42), rot=(-8, 8, 0)):
        v = [(-w, 0, -h), (w, 0, -h), (w, 0, h * 0.55), (w * 0.5, 0, h), (-w * 0.5, 0, h), (-w, 0, h * 0.55)]
        p.add(v + [(a, 0.035, c) for a, _, c in v], [(0, 1, 2, 3, 4, 5), (11, 10, 9, 8, 7, 6)] + [(k, k + 6, (k + 1) % 6 + 6, (k + 1) % 6) for k in range(6)], 'srfw_leather', '#d9a860')
        p.lathe([(0.03, 0), (0.06, 0), (0.06, 0.05), (0.03, 0.05)], 10, BRASS, 'gold', loc=(0, 0.042, h * 0.72), rot=(90, 0, 0))
        p.box((0.05, 0.016, 0.3), (0.02, -0.006, -0.06), 'env', 'ink'); p.box((0.05, 0.016, 0.1), (-0.025, -0.006, 0.055), 'env', 'ink', rot=(0, 45, 0)); p.box((0.17, 0.016, 0.045), (0.02, -0.006, -0.21), 'env', 'ink')      # No. 1
        p.tube([(0, 0.0, h * 0.72), (0.06, -0.06, h * 1.1), (-0.06, -0.02, h * 1.45), (0.02, 0.03, h * 1.2), (0, 0.04, h * 0.72)], 0.016, 'env', 'red', seg=4, caps=False)
    p.box((0.34, 0.24, 0.07), (0, 0.02, 0.035), 'srf_stone_smooth', 'stone_d', bev=0.02)


@prop('q_sock', dirt=0.0)
def _(p):
    R = [(0, 0.02, 0.62), (0, 0.02, 0.42), (0.0, 0.0, 0.22), (0.03, -0.06, 0.12), (0.12, -0.12, 0.1), (0.24, -0.15, 0.1), (0.3, -0.15, 0.09)]
    cols = ('cream', 'red', 'cream', 'blue', 'cream', 'red'); r = [0.095, 0.09, 0.1, 0.105, 0.09, 0.075, 0.0]
    for k in range(6): p.tube([R[k], R[k + 1]], [r[k], r[k + 1]], 'srfw_cloth', cols[k], seg=9, caps=k == 0)
    p.lathe([(0.1, 0.56), (0.115, 0.58), (0.115, 0.65), (0.09, 0.67), (0.08, 0.6)], 10, 'srfw_cloth', 'red_d', loc=(0, 0.02, 0))


@prop('q_sheet', dirt=0.0)
def _(p):
    with p.at((0, 0, 0.0), rot=(-16, 0, 0)):
        p.box((0.62, 0.03, 0.82), (0, 0, 0.46), WOOD, 'wood_l', bev=0.01)
        g = [[(-0.27 + 0.54 * x, -0.03 - 0.03 * (x > 0.9) * (z > 0.9), 0.1 + 0.72 * (1 - z)) for x in (0, 0.5, 1)] for z in (0, 0.5, 1)]
        p.sheet(g, 'env', 'white', 0.008)
        p.add([(-0.13, -0.05, 0.46), (0.13, -0.05, 0.46), (0, -0.05, 0.72)], [(0, 1, 2)], 'env', 'red', 'tag'); p.box((0.03, 0.01, 0.1), (0, -0.056, 0.57), 'env', 'white'); p.box((0.03, 0.01, 0.025), (0, -0.056, 0.49), 'env', 'white')
        for k in range(4): p.box((0.42 - 0.07 * (k % 2), 0.008, 0.022), (-0.02, -0.05, 0.38 - k * 0.065), 'env', 'ink')
        disc(p, 0.022, 0.03, (0, -0.03, 0.8), 'env', 'yellow', 8)
    bar(p, (0, 0.3, 0.0), (0, 0.17, 0.62), 0.018, 'wood_d', 4, WOOD)


@prop('q_note', dirt=0.3)
def _(p):
    p.beam((0, 0.05, 0), (0, 0.05, 1.12), 0.09, 0.09, WOOD, 'wood_d', bev=0.02); p.box((0.42, 0.34, 0.06), (0, 0.05, 0.03), WOOD, 'wood_d', bev=0.015)
    with p.at((0, 0, 1.18), rot=(-28, 0, 0)):
        p.box((0.5, 0.035, 0.62), (0, 0, 0), WOOD, 'wood', bev=0.012)
        g = [[(-0.2 + 0.4 * x, -0.03 - 0.05 * max(0, x + z - 1.5), 0.25 - 0.52 * z) for x in (0, 0.5, 1)] for z in (0, 0.5, 1)]
        p.sheet(g, 'env', '#fff3cf', 0.008)
        for k in range(5): p.box((0.28 - 0.05 * (k % 3), 0.008, 0.02), (-0.02, -0.045, 0.16 - k * 0.07), 'env', 'ink')
        p.box((0.16, 0.05, 0.06), (0, -0.035, 0.27), BRASS, 'brass', bev=0.012)


@prop('q_valve', dirt=0.5)
def _(p):
    p.tube([(-0.55, 0.1, 0.0), (-0.55, 0.1, 0.42), (-0.42, 0.1, 0.6), (0.42, 0.1, 0.6), (0.55, 0.1, 0.42), (0.55, 0.1, 0)], 0.125, 'srfw_copper', 'copper', seg=8, caps=False)
    for x in (-0.55, 0.55): p.lathe([(0.2, 0), (0.2, 0.06), (0.13, 0.09)], 10, IRON, 'iron', loc=(x, 0.1, 0))
    p.lathe([(0.17, -0.2), (0.2, -0.16), (0.2, 0.16), (0.17, 0.2)], 12, IRON, 'iron_l', loc=(0, 0.1, 0.6), rot=(0, 90, 0))
    bar(p, (0, 0.1, 0.7), (0, 0.1, 1.02), 0.045, 'steel', 6); p.lathe([(0.09, 0.72), (0.09, 0.82), (0.06, 0.86)], 8, BRASS, 'brass', loc=(0, 0.1, 0))
    p.lathe([(0, 0), (0.15, 0), (0.15, 0.05), (0, 0.05)], 12, BRASS, 'brass', loc=(0.3, -0.02, 0.72), rot=(90, 0, 0)); disc(p, 0.12, 0.01, (0.3, -0.07, 0.72), 'env', 'white', 12); p.box((0.02, 0.01, 0.1), (0.32, -0.085, 0.74), 'env', 'red', rot=(0, 35, 0))


@prop('q_valve_tint', dirt=0.0, ground=False)       # the wheel: turns, and says which valve this is
def _(p):
    p.tube([(math.cos(tau * k / 12) * 0.33, math.sin(tau * k / 12) * 0.33, 0) for k in range(13)], 0.045, 'env', 'white', seg=6, caps=False)
    for k in range(3): a = tau * k / 6; bar(p, (math.cos(a) * 0.32, math.sin(a) * 0.32, 0), (-math.cos(a) * 0.32, -math.sin(a) * 0.32, 0), 0.026, 'white', 5, 'env')
    p.lathe([(0.08, -0.04), (0.08, 0.05), (0, 0.07)], 8, 'env', 'white')


@prop('q_till', dirt=0.2)
def _(p):
    p.box((0.96, 0.72, 0.72), (0, 0, 0.36), 'srf_planks', 'wood', bev=0.03); p.box((1.06, 0.82, 0.07), (0, 0, 0.75), WOOD, 'wood_dd', bev=0.02)
    p.box((0.62, 0.52, 0.18), (0, 0.02, 0.88), BRASS, 'brass_d', bev=0.03)
    p.box((0.62, 0.34, 0.34), (0, 0.1, 1.12), BRASS, 'brass', bev=0.04, taper=(0.92, 0.6))
    with p.at((0, -0.13, 1.03), rot=(-38, 0, 0)):
        for j in range(3):
            for i in range(4): p.lathe([(0.034, 0), (0.034, 0.035), (0, 0.04)], 7, 'env', 'cream' if (i + j) % 4 else 'red', loc=(-0.18 + i * 0.12, 0.0, -0.09 + j * 0.095), rot=(90, 0, 0))
    bar(p, (0.33, 0.06, 1.0), (0.44, -0.12, 1.3), 0.02, 'steel'); p.lathe([(0, -0.045), (0.045, 0), (0, 0.045)], 8, 'env', 'ink', loc=(0.45, -0.13, 1.32))
    p.box((0.52, 0.06, 0.18), (0, 0.13, 1.4), 'env', 'ink', bev=0.02)


@prop('q_till_tint', dirt=0.0, ground=False)        # the drawer: open until it is closed
def _(p):
    p.box((0.56, 0.4, 0.12), (0, 0, 0), 'env', 'white', bev=0.018); p.box((0.62, 0.04, 0.17), (0, -0.21, 0), 'env', 'white', bev=0.014); disc(p, 0.03, 0.03, (0, -0.225, 0), BRASS, 'gold', 8)
    for k in range(4): p.lathe([(0.045, 0), (0.045, 0.02 + 0.012 * k), (0, 0.022 + 0.012 * k)], 8, BRASS, 'gold', loc=(-0.18 + k * 0.12, 0.02, 0.06))


@prop('q_drawers', dirt=0.3)
def _(p):
    p.box((1.06, 0.56, 1.56), (0, 0.04, 0.82), WOOD, 'wood_d', bev=0.03); p.box((1.18, 0.66, 0.08), (0, 0.04, 1.64), WOOD, 'wood', bev=0.02); p.box((1.14, 0.62, 0.09), (0, 0.04, 0.05), WOOD, 'wood_dd', bev=0.02)
    for j in range(4):
        for i in range(3):
            x, z = -0.33 + i * 0.33, 0.3 + j * 0.36
            if j == 2 and i == 1: p.box((0.28, 0.03, 0.3), (x, -0.235, z), 'env', 'ink'); continue
            p.tile5(0.29, 0.31, 0.05, (x, -0.235, z), WOOD, p.rnd.choice(('wood_l', 'wood', 'wood_p')), 0.014, 0.0); p.box((0.13, 0.012, 0.07), (x, -0.28, z + 0.05), 'env', 'cream'); disc(p, 0.022, 0.03, (x, -0.275, z - 0.05), BRASS, 'brass', 6)


@prop('q_drawers_tint', dirt=0.0, ground=False)
def _(p):
    p.box((0.28, 0.42, 0.28), (0, 0.0, 0), 'env', 'white', bev=0.012); p.box((0.31, 0.05, 0.32), (0, -0.22, 0), 'env', 'white', bev=0.014)
    p.box((0.15, 0.012, 0.08), (0, -0.252, 0.05), 'env', 'cream', o='tag'); disc(p, 0.028, 0.035, (0, -0.245, -0.06), BRASS, 'gold', 8)


@prop('q_timeclock', dirt=0.4)
def _(p):
    p.box((0.9, 0.62, 0.16), (0, 0, 0.08), 'srf_stone_smooth', 'stone_d', bev=0.04); p.box((0.58, 0.4, 1.2), (0, 0, 0.74), 'srf_planks', 'wood_dd', bev=0.03)
    p.box((1.06, 0.5, 1.02), (0, 0, 1.76), WOOD, 'wood_d', bev=0.06)
    p.lathe([(0.42, 0), (0.46, 0.03), (0.46, 0.07), (0.4, 0.09)], 18, BRASS, 'brass', loc=(0, -0.22, 1.8), rot=(90, 0, 0)); disc(p, 0.41, 0.03, (0, -0.24, 1.8), 'env', 'cream', 18)
    for k in range(12): a = tau * k / 12; p.box((0.026, 0.012, 0.075), (math.sin(a) * 0.34, -0.278, 1.8 + math.cos(a) * 0.34), 'env', 'red' if k == 5 else 'ink', rot=(0, math.degrees(a), 0))
    p.box((0.035, 0.014, 0.26), (0.02, -0.285, 1.9), 'env', 'ink', rot=(0, 8, 0)); p.box((0.03, 0.014, 0.33), (0.13, -0.292, 1.72), 'env', 'ink', rot=(0, 121, 0)); disc(p, 0.04, 0.03, (0, -0.28, 1.8), BRASS, 'gold', 8)
    for x in (-0.28, 0.28): p.lathe([(0.2, 0), (0.2, 0.05), (0.13, 0.15), (0, 0.18)], 12, BRASS, 'gold', loc=(x, 0, 2.29))
    bar(p, (0, 0, 2.26), (0, 0, 2.5), 0.02, 'steel'); p.lathe([(0, -0.05), (0.055, 0), (0, 0.05)], 8, IRON, 'steel', loc=(0, 0, 2.52))
    p.box((0.4, 0.06, 0.1), (0, -0.2, 1.05), 'env', 'ink', bev=0.02); p.box((0.2, 0.012, 0.3), (0.02, -0.235, 0.95), 'env', '#fff3cf', rot=(8, 4, 0)); disc(p, 0.05, 0.03, (0.36, -0.245, 1.4), 'glow_red', '#ff4a3a', 8)


@prop('q_parcel', dirt=0.15)
def _(p):
    p.box((0.9, 0.78, 0.7), (0, 0, 0.36), 'env', '#c79a62', bev=0.03)
    for x in (-0.24, 0.24): p.box((0.07, 0.81, 0.73), (x, 0, 0.36), 'env', 'red', bev=0.01)
    p.box((0.93, 0.07, 0.73), (0, 0.02, 0.36), 'env', 'red', bev=0.01)
    for y, s in ((-0.4, 1), (0.4, -1)):
        for x in (-0.09, 0.07): p.add([(x - 0.06, y - 0.012 * s, 0.4), (x + 0.06, y - 0.012 * s, 0.4), (x, y - 0.012 * s, 0.56)][::s], [(0, 1, 2)], 'env', 'ink', 'tag'); p.box((0.04, 0.02, 0.16), (x, y, 0.33), 'env', 'ink')
    for a in (0.5, 2.6): p.dome(0.11, (math.cos(a) * 0.08, math.sin(a) * 0.05, 0.74), 'srfw_cloth', 'red', h=0.09, seg=7, rows=2, sx=1.5)
    p.tag((0.34, -0.405, 0.6), k=0.9)


@prop('q_thermostat', dirt=0.1)
def _(p):
    p.box((0.84, 0.34, 0.98), (0, 0, 0.52), 'env', 'cream', bev=0.07); p.box((0.66, 0.05, 0.2), (0, -0.17, 0.2), BRASS, 'brass', bev=0.02)
    p.lathe([(0.29, 0), (0.33, 0.03), (0.33, 0.08), (0.27, 0.1)], 16, BRASS, 'brass', loc=(0, -0.16, 0.64), rot=(90, 0, 0)); disc(p, 0.28, 0.03, (0, -0.18, 0.64), 'env', 'white', 16)
    for k in range(9): a = math.radians(-120 + k * 30); p.box((0.025, 0.012, 0.06), (math.sin(a) * 0.22, -0.218, 0.64 + math.cos(a) * 0.22), 'env', 'blue' if k < 4 else 'red', rot=(0, math.degrees(a), 0))
    p.box((0.035, 0.016, 0.24), (0.06, -0.224, 0.7), 'env', 'red_d', rot=(0, 42, 0)); disc(p, 0.05, 0.05, (0, -0.21, 0.64), BRASS, 'gold', 10)
    p.tube([(-0.26, 0, 1.0), (-0.26, 0, 1.14), (0.26, 0, 1.14), (0.26, 0, 1.0)], 0.035, IRON, 'iron', seg=6); disc(p, 0.04, 0.03, (0.24, -0.19, 0.2), 'glow_green', '#8dff7a', 8)


@prop('q_bracket', dirt=0.4)
def _(p):
    p.box((1.0, 0.6, 0.12), (0, 0.1, 0.06), 'srf_stone_smooth', 'stone_c', bev=0.03)
    for x in (-0.5, 0.5): p.beam((x, 0.2, 0.1), (x, 0.2, 1.95), 0.1, 0.1, IRON, 'iron', bev=0.02)
    for z in (0.8, 1.9): p.box((1.1, 0.08, 0.1), (0, 0.2, z), IRON, 'iron', bev=0.02)
    p.box((0.9, 0.03, 1.02), (0, 0.17, 1.35), 'env', '#c9cfd6'); p.box((0.7, 0.02, 0.8), (0, 0.15, 1.35), 'env', '#8e98a4')              # paler where it used to hang
    for x in (-0.26, 0.26): p.tube([(x, 0.18, 0.92), (x, -0.1, 0.92), (x, -0.13, 1.02)], 0.03, BRASS, 'brass', seg=6)
    p.tube([(0.5, 0.2, 1.9), (0.5, 0.2, 2.2), (0.2, 0.25, 2.35), (-0.3, 0.3, 2.3)], 0.025, 'env', 'ink', seg=5); p.tag((0, 0.13, 1.42), k=1.2, col='yellow', bar='ink')


@prop('q_hook', dirt=0.3)
def _(p):
    p.lathe([(0.36, 0), (0.36, 0.05), (0.12, 0.13), (0.055, 0.2), (0.05, 1.85), (0.08, 1.9), (0.05, 1.98), (0, 2.03)], 10, WOOD, 'wood_d')
    for k in range(6):
        a = tau * k / 6; c, s = math.cos(a), math.sin(a); p.tube([(c * 0.04, s * 0.04, 1.78), (c * 0.24, s * 0.24, 1.7), (c * 0.3, s * 0.3, 1.82)], 0.022, BRASS, 'brass', seg=5)
        if k in (1, 2, 4): p.sheet([[(c * 0.29 - s * w, s * 0.29 + c * w, z) for w in (-0.12, 0, 0.12)] for z in (1.72, 1.4, 1.05 + 0.1 * k)], 'srfw_cloth', ('blue_d', 'green_d', 'violet')[k % 3], 0.03)
    p.box((0.3, 0.03, 0.12), (0, -0.075, 1.5), BRASS, 'gold', bev=0.012); p.box((0.03, 0.01, 0.07), (0, -0.095, 1.5), 'env', 'ink')


@prop('q_door', dirt=0.15)
def _(p):
    p.box((0.96, 0.09, 2.04), (0, 0, 1.03), 'srf_planks', 'teal', bev=0.02)
    for z, h in ((0.5, 0.6), (1.22, 0.5)):
        for x in (-0.22, 0.22):
            for y in (-0.055, 0.055): p.box((0.32, 0.03, h), (x, y, z), 'env', '#357f78', bev=0.012)
    for y in (-0.06, 0.06): p.lathe([(0, 0), (0.2, 0), (0.2, 0.03), (0, 0.03)], 14, 'env', '#ffe9a8', loc=(0, y + 0.015, 1.74), rot=(90, 0, 0)); p.box((0.4, 0.05, 0.025), (0, y, 1.74), 'env', 'cream'); p.box((0.025, 0.05, 0.4), (0, y, 1.74), 'env', 'cream')
    p.lathe([(0.025, 0), (0.025, 0.05), (0.06, 0.08), (0.05, 0.12), (0, 0.13)], 10, BRASS, 'gold', loc=(0.38, -0.04, 1.02), rot=(90, 0, 0)); p.box((0.24, 0.03, 0.05), (0, -0.06, 0.98), BRASS, 'brass', bev=0.01)
    p.box((0.05, 0.02, 0.12), (-0.05, -0.06, 1.42), BRASS, 'gold'); p.box((0.05, 0.02, 0.12), (0.05, -0.06, 1.42), BRASS, 'gold')


@prop('q_frame', dirt=0.4)
def _(p):
    p.box((1.5, 0.7, 0.12), (0, 0, 0.06), 'srf_stone_smooth', 'stone_l', bev=0.03)
    for x in (-0.6, 0.6): p.beam((x, 0.02, 0.1), (x, 0.02, 2.3), 0.17, 0.2, WOOD, 'wood_p', bev=0.025)
    p.box((1.56, 0.26, 0.2), (0, 0.02, 2.32), WOOD, 'wood_p', bev=0.03); p.box((1.7, 0.34, 0.07), (0, 0.02, 2.46), WOOD, 'wood_l', bev=0.02)
    p.box((0.7, 0.34, 0.03), (0, -0.4, 0.02), 'srfw_cloth', 'red_d', bev=0.01); p.tag((0.0, -0.13, 2.33), k=1.3, col='cream', bar='green')


@prop('q_closesign', dirt=0.3)
def _(p):
    for x in (-0.72, 0.72): p.beam((x, 0.05, 0), (x, 0.0, 2.1), 0.12, 0.12, WOOD, 'wood_d', bev=0.02); p.beam((x, 0.65, 0), (x, 0.06, 1.5), 0.09, 0.09, WOOD, 'wood_d', bev=0.015)
    p.box((1.9, 0.09, 1.36), (0, -0.05, 1.62), 'srf_planks', 'red', bev=0.03); p.box((1.76, 0.03, 0.44), (0, -0.1, 1.98), 'env', 'yellow'); p.box((1.76, 0.03, 0.34), (0, -0.1, 1.2), 'env', 'white')
    x = -0.76
    for w in (0.12, 0.05, 0.13, 0.12, 0.05, 0.12, 0.13, 0.04, 0.12, 0.13, 0.12): p.box((w, 0.02, 0.24), (x + w / 2, -0.125, 1.98), 'env', 'ink'); x += w + 0.036      # big shouting letters, seen from too far off to read
    for k in range(6): p.box((0.17, 0.02, 0.05), (-0.62 + k * 0.25, -0.125, 1.25 - 0.09 * (k % 2)), 'env', 'red_d')
    disc(p, 0.3, 0.05, (0.72, -0.09, 1.5), 'env', 'yellow', 12); p.box((0.05, 0.02, 0.34), (0.72, -0.16, 1.5), 'env', 'red_d', rot=(0, 28, 0)); [disc(p, 0.055, 0.02, (0.72 + a, -0.145, 1.5 + b), 'env', 'red_d', 8) for a, b in ((-0.12, 0.1), (0.12, -0.1))]
    for x in (-0.6, 0, 0.6): p.tube([(x, -0.05, 2.3), (x, -0.25, 2.42), (x, -0.34, 2.36)], 0.02, IRON, 'iron', seg=5); p.lathe([(0.1, 0), (0.03, 0.08), (0, 0.09)], 8, IRON, 'iron', loc=(x, -0.34, 2.3)); p.lathe([(0, -0.03), (0.05, 0.0), (0, 0.02)], 6, 'glow_warm', '#ffc46a', loc=(x, -0.34, 2.3))


@prop('q_tannoy', dirt=0.4)
def _(p):
    p.lathe([(0.42, 0), (0.42, 0.08), (0.14, 0.16), (0.07, 0.24), (0.06, 2.3), (0, 2.32)], 12, IRON, 'iron')
    for s in (-1, 1): p.lathe([(0.05, 0), (0.07, 0.12), (0.13, 0.28), (0.29, 0.44), (0.31, 0.44), (0.29, 0.42), (0.1, 0.24), (0, 0.2)], 12, 'srfw_paint_worn', 'teal', loc=(0.06 * s, -0.02, 2.2), rot=(68, 0, 32 * s))
    p.box((0.4, 0.26, 0.4), (0, -0.06, 1.06), 'env', 'cream', bev=0.04)
    for k in range(4): p.box((0.24, 0.012, 0.02), (0, -0.195, 1.15 - k * 0.045), 'env', 'ink')
    disc(p, 0.035, 0.03, (0.12, -0.19, 0.93), 'glow_red', '#ff4a3a', 8); p.lathe([(0.03, 0), (0.03, 0.02)], 8, BRASS, 'brass', loc=(-0.1, -0.19, 0.93), rot=(90, 0, 0))
    p.tube([(0, -0.18, 1.24), (0.02, -0.34, 1.36), (0.0, -0.42, 1.5)], 0.016, IRON, 'steel', seg=5, caps=False); p.lathe([(0.03, 0), (0.05, 0.05), (0.055, 0.12), (0, 0.16)], 9, IRON, 'iron_d', loc=(0, -0.42, 1.48), rot=(18, 0, 0))


@prop('q_opensign', dirt=0.3)
def _(p):
    for x in (-0.55, 0.55): p.beam((x, 0, 0), (x, 0, 1.2), 0.07, 0.07, IRON, 'iron', bev=0.015); p.box((0.12, 0.6, 0.06), (x, 0, 0.03), IRON, 'iron', bev=0.015)
    p.box((1.66, 0.14, 0.86), (0, 0, 1.55), 'srfw_paint_worn', 'ink', bev=0.04)
    t = lambda pts, m='glow_green', c='#8dff7a': p.tube([(x, -0.1, z) for x, z in pts], 0.026, m, c, seg=5)
    G = 1.55; t([(-0.56 + math.sin(tau * k / 10) * 0.13, G + math.cos(tau * k / 10) * 0.2) for k in range(11)])
    t([(-0.3, G - 0.2), (-0.3, G + 0.2), (-0.14, G + 0.19), (-0.1, G + 0.1), (-0.14, G + 0.01), (-0.3, G)]); t([(0.25, G - 0.2), (0.04, G - 0.2), (0.04, G + 0.2), (0.25, G + 0.2)]); t([(0.04, G), (0.2, G)]); t([(0.42, G - 0.2), (0.42, G + 0.2), (0.66, G - 0.2), (0.66, G + 0.2)])
    t([(-0.76, G - 0.35), (0.76, G - 0.35), (0.76, G + 0.35), (-0.76, G + 0.35), (-0.76, G - 0.35)], 'glow_red', '#ff4a3a')
    p.tube([(0.7, 0.08, 1.2), (0.75, 0.16, 0.6), (0.9, 0.2, 0.05), (1.05, 0.05, 0.03)], 0.022, 'env', 'ink', seg=5)


@prop('q_sparkbox', dirt=0.4)
def _(p):
    p.box((0.86, 0.6, 1.0), (0, 0, 0.52), 'srfw_paint_worn', 'yellow', bev=0.04); p.box((0.94, 0.68, 0.08), (0, 0, 0.04), IRON, 'iron_d', bev=0.02); p.box((0.66, 0.03, 0.5), (0, -0.31, 0.56), IRON, 'iron', bev=0.02)
    for z in (0.42, 0.54, 0.66): p.box((0.5, 0.02, 0.04), (0, -0.33, z), 'env', 'ink')
    for x in (-0.22, 0.22): p.lathe([(0.1, 1.0), (0.11, 1.06), (0.05, 1.1), (0.09, 1.16), (0.05, 1.21), (0.08, 1.27), (0.04, 1.32), (0.03, 1.5)], 9, 'env', 'cream', loc=(x, 0, 0)); p.lathe([(0, 1.46), (0.07, 1.53), (0, 1.6)], 8, BRASS, 'gold', loc=(x, 0, 0))
    p.tube([(-0.2, 0, 1.54), (-0.1, 0.03, 1.62), (-0.04, -0.03, 1.52), (0.05, 0.03, 1.64), (0.1, -0.02, 1.55), (0.2, 0, 1.54)], 0.02, 'glow_cyan', '#6af0ff', seg=4)
    p.add([(-0.1, -0.36, 0.18), (0.1, -0.36, 0.18), (0, -0.36, 0.34)], [(0, 1, 2)], 'env', 'red', 'tag')


@prop('q_lamp', dirt=0.4)
def _(p):
    p.lathe([(0.34, 0), (0.34, 0.07), (0.16, 0.14), (0.055, 0.24), (0.045, 1.5), (0.09, 1.55), (0.2, 1.6), (0.2, 1.64)], 10, IRON, 'iron')
    for k in range(4): a = tau * (k + 0.5) / 4; bar(p, (math.cos(a) * 0.18, math.sin(a) * 0.18, 1.62), (math.cos(a) * 0.18, math.sin(a) * 0.18, 2.02), 0.018, 'iron')
    p.lathe([(0.25, 2.0), (0.24, 2.05), (0.1, 2.2), (0.05, 2.24), (0.03, 2.3), (0, 2.31)], 10, 'srfw_copper', 'copper'); p.lathe([(0.075, 1.63), (0.08, 1.72), (0.05, 1.76)], 8, BRASS, 'brass')
    p.flame((0, 0, 1.74), 0.28, 0.09, 4)


@prop('q_candles', dirt=0.4)
def _(p):
    p.lathe([(0.32, 0), (0.32, 0.06), (0.1, 0.14), (0.05, 0.22), (0.05, 1.02), (0.12, 1.08)], 10, IRON, 'iron_d'); p.lathe([(0.44, 1.08), (0.46, 1.1), (0.44, 1.14), (0, 1.14)], 14, IRON, 'iron')
    for k, (r, h) in enumerate(((0, 0.42), (0.27, 0.26), (0.29, 0.16), (0.26, 0.32), (0.3, 0.2))):
        a = tau * k / 4; x, y = math.cos(a) * r, math.sin(a) * r
        p.lathe([(0.085, 1.13), (0.065, 1.17), (0.06, 1.13 + h), (0, 1.12 + h)], 7, 'srfw_wax', 'cream', loc=(x, y, 0)); bar(p, (x, y, 1.12 + h), (x, y, 1.17 + h), 0.008, 'ink', 4, 'env'); p.flame((x, y, 1.14 + h), 0.16, 0.045, 2)


@prop('q_desk', dirt=0.4)
def _(p):
    p.box((1.7, 0.7, 0.96), (0, 0, 0.5), 'srf_planks', 'wood_d', bev=0.03); p.box((1.86, 0.86, 0.09), (0, 0, 1.02), WOOD, 'wood', bev=0.025); p.box((1.76, 0.76, 0.12), (0, 0, 0.06), WOOD, 'wood_dd', bev=0.02)
    for x in (-0.56, 0, 0.56): p.box((0.46, 0.04, 0.62), (x, -0.36, 0.54), WOOD, 'wood', bev=0.014)
    p.box((0.5, 0.34, 0.012), (-0.5, -0.05, 1.072), 'env', 'cream', rz=6); p.box((0.4, 0.3, 0.05), (-0.48, -0.02, 1.1), 'srfw_leather', 'red_d', rz=-4, bev=0.012); p.box((0.36, 0.27, 0.05), (-0.46, 0.0, 1.15), 'srfw_leather', 'blue_d', rz=9, bev=0.012)
    p.lathe([(0.24, 1.065), (0.24, 1.08), (0, 1.08)], 14, 'env', '#e8dcc0', loc=(0.4, -0.1, 0))                                                          # a pale ring where something stood
    p.lathe([(0.05, 1.06), (0.05, 1.16), (0.04, 1.16), (0, 1.1)], 8, 'env', 'ink', loc=(0.74, 0.18, 0)); p.sheet([[(0.8, 0.18, 1.12), (0.86, 0.2, 1.2)], [(0.95, 0.2, 1.4), (1.02, 0.22, 1.42)]], 'env', 'white', 0.006)


@prop('q_crack', dirt=0.3)
def _(p):                                           # a doorway somebody bricked up in a hurry
    R = p.rnd
    for j in range(7):
        z, x = 0.15 + j * 0.3, -0.72 + (0.0 if j % 2 else -0.2)
        while x < 0.72:
            w = R.uniform(0.36, 0.5); m = min(0.8, x + w); a = max(-0.8, x)
            if m - a > 0.14:
                with p.at(((a + m) / 2, -0.03 + R.uniform(-0.03, 0.03), z), rot=(R.uniform(-3, 3), R.uniform(-4, 4), R.uniform(-5, 5))): p.tile5(m - a - 0.03, 0.27, 0.13, (0, 0, 0), 'srf_stone_smooth', R.choice(('brick', 'brick_d', 'stone_w', 'brick')), 0.035, 0.012)
            x += w
    p.box((1.6, 0.2, 2.1), (0, 0.06, 1.05), 'env', 'grout')
    for x in (-0.95, 0.95): p.stone(0.3, 0.42, 1.0, (x, 0, 0.5), col='stone', bev=0.05); p.stone(0.28, 0.4, 0.95, (x, 0, 1.48), col='stone_l', bev=0.05)
    p.stone(2.3, 0.46, 0.32, (0, 0, 2.2), col='stone', bev=0.06)
    p.tube([(0.1, -0.24, 2.0), (-0.05, -0.23, 1.6), (0.12, -0.24, 1.25), (0.0, -0.23, 0.9), (0.2, -0.24, 0.5), (0.16, -0.23, 0.2)], [0.02, 0.05, 0.035, 0.055, 0.03, 0.0], 'glow_warm', '#ffc46a', seg=4, flat=0.3)     # light from the other side
    p.tube([(-0.05, -0.23, 1.6), (-0.3, -0.24, 1.45), (-0.42, -0.23, 1.2)], [0.03, 0.025, 0], 'glow_warm', '#ffc46a', seg=4, flat=0.3)
    p.sheet([[(-0.62, -0.26, 1.86), (-0.2, -0.27, 1.88)], [(-0.6, -0.3, 1.56), (-0.17, -0.28, 1.6)]], 'env', '#fff3cf', 0.01); p.box((0.3, 0.01, 0.03), (-0.4, -0.3, 1.77), 'env', 'red_d', rot=(0, 3, 0)); p.box((0.22, 0.01, 0.03), (-0.4, -0.305, 1.69), 'env', 'red_d', rot=(0, 3, 0))


@prop('q_breakroom', dirt=0.2)
def _(p):
    p.box((1.3, 0.8, 0.07), (0, 0, 0.74), WOOD, 'wood_l', bev=0.02)
    for x in (-0.55, 0.55):
        for y in (-0.3, 0.3): p.beam((x, y, 0), (x, y, 0.72), 0.07, 0.07, WOOD, 'wood_d', bev=0.015)
    p.lathe([(0.17, 0.78), (0.2, 0.82), (0.2, 0.95), (0.12, 1.05), (0.05, 1.07), (0.03, 1.12), (0, 1.13)], 12, 'srfw_copper', 'copper'); p.tube([(0.18, 0, 0.88), (0.3, 0, 0.95), (0.34, 0, 1.06)], [0.04, 0.03, 0.022], 'srfw_copper', 'copper', seg=6); p.tube([(-0.16, 0, 1.0), (-0.12, 0, 1.2), (0.12, 0, 1.2), (0.16, 0, 1.0)], 0.018, IRON, 'iron', seg=5)
    for x, y, c in ((-0.42, 0.14, 'red'), (-0.4, -0.2, 'blue'), (0.46, -0.18, 'yellow')): p.lathe([(0.05, 0.775), (0.06, 0.88), (0.05, 0.88), (0, 0.86)], 9, 'env', c, loc=(x, y, 0))
    for x, y, rz in ((-0.95, 0.1, 80), (0.98, -0.1, -100), (0.1, -0.85, 170)):
        with p.at((x, y, 0), rz=rz):
            p.box((0.46, 0.44, 0.06), (0, 0, 0.46), WOOD, 'wood', bev=0.015)
            for a in (-0.18, 0.18):
                p.beam((a, -0.17, 0), (a, -0.17, 0.45), 0.05, 0.05, WOOD, 'wood_d', bev=0.01); p.beam((a, 0.17, 0), (a, 0.21, 0.98), 0.05, 0.05, WOOD, 'wood_d', bev=0.01)
            for z in (0.68, 0.88): p.box((0.42, 0.04, 0.11), (0, 0.2, z), WOOD, 'wood', bev=0.012)


def main():
    out = []
    for name, (fn, kw) in PROPS.items():
        p = K.Prop(name); p.near = False
        for k, v in kw.items(): setattr(p, k, v)
        fn(p); prims = K.tidy(K.finish(p)); out.append((name, prims)); print('QUEST', name, K.tris(prims), 'tris', ','.join(sorted(prims)), flush=True)
    print('QUEST wrote', K.write_glb(os.path.join(OUT, 'dun_quest_props.glb'), out), 'bytes')


main()
