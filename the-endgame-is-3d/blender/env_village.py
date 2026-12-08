# Level 4 "THE VILLAGES": static scenery and prop-state models (env_village.glb) for The Endgame is 3D.
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender/env_village.py
#
# Everything is procedural and seeded: a rebuild gives the same meshes. 1 m = 1 world px, +Z up, a building's 2D
# front (south) faces Blender -Y, east is +X. Every object is built round the CENTRE OF ITS RULES FOOTPRINT on the
# ground (never re-centred on its bounding box). Names follow SPEC-FULL: <kind>[_<variant>][__<state>].
# See assets/README-village.md. env_village_stage.py imports build() from here for the preview renders.

import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402
from common import fbm, n3, lerp, clamp, smoothstep, hex_rgb  # noqa: E402

TAU = math.pi * 2

# ------------------------------------------------------------------------------------------------ materials (by role)
# role -> (base colour, kwargs for common.mat). Colours given to the builders below are TARGET colours: the builder
# stores target / base in COLOR_0, so the engine can re-tint a role and keep the variation.

ROLES = {
    'thatch': ('#d9b862', {}),
    'plaster': ('#f0e4c6', {}),
    'wood': ('#8a5a32', {}),
    'stone': ('#b8b09a', {'rough': 0.95}),
    'roof': ('#b5593f', {}),                       # shingles (inn, well)
    'window': ('#2e2a33', {'rough': 0.5}),         # unlit panes
    'window_lit': ('#ffd27a', {'rough': 0.5, 'emit': '#ffb84a', 'emit_strength': 1.2}),
    'metal': ('#c9ccd4', {'rough': 0.35, 'metal': 0.8}),
    'brass': ('#c8a050', {'rough': 0.4, 'metal': 0.5}),
    'painted': ('#ffffff', {}),                    # doors, shutters, flowers, goods: the colour is in COLOR_0
    'awning': ('#ffffff', {}),                     # stall cloth: stripes in COLOR_0
    'cloth': ('#e9dfc4', {}),                      # sacks, sheets, rope
    'water': ('#22343c', {'rough': 0.3}),
    'ember': ('#ff9a3a', {'emit': '#ff7a2a', 'emit_strength': 1.5}),
    'soil': ('#6a4c2e', {'rough': 1.0}),
    'leaf': ('#7bb35c', {'rough': 1.0}),
}

EXACT = {'window', 'window_lit', 'ember'}          # no painted shading on these


def lin(h):
    return hex_rgb(h)[:3]


def material(role):
    base, kw = ROLES[role]
    return C.mat(role, base, kw.get('rough', 0.9), kw.get('metal', 0.0), kw.get('emit'), kw.get('emit_strength', 0.0))


def TR(x=0.0, y=0.0, z=0.0, rz=0.0, rx=0.0, ry=0.0, s=1.0):
    return (Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(rz), 4, 'Z')
            @ Matrix.Rotation(math.radians(ry), 4, 'Y') @ Matrix.Rotation(math.radians(rx), 4, 'X')
            @ Matrix.Scale(s, 4))


# ------------------------------------------------------------------------------------------------ the builder

class Bld:
    """Collects faces with a role (material) and a target colour, then paints COLOR_0 and makes the object.
    All primitives are wound outward by construction (no recalc), so open shapes and decal quads are safe."""

    def __init__(self, name, seed=0, mirror=False):
        self.name = name
        self.seed = seed
        self.mirror = mirror
        self.bm = bmesh.new()
        self.roles = []
        self.Lt = self.bm.faces.layers.float_vector.new('tint')
        self.Lv = self.bm.faces.layers.float.new('vary')
        self.rnd = random.Random(seed * 7919 + 13)

    # -- low level
    def mi(self, role):
        if role not in self.roles:
            self.roles.append(role)
        return self.roles.index(role)

    def tint(self, role, c):
        if c is None:
            return (1.0, 1.0, 1.0)
        if isinstance(c, (int, float)):
            return (c, c, c)
        if isinstance(c, str):
            t, b = lin(c), lin(ROLES[role][0])
            return tuple(t[i] / max(b[i], 1e-4) for i in range(3))
        return tuple(c)

    def v(self, p, M=None):
        p = Vector(p)
        if M is not None:
            p = M @ p
        if self.mirror:
            p.x = -p.x
        return self.bm.verts.new(p)

    def f(self, verts, role, c=None, smooth=False, vary=1.0):
        if self.mirror:
            verts = list(reversed(verts))
        try:
            fc = self.bm.faces.new(verts)
        except ValueError:
            return None
        fc.material_index = self.mi(role)
        fc.smooth = smooth
        fc[self.Lt] = self.tint(role, c)
        fc[self.Lv] = vary
        return fc

    # -- primitives
    def poly(self, pts, role, c=None, M=None, smooth=False, vary=1.0):
        return self.f([self.v(p, M) for p in pts], role, c, smooth, vary)

    def box(self, lo, hi, role, c=None, M=None, taper=(1.0, 1.0), skip='b', zs=None, top_c=None, smooth=False,
            side_c=None, vary=1.0):
        """Axis box lo..hi (then M). taper scales the top about its centre; zs = 4 offsets for the top corners
        (SW, SE, NE, NW); skip: letters of faces to leave out: b t s e n w."""
        x0, y0, z0 = lo
        x1, y1, z1 = hi
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        zs = zs or (0, 0, 0, 0)
        bot = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)]
        top = [(cx + (x - cx) * taper[0], cy + (y - cy) * taper[1], z1 + zs[i]) for i, (x, y, _) in enumerate(bot)]
        b = [self.v(p, M) for p in bot]
        t = [self.v(p, M) for p in top]
        sc = side_c if side_c is not None else c
        if 't' not in skip:
            self.f([t[0], t[1], t[2], t[3]], role, top_c if top_c is not None else c, smooth, vary)
        if 'b' not in skip:
            self.f([b[3], b[2], b[1], b[0]], role, sc, smooth, vary)
        if 's' not in skip:
            self.f([b[0], b[1], t[1], t[0]], role, sc, smooth, vary)
        if 'e' not in skip:
            self.f([b[1], b[2], t[2], t[1]], role, sc, smooth, vary)
        if 'n' not in skip:
            self.f([b[2], b[3], t[3], t[2]], role, sc, smooth, vary)
        if 'w' not in skip:
            self.f([b[3], b[0], t[0], t[3]], role, sc, smooth, vary)

    def loft(self, rings, role, c=None, M=None, smooth=True, band_c=None, cap_top=None, cap_bot=None, cap_c=None,
             vary=1.0):
        """rings: lists of points, each a loop counter-clockwise seen from the end the rings advance toward.
        cap_top/cap_bot: None | 'flat' (n-gon) | a point (fan to it)."""
        R = [[self.v(p, M) for p in ring] for ring in rings]
        n = len(R[0])
        for i in range(len(R) - 1):
            a, b = R[i], R[i + 1]
            col = band_c[i] if band_c else c
            for k in range(n):
                self.f([a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]], role, col, smooth, vary)
        cc = cap_c if cap_c is not None else (band_c[-1] if band_c else c)
        if cap_top is not None:
            r = R[-1]
            if cap_top == 'flat':
                self.f(list(r), role, cc, False, vary)
            else:
                tip = self.v(cap_top, M)
                for k in range(n):
                    self.f([r[k], r[(k + 1) % n], tip], role, cc, smooth, vary)
        if cap_bot is not None:
            r = R[0]
            cb = band_c[0] if band_c else c
            if cap_bot == 'flat':
                self.f(list(reversed(r)), role, cb, False, vary)
            else:
                tip = self.v(cap_bot, M)
                for k in range(n):
                    self.f([r[(k + 1) % n], r[k], tip], role, cb, smooth, vary)
        return R

    def lathe(self, profile, segs, role, c=None, M=None, squash=(1.0, 1.0), phase=0.0, **kw):
        """profile: [(radius, z), ...] going up, spun round Z."""
        rings = [[(r * math.cos((k + phase) / segs * TAU) * squash[0], r * math.sin((k + phase) / segs * TAU) * squash[1], z)
                  for k in range(segs)] for r, z in profile]
        ct = kw.pop('cap_top', None)
        cb = kw.pop('cap_bot', None)
        if ct == 'fan':
            ct = (0, 0, profile[-1][1])
        if cb == 'fan':
            cb = (0, 0, profile[0][1])
        return self.loft(rings, role, c, M, cap_top=ct, cap_bot=cb, **kw)

    def blob(self, at, radii, role, c=None, seg=(6, 4), M=None, half=False, **kw):
        """A low-poly ellipsoid (or its upper half, open below)."""
        u, vv = seg
        rx, ry, rz = (radii, radii, radii) if isinstance(radii, (int, float)) else radii
        T = Matrix.Translation(at) @ Matrix.Diagonal((rx, ry, rz, 1.0))
        if M is not None:
            T = M @ T
        prof = []
        lo = 0 if half else 1
        steps = vv if not half else vv
        for i in range(lo, steps):
            a = (i / steps) * (math.pi / 2) if half else -math.pi / 2 + i / steps * math.pi
            prof.append((math.cos(a), math.sin(a)))
        return self.lathe(prof, u, role, c, T, cap_top=(0, 0, 1), cap_bot=None if half else (0, 0, -1), **kw)

    def pyramid(self, at, r, h, role, c=None, n=4, M=None):
        ring = [(at[0] + r * math.cos(k / n * TAU), at[1] + r * math.sin(k / n * TAU), at[2]) for k in range(n)]
        self.loft([ring], role, c, M, smooth=False, cap_top=(at[0], at[1], at[2] + h))

    # -- finish
    def finish(self, coll=None):
        bm = self.bm
        loose = [v for v in bm.verts if not v.link_faces]
        if loose:
            bmesh.ops.delete(bm, geom=loose, context='VERTS')
        bm.normal_update()
        col = bm.loops.layers.float_color.new('Color')
        amp = {'stone': 0.11, 'roof': 0.12, 'wood': 0.07, 'plaster': 0.03, 'thatch': 0.04, 'cloth': 0.04,
               'soil': 0.06}
        for fc in bm.faces:
            t = fc[self.Lt]
            role = self.roles[fc.material_index]
            fv = (C.hash2(fc.index * 31 + self.seed * 101, 7 + self.seed) - 0.5) * 2 * amp.get(role, 0.0) * fc[self.Lv]
            for lp in fc.loops:
                co = lp.vert.co
                if role in EXACT:
                    k = 1.0
                    w = (1.0, 1.0, 1.0)
                else:
                    n = lp.vert.normal if fc.smooth else fc.normal
                    g = 0.8 + 0.2 * smoothstep(0.0, 3.5, co.z)                       # ground contact
                    up = 0.92 + 0.1 * max(0.0, n.z)                                  # sky light
                    nz = 1 + 0.06 * fbm((co.x * 0.33, co.y * 0.33, co.z * 0.33), 2, self.seed)
                    k = g * up * nz * (1 + fv)
                    if role == 'thatch':                                             # streaks down the slope
                        k *= 1 + 0.1 * fbm((co.x * 1.3, co.y * 1.3, co.z * 0.25), 2, self.seed + 3)
                    w = (1.0, 0.985 + 0.015 * k, 0.94 + 0.06 * k)                    # shadows lean cool-violet
                lp[col] = (t[0] * k * w[0], t[1] * k * w[1], t[2] * k * w[2], 1.0)
        bm.faces.layers.float_vector.remove(self.Lt)
        bm.faces.layers.float.remove(self.Lv)
        ob = C.mesh_obj(self.name, bm, [material(r) for r in self.roles], coll)
        ca = ob.data.color_attributes
        ca.active_color = ca['Color']
        ca.render_color_index = ca.find('Color')
        return ob


