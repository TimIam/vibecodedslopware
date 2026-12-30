#!/usr/bin/env python3
"""Generate a Sculta-Pipe marble bust of Abraham Lincoln.

v5: ZERO booleans — every feature (nose, ears, eye sockets, brow)
    is shaped directly into the cross-sections of a single loft.
    This guarantees watertight geometry.
Z up, face toward -Y. Meters.
"""

import math, os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "bust.sculta")

def r(v): return round(v, 5)
def lerp(a, b, t): return a + (b - a) * max(0.0, min(1.0, t))
def sstep(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)

def pts2d(lst):
    return "[" + ",".join(f"({r(x)},{r(y)})" for x, y in lst) + "]"

def loft_str(secs):
    return "[" + ",\n  ".join(f"({r(z)},{pts2d(p)})" for z, p in secs) + "]"

def interp(pts, t):
    if t <= pts[0][0]: return pts[0][1]
    if t >= pts[-1][0]: return pts[-1][1]
    for i in range(len(pts) - 1):
        t0, v0 = pts[i]; t1, v1 = pts[i+1]
        if t0 <= t <= t1:
            return v0 + (v1 - v0) * (t - t0) / (t1 - t0)
    return pts[-1][1]

# ===== Dims =====
Z_BASE       = 0.0
Z_PLINTH_TOP = 0.022
Z_BUST_TOP   = 0.115
Z_CHIN       = 0.185
Z_HEAD_TOP   = 0.46
HEAD_H       = Z_HEAD_TOP - Z_CHIN
PLINTH_R     = 0.135
N = 96  # high resolution for all features in one cross-section

# ===== Head shape (base oval) =====

def head_shape(t):
    hw = interp([
        (0.00, 0.016),  (0.03, 0.034),  (0.06, 0.052),
        (0.10, 0.067),  (0.14, 0.076),  (0.18, 0.080),
        (0.22, 0.082),  (0.27, 0.085),
        (0.32, 0.082),  (0.37, 0.079),  (0.42, 0.077),
        (0.48, 0.078),  (0.55, 0.079),
        (0.65, 0.077),  (0.75, 0.072),
        (0.83, 0.066),  (0.90, 0.056),
        (0.95, 0.042),  (0.98, 0.028),  (1.00, 0.010),
    ], t)

    fd = interp([
        (0.00, 0.028),  (0.03, 0.048),
        (0.06, 0.058),  (0.10, 0.063),
        (0.14, 0.064),  (0.17, 0.060),
        (0.20, 0.062),  (0.24, 0.052),
        (0.28, 0.048),
        (0.32, 0.055),  (0.36, 0.062),
        (0.40, 0.070),  (0.44, 0.076),
        (0.48, 0.072),  (0.52, 0.064),
        (0.58, 0.056),  (0.65, 0.048),
        (0.75, 0.040),  (0.83, 0.033),
        (0.90, 0.028),  (0.95, 0.020),
        (0.98, 0.012),  (1.00, 0.006),
    ], t)

    bd = interp([
        (0.00, 0.014),  (0.05, 0.032),
        (0.10, 0.058),  (0.18, 0.078),
        (0.28, 0.095),  (0.40, 0.105),
        (0.52, 0.110),
        (0.65, 0.106),  (0.75, 0.095),
        (0.83, 0.078),  (0.90, 0.055),
        (0.95, 0.035),  (0.98, 0.018),  (1.00, 0.006),
    ], t)

    sq = interp([
        (0.00, 2.2),  (0.05, 2.8),
        (0.12, 3.5),
        (0.20, 2.8),  (0.30, 2.3),
        (0.40, 2.0),  (1.00, 2.0),
    ], t)

    return hw, fd, bd, sq


