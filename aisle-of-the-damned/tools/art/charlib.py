"""Mesh-building library for the Aisle of the Damned character pass (used by characters.py).

Everything is generated as raw vertices / faces / vertex colours / bone weights, so one character is a
single skinned mesh with painted vertex colours and three or four materials:

  loft()   stacked superellipse rings along local Z (bodies, limbs, hats, bottles), with per-ring colour + weight
  ell()    ellipsoid
  rbox()   chamfered box (reads as a bevel once the weighted-normal modifier is on)
  pipe()   round tube along a polyline (straps, ropes, handles)
  shell()  a partial ring slab that hugs a loft profile (aprons, vests, tabards, coats, shields)
  prism()  an extruded 2D outline (blades, boards)

Round 2 adds three things every vertex / face can carry besides colour and weights:

  part     with part("helm"): ...   geometry inside goes to its own mesh in the GLB (same rig), so chars.js can
           show and hide it: the class hat, the helmet and shoulder pieces that appear when they are equipped,
           the class's signature weapons. Everything else is the "body".
  region   with reg("legs"): ...    which gear slot the surface belongs to (REGIONS). Stored in the UV channel
           (u = region, v = trim) so the character shader can restyle a slot by what is equipped in it.
  trim     with trim(): ... / R(..., t=True)   the accent of that slot (hems, buckles, crests, rims): it takes the
           rarity colour of the equipped item.

Every primitive makes a closed manifold, so face winding is fixed afterwards by recalc_face_normals.
Colours are given as sRGB hex / palette names and stored linear.
"""
import bpy, bmesh, math, json, struct, os, sys
import numpy as np
from math import sin, cos, pi, radians, copysign
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree
import charsdf as S

# ------------------------------------------------------------------ colour
PAL = {
    "skin": "#f2c9a4", "skin_hero": "#fff1e6", "skin_tan": "#d9a273", "skin_brown": "#9c6a45", "skin_dark": "#6f4a33",
    "skin_pale": "#f6dccb", "eye": "#1d1512", "white": "#f6f3ea", "black": "#16161b", "blush": "#e89a86",
    "steel": "#8f9baa", "steel_d": "#5e6877", "iron": "#4a4f5a", "gold": "#f2c238", "gold_d": "#b98a1c", "brass": "#c99a3e",
    "wood": "#8f5d33", "wood_d": "#5f3c20", "wood_l": "#b98950", "leather": "#7d4f2c", "leather_d": "#553419",
    "apron": "#f2e7c9", "apron_d": "#d8c69c", "cream": "#f4ead2", "paper": "#d2ad72", "card": "#c69b5c", "card_d": "#a47c44",
    "uniform": "#1fa396", "uniform_d": "#157a72", "visor": "#fbc81e", "yellow": "#fbd42a", "orange": "#f58a1f",
    "red": "#d8362e", "red_d": "#9c2222", "blood": "#a82428", "wine": "#7c1f2e", "pink": "#f08aa0",
    "blue": "#3f72d6", "blue_d": "#2c4f9c", "navy": "#2a3354", "denim": "#4a6fb0", "sky": "#7fb6ea",
    "green": "#3f9a4c", "green_d": "#2a6e38", "khaki": "#b99c62", "khaki_d": "#8d7546", "olive": "#6d7a3a",
    "purple": "#7442b4", "purple_d": "#4a2878", "violet": "#9a6ad8", "charcoal": "#3c4352", "charcoal_d": "#2a2f3b",
    "hood": "#2d2d3b", "hood_l": "#4a4a62", "coat": "#b08a56", "coat_d": "#86663c", "tan": "#c9a56a",
    "brown": "#7a5230", "brown_d": "#543620", "grey": "#8a8f98", "grey_l": "#c4c8cf", "grey_d": "#555a64",
    "hair_brown": "#5a3a22", "hair_black": "#24201f", "hair_blond": "#e6c25a", "hair_red": "#c8622a", "hair_grey": "#c9c9cf",
    "glow": "#7dffd0", "glow_b": "#7fe0ff", "slime": "#69d84a", "slime_d": "#3c9a2c", "mop": "#e8e6dc", "rope": "#d8c08a",
    "sole": "#2b2622", "boot": "#5d3d24", "pants": "#4b4f5e", "teal_d": "#12605a",
}


def _lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def col(x):
    """Palette name / '#rrggbb' / linear tuple -> linear rgb tuple."""
    if isinstance(x, str):
        x = PAL.get(x, x)
        if isinstance(x, str):
            return tuple(_lin(int(x[i:i + 2], 16) / 255) for i in (1, 3, 5))
    return tuple(x)


def tone(c, k):
    return tuple(min(1.0, v * k) for v in col(c))


def mixc(a, b, t):
    a, b = col(a), col(b)
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


# ------------------------------------------------------------------ geometry accumulator
REGIONS = ["none", "chest", "legs", "feet", "hands", "waist", "head", "shoulders", "main_hand", "off_hand", "ranged", "instrument", "glow"]      # glow: not a slot, chars.js lights it up


TALLY = {} if os.environ.get("AOTD_TALLY") else None      # triangles by the line that made them


