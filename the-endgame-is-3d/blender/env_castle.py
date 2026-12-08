# Level 7, THE CASTLE: every castle-specific model (assets/env_castle.glb) for The Endgame is 3D.
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender/env_castle.py
#
# Procedural and seeded: a rebuild gives the same meshes. 1 m = 1 world px, +Z up, world south = Blender -Y.
# Origin of every object: the centre of its footprint on the ground (exceptions are listed in the README).
# The script also writes assets/README-castle.md (object table + notes for the level module).
# env_castle_stage.py imports build() from here for the preview renders.
#
# How the masonry is made without textures: every wall is a dark "mortar" core 0.15 inside the footprint, with one
# flat quad per stone floating on it, each a little smaller than its cell, each with its own tint in the vertex
# colours. The gaps between the quads are the mortar lines. Missing quads are knocked-out stones.

import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector, Matrix, geometry

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402
from common import lerp, clamp, smoothstep, hex_rgb  # noqa: E402

TAU = math.pi * 2

# ------------------------------------------------------------------------------------------------ the numbers

WALL_H = 14.0        # wall walk; merlon tops at 17.2 (the rules shoot from 17)
KEEP_H = 22.0        # keep roof; merlon tops at 25.2
PARAPET = 1.2
MERLON = 2.0         # above the parapet
TOWER_R = 14.5       # 30 px towers (2D draws radius w/2 - 1)
TOWER_H = 34.0       # walk of a 30 px tower; merlon tops 37.2 (rules: 37)
TOWER40_R = 19.5
TOWER40_H = 39.0     # merlon tops 42.2 (rules: 42)
PLINTH_H = 22.0      # level with the keep roof
DRUM_R = 19.0
DRUM_H = 12.0        # drum top = 34 = where the keep tower stands
DONJON_R = 14.0
DONJON_H = 24.0      # its own body; lit loops 8 above its foot = 42 over the ground (rules: 42)
BASE_TOP = PLINTH_H + DRUM_H

# ------------------------------------------------------------------------------------------------ materials (by role)

MATDEF = {
    'stone': ('#bdb39b', 0.95),
    'roof_lead': ('#6f8798', 0.8),
    'roof_slate': ('#5d7690', 0.85),
    'roof_tile': ('#bb5a3c', 0.9),
    'wood': ('#8a5c36', 0.9),
    'metal': ('#8d949c', 0.5),
    'gold': ('#ffd75a', 0.35),
    'cloth_red': ('#a82a20', 0.95),
    'moss': ('#7a9a45', 1.0),
    'grit': ('#8a7c62', 1.0),
    'interior': ('#ffffff', 1.0),          # rooms seen through breaches: the colour is all in the vertex colours
}
EMIT = {
    'window_lit': ('#f2c25a', '#ffc860', 1.6),
    'torch_glow': ('#ff9a3a', '#ff9a2a', 2.2),
}


def M(name):
    if name in EMIT:
        c, e, s = EMIT[name]
        return C.mat(name, c, 0.6, 0.0, e, s)
    c, r = MATDEF[name]
    return C.mat(name, c, r, 0.6 if name in ('metal', 'gold') else 0.0)


def lin(h):
    return hex_rgb(h)[:3]


def mul(c, f):
    return (c[0] * f, c[1] * f, c[2] * f)


MORTAR = (0.44, 0.42, 0.43)
INK = (0.07, 0.06, 0.06)
HOLE = (0.16, 0.14, 0.14)
DARK = lin('#1b1512')
DARK2 = lin('#2e2620')
FLOORC = lin('#5a4630')
PLANK = lin('#6a4c30')
LINEN = lin('#d8d0b8')
BLANKET = lin('#8a1e18')
GOLDP = lin('#c8962a')
STEEL = lin('#aab2bc')


def ao(z, span=7.0, lo=0.72):
    return lerp(lo, 1.0, smoothstep(0, span, z))


def stone_col(rng, base=1.0):
    l = base * rng.uniform(0.84, 1.06)
    w = rng.uniform(-0.045, 0.07)
    if rng.random() < 0.14:         # the odd warm, rosy stone
        return (l * 1.07, l * 0.97, l * 0.9)
    return (l * (1 + w), l, l * (1 - w * 1.3))


def pol(r, a, z=0.0):
    return Vector((r * math.cos(a), r * math.sin(a), z))


def wpol(r, a, z=0.0):
    """World angle (atan2(dy, dx) with y south) -> Blender point."""
    return Vector((r * math.cos(a), -r * math.sin(a), z))


# ------------------------------------------------------------------------------------------------ the kit

class Kit:
    """Collects loose polygons with a material, a colour and (optionally) custom normals."""

    def __init__(self):
        self.bm = bmesh.new()
        self.cl = self.bm.loops.layers.float_color.new('Color')
        self.mats = []
        self.cn = []

    def mi(self, name):
        if name not in self.mats:
            self.mats.append(name)
        return self.mats.index(name)

    def face(self, pts, mat, col, out=None, normals=None):
        pts = [Vector(p) for p in pts]
        n = geometry.normal(pts)
        if normals is not None and not callable(normals):
            normals = [Vector(x) for x in normals]
        if out is not None and n.dot(Vector(out)) < 0:
            pts.reverse()
            if normals is not None and not callable(normals):
                normals.reverse()
        vs = [self.bm.verts.new(p) for p in pts]
        f = self.bm.faces.new(vs)
        f.material_index = self.mi(mat)
        for i, l in enumerate(f.loops):
            c = col(pts[i]) if callable(col) else col
            l[self.cl] = (max(0.0, c[0]), max(0.0, c[1]), max(0.0, c[2]), 1.0)
        if normals is not None:
            f.smooth = True
            ns = [normals(p) for p in pts] if callable(normals) else normals
            self.cn.append([Vector(x).normalized() for x in ns])
        else:
            self.cn.append(None)
        return f

    def box(self, lo, hi, mat, col, skip='', cols=None):
        x0, y0, z0 = lo
        x1, y1, z1 = hi
        F = {
            'S': ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0)),
            'N': ([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], (0, 1, 0)),
            'W': ([(x0, y0, z0), (x0, y1, z0), (x0, y1, z1), (x0, y0, z1)], (-1, 0, 0)),
            'E': ([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], (1, 0, 0)),
            'B': ([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], (0, 0, -1)),
            'T': ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1)),
        }
        for name, (pts, out) in F.items():
            if name in skip:
                continue
            self.face(pts, mat, (cols or {}).get(name, col), out)

    def obox(self, c, size, mat, col, rot=None, jit=0.0, rng=None, bottom=False, shade=0.2):
        """A box about c, optionally rotated and with jittered corners (a rough stone). No bottom by default."""
        c = Vector(c)
        h = Vector(size) / 2
        P = {}
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    p = Vector((sx * h.x, sy * h.y, sz * h.z))
                    if jit:
                        p = Vector((p.x * (1 + rng.uniform(-jit, jit)), p.y * (1 + rng.uniform(-jit, jit)),
                                    p.z * (1 + (rng.uniform(-jit, jit) if sz > 0 else 0))))
                    if rot is not None:
                        p = rot @ p
                    P[(sx, sy, sz)] = c + p
        for ax in range(3):
            for sg in (-1, 1):
                if ax == 2 and sg < 0 and not bottom:
                    continue
                o1, o2 = [a for a in range(3) if a != ax]
                ring = []
                for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    key = [0, 0, 0]
                    key[ax] = sg
                    key[o1] = a
                    key[o2] = b
                    ring.append(P[tuple(key)])
                ctr = sum(ring, Vector()) / 4
                out = ctr - c
                n = geometry.normal(ring)
                if n.dot(out) < 0:
                    n = -n
                k = 1 - shade * (1 - clamp(n.z * 0.5 + 0.5))
                self.face(ring, mat, mul(col, k) if not callable(col) else col, out)

    def lump(self, c, size, rng, mat='stone', base=1.0, tilt=0.35):
        rot = Matrix.Rotation(rng.uniform(0, TAU), 3, 'Z') @ Matrix.Rotation(rng.uniform(-tilt, tilt), 3, 'X') \
            @ Matrix.Rotation(rng.uniform(-tilt, tilt), 3, 'Y')
        self.obox(c, size, mat, stone_col(rng, base), rot, 0.28, rng)

    def obj(self, name, coll=None):
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(M(m))
        ob = bpy.data.objects.new(name, me)
        C.link(ob, coll)
        attr = me.color_attributes.get('Color')
        me.color_attributes.active_color = attr
        me.color_attributes.render_color_index = me.color_attributes.find('Color')
        if any(x is not None for x in self.cn):
            out = []
            for poly, ns in zip(me.polygons, self.cn):
                if ns is None:
                    out += [poly.normal.copy() for _ in poly.loop_indices]
                else:
                    out += ns
            me.normals_split_custom_set(out)
        return ob


# ------------------------------------------------------------------------------------------------ masonry

def ashlar(k, o, u, v, n, W, H, rows, sw, rng, base=1.0, gap=0.3, skip=None, zfoot=0.0, mat='stone', tintf=None):
    """Stones on the rectangle o + u*[0, W] + v*[0, H] (outward normal n), running bond, one quad each."""
    o, u, v, n = Vector(o), Vector(u), Vector(v), Vector(n)
    rh = H / rows
    g = gap / 2
    for r in range(rows):
        off = sw / 2 if r % 2 else 0.0
        xs = [0.0]
        x = sw - off if off else sw
        while x < W - 0.9:
            if x > 0.9:
                xs.append(x)
            x += sw
        xs.append(W)
        for a, b in zip(xs, xs[1:]):
            cx, cz = (a + b) / 2, (r + 0.5) * rh
            c = stone_col(rng, base)
            if skip and skip(cx, cz):
                k.face([o + u * a + v * (r * rh) - n * 0.07, o + u * b + v * (r * rh) - n * 0.07,
                        o + u * b + v * ((r + 1) * rh) - n * 0.07, o + u * a + v * ((r + 1) * rh) - n * 0.07], mat, HOLE, n)
                continue
            if r == 0 and zfoot > -50:
                c = (c[0] * 0.88, c[1] * 0.95, c[2] * 0.84)
            if tintf:
                c = tintf(cx, cz, c)
            pts = [o + u * (a + g) + v * (r * rh + g), o + u * (b - g) + v * (r * rh + g),
                   o + u * (b - g) + v * ((r + 1) * rh - g), o + u * (a + g) + v * ((r + 1) * rh - g)]
            k.face(pts, mat, lambda p, c=c: mul(c, ao(p.z - zfoot)), n)


def crack(k, o, u, v, n, pts, w=0.5, proud=0.1, col=INK, mat='stone'):
    """A zigzag dark line on a plane: pts are (x, z) on the rectangle."""
    o, u, v, n = Vector(o), Vector(u), Vector(v), Vector(n)
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        d = Vector((x1 - x0, z1 - z0))
        if d.length < 1e-4:
            continue
        s = Vector((-d.y, d.x)).normalized() * w / 2
        q = [(x0 - s.x, z0 - s.y), (x0 + s.x, z0 + s.y), (x1 + s.x * 0.7, z1 + s.y * 0.7), (x1 - s.x * 0.7, z1 - s.y * 0.7)]
        k.face([o + u * a + v * b + n * proud for a, b in q], mat, col, n)


def zigzag(rng, x, z0, z1, steps=4, wob=1.0):
    pts = []
    for i in range(steps + 1):
        t = i / steps
        pts.append((x + (rng.uniform(-wob, wob) if 0 < i else 0), lerp(z0, z1, t)))
    return pts


def blob(k, o, u, v, n, cx, cz, r, rng, col, mat='interior', proud=0.12, sides=7, squash=1.0):
    """A ragged dark hole on a plane."""
    o, u, v, n = Vector(o), Vector(u), Vector(v), Vector(n)
    pts = []
    a0 = rng.uniform(0, TAU)
    for i in range(sides):
        a = a0 + i / sides * TAU
        rr = r * rng.uniform(0.78, 1.15)
        pts.append(o + u * (cx + math.cos(a) * rr) + v * (cz + math.sin(a) * rr * squash) + n * proud)
    k.face(pts, mat, col, n)


def glow(k, o, u, v, n, cx, cz, w, h, proud=0.2, mat='torch_glow'):
    o, u, v, n = Vector(o), Vector(u), Vector(v), Vector(n)
    pts = [o + u * (cx - w / 2) + v * (cz - h / 2), o + u * (cx + w / 2) + v * (cz - h / 2),
           o + u * (cx + w * 0.3) + v * (cz + h / 2), o + u * (cx - w * 0.3) + v * (cz + h / 2)]
    k.face([p + n * proud for p in pts], mat, (1, 1, 1), n)


def prect(k, o, u, v, n, x0, z0, x1, z1, mat, col, proud=0.1):
    o, u, v, n = Vector(o), Vector(u), Vector(v), Vector(n)
    k.face([o + u * x0 + v * z0 + n * proud, o + u * x1 + v * z0 + n * proud,
            o + u * x1 + v * z1 + n * proud, o + u * x0 + v * z1 + n * proud], mat, col, n)


FACES = {   # side -> (origin corner factor x, y, u, n) for a footprint of half-size (hx, hy)
    'S': ((-1, -1), (1, 0, 0), (0, -1, 0)),
    'E': ((1, -1), (0, 1, 0), (1, 0, 0)),
    'N': ((1, 1), (-1, 0, 0), (0, 1, 0)),
    'W': ((-1, 1), (0, -1, 0), (-1, 0, 0)),
}


