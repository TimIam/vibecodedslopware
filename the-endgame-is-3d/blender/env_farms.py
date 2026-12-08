# Level 3, THE FARMS: static scenery and prop-state models (env_farms.glb) for The Endgame is 3D.
#
#   "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup \
#       --python the-endgame-is-3d/blender/env_farms.py
#
# Everything is procedural and seeded, so a rebuild gives the same meshes. 1 m = 1 world px, +Z up, world south = -Y
# (a building's front faces -Y), origin at the centre of the rules' footprint on the ground. Object names follow the
# asset contract in docs/SPEC-FULL.md: <kind>[_<variant>][__<state>]. See assets/README-farms.md.
# env_farms_stage.py imports build_all() from here for the preview renders.

import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C  # noqa: E402
from common import lerp, clamp, smoothstep, hex_rgb  # noqa: E402

TAU = math.pi * 2

# role -> base colour. A little lighter and warmer than the 2D palettes (sunlit storybook look); COLOR_0 does the rest.
ROLES = {
    'wood': '#b07a4a',          # planks, posts, rails (2D PLANK)
    'wood_dark': '#6e4930',     # frames, braces, beams
    'roof': '#a39088',          # barn shingles (2D SHINGLE)
    'thatch': '#d2b468',        # barn and hut thatch (2D THATCH / HUT_THATCH)
    'plaster': '#cdae82',       # the hut's mud wall (2D MUD)
    'stone': '#c2b79c',         # footings, door steps
    'hole': '#1c140e',          # dark doorways, windows, the inside of a wreck
    'hay': '#eed67e',           # haystacks, loose straw (2D HAY)
    'wheat': '#f0cf5e',         # wheat (2D WHEAT)
    'cabbage': '#86b85a',       # cabbages (2D CABB)
    'moss': '#7a9a45',
    'metal_dark': '#4a4a52',    # weathervane
    'cloth_main': '#b8553a',    # scarecrow coat, windmill sails trim
    'cloth_trim': '#e8dcc0',    # windmill sail cloth, scarecrow sack head
}


def mats(*roles):
    return [C.mat(r, ROLES[r], 1.0 if r != 'metal_dark' else 0.6) for r in roles]


def tint3(t):
    if isinstance(t, (int, float)):
        return (t, t, t)
    return t


def mul3(a, b):
    a, b = tint3(a), tint3(b)
    return (a[0] * b[0], a[1] * b[1], a[2] * b[2])


class B:
    """A bmesh with a corner colour layer. Every helper takes a role (material) and a tint (float, rgb, or a list of
    per-vertex tints); finish() multiplies the tints by a soft top-light / ground-AO grade and makes the object."""

    def __init__(self, *roles):
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new('Color')
        self.roles = list(roles)

    def mi(self, role):
        return self.roles.index(role)

    def face(self, pts, role, tint=1.0, smooth=False, want=None):
        vs = [p if isinstance(p, bmesh.types.BMVert) else self.bm.verts.new(p) for p in pts]
        try:
            f = self.bm.faces.new(vs)
        except ValueError:
            return None
        f.material_index = self.mi(role)
        f.smooth = smooth
        if want is not None:
            f.normal_update()
            if f.normal.dot(Vector(want)) < 0:
                f.normal_flip()
        self.tint(f, tint, vs)
        return f

    def tint(self, f, tint, vs=None):
        if isinstance(tint, list):
            by = {v: t for v, t in zip(vs, tint)}
            for l in f.loops:
                t = tint3(by[l.vert])
                l[self.col] = (t[0], t[1], t[2], 1.0)
        else:
            t = tint3(tint)
            for l in f.loops:
                l[self.col] = (t[0], t[1], t[2], 1.0)

    def box(self, c, half, role, tint=1.0, M=None, skip='', taper=(1, 1), top_off=(0, 0), top_dz=None):
        """Oriented box: centre c, half sizes, optional rotation matrix M (3x3 or 4x4), faces in `skip` ('-z+x…')
        left out, the top scaled by taper and shifted by top_off, top corner heights nudged by top_dz[4]."""
        c = Vector(c)
        R = M.to_3x3() if M is not None else Matrix.Identity(3)
        vs = []
        for i in range(8):
            sx = 1 if i & 1 else -1
            sy = 1 if i & 2 else -1
            sz = 1 if i & 4 else -1
            p = Vector((sx * half[0], sy * half[1], sz * half[2]))
            if sz > 0:
                p.x = p.x * taper[0] + top_off[0]
                p.y = p.y * taper[1] + top_off[1]
                if top_dz:
                    p.z += top_dz[i & 3]
            vs.append(self.bm.verts.new(c + R @ p))
        faces = {'+x': (1, 3, 7, 5), '-x': (0, 4, 6, 2), '+y': (2, 6, 7, 3), '-y': (0, 1, 5, 4), '+z': (4, 5, 7, 6),
                 '-z': (0, 2, 3, 1)}
        for k, idx in faces.items():
            if k in skip:
                continue
            t = tint
            if isinstance(tint, dict):
                t = tint.get(k, tint.get('*', 1.0))
            f = self.bm.faces.new([vs[i] for i in idx])
            f.material_index = self.mi(role)
            self.tint(f, t)
        return vs

    def beam(self, p0, p1, w, h, role, tint=1.0, up=(0, 0, 1), skip='', taper=(1, 1)):
        """A box along p0 -> p1, w wide (sideways) and h thick (along `up`-ish)."""
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        L = d.length
        x = d.normalized()
        u = Vector(up)
        y = u.cross(x)
        if y.length < 1e-4:
            y = Vector((0, 1, 0)).cross(x)
        y.normalize()
        z = x.cross(y)
        M = Matrix((x, y, z)).transposed()
        return self.box((p0 + p1) / 2, (L / 2, w / 2, h / 2), role, tint, M=M, skip=skip, taper=taper)

    def lathe(self, prof, segs, role, tint=1.0, smooth=True, center=(0, 0, 0), rfn=None, zfn=None, cap_top=False,
              cap_bot=False, phase=0.0, squash=(1, 1), off=None):
        """Rings round the Z axis. prof = [(r, z), …] bottom to top; r == 0 makes a tip. rfn(i, j, a) scales the
        radius, zfn(i, j, a) adds height, off(i) -> (dx, dy) shifts a ring; tint may be fn(i, j) per band face."""
        cx, cy, cz = center
        rings = []
        for i, (r, z) in enumerate(prof):
            ox, oy = off(i) if off else (0, 0)
            if r <= 1e-6:
                rings.append([self.bm.verts.new((cx + ox, cy + oy, cz + z))])
                continue
            ring = []
            for j in range(segs):
                a = phase + j / segs * TAU
                rr = r * (rfn(i, j, a) if rfn else 1.0)
                zz = z + (zfn(i, j, a) if zfn else 0.0)
                ring.append(self.bm.verts.new((cx + ox + math.cos(a) * rr * squash[0], cy + oy + math.sin(a) * rr * squash[1], cz + zz)))
            rings.append(ring)
        m = self.mi(role)
        for i in range(len(rings) - 1):
            a, b = rings[i], rings[i + 1]
            for j in range(segs):
                j1 = (j + 1) % segs
                if len(a) == 1 and len(b) == 1:
                    continue
                if len(b) == 1:
                    vs = [a[j], a[j1], b[0]]
                elif len(a) == 1:
                    vs = [a[0], b[j1], b[j]]
                else:
                    vs = [a[j], a[j1], b[j1], b[j]]
                f = self.bm.faces.new(vs)
                f.material_index = m
                f.smooth = smooth
                self.tint(f, tint(i, j) if callable(tint) else tint)
        if cap_top and len(rings[-1]) > 1:
            f = self.bm.faces.new(rings[-1])
            f.material_index = m
            self.tint(f, tint(len(rings) - 1, 0) if callable(tint) else tint)
        if cap_bot and len(rings[0]) > 1:
            f = self.bm.faces.new(list(reversed(rings[0])))
            f.material_index = m
            self.tint(f, tint(0, 0) if callable(tint) else tint)
        return rings

    def spike(self, base, tip, r, role, tint_base, tint_tip, sides=3, phase=0.0):
        """A thin pyramid from a small polygon at base to a point (a stalk, a splinter end)."""
        base, tip = Vector(base), Vector(tip)
        d = (tip - base).normalized()
        u = d.orthogonal().normalized()
        w = d.cross(u)
        ring = [self.bm.verts.new(base + (u * math.cos(phase + k / sides * TAU) + w * math.sin(phase + k / sides * TAU)) * r) for k in range(sides)]
        t = self.bm.verts.new(tip)
        for k in range(sides):
            vs = [ring[k], ring[(k + 1) % sides], t]
            self.face(vs, role, [tint_base, tint_base, tint_tip])

    def gem(self, c, d, length, r, role, tint_a, tint_b, sides=3, phase=0.0, fat=0.4):
        """An elongated bipyramid (a wheat ear, a bud): centre c, axis d."""
        c, d = Vector(c), Vector(d).normalized()
        u = d.orthogonal().normalized()
        w = d.cross(u)
        a = self.bm.verts.new(c - d * length * fat)
        b = self.bm.verts.new(c + d * length * (1 - fat))
        ring = [self.bm.verts.new(c + (u * math.cos(phase + k / sides * TAU) + w * math.sin(phase + k / sides * TAU)) * r) for k in range(sides)]
        for k in range(sides):
            k1 = (k + 1) % sides
            self.face([a, ring[k1], ring[k]], role, [tint_a, tint_a, tint_a])
            self.face([ring[k], ring[k1], b], role, [tint_a, tint_a, tint_b])

    def finish(self, name, grade=None, coll=None):
        bm = self.bm
        bm.normal_update()
        if grade:
            for f in bm.faces:
                role = self.roles[f.material_index]
                for l in f.loops:
                    n = l.vert.normal if f.smooth else f.normal
                    g = grade(l.vert.co, n, role)
                    c = l[self.col]
                    l[self.col] = (c[0] * g[0], c[1] * g[1], c[2] * g[2], 1.0)
        ob = C.mesh_obj(name, bm, mats(*self.roles), coll)
        ca = ob.data.color_attributes
        ca.active_color = ca['Color']
        ca.render_color_index = ca.find('Color')
        # drop material slots nothing uses, so the GLB has no empty primitives
        used = sorted({p.material_index for p in ob.data.polygons})
        if len(used) < len(ob.data.materials):
            remap = {old: new for new, old in enumerate(used)}
            keep = [ob.data.materials[i] for i in used]
            idx = [remap[p.material_index] for p in ob.data.polygons]
            ob.data.materials.clear()
            for m in keep:
                ob.data.materials.append(m)
            for p, i in zip(ob.data.polygons, idx):
                p.material_index = i
        return ob