class Geo:
    def __init__(self):
        self.v, self.c, self.w, self.f, self.fm, self.n = [], [], [], [], [], []
        self.vr, self.fp = [], []                 # per vertex (region index, trim), per face part name
        self.stack = [(Matrix.Identity(4), "root")]
        self.regs = [(0, False)]
        self.parts = ["body"]
        self.ok = set()                          # faces whose winding is already right (open sheets)

    @property
    def xf(self):
        return self.stack[-1][0]

    @property
    def bone(self):
        return self.stack[-1][1]

    def vert(self, p, c, w=None, t=None, n=None):
        p = self.xf @ Vector(p)
        self.n.append(None if n is None else (self.xf.to_3x3().inverted().transposed() @ Vector(n)).normalized())
        if w is None:
            w = self.bone
        if callable(w):
            w = w(p)
        if isinstance(w, str):
            w = {w: 1.0}
        r = self.regs[-1]
        self.v.append(p); self.c.append(col(c)); self.w.append(w); self.vr.append((r[0], r[1] if t is None else bool(t)))
        return len(self.v) - 1

    def face(self, idx, m="cloth"):
        if TALLY is not None:
            fr = sys._getframe(1); lb = []
            while fr:
                if fr.f_code.co_filename.endswith("characters.py") and fr.f_code.co_name not in ("main", "<module>", "garment", "patch"):
                    lb.append("%s:%d" % (fr.f_code.co_name, fr.f_lineno))
                fr = fr.f_back
            k = (self.parts[-1], lb[0] if lb else "?")
            TALLY[k] = TALLY.get(k, 0) + len(idx) - 2
        self.f.append(tuple(idx)); self.fm.append(m); self.fp.append(self.parts[-1])


G = Geo()


def reset():
    global G
    G = Geo()
    return G


def T(loc=(0, 0, 0), rot=(0, 0, 0), scale=None):
    m = Matrix.Translation(Vector(loc)) @ Euler([radians(a) for a in rot], "XYZ").to_matrix().to_4x4()
    if scale is not None:
        s = (scale, scale, scale) if isinstance(scale, (int, float)) else scale
        m = m @ Matrix.Diagonal((*s, 1.0))
    return m


class at:
    """with at(matrix_or_loc, bone=..., rot=...): primitives inside are placed in that frame / weighted to that bone."""

    def __init__(self, m=None, bone=None, rot=None, scale=None):
        if m is None:
            m = Matrix.Identity(4)
        elif not isinstance(m, Matrix):
            m = T(m, rot or (0, 0, 0), scale)
        self.m, self.bone = m, bone

    def __enter__(self):
        G.stack.append((G.xf @ self.m, self.bone or G.bone))

    def __exit__(self, *a):
        G.stack.pop()


class reg:
    """with reg("legs"): surfaces inside belong to that gear slot. reg("legs", True) = the slot's trim."""

    def __init__(self, name, trim=False):
        self.r = (REGIONS.index(name) if isinstance(name, str) else name, trim)

    def __enter__(self):
        G.regs.append(self.r)

    def __exit__(self, *a):
        G.regs.pop()


class trim:
    """with trim(): the accent of the current slot (takes the rarity colour of the equipped item)."""

    def __init__(self, on=True):
        self.on = on

    def __enter__(self):
        G.regs.append((G.regs[-1][0], self.on))

    def __exit__(self, *a):
        G.regs.pop()


class part:
    """with part("helm"): faces inside go to a separate mesh of that name (same rig)."""

    def __init__(self, name):
        self.name = name

    def __enter__(self):
        G.parts.append(self.name)

    def __exit__(self, *a):
        G.parts.pop()


# ------------------------------------------------------------------ primitives
def R(z, rx, ry=None, c=None, x=0.0, y=0.0, w=None, n=None, t=None):
    return dict(z=z, rx=rx, ry=rx if ry is None else ry, c=c, x=x, y=y, w=w, n=n, t=t)


def _inherit(rings):
    out, c, w = [], None, None
    for r in rings:
        r = dict(r)
        c = r["c"] if r["c"] is not None else c
        w = r["w"] if r["w"] is not None else w
        r["c"], r["w"] = c if c is not None else "white", w
        out.append(r)
    return out


def _pt(r, a, n_def, extra=0.0):
    n = r["n"] or n_def
    e = 2.0 / n
    ca, sa = cos(a), sin(a)
    return (r["x"] + (r["rx"] + extra) * copysign(abs(ca) ** e, ca), r["y"] + (r["ry"] + extra) * copysign(abs(sa) ** e, sa), r["z"])


