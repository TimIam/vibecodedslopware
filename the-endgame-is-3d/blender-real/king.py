# The Endgame is 3D, real look: the King (Level 7, unit cls 'king'). docs/SPEC-REAL.md round 2, assets-real/README-people.md.
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender-real/king.py [-- [--out <dir>] [--shots <dir>]]
#
# Writes hero_king.glb (to --out, default assets-real/): the twin of the toon King (blender/king.py, assets/
# README-adds.md): mesh `hero_king` on armature `hero_rig`, the heroes' bones (the real heroes' twelve), the nine
# hero clips at their lengths plus `cower`, 1.08 times a hero as the warrior is.
# An old, hard-faced king in his state: a heavy arched crown, an ermine cape over a crimson mantle that trails behind
# him, gilt parade armour (cuirass, fauld, vambraces, gauntlets, sabatons) over a skirt of cloth of gold (cloth_main,
# the class colour), a collar of office, and a great sword of state that he leans on, point down, with his right hand. He never fights: the clips fret, shuffle, flee and cower.

import bpy, math, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from people_kit import *   # noqa: E402,F401,F403

SCALE = 1.08
COL = {
    'cloth_main': '#ffd75a',   # PAL.gold, CLASS.king.col: authored exactly, as the heroes' class colours are
    'cloth_trim': '#a8782c', 'cape': '#8a1e18', 'ermine': '#e0dac8', 'ermine_spot': '#2a1d14',
    'gold': '#c8a04c', 'gold_dark': '#8e6c2c', 'gold_hi': '#e8d490', 'gem': '#b02a26', 'gem_blue': '#27459a',
    'skin': '#c59880', 'sclera': '#d8d2c6', 'eye': '#2b1d16', 'hair': '#d4d0c4',
    'boots': '#5a2a22', 'leather_dark': '#3a211c', 'leather_grip': '#4a1f1c', 'blade': '#c2c7cd', 'metal_dark': '#666c75',
}
# the stance: the right hand on the hilt of the sword, planted point down before his right foot; the left at his belt
BASE = dict(base_pose('priest'), **{'arm_L': (13, -12, 0), 'hand_L': (0, -64, -30), 'chest': (0, 2, 0), 'head': (0, -3, 0)})

CAPE = [(5.33, 0.45, 0.54, -0.07), (5.29, 0.58, 0.92, -0.06), (5.24, 0.72, 1.3, -0.04), (5.08, 0.86, 1.66, -0.02),
        (4.76, 0.98, 1.86, 0.0), (4.46, 1.03, 1.93, 0.0), (4.38, 0.95, 1.83, 0.0)]


def cape_pt(z, a, out=0.0):
    """A point on the ermine cape at height z, angle a round from the front."""
    rows = CAPE[:-1]
    for r0, r1 in zip(rows, rows[1:]):
        if z >= r1[0]:
            t = clamp((r0[0] - z) / (r0[0] - r1[0]))
            rx, ry, cx = (mix(r0[i], r1[i], t) for i in (1, 2, 3))
            break
    else:
        _, rx, ry, cx = rows[-1]
    return V((cx + (rx + out) * spow(math.cos(a), 0.85), (ry + out) * spow(math.sin(a), 0.85), z))


def ermine_tail(B, p, d, w, k=1.0):
    """One of the black tail tips sewn onto ermine."""
    d = V(d).normalized()
    a = d.orthogonal().normalized()
    b = d.cross(a)
    r = 0.06 * k
    B.loft([[p + a * r, p + (b * 0.87 - a * 0.5) * r, p - (b * 0.87 + a * 0.5) * r], [p + d * 0.24 * k]], 'ermine_spot', w, jit=0)