def grade(h, ao=0.26, lo=0.82, hi=1.04):
    """Soft painted light: brighter on faces that look up, darker and a touch cooler near the ground."""
    def fn(co, n, role):
        up = clamp(n.z * 0.5 + 0.5)
        l = lerp(lo, hi, up ** 0.8)
        k = smoothstep(0.0, max(h * 0.35, 0.5), co.z)
        l *= lerp(1 - ao, 1.0, k)
        return (l, l * 0.99, l * lerp(1.0, 0.95, k))
    return fn


def flat_grade(co, n, role):
    return (1, 1, 1)


def rz(a):
    return Matrix.Rotation(a, 3, 'Z')


# ================================================================================================ crops

W_BASE = (0.62, 0.74, 0.42)     # green-gold at the foot of a stalk
W_MID = (0.95, 0.96, 0.85)
W_EAR = (1.1, 1.06, 0.82)
W_TIP = (1.22, 1.2, 1.0)


def wheat_stalk(b, rnd, base, lean, h, wide=0.66, ear_r=0.56, ear_l=1.9):
    """One fat stalk: a tapered blade (2 tris, facing south and up, toward the camera) and a plump ear."""
    base = Vector(base)
    top = base + Vector((lean[0], lean[1], h))
    s = Vector((1, 0, 0))
    b.face([base - s * wide / 2, base + s * wide / 2, top + s * wide * 0.3, top - s * wide * 0.3], 'wheat',
           [W_BASE, W_BASE, W_MID, W_MID], want=(0, -0.6, 0.8))
    d = (Vector((lean[0], lean[1], 0)) * 0.5 + Vector((rnd.uniform(-0.15, 0.15), rnd.uniform(-0.15, 0.15), 1))).normalized()
    b.gem(top + d * 0.1, d, ear_l * rnd.uniform(0.9, 1.1), ear_r, 'wheat', W_EAR, W_TIP, phase=rnd.uniform(0, TAU), fat=0.32)


def wheat(name, seed):
    """A tuft of wheat: 7 leaning stalks with fat pale ears, wider along the row (x) so a sown row reads as a band of
    gold. Rules footprint r 2 (drawn 7 x 4), about 5 tall. Stalk blades are single quads facing south-up: draw the
    crops double-sided and without an outline hull. Sway it in the vertex shader by (y / height)^2."""
    rnd = random.Random(seed)
    b = B('wheat')
    n = 7
    for k in range(n):
        x0 = lerp(-2.9, 2.9, k / (n - 1)) + rnd.uniform(-0.3, 0.3)
        y0 = (1.0 if k % 2 else -1.0) + rnd.uniform(-0.4, 0.4)
        h = rnd.uniform(2.7, 3.4) + (0.25 if k % 2 else 0)
        lean = (x0 * 0.16 + rnd.uniform(-0.3, 0.3) + 0.15, rnd.uniform(-0.35, 0.35))
        wheat_stalk(b, rnd, (x0, y0, 0), lean, h)
    return b.finish(name, flat_grade)


def wheat_down(name, seed):
    """Trampled wheat: stalks pressed flat, pointing along +X (rotate the instance to the prop's fallA), ears at the
    far end."""
    rnd = random.Random(seed + 77)
    b = B('wheat')
    n = 4
    for k in range(n):
        y0 = lerp(-1.1, 1.1, k / (n - 1)) + rnd.uniform(-0.15, 0.15)
        a = (k / (n - 1) - 0.5) * 0.7 + rnd.uniform(-0.15, 0.15)
        d = Vector((math.cos(a), math.sin(a), 0))
        s = Vector((-d.y, d.x, 0))
        p0 = Vector((rnd.uniform(-1.6, -1.0), y0 * 0.55, 0.1))
        L = rnd.uniform(2.8, 3.5)
        p1 = p0 + d * L + Vector((0, 0, 0.12))
        b.face([p0 - s * 0.3, p0 + s * 0.3, p1 + s * 0.2, p1 - s * 0.2], 'wheat',
               [W_BASE, W_BASE, W_MID, W_MID], want=(0, 0, 1))
        e0 = p1 - d * 0.1 + Vector((0, 0, 0.06))
        e1 = e0 + d * 1.7
        em = e0 + d * 0.6
        b.face([e0, em - s * 0.5, e1, em + s * 0.5], 'wheat', [W_EAR, W_EAR, W_TIP, W_EAR], want=(0, 0, 1))
    return b.finish(name, flat_grade)


CB_HEART = (1.16, 1.14, 0.86)
CB_MID = (0.98, 1.0, 0.94)
CB_OUT = (0.72, 0.86, 0.76)
CB_DARK = (0.56, 0.72, 0.62)


def cabbage(name, seed):
    """A fat cabbage: a pale heart in a ring of darker outer leaves. Footprint r 2, 2.5 tall."""
    rnd = random.Random(seed)
    b = B('cabbage')
    ph = rnd.uniform(0, TAU)
    s = rnd.uniform(0.92, 1.06)
    prof = [(1.5 * s, 0.25), (1.72 * s, 1.15), (1.05 * s, 2.05), (0, 2.42 * s)]
    tints = [CB_OUT, CB_MID, CB_HEART]

    def tf(i, j):
        return mul3(tints[min(i, 2)], 1.0 + (((j * 7 + seed) % 3) - 1) * 0.05)
    b.lathe(prof, 6, 'cabbage', tf, smooth=True, phase=ph, rfn=lambda i, j, a: 1 + rnd.uniform(-0.07, 0.07))
    n = 5
    for k in range(n):
        a = ph + (k + 0.5) / n * TAU + rnd.uniform(-0.2, 0.2)
        d = Vector((math.cos(a), math.sin(a), 0))
        sd = Vector((-d.y, d.x, 0))
        r0, r1 = 1.0, rnd.uniform(2.25, 2.6)
        w0, w1 = 1.0, rnd.uniform(0.75, 1.0)
        z1 = rnd.uniform(0.75, 1.3)
        pts = [d * r0 - sd * w0 + Vector((0, 0, 0.12)), d * r0 + sd * w0 + Vector((0, 0, 0.12)),
               d * r1 + sd * w1 + Vector((0, 0, z1)), d * r1 - sd * w1 + Vector((0, 0, z1 - 0.15))]
        b.face(pts, 'cabbage', [CB_DARK, CB_DARK, CB_OUT, CB_MID], want=(0, 0, 1))
    return b.finish(name, flat_grade)


