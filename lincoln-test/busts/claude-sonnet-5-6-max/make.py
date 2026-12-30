"""Writes bust.sculta: a marble portrait bust of Abraham Lincoln.

All geometry is made by Sculta. This script only computes numbers: it describes the head as an implicit
(signed distance) field, casts rays from inside it to find the surface, adds carved detail (hair, beard,
wrinkles) along the surface normal and writes the points as Sculta sheets and lofts.

Units are roughly centimetres of the living man. Z is up, the face looks toward -Y, z = 0 is the point
of the chin, y = 0 the plane through the ear canals. -X is Lincoln's right.
"""
import functools
import math
import os
import shutil
import subprocess
import sys
import tempfile

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ARGS = sys.argv[1:]
PREVIEW = '--preview' in ARGS
HEAD_ONLY = '--head' in ARGS
OUT = os.path.join(HERE, 'bust.sculta')
for a in ARGS:
    if a.startswith('--out='):
        OUT = a[6:]

HEAD_T = 0.006  # thickness of the head's shell
RNG = np.random.default_rng(1809)  # his year of birth: the same hair every run


# ---------------------------------------------------------------- signed distance helpers
def V(*a):
    return np.array(a, dtype=float)


def length(q):
    return np.sqrt(np.einsum('ij,ij->i', q, q))


def sd_sphere(p, c, r):
    return length(p - c) - r


def sd_ellipsoid(p, c, r, rx=0.0, ry=0.0, rz=0.0):
    q = p - c
    if rx or ry or rz:
        q = q @ rot_matrix(rx, ry, rz)  # inverse rotation (row vectors)
    r = np.asarray(r, dtype=float)
    k0 = length(q / r)
    k1 = length(q / (r * r))
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


def rot_matrix(rx, ry, rz):
    a, b, c = math.radians(rx), math.radians(ry), math.radians(rz)
    mx = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    my = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]])
    mz = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    return mz @ my @ mx


def sd_cone(p, a, b, r1, r2):
    """Round cone (capsule with two radii), Inigo Quilez."""
    a = np.asarray(a, float)
    b = np.asarray(b, float)
    ba = b - a
    l2 = float(ba @ ba)
    rr = r1 - r2
    a2 = l2 - rr * rr
    il2 = 1.0 / l2
    pa = p - a
    y = pa @ ba
    z = y - l2
    w = pa * l2 - ba[None, :] * y[:, None]
    x2 = np.einsum('ij,ij->i', w, w)
    y2 = y * y * l2
    z2 = z * z * l2
    k = np.sign(rr) * rr * rr * x2
    d = (np.sqrt(np.maximum(x2 * a2 * il2, 0)) + y * rr) * il2 - r1
    m1 = np.sign(z) * a2 * z2 > k
    d = np.where(m1, np.sqrt(x2 + z2) * il2 - r2, d)
    m2 = (np.sign(y) * a2 * y2 < k) & ~m1
    d = np.where(m2, np.sqrt(x2 + y2) * il2 - r1, d)
    return d


