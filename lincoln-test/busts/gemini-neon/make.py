#!/usr/bin/env python3
"""
Abraham Lincoln Marble Portrait Bust — Sculta-Pipe Generator (v3)
Sculptor: Gemini Neon

Refined portrait sculpture following visual critique of v1 & v2:
- True Lincoln penny profile: strong aquiline nasal bridge rounding smoothly into
  a full, stately masculine nasal tip and clean columella (no sharp beak).
- Graceful bearded chin & jawline sloping naturally into the long, lean, sinewy neck
  (prominent Adam's apple, taut sternocleidomastoid muscles, suprasternal notch).
- Tall, commanding, gently sloped forehead with undulating worry furrows,
  asymmetrical brooding brows, deep-set open soulful eyes with classical marble
  eyelid hoods and weary tear troughs.
- High noble cheekbones, refined gaunt cheek hollows, deep sweeping nasolabial folds,
  clean-shaven upper lip, wide firm expressive mouth, full lower lip, right-cheek mole,
  and richly chiseled low-cut presidential chin beard sweeping into sideburns.
- Seamless, organic coarse swept hair with left-side part and blended crown dome.
- Prominent anatomically sculpted Lincoln ears cleanly anchored to the temples.
- Tightly seated 1860s shirt collar, snug bow tie (zero gap in profile!), draped tails,
  pleated shirtfront, waistcoat V, smooth hugging notched coat lapels, broad frock coat
  shoulders with classic museum-bust truncation, neoclassical turned marble socle,
  stepped architectural plinth, and raised "Gemini Neon" back signature.
"""

import math
import os
import numpy as np


# ---------------------------------------------------------------------------
# Smooth math utilities
# ---------------------------------------------------------------------------

