# The Endgame is 3D, real look: the builder behind env_village.py (docs/SPEC-REAL.md, Round 2).
#
# Level 4's scenery is carpentry and masonry: boxes, beams, boards, stones, lofted thatch. Bld collects faces with a
# material role and a TARGET colour (kept as target / base in COLOR_0, so parts that share a material differ), winds
# everything outward by construction, then finish() shades smooth with hard arrises, paints weathering by material
# family, bakes ambient occlusion and clamps COLOR_0 to 0.35..1. Walls puts timbers, boards and coursed stone on the
# faces of a box. 1 m = 1 world px, +Z up, a building's front (south) faces -Y, east is +X.

import bmesh
import math
import os
import random
import sys
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common_real as CR  # noqa: E402
import env_util as U  # noqa: E402
from env_util import TAU, lerp, clamp, smoothstep, fbm, n3  # noqa: E402

# role -> (base colour, CR.mat keywords). The base is the role's lightest tone: targets are at or under it.
ROLES = {
    'thatch': ('#dcc282', {}),
    'plaster': ('#e2d7ba', {}),
    'wood': ('#a98660', {}),                      # sawn boards, counters, barrels, crates
    'wood_dark': ('#8c7257', {}),                 # the frame: old oak, weathered (lighter than life: it stands in shade)
    'stone': ('#c2b8a2', {}),
    'stone_dark': ('#928a7b', {}),
    'roof': ('#b4694c', {}),                      # clay tiles
    'roof_grey': ('#9b9382', {}),                 # weathered wooden shingles
    'window': ('#2b2c36', {}),
    'window_lit': ('#e2b160', {'emit': '#f0b050', 'emit_strength': 1.0}),
    'ember': ('#ff9a3a', {'emit': '#ff7a2a', 'emit_strength': 1.5}),
    'metal': ('#b4b6bc', {}),
    'metal_dark': ('#5e5a56', {}),                # wrought iron
    'brass': ('#c4a056', {}),
    'painted_teal': ('#7fa49b', {}),
    'painted_red': ('#b46c58', {}),
    'painted_blue': ('#8198b2', {}),
    'painted_green': ('#7f9880', {}),
    'painted_sign': ('#d8c9a0', {}),
    'awning_red': ('#b24a3c', {}),
    'awning_blue': ('#48699c', {}),
    'awning_green': ('#5b8a48', {}),
    'awning_cream': ('#d8cdac', {}),
    'awning_yellow': ('#d6bf5a', {}),
    'cloth': ('#d9cfb2', {}),                     # linen: sheets, sacks
    'cloth_red': ('#a4453a', {}),
    'cloth_blue': ('#4f7196', {}),
    'cloth_green': ('#5d8a50', {}),
    'rope': ('#b59f6c', {}),
    'hay': ('#cdb768', {}),
    'apple': ('#a94b3e', {}),
    'goods_yellow': ('#d9b558', {}),              # cheeses, pears
    'goods_bread': ('#c18d52', {}),
    'goods_purple': ('#8c5a92', {}),              # plums, turnips
    'cabbage': ('#84a85a', {}),
    'leaf': ('#6f9a4a', {}),
    'moss': ('#6b8a3c', {}),
    'petal_white': ('#efeadc', {'double_sided': True}),
    'petal_yellow': ('#e9d27a', {'double_sided': True}),
    'petal_pink': ('#e3a7b6', {'double_sided': True}),
    'petal_red': ('#d9624e', {'double_sided': True}),
    'petal_blue': ('#9fb6e0', {'double_sided': True}),
    'water': ('#22343c', {}),
    'soil': ('#7a5a38', {}),
    'soil_dust': ('#b3a486', {}),                 # the trodden, dusty floor of a ruin
}
EXACT = {'window', 'window_lit', 'ember', 'water'}   # no painted shading on these
NOAO = EXACT | {'plaster'}                           # big flat faces whose only vertices sit in corners: no baked occlusion

TIMBER = '#8c7257'
TIMBER_D = '#765f49'
PLANK = ['#765a40', '#8a6b4a', '#9c7c58', '#a98660']
STONE = ['#8d8576', '#a39a87', '#b7ad97', '#c2b8a2', '#a9987c', '#979789']
IRON = None
FLOWERS = ['petal_pink', 'petal_white', 'petal_yellow', 'petal_red', 'petal_blue']


def material(role):
    base, kw = ROLES[role]
    return CR.mat(role, base, **kw)


def TR(x=0.0, y=0.0, z=0.0, rz=0.0, rx=0.0, ry=0.0, s=1.0):
    return (Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(rz), 4, 'Z')
            @ Matrix.Rotation(math.radians(ry), 4, 'Y') @ Matrix.Rotation(math.radians(rx), 4, 'X')
            @ Matrix.Scale(s, 4))


