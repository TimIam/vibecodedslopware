"""The sculpted parts every character shares (used by characters.py): heads of the five races, eyes, hair, beards,
hands, clothed torsos, sleeves, trouser legs and boots. Shapes are signed distance functions (charsdf.py) turned into
light meshes by charlib.clay(), painted per vertex (blush, stubble, folds, dirt).

Head frame: origin in the middle of the skull, -Y is the face, +X the character's left, about 0.16 half wide.
"""
import numpy as np
from math import sin, cos, pi, radians
from mathutils import Vector
import charlib as L
import charsdf as S
from charlib import T, R, at, reg, trim, part, col, tone, mixc, loft, ell, pipe, clay, patch, lock, rbox, torus
from charsdf import cone, chain, soft, cut, both, sym, bump, grow, bell, smooth, noise, fbm, lathe

SE = S.ell
box_ = S.box


def C(c):
    return np.array(col(c))


def mixp(a, b, t):
    """Blend two colour arrays by a per-point 0..1 weight."""
    t = np.clip(np.asarray(t), 0, 1)[:, None]
    return a * (1 - t) + b * t


def ridge(x):
    """Soft folds: broad rounded crests with narrow creases between them, -1..1."""
    return (np.abs(np.cos(x * 0.5)) ** 0.75) * 2 - 1


def dye(c, h=None, amp=0.006, mott=0.10, seed=1, z0=None, z1=None, low=0.8, low_c=None, up=0.0):
    """Cloth / leather paint: mottled, folds lighter on the crest and darker in the crease (h(P) = the fold height
    in metres, amp its size), optionally darker (or another colour) toward z0."""
    base = C(c)

    def f(P, N):
        k = 1 + mott * (fbm(P, 11, seed, 2) - 0.5) * 2
        if h is not None:
            k = k * (1 + 0.24 * np.clip(h(P) / amp, -1.3, 1.3))
        k = k * (1 + up * N[:, 2])
        out = base[None, :] * k[:, None]
        if z0 is not None:
            t = 1 - smooth(z0, z1, P[:, 2])
            out = mixp(out, (C(low_c)[None, :] if low_c is not None else out * low) * (np.ones((len(P), 1))), t * 0.85)
        return out
    return f


# ------------------------------------------------------------------ heads
def surf_y(f, x, z, y0=-0.4, y1=0.0):
    """Front surface of a head shape at (x, z)."""
    ys = np.linspace(y0, y1, 240); d = f(np.stack([np.full(240, x), ys, np.full(240, z)], 1))
    i = np.argmax(d < 0)
    return ys[i] if (d < 0).any() else y1


