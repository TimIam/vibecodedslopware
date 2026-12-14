# The Endgame is 3D, real look: the castle's building kit (Level 7, assets-real/env_castle.glb).
#
# Imported by env_castle.py and its env_castle_*.py modules. Nothing here knows about a particular object:
#   K          a mesh under construction: loose polygons with a material, a colour per corner, optional normals
#   M(name)    the castle's materials by role (docs/SPEC-REAL.md: the NAME picks the surface in the engine)
#   Wall       dressed-stone masonry on any surface s, z -> point: courses in bond, each stone a bevelled block
#              proud of its joints, with stones knocked out (sockets), breaches, opened joints (cracks), openings
#   lump, heap chunky broken stone
#   moss       cushions at a wall's foot
#
# 1 unit = 1 world px, +Z up, world south = Blender -Y (as blender/env_castle.py, whose numbers these parts keep).

import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector, Matrix, geometry, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common_real as CR  # noqa: E402

TAU = math.pi * 2
SOUTH = -math.pi / 2


def lerp(a, b, t):
    return a + (b - a) * t


def clamp(v, a=0.0, b=1.0):
    return a if v < a else b if v > b else v


def smoothstep(e0, e1, x):
    if e0 == e1:
        return 0.0 if x < e0 else 1.0
    t = clamp((x - e0) / (e1 - e0))
    return t * t * (3 - 2 * t)


def mul(c, f):
    return (c[0] * f, c[1] * f, c[2] * f)


def mulc(a, b):
    return (a[0] * b[0], a[1] * b[1], a[2] * b[2])


def mix(a, b, t):
    return (lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t))


def lin(h):
    return CR.lin(h)[:3]


def wrap(a):
    return (a + math.pi) % TAU - math.pi


def pol(r, a, z=0.0):
    return Vector((r * math.cos(a), r * math.sin(a), z))


def wpol(r, a, z=0.0):
    """World angle (atan2(dy, dx), y south) -> Blender point."""
    return Vector((r * math.cos(a), -r * math.sin(a), z))


def radial(p):
    v = Vector((p.x, p.y, 0))
    return v.normalized() if v.length > 1e-6 else Vector((0, 0, 1))


def seed_of(name):
    h = 2166136261
    for ch in name:
        h = ((h ^ ord(ch)) * 16777619) & 0xFFFFFFFF
    return h


def vnoise(x, y=0.0, z=0.0):
    """Smooth noise, 0..1."""
    return noise.noise(Vector((x, y, z))) * 0.5 + 0.5


# ------------------------------------------------------------------------------------------------ materials

MATDEF = {
    'stone': '#c9bda5',          # dressed limestone: all masonry (joints, damp and soot are vertex colours)
    'roof_lead': '#84898d',      # keep and plinth roofs: weathered lead sheet
    'roof_slate': '#5c636e',     # corner towers' cones
    'roof_tile': '#ad5e40',      # the keep tower's cone
    'wood': '#806a52',           # oak: doors, the drawbridge, joists, the ballista
    'metal': '#63676d',          # wrought iron: portcullis, straps, studs, chains
    'gold': '#d8b04e',           # finials, crowns
    'cloth_red': '#9a2a21',      # banners
    'moss': '#6b8a3c',
    'grit': '#93866e',           # ruin beds, heaps
    'interior': '#ffffff',       # rooms seen through breaches: the colour is all in the vertex colours
    'hole': '#26201c',           # the dark of loops, reveals and doorways (matte)
}
EMIT = {
    'window_lit': ('#ecc27a', '#ffc860', 1.6),
    'torch_glow': ('#ff9a3a', '#ff9a2a', 2.2),
}


def M(name):
    m = bpy.data.materials.get(name)
    if m is not None:
        return m
    if name in EMIT:
        c, e, s = EMIT[name]
        return CR.mat(name, c, emit=e, emit_strength=s)
    return CR.mat(name, MATDEF[name])