def face_frame(side, hx, hy):
    (fx, fy), u, n = FACES[side]
    return Vector((fx * hx, fy * hy, 0)), Vector(u), Vector((0, 0, 1)), Vector(n)


# ------------------------------------------------------------------------------------------------ wall and keep blocks

def emit_block(k, kind, variant, stage, rng, drng):
    """One 10 x 10 cell of curtain wall (kind 'wall') or keep ('keep'). variant 0..3 = seed % 4."""
    H = WALL_H if kind == 'wall' else KEEP_H
    rows = 4 if kind == 'wall' else 6
    base = 1.0 + (variant - 1.5) * 0.02
    k.box((-4.85, -4.85, 0), (4.85, 4.85, H - 0.15), 'stone', MORTAR, skip='B')
    gone = [(drng.uniform(1.5, 8.5), drng.uniform(H * 0.35, H * 0.95)) for _ in range((0, 1, 3)[stage])]

    def skip(cx, cz):
        return any(abs(cx - gx) < 1.6 and abs(cz - gz) < H / rows * 0.6 for gx, gz in gone)

    def mossy(cx, cz, c):
        if kind == 'wall' and variant == 0 and cz < H / rows:
            return (c[0] * 0.74, c[1] * 0.9, c[2] * 0.6)
        return c

    for side in 'SEW':
        o, u, v, n = face_frame(side, 5, 5)
        ashlar(k, o, u, v, n, 10, H, rows, 5.0, rng, base, skip=skip if side == 'S' else None, tintf=mossy)
        if stage >= 1:
            x = drng.uniform(2.5, 7.5)
            crack(k, o, u, v, n, zigzag(drng, x, H, H * drng.uniform(0.2, 0.45), 4, 0.9))
        if stage >= 2 and side == 'S':
            crack(k, o, u, v, n, zigzag(drng, 10 - x + drng.uniform(-1, 1), H * 0.8, H * 0.1, 4, 0.9))
    o, u, v, n = face_frame('N', 5, 5)
    prect(k, o, u, v, n, 0.15, 0.15, 9.85, H - 0.15, 'stone', mul(stone_col(rng, base), 0.85), 0)
    S = face_frame('S', 5, 5)
    # the top
    T = (Vector((-5, -5, H)), Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)))
    if kind == 'wall':
        ashlar(k, *T, 10, 10, 2, 5.0, rng, base * 1.04, zfoot=-99)
    else:
        for i in range(3):
            x0, x1 = -5 + i * 10 / 3, -5 + (i + 1) * 10 / 3
            c = mul((1, 1, 1), rng.uniform(0.9, 1.06))
            k.face([(x0 + 0.12, -4.9, H), (x1 - 0.12, -4.9, H), (x1 - 0.12, 4.9, H), (x0 + 0.12, 4.9, H)], 'roof_lead', c,
                   (0, 0, 1))
    # variants
    if kind == 'wall' and variant == 0:
        for i in range(3):
            x = rng.uniform(-4, 4)
            k.obox((x, -5.25, 0.35), (rng.uniform(1.6, 2.6), 0.7, rng.uniform(0.7, 1.3)), 'moss',
                   mul((1, 1, 1), rng.uniform(0.85, 1.1)), jit=0.3, rng=rng)
    if kind == 'wall' and variant == 2:
        prect(k, *S, 4.45, 5.6, 5.55, 10.2, 'stone', INK, 0.1)
        prect(k, *S, 4.1, 5.0, 5.9, 5.6, 'stone', mul((1, 1, 1), 1.08), 0.16)
    if kind == 'keep' and variant == 1:
        prect(k, *S, 4.2, 10.5, 5.8, 16.4, 'stone', INK, 0.1)
        prect(k, *S, 4.5, 10.9, 5.5, 16.0, 'window_lit', (1, 1, 1), 0.18)
        prect(k, *S, 3.9, 9.8, 6.1, 10.5, 'stone', mul((1, 1, 1), 1.08), 0.2)
    # damage
    if stage >= 1:
        r = (1.8 if kind == 'wall' else 2.5) if stage == 1 else (2.6 if kind == 'wall' else 3.7)
        rng = drng
        cx, cz = rng.uniform(3.2, 6.8), H * rng.uniform(0.32, 0.5)
        blob(k, *S, cx, cz, r, rng, DARK, proud=0.12)
        blob(k, *S, cx + 0.2, cz - 0.2, r * 0.55, rng, DARK2, proud=0.16, sides=5)
        glow(k, *S, cx - r * 0.25, cz + r * 0.1, 0.7, 1.0, 0.2)
        for i in range(4 if stage == 1 else 6):
            x, y = rng.uniform(-4, 4), rng.uniform(-4, 4)
            blob(k, *T, x + 5, y + 5, rng.uniform(0.45, 0.8), rng, mul(MORTAR, 0.6), mat='stone', proud=0.06, sides=5)
    if stage >= 2:
        blob(k, *T, drng.uniform(3.5, 6.5), drng.uniform(3.5, 6.5), 1.9, drng, DARK, proud=0.1)


def emit_merlons(k, H, rng, L=10.0, yedge=-5.0, damaged=False, n=None):
    """Battlements for the south side of a footprint whose south edge is at yedge (rotate for the others)."""
    y0, y1 = yedge, yedge + 1.3
    c = stone_col(rng, 1.06)
    k.box((-L / 2, y0, H - 0.05), (L / 2, y1, H + PARAPET), 'stone', c, skip='B',
          cols={'T': mul(c, 1.06), 'N': mul(c, 0.86)})
    n = n or int(round(L / 5))
    for i in range(n):
        cx = -L / 2 + (i + 0.5) * L / n
        c = stone_col(rng, 1.1)
        if damaged and i == 0:
            k.face([(cx - 1.3, y0, H + PARAPET), (cx + 1.3, y0, H + PARAPET), (cx + 1.3, y0, H + PARAPET + 0.5),
                    (cx - 1.3, y0, H + PARAPET + 1.1)], 'stone', c, (0, -1, 0))
            k.face([(cx - 1.3, y1, H + PARAPET), (cx + 1.3, y1, H + PARAPET), (cx + 1.3, y1, H + PARAPET + 0.4),
                    (cx - 1.3, y1, H + PARAPET + 0.9)], 'stone', mul(c, 0.86), (0, 1, 0))
            k.face([(cx - 1.3, y0, H + PARAPET + 1.1), (cx + 1.3, y0, H + PARAPET + 0.5),
                    (cx + 1.3, y1, H + PARAPET + 0.4), (cx - 1.3, y1, H + PARAPET + 0.9)], 'stone', mul(MORTAR, 1.3),
                   (0, 0, 1))
            k.face([(cx - 1.3, y0, H + PARAPET), (cx - 1.3, y1, H + PARAPET), (cx - 1.3, y1, H + PARAPET + 0.9),
                    (cx - 1.3, y0, H + PARAPET + 1.1)], 'stone', c, (-1, 0, 0))
            continue
        k.box((cx - 1.3, y0, H + PARAPET), (cx + 1.3, y1, H + PARAPET + MERLON), 'stone', c, skip='B',
              cols={'T': mul(c, 1.07), 'N': mul(c, 0.86)})


ROOMS = 4


def emit_room(k, fr, W, H, feature, rng, keep=False, proud=0.22):
    """The inside of a wall seen in section on plane fr: a dark room with one lit feature. Drawn in relief."""
    o, u, v, n = fr
    x0, x1 = 1.3, W - 1.3
    top = H - 1.6
    pts = []
    N = 12
    for i in range(N):
        t = i / N
        # a ragged rounded rectangle
        if t < 0.25:
            p = (lerp(x0, x1, t * 4), 0.5)
        elif t < 0.5:
            p = (x1, lerp(0.5, top, (t - 0.25) * 4))
        elif t < 0.75:
            p = (lerp(x1, x0, (t - 0.5) * 4), top)
        else:
            p = (x0, lerp(top, 0.5, (t - 0.75) * 4))
        pts.append((p[0] + rng.uniform(-0.45, 0.45), p[1] + (rng.uniform(-0.5, 0.5) if p[1] > 1 else 0)))
    k.face([o + u * a + v * b + n * 0.1 for a, b in pts], 'interior', DARK, n)
    pr = lambda *a, **kw: prect(k, o, u, v, n, *a, **kw)
    floors = [0.9] + ([H * 0.52] if keep else [])
    for fi, fz in enumerate(floors):
        pr(x0 + 0.5, fz - 0.45, x1 - 0.5, fz, 'interior', PLANK if keep else lin('#4a453d'), proud=proud)
        f = (feature + fi) % ROOMS
        mid = W / 2
        if f == 0:      # table, candle, wall torch
            pr(mid - 1.8, fz + 1.7, mid + 1.2, fz + 2.1, 'interior', lin('#8a5c34'), proud=proud)
            pr(mid - 1.5, fz, mid - 1.2, fz + 1.7, 'interior', lin('#6a4426'), proud=proud)
            pr(mid + 0.6, fz, mid + 0.9, fz + 1.7, 'interior', lin('#6a4426'), proud=proud)
            glow(k, o, u, v, n, mid - 0.4, fz + 2.7, 0.5, 1.0, proud + 0.05)
            glow(k, o, u, v, n, x1 - 1.3, fz + 4.2, 0.7, 1.1, proud + 0.05)
        elif f == 1:    # bed
            pr(mid - 2.4, fz, mid + 1.8, fz + 1.2, 'interior', BLANKET, proud=proud)
            pr(mid - 2.4, fz + 1.2, mid - 1.2, fz + 1.8, 'interior', LINEN, proud=proud)
            pr(mid + 1.8, fz, mid + 2.2, fz + 2.4, 'interior', lin('#6a4426'), proud=proud)
            glow(k, o, u, v, n, x0 + 1.3, fz + 4.3, 0.7, 1.1, proud + 0.05)
        elif f == 2:    # barrels under a banner
            for bx in (-1.6, 0.6):
                pr(mid + bx, fz, mid + bx + 1.7, fz + 2.3, 'interior', lin('#8a5c34'), proud=proud)
                pr(mid + bx, fz + 0.6, mid + bx + 1.7, fz + 0.85, 'interior', lin('#4a3220'), proud=proud + 0.03)
                pr(mid + bx, fz + 1.5, mid + bx + 1.7, fz + 1.75, 'interior', lin('#4a3220'), proud=proud + 0.03)
            pr(mid - 0.9, fz + 3.2, mid + 0.9, fz + 5.6, 'interior', BLANKET, proud=proud)
            pr(mid - 0.4, fz + 4.2, mid + 0.4, fz + 4.8, 'interior', GOLDP, proud=proud + 0.03)
            glow(k, o, u, v, n, x1 - 1.2, fz + 3.6, 0.6, 1.0, proud + 0.05)
        else:           # hearth
            pr(mid - 2.0, fz, mid + 2.0, fz + 3.4, 'interior', lin('#4a453d'), proud=proud)
            pr(mid - 1.3, fz, mid + 1.3, fz + 2.4, 'interior', DARK, proud=proud + 0.03)
            glow(k, o, u, v, n, mid, fz + 0.9, 1.9, 1.7, proud + 0.07)


