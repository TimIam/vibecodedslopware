# The Endgame is 3D, real look: the bones. A human skeleton and a four-legged one (cow, pig), built piece by piece
# for blender-real/adds.py. Every piece follows one bone rigidly: bone does not bend, and the death clips take the
# skeletons apart bone by bone.
#
# The human rig is the toon rig (blender/adds.py SK_BONES: the same eleven names and hierarchy) moved to adult
# proportions: 6.3 to the crown, about 5.5 heads, the hip joints at half the height.

import math
from adds_kit import *   # noqa: F401,F403

# ------------------------------------------------------------------------------------------------ the human rig

SK_BONES = [
    ('root', (0, 0, 0), None), ('hips', (0, 0, 3.3), 'root'), ('chest', (-0.15, 0, 3.85), 'hips'),
    ('head', (-0.1, 0, 5.42), 'chest'), ('jaw', (0.0, 0, 5.56), 'head'),
    ('arm_L', (0, 1.06, 4.98), 'chest'), ('hand_L', (0, 1.2, 3.9), 'arm_L'),
    ('arm_R', (0, -1.06, 4.98), 'chest'), ('hand_R', (0, -1.2, 3.9), 'arm_R'),
    ('leg_L', (0, 0.5, 3.2), 'hips'), ('leg_R', (0, -0.5, 3.2), 'hips'),
]
SK_NAMES = [b[0] for b in SK_BONES]
SKH = {b[0]: V(b[1]) for b in SK_BONES}
H_SKEL = 6.3
SKULL_C = V((0.04, 0, 5.94))
SKULL_K = 1.2                       # a little over life size, so the face reads small
WRIST = V((0.03, 1.28, 2.98))       # the left wrist at rest (mirror y for the right)
GRIP = V((0.05, 1.27, 2.72))        # the middle of the left palm

BONE = 'bone'
FAT = 1.45                          # every bone this much thicker than life, so a skeleton still reads 14 px tall


class Fat:
    """A Body whose tubes and limb bones come out thicker (positions as given)."""

    def __init__(self, B, k=FAT):
        self.B, self.k = B, k

    def __getattr__(self, n):
        return getattr(self.B, n)

    def _sc(self, r):
        return tuple(x * self.k for x in r) if isinstance(r, (tuple, list)) else r * self.k

    def tube(self, pts, radii, mat, w, **kw):
        radii = [self._sc(r) for r in radii] if isinstance(radii, list) else self._sc(radii)
        return self.B.tube(pts, radii, mat, w, **kw)

    def long_bone(self, p0, p1, r, e0, e1, mat, w, **kw):
        return self.B.long_bone(p0, p1, r * self.k, e0 * self.k, e1 * self.k, mat, w, **kw)

    def sphere(self, c, s, mat, w, **kw):
        s = tuple(x * self.k for x in s) if isinstance(s, (tuple, list)) else s * self.k
        return self.B.sphere(c, s, mat, w, **kw)


def side(s):
    return ('arm_L', 'hand_L', 'leg_L') if s > 0 else ('arm_R', 'hand_R', 'leg_R')


