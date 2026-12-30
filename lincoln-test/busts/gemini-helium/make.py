"""
make.py — Parametric Sculta-Pipe generator for a marble portrait bust of Abraham Lincoln (v2).
Author: Gemini Helium
Coordinate system: Z up, face looks toward -Y (front view).
  - Negative X (-X) = Lincoln's RIGHT side (viewer's left in front view). Mole is on right cheek (-X).
  - Positive X (+X) = Lincoln's LEFT side (viewer's right in front view).
Units: meters (overall height ~0.68 m, shoulder width ~0.39 m).
"""

import math
import os

OUT_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "bust.sculta")


# ---------------------------------------------------------------------------
# Math helpers
# ---------------------------------------------------------------------------

def clamp(x, lo, hi):
    return lo if x < lo else (hi if x > hi else x)


def smoothstep(edge0, edge1, x):
    t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def gauss(x, mu, sigma):
    d = (x - mu) / sigma
    return math.exp(-0.5 * d * d)


def gauss2(x, y, mux, muy, sx, sy):
    dx = (x - mux) / sx
    dy = (y - muy) / sy
    return math.exp(-0.5 * (dx * dx + dy * dy))


def gauss2_rot(x, y, mux, muy, sx, sy, angle_deg):
    a = math.radians(angle_deg)
    ca, sa = math.cos(a), math.sin(a)
    dx, dy = x - mux, y - muy
    u = (dx * ca + dy * sa) / sx
    v = (-dx * sa + dy * ca) / sy
    return math.exp(-0.5 * (u * u + v * v))


def superellipse_r(theta, ry, rx, power=2.0):
    """
    Polar radius of a superellipse when theta=0 aligns with Y axis (front/back, semi-axis ry)
    and theta=±pi/2 aligns with X axis (left/right, semi-axis rx).
    """
    c = abs(math.cos(theta))
    s = abs(math.sin(theta))
    denom = ((c / ry) ** power + (s / rx) ** power) ** (1.0 / power)
    return 1.0 / max(denom, 1e-9)


def catmull_rom(x, pts):
    """C1 Catmull-Rom interpolation over sorted (x, y) control points."""
    if x <= pts[0][0]:
        return pts[0][1]
    if x >= pts[-1][0]:
        return pts[-1][1]
    n = len(pts)
    for i in range(n - 1):
        x1, y1 = pts[i]
        x2, y2 = pts[i + 1]
        if x1 <= x <= x2:
            t = (x - x1) / max(x2 - x1, 1e-9)
            p0 = pts[max(0, i - 1)]
            p3 = pts[min(n - 1, i + 2)]
            h = x2 - x1
            m1 = h * (y2 - p0[1]) / max(x2 - p0[0], 1e-9)
            m2 = h * (p3[1] - y1) / max(p3[0] - x1, 1e-9)
            t2 = t * t
            t3 = t2 * t
            return (
                (2 * t3 - 3 * t2 + 1) * y1
                + (t3 - 2 * t2 + t) * m1
                + (-2 * t3 + 3 * t2) * y2
                + (t3 - t2) * m2
            )
    return pts[-1][1]


def fmt(v):
    return f"{v:.5f}"


def fmt_grid_sheet(name, grid, thickness=0.0008, closed=True, smooth_angle=88):
    lines = [f"{name} = sheet(["]
    for row in grid:
        pts = ",".join(f"({fmt(x)},{fmt(y)},{fmt(z)})" for (x, y, z) in row)
        lines.append(f"  [{pts}],")
    lines.append(f"], t={thickness:.5f}, closed={'true' if closed else 'false'}) | smooth(angle={smooth_angle}, weighted=true)")
    return "\n".join(lines)


def fmt_sweep(name, prof2d, path3d, scale_end=1.0, twist=0.0, smooth_angle=80):
    p_str = ",".join(f"({fmt(x)},{fmt(y)})" for (x, y) in prof2d)
    path_str = ",".join(f"({fmt(x)},{fmt(y)},{fmt(z)})" for (x, y, z) in path3d)
    return (
        f"{name} = sweep([{p_str}], [{path_str}], scale_end={scale_end:.4f}, twist={twist:.3f}) "
        f"| smooth(angle={smooth_angle}, weighted=true)"
    )


# ---------------------------------------------------------------------------
# Adaptive parameter sampling for Head/Face
# ---------------------------------------------------------------------------

def make_z_samples(m=118):
    """Pack vertical rings densely from chin (0.430) to brow (0.562)."""
    ctrl = [
        (0.00, 0.362),   # neck base tucked inside shirt collar
        (0.08, 0.415),   # upper neck -> under-chin angle
        (0.16, 0.440),   # bottom of beard / chin
        (0.30, 0.472),   # mouth & lips
        (0.45, 0.500),   # philtrum, nostrils & nose tip
        (0.60, 0.529),   # cheekbones & lower eyelids
        (0.75, 0.556),   # eyes & brow ridge
        (0.86, 0.598),   # high noble forehead
        (0.95, 0.635),   # upper cranium
        (1.00, 0.654),   # crown pole (cleanly inside hair dome)
    ]
    return [catmull_rom(i / (m - 1), ctrl) for i in range(m)]


def make_theta_samples(n=136):
    """
    theta = 0 points straight forward (-Y):
      x = r * sin(theta), y = -r * cos(theta)
      theta < 0 = Lincoln's RIGHT (-X, viewer's left)
      theta > 0 = Lincoln's LEFT  (+X, viewer's right)
    Concentrate ~66% of samples across the front face.
    """
    out = []
    for j in range(n):
        u = j / n
        s = (u - 0.5) * 2.0
        th = math.pi * (0.42 * s + 0.58 * s * abs(s) * abs(s))
        out.append(th)
    return out


# ---------------------------------------------------------------------------
# Head + Neck + Face + Beard Core Anatomy
# ---------------------------------------------------------------------------

WIDTH_PROFILE = [
    (0.362, 0.056),
    (0.390, 0.052),
    (0.415, 0.050),
    (0.432, 0.050),
    (0.450, 0.054),
    (0.472, 0.058),
    (0.494, 0.062),
    (0.516, 0.067),   # gaunt angular cheekbones
    (0.538, 0.068),
    (0.562, 0.069),   # temples slightly lean
    (0.588, 0.073),   # parietal width
    (0.614, 0.070),
    (0.636, 0.054),
    (0.649, 0.029),
    (0.654, 0.005),
]