def emit_broken(k, kind, feature, rng):
    """What a block shows on a side whose neighbour has fallen: the wall in section (authored on the south side)."""
    H = WALL_H if kind == 'wall' else KEEP_H
    fr = face_frame('S', 5, 5)
    emit_room(k, fr, 10, H, feature, rng, keep=(kind == 'keep'))
    # torn stones round the opening and a spill at the foot
    for i in range(4 if kind == 'wall' else 6):
        side = -1 if i % 2 else 1
        z = lerp(2.0, H - 1.5, (i // 2 + rng.uniform(0.1, 0.9)) / (2 if kind == 'wall' else 3))
        k.lump((side * rng.uniform(3.9, 4.5), -5.35, z), (rng.uniform(1.4, 2.2), 1.0, rng.uniform(1.3, 2.2)), rng, base=1.08)
    for i in range(3):
        k.lump((rng.uniform(-3.5, 3.5), -5.4, H - rng.uniform(0.5, 1.2)), (rng.uniform(1.6, 2.6), 1.0, rng.uniform(1.0, 1.8)),
               rng, base=1.1)
    for i in range(3):
        k.lump((rng.uniform(-4, 4), -5.8 - rng.uniform(0, 0.7), 0.45), (rng.uniform(1.2, 2.0), rng.uniform(1.0, 1.5), 0.9),
               rng, base=0.95)


# ------------------------------------------------------------------------------------------------ gate

def arch_h(x, w, hs, ht):
    c = max(0.0, ((ht - hs) ** 2 - (w / 2) ** 2) / w)
    rho = c + w / 2
    d = rho * rho - (abs(x) + c) ** 2
    return hs + math.sqrt(max(0.0, d))


def emit_arch_door(k, fr, cx, w, hs, ht, rng, bars=True, planks=7):
    """A shut plank door in a pointed arch with a frame of voussoirs, on plane fr at x = cx."""
    o, u, v, n = fr

    def P(x, z, proud):
        return o + u * (cx + x) + v * z + n * proud

    # frame
    N = 9
    inner = [(-w / 2, 0.0)] + [(-w / 2 + (i / N) * w, 0) for i in range(0)]
    xs = [-w / 2 + i / (2 * N) * w for i in range(2 * N + 1)]
    ins = [(x, arch_h(x, w, hs, ht)) for x in xs]
    wo = w + 2.6
    outs = [(x * wo / w, arch_h(x * wo / w, wo, hs, ht + 1.5)) for x in xs]
    for i in range(2 * N):
        c = stone_col(rng, 1.12 if i % 2 else 1.0)
        k.face([P(*ins[i], 0.3), P(*ins[i + 1], 0.3), P(*outs[i + 1], 0.3), P(*outs[i], 0.3)], 'stone', c, n)
    for sx in (-1, 1):
        for j in range(2):
            z0, z1 = j * hs / 2 + 0.1, (j + 1) * hs / 2
            c = stone_col(rng, 1.12 if j % 2 else 1.0)
            xa, xb = sx * w / 2, sx * wo / 2
            za = arch_h(w / 2, w, hs, ht)
            k.face([P(xa, z0, 0.3), P(xb, z0, 0.3), P(xb, min(z1, za + 9), 0.3), P(xa, min(z1, za + 9), 0.3)], 'stone', c, n)
    # dark reveal + planks
    k.face([P(x, z, 0.12) for x, z in [(-w / 2, 0)] + ins + [(w / 2, 0)]], 'stone', INK, n)
    pw = (w - 0.6) / planks
    for i in range(planks):
        x0 = -w / 2 + 0.3 + i * pw + 0.1
        x1 = x0 + pw - 0.2
        c = mul((1, 1, 1), rng.uniform(0.8, 1.05) * (0.9 if i % 2 else 1.0))
        xm = (x0 + x1) / 2
        pts = [P(x0, 0.2, 0.2), P(x1, 0.2, 0.2), P(x1, arch_h(x1, w, hs, ht) - 0.3, 0.2)]
        if x0 < 0 < x1:
            pts.append(P(0, arch_h(0, w, hs, ht) - 0.3, 0.2))
        pts.append(P(x0, arch_h(x0, w, hs, ht) - 0.3, 0.2))
        k.face(pts, 'wood', c, n)
    if bars:
        for i in range(1, 5):
            x = -w / 2 + i * w / 5
            zt = arch_h(x, w, hs, ht) - 0.4
            k.face([P(x - 0.25, 0.1, 0.42), P(x + 0.25, 0.1, 0.42), P(x + 0.25, zt, 0.42), P(x - 0.25, zt, 0.42)],
                   'metal', (0.8, 0.8, 0.82), n)
        for z in (2.6, 5.4, 8.0):
            hw = 0.0
            for t in range(0, 80):
                x = t / 80 * w / 2
                if arch_h(x, w, hs, ht) - 0.4 > z:
                    hw = x
            if hw > 0.6:
                k.face([P(-hw, z - 0.22, 0.46), P(hw, z - 0.22, 0.46), P(hw, z + 0.22, 0.46), P(-hw, z + 0.22, 0.46)],
                       'metal', (0.9, 0.9, 0.92), n)
    else:
        for z in (2.4, 6.2):
            hw = w / 2 - 0.5
            k.face([P(-hw, z - 0.3, 0.3), P(hw, z - 0.3, 0.3), P(hw, z + 0.3, 0.3), P(-hw, z + 0.3, 0.3)],
                   'metal', (0.75, 0.75, 0.78), n)


def emit_gate(k, stage, rng, drng):
    H = WALL_H
    k.box((-9.85, -9.85, 0), (9.85, 9.85, H - 0.15), 'stone', MORTAR, skip='B')
    AW, HS, HT = 13.0, 4.0, 10.6

    def skip(cx, cz):
        x = cx - 10
        return abs(x) < AW / 2 + 0.6 and cz < arch_h(min(abs(x), AW / 2), AW, HS, HT) + 0.6

    for side in 'SEWN':
        o, u, v, n = face_frame(side, 10, 10)
        ashlar(k, o, u, v, n, 20, H, 4, 5.0, rng, 1.02)
        if side in 'SN':
            emit_arch_door(k, (o, u, v, n), 10, AW, HS, HT, rng, bars=(side == 'S'))
        if stage >= 1 and side != 'N':
            for i in range(stage):
                x = drng.choice((1.6, 18.4)) + drng.uniform(-0.6, 0.6) if side == 'S' else drng.uniform(3, 17)
                crack(k, o, u, v, n, zigzag(drng, x, H, H * drng.uniform(0.15, 0.5), 4, 0.9))
    T = (Vector((-10, -10, H)), Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)))
    ashlar(k, *T, 20, 20, 4, 5.0, rng, 1.04, zfoot=-99)
    if stage >= 1:
        for i in range(4 * stage):
            blob(k, *T, drng.uniform(2, 18), drng.uniform(3, 17), drng.uniform(0.5, 1.0), drng, mul(MORTAR, 0.6), mat='stone',
                 proud=0.06, sides=5)
    # battlements north and south, baked
    emit_merlons(k, H, rng, 20, -10, damaged=stage >= 2)
    kn = Kit()
    emit_merlons(kn, H, rng, 20, -10, damaged=False)
    merge_rot(k, kn, math.pi)


def merge_rot(k, other, angle, offset=(0, 0, 0)):
    """Copy other's faces into k, rotated about Z."""
    R = Matrix.Rotation(angle, 3, 'Z')
    off = Vector(offset)
    for f, ns in zip(other.bm.faces, other.cn):
        pts = [R @ l.vert.co + off for l in f.loops]
        cols = [tuple(l[other.cl])[:3] for l in f.loops]
        vs = [k.bm.verts.new(p) for p in pts]
        nf = k.bm.faces.new(vs)
        nf.material_index = k.mi(other.mats[f.material_index])
        nf.smooth = f.smooth
        for l, c in zip(nf.loops, cols):
            l[k.cl] = (c[0], c[1], c[2], 1.0)
        k.cn.append([R @ x for x in ns] if ns is not None else None)
    other.bm.free()


# ------------------------------------------------------------------------------------------------ round towers

def radial(p):
    return Vector((p.x, p.y, 0)).normalized() if abs(p.x) + abs(p.y) > 1e-6 else Vector((0, 0, 1))


def emit_round(k, R, z0, z1, rows, N, rng, base=1.0, skip=None, gap=0.3, zfoot=0.0, cap=True):
    """A stone cylinder: mortar core + one quad per stone, odd courses turned half a stone."""
    NB = N * 2
    for i in range(NB):
        a0, a1 = i / NB * TAU, (i + 1) / NB * TAU
        k.face([pol(R - 0.5, a0, z0), pol(R - 0.5, a1, z0), pol(R - 0.5, a1, z1), pol(R - 0.5, a0, z1)], 'stone', MORTAR,
               pol(1, (a0 + a1) / 2), normals=radial)
    if cap:
        k.face([pol(R - 0.5, i / NB * TAU, z0) for i in range(NB)], 'stone', mul(MORTAR, 0.7), (0, 0, -1))
    rh = (z1 - z0) / rows
    ga = gap / 2 / R
    g = gap / 2
    for r in range(rows):
        off = 0.5 if r % 2 else 0.0
        for i in range(N):
            a0, a1 = (i + off) / N * TAU, (i + 1 + off) / N * TAU
            am = (a0 + a1) / 2
            zm = z0 + (r + 0.5) * rh
            c = stone_col(rng, base)
            if skip and skip(am % TAU, zm):
                k.face([pol(R - 0.42, a0, z0 + r * rh), pol(R - 0.42, a1, z0 + r * rh), pol(R - 0.42, a1, z0 + (r + 1) * rh),
                        pol(R - 0.42, a0, z0 + (r + 1) * rh)], 'stone', HOLE, pol(1, am))
                continue
            if r == 0 and zfoot == z0:
                c = (c[0] * 0.86, c[1] * 0.95, c[2] * 0.8)
            k.face([pol(R, a0 + ga, z0 + r * rh + g), pol(R, a1 - ga, z0 + r * rh + g),
                    pol(R, a1 - ga, z0 + (r + 1) * rh - g), pol(R, a0 + ga, z0 + (r + 1) * rh - g)], 'stone',
                   lambda p, c=c: mul(c, ao(p.z - zfoot)), pol(1, am), normals=radial)


def cyl_frame(R, a, proud=0.0):
    """A tangent plane frame on the cylinder at angle a: origin on the surface at z = 0, x along the tangent."""
    n = pol(1, a)
    u = Vector((-math.sin(a), math.cos(a), 0))
    return pol(R + proud, a), u, Vector((0, 0, 1)), n


def crack_round(k, R, rng, a, z0, z1, steps=5, wob=0.07, w=0.62):
    pts = [(a + (rng.uniform(-wob, wob) if i else 0), lerp(z0, z1, i / steps)) for i in range(steps + 1)]
    for (a0, za), (a1, zb) in zip(pts, pts[1:]):
        da = w / 2 / R
        k.face([pol(R + 0.1, a0 - da, za), pol(R + 0.1, a0 + da, za), pol(R + 0.1, a1 + da * 0.7, zb),
                pol(R + 0.1, a1 - da * 0.7, zb)], 'stone', INK, pol(1, a0))


SOUTH = -math.pi / 2


def emit_cone(k, R, z0, height, mat, rng, N, eave=1.7, hole=False, bands=5):
    """A storybook witch-hat roof in overlapping shingle rows, with a gold finial."""
    prof = []
    for i in range(bands + 1):
        t = i / bands
        r = (R + eave) * (1 - t) ** 1.45
        prof.append((r, z0 - 0.4 + height * t ** 0.9))
    # under the eave
    for i in range(N):
        a0, a1 = i / N * TAU, (i + 1) / N * TAU
        k.face([pol(R - 0.3, a0, z0 - 0.4), pol(R - 0.3, a1, z0 - 0.4), pol(R + eave, a1, z0 - 0.4), pol(R + eave, a0, z0 - 0.4)],
               mat, (0.4, 0.4, 0.42), (0, 0, -1))
    for b in range(bands):
        (r0, za), (r1, zb) = prof[b], prof[b + 1]
        r0b = r0 + (0.9 if b else 0)        # each row overlaps the one below
        zab = za - (0.3 if b else 0)
        slope = Vector((zb - zab, 0, r0b - r1)).normalized()     # outward normal in the (r, z) plane
        off = 0.5 if b % 2 else 0
        for i in range(N):
            a0, a1 = (i + off) / N * TAU, (i + 1 + off) / N * TAU
            am = (a0 + a1) / 2
            if hole and b in (1, 2) and abs(((am - (SOUTH - 0.5)) + math.pi) % TAU - math.pi) < 0.5:
                # a stove-in patch: dark, with two rafters across it
                pts = [pol(r0b - 0.15, a0, zab), pol(r0b - 0.15, a1, zab), pol(r1 - 0.15, a1, zb), pol(r1 - 0.15, a0, zb)]
                k.face(pts, 'interior', DARK, pol(1, am))
                if b == 1:
                    mid0 = (pts[0] + pts[3]) / 2 + pol(0.35, am)
                    mid1 = (pts[1] + pts[2]) / 2 + pol(0.35, am)
                    up = Vector((0, 0, 0.45))
                    k.face([mid0 - up, mid1 - up, mid1 + up, mid0 + up], 'wood', (0.8, 0.8, 0.8), pol(1, am))
                continue
            c = mul((1, 1, 1), rng.uniform(0.88, 1.08) * (0.86 if b % 2 else 1.04))

            def nrm(p, slope=slope):
                rr = radial(p)
                return Vector((rr.x * slope.x, rr.y * slope.x, slope.z))
            if r1 < 0.05:
                k.face([pol(r0b, a0, zab), pol(r0b, a1, zab), Vector((0, 0, zb))], mat, c, pol(1, am), normals=nrm)
            else:
                k.face([pol(r0b, a0, zab), pol(r0b, a1, zab), pol(r1, a1, zb), pol(r1, a0, zb)], mat, c, pol(1, am),
                       normals=nrm)
    tip = z0 - 0.4 + height
    k.obox((0, 0, tip + 0.5), (1.9, 1.9, 1.7), 'gold', (1, 1, 1), Matrix.Rotation(0.6, 3, 'Z'), bottom=True, shade=0.15)
    k.face([(-0.35, -0.35, tip + 1.1), (0.35, -0.35, tip + 1.1), (0, 0, tip + 3.0)], 'gold', (1, 1, 1), (0, -1, 0.2))
    k.face([(0.35, -0.35, tip + 1.1), (0.35, 0.35, tip + 1.1), (0, 0, tip + 3.0)], 'gold', (0.9, 0.9, 0.9), (1, 0, 0.2))
    k.face([(0.35, 0.35, tip + 1.1), (-0.35, 0.35, tip + 1.1), (0, 0, tip + 3.0)], 'gold', (0.8, 0.8, 0.8), (0, 1, 0.2))
    k.face([(-0.35, 0.35, tip + 1.1), (-0.35, -0.35, tip + 1.1), (0, 0, tip + 3.0)], 'gold', (0.9, 0.9, 0.9), (-1, 0, 0.2))