MORTAR = 0.5                    # a joint's root, as a share of its stone's colour
CORE = (0.46, 0.44, 0.42)       # the rubble heart of a wall, seen where it is torn open
INK = (0.2, 0.19, 0.19)
WHITE = (1.0, 1.0, 1.0)
# rooms (linear, straight into `interior`): what a torch a few steps away leaves on stone and oak
ROOM_DARK = lin('#463527')
ROOM_LIT = lin('#cf8e4e')
ROOM_FLOOR = lin('#7a583a')
PLANK = lin('#6a4c30')
LINEN = lin('#b8ae96')
BLANKET = lin('#7a211a')
GOLDP = lin('#b58a2c')


def stone_col(rng, base=1.0):
    """A stone's own tint: mostly its lightness, now and then a warm or a cool one. Never above 1."""
    l = base * rng.uniform(0.8, 0.98)
    w = rng.uniform(-0.035, 0.05)
    r = rng.random()
    if r < 0.1:                  # a rosy stone
        c = (l * 1.03, l * 0.94, l * 0.86)
    elif r < 0.18:               # a grey one from another bed
        c = (l * 0.93, l * 0.95, l * 0.97)
    else:
        c = (l * (1 + w), l, l * (1 - w * 1.3))
    return (min(1.0, c[0]), min(1.0, c[1]), min(1.0, c[2]))


# ------------------------------------------------------------------------------------------------ the mesh builder

class K:
    """Collects loose polygons: a material, a colour per corner (linear, clamped to 0..1), optional normals."""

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
            if isinstance(col, list):
                col = col[::-1]
        try:
            f = self.bm.faces.new([self.bm.verts.new(p) for p in pts])
        except ValueError:
            return None
        f.material_index = self.mi(mat)
        for i, l in enumerate(f.loops):
            c = col(pts[i]) if callable(col) else col[i] if isinstance(col, list) else col
            l[self.cl] = (clamp(c[0]), clamp(c[1]), clamp(c[2]), 1.0)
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

    def obox(self, c, size, mat, col, rot=None, jit=0.0, rng=None, bottom=False, shade=0.25, taper=0.0):
        """A box about c, optionally turned, with jittered corners and a narrower top. Sides are shaded by how far
        they face down (the light is the engine's; this is only the dirt)."""
        c = Vector(c)
        h = Vector(size) / 2
        P = {}
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    t = 1 - taper if sz > 0 else 1
                    p = Vector((sx * h.x * t, sy * h.y * t, sz * h.z))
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
                kk = 1 - shade * (1 - clamp(n.z * 0.5 + 0.5))
                self.face(ring, mat, col if callable(col) else mul(col, kk), out)

    def bar(self, a, b, w, mat, col, up=(0, 0, 1), h=None, caps=True):
        """A square timber or iron bar from a to b, w wide (h high)."""
        a, b = Vector(a), Vector(b)
        d = (b - a)
        L = d.length
        if L < 1e-6:
            return
        x = d / L
        y = Vector(up).cross(x)
        if y.length < 1e-4:
            y = Vector((1, 0, 0)).cross(x)
        y.normalize()
        z = x.cross(y)
        rot = Matrix((x, y, z)).transposed()
        self.obox((a + b) / 2, (L, w, h or w), mat, col, rot, bottom=True, shade=0.3)

    def tube(self, a, b, r0, r1, mat, col, segs=8, cap=True, col1=None):
        """A round post from a to b (radius r0 at a, r1 at b), smooth round its side."""
        a, b = Vector(a), Vector(b)
        ax = (b - a).normalized()
        u = ax.orthogonal().normalized()
        v = ax.cross(u)
        col1 = col1 or col
        for i in range(segs):
            t0, t1 = i / segs * TAU, (i + 1) / segs * TAU
            d0, d1 = u * math.cos(t0) + v * math.sin(t0), u * math.cos(t1) + v * math.sin(t1)
            self.face([a + d0 * r0, a + d1 * r0, b + d1 * r1, b + d0 * r1], mat, [col, col, col1, col1], (d0 + d1),
                      normals=[d0, d1, d1, d0])
        if cap:
            self.face([b + (u * math.cos(i / segs * TAU) + v * math.sin(i / segs * TAU)) * r1 for i in range(segs)], mat, col1, ax)

    def merge(self, other, mat=None, free=True, keep=None):
        """Copies other's faces into this mesh, transformed by the 4x4 mat. keep(face centre) -> bool to filter."""
        R = mat.to_3x3() if mat is not None else None
        for f, ns in zip(other.bm.faces, other.cn):
            pts = [l.vert.co.copy() for l in f.loops]
            if keep is not None and not keep(sum(pts, Vector()) / len(pts)):
                continue
            if mat is not None:
                pts = [mat @ p for p in pts]
            cols = [tuple(l[other.cl])[:3] for l in f.loops]
            nf = self.bm.faces.new([self.bm.verts.new(p) for p in pts])
            nf.material_index = self.mi(other.mats[f.material_index])
            nf.smooth = f.smooth
            for l, c in zip(nf.loops, cols):
                l[self.cl] = (c[0], c[1], c[2], 1.0)
            self.cn.append(([R @ x for x in ns] if R is not None else list(ns)) if ns is not None else None)
        if free:
            other.bm.free()

    def tris(self):
        return sum(len(f.verts) - 2 for f in self.bm.faces)

    def obj(self, name):
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(M(m))
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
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


