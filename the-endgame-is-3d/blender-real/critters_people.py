# The Endgame is 3D, real look: the people who are not heroes (docs/SPEC-REAL.md round 2, assets-real/README-people.md).
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender-real/critters_people.py [-- villager city_folk cart [--out <dir>] [--shots <dir>]]
#
# Writes critter_villager.glb, critter_city_folk.glb and critter_cart.glb (to --out, default assets-real/): twins of
# the toon files (blender/critters_village.py, critters_city.py; assets/README-village.md, README-city.md): the same
# armature, mesh and bone names, the same clips at the same lengths, the same origin, facing and size, the same
# roles the levels tint and hide. The villager and the townsman are the heroes' race of people, built with
# heroes_kit.py and people_kit.py: slighter, unarmed, in working clothes and in town clothes. The cart and its horse
# are in critters_cart.py. King: king.py.
# --shots <dir>: look-dev stills of each (turnaround, face, key poses, the variants).

import bpy, math, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from people_kit import *   # noqa: E402,F401,F403

# The toon townsfolk have one bone for the trunk (`body`) and one a limb. Here: the heroes' twelve bones, `hips`
# exported as `body`; chest, hand_L, hand_R (the forearms), shin_L, shin_R are the added ones. Every clip keys all.
NAMES = {'hips': 'body'}
FPS_C = 30


# ------------------------------------------------------------------------------------------------ clips