# ------------------------------------------------------------------------------------------------ wall decals

class Walls:
    """Decal quads and polygons on the four faces of a box hw x hd (half sizes). Points are (u, z) as seen from
    outside the face, u to the right. S: u = x. E: u = y. N: u = -x. W: u = -y."""

    def __init__(self, b, hw, hd):
        self.b, self.hw, self.hd = b, hw, hd

    def p3(self, face, u, z, d):
        if face == 'S':
            return (u, -self.hd - d, z)
        if face == 'E':
            return (self.hw + d, u, z)
        if face == 'N':
            return (-u, self.hd + d, z)
        return (-self.hw - d, -u, z)

    def poly(self, face, pts, role, c=None, d=0.12, vary=1.0):
        self.b.poly([self.p3(face, u, z, d) for u, z in pts], role, c, vary=vary)

    def rect(self, face, u0, u1, z0, z1, role, c=None, d=0.12, vary=1.0):
        self.poly(face, [(u0, z0), (u1, z0), (u1, z1), (u0, z1)], role, c, d, vary)


def super_pt(th, hx, hy, n):
    c, s = math.cos(th), math.sin(th)
    return (hx * math.copysign(abs(c) ** (2 / n), c), hy * math.copysign(abs(s) ** (2 / n), s))


def shade(hexc, k):
    r, g, b = (int(hexc[i:i + 2], 16) for i in (1, 3, 5))
    return '#%02x%02x%02x' % tuple(max(0, min(255, int(round(v * k)))) for v in (r, g, b))


# ------------------------------------------------------------------------------------------------ palette

TIMBER = '#6e452a'
TIMBER_L = '#8a5c36'
THATCH = ['#dcbc66', '#c9a04e']          # v & 1
DAUB = ['#f3e8cb', '#e6d2a6']            # v > 1
DOOR = ['#4f8a80', '#b5523c', '#5b7ba6', '#93703c']
STONE = ['#8f8878', '#a8a08c', '#bdb5a0', '#cfc8b4']
SHINGLE = ['#b5593f', '#8f8674']         # inn roof by seed % 2: red-brown, grey-brown
PLANK = ['#6f4526', '#845630', '#9a683c', '#b07c4a']
FLOWERS = ['#f2b8c6', '#fbf6ea', '#f6e08a', '#e8705a', '#a9c4ee']
AWN = [('#d8473a', '#f4ecd2'), ('#3a6ab0', '#f4ecd2'), ('#4a8a3a', '#e8d23a')]
GOODS = ['#d8473a', '#e8b83a', '#6e9a44', '#c8a064', '#a463e0']
IRON = '#4a4440'

# chimney tops (local x, y, z) for the engine's smoke: filled in by the builders, printed by report()
SMOKE = {}


# ------------------------------------------------------------------------------------------------ shared pieces

def window(W, face, u, z0, w, h, lit, paint=None, box_flowers=None, b=None, seed=0):
    """Frame + pane + cross + optional shutters and a flower box (flower box only on the south face)."""
    W.rect(face, u - w / 2 - 0.4, u + w / 2 + 0.4, z0 - 0.4, z0 + h + 0.4, 'wood', TIMBER, 0.12)
    W.rect(face, u - w / 2, u + w / 2, z0, z0 + h, 'window_lit' if lit else 'window', None, 0.2)
    W.rect(face, u - 0.13, u + 0.13, z0, z0 + h, 'wood', TIMBER, 0.26)
    W.rect(face, u - w / 2, u + w / 2, z0 + h * 0.5 - 0.13, z0 + h * 0.5 + 0.13, 'wood', TIMBER, 0.26)
    if paint:
        for s in (-1, 1):
            x0 = u + s * (w / 2 + 0.5)
            x1 = u + s * (w / 2 + 1.5)
            W.rect(face, min(x0, x1), max(x0, x1), z0 - 0.2, z0 + h + 0.2, 'painted', paint, 0.2)
    if box_flowers is not None and face == 'S':
        y1 = -W.hd
        b.box((u - w / 2 - 0.5, y1 - 0.95, z0 - 1.1), (u + w / 2 + 0.5, y1, z0 - 0.4), 'wood', TIMBER_L, skip='n')
        b.poly([(u - w / 2 - 0.4, y1 - 0.85, z0 - 0.38), (u + w / 2 + 0.4, y1 - 0.85, z0 - 0.38),
                (u + w / 2 + 0.4, y1 - 0.1, z0 - 0.38), (u - w / 2 - 0.4, y1 - 0.1, z0 - 0.38)], 'leaf', '#6aa04e')
        for i in range(3):
            fx = u + (i - 1) * (w / 2) * 0.8
            b.pyramid((fx, y1 - 0.5, z0 - 0.38), 0.42, 0.75, 'painted', FLOWERS[(box_flowers + i) % len(FLOWERS)])