FRONT_PROFILE = [
    (0.362, 0.048),   # throat base
    (0.395, 0.045),   # lean corded neck
    (0.416, 0.047),   # crisp submental throat angle
    (0.426, 0.077),   # under chin beard mass
    (0.436, 0.094),   # chin front edge
    (0.450, 0.090),   # mentolabial crease
    (0.466, 0.088),   # mouth plane
    (0.484, 0.088),   # upper lip / philtrum plane
    (0.502, 0.087),   # cheek / nasal base plane
    (0.522, 0.086),   # mid-face plane
    (0.542, 0.089),   # orbital rim plane
    (0.556, 0.094),   # prominent brow ridge
    (0.578, 0.091),   # lower forehead
    (0.604, 0.087),   # tall slightly sloping forehead
    (0.626, 0.074),   # curving gently into cranium
    (0.643, 0.046),
    (0.654, 0.005),
]

BACK_PROFILE = [
    (0.362, 0.074),
    (0.395, 0.066),
    (0.420, 0.062),   # nape hollow
    (0.450, 0.066),
    (0.480, 0.078),
    (0.515, 0.096),
    (0.552, 0.104),   # occiput fullest back
    (0.588, 0.102),
    (0.618, 0.086),
    (0.640, 0.054),
    (0.654, 0.005),
]

CENTER_Y_PROFILE = [
    (0.362, 0.015),
    (0.405, 0.012),
    (0.435, 0.006),
    (0.480, 0.004),
    (0.540, 0.003),
    (0.600, 0.006),
    (0.654, 0.008),
]