def human_head(jaw=1.0, cheek=1.0, nose=1.0, nose_w=1.0, brow=1.0, chin=1.0, mouth="line", ears=True, fae=False, lip=1.0, gaunt=0.0):
    ew, ez = (0.066, 0.004) if fae else (0.062, 0.012)
    skull = SE((0, 0.016, 0.04), (0.156, 0.166, 0.158))
    face = SE((0, -0.045, -0.055), (0.122 * (0.94 if fae else 1), 0.108, 0.116))
    jw = sym(cone((0.08 * jaw, -0.005, -0.07), (0.044 * jaw, -0.085, -0.14), 0.05, 0.036 * (0.8 if fae else 1)))
    ch = SE((0, -0.108, -0.146), (0.042 * chin, 0.034, 0.03 * (0.8 if fae else 1)))
    ck = sym(SE((0.083, -0.1, -0.042), (0.04 * cheek, 0.036 * cheek, 0.034 * cheek)))
    f = soft(0.06, skull, face)
    f = soft(0.05, f, jw)
    f = soft(0.045, f, ch, ck)
    if brow > 0:
        f = soft(0.03, f, sym(cone((0.022, -0.149, 0.052), (0.092, -0.12, 0.056), 0.019 * brow, 0.017 * brow)))
    f = cut(0.03, f, sym(SE((ew, -0.182, ez), (0.043 * (1.2 if fae else 1), 0.034, 0.034 * (1.2 if fae else 1)))))
    if gaunt:
        f = cut(0.05, f, sym(SE((0.1, -0.12, -0.085), (0.03, 0.03 * gaunt, 0.04))))
    muzzle = SE((0, -0.118, -0.092), (0.058, 0.042, 0.042))
    f = soft(0.04, f, muzzle)
    my = -0.158
    if mouth in ("grin", "open"):
        f = cut(0.012, f, SE((0, my - 0.012, -0.1), (0.042, 0.034, 0.02 if mouth == "grin" else 0.026)))
        f = soft(0.014, f, chain([(-0.044, my + 0.02, -0.09), (0, my - 0.004, -0.118 if mouth == "grin" else -0.126), (0.044, my + 0.02, -0.09)], [0.006, 0.010, 0.006], 0.01))
    else:
        up = 0.006 if mouth == "smile" else -0.004 if mouth == "frown" else 0.0
        f = soft(0.014, f, chain([(-0.036, my + 0.012, -0.096 + up), (-0.012, my - 0.004, -0.091), (0.012, my - 0.004, -0.091), (0.036, my + 0.012, -0.096 + up)], [0.004, 0.0085, 0.0085, 0.004], 0.008))
        f = soft(0.014, f, chain([(-0.03, my + 0.01, -0.106 + up * 0.7), (0, my - 0.004, -0.111), (0.03, my + 0.01, -0.106 + up * 0.7)], [0.004, 0.0105 * lip, 0.004], 0.008))
    n = nose
    if fae:
        f = soft(0.02, f, cone((0, -0.146, -0.006), (0, -0.17, -0.046), 0.008, 0.0135), SE((0, -0.172, -0.047), (0.015, 0.014, 0.011)))
    else:
        f = soft(0.022, f, cone((0, -0.146, 0.036), (0, -0.176 - 0.012 * n, -0.024), 0.0105 * nose_w, 0.0165 * nose_w))
        f = soft(0.014, f, SE((0, -0.18 - 0.012 * n, -0.036), (0.0245 * nose_w * (0.6 + 0.4 * n), 0.024 * n, 0.021 * n)), sym(SE((0.021 * nose_w, -0.174, -0.043), (0.0135 * nose_w, 0.018, 0.012))))
    if ears and not fae:
        f = soft(0.012, f, cut(0.008, sym(SE((0.163, 0.02, -0.004), (0.02, 0.036, 0.05), (0, 14, 18))), sym(SE((0.184, 0.008, 0.002), (0.014, 0.021, 0.03), (0, 14, 18)))))
    f.ew, f.ez, f.my = ew, ez, my
    return f


def human_paint(sk, mouth="line", blush=0.5, stubble=0.0, stubble_c="#5a5560", lips=(0.80, 0.50, 0.46), fae=False, freckles=0.0, hero=True):
    sk = C(sk)

    def f(P, N):
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
        c = np.tile(sk, (len(P), 1)) * (1 + 0.05 * (fbm(P, 16, 4, 2) - 0.5))[:, None]
        front = smooth(-0.04, -0.11, y)
        rosy = np.array((1.0, 0.70, 0.62)) if not fae else np.array((1.0, 0.68, 0.86))
        w = np.maximum.reduce([bell(x, 0.092, 0.036) * bell(z, -0.045, 0.034) * front, bell(x, 0, 0.032) * bell(z, -0.036, 0.026) * smooth(-0.158, -0.18, y),
                               smooth(0.15, 0.172, x) * bell(z, 0, 0.07) * 0.9])
        c = c * (1 - (w * blush)[:, None] * (1 - rosy))
        eye = np.exp(-(((x - 0.064) / 0.05) ** 2 + ((z - 0.014) / 0.036) ** 2)) * front
        c = c * (1 - eye[:, None] * (1 - np.array((0.80, 0.66, 0.66))) * 0.75)
        if stubble:
            s = smooth(-0.035, -0.09, z) * smooth(0.07, -0.06, y) * (1 - bell(x, 0, 0.03) * bell(z, -0.1, 0.012) * 0.6)
            s = s * (0.75 + 0.5 * fbm(P, 30, 9, 1))
            c = mixp(c, C(stubble_c) * np.ones_like(c), s * stubble)
        if freckles:
            fr = np.clip((noise(P, 90, 3) - 0.62) * 5, 0, 1) * bell(z, -0.02, 0.04) * front
            c = c * (1 - fr[:, None] * freckles * (1 - np.array((0.78, 0.52, 0.4))))
        if mouth in ("grin", "open"):
            ins = np.exp(-(((x) / 0.040) ** 4 + ((z + 0.1) / 0.0185) ** 4)) * (y > -0.158) * (y < -0.1)
            c = mixp(c, np.array(col("#4a1518")) * np.ones_like(c), (ins > 0.35) * 1.0)
            lp = bell(z, -0.122, 0.009) * (x < 0.045) * front * (1 - (ins > 0.35))
        else:
            lp = np.exp(-((x / 0.038) ** 4 + ((z + 0.1) / 0.0165) ** 4)) * (y < -0.135)
            line = np.exp(-((x / 0.036) ** 6 + ((z + 0.1005) / 0.0055) ** 2)) * (y < -0.12)
            c = c * (1 - lp[:, None] * (1 - np.array(lips)) * 0.8)
            c = c * (1 - 0.35 * line)[:, None]
        return c
    return f