def emit_flat_top(k, R, H, rng, N, stage=0, z_corbel=1.8):
    """Corbelled ring, parapet, merlons on every other segment, a flagged walk and a trapdoor."""
    Ro, Ri = R + 0.6, R - 1.1
    for i in range(N):
        a0, a1 = i / N * TAU, (i + 1) / N * TAU
        am = (a0 + a1) / 2
        c = stone_col(rng, 1.08)
        k.face([pol(Ro, a0, H - z_corbel), pol(Ro, a1, H - z_corbel), pol(Ro, a1, H + PARAPET), pol(Ro, a0, H + PARAPET)],
               'stone', c, pol(1, am), normals=radial)
        k.face([pol(R - 0.4, a0, H - z_corbel), pol(R - 0.4, a1, H - z_corbel), pol(Ro, a1, H - z_corbel), pol(Ro, a0, H - z_corbel)],
               'stone', mul(MORTAR, 0.9), (0, 0, -1))
        k.face([pol(Ri, a0, H), pol(Ri, a1, H), pol(Ri, a1, H + PARAPET), pol(Ri, a0, H + PARAPET)], 'stone', mul(c, 0.84),
               -pol(1, am))
        k.face([pol(Ri, a0, H + PARAPET), pol(Ri, a1, H + PARAPET), pol(Ro, a1, H + PARAPET), pol(Ro, a0, H + PARAPET)],
               'stone', mul(c, 1.05), (0, 0, 1))
        # the walk
        cf = stone_col(rng, 1.0)
        rm = Ri * 0.5
        k.face([pol(rm + 0.12, a0 + 0.012, H), pol(rm + 0.12, a1 - 0.012, H), pol(Ri, a1 - 0.012, H), pol(Ri, a0 + 0.012, H)], 'stone', cf,
               (0, 0, 1))
        cf = stone_col(rng, 0.97)
        k.face([Vector((0, 0, H)), pol(rm - 0.12, a0, H), pol(rm - 0.12, a1, H)], 'stone', cf, (0, 0, 1))
        k.face([Vector((0, 0, H - 0.1)), pol(Ri, a0, H - 0.1), pol(Ri, a1, H - 0.1)], 'stone', MORTAR, (0, 0, 1))
        if i % 2 == 0:
            if stage >= 2 and i in (N // 2 + 2, N - 2):
                continue
            b0, b1 = a0 + 0.05 * TAU / N, a1 - 0.05 * TAU / N
            z0, z1 = H + PARAPET, H + PARAPET + MERLON
            cm = stone_col(rng, 1.12)
            k.face([pol(Ro, b0, z0), pol(Ro, b1, z0), pol(Ro, b1, z1), pol(Ro, b0, z1)], 'stone', cm, pol(1, am), normals=radial)
            k.face([pol(Ri, b0, z0), pol(Ri, b1, z0), pol(Ri, b1, z1), pol(Ri, b0, z1)], 'stone', mul(cm, 0.84), -pol(1, am))
            k.face([pol(Ri, b0, z1), pol(Ri, b1, z1), pol(Ro, b1, z1), pol(Ro, b0, z1)], 'stone', mul(cm, 1.07), (0, 0, 1))
            k.face([pol(Ri, b0, z0), pol(Ro, b0, z0), pol(Ro, b0, z1), pol(Ri, b0, z1)], 'stone', mul(cm, 0.92),
                   Vector((math.sin(b0), -math.cos(b0), 0)))
            k.face([pol(Ri, b1, z0), pol(Ro, b1, z0), pol(Ro, b1, z1), pol(Ri, b1, z1)], 'stone', mul(cm, 0.92),
                   Vector((-math.sin(b1), math.cos(b1), 0)))
    if stage >= 2:
        T = (Vector((0, 0, H)), Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)))
        blob(k, *T, -1.5, -3.0, 4.6, random.Random(5), DARK, proud=0.08, sides=8, squash=0.7)
        k.obox((-2.5, -3.2, H + 0.5), (8.5, 0.8, 0.8), 'wood', (0.85, 0.85, 0.85), Matrix.Rotation(0.5, 3, 'Z') @ Matrix.Rotation(0.12, 3, 'Y'))
        k.obox((-0.5, -2.6, H + 0.4), (7.5, 0.8, 0.8), 'wood', (0.7, 0.7, 0.7), Matrix.Rotation(-0.35, 3, 'Z') @ Matrix.Rotation(-0.1, 3, 'Y'))
    else:
        k.box((-1.9, -1.9 + R * 0.3, H), (1.9, 1.9 + R * 0.3, H + 0.35), 'wood', (0.8, 0.8, 0.8), skip='B',
              cols={'T': (1, 1, 1)})
        k.box((-0.3, -1.9 + R * 0.3, H + 0.35), (0.3, 1.9 + R * 0.3, H + 0.5), 'metal', (0.8, 0.8, 0.8), skip='B')


def emit_tower(k, R, H, roof, stage, rng, drng, N=16, lit=False, tile=False, cone_h=20.0):
    rows = int(round(H / 3.8))
    bite = stage >= 2
    BA = SOUTH - 0.62       # the bite: low on the left as the camera sees it

    gone = [(SOUTH + drng.uniform(-1.5, 1.5), drng.uniform(H * 0.25, H * 0.95)) for _ in range((0, 4, 9)[stage])]

    def skip(a, z):
        d = abs(((a - BA) + math.pi) % TAU - math.pi)
        if bite and d < 0.36 and z < 9.5:
            return True
        return any(abs(((a - ga) + math.pi) % TAU - math.pi) < math.pi / N and abs(z - gz) < H / rows * 0.5 for ga, gz in gone)

    emit_round(k, R, 0, H, rows, N, rng, skip=skip)
    # arrow loops
    loops = [(SOUTH, H * 0.45, lit), (SOUTH + 0.9, H * 0.66, False), (SOUTH - 0.9, H * 0.66, False)]
    if tile:
        loops = [(SOUTH, 8.0, True), (SOUTH + 0.85, 8.0, True), (SOUTH - 0.85, 8.0, True), (SOUTH + 0.42, 16.5, False),
                 (SOUTH - 0.42, 16.5, False)]
    for a, z, on in loops:
        fr = cyl_frame(R, a)
        prect(k, *fr, -0.75, z - 2.4, 0.75, z + 2.4, 'stone', INK, 0.1)
        prect(k, *fr, -1.2, z - 3.1, 1.2, z - 2.4, 'stone', (1.1, 1.08, 1.02), 0.18)
        if on:
            prect(k, *fr, -0.42, z - 2.0, 0.42, z + 2.0, 'window_lit', (1, 1, 1), 0.18)
    if stage >= 1:
        for i, da in enumerate((-0.35, 0.3, 0.75, -0.95, 1.2)[:3 if stage == 1 else 5]):
            top = H * drng.uniform(0.75, 0.97)
            crack_round(k, R, drng, SOUTH + da, top, top - H * drng.uniform(0.3, 0.5))
    if bite:
        fr = cyl_frame(R - 0.42, BA)
        o, u, v, n = fr
        k.face([o + u * a + v * b for a, b in ((-4.6, 0.1), (4.6, 0.1), (5.0, 5.5), (2.5, 9.6), (-2.8, 9.2), (-5.0, 4.6))], 'interior',
               DARK, n)
        for s in range(3):      # the torch-lit stair
            prect(k, *fr, -3.2 + s * 1.9, 0.1, -1.3 + s * 1.9, 1.3 + s * 1.5, 'interior', lin('#4a453d'), 0.08)
        glow(k, *fr, 2.2, 6.3, 0.8, 1.2, 0.12)
        for s in range(4):
            a = BA + drng.uniform(-0.4, 0.4)
            p = pol(R + drng.uniform(0.4, 1.6), a, 0.5)
            k.lump(p, (drng.uniform(1.4, 2.4), drng.uniform(1.2, 1.9), 1.0), drng, base=1.05)
    if not tile:
        mr = random.Random(int(R * 10) + (7 if roof == 'flat' else 0))
        for s in range(7):
            a = SOUTH + mr.uniform(-1.9, 1.9)
            if bite and abs(a - BA) < 0.5:
                continue
            k.obox(pol(R + 0.25, a, 0.45), (0.9, mr.uniform(2.0, 3.6), mr.uniform(0.8, 1.9)), 'moss', mul((1, 1, 1), mr.uniform(0.85, 1.1)),
                   Matrix.Rotation(a, 3, 'Z'), 0.3, mr)
    if roof == 'flat':
        emit_flat_top(k, R, H, rng, N, stage)
    else:
        # a corbelled ring under the eave
        for i in range(N):
            a0, a1 = i / N * TAU, (i + 1) / N * TAU
            c = stone_col(rng, 1.08)
            k.face([pol(R + 0.5, a0, H - 2.2), pol(R + 0.5, a1, H - 2.2), pol(R + 0.5, a1, H - 0.3), pol(R + 0.5, a0, H - 0.3)],
                   'stone', c, pol(1, (a0 + a1) / 2), normals=radial)
            k.face([pol(R - 0.4, a0, H - 2.2), pol(R - 0.4, a1, H - 2.2), pol(R + 0.5, a1, H - 2.2), pol(R + 0.5, a0, H - 2.2)],
                   'stone', mul(MORTAR, 0.9), (0, 0, -1))
        emit_cone(k, R, H, cone_h, 'roof_tile' if tile else 'roof_slate', rng, N, hole=stage >= 2)


# ------------------------------------------------------------------------------------------------ plinth, drum, heaps

def emit_plinth(k, stage, rng, lit=True, roof=True):
    drng = random.Random(900 + stage)
    H = PLINTH_H
    k.box((-19.85, -19.85, 0), (19.85, 19.85, H - 0.15), 'stone', MORTAR, skip='B')
    gone = [(drng.uniform(4, 36), H - 1.5) for _ in range(2 * stage)]

    def skip(cx, cz):
        if abs(abs(cx - 20) - 15) < 1.0 and 8 < cz < 15.5:
            return False
        return any(abs(cx - gx) < 3.4 and abs(cz - gz) < 2.2 for gx, gz in gone)

    for side in 'SEWN':
        fr = face_frame(side, 20, 20)
        if side == 'N':
            prect(k, *fr, 0.15, 0.15, 39.85, H - 0.15, 'stone', mul(stone_col(rng), 0.85), 0)
            continue
        ashlar(k, *fr, 40, H, 6, 20 / 3, rng, 0.98, skip=skip if side == 'S' else None)
        for i in range((4, 8)[stage - 1] // (1 if side == 'S' else 3) if stage else 0):
            x = drng.uniform(3, 37)
            top = H * drng.uniform(0.7, 1.0)
            crack(k, *fr, zigzag(drng, x, top, top - H * drng.uniform(0.3, 0.55), 5, 1.2), w=0.42)
    S = face_frame('S', 20, 20)
    for sx in (5, 35):
        prect(k, *S, sx - 1.0, 8.6, sx + 1.0, 14.8, 'stone', INK, 0.1)
        prect(k, *S, sx - 1.5, 7.8, sx + 1.5, 8.6, 'stone', (1.1, 1.08, 1.02), 0.18)
        if lit and stage == 0:
            prect(k, *S, sx - 0.6, 9.0, sx + 0.6, 14.4, 'window_lit', (1, 1, 1), 0.18)
    if roof:
        for i in range(10):
            x0, x1 = -20 + i * 4, -16 + i * 4
            c = mul((1, 1, 1), rng.uniform(0.9, 1.06))
            k.face([(x0 + 0.12, -19.9, H), (x1 - 0.12, -19.9, H), (x1 - 0.12, 19.9, H), (x0 + 0.12, 19.9, H)], 'roof_lead', c,
                   (0, 0, 1))
    T = (Vector((-20, -20, H)), Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)))
    for gx, gz in gone:     # chunks out of the roof edge
        blob(k, *T, gx, 1.2, 2.6, drng, DARK, proud=0.07, sides=6, squash=0.6)