def eval_head_vertex(theta, z):
    rx = max(catmull_rom(z, WIDTH_PROFILE), 0.004)
    yf = max(catmull_rom(z, FRONT_PROFILE), 0.004)
    yb = max(catmull_rom(z, BACK_PROFILE), 0.004)
    yc = catmull_rom(z, CENTER_Y_PROFILE)

    st = math.sin(theta)
    ct = math.cos(theta)
    ry = yf if ct >= 0.0 else yb
    power = 2.0 + 0.35 * smoothstep(0.43, 0.50, z) * smoothstep(0.63, 0.56, z) * max(ct, 0.0)
    r_base = superellipse_r(theta, ry, rx, power)

    x0 = r_base * st
    y0 = yc - r_base * ct
    z0 = z

    pole_fade = smoothstep(0.654, 0.632, z)
    dr = 0.0
    dy_fwd = 0.0
    dx_lat = 0.0
    dz_off = 0.0

    front_mask = smoothstep(-0.05, 0.25, ct)
    ax = x0
    abs_x = abs(ax)

    # -----------------------------------------------------------------------
    # 1. Cranium / Cheekbone / Hollow Cheek Macro Planes
    # -----------------------------------------------------------------------
    if z > 0.415:
        temple_mask = gauss(z, 0.568, 0.022) * gauss(abs_x, 0.061, 0.014) * front_mask
        dr -= 0.0042 * temple_mask

        # Prominent gaunt angular cheekbones
        zyg_l = gauss2_rot(ax, z, 0.042, 0.515, 0.020, 0.012, 14)
        zyg_r = gauss2_rot(ax, z, -0.043, 0.513, 0.021, 0.012, -13)
        dy_fwd += 0.0074 * (zyg_l + zyg_r) * front_mask
        dr += 0.0038 * (zyg_l + zyg_r) * smoothstep(0.1, 0.7, abs(st))
        dy_fwd += 0.0007 * zyg_l * front_mask

        # Deeply sunken sub-zygomatic cheek hollows
        hollow_l = gauss2_rot(ax, z, 0.040, 0.484, 0.015, 0.018, 22)
        hollow_r = gauss2_rot(ax, z, -0.041, 0.483, 0.015, 0.018, -20)
        dy_fwd -= 0.0088 * (hollow_l + hollow_r) * front_mask
        dr -= 0.0052 * (hollow_l + hollow_r) * smoothstep(0.25, 0.85, abs(st))

        # High broad noble forehead bossing
        forehead_boss = gauss2(ax, z, 0.0, 0.584, 0.036, 0.020) * front_mask
        dy_fwd += 0.0034 * forehead_boss
        fe_l = gauss2(ax, z, 0.032, 0.591, 0.017, 0.015)
        fe_r = gauss2(ax, z, -0.032, 0.590, 0.017, 0.015)
        dy_fwd += 0.0022 * (fe_l + fe_r) * front_mask

        # Stern jaw corners
        gon_l = gauss2(ax, z, 0.049, 0.448, 0.014, 0.014)
        gon_r = gauss2(ax, z, -0.049, 0.448, 0.014, 0.014)
        dr += 0.0038 * (gon_l + gon_r) * smoothstep(-0.2, 0.5, ct)

    # -----------------------------------------------------------------------
    # 2. Brow Ridge, Glabella, Forehead Furrows & Eyebrows
    # -----------------------------------------------------------------------
    if front_mask > 0.01 and 0.50 < z < 0.63:
        # Subtle asymmetry: left brow (viewer's right, +X) slightly higher & more arched
        brow_z_r = 0.5485 + 0.0044 * smoothstep(0.009, 0.034, abs_x) - 0.0055 * smoothstep(0.035, 0.060, abs_x)
        brow_z_l = 0.5505 + 0.0052 * smoothstep(0.009, 0.034, abs_x) - 0.0050 * smoothstep(0.035, 0.060, abs_x)
        brow_z = brow_z_l if ax >= 0 else brow_z_r
        brow_band = gauss(z, brow_z, 0.0066) * smoothstep(0.062, 0.040, abs_x)
        dy_fwd += 0.0074 * brow_band * front_mask
        dz_off -= 0.0010 * brow_band * front_mask

        glab = gauss2(ax, z, 0.0, 0.5535, 0.012, 0.008)
        dy_fwd += 0.0038 * glab * front_mask

        # Glabellar frown furrows ("the eleven")
        frown_l = gauss2(ax, z, 0.0068, 0.556, 0.0020, 0.0090)
        frown_r = gauss2(ax, z, -0.0065, 0.556, 0.0020, 0.0090)
        dy_fwd -= 0.0024 * (frown_l + frown_r) * front_mask

        # Coarse bushy eyebrow ridges
        eb_env = smoothstep(0.008, 0.013, abs_x) * smoothstep(0.054, 0.040, abs_x)
        eb_z = brow_z - 0.0012
        eb_hair = (0.72 + 0.28 * math.sin(ax * 620.0 + z * 110.0)) * gauss(z, eb_z, 0.0034) * eb_env
        dy_fwd += 0.0025 * eb_hair * front_mask

        # Subtle authentic forehead age furrows
        fh_mask = smoothstep(0.050, 0.014, abs_x) * front_mask
        w1 = gauss(z, 0.570 + 0.0014 * math.cos(ax * 42.0), 0.0021)
        w2 = gauss(z, 0.582 + 0.0016 * math.cos(ax * 38.0), 0.0022)
        w3 = gauss(z, 0.595 + 0.0014 * math.cos(ax * 36.0), 0.0021)
        dy_fwd -= (0.0014 * w1 + 0.0012 * w2 + 0.0009 * w3) * fh_mask
        dy_fwd += 0.00045 * (gauss(z, 0.574, 0.0024) + gauss(z, 0.586, 0.0024)) * fh_mask

    # -----------------------------------------------------------------------
    # 3. Deep-Set Eyes, Expressive Opened Eyelids, Iris & Pupil
    #    (WIDE z guard so ZERO horizontal cutoff seam ever appears on cheeks!)
    # -----------------------------------------------------------------------
    if front_mask > 0.01 and 0.470 < z < 0.590:
        for side in (-1, 1):
            ex = side * 0.0305
            ez = 0.5348 if side > 0 else 0.5338
            dx = ax - ex
            dz = z - ez

            # Deep sunken eye socket under heavy brow
            orbit = gauss2(dx, dz, -side * 0.001, 0.0015, 0.0178, 0.0132)
            dy_fwd -= 0.0124 * orbit * front_mask

            # Inner canthus hollow beside nose bridge
            inner_canthus = gauss2(dx, dz, -side * 0.0135, -0.0008, 0.0055, 0.0068)
            dy_fwd -= 0.0038 * inner_canthus * front_mask

            # Eyeball sphere
            eb_r = math.sqrt((dx / 0.0112) ** 2 + (dz / 0.0108) ** 2)
            if eb_r < 1.35:
                ball = max(0.0, 1.0 - eb_r * eb_r * 0.62)
                dy_fwd += 0.0086 * ball * front_mask

            # Expressive slightly opened almond lids (outer corner droops softly)
            dxn = dx / 0.0132
            if abs(dxn) < 1.25:
                t_lid = max(0.0, 1.0 - dxn * dxn)
                lid_open_top = 0.0052 if side > 0 else 0.0047
                lid_open_bot = 0.0037
                cant_tilt = -0.0012 * (dx * side) / 0.0132
                z_top_lid = ez + cant_tilt + lid_open_top * (t_lid ** 0.72)
                z_bot_lid = ez + cant_tilt - lid_open_bot * (t_lid ** 0.78)

                # Slimmer sharper upper eyelid rim (less pillowy, more lifelike!)
                up_fold = gauss(z, z_top_lid + 0.0017, 0.0019) * smoothstep(1.18, 0.80, abs(dxn))
                dy_fwd += 0.0040 * up_fold * front_mask
                dz_off -= 0.0006 * up_fold * front_mask

                # Crisp upper eyelid shadow crease
                up_crease = gauss(z, z_top_lid + 0.0050, 0.0016) * smoothstep(1.15, 0.72, abs(dxn))
                dy_fwd -= 0.0032 * up_crease * front_mask

                # Exposed eye aperture + carved iris ring & pupil depression
                if z < z_top_lid + 0.0003 and z > z_bot_lid - 0.0003:
                    ap_in = smoothstep(1.04, 0.62, abs(dxn))
                    lash_shadow = gauss(z, z_top_lid - 0.0005, 0.0010) * ap_in
                    dy_fwd -= 0.0019 * lash_shadow * front_mask
                    ir = math.sqrt((dx) ** 2 + (dz - 0.0003) ** 2)
                    iris_ring = gauss(ir, 0.0050, 0.00080)
                    pupil_cup = gauss(ir, 0.0, 0.0021)
                    dy_fwd -= (0.0014 * iris_ring + 0.0021 * pupil_cup) * ap_in * front_mask

                # Lower lid rim + tired lower eye bag & tear-trough
                low_rim = gauss(z, z_bot_lid - 0.0015, 0.0017) * smoothstep(1.16, 0.78, abs(dxn))
                dy_fwd += 0.0028 * low_rim * front_mask
                bag = gauss(z, z_bot_lid - 0.0038, 0.0020) * smoothstep(1.12, 0.68, abs(dxn))
                dy_fwd += 0.0016 * bag * front_mask
                tear_trough = gauss(z, z_bot_lid - 0.0066, 0.0024) * smoothstep(1.20, 0.68, abs(dxn))
                dy_fwd -= 0.0032 * tear_trough * front_mask

            crows = (
                gauss2_rot(dx, dz, side * 0.0165, -0.001, 0.0055, 0.0012, side * 12)
                + gauss2_rot(dx, dz, side * 0.0155, -0.0042, 0.005, 0.0012, side * 28)
            )
            dy_fwd -= 0.0011 * crows * front_mask

    # -----------------------------------------------------------------------
    # 4. Anatomically Proportioned Lincoln Nose (WIDE z guard for seamless blend)
    # -----------------------------------------------------------------------
    if front_mask > 0.01 and 0.468 < z < 0.575:
        # Deep notch at nasion
        nasion = gauss2(ax, z, 0.0, 0.5425, 0.010, 0.0048)
        dy_fwd -= 0.0048 * nasion * front_mask

        nx = ax - 0.0004 * smoothstep(0.54, 0.50, z)

        # Proud, straight-to-slightly-convex bridge with a SOFT ROUNDED HUMAN TIP!
        # Peak projection ~0.025m (+0.0032 tip ball = ~0.028m total beyond upper lip plane)
        nose_prof = [
            (0.484, 0.0000),
            (0.488, 0.0055),
            (0.493, 0.0160),   # softer gentler curved underside
            (0.498, 0.0225),
            (0.503, 0.0246),   # rounder slightly fuller vertical apex
            (0.509, 0.0235),
            (0.517, 0.0208),   # straight-Roman noble bridge
            (0.526, 0.0174),
            (0.536, 0.0122),
            (0.544, 0.0060),
            (0.552, 0.0012),
            (0.556, 0.0000),
        ]
        proj = catmull_rom(z, nose_prof)
        bridge_w = lerp(0.0108, 0.0068, smoothstep(0.500, 0.538, z))
        side_t = abs(nx) / bridge_w
        if side_t < 2.3:
            ridge_shape = math.exp(-(side_t ** 2.2) * 0.72)
            dy_fwd += proj * ridge_shape * front_mask
            tip_hang = gauss2(nx, z, 0.0, 0.500, 0.010, 0.0072)
            dz_off -= 0.0014 * tip_hang * front_mask

        # Broad softly rounded nasal tip ball
        tip_ball = gauss2(nx, z, 0.0, 0.5015, 0.0098, 0.0074)
        dy_fwd += 0.0032 * tip_ball * front_mask

        # Columella
        col = gauss2(nx, z, 0.0, 0.4925, 0.0038, 0.0050)
        dy_fwd += 0.0048 * col * front_mask
        dz_off -= 0.0008 * col * front_mask

        # Natural rounded flared nostril wings (alae)
        for side in (-1, 1):
            ala = gauss2_rot(nx, z, side * 0.0128, 0.4975, 0.0066, 0.0060, -side * 16)
            dy_fwd += 0.0088 * ala * front_mask
            dx_lat += side * 0.0030 * ala * front_mask
            ala_crease = gauss2_rot(nx, z, side * 0.0190, 0.499, 0.0026, 0.0070, -side * 22)
            dy_fwd -= 0.0030 * ala_crease * front_mask
            nostril = gauss2_rot(nx, z, side * 0.0076, 0.4918, 0.0034, 0.0024, -side * 14)
            dy_fwd -= 0.0070 * nostril * front_mask
            dz_off += 0.0012 * nostril * front_mask

        sub_nose = gauss2(nx, z, 0.0, 0.4882, 0.0155, 0.0028)
        dy_fwd -= 0.0028 * sub_nose * front_mask

    # -----------------------------------------------------------------------
    # 5. Philtrum, Wide Melancholic Shaved Lips, Nasolabial Folds & Mole
    #    (WIDE z bounds so ZERO hard horizontal cutoff line ever appears!)
    # -----------------------------------------------------------------------
    if front_mask > 0.01 and 0.415 < z < 0.545:
        for side in (-1, 1):
            if 0.450 < z < 0.510:
                t_nl = max(0.0, (0.500 - z) / 0.044)
                x_nl = side * (0.0180 + 0.0170 * (t_nl ** 0.85))
                strength = 1.12 if side < 0 else 0.96
                env = smoothstep(0.508, 0.492, z) * smoothstep(0.452, 0.466, z)
                nl_groove = gauss(ax, x_nl, 0.0034) * env
                nl_ridge = gauss(ax, x_nl + side * 0.0052, 0.0044) * env
                dy_fwd -= 0.0044 * strength * nl_groove * front_mask
                dy_fwd += 0.0021 * strength * nl_ridge * front_mask

        # Smooth full-sigma muzzle (zero edge seam at z=0.506!)
        muzzle = gauss2(ax, z, 0.0, 0.474, 0.025, 0.017)
        dy_fwd += 0.0058 * muzzle * front_mask

        phil_env = smoothstep(0.471, 0.476, z) * smoothstep(0.491, 0.486, z)
        phil_cup = gauss(ax, 0.0, 0.0032) * phil_env
        phil_cols = (gauss(ax, 0.0046, 0.0018) + gauss(ax, -0.0046, 0.0018)) * phil_env
        dy_fwd += (-0.0020 * phil_cup + 0.0014 * phil_cols) * front_mask

        mouth_w = 0.0285
        mx = ax / mouth_w
        if abs(mx) < 1.35:
            mouth_env = smoothstep(1.22, 0.82, abs(mx))
            z_part = 0.4662 - 0.0025 * (mx * mx) - 0.0005 * mx

            cupid = 0.0011 * (1.0 - gauss(ax, 0.0, 0.0035)) * gauss(ax, 0.0, 0.011)
            up_lip = gauss(z, z_part + 0.0038 + cupid, 0.0026) * mouth_env
            dy_fwd += 0.0054 * up_lip * front_mask
            dz_off -= 0.0005 * up_lip * front_mask

            up_ver = gauss(z, z_part + 0.0066 + cupid, 0.0012) * smoothstep(0.95, 0.4, abs(mx))
            dy_fwd += 0.0013 * up_ver * front_mask

            part_groove = gauss(z, z_part, 0.0015) * smoothstep(1.10, 0.70, abs(mx))
            dy_fwd -= 0.0054 * part_groove * front_mask

            low_lip_env = smoothstep(1.06, 0.55, abs(mx))
            low_lip = gauss(z, z_part - 0.0045, 0.0035) * low_lip_env
            dy_fwd += 0.0068 * low_lip * front_mask

            for side in (-1, 1):
                corner = gauss2(ax, z, side * 0.0295, 0.4638, 0.0045, 0.0040)
                dy_fwd -= 0.0042 * corner * front_mask

        mento = gauss2(ax, z, 0.0, 0.4535, 0.021, 0.0038)
        dy_fwd -= 0.0054 * mento * front_mask

        # Iconic Lincoln mole on his RIGHT cheek (-X, viewer's left in front view)
        mole = gauss2(ax, z, -0.0272, 0.4832, 0.0028, 0.0025)
        dy_fwd += 0.0028 * mole * front_mask

    # -----------------------------------------------------------------------
    # 6. Organic Sculpted Trimmed Beard (NO mustache, softer feathered edge!)
    # -----------------------------------------------------------------------
    if 0.405 < z < 0.535 and ct > -0.25:
        edge_wob = 0.0038 * math.sin(ax * 135.0) + 0.0022 * math.cos(ax * 240.0)
        if abs_x < 0.023:
            beard_top = 0.451 + 0.011 * ((abs_x / 0.023) ** 2.0) + edge_wob * 0.4
        elif abs_x < 0.056:
            t_b = (abs_x - 0.023) / 0.033
            beard_top = 0.462 + 0.046 * (t_b ** 1.12) + edge_wob
        else:
            beard_top = 0.508 + 0.020 * clamp((abs_x - 0.056) / 0.016, 0.0, 1.0)

        beard_bot = 0.418 + 0.054 * smoothstep(0.030, 0.070, abs_x)

        b_top_m = smoothstep(beard_top + 0.012, beard_top - 0.011, z)
        b_bot_m = smoothstep(beard_bot - 0.007, beard_bot + 0.010, z)
        b_lat_m = smoothstep(-0.16, 0.24, ct)
        beard_mask = b_top_m * b_bot_m * b_lat_m

        if beard_mask > 0.005:
            chin_full = gauss(abs_x, 0.0, 0.031) * smoothstep(0.458, 0.432, z)
            jaw_full = smoothstep(0.502, 0.452, z) * smoothstep(0.070, 0.044, abs_x)
            base_thick = 0.0040 + 0.0056 * chin_full + 0.0036 * jaw_full

            # Rich multi-frequency curly wavy tufts
            s_dir = 1.0 if theta >= 0 else -1.0
            swirl = math.sin(z * 62.0 + theta * 7.5) + 0.5 * math.cos(z * 105.0 - theta * 12.0)
            flow1 = theta * 24.0 + s_dir * (z - 0.46) * 44.0 + 1.35 * swirl
            flow2 = theta * 42.0 - s_dir * (z - 0.46) * 26.0 + 0.9 * math.cos(z * 92.0 + theta * 9.0)
            flow3 = math.cos(theta * 13.0 + z * 48.0)
            lock_tex = 0.0017 * math.sin(flow1) + 0.0009 * math.sin(flow2) + 0.0013 * flow3

            dr += (base_thick + lock_tex) * beard_mask
            # Pull chin slightly softer back so profile reads noble squared Lincoln (not Habsburg!)
            dy_fwd += (0.0016 * chin_full + 0.0007 * math.sin(flow1) * chin_full) * beard_mask
            dz_off -= (0.0042 * chin_full + 0.0011 * (0.5 + 0.5 * math.sin(flow1)) * chin_full) * beard_mask

            under_shadow = smoothstep(beard_bot + 0.001, beard_bot - 0.012, z) * b_lat_m
            dr -= 0.0026 * under_shadow * smoothstep(0.40, 0.42, z)

    # -----------------------------------------------------------------------
    # 7. Lean Corded Neck Anatomy
    # -----------------------------------------------------------------------
    if z < 0.432:
        neck_m = smoothstep(0.432, 0.415, z)
        adam = gauss2(ax, z, 0.0, 0.404, 0.0085, 0.009) * front_mask
        dy_fwd += 0.0044 * adam * neck_m

        for side in (-1, 1):
            t_scm = (0.428 - z) / 0.064
            scm_x = side * (0.043 - 0.028 * clamp(t_scm, 0.0, 1.0))
            scm = gauss(ax, scm_x, 0.0072) * smoothstep(0.0, 0.4, ct)
            dy_fwd += 0.0034 * scm * neck_m

        hollow_t = gauss2(ax, z, 0.0, 0.376, 0.012, 0.010) * front_mask
        dy_fwd -= 0.0035 * hollow_t * neck_m

    x_out = x0 + dr * st + dx_lat
    y_out = y0 - dr * ct - dy_fwd * front_mask
    z_out = z0 + dz_off * pole_fade
    return (x_out, y_out, z_out)