def cabbage_down(name, seed):
    """A trampled cabbage: torn leaves pressed flat, thrown a little toward +X (the fall direction), a squashed half
    heart in the middle."""
    rnd = random.Random(seed + 31)
    b = B('cabbage')
    b.lathe([(1.25, 0.08), (0.95, 0.5), (0, 0.62)], 5, 'cabbage', lambda i, j: CB_HEART if i else CB_MID,
            center=(0.2, 0, 0), phase=rnd.uniform(0, TAU), squash=(1.15, 0.9))
    for k in range(7):
        a = rnd.uniform(0, TAU)
        r = rnd.uniform(0.9, 2.1)
        c = Vector((0.8 + math.cos(a) * r * 1.1, math.sin(a) * r * 0.85, rnd.uniform(0.06, 0.2)))
        t = rnd.uniform(0, TAU)
        d = Vector((math.cos(t), math.sin(t), 0))
        sd = Vector((-d.y, d.x, 0))
        L, wd = rnd.uniform(0.7, 1.05), rnd.uniform(0.5, 0.75)
        tn = [CB_DARK, CB_OUT, CB_MID][k % 3]
        b.face([c - d * L, c - sd * wd, c + d * L, c + sd * wd], 'cabbage', [tn, tn, mul3(tn, 1.12), tn], want=(0, 0, 1))
    return b.finish(name, flat_grade)


# ================================================================================================ fence

def fence(name, seed):
    """One 8 px run of post-and-rail fence along X: two posts 4 apart (so a row of segments has evenly spaced posts)
    and two slightly crooked rails. Rotate 90 degrees for the rules' `vert` segments. Footprint 8 x 2, 3.9 tall."""
    rnd = random.Random(seed)
    b = B('wood', 'wood_dark')
    for sx in (-2.0, 2.0):
        h = rnd.uniform(3.5, 3.95)
        t = rnd.uniform(0.86, 1.0)
        b.box((sx + rnd.uniform(-0.1, 0.1), 0, h / 2), (0.42, 0.42, h / 2), 'wood_dark',
              {'+z': 1.25 * t, '*': t}, skip='-z', taper=(0.8, 0.8), top_off=(rnd.uniform(-0.12, 0.12), rnd.uniform(-0.1, 0.1)),
              top_dz=[rnd.uniform(-0.25, 0.1) for _ in range(4)])
    for z in (1.45, 2.85):
        dz = rnd.uniform(-0.22, 0.22)
        t = rnd.uniform(0.9, 1.08)
        b.beam((-4.0, rnd.uniform(-0.08, 0.08), z - dz), (4.0, rnd.uniform(-0.08, 0.08), z + dz), 0.36, 0.58, 'wood',
               {'+z': 1.18 * t, '*': t})
    return b.finish(name, grade(3.8, ao=0.2))


def fence_down(name, seed):
    """A flattened fence segment: three splintered rails lying at odd angles and one snapped post stub."""
    rnd = random.Random(seed + 5)
    b = B('wood', 'wood_dark')
    spots = [(-1.8, 0.8, 0.5), (1.2, -0.9, -0.35), (0.6, 1.5, 2.2)]
    for k, (x, y, a) in enumerate(spots):
        a += rnd.uniform(-0.3, 0.3)
        L = rnd.uniform(1.6, 2.5)
        d = Vector((math.cos(a), math.sin(a), 0)) * L
        z = 0.2 + 0.08 * k
        t = rnd.uniform(0.85, 1.05)
        b.beam((x - d.x, y - d.y, z), (x + d.x, y + d.y, z + rnd.uniform(0, 0.25)), 0.5, 0.36, 'wood',
               {'+z': 1.18 * t, '*': t * 0.9}, taper=(1, 1))
    b.box((-2.0 + rnd.uniform(-0.2, 0.2), -0.2, 0.45), (0.42, 0.42, 0.45), 'wood_dark', {'+z': 1.3, '*': 0.95}, skip='-z',
          taper=(0.7, 0.9), top_off=(0.25, 0.1), top_dz=[0.3, -0.25, -0.1, 0.35])
    return b.finish(name, grade(1.0, ao=0.15))


# ================================================================================================ hay

HAY_TOP = (1.1, 1.08, 0.92)
HAY_LOW = (0.78, 0.74, 0.56)


def hay(name, seed):
    """A haycock: a lumpy onion dome of straw on a pole, a few loose straws. Footprint r 4 (4.4 at its widest),
    about 7 tall."""
    rnd = random.Random(seed)
    b = B('hay', 'wood_dark')
    v = seed % 3
    H = [6.6, 7.3, 5.9][v]
    fat = [1.0, 0.92, 1.08][v]
    lean = Vector(([0.35, -0.5, 0.15][v], [0.1, 0.2, -0.3][v]))
    prof = [(3.9 * fat, 0.0), (4.4 * fat, 1.1), (4.0 * fat, 2.9), (2.9 * fat, 4.5), (1.5 * fat, 5.7), (0, 6.6)]
    prof = [(r, z * H / 6.6) for r, z in prof]
    segs = 9
    lump = [[rnd.uniform(-0.1, 0.1) for _ in range(segs)] for _ in prof]
    streak = [rnd.uniform(0.92, 1.08) for _ in range(segs)]

    def tf(i, j):
        t = i / (len(prof) - 2)
        base = (lerp(HAY_LOW[0], HAY_TOP[0], t), lerp(HAY_LOW[1], HAY_TOP[1], t), lerp(HAY_LOW[2], HAY_TOP[2], t))
        return mul3(base, streak[j] * (0.95 if (i + j) % 2 else 1.03))
    b.lathe(prof, segs, 'hay', tf, smooth=True, phase=rnd.uniform(0, TAU),
            rfn=lambda i, j, a: 1 + lump[i][j], zfn=lambda i, j, a: lump[i][(j + 3) % segs] * 1.5 if 0 < i < len(prof) - 1 else 0,
            off=lambda i: (lean.x * prof[i][1] / H, lean.y * prof[i][1] / H))
    top = Vector((lean.x, lean.y, H))
    b.beam(top - Vector((0, 0, 0.6)), top + Vector((lean.x * 0.15, lean.y * 0.15, 0.95)), 0.26, 0.26, 'wood_dark', 0.95, up=(1, 0, 0), skip='-x')
    for k in range(5):
        a = rnd.uniform(0, TAU)
        zb = rnd.uniform(0.25, 0.8) * H
        r = 4.3 * fat * (1 - (zb / H) ** 1.6) * 0.92
        o = Vector((math.cos(a) * r + lean.x * zb / H, math.sin(a) * r + lean.y * zb / H, zb))
        d = Vector((math.cos(a), math.sin(a), rnd.uniform(-0.1, 0.5))).normalized()
        b.spike(o, o + d * rnd.uniform(0.8, 1.3) - Vector((0, 0, 0.35)), 0.2, 'hay', HAY_LOW, HAY_TOP)
    return b.finish(name, grade(H, ao=0.3, lo=0.86))


def hay_down(name, seed):
    """A flattened haystack: a low mat of loose straw, 13 x 8, half a pixel thick, longer along +X."""
    rnd = random.Random(seed + 9)
    b = B('hay')
    segs = 9
    lump = [rnd.uniform(0.85, 1.15) for _ in range(segs)]
    b.lathe([(5.4, 0.04), (3.6, 0.42), (0, 0.6)], segs, 'hay',
            lambda i, j: mul3(HAY_LOW if i == 0 else (0.95, 0.93, 0.74), 1.0 + ((j * 5 + seed) % 3 - 1) * 0.05),
            smooth=True, phase=rnd.uniform(0, TAU), squash=(1.12, 0.7), rfn=lambda i, j, a: lump[j] if i == 0 else lump[(j + 2) % segs] * 0.95)
    for k in range(11):
        a = rnd.uniform(0, TAU)
        r = rnd.uniform(0.4, 1.0) ** 0.5
        c = Vector((math.cos(a) * r * 5.6, math.sin(a) * r * 3.5, 0.5 - r * 0.38 + rnd.uniform(0.04, 0.12)))
        t = rnd.uniform(0, TAU)
        d = Vector((math.cos(t), math.sin(t), 0)) * rnd.uniform(0.9, 1.6)
        s = Vector((-d.y, d.x, 0)).normalized() * 0.2
        tn = [HAY_TOP, (1.2, 1.18, 1.0), (0.9, 0.86, 0.62)][k % 3]
        b.face([c - d - s, c - d + s, c + d + s, c + d - s], 'hay', tn, want=(0, 0, 1))
    return b.finish(name, flat_grade)


# ================================================================================================ barn

BARN_W, BARN_D = 34.0, 18.0
WALL_H = 11.0
RIDGE_H = 23.0