def emit_wedge(k, i, rng, cut_faces=True, z0=PLINTH_H, h=DRUM_H):
    """Wedge i of the drum: world angles i/16 .. (i+1)/16 of a turn (0 = east, a quarter turn = south)."""
    a0, a1 = i / 16 * TAU, (i + 1) / 16 * TAU
    am = (a0 + a1) / 2
    z1 = z0 + h
    R = DRUM_R
    out = wpol(1, am)
    rad = radial
    k.face([wpol(R - 0.4, a0, z0), wpol(R - 0.4, a1, z0), wpol(R - 0.4, a1, z1), wpol(R - 0.4, a0, z1)], 'stone', MORTAR, out,
           normals=rad)
    ga = 0.15 / R
    rh = h / 3
    for r in range(3):
        cuts = [a0, a1] if r != 1 else [a0, am, a1]
        for b0, b1 in zip(cuts, cuts[1:]):
            c = stone_col(rng, 1.0)
            k.face([wpol(R, b0 + ga, z0 + r * rh + 0.15), wpol(R, b1 - ga, z0 + r * rh + 0.15),
                    wpol(R, b1 - ga, z0 + (r + 1) * rh - 0.15), wpol(R, b0 + ga, z0 + (r + 1) * rh - 0.15)], 'stone',
                   lambda p, c=c: mul(c, ao(p.z - z0, 5, 0.8)), out, normals=rad)
    Ri = R - 1.5
    c = stone_col(rng, 1.08)
    # parapet + a merlon
    k.face([wpol(R, a0, z1 - 0.1), wpol(R, a1, z1 - 0.1), wpol(R, a1, z1 + PARAPET), wpol(R, a0, z1 + PARAPET)], 'stone', c, out,
           normals=rad)
    k.face([wpol(Ri, a0, z1), wpol(Ri, a1, z1), wpol(Ri, a1, z1 + PARAPET), wpol(Ri, a0, z1 + PARAPET)], 'stone', mul(c, 0.84), -out)
    k.face([wpol(Ri, a0, z1 + PARAPET), wpol(Ri, a1, z1 + PARAPET), wpol(R, a1, z1 + PARAPET), wpol(R, a0, z1 + PARAPET)], 'stone',
           mul(c, 1.05), (0, 0, 1))
    b0, b1 = lerp(a0, a1, 0.24), lerp(a0, a1, 0.76)
    m0, m1 = z1 + PARAPET, z1 + PARAPET + MERLON
    cm = stone_col(rng, 1.12)
    k.face([wpol(R, b0, m0), wpol(R, b1, m0), wpol(R, b1, m1), wpol(R, b0, m1)], 'stone', cm, out, normals=rad)
    k.face([wpol(Ri, b0, m0), wpol(Ri, b1, m0), wpol(Ri, b1, m1), wpol(Ri, b0, m1)], 'stone', mul(cm, 0.84), -out)
    k.face([wpol(Ri, b0, m1), wpol(Ri, b1, m1), wpol(R, b1, m1), wpol(R, b0, m1)], 'stone', mul(cm, 1.07), (0, 0, 1))
    for b, sg in ((b0, -1), (b1, 1)):
        t = wpol(1, b + sg * math.pi / 2)
        k.face([wpol(Ri, b, m0), wpol(R, b, m0), wpol(R, b, m1), wpol(Ri, b, m1)], 'stone', mul(cm, 0.92), t)
    # the walk
    cf = stone_col(rng, 1.0)
    k.face([wpol(12.5, a0, z1), wpol(12.5, a1, z1), wpol(Ri, a1, z1), wpol(Ri, a0, z1)], 'stone', cf, (0, 0, 1))
    k.face([Vector((0, 0, z1)), wpol(12.5, a0, z1), wpol(12.5, a1, z1)], 'stone', mul(cf, 0.8), (0, 0, 1))
    if cut_faces:
        for a, sg in ((a0, -1), (a1, 1)):
            t = wpol(1, a + sg * math.pi / 2)       # outward from the wedge
            e = t * 0.02
            k.face([wpol(0, a, z0) + e, wpol(R - 3, a, z0) + e, wpol(R - 3, a, z1) + e, wpol(0, a, z1) + e], 'interior', DARK, t)
            cs = stone_col(rng, 1.1)
            k.face([wpol(R - 3, a, z0) + e, wpol(R, a, z0) + e, wpol(R, a, z1 + PARAPET) + e, wpol(R - 3, a, z1 + PARAPET) + e], 'stone', cs, t)
            k.face([wpol(1, a, z1 - 1.2) + e, wpol(R - 3, a, z1 - 1.2) + e, wpol(R - 3, a, z1) + e, wpol(1, a, z1) + e], 'stone',
                   mul(cs, 0.9), t)
            e2 = t * 0.1
            k.face([wpol(1, a, z0 + 5.2) + e2, wpol(R - 3, a, z0 + 5.2) + e2, wpol(R - 3, a, z0 + 5.8) + e2, wpol(1, a, z0 + 5.8) + e2],
                   'interior', PLANK, t)
            if (i + (sg > 0)) % 3 == 0:
                e3 = t * 0.16
                k.face([wpol(7.2, a, z0 + 7.3) + e3, wpol(8.2, a, z0 + 7.3) + e3, wpol(8.0, a, z0 + 8.9) + e3, wpol(7.4, a, z0 + 8.9) + e3],
                       'torch_glow', (1, 1, 1), t)
            elif (i + (sg > 0)) % 3 == 1:
                k.face([wpol(5.5, a, z0 + 0.2) + e2, wpol(8.5, a, z0 + 0.2) + e2, wpol(8.5, a, z0 + 2.2) + e2, wpol(5.5, a, z0 + 2.2) + e2],
                       'interior', lin('#8a5c34'), t)


def emit_debris(k, i, rng, z0=PLINTH_H):
    """The mound a cut wedge leaves on the plinth roof."""
    a0, a1 = i / 16 * TAU, (i + 1) / 16 * TAU

    def clampsq(p):
        return Vector((clamp(p.x, -18.6, 18.6), clamp(p.y, -18.6, 18.6), p.z))

    for j in range(5):
        r = lerp(11.5, 22, (j + rng.uniform(0.1, 0.9)) / 5)
        p = clampsq(wpol(r, rng.uniform(a0, a1), z0 + 0.8))
        k.lump(p, (rng.uniform(2.2, 3.8), rng.uniform(2.0, 3.0), rng.uniform(1.4, 2.4)), rng, base=rng.choice((0.8, 0.95, 1.05)))
    if i % 3 == 0:
        p = clampsq(wpol(15.5, (a0 + a1) / 2, z0 + 1.9))
        k.obox(p, (7.5, 0.9, 0.9), 'wood', (0.85, 0.85, 0.85),
               Matrix.Rotation(-(a0 + a1) / 2 + rng.uniform(-0.5, 0.5), 3, 'Z') @ Matrix.Rotation(rng.uniform(-0.3, 0.3), 3, 'Y'))


def emit_mound(k, rng, R, h, z0, lumps, timbers=3, squash=1.0):
    """A heap of broken stone: a low grit dome with lumps over it."""
    rings = [(R, 0.0), (R * 0.72, h * 0.5), (R * 0.4, h * 0.85), (0.0, h)]
    N = 12
    wob = [[rng.uniform(0.86, 1.12) for _ in range(N)] for _ in rings]

    def P(ri, i):
        r, z = rings[ri]
        a = i % N / N * TAU
        return Vector((r * wob[ri][i % N] * math.cos(a), r * wob[ri][i % N] * math.sin(a) * squash, z0 + z * (1.0 if ri < 3 else 1)))

    def nrm(p):
        d = Vector((p.x, p.y / squash, 0))
        return Vector((d.x, d.y, R * 1.4)).normalized() if d.length < 1e-3 else (d.normalized() * 0.55 + Vector((0, 0, 0.8))).normalized()

    for ri in range(3):
        for i in range(N):
            c = mul((1, 1, 1), rng.uniform(0.82, 1.08))
            if ri == 2:
                k.face([P(2, i), P(2, i + 1), P(3, 0)], 'grit', c, (0, 0, 1), normals=nrm)
            else:
                k.face([P(ri, i), P(ri, i + 1), P(ri + 1, i + 1), P(ri + 1, i)], 'grit', c, (0, 0, 1), normals=nrm)
    for j in range(lumps):
        a = rng.uniform(0, TAU)
        t = math.sqrt(rng.uniform(0.02, 1.0))
        r = R * 0.95 * t
        z = z0 + h * (1 - t ** 1.5) * 0.9 + 0.5
        s = lerp(1.3, 0.75, t) * R / 17
        k.lump((r * math.cos(a), r * math.sin(a) * squash, z), (rng.uniform(2.6, 4.6) * s, rng.uniform(2.2, 3.6) * s, rng.uniform(1.6, 2.8) * s),
               rng, base=rng.choice((0.8, 0.92, 1.0, 1.08)))
    for j in range(timbers):
        a = rng.uniform(0, TAU)
        r = R * rng.uniform(0.2, 0.55)
        k.obox((r * math.cos(a), r * math.sin(a) * squash, z0 + h * 0.75), (R * 0.6, 1.0, 1.0), 'wood', mul((1, 1, 1), rng.uniform(0.7, 0.95)),
               Matrix.Rotation(rng.uniform(0, TAU), 3, 'Z') @ Matrix.Rotation(rng.uniform(-0.45, 0.45), 3, 'Y'))


def emit_stump_ring(k, rng, z0=BASE_TOP, R=13.0, h=6.0, N=14):
    hs = [h * rng.uniform(0.35, 1.0) for _ in range(N)]
    for i in range(N):
        a0, a1 = i / N * TAU, (i + 1) / N * TAU
        am = (a0 + a1) / 2
        h0, h1 = hs[i], hs[(i + 1) % N]
        hm = max(h0, h1) * rng.uniform(0.6, 1.0)
        c = stone_col(rng, 1.02)
        k.face([pol(R, a0, z0), pol(R, a1, z0), pol(R, a1, z0 + hm), pol(R, a0, z0 + h0)], 'stone', c, pol(1, am), normals=radial)
        k.face([pol(R - 2.2, a0, z0), pol(R - 2.2, a1, z0), pol(R - 2.2, a1, z0 + hm), pol(R - 2.2, a0, z0 + h0)], 'stone',
               mul(c, 0.6), -pol(1, am))
        k.face([pol(R - 2.2, a0, z0 + h0), pol(R - 2.2, a1, z0 + hm), pol(R, a1, z0 + hm), pol(R, a0, z0 + h0)], 'stone',
               mul(c, 1.1), (0, 0, 1))
        k.face([pol(R - 2.2, a1, z0 + hm), pol(R, a1, z0 + hm), pol(R, a1, z0 + h1), pol(R - 2.2, a1, z0 + h1)], 'stone',
               mul(c, 0.9), Vector((-math.sin(a1), math.cos(a1), 0)) * (1 if hm > h1 else -1))
    k.face([pol(R - 2.2, i / N * TAU, z0 + 0.08) for i in range(N)], 'interior', DARK, (0, 0, 1))


# ------------------------------------------------------------------------------------------------ rubble, ruins, heaps

def emit_rubble(k, rng, big=False):
    n = 7 if big else 5
    s = 1.25 if big else 1.0
    for j in range(n):
        a = j / n * TAU + rng.uniform(-0.4, 0.4)
        r = rng.uniform(0.6, 2.3) * s if j else 0.0
        size = (rng.uniform(1.7, 2.7) * s, rng.uniform(1.5, 2.2) * s, rng.uniform(1.1, 1.9) * s)
        z = size[2] * 0.42 + (1.0 * s if j == 0 else 0)
        k.lump((r * math.cos(a) * 1.2, r * math.sin(a) * 0.85, z), size, rng, base=rng.choice((0.78, 0.9, 1.0, 1.08)))


def emit_grit_bed(k, rng, w, h, N=14, zc=0.5, mat='grit'):
    """A ragged, slightly domed patch of grit, (w x h) across."""
    pts = []
    for i in range(N):
        a = i / N * TAU
        # a superellipse so it reads as the square plot it was
        cx, sy = math.cos(a), math.sin(a)
        e = 0.5
        x = math.copysign(abs(cx) ** e, cx) * w / 2
        y = math.copysign(abs(sy) ** e, sy) * h / 2
        f = rng.uniform(0.86, 1.06)
        pts.append(Vector((x * f, y * f, 0.05)))
    ctr = Vector((0, 0, zc))
    for i in range(N):
        c = mul((1, 1, 1), rng.uniform(0.72, 1.0))
        mid0, mid1 = pts[i].lerp(ctr, 0.45), pts[(i + 1) % N].lerp(ctr, 0.45)
        k.face([pts[i], pts[(i + 1) % N], mid1, mid0], mat, lambda p, c=c: mul(c, 0.8 if p.z < 0.1 else 1.0), (0, 0, 1))
        k.face([mid0, mid1, ctr], mat, mul(c, 1.05), (0, 0, 1))


def emit_ruin(k, rng, w, n_stones, stubs=0):
    emit_grit_bed(k, rng, w + 4, w + 4)
    for j in range(n_stones):
        x, y = rng.uniform(-w / 2 - 0.5, w / 2 + 0.5), rng.uniform(-w / 2 - 0.5, w / 2 + 0.5)
        s = rng.uniform(0.9, 1.9) * (1.25 if w > 20 else 1.0)
        k.lump((x, y, 0.3 + s * 0.22), (s * 1.3, s, s * 0.7), rng, base=rng.choice((0.8, 0.95, 1.06)), tilt=0.25)
    for j in range(stubs):      # low stubs of the wall left at the rim
        a = rng.uniform(0, TAU)
        x, y = clamp(math.cos(a) * w, -w / 2, w / 2) * 0.92, clamp(math.sin(a) * w, -w / 2, w / 2) * 0.92
        k.lump((x, y, 0.9), (rng.uniform(3.5, 5.5), rng.uniform(2.2, 3.0), rng.uniform(1.6, 2.4)), rng, base=1.0, tilt=0.12)


def emit_fallen(k, rng, length, roof, r0=8.0):
    """A tower lying where it fell: along +X from r0 to length, 14 wide tapering to 10, never more than ~4 high."""
    L = length - r0
    # the bed
    N = 9
    for i in range(N):
        t0, t1 = i / N, (i + 1) / N
        x0, x1 = r0 - 2 + (L + 4) * t0, r0 - 2 + (L + 4) * t1
        w0, w1 = lerp(8.2, 6.2, t0) * rng.uniform(0.92, 1.1), lerp(8.2, 6.2, t1) * rng.uniform(0.92, 1.1)
        if i == 0:
            w0 *= 0.6
        if i == N - 1:
            w1 *= 0.55
        c = mul((1, 1, 1), rng.uniform(0.74, 1.0))
        for sg in (-1, 1):
            k.face([(x0, 0, 0.5), (x1, 0, 0.5), (x1, sg * w1, 0.05), (x0, sg * w0, 0.05)], 'grit',
                   lambda p, c=c: mul(c, 0.8 if p.z < 0.1 else 1.0), (0, 0, 1))
    # courses of the drum, laid over like dominoes
    rows = int(L / 4.9)
    for r in range(rows):
        t = (r + 0.5) / rows
        x = r0 + L * t
        hw = lerp(6.4, 4.4, t)
        n = 3 if r % 2 else 4
        for j in range(n):
            y = lerp(-hw, hw, (j + 0.5) / n) + rng.uniform(-0.5, 0.5)
            edge = abs(y) / hw
            s = (rng.uniform(2.6, 3.6), rng.uniform(2.4, 3.3), rng.uniform(1.8, 2.6) * lerp(1.25, 0.8, edge))
            rot = Matrix.Rotation(rng.uniform(-0.3, 0.3), 3, 'Z') @ Matrix.Rotation(rng.uniform(0.15, 0.5), 3, 'Y')
            k.obox((x + rng.uniform(-0.8, 0.8), y, 0.5 + s[2] * 0.42), s, 'stone', stone_col(rng, rng.choice((0.82, 0.94, 1.02, 1.1))), rot,
                   0.25, rng)
    # what was on top
    xe = length
    if roof == 'flat':
        for j in range(5):
            y = lerp(-5, 5, j / 4)
            k.lump((xe + rng.uniform(0.5, 4.0), y + rng.uniform(-0.6, 0.6), 0.9), (2.4, 2.6, 1.7), rng, base=1.14, tilt=0.5)
    else:
        mat = 'roof_tile' if roof == 'donjon' else 'roof_slate'
        for j in range(9):
            a = lerp(-1.1, 1.1, j / 8)
            d = rng.uniform(2.5, 9.5)
            p = Vector((xe - 2.5 + math.cos(a) * d, math.sin(a) * d * 0.9, 0.5))
            yaw = a + rng.uniform(-0.5, 0.5)
            R3 = Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(rng.uniform(-0.35, 0.1), 3, 'Y')
            sz = rng.uniform(2.6, 4.2)
            pts = [p + R3 @ Vector(q) for q in ((-sz / 2, -sz * 0.45, 0.0), (sz / 2, -sz * 0.2, 0.0), (sz / 2, sz * 0.2, 0.0), (-sz / 2, sz * 0.45, 0.0))]
            pts = [Vector((q.x, q.y, max(0.25, q.z + 0.5))) for q in pts]
            c = mul((1, 1, 1), rng.uniform(0.8, 1.1))
            k.face(pts, mat, c, (0, 0, 1))
            k.face([q - Vector((0, 0, 0.22)) for q in pts], mat, mul(c, 0.5), (0, 0, -1))
        k.obox((xe + 10.5, rng.uniform(-1, 1), 0.7), (1.4, 1.4, 1.3), 'gold', (1, 1, 1), Matrix.Rotation(0.5, 3, 'Z'), shade=0.15)