def door(W, u, z0, w, h, paint, arch=1.2, split=False):
    def shape(g):
        return [(u - w / 2 - g, z0), (u + w / 2 + g, z0), (u + w / 2 + g, z0 + h - arch + g * 0.5),
                (u + w * 0.26, z0 + h + g), (u - w * 0.26, z0 + h + g), (u - w / 2 - g, z0 + h - arch + g * 0.5)]
    W.poly('S', shape(0.42), 'wood', TIMBER, 0.14)
    W.poly('S', shape(0.0), 'painted', paint, 0.2)
    if split:
        W.rect('S', u - 0.1, u + 0.1, z0, z0 + h, 'wood', TIMBER, 0.25)
        for s in (-1, 1):
            W.rect('S', u + s * 0.55 - 0.2, u + s * 0.55 + 0.2, z0 + h * 0.42, z0 + h * 0.42 + 0.4, 'brass', None, 0.28)
    else:
        W.rect('S', u + w * 0.22, u + w * 0.22 + 0.42, z0 + h * 0.42, z0 + h * 0.42 + 0.42, 'brass', None, 0.28)


def chimney(b, x, y, z0, z1, w, name, pots=1):
    b.box((x - w / 2, y - w / 2, z0), (x + w / 2, y + w / 2, z1), 'stone', STONE[1], taper=(0.84, 0.84), skip='bt',
          vary=1.6)
    b.box((x - w * 0.5, y - w * 0.5, z1), (x + w * 0.5, y + w * 0.5, z1 + 0.7), 'stone', STONE[2], taper=(1.0, 1.0),
          skip='')
    top = z1 + 0.7
    for i in range(pots):
        px = x + (i - (pots - 1) / 2) * w * 0.48
        b.lathe([(0.52, top), (0.42, top + 1.1)], 5, 'roof', '#b8683f', TR(px, y), cap_top='fan', cap_c='#3a2a22',
                smooth=False)
    SMOKE[name] = (round(x, 2), round(y, 2), round(top + 1.1, 2))


def stone_box(b, at, size, c, rz=0.0, tilt=0.0, vary=1.6):
    sx, sy, sz = size
    b.box((-sx / 2, -sy / 2, 0), (sx / 2, sy / 2, sz), 'stone', c, TR(at[0], at[1], at[2], rz, tilt),
          taper=(0.72, 0.72), vary=vary)


def plank(b, at, L, w, t, c, rz=0.0, ry=0.0, rx=0.0, role='wood'):
    b.box((-L / 2, -w / 2, 0), (L / 2, w / 2, t), role, c, TR(at[0], at[1], at[2], rz, rx, ry), vary=1.4)


def barrel_shape(b, M, segs=7, c=PLANK[1], hoops=True, r=2.0, h=5.3, top_c=PLANK[2]):
    k = r / 2.0
    if hoops:
        prof = [(1.6 * k, 0), (1.93 * k, h * 0.2), (2.0 * k, h * 0.3), (2.0 * k, h * 0.7), (1.93 * k, h * 0.8),
                (1.62 * k, h)]
        band = [c, IRON, shade(c, 1.08), IRON, c]
    else:
        prof = [(1.65 * k, 0), (2.0 * k, h * 0.5), (1.65 * k, h)]
        band = [c, shade(c, 1.08)]
    b.lathe(prof, segs, 'wood', None, M, band_c=band, cap_top='fan', cap_c=top_c, smooth=True)


def wheel(b, M, r=1.7, w=0.45, segs=8, both=True):
    """A cart wheel lying in the XY plane of M (axle = local Z)."""
    b.lathe([(r, 0), (r, w)], segs, 'wood', PLANK[0], M, cap_top='fan', cap_c=PLANK[2], smooth=False,
            cap_bot='fan' if both else None)
    b.lathe([(r * 0.3, w), (r * 0.22, w + 0.22)], 6, 'wood', PLANK[3], M, cap_top='fan', smooth=False)


# ------------------------------------------------------------------------------------------------ cottage

def thatch_roof(b, a, bb, cy, z_e, z_r, rh, tone, brow_x=None, N=20, sag=0.55, wall=(9.75, 5.75), seed=0):
    ts = [0.0, 0.2, 0.42, 0.66, 0.88, 1.0]

    def brow(x, y, k):
        if brow_x is None or y > cy - bb * 0.35:
            return 0.0
        return 1.25 * k * math.exp(-((x - brow_x) / 2.5) ** 2)

    def ring(t, hx=None, hy=None, n=None, z=None, k=1.0, yc=cy):
        hx = hx if hx is not None else lerp(a, rh + 0.6, t ** 0.9)
        hy = hy if hy is not None else lerp(bb, 0.75, t ** 0.8)
        n = n or lerp(8.0, 2.6, t ** 0.6)
        out = []
        for i in range(N):
            x, y = super_pt((i + 0.5) / N * TAU, hx, hy, n)
            y += yc * (1 - t)
            zz = (z if z is not None else z_e + (z_r - z_e) * (1 - (1 - t) ** 1.8))
            zz -= sag * t * (1 - (x / a) ** 2)
            zz += 0.3 * n3((x * 0.28, y * 0.28, t * 2.0), seed) * (1 - t * 0.6) * (1 if z is None else 0.3)
            zz += brow(x, y, k * (1 - t) ** 2)
            out.append((x, y, zz))
        return out

    under = ring(0, wall[0], wall[1], 9.0, z_e - 0.2, 1.0, yc=0.0)
    lip = ring(0, a - 0.12, bb - 0.12, None, z_e - 1.0)
    rings = [under, lip] + [ring(t) for t in ts]
    band = ['#6a5226', shade(tone, 0.62), shade(tone, 0.86), shade(tone, 0.96), tone, shade(tone, 1.05),
            shade(tone, 1.09)]
    b.loft(rings, 'thatch', None, band_c=band, cap_top='flat', smooth=True)
    # the ridge roll: a fat straw sausage bound with dark withies
    L = rh + 1.0
    xs = [-L, -L * 0.62, -L * 0.5, -0.07 * L, 0.07 * L, L * 0.5, L * 0.62, L]
    rr = []
    for x in xs:
        z = z_r - sag * (1 - (x / a) ** 2) + 0.15
        r = 1.3 * (0.8 if abs(x) == L else 1.0)
        rr.append([(x, math.cos((k + 0.5) / 8 * TAU) * r * 1.2, z + math.sin((k + 0.5) / 8 * TAU) * r) for k in range(8)])
    light = shade(tone, 1.14)
    dark = '#8a6a36'
    zt = z_r - sag * (1 - (L / a) ** 2) + 0.05
    b.loft(rr, 'thatch', None, band_c=[light, dark, light, dark, light, dark, light], smooth=True,
           cap_top=(L + 0.8, 0, zt - 0.3), cap_bot=(-L - 0.8, 0, zt - 0.3))


def cottage(v):
    name = 'cottage_%d' % (v + 1)
    b = Bld(name, seed=10 + v)
    tone = THATCH[v & 1]
    daub = DAUB[1 if v > 1 else 0]
    side = -1 if (v & 2) else 1
    lit = v == 1
    paint = DOOR[v]
    hw, hd = 9.55, 5.55
    zt = 7.9
    b.box((-10, -6, 0), (10, 6, 1.1), 'stone', STONE[1], taper=(0.985, 0.975), vary=0.6)
    b.box((-hw, -hd, 1.0), (hw, hd, zt), 'plaster', daub, skip='bt')
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box((sx * 9.45 - 0.5, sy * 5.45 - 0.5, 1.0), (sx * 9.45 + 0.5, sy * 5.45 + 0.5, zt), 'wood', TIMBER,
                  skip='bt')
    W = Walls(b, hw, hd)
    xd = side * 6.3
    xw = (0.0, -side * 6.3)
    # south: the framing, the door, two windows
    for px in (-3.2, 3.2):
        W.rect('S', px - 0.38, px + 0.38, 1.0, zt, 'wood', TIMBER)
    lo, hi = (min(xw) - 3.0, max(xw) + 3.0)
    W.rect('S', max(-8.95, lo), min(8.95, hi), 3.0, 3.6, 'wood', TIMBER)
    W.rect('S', xd - 3.0, xd + 3.0, zt - 0.3, zt + 1.5, 'plaster', daub, 0.0)          # under the thatch eyebrow
    door(W, xd, 1.0, 3.3, 6.0, paint)
    b.box((xd - 2.1, -6.75, 0), (xd + 2.1, -5.9, 0.6), 'stone', STONE[2], taper=(0.92, 0.9), skip='bn')
    for i, x in enumerate(xw):
        window(W, 'S', x, 3.95, 2.3, 2.3, lit, paint, box_flowers=v + i, b=b)
    # gable ends: a rail, two braces, a small window to the east
    for face in ('E', 'W'):
        W.rect(face, -4.95, 4.95, 3.0, 3.6, 'wood', TIMBER)
        W.poly(face, [(-4.6, 3.6), (-3.8, 3.6), (-1.5, zt), (-2.3, zt)], 'wood', TIMBER)
        W.poly(face, [(3.8, 3.6), (4.6, 3.6), (2.3, zt), (1.5, zt)], 'wood', TIMBER)
    W.rect('E' if side < 0 else 'W', -0.9, 0.9, 4.4, 6.2, 'wood', TIMBER)
    W.rect('E' if side < 0 else 'W', -0.6, 0.6, 4.7, 5.9, 'window_lit' if lit else 'window', None, 0.2)
    # roof: small overhang to the south so the wall, door and windows show from the game camera
    thatch_roof(b, 11.2, 7.0, 0.3, 8.0, 17.4, 5.0, tone, brow_x=xd, seed=20 + v)
    if v != 3:
        cx = -6.4 if (v & 1) else 6.4
        chimney(b, cx, 1.6, 9.0, 19.6, 2.9, name)
    return b.finish()