# ---------------------------------------------------------------------------
# Smooth Spherical-Dome Sculpted Hair (NO pumpkin shelf, NO nipple, reveals ears!)
# ---------------------------------------------------------------------------

def make_hair_grid(m=52, n=108):
    """
    True smooth spherical/ellipsoidal hair mass enveloping the ENTIRE cranium
    cleanly (10-14mm proud of skull everywhere -> ZERO bald spot or skull poke-through!),
    sweeping proudly across the high forehead from Lincoln's right-side part (-X) toward (+X),
    arching cleanly OVER & BEHIND both ears, and tapering smoothly down onto the nape.
    """
    cx, cy, cz = 0.0, 0.009, 0.558
    base_rx = 0.083
    base_ry_f = 0.099
    base_ry_b = 0.112
    base_rz = 0.112

    grid = []
    for i in range(m):
        v = i / (m - 1)  # 0 = lower hairline edge, 1 = near crown apex
        row = []
        for j in range(n):
            theta = ((j / n) - 0.5) * 2.0 * math.pi  # 0 front (-Y), ±pi back (+Y)
            ct = math.cos(theta)
            st = math.sin(theta)
            abs_th = abs(theta)

            # Hairline elevation angle phi_low(theta) around center cz=0.558:
            # - Forehead (|th| < 0.72): noble high hairline (phi ~ 0.39 rad -> z ~ 0.600)
            #   with natural part dip on viewer's left (-X, th ≈ -0.45) and full crest lift (+X)
            # - Ear bay (|th| ~ 1.12..1.84): arched cleanly ABOVE the ear helix!
            # - Nape / back (|th| > 2.15): falls generously down neck hollow
            if abs_th < 0.74:
                part_dip = -0.09 * gauss(theta, -0.46, 0.20)
                sweep_lift = 0.08 * gauss(theta, 0.22, 0.36)
                temple_rec = 0.07 * gauss(abs_th, 0.66, 0.16)
                phi_low = 0.39 + part_dip + sweep_lift + temple_rec
            elif abs_th < 1.12:
                t = (abs_th - 0.74) / (1.12 - 0.74)
                phi_low = lerp(0.42, 0.16, smoothstep(0.0, 1.0, t))
            elif abs_th < 1.72:
                t = (abs_th - 1.12) / (1.72 - 1.12)
                phi_low = 0.16 - 0.05 * math.sin(t * math.pi) - 0.10 * smoothstep(0.50, 1.0, t)
            elif abs_th < 2.34:
                t = (abs_th - 1.72) / (2.34 - 1.72)
                phi_low = lerp(0.01, -0.88, smoothstep(0.0, 1.0, t))
            else:
                t = (abs_th - 2.34) / (math.pi - 2.34)
                phi_low = lerp(-0.88, -1.10, smoothstep(0.0, 1.0, t))
                phi_low += 0.04 * math.sin(theta * 11.0) * smoothstep(2.38, 2.7, abs_th)

            # Nearly closed crown apex (87.8 deg -> ~3mm hidden pole, clean watertight!)
            phi_top = math.radians(87.8)
            phi = lerp(phi_low, phi_top, v ** 0.92)
            cphi = math.cos(phi)
            sphi = math.sin(phi)

            ry = base_ry_f if ct >= 0.0 else base_ry_b
            r_horiz = superellipse_r(theta, ry, base_rx, 2.04)

            edge_tuck = smoothstep(0.0, 0.16, v)
            fade_pole = smoothstep(math.radians(88.0), math.radians(58.0), phi)

            # Full tousled 1860s Lincoln silhouette: proud crest sweeping across forehead!
            front_wave = 0.0105 * gauss(theta, 0.22, 0.50) * gauss(phi, 0.65, 0.28)
            side_full = 0.0075 * smoothstep(0.35, 1.45, abs_th) * gauss(phi, 0.35, 0.36)
            back_full = 0.0090 * smoothstep(1.65, 2.9, abs_th) * gauss(phi, -0.25, 0.45)
            part_groove = -0.0068 * gauss(theta, -0.46, 0.14) * smoothstep(0.34, 1.05, phi)

            if theta < -0.46:
                lock_u = theta * 14.0 + phi * 11.0
            else:
                lock_u = theta * 14.0 - phi * 11.0
            back_blend = smoothstep(1.6, 2.3, abs_th)
            lock_back = theta * 16.5 + 0.60 * math.sin(phi * 6.5)
            lu = lerp(lock_u, lock_back, back_blend)

            w1 = math.sin(lu + 0.48 * math.sin(phi * 8.0 + theta * 3.0))
            w2 = math.sin(lu * 2.0 + 1.1 + phi * 5.0)
            w3 = math.cos(theta * 6.5 + phi * 4.0)
            lock_disp = (0.0032 * w1 + 0.0016 * w2 + 0.0018 * w3) * edge_tuck * fade_pole

            # Gently tuck lower rim into skull so zero overhang gap exists
            tuck_in = -0.011 * (1.0 - smoothstep(0.0, 0.12, v))
            vol = (front_wave + side_full + back_full + part_groove) * edge_tuck * fade_pole + lock_disp + tuck_in

            rx_eff = (r_horiz + vol) * cphi
            rz_eff = (base_rz + vol * 0.72) * sphi

            x_out = cx + rx_eff * st
            y_out = cy - rx_eff * ct
            z_out = cz + rz_eff
            row.append((x_out, y_out, z_out))
        grid.append(row)
    return grid