# ------------------------------------------------------------------------------------------------ dressing

def emit_drawbridge(k, rng):
    """36 (E-W) x 22 (N-S): planks running north-south, battens, studs, kerb beams, two chains lying on the deck."""
    W, D = 36.0, 22.0
    k.box((-W / 2 + 0.3, -D / 2 + 0.2, -1.6), (W / 2 - 0.3, D / 2 - 0.2, 0.55), 'wood', (0.32, 0.3, 0.3), skip='BT')
    for i in range(9):
        x0, x1 = -W / 2 + i * 4, -W / 2 + (i + 1) * 4
        c = mul((1, 1, 1), rng.uniform(0.84, 1.06) * (1.0 if i < 4.5 else 0.9))
        k.face([(x0 + 0.14, -D / 2, 0.7), (x1 - 0.14, -D / 2, 0.7), (x1 - 0.14, D / 2, 0.7), (x0 + 0.14, D / 2, 0.7)], 'wood', c, (0, 0, 1))
        k.face([(x0 + 0.14, -D / 2, -0.6), (x1 - 0.14, -D / 2, -0.6), (x1 - 0.14, -D / 2, 0.7), (x0 + 0.14, -D / 2, 0.7)], 'wood',
               mul(c, 0.7), (0, -1, 0))
    k.face([(-W / 2, -D / 2, 0.55), (W / 2, -D / 2, 0.55), (W / 2, D / 2, 0.55), (-W / 2, D / 2, 0.55)], 'wood', (0.3, 0.28, 0.28), (0, 0, 1))
    for j in range(4):
        y = -D / 2 + 2.5 + j * 5.67
        k.box((-W / 2 + 1.2, y - 0.6, 0.7), (W / 2 - 1.2, y + 0.6, 1.0), 'wood', (0.62, 0.6, 0.58), skip='B', cols={'T': (0.7, 0.68, 0.66)})
        for sx in (-1, 1):
            k.box((sx * (W / 2 - 3.4) - 0.4, y - 0.4, 1.0), (sx * (W / 2 - 3.4) + 0.4, y + 0.4, 1.25), 'metal', (1.05, 1.05, 1.08), skip='B')
    for sx in (-1, 1):
        x = sx * (W / 2 - 0.7)
        k.box((x - 0.7, -D / 2, 0.0), (x + 0.7, D / 2, 1.7), 'wood', (0.5, 0.48, 0.47), skip='B', cols={'T': (0.62, 0.6, 0.58)})
        xc = sx * (W / 2 - 5.2)
        for j in range(9):
            y = -D / 2 + 1.4 + j * 2.4
            wl = 0.75 if j % 2 else 0.4
            k.box((xc - wl / 2, y - 0.85, 1.0), (xc + wl / 2, y + 0.85, 1.22 + (0.1 if j % 2 else 0)), 'metal', (0.62, 0.62, 0.66), skip='B',
                  cols={'T': (0.8, 0.8, 0.84)})
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.box((sx * 14 - 0.9, sy * 6.5 - 0.9, -6.0), (sx * 14 + 0.9, sy * 6.5 + 0.9, -1.6), 'wood', (0.3, 0.28, 0.28), skip='BT')


def emit_banner(k, rng, R=TOWER_R, top=29.0, w=8.5, h=17.0):
    """A red banner with a gold crown on a tower's south face. Origin: the tower's centre on the ground."""
    y = -(R + 1.1)
    k.box((-w / 2 - 1.0, y - 0.3, top), (w / 2 + 1.0, y + 0.3, top + 0.6), 'wood', (0.7, 0.7, 0.7))
    for sx in (-1, 1):
        k.box((sx * (w / 2 + 0.6) - 0.3, y - 0.3, top), (sx * (w / 2 + 0.6) + 0.3, -(R - 1.0), top + 0.6), 'wood', (0.6, 0.6, 0.6))
    NX, NZ = 4, 5
    tail = 3.6

    def P(i, j):
        x = -w / 2 + i / NX * w
        z = top - j / NZ * h
        if j == NZ:
            z -= tail * abs(i / NX - 0.5) * 2 - tail * 0.5
        bulge = math.sin(i / NX * math.pi) * 0.5 + (j / NZ) * 0.5
        return Vector((x, y - 0.15 - bulge, z))

    def nrm(p):
        return Vector((p.x * 0.06, -1, 0.1))

    for i in range(NX):
        for j in range(NZ):
            lit = 1.08 if i == 0 else 1.0
            c = mul((1, 1, 1), lit * lerp(1.04, 0.9, j / NZ))
            pts = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]
            k.face(pts, 'cloth_red', c, (0, -1, 0), normals=nrm)
            k.face([p + Vector((0, 0.06, 0)) for p in pts], 'cloth_red', mul(c, 0.55), (0, 1, 0))
    # the crown device
    yc = y - 0.15 - 0.5 - 0.3 - 0.12
    cz = top - h * 0.42
    crown = [(-2.1, -1.3), (2.1, -1.3), (2.5, 1.5), (1.25, 0.3), (0, 1.9), (-1.25, 0.3), (-2.5, 1.5)]
    k.face([(-2.1, yc, cz - 1.3), (2.1, yc, cz - 1.3), (2.3, yc, cz + 0.2), (-2.3, yc, cz + 0.2)], 'gold', (1, 1, 1), (0, -1, 0))
    for x in (-1.85, 0, 1.85):
        k.face([(x - 0.75, yc, cz + 0.2), (x + 0.75, yc, cz + 0.2), (x, yc, cz + 1.9)], 'gold', (1, 1, 1), (0, -1, 0))


def emit_ballista(k, rng):
    """Dressing for a tower top; faces +X. About 9 long."""
    k.box((-3.6, -0.6, 1.3), (4.2, 0.6, 2.0), 'wood', (0.9, 0.9, 0.9))
    for sx in (-2.2, 2.2):
        k.box((sx - 0.4, -1.8, 0), (sx + 0.4, 1.8, 0.5), 'wood', (0.7, 0.7, 0.7), skip='B')
        k.box((sx - 0.35, -0.35, 0.5), (sx + 0.35, 0.35, 1.3), 'wood', (0.75, 0.75, 0.75), skip='B')
    for sg in (-1, 1):       # the bow arms, swept back
        k.face([(3.4, sg * 0.5, 1.5), (3.9, sg * 0.5, 1.5), (2.3, sg * 4.6, 1.7), (1.9, sg * 4.6, 1.7)], 'wood', (1.05, 1.0, 0.95), (0, 0, 1))
        k.face([(3.4, sg * 0.5, 2.1), (3.9, sg * 0.5, 2.1), (2.3, sg * 4.6, 2.1), (1.9, sg * 4.6, 2.1)], 'wood', (1.1, 1.05, 1.0), (0, 0, 1))
        k.face([(3.9, sg * 0.5, 1.5), (3.9, sg * 0.5, 2.1), (2.3, sg * 4.6, 2.1), (2.3, sg * 4.6, 1.7)], 'wood', (0.9, 0.86, 0.82), (1, sg * 0.4, 0))
        k.face([(3.4, sg * 0.5, 1.5), (3.4, sg * 0.5, 2.1), (1.9, sg * 4.6, 2.1), (1.9, sg * 4.6, 1.7)], 'wood', (0.7, 0.66, 0.62), (-1, -sg * 0.4, 0))
        k.face([(2.0, sg * 4.5, 1.85), (2.2, sg * 4.5, 1.85), (-2.6, sg * 0.1, 2.15), (-2.8, sg * 0.1, 2.15)], 'metal', (0.5, 0.5, 0.5), (0, 0, 1))
    k.box((-2.6, -0.22, 2.0), (4.6, 0.22, 2.4), 'wood', (0.6, 0.58, 0.55))
    k.face([(4.6, -0.5, 2.2), (4.6, 0.5, 2.2), (6.0, 0, 2.2)], 'metal', (1.1, 1.1, 1.15), (0, 0, 1))
    k.face([(4.6, 0, 1.8), (4.6, 0, 2.6), (6.0, 0, 2.2)], 'metal', (0.9, 0.9, 0.95), (0, -1, 0))
    k.face([(4.6, 0, 1.8), (4.6, 0, 2.6), (6.0, 0, 2.2)], 'metal', (0.9, 0.9, 0.95), (0, 1, 0))


def emit_keep_door(k, rng):
    """A doorway in relief for the keep's south face. Origin on the ground at the face (the face is the plane y = 0)."""
    fr = (Vector((-6, 0, 0)), Vector((1, 0, 0)), Vector((0, 0, 1)), Vector((0, -1, 0)))
    emit_arch_door(k, fr, 6, 8.0, 4.5, 10.0, rng, bars=False, planks=4)
    k.face([(-0.9, -0.4, 5.2), (0.9, -0.4, 5.2), (0.9, -0.4, 6.2), (-0.9, -0.4, 6.2)], 'gold', (0.9, 0.9, 0.9), (0, -1, 0))
    # two long banners either side
    for sx in (-1, 1):
        x = sx * 9.5
        k.box((x - 2.2, -0.75, 17.2), (x + 2.2, -0.25, 17.8), 'wood', (0.7, 0.7, 0.7))
        k.face([(x - 1.8, -0.5, 17.2), (x + 1.8, -0.5, 17.2), (x + 1.8, -0.75, 7.5), (x, -0.7, 9.0), (x - 1.8, -0.75, 7.5)], 'cloth_red',
               (1, 1, 1), (0, -1, 0))
        k.face([(x - 1.0, -0.82, 12.4), (x + 1.0, -0.82, 12.4), (x + 1.2, -0.82, 13.4), (x - 1.2, -0.82, 13.4)], 'gold', (1, 1, 1), (0, -1, 0))
        for dx in (-0.85, 0, 0.85):
            k.face([(x + dx - 0.4, -0.82, 13.4), (x + dx + 0.4, -0.82, 13.4), (x + dx, -0.82, 14.4)], 'gold', (1, 1, 1), (0, -1, 0))


def emit_keep_steps(k, rng):
    """Three shallow steps, 22 wide, 7.5 deep, 1.8 high. Origin on the ground at the keep's south face (y = 0)."""
    for i in range(3):
        hw = 11 - i * 1.0
        d = 7.5 - i * 2.4
        z0, z1 = i * 0.6, (i + 1) * 0.6
        c = stone_col(rng, 1.02 + i * 0.03)
        k.box((-hw, -d, z0), (hw, -0.05, z1), 'stone', mul(c, 0.82), skip='BN', cols={'T': c})
        for j in range(1, 4):
            x = -hw + j * hw / 2
            k.face([(x - 0.1, -d, z1 + 0.02), (x + 0.1, -d, z1 + 0.02), (x + 0.1, -d + 2.4, z1 + 0.02), (x - 0.1, -d + 2.4, z1 + 0.02)], 'stone',
                   MORTAR, (0, 0, 1))


def emit_kerb(k, rng):
    """Moat kerb, 16 long (E-W) x 3 x 1.1: tile it along both banks."""
    for i in range(2):
        x0 = -8 + i * 8
        c = stone_col(rng, 1.05)
        k.box((x0 + 0.12, -1.5, 0), (x0 + 7.88, 1.5, 1.1), 'stone', mul(c, 0.8), skip='B', cols={'T': c})
    k.box((-7.9, -1.4, 0), (7.9, 1.4, 0.95), 'stone', MORTAR, skip='B')


