#!/usr/bin/env python3
# Claude Fable 5 -- "The Lincoln Test" entry generator.
# Writes bust.sculta: a marble portrait bust of Abraham Lincoln.
#
# Method: the head/neck/chest is one watertight loft of horizontal contours.
# Each contour is a superellipse-ish oval (half-width a, front depth f, back
# depth b, all keyframed over height) plus a field of anatomical features --
# Gaussian bumps and grooves in (azimuth, height) space. Face looks toward -Y.

import math

# ---------------------------------------------------------------- utilities
def smoothstep(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)

def keyf(keys, z):
    """Catmull-Rom interpolation through sorted (z, value) keys."""
    if z <= keys[0][0]:
        return keys[0][1]
    if z >= keys[-1][0]:
        return keys[-1][1]
    for i in range(len(keys) - 1):
        z0, y0 = keys[i]
        z1, y1 = keys[i + 1]
        if z0 <= z <= z1:
            h = z1 - z0
            zm, ym = keys[i - 1] if i > 0 else (z0 - h, y0 - (y1 - y0))
            zp, yp = keys[i + 2] if i + 2 < len(keys) else (z1 + h, y1 + (y1 - y0))
            m0 = (y1 - ym) / (z1 - zm) * h
            m1 = (yp - y0) / (zp - z0) * h
            t = (z - z0) / h
            t2, t3 = t * t, t * t * t
            return ((2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0
                    + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * m1)
    return keys[-1][1]

def wrapdeg(d):
    while d > 180.0:
        d -= 360.0
    while d < -180.0:
        d += 360.0
    return d

# ---------------------------------------------------------------- landmarks
ZC = 0.305          # chin height (absolute z, metres)
H  = 0.230          # chin -> crown
VSCALE = 150.0      # one v unit expressed in "degrees" for isotropic gaussians

def v_of(z):        # face coordinate: 0 chin, 1 crown
    return (z - ZC) / H

# ------------------------------------------------- base oval keyframes (abs z)
# a: half width (x);  f: front depth (-y);  b: back depth (+y)
ZCROWN = ZC + H
A_KEYS = [
    (0.000, 0.127), (0.070, 0.129), (0.115, 0.125), (0.150, 0.114),
    (0.180, 0.094), (0.205, 0.069), (0.232, 0.0535), (0.262, 0.0500), (0.290, 0.051),
    (ZC + 0.00 * H, 0.0585),   # chin
    (ZC + 0.10 * H, 0.0620),
    (ZC + 0.26 * H, 0.0665),
    (ZC + 0.45 * H, 0.0775),
    (ZC + 0.60 * H, 0.0810),
    (ZC + 0.72 * H, 0.0830),
    (ZC + 0.82 * H, 0.0775),
    (ZC + 0.90 * H, 0.0640),
    (ZC + 0.955 * H, 0.0440),
    (ZC + 0.985 * H, 0.0220),
    (ZCROWN,        0.0035),
]
F_KEYS = [
    (0.000, 0.0770), (0.060, 0.0780), (0.110, 0.0730), (0.160, 0.0630),
    (0.205, 0.0520), (0.240, 0.0465), (0.268, 0.0475),
    (ZC - 0.07 * H, 0.060),
    (ZC + 0.00 * H, 0.0905),   # chin forward
    (ZC + 0.10 * H, 0.0875),
    (ZC + 0.20 * H, 0.0805),
    (ZC + 0.35 * H, 0.0790),
    (ZC + 0.52 * H, 0.0805),
    (ZC + 0.62 * H, 0.0830),   # brow
    (ZC + 0.68 * H, 0.0795),
    (ZC + 0.76 * H, 0.0730),
    (ZC + 0.86 * H, 0.0595),
    (ZC + 0.94 * H, 0.0425),
    (ZC + 0.985 * H, 0.0190),
    (ZCROWN,        0.0033),
]
B_KEYS = [
    (0.000, 0.0880), (0.060, 0.0890), (0.110, 0.0830), (0.160, 0.0720),
    (0.205, 0.0620), (0.240, 0.060), (0.268, 0.0605),
    (ZC + 0.00 * H, 0.068),
    (ZC + 0.20 * H, 0.085),
    (ZC + 0.45 * H, 0.098),
    (ZC + 0.62 * H, 0.1020),
    (ZC + 0.74 * H, 0.0940),
    (ZC + 0.84 * H, 0.0800),
    (ZC + 0.92 * H, 0.0615),
    (ZC + 0.96 * H, 0.0420),
    (ZC + 0.985 * H, 0.0210),
    (ZCROWN,        0.0035),
]
# superellipse exponent for the front half (higher = flatter face plane)
NFRONT_KEYS = [
    (0.000, 2.0), (0.250, 2.0),
    (ZC + 0.05 * H, 2.15), (ZC + 0.30 * H, 2.25),
    (ZC + 0.62 * H, 2.3), (ZC + 0.85 * H, 2.1), (ZCROWN, 2.0),
]

def base_radius(theta_deg, z):
    """Oval radius before features. theta 0 = front (-Y), +90 = his left (+X)."""
    a = keyf(A_KEYS, z)
    f = keyf(F_KEYS, z)
    b = keyf(B_KEYS, z)
    th = math.radians(theta_deg)
    s, c = math.sin(th), math.cos(th)          # x ~ s, -y ~ c
    if c >= 0.0:                               # front half
        n = keyf(NFRONT_KEYS, z)
        d = (abs(s) / a) ** n + (abs(c) / f) ** n
        return d ** (-1.0 / n)
    else:                                      # back half
        d = (s / a) ** 2 + (c / b) ** 2
        return d ** -0.5

# ---------------------------------------------------------------- features
# Each: (amp_m, theta0_deg, sig_theta_deg, v0, sig_v, phi_deg or 0)
# applied at +theta0 and, if mirror, at -theta0 (phi flips too).
FEATURES = []

def F(amp, th0, sth, v0, sv, phi=0.0, mirror=True, side=0):
    """side: 0 both, +1 only his left (+theta), -1 only his right."""
    FEATURES.append((amp, th0, sth, v0, sv, phi, mirror, side))

# --- nose: long, broad ridge rising from a notched root, drooping tip
F(-0.0030, 0.0, 7.0, 0.590, 0.028, mirror=False)  # nose root notch
F(0.0150, 0.0, 7.0, 0.465, 0.065, mirror=False)   # upper bridge
F(0.0195, 0.0, 7.0, 0.375, 0.055, mirror=False)   # mid ridge
F(0.0225, 0.0, 7.5, 0.305, 0.042, mirror=False)   # tip, slightly drooped
F(0.0120, 11.0, 5.5, 0.272, 0.027)                # nostril wings
F(-0.0020, 7.0, 3.0, 0.254, 0.014)                # nostril shadow
F(-0.0013, 0.0, 6.0, 0.243, 0.011, mirror=False)  # under-nose plane

# --- brow: heavy straight ridges over deep-set eyes
F(0.0128, 16.0, 10.5, 0.608, 0.030)               # brow ridges
F(0.0050, 0.0, 9.0, 0.590, 0.040, mirror=False)   # glabella
F(-0.0030, 0.0, 6.0, 0.652, 0.026, mirror=False)  # frown crease above glabella

# --- eyes: deep sockets under the brow, lids inside
F(-0.0060, 22.0, 10.0, 0.535, 0.036)              # orbital hollow
F(0.0098, 22.5, 6.5, 0.512, 0.028)                # eye mass under the hood
F(0.0046, 22.0, 6.0, 0.542, 0.015)                # upper lid fold ridge
F(-0.0022, 22.5, 6.0, 0.506, 0.011)               # lash-line shadow
F(0.0032, 21.5, 5.0, 0.488, 0.013)                # lower lid shelf
F(-0.0028, 10.5, 3.5, 0.522, 0.018)               # inner corner notch


F(-0.0034, 29.0, 6.5, 0.468, 0.026)               # under-eye crease

# --- cheeks: high bones, gaunt hollows beneath
F(0.0098, 38.0, 13.0, 0.445, 0.055)               # zygomatic
F(-0.0068, 33.0, 14.0, 0.285, 0.058)              # hollow cheek
F(-0.0050, 60.0, 11.0, 0.640, 0.050)              # temple hollow

# --- nasolabial furrows (rotated grooves)
F(-0.0034, 18.0, 4.0, 0.235, 0.044, phi=22.0)

# --- mouth: shaved upper lip, full lower lip, firm chin
F(0.0034, 0.0, 14.0, 0.192, 0.022, mirror=False)  # upper lip
F(-0.0038, 0.0, 11.0, 0.150, 0.010, mirror=False) # lip parting
F(0.0066, 0.0, 12.0, 0.112, 0.023, mirror=False)  # full lower lip
F(-0.0030, 0.0, 10.0, 0.070, 0.017, mirror=False) # mentolabial groove
F(0.0100, 0.0, 11.0, 0.035, 0.045, mirror=False)  # chin boss
F(-0.0014, 15.0, 4.5, 0.155, 0.020)               # mouth corner pits

# --- beard: chin curtain, bare upper lip, runs up the jaw to the sideburns
F(0.0105, 0.0, 15.0, -0.040, 0.060, mirror=False) # under the chin
F(0.0085, 25.0, 12.0, -0.010, 0.060)
F(0.0088, 45.0, 15.0, 0.040, 0.065)
F(0.0090, 63.0, 14.0, 0.120, 0.075)
F(0.0088, 78.0, 10.0, 0.230, 0.090)               # toward sideburns
F(0.0060, 86.0, 9.0, 0.370, 0.080)                # sideburn

# --- forehead: tall, slightly domed
F(0.0045, 0.0, 22.0, 0.760, 0.090, mirror=False)
F(0.0028, 24.0, 12.0, 0.700, 0.050)               # frontal eminences


# --- mole on his right cheek, low, right of the mouth
F(0.0028, -26.0, 2.6, 0.175, 0.016, mirror=False)

# --- asymmetry: his left eye a touch higher, left cheek leaner
F(-0.0030, 22.0, 8.0, 0.560, 0.030, side=1)
F(-0.0025, 32.0, 10.0, 0.300, 0.050, side=1)

# --- bare chest, classical truncation: throat pit, clavicles, neck cords
F(-0.0042, 0.0, 8.0, -0.360, 0.028, mirror=False)   # sternal notch
F(0.0042, 26.0, 13.0, -0.415, 0.026, phi=10.0)      # clavicles
F(-0.0028, 13.0, 7.0, -0.450, 0.040)                # infraclavicular dip
F(0.0018, 24.0, 9.0, -0.180, 0.075, phi=28.0)       # sternocleidomastoid

HAIRLINE_KEYS = [
    (0.0, 0.800), (22.0, 0.800), (33.0, 0.825), (45.0, 0.815),
    (60.0, 0.725), (75.0, 0.645), (90.0, 0.560), (110.0, 0.400),
    (130.0, 0.290), (150.0, 0.230), (165.0, 0.205), (180.0, 0.195),
]
BEARDLINE_KEYS = [
    (0.0, 0.100), (15.0, 0.110), (30.0, 0.160), (45.0, 0.240),
    (60.0, 0.335), (75.0, 0.430), (90.0, 0.560), (180.0, 0.560),
]

def hair_field(theta_deg, z):
    v = v_of(z)
    if v < 0.0:
        return 0.0
    at = abs(theta_deg)
    vh = keyf(HAIRLINE_KEYS, at)
    # his left brow corner wears the hair a touch lower
    vh -= 0.012 * math.exp(-0.5 * ((theta_deg - 26.0) / 14.0) ** 2)
    th0 = math.radians(theta_deg)
    vh += 0.010 * math.sin(3.0 * th0 + 0.8) + 0.0065 * math.sin(6.0 * th0 + 2.1)
    t = smoothstep((v - vh) / 0.085)
    if t <= 0.0:
        return 0.0
    th = math.radians(theta_deg)
    shrink = min(1.0, keyf(A_KEYS, z) / 0.058)  # calm the waves near the crown
    waves = (0.0021 * math.sin(5.0 * th + 1.3)
             + 0.0016 * math.sin(9.0 * th + 0.4)
             + 0.0015 * math.sin(14.0 * th + 2.2) * math.sin(7.0 * v + 1.0)
             + 0.0010 * math.sin(23.0 * th + 4.0)) * shrink
    # unruly forelock brushed toward his right, kept inside the hair
    lock = 0.0045 * math.exp(-0.5 * (((theta_deg + 16.0) / 13.0) ** 2
                                     + ((v - 0.85) / 0.050) ** 2)) * t
    cap = smoothstep((0.975 - v) / 0.08)        # thin out at the very crown
    return (0.0090 + waves) * t * cap + lock

def beard_field(theta_deg, z):
    v = v_of(z)
    at = abs(theta_deg)
    if at > 115.0 or v > 0.60:
        return 0.0
    vb = keyf(BEARDLINE_KEYS, at)
    t = smoothstep((vb - v) / 0.070)            # 1 inside the beard
    t *= smoothstep((102.0 - at) / 18.0)        # fade toward the nape
    if t <= 0.0:
        return 0.0
    taper = smoothstep((v + 0.16) / 0.10)       # fade out under the jaw
    th = math.radians(theta_deg)
    curls = 0.0010 * math.sin(11.0 * th + 0.7) + 0.0008 * math.sin(17.0 * th + 2.0)
    return (0.0036 + curls) * t * taper

def feature_sum(theta_deg, z):
    vd = v_of(z) * VSCALE
    total = 0.0
    for amp, th0, sth, v0, sv, phi, mirror, side in FEATURES:
        svd = sv * VSCALE
        v0d = v0 * VSCALE
        sides = []
        if side >= 0:
            sides.append((th0, phi))
        if mirror and th0 != 0.0 and side <= 0:
            sides.append((-th0, -phi))
        if side < 0 and not mirror:
            sides = [(-th0, -phi)]
        for t0, ph in sides:
            dth = wrapdeg(theta_deg - t0)
            dv = vd - v0d
            if abs(dth) > 4 * sth and abs(dv) > 4 * svd:
                continue
            if ph:
                p = math.radians(ph)
                u1 = dth * math.cos(p) + dv * math.sin(p)
                u2 = -dth * math.sin(p) + dv * math.cos(p)
            else:
                u1, u2 = dth, dv
            e = 0.5 * ((u1 / sth) ** 2 + (u2 / svd) ** 2)
            if e < 12.0:
                total += amp * math.exp(-e)
    return total

# ------------------------------------------------------------- build slices
M = 128                                   # points per contour
def lean(z):
    """Brooding forward stoop of the head above the neck."""
    return -0.055 * max(0.0, z - 0.255)

def contour(z):
    pts = []
    for i in range(M):
        th = -180.0 + 360.0 * i / M
        r = (base_radius(th, z) + feature_sum(th, z)
             + hair_field(th, z) + beard_field(th, z))
        r = max(r, 0.004)
        x = r * math.sin(math.radians(th))
        y = -r * math.cos(math.radians(th)) + lean(z)
        pts.append((x, y))
    return pts

zs = []
z = 0.0
while z < 0.190:                          # chest
    zs.append(z); z += 0.008
while z < 0.252:                          # neck
    zs.append(z); z += 0.005
while z < ZC + 0.97 * H:                  # head
    zs.append(z); z += 0.0022
while z < ZCROWN - 0.0005:                # crown closing
    zs.append(z); z += 0.0012
zs.append(ZCROWN)

# ------------------------------------------------------------- emit sculta
def fmt(x):
    return f"{x:.5f}"

lines = []
lines.append("# The Lincoln Test -- Claude Fable 5")
lines.append("# Generated by make.py; do not edit by hand.")

slices = []
for z in zs:
    pts = contour(z)
    pstr = ",".join(f"({fmt(x)},{fmt(y)})" for x, y in pts)
    slices.append(f"({fmt(z)},[{pstr}])")
lines.append("bust = loft([" + ",".join(slices) + "],segs=256)")

# --- ears: helix rim + backing + lobe + tragus, half-embedded in the head
EAR_Z = ZC + 0.415 * H
lines.append("_rim = arc_tube(center=(0,0,0), rx=0.0150, rz=0.0215, start=-125, end=130, r=0.0052) | rot(0,0,90)")
lines.append("_earp = sphere(1) | scale(0.0080,0.0130,0.0190) | add(_rim)")
lines.append("_earp = _earp | add(sphere(0.0075) | scale(0.8,0.95,1.15) | move(0,-0.0040,-0.0195))")
lines.append("_earp = _earp | add(sphere(0.0036) | scale(0.7,0.9,0.9) | move(0,-0.0095,-0.006))")
for sgn, nm in ((1, "L"), (-1, "R")):
    ax = keyf(A_KEYS, EAR_Z)
    lines.append(
        f"_ear{nm} = _earp | rot(-14,{-sgn * 10},{sgn * 4})"
        f" | move({fmt(sgn * (ax + 0.0004))},{fmt(0.0138 + lean(EAR_Z))},{fmt(EAR_Z + 0.0005)})"
    )
    lines.append(f"bust = bust | add(_ear{nm})")
lines.append("bust = bust | smooth(angle=58)")

# --- plinth
lines.append("plinth = box(0.280,0.190,0.052) | move(0,0.004,-0.026)")
lines.append("plinth = plinth | add(box(0.252,0.162,0.014) | move(0,0.004,0.007))")
lines.append("plinth = plinth | smooth(angle=60)")

# --- signature: raised letters on the back of the base, read from behind
lines.append('signature = text3d("Claude Fable 5", height=0.016, depth=0.006)'
             " | rot(90,0,180) | move(0,0.0990,-0.041)")

with open("bust.sculta", "w") as fh:
    fh.write("\n".join(lines) + "\n")

print(f"wrote bust.sculta: {len(zs)} slices x {M} pts")