def skull(B, glow=True, jaw_open=0.0, bone=BONE, wb='head', wj='jaw', c=SKULL_C, k=SKULL_K):
    """Cranium, brow, cheekbones, the nose hole, an upper row of teeth, the mandible with its own row. c: the
    cranium's centre; k: scale about c."""
    c = V(c)
    P = lambda x, y, z: c + V((x, y, z)) * k

    def warp(p):
        # flatter at the face and the temples, a brow shelf, the back of the head full
        x, y, z = p
        if x > 0.3:
            x = 0.3 + (x - 0.3) * 0.72
        y *= 1.0 - 0.16 * sstep(0.1, 0.9, x) - 0.1 * sstep(-0.2, -1.0, z)
        if z < -0.2 and x < 0.2:
            z = -0.2 + (z + 0.2) * 0.72          # the base of the skull is flat-ish
        return (x, y, z)
    B.sphere(c, (0.58 * k, 0.46 * k, 0.45 * k), bone, wb, seg=(10, 6), warp=warp, tint=1.04)
    # the face: a block under the forehead down to the teeth
    fz = [(0.02, 0.36, 0.44), (-0.16, 0.37, 0.47), (-0.32, 0.30, 0.46), (-0.46, 0.24, 0.44)]   # dz, half width, x
    rings = []
    for dz, hw, fx in fz:
        rings.append([P(fx, hw * 0.55, dz), P(fx - 0.05, hw, dz), P(fx - 0.3, hw, dz), P(fx - 0.3, -hw, dz),
                      P(fx - 0.05, -hw, dz), P(fx, -hw * 0.55, dz)])
    B.loft(rings, bone, wb, tint=1.0)
    # brow ridge and cheekbones (the arch goes back to the ear)
    B.tube([P(0.36, 0.42, 0.0), P(0.5, 0.25, 0.04), P(0.53, 0, 0.02), P(0.5, -0.25, 0.04), P(0.36, -0.42, 0.0)],
           [0.04 * k, 0.065 * k, 0.055 * k, 0.065 * k, 0.04 * k], bone, wb, seg=4, tint=1.02)
    for s in (1, -1):
        B.tube([P(0.47, 0.2 * s, -0.26), P(0.42, 0.37 * s, -0.24), P(0.2, 0.45 * s, -0.2), P(-0.02, 0.44 * s, -0.16)],
               [0.07 * k, 0.075 * k, 0.05 * k, 0.04 * k], bone, wb, seg=4, tint=0.98)
        # the socket: a dark hollow, with a pin of light deep in it
        B.sphere(P(0.455, 0.2 * s, -0.1), (0.07 * k, 0.125 * k, 0.115 * k), 'socket', wb, seg=(5, 3))
        if glow:
            B.sphere(P(0.5, 0.2 * s, -0.11), (0.035 * k, 0.05 * k, 0.05 * k), 'glow_socket', wb, seg=(4, 2))
    # the nose hole
    B.loft([[P(0.475, 0, -0.2)], [P(0.485, 0.075, -0.32), P(0.5, 0, -0.3), P(0.485, -0.075, -0.32)],
            [P(0.47, 0, -0.35)]], 'socket', wb)
    # upper teeth: a horseshoe
    arc = [(0.26, 0.3), (0.4, 0.21), (0.49, 0.0), (0.4, -0.21), (0.26, -0.3)]
    B.tube([P(x, y, -0.5) for x, y in arc], [(0.035 * k, 0.065 * k)] * 5, 'tooth', wb, seg=4, up=(0, 0, 1), jit=0)
    # the mandible: hinge at the ear, a tall ramus, the body round to the chin
    if jaw_open:
        B.push_m(about(SKH['jaw'], eul((0, jaw_open, 0))))
    for s in (1, -1):
        B.tube([P(-0.02, 0.4 * s, -0.24), P(0.0, 0.4 * s, -0.5), P(0.08, 0.37 * s, -0.66), P(0.3, 0.27 * s, -0.7),
                P(0.44, 0.1 * s, -0.71), P(0.47, 0, -0.72)],
               [(0.045 * k, 0.07 * k), (0.045 * k, 0.085 * k), (0.05 * k, 0.09 * k), (0.05 * k, 0.07 * k),
                (0.055 * k, 0.075 * k), (0.06 * k, 0.085 * k)], bone, wj, seg=4, up=(0, s, 0), tint=0.97)
    arc2 = [(0.22, 0.27), (0.37, 0.19), (0.455, 0.0), (0.37, -0.19), (0.22, -0.27)]
    B.tube([P(x, y, -0.6) for x, y in arc2], [(0.03 * k, 0.06 * k)] * 5, 'tooth', wj, seg=4, up=(0, 0, 1), jit=0)
    if jaw_open:
        B.pop()


def spine(B, bone=BONE, lumbar=True, w='chest', wn='chest'):
    B = Fat(B, 1.2)
    # thoracic and lumbar: one column with the vertebrae as swellings
    pts = [(-0.36, 3.32), (-0.26, 3.48), (-0.21, 3.66), (-0.24, 3.84), (-0.31, 4.02), (-0.38, 4.2), (-0.43, 4.38),
           (-0.45, 4.56), (-0.44, 4.74), (-0.4, 4.9), (-0.34, 5.04)]
    if not lumbar:
        pts = pts[4:]
    rad = []
    for i, (x, z) in enumerate(pts):
        big = 0.135 if z < 3.95 else 0.105
        rad.append(big if i % 2 == 0 else big * 0.72)
    B.tube([(x, 0, z) for x, z in pts], rad, bone, w, seg=4, tint=0.95)
    # the neck
    B.tube([(-0.34, 0, 5.04), (-0.27, 0, 5.14), (-0.2, 0, 5.24), (-0.15, 0, 5.34), (-0.12, 0, 5.46)],
           [0.095, 0.07, 0.09, 0.068, 0.085], bone, wn, seg=4, tint=0.95)