# ---------------------------------------------------------------------------
# Dedicated Anatomical Ears — Clearly Visible & Framing the Head!
# ---------------------------------------------------------------------------

def make_ear_sheet(side, m=22, n=26):
    """
    Rounded, fleshy, anatomically convincing classical ears nestled snugly
    against the side of the head (lobe curves smoothly into jaw, zero hanging fin!).
    """
    grid = []
    cx = side * 0.064
    cy = 0.018
    cz = 0.533
    tilt_back = math.radians(15.0)
    flare_out = math.radians(16.0)

    for i in range(m):
        v = i / (m - 1)
        row = []
        for j in range(n):
            phi = (j / n) * 2.0 * math.pi
            cp = math.cos(phi)
            sp = math.sin(phi)
            top_bulge = 1.0 + 0.16 * sp - 0.06 * cp
            r_y = 0.020 * top_bulge
            r_z = 0.029

            rad_s = 0.20 + 0.80 * v
            u = -cp * r_y * rad_s
            w = sp * r_z * rad_s

            helix = 0.0034 * gauss(v, 0.82, 0.16) * smoothstep(-0.90, -0.25, sp)
            antihelix = 0.0022 * gauss(v, 0.50, 0.18) * smoothstep(-0.55, 0.30, sp)
            concha = -0.0024 * gauss(v, 0.20, 0.24)
            tragus = 0.0018 * gauss(phi if phi <= math.pi else phi - 2 * math.pi, 0.0, 0.55) * gauss(v, 0.45, 0.22)
            lobe = 0.0016 * smoothstep(-0.4, -0.95, sp) * gauss(v, 0.72, 0.28)

            # Soft rounded flare that smoothly tucks the lower earlobe back INTO the jaw!
            lobe_tuck = 0.0055 * smoothstep(-0.20, -0.95, sp) * smoothstep(0.25, 1.0, v)
            flare_env = math.sin(v * math.pi * 0.5) * (0.80 + 0.38 * max(0.0, -cp))
            d = 0.001 + 0.010 * flare_env * math.sin(flare_out) / 0.275
            d += helix + antihelix + concha + tragus + lobe - lobe_tuck
            if v < 0.14:
                d -= 0.004 * (1.0 - v / 0.14)

            u_t = u * math.cos(tilt_back) + w * math.sin(tilt_back)
            w_t = -u * math.sin(tilt_back) + w * math.cos(tilt_back)

            row.append((cx + side * d, cy + u_t, cz + w_t))
        grid.append(row)
    return grid