def cottage_down(v):
    """Flat heap, 22 x 16, nothing above ~2.6: two fallen thatch slabs split by a crack, a crumbled daub rim,
    loose timbers, the chimney's stones."""
    name = 'cottage_%d__down' % (v + 1)
    b = Bld(name, seed=40 + v)
    R = b.rnd
    tone = shade(THATCH[v & 1], 0.9)
    daub = DAUB[0]
    flip = -1 if (v & 2) else 1
    # dusty floor
    b.poly([(10.4 * math.cos(k / 12 * TAU) * (1 + 0.06 * math.sin(k * 2.3 + v)),
             7.2 * math.sin(k / 12 * TAU) * (1 + 0.07 * math.cos(k * 1.7 + v)), 0.1) for k in range(12)],
           'plaster', '#b3a384')
    # wall rim: ragged stubs
    stubs = [(-7.6, -5.5, 4.2, 0), (0.6 * flip, -5.5, 3.4, 0), (7.4, -5.5, 3.6, 0), (-9.5, -1.5, 5.0, 90),
             (-9.5, 3.6, 2.6, 90), (9.5, 1.0, 5.6, 90), (-5.6, 5.5, 5.4, 0), (1.5, 5.5, 4.4, 0), (7.2, 5.5, 3.4, 0)]
    for i, (x, y, L, rz) in enumerate(stubs):
        h = 1.0 + 1.5 * R.random()
        zs = [(R.random() - 0.5) * 1.2 for _ in range(4)]
        b.box((-L / 2, -0.55, 0), (L / 2, 0.55, h), 'plaster', daub, TR(x, y, 0, rz + (R.random() - 0.5) * 8),
              taper=(0.9, 0.8), zs=zs, vary=3.0)
    for sx, sy in ((-1, -1), (1, -1), (1, 1)):
        b.box((-0.55, -0.55, 0), (0.55, 0.55, 1.8 + R.random()), 'wood', TIMBER,
              TR(sx * 9.4, sy * 5.4, 0, R.random() * 20, (R.random() - 0.5) * 16), zs=[0.4, -0.3, 0.2, -0.2])
    # the crack, then the two slabs either side of it
    b.poly([(-7.5 * flip, 4.6, 0.16), (-6.0 * flip, 3.0, 0.16), (7.2 * flip, -4.4, 0.16), (5.8 * flip, -2.8, 0.16)][::flip],
           'plaster', '#2a1c12')

    def slab(cx, cy, hx, hy, rz, zmax, sd):
        nx, ny = 4, 3
        M = TR(cx, cy, 0, rz)
        rows = []
        for j in range(ny + 1):
            row = []
            for i in range(nx + 1):
                u, w = -1 + 2 * i / nx, -1 + 2 * j / ny
                edge = max(abs(u), abs(w)) > 0.99
                x = u * hx * (1 + 0.08 * n3((u * 2, w * 2, sd), sd))
                y = w * hy * (1 + 0.1 * n3((u * 2, w * 2, sd + 5), sd))
                z = 0.18 if edge else zmax * (0.65 + 0.45 * n3((u * 1.4, w * 1.4, sd + 9), sd))
                row.append(b.v((x, y, z), M))
            rows.append(row)
        for j in range(ny):
            for i in range(nx):
                b.f([rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]], 'thatch',
                    shade(tone, 0.9 + 0.2 * R.random()), True)
    slab(-3.6 * flip, -1.9, 5.6, 3.4, 28 * flip, 2.0, v + 1)
    slab(3.9 * flip, 2.0, 5.4, 3.3, 28 * flip, 1.7, v + 7)
    # loose timbers
    for i in range(4):
        L = 5 + 6 * R.random()
        a = R.random() * 180
        x, y = (R.random() - 0.5) * 15, (R.random() - 0.5) * 9
        plank(b, (x, y, 0.5 + 1.2 * R.random()), L, 0.75, 0.7, PLANK[2 + (i & 1)], a, (R.random() - 0.5) * 22)
    # the door, flat on its back
    b.box((-1.6, -3.0, 0), (1.6, 3.0, 0.35), 'painted', DOOR[v], TR(6.3 * (-1 if (v & 2) else 1), -6.6, 0.1,
                                                                    (R.random() - 0.5) * 50))
    # chimney stones
    if v != 3:
        cx = -6.8 if (v & 1) else 6.8
        for i in range(5):
            a = R.random() * TAU
            d = R.random() * 2.3
            stone_box(b, (cx + math.cos(a) * d, 2.6 + math.sin(a) * d * 0.8, 0), (1.5 + R.random(), 1.2 + R.random(),
                      0.9 + R.random() * 1.3), STONE[1 + i % 3], R.random() * 90)
    for i in range(3):
        b.box((-0.7, -0.5, 0), (0.7, 0.5, 0.6 + R.random() * 0.5), 'plaster', daub,
              TR((R.random() - 0.5) * 20, (-1) ** i * (6.6 + R.random()), 0, R.random() * 90), taper=(0.7, 0.7), vary=3)
    return b.finish()


# ------------------------------------------------------------------------------------------------ inn

def hip_roof(b, a, bb, cy, z_e, z_r, rh, col, courses=5, nx=5, ny=3, d=0.34, sag=0.4, wall=(15.9, 8.9), seed=0):
    unit = []
    for i in range(ny):
        unit.append((1.0, -1 + 2 * i / ny))
    for i in range(nx):
        unit.append((1 - 2 * i / nx, 1.0))
    for i in range(ny):
        unit.append((-1.0, 1 - 2 * i / ny))
    for i in range(nx):
        unit.append((-1 + 2 * i / nx, -1.0))

    def ring(t, dz=0.0, hx=None, hy=None, yc=cy, z=None):
        hx = hx if hx is not None else lerp(a, rh, t)
        hy = hy if hy is not None else lerp(bb, 0.35, t)
        out = []
        for u, w in unit:
            x, y = u * hx, w * hy + yc * (1 - t)
            zz = (z if z is not None else z_e + (z_r - z_e) * t ** 1.12) + dz
            zz -= sag * t * (1 - (x / a) ** 2)
            j = 0.14 * n3((x * 0.4, y * 0.4, t * 5), seed)
            out.append((x + j, y + j, zz + j))
        return out

    rings = [ring(0, hx=wall[0], hy=wall[1], yc=0.0, z=z_e - 0.15), ring(0, dz=-0.45)]
    band = [shade(col, 0.45), shade(col, 0.62)]
    for k in range(courses):
        rings.append(ring(k / courses, dz=d))
        rings.append(ring((k + 1) / courses, dz=0.04))
        band.append(shade(col, 0.94 + 0.05 * (k % 2) + 0.03 * k))
        band.append(shade(col, 0.6))
    band = band[:len(rings) - 1]
    b.loft(rings, 'roof', None, band_c=band, cap_top='flat', smooth=False, vary=1.3)
    # the ridge: a pale capping
    zr = z_r - sag
    b.box((-rh - 0.7, -0.75, zr - 0.25), (rh + 0.7, 0.75, zr + 0.55), 'roof', shade(col, 1.28), taper=(1.0, 0.45),
          skip='b', vary=0.3)