RIBS = [  # z at the spine, half width, depth to the front, how far it drops, where it ends (degrees round from the back)
    (4.9, 0.50, 0.40, 0.14, 158), (4.72, 0.66, 0.50, 0.2, 160), (4.54, 0.76, 0.56, 0.25, 160),
    (4.36, 0.80, 0.58, 0.29, 158), (4.18, 0.78, 0.55, 0.3, 140), (4.02, 0.70, 0.46, 0.26, 112),
]
STERNUM = [(0.42, 4.9), (0.52, 4.6), (0.57, 4.3)]


def sternum_x(z):
    a, b, c = STERNUM
    if z > b[1]:
        return mixf(b[0], a[0], (z - b[1]) / (a[1] - b[1]))
    return mixf(c[0], b[0], clamp((z - c[1]) / (b[1] - c[1])))


def ribcage(B, bone=BONE, w='chest', n=6, first=0):
    for i, (zb, hw, df, drop, end) in enumerate(RIBS[first:first + n]):
        i += first
        for s in (1, -1):
            pts = []
            steps = 4
            for j in range(steps + 1):
                a = math.radians(14 + (end - 14) * j / steps)
                cx = -math.cos(a)
                x = -0.02 + cx * (0.42 if cx < 0 else df)
                y = math.sin(a) * hw * s
                z = zb - drop * (j / steps) ** 1.3
                pts.append(V((x, y, z)))
            if end > 150:    # the cartilage, in to the breastbone
                z = pts[-1].z + 0.03
                pts.append(V((sternum_x(z) - 0.03, 0.07 * s, z)))
            B.tube(pts, [(0.1, 0.075)] * (len(pts) - 1) + [(0.07, 0.05)], bone, w, seg=3, up=(0, 0, 1),
                   tint=0.98 if i % 2 else 1.02)
    if n >= 5:
        # the dark inside the cage: the ribs read as bars on a mass, not as wire
        B.sphere((0.03, 0, 4.48), (0.4, 0.62, 0.5), 'shade', w, seg=(6, 4))
    if first == 0:
        B.tube([(x, 0, z) for x, z in STERNUM], [(0.13, 0.05), (0.1, 0.045), (0.06, 0.035)], bone, w, seg=4,
               up=(0, 1, 0))


def shoulders(B, bone=BONE, w='chest', blades=True):
    B = Fat(B)
    for s in (1, -1):
        B.tube([(0.4, 0.1 * s, 4.93), (0.33, 0.5 * s, 4.98), (0.12, 0.85 * s, 5.04), (-0.08, 1.04 * s, 5.1)],
               [0.07, 0.055, 0.055, 0.075], bone, w, seg=4)
        if blades:
            B.plate([(-0.12, 1.04 * s, 5.08), (-0.47, 0.5 * s, 5.0), (-0.52, 0.46 * s, 4.48), (-0.36, 0.84 * s, 4.74),
                     (-0.16, 0.98 * s, 4.86)][::s], 0.05, bone, w, tint=0.9)


def pelvis(B, bone=BONE, w='hips'):
    B = Fat(B, 1.2)
    # the sacrum
    B.tube([(-0.3, 0, 3.66), (-0.4, 0, 3.42), (-0.4, 0, 3.2), (-0.3, 0, 3.04)], [(0.1, 0.2), (0.1, 0.22), (0.07, 0.14), (0.03, 0.05)],
           bone, w, seg=4, up=(1, 0, 0), tint=0.95)
    for s in (1, -1):
        crest = [(-0.42, 0.2), (-0.3, 0.5), (-0.06, 0.7), (0.2, 0.7), (0.36, 0.6)]
        cz = [3.68, 3.84, 3.86, 3.76, 3.58]
        low = [(-0.34, 0.24), (-0.2, 0.42), (-0.04, 0.5), (0.08, 0.5), (0.16, 0.46)]
        lz = [3.38, 3.3, 3.26, 3.26, 3.3]
        grid = [[V((x, y * s, z)) for (x, y), z in zip(crest, cz)], [V((x, y * s, z)) for (x, y), z in zip(low, lz)]]
        B.sheet(grid, 0.075, bone, w, tint=1.0)
        # the ring under the hip socket: pubis forward to the middle, ischium down and back
        B.tube([(0.1, 0.46 * s, 3.3), (0.3, 0.26 * s, 3.12), (0.38, 0.04 * s, 3.02), (0.3, 0.1 * s, 2.9), (0.0, 0.3 * s, 2.8),
                (-0.2, 0.36 * s, 2.92), (-0.24, 0.42 * s, 3.2)], [0.075, 0.06, 0.07, 0.055, 0.075, 0.08, 0.07], bone, w,
               seg=3, tint=0.96)