# ---------------------------------------------------------------------------
# Solid Classical Bust Torso: Frock Coat, Rounded Shoulders, Seamless Lapels & Collar!
# ---------------------------------------------------------------------------

def make_coat_sheet(m=58, n=112):
    """
    Solid museum-grade 1860s frock coat truncated cleanly into the circular marble socle
    (NO hollow arch tunnel underneath!).
    Lapels, collar fold, waistcoat V-opening, shirt front & cloth drapery are ALL carved
    seamlessly into this high-resolution marble torso!
    """
    # (v, half_width X, front_depth Y, back_depth Y)
    COAT_PROFILE = [
        (0.00, 0.088, 0.088, 0.088),   # sits solidly inside socle top (r=0.093 at z=0.205)
        (0.14, 0.104, 0.094, 0.095),
        (0.32, 0.146, 0.106, 0.106),
        (0.52, 0.184, 0.114, 0.114),   # full masculine chest & upper back
        (0.68, 0.196, 0.108, 0.110),   # rounded deltoid shoulder breadth (~0.39m total!)
        (0.80, 0.168, 0.092, 0.098),   # natural sloping male shoulders
        (0.91, 0.082, 0.064, 0.076),   # snug base of coat collar
        (1.00, 0.059, 0.055, 0.068),   # crisp turned-up collar rim meeting shirt collar snugly!
    ]

    grid = []
    for i in range(m):
        v = i / (m - 1)
        rx = catmull_rom(v, [(p[0], p[1]) for p in COAT_PROFILE])
        ry_f = catmull_rom(v, [(p[0], p[2]) for p in COAT_PROFILE])
        ry_b = catmull_rom(v, [(p[0], p[3]) for p in COAT_PROFILE])

        row = []
        for j in range(n):
            theta = ((j / n) - 0.5) * 2.0 * math.pi  # 0 front (-Y), ±pi back (+Y)
            st = math.sin(theta)
            ct = math.cos(theta)
            abs_th = abs(theta)
            abs_st = abs(st)

            # Solid bottom meets socle flush at z=0.204 (zero gap from any angle!)
            z_bot = 0.204
            # Slight downward droop over shoulder ends (classic tailored marble bust!)
            # and taller standing frock-coat collar curving gracefully up the back of the neck!
            z_top = 0.376 + 0.028 * smoothstep(0.35, -0.85, ct)
            # Subtle graceful downward shoulder curve near |st|~1 so shoulders feel relaxed, not padded
            z = lerp(z_bot, z_top, v) - 0.014 * (abs_st ** 2.0) * gauss(v, 0.72, 0.18)

            ry = ry_f if ct >= 0.0 else ry_b
            # Smooth natural rounded elliptical torso (slightly squared across upper chest only)
            power = 2.0 + 0.22 * gauss(v, 0.58, 0.22)
            r = superellipse_r(theta, ry, rx, power)

            # ------------------------------------------------------------------
            # Seamless carved V-opening, Shirt Front, Waistcoat & Rolled Lapels!
            # ------------------------------------------------------------------
            front_m = smoothstep(0.15, 0.45, ct)
            disp = 0.0

            # Center front crisp STRAIGHT tailored 1860s V-opening & lapels!
            v_start = 0.25
            if v > v_start and front_m > 0.01:
                tv = (v - v_start) / (1.0 - v_start)
                v_env = smoothstep(0.25, 0.34, v)
                # Straight crisp diagonal V-lines meeting sharply at sternum button!
                ang_shirt = 0.01 + 0.30 * tv
                ang_vest = ang_shirt + 0.095 * smoothstep(0.0, 0.20, tv)
                ang_lapel_outer = ang_vest + 0.22 * smoothstep(0.0, 0.22, tv) * smoothstep(1.06, 0.65, tv)

                in_shirt = smoothstep(ang_shirt + 0.036, ang_shirt - 0.028, abs_th) * v_env
                disp -= 0.011 * in_shirt * front_m

                on_vest = (
                    smoothstep(ang_shirt - 0.024, ang_shirt + 0.032, abs_th)
                    * smoothstep(ang_vest + 0.032, ang_vest - 0.026, abs_th)
                    * v_env
                )
                disp -= 0.004 * on_vest * front_m

                on_lapel = (
                    smoothstep(ang_vest - 0.028, ang_vest + 0.032, abs_th)
                    * smoothstep(ang_lapel_outer + 0.042, ang_lapel_outer - 0.032, abs_th)
                    * v_env
                )
                notch = -0.0028 * gauss(v, 0.74, 0.028) * gauss(abs_th, ang_lapel_outer - 0.025, 0.042)
                disp += (0.0072 * on_lapel + notch) * front_m

                outer_crease = gauss(abs_th, ang_lapel_outer + 0.010, 0.022) * smoothstep(0.30, 0.45, v) * smoothstep(0.95, 0.80, v)
                disp -= 0.0032 * outer_crease * front_m

                pleat = gauss(abs_th, 0.0, 0.024) * in_shirt
                disp += 0.0016 * pleat * front_m

            # Natural soft sculpted wool drapery folds across chest, shoulders & upper back
            f_chest = 0.0038 * math.sin(theta * 9.5 + v * 6.0) * smoothstep(0.12, 0.55, v) * smoothstep(0.92, 0.65, v) * smoothstep(0.45, 0.80, abs_th)
            f_shldr = 0.0036 * math.sin(v * 20.0 + abs_st * 4.0) * gauss(abs_st, 0.78, 0.25) * smoothstep(0.15, 0.40, v)
            f_back = 0.0035 * math.sin(theta * 8.0 + 0.4 * math.sin(v * 8.0)) * smoothstep(0.1, 0.5, -ct) * smoothstep(0.15, 0.5, v) * smoothstep(0.92, 0.62, v)
            disp += f_chest + f_shldr + f_back

            # Raised rolled back coat collar lip framing back of neck
            if v > 0.87 and ct < 0.45:
                back_collar = smoothstep(0.87, 0.94, v) * smoothstep(0.45, -0.15, ct)
                disp += 0.0095 * back_collar

            r_eff = r + disp
            yc = 0.012 + 0.006 * v
            x = r_eff * st
            y = yc - r_eff * ct
            row.append((x, y, z))
        grid.append(row)
    return grid