def roof_shell(b, role, rnd, hx, hy, ridge_hx, z_eave, z_ridge, courses, step, nx=5, ny=2, ragged=0.0, sag=0.9,
               bell=1.22, tints=None, t_end=0.93, y_shift=0.0, moss=None):
    """A hipped roof in stepped courses (shingle rows or thatch layers). Rings run round a rectangle that shrinks
    from the eave (hx, hy) to the ridge line (ridge_hx, 0)."""
    def ring_pts(t, lift, jit):
        ex, ey = lerp(hx, ridge_hx, t), lerp(hy, 0.0, t)
        z = lerp(z_eave, z_ridge, t ** bell) + lift
        pts = []
        # counter-clockwise from the south-west corner: south edge, east edge, north edge, west edge
        edges = [((-ex, -ey), (ex, -ey), nx), ((ex, -ey), (ex, ey), ny), ((ex, ey), (-ex, ey), nx), ((-ex, ey), (-ex, -ey), ny)]
        idx = 0
        for (a, c, n) in edges:
            for k in range(n):
                u = k / n
                x, y = lerp(a[0], c[0], u), lerp(a[1], c[1], u)
                zz = z - sag * t * math.exp(-(x / (hx * 0.55)) ** 2)
                j = jit[idx % len(jit)] if jit else 0.0
                pts.append(Vector((x, y + y_shift, zz + j)))
                idx += 1
        return pts
    P = 2 * (nx + ny)
    m = b.mi(role)
    prev_top = None
    for k in range(courses):
        t0 = k / courses * t_end
        t1 = (k + 1) / courses * t_end
        jit = [rnd.uniform(-ragged, ragged) for _ in range(P)]
        lo = [b.bm.verts.new(p) for p in ring_pts(t0, step, jit)]
        hi = [b.bm.verts.new(p) for p in ring_pts(t1, 0.0, None)]
        if prev_top is not None:
            for j in range(P):
                j1 = (j + 1) % P
                f = b.bm.faces.new([prev_top[j], prev_top[j1], lo[j1], lo[j]])
                f.material_index = m
                b.tint(f, 0.62)
        for j in range(P):
            j1 = (j + 1) % P
            f = b.bm.faces.new([lo[j], lo[j1], hi[j1], hi[j]])
            f.material_index = m
            f.smooth = False
            base = tints[k % len(tints)] if tints else 1.0
            sh = rnd.uniform(0.93, 1.07)
            tn = mul3(base, sh)
            if moss and rnd.random() < moss[0] * (1.0 - k / courses):
                tn = mul3(tn, moss[1])
            b.tint(f, tn)
        prev_top = hi
    f = b.bm.faces.new(prev_top)
    f.material_index = m
    b.tint(f, 0.9)
    return prev_top


def barn_walls(b, rnd, hx, hy, z0, z1, door_w, door_h, open_front=False):
    """Plank walls as vertical strips with per-plank tints; the front (south, -Y) leaves a gap for the door."""
    def strip_wall(p0, p1, n, nrm, gap=None):
        p0, p1 = Vector(p0), Vector(p1)
        for k in range(n):
            a = p0.lerp(p1, k / n)
            c = p0.lerp(p1, (k + 1) / n)
            mid = (a + c) / 2
            tn = rnd.uniform(0.86, 1.06) * (0.84 if k % 3 == 2 else 1.0)
            warm = (tn * 1.02, tn, tn * 0.97)
            zb = z0
            if gap and abs(mid.x) < gap[0]:
                zb = gap[1]
                if zb >= z1 - 0.01:
                    continue
            b.face([a + Vector((0, 0, zb)), c + Vector((0, 0, zb)), c + Vector((0, 0, z1)), a + Vector((0, 0, z1))],
                   'wood', [mul3(warm, 0.86), mul3(warm, 0.86), warm, warm], want=nrm)
    strip_wall((-hx, -hy, 0), (hx, -hy, 0), 14, (0, -1, 0), gap=(door_w / 2, door_h))
    strip_wall((hx, -hy, 0), (hx, hy, 0), 7, (1, 0, 0))
    strip_wall((hx, hy, 0), (-hx, hy, 0), 14, (0, 1, 0))
    strip_wall((-hx, hy, 0), (-hx, -hy, 0), 7, (-1, 0, 0))


def door_leaf(b, hinge, width, height, ang, side, z0, rnd):
    """A barn door leaf hinged at `hinge` (x, y), swinging by `ang` radians from closed. side = +1 for the leaf that
    closes toward +X from its hinge, -1 for the other. X-braced on its outer face."""
    # local frame: u along the leaf from the hinge, n = outward normal (toward -Y when closed)
    if side > 0:
        u = Vector((math.cos(-ang), math.sin(-ang), 0))
    else:
        u = Vector((-math.cos(-ang), math.sin(-ang), 0))
    n = Vector((u.y, -u.x, 0)) * side
    if n.y > 0 and abs(ang) < 0.1:
        n = -n
    hz = Vector((0, 0, 1))
    o = Vector((hinge[0], hinge[1], z0))
    th = 0.3

    def P(a, h, d=0.0):
        return o + u * a + hz * h + n * d
    M = Matrix((u, n * -1 if u.cross(n).z < 0 else n, hz)).transposed()
    # the slab
    c = o + u * (width / 2) + hz * (height / 2) + n * (th / 2)
    tn = rnd.uniform(0.98, 1.06)
    b.box(c, (width / 2, th / 2, height / 2), 'wood', (tn * 1.08, tn * 1.03, tn * 0.95), M=M)
    # frame and X brace, proud of both faces so an open leaf still shows them
    for d in (th + 0.12, -0.12):
        want = n if d > 0 else -n
        bw = 0.55
        def strip(a0, h0, a1, h1):
            dv = Vector((a1 - a0, h1 - h0))
            L = dv.length
            pv = Vector((-dv.y, dv.x)) / L * bw / 2
            b.face([P(a0 - pv.x, h0 - pv.y, d), P(a1 - pv.x, h1 - pv.y, d), P(a1 + pv.x, h1 + pv.y, d), P(a0 + pv.x, h0 + pv.y, d)],
                   'wood_dark', 0.95, want=want)
        strip(0.3, 0.3, width - 0.3, height - 0.3)
        strip(0.3, height - 0.3, width - 0.3, 0.3)
        strip(0.28, 0.0, 0.28, height)
        strip(width - 0.28, 0.0, width - 0.28, height)
        strip(0.0, 0.3, width, 0.3)
        strip(0.0, height - 0.3, width, height - 0.3)