def arm(B, s, bone=BONE, hand='open', grip=None, humerus=True, forearm=True):
    """hand: 'open' (hanging, a little curled), 'fist' (curled round a grip: grip = a 4x4 frame whose Z is the
    handle), None (hidden in a sleeve)."""
    A, Hn, _ = side(s)
    B = Fat(B)
    sh, el, wr = V((0, 1.06 * s, 4.98)), V((0, 1.2 * s, 3.9)), V((WRIST.x, WRIST.y * s, WRIST.z))
    if humerus:
        B.sphere(sh + V((0, -0.05 * s, 0.0)), 0.15, bone, A, seg=(5, 3), tint=1.02)
        B.long_bone(sh + V((0, 0.02 * s, -0.08)), el + V((0, 0, 0.04)), 0.07, 0.11, 0.125, bone, A, seg=4, flat1=0.7)
    if forearm:
        B.long_bone(el + V((0.07, 0, 0.0)), wr + V((0.07, 0, 0)), 0.045, 0.07, 0.075, bone, Hn, seg=3, lite=True)     # radius
        B.long_bone(el + V((-0.06, 0, 0.1)), wr + V((-0.07, 0, 0)), 0.042, 0.085, 0.05, bone, Hn, seg=3, lite=True)   # ulna
    if hand == 'open':
        open_hand(B.B, s, wr, Hn, bone, k=1.3)
    elif hand == 'fist' and grip is not None:
        fist(B.B, s, grip, wr, bone, k=1.25)


def open_hand(B, s, wr, Hn, bone=BONE, k=1.0):
    """A hanging hand, a little curled: wrist block, the palm's fan, four fingers and the thumb (forward)."""
    y = wr.y
    B.box((wr.x, y, wr.z - 0.09 * k), (0.26 * k, 0.11 * k, 0.14 * k), bone, Hn, tint=0.96)
    B.box((wr.x + 0.01, y, wr.z - 0.3 * k), (0.3 * k, 0.07 * k, 0.3 * k), bone, Hn, taper=(0.8, 1), tint=1.0)
    for i, fx in enumerate((-0.11, -0.035, 0.04, 0.115)):
        ln = (0.3, 0.36, 0.38, 0.33)[i] * k
        fx *= k
        k0 = V((wr.x + fx, y, wr.z - 0.45 * k))
        B.tube([k0, k0 + V((fx * 0.15, -0.03 * s * k, -ln * 0.5)), k0 + V((fx * 0.2, -0.12 * s * k, -ln * 0.92))],
               [0.04 * k, 0.036 * k, 0.022 * k], bone, Hn, seg=3)
    t0 = V((wr.x + 0.14 * k, y, wr.z - 0.16 * k))
    B.tube([t0, t0 + V((0.12 * k, -0.02 * s * k, -0.16 * k)), t0 + V((0.16 * k, -0.06 * s * k, -0.34 * k))], [0.045 * k, 0.04 * k, 0.022 * k], bone, Hn,
           seg=3)


def fist(B, s, grip, wr, bone=BONE, k=1.0):
    """Finger bones hooked round a handle. grip: frame whose origin is the middle of the hand on the handle and
    whose Z runs along it."""
    Hn = side(s)[1]
    if k != 1.0:
        grip = grip @ Matrix.Scale(k, 4)
    g0 = grip @ V((0, 0, 0))
    # which way round: the fingers start on the side of the handle the wrist is on
    wl = grip.inverted() @ wr
    a0 = math.atan2(wl.y, wl.x)
    B.loft([[wr + V((0.1, 0, 0)), wr + V((0, 0.05, 0)), wr + V((-0.1, 0, 0)), wr + V((0, -0.05, 0))],
            [grip @ V((math.cos(a0) * 0.1, math.sin(a0) * 0.1, z)) for z in (0.14, 0.05, -0.14, -0.05)][::1]], bone, Hn,
           tint=0.97)
    for i in range(4):
        z = -0.135 + i * 0.09
        pts = []
        for j in range(5):
            a = a0 + s * math.radians(20 + j * 62)
            r = 0.105 if j < 4 else 0.09
            pts.append(grip @ V((math.cos(a) * r, math.sin(a) * r, z)))
        B.tube(pts, [0.04 * k, 0.038 * k, 0.035 * k, 0.03 * k, 0.02 * k], bone, Hn, seg=3)
    pts = []
    for j in range(4):
        a = a0 - s * math.radians(10 + j * 60)
        pts.append(grip @ V((math.cos(a) * 0.11, math.sin(a) * 0.11, 0.2 - j * 0.02)))
    B.tube(pts, [0.045 * k, 0.04 * k, 0.034 * k, 0.02 * k], bone, Hn, seg=3)