def eye(x, z, y, s, rx=0.038, rz=0.0325, iris="#5b3a1e", tilt=0.0, open_=1.0, lid=None, lash="#2a1a14", skm="skin", iris_k=1.0, white="#f4efe6", look=0.0, low=0.35):
    """One eye at (s x, y, z) in the head frame: ball, iris with a dark rim, pupil, highlight, lids with a lash line.
    tilt > 0 slants the upper lid down toward the nose (stern), < 0 the other way (kind)."""
    ry = 0.024
    with at(T((s * x, y, z), (0, 0, s * 13))):
        ell((0, 0, 0), (rx, ry, rz), white, c2=tone(white, 0.9), m="gloss", seg=8, rings=5)
        ir = 0.0215 * iris_k; ic = col(iris)
        ox = -s * 0.0035 + look; oy = -ry
        with at(T((ox, 0, -0.001), (90, 0, 0))):
            dome = lambda r: ry * np.sqrt(max(0.0, 1 - (r / rx) ** 2)) + 0.0012
            loft([R(dome(ir) - 0.003, ir, c="#140d0b"), R(dome(ir) + 0.0004, ir * 0.98, c=tone(ic, 0.45)), R(dome(ir * 0.55) + 0.001, ir * 0.60, c=tone(ic, 1.3)),
                  R(dome(ir * 0.5) + 0.0012, ir * 0.48, c="#0b0808")], seg=9, m="gloss", caps="fp", dome=0.05)
            ell((0.0062 * iris_k, 0.0072 * iris_k, dome(0.008) + 0.001), (0.0052 * iris_k, 0.0052 * iris_k, 0.002), "#ffffff", m="gloss", seg=6, rings=3)
            ell((-0.0056 * iris_k, -0.0062 * iris_k, dome(0.008) + 0.0008), (0.0026 * iris_k, 0.0026 * iris_k, 0.0014), "#dfe8f4", m="gloss", seg=5, rings=3)
        if lid is not None:
            k = 1.13
            lo_ = 0.62 - 0.55 * (1 - open_)          # the lower edge of the upper lid, as a share of the eye's half height

            def up_lid(u, v):
                a = (u * 2 - 1) * 1.25
                hz = lo_ - tilt * 0.45 * (u * 2 - 1) * s * -1 - 0.32 * (abs(u * 2 - 1) ** 2.2)
                e = hz * (1 - v) + 1.45 * v
                return (rx * k * sin(a) * cos(e * 0.9), -ry * k * 1.05 * cos(a) * cos(e * 0.9), rz * k * sin(e))
            patch(up_lid, 6, 2, lambda u, v: lash if v < 0.1 else tone(lid, 0.93), thick=0.004, m=skm, back=False)

            def lo_lid(u, v):
                a = (u * 2 - 1) * 1.2
                e = -(0.72 + low * 0.0 - 0.28 * (abs(u * 2 - 1) ** 2)) * (1 - v) - 1.4 * v
                return (rx * k * sin(-a) * cos(e * 0.9), -ry * k * 1.02 * cos(a) * cos(e * 0.9), rz * k * sin(e))
            patch(lo_lid, 6, 1, lambda u, v: tone(lid, 0.78) if v < 0.1 else tone(lid, 0.95), thick=0.003, m=skm, back=False)