def barn(name, variant):
    """The barn. 34 x 18 footprint, plank walls 11 tall on a stone footing, a sagging hipped roof to 23 with a loft
    dormer over the big double door (south, -Y). variant 1: shingle roof, doors closed; 2: shingle roof, doors open
    on a dark inside with straw on the sill; 3: thatch roof, doors closed."""
    rnd = random.Random(100 + variant)
    thatch = variant == 3
    roof_role = 'thatch' if thatch else 'roof'
    b = B('wood', 'wood_dark', roof_role, 'stone', 'hole', 'hay', 'metal_dark', 'moss')
    hx, hy = BARN_W / 2, BARN_D / 2
    wx, wy = hx - 0.35, hy - 0.35          # walls sit just inside the stone footing
    door_w, door_h = 11.0, 9.2
    # stone footing
    b.box((0, 0, 0.7), (hx, hy, 0.7), 'stone', {'+z': 1.05, '*': 0.92}, skip='-z')
    barn_walls(b, rnd, wx, wy, 1.3, WALL_H, door_w, door_h)
    # corner posts
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box((sx * (wx - 0.1), sy * (wy - 0.1), WALL_H / 2 + 0.3), (0.65, 0.65, WALL_H / 2 - 0.3), 'wood_dark', 0.95, skip='-z+z')
    # door frame
    fy = -wy - 0.15
    for sx in (-1, 1):
        b.box((sx * (door_w / 2 + 0.45), fy, door_h / 2 + 0.6), (0.5, 0.35, door_h / 2 - 0.1), 'wood_dark', 1.0, skip='-z+y')
    b.box((0, fy, door_h + 1.0), (door_w / 2 + 1.2, 0.4, 0.55), 'wood_dark', 1.05, skip='+y')
    # inside of the doorway
    b.face([(-door_w / 2, -wy + 0.05, 1.0), (door_w / 2, -wy + 0.05, 1.0), (door_w / 2, -wy + 0.05, door_h + 0.5),
            (-door_w / 2, -wy + 0.05, door_h + 0.5)], 'hole', 1.0, want=(0, -1, 0))
    lw = door_w / 2
    if variant == 2:
        # doors swung open against the wall (one not quite), a dark inside, straw spilling over the sill
        door_leaf(b, (-door_w / 2, -wy - 0.2), lw, door_h - 0.5, math.radians(172), 1, 0.9, rnd)
        door_leaf(b, (door_w / 2, -wy - 0.2), lw, door_h - 0.5, math.radians(142), -1, 0.9, rnd)
        segs = 7
        b.lathe([(4.8, 0.05), (3.2, 0.9), (0, 1.5)], segs, 'hay', lambda i, j: mul3(HAY_LOW if i == 0 else HAY_TOP, 0.96 + (j % 2) * 0.08),
                center=(0.4, -wy - 0.6, 0.0), squash=(1.0, 0.55), phase=0.3)
        b.lathe([(3.4, 0.0), (2.0, 2.4), (0, 3.3)], 6, 'hay', lambda i, j: mul3((0.7, 0.66, 0.5), 0.9 + (j % 2) * 0.1),
                center=(-1.5, -wy + 1.6, 1.0), squash=(1.0, 0.5), phase=0.1)
    else:
        door_leaf(b, (-door_w / 2, -wy - 0.2), lw - 0.08, door_h - 0.5, 0.0, 1, 0.9, rnd)
        door_leaf(b, (door_w / 2, -wy - 0.2), lw - 0.08, door_h - 0.5, 0.0, -1, 0.9, rnd)
    # window on the front, left of the door (dark, framed, one shutter)
    wxp = -12.0
    b.face([(wxp - 1.3, -wy - 0.06, 5.0), (wxp + 1.3, -wy - 0.06, 5.0), (wxp + 1.3, -wy - 0.06, 7.8), (wxp - 1.3, -wy - 0.06, 7.8)],
           'hole', 1.0, want=(0, -1, 0))
    b.box((wxp, -wy - 0.2, 4.75), (1.75, 0.3, 0.28), 'wood_dark', 1.05, skip='+y')
    b.box((wxp, -wy - 0.2, 8.0), (1.6, 0.25, 0.22), 'wood_dark', 1.0, skip='+y')
    b.box((wxp + 2.15, -wy - 0.18, 6.4), (0.75, 0.14, 1.45), 'wood', (1.1, 1.02, 0.9), skip='+y')
    # a second small window on the right
    b.face([(11.2, -wy - 0.06, 5.4), (13.2, -wy - 0.06, 5.4), (13.2, -wy - 0.06, 7.6), (11.2, -wy - 0.06, 7.6)], 'hole', 1.0, want=(0, -1, 0))
    b.box((12.2, -wy - 0.2, 5.2), (1.4, 0.28, 0.24), 'wood_dark', 1.05, skip='+y')
    # roof
    if thatch:
        roof_shell(b, roof_role, rnd, hx + 2.1, hy + 2.1, 8.0, WALL_H - 1.6, RIDGE_H - 0.4, 4, 0.85, ragged=0.42, sag=1.1, bell=1.0,
                   tints=[(0.9, 0.86, 0.72), (1.0, 0.98, 0.88), (1.08, 1.06, 0.96)], t_end=0.9, moss=(0.14, (0.8, 0.98, 0.66)))
        # ridge roll of bound straw with crossed crow sticks
        b.beam((-9.2, 0, RIDGE_H - 1.75), (9.2, 0, RIDGE_H - 1.6), 3.0, 1.6, 'thatch', {'+z': 1.12, '*': 0.82}, taper=(0.96, 0.45))
        for x in (-7.5, -2.5, 2.5, 7.5):
            for s in (-1, 1):
                b.beam((x, -1.5 * s, RIDGE_H - 2.2), (x + 0.3, 1.3 * s, RIDGE_H + 0.35), 0.3, 0.3, 'wood_dark', 0.95)
    else:
        roof_shell(b, roof_role, rnd, hx + 1.7, hy + 1.7, 8.5, WALL_H - 1.2, RIDGE_H - 0.5, 7, 0.34, ragged=0.14, sag=1.0,
                   tints=[(1.0, 0.98, 0.96), (0.9, 0.9, 0.9), (1.06, 1.0, 0.94), (0.94, 0.95, 0.97)], t_end=0.94,
                   moss=(0.16, (0.82, 1.05, 0.72)))
        b.beam((-9.6, 0, RIDGE_H - 1.72), (9.6, 0, RIDGE_H - 1.58), 1.9, 0.9, 'wood_dark', {'+z': 1.1, '*': 0.9}, taper=(0.98, 0.5))
        # weathervane: a post, an arrow and a little rooster plate
        vx = 6.5
        b.beam((vx, 0, RIDGE_H - 1.4), (vx, 0, RIDGE_H + 2.6), 0.22, 0.22, 'metal_dark', 1.0, up=(1, 0, 0), skip='-x')
        b.beam((vx - 1.5, 0, RIDGE_H + 1.5), (vx + 1.5, 0, RIDGE_H + 1.5), 0.14, 0.2, 'metal_dark', 1.0)
        for sgn in (1, -1):
            b.face([(vx - 0.9, 0, RIDGE_H + 1.9), (vx + 0.7, 0, RIDGE_H + 1.9), (vx + 1.0, 0, RIDGE_H + 2.9), (vx + 0.2, 0, RIDGE_H + 3.3),
                    (vx - 0.4, 0, RIDGE_H + 2.6), (vx - 1.2, 0, RIDGE_H + 3.0)], 'metal_dark', 0.9, want=(0, sgn, 0))
    # loft dormer over the door: a little gabled box with a dark hatch and hay poking out
    dw, dz0, dz1, dzr = 3.4, WALL_H - 0.4, 15.6, 18.6
    dy0, dy1 = -wy - 0.5, -2.5
    b.face([(-dw, dy0, dz0), (dw, dy0, dz0), (dw, dy0, dz1), (0, dy0, dzr - 0.5), (-dw, dy0, dz1)], 'wood', (1.04, 1.0, 0.94), want=(0, -1, 0))
    for sx in (-1, 1):
        b.face([(sx * dw, dy0, dz0), (sx * dw, dy1, dz0 + 4), (sx * dw, dy1, dz1), (sx * dw, dy0, dz1)], 'wood', 0.88, want=(sx, 0, 0))
        # dormer roof slope
        e = 0.9
        b.face([(sx * (dw + e), dy0 - e, dz1 - 0.55), (sx * (dw + e), dy1 + 3.0, dz1 - 0.55), (0, dy1 + 5.2, dzr), (0, dy0 - e, dzr)],
               roof_role, (1.05, 1.02, 0.96) if sx < 0 else (0.92, 0.9, 0.88), want=(sx * 0.6, -0.1, 0.8))
        b.face([(sx * (dw + e), dy0 - e, dz1 - 0.55), (0, dy0 - e, dzr), (0, dy0 - e, dzr - 0.5), (sx * (dw + e), dy0 - e, dz1 - 1.0)],
               roof_role, 0.7, want=(0, -1, 0))
    b.face([(-1.7, dy0 - 0.06, dz0 + 0.9), (1.7, dy0 - 0.06, dz0 + 0.9), (1.7, dy0 - 0.06, dz1 - 0.3), (-1.7, dy0 - 0.06, dz1 - 0.3)],
           'hole', 1.0, want=(0, -1, 0))
    b.box((0, dy0 - 0.25, dz0 + 0.75), (2.3, 0.4, 0.3), 'wood_dark', 1.05, skip='+y')
    b.lathe([(1.5, 0.0), (1.0, 0.9), (0, 1.3)], 5, 'hay', lambda i, j: mul3(HAY_TOP, 0.94 + (j % 2) * 0.1), center=(0.2, dy0 - 0.3, dz0 + 1.0),
            squash=(1.0, 0.45))
    b.beam((0, dy0 - 0.4, dzr - 0.9), (0, dy0 - 2.6, dzr - 0.7), 0.4, 0.4, 'wood_dark', 1.0)
    return b.finish(name, grade(RIDGE_H, ao=0.18, lo=0.84, hi=1.03))