def make_collar_and_bowtie():
    """
    Refined, flush stiff shirt collar hugging the throat and a classic soft
    1860s silk bowtie nestled right above the recessed shirt front!
    """
    stmts = []

    # 1. Crisp turned-down stiff shirt collar wrapping snugly around throat & tucked deep into coat
    c_grid = []
    for i in range(10):
        v = i / 9.0
        row = []
        for j in range(38):
            ang = lerp(-math.radians(156), math.radians(156), j / 37.0)
            rx_c = 0.055 + 0.004 * v
            ry_c = 0.051 + 0.004 * v
            front_tip = smoothstep(0.75, 0.0, abs(ang))
            flare = 0.007 * v * front_tip
            z = 0.362 + lerp(0.0, 0.034 + 0.008 * smoothstep(0.3, 2.5, abs(ang)), v)
            x = (rx_c + flare) * math.sin(ang)
            y = 0.012 - (ry_c + flare) * math.cos(ang)
            row.append((x, y, z))
        c_grid.append(row)
    stmts.append(fmt_grid_sheet("shirt_collar", c_grid, thickness=0.0045, closed=False, smooth_angle=60))

    # 2. Classic soft sculpted 1860s silk bowtie nestled cleanly against throat/shirt front
    # Central softly rounded pinched knot
    stmts.append(
        "bowtie_knot = sphere(0.0135) | scale(1.0, 0.72, 0.85) "
        "| move(0, -0.056, 0.369) | smooth(angle=85)"
    )

    # Plump softly curving silk bow loops (closed smoothly rounded sheets, zero bar-sticks!)
    for side, tag in [(-1, "r"), (1, "l")]:
        b_grid = []
        for i in range(14):
            u = i / 13.0  # 0 = tucked into knot, 1 = wide plump outer fold
            # Width swells smoothly from pinched knot (0.008) to classic soft bow (0.017)
            half_h = lerp(0.007, 0.0165, math.sin(u * math.pi * 0.65) ** 0.75)
            # Gentle rounded pinch closure near outer end
            end_cap = math.sqrt(max(0.04, 1.0 - max(0.0, (u - 0.72) / 0.28) ** 2.0))
            half_h *= end_cap
            depth = 0.0075 * end_cap + 0.003 * math.sin(u * math.pi)
            cx = side * lerp(0.006, 0.046, u)
            cy = -0.056 + 0.011 * (u ** 1.65)  # curves naturally around the neck/shirt front!
            cz = 0.369 - 0.006 * u
            row = []
            for j in range(16):
                phi = (j / 16.0) * 2.0 * math.pi
                y = cy - depth * math.cos(phi)
                z = cz + half_h * math.sin(phi)
                row.append((cx, y, z))
            b_grid.append(row)
        stmts.append(fmt_grid_sheet(f"bowtie_loop_{tag}", b_grid, thickness=0.0012, closed=True, smooth_angle=85))

        # Short soft drooping silk ribbon tails tucked neatly above waistcoat button
        t_grid = []
        for i in range(8):
            u = i / 7.0
            cx = side * lerp(0.004, 0.017, u)
            cy = lerp(-0.057, -0.070, u)
            cz = lerp(0.362, 0.336, u)
            hw = lerp(0.0060, 0.0102, math.sin(u * math.pi * 0.65) ** 0.8)
            row = []
            for j in range(7):
                w = (j / 6.0) * 2.0 - 1.0
                # Softly curve bottom edge upward toward outer corner like silk ribbon
                dz_r = 0.0028 * (w * w) * (u ** 2.0)
                row.append((cx + w * hw, cy + 0.002 * (w * w), cz + dz_r))
            t_grid.append(row)
        stmts.append(fmt_grid_sheet(f"bowtie_tail_{tag}", t_grid, thickness=0.0034, closed=False, smooth_angle=75))

    # 3. Subtle carved waistcoat buttons down front V-seam
    for idx, (bz, by) in enumerate([(0.264, -0.088), (0.290, -0.089), (0.316, -0.085)]):
        stmts.append(
            f"vest_btn_{idx} = cyl(0.0046, 0.005, segs=16, axis=y) "
            f"| move(0, {fmt(by)}, {fmt(bz)}) | smooth(angle=65)"
        )

    return stmts