def rotz(a, off=(0, 0, 0)):
    return Matrix.Translation(Vector(off)) @ Matrix.Rotation(a, 4, 'Z')


# ------------------------------------------------------------------------------------------------ frames

FACES = {   # side -> (corner factor x, y), u, n for a footprint of half-size (hx, hy)
    'S': ((-1, -1), (1, 0, 0), (0, -1, 0)),
    'E': ((1, -1), (0, 1, 0), (1, 0, 0)),
    'N': ((1, 1), (-1, 0, 0), (0, 1, 0)),
    'W': ((-1, 1), (0, -1, 0), (-1, 0, 0)),
}
SIDE_ROT = {'S': 0.0, 'E': math.pi / 2, 'N': math.pi, 'W': -math.pi / 2}


def plane(o, u, v, n):
    """s, z, d -> point on the plane through o (s along u, z along v, d out along n)."""
    o, u, v, n = Vector(o), Vector(u), Vector(v), Vector(n)

    def P(s, z, d=0.0):
        return o + u * s + v * z + n * d
    P.n = n
    P.u = u
    return P


def side(sd, hx, hy, z0=0.0):
    (fx, fy), u, n = FACES[sd]
    return plane((fx * hx, fy * hy, z0), u, (0, 0, 1), n)


def drum(R, a0=0.0, sign=1.0, batter=None):
    """s (arc length from angle a0), z, d -> point on a cylinder of radius R (batter(z) is added to it)."""
    def P(s, z, d=0.0):
        r = R + d + (batter(z) if batter else 0.0)
        return pol(r, a0 + sign * s / R, z)
    P.n = None
    return P


# ------------------------------------------------------------------------------------------------ stones