def sword_of_state(B, bone, length):
    """In the fist's frame, +Z up: the hilt above the hand, the blade down to its point `length` below."""
    B.tube([(0, 0, -0.3), (0, 0, 0.52)], [0.075, 0.065], 'leather_grip', bone, seg=6)
    for zz in (-0.3, 0.5):
        B.lathe([(0.08, zz - 0.035), (0.1, zz), (0.08, zz + 0.035)], 'gold', bone, seg=6, caps=(False, False))
    B.lathe([(0.07, 0.54), (0.19, 0.64), (0.2, 0.74), (0.1, 0.86), (0.0, 0.9)], 'gold', bone, seg=8, caps=(True, False))   # the pommel
    B.sphere((0, 0.19, 0.72), (0.08, 0.04, 0.08), 'gem', bone, seg=(6, 3))
    B.sphere((0, -0.19, 0.72), (0.08, 0.04, 0.08), 'gem', bone, seg=(6, 3))
    # the guard: broad, drooping to two knobs
    for sx in (1, -1):
        B.tube([(0, 0, -0.4), (0.4 * sx, 0, -0.42), (0.72 * sx, 0, -0.52), (0.86 * sx, 0, -0.62)], [(0.1, 0.09), (0.08, 0.075), (0.07, 0.065), (0.06, 0.055)],
               'gold', bone, seg=6, up=(0, 0, 1))
        B.sphere((0.9 * sx, 0, -0.66), 0.1, 'gold_hi', bone, seg=(6, 4))
    B.sphere((0, 0.1, -0.41), (0.09, 0.05, 0.09), 'gem_blue', bone, seg=(6, 3))
    B.sphere((0, -0.1, -0.41), (0.09, 0.05, 0.09), 'gem_blue', bone, seg=(6, 3))
    z0, w = -0.5, 0.27
    B.blade([(z0, w * 0.9), (z0 - 0.12, w), (z0 - (length - 0.5) * 0.8, w * 0.72), (-length + 0.34, w * 0.5), (-length, 0)], 0.11, 'blade', bone)
    B.box((0, 0, z0 - (length - 0.5) * 0.36), (0.1, 0.125, (length - 0.5) * 0.66), 'metal_dark', bone)   # the fuller
    B.box((0, 0, z0 - 0.2), (0.3, 0.13, 0.36), 'gold', bone)                                  # a gilt ricasso