def shade(hexc, k):
    r, g, b = (int(hexc[i:i + 2], 16) for i in (1, 3, 5))
    return '#%02x%02x%02x' % tuple(max(0, min(255, int(round(v * k)))) for v in (r, g, b))


def mixhex(a, b, t):
    ca = [int(a[i:i + 2], 16) for i in (1, 3, 5)]
    cb = [int(b[i:i + 2], 16) for i in (1, 3, 5)]
    return '#%02x%02x%02x' % tuple(int(round(lerp(x, y, t))) for x, y in zip(ca, cb))


def super_pt(th, hx, hy, n):
    c, s = math.cos(th), math.sin(th)
    return (hx * math.copysign(abs(c) ** (2 / n), c), hy * math.copysign(abs(s) ** (2 / n), s))


class Bld:
    def __init__(self, name, seed=0, mirror=False, ground=0.1):
        self.name = name
        self.seed = seed
        self.mirror = mirror
        self.ground = ground                     # how much the foot is darkened (damp, splashed)
        self.bm = bmesh.new()
        self.roles = []
        self.Lt = self.bm.faces.layers.float_vector.new('tint')
        self.Lv = self.bm.faces.layers.float.new('vary')
        self.Lf = self.bm.faces.layers.int.new('flat')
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
            t, b = CR.lin(c), CR.lin(ROLES[role][0])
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
        fc[self.Lf] = 0 if smooth else 1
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
             vary=1.0, seg_c=None):
        """rings: lists of points, each a loop counter-clockwise seen from the end the rings advance toward.
        cap_top/cap_bot: None | 'flat' (n-gon) | a point (fan to it). band_c: a colour per band; seg_c(i, k): a
        colour per quad."""
        R = [[self.v(p, M) for p in ring] for ring in rings]
        n = len(R[0])
        for i in range(len(R) - 1):
            a, b = R[i], R[i + 1]
            col = band_c[i] if band_c else c
            for k in range(n):
                self.f([a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]], role, seg_c(i, k) if seg_c else col, smooth, vary)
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
        for i in range(0 if half else 1, vv):
            a = (i / vv) * (math.pi / 2) if half else -math.pi / 2 + i / vv * math.pi
            prof.append((math.cos(a), math.sin(a)))
        return self.lathe(prof, u, role, c, T, cap_top=(0, 0, 1), cap_bot=None if half else (0, 0, -1), **kw)

    def pyramid(self, at, r, h, role, c=None, n=4, M=None):
        ring = [(at[0] + r * math.cos(k / n * TAU), at[1] + r * math.sin(k / n * TAU), at[2]) for k in range(n)]
        self.loft([ring], role, c, M, smooth=False, cap_top=(at[0], at[1], at[2] + h))

    def beam(self, p0, p1, w, d, role, c=None, n=(0, -1, 0), ends=True, vary=1.4, back=True, M=None):
        """A squared timber from p0 to p1: w across, d thick along n (both centred on the line)."""
        p0, p1 = Vector(p0), Vector(p1)
        a = (p1 - p0).normalized()
        n = Vector(n)
        n = (n - a * n.dot(a)).normalized()
        s = a.cross(n)
        q = []
        for p in (p0, p1):
            q.append([p - s * w / 2 - n * d / 2, p + s * w / 2 - n * d / 2, p + s * w / 2 + n * d / 2, p - s * w / 2 + n * d / 2])
        cen = (p0 + p1) / 2
        quads = [[q[0][k], q[0][(k + 1) % 4], q[1][(k + 1) % 4], q[1][k]] for k in range(4)]
        if not back:
            quads.pop(0)                                  # (the face on the -n side)
        if ends:
            quads += [q[0], q[1]]
        for pts in quads:
            self.quad_out(pts, cen, role, c, vary, M)

    def quad_out(self, pts, cen, role, c=None, vary=1.0, M=None, smooth=False):
        """A polygon wound so that it faces away from cen."""
        pts = [Vector(p) for p in pts]
        nrm = (pts[1] - pts[0]).cross(pts[2] - pts[0])
        mid = sum(pts, Vector()) / len(pts)
        if nrm.dot(mid - Vector(cen)) < 0:
            pts = list(reversed(pts))
        return self.f([self.v(p, M) for p in pts], role, c, smooth, vary)

    def rock(self, at, size, role='stone', c=None, rz=0.0, tilt=0.0, top=0.66, vary=1.6, n=4, M=None):
        """A rubble stone or a dressed block: a chamfered lump, n-sided."""
        sx, sy, sz = size
        T = TR(at[0], at[1], at[2], rz, tilt)
        if M is not None:
            T = M @ T
        ph = 0.5 if n == 4 else 0.0
        k = math.sqrt(2) if n == 4 else 1.0
        prof = [(0.5 * k * 0.92, 0.0), (0.5 * k, sz * 0.55), (0.5 * k * top, sz)]
        rings = [[(r * math.cos((i + ph) / n * TAU) * sx, r * math.sin((i + ph) / n * TAU) * sy, z) for i in range(n)]
                 for r, z in prof]
        self.loft(rings, role, c, T, smooth=False, cap_top='flat', vary=vary)

    def plank(self, at, L, w, t, role='wood', c=None, rz=0.0, ry=0.0, rx=0.0, vary=1.4, split=0.0):
        """A loose board lying about; split > 0 breaks one end off at a slant."""
        z = (0, 0, 0, 0)
        M = TR(at[0], at[1], at[2], rz, rx, ry)
        if split:
            self.loft([[(-L / 2, -w / 2, 0), (-L / 2, w / 2, 0), (-L / 2, w / 2, t), (-L / 2, -w / 2, t)],
                       [(L / 2 - split, -w / 2, 0), (L / 2, w / 2, 0), (L / 2, w / 2, t), (L / 2 - split, -w / 2, t)]],
                      role, c, M, smooth=False, cap_top='flat', cap_bot='flat', vary=vary)
        else:
            self.box((-L / 2, -w / 2, 0), (L / 2, w / 2, t), role, c, M, vary=vary, skip='', zs=z)

    def flower(self, at, role, r=0.24, h=0.36):
        """A blossom: a small pyramid of petals on a point of green."""
        self.pyramid(at, r, h, role, None, 5)

    # -- finish
    def finish(self, ao=0.6, ao_dist=5.0, angle=42.0, samples=14, floor=0.0):
        bm = self.bm
        loose = [v for v in bm.verts if not v.link_faces]
        if loose:
            bmesh.ops.delete(bm, geom=loose, context='VERTS')
        bm.normal_update()
        bm.faces.index_update()
        col = bm.loops.layers.float_color.new('Color')
        amp = {'stone': 0.1, 'roof': 0.1, 'wood': 0.08, 'plaster': 0.03, 'thatch': 0.05, 'cloth': 0.04, 'ground': 0.06}
        flat = []
        for fc in bm.faces:
            t = fc[self.Lt]
            role = self.roles[fc.material_index]
            fam = CR.surface_of(role)
            fv = 1.0 if role in EXACT else 1 + (_hash(fc.index * 31 + self.seed * 101) - 0.5) * 2 * amp.get(fam, 0.0) * fc[self.Lv]
            flat.append(fc[self.Lf])
            for lp in fc.loops:
                lp[col] = (t[0] * fv, t[1] * fv, t[2] * fv, 1.0)
        bm.faces.layers.float_vector.remove(self.Lt)
        bm.faces.layers.float.remove(self.Lv)
        bm.faces.layers.int.remove(self.Lf)
        ob = U.new_obj(self.name, bm, [material(r) for r in self.roles])
        U.ensure_color(ob)
        U.sharp(ob, angle)
        for p, fl in zip(ob.data.polygons, flat):
            if fl:
                p.use_smooth = False
        seed, gr = self.seed, self.ground

        def weather(co, n, mn, poly):
            if mn in EXACT:
                return (1.0, 1.0, 1.0)
            fam = CR.surface_of(mn)
            k = (1 - gr) + gr * smoothstep(0.0, 3.2, co.z)                                # damp, splashed foot
            k *= 1 + 0.07 * fbm((co.x * 0.33, co.y * 0.33, co.z * 0.33), 2, seed)
            k *= 0.95 + 0.07 * max(0.0, n.z)                                             # bleached where the sky sees it
            w = (1.0, 1.0, 1.0)
            if fam == 'thatch':                                                          # combed straw: streaks down the slope
                k *= 1 + 0.13 * fbm((co.x * 1.5, co.y * 1.5, co.z * 0.22), 2, seed + 3)
                g = smoothstep(0.25, 0.75, 0.5 + 0.5 * fbm((co.x * 0.22, co.y * 0.22, co.z * 0.22), 2, seed + 11))
                w = (lerp(1.0, 0.9, g), lerp(1.0, 0.93, g), lerp(1.0, 0.92, g))          # old straw greys
            elif fam == 'wood':
                k *= 1 + 0.09 * n3((co.x * 2.1, co.y * 2.1, co.z * 0.35), seed + 5)
            elif fam in ('stone', 'roof'):
                k *= 1 + 0.08 * fbm((co.x * 0.9, co.y * 0.9, co.z * 0.9), 2, seed + 7)
                g = smoothstep(0.55, 0.9, 0.5 + 0.5 * fbm((co.x * 0.3, co.y * 0.3, co.z * 0.3), 2, seed + 13)) * (0.6 if fam == 'stone' else 0.35)
                w = (lerp(1.0, 0.9, g), lerp(1.0, 0.98, g), lerp(1.0, 0.82, g))          # lichen and algae
            elif fam == 'plaster':                                                       # rain streaks under the eaves, dirt at the foot
                s = smoothstep(0.45, 0.9, 0.5 + 0.5 * fbm((co.x * 0.55, co.y * 0.55, co.z * 0.1), 2, seed + 9))
                k *= 1 - 0.1 * s
                d = 1 - smoothstep(1.0, 2.6, co.z)
                w = (1.0, lerp(1.0, 0.95, d), lerp(1.0, 0.86, d))
            return (k * w[0], k * w[1], k * w[2])
        U.paint(ob, weather, mul=True)
        if ao > 0:
            ca = ob.data.color_attributes['Color']
            keep = [0.0] * (len(ca.data) * 4)
            ca.data.foreach_get('color', keep)
            U.ao([ob], strength=ao, dist=ao_dist, samples=samples, floor=floor, seed=7 + self.seed)
            names = [s.material.name for s in ob.material_slots]
            for p in ob.data.polygons:
                if names[p.material_index] in NOAO:
                    for li in p.loop_indices:
                        ca.data[li].color = keep[li * 4:li * 4 + 4]
        U.clamp_colors(ob)
        return ob