def loft(rings, seg=12, m="cloth", n=2.0, caps="rr", dome=0.6, a0=0.0):
    """Rings stacked along local Z. caps: two letters for first/last ring: r round, f flat, p point, n none."""
    rings = _inherit(rings)
    rows = [[G.vert(_pt(r, a0 + 2 * pi * j / seg, n), r["c"], r["w"], r["t"]) for j in range(seg)] for r in rings]
    for i in range(len(rows) - 1):
        for j in range(seg):
            G.face((rows[i][j], rows[i][(j + 1) % seg], rows[i + 1][(j + 1) % seg], rows[i + 1][j]), m)
    for end, kind in ((0, caps[0]), (-1, caps[1])):
        r, row = rings[end], rows[end]
        nb = rings[1] if end == 0 else rings[-2]
        d = 1.0 if r["z"] >= nb["z"] else -1.0
        if kind == "n":
            continue
        if kind == "f":
            G.face(row, m)
            continue
        h = dome * min(r["rx"], r["ry"])
        if kind == "r":
            for s_, c_ in ((0.45, 0.9), (0.8, 0.6), (0.96, 0.28)):
                rr = dict(r, rx=r["rx"] * c_, ry=r["ry"] * c_, z=r["z"] + d * h * s_)
                new = [G.vert(_pt(rr, a0 + 2 * pi * j / seg, n), r["c"], r["w"], r["t"]) for j in range(seg)]
                for j in range(seg):
                    G.face((row[j], row[(j + 1) % seg], new[(j + 1) % seg], new[j]), m)
                row = new
        pole = G.vert((r["x"], r["y"], r["z"] + d * h), r["c"], r["w"], r["t"])
        for j in range(seg):
            G.face((row[j], row[(j + 1) % seg], pole), m)


def ell(c, r, color, w=None, seg=12, rings=6, c2=None, m="cloth", rot=None, n=2.0):
    """Ellipsoid at c with radii r. c2 = colour at the bottom (gradient to color at the top)."""
    if isinstance(r, (int, float)):
        r = (r, r, r)
    with at(T(c, rot or (0, 0, 0))):
        rs = []
        for i in range(1, rings):
            lat = -pi / 2 + pi * i / rings
            cc = mixc(c2, color, i / rings) if c2 is not None else color
            rs.append(R(r[2] * sin(lat), r[0] * cos(lat), r[1] * cos(lat), cc, w=w))
        k = (1 - sin(pi / 2 - pi / rings)) * r[2] / max(1e-6, min(rs[0]["rx"], rs[0]["ry"]))
        loft(rs, seg, m, n=n, caps="pp", dome=k)


def rbox(size, c=(0, 0, 0), color="steel", r=0.015, rot=None, w=None, m="cloth"):
    """Chamfered box, size = full extents."""
    h = [s / 2 for s in size]
    r = min(r, min(h) * 0.9)
    with at(T(c, rot or (0, 0, 0))):
        if r <= 1e-5:
            vs = [G.vert((sx * h[0], sy * h[1], sz * h[2]), color, w) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
            for q in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
                G.face([vs[i] for i in q], m)
            return
        g = [[-hh, -hh + r, hh - r, hh] for hh in h]
        idx = {}

        def V(i, j, k):
            key = (i, j, k)
            if key not in idx:
                p = Vector((g[0][i], g[1][j], g[2][k]))
                inner = Vector((max(-h[0] + r, min(h[0] - r, p.x)), max(-h[1] + r, min(h[1] - r, p.y)), max(-h[2] + r, min(h[2] - r, p.z))))
                d = p - inner
                if d.length > 1e-9:
                    p = inner + d.normalized() * r
                idx[key] = G.vert(p, color, w)
            return idx[key]

        for a in range(3):
            for b in range(3):
                for fix in (0, 3):
                    G.face((V(fix, a, b), V(fix, a + 1, b), V(fix, a + 1, b + 1), V(fix, a, b + 1)), m)
                    G.face((V(a, fix, b), V(a + 1, fix, b), V(a + 1, fix, b + 1), V(a, fix, b + 1)), m)
                    G.face((V(a, b, fix), V(a + 1, b, fix), V(a + 1, b + 1, fix), V(a, b + 1, fix)), m)


def pipe(pts, r, color, seg=6, w=None, m="cloth", closed=False):
    """Round tube along a polyline. r is a radius or one radius per point. w may be one weight or one per point."""
    pts = [Vector(p) for p in pts]
    n = len(pts)
    rs = r if isinstance(r, (list, tuple)) else [r] * n
    ws = w if isinstance(w, list) else [w] * n
    cs = color if isinstance(color, list) else [color] * n
    tang = []
    for i in range(n):
        a = pts[i - 1] if (i > 0 or closed) else pts[i]
        b = pts[(i + 1) % n] if (i < n - 1 or closed) else pts[i]
        t = (b - a)
        tang.append(t.normalized() if t.length > 1e-9 else Vector((0, 0, 1)))
    up = Vector((0, 0, 1)) if abs(tang[0].z) < 0.9 else Vector((1, 0, 0))
    u = tang[0].cross(up).normalized()
    rows = []
    for i in range(n):
        u = (u - tang[i] * u.dot(tang[i]))
        u = u.normalized() if u.length > 1e-6 else tang[i].orthogonal().normalized()
        v = tang[i].cross(u)
        rows.append([G.vert(pts[i] + (u * cos(2 * pi * j / seg) + v * sin(2 * pi * j / seg)) * rs[i], cs[i], ws[i]) for j in range(seg)])
    for i in range(n - 1 + (1 if closed else 0)):
        a, b = rows[i], rows[(i + 1) % n]
        for j in range(seg):
            G.face((a[j], a[(j + 1) % seg], b[(j + 1) % seg], b[j]), m)
    if not closed:
        G.face(rows[0], m); G.face(rows[-1], m)


def torus(R_, r, color, c=(0, 0, 0), rot=None, seg=14, tseg=6, w=None, m="cloth", squash=1.0):
    with at(T(c, rot or (0, 0, 0))):
        pipe([(R_ * cos(2 * pi * i / seg), R_ * sin(2 * pi * i / seg) * squash, 0) for i in range(seg)], r, color, tseg, w, m, closed=True)


def shell(rings, a0, a1, seg=8, thick=0.012, m="cloth", n=2.0):
    """A slab that follows the ring profile between angles a0..a1 (degrees, CCW from +X; the front is 270)."""
    rings = _inherit(rings)
    A0, A1 = radians(a0), radians(a1)
    out, inn = [], []
    for r in rings:
        out.append([G.vert(_pt(r, A0 + (A1 - A0) * j / seg, n, thick), r["c"], r["w"], r["t"]) for j in range(seg + 1)])
        inn.append([G.vert(_pt(r, A0 + (A1 - A0) * j / seg, n, 0.0), tone(r["c"], 0.7), r["w"], False) for j in range(seg + 1)])
    nr = len(rings)
    for i in range(nr - 1):
        for j in range(seg):
            G.face((out[i][j], out[i][j + 1], out[i + 1][j + 1], out[i + 1][j]), m)
            G.face((inn[i][j], inn[i + 1][j], inn[i + 1][j + 1], inn[i][j + 1]), m)
    for j in range(seg):
        G.face((out[0][j], inn[0][j], inn[0][j + 1], out[0][j + 1]), m)
        G.face((out[-1][j], out[-1][j + 1], inn[-1][j + 1], inn[-1][j]), m)
    for i in range(nr - 1):
        G.face((out[i][0], out[i + 1][0], inn[i + 1][0], inn[i][0]), m)
        G.face((out[i][seg], inn[i][seg], inn[i + 1][seg], out[i + 1][seg]), m)


def _offset_poly(pts, d):
    n = len(pts)
    area = sum(pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1] for i in range(n))
    sgn = 1.0 if area > 0 else -1.0
    out = []
    for i in range(n):
        p0, p1, p2 = Vector(pts[i - 1]), Vector(pts[i]), Vector(pts[(i + 1) % n])
        e1, e2 = (p1 - p0).normalized(), (p2 - p1).normalized()
        n1, n2 = Vector((-e1.y, e1.x)) * sgn, Vector((-e2.y, e2.x)) * sgn
        mdir = (n1 + n2)
        mdir = mdir.normalized() if mdir.length > 1e-6 else n1
        k = d / max(0.35, mdir.dot(n1))
        out.append((p1.x + mdir.x * k, p1.y + mdir.y * k))
    return out