def brow_tuft(f, s, c, x0=0.022, x1=0.098, z=0.057, tilt=0.0, thick=1.0, arch=0.008, m="hair"):
    """An eyebrow laid on the brow ridge of the head shape f: a tapered, combed tuft."""
    pts = []
    for i in range(5):
        t = i / 4; x = x0 + (x1 - x0) * t; zz = z + tilt * (t - 0.4) * 0.05 + arch * sin(pi * min(1, t * 1.15))
        pts.append((s * x, surf_y(f, x, zz) - 0.002, zz))
    w = [0.0105, 0.0125, 0.0115, 0.0085]; cc = col(c); rows = []
    for i, p in enumerate(pts):
        r = (w[i] if i < 4 else 0.003) * thick; k = 1.1 - 0.12 * i
        rows.append([L.G.vert((p[0], p[1] + 0.004, p[2] - r), tone(cc, 0.75 * k)), L.G.vert((p[0], p[1] - 0.0085 * thick, p[2] - r * 0.35), tone(cc, 1.0 * k)),
                     L.G.vert((p[0], p[1] - 0.007 * thick, p[2] + r * 0.5), tone(cc, 1.2 * k)), L.G.vert((p[0], p[1] + 0.006, p[2] + r), tone(cc, 0.95 * k))])
    L.G.face(rows[0], m); L.G.face(rows[-1], m)
    for a, b in zip(rows, rows[1:]):
        for j in range(4):
            L.G.face((a[j], a[(j + 1) % 4], b[(j + 1) % 4], b[j]), m)


# ------------------------------------------------------------------ hair
CROWN = (0.0, 0.05, 0.2)


def strands(N=11, depth=0.007, fine=0.4, swirl=5.0, part_x=0.0, seed=2):
    """Grooves that run from the crown down over the skull (negative = in)."""
    def h(P):
        a = np.arctan2(P[:, 0] - part_x, P[:, 1] - CROWN[1] - 0.0)
        a = a + 0.35 * (noise(P, 9, seed) - 0.5) + (0.2 - P[:, 2]) * swirl * 0.1
        return depth * ((np.abs(np.cos(a * N / 2)) ** 0.7) * 2 - 1.15 + fine * (np.abs(np.cos(a * N * 1.6 + 1.3)) - 0.6))
    return h


def scalp(up=0.017, front=0.085, side=0.0, nape=-0.12, wide=1.0):
    """The skull grown by `up`, minus the face: the hairline sits `front` above the eyes."""
    k = SE((0, 0.02, 0.036), (0.156 * wide + up, 0.166 + up, 0.156 + up))
    face = SE((0, -0.17, -0.075), (0.128 + side, 0.155, 0.075 + front))
    f = cut(0.018, k, face)
    f = both(0.03, f, lambda P: nape - P[:, 2] + 0.35 * np.maximum(0, -P[:, 1] - 0.0))
    return f


def hair_mesh(f, h, c, tris=700, lo=(-0.24, -0.24, -0.26), hi=(0.24, 0.27, 0.32), m="hair", tip=0.75, amp=0.008, w=None, root=0.85):
    cc = C(c)

    def paint(P, N):
        k = 1 + 0.38 * np.clip(h(P) / amp, -1.2, 1.0) + 0.12 * (noise(P, 14, 6) - 0.5)
        k = k * (root + (1.12 - root) * smooth(0.0, 0.2, P[:, 2])) * (1 + 0.18 * np.clip(N[:, 2], 0, 1))
        out = cc[None, :] * k[:, None]
        return out * (tip + (1 - tip) * smooth(-0.2, -0.02, P[:, 2]))[:, None]
    clay(bump(f, h), lo, hi, paint, w=w, m=m, h=0.0075, tris=tris)


# ------------------------------------------------------------------ hands (grip frame: the origin is in the fist)
def hand_shape(s, k=1.0, fingers=4, thin=1.0, nails=False):
    """A loose fist round a bar that runs along Y. s: +1 the left hand (its back faces +X)."""
    X = lambda x, y, z: (s * x * k, y * k, z * k)
    palm = soft(0.02 * k, S.box(X(0.024, 0.0, 0.028), (0.0215 * k, 0.05 * k, 0.045 * k), 0.018 * k), cone(X(0.012, 0, 0.09), X(0.02, 0, 0.045), 0.030 * k, 0.034 * k, (1, 1.15, 1)))
    f = palm
    span = 0.098 if fingers == 4 else 0.10
    for i in range(fingers):
        y = -span / 2 + span * (i + 0.5) / fingers; q = (span / fingers) * 0.56 * thin; dz = -0.006 * (1 - abs(i - (fingers - 1) / 2) / 1.5) - 0.002
        f = soft(0.007 * k, f, chain([X(0.032, y, -0.004), X(0.026, y, -0.046 + dz), X(-0.016, y, -0.052 + dz), X(-0.03, y, -0.018)], [q * k * 1.06, q * k * 1.06, q * k, q * k * 0.86], 0.004 * k))
    th = chain([X(0.004, -0.04, 0.05), X(-0.018, -0.066, 0.024), X(-0.03, -0.062, -0.014)], [0.02 * k * thin, 0.0185 * k * thin, 0.0145 * k * thin], 0.008 * k)
    return soft(0.012 * k, f, th)