def barn_down(name, variant):
    """The barn knocked flat (walkable, so nothing stands higher than 3): the roof lying in two cracked slabs on a
    dark floor, ragged plank stubs and the stone footing round the edge, four loose timbers."""
    rnd = random.Random(200 + variant)
    thatch = variant == 3
    roof_role = 'thatch' if thatch else 'roof'
    b = B('wood', 'wood_dark', roof_role, 'stone', 'hole', 'hay')
    hx, hy = BARN_W / 2, BARN_D / 2
    # dark trampled floor
    b.face([(-hx + 0.5, -hy + 0.5, 0.12), (hx - 0.5, -hy + 0.5, 0.12), (hx - 0.5, hy - 0.5, 0.12), (-hx + 0.5, hy - 0.5, 0.12)],
           'hole', (1.5, 1.3, 1.1), want=(0, 0, 1))
    # broken stone footing
    for (c, h) in [((-9.0, -hy + 0.5, 0), (7.0, 0.55)), ((10.5, -hy + 0.5, 0), (5.5, 0.55)), ((-1.0, hy - 0.5, 0), (15.0, 0.55))]:
        b.box((c[0], c[1], 0.45), (h[0], h[1], 0.45), 'stone', {'+z': 1.05, '*': 0.88}, skip='-z')
    for (c, h) in [((-hx + 0.5, 0.5, 0), (0.55, 7.5)), ((hx - 0.5, -2.0, 0), (0.55, 5.5))]:
        b.box((c[0], c[1], 0.45), (h[0], h[1], 0.45), 'stone', {'+z': 1.05, '*': 0.88}, skip='-z')

    # the crack: a zigzag from the north edge to the south edge
    def crack(y):
        u = (y + 9.5) / 19.0
        return lerp(4.5, -3.5, u) + [0.0, 1.6, -1.2, 1.4, -0.9, 0.6][int(clamp(u) * 5)]
    rows = 4
    ys = [lerp(-8.6, 8.6, k / rows) for k in range(rows + 1)]
    tints = [(1.0, 0.98, 0.96), (0.88, 0.88, 0.88), (1.06, 1.0, 0.94)] if not thatch else [(0.92, 0.88, 0.74), (1.04, 1.02, 0.92), (0.98, 0.95, 0.8)]

    def slab(side, tilt, z0, gap):
        m = b.mi(roof_role)
        nseg = 3
        edge = [rnd.uniform(-1.2, 1.2) for _ in ys]
        grid = []
        for r, y in enumerate(ys):
            xc = crack(y) + side * gap
            xo = side * (15.6 + edge[r])
            row = []
            for s in range(nseg + 1):
                x = lerp(xc, xo, s / nseg)
                # the slab rises toward the crack on one side and dips on the other, courses step along y
                z = z0 + tilt * (1 - s / nseg) + (0.3 if r % 2 else 0.0) + rnd.uniform(-0.08, 0.08)
                row.append(b.bm.verts.new((x, y + rnd.uniform(-0.25, 0.25), clamp(z, 0.35, 2.6))))
            grid.append(row)
        for r in range(rows):
            for s in range(nseg):
                vs = [grid[r][s], grid[r][s + 1], grid[r + 1][s + 1], grid[r + 1][s]]
                f = b.face(vs, roof_role, mul3(tints[r % len(tints)], rnd.uniform(0.94, 1.06)), want=(0, 0, 1))
        # skirt to the ground round the slab
        per = [grid[0][s] for s in range(nseg + 1)] + [grid[r][nseg] for r in range(1, rows + 1)] + \
              [grid[rows][s] for s in range(nseg - 1, -1, -1)] + [grid[r][0] for r in range(rows - 1, 0, -1)]
        cx = sum(v.co.x for v in per) / len(per)
        cy = sum(v.co.y for v in per) / len(per)
        for k in range(len(per)):
            a, c = per[k], per[(k + 1) % len(per)]
            mid = (a.co + c.co) / 2
            out = Vector((mid.x - cx, mid.y - cy, 0))
            # outward: perpendicular to the edge, pointing away from the slab's middle
            e = c.co - a.co
            nrm = Vector((e.y, -e.x, 0))
            if nrm.dot(out) < 0:
                nrm = -nrm
            b.face([a, c, b.bm.verts.new((c.co.x, c.co.y, 0.1)), b.bm.verts.new((a.co.x, a.co.y, 0.1))], roof_role, 0.6, want=nrm)
    slab(-1, 1.5, 0.9, 0.7)
    slab(1, -0.9, 1.7, 0.7)
    # ragged plank stubs round the edge
    def stubs(p0, p1, n, nrm, keep):
        p0, p1 = Vector(p0), Vector(p1)
        d = (p1 - p0) / n
        for k in range(n):
            if rnd.random() > keep * (0.72 if variant == 2 else 1.0):
                continue
            c = p0 + d * (k + 0.5)
            h = rnd.uniform(0.8, 2.3)
            tn = rnd.uniform(0.85, 1.05)
            half = (abs(d.x) / 2 * 0.92 + 0.22 * abs(nrm[0]), abs(d.y) / 2 * 0.92 + 0.22 * abs(nrm[1]), h / 2)
            b.box((c.x, c.y, h / 2 + 0.5), half, 'wood', {'+z': tn * 1.2, '*': tn}, skip='-z',
                  top_dz=[rnd.uniform(-0.6, 0.15) for _ in range(4)])
    stubs((-hx + 0.6, -hy + 0.5, 0), (-5.5, -hy + 0.5, 0), 5, (0, 1), 0.7)
    stubs((5.5, -hy + 0.5, 0), (hx - 0.6, -hy + 0.5, 0), 5, (0, 1), 0.6)
    stubs((-hx + 0.6, hy - 0.5, 0), (hx - 0.6, hy - 0.5, 0), 12, (0, 1), 0.36)
    stubs((-hx + 0.5, -hy + 1, 0), (-hx + 0.5, hy - 1, 0), 6, (1, 0), 0.45)
    stubs((hx - 0.5, -hy + 1, 0), (hx - 0.5, hy - 1, 0), 6, (1, 0), 0.4)
    # loose timbers
    for (x, y, a, L, z) in [(-11.5, -5.5, 0.5, 4.6, 2.0), (9.5, 4.0, -0.7, 5.4, 2.15), (1.0, -10.0, 0.12, 3.8, 0.45), (15.5, -8.5, 1.9, 2.6, 0.45)]:
        d = Vector((math.cos(a), math.sin(a), 0)) * L
        tn = rnd.uniform(0.9, 1.05)
        b.beam((x - d.x, y - d.y, z), (x + d.x, y + d.y, z + rnd.uniform(-0.1, 0.25)), 0.9, 0.7, 'wood_dark', {'+z': tn * 1.3, '*': tn})
    if variant == 2:
        b.lathe([(3.6, 0.1), (2.2, 0.8), (0, 1.2)], 6, 'hay', lambda i, j: mul3(HAY_TOP if i else HAY_LOW, 0.95 + (j % 2) * 0.1),
                center=(0.6, -hy - 0.2, 0.0), squash=(1.0, 0.6))
    return b.finish(name, grade(3.0, ao=0.12, lo=0.88))


# ================================================================================================ hut

HUT_R = 7.3


def thatch_tier(b, rnd, r_eave, z_eave, r_top, z_top, segs, thick, tints, phase, ragged=0.3, off=(0, 0), plump=0.5, lip=1.2):
    jr = [rnd.uniform(-ragged, ragged) for _ in range(segs)]
    jz = [rnd.uniform(-ragged, ragged) * 0.8 for _ in range(segs)]
    rm, zm = (r_eave + r_top) / 2 + plump, (z_eave + thick + z_top) / 2 + plump * 0.3
    prof = [(r_eave - lip, z_eave + 0.15), (r_eave, z_eave), (r_eave + 0.1, z_eave + thick), (rm, zm), (r_top, z_top)]
    streak = [rnd.uniform(0.92, 1.08) for _ in range(segs)]

    def tf(i, j):
        if i == 0:
            return mul3(tints[0], 0.62)
        if i == 1:
            return mul3(tints[0], 0.8 * streak[j])
        return mul3(tints[1] if i == 2 else tints[2], streak[j] * (0.96 if j % 2 else 1.03))
    b.lathe(prof, segs, 'thatch', tf, smooth=True, phase=phase, center=(off[0], off[1], 0),
            rfn=lambda i, j, a: 1 + (jr[j] / r_eave if i in (1, 2) else 0),
            zfn=lambda i, j, a: jz[j] if i in (1, 2) else 0)