def prism(pts, t, color, bevel=0.0, m="cloth", w=None, edge=None):
    """Extrude a 2D outline (x, z) to thickness t along local Y. edge = colour of the bevelled rim."""
    if bevel > 0:
        ins = _offset_poly(pts, bevel)
        loops = [(ins, -t / 2, color), (pts, -t / 2 + bevel, edge or color), (pts, t / 2 - bevel, edge or color), (ins, t / 2, color)]
    else:
        loops = [(pts, -t / 2, color), (pts, t / 2, color)]
    rows = [[G.vert((x, y, z), cc, w) for x, z in lp] for lp, y, cc in loops]
    n = len(pts)
    for i in range(len(rows) - 1):
        for j in range(n):
            G.face((rows[i][j], rows[i][(j + 1) % n], rows[i + 1][(j + 1) % n], rows[i + 1][j]), m)
    G.face(rows[0], m); G.face(rows[-1], m)


# ------------------------------------------------------------------ sculpted forms (charsdf.py) and slabs
TK = 1.0            # the share of its triangle target each sculpt gets (characters.py fits it to the budget)
DRY = None          # a list: only note what would be sculpted (part, is it the head, triangles), make nothing


def clay(f, lo, hi, c, w=None, m="cloth", h=0.008, tris=800, dens=None, t=None):
    """Sculpt the shape f (charsdf) inside the box lo..hi and add it: c a colour or fn(P, N) -> (n, 3) linear,
    w as everywhere, t None or fn(P) -> bools (trim). Normals come from the shape itself."""
    head = G.bone == "head"
    if DRY is not None:
        DRY.append((G.parts[-1], head, tris)); return
    tris = int(tris * ((1 + TK) / 2 if head else TK))
    P, N, F = S.sculpt(f, lo, hi, h, tris, dens)
    cs = np.asarray(c(P, N)) if callable(c) else np.tile(np.array(col(c)), (len(P), 1))
    ts = t(P) if callable(t) else [t] * len(P)
    M3 = G.xf.to_3x3().inverted().transposed()
    base = len(G.v)
    for p, n, cc, tt in zip(P, N, cs, ts):
        G.vert(p, tuple(np.clip(cc, 0, 1)), w, None if tt is None else bool(tt))
        G.n[-1] = (M3 @ Vector(n)).normalized()
    for q in F:
        G.face([base + i for i in q], m)


