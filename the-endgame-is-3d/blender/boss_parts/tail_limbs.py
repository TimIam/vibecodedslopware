# Tail and limb options of the boss (see docs/boss-parts-tail_limbs.md and docs/boss-rig.md):
#
#   tail_1_club      a thin furred stalk ending in a bone ball with horn spikes
#   tail_2_stinger   a scorpion's tail: eight beads arching up and forward over the rump, a red sting
#   tail_3_whip      long, thin, an S-curve to a dark tip
#   tail_4_fox       a fat brush with a white tip
#   tail_5_switch    a cow's switch: a thin tail that droops to a dark shaggy tuft
#   limbs_1_hooves   a dark cloven hoof over the front of each paw
#   limbs_2_talons   three yellow bird toes with dark claws fanning from each paw (two with eight legs)
#   limbs_3_tentacles  replaces the whole leg: a purple tentacle from the hip to the ground, curling out along it
#
# The 2D game draws these from straight above; heights are invented here. Design units, +X ahead, +Z up.

import math
import random

HIDES_LEGS = {'limbs_3_tentacles'}

CHAIN = 8.4       # length of the tail bone chain from the rump (design units); past it everything rides tail3


# ------------------------------------------------------------------------------------------------ helpers

def resample(B, ctrl, n, per=6):
    """n + 1 points evenly spaced by arc length along the smooth curve through ctrl; returns (points, arc lengths)."""
    pts = B.catmull(ctrl, per)
    acc = [0.0]
    for a, b in zip(pts, pts[1:]):
        acc.append(acc[-1] + (b - a).length)
    total = acc[-1]
    out, ss, j = [], [], 0
    for i in range(n + 1):
        s = total * i / n
        while j < len(pts) - 2 and acc[j + 1] < s:
            j += 1
        k = (s - acc[j]) / max(1e-6, acc[j + 1] - acc[j])
        out.append(pts[j].lerp(pts[j + 1], min(1.0, max(0.0, k))))
        ss.append(s)
    return out, ss


def tail_weights(B, ss, sides, cap_tip):
    """Per-vertex weights of a B.sweep over points at arc lengths ss: along the bone chain, then rigid on tail3."""
    w = []
    n = len(ss)
    for i, s in enumerate(ss):
        d = B.tail_w(min(1.0, s / CHAIN))
        if cap_tip and i == n - 1:
            w.append(d)
        else:
            w += [d] * sides
    return w


def cone(B, base, d, length, r, mat, w, sides=4, shade=(1.0, 0.72), bend=None):
    """A spike: base point, direction, length, base radius."""
    d = d.normalized()
    pts = [base, base + d * length * 0.5, base + d * length]
    if bend is not None:
        pts[1] = pts[1] + bend * 0.5
        pts[2] = pts[2] + bend
    v, f, ts = B.sweep(pts, lambda t: r * (1 - t * 0.55), sides)
    B.add(v, f, mat, w, lambda i, co: B.lerp(shade[0], shade[1], ts[i]))


# ------------------------------------------------------------------------------------------------ tails

def tail_club(B):
    V = B.V
    B.mat('club', '#a8977a')
    ctrl = [(-9.4, 0, 10.6), (-13.0, 0, 12.2), (-15.6, 0, 12.1), (-17.6, 0, 11.2), (-19.0, 0, 10.5)]
    pts, ss = resample(B, ctrl, 9)
    v, f, ts = B.sweep(pts, lambda t: B.lerp(1.15, 0.78, t), 6, cap_tip=False)
    B.add(v, f, 'fur', tail_weights(B, ss, 6, False), 0.78)
    T3 = {'tail3': 1}
    C = V(-21.2, 0, 10.0)
    # a ruff of fur where the stalk meets the ball
    rng = random.Random(3)
    for k in range(5):
        a = 2 * math.pi * k / 5 + 0.3
        side = V(0, math.cos(a), math.sin(a))
        B.clump(V(-18.2, 0, 10.9) + side * 0.5, V(-1, 0, -0.25) + side * 0.9, 1.9, 1.2, B.GRAV, T3,
                shade=rng.uniform(0.62, 0.74), curl=0.2, nrm=side)
    # the ball: knobbly bone, darker below
    v, f = B.sphere(C, (3.3, 3.2, 3.0), 10, 7)
    B.add(v, f, 'club', T3, lambda i, co: B.lerp(0.72, 1.0, B.smooth01(C.z - 2.2, C.z + 1.6, co.z)))
    # spikes: six round the middle (as the 2D ring), three round the top, one behind and below
    dirs = []
    for k in range(6):
        a = math.radians(30 + 60 * k)
        dirs.append(V(-math.cos(a), math.sin(a), 0.12 if k % 2 else -0.1))
    for k in range(3):
        a = math.radians(60 + 120 * k)
        dirs.append(V(-math.cos(a) * 0.62, math.sin(a) * 0.62, 0.78))
    dirs.append(V(-0.55, 0, -0.83))
    for d in dirs:
        d = d.normalized()
        base = C + V(d.x * 3.0, d.y * 2.9, d.z * 2.7)
        cone(B, base, d, 2.3, 0.85, 'horn', T3, 4, (1.0, 0.8))