def hut(name, variant):
    """The farmhouse: a round mud-walled hut (drum radius 7.3 inside the rules' r 8) under a deep thatch cone in
    tiers, apex 18, doorway to the south (-Y), a small window, a smoke hole with a knot of straw at the top
    (the chimney wisp starts at (0, 0, 18.6))."""
    rnd = random.Random(300 + variant)
    b = B('plaster', 'thatch', 'wood_dark', 'wood', 'hole', 'stone', 'moss')
    segs = 12
    lump = [[rnd.uniform(-0.035, 0.035) for _ in range(segs)] for _ in range(4)]
    wall_h = 8.4
    prof = [(HUT_R + 0.35, 0.0), (HUT_R, 1.6), (HUT_R - 0.15, 5.0), (HUT_R - 0.3, wall_h)]

    def wt(i, j):
        base = [(0.82, 0.8, 0.76), (1.0, 0.99, 0.96), (1.05, 1.04, 1.0)][i]
        return mul3(base, 0.95 + ((j * 5 + variant) % 4) * 0.03)
    b.lathe(prof, segs, 'plaster', wt, smooth=True, rfn=lambda i, j, a: 1 + lump[i][j], phase=TAU / segs / 2)
    # doorway (south): dark opening, timber posts and lintel, a stone step
    dw, dh = 2.0, 6.8
    y0 = -HUT_R - 0.12
    b.face([(-dw, y0, 0.3), (dw, y0, 0.3), (dw, y0, dh), (-dw, y0, dh)], 'hole', 1.0, want=(0, -1, 0))
    for sx in (-1, 1):
        b.box((sx * (dw + 0.35), y0 - 0.05, dh / 2 + 0.2), (0.42, 0.42, dh / 2 + 0.2), 'wood_dark', 1.0, skip='-z')
    b.box((0, y0 - 0.1, dh + 0.5), (dw + 1.15, 0.5, 0.48), 'wood_dark', 1.08)
    b.box((0, y0 - 0.9, 0.3), (dw + 0.9, 1.0, 0.3), 'stone', {'+z': 1.05, '*': 0.9}, skip='-z')
    # window: on the south-east (variant 1) or south-west (variant 2) of the drum
    wa = math.radians(-90 + (52 if variant == 1 else -50))
    wn = Vector((math.cos(wa), math.sin(wa), 0))
    wt_ = Vector((-wn.y, wn.x, 0))
    wc = wn * (HUT_R + 0.02) + Vector((0, 0, 4.9))
    b.face([wc - wt_ * 1.0 - Vector((0, 0, 1.0)), wc + wt_ * 1.0 - Vector((0, 0, 1.0)), wc + wt_ * 1.0 + Vector((0, 0, 1.0)),
            wc - wt_ * 1.0 + Vector((0, 0, 1.0))], 'hole', 1.0, want=wn)
    M = Matrix((wt_, wn, Vector((0, 0, 1)))).transposed()
    b.box(wc + wn * 0.1 - Vector((0, 0, 1.2)), (1.45, 0.32, 0.24), 'wood_dark', 1.05, M=M)
    b.box(wc + wn * 0.1 + Vector((0, 0, 1.15)), (1.3, 0.28, 0.2), 'wood_dark', 1.0, M=M)
    b.box(wc + wn * 0.08, (0.14, 0.2, 1.0), 'wood_dark', 1.0, M=M)
    # thatch: tiers, each with a thick ragged eave
    lean = (0.5, 0.2) if variant == 1 else (-0.45, 0.3)
    T = [(0.86, 0.8, 0.66), (0.98, 0.95, 0.84), (1.08, 1.06, 0.98)]
    if variant == 1:
        thatch_tier(b, rnd, 10.6, 6.7, 6.2, 11.4, 14, 0.9, T, 0.1, ragged=0.42)
        thatch_tier(b, rnd, 7.2, 10.7, 3.0, 15.0, 14, 0.8, T, 0.35, ragged=0.32, off=(lean[0] * 0.5, lean[1] * 0.5), lip=1.0)
        thatch_tier(b, rnd, 3.8, 14.4, 0.55, 17.6, 10, 0.7, T, 0.6, ragged=0.22, off=lean, plump=0.3, lip=0.8)
    else:
        thatch_tier(b, rnd, 10.4, 6.9, 5.0, 12.6, 14, 1.0, T, 0.25, ragged=0.5)
        thatch_tier(b, rnd, 6.0, 11.9, 0.55, 17.4, 12, 0.9, T, 0.5, ragged=0.36, off=lean, lip=1.0, plump=0.6)
        # a patch of moss on the shady side
        for k in range(4):
            a = math.radians(100 + k * 24)
            r = 8.4 - (k % 2) * 1.3
            c = Vector((math.cos(a) * r, math.sin(a) * r, 6.9 + 1.0 + (10.4 - r) * 1.06 + 0.55))
            b.lathe([(1.5, -0.25), (0.9, 0.2), (0, 0.38)], 5, 'moss', lambda i, j: 0.92 + 0.1 * i, center=c, squash=(1.0, 0.8), phase=k)
    # topknot: the straw bound at the smoke hole
    ax, ay = lean
    b.lathe([(0.55, 17.3), (0.42, 18.0), (0.95, 18.9)], 6, 'thatch', lambda i, j: mul3(T[2], 0.9 + 0.12 * i), center=(ax, ay, 0),
            cap_top=True, rfn=lambda i, j, a: 1 + (0.25 if (i == 2 and j % 2) else 0))
    b.lathe([(0.5, 17.95), (0.5, 18.2)], 6, 'wood_dark', 0.9, center=(ax, ay, 0))
    return b.finish(name, grade(18.0, ao=0.16, lo=0.84, hi=1.03))


def hut_down(name, variant):
    """The hut knocked flat (walkable: nothing above 3): a lumpy heap of thatch inside a broken ring of mud wall
    stubs, two roof poles and the door timbers lying in it."""
    rnd = random.Random(400 + variant)
    b = B('plaster', 'thatch', 'wood_dark', 'hole', 'stone')
    # dark floor disc
    segs = 12
    b.lathe([(0, 0.1), (7.0, 0.1)], segs, 'hole', (1.5, 1.3, 1.1))
    # thatch heap
    hs = 10
    lump = [[rnd.uniform(0.84, 1.16) for _ in range(hs)] for _ in range(4)]
    T = [(0.84, 0.78, 0.64), (0.98, 0.95, 0.84), (1.08, 1.06, 0.98)]
    off = (0.6, -0.3) if variant == 1 else (-0.7, 0.4)
    b.lathe([(6.3, 0.12), (5.2, 1.25), (2.8, 2.25), (0, 2.6)], hs, 'thatch',
            lambda i, j: mul3(T[i], 0.94 + ((j * 3 + variant) % 3) * 0.06), smooth=False, center=(off[0], off[1], 0),
            rfn=lambda i, j, a: lump[i][j], zfn=lambda i, j, a: (lump[i][(j + 4) % hs] - 1) * 1.2 if i in (1, 2) else 0,
            phase=rnd.uniform(0, 1))
    # the topknot, fallen to one side
    b.lathe([(0.9, 0.0), (0.45, 0.9), (0.7, 1.5)], 5, 'thatch', lambda i, j: mul3(T[2], 0.95), center=(off[0] + 3.4, off[1] + 2.2, 1.0), cap_top=True)
    # mud wall stubs: 14 places round the ring, about a third missing
    n = 14
    gone = {1, 5, 6, 10, 12} if variant == 1 else {0, 3, 8, 9, 13}
    for k in range(n):
        if k in gone:
            continue
        a = (k + 0.5) / n * TAU
        c = Vector((math.cos(a) * (HUT_R - 0.35), math.sin(a) * (HUT_R - 0.35), 0))
        h = rnd.uniform(1.0, 2.75)
        tn = rnd.uniform(0.9, 1.05)
        M = rz(a + math.pi / 2)
        b.box((c.x, c.y, h / 2), (1.55, 0.6, h / 2), 'plaster', {'+z': (tn * 1.12, tn * 1.1, tn * 1.04), '*': mul3(tn, (0.9, 0.88, 0.84))},
              M=M, skip='-z', taper=(0.82, 0.8), top_dz=[rnd.uniform(-0.7, 0.2) for _ in range(4)])
    # roof poles and door timbers
    for (x, y, a, L, z) in [(-2.5, 1.0, 0.9, 4.6, 2.5), (2.8, -2.2, -0.5, 4.2, 2.3), (0.5, -7.8, 0.15, 3.0, 0.5)]:
        d = Vector((math.cos(a), math.sin(a), 0)) * L
        b.beam((x - d.x, y - d.y, max(z - 0.6, 0.32)), (x + d.x, y + d.y, min(z + 0.3, 2.6)), 0.6, 0.55, 'wood_dark', {'+z': 1.25, '*': 0.95})
    b.box((0, -HUT_R - 1.0, 0.25), (2.6, 0.9, 0.25), 'stone', {'+z': 1.05, '*': 0.9}, skip='-z')
    return b.finish(name, grade(3.0, ao=0.12, lo=0.88))


# ================================================================================================ off-map dressing

def scarecrow(name):
    """Scenery (not a prop): a scarecrow on a cross of poles, sack head, straw hands, a ragged coat. 6 x 2 x 9.5.
    For the fields beyond the map edge."""
    rnd = random.Random(77)
    b = B('wood_dark', 'cloth_main', 'cloth_trim', 'hay', 'thatch')
    b.beam((0, 0, 0), (0.25, 0, 8.3), 0.5, 0.5, 'wood_dark', 0.95, up=(1, 0, 0), skip='-x')
    b.beam((-3.0, 0, 6.0), (3.0, 0, 6.5), 0.42, 0.42, 'wood_dark', 0.95)
    # coat: a tapered sack hanging from the crossbar
    b.lathe([(1.5, 2.7), (1.3, 4.5), (1.0, 6.7)], 6, 'cloth_main', lambda i, j: 0.88 + 0.12 * i + (j % 2) * 0.06, center=(0.1, 0, 0),
            squash=(1.0, 0.6), zfn=lambda i, j, a: (0.5 if j % 2 else -0.2) if i == 0 else 0, cap_top=True)
    for s in (-1, 1):
        b.lathe([(0.62, 0.0), (0.5, 1.9)], 5, 'cloth_main', 0.95, center=(s * 1.95, 0, 5.3 + (0.2 if s > 0 else 0.0)), squash=(2.0, 0.9), cap_top=True)
        for k in range(3):
            o = Vector((s * 3.0, 0, 6.25 + (0.25 if s > 0 else -0.25)))
            b.spike(o, o + Vector((s * 1.0, (k - 1) * 0.5, -0.5 + k * 0.4)), 0.16, 'hay', HAY_LOW, HAY_TOP)
    # sack head and a floppy straw hat
    b.lathe([(0.6, 6.8), (1.0, 7.5), (0.9, 8.3), (0, 8.75)], 6, 'cloth_trim', lambda i, j: 0.92 + 0.05 * i, center=(0.2, 0, 0))
    b.lathe([(2.0, 8.25), (0.95, 8.6), (0.7, 9.3), (0, 9.5)], 8, 'thatch', lambda i, j: 0.9 + 0.08 * i + (j % 2) * 0.05, center=(0.25, 0, 0),
            zfn=lambda i, j, a: rnd.uniform(-0.25, 0.15) if i == 0 else 0)
    return b.finish(name, grade(9.5, ao=0.15))