def stone(k, P, s0, s1, z0, z1, d, col, shade=None, bevel=0.14, cuts='', nfn=None, mat='stone', root=MORTAR, rng=None,
          skew=0.0):
    """One dressed stone. Its cell is s0..s1 x z0..z1 at depth 0; its face is that, inset by the bevel and proud by
    d; four bevel faces run back to the cell's edge, dark at the root: neighbours' bevels meet there in a joint.
    cuts: sides ('L', 'R', 'T', 'B') where the stone is cut flush (no bevel)."""
    bl = 0.0 if 'L' in cuts else min(bevel, (s1 - s0) * 0.3)
    br = 0.0 if 'R' in cuts else min(bevel, (s1 - s0) * 0.3)
    bb = 0.0 if 'B' in cuts else min(bevel, (z1 - z0) * 0.3)
    bt = 0.0 if 'T' in cuts else min(bevel, (z1 - z0) * 0.3)
    dj = [(rng.uniform(-skew, skew) if (rng and skew) else 0.0) for _ in range(4)]
    cs = [(s0 + bl, z0 + bb), (s1 - br, z0 + bb), (s1 - br, z1 - bt), (s0 + bl, z1 - bt)]
    front = [P(s, z, d + dj[i]) for i, (s, z) in enumerate(cs)]
    cell = [(s0, z0), (s1, z0), (s1, z1), (s0, z1)]
    back = [P(s, z, 0.0) for s, z in cell]
    out = (P(s0, z0, 1.0) + P(s1, z1, 1.0)) - (P(s0, z0, 0.0) + P(s1, z1, 0.0))
    sh = shade or (lambda s, z: WHITE)
    fc = [mulc(col, sh(s, z)) for s, z in cs]
    rc = [mul(mulc(col, sh(s, z)), root) for s, z in cell]
    # normals: one a corner, shared by the face and the bevels that meet there (a stone is eight vertices, softly
    # pillowed), except where a side is cut flush
    bs = (bb, br, bt, bl)
    fn = [(nfn(p) if nfn else out).normalized() for p in front]
    bn = []
    for i in range(4):
        j = (i + 1) % 4
        if bs[i] > 0:
            n = geometry.normal([back[i], back[j], front[j], front[i]])
            bn.append(-n if n.dot(out) < 0 else n)
        else:
            bn.append(None)
    cn_f, cn_b = [], []
    for i in range(4):
        adj = [x for x in (bn[i], bn[(i + 3) % 4]) if x is not None]
        cn_f.append((fn[i] * 2.2 + sum(adj, Vector())).normalized())
        cn_b.append(sum(adj, Vector()).normalized() if adj else fn[i])
    k.face(front, mat, fc, out, normals=cn_f)
    for i in range(4):
        j = (i + 1) % 4
        if bs[i] > 0:
            k.face([back[i], back[j], front[j], front[i]], mat, [rc[i], rc[j], fc[j], fc[i]], out, normals=[cn_b[i], cn_b[j], cn_f[j], cn_f[i]])
        elif d > 0.02:
            # (cut flush: the end grain, hidden where the next block carries the stone on)
            ctr = (front[0] + front[2]) / 2
            e = (front[i] + front[j]) / 2 - ctr
            k.face([back[i], back[j], front[j], front[i]], mat, [fc[i], fc[j], fc[j], fc[i]], e)


def split(rng, a, b, lo, hi):
    """Cuts a..b into stones lo..hi long."""
    L = b - a
    if L <= 0:
        return []
    n = max(1, int(round(L / ((lo + hi) / 2))))
    while n > 1 and L / n < lo * 0.8:
        n -= 1
    ws = [rng.uniform(0.72, 1.28) for _ in range(n)]
    t = sum(ws)
    xs = [a]
    for w in ws:
        xs.append(xs[-1] + w / t * L)
    xs[-1] = b
    return list(zip(xs, xs[1:]))


def half_table(key, rows, lens=(2.3, 3.6)):
    """The stones that straddle a block's edge on odd courses: one table per kind of wall, so that two blocks side by
    side each draw their half of the same stone."""
    rng = random.Random(seed_of('half:' + key))
    return [dict(w=rng.uniform(lens[0], lens[1] * 0.9), col=stone_col(rng), d=rng.uniform(0.1, 0.2)) if r % 2 else None
            for r in range(rows)]


class Cell:
    __slots__ = ('s0', 's1', 'cuts', 'col', 'd', 'gone', 'gcol', 'gmat', 'gl', 'gr')

    def __init__(self, s0, s1, col, d, cuts=''):
        self.s0, self.s1, self.col, self.d, self.cuts = s0, s1, col, d, cuts
        self.gone = 0.0         # > 0: the stone is out, its socket this deep
        self.gcol = None
        self.gmat = 'stone'
        self.gl = self.gr = 0.0  # opened joints (cracks)