def _hash(i):
    s = math.sin(i * 12.9898 + 78.233) * 43758.5453
    return s - math.floor(s)


# ------------------------------------------------------------------------------------------------ walls

class Walls:
    """Carpentry and masonry on the four faces of a box hw x hd (half sizes). Points are (u, z) as seen from outside
    the face, u to the right. S: u = x. E: u = y. N: u = -x. W: u = -y. d: how far proud of the wall."""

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

    def prism(self, face, pts, d1, role, c=None, d0=0.0, vary=1.0, front_c=None, sides=True, inset=0.0):
        """A convex outline (counter-clockwise seen from outside) standing d0..d1 off the wall: its front and its
        edges. inset: the front is that much smaller all round (a chamfer)."""
        b = self.b
        if inset:
            cu = sum(p[0] for p in pts) / len(pts)
            cz = sum(p[1] for p in pts) / len(pts)
            fr = []
            for u, z in pts:
                du, dz = u - cu, z - cz
                fr.append((u - math.copysign(min(inset, abs(du)), du), z - math.copysign(min(inset, abs(dz)), dz)))
        else:
            fr = pts
        b.poly([self.p3(face, u, z, d1) for u, z in fr], role, front_c if front_c is not None else c, vary=vary)
        if sides:
            n = len(pts)
            for i in range(n):
                a, a2 = pts[i], pts[(i + 1) % n]
                f, f2 = fr[i], fr[(i + 1) % n]
                b.poly([self.p3(face, f[0], f[1], d1), self.p3(face, a[0], a[1], d0), self.p3(face, a2[0], a2[1], d0),
                        self.p3(face, f2[0], f2[1], d1)], role, c, vary=vary)

    def box(self, face, u0, u1, z0, z1, d1, role, c=None, d0=0.0, vary=1.0, front_c=None, inset=0.0):
        self.prism(face, [(u0, z0), (u1, z0), (u1, z1), (u0, z1)], d1, role, c, d0, vary, front_c, inset=inset)

    def timber(self, face, a, b_, w, d1, role='wood_dark', c=None, vary=1.4):
        """A beam between two points on the face, w wide, standing d1 proud."""
        (u0, z0), (u1, z1) = a, b_
        L = math.hypot(u1 - u0, z1 - z0)
        su, sz = -(z1 - z0) / L * w / 2, (u1 - u0) / L * w / 2
        self.prism(face, [(u0 - su, z0 - sz), (u1 - su, z1 - sz), (u1 + su, z1 + sz), (u0 + su, z0 + sz)], d1, role, c, 0.0, vary)

    def boards(self, face, u0, u1, z0, z1, n, role='wood', tones=None, d=0.1, gap=0.07, jag=0.0, vary=1.0, flat=True, t=0.0):
        """n upright boards side by side, each its own tone, a dark gap between (the wall behind shows)."""
        rnd = self.b.rnd
        tones = tones or PLANK
        w = (u1 - u0) / n
        for i in range(n):
            a, b_ = u0 + i * w + gap / 2, u0 + (i + 1) * w - gap / 2
            zz = z0 + (rnd.random() - 0.5) * jag
            c = tones[int(rnd.random() * len(tones) * 0.999)]
            if t > 0:
                self.box(face, a, b_, zz, z1, d + t, role, c, d0=d, vary=vary)
            else:
                self.rect(face, a, b_, zz, z1, role, c, d, vary)

    def courses(self, face, u0, u1, z0, z1, rows, L, role='stone', tones=None, d=0.2, bev=0.14, seed=0, pillow=True,
                quoin=False):
        """Coursed rubble: rows of stones of uneven length, each a little pillow standing d proud with chamfered
        arrises (or one flat quad each where no one looks). The mortar is the wall behind."""
        rnd = random.Random(seed * 131 + 7)
        tones = tones or STONE
        h = (z1 - z0) / rows
        for r in range(rows):
            u = u0
            za, zb = z0 + r * h, z0 + (r + 1) * h
            first = True
            while u < u1 - 0.01:
                w = L * (0.65 + 0.7 * rnd.random())
                if first and r % 2:
                    w *= 0.55
                first = False
                if u + w > u1 - L * 0.35:
                    w = u1 - u
                c = tones[int(rnd.random() * len(tones) * 0.999)]
                g = 0.05
                dd = d * (0.75 + 0.5 * rnd.random())
                if pillow:
                    self.prism(face, [(u + g, za + g), (u + w - g, za + g), (u + w - g, zb - g), (u + g, zb - g)], dd, role, shade(c, 0.74), 0.0,
                               vary=1.5, front_c=c, inset=bev)
                else:
                    self.rect(face, u + g, u + w - g, za + g, zb - g, role, c, dd * 0.5, vary=1.5)
                u += w