def field_block(name, crop):
    """Scenery (not a prop): a 24 x 7 strip of standing crop, one row deep, for dressing fields beyond the map edge
    where no prop will ever be trampled. Tile it every 7 px in y."""
    rnd = random.Random(900 + len(crop))
    if crop == 'wheat':
        b = B('wheat')
        for k in range(18):
            x = -11.4 + k * 1.34 + rnd.uniform(-0.3, 0.3)
            y = rnd.uniform(-0.7, 0.7)
            h = rnd.uniform(3.0, 3.7)
            lean = Vector((rnd.uniform(-0.3, 0.5), rnd.uniform(-0.4, 0.4), 0))
            top = Vector((x, y, 0)) + lean + Vector((0, 0, h))
            wheat_stalk(b, rnd, (x, y, 0), (lean.x, lean.y), h)
        return b.finish(name, flat_grade)
    b = B('cabbage')
    for k in range(3):
        cx = -8 + k * 8 + rnd.uniform(-0.5, 0.5)
        s = rnd.uniform(0.92, 1.06)
        b.lathe([(1.5 * s, 0.25), (1.72 * s, 1.15), (1.05 * s, 2.05), (0, 2.42 * s)], 6, 'cabbage',
                lambda i, j: [CB_OUT, CB_MID, CB_HEART][min(i, 2)], center=(cx, rnd.uniform(-0.5, 0.5), 0), phase=rnd.uniform(0, TAU))
        for q in range(4):
            a = (q + 0.5) / 4 * TAU + rnd.uniform(-0.3, 0.3)
            d = Vector((math.cos(a), math.sin(a), 0))
            sd = Vector((-d.y, d.x, 0))
            o = Vector((cx, 0, 0))
            b.face([o + d * 1.0 - sd * 1.0 + Vector((0, 0, 0.12)), o + d * 1.0 + sd * 1.0 + Vector((0, 0, 0.12)),
                    o + d * 2.4 + sd * 0.9 + Vector((0, 0, 1.0)), o + d * 2.4 - sd * 0.9 + Vector((0, 0, 0.9))], 'cabbage',
                   [CB_DARK, CB_DARK, CB_OUT, CB_MID], want=(0, 0, 1))
    return b.finish(name, flat_grade)


def windmill(name):
    """Scenery (not a prop): a squat storybook post mill for the skyline beyond the north edge. Body 12 x 12,
    34 tall to the cap, sails 38 across facing south (-Y). The sails are a separate object `windmill_sails` with its
    origin on the hub (0, -7.6, 25) so the level can spin it about its local Y (three: Z)."""
    rnd = random.Random(55)
    b = B('plaster', 'wood', 'wood_dark', 'thatch', 'hole', 'stone')
    segs = 10
    b.lathe([(7.2, 0.0), (6.9, 2.0), (5.6, 14.0), (4.9, 24.0)], segs, 'plaster',
            lambda i, j: mul3([(0.84, 0.82, 0.78), (1.0, 0.99, 0.96), (1.05, 1.04, 1.0)][i], 0.95 + ((j * 3) % 4) * 0.03), phase=TAU / segs / 2)
    b.lathe([(7.5, 0.0), (7.4, 1.6)], segs, 'stone', 0.95, phase=TAU / segs / 2, cap_top=False)
    T = [(0.86, 0.8, 0.66), (0.98, 0.95, 0.84), (1.08, 1.06, 0.98)]
    thatch_tier(b, rnd, 6.6, 23.2, 3.4, 28.5, 12, 0.9, T, 0.2, ragged=0.35, lip=1.0)
    thatch_tier(b, rnd, 4.2, 27.8, 0.4, 33.5, 10, 0.8, T, 0.5, ragged=0.25, lip=0.8)
    b.face([(-1.6, -7.25, 0.3), (1.6, -7.25, 0.3), (1.6, -6.75, 6.5), (-1.6, -6.75, 6.5)], 'hole', 1.0, want=(0, -1, 0.1))
    b.box((0, -7.2, 7.0), (2.4, 0.5, 0.45), 'wood_dark', 1.0)
    b.face([(-1.0, -6.05, 13.0), (1.0, -6.05, 13.0), (1.0, -5.9, 15.4), (-1.0, -5.9, 15.4)], 'hole', 1.0, want=(0, -1, 0.1))
    b.beam((0, -4.0, 25.0), (0, -7.4, 25.0), 1.0, 1.0, 'wood_dark', 0.95)
    body = b.finish(name, grade(34.0, ao=0.14))
    s = B('wood_dark', 'cloth_trim')
    for k in range(4):
        a = k * TAU / 4 + 0.35
        u = Vector((math.cos(a), 0, math.sin(a)))
        v = Vector((-math.sin(a), 0, math.cos(a)))
        s.beam(u * 0.3, u * 19.0, 0.5, 0.5, 'wood_dark', 0.95, up=(0, 1, 0))
        pts = [u * 4.5 + v * 0.3, u * 18.5 + v * 0.3, u * 18.5 + v * 4.6, u * 4.5 + v * 3.4]
        for sgn in (-1, 1):
            s.face([p + Vector((0, 0.12 * sgn - 0.2, 0)) for p in pts], 'cloth_trim', (1.0, 0.98, 0.92) if sgn < 0 else 0.8, want=(0, sgn, 0))
    s.box((0, -0.3, 0), (0.9, 0.5, 0.9), 'wood_dark', 1.0)
    sails = s.finish(name + '_sails', None)
    sails.location = (0, -7.6, 25.0)
    return body, sails


# ================================================================================================ build + export

def build_all(coll=None, extras=True):
    objs = []
    for v in (1, 2, 3):
        objs.append(barn('barn_%d' % v, v))
    for v in (1, 2, 3):
        objs.append(barn_down('barn_%d__down' % v, v))
    for v in (1, 2):
        objs.append(hut('hut_%d' % v, v))
    for v in (1, 2):
        objs.append(hut_down('hut_%d__down' % v, v))
    for v in (1, 2, 3):
        objs.append(hay('hay_%d' % v, v - 1))
    for v in (1, 2, 3):
        objs.append(hay_down('hay_%d__down' % v, v - 1))
    for v in (1, 2):
        objs.append(fence('fence_%d' % v, v))
    for v in (1, 2):
        objs.append(fence_down('fence_%d__down' % v, v))
    for v in (1, 2, 3, 4):
        objs.append(wheat('wheat_%d' % v, v * 11))
    for v in (1, 2, 3, 4):
        objs.append(wheat_down('wheat_%d__down' % v, v * 11))
    for v in (1, 2, 3, 4):
        objs.append(cabbage('cabbage_%d' % v, v * 7))
    for v in (1, 2, 3, 4):
        objs.append(cabbage_down('cabbage_%d__down' % v, v * 7))
    if extras:
        objs.append(scarecrow('scarecrow'))
        objs.append(field_block('field_wheat_row', 'wheat'))
        objs.append(field_block('field_cabbage_row', 'cabbage'))
        objs.extend(windmill('windmill'))
    if coll:
        for o in objs:
            C.link(o, coll)
    return objs


def report(objs):
    for o in objs:
        me = o.data
        xs = [v.co.x for v in me.vertices]
        ys = [v.co.y for v in me.vertices]
        zs = [v.co.z for v in me.vertices]
        print('ASSET %-20s tris=%4d  x %6.1f..%5.1f  y %6.1f..%5.1f  z %5.2f..%5.2f  mats=%s' % (
            o.name, C.tri_count(o), min(xs), max(xs), min(ys), max(ys), min(zs), max(zs), ','.join(m.name for m in me.materials)))


def main():
    C.reset_scene()
    objs = build_all()
    try:
        import critters_farms as CF
        objs += CF.static_poses()
    except Exception as ex:  # the rigged critters are optional here
        print('[env_farms] no static critter poses:', ex)
    out = os.path.join(C.ASSETS, 'env_farms.glb')
    C.export_glb(out, objs)
    report(objs)
    print('WROTE', out, os.path.getsize(out), 'bytes')


if __name__ == '__main__':
    main()