def emit_moatfill(k, rng):
    """One 6 x 6 water cell filled with shoved rubble: top about level with the bank, body under the water line."""
    for j in range(6):
        x, y = rng.uniform(-2.1, 2.1), rng.uniform(-2.1, 2.1)
        s = (rng.uniform(2.4, 3.6), rng.uniform(2.2, 3.2), rng.uniform(2.6, 3.6))
        col = rng.choice((0.8, 0.92, 1.02))
        if j == 5:
            k.obox((x, y, -0.1), (4.6, 0.9, 0.9), 'wood', (0.7, 0.7, 0.7), Matrix.Rotation(rng.uniform(0, 3), 3, 'Z') @ Matrix.Rotation(0.2, 3, 'Y'))
        else:
            k.lump((x, y, -1.0 + rng.uniform(-0.3, 0.3)), s, rng, base=col, tilt=0.3)
    k.box((-3, -3, -4.0), (3, 3, -1.2), 'grit', (0.6, 0.6, 0.6), skip='B')


def emit_sidewall(k, rng):
    """The city wall's top down the west map edge south of the moat: 5 wide (x) x 53 long (y) x 12, merlons on the
    east (inner) side. Rotate half a turn for the east edge."""
    H, L = 12.0, 53.0
    k.box((-2.35, -L / 2 + 0.15, 0), (2.35, L / 2 - 0.15, H - 0.15), 'stone', MORTAR, skip='B')
    ashlar(k, Vector((2.5, -L / 2, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)), Vector((1, 0, 0)), L, H, 3, 6.6, rng, 0.98)
    ashlar(k, Vector((-2.5, -L / 2, 0)), Vector((1, 0, 0)), Vector((0, 0, 1)), Vector((0, -1, 0)), 5, H, 3, 5.0, rng, 0.98)
    ashlar(k, Vector((-2.5, -L / 2, H)), Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)), 5, L, 8, 5.0, rng, 1.03, zfoot=-99)
    prect(k, Vector((-2.5, L / 2, 0)), Vector((0, -1, 0)), Vector((0, 0, 1)), Vector((-1, 0, 0)), 0.15, 0.15, L - 0.15, H - 0.15, 'stone',
          (0.8, 0.8, 0.78), 0)
    c = stone_col(rng, 1.06)
    k.box((1.2, -L / 2, H - 0.05), (2.5, L / 2, H + PARAPET), 'stone', c, skip='B', cols={'T': mul(c, 1.06), 'W': mul(c, 0.86)})
    n = 9
    for i in range(n):
        y = -L / 2 + (i + 0.5) * L / n
        c = stone_col(rng, 1.1)
        k.box((1.2, y - 1.5, H + PARAPET), (2.5, y + 1.5, H + PARAPET + MERLON), 'stone', c, skip='B', cols={'T': mul(c, 1.07), 'W': mul(c, 0.86)})


# ------------------------------------------------------------------------------------------------ the object list

ENTRIES = []        # (object, group, footprint text, note)


def add(k, name, group, foot, note='', coll=None):
    ob = k.obj(name, coll)
    ENTRIES.append((ob, group, foot, note))
    return ob


def seed_of(name):
    h = 2166136261
    for ch in name:
        h = ((h ^ ord(ch)) * 16777619) & 0xFFFFFFFF
    return h


def build(coll=None, only=None):
    del ENTRIES[:]
    st = ('', '__stage1', '__stage2')

    def want(name):
        return only is None or any(name.startswith(p) for p in only)

    def kit(name):
        return Kit(), random.Random(seed_of(name))

    # --- wall and keep blocks
    for kind in ('wall', 'keep'):
        H = WALL_H if kind == 'wall' else KEEP_H
        for v in range(4):
            for s in range(3):
                name = 'castle_%s_%d%s' % (kind, v + 1, st[s])
                if not want(name):
                    continue
                k, rng = kit('castle_%s_%d' % (kind, v + 1))       # the same stones in every stage
                emit_block(k, kind, v, s, rng, random.Random(seed_of(name)))
                add(k, name, 'block', '10 x 10', 'seed %% 4 = %d%s' % (v, ('', ', hp < 67%', ', hp < 34%')[s]), coll)
        for nm, dmg in (('', False), ('__stage2', True)):
            name = 'castle_%s_merlons%s' % (kind, nm)
            if want(name):
                k, rng = kit(name)
                emit_merlons(k, H, rng, damaged=dmg)
                add(k, name, 'block part', '10 x 1.3 strip on the south edge', 'edge mask 1' + (', block at stage 2' if dmg else ''), coll)
        for f in range(ROOMS):
            name = 'castle_%s_broken_%d' % (kind, f + 1)
            if want(name):
                k, rng = kit(name)
                emit_broken(k, kind, f, rng)
                add(k, name, 'block part', '10 wide, on the south face, 1.5 proud', 'edge mask 2, room %d' % (f + 1), coll)
    # --- gate
    for s in range(3):
        name = 'castle_gate' + st[s]
        if want(name):
            k, rng = kit('castle_gate')
            emit_gate(k, s, rng, random.Random(40 + s))
            add(k, name, 'gate', '20 x 20', ('intact', 'hp < 67%', 'hp < 34%')[s], coll)
    # --- towers
    specs = [('flat', TOWER_R, TOWER_H, 'flat', 16, {}, '30 x 30 (dia 29)'),
             ('flat40', TOWER40_R, TOWER40_H, 'flat', 20, {}, '40 x 40 (dia 39)'),
             ('cone', TOWER_R, TOWER_H, 'cone', 16, {}, '30 x 30 (dia 29, eave 32)'),
             ('banner', TOWER_R, TOWER_H, 'flat', 16, {'lit': True}, '30 x 30 (dia 29)'),
             ('donjon', DONJON_R, DONJON_H, 'cone', 16, {'tile': True, 'cone_h': 22.0}, 'dia 28 on the 40 x 40 cell')]
    for vn, R, H, roof, N, kw, foot in specs:
        for s in range(3):
            name = 'castle_tower_%s%s' % (vn, st[s])
            if want(name):
                k, rng = kit('castle_tower_' + vn)
                emit_tower(k, R, H, roof, s, rng, random.Random(seed_of(name)), N=N, **kw)
                add(k, name, 'tower', foot, ('intact', 'hp < 67%', 'hp < 34%')[s], coll)
    for nm, ln, roof in (('flat', 46, 'flat'), ('cone', 46, 'cone'), ('donjon', 58, 'donjon')):
        name = 'castle_fallen_' + nm
        if want(name):
            k, rng = kit(name)
            emit_fallen(k, rng, ln, roof)
            add(k, name, 'heap', 'strip along +X from 6 to %d, 16 wide' % (ln + (11 if roof != 'flat' else 5)), 'after a topple lands', coll)
    if want('castle_banner'):
        k, rng = kit('castle_banner')
        emit_banner(k, rng)
        add(k, 'castle_banner', 'dressing', '8.5 wide, on a 30 px tower', 'towers with p.banner', coll)
    # --- the keep tower's base
    if want('castle_base'):
        k, rng = kit('castle_base_plinth')
        emit_plinth(k, 0, rng)
        add(k, 'castle_base_plinth', 'base part', '40 x 40', 'the plinth under the drum', coll)
        for i in range(16):
            k, rng = kit('castle_base_wedge_%d' % i)
            emit_wedge(k, i, rng)
            add(k, 'castle_base_wedge_%d' % i, 'base part', 'radius 19 slice', 'shown while cuts[%d] > 0' % i, coll)
        for i in range(16):
            k, rng = kit('castle_base_debris_%d' % i)
            emit_debris(k, i, rng)
            add(k, 'castle_base_debris_%d' % i, 'base part', 'on the plinth roof', 'shown once cuts[%d] <= 0' % i, coll)
        k, rng = kit('castle_base_plinth')
        emit_plinth(k, 0, rng)
        for i in range(16):
            emit_wedge(k, i, random.Random(seed_of('castle_base_wedge_%d' % i)), cut_faces=False)
        add(k, 'castle_base', 'base', '40 x 40', 'whole (fallback when cuts are not drawn)', coll)
    for s in range(3):
        name = 'castle_plinth' + st[s]
        if want(name):
            k, rng = kit('castle_base_plinth')
            emit_plinth(k, s, rng)
            emit_mound(k, random.Random(77), 16.5, 7.5, PLINTH_H, 22)
            add(k, name, 'plinth', '40 x 40', ('intact', 'hp < 67%', 'hp < 34%')[s], coll)
    if want('castle_stump'):
        k, rng = kit('castle_stump_ring')
        emit_stump_ring(k, rng)
        add(k, 'castle_stump_ring', 'base part', 'ring radius 13', 'old saves: on top of the base parts', coll)
        k, rng = kit('castle_base_plinth')
        emit_plinth(k, 1, rng)
        for i in range(16):
            emit_wedge(k, i, random.Random(seed_of('castle_base_wedge_%d' % i)), cut_faces=False)
        emit_stump_ring(k, random.Random(seed_of('castle_stump_ring')))
        add(k, 'castle_stump', 'base', 'r 19 (on its 40 x 40 plinth)', 'old saves only', coll)
    # --- rubble, ruins
    for v in range(4):
        for big in (False, True):
            name = 'castle_rubble_%s%d' % ('big_' if big else '', v + 1)
            if want(name):
                k, rng = kit(name)
                emit_rubble(k, rng, big)
                add(k, name, 'rubble', 'r 3' + (' (9 x 7 pile)' if big else ' (7 x 5 pile)'), 'seed %% 4 = %d, %s' % (v, 'seed % 5 = 0' if big else 'else'), coll)
    for v in range(4):
        name = 'castle_ruin_%d' % (v + 1)
        if want(name):
            k, rng = kit(name)
            emit_ruin(k, rng, 10, 7)
            add(k, name, 'ruin', '14 x 14 (a 10 x 10 block)', 'seed %% 4 = %d' % v, coll)
    for v in range(2):
        name = 'castle_ruin_big_%d' % (v + 1)
        if want(name):
            k, rng = kit(name)
            emit_ruin(k, rng, 30, 22, stubs=4)
            add(k, name, 'ruin', '34 x 34 (a 30 x 30 tower; scale 1.29 for 40 x 40)', 'seed %% 2 = %d' % v, coll)
    # --- dressing and ground pieces
    for name, fn, group, foot, note in (
            ('castle_drawbridge', emit_drawbridge, 'ground', '36 x 22', 'centre (162, 387); deck top 0.7'),
            ('castle_kerb', emit_kerb, 'ground', '16 x 3', 'tile along y 375..378 and 396..399'),
            ('castle_sidewall', emit_sidewall, 'ground', '5 x 53', 'x 0..5, y 399..452; half a turn for x 315..320'),
            ('castle_ballista', emit_ballista, 'dressing', '9 x 9', 'optional, on tower tops; faces +X'),
            ('castle_keep_door', emit_keep_door, 'dressing', '23 wide relief', 'optional, at (160, 184) on the keep face'),
            ('castle_keep_steps', emit_keep_steps, 'dressing', '22 x 7.5', 'optional, at (160, 184); the king stands here')):
        if want(name):
            k, rng = kit(name)
            fn(k, rng)
            add(k, name, group, foot, note, coll)
    for v in range(3):
        name = 'castle_moatfill_%d' % (v + 1)
        if want(name):
            k, rng = kit(name)
            emit_moatfill(k, rng)
            add(k, name, 'ground', '6 x 6 water cell', 'g.water value 2 outside the drawbridge', coll)
    return [e[0] for e in ENTRIES]


# ------------------------------------------------------------------------------------------------ report + README

BUDGET = {'block': 200, 'block part': 220, 'gate': 1500, 'tower': 1500, 'heap': 450, 'dressing': 300, 'base part': 400,
          'base': 1500, 'plinth': 900, 'rubble': 90, 'ruin': 400, 'ground': 400}