def build():
    reset()
    o = Build(1.1, 1.18, 1.08)
    base = BASE
    B = Body(seed=7)
    # ---- the head: old and hard. White hair to the collar, a full square beard, heavy moustache and brows
    head(B, o, stern=1.5, nose=1.3)
    neck_lite(B, o)
    for s in (1, -1):   # hollow cheeks and the lines from the nose to the corners of the mouth
        ys = [0.1 * s, 0.17 * s, 0.2 * s]
        zs = [-0.2, -0.32, -0.44]
        B.ribbon([(face_x(y, z) + 0.002, y, HC.z + z) for y, z in zip(ys, zs)], (1, 0.4 * s, 0), 0.035, 0.012, 'skin', 'head', tint=0.72)
        B.sphere((face_x(0.2 * s, -0.08) - 0.03, 0.2 * s, HC.z - 0.085), (0.04, 0.08, 0.03), 'skin', 'head', seg=(6, 3), tint=0.8, jit=0)   # bags under the eyes
    hair_cap(B, 'hair', line=0.05, nape=-0.46, cols=8)
    hair_back(B, 'hair', 0.62, 0.46)
    locks(B, 'hair', [[(-0.1, 0.47 * s, 0.16), (-0.18, 0.52 * s, -0.2), (-0.22, 0.54 * s, -0.56), (-0.16, 0.5 * s, -0.86)] for s in (1, -1)] +
          [[(-0.36, 0.34 * s, 0.1), (-0.5, 0.4 * s, -0.3), (-0.5, 0.42 * s, -0.74)] for s in (1, -1)], r=0.19)
    beard(B, 'hair', length=0.46, width=0.36, full=True, mous_r=0.075, droop=0.12)
    B.sphere((face_x(0, -0.5) - 0.05, 0, HC.z - 0.74), (0.2, 0.33, 0.26), 'hair', 'head', seg=(8, 5), jit=0)   # the beard cut square
    # ---- the crown: an ermine roll, a broad jewelled band, eight fleurons, four arches over a velvet cap, the orb
    N = 14
    B.tube(head_ring(0.25, 0.09, N), (0.075, 0.1), 'ermine', 'head', seg=4, loop=True, up=(0, 0, 1))
    for k in range(8):
        a = 2 * pi * (k + 0.5) / 8
        ermine_tail(B, head_pt(0.27, a, 0.19), V((math.cos(a) * 0.2, math.sin(a) * 0.2, -1)), 'head', 0.8)
    zb0, zb1 = 0.32, 0.62
    B.loft([head_ring(zb0, 0.08, N), head_ring(zb0, 0.135, N), head_ring(zb1, 0.2, N), head_ring(zb1, 0.13, N)], 'gold', 'head',
           caps=(False, False))
    top = V((HC.x - 0.02, 0, HC.z + 1.22))
    for k in range(8):
        a = 2 * pi * k / 8
        r = V((math.cos(a), math.sin(a), 0))
        B.sphere(head_pt((zb0 + zb1) / 2, a, 0.185), (0.06, 0.075, 0.09) if k % 2 == 0 else 0.055, 'gem' if k % 4 == 0 else 'gem_blue' if k % 2 == 0 else 'gold_hi',
                 'head', seg=(5, 3), rot=(0, 0, math.degrees(a)))
        p = head_pt(zb1, a, 0.165)
        tall = k % 2 == 0
        # a fleuron: a tall leaf between two smaller ones (the odd ones are plain points)
        B.leaf(p - V((0, 0, 0.03)), r * 0.16 + V((0, 0, 1)), 0.56 if tall else 0.34, 0.2 if tall else 0.15, 'gold', 'head', flat=0.38, seg=4, jit=0,
               up=(-math.sin(a), math.cos(a), 0))
        if tall:
            t = V((-math.sin(a), math.cos(a), 0))
            for sd in (1, -1):
                B.leaf(p + t * 0.07 * sd, r * 0.12 + t * 0.55 * sd + V((0, 0, 0.8)), 0.3, 0.12, 'gold', 'head', flat=0.4, seg=3, jit=0,
                       up=(-math.sin(a), math.cos(a), 0))
            tip = p + (r * 0.16 + V((0, 0, 1))).normalized() * 0.56
            B.sphere(tip, 0.07, 'gold_hi', 'head', seg=(5, 3))
            if k % 4 == 0:   # the arches: from the four great fleurons up and in to the orb
                B.tube([p + V((0, 0, 0.1)) + r * 0.05, p + r * 0.12 + V((0, 0, 0.5)), top.lerp(p, 0.42) + V((0, 0, 0.3)), top + V((0, 0, -0.04))],
                       [(0.05, 0.075), (0.045, 0.07), (0.04, 0.06), (0.035, 0.05)], 'gold', 'head', seg=4, up=(-math.sin(a), math.cos(a), 0))
    cap = [head_ring(zb1 - 0.06, 0.12, N)]
    for zz, k in ((0.82, 0.9), (0.98, 0.7), (1.08, 0.4)):
        cap.append([V((HC.x - 0.02 + (p.x - HC.x + 0.02) * k, p.y * k, HC.z + zz)) for p in head_ring(zb1, 0.12, N)])
    B.loft(cap + [[top + V((0, 0, -0.08))]], 'cape', 'head', caps=(False, False))
    B.sphere(top + V((0, 0, 0.06)), 0.13, 'gold', 'head', seg=(6, 4))
    B.box(top + V((0, 0, 0.32)), (0.06, 0.07, 0.36), 'gold_hi', 'head')
    B.box(top + V((0, 0, 0.36)), (0.06, 0.26, 0.07), 'gold_hi', 'head')
    # ---- gilt parade armour under his state (the game's own words for him: "GOLD ARMOUR. VERY SHINY. VERY THIN."):
    # a cuirass, a fauld of three lames, vambraces, gauntlets and sabatons. Below the fauld a skirt of cloth of gold to
    # the ankles (cloth_main, the class colour), an embroidered band down its front, ermine at its hem
    kw = dict(flare=0.52, folds=8, amp=0.065, n=18)
    wsk = W_skirt(3.78)
    torso_shell(B, o, 3.7, 5.12, 0.09, 'gold', n=12)
    B.ribbon([torso_pt(o, z, 0, 0.1) for z in (3.84, 4.1, 4.36)], (1, 0, 0), 0.12, 0.08, 'gold_hi', W_body)       # its ridge
    skirt(B, o, 3.78, 0.42, 'cloth_main', grow=0.07, rows=6, phase=0.3, w=wsk, **kw)
    for z0, z1, gr in ((3.84, 3.44, 0.17), (3.54, 3.12, 0.2), (3.22, 2.78, 0.23)):
        hem_band(B, o, z0, z1, 'gold', (3.78, 0.42), grow=gr, flare=0.52, folds=8, amp=0.0, n=14, w=wsk, thick=0.07)
    hem_band(B, o, 0.84, 0.44, 'ermine', (3.78, 0.42), grow=0.125, phase=0.3, w=wsk, thick=0.09, **kw)
    for i in range(10):
        a = 2 * pi * (i + 0.5) / 10
        u = (3.78 - 0.64) / (3.78 - 0.42)
        p = drape_pt(o, 0.7, a, 0.135, 0.52, u ** 0.9, 0.065 * u * math.cos(8 * a + 0.3))
        ermine_tail(B, p, V((math.cos(a) * 0.2, math.sin(a) * 0.2, -1)), wsk)
    panel(B, o, 0, 0.17, 2.9, 0.86, 'cloth_trim', grow=0.105, cols=3, rows=6, thick=0.04, phase=0.3, w=wsk, span=(3.78, 0.42),
          **{k: v for k, v in kw.items() if k != 'n'})
    for zz in (2.4, 1.85, 1.3):
        u = clamp((3.78 - zz) / (3.78 - 0.42))
        B.sphere(drape_pt(o, zz, 0, 0.13, 0.52, u ** 0.9, 0.065 * u * math.cos(0.3)), (0.05, 0.085, 0.085), 'gem' if zz == 1.85 else 'gem_blue', wsk,
                 seg=(5, 3))
    # the sword belt over the cuirass, a great boss at its front
    torso_shell(B, o, 3.68, 3.9, 0.125, 'gold_dark', zs=[3.68, 3.9], n=12, lip=0.04)
    B.sphere(torso_pt(o, 3.79, 0, 0.16), (0.08, 0.2, 0.2), 'gold_hi', W_body, seg=(8, 4))
    B.sphere(torso_pt(o, 3.79, 0, 0.22), (0.05, 0.1, 0.1), 'gem', W_body, seg=(6, 3))
    for s in (1, -1):
        limb_seg(B, o, 'arm', s, [0, 0.12, 0.45, 0.85, 1.12], 0.08, 'cloth_main', seg=8, flare=lambda t: 0.1 * sstep(0.5, 1.1, t))
        limb_seg(B, o, 'arm', s, [0.96, 1.05, 1.16], 0.2, 'ermine', seg=8)                                   # ermine at the elbow
        limb_seg(B, o, 'arm', s, [1.1, 1.4, 1.8, 2.06], 0.07, 'gold', seg=8, flare=lambda t: 0.08 * sstep(1.75, 2.06, t))   # vambrace
        boot_lite(B, o, s, mat='gold', sole='gold_dark', top=1.7, grow=0.08, seg=8)                          # sabaton
    # ---- the mantle: crimson, hung from the shoulders outside the arms, down to the ground and trailing behind
    # him, bordered with ermine
    MZ, MA, MW = 4.66, 1.84, W_cape(legs=0.3)

    def mantle_pt(u, v, out=0.0):
        a = pi + v * MA
        k = min(u / 0.84, 1.0)
        rip = 0.12 * k * math.cos(7 * a) * (1 - 0.7 * sstep(0.84, 1.0, u))
        rx, ry = mix(0.96, 1.5, k ** 0.9) + rip + out, mix(1.84, 2.3, k ** 0.9) + rip + out
        p = V((rx * spow(math.cos(a), 0.85), ry * spow(math.sin(a), 0.85), mix(MZ, 0.1, k) + out * 0.6 * sstep(0.6, 0.86, u)))
        p.x -= 2.0 * sstep(0.66, 1.0, u) ** 1.3 * (1 - 0.6 * v * v)       # the train
        return p

    def mantle_sheet(mat, us, vs, out, thick):
        B.loft([[mantle_pt(u, v, out) for v in vs] + [mantle_pt(u, v, out - thick) for v in reversed(vs)] for u in us], mat, MW)
    us = [0, 0.12, 0.26, 0.4, 0.55, 0.7, 0.84, 0.92, 1.0]
    mantle_sheet('cape', us, [c / 5.5 - 1 for c in range(12)], 0.0, 0.07)
    for sd in (1, -1):
        mantle_sheet('ermine', us, [sd * 0.9, sd * 1.0][::sd], 0.035, 0.14)
        for u in (0.1, 0.22, 0.34, 0.46, 0.58, 0.7):
            ermine_tail(B, mantle_pt(u, sd * 0.95, 0.08), V((0.3, 0.2 * sd, -1)), MW)
    mantle_sheet('ermine', (0.9, 1.0), [c / 5.5 - 1 for c in range(12)], 0.035, 0.14)
    # ---- the ermine cape over the shoulders, its black tails, and the collar of office on it
    mantle(B, 'ermine', CAPE, seg=18)
    for row, (zz, n) in enumerate(((5.16, 7), (4.92, 10), (4.7, 12), (4.52, 13))):
        for i in range(n):
            a = 2 * pi * (i + 0.5 * (row % 2)) / n
            p = cape_pt(zz, a, 0.025)
            ermine_tail(B, p, V((math.cos(a) * 0.35, math.sin(a) * 0.35, -1)), w_mantle)
    chain = []
    for k in range(16):
        a = 2 * pi * k / 16
        chain.append(cape_pt(4.96 - 0.3 * max(0.0, math.cos(a)) ** 2 + 0.1 * max(0.0, -math.cos(a)), a, 0.045))
    B.tube(chain, (0.03, 0.085), 'gold', w_mantle, seg=4, loop=True, up=(0, 0, 1))
    pend = chain[0] + V((0.05, 0, -0.26))
    B.sphere(pend, (0.07, 0.2, 0.22), 'gold', W_body, seg=(8, 4))
    B.sphere(pend + V((0.05, 0, 0)), (0.05, 0.1, 0.11), 'gem', W_body, seg=(6, 3))
    # ---- the hands: the left open at the belt, the right on the sword of state
    open_hand(B, 1, 'gold', 1.08)
    f = grip_frame(-1, base, rot=(0, 0, 0))
    fist(B, -1, f, 'gold', 1.16)
    gz = (hand_xf(-1, base) @ V((GRIP.x, -GRIP.y, GRIP.z))).z
    B.push_m(f)
    sword_of_state(B, 'hand_R', gz + LEG_UP - 0.03)
    B.pop()
    return finish_fig(B, 'hero_king', 'hero_rig', dict(COL, skin_lip=shade(COL['skin'], (0.8, 0.62, 0.6))), clips(), base,
                      scale=SCALE, fps=24)