class Wall:
    """Masonry on a surface P(s, z, d): rows courses from z0 to z0 + H, s from 0 to W."""

    def __init__(self, P, W, H, rows, rng, z0=0.0, half=None, lens=(2.3, 3.6), nfn=None, base=1.0, depth=(0.1, 0.22),
                 bevel=0.14, mat='stone', root=MORTAR, skew=0.02, cut_top=False, cut_bottom=False, zs=None):
        self.P, self.W, self.H, self.n, self.rng, self.z0 = P, W, H, rows, rng, z0
        self.nfn, self.bevel, self.mat, self.root, self.skew = nfn, bevel, mat, root, skew
        self.zs = zs or [z0 + H * r / rows for r in range(rows + 1)]
        self.cut_top, self.cut_bottom = cut_top, cut_bottom
        self.rows = []
        self.extra = []          # (pts as (s, z, d), mat, col)
        prev = []
        for r in range(rows):
            row = []
            a, b = 0.0, W
            h = half[r] if half else None
            if h:
                hw = h['w'] / 2
                row.append(Cell(0.0, hw, h['col'], h['d'], 'L'))
                a, b = hw, W - hw
            cuts = split(rng, a, b, *lens)
            # keep the upright joints off the ones in the course below
            xs = [c[0] for c in cuts] + [b]
            for i in range(1, len(xs) - 1):
                for _ in range(4):
                    near = [p for p in prev if abs(p - xs[i]) < 0.45]
                    if not near:
                        break
                    xs[i] += 0.55 if xs[i] >= near[0] else -0.55
                xs[i] = clamp(xs[i], xs[i - 1] + 0.9, xs[i + 1] - 0.9) if xs[i + 1] - xs[i - 1] > 1.8 else xs[i]
            for x0, x1 in zip(xs, xs[1:]):
                row.append(Cell(x0, x1, stone_col(rng, base), rng.uniform(*depth)))
            if h:
                row.append(Cell(W - hw, W, h['col'], h['d'], 'R'))
            prev = [c.s0 for c in row[1:]]
            self.rows.append(row)

    # ---- queries
    def zr(self, r):
        return self.zs[r], self.zs[r + 1]

    def depth_at(self, r, s):
        if r < 0 or r >= self.n:
            return None
        for c in self.rows[r]:
            if c.s0 - 1e-6 <= s <= c.s1 + 1e-6:
                return c.gone
        return None             # (an opening: something else lines it)

    # ---- edits
    def clear(self, s0, s1, r0, r1):
        """Takes the stones out of s0..s1 in courses r0..r1-1 (for a loop, a window, a doorway)."""
        for r in range(max(0, r0), min(self.n, r1)):
            row = []
            for c in self.rows[r]:
                if c.s1 <= s0 + 1e-6 or c.s0 >= s1 - 1e-6:
                    row.append(c)
                    continue
                if c.s0 < s0 - 0.5:
                    row.append(Cell(c.s0, s0, c.col, c.d, c.cuts.replace('R', '')))
                elif c.s0 < s0 - 1e-6 and row:
                    row[-1].s1 = s0
                if c.s1 > s1 + 0.5:
                    row.append(Cell(s1, c.s1, c.col, c.d, c.cuts.replace('L', '')))
                elif c.s1 > s1 + 1e-6:
                    row.append(Cell(s1, c.s1, c.col, c.d, c.cuts.replace('L', '')))
            self.rows[r] = row

    def knock(self, pred, depth=0.4, col=None, mat='stone', keep_half=True):
        """Knocks out the stones for which pred(s mid, z mid, cell) holds."""
        n = 0
        for r, row in enumerate(self.rows):
            z0, z1 = self.zr(r)
            for c in row:
                if keep_half and c.cuts and c.gone <= 0 and depth < 1.0:
                    continue
                if pred((c.s0 + c.s1) / 2, (z0 + z1) / 2, c) and depth > c.gone:
                    c.gone, c.gcol, c.gmat = depth, col, mat
                    n += 1
        return n

    def crack(self, s, r_top, r_bot, rng, gap=0.13, wob=1.1):
        """A crack down through the courses r_top..r_bot: it follows the joints where it can, and splits a stone where
        it cannot."""
        last = None
        for r in range(min(self.n - 1, r_top), max(-1, r_bot - 1), -1):
            row = self.rows[r]
            z0, z1 = self.zr(r)
            best = None
            for i in range(1, len(row)):
                if abs(row[i].s0 - row[i - 1].s1) < 1e-6 and abs(row[i].s0 - s) < wob and (best is None or abs(row[i].s0 - s) < abs(row[best].s0 - s)):
                    best = i
            if best is None:
                for i, c in enumerate(row):
                    if c.s0 + 0.5 < s < c.s1 - 0.5 and c.gone <= 0 and not c.cuts:
                        a = Cell(c.s0, s, c.col, c.d + 0.03, c.cuts)
                        b = Cell(s, c.s1, mul(c.col, 0.94), max(0.04, c.d - 0.04), c.cuts)
                        row[i:i + 1] = [a, b]
                        best = i + 1
                        break
            if best is None:
                last = None
                s += rng.uniform(-0.5, 0.5)
                continue
            x = row[best].s0
            row[best].gl = max(row[best].gl, gap)
            row[best - 1].gr = max(row[best - 1].gr, gap)
            self.extra.append(([(x - gap, z0, -0.25), (x + gap, z0, -0.25), (x + gap, z1, -0.25), (x - gap, z1, -0.25)], 'hole', WHITE))
            if last is not None and abs(last - x) > 0.05:
                a, b = min(last, x), max(last, x)
                self.extra.append(([(a - gap, z1 - 0.09, 0.035), (b + gap, z1 - 0.09, 0.035), (b + gap, z1 + 0.09, 0.035), (a - gap, z1 + 0.09, 0.035)],
                                   'hole', WHITE))
            last = x
            s = x + rng.uniform(-0.35, 0.35)

    # ---- geometry
    def emit(self, k, shade=None, tint=None):
        P = self.P
        sh = shade or (lambda s, z: WHITE)

        def out_at(s, z):
            return P(s, z, 1.0) - P(s, z, 0.0)

        for r, row in enumerate(self.rows):
            z0, z1 = self.zr(r)
            vc = ('B' if (r == 0 and self.cut_bottom) else '') + ('T' if (r == self.n - 1 and self.cut_top) else '')
            for i, c in enumerate(row):
                if c.gone <= 0:
                    col = tint((c.s0 + c.s1) / 2, (z0 + z1) / 2, c.col) if tint else c.col
                    stone(k, P, c.s0 + c.gl, c.s1 - c.gr, z0, z1, c.d, col, sh, self.bevel, c.cuts + vc, self.nfn, self.mat,
                          self.root, self.rng, self.skew)
                    continue
                # a socket: its floor, and a reveal wherever what is next to it is less deep
                D = c.gone
                fcol = c.gcol if c.gcol is not None else mul(CORE, self.rng.uniform(0.75, 1.0))
                o = out_at((c.s0 + c.s1) / 2, (z0 + z1) / 2)
                jit = [self.rng.uniform(-0.08, 0.08) if c.gmat == 'stone' else 0.0 for _ in range(4)]
                k.face([P(c.s0, z0, -D + jit[0]), P(c.s1, z0, -D + jit[1]), P(c.s1, z1, -D + jit[2]), P(c.s0, z1, -D + jit[3])], c.gmat,
                       [mul(fcol, 0.8), mul(fcol, 0.8), fcol, fcol] if c.gmat == 'stone' else fcol, o)
                rv = mul(CORE, 0.62)
                for sgn, s_edge, nb in ((-1, c.s0, row[i - 1] if i > 0 else None), (1, c.s1, row[i + 1] if i + 1 < len(row) else None)):
                    if nb is not None and abs((nb.s1 if sgn < 0 else nb.s0) - s_edge) > 1e-4:
                        nb = None                       # (an opening next door)
                    nd = nb.gone if nb is not None else 0.0
                    if D > nd + 1e-6:
                        t = P(s_edge - sgn * 0.01, (z0 + z1) / 2, 0) - P(s_edge, (z0 + z1) / 2, 0)
                        k.face([P(s_edge, z0, -D), P(s_edge, z0, -nd), P(s_edge, z1, -nd), P(s_edge, z1, -D)], 'stone',
                               [mul(rv, 0.7), rv, rv, mul(rv, 0.7)], t)
                for dr, zz in ((-1, z0), (1, z1)):
                    rr = r + dr
                    spans = []
                    if 0 <= rr < self.n:
                        for nb in self.rows[rr]:
                            a, b = max(c.s0, nb.s0), min(c.s1, nb.s1)
                            if b - a > 1e-4:
                                spans.append((a, b, nb.gone))
                    else:
                        spans.append((c.s0, c.s1, 0.0))
                    for a, b, nd in spans:
                        if D > nd + 1e-6:
                            t = Vector((0, 0, -dr))
                            cc = mul(rv, 1.1 if dr < 0 else 0.6)
                            k.face([P(a, zz, -D), P(b, zz, -D), P(b, zz, -nd), P(a, zz, -nd)], 'stone', cc, t)
        for pts, mat, col in self.extra:
            s, z, d = pts[0]
            k.face([P(*p) for p in pts], mat, col, out_at(s, z))
        self.extra = []