README_HEAD = r'''# Level 7, THE CASTLE: assets (`env_castle.glb`)

Built by `blender/env_castle.py` (this file is written by the script: edit the text there, not here). Previews:
`blender/env_castle_stage.py`. Survey: `docs/survey/level-castle.md`.

```
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_castle.py                  # build + this README
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_castle_stage.py -- sheet <png> castle_tower_ 6
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_castle_stage.py -- stage <png> 272 [damaged]
```

`sheet` lays out every object whose name starts with one of the comma-separated prefixes, with a 6.5-tall hero dummy,
at the game's 52 degree camera. `stage` builds the whole castle the way `castle.js` does (it re-implements `edges()`)
and looks at it through the game camera with the 2D window's top at the given `cam.y`; `damaged` knocks out walls,
keep blocks, two towers and six drum wedges. **`stage()` in that script is the reference for how the parts go
together**; the rules below say the same thing in words.

There are **no critters and no other files** for this level: the castle introduces no critter kind (`city_folk`
and `rat` are the city's), the king and the Bone King are another agent's, and the yard's buildings, fountain,
tents, stalls and lamps are the city set (`env_city.glb`). Trees and bushes for the backdrop: `env.glb`.

## Conventions

- 1 unit = 1 world px. World x = Blender +X = three +X; world y (south) = Blender -Y = three +Z; up = three +Y.
  Every object's origin is **the centre of its footprint on the ground** (so place it at the prop's `x, y`), also
  for parts that float: the merlon strips, the drum wedges, the banner and the stump ring are authored *in place*
  relative to that origin and need no height offset. The exceptions are in the tables (`castle_tower_donjon`,
  `castle_ballista`, `castle_keep_door`, `castle_keep_steps`).
- A rotation about Blender Z is the same angle as three's `rotation.y`. A part "authored on the south side" goes to
  side N, E, S, W with `rotation.y = PI, PI/2, 0, -PI/2`. Something authored along +X goes to world angle `a`
  (`atan2(dy, dx)`, y south) with `rotation.y = -a`.
- **The masonry is loose quads on purpose.** Every wall is a dark mortar core 0.15 inside the footprint with one
  flat quad per stone floating on it; the gaps are the mortar lines and a missing quad is a knocked-out stone. Cracks,
  slits, doors and holes are more quads up to 0.5 in front of that. So: do **not** weld, do not recompute normals
  (round towers and roofs carry custom smooth normals), do not give these objects an inverted-hull outline (every
  stone would get one), and keep back-face culling on (all faces are wound outward; the previews cull too).
  The camera's near plane of 5 gives plenty of depth precision for the 0.07..0.15 steps.
- Colour = material base colour x `COLOR_0`. Materials by role:
  `stone` #bdb39b (all masonry; mortar, cracks, slits are dark vertex colours on it), `roof_lead` #6f8798 (keep and
  plinth roofs), `roof_slate` #5d7690 (corner tower cones), `roof_tile` #bb5a3c (the keep tower's cone), `wood`
  #8a5c36, `metal` #8d949c (portcullis, chains, studs), `gold` #ffd75a (finials, crowns), `cloth_red` #a82a20
  (banners), `moss` #7a9a45, `grit` #8a7c62 (ruin beds, heaps), `interior` #ffffff (rooms seen through breaches:
  the colour is entirely in the vertex colours, do not tint it), and two emissive ones that should stay unlit and
  may flicker: `window_lit` #f2c25a and `torch_glow` #ff9a3a.
- Hit flash, the 1 px hit shake, burn darkening (`castle_gate` only) and dither-fade are the engine's, per instance.
- Nothing here needs `rubble`/`burnt`/`down` models: castle blocks go `up -> gone` and leave a ruin (below); the gate
  burns by tint and is then gone (treat `state !== 'up'` as no model, keep the flames while `burning`).

## Heights (anchored to the rules' shot origins)

| thing | height | rules |
|---|---|---|
| wall walk / merlon tops | 14 / 17.2 | wall shots leave from z = 17 at `y + 5` |
| keep roof / merlon tops | 22 / 25.2 | |
| gate walk / merlon tops | 14 / 17.2 | |
| 30 px tower walk / merlon tops | 34 / 37.2 | tower shots leave from z = 37 at `y + 15` (the south rim) |
| 30 px cone tower: eave / tip of finial | 34 / 56.6 | same 37, just over the eave |
| 40 px tower walk / merlon tops | 39 / 42.2 | z = 42 at `y + 20` |
| plinth roof | 22 (level with the keep roof) | 2D `PLINTH = 12` |
| drum top / its merlon tops | 34 / 37.2 | 2D `BASE_LIFT = 26` -> **3D 34** |
| keep tower (donjon): own body 24, cone tip 49 | stands at 34, so lit loops at 42, tip at 83 | z = 42 at `y + 20` |

The keep tower's model has its origin at **its own foot**: draw it at height **34** (`BASE_TOP`) while `g.cs.base`
is up and at 0 if the base is gone (old saves). A topple with `t.lift` (the donjon's 26) pivots at 34 in 3D.

## Rules kind -> state / variant -> object

`st` = `hp / maxhp < 0.34 ? '__stage2' : hp / maxhp < 0.67 ? '__stage1' : ''` (castle.js stages 2 / 1 / 0).

| rules kind | which | object |
|---|---|---|
| `castle_wall` | `state 'up'`, variant `v = p.seed % 4` (0 mossy foot, 2 arrow slit, 1 and 3 plain) | `castle_wall_<v+1>` + `st` |
| | each side with edge 1 | + `castle_wall_merlons` (`castle_wall_merlons__stage2` when the block is at stage 2), rotated to that side |
| | each side with edge 2 | + `castle_wall_broken_<f+1>`, `f = ((gc*3 + gr*5) % 8) % 4`, rotated to that side |
| | gone | nothing; `castle_ruin_<seed % 4 + 1>` at the `g.ruins` entry |
| `castle_keep` | as the wall, `v = p.seed % 4` (1 has a lit window) | `castle_keep_<v+1>` + `st`, `castle_keep_merlons[__stage2]`, `castle_keep_broken_<f+1>` |
| `castle_gate` | up (edge mask is fixed, battlements N and S are baked in) | `castle_gate` + `st` |
| | burning | same model, darkened by the engine + flames |
| | `down` / gone | nothing (flames if still `burning`); `castle_ruin_big_*` scaled 0.71 if a ruin entry exists |
| `castle_tower` | `roof 'cone'`, 30 px (the four corners) | `castle_tower_cone` + `st` |
| | `roof 'flat'`, 30 px | `castle_tower_flat` + `st` |
| | `roof 'flat'`, 40 px (north) | `castle_tower_flat40` + `st` |
| | `banner: true` (the two gate towers; lit loop) | `castle_tower_banner` + `st`, + `castle_banner` at the same place |
| | `donjon: true` | `castle_tower_donjon` + `st` at height 34 (see above) |
| | toppling (`cs.topples`, `!t.hit`) | the same model (use `__stage2`), rotated about its foot toward `t.ang` |
| | fallen (`t.hit`) | `castle_fallen_flat` / `castle_fallen_cone` / `castle_fallen_donjon` at `t.x, t.y`, `rotation.y = -t.ang`; + `castle_ruin_big_<seed % 2 + 1>` at the ruin entry (scale 1.29 for the 40 px ones) |
| `castle_base` | up | `castle_base_plinth` + for k in 0..15: `castle_base_wedge_<k>` while `cuts[k] > 0` (or `cuts` undefined), else `castle_base_debris_<k>` |
| | up, simple / fallback | `castle_base` (plinth + whole drum in one mesh) |
| `castle_plinth` | up | `castle_plinth` + `st` (plinth with the drum's stone heaped on it) |
| | gone | `castle_ruin_big_*` scaled 1.29 |
| `castle_stump` (old saves) | up | `castle_stump`, or the `castle_base` parts by `p.cuts` + `castle_stump_ring` |
| `castle_rubble` | `down` (lying, shoved), `carried` | `castle_rubble_big_<seed % 4 + 1>` if `seed % 5 === 0`, else `castle_rubble_<seed % 4 + 1>` (give each a yaw from the seed) |
| | gone | nothing (splash is the engine's) |

### Blocks and the edge mask

A block is a core plus up to four side parts. The core never turns (its south face carries the slit, the moss, the
window and the breach hole; its north face is a plain quad because the camera never sees it). `castle.js edges(g, p)`
is not exported; rebuild it from `g.cs.cell` (see `edges()` in `env_castle_stage.py`). Per side, order N, E, S, W:

| edge | meaning | what to add on that side |
|---|---|---|
| 0 | joined to a standing block (or the gate, or the drum's base next to a keep block) | nothing: the cores tile flush, the 0.3 seam between two cores reads as one more mortar line |
| 1 | outer edge, or a standing outer tower | the merlon strip |
| 2 | the neighbour that stood there has fallen | the broken-side part: the wall in section, a dark torch-lit room, torn stones and a small spill (it reaches 2.5 px into the fallen neighbour's cell, under 1.5 high) |

So a straight run is core + 1 strip, an outside corner is core + 2 strips at right angles (they overlap in the
corner square with identical colours, no flicker), a wall end is core + strips + a broken side, and a lone block
gets all four. The strip has a low parapet and two merlons 5 apart, so strips tile along a run with even gaps.
The north side's broken part can be skipped (never visible). 220 blocks give about 220 cores + 300 side parts:
instance them per object name and re-key a block when its stage or any neighbour's state changes.

### The keep tower's base (`castle_base`)

`castle_base_wedge_<k>` is wedge k of the drum, already in its place: it spans world angles `k/16 .. (k+1)/16` of a
turn about the prop centre, `atan2(dy, dx)` with y south (wedge 0 is just south of east, wedge 4 is the first one
west of south). No rotation needed. Each wedge has its outer stones, parapet and one merlon, its slice of the walk
and its two radial cut faces (stone rim, dark room, a floor line, here and there a torch). When wedge k is cut show
`castle_base_debris_<k>` instead (stone lumps on the plinth roof, every third with a timber). The donjon keeps
standing at 34 on whatever is left, as in 2D. When all 16 are gone the rules swap the prop for `castle_plinth`.

## Composed at runtime (not models, or models to be placed by the level module)

- **Ground**: flagstone yard x 40..280, y 64..344 (also under every block: it shows when they fall), cobbled road
  x 140..183, y 396..452, grass elsewhere with a dirt track by the road (survey section 7). Not modelled.
- **Moat** (`g.water` value 1, y 378..396, full width): engine water. A cell with value 2 inside x 144..180 is the
  **drawbridge, not rubble**: place `castle_drawbridge` once at (162, 387) (deck top 0.7, sides hang to -1.6, four
  piles to -6 for a sunken water surface; it is low so the boss walks over it). A value-2 cell anywhere else gets
  `castle_moatfill_<1..3>` at the cell centre (6 x 6, top about +1, body down to -4), yaw by a hash of the cell.
- **Kerbs**: `castle_kerb` (16 x 3 x 1.1) tiled every 16 along both banks at y 376.5 and 397.5, skipping x 144..180.
- **City wall tops** by the road: `castle_sidewall` at (2.5, 425.5) and, turned half a turn, at (317.5, 425.5).
- **Ruins**: `castle_ruin_<1..4>` is 14 x 14 for a 10 x 10 block (`w + 4`); `castle_ruin_big_<1..2>` is 34 x 34 for a
  30 px tower. Scale by `(w + 4) / 14` or `(w + 4) / 34` (x and z separately for the yard's buildings if the city's
  own ruins are not used there). All are under 2.5 high: walked over.
- **Fallen towers**: origin at the tower's foot, lying along +X from 6 to `len` (+ roof shards and the finial
  beyond), 16 wide, under 4.5 high. They overlap whatever they fell on, like the 2D sprite.
- **Banners**: `castle_banner` is authored against a 30 px tower (origin = the tower's centre on the ground), so it
  goes at the tower's `x, y` and can be rotated with the tower during a topple. It is a 4 x 5 grid for a sway shader
  (pin z > 29).
- **Dressing with no state in `g`** (optional, all three used in the stage preview): `castle_ballista` (origin under
  its stand, faces +X) on flat tower tops at height 34 / 39, aimed at the boss, hidden when the tower is gone;
  `castle_keep_door` and `castle_keep_steps` at (160, 184), the keep's south face, where the king stands: hide the
  door when keep block (11, 11) or (12, 11) is not up; the steps are 1.8 high and can stay.
- **Backdrop**: not modelled. Beyond the map: grass and `env.glb` trees to the north, the side walls' line and
  city roofs to the south.
- **Occlusion**: the keep is 120 wide and 22 high and the keep tower reaches 83; the south wall is 17 and the gate
  towers 37. Dither-fade whatever stands between the camera and the boss.

## Budgets

Blocks 82..179 tris (budget 200), block parts 28..160, gate 464..534, towers 568..1038 (budget 1500), whole base
742 (stump 930), plinth 588..720, fallen towers 332..432, rubble 50 / 70, ruins 112 / 302. One file, about 2.0 MB
(every stone is its own quad with float vertex colours).

## Known gaps

- Eight 2D room features are four here (table + candle, bed, barrels + banner, hearth); the keep's broken side
  shows two floors of them.
- The gate has no burnt / wreck model (the rules never show one).
- No archers on the walls, no winch on the drawbridge; the ballista does not animate (rotate and nudge it in code).
- The yard's seven buildings' ruins: use the city's models or stretch `castle_ruin_big_*`.
'''


def bounds(ob):
    vs = ob.data.vertices
    xs, ys, zs = [v.co.x for v in vs], [v.co.y for v in vs], [v.co.z for v in vs]
    return min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)


def report():
    rows = []
    for ob, group, foot, note in ENTRIES:
        b = bounds(ob)
        t = C.tri_count(ob)
        over = ' OVER BUDGET' if t > BUDGET.get(group, 9999) else ''
        print('ASSET %-28s tris=%5d  x %.1f..%.1f  y %.1f..%.1f  z %.1f..%.1f  mats=%s%s' % (
            ob.name, t, b[0], b[1], b[2], b[3], b[4], b[5], ','.join(m.name for m in ob.data.materials), over))
        rows.append((ob.name, group, foot, b, t, [m.name for m in ob.data.materials], note))
    return rows


def write_readme(rows, size):
    head = README_HEAD
    total = sum(r[4] for r in rows)
    lines = [head.rstrip('\n'), '', '## Every object in `env_castle.glb`', '',
             'Generated by `blender/env_castle.py` (%d objects, %d triangles in all, file %.0f kB). Sizes are the mesh '
             'bounds in world px: x east, y **south** (Blender -Y), z up.' % (len(rows), total, size / 1024), '',
             '| object | what | footprint | bounds x | bounds y (south +) | height z | tris | materials | when |',
             '|---|---|---|---|---|---|---|---|---|']
    for name, group, foot, b, t, mats, note in rows:
        lines.append('| `%s` | %s | %s | %.1f..%.1f | %.1f..%.1f | %.1f..%.1f | %d | %s | %s |' % (
            name, group, foot, b[0], b[1], -b[3], -b[2], b[4], b[5], t, ' '.join(mats), note))
    with open(os.path.join(C.ASSETS, 'README-castle.md'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(lines) + '\n')


def main():
    C.reset_scene()
    objs = build()
    out = os.path.join(C.ASSETS, 'env_castle.glb')
    C.export_glb(out, objs)
    rows = report()
    size = os.path.getsize(out)
    print('WROTE %s  %d objects  %d tris  %.0f kB' % (out, len(objs), sum(r[4] for r in rows), size / 1024))
    write_readme(rows, size)


if __name__ == '__main__':
    main()