def tail_stinger(B):
    V = B.V
    B.mat('sting', '#d8473a')
    ctrl = [(-9.4, 0, 10.6), (-12.8, 0, 12.0), (-16.0, 0, 12.5), (-18.9, 0, 13.6), (-20.6, 0, 15.6),
            (-20.3, 0, 17.8), (-18.7, 0, 19.1)]
    NSEG, PER = 8, 3
    pts, ss = resample(B, ctrl, NSEG * PER)
    n = len(pts)

    def rad(t):
        i = int(round(t * (n - 1)))
        bead = (1.0, 1.0, 1.0)[i % PER] if i % PER else 0.66          # pinched between the beads
        return B.lerp(1.75, 1.2, t) * bead


    v, f, ts = B.sweep(pts, rad, 7, cap_tip=False)
    # alternate bead shades (the seam ring takes the darker of its two neighbours)
    shades = []
    for t in ts:
        i = int(round(t * (n - 1)))
        seg = min(NSEG - 1, i // PER)
        dark = seg % 2 == 1 or (i % PER == 0 and i > 0 and (seg - 1) % 2 == 1)
        sh = 0.58 if dark else 0.88
        if i % PER == 0:
            sh = 0.42                                                  # the joints read as dark rings
        shades.append(sh)
    B.add(v, f, 'fur', tail_weights(B, ss, 7, False), lambda i, co: shades[i])
    T3 = {'tail3': 1}
    end = pts[-1]
    tdir = (pts[-1] - pts[-2]).normalized()
    # close the last bead
    vv, ff = B.sphere(end - tdir * 0.2, (1.1, 1.1, 1.1), 7, 4)
    B.add(vv, ff, 'fur', T3, 0.58)
    # the sting: a red bulb and a hooked point aimed ahead and down
    bulb = end + tdir * 1.5 + V(0, 0, -0.1)
    rot = B.Matrix.Rotation(math.atan2(tdir.z, tdir.x), 3, 'Y').inverted()
    vv, ff = B.sphere(bulb, (1.75, 1.4, 1.4), 9, 6, rot)
    B.add(vv, ff, 'sting', T3, lambda i, co: B.lerp(0.78, 1.0, B.smooth01(bulb.z - 1.2, bulb.z + 1.0, co.z)))
    hook = [bulb + tdir * 1.1, bulb + tdir * 2.2 + V(0.2, 0, -0.5), bulb + tdir * 2.9 + V(0.5, 0, -1.5),
            bulb + tdir * 3.0 + V(0.9, 0, -2.7)]
    vv, ff, tt = B.sweep(B.catmull(hook, 2), lambda t: 0.8 * (1 - t) ** 0.8 + 0.05, 5)
    B.add(vv, ff, 'sting', T3, lambda i, co: B.lerp(0.95, 0.5, tt[i]))


def tail_whip(B):
    V = B.V
    ctrl = [(-9.4, 0, 10.6), (-12.8, 0, 12.1), (-16.2, -1.0, 12.5), (-19.4, 0.6, 11.4), (-22.2, 2.2, 9.8),
            (-24.6, 1.6, 8.6), (-26.4, -0.4, 8.8), (-26.9, -1.6, 10.2)]
    pts, ss = resample(B, ctrl, 22)
    v, f, ts = B.sweep(pts, lambda t: B.lerp(1.1, 0.34, t ** 0.8), 6)
    B.add(v, f, 'fur', tail_weights(B, ss, 6, True),
          lambda i, co: B.lerp(0.8, 0.3, B.smooth01(0.7, 0.84, ts[i])), spots=True)
    # the cracker: a small dark leaf of hair at the very end
    tip = pts[-1]
    d = (pts[-1] - pts[-2]).normalized()
    for k in (-1, 1):
        B.clump(tip - d * 0.4, d + V(0.0, 0.35 * k, 0.1), 1.9, 0.75, B.GRAV, {'tail3': 1}, shade=0.36, curl=0.25,
                nrm=V(0, 0, 1), root_k=1.0)


def tail_fox(B):
    V = B.V
    B.mat('tail_tip', '#f2efe2')
    rng = random.Random(11)
    ctrl = [(-9.4, 0, 10.6), (-12.4, 0, 12.0), (-15.8, 0, 12.9), (-19.6, 0, 13.3), (-23.0, 0, 13.0), (-25.8, 0, 12.2)]
    N = 16
    pts, ss = resample(B, ctrl, N)
    CUT = 10                                   # ring where the white tip starts

    def rad(u):                                # u 0..1 along the whole brush
        if u < 0.5:
            return B.lerp(1.35, 3.9, B.smooth01(0.0, 0.5, u))
        return 3.9 * (1 - B.smooth01(0.5, 1.0, u) ** 1.8) ** 0.7

    SIDES = 8
    a_pts = pts[:CUT + 1]
    v, f, ts = B.sweep(a_pts, lambda t: rad(t * CUT / N), SIDES, flat=0.92, cap_tip=False)
    wa = tail_weights(B, ss[:CUT + 1], SIDES, False)
    B.add(v, f, 'fur', wa, lambda i, co: B.lerp(0.72, 0.9, ts[i]) * B.lerp(0.8, 1.0, B.smooth01(10.5, 14.5, co.z)))
    b_pts = pts[CUT:]
    v, f, ts2 = B.sweep(b_pts, lambda t: rad((CUT + t * (N - CUT)) / N), SIDES, flat=0.92)
    B.add(v, f, 'tail_tip', {'tail3': 1}, lambda i, co: B.lerp(0.84, 1.0, B.smooth01(10.5, 14.0, co.z)))
    # ragged locks lying back along it, so the outline is a brush and not a balloon
    for ring_i, count, length, width in ((3, 5, 4.2, 2.5), (5, 6, 4.4, 2.7), (8, 6, 3.6, 2.7)):
        p = pts[ring_i]
        d = (pts[ring_i + 1] - pts[ring_i - 1]).normalized()
        s, nn, _ = B.frame_from(d)
        r = rad(ring_i / N)
        w = B.tail_w(min(1.0, ss[ring_i] / CHAIN))
        for k in range(count):
            a = 2 * math.pi * (k + 0.5 * (ring_i % 2)) / count + rng.uniform(-0.15, 0.15)
            out = s * math.cos(a) + nn * math.sin(a) * 0.92
            B.clump(p + out * (r * 0.72), d + out * 0.42, length * rng.uniform(0.85, 1.1), width, B.GRAV, w,
                    shade=rng.uniform(0.7, 0.86), curl=0.12, nrm=out, thick=0.55)
    # white locks round the tip: their roots overlap the coat, so the colour edge is ragged
    p = pts[CUT]
    d = (pts[CUT + 1] - pts[CUT - 1]).normalized()
    s, nn, _ = B.frame_from(d)
    r = rad(CUT / N)
    for k in range(6):
        a = 2 * math.pi * k / 6 + 0.2
        out = s * math.cos(a) + nn * math.sin(a) * 0.92
        B.clump(p - d * 0.2 + out * (r * 0.8), d + out * 0.18, 4.6, 2.6, B.GRAV, {'tail3': 1}, shade=1.0, curl=0.1,
                nrm=out, thick=0.55, mat_name='tail_tip')
    B.clump(pts[-3], d, 3.4, 2.2, B.GRAV, {'tail3': 1}, shade=1.0, curl=0.15, mat_name='tail_tip')


def tail_switch(B):
    V = B.V
    rng = random.Random(5)
    ctrl = [(-9.4, 0, 10.6), (-12.6, 0, 12.0), (-15.6, 0, 12.0), (-18.2, 0, 10.6), (-20.2, 0, 8.6), (-21.2, 0, 6.9)]
    pts, ss = resample(B, ctrl, 14)
    v, f, ts = B.sweep(pts, lambda t: B.lerp(0.95, 0.55, t), 6, cap_tip=False)
    B.add(v, f, 'fur', tail_weights(B, ss, 6, False), 0.8)
    T3 = {'tail3': 1}
    end = pts[-1]
    d = (pts[-1] - pts[-2]).normalized()
    # the tuft, in the patch colour (2D: the spot ramp): a core and shaggy locks hanging from the end
    c = end + d * 1.5
    v, f = B.sphere(c, (1.7, 1.7, 2.4), 7, 5)
    B.add(v, f, 'fur_spot', T3, 0.22)
    s, nn, _ = B.frame_from(d)
    for k in range(8):
        a = 2 * math.pi * k / 8
        out = s * math.cos(a) + nn * math.sin(a)
        B.clump(end - d * 0.5 + out * 0.3, d + out * (0.5 if k % 2 else 0.8), rng.uniform(4.0, 5.2), 2.0, B.GRAV, T3,
                shade=rng.uniform(0.18, 0.3), curl=0.3, nrm=out, mat_name='fur_spot')
    B.clump(end, d, 5.6, 2.0, B.GRAV, T3, shade=0.3, curl=0.1, mat_name='fur_spot')


# ------------------------------------------------------------------------------------------------ limbs

def hooves(B, paw):
    """A cloven hoof: two dark horn toes capping the front of the paw, flat on the ground, with a pale rim on top."""
    V, s = B.V, paw.s
    B.mat('hoof', '#2a2420', 0.6)
    c = paw.c
    for k in (-1, 1):
        cc = V(c.x + 1.05 * s, c.y + k * 0.98 * s, 0.9 * s)
        v, f = B.sphere(cc, (1.95 * s, 1.08 * s, 1.45 * s), (8, 7, 6)[paw.legs], (6, 5, 5)[paw.legs])
        out = []
        for p in v:
            p = V(*p)
            # flat sole; the toe leans forward and is taller at the back (a wedge), split down the middle
            p.z = max(0.02, p.z)
            p.x += 0.28 * s * (1 - p.z / (2.3 * s))
            out.append(p)
        B.add(out, f, 'hoof', {paw.bone: 1},
              lambda i, co: B.lerp(1.0, 2.1, B.smooth01(1.2 * s, 2.2 * s, co.z)))      # worn pale top edge


def talons(B, paw):
    """Bird toes: yellow scaly toes fanning forward and outward from the paw, each ending in a dark hooked claw."""
    V, s = B.V, paw.s
    B.mat('talon', '#e8c86a', 0.7)
    out = paw.side
    angles = (-14, 30, 74) if paw.legs < 2 else (-4, 62)
    base0 = V(paw.c.x + 0.7 * s, paw.c.y + out * 0.35 * s, 0.0)
    for a in angles:
        a = math.radians(a)
        d = V(math.cos(a), math.sin(a) * out, 0)
        L = (4.3 if paw.legs < 2 else 4.7) * s
        b = base0 + d * 0.6 * s
        ctrl = [b + V(0, 0, 0.95 * s), b + d * L * 0.3 + V(0, 0, 1.15 * s), b + d * L * 0.58 + V(0, 0, 0.62 * s),
                b + d * L * 0.8 + V(0, 0, 0.78 * s), b + d * L * 0.95 + V(0, 0, 0.5 * s), b + d * L + V(0, 0, 0.03)]
        v, f, ts = B.sweep(ctrl, lambda t: (0.74 - 0.3 * t) * s * (1.0 if t < 0.7 else 0.82), 5)
        B.add(v, f, 'talon', {paw.bone: 1},
              lambda i, co, ts=ts: B.lerp(1.0, 0.42, B.smooth01(0.7, 0.82, ts[i])) * B.lerp(0.8, 1.0, B.smooth01(0.2 * s, 0.9 * s, co.z)))


TENT = (0x93 / 255.0, 0x61 / 255.0, 0x9f / 255.0)
TENT_SPOT = (0x4e / 0x93, 0x2c / 0x61, 0x5a / 0x9f)


def tentacles(B, paw):
    """The whole leg as a tentacle: buried in the body at the hip, bowing out through the knee, down to the ground at
    the ankle, then running out along the ground and curling up at the tip. Rides up -> low -> paw."""
    V, s = B.V, paw.s
    B.mat('tentacle', '#93619f', 0.55)
    side = paw.side
    hip, knee, ankle = paw.hip, paw.knee, paw.ankle
    par, up, low, bone = paw.parent, paw.up, paw.low, paw.bone
    out = V(0, side, 0)
    fore = {'F': 0.62, 'B': -0.62, 'M': 0.0, 'N': 0.3, 'O': -0.3}[paw.pair]
    g = V(fore, side * 0.8, 0).normalized()                  # the way it runs along the ground
    curl = V(g.y * side, -g.x * side, 0) * (1 if fore >= 0 else -1)   # which way the tip curls (ahead / behind)
    rng = random.Random(sum(ord(ch) for ch in paw.L) * 17 + paw.legs)
    top = hip + (hip - knee).normalized() * 1.7
    gz = 0.8 * s
    A_ = V(ankle.x, ankle.y, 0)
    bow = 1.0 if paw.pair in 'FB' else 0.25
    A_ = A_ + out * 1.3 * bow                                 # the F and B feet stand a little wider than paws do
    knee = knee.lerp(hip.lerp(V(ankle.x, ankle.y, 0.8), 0.5), 0.45)      # a soft bend, not a knee
    ctrl = [
        (top, {par: 0.6, up: 0.4}, 2.0),
        (hip, {par: 0.15, up: 0.85}, 2.4),
        (hip.lerp(knee, 0.55) + out * 1.0 * bow, {up: 1}, 2.25),
        (knee + out * 2.2 * bow, {up: 0.5, low: 0.5}, 2.1),
        (knee.lerp(ankle, 0.5) + out * 2.2 * bow, {low: 1}, 1.9),
        (A_ + V(0, 0, 1.8 * s) - g * 0.5, {low: 0.55, bone: 0.45}, 1.75),
        (A_ + g * 2.0 * s + curl * 0.5 * s + V(0, 0, 1.3 * s), {bone: 1}, 1.7),
        (A_ + g * 4.2 * s + curl * 1.1 * s + V(0, 0, gz * 1.3), {bone: 1}, 1.5),
        (A_ + g * 6.3 * s - curl * 0.5 * s + V(0, 0, gz * 1.15), {bone: 1}, 1.25),
        (A_ + g * 8.3 * s - curl * 0.4 * s + V(0, 0, gz * 1.0), {bone: 1}, 1.0),
        (A_ + g * 9.9 * s + curl * 1.3 * s + V(0, 0, gz * 1.3), {bone: 1}, 0.8),
        (A_ + g * 10.1 * s + curl * 3.2 * s + V(0, 0, gz * 2.6), {bone: 1}, 0.6),
        (A_ + g * 8.8 * s + curl * 4.1 * s + V(0, 0, gz * 3.8), {bone: 1}, 0.42),
        (A_ + g * 7.7 * s + curl * 3.3 * s + V(0, 0, gz * 3.9), {bone: 1}, 0.28),
    ]
    sides = (8, 7, 5)[paw.legs]
    pts = [c[0] for c in ctrl]
    n = len(pts)
    v, f, ts = B.sweep(pts, lambda t: ctrl[int(round(t * (n - 1)))][2] * s, sides)
    dark = set()
    for _ in range(5 if paw.legs < 2 else 3):
        i, k = rng.randrange(2, n - 3), rng.randrange(sides)
        dark |= {(i, k), (i, (k + 1) % sides), (i + 1, k), (i + 1, (k + 1) % sides)}
    ws, cols = [], []
    for vi, t in enumerate(ts):
        i = int(round(t * (n - 1)))
        ws.append(ctrl[i][1])
        k = vi % sides
        if i < n - 1 and (i, k) in dark:
            cols.append(TENT_SPOT)
        elif i < n - 1 and math.sin(2 * math.pi * k / sides) < -0.4:
            cols.append((0.84, 0.78, 0.86))                    # the shaded underside (2D #7a4a8a)
        else:
            cols.append((1.0, 1.0, 1.0))
    B.add(v, f, 'tentacle', ws, lambda i, co: cols[i])


PARTS = {
    'tail_1_club': tail_club,
    'tail_2_stinger': tail_stinger,
    'tail_3_whip': tail_whip,
    'tail_4_fox': tail_fox,
    'tail_5_switch': tail_switch,
    'limbs_1_hooves': hooves,
    'limbs_2_talons': talons,
    'limbs_3_tentacles': tentacles,
}