def inn(v, name=None):
    name = name or 'inn_%d' % (v + 1)
    b = Bld(name, seed=60 + v)
    col = SHINGLE[v]
    hw, hd = 15.5, 8.5
    z1, z2 = 7.4, 13.5
    b.box((-16, -9, 0), (16, 9, 1.3), 'stone', STONE[1], taper=(0.99, 0.98), vary=0.6)
    # plank walls: boards as strips, two tones a storey
    for storey, (za, zb, hx, hy, tone) in enumerate(((1.2, z1, hw, hd, '#8f6238'), (z1 + 0.7, z2, hw + 0.25, hd + 0.25,
                                                                                    '#bb8a54'))):
        W = Walls(b, hx, hy)
        n = 10
        for i in range(n):
            u0, u1 = -hx + i * 2 * hx / n, -hx + (i + 1) * 2 * hx / n
            W.rect('S', u0, u1, za, zb, 'wood', shade(tone, 0.94 + 0.12 * ((i * 7 + storey * 3) % 5) / 4), 0.0, vary=0.6)
        m = 6
        for face in ('E', 'W'):
            for i in range(m):
                u0, u1 = -hy + i * 2 * hy / m, -hy + (i + 1) * 2 * hy / m
                W.rect(face, u0, u1, za, zb, 'wood', shade(tone, 0.9 + 0.12 * ((i * 5 + storey) % 4) / 3), 0.0, vary=0.6)
        W.rect('N', -hx, hx, za, zb, 'wood', shade(tone, 0.8), 0.0)
    # the beam between the floors (a small jetty), corner posts
    b.box((-hw - 0.5, -hd - 0.5, z1 - 0.1), (hw + 0.5, hd + 0.5, z1 + 0.8), 'wood', '#4f321e', skip='', vary=0.5)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box((sx * 15.35 - 0.6, sy * 8.35 - 0.6, 1.2), (sx * 15.35 + 0.6, sy * 8.35 + 0.6, z1), 'wood', '#5a3a22',
                  skip='bt')
            b.box((sx * 15.6 - 0.55, sy * 8.6 - 0.55, z1 + 0.8), (sx * 15.6 + 0.55, sy * 8.6 + 0.55, z2), 'wood',
                  '#5a3a22', skip='bt')
    G = Walls(b, hw, hd)
    U = Walls(b, hw + 0.25, hd + 0.25)
    door(G, 0.0, 1.2, 4.6, 5.7, '#7a3b2e', arch=1.3, split=True)
    b.box((-3.4, -10.0, 0), (3.4, -8.9, 0.7), 'stone', STONE[2], taper=(0.94, 0.9), skip='bn')
    for x in (-10.5, 10.5):
        window(G, 'S', x, 3.3, 2.9, 2.6, True, '#4f6f5a', box_flowers=int(x) % 5, b=b)
    for x in (-11.5, -5.5, 5.5, 11.5):
        window(U, 'S', x, 9.4, 2.7, 2.5, True, '#4f6f5a')
    for face in ('E', 'W'):
        window(U, face, 0.0, 9.4, 2.6, 2.5, True)
        window(G, face, 2.5, 3.4, 2.4, 2.4, True)
    # the hanging sign, just right of the door: an arm out of the beam and a board that faces south
    sx = 5.0
    b.box((sx - 0.25, -hd - 3.0, 7.0), (sx + 0.25, -hd - 0.4, 7.5), 'wood', '#3a2618', skip='n')
    b.poly([(sx + 0.2, -hd - 0.5, 7.0), (sx + 0.2, -hd - 2.2, 7.0), (sx + 0.2, -hd - 0.5, 5.4)], 'wood', '#3a2618')
    b.poly([(sx - 0.2, -hd - 2.2, 7.0), (sx - 0.2, -hd - 0.5, 7.0), (sx - 0.2, -hd - 0.5, 5.4)], 'wood', '#3a2618')
    ys = -hd - 2.7
    b.box((sx - 1.7, ys - 0.2, 4.0), (sx + 1.7, ys + 0.2, 6.6), 'wood', '#2a1c14', skip='')
    b.poly([(sx - 1.35, ys - 0.24, 4.3), (sx + 1.35, ys - 0.24, 4.3), (sx + 1.35, ys - 0.24, 6.3),
            (sx - 1.35, ys - 0.24, 6.3)], 'wood', PLANK[3])
    b.poly([(sx + 0.7 * math.cos(k / 6 * TAU), ys - 0.3, 5.3 + 0.7 * math.sin(k / 6 * TAU)) for k in range(6)], 'brass',
           '#ffd75a')
    for dx in (-1.2, 1.2):
        b.poly([(sx + dx - 0.08, ys, 6.6), (sx + dx + 0.08, ys, 6.6), (sx + dx + 0.08, ys, 7.0), (sx + dx - 0.08, ys, 7.0)],
               'metal', IRON)
    hip_roof(b, 17.1, 10.0, 0.35, 13.5, 25.2, 7.5, col, seed=70 + v)
    cx = -11.0 if v else 11.0
    chimney(b, cx, 2.6, 15.5, 28.0, 3.7, name, pots=2)
    return b.finish()