def weather(H, z0=0.0, foot=5.0, lo=0.74, seed=0.0, streak=0.1, green=0.12, top=0.03):
    """A wall's dirt as a function of s, z: damp and a green cast at the foot, rain streaks from the top, broad
    uneven patches. Returns an rgb multiplier (never above 1)."""
    def f(s, z):
        zz = z - z0
        k = lerp(lo, 1.0, smoothstep(0.0, foot, zz))
        k *= 0.94 + 0.06 * vnoise(s * 0.21 + seed, zz * 0.27, seed * 1.7)
        st = smoothstep(0.55, 0.8, vnoise(s * 1.1 + seed * 3.1, zz * 0.07, 4.0)) * smoothstep(H - 6.0, H - 0.5, zz)
        k *= 1.0 - streak * st
        k *= 1.0 - top * (1.0 - smoothstep(H - 2.0, H, zz))
        g = smoothstep(2.4, 0.0, zz) * green / 0.12
        return (k * (1 - 0.10 * g), k * (1 - 0.01 * g), k * (1 - 0.17 * g))
    return f


def plain_ashlar(k, P, W, H, rows, rng, lens=(2.6, 4.2), base=1.0, shade=None, z0=0.0, nfn=None, inset=0.05, mat='stone'):
    """The cheap masonry for faces the camera does not get near: one flat quad a stone, joints as dark gaps over a
    backing."""
    sh = shade or (lambda s, z: WHITE)
    out = P(W / 2, z0 + H / 2, 1.0) - P(W / 2, z0 + H / 2, 0.0)
    k.face([P(0, z0, -0.03), P(W, z0, -0.03), P(W, z0 + H, -0.03), P(0, z0 + H, -0.03)], mat, mul(WHITE, MORTAR * 0.9), out, normals=nfn)
    rh = H / rows
    for r in range(rows):
        za, zb = z0 + r * rh + inset, z0 + (r + 1) * rh - inset
        for a, b in split(rng, 0, W, *lens):
            c = stone_col(rng, base)
            pts = [(a + inset, za), (b - inset, za), (b - inset, zb), (a + inset, zb)]
            k.face([P(s, z, 0.02) for s, z in pts], mat, [mulc(c, sh(s, z)) for s, z in pts], out, normals=nfn)