def people_clips(n_idle, n_walk, n_run, n_death, lie=0.5, shift=2.3, stride=21, arm_r=7, look=15):
    """idle / walk / run / death for someone on foot (frames at 30 fps, the toon lengths). run is the panic run of
    the 2D game: both arms thrown up and waving, two waves a stride. death: knocked back, flat on the back with the
    head toward -X, a small bounce, still; the root is carried `shift` forward so the body lies over its origin."""
    C = {}

    def idle(f):
        t = f / n_idle
        s1, s2 = math.sin(TAU * t), math.sin(2 * TAU * t)
        return {'hips@': (0, 0, -0.03 + 0.03 * s2), 'hips': (0, 0, 1.5 * s1), 'chest': (1.2 * s1, -1.5 * s2, 0),
                'head': (0, 2 * s2, look * math.sin(TAU * (t - 0.15))), 'arm_L': (2 + 2 * s2, 3 * s1, 0),
                'arm_R': (-2 - 2 * s2, 2 * s1, 0), 'hand_L': (0, -3 * s2, 0), 'hand_R': (0, -2 * s2, 0)}
    C['idle'] = [(f, idle(f)) for f in range(0, n_idle + 1, 3)]

    def walk(f):
        ph = TAU * f / n_walk
        s, c = math.sin(ph), math.cos(ph)
        return {'leg_L': (0, -stride * s - 5 * max(0, c), 0), 'leg_R': (0, stride * s - 5 * max(0, -c), 0),
                'shin_L': (0, 5 + 40 * max(0, c) ** 1.3, 0), 'shin_R': (0, 5 + 40 * max(0, -c) ** 1.3, 0),
                'arm_L': (0, 17 * s, 0), 'arm_R': (0, -arm_r * s, 0), 'hand_L': (0, -8 + 7 * s, 0),
                'hand_R': (0, -0.4 * arm_r * s, 0), 'hips': (0, 4, -4 * s), 'chest': (0, 2, 7 * s), 'head': (0, -4, -3 * s),
                'hips@': (0, 0, 0.06 * math.cos(2 * ph) - 0.09)}
    C['walk'] = [(f, walk(f)) for f in range(0, n_walk + 1)]

    def run(f):
        ph = TAU * f / n_run
        s, c, w = math.sin(ph), math.cos(ph), math.sin(2 * ph)
        return {'leg_L': (0, -40 * s - 14 * max(0, c), 0), 'leg_R': (0, 40 * s - 14 * max(0, -c), 0),
                'shin_L': (0, 12 + 78 * max(0, c) ** 1.2, 0), 'shin_R': (0, 12 + 78 * max(0, -c) ** 1.2, 0),
                'arm_L!': (34 + 13 * w, -142 + 14 * s, 0), 'arm_R!': (-34 - 13 * w, -142 - 14 * s, 0),
                'hand_L!': (16 * w, -34, 0), 'hand_R!': (-16 * w, -34, 0),
                'hips': (0, 15, -7 * s), 'chest': (0, 7, 11 * s), 'head': (7 * s, -14, 0),
                'hips@': (0, 0, 0.12 * abs(c) - 0.1)}
    C['run'] = [(f, run(f)) for f in range(0, n_run + 1)]

    k = n_death / 30
    flat = {'arm_L!': (64, 6, 0), 'arm_R!': (-52, 6, 0), 'hand_L!': (14, 0, 60), 'hand_R!': (-24, 0, -60),
            'leg_L!': (9, -4, 0), 'leg_R!': (-13, -9, 0), 'shin_L': (0, 5, 0), 'shin_R': (0, 16, 0)}
    C['death'] = [
        (0, {}),
        (round(6 * k), {'root': (0, -24, 0), 'root@': (shift * 0.25, 0, 0.1), 'chest': (0, -14, 0), 'head': (0, -18, 0),
                        'arm_L!': (50, -120, 0), 'arm_R!': (-50, -120, 0), 'hand_L!': (0, -30, 0), 'hand_R!': (0, -30, 0),
                        'leg_L': (0, -20, 0), 'shin_L': (0, 30, 0), 'leg_R': (0, -8, 0), 'shin_R': (0, 20, 0)}),
        (round(17 * k), dict(flat, **{'root': (0, -90, 0), 'root@': (shift, 0, lie), 'head': (0, 8, 0), 'chest': (0, 3, 0)})),
        (round(21 * k), dict(flat, **{'root': (0, -86, 0), 'root@': (shift, 0, lie + 0.2), 'head': (0, 2, 0),
                                      'arm_L!': (62, -12, 0), 'arm_R!': (-50, -12, 0), 'leg_L!': (9, -14, 0),
                                      'leg_R!': (-13, -20, 0), 'shin_L': (0, 16, 0), 'shin_R': (0, 28, 0)})),
        (round(26 * k), dict(flat, **{'root': (0, -90, 0), 'root@': (shift, 0, lie), 'head': (6, 9, 0), 'chest': (0, 2, 0)})),
        (n_death, dict(flat, **{'root': (0, -90, 0), 'root@': (shift, 0, lie), 'head': (6, 9, 0), 'chest': (0, 2, 0)}))]
    return C


# ================================================================================================ the villager
#
# A countryman of Level 4: a belted tunic with the sleeves rolled (cloth_main: the level dyes it one of six colours),
# a linen apron, a wool hood thrown back on his shoulders, hose, leg wraps and ankle shoes. Three things are in the
# mesh for the level to show by seed, each its own role: a straw hat (`hat`), a basket of apples hanging from the
# right hand (`basket`) and a hoe held upright in it (`tool`).

V_HEIGHT = 6.0 / 6.4
V_COL = {
    'skin': '#c79670', 'sclera': '#d8d2c6', 'eye': '#2b1d16',
    'hair': '#6e4a2a',         # (the toon file's colours: js/levels3d/village.js swaps these two by ratio)
    'cloth_main': '#b89a68',
    'cloth_trim': '#cbbf9f', 'cloth_dark': '#4d4238', 'cloth_hood': '#6f5a42', 'cloth_wrap': '#a59474',
    'leather': '#6a4a30', 'leather_dark': '#3d2b1f', 'strap': '#5a3d28', 'metal_dark': '#666c75',
    'hat': '#c8a85c', 'basket': '#b08c54', 'tool': '#9a9da3',
}
V_BASE = {'arm_L': (8, -4, 0), 'arm_R': (-9, -5, 0), 'hand_L': (0, -20, 0), 'hand_R': (0, -26, 0),
          'leg_L': (2.5, 0, 0), 'leg_R': (-2.5, 0, 0), 'chest': (0, 3, 0), 'head': (0, -2, 0)}