def hand(s, c, k=1.0, m="skin", fingers=4, thin=1.0, tris=420, paint=None, w=None):
    f = hand_shape(s, k, fingers, thin)
    cc = C(c)

    def skinp(P, N):
        q = P / k; kn = np.exp(-(((q[:, 0] * s - 0.05) / 0.014) ** 2 + ((q[:, 2] + 0.026) / 0.03) ** 2))
        tipw = np.exp(-(((q[:, 0] * s + 0.03) / 0.018) ** 2 + ((q[:, 2] + 0.02) / 0.022) ** 2))
        o = np.tile(cc, (len(P), 1))
        o = o * (1 - (np.maximum(kn, tipw) * 0.55)[:, None] * (1 - np.array((1, 0.72, 0.64))))
        return o * (1 + 0.06 * (noise(P, 40, 5) - 0.5))[:, None]

    def glovep(P, N):
        q = P / k; o = np.tile(cc, (len(P), 1)) * (1 + 0.16 * (fbm(P, 26, 5, 2) - 0.5))[:, None]
        wear = np.exp(-(((q[:, 0] * s - 0.05) / 0.012) ** 2 + ((q[:, 2] + 0.02) / 0.03) ** 2))
        return o * (1 + 0.45 * wear)[:, None]
    e = 0.12 * k
    clay(f, (-e, -e, -0.11 * k), (e, e, 0.15 * k), paint or (skinp if m in ("skin",) else glovep), w=w, m=m, h=0.0048 * max(1, k), tris=tris)