# ------------------------------------------------------------------------------------------------ broken stone

def lump(k, c, size, rng, mat='stone', base=1.0, tilt=0.35, col=None, yaw=None, chip=0.6):
    """A chunk of broken ashlar: a box with its corners knocked about and one or two struck off, flat faces. The
    underside is left out."""
    c = Vector(c)
    h = Vector(size) / 2
    rot = (Matrix.Rotation(rng.uniform(0, TAU) if yaw is None else yaw, 3, 'Z') @ Matrix.Rotation(rng.uniform(-tilt, tilt), 3, 'X')
           @ Matrix.Rotation(rng.uniform(-tilt, tilt), 3, 'Y'))
    pts = []
    chipped = rng.random() < chip
    which = (rng.choice((-1, 1)), rng.choice((-1, 1)), 1)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                p = Vector((sx * h.x * rng.uniform(0.74, 1.0), sy * h.y * rng.uniform(0.74, 1.0), sz * h.z * (rng.uniform(0.7, 1.0) if sz > 0 else 1.0)))
                if chipped and (sx, sy, sz) == which:
                    f = rng.uniform(0.35, 0.6)
                    pts += [Vector((p.x * f, p.y, p.z)), Vector((p.x, p.y * f, p.z)), Vector((p.x, p.y, p.z * f))]
                else:
                    pts.append(p)
    tmp = bmesh.new()
    for p in pts:
        tmp.verts.new(p)
    res = bmesh.ops.convex_hull(tmp, input=list(tmp.verts), use_existing_faces=False)
    col = col or stone_col(rng, base)
    for f in tmp.faces:
        n = f.normal
        if n.z < -0.75:
            continue
        ring = [c + rot @ v.co for v in f.verts]
        wn = rot @ n
        kk = 0.7 + 0.3 * clamp(wn.z * 0.6 + 0.55)
        k.face(ring, mat, mul(col, kk), wn)
    tmp.free()