# ------------------------------------------------------------------------------------------------ clips

ORDER = ['idle', 'walk', 'run', 'attack_melee', 'attack_ranged', 'cast', 'heal', 'stunned', 'death', 'cower']


def clips():
    """The heroes' nine clips (their lengths and loops: the staff bearers', since he carries the sword as they carry a
    staff), re-acted for a king who never fights, plus cower."""
    K, _ = clips_for('priest', lie=0.8)
    C = {}

    def idle(f):   # fretting: looks to one side and the other, the hand at his belt will not keep still
        s, s2, s8 = math.sin(TAU * f / 48), math.sin(TAU * f / 24), math.sin(TAU * f / 8)
        return {'head': (0, 2 + 2 * s2, 24 * s), 'chest': (0, -1.5 * s2, 4 * s), 'hips@': (0, 0, -0.03 + 0.03 * s2),
                'arm_L': (1.5 * s8, 2 * s2, 0), 'hand_L': (0, 4 * s8, 5 * s8), 'arm_R': (0, 1.5 * s2, 0), 'hand_R': (0, -1.5 * s2, 0)}
    C['idle'] = [(f, idle(f)) for f in range(0, 49, 2)]

    def walk(f):   # a heavy, rolling shuffle; the sword swings along, its point just off the ground
        ph = TAU * f / 24
        s, c = math.sin(ph), math.cos(ph)
        return {'leg_L': (0, -15 * s - 4 * max(0, c), 0), 'leg_R': (0, 15 * s - 4 * max(0, -c), 0),
                'shin_L': (0, 5 + 30 * max(0, c) ** 1.3, 0), 'shin_R': (0, 5 + 30 * max(0, -c) ** 1.3, 0),
                'hips': (5 * s, 3, -4 * s), 'chest': (-3 * s, 2, 6 * s), 'head': (-2 * s, -3, -4 * s),
                'arm_L': (0, 6 * s, 0), 'hand_L': (0, 3 * c, 0), 'arm_R': (-3, -7 + 3 * s, 0), 'hand_R': (0, -4, 0),
                'hips@': (0, 0, 0.07 * math.cos(2 * ph) - 0.1)}
    C['walk'] = [(f, walk(f)) for f in range(0, 25, 2)]
    C['run'] = K['run']
    # he never attacks. attack_melee: brandishes the sword, shaking it at the beast
    br = lambda k: {'arm_R!': (-18, -104, 0), 'hand_R!': (0, -40 + k, 0), 'chest': (0, -6, -10), 'head': (0, -6, 8),
                    'hips@': (0, 0, 0.06), 'arm_L': (6, 14, 0)}
    C['attack_melee'] = [(0, {}), (4, br(-16)), (7, br(14)), (10, br(-16)), (13, br(12)), (18, {})]
    # attack_ranged: points. GUARDS!
    pt = {'arm_L!': (8, -84, 0), 'hand_L!': (0, -6, 0), 'chest': (0, 5, -12), 'head': (0, -5, 6), 'hips@': (0.08, 0, 0),
          'leg_L': (0, -8, 0), 'shin_L': (0, 10, 0)}
    C['attack_ranged'] = [(0, {}), (4, {'arm_L!': (30, -30, 0), 'hand_L!': (0, -90, 0), 'chest': (0, -5, 10)}), (8, pt),
                          (11, dict(pt, **{'arm_L!': (8, -76, 0)})), (14, pt), (20, {})]

    def cast(f):   # wards the beast off: the left palm out, the sword's hilt held up between them, trembling
        w, t = math.sin(TAU * f / 24) * 4, math.sin(TAU * f / 4) * 2
        return {'arm_L!': (-4, -72 + w, 0), 'hand_L!': (0, -34 + t, 0), 'arm_R': (4, -26 - w, 0), 'hand_R': (0, 12 + t, 0),
                'chest': (0, -9, 0), 'head': (0, -3 + t, 0), 'hips@': (-0.12, 0, -0.08), 'leg_L': (0, -6, 0), 'shin_L': (0, 14, 0),
                'leg_R': (0, 6, 0), 'shin_R': (0, 8, 0)}
    C['cast'] = [(0, {})] + [(f, cast(f)) for f in range(2, 23)] + [(24, {})]
    C['heal'] = K['heal']         # arms up, pleading
    C['stunned'] = K['stunned']   # reeling, leaning on the sword
    C['death'] = K['death']

    def cower(f):  # crouched low behind the sword, the left arm over his crown, shaking
        t, w = math.sin(TAU * f / 4), math.sin(TAU * f / 24)
        return {'hips@': (-0.42, 0, -0.86 + 0.02 * t), 'hips': (0, 12, 0), 'leg_L': (6, -64, 0), 'leg_R': (-6, -50, 0),
                'shin_L': (0, 100, 0), 'shin_R': (0, 92, 0), 'chest': (0, 26 + 2 * w, 2.5 * t), 'head': (0, 12, -2.5 * t),
                'arm_L!': (34, -158 + 3 * t, 0), 'hand_L!': (-58, -84, 0),
                'arm_R!': (-12, -52 - 2 * t, 0), 'hand_R!': (0, -46, 8)}
    C['cower'] = [(f, cower(f)) for f in range(0, 25)]
    return {n: C[n] for n in ORDER}


KEY = [('idle', 12), ('walk', 6), ('run', 4), ('attack_melee', 7), ('attack_ranged', 8), ('cast', 8), ('heal', 8),
       ('stunned', 6), ('death', 24), ('cower', 6)]


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    opt = lambda k: argv[argv.index(k) + 1] if k in argv else None
    out, shots = opt('--out') or ASSETS_REAL, opt('--shots')
    arm, ob, tris, acts = build()
    path = export_glb(os.path.join(out, 'hero_king.glb'), [arm, ob], animations=True)
    zs = [v.co.z for v in ob.data.vertices]
    print('KING tris=%d verts=%d bones=%d mats=%d height=%.2f -> %s (%d bytes)' % (
        tris, len(ob.data.vertices), len(arm.data.bones), len(ob.data.materials), max(zs), path, os.path.getsize(path)))
    print('   ', ' '.join('%s=%d' % kv for kv in sorted(tris_by_material(ob).items(), key=lambda kv: -kv[1])))
    if shots:
        os.makedirs(shots, exist_ok=True)
        stills('king', arm, ob, acts, shots, KEY, height=8.0, wide=1.0, dead_x=-4.0)


if __name__ == '__main__':
    main()