def build_villager():
    reset()
    o = Build(0.9, 0.93, 0.86)
    base = V_BASE
    B = Body(seed=41)
    head_lite(B, stern=0.35, nose=1.05)
    neck_lite(B, o)
    hair_cap_lite(B, 'hair', grow=0.05, nape=-0.46)
    # shaggy hair over the ears and down the nape (all below the hat's band)
    locks(B, 'hair', [[(-0.42, y, 0.1), (-0.57, y * 1.2, -0.22), (-0.55, y * 1.3, -0.6)] for y in (-0.26, 0.0, 0.26)] +
          [[(-0.06, 0.46 * s, 0.16), (-0.14, 0.5 * s, -0.16), (-0.16, 0.47 * s, -0.44)] for s in (1, -1)], r=0.17)
    for s in (1, -1):
        limb_seg(B, o, 'leg', s, [0.25, 0.6, 1.0, 1.2], 0.03, 'cloth_dark', seg=6)
        limb_seg(B, o, 'leg', s, [1.12, 1.35, 1.6, 1.8], 0.055, 'cloth_wrap', seg=6,       # linen leg wraps, cross-gartered
                 tint=lambda p: 0.8 + 0.2 * (0.5 + 0.5 * math.sin(p.z * 26)))
        for t in (1.27, 1.52):
            limb_seg(B, o, 'leg', s, [t, t + 0.06], 0.075, 'strap', seg=6)
        boot_lite(B, o, s, mat='leather', sole='leather_dark', top=1.74, grow=0.075, seg=7)
    # the tunic, belted, and the apron over it
    wsk = W_skirt(3.62, k=0.92)
    torso(B, o, 'cloth_main', grow=0.05, z0=3.3, n=12)
    kw = dict(flare=0.24, folds=8, amp=0.045)
    skirt(B, o, 3.62, 2.12, 'cloth_main', grow=0.07, n=16, rows=4, w=wsk, **kw)
    panel(B, o, 0, 0.66, 3.66, 1.92, 'cloth_trim', grow=0.14, cols=5, rows=5, thick=0.04, w=wsk, flare=0.24)
    belt(B, o, 3.62, 0.2, 0.15, 'leather', 'metal_dark', n=12, lite=True)
    pouch(B, o, 1.5, 3.46, 'leather', grow=0.13, stud=None, lite=True)
    # a knife in its sheath behind the hip
    p = torso_pt(o, 3.4, -2.2, 0.14)
    B.box(p, (0.1, 0.12, 0.5), 'leather_dark', W_body, rot=(0, 0, 40))
    B.box(p + V((0, 0, 0.32)), (0.07, 0.09, 0.2), 'strap', W_body, rot=(0, 0, 40))
    # the hood: a short wool cape on the shoulders, the hood itself bunched behind the neck
    mantle(B, 'cloth_hood', [(5.44, 0.38, 0.44, -0.05), (5.36, 0.52, 0.86, -0.04), (5.2, 0.68, 1.36, -0.02),
                             (4.8, 0.78, 1.54, -0.01), (4.7, 0.74, 1.48, -0.01)], seg=12, scallop=0.035)
    B.tube([(-0.26, 0, 5.56), (-0.6, 0, 5.5), (-0.88, 0, 5.24), (-0.96, 0, 4.86)],
           [(0.34, 0.2), (0.4, 0.27), (0.32, 0.22), (0.0, 0.0)], 'cloth_hood', W_body, seg=6, up=(0, 1, 0), tint=0.92)
    for s in (1, -1):
        limb_seg(B, o, 'arm', s, [0, 0.12, 0.45, 0.85, 1.16], 0.06, 'cloth_main', seg=7, flare=lambda t: 0.05 * sstep(0.55, 1.15, t))
        limb_seg(B, o, 'arm', s, [1.04, 1.2], 0.105, 'cloth_main', seg=7, tint=0.9)     # the rolled sleeve
        limb_seg(B, o, 'arm', s, [0.98, 1.2, 1.6, 2.0, 2.25], 0.0, 'skin', seg=6)
    open_hand_lite(B, 1)
    f = grip_frame(-1, base, rot=(0, 0, 0))
    fist_lite(B, -1, f, 'skin', 1.04)
    # ---- role `hat`: a straw hat, wide in the brim, a darker band
    N = 12
    straw = lambda p: 0.84 + 0.16 * (0.5 + 0.5 * math.sin(math.hypot(p.x - HC.x, p.y) * 30))
    crown = [head_ring(z, g, N) for z, g in ((0.27, 0.085), (0.42, 0.1), (0.53, 0.11))]
    B.loft(crown + [[p * 0.7 + V((HC.x - 0.02, 0, HC.z + 0.8)) * 0.3 for p in head_ring(0.53, 0.11, N)]] +
           [[V((HC.x - 0.02, 0, HC.z + HEAD_TOP + 0.2))]], 'hat', 'head', caps=(False, False), tint=straw)
    inner = head_ring(0.28, 0.07, N)
    brim = []
    for i in range(N):
        a = 2 * pi * i / N
        r = 1.14 + 0.05 * math.sin(3 * a + 1)
        brim.append(V((HC.x - 0.03 + r * math.cos(a), r * 0.96 * math.sin(a), HC.z + 0.2 - 0.05 * math.sin(2 * a + 0.6))))
    mid = [inner[i].lerp(brim[i], 0.5) + V((0, 0, 0.03)) for i in range(N)]
    B.loft([inner, mid, brim, [p + V((0, 0, -0.05)) for p in brim], [p + V((0, 0, -0.05)) for p in inner]], 'hat', 'head',
           caps=(False, False), tint=straw)
    B.tube(head_ring(0.33, 0.095, N), (0.02, 0.075), 'hat', 'head', seg=4, loop=True, up=(0, 0, 1),
           tint=ratio('#7a4a30', V_COL['hat']))
    # ---- role `basket`: a wicker basket of apples hanging from the fist by its hoop
    B.push_m(f)
    B.push((0.04, -0.26, -1.06))
    weave = lambda p: 0.74 + 0.26 * (0.5 + 0.5 * math.sin(p.z * 30))
    B.lathe([(0.0, -0.3), (0.36, -0.3), (0.5, -0.02), (0.57, 0.24), (0.47, 0.22), (0.0, 0.1)], 'basket', 'hand_R', seg=9,
            tint=weave)
    hoop = [(0, 0.54, 0.22), (0, 0.48, 0.68), (0, 0.24, 1.0), (0, 0.0, 1.08), (0, -0.24, 1.0), (0, -0.48, 0.68), (0, -0.54, 0.22)]
    B.tube(hoop, 0.05, 'basket', 'hand_R', seg=4, tint=0.72)
    apple, apple2 = ratio('#a83c2c', V_COL['basket']), ratio('#a8a03a', V_COL['basket'])
    for i, (x, y, zz) in enumerate(((0.2, 0.14, 0.2), (-0.2, 0.16, 0.2), (0.0, -0.22, 0.21), (0.26, -0.2, 0.16), (-0.26, -0.16, 0.17),
                                    (0.02, 0.02, 0.36))):
        B.sphere((x, y, zz), 0.18, 'basket', 'hand_R', seg=(6, 3), tint=apple2 if i == 3 else apple, jit=0.12)
    B.pop()
    B.pop()
    # ---- role `tool`: a hoe, its haft upright through the fist and standing on the ground
    gz = (hand_xf(-1, base) @ V((GRIP.x, -GRIP.y, GRIP.z))).z
    B.push_m(f)
    wood = ratio('#7b5a3a', V_COL['tool'])
    down, up = gz + LEG_UP - 0.02, 3.5
    B.tube([(0, 0, -down), (0.015, 0, -down * 0.4), (0, 0.01, up * 0.4), (0.02, 0, up)], [0.06, 0.065, 0.06, 0.055], 'tool',
           'hand_R', seg=5, tint=wood)
    B.push((0.02, 0, up - 0.12), (0, 62, 0))                           # the blade: forged, set across the haft
    B.box((0, 0, 0.0), (0.16, 0.16, 0.2), 'tool', 'hand_R', tint=0.7)   # the socket
    B.slab([(-0.1, 0.08), (0.1, 0.08), (0.3, -0.74), (-0.3, -0.74)], [0.07, 0.07, 0.015, 0.015], 'tool', 'hand_R')
    B.pop()
    B.pop()
    clips = people_clips(60, 24, 15, 30, lie=0.5, shift=2.3, stride=21, arm_r=5)
    return finish_fig(B, 'villager_mesh', 'villager', dict(V_COL, skin_lip=shade(V_COL['skin'], (0.82, 0.62, 0.6))), clips,
                      base, scale=V_HEIGHT, names=NAMES, fps=FPS_C)