def inn_down(iv):
    """The building fallen open: floor plan 32 x 18 with low wall stubs and its furniture, readable from above.
    iv & 1 mirrors the plan east-west, iv >> 1 moves the clutter."""
    b = Bld('inn_%d__down' % (iv + 1), seed=80 + iv, mirror=bool(iv & 1))
    R = b.rnd
    alt = iv >> 1
    # floorboards
    tones = ['#7a5632', '#6c4a2a', '#825c36']
    for i in range(6):
        y0, y1 = -8.6 + i * 2.87, -8.6 + (i + 1) * 2.87
        b.poly([(-15.4, y0, 0.12), (15.4, y0, 0.12), (15.4, y1, 0.12), (-15.4, y1, 0.12)], 'wood', tones[i % 3],
               vary=0.5)
    # stone wall stubs, a doorway gap in the south wall
    stubs = [(-10.5, -8.9, 9.0, 0, 2.6), (9.6, -8.9, 10.8, 0, 2.2), (-15.9, -3.0, 9.5, 90, 2.0),
             (-15.9, 5.6, 5.5, 90, 3.2), (15.9, -4.4, 7.6, 90, 2.9), (15.9, 4.2, 8.0, 90, 1.8),
             (-10.6, 8.9, 9.6, 0, 3.4), (0.0, 8.9, 9.0, 0, 2.3), (10.4, 8.9, 10.0, 0, 3.0)]
    for i, (x, y, L, rz, h) in enumerate(stubs):
        zs = [(R.random() - 0.5) * 1.0 for _ in range(4)]
        h *= 0.85
        b.box((-L / 2, -0.75, 0), (L / 2, 0.75, h), 'stone', STONE[1 + i % 2], TR(x, y, 0, rz), taper=(0.94, 0.8),
              zs=zs, vary=1.6)
    # timber partitions: bedrooms at the back (north), split in two
    b.box((-15.0, 1.5, 0.1), (-2.2, 2.1, 1.3), 'wood', TIMBER, zs=[0, 0.5, 0.5, 0])
    b.box((2.0, 1.5, 0.1), (15.0, 2.1, 1.1), 'wood', TIMBER, zs=[0.4, 0, 0, 0.4])
    b.box((-0.3, 2.1, 0.1), (0.3, 8.1, 1.2), 'wood', TIMBER, zs=[0, 0, 0.6, 0.6])
    # beds
    for i, (bx, blanket) in enumerate(((-9.0 + alt * 2.0, '#a8362c'), (8.0 - alt * 1.5, ('#3f6a92', '#4a8a46')[alt]))):
        M = TR(bx, 5.2, 0.1, (R.random() - 0.5) * 14)
        b.box((-2.2, -3.2, 0), (2.2, 3.2, 1.0), 'cloth', '#efe6cc', M, side_c=PLANK[1])
        b.box((-2.3, -3.3, 0.9), (2.3, 1.0, 1.25), 'painted', blanket, M, skip='b')
        b.box((-1.5, 1.6, 1.0), (1.5, 2.9, 1.45), 'cloth', '#fbf6ea', M, skip='b', taper=(0.8, 0.8))
    # hearth in the west wall, embers glowing
    b.box((-15.3, -5.4, 0), (-12.4, -0.6, 3.3), 'stone', STONE[0], taper=(0.9, 0.9), vary=1.6)
    b.poly([(-12.3, -4.3, 0.15), (-10.6, -4.3, 0.15), (-10.6, -1.7, 0.15), (-12.3, -1.7, 0.15)], 'stone', '#3a332c')
    b.poly([(-12.25, -3.9, 0.2), (-12.25, -2.1, 0.2), (-12.25, -2.1, 1.9), (-12.25, -3.9, 1.9)], 'stone', '#1f1a18')
    b.pyramid((-11.6, -3.0, 0.16), 0.9, 0.8, 'ember', None, 5)
    # the bar: an L on the east side, mugs on it, two barrels behind, one rolled out
    b.box((8.2, -6.4, 0.1), (9.8, 0.2, 1.9), 'wood', PLANK[1], top_c=PLANK[3])
    b.box((9.8, -1.4, 0.1), (14.6, 0.2, 1.9), 'wood', PLANK[1], top_c=PLANK[3], skip='bw')
    for mx, my in ((9.0, -4.4 + alt), (12.4 - alt, -0.6)):
        b.box((mx - 0.32, my - 0.32, 1.9), (mx + 0.32, my + 0.32, 2.6), 'metal', '#b8b2a0', skip='b')
    for bx, by in ((12.2, -5.6), (13.9, -3.4)):
        barrel_shape(b, TR(bx, by, 0.1), segs=6, hoops=False, r=1.25, h=2.7)
    barrel_shape(b, TR(3.6 - alt * 5.5, -5.6 + alt * 1.2, 1.2, 30 + alt * 50, 90), segs=6, hoops=False, r=1.2, h=2.6)
    # a table with stools, another table on its side
    tx = -4.6 + alt * 2.2
    b.box((tx - 2.0, -5.6, 0.1), (tx + 2.0, -2.8, 1.6), 'wood', PLANK[2], top_c=PLANK[3], taper=(1.0, 1.0))
    for sx, sy in ((tx - 3.0, -4.4),):
        b.box((sx - 0.6, sy - 0.6, 0.1), (sx + 0.6, sy + 0.6, 1.0), 'wood', PLANK[3], taper=(0.8, 0.8))
    b.box((-1.8, -0.2, 0), (1.8, 0.2, 2.6), 'wood', PLANK[3], TR(2.6 - alt * 6.0, -1.2 - alt * 0.6, 0.1, 25 + alt * 40, 18))
    # loose stones and the two fallen roof timbers
    stone_box(b, ((R.random() - 0.5) * 12, -6.6 + R.random() * 3, 0.1), (1.6, 1.3, 1.0), STONE[2], R.random() * 90)
    plank(b, (-5.0 + alt * 3, 4.0 - alt * 2, 1.3), 13.0, 0.9, 0.8, PLANK[2], 18 - alt * 40, 4)
    plank(b, (5.5 - alt * 2, -3.2 + alt * 6.5, 1.5), 10.0, 0.9, 0.8, PLANK[3], -32 + alt * 22, -5)
    return b.finish()


# ------------------------------------------------------------------------------------------------ well

def well():
    b = Bld('well', seed=90)
    N = 10
    b.lathe([(4.0, 0), (3.9, 2.4), (3.75, 4.9)], N, 'stone', None, band_c=[STONE[1], STONE[2]], smooth=False,
            vary=1.6, phase=0.5)
    # rim, shaft, water
    b.lathe([(3.75, 4.9), (2.55, 5.0)], N, 'stone', STONE[3], smooth=False, phase=0.5, vary=1.2)
    R = [[(r * math.cos((k + 0.5) / N * TAU), r * math.sin((k + 0.5) / N * TAU), z) for k in range(N)]
         for r, z in ((2.55, 5.0), (2.5, 3.5))]
    b.loft([R[0], R[1]], 'stone', STONE[0], smooth=False)
    b.poly(R[1], 'water', None)
    # a mossy foot
    for k in (1, 4, 6, 8):
        a = k / 10 * TAU + 0.2
        b.blob((0, 0, 0), (1.3, 0.7, 0.75), 'leaf', '#6f9a4a', seg=(5, 2), half=True,
               M=TR(4.0 * math.cos(a), 4.0 * math.sin(a), 0, math.degrees(a) + 90))
    # posts, windlass, crank, rope, the bucket on the rim
    for s in (-1, 1):
        b.box((s * 3.3 - 0.42, -0.42, 4.6), (s * 3.3 + 0.42, 0.42, 11.8), 'wood', TIMBER, skip='b', taper=(0.9, 0.9))
    b.lathe([(0.5, -3.0), (0.5, 3.0)], 6, 'wood', PLANK[2], TR(0, 0, 8.5, 0, 0, 90), smooth=True)
    b.box((3.7, -0.15, 8.35), (4.6, 0.15, 8.65), 'metal', IRON, skip='')
    b.box((4.4, -0.15, 7.3), (4.7, 0.15, 8.65), 'metal', IRON, skip='t')
    b.box((-0.13, -0.13, 5.3), (0.13, 0.13, 8.2), 'cloth', '#cdb98a', skip='bt')
    b.lathe([(0.62, -0.6), (0.62, 0.6)], 6, 'cloth', '#cdb98a', TR(0, 0, 8.5, 0, 0, 90), smooth=True)
    b.lathe([(0.75, 5.0), (0.95, 6.5)], 6, 'wood', PLANK[2], TR(0.4, -3.1), band_c=[PLANK[2]], cap_top='fan',
            cap_c='#2a1c14', smooth=True)
    b.lathe([(0.98, 6.05), (0.98, 6.3)], 6, 'metal', IRON, TR(0.4, -3.1), smooth=True)
    # the little pitched roof: two shingle courses a side, a pale ridge
    col = SHINGLE[0]
    for s in (-1, 1):
        pts = [(2.9, 10.0), (1.5, 11.15), (1.5, 11.5), (0.0, 12.7)]
        for (y0, za), (y1, zb), tone in ((pts[0], pts[1], 0.95), (pts[2], pts[3], 1.06)):
            q = [(-4.6, s * y0, za), (4.6, s * y0, za), (4.6, s * y1, zb), (-4.6, s * y1, zb)]
            b.poly(q if s < 0 else q[::-1], 'roof', shade(col, tone))
        q = [(-4.6, s * 1.5, 11.15), (4.6, s * 1.5, 11.15), (4.6, s * 1.5, 11.5), (-4.6, s * 1.5, 11.5)]
        b.poly(q if s < 0 else q[::-1], 'roof', shade(col, 0.6))
        # the underside
        q = [(-4.6, s * 2.9, 10.0), (4.6, s * 2.9, 10.0), (4.6, 0, 12.3), (-4.6, 0, 12.3)]
        b.poly(q[::-1] if s < 0 else q, 'wood', '#5a3a22')
    for sx in (-1, 1):
        g = [(sx * 4.6, -2.9, 10.0), (sx * 4.6, 2.9, 10.0), (sx * 4.6, 0, 12.7)]
        b.poly(g if sx > 0 else g[::-1], 'wood', PLANK[1])
    b.box((-4.9, -0.45, 12.45), (4.9, 0.45, 13.0), 'roof', shade(col, 1.28), taper=(1.0, 0.5), skip='b', vary=0.3)
    return b.finish()