def patch(fn, nu, nv, c, thick=0.012, m="cloth", w=None, t=None, inner=None, wrap=False, crown=0.0, back=True):
    """A slab over a surface: fn(u, v) -> (x, y, z), u and v 0..1. c, w, t may be fn(u, v). Thickness grows along
    the surface normal; the rim is closed. crown: extra thickness in the middle (a cushioned plate). back=False
    leaves out the side nobody sees (or back(v) -> bool, row by row)."""
    e = 1e-3
    val = lambda k, u, v: k(u, v) if callable(k) else k
    out, inn = [], []; f0 = len(G.f)
    for i in range(nv + 1):
        v = i / nv; ro, ri = [], []
        for j in range(nu + (0 if wrap else 1)):
            u = j / nu
            p = Vector(fn(u, v))
            du = Vector(fn(min(1, u + e), v)) - Vector(fn(max(0, u - e), v)); dv = Vector(fn(u, min(1, v + e))) - Vector(fn(u, max(0, v - e)))
            n = du.cross(dv)
            n = n.normalized() if n.length > 1e-12 else Vector((0, 0, 1))
            cc, tt = val(c, u, v), val(t, u, v)
            ww = w if (w is None or isinstance(w, (str, dict))) else (w(u, v) if w.__code__.co_argcount == 2 else w)
            cu = 4 * v * (1 - v) * (1 if wrap else 4 * u * (1 - u))
            ro.append(G.vert(p + n * (thick + crown * cu), cc, ww, tt))
            ri.append(G.vert(p, inner if inner is not None else tone(cc, 0.6), ww, False if tt is not None else None))
        out.append(ro); inn.append(ri)
    cols = nu if wrap else nu
    J = lambda j: j % nu if wrap else j
    for i in range(nv):
        for j in range(cols):
            G.face((out[i][j], out[i][J(j + 1)], out[i + 1][J(j + 1)], out[i + 1][j]), m)
            if back(i / nv) if callable(back) else back:
                G.face((inn[i][j], inn[i + 1][j], inn[i + 1][J(j + 1)], inn[i][J(j + 1)]), m)
    for j in range(cols):
        G.face((out[0][j], inn[0][j], inn[0][J(j + 1)], out[0][J(j + 1)]), m)
        G.face((out[-1][j], out[-1][J(j + 1)], inn[-1][J(j + 1)], inn[-1][j]), m)
    if not wrap:
        for i in range(nv):
            G.face((out[i][0], out[i + 1][0], inn[i + 1][0], inn[i][0]), m)
            G.face((out[i][-1], inn[i][-1], inn[i + 1][-1], out[i + 1][-1]), m)
    if thick < 0:
        for i in range(f0, len(G.f)):
            G.f[i] = G.f[i][::-1]
    G.ok.update(range(f0, len(G.f)))