# ------------------------------------------------------------------ boots (foot frame: x from the middle of the foot, floor at 0)
def boot(B, n, s, x0, c, m, kind="work", f=1.0, top=0.3, rad=None, sole="sole", w=None, toe=1.0, tris=420, lace="#d8cbb0", ankle_r=0.06):
    """The foot and its sole. The shaft is a trouser-like loft made by characters.body(). kind: work (laces, toe cap),
    riding (smooth, strap and buckle), plate (sabaton lames), sneaker, dress."""
    fo = lambda y: -y * f
    big = {"work": 1.06, "riding": 1.0, "plate": 1.08, "sneaker": 1.0, "dress": 0.92, "soft": 1.0}[kind]
    q = f * big; ty = 0.158 * f * toe
    heel = SE((0, 0.036 * f, 0.062), (0.052 * q, 0.062 * f, 0.062))
    inst = cone((0, 0.004, 0.12), (0, -0.085 * f, 0.07), ankle_r * 0.98, 0.047 * q)
    to = SE((0, -ty, 0.05), (0.062 * q, 0.08 * f, 0.046 if kind != "work" else 0.052))
    ball = SE((0, -0.09 * f, 0.045), (0.064 * q, 0.085 * f, 0.044))
    shaft = cone((0, 0.004, 0.115), (0, 0.004, 0.2), ankle_r, ankle_r * 1.02)
    g = soft(0.05, soft(0.03, heel, inst, shaft), soft(0.02, to, ball))
    if kind == "work":
        g = bump(g, lambda P: 0.0045 * smooth(-0.128 * f, -0.137 * f, P[:, 1]))
    if kind == "plate":
        g = bump(g, lambda P: 0.006 * (((-P[:, 1] / (0.042 * f)) % 1.0) - 0.5) * smooth(-0.02, -0.05, P[:, 1]))

    def cr(P):                      # creases where the ankle and the toes bend
        a = ridge((P[:, 2] - P[:, 1] * 0.55) * 170 + noise(P, 12, 3) * 3) * bell(P[:, 2] - P[:, 1] * 0.3, 0.135, 0.03) * smooth(0.05, -0.02, P[:, 1])
        b = ridge(P[:, 1] * 190 + noise(P, 14, 4) * 3) * bell(P[:, 1], -0.095 * f, 0.026) * smooth(0.05, 0.075, P[:, 2])
        return 0.0035 * (a + b) if kind in ("work", "riding", "sneaker", "soft") else 0 * a
    g = bump(g, cr)
    g = both(0.006, g, lambda P: 0.02 - P[:, 2])
    base = C(c)

    def paint(P, N):
        k = 1 + 0.2 * (fbm(P, 20, 8, 2) - 0.5) + 0.35 * np.clip(cr(P) / 0.0035, -1, 1)
        o = base[None, :] * k[:, None]
        if kind == "work":
            o = o * (1 + 0.28 * (P[:, 1] < -0.134 * f))[:, None]
        scuff = np.clip((noise(P, 34, 11) - 0.45) * 3, 0, 1) * smooth(-0.13 * f, -0.2 * f, P[:, 1])
        o = o * (1 + 0.5 * scuff)[:, None] + 0.03 * scuff[:, None]
        if m != "metal":
            o = mixp(o, C("#6b5a44") * np.ones_like(o), (1 - smooth(0.02, 0.075, P[:, 2])) * 0.45 * (0.5 + noise(P, 18, 13)))
        return o
    zt = min(0.19, top - 0.02)
    g = both(0.0, g, lambda P: P[:, 2] - zt)
    with at((x0, 0, 0)):
        e = 0.1 * f * max(1, big)
        clay(g, (-e, -0.27 * f * max(1, toe), 0.0), (e, 0.13 * f, 0.22), paint, w=w, m=m, h=0.007, tris=tris)
        # the sole: welt, tread, heel block
        out = []
        for i in range(12):
            a = 2 * pi * i / 12; ca, sa = cos(a), sin(a)
            ln = (ty + 0.082 * f) if sa > 0 else 0.1 * f
            wd = 0.066 * q * (1.0 if sa > 0 else 0.86) * (0.9 if 0 < sa < 0.35 else 1.0)
            out.append((ca * abs(ca) ** -0.18 * wd if abs(ca) > 1e-6 else 0.0, sa * abs(sa) ** -0.12 * ln if abs(sa) > 1e-6 else 0.0))
        hh = 0.03 if kind in ("work", "sneaker") else 0.022
        fw = "foot_" + n
        rows = []
        for z, k, cc in ((0.0, 0.95, tone(sole, 0.7)), (0.008, 1.0, sole), (hh, 1.02, tone(sole, 1.3))):
            rows.append([L.G.vert((x * k, -y * k, z), cc, fw) for x, y in out])
        for a_, b_ in zip(rows, rows[1:]):
            for j in range(12):
                L.G.face((a_[j], a_[(j + 1) % 12], b_[(j + 1) % 12], b_[j]))
        L.G.face(rows[-1])
        if kind in ("work", "sneaker"):                       # tongue and laces
            F = lambda y: _top(g, y)
            for i, y in enumerate((-0.045, -0.07, -0.095)):
                y *= f; z = F(y) + 0.007; ww = 0.03 * f
                pipe([(-ww, y + 0.006, _top(g, y + 0.006, ww) + 0.006), (0, y - 0.004, z + 0.003), (ww, y + 0.006, _top(g, y + 0.006, ww) + 0.006)], 0.0068, lace, seg=4, w=fw)
        if kind == "riding":
            y = -0.045 * f; r = 0.05 * q
            pipe([(-r * 1.05, y + 0.03, 0.045), (-r * 0.8, y, _top(g, y, r * 0.75) + 0.004), (0, y - 0.006, _top(g, y, 0) + 0.006), (r * 0.8, y, _top(g, y, r * 0.75) + 0.004), (r * 1.05, y + 0.03, 0.045)], 0.009, tone(c, 0.65), seg=5, w=fw, m="leather")
            with trim():
                rbox((0.012, 0.03, 0.03), (s * r * 0.98, y + 0.012, 0.075), "brass", r=0.005, w=fw, m="metal")


def _top(g, y, x=0.0):
    zs = np.linspace(0.24, 0.0, 200); d = g(np.stack([np.full(200, x), np.full(200, y), zs], 1))
    return zs[np.argmax(d < 0)] if (d < 0).any() else 0.05