# ================================================================================================ the townsman
#
# A burgher of Levels 6 and 7: a knee-length cote with a pale hem, cuffs and placket (cloth_main: the level dyes it
# one of six colours, and with it his soft cap), a short dark shoulder cape with a dagged edge, a belt with a purse,
# hose and pointed shoes, a trimmed beard. 5.3 tall: the levels draw him at 1.2 to 1.3.

F_HEIGHT = 5.3 / 6.4
F_COL = {
    'skin': '#c99a78', 'sclera': '#d8d2c6', 'eye': '#2b1d16', 'hair': '#4a3424',
    'cloth_main': '#7a8a5a', 'cloth_trim': '#c9bc9c', 'cloth_dark': '#453d37', 'cloth_hose': '#6b5d4e',
    'leather': '#6b4528', 'leather_dark': '#3a281c', 'gold': '#b8944a', 'feather': '#c9c2ae',
}
F_BASE = {'arm_L': (9, -4, 0), 'arm_R': (-9, -4, 0), 'hand_L': (0, -24, 0), 'hand_R': (0, -24, 0),
          'leg_L': (2.5, 0, 0), 'leg_R': (-2.5, 0, 0)}


def build_city_folk():
    reset()
    o = Build(0.95, 1.0, 0.9)
    base = F_BASE
    B = Body(seed=67)
    head_lite(B, stern=0.6, nose=1.12)
    neck_lite(B, o)
    hair_cap_lite(B, 'hair', grow=0.045, nape=-0.44)
    # a trimmed beard and moustache, hair to the collar
    B.sphere((HC.x + 0.1, 0, HC.z - 0.5), (0.3, 0.335, 0.22), 'hair', 'head', seg=(8, 4), jit=0)
    for s in (1, -1):
        B.sphere((HC.x + 0.02, 0.33 * s, HC.z - 0.33), (0.17, 0.09, 0.2), 'hair', 'head', seg=(6, 3), rot=(0, 25, 0), jit=0)
        x0 = face_x(0.03 * s, -0.33)
        B.tube([(x0 + 0.01, 0.02 * s, HC.z - 0.335), (face_x(0.13 * s, -0.37) + 0.015, 0.13 * s, HC.z - 0.37),
                (face_x(0.21 * s, -0.47), 0.21 * s, HC.z - 0.47)], [0.045, 0.045, 0.02], 'hair', 'head', seg=4, jit=0)
    fx = face_x(0, -0.55)
    B.tube([(fx - 0.06, 0, HC.z - 0.5), (fx - 0.02, 0, HC.z - 0.68), (fx - 0.05, 0, HC.z - 0.9)],
           [(0.2, 0.12), (0.18, 0.14), (0, 0)], 'hair', 'head', seg=6, up=(0, 1, 0), jit=0)
    locks(B, 'hair', [[(-0.4, y, 0.06), (-0.54, y * 1.2, -0.24), (-0.5, y * 1.3, -0.5)] for y in (-0.26, 0.0, 0.26)] +
          [[(-0.08, 0.47 * s, 0.1), (-0.16, 0.5 * s, -0.2), (-0.18, 0.46 * s, -0.44)] for s in (1, -1)], r=0.17)
    for s in (1, -1):
        limb_seg(B, o, 'leg', s, [0.3, 0.6, 1.0, 1.3, 1.7], 0.025, 'cloth_hose', seg=6)
        boot_lite(B, o, s, mat='leather', sole='leather_dark', top=1.66, cuff='leather_dark', grow=0.06, toe=0.2, seg=7)
    # the cote: a fitted body, a full skirt to the knee, a pale band at the hem, a buttoned placket
    torso(B, o, 'cloth_main', grow=0.055, z0=3.3, n=12)
    wsk = W_skirt(3.62, k=0.9)
    kw = dict(flare=0.36, folds=9, amp=0.06, n=16)
    skirt(B, o, 3.62, 1.72, 'cloth_main', grow=0.075, rows=5, w=wsk, **kw)
    hem_band(B, o, 1.98, 1.74, 'cloth_trim', (3.62, 1.72), grow=0.1, w=wsk, **kw)
    zs = [5.0, 4.6, 4.2, 3.8]
    B.ribbon([torso_pt(o, z, 0, 0.07) for z in zs], (1, 0, 0), 0.2, 0.03, 'cloth_trim', W_body)
    for z in (4.4, 3.95):
        B.sphere(torso_pt(o, z, 0, 0.1), 0.05, 'gold', W_body, seg=(4, 2))
    belt(B, o, 3.62, 0.2, 0.105, 'leather', 'gold', n=12, lite=True)
    B.ribbon([torso_pt(o, 3.6, 0.22, 0.13), drape_pt(o, 3.2, 0.3, 0.16, 0.36, 0.2), drape_pt(o, 2.8, 0.33, 0.16, 0.36, 0.4)],
             (1, 0.3, 0), 0.13, 0.035, 'leather', wsk)                    # the belt's long tongue
    pouch(B, o, -1.25, 3.4, 'leather', k=1.15, grow=0.12, lite=True)
    # the shoulder cape, dagged at its edge, closed with a brooch
    mantle(B, 'cloth_main', [(5.42, 0.38, 0.44, -0.04), (5.35, 0.54, 0.9, -0.03), (5.14, 0.74, 1.5, 0.0), (4.9, 0.82, 1.6, 0.0),
                             (4.74, 0.84, 1.63, 0.0), (4.69, 0.78, 1.56, 0.0)], seg=16, scallop=0.07, tint=0.74)
    torso_shell(B, o, 5.1, 5.4, 0.075, 'cloth_trim', n=10, zs=[5.1, 5.4])                    # a linen collar
    B.sphere((0.62, 0, 5.02), (0.06, 0.11, 0.11), 'gold', 'chest', seg=(6, 3))
    for s in (1, -1):
        limb_seg(B, o, 'arm', s, [0, 0.12, 0.5, 1.0, 1.5, 2.0], 0.055, 'cloth_main', seg=7,
                 flare=lambda t: 0.07 * sstep(0.3, 1.0, t) * sstep(2.0, 1.55, t))
        limb_seg(B, o, 'arm', s, [1.8, 2.03], 0.085, 'cloth_trim', seg=7)
        limb_seg(B, o, 'arm', s, [1.95, 2.25], 0.0, 'skin', seg=6)
        open_hand_lite(B, s)
    # the cap: soft, full, slouched to one side over a rolled brim, with a feather
    N = 10
    rings = [head_ring(0.24, 0.07, N), head_ring(0.36, 0.1, N)]
    for z, g, dy, dx in ((0.5, 0.2, 0.06, -0.02), (0.63, 0.2, 0.14, -0.06), (0.73, 0.06, 0.2, -0.1)):
        rings.append([V((p.x + dx, p.y + dy, HC.z + z + 0.04 * math.sin(p.y * 3))) for p in head_ring(min(z, 0.5), g, N)])
    B.loft(rings + [[V((HC.x - 0.12, 0.22, HC.z + 0.79))]], 'cloth_main', 'head', tint=0.92, caps=(False, False))
    B.tube(head_ring(0.27, 0.085, N), (0.075, 0.1), 'cloth_dark', 'head', seg=5, loop=True, up=(0, 0, 1))
    B.leaf((HC.x + 0.1, -0.48, HC.z + 0.3), (-0.6, -0.12, 0.72), 1.15, 0.17, 'feather', 'head', flat=0.2, bend=-0.03, seg=4)
    B.sphere((HC.x + 0.14, -0.5, HC.z + 0.3), 0.055, 'gold', 'head', seg=(4, 2))
    clips = people_clips(60, 18, 12, 20, lie=0.52, shift=2.2, stride=22, arm_r=15, look=14)
    return finish_fig(B, 'city_folk_mesh', 'city_folk', dict(F_COL, skin_lip=shade(F_COL['skin'], (0.82, 0.62, 0.6))), clips,
                      base, scale=F_HEIGHT, names=NAMES, fps=FPS_C)