def well_down():
    b = Bld('well__down', seed=95)
    R = b.rnd
    b.poly([(3.0 * math.cos(k / 8 * TAU), 3.0 * math.sin(k / 8 * TAU), 0.1) for k in range(8)], 'water', '#10181c')
    for k in range(16):
        if k in (2, 7, 8, 12, 15):
            continue
        a = k / 16 * TAU
        r = 3.9 + R.random() * 0.5
        stone_box(b, (r * math.cos(a), r * math.sin(a), 0), (1.7 + R.random() * 0.5, 1.2 + R.random() * 0.4,
                  0.8 + R.random() * 1.2), STONE[1 + k % 3], math.degrees(a) + 90 + (R.random() - 0.5) * 30)
    for a, r in ((0.6, 5.4), (2.4, 5.8), (5.0, 5.6)):
        stone_box(b, (r * math.cos(a), r * math.sin(a) * 0.8, 0), (1.3, 1.1, 0.7), STONE[2], R.random() * 90)
    plank(b, (-1.6, -4.4, 0.25), 6.0, 0.8, 0.4, PLANK[2], 12)
    plank(b, (2.6, -3.6, 0.9), 5.6, 0.8, 0.5, TIMBER, -24, 10)
    plank(b, (0.6, -5.4, 0.15), 4.4, 0.7, 0.4, PLANK[3], -6)
    # a piece of the little roof, and the bucket on its side
    b.box((-2.6, -1.5, 0), (2.6, 1.5, 0.45), 'roof', SHINGLE[0], TR(-4.6, 3.2, 0.3, 38, 9), vary=1.3)
    b.lathe([(0.75, 0), (0.95, 1.5)], 6, 'wood', PLANK[2], TR(4.9, -2.2, 0.9, 40, 90), cap_top='fan', cap_c='#2a1c14',
            cap_bot='fan')
    return b.finish()


# ------------------------------------------------------------------------------------------------ stall

def heap(b, at, r, h, c, n=5):
    b.lathe([(r, 0.0), (r * 0.62, h * 0.7)], n, 'painted', c, TR(*at), cap_top=(0, 0, h), smooth=True)


def stall(v):
    b = Bld('stall_%d' % (v + 1), seed=100 + v)
    A, Bc = AWN[v]
    # counter: plank front, lighter top
    b.box((-6.0, -3.0, 0), (6.0, 0.4, 3.3), 'wood', PLANK[1], top_c=PLANK[3], vary=0.8)
    for x in (-3.0, 0.0, 3.0):
        b.poly([(x - 0.1, -3.06, 0.2), (x + 0.1, -3.06, 0.2), (x + 0.1, -3.06, 3.2), (x - 0.1, -3.06, 3.2)], 'wood',
               '#4f321e')
    # posts: tall at the back, shorter at the front
    for sx in (-1, 1):
        b.box((sx * 5.6 - 0.3, 2.3, 0), (sx * 5.6 + 0.3, 2.9, 9.7), 'wood', TIMBER, skip='b')
        b.box((sx * 5.6 - 0.3, -2.9, 3.3), (sx * 5.6 + 0.3, -2.3, 8.3), 'wood', TIMBER, skip='b')
    # goods: three trays with heaps
    for i, x in enumerate((-3.6, 0.0, 3.6)):
        c = GOODS[(v * 2 + i) % 5]
        c2 = GOODS[(v * 2 + i + 3) % 5]
        b.box((x - 1.55, -2.7, 3.3), (x + 1.55, 0.0, 3.8), 'wood', PLANK[2], taper=(1.06, 1.06), skip='b')
        heap(b, (x - 0.6, -1.4, 3.75), 0.9, 1.0, c)
        heap(b, (x + 0.7, -1.2, 3.75), 0.8, 0.85, c2)
    # the awning: stripes run front to back, a little sag, a scalloped valance
    n = 8
    w = 15.0 / n

    def top(x, t):
        y = lerp(-3.2, 3.2, t)
        z = lerp(8.3, 9.9, t) - 0.35 * math.sin(t * math.pi) - 0.12 * math.cos(x * 0.8)
        return (x, y, z)
    for i in range(n):
        x0, x1 = -7.5 + i * w, -7.5 + (i + 1) * w
        c = A if i % 2 == 0 else Bc
        for t0, t1 in ((0.0, 0.5), (0.5, 1.0)):
            b.poly([top(x0, t0), top(x1, t0), top(x1, t1), top(x0, t1)], 'awning', c, smooth=True)
        dk = shade(c, 0.68 if i % 2 == 0 else 0.82)
        p0, p1 = top(x0, 0), top(x1, 0)
        b.poly([(x0, p0[1] - 0.05, p0[2] - 1.0), (x1, p1[1] - 0.05, p1[2] - 1.0), p1, p0], 'awning', dk)
        b.poly([(x0, p0[1] - 0.05, p0[2] - 1.0), ((x0 + x1) / 2, p0[1] - 0.05, p0[2] - 1.55),
                (x1, p1[1] - 0.05, p1[2] - 1.0)], 'awning', dk)
        # underside, so it is not see-through from a low camera
        b.poly([top(x0, 1), top(x1, 1), top(x1, 0), top(x0, 0)], 'awning', shade(c, 0.6))
    return b.finish()


def stall_down(v):
    b = Bld('stall_%d__down' % (v + 1), seed=110 + v)
    R = b.rnd
    A, Bc = AWN[v]
    n, m = 8, 3
    rows = []
    for j in range(m + 1):
        row = []
        for i in range(n + 1):
            u, w = -1 + 2 * i / n, -1 + 2 * j / m
            x = u * math.sqrt(1 - w * w / 2) * 7.3
            y = w * math.sqrt(1 - u * u / 2) * 4.2
            edge = abs(u) > 0.99 or abs(w) > 0.99
            z = 0.14 if edge else 0.45 + 0.75 * abs(n3((u * 2.1, w * 2.1, v * 3.0), v + 1))
            row.append(b.v((x + 0.55 * y + 0.4 * n3((u * 3, w * 3, 1.0), v), y + 0.3 * n3((u * 3, w * 3, 2.0), v), z)))
        rows.append(row)
    for j in range(m):
        for i in range(n):
            c = A if i % 2 == 0 else Bc
            rim = i in (0, n - 1) or j in (0, m - 1)
            b.f([rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]], 'awning',
                shade(c, 0.74 if rim else 1.0), True)
    # splintered counter and posts poking out
    plank(b, (-5.2, 2.6, 0.2), 6.0, 0.9, 0.5, PLANK[2], 14, -6)
    plank(b, (4.6, 3.0, 0.4), 5.0, 0.9, 0.5, PLANK[1], -20, 8)
    plank(b, (6.6, -1.0, 0.2), 4.2, 0.6, 0.5, TIMBER, 62)
    plank(b, (-6.9, -1.6, 0.2), 3.6, 0.6, 0.5, TIMBER, -70)
    # the goods, spilled along the south edge
    for i in range(7):
        x = -6.0 + i * 2.0 + (R.random() - 0.5) * 0.9
        heap(b, (x, -4.6 - R.random() * 0.9, 0.05), 0.5 + R.random() * 0.2, 0.7, GOODS[(v * 2 + i) % 5], n=4)
    return b.finish()


# ------------------------------------------------------------------------------------------------ barrel, crate

def barrel():
    b = Bld('barrel', seed=120)
    barrel_shape(b, None)
    return b.finish()


def barrel_down():
    b = Bld('barrel__down', seed=121)
    R = b.rnd
    for i, (x, y, rz) in enumerate(((-2.6, 0.6, 20), (-0.6, -1.6, -35), (1.2, 1.4, 70), (2.9, -0.6, 8), (0.2, 0.4, -75))):
        b.box((-1.5, -0.38, 0), (1.5, 0.38, 0.3), 'wood', PLANK[1 + i % 3], TR(x, y, 0.05 + 0.1 * (i % 2), rz,
              (R.random() - 0.5) * 16), taper=(0.9, 1.0))
    ro = [[(r * math.cos(k / 7 * TAU), r * math.sin(k / 7 * TAU), 0.22) for k in range(7)] for r in (2.0, 1.55)]
    M = TR(2.0, -1.9, 0, 0, 14)
    b.loft([[tuple(M @ Vector(p)) for p in ro[0]], [tuple(M @ Vector(p)) for p in ro[1]]], 'metal', IRON, smooth=False)
    b.poly([(1.5 * math.cos(k / 6 * TAU) - 2.6, 1.5 * math.sin(k / 6 * TAU) - 1.5, 0.2) for k in range(6)], 'wood',
           PLANK[3])
    return b.finish()


CRATE = ['#a07a48', '#c8a46c', '#e0c48c', '#7a5a34']


def crate():
    b = Bld('crate', seed=130)
    h = 1.85
    b.box((-h, -h, 0), (h, h, 3.6), 'wood', CRATE[0], vary=0.8)
    b.box((-2.0, -2.0, 3.5), (2.0, 2.0, 4.0), 'wood', CRATE[1], top_c=CRATE[2], skip='b', vary=0.5)
    W = Walls(b, h, h)
    for face in ('S', 'E', 'W'):
        W.poly(face, [(-1.85, 0.1), (-1.25, 0.1), (1.85, 3.4), (1.25, 3.4)], 'wood', CRATE[3], 0.08)
        W.rect(face, -1.95, -1.4, 0.0, 3.5, 'wood', CRATE[3], 0.1)
        W.rect(face, 1.4, 1.95, 0.0, 3.5, 'wood', CRATE[3], 0.1)
    return b.finish()