# ---------------------------------------------------------------------------
# Assemble complete bust.sculta
# ---------------------------------------------------------------------------

def build():
    lines = [
        "# Abraham Lincoln — Marble Portrait Bust (v2)",
        "# Sculpted by Gemini Helium",
        "# Z-up, face looking toward -Y (front view)",
        "",
    ]

    # 1. Head + Face + Beard + Neck
    z_vals = make_z_samples(m=118)
    th_vals = make_theta_samples(n=136)
    head_grid = [[eval_head_vertex(th, z) for th in th_vals] for z in z_vals]
    lines.append("# --- Head, Face, Beard & Neck ---")
    lines.append(fmt_grid_sheet("head", head_grid, thickness=0.0008, closed=True, smooth_angle=88))
    lines.append("")

    # 2. Smooth spherical-dome sculpted hair (reveals ears, zero shelf/nipple/pegs!)
    lines.append("# --- Swept Hair Mass ---")
    hair_grid = make_hair_grid(m=52, n=108)
    lines.append(fmt_grid_sheet("hair", hair_grid, thickness=0.0010, closed=True, smooth_angle=88))
    # Tiny flush crown seal plugging the 3mm apex hole so even top-down view is 100% solid!
    lines.append("hair_crown = sphere(0.014) | scale(1.0, 1.15, 0.55) | move(0, 0.009, 0.665) | smooth(angle=88)")
    lines.append("")

    # 3. Prominent anatomical ears
    lines.append("# --- Ears ---")
    lines.append(fmt_grid_sheet("ear_r", make_ear_sheet(-1, m=22, n=26), thickness=0.0010, closed=True, smooth_angle=85))
    lines.append(fmt_grid_sheet("ear_l", make_ear_sheet(1, m=22, n=26), thickness=0.0010, closed=True, smooth_angle=85))
    lines.append("")

    # 4. Solid frock coat torso with seamless carved lapels, vest, collar & drapery
    lines.append("# --- Solid Coat, Seamless Lapels, Collar & Bowtie ---")
    coat_grid = make_coat_sheet(m=58, n=112)
    lines.append(fmt_grid_sheet("coat", coat_grid, thickness=0.0012, closed=True, smooth_angle=85))
    lines.extend(make_collar_and_bowtie())
    lines.append("")

    # 5. Turned classical marble socle (revolve, 64 segs)
    lines.append("# --- Turned Classical Marble Socle ---")
    socle_profile = [
        (0.001, 0.088),
        (0.094, 0.088),
        (0.094, 0.097),
        (0.088, 0.101),
        (0.091, 0.107),
        (0.087, 0.114),
        (0.072, 0.120),
        (0.058, 0.132),
        (0.052, 0.148),
        (0.056, 0.164),
        (0.070, 0.178),
        (0.086, 0.188),
        (0.092, 0.194),
        (0.088, 0.199),
        (0.094, 0.205),
        (0.094, 0.214),
        (0.001, 0.214),
    ]
    sp_str = ",".join(f"({fmt(r)},{fmt(z)})" for (r, z) in socle_profile)
    lines.append(f"socle = revolve([{sp_str}], segs=64) | move(0, 0.012, 0) | smooth(angle=55, weighted=true)")
    lines.append("")

    # 6. Stepped square marble plinth (Z = 0.000 .. 0.088)
    lines.append("# --- Stepped Square Marble Plinth ---")
    lines.append("plinth_base = box(0.256, 0.256, 0.064, z0=0.0) | move(0, 0.012, 0) | bevel(top_rim, 0.005, segs=1) | smooth(angle=35)")
    lines.append("plinth_molding = box(0.236, 0.236, 0.014, z0=0.064) | move(0, 0.012, 0) | bevel(top_rim, 0.004, segs=1) | smooth(angle=35)")
    lines.append("plinth_deck = box(0.216, 0.216, 0.010, z0=0.078) | move(0, 0.012, 0) | bevel(top_rim, 0.0025, segs=1) | smooth(angle=35)")
    lines.append("")

    # 7. Required `signature` part on BACK (+Y) face of plinth_base (y = 0.140)
    lines.append("# --- Signature (hidden until voted) ---")
    lines.append(
        'signature = text3d("Gemini Helium", height=0.017, depth=0.0030) '
        "| rot(90, 0, 180) "
        "| align(y, min, 0.1396) "
        "| align(x, center, 0.0) "
        "| align(z, center, 0.032)"
    )
    lines.append("")

    with open(OUT_PATH, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    print(f"Wrote {OUT_PATH} ({os.path.getsize(OUT_PATH):,} bytes)")


if __name__ == "__main__":
    build()