def leg(B, s, bone=BONE, femur=True, shin=True, foot=True):
    Lg = side(s)[2]
    B = Fat(B)
    hp, kn, an = V((0, 0.5 * s, 3.2)), V((0.05, 0.46 * s, 1.76)), V((0, 0.46 * s, 0.34))
    if femur:
        B.sphere(hp + V((0, -0.06 * s, 0.03)), 0.15, bone, Lg, seg=(5, 3), tint=1.02)
        B.tube([hp + V((0, -0.02 * s, 0.03)), hp + V((-0.02, 0.17 * s, -0.04))], [0.085, 0.1], bone, Lg, seg=4)
        B.long_bone(hp + V((-0.02, 0.18 * s, 0.06)), kn + V((0, 0, 0.02)), 0.085, 0.12, 0.165, bone, Lg, seg=4, flat1=0.8,
                    bow=(0.07, 0, 0))
        B.sphere(kn + V((0.16, 0, 0.02)), (0.07, 0.1, 0.11), bone, Lg, seg=(5, 3), tint=1.03)
    if shin:
        B.long_bone(kn + V((0, 0, -0.1)), an, 0.075, 0.16, 0.1, bone, Lg, seg=4, flat0=0.8)
        B.long_bone(kn + V((-0.08, 0.15 * s, -0.16)), an + V((-0.05, 0.11 * s, -0.02)), 0.035, 0.05, 0.055, bone, Lg, seg=3, lite=True)
    if foot:
        y = an.y
        # heel, the arch of the instep, the toes
        B.tube([(-0.3, y, 0.1), (-0.2, y, 0.17), (0.0, y, 0.24), (0.14, y, 0.22)], [(0.08, 0.09), (0.11, 0.12), (0.1, 0.13), (0.08, 0.13)],
               bone, Lg, seg=5, up=(0, 0, 1), tint=0.96)
        for i, dy in enumerate((-0.1, 0.0, 0.1)):
            x1 = 0.8 - 0.07 * i
            B.tube([(0.1, y + dy * 0.7 * s, 0.2), (0.5, y + dy * 1.05 * s, 0.1), (x1, y + dy * 1.2 * s, 0.045)], [0.065, 0.06, 0.04], bone, Lg,
                   seg=3)


def human(B, ribs=6, pelvis_=True, legs=True, feet=True, hands=('open', 'open'), grips=(None, None), glow=True,
          lumbar=True, blades=True, humerus=True):
    """The whole skeleton. hands / grips: (left, right)."""
    skull(B, glow=glow)
    spine(B, lumbar=lumbar)
    if ribs:
        ribcage(B, n=ribs)
    shoulders(B, blades=blades)
    if pelvis_:
        pelvis(B)
    for i, s in enumerate((1, -1)):
        arm(B, s, hand=hands[i], grip=grips[i], humerus=humerus)
        if legs or feet:
            leg(B, s, femur=legs, shin=legs, foot=feet)


# ------------------------------------------------------------------------------------------------ human clips
# blender/adds.py skel_clips re-fitted to the taller rig: the same clip names, lengths, loops and hit frames; the
# loops and the attacks are the toon keys (rotations carry over; offsets scaled with the height), the rise comes from
# deeper, and the crumble's pile is laid out again for the longer bones.

K_H = H_SKEL / 5.45      # this rig against the toon one


def _scale_offsets(keys, k=K_H):
    out = []
    for f, pose in keys:
        q = {}
        for name, v in pose.items():
            if name.endswith('@'):
                q[name] = tuple(x * k for x in v)
            elif name.endswith('!'):
                q[name] = v
            else:
                q[name] = v
        out.append((f, q))
    return out