def moss(k, at, r, h, rng, segs=6, squash=(1.0, 1.0), mat='moss'):
    """A cushion of moss: a low dome."""
    at = Vector(at)
    a0 = rng.uniform(0, TAU)
    c = mul(WHITE, rng.uniform(0.7, 1.0))
    rim = []
    midr = []
    for i in range(segs):
        a = a0 + i / segs * TAU
        w = rng.uniform(0.82, 1.15)
        rim.append(at + Vector((math.cos(a) * r * w * squash[0], math.sin(a) * r * w * squash[1], 0.0)))
        midr.append(at + Vector((math.cos(a) * r * 0.55 * squash[0], math.sin(a) * r * 0.55 * squash[1], h * 0.8)))
    top = at + Vector((0, 0, h))

    def nrm(p):
        d = p - at
        return Vector((d.x / max(r * squash[0], 1e-3), d.y / max(r * squash[1], 1e-3), 0.35 + d.z / max(h, 1e-3))).normalized()
    for i in range(segs):
        j = (i + 1) % segs
        k.face([rim[i], rim[j], midr[j], midr[i]], mat, [mul(c, 0.7), mul(c, 0.7), c, c], (0, 0, 1), normals=nrm)
        k.face([midr[i], midr[j], top], mat, c, (0, 0, 1), normals=nrm)


def grit_bed(k, rng, w, h, N=14, zc=0.5, mat='grit', square=0.5, base=1.0):
    """A ragged, slightly domed patch of crushed stone and dust, w x h across."""
    pts = []
    for i in range(N):
        a = i / N * TAU
        cx, sy = math.cos(a), math.sin(a)
        x = math.copysign(abs(cx) ** square, cx) * w / 2
        y = math.copysign(abs(sy) ** square, sy) * h / 2
        f = rng.uniform(0.84, 1.06)
        pts.append(Vector((x * f, y * f, 0.04)))
    ctr = Vector((0, 0, zc))

    def nrm(p):
        return Vector((p.x / w * 1.2, p.y / h * 1.2, 1.0))
    for i in range(N):
        c = mul(WHITE, base * rng.uniform(0.72, 0.98))
        j = (i + 1) % N
        mid0, mid1 = pts[i].lerp(ctr, 0.5), pts[j].lerp(ctr, 0.5)
        mid0.z = mid1.z = zc * 0.85
        k.face([pts[i], pts[j], mid1, mid0], mat, [mul(c, 0.72), mul(c, 0.72), c, c], (0, 0, 1), normals=nrm)
        k.face([mid0, mid1, ctr], mat, c, (0, 0, 1), normals=nrm)


def heap(k, rng, n, spread, size=(1.2, 2.2), z=0.0, base=None, squash=1.0, mat='stone'):
    """n lumps strewn over an ellipse (spread = half sizes x, y), bigger ones towards the middle."""
    for j in range(n):
        a = rng.uniform(0, TAU)
        t = math.sqrt(rng.uniform(0.0, 1.0))
        s = lerp(size[1], size[0], t) * rng.uniform(0.8, 1.15)
        p = (math.cos(a) * spread[0] * t, math.sin(a) * spread[1] * t, z + s * 0.26)
        lump(k, p, (s * 1.25, s, s * 0.72 * squash), rng, mat, base=(base or rng.choice((0.82, 0.9, 0.96))), tilt=0.3)


def flame(k, at, w, h, mat='torch_glow'):
    """A little flame: a four-sided spindle."""
    at = Vector(at)
    tip = at + Vector((0, 0, h))
    r = w / 2
    ring = [at + Vector((r, 0, h * 0.3)), at + Vector((0, r, h * 0.3)), at + Vector((-r, 0, h * 0.3)), at + Vector((0, -r, h * 0.3))]
    for i in range(4):
        j = (i + 1) % 4
        o = (ring[i] + ring[j]) / 2 - at
        k.face([ring[i], ring[j], tip], mat, WHITE, o)
        k.face([at, ring[j], ring[i]], mat, WHITE, o)