def sd_chain(p, pts, radii, k=0.0):
    """Union of round cones along a polyline."""
    d = None
    for i in range(len(pts) - 1):
        s = sd_cone(p, pts[i], pts[i + 1], radii[i], radii[i + 1])
        if d is None:
            d = s
        else:
            d = smin(d, s, k) if k else np.minimum(d, s)
    return d


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def smin_var(a, b, k):
    """smin whose blend radius changes from point to point."""
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smooth01(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- asymmetry
def warp(p):
    """Lincoln's face was not symmetrical: the left half was a little smaller and the left eye sat higher."""
    q = p.copy()
    x, z = p[:, 0], p[:, 2]
    left = smooth01(x, 0.0, 3.0)
    q[:, 0] = x * (1.0 + 0.028 * left)
    q[:, 2] = z - 0.16 * np.exp(-(((x - 3.2) / 2.2) ** 2 + ((z - 12.6) / 2.2) ** 2))
    return q


# ---------------------------------------------------------------- the face
EYE_C = V(3.15, -7.14, 12.05)


def sd_neck(p):
    # a long lean neck, slightly forward leaning
    q = p.copy()
    q[:, 1] = p[:, 1] - np.clip((p[:, 2] - 2.0) * -0.10, -0.4, 1.2)
    d = sd_cone(q, V(0, 1.2, -9.0), V(0, 1.0, 7.0), 5.25, 4.95)
    # Adam's apple
    d = smin(d, sd_ellipsoid(p, V(0, -3.95, -1.6), (0.85, 0.8, 1.15)), 0.6)
    # sterno-cleido-mastoid ridges, from behind the ear down to the collar bones
    for s in (-1, 1):
        d = smin(d, sd_chain(p, [V(s * 4.9, 1.2, 8.0), V(s * 3.95, -1.5, 1.0), V(s * 1.7, -3.7, -5.5)],
                             [1.1, 0.85, 0.6]), 1.0)
    for s in (-1, 1):
        # trapezius at the back
        d = smin(d, sd_cone(p, V(s * 1.8, 4.2, 2.0), V(s * 5.4, 3.0, -8.0), 1.5, 2.5), 1.5)
        # behind the angle of the jaw, under the ear
        d = smin(d, sd_ellipsoid(p, V(s * 3.6, 0.6, 7.6), (2.1, 3.0, 3.6)), 1.6)
    return d


def sd_skull(p):
    d = sd_ellipsoid(p, V(0, 0.7, 15.8), (7.3, 9.0, 8.15))
    # flatter, higher forehead
    d = smin(d, sd_ellipsoid(p, V(0, -3.3, 16.5), (6.0, 5.75, 5.6)), 1.6)
    # the lower forehead that carries the brows
    d = smin(d, sd_ellipsoid(p, V(0, -4.1, 14.7), (5.9, 5.0, 3.2)), 1.2)
    for s in (-1, 1):
        d = smin(d, sd_sphere(p, V(s * 2.6, -6.9, 17.0), 2.0), 1.2)  # frontal eminences
        d = smin(d, sd_ellipsoid(p, V(s * 3.9, -1.6, 12.4), (2.5, 3.6, 3.2)), 1.8)  # side of the skull
    for s in (-1, 1):
        d = smax(d, -sd_ellipsoid(p, V(s * 7.9, -5.4, 14.9), (1.6, 2.7, 2.6)), 1.4)  # hollow temples
    return d


def sd_face_base(p):
    d = sd_ellipsoid(p, V(0, -4.7, 9.2), (4.5, 4.45, 3.9))  # upper jaw
    d = smin(d, sd_ellipsoid(p, V(0, -6.65, 5.3), (3.45, 3.2, 2.7)), 1.2)  # muzzle
    for s in (-1, 1):
        d = smin(d, sd_ellipsoid(p, V(s * 2.85, -6.85, 4.85), (1.35, 1.45, 1.6)), 0.8)  # mouth corners
    # the long chin
    d = smin(d, sd_ellipsoid(p, V(0, -7.55, 1.85), (2.45, 2.1, 1.9)), 1.0)
    d = smin(d, sd_ellipsoid(p, V(0, -7.9, 6.5), (1.7, 2.0, 1.6)), 0.9)  # philtrum
    d = smin(d, sd_ellipsoid(p, V(0, -7.95, 3.6), (2.0, 1.6, 1.0)), 0.7)  # below the lower lip
    for s in (-1, 1):
        # jaw bone: chin to angle, angle up to the ear
        d = smin(d, sd_chain(p, [V(s * 1.2, -7.7, 1.55), V(s * 3.4, -5.0, 2.3), V(s * 4.75, -1.3, 4.1)],
                             [1.35, 1.2, 1.15]), 1.1)
        d = smin(d, sd_cone(p, V(s * 4.75, -1.3, 4.1), V(s * 5.25, -0.8, 9.6), 1.05, 0.95), 1.5)
        # lower cheek, kept lean
        d = smin(d, sd_ellipsoid(p, V(s * 2.9, -4.7, 5.9), (2.2, 2.9, 2.6)), 1.3)
        # flesh over the upper teeth
        d = smin(d, sd_ellipsoid(p, V(s * 2.3, -6.6, 7.3), (1.7, 2.0, 1.9)), 1.0)
    # floor of the mouth
    d = smin(d, sd_ellipsoid(p, V(0, -3.6, 3.2), (3.6, 4.0, 2.1)), 1.5)
    return d


def sd_cheekbones(p, d):
    for s in (-1, 1):
        d = smin(d, sd_ellipsoid(p, V(s * 4.45, -5.0, 10.35), (1.6, 1.85, 1.3), rz=s * 30, ry=s * 18), 1.9)
        # the arch toward the ear, mostly sunk into the side of the head
        d = smin(d, sd_chain(p, [V(s * 4.85, -4.5, 10.5), V(s * 5.55, -2.2, 10.9), V(s * 5.8, -0.2, 11.1)],
                             [0.7, 0.55, 0.45]), 1.9)
        d = smin(d, sd_cone(p, V(s * 5.0, -2.5, 9.4), V(s * 4.6, -2.3, 4.7), 0.85, 0.8), 1.4)
    for s in (-1, 1):
        d = smin(d, sd_chain(p, [V(s * 4.45, -4.7, 8.7), V(s * 4.1, -5.5, 6.5), V(s * 3.5, -5.95, 4.6)],
                             [0.95, 0.9, 0.85]), 2.0)
    # the chewing muscle: the face turns the corner into the side of the head instead of dropping off a cliff
    for s in (-1, 1):
        d = smin(d, sd_chain(p, [V(s * 4.45, -3.5, 8.9), V(s * 4.5, -3.85, 6.2), V(s * 3.95, -4.45, 3.7)],
                             [1.2, 1.3, 1.1]), 1.7)
    for s in (-1, 1):
        d = smin(d, sd_chain(p, [V(s * 4.1, -4.45, 8.5), V(s * 4.1, -4.6, 6.6), V(s * 3.75, -5.0, 4.5)],
                             [1.05, 1.15, 1.0]), 1.3)
    # hollow cheeks under the cheek bones
    for s in (-1, 1):
        d = smax(d, -sd_ellipsoid(p, V(s * 6.9, -6.3, 6.6), (1.5, 2.2, 1.9), rz=s * 30), 2.0)
    return d


def sd_brow_and_sockets(p, d):
    # eye sockets: deep, so the brow shades them
    for s in (-1, 1):
        d = smax(d, -sd_ellipsoid(p, V(s * 3.15, -9.35, 12.05), (2.05, 1.8, 1.32)), 0.6)
    # heavy brow ridge
    for s in (-1, 1):
        d = smin(d, sd_cone(p, V(s * 3.3, -7.55, 14.3), V(s * 5.1, -5.7, 13.7), 1.2, 1.1), 1.1)
        d = smin(d, sd_chain(p, [V(s * 0.4, -8.75, 13.55), V(s * 2.4, -9.2, 14.05), V(s * 4.15, -8.65, 14.02),
                                 V(s * 5.25, -7.1, 13.45)], [0.68, 0.78, 0.68, 0.5]), 0.9)
    d = smin(d, sd_ellipsoid(p, V(0, -8.9, 13.9), (1.15, 1.0, 0.95)), 0.8)  # glabella
    for s in (-1, 1):
        # the lower rim of the socket runs out into the cheek bone
        d = smin(d, sd_chain(p, [V(s * 1.55, -8.45, 10.9), V(s * 3.2, -8.2, 10.55), V(s * 4.5, -7.0, 10.75)],
                             [0.35, 0.45, 0.5]), 1.3)
    return d


def sd_nose_form(p):
    n = sd_chain(p, [V(0, -8.7, 12.55), V(0, -9.78, 11.15), V(0, -10.38, 10.15), V(0, -10.95, 8.85)],
                 [0.4, 0.7, 0.8, 0.92])
    n = smin(n, sd_ellipsoid(p, V(0, -10.95, 8.5), (1.05, 1.02, 0.95)), 0.45)  # tip
    for s in (-1, 1):
        n = smin(n, sd_ellipsoid(p, V(s * 1.32, -9.95, 8.10), (0.86, 1.0, 0.76)), 0.40)  # wings
        n = smin(n, sd_cone(p, V(s * 0.3, -8.7, 11.6), V(s * 0.95, -9.55, 8.8), 0.52, 0.68), 0.8)
    n = smin(n, sd_cone(p, V(0, -10.8, 7.95), V(0, -9.3, 7.75), 0.52, 0.55), 0.3)
    return n


def sd_nostrils(p, d):
    for s in (-1, 1):
        d = smax(d, -sd_ellipsoid(p, V(s * 0.74, -10.3, 7.30), (0.46, 0.74, 0.40), rz=s * 18), 0.14)
    return d


def sd_mouth(p, d):
    # dip under the lower lip
    d = smax(d, -sd_chain(p, [V(-1.7, -10.0, 3.15), V(0, -10.3, 3.2), V(1.7, -10.0, 3.15)],
                          [0.45, 0.58, 0.45]), 0.7)
    # philtrum
    d = smax(d, -sd_cone(p, V(0, -10.1, 7.2), V(0, -10.0, 5.45), 0.28, 0.42), 0.45)
    return d






def sd_head_core(p, nose=False):
    """Skin only: no hair, no beard."""
    d = sd_skull(p)
    d = smin(d, sd_face_base(p), 1.4)
    d = sd_cheekbones(p, d)
    d = smin_var(d, sd_neck(p), 1.1 + 2.4 * smooth01(p[:, 1], 1.5, 4.5))
    d = sd_brow_and_sockets(p, d)
    d = smin(d, sd_cone(p, V(0, -8.55, 13.25), V(0, -9.0, 11.75), 0.55, 0.6), 0.7)  # root of the nose
    for s in (-1, 1):
        # soft flesh the eyelids grow out of, kept behind the eyeball
        d = smin(d, sd_ellipsoid(p, V(s * EYE_C[0], EYE_C[1], EYE_C[2] + 0.05), (1.75, 0.95, 1.12)), 0.55)
    d = sd_mouth(p, d)
    if nose:
        d = sd_nostrils(p, smin(d, sd_nose_form(p), 0.55))
    return d


# ---------------------------------------------------------------- hair and beard volumes
def azimuth(p):
    """0 at the front, +90 on his left (+x), 180 at the back."""
    return np.degrees(np.arctan2(p[:, 0], -(p[:, 1] - 1.0)))


def interp_sym(theta_deg, table):
    xs = np.array([t[0] for t in table], float)
    ys = np.array([t[1] for t in table], float)
    return np.interp(np.abs(theta_deg), xs, ys)


HAIRLINE_R = [(0, 19.0), (12, 19.25), (24, 19.9), (34, 20.35), (44, 19.6), (52, 18.0), (60, 16.0), (66, 14.6),
              (70, 11.6), (73, 9.3), (79, 9.0), (82, 11.5), (85, 14.4), (96, 15.4), (108, 14.6), (115, 11.0),
              (126, 8.4), (150, 5.9), (166, 6.5), (180, 6.7)]


def hairline(theta):
    z = interp_sym(theta, HAIRLINE_R)
    # the tuft swept across the forehead
    z = z - 0.55 * np.exp(-(((theta + 13) / 10.0) ** 2)) + 0.20 * np.exp(-(((theta - 30) / 4.5) ** 2))
    # ragged edge
    t = np.radians(theta)
    z = z + (0.16 * np.sin(26 * t) + 0.09 * np.sin(65 * t + 1.0)) * (1 - 0.7 * smooth01(np.abs(theta), 100, 140))
    return z


def above_hairline(q, theta):
    # how far a point lies above the hairline, measured across the line rather than straight up, so that the
    # steep runs of it (the sideburns) get as soft an edge as the level ones
    r = np.maximum(np.hypot(q[:, 0], q[:, 1] - 1.0), 1.0)
    slope = (hairline(theta + 1.5) - hairline(theta - 1.5)) / (r * math.radians(3.0))
    rise = q[:, 2] - hairline(theta)
    # only near the line itself: far above it the steepness of the line means nothing
    far = smooth01(rise, 1.5, 4.0)
    return rise / np.sqrt(1 + slope ** 2) * (1 - far) + rise * far


def hair_thickness(p, theta):
    at = np.abs(theta)
    z = p[:, 2]
    t = interp_sym(theta, [(0, 0.95), (30, 0.8), (60, 0.62), (72, 0.42), (80, 0.48), (90, 1.05), (115, 1.3),
                           (150, 1.15), (180, 1.05)])
    # fuller on top and over the ears, with a swept mass in front
    t = t + 0.55 * smooth01(z, 19.5, 23.0) * (1 - 0.3 * smooth01(at, 90, 160))
    t = t + 0.55 * np.exp(-(((theta + 16) / 20.0) ** 2) - (((z - 20.2) / 1.6) ** 2))
    t = t + 0.45 * np.exp(-(((at - 108) / 24.0) ** 2) - (((z - 14.5) / 3.0) ** 2))
    t = t + 0.30 * np.exp(-(((theta - 55) / 22.0) ** 2) - (((z - 20.5) / 2.2) ** 2))
    # thins toward the nape
    t = t * (0.55 + 0.45 * smooth01(z, 6.0, 11.0))
    # the azimuth means nothing right on top of the head: settle on one thickness there
    rho = np.hypot(p[:, 0], p[:, 1] - 1.0)
    crown = (1 - smooth01(rho, 0.6, 5.0)) * smooth01(z, 21.0, 23.0)
    t = t * (1 - crown) + 1.42 * crown
    # large rolling masses, so the outline is not a helmet
    a = np.radians(theta)
    t = t + 0.2 * np.sin(5 * a + z * 0.62) * np.sin(z * 0.43 + 2 * a + 1.0) * smooth01(z, 8.0, 13.0) * (1 - crown)
    # the side parting on his left
    part = np.exp(-((p[:, 0] - 3.25) / 0.55) ** 2) * smooth01(z, 19.2, 20.6) * (1 - smooth01(p[:, 1], 2.0, 6.0))
    t = t * (1 - 0.4 * part)
    return t


BEARD_TOP = [(0, 3.45), (8, 3.42), (14, 3.25), (19, 3.5), (23, 3.95), (29, 4.15), (38, 4.5), (48, 5.4),
             (57, 6.6), (66, 8.2), (72, 10.2), (80, 10.6), (90, 10.0)]
BEARD_BOTTOM = [(0, -2.6), (20, -2.4), (36, -1.2), (50, 0.4), (62, 2.3), (72, 3.9), (80, 7.8), (90, 9.5)]


def beard_edges(theta):
    top = interp_sym(theta, BEARD_TOP) + 0.10 * np.sin(theta * 0.33 + 0.4) + 0.05 * np.sin(theta * 0.7)
    bot = interp_sym(theta, BEARD_BOTTOM) + 0.16 * np.sin(theta * 0.2) + 0.07 * np.sin(theta * 0.45 + 2.0)
    return top, bot


def beard_thickness(p, theta):
    at = np.abs(theta)
    t = interp_sym(theta, [(0, 1.1), (14, 1.08), (30, 0.98), (50, 0.9), (66, 0.78), (74, 0.46), (90, 0.2)])
    z = p[:, 2]
    # thinner just under the lip and along the top edge, full below the chin
    t = t * (0.55 + 0.45 * smooth01(-z, -3.4, -1.0))
    return t


def sd_head(p, nose=False, parts=False):
    q = warp(p)
    core = sd_head_core(q, nose)
    theta = azimuth(q)
    # hair: the skull pushed out by the hair's thickness, kept above the hairline
    skin_for_hair = smin_var(sd_skull(q), sd_neck(q) + 0.15, 0.05 + 3.2 * smooth01(q[:, 1], 1.5, 4.5))
    skin_for_hair = smin(skin_for_hair, sd_face_base(q), 1.4)
    up = above_hairline(q, theta)
    mask_h = -up
    nape = smooth01(np.abs(theta), 105, 140)
    rise = (0.28 + 0.72 * smooth01(up, -0.1, 1.25)) * (1 - nape) + (0.04 + 0.96 * smooth01(up, -0.1, 3.6)) * nape
    hair = smax(skin_for_hair - hair_thickness(q, theta) * rise, mask_h, 0.35)
    # beard: the jaw pushed out, between its upper and lower edges, in front of the ears
    jaw = smin(sd_face_base(q), sd_neck(q), 0.7)
    top, bot = beard_edges(theta)
    mask_b = np.maximum(q[:, 2] - top, bot - q[:, 2])
    mask_b = np.maximum(mask_b, (np.abs(theta) - 79) * 0.12)
    mask_b = np.maximum(mask_b, q[:, 1] - 0.3)
    rise_b = 0.22 + 0.78 * smooth01(top - q[:, 2], -0.1, 1.1)
    bvol = jaw - beard_thickness(q, theta) * rise_b
    bvol = smin(bvol, sd_ellipsoid(q, V(0, -7.65, 0.5), (2.85, 2.35, 2.15)), 0.9)
    bvol = smin(bvol, sd_ellipsoid(q, V(0, -6.4, -0.8), (3.0, 2.6, 1.55)), 1.0)
    for s in (-1, 1):
        bvol = smin(bvol, sd_ellipsoid(q, V(s * 1.55, -7.1, -0.35), (1.75, 1.85, 1.7)), 0.8)
    beard = smax(bvol, mask_b, 0.55)
    d = smin(core, hair, 0.12)
    d = smin(d, beard, 0.12)
    # a sculptor does not undercut a beard in marble: it slopes back into the throat
    d = smin(d, sd_chain(q, [V(-2.6, -4.1, -0.9), V(0, -5.0, -1.85), V(2.6, -4.1, -0.9)], [0.75, 1.15, 0.75]), 1.1)
    if parts:
        return d, core, hair, beard
    return d


# ---------------------------------------------------------------- ray casting (used to seed the hair)
def cast(f, O, D, tmax=15.5, step=0.32, iters=15):
    n = len(O)
    lo = np.zeros(n)
    hi = np.full(n, tmax)
    found = np.zeros(n, bool)
    t = tmax
    idx = np.arange(n)
    while t > 0.2 and len(idx):
        t -= step
        d = f(O[idx] + D[idx] * t)
        inside = d < 0
        hit = idx[inside]
        lo[hit] = t
        hi[hit] = t + step
        found[hit] = True
        idx = idx[~inside]
    lo[~found] = 0.2
    hi[~found] = 0.21
    for _ in range(iters):
        mid = (lo + hi) / 2
        inside = f(O + D * mid[:, None]) < 0
        lo = np.where(inside, mid, lo)
        hi = np.where(inside, hi, mid)
    return O + D * ((lo + hi) / 2)[:, None]


# ---------------------------------------------------------------- profile tracing
# The head is cut into vertical half planes around a plumb line through it. In each one the outline of the
# solid is traced from the foot of the neck to the crown, so noses, lips and beard may overhang as they like.
AXIS_Y = 1.0
Z0, Z1 = -3.9, 27.5
R1 = 15.0


def eval_chunks(f, P, size=160000):
    out = np.empty(len(P))
    for i in range(0, len(P), size):
        out[i:i + size] = f(P[i:i + size])
    return out


def column_fields(f, theta, h):
    """F on a (radius, height) grid for every column: coarse everywhere, exact near the surface."""
    H = 3 * h
    nr = int(math.ceil(R1 / H)) * 3 + 1
    nz = int(math.ceil((Z1 - Z0) / H)) * 3 + 1
    r = np.arange(nr) * h
    z = Z0 + np.arange(nz) * h
    rc, zc = r[::3], z[::3]
    st, ct = np.sin(theta), np.cos(theta)

    RC, ZC = np.meshgrid(rc, zc)
    nc = len(theta)
    P = np.empty((nc, RC.size, 3))
    P[:, :, 0] = st[:, None] * RC.ravel()[None, :]
    P[:, :, 1] = AXIS_Y - ct[:, None] * RC.ravel()[None, :]
    P[:, :, 2] = ZC.ravel()[None, :]
    Fc = eval_chunks(f, P.reshape(-1, 3)).reshape(nc, len(zc), len(rc))

    # spread the coarse values onto the fine grid, then recompute where the surface may be
    iz = np.minimum(np.arange(nz) // 3, len(zc) - 2)
    ir = np.minimum(np.arange(nr) // 3, len(rc) - 2)
    wz = (np.arange(nz) - iz * 3) / 3.0
    wr = (np.arange(nr) - ir * 3) / 3.0
    F = ((Fc[:, iz][:, :, ir] * (1 - wr) + Fc[:, iz][:, :, ir + 1] * wr) * (1 - wz)[None, :, None]
         + (Fc[:, iz + 1][:, :, ir] * (1 - wr) + Fc[:, iz + 1][:, :, ir + 1] * wr) * wz[None, :, None])
    close = np.abs(F) < 1.15
    c_idx, z_idx, r_idx = np.nonzero(close)
    Q = np.empty((len(c_idx), 3))
    Q[:, 0] = st[c_idx] * r[r_idx]
    Q[:, 1] = AXIS_Y - ct[c_idx] * r[r_idx]
    Q[:, 2] = z[z_idx]
    F[close] = eval_chunks(f, Q)
    return F, r, z


def trace_outline(F, r, z):
    """Marching squares from the foot of the neck (bottom row) round to the plumb line at the top."""
    inside = F < 0
    nz, nr = F.shape
    row = inside[0]
    # outermost boundary on the bottom row
    k = np.nonzero(row)[0].max()
    pts = []

    def cross_r(j, i):  # crossing on the edge (j,i)-(j,i+1)
        a, b = F[j, i], F[j, i + 1]
        t = a / (a - b)
        return (r[i] + t * (r[i + 1] - r[i]), z[j])

    def cross_z(j, i):  # crossing on the edge (j,i)-(j+1,i)
        a, b = F[j, i], F[j + 1, i]
        t = a / (a - b)
        return (r[i], z[j] + t * (z[j + 1] - z[j]))

    # we walk cells; each step enters a cell through one edge and leaves through another
    j, i, entry = 0, k, 'S'
    pts.append(cross_r(0, k))
    for _ in range(20000):
        if j >= nz - 1 or i < 0 or i >= nr - 1:
            break
        c00, c10 = inside[j, i], inside[j, i + 1]
        c01, c11 = inside[j + 1, i], inside[j + 1, i + 1]
        edges = []
        if c00 != c10:
            edges.append('S')
        if c10 != c11:
            edges.append('E')
        if c01 != c11:
            edges.append('N')
        if c00 != c01:
            edges.append('W')
        if len(edges) == 4:
            centre = (F[j, i] + F[j, i + 1] + F[j + 1, i] + F[j + 1, i + 1]) / 4 < 0
            pair = {'S': 'E', 'E': 'S', 'N': 'W', 'W': 'N'} if centre == c00 else \
                   {'S': 'W', 'W': 'S', 'N': 'E', 'E': 'N'}
            out = pair[entry]
        else:
            out = [e for e in edges if e != entry][0]
        if out == 'S':
            pts.append(cross_r(j, i))
            j, entry = j - 1, 'N'
        elif out == 'N':
            pts.append(cross_r(j + 1, i))
            j, entry = j + 1, 'S'
        elif out == 'E':
            pts.append(cross_z(j, i + 1))
            i, entry = i + 1, 'W'
        else:
            pts.append(cross_z(j, i))
            if i == 0:
                break  # reached the plumb line
            i, entry = i - 1, 'E'
        if j < 0:
            break
    return np.array(pts)


def smooth_line(p, iters=3):
    p = p.copy()
    for _ in range(iters):
        p[1:-1] = 0.5 * p[1:-1] + 0.25 * (p[2:] + p[:-2])
    return p


ANCHORS = [-2.2, 2.0, 4.75, 6.3, 10.1, 15.6]


def height_density(z):
    return np.interp(z, [-6.5, -3.6, -2.4, 1.0, 2.6, 3.4, 5.8, 7.0, 9.4, 10.6, 11.2, 13.3, 14.4, 17.0, 19.0,
                         21.0, 27.5],
                     [2.2, 2.6, 5.0, 7.0, 8.0, 9.0, 9.0, 8.5, 8.0, 6.5, 7.5, 7.5, 6.5, 6.5, 7.0, 5.6, 5.0])


def column_angles(ncol):
    th = np.linspace(-180, 180, 4001)
    w = 1.0 + 0.9 * np.exp(-(th / 46.0) ** 2) + 0.3 * np.exp(-(th / 100.0) ** 4)
    c = np.concatenate([[0], np.cumsum((w[1:] + w[:-1]) / 2)])
    c /= c[-1]
    return np.radians(np.interp(np.arange(ncol) / ncol, c, th))


def surface_grid(f, ncol, nrow, h):
    theta = column_angles(ncol)
    F, r, z = column_fields(f, theta, h)
    lines, cuts, wlen = [], [], []
    for k in range(ncol):
        p = smooth_line(trace_outline(F[k], r, z), 2)
        seg = np.linalg.norm(np.diff(p, axis=0), axis=1)
        keep = np.concatenate([[True], seg > 1e-6])
        p = p[keep]
        seg = np.linalg.norm(np.diff(p, axis=0), axis=1)
        mid_z = (p[1:, 1] + p[:-1, 1]) / 2
        cw = np.concatenate([[0], np.cumsum(seg * height_density(mid_z))])
        # where the outline first climbs past each anchor height
        idx = [0.0]
        for za in ANCHORS:
            above = np.nonzero((p[1:, 1] >= za) & (p[:-1, 1] < za))[0]
            if len(above):
                i = above[0]
                t = (za - p[i, 1]) / (p[i + 1, 1] - p[i, 1])
                idx.append(cw[i] + t * (cw[i + 1] - cw[i]))
            else:
                idx.append(idx[-1])
        idx.append(cw[-1])
        lines.append((p, cw))
        cuts.append(idx)
    cuts = np.array(cuts)
    seglen = np.diff(cuts, axis=1)
    share = np.average(seglen, axis=0, weights=1 + 3 * np.exp(-(theta / 0.7) ** 2))
    n_seg = np.maximum(np.round(share / share.sum() * (nrow - 1)).astype(int), 4)
    n_seg[-1] += (nrow - 1) - n_seg.sum()

    # each outline resampled finely by arc length, with its weighted length alongside
    M = 3000
    curve = np.zeros((ncol, M, 2))
    weight = np.zeros((ncol, M))
    length_k = np.zeros(ncol)
    S = np.zeros((nrow, ncol))
    for k in range(ncol):
        p, cw = lines[k]
        arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        length_k[k] = arc[-1]
        t = np.linspace(0, arc[-1], M)
        curve[k, :, 0] = np.interp(t, arc, p[:, 0])
        curve[k, :, 1] = np.interp(t, arc, p[:, 1])
        weight[k] = np.interp(t, arc, cw)
        targets = []
        for q in range(len(n_seg)):
            targets.append(np.linspace(cuts[k, q], cuts[k, q + 1], n_seg[q], endpoint=False))
        targets = np.concatenate(targets + [[cw[-1]]])
        S[:, k] = np.interp(targets, cw, arc)
    S = align_rows(S, curve, weight, length_k, theta)
    rr, zz = sample(curve, length_k, S)
    # the last rows converge on the pole: lay them as one smooth dome so their cells stay well shaped
    top = nrow - 1
    while top > nrow // 2 and np.mean(rr[top - 1]) < 2.2:
        top -= 1
    pole = float(np.mean(zz[-1]))
    r0, z0 = rr[top - 1], zz[top - 1]
    for q in range(top, nrow):
        f = (q - top + 1) / (nrow - top)
        rr[q] = r0 + (0.2 - r0) * f
        zz[q] = z0 + (pole - z0) * (1 - (rr[q] / r0) ** 2)
    rr[-1] = 0.2  # a pin hole at the crown, capped below
    G = np.zeros((nrow, ncol, 3))
    G[:, :, 0] = np.sin(theta)[None, :] * rr
    G[:, :, 1] = AXIS_Y - np.cos(theta)[None, :] * rr
    G[:, :, 2] = zz
    return G


def sample(curve, length_k, S):
    ncol, M = curve.shape[0], curve.shape[1]
    f = np.clip(S / length_k[None, :], 0, 1) * (M - 1)
    i = np.minimum(f.astype(int), M - 2)
    w = f - i
    cols = np.arange(ncol)[None, :]
    rr = curve[cols, i, 0] * (1 - w) + curve[cols, i + 1, 0] * w
    zz = curve[cols, i, 1] * (1 - w) + curve[cols, i + 1, 1] * w
    return rr, zz


def align_rows(S, curve, weight, length_k, theta, iters=260):
    """Slides the points along their own outlines until neighbouring outlines line up, row by row."""
    ncol, M = weight.shape
    nrow = len(S)
    st, ct = np.sin(theta)[None, :], np.cos(theta)[None, :]
    step = length_k[None, :] / (M - 1)
    cols = np.arange(ncol)[None, :]
    S = S.copy()
    eps = 0.012
    ramp = np.arange(nrow)[:, None] * eps
    for it in range(iters):
        rr, zz = sample(curve, length_k, S)
        P = np.stack([st * rr, AXIS_Y - ct * rr, zz], 2)
        h = 0.05
        r1, z1 = sample(curve, length_k, np.minimum(S + h, length_k))
        r0, z0 = sample(curve, length_k, np.maximum(S - h, 0))
        T = np.stack([st * (r1 - r0), -ct * (r1 - r0), z1 - z0], 2)
        T /= np.maximum(np.linalg.norm(T, axis=2), 1e-9)[:, :, None]
        target = (np.roll(P, 1, 1) + np.roll(P, -1, 1)) / 2
        d_align = np.einsum('ijk,ijk->ij', target - P, T)
        # spacing: keep each row near the middle of its neighbours in weighted length
        f = np.clip(S / length_k, 0, 1) * (M - 1)
        i = np.minimum(f.astype(int), M - 2)
        w = f - i
        W = weight[cols, i] * (1 - w) + weight[cols, i + 1] * w
        Wm = W.copy()
        Wm[1:-1] = (W[2:] + W[:-2]) / 2
        rate = (weight[cols, i + 1] - weight[cols, i]) / step
        d_space = (Wm - W) / np.maximum(rate, 0.5)
        S_new = S + 0.55 * d_align + 0.22 * d_space
        S_new[0] = 0
        S_new[-1] = length_k
        S_new = np.maximum.accumulate(S_new - ramp, axis=0) + ramp
        S_new = np.minimum(S_new, length_k[None, :] - ramp[::-1])
        S = S_new
    return S


def normals(f, P, e=0.045):
    g = np.zeros_like(P)
    for k in range(3):
        dp = np.zeros(3)
        dp[k] = e
        g[:, k] = f(P + dp) - f(P - dp)
    return g / np.maximum(length(g), 1e-9)[:, None]


# ---------------------------------------------------------------- carving
def polyline_dist(p, pts):
    """Distance to a polyline and the fraction of the way along it at the nearest point."""
    pts = np.asarray(pts, float)
    seg = pts[1:] - pts[:-1]
    L = np.sqrt((seg ** 2).sum(1))
    cum = np.concatenate([[0], np.cumsum(L)])
    best = np.full(len(p), 1e9)
    frac = np.zeros(len(p))
    for i in range(len(seg)):
        l2 = max(L[i] ** 2, 1e-12)
        h = np.clip((p - pts[i]) @ seg[i] / l2, 0, 1)
        d = length(p - pts[i] - seg[i][None, :] * h[:, None])
        m = d < best
        best = np.where(m, d, best)
        frac = np.where(m, (cum[i] + h * L[i]) / cum[-1], frac)
    return best, frac


def near(P, pts, r):
    pts = np.asarray(pts, float)
    lo = pts.min(0) - r
    hi = pts.max(0) + r
    return np.nonzero(np.all((P >= lo) & (P <= hi), axis=1))[0]


def catmull(pts, n=6):
    pts = [np.asarray(q, float) for q in pts]
    ext = [2 * pts[0] - pts[1]] + pts + [2 * pts[-1] - pts[-2]]
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        for k in range(n):
            t = k / n
            out.append(0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(pts[-1])
    return np.array(out)


def groove(P, H, pts, width, depth, taper=0.25, ridge=0.0, ridge_off=(0, 0, 0)):
    """An incised line (depth > 0) or raised line (depth < 0) along a spline."""
    c = catmull(pts)
    idx = near(P, c, width * 3 + 0.2)
    if not len(idx):
        return
    d, s = polyline_dist(P[idx], c)
    tp = smooth01(s, 0, taper) * smooth01(1 - s, 0, taper)
    H[idx] -= depth * np.exp(-(d / width) ** 2) * tp
    if ridge:
        c2 = c + np.asarray(ridge_off, float)
        d2, s2 = polyline_dist(P[idx], c2)
        tp2 = smooth01(s2, 0, taper) * smooth01(1 - s2, 0, taper)
        H[idx] += ridge * np.exp(-(d2 / (width * 2.0)) ** 2) * tp2


def both(pts, s):
    return [V(s * q[0], q[1], q[2]) for q in pts]


def wrinkles(P, H):
    def skin(q):
        return sd_head_core(warp(q))

    def G(pts, width, depth, **kw):
        # the lines are drawn from in front and then laid on the skin, so that none of them floats
        line = catmull(pts, 3)
        groove(P, H, [project(skin, q) for q in line], width, depth, **kw)

    # forehead: three uneven lines
    G([(-4.6, -7.9, 15.25), (-2.6, -9.1, 15.5), (-0.6, -9.3, 15.25), (1.6, -9.3, 15.5), (4.3, -8.2, 15.15)],
      0.17, 0.11)
    G([(-5.0, -7.5, 16.45), (-2.8, -8.9, 16.75), (0.1, -9.3, 16.55), (2.6, -9.0, 16.8), (4.9, -7.6, 16.35)],
      0.18, 0.13)
    G([(-3.9, -8.0, 17.75), (-1.4, -8.9, 17.85), (0.9, -8.9, 17.7), (3.6, -8.2, 17.95)], 0.17, 0.085)
    # frown lines
    G([(-0.55, -10.0, 13.15), (-0.62, -10.0, 13.9), (-0.85, -9.6, 14.75)], 0.14, 0.15)
    G([(0.62, -10.0, 13.3), (0.55, -10.0, 14.0), (0.62, -9.6, 14.6)], 0.13, 0.11)
    # crease across the root of the nose
    G([(-0.8, -9.3, 12.75), (0, -9.55, 12.65), (0.8, -9.3, 12.75)], 0.12, 0.09)
    for s in (-1, 1):
        k = 1.0 if s < 0 else 0.92  # his right side the deeper carved
        # nose to mouth
        G(both([(1.95, -10.0, 8.6), (2.6, -9.7, 7.4), (3.2, -9.15, 6.0), (3.55, -8.5, 4.6)], s),
          0.24, 0.23 * k, ridge=0.1, ridge_off=(s * 0.62, 0.05, 0.14))
        # corner of the mouth downward
        G(both([(2.95, -8.7, 4.75), (3.2, -8.5, 3.8), (3.15, -8.2, 2.9)], s), 0.17, 0.17 * k)
        G(both([(2.86, -8.85, 4.85), (3.05, -8.7, 4.68)], s), 0.2, 0.14)
        # the long furrow down the lean cheek
        G(both([(4.75, -7.0, 8.7), (4.8, -6.8, 7.5), (4.45, -6.9, 6.2), (3.9, -7.2, 5.1)], s),
          0.42, 0.13 * k, ridge=0.04, ridge_off=(s * 0.7, 0.2, 0.0))
        # the groove under each eye
        G(both([(1.5, -9.0, 11.05), (2.6, -8.95, 10.62), (3.8, -8.6, 10.65), (4.6, -7.8, 11.1)], s),
          0.2, 0.09, ridge=0.035, ridge_off=(0, 0, 0.36))
        # crow's feet
        G(both([(4.95, -7.75, 12.1), (5.5, -7.0, 12.55), (5.95, -6.0, 12.75)], s), 0.12, 0.09)
        G(both([(4.95, -7.8, 11.75), (5.6, -6.95, 11.7), (6.1, -5.9, 11.55)], s), 0.12, 0.08)
        G(both([(4.85, -7.8, 11.35), (5.35, -7.1, 10.9), (5.8, -6.4, 10.45)], s), 0.12, 0.07)
        # behind the wing of the nose
        G(both([(1.35, -10.0, 9.05), (1.98, -9.85, 8.5), (2.05, -9.75, 7.9), (1.5, -9.95, 7.45)], s),
          0.14, 0.1)
        # neck cords and hollow above the collar bone
        G(both([(3.0, -3.0, 0.8), (2.2, -3.6, -2.0), (1.0, -4.3, -5.0)], s), 0.35, 0.16)
    # the nape: a shallow channel between the two muscles, and two soft folds across it
    G([(0, 5.9, 7.2), (0, 6.2, 4.5), (0, 6.3, 1.5), (0, 6.3, -0.8)], 0.55, 0.12)
    G([(-3.2, 5.4, 3.9), (-1.2, 6.2, 3.4), (1.3, 6.2, 3.5), (3.1, 5.5, 4.1)], 0.17, 0.07)
    G([(-2.7, 5.7, 2.2), (-0.6, 6.3, 1.8), (1.9, 6.1, 2.0)], 0.15, 0.05)
    # lines of the throat
    G([(-3.4, -2.8, -3.6), (-1.2, -4.1, -3.9), (1.2, -4.1, -3.8), (3.3, -2.9, -3.5)], 0.14, 0.07)
    # cleft of the chin, hidden in the beard
    G([(0, -10.9, 1.6), (0, -11.0, 0.4)], 0.3, 0.12)




def mole(P, H):
    m = V(-3.55, -8.45, 6.35)
    d = length(P - m)
    H += 0.26 * np.exp(-(d / 0.34) ** 4)


def brows(P, H, N):
    for s in (-1, 1):
        lift = 0.0 if s < 0 else 0.12
        arc = catmull([(s * 0.95, -9.85, 13.6 + lift), (s * 2.3, -10.15, 14.05 + lift), (s * 3.8, -9.75, 14.1 + lift),
                       (s * 5.2, -8.35, 13.6 + lift)], 8)
        idx = near(P, arc, 1.6)
        d, t = polyline_dist(P[idx], arc)
        env = np.exp(-(d / 0.5) ** 4) * smooth01(t, 0.0, 0.12) * smooth01(1 - t, 0.0, 0.25)
        H[idx] += 0.17 * env
        # a few chisel strokes for the hairs, slanting outward
        q = P[idx]
        phase = (q[:, 0] * s - q[:, 2] * 0.9) * 2 * math.pi / 0.85
        H[idx] += 0.05 * np.sin(phase) * env


# ---------------------------------------------------------------- locks of hair
def project(f, q, iters=6):
    q = np.array(q, float)[None, :]
    for _ in range(iters):
        d = f(q)[0]
        n = normals(f, q, 0.05)[0]
        q = q - n * d
    return q[0]


def trace_locks(f, seeds, flow, lengths, step=0.55):
    """Walks many strands over the surface at once, following the flow field."""
    n = len(seeds)
    pos = np.array(seeds, float)
    nmax = int(math.ceil(max(lengths) / step)) + 1
    paths = np.zeros((n, nmax, 3))
    for _ in range(4):
        pos -= normals(f, pos, 0.05) * f(pos)[:, None]
    paths[:, 0] = pos
    for k in range(1, nmax):
        v = flow(pos)
        nrm = normals(f, pos, 0.08)
        v = v - nrm * np.einsum('ij,ij->i', v, nrm)[:, None]
        v /= np.maximum(length(v), 1e-9)[:, None]
        pos = pos + v * step
        for _ in range(3):
            nrm = normals(f, pos, 0.05)
            pos = pos - nrm * f(pos)[:, None]
        paths[:, k] = pos
    out = []
    for i in range(n):
        m = max(3, int(round(lengths[i] / step)) + 1)
        out.append(paths[i, :m])
    return out


def lock_field(P, locks, mask_idx, widths, heights, waves, carve=True):
    """Height of the carved hair at each point: rounded locks, V-shaped valleys, a chisel line in each."""
    A = np.full(len(P), -1.0)
    sub = P[mask_idx]
    for pts, w, h, (amp, lam, ph, curl) in zip(locks, widths, heights, waves):
        c = catmull(pts, 4)
        lo = c.min(0) - w - amp - 0.3
        hi = c.max(0) + w + amp + 0.3
        inb = np.all((sub >= lo) & (sub <= hi), axis=1)
        if not inb.any():
            continue
        ids = mask_idx[inb]
        q = P[ids]
        # wave the lock sideways: shift the query point instead of the path
        seg = c[-1] - c[0]
        seg = seg / max(np.linalg.norm(seg), 1e-9)
        s_along = (q - c[0]) @ seg
        side = np.cross(seg, q.mean(0) - np.array([0, 1.0, 13.0]))
        side /= max(np.linalg.norm(side), 1e-9)
        q = q - side[None, :] * (amp * np.sin(s_along * 2 * math.pi / lam + ph))[:, None]
        d, t = polyline_dist(q, c)
        taper = smooth01(t, -0.06, 0.18) * smooth01(1 - t, -0.02, 0.45)
        wt = w * (0.45 + 0.55 * taper)
        x = np.clip(d / wt, 0, 1)
        prof = (1 - x * x) ** 0.55
        if carve:
            prof = prof * (1 - 0.34 * np.exp(-((d - 0.42 * wt) / (0.14 * w + 0.03)) ** 2))
        val = np.where(d < wt, h * prof * (0.35 + 0.65 * taper), -1.0)
        A[ids] = np.maximum(A[ids], val)
    return np.maximum(A, 0.0)


def head_flow(p):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    th = azimuth(p)
    v = np.zeros_like(p)
    # on top: swept from the parting over to his right
    top = smooth01(z, 18.3, 20.5) * (1 - smooth01(y, 3.0, 5.5))
    right = x < 3.25
    front = smooth01(-y, -1.0, 5.0)
    v_top_r = np.stack([-np.ones(len(p)), 0.55 - 0.65 * front, -0.12 * np.ones(len(p))], 1)
    v_top_l = np.stack([0.8 * np.ones(len(p)), 0.55 * np.ones(len(p)), -0.55 * np.ones(len(p))], 1)
    v_top = np.where(right[:, None], v_top_r, v_top_l)
    # sides: back and down, curling over the ear
    v_side = np.stack([0.0 * x, 0.75 * np.ones(len(p)), -0.75 * np.ones(len(p))], 1)
    # back: down
    back = smooth01(np.abs(th), 120, 160)
    v_back = np.stack([0.25 * np.sign(x), 0.0 * x, -np.ones(len(p))], 1)
    v_side = v_side * (1 - back[:, None]) + v_back * back[:, None]
    # sideburns: straight down
    sb = smooth01(np.abs(th), 58, 68) * (1 - smooth01(np.abs(th), 82, 90)) * (1 - smooth01(z, 14, 16))
    v_sb = np.stack([0.0 * x, 0.1 * np.ones(len(p)), -np.ones(len(p))], 1)
    v_side = v_side * (1 - sb[:, None]) + v_sb * sb[:, None]
    v = v_side * (1 - top[:, None]) + v_top * top[:, None]
    # behind the crown the hair falls away down the back of the head
    fall = smooth01(y, 3.0, 5.5) * smooth01(z, 17.0, 20.0)
    v_fall = np.stack([0.2 * np.sign(x), 0.8 * np.ones(len(p)), -0.8 * np.ones(len(p))], 1)
    return v * (1 - fall[:, None]) + v_fall * fall[:, None]


def beard_flow(p):
    x = p[:, 0]
    th = azimuth(p)
    v = np.stack([-0.33 * np.sign(x) * smooth01(np.abs(x), 0.3, 3.0), -0.22 * np.ones(len(p)),
                  -np.ones(len(p))], 1)
    side = smooth01(np.abs(th), 45, 70)
    v2 = np.stack([0.0 * x, -0.62 * np.ones(len(p)), -0.8 * np.ones(len(p))], 1)
    return v * (1 - side[:, None]) + v2 * side[:, None]


def beard_region(q, margin=0.0):
    th = azimuth(q)
    top, bot = beard_edges(th)
    return (q[:, 2] < top - margin) & (q[:, 2] > bot + margin) & (np.abs(th) < 80) & (q[:, 1] < 0.3)


def on_surface(targets, centres):
    """The outermost point of the head along the ray from each centre through its target."""
    targets = np.array(targets, float)
    O = np.array(centres, float)
    D = targets - O
    D /= np.maximum(length(D), 1e-9)[:, None]
    return cast(sd_head, O, D, tmax=19.0, step=0.35, iters=11)


def around(theta_deg, z, r=12.0):
    t = math.radians(theta_deg)
    return (math.sin(t) * r, AXIS_Y - math.cos(t) * r, z)


def comb_strands():
    """Seeds laid along comb lines, so that neighbouring locks run side by side instead of across each other."""
    seeds, lens, widths, heights = [], [], [], []

    def add(targets, lo, hi, width=0.95, height=0.52, way='out'):
        if way == 'up':  # targets above the head: look straight up at them
            centres = [(x, y, 13.0) for x, y, z in targets]
        elif way == 'side':
            centres = [(0.0, y, z) for x, y, z in targets]
        else:  # level rays from the axis, so the height asked for is the height got
            centres = [(0.0, AXIS_Y, z) for x, y, z in targets]
        pts = on_surface(targets, centres)
        for p in pts:
            seeds.append(p)
            lens.append(RNG.uniform(lo, hi))
            widths.append(width * RNG.uniform(0.9, 1.12))
            heights.append(height * RNG.uniform(0.82, 1.15))

    # over the ears, back and down
    for s in (-1, 1):
        add([(s * 14.0, y, 18.6) for y in np.arange(-3.8, 6.0, 1.3)], 6.0, 8.5, 0.92, 0.55, 'side')
        add([(s * 14.0, y, 15.6) for y in np.arange(0.9, 6.6, 1.3)], 4.5, 6.5, 0.92, 0.5, 'side')
        add([(s * 14.0, y, 17.0) for y in (-4.6, -3.2)], 3.5, 5.0, 0.75, 0.4, 'side')
    # low on the sides, behind the ears
    for s in (-1, 1):
        add([around(s * th, z) for th, z in ((96, 17.2), (108, 16.6), (120, 17.4), (104, 14.0), (116, 12.6))],
            4.0, 6.0, 0.95, 0.5)
    # down the back of the head
    add([around(th, 22.4) for th in range(120, 244, 13)], 6.0, 8.0, 1.05, 0.5)
    add([around(th, 19.2) for th in range(112, 252, 11)], 7.0, 9.5, 1.05, 0.55)
    add([around(th, 14.4) for th in range(118, 246, 11)], 4.5, 6.5, 1.0, 0.5)
    add([around(th, 10.6) for th in range(128, 236, 12)], 2.6, 3.8, 0.85, 0.42)
    # a few short locks curling onto the nape
    add([around(th, 8.3) for th in range(140, 224, 14)], 1.8, 2.8, 0.66, 0.26)
    # sideburns
    for s in (-1, 1):
        add([around(s * th, z) for th, z in ((72, 13.6), (79, 13.0), (71, 11.6), (78, 11.0), (72, 9.8),
                                             (68, 8.4), (75, 8.6), (66, 7.0))],
            2.8, 4.2, 0.68, 0.36, 'out')
    return (np.array(seeds), np.array(lens), np.array(widths), np.array(heights))


def top_locks():
    """The combed top, lock by lock: each leaves the side parting and sweeps over to his right and back, the first
    ones falling across the forehead as the familiar forelock."""
    paths, widths, heights, waves = [], [], [], []
    centre = V(0.0, 0.7, 14.5)

    def lock(pts, w, h, amp=0.14):
        tg = np.array([(x, y, 15.8 + 8.6 * math.sqrt(max(1 - (x / 8.4) ** 2 - ((y - 0.7) / 10.0) ** 2, 0.02)))
                       for x, y in pts])
        D = tg - centre
        D /= length(D)[:, None]
        path = cast(sd_head, np.tile(centre, (len(tg), 1)), D, tmax=19.0, step=0.35, iters=11)
        paths.append(catmull(path, 5))
        widths.append(w * RNG.uniform(0.94, 1.08))
        heights.append(h * RNG.uniform(0.85, 1.12))
        waves.append((amp * RNG.uniform(0.7, 1.3), RNG.uniform(5.5, 7.5), RNG.uniform(0, 6.28), 0))

    j = lambda: RNG.uniform(-0.25, 0.25)
    # across the forehead
    lock([(3.0, -7.4), (1.6, -8.8), (-0.4, -9.1), (-2.0, -8.7)], 0.52, 0.52, 0.1)
    lock([(3.0, -6.6), (1.2, -8.0), (-1.2, -8.3), (-3.2, -7.7), (-4.0, -6.8)], 0.6, 0.6, 0.12)
    lock([(3.0, -5.7), (1.0, -7.0), (-1.6, -7.3), (-3.8, -6.6), (-5.3, -5.2), (-5.9, -3.9)], 0.68, 0.58)
    lock([(2.9, -8.1), (2.0, -9.2), (1.0, -9.3)], 0.42, 0.4, 0.08)
    # over the top, each running further back than the one before
    for k, y0 in enumerate(np.arange(-4.7, 6.2, 1.28)):
        back = 0.55 + 0.13 * k
        lock([(3.0, y0 + j()), (1.0, y0 - 0.55 + 0.5 * back + j()), (-1.6, y0 + 1.1 * back + j()),
              (-4.0, y0 + 2.3 * back + j()), (-5.9, y0 + 3.6 * back + j()), (-6.8, y0 + 5.0 * back)], 0.93, 0.5)
    # the short side of the parting, down toward the ear
    for y0 in np.arange(-6.6, 5.8, 1.3):
        lock([(3.7, y0 + j()), (4.9, y0 + 0.5 + j()), (6.0, y0 + 1.3 + j()), (6.8, y0 + 2.6 + j())], 0.88, 0.46, 0.1)
    return paths, widths, heights, waves


def beard_locks():
    """Short curling locks in staggered rows, the way a marble beard is cut."""
    seeds = []
    row = 0
    for z in np.arange(10.2, -3.2, -1.34):
        step = 9.4
        for th in np.arange(-78 + (step / 2 if row % 2 else 0), 79, step):
            seeds.append(((th + RNG.uniform(-3.0, 3.0)), z + RNG.uniform(-0.42, 0.42)))
        row += 1
    pts = on_surface([around(th, z) for th, z in seeds], [(0.0, AXIS_Y, z) for th, z in seeds])
    keep = beard_region(warp(pts), -0.45)
    return pts[keep]


def carve_hair(P, H, N):
    q = warp(P)
    # -- head hair --
    th = azimuth(q)
    hz = hairline(th)
    inside = np.nonzero((q[:, 2] > hz - 0.15))[0]
    seeds, lens, widths, heights = comb_strands()
    # strands start a little upstream of their seed so that they cover it
    back = head_flow(seeds)
    back /= np.maximum(length(back), 1e-9)[:, None]
    starts = seeds - back * (lens * 0.18)[:, None]
    locks = trace_locks(sd_head, starts, head_flow, lens)
    # neighbours wave together
    waves = [(RNG.uniform(0.28, 0.42), RNG.uniform(4.8, 5.6), 0.75 * p[1] + 0.35 * p[2], 0) for p in seeds]
    tl, tw, th_, tv = top_locks()
    A = lock_field(P, locks, inside, widths, heights, waves, carve=False)
    # the combed locks on top keep a chisel line in them
    A = np.maximum(A, lock_field(P, tl, inside, tw, th_, tv, carve=True))
    edge = smooth01(above_hairline(q, th), -0.05, 0.55)
    sel = np.zeros(len(P))
    sel[inside] = 1
    side = smooth01(np.abs(th), 58, 66) * (1 - smooth01(np.abs(th), 82, 90)) * (1 - smooth01(q[:, 2], 13.5, 15.5))
    # the cut between the locks starts only where there are locks: at the nape the hair thins to the skin
    base = 0.22 * (1 - smooth01(np.abs(th), 105, 140) * (1 - smooth01(q[:, 2] - hz, 1.0, 3.8)))
    H += (A - base) * edge * sel * (1 - 0.25 * side)
    # -- beard --
    top, bot = beard_edges(th)
    binside = np.nonzero((q[:, 2] < top + 0.1) & (q[:, 2] > bot - 0.4) & (np.abs(th) < 82) & (q[:, 1] < 0.6))[0]
    bseeds = beard_locks()
    n = len(bseeds)
    blens = RNG.uniform(1.9, 2.5, n)
    bdir = beard_flow(bseeds)
    bdir /= np.maximum(length(bdir), 1e-9)[:, None]
    bstarts = bseeds - bdir * (blens * 0.4)[:, None]
    blocks = trace_locks(sd_head, bstarts, beard_flow, blens, step=0.4)
    bw = RNG.uniform(0.68, 0.8, n)
    bh = RNG.uniform(0.36, 0.56, n)
    bwaves = [(RNG.uniform(0.26, 0.36), RNG.uniform(2.3, 2.7),
               1.9 * p[2] + 1.1 * abs(p[0]) + RNG.uniform(-0.35, 0.35), 0) for p in bseeds]
    B = lock_field(P, blocks, binside, bw, bh, bwaves, carve=False)
    B = B ** 1.35 / 0.55 ** 0.35
    bedge = smooth01(top - q[:, 2], -0.05, 0.6) * smooth01(q[:, 2] - bot, -0.25, 0.35)
    bsel = np.zeros(len(P))
    bsel[binside] = 1
    # up the side of the face the curls give way to the combed strands of the sideburn
    bsel = bsel * (1 - 0.75 * smooth01(np.abs(th), 58, 68) * smooth01(q[:, 2], 5.5, 8.0))
    if '--nobeard' not in ARGS:
        H += (B - 0.2) * bedge * bsel


def settle_crown(P, H):
    """The columns of the grid meet at the top of the head; there the carving settles to the level of the hair
    around it, so that no star is left where they join."""
    rho = np.hypot(P[:, 0], P[:, 1] - AXIS_Y)
    ring = (P[:, 2] > 20) & (rho > 1.8) & (rho < 3.0)
    level = float(np.mean(H[ring]))
    ids = np.nonzero((P[:, 2] > 20) & (rho < 2.6))[0]
    w = smooth01(rho[ids], 0.4, 2.6)
    H[ids] = H[ids] * w + level * (1 - w)


def smooth_normals(N, iters):
    """Neighbouring points are carved in nearly the same direction, so the grid cannot fold over itself."""
    for _ in range(iters):
        avg = (np.roll(N, 1, 1) + np.roll(N, -1, 1)) / 4
        avg[1:-1] += (N[2:] + N[:-2]) / 4
        avg[0] += N[0] / 2
        avg[-1] += N[-1] / 2
        N = 0.4 * N + 0.6 * avg
        N = N / np.maximum(np.linalg.norm(N, axis=2), 1e-9)[:, :, None]
    return N


def limit_slope(G, H, k=0.85, iters=80):
    """The carving may not climb faster between neighbouring points than they are apart, or the grid folds."""
    H = H.copy()
    down = np.linalg.norm(G[1:] - G[:-1], axis=2) * k
    across = np.linalg.norm(np.roll(G, -1, 1) - G, axis=2) * k
    for _ in range(iters):
        ex = H[1:] - H[:-1]
        ex -= np.clip(ex, -down, down)
        H[:-1] += 0.3 * ex
        H[1:] -= 0.3 * ex
        ex = np.roll(H, -1, 1) - H
        ex -= np.clip(ex, -across, across)
        H += 0.3 * ex
        H -= 0.3 * np.roll(ex, 1, 1)
    return H


def shell_crossings(G, t, closed=True):
    """Asks Sculta itself for the shell it builds from this grid and returns the grid points whose faces cross."""
    nrow, ncol = G.shape[:2]
    tmp = tempfile.mkdtemp(dir=HERE)  # scratch stays beside the script
    src = os.path.join(tmp, 's.sculta')
    with open(src, 'w') as fh:
        fh.write(sheet_src('s', G, t, closed, fix=False))
    obj = os.path.join(tmp, 's.obj')
    subprocess.run('sculta eval --scene --no-strict --out "%s" "%s"' % (obj, src), shell=True,
                   capture_output=True, check=True)
    V, F = [], []
    with open(obj) as fh:
        for line in fh:
            if line.startswith('v '):
                V.append(line.split()[1:4])
            elif line.startswith('f '):
                F.append([int(a.split('/')[0]) - 1 for a in line.split()[1:]])
    shutil.rmtree(tmp, ignore_errors=True)
    V = np.array(V, float)
    F = np.array(F)
    a, b, c, d = F[:, 0], F[:, 1], F[:, 2], F[:, 3]
    short_ac = np.linalg.norm(V[a] - V[c], axis=1) <= np.linalg.norm(V[b] - V[d], axis=1)
    T1 = np.where(short_ac[:, None], np.stack([a, b, c], 1), np.stack([a, b, d], 1))
    T2 = np.where(short_ac[:, None], np.stack([a, c, d], 1), np.stack([b, c, d], 1))
    bad = folded_vertices(V, np.concatenate([T1, T2]))
    out = np.zeros(nrow * ncol, bool)
    out[np.nonzero(bad)[0] // 2] = True
    return out.reshape(nrow, ncol)


def repair(G, t, closed=True):
    """Smooths the few places where Sculta's shell would pass through itself."""
    G = G.copy()
    for it in range(40):
        G = decouple(G, t, closed)
        bad = shell_crossings(G, t, closed)
        n = int(bad.sum())
        print('repair pass', it, 'crossing points', n, file=sys.stderr)
        if not n:
            break
        for _ in range(it // 10):
            bad = bad | np.roll(bad, 1, 1) | np.roll(bad, -1, 1) | np.concatenate([bad[:1], bad[:-1]]) \
                | np.concatenate([bad[1:], bad[-1:]])
        for _ in range(3):
            avg = np.roll(G, 1, 1) + np.roll(G, -1, 1)
            avg[1:-1] += G[2:] + G[:-2]
            avg[0] += 2 * G[0]
            avg[-1] += 2 * G[-1]
            avg /= 4
            move = bad.copy()
            move[0] = move[-1] = False
            if not closed:
                move[:, 0] = move[:, -1] = False
            G[move] = 0.5 * G[move] + 0.5 * avg[move]
    return G


def build_head(ncol, nrow, h):
    G = surface_grid(sd_head, ncol, nrow, h)
    P = G.reshape(-1, 3)
    N = smooth_normals(normals(sd_head, P, 0.035).reshape(nrow, ncol, 3), 5).reshape(-1, 3)
    # on the very top everything is raised straight up: where the columns meet, the normals are not to be trusted
    top = (P[:, 2] > 20)[:, None]
    w = smooth01(np.hypot(P[:, 0], P[:, 1] - AXIS_Y), 0.6, 2.8)[:, None]
    N = np.where(top, N * w + V(0, 0, 1) * (1 - w), N)
    N /= np.maximum(length(N), 1e-9)[:, None]
    H = np.zeros(len(P))
    wrinkles(P, H)
    mole(P, H)
    brows(P, H, N)
    carve_hair(P, H, N)
    settle_crown(P, H)
    if '--nodisp' in ARGS:
        H *= 0
    H *= smooth01(P[:, 2], -2.6, -1.8)  # hidden in the collar: nothing to carve there
    H = limit_slope(G, H.reshape(nrow, ncol)).ravel()
    P = P + N * H[:, None]
    return repair(unfold(P.reshape(nrow, ncol, 3), 'head'), HEAD_T)


# ---------------------------------------------------------------- making sure the carved grid never folds
def grid_tris(nrow, ncol):
    """Both diagonals of every quad, so the test holds whichever way the quad is split."""
    idx = np.arange(nrow * ncol).reshape(nrow, ncol)
    a, b = idx[:-1], np.roll(idx, -1, 1)[:-1]
    c, d = np.roll(idx, -1, 1)[1:], idx[1:]
    a, b, c, d = a.ravel(), b.ravel(), c.ravel(), d.ravel()
    return np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1),
                           np.stack([a, b, d], 1), np.stack([b, c, d], 1)])


def seg_tri_hits(p0, p1, v0, v1, v2):
    d = p1 - p0
    e1, e2 = v1 - v0, v2 - v0
    h = np.cross(d, e2)
    a = np.einsum('ij,ij->i', e1, h)
    ok = np.abs(a) > 1e-12
    f = np.where(ok, 1.0 / np.where(ok, a, 1), 0)
    s = p0 - v0
    u = f * np.einsum('ij,ij->i', s, h)
    q = np.cross(s, e1)
    v = f * np.einsum('ij,ij->i', d, q)
    t = f * np.einsum('ij,ij->i', e2, q)
    return ok & (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6) & (t > 1e-6) & (t < 1 - 1e-6)


def folded_vertices(P, tris, cell=0.45):
    T = P[tris]
    lo, hi = T.min(1), T.max(1)
    base = lo.min(0) - 1e-3
    i0 = ((lo - base) / cell).astype(np.int64)
    i1 = ((hi - base) / cell).astype(np.int64)
    span = i1 - i0 + 1
    count = span.prod(1)
    tid = np.repeat(np.arange(len(tris)), count)
    off = np.arange(count.sum()) - np.repeat(np.cumsum(count) - count, count)
    sx, sy = span[tid, 0], span[tid, 1]
    cx = i0[tid, 0] + off % sx
    cy = i0[tid, 1] + (off // sx) % sy
    cz = i0[tid, 2] + off // (sx * sy)
    key = (cx * 100003 + cy) * 100003 + cz
    order = np.argsort(key, kind='stable')
    key, tid = key[order], tid[order]
    bad = np.zeros(len(P), bool)
    starts = np.concatenate([[0], np.nonzero(np.diff(key))[0] + 1, [len(key)]])
    sizes = np.diff(starts)
    # pairs inside each cell, gathered by cell size so it stays vectorised
    for n in np.unique(sizes):
        if n < 2:
            continue
        which = np.nonzero(sizes == n)[0]
        block = tid[starts[which][:, None] + np.arange(n)[None, :]]
        ia, ib = np.triu_indices(n, 1)
        A, B = block[:, ia].ravel(), block[:, ib].ravel()
        for k0 in range(0, len(A), 400000):
            a, b = A[k0:k0 + 400000], B[k0:k0 + 400000]
            shared = (tris[a][:, :, None] == tris[b][:, None, :]).any((1, 2))
            a, b = a[~shared], b[~shared]
            over = np.all((lo[a] <= hi[b]) & (lo[b] <= hi[a]), axis=1)
            a, b = a[over], b[over]
            if not len(a):
                continue
            hit = np.zeros(len(a), bool)
            for x, y in ((a, b), (b, a)):
                V0, V1, V2 = T[y, 0], T[y, 1], T[y, 2]
                for e in range(3):
                    hit |= seg_tri_hits(T[x, e], T[x, (e + 1) % 3], V0, V1, V2)
            bad[tris[a[hit]].ravel()] = True
            bad[tris[b[hit]].ravel()] = True
    return bad


def creased_vertices(G):
    """Cells bent back on themselves: their two halves, or two neighbouring cells, face nearly opposite ways."""
    H = np.concatenate([G, G[:, :1]], 1)
    a, b, c, d = H[:-1, :-1], H[:-1, 1:], H[1:, 1:], H[1:, :-1]

    def unit(u, v):
        n = np.cross(u, v)
        return n / np.maximum(np.linalg.norm(n, axis=2), 1e-12)[:, :, None]

    halves = [(unit(b - a, c - a), unit(c - a, d - a)), (unit(b - a, d - a), unit(c - b, d - b))]
    cell = np.zeros(a.shape[:2], bool)
    for n1, n2 in halves:
        cell |= np.einsum('ijk,ijk->ij', n1, n2) < -0.15
    mean = unit(c - a, d - b)
    across = np.einsum('ijk,ijk->ij', mean, np.roll(mean, -1, 1)) < -0.45
    cell |= across | np.roll(across, 1, 1)
    down = np.einsum('ijk,ijk->ij', mean[:-1], mean[1:]) < -0.45
    cell[:-1] |= down
    cell[1:] |= down
    bad = np.zeros(G.shape[:2], bool)
    for dj, di in ((0, 0), (0, 1), (1, 1), (1, 0)):
        rows, cols = np.nonzero(cell)
        bad[rows + dj, (cols + di) % G.shape[1]] = True
    return bad


def unfold(G, label=''):
    """Smooths away any place where the grid passes through itself, and nowhere else."""
    nrow, ncol = G.shape[:2]
    tris = grid_tris(nrow, ncol)
    G = G.copy()
    for it in range(60):
        bad = folded_vertices(G.reshape(-1, 3), tris).reshape(nrow, ncol) | creased_vertices(G)
        n = int(bad.sum())
        if not n:
            break
        grow = 1 + it // 12
        for _ in range(grow):
            bad = bad | np.roll(bad, 1, 1) | np.roll(bad, -1, 1) | np.concatenate([bad[:1], bad[:-1]]) \
                | np.concatenate([bad[1:], bad[-1:]])
        for _ in range(2):
            avg = np.roll(G, 1, 1) + np.roll(G, -1, 1)
            avg[1:-1] += G[2:] + G[:-2]
            avg[0] += 2 * G[0]
            avg[-1] += 2 * G[-1]
            avg /= 4
            move = bad.copy()
            move[0] = move[-1] = False
            G[move] = 0.4 * G[move] + 0.6 * avg[move]
    print('unfold', label, 'passes', it, 'left', n, file=sys.stderr)
    return G


def decouple(G, t, closed):
    """Sculta splits every cell of a shell along its shorter diagonal. If the two diagonals are nearly equal the
    front and back faces can be split differently and cross each other, so such cells are jostled apart."""
    G = G.copy()
    jitter = np.random.default_rng(7)
    eps = max(0.008, min(0.02, 2.5 * t))
    for _ in range(80):
        H = np.concatenate([G, G[:, :1]], 1) if closed else G
        d1 = np.linalg.norm(H[1:, 1:] - H[:-1, :-1], axis=2)
        d2 = np.linalg.norm(H[1:, :-1] - H[:-1, 1:], axis=2)
        small = np.minimum(d1, d2)
        e1, e2 = H[1:, 1:] - H[:-1, :-1], H[1:, :-1] - H[:-1, 1:]
        across = np.cross(e1, e2)
        twist = np.abs(np.einsum('ijk,ijk->ij', H[:-1, 1:] - H[:-1, :-1], across)) \
            / np.maximum(np.linalg.norm(across, axis=2), 1e-12)
        j, i = np.nonzero((np.abs(d1 - d2) < np.minimum(eps, 0.12 * small)) & (small > 0.02) & (twist > 0.35 * t))
        if not len(j):
            break
        step = jitter.normal(size=(len(j), 3))
        nrm = across[j, i] / np.maximum(np.linalg.norm(across[j, i], axis=1), 1e-12)[:, None]
        step -= nrm * np.einsum('ij,ij->i', step, nrm)[:, None]
        step *= (np.minimum(eps * 0.8, 0.12 * small[j, i]) / np.linalg.norm(step, axis=1))[:, None]
        G[j, i] += step
    return G


# ---------------------------------------------------------------- the nose, a loft of level sections
def nose_half_width(z):
    return np.interp(z, [7.0, 7.4, 7.8, 8.3, 9.0, 9.8, 10.6, 11.6, 12.3, 13.4],
                     [1.55, 1.98, 2.2, 2.18, 1.75, 1.45, 1.34, 1.08, 0.72, 0.45])


NOSE_TILT = math.radians(-17.0)  # the underside of the nose is the flat end of the loft


def nose_local(p):
    """model -> the tilted frame the nose is lofted in (x, a, b)."""
    c, s = math.cos(NOSE_TILT), math.sin(NOSE_TILT)
    return np.stack([p[:, 0], p[:, 1] * c + p[:, 2] * s, -p[:, 1] * s + p[:, 2] * c], 1)


def nose_model(q):
    c, s = math.cos(NOSE_TILT), math.sin(NOSE_TILT)
    return np.stack([q[:, 0], q[:, 1] * c - q[:, 2] * s, q[:, 1] * s + q[:, 2] * c], 1)


def face_heights(G, step=0.02):
    """The finished face as a height field: for a point (x, z) the y of the front of the head, and its slopes."""
    xs = np.arange(-4.5, 4.5 + step, step)
    zs = np.arange(4.5, 15.5 + step, step)
    Y = np.full((len(zs), len(xs)), 0.0)
    ring = np.concatenate([G, G[:, :1]], 1)
    quads = np.stack([ring[:-1, :-1], ring[:-1, 1:], ring[1:, 1:], ring[1:, :-1]], 2).reshape(-1, 4, 3)
    mid = quads.mean(1)
    quads = quads[(np.abs(mid[:, 0]) < 5.5) & (mid[:, 1] < -4) & (mid[:, 2] > 3.5) & (mid[:, 2] < 17)]
    for quad in quads:
        # Sculta splits a cell of the sheet along its shorter diagonal, and so must this
        short = np.sum((quad[0] - quad[2]) ** 2) <= np.sum((quad[1] - quad[3]) ** 2)
        for tri in ((quad[[0, 1, 2]], quad[[0, 2, 3]]) if short else (quad[[0, 1, 3]], quad[[1, 2, 3]])):
            (x0, y0, z0), (x1, y1, z1), (x2, y2, z2) = tri
            det = (x1 - x0) * (z2 - z0) - (x2 - x0) * (z1 - z0)
            if abs(det) < 1e-9:
                continue
            i0, i1 = np.searchsorted(xs, [min(x0, x1, x2), max(x0, x1, x2)])
            j0, j1 = np.searchsorted(zs, [min(z0, z1, z2), max(z0, z1, z2)])
            if i1 <= i0 or j1 <= j0:
                continue
            X, Z = np.meshgrid(xs[i0:i1], zs[j0:j1])
            u = ((X - x0) * (z2 - z0) - (x2 - x0) * (Z - z0)) / det
            v = ((x1 - x0) * (Z - z0) - (X - x0) * (z1 - z0)) / det
            y = y0 + u * (y1 - y0) + v * (y2 - y0)
            hit = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
            Y[j0:j1, i0:i1] = np.where(hit & (y < Y[j0:j1, i0:i1]), y, Y[j0:j1, i0:i1])
    gz, gx = np.gradient(Y, step)
    norm = np.sqrt(1 + np.clip(gx, -4, 4) ** 2 + np.clip(gz, -4, 4) ** 2)

    def look(x, z):
        fi = np.clip((x - xs[0]) / step, 0, len(xs) - 1.001)
        fj = np.clip((z - zs[0]) / step, 0, len(zs) - 1.001)
        i, j = fi.astype(int), fj.astype(int)
        wi, wj = fi - i, fj - j

        def bil(A):
            return (A[j, i] * (1 - wi) * (1 - wj) + A[j, i + 1] * wi * (1 - wj)
                    + A[j + 1, i] * (1 - wi) * wj + A[j + 1, i + 1] * wi * wj)

        return bil(Y), bil(norm)

    return look


def nose_solid(p, face):
    """The face as it was built, with the nose added to it: the field, and how far the nose stands proud. Toward
    the brow the nose is faded out, so that the top of the part lies exactly on the face and has no edge to it."""
    y, norm = face(p[:, 0], p[:, 2])
    skin = (y - p[:, 1]) / norm
    q = warp(p)
    full = smin(skin, sd_nose_form(q), 0.55)
    d = skin + (full - skin) * (1 - smooth01(q[:, 2], 11.7, 13.0))
    return d, skin - d


def nose_field(p, face, edge):
    """What the loft is traced from. Low down, where the nose does not stand out it ducks just under the face;
    up at the brow it rides a hair above it; at its two edges it goes well under, so that it has no rim."""
    d, proud = nose_solid(p, face)
    z = p[:, 2]
    push = (0.09 - 0.102 * smooth01(z, 10.9, 11.8)) * smooth01(0.08 - proud, 0.0, 0.08)
    push = np.maximum(push, 0.22 * smooth01(np.abs(p[:, 0]) - edge + 0.36, 0.0, 0.3))
    return d + push


def trace_front(F, x, a):
    """Marching squares along the front of a section, from its left edge to its right. F[j, i] is the field at
    depth a[j] (buried first, open air last) and breadth x[i]."""
    inside = F < 0
    nj, ni = F.shape
    pts = []

    def cross_x(j, i):
        t = F[j, i] / (F[j, i] - F[j, i + 1])
        return (x[i] + t * (x[i + 1] - x[i]), a[j])

    def cross_a(j, i):
        t = F[j, i] / (F[j, i] - F[j + 1, i])
        return (x[i], a[j] + t * (a[j + 1] - a[j]))

    j, i, entry = int(np.nonzero(inside[:, 0])[0].max()), 0, 'W'  # start on the outermost surface
    pts.append(cross_a(j, 0))
    for _ in range(40000):
        c00, c10 = inside[j, i], inside[j, i + 1]
        c01, c11 = inside[j + 1, i], inside[j + 1, i + 1]
        edges = []
        if c00 != c10:
            edges.append('S')
        if c10 != c11:
            edges.append('E')
        if c01 != c11:
            edges.append('N')
        if c00 != c01:
            edges.append('W')
        if len(edges) == 4:
            centre = (F[j, i] + F[j, i + 1] + F[j + 1, i] + F[j + 1, i + 1]) / 4 < 0
            pair = {'S': 'E', 'E': 'S', 'N': 'W', 'W': 'N'} if centre == c00 else \
                   {'S': 'W', 'W': 'S', 'N': 'E', 'E': 'N'}
            out = pair[entry]
        else:
            out = [e for e in edges if e != entry][0]
        if out == 'S':
            pts.append(cross_x(j, i))
            j, entry = j - 1, 'N'
        elif out == 'N':
            pts.append(cross_x(j + 1, i))
            j, entry = j + 1, 'S'
        elif out == 'E':
            pts.append(cross_a(j, i + 1))
            i, entry = i + 1, 'W'
        else:
            pts.append(cross_a(j, i))
            i, entry = i - 1, 'E'
        if i >= ni - 1 or i < 0 or j < 0 or j >= nj - 1:
            break
    assert abs(pts[-1][0] - x[-1]) < 1e-6, 'the section did not reach its right edge'
    return np.array(pts)


def resample_line(p, n):
    arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    t = np.linspace(0, arc[-1], n)
    return np.stack([np.interp(t, arc, p[:, 0]), np.interp(t, arc, p[:, 1])], 1)


def build_nose(head, nhalf=32, nback=13, nlev=54):
    """Level sections of the nose: the front of each follows its outline from one edge to the other, the back is
    a flat line buried in the head."""
    face = face_heights(head)
    bs = np.interp(np.linspace(0, 1, nlev), [0.0, 0.25, 0.55, 1.0], [4.3, 5.2, 6.6, 9.75])
    step = 0.03
    depth = np.arange(-8.3, -15.0, -step)
    c, sn = math.cos(NOSE_TILT), math.sin(NOSE_TILT)
    rings = []
    for b in bs:
        W = float(nose_half_width(-10.5 * sn + b * c)) + 0.42
        x = np.linspace(-W, W, int(2 * W / step) + 2)

        def field(q):
            return nose_field(nose_model(np.column_stack([q, np.full(len(q), b)])), face, W)

        grid = np.stack(np.meshgrid(x, depth), 2)
        F = eval_chunks(field, grid.reshape(-1, 2)).reshape(len(depth), len(x))
        assert (F[0] < 0).all() and (F[-1] > 0).all(), ('nose section is not closed in', b)
        line = trace_front(F, x, depth)
        mid = int(np.argmax(line[:, 0] >= 0))
        front = np.concatenate([resample_line(line[:mid + 1], nhalf)[:-1], resample_line(line[mid:], nhalf)])
        back = np.column_stack([np.linspace(1, -1, nback) * (W - 0.1), np.full(nback, -8.3)])
        ring = np.concatenate([front, back])
        rings.append(np.column_stack([ring, np.full(len(ring), b)]))
    pts = np.array(rings)
    nfront = 2 * nhalf - 1
    P = nose_model(pts.reshape(-1, 3))
    N = normals(lambda q: nose_solid(q, face)[0], P, 0.05)
    H = np.zeros(len(P))
    wrinkles(P, H)
    mole(P, H)
    # the face already carries its own lines: only what stands proud of it is carved again
    H *= smooth01(nose_solid(P, face)[1], 0.05, 0.3)
    H[(np.arange(len(P)) % pts.shape[1]) >= nfront] = 0.0
    Q = nose_local(P + N * H[:, None])
    Q[:, 2] = pts.reshape(-1, 3)[:, 2]  # keep every ring level
    return Q.reshape(pts.shape)


def nostril_cuts():
    out = []
    for s in (-1, 1):
        c = unwarp(V(s * 0.70, -10.52, 7.66))
        out.append('%s | scale(0.95,1.55,0.8) | rot(-17,0,%d) | move(%.3f,%.3f,%.3f)'
                   % (ball_expr(0.4, 16, 8), s * 18, c[0], c[1], c[2]))
    return out


def loft_src(name, rings):
    secs = []
    for ring in rings:
        z = ring[0, 2]
        secs.append('(%.3f,[%s])' % (z, ','.join('(%.3f,%.3f)' % (p[0], p[1]) for p in ring)))
    return '%s = loft([%s], segs=%d)\n' % (name, ',\n'.join(secs), rings.shape[1])


# ---------------------------------------------------------------- small helpers for separate parts
def unwarp(q):
    """Where a point of the symmetrical model ends up on the real, lopsided face."""
    q = np.array(q, float)
    flat = q.reshape(-1, 3)
    p = flat.copy()
    for _ in range(8):
        p = p + (flat - warp(p))
    return p.reshape(q.shape)


def part(name, expr, angle=55):
    return '%s = %s | smooth(angle=%d)\n' % (name, expr, angle)


def sheet_expr(grid, t, closed=False):
    grid = decouple(np.asarray(grid, float), t, closed)
    rows = ',\n'.join('[' + ','.join(fmt_pt(p) for p in row) + ']' for row in grid)
    return 'sheet([%s], t=%g, closed=%s)' % (rows, t, 'true' if closed else 'false')


def revolve_expr(profile, segs):
    return 'revolve([%s], segs=%d)' % (','.join('(%.3f,%.3f)' % p for p in profile), segs)


def ball_expr(r, segs=16, n=8):
    prof = [(r * math.sin(math.pi * k / n), -r * math.cos(math.pi * k / n)) for k in range(n + 1)]
    prof[0], prof[-1] = (0, -r), (0, r)
    return revolve_expr(prof, segs)


def table(z, rows, col):
    """Smooth interpolation in a table given in descending z."""
    zs = np.array([r[0] for r in rows], float)[::-1]
    vs = np.array([r[col] for r in rows], float)[::-1]
    out = np.zeros_like(np.asarray(z, float))
    for d, w in ((-0.45, 0.25), (0.0, 0.5), (0.45, 0.25)):
        out = out + w * np.interp(np.asarray(z, float) + d, zs, vs)
    return out


# ---------------------------------------------------------------- the eyes
EYE_HALF = 1.5


def lid_margins(u):
    """Heights (above the eye's centre) of the two lid edges; u runs toward the outer corner."""
    t = np.clip(u / EYE_HALF, -1, 1)
    corner = 0.0 - 0.05 * t
    upper = corner + 0.32 * np.maximum(1 - t * t, 0) ** 0.6
    lower = corner - 0.35 * np.maximum(1 - t * t, 0) ** 0.85
    return upper, lower


IRIS_C = (0.02, 0.02)
EYE_BALL, EYE_APEX = 1.34, EYE_C[1] - 1.18


def head_skin(G, x, z, flat=False):
    """The front of the carved head itself at each x, z: points on a smoothed (Phong) version of its mesh, which
    is what the eye sees when the mesh is shaded, and the outward normals there."""
    nrow, ncol = G.shape[:2]
    P = G.reshape(-1, 3)
    idx = np.arange(nrow * ncol).reshape(nrow, ncol)
    a, b = idx[:-1], np.roll(idx, -1, 1)[:-1]
    c, d = np.roll(idx, -1, 1)[1:], idx[1:]
    a, b, c, d = a.ravel(), b.ravel(), c.ravel(), d.ravel()
    short = (np.linalg.norm(P[a] - P[c], axis=1) <= np.linalg.norm(P[b] - P[d], axis=1))[:, None]
    tris = np.concatenate([np.where(short, np.stack([a, b, c], 1), np.stack([a, b, d], 1)),
                           np.where(short, np.stack([a, c, d], 1), np.stack([b, c, d], 1))])
    fn = np.cross(P[tris[:, 1]] - P[tris[:, 0]], P[tris[:, 2]] - P[tris[:, 0]])
    N = np.zeros_like(P)
    for k in range(3):
        np.add.at(N, tris[:, k], fn)
    N /= np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]
    front = (P[:, 1] < -7.5) & (np.abs(P[:, 0]) < 5) & (np.abs(P[:, 2] - 12) < 2)
    if N[front, 1].mean() > 0:
        N = -N
    T = P[tris]
    lo, hi = T.min(1), T.max(1)
    keep = (lo[:, 1] < -4.0) & (hi[:, 0] >= x.min()) & (lo[:, 0] <= x.max()) & (hi[:, 2] >= z.min()) \
        & (lo[:, 2] <= z.max())
    tris, T = tris[keep], T[keep]
    p0, e1, e2 = T[:, 0], T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]
    den = e1[:, 0] * e2[:, 2] - e1[:, 2] * e2[:, 0]
    ok = np.abs(den) > 1e-12
    p0, e1, e2, den, tris, T = p0[ok], e1[ok], e2[ok], den[ok], tris[ok], T[ok]
    pts, nrm = np.zeros((len(x), 3)), np.zeros((len(x), 3))
    raw = np.zeros((len(x), 3))
    for k in range(len(x)):
        dx, dz = x[k] - p0[:, 0], z[k] - p0[:, 2]
        u = (dx * e2[:, 2] - dz * e2[:, 0]) / den
        v = (dz * e1[:, 0] - dx * e1[:, 2]) / den
        hit = np.nonzero((u >= -1e-9) & (v >= -1e-9) & (u + v <= 1 + 1e-9))[0]
        i = hit[np.argmin(p0[hit, 1] + u[hit] * e1[hit, 1] + v[hit] * e2[hit, 1])]
        bary = np.array([1 - u[i] - v[i], u[i], v[i]])
        lin = bary @ T[i]
        vn = N[tris[i]]
        proj = lin[None, :] - np.sum((lin - T[i]) * vn, axis=1)[:, None] * vn
        pts[k] = 0.25 * lin + 0.75 * (bary @ proj)
        n = bary @ vn
        nrm[k] = n / np.linalg.norm(n)
        raw[k] = lin
    if flat:
        return pts, nrm, raw
    return pts, nrm


def eye_patch(sx, G):
    """One eye as a single carved surface: the ball and both lids, out to the two lid creases. Past each
    crease it dives into the head, so the only line it leaves is the crease itself."""
    reach = EYE_HALF + 0.08
    U = np.concatenate([np.linspace(-reach, -1.2, 6)[:-1], np.linspace(-1.2, 1.2, 25), np.linspace(1.2, reach, 6)[1:]])
    R = EYE_BALL
    yc = EYE_APEX + R
    upper, lower = lid_margins(U)
    t = np.clip(np.abs(U) / EYE_HALF, 0, 1)
    span = np.maximum(1 - t * t, 0) ** 0.5
    hu = 0.12 + 0.36 * span  # upper lid, margin to crease
    hl = 0.08 + 0.24 * span
    cols = []
    for k in range(len(U)):
        up, lo, a, b = upper[k], lower[k], hu[k], hl[k]
        w = [lo - b - 0.13, lo - b - 0.03, lo - b + 0.04, lo - 0.66 * b, lo - 0.33 * b, lo - 0.06, lo + 0.02]
        w += list(np.linspace(lo + 0.02, up - 0.02, 6)[1:-1])
        w += [up - 0.02, up + 0.055, up + 0.12, up + 0.36 * a, up + 0.62 * a, up + 0.85 * a, up + a - 0.03,
              up + a + 0.035, up + a + 0.14]
        w = np.array(w)
        for i in range(1, len(w)):
            w[i] = max(w[i], w[i - 1] + 0.012)
        # toward the corners, where the lids pinch together, the rows spread out evenly again
        has_lid = smooth01(span[k], 0.15, 0.75)
        cols.append(w * has_lid + np.linspace(w[0], w[-1], len(w)) * (1 - has_lid))
    W = np.array(cols).T  # rows x columns
    Ug = np.tile(U, (len(W), 1))
    X = sx * (EYE_C[0] + Ug)
    Z = EYE_C[2] + W
    flat = unwarp(np.stack([X.ravel(), np.zeros(X.size), Z.ravel()], 1))
    spot, _, raw = head_skin(G, flat[:, 0], flat[:, 2], flat=True)
    skin = spot[:, 1].reshape(W.shape)
    facet = raw[:, 1].reshape(W.shape)

    def shell(u, w, grow):
        return yc - np.sqrt(np.maximum((R + grow) ** 2 - u * u - w * w, 0.16))

    Y = np.zeros_like(W)
    for k in range(len(U)):
        u, w = U[k], W[:, k]
        up, lo, a, b = upper[k], lower[k], hu[k], hl[k]
        sp = span[k]
        y = shell(u, w, 0.0)
        opening = (w > lo - 0.02) & (w < up)
        # a shadow line under the upper lid, and a dish for the iris to lie in
        y = y + np.where(opening, 0.05 * sp * smooth01(w, up - 0.2, up - 0.04), 0.0)
        rr = np.hypot(u - IRIS_C[0], w - IRIS_C[1])
        y = y + np.where(opening, 0.17 * (1 - smooth01(rr, 0.4, 0.53)), 0.0)
        above = w >= up + 0.02
        q = np.clip((w - up) / a, 0, 1)
        lid = shell(u, w, 0.13 * sp) - 0.045 * sp * np.sin(math.pi * q)
        y = np.where(above, lid, y)
        below = w <= lo - 0.02
        q = np.clip((lo - w) / b, 0, 1)
        lid = shell(u, w, 0.035 * sp)
        y = np.where(below, lid, y)
        # the lids and ball stand proud of the head; the crease above goes under it
        y = np.minimum(y, skin[:, k] - 0.035 - 0.05 * sp * above - 0.012 * sp * below)
        # the lower lid has no edge of its own: it runs out of the cheek without a line
        ramp = smooth01(w, lo - b - 0.12, lo - 0.05)
        low = w <= lo - 0.02
        y = np.where(low, skin[:, k] + 0.04 * (1 - ramp) - np.maximum(skin[:, k] - y, 0) * ramp, y)
        y[0] = facet[0, k] + 0.09
        y[1] = facet[1, k] + 0.025
        y[2] = facet[2, k] - 0.02
        y[-1] = facet[-1, k] + 0.09
        y[-2] = facet[-2, k] + 0.025
        Y[:, k] = y
    # the two corners close on the head, the outer rows first, so the lids come to a point
    # far: how many lid-widths a point lies beyond the lid margins
    far = np.clip(np.maximum((lower[None, :] - W) / hl[None, :], (W - upper[None, :]) / hu[None, :]), 0.0, 1.25)
    close = smooth01(np.abs(Ug), EYE_HALF - 0.2 - 0.5 * far, reach + 0.1 - 0.5 * far)
    Y = Y * (1 - close) + (skin + 0.1) * close
    grid = unwarp(np.stack([X, Y, Z], -1))
    if sx < 0:
        grid = grid[:, ::-1]
    return grid


def eye_parts(G):
    R = EYE_BALL
    # (radius, height over the ball's own surface): pupil, iris, a groove, a raised rim, then under the ball
    relief = [(0.001, -0.34), (0.2, -0.31), (0.232, -0.02), (0.31, -0.008), (0.385, -0.012), (0.43, -0.085),
              (0.475, 0.004), (0.53, -0.09)]
    cap = [(0, -0.45)] + [(0.5, -0.45)] + [(r, h - (R - math.sqrt(R * R - r * r))) for r, h in relief[::-1]]
    cap.append((0, relief[0][1]))
    src = []
    for sx, tag in ((-1, 'r'), (1, 'l')):
        src.append('_eye_%s = %s\n' % (tag, sheet_src_grid(eye_patch(sx, G))))
        src.append('eye_%s = _eye_%s | smooth(angle=48)\n' % (tag, tag))
        u0, w0 = IRIS_C
        y0 = EYE_APEX + R - math.sqrt(R * R - u0 * u0 - w0 * w0)
        c = unwarp(V(sx * (EYE_C[0] + u0), y0, EYE_C[2] + w0))
        src.append(part('iris_' + tag, revolve_expr(cap, 36) + ' | rot(91,0,0) | move(%.3f,%.3f,%.3f)'
                        % (c[0], c[1], c[2]), 40))
    return src


# ---------------------------------------------------------------- the lips
def parting(x):
    return (4.72 - 0.05 * np.exp(-(x / 0.45) ** 2) + 0.04 * np.exp(-((np.abs(x) - 0.95) / 0.6) ** 2)
            - 0.2 * (np.abs(x) / 2.9) ** 3)


def mouth_patch(G):
    """Both lips as one surface laid on the head: firm and straight, the lower one the fuller. Beyond the lip
    borders it goes under the skin, so the only edges are the lips' own."""
    half = 3.02
    X = np.concatenate([np.linspace(-half - 0.14, -2.2, 6)[:-1], np.linspace(-2.2, 2.2, 37),
                        np.linspace(2.2, half + 0.14, 6)[1:]])
    t = np.clip(np.abs(X) / half, 0, 1)
    fade = np.maximum(1 - t * t, 0)
    zp = parting(X)
    # the rows never pinch together: at the corners the sheet simply goes under the skin
    hu = (0.46 + 0.09 * np.exp(-((np.abs(X) - 0.55) / 0.45) ** 2) - 0.04 * np.exp(-(X / 0.28) ** 2)) * fade ** 0.6 + 0.13
    hl = 0.66 * fade ** 0.75 + 0.14
    # (height in the lip as a share of it, how far it stands out from the face)
    upper = [(0.07, 0.08), (0.2, 0.135), (0.42, 0.14), (0.66, 0.095), (0.88, 0.045), (1.0, 0.022)]
    lower = [(0.08, 0.07), (0.22, 0.16), (0.46, 0.215), (0.68, 0.17), (0.86, 0.085), (1.0, 0.03)]
    rows_z, rows_p = [], []
    rows_z.append(zp - hl - 0.2)
    rows_p.append(np.full(len(X), -0.085))
    for r, p in lower[::-1]:
        rows_z.append(zp - hl * r)
        rows_p.append(np.full(len(X), p))
    rows_z.append(zp)
    rows_p.append(np.full(len(X), 0.04))
    for r, p in upper:
        rows_z.append(zp + hu * r)
        rows_p.append(np.full(len(X), p))
    rows_z.append(zp + hu + 0.2)
    rows_p.append(np.full(len(X), -0.06))
    Z = np.array(rows_z)
    # toward the corners, where the lips thin away, the rows spread out evenly again (slivers cannot be offset)
    lip = smooth01(fade, 0.05, 0.55)[None, :]
    Z = Z * lip + np.linspace(Z[0], Z[-1], len(Z)) * (1 - lip)
    P = np.array(rows_p) * (0.04 + 0.96 * fade ** 0.75)[None, :]
    P[0] = -0.085
    P[-1] = -0.06
    Xg = np.tile(X, (len(Z), 1))
    flat = unwarp(np.stack([Xg.ravel(), np.zeros(Xg.size), Z.ravel()], 1))
    spot, _ = head_skin(G, flat[:, 0], flat[:, 2])
    skin = spot[:, 1].reshape(Z.shape)
    Y = skin - P
    # the corners close into the cheeks
    far = np.array([1.3] + [r for r, _ in lower[::-1]] + [0.0] + [r for r, _ in upper] + [1.3])[:, None]
    close = smooth01(np.abs(Xg), half - 0.55 - 0.75 * far, half + 0.08 - 0.75 * far)
    Y = Y * (1 - close) + (skin + 0.09) * close
    return unwarp(np.stack([Xg, Y, Z], -1))


def lip_parts(G):
    return ['_lips = %s\n' % sheet_src_grid(mouth_patch(G)), 'lips = _lips | smooth(angle=50)\n']


# ---------------------------------------------------------------- the ears
EAR_OUTLINE = [(-0.75, -0.4), (-0.82, 0.8), (-0.58, 2.2), (0.08, 3.2), (1.0, 3.66), (1.9, 3.48), (2.6, 2.72),
               (2.88, 1.6), (2.68, 0.3), (2.18, -1.0), (1.62, -2.2), (1.28, -3.25), (0.55, -3.75),
               (-0.12, -3.38), (-0.45, -2.35), (-0.66, -1.35)]
EAR_C = (0.7, 0.0)
EAR_Y, EAR_Z, EAR_TILT = 0.55, 11.1, math.radians(13)


def ear_surface_x():
    o = V(0, EAR_Y + 0.6, EAR_Z)[None, :]
    lo, hi = 3.0, 10.0
    for _ in range(30):
        mid = (lo + hi) / 2
        if sd_head_core(o + V(mid, 0, 0)[None, :])[0] < 0:
            lo = mid
        else:
            hi = mid
    return lo


def ear_world(b, u, o, s, x0):
    """Ear co-ordinates: b toward the back, u up, o out from the head."""
    b, u, o = np.broadcast_arrays(np.asarray(b, float), np.asarray(u, float), np.asarray(o, float))
    flare = 0.6 * np.log1p(np.exp(2.2 * (b + 0.2))) / 2.2
    x = s * (x0 + o + flare)
    y = EAR_Y + b * math.cos(EAR_TILT) + u * math.sin(EAR_TILT)
    z = EAR_Z + u * math.cos(EAR_TILT) - b * math.sin(EAR_TILT)
    return np.stack([x, y, z], -1)


def ear_loop():
    pts = [np.array(q, float) for q in EAR_OUTLINE]
    n = len(pts)
    out = []
    for i in range(n):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        for k in range(8):
            t = k / 8
            out.append(0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    return np.array(out)


def ear_relief(b, u):
    """Height of the ear over its own plane at each point (b toward the back, u up): the whole anatomy as one
    surface, the way it is cut in stone."""
    P = np.stack([b, u, np.zeros_like(b)], 1)
    loop = ear_loop()
    ring = np.c_[np.vstack([loop, loop[:1]]), np.zeros(len(loop) + 1)]
    inward, _ = polyline_dist(P, ring)

    def path(pts, n=8):
        d, t = polyline_dist(P, catmull([np.array([x, y, 0.0]) for x, y in pts], n))
        return d, t

    def ridge(d, width):
        return np.sqrt(np.maximum(1 - (d / width) ** 2, 0))

    def bump(cb, cu, rb, ru, turn=0.0):
        c, sn = math.cos(turn), math.sin(turn)
        p, q = (b - cb) * c + (u - cu) * sn, -(b - cb) * sn + (u - cu) * c
        return np.maximum(1 - (p / rb) ** 2 - (q / ru) ** 2, 0)

    # the rolled rim runs from over the front, round the top and down the back, then dies into the lobe
    rim = smooth01(u + 0.9 * np.maximum(b - 0.9, 0), -2.3, -0.9) * (1 - smooth01(-b, 0.45, 0.75) * (1 - smooth01(u, 1.0, 2.0)))
    o = 0.34 + np.zeros_like(b)
    o += 0.46 * ridge(np.abs(inward - 0.27), 0.33) * rim
    o -= 0.14 * np.exp(-((inward - 0.74) / 0.2) ** 2) * rim
    # the inner fold and its two arms
    d, t = path([(0.75, -1.62), (1.45, -1.05), (1.8, -0.1), (1.82, 0.9), (1.42, 1.75), (0.7, 2.55)])
    o += 0.36 * ridge(d, 0.46) * smooth01(t, 0.0, 0.14) * (1 - 0.5 * smooth01(t, 0.7, 1.0))
    d, t = path([(1.75, 1.05), (1.1, 1.55), (0.35, 1.72), (-0.15, 1.6)])
    o += 0.24 * ridge(d, 0.34) * (1 - 0.6 * smooth01(t, 0.6, 1.0))
    # the bowl, the canal, and the root of the rim that crosses into it
    o -= 0.44 * smooth01(bump(0.55, -0.42, 1.12, 1.25, -0.2), 0.0, 0.62)
    o -= 0.2 * bump(0.02, -0.45, 0.42, 0.48)
    d, t = path([(-0.55, 1.7), (-0.28, 0.95), (0.2, 0.45), (0.95, 0.28)])
    o += 0.34 * ridge(d, 0.3) * (1 - 0.75 * smooth01(t, 0.55, 1.0))
    # the two little knobs that guard the canal, and the soft lobe
    o += 0.34 * smooth01(bump(-0.36, -0.5, 0.48, 0.74, 0.25), 0.0, 0.85)
    o += 0.2 * smooth01(bump(0.66, -1.62, 0.66, 0.46, 0.45), 0.0, 0.9)
    o -= 0.12 * bump(0.08, -1.42, 0.24, 0.36)
    o += 0.16 * smooth01(bump(0.45, -2.85, 0.85, 0.78), 0.0, 0.8)
    # the edge rolls over
    o -= 0.17 * (1 - smooth01(inward, 0.0, 0.16))
    return o


def ear_parts():
    loop = ear_loop()
    centre = np.array([0.7, -0.1])
    rel = loop - centre
    ang = np.arctan2(rel[:, 1], rel[:, 0])
    rad = np.hypot(rel[:, 0], rel[:, 1])
    order = np.argsort(ang)
    ang, rad = ang[order], rad[order]
    # a square grid stretched over the ear's outline, so there is no point where the rows crowd together
    X = np.linspace(-1, 1, 32)[None, :]
    Y = np.linspace(-1, 1, 42)[:, None]
    dx = X * np.sqrt(1 - Y ** 2 / 2)
    dy = Y * np.sqrt(1 - X ** 2 / 2)
    rho, phi = np.hypot(dx, dy), np.arctan2(dy, dx)
    r = np.interp(phi, ang, rad, period=2 * math.pi)
    b = centre[0] + rho * r * np.cos(phi)
    u = centre[1] + rho * r * np.sin(phi)
    o = ear_relief(b.ravel(), u.ravel()).reshape(b.shape)
    # toward the face the ear lies close and runs into the head
    front = smooth01(-np.cos(phi), 0.45, 0.97) * smooth01(rho, 0.55, 1.0) \
        * smooth01(u, -2.6, -1.4) * (1 - smooth01(u, 1.6, 2.6))
    o = o * (1 - 0.55 * front) + 0.3 * 0.55 * front
    x0 = ear_surface_x() - 0.15
    src = []
    for s, tag in ((-1, 'r'), (1, 'l')):
        # where the side of the head would come through the bowl of the ear, the ear stands a little further out
        clear = sd_head(unwarp(ear_world(b, u, o, s, x0)).reshape(-1, 3)).reshape(b.shape)
        need = np.clip(0.12 - clear, 0, 0.6) * smooth01(b, -0.45, 0.05) * (1 - smooth01(rho, 0.82, 0.97))
        push = need
        for _ in range(12):
            w = np.pad(push, 1, mode='edge')
            push = np.maximum((w[:-2, 1:-1] + w[2:, 1:-1] + w[1:-1, :-2] + w[1:-1, 2:]) / 4, need)
        grid = unwarp(ear_world(b, u, o + push, s, x0))
        if s > 0:
            grid = grid[:, ::-1]
        grid = repair(grid, 0.14, closed=False)
        src.append(part('ear_' + tag, sheet_expr(grid, 0.14), 52))
    return src


# ---------------------------------------------------------------- the coat
TORSO = [  # z, half width, front y, back y
    (-1.7, 5.2, -3.9, 6.95),
    (-2.5, 7.0, -4.35, 7.4),
    (-3.5, 9.8, -4.85, 7.5),
    (-4.7, 13.0, -5.3, 7.3),
    (-6.1, 15.5, -5.85, 6.9),
    (-7.7, 16.7, -6.35, 6.55),
    (-9.4, 16.95, -6.65, 6.3),
    (-11.4, 16.5, -6.75, 5.95),
    (-13.0, 15.2, -6.55, 5.55),
    (-14.6, 12.6, -6.05, 5.05),
    (-16.0, 9.4, -5.35, 4.5),
    (-17.3, 5.4, -4.3, 3.8),
]
TORSO_Y = 0.25  # where front and back halves of a section meet


def torso_section(z, x):
    """front y and back y of the coat at x, z (before its folds)."""
    a, yf, yb = (table(z, TORSO, i) for i in (1, 2, 3))
    u = np.minimum(np.abs(x) / a, 1.0)
    # the shoulders are slimmer front to back than the chest, the back is flatter than the front
    slim = 1 - 0.3 * smooth01(u, 0.42, 1.0)
    front = TORSO_Y - (TORSO_Y - yf) * slim * (1 - u ** 2.5) ** (1 / 2.5)
    back = TORSO_Y + (yb - TORSO_Y) * slim * (1 - u ** 3.2) ** (1 / 3.2)
    return front, back


def torso_front(x, z):
    return torso_section(z, x)[0]


def fold_lines(x, z, lines):
    """Sum of grooves (with a soft ridge beside) along polylines drawn on the coat, seen from the front or back."""
    q = np.stack([x, np.zeros_like(x), z], 1)
    d = np.zeros(len(x))
    for pts, width, depth, ridge in lines:
        c = catmull([V(px, 0.0, pz) for px, pz in pts])
        dist, t = polyline_dist(q, c)
        taper = smooth01(t, 0.0, 0.3) * smooth01(1 - t, 0.0, 0.3)
        d -= depth * np.exp(-(dist / width) ** 2) * taper
        if ridge:
            d += ridge * np.exp(-((dist - width * 1.9) / (width * 1.3)) ** 2) * taper
    return d


def both_sides(lines, lopsided=0.0):
    """The same creases left and right, the right ones hanging a little differently."""
    out = []
    for pts, width, depth, ridge in lines:
        out.append((pts, width, depth, ridge))
        out.append(([(-x, z - lopsided) for x, z in pts], width, depth * 0.92, ridge))
    return out


# broad soft creases; the tailor's seams are cut along columns of the mesh itself, below
FRONT_FOLDS = both_sides([
    # pulled from the armpit toward the buttons
    ([(10.4, -11.0), (8.4, -12.4), (6.2, -13.4), (4.4, -13.8)], 0.7, 0.3, 0.16),
    ([(10.2, -13.2), (8.6, -14.6), (6.6, -15.6)], 0.6, 0.22, 0.12),
    # over the chest toward the lapel
    ([(10.2, -5.8), (9.2, -7.4), (8.2, -9.6)], 0.8, 0.16, 0.08),
    # the sleeve folding over the upper arm
    ([(15.6, -7.4), (14.0, -9.0), (12.4, -9.8)], 0.7, 0.24, 0.14),
], 0.3)
BACK_FOLDS = both_sides([
    ([(10.8, -10.0), (8.8, -11.6), (6.8, -12.4)], 0.8, 0.22, 0.12),
    ([(15.4, -8.4), (14.0, -10.4), (12.4, -11.4)], 0.65, 0.2, 0.1),
], 0.3)

# where the seams run, as |x| against z: the set of the sleeve in front, the side-back seam behind
FRONT_SEAM = [(-1.7, 4.3), (-2.5, 6.0), (-3.5, 8.6), (-4.7, 11.0), (-6.5, 11.5), (-9.0, 11.2), (-12.0, 10.8),
              (-14.6, 9.6), (-16.0, 7.8), (-17.3, 4.6)]
BACK_SEAM = [(-1.7, 4.3), (-2.5, 6.0), (-3.5, 8.2), (-4.7, 9.3), (-6.5, 8.7), (-9.0, 7.6), (-12.0, 6.8),
             (-14.6, 6.4), (-16.0, 5.6), (-17.3, 4.2)]
COAT_N1, COAT_N2 = 19, 13  # columns from the middle to the seam, and from the seam to the side


def coat_half(z, a, seam):
    """|x| of the columns on one quarter of a section, the middle one first."""
    xs = min(float(np.interp(-z, [-p[0] for p in seam], [p[1] for p in seam])), 0.93 * a)
    inner = xs * np.arange(COAT_N1) / COAT_N1
    t = np.arange(COAT_N2 + 1) / COAT_N2
    outer = xs + (a - xs) * np.sin(t * math.pi / 2) ** 0.92
    return np.concatenate([inner, outer])


def seam_offset(n):
    """Radial offset by column: a narrow furrow at the seam, the sleeve side of it a little proud."""
    d = np.zeros(n)
    k = COAT_N1
    d[k - 1] = -0.03
    d[k] = -0.2
    d[k + 1] = 0.09
    d[k + 2] = 0.04
    return d


@functools.lru_cache(maxsize=None)
def coat_rings(nlev=58):
    zs = np.linspace(-17.3, -1.7, nlev)
    n = COAT_N1 + COAT_N2
    rings = []
    for z in zs:
        a = float(table(z, TORSO, 1))
        xf = coat_half(float(z), a, FRONT_SEAM)
        xb = coat_half(float(z), a, BACK_SEAM)
        sf, sb = seam_offset(len(xf)), seam_offset(len(xb))
        fade = smooth01(z, -16.6, -14.6) * (1 - smooth01(z, -4.6, -3.4))
        sf, sb = sf * fade, sb * fade
        # back middle -> his right side -> front middle -> his left side -> back
        x = np.concatenate([-xb[:-1], -xf[::-1][:-1], xf[:-1], xb[::-1][:-1]])
        isf = np.concatenate([np.zeros(n), np.ones(2 * n), np.zeros(n)]).astype(bool)
        seam = np.concatenate([0.7 * sb[:-1], 0.7 * sf[::-1][:1], sf[::-1][1:-1], sf[:-1], 0.7 * sb[::-1][:-1]])
        zz = np.full(len(x), z)
        front, back = torso_section(zz, x)
        y = np.where(isf, front, back)
        isfront = smooth01(TORSO_Y - y, 0.3, 2.0)
        isback = smooth01(y - TORSO_Y, 0.3, 2.0)
        d = fold_lines(x, zz, FRONT_FOLDS) * isfront + fold_lines(x, zz, BACK_FOLDS) * isback + seam
        # shoulder blades and the swell of the chest, very broad
        d += 0.28 * np.exp(-(((np.abs(x) - 6.6) / 4.0) ** 2 + ((z + 8.0) / 3.6) ** 2)) * isback
        d += 0.2 * np.exp(-(((np.abs(x) - 6.0) / 3.6) ** 2 + ((z + 8.0) / 3.2) ** 2)) * isfront
        # the middle seam down the back
        d -= 0.13 * (np.abs(x) < 1e-6) * isback * fade
        # the closing of the coat, left front over right
        low = smooth01(-z, 13.2, 14.2)
        d += 0.26 * smooth01(x, -0.1, 0.15) * (1 - smooth01(x, 0.7, 2.4)) * isfront * low
        d -= 0.22 * np.exp(-((x + 0.15) / 0.2) ** 2) * isfront * low
        ry = y - TORSO_Y
        r = np.maximum(np.hypot(x / 1.6, ry), 1e-6)
        x = x + d * (x / 2.56) / r
        y = y + d * ry / r
        rings.append(np.stack([x, y], 1))
    return zs, np.array(rings)


def coat_ring_at(z):
    zs, rings = coat_rings()
    i = int(np.clip(np.searchsorted(zs, z), 1, len(zs) - 1))
    f = float(np.clip((z - zs[i - 1]) / (zs[i] - zs[i - 1]), 0, 1))
    return rings[i - 1] * (1 - f) + rings[i] * f


def coat_faces(x, z):
    """front y and back y of the finished coat at x, z (None when x, z is off the coat)."""
    if z > -1.7 or z < -17.3:
        return None
    ring = coat_ring_at(z)
    n = COAT_N1 + COAT_N2
    front = ring[n:3 * n + 1]
    back = np.concatenate([ring[3 * n:], ring[:n + 1]])[::-1]
    if x < front[0, 0] + 1e-6 or x > front[-1, 0] - 1e-6:
        return None
    o = np.argsort(front[:, 0])
    p = np.argsort(back[:, 0])
    return (float(np.interp(x, front[o, 0], front[o, 1])), float(np.interp(x, back[p, 0], back[p, 1])))


def coat_front(x, z):
    return coat_faces(x, z)[0]


def inside_coat(p, margin):
    f = coat_faces(float(p[0]), float(p[2]))
    if f is None:
        a = float(table(p[2], TORSO, 1))
        return p[2] < -1.7 and abs(p[0]) < a + margin and -5 < p[1] < 6
    return f[0] - margin < p[1] < f[1] + margin


def torso_part():
    zs, rings = coat_rings()
    secs = ['(%.3f,[%s])' % (z, ','.join('(%.3f,%.3f)' % (p, q) for p, q in ring)) for z, ring in zip(zs, rings)]
    expr = 'loft([%s], segs=%d)' % (',\n'.join(secs), rings.shape[1])
    return part('coat', expr, 27)


LAPEL = [  # z, inner edge, outer edge
    (-2.4, 3.45, 4.6),
    (-3.2, 3.3, 5.2),
    (-4.0, 3.05, 5.9),
    (-4.7, 2.85, 6.2),
    (-5.4, 2.6, 8.2),
    (-6.6, 2.25, 7.6),
    (-8.0, 1.75, 6.2),
    (-10.0, 1.1, 4.5),
    (-12.0, 0.62, 2.9),
    (-13.0, 0.42, 2.05),
    (-13.8, 0.22, 1.45),
    (-14.35, 0.12, 1.0),
]


def lapel_parts():
    zs = np.array([-2.4, -2.8, -3.2, -3.6, -4.0, -4.35, -4.7, -5.05, -5.4, -6.0, -6.6, -7.3, -8.0, -9.0,
                   -10.0, -11.0, -12.0, -13.0, -13.8, -14.35])
    us = np.array([0.0, 0.05, 0.12, 0.23, 0.38, 0.55, 0.72, 0.88, 1.0])
    src = []
    zt = np.array([r[0] for r in LAPEL])[::-1]
    for s, tag in ((-1, 'r'), (1, 'l')):
        grid = []
        for z in zs:
            xi = np.interp(z, zt, [r[1] for r in LAPEL][::-1])
            xo = np.interp(z, zt, [r[2] for r in LAPEL][::-1])
            x = s * (xi + us * (xo - xi))
            lift = 0.2 + 0.55 * min(1.0, (xo - xi) / 3.2) * np.exp(-((us - 0.08) / 0.2) ** 2) + 0.1 * us \
                + (0.07 if s > 0 else 0)
            y = torso_front(x, z) - lift
            grid.append(np.stack([x, y, np.full(len(us), z)], 1))
        grid = np.array(grid)
        if s > 0:
            grid = grid[:, ::-1]
        src.append(part('lapel_' + tag, sheet_expr(grid, 0.24), 50))
    return src


def waistcoat_parts():
    src = []
    zt = np.array([r[0] for r in LAPEL])[::-1]
    us = np.linspace(-1, 1, 13)
    grid = []
    for k in range(10):
        f = k / 9
        xa = np.interp(-8.4, zt, [r[1] for r in LAPEL][::-1]) + 0.35
        row = []
        for u in us:
            top = -8.0 - 2.3 * (1 - abs(u))
            z = top + f * (-14.3 - top)
            xi = max(0.42, np.interp(z, zt, [r[1] for r in LAPEL][::-1]) + 0.35)
            x = u * min(xa, xi)
            y = torso_front(x, z) - (0.2, 0.07)[k == 0] + 0.08 * math.exp(-(x / 0.12) ** 2)
            row.append(V(x, y, z))
        grid.append(row)
    src.append(part('waistcoat', sheet_expr(np.array(grid), 0.2), 45))
    button = [(0, -0.14), (0.3, -0.14), (0.4, -0.04), (0.4, 0.07), (0.33, 0.13), (0.25, 0.09), (0, 0.09)]
    spots = []  # x, y of the middle of the button, z, size
    for z in (-10.85, -11.95, -13.05):  # waistcoat
        spots.append((0.02, float(torso_front(0.02, z)) - 0.31, z, 0.9))
    spots.append((0.55, coat_front(0.55, -14.95) - 0.06, -14.95, 1.2))  # the coat, buttoned through
    for z in (-6.3, -8.4):  # studs in the shirt front
        spots.append((0.0, coat_front(0.0, z) - 0.04, z, 0.45))
    for i, (x, y, z, size) in enumerate(spots):
        src.append(part('button_%d' % i, revolve_expr(button, 14) + ' | rot(90,0,0) | scale(%g,1,%g) | move(%.3f,%.3f,%.3f)'
                        % (size, size, x, y, z), 40))
    return src


# ---------------------------------------------------------------- collars and tie
NECK_AXIS = 1.0


def neck_radius(theta, z):
    th = np.radians(theta)
    O = np.stack([np.zeros_like(th), np.full_like(th, NECK_AXIS), np.full_like(th, z)], 1)
    D = np.stack([np.sin(th), -np.cos(th), np.zeros_like(th)], 1)
    P = cast(sd_neck, O, D, tmax=11.0, step=0.25, iters=14)
    return np.linalg.norm(P - O, axis=1)


def ring_pts(theta, r, z):
    th = np.radians(theta)
    return np.stack([np.sin(th) * r, NECK_AXIS - np.cos(th) * r, np.broadcast_to(z, th.shape)], 1)


def smoothed(r, n=6):
    for _ in range(n):
        r = 0.5 * r + 0.25 * (np.concatenate([r[:1], r[:-1]]) + np.concatenate([r[1:], r[-1:]]))
    return r


def push_out(q, margin):
    """Move a point of cloth outward and up until it lies on the coat rather than in it."""
    q = np.array(q, float)
    out = V(q[0], q[1] - NECK_AXIS, 0.0)
    out /= max(np.linalg.norm(out), 1e-9)
    step = 0.1 * (out + V(0, 0, 0.7))
    for _ in range(120):
        if not inside_coat(q, margin):
            break
        q = q + step
    return q


def collar_parts():
    src = []
    # the shirt collar: a standing band, high behind, open at the front
    th = np.concatenate([np.linspace(9, 60, 14), np.linspace(68, 292, 34), np.linspace(300, 351, 14)])
    at = np.abs(np.where(th > 180, th - 360, th))
    top = np.interp(at, [9, 30, 60, 90, 130, 180], [-1.05, -0.72, -0.2, 0.45, 1.3, 1.55])
    rows = []
    for off, drop in ((0.0, 3.5), (0.06, 2.5), (0.12, 1.6), (0.16, 0.8), (0.24, 0.0)):
        z = top - drop
        rn = smoothed(np.array([neck_radius(np.array([t]), float(max(zz, -1.0)))[0] for t, zz in zip(th, z)]), 4)
        rows.append(ring_pts(th, rn + off, z))
    src.append(part('collar', sheet_expr(np.array(rows), 0.24), 50))
    # the two points of the collar, turned down beside the tie
    for tag, th in (('r', np.linspace(300, 351, 14)), ('l', np.linspace(9, 60, 14))):
        at = np.minimum(th, 360 - th)
        rn = smoothed(neck_radius(th, -1.6), 3)
        top = np.interp(at, [9, 30, 60], [-1.05, -0.72, -0.2])
        drop = 0.6 + 2.5 * np.exp(-((at - 20) / 18.0) ** 2)
        out = np.interp(at, [9, 30, 60], [0.7, 1.05, 0.2])
        e = smooth01(at, 40.0, 58.0)
        out = out * (1 - e)
        flap = [ring_pts(th, rn + 0.3 - 0.14 * e, top + 0.08 - 0.2 * e),
                ring_pts(th, rn + 0.5 - 0.34 * e, top - 0.06 - 0.12 * e),
                ring_pts(th, rn + 0.34 - 0.18 * e + out * 0.75, top - drop * 0.4 - 0.06 * e),
                ring_pts(th, rn + 0.36 - 0.2 * e + out, top - drop)]
        src.append(part('collar_flap_' + tag, sheet_expr(np.array(flap), 0.2), 50))
    # the coat's own collar: it rises behind the neck, rolls over and lies out on the shoulders
    th = np.linspace(38, 322, 84)
    at = np.minimum(th, 360 - th)
    crest = np.interp(at, [38, 55, 75, 100, 130, 180], [-2.15, -1.75, -1.35, -0.55, 0.15, 0.35])
    rn = smoothed(np.array([neck_radius(np.array([t]), float(min(z, 0.0)))[0] for t, z in zip(th, crest)]), 10)
    inner = [ring_pts(th, rn + 0.55, crest - 2.4), ring_pts(th, rn + 0.56, crest - 0.85),
             ring_pts(th, rn + 0.72, crest - 0.24)]
    top = ring_pts(th, rn + 1.12, crest)
    edge = collar_edge(len(th))[::-1]
    roll = ring_pts(th, rn + 2.0, crest - 0.15)
    rows = inner + [top]
    for f in (0.2, 0.42, 0.62, 0.82, 1.0):
        q = (1 - f) ** 2 * top + 2 * f * (1 - f) * roll + f * f * edge
        if f < 1.0:
            q = np.array([push_out(p, 0.34) for p in q])
            q[1:-1] = 0.5 * q[1:-1] + 0.25 * (q[:-2] + q[2:])
        rows.append(q)
    src.append(part('coat_collar', sheet_expr(np.array(rows), 0.3), 55))
    return src


def collar_edge(n):
    """The outer edge of the coat collar, laid on the coat: right front, over the shoulder, behind, and on round."""
    def on(face, x, z):
        f, b = coat_faces(x, z)
        return V(x, f - 0.32 if face == 'front' else b + 0.32, z)

    def over(x, y):
        z = next(z for z in np.arange(-1.7, -12, -0.05) if inside_coat(V(x, y, z), 0.0))
        return V(x, y, z + 0.34)

    half = [on('front', -6.7, -3.75), over(-7.9, -1.7), over(-8.0, 1.3), on('back', -6.4, -3.6),
            on('back', -3.4, -4.25), on('back', 0.0, -4.45)]
    pts = half + [V(-p[0], p[1], p[2]) for p in half[::-1][1:]]
    c = np.array(catmull(pts, 16))
    L = np.concatenate([[0], np.cumsum(length(c[1:] - c[:-1]))])
    t = np.linspace(0, L[-1], n)
    return np.stack([np.interp(t, L, c[:, i]) for i in range(3)], 1)


def tie_parts():
    src = []
    zt = -3.75
    yt = NECK_AXIS - float(neck_radius(np.array([0.0]), -2.0)[0]) - 1.25
    ls = np.linspace(0, 1, 12)
    vs = np.linspace(-1, 1, 9)
    for s, tag in ((-1, 'r'), (1, 'l')):
        grid = []
        for v in vs:
            l = ls
            x = s * (0.4 + (3.75 - 0.25 * v * v) * l)
            h = 0.4 + (0.82 if s < 0 else 0.72) * l ** 0.75 * (1 - 0.2 * l ** 6)
            zc = zt + 0.085 * x - 0.2 * l * l
            z = zc + v * h
            y = (yt - 0.05 - 0.45 * np.sin(math.pi * l * 0.85) * (1 - 0.35 * v * v) + 0.3 * v * v * l
                 + 0.11 * math.cos(v * 4.0) * (1 - l) ** 1.7)
            grid.append(np.stack([x, y, z], 1))
        grid = np.array(grid)
        if s < 0:
            grid = grid[:, ::-1]
        src.append(part('tie_' + tag, sheet_expr(grid, 0.32), 60))
    secs = []
    for k in np.linspace(-1, 1, 9):
        w = 0.52 + 0.17 * k * k - 0.1 * max(abs(k) - 0.8, 0) * 5
        t = 2 * math.pi * np.arange(28) / 28
        cs, sn = np.cos(t), np.sin(t)
        x = w * np.sign(cs) * np.abs(cs) ** 0.6
        y = 0.44 * (1 - 0.3 * k ** 4) * np.sign(sn) * np.abs(sn) ** 0.65
        y = y + np.where(sn < 0, 0.07 * np.cos(x * 9.0) * (0.4 + 0.6 * k * k), 0.0)
        secs.append('(%.3f,[%s])' % (zt + 0.74 * k + 0.02, ','.join('(%.3f,%.3f)' % (p, yt - 0.2 + q) for p, q in zip(x, y))))
    src.append(part('knot', 'loft([%s], segs=28)' % ','.join(secs), 50))
    for s, tag in ((-1, 'r'), (1, 'l')):
        grid = []
        for k in np.linspace(0, 1, 7):
            xc = s * (0.25 + 1.25 * k + 0.12 * math.sin(3 * k))
            z = zt - 0.35 - (2.7 if s < 0 else 2.3) * k
            w = 0.3 + 0.32 * k
            y = yt + 0.12 + 0.35 * k
            grid.append([V(xc - w, y + 0.12, z - s * 0.1), V(xc, y - 0.08, z), V(xc + w, y + 0.12, z + s * 0.1)])
        src.append(part('tail_' + tag, sheet_expr(np.array(grid), 0.2), 55))
    return src


# ---------------------------------------------------------------- the base
BASE_Y = -0.2


def base_parts():
    socle = [(0, -22.3), (6.1, -22.3), (6.1, -21.75), (5.55, -21.55), (5.75, -21.1), (5.4, -20.6),
             (4.35, -20.35), (3.95, -19.75), (3.85, -19.0), (4.1, -18.3), (4.75, -17.7), (5.05, -17.45),
             (5.35, -17.25), (5.35, -16.75), (4.9, -16.55), (0, -16.55)]
    src = [part('socle', revolve_expr(socle, 72) + ' | move(0,%.3f,0)' % BASE_Y, 35)]
    src.append(part('plinth', 'box(17,11,3.6) | bevel(all, 0.28) | move(0,%.3f,-24.05)' % BASE_Y, 30))
    src.append(part('signature', 'text3d("Claude Sonnet 5.6", height=1.05, depth=0.45) | rot(90,0,180) '
                    '| move(0,%.3f,-24.05)' % (BASE_Y + 5.5 + 0.16), 30))
    return src


def body_parts():
    src = [torso_part()]
    src += lapel_parts()
    src += waistcoat_parts()
    src += collar_parts()
    src += tie_parts()
    src += base_parts()
    return src


# ---------------------------------------------------------------- writing
def strict_ok(expr):
    tmp = tempfile.mkdtemp(dir=HERE)  # scratch stays beside the script
    src = os.path.join(tmp, 's.sculta')
    with open(src, 'w') as fh:
        fh.write('s = %s\n' % expr)
    out = subprocess.run('sculta eval --scene --json "%s"' % src, shell=True, capture_output=True, text=True).stdout
    shutil.rmtree(tmp, ignore_errors=True)
    return '"ok":true' in out.replace(' ', '')[:40]


def sheet_src_grid(grid, t=0.006):
    """An open thin shell from a grid. It is used as it is if Sculta's strict check passes it, mended if not."""
    for attempt in range(8):
        rows = ',\n'.join('[' + ','.join(fmt_pt(p) for p in row) + ']' for row in grid)
        expr = 'sheet([%s], t=%g, closed=false)' % (rows, t)
        if strict_ok(expr):
            return expr
        print('sheet fails the strict check, mending it', attempt, file=sys.stderr)
        if attempt == 0:
            grid = repair(grid, t, closed=False)
        else:
            soft = grid.copy()
            soft[1:-1, 1:-1] = 0.6 * grid[1:-1, 1:-1] + 0.1 * (grid[:-2, 1:-1] + grid[2:, 1:-1]
                                                              + grid[1:-1, :-2] + grid[1:-1, 2:])
            grid = soft
    raise SystemExit('sheet still fails')


def fmt_pt(p):
    return '(%.4f,%.4f,%.4f)' % (p[0], p[1], p[2])


def sheet_src(name, grid, t, closed=True, fix=True):
    if fix:
        grid = decouple(grid, t, closed)
    rows = ',\n'.join('[' + ','.join(fmt_pt(p) for p in row) + ']' for row in grid)
    return '%s = sheet([%s], t=%g, closed=%s)\n' % (name, rows, t, 'true' if closed else 'false')


def main():
    cache = os.path.join(HERE, 'work', 'head_cache.txt')
    grid_cache = os.path.join(HERE, 'work', 'head_grid.npy')
    if '--reuse-head' in ARGS and os.path.exists(cache) and os.path.exists(grid_cache):
        with open(cache) as fh:
            head_src = fh.read()
        head = np.load(grid_cache)
    else:
        head = build_head(160, 144, 0.12)
        head_src = sheet_src('_skin', head, HEAD_T, fix=False)
        head_src += 'head = _skin | smooth(angle=178)\n'
        # the pin hole at the pole is stopped with a plug cut to the curve of the skull around it
        head_src += part('crown', revolve_expr([(0, -0.25), (0.32, -0.25), (0.32, -0.006), (0.2, -0.002), (0, 0.0)], 24)
                         + ' | move(0,%.3f,%.3f)' % (AXIS_Y, float(np.mean(head[-1, :, 2])) - 0.002), 60)
        if os.path.isdir(os.path.dirname(cache)):
            with open(cache, 'w') as fh:
                fh.write(head_src)
            np.save(grid_cache, head)
    src = ['# Abraham Lincoln, marble portrait bust. Written by make.py\n', head_src]
    src.append(loft_src('_nose', build_nose(head)))
    src.append('nose = _nose | rot(-17,0,0) | %s | smooth(angle=55)\n' % ' | '.join('cut(%s)' % n for n in nostril_cuts()))
    src += eye_parts(head)
    src += lip_parts(head)
    src += ear_parts()
    src += body_parts()
    with open(OUT, 'w', newline='\n') as fh:
        fh.write(''.join(src))
    print('wrote', OUT, os.path.getsize(OUT))


if __name__ == '__main__':
    main()