def smoothstep(edge0, edge1, x):
    t = np.clip((x - edge0) / (edge1 - edge0 + 1e-12), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def gauss(x, mu, sig):
    d = (x - mu) / sig
    return np.exp(-0.5 * d * d)


def gauss2(x, y, mx, my, sx, sy, rot_deg=0.0):
    dx = x - mx
    dy = y - my
    if rot_deg != 0.0:
        c = math.cos(math.radians(rot_deg))
        s = math.sin(math.radians(rot_deg))
        rx = dx * c + dy * s
        ry = -dx * s + dy * c
        dx, dy = rx, ry
    return np.exp(-0.5 * ((dx / sx) ** 2 + (dy / sy) ** 2))


def supergauss2(x, y, mx, my, sx, sy, p=2.0, rot_deg=0.0):
    dx = x - mx
    dy = y - my
    if rot_deg != 0.0:
        c = math.cos(math.radians(rot_deg))
        s = math.sin(math.radians(rot_deg))
        rx = dx * c + dy * s
        ry = -dx * s + dy * c
        dx, dy = rx, ry
    r = (np.abs(dx / sx) ** p + np.abs(dy / sy) ** p)
    return np.exp(-0.5 * r)


def dist_to_segment_2d(px, py, ax, ay, bx, by):
    vx = bx - ax
    vy = by - ay
    l2 = vx * vx + vy * vy + 1e-12
    t = np.clip(((px - ax) * vx + (py - ay) * vy) / l2, 0.0, 1.0)
    cx = ax + t * vx
    cy = ay + t * vy
    d = np.sqrt((px - cx) ** 2 + (py - cy) ** 2)
    return d, t


def polyline_ridge(px, py, pts, width, taper_ends=True):
    best = np.zeros_like(px, dtype=np.float64)
    n_seg = len(pts) - 1
    for i in range(n_seg):
        ax, ay = pts[i]
        bx, by = pts[i + 1]
        d, t = dist_to_segment_2d(px, py, ax, ay, bx, by)
        u_global = (i + t) / n_seg
        if isinstance(width, (tuple, list)):
            w0, w1 = width
            w = w0 + (w1 - w0) * u_global
        else:
            w = width
        val = np.exp(-0.5 * (d / w) ** 2)
        if taper_ends:
            taper = smoothstep(0.0, 0.14, u_global) * smoothstep(1.0, 0.86, u_global)
            val = val * taper
        best = np.maximum(best, val)
    return best


def lerp_table(v, ks, vs):
    return np.interp(v, ks, vs)


def smooth_1d(arr, passes=2):
    out = arr.copy()
    for _ in range(passes):
        out[1:-1] = 0.25 * out[:-2] + 0.5 * out[1:-1] + 0.25 * out[2:]
    return out


def apply_head_posture(X, Y, Z):
    """
    Unified noble head posture transform applied identically to head,
    hair crown, and both ears so every feature stays 100% registered.
    Subtle 2.2 deg thoughtful turn toward his left (+X) + 0.8 deg slight lean.
    """
    pivot_y, pivot_z = 1.2, 28.5
    posture_w = smoothstep(26.0, 32.5, Z)
    yaw = np.radians(2.2) * posture_w
    pitch = np.radians(-0.8) * posture_w
    roll = np.radians(0.7) * posture_w

    xr = X * np.cos(yaw) - (Y - pivot_y) * np.sin(yaw)
    yr = X * np.sin(yaw) + (Y - pivot_y) * np.cos(yaw) + pivot_y
    X, Y = xr, yr

    dy_p = Y - pivot_y
    dz_p = Z - pivot_z
    Y = pivot_y + dy_p * np.cos(pitch) - dz_p * np.sin(pitch)
    Z = pivot_z + dy_p * np.sin(pitch) + dz_p * np.cos(pitch)

    dz_r = Z - pivot_z
    X_r = X * np.cos(roll) - dz_r * np.sin(roll)
    Z_r = pivot_z + X * np.sin(roll) + dz_r * np.cos(roll)
    X, Z = X_r, Z_r
    return X, Y, Z


def fmt_grid_sheet(name, X, Y, Z, t=0.10, closed=True, smooth_angle=70):
    R, C = X.shape
    rows_str = []
    for i in range(R):
        pts = [f"({X[i,j]:.3f},{Y[i,j]:.3f},{Z[i,j]:.3f})" for j in range(C)]
        rows_str.append("[" + ",".join(pts) + "]")
    cl = "true" if closed else "false"
    body = ",\n".join(rows_str)
    return f"{name} = sheet([\n{body}\n], t={t:.3f}, closed={cl}) | smooth(angle={smooth_angle})\n"


# ---------------------------------------------------------------------------
# 1. HEAD & LONG LEAN NECK SCULPT
# ---------------------------------------------------------------------------

def build_head():
    R = 138
    C = 138

    u_lin = np.linspace(-1.0, 1.0, C, endpoint=False)
    # 1.85x denser columns across front face [-70..+70 deg]
    theta_1d = math.pi * (0.53 * u_lin + 0.47 * (u_lin ** 3))
    s_1d = np.linspace(0.0, 1.0, R)

    # Refined anatomical profile spine:
    # - Graceful diagonal submental / bearded chin transition into lean throat (NO harsh 90-deg shelf!)
    # - Gently receding noble forehead slope from brow (z=44.5) up to hairline (z=50.2)
    # - Rounded classical cranium dome (less boxy at upper rear!)
    s_k = np.array([
        0.00, 0.08, 0.15, 0.20, 0.24, 0.28,
        0.35, 0.42, 0.49, 0.56, 0.62, 0.68,
        0.74, 0.80, 0.86, 0.91, 0.95, 0.98, 1.00
    ])
    z_k = np.array([
        24.0, 27.1, 30.3, 31.6, 32.3, 33.3,
        35.1, 36.7, 38.4, 40.0, 41.6, 43.0,
        44.5, 46.8, 49.5, 52.0, 53.7, 54.6, 54.95
    ])
    yc_k = np.array([
        +1.5, +1.4, +1.3, +0.9, +0.1, -0.5,
        -0.6, -0.5, -0.3, -0.1, +0.0, +0.1,
        +0.3, +0.7, +1.1, +1.5, +1.7, +1.8, +1.85
    ])
    rx_k = np.array([
        5.50, 4.82, 4.68, 4.98, 5.42, 5.82,
        6.22, 6.56, 6.82, 6.96, 7.02, 7.05,
        7.06, 7.12, 7.18, 6.72, 5.15, 2.85, 0.26
    ])
    # Front depth: mouth/chin balanced, gently receding noble forehead!
    ryf_k = np.array([
        5.15, 4.60, 4.50, 5.55, 7.45, 8.65,
        9.15, 9.45, 9.55, 9.58, 9.52, 9.48,
        9.75, 9.35, 8.75, 7.65, 5.75, 3.25, 0.26
    ])
    # Back depth: classic rounded dolichocephalic occiput tapering gracefully at top-back!
    ryb_k = np.array([
        5.70, 5.05, 4.95, 5.20, 5.65, 6.20,
        6.75, 7.30, 7.85, 8.30, 8.65, 8.85,
        8.85, 8.55, 8.05, 7.00, 5.30, 3.00, 0.26
    ])

    z_row = smooth_1d(lerp_table(s_1d, s_k, z_k), 2)
    yc_row = smooth_1d(lerp_table(s_1d, s_k, yc_k), 3)
    rx_row = smooth_1d(lerp_table(s_1d, s_k, rx_k), 3)
    ryf_row = smooth_1d(lerp_table(s_1d, s_k, ryf_k), 3)
    ryb_row = smooth_1d(lerp_table(s_1d, s_k, ryb_k), 3)

    S = np.repeat(s_1d[:, None], C, axis=1)
    TH = np.repeat(theta_1d[None, :], R, axis=0)

    Z0 = np.repeat(z_row[:, None], C, axis=1)
    YC = np.repeat(yc_row[:, None], C, axis=1)
    RX = np.repeat(rx_row[:, None], C, axis=1)
    RYF = np.repeat(ryf_row[:, None], C, axis=1)
    RYB = np.repeat(ryb_row[:, None], C, axis=1)

    cos_t = np.cos(TH)
    sin_t = np.sin(TH)
    front_mask = smoothstep(-0.25, 0.35, cos_t)

    # Subtle jaw taper in front so lower face is lean & bony, never pinched
    jaw_zone = smoothstep(31.2, 33.4, Z0) * (1.0 - smoothstep(37.5, 41.8, Z0))
    jaw_front_taper = 1.0 - 0.10 * jaw_zone * (np.maximum(0.0, cos_t) ** 1.6)

    face_flat = smoothstep(33.5, 36.5, Z0) * (1.0 - smoothstep(48.5, 52.5, Z0))
    temple_hollow = -0.28 * gauss(Z0, 46.4, 2.2) * (gauss(TH, 0.90, 0.32) + gauss(TH, -0.90, 0.32))

    # Graceful diagonal slope under chin (gentler & more natural than v2's sharp horizontal step!)
    submental_z_drop = -0.48 * gauss(S, 0.22, 0.042) * (np.maximum(0.0, cos_t) ** 1.35)

    RY = front_mask * RYF + (1.0 - front_mask) * RYB
    r_mod = 1.0 + 0.02 * face_flat * (np.abs(sin_t) * np.maximum(0.0, cos_t))

    X = RX * jaw_front_taper * r_mod * sin_t + temple_hollow * np.sign(sin_t)
    Y = YC - RY * r_mod * cos_t
    Z = Z0 + submental_z_drop

    # Gentle masculine square-taper at chin tip
    chin_x_pinch = 1.0 - 0.13 * gauss(Z, 33.0, 1.9) * (np.maximum(0.0, cos_t) ** 2.2)
    X = X * chin_x_pinch

    # -----------------------------------------------------------------------
    # ANATOMICAL FACE & SKULL SCULPTING
    # -----------------------------------------------------------------------
    f_mask = smoothstep(0.02, 0.35, cos_t) * smoothstep(30.6, 32.6, Z) * (1.0 - smoothstep(51.8, 54.2, Z))

    dx = np.zeros_like(X)
    dy = np.zeros_like(Y)
    dz = np.zeros_like(Z)

    fx = X
    fz = Z

    # =======================================================================
    # A. BONY ARCHITECTURE: Tall Forehead, Asymmetrical Brows, Cheekbones, Chin
    # =======================================================================

    # 1. Tall, commanding, gently sloped bony forehead with frontal eminences
    dy -= f_mask * 0.28 * (gauss2(fx, fz, -2.4, 48.0, 2.3, 1.7) + gauss2(fx, fz, +2.4, 48.2, 2.3, 1.7))
    dy += f_mask * 0.16 * gauss2(fx, fz, 0.0, 46.0, 4.6, 0.90)

    # 2. Heavy overhanging supraorbital brow ridge (authentic Lincoln asymmetry!)
    # Right brow (-X): slightly lower, heavier, subtly knitted inward
    # Left brow (+X): slightly higher arched, pensive & sorrowful
    brow_r = polyline_ridge(
        fx, fz,
        [(-0.70, 44.22), (-2.25, 44.66), (-3.95, 44.62), (-5.25, 44.08)],
        width=(0.74, 0.60), taper_ends=True
    )
    brow_l = polyline_ridge(
        fx, fz,
        [(+0.70, 44.38), (+2.30, 44.96), (+4.00, 44.88), (+5.25, 44.24)],
        width=(0.74, 0.60), taper_ends=True
    )
    glabella = gauss2(fx, fz, 0.0, 44.44, 1.25, 0.74)
    dy -= f_mask * (0.90 * brow_r + 0.86 * brow_l + 0.52 * glabella)
    dz -= f_mask * 0.08 * (brow_r + 0.85 * brow_l)

    # Crisp Lincoln eyebrows
    eb_r = polyline_ridge(
        fx, fz,
        [(-1.05, 44.18), (-2.42, 44.58), (-3.85, 44.50), (-4.90, 44.00)],
        width=(0.28, 0.21), taper_ends=True
    )
    eb_l = polyline_ridge(
        fx, fz,
        [(+1.05, 44.36), (+2.46, 44.88), (+3.90, 44.76), (+4.95, 44.16)],
        width=(0.28, 0.21), taper_ends=True
    )
    eb_tex = 1.0 + 0.14 * np.sin(fx * 11.0 + fz * 4.0)
    dy -= f_mask * 0.24 * (eb_r + eb_l) * eb_tex

    # 3. High, dignified Zygomatic Cheekbones (smoothly blended into outer contour — zero lateral pinch!)
    zyg_r = gauss2(fx, fz, -4.55, 40.55, 1.95, 1.38, rot_deg=-14.0)
    zyg_l = gauss2(fx, fz, +4.65, 40.68, 1.95, 1.38, rot_deg=+14.0)
    dy -= f_mask * 0.56 * (zyg_r + zyg_l)
    dx += f_mask * 0.18 * (zyg_l - zyg_r)
    arch_r = gauss2(fx, fz, -6.1, 41.1, 1.7, 0.95) * smoothstep(-0.2, 0.55, cos_t)
    arch_l = gauss2(fx, fz, +6.1, 41.2, 1.7, 0.95) * smoothstep(-0.2, 0.55, cos_t)
    dx += 0.16 * (arch_l - arch_r)

    # 4. Noble gaunt buccal cheek hollows (keeps face lean & sculpted without outer silhouette notch!)
    hollow_r = gauss2(fx, fz, -4.40, 37.65, 1.50, 1.72, rot_deg=14.0)
    hollow_l = gauss2(fx, fz, +4.50, 37.80, 1.50, 1.72, rot_deg=-14.0)
    dy += f_mask * (0.48 * hollow_r + 0.44 * hollow_l)
    dx -= f_mask * 0.14 * (hollow_l - hollow_r)

    # 5. Subtle gonial jaw corners
    gonial_r = gauss(fz, 36.0, 1.45) * gauss(TH, -1.16, 0.28)
    gonial_l = gauss(fz, 36.1, 1.45) * gauss(TH, +1.16, 0.28)
    dx += 0.28 * (gonial_l - gonial_r)

    # 6. Stately, well-proportioned bony chin + strong maxillary mouth support
    chin_proj = supergauss2(fx, fz, 0.0, 33.45, 2.35, 1.40, p=2.2)
    dy -= f_mask * 0.48 * chin_proj
    dz -= f_mask * 0.08 * chin_proj

    barrel = gauss2(fx, fz, 0.0, 36.45, 3.25, 1.85)
    dy -= f_mask * 0.56 * barrel

    # =======================================================================
    # B. DEEP-SET, OPEN, SOULFUL LINCOLN EYES & CLASSICAL MARBLE IRIS
    # =======================================================================
    eye_specs = [
        (-1.0, -3.12, 42.66),  # Lincoln's RIGHT eye (-X): slightly lower, resolute
        (+1.0, +3.12, 42.84),  # Lincoln's LEFT eye (+X): slightly higher, searching
    ]
    for side, ex, ez in eye_specs:
        # 1. Deep carved orbital cavity
        orbit = supergauss2(fx, fz, ex, ez + 0.18, 2.02, 1.32, p=2.3)
        inner_orb = gauss2(fx, fz, ex - side * 1.15, ez + 0.40, 0.85, 0.74)
        dy += f_mask * (1.38 * orbit + 0.54 * inner_orb)

        # 2. Clean open eye aperture (~2.90 cm wide, ~0.96 cm tall at center!)
        u_eye = (fx - ex) * side  # -1.45 (inner canthus) .. +1.45 (outer canthus)
        u_norm = np.clip(u_eye / 1.45, -1.2, 1.2)
        z_upper_lid = ez + 0.58 * np.maximum(0.0, 1.0 - (u_norm + 0.07) ** 2) - 0.05 * u_norm
        z_lower_lid = ez - 0.38 * np.maximum(0.0, 1.0 - (u_norm - 0.05) ** 2) - 0.04 * u_norm

        in_eye_x = smoothstep(-1.48, -1.16, u_eye) * (1.0 - smoothstep(1.16, 1.48, u_eye))

        # Proud, smooth convex eyeball sphere catching luminous marble light!
        r_ball = np.sqrt((u_eye / 1.28) ** 2 + ((fz - ez) / 0.96) ** 2)
        eyeball = np.maximum(0.0, 1.0 - r_ball ** 2) * in_eye_x
        dy -= f_mask * 0.96 * eyeball

        # Classic Houdon/French marble iris & deep upper pupil crescent (piercing, living gaze!)
        ix = ex + 0.06
        iz = ez + 0.04
        r_iris = np.sqrt((fx - ix) ** 2 + (fz - iz) ** 2)
        open_ap = smoothstep(z_lower_lid + 0.01, z_lower_lid + 0.14, fz) * (
            1.0 - smoothstep(z_upper_lid - 0.11, z_upper_lid - 0.01, fz)
        )
        iris_ring = gauss(r_iris, 0.50, 0.08) * open_ap * in_eye_x
        # Concave iris bowl + deeper upper-central pupil crescent catching real shadow under overhead light!
        iris_bowl = smoothstep(0.54, 0.34, r_iris) * open_ap * in_eye_x
        r_pup = np.sqrt((fx - ix) ** 2 + (fz - (iz + 0.07)) ** 2)
        pupil_hollow = gauss(r_pup, 0.0, 0.25) * open_ap * in_eye_x
        dy += f_mask * (0.12 * iris_ring + 0.10 * iris_bowl + 0.28 * pupil_hollow)

        # 3. Clean Upper Eyelid Rim & Hooded Supratarsal Fold (sleek & soulful!)
        d_ulid = fz - z_upper_lid
        ulid_rim = gauss(d_ulid, 0.14, 0.17) * smoothstep(-1.54, -1.20, u_eye) * (1.0 - smoothstep(1.22, 1.56, u_eye))
        dy -= f_mask * 0.35 * ulid_rim
        dz -= f_mask * 0.02 * ulid_rim

        ulid_crease = gauss(d_ulid, 0.45, 0.20) * smoothstep(-1.42, -1.05, u_eye) * (1.0 - smoothstep(1.15, 1.48, u_eye))
        dy += f_mask * 0.24 * ulid_crease

        hood_x = smoothstep(-0.80, 0.18, u_eye) * (1.0 - smoothstep(1.15, 1.68, u_eye))
        hood = gauss(d_ulid, 0.72 - 0.07 * u_norm, 0.28) * hood_x
        dy -= f_mask * 0.36 * hood

        # 4. Graceful Lower Eyelid Margin
        d_llid = fz - z_lower_lid
        llid_rim = gauss(d_llid, -0.10, 0.15) * smoothstep(-1.44, -1.10, u_eye) * (1.0 - smoothstep(1.15, 1.48, u_eye))
        dy -= f_mask * 0.26 * llid_rim

        # Inner canthus pocket
        caruncle = gauss2(fx, fz, ex - side * 1.38, ez - 0.05, 0.22, 0.20)
        dy += f_mask * 0.24 * caruncle

        # 5. Soft, weary Lincoln tear trough / infraorbital hollowing
        bag_pts = [
            (ex - side * 1.25, ez - 0.78),
            (ex - side * 0.25, ez - 1.18),
            (ex + side * 0.95, ez - 1.06),
            (ex + side * 1.65, ez - 0.65),
        ]
        tear_trough = polyline_ridge(fx, fz, bag_pts, width=(0.26, 0.34), taper_ends=True)
        bag_puff = gauss2(fx, fz, ex + side * 0.05, ez - 0.70, 1.20, 0.36)
        dy += f_mask * 0.26 * tear_trough
        dy -= f_mask * 0.15 * bag_puff

        # 6. Delicate crow's feet
        cf1 = polyline_ridge(fx, fz, [(ex + side * 1.54, ez + 0.06), (ex + side * 2.38, ez + 0.34)], width=0.14)
        cf2 = polyline_ridge(fx, fz, [(ex + side * 1.54, ez - 0.14), (ex + side * 2.38, ez - 0.44)], width=0.14)
        dy += f_mask * 0.10 * (cf1 + cf2)

    # =======================================================================
    # C. THE LINCOLN PENNY NOSE — FULL, ROUNDED-CHISELED TIP, AQUILINE BRIDGE!
    # (FIXED from v2 pointy beak: smooth semicircular vertical tip profile!)
    # =======================================================================
    nasion = gauss2(fx, fz, 0.0, 43.48, 0.90, 0.58)
    dy += f_mask * 0.50 * nasion

    nx = fx - 0.05 * smoothstep(43.0, 38.6, fz)

    # Smooth Lincoln-penny nose profile: strong aquiline bridge rounding cleanly
    # into a full, solid, chiseled masculine nasal tip (NO sharp tip!)
    nz_k = np.array([37.45, 37.88, 38.18, 38.52, 38.88, 39.28, 39.75, 40.55, 41.35, 42.35, 43.25, 43.90])
    nh_k = np.array([0.00,  0.38,  1.28,  1.96,  2.14,  2.06,  1.88,  1.58,  1.36,  0.86,  0.40,  0.00])
    dorsal_h = lerp_table(fz, nz_k, nh_k)

    t_nose = np.clip((43.3 - fz) / (43.3 - 38.4), 0.0, 1.0)
    bridge_w = 0.74 + 0.44 * (t_nose ** 1.15)
    side_w = 1.30 + 0.50 * t_nose
    nose_x_prof = 0.62 * np.exp(-0.5 * np.abs(nx / bridge_w) ** 2.2) + 0.38 * np.exp(-0.5 * (nx / side_w) ** 2)

    dy -= f_mask * dorsal_h * nose_x_prof

    # Full, sculpted, rounded masculine tip dome (broad vertical radius!)
    tip = supergauss2(nx, fz, 0.0, 38.86, 1.02, 0.88, p=2.0)
    dy -= f_mask * 0.24 * tip
    dz -= f_mask * 0.04 * tip

    # Flaring alar wings (nostrils) sitting naturally alongside rounded tip
    ala_r = gauss2(nx, fz, -1.28, 38.64, 0.62, 0.52)
    ala_l = gauss2(nx, fz, +1.28, 38.66, 0.62, 0.52)
    dy -= f_mask * 0.92 * (ala_r + ala_l)
    dx += f_mask * 0.28 * (ala_l - ala_r)
    dz -= f_mask * 0.04 * (ala_r + ala_l)

    # Crisp alar-cheek creases
    alar_crease_r = polyline_ridge(nx, fz, [(-1.38, 39.22), (-1.86, 38.62), (-1.68, 38.05)], width=0.18)
    alar_crease_l = polyline_ridge(nx, fz, [(+1.38, 39.22), (+1.86, 38.64), (+1.68, 38.05)], width=0.18)
    dy += f_mask * 0.34 * (alar_crease_r + alar_crease_l)

    # Recessed nostril openings underneath wings
    nostril_r = gauss2(nx, fz, -0.76, 38.12, 0.34, 0.22, rot_deg=18.0)
    nostril_l = gauss2(nx, fz, +0.76, 38.13, 0.34, 0.22, rot_deg=-18.0)
    dy += f_mask * 0.56 * (nostril_r + nostril_l)
    dz += f_mask * 0.10 * (nostril_r + nostril_l)

    # Columella ridge between nostrils
    columella = gauss2(nx, fz, 0.0, 38.15, 0.30, 0.34)
    dy -= f_mask * 0.38 * columella

    # Clean nasolabial angle transition into philtrum
    subnasale = gauss2(nx, fz, 0.0, 37.76, 1.65, 0.24)
    dy += f_mask * 0.20 * subnasale

    # =======================================================================
    # D. PHILTRUM, WIDE EXPRESSIVE LINCOLN MOUTH (CLEAN UPPER LIP!) & CHIN
    # =======================================================================
    phil_hollow = gauss2(fx, fz, 0.0, 37.05, 0.38, 0.58)
    phil_col_r = gauss2(fx, fz, -0.56, 37.05, 0.25, 0.56)
    phil_col_l = gauss2(fx, fz, +0.56, 37.05, 0.25, 0.56)
    dy += f_mask * 0.20 * phil_hollow
    dy -= f_mask * 0.16 * (phil_col_r + phil_col_l)

    # Wide, resolute Lincoln mouth (~6.3 cm wide -> x in [-3.18, +3.18])
    mouth_x = fx / 3.18
    mouth_env = smoothstep(1.12, 0.70, np.abs(mouth_x))
    z_mouth = (
        35.98
        - 0.11 * np.exp(-0.5 * (fx / 0.82) ** 2)
        + 0.08 * np.exp(-0.5 * ((np.abs(fx) - 1.30) / 0.72) ** 2)
        - 0.14 * (mouth_x ** 2)
        + 0.06 * mouth_x
    )

    # Upper lip: clean-shaven, firmly drawn, clear Cupid's bow
    cupid_z = z_mouth + 0.52 * np.maximum(0.0, 1.0 - (mouth_x ** 2)) + 0.12 * (
        gauss(fx, -0.64, 0.42) + gauss(fx, +0.64, 0.42)
    ) - 0.07 * gauss(fx, 0.0, 0.28)
    ulip_mid = 0.5 * (z_mouth + cupid_z)
    ulip_h = np.maximum(0.15, 0.52 * (cupid_z - z_mouth))
    ulip = np.exp(-0.5 * np.abs((fz - ulip_mid) / ulip_h) ** 2.1) * mouth_env
    ulip_edge = gauss(fz - cupid_z, 0.0, 0.11) * smoothstep(0.92, 0.50, np.abs(mouth_x))
    dy -= f_mask * (0.60 * ulip + 0.15 * ulip_edge)
    dz -= f_mask * 0.04 * ulip

    # Crisp mouth parting line
    mouth_line = gauss(fz - z_mouth, 0.0, 0.17) * smoothstep(1.06, 0.80, np.abs(mouth_x))
    dy += f_mask * 0.48 * mouth_line

    # Shadowed mouth corners
    corner_r = gauss2(fx, fz, -3.14, 35.80, 0.42, 0.38)
    corner_l = gauss2(fx, fz, +3.14, 35.90, 0.42, 0.38)
    dy += f_mask * 0.42 * (corner_r + corner_l)

    # Full, expressive, slightly protruding Lincoln lower lip!
    llip_bot = z_mouth - 0.74 * np.maximum(0.0, 1.0 - (fx / 2.88) ** 2)
    llip_mid = 0.5 * (z_mouth + llip_bot)
    llip_h = np.maximum(0.17, 0.54 * (z_mouth - llip_bot))
    llip = np.exp(-0.5 * np.abs((fz - llip_mid) / llip_h) ** 2.1) * smoothstep(1.04, 0.68, np.abs(fx / 2.92))
    llip_cleft = 1.0 - 0.08 * gauss(fx, 0.0, 0.25)
    dy -= f_mask * 0.76 * llip * llip_cleft
    dz += f_mask * 0.03 * llip

    # Smooth natural mentolabial fold beneath lower lip (less harsh notch than v2!)
    mento = gauss2(fx, fz, 0.0, 34.75, 2.15, 0.44)
    dy += f_mask * 0.42 * mento

    # =======================================================================
    # E. EXPRESSION LINES, NASOLABIAL FOLDS, FOREHEAD FURROWS & RIGHT-CHEEK MOLE
    # =======================================================================
    nlf_r = polyline_ridge(
        fx, fz,
        [(-1.75, 38.58), (-2.75, 37.55), (-3.50, 36.35), (-3.80, 35.10)],
        width=(0.24, 0.35), taper_ends=True
    )
    nlf_l = polyline_ridge(
        fx, fz,
        [(+1.75, 38.60), (+2.76, 37.60), (+3.52, 36.40), (+3.80, 35.20)],
        width=(0.24, 0.35), taper_ends=True
    )
    nlf_roll_r = polyline_ridge(
        fx, fz,
        [(-2.28, 38.62), (-3.25, 37.60), (-4.00, 36.40), (-4.25, 35.25)],
        width=(0.40, 0.46), taper_ends=True
    )
    nlf_roll_l = polyline_ridge(
        fx, fz,
        [(+2.28, 38.64), (+3.26, 37.65), (+4.02, 36.45), (+4.25, 35.30)],
        width=(0.40, 0.46), taper_ends=True
    )
    dy += f_mask * (0.42 * nlf_r + 0.36 * nlf_l)
    dy -= f_mask * (0.26 * nlf_roll_r + 0.22 * nlf_roll_l)

    # Secondary gaunt cheek character lines
    ck_line_r = polyline_ridge(fx, fz, [(-4.15, 39.1), (-4.55, 37.5), (-4.35, 35.9)], width=0.25)
    ck_line_l = polyline_ridge(fx, fz, [(+4.25, 39.1), (+4.65, 37.5), (+4.45, 36.0)], width=0.25)
    dy += f_mask * 0.16 * (ck_line_r + ck_line_l)

    # Vertical glabellar frown lines between eyebrows
    glab_r = polyline_ridge(fx, fz, [(-0.48, 43.82), (-0.52, 44.82), (-0.45, 45.58)], width=0.15)
    glab_l = polyline_ridge(fx, fz, [(+0.42, 43.92), (+0.48, 44.92), (+0.42, 45.62)], width=0.15)
    dy += f_mask * (0.20 * glab_r + 0.15 * glab_l)

    # Undulating horizontal forehead worry furrows
    for wf_z, wf_amp, wf_w in [(46.20, 0.13, 0.19), (47.42, 0.15, 0.20), (48.68, 0.11, 0.21)]:
        z_wave = wf_z + 0.18 * np.cos(fx * 0.55) - 0.04 * (fx ** 2) / 10.0 + 0.05 * np.sin(fx * 0.9)
        furrow = gauss(fz - z_wave, 0.0, wf_w) * smoothstep(5.4, 3.6, np.abs(fx))
        dy += f_mask * wf_amp * furrow

    # Lincoln's iconic mole on his RIGHT cheek (-X) just outside right nasolabial fold!
    mole = gauss2(fx, fz, -3.65, 37.30, 0.26, 0.24)
    dy -= f_mask * 0.21 * mole

    # =======================================================================
    # F. LONG, LEAN, SINEWY NECK: ADAM'S APPLE, SCM CORDS & THROAT HOLLOWS
    # =======================================================================
    neck_mask = (1.0 - smoothstep(31.4, 33.0, Z)) * smoothstep(24.5, 26.2, Z)
    neck_front = smoothstep(-0.1, 0.5, cos_t)

    adams_apple = gauss2(fx, fz, 0.0, 30.2, 0.80, 0.74) * neck_front
    dy -= neck_mask * 0.54 * adams_apple

    throat_notch = gauss2(fx, fz, 0.0, 27.6, 1.15, 1.55) * neck_front
    dy += neck_mask * 0.56 * throat_notch

    scm_r = polyline_ridge(
        TH, Z,
        [(-1.25, 33.6), (-0.75, 30.8), (-0.34, 28.0), (-0.22, 25.8)],
        width=(0.14, 0.12), taper_ends=True
    )
    scm_l = polyline_ridge(
        TH, Z,
        [(+1.25, 33.6), (+0.75, 30.8), (+0.34, 28.0), (+0.22, 25.8)],
        width=(0.14, 0.12), taper_ends=True
    )
    scm_push = neck_mask * (0.48 * scm_r + 0.42 * scm_l)
    dx += scm_push * sin_t
    dy -= scm_push * cos_t

    th_hol_r = gauss2(TH, Z, -0.38, 29.8, 0.19, 1.65) * neck_mask
    th_hol_l = gauss2(TH, Z, +0.38, 29.8, 0.19, 1.65) * neck_mask
    dy += 0.36 * (th_hol_r + th_hol_l)

    nape_hol = gauss(TH - math.pi, 0.0, 0.18) + gauss(TH + math.pi, 0.0, 0.18)
    dy -= neck_mask * 0.28 * nape_hol

    # =======================================================================
    # G. ICONIC LINCOLN BEARD (RICH JAW CURTAIN, CLEAN UPPER LIP, CHISELED LOCKS!)
    # =======================================================================
    abs_th = np.abs(TH)

    # Organic feathered upper cheek-to-beard edge (tufted, NOT a straight line!)
    b_th_k = np.array([0.00, 0.22, 0.42, 0.65, 0.85, 1.02, 1.15, 1.28, 1.45])
    b_zt_k = np.array([34.25, 34.50, 34.95, 35.80, 37.30, 39.45, 41.95, 41.65, 36.60])
    z_beard_top = lerp_table(abs_th, b_th_k, b_zt_k) + 0.26 * np.sin(14.0 * TH) + 0.14 * np.cos(23.0 * TH)

    b_zb_k = np.array([0.00, 0.35, 0.72, 1.05, 1.30, 1.50])
    b_zb_v = np.array([31.25, 31.55, 32.35, 33.45, 34.85, 36.45])
    z_beard_bot = lerp_table(abs_th, b_zb_k, b_zb_v)

    beard_mask = (
        smoothstep(z_beard_bot - 0.60, z_beard_bot + 0.70, Z)
        * (1.0 - smoothstep(z_beard_top - 0.90, z_beard_top + 0.65, Z))
        * (1.0 - smoothstep(1.24, 1.44, abs_th))
    )
    clean_mouth_guard = 1.0 - smoothstep(34.38, 34.88, Z) * smoothstep(0.55, 0.25, abs_th)
    beard_mask = beard_mask * clean_mouth_guard

    # Fullness along BOTH chin AND lateral jaw curtain
    jaw_full = 0.88 + 0.44 * smoothstep(1.05, 0.15, abs_th) * smoothstep(35.2, 32.3, Z)

    # Strictly 2*pi-periodic classical marble beard waves flowing down & back along jawline!
    flow_b = 16.0 * TH - 0.58 * (Z - 33.0) * np.sin(TH) + 0.85 * np.sin(Z * 0.95 + 4.0 * TH)
    beard_locks = (
        0.54 * np.sin(flow_b)
        + 0.28 * np.cos(2.0 * flow_b + 0.85 * np.sin(Z * 1.35))
        + 0.22 * np.sin(10.0 * TH + Z * 0.82)
    )

    beard_vol = beard_mask * (0.74 * jaw_full + 0.26 * beard_locks)
    dx += beard_vol * sin_t * 0.94
    dy -= beard_vol * cos_t * 0.92
    dz -= beard_mask * (0.44 * smoothstep(34.0, 31.8, Z) * smoothstep(0.95, 0.22, abs_th) + 0.08 * beard_locks)

    # =======================================================================
    # H. ICONIC LINCOLN HAIR (NATURAL FOREHEAD TRANSITION, LEFT PART, LAYERED LOCKS!)
    # =======================================================================
    # Raised hairline (+0.5 cm) exposing Lincoln's tall noble forehead!
    # Swept forelock arches organically across upper right forehead (NO jutting shelf!)
    h_th_k = np.array([-math.pi, -2.30, -1.65, -1.25, -0.95, -0.68, -0.30, 0.00, +0.38, +0.72, +0.98, +1.25, +1.65, +2.30, math.pi])
    h_z_k  = np.array([ 34.40,    35.0,  38.0,  41.8,  46.8,  50.2,  49.2, 49.8,  50.4,  50.8,  47.2,  42.0,  38.0,  35.0, 34.40])
    z_hairline = lerp_table(TH, h_th_k, h_z_k)

    # Clean ear clearance
    ear_clear_r = gauss2(TH, Z, -1.46, 41.7, 0.21, 2.85)
    ear_clear_l = gauss2(TH, Z, +1.46, 41.8, 0.21, 2.85)
    ear_clear = 1.0 - 0.88 * np.clip(ear_clear_r + ear_clear_l, 0.0, 1.0)

    # Wider gradual onset across hairline (1.8 cm ramp) so hair rises gracefully out of forehead!
    hair_mask = smoothstep(z_hairline - 0.85, z_hairline + 1.15, Z) * ear_clear
    pole_fade = 1.0 - smoothstep(0.950, 0.994, S)

    # Crisp left-side part furrow (+X side)
    part_groove = polyline_ridge(
        TH, Z,
        [(+0.68, 50.5), (+0.56, 52.2), (+0.42, 53.6)],
        width=0.11, taper_ends=True
    )
    # Graceful sweeping forelock wave arching diagonally up & right (no flat shelf!)
    forelock_wave = polyline_ridge(
        TH, Z,
        [(+0.32, 51.2), (-0.12, 50.8), (-0.58, 51.1), (-1.02, 50.2), (-1.38, 48.6)],
        width=(0.30, 0.38), taper_ends=True
    )
    forelock_crest = gauss2(TH, Z, -0.45, 51.6, 0.62, 2.1)
    side_wave_r = gauss2(TH, Z, -1.32, 47.4, 0.54, 3.6)
    side_wave_l = gauss2(TH, Z, +1.32, 47.6, 0.50, 3.4)
    occip_locks = gauss2(abs_th, Z, 2.35, 43.8, 0.88, 5.8)

    # Gentle taper near front forehead hairline so profile hair sweeps naturally back!
    front_hair_soft = 1.0 - 0.32 * smoothstep(0.55, 0.95, cos_t) * (1.0 - smoothstep(50.2, 52.4, Z))

    hair_base_thick = (
        0.78 * front_hair_soft
        + 0.48 * forelock_crest
        + 0.36 * forelock_wave
        + 0.54 * side_wave_r
        + 0.48 * side_wave_l
        + 0.40 * occip_locks
        - 0.62 * part_groove
    )

    # Bold, rhythmic classical marble hair locks — STRICTLY 2*pi-PERIODIC at TH = +/-pi (ZERO back seam!)
    sweep_dir = np.sin(TH - 0.52)
    w_u = 8.0 * (TH - 0.55) + 0.68 * (Z - 48.8) * sweep_dir
    w_v = Z * 0.82 + 1.15 * np.cos(TH - 0.35)
    locks_sculpt = (
        0.54 * np.sin(w_u + 0.85 * np.sin(w_v))
        + 0.32 * np.cos(2.0 * w_u - 0.58 * w_v)
        + 0.16 * np.sin(18.0 * TH + Z * 0.78)
    )

    hair_push = hair_mask * pole_fade * (hair_base_thick + 0.38 * locks_sculpt)

    dome_up = smoothstep(48.8, 54.4, Z)
    xy_r = np.sqrt(X * X + (Y - YC) ** 2) + 1e-6
    nx_dir = X / xy_r
    ny_dir = (Y - YC) / xy_r

    dx += hair_push * nx_dir * (1.0 - 0.55 * dome_up)
    dy += hair_push * ny_dir * (1.0 - 0.55 * dome_up)
    dz += hair_push * (0.16 + 0.64 * dome_up)

    X = X + dx
    Y = Y + dy
    Z = Z + dz

    X, Y, Z = apply_head_posture(X, Y, Z)
    return fmt_grid_sheet("head", X, Y, Z, t=0.025, closed=True, smooth_angle=72)


# ---------------------------------------------------------------------------
# 2. SEAMLESS ZERO-PINHOLE SCULPTED CROWN HAIR DOME
# ---------------------------------------------------------------------------

def build_hair_crown():
    """
    Smooth quad-patch crown cap sitting flush with the top dome of `head`
    (no protruding cap-mound!) with sweeping classical marble locks.
    """
    R, C = 24, 24
    u = np.linspace(-1.0, 1.0, R)
    v = np.linspace(-1.0, 1.0, C)
    U, V = np.meshgrid(u, v, indexing="ij")

    du = U * np.sqrt(np.maximum(0.0, 1.0 - 0.5 * (V ** 2)))
    dv = V * np.sqrt(np.maximum(0.0, 1.0 - 0.5 * (U ** 2)))
    rad2 = du ** 2 + dv ** 2

    X = 4.30 * du - 0.15
    Y = 1.65 + 4.90 * dv
    # Flush dome height matching head peak cleanly with ZERO protruding center peak!
    Z = 54.96 - 1.85 * (rad2 ** 0.95) - 0.95 * smoothstep(0.55, 1.0, rad2)

    env = 1.0 - smoothstep(0.48, 0.95, rad2)
    waves = (
        0.20 * np.sin(X * 1.85 + Y * 0.65 + 0.55 * np.sin(Y * 1.25))
        + 0.12 * np.cos(X * 3.2 - Y * 1.2)
    ) * env
    part_c = gauss(X - (2.1 - 0.18 * (Y + 1.5)), 0.0, 0.45) * env
    Z = Z + waves - 0.18 * part_c

    X, Y, Z = apply_head_posture(X, Y, Z)
    return fmt_grid_sheet("hair_crown", X, Y, Z, t=0.14, closed=False, smooth_angle=70)


# ---------------------------------------------------------------------------
# 3. PROMINENT ANATOMICALLY SCULPTED LINCOLN EARS
# ---------------------------------------------------------------------------

def build_ear(side=+1.0, name="ear_l"):
    """
    Prominent, sculpted Lincoln ear with slightly wider upper-mid helix flare
    so Lincoln's distinctive ears read clearly from front, back & side profiles,
    anchored seamlessly into the temple/sideburn!
    """
    R, C = 24, 24
    u = np.linspace(0.15, 1.0, R)
    v = np.linspace(-1.0, 1.0, C)
    U, V = np.meshgrid(u, v, indexing="ij")

    angle = V * math.pi * 0.78
    h_scale = 3.22 if side > 0 else 3.28
    w_scale = 1.94

    ang_mod = (
        1.0
        + 0.15 * np.sin(angle)
        - 0.08 * gauss(angle, -1.25, 0.45)
        + 0.10 * gauss(angle, -1.95, 0.48)
    )

    ey_loc = U * w_scale * ang_mod * (np.cos(angle) + 0.32)
    ez_loc = U * h_scale * ang_mod * np.sin(angle)

    # Prominent Lincoln ear flare on upper/mid helix, smoothly anchored at bottom earlobe!
    lobe_hug = 1.0 - 0.52 * smoothstep(-0.95, -2.15, angle)
    ex_loc = 0.24 + 1.46 * (U ** 0.85) * (0.68 + 0.32 * np.cos(angle * 0.55)) * lobe_hug

    helix_span = smoothstep(-1.85, -1.0, angle)
    helix = 0.32 * gauss(U, 0.86, 0.11) * helix_span
    rim_curl = -0.16 * smoothstep(0.84, 1.0, U)
    scapha = -0.22 * gauss(U, 0.67, 0.11) * smoothstep(-1.3, -0.4, angle)
    antihelix = 0.28 * gauss(U, 0.49, 0.11) * smoothstep(-1.2, -0.3, angle) * (1.0 - smoothstep(1.3, 1.9, angle))
    concha = -0.54 * gauss(U, 0.26, 0.18) * (1.0 - smoothstep(1.3, 2.1, np.abs(angle)))
    lobe = 0.22 * gauss(angle, -1.95, 0.45) * smoothstep(0.28, 0.78, U)
    # Tuck inner root, upper helix crus, AND lower inner earlobe cleanly into side of head!
    root_tuck = (
        -0.78 * (1.0 - smoothstep(0.14, 0.38, U))
        - 0.35 * smoothstep(1.8, 2.5, angle) * smoothstep(0.4, 0.9, U)
        - 0.42 * smoothstep(-1.55, -2.35, angle) * (1.0 - smoothstep(0.45, 0.92, U))
    )

    ex_loc = ex_loc + helix + rim_curl + scapha + antihelix + concha + lobe + root_tuck

    tilt = math.radians(13.0)
    ey_t = ey_loc * math.cos(tilt) + ez_loc * math.sin(tilt)
    ez_t = -ey_loc * math.sin(tilt) + ez_loc * math.cos(tilt)

    x0 = side * (6.72 if side > 0 else 6.76)
    y0 = 0.62 if side > 0 else 0.58
    z0 = 41.78 if side > 0 else 41.60

    X = x0 + side * ex_loc
    Y = y0 + ey_t
    Z = z0 + ez_t

    X, Y, Z = apply_head_posture(X, Y, Z)
    return fmt_grid_sheet(name, X, Y, Z, t=0.12, closed=False, smooth_angle=68)


# ---------------------------------------------------------------------------
# 4. TAILORED 1860s FROCK COAT, COLLAR, SNUG BOW TIE & HUGGING LAPELS
# ---------------------------------------------------------------------------

def chest_front_y(X, Z):
    """
    Shared analytical chest front surface equation so coat, vest, shirtfront,
    collar, lapels, and bow tie sit snugly with ZERO air gaps in profile!
    """
    z_slope = smoothstep(17.5, 28.5, Z)
    y_mid = -9.65 + 5.25 * (z_slope ** 1.15)
    return y_mid + 0.038 * (X ** 2)


def build_shoulders():
    R, C = 48, 96
    u = np.linspace(0.0, 1.0, R)
    th = np.linspace(-math.pi, math.pi, C, endpoint=False)
    U, TH = np.meshgrid(u, th, indexing="ij")

    cos_t = np.cos(TH)
    sin_t = np.sin(TH)

    z_trunc = 15.2 + 4.9 * (np.abs(sin_t) ** 1.6) - 0.5 * np.maximum(0.0, cos_t)

    uk = np.array([0.00, 0.12, 0.24, 0.34, 0.48, 0.64, 0.78, 0.90, 1.00])
    rx_k = np.array([4.20, 8.80, 14.0, 17.3, 18.4, 17.7, 14.2, 9.20, 5.20])
    ryf_k = np.array([4.20, 6.40, 8.80, 10.1, 10.3, 9.50, 7.60, 5.85, 4.90])
    ryb_k = np.array([4.20, 6.30, 8.50, 9.60, 9.80, 9.40, 8.30, 6.95, 5.65])

    front_m = smoothstep(-0.25, 0.35, cos_t)
    RX = lerp_table(U, uk, rx_k)
    RY = front_m * lerp_table(U, uk, ryf_k) + (1.0 - front_m) * lerp_table(U, uk, ryb_k)

    z0 = np.full_like(TH, 13.8)
    z1 = z_trunc - 0.75 * (1.0 - np.abs(sin_t) ** 1.5)
    z2 = z_trunc + 3.2 * (1.0 - 0.35 * np.abs(sin_t))
    z3 = 25.0 + 1.3 * np.maximum(0.0, -cos_t)
    z4 = 27.4 + 0.9 * np.maximum(0.0, -cos_t) - 1.0 * np.maximum(0.0, cos_t)

    w01 = smoothstep(0.00, 0.32, U)
    w12 = smoothstep(0.32, 0.56, U)
    w23 = smoothstep(0.56, 0.78, U)
    w34 = smoothstep(0.78, 1.00, U)
    Z = z0 + (z1 - z0) * w01 + (z2 - z1) * w12 + (z3 - z2) * w23 + (z4 - z3) * w34

    sq = 1.0 + 0.07 * (sin_t ** 2) * (cos_t ** 2) * smoothstep(0.25, 0.75, U)
    y_center = 0.55 + 0.75 * smoothstep(0.20, 0.95, U)

    X = RX * sq * sin_t
    Y = y_center - RY * sq * cos_t

    # Deep clean V-recess on upper front chest for shirtfront & waistcoat
    v_open_w = 1.5 + 3.1 * smoothstep(18.0, 26.8, Z)
    v_recess = smoothstep(17.8, 19.6, Z) * smoothstep(0.25, 0.75, cos_t) * np.exp(-0.5 * (X / (v_open_w + 0.25)) ** 4)
    Y += 1.65 * v_recess

    placket = 0.16 * gauss(X, 0.0, 0.32) * smoothstep(0.45, 0.85, cos_t) * smoothstep(14.8, 16.0, Z) * (1.0 - smoothstep(17.5, 18.8, Z))
    Y += placket

    drape = (
        0.13 * np.sin(X * 0.62 + Z * 0.42) * smoothstep(0.35, 0.65, U) * (1.0 - smoothstep(0.75, 0.95, U))
        + 0.12 * gauss(np.abs(X), 15.8, 1.35) * smoothstep(0.55, 0.80, U)
    )
    Y -= drape * cos_t
    X += drape * 0.35 * sin_t

    return fmt_grid_sheet("shoulders", X, Y, Z, t=0.20, closed=True, smooth_angle=62)


def build_shirt_front():
    R, C = 16, 18
    u = np.linspace(0.0, 1.0, R)
    v = np.linspace(-1.0, 1.0, C)
    U, V = np.meshgrid(u, v, indexing="ij")

    Z = 18.2 + 9.8 * U
    w = 1.6 + 3.6 * U
    X = V * w
    Y = chest_front_y(X, Z) + 0.55
    placket = -0.14 * np.exp(-0.5 * (X / 0.55) ** 4)
    stud = -0.16 * gauss2(X, Z, 0.0, 23.6, 0.28, 0.28) - 0.16 * gauss2(X, Z, 0.0, 21.0, 0.28, 0.28)
    Y += placket + stud

    return fmt_grid_sheet("shirt_front", X, Y, Z, t=0.18, closed=False, smooth_angle=55)


def build_shirt_collar():
    R, C = 14, 48
    u = np.linspace(0.0, 1.0, R)
    a = np.linspace(-2.92, 2.92, C)
    U, A = np.meshgrid(u, a, indexing="ij")
    abs_a = np.abs(A)

    z_top = 30.60 - 1.35 * smoothstep(1.2, 2.92, abs_a)
    z_bot = 27.95 - 1.50 * smoothstep(1.6, 2.92, abs_a) - 0.65 * smoothstep(2.35, 2.92, abs_a)
    Z = z_bot + U * (z_top - z_bot)

    flare = 0.72 * ((1.0 - U) ** 1.25) + 0.42 * smoothstep(2.1, 2.92, abs_a) * (1.0 - U)
    rx = 5.00 + flare
    ry = 5.18 + flare

    X = rx * np.sin(A)
    Y = 1.35 + ry * np.cos(A)  # front tips around y ~ -4.75 .. -4.95!

    return fmt_grid_sheet("collar", X, Y, Z, t=0.18, closed=False, smooth_angle=52)


def build_bowtie():
    """
    Lincoln's signature loosely tied 1860s silk bow tie — SEATED SNUGLY against
    the shirt collar and shirtfront (ZERO floating gap in side profile!) plus
    a silk neckband tucked under the collar!
    """
    parts = []

    # 1. Central knot + softly billowing bow wings (pulled snugly back to seat into collar at y ~ -4.35!)
    R, C = 16, 40
    u = np.linspace(-1.0, 1.0, R)
    v = np.linspace(-1.0, 1.0, C)
    U, V = np.meshgrid(u, v, indexing="ij")

    abs_v = np.abs(V)
    asym_w = 1.0 + 0.08 * (-V)
    bow_half_h = (0.44 + 0.94 * smoothstep(0.08, 0.76, abs_v) * (1.0 - 0.10 * smoothstep(0.86, 1.0, abs_v))) * asym_w

    X = 3.95 * V * (1.0 - 0.04 * (U ** 2))
    Z = 27.40 - 0.18 * (V ** 2) - 0.08 * V + U * bow_half_h

    # Curve smoothly around the front of the collar (y = -4.55 + 0.24 * X^2/3.5)!
    # Knot and wings project forward ~0.85 cm cleanly from the collar with ZERO air gap behind them!
    collar_wrap_y = -4.35 + 0.18 * (X ** 2) / 2.6
    puff = -0.78 * np.sin(abs_v * math.pi) * np.cos(U * math.pi * 0.48)
    knot_bump = -0.72 * gauss(V, 0.0, 0.17) * np.cos(U * math.pi * 0.45)
    # Tuck top & bottom edges of bow slightly back into collar/shirt so it looks solidly tied!
    edge_tuck = 0.28 * (U ** 2)
    pinch = 0.08 * np.cos(U * 4.2) * smoothstep(0.05, 0.35, abs_v) * (1.0 - smoothstep(0.65, 1.0, abs_v))

    Y = collar_wrap_y + puff + knot_bump + edge_tuck + pinch
    parts.append(fmt_grid_sheet("bowtie_wings", X, Y, Z, t=0.12, closed=False, smooth_angle=60))

    # 2. Two softly draped hanging silk ribbon tails resting flush against the shirtfront!
    for side, tname, length, splay in [(-1.0, "bowtie_tail_r", 3.55, 1.50), (+1.0, "bowtie_tail_l", 3.20, 1.25)]:
        Rt, Ct = 14, 10
        ut = np.linspace(0.0, 1.0, Rt)
        vt = np.linspace(-1.0, 1.0, Ct)
        UT, VT = np.meshgrid(ut, vt, indexing="ij")

        w_rib = 0.38 + 0.46 * (UT ** 0.85) * (1.0 - 0.10 * smoothstep(0.80, 1.0, UT))
        cx = side * (0.26 + splay * (UT ** 1.12))
        X_t = cx + VT * w_rib
        Z_t = 27.20 - length * UT - 0.12 * side * VT * smoothstep(0.65, 1.0, UT)
        # Soft silk flutter & gentle inward tip tuck so ribbon rests naturally on shirtfront!
        Y_t = chest_front_y(X_t, Z_t) + 0.18 + 0.14 * np.sin(UT * 4.2 + side) + 0.10 * (VT ** 2) * smoothstep(0.5, 1.0, UT)
        parts.append(fmt_grid_sheet(tname, X_t, Y_t, Z_t, t=0.14, closed=False, smooth_angle=58))

    return "\n".join(parts)


def build_coat_collar_and_lapels():
    """
    Crisp rolled 1860s frock coat collar + bold notched lapels smoothly hugging
    the curved chest/shoulders (no jutting corner fins!) + waistcoat V-trim.
    """
    parts = []

    # 1. Rolled Frock Coat Collar (wraps back & sides, meeting lapels cleanly!)
    R, C = 14, 44
    u = np.linspace(0.0, 1.0, R)
    a = np.linspace(-2.55, 2.55, C)
    U, A = np.meshgrid(u, a, indexing="ij")
    abs_a = np.abs(A)

    z_in = 29.45 - 1.55 * smoothstep(1.2, 2.55, abs_a)
    z_out = 27.05 - 1.35 * smoothstep(1.2, 2.55, abs_a)
    Z = z_out + U * (z_in - z_out) + 0.40 * np.sin(U * math.pi)

    rx = 5.80 + 1.45 * (1.0 - U)
    ry = 5.90 + 1.25 * (1.0 - U)
    X = rx * np.sin(A)
    Y = 1.40 + ry * np.cos(A)
    parts.append(fmt_grid_sheet("coat_collar", X, Y, Z, t=0.24, closed=False, smooth_angle=55))

    # 2. Bold Notched Left & Right Coat Lapels (hugging chest cleanly with ZERO floating corners!)
    for side, lname in [(-1.0, "lapel_r"), (+1.0, "lapel_l")]:
        Rl, Cl = 30, 12
        ul = np.linspace(0.0, 1.0, Rl)  # 0 = bottom button point -> 1 = collar seam
        vl = np.linspace(0.0, 1.0, Cl)  # 0 = inner V edge -> 1 = outer lapel edge
        UL, VL = np.meshgrid(ul, vl, indexing="ij")

        z_inner = 16.9 + 10.4 * UL
        x_inner = side * (0.30 + 4.35 * (UL ** 1.15) + 0.65 * smoothstep(0.68, 1.0, UL))

        bot_taper = smoothstep(0.0, 0.16, UL) * 0.85 + 0.15
        # Subtle crisp 1860s frock-coat notch (slightly softer peak so it hugs shoulder cleanly!)
        notch = 1.0 - 0.28 * gauss(UL, 0.86, 0.05)
        lap_w = (1.35 + 3.05 * smoothstep(0.0, 0.56, UL) * (1.0 - 0.34 * smoothstep(0.72, 1.0, UL))) * bot_taper * notch

        X = x_inner + side * VL * lap_w
        Z = z_inner - 0.42 * VL * smoothstep(0.32, 0.85, UL)

        # Hug the chest surface tightly at outer edge (VL=1) and bottom (UL=0), billowing softly across mid-lapel!
        roll = -0.46 * np.sin(VL * math.pi * 0.88) * smoothstep(0.0, 0.18, UL) - 0.12 * smoothstep(0.0, 0.14, UL)
        outer_hug = 0.48 * (VL ** 2.2) * smoothstep(0.45, 0.95, UL)  # bends outer corner back onto coat!
        bot_tuck = 0.35 * (1.0 - smoothstep(0.0, 0.14, UL))
        Y = chest_front_y(X, Z) + roll + outer_hug + bot_tuck
        parts.append(fmt_grid_sheet(lname, X, Y, Z, t=0.22, closed=False, smooth_angle=52))

    # 3. Inner Waistcoat (Vest) V-edges
    for side, vname in [(-1.0, "vest_r"), (+1.0, "vest_l")]:
        Rv, Cv = 16, 8
        uv = np.linspace(0.0, 1.0, Rv)
        vv = np.linspace(0.0, 1.0, Cv)
        UV, VV = np.meshgrid(uv, vv, indexing="ij")

        Z = 17.5 + 8.7 * UV
        x_in = side * (0.22 + 3.30 * (UV ** 1.12))
        w_v = 1.35 * (0.35 + 0.65 * smoothstep(0.0, 0.22, UV))
        X = x_in + side * VV * w_v
        Y = chest_front_y(X, Z) + 0.22 - 0.22 * np.sin(VV * math.pi * 0.8)
        parts.append(fmt_grid_sheet(vname, X, Y, Z, t=0.18, closed=False, smooth_angle=52))

    return "\n".join(parts)


# ---------------------------------------------------------------------------
# 5. CLASSICAL TURNED MARBLE SOCLE, ARCHITECTURAL PLINTH & SIGNATURE
# ---------------------------------------------------------------------------

def build_pedestal_and_signature():
    lines = []

    lines.append("""
plinth = (
    box(18.4, 14.0, 1.3) | align(z, min, 0.0)
    | add(box(16.6, 12.4, 4.4) | align(z, min, 1.28))
    | add(box(17.6, 13.2, 1.12) | align(z, min, 5.68))
    | bevel("top_rim", 0.16, segs=1)
) | smooth(angle=30)
""".strip())

    socle_pts = [
        (0.01, 6.75),
        (5.95, 6.75),
        (5.95, 7.20),
        (5.75, 7.45),
        (5.90, 7.80),
        (5.72, 8.20),
        (5.25, 8.45),
        (5.15, 8.68),
        (4.55, 9.25),
        (4.02, 10.05),
        (3.82, 10.85),
        (3.98, 11.65),
        (4.48, 12.45),
        (4.82, 12.78),
        (4.65, 13.05),
        (5.25, 13.75),
        (5.85, 14.45),
        (5.85, 15.25),
        (0.01, 15.25),
    ]
    pts_str = ", ".join(f"({r:.3f},{z:.3f})" for r, z in socle_pts)
    lines.append(f"socle = revolve([{pts_str}], segs=64) | move(0, 0.4, 0) | smooth(angle=40)")

    lines.append(
        'signature = text3d("Gemini Neon", height=1.25, depth=0.30) '
        '| rot(90, 0, 0) | rot(0, 0, 180) | move(0, 6.16, 3.50)'
    )

    return "\n\n".join(lines) + "\n"


# ---------------------------------------------------------------------------
# MAIN GENERATOR
# ---------------------------------------------------------------------------

def main():
    out_dir = os.path.dirname(os.path.abspath(__file__))
    out_path = os.path.join(out_dir, "bust.sculta")

    sections = [
        'units("cm")',
        build_pedestal_and_signature(),
        build_shoulders(),
        build_shirt_front(),
        build_shirt_collar(),
        build_bowtie(),
        build_coat_collar_and_lapels(),
        build_head(),
        build_hair_crown(),
        build_ear(side=+1.0, name="ear_l"),
        build_ear(side=-1.0, name="ear_r"),
    ]

    with open(out_path, "w", encoding="utf-8") as f:
        f.write("\n".join(sections))

    print(f"Wrote {out_path} ({os.path.getsize(out_path):,} bytes)")


if __name__ == "__main__":
    main()