def lock(pts, r, c, c2=None, w=None, m="hair", flat=0.55, up=(0, 0, 1)):
    """One lock of hair / fur / a leaf: a pointed, ridged strand along pts. r: greatest half width."""
    pts = [Vector(p) for p in pts]; n = len(pts)
    prof = [0.75, 1.0, 0.85, 0.55, 0.3][:n - 1] if n > 3 else [0.8, 0.8][:n - 1]
    rows = []; cc0 = col(c); cc1 = col(c2 if c2 is not None else tone(c, 0.72))
    for i, p in enumerate(pts[:-1]):
        t = (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
        out = Vector(up) - t * t.dot(Vector(up))
        out = out.normalized() if out.length > 1e-6 else t.orthogonal().normalized()
        side = t.cross(out); k = r * prof[min(i, len(prof) - 1)]; cc = mixc(cc0, cc1, i / (n - 1)); ww = w[i] if isinstance(w, list) else w
        rows.append([G.vert(p + side * k, tone(cc, 0.86), ww), G.vert(p + out * k * flat, tone(cc, 1.12), ww), G.vert(p - side * k, tone(cc, 0.86), ww), G.vert(p - out * k * flat * 0.6, tone(cc, 0.7), ww)])
    tip = G.vert(pts[-1], cc1, w[-1] if isinstance(w, list) else w)
    G.face(rows[0], m)
    for a, b in zip(rows, rows[1:]):
        for j in range(4):
            G.face((a[j], a[(j + 1) % 4], b[(j + 1) % 4], b[j]), m)
    for j in range(4):
        G.face((rows[-1][j], rows[-1][(j + 1) % 4], tip), m)


# ------------------------------------------------------------------ bake + export
# wear: how much raised edges lighten and hollows darken; warm: shadows lean warm (skin) instead of cool.
MATS = {
    "cloth": dict(rough=0.88, metal=0.0, wear=0.35, name="srfw_cloth"),
    "leather": dict(rough=0.56, metal=0.0, wear=0.8, name="srfw_leather"),
    "skin": dict(rough=0.55, metal=0.0, wear=0.0, warm=1, name="srfw_skin"),
    "hair": dict(rough=0.62, metal=0.0, wear=0.45, name="srfw_fur"),
    "gloss": dict(rough=0.22, metal=0.0, wear=0.0),
    "metal": dict(rough=0.38, metal=0.6, wear=0.9, name="srfw_iron"),
    "brass": dict(rough=0.4, metal=0.6, wear=0.9, name="srfw_brass"),
    "glow": dict(rough=0.4, metal=0.0, emit=(0.35, 1.0, 0.75), estr=1.0),
    "glow_b": dict(rough=0.4, metal=0.0, emit=(0.35, 0.8, 1.0), estr=1.0),
    "glow_w": dict(rough=0.4, metal=0.0, emit=(1.0, 0.9, 0.55), estr=1.0),
    "glow_r": dict(rough=0.4, metal=0.0, emit=(1.0, 0.25, 0.15), estr=1.0),
    "wing": dict(rough=0.25, metal=0.0, emit=(0.55, 0.8, 1.0), estr=0.45, alpha=0.62),
}
_matcache = {}


def _mat(key):
    if key not in _matcache:
        d = MATS[key]
        m = bpy.data.materials.new(d.get("name", key))
        m.use_nodes = True
        m.use_backface_culling = True
        b = m.node_tree.nodes.get("Principled BSDF")
        b.inputs["Base Color"].default_value = (1, 1, 1, 1)
        b.inputs["Roughness"].default_value = d["rough"]
        b.inputs["Metallic"].default_value = d["metal"]
        if "emit" in d:
            b.inputs["Emission Color"].default_value = (*d["emit"], 1)
            b.inputs["Emission Strength"].default_value = d["estr"]
        if "alpha" in d:
            b.inputs["Alpha"].default_value = d["alpha"]
            m.use_backface_culling = False
            try:
                m.surface_render_method = "BLENDED"
            except Exception:
                m.blend_method = "BLEND"
        _matcache[key] = m
    return _matcache[key]


_AO_DIRS = None


def _ao_dirs():
    global _AO_DIRS
    if _AO_DIRS is None:
        ds = []
        for i in range(20):  # spiral over the hemisphere, z up
            t = (i + 0.5) / 20
            el = math.acos(1 - t * 0.92)
            az = i * 2.399963
            ds.append(Vector((sin(el) * cos(az), sin(el) * sin(az), cos(el))))
        _AO_DIRS = ds
    return _AO_DIRS


def _split(g, drop=()):
    """Faces by part -> {part: dict(verts=[global index], faces=[local tuples], mats=[key])}; "body" first."""
    parts = {}
    for fi, (f, m, p) in enumerate(zip(g.f, g.fm, g.fp)):
        if p in drop:
            continue
        d = parts.setdefault(p, dict(verts=[], faces=[], mats=[], vmap={}, ok=[]))
        nf = []
        for vi in f:
            j = d["vmap"].get(vi)
            if j is None:
                j = d["vmap"][vi] = len(d["verts"])
                d["verts"].append(vi)
            nf.append(j)
        d["faces"].append(tuple(nf)); d["mats"].append(m); d["ok"].append(fi in g.ok)
    return dict(sorted(parts.items(), key=lambda kv: (kv[0] != "body", kv[0])))


def _mesh(name, g, d, scale, ao, occluders):
    """One part -> a painted Blender mesh. occluders: BVH trees that also shade it (the body under a helmet).
    Returns (mesh, bvh of this part)."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(g.v[i] * scale) for i in d["verts"]], [], d["faces"])
    keys = []
    for k in d["mats"]:
        if k not in keys:
            keys.append(k)
    for k in keys:
        me.materials.append(_mat(k))
    me.polygons.foreach_set("material_index", [keys.index(k) for k in d["mats"]])
    bm = bmesh.new(); bm.from_mesh(me)
    bm.faces.ensure_lookup_table(); ok = d.get("ok") or [False] * len(bm.faces)
    bmesh.ops.recalc_face_normals(bm, faces=[f_ for f_, k in zip(bm.faces, ok) if not k])
    bm.verts.ensure_lookup_table()
    # normals: the sculpted forms bring their own; everything else is weighted by face area (flat faces stay flat)
    nv = len(bm.verts); nrm = np.zeros((nv, 3)); mats = [None] * nv
    for fc in bm.faces:
        an = np.array(fc.normal) * fc.calc_area(); k = keys[fc.material_index]
        for v in fc.verts:
            nrm[v.index] += an; mats[v.index] = k
    nrm /= np.maximum(np.linalg.norm(nrm, axis=1), 1e-12)[:, None]
    for i, vi in enumerate(d["verts"]):
        n = g.n[vi]
        if n is not None:
            n = np.array(n)
            nrm[i] = n if n @ nrm[i] > -0.2 else nrm[i]
    bvh = BVHTree.FromBMesh(bm)
    trees = [bvh] + list(occluders)
    co = np.array([v.co for v in bm.verts]); dirs = np.array(_ao_dirs())
    # raised edges and hollows, from the ring of neighbours
    curv = np.zeros(nv)
    for v in bm.verts:
        s = 0.0; n = nrm[v.index]
        for e in v.link_edges:
            q = np.array(e.other_vert(v).co) - co[v.index]; l = np.linalg.norm(q)
            if l > 1e-7:
                s += (q @ n) / l
        curv[v.index] = -s / max(1, len(v.link_edges))
    reach = 0.42 * scale
    cols = np.zeros((nv, 3))
    for i in range(nv):
        n = Vector(nrm[i])
        up = Vector((0, 0, 1)) if abs(n.z) < 0.95 else Vector((1, 0, 0))
        tx = n.cross(up).normalized(); ty = n.cross(tx)
        o = Vector(co[i]) + n * 0.01
        W = dirs @ np.array((tx, ty, n))
        hit = 0.0
        for wd in W:
            best = None
            wv = Vector(wd)
            for t in trees:
                h = t.ray_cast(o, wv, reach)
                if h[0] is not None and (best is None or h[3] < best):
                    best = h[3]
            if best is not None:
                hit += 1.0 - 0.6 * (best / reach)
        occ = min(1.0, hit / len(dirs) * 1.4)
        mk = MATS[mats[i]] if mats[i] else MATS["cloth"]
        glow = "emit" in mk or g.vr[d["verts"][i]][0] == GLOW
        k = 1.0 if glow else 1.0 - ao * occ
        if not glow:
            k *= 0.86 + 0.18 * (n.z * 0.5 + 0.5)                       # sky light
            k *= 0.80 + 0.20 * min(1.0, max(0.0, co[i][2]) / (0.8 * scale))   # grounded: darker toward the feet
        c = np.array(g.c[d["verts"][i]])
        wr = mk.get("wear", 0.0)
        if wr:
            e = max(-1.0, min(1.0, curv[i] * 1.9))
            if e > 0.12:
                e = (e - 0.12) * wr; c = c * (1 + 0.55 * e) + 0.10 * e * (c.mean() * 0.5 + 0.12)
            elif e < 0:
                c = c * (1 + 0.42 * e * wr)
        sh = 1.0 - k
        if mk.get("warm"):       # light comes through skin: its shadows stay warm
            cols[i] = c * (k + sh * 0.20, k - sh * 0.03, k - sh * 0.08)
        else:                    # painted shadows lean cool and a little saturated instead of plain grey
            cols[i] = c * (k - sh * 0.10, k - sh * 0.04, k + sh * 0.12)
    bm.to_mesh(me); bm.free()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    ca = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    ca.data.foreach_set("color", np.concatenate([np.clip(cols, 0, 1), np.ones((nv, 1))], 1).astype(np.float32).ravel())
    me.color_attributes.active_color = ca
    me.color_attributes.render_color_index = 0
    # gear slot + trim in the UV channel: u = (region + 0.5) / 16, v = 0.75 for trim, 0.25 otherwise
    uv = me.uv_layers.new(name="UVMap")
    vr = np.array([((g.vr[i][0] + 0.5) / 16.0, 0.75 if g.vr[i][1] else 0.25) for i in d["verts"]])
    li = np.empty(len(me.loops), dtype=np.int32); me.loops.foreach_get("vertex_index", li)
    uv.data.foreach_set("uv", vr[li].astype(np.float32).ravel())
    me.normals_split_custom_set_from_vertices([tuple(n) for n in nrm])
    return me, bvh


GLOW = REGIONS.index("glow")


def economise(g, drop=()):
    """At most 6 materials per character (a draw call each, per part): what glows becomes gloss in the "glow" region,
    lit by chars.js in its vertex colour; a few scraps of fur (brows) or metal (a buckle) borrow a neighbour's surface."""
    for i, m in enumerate(g.fm):
        if m and m.startswith("glow"):
            for vi in g.f[i]:
                if g.vr[vi][0] != GLOW:
                    g.vr[vi] = (GLOW, False)
                    g.c[vi] = tuple(0.85 * e + 0.15 * c for e, c in zip(MATS[m]["emit"], g.c[vi]))
            g.fm[i] = "gloss"
    n = {}
    for i, m in enumerate(g.fm):
        if g.fp[i] not in drop:
            k = {None: "cloth", "brass": "metal"}.get(m, m)
            n[k] = n.get(k, 0) + len(g.f[i]) - 2
    for frm, to, most in (("hair", "skin", 200), ("metal", "gloss", 360)):
        if len(n) > 6 and 0 < n.get(frm, 0) <= most:
            g.fm[:] = [to if (m == frm or (frm == "metal" and m == "brass")) else m for m in g.fm]; del n[frm]


def build_character(name, joints, scale=1.0, ao=0.62, drop=()):
    """Turn the accumulated geometry into skinned Blender objects (one per part) on one armature.
    The body mesh is called <name>, the others p_<part>. Returns (objects, armature, {part: tris})."""
    g = G
    economise(g, drop)
    # armature: every bone points +Y with no roll, so its rest orientation is the identity
    ad = bpy.data.armatures.new(name + "_rig")
    arm = bpy.data.objects.new(name + "_rig", ad)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for b, (p, par) in joints.items():
        eb = ad.edit_bones.new(b)
        eb.head = Vector(p) * scale
        eb.tail = Vector(p) * scale + Vector((0, 0.06, 0))
        eb.roll = 0.0
        if par:
            eb.parent = ad.edit_bones[par]
    bpy.ops.object.mode_set(mode="OBJECT")
    objs, tris, body_bvh = [], {}, None
    for pname, d in _split(g, drop).items():
        me, bvh = _mesh(name if pname == "body" else "p_" + pname, g, d, scale, ao, [body_bvh] if body_bvh and not pname.startswith(("prop_", "skill_")) else [])
        if pname == "body":
            body_bvh = bvh
        ob = bpy.data.objects.new(me.name, me)
        bpy.context.scene.collection.objects.link(ob)
        groups = {}
        for i, vi in enumerate(d["verts"]):
            w = g.w[vi]
            tot = sum(w.values()) or 1.0
            for b, x in w.items():
                if x <= 0.001:
                    continue
                if b not in joints:
                    raise KeyError("%s: weight to unknown bone %s" % (name, b))
                if b not in groups:
                    groups[b] = ob.vertex_groups.new(name=b)
                groups[b].add([i], x / tot, "REPLACE")
        ob.parent = arm
        am = ob.modifiers.new("arm", "ARMATURE"); am.object = arm
        objs.append(ob)
        tris[pname] = sum(len(p.vertices) - 2 for p in me.polygons)
    return objs, arm, tris


def build_object(name, joints, scale=1.0, ao=0.62):
    """Round 1 entry point: everything in one mesh. Returns (obj, arm, tris)."""
    for i in range(len(G.fp)):
        G.fp[i] = "body"
    objs, arm, tris = build_character(name, joints, scale, ao)
    return objs[0], arm, tris["body"]


def build_rigid(name, scale=1.0, ao=0.55):
    """The accumulated geometry as one plain (unskinned) object: the hand-held gear kit. Returns (obj, tris)."""
    d = dict(verts=list(range(len(G.v))), faces=list(G.f), mats=list(G.fm))
    me, _ = _mesh(name, G, d, scale, ao, [])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob, sum(len(p.vertices) - 2 for p in me.polygons)


def export_glb(path, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_animations=False,
                              export_skins=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_yup=True)
    _pack(path)


def _pack(path):
    """Shrink the file: normals to bytes, colours to 16 bit, UVs to 16 bit, joints and weights to bytes
    (KHR_mesh_quantization, which three.js reads). Positions stay floats."""
    b = open(path, "rb").read()
    jl = struct.unpack_from("<I", b, 12)[0]; js = json.loads(b[20:20 + jl]); bin_ = b[20 + jl + 8:]
    CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
    NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
    kind = {}
    for me in js["meshes"]:
        for p in me["primitives"]:
            for k, i in p["attributes"].items():
                kind[i] = k
            kind[p["indices"]] = "INDEX"
    out, views = b"", []
    for i, a in enumerate(js["accessors"]):
        bv = js["bufferViews"][a["bufferView"]]; n = NC[a["type"]]; ty = CT[a["componentType"]]
        if bv.get("byteStride") and bv["byteStride"] != n * np.dtype(ty).itemsize:
            raise ValueError("interleaved")
        d = np.frombuffer(bin_, ty, a["count"] * n, bv.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, n)
        k = kind.get(i, "")
        fl = d.astype(np.float64) / (np.iinfo(ty).max if a.get("normalized") else 1)
        stride = None
        if k == "NORMAL":
            d = np.concatenate([np.round(fl * 127), np.zeros((len(d), 1))], 1).astype(np.int8); a.update(componentType=5120, normalized=True); stride = 4
        elif k.startswith("COLOR"):
            d = np.round(np.clip(fl, 0, 1) * 65535).astype(np.uint16); a.update(componentType=5123, normalized=True); stride = 2 * n + (2 if n == 3 else 0)
            if n == 3:
                d = np.concatenate([d, np.zeros((len(d), 1), np.uint16)], 1)
        elif k.startswith("TEXCOORD"):
            d = np.round(np.clip(fl, 0, 1) * 65535).astype(np.uint16); a.update(componentType=5123, normalized=True); stride = 4
        elif k.startswith("JOINTS"):
            d = d.astype(np.uint8); a.update(componentType=5121); stride = 4
        elif k.startswith("WEIGHTS"):
            q = np.round(fl * 255).astype(int); q[np.arange(len(q)), q.argmax(1)] += 255 - q.sum(1)
            d = q.astype(np.uint8); a.update(componentType=5121, normalized=True); stride = 4
        elif k == "INDEX" and d.max() < 65535:
            d = d.astype(np.uint16); a.update(componentType=5123)
        a.pop("byteOffset", None); a.pop("min" if k not in ("POSITION",) else "_", None); a.pop("max" if k not in ("POSITION",) else "_", None)
        raw = d.tobytes(); v = dict(buffer=0, byteOffset=len(out), byteLength=len(raw))
        if stride:
            v["byteStride"] = stride
        if k:
            v["target"] = 34963 if k == "INDEX" else 34962
        a["bufferView"] = len(views); views.append(v)
        out += raw + b"\0" * (-len(raw) % 4)
    js["bufferViews"] = views; js["buffers"] = [dict(byteLength=len(out))]
    for key in ("extensionsUsed", "extensionsRequired"):
        js[key] = sorted(set(js.get(key, [])) | {"KHR_mesh_quantization"})
    j = json.dumps(js, separators=(",", ":")).encode(); j += b" " * (-len(j) % 4)
    with open(path, "wb") as fh:
        fh.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(out)) + struct.pack("<II", len(j), 0x4E4F534A) + j + struct.pack("<II", len(out), 0x004E4942) + out)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    for coll in (bpy.data.meshes, bpy.data.armatures):
        for d in list(coll):
            if d.users == 0:
                coll.remove(d)