def crate_down():
    b = Bld('crate__down', seed=131)
    R = b.rnd
    for i, (x, y, rz) in enumerate(((-2.4, 0.4, 10), (-0.4, -1.5, -40), (1.6, 1.2, 80), (2.6, -1.0, 25), (0.0, 1.0, -8))):
        b.box((-1.7, -0.55, 0), (1.7, 0.55, 0.3), 'wood', (CRATE[1], '#b08a5a', CRATE[0])[i % 3],
              TR(x, y, 0.05 + 0.12 * (i % 2), rz, (R.random() - 0.5) * 14))
    for i, (x, y) in enumerate(((-3.2, -1.6), (3.4, 0.9), (0.9, -2.4), (-1.5, 2.2))):
        b.pyramid((x, y, 0.05), 0.5, 0.65, 'painted', GOODS[i % 2], 4)
    return b.finish()


# ------------------------------------------------------------------------------------------------ the cart's wreck

def cart_wreck():
    """Corpse of the cart critter (no horse in it): 9 x 5, under 3 high."""
    b = Bld('cart_wreck', seed=140)
    b.box((-2.4, -1.5, 0), (2.4, 1.5, 0.5), 'wood', PLANK[3], TR(-0.9, 0.5, 0.35, 14, 10, -6), vary=1.3)
    b.box((-1.5, -1.3, 0), (1.5, 1.3, 0.45), 'wood', PLANK[1], TR(1.8, -0.7, 0.1, -28, -4, 12), vary=1.3)
    b.box((-2.2, -0.22, 0), (2.2, 0.22, 1.3), 'wood', PLANK[1], TR(-1.3, 2.0, 0.0, 8, 28), vary=1.3)
    wheel(b, TR(-3.3, -1.3, 0.05, 0, 0, 0), both=False)
    wheel(b, TR(2.9, 1.5, 1.25, 30, 50, 0))
    b.blob((0.6, -1.9, 0.6), (1.2, 0.9, 0.62), 'cloth', '#d6c496', seg=(6, 4))
    b.lathe([(1.6, 0), (1.1, 0.6)], 6, 'thatch', None, TR(-0.6, -0.2, 0.5), cap_top=(0, 0, 1.05), smooth=True,
            squash=(1.0, 0.8))
    plank(b, (3.2, -1.6, 0.1), 4.2, 0.35, 0.35, TIMBER, 18)
    plank(b, (2.4, -2.3, 0.1), 2.6, 0.35, 0.35, TIMBER, -22)
    plank(b, (-3.5, 1.2, 0.15), 2.4, 0.7, 0.3, PLANK[3], 70)
    return b.finish()


# ------------------------------------------------------------------------------------------------ ground dressing

def garden_bed():
    """The dug cabbage patch under m.gardens rects: 24 x 16, five furrow ridges, under 0.6 high. Cabbages stand on
    the ridges (rows 6 px apart at y +4 and +10 of the rect; the ridges here are 3 px apart like the 2D soil)."""
    b = Bld('garden_bed', seed=150)
    b.poly([(-12, -8, 0.06), (12, -8, 0.06), (12, 8, 0.06), (-12, 8, 0.06)], 'soil', '#5a4228')
    for i in range(5):
        y = -6.4 + i * 3.2
        L, Rr = [], []
        for x in (-11.4, -4.0, 4.0, 11.4):
            j = 0.2 * n3((x * 0.3, y, 0.0), 3)
            L.append((x, y - 1.05 + j, 0.07))
            Rr.append((x, y + 1.05 + j, 0.07))
        for k in range(3):
            x0, x1 = L[k][0], L[k + 1][0]
            t0, t1 = (x0, y + 0.2 * n3((x0 * 0.3, y, 0.0), 3), 0.55), (x1, y + 0.2 * n3((x1 * 0.3, y, 0.0), 3), 0.55)
            b.poly([L[k], L[k + 1], t1, t0], 'soil', '#6a4c2e', smooth=False)
            b.poly([t0, t1, Rr[k + 1], Rr[k]], 'soil', '#7a5836', smooth=False)
    return b.finish()


def cobbles(i):
    """A patch of rounded setts for the village squares, about 9 x 6, to scatter and overlap (running bond)."""
    b = Bld('cobbles_%d' % i, seed=160 + i)
    R = b.rnd
    tones = ['#8f8878', '#a39c8a', '#b2ab98', '#9a8a6e']
    for row in range(4):
        y = -2.4 + row * 1.6
        off = 0.9 if row % 2 else 0.0
        for col in range(5 if row % 2 == 0 else 4):
            x = -3.8 + col * 1.9 + off + (R.random() - 0.5) * 0.25
            if R.random() < 0.12:
                continue
            c = tones[int(R.random() * 3.99)]
            rx, ry = 0.78 + R.random() * 0.2, 0.62 + R.random() * 0.16
            ph = R.random() * TAU
            y += (R.random() - 0.5) * 0.25
            ring = [(x + rx * math.cos(k / 7 * TAU + ph) * (0.9 + 0.2 * R.random()),
                     y + ry * math.sin(k / 7 * TAU + ph) * (0.9 + 0.2 * R.random()), 0.05) for k in range(7)]
            b.loft([ring], 'stone', c, smooth=True, cap_top=(x, y, 0.32 + R.random() * 0.1), vary=0.5)
    return b.finish()


# ------------------------------------------------------------------------------------------------ build

BUDGET = {'cottage': 900, 'inn': 900, 'well': 300, 'stall': 300, 'barrel': 80, 'crate': 80, 'cart_wreck': 300,
          'garden_bed': 300, 'cobbles': 300}


def build(coll=None):
    objs = []
    for v in range(4):
        objs.append(cottage(v))
    for v in range(4):
        objs.append(cottage_down(v))
    inns = [inn(0), inn(1)]
    for i in (0, 1):                                  # inn_3 / inn_4 share the meshes of inn_1 / inn_2 (seed % 2)
        o = bpy.data.objects.new('inn_%d' % (i + 3), inns[i].data)
        C.link(o)
        SMOKE[o.name] = SMOKE[inns[i].name]
        inns.append(o)
    objs += inns
    for iv in range(4):
        objs.append(inn_down(iv))
    objs += [well(), well_down()]
    for v in range(3):
        objs.append(stall(v))
    for v in range(3):
        objs.append(stall_down(v))
    objs += [barrel(), barrel_down(), crate(), crate_down(), cart_wreck(), garden_bed(), cobbles(1), cobbles(2)]
    if coll is not None:
        for o in objs:
            C.link(o, coll)
    return objs


def bounds(o):
    vs = [v.co for v in o.data.vertices]
    return [(min(v[i] for v in vs), max(v[i] for v in vs)) for i in range(3)]


def report(objs):
    bad = 0
    for o in objs:
        bx = bounds(o)
        t = C.tri_count(o)
        kind = o.name.split('__')[0].rstrip('0123456789').rstrip('_')
        lim = BUDGET.get(kind, 900)
        if '__down' in o.name and kind in ('cottage', 'inn'):
            lim = 400
        flag = '' if t <= lim else '  OVER BUDGET (%d)' % lim
        bad += 1 if flag else 0
        print('ASSET %-18s tris=%4d  x %6.2f..%5.2f  y %6.2f..%5.2f  z %5.2f..%5.2f  mats=%s%s' % (
            o.name, t, bx[0][0], bx[0][1], bx[1][0], bx[1][1], bx[2][0], bx[2][1],
            ','.join(m.name for m in o.data.materials), flag))
    for k in sorted(SMOKE):
        print('SMOKE %-12s %s' % (k, SMOKE[k]))
    print('TOTAL tris', sum(C.tri_count(o) for o in objs), 'objects', len(objs), 'over budget', bad)


def main():
    C.reset_scene()
    objs = build()
    path = os.path.join(C.ASSETS, 'env_village.glb')
    C.export_glb(path, objs)
    report(objs)
    print('WROTE', path, os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    main()