# ------------------------------------------------------------------------------------------------ shared pieces

def window(W, face, u, z0, w, h, lit, shutters=None, flowers=None, b=None, frame=0.42, depth=0.32, mullions=1):
    """An oak frame standing proud, the pane set back in it with its glazing bars, board shutters hooked open, and
    (south face only) a window box with greenery and blossoms."""
    f = frame
    W.box(face, u - w / 2 - f, u + w / 2 + f, z0 - f, z0, depth, 'wood_dark', TIMBER)                # sill
    W.box(face, u - w / 2 - f, u + w / 2 + f, z0 + h, z0 + h + f, depth, 'wood_dark', TIMBER_D)      # head
    W.box(face, u - w / 2 - f, u - w / 2, z0, z0 + h, depth, 'wood_dark', TIMBER)
    W.box(face, u + w / 2, u + w / 2 + f, z0, z0 + h, depth, 'wood_dark', TIMBER)
    W.rect(face, u - w / 2, u + w / 2, z0, z0 + h, 'window_lit' if lit else 'window', None, 0.06)
    for i in range(mullions):
        x = u + (i + 1) * w / (mullions + 1) - w / 2
        W.box(face, x - 0.1, x + 0.1, z0, z0 + h, 0.2, 'wood_dark', TIMBER_D, d0=0.06)
    W.box(face, u - w / 2, u + w / 2, z0 + h * 0.52 - 0.09, z0 + h * 0.52 + 0.09, 0.2, 'wood_dark', TIMBER_D, d0=0.06)
    if shutters:
        for s in (-1, 1):
            x0 = u + s * (w / 2 + f + 0.08)
            x1 = u + s * (w / 2 + f + 0.08 + w * 0.4)
            a, c = min(x0, x1), max(x0, x1)
            n = 3
            for i in range(n):
                W.box(face, a + i * (c - a) / n + 0.03, a + (i + 1) * (c - a) / n - 0.03, z0 - 0.15, z0 + h + 0.15, 0.2, shutters,
                      0.86 + 0.14 * ((i * 7 + int(u * 3)) % 3) / 2, d0=0.04)
            for zz in (z0 + h * 0.2, z0 + h * 0.8):
                W.box(face, a + 0.05, c - 0.05, zz - 0.13, zz + 0.13, 0.3, shutters, 0.72, d0=0.2)
    if flowers is not None and face == 'S':
        y1 = -W.hd - depth
        b.box((u - w / 2 - 0.55, y1 - 0.95, z0 - 1.15), (u + w / 2 + 0.55, y1 + 0.3, z0 - 0.35), 'wood', PLANK[1], skip='n', taper=(1.04, 1.1))
        b.blob((u, y1 - 0.42, z0 - 0.4), (w / 2 + 0.45, 0.5, 0.42), 'leaf', None, seg=(7, 2), half=True)
        for i in range(7):
            fx = u + (i - 3) * (w / 5.6)
            b.flower((fx, y1 - 0.42 - 0.3 * (i % 2) + 0.1 * (i % 3), z0 - 0.16 + 0.1 * ((i * 2) % 3)), FLOWERS[(flowers + i * 2 + i // 3) % len(FLOWERS)])


def plank_door(W, u, z0, w, h, role='wood', tones=None, paint=None, leaves=1, depth=0.34):
    """A boarded door in an oak frame: upright boards, two ledges, strap hinges, a ring."""
    f = 0.5
    W.box('S', u - w / 2 - f, u - w / 2, z0, z0 + h + f, depth, 'wood_dark', TIMBER)
    W.box('S', u + w / 2, u + w / 2 + f, z0, z0 + h + f, depth, 'wood_dark', TIMBER)
    W.box('S', u - w / 2 - f - 0.25, u + w / 2 + f + 0.25, z0 + h, z0 + h + f + 0.15, depth + 0.08, 'wood_dark', TIMBER_D)
    W.rect('S', u - w / 2, u + w / 2, z0, z0 + h, 'wood_dark', shade(TIMBER_D, 0.75), 0.04)
    n = 4 if leaves == 1 else 6
    rnd = W.b.rnd
    for i in range(n):
        a, c = u - w / 2 + i * w / n + 0.035, u - w / 2 + (i + 1) * w / n - 0.035
        k = 0.82 + 0.18 * rnd.random()
        W.box('S', a, c, z0 + 0.05, z0 + h - 0.05, 0.2, paint or role, k if paint else _pick(rnd, tones or PLANK), d0=0.05)
    for zz in (z0 + h * 0.2, z0 + h * 0.78):
        if leaves == 1:
            W.box('S', u - w / 2 + 0.1, u + w / 2 - 0.3, zz - 0.14, zz + 0.14, 0.3, 'metal_dark', None, d0=0.2)
        else:
            for s in (-1, 1):
                W.box('S', min(u + s * w / 2 - s * 0.1, u + s * 0.5), max(u + s * w / 2 - s * 0.1, u + s * 0.5), zz - 0.15, zz + 0.15, 0.3,
                      'metal_dark', None, d0=0.2)
    if leaves == 1:
        W.box('S', u + w * 0.26, u + w * 0.26 + 0.36, z0 + h * 0.45, z0 + h * 0.45 + 0.36, 0.34, 'brass', None, d0=0.2)
    else:
        W.box('S', u - 0.06, u + 0.06, z0, z0 + h, 0.26, 'wood_dark', TIMBER_D, d0=0.2)
        for s in (-1, 1):
            W.box('S', u + s * 0.5 - 0.18, u + s * 0.5 + 0.18, z0 + h * 0.45, z0 + h * 0.45 + 0.36, 0.34, 'brass', None, d0=0.2)


def chimney(b, x, y, z0, z1, w, pots=1, seed=0, cap=0.7, pot_h=1.1, tones=None):
    """A stack of coursed rubble narrowing upward, a slab cap, clay pots. Returns the top of the pots."""
    rnd = random.Random(seed * 17 + 3)
    tones = tones or STONE
    rows = max(4, int(round((z1 - z0) / 1.25)))
    k0, k1 = 1.0, 0.84

    def ring(t, grow=0.0):
        s = lerp(k0, k1, t) * w / 2 + grow
        return [(x - s, y - s), (x + s, y - s), (x + s, y + s), (x - s, y + s)]
    for r in range(rows):
        ta, tb = r / rows, (r + 1) / rows
        za, zb = lerp(z0, z1, ta), lerp(z0, z1, tb)
        A, B_ = ring(ta), ring(tb)
        for s in range(4):
            n = 2 if (r + s) % 2 else 3
            cuts = [0.0] + sorted(clamp((i + 1) / n + (rnd.random() - 0.5) * 0.16, 0.1, 0.9) for i in range(n - 1)) + [1.0]
            for i in range(n):
                pr = 0.04 + 0.12 * rnd.random()
                c = tones[int(rnd.random() * len(tones) * 0.999)]
                a0, a1 = Vector(A[s] + (za,)).lerp(Vector(A[(s + 1) % 4] + (za,)), cuts[i]), Vector(A[s] + (za,)).lerp(Vector(A[(s + 1) % 4] + (za,)), cuts[i + 1])
                b0, b1 = Vector(B_[s] + (zb,)).lerp(Vector(B_[(s + 1) % 4] + (zb,)), cuts[i]), Vector(B_[s] + (zb,)).lerp(Vector(B_[(s + 1) % 4] + (zb,)), cuts[i + 1])
                nrm = Vector(((0, -1, 0), (1, 0, 0), (0, 1, 0), (-1, 0, 0))[s]) * pr
                g = 0.05
                ins = lambda p, q, e: p.lerp(q, e)
                fa0, fa1, fb0, fb1 = ins(a0, b1, 0.1) + nrm, ins(a1, b0, 0.1) + nrm, ins(b0, a1, 0.1) + nrm, ins(b1, a0, 0.1) + nrm
                b.f([b.v(fa0), b.v(fa1), b.v(fb1), b.v(fb0)], 'stone', c, False, 1.5)
                for p, q, P, Q in ((a0, a1, fa0, fa1), (a1, b1, fa1, fb1), (b1, b0, fb1, fb0), (b0, a0, fb0, fa0)):
                    b.f([b.v(p), b.v(q), b.v(Q), b.v(P)], 'stone', shade(c, 0.72), False, 1.5)
    s = w / 2 * k1 + 0.2
    b.box((x - s, y - s, z1), (x + s, y + s, z1 + cap), 'stone', tones[1], taper=(0.88, 0.88), skip='', vary=0.6)
    top = z1 + cap
    for i in range(pots):
        px = x + (i - (pots - 1) / 2) * w * 0.46
        b.lathe([(0.56, top), (0.5, top + pot_h * 0.25), (0.4, top + pot_h * 0.85), (0.46, top + pot_h)], 7, 'roof', '#a8603f', TR(px, y),
                smooth=True)
        b.lathe([(0.34, top + pot_h - 0.02)], 7, 'stone_dark', '#3a322c', TR(px, y), cap_top=(0, 0, top + pot_h - 0.3), smooth=False)
    return top + pot_h


def barrel_shape(b, M=None, segs=10, r=2.0, h=5.3, tones=None, hoops=2, lid=True, open_top=False):
    """Staves with a belly, raised iron hoops, a head set in below the chime."""
    tones = tones or PLANK
    k = r / 2.0
    prof = [(1.62 * k, 0), (1.86 * k, h * 0.2), (2.0 * k, h * 0.5), (1.86 * k, h * 0.8), (1.62 * k, h)]
    rnd = b.rnd
    stave = [tones[int(rnd.random() * len(tones) * 0.999)] for _ in range(segs)]
    b.lathe(prof, segs, 'wood', None, M, seg_c=lambda i, s: stave[s], smooth=True, phase=0.5)
    if hoops:
        for z, rr in ((h * 0.17, 1.82 * k), (h * 0.83, 1.82 * k)) if hoops == 2 else ((h * 0.17, 1.82 * k), (h * 0.5, 2.0 * k), (h * 0.83, 1.82 * k)):
            b.lathe([(rr + 0.07, z - 0.2), (rr + 0.1, z), (rr + 0.07, z + 0.2)], segs, 'metal_dark', None, M, smooth=True, phase=0.5)
    if lid:
        b.lathe([(1.62 * k, h), (1.5 * k, h), (1.5 * k, h - 0.22)], segs, 'wood', tones[1], M, smooth=False, phase=0.5,
                cap_top=(0, 0, h - 0.22), cap_c=tones[-1])
    b.lathe([(1.62 * k, 0.0)], segs, 'wood', tones[0], M, cap_top=(0, 0, 0.0), smooth=False, phase=0.5)


def wheel(b, M, r=1.7, w=0.4, spokes=8):
    """A cart wheel lying in the XY plane of M (axle = local Z): felloes with an iron tyre, spokes, a hub."""
    n = 12
    rim = [[(rr * math.cos(k / n * TAU), rr * math.sin(k / n * TAU), z) for k in range(n)]
           for rr, z in ((r * 0.82, 0), (r, 0), (r, w), (r * 0.82, w))]
    b.loft(rim + [rim[0]], 'wood', None, M, smooth=False, band_c=[PLANK[1], '#5e5a56', PLANK[2], PLANK[0]], vary=1.3)
    for k in range(spokes):
        a = k / spokes * TAU
        b.beam((r * 0.2 * math.cos(a), r * 0.2 * math.sin(a), w / 2), (r * 0.84 * math.cos(a), r * 0.84 * math.sin(a), w / 2), 0.2, 0.2,
               'wood', PLANK[2], n=(0, 0, 1), ends=False, M=M)
    b.lathe([(r * 0.24, -0.1), (r * 0.24, w + 0.1), (r * 0.12, w + 0.3)], 8, 'wood', PLANK[0], M, cap_top='fan', cap_bot='fan', smooth=False)


def sack(b, at, r=(1.2, 0.9, 0.62), rz=0.0, role='cloth', c=None, tied=True):
    M = TR(at[0], at[1], at[2], rz)
    b.blob((0, 0, 0), r, role, c, seg=(8, 4), M=M)
    if tied:
        b.lathe([(r[2] * 0.3, 0), (r[2] * 0.18, r[0] * 0.14), (r[2] * 0.42, r[0] * 0.3)], 6, role, c, M @ TR(r[0] * 0.92, 0, r[2] * 0.15, 0, 0, 80),
                smooth=True)


def shingles(b, quad, rows, w, role, tone, d=0.22, seed=0, cheap=False, tones=(0.76, 1.0), lift=0.0, alt=None, moss=0.06):
    """One roof slope: quad = (eave left, eave right, top right, top left) as seen from outside. Courses of
    shingles, each its own tone, their butts stepping up by d over the course below (with a little raggedness)."""
    rnd = random.Random(seed * 97 + 5)
    e0, e1, t1, t0 = (Vector(p) for p in quad)
    nrm = (e1 - e0).cross(t0 - e0).normalized()
    for r in range(rows):
        a, c = r / rows, (r + 1) / rows
        A0, A1 = e0.lerp(t0, a), e1.lerp(t1, a)
        c2 = min(1.0, c + 0.3 / rows)                    # (each course runs on under the next)
        B0, B1 = e0.lerp(t0, c2) - nrm * 0.03, e1.lerp(t1, c2) - nrm * 0.03
        L = (A1 - A0).length
        if cheap:
            b.f([b.v(A0 + nrm * d), b.v(A1 + nrm * d), b.v(B1 + nrm * 0.02), b.v(B0 + nrm * 0.02)], role, shade(tone, 0.92), False, 1.0)
            continue
        n = max(1, int(round(L / w)))
        cuts = [0.0] + [clamp((i + 1) / n + (rnd.random() - 0.5) * 0.3 / n, 0, 1) for i in range(n - 1)] + [1.0]
        down = (A0 - B0).normalized()
        for i in range(n):
            k = lerp(tones[0], tones[1], rnd.random())
            if rnd.random() < 0.08:
                k *= 0.8
            base = mixhex(tone, alt, rnd.random() * 0.8) if alt else tone
            if rnd.random() < moss * (1.6 - a):
                base = mixhex(base, '#7d7a4e', 0.55)                # (algae, most near the eave)
            col = shade(base, k * (0.9 + 0.1 * a))
            j = (rnd.random() - 0.5) * 0.3 if r else 0.0
            dd = d * (0.8 + 0.4 * rnd.random()) + lift
            p0 = A0.lerp(A1, cuts[i]) + down * j
            p1 = A0.lerp(A1, cuts[i + 1]) + down * j
            q0, q1 = B0.lerp(B1, cuts[i]), B0.lerp(B1, cuts[i + 1])
            b.f([b.v(p0 + nrm * dd), b.v(p1 + nrm * dd), b.v(q1 + nrm * 0.02), b.v(q0 + nrm * 0.02)], role, col, False, 1.0)
            b.f([b.v(p0 - nrm * 0.05), b.v(p1 - nrm * 0.05), b.v(p1 + nrm * dd), b.v(p0 + nrm * dd)], role, shade(tone, 0.5), False, 1.0)


def ridge_tiles(b, p0, p1, n, role, tone, r=0.55, lap=0.12, seed=0):
    """Half-round capping tiles along a ridge or a hip, each lapping the next."""
    rnd = random.Random(seed * 53 + 1)
    p0, p1 = Vector(p0), Vector(p1)
    ax = (p1 - p0)
    L = ax.length / n
    ax.normalize()
    side = ax.cross(Vector((0, 0, 1)))
    if side.length < 1e-4:
        side = Vector((1, 0, 0))
    side.normalize()
    up = side.cross(ax).normalized()
    if up.z < 0:
        up = -up
    for i in range(n):
        a = p0 + ax * (i * L - lap)
        c = p0 + ax * ((i + 1) * L)
        col = shade(tone, 0.88 + 0.2 * rnd.random())
        rings = []
        for p, rr, lift in ((a, r * 1.08, 0.1), (c, r * 0.95, 0.0)):
            rings.append([p + side * (math.cos(t) * rr) + up * (math.sin(t) * rr * 0.8 + lift - 0.25) for t in (0.0, math.pi * 0.3, math.pi * 0.5, math.pi * 0.7, math.pi)])
        A, B_ = rings
        for k in range(4):
            b.quad_out([A[k], A[k + 1], B_[k + 1], B_[k]], (a + c) / 2 - up * 2, role, col, 1.0, smooth=True)


def _pick(rnd, seq):
    return seq[int(rnd.random() * len(seq) * 0.999)]