def xsect_params(z):
    if z <= Z_PLINTH_TOP:
        return PLINTH_R, PLINTH_R, PLINTH_R, 2.0
    elif z <= Z_PLINTH_TOP + 0.008:
        t = (z - Z_PLINTH_TOP) / 0.008
        return (lerp(PLINTH_R, 0.130, sstep(t)),
                lerp(PLINTH_R, 0.080, sstep(t)),
                lerp(PLINTH_R, 0.080, sstep(t)), 2.0)
    elif z <= Z_BUST_TOP:
        t = (z - Z_PLINTH_TOP - 0.008) / (Z_BUST_TOP - Z_PLINTH_TOP - 0.008)
        return (lerp(0.130, 0.055, sstep(t)),
                lerp(0.080, 0.040, sstep(t)),
                lerp(0.080, 0.045, sstep(t)),
                lerp(2.0, 2.2, t))
    elif z <= Z_CHIN:
        t = (z - Z_BUST_TOP) / (Z_CHIN - Z_BUST_TOP)
        return (lerp(0.055, 0.042, sstep(t)),
                lerp(0.040, 0.030, sstep(t)),
                lerp(0.045, 0.035, sstep(t)),
                lerp(2.2, 2.3, t))
    else:
        return head_shape((z - Z_CHIN) / HEAD_H)


# ===== Feature bumps applied to cross-section points =====

def nose_bump(t, angle):
    """Extra push toward -Y for the nose."""
    if t < 0.18 or t > 0.46:
        return 0.0
    prot = interp([
        (0.18, 0.030), (0.20, 0.042), (0.22, 0.052),
        (0.26, 0.046), (0.30, 0.036), (0.36, 0.024),
        (0.42, 0.014), (0.46, 0.003),
    ], t)
    width = interp([
        (0.18, 0.35), (0.22, 0.30), (0.30, 0.22),
        (0.40, 0.16), (0.46, 0.14),
    ], t)
    sa = math.sin(angle)
    ca = math.cos(angle)
    if sa > -0.3:
        return 0.0
    cd = abs(ca) / width
    if cd > 1.0:
        return 0.0
    falloff = math.cos(cd * math.pi / 2) ** 2
    ff = max(0, (-sa - 0.3) / 0.7)
    return prot * falloff * ff


def ear_bump(t, angle, side):
    """Push side points outward for ears.
    side: +1 right (angle~0), -1 left (angle~pi).
    """
    if t < 0.24 or t > 0.46:
        return 0.0
    # Ear size envelope — Lincoln's ears were large
    s = (t - 0.24) / (0.46 - 0.24)
    ear_size = 0.030 * math.sin(math.pi * max(0.05, min(0.95, s))) + 0.006

    ca = math.cos(angle)
    sa = math.sin(angle)

    # Right ear: ca > 0 (angle near 0)
    # Left ear: ca < 0 (angle near pi)
    if side > 0:
        side_factor = max(0, ca)
    else:
        side_factor = max(0, -ca)

    if side_factor < 0.3:
        return 0.0

    # Ears are set slightly behind center
    # Favor slightly positive y (back of center)
    back_bias = max(0, 1.0 - abs(sa - 0.15) / 0.6)

    return ear_size * side_factor * back_bias


def eye_indent(t, angle, side):
    """Pull points inward for eye sockets.
    side: +1 right eye, -1 left eye.
    """
    if t < 0.33 or t > 0.42:
        return 0.0
    # Eye depth envelope
    s = (t - 0.33) / (0.42 - 0.33)
    depth = 0.020 * math.sin(math.pi * s)

    ca = math.cos(angle)
    sa = math.sin(angle)

    # Eyes are at the front-sides of the face
    # Right eye: ca>0, sa<0 (front-right)
    # Left eye: ca<0, sa<0 (front-left)
    if sa > -0.2:
        return 0.0

    # Target angle for eye center
    # Right eye: about -35° from -Y axis = angle ≈ 305° = 5.32 rad
    # Left eye: about +35° from -Y axis = angle ≈ 235° = 4.10 rad
    # In terms of ca: right eye ca≈0.57, left eye ca≈-0.57
    target_ca = side * 0.45
    dist = abs(ca - target_ca) / 0.25
    if dist > 1.0:
        return 0.0

    falloff = math.cos(dist * math.pi / 2) ** 2
    front_f = max(0, (-sa - 0.2) / 0.8)

    return depth * falloff * front_f