# ------------------------------------------------------------------------------------------------ main

FOLK_TINTS = ['#7a3a2a', '#3a5a7a', '#5a6a2a', '#8a6a3a', '#6a3a6a', '#9a8a6a']
TUNIC = ['#c9a66b', '#7d9a5a', '#c2704e', '#8f7aa8', '#d8c9a0', '#6f8fa8']


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    opt = lambda k: argv[argv.index(k) + 1] if k in argv else None
    out, shots = opt('--out') or ASSETS_REAL, opt('--shots')
    kinds = [a for a in argv if a in ('villager', 'city_folk', 'cart')] or ['villager', 'city_folk', 'cart']
    for kind in kinds:
        if kind == 'cart':
            import critters_cart
            critters_cart.run(out, shots)
            continue
        arm, ob, tris, acts = (build_villager if kind == 'villager' else build_city_folk)()
        path = export_glb(os.path.join(out, 'critter_%s.glb' % kind), [arm, ob], animations=True)
        zs = [v.co.z for v in ob.data.vertices]
        print('PEOPLE %-10s tris=%5d verts=%5d bones=%d mats=%d height=%.2f -> %s (%d bytes)' % (
            kind, tris, len(ob.data.vertices), len(arm.data.bones), len(ob.data.materials), max(zs), path, os.path.getsize(path)))
        print('   ', ' '.join('%s=%d' % kv for kv in sorted(tris_by_material(ob).items(), key=lambda kv: -kv[1])))
        if shots:
            os.makedirs(shots, exist_ok=True)
            if kind == 'villager':
                poses = [('idle', 0), ('walk', 6), ('walk', 18), ('run', 4), ('run', 11), ('death', 6), ('death', 30)]
                stills('villager', arm, ob, acts, shots, poses, height=6.0, hidden=('basket', 'tool'))
                stills('villager_hoe', arm, ob, acts, shots, None, height=6.0, hidden=('basket', 'hat'), face=False)
                stills('villager_basket', arm, ob, acts, shots, None, height=6.0, hidden=('tool', 'hat'), face=False)
            else:
                poses = [('idle', 0), ('walk', 4), ('walk', 13), ('run', 3), ('run', 9), ('death', 4), ('death', 20)]
                stills('city_folk', arm, ob, acts, shots, poses, height=5.3)


if __name__ == '__main__':
    main()