def human_base(kind):
    """The idle stance every key is added to (the toon script's, per fighting style)."""
    style = TOON.SKEL_STYLE[kind]
    base = {'chest': (0, 6, 0), 'head': (0, -5, 0), 'arm_L': (8, -6, 0), 'arm_R': (-8, -6, 0),
            'hand_L': (0, -25, 0), 'hand_R': (0, -25, 0)}
    if style == 'bash':
        base.update({'arm_L': (18, -28, 0), 'hand_L': (0, -50, 0)})
    if style == 'slash':
        base.update({'arm_R': (-12, -10, 0), 'hand_R': (0, -45, 0)})
    if style == 'staff':
        base.update({'arm_R': (-10, -20, 0), 'hand_R': (0, -40, 0)})
    if style == 'bless':
        base.update({'arm_L': (10, -25, 0), 'hand_L': (0, -60, 0)})
    if style == 'stab':
        base.update({'arm_R': (-12, -20, 0), 'hand_R': (0, -50, 0)})
    return base


def human_clips(arm, kind):
    T = TOON
    PI2 = math.pi * 2
    style = T.SKEL_STYLE[kind]
    base = human_base(kind)
    armed_R = style in ('slash', 'staff', 'stab')
    armed_L = style in ('bash', 'bless')
    acts = []
    mk = lambda name, keys: acts.append(T.make_clip(arm, name, _scale_offsets(keys), base))

    def idle(f):
        s, s2 = math.sin(PI2 * f / 48), math.sin(PI2 * f / 24)
        jaw = 18 * max(0.0, math.sin(PI2 * (f - 18) / 8)) if 18 <= f <= 34 else 0.0
        return {'chest': (2 * s, 1.5 * s2, 3 * s), 'head': (7 * s, 2 * s2, 5 * s), 'jaw': (0, jaw, 0),
                'hips@': (0, 0, -0.05 + 0.05 * s2), 'arm_L': (3 * s, 3 * s2, 0), 'arm_R': (3 * s, -3 * s2, 0)}
    mk('idle', T.K(range(0, 49, 2), idle))

    def walk(f):
        s, c = math.sin(PI2 * f / 24), math.cos(PI2 * f / 24)
        p = {'leg_L': (0, -26 * s, 0), 'leg_R': (0, 26 * s, 0), 'hips': (5 * s, 4, -6 * s),
             'chest': (-4 * s, 6, 9 * s), 'head': (9 * s, -6, -5 * s), 'jaw': (0, 10 * abs(c), 0),
             'hips@': (0, 0, 0.14 * abs(c) - 0.1),
             'arm_L': (0, -38 + 14 * s, 0), 'hand_L': (0, -18 - 8 * c, 0),
             'arm_R': (0, -38 - 14 * s, 0), 'hand_R': (0, -18 + 8 * c, 0)}
        if armed_R:
            p['arm_R'], p['hand_R'] = (0, -8 - 8 * s, 0), (0, 4 * c, 0)
        if armed_L:
            p['arm_L'], p['hand_L'] = (0, -6 + 8 * s, 0), (0, 4 * c, 0)
        return p
    mk('walk', T.K(range(0, 25, 2), walk))

    if style == 'claw':
        atk = [(0, {}),
               (1, {'arm_L': (-10, -60, 0), 'arm_R': (10, -60, 0), 'chest': (0, -12, 0), 'jaw': (0, 34, 0),
                    'hips@': (0, 0, 0.12)}),
               (3, {'arm_L': (-18, -100, 0), 'arm_R': (18, -100, 0), 'hand_L': (0, 10, 0), 'hand_R': (0, 10, 0),
                    'chest': (0, 20, 0), 'head': (0, -14, 0), 'jaw': (0, 2, 0), 'hips@': (0.35, 0, -0.1),
                    'hips': (0, 8, 0)}),
               (6, {'arm_L': (-8, -60, 0), 'arm_R': (8, -60, 0), 'chest': (0, 10, 0), 'hips@': (0.15, 0, -0.05)}),
               (10, {})]
    elif style == 'bash':
        atk = [(0, {}),
               (1, {'arm_L': (10, 30, 0), 'chest': (0, -6, 22), 'hips@': (-0.1, 0, 0)}),
               (3, {'arm_L': (-8, -62, 0), 'hand_L': (0, 28, 0), 'chest': (0, 14, -26), 'hips': (0, 8, 0),
                    'hips@': (0.45, 0, -0.1), 'head': (0, -8, 14), 'jaw': (0, 24, 0)}),
               (6, {'arm_L': (-4, -40, 0), 'chest': (0, 8, -12), 'hips@': (0.2, 0, 0)}),
               (10, {})]
    else:
        atk = [(0, {}),
               (1, {'arm_R': (-25, -150, 0), 'hand_R': (0, -10, 0), 'chest': (0, -10, -18), 'head': (0, 4, 8),
                    'jaw': (0, 30, 0), 'hips@': (0, 0, 0.12)}),
               (3, {'arm_R': (8, -50, 0), 'hand_R': (0, 14, 0), 'chest': (0, 18, 24), 'hips': (0, 8, 0),
                    'head': (0, -10, -10), 'jaw': (0, 0, 0), 'hips@': (0.3, 0, -0.15)}),
               (6, {'arm_R': (4, -30, 0), 'chest': (0, 10, 12), 'hips@': (0.12, 0, -0.08)}),
               (10, {})]
    cast = None
    if style == 'staff':
        cast = [(0, {}),
                (1, {'arm_R': (0, 20, 0), 'chest': (0, -8, -12), 'arm_L': (0, -30, 0)}),
                (3, {'arm_R': (-4, -70, 0), 'hand_R': (0, 100, 0), 'arm_L': (-8, -80, 0), 'hand_L': (0, 20, 0),
                     'chest': (0, 12, 14), 'head': (0, -8, 0), 'jaw': (0, 28, 0), 'hips@': (0.15, 0, 0.1)}),
                (7, {'arm_R': (-4, -60, 0), 'hand_R': (0, 84, 0), 'arm_L': (-6, -60, 0), 'chest': (0, 8, 8),
                     'jaw': (0, 12, 0)}),
                (12, {})]
    if style == 'bless':
        cast = [(0, {}),
                (1, {'arm_L': (0, 10, 0), 'chest': (0, 6, 0)}),
                (3, {'arm_L': (22, -135, 0), 'hand_L': (0, 55, 0), 'arm_R': (-30, -40, 0), 'chest': (0, -10, 0),
                     'head': (0, -20, 0), 'jaw': (0, 26, 0), 'hips@': (0, 0, 0.2)}),
                (8, {'arm_L': (20, -125, 0), 'hand_L': (0, 50, 0), 'arm_R': (-24, -30, 0), 'chest': (0, -8, 0),
                     'head': (0, -16, 0), 'jaw': (0, 10, 0), 'hips@': (0, 0, 0.12)}),
                (12, {})]
    mk('attack', [(f, p) for f, p in (cast[:-1] + [(10, {})] if cast else atk) if f <= 10])
    if cast:
        mk('cast', cast)

    up = {'arm_L': (14, -165, 0), 'arm_R': (-14, -165, 0), 'hand_L': (0, 20, 0), 'hand_R': (0, 20, 0),
          'head': (0, -22, 0), 'jaw': (0, 30, 0)}
    D = -(H_SKEL + 1.1) / K_H      # (offsets are scaled back up by K_H)
    spawn = [(0, dict(up, **{'root@': (0, 0, D)})),
             (6, dict(up, **{'root@': (0, 0, D * 0.56), 'arm_L': (24, -150, 0), 'arm_R': (-24, -150, 0)})),
             (11, {'root@': (0, 0, D * 0.19), 'arm_L': (40, -70, 0), 'arm_R': (-40, -70, 0), 'chest': (0, 24, 0),
                   'head': (0, -10, 0), 'jaw': (0, 12, 0)}),
             (15, {'root@': (0, 0, 0.3), 'arm_L': (45, -10, 0), 'arm_R': (-45, -10, 0), 'chest': (0, -6, 0),
                   'leg_L': (12, 0, 0), 'leg_R': (-12, 0, 0)}),
             (18, {'root@': (0, 0, 0), 'hips@': (0, 0, -0.18), 'chest': (0, 8, 0)}),
             (20, {})]
    mk('spawn', spawn)

    # crumble: every bone goes its own way and ends lying on the ground. Written as where each bone's head ends up
    # (world) and how the bone is turned.
    def at(bone, pos, rot):
        return ((pos[0] - SKH[bone].x, pos[1] - SKH[bone].y, pos[2] - SKH[bone].z), rot)
    pile = {'hips!': at('hips', (-0.1, 0, 0.52), (0, -62, 6)),
            'leg_L!': at('leg_L', (0.15, 0.75, 0.32), (-90, 0, 112)), 'leg_R!': at('leg_R', (-0.5, -0.7, 0.32), (90, 0, -150)),
            'chest!': at('chest', (-0.6, 0.05, 0.5), (0, -86, 12)),
            'arm_L!': at('arm_L', (-1.0, 1.0, 0.18), (86, 0, 38)), 'hand_L!': at('hand_L', (0.7, 1.5, 0.12), (0, -86, -28)),
            'arm_R!': at('arm_R', (-1.3, -0.9, 0.18), (-86, 0, -30)), 'hand_R!': at('hand_R', (0.5, -1.5, 0.12), (0, -86, 24)),
            'head!': at('head', (1.7, -0.3, 0.38), (78, 0, 28)), 'jaw!': at('jaw', (2.5, 0.9, 0.52), (0, -4, 62))}
    startle = {'hips@': (0, 0, 0.32), 'jaw': (0, 36, 0), 'arm_L': (30, -30, 0), 'arm_R': (-30, -30, 0),
               'head': (0, -14, 0)}
    mid = T.mix({}, pile, 0.7)
    mid['head!'] = at('head', (0.5, -0.1, 4.4), (0, 20, 8))
    mid['jaw!'] = at('jaw', (0.95, 0.3, 3.6), (0, 30, 20))
    late = dict(pile)
    late['head!'] = at('head', (1.25, -0.22, 0.75), (50, 10, 18))
    late['jaw!'] = at('jaw', (2.2, 0.8, 0.8), (0, 4, 48))
    bounce = dict(pile)
    bounce['head!'] = at('head', (1.5, -0.26, 0.7), (66, 4, 24))
    death = [(0, {}), (3, startle), (9, mid), (13, late), (16, bounce), (20, pile)]
    acts.append(T.make_clip(arm, 'death', death, base))

    if kind == 'skel_rider':
        def run(f):
            s, c = math.sin(PI2 * f / 12), math.cos(PI2 * f / 12)
            return {'leg_L': (0, -46 * s, 0), 'leg_R': (0, 46 * s, 0), 'hips': (0, 24, -8 * s),
                    'chest': (0, 12, 12 * s), 'head': (0, -30, -4 * s), 'jaw': (0, 16 + 10 * c, 0),
                    'hips@': (0.2, 0, 0.3 * abs(c) - 0.1), 'arm_L': (10, 40 * s - 10, 0), 'hand_L': (0, -30, 0),
                    'arm_R': (-20, -120 - 10 * s, 0), 'hand_R': (0, 30, 0)}
        mk('run', T.K(range(0, 13), run))
        leap = [(0, {'hips@': (0, 0, -0.5), 'leg_L': (0, -40, 0), 'leg_R': (0, -30, 0), 'hips': (0, 30, 0),
                     'arm_R': (-20, -150, 0), 'arm_L': (10, 40, 0), 'head': (0, -30, 0)}),
                (2, {'root': (0, 30, 0), 'hips': (0, 10, 0), 'leg_L': (0, 50, 0), 'leg_R': (0, 25, 0),
                     'arm_R': (-20, -175, 0), 'hand_R': (0, 20, 0), 'arm_L': (20, -120, 0), 'head': (0, -40, 0),
                     'jaw': (0, 40, 0), 'root@': (0, 0, 0.5)}),
                (4, {'root': (0, 42, 0), 'hips': (0, 6, 0), 'leg_L': (0, 30, 0), 'leg_R': (0, 55, 0),
                     'arm_R': (-10, -165, 0), 'hand_R': (0, 30, 0), 'arm_L': (25, -100, 0), 'head': (0, -46, 0),
                     'jaw': (0, 44, 0), 'root@': (0, 0, 0.5)}),
                (6, {'root': (0, 16, 0), 'hips': (0, 22, 0), 'hips@': (0.2, 0, -0.5), 'leg_L': (0, -55, 0),
                     'leg_R': (0, -30, 0), 'arm_R': (0, -62, 0), 'hand_R': (0, 30, 0), 'arm_L': (20, -40, 0),
                     'head': (0, -20, 0), 'jaw': (0, 6, 0)})]
        mk('leap', leap)
    return acts, base


def hand_frame(s, base):
    """Where the idle (base) pose carries a point that rides on the forearm bone of side s."""
    A, Hn, _ = side(s)
    return (about(SKH['chest'], eul(base.get('chest', (0, 0, 0)))) @ about(SKH[A], eul(base.get(A, (0, 0, 0))))
            @ about(SKH[Hn], eul(base.get(Hn, (0, 0, 0)))))