def eyeball_bump(t, angle, side):
    """Small outward push inside the eye socket to suggest the eyeball."""
    if t < 0.35 or t > 0.40:
        return 0.0
    s = (t - 0.35) / (0.40 - 0.35)
    bump = 0.006 * math.sin(math.pi * s)

    ca = math.cos(angle)
    sa = math.sin(angle)
    if sa > -0.3:
        return 0.0

    target_ca = side * 0.45
    dist = abs(ca - target_ca) / 0.20
    if dist > 1.0:
        return 0.0

    falloff = math.cos(dist * math.pi / 2) ** 2
    front_f = max(0, (-sa - 0.3) / 0.7)

    return bump * falloff * front_f


# ===== Full section with features =====

def section_pts(z, n=N):
    hw, fd, bd, sq = xsect_params(z)
    t_head = (z - Z_CHIN) / HEAD_H if z > Z_CHIN else -1

    pts = []
    for i in range(n):
        angle = 2 * math.pi * i / n
        ca, sa = math.cos(angle), math.sin(angle)
        e = 2.0 / sq
        sc = abs(ca)**e * (1 if ca >= 0 else -1)
        ss = abs(sa)**e * (1 if sa >= 0 else -1)
        blend = (sa + 1.0) / 2.0
        yr = fd * (1.0 - blend) + bd * blend
        x = hw * sc
        y = yr * ss

        if t_head >= 0:
            # Nose: push front-center toward -Y
            nb = nose_bump(t_head, angle)
            if nb > 0:
                y -= nb

            # Ears: push sides outward in X
            eb_r = ear_bump(t_head, angle, +1)
            eb_l = ear_bump(t_head, angle, -1)
            x += eb_r  # right ear pushes +X
            x -= eb_l  # left ear pushes -X

            # Eye sockets: pull front-sides inward (+Y direction)
            ei_r = eye_indent(t_head, angle, +1)
            ei_l = eye_indent(t_head, angle, -1)
            y += (ei_r + ei_l)  # pull toward +Y (inward)

            # Eyeball bump: push back outward (-Y direction)
            eb_rb = eyeball_bump(t_head, angle, +1)
            eb_lb = eyeball_bump(t_head, angle, -1)
            y -= (eb_rb + eb_lb)  # push toward -Y (outward)

        pts.append((x, y))
    return pts


def z_samples():
    zs = [Z_BASE, Z_PLINTH_TOP - 0.001, Z_PLINTH_TOP,
          Z_PLINTH_TOP + 0.004, Z_PLINTH_TOP + 0.008]
    for i in range(1, 7):
        zs.append(Z_PLINTH_TOP + 0.008 + i/7 * (Z_BUST_TOP - Z_PLINTH_TOP - 0.008))
    for i in range(1, 5):
        zs.append(Z_BUST_TOP + i/5 * (Z_CHIN - Z_BUST_TOP))
    # Head: 50 slices
    for i in range(51):
        zs.append(Z_CHIN + i/50 * HEAD_H)
    return sorted(set(r(z) for z in zs))


# ===== Build =====

def build():
    L = []
    L.append("# Abraham Lincoln — marble portrait bust")
    L.append("# Sculpted by Claude Opus 4.6")
    L.append("# Single loft — all features in cross-sections, zero booleans.\n")

    body = [(z, section_pts(z)) for z in z_samples()]
    L.append(f"lincoln = loft({loft_str(body)})")
    L.append("  | subsurf(levels=2)")
    L.append("  | smooth(angle=30)\n")

    # Signature on back of plinth
    L.append(f'signature = text3d("Claude Opus 4.6", height=0.007, depth=0.002)')
    L.append(f'  | rot(0, 0, 180)')
    L.append(f'  | move(0, {r(PLINTH_R - 0.003)}, {r(Z_BASE + 0.005)})\n')

    with open(OUT, "w") as f:
        f.write("\n".join(L) + "\n")
    print(f"Wrote {OUT}")

if __name__ == "__main__":
    build()
